// The traffic of the towns (city phase 3): cars that go along the streets of the real plan, on their side and the way each street goes, that
// stop at the traffic lights and before a zebra crossing with somebody on it, keep their distance, give way where streets meet and use the
// horn when somebody stands before them; and the cars parked along the kerbs. Only round the players, and the same for all who play
// (townshare.js; far: another game moves it, here it only follows): nothing is saved. How many, by the hour, by how
// many streets there are round one and by the graphics (few and near on Low).
// The streets: world/streetnet.js. How it is all drawn: three/traffic3d.js. The people on foot: passers.js. ?trafico=0: none.
//
//   traffic.cars       the ones driving now: { x, y, h (the ground), yaw, v, k (KINDS), col, brake, … }
//   traffic.parked     the ones parked near: { x, y, h, yaw, k, col }
//   traffic.walls()    what one runs into on foot (world.trafficColliders); movers(…) what the car one drives runs into (vehicles.js)
import { inCity, streetsIn, FOOT, STREET, ROAD, SLOT, wayOf, parkOf, onLand } from './world/city.js';
import { at, linkOf, nodeOf, insetOf, zebraAt, stopM, lightOf, lampOf, clock, comes, laneOf, through, linksNear, PARK_W } from './world/streetnet.js';
import { obb, bounds } from './world/fit.js';
import { townSize } from './world/towns.js';
import { newId, track } from './townshare.js';
import { solid } from './world/walkways.js';
import { ihash } from './util.js';
import { Settings } from './settings.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { create as engineVoice, horn as hornVoice, listen, HEAR } from './enginesound.js';
import { CAM } from './camera.js';
import { apagada } from './opciones.js';
import { KINDS, COLOURS, POLICE } from './carshapes.js';

const OFF = apagada('trafico');
export { KINDS, COLOURS };
const spotKey = c => `${Math.round(c.x * 2)},${Math.round(c.y * 2)}`;   // (streettheft.js)
const COMMON = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 5, 5, 6, 7, 8, 10, 11];
const MOST = { performance: 14, balanced: 24, quality: 36 }, REACH = { performance: 115, balanced: 150, quality: 185 }, PARK_R = { performance: 75, balanced: 105, quality: 140 };
const level = () => (MOST[Settings.v.people] ? Settings.v.people : 'balanced');
const ACC = 1.9, BRAKE = 2.6, HARD = 7, GAP = 1.6, HORN_AFTER = 2.6, KNOCK = 1.6;   // m/s²; m kept behind the one before; s waiting for somebody to use the horn; m/s from which it knocks one down
const HOURS = [0.14, 0.08, 0.06, 0.06, 0.08, 0.16, 0.4, 0.8, 1, 0.9, 0.85, 0.9, 0.95, 1, 0.95, 0.7, 0.75, 0.9, 1, 1, 0.9, 0.7, 0.45, 0.25];
export const busy = h => { const a = Math.floor(h) % 24, t = h - Math.floor(h); return HOURS[(a + 24) % 24] * (1 - t) + HOURS[(a + 25) % 24] * t; };
const PT = [0, 0, 0], O = { x: 0, y: 0, ux: 0, uy: 0 }, O2 = { x: 0, y: 0, ux: 0, uy: 0 };

export class Traffic {
  constructor(game) {
    this.game = game; this.cars = []; this.parked = []; this.near = []; this.walls_ = []; this.spots = new Map();
    this.parkT = 0; this.spawnT = 0; this.fresh = true; this.was = null; this.v = 0; this.stats = { ms: 0 };
    onLand(() => { this.spots.clear(); this.parkT = 0; });
  }
  get world() { return this.game.world; }
  get off() { return OFF || !!Profile.server; }
  reset() { this.clear(); }
  mine() { return level(); }
  get share_() { return this.game.townshare; }
  hid(x, y) { return !this.seen(x, y) && !this.share_?.watched(x, y); }   // (nobody sees it come or go)
  clear() { if (this.cars.some(c => c.far == null)) this.share_?.left(1); for (const c of this.cars) this.drop(c); this.cars.length = 0; this.parked = []; this.fresh = true; this.was = null; }
  drop(c) { this.leave(c); c.engine?.stop({ now: true }); c.engine = null; c.horn?.stop(); c.gone = true; }

