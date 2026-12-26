// What is dug with the shovel, in 3D (see scenes.js, digH). Each dug tile, or one with piled earth, is a flat floor at its
// height and, toward each higher or lower neighbour, a vertical wall of earth. The walls reach exactly the edge
// of the next tile as the ground mesh draws it (the line between its two corners), so no
// cracks are left; the ground mesh (terrain.js) leaves a gap in the dug tiles. Between two touched tiles, the wall is
// put by the higher one. The earth carries the ground's earth photo (the detail one, in grey), in metres, and per vertex
// its colour: dark on top (the layer with roots), lighter and clayey going down and stony deep down, and darker at the
// bottom and in the corners, where less sky reaches; on the walls, slightly wavy horizontal streaks (in the shader, at
// world height: they match from one wall to another). With rain it gets wet like the ground and in winter what faces up
// catches some snow. Everything goes in world coordinates, in one mesh per ground block.
import * as THREE from 'three';
import { soilDetail, meanOf } from './textures.js';
import { WATER_Y } from '../world/planet.js';
import { PAL } from '../arte.js';
import { waterY } from '../world/rivers.js';

const S = 0.55;      // repetitions of the photo per metre (like terrain.js's ground detail)
const SKIRT = 0.35, SKIRT_IN = 0.12;   // each wall's shadow sheet: how far it extends past each end and how far it goes into the earth (see skirt)
const STEP = 0.25;
const DIRS = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
const REACH = [0.3, 0.7, 1.2, 1.8, 2.6, 3.6];   // (metres: how far each vertex's horizon is looked for, see skyOf)   // the steps of the dug heights (scenes.js, LV_STEP): the walls carry a vertex at each one
// The earth's colour by how far below the natural ground there it lies (metres; what is piled, above, is loose
// earth): the layer with roots, the earth, the clay and the stony one
// (what is piled, a little darker than the top layer: loose damp earth; the deepest, brown stone, not cement grey)
const STRATA = [[-0.5, '#6c5841'], [0, '#7a664d'], [0.18, '#665340'], [0.45, '#86704f'], [1.4, '#8c7352'], [2.6, '#7f6f57'], [5, '#6a5f50']]
  .map(([d, c]) => [d, new THREE.Color(c)]);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TMP = new THREE.Color();
// The bottom of the real water, as the ground paints it (ground.js: from the shore to the deep), in linear for the shader:
// the dug earth under water tends to that, with its grain
const linv = c => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };
const BED = { shallow: linv(PAL.agua.orilla), deep: linv(PAL.agua.profunda) };
// The (linear) colour of the earth at that depth, darkened by k
function soil(depth, k, out) {
  let i = 0;
  while (i < STRATA.length - 2 && depth > STRATA[i + 1][0]) i++;
  const [d0, c0] = STRATA[i], [d1, c1] = STRATA[i + 1];
  TMP.copy(c0).lerp(c1, ss(d0, d1, depth));
  // (the deep gets less sky: darker, a third at 5 m)
  const ao = k * (1 - 0.34 * ss(0.3, 5, depth));
  out.push(TMP.r * ao, TMP.g * ao, TMP.b * ao);
}

