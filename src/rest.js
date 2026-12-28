// Postures: sitting on a chair, lying on the bed (without sleeping) and sitting or lying on the ground (Shift held:
// posture).
// Meanwhile one does not walk; moving, jumping or E (getting up) return the player to where they were.
// The posture goes in p.pose = { kind: 'sit' | 'floorSit' | 'lie' | 'floorLie' | 'bath', yaw, h } and the other
// players see it (it goes with their state). h: the body's height above the floor (in the bed, above the mattress).
// 'bath' (Plan E §4.1): sitting in a tub, p.bathing set; body.js runs the bath. On the network it goes as a sit (index 0)
// plus st.ba, so an old client sees someone sitting in the tub (live.js)
import { keys } from './input.js';
import { dirOf, sideOf } from './world/fit.js';
import { nearX } from './world/planet.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { poseDur, RISE_LOCK, LIE_LEN, KID_REF, lowLie } from './posemotion.js';
import { floorAt } from './entities.js';
import { collide } from './physics.js';
import { UP_H, UP_NEAR } from './world/storey.js';

const END_IN = 0.15;   // m: up on a bed or a rock, the two points checked are this far in from the lying body's ends
// Lying back from sitting on the floor: the hip stays where it sat and the head goes where the back was. If that is in a
// wall, a fence, a bed's side or a rock (BODY_R round), the body goes forward along where it faced, by SLIDE_STEP up to
// SLIDE_MAX, until the head and the back are clear; never so far that the legs go into what is ahead (then as far as they
// let), and it lies where it is if the back is never clear. ROCK_OVER: a rock rising more than this over the body there is
// solid to it. Without a body (the server): the hip's height and the spot's distance ahead of it (D, rest.js floor) of a 1.70 m one
const SLIDE_STEP = 0.1, SLIDE_MAX = 0.6, BODY_R = 0.12, BACK_FROM = 0.25, BACK_STEP = 0.2, ROCK_OVER = 0.2, HIP_Y = 0.9, HIP_D = 0.55;
const SEAT = 0.14, BENCH = 0.17, STOOL = 0.27, SOFA = 0.1, BARBER = 0.2, PEW = 0.1, BED = 0.6, FLOOR_LIE = 0.14, FLOOR_SIT = -0.28;
// (in a tent: across from the bedding's middle, toward the pillow; the body over the quilt. On a jetty's edge: the hip on the planks)
const TENT_U = -0.18, TENT_Z = 0.55, TENT_H = 0.2, EDGE = -0.3;
// (the tent's canvas, three/places3d.js tent: half its length and half its width; where one stands before its mouth to go in,
// and comes out to; how far out from its sides one goes round it; s walking there at most, at the stroll)
const TENT_L = 0.95, TENT_W = 0.96, MOUTH = 0.55, ROUND = 0.6, ARRIVE = 0.14, TURN = 0.3, GIVE_UP = 6;
const BATH = 0.12, BATH_HIP = 0.85;   // the bather's h, and from the tub's anchor along its length to the hips (the taps' end at the feet)
// Standing up off the floor, this much forward of where the hip was (onto the feet drawn in); out of a bed, beside it this
// far from its middle (sitting on its edge first, three/actors.js BED_EDGE, the feet ahead of the hip), m
const RISE_FWD = 0.3, BED_OUT = 0.72;

export class Rest {
  constructor(game) { this.game = game; }
  get p() { return this.game.player; }
  reset() { this.cancelWalk(); if (this.p) { this.p.pose = null; this.p.sleeping = false; this.p.bathing = false; } this.twin = null; this.hipAt = null; this.thudAt = 0; }
  // Facing (dx, dy): the model's angle (z+ forward)
  static yaw(dx, dy) { return Math.atan2(dx, dy); }

