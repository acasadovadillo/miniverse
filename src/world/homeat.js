// Where the village of the start stands. Its plan (village.js, inn.js, flat.js, and the spots of its people) is written round a (0, 0) of its
// own, as it was drawn; here is where that (0, 0) is in the world, and how high its level ground is over the sea. Since 2026-12-28 it is a
// meadow at the north edge of Madrigal de la Vera (before, the Torre de la Sal, at the world's own 0, 0 and the sea's level).
// HX, HY: whole chunks (multiples of 16), so what is kept by chunks falls as it was drawn.
export const HX = 52912, HY = 60640, HOME_H = 464;
// A point, a rectangle, a list of points, or a table of them, moved from the plan to the world: x, x0, x1 and y, y0, y1, and pairs [x, y, …]
// (what else there is in them stays as it is)
const KX = new Set(['x', 'x0', 'x1']), KY = new Set(['y', 'y0', 'y1']);
export function sited(v) {
  if (Array.isArray(v)) return typeof v[0] === 'number' && typeof v[1] === 'number' ? [HX + v[0], HY + v[1], ...v.slice(2)] : v.map(sited);
  if (!v || typeof v !== 'object') return v;
  const o = {};
  for (const k in v) o[k] = typeof v[k] === 'number' ? (KX.has(k) ? HX + v[k] : KY.has(k) ? HY + v[k] : v[k]) : sited(v[k]);
  return o;
}