// A block's dug mesh. list: [[tx, ty, height]] (the block's tiles); x0, z0: the block's corner and
// n, the number of vertices per side of its heights H (the natural ground's, already levelled); digH(tx, ty): the height of
// any touched tile (or null); wetAt(tx, ty): whether a dug tile has water (scenes.js, reflood). Returns
// { geo, shadow } (the one seen and the one that only casts shadow), or null if there is nothing.
// What touches the water (the bottom and the walls of what has filled, and those that go down to the real water or to the
// dug water next door) carries wet: under the water, the earth wet and a little greenish, like a river bed, and above, a
// damp strip (see digMaterial)
export function digGeometry(list, x0, z0, n, H, digH, wetAt = () => false) {
  const pos = [], nor = [], uv = [], col = [], idx = [], shade = [], sky = [], wet = [];
  let W = 0;   // (the wet value the vertices being made carry)
  // How much sky each vertex sees (from 0 to 1): in each of 8 directions (on a wall, those that go toward the air), the
  // highest the ground around rises (the horizon) and, from there, what is left of sky (1 − its sine), averaged. It goes
  // to the shader and dims only the sky and environment light (not the sun's or the torches'): at night, which is almost
  // all sky light, the bottom and the foot of a hole's walls stay dark and the edge light, and it reads as a hole;
  // by day, a narrow deep hole looks shadowy even if the sun is on one wall. dh: what is touched, once per tile
  const known = new Map(), dh = (tx, ty) => { const q = tx * 65536 + ty; let v = known.get(q); if (v === undefined) known.set(q, v = digH(tx, ty)); return v; };
  const hAt = (px, pz) => {
    const D = dh(Math.floor(px), Math.floor(pz));
    if (D !== null) return D;
    const u = Math.max(0, Math.min(n - 1.0001, px - x0)), v = Math.max(0, Math.min(n - 1.0001, pz - z0)), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const a = H[j * n + i], b = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
    return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
  };
  const skyOf = (x, y, z, nx, nz) => {
    let sum = 0, cnt = 0;
    for (const [dx, dz] of DIRS) {
      if ((nx || nz) && dx * nx + dz * nz < 0.1) continue;
      let m = 0;
      for (const st of REACH) m = Math.max(m, (hAt(x + dx * st + nx * 0.02, z + dz * st + nz * 0.02) - y) / st);
      sum += 1 - m / Math.hypot(1, m); cnt++;
    }
    return cnt ? sum / cnt : 1;
  };
  // The shadow: a hole's walls are sheets and the ground around casts no shadow (terrain.js). With the margin the
  // shadows need (bias), a sheet's starts a little apart from where it touches another: in each corner there was a
  // line of light from top to bottom, and another at the foot of the walls. For the shadow, behind each wall goes another
  // sheet, set SKIRT_IN into the earth (ox, oz: toward the earth), longer at the ends and deeper, and under the edge: a
  // separate mesh that only casts shadow and no longer touches anything that is seen
  const skirt = (ax, az, bx, bz, y0, y1, ox, oz) => {
    if (y1 <= y0) return;
    const L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L * SKIRT, dz = (bz - az) / L * SKIRT, mx = ox * SKIRT_IN, mz = oz * SKIRT_IN;
    const a = [ax - dx + mx, az - dz + mz], b = [bx + dx + mx, bz + dz + mz];
    shade.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y0, a[1], b[0], y1, b[1], a[0], y1, a[1]);
  };
  const corner = (x, z) => H[(z - z0) * n + (x - x0)];
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), C = new THREE.Vector3();
  // A quad (a, b, c, d in order around) with its normal; the faces, turned to face it
  // A loose vertex (returns its number) and a triangle, turned to face (nx, ny, nz); those with no area, out
  const vert = (x, y, z, u, w, d, k, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, w); soil(d, k, col); sky.push(skyOf(x, y, z, nx, nz)); wet.push(W); return pos.length / 3 - 1; };
  const tri = (a, b, c, nx, ny, nz) => {
    const p = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], [A, B, Cc] = [p(a), p(b), p(c)];
    P.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); Q.set(Cc[0] - A[0], Cc[1] - A[1], Cc[2] - A[2]); C.crossVectors(P, Q);
    if (C.lengthSq() < 1e-12) return;
    if (C.x * nx + C.y * ny + C.z * nz >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };
  const quad = (v, nx, ny, nz) => {
    const o = pos.length / 3;
    for (const [x, y, z, u, w, d, k] of v) { pos.push(x, y, z); nor.push(nx, ny, nz); uv.push(u, w); soil(d, k, col); sky.push(skyOf(x, y, z, 0, 0)); wet.push(W); }
    P.set(v[1][0] - v[0][0], v[1][1] - v[0][1], v[1][2] - v[0][2]); Q.set(v[2][0] - v[0][0], v[2][1] - v[0][1], v[2][2] - v[0][2]);
    C.crossVectors(P, Q);
    // (if it is nearly flat on one side, the other triangle says which way it faces)
    if (C.lengthSq() < 1e-10) { P.set(v[3][0] - v[0][0], v[3][1] - v[0][1], v[3][2] - v[0][2]); C.crossVectors(Q, P); }
    if (C.x * nx + C.y * ny + C.z * nz >= 0) idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    else idx.push(o, o + 2, o + 1, o, o + 3, o + 2);
  };
  // A vertical wall along the edge from A to B (in plan), from the bottom line (yA0 at A, yB0 at B) to the top one
  // (yA1, yB1), facing (nx, nz); eA, eB: the natural ground at each end (for the colour). Each end is a column of
  // vertices at each STEP (the dug heights always go to those steps): so two walls that
  // meet at a corner have the same vertices there and no crack is left between them (with different strips
  // on each side, the sky showed through the joint). Between the two columns, zigzag triangles
  const wall = (ax, az, bx, bz, yA0, yA1, yB0, yB1, nx, nz, eA, eB) => {
    if (Math.max(yA1 - yA0, yB1 - yB0) < 0.005) return;
    const along = Math.abs(bx - ax) > Math.abs(bz - az), uA = (along ? ax : az) * S, uB = (along ? bx : bz) * S;
    // (at the bottom, by the hole's floor, a little darker: the corner)
    const column = (x, z, y0, y1, u, e) => {
      const ys = [y0];
      for (let y = (Math.floor(y0 / STEP + 1e-6) + 1) * STEP; y < y1 - 1e-4; y += STEP) ys.push(y);
      if (y1 > y0 + 1e-4) ys.push(y1);
      return ys.map(y => vert(x, y, z, u, y * S, e - y, 1 - 0.28 * (1 - ss(0, 0.55, y - y0)), nx, 0, nz));
    };
    const A = column(ax, az, yA0, yA1, uA, eA), B = column(bx, bz, yB0, yB1, uB, eB), pa = i => pos[A[i] * 3 + 1], pb = j => pos[B[j] * 3 + 1];
    let i = 0, j = 0;
    while (i < A.length - 1 || j < B.length - 1) {
      if (j >= B.length - 1 || (i < A.length - 1 && pa(i + 1) <= pb(j + 1))) { tri(A[i], B[j], A[i + 1], nx, 0, nz); i++; }
      else { tri(A[i], B[j], B[j + 1], nx, 0, nz); j++; }
    }
  };
  for (const [tx, ty] of list) {
    const h = digH(tx, ty);
    if (h === null) continue;
    const c00 = corner(tx, ty), c10 = corner(tx + 1, ty), c01 = corner(tx, ty + 1), c11 = corner(tx + 1, ty + 1);
    // The tile's floor: flat, with the corners darker where what is beside it is higher
    const above = (x, z, e) => {
      let m = 0;
      for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
        const ax = x + dx, az = z + dz;
        if (ax === tx && az === ty) continue;
        const o = digH(ax, az);
        if ((o ?? e) > h + 0.25) m++;
      }
      return 1 - 0.13 * m;
    };
    const fv = (x, z, e) => [x, h, z, x * S, z * S, e - h, above(x, z, e)];
    const flooded = !!wetAt(tx, ty);
    W = flooded ? 1 : 0;
    quad([fv(tx, ty, c00), fv(tx + 1, ty, c10), fv(tx + 1, ty + 1, c11), fv(tx, ty + 1, c01)], 0, 1, 0);
    // The four walls: toward each neighbour, from its edge (the line between two corners, if it is as it was; its height,
    // if it is touched) to this floor. normal: toward the inside of this tile
    for (const [ax, az, bx, bz, nx, nz, ox, oz] of [[tx, ty, tx + 1, ty, 0, 1, 0, -1], [tx, ty + 1, tx + 1, ty + 1, 0, -1, 0, 1], [tx, ty, tx, ty + 1, 1, 0, -1, 0], [tx + 1, ty, tx + 1, ty + 1, -1, 0, 1, 0]]) {
      const eA = corner(ax, az), eB = corner(bx, bz), o = digH(tx + ox, ty + oz);
      W = flooded || (o !== null ? !!wetAt(tx + ox, ty + oz) : Math.min(eA, eB) < waterY(tx + 0.5, ty + 0.5)) ? 1 : 0;
      if (o !== null) {   // (the neighbour is touched too: the higher one puts the wall, facing the lower one)
        if (h > o + 0.005) { wall(ax, az, bx, bz, o, h, o, h, -nx, -nz, eA, eB); skirt(ax, az, bx, bz, o - 0.3, h - 0.03, nx, nz); }
        continue;
      }
      // (the neighbour is as it was: its edge is the line from eA to eB. Above this floor, the hole's wall faces
      // inward; below, the heap's faces outward; if the line crosses the floor, a part of each)
      if (eA >= h && eB >= h) { wall(ax, az, bx, bz, h, eA, h, eB, nx, nz, eA, eB); skirt(ax, az, bx, bz, h - 0.3, Math.min(eA, eB) - 0.03, -nx, -nz); }
      else if (eA <= h && eB <= h) wall(ax, az, bx, bz, eA, h, eB, h, -nx, -nz, eA, eB);
      else {
        const t = (h - eA) / (eB - eA), mx = ax + (bx - ax) * t, mz = az + (bz - az) * t;
        if (eA > h) { wall(ax, az, mx, mz, h, eA, h, h, nx, nz, eA, h); wall(mx, mz, bx, bz, h, h, eB, h, -nx, -nz, h, eB); }
        else { wall(ax, az, mx, mz, eA, h, h, h, -nx, -nz, eA, h); wall(mx, mz, bx, bz, h, h, h, eB, nx, nz, h, eB); }
      }
    }
  }
  if (!idx.length) return null;
  let sg = null;
  if (shade.length) { sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(shade, 3)); sg.computeBoundingSphere(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sky', new THREE.Float32BufferAttribute(sky, 1));
  g.setAttribute('wet', new THREE.Float32BufferAttribute(wet, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return { geo: g, shadow: sg };
}

// ---------- the water in what is dug ----------
// The shore the block's water carries at the corners of what has filled (terrain.js, openWater): like the open sea,
// with no foam nor transparent edge (the water shader only makes them below this)
export const SD_OPEN = 1.9;
export const POOL_R = 3;   // (tiles: how far the nearest earth wall is looked for from each point of the water)
const DIR4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// The water of what is dug and has filled in a block (scenes.js, reflood): a sheet at water level (WATER_Y, the whole
// world's) over each tile, split into 2 × 2 so its colour passes smoothly from one tile to the next. It carries the same as
// the block's water (terrain.js, buildWater), with the same material in its 'charca' variant: at each vertex, how much it
// covers (depth) and the shore (shore: the distance to the nearest earth wall, which way the water lies and how tall the wall
// is above the water, with its grass: what it reflects at water level). Where it touches the real water (a vertex on the edge
// with an undug tile that has water there), it carries exactly that water's values at that point (H, its heights, and shore,
// its shore already open): the two sheets match without a seam, with no wall of water between the river and the channel.
// Between two tiles with water, the mean of both. cells: [[tx, ty, height]] (the block's tiles that have water); x0, z0 and n
// as in digGeometry; w: the world (digH, floodAt, floodList, wetEdge, meshH, levelAt)
export function poolGeometry(cells, x0, z0, n, H, shore, w) {
  const B = n - 1, R = POOL_R;
  // The walls around: each edge of a tile with water toward what has none (neither the real water nor the dug one),
  // with its outer side (i, j) and how high it stands (what is built, what is dug or the natural ground at that edge)
  const walls = new Map();
  for (const [x, y] of w.floodList(x0 - R - 1, z0 - R - 1, x0 + B + R + 1, z0 + B + R + 1)) for (const [i, j] of DIR4) {
    const ox = x + i, oy = y + j;
    if (w.floodAt(ox, oy) !== undefined || w.wetEdge(x, y, i, j)) continue;
    const ax = i > 0 ? x + 1 : x, az = j > 0 ? y + 1 : y, bx = i ? ax : x + 1, bz = j ? az : y + 1;
    const top = w.levelAt(ox + 0.5, oy + 0.5) ?? w.digH(ox, oy) ?? Math.max(w.meshH(ax, az), w.meshH(bx, bz));
    const k = `${x},${y}`;
    if (!walls.has(k)) walls.set(k, []);
    walls.get(k).push([ax, az, bx, bz, i, j, top]);
  }
  const pos = [], depth = [], sh = [], idx = [], ids = new Map();
  const wetDepth = (tx, ty) => { const D = w.digH(tx, ty); return D !== null && w.floodAt(tx, ty) !== undefined ? waterY(tx + 0.5, ty + 0.5) - D : null; };
  // A vertex (u, v: in half metres from the block's corner)
  const vertex = (u, v) => {
    const key = u * 1024 + v;
    let id = ids.get(key);
    if (id !== undefined) return id;
    const px = x0 + u / 2, pz = z0 + v / 2, xs = u % 2 ? [Math.floor(px)] : [px - 1, px], zs = v % 2 ? [Math.floor(pz)] : [pz - 1, pz];
    // (the real water at this point: at a corner, its mesh vertex's; in the middle of an edge, the mean of its two)
    let nat = null;
    if (!(u % 2 && v % 2)) {
      const at = u % 2 ? [[(u - 1) / 2, v / 2], [(u + 1) / 2, v / 2]] : v % 2 ? [[u / 2, (v - 1) / 2], [u / 2, (v + 1) / 2]] : [[u / 2, v / 2]];
      const touches = xs.some(cx => zs.some(cz => w.digH(cx, cz) === null));
      const d = at.reduce((s, [i, j]) => s + waterY(x0 + i, z0 + j) - H[j * n + i], 0) / at.length;
      if (touches && d > 0) nat = { d, s: [0, 1, 2, 3].map(c => (shore ? at.reduce((s, [i, j]) => s + shore[(j * n + i) * 4 + c], 0) / at.length : c ? 0 : SD_OPEN)) };
    }
    let d, s;
    if (nat) ({ d, s } = nat);
    else {
      let sum = 0, cnt = 0;
      for (const cx of xs) for (const cz of zs) { const q = wetDepth(cx, cz); if (q !== null) { sum += q; cnt++; } }
      d = cnt ? sum / cnt : 0;
      // (the nearest wall: the distance to it, which way the water lies from it and what shows with the grass on top)
      let best = R + 0.5, dir = [0, 0], tall = 0;
      for (let cz = Math.floor(pz) - R; cz <= Math.floor(pz) + R; cz++) for (let cx = Math.floor(px) - R; cx <= Math.floor(px) + R; cx++) {
        for (const [ax, az, bx, bz, i, j, top] of walls.get(`${cx},${cz}`) || []) {
          const t = Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))), qx = ax + (bx - ax) * t, qz = az + (bz - az) * t;
          const dd = Math.hypot(px - qx, pz - qz);
          if (dd < best) { best = dd; dir = dd > 1e-3 ? [(px - qx) / dd, (pz - qz) / dd] : [-i, -j]; tall = Math.max(0, top - waterY(px, pz) + 0.3); }
        }
      }
      s = [best, dir[0], dir[1], tall];
    }
    pos.push(px, waterY(px, pz), pz); depth.push(d); sh.push(...s);
    ids.set(key, id = pos.length / 3 - 1);
    return id;
  };
  for (const [tx, ty] of cells) {
    const u0 = (tx - x0) * 2, v0 = (ty - z0) * 2;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const p = vertex(u0 + a, v0 + b), q = vertex(u0 + a + 1, v0 + b), r = vertex(u0 + a, v0 + b + 1), t = vertex(u0 + a + 1, v0 + b + 1);
      idx.push(p, r, q, q, r, t);   // (like the block's water: facing up)
    }
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(), N = pos.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(N * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  g.setAttribute('shore', new THREE.Float32BufferAttribute(sh, 4));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// The pools of light of nearby torches, street lamps and campfires (glow.js sets them each frame). The ground has them
// painted on top (a warm patch lying at its height); what is dug lies below that patch and, without this, at night a
// hole by a torch looked dark with the ground around orange. Here each floor and each wall catches its own,
// with the same falloff, by its distance and how much it faces the light. p: x, the flame's height, z and the pool's radius;
// c: the colour with its strength and, in w, the ground's height under the light; n: how many there are (6 at most)
export const DIG_LAMPS = { p: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, c: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, n: { value: 0 } };

// The one for the mesh that only casts shadow (see skirt): it paints nothing nor covers anything; in the shadow pass both
// its faces count
export const digShadowMaterial = () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });

