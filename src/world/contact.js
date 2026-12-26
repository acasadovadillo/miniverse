// The contact shadow, in numbers and without Three (it also works in the separate thread, genworker.js). What is on the
// ground (walls, fences, furniture, rocks, trunks, foundations and the crowns of the trees) is turned into simple shapes
// seen from above, and from them comes how much sky light reaches each hand's breadth of ground: by the foot of a wall,
// in a corner or under a table, less. It is painted into a world texture (three/contact3d.js) read by the ground, the
// grass and the floors of the houses. It is like the ambient occlusion of a big game, but computed once and not every
// frame: it is only redone where something changes.
// Two channels: the contact (R), which is what is stuck to the ground, and the crown of the trees (G), which covers the
// sky and, where the real shadows no longer reach, also the sun.
import { CHUNK } from './gen.js';
import { canopyOf } from './treedims.js';

export const AO_PX = 4;                    // pixels per metre (like the ground texture: ground.js, PX)
export const TILE = CHUNK * AO_PX;         // pixels per side of a chunk
export const STRIDE = 10;                  // numbers per shape: [type, x, y, a, b, ux, uy, s, R, channel]
const CIRCLE = 0, BOX = 1, EDGE = 2;
// The most each channel darkens (the contact can reach a third; the crown, however many gather, does not leave the
// forest black)
export const AO_MIN = 0.32, CANOPY_MIN = 0.62;
const TREES = new Set(['oak', 'fruit', 'pear', 'cherry', 'pine', 'snowPine', 'swampTree', 'palm']);
const ROUND_KIND = { bush: [0.4, 0.5], cactus: [0.35, 0.4], deadBush: [0.2, 0.25] };   // [strength, reach] of what is not a tree

