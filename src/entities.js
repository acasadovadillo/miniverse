// Entities: anything with a position that moves or draws itself (player, neighbours…).
import { kbAt } from './strikes.js';
import { lerp, clamp } from './util.js';
import { fromView, toView } from './iso.js';
import { CAM, aimCenter, closeView, screenToWorld, viewFor, screenDirOf } from './camera.js';
import { collide } from './physics.js';
import { distTo } from './world/fit.js';
import { Audio } from './audio.js';
import { towerFloor, galleryFloor } from './world/tower.js';
import { stairFloor, deckFloor, stairHeight, SCAFF_H } from './world/storey.js';
import { WATER_Y } from './world/planet.js';
import { BARROW, WHEEL_AHEAD, pushedAhead, CART } from './carry-items.js';
import { apagada } from './opciones.js';
import { gaitOf } from './input.js';
import { planVault, assistVault, VAULT } from './speedvault.js';
import { CLIMB_ON, CLIMB as UP, climbables, groundOf, standAt, ownerOf, inTheWay, planClimb, climbAt, climbPoint, climbU } from './climb.js';
import { makeRide, startRide, rideStep, slopeStep, braking, probeAhead, dodging, jumpK, CLEAR_V, GT, STUMBLE_V, SLIP_V, ROCK_TOP, cartStep, clampToCart, cartFollow } from './horseride.js';
import { waterY } from './world/rivers.js';

export class Person {
  constructor({ x, y, look, view = 'front', flip = false }) {
    Object.assign(this, { x, y, look, view, flip, vx: 0, vy: 0, step: 0 });
  }
  get moving() { return Math.hypot(this.vx, this.vy) > 0.3; }
  // Which way it faces in the world (its view depends on the camera; when it turns, it keeps facing the same spot).
  // dir: the true direction, if known (walking or looking at someone); if not, that of its view
  worldDir() {
    if (this.dir) return this.dir;
    const [sx, sy] = screenDirOf(this.view, this.flip);   // on screen, a tile is twice as wide as it is tall
    return fromView((sx / 2 + sy) / 2, (sy - sx / 2) / 2);
  }
  faceTo(dx, dy) { const [x, y] = toView(dx, dy); this.dir = [dx, dy]; [this.view, this.flip] = viewFor((x - y) * 2, x + y); }
}

const RADIUS = 0.28;
const JUMP = 5.0, GRAVITY = 15;   // jump speed (m/s) and gravity: it rises about 83 cm and is 0.67 s in the air
const HOP = 0.35;                  // jumping, above this height one passes over low things (fences, gates)
// Next to what is dug with the shovel (see scenes.js, digH): what is more than STEP_UP above the feet stops one like a
// wall (half a block is climbed walking; a block, 0.5 m, jumping, which rises 83 cm; two, no) and on passing to a lower
// tile one falls
const STEP_UP = 0.3;
// Swimming: in water deeper than the waist (SWIM_IN deep; see scenes.js, waterDepth) one swims, and goes back to
// walking on reaching less than SWIM_OUT (between the two, one keeps going as before: so it does not switch at every step
// at the edge). On horseback one does not swim: the horse wades up to HORSE_DEEP (it crosses the rivers, with the water up
// to its neck at the deepest; the sea and the lakes, no).
// SWIM_ROOT: how far the feet (the person's root) stay under the water when swimming, to jump to the bank from there.
// SINK: how far one sinks crouching (the head, under the water)
export const SWIM_IN = 1.0, SWIM_OUT = 0.85;
const HORSE_DEEP = 1.25, SWIM_ROOT = 1.1, SINK = 0.55, SWIM_SPEED = 1.5, SWIM_RUN = 2.2;
// The three speeds (input.js gaitOf: 0 walk, 1 jog, 2 sprint), in m/s before speedMul (the load, the bow, a potion): a
// calm stroll (1.4, a person out for a walk, about two steps a second: real/persona.js andar), a jog (3.4) and the sprint
// (5.8). The user, 2026-12-03: «the first gear already looks like walking very fast; it has to be a calm stroll». Only
// the sprint spends stamina (needs.js). Riding has its own: walk, canter and gallop, with the horse's weight (horseride.js,
// Player.riding); ride here is only a spectator's. Rowing: the fast row of before from the jog up. Swimming: the jog is a
// steady crawl that spends nothing; the sprint is the fast swim (it spends stamina and air). Crouching is always CROUCH_SPEED
export const GAIT = { foot: [1.4, 3.4, 5.8], ride: [3.2, 4.4, 5.3], row: [3.2, 5.3, 5.3], swim: [SWIM_SPEED, 1.85, SWIM_RUN] };
const HEAD_ON = 0.75;   // (riding: a push back within some 40° of straight back is hitting it head on)
// (crouched, a slow creep, slower than the stroll)
export const CROUCH_SPEED = 0.9;
const BOAT_MUL = 1.4, STOP_SWIM = 8;
// On foot, with weight (the user, 2026-12-01: «movement with weight»): how fast the speed comes when going, by the tier
// asked (a stroll in about a third of a second, a jog in a little under half, the sprint in some 0.6 s) and goes when
// letting go (a short, natural stop: the user's rule; from a sprint, over stopFastV, a little longer)
const FOOT = { accel: [9, 7, 5], stop: 13, stopFast: 8, stopFastV: 4 };
// A load, the drawn bow or the wheelbarrow slow the stroll less than a run (a loaded person still walks near their pace,
// what goes is the running): walking or crouched, a factor k under 1 slows by √k
const walkMul = (k, walking) => (walking && k < 1 ? Math.sqrt(k) : k);
// Metres of one footstep by speed (the sound of the steps; about what real/persona.js draws): short steps creeping, some
// 0.7 m strolling, a metre jogging, longer sprinting (also the others' steps: othersteps.js)
const STEP_LEN = [[0, 0.4], [GAIT.foot[0], 0.68], [GAIT.foot[1], 1.0], [GAIT.foot[2], 1.15]];
export const stepLen = v => { let i = 1; while (i < STEP_LEN.length - 1 && v > STEP_LEN[i][0]) i++; const [a, la] = STEP_LEN[i - 1], [b, lb] = STEP_LEN[i]; return la + (lb - la) * Math.max(0, Math.min(1, (v - a) / (b - a))); };
// Hunger from running, per metre (combat.exert): the sprint as the run of before, the jog less than half
const EXERT = [0, 0.02, 0.05];
// Diving (docs/planes/gta/PLAN-D-barras-buceo.md §4.4; ?buceo=0 turns it off: crouching sinks a little, as before).
// While swimming, Shift held (keys.dive) goes down and Space held comes up; with neither the diver drifts up slowly, so
// they can look around at the bottom. dive: metres of extra depth below sink (which keeps its meaning: up to SINK, and
// -0.12 with Space at the surface), never closer to the bed than DIVE_BED. Going down, sink fills first and then dive;
// coming up, dive empties first. In first person, W also follows the look pitch (looking down goes down).
// HEAD_UNDER: the head is under water past this much of sink + dive (the water line just above the eyes)
export const HEAD_UNDER = 0.42;
const DIVE_DOWN = 1.5, DIVE_UP = 1.8, DIVE_DRIFT = 0.15, DIVE_SPEED = 1.3, DIVE_BED = 1.0, DIVE_PITCH = 0.25;
const diving = !apagada('buceo');
// The water's depth at (x, y) in a scene of the world, a dell's pond's (not frozen) too
const wetAt = (scene, x, y) => (scene.wetDepth ? scene.wetDepth(x, y) : scene.waterDepth(x, y));
// A dell's pond (dells.js) is dived in as the sea where it is POND_DIVE m deep or more (few are as they come, the rest dug deeper
// with the spade); where it is less, a swimmer sinks POND_SINK m at most there: less than HEAD_UNDER, the head stays out
const POND_SINK = 0.38, POND_DIVE = 1.5;
// Frozen over, one goes under its ice and comes up only through a hole broken in it (dells.js breakIce): in by pressing crouch on the
// hole, on foot, where there are ICE_ROOM m of water or more; off the hole the head is kept
// ICE_HEAD m under (sink + dive), pushed down at ICE_PUSH m/s. One caught under by the first ice of a day keeps a hole open where one is
const ICE_ROOM = 1.75, ICE_HEAD = 0.7, ICE_PUSH = 3;
// In the water of what is dug (a channel: see scenes.js, reflood), swimming passes over everything that stays under the
// water and only what sticks out stops one (its walls above the water). To get out, a channel's earth bank is a wall: the
// jump from the water (swimming, or standing with the water above WADE_CLIMB: one pushes off the bottom) reaches
// CLIMB more than needed to climb it, if it does not stick out more than CLIMB_MAX from the water. On dry ground, a hole two
// blocks deep does not let one out (steps must be dug); with water, it does
const CLIMB = 0.12, CLIMB_MAX = 0.8, WADE_CLIMB = 0.5;
// The ground height at (x, y) from the rocks (those that have a top): a dome of their height and somewhat wider than
// their collision, to walk up over the edge
export function floorAt(x, y, list, z = 0) {
  let h = 0;
  for (const c of list) {
    if (c.stair) { const f = stairFloor(c.stair, x, y, z); if (f !== null) h = Math.max(h, f); continue; }   // (a stairs one built: world/storey.js)
    if (c.deck !== undefined) { const f = deckFloor(c, x, y, z); if (f !== null) h = Math.max(h, f); continue; }   // (a scaffold's deck: storey.js)
    if (c.top === undefined) { if (c.mattress && onMattress(c.mattress, x, y, z)) h = Math.max(h, c.mattress.h); continue; }
    if (c.spiral) { const f = towerFloor(c, x, y, z); if (f !== null) return f; continue; }   // (the tower's stairs rule)
    if (c.gallery) { const f = galleryFloor(c, x, y, z); if (f !== null) return f; continue; }
    if (c.zmin !== undefined && z < c.zmin) continue;   // (something on a storey over one's head)
    const R = c.r + 0.18, d = Math.hypot(x - c.x, y - c.y);
    if (d < R) h = Math.max(h, c.top * Math.sqrt(1 - (d / R) ** 2));
  }
  return h;
}

