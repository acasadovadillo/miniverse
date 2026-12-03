// Posturas: sentarse en una silla, tumbarse en la cama (sin dormir) y sentarse o tumbarse en el suelo (Shift held: posture).
// Mientras tanto no se anda; moverse, saltar o E (levantarse) devuelven al jugador a donde estaba.
// La postura va en p.pose = { kind: 'sit' | 'floorSit' | 'lie' | 'floorLie' | 'bath', yaw, h } y la ven los demás
// jugadores (va con su estado). h: la altura del cuerpo sobre el suelo (en la cama, sobre el colchón).
// 'bath' (Plan E §4.1): sitting in a tub, p.bathing set; body.js runs the bath. On the network it goes as a sit (index 0)
// plus st.ba, so an old client sees someone sitting in the tub (live.js)
import { keys } from './input.js';
import { dirOf, sideOf } from './world/fit.js';
import { nearX } from './world/planet.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { poseTime, RISE_LOCK } from './posemotion.js';
import { floorAt } from './entities.js';

const LIE_END = 0.7;   // m: a body lain on the floor reaches a little further than this from where one stood, both ways (head and feet)
const SEAT = 0.14, BENCH = 0.17, STOOL = 0.27, SOFA = 0.1, BARBER = 0.2, PEW = 0.1, BED = 0.6, FLOOR_LIE = 0.14, FLOOR_SIT = -0.28;
// (in a tent: across from the bedding's middle, toward the pillow; the body over the quilt. On a jetty's edge: the hip on the planks)
const TENT_U = -0.18, TENT_Z = 0.55, TENT_H = 0.2, EDGE = -0.3;
// (the tent's canvas, three/places3d.js tent: half its length and half its width; where one stands before its mouth to go in,
// and comes out to; how far out from its sides one goes round it; s walking there at most, at the stroll)
const TENT_L = 0.95, TENT_W = 0.96, MOUTH = 0.55, ROUND = 0.6, ARRIVE = 0.14, TURN = 0.3, GIVE_UP = 6;
const BATH = 0.12, BATH_HIP = 0.85;   // the bather's h, and from the tub's anchor along its length to the hips (the taps' end at the feet)

export class Rest {
  constructor(game) { this.game = game; }
  get p() { return this.game.player; }
  reset() { this.cancelWalk(); if (this.p) { this.p.pose = null; this.p.sleeping = false; this.p.bathing = false; } this.twin = null; }
  // Mirando hacia (dx, dy): el ángulo del modelo (z+ hacia delante)
  static yaw(dx, dy) { return Math.atan2(dx, dy); }

