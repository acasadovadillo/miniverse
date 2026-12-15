// Big loose things on the move (ROADMAP «Objetos con físicas reales»; switch soltarfisica, as dropphysics.js, whose solver this
// uses): a log, a sack or a carcass put down on a slope or from a height rolls, slides or falls to where it stops, a log is
// rolled a step with a kick across it (K), and a vehicle knocks them ahead of it (vehicles.js driving → ram).
//
// They are things placed on a tile (carry.js), with their day, their quality and who got them in the chunk, and so they stay:
// the whole way is worked out at once when it starts (simulate), the thing is put straight away on the last tile of it where
// it fits (canPlace: never on what is built, a bed, water, a doorway or somebody else's plot), and what is seen rolling is only
// drawn (three/loosebig3d.js; the one on its tile is hidden meanwhile, world3d.js hides). A save, a lost connection or another
// player taking it half way can lose nothing. Playing together the change of the chunk goes as any other and 'bm' tells the
// others the way it went, to draw it (a game from before sees it at its place at once).
//
// Only in the open world. The strongbox of the smugglers never goes off by itself, nor what is built or is furniture (a
// barrel, a wheelbarrow with its load).
import { BULKY } from './carry-items.js';
import { parsePlaced } from './pieces.js';
import { dxOf, wrapX } from './world/planet.js';
import { DROP_PHYS_ON, groundAt, simulate, madeOf } from './dropphysics.js';
import { Audio } from './audio.js';

const FALL = 0.6;                    // m lower than your feet for it to fall and not just be put down
const ROLL_S = 0.22, SLIDE_S = 0.56; // the slope (m per m) that makes a log roll, across it, and anything slide
const REACH = 10;                    // m it goes at most (an edit further than a chunk or two from you would be refused)
const KICK_V = 2.1;                  // m/s a log rolls off the boot: a step
const RAM_V = 2.5, RAM_MOST = 7, RAM_E = 0.85;   // m/s of the vehicle from which it is knocked away; its speed at most; how much of the shared speed
const EVERY = 2, HEARD_MOST = 120, SHOW_R = 96;  // one step of how many is kept of the way; points of a heard one; m from you
const LINGER = 0.3;                  // s it is still drawn once there, while its chunk is made again

const movable = id => !!BULKY[id] && !BULKY[id].self;
const r2 = v => Math.round(v * 100) / 100;

export class LooseBig {
  constructor(game) {
    this.game = game;
    this.rolling = [];         // on their way: { id, to, r, roll, key, path: [x, y, h…], step (s), t, dur, hit, done }
    this.hidden = new Map();   // the things on their tile not to draw yet: key → how many on their way there
    this.stuck = new Map();    // tiles rammed with nowhere to go: key → until when
  }
  get on() { const g = this.game; return DROP_PHYS_ON && !!g.world && g.scene === g.world; }
  reset() { this.rolling.length = 0; this.hidden.clear(); this.stuck.clear(); }
  // Is the thing on that tile still rolling there? (world3d.js buildChunk)
  hides(key) { return this.hidden.size > 0 && this.hidden.has(key); }

