// Stunt jumps (PENDIENTES.md #7, the other half of races.js): a handful of places by the roads where the land itself makes a
// ramp: a run-up that ends at an edge with a drop past it (a bank beside a road, a crest, a riverbank). They are found once per
// world seed, by walking the roads round the village (world/roadnet.js, worked out beforehand: nothing is traced here) and reading
// the relief (gen.groundAt, pure: the same list in every game of the world), a few road points a step so no frame pays for it.
// Each is marked with a pennant (a buildable: buildables.js) and listed on the board beside the time trials (races.js board).
//   A jump counts when the player leaves the ground at the edge fast enough, going out over it: on foot sprinting, on horseback
// at a canter or a gallop, or driving (the vehicle's own physics: all four wheels off). On foot or riding, the edge launches you
// as a ramp does (up at the speed times the run-up's slope; Space before it adds the jump) and, while that flight lasts, the
// height is kept true over the land falling away under you (entities.js keeps z over the ground under the feet, which would
// glue you to the slope). Distance (take-off to landing) and air time are measured; the best of each place and way of going
// is kept with the time trials' records (the save's races, best.jumps: older games keep it untouched). Landing too hard is
// the fall of always (entities.js onFall → down.js fell) on foot, and thrown from the saddle (horse.js throwOff) riding; a
// child is never hurt. Each place has a neighbour's record to beat on foot and on horseback, as the courses do.
//   Console: pueblo.races.jumps.list(), .tp(n), .sim(n, 'foot' | 'horse' | 'car').
import { HX, HY, HOME_H } from './world/homeat.js';
import { dir8 } from './heading.js';
import { inBounds } from './world/village.js';
import { wrapX, dxOf, nearX } from './world/planet.js';
import { PEOPLE } from './neighbors.js';
import { GAIT } from './entities.js';
import { SPEED, jumpK, STEEP, CLIFF } from './horseride.js';
import { ihash } from './util.js';
import { reliefAt } from './dells.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t, getLang } from './i18n.js';

const G = 15, JUMP = 5.0;             // (entities.js GRAVITY and JUMP)
const COAST = [16, 60];                // (where the roads leave Torre de la Sal: roads.js HOME)
const REACH = 24000;                   // m from the village: farther road points are not looked at (the coast is flat: the first hills are far away)
const MAX_SPOTS = 6, SPACING = 160;    // how many, and how far apart
const ENDS = 45;                       // m: none this near a road's ends (a hamlet, the village, a landmark)
const DROP_MIN = 1.8;                  // m the land falls in the 6 m past the edge
const SCAN_STEP = 24;                  // road points looked at per step of the game while scanning
const NEAR = 40, LOOK_EVERY = 8;       // within NEAR m of a place it is watched each step, else every LOOK_EVERY steps
const SIDE = 3.5, AHEAD = 1.5, BEFORE = 4;   // the take-off window round the edge: across, past it, and before it (a jump of one's own)
const MIN_V = { foot: 4.5, horse: 6.5, car: 8 };   // m/s to count
const MIN_AIR = 0.3, MIN_M = 2;        // less than this is a hop
const MAX_AIR = 8;                     // s: something went wrong
const HORSE_HARD = 4.5;                // m of fall (from the speed down at landing): thrown from the saddle
const CHILD_VZ = -8.9;                 // a child never lands faster than this (entities.js: onFall from -9)
const MARK_R = 160, MARK_EVERY = 1;    // pennants drawn within MARK_R m, looked at every MARK_EVERY s
const RIVALS = { foot: ['lia', 'dani', 'bruno', 'nilo'], horse: ['paco', 'rosa', 'bruno', 'dani'] };
const dirOf8 = dir8;
const r1 = v => Math.round(v * 10) / 10;
export const fmt = v => { const s = r1(v).toFixed(1); return getLang() === 'es' ? s.replace('.', ',') : s; };
const child = p => !!(p && (p.kid || p.child || p.look?.child || p.look?.age === 'child'));

