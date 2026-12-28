// Rapier, the 3D physics of the vehicles (ROADMAP phase 0). Nothing of it is loaded until something asks for it: need()
// imports the vendored engine (src/vendor/rapier3d-compat-0.19.3, ~2.2 MB with its WebAssembly inlined) once, and runs a
// world only while an owner holds it (a vehicle driven by THIS player). With none, the game pays one test a step
// (game.js update: Physics3D.live). ?rapier=0 (opciones.js): need() gives null, and whoever asked goes on without it.
// Not the ragdoll (three/ragdoll.js, Verlet, stays) and never on the world server unless something there asks.
//
// Coordinates. Rapier is y up, in float32: tile x → local x, tile y → local z, height → local y. The planet is ±32768 m
// round with a seam (planet.js), so the local origin (ox, oy, a corner of a chunk) follows what is simulated: past REBASE_AT
// metres every body is moved back by whole chunks (rebase). Through the seam that is the same shift: local x is dxOf(x, ox),
// never far. A jump (a pole, a /tp) is a big shift of the same kind; the far chunks go.
//
// The world around: chunks of 16 m (gen.js CHUNK) built round each owner's focus, one per step at most (nearest first), kept
// within KEEP chunks and dropped beyond, rebuilt when the world changes there (the chunk's or a neighbour's d.v). Per chunk,
// one fixed body with: the ground, a heightfield of the very mesh people walk on (scenes.js meshH: relief, the village pads,
// the beds under water), or a triangle mesh where there is digging (d.dig: each dug tile flat at its height, with its earth
// walls); a box under each built tile that stands above the ground (d.lvl: floors, decks, a podium); and the 2D colliders of
// what is there (scenes.js colliderShapes: walls, doors, fences, trees, rocks, furniture, what was placed free; the village's
// own and the travelling fair's booths while it is on, fair.js) as 3D boxes and cylinders with their heights. Water is no
// collider: the bed is the ground, and its depth is the scene's (waterDepth).
import { CHUNK } from './world/gen.js';
import { wrapX, dxOf, wrapIndex, NORTH, SOUTH } from './world/planet.js';
import { apagada } from './opciones.js';
import { inBounds } from './world/village.js';

const SRC = './vendor/rapier3d-compat-0.19.3/rapier.mjs';
export const STEP_H = 1 / 60;   // (the fixed step; at most MAX_SUB of them a game step, the rest of a long frame is dropped)
const MAX_SUB = 3, REBASE_AT = 256;
const NEAR = 1, KEEP = 2;       // (chunks built round a focus, Chebyshev; dropped past KEEP)
const LAYERS_MS = 250;          // (how often the ground layers are asked whether they changed: stream)
const GRAVITY = -9.81;
// Heights of what has only a footprint (metres over its ground): a wall or a door as build3d.js WALL_H, a fence or a gate,
// a rock its own top, a bed what one clears to get on it, the stairs of a tower up to zmax; the rest (trees, posts, furniture,
// what was placed free) THING_H, all a vehicle could not go over. SINK: how far each goes into the ground, so no slope
// leaves a gap under it
const WALL_H = 2.8, LOW_H = 1.1, THING_H = 2, SINK = 0.4;

let R = null, loading = null;
// The engine, once (its WebAssembly is compiled the first time; a failed load can be tried again)
const load = () => (loading ||= import(SRC).then(async m => { await m.init(); R = m; return m; }).catch(e => { loading = null; throw e; }));

