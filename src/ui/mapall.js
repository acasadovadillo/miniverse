// The whole map (/map show, commands.js: ops only): the maps show every place of the planet as if it were explored, for the player who
// wrote it and nobody else, until /map hide (it is kept in their own save). Nothing is explored, found nor earned by it:
//   game.explored, places.found   stay what they were. What draws a map reads game.mapSeen: the real Set, or ALL (below) while it is on
//   game.mapAll                   is it on (set it to turn it on or off; it goes off by itself with no op: sync)
// The rest of what is told of land nobody has been to comes from the ground worker, a little at a time and the nearest first:
//   FarTiles      pictures of big squares of land, for under the chunks' own while those come, and instead of them at the widest zoom
//   WholeMap      the places of the land in sight (their icons and names: the source 'unfound' of blips.js) and the hamlets' roofs
// The roads are ui/roadlines.js's. All of it is let go when it is hidden.
import { CHUNK } from '../world/gen.js';
import { HALF, NORTH, SOUTH, nearX, wrapIndex, wrapX } from '../world/planet.js';
import { BOUNDS, onVillageChange } from '../world/village.js';
import { getLang } from '../i18n.js';
import { blips } from './blips.js';

const CX = HALF / CHUNK, CY0 = Math.floor(NORTH / CHUNK), CY1 = Math.ceil(SOUTH / CHUNK);
// In the place of game.explored for what draws: every chunk of the planet is in it (none beyond the poles). Its size is no Set's, so
// what is made "while as much is explored" is made again when it comes and when it goes; gone through, it is empty (whoever goes
// through the explored chunks looks at `all` first); and there is no way to write in it
export const ALL = Object.freeze({
  all: true, size: 2 * CX * (CY1 - CY0), box: Object.freeze({ x0: -HALF, y0: NORTH, x1: HALF, y1: SOUTH }),
  has(k) { const i = k.indexOf(','), x = +k.slice(0, i), y = +k.slice(i + 1); return y >= CY0 && y < CY1 && x >= -CX && x < CX; },
  values: () => [].values(), keys: () => [].values(), forEach() {}, [Symbol.iterator]: () => [].values(),
});

// ---------- the pictures of big squares ----------
const FAR_N = 128, STRIDES = [16, 2, 1];           // (px of a picture, and tiles per px of the sizes there are: the wide ones come first)
const CLOSE = [0.6, 1.5];                          // (the closest ones, only from and to these px per tile: nearer, the chunks' own are over them)
const KEEP = 160, FLYING = 2, FAIL_MS = 4000;      // (pictures kept, or half as many again as are in sight; asked for at once)
export class FarTiles {
  constructor(terrain) {
    this.terrain = terrain;
    this.kept = new Map(); this.flying = new Map(); this.failed = new Map(); this.wanted = [];
    this.gen = null; this.v = 0;                   // (v: goes up with each one that comes)
    // (the village has another building: the ones with it, again)
    onVillageChange(() => { for (const q of this.kept.values()) if (q.x < BOUNDS.x1 && q.x + q.S > BOUNDS.x0 && q.y < BOUNDS.y1 && q.y + q.S > BOUNDS.y0) q.season = -1; });
  }
  clear() { for (const q of this.kept.values()) q.bmp.close?.(); this.kept.clear(); this.flying.clear(); this.failed.clear(); this.wanted.length = 0; this.v++; }
  // Those of a view w × h px with (cx, cy) in the middle and a px per tile, drawn (k: device px per px); what is missing is asked for
  draw(g, gen, cx, cy, a, w, h, k = 1) {
    if (this.gen !== gen) { this.clear(); this.gen = gen; }
    this.wanted.length = 0;
    const at = v => Math.round(v * k) / k, list = [], fine = a > CLOSE[0] && a < CLOSE[1] ? 2 : 1;
    let holes = false, n = 0;
    for (let s = fine; s >= 0; s--) {
      if (s < fine && !holes) break;   // (the wide ones, only under what is not there yet)
      const S = FAR_N * STRIDES[s], y0 = Math.max(Math.floor(NORTH / S), Math.floor((cy - h / 2 / a) / S)), y1 = Math.min(Math.ceil(SOUTH / S) - 1, Math.floor((cy + h / 2 / a) / S));
      for (let y = y0; y <= y1; y++) for (let x = Math.floor((cx - w / 2 / a) / S); x <= Math.floor((cx + w / 2 / a) / S); x++) {
        const rx = wrapIndex(x, S), key = `${s}:${rx},${y}`, q = this.kept.get(key);
        n++;
        if (q) { this.kept.delete(key); this.kept.set(key, q); list.push([q.bmp, x, y, S]); }
        if (!q) holes = true;
        if ((s === fine || !s) && (!q || q.season !== gen.season) && !this.flying.has(key)) this.wanted.push({ key, s, rx, ry: y, d: Math.hypot((x + 0.5) * S - cx, (y + 0.5) * S - cy) + (q ? 1e5 : s ? 1e4 : 0) });
      }
    }
    this.most = Math.max(KEEP, n * 1.5);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'medium';
    for (let i = list.length - 1; i >= 0; i--) {     // (the wide ones first: they are the last of the list)
      const [bmp, x, y, S] = list[i], X = at(w / 2 + (x * S - cx) * a), Y = at(h / 2 + (y * S - cy) * a);
      g.drawImage(bmp, X, Y, at(w / 2 + ((x + 1) * S - cx) * a) - X, at(h / 2 + ((y + 1) * S - cy) * a) - Y);
    }
    if (this.wanted.length) { this.wanted.sort((p, q) => q.d - p.d); this.pump(); }
  }
  pump() {
    const T = this.terrain(), gen = this.gen, now = performance.now();
    if (!T?.workers?.length || T.gen !== gen) return;
    while (this.flying.size < FLYING && this.wanted.length) {
      const w = this.wanted.pop(), S = FAR_N * STRIDES[w.s], season = gen.season, x = w.rx * S, y = w.ry * S;
      if (this.flying.has(w.key) || now - (this.failed.get(w.key) ?? -1e9) < FAIL_MS) continue;
      // (before the chunks' pictures, behind the ground itself; next ones to one thread and the other)
      const id = T.askMap('far', gen, w.rx * 4, w.ry * 4, -1000, { x, y, stride: STRIDES[w.s], n: FAR_N, season }, m => {
        if (this.gen !== gen || this.flying.get(w.key) !== id) { m?.bmp?.close?.(); return; }   // (of before it was cleared)
        this.flying.delete(w.key);
        if (!m) this.failed.set(w.key, performance.now());
        else {
          let bmp = m.bmp;
          if (!bmp) { bmp = document.createElement('canvas'); bmp.width = bmp.height = FAR_N; bmp.getContext('2d').putImageData(new ImageData(m.pixels, FAR_N, FAR_N), 0, 0); }
          this.kept.get(w.key)?.bmp.close?.();
          this.kept.delete(w.key); this.kept.set(w.key, { bmp, season, x, y, S });
          while (this.kept.size > this.most) { const [f, q] = this.kept.entries().next().value; q.bmp.close?.(); this.kept.delete(f); }
          this.v++;
        }
        this.pump();
      });
      if (!id) return;
      this.flying.set(w.key, id);
    }
  }
}