// A flight over the land from (x, y) along (dx, dy) at v m/s, up at vz: where it comes down. H: the ground's height
export function flight(H, x, y, dx, dy, v, vz) {
  const h = 1 / 60;
  let z = H(x, y) + 0.01, t = 0, d = 0;
  while (t < 4) {
    t += h; d += v * h; vz -= G * h; z += vz * h;
    const g = Math.max(-0.3, H(x + dx * d, y + dy * d));
    if (z <= g) return { m: d, s: t, vz };
  }
  return { m: d, s: t, vz };
}

// The search the places come from (SPOTS; not run by the game): roads.around(x, y, r) → lines, gen.groundAt, round HOME. What is
// built over a place only hides it (Jumps.clear)
export function* search(gen, roads, out, HOME = COAST) {
  const H = (x, y) => (inBounds(wrapX(x), y) ? HOME_H : gen.groundAt(wrapX(x), y));
  // (the Earth's roads are known already, placed.js; another seed's are traced, one a step)
  const makers = roads.around(HOME[0], HOME[1], REACH, false).map(([, make]) => make);
  const found = [];
  for (const make of makers) {
    let r = null;
    try { r = make() ?? null; } catch { r = null; }
    if (!r || !r.n) { yield; continue; }
    for (let i = 1; i + 1 < r.n; i++) {
      if (i % SCAN_STEP === 0) yield;
      const px = r.pts[i * 2], py = r.pts[i * 2 + 1], far = Math.hypot(dxOf(px, HOME[0]), py - HOME[1]);
      if (far > REACH || r.at[i] < ENDS || r.len - r.at[i] < ENDS || (r.dry && !r.dry[i])) continue;
      // (by a bridge: its bank drops into the stream, and the bridge built there would hide the place for good)
      if (r.bridges?.some(b => Math.hypot(dxOf(px, b.x), py - b.y) < (b.L || 0) / 2 + 12)) continue;
      let tx = r.pts[i * 2 + 2] - r.pts[i * 2 - 2], ty = r.pts[i * 2 + 3] - r.pts[i * 2 - 1];
      const l = Math.hypot(tx, ty);
      if (l < 1e-6) continue;
      tx /= l; ty /= l;
      for (const [dx, dy, offs] of [[tx, ty, [0]], [-tx, -ty, [0]], [-ty, tx, [2.5, 4.5]], [ty, -tx, [2.5, 4.5]]]) for (const k of offs) {
        const x = px + dx * k, y = py + dy * k, h = H(x, y);
        if (h < 0.3 || inBounds(wrapX(x), y) || inBounds(wrapX(x + dx * 10), y + dy * 10)) continue;
        const drop = h - H(x + dx * 6, y + dy * 6);
        if (drop < DROP_MIN || drop / 6 >= CLIFF) continue;   // (a cliff: the horse would refuse it)
        const rise = h - H(x - dx * 6, y - dy * 6);
        if (rise < -0.5 || rise > 3.5 || H(x - dx * 3, y - dy * 3) < 0.2 || H(x - dx * 9, y - dy * 9) < 0.1) continue;
        const ramp = Math.max(0, Math.min(0.6, rise / 6)), F = flight(H, x, y, dx, dy, 9, 9 * ramp);
        found.push({ x: wrapX(x), y, dx, dy, drop, ramp, score: F.m + 0.3 * drop - far / 600 });
        yield;
      }
    }
  }
  // The best ones, apart from each other; numbered from the village out
  found.sort((a, b) => b.score - a.score || a.x - b.x || a.y - b.y);
  const pick = [];
  for (const s of found) {
    if (pick.length >= MAX_SPOTS) break;
    if (pick.some(q => Math.hypot(dxOf(q.x, s.x), q.y - s.y) < SPACING)) continue;
    pick.push(s);
  }
  pick.sort((a, b) => Math.hypot(dxOf(a.x, HOME[0]), a.y - HOME[1]) - Math.hypot(dxOf(b.x, HOME[0]), b.y - HOME[1]));
  pick.forEach((s, i) => {
    s.n = i + 1;
    s.id = `${Math.round(s.x)},${Math.round(s.y)}`;
    // (the neighbours' records: what a good go at it gives, a little short of it)
    const est = {
      foot: flight(H, s.x, s.y, s.dx, s.dy, GAIT.foot[2] * 0.97, Math.max(JUMP, GAIT.foot[2] * s.ramp)),
      horse: (v => flight(H, s.x, s.y, s.dx, s.dy, v, Math.max(JUMP * 1.1 * jumpK(v), v * s.ramp)))(s.drop / 6 >= STEEP ? SPEED.canter * 0.92 : SPEED.gallop * 0.92),
    };
    s.best = {};
    for (const m of ['foot', 'horse']) {
      const L = RIVALS[m], who = L[Math.floor(ihash(i, m === 'foot' ? 3 : 5, gen.seed) * L.length)], k = 0.8 + 0.14 * ihash(i, m === 'foot' ? 7 : 11, gen.seed);
      s.best[m] = [who, r1(est[m].m * k), r1(est[m].s * Math.sqrt(k))];
    }
    delete s.score;
  });
  out.push(...pick);
}

