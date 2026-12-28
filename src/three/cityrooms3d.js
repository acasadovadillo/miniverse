// The inside of the city's shops the player is by (cityshops.js says which; cityrooms.js, what is in them): their front with a real window and a
// door that opens, the floor, the walls and the ceiling in one mesh with the pictures of the houses (city3d.js), and their furniture,
// the same as anyone builds, joined by its material. A shop is made in one go, one a frame, and then its front is taken from the house's.
// In a shop's own axes: x along the front from its left, y up from its floor, z out to the street (in: negative).
import * as THREE from 'three';
import { CITY } from '../world/city.js';
import { getModel, modelMat } from './models.js';
import { Builder } from './geo.js';
import { Build } from './city3d.js';
import { L, FRONT, GATE, frontLayer, windowLayer, lookOf } from '../citylook.js';
import { grandShell, stained, dayGlass } from './citygrand3d.js';
import { Showroom } from './showroom3d.js';
import { homeShell, upperShell, doorSkin, SKIN, JAMB } from './homes3d.js';
import { flightOf, upperOf } from '../homes.js';
import { setFloors } from './terrain.js';
import { roomOf, fitOf, doorSpan, windowSpans, yawOf, flatRoom } from '../cityrooms.js';

const NONE = [], T = 0.2, SWING = 1.5, KEPT = 6;   // m: how thick the front is; how far its door opens; how many are kept made, to come back to
let LAMP = null;
// The shell of a shop: { geometry, leaf (its door's) }
function shell(o) {
  const B = new Build(), H = o.top - o.f, W = o.w, D = o.d, F = fitOf(o), s = o.bay, look = lookOf(o.h), N = look.seed, paint = look.tint0 ?? look.tint, y1 = (o.gate ? o.gate.top : FRONT.lintel) * H, yf = FRONT.foot * H;
  const q = (a, b, c, d, n, uv, lay) => B.quad(a, b, c, d, n, uv, [lay, 1, N, 0]);
  // (the front: the same picture the house has there, less its door, so that nothing changes as one comes up to it: one sees out through the
  // glass, and not in; and its back, plastered. face: 1 the side of the street, 2 the inside, 3 both)
  const front = (x0, x1, y0, yt, X, lay, face = 3) => {
    if (x1 - x0 < 0.005 || yt - y0 < 0.005) return;
    if (face & 1) { B.tint(paint); q([x0, y0, 0], [x1, y0, 0], [x1, yt, 0], [x0, yt, 0], [0, 0, 1], [(x0 - X) / s, y0 / H, (x1 - X) / s, yt / H], lay); }
    if (!(face & 2)) return;
    B.tint(F.wall); q([x1, y0, -T], [x0, y0, -T], [x0, yt, -T], [x1, yt, -T], [0, 0, -1], [0, 0, (x1 - x0) / 4, (yt - y0) / 4], L.paint);
  };
  // (the sides of a hole, as deep as the front)
  const reveal = (x0, x1, y0, yt, sill) => {
    B.tint('#5a4636'); const l = L.paint;
    q([x0, y0, 0], [x0, y0, -T], [x0, yt, -T], [x0, yt, 0], [1, 0, 0], [0, 0, T, 0.5], l); q([x1, y0, -T], [x1, y0, 0], [x1, yt, 0], [x1, yt, -T], [-1, 0, 0], [0, 0, T, 0.5], l);
    q([x0, yt, 0], [x0, yt, -T], [x1, yt, -T], [x1, yt, 0], [0, -1, 0], [0, 0, 0.5, T], l); if (sill) q([x0, y0, -T], [x0, y0, 0], [x1, y0, 0], [x1, y0, -T], [0, 1, 0], [0, 0, 0.5, T], l);
  };
  for (let e = 0; e < o.bays; e++) {
    const X = e * s, door = e === o.at, lay = o.layer ?? (door ? frontLayer(o.kind) : windowLayer(o.kind)), a = X + s * (door ? FRONT.A : 8 / 128), b = X + s * (door ? FRONT.B : 120 / 128), c = X + s * (o.gate || FRONT).C, d = X + s * (o.gate || FRONT).D;
    if (o.gate && !door) { front(X, X + s, 0, H, X, lay); continue; }   // (beside a workshop's gate: shut)
    if (door && o.gate !== GATE.works) front(d - JAMB, d, 0, y1, X, lay);
    if (o.gate) { front(X, X + s, y1, H, X, lay); front(X, c, 0, y1, X, lay); front(d, X + s, 0, y1, X, lay); reveal(c, d, 0, y1, false); continue; }
    front(X, X + s, y1, H, X, lay); front(X, a, 0, y1, X, lay); front(a, b, 0, yf, X, lay); front(a, b, yf, y1, X, lay, 1); reveal(a, b, yf, y1, true);
    if (door) { front(b, c, 0, y1, X, lay); front(d, X + s, 0, y1, X, lay); reveal(c, d, 0, y1, false); } else front(b, X + s, 0, y1, X, lay);
  }
  // (inside: the floor, out to the street through the door; the walls with their skirting; the ceiling)
  const [fl, tint] = F.floor, fk = fl === 'tile' ? 1.6 : 2.4;
  B.tint(tint); q([0, 0, 0], [W, 0, 0], [W, 0, -D], [0, 0, -D], [0, 1, 0], [0, 0, W / fk, D / fk], L[fl]);
  const wall = (a, b, n, len) => {
    B.tint(F.wall); q([a[0], 0.12, a[1]], [b[0], 0.12, b[1]], [b[0], H, b[1]], [a[0], H, a[1]], n, [0, 0, len / 4, H / 4], L.paint);
    B.tint('#8a7a66'); q([a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], 0.12, b[1]], [a[0], 0.12, a[1]], n, [0, 0, len / 4, 0.03], L.paint);
  };
  wall([0.1, 0], [0.1, -D], [1, 0, 0], D); wall([W - 0.1, -D], [W - 0.1, 0], [-1, 0, 0], D); wall([0.1, -D + 0.05], [W - 0.1, -D + 0.05], [0, 0, 1], W);
  B.tint('#f3f1ea'); q([0, H - 0.01, -D], [W, H - 0.01, -D], [W, H - 0.01, 0], [0, H - 0.01, 0], [0, -1, 0], [0, 0, W / 4, D / 4], L.paint);
  // (the lamps in the ceiling)
  const Z = new Builder(); for (let z = 1.6; z < D - 0.8; z += 2.4) for (let x = W / (o.bays * 2); x < W; x += W / o.bays) Z.box(x - 0.55, H - 0.06, -z - 0.09, x + 0.55, H - 0.02, -z + 0.09, { skip: 'py' });
  // (its door, from its hinge at x 0 to the left: a frame and a glass)
  const P = new Builder(), w = doorSpan(o)[1] - doorSpan(o)[0] - JAMB - 0.005, h = y1 - 0.02, bar = (x0, x1, ya, yb) => P.box(-x1, ya, -0.045, -x0, yb, 0);
  bar(0, 0.09, 0.01, h); bar(w - 0.09, w, 0.01, h); bar(0.09, w - 0.09, h - 0.1, h); bar(0.09, w - 0.09, 0.01, 0.26);
  const G = new Builder(), pane = (B2, x0, x1, ya, yb, z) => B2.quad([x0, ya, z], [x1, ya, z], [x1, yb, z], [x0, yb, z], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  pane(G, -w + 0.09, -0.09, 0.26, h - 0.1, -0.02);
  const K = new Builder(); K.box(-w + 0.03, 0.95, -0.095, -w + 0.06, 1.2, -0.045);
  const Q = new Builder(); for (const [a, b] of windowSpans(o)) pane(Q, a, b, yf, y1, -T / 2);
  const [e0, e1] = doorSpan(o), roll = o.gate === GATE.works, hinge = roll ? e0 : e1 - JAMB, skin = doorSkin(new Build(), e0, roll ? e1 : hinge, y1, hinge, o.at * s, s, H, o.layer ?? frontLayer(o.kind), paint, N);
  if (roll) { const R = new Builder(); R.box(0, 0, -0.03, e1 - e0, y1, 0); return { main: B.geometry(), wood: geo(R), knob: null, pane: null, skin, roll: y1, glass: geo(Q), lamps: geo(Z), hinge }; }
  return { main: B.geometry(), wood: geo(P), pane: geo(G), knob: geo(K), skin, glass: geo(Q), lamps: geo(Z), hinge };
}
const geo = B => B.geometry ? B.geometry() : B.build();