  // ---------- each frame ----------
  update(dt) {
    const g = this.game, p = g.player, w = this.world, t0 = performance.now();
    if (this.off || !p || g.scene !== w || g.city?.rooms.flats.up || !(dt >= 0)) { if (this.cars.length || this.parked.length) this.clear(); if (w) w.trafficColliders = null; return; }
    const S = this.share_, Q = S ? S.least(level()) : level(), R = REACH[Q];
    // (far from any street: nothing, and it is looked at now and then)
    if (this.was && Math.hypot(p.x - this.was[0], p.y - this.was[1]) > 60) { this.clear(); this.lookT = 0; }
    if ((this.lookT = (this.lookT || 0) - dt) <= 0) {
      this.lookT = 0.5;
      this.on = inCity(p.x, p.y, 160);
      const L = this.on ? linksNear(p.x, p.y, Math.min(R, 130)) : [];
      let m = 0; for (const l of L) if (l.kind !== FOOT && !l.shut) m += l.len * (l.kind === ROAD ? 0.5 : l.half > 3 ? 1.6 : l.half > 2.5 ? 1 : 0.35);
      this.share = Math.min(1, m / 2600) * townSize(p.x, p.y);
    }
    if (!this.on) { if (this.cars.length || this.parked.length) this.clear(); w.trafficColliders = null; return; }
    (this.was ||= [0, 0])[0] = p.x; this.was[1] = p.y;
    dt = Math.min(dt, 0.1);
    this.now = clock();
    this.things(p, w);
    for (const c of this.cars) if (c.far == null && !c.cop && c.l) this.think(c, dt, p);
    for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i]; if (c.far != null) this.follow(c, dt, p, R); else if (c.cop) g.police.car(c, dt, p); else if (c.l) this.move(c, dt); if (this.over(c, p, R)) { this.drop(c); this.cars.splice(i, 1); } }
    // (how many there should be)
    const want = Math.round(MOST[Q] * this.share * busy(g.days?.hour ?? 12));
    let n = 0; for (const c of this.cars) if (Math.hypot(c.x - p.x, c.y - p.y) < R * 1.15) n++;   // (another player's too; not those of this game that only they are by)
    if (this.fresh) {
      // (somebody else is here already: first theirs, which are on their way, and then what is missing)
      if (S?.near.length && (this.firstT = (this.firstT ?? 0.9) - dt) > 0) { /* wait */ }
      else { this.fresh = false; this.firstT = undefined; for (let i = 0; i < want * 3 && n < want; i++) if (this.spawn(p, R, true)) n++; }
    } else if ((this.spawnT -= dt) <= 0) { this.spawnT = 0.25; for (let i = S?.near.length ? -10 : -4; i < 6 && n < want; i++) if (this.spawn(p, R, false)) break; }
    if (n > want + 2) { const i = this.cars.findIndex(c => c.far == null && !c.cop && Math.hypot(c.x - p.x, c.y - p.y) > 45 && this.hid(c.x, c.y)); if (i >= 0) { this.drop(this.cars[i]); this.cars.splice(i, 1); } }   // (it gets late, or it is a smaller place)
    if ((this.parkT -= dt) <= 0) { this.parkT = 0.6; this.parks(p, w, PARK_R[Q]); }
    this.walls(p, w);
    this.hits(p, dt);
    this.sounds(p, w);
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }

  // ---------- coming and going ----------
  seen(x, y) {   // (is it before the camera, roughly?)
    const V = this.game.view3d, c = V?.camera?.position, e = V?.camera?.matrixWorld?.elements;
    if (!c || !e) return false;
    const dx = x - c.x, dy = y - c.z, d = Math.hypot(dx, dy) || 1;
    return d < 130 && -(dx * e[8] + dy * e[10]) / d > 0.45;
  }
  // (police.js) One of a kind, out of sight, some way off; or null
  call(p, k) { const n = this.cars.length; for (let i = 0; i < 6; i++) if (this.spawn(p, Math.min(110, REACH[level()]), false, k)) return this.cars[n]; return null; }
  spawn(p, R, any, only = -1) {
    const a = Math.random() * Math.PI * 2, d = any ? 14 + Math.sqrt(Math.random()) * (R - 14) : R * (0.62 + Math.random() * 0.46), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    const L = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
    if (!L) return false;
    const q = L[Math.floor(Math.random() * L.length)], s = q[0];
    if (s.kind !== STREET && s.kind !== ROAD) return false;
    if (Math.random() > (s.half > 3 ? 1 : s.half > 2.5 ? 0.6 : 0.2)) return false;
    const l = linkOf(s);
    let end = l.way.one ? (l.way.one > 0 ? 1 : 0) : Math.random() < 0.5 ? 1 : 0;
    // (from afar, nearly always one that comes this way: those that go off are out of sight at once)
    if (!any && Math.random() < 0.85) { at(l, l.len / 2, 0, O); const on = O.ux * (p.x - O.x) + O.uy * (p.y - O.y) > 0 ? 1 : 0; if (on !== end) { if (l.way.one) return false; end = on; } }
    if (l.shut || l.len < 9 || !comes(l, end) || !through(l, end)) return false;
    const m0 = Math.max(4, Math.min(l.len - 4, q[5] + Math.random() * q[6])), m = end ? m0 : l.len - m0;
    at(l, m0, laneOf(l, end), O);
    const dp = Math.hypot(O.x - p.x, O.y - p.y);
    if (dp < 12 || dp > R * (any ? 1 : 1.08) || (!any && dp < R * 0.9 && this.seen(O.x, O.y)) || this.share_?.watched(O.x, O.y, R * 0.8)) return false;
    let r = 0, k = 0; const fit = K => K.go * (K.id === 'bus' ? (l.half >= 3.5 && !l.way.one && l.len > 40 ? 1 : 0) : 1);
    for (const K of KINDS) r += fit(K);
    r *= Math.random(); for (k = 0; k < KINDS.length - 1 && (r -= fit(KINDS[k])) > 0; k++);
    if (only >= 0) k = only;
    const K = KINDS[k];
    for (const o of this.cars) if (Math.hypot(o.x - O.x, o.y - O.y) < K.l + KINDS[o.k].l + 4) return false;
    const own = K.own, c = this.make(newId(), k, own ? own[Math.floor(Math.random() * own.length)] : COMMON[Math.floor(Math.random() * COMMON.length)], O.x, O.y);
    c.l = l; c.end = end; c.m = m; c.v = any ? 5 : 7;
    this.place(c); c.yaw = Math.atan2(c.ux, c.uy); c.pitch = 0;
    this.cars.push(c); return true;
  }
  make(id, k, col, x, y) {
    return { id, k, K: KINDS[k], col, far: null, ver: 0, l: null, end: 1, m: 0, curve: null, cs: 0, next: null, node: null, path: null, v: 0, lat: 0, latTo: 0, sx: 0, sy: 0,
      x, y, h: 0, yaw: 0, pitch: 0, ux: 0, uy: 0, brake: false, wait: 0, stuck: 0, hornT: 0, pace: 0.85 + Math.random() * 0.3, spin: 0, turn: 0, hit: 0, tryT: 0 };
  }
  over(c, p, R) {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (c.lost) return true;
    if (c.cop) return d > 240;
    if (c.far != null) return d > R * 1.35;
    if (d > R * 1.12 + 8) return d > R * 2 || !this.share_?.watched(c.x, c.y, R);   // (another player is by it: it goes on until their game takes it)
    // (stopped for long behind something that does not go away: gone, once nobody looks)
    return (c.stuck > 14 || c.wait > 45) && d > 25 && this.hid(c.x, c.y);
  }

  // ---------- driving ----------
  // Where one is, by where it is along its link or its bend
  place(c) {
    if (c.curve) { const C = c.curve, n = C.n; let i = 1; while (i < n && C.c[i] < c.cs) i++; const t = Math.min(1, (c.cs - C.c[i - 1]) / ((C.c[i] - C.c[i - 1]) || 1)); c.x = C.x[i - 1] + (C.x[i] - C.x[i - 1]) * t; c.y = C.y[i - 1] + (C.y[i] - C.y[i - 1]) * t; const a = C.x[i] - C.x[i - 1], b = C.y[i] - C.y[i - 1], q = Math.hypot(a, b) || 1; c.ux = a / q; c.uy = b / q; return; }
    const s = c.end ? 1 : -1;
    at(c.l, c.end ? c.m : c.l.len - c.m, (laneOf(c.l, c.end)) * s + c.lat * s, O);
    c.x = O.x; c.y = O.y; c.ux = O.ux * s; c.uy = O.uy * s;
  }
  // Which way next: any street one may go into, straight on more often, the wide ones too
  choose(c) {
    const n = nodeOf(c.l, c.end), me = n.L.find(q => q.l === c.l && q.end === c.end); let T = 0; const W = [];
    if (!me) return null;
    // (and by the street one is in: left to chance they went round and round far away. Once it has gone by, away)
    const p = this.game.player, px = p.x - n.x, py = p.y - n.y, far = Math.hypot(px, py); if (far < 45) c.seen = true;
    const pull = c.seen ? (far < 90 ? -0.8 : 0) : far < 25 ? 0 : 1.9;
    for (const q of n.L) {
      if (q === me || q.l === c.l || !comes(q.l, 1 - q.end) || !through(q.l, 1 - q.end) || q.l.len < 5) continue;
      if (c.K.id === 'bus' && q.l.half < 3) continue;
      const on = -(q.ux * me.ux + q.uy * me.uy), w = (0.25 + Math.max(0, on) * 2.2) * (q.l.half > 3 ? 1.5 : q.l.half > 2.5 ? 1 : 0.3) * (on < -0.8 ? 0.05 : 1) * (pull ? Math.exp(pull * (q.ux * px + q.uy * py) / far) : 1);
      W.push([q, w]); T += w;
    }
    if (!W.length) return null;
    let r = Math.random() * T; for (const [q, w] of W) if ((r -= w) <= 0) return { n, me, q };
    return { n, me, q: W[0][0] };
  }
  // The bend from its lane to that of the next street
  bend(c) {
    const { n, me, q } = c.next, a = c.l, b = q.l, sa = c.end ? 1 : -1, eb = 1 - q.end, sb = eb ? 1 : -1, ia = insetOf(n, me), ib = insetOf(n, q);
    at(a, c.end ? a.len - ia : ia, laneOf(a, c.end) * sa + c.lat * sa, O); at(b, q.end ? b.len - ib : ib, laneOf(b, eb) * sb, O2);
    const x0 = O.x, y0 = O.y, ax = O.ux * sa, ay = O.uy * sa, x3 = O2.x, y3 = O2.y, bx = O2.ux * sb, by = O2.uy * sb, d = Math.hypot(x3 - x0, y3 - y0), k = d * 0.42, N = 10;
    const C = { n: N, x: new Float64Array(N + 1), y: new Float64Array(N + 1), c: new Float32Array(N + 1), turn: ax * by - ay * bx, on: ax * bx + ay * by, len: 0 };
    for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t, A = u * u * u, B = 3 * u * u * t, D = 3 * u * t * t, E = t * t * t; C.x[i] = A * x0 + B * (x0 + ax * k) + D * (x3 - bx * k) + E * x3; C.y[i] = A * y0 + B * (y0 + ay * k) + D * (y3 - by * k) + E * y3; if (i) C.c[i] = C.c[i - 1] + Math.hypot(C.x[i] - C.x[i - 1], C.y[i] - C.y[i - 1]); }
    C.len = C.c[N]; C.in = ia; C.out = ib;
    // (how fast it can be taken)
    C.v = C.on > 0.9 ? 10 : C.on > 0.5 ? 6.5 : 4.2;
    return C;
  }
  cross(a, b) { const r = 2.3; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) if (Math.abs(a.x[i] - b.x[j]) < r && Math.abs(a.y[i] - b.y[j]) < r) return true; return false; }
  // May it go into the junction now?
  may(c, left) {
    c.by = null; c.due = false;
    const { n, me, q } = c.next, B = (c.path ||= this.bend(c)), T = lightOf(n), now = this.game.time;
    if (n.L.length > 2 || zebraAt(c.l, c.end)) {
      if (zebraAt(c.l, c.end) && now - c.l.zebraOn[c.end] < 0.4) return false;
      if (zebraAt(q.l, q.end) && now - q.l.zebraOn[q.end] < 0.4) return false;
    }
    if (T) { const [s, t] = lampOf(T.h, me.g, this.now); if (s === 2 || (s === 1 && left > c.v * c.v / 6 + 1)) return false; }
    else if (zebraAt(c.l, c.end) && now - c.l.zebraWait[c.end] < 0.4 && left > c.v * c.v / 5) return false;   // (somebody waiting to cross)
    if (n.L.length > 2) for (const o of n.cars) {
      if (o === c || o.gone || !o.held) continue;
      if ((o.l === c.l && o.end === c.end && !o.curve) || o === c.past) continue;
      if (this.cross(o.held, B)) { c.by = o; c.due = true; return false; }
    }
    // (those another game moves: whoever is on this way in, or will be in a moment, first the lower id)
    if (n.L.length > 2) for (const o of this.cars) if (o.far != null && Math.abs(o.x - n.x) < 22 && Math.abs(o.y - n.y) < 22 && o.ux * c.ux + o.uy * c.uy < 0.75) {
      if (o.v > 0.3 && Math.hypot(o.x - n.x, o.y - n.y) < 9) return false;   // (in the junction now)
      const ahead = o.v > 0.3 && o.id < c.id ? 2 : 0;
      for (let i = 0; i <= B.n; i++) for (let t = 0; t <= ahead; t += 0.4) if (Math.hypot(o.x + o.ux * o.v * t - B.x[i], o.y + o.uy * o.v * t - B.y[i]) < (o.v > 0.3 ? 2.5 : 1.9)) return false;
    }
    // (and room past it: one of theirs that has just got into that street)
    if (n.L.length > 2) for (const o of this.cars) if (o.far != null && o.v < 6 && Math.hypot(o.x - B.x[B.n], o.y - B.y[B.n]) < o.K.l + c.K.l + 2.5 && o.ux * (B.x[B.n] - B.x[B.n - 1]) + o.uy * (B.y[B.n] - B.y[B.n - 1]) > 0) return false;
    // (whoever comes by a wider street goes first)
    if (!T && n.L.length > 2) for (const o of this.cars) if (o !== c && !o.curve && o.next?.n === n && o.l !== c.l && o.l.half > c.l.half + 0.2 && o.v > 1.5 && o.path && this.cross(o.path, B)) { const d = o.l.len - o.m; if (d < 22 && d / o.v < 3) return false; }
    // (nor before one that has long been let by nobody)
    if (n.L.length > 2) for (const o of this.cars) if (o !== c && o.due && o.wait > 12 && o.wait > c.wait + 6 && o.next?.n === n && !o.curve && o.path && this.cross(o.path, B)) return false;
    // (room for it on the other side: it never stops in the middle)
    if (n.L.length > 2) for (const o of this.cars) if (o !== c && o !== c.past && !o.curve && o.l === q.l && o.end === 1 - q.end && o.v < 2.5 && o.m - o.K.l < B.out + c.K.l * 2 + 1.2) { c.by = o; return false; }
    return true;
  }
  // (in one junction at a time: into the next one, out of the last; held: its way through it, till its tail is out)
  enter(c) { const n = c.next.n; if (c.node && c.node !== n) this.leave(c); if (!n.cars.includes(c)) n.cars.push(c); c.node = n; c.held = c.path; }
  leave(c) { if (c.node) { const i = c.node.cars.indexOf(c); if (i >= 0) c.node.cars.splice(i, 1); c.node = null; } }
  // What is on the ground round the player that a car must not run over: people, animals, the vehicles of the game
  things(p, w) {
    const g = this.game, L = this.near; L.length = 0;
    const add = (e, r, who = 0) => { if (e && !e.hidden) L.push([e.x, e.y, r, who, e]); };
    if (!p.vseat && !g.vehicles?.seat && !p.boat && g.gamemode !== 'spectator') add(p, p.mount ? 0.9 : 0.35, 1);
    if (g.live?.joined) for (const q of g.live.peers.values()) if (q.playing && q.sc === 'world' && q.entity && !q.entity.vseat) add(q.entity, 0.35, 1);
    for (const n of g.neighbors?.people || []) if (Math.abs(n.x - p.x) < 200 && Math.abs(n.y - p.y) < 200) add(n, 0.35);
    for (const a of g.ranch?.animals || []) if (!a.inside && Math.abs(a.x - p.x) < 200 && Math.abs(a.y - p.y) < 200) add(a, 0.7);
    for (const P of g.passers?.list || []) if (P.road) L.push([P.x, P.y, P.down ? 0.8 : 0.35, P.down ? 2 : 0, P]);
    const Vs = g.vehicles;
    if (Vs && !Vs.off) for (const { id, rec } of Vs.list || []) { const P = Vs.shown.get(id) || rec; if (Math.abs(P.x - p.x) < 200 && Math.abs(P.y - p.y) < 200) { const y = P.yaw ?? rec.a ?? 0, sx = Math.sin(y), sy = Math.cos(y); for (const o of [-1.2, 0.2, 1.5]) L.push([P.x + sx * o, P.y + sy * o, 1, 3, P]); } }
  }
  // How fast it should go now, and doing so
  think(c, dt, p) {
    if (c.robbed > 0) { c.robbed -= dt; c.v = 0; c.brake = true; return; }   // (somebody at its door: streettheft.js)
    const K = c.K, L = c.l; let vmax = (L.kind === ROAD ? 17 : L.half > 3 ? 11 : L.half > 2.5 ? 8 : 5.2) * c.pace, free = 200, who = null;
    if (!c.next && !c.curve) { c.next = this.choose(c); c.path = null; }
    if (c.curve) { vmax = Math.min(vmax, c.curve.v); }
    else {
      const left = L.len - c.m - K.l;   // (m from its nose to the node)
      if (!c.next) { free = Math.min(free, left - 3); if (left < 6) c.dead = (c.dead || 0) + dt; if (c.dead > 4 && this.hid(c.x, c.y)) c.lost = true; }
      else {
        const { n, me } = c.next, B = (c.path ||= this.bend(c)), need = n.L.length > 2 || zebraAt(L, c.end), s = left - stopM(n, me);
        if (c.node !== n && need) {
          if (s > -1.5 && s < c.v * c.v / (2 * BRAKE) + 7) { if ((c.tryT -= dt) <= 0) { c.tryT = 0.12; if (this.may(c, s)) this.enter(c); } }
          if (c.node !== n) { if (s > -1.5) free = Math.min(free, s); else this.enter(c); }
        }
        // (slower before a turn)
        const to = Math.max(0, L.len - c.m - B.in); vmax = Math.min(vmax, Math.sqrt(B.v * B.v + 2 * 1.7 * to));
      }
      if (c.node === c.next?.n && c.v < 1 && zebraAt(L, c.end) && this.game.time - L.zebraOn[c.end] < 0.3 && left > L.half + 6.6) free = Math.min(free, left - L.half - 7.4);
    }
    // (the ones before it)
    const hw = K.w, look = c.v * 1.6 + 14 + K.l, side = c.latTo - c.lat;
    for (const o of this.cars) {
      if (o === c || o === c.past) continue;
      const dx = o.x - c.x, dy = o.y - c.y; if (dx > look || dx < -look || dy > look || dy < -look) continue;
      const r = dy * c.ux - dx * c.uy, u = c.ux * o.ux + c.uy * o.uy; let f = dx * c.ux + dy * c.uy;
      // (another game's is drawn a little late: where it is by now. One beside the other in the same lane, each game would have its own
      // go first: the lower id does)
      if (o.far != null) { f += o.v * 0.3 * u; if (u > 0.5 && Math.abs(f) < 2.2 && Math.abs(r - side) < 1.5) { if (c.id > o.id) { free = 0; who = o; } continue; } }
      if (f <= 0) continue;
      const same = o.l === c.l && o.end === c.end && !o.curve && !c.curve;
      const half = Math.abs(u) > 0.8 ? o.K.w : o.K.l * Math.sqrt(1 - u * u) + o.K.w * Math.abs(u), long = Math.abs(u) > 0.8 ? o.K.l : o.K.l * Math.abs(u) + o.K.w;
      if (!same && (Math.abs(r - side) > hw + half + 0.25 || (u < -0.5 && Math.abs(r) > 1.7))) continue;
      const gap = f - K.l - long;
      if (gap < -1.5 && c.id < o.id && !same) continue;   // (one on the other: the younger waits)
      const s = gap - GAP + (u > 0 ? o.v * o.v * u / (2 * HARD) : 0);
      if (s < free) { free = s; who = o; }
    }
    // (the people, the animals and the vehicles in its way)
    let block = null;
    for (const T of this.near) {
      const dx = T[0] - c.x, dy = T[1] - c.y; if (dx > look || dx < -look || dy > look || dy < -look) continue;
      const f = dx * c.ux + dy * c.uy, r = dy * c.ux - dx * c.uy;
      if (f < K.l - 0.6 || Math.abs(r - side) > hw + T[2] + 0.22) continue;
      const s = f - K.l - T[2] - (T[3] === 3 ? 1.6 : 1.1);
      if (s < free) { free = s; who = T[4]; block = T; }
    }
    // (what somebody has built on the street)
    if ((c.seeT = (c.seeT || Math.random() * 0.3) - dt) <= 0) {
      c.seeT = 0.3; c.shut = 99;
      if (Math.hypot(c.x - p.x, c.y - p.y) < 70) for (let f = K.l + 0.5; f < K.l + 9; f += 1) { const x = c.x + c.ux * f, y = c.y + c.uy * f; if (solid(this.world, Math.floor(x), Math.floor(y), true)) { c.shut = f - K.l - 1; break; } }
    }
    if (c.shut < free) { free = c.shut; block = null; who = null; }
    const v = free <= 0.05 ? 0 : Math.min(vmax, Math.sqrt(2 * BRAKE * Math.max(0, free - 0.05)));
    const a = v < c.v ? -(free < c.v * c.v / (2 * BRAKE + 1) ? HARD : BRAKE + 0.8) : ACC;
    c.v = v < c.v ? Math.max(v, c.v + a * dt) : Math.min(v, c.v + a * dt);
    c.brake = a < -1 && c.v > v + 0.05 || c.v < 0.3;
    // (standing: the horn for whoever stands before it, and round what stays there if there is room)
    // (stopped a good while with another game's stopped by it too, each may be waiting for the other: one game moves both, the lower number)
    if (c.v < 0.4 && c.wait > 5 && this.share_?.near.length && (c.tieT = (c.tieT || 0) - dt) <= 0) { c.tieT = 1; const me = this.game.live?.net?.me; for (const o of this.cars) if (o.far > me && o.v < 0.3 && Math.abs(o.x - c.x) < 22 && Math.abs(o.y - c.y) < 22) this.take(o); }
    // (standing, for whom? And if that one, by others or not, stands for this one, the lowest number of them goes on past the one before it)
    c.on = c.v < 0.4 ? (free < 1 && who) || c.by || null : null;
    if (c.past && (c.pastT -= dt) <= 0) c.past = null;
    if (c.on && c.wait > 4 && !c.past && (c.ringT = (c.ringT || 0) - dt) <= 0) {
      c.ringT = 0.7; let o = c.on, low = true, i = 0;
      while (o && o !== c && i++ < 14) { if (o.id < c.id) low = false; o = o.far == null ? o.on : null; }
      if (o === c && low) { c.past = c.on; c.pastT = 5; }
    }
    // (let into the junction, but held up before it by one that waits for it to go: the other first)
    if (c.node && !c.curve && c.v < 0.3 && c.wait > 3 && free < 1) { this.leave(c); c.tryT = 2 + Math.random() * 2; }
    if (c.v < 0.4) { c.wait += dt; if (block || c.shut < 3 || (who && who.stuck > 6)) c.stuck += dt; } else { c.wait = 0; c.stuck = Math.max(0, c.stuck - dt * 2); }
    c.horned = 0;
    if (block && block[3] && c.v < 0.4 && c.stuck > HORN_AFTER && free < 5) { if ((c.hornT -= dt) <= 0) { c.hornFor = 0.25 + Math.random() * 0.7; c.hornT = 2 + Math.random() * 5; } }
    if (block && block[3] > 1 && c.stuck > 2.5 && !c.curve) this.round(c, block);
    else if (c.latTo && !block && c.m > (c.latM ?? 0)) c.latTo = 0;
  }
  // Round something that stays there (a car one has left in the street): by its left, if it is wide enough and nobody comes
  round(c, T) {
    const L = c.l, s = c.end ? 1 : -1, r = (T[1] - c.y) * c.ux - (T[0] - c.x) * c.uy, lane = laneOf(L, c.end) + c.lat;
    if (L.len - c.m < 14) return;
    for (const w of [r - T[2] - c.K.w - 0.45, r + T[2] + c.K.w + 0.45]) {
      const to = lane + w, l = L.way.park && L.way.one ? (((to * s > 0 ? L.way.park & 1 : L.way.park & 2)) ? PARK_W : 0) : 0;
      if (Math.abs(to) > L.half - l - c.K.w + 0.35) continue;
      let come = false; for (const o of this.cars) if (o.l === L && o.end !== c.end && !o.curve && L.len - o.m > c.m && L.len - o.m < c.m + 45) come = true;
      if (come) continue;
      c.latTo = c.lat + w; c.latM = c.m + 9; return;
    }
  }
  move(c, dt) {
    let d = c.v * dt; c.spin += d;
    if (c.latTo !== c.lat) { const k = 0.55 * d + 0.0001, e = c.latTo - c.lat; c.lat += Math.abs(e) < k ? e : Math.sign(e) * k; }
    if (c.curve) {
      c.cs += d;
      if (c.cs >= c.curve.len) { const q = c.next.q, B = c.curve; c.m = B.out + c.cs - B.len; c.l = q.l; c.end = 1 - q.end; c.curve = null; c.path = null; c.next = null; c.lat = c.latTo = 0; c.clearAt = B.out + c.K.l; }
    } else {
      c.m += d;
      if (c.node && c.node !== c.next?.n && c.m > (c.clearAt ?? 0)) this.leave(c);
      if (c.next) { const B = (c.path ||= this.bend(c)); if (c.m >= c.l.len - B.in) { if (c.lat) c.path = this.bend(c); if (c.next.n.L.length > 2) this.enter(c); c.curve = c.path; c.cs = c.m - (c.l.len - B.in); } }
    }
    const x = c.x, y = c.y;
    this.place(c);
    if (c.sx || c.sy) { const k = Math.exp(-d * 0.25); c.sx *= k; c.sy *= k; if (Math.abs(c.sx) + Math.abs(c.sy) < 0.02) c.sx = c.sy = 0; c.x += c.sx; c.y += c.sy; }   // (taken over from another game: from where it was to its lane, little by little)
    this.ride(c, x, y, dt);
  }
  ride(c, x, y, dt) {
    // (it points where it really goes: the tail follows)
    const mx = c.x - x, my = c.y - y, l = Math.hypot(mx, my);
    if (l > 0.002) { const to = Math.atan2(mx, my), e = Math.atan2(Math.sin(to - c.yaw), Math.cos(to - c.yaw)), k = Math.min(1, l / (c.K.l * 0.55)); if (c.far == null && !c.cop) c.yaw += e * k; if (!c.cop) c.turn += (Math.max(-0.6, Math.min(0.6, e * 1.6)) - c.turn) * Math.min(1, dt * 6); }
    // (the ground under it, its nose and its tail)
    if ((c.hT = (c.hT || 0) - (0.4 + l)) <= 0 || !c.h) {
      c.hT = Math.hypot(c.x - this.was[0], c.y - this.was[1]) < 60 ? 0.6 : 2.5; const G = this.world.gen, s = Math.sin(c.yaw) * c.K.l * 0.62, t = Math.cos(c.yaw) * c.K.l * 0.62, a = G.groundAt(c.x + s, c.y + t), b = G.groundAt(c.x - s, c.y - t);
      c.hTo = (a + b) / 2; c.pitchTo = Math.atan2(a - b, c.K.l * 1.24); if (!c.h) { c.h = c.hTo; c.pitch = c.pitchTo; }
    }
    const k = Math.min(1, dt * 5 + l * 0.5); c.h += (c.hTo - c.h) * k; c.pitch += (c.pitchTo - c.pitch) * k;
  }

  // ---------- the same for all who play (townshare.js) ----------
  // What is told of one, and what another game says of one of its own
  told(c) { return [c.k, c.col, Math.round(c.yaw * 100) / 100, Math.round(c.v * 10) / 10, (c.brake ? 1 : 0) | (c.hornFor > 0 ? 2 : 0) | (this.blink(c) + 1) << 2 | (c.siren ? 16 : 0)]; }
  blink(c) { if (!c.l) return 0; const B = c.curve || (c.next && c.l.len - c.m < 26 ? c.path : null); return !B || B.on > 0.8 ? 0 : B.turn > 0 ? 1 : -1; }
  told_(conn, id, ver, x, y, [k, col, yaw, v, fl], at, ts) {
    if (!KINDS[k] || !COLOURS[col] || !Number.isFinite(yaw) || !Number.isFinite(v) || !Number.isInteger(fl)) return;
    let c = this.cars.find(o => o.id === id); const p = this.game.player, S = this.share_;
    if (c && !S.wins(c, conn, ver)) return;
    if (!c) {
      if (this.cars.length > 120 || Math.hypot(x - p.x, y - p.y) > REACH[S.least(level())] * 1.3) return;
      // (two who meet, each with cars of their own: of two in the same place, the lower number stays; the other game does the same)
      const on = this.cars.find(o => o.far == null && Math.hypot(o.x - x, o.y - y) < o.K.l + KINDS[k].l && Math.abs((y - o.y) * o.ux - (x - o.x) * o.uy) < 2);
      if (on && on.id < id) return;
      if (on) on.lost = true;
      c = this.make(id, k, col, x, y); c.yaw = yaw; this.cars.push(c);
    } else if (c.far == null) { this.leave(c); c.l = c.next = c.curve = c.path = null; }
    if (c.far !== conn) { c.far = conn; c.tr = track(); c.sx = c.x - x; c.sy = c.y - y; }
    c.ver = ver; c.tr.push(x, y, 0, at, ts); c.yawTo = yaw; c.v = Math.max(0, Math.min(26, v)); c.brake = !!(fl & 1); c.tb = (fl >> 2 & 3) - 1; c.siren = !!(fl & 16); c.cop = null;
    if (fl & 2) c.hornFor = Math.max(c.hornFor || 0, 0.3);
  }
  gone(conn, ids) { for (const c of this.cars) if (c.far === conn && ids.has(c.id)) c.lost = true; }
  only(conn, ids) { for (let i = this.cars.length - 1; i >= 0; i--) { const c = this.cars[i]; if (c.far === conn && !ids.has(c.id)) { this.drop(c); this.cars.splice(i, 1); } } }
  // One another game moves, this frame of it
  follow(c, dt, p, R) {
    const P = c.tr.sample(performance.now(), PT); if (!P) return;
    const x = c.x, y = c.y, k = Math.exp(-dt * 2.5); c.sx *= k; c.sy *= k;
    c.x = P[0] + c.sx; c.y = P[1] + c.sy; c.spin += Math.hypot(c.x - x, c.y - y);
    c.yaw += Math.atan2(Math.sin(c.yawTo - c.yaw), Math.cos(c.yawTo - c.yaw)) * Math.min(1, dt * 6); c.ux = Math.sin(c.yaw); c.uy = Math.cos(c.yaw);
    this.ride(c, x, y, dt);
    // (its game's player is far from it now, and one is nearer: it is this game's)
    if ((c.farT = (c.farT || Math.random()) - dt) <= 0) { c.farT = 0.5; const o = this.share_.near.find(q => q.conn === c.far), d = Math.hypot(c.x - p.x, c.y - p.y), e = o ? Math.hypot(c.x - o.x, c.y - o.y) : 1e9; if (o && e > R && d < R && d < e - 20) this.take(c); }
  }
  // This game moves it from now on: on the lane it is nearest to that goes its way
  take(c) {
    if (c.far == null) return;
    c.far = null; c.ver++; c.tr = null; c.siren = false; this.share_?.hurry(); this.rejoin(c);
  }
  // Back to its lane: the one it is nearest to that goes its way
  rejoin(c) {
    let b = null, bs = c.k === POLICE ? 34 : 9;
    for (const l of linksNear(c.x, c.y, bs + 1)) for (const end of [0, 1]) {
      if (l.len < 5 || !comes(l, end)) continue;
      for (let m = 1; m < l.len; m += 1) { const s = end ? 1 : -1; at(l, end ? m : l.len - m, laneOf(l, end) * s, O); const e = Math.hypot(O.x - c.x, O.y - c.y) + (1 - (O.ux * c.ux + O.uy * c.uy) * s) * 6; if (e < bs) { bs = e; b = [l, end, m]; } }
    }
    if (!b) { c.lost = true; return; }
    const x = c.x, y = c.y; [c.l, c.end, c.m] = b; c.curve = c.next = c.path = c.node = null; c.lat = c.latTo = 0; c.sx = c.sy = 0;
    this.place(c); c.sx = x - c.x; c.sy = y - c.y; c.x = x; c.y = y;
  }
  orphans(conn) { const p = this.game.player; for (const c of this.cars) if (c.far === conn) { if (p && Math.hypot(c.x - p.x, c.y - p.y) < 200) this.take(c); else c.lost = true; } }

  // ---------- parked along the kerb ----------
  // Those of a chunk: always the same ones in the same places, a few of them empty
  spotsIn(cx, cy) {
    const k = cy * 65536 + cx, had = this.spots.get(k);
    if (had) return had;
    const out = [], S = streetsIn(cx, cy), done = new Set();
    if (S) for (const q of S) {
      const s = q[0]; if (done.has(s)) continue; done.add(s);
      const P = s.kind === STREET && parkOf(s), L = P && linkOf(s);
      if (!P || L.shut) continue;
      const w = wayOf(s), sx = Math.round(s.pts[0] * 10), sy = Math.round(s.pts[1] * 10);
      for (const side of [1, 2]) if (w.park & side) for (let i = 0; i < P.n; i++) {
        const r = n => ihash(sx + i * 131 + side * 17, sy, n);
        if (r(41) > 0.74) continue;
        at(L, P.m0 + (i + 0.5) * SLOT + (r(42) - 0.5) * 0.5, (side === 1 ? 1 : -1) * (L.half - PARK_W / 2 - 0.03 + (r(43) - 0.5) * 0.16), O);
        if (Math.floor(O.x / 16) !== cx || Math.floor(O.y / 16) !== cy) continue;
        let T = 0, z = 0; for (const K of KINDS) T += K.park; T *= r(44); for (z = 0; z < KINDS.length - 1 && (T -= KINDS[z].park) > 0; z++);
        // (a one-way street: all looking the way it goes; a few the other way round)
        const K = KINDS[z], back = (w.one < 0) !== (r(45) < 0.06), own = K.own || COMMON, a = Math.atan2(O.ux, O.uy) + (back ? Math.PI : 0) + (r(46) - 0.5) * 0.05, G = this.world.gen, f = Math.sin(a) * 1.3, h = Math.cos(a) * 1.3;
        const g1 = G.groundAt(O.x + f, O.y + h), g2 = G.groundAt(O.x - f, O.y - h);
        out.push({ x: O.x, y: O.y, h: (g1 + g2) / 2, pitch: Math.atan2(g1 - g2, 2.6), yaw: a, k: z, K, col: own[Math.floor(r(47) * own.length)], box: null, tile: [Math.floor(O.x), Math.floor(O.y)] });
      }
    }
    if (this.spots.size > 900) this.spots.clear();
    this.spots.set(k, out);
    return out;
  }
  parks(p, w, R) {
    const L = [], t0 = performance.now(), V = this.game.vehicles, out = new Set();
    if (V && !V.off) for (const { rec } of V.list) if (rec.sp) out.add(rec.sp);   // (taken from its place: it is a vehicle of the world now, streettheft.js)
    for (let cy = Math.floor((p.y - R) / 16); cy <= Math.floor((p.y + R) / 16); cy++) for (let cx = Math.floor((p.x - R) / 16); cx <= Math.floor((p.x + R) / 16); cx++) {
      if (!this.spots.has(cy * 65536 + cx) && performance.now() - t0 > 3 && this.parked.length) { this.parkT = 0.05; continue; }
      for (const c of this.spotsIn(cx, cy)) {
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        // (not where somebody has built or left something of theirs)
        if (d < R && !(d < 60 && solid(w, c.tile[0], c.tile[1], true)) && !this.taken(c) && !(out.size && out.has(spotKey(c)))) L.push(c);
      }
    }
    this.parked = L; this.v++;
    // (the traffic lights somebody has built: lit too, three/traffic3d.js)
    const own = (this.own ||= []), cx = Math.floor(p.x / 16), cy = Math.floor(p.y / 16); own.length = 0;
    for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) for (const o of w.contentFor(x, y).objects) if (o.placed === 'traffic_light' && !o.fixed) own.push({ x: o.x, y: o.y, h: w.surfaceAt(o.x, o.y), yaw: o.yaw ?? 0 });
  }
  taken(c) { const V = this.game.vehicles; if (!V || V.off) return false; for (const { id, rec } of V.list || []) { const P = V.shown.get(id) || rec; if (Math.hypot(P.x - c.x, P.y - c.y) < 4) return true; } return false; }

  // ---------- running into them ----------
  boxOf(c) { return obb(c.x, c.y, c.K.w, c.K.l, c.yaw); }
  walls(p, w) {
    const out = this.walls_; out.length = 0;
    for (const c of this.cars) if (Math.abs(c.x - p.x) < 14 && Math.abs(c.y - p.y) < 14) { const B = this.boxOf(c); out.push({ ...bounds(B), obb: B, traffic: c.id, zmax: c.h + c.K.h }); }
    for (const c of this.parked) if (Math.abs(c.x - p.x) < 14 && Math.abs(c.y - p.y) < 14) { if (!c.box) { const B = this.boxOf(c); c.box = { ...bounds(B), obb: B, traffic: 0, zmax: c.h + c.K.h }; } out.push(c.box); }
    w.trafficColliders = out.length ? out : null;
  }
  // For the vehicle one drives (vehicles.js movers): their boxes
  movers(x, y, r, out) {
    const add = (c, key) => { if (Math.abs(c.x - x) < r + 4 && Math.abs(c.y - y) < r + 4) out.push({ key, x: c.x, y: c.y, h: c.h, a: c.yaw, box: [c.K.w, c.K.h / 2 - 0.15, c.K.l, 0], kind: 'traffic', id: c.id || 0 }); };
    for (const c of this.cars) add(c, `t:${c.id}`);
    for (const c of this.parked) add(c, `q:${c.x.toFixed(1)},${c.y.toFixed(1)}`);
  }
  // One bumped by the vehicle one drives (drive.js hits): it stops there a moment, and says so
  bumped(id, v) { const c = this.cars.find(o => o.id === id); if (c) { this.take(c); if (c.k === POLICE && v > 1.5 && c.v < v + 3) this.game.police?.crime('ram', c.x, c.y); c.v = 0; c.stuck = 0; c.hornFor = 0.9; c.hornT = 3; } if (v > 2) this.game.passers?.alarm(this.game.player.x, this.game.player.y, 7, null, 2); }
  // One knocked down by a car: only if one gets in its way with no time to stop
  hits(p, dt) {
    const g = this.game;
    if ((this.hitT = (this.hitT || 0) - dt) > 0 || g.vehicles?.seat || p.vseat || p.down || g.dying || p.boat || g.gamemode === 'spectator') return;
    for (const c of this.cars) {
      if (c.v < KNOCK || Math.abs(c.x - p.x) > 8 || Math.abs(c.y - p.y) > 8 || (p.z || 0) > 1.2) continue;
      const dx = p.x - c.x, dy = p.y - c.y, f = dx * c.ux + dy * c.uy, r = dy * c.ux - dx * c.uy;
      if (f < 0 || f > c.K.l + 0.5 || Math.abs(r) > c.K.w + 0.25) continue;
      const v = c.v; this.hitT = 2; this.take(c); c.v *= 0.3; c.stuck = 0; c.hornFor = 0.8;
      const C = g.combat, dmg = Math.round(Math.max(0, v - 2.2) * 1.1);
      if (g.gamemode === 'survival' && C && dmg > 0) C.hurt(dmg, 'run_over', v < 9 ? 1 : 0);
      g.body?.hit?.(); Audio.noiseHit?.(110, 0.3, Math.min(1, 0.35 + v / 14));
      if (!g.dying) { p.mount ? g.horse?.throwOff?.(g.horse.ridden) : g.down?.knock('thrown', { v: [c.ux * v * 0.6, 1.6 + Math.min(2.4, v * 0.22), c.uy * v * 0.6], s: 1.4 + Math.min(2.4, v / 5), hit: 'torso' }); }
      g.passers?.alarm(p.x, p.y, 14, null, 1);
      break;
    }
  }

  // ---------- heard ----------
  // The engines of the two nearest and their horns
  sounds(p, w) {
    if (!Audio.on) { for (const c of this.cars) if (c.engine) { c.engine.stop({ now: true }); c.engine = null; } return; }
    listen(p.x, p.y, w.surfaceAt(p.x, p.y) + 1.5, CAM.yaw);
    let a = null, b = null, da = HEAR.far * 0.45, db = da;
    for (const c of this.cars) { const d = Math.hypot(c.x - p.x, c.y - p.y); c.dist = d; if (d < da) { b = a; db = da; a = c; da = d; } else if (d < db) { b = c; db = d; } }
    for (const c of this.cars) {
      if (c === a || c === b) {
        if (!c.engine) c.engine = engineVoice({ remote: true, kind: c.K.file ? c.K.id : 'hatch' });
        const gear = (c.v < 4 ? 210 : c.v < 8 ? 150 : 112) * (c.K.file ? 1.3 : 1), th = c.brake ? 0 : Math.min(1, 0.2 + c.v / 14);
        c.engine.at(c.x, c.y, c.h).set(Math.max(850, 700 + c.v * gear), th * 0.7, th);
      } else if (c.engine) { c.engine.stop(); c.engine = null; }
      if (c.hornFor > 0) { c.hornFor -= 1 / 60; if (c.dist < 70) (c.horn ||= hornVoice({ remote: true })).at(c.x, c.y, c.h).on(); if (c.hornFor <= 0) { c.horn?.stop(); } }
    }
  }
}
