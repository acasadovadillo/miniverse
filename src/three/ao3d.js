// Baked ambient occlusion (ROADMAP «AO», ?ao=0: none, as before): the built and placed things of a chunk (houses, walls,
// floors, furniture, the places' props) carry in their vertices how hidden each one is from the sky, worked out once when
// the chunk is put together (world3d.js buildChunk) and never again. Nothing per frame, no pass, no texture: one more
// attribute on the chunk's meshes and a few lines in the lit materials' shader.
// What darkens a vertex: the foot of what stands (the wall or the table leg where it meets its floor, fading up), what
// looks down (eaves, the underside of a table or a shelf) and what has something close over it (the top of a wall under
// its eaves or a ceiling, a seat under a table top). It dims the light that comes from all round (the sky, the bounce)
// fully and the sun's only a little, so a sunny wall stays sunny; it goes into the frame before the tone curve and the
// bloom (three/bloom.js) as any other shading. Meshes without it (doors, people, animals, the ground) are as before: the
// attribute's second value says it is there (a missing attribute reads 0 there, so 1, no change)
import * as THREE from 'three';
import { apagada } from '../opciones.js';

export const AO_ON = !apagada('ao');

// How dark the foot of something standing is (at its floor) and how high the fade goes; what looks down; something over
// a vertex closer than COVER_FAR darkens it, down to COVER_MIN when right on it; how much the sun's light is dimmed too
const FOOT = 0.7, FOOT_H = 1.1, DOWN_K = 0.72, COVER_MIN = 0.58, COVER_NEAR = 0.04, COVER_FAR = 1.4, SUN_K = 0.3;
// The cover grid: cells of CELL metres (or more, for something very wide) over at most GRID × GRID (a chunk and what
// overhangs it); reused for every chunk
const CELL = 0.25, GRID = 160, NO = 1e9;
const COVER = new Float32Array(GRID * GRID);
let TX = NaN, TZ = NaN, TOPEN = true;   // (the last tile asked about: is it out in the open?)
// (materials whose look must not change: glass and panes are see-through)
const SKIP = new Set(['glass', 'pane']);

// The shader: the attribute and its varying ride on the colour chunks (in every lit material), the darkening goes after
// the material's own occlusion map. Patched once, before anything is compiled
if (AO_ON) {
  const C = THREE.ShaderChunk;
  C.color_pars_vertex += '\nattribute vec2 aBakeAO;\nvarying float vBakeAO;';
  C.color_vertex += '\nvBakeAO = abs(aBakeAO.y) > 0.5 ? aBakeAO.x : 1.0;';
  C.color_pars_fragment += '\nvarying float vBakeAO;';
  C.aomap_fragment += `
  reflectedLight.indirectDiffuse *= vBakeAO;
  reflectedLight.indirectSpecular *= vBakeAO;
  reflectedLight.directDiffuse *= mix(1.0, vBakeAO, ${SUN_K.toFixed(2)});`;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// First step, before each piece is lifted to its floor (its y is then its height over that floor): the foot and what
// looks down. B.ao gets two values per vertex: how lit, and where it is (surface3d.js): 1 and its height over that floor,
// below zero if it is under a roof (roofed: (tx, ty) → is there one; asked just in front of each triangle, so the outside
// of a wall, which has a roof over it, is out in the open). It never reads between -1 and 1: that is, it is not there
export function bakeFoot(key, B, roofed = null) {
  if (!AO_ON || B.empty || SKIP.has(key)) return;
  const P = B.pos, N = B.nor, n = P.length / 3, ao = new Array(n * 2);
  for (let i = 0; i < n; i++) {
    const ny = N[i * 3 + 1];
    let k = 1;
    if (ny < -0.4) k = DOWN_K;
    else if (ny < 0.7) { const y = P[i * 3 + 1]; if (y > -0.05 && y < FOOT_H) k = FOOT + (1 - FOOT) * smooth(0, FOOT_H, y); }
    ao[i * 2] = k; ao[i * 2 + 1] = 1 + Math.max(0, P[i * 3 + 1]);
  }
  if (roofed) {
    const I = B.idx;
    TX = NaN;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const tx = Math.floor((P[a] + P[b] + P[c]) / 3 + N[a] * 0.45), tz = Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 + N[a + 2] * 0.45);
      if (tx !== TX || tz !== TZ) { TX = tx; TZ = tz; TOPEN = !roofed(tx, tz); }
      if (!TOPEN) for (let k = 0; k < 3; k++) { const v = I[t + k] * 2 + 1; if (ao[v] > 0) ao[v] = -ao[v]; }
    }
  }
  B.ao = ao;
}

// Second step, once every piece of the chunk is at its height: what has something close over it. builders: the chunk's
// Builders (with B.ao from bakeFoot). The lowest thing looking down over each cell is drawn into the grid, then each
// vertex looks up from just in front of itself
export function bakeCover(builders) {
  if (!AO_ON) return;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const B of builders) {
    if (!B.ao) continue;
    const P = B.pos;
    for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  }
  if (!(x1 >= x0)) return;
  // (coarser cells for what spreads wider than the grid, a long bridge or a big place: never squeezed into its edge)
  const s = Math.max(CELL, (x1 - x0) / (GRID - 1), (z1 - z0) / (GRID - 1));
  const w = Math.min(GRID, Math.floor((x1 - x0) / s) + 1), h = Math.min(GRID, Math.floor((z1 - z0) / s) + 1);
  COVER.fill(NO, 0, w * h);
  const cx = x => Math.min(w - 1, Math.max(0, Math.floor((x - x0) / s))), cz = z => Math.min(h - 1, Math.max(0, Math.floor((z - z0) / s)));
  for (const B of builders) {
    if (!B.ao) continue;
    const P = B.pos, N = B.nor, I = B.idx;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], c = I[t + 2];
      if (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1] > -1.2) continue;   // (only what looks down)
      const y = Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]);
      const i0 = cx(Math.min(P[a * 3], P[b * 3], P[c * 3])), i1 = cx(Math.max(P[a * 3], P[b * 3], P[c * 3]));
      const j0 = cz(Math.min(P[a * 3 + 2], P[b * 3 + 2], P[c * 3 + 2])), j1 = cz(Math.max(P[a * 3 + 2], P[b * 3 + 2], P[c * 3 + 2]));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * w + i; if (y < COVER[q]) COVER[q] = y; }
    }
  }
  for (const B of builders) {
    const ao = B.ao;
    if (!ao) continue;
    const P = B.pos, N = B.nor, n = P.length / 3;
    for (let v = 0; v < n; v++) {
      if (N[v * 3 + 1] < -0.4) continue;
      const y = P[v * 3 + 1], d = COVER[cz(P[v * 3 + 2] + N[v * 3 + 2] * 0.15) * w + cx(P[v * 3] + N[v * 3] * 0.15)] - y;
      if (d > COVER_NEAR && d < COVER_FAR) ao[v * 2] *= COVER_MIN + (1 - COVER_MIN) * smooth(COVER_NEAR, COVER_FAR, d);
    }
  }
}