  // ---------- where it would go ----------
  // Let go at (x, y), h high, at that speed, lying as r (0 along x, 1 along y): { id, to, r, roll, path, step, hit }, or null if it
  // would not get off its tile (from: the tile it is on now, [tx, ty], or null). hull: the vehicle that does not stop it
  way(id, x, y, h, vx, vy, vz, r, from = null, hull = null) {
    const g = this.game, w = g.world, p = g.player, path = [], [sx, sy] = vx || vy ? [vx, vy] : this.slope(w, x, y);
    const roll = id === 'log' && Math.abs(r ? sx : sy) >= Math.abs(r ? sy : sx);   // (across the way it lies; along it, it slides)
    let last = null, lastN = 0, key = '', fits = false, n = 0, hit = -1;
    const at = (ax, ay, ah) => {
      if (Math.hypot(ax - x, ay - y) > REACH || w.waterDepth(ax, ay) > 0) return false;
      const wx = wrapX(ax), tx = Math.floor(wx), ty = Math.floor(ay), k = `${tx},${ty}`;
      if (k !== key) { key = k; fits = (from && from[0] === tx && from[1] === ty) || this.fits(tx, ty, id, p); if (fits) last = [tx, ty]; }
      if (hit < 0 && ah - groundAt(w, ax, ay) < 0.04) hit = n;
      if (n++ % EVERY === 0) path.push(ax, ay, ah);
      if (fits) lastN = path.length;
      return true;
    };
    simulate(g, w, id, x, y, h, vx, vy, vz, { at, roll, r: 0.3, skip: c => (from && c.x0 !== undefined && !c.obb && Math.floor(c.x0) === from[0] && Math.floor(c.y0) === from[1] && c.x1 - c.x0 < 1 && c.y1 - c.y0 < 1) || (hull !== null && c.vehicle === hull) });
    if (!last || lastN < 3 || (from && last[0] === from[0] && last[1] === from[1])) return null;
    path.length = lastN;
    // (the end of it, hardly moving: cut)
    const ex = path[lastN - 3], ey = path[lastN - 2], eh = path[lastN - 1];
    while (path.length > 9 && Math.hypot(path[path.length - 6] - ex, path[path.length - 5] - ey, path[path.length - 4] - eh) < 0.08) path.length -= 3;
    this.centre(path, last, w);
    return { id, to: last, r, roll, path, step: EVERY / 30, hit: Math.min(path.length / 3 - 1, hit < 0 ? Infinity : hit / EVERY) };
  }
  // (its place is the middle of the tile: the end of the way bends there little by little)
  centre(path, [tx, ty], w) {
    const n = path.length / 3, ex = dxOf(tx + 0.5, path[path.length - 3]), ey = ty + 0.5 - path[path.length - 2], a = Math.max(1, Math.ceil(n * 0.5));
    for (let i = n - a; i < n; i++) { const u = (i - (n - a) + 1) / a, k = u * u * (3 - 2 * u); path[i * 3] += ex * k; path[i * 3 + 1] += ey * k; }
    path.push(path[path.length - 3], path[path.length - 2], groundAt(w, tx + 0.5, ty + 0.5));
  }
  fits(tx, ty, id, p) {
    const w = this.game.world;
    return !!w.canPlace(tx, ty, id, p) && !w.doorNear?.(tx + 0.5, ty + 0.5, 1.05) && !this.game.lots?.why?.(tx, ty);
  }
  // The fall of the ground at (x, y), m per m, towards +x and +y
  slope(w, x, y) { const e = 0.4; return [(groundAt(w, x - e, y) - groundAt(w, x + e, y)) / (2 * e), (groundAt(w, x, y - e) - groundAt(w, x, y + e)) / (2 * e)]; }

