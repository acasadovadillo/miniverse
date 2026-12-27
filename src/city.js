// The city's houses, lamps and trees (its plan, its ground and its streets: world/city.js). They come from two files worked out by
// tools/city (assets/city/castello.bin and street.bin), asked for on coming near and opened a little each frame, so that nothing stops.
// To the world they are one more layer of content (world/scenes.js layers): walls one cannot go through, lamps that light, trees that
// may be felled as any. The houses are fixed: nobody builds on the city's land. What is seen of them: three/city3d.js.
//
// What is kept, in tenths of a metre from CITY: the corners of every part of every house (C), its rings and its walls in the open air.
import { CITY, inCity, cityOwn, landAt, streetAt, BUILT } from './world/city.js';
import { CHUNK } from './world/gen.js';
import { dxOf } from './world/planet.js';
import { ihash } from './util.js';
import { OWN, FADRI } from './three/monuments3d.js';
import { heightOf, shopsOf, meet } from './citylook.js';
import { grandOf } from './citygrand.js';
import { roomWalls, at, yawOf } from './cityrooms.js';
import { obb, bounds } from './world/fit.js';
import { bellColliders, BELL } from './world/tower.js';
import { BULL, bullLvl, bullColliders, inBull } from './world/bullring.js';
import { reportFault } from './faults.js';

export const SIDE = 64, CELLS = 54, EDGE = 1728;       // the houses go by squares of SIDE m, CELLS × CELLS of them from -EDGE
const ASK = 900, STEP_MS = 3, THICK = 0.3, PIECE = 14; // m off the city its files are asked for; ms a frame to open them; half a wall's thickness; m of wall a collider at most
const TREES = ['oak', 'pine', 'palm'];