export const Physics3D = {
  live: null,                     // the running world (World3D) or null: the game steps it only then
  off: apagada('rapier'),
  wanted: new Set(),
  // owner: { focus() → {x, y} in tiles, the point the world is built round; before?(h) and after?(h): round each step of
  // h seconds (a vehicle's controller goes in before) }. Gives the world, or null (switched off, or Rapier failed to load)
  async need(owner, scene, x, y) {
    if (this.off) return null;
    this.wanted.add(owner);
    try { await load(); } catch (e) { console.warn('rapier', e); this.wanted.delete(owner); return null; }
    if (!this.wanted.has(owner)) return null;   // (let go while it loaded)
    // (another world: that one goes, unless somebody still holds it: freeing it would leave their bodies dangling in a freed
    // wasm world, so this one asking waits its turn and gets null)
    if (this.live && this.live.scene !== scene) { if ([...this.live.owners].some(o => o !== owner)) { this.wanted.delete(owner); return null; } this.stop(); }
    const P = (this.live ||= new World3D(R, scene, x, y));
    P.owners.add(owner);
    return P;
  },
  // The owner lets go (after taking its bodies out: P.remove); with no owner left, the world goes and the step is free again
  release(owner) {
    this.wanted.delete(owner);
    const P = this.live;
    if (!P) return;
    P.owners.delete(owner);
    if (!P.owners.size) this.stop();
  },
  stop() { this.live?.free(); this.live = null; },
  // Loads and compiles the engine ahead (~0.25 s once: on coming near a vehicle, so taking it has no hitch). No world
  preload() { if (!this.off) load().catch(() => {}); },
  // Each game step (game.js update): only the world of the scene being played (none in a cave or a house of the grid)
  tick(dt, scene) { const P = this.live; if (P && P.scene === scene) P.tick(dt); },
};

export class World3D {
  constructor(R, scene, x, y) {
    this.R = R; this.scene = scene;
    this.world = new R.World({ x: 0, y: GRAVITY, z: 0 });
    this.world.timestep = STEP_H;
    this.events = new R.EventQueue(true);
    this.ox = Math.floor(wrapX(x) / CHUNK) * CHUNK; this.oy = Math.floor(y / CHUNK) * CHUNK;
    this.chunks = new Map();      // 'cx,cy' (cx wrapped) → { body, handles, cx, cy (unwrapped, as built), sig, n, stale }
    this.tags = new Map();        // a world collider's handle → what it is: 'ground', 'level', 'wall', 'fence', 'rock', 'thing'
    this.contacts = new Map();    // a collider's handle → fn({ other, started, force })
    this.owners = new Set(); this.vehicles = new Set();
    this.acc = 0; this.alpha = 0; this.seen = -1; this.groundSeen = -1; this.layersAt = 0; this.layersSeen = ''; this.fair = scene.fairColliders || null;
    this.stats = { chunks: 0, colliders: 0, builds: 0, buildMs: 0, buildMax: 0, groundMs: 0, levelMs: 0, solidMs: 0, steps: 0, stepMs: 0, stepMax: 0, rebases: 0 };
  }

  // ---------- coordinates ----------
  toLocal(x, y, h = 0) { return { x: dxOf(x, this.ox), y: h, z: y - this.oy }; }
  toGame(v) { return { x: wrapX(this.ox + v.x), y: this.oy + v.z, h: v.y }; }
  // (the chunk a local point is in, unwrapped: its tiles are ox + local, which colliderShapes shifts past the seam)
  chunkOf(lx, lz) { return [Math.floor((this.ox + lx) / CHUNK), Math.floor((this.oy + lz) / CHUNK)]; }

