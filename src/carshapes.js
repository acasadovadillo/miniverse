// The cars of the streets: what kinds there are (traffic.js moves them, three/traffic3d.js draws them all together), the outline of
// each, and how each is made into a vehicle one can drive (city phase 4: stealing one). As a vehicle it is the kind 'st_' + its id
// (st_small, st_sedan…): the supermini of tools/blender/hatch.py, with its doors, its cabin, its lamps and everything it does, bent at
// loading (warpOf, three/vehicle3d.js) to that very outline, so nothing is seen to change when one opens its door. No file of its own.
// Nothing of the game nor of three.js in here. Metres, x to its left, y up, +z ahead.

// The kinds: half its width and its length, its height (m); how common driving, and parked; the colours it comes in (an index of COLOURS), or its own
export const KINDS = [
  { id: 'small', w: 0.83, l: 1.84, h: 1.48, go: 5, park: 6 },
  { id: 'hatch', w: 0.89, l: 2.1, h: 1.45, go: 6, park: 7 },
  { id: 'sedan', w: 0.9, l: 2.32, h: 1.43, go: 3, park: 3 },
  { id: 'suv', w: 0.92, l: 2.2, h: 1.64, go: 4, park: 4 },
  { id: 'van', w: 0.97, l: 2.45, h: 1.95, go: 2, park: 1.4, own: [0, 0, 0, 1, 9] },
  { id: 'taxi', w: 0.9, l: 2.32, h: 1.6, go: 1.1, park: 0, own: [0] },
  { id: 'bus', w: 1.25, l: 5.6, h: 3.05, go: 0.55, park: 0, own: [10] },
  { id: 'police', w: 0.9, l: 2.32, h: 1.56, go: 0.45, park: 0, own: [0] },   // (patrolling; and after somebody, police.js)
  // (the sports cars, seen now and then: file: they are vehicles of their own, tools/blender/sports.py, not the supermini bent; two: two doors)
  { id: 'coupe', w: 0.945, l: 2.25, h: 1.28, go: 0.16, park: 0.16, own: [12, 3, 0, 15, 16, 2], file: true, two: true },
  { id: 'supercar', w: 0.985, l: 2.26, h: 1.165, go: 0.06, park: 0.05, own: [13, 14, 12, 3, 0], file: true, two: true },
];
export const POLICE = 7;
export const COLOURS = ['#e9eaea', '#b9bcbf', '#5d6166', '#1d1f22', '#8d1d1f', '#22406e', '#6f8fae', '#7c7a55', '#c9b28a', '#d8b02c', '#b3262b', '#3f5a43', '#b3121d', '#d9601a', '#e2b81c', '#1f5fae', '#1c5238'];