// The shapes of a chunk, in a Float32Array of STRIDE numbers each. data: what contentFor gives (objects, collisions and
// floors); season: the season (the deciduous trees, in winter, hardly cover the sky); at: what needs to be
// known of the world: lifted(tx, ty), whether a floor is raised on its foundation, and floorAt(tx, ty), whether there is a
// floor. extra: more collisions and objects (the village's, which go apart). Each shape carries its strength (s: how much
// it takes away at its spot, from 0 to 1) and its reach (R: the metres over which it fades)
export function shapesOf(data, season, at, extra = null) {
  const out = [];
  const push = (t, x, y, a, b, ux, uy, s, R, ch) => out.push(t, x, y, a, b, ux, uy, s, R, ch);
  const kinds = new Map();   // "x,y" → the object that is there (to know what each colliding circle is)
  const objects = extra ? [...data.objects, ...extra.objects] : data.objects;
  for (const o of objects) {
    const kind = o.kind || o.nature;
    if (!kind && !o.sapling) continue;
    kinds.set(`${o.x},${o.y}`, o);
    // The crown: it covers the sky (in winter, the deciduous ones almost nothing; the willow, somewhat less); the
    // palms, little (in a, the kind of crown: see canopyS; the strength is set at the end, with the season)
    if (TREES.has(kind)) {
      const R = canopyOf(o);
      if (R > 0) push(CIRCLE, o.x, o.y, CANOPY_CLASS[kind], 0, 0, 0, 0, R, 1);
    }
  }
  const colliders = extra ? [...data.colliders, ...extra.colliders] : data.colliders;
  for (const c of colliders) {
    if (c.rx !== undefined) continue;   // (the ellipse of the village pond: it is not something on top of the ground)
    if (c.spiral || c.gallery || c.zmin !== undefined) continue;   // (the stairwell of the tower: it is walked on, it covers nothing)
    if (c.dig) continue;                // (what is dug with the shovel: it is ground, lower or higher)
    if (c.obb) {
      // What is placed freely (with its turn) and the big houses: their box
      const b = c.obb, big = Math.max(b.hx, b.hy) > 0.75;
      push(BOX, b.x, b.y, b.hx, b.hy, b.ux, b.uy, big ? 0.55 : 0.5, big ? 1.2 : 0.8, 0);
      continue;
    }
    if (c.r !== undefined) {
      const o = kinds.get(`${c.x},${c.y}`), kind = o && (o.kind || o.nature);
      let r = c.r, s, R;
      if (c.top !== undefined) [s, R] = c.top > 0.5 ? [0.6, 0.9] : [0.45, 0.5];   // (rocks: the big ones, more)
      else if (c.low) [s, R] = [0.35, 0.35];                                      // (a fence post)
      else if (TREES.has(kind)) { r = Math.min(r, 0.35) * 0.7; [s, R] = [0.5, 0.6]; }   // (the trunk, thinner than its collision)
      else if (o?.sapling) [s, R] = [0.25, 0.3];
      else if (ROUND_KIND[kind]) [s, R] = ROUND_KIND[kind];
      else [s, R] = [0.4, 0.45];   // (chairs, street lamps, chests, the mailbox…)
      push(CIRCLE, c.x, c.y, r, 0, 0, 0, s, R, 0);
      continue;
    }
    if (c.x0 === undefined) continue;
    // A closed door, as if open: its two jambs (that of a fence, its posts, which already go apart). So, on opening
    // or closing it, the footprint does not change: neither does the threshold's occlusion jump nor is there anything to
    // repaint
    if (c.shut) {
      if (!c.wall) continue;
      const J = 0.14;
      if (c.x1 - c.x0 > c.y1 - c.y0) for (const [a, b] of [[c.x0, c.x0 + J], [c.x1 - J, c.x1]]) push(BOX, (a + b) / 2, (c.y0 + c.y1) / 2, J / 2, (c.y1 - c.y0) / 2, 1, 0, 0.6, 1.0, 0);
      else for (const [a, b] of [[c.y0, c.y0 + J], [c.y1 - J, c.y1]]) push(BOX, (c.x0 + c.x1) / 2, (a + b) / 2, (c.x1 - c.x0) / 2, J / 2, 1, 0, 0.6, 1.0, 0);
      continue;
    }
    const hx = (c.x1 - c.x0) / 2, hy = (c.y1 - c.y0) / 2, x = (c.x0 + c.x1) / 2, y = (c.y0 + c.y1) / 2;
    let s, R;
    if (c.wall) [s, R] = [0.6, 1.0];           // (walls and doors)
    else if (c.piece) [s, R] = [0.5, 0.9];     // (the hearth)
    else if (c.low) [s, R] = [0.18, 0.3];      // (the rails of a fence, up high)
    else if (Math.max(hx, hy) > 1) [s, R] = [0.3, 0.8];   // (the big things, like the places: underneath there may be a gap)
    else [s, R] = [0.45, 0.6];                 // (muebles)
    push(BOX, x, y, hx, hy, 1, 0, s, R, 0);
  }
  // The raised floors: their stone foundation, on the sides facing out (inside the floor continues, which does not
  // darken). A floor flush with the terrain casts no shadow: it is 3 cm
  if (at) for (const f of data.floors || []) {
    const [tx, ty] = f.tile;
    if (f.placed === 'camino' || !at.lifted(tx, ty)) continue;
    // (u: along the edge, with the normal (-uy, ux) outward)
    if (!at.floorAt(tx, ty - 1)) push(EDGE, tx + 0.5, ty, 0.5, 0, -1, 0, 0.5, 0.8, 0);
    if (!at.floorAt(tx, ty + 1)) push(EDGE, tx + 0.5, ty + 1, 0.5, 0, 1, 0, 0.5, 0.8, 0);
    if (!at.floorAt(tx - 1, ty)) push(EDGE, tx, ty + 0.5, 0.5, 0, 0, 1, 0.5, 0.8, 0);
    if (!at.floorAt(tx + 1, ty)) push(EDGE, tx + 1, ty + 0.5, 0.5, 0, 0, -1, 0.5, 0.8, 0);
  }
  return seasonShapes(new Float32Array(out), season);
}
// What each crown covers by season: the pines, always; the deciduous ones, in winter, almost nothing (the snow under
// a bare oak does not come out grey); the willow, somewhat more (its twigs); the palms, little. It is changed in place:
// on changing season there is no need to gather the shapes again, only this
const CANOPY_CLASS = { pine: 0, snowPine: 0, oak: 1, fruit: 1, pear: 1, cherry: 1, swampTree: 2, palm: 3 };
const canopyS = (cls, season) => (cls === 0 ? 0.25 : cls === 3 ? 0.08 : season === 3 ? (cls === 2 ? 0.14 : 0.08) : 0.22);
export function seasonShapes(S, season) {
  for (let i = 0; i < S.length; i += STRIDE) if (S[i + 9] === 1) S[i + 7] = canopyS(S[i + 3], season);
  return S;
}

