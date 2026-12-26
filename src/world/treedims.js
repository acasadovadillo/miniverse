// The trees' measurements, in a single place and without Three (it also works in the threads): the age of each tree by
// its place, its size (k) and what comes from it (height, crown, trunk). They are used by the near tree
// (three/nature3d.js), the far one (three/impostor.js: it scales it with k so it measures the same as the near one) and
// whoever needs to know where the crown is. If each one copied the formulas, on changing one they would stop matching.
import { ihash } from '../util.js';
import { pineAt } from './pines.js';

// The tree's age, by its place (the same on all screens): 15 % mature, 55 % middle, 30 % young
export const ageOf = (o) => o.age ?? (h => (h < 0.15 ? 1.25 : h < 0.7 ? 1 : 0.75))(ihash(Math.floor(o.x * 5), Math.floor(o.y * 5), 77));
// The size of a tree (oak, fruit tree, willow, pine, palm or cactus): ±10 % by its place, by the age
export const treeK = (o) => (0.9 + ihash(Math.floor(o.x * 7), Math.floor(o.y * 7), 11) * 0.2) * ageOf(o);
// The measurements of a broadleaf tree: height, crown radius and height of its centre (with the ground at height y).
// BROAD: the height, the crown radius, where the branches start (of the height) and how much taller than wide half the
// crown is
export const BROAD = {
  oak: [4.8, 1.85, 0.36, 0.82], fruit: [3.6, 1.45, 0.3, 0.82], pear: [4.4, 1.28, 0.24, 1.2], cherry: [4.4, 1.62, 0.36, 0.86], swampTree: [4.6, 1.75, 0.36, 0.82],
};
export function broadDims(o, y) {
  const k = treeK(o), [h, r, t, ry] = BROAD[o.kind] || BROAD.oak, H = h * k, R = r * k;
  return { k, H, R, Ry: R * ry, cy: y + H - R * ry, th: H * t };
}
// How a pine looks (pines.js: 'fir', 'aleppo' or 'stone'), worked out by its place once and kept in it; and the measures of each:
// how tall, where its crown starts, the crown's radius and how far up the trunk goes
export const pineLook = o => (o.kind === 'pine' ? (o.pine ||= pineAt(o.x, o.y)) : 'fir');
const PINES = { fir: [5.6, 0.8, 1.3, 4.14], aleppo: [5.7, 2.2, 1.75, 3.5], stone: [5.8, 4.0, 2.15, 4.2] };
export function pineDims(o) { const k = treeK(o), look = pineLook(o), [H, th, R, trunk] = PINES[look]; return { k, look, H: H * k, th: th * k, R: R * k, trunk: trunk * k }; }
// A palm and a cactus
export function palmDims(o) { const k = treeK(o); return { k, H: 4.6 * k }; }
export const cactusK = (o) => treeK(o);
// A tor: its boulders (how they are turned, by its spot): what nature3d.js draws and what one bumps into and climbs (explore.js).
// [{ x, y, h (its foot), sx, sy, sz, v }], from its middle
const TOR = [[0, 0, 0, 1.5, 1.15, 1.35, 0], [1.5, 0, 0.5, 1.05, 0.9, 0.95, 1], [-1.35, 0, 0.75, 0.95, 0.75, 1.0, 2], [0.35, 0, 1.45, 0.9, 0.55, 0.7, 0], [-0.6, 0, -1.3, 1.1, 0.85, 0.8, 1], [0.15, 1.02, -0.1, 1.12, 0.85, 0.95, 2], [0.5, 1.82, 0.0, 0.72, 0.52, 0.66, 1], [2.3, 0, -0.45, 0.55, 0.42, 0.5, 0], [-1.9, 0, -0.35, 0.5, 0.4, 0.45, 2]];
export function torParts(o) {
  const r = k => ihash(Math.floor(o.x * 13) + k, Math.floor(o.y * 13), 31 + k), rot = r(1) * Math.PI * 2, K = o.k || 1, cs = Math.cos(rot), sn = Math.sin(rot), n = 7 + Math.floor(r(9) * 3), out = [];
  TOR.slice(0, n).forEach(([a, h, b, sx, sy, sz, v], i) => { const q = (0.94 + r(20 + i) * 0.12) * K; out.push({ x: (a * cs + b * sn) * K, y: (b * cs - a * sn) * K, h: h * K, sx: sx * q, sy: sy * q, sz: sz * q, v, i, rot }); });
  return out;
}
// The trunk of a great tree (nature3d.js greatTree): its radius
export const greatR = o => (o.kind === 'greatPine' ? 0.55 : 0.75) * (o.k || 1);
// The crown's radius seen from above (for the contact shadow, world/contact.js): what the near tree measures.
// The willow hangs wider than its crown (willow2: 2.1 k); the pine, its lower tier (1.25 k) with some margin
export function canopyOf(o) {
  const kind = o.kind || o.nature, k = treeK(o);
  return kind === 'swampTree' ? 2.1 * k : BROAD[kind] ? BROAD[kind][1] * k
    : kind === 'pine' || kind === 'snowPine' ? PINES[o.kind ? pineLook(o) : 'fir'][2] * k : kind === 'palm' ? 1.6 * k : 0;
}
