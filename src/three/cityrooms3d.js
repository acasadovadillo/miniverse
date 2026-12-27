// The inside of the city's shops the player is by (cityshops.js says which; cityrooms.js, what is in them): their front with a real window and a
// door that opens, the floor, the walls and the ceiling in one mesh with the pictures of the houses (city3d.js), and their furniture,
// the same as anyone builds, joined by its material. A shop is made in one go, one a frame, and then its front is taken from the house's.
// In a shop's own axes: x along the front from its left, y up from its floor, z out to the street (in: negative).
import * as THREE from 'three';
import { CITY } from '../world/city.js';
import { getModel, modelMat } from './models.js';
import { Builder } from './geo.js';
import { Build } from './city3d.js';
import { L, FRONT, frontLayer, windowLayer } from '../citylook.js';
import { roomOf, fitOf, doorSpan, windowSpans, yawOf } from '../cityrooms.js';

const T = 0.2, SWING = 1.5, KEPT = 6;   // m: how thick the front is; how far its door opens; how many are kept made, to come back to
let LAMP = null;
// The shell of a shop: { geometry, leaf (its door's) }
function shell(o) {
  const B = new Build(), H = o.top - o.f, W = o.w, D = o.d, F = fitOf(o), s = o.bay, N = o.n % 977, y1 = FRONT.lintel * H, yf = FRONT.foot * H;
  const q = (a, b, c, d, n, uv, lay) => B.quad(a, b, c, d, n, uv, [lay, 1, N, 0]);
  // (the front: the same picture the house has there, less the glass of its window and its door; and its back, plastered)
  const front = (x0, x1, y0, yt, X, lay) => {
    if (x1 - x0 < 0.005 || yt - y0 < 0.005) return;
    B.tint('#ffffff'); q([x0, y0, 0], [x1, y0, 0], [x1, yt, 0], [x0, yt, 0], [0, 0, 1], [(x0 - X) / s, y0 / H, (x1 - X) / s, yt / H], lay);
    B.tint(F.wall); q([x1, y0, -T], [x0, y0, -T], [x0, yt, -T], [x1, yt, -T], [0, 0, -1], [0, 0, (x1 - x0) / 4, (yt - y0) / 4], L.paint);
  };
  // (the sides of a hole, as deep as the front)
  const reveal = (x0, x1, y0, yt, sill) => {
    B.tint('#5a4636'); const l = L.paint;
    q([x0, y0, 0], [x0, y0, -T], [x0, yt, -T], [x0, yt, 0], [1, 0, 0], [0, 0, T, 0.5], l); q([x1, y0, -T], [x1, y0, 0], [x1, yt, 0], [x1, yt, -T], [-1, 0, 0], [0, 0, T, 0.5], l);
    q([x0, yt, 0], [x0, yt, -T], [x1, yt, -T], [x1, yt, 0], [0, -1, 0], [0, 0, 0.5, T], l); if (sill) q([x0, y0, -T], [x0, y0, 0], [x1, y0, 0], [x1, y0, -T], [0, 1, 0], [0, 0, 0.5, T], l);
  };
  for (let e = 0; e < o.bays; e++) {
    const X = e * s, door = e === o.at, lay = door ? frontLayer(o.kind) : windowLayer(o.kind), a = X + s * (door ? FRONT.A : 8 / 128), b = X + s * (door ? FRONT.B : 120 / 128), c = X + s * FRONT.C, d = X + s * FRONT.D;
    front(X, X + s, y1, H, X, lay); front(X, a, 0, y1, X, lay); front(a, b, 0, yf, X, lay); reveal(a, b, yf, y1, true);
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
  const P = new Builder(), w = doorSpan(o)[1] - doorSpan(o)[0] - 0.02, h = y1 - 0.02, bar = (x0, x1, ya, yb) => P.box(-x1, ya, -0.045, -x0, yb, 0);
  bar(0, 0.09, 0.01, h); bar(w - 0.09, w, 0.01, h); bar(0.09, w - 0.09, h - 0.1, h); bar(0.09, w - 0.09, 0.01, 0.26);
  const G = new Builder(), pane = (B2, x0, x1, ya, yb, z) => B2.quad([x0, ya, z], [x1, ya, z], [x1, yb, z], [x0, yb, z], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  pane(G, -w + 0.09, -0.09, 0.26, h - 0.1, -0.02);
  const K = new Builder(); K.box(-w + 0.03, 0.95, 0, -w + 0.06, 1.2, 0.05); K.box(-w + 0.03, 0.95, -0.095, -w + 0.06, 1.2, -0.045);
  const Q = new Builder(); for (const [a, b] of windowSpans(o)) pane(Q, a, b, yf, y1, -T / 2);
  return { main: B.geometry(), wood: geo(P), pane: geo(G), knob: geo(K), glass: geo(Q), lamps: geo(Z), hinge: doorSpan(o)[1] - 0.01 };
}
const geo = B => B.geometry ? B.geometry() : B.build();

export class RoomsView {
  constructor(view, parent) { this.view = view; this.parent = parent; this.made = new Map(); this.lights = []; this.ms = 0; }
  // Each frame: those of cityrooms.js open, made and shown; openN: whose fronts the houses do not draw. → true if a shadow has changed
  update(game, rooms, mat, openN) {
    const list = rooms?.open || [];
    let made = 0, k = 0, changed = false;
    for (const o of list) {
      let g = this.made.get(o);
      if (!g) { if (made++ || !mat) continue; const t0 = performance.now(); g = this.make(o, mat); this.made.set(o, g); this.ms = performance.now() - t0; }
      if (!g.visible) { g.visible = true; g.updateMatrixWorld(true); changed = true; }
      o.drawn = true; g.seen = game.time;
      openN[k++] = o.n;
      this.swing(game, o, g);
    }
    while (k < openN.length) openN[k++] = -9;
    if (this.n !== list.length || changed) { this.n = list.length; this.lights = list.filter(o => o.drawn).map(o => this.made.get(o).light); }
    for (const [o, g] of this.made) if (g.visible && !list.includes(o)) { g.visible = false; o.drawn = false; changed = true; this.n = -1; }
    if (this.made.size > KEPT) for (const [o, g] of this.made) if (!g.visible) { this.drop(o, g); break; }
    return changed;
  }
  // Its door opens in as one comes up to it, and stays so while one is by it
  swing(game, o, g) {
    const p = game.player, dx = p.x - g.at[0], dy = p.y - g.at[1], want = dx * dx + dy * dy < (g.open ? 9 : 4.5) ? 1 : 0;
    if (want !== g.open) { g.open = want; if (want) game.city.rooms.bell?.(o); }
    if (g.ang === want) return;
    const dt = Math.min(0.1, Math.max(0.001, game.time - (g.t || game.time))); g.t = game.time;
    g.ang += Math.sign(want - g.ang) * Math.min(Math.abs(want - g.ang), dt * 2.2 || 0.03);
    if (Math.abs(g.ang - want) < 1e-3) { g.ang = want; g.t = 0; }
    g.leaf.rotation.y = SWING * (1 - Math.cos(g.ang * Math.PI)) / 2; g.leaf.updateMatrix(); g.leaf.updateMatrixWorld(true);
  }
  make(o, mat) {
    const S = shell(o), g = new THREE.Group(), M = (geometry, m, to = g, cast = true) => { const q = new THREE.Mesh(geometry, m); q.castShadow = cast; q.receiveShadow = true; q.matrixAutoUpdate = false; to.add(q); return q; };
    g.position.set(CITY.x + o.x, o.f, CITY.y + o.y); g.rotation.y = yawOf(o); g.updateMatrix(); g.matrixAutoUpdate = false;
    M(S.main, mat); M(S.glass, modelMat('shopGlass'), g, false); M(S.lamps, (LAMP ||= new THREE.MeshBasicMaterial({ color: '#fff6e4' })), g, false);
    const leaf = g.leaf = new THREE.Group(); leaf.matrixAutoUpdate = false; leaf.position.set(S.hinge, 0, -T + 0.06); leaf.updateMatrix(); g.add(leaf);
    M(S.wood, modelMat('dark'), leaf); M(S.pane, modelMat('shopGlass'), leaf, false); M(S.knob, modelMat('brass'), leaf, false);
    // (the furniture, joined by its material)
    const by = new Map();
    for (const it of roomOf(o).items) {
      const m = getModel(it.id);
      if (!m) continue;
      for (const [key, B] of m.parts) { let A = by.get(key); if (!A) by.set(key, (A = new Builder())); A.add(B.transformed(it.s, 0, -it.q, it.a)); }
      for (const e of m.extras) { const c = e.clone(), cs = Math.cos(it.a), sn = Math.sin(it.a), p = e.position; c.position.set(it.s + p.x * cs + p.z * sn, p.y, -it.q - p.x * sn + p.z * cs); c.rotation.y += it.a; g.add(c); }
    }
    for (const [key, B] of by) if (!B.empty) M(geo(B), modelMat(key));
    const c = Math.cos(yawOf(o)), n = Math.sin(yawOf(o)), x = o.w / 2, z = -o.d * 0.5;
    g.light = { x: g.position.x + x * c + z * n, y: o.top - 0.45, z: g.position.z - x * n + z * c, color: '#fff0d6', range: Math.max(7, o.d + 2), intensity: 4.4 };
    g.at = [CITY.x + o.x + o.ux * (doorSpan(o)[0] + doorSpan(o)[1]) / 2, CITY.y + o.y + o.uy * (doorSpan(o)[0] + doorSpan(o)[1]) / 2]; g.ang = 0; g.open = 0;
    this.parent.add(g); g.updateMatrixWorld(true);
    return g;
  }
  drop(o, g) { this.parent.remove(g); g.traverse(q => { if (q.isMesh && !q.userData.shared) q.geometry.dispose(); }); o.drawn = false; this.made.delete(o); }
  clear() { for (const [o, g] of [...this.made]) this.drop(o, g); this.lights = []; this.n = -1; }
}