// How far a shape reaches: [x0, y0, x1, y1]
function reach(S, i) {
  const t = S[i], x = S[i + 1], y = S[i + 2], a = S[i + 3], b = S[i + 4], ux = Math.abs(S[i + 5]), uy = Math.abs(S[i + 6]), R = S[i + 8];
  if (S[i + 9] === 1) { const e = 1.15 * R; return [x - e, y - e, x + e, y + e]; }
  if (t === CIRCLE) { const e = a + R; return [x - e, y - e, x + e, y + e]; }
  const ex = ux * a + uy * b + R, ey = uy * a + ux * b + R;
  return [x - ex, y - ey, x + ex, y + ey];
}
// The shapes that reach a world rectangle (from several lists: those of the surrounding chunks)
export function shapesIn(lists, x0, y0, x1, y1) {
  let n = 0;
  for (const S of lists) for (let i = 0; i < S.length; i += STRIDE) { const e = reach(S, i); if (e[2] > x0 && e[0] < x1 && e[3] > y0 && e[1] < y1) n++; }
  const out = new Float32Array(n * STRIDE);
  let k = 0;
  for (const S of lists) for (let i = 0; i < S.length; i += STRIDE) {
    const e = reach(S, i);
    if (e[2] > x0 && e[0] < x1 && e[3] > y0 && e[1] < y1) { out.set(S.subarray(i, i + STRIDE), k); k += STRIDE; }
  }
  return out;
}

// Paints a chunk (TILE × TILE pixels, with its corner at world x0, z0) into out, from byte o: two bytes per pixel
// (contact and crown), by rows of z. Each shape multiplies the light that is left (1 - what it takes away): where two
// meet, as in a corner, it darkens more, as happens in reality
const AC = new Float32Array(TILE * TILE), AT = new Float32Array(TILE * TILE);
export function rasterTile(S, x0, z0, out, o = 0) {
  AC.fill(1); AT.fill(1);
  const step = 1 / AO_PX;
  for (let i = 0; i < S.length; i += STRIDE) {
    const e = reach(S, i);
    const i0 = Math.max(0, Math.floor((e[0] - x0) * AO_PX)), i1 = Math.min(TILE - 1, Math.ceil((e[2] - x0) * AO_PX));
    const j0 = Math.max(0, Math.floor((e[1] - z0) * AO_PX)), j1 = Math.min(TILE - 1, Math.ceil((e[3] - z0) * AO_PX));
    if (i0 > i1 || j0 > j1) continue;
    const t = S[i], cx = S[i + 1], cy = S[i + 2], a = S[i + 3], b = S[i + 4], ux = S[i + 5], uy = S[i + 6], s = S[i + 7], R = S[i + 8];
    if (S[i + 9] === 1) {
      // The crown: a disc that fades toward the edge (from a quarter of the radius to a little more than the radius)
      const lo = 0.25 * R, hi = 1.15 * R, k = 1 / (hi - lo);
      for (let j = j0; j <= j1; j++) {
        const pz = z0 + (j + 0.5) * step - cy, row = j * TILE;
        for (let q = i0; q <= i1; q++) {
          const px = x0 + (q + 0.5) * step - cx, d = Math.sqrt(px * px + pz * pz);
          if (d >= hi) continue;
          const u = d <= lo ? 0 : (d - lo) * k, sm = u * u * (3 - 2 * u);
          AT[row + q] *= 1 - s * (1 - sm);
        }
      }
      continue;
    }
    // The contact: everything within what it takes up; outside, it goes off smoothly (an S curve) up to R
    const kR = 1 / R;
    for (let j = j0; j <= j1; j++) {
      const pz = z0 + (j + 0.5) * step - cy, row = j * TILE;
      for (let q = i0; q <= i1; q++) {
        const px = x0 + (q + 0.5) * step - cx;
        let d;
        if (t === CIRCLE) d = Math.sqrt(px * px + pz * pz) - a;
        else {
          const lx = px * ux + pz * uy, ly = pz * ux - px * uy;   // (along u and v = (-uy, ux))
          if (t === EDGE) { if (ly <= 0) continue; d = Math.hypot(Math.max(Math.abs(lx) - a, 0), ly); }
          else d = Math.hypot(Math.max(Math.abs(lx) - a, 0), Math.max(Math.abs(ly) - b, 0));
        }
        if (d >= R) continue;
        const f = d <= 0 ? 1 : 1 - d * kR;
        AC[row + q] *= 1 - s * f * f * (3 - 2 * f);
      }
    }
  }
  for (let p = 0; p < TILE * TILE; p++) {
    out[o + 2 * p] = Math.round(255 * Math.max(AO_MIN, AC[p]));
    out[o + 2 * p + 1] = Math.round(255 * Math.max(CANOPY_MIN, AT[p]));
  }
  return out;
}

// A fingerprint of the shapes (FNV-1a): if it does not change, there is no need to paint again
export function hashShapes(S) {
  const u = new Uint32Array(S.buffer, S.byteOffset, S.length);
  let h = 0x811c9dc5;
  for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619) >>> 0; }
  return (h ^ u.length) >>> 0;
}