  // ---------- the API of what drives (a vehicle) ----------
  // A body from a RigidBodyDesc already placed in local coordinates (toLocal)
  body(desc) { return this.world.createRigidBody(desc); }
  collider(desc, body) { return this.world.createCollider(desc, body); }
  // A free box (the tests; loose things later): its centre at (x, y) in tiles, h metres up; half sizes hx, hy (up), hz
  box(x, y, h, hx, hy, hz, { mass = 1, friction = 0.7 } = {}) {
    const L = this.toLocal(x, y, h), b = this.body(this.R.RigidBodyDesc.dynamic().setTranslation(L.x, L.y, L.z).setCcdEnabled(true));
    this.collider(this.R.ColliderDesc.cuboid(hx, hy, hz).setMass(mass).setFriction(friction), b);
    return b;
  }
  // Rapier's raycast vehicle on a chassis body (updateVehicle(h) goes in the owner's before)
  vehicle(chassis) { const c = this.world.createVehicleController(chassis); this.vehicles.add(c); return c; }
  // Takes out a body (with its colliders) or a vehicle controller
  remove(o) {
    if (this.vehicles.has(o)) { this.vehicles.delete(o); this.world.removeVehicleController(o); return; }
    for (let i = 0; i < o.numColliders(); i++) { const h = o.collider(i).handle; this.contacts.delete(h); }
    this.world.removeRigidBody(o);
  }
  // Told when a collider starts or stops touching something (started), and of the force of each contact (force, newtons)
  onContact(collider, fn) {
    const A = this.R.ActiveEvents;
    collider.setActiveEvents(A.COLLISION_EVENTS | A.CONTACT_FORCE_EVENTS);
    collider.setContactForceEventThreshold(50);
    this.contacts.set(collider.handle, fn);
  }
  tagOf(handle) { return this.tags.get(handle) || null; }
  // The top of the world's colliders under (x, y) in tiles (no loose bodies), or null where nothing is built yet. ground: of
  // the ground only (not what stands on it)
  heightAt(x, y, ground = false, from = 200) {
    const L = this.toLocal(x, y, from), ray = new this.R.Ray({ x: L.x, y: from, z: L.z }, { x: 0, y: -1, z: 0 });
    const hit = this.world.castRay(ray, from + 400, true, this.R.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, undefined, undefined, ground ? c => this.tags.get(c.handle) === 'ground' : undefined);
    return hit ? from - (hit.timeOfImpact ?? hit.toi) : null;
  }
  // Is the chunk under (x, y) built? (a vehicle waits for it before it falls)
  ready(x, y) { const L = this.toLocal(x, y), [cx, cy] = this.chunkOf(L.x, L.z); return this.chunks.has(`${wrapIndex(cx, CHUNK)},${cy}`); }
  // Builds at once every chunk round (x, y) still missing (on taking a vehicle; a hitch of a few ms, once)
  prime(x, y) { const L = this.toLocal(x, y), [cx, cy] = this.chunkOf(L.x, L.z); for (let j = -NEAR; j <= NEAR; j++) for (let i = -NEAR; i <= NEAR; i++) if (!this.chunks.has(`${wrapIndex(cx + i, CHUNK)},${cy + j}`)) this.build(cx + i, cy + j); }