// The places, worked out once with search below (the Earth is the same in every save): first Madrigal's, by its tracks, then
// the hills inland from Torre de la Sal. [x, y, the way over it, m it falls, ramp, the neighbours' records: foot, horse]
const SPOTS = [
  [52587.9, 60260, -0.604, 0.797, 2.23, 0.101, ['bruno', 4.8, 0.9], ['dani', 9.8, 1.1]],
  [53479.8, 60232.7, 0.991, 0.137, 1.92, 0.099, ['bruno', 4.6, 0.9], ['dani', 9.5, 1.1]],
  [51866.7, 61609.1, -0.993, -0.121, 1.85, 0.033, ['nilo', 4.5, 0.8], ['paco', 9.1, 1.1]],
  [54514.4, 59265.3, -0.928, 0.372, 2.25, 0, ['lia', 4.4, 0.9], ['bruno', 10.1, 1.2]],
  [55035.3, 59133.2, 0, 1, 1.86, 0, ['dani', 4.6, 0.8], ['rosa', 10.1, 1.1]],
  [55810.2, 59973.4, -0.616, 0.788, 1.88, 0, ['lia', 4.3, 0.8], ['paco', 10.5, 1.2]],
  [5358.3, -8796.5, -0.768, -0.64, 1.83, 0.178, ['bruno', 4.6, 0.8], ['dani', 9.5, 1.1]],
  [-10188, -5983.8, -0.72, 0.694, 2.55, 0.003, ['bruno', 5.1, 0.9], ['dani', 6.9, 1.1]],
  [-10636.6, -5255.9, -0.392, -0.92, 2.33, 0, ['nilo', 4.8, 0.9], ['paco', 9.9, 1.2]],
  [-7672, -9927, -0.966, -0.259, 2.08, 0.004, ['lia', 4.3, 0.8], ['bruno', 9.7, 1.1]],
  [-11846.3, -6980, -0.669, -0.743, 2.54, 0, ['dani', 5.1, 0.9], ['rosa', 7.4, 1.1]],
  [1384.4, -13679.5, -0.889, -0.457, 2.25, 0.204, ['lia', 4.5, 0.9], ['paco', 11, 1.2]],
].map(([x, y, dx, dy, drop, ramp, foot, horse], i) => ({ x, y, dx, dy, drop, ramp, n: i + 1, id: `${Math.round(x)},${Math.round(y)}`, best: { foot, horse } }));

export class Jumps {
  constructor(game, races) {
    this.game = game; this.races = races;
    this.fly = null;          // a jump in the air: { spot, mode, x0, y0, t, g, vz }
    this.n = 0; this.lx = null; this.ly = null; this.wasAir = false; this.near = null;
    this.ok = new Map();      // spot id → [clear?, until when]
    this.markT = 0; this.marks = null; this.marksLoading = false;
  }
  reset() { this.fly = null; this.lx = this.ly = null; this.wasAir = false; this.ok.clear(); }
  get recs() { return (this.races.best.jumps ||= {}); }

