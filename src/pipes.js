// Running water (docs/planes/PLAN-construccion-realista.md §3.2, switch tuberias). Pipes are laid with B and dragged as fences
// are (pieces.js, piece 'pipe': low on the floor or half buried outside, walked over, through a wall where there is a pipe on its
// other side). A sink, a basin or a tub is ON TAP when a chain of pipe tiles, side by side or through a wall, joins a tile beside
// a well to a tile beside it (or under it). Then its tap runs when it is used, and drips now and then; the sink, with nothing to
// do before, gives a drink, a wash of the hands, and fills a canteen, a jug or the watering can; the basin and the tub fill a
// canteen too. Without a pipe each one works exactly as before: nothing is taken away. The aim hint says which it is.
//   pipes.onTap(o, sc)            is this placed sink, basin or tub (a chunk object) on tap?
//   pipes.tag(o, text, sc)        the aim hint, with "On tap" or "No running water: lay a pipe to a well"
//   pipes.fixtureAction(o, pick)  E on one on tap (game.placedAction), or null: as before
//   pipes.flow(o, s, keep)        its tap runs s seconds (and while keep() says so): drops falling, as gather.js chips
//   pipes.network(tx, ty)         the network a pipe tile is in: { tiles, well, cut } (also for the console)
// The pipes are ordinary placed pieces: saved, synced, arbitrated and protected as any (build.js, lots.js, law.js). Each game
// works the network out for itself from the world: a flood fill per network, kept until the world changes (world.touches,
// looked at no more than every FLUSH_MS), NET_MAX tiles at most. Nothing of it is saved or sent.
import { pipeSides, PIPE, PIPE_SIDES, PIPE_FIXTURES, PIPES_ON } from './pieces.js';
import { ITEMS, itemNoun } from './items.js';
import { extraTiles, yawOf } from './art/stations.js';
import { sideOf, dirOf } from './world/fit.js';
import { THIRST_MAX } from './needs.js';
import { CAN_MAX } from './farm.js';
import { t } from './i18n.js';
import { Audio } from './audio.js';

export const NET_MAX = 400;          // tiles a network is followed for, at most
const FLUSH_MS = 200;                // ms: the cache is not thrown away more often than this
const NEAR_R = 10, NEAR_S = 1.5;     // the fixtures on tap that drip: within this many tiles, looked for every so many seconds
const RATE = 60;                     // drops a second from a running tap
const KEEP_MAX = 30;                 // s a tap runs at most while keep() holds (a long drink)
// Where each one's water comes out, in its model's frame (three/models.js): [across, the spout's height, forward, the height it
// falls to: the basin, the sink's stone, the tub's water]
const TAPS = { fregadero: [0, 1.07, -0.1, 0.9], lavabo: [0, 0.99, -0.18, 0.86], banera: [0, 0.83, -0.22, 0.52] };
const WATER = ['#9ad0ff', '#7ab8e0', '#d8f0ff'];
const key = (x, y) => `${x},${y}`;

export class Pipes {
  constructor(game) {
    this.game = game;
    this.on = PIPES_ON;
    this.nets = new Map();     // pipe tile → its network { tiles, well, cut }
    this.taps = new Map();     // fixture's key → on tap or not
    this.ver = -1; this.flushed = -1e9;
    this.runs = [];            // the taps running: { k, x, y, top, low, until, keep, end, acc }
    this.near = []; this.nearAt = -1e9; this.drip = 0;
    this.side = [0, 0, 0, 0];
  }
  reset() { this.flush(); this.runs.length = 0; this.near = []; this.nearAt = -1e9; }
  flush() { this.nets.clear(); this.taps.clear(); this.ver = -1; }
  // (the world has changed since: what was worked out goes, but not more often than every FLUSH_MS)
  fresh() {
    const w = this.game.world, v = w?.touches;
    if (v === this.ver) return;
    const now = performance.now();
    if (now - this.flushed < FLUSH_MS && this.ver !== -1) return;
    this.nets.clear(); this.taps.clear(); this.ver = v; this.flushed = now;
  }