  // ---------- each step ----------
  tick(dt) {
    const foci = [];
    for (const o of this.owners) { const f = o.focus?.(); if (f) foci.push(this.toLocal(f.x, f.y)); const a = o.ahead?.(); if (a) foci.push(this.toLocal(a.x, a.y)); }
    if (foci.length) { this.rebase(foci[0], foci); this.stream(foci); }
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP_H && n < MAX_SUB) {
      const t0 = performance.now();
      for (const o of this.owners) o.before?.(STEP_H);
      this.world.step(this.events);
      this.drain();
      for (const o of this.owners) o.after?.(STEP_H);
      const ms = performance.now() - t0, S = this.stats;
      S.steps++; S.stepMs += ms; S.stepMax = Math.max(S.stepMax, ms);
      this.acc -= STEP_H; n++;
    }
    if (this.acc >= STEP_H) this.acc = 0;   // (a long hitch is not caught up: dropped)
    this.alpha = this.acc / STEP_H;          // (for drawing between the last two steps)
  }
  drain() {
    if (!this.contacts.size) { this.events.clear(); return; }
    const C = this.contacts;
    this.events.drainCollisionEvents((a, b, started) => { C.get(a)?.({ other: b, started }); C.get(b)?.({ other: a, started }); });
    this.events.drainContactForceEvents(e => { const a = e.collider1(), b = e.collider2(), force = e.totalForceMagnitude(); C.get(a)?.({ other: b, force }); C.get(b)?.({ other: a, force }); });
  }
  // Too far from the origin: everything back by whole chunks (the same place in the game; Rapier near 0)
  // (f: the first focus; all: every focus, moved with it)
  rebase(f, all = [f]) {
    if (Math.abs(f.x) < REBASE_AT && Math.abs(f.z) < REBASE_AT) return;
    const dx = Math.round(f.x / CHUNK) * CHUNK, dz = Math.round(f.z / CHUNK) * CHUNK;
    this.world.forEachRigidBody(b => { const t = b.translation(); b.setTranslation({ x: t.x - dx, y: t.y, z: t.z - dz }, false); });
    this.ox = wrapX(this.ox + dx); this.oy += dz;
    for (const q of all) { q.x -= dx; q.z -= dz; }
    this.stats.rebases++;
  }
  // The chunks round the foci: drop the far ones, then build one (the nearest missing, else the nearest changed)
  stream(foci) {
    const sc = this.scene, at = foci.map(f => this.chunkOf(f.x, f.z));
    const dist = (cx, cy) => { let d = Infinity; for (const [fx, fy] of at) d = Math.min(d, Math.max(Math.abs(wrapIndex(cx - fx, CHUNK)), Math.abs(cy - fy))); return d; };
    for (const [k, c] of this.chunks) if (dist(c.cx, c.cy) > KEEP) this.drop(k);
    // (the world changed somewhere: which of ours, by the version of each chunk and its neighbours. Every chunk kept is
    // looked at, not only those round a focus now: one 2 chunks off that changed now would otherwise keep its old
    // colliders when the vehicle comes back to it. A few map lookups per kept chunk, only on a tick with a change)
    // (the ground's layers too (dells.js, mesas.js, explore.js): a cell decided, or switched off and on as one joins or
    // leaves a shared world (live.joined), with no touch at all. Their whole-world signature, looked at every LAYERS_MS,
    // says when; then each chunk's own rectangle says which, as the terrain mesh does (terrain.js padCheck))
    let look = this.seen !== sc.touches || this.groundSeen !== sc.groundV;   // (groundV: a layer's cell decided, scenes.js groundChanged)
    const now = performance.now();
    if (now >= this.layersAt) {
      this.layersAt = now + LAYERS_MS;
      let ls = '';
      for (const l of sc.layers || []) if (l.padSig) ls += `${l.padSig()};`;
      if (ls !== this.layersSeen) { this.layersSeen = ls; look = true; }
    }
    if (look) { this.seen = sc.touches; this.groundSeen = sc.groundV; for (const c of this.chunks.values()) if (!c.stale && c.sig !== this.sig(c.cx, c.cy)) c.stale = true; }
    // (the travelling fair came, went or was laid out again (fair.js: a new array each time): the chunks its booths stand in,
    // before and now, built again with them or without them. Only on the tick it changes)
    if (this.fair !== (sc.fairColliders || null)) {
      const old = this.fair; this.fair = sc.fairColliders || null;
      for (const L of [old, this.fair]) if (L) for (const c of L) {
        const x = c.x ?? (c.x0 + c.x1) / 2, y = c.y ?? (c.y0 + c.y1) / 2, ch = this.chunks.get(`${wrapIndex(Math.floor(x / CHUNK), CHUNK)},${Math.floor(y / CHUNK)}`);
        if (ch) ch.stale = true;
      }
    }
    let best = null, bd = Infinity;
    for (const [fx, fy] of at) for (let j = -NEAR; j <= NEAR; j++) for (let i = -NEAR; i <= NEAR; i++) {
      const cx = fx + i, cy = fy + j, k = `${wrapIndex(cx, CHUNK)},${cy}`, c = this.chunks.get(k);
      if (c && !c.stale) continue;
      const d = Math.max(Math.abs(i), Math.abs(j)) + (c ? 0.5 : 0);   // (missing before changed)
      if (d < bd) { bd = d; best = [cx, cy]; }
    }
    if (best) this.build(...best);
  }
  // What a chunk's colliders depend on: its own changes and its neighbours' (walls join across, levels go up together)
  sig(cx, cy) {
    let s = '';
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += (this.scene.deltas.get(`${wrapIndex(cx + i, CHUNK)},${cy + j}`)?.v ?? '-') + ',';
    for (const l of this.scene.layers || []) if (l.padSig) s += `${l.padSig((cx - 1) * CHUNK, (cy - 1) * CHUNK, (cx + 2) * CHUNK, (cy + 2) * CHUNK)};`;   // (the ground's layers, the places and the dells: as the mesh, terrain.js padSigOf)
    return s;
  }
  drop(k) {
    const c = this.chunks.get(k);
    if (!c) return;
    for (const h of c.handles) this.tags.delete(h);
    this.world.removeRigidBody(c.body);
    this.chunks.delete(k);
    this.stats.chunks = this.chunks.size; this.stats.colliders -= c.n;
  }

  // ---------- one chunk ----------
  // cx unwrapped (near ox); the new body replaces the old one only once it is made
  build(cx, cy) {
    const t0 = performance.now(), k = `${wrapIndex(cx, CHUNK)},${cy}`, X0 = cx * CHUNK, Y0 = cy * CHUNK, R = this.R;
    if (Y0 + CHUNK <= NORTH || Y0 >= SOUTH) { this.chunks.set(k, { body: this.world.createRigidBody(R.RigidBodyDesc.fixed()), handles: [], cx, cy, sig: this.sig(cx, cy), n: 0 }); return; }   // (beyond a pole: nothing)
    const sc = this.scene, lx0 = X0 - this.ox, lz0 = Y0 - this.oy;
    const body = this.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(lx0, 0, lz0));
    const handles = [], add = (desc, tag) => { const c = this.world.createCollider(desc, body); handles.push(c.handle); this.tags.set(c.handle, tag); };
    // The ground's corners, as the mesh (17 × 17, wrapped x: the same heights on both sides of the seam)
    const N = CHUNK + 1, H = new Float32Array(N * N), xw = wrapX(X0) - X0;
    const corner = cornerOf(sc, X0 + xw, Y0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = corner(X0 + xw + i, Y0 + j);
    const t1 = performance.now();
    const dug = new Map();   // ('i,j' of the chunk → its flat height)
    if (sc.digChunks?.size) for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) { const D = sc.digH(X0 + i, Y0 + j); if (D !== null) dug.set(j * CHUNK + i, D); }
    add(dug.size ? this.dugMesh(H, dug, X0, Y0) : this.heightfield(H), 'ground');
    // Built tiles above the ground: a box from under their lowest corner up to their level (a row of equal ones, one box)
    const top = (i, j) => dug.get(j * CHUNK + i) ?? Math.min(H[j * N + i], H[j * N + i + 1], H[(j + 1) * N + i], H[(j + 1) * N + i + 1]);
    for (let j = 0; j < CHUNK; j++) {
      let run = null;
      const end = () => { if (run) { const w = run.i1 - run.i0, hh = (run.L - run.lo + SINK) / 2; add(R.ColliderDesc.cuboid(w / 2, hh, 0.5).setTranslation(run.i0 + w / 2, run.lo - SINK + hh, j + 0.5).setFriction(0.8), 'level'); run = null; } };
      for (let i = 0; i < CHUNK; i++) {
        const L = sc.levelAt(X0 + xw + i + 0.5, Y0 + j + 0.5), lo = top(i, j);
        if (L === null || L <= lo + 0.05) { end(); continue; }
        if (run && Math.abs(run.L - L) < 1e-3) { run.i1 = i + 1; run.lo = Math.min(run.lo, lo); continue; }
        end(); run = { i0: i, i1: i + 1, L, lo };
      }
      end();
    }
    const t2 = performance.now();
    // What stands there (the village's own loose colliders too: its fountain, stall, benches)
    const list = [...sc.colliderShapes(cx, cy).colliders];
    // (and the travelling fair's booths while it is on: fair.js world.fairColliders, the same boxes the walkers bump into)
    for (const V of [sc.village?.colliders, sc.fairColliders]) if (V) for (const c of V) { const x = (c.x ?? (c.x0 + c.x1) / 2) - xw, y = c.y ?? (c.y0 + c.y1) / 2; if (x >= X0 && x < X0 + CHUNK && y >= Y0 && y < Y0 + CHUNK) list.push(xw ? shiftX(c, -xw) : c); }
    for (const c of list) this.solid(c, X0, Y0, xw, add);
    this.drop(k);
    this.chunks.set(k, { body, handles, cx, cy, sig: this.sig(cx, cy), n: handles.length });
    const ms = performance.now() - t0, S = this.stats;
    S.builds++; S.buildMs += ms; S.buildMax = Math.max(S.buildMax, ms); S.chunks = this.chunks.size; S.colliders = 0;
    S.groundMs += t1 - t0; S.levelMs += t2 - t1; S.solidMs += t0 + ms - t2;
    for (const c of this.chunks.values()) S.colliders += c.n;
  }
  // The heightfield of the corners: column c, row r is the corner (c, r) of the chunk (Rapier's field is centred on its
  // collider and stored by columns). Its cells are split along the same diagonal as the ground's tiles, (1,0)-(0,1) (scenes.js
  // naturalAt): m-rapier measures it against the other one
  heightfield(H) {
    const N = CHUNK + 1, h = new Float32Array(N * N);
    for (let c = 0; c < N; c++) for (let r = 0; r < N; r++) h[c * N + r] = H[r * N + c];
    return this.R.ColliderDesc.heightfield(CHUNK, CHUNK, h, { x: CHUNK, y: 1, z: CHUNK }, this.R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation(CHUNK / 2, 0, CHUNK / 2).setFriction(0.9);
  }
  // Where there is digging: triangles, each tile as the mesh (two triangles, the same diagonal) or flat at its dug height,
  // and a wall of earth on each side of a dug tile whose neighbour's edge is at another height (between two dug tiles, the
  // one of the lower index makes it)
  dugMesh(H, dug, X0, Y0) {
    const N = CHUNK + 1, v = [], ix = [], sc = this.scene;
    const quad = (a, b, c, d) => { const n = v.length / 3; v.push(...a, ...b, ...c, ...d); ix.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); };
    const corner = (i, j) => H[j * N + i];
    // (a tile's heights at its four corners: [nw, ne, sw, se]; outside the chunk, from the scene)
    const tileH = (i, j) => {
      if (i >= 0 && j >= 0 && i < CHUNK && j < CHUNK) { const D = dug.get(j * CHUNK + i); return D !== undefined ? [D, D, D, D, true] : [corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1), false]; }
      const tx = X0 + i, ty = Y0 + j, D = sc.digH(tx, ty);
      if (D !== null) return [D, D, D, D, true];
      return [sc.meshH(wrapX(tx), ty), sc.meshH(wrapX(tx + 1), ty), sc.meshH(wrapX(tx), ty + 1), sc.meshH(wrapX(tx + 1), ty + 1), false];
    };
    for (let j = 0; j < CHUNK; j++) for (let i = 0; i < CHUNK; i++) {
      const [a, b, c, d, isDug] = tileH(i, j);
      quad([i, a, j], [i + 1, b, j], [i, c, j + 1], [i + 1, d, j + 1]);
      if (!isDug) continue;
      // (the four sides: the two corners of this tile on it and the neighbour's on the same edge)
      for (const [ni, nj, e0, e1, f0, f1, ax, az, bx, bz] of [[i + 1, j, 1, 3, 0, 2, i + 1, j, i + 1, j + 1], [i - 1, j, 0, 2, 1, 3, i, j, i, j + 1], [i, j + 1, 2, 3, 0, 1, i, j + 1, i + 1, j + 1], [i, j - 1, 0, 1, 2, 3, i, j, i + 1, j]]) {
        const T = [a, b, c, d], Nn = tileH(ni, nj);
        if (Nn[4] && (nj * 1e6 + ni < j * 1e6 + i)) continue;
        const p0 = T[e0], p1 = T[e1], q0 = Nn[f0], q1 = Nn[f1];
        if (Math.abs(p0 - q0) < 1e-3 && Math.abs(p1 - q1) < 1e-3) continue;
        quad([ax, p0, az], [bx, p1, bz], [ax, q0, az], [bx, q1, bz]);
      }
    }
    return this.R.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(ix)).setFriction(0.9);
  }
  // One 2D collider (physics.js shapes, unwrapped tiles) as a box or a cylinder standing on its ground
  solid(c, X0, Y0, xw, add) {
    if (c.dig || c.pond || c.npc !== undefined || c.zmin !== undefined) return;   // (the ground has the digging; the pond is water; people move; what is up a tower is out of reach)
    const R = this.R, B = c.obb, x = B ? B.x : c.x0 !== undefined ? (c.x0 + c.x1) / 2 : c.x, y = B ? B.y : c.y0 !== undefined ? (c.y0 + c.y1) / 2 : c.y;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const h = c.wall ? WALL_H : c.top !== undefined ? c.top : c.zmax !== undefined ? c.zmax : c.mattress ? c.mattress.over : c.low ? LOW_H : THING_H;
    const tag = c.wall ? 'wall' : c.low ? 'fence' : c.top !== undefined ? 'rock' : 'thing';
    const base = this.scene.surfaceAt(x + xw, y), hh = (h + SINK) / 2, cy = base - SINK + hh, lx = x - X0, lz = y - Y0;
    let d;
    if (B) d = R.ColliderDesc.cuboid(B.hx, hh, B.hy).setRotation({ x: 0, y: Math.sin(Math.atan2(-B.uy, B.ux) / 2), z: 0, w: Math.cos(Math.atan2(-B.uy, B.ux) / 2) });
    else if (c.x0 !== undefined) d = R.ColliderDesc.cuboid(Math.max(0.01, (c.x1 - c.x0) / 2), hh, Math.max(0.01, (c.y1 - c.y0) / 2));
    else if (c.rx) d = R.ColliderDesc.cylinder(hh, (c.rx + c.ry) / 2);
    else if (c.r > 0) d = R.ColliderDesc.cylinder(hh, c.r);
    else return;
    add(d.setTranslation(lx, cy, lz).setFriction(0.6), tag);
  }

  free() { for (const v of this.vehicles) this.world.removeVehicleController(v); this.vehicles.clear(); this.contacts.clear(); this.tags.clear(); this.chunks.clear(); this.events.free(); this.world.free(); this.owners.clear(); }
}

// The ground's corners of a chunk as scenes.js meshH gives them (the bed under water, else cornerH: the relief, 0 in the
// village, flattened round what is built), with one height of the generator per corner instead of two, and, as
// groundSmooth, no flattening looked at when nothing is near the chunk (padNear)
function cornerOf(sc, x0, y0) {
  if (!sc.bedH || !sc.padH) return (x, y) => sc.meshH(x, y);
  const pad = !sc.padNear || sc.padNear(x0, y0, x0 + CHUNK, y0 + CHUNK);
  return (x, y) => { const b = sc.bedH(x, y); return b < 0 || inBounds(x, y) ? b : b <= 0 ? 0 : pad ? sc.padH(x, y, b) : b; };
}

// (a village collider seen from beyond the seam: its x keys moved)
function shiftX(c, dx) {
  const o = { ...c };
  for (const k of ['x', 'x0', 'x1']) if (o[k] !== undefined) o[k] += dx;
  if (c.obb) o.obb = { ...c.obb, x: c.obb.x + dx };
  return o;
}