  // ---------- the places ----------
  spots() { return this.game.world?.gen?.roads ? SPOTS : null; }
  // Nothing built over its run-up, its edge or where one comes down (looked at again every 10 s)
  clear(s) {
    const g = this.game, w = g.world, now = g.time || 0, had = this.ok.get(s.id);
    if (had && now < had[1]) return had[0];
    let ok = !w.gen?.roads?.keptBy?.(s.x, s.y, 10);
    for (let d = -10; d <= 12 && ok; d += 2) for (const q of [-1, 0, 1]) {
      const x = s.x + s.dx * d - s.dy * q * 1.5, y = s.y + s.dy * d + s.dx * q * 1.5, tx = Math.floor(wrapX(x)), ty = Math.floor(y);
      if (w.at('placed', tx, ty) || w.at('floor', tx, ty) || w.at('roof', tx, ty) || w.levelAt?.(wrapX(x), y) != null) { ok = false; break; }
    }
    this.ok.set(s.id, [ok, now + 10]);
    return ok;
  }
  usable() { return (this.spots() || []).filter(s => this.clear(s)); }

  // ---------- each step (races.js update) ----------
  update(dt) {
    const g = this.game, p = g.player;
    if (!p || !g.world || dt <= 0) return;
    const list = this.spots();
    if (this.fly) return this.flying(dt);
    if (!list || g.scene !== g.world || p.inside) {
      this.lx = null;
      // (in a cave or a house: the pennants are not drawn there; back out, at once again)
      if (g.scene !== g.world && this.marks && !this.hid) { this.marks.sync([], g.world); this.hid = true; this.markT = 0; }
      return;
    }
    this.hid = false;
    const D = g.vehicles?.drive, car = !!(D?.ok && D.ctrl), x = car ? D.x : p.x, y = car ? D.y : p.y;
    // (far from all of them: only now and then)
    if (!this.near && ++this.n % LOOK_EVERY) { this.lx = null; return; }
    this.near = list.find(s => Math.hypot(dxOf(x, s.x), y - s.y) < NEAR && this.clear(s)) || null;
    this.marksAt(dt * (this.near ? 1 : LOOK_EVERY), x, y, list);
    const s = this.near;
    if (!s) { this.lx = null; return; }
    const lx = this.lx, ly = this.ly;
    this.lx = x; this.ly = y;
    const air = car ? [0, 1, 2, 3].every(i => !D.ctrl.wheelIsInContact(i)) : p.airborne, was = this.wasAir;
    this.wasAir = air;
    if (lx === null) return;
    const vx = dxOf(x, lx) / dt, vy = (y - ly) / dt, v = Math.hypot(vx, vy);
    if (v > 60) return;   // (a teleport)
    const mode = car ? 'car' : this.races.modeOf(p);
    if (!mode || (!car && (p.swim || p.down || p.ghost || p.pose || p.pushing || p.driving || p.boat || p.aboard))) return;
    const ax = dxOf(x, s.x), ay = y - s.y, along = ax * s.dx + ay * s.dy, side = -ax * s.dy + ay * s.dx;
    if (Math.abs(side) > SIDE + (car ? 1.5 : 0) || v < MIN_V[mode] || (vx * s.dx + vy * s.dy) / v < 0.55) return;
    if (car) { if (air && !was && along >= -3 && along <= AHEAD + 3) this.start(s, mode, lx, ly, 0); return; }
    // (off the ground already, just now, before the edge: a jump of one's own, from where the feet left it)
    if (air && !was && along >= -BEFORE && along <= AHEAD) return this.start(s, mode, lx, ly, p.vz);
    // (over the edge on the ground: the ramp throws you up)
    if (!air && along >= -0.3 && along <= AHEAD) {
      p.vz = Math.max(1.2, v * s.ramp); p.z = (p.floor || 0) + 0.02;
      this.start(s, mode, x, y, p.vz);
    }
  }
  start(s, mode, x0, y0, vz) {
    const g = this.game, p = g.player;
    this.fly = { spot: s, mode, x0, y0, t: 0, g: mode === 'car' ? 0 : this.groundY(p.x, p.y), vz, x: x0, y: y0 };
    Audio.swish?.();
  }
  groundY(x, y) { const g = this.game, V = g.view3d; return V?.groundY && V.terrain ? V.groundY(g.world, x, y) : g.world.surfaceAt(x, y); }
  flying(dt) {
    const g = this.game, p = g.player, f = this.fly;
    f.t += dt;
    if (f.mode === 'car') {
      const D = g.vehicles?.drive;
      if (!D?.ok || !D.ctrl) { this.fly = null; return; }
      f.x = D.x; f.y = D.y;
      const down = [0, 1, 2, 3].filter(i => D.ctrl.wheelIsInContact(i)).length;
      if (down >= 2 || f.t > MAX_AIR) this.land();
      return;
    }
    if (g.scene !== g.world || f.t > MAX_AIR) { this.fly = null; this.wasAir = p.airborne; return; }
    // (moved too far in a step: a teleport, a respawn or a fast trip — no jump)
    if (Math.hypot(dxOf(p.x, f.x), p.y - f.y) > 60 * dt + 0.5) { this.fly = null; this.wasAir = p.airborne; this.lx = null; return; }
    f.x = p.x; f.y = p.y;
    // (down: a landing too hard on foot has thrown you already, entities.js onFall; it still counts)
    if (!p.airborne || p.swim) return this.land();
    if (this.races.modeOf(p) !== f.mode || p.down) { this.fly = null; this.wasAir = true; return; }
    // (the land falling away under the flight: the height kept true; rising, it comes up to meet you)
    const h = this.groundY(p.x, p.y);
    p.z += f.g - h; f.g = h;
    if (p.z <= (p.floor || 0)) p.z = (p.floor || 0) + 1e-4;
    if (child(p) && p.vz < CHILD_VZ) p.vz = CHILD_VZ;
    f.vz = p.vz;
  }
  land() {
    const g = this.game, p = g.player, f = this.fly;
    this.fly = null; this.wasAir = false; this.lx = null;
    const m = Math.hypot(dxOf(f.x, f.x0), f.y - f.y0), vz = f.vz - G / 60, fell = vz * vz / (2 * G);
    // (too hard in the saddle: thrown, as from a scared horse. On foot entities.js onFall has seen to it already)
    if (f.mode === 'horse' && vz < 0 && fell >= HORSE_HARD && !child(p) && p.mount && g.horse?.ridden) g.horse.throwOff(g.horse.ridden);
    this.result(f.spot, f.mode, m, f.t);
  }
  // A jump done: the result, the records
  result(s, mode, m, sec) {
    const g = this.game;
    if (sec < MIN_AIR || m < MIN_M) return null;
    m = r1(m); sec = r1(sec);
    hud.toast?.(t('jump.result', { m: fmt(m), s: fmt(sec) }), 'good');
    const R = (this.recs[s.id] ||= {}), old = R[mode]?.[0] || 0, rival = s.best?.[mode];
    if (m > old) {
      R[mode] = [m, sec];
      Audio.unlock?.();
      hud.toast?.(old ? t('jump.record', { n: s.n, old: fmt(old) }) : t('jump.first', { n: s.n, m: fmt(m) }), 'good');
      if (rival && m > rival[1] && old <= rival[1]) { hud.toast?.(t('jump.beat', { who: PEOPLE[rival[0]]?.name || rival[0], m: fmt(rival[1]) }), 'good'); g.neighbors?.addPoints?.(rival[0], 4); }
      g.onSave?.();
    }
    return { m, s: sec };
  }

