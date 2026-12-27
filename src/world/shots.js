// What flying things (the arrows) hit: the shape of what is seen, not that of the walking collisions. A fence stops
// whoever walks with a box from side to side and down to the ground, but an arrow passes over it, and between its bars; a
// tree stops with its trunk, not with the crown (the leaves do not stop an arrow); a piece of furniture, with the pieces
// of its model.
//
// Each chunk gives its shapes (they are made once per chunk version: see shapesOf), all with their real height (that of
// the ground or of what is built underneath):
//   box:       { b: turned box of the plane (fit.js), with its heights y0 and y1 }
//   cylinder:  { c: [x, y], r, y0, y1 }                       (trunks and round posts)
//   ellipsoid: { e: [x, y, z], rx, ry }                      (rocks and bushes, rounded)
// and each one carries its bounding rectangle in the plane (x0, y0p, x1, y1p) to quickly discard what is not in the way.
import { PIECES } from '../pieces.js';
import { aabb, rayHits, placeBoxes, partsOf } from './fit.js';
import { broadDims, pineDims, palmDims, treeK, cactusK, torParts, greatR } from './treedims.js';
import { TOWER, BELL, poiModel } from './tower.js';
import { CHUNK } from './gen.js';
import { ihash } from '../util.js';
import { WALL_H, DOOR } from '../three/build3d.js';

const CACHE = new WeakMap();   // what belongs to each chunk (contentFor's object: it changes with the chunk)
const box = (b, y0, y1, out) => { b.y0 = y0; b.y1 = y1; out.push({ b, ...plan(b) }); };   // (b is always new: placeBoxes and aabb)
const plan = b => { const ex = Math.abs(b.ux) * b.hx + Math.abs(b.vx) * b.hy, ey = Math.abs(b.uy) * b.hx + Math.abs(b.vy) * b.hy; return { x0: b.x - ex, x1: b.x + ex, y0p: b.y - ey, y1p: b.y + ey }; };
const cyl = (x, y, r, y0, y1, out) => out.push({ c: [x, y], r, y0, y1, x0: x - r, x1: x + r, y0p: y - r, y1p: y + r });
const ell = (x, y, z, rx, ry, out) => out.push({ e: [x, y, z], rx, ry, x0: x - rx, x1: x + rx, y0p: y - rx, y1p: y + rx });
// An axis-aligned box, from (x0, y0) to (x1, y1) in the plane
const rect = (x0, y0, x1, y1, h0, h1, out) => box(aabb(x0, y0, x1, y1), h0, h1, out);

// The shapes of a chunk (data: what scene.contentFor gives). gy(x, y): the ground height
export function shapesOf(scene, data, gy) {
  let out = CACHE.get(data);
  if (out) return out;
  out = [];
  const lv = (tx, ty) => scene.levelAt?.(tx + 0.5, ty + 0.5, true) || 0;   // (what is built, at its tile's height: see world3d.js, LIFT)
  for (const o of data.objects) {
    if (o.placed && o.layer === 'placed') {
      const [tx, ty] = o.tile, L = lv(tx, ty), piece = PIECES[o.placed];
      if ((o.fence && !o.broken) || o.gate) post(scene, tx, ty, L, out);   // (broken: only its stump, below)
      if (o.broken) rect(tx + 0.44, ty + 0.44, tx + 0.56, ty + 0.56, L, L + 0.32, out);   // (broken: its stump, src/wreck.js)
      else if (o.fence) fence(o, tx, ty, L, out);
      else if (o.post) cyl(o.x, o.y, piece.r, L - 0.3, L + WALL_H, out);
      else if (o.gate) gate(scene, o, tx, ty, L, out);
      else if (o.door && !scene.doorClosed?.(tx, ty)) {   // (open: the lintel; the jambs and the closed one go with the walls)
        const X = o.door === 'x';
        rect(X ? tx : tx + 0.5 - 0.13, X ? ty + 0.5 - 0.13 : ty, X ? tx + 1 : tx + 0.5 + 0.13, X ? ty + 0.5 + 0.13 : ty + 1, L + DOOR.y1, L + WALL_H, out);
      } else if (o.tower) { tower(o.tower, L, out); rect(o.x - 3.5, o.y - 3.5, o.x + 3.5, o.y + 3.5, L - 3, L + 0.03, out); }
      else if (!piece) for (const b of placeBoxes(partsOf(o.model || o.placed), o.x, o.y, o.yaw ?? 0)) box(b, L + b.y0, L + b.y1, out);   // the furniture, piece by piece
    } else if (o.kind && !o.flower) nature(o, gy(o.x, o.y), out);
    else if (o.decor) { if (!/^(crop|tilled):/.test(o.decor)) for (const b of placeBoxes(partsOf(o.decor), o.x, o.y, o.yaw || 0)) box(b, (o.z || 0) + b.y0, (o.z || 0) + b.y1, out); }   // (what a place of now has: explore.js)
    else if (o.wild) wild(o, gy(o.x, o.y), out);
    else if (o.poi) poi(o.poi, out);
    else if (o.treasure) for (const b of placeBoxes(partsOf(`treasure:${o.open ? 1 : 0}`), o.x, o.y, o.yaw || 0)) box(b, (o.treasure.z || 0) + (o.up || 0) + b.y0, (o.treasure.z || 0) + (o.up || 0) + b.y1, out);
  }
  // The walls, the jambs, the closed doors and the hearth: what they take up when walking, from their floor to the top
  // of the wall
  for (const c of data.colliders) {
    if (!c.wall && !c.piece) continue;
    if (c.city) { box({ ...c.obb }, c.tall - 60, c.tall, out); continue; }   // (the city's: turned, as high as the house)
    const L = lv(Math.floor((c.x0 + c.x1) / 2), Math.floor((c.y0 + c.y1) / 2));
    rect(c.x0, c.y0, c.x1, c.y1, L, L + WALL_H, out);
  }
  CACHE.set(data, out);
  return out;
}

