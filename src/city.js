// The houses, the lamps and the trees of the towns (their ground, their land and their streets: world/city.js). They come by blocks of 2,048
// m, a file each (assets/towns/houses, made by tools/towns), asked for on coming near and opened a little each frame, so that nothing
// stops; and they go again when one is far. To the world they are one more layer of content (world/scenes.js layers): walls one cannot go
// through, lamps that light, trees that may be felled as any. The houses are fixed. What is seen of them: three/city3d.js.
//
// What is kept, in metres from CITY: the corners of every part of every house, its rings and its walls in the open air.
import { CITY, BLOCK, inCity, cityOwn, landAt, streetAt, BUILT, needLand, fetchLand, onLand, forget, blockHouses, townUrl } from './world/city.js';
import { postsIn } from './world/streetnet.js';
import { CHUNK } from './world/gen.js';
import { dxOf } from './world/planet.js';
import { ihash } from './util.js';
import { OWN, FADRI } from './three/monuments3d.js';
import { heightOf, shopsOf, meet, PORTAL } from './citylook.js';
import { homeOf } from './homes.js';
import { TOWNS } from './world/towns.js';
import { isAway } from './world/away.js';
import { grandOf } from './citygrand.js';
import { roomWalls, at, yawOf } from './cityrooms.js';
import { obb, bounds } from './world/fit.js';
import { bellColliders, BELL } from './world/tower.js';
import { BULL, bullLvl, bullColliders, inBull } from './world/bullring.js';
import { BRIDGE, STATE, bridgeLvl, bridgeWalls, byBridge, deckY, onBridge } from './world/gorge.js';
import { reportFault } from './faults.js';

export const SIDE = 64, NC = BLOCK / SIDE;             // the houses go by squares of SIDE m, NC x NC of them a block
export const cellKey = (ci, cj) => (ci + 32768) * 65536 + cj + 32768;   // (a square of all, counted from CITY)
const ASK = 700, GO = 1300, LAND = 2600, STEP_MS = 3, THICK = 0.3, PIECE = 14;   // m off a block its file is asked for, and that it is let go; m round one the ground's data are kept ahead; ms a frame to open them; half a wall's thickness; m of wall a collider at most
const TREES = ['oak', 'pine', 'palm'];