  // ---------- what sets it off ----------
  // Put down from the arms on that tile (carry.js drop): its way if it does not stay there, or null (as always)
  letGo([tx, ty]) {
    const g = this.game, p = g.player, id = g.carry.held;
    if (!this.on || !movable(id) || p.boat || p.aboard) return null;
    const w = g.world, x = tx + 0.5, y = ty + 0.5, h = groundAt(w, x, y), foot = groundAt(w, p.x, p.y) + Math.max(p.z || 0, p.floor || 0), high = foot - h > FALL;
    const r = Math.abs(p.face.x) > Math.abs(p.face.y) ? 0 : 1, [sx, sy] = this.slope(w, x, y), down = Math.hypot(sx, sy), across = Math.abs(r ? sx : sy);
    if (!high && !(down > SLIDE_S || (id === 'log' && across > ROLL_S && across >= down * 0.7))) return null;
    const W = this.way(id, x, y, high ? foot + 0.4 : h + 0.1, high ? p.face.x * 0.4 : 0, high ? p.face.y * 0.4 : 0, 0, r);
    return W && (high || W.to[0] !== tx || W.to[1] !== ty) ? W : null;
  }
  // A kick with nobody and nothing small before the boot (brawl.js land): a log lying across it rolls a step; the rest only thuds
  kick(p) {
    if (!this.on) return false;
    const g = this.game, w = g.world;
    for (const a of [0.5, 0.9, 1.25]) {
      const tx = Math.floor(wrapX(p.x + p.face.x * a)), ty = Math.floor(p.y + p.face.y * a), raw = w.ownAt('placed', tx, ty);
      if (!raw) continue;
      const [id, rot] = parsePlaced(raw);
      if (!movable(id)) return false;
      const r = (rot || 0) % 2, f = r ? p.face.x : p.face.y, x = tx + 0.5, y = ty + 0.5;
      Audio.dropped(madeOf(id), 0.6, 8, false);
      if (id !== 'log' || Math.abs(f) < 0.7 || g.carry.notYours({ tile: [tx, ty] })) return true;
      const W = this.way(id, x, y, groundAt(w, x, y) + 0.02, r ? Math.sign(f) * KICK_V : 0, r ? 0 : Math.sign(f) * KICK_V, 0, r, [tx, ty]);
      if (W) this.send(W, [tx, ty], rot || 0);
      return true;
    }
    return false;
  }
  // The vehicle driven here (vehicles.js driving; D: drive.js): what lies in its way is knocked ahead and it loses some speed
  ram(D) {
    const g = this.game, w = g.world;
    if (!this.on || !D?.ok || !D.body || !(Math.abs(D.v) > RAM_V)) return;
    const S = D.S, f = D.forward(), sg = D.v < 0 ? -1 : 1, av = Math.abs(D.v), fx = f.x * sg, fy = f.z * sg, front = S.half[2] + sg * (S.boxZ || 0) + 0.2, hw = S.half[0], ahead = av * 0.12;
    for (let i = 0; i < 2; i++) for (let j = -1; j <= 1; j++) {
      const x = wrapX(D.x + fx * (front + i * ahead) - fy * hw * j), y = D.y + fy * (front + i * ahead) + fx * hw * j, tx = Math.floor(x), ty = Math.floor(y), raw = w.ownAt('placed', tx, ty);
      if (!raw) continue;
      const [id, rot] = parsePlaced(raw), k = `${tx},${ty}`;
      if (!movable(id) || this.stuck.get(k) > g.time || Math.abs((D.cur?.h ?? 0) - groundAt(w, tx + 0.5, ty + 0.5)) > 1.2) continue;
      const M = D.m || S.mass || 1500, kg = BULKY[id].kg, v = Math.min(RAM_MOST, av * RAM_E * M / (M + kg));
      const W = g.carry.notYours({ tile: [tx, ty] }) ? null : this.way(id, tx + 0.5, ty + 0.5, groundAt(w, tx + 0.5, ty + 0.5) + 0.05, fx * v, fy * v, Math.min(2, v * 0.2), (rot || 0) % 2, [tx, ty], g.vehicles?.driveId ?? null);
      if (!W || !this.send(W, [tx, ty], rot || 0)) { if (this.stuck.size > 32) this.stuck.clear(); this.stuck.set(k, g.time + 1.5); continue; }   // (nowhere to go: it stops the vehicle, as a wall)
      const q = 1 - kg / (M + kg), lv = D.body.linvel();
      D.body.setLinvel({ x: lv.x * q, y: lv.y, z: lv.z * q }, true);
      Audio.dropped(madeOf(id), 1, 20, true);
    }
  }
  // From its tile to the one where its way ends, with all that the chunk knows of it; false if it is no longer there
  send(W, from, rot) {
    const g = this.game, w = g.world, C = g.carry, k = String(from), o = w.placedNear(from[0] + 0.5, from[1] + 0.5, 0.9).find(q => q.layer === 'placed' && q.placed === W.id && !q.fixed && !q.upper && q.tile[0] === from[0] && q.tile[1] === from[1]);
    if (!o) return false;
    const day = C.dayAt(from), cq = C.cqAt(from), wood = C.woods.get(k), cuts = C.splits.get(k);
    if (w.unplace(o) === false) return false;
    C.forget(from);
    if (BULKY[W.id].prey) { C.setDay(W.to, day ?? C.today()); C.setCq(W.to, cq); }
    w.place(...W.to, W.id, rot);
    if (wood !== undefined) C.woods.set(String(W.to), wood);
    if (cuts !== undefined) C.splits.set(String(W.to), cuts);
    this.start(W);
    g.onSave?.();
    return true;
  }

