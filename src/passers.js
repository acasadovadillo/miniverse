// The people of the towns (city phase 3): they walk along the pavements of the real streets, alone or in twos, turn at the corners, stop
// now and then, and cross at the zebra crossings (with the traffic light, where there is one; the cars stop for them). As the traffic
// (traffic.js), only round the players, and the same for all who play (townshare.js; far: another game moves them, here they only
// follow): strangers with no name one knows, never saved, all of them grown up.
// How many, by the hour, the rain, how many streets there are round one and the graphics.
// The nearest few are whole people as any other (Person, three/actors.js): one may greet them, ask them the way (E), or hit them; the rest
// are drawn all together (three/crowd3d.js), with the very same looks. ?peatones=0: none.
//
//   passers.list     all of them: { x, y, ux, uy (where it goes), v, s (metres walked), k (LOOKS), e (its Person while near, or null), … }
//   passers.people   the Persons, for social.js, folkspace.js and othersteps.js
//   passers.alarm(x, y, r, except, level)   something happened there: they look (1) or run away (2)
import { Person } from './entities.js';
import { inCity, streetsIn, landAt, WILD, FOOT, ROAD, STREET, onLand } from './world/city.js';
import { at, linkOf, nodeOf, insetOf, zebraAt, zebraM, lightOf, lampOf, clock, linksNear, postsIn } from './world/streetnet.js';
import { busy } from './traffic.js';
import { POLICE } from './carshapes.js';
import { townSize } from './world/towns.js';
import { newId, track } from './townshare.js';
import { titleOf } from './cityshops.js';
import { PORTAL } from './citylook.js';
import { ITEMS } from './items.js';
import { nearX } from './world/planet.js';
import { onBridge } from './world/gorge.js';
import { fullLook } from './looks.js';
import { Settings } from './settings.js';
import { Profile } from './accounts.js';
import { t, tList } from './i18n.js';
import { apagada } from './opciones.js';

const OFF = apagada('peatones');
const Q = { performance: { n: 20, r: 62, near: 4, d: 11 }, balanced: { n: 36, r: 82, near: 7, d: 18 }, quality: { n: 60, r: 105, near: 12, d: 28 } };
const WALK = 1.32, RUN = 3.7, TALK_R = 2.4;
const HER = (skin, hair, style, wear) => ({ sex: 'chica', skin, hair, hairStyle: style, eyes: '#4a3524', cloth: wear.torso.color, pants: '#33373f', outfit: 'chaleco', beard: 'no', wear });
const HIM = (skin, hair, style, beard, wear) => ({ sex: 'chico', skin, hair, hairStyle: style, eyes: '#3a2a1e', cloth: wear.torso.color, pants: '#33373f', outfit: 'chaleco', beard, wear });
const w = (id, color) => ({ id, color }), own = ITEMS;
const under = girl => (girl ? { interiorAbajo: w('bragas', '#e8e0d8'), interiorArriba: w('camiseta_interior', '#f2efe8') } : { interiorAbajo: w('calzoncillos', '#e8e4dc') });
// How they look: twelve, of all ages (a few more colours come from three/crowd3d.js). The first ones are those of Low
export const LOOKS = [
  HER('#f0c8a4', '#4a2c1c', 'melena', { ...under(1), torso: w('wool_jumper', '#7c3f4a'), piernas: w('jeans', '#3c5270'), pies: w('trainers', '#e6e2da') }),
  HIM('#e2b088', '#2a1e1e', 'corto', 'no', { ...under(0), torso: w('camisa', '#dfe4ea'), outer: w('denim_jacket', '#46607c'), piernas: w('jeans', '#2c3442'), pies: w('trainers', '#d8d4cc') }),
  HER('#f6d2b2', '#a8a4ac', 'corto', { ...under(1), torso: w('camisa', '#d9d2c4'), outer: w('long_coat', '#5f5248'), piernas: w('pantalon', '#3a3a40'), pies: w('botas', '#4a3428') }),
  HIM('#f0c8a4', '#8a8480', 'corto', 'bigote', { ...under(0), torso: w('wool_jumper', '#566048'), piernas: w('pantalon', '#6a5a46'), pies: w('botas', '#4a3428') }),
  HER('#c98a5a', '#1e1614', 'coletaAlta', { ...under(1), torso: w('dress', '#2f5a66'), pies: w('botas', '#3a2a22') }),
  HIM('#a86a42', '#1a1412', 'rapado', 'candado', { ...under(0), torso: w('rolled_shirt', '#b8c2c8'), piernas: w('cargo_trousers', '#55543f'), pies: w('trainers', '#3a3c40') }),
  HER('#ffe0c4', '#c8a05a', 'coleta', { ...under(1), torso: w('camisa', '#f0ece2'), outer: w('leather_jacket', '#2c2624'), piernas: w('jeans', '#50698a'), pies: w('trainers', '#c8b8b0') }),
  HIM('#e8b888', '#4a3020', 'tupe', 'no', { ...under(0), torso: w('camisa', '#8fa2b4'), piernas: w('pantalon', '#2e323a'), pies: w('botas', '#2c2420') }),
  HIM('#e0a878', '#2a1e18', 'corto', 'completa', { ...under(0), torso: w('camisa', '#7a2f30'), outer: w('leather_jacket', '#4a382a'), piernas: w('jeans', '#3a4a62'), pies: w('botas', '#3c2c22') }),
  HER('#e8b48c', '#7a4a2a', 'mono', { ...under(1), torso: w('rolled_shirt', '#c0a4a0'), piernas: w('long_skirt', '#4a4654'), pies: w('botas', '#5a4030') }),
  HIM('#8a5234', '#1a1412', 'corto', 'no', { ...under(0), torso: w('wool_jumper', '#c8a24a'), piernas: w('jeans', '#28303c'), pies: w('trainers', '#e8e4dc') }),
  HER('#f0c4a0', '#2a1c18', 'melena', { ...under(1), torso: w('wool_jumper', '#d8d0c0'), outer: w('wool_coat', '#8a6a5a'), piernas: w('pantalon', '#2a2c32'), pies: w('botas', '#2c2420') }),
].map(L => { for (const [k, it] of Object.entries(L.wear)) if (!own[it.id]) delete L.wear[k]; return fullLook(L); });
// (and two more, the police: police.js. Nobody comes out with them by chance)
export const COPS = LOOKS.length;
const UNIFORM = girl => ({ ...under(girl), cabeza: w('cap', '#121a30'), torso: w('camisa', '#1d2b4a'), piernas: w('cargo_trousers', '#18213a'), pies: w('botas', '#15151a') });
for (const L of [HIM('#e2b088', '#241a16', 'corto', 'no', UNIFORM(0)), HER('#e8b890', '#2c1c14', 'coleta', UNIFORM(1))]) { for (const [k, it] of Object.entries(L.wear)) if (!own[it.id]) delete L.wear[k]; LOOKS.push(fullLook(L)); }
export const LOOKS_LOW = 8;
export const looksNow = () => (Settings.v.people === 'performance' ? LOOKS_LOW : COPS);
const NAMES = { chica: ['Carme', 'Empar', 'Amparo', 'Neus', 'Rosana', 'Marta', 'Pilar', 'Lucía', 'Aitana', 'Sofía'], chico: ['Vicent', 'Ximo', 'Pasqual', 'Andreu', 'Quique', 'Batiste', 'Javi', 'Hugo', 'Manel', 'Toni'] };
const PT = [0, 0, 0], O = { x: 0, y: 0, ux: 0, uy: 0 }, TEMPERS = ['kind', 'kind', 'kind', 'shy', 'wry', 'gruff'];
const any = l => l[Math.floor(Math.random() * l.length)];
const POSTS = { get: k => { const cy = Math.floor(k / 65536 + 0.5); return postsIn(k - cy * 65536, cy); } };   // (the traffic lights, by city.js key)