// Of each kind: its outline from the side ([z, y] from the tail to the nose), where its belt line is, its wheels, the bottom of the
// windscreen and the rear window (z), its side windows ([from, to] with the pillars between), its sills
export const SHAPES = [
  { top: [[-1.84, 0.8], [-1.77, 1.06], [-1.52, 1.38], [-1.12, 1.46], [0.1, 1.48], [0.5, 1.41], [1.1, 0.99], [1.64, 0.84], [1.84, 0.64]], belt: 0.93, wheels: [-1.17, 1.2], r: 0.3, ws: [0.46, 1.1], rw: [-1.77, -1.48], glass: [[-1.42, -0.42], [-0.34, 0.98]] },
  { top: [[-2.1, 0.8], [-2.02, 1.03], [-1.7, 1.34], [-1.25, 1.43], [0, 1.45], [0.42, 1.38], [1.17, 0.98], [1.88, 0.82], [2.1, 0.62]], belt: 0.93, wheels: [-1.28, 1.34], r: 0.32, ws: [0.38, 1.17], rw: [-2.02, -1.64], glass: [[-1.62, -0.52], [-0.44, 1.0]] },
  { top: [[-2.32, 0.78], [-2.27, 1.02], [-1.72, 1.07], [-1.02, 1.38], [-0.5, 1.43], [0.1, 1.42], [0.5, 1.35], [1.28, 0.97], [2.08, 0.81], [2.32, 0.62]], belt: 0.93, wheels: [-1.4, 1.44], r: 0.32, ws: [0.46, 1.28], rw: [-1.7, -1.0], glass: [[-1.42, -0.42], [-0.34, 1.1]] },
  { top: [[-2.2, 0.9], [-2.12, 1.2], [-1.88, 1.55], [-1.4, 1.63], [0.05, 1.64], [0.45, 1.57], [1.12, 1.12], [1.97, 0.98], [2.2, 0.74]], belt: 1.06, wheels: [-1.32, 1.36], r: 0.36, ws: [0.42, 1.12], rw: [-2.11, -1.84], glass: [[-1.78, -1.3], [-1.24, -0.46], [-0.38, 0.95]], sill: 0.3 },
  { top: [[-2.45, 1.1], [-2.42, 1.88], [-2.26, 1.94], [0.6, 1.95], [0.95, 1.87], [1.62, 1.16], [2.24, 0.98], [2.45, 0.7]], belt: 1.1, wheels: [-1.52, 1.6], r: 0.33, ws: [0.92, 1.62], rw: [-2.45, -2.4], glass: [[-2.24, -1.0], [-0.92, 0.2], [0.3, 1.42]] },
  null,
  { top: [[-5.6, 1.1], [-5.56, 2.86], [-5.34, 3.02], [5.24, 3.05], [5.46, 2.9], [5.56, 1.3], [5.6, 0.9]], belt: 1.2, wheels: [-2.85, 2.95], r: 0.48, ws: [5.42, 5.57], rw: [-5.58, -5.5], glass: [[-5.2, -3.6], [-3.5, -1.9], [-1.8, -0.2], [-0.1, 1.5], [1.6, 3.2], [3.3, 5.3]], sill: 0.3 },
  null,
  { top: [[-2.25, 0.72], [-2.19, 0.95], [-2.05, 0.93], [-1.88, 0.925], [-1.73, 0.955], [-1.38, 1.09], [-0.83, 1.235], [-0.28, 1.28], [-0.15, 1.268], [0.55, 0.915], [1.42, 0.83], [1.97, 0.708], [2.15, 0.63], [2.25, 0.54]], belt: 0.89, wheels: [-1.34, 1.28], r: 0.345, ws: [-0.15, 0.55], rw: [-1.73, -0.83], glass: [[-1.3, -0.86], [-0.76, 0.5]], sill: 0.2 },
  { top: [[-2.26, 0.7], [-2.18, 0.865], [-2.0, 0.87], [-1.66, 0.905], [-1.18, 0.99], [-0.52, 1.142], [-0.1, 1.165], [0.14, 1.148], [1.0, 0.8], [1.34, 0.725], [1.69, 0.635], [2.04, 0.53], [2.26, 0.43]], belt: 0.79, wheels: [-1.39, 1.27], r: 0.345, ws: [0.14, 1.0], rw: [-1.18, -0.56], glass: [[-0.56, 0.92]], sill: 0.18 },
];
SHAPES[5] = SHAPES[POLICE] = SHAPES[2];
export const lerpAt = (P, z) => { if (z <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (z <= P[i][0]) { const a = P[i - 1], b = P[i]; return a[1] + (b[1] - a[1]) * (z - a[0]) / ((b[0] - a[0]) || 1); } return P[P.length - 1][1]; };

// ---------- as vehicles ----------
// (none of the buses: nobody drives one yet; the sports cars, vehicles with a file of their own, by their own id)
export const kindOf = k => (typeof k === 'string' && k.startsWith('st_') ? KINDS.findIndex(q => q.id === k.slice(3) && q.id !== 'bus') : -1);
export const vehicleOf = i => (KINDS[i] && KINDS[i].id !== 'bus' ? (KINDS[i].file ? '' : 'st_') + KINDS[i].id : null);
export const STREET_KINDS = KINDS.map((_, i) => vehicleOf(i)).filter(k => k?.startsWith('st_'));
// How each goes: kg, the most force (N) and power (W), top speed (m/s), tank (cl)
const GO = { small: [980, 3100, 52000, 41, 3800], hatch: [1180, 3700, 78000, 46, 4600], sedan: [1420, 4600, 112000, 52, 5800], suv: [1540, 4700, 100000, 47, 5400], van: [1780, 5200, 88000, 41, 7000], taxi: [1480, 4300, 92000, 48, 5800], police: [1560, 6200, 152000, 56, 6200] };

// The supermini's own lines (hatch.py): its top, its belt, where its parts begin and end
const H = { top: [[-1.95, 0.6], [-1.91, 0.63], [-1.86, 0.67], [-1.78, 0.86], [-1.7, 1.02], [-1.47, 1.2], [-1.22, 1.38], [-0.9, 1.41], [-0.3, 1.43], [0.1, 1.42], [0.24, 1.405], [0.86, 0.975], [0.885, 0.968], [1.3, 0.945], [1.7, 0.905], [1.97, 0.865], [2.04, 0.83], [2.085, 0.79], [2.11, 0.74]],
  belt: [[-1.95, 1.06], [-1.22, 1.05], [0.86, 0.97]], w: 0.872, r: 0.31, base: 1.27, track: 0.755, arch: 0.385, cowl: 0.86, dash: 0.975 };
const cache = new Map();
// How that kind is made out of the supermini: { out(x, y, z), inn(x, y, z) → [x, y, z] (its body; what is in its cabin), r, track, base, … }
export function warpOf(i) {
  if (cache.has(i)) return cache.get(i);
  const K = KINDS[i], S = SHAPES[i], L = K.l, G = S.glass, n = G.length, mid = (S.wheels[0] + S.wheels[1]) / 2, s = S.r / H.r, kx = K.w / H.w, ar = H.arch * s;
  const rw0 = Math.max(S.rw[0], -L + 0.015), rw1 = Math.max(S.rw[1], rw0 + 0.07), d1 = G[n - 1][0] - 0.06, d0 = n > 2 ? G[n - 2][0] : rw1 + (d1 - rw1) * 0.3, [w0, w1] = S.wheels;
  const low = [[-1.96, -L], [-1.27 - H.arch, w0 - ar], [-1.27, w0], [-1.27 + H.arch, w0 + ar], [1.27 - H.arch, w1 - ar], [1.27, w1], [1.27 + H.arch, w1 + ar], [2.12, L]];
  const high = [[-1.96, -L], [-1.7, rw0], [-1.22, rw1], [-1, d0], [-0.48, d1], [-0.42, d1 + 0.06], [0.24, S.ws[0]], [0.86, S.ws[1]], [1.97, L - 0.14], [2.12, L]];
  const knots = (P, y) => { if (y <= P[0][0]) return P[0][1] * (P[0][0] > 0 ? y / P[0][0] : 1); const Z = P[P.length - 1]; if (y >= Z[0]) return Z[1] + Math.min(y - Z[0], 0.05); for (let e = 1; e < P.length; e++) if (y <= P[e][0]) { const a = P[e - 1], b = P[e], d = b[0] - a[0]; return d < 1e-4 ? b[1] + y - b[0] : a[1] + (b[1] - a[1]) * (y - a[0]) / d; } };
  const out = (x, y, z) => {
    const q = Math.max(0, Math.min(1, (y - 0.6) / 0.34)), zn = lerpAt(low, z) * (1 - q) + lerpAt(high, z) * q;
    const T = lerpAt(H.top, z), Tn = lerpAt(S.top, zn), B = Math.min(lerpAt(H.belt, z), T), Bn = Math.min(S.belt + (B < 1 ? 0.01 : 0.03), Tn), f = Math.max(0, Math.min(1, (T - 0.75) / 0.2));
    // (where its top is low, the nose and the tail, from the bumper to it; elsewhere the arches as they are, then the belt, then the roof)
    const a = f < 1 ? knots([[0.36, 0.36 * s], [Math.max(T, 0.4), Tn]], y) : 0, b = f > 0 ? knots([[0.36, 0.36 * s], [0.7, Math.min(0.7 * s, Bn - 0.03)], [Math.max(B, 0.71), Bn], [Math.max(T, 0.72), Tn]], y) : 0;
    return [x * kx, a * (1 - f) + b * f, zn - mid];
  };
  const dz = S.ws[1] - H.cowl - 0.02, lift = Math.max(0, lerpAt(S.top, S.ws[1]) - H.dash - 0.01);
  const inn = (x, y, z) => [x * Math.min(kx, 1.04), y < 0.31 ? y * s : y + lift, (z > -1.12 ? z + dz : lerpAt([[-1.96, -L + 0.08], [-1.12, -1.12 + dz]], z)) - mid];
  const W = { K, S, out, inn, dz, lift, mid, kx, s, r: S.r, track: H.track * kx, base: (w1 - w0) / 2 };
  cache.set(i, W);
  return W;
}
// Its numbers as a vehicle, out of the supermini's (drive.js SPEC)
export function driveSpec(i, hatch) {
  const W = warpOf(i), K = W.K, [mass, force, power, vmax, tank] = GO[K.id], y0 = 0.2 * W.s, y1 = Math.min(K.h, lerpAt(W.S.top, 0)) - 0.07, r2 = v => Math.round(v * 1000) / 1000, k = mass / hatch.mass;
  return { ...hatch, mass, force, power, vmax, tank, half: [K.w - 0.02, r2((y1 - y0) / 2), K.l - 0.06], boxY: r2((y1 + y0) / 2), boxZ: r2(-W.mid), com: r2(hatch.com + (K.h - 1.45) * 0.12), track: r2(W.track), base: r2(W.base), r: W.r, conn: r2(hatch.conn + W.r - hatch.r), maxF: Math.round(hatch.maxF * k),
    seats: hatch.seats.map(q => W.inn(...q).map(r2)), eye: W.inn(...hatch.eye).map(r2), doorZ: hatch.doorZ.map(z => r2(z + W.dz - W.mid)), foot: [K.w - 0.01, K.l - 0.02, r2(-W.mid)], height: K.h,
    grounds: { ...hatch.grounds, road: { vmax }, ...(K.id === 'suv' ? { grass: { mu: 0.86, vmax: 16 }, sand: { mu: 0.5, crr: 0.24, vmax: 8 }, mud: { mu: 0.4, crr: 0.2, vmax: 6 } } : {}) }, street: i };
}