  // ---------- on its way ----------
  start(W, mine = true) {
    const key = `placed:${W.to[0]},${W.to[1]}`, n = W.path.length / 3;
    this.rolling.push({ ...W, key, t: 0, dur: (n - 1) * W.step, done: false, thud: false });
    this.hidden.set(key, (this.hidden.get(key) || 0) + 1);
    const L = this.game.live;
    if (mine && L?.joined && L.net?.ready) L.net.send({ t: 'bm', id: W.id, to: W.to, r: W.r, ro: W.roll ? 1 : 0, s: r2(W.step), n: r2(W.hit), p: W.path.map(r2) });
  }
  heard(m) {
    const g = this.game, p = g.player, P = m.p;
    if (!DROP_PHYS_ON || !p || typeof m.id !== 'string' || !movable(m.id) || !Array.isArray(m.to) || m.to.length !== 2 || !m.to.every(Number.isInteger) || !Array.isArray(P) || P.length < 6 || P.length % 3 || P.length > HEARD_MOST * 3 || !P.every(Number.isFinite)) return;
    if (this.rolling.length >= 12 || Math.abs(dxOf(m.to[0], p.x)) > SHOW_R || Math.abs(m.to[1] - p.y) > SHOW_R) return;
    this.start({ id: m.id, to: [m.to[0], m.to[1]], r: m.r === 1 ? 1 : 0, roll: !!m.ro, path: P.slice(), step: m.s > 0.02 && m.s < 0.2 ? m.s : EVERY / 30, hit: Number.isFinite(m.n) ? m.n : 0 }, false);
  }
  update(dt) {
    for (let i = this.rolling.length - 1; i >= 0; i--) {
      const e = this.rolling[i];
      e.t += dt;
      if (!e.thud && e.t >= e.hit * e.step) { e.thud = true; this.thud(e); }
      if (!e.done && e.t >= e.dur) {
        e.done = true;
        const n = (this.hidden.get(e.key) || 1) - 1;
        if (n > 0) this.hidden.set(e.key, n); else this.hidden.delete(e.key);
        this.game.view3d?.world?.redo?.(e.to);
      }
      if (e.t >= e.dur + LINGER) this.rolling.splice(i, 1);
    }
  }
  thud(e) {
    const p = this.game.player, far = p ? Math.hypot(dxOf(e.to[0], p.x), e.to[1] - p.y) : 99;
    if (far < 16) Audio.dropped(madeOf(e.id), 0.8 * (1 - far / 16), BULKY[e.id].kg, false);
  }
  // Where it is now, into out: { x, y, h }
  at(e, out) {
    const P = e.path, n = P.length / 3, u = Math.min(n - 1, Math.max(0, e.t / e.step)), i = Math.min(n - 2, Math.floor(u)), k = u - i, a = i * 3, b = a + 3;
    out.x = P[a] + (P[b] - P[a]) * k; out.y = P[a + 1] + (P[b + 1] - P[a + 1]) * k; out.h = P[a + 2] + (P[b + 2] - P[a + 2]) * k;
    return out;
  }
}