  // ---------- the network ----------
  network(tx, ty) {
    const w = this.game.world;
    if (!w?.pieceAt || w.pieceAt(tx, ty)?.kind !== 'pipe') return null;
    this.fresh();
    const k0 = key(tx, ty), had = this.nets.get(k0);
    if (had) return had;
    const net = { tiles: [], well: false, cut: false }, seen = new Set([k0]), todo = [[tx, ty]], s = this.side;
    while (todo.length) {
      const [x, y] = todo.pop();
      net.tiles.push([x, y]); this.nets.set(key(x, y), net);
      if (net.tiles.length >= NET_MAX) { net.cut = true; break; }
      pipeSides(w, x, y, s, false);
      for (let i = 0; i < 4; i++) {
        if (s[i] === PIPE.well) net.well = true;
        if (s[i] !== PIPE.pipe && s[i] !== PIPE.wall) continue;
        const [dx, dy] = PIPE_SIDES[i], n = s[i] === PIPE.wall ? 2 : 1, nx = x + dx * n, ny = y + dy * n, nk = key(nx, ny);
        if (!seen.has(nk)) { seen.add(nk); todo.push([nx, ny]); }
      }
    }
    return net;
  }
  // The tiles a fixture stands on: its own, a tub's foot laid by tiles, and those under its corners when it was placed free
  fixtureTiles(o) {
    const out = [o.tile, ...extraTiles(o.placed, o.tile[0], o.tile[1], o.rot)], b = o.obb;
    if (b) for (const [i, j] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const u = i * Math.max(0, b.hx - 0.08), v = j * Math.max(0, b.hy - 0.08);
      out.push([Math.floor(b.x + b.ux * u + b.vx * v), Math.floor(b.y + b.uy * u + b.vy * v)]);
    } else out.push([Math.floor(o.x), Math.floor(o.y)]);
    return out;
  }
  isFixture(o) { return !!o?.tile && !o.unknown && !o.upper && PIPE_FIXTURES.has(o.placed); }
  onTap(o, sc = this.game.scene) {
    const w = this.game.world;
    if (!this.on || !w || sc !== w || !this.isFixture(o)) return false;
    this.fresh();
    const k = o.key || key(...o.tile);
    let v = this.taps.get(k);
    if (v === undefined) this.taps.set(k, (v = this.reaches(o)));
    return v;
  }
  reaches(o) {
    const w = this.game.world, seen = new Set();
    for (const [x, y] of this.fixtureTiles(o)) for (const [dx, dy] of [[0, 0], ...PIPE_SIDES]) {
      const tx = x + dx, ty = y + dy, k = key(tx, ty);
      if (seen.has(k)) continue;
      seen.add(k);
      if (w.pieceAt(tx, ty)?.kind === 'pipe' && this.network(tx, ty)?.well) return true;
    }
    return false;
  }