// Under the raised fence on a slope, the stone footing of its post, down to the earth (like three/world3d.js, its
// foundations; the walls and the floors have them for the whole tile, and for the arrow that tile is ground at its
// height: see archery.js, ground)
function post(scene, tx, ty, L, out) {
  if (L <= 0.02 || !scene.groundRaw || scene.at?.('floor', tx, ty)) return;
  const g0 = Math.min(scene.groundRaw(tx, ty), scene.groundRaw(tx + 1, ty), scene.groundRaw(tx, ty + 1), scene.groundRaw(tx + 1, ty + 1)) - 0.25;
  if (L - g0 >= 0.28) rect(tx + 0.36, ty + 0.36, tx + 0.64, ty + 0.64, g0, L, out);
}
// The fence: the post and, toward each neighbour, its two bars (like three/build3d.js, fenceTile); the stone one, solid
function fence(o, tx, ty, L, out) {
  const cx = tx + 0.5, cy = ty + 0.5, m = o.mask || 0, stone = o.placed === 'valla_piedra';
  const arms = [[1, 1, 0, 0], [2, -1, 0, 1], [4, 0, 1, 2], [8, 0, -1, 3]].filter(([bit]) => m & bit).map(([bit, dx, dy, i]) => [bit, dx * (o.reach?.[i] ?? 0.5) / 0.5, dy * (o.reach?.[i] ?? 0.5) / 0.5]);   // (towards a wall, longer: o.reach, world/scenes.js)
  if (stone) {
    rect(cx - 0.2, cy - 0.2, cx + 0.2, cy + 0.2, L, L + 0.8, out);
    for (const [, dx, dy] of arms) {
      if (dx) rect(Math.min(cx, cx + dx * 0.5), cy - 0.15, Math.max(cx, cx + dx * 0.5), cy + 0.15, L, L + 0.62, out);
      else rect(cx - 0.15, Math.min(cy, cy + dy * 0.5), cx + 0.15, Math.max(cy, cy + dy * 0.5), L, L + 0.62, out);
    }
    return;
  }
  rect(cx - 0.06, cy - 0.06, cx + 0.06, cy + 0.06, L, L + 0.96, out);
  for (const [, dx, dy] of arms) for (const h of [0.36, 0.72]) {
    if (dx) rect(Math.min(cx, cx + dx * 0.5), cy - 0.09, Math.max(cx, cx + dx * 0.5), cy + 0.09, L + h, L + h + 0.1, out);
    else rect(cx - 0.09, Math.min(cy, cy + dy * 0.5), cx + 0.09, Math.max(cy, cy + dy * 0.5), L + h, L + h + 0.1, out);
  }
}
// The fence gate: its two posts and, closed, the leaf (open it turns: only the posts)
function gate(scene, o, tx, ty, L, out) {
  const X = o.door === 'x', cx = tx + 0.5, cy = ty + 0.5;
  for (const s of [-0.5, 0.5]) { const px = X ? cx + s : cx, py = X ? cy : cy + s; rect(px - 0.08, py - 0.08, px + 0.08, py + 0.08, L, L + 1.07, out); }
  if (scene.doorClosed?.(tx, ty)) rect(X ? tx : cx - 0.045, X ? cy - 0.045 : ty, X ? tx + 1 : cx + 0.045, X ? cy + 0.045 : ty + 1, L + 0.18, L + 0.92, out);
}
// Trees (the trunk), rocks and bushes, with the measurements they are drawn with up close (three/nature3d.js)
function nature(o, y, out) {
  const kind = o.kind, x = o.x, z = o.y;
  if (kind === 'oak' || kind === 'fruit' || kind === 'pear' || kind === 'cherry') { const { k, th, cy } = broadDims(o, y); cyl(x, z, 0.26 * k, y, y + th + (cy - y - th) * 0.5, out); }
  else if (kind === 'swampTree') { const k = treeK(o); cyl(x, z, 0.34 * k, y, y + 1.25 * k, out); }
  else if (kind === 'pine' || kind === 'snowPine') { const { k, trunk } = pineDims(o); cyl(x, z, 0.19 * k, y, y + trunk, out); }
  else if (kind === 'palm') { const { k, H } = palmDims(o); cyl(x, z, 0.2 * Math.sqrt(k), y, y + H * 0.45, out); }   // (the lower part, almost straight)
  else if (kind === 'cactus') { const k = cactusK(o); cyl(x, z, 0.2 * Math.sqrt(k), y, y + 2.2 * k, out); }
  else if (kind === 'rock' || kind === 'boulder' || kind === 'snowBoulder') {
    const h = ihash(Math.floor(x * 7), Math.floor(z * 7), 11), s = kind === 'rock' ? 0.3 + h * 0.14 : 0.8 + h * 0.2;
    ell(x, z, y + s * 0.12, s * 1.15, s * (kind === 'rock' ? 0.8 : 0.95), out);
  } else if (kind === 'bush') { const k = 1.1 + ihash(Math.floor(x * 7), Math.floor(z * 7), 11) * 0.35; ell(x, z, y + 0.4 * k, 0.5 * k, 0.42 * k, out); }
}
// The great trees (the trunk) and the tors (each of their stones)
function wild(o, y, out) {
  const k = o.k || 1;
  if (o.wild === 'tor' || o.wild === 'snowTor') for (const q of torParts(o)) ell(o.x + q.x, o.y + q.y, y + q.h, (q.sx + q.sz) / 2 * 0.9, q.sy * 0.85, out);
  else cyl(o.x, o.y, greatR({ kind: o.wild, k }), y - 0.5, y + (o.wild === 'greatPine' ? 9 : 4.5) * k, out);
}
// The places: the tower, its ring wall (inside one climbs; at the door, from its lintel up); the others, the pieces
// of their model
const DOOR_TOP = 2.2;   // (the top of the tower's door: see tower.js)
function tower(t, z, out) {
  if (t.bell) { for (let a = 0.16; a < Math.PI * 2 - 0.13; a += 0.12) cyl(t.x + Math.sin(a + (t.yaw || 0)) * 4.4, t.y + Math.cos(a + (t.yaw || 0)) * 4.4, 0.34, z, z + BELL.top, out); return; }
  const T = TOWER, rw = T.R - 0.22, H = t.h || T.H, yaw = t.yaw || 0;
  for (let a = 0; a < Math.PI * 2; a += 0.13) cyl(t.x + Math.sin(a + yaw) * rw, t.y + Math.cos(a + yaw) * rw, 0.26, a > T.door[0] && a < T.door[1] ? z + DOOR_TOP : z, z + H + T.parapet, out);
  cyl(t.x, t.y, T.r0, z, z + H, out);
}
function poi(p, out) {
  const z = p.z || 0;   // (its ground)
  if (p.kind === 'torre') return tower(p, z, out);
  if (p.kind === 'aldea') return;
  for (const b of placeBoxes(partsOf(poiModel(p)), p.x, p.y, 0)) box(b, z + b.y0, z + b.y1, out);
}
// What is in the village and does not go by chunks: the two trees of the garden and the stall, the board, the fountain,
// the mailbox, the street lamp…
const VILLAGE = new WeakMap();
const TALL = { stall: 2.3, stall2: 2.3, stall3: 2.3, board: 2, mailbox: 1.25, lamp: 2.6, sign: 1.6 };
// The plaza fountain's real shape (its sizes: FOUNT in three/fountain3d.js): the plinth and the basin up to the water,
// the coping round it (a ring of short posts), the baluster with the finial and the bowl
function fountain(x, y, y0, out) {
  cyl(x, y, 1.45, y0, y0 + 0.07, out);
  cyl(x, y, 1.38, y0, y0 + 0.44, out);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; cyl(x + Math.sin(a) * 1.22, y + Math.cos(a) * 1.22, 0.27, y0 + 0.44, y0 + 0.61, out); }
  cyl(x, y, 0.2, y0 + 0.44, y0 + 1.62, out);
  cyl(x, y, 0.66, y0 + 1.0, y0 + 1.3, out);
}
function villageShapes(village, gy) {
  let out = VILLAGE.get(village);
  if (out) return out;
  out = [];
  for (const o of village.objects) {
    if (o.nature) nature({ ...o, kind: o.nature }, gy(o.x, o.y), out);
    else if (o.model === 'fountain') fountain(o.x, o.y, gy(o.x, o.y), out);
    else if (TALL[o.model]) { const y = gy(o.x, o.y); if (o.fx) rect(o.fx[0], o.fy[0], o.fx[1], o.fy[1], y, y + TALL[o.model], out); else cyl(o.x, o.y, 0.22, y, y + TALL[o.model], out); }
  }
  VILLAGE.set(village, out);
  return out;
}