// The dug earth's material (one for all blocks). wet: the ground's wetness (terrain.js, WET); snow: how much
// snow what faces up catches (terrain.js sets it with the season). The photo goes divided by its mean (in the colour), like
// the ground's detail: it gives the grain without lightening or darkening
export function digMaterial(wet, snow) {
  const map = soilDetail();
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.97, metalness: 0 });
  // (the walls are in the same plane as the foundation face of what is built beside them: the earth, in front)
  m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1;
  m.userData.tone = () => m.color.setScalar(1 / Math.max(0.3, meanOf(map)));
  m.userData.tone();
  m.customProgramCacheKey = () => 'tierra-cavada';
  m.onBeforeCompile = sh => {
    sh.uniforms.uWet = wet; sh.uniforms.uSnow = snow;
    sh.uniforms.uLampP = DIG_LAMPS.p; sh.uniforms.uLampC = DIG_LAMPS.c; sh.uniforms.uLampN = DIG_LAMPS.n;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sky;\nattribute float wet;\nvarying float vUp;\nvarying float vSky;\nvarying float vPond;\nvarying vec3 vDW;\nvarying vec3 vNW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = objectNormal.y;\nvSky = sky;\nvPond = wet;\nvDW = transformed;\nvNW = objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;\nuniform float uSnow;\nuniform vec4 uLampP[6];\nuniform vec4 uLampC[6];\nuniform int uLampN;\nvarying float vUp;\nvarying float vSky;\nvarying float vPond;\nvarying vec3 vDW;\nvarying vec3 vNW;')
      // (the nearby pools of light: see DIG_LAMPS. What is below the light's ground counts a little less far, so the
      // bottom of a hole by the torch catches it too)
      .replace('#include <opaque_fragment>', `for (int i = 0; i < 6; i++) {
          if (i >= uLampN) break;
          vec4 lp = uLampP[i], lc = uLampC[i];
          float r = length(vec3(vDW.x - lp.x, (vDW.y - lc.w) * 0.6, vDW.z - lp.z)) / lp.w;
          float a = exp(-r * r * 3.2) * (1.0 - smoothstep(0.5, 1.0, r));
          float lam = clamp(dot(normalize(vNW), normalize(lp.xyz - vDW)) * 0.8 + 0.2, 0.0, 1.0);
          outgoingLight += lc.rgb * a * lam;
        }
        #include <opaque_fragment>`)
      // (the photo's grain, a little more marked than on the ground: up close, turned earth looks rougher than trodden
      // earth)
      .replace('#include <map_fragment>', '#include <map_fragment>\n        diffuseColor.rgb = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(1.45));')
      // (the sky and environment light, by how much sky is seen: see skyOf)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n        float skyK = 0.28 + 0.72 * vSky;   // (no del todo: algo rebota de las paredes)\n        reflectedLight.indirectDiffuse *= skyK;\n        reflectedLight.indirectSpecular *= skyK;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.45, max(uWet * 0.75, pondDamp));   // (mojada: brilla un poco)`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // (las vetas: franjas de un palmo, onduladas, cada una de un tono; solo en las paredes)
        float vy = vDW.y * 4.0 + 0.35 * sin(vDW.x * 2.1 + vDW.z * 1.3) + 0.2 * sin(vDW.x * 5.3 - vDW.z * 4.1);
        float vt = fract(sin(floor(vy) * 12.9898) * 43758.5453);
        diffuseColor.rgb *= mix(1.0, 0.93 + 0.14 * vt, 1.0 - smoothstep(0.3, 0.7, abs(vUp)));
        // (en lo llano, manchas de un par de metros, más claras y más oscuras: la tierra removida no queda de un color liso)
        float big = texture2D(map, vDW.xz * 0.15 + 0.31).r * diffuse.r;
        diffuseColor.rgb *= mix(1.0, big, 0.55 * smoothstep(0.6, 0.95, vUp));
        diffuseColor.rgb *= 1.0 - 0.26 * uWet;   // (y más oscura)
        // (lo que toca el agua, ver digGeometry: bajo ella, mojada, más oscura y algo verdosa, y más cuanto más hondo, como el
        // fondo de un río; por encima, una franja húmeda de un palmo. Ahí no cuaja la nieve)
        float pondUnder = vPond * (1.0 - smoothstep(${(WATER_Y - 0.03).toFixed(3)}, ${(WATER_Y + 0.02).toFixed(3)}, vDW.y));
        float pondDamp = vPond * (1.0 - smoothstep(${WATER_Y.toFixed(3)}, ${(WATER_Y + 0.2).toFixed(3)}, vDW.y));
        diffuseColor.rgb *= 1.0 - 0.28 * pondDamp;
        float pondK = smoothstep(0.05, 1.3, ${WATER_Y.toFixed(3)} - vDW.y);
        vec3 pondBed = mix(${BED.shallow}, ${BED.deep}, pondK) * (0.75 + 0.25 * sampledDiffuseColor.r * diffuse.r);   // (con el grano de la foto: media 1)
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.62, pondBed, 0.55 + 0.25 * pondK), pondUnder);
        // (algo de nieve en lo llano, con su grano, donde llega del cielo: en el fondo de un hoyo hondo y estrecho, apenas, y
        // a la sombra de sus paredes)
        float snowK = uSnow * smoothstep(0.6, 0.95, vUp) * smoothstep(0.3, 0.75, vSky) * (1.0 - pondDamp);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.75, 0.74) * (0.72 + 0.35 * sampledDiffuseColor.r) * mix(0.6, 1.0, vSky), snowK);`);
  };
  return m;
}