  // ---------- the pennants (three/jumps3d.js, loaded when one is near) ----------
  marksAt(dt, x, y, list) {
    const g = this.game, V = g.view3d;
    if (!V?.scene || (this.markT -= dt) > 0) return;
    this.markT = MARK_EVERY;
    const show = g.scene === g.world ? list.filter(s => Math.hypot(dxOf(x, s.x), y - s.y) < MARK_R && this.clear(s)) : [];
    if (!this.marks) {
      if (!show.length || this.marksLoading) return;
      this.marksLoading = true;
      import('./three/jumps3d.js').then(M => { this.marks = new M.JumpMarks(V); }).catch(e => console.warn('jumps: marks', e)).finally(() => { this.marksLoading = false; });
      return;
    }
    // (a pennant beside the edge, out of the way, and over the planet's seam where you are)
    this.marks.sync(show.map(s => ({ id: s.id, x: nearX(s.x - s.dy * 2.4, x), y: s.y + s.dx * 2.4, yaw: Math.atan2(s.dx, s.dy) })), g.world);
  }

  // ---------- the board (races.js board) ----------
  async board() {
    const g = this.game, L = this.usable().filter(s => Math.hypot(dxOf(s.x, HX), s.y - HY) < REACH), name = id => PEOPLE[id]?.name || id;
    if (!L.length) { await hud.say(t('jump.board'), [t('jump.none')]); return false; }
    const rec = (s, m) => { const me = this.recs[s.id]?.[m]; return me ? `${fmt(me[0])} m` : '—'; };
    const text = L.map(s => {
      const lines = ['foot', 'horse'].map(m => t('jump.rec', { mode: t(`race.mode.${m}`), who: name(s.best[m][0]), m: fmt(s.best[m][1]), me: rec(s, m) }));
      if (this.recs[s.id]?.car) lines.push(t('jump.rec_car', { me: rec(s, 'car') }));
      return `${t('jump.line', { n: s.n, m: Math.round(Math.hypot(dxOf(s.x, HX), s.y - HY) / 10) * 10, dir: t(`place.dir.${dirOf8(dxOf(s.x, HX), s.y - HY)}`) })}: ${lines.join(' · ')}`;
    }).join('\n');
    const pick = await hud.ask(t('jump.board'), `${t('jump.intro')}\n${text}`, [...L.map(s => t('jump.go', { n: s.n })), t('common.back')]);
    if (pick < 0 || pick >= L.length) return false;
    return this.mark(L[pick]);
  }
  // The way to its run-up, on the maps and the ground (route.js)
  mark(s) {
    const ok = !!this.game.route?.set?.({ x: wrapX(s.x - s.dx * 15), y: s.y - s.dy * 15, kind: 'point', name: t('jump.name', { n: s.n }) });
    if (ok) hud.toast?.(t('jump.marked', { n: s.n }), 'good');
    return ok;
  }