// A flat: its floor, its walls (the front with its windows, those between its rooms with their ways through), its ceiling and its door.
// From its own floor up; the house's front, outside, is seen from out there only
function flatShell(P) {
  const B = new Build(), H = 2.98, W = P.w, D = P.d, R = flatRoom(P), q = (a, b, c, d, n, uv, lay) => B.quad(a, b, c, d, n, uv, [lay, 1, 7, 0]), wall = '#efeae0', wood = '#6a4c34';
  const ps = L.paint, t4 = v => v / 4;
  B.tint('#e2c49c'); q([0, 0, 0], [W, 0, 0], [W, 0, -D], [0, 0, -D], [0, 1, 0], [0, 0, W / 2.4, D / 2.4], L.planks);
  B.tint('#f6f4ee'); q([0, H, -D], [W, H, -D], [W, H, 0], [0, H, 0], [0, -1, 0], [0, 0, W / 4, D / 4], ps);
  // (a face of wall from (x0, z0) to (x1, z1), as it is seen, from its left; and its skirting)
  const face = (x0, z0, x1, z1, y0, y1, tint = wall) => { const l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.01) return; const n = [-(z1 - z0) / l, 0, (x1 - x0) / l]; B.tint(tint); q([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], n, [0, t4(y0), t4(l), t4(y1)], ps); if (y0 === 0 && y1 > 0.5) { B.tint('#cfc4b2'); const e = 0.012; q([x0 + n[0] * e, 0, z0 + n[2] * e], [x1 + n[0] * e, 0, z1 + n[2] * e], [x1 + n[0] * e, 0.09, z1 + n[2] * e], [x0 + n[0] * e, 0.09, z0 + n[2] * e], n, [0, 0, t4(l), 0.03], ps); } };
  face(0.1, 0, 0.1, -D, 0, H); face(W - 0.1, -D, W - 0.1, 0, 0, H); face(0.1, -D + 0.1, W - 0.1, -D + 0.1, 0, H);
  // (the front, seen from inside: its left is the greater x)
  let x = W; const Z = -T;
  for (const [a, b, y0, y1] of [...R.wins].reverse()) {
    face(x, Z, b, Z, 0, H); face(b, Z, a, Z, 0, y0); face(b, Z, a, Z, y1, H); x = a;
    B.tint(wood); q([a, y0, 0.02], [a, y0, Z], [a, y1, Z], [a, y1, 0.02], [1, 0, 0], [0, 0, 0.1, 0.5], ps); q([b, y0, Z], [b, y0, 0.02], [b, y1, 0.02], [b, y1, Z], [-1, 0, 0], [0, 0, 0.1, 0.5], ps);
    q([a, y1, 0.02], [a, y1, Z], [b, y1, Z], [b, y1, 0.02], [0, -1, 0], [0, 0, 0.5, 0.1], ps); q([a, y0, Z], [a, y0, 0.02], [b, y0, 0.02], [b, y0, Z], [0, 1, 0], [0, 0, 0.5, 0.1], ps);
  }
  face(x, Z, 0, Z, 0, H);
  const slab = (x0, z0, x1, z1, y0, y1) => { face(x0, z1, x1, z1, y0, y1); face(x1, z0, x0, z0, y0, y1); face(x1, z1, x1, z0, y0, y1); face(x0, z0, x0, z1, y0, y1); };
  for (const [a, b, c, d] of R.walls) slab(Math.min(a, c) - (a === c ? 0.06 : 0), -Math.max(b, d) - (a === c ? 0 : 0.06), Math.max(a, c) + (a === c ? 0.06 : 0), -Math.min(b, d) + (a === c ? 0 : 0.06), 0, H);
  for (const [a, b, c, d] of R.ways) { slab(a - 0.06, -d, c + 0.06, -b, 2.1, H); B.tint(wall); q([a - 0.06, 2.1, -d], [c + 0.06, 2.1, -d], [c + 0.06, 2.1, -b], [a - 0.06, 2.1, -b], [0, -1, 0], [0, 0, 0.1, 0.3], ps); }
  // (the windows' frames and glass; its door, shut, with its frame and its knob)
  const F = new Builder(), G = new Builder(), K = new Builder(), Q = new Builder(), bar = (x0, x1, y0, y1) => F.box(x0, y0, -0.13, x1, y1, -0.08);
  for (const [a, b, y0, y1] of R.wins) { const m = (a + b) / 2; bar(a, a + 0.06, y0, y1); bar(b - 0.06, b, y0, y1); bar(m - 0.05, m + 0.05, y0, y1); bar(a, b, y0, y0 + 0.07); bar(a, b, y1 - 0.06, y1); G.quad([a, y0, -0.1], [b, y0, -0.1], [b, y1, -0.1], [a, y1, -0.1], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); }
  const z = -R.exit[1]; Q.box(0.1, 0, z - 0.46, 0.145, 2.06, z + 0.46); for (const [e, f, g, h] of [[-0.54, -0.46, 0, 2.14], [0.46, 0.54, 0, 2.14], [-0.46, 0.46, 2.06, 2.14]]) Q.box(0.1, g, z + e, 0.17, h, z + f);
  for (const [y0, y1] of [[0.18, 0.92], [1.08, 1.9]]) for (const c of [-0.21, 0.21]) Q.box(0.145, y0, z + c - 0.15, 0.16, y1, z + c + 0.15);
  K.box(0.145, 1, z + 0.36, 0.2, 1.06, z + 0.42);
  return { main: B.geometry(), frame: geo(F), glass: geo(G), door: geo(Q), knob: geo(K) };
}

