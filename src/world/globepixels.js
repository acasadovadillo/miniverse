// The pictures of the planet seen from space (three/globe3d.js): an equirectangular picture of a piece of it, from the game's own
// generator (gen.groundAt and gen.biomeAt: whatever land it makes) and with the colours of the maps' satellite pictures
// (satpixels.js farLand, farWater, hillshade), so that both look the same where one gives way to the other. Pure numbers, made
// in the ground worker (genworker.js job 'globe') a few rows at a time: a whole picture takes a moment, and the ground that the
// game needs meanwhile goes first.
//   globeStart(job)          job: { x0, y0 (the tile at its north-west corner), w, h (its size in tiles), n, m (its pixels),
//                            season }. Its first and last pixels stand on its very edges: two pictures side by side share them
//                            geo: { west, north, w, h } (degrees): in the place of x0, y0, a piece of the Earth by its longitudes and
//                            latitudes (w, h are then only its size, for the slopes)
//   globeRows(gen, J, ms)    works for ms more; true once it is done: J.out is n × m RGBA, with the water in A (255: water)
import { farLand, farWater, hillshade } from './satpixels.js';
import { lookSeason } from './biomes.js';
import { riverShows } from './rivers.js';
import { NORTH, SOUTH } from './planet.js';
import { fromLonLat } from './sheets.js';

const BLUR_FROM = 6;   // (tiles per pixel from which what is smaller than one, a river, a pond, is blended with what is round it)

export function globeStart({ x0, y0, w, h, n, m, season, geo = null }) {
  const N = n + 2, M = m + 2;
  return { x0, y0, geo, n, m, N, M, season, sx: w / (n - 1), sy: h / (m - 1), row: 0, H: new Float32Array(N * M), C: new Float32Array(N * M * 3), A: new Uint8Array(N * M), out: null, water: [0, 0, 0] };
}

export function globeRows(gen, J, ms = Infinity) {
  const { N, M, n, m, sx, sy, H, C, A } = J, t0 = performance.now();
  // The land at each point, with one more all round: for the slopes, and for the blending not to show where two pictures meet
  // (a quarter of a tile off: gen.biomeAt remembers what it says of whole and half tiles, and these would push those out)
  for (; J.row < M; J.row++) {
    if (performance.now() - t0 > ms) return false;
    const row = Math.max(NORTH + 0.75, Math.min(SOUTH - 0.75, J.y0 + (J.row - 1) * sy + 0.25));
    for (let i = 0, q = J.row * N; i < N; i++, q++) {
      let x = J.x0 + (i - 1) * sx + 0.25, y = row;
      if (J.geo) [x, y] = fromLonLat(J.geo.west + J.geo.w * (i - 1) / (n - 1), J.geo.north - J.geo.h * (J.row - 1) / (m - 1));
      const g = gen.groundAt(x, y), c = g < 0 || riverShows(x, y, Math.abs(sy)) ? farWater(Math.min(g, -1), J.water) : farLand(gen.biomeAt(x, y), lookSeason(J.season, x, y));
      H[q] = g > 0 ? g : 0; A[q] = g < 0 ? 255 : 0;
      C[q * 3] = c[0]; C[q * 3 + 1] = c[1]; C[q * 3 + 2] = c[2];
    }
  }
  // Its picture: shaded (the farther, the more the relief is made to show: else it would be lost), and blended
  const out = (J.out = new Uint8Array(n * m * 4)), gain = Math.min(5, Math.sqrt(Math.max(1, sy / 2))), blur = sy >= BLUR_FROM, lit = new Float32Array(N * M).fill(1);
  for (let j = 1; j < M - 1; j++) for (let i = 1, q = j * N + 1; i < N - 1; i++, q++) {
    if (A[q]) continue;
    let dx = H[q + 1] - H[q - 1], dy = H[q + N] - H[q - N];
    if (blur) { dx = dx / 2 + (H[q - N + 1] - H[q - N - 1] + H[q + N + 1] - H[q + N - 1]) / 4; dy = dy / 2 + (H[q + N - 1] - H[q - N - 1] + H[q + N + 1] - H[q - N + 1]) / 4; }
    lit[q] = hillshade(dx / (2 * sx) * gain, dy / (2 * sy) * gain);
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const q = (j + 1) * N + i + 1, o = (j * n + i) * 4, v = lit[q];
    if (!blur) { for (let k = 0; k < 3; k++) out[o + k] = clamp8(C[q * 3 + k] * v); out[o + 3] = A[q]; continue; }
    for (let k = 0; k < 3; k++) {
      const a = C[q * 3 + k] * 4 + (C[(q - 1) * 3 + k] + C[(q + 1) * 3 + k] + C[(q - N) * 3 + k] + C[(q + N) * 3 + k]) * 2 + C[(q - N - 1) * 3 + k] + C[(q - N + 1) * 3 + k] + C[(q + N - 1) * 3 + k] + C[(q + N + 1) * 3 + k];
      out[o + k] = clamp8(a / 16 * v);
    }
    out[o + 3] = (A[q] * 4 + (A[q - 1] + A[q + 1] + A[q - N] + A[q + N]) * 2 + A[q - N - 1] + A[q - N + 1] + A[q + N - 1] + A[q + N + 1]) / 16;
  }
  J.H = J.C = J.A = null;
  return true;
}
const clamp8 = v => (v < 0 ? 0 : v > 255 ? 255 : v + 0.5);