  // En una silla: en su centro, mirando hacia donde mira ella (con el giro que tenga: o.yaw)
  // En el sofá, en la plaza que quede más cerca (la suya o la de al lado), algo más hundido (y en el sillón)
  sit(o) {
    if (this.game.carry?.refuse()) return;   // (with something in the arms: carry.js)
    const yaw = o.yaw, p = this.p;
    let [x, y] = [o.x, o.y];
    if (o.placed === 'sofa' || o.placed === 'pew') { const [sx, sy] = sideOf(yaw); if (Math.hypot(x + sx - p.x, y + sy - p.y) < Math.hypot(x - p.x, y - p.y)) { x += sx; y += sy; } }
    const soft = o.placed === 'sofa' || o.placed === 'sillon';   // (en el sofá y en el sillón, más hundido y algo más adelante)
    const barber = o.placed === 'barber_chair', pew = o.placed === 'pew', fwd = soft ? 0.05 : pew ? 0 : barber ? -0.1 : -0.04;
    this.take({ kind: 'sit', yaw, h: soft ? SOFA : o.placed === 'taburete' ? STOOL : o.placed === 'stone_bench' ? BENCH : barber ? BARBER : pew ? PEW : SEAT }, x + Math.sin(yaw) * fwd, y + Math.cos(yaw) * fwd);
  }
  // En una cama: boca arriba, con la cabeza en la almohada (la casilla de la cabecera). En la doble, del lado
  // que quede más cerca y esté libre (twin: dónde está el otro lado, para saber quién se tumba ahí: ver la familia)
  lie(o) {
    if (this.game.carry?.refuse()) return;
    const p = this.p, along = dirOf(o.yaw);
    // (como en Minecraft: con criaturas cerca no se puede descansar)
    if (this.game.gamemode === 'survival' && this.game.mobs?.near(p.x, p.y, 8)) { hud.toast('No puedes descansar: hay criaturas cerca', 'warn'); return; }
    if (o.tent || o.placed === 'tent') return this.tentLie(o);
    const foot = o.placed === 'cama_nino' ? 0.85 : 1.05;   // (de los pies a la cabecera)
    const spot = (x, y) => [x + along[0] * foot, y + along[1] * foot];
    // (a neighbour asleep in it: their house)
    if (this.game.neighbors?.people.some(n => n.asleep && !n.hidden && Math.hypot(n.x - spot(o.x, o.y)[0], n.y - spot(o.x, o.y)[1]) < 0.6)) { hud.toast(t('bed.taken'), 'warn'); return; }
    let at = spot(o.x, o.y), twin = null;
    if (o.placed === 'cama_doble') {   // (la otra mitad, a su derecha)
      const [ux, uy] = sideOf(o.yaw), sides = [[o.x, o.y], [o.x + ux, o.y + uy]].sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y)).map(s => spot(...s));
      const taken = s => this.game.live.others.some(q => q.sc === 'world' && q.entity?.pose?.kind === 'lie' && Math.hypot(nearX(q.entity.x, s[0]) - s[0], q.entity.y - s[1]) < 0.4);
      if (taken(sides[0]) && taken(sides[1])) { hud.toast('La cama ya está ocupada', 'warn'); return; }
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
    const end = way[way.length - 1];
    if (Math.hypot(p.x - end[0], p.y - end[1]) <= ARRIVE) { face(); return Promise.resolve(true); }
    return new Promise(done => { this.walk = { way, face, done, scene: this.game.scene, t: 0, best: Infinity, stuck: 0 }; });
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
    if (!p || keys.up || keys.down || keys.left || keys.right || keys.space || g.scene !== W.scene || g.busy || hud.dialogOpen || g.mode !== 'play' || p.pose || p.mount || p.swim || g.windowsOpen) { this.cancelWalk(false); return; }
    W.t += dt || 0;
    const [x, y] = W.way[0], last = W.way.length === 1, d = Math.hypot(x - p.x, y - p.y);
    if (d <= (last ? ARRIVE : TURN)) { W.way.shift(); W.best = Infinity; W.stuck = 0; if (last) this.cancelWalk(true); return; }
    if (d < W.best - 0.02) { W.best = d; W.stuck = 0; } else W.stuck += dt || 0;
    if (W.stuck > 0.6 || W.t > GIVE_UP) { this.cancelWalk(true); return; }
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
  // En el suelo, donde está, mirando hacia donde miraba. True when the posture changed (sat, lay down or got up)
  floor(kind) {
    if (this.game.carry?.refuse()) return false;
    if (this.game.gamemode === 'spectator') return false;   // (el espectador no se sienta)
    const p = this.p;
    if (!p || p.boat || p.aboard || p.mount || this.game.busy) return false;
    if (p.swim || p.depth > 0.3) { hud.toast('En el agua no', 'warn'); return false; }   // (nadando, o con el agua por las rodillas)
    const was = p.pose?.kind;
    if (was === kind) { this.stand(); return true; }
    // (up on a bed or a rock, entities.js floorAt: sat or lain up there, not sunk to the ground under it; lying, only if
    // the body's two ends are as high (it reaches a bit over LIE_END behind and ahead of where one stands, three/actors.js
    // LIE_LEN): not half of it in the air off a bed's end. From another posture, from where one stands up: back)
    const [bx, by, z] = was && this.back ? this.back : [p.x, p.y, p.floor || 0], lx = bx - p.face.x * 0.5, ly = by - p.face.y * 0.5;
    const near = z > 0.02 && kind === 'floorLie' ? this.game.scene?.collidersNear?.(bx, by) : null;
    if (near && [-LIE_END, LIE_END].some(k => Math.abs(floorAt(bx + p.face.x * k, by + p.face.y * k, near, z) - z) > 0.05)) return false;
    if (was) this.stand();
    const yaw = Rest.yaw(p.face.x, p.face.y);
    return !!this.take(kind === 'floorLie' ? { kind, yaw: yaw + Math.PI, h: FLOOR_LIE } : { kind, yaw, h: FLOOR_SIT }, kind === 'floorLie' ? lx : p.x, kind === 'floorLie' ? ly : p.y, z);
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
    this.back = [p.x, p.y, p.z || 0];   // (al levantarse, vuelve aquí; and up there, standing on a bed: entities.js floorAt)
    Object.assign(p, { pose, x, y, vx: 0, vy: 0, z, vz: 0, crouch: false, riseUntil: 0 });
    Audio.place();
    return true;
  }
  stand() {
    const p = this.p;
    if (!p?.pose) return;
    p.riseUntil = performance.now() + poseTime(p.pose.kind, '') * RISE_LOCK * 1000;   // (getting up: no walking off meanwhile, entities.js; three/actors.js draws it)
    p.pose = null;
    p.sleeping = false;   // (asleep in bed until you get up: needs.js sleep, st.zz)
    p.bathing = false;    // (in a tub: body.js, st.ba)
    this.twin = null;
    if (this.back) [p.x, p.y, p.z] = this.back;
    this.back = null;
  }
  // Moverse levanta; con una postura no se usa nada (E: levantarse). pose.min: not before (thrown off a horse, horse.js)
  update(dt) {
    this.walkOn(dt);
    const p = this.p;
    if (p?.pose && !this.game.family.scene && !(p.pose.min > this.game.time) && (keys.up || keys.down || keys.left || keys.right)) this.stand();   // (mientras salen los corazones, no)
  }
}