// Does something going from o ([x, height, y]) in direction d (of length 1) hit something before len? Returns the
// distance or null. What it already has inside on leaving does not count (it is coming out of there). gy(x, y): the
// ground height
export function shotHit(scene, o, d, len, gy) {
  const ex = o[0] + d[0] * len, ey = o[2] + d[2] * len;
  const bx0 = Math.min(o[0], ex), bx1 = Math.max(o[0], ex), by0 = Math.min(o[2], ey), by1 = Math.max(o[2], ey);
  const lists = [];
  if (scene.contentFor) {
    for (let cy = Math.floor(by0 / CHUNK); cy <= Math.floor(by1 / CHUNK); cy++) for (let cx = Math.floor(bx0 / CHUNK); cx <= Math.floor(bx1 / CHUNK); cx++) lists.push(shapesOf(scene, scene.contentFor(cx, cy), gy));
    if (scene.village) lists.push(villageShapes(scene.village, gy));
  }
  let best = null;
  for (const list of lists) for (const s of list) {
    if (s.x1 < bx0 || s.x0 > bx1 || s.y1p < by0 || s.y0p > by1) continue;
    const t = s.b ? rayHits(o, d, s.b) : s.c ? hitCyl(o, d, s) : hitEll(o, d, s);
    if (t !== null && t > 1e-6 && t <= len && (best === null || t < best)) best = t;
  }
  return best;
}
// A ray against a standing cylinder (from y0 to y1): the entry through the side, or through the top or the bottom
function hitCyl(o, d, s) {
  const px = o[0] - s.c[0], pz = o[2] - s.c[1], a = d[0] * d[0] + d[2] * d[2], b = px * d[0] + pz * d[2], c = px * px + pz * pz - s.r * s.r;
  let t0 = 0, t1 = Infinity;
  if (a < 1e-12) { if (c > 0) return null; }
  else {
    const disc = b * b - a * c;
    if (disc < 0) return null;
    const q = Math.sqrt(disc);
    t0 = Math.max(t0, (-b - q) / a); t1 = (-b + q) / a;
    if (t1 < 0) return null;
  }
  if (Math.abs(d[1]) < 1e-9) { if (o[1] < s.y0 || o[1] > s.y1) return null; }
  else { let u = (s.y0 - o[1]) / d[1], v = (s.y1 - o[1]) / d[1]; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); }
  return t0 <= t1 ? t0 : null;
}
// A ray against an ellipsoid (round in the plane, of radius rx, and of height ry)
function hitEll(o, d, s) {
  const px = (o[0] - s.e[0]) / s.rx, py = (o[1] - s.e[2]) / s.ry, pz = (o[2] - s.e[1]) / s.rx, dx = d[0] / s.rx, dy = d[1] / s.ry, dz = d[2] / s.rx;
  const a = dx * dx + dy * dy + dz * dz, b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - 1, disc = b * b - a * c;
  if (disc < 0) return null;
  const q = Math.sqrt(disc), t0 = (-b - q) / a, t1 = (-b + q) / a;
  return t1 < 0 ? null : Math.max(0, t0);
}
