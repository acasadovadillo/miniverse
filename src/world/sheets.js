// The Earth on a plane, one tile a metre. The ball is closed in a polyhedron of 175 flat faces ("sheets"), each one touching it at its
// centre (gnomonic projection), all laid out on one plane like a paper cut-out. Here is only what the world uses now: sheet 0, with the
// whole of Spain and Portugal in it, and the village on it at its tile with the north straight up. The other sheets and how one goes
// from one to the next come with them. On sheet 0 a tile is a real metre within 0.6 % in Spain (0.4 % less round the village).
// The centre comes from the table of sheets found over ETOPO 2022 (NOAA NCEI, CC0) and Natural Earth 10 m (public domain), frozen as
// TABLE. It can never change: every x, y of every saved game hangs from it.
// Only + - * / and sqrt make the numbers the ground hangs from (toUnit), so that every machine has the same; lonLatOf and northAt do
// use sines: for the sun, the maps and the texts, never to decide a tile.
// Axes: x and y as on a screen (y down); where the north is on them: northAt. Pure: no imports, no state.
export const TABLE = 'sheets-3';
export const R = 6371008.8;                                       // the mean radius of the Earth, m
export const HOME = { lat: 40.134417, lon: 0.165365, x: 0, y: 0 };   // the Torre de la Sal, a hamlet of fishermen on the coast of Castellón, where one starts
const S = R * 0.9945, RAD = Math.PI / 180;                        // (the faces come in a little: the error of scale shared out to both sides of 1)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = p => { const l = Math.sqrt(dot(p, p)); return [p[0] / l, p[1] / l, p[2] / l]; };
// The sheet: its centre C, its east E and its south D, and where it lies on the plane
const C = unit([0.763873103, -0.040032893, 0.64412363]), L = Math.sqrt(C[0] * C[0] + C[1] * C[1]), E = [-C[1] / L, C[0] / L, 0];
const D = [C[2] * E[1], -C[2] * E[0], C[1] * E[0] - C[0] * E[1]];
const V = unit([0.764531160075, 0.002206568222, 0.644582994137]);   // (the unit vector of HOME, written down)
const toSheet = p => { const t = S / dot(p, C); return [dot(p, E) * t, dot(p, D) * t]; };
// (the north at a point of the ball, as a direction of the sheet)
function northIn(p) { const q = unit([-p[2] * p[0], -p[2] * p[1], 1 - p[2] * p[2]]), w = dot(p, C), t = dot(q, C), u = dot(q, E) * w - dot(p, E) * t, v = dot(q, D) * w - dot(p, D) * t, l = Math.sqrt(u * u + v * v) || 1; return [u / l, v / l]; }
// Which way the north is on the plane at HOME. Not straight up: the plane is turned so that x runs along the street of the Torre de la Sal
// (29.2° east of north, as its houses stand) and y down to its beach: so what is built on the tiles is in line with the real houses
export const NORTH_AT_HOME = unit([0.8729, -0.4879, 0]);
const [hu, hv] = toSheet(V), [nu, nv] = northIn(V), c = nu * NORTH_AT_HOME[0] + nv * NORTH_AT_HOME[1], s = nu * NORTH_AT_HOME[1] - nv * NORTH_AT_HOME[0], X = HOME.x - (c * hu - s * hv), Y = HOME.y - (s * hu + c * hv);

// The other land that is open, 468 km off (away.js): all of the plane past (x, y) is not the sea that lies there, but the land dx, dy tiles
// before it, moved whole. Its true place is worked out here, so that its north, its hours of sun and its place on the globe are its own
export const AWAY = { x: 46000, y: 50000, dx: 267264, dy: 477184 };
const FARTHEST = 24000;
export const isAway = (x, y) => x > AWAY.x && y > AWAY.y;
// The unit vector of a point of the plane, and the point of the plane of a unit vector
export function toUnit(x, y) { if (isAway(x, y)) { x -= AWAY.dx; y -= AWAY.dy; } const a = (c * (x - X) + s * (y - Y)) / S, b = (c * (y - Y) - s * (x - X)) / S; return unit([C[0] + E[0] * a + D[0] * b, C[1] + E[1] * a + D[1] * b, C[2] + D[2] * b]); }
export function fromUnit(p) { const [u, v] = toSheet(p); const x = c * u - s * v + X, y = s * u + c * v + Y, ax = x + AWAY.dx, ay = y + AWAY.dy; return isAway(ax, ay) && ax < AWAY.x + FARTHEST && ay < AWAY.y + FARTHEST ? [ax, ay] : [x, y]; }
// The north at a tile, as a direction of the plane: [x, y], one long. And how far a direction of the plane (dx, dy) is turned from it, clockwise
// (radians, 0 to 2π: 0 north, π/2 east): with this every word of a compass, the sun and the maps go
export function northAt(x, y) { const [u, v] = northIn(toUnit(x, y)); return [c * u - s * v, s * u + c * v]; }
export function bearingOf(dx, dy, x = HOME.x, y = HOME.y) { const [a, b] = x === HOME.x && y === HOME.y ? NORTH_AT_HOME : northAt(x, y), t = Math.atan2(a * dy - b * dx, a * dx + b * dy); return t < 0 ? t + Math.PI * 2 : t; }
// Degrees: east and north are more than 0
export function lonLatOf(x, y) { const p = toUnit(x, y); return [Math.atan2(p[1], p[0]) / RAD, Math.atan2(p[2], Math.sqrt(p[0] * p[0] + p[1] * p[1])) / RAD]; }
export function fromLonLat(lon, lat) { const a = lon * RAD, b = lat * RAD, k = Math.cos(b); return fromUnit([k * Math.cos(a), k * Math.sin(a), Math.sin(b)]); }