export class City {
  // Shops: the shops one walks into (cityshops.js CityShops; given by game.js, since it takes in what they sell)
  constructor(game, Shops) {
    this.game = game;
    this.ready = true; this.v = 0; this.lookT = 0;
    this.blocks = new Map();   // the blocks by the player: 'i,j' -> { i, j, state ('asked', 'opening', 'open', 'none'), job, mine: [[map, key, thing]...], cells, shops, monuments }
    this.walls = new Map(); this.trees = new Map(); this.lamps = new Map(); this.parts = new Map();   // by chunk
    this.shops = new Map(); this.doors = new Map();   // (the shops, by their number and by the chunk of their door)
    this.cells = new Map(); this.monuments = new Map();   // (the squares by cellKey; the houses that are monuments, by their id)
    this.rooms = new Shops(this);
    onLand(box => { const w = this.world; if (w && forget(w.merged, box)) w.touches++; });   // (what grew there before its ground was known)
    this.layer = {
      add: (cx, cy, d, out) => this.add(cx, cy, d, out),
      blocks: (tx, ty) => cityOwn(tx, ty) || byBridge(tx + 0.5, ty + 0.5),
      inner: (tx, ty) => this.ready && !!this.rooms.roofAt(tx, ty, 0),
      baseAt: (layer, tx, ty) => (layer === 'roof' && this.ready ? this.rooms.roofAt(tx, ty, 0) : null),   // (under a roof, in a shop: no rain, no sun)
      lvlAt: (x, y, tx, ty) => this.rooms.floorAt(x, y) ?? this.monumentLvl(x, y) ?? this.lampLvl(tx ?? Math.floor(x), ty ?? Math.floor(y)),
      deckAt: (x, y) => bridgeLvl(x, y),
      far: (cx, cy) => this.farTrees(cx, cy), farV: () => this.v,
    };
  }
  get world() { return this.game.world; }
  join(w) { if (!w.layers.includes(this.layer)) { w.layers.push(this.layer); this.rooms.flats.join(w); } w.ceilings = () => this.rooms.ceilings(); w.homeUp = (x, y, z) => this.rooms.homeUp(x, y, z); }
  entities(sc) { return this.rooms.entities(sc); }
  aimables(p, sc, box) { return this.rooms.aimables(p, sc, box); }
  // Is p within m metres of a block that is open?
  near(p, m) {
    if (!p) return false;
    const u = dxOf(p.x, CITY.x), v = p.y - CITY.y;
    for (const b of this.blocks.values()) if (b.state === 'open' && this.off(b, u, v) <= m) return true;
    return false;
  }
  off(b, u, v) { return Math.max(b.i * BLOCK - u, u - (b.i + 1) * BLOCK, b.j * BLOCK - v, v - (b.j + 1) * BLOCK, 0); }
  save(out) { this.rooms.flats.save(out); }
  reset(save) { this.rooms.flats.reset(save); }
  update(dt) {
    this.rooms.update(dt || 0);
    const p = this.game.player;
    if (!p) return;
    if (this.bridge) this.byBridge(p);
    // (whoever lands inside a house, by a /tp or an old save, is put out on the nearest street, unless it is in a shop)
    if (this.game.scene === this.world && (this.fresh || !this.was || Math.hypot(dxOf(p.x, this.was[0]), p.y - this.was[1]) > 6) && !this.rooms.flats.up && !this.rooms.shopAt(p.x, p.y) && this.inHouse(p.x, p.y)) { const q = this.outside(p.x, p.y); if (q) { p.x = q[0]; p.y = q[1]; } }
    this.fresh = false; (this.was ||= [0, 0])[0] = p.x; this.was[1] = p.y;
    if ((this.lookT -= dt || 0) <= 0) { this.lookT = 0.5; this.look(p); }
    const t = performance.now(), u = dxOf(p.x, CITY.x), v = p.y - CITY.y;
    // (the block one is in first, and faster)
    let next = null, nd = Infinity;
    for (const b of this.blocks.values()) if (b.job) { const d = this.off(b, u, v); if (d < nd) { nd = d; next = b; } }
    if (next) while (performance.now() - t < (nd < 120 ? 4 : 1) * STEP_MS) if (next.job.next().done) { next.job = null; next.state = 'open'; this.came(); break; }
  }
  came() { this.v++; this.fresh = true; this.world?.merged?.clear(); if (this.world) this.world.touches++; }
  // What is asked for and what is let go, by where the player is
  look(p) {
    if (!this.asking) this.asking = this.ground(p.x, p.y, LAND)?.finally(() => { this.asking = null; });
    const u = dxOf(p.x, CITY.x), v = p.y - CITY.y;
    for (let j = Math.floor((v - ASK) / BLOCK); j <= Math.floor((v + ASK) / BLOCK); j++) for (let i = Math.floor((u - ASK) / BLOCK); i <= Math.floor((u + ASK) / BLOCK); i++) {
      const k = `${i},${j}`, had = this.blocks.get(k);
      if (had ? had.state !== 'failed' || had.retry > performance.now() : !blockHouses(i, j) || needLand(CITY.x + i * BLOCK - 80, CITY.y + j * BLOCK - 80, CITY.x + (i + 1) * BLOCK + 80, CITY.y + (j + 1) * BLOCK + 80)) continue;   // (the ground its houses stand on, first)
      const b = { i, j, state: 'asked', job: null, mine: [], cells: [], shops: [], monuments: [] };
      this.blocks.set(k, b); this.fetch(b).catch(e => { b.state = 'failed'; b.retry = performance.now() + 15000; reportFault(e, 'City.fetch'); });
    }
    for (const [k, b] of this.blocks) if (this.off(b, u, v) > GO) { this.drop(b); this.blocks.delete(k); }
  }
  // The ground's data round (x, y), r metres each way: a promise when some had to be asked for (it is told once they are here)
  ground(x, y, r) {
    const L = needLand(x - r, y - r, x + r, y + r);
    if (!L) return null;
    return fetchLand(L);
  }
  async fetch(b) {
    const r = await fetch(townUrl(`houses/${b.i}_${b.j}.bin`));
    if (!r.ok) throw new Error(`houses ${b.i},${b.j}: ${r.status}`);
    const a = await r.arrayBuffer();
    if (this.blocks.get(`${b.i},${b.j}`) !== b) return;
    b.job = this.open(b, new Uint8Array(a)); b.state = 'opening';
  }
  drop(b) {
    b.job = null;
    for (const o of b.shops) { if (o.on) this.rooms.shut(o); this.shops.delete(o.n); }
    for (const [M, k, v] of b.mine) { const L = M.get(k), i = L ? L.indexOf(v) : -1; if (i < 0) continue; if (L.length === 1) M.delete(k); else { L[i] = L[L.length - 1]; L.pop(); } }
    for (const k of b.cells) this.cells.delete(k);
    for (const id of b.monuments) this.monuments.delete(id);
    b.mine.length = 0; if (b.state === 'open') this.came();
  }
  // A thing of block b in one of the maps by chunk
  put(b, M, k, v) { const L = M.get(k); if (L) L.push(v); else M.set(k, [v]); b.mine.push([M, k, v]); }
  // A file, cell by cell: how it is written, tools/towns/bake.py. A cell: { houses: [{ y (its floor, m over the sea), year, use, seed, parts:
  // [{ up (floors), rings: [Float32Array x, y... (m from CITY)], walls: [[from floor, kind, ax, ay, bx, by]...] }] }], ox, oy (its corner), box }
  *open(b, B) {
    let k = 0;
    const uv = () => { let v = 0, s = 0, c; do { c = B[k++]; v += (c & 127) * 2 ** s; s += 7; } while (c & 128); return v; }, vi = () => { const v = uv(); return v & 1 ? -(v + 1) / 2 : v / 2; };
    const X = b.i * BLOCK, Y = b.j * BLOCK, G = this.world.gen, ground = (x, y) => G.groundAt(CITY.x + x, CITY.y + y), here = b.i === 0 || b.i === -1 ? b.j === 0 || b.j === -1 : false;   // (here: by the Plaza Mayor of Castellon, where the bell tower stands)
    const tower = (x, y) => here && Math.hypot(x - FADRI.x, y - FADRI.y) < FADRI.r + 2.5 || byBridge(CITY.x + x, CITY.y + y), chunk = (x, y) => this.key(Math.floor((CITY.x + x) / CHUNK), Math.floor((CITY.y + y) / CHUNK));
    for (let n = uv(), x = 0, y = 0; n > 0; n--) { x += vi(); y += vi(); const yaw = B[k++], kind = B[k++], u = X + x / 10, v = Y + y / 10; if (!tower(u, v)) this.put(b, this.lamps, chunk(u, v), [CITY.x + u, CITY.y + v, yaw / 256 * Math.PI * 2, kind]); if (n % 400 === 0) yield; }
    for (let n = uv(), x0 = 0, y0 = 0; n > 0; n--) {
      x0 += vi(); y0 += vi(); const t = B[k++], u = X + x0 / 10, v = Y + y0 / 10, x = Math.floor(CITY.x + u) + 0.5, y = Math.floor(CITY.y + v) + 0.5;
      if (n % 300 === 0) yield;
      // (in most streets, the orange trees of the Plana; in the others and in the parks, planes and hackberries; in the Vera, oaks)
      if (tower(u, v)) continue;
      const s = t === 0 && streetAt(x, y, 14), vera = isAway(x, y), kind = vera ? (t === 1 ? 'pine' : 'oak') : s && s.s.half < 3.5 && ihash(s.s.name.length, s.s.id >> 3, 5) < 0.6 ? 'fruit' : TREES[t] || 'oak';
      this.put(b, this.trees, chunk(u, v), { kind, x, y, key: `${x.toFixed(2)},${y.toFixed(2)}`, col: { x, y, r: 0.3 } });
    }
    let shopN = ((b.i & 31) * 32 + (b.j & 31)) * 16384;   // (a shop's number: the same for everybody, whichever blocks they have open)
    const grand = [];
    for (let left = uv(), cc = 0; left > 0; left--) {
      cc = uv();
      const ci = b.i * NC + cc % NC, cj = b.j * NC + Math.floor(cc / NC), cell = { houses: [], ox: ci * SIDE, oy: cj * SIDE, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }, N = uv(), rural = ruralAt(CITY.x + cell.ox, CITY.y + cell.oy);
      for (let n = 0; n < N; n++) {
        const id = `${ci},${cj}/${n}`, h = { y: 0, year: 1700 + uv() * 5, use: uv(), seed: ((Math.imul(ci, 73856093) ^ Math.imul(cj, 19349663)) + n * 17) >>> 1, id, parts: [], own: OWN[id] || null };
        let px = cell.ox * 10, py = cell.oy * 10;
        for (let m = uv(); m > 0; m--) {
          const p = { up: uv(), rings: [], walls: [] };
          for (let r = uv(); r > 0; r--) {
            const c = uv(), R = new Float32Array(c * 2);
            for (let q = 0; q < c; q++) { px += vi(); py += vi(); const x = R[q * 2] = px / 10, y = R[q * 2 + 1] = py / 10; if (x < cell.x0) cell.x0 = x; if (x > cell.x1) cell.x1 = x; if (y < cell.y0) cell.y0 = y; if (y > cell.y1) cell.y1 = y; }
            p.rings.push(R);
          }
          for (let w = uv(); w > 0; w--) { const t = uv(), ax = px += vi(), ay = py += vi(), bx = px += vi(), by = py += vi(); p.walls.push([t >> 2, t & 3, ax / 10, ay / 10, bx / 10, by / 10]); }
          h.parts.push(p);
        }
        h.y = floorOf(h, ground); h.rural = rural;
        if (h.own) { this.monuments.set(id, h); b.monuments.push(id); }
        shopN = shopsOf(h, ground, shopN, grandOf);
        // (and every other house, a door to its own ground floor: homes.js)
        if (!h.own && !h.shops.some(o => o.kind === PORTAL)) { const o = homeOf(h, ground, shopN + 1); if (o) { h.shops.push(o); shopN++; } }
        for (const o of h.shops) { this.shops.set(o.n, o); b.shops.push(o); this.rooms.put(o, b); if (o.grand) grand.push(o); }
        this.b = b; h.parts.forEach((p, pi) => !(h.id === BULL.id && BULL.parts.includes(pi)) && p.walls.forEach((W, wi) => { if (W[0] === 0) this.fence(W, h, p, h.shops.filter(o => o.part === pi && o.wall === wi).sort((a, b) => a.b0 - b.b0)); }));
        cell.houses.push(h);
      }
      const ck = cellKey(ci, cj); this.cells.set(ck, cell); b.cells.push(ck);
      yield;
    }
    this.b = b;
    for (const o of grand) this.openGrand(o);
    if (b.i === Math.floor(BULL.x / BLOCK) && b.j === Math.floor(BULL.z / BLOCK)) for (const c of bullColliders()) this.putWall(c);
    if (b.i === Math.floor(BRIDGE.x / BLOCK) && b.j === Math.floor(BRIDGE.y / BLOCK)) {
      this.bridge = bridgeWalls((x, y, hx, hy, ux, uy) => { const ex = Math.abs(ux) * hx + Math.abs(uy) * hy, ey = Math.abs(uy) * hx + Math.abs(ux) * hy; return { x0: x - ex, y0: y - ey, x1: x + ex, y1: y + ey, obb: { x, y, hx, hy, ux, uy, vx: -uy, vy: ux }, wall: true, city: true, tall: 372.2 }; });
      this.side = null; for (const L of Object.values(this.bridge)) for (const c of L) this.putWall(c);
    }
    if (b.i === Math.floor(FADRI.x / BLOCK) && b.j === Math.floor(FADRI.y / BLOCK)) for (const c of bellColliders(CITY.x + FADRI.x, CITY.y + FADRI.y, { door: FADRI.door, key: 'fadri', foot: FADRI.y0 })) this.putWall(c);
  }
  key(cx, cy) { return cy * 65536 + cx; }
  // A collider, in the chunk of its middle
  putWall(c) { this.put(this.b, this.walls, this.key(Math.floor((c.obb?.x ?? c.x) / CHUNK), Math.floor((c.obb?.y ?? c.y) / CHUNK)), c); }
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
  doorAt(o) { const q = o.hole ? (o.hole[0] + o.hole[1]) / 2 : (o.at + (o.gate ? 0.5 : 0.8)) * o.bay, k = this.key(Math.floor((CITY.x + o.x + o.ux * q) / CHUNK), Math.floor((CITY.y + o.y + o.uy * q) / CHUNK)); this.put(this.b, this.doors, k, o); }
  // A stretch of it, from s0 to s1 m from a: turned boxes just inside its line, by the chunk each is in (thin where a shop is behind)
  wall(ax, ay, bx, by, l, s0, s1, h, up, lid) {
    const L1 = s1 - s0, n = Math.ceil(L1 / PIECE), ux = (bx - ax) / l, uy = (by - ay) / l, vx = -uy, vy = ux, hx = L1 / n / 2 + (lid ? 0 : 0.04), made = [];
    for (let i = 0; i < n; i++) {
      const t = s0 + L1 * (i + 0.5) / n, band = { x: ax + ux * (t - hx), y: ay + uy * (t - hx), ux, uy, vx, vy, w: hx * 2, d: THICK * 2 };
      const hy = lid ? (lid.home ? 0.1 : THICK) : h.shops.some(o => meet(o, band)) ? 0.1 : THICK, x = CITY.x + ax + ux * t + vx * hy, y = CITY.y + ay + uy * t + vy * hy, ex = Math.abs(ux) * hx + Math.abs(vx) * hy, ey = Math.abs(uy) * hx + Math.abs(vy) * hy;
      const c = { x0: x - ex, y0: y - ey, x1: x + ex, y1: y + ey, obb: { x, y, hx, hy, ux, uy, vx, vy }, wall: true, city: true, tall: h.y + heightOf(up) }, k = this.key(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
      this.put(this.b, this.walls, k, c); made.push(c);
    }
    return made;
  }
  add(cx, cy, d, out) {
    if (!this.blocks.size) return;
    const k = this.key(cx, cy), W = this.walls.get(k), T = this.trees.get(k), L = this.lamps.get(k);
    if (W) for (const c of W) out.colliders.push(c);
    for (const o of this.doors.get(k) || []) for (const c of o.grand ? [] : roomWalls(o)) out.colliders.push(c);
    this.rooms.flats.add(cx, cy, out);
    if (T) for (const o of T) if (d?.removed?.[o.key] === undefined) { out.objects.push(o); out.colliders.push(o.col); }
    const posts = postsIn(cx, cy);   // (the traffic lights: world/streetnet.js)
    if (L || posts) {
      const placed = {}, pos = {};
      for (const [x, y, yaw] of posts || []) { const t = `${Math.floor(x)},${Math.floor(y)}`; placed[t] = 'traffic_light'; pos[`placed:${t}`] = [x, y, yaw]; }
      for (const [x, y, yaw] of L || []) { const t = `${Math.floor(x)},${Math.floor(y)}`; if (!placed[t]) { placed[t] = 'street_lamp'; pos[`placed:${t}`] = [x, y, yaw]; } }
      this.world.addBuilt({ placed, pos }, out, true);
    }
  }
  // The height a lamp stands at: the ground's there (what is placed is drawn at its tile's level)
  lampLvl(tx, ty) {
    for (const l of postsIn(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)) || []) if (Math.floor(l[0]) === tx && Math.floor(l[1]) === ty) return (l[5] ??= this.world.gen.groundAt(l[0], l[1]));
    if (!this.lamps.size) return null;
    const L = this.lamps.get(this.key(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)));
    if (L) for (const l of L) if (Math.floor(l[0]) === tx && Math.floor(l[1]) === ty) return (l[4] ??= this.world.gen.groundAt(l[0], l[1]));
    return null;
  }
  // The old bridge of Madrigal (world/gorge.js): whether one is on it or below, by where one comes from; what stops one is not the same
  byBridge(p) {
    const u = dxOf(p.x, CITY.x) - BRIDGE.x, v = p.y - CITY.y - BRIDGE.y;
    if (this.game.scene !== this.world || u * u + v * v > 3600) { STATE.under = false; this.bridgeSide(null); return; }
    STATE.x = p.x; STATE.y = p.y;
    if (onBridge(p.x, p.y) === null) { const t = u * BRIDGE.ux + v * BRIDGE.uy; STATE.under = this.world.gen.groundAt(p.x, p.y) + (p.z || 0) < deckY(t) - 1.8; }
    this.bridgeSide(STATE.under);
  }
  bridgeSide(under) {
    if (this.side === under) return;
    this.side = under;
    const set = (L, on) => { for (const c of L) { if (!on && !c.was) { c.was = [c.x0, c.x1, c.obb.x]; c.x0 = c.x1 = c.obb.x = 1e9; } else if (on && c.was) { [c.x0, c.x1, c.obb.x] = c.was; c.was = null; } } };
    set(this.bridge.up, under !== true); set(this.bridge.down, under !== false);
  }
  // The floor of what is walked into without being a shop: the Fadrí's
  monumentLvl(x, y) {
    const u = dxOf(x, CITY.x), v = y - CITY.y;
    return Math.hypot(u - FADRI.x, v - FADRI.y) < BELL.out ? FADRI.y0 : bullLvl(x, y) ?? bridgeLvl(x, y);
  }
  farTrees(cx, cy) { return this.ready ? this.trees.get(this.key(cx, cy)) : null; }
  // Is (x, y) inside a house, by its plan?
  inHouse(x, y) {
    if (!this.cells.size || inBull(x, y)) return false;
    const u = dxOf(x, CITY.x), v = y - CITY.y, ci = Math.floor(u / SIDE), cj = Math.floor(v / SIDE);
    for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) {
      const c = this.cells.get(cellKey(i, j));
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
// Is it a small town, or the open country ('town'), or the Vera of Cáceres ('vera')? null: a city, whose ground floors are shops
function ruralAt(x, y) {
  if (isAway(x, y)) return 'vera';
  let r = 0, best = 700;
  for (const q of TOWNS) { const d = Math.hypot(q.x - x, q.y - y) - q.r; if (d < best) { best = d; r = q.r; } }
  return r < 560 ? 'town' : null;
}
// The floor a house stands at: the ground's by its fronts, so that its street door is a step up at most (the shops have each their own)
function floorOf(h, ground) {
  const L = [];
  for (const p of h.parts) for (const [from, kind, ax, ay, bx, by] of p.walls) { if (from || kind > 1) continue; const l = Math.hypot(bx - ax, by - ay); if (l < 1.5) continue; const n = Math.max(1, Math.round(l / 4)), ox = (by - ay) / l * 0.6, oy = -(bx - ax) / l * 0.6; for (let i = 0; i < n; i++) L.push([ground(ax + (bx - ax) * (i + 0.5) / n + ox, ay + (by - ay) * (i + 0.5) / n + oy), kind]); }
  if (!L.length) { const r = h.parts[0].rings[0]; return ground(r[0], r[1]) + 0.05; }
  h.base = L.reduce((m, q) => Math.min(m, q[0]), 1e9) - 0.5;   // (how far down its walls have to go: city3d.js foot)
  const F = L.filter(q => q[1] === 0).map(q => q[0]), S = (F.length ? F : L.map(q => q[0])).sort((a, b) => a - b);
  return Math.round((S[Math.floor(S.length * 0.6)] + 0.08) * 100) / 100;
}