// A bed or a crib (scenes.js MATTRESS): flat at its h, only from above. One is on it with the feet no lower than ON_MAT
// under its h and the middle within MAT_EDGE of a bed's footprint (the heels or the toes still on its edge), or inside a
// crib's (between its rails: never on them, nor beside them). Below, it is a wall, as before; over it (its rails: over), it
// is not. Off it (stepped off its edge, or come down beside a crib after jumping over it), one slides out of its wall at
// OFF_V while falling (Player.slipOff), not thrown out of it in a frame
const ON_MAT = 0.05, MAT_EDGE = 0.08, OFF_V = 1.2;
const matEdge = M => M.over > M.h ? 0 : MAT_EDGE;
const onMattress = (M, x, y, z) => z > M.h - ON_MAT && distTo(M.foot, x, y) <= matEdge(M);
const overMattress = (M, x, y, z) => z > M.over - ON_MAT || onMattress(M, x, y, z);
// The mattress (scenes.js MATTRESS) that something lying at (x, y) lies on, or null (down.js getUp: up on it, not in it)
export function mattressAt(list, x, y) {
  let best = null;
  for (const c of list || []) if (c.mattress && distTo(c.mattress.foot, x, y) <= matEdge(c.mattress) && (!best || c.mattress.h > best.h)) best = c.mattress;
  return best;
}

// The tower (its stairs) or the lighthouse (its gallery) one is in or on, or null: its collider (world/tower.js)
function towerIn(near, x, y) {
  if (near) for (const c of near) if ((c.spiral || c.gallery) && Math.abs(c.x - x) < c.r + 0.4 && Math.hypot(c.x - x, c.y - y) < c.r + 0.4) return c;
  return null;
}

// ---------- pushing the wheelbarrow (barrow.js) ----------
// Its footprint, pushed by someone at (x, y) facing (fx, fy): the wheel and the four corners of its box, as circles
// [ahead, side, radius]. How deep they are in what is around (pen) decides whether a step or a turn is taken: nothing that
// puts the box further into a wall, a fence, a rock, the water or a hole; anything that takes it out (so it never gets stuck)
// (lifted, as it is drawn: the corners of the tray's bottom, model z 0.275 and −0.525 at y 0.24, come to ~1.25 and ~0.49)
const BOX_FRONT = pushedAhead(0.275, 0.24), BOX_BACK = pushedAhead(-0.525, 0.24);
const BARROW_RING = [[WHEEL_AHEAD, 0, BARROW.WHEEL_R], [BOX_FRONT, 0.27, 0.06], [BOX_FRONT, -0.27, 0.06], [BOX_BACK, 0.27, 0.06], [BOX_BACK, -0.27, 0.06]];
// (a step or a turn is taken if it leaves the box no deeper than it was, or no deeper than PEN_SLACK at all: grazing a
// wall is sliding along it. Never "a bit deeper than before": steps of a bit would add up and go through)
const PEN_SLACK = 0.005, PUSH_NEAR = 2.6;
const penOk = (now, was) => now <= Math.max(was + 1e-6, PEN_SLACK);
// What the box bumps into, from the colliders already asked for around the player (no other collidersNear: it copies the
// village's): the rocks and the tower stairs too, not the dug tiles (their heights go apart)
export function barrowColliders(near, x, y, skip = null) {
  const out = [];
  for (const c of near || []) {
    if (c.dig || (skip && c.obb === skip)) continue;
    if (c.x0 !== undefined ? x < c.x0 - PUSH_NEAR || x > c.x1 + PUSH_NEAR || y < c.y0 - PUSH_NEAR || y > c.y1 + PUSH_NEAR : Math.hypot(c.x - x, c.y - y) > PUSH_NEAR + (c.r ?? Math.max(c.rx || 0, c.ry || 0))) continue;
    out.push(c);
  }
  return out;
}
// How much of it is inside something: what collide (physics.js) would move each circle, plus 1 for the wheel in water of
// BARROW.DEEP and for each circle (and the pusher's feet) more than STEP_UP above or below the feet where there is digging
// (feet: their height there, or null without digging)
export function barrowPen(scene, list, x, y, fx, fy, feet = null) {
  let pen = 0;
  const q = { x: 0, y: 0 };
  for (let i = 0; i < BARROW_RING.length; i++) {
    const [a, s, r] = BARROW_RING[i], cx = x + fx * a + fy * s, cy = y + fy * a - fx * s;
    q.x = cx; q.y = cy;
    collide(q, list, r);
    pen += Math.hypot(q.x - cx, q.y - cy);
    if (i === 0 && scene.waterDepth && wetAt(scene, cx, cy) >= BARROW.DEEP) pen += 1;
    if (feet !== null && Math.abs(scene.surfaceAt(cx, cy) - feet) > STEP_UP) pen += 1;
  }
  if (feet !== null && scene.surfaceAt(x, y) < feet - STEP_UP) pen += 1;
  return pen;
}

// ---------- pulling the cart (cart.js, Plan R4-5) ----------
// Its body: the two wheels and the four corners of its bed, and the shafts half way to the horse, as circles [ahead of the
// axle, side, radius]. As the wheelbarrow's: a step that puts it further into something is not taken, so a gap narrower
// than the cart (a gate of one tile, a doorway) stops the horse, and it never clips into a house. And the water: a wheel in
// CART.DEEP or more; and where there is digging, a wheel more than STEP_UP above or below the axle's ground
const CART_RING = [[0, CART.TRACK + 0.02, 0.1], [0, -CART.TRACK - 0.02, 0.1], [CART.BED_Z0 + 0.07, CART.BED_X, 0.07], [CART.BED_Z0 + 0.07, -CART.BED_X, 0.07],
  [CART.BED_Z1 - 0.05, CART.BED_X, 0.07], [CART.BED_Z1 - 0.05, -CART.BED_X, 0.07], [1.5, 0.41, 0.05], [1.5, -0.41, 0.05]];
export function cartPen(scene, list, x, y, yaw, dug = false) {
  let pen = 0;
  const q = { x: 0, y: 0 }, fx = Math.sin(yaw), fy = Math.cos(yaw), base = dug ? scene.surfaceAt(x, y) : 0;
  for (let i = 0; i < CART_RING.length; i++) {
    const [a, s, r] = CART_RING[i], cx = x + fx * a + fy * s, cy = y + fy * a - fx * s;
    q.x = cx; q.y = cy;
    collide(q, list, r);
    pen += Math.hypot(q.x - cx, q.y - cy);
    if (i < 2 && scene.waterDepth && wetAt(scene, cx, cy) >= CART.DEEP) pen += 1;
    if (i < 2 && dug && Math.abs(scene.surfaceAt(cx, cy) - base) > STEP_UP) pen += 1;
  }
  return pen;
}
const NEXT = { x: 0, y: 0, yaw: 0, roll: 0 }, SWUNG = { x: 0, y: 0, yaw: 0, roll: 0 };
// When a step is stopped only by the cart's body (one wheel or a corner on the end of a bridge rail, the post of a gate,
// coming at it crooked), its back is eased a little to one side, about the hitch, as a carter does by hand or the wheel
// skids on the timber: up to CART_SWING (rad), the smaller first. Before, it stuck there and the horse could not go on (the
// user, 2026-12-24). A wall straight ahead or a gap narrower than the cart still stops it: no swing that small clears them
const CART_SWING = [0.04, -0.04, 0.08, -0.08, 0.13, -0.13];