// ---------- the switch, and the places ----------
const BLOCK = 1024, BLOCKS = 60, ASKING = 2;       // (the places come by squares of these tiles; how many are kept; asked for at once)
const ROOFS_W = 1600, ROOFS_S = 0.25, HAMLETS = 40;   // (a view this wide at most has its hamlets' roofs, one worked out each so many s; kept)
export class WholeMap {
  constructor(game) {
    this.game = game;
    this.on = false; this.wanted = false;          // (is it on; and was it asked for: while it is not known whether one is op, only this)
    this.blocks = new Map(); this.flying = new Map(); this.failed = new Map();
    this.view = null; this.gen = null;
    this.v = 0; this.sign = ''; this.list = []; this.keys = new Set();
    this.roofs = new Map(); this.chunks = new Map(); this.roofAt = 0;   // (hamlet → the chunks it is in; chunk → its pieces)
    this.was = null;
  }
  set(v) { this.wanted = !!v; this.sync(); }
  // Four times a second (game.js): no longer op, it goes, for good if the server says so
  sync() {
    const L = this.game.live;
    if (this.wanted && L?.ops && !L.amOp) { this.wanted = false; this.game.onSave?.(); }
    const on = this.wanted && !!L?.amOp;
    if (on !== this.on) { this.on = on; this.changed(); }
  }
  // Shown or hidden: everything the maps had made of the other way is made again, and hidden, nothing of the land not explored is kept
  changed() {
    const g = this.game, M = g.map;
    if (!this.on) this.forget();
    M.allChanged?.(this.on);
    g.minimap?.kick?.();
    if (g.papermap) g.papermap.key = '';
    blips.at = -Infinity;
  }
  forget() { this.blocks.clear(); this.flying.clear(); this.failed.clear(); this.list = []; this.keys.clear(); this.sign = ''; this.roofs.clear(); this.chunks.clear(); this.view = null; this.v++; }
  has(key) { return this.on && this.keys.has(key); }
  // The pieces of a hamlet not found yet in a chunk (ui/mapoverlay.js), or undefined
  builtIn(k) { return this.on ? this.chunks.get(k) : undefined; }