  // ---------- using it ----------
  // The aim hint of a sink, a basin or a tub of one's own, in the world: whether it has running water
  tag(o, text, sc = this.game.scene) {
    if (!this.on || !text || o?.fixed || sc !== this.game.world || !this.isFixture(o) || this.theirs(o)) return text;
    return `${text} · ${t(this.onTap(o, sc) ? 'pipes.on_tap' : 'pipes.dry')}`;
  }
  // On a plot bought by somebody else (not you nor your couple: build.js lotOf, lots.js): its hint is left as before
  theirs(o) { return !!(o?.tile && this.game.build?.lotOf?.(o.tile)); }
  // E on one on tap: a canteen or a jug in hand that is not full, filled; the watering can, filled. The sink: thirsty, a drink
  // (as at a well: needs.drinkAt, one press keeps drinking), else a wash of the hands (body.washFace, as the basin's); X, with
  // nothing to take down outside build mode, the wash. The basin and the tub otherwise as before (null), their water running
  // when they are used (game.placedAction, ui/menus.js onBasin)
  fixtureAction(o, pick, sc = this.game.scene) {
    if (o?.fixed || !this.onTap(o, sc)) return null;
    const g = this.game, held = g.inv?.held, hd = held && ITEMS[held.id], tag = s => `${s} · ${t('pipes.on_tap')}`;
    const run = (f, s = 2.5) => () => { this.flow(o, s); f(); };
    if (hd?.canteen && (held.sips || 0) < hd.canteen) return { text: tag(t('needs.canteen.fill', { item: itemNoun(held.id), n: held.sips || 0, max: hd.canteen })), run: run(() => g.gather.fillCanteen()), alt: pick };
    if (held?.id === 'regadera' && g.farm) return { text: tag(t('farm.can.fill', { n: g.farm.can, max: CAN_MAX })), run: run(() => g.farm.refill()), alt: pick };
    if (o.placed !== 'fregadero') return null;
    const at = this.tapAt(o), face = { text: tag(t('body.wash_face')), run: () => { if (g.carry?.refuse?.()) return; this.flow(o, 3); g.body?.washFace?.(); } };
    // (dirty clothes: washed here too, laundry.js; asked which when both are offered)
    const lw = g.laundry ? g.laundry.orClothes(face, { o }) : face, wash = lw === face ? face : { ...lw, text: tag(lw.text) };
    if (at && this.thirsty()) {
      return { text: tag(t('pipes.drink')), run: () => { g.needs.drinkAt(at.x, at.y); if (g.needs.drinking) this.flow(o, 1, () => !!g.needs.drinking); }, alt: pick || wash };
    }
    return { ...wash, alt: pick };
  }
  thirsty() { const n = this.game.needs; return !!n && n.thirst < THIRST_MAX; }
  // Where the water comes out of its tap and where it falls to, in the world (x, y on the ground; top, low: heights)
  tapAt(o) {
    const T = TAPS[o?.placed], w = this.game.world;
    if (!T || !w) return null;
    const a = o.yaw ?? yawOf(o.rot), [ux, uy] = sideOf(a), [vx, vy] = dirOf(a), L = w.levelAt?.(o.tile[0] + 0.5, o.tile[1] + 0.5, true) || 0;
    return { x: o.x + ux * T[0] + vx * T[2], y: o.y + uy * T[0] + vy * T[2], top: L + T[1], low: L + T[3] };
  }
  // Its tap runs for s seconds (or on while keep() holds, KEEP_MAX at most). Only one on tap: false otherwise
  flow(o, s = 2.5, keep = null) {
    if (!this.onTap(o)) return false;
    const at = this.tapAt(o), now = this.game.time || 0;
    if (!at) return false;
    const r = this.runs.find(q => q.k === o.key);
    if (r) { r.until = Math.max(r.until, now + s); if (keep) { r.keep = keep; r.end = now + KEEP_MAX; } }
    else this.runs.push({ k: o.key, ...at, until: now + s, keep, end: now + KEEP_MAX, acc: 0 });
    Audio.noiseHit?.(1100, Math.min(1.2, s), 0.08, 'highpass');
    return true;
  }
  drop(parts, r, k = 1) {
    if (parts.length > 200) return;
    const h = Math.max(0.04, r.top - r.low), life = (-0.4 + Math.sqrt(0.16 + 19.6 * h)) / 9.8;
    parts.push({ x: r.x + (Math.random() - 0.5) * 0.012, y: r.y + (Math.random() - 0.5) * 0.012, z: r.top, floor: r.low, vx: 0, vy: 0, vz: -0.4, t: 0, life: life + 0.015, col: WATER[Math.floor(Math.random() * WATER.length)], s: 0.42 * k });
  }
  // The running taps' drops, and now and then a drip from one on tap near the player (looked for every NEAR_S s)
  update(dt) {
    if (!this.on) return;
    const g = this.game, p = g.player, parts = g.gather?.parts, now = g.time || 0;
    if (!p || !parts || !g.world || g.scene !== g.world) { this.runs.length = 0; return; }
    for (let i = this.runs.length - 1; i >= 0; i--) {
      const r = this.runs[i];
      if (r.keep && now < r.end) { let on = false; try { on = r.keep(); } catch { on = false; } if (on) r.until = Math.max(r.until, now + 0.15); else r.keep = null; }
      if (now >= r.until) { this.runs.splice(i, 1); continue; }
      r.acc += dt * RATE;
      for (; r.acc >= 1; r.acc--) this.drop(parts, r);
    }
    if (now - this.nearAt > NEAR_S || now < this.nearAt) {
      this.nearAt = now;
      this.near = (g.world.placedNear?.(p.x, p.y, NEAR_R) || []).filter(o => !o.fixed && this.isFixture(o) && this.onTap(o, g.world));
    }
    if (this.near.length && (this.drip -= dt) <= 0) {
      this.drip = 2.5 + Math.random() * 4;
      const at = this.tapAt(this.near[Math.floor(Math.random() * this.near.length)]);
      if (at) this.drop(parts, at, 0.8);
    }
  }
}