  // ---------- the console (pueblo.races.jumps) ----------
  list() { return (this.spots() || []).map(s => ({ n: s.n, id: s.id, x: r1(s.x), y: r1(s.y), dir: [Math.round(s.dx * 100) / 100, Math.round(s.dy * 100) / 100], drop: r1(s.drop), ramp: Math.round(s.ramp * 100) / 100, clear: this.clear(s), foot: s.best.foot.join(' '), horse: s.best.horse.join(' '), mine: this.recs[s.id] || null })); }
  spot(n) { return (this.spots() || []).find(s => s.n === n) || null; }
  // To its run-up (back metres from the edge), facing it
  tp(n, back = 25) {
    const s = this.spot(n), g = this.game, p = g.player;
    if (!s || !p) return false;
    this.fly = null;
    if (!g.teleport(wrapX(s.x - s.dx * back), s.y - s.dy * back, true)) return false;
    p.face = { x: s.dx, y: s.dy }; p.dir = [s.dx, s.dy];
    this.lx = null;
    return true;
  }
  // A jump worked out as a good go at it would be (no flying: only the result and the records)
  sim(n, mode = 'foot') {
    const s = this.spot(n), g = this.game, gen = g.world?.gen;
    if (!s || !gen || !MIN_V[mode]) return null;
    const H = (x, y) => (inBounds(wrapX(x), y) ? HOME_H : reliefAt(g, wrapX(x), y));   // (with the dells, as the flight would land: not the list's search, pure)
    const v = mode === 'foot' ? GAIT.foot[2] : mode === 'horse' ? SPEED.gallop : 14, vz = Math.max(mode === 'car' ? 0 : mode === 'horse' ? JUMP * 1.1 * jumpK(v) : JUMP, v * s.ramp);
    const F = flight(H, s.x, s.y, s.dx, s.dy, v, vz);
    return this.result(s, mode, F.m, F.s);
  }
}