  // A map looks at w × h tiles round (x, y). mini: the minimap, which waits for any other that is open
  look(x, y, w, h, mini = false) {
    const g = this.game, gen = g.world?.gen;
    if (!this.on || !gen || !Number.isFinite(x) || !Number.isFinite(y) || (mini && (g.mode === 'map' || g.papermap?.isOpen))) return;
    if (this.gen !== gen) { this.forget(); this.gen = gen; }
    const V = (this.view ||= {});
    V.x = x; V.y = y; V.w = w; V.h = h;
    this.pump();
    this.roofsNear();
  }
  // Each square of the view: fn(its key, its column, not wrapped, its row)
  squares(fn) {
    const { x, y, w, h } = this.view, y0 = Math.max(Math.floor(NORTH / BLOCK), Math.floor((y - h / 2) / BLOCK)), y1 = Math.min(Math.ceil(SOUTH / BLOCK) - 1, Math.floor((y + h / 2) / BLOCK));
    for (let j = y0; j <= y1; j++) for (let i = Math.floor((x - w / 2) / BLOCK); i <= Math.floor((x + w / 2) / BLOCK); i++) fn(`${wrapIndex(i, BLOCK)},${j}`, i, j);
  }
  pump() {
    const T = this.game.view3d?.terrain, gen = this.gen, now = performance.now();
    if (!T?.workers?.length || T.gen !== gen) return;
    while (this.flying.size < ASKING) {
      let best = null, bd = Infinity;
      this.squares((k, i, j) => {
        if (this.blocks.has(k) || this.flying.has(k) || now - (this.failed.get(k) ?? -1e9) < FAIL_MS) return;
        const d = Math.hypot((i + 0.5) * BLOCK - this.view.x, (j + 0.5) * BLOCK - this.view.y);
        if (d < bd) { bd = d; best = [k, wrapIndex(i, BLOCK), j]; }
      });
      if (!best) return;
      const [k, i, j] = best;
      const id = T.askMap('sites', gen, i * 4, j * 4, -500, { x: i * BLOCK, y: j * BLOCK, size: BLOCK }, m => {
        if (this.gen !== gen || this.flying.get(k) !== id) return;
        this.flying.delete(k);
        if (!m) { this.failed.set(k, performance.now()); return; }
        this.blocks.set(k, { sites: m.list, marks: null, of: '' });
        while (this.blocks.size > BLOCKS) this.blocks.delete(this.blocks.keys().next().value);
        this.v++;
      });
      if (!id) return;
      this.flying.set(k, id);
    }
  }
  // The places in sight that have not been found, as the markers of explore.js (the list is made again only when it is another)
  places() {
    const P = this.game.places;
    if (!this.on || !this.view || !P?.places1) return (this.list.length ? (this.list = []) : this.list);
    const of = `${P.version}|${!!P.sites?.hitos}|${getLang()}`;
    let sign = `${this.v}|${of}|${P.found.size}|`;
    this.squares(k => { sign += k + ';'; });
    if (sign === this.sign) return this.list;
    this.sign = sign;
    const out = [], seen = this.keys;
    seen.clear();
    const put = m => { if (!m || seen.has(m.key) || P.found.has(m.key)) return; seen.add(m.key); m.to ||= { x: m.x, y: m.y, kind: 'place', id: `poi:${m.key}` }; out.push(m); };
    this.squares(k => {
      const b = this.blocks.get(k);
      if (!b) return;
      this.blocks.delete(k); this.blocks.set(k, b);   // (the last looked at, the last to go)
      if (b.of !== of) { b.of = of; b.marks = b.sites.map(s => P.siteMark(s)).filter(Boolean); }
      b.marks.forEach(put);
    });
    for (const m of P.keptMarks()) put(m);
    return (this.list = out);
  }
  // The roofs of the hamlets in sight, near enough for them to be seen: what one is laid out like is worked out here, one at a time
  roofsNear() {
    const g = this.game, P = g.places, V = this.view, now = performance.now() / 1000;
    if (V.w > ROOFS_W || now - this.roofAt < ROOFS_S || !P?.places1) return;
    this.roofAt = now;
    for (const m of this.list) {
      if (m.kind !== 'aldea' || this.roofs.has(m.key) || !m.site || Math.abs(nearX(m.x, V.x) - V.x) > V.w / 2 + 40 || Math.abs(m.y - V.y) > V.h / 2 + 40) continue;
      const C = P.chunksOfSite(m.site);
      this.roofs.set(m.key, Object.keys(C));
      for (const k in C) this.chunks.set(k, C[k]);
      if (this.roofs.size > HAMLETS) { const [key, ks] = this.roofs.entries().next().value; this.roofs.delete(key); for (const k of ks) this.chunks.delete(k); }
      g.map.built.v++;
      return;
    }
  }
}
// (the middle of what the player sees, for the minimap and the phone)
export const lookHere = (game, half) => { const p = game.player; if (p) game.wholeMap.look(wrapX(p.x), p.y, half * 2, half * 2, true); };