export class Passers {
  constructor(game) { this.game = game; this.list = []; this.people = []; this.fresh = true; this.was = null; this.spawnT = 0; this.sayT = 0; this.stats = { ms: 0 }; this.sides = new WeakMap(); onLand(() => { this.sides = new WeakMap(); }); }
  get world() { return this.game.world; }
  get off() { return OFF || !!Profile.server; }
  reset() { this.clear(); }
  mine() { return Q[Settings.v.people] ? Settings.v.people : 'balanced'; }
  get share_() { return this.game.townshare; }
  hid(x, y) { return !this.game.traffic?.seen(x, y) && !this.share_?.watched(x, y, 60); }   // (nobody sees them come or go)
  clear() { if (this.list.some(P => P.far == null)) this.share_?.left(2); this.list.length = 0; this.people.length = 0; this.fresh = true; this.was = null; this.after = null; }

  update(dt) {
    const g = this.game, p = g.player, W = this.world, t0 = performance.now();
    if (this.off || !p || g.scene !== W || g.city?.rooms.flats.up || !(dt >= 0)) { if (this.list.length) this.clear(); return; }
    const S = this.share_, lv = S ? S.least(this.mine()) : this.mine(), L = Q[lv]; this.many = lv === 'performance' ? LOOKS_LOW : COPS;
    if (this.was && Math.hypot(p.x - this.was[0], p.y - this.was[1]) > 60) { this.clear(); this.lookT = 0; }
    if ((this.lookT = (this.lookT || 0) - dt) <= 0) {
      this.lookT = 0.7; this.on = inCity(p.x, p.y, 60);
      let m = 0; if (this.on) for (const l of linksNear(p.x, p.y, L.r)) if (!l.shut && l.kind !== ROAD) m += l.len * (l.kind === FOOT ? 1.6 : 1);
      this.share = Math.min(1, m / (L.r * 14)) * townSize(p.x, p.y);
    }
    if (!this.on) { if (this.list.length) this.clear(); return; }
    (this.was ||= [0, 0])[0] = p.x; this.was[1] = p.y;
    dt = Math.min(dt, 0.1); this.now = clock(); if (this.sayT > 0) this.sayT -= dt;
    const car = this.driven();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const P = this.list[i], d = Math.hypot(P.x - p.x, P.y - p.y); P.d = d;
      if (P.far != null) { if (P.lost || d > L.r * 1.4 + 6) this.list.splice(i, 1); else this.follow(P, dt, p, car, L); continue; }
      if (P.seat) { this.seated(P, dt); continue; }
      if (P.fallT > 0) { P.fallT -= dt; this.held(P); if (P.fallT <= 0) { P.e.down = null; this.free(P); P.flee = 9; } continue; }
      if (P.e && g.brawl?.drive(P.e, dt)) { this.held(P); if (P.e.dead && P.gone) this.list.splice(i, 1); continue; }
      if (P.held) this.free(P);
      if (P.cop && !P.lost && !P.e?.dead) { if (!this.struck(P, car)) g.police.officer(P, dt); continue; }
      if (P.e?.dead || (d > L.r * 1.15 + 6 && (d > L.r * 2.2 || !S?.watched(P.x, P.y, L.r))) || P.lost) { this.list.splice(i, 1); continue; }
      this.walk(P, dt, p, car);
    }
    const hour = g.days?.hour ?? 12, want = Math.round(L.n * this.share * Math.max(0.05, busy(hour) * 1.1 - 0.05) * (g.days.info?.rain ? 0.5 : 1));
    let n = 0; for (const P of this.list) if (P.d < L.r * 1.2) n++;   // (another player's too)
    if (this.fresh) {
      if (S?.near.length && (this.firstT = (this.firstT ?? 0.9) - dt) > 0) { /* first those of whoever is here already */ }
      else { this.fresh = false; this.firstT = undefined; for (let i = 0; i < want * 4 && n < want; i++) n += this.spawn(p, L.r, true); }
    } else if ((this.spawnT -= dt) <= 0) { this.spawnT = 0.3; for (let i = S?.near.length ? -6 : 0; i < 6 && n < want; i++) if (this.spawn(p, L.r, false)) break; }
    if (n > want + 2) { const P = this.list.find(q => q.far == null && !q.cop && q.d > 25 && !q.held && this.hid(q.x, q.y)); if (P) P.lost = true; }
    this.nearest(L, p);
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }

  // ---------- where one walks ----------
  // How far from the middle of a street its pavement is walked, on its right (1) or its left (-1): in the middle of the pavement, never in a house
  sideOf(L, side) {
    if (L.deck ??= L.s.pts.some((v, i, p) => !(i & 1) && onBridge(v, p[i + 1]) !== null)) return 0.45;   // (over the old bridge, along its middle)
    let S = this.sides.get(L); const i = side > 0 ? 1 : 0;
    if (S && S[i] !== undefined) return S[i];
    const wide = L.s.wide / 2, pw = Math.max(0, wide - L.half);
    const parked = L.park && L.way.park & (side > 0 ? 1 : 2);
    let o = L.kind === FOOT ? Math.max(0.5, Math.min(2.4, wide * 0.42)) : pw < 0.9 ? (parked ? L.half + 0.4 : L.half - 0.35) : L.half + Math.max(0.7, Math.min(2.3, pw * 0.45));
    // (nor in the roadway of another street that goes along beside it)
    const by = L.beside ||= [undefined, undefined]; if (by[i] === undefined) by[i] = this.beside(L, side, o, parked); o = by[i];
    const C = this.game.city, P = L.s.pts, mx = P[P.length >> 2 << 1], my = P[(P.length >> 2 << 1) + 1];
    if (!C?.near({ x: mx, y: my }, 0)) return o;   // (its houses are not here yet)
    const min = L.kind === FOOT ? 0.2 : parked ? L.half + 0.3 : L.half - 0.4;   // (never among the parked cars)
    for (let k = 0; k < 6 && o > min; k++) {
      let bad = false;
      for (let m = 2; m < L.len && !bad; m += 5) { at(L, m, side * (o + 0.45), O); bad = C.inHouse(O.x, O.y); }
      if (!bad) break;
      o = Math.max(min, o - (k < 2 ? 0.45 : 0.7));
    }
    if (!S) this.sides.set(L, (S = [undefined, undefined]));
    return (S[i] = o);
  }
  beside(L, side, o, parked) {
    if (L.len < 14) return o;
    at(L, L.len / 2, 0, O); const near = linksNear(O.x, O.y, L.len / 2 + 12).filter(q => q !== L && q.kind !== FOOT && q.half > 0), min = L.kind === FOOT ? 0.2 : L.half + (parked ? 0.3 : -0.35);
    const hits = o => { for (let m = 7; m < L.len - 6; m += 4) { at(L, m, side * o, O); for (const q of near) { const p = q.s.pts, r = q.half + 0.3; for (let k = 2; k < p.length; k += 2) { const ax = p[k - 2], ay = p[k - 1], dx = p[k] - ax, dy = p[k + 1] - ay, t = Math.max(0, Math.min(1, ((O.x - ax) * dx + (O.y - ay) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(ax + dx * t - O.x, ay + dy * t - O.y) < r) return true; } } } return false; };
    let bad = hits(o); while (bad && o > min) { o = Math.max(min, o - 0.45); bad = hits(o); }
    if (bad) (L.noWalk ||= [false, false])[side > 0 ? 1 : 0] = true;   // (two roadways side by side, no pavement between them)
    return o;
  }
  // Along q (a street at node n) from the node, on its right going out (1) or its left (-1): how far the corner with the next street that way is
  corner(n, q, out) {
    const K = n.L.length; if (K < 2) return 1;
    const o = n.L[(q.i + (out > 0 ? 1 : K - 1)) % K]; let a = out > 0 ? o.a - q.a : q.a - o.a; if (a <= 0) a += Math.PI * 2;
    const s = Math.sin(a); if (a > Math.PI - 0.15 || s < 0.2) return Math.min(1, q.l.len * 0.4);
    const mine = this.sideOf(q.l, q.end ? -out : out), his = this.sideOf(o.l, o.end ? out : -out);
    return Math.max(0, Math.min(q.l.len * 0.45, (his + mine * Math.cos(a)) / s));
  }
  // The point m from the node along q, off to its right going out
  spot(q, m, off) { const L = q.l; at(L, q.end ? L.len - m : m, q.end ? -off : off, O); return [O.x, O.y]; }
  spawn(p, R, first) {
    const a = Math.random() * Math.PI * 2, d = first ? 5 + Math.sqrt(Math.random()) * (R - 5) : R * (0.7 + Math.random() * 0.3), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d, S = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
    if (!S) return false;
    const q = S[Math.floor(Math.random() * S.length)], s = q[0];
    if (s.kind !== FOOT && s.kind !== STREET) return false;
    const L = linkOf(s), m = q[5] + Math.random() * q[6], side = Math.random() < 0.5 ? 1 : -1;
    if (L.shut || L.len < 6) return false;
    const o = this.sideOf(L, side); at(L, m, side * o, O);
    if (L.noWalk?.[side > 0 ? 1 : 0]) return false;
    const dp = Math.hypot(O.x - p.x, O.y - p.y);
    if (landAt(O.x, O.y) === WILD || dp > R || dp < 5 || (!first && dp < R * 0.92 && this.game.traffic?.seen(O.x, O.y)) || this.share_?.watched(O.x, O.y, R * 0.8) || this.game.city?.inHouse(O.x, O.y)) return false;
    const many = this.many || looksNow(), P = { ...this.make(newId(), Math.floor(Math.random() * many), O.x, O.y), l: L, end: Math.random() < 0.5 ? 1 : 0, side, m, o, ux: O.ux, uy: O.uy, d: dp };
    if (!P.end) { P.m = L.len - m; P.ux *= -1; P.uy *= -1; }
    this.list.push(P);
    // (some go in twos, side by side)
    if (Math.random() < 0.22 && L.kind !== FOOT ? o > L.half + 0.9 : Math.random() < 0.3) { const k = (P.k + 1 + Math.floor(Math.random() * (many - 1))) % many; this.list.push({ ...P, id: newId(), k, q: [], lead: P }); }
    return true;
  }
  make(id, k, x, y) {
    return { id, k, far: null, ver: 0, l: null, end: 1, side: 1, m: 0, o: 0, jit: (Math.random() - 0.5) * 0.9, q: [], n: null, sector: 0, x, y, ux: 0, uy: 1, v: 0, s: Math.random() * 10, pace: WALK * (0.86 + Math.random() * 0.3),
      hold: 0, flee: 0, dx: 0, dy: 0, sx: 0, sy: 0, road: false, e: null, d: 0, lead: null, wait: 0, gx: x, gy: y };
  }
  // Where it goes next, at a corner: on round it, or across one of the streets that meet there
  turn(P) {
    const n = P.n, K = n.L.length, a = n.L[P.sector], b = n.L[(P.sector + 1) % K], from = P.l;
    // (a: on its right going out; b: on its left)
    const go = (q, out) => { P.l = q.l; P.end = 1 - q.end; P.side = q.end ? -out : out; P.o = this.sideOf(q.l, P.side); P.m = Math.min(q.l.len * 0.5, this.corner(n, q, out)); P.jit *= 0.6; P.n = null; };
    if (K === 1) { go(a, P.out > 0 ? -1 : 1); return; }
    const other = a.l === from ? b : a, back = a.l === from ? a : b, r = Math.random(), can = q => q.l.kind !== ROAD || lightOf(n);
    const oo = other === a ? 1 : -1, os = other.end ? -oo : oo; this.sideOf(other.l, os);
    if ((r < 0.5 && !other.l.noWalk?.[os > 0 ? 1 : 0]) || P.flee > 0) { go(other, other === a ? 1 : -1); return; }
    const q = r < 0.88 && can(other) ? other : can(back) ? back : null;
    if (!q) { go(other, other === a ? 1 : -1); return; }
    // (across q, from one side of it to the other)
    const out = q === a ? 1 : -1, L = q.l, z = zebraAt(L, q.end), m = z ? zebraM(L) + (Math.random() - 0.5) * 1.6 : L.kind === FOOT ? 1.5 : Math.min(L.len * 0.4, insetOf(n, q) + 0.6), e = L.kind === FOOT ? 0.6 : L.half + 0.45;
    if (L.kind === FOOT) { P.q.push([...this.spot(q, m, -out * e), 0]); }
    else { P.q.push([...this.spot(q, m, out * e), 1, q, n], [...this.spot(q, m, -out * e), 2, q, n]); }
    P.sector = (P.sector + (q === b ? 1 : K - 1)) % K; P.l = L; P.out = -out;
  }
  // Is it time to cross q? (its cars are stopped by their light, or none comes)
  clear_(P, q, n) {
    const L = q.l, T = lightOf(n);
    if (T) { const [s, left] = lampOf(T.h, q.g, this.now); return s === 2 && left > (L.half * 2 + 1) / 1.5 + 1; }
    L.zebraWait[q.end] = this.game.time;
    for (const c of this.game.traffic?.cars || []) { if (c.v < 0.6) continue; const dx = P.gx - c.x, dy = P.gy - c.y, f = dx * c.ux + dy * c.uy; if (f > -3 && f < c.v * 2.6 + 4 && Math.abs(dy * c.ux - dx * c.uy) < L.half * 2 + 1.5) return false; }
    const V = this.drv; if (V && Math.hypot(V.x - P.x, V.y - P.y) < Math.abs(V.v) * 3 + 3 && Math.abs(V.v) > 1) return false;
    return true;
  }
  walk(P, dt, p, car) {
    const g = this.game, near = P.d < 45;
    if (P.flee > 0) P.flee -= dt; if (P.hold > 0) P.hold -= dt;
    let v = P.flee > 0 ? RUN : P.pace, tx, ty; const e = P.e;
    // (what folkspace.js or anybody moved the Person: kept aside, and little by little gone)
    if (e && P.set) { const mx = e.x - P.ex, my = e.y - P.ey; if (Math.abs(mx) + Math.abs(my) < 2) { P.dx += mx; P.dy += my; } }
    const talk = e && (g.talk?.cur?.e === e || this.after === e || e.hold > 0); if (e?.hold > 0) e.hold -= dt;
    if (P.lead) {
      const A = P.lead; if (A.lost || A.far != null || !this.list.includes(A) || A.held || A.flee > 0) { P.lead = null; P.l = A.l; P.end = A.end; P.side = A.side; P.m = A.m; P.o = A.o; P.n = A.n; P.sector = A.sector; P.out = A.out; P.q = []; if (!A.n && A.q.length) P.q = A.q.slice(); return; }
      if (talk) { A.hold = Math.max(A.hold, 0.3); v = 0; }
      const k = A.q.length ? 0.45 : 0.72; tx = A.gx - A.uy * k * -1 * A.side * (A.end ? 1 : -1); ty = A.gy + A.ux * k * -1 * A.side * (A.end ? 1 : -1); P.road = A.road;
      const ex = tx - P.gx, ey = ty - P.gy, d = Math.hypot(ex, ey);
      if (P.set === undefined && d > 3) { P.gx = tx; P.gy = ty; }
      const s = talk ? 0 : Math.min(d, (A.v + (d > 0.35 ? 0.7 : 0.1)) * dt);
      if (d > 0.01) { P.gx += ex / d * s; P.gy += ey / d * s; }
      P.v = dt > 0 ? s / dt : 0; if (P.v < 0.25) P.v = 0;
      if (P.v > 0.2 && d > 0.02) this.face(P, ex / d * 0.3 + A.ux, ey / d * 0.3 + A.uy, dt); else if (!P.v) this.face(P, A.gx - P.gx, A.gy - P.gy, dt);
    } else {
      if (talk || P.hold > 0) v = 0;
      const W = P.q[0]; P.road = false;
      if (W) {
        const dx = W[0] - P.gx, dy = W[1] - P.gy, d = Math.hypot(dx, dy);
        if (W[2] === 2) { P.road = true; if (zebraAt(W[3].l, W[3].end)) W[3].l.zebraOn[W[3].end] = g.time; v = Math.max(v, 1.45); }
        if (d < 0.15 + v * dt) {
          if (W[2] === 1 && !(P.flee > 0) && !P.ok) { v = 0; if (!P.lookT || (P.lookT -= dt) <= 0) { P.lookT = 0.25; P.ok = this.clear_(P, W[3], W[4]); } this.face(P, P.q[1][0] - P.gx, P.q[1][1] - P.gy, dt); if ((P.wait += dt) > 45) P.ok = true; }
          if (W[2] !== 1 || P.ok || P.flee > 0) { P.q.shift(); P.ok = false; P.wait = 0; P.lookT = 0; }
        } else if (v) { P.gx += dx / d * v * dt; P.gy += dy / d * v * dt; this.face(P, dx, dy, dt); }
        P.v = v;
      } else if (P.n) { this.turn(P); P.v = v; }
      else {
        const L = P.l;
        if (!P.last) { P.last = true; const n = nodeOf(L, P.end), q = n.L.find(o => o.l === L && o.end === P.end); P.at = q ? this.corner(n, q, P.end ? -P.side : P.side) : 1; P.q0 = q; P.node = n; }
        P.m += v * dt; const s = P.end ? 1 : -1, m = P.end ? P.m : L.len - P.m;
        at(L, m, P.side * (P.o + (L.kind === FOOT ? P.jit : P.jit * 0.6)), O);
        const dx = O.x - P.gx, dy = O.y - P.gy, d = Math.hypot(dx, dy);
        if (!P.set && d > 3) { P.gx = O.x; P.gy = O.y; P.ux = O.ux * s; P.uy = O.uy * s; }
        else if (v) { const k = Math.min(d, v * dt * 1.25); if (d > 0.001) { P.gx += dx / d * k; P.gy += dy / d * k; } if (d > 0.5) P.m -= v * dt * 0.6; this.face(P, O.ux * s + dx * 0.4, O.uy * s + dy * 0.4, dt); }
        P.v = v;
        if (P.m >= L.len - P.at) { P.last = false; if (!P.q0) { P.end = 1 - P.end; P.m = L.len - P.m; } else { const out = P.end ? -P.side : P.side; P.n = P.node; P.out = out; P.sector = out > 0 ? P.q0.i : (P.q0.i + P.node.L.length - 1) % P.node.L.length; } }
        // (a stop now and then: a shop window, the telephone)
        if (v && !(P.flee > 0) && Math.random() < dt * 0.012) { P.hold = 3 + Math.random() * 7; P.look = Math.random() < 0.6 ? P.side : 0; }
        if (P.hold > 0 && P.look && !talk) this.face(P, -O.uy * P.look, O.ux * P.look, dt);
      }
    }
    // (round whoever or whatever stands in the way: a step to one side)
    if (near) this.dodge(P, dt, p, car);
    const k = Math.exp(-dt * 0.8); if (!P.block) { P.dx *= k; P.dy *= k; }
    const x = P.gx + P.dx, y = P.gy + P.dy; P.set = true;
    P.s += Math.hypot(x - P.x, y - P.y); P.x = x; P.y = y;
    if (e) {
      const vv = P.v; e.vx = P.ux * vv; e.vy = P.uy * vv; if (P.jump > 0) { e.vx += P.jx * 3; e.vy += P.jy * 3; }
      e.step += vv * dt * 3.2; e.gait = P.flee > 0 || P.jump > 0 ? 1 : 0; e.x = P.ex = x; e.y = P.ey = y;
      if (talk && g.talk?.cur?.e !== e) e.faceTo(p.x - x, p.y - y); else if (!talk) e.faceTo(P.ux, P.uy);
    }
  }
  face(P, x, y, dt) { const l = Math.hypot(x, y); if (l < 1e-4) return; const a = Math.atan2(P.ux, P.uy), b = Math.atan2(x, y), d = Math.atan2(Math.sin(b - a), Math.cos(b - a)), c = a + d * Math.min(1, dt * 7); P.ux = Math.sin(c); P.uy = Math.cos(c); }
  dodge(P, dt, p, car) {
    const g = this.game; P.block = false;
    if (P.jump > 0) { P.jump -= dt; P.dx += P.jx * 3.4 * dt; P.dy += P.jy * 3.4 * dt; P.block = true; }
    const push = (x, y, r, k) => {
      const dx = x - P.x, dy = y - P.y, f = dx * P.ux + dy * P.uy, s = dy * P.ux - dx * P.uy;
      if (f < -0.2 || f > 1.5 || Math.abs(s) > r) return false;
      const w = s >= 0 ? 1 : -1, m = k * dt; P.dx += P.uy * w * m; P.dy -= P.ux * w * m; P.block = true; return true;   // (away from it, to the side it is not on)
    };
    if (P.v > 0.2 && !g.vehicles?.seat && !p.vseat) push(p.x, p.y, 0.62, 1.3);
    if (P.v > 0.2 && P.d < 32) {
      if ((P.seeT = (P.seeT || Math.random() * 0.25) - dt) <= 0) {
        P.seeT = 0.25; P.obs = null;
        const C = g.city; let bd = 1.6;
        if (C) for (const M of [C.trees, C.lamps, POSTS]) for (const o of M.get(C.key(Math.floor((P.x + P.ux) / 16), Math.floor((P.y + P.uy) / 16))) || []) { const x = o.x ?? o[0], y = o.y ?? o[1], dx = x - P.x, dy = y - P.y, f = dx * P.ux + dy * P.uy; if (f > -0.1 && f < bd && Math.abs(dy * P.ux - dx * P.uy) < 0.55) { bd = f; P.obs = [x, y]; } }
      }
      if (P.obs) push(P.obs[0], P.obs[1], 0.62, 1.1);
    }
    // (the car one drives, coming at them: they jump out of its way; too late, and they are knocked down)
    if (car && !(P.jump > 0) && !P.lost) {
      const v = Math.abs(car.v), s = Math.sign(car.v) || 1, fx = Math.sin(car.yaw) * s, fy = Math.cos(car.yaw) * s, dx = P.x - car.x, dy = P.y - car.y, f = dx * fx + dy * fy, r = dy * fx - dx * fy;
      if (v > 3 && f > -car.l - 0.2 && f < car.l + 0.35 && Math.abs(r) < car.w + 0.3) { this.runOver(P, car, fx, fy, v); return; }
      if (v > 2 && f > 0 && f < car.l + v * 1.15 + 0.6 && Math.abs(r) < car.w + 0.75) {
        const w = r >= 0 ? 1 : -1; P.jump = 0.45; P.jx = -fy * w; P.jy = fx * w; P.q.length && P.q[0][2] === 1 ? 0 : (P.hold = 0);
        if (this.sayT <= 0 && Math.random() < 0.6) { this.sayT = 2.5; this.say(P, 'passer.car'); }
      }
    }
  }
  // An officer after you, who does not step aside: run into?
  struck(P, car) {
    if (!car) return false;
    const s = Math.sign(car.v) || 1, fx = Math.sin(car.yaw) * s, fy = Math.cos(car.yaw) * s, dx = P.x - car.x, dy = P.y - car.y, f = dx * fx + dy * fy, r = dy * fx - dx * fy, v = Math.abs(car.v);
    if (v < 3.5 || f < -car.l || f > car.l + 0.35 || Math.abs(r) > car.w + 0.25) return false;
    this.runOver(P, car, fx, fy, v); return true;
  }
  // The car you drive now, moving: { x, y, yaw, v, w, l } or null
  driven() {
    const V = this.game.vehicles, S = V?.seat; this.drv = null;
    if (!S || S.seat !== 0) return null;
    const P = V.shown.get(S.id); if (!P) return null;
    const v = V.speedOf?.(S.id) ?? P.v ?? 0; if (Math.abs(v) < 1) return null;
    const D = (this.carB ||= {}); D.x = P.x; D.y = P.y; D.yaw = P.yaw; D.v = v; D.w = 0.92; D.l = 2.2;
    return (this.drv = D);
  }
  runOver(P, car, fx, fy, v) {
    const g = this.game, e = this.wake(P);
    if (!e || !g.brawl) return;
    const c = { kind: 'traveller', id: e.id, e, name: e.name };
    P.ran = g.time; g.police?.crime(P.k >= COPS ? 'hit_officer' : 'run_over', P.x, P.y);
    if (v > 12) g.brawl.hitNpc(c, 200, [fx, fy], null, 'punch', 'head', 2); else g.brawl.hitNpc(c, 200, [fx, fy], null, 'punch');
    if (e.down) { const k = Math.min(9, v * 0.75); e.down.v = [fx * k, 1.2 + Math.min(3, v * 0.16), fy * k]; e.down.hit = 'torso'; e.down.hv = [fx * k * 0.6, 0.6, fy * k * 0.6]; }
    P.held = true;
    this.alarm(P.x, P.y, 22, P, 2);
  }

  // ---------- those one is by ----------
  // The nearest few get a body of their own (and keep it a little further than they got it)
  nearest(L, p) {
    const C = this.cand ||= []; C.length = 0;
    for (const P of this.list) { if (P.held) continue; if (P.d < L.d + (P.e ? 4 : 0) + (P.k >= COPS ? 22 : 0)) C.push(P); else if (P.e) this.sleep(P); }
    const near = P => P.d - (P.e ? 2 : 0) - (P.k >= COPS ? 30 : 0); C.sort((a, b) => near(a) - near(b));
    let n = 0; for (const P of C) { if (n < L.near) { n++; if (!P.e) this.wake(P); } else if (P.e) this.sleep(P); }
    this.people.length = 0; for (const P of this.list) if (P.e) this.people.push(P.e);
  }
  wake(P) {
    if (P.e) return P.e;
    const look = LOOKS[P.k], e = new Person({ x: P.x, y: P.y, look });
    Object.assign(e, { id: `ped:${P.id}`, eid: `ped:${P.id}`, name: P.k >= COPS ? t('police.name') : NAMES[look.sex][P.id % 10], temper: TEMPERS[Math.floor(P.id / 7) % 6], encounter: true, passer: P, hidden: false, step: P.s * 3.2, gait: 0, hold: 0, said: 0 });
    e.faceTo(P.ux, P.uy); P.e = e; P.ex = P.x; P.ey = P.y; this.people.push(e);
    return e;
  }
  sleep(P) { if (P.e === this.game.talk?.cur?.e || P.e === this.after) return; P.e = null; }
  // brawl.js moves them (a fight, a fall): they are where it leaves them
  held(P) { const e = P.e; P.held = true; P.x = P.gx = e.x; P.y = P.gy = e.y; P.dx = P.dy = 0; P.v = 0; P.down = !!e.down; P.road = true; if (e.dead && P.d > 70) P.gone = true; }
  free(P) {
    const e = P.e; P.held = P.down = false; if (!e) return;
    if (!e.dead) { e.down = null; e.fight = false; }
    P.x = e.x; P.y = e.y; if (P.cop) { P.gx = P.x; P.gy = P.y; return; } P.flee = 5; this.settle(P);
  }
  // The driver of a car somebody is taking (streettheft.js): sitting in it till its door opens, then out on the ground beside it, up, and away
  driver(id, c) {
    const V = this.game.vehicles, many = this.many || looksNow(), P = this.make(newId(), c.k === POLICE ? COPS + Math.floor(Math.random() * 2) : Math.floor(Math.random() * many), c.x, c.y);
    P.ux = c.ux; P.uy = c.uy; P.seat = [id, 0]; P.seatT = 12; P.held = true; P.d = 0; P.set = true; this.list.push(P);
    const e = this.wake(P), p = V?.poseOf(id); e.vseat = P.seat; e.pose = { kind: 'sit', yaw: c.yaw, h: 0, vehicle: id, seat: 0 }; e.vx = e.vy = 0;
    if (p) V.sitAt(e, e.pose, p, V.find(id)?.rec.k, 0);
    return P;
  }
  seated(P, dt) {
    const g = this.game, V = g.vehicles, e = P.e, id = P.seat[0], q = V.poseOf(id), k = V.find(id)?.rec.k, S = V.carDoors.seq, off = !q || !k || !e;
    if (!off) V.sitAt(e, e.pose, q, k, 0);
    // (the door open: out by the arm. Nobody opened it after all: they drive no more, they get out and go)
    const open = S?.id === id && S.open, late = (P.seatT -= dt) <= 0 || (S?.id !== id && P.seatT < 11);
    if (!open && !late && !off) return;
    P.seat = null; if (!e) { P.lost = true; return; }
    e.vseat = null; e.pose = null;
    const yaw = q?.yaw ?? 0, lx = Math.cos(yaw), ly = -Math.sin(yaw), w = 1.75;
    P.x = P.gx = e.x = (q?.x ?? P.x) + lx * w - Math.sin(yaw) * 0.5; P.y = P.gy = e.y = (q?.y ?? P.y) + ly * w - Math.cos(yaw) * 0.5; e.z = 0; P.ux = lx; P.uy = ly;
    if (open) { e.down = { seq: 5e5 + Math.floor(Math.random() * 1e5), kind: 'ko', v: [lx * 2.2, 0.7, ly * 2.2], hit: 'torso', hv: [lx * 1.6, 0.3, ly * 1.6] }; P.fallT = 2.6; this.say(P, 'passer.robbed'); g.brawl?.grunt?.(e, 1); }
    else { P.held = false; this.settle(P); P.flee = 6; }
    this.share_?.hurry();
  }
  // On along the streets from wherever one is
  settle(P) {
    const e = P; P.gx = P.ex = P.x; P.gy = P.ey = P.y; P.dx = P.dy = 0; P.q = []; P.lead = null; P.set = true; P.wait = 0; P.ok = false;
    // (to the nearest pavement, and on)
    let b = null, bd = 1e9; const pt = { x: 0, y: 0, ux: 0, uy: 0 };
    for (const L of linksNear(e.x, e.y, 24)) if (!L.shut) for (let m = 1; m < L.len; m += 3) for (const side of [1, -1]) { at(L, m, side * this.sideOf(L, side), pt); const d = Math.hypot(pt.x - e.x, pt.y - e.y); if (d < bd) { bd = d; b = [L, m, side]; } }
    if (!b) { P.lost = true; return; }
    P.l = b[0]; P.side = b[2]; P.o = this.sideOf(P.l, P.side); P.n = null; P.last = false; at(P.l, b[1], P.side * P.o, O); P.end = O.ux * P.ux + O.uy * P.uy >= 0 ? 1 : 0; P.m = P.end ? b[1] : P.l.len - b[1]; P.q.push([O.x, O.y, 0]);
  }

  // ---------- the same for all who play (townshare.js) ----------
  byId(id) { return this.list.find(P => P.id === id) || null; }
  busy(P) { const e = P.e; return !!e && (this.game.talk?.cur?.e === e || this.after === e); }
  // What is told of one: the look, which way, how fast, what they are doing; and in a fight or on the ground, how
  told(P) {
    const p = this.game.player, e = P.e, D = e?.down, talk = this.busy(P), a = talk || e?.hold > 0 ? Math.atan2(p.x - P.x, p.y - P.y) : P.held && e?.dir ? Math.atan2(e.dir[0], e.dir[1]) : Math.atan2(P.ux, P.uy);
    const out = [P.k, Math.round(a * 100) / 100, Math.round((P.held ? Math.hypot(e?.vx || 0, e?.vy || 0) : P.v) * 10) / 10, (P.road ? 1 : 0) | (P.q[0]?.[2] === 1 ? 2 : 0) | (P.flee > 0 || (P.held && e?.gait > 0) ? 4 : 0) | (P.held ? 8 : 0) | (talk ? 16 : 0) | (e?.fight ? 32 : 0)];
    if (P.held) { const r = v => Math.round((v || 0) * 100) / 100; out.push(Math.round(this.game.brawl?.npcs.get(e?.id)?.hp ?? 0)); if (D) out.push(D.seq, D.kind === 'dead' ? 1 : 0, D.v.map(r), D.hit === 'torso' ? 1 : 0, (D.hv || D.v).map(r)); }
    return out;
  }
  told_(conn, id, ver, x, y, [k, a, v, fl, hp, seq, dead, dv, hit, hv], at, ts) {
    if (!LOOKS[k] || !Number.isFinite(a) || !Number.isFinite(v) || !Number.isInteger(fl)) return;
    let P = this.byId(id); const g = this.game, p = g.player, S = this.share_;
    if (P && !S.wins(P, conn, ver)) return;
    if (!P) {
      if (this.list.length > 180 || Math.hypot(x - p.x, y - p.y) > Q[S.least(this.mine())].r * 1.35) return;
      P = this.make(id, k, x, y); P.ux = Math.sin(a); P.uy = Math.cos(a); P.set = true; this.list.push(P);
    } else if (P.far == null) { if (P.e) { g.brawl?.npcs.delete(P.e.id); P.e.kbUntil = 0; } if (this.after === P.e) this.after = null; }
    if (P.far !== conn) { P.far = conn; P.tr = track(); P.sx = P.x - x; P.sy = P.y - y; }
    P.ver = ver; P.tr.push(x, y, 0, at, ts); P.to = a; P.v = Math.max(0, Math.min(8, v)); P.fl = fl; P.road = !!(fl & 1); P.flee = fl & 4 ? 1 : 0; P.hp = Number.isFinite(hp) ? hp : undefined;
    const three = l => (Array.isArray(l) && l.length === 3 && l.every(Number.isFinite) ? l.map(q => Math.max(-12, Math.min(12, q))) : [0, 0.2, 0]);
    if (fl & 8) {
      const e = this.wake(P); P.held = true; e.fight = !!(fl & 32);
      if (Number.isFinite(seq)) { if (P.raw !== seq || (dead && !e.dead)) { P.raw = seq; e.down = { seq: 2e6 + seq + Math.random(), kind: dead ? 'dead' : 'ko', v: three(dv), hit: hit ? 'torso' : 'head', hv: three(hv) }; e.dead = !!dead; } } else { P.raw = null; e.down = null; }
      P.down = !!e.down;
    } else if (P.held) { P.held = P.down = false; P.raw = null; if (P.e && !P.e.dead) { P.e.down = null; P.e.fight = false; } }
  }
  gone(conn, ids) { for (const P of this.list) if (P.far === conn && ids.has(P.id)) P.lost = true; }
  only(conn, ids) { for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].far === conn && !ids.has(this.list[i].id)) this.list.splice(i, 1); }
  // One another game moves, this frame of them
  follow(P, dt, p, car, L) {
    const s = P.tr.sample(performance.now(), PT); if (!s) return;
    const g = this.game, e = P.e, x = P.x, y = P.y, k = Math.exp(-dt * 3); P.sx *= k; P.sy *= k;
    P.x = P.gx = s[0] + P.sx; P.y = P.gy = s[1] + P.sy; const d = Math.hypot(P.x - x, P.y - y); P.s += d;
    this.face(P, Math.sin(P.to), Math.cos(P.to), dt);
    if (e) {
      e.x = P.ex = P.x; e.y = P.ey = P.y; e.vx = P.v > 0.1 && !e.down ? P.ux * P.v : 0; e.vy = P.v > 0.1 && !e.down ? P.uy * P.v : 0; e.step += d * 3.2; e.gait = P.flee ? 1 : 0;
      if (!e.down) e.faceTo(P.ux, P.uy);
    }
    // (your car coming at them: this game's from now on, dodge)
    if (car && !P.held) { const v = Math.abs(car.v), q = Math.sign(car.v) || 1, fx = Math.sin(car.yaw) * q, fy = Math.cos(car.yaw) * q, dx = P.x - car.x, dy = P.y - car.y, f = dx * fx + dy * fy; if (v > 2 && f > -car.l && f < car.l + v * 1.7 + 2 && Math.abs(dy * fx - dx * fy) < car.w + 1.6) { this.take(P); return; } }
    if ((P.farT = (P.farT || Math.random() * 0.3) - dt) > 0) return;
    P.farT = 0.3;
    // (crossing, or waiting to: the cars of this game stop for them)
    if (P.fl & 3) for (const l of linksNear(P.x, P.y, 14)) for (const end of [0, 1]) if (zebraAt(l, end)) { at(l, end ? l.len - zebraM(l) : zebraM(l), 0, O); if (Math.hypot(O.x - P.x, O.y - P.y) < l.half + 2.4) (P.fl & 1 ? l.zebraOn : l.zebraWait)[end] = g.time; }
    // (its game's player is far from them now, and one is nearer: this game's)
    const o = this.share_.near.find(q => q.conn === P.far), far = o ? Math.hypot(P.x - o.x, P.y - o.y) : 0; if (!P.held && o && far > L.r && P.d < L.r && P.d < far - 12) this.take(P);
  }
  // This game moves them from now on
  take(P) {
    if (P.far == null) return;
    const e = P.e, B = this.game.brawl;
    P.far = null; P.ver++; P.tr = null; P.hold = 0; P.flee = P.flee ? 4 : 0; this.share_?.hurry();
    if (e && P.held && !e.dead && B) B.sore.set(e.id, { hp: P.hp || 1, at: this.game.time, gave: !e.fight && !e.down });   // (a fight that was on goes on as it was)
    this.settle(P);
  }
  orphans(conn) { for (const P of this.list) if (P.far === conn) this.take(P); }
  // brawl.js sendNpc: how a fight of this game goes; now: a gesture (arm: the hand of a warning), seen in the others too
  fought(F, now, arm) { const P = F.n.passer; if (P.far != null) return; if (now && F.emK) this.share_?.tell('em', [P.id, F.emK, arm]); if (now) this.share_?.hurry(); }

  entities(sc) { return sc === this.world && this.people.length ? this.people : null; }

  // ---------- what they do about things ----------
  // (told: another game says so; each one sees to those it moves)
  alarm(x, y, r, except = null, level = 2, told = false) {
    let said = 0; if (!told) this.share_?.tell('al', [Math.round(x * 10) / 10, Math.round(y * 10) / 10, r, level]);
    for (const P of this.list) {
      if (P === except || P.held || P.cop || P.seat || P.far != null) continue;
      const dx = P.x - x, dy = P.y - y, d = Math.hypot(dx, dy); if (d > r) continue;
      if (level > 1) {
        if (!(P.flee > 0) && !P.q.length && !P.n && !P.lead) { at(P.l, P.end ? P.m : P.l.len - P.m, 0, O); const s = P.end ? 1 : -1; if ((O.ux * dx + O.uy * dy) * s < 0) { P.end = 1 - P.end; P.m = P.l.len - P.m; P.last = false; } }
        P.flee = 5 + Math.random() * 6; P.hold = 0; P.lead = null;
      } else { P.hold = Math.max(P.hold, 2 + Math.random() * 3); P.look = 0; P.ux = -dx / (d || 1); P.uy = -dy / (d || 1); }
      if (said < 2 && d < 16 && Math.random() < 0.7) { said++; this.game.social?.later?.(() => this.say(P, level > 1 ? 'passer.scared' : 'passer.shock'), Math.random() * 0.6); }
    }
  }
  say(P, key) { const e = P.e, l = tList(key), i = Math.floor(Math.random() * l.length); if (!e || e.dead || e.down || !l.length) return; this.game.social?.say(e, l[i], { name: e.name }); this.share_?.tell('sy', [P.id, key, i]); }
  // brawl.js: one of them was hit by you
  hit(e, F, first, by = null) { const P = e.passer; if (!P) return; P.held = true; if (!by) { const L = this.game.police; if (P.k >= COPS) { if (first || F.hp <= 0) L?.crime('hit_officer', e.x, e.y); } else if (P.ran === undefined || this.game.time - P.ran > 3) { if (first) L?.crime('assault', e.x, e.y); else if (F.hp <= 0) L?.crime('ko', e.x, e.y); } } if (first) this.alarm(e.x, e.y, 13, P, F.st === 'fight' ? 1 : 2); }
  died(e, by = null) { if (!e.passer) return; if (!by) this.game.police?.crime(e.passer.k >= COPS ? 'kill_officer' : 'kill', e.x, e.y); this.alarm(e.x, e.y, 30, e.passer, 2); }
  // social.js: their answer to a greeting (a 0) or to being provoked (1)
  answer(e, a) {
    const P = e.passer, key = a ? 'passer.insulted' : this.game.days.info?.rain && Math.random() < 0.5 ? 'passer.greet.rain' : 'passer.greet', l = tList(key), i = Math.floor(Math.random() * l.length);
    if (P) { if (!(P.far != null && P.fl & 16)) this.take(P); P.hold = Math.max(P.hold, 2); if (P.far == null) this.share_?.tell('sy', [P.id, key, i]); }
    return { text: l[i], gesture: a ? 'dismiss' : 'nod' };
  }

  // ---------- asking them the way (E) ----------
  can(e, p) { return !e.passer.cop && !(e.passer.far != null && e.passer.fl & 16) && !e.hidden && !e.down && !e.dead && !e.passer.held && !(e.passer.flee > 0) && Math.hypot(e.x - p.x, e.y - p.y) < TALK_R; }
  aimables(p, sc, box) {
    if (sc !== this.world || !this.people.length) return null;
    const out = [], g = this.game;
    for (const e of this.people) if (this.can(e, p)) out.push({ kind: 'sys', e, box: box(nearX(e.x, p.x), e.y, 0.35, 0.35, 0, g.view3d?.personHeight?.(e, 1.6) ?? 1.6), act: () => this.action(e) });
    return out.length ? out : null;
  }
  interact(p, sc) {
    if (sc !== this.world) return null;
    let b = null, bd = 1.7; for (const e of this.people) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (this.can(e, p) && d < bd) { bd = d; b = e; } }
    return b ? this.action(b) : null;
  }
  action(e) { return { text: t('passer.ask'), who: e, run: () => this.talk(e) }; }   // (who: whom it is about, game.js npcOf)
  talk(e) {
    const g = this.game; if (!g.talk?.stranger) return;
    this.take(e.passer); e.passer.hold = 1; this.after = e;
    g.talk.stranger({ id: `tv:${e.id}`, e, name: t('passer.name'), temper: e.temper, say: k => any(tList(k.startsWith('bye') ? 'passer.bye' : k === 'so' ? 'passer.so' : 'passer.cut')) || '', run: T => this.chat(T, e) }).finally(() => { if (this.after === e) this.after = null; });
  }
  // The places one may ask for: the great buildings by here, and the nearest shop of a few kinds
  places(p) {
    const S = this.game.city?.shops, by = new Map(); if (!S) return [];
    for (const o of S.values()) { if (o.kind === PORTAL || o.home) continue; const [x, y] = this.game.city.rooms.doorOf(o), d = Math.hypot(x - p.x, y - p.y), had = by.get(o.kind); if (d < 900 && (!had || d < had.d)) by.set(o.kind, { o, x, y, d }); }
    const L = [...by.values()].filter(q => q.d > 12).sort((a, b) => (b.o.grand ? 1 : 0) - (a.o.grand ? 1 : 0) || a.d - b.d);
    return L.slice(0, 6).map(q => ({ ...q, title: titleOf(q.o) }));
  }
  async chat(T, e) {
    const g = this.game, talk = g.talk, id = T.id, p = g.player;
    await talk.say(id, [any(tList('passer.hello'))]);
    const L = this.places(p);
    while (T.live) {
      const k = await talk.menu(T, [...L.map((q, i) => ({ id: `p${i}`, text: t('passer.where', { place: q.title }) })), { id: 'bye', text: t('npc.opt.bye') }]);
      if (!T.live) return;
      const q = k && k[0] === 'p' ? L[+k.slice(1)] : null;
      if (!q) { talk.bye(T); return; }
      const dx = q.x - e.x, dy = q.y - e.y, m = Math.hypot(dx, dy), dir = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'][(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8];
      talk.point?.(T, q.x, q.y);
      g.route?.set({ x: q.x, y: q.y, kind: 'place', name: q.title }); this.asked = (this.asked || 0) + 1;
      await talk.say(id, [t('passer.way', { place: q.title, m: Math.max(10, Math.round(m / 10) * 10), dir: t(`place.dir.${dir}`) })]);
    }
  }
}