  // On a chair: at its centre, facing where it faces (with whatever turn it has: o.yaw)
  // On the sofa, in the seat that is nearest (its own or the one beside it), sunk somewhat (and in the armchair)
  sit(o) {
    if (this.game.carry?.refuse()) return;   // (with something in the arms: carry.js)
    const yaw = o.yaw, p = this.p;
    let [x, y] = [o.x, o.y];
    if (o.placed === 'sofa' || o.placed === 'pew') { const [sx, sy] = sideOf(yaw); if (Math.hypot(x + sx - p.x, y + sy - p.y) < Math.hypot(x - p.x, y - p.y)) { x += sx; y += sy; } }
    const soft = o.placed === 'sofa' || o.placed === 'sillon';   // (on the sofa and in the armchair, more sunk and a little further forward)
    const barber = o.placed === 'barber_chair' || o.placed === 'tattoo_chair', pew = o.placed === 'pew', fwd = soft ? 0.05 : pew ? 0 : barber ? -0.1 : -0.04;
    this.take({ kind: 'sit', yaw, h: soft ? SOFA : o.placed === 'taburete' ? STOOL : o.placed === 'stone_bench' || o.placed === 'iron_bench' ? BENCH : barber ? BARBER : pew ? PEW : SEAT }, x + Math.sin(yaw) * fwd, y + Math.cos(yaw) * fwd);
  }
  // On a bed: face up, with the head on the pillow (the headboard's tile). On the double one, on the side
  // that is nearest and free (twin: where the other side is, to know who lies there: see the family)
  lie(o) {
    if (this.game.carry?.refuse()) return;
    const p = this.p, along = dirOf(o.yaw);
    // (as in Minecraft: with creatures nearby one cannot rest)
    if (this.game.gamemode === 'survival' && this.game.mobs?.near(p.x, p.y, 8)) { hud.toast(t('rest.creatures_near'), 'warn'); return; }
    if (o.tent || o.placed === 'tent') return this.tentLie(o);
    const foot = o.placed === 'cama_nino' ? 0.85 : 1.05;   // (from the feet to the headboard)
    const spot = (x, y) => [x + along[0] * foot, y + along[1] * foot];
    // (a neighbour asleep in it: their house)
    if (this.game.neighbors?.people.some(n => n.asleep && !n.hidden && Math.hypot(n.x - spot(o.x, o.y)[0], n.y - spot(o.x, o.y)[1]) < 0.6)) { hud.toast(t('bed.taken'), 'warn'); return; }
    let at = spot(o.x, o.y), twin = null;
    if (o.placed === 'cama_doble') {   // (the other half, to its right)
      const [ux, uy] = sideOf(o.yaw), sides = [[o.x, o.y], [o.x + ux, o.y + uy]].sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y)).map(s => spot(...s));
      const taken = s => this.game.live.others.some(q => q.sc === 'world' && q.entity?.pose?.kind === 'lie' && Math.hypot(nearX(q.entity.x, s[0]) - s[0], q.entity.y - s[1]) < 0.4);
      if (taken(sides[0]) && taken(sides[1])) { hud.toast(t('rest.bed_taken'), 'warn'); return; }
      [at, twin] = taken(sides[0]) ? [sides[1], sides[0]] : sides;
    }
    this.take({ kind: 'lie', yaw: Rest.yaw(-along[0], -along[1]) + Math.PI, h: BED }, at[0], at[1]);
    this.twin = p.pose ? twin : null;
  }
  // In a tent (a place's, explore.js, or one built: its mouth to +z, three/places3d.js tent): on its bedding, the head on the
  // pillow at the back, the feet to the mouth. pose.tent: under its canvas, no rain nor snow (body.js)
  tentLie(o) {
    const s = Math.sin(o.yaw || 0), c = Math.cos(o.yaw || 0), at = (u, z) => [o.x + u * c + z * s, o.y - u * s + z * c];
    const [x, y] = at(TENT_U, TENT_Z);
    this.take({ kind: 'lie', yaw: o.yaw || 0, h: TENT_H, tent: true }, x, y);
    this.twin = null;
  }
  // Before lying in a tent: walking up to its mouth (round its corner from a side or from behind, never through the canvas),
  // turned to it. Resolves true there (or there already; or stopped by something on the way: in from where one is, as
  // before), false when a key, a dialogue or a change of scene stops it (game.js bed asks only then)
  toTent(o) {
    const p = this.p;
    this.cancelWalk();
    if (!p || p.pose || p.mount || p.boat || p.aboard || p.swim) return Promise.resolve(true);
    const s = Math.sin(o.yaw || 0), c = Math.cos(o.yaw || 0), at = (u, z) => [o.x + u * c + z * s, o.y - u * s + z * c];
    const dx = p.x - o.x, dy = p.y - o.y, u = dx * c - dy * s, z = dx * s + dy * c, side = u < 0 ? -1 : 1, out = TENT_W + ROUND, way = [];
    if (z < -TENT_L + 0.2 && Math.abs(u) < out) way.push(at(side * out, -TENT_L - ROUND));   // (behind it: round its back corner)
    if (z < TENT_L + 0.2) way.push(at(side * out, TENT_L + MOUTH));                          // (beside it: to its front corner)
    way.push(at(TENT_U, TENT_L + MOUTH));
    const face = () => { p.face = { x: -s, y: -c }; p.dir = [-s, -c]; };
    return this.walkWay(way, face);
  }
  // Walking a way of points ([[x, y], …], at the stroll) and turned by face() at its end: resolves true there (or there already; or
  // stopped by something on the way), false when a key, a dialogue or a change of scene stops it. giveUp: s at most (the tent's, the
  // car's way round its corners: cardoors.js)
  walkWay(way, face, giveUp = GIVE_UP) {
    const p = this.p;
    this.cancelWalk();
    const end = way[way.length - 1];
    if (!p || !end) return Promise.resolve(false);
    if (Math.hypot(p.x - end[0], p.y - end[1]) <= ARRIVE) { face(); return Promise.resolve(true); }
    return new Promise(done => { this.walk = { way, face, done, scene: this.game.scene, t: 0, best: Infinity, stuck: 0, giveUp }; });
  }
  cancelWalk(there = false) {
    const W = this.walk;
    if (!W) return;
    this.walk = null;
    if (this.p) { this.p.steer = null; if (there) { this.p.vx = this.p.vy = 0; W.face(); } }
    W.done(there);
  }
  walkOn(dt) {
    const W = this.walk, g = this.game, p = this.p;
    if (!W) return;
    if (!p || keys.up || keys.down || keys.left || keys.right || keys.space || g.scene !== W.scene || g.busy || hud.asking || g.mode !== 'play' || p.pose || p.mount || p.swim || g.windowsOpen) { this.cancelWalk(false); return; }
    W.t += dt || 0;
    const [x, y] = W.way[0], last = W.way.length === 1, d = Math.hypot(x - p.x, y - p.y);
    if (d <= (last ? ARRIVE : TURN)) { W.way.shift(); W.best = Infinity; W.stuck = 0; if (last) this.cancelWalk(true); return; }
    if (d < W.best - 0.02) { W.best = d; W.stuck = 0; } else W.stuck += dt || 0;
    if (W.stuck > 0.6 || W.t > (W.giveUp ?? GIVE_UP)) { this.cancelWalk(true); return; }
    p.steer = { x: (x - p.x) / d, y: (y - p.y) / d };
  }
  // Sitting on the edge of a jetty (explore.js jettyEdge: the spot, facing out over the water): the hip on its planks, the
  // legs hanging. pose.edge: the seat is the deck (actors.js, another player seen on it)
  edge(x, y, yaw) {
    if (this.game.carry?.refuse()) return;
    const p = this.p;
    if (!p || p.swim) return;
    if (p.pose) this.stand();
    this.take({ kind: 'sit', yaw, h: EDGE, edge: true }, x, y);
  }
  // In a tub (banera: two tiles long, the taps at the anchor's end): sitting with the back at the far end, facing the
  // taps. body.bathe checks first (the arms, the water, another bather) and runs the bath
  bathSpot(o) { const [dx, dy] = dirOf(o.yaw ?? 0); return [o.x + dx * BATH_HIP, o.y + dy * BATH_HIP]; }
  bath(o) {
    if (this.game.carry?.refuse()) return;
    const p = this.p, [dx, dy] = dirOf(o.yaw ?? 0), [x, y] = this.bathSpot(o);
    if (!p) return;
    if (p.pose) this.stand();
    this.take({ kind: 'bath', yaw: Rest.yaw(-dx, -dy), h: BATH }, x, y);
    if (p.pose?.kind === 'bath') p.bathing = true;
  }
  // On the ground, where it is, facing where it was facing. True when the posture changed (sat, lay down or got up)
  floor(kind) {
    if (this.game.carry?.refuse()) return false;
    if (this.game.gamemode === 'spectator') return false;   // (the spectator does not sit)
    const p = this.p;
    if (!p || p.boat || p.aboard || p.mount || this.game.busy) return false;
    if (p.swim || p.depth > 0.3) { hud.toast(t('rest.in_water'), 'warn'); return false; }   // (swimming, or with the water up to the knees)
    const was = p.pose?.kind;
    if (was === kind) { this.stand(); return true; }
    // (from another posture, from where one stands up: back. Between sitting and lying on the floor: the hip where it is,
    // hipAt (lying, where a wall slid it on), and the heading the body is drawn with, not the face the greeting turned (social
    // act): the hinge, both ways. From standing (/lie) or anything else, where one stands. Read before stand() clears it)
    const pair = (was === 'floorSit' || was === 'floorLie') && !!this.hipAt;
    const [bx, by, z] = was && this.back ? this.back : [p.x, p.y, p.floor || 0], h = pair ? this.hipAt : [bx, by];
    const [fx, fy] = pair ? dirOf(p.pose.yaw) : [p.face.x, p.face.y];
    let spot = null;
    if (kind === 'floorLie') {
      // (the lying frame, three/actors.js: the head at the spot − LIE_LEN·f, the feet at + a·f, a = height − LIE_LEN; the spot
      // ahead of the hip by D = hipY − a, so the hip stays and the trunk hinges back about it, the heels where they were)
      const P = this.game.view3d?.actors?.player?.person, L = P ? LIE_LEN * (P.kid ? KID_REF : 1) : LIE_LEN, hy = P?.hipY || HIP_Y;
      const D = P ? hy - (P.height - L) : HIP_D;
      // (along the body from the hip slid on by s, every BACK_STEP from `from` to `to` ahead (− behind): a thin wall is not
      // jumped over. The trunk: from BACK_FROM behind the hip to the top of the head; the legs: from the hip to the heels)
      const top = L - D, line = (s, from, to) => { const n = Math.ceil(Math.abs(to - from) / BACK_STEP); for (let i = 0; i <= n; i++) { const k = s + from + (to - from) * i / n; if (this.wallAt(h[0] + fx * k, h[1] + fy * k, z)) return true; } return false; };
      const trunk = s => line(s, -BACK_FROM, -top), legs = s => line(s, 0, hy);
      let s = 0;
      if (trunk(0)) for (let k = SLIDE_STEP; k < SLIDE_MAX + 1e-6; k += SLIDE_STEP) {
        if (legs(k)) { s = k - SLIDE_STEP; break; }   // (the feet would go into what is ahead: as far as they let)
        if (!trunk(k)) { s = k; break; }
      }   // (never clear, nothing ahead: lie where one is)
      const ax = h[0] + fx * s, ay = h[1] + fy * s;   // (the hip: where it sat, unless the wall pushed it on)
      // (up on a bed or a rock, entities.js floorAt: sat or lain up there, not sunk to the ground under it; lying, only if
      // the body's two ends are as high: not half of it in the air off a bed's end)
      const near = z > 0.02 ? this.game.scene?.collidersNear?.(ax, ay) : null;
      if (near && [-(L - D) + END_IN, hy - END_IN].some(k => Math.abs(floorAt(ax + fx * k, ay + fy * k, near, z) - z) > 0.05)) return false;
      spot = [ax + fx * D, ay + fy * D, ax, ay];
    } else if (pair) spot = h;   // (sitting up: where the hip lies, the same hinge reversed)
    if (was) this.stand(false);   // (from one posture to the next: back where one stood, not a step forward off the floor)
    const yaw = Rest.yaw(fx, fy);
    if (pair) p.face = { x: fx, y: fy };
    // (lying: facing as one sat, the head behind; no half turn: actors.js draws a hinge about the hip, not a roll)
    const ok = !!this.take(kind === 'floorLie' ? { kind, yaw, h: FLOOR_LIE } : { kind, yaw, h: FLOOR_SIT }, spot ? spot[0] : p.x, spot ? spot[1] : p.y, z);
    // (where the hip is: lying back and sitting up keep it there. Sat up after a slide, one stands up there too, not back
    // against the wall)
    if (ok) this.hipAt = kind === 'floorSit' ? [p.x, p.y] : [spot[2], spot[3]];
    if (ok && pair && kind === 'floorSit') this.back = [p.x, p.y, z];
    return ok;
  }
  // Something solid where a body lying on the floor at (x, y) would be, z up: a wall, a fence, a bed's side, a tree (what
  // stops one walking, physics.js collide; not what only stops one down at its foot), a rock rising over ROCK_OVER above
  // the body there (a dome of its top over its own r, not entities.js floorAt's wider one for walking up its edge: a tall
  // rock is a wall to the walker too, a low one is lain over), or a cave's rock
  wallAt(x, y, z = 0) {
    const sc = this.game.scene;
    if (!sc) return false;
    if (!sc.waterDepth && sc.blocked?.(x, y)) return true;
    const near = sc.collidersNear?.(x, y);
    if (!near?.length) return false;
    for (const c of near) if (c.top !== undefined && !c.spiral && !c.gallery && c.r !== undefined) { const d = Math.max(0, Math.hypot(x - c.x, y - c.y) - BODY_R); if (d < c.r && c.top * Math.sqrt(1 - (d / c.r) ** 2) > z + ROCK_OVER) return true; }
    const q = { x, y };
    collide(q, near.filter(c => c.top === undefined && !c.dig && !c.pond && !(c.zmax !== undefined && z > c.zmax) && !(c.zmin !== undefined && z < c.zmin) && !(c.mattress && z > c.mattress.h - 0.05)), BODY_R);
    return Math.hypot(q.x - x, q.y - y) > 1e-4;
  }
  // Shift alone (input.js): a tap or a hold (SHIFT_HOLD). Standing: a tap crouches, a hold sits on the floor. Crouching: a
  // tap stands up, a hold sits. Sitting on the floor: a tap gets up crouching, a hold lies down face up. Lying on the
  // floor: a tap sits up. Never on a horse, in a boat, on a chair, in a bed or in a tub (E, Space or walking get up there; in
  // the tub body.js runs the bath until then, so Shift must not end it or crouch the bather); a hold
  // while walking does nothing (walking would get up at once); in the water, only the tap's crouch, as before.
  // True when the posture changed (input.js then stops the running; nothing done leaves the gait as it was)
  posture(hold) {
    const p = this.p;
    if (!p || p.mount || p.boat || p.aboard) return false;
    const kind = p.pose?.kind;
    if (kind === 'sit' || kind === 'lie' || kind === 'bath' || p.bathing) return false;
    // (scrubbing at the water, body.js, is its own crouch: a tap ends it, standing as you were before; a hold ends it and
    // goes on to sit, so the posture's crouch and the scrub's never fight over p.crouch). Drinking on land (needs.js) is
    // the same kind of crouch, and goes the same way
    const body = this.game.body, needs = this.game.needs;
    if (body?.scrubbing) { body.stopScrub(); if (!hold) return true; }
    if (needs?.drinking?.land) { needs.stopDrinking(); if (!hold) return true; }
    if (p.swim || p.depth > 0.3) { if (hold || kind) return false; p.crouch = !p.crouch; return true; }
    if (!hold) {
      if (kind === 'floorLie') return this.floor('floorSit');
      if (kind === 'floorSit') { this.stand(); p.crouch = true; return true; }
      p.crouch = !p.crouch;
      return true;
    }
    if (kind === 'floorLie' || keys.up || keys.down || keys.left || keys.right) return false;
    return this.floor(kind === 'floorSit' ? 'floorLie' : 'floorSit');
  }
  // z: how high the body is (on the floor up on a bed or a rock: floor; a seat or a bed, 0: its pose.h says it)
  take(pose, x, y, z = 0) {
    const p = this.p;
    if (!p || p.mount || p.boat || p.aboard) return false;
    this.back = [p.x, p.y, p.z || 0];   // (on getting up, it comes back here; and up there, standing on a bed: entities.js floorAt)
    const W = this.game.world;   // (on an upper floor one built, its seats and beds are up there too: world/storey.js)
    if (z < UP_H - UP_NEAR && this.game.scene === W) z += W?.homeUp?.(p.x, p.y, p.z)?.[1] ?? (W?.upstairs?.(p.x, p.y, p.z) || 0) * UP_H;
    this.hipAt = null;   // (floor sets it again after a floorSit or a floorLie)
    Object.assign(p, { pose, x, y, vx: 0, vy: 0, z, vz: 0, crouch: false, riseUntil: 0 });
    // (the thud when the body touches the seat, the bed or the floor: three/actors.js trFrame calls thud() as the way gets
    // there; this time is in case the body is not drawn, in first person, a little after, so the drawn one comes first. By
    // the way actors.js draws: from the pose just left in this same go (stand, left), or from standing)
    const from = this.left;
    this.thudAt = performance.now() + (poseDur(from?.kind || '', pose.kind, lowLie(pose) || !!from?.low) * 0.85 + 0.15) * 1000;
    return true;
  }
  thud() { if (!this.thudAt) return; this.thudAt = 0; Audio.place(); }
  stand(onto = true) {
    const p = this.p;
    if (!p?.pose) return;
    // (getting up: no walking off meanwhile, entities.js, for most of the way three/actors.js draws (the same time, poseDur);
    // its last third, running lets them off: riseCut)
    const now = performance.now(), lock = poseDur(p.pose.kind, '', lowLie(p.pose)) * RISE_LOCK * 1000;
    p.riseUntil = now + lock; p.riseCut = { until: p.riseUntil, from: now + lock * 2 / 3 };
    this.thudAt = 0;   // (up before it touched: no thud)
    // (the pose left, for a take() in this same go, never later: from one pose to another, take's thud; and standSpot)
    this.left = { kind: p.pose.kind, low: lowLie(p.pose), pose: p.pose, scene: this.game.scene }; queueMicrotask(() => { this.left = null; });
    p.pose = null;
    p.sleeping = false;   // (asleep in bed until you get up: needs.js sleep, st.zz)
    p.bathing = false;    // (in a tub: body.js, st.ba)
    this.twin = null;
    this.hipAt = null;
    if (this.back) [p.x, p.y, p.z] = onto ? this.standSpot(this.left, this.back) : this.back;
    this.back = null;
  }
  // Where one stands up to (from the pose just left, pz, and where one stood before it, back): up off the floor, a little
  // forward onto the feet (the legs drawn in, three/actors.js tr.rise); out of a bed, beside its edge, not back where one
  // came from (one sits on the edge first and stands from there: tr.bed). Back there if that is in a wall, a tree, a rock,
  // water, or off what one sat up on
  standSpot(was, back) {
    const p = this.p, pz = was?.pose, sc = this.game.scene, P = this.game.view3d?.actors?.player?.person, kid = P?.kid ? KID_REF : 1;
    if (!pz || was.low || sc !== was.scene) return back;
    const [fx, fy] = dirOf(pz.yaw || 0), z = back[2] || 0;
    let x, y;
    if (pz.kind === 'floorLie' || pz.kind === 'floorSit') { x = back[0] + fx * RISE_FWD * kid; y = back[1] + fy * RISE_FWD * kid; }
    else if (pz.kind === 'lie') {
      const D = P ? P.hipY - (P.height - LIE_LEN * kid) : HIP_D, hx = p.x - fx * D, hy = p.y - fy * D;
      let vx = nearX(back[0], hx) - hx, vy = back[1] - hy;
      const va = vx * fx + vy * fy; vx -= va * fx; vy -= va * fy;
      const n = Math.hypot(vx, vy), out = BED_OUT * kid;
      if (n <= out) return back;
      const al = Math.max(-0.3, Math.min(0.3, va));
      x = hx + fx * al + vx / n * out; y = hy + fy * al + vy / n * out;
    } else return back;
    if (this.wallAt(x, y, z) || sc?.water?.(Math.floor(x), Math.floor(y))) return back;
    const near = z > 0.02 ? sc?.collidersNear?.(x, y) : null;
    if (near && Math.abs(floorAt(x, y, near, z) - z) > 0.05) return back;
    return [x, y, z];
  }
  // Moving gets one up; with a posture nothing is used (E: get up). pose.min: not before (thrown off a horse, horse.js)
  update(dt) {
    this.walkOn(dt);
    if (this.thudAt && performance.now() >= this.thudAt) this.thud();
    const p = this.p;
    if (p?.pose && !this.game.family.scene && !(p.pose.min > this.game.time) && (keys.up || keys.down || keys.left || keys.right)) this.stand();   // (while the hearts come out, no)
  }
}
