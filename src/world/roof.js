// The shape of a roof, without any drawing: the height (in levels) at any point of a roof region. It is used by
// the drawing (three/build3d.js), the camera (three/world3d.js, to pass over it) and the aiming when building
// (world/scenes.js), so the three agree.
//
// Hipped: the height comes from the distance (maximum metric) to the edge of the region, with the hips at 45°.
// A rectangular region of at least 2 × 2 is gabled: the ridge along the long
// side, and on the short sides, gables.
// How it is built, m: the top of the walls over the house's floor; how much it rises per level; how thick it is and how far it
// goes out over the walls' tiles (the gabled ones of stone slabs, their own). The drawing's (three/build3d.js) and what is climbed (src/climb.js)
export const WALL_TOP = 2.8, ROOF_LOOK = { level: 0.62, cap: 6, thick: 0.14, over: 0.32, slabThick: 0.2, slabOver: 0.4 };
export const ROOF_CAP = 6;   // at most, 6 levels: further in, the roof is flat

// Distance from a point to the edge of the region (the sides with no roof on the other side, like [x0, y0, x1, y1])
export function edgeDistance(px, py, edges) {
  let best = Infinity;
  for (const e of edges) { const d = Math.max(Math.max(e[0] - px, 0, px - e[2]), Math.max(e[1] - py, 0, py - e[3])); if (d < best) best = d; }
  return best;
}
export function regionEdges(tiles, has) {
  const edges = [];
  for (const [x, y] of tiles) {
    if (!has(x, y - 1)) edges.push([x, y, x + 1, y]);
    if (!has(x, y + 1)) edges.push([x, y + 1, x + 1, y + 1]);
    if (!has(x - 1, y)) edges.push([x, y, x, y + 1]);
    if (!has(x + 1, y)) edges.push([x + 1, y, x + 1, y + 1]);
  }
  return edges;
}
// How steep it is: a roof all of stone slabs (slab_roof, the temples') is laid low; any other, as always
export const SLAB = 'slab_roof', SLAB_PITCH = 0.46;
export const roofPitch = (scene, tiles) => (tiles.length && tiles.every(([x, y]) => scene.at('roof', x, y) === SLAB) ? SLAB_PITCH : 1);
// The shape of a region: { gable, alongX (the ridge runs along x), x0, y0, x1, y1, has, H(x, y) }
// pitch: roofPitch; k in what it gives
export function roofShape(tiles, has = null, pitch = 1) {
  if (!has) { const set = new Set(tiles.map(([x, y]) => `${x},${y}`)); has = (x, y) => set.has(`${x},${y}`); }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of tiles) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1); }
  const w = x1 - x0, h = y1 - y0;
  if (w >= 2 && h >= 2 && tiles.length === w * h) {
    const alongX = w >= h;
    const H = alongX ? (px, py) => Math.max(0, Math.min(py - y0, y1 - py, ROOF_CAP)) * pitch : (px, py) => Math.max(0, Math.min(px - x0, x1 - px, ROOF_CAP)) * pitch;
    return { gable: true, k: pitch, alongX, x0, y0, x1, y1, has, H };
  }
  const edges = regionEdges(tiles, has);
  return { gable: false, k: pitch, x0, y0, x1, y1, has, edges, H: (px, py) => Math.min(edgeDistance(px, py, edges), ROOF_CAP) * pitch };
}