export class RoomsView {
  constructor(view, parent) { this.view = view; this.parent = parent; this.made = new Map(); this.lights = []; this.ms = 0; }
  // Each frame: those of cityrooms.js open, made and shown; openN: whose fronts the houses do not draw. → true if a shadow has changed
  update(game, rooms, mat, openN) {
    const list = rooms?.flats.up ? NONE : rooms?.open || NONE, U = rooms?.flats.up || null, p = game.player, here = rooms?.here;
    const on = here?.home && p ? rooms.homeUp(p.x, p.y, p.z || 0)?.[0] || 0 : 0;   // (which floor of a home one is on)
    let made = 0, k = 0, changed = false;
    if (this.up !== U) { if (this.flat) { this.parent.remove(this.flat); this.flat.traverse(q => q.geometry?.dispose()); this.flat = null; } this.up = U; if (U && mat) { this.flat = this.makeFlat(U, mat); this.lights = this.flat.lights; } else this.n = -1; changed = true; }
    if (U && !this.flat && mat) this.up = null;
    for (const o of list) {
      let g = this.made.get(o);
      if (!g) { if (made++ || !mat) continue; const t0 = performance.now(); g = this.make(o, mat); this.made.set(o, g); this.ms = performance.now() - t0; }
      if (!g.visible) { g.visible = true; g.updateMatrixWorld(true); changed = true; }
      if (g.more?.next().done) { g.more = null; changed = true; }
      if (g.show?.update(game)) changed = true;   // (the cars on show at the dealer's)
      o.drawn = true; g.seen = game.time;
      openN[k++] = o.n;
      this.swing(game, o, g);
      // (the floors over a home's: the one one is on and those next to it, one at a time, as its door is opened)
      const top = o.home && (o === here || o.door) && flightOf(o) ? o.up - 1 : 0, cur = o === here ? on : 0;
      for (let n = 1; n <= top; n++) if (Math.abs(n - cur) < 2 && !g.ups[n] && !made++ && mat) { g.ups[n] = this.makeUpper({ P: upperOf(o, n), n }, mat); changed = true; }
      for (const [n, u] of g.ups.entries()) if (u) { const see = n <= top && Math.abs(n - cur) < 2; if (u.visible !== see) { u.visible = see; changed = true; } if (see && u.more?.next().done) { u.more = null; changed = true; } }
    }
    while (k < openN.length) openN[k++] = -9;
    setFloors(list, CITY);   // (the ground is not seen inside the homes: on a slope it would come up through their floors)
    if (!U && (this.n !== list.length || this.on !== on || changed)) { this.n = list.length; this.on = on; this.lights = list.filter(o => o.drawn).flatMap(o => { const g = this.made.get(o); return ((o === here && on && g.ups[on]) || g).lights; }); }
    dayGlass(this.view.night || 0);
    for (const [o, g] of this.made) if (g.visible && !list.includes(o)) { g.visible = false; for (const u of g.ups) if (u) u.visible = false; o.drawn = false; changed = true; this.n = -1; }
    if (this.made.size > KEPT) for (const [o, g] of this.made) if (!g.visible) { this.drop(o, g); break; }
    return changed;
  }
  // Its door opens in as one comes up to it, and stays so while one is by it
  swing(game, o, g) {
    const p = game.player, dx = p.x - g.at[0], dy = p.y - g.at[1], want = o.home ? (o.door ? 1 : 0) : dx * dx + dy * dy < (g.open ? 9 : 4.5) * (o.own?.axis ? 6 : o.grand ? 2 : 1) ? 1 : 0;   // (the co-cathedral's, of solid wood, from further: the camera behind one goes through it)
    if (want !== g.open) { g.open = want; if (want) game.city.rooms.bell?.(o); }
    if (g.ang === want) return;
    const dt = Math.min(0.1, Math.max(0.001, game.time - (g.t || game.time))); g.t = game.time;
    g.ang += Math.sign(want - g.ang) * Math.min(Math.abs(want - g.ang), dt * 2.2 || 0.03);
    if (Math.abs(g.ang - want) < 1e-3) { g.ang = want; g.t = 0; }
    for (const l of g.leaves) if (l.userData.roll) { const k = 1 - 0.95 * (1 - Math.cos(g.ang * Math.PI)) / 2; l.scale.y = k; l.position.y = l.userData.roll * (1 - k); l.updateMatrix(); l.updateMatrixWorld(true); } else { l.rotation.y = l.userData.sign * SWING * (1 - Math.cos(g.ang * Math.PI)) / 2; l.updateMatrix(); l.updateMatrixWorld(true); }
  }
  make(o, mat) {
    const S = o.grand ? grandShell(o) : o.home ? homeShell(o, roomOf(o)) : shell(o), g = new THREE.Group(), M = (geometry, m, to = g, cast = true) => { const q = new THREE.Mesh(geometry, m); q.castShadow = cast; q.receiveShadow = true; q.matrixAutoUpdate = false; to.add(q); return q; };
    g.position.set(CITY.x + o.x, o.f, CITY.y + o.y); g.rotation.y = yawOf(o); g.updateMatrix(); g.matrixAutoUpdate = false;
    M(S.main, mat); if (S.frame) M(S.frame, modelMat('dark'), g, false); if (S.steps) M(S.steps, modelMat('wood'), g, false); if (S.glass) M(S.glass, modelMat('shopGlass'), g, false); if (S.stained) M(S.stained, stained(), g, false); if (S.lamps) M(S.lamps, (LAMP ||= new THREE.MeshBasicMaterial({ color: '#fff6e4' })), g, false);
    // (its leaves: one, or a great building's two)
    g.ups = [];
    g.leaves = (S.leaves || [{ ...S, sign: 1 }]).map(l => {
      const leaf = new THREE.Group(); leaf.matrixAutoUpdate = false; leaf.userData.sign = l.skin ? -l.sign : l.sign; leaf.userData.roll = l.roll; leaf.position.set(l.hinge, 0, l.skin ? -SKIN : -(o.T || T) + (o.grand ? 0.12 : 0.06)); leaf.updateMatrix(); g.add(leaf);
      if (l.skin) M(l.skin, mat, leaf);
      M(l.wood, modelMat(o.home ? 'wood' : 'dark'), leaf); if (l.pane) M(l.pane, modelMat('shopGlass'), leaf, false); if (l.knob) M(l.knob, modelMat('brass'), leaf, false);
      return leaf;
    });
    // (a great building's furniture is put in little by little, frame by frame: the market's all at once took a tenth of a second)
    g.more = this.furnish(roomOf(o).items, g, M, o.home ? 2.5 : 5); if (!o.grand && !o.home) { for (const _ of g.more); g.more = null; }
    if (roomOf(o).cars) g.show = new Showroom(roomOf(o).cars, g);
    const c = Math.cos(yawOf(o)), n = Math.sin(yawOf(o)), x = o.w / 2, z = -o.d * 0.5;
    if (S.lights) g.lights = S.lights.map(([s, y, q, range, k]) => ({ x: g.position.x + s * c - q * n, y: o.f + y, z: g.position.z - s * n - q * c, color: '#fff0d6', range, intensity: k }));
    else g.lights = [{ x: g.position.x + x * c + z * n, y: o.top - 0.45, z: g.position.z - x * n + z * c, color: '#fff0d6', range: Math.max(7, o.d + 2), intensity: 4.4 }];
    g.at = [CITY.x + o.x + o.ux * (doorSpan(o)[0] + doorSpan(o)[1]) / 2, CITY.y + o.y + o.uy * (doorSpan(o)[0] + doorSpan(o)[1]) / 2]; g.ang = 0; g.open = 0;
    this.parent.add(g); g.updateMatrixWorld(true);
    return g;
  }
  // The furniture of a room, joined by its material; it stops every few milliseconds
  *furnish(items, g, M, SLICE) {
    const by = new Map();
    let t0 = performance.now();
    const late = () => performance.now() - t0 > SLICE;
    for (const it of items) {
      const m = getModel(it.id);
      if (!m) continue;
      for (const [key, B] of m.parts) { let A = by.get(key); if (!A) by.set(key, (A = new Builder())); A.add(B.transformed(it.s, it.y || 0, -it.q, it.a)); }
      for (const e of m.extras) { const c = e.clone(), cs = Math.cos(it.a), sn = Math.sin(it.a), p = e.position; c.position.set(it.s + p.x * cs + p.z * sn, p.y + (it.y || 0), -it.q - p.x * sn + p.z * cs); c.rotation.y += it.a; g.add(c); c.updateMatrixWorld(true); }
      if (late()) { yield; t0 = performance.now(); }
    }
    for (const [key, B] of by) if (!B.empty) { M(geo(B), modelMat(key)).updateMatrixWorld(true); if (late()) { yield; t0 = performance.now(); } }
  }
  makeFlat(U, mat) {
    const P = U.P, S = flatShell(P), g = new THREE.Group(), M = (geometry, m, cast = false) => { const q = new THREE.Mesh(geometry, m); q.castShadow = cast; q.receiveShadow = true; q.matrixAutoUpdate = false; g.add(q); };
    g.position.set(CITY.x + P.x, P.h.y + U.n * 3, CITY.y + P.y); g.rotation.y = yawOf(P); g.updateMatrix(); g.matrixAutoUpdate = false;
    M(S.main, mat); M(S.frame, modelMat('white')); M(S.glass, modelMat('shopGlass')); M(S.door, modelMat('wood')); M(S.knob, modelMat('brass'));
    const c = Math.cos(yawOf(P)), n = Math.sin(yawOf(P)), R = flatRoom(P), [w] = R.ways, at = (x, z, range) => ({ x: g.position.x + x * c + z * n, y: g.position.y + 2.7, z: g.position.z - x * n + z * c, color: '#fff0d6', range, intensity: 3 });
    g.lights = R.ways.length > 1 ? [at(w[0] / 2, -P.d / 2, 8), at((w[0] + P.w) / 2, -w[1] / 2, 6), at((w[0] + P.w) / 2, -P.d + 1.2, 4)] : [at(P.w / 2, -P.d * 0.4, 8), at((w[0] + P.w) / 2, -P.d + 1.1, 4)];
    this.parent.add(g); g.updateMatrixWorld(true);
    return g;
  }
  // A floor of a home, furnished
  makeUpper(U, mat) {
    const P = U.P, R = flatRoom(P), S = upperShell(P, R), g = new THREE.Group(), M = (geometry, m, to = g, cast = true) => { const q = new THREE.Mesh(geometry, m); q.castShadow = cast; q.receiveShadow = true; q.matrixAutoUpdate = false; to.add(q); return q; };
    g.position.set(CITY.x + P.x, P.h.y + U.n * 3, CITY.y + P.y); g.rotation.y = yawOf(P); g.updateMatrix(); g.matrixAutoUpdate = false;
    M(S.main, mat, g, false); M(S.frame, modelMat('dark'), g, false); M(S.steps, modelMat('wood'), g, false); if (S.glass) M(S.glass, modelMat('shopGlass'), g, false); M(S.lamps, (LAMP ||= new THREE.MeshBasicMaterial({ color: '#fff6e4' })), g, false);
    g.more = this.furnish(R.items, g, M, 2.5);   // (little by little)
    const c = Math.cos(yawOf(P)), n = Math.sin(yawOf(P));
    g.lights = S.pts.map(([x, q], i) => ({ x: g.position.x + x * c - q * n, y: g.position.y + 2.4, z: g.position.z - x * n - q * c, color: '#fff0d6', range: i ? 5.5 : 8, intensity: i ? 2.2 : 3.4 }));
    this.parent.add(g); g.updateMatrixWorld(true);
    return g;
  }
  drop(o, g) { g.show?.drop(); for (const u of [g, ...g.ups]) if (u) { this.parent.remove(u); u.traverse(q => { if (q.isMesh && !q.userData.shared) q.geometry.dispose(); }); } o.drawn = false; this.made.delete(o); }
  clear() { for (const [o, g] of [...this.made]) this.drop(o, g); if (this.flat) this.parent.remove(this.flat); this.flat = this.up = null; this.lights = []; this.n = -1; }
}