export class Player extends Person {
  constructor(data) {
    super({ ...data, view: data.view || 'back' });
    this.name = data.name;
    this.inside = !!data.inside;
    this.boat = !!data.boat;
    // (which boat: none, the rowing one; 'sail' or 'motor', and the outboard's fuel in litres: boats.js)
    this.boatKind = typeof data.bk === 'string' ? data.bk : undefined; this.boatFuel = Number.isFinite(data.bf) ? Math.max(0, data.bf) : 0;
    this.mount = !!data.mount;
    Object.assign(this, { horseId: data.horseId, horseCoat: data.horseCoat, horseBags: !!data.horseBags });   // the horse they ride
    this.face = { x: -Math.SQRT1_2, y: -Math.SQRT1_2 };   // direction they face, on the grid
    this.z = 0; this.vz = 0;   // height above the ground (jumping or on top of a rock) and its speed
    this.floor = 0;            // the height of what they stand on (a rock), above the ground
    this.spawn = data.spawn || null;   // where they respawn on dying (/spawnpoint); without it, at home
    this.ghost = false;                // spectator: passes through everything
    this.swim = false; this.sink = 0;  // swimming, and how far they sink (crouching) or rise (with space) below the floating line
    this.dive = 0;                     // diving: metres of extra depth below sink (Shift held; see DIVE_*); never saved
    this.forceRise = false;            // (set by needs.js out of air: up at DIVE_UP until the head is out, then cleared here)
    this.sprinting = false; this.fastSwim = false;   // (for needs.js stamina: sprinting on foot, swimming fast; see update)
    this.jogging = false;              // (jogging on foot: needs.js refills stamina more slowly meanwhile)
    this.gait = 0;                     // the gait it moves with (0 walk, 1 jog or trot, 2 sprint or gallop): the drawing and the network
    this.noSprint = false; this.noJog = false;   // (set by game.js each step: a load, the arms, exhaustion; the wheelbarrow)
    this.sleeping = false;             // (asleep in a bed: needs.js sleep sets it, rest.js stand clears it; st.zz)
    this.depth = 0;                    // the depth of the water where they are (0 on land)
    this.pond = 0;                     // m of a dell's pond's water over the feet, on foot or swimming in it (dells.js: its own level, not WATER_Y; depth stays 0). pondAt: game.js
    this.wl = WATER_Y;                 // the level of the water one is in: the world's, or that pond's (pondLv: game.js)
    this.iceIn = false; this.wasCrouch = false;   // (swimming under a frozen pond's ice, or in a hole in it: inWater)
    this.ice = 0;                      // m of a frozen pond's ice top over the ground under it: walked on there, as a floor (pondIce: needs.js; dells.js pondFrozen)
    this.bank = null;                  // in the water next to a channel's wall, the height of its edge (to get out with a jump)
    this.pushing = null;               // the wheelbarrow pushed (its model key: barrow.js); not saved
    this.driving = null;               // the cart driven (its model key: cart.js), and where it is: cartPose { x, y, yaw, roll } (its axle); not saved
    this.cartPose = null; this.cartHit = false;
    this.ride = makeRide();            // riding: the horse's speed, heading, gait and what it brakes for (horseride.js)
    this.onRide = null;                // (what happens riding: 'slide', 'stopped', 'fence', 'up', 'down', 'crash': horse.js onRide)
    this.lookAhead = reach => this.rideAhead(reach);
    this.pushPen = 0;                  // (how far its box is inside something: Barrow.update parks it by force with Q after a while)
    // (a jump over a fence drawn as a speed vault, speedvault.js: vault while it lasts, vaultSeq the count for the network (live.js
    // st.vt); vaultAsk: a jump on foot just asked, planned at the next step, with the colliders. rightBusy: set by game.js
    // each step, something in the right hand)
    this.vault = null; this.vaultSeq = 0; this.vaultAsk = false; this.rightBusy = false;
    // (climbing onto things, climb.js: climb while it lasts, climbSeq its count for the network (live.js st.cl); perch: what one
    // is up on, or fell from until the ground: 'thing', 'wall' or 'roof'; tops: what there is to stand on round here, for a moment)
    this.climb = null; this.climbSeq = 0; this.perch = null; this.tops = null; this.slipOut = false;   // (slipOut: just down beside it, being eased out of its collider)
  }
  get airborne() { return this.z > this.floor + 0.01; }
  // The head under water (needs.js drains air; the view goes under): only swimming, and never with ?buceo=0
  get headUnder() { return diving && this.swim && this.sink + this.dive > HEAD_UNDER; }
  // Jumping (from the ground; not in a boat)
  jump() {
    if (this.boat || this.aboard || this.airborne || this.pushing || this.driving || this.down || this.climb) return;   // (pushing the wheelbarrow, no jumping; nor with a cart behind)
    // Swimming, space rises (update checks it); next to the bank, it jumps onto it: it leaves the water from where it
    // floats
    if (this.swim) {
      if (!this.shore || this.dive >= 0.05) return;   // (diving, Space only comes up: the jump out is at the surface)
      this.swim = false; this.sink = 0; this.dive = 0;
      const deep = this.depth || this.pond;   // (a dell's pond: its own depth and level)
      this.z = Math.max(0, deep - SWIM_ROOT); this.vz = JUMP * 1.15;
      // (to a channel's wall: up to its edge, with the jump's extra rise; see inWater, bank)
      const need = this.bank === null ? 0 : this.bank + CLIMB - (this.wl - deep + this.z);
      if (need > this.vz * this.vz / (2 * GRAVITY)) this.vz = Math.sqrt(2 * GRAVITY * need);
      this.onExert?.(0.05); this.onSplash?.(this.x, this.y, 10, this.wl); this.onJump?.();
      return;
    }
    if (this.canJump && !this.canJump()) return;   // (riding a winded horse: no jump, horse.js; game.js sets it)
    // (riding, the jump grows with the speed: standing the horse only hops, over no fence (R.clears, see update); by a hole it
    // always jumps as high as before, so it can get out. Space also takes back a refusal: it gathers itself and goes over)
    const R = this.mount && this.ride.on ? this.ride : null;
    if (R) { R.clears = R.v >= CLEAR_V; R.slide = 0; R.fence = R.blocked = false; R.max = R.obs = Infinity; }
    this.vz = JUMP * (this.mount ? 1.1 * (R ? Math.max(jumpK(R.v), this.byHole ? 1 : 0) : 1) : 1) * (this.jumpMul ?? 1);   // (jumpMul: loaded or carrying something, carry.js; never too low to leave a hole)
    // (with the water at the waist next to a channel's wall: up to its edge, see CLIMB)
    if (this.bank !== null && !this.mount && (this.depth || this.pond) >= WADE_CLIMB) { const need = this.bank + CLIMB - (this.wl - (this.depth || this.pond) + this.floor); if (need > this.vz * this.vz / (2 * GRAVITY)) this.vz = Math.sqrt(2 * GRAVITY * need); }
    this.z = this.floor + 0.001;
    this.vaultAsk = !this.mount;   // (on foot: over a fence, a vault, planned with the colliders at the next step: speedvault.js)
    this.onExert?.(0.05); this.onJump?.();   // (onJump: the stamina of a jump, needs.js)
    Audio.swish();
  }
  // Movement with the keys, which follow the screen: up is where the camera looks
  update(dt, keys, scene) {
    if (this.climb && this.climbStep(dt, scene)) return;
    if (this.mount || this.boat || this.pushing) this.crouch = false;   // (crouching one does not ride or row; nor pushing the wheelbarrow)
    // (getting up from a seat, a bed or the floor: still for a moment, rest.js stand)
    // (riseCut, rest.js stand: its last third, running (the second or third W) lets them off; the way drawn catches up)
    const now = performance.now(), cut = !!this.riseCut && this.riseCut.until === this.riseUntil && now > this.riseCut.from && gaitOf(keys) > 0;
    const rising = (this.riseUntil > now && !cut) || !!this.down;   // (or on the ground: down.js)
    const sx = rising ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0), sy = rising ? 0 : (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    // (steer: a way to walk of the world's, { x, y } of length 1, when no key says one: walking up to a door, doorwalk.js)
    const st = !sx && !sy && this.steer && !rising ? this.steer : null;
    const l = st ? 1 : Math.hypot(sx, sy);
    if (this.mount || this.boat || this.aboard || this.ghost || this.pose) { this.swim = false; this.dive = 0; }
    // (in the water: swimming, slower, and crouching does not slow one, since it is for sinking; walking, the deeper the
    // harder) (a dell's pond: as shallow water, by its own depth at the feet)
    const wade = this.wading ? 1 - 0.45 * clamp(this.depth / SWIM_OUT, 0, 1) : this.pond > 0 ? 1 - 0.45 * clamp(this.pond / SWIM_OUT, 0, 1) : 1;
    // The tier the keys ask for, as far as it can be: noJog (the wheelbarrow, overloaded: carry.js) walks; noSprint (loaded,
    // something in the arms, out of breath: carry.js, needs.js) jogs at most
    const asked = gaitOf(keys), tier = this.noJog ? 0 : this.noSprint ? Math.min(1, asked) : asked;
    // (swimming under water, the walk and the jog both dive at DIVE_SPEED; the sprint is the fast swim, also under water)
    const base = this.swim ? (tier < 2 && this.dive > 0.3 ? DIVE_SPEED : GAIT.swim[tier])
      : this.crouch ? CROUCH_SPEED : (this.boat ? this.boatGait || GAIT.row : this.mount ? GAIT.ride : GAIT.foot)[tier];   // (a sailing dinghy or a motorboat: its own, boats.js)
    const afootNow = !this.swim && !this.boat && !this.mount, mul = walkMul(this.speedMul || 1, afootNow && (tier === 0 || this.crouch));
    // (a punch thrown: the body keeps facing whom it hits until the blow lands, the feet almost planted; brawl.js use. Its
    // time left in game time, as the blow's: under load the keys never turn the chest away before it lands)
    const lock = this.faceLock && (this.faceLock.left -= dt) > 0 && !rising && !this.mount && !this.boat && !this.aboard && !this.swim && !this.pushing && !CAM.first ? this.faceLock : null;
    if (!lock) this.faceLock = null;
    const speed = base * (this.swim ? 1 : wade) / (l || 1) * mul * (this.boat ? BOAT_MUL : 1) * (lock ? 0.45 : 1);
    // (nadando, cada brazada lleva; letting go of the keys always stops, at any speed and on anything: on foot, riding,
    // rowing and pushing in a fifth of a second or so, swimming in under half a second: STOP_SWIM)
    const onFoot = !this.swim && !this.boat && !this.aboard && !this.mount && !this.ghost && !this.pushing, sp0 = Math.hypot(this.vx, this.vy);
    const k = 1 - Math.exp(-dt * (this.swim ? (l ? 3 : STOP_SWIM) : !onFoot ? 14 : l ? FOOT.accel[this.crouch ? 0 : tier] : sp0 > FOOT.stopFastV ? FOOT.stopFast : FOOT.stop));
    const [dx, dy] = st ? [st.x, st.y] : screenToWorld(sx, sy);
    let wx = dx * speed, wy = dy * speed;
    // (pushing the wheelbarrow, only along it: forwards, or back at half the speed; the keys to a side turn it, see below)
    const push = this.pushing && !this.ghost;
    if (push) { const f = this.face, s = Math.max(wx * f.x + wy * f.y, -speed * 0.5); wx = f.x * s; wy = f.y * s; }
    // (riding: the horse's own speed and heading, with its weight: horseride.js)
    const R = this.mount && !this.boat && !this.ghost && !this.aboard ? this.riding(dt, l, dx, dy, tier, scene) : null;
    if (R) { this.vx = R.face.x * R.v; this.vy = R.face.y * R.v; }
    else { this.ride.on = false; this.vx = lerp(this.vx, wx, k); this.vy = lerp(this.vy, wy, k); }
    // (a punch's step in, brawl.js use, plan B8: along the blow at its own speed while it lasts, and still the moment it ends,
    // or the speed left would carry the body on into whom it hits. Through the same collision as any step)
    const Lg = this.lunge;
    if (Lg) { if (Lg.left > 0.001 && Lg.until > now && !rising && !R && !this.swim && dt > 0) { const v = Math.min(Lg.v, Lg.left / dt); Lg.left -= v * dt; this.vx = Lg.x * v; this.vy = Lg.y * v; } else { if (!R) this.vx = this.vy = 0; this.lunge = null; } }
    // (shoved back by a blow, brawl.js hurtMe, plan B12: over its time, eased out, through the same collision; the keys wait.
    // kbUntil: the body draws no walk meanwhile, actors.js; the guard's planted feet step back)
    const K = this.kb;
    if (K) { if (K.t < K.T && !R && !this.swim && !this.down && dt > 0) { const a = kbAt(K, K.t), b = kbAt(K, (K.t += dt)), v = (b - a) / dt; this.vx = K.x * v; this.vy = K.y * v; } else { if (!R && !this.down) this.vx = this.vy = 0; this.kb = null; } }
    // (a vault that carries the body over the fence, speedvault.js assistVault: at its own speed until the far side)
    const G = this.vault?.go ? this.vault : null;
    if (G && G.cut === undefined && G.t < G.out && this.airborne && !this.mount) { this.vx = G.go.x * G.v; this.vy = G.go.y * G.v; }
    const p = { x: this.x + this.vx * dt, y: this.y + this.vy * dt };
    let near = null;
    const ask = this.vaultAsk; this.vaultAsk = false;
    // (near what is dug: where the feet really are, for the walls of the holes and the heaps of earth)
    // (swimming, the feet are floating: only what sticks out of the water stops one, see CLIMB)
    const dug = !this.boat && !this.ghost && !!scene.digNear?.(this.x, this.y), feet = !dug ? 0 : this.swim ? this.wl - STEP_UP - 0.02 : scene.surfaceAt(this.x, this.y) + this.z;
    if (!this.boat && !this.ghost) {
      // (the rocks do not stop one: one climbs on top; and jumping, on foot or on horseback, one passes over the
      // fences)
      near = scene.collidersNear(p.x, p.y);
      // (a jump just begun on foot, with a fence ahead it clears: a speed vault, speedvault.js. Not with anything in the arms
      // (they hop nothing), crouched, pushing, wading deep or in the water)
      if (ask && !this.mount && !this.swim && !this.carrying && !this.pushing && !this.crouch && !(this.depth > 0.3) && this.vz > 0) {
        const hop = HOP - (this.z - this.floor);
        let V = this.perch ? null : planVault(this.x, this.y, this.vx, this.vy, this.vz, GRAVITY, hop, RADIUS, near, this.rightBusy);
        // (too slow to clear it, or standing at it: carried over, the way the keys point or, with none, the way it faces)
        if (!V && !this.perch) {
          const F = l > 0 ? { x: dx / l, y: dy / l } : this.face, fl = Math.hypot(F.x, F.y) || 1;
          V = assistVault(this.x, this.y, F.x / fl, F.y / fl, Math.hypot(this.vx, this.vy), !(l > 0), this.vz, GRAVITY, hop, RADIUS, near, this.rightBusy);
          if (V) { this.vx = V.go.x * V.v; this.vy = V.go.y * V.v; p.x = this.x + this.vx * dt; p.y = this.y + this.vy * dt; }
        }
        if (V) { V.seq = ++this.vaultSeq; this.vault = V; }
        // (no fence: something ahead to climb onto, climb.js. From there on it is the climb that moves the body)
        else if (this.climbUp(scene, l > 0 ? dx / l : 0, l > 0 ? dy / l : 0)) return;
      }
      const high = this.mount ? this.z - this.floor > 0.2 && (!R || R.clears) : this.z - this.floor > HOP;
      // (with something in the arms no fence is hopped: through the gate; riding, the big thing goes behind the saddle and the
      // horse jumps as always. Pushing the wheelbarrow the rocks and the tower stairs are walls: you would climb them and it not)
      // (riding, a tall rock is a wall too: the horse does not climb it. A small one it goes through, as before)
      // (a bed or a crib, on foot: not while over it, nor while sliding off it. matOver: those over last frame, within reach
      // (high enough, every bed is «over» far away too); matSlip: those one slides off, until landing)
      if (this.matSlip && (!this.airborne || this.mount || this.pushing)) this.matSlip = null;
      const was = this.matOver, onFoot = !this.mount && !this.pushing;
      this.matOver = null;
      const offMat = c => {
        const M = c.mattress;
        if (!onFoot) return false;
        if (overMattress(M, this.x, this.y, this.z)) { if (distTo(M.foot, this.x, this.y) < RADIUS + 0.5) (this.matOver ||= []).push(M); return true; }
        if (was?.includes(M) && this.airborne && !this.matSlip?.includes(M)) (this.matSlip ||= []).push(M);
        return !!this.matSlip?.includes(M);
      };
      // (up on something, or jumping onto it: what the feet are over does not stop one, only what sticks up out of it; climb.js)
      if (this.aloft(scene)) { near = near.filter(c => !this.clears(c, scene)); this.slipBy(p, dt); }
      // (the inn's upper floor, world/inn.js: its walls and furniture, for the player up there only)
      collide(p, near.filter(c => (c.top === undefined || this.pushing || (R && !c.spiral && c.top >= ROCK_TOP)) && !c.dig && !c.pond && !(high && c.low && !(this.carrying && !this.mount)) && !(c.zmax !== undefined && this.z > c.zmax) && !(c.zmin !== undefined && this.z < c.zmin) && !(c.mattress && offMat(c))), RADIUS);   // (zmax: what only stops one low down; zmin: up there only; mattress: a bed jumped onto, on foot)
      if (this.matSlip) for (const M of this.matSlip) this.slipOff(M, p, dt);
      if (!this.mount) for (const c of near) if (c.mattress && c.mattress.over > c.mattress.h) this.keepIn(c.mattress, p);
      if (dug) collide(p, scene.digWalls(p.x, p.y, feet, this.airborne ? 0.05 : STEP_UP), RADIUS);   // (in the air, without the step: one climbs what the jump gives)
    }
    if (near && this.aloft(scene)) this.stepAcross(p, scene);
    // (the horse hit something: head on at speed, a stumble)
    if (R) this.hit(R, dt, p);
    // In a boat, not going ashore; on horseback, not entering what covers the horse; on foot one swims (in the world:
    // in the caves, blocked are their walls). If possible, slide along the bank
    const world = !!scene.waterDepth;
    // (and with something in the arms, on foot, into nothing that would have to be swum: carry.js)
    // (and pushing the wheelbarrow, into nothing deeper than BARROW.DEEP)
    const deepH = this.driving ? CART.DEEP : HORSE_DEEP;   // (with the cart behind, the horse goes into nothing it could not pull it through)
    const blocked = this.ghost ? null : this.boat ? (x, y) => !(scene.boatWater ? scene.boatWater(x, y) : scene.water?.(x, y)) : world ? (this.mount ? (x, y) => wetAt(scene, x, y) >= deepH : push && !this.swim ? (x, y) => scene.waterDepth(x, y) >= BARROW.DEEP || this.pondDeep(x, y, BARROW.DEEP) : this.carrying && !this.swim ? (x, y) => scene.waterDepth(x, y) >= SWIM_IN || this.pondDeep(x, y, SWIM_IN) : null) : scene.blocked?.bind(scene);
    if (blocked) {
      const wet = (x, y) => blocked(x, y) || blocked(x + RADIUS, y) || blocked(x - RADIUS, y) || blocked(x, y + RADIUS) || blocked(x, y - RADIUS);
      // (on horseback already in deep water, taken there some other way: so it can get out toward shallower water, and
      // not stay still forever; toward deeper, no, or one would ride along the seabed. Also sliding: the bottom does not
      // always rise straight toward the bank)
      const out = (this.mount || this.carrying || push) && world && wet(this.x, this.y), here = out ? wetAt(scene, this.x, this.y) : 0;
      // (in a boat, along a dug channel only if the hull fits: see scenes.js, boatFits. If it is already where it does not
      // fit, moored there before it narrowed, one rows as always, so as to be able to get out)
      const fits = this.boat && scene.boatFits && scene.boatFits(this.x, this.y) ? (x, y) => scene.boatFits(x, y) : null;
      const ok = (x, y) => (!wet(x, y) || (out && wetAt(scene, x, y) <= here)) && (!fits || fits(x, y));
      if (!ok(p.x, p.y)) {
        if (ok(p.x, this.y)) p.y = this.y;
        else if (ok(this.x, p.y)) p.x = this.x;
        else { p.x = this.x; p.y = this.y; }
      }
    }
    // (under a frozen pond's ice: not where there is no room between the ice and the bed, unless it is no worse than here)
    if (this.iceIn && this.swim) {
      const room = (x, y) => Math.min(this.pondAt(x, y), this.pondAt(x + RADIUS, y), this.pondAt(x - RADIUS, y), this.pondAt(x, y + RADIUS), this.pondAt(x, y - RADIUS));
      const here = Math.min(ICE_ROOM, room(this.x, this.y)), ok = (x, y) => room(x, y) >= here;
      if (!ok(p.x, p.y)) { if (ok(p.x, this.y)) p.y = this.y; else if (ok(this.x, p.y)) p.x = this.x; else { p.x = this.x; p.y = this.y; } }
    }
    if (scene.bounds) { p.x = clamp(p.x, scene.bounds.x0, scene.bounds.x1); p.y = clamp(p.y, scene.bounds.y0, scene.bounds.y1); }
    // The wheelbarrow's box: a step that puts it further into something is not taken (sliding along x or y, if one does not)
    const B = push && near ? barrowColliders(near, this.x, this.y) : null, bfeet = dug && !this.swim ? feet : null;
    if (B) {
      const f = this.face, pen = (x, y) => barrowPen(scene, B, x, y, f.x, f.y, bfeet), was = pen(this.x, this.y);
      if (!penOk(pen(p.x, p.y), was)) {
        if (penOk(pen(p.x, this.y), was)) p.y = this.y;
        else if (penOk(pen(this.x, p.y), was)) p.x = this.x;
        else { p.x = this.x; p.y = this.y; }
      }
    }
    // The cart's body (driving): where the step would drag it; a step that puts it further into something is not taken
    const CV = R && this.driving && this.cartPose && near ? this.cartPose : null;
    this.cartHit = false;
    if (CV) {
      const C = barrowColliders(near, CV.x, CV.y), cdug = !!scene.digNear?.(CV.x, CV.y), was = cartPen(scene, C, CV.x, CV.y, CV.yaw, cdug);
      const pen = (x, y, from = CV) => { const n = cartFollow(from, x, y, NEXT); return cartPen(scene, C, n.x, n.y, n.yaw, cdug); };
      const blocked = !penOk(pen(p.x, p.y), was);
      let swung = false;
      if (blocked) for (const a of CART_SWING) {
        const ox = CV.x - this.x, oy = CV.y - this.y, ca = Math.cos(a), sa = Math.sin(a);
        SWUNG.x = this.x + ox * ca - oy * sa; SWUNG.y = this.y + ox * sa + oy * ca; SWUNG.yaw = CV.yaw - a; SWUNG.roll = CV.roll;
        if (penOk(cartPen(scene, C, SWUNG.x, SWUNG.y, SWUNG.yaw, cdug), was) && penOk(pen(p.x, p.y, SWUNG), was)) { CV.x = SWUNG.x; CV.y = SWUNG.y; CV.yaw = SWUNG.yaw; swung = true; break; }
      }
      if (blocked && !swung) {
        if (penOk(pen(p.x, this.y), was)) p.y = this.y;
        else if (penOk(pen(this.x, p.y), was)) p.x = this.x;
        else { p.x = this.x; p.y = this.y; }
        this.cartHit = true;
      }
    }
    const moved = Math.hypot(p.x - this.x, p.y - this.y);
    if (R && moved < Math.abs(R.v) * dt * 0.6) R.v = R.v < 0 ? -moved / dt : Math.max(moved / dt, Math.min(R.v, SLIP_V));   // (stopped by something: it slips along it slowly; a glancing touch goes on at its speed)
    if (tier && !this.crouch && !this.mount && !this.boat) this.onExert?.(moved * EXERT[tier]);   // (running makes one hungry)
    // (on passing from one tile to another next to what is dug, the feet stay at their height: to a lower one one falls; to a
    // slightly higher one, z stays below 0 and rises smoothly, like a step)
    // (in what is dug and on entering or leaving it, the feet already go like that at their height: in a channel's water, the
    // water does not move them again, see inWater)
    const pit = dug && (scene.digH(Math.floor(this.x), Math.floor(this.y)) !== null || scene.digH(Math.floor(p.x), Math.floor(p.y)) !== null);
    if (pit && (Math.floor(p.x) !== Math.floor(this.x) || Math.floor(p.y) !== Math.floor(this.y))) this.z = feet - scene.surfaceAt(p.x, p.y);
    else if (this.perch && !this.mount && !this.swim && world) this.z += groundOf(scene, this.x, this.y) - groundOf(scene, p.x, p.y);   // (up on something, the ground under it does not lift one)
    this.x = p.x; this.y = p.y;
    if (CV) cartFollow(CV, this.x, this.y);   // (and the cart comes after it)
    if (R) { this.byHole = dug; this.rideNear = near; this.rideScene = scene; }
    this.inWater(dt, keys, scene, world, pit, l ? speed * l : 0);
    // (for needs.js stamina, from the gated tier: sprinting or jogging on foot; swimming fast, not while going down)
    const going = this.moving, afoot = going && !this.swim && !this.crouch && !this.mount && !this.boat && !this.aboard && !this.pushing;
    this.sprinting = afoot && tier === 2;
    this.jogging = afoot && tier === 1;
    this.fastSwim = tier === 2 && going && this.swim && !keys.dive;
    this.gait = going && !this.crouch && !this.aboard ? (R ? GT[R.gait] : tier) : 0;
    // (pushing, where the keys point, not where it goes: it goes only along the wheelbarrow)
    const kx = push ? dx : wx, ky = push ? dy : wy;
    let want = null;
    if (sx || sy || st) { const fl = Math.hypot(kx, ky); if (fl > 1e-9) { want = { x: kx / fl, y: ky / fl }; this.dir = [kx, ky]; } }
    // Up or down: from behind or from the front; only to the sides: in profile
    // It faces where it walks: 8 directions (front, back, the two profiles and the four diagonals)
    if (sx || sy) [this.view, this.flip] = viewFor(sx, sy);
    // In first person one faces where the camera looks (and what is ahead is what is seen)
    if (CAM.first) { const [fx, fy] = screenToWorld(0, -1); want = { x: fx, y: fy }; this.dir = [fx, fy]; [this.view, this.flip] = viewFor(0, -1); }
    if (R) { this.face = R.face; this.dir = R.dir; this.pushPen = 0; }   // (the horse turns at its own rate: the camera and the keys only say where to)
    else if (!push) { if (lock) { this.face = { x: lock.x, y: lock.y }; this.dir = [lock.x, lock.y]; } else if (want) this.face = want; this.pushPen = 0; }
    else { this.turnPushed(want, dt, scene, B, bfeet); this.dir = [this.face.x, this.face.y]; }   // (the body faces as the wheelbarrow does: the drawing turns it by dir)
    // What one stands on: climbing onto a rock, one rises with it (fast, without jumping); going down a little, one
    // goes down with it; if not, one falls
    this.floor = near && !this.mount && !this.swim ? floorAt(this.x, this.y, near, this.z) : 0;
    if (!this.mount && !this.swim) { const f = scene?.upperFloor?.(this.x, this.y, this.z); if (f != null) this.floor = Math.max(this.floor, f); }   // (an upper floor one built: world/storey.js)
    if (near) this.onTop(scene);   // (what one has climbed onto: climb.js)
    if (this.ice > this.floor) this.floor = this.ice;   // (a dell's pond frozen over: on its ice, at the water's level; inWater)
    // (half way up a builder's ladder: climbing, three/actors.js draws it)
    this.climbing = !!near && !this.mount && this.floor > 0.15 && this.floor < SCAFF_H - 0.08 && near.some(c => c.stair?.ladder && stairHeight(c.stair, this.x, this.y) !== null);
    this.tower = towerIn(near, this.x, this.y);
    // (a vault's clock, speedvault.js: gone with anything that takes the feet off it; cut short, fading, if the keys let go
    // before the rail (the hop would land short of it). Its feet down, as drawn, sound as a step: the jump may go on a moment)
    const V = this.vault;
    if (V && dt > 0) {
      V.t += dt;
      if (this.swim || this.mount || this.boat || this.aboard || this.pose || this.down || this.carrying || this.ghost || V.t > V.D + 1.5 || (V.cut !== undefined && V.t > V.cut + VAULT.CUT_S)) this.vault = null;
      else if (V.cut === undefined && V.t < V.mid && Math.hypot(this.vx, this.vy) < V.v * VAULT.cutV) V.cut = V.t;
      else if (V.cut === undefined && V.t >= V.D && V.t - dt < V.D && this.airborne) Audio.step(this.stepKind?.() ?? (this.inside || this.underRoof));
    }
    if (this.swim) {   // (swimming one does not jump or fall: one floats; how far one sinks goes apart, in sink)
      this.z = 0; this.vz = 0;
      return;   // (the strokes, with their drops and their sound, are handled by the drawing: three/actors.js, swimY)
    }
    if (this.vz === 0 && this.z - this.floor < 0.3) { this.z += (this.floor - this.z) * Math.min(1, dt * 14); if (Math.abs(this.z - this.floor) < 0.005) this.z = this.floor; }
    // The jump: up and down with gravity (in the air the steps make no sound)
    else if (this.z > this.floor || this.vz > 0) {
      this.vz -= GRAVITY * dt;
      this.z += this.vz * dt;
      // (after a vault, its feet were down already: no second step, see above)
      if (this.z <= this.floor) { if (this.vz < -9) this.onFall?.(-this.vz); const hard = this.vz < -2, quiet = !!this.vault && this.vault.cut === undefined && this.vault.t >= this.vault.D; this.z = this.floor; this.vz = 0; if (hard) { if (!quiet) Audio.step(this.stepKind?.() ?? (this.inside || this.underRoof)); if (!this.floor) this.onLand?.(); } }
    }
    // (the jump over: the vault too. Down sooner than drawn, on something higher, it fades)
    if (this.vault && !this.airborne && this.vz === 0) { if (this.vault.t >= this.vault.D) this.vault = null; else if (this.vault.cut === undefined) this.vault.cut = this.vault.t; }
    const before = Math.floor(this.step);
    // (one footstep every stepLen metres: two units of step, the sound on the odd ones; a vault's feet down, while the jump
    // goes on, too)
    this.step = moved < 0.002 ? 0 : this.step + moved * 2 / stepLen(dt > 0 ? moved / dt : 0);
    if ((!this.airborne || (this.vault && this.vault.cut === undefined && this.vault.t >= this.vault.D)) && !this.mount && Math.floor(this.step) !== before && Math.floor(this.step) % 2 === 1) { if ((this.wading && this.depth > 0.12) || this.pond > 0.12) Audio.wade(); else Audio.step(this.stepKind?.() ?? (this.inside || this.underRoof)); }   // (en el agua, chapoteando; what the feet are on: game.js stepKind)
  }
  // ---------- up on things (climb.js) ----------
  // What there is to stand on round here: looked up again every metre and every half second; only while high or climbing
  topsNear(scene) {
    const T = this.tops, now = performance.now();
    if (T && T.scene === scene && now - T.at < 500 && Math.abs(T.x - this.x) + Math.abs(T.y - this.y) < 1 && !(T.cars && T.list.some(C => C.vehicle !== undefined && !scene.vehicleTops(this.x, this.y).some(V => V.id === C.vehicle && Math.abs(V.x - C.x) + Math.abs(V.y - C.y) + Math.abs(V.h - C.base) < 0.02)))) return T.list;   // (nor has a car of them been driven off)
    this.tops = { scene, x: this.x, y: this.y, at: now, list: climbables(scene, this.x, this.y) };
    this.tops.cars = this.tops.list.some(C => C.vehicle !== undefined);
    return this.tops.list;
  }
  // High enough for what is climbed to matter: up on something, falling from it, or in a jump
  aloft(scene) { return CLIMB_ON && !!scene.contentFor && !this.mount && !this.pushing && !this.swim && !this.ghost && (!!this.perch || this.slipOut || this.z > UP.step); }
  // Space: up onto what is ahead, or false (kx, ky: where the keys point, or 0, 0: where it faces)
  climbUp(scene, kx, ky) {
    if (!CLIMB_ON || !scene.contentFor || scene.upstairs?.(this.x, this.y, this.z)) return false;
    const F = kx || ky ? { x: kx, y: ky } : this.face, n = Math.hypot(F.x, F.y) || 1;
    this.tops = null;
    const g = groundOf(scene, this.x, this.y), z = this.floor, C = planClimb(scene, this.topsNear(scene), this.x, this.y, g + z, F.x / n, F.y / n, Math.hypot(this.vx, this.vy));
    if (!C) return false;
    C.seq = ++this.climbSeq; this.climb = C; this.vault = null; this.vz = 0; this.vx = this.vy = 0; this.z = z;
    return this.climbStep(0, scene);
  }
  // A step of the climb under way: along its way whatever the keys say. False: it is over, or cut short (one falls)
  climbStep(dt, scene) {
    const C = this.climb, V = C.vehicle !== undefined ? scene.vehicleTops?.(this.x, this.y)?.find(v => v.id === C.vehicle) : null;
    if (this.mount || this.boat || this.aboard || this.pose || this.down || this.ghost || this.swim || (C.at && Math.abs(this.x - C.at[0]) + Math.abs(this.y - C.at[1]) > 0.5) || (C.vehicle !== undefined && !(V && Math.hypot(V.x - C.vx, V.y - C.vy) < 0.12))) { this.climb = null; this.perch = 'thing'; this.floor = 0; return false; }
    C.t += dt;
    const S = climbAt(C), Q = climbPoint(C, S.root[0], S.q, Math.max(S.root[1], -C.h)), was = C.was;
    this.vx = this.vy = 0; this.vz = 0; this.gait = 0; this.sprinting = this.jogging = this.fastSwim = false; this.step = 0; this.climbing = false; this.crouch = false; this.faceLock = this.lunge = null;
    this.x = Q[0]; this.y = Q[1]; C.at = [Q[0], Q[1]];   // (moved by anything else meanwhile, a teleport: the climb is over)
    this.z = this.floor = Math.max(0, Q[2] - groundOf(scene, Q[0], Q[1]));   // (its floor goes with it: it is not a jump, nor a fall)
    this.face = { x: C.fx, y: C.fy }; this.dir = [C.fx, C.fy]; this.perch = 'thing';
    // (the hands taking hold and the feet up there sound as steps)
    const u = climbU(C), hit = k => was < k && u >= k;
    if (C.kind && hit(C.kind === 1 ? 0.2 : 0.24)) Audio.swish();
    if (hit(C.kind ? 0.66 : 0.42) || hit(0.92)) Audio.step(this.stepKind?.() ?? (this.inside || this.underRoof));
    C.was = u;
    if (C.t < C.T) return true;
    this.climb = null; this.tops = null;
    return true;
  }
  // Does c, a collider near, not stop one as high as this?
  clears(c, scene) {
    if (c.top !== undefined || c.dig || c.pond || c.mattress || c.stair) return false;
    const list = this.topsNear(scene), feet = groundOf(scene, this.x, this.y) + this.z;
    if (this.perch === 'roof' && this.z - this.floor < 0.4) return !(c.piece && !c.wall);   // (a roof: only its chimney)
    if (c.low) return !!this.perch && this.z > 0.95;
    const C = ownerOf(list, c);
    // (standing on one thing, another beside it, a table by its chair, does not push one off: stepAcross stops one going into it; falling beside it, slipBy eases one out)
    return !!C && (((!!this.perch || this.slipOut) && C.kind === 'thing') || feet >= C.base + C.lo - 0.1);
  }
  // Falling beside what one was on: out of its collider little by little, not at once on landing
  slipBy(p, dt) {
    const falling = this.perch && this.perch !== 'roof' && this.vz < -0.5 && this.z - this.floor >= 0.25;
    if (!falling && !this.slipOut) return;
    const list = this.topsNear(this.tops.scene), feet = groundOf(this.tops.scene, p.x, p.y) + this.z;
    if (standAt(list, p.x, p.y, feet + UP.step)) { this.slipOut = false; return; }
    const q = { x: p.x, y: p.y };
    collide(q, this.tops.scene.collidersNear(p.x, p.y).filter(c => !c.wall && ownerOf(list, c)), RADIUS + 0.01);
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), k = d > 1e-6 ? Math.min(1, UP.slip * dt / d) : 0;
    p.x += dx * k; p.y += dy * k;
    if (this.slipOut && d < 0.01) this.slipOut = false;
  }
  // Up on something, not into what sticks up out of it (a car's cabin, from its bonnet): along it, if that can be done
  stepAcross(p, scene) {
    const list = this.topsNear(scene), feet = groundOf(scene, this.x, this.y) + this.z;
    const bad = (x, y) => { const dx = x - this.x, dy = y - this.y, d = Math.hypot(dx, dy); return d > 1e-6 && inTheWay(list, x, y, dx / d, dy / d, feet); };
    if (!bad(p.x, p.y)) return;
    if (!bad(p.x, this.y)) p.y = this.y; else if (!bad(this.x, p.y)) p.x = this.x; else { p.x = this.x; p.y = this.y; }
  }
  // What one is up on, as the floor under the feet
  onTop(scene) {
    if (!this.aloft(scene)) { this.perch = null; return; }
    const g = groundOf(scene, this.x, this.y), S = standAt(this.topsNear(scene), this.x, this.y, g + this.z + UP.step);
    if (S && S.h - g > this.floor) { this.floor = S.h - g; this.perch = S.c.kind; }
    else if (this.perch && this.z - this.floor < 0.02) { this.perch = null; this.slipOut = true; }   // (down, on the ground or on a rock)
  }
  // Up on a roof (or in the air over it): not under it (game.js underRoof)
  get onRoof() { return this.perch === 'roof'; }
  // Just off a bed or a crib, falling beside it (matSlip): no step further into its wall, and out of it at OFF_V, so one
  // lands clear of it (what is left, little, collide pushes on landing)
  slipOff(M, p, dt) {
    const F = M.foot;
    if (distTo(F, p.x, p.y) < distTo(F, this.x, this.y)) { p.x = this.x; p.y = this.y; }
    const dx = p.x - F.x, dy = p.y - F.y, u = dx * F.ux + dy * F.uy, v = dx * F.vx + dy * F.vy;
    const eu = u - clamp(u, -F.hx, F.hx), ev = v - clamp(v, -F.hy, F.hy), d = Math.hypot(eu, ev);
    if (d < 1e-6 || d >= RADIUS) return;
    const k = Math.min(RADIUS - d, OFF_V * dt) / d;
    p.x += (eu * F.ux + ev * F.vx) * k; p.y += (eu * F.uy + ev * F.vy) * k;
  }
  // In a crib (its middle inside it: onMattress), below its rails: no step that goes further out of it (sliding along x or
  // y, if one does); out over them, with a jump (from its mattress it clears them even loaded: carry.js JUMP_MIN)
  keepIn(M, p) {
    if (this.z > M.over - ON_MAT || !onMattress(M, this.x, this.y, this.z)) return;
    const F = M.foot, d0 = distTo(F, this.x, this.y);
    if (distTo(F, p.x, p.y) <= d0) return;
    if (distTo(F, p.x, this.y) <= d0) p.y = this.y; else if (distTo(F, this.x, p.y) <= d0) p.x = this.x; else { p.x = this.x; p.y = this.y; }
  }
  // Riding, one step (horseride.js): what the keys ask, the slope and the water, what is ahead, and the horse's speed and
  // heading. l: how much the keys ask (0: nothing); (dx, dy): where, in the world. tier: gated by the load (never riding)
  riding(dt, l, dx, dy, tier, scene) {
    const R = this.ride;
    if (!R.on) { startRide(R, this.face); this.rideNear = null; }
    // (turned from outside, the bow aimed or a greeting: standing, the horse turns round to it)
    else if (this.face !== R.face) { if (R.v < 1) R.look = Math.atan2(this.face.x, this.face.y); this.face = R.face; }
    R.going = l > 0; R.tier = tier; R.mul = this.speedMul || 1; R.air = this.airborne; R.cart = !!this.driving;
    if (l > 0) { const n = Math.hypot(dx, dy) || 1; R.wx = dx / n; R.wy = dy / n; }
    const slope = slopeStep(R, dt, scene, this.x, this.y, this.depth || this.pond);
    if (slope) this.onRide?.(slope);
    const brake = this.rideNear && this.rideScene === scene ? braking(R, dt, this.lookAhead) : '';
    if (brake) this.onRide?.(brake);
    const ev = R.cart ? cartStep(R, dt) : rideStep(R, dt);
    if (R.cart && this.cartPose) clampToCart(R, this.cartPose.yaw);   // (the shafts hold it)
    if (ev) this.onRide?.(ev);
    return R;
  }
  // What is ahead (braking asks, ten times a second): the colliders of the last step, and deep water and dug walls or holes
  rideAhead(reach) {
    const R = this.ride, scene = this.rideScene, f = R.face;
    probeAhead(R, this.x, this.y, this.z, this.rideNear, reach, R.air);
    dodging(R, this.x, this.y, this.z, this.rideNear, reach);
    if (!scene.waterDepth || this.airborne) return;
    // (the water at the end of it and half way: only if one is too deep, where it starts)
    const far = Math.min(reach, R.obs), deep = Math.max(HORSE_DEEP, this.depth || this.pond), wet = d => wetAt(scene, this.x + f.x * d, this.y + f.y * d) >= deep;
    if (far > 1 && (wet(far) || wet(far / 2))) for (let d = 1; d < far + 1; d++) if (wet(d)) { R.obs = Math.max(0, d - 0.5); R.obsLow = false; R.obsAt = null; break; }
    if (!scene.digChunks?.size) return;
    for (let d = 1, h = scene.surfaceAt(this.x, this.y); d < far && d < R.obs; d++) {
      const x = this.x + f.x * d, y = this.y + f.y * d, hd = scene.surfaceAt(x, y), step = hd - h;
      if ((step > STEP_UP || step < -2 * STEP_UP) && (scene.digH(Math.floor(x), Math.floor(y)) !== null || scene.digH(Math.floor(x - f.x), Math.floor(y - f.y)) !== null)) { R.obs = Math.max(0, d - 0.7); R.obsLow = false; R.obsAt = null; return; }
      h = hd;
    }
  }
  // After the collisions (p: where it got to): hitting something head on at speed is a stumble, whatever it was; the probe
  // brakes for what it sees, so this is a sharp turn into a tree
  hit(R, dt, p) {
    if (R.v < STUMBLE_V) return;
    // (what it was pushed back by: mostly against its heading is head on, to a side is a brush past)
    const dx = this.x + this.vx * dt - p.x, dy = this.y + this.vy * dt - p.y, push = Math.hypot(dx, dy);
    if (push < 1e-3 || dx * R.face.x + dy * R.face.y < push * HEAD_ON) return;
    R.v = 0; R.slide = 0; R.fence = false;
    this.onRide?.('crash');
  }
  // The water where one is: the depth (depth), whether one wades (wading) or swims (swim), how far one sinks (sink) and
  // whether there is a bank ahead to jump onto (shore)
  // pit: one is in what is dug or has just left it (there the bottom is flat and update has already placed the feet)
  // ahead: the swimming speed the keys ask for (first person: W follows the look pitch while diving)
  inWater(dt, keys, scene, world, pit = false, ahead = 0) {
    const d = world && !this.boat && !this.aboard && !this.ghost ? scene.waterDepth(this.x, this.y) : 0;
    // (in the air, z is over the bottom of where one is: passing over a higher or lower one, one stays at the same real
    // height. So one falls into the water from the bank and gets out with a jump, instead of rising and dropping with the
    // bottom)
    if (world && !this.swim && !pit && (this.vz !== 0 || this.z > this.floor + 0.01) && d !== this.depth) {
      const base = h => (h > 0 ? WATER_Y - h : 0);   // (el fondo; en tierra, a ras: both from the level of the water there, whatever it is)
      this.z += base(this.depth) - base(d);
      if (this.z < this.floor) { this.z = this.floor; if (this.vz < 0) this.vz = 0; }
    }
    this.depth = d;
    // (a dell's pond, on foot and out of the world's water: the feet on its bed, its water over them, its level wl)
    // (frozen over, dells.js pondFrozen: no water over the feet, its ice walked on at the water's level, as a floor: update)
    // (a horse ridden onto it walks on its ice too, at the same level; unfrozen, it wades it on its bed, as a river: never past HORSE_DEEP)
    const under = world && !d && !this.boat && !this.aboard && !this.ghost && this.pondAt ? this.pondAt(this.x, this.y) || 0 : 0;
    const frozen = under > 0 && !!this.pondIce?.(this.x, this.y);
    this.iceIn = frozen && this.underIce(dt, under);
    this.ice = frozen && !this.iceIn ? under : 0;
    this.pond = this.pose || this.ice ? 0 : under;
    const pl = this.pond > 0 ? this.pondLv?.(this.x, this.y) : NaN, deep = d || (Number.isFinite(pl) ? this.pond : 0);   // (the water one is in, whichever it is)
    this.wl = Number.isFinite(pl) ? pl : world ? waterY(this.x, this.y) : WATER_Y;
    if (!this.mount && !this.pose && deep > 0) {
      // One starts swimming on entering deep water with the feet down (falling from a jump, on reaching where one
      // floats)
      if (!this.swim && deep >= SWIM_IN && this.z - this.floor <= Math.max(0.01, deep - SWIM_ROOT) && this.vz <= 0) {
        this.swim = true; this.sink = 0; this.crouch = false;
        if (this.vz < -2 || this.z > 0.2) this.onSplash?.(this.x, this.y, 16, this.wl);
        this.z = 0; this.vz = 0;
      } else if (this.swim && deep < SWIM_OUT) { this.swim = false; this.z = 0; this.vz = 0; this.sink = 0; this.crouch = false; }
    } else this.swim = false;
    this.wading = !this.swim && d > 0;
    // A channel's wall ahead (at 0.9 m), if one is in the water with what is dug nearby: how high its edge is (see CLIMB;
    // the real bank, which rises gradually, is not needed)
    const f = this.face, ax = this.x + f.x * 0.9, ay = this.y + f.y * 0.9, deepish = this.swim || (deep >= WADE_CLIMB && !this.mount), inPond = !d && deep > 0;
    // (only from the water of what is dug: from a river, to a heap of earth on the bank, there is no extra jump)
    const wall = deepish && scene.digNear?.(this.x, this.y, 1) && (inPond ? !this.pondDeep(ax, ay, SWIM_OUT) : scene.floodAt?.(Math.floor(this.x), Math.floor(this.y)) !== undefined && scene.waterDepth(ax, ay) < SWIM_OUT);
    const top = wall ? scene.surfaceAt(ax, ay) : null;
    this.bank = top !== null && top - this.wl <= CLIMB_MAX ? top : null;
    if (!this.swim) { this.sink = 0; this.dive = 0; this.forceRise = false; this.shore = false; return; }
    // (in a pond too shallow to dive in, the head stays out)
    const dd = inPond && deep < POND_DIVE && !this.iceIn ? Math.min(deep, 0.55 + POND_SINK) : deep;
    if (diving) this.diveStep(dt, keys, dd, ahead);
    else {
      // With space, one rises more; crouching, one sinks (without touching the bottom)
      const want = keys.space ? -0.12 : this.crouch ? Math.min(SINK, Math.max(0, dd - 0.55)) : 0;
      this.sink += (want - this.sink) * Math.min(1, dt * 3);
    }
    const hole = this.iceIn && this.iceHole(this.x, this.y);
    if (this.iceIn && !hole) {   // (the ice over the head)
      const need = Math.min(ICE_HEAD - this.sink - this.dive, ICE_PUSH * dt), s = Math.max(0, Math.min(need, SINK - this.sink));
      if (need > 0) { this.sink += s; this.dive += need - s; }
    }
    // The bank: ahead one finds footing
    this.shore = this.iceIn ? hole : inPond ? !this.pondDeep(ax, ay, SWIM_OUT) : scene.waterDepth(ax, ay) < SWIM_OUT;
    this.onExert?.(Math.hypot(this.vx, this.vy) * dt * 0.04);   // (swimming tires a little more than walking)
  }
  // In a frozen pond, under m deep here: is one in its water (under the ice, or in a hole in it) and not on the ice? Going in: the
  // crouch pressed on a hole, on foot with the hands free. One who is under when it freezes over stays under, and in both cases there
  // is a hole in that pond: none (the day's first ice, the holes of the day before closed), it opens where one is
  underIce(dt, under) {
    const was = this.wasCrouch;
    this.wasCrouch = this.crouch;
    if (!diving || !this.iceHole || this.mount || this.pose) return false;
    if (!this.swim) {
      if (!this.crouch || was || this.carrying || this.pushing || this.airborne || under < ICE_ROOM || !this.iceHole(this.x, this.y)) return false;
      this.swim = true; this.sink = this.dive = 0; this.crouch = false; this.z = 0; this.vz = 0;
      this.onSplash?.(this.x, this.y, 8, this.pondLv?.(this.x, this.y));
      return true;
    }
    if (!this.iceIn && !this.headUnder) return false;
    this.iceKeep?.(this.x, this.y);
    return true;
  }
  // Is a dell's pond (not frozen) least m deep or more at (x, y)?
  pondDeep(x, y, least) { return !!this.pondAt && this.pondAt(x, y) >= least && !this.pondIce?.(x, y); }
  // Diving, one step (see DIVE_*): d is the water's depth here, ahead the swimming speed asked for
  diveStep(dt, keys, d, ahead) {
    const room = Math.max(0, d - DIVE_BED - SINK);   // (dive's limit here: the bed, which pushes a diver up as it rises)
    let v = 0;                                       // metres down (+) or up (-) this step
    const up = this.forceRise || keys.space;
    if (up) v = -DIVE_UP * dt;
    else if (keys.dive) v = DIVE_DOWN * dt;
    // (first person, swimming forwards: looking down goes down, looking up comes up)
    if (!this.forceRise && CAM.first && keys.up && ahead > 0 && Math.abs(CAM.look) > DIVE_PITCH) v -= Math.sin(CAM.look) * ahead * dt;
    if (v > 0) {
      const s = Math.min(v, Math.max(0, Math.min(SINK, d - 0.55) - this.sink));   // (sink fills first, as it did crouching)
      this.sink += s; this.dive += v - s;
    } else if (v < 0) {
      const u = Math.min(-v, this.dive);   // (dive empties first; then sink, up to -0.12 with Space)
      this.dive -= u;
      const rest = -v - u;
      if (rest > 0) this.sink = Math.max(up ? -0.12 : 0, this.sink - rest);
    } else if (this.dive > 0) this.dive = Math.max(0, this.dive - DIVE_DRIFT * dt);   // (nothing held: a slow drift up)
    else this.sink += (0 - this.sink) * Math.min(1, dt * 3);   // (at the surface, nothing held: floating as always)
    this.dive = Math.min(this.dive, room);
    if (this.dive < 1e-4) this.dive = 0;
    this.sink = Math.min(this.sink, Math.max(0, Math.min(SINK, d - 0.55)));   // (into shallower water, the bed lifts it too)
    if (this.forceRise && this.sink + this.dive <= HEAD_UNDER) this.forceRise = false;   // (the head is out: needs.js breathes)
  }
  // Pushing, the body and the wheelbarrow turn towards want at BARROW.TURN at most, and only as far as the box does not go
  // further into something (half, a quarter, or nothing). face is then the wheelbarrow's heading
  turnPushed(want, dt, scene, B, feet) {
    const f = this.face, pen = g => (B ? barrowPen(scene, B, this.x, this.y, g.x, g.y, feet) : 0), was = pen(f);
    this.pushPen = was;
    if (!want) return;
    const a0 = Math.atan2(f.x, f.y);
    let da = Math.atan2(want.x, want.y) - a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    const max = BARROW.TURN * dt;
    da = clamp(da, -max, max);
    if (Math.abs(da) < 1e-6) return;
    for (const k of [1, 0.5, 0.25]) {
      const a = a0 + da * k, g = { x: Math.sin(a), y: Math.cos(a) };
      if (penOk(pen(g), was)) { this.face = g; return; }
    }
  }
  // (game.update skips update while busy, in a dialogue or in a pose: no stale running or fast swimming for needs.js)
  stop() { this.vx = this.vy = 0; this.ride.v = 0; this.ride.slide = 0; this.ride.gait = 0; this.sprinting = this.fastSwim = this.jogging = false; this.gait = 0; }
  toSave() {
    return { name: this.name, look: this.look, x: +this.x.toFixed(2), y: +this.y.toFixed(2), inside: this.inside, view: this.view === 'side' ? 'front' : this.view, boat: !!this.boat || !!this.aboard, mount: !!this.mount, horseId: this.horseId, horseCoat: this.horseCoat, horseBags: this.horseBags, spawn: this.spawn, ...((this.boat || this.aboard) && this.boatKind ? { bk: this.boatKind, bf: +(this.boatFuel || 0).toFixed(2) } : {}) };
  }
}