export class City {
  // Shops: the shops one walks into (cityshops.js CityShops; given by game.js, since it takes in what they sell)
  constructor(game, Shops) {
    this.game = game;
    this.ready = false; this.asked = 0; this.v = 0;
    this.walls = new Map(); this.trees = new Map(); this.lamps = new Map(); this.parts = new Map();   // by chunk
    this.shops = new Map(); this.shopN = 0; this.doors = new Map();   // (the shops, by their number and by the chunk of their door)
    this.cells = new Array(CELLS * CELLS).fill(null); this.monuments = new Map();   // (the houses that are monuments, by their number)
    this.rooms = new Shops(this);
    this.layer = {
      add: (cx, cy, d, out) => this.add(cx, cy, d, out),
      blocks: (tx, ty) => cityOwn(tx, ty),
      inner: (tx, ty) => this.ready && !!this.rooms.roofAt(tx, ty, 0),
      baseAt: (layer, tx, ty) => (layer === 'roof' && this.ready ? this.rooms.roofAt(tx, ty, 0) : null),   // (under a roof, in a shop: no rain, no sun)
      lvlAt: (x, y, tx, ty) => this.rooms.floorAt(x, y) ?? this.monumentLvl(x, y) ?? this.lampLvl(tx ?? Math.floor(x), ty ?? Math.floor(y)),
      far: (cx, cy) => this.farTrees(cx, cy), farV: () => this.v,
    };
  }
  get world() { return this.game.world; }
  join(w) { if (!w.layers.includes(this.layer)) { w.layers.push(this.layer); this.rooms.flats.join(w); } w.ceilings = () => this.rooms.ceilings(); }
  entities(sc) { return this.rooms.entities(sc); }
  aimables(p, sc, box) { return this.rooms.aimables(p, sc, box); }
  near(p, m) { return !!p && Math.abs(dxOf(p.x, CITY.x)) < CITY.half + m && Math.abs(p.y - CITY.y) < CITY.half + m; }
  save(out) { this.rooms.flats.save(out); }
  reset(save) { this.rooms.flats.reset(save); }
  update(dt) {
    this.rooms.update(dt || 0);
    // (whoever lands inside a house, by a /tp or an old save, is put out on the nearest street, unless it is in a shop)
    const p = this.game.player;
    if (this.ready && p && this.game.scene === this.world && (!this.was || Math.hypot(dxOf(p.x, this.was[0]), p.y - this.was[1]) > 6) && !this.rooms.flats.up && !this.rooms.shopAt(p.x, p.y) && this.inHouse(p.x, p.y)) { const q = this.outside(p.x, p.y); if (q) { p.x = q[0]; p.y = q[1]; } }
    if (this.ready && p) (this.was ||= [0, 0])[0] = p.x, this.was[1] = p.y;
    if (this.ready || !this.near(this.game.player, ASK)) return;
    if (!this.asked) { this.asked = 1; this.fetch().catch(e => { this.asked = 0; this.retry = performance.now() + 15000; reportFault(e, 'City.fetch'); }); }
    if (this.job) { const t = performance.now(), fast = this.near(this.game.player, 60) ? 4 : 1; while (performance.now() - t < STEP_MS * fast) if (this.job.next().done) { this.job = null; this.ready = true; this.v++; this.world?.merged?.clear(); if (this.world) this.world.touches++; break; } }
  }
  async fetch() {
    if (this.retry > performance.now()) { this.asked = 0; return; }
    const get = async n => { const r = await fetch(new URL(`../assets/city/${n}`, import.meta.url)); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.arrayBuffer(); };
    const [a, b] = await Promise.all([get('castello.bin'), get('street.bin')]);
    this.job = this.open(a, b);
  }
  // The files, cell by cell. A cell: { houses: [{ y (its floor, m over the sea), year, use, seed, parts: [{ up (floors), rings: [Float32Array x, y… (m from CITY)], walls: [[from floor, kind, ax, ay, bx, by]…] }] }], box }
  *open(a, b) {
    const H = new DataView(a), at0 = 8 + (CELLS * CELLS + 1) * 4, B = new Uint8Array(a, at0);
    let k = 0;
    const vi = () => { let v = 0, s = 0, c; do { c = B[k++]; v |= (c & 127) << s; s += 7; } while (c & 128); return v & 1 ? -((v + 1) >> 1) : v >> 1; };
    for (let i = 0; i < CELLS * CELLS; i++) {
      k = H.getUint32(8 + i * 4, true);
      if (k === H.getUint32(12 + i * 4, true)) continue;
      const cell = { houses: [], x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, ox = ((i % CELLS) * SIDE - EDGE) * 10, oy = (Math.floor(i / CELLS) * SIDE - EDGE) * 10;
      for (let n = vi(); n > 0; n--) {
        const h = { y: vi() / 10, year: 1700 + vi() * 5, use: vi(), seed: (i * 131 + n * 17) | 0, id: `${i}/${n}`, parts: [], own: OWN[`${i}/${n}`] || null };
        if (h.own) this.monuments.set(`${i}/${n}`, h);
        let px = ox, py = oy;
        for (let m = vi(); m > 0; m--) {
          const p = { up: vi(), rings: [], walls: [] };
          for (let r = vi(); r > 0; r--) {
            const c = vi(), R = new Float32Array(c * 2);
            for (let q = 0; q < c; q++) { px += vi(); py += vi(); const x = R[q * 2] = px / 10, y = R[q * 2 + 1] = py / 10; if (x < cell.x0) cell.x0 = x; if (x > cell.x1) cell.x1 = x; if (y < cell.y0) cell.y0 = y; if (y > cell.y1) cell.y1 = y; }
            p.rings.push(R);
          }
          for (let w = vi(); w > 0; w--) { const t = vi(), ax = px += vi(), ay = py += vi(), bx = px += vi(), by = py += vi(), W = [t >> 2, t & 3, ax / 10, ay / 10, bx / 10, by / 10]; p.walls.push(W); }
          h.parts.push(p);
        }
        this.shopN = shopsOf(h, (x, y) => this.world.gen.groundAt(CITY.x + x, CITY.y + y), this.shopN, grandOf);
        for (const o of h.shops) { this.shops.set(o.n, o); this.rooms.put(o); }
        h.parts.forEach((p, pi) => !(h.id === BULL.id && BULL.parts.includes(pi)) && p.walls.forEach((W, wi) => { if (W[0] === 0) this.fence(W, h, p, h.shops.filter(o => o.part === pi && o.wall === wi).sort((a, b) => a.b0 - b.b0)); }));
        cell.houses.push(h);
      }
      this.cells[i] = cell;
      yield;
    }
    for (const o of this.shops.values()) if (o.grand) this.openGrand(o);
    for (const c of bullColliders()) this.putWall(c);
    for (const c of bellColliders(CITY.x + FADRI.x, CITY.y + FADRI.y, { door: FADRI.door, key: 'fadri', foot: FADRI.y0 })) this.putWall(c);
    const S = new DataView(b), nl = S.getUint32(8, true), nt = S.getUint32(12, true), put = (M, x, y, v) => { const q = this.key(Math.floor(x / CHUNK), Math.floor(y / CHUNK)), L = M.get(q); if (L) L.push(v); else M.set(q, [v]); };
    const tower = (x, y) => Math.hypot(x - CITY.x - FADRI.x, y - CITY.y - FADRI.y) < FADRI.r + 2.5;
    for (let i = 0; i < nl; i++) { const o = 16 + i * 6, x = CITY.x + S.getInt16(o, true) / 10, y = CITY.y + S.getInt16(o + 2, true) / 10; if (!tower(x, y)) put(this.lamps, x, y, [x, y, S.getUint8(o + 4) / 256 * Math.PI * 2, S.getUint8(o + 5)]); if (i % 400 === 0) yield; }
    for (let i = 0; i < nt; i++) {
      const o = 16 + (nl + i) * 6, x = Math.floor(CITY.x + S.getInt16(o, true) / 10) + 0.5, y = Math.floor(CITY.y + S.getInt16(o + 2, true) / 10) + 0.5, t = S.getUint8(o + 4);
      // (in most streets, the orange trees of the Plana; in the others and in the parks, planes and hackberries)
      if (tower(x, y)) continue;
      const s = t === 0 && streetAt(x, y, 14), kind = s && s.s.half < 3.5 && ihash(s.s.name.length, s.s.id >> 3, 5) < 0.6 ? 'fruit' : TREES[t] || 'oak';
      put(this.trees, x, y, { kind, x, y, key: `${x.toFixed(2)},${y.toFixed(2)}`, col: { x, y, r: 0.3 } });
      if (i % 300 === 0) yield;
    }
  }
  key(cx, cy) { return cy * 65536 + cx; }
  // A collider, in the chunk of its middle
  putWall(c) { const k = this.key(Math.floor((c.obb?.x ?? c.x) / CHUNK), Math.floor((c.obb?.y ?? c.y) / CHUNK)), L = this.walls.get(k); if (L) L.push(c); else this.walls.set(k, [c]); }
  // A wall one cannot go through, the front of each of its shops on its own (o.lid: taken away while one may walk in, cityshops.js)
  fence([, , ax, ay, bx, by], h, p, shops) {
    const l = Math.hypot(bx - ax, by - ay);
    if (l < 0.05) return;
    let at = l;   // (the shops go from its far end, b, back to a: their left as they are seen)
    for (const o of shops) { const e = l - o.b0 * o.bay, w = o.lw ?? o.w; if (at - e > 0.05) this.wall(ax, ay, bx, by, l, e, at, h, p.up); o.lid = this.wall(ax, ay, bx, by, l, e - w, e, h, p.up, o); at = e - w; this.doorAt(o); }
    if (at > 0.05) this.wall(ax, ay, bx, by, l, 0, at, h, p.up);
  }
  // A great building's hall: what one runs into in it goes where it is, chunk by chunk (it is larger than one). The co-cathedral's front, too,
  // which is not that of its walls: those that cross its nave are taken away
  openGrand(o) {
    if (o.own.axis) {
      const inside = c => { if (!c.obb || !c.city) return false; const x = c.obb.x - CITY.x - o.x, y = c.obb.y - CITY.y - o.y, s = x * o.ux + y * o.uy, q = x * o.vx + y * o.vy; return s > -0.5 && s < o.w + 0.5 && q > -4 && q < 56.5 && (q < 47 || (s > 4.6 && s < 17.8)); };
      const X = [0, o.w], Q = [-4, o.d], P = X.flatMap(s => Q.map(q => at(o, s, q))), K = i => [Math.min(...P.map(p => p[i])), Math.max(...P.map(p => p[i]))].map(v => Math.floor(v / CHUNK)), [cx0, cx1] = K(0), [cy0, cy1] = K(1);
      for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const k = this.key(cx, cy), L = this.walls.get(k); if (L) this.walls.set(k, L.filter(c => !inside(c))); }
      const yaw = yawOf(o), [a, b] = o.hole, wall = (s0, s1) => { const [x, y] = at(o, (s0 + s1) / 2, 0.8), c = obb(x, y, (s1 - s0) / 2, 0.8, yaw), W = { ...bounds(c), obb: c, wall: true, city: true, tall: o.h.y + 16 }; this.putWall(W); return W; };
      wall(-1.2, a); wall(b, o.w + 1.2); o.lid = [wall(a, b)]; this.doorAt(o);
    }
    for (const c of roomWalls(o)) this.putWall(c);
  }
  // The shops by the chunk of their door
  doorAt(o) { const q = o.hole ? (o.hole[0] + o.hole[1]) / 2 : (o.at + (o.gate ? 0.5 : 0.8)) * o.bay, k = this.key(Math.floor((CITY.x + o.x + o.ux * q) / CHUNK), Math.floor((CITY.y + o.y + o.uy * q) / CHUNK)), L = this.doors.get(k); if (L) L.push(o); else this.doors.set(k, [o]); }
  // A stretch of it, from s0 to s1 m from a: turned boxes just inside its line, by the chunk each is in (thin where a shop is behind)
  wall(ax, ay, bx, by, l, s0, s1, h, up, lid) {
    const L1 = s1 - s0, n = Math.ceil(L1 / PIECE), ux = (bx - ax) / l, uy = (by - ay) / l, vx = -uy, vy = ux, hx = L1 / n / 2 + (lid ? 0 : 0.04), made = [];
    for (let i = 0; i < n; i++) {
      const t = s0 + L1 * (i + 0.5) / n, band = { x: ax + ux * (t - hx), y: ay + uy * (t - hx), ux, uy, vx, vy, w: hx * 2, d: THICK * 2 };
      const hy = !lid && h.shops.some(o => meet(o, band)) ? 0.1 : THICK, x = CITY.x + ax + ux * t + vx * hy, y = CITY.y + ay + uy * t + vy * hy, ex = Math.abs(ux) * hx + Math.abs(vx) * hy, ey = Math.abs(uy) * hx + Math.abs(vy) * hy;
      const c = { x0: x - ex, y0: y - ey, x1: x + ex, y1: y + ey, obb: { x, y, hx, hy, ux, uy, vx, vy }, wall: true, city: true, tall: h.y + heightOf(up) }, k = this.key(Math.floor(x / CHUNK), Math.floor(y / CHUNK)), L = this.walls.get(k);
      if (L) L.push(c); else this.walls.set(k, [c]);
      made.push(c);
    }
    return made;
  }
  add(cx, cy, d, out) {
    if (!this.ready || !inCity(cx * CHUNK + 8, cy * CHUNK + 8, 100)) return;
    const k = this.key(cx, cy), W = this.walls.get(k), T = this.trees.get(k), L = this.lamps.get(k);
    if (W) for (const c of W) out.colliders.push(c);
    for (const o of this.doors.get(k) || []) for (const c of o.grand ? [] : roomWalls(o)) out.colliders.push(c);
    this.rooms.flats.add(cx, cy, out);
    if (T) for (const o of T) if (d?.removed?.[o.key] === undefined) { out.objects.push(o); out.colliders.push(o.col); }
    if (L) {
      const placed = {}, pos = {};
      for (const [x, y, yaw] of L) { const t = `${Math.floor(x)},${Math.floor(y)}`; if (!placed[t]) { placed[t] = 'street_lamp'; pos[`placed:${t}`] = [x, y, yaw]; } }
      this.world.addBuilt({ placed, pos }, out, true);
    }
  }
  // The height a lamp stands at: the ground's there (what is placed is drawn at its tile's level)
  lampLvl(tx, ty) {
    if (!this.ready || !inCity(tx, ty)) return null;
    const L = this.lamps.get(this.key(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)));
    if (L) for (const l of L) if (Math.floor(l[0]) === tx && Math.floor(l[1]) === ty) return (l[4] ??= this.world.gen.groundAt(l[0], l[1]));
    return null;
  }
  // The floor of what is walked into without being a shop: the Fadrí's
  monumentLvl(x, y) {
    if (!this.ready) return null;
    const u = dxOf(x, CITY.x), v = y - CITY.y;
    return Math.hypot(u - FADRI.x, v - FADRI.y) < BELL.out ? FADRI.y0 : bullLvl(x, y);
  }
  farTrees(cx, cy) { return this.ready ? this.trees.get(this.key(cx, cy)) : null; }
  // Is (x, y) inside a house, by its plan?
  inHouse(x, y) {
    if (!this.ready || !inCity(x, y) || inBull(x, y)) return false;
    const u = dxOf(x, CITY.x), v = y - CITY.y, ci = Math.floor((u + EDGE) / SIDE), cj = Math.floor((v + EDGE) / SIDE);
    for (let j = Math.max(0, cj - 2); j <= Math.min(CELLS - 1, cj + 2); j++) for (let i = Math.max(0, ci - 2); i <= Math.min(CELLS - 1, ci + 2); i++) {
      const c = this.cells[j * CELLS + i];
      if (!c || u < c.x0 || u > c.x1 || v < c.y0 || v > c.y1) continue;
      for (const h of c.houses) for (const p of h.parts) { let odd = false; for (const r of p.rings) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if ((r[a + 1] > v) !== (r[b + 1] > v) && u < (r[b] - r[a]) * (v - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) odd = !odd; if (odd) return true; }
    }
    return false;
  }
  // The nearest place out of the houses, with room for a person
  outside(x, y) {
    for (let r = 1; r < 90; r += 1.5) for (let k = 0, n = Math.ceil(r * 2) + 6; k < n; k++) { const a = k / n * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (landAt(px, py) !== BUILT && !this.inHouse(px, py) && !this.inHouse(px + 0.6, py) && !this.inHouse(px - 0.6, py) && !this.inHouse(px, py + 0.6) && !this.inHouse(px, py - 0.6) && streetAt(px, py, 9)) return [px, py]; }
    return null;
  }
}
