// Building sprites: floors, walls, windows, doors, roofs and fences.
// They all take one tile. Floors and fences use the placeable canvas (40×70, anchor at 20,58);
// walls, doors and the hearth, a tall one (40×130, anchor at 20,118); the roofs, an even taller one
// (40×210, anchor at 20,198), because they go on top of the walls and rise with the slope.
import { mk, ramp, line, outlined, mixHex } from '../util.js';
import { iso, boxCol, SEAM } from '../iso.js';
import { PLACE_W, PLACE_H, PLACE_AX, PLACE_AY, drawHearth } from './stations.js';

// Wall height: twice a person's height (about 48 px), as in a real house
export const WALL_H = 96;
const DOOR_H = 62;                                // door opening: a little taller than a person
const WIN0 = 36, WIN1 = 64;                       // windows: from the sill (at half a person's height) to the lintel
export const WALL_W = 40, WALL_CH = 130, WALL_AX = 20, WALL_AY = 118;
const OUTLINE = '#2a1c22';
const STONE = '#a59e92';
const TIMBER = '#6a4428';
const cache = new Map();
const cached = (key, draw) => {
  if (!cache.has(key)) cache.set(key, draw());
  return cache.get(key);
};
// q: turned (in camera steps); now: paint at once even if turned (what does not hide itself)
// (what forms continuous surfaces tile to tile is widened a little with the camera between two quarter turns)
const canvas = (q = 0, now = false) => { const c = mk(PLACE_W, PLACE_H), g = c.getContext('2d'); return [c, g, iso(g, PLACE_AX, PLACE_AY, 1, q, now, SEAM(q))]; };
const tallCanvas = (q = 0) => { const c = mk(WALL_W, WALL_CH), g = c.getContext('2d'); return [c, g, iso(g, WALL_AX, WALL_AY, 1, q, false, SEAM(q))]; };

// ---------- Floors (flat 32×17 rhombus) ----------
const FLOOR = {
  suelo_madera(I, g) {
    const cols = ['#b4825a', '#a87650', '#bc8c62'];
    for (let k = 0; k < 4; k++) I.quad([-0.5, -0.5 + k / 4, 0], [0.5, -0.5 + k / 4, 0], [0.5, -0.25 + k / 4, 0], [-0.5, -0.25 + k / 4, 0], cols[k % 3]);
    for (let k = 1; k < 4; k++) line(g, ...I.P(-0.5, -0.5 + k / 4), ...I.P(0.5, -0.5 + k / 4), '#8a5a38');
    line(g, ...I.P(0.1, -0.5), ...I.P(0.1, -0.25), '#8a5a38'); line(g, ...I.P(-0.2, 0), ...I.P(-0.2, 0.25), '#8a5a38');
  },
  suelo_piedra(I) {
    const cols = ['#a8a298', '#9a948a', '#b4aea4', '#8e887e'];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      I.quad([-0.5 + i / 2, -0.5 + j / 2, 0], [i / 2, -0.5 + j / 2, 0], [i / 2, j / 2, 0], [-0.5 + i / 2, j / 2, 0], '#6e6860');
      I.quad([-0.46 + i / 2, -0.46 + j / 2, 0], [-0.04 + i / 2, -0.46 + j / 2, 0], [-0.04 + i / 2, -0.04 + j / 2, 0], [-0.46 + i / 2, -0.04 + j / 2, 0], cols[i + j * 2]);
    }
  },
  tile_floor(I) {
    I.quad([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], '#ded2b8');
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const x = -0.333 + i / 3, y = -0.333 + j / 3, r = 0.11; I.quad([x - r, y, 0], [x, y - r, 0], [x + r, y, 0], [x, y + r, 0], (i + j) % 2 ? '#4d5a63' : '#9c5244'); }
  },
  camino(I, g) {
    I.quad([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], '#b8a888');
    for (let k = 0; k < 14; k++) {
      const [x, y] = I.P(((k * 37) % 9) / 9 - 0.45, ((k * 53) % 9) / 9 - 0.45);
      g.fillStyle = k % 3 ? '#988a70' : '#d8ccb0'; g.fillRect(x, y, 2, 1);
    }
  },
};
// clip [x0, x1, y0, y1]: only that part of the tile (under a wall, the floor reaches up to the wall and does not stick
// out). q: turned with the camera
export function floorSprite(id, clip, q = 0) {
  return cached('f:' + id + (clip ? ':' + clip : '') + ':' + q, () => {
    const [c, g, I] = canvas(q, true);
    if (clip) {
      const [x0, x1, y0, y1] = clip;
      g.beginPath();
      for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) g.lineTo(...I.P(x, y, 0));
      g.clip();
    }
    FLOOR[id](I, g);
    return c;
  });
}

// ---------- Walls ----------
// window: true is the simple window; 'shutters', the one with shutters and a flower box
const WALLS = {
  muro_madera: { col: '#a8764a', kind: 'wood' },
  muro_piedra: { col: '#a09a90', kind: 'stone' },
  muro_entramado: { col: '#efe0c0', kind: 'timber' },
  ventana: { col: '#a8764a', kind: 'wood', window: true },
  ventana_contraventanas: { col: '#efe0c0', kind: 'timber', window: 'shutters' },
  muro_cuadro: { col: '#a8764a', kind: 'wood', painting: true },
  ashlar_wall: { col: '#c8bca4', kind: 'stone' },
  limewash_wall: { col: '#ece8de', kind: 'plaster' },
  iron_bars: { col: '#4a4644', kind: 'plaster' },
  glass_wall: { col: '#b6d0cc', kind: 'glass' },
  brick_wall: { col: '#a4604a', kind: 'stone' },
};
// The walls are thin partitions (T is half the thickness: the wall is 0.24 tiles) that join the walls,
// doors and windows beside them, like the fences. mask: 1 continues toward +x, 2 toward -x, 4 toward +y, 8 toward -y.
export const T = 0.12;
const MID = Math.round(WALL_H / 2);   // the half-timbering's middle beam (like a two-storey wall)
// Stretches of wall of one tile, as boxes [x0, x1, y0, y1] relative to its centre (they are also its collisions).
// If it only continues on one axis (or none), it crosses the whole tile; at a corner, a T or a cross, each
// stretch goes from the centre toward each neighbour.
export function wallRuns(mask) {
  let hasX = mask & 3, hasY = mask & 12;
  if (!hasX && !hasY) hasX = 3;   // loose wall: along x
  const both = hasX && hasY, out = [];
  if (hasX) out.push([both && !(mask & 2) ? -T : -0.5, both && !(mask & 1) ? T : 0.5, -T, T]);
  if (hasY) out.push([-T, T, both && !(mask & 8) ? -T : -0.5, both && !(mask & 4) ? T : 0.5]);
  return out;
}
// Texture of a wall face: face f ('faceL', the plane y = at; 'faceR', the plane x = at; with n = -1, the back
// of that plane) between u0 and u1, from z0 to the top (z0 > 0: the piece above a door).
// `brace`: with diagonal braces. If the face does not face the camera it is not painted.
function faceTexture(I, f, at, n, u0, u1, w, brace, z0 = 0) {
  const nv = f === 'faceL' ? [0, n] : [n, 0];
  if (!I.shows(nv)) return;
  const r = ramp(w.col), L = I.side(nv) === 'left', dk = L ? r.d : r.d2, len = u1 - u0;
  const F = (a, b, v0, v1, col) => I[f](at, a, b, v0, v1, col, n), Q = (u, z) => (f === 'faceL' ? [u, at, z] : [at, u, z]);
  if (w.kind === 'wood') {
    for (let u = Math.ceil(u0 * 4) / 4; u < u1; u += 0.25) F(u, Math.min(u + 0.02, u1), z0, WALL_H, dk);
    for (const z of [z0, MID]) if (z >= z0) F(u0, u1, z, z + 3, dk);
  } else if (w.kind === 'stone') {
    for (let z = 0; z < WALL_H; z += 8) {
      if (z + 8 <= z0) continue;
      const off = (z / 8) % 2 ? 0.17 : 0, lo = Math.max(z, z0);
      F(u0, u1, lo, lo + 1, dk);
      for (let u = -0.5 + off; u < u1; u += 0.34) if (u >= u0) F(u, Math.min(u + 0.03, u1), lo, z + 8, dk);
    }
  } else if (w.kind === 'glass') {
    // Panes between thin iron bars, over a wooden kerb, each with a glint
    const bar = L ? '#59615f' : '#454d4b';
    F(u0, u1, z0, z0 + 6, L ? '#7a6148' : '#5f4a36');
    for (let u = Math.ceil(u0 * 2) / 2; u <= u1; u += 0.5) F(Math.max(u0, u - 0.025), Math.min(u + 0.025, u1), z0, WALL_H, bar);
    for (const z of [z0 + 6, MID, WALL_H - 3]) F(u0, u1, z, z + 2, bar);
    for (let u = Math.ceil(u0 * 2) / 2; u + 0.3 <= u1; u += 0.5) for (const z of [z0 + 14, MID + 8]) F(u + 0.1, u + 0.16, z, z + 14, L ? '#e6f4f2' : '#c4dcd8');
  } else if (w.kind === 'timber') {
    // Light plaster with dark timber framing: a stone plinth, posts at the ends, a beam at the bottom,
    // in the middle and at the top, and a diagonal brace in each half
    const t = ramp(TIMBER), st = ramp(STONE), tc = L ? t.b : t.d, from = Math.max(6, z0), post = Math.min(0.1, len / 2);
    if (!z0) { F(u0, u1, 0, 6, L ? st.b : st.d); F(u0, u1, 3, 4, L ? st.d : st.d2); }
    F(u0, u0 + post, from, WALL_H, tc); F(u1 - post, u1, from, WALL_H, tc);
    F(u0, u1, from, from + 3, tc); F(u0, u1, WALL_H - 4, WALL_H, tc);
    if (MID > from + 3) F(u0, u1, MID, MID + 3, tc);
    for (const [k, z] of [[0.25, 20], [0.65, 30], [0.8, 14], [0.4, MID + 18], [0.75, MID + 30]]) if (z > from + 3 && len > 0.3) I.px(Q(u0 + k * len, z), 0, 0, 2, 1, r.l2);
    if (brace && !z0 && len > 0.6) for (const [a, b] of [[9, MID], [MID + 3, WALL_H - 4]]) I.face([Q(u0 + 0.1, a), Q(u0 + 0.2, a), Q(u1 - 0.1, b), Q(u1 - 0.2, b)], tc);
  }
}
// Simple window: glass with a cross and a wooden frame, on face f (plane at, normal n), centred on the tile
function plainWindow(I, f, at, n = 1) {
  const nv = f === 'faceL' ? [0, n] : [n, 0];
  if (!I.shows(nv)) return;
  const mid = (WIN0 + WIN1) / 2, F = (u0, u1, v0, v1, col) => I[f](at, u0, u1, v0, v1, col, n);
  F(-0.24, 0.24, WIN0 - 2, WIN1 + 2, TIMBER);
  F(-0.19, 0.19, WIN0, WIN1, I.side(nv) === 'left' ? '#7ab8e0' : '#5a98c8');
  F(-0.19, 0.19, WIN1 - 4, WIN1, '#c8ecfa');
  F(-0.02, 0.02, WIN0, WIN1, TIMBER); F(-0.19, 0.19, mid - 1, mid + 1, TIMBER);
}
// A window with glass and a cross, green shutters at the sides and a flower box with flowers underneath
function shutterWindow(I, face, at, n = 1) {
  const nv = face === 'faceL' ? [0, n] : [n, 0];
  if (!I.shows(nv)) return;
  const L = I.side(nv) === 'left', t = ramp(TIMBER), gl = ramp('#8fc8e8'), sh = ramp('#4f8a4a');
  const F = (u0, u1, v0, v1, col) => I[face](at, u0, u1, v0, v1, col, n);
  const tim = L ? t.b : t.d;
  const mid = (WIN0 + WIN1) / 2;
  F(-0.26, 0.26, WIN0 - 2, WIN1 + 2, tim);
  F(-0.21, 0.21, WIN0, WIN1, L ? gl.b : gl.d);
  if (L) F(-0.19, -0.1, mid + 3, WIN1 - 2, gl.l2);
  F(-0.02, 0.02, WIN0, WIN1, tim); F(-0.21, 0.21, mid - 1, mid + 1, tim);
  for (const [a, b] of [[-0.42, -0.28], [0.28, 0.42]]) {
    F(a, b, WIN0 - 3, WIN1 + 3, L ? sh.b : sh.d);
    for (let v = WIN0; v < WIN1; v += 4) F(a + 0.03, b - 0.03, v, v + 1, L ? sh.d : sh.d2);
  }
  F(-0.28, 0.28, WIN0 - 8, WIN0 - 3, L ? '#7a4a2a' : '#5e3820');
  F(-0.28, 0.28, WIN0 - 4, WIN0 - 3, L ? '#8e5a34' : '#6a4226');
  const cols = ['#ff6a8a', '#ffe04a', '#ffffff', '#ff9ab8'];
  for (let i = 0, u = -0.24; u < 0.26; i++, u += 0.12) {
    const p = face === 'faceL' ? [u, at, WIN0 - 1] : [at, u, WIN0 - 1];
    I.px(p, 0, 0, 2, 2, '#3f8a32'); I.px(p, 0, -1, 2, 1, cols[i % cols.length]);
  }
}
// Inside the house all walls are smooth white plaster (no timber framing, plinth or boards)
const PLASTER = { col: '#f4ecdc', kind: 'plaster' };
// A wall stretch [x0, x1, y0, y1] with the texture of its faces (the two long ones and the two ends: depending on
// which way the camera faces, some or others are seen)
function wallRun(I, [x0, x1, y0, y1], w, brace, z0 = 0) {
  I.box(x0, y0, x1, y1, z0, WALL_H, boxCol(w.col));
  if (w.kind === 'plaster') return;
  const alongX = x1 - x0 >= y1 - y0;
  for (const n of [1, -1]) {
    faceTexture(I, 'faceL', n > 0 ? y1 : y0, n, x0, x1, w, alongX && brace, z0);
    faceTexture(I, 'faceR', n > 0 ? x1 : x0, n, y0, y1, w, !alongX && brace, z0);
  }
}
// only: 'x' or 'y' draws only that axis's stretch (inside the house, at a corner only the back wall is seen).
// inner: seen from inside the house: smooth white plaster and the window without shutters or flower box.
// q: turned with the camera (the windows and the picture go on both faces: the one facing the camera is seen)
export function wallSprite(id, mask = 3, only, inner = false, q = 0) {
  return cached(`w:${id}:${mask}:${only || ''}:${+inner}:${q}`, () => {
    const isX = r => r[2] === -T && r[3] === T && !(r[0] === -T && r[1] === T);
    const [c, , I] = tallCanvas(q), def = WALLS[id], w = inner ? { ...def, ...PLASTER } : def, plain = !w.window && !w.painting;
    const runs = wallRuns(mask).filter(r => !only || isX(r) === (only === 'x'));
    const [xr, yr] = [runs.find(r => r[2] === -T && r[3] === T && r[1] - r[0] > 2 * T), runs.find(r => r[0] === -T && r[1] === T && r[3] - r[2] > 2 * T)];
    // From back to front: the part of the y stretch behind the centre, the x stretch and the rest of the y stretch
    if (xr && yr && yr[2] < -T) wallRun(I, [-T, T, yr[2], -T], w, false);
    if (xr) wallRun(I, xr, w, plain && !yr);
    if (yr) wallRun(I, xr ? [-T, T, -T, yr[3]] : yr, w, plain && !xr);
    if (!xr && !yr) wallRun(I, runs[0], w, false);
    // Window or picture on the long face, only in a straight stretch that crosses the tile
    const straight = xr && !yr && xr[0] === -0.5 && xr[1] === 0.5 ? ['faceL', T] : yr && !xr && yr[2] === -0.5 && yr[3] === 0.5 ? ['faceR', T] : null;
    if (straight) for (const n of [1, -1]) {
      const [f, at0] = straight, at = at0 * n;
      if (w.window === true || (w.window && inner)) plainWindow(I, f, at, n);
      else if (w.window === 'shutters') shutterWindow(I, f, at, n);
      if (w.painting) {
        const F = (u0, u1, v0, v1, col) => I[f](at, u0, u1, v0, v1, col, n);
        F(-0.26, 0.26, WIN0, WIN1 - 4, TIMBER); F(-0.21, 0.21, WIN0 + 2, WIN1 - 6, '#7ec2e8');
        F(-0.21, 0.21, WIN0 + 2, WIN0 + 8, '#5aa842'); F(0.05, 0.12, WIN1 - 13, WIN1 - 10, '#ffe08a');
      }
    }
    // The top's coping, a little wider than the wall
    const cap = boxCol(ramp(w.col).d);
    for (const [x0, x1, y0, y1] of runs) I.box(x0 - (x0 > -0.5 ? 0.02 : 0), y0 - (y0 > -0.5 ? 0.02 : 0), x1 + (x1 < 0.5 ? 0.02 : 0), y1 + (y1 < 0.5 ? 0.02 : 0), WALL_H, WALL_H + 2, cap);
    I.flush();
    return inner ? c : outlined(c);   // no outline inside: otherwise, each wall tile would leave a line
  });
}
// Where the windows glow at night (relative to the tile's anchor): at the glass's height
export const WINDOW_Z = (WIN0 + WIN1) / 2;

// Door: a frame with the leaf open and, above the opening, a piece of thin wall up to the top (of the same type
// as the wall beside it, `wall`). `alongX`: the wall follows the x axis (one passes in the y direction)
// closed: the leaf closed inside the frame (with boards and a pull); open, swung into the house.
// bare: seen from inside the house, where the front wall is not drawn: the whole door (frame, lintel,
// leaf and the stone step) without the piece of wall above
export function doorSprite(alongX, wall = 'muro_madera', closed = false, bare = false, q = 0) {
  const w = WALLS[wall] || WALLS.muro_madera;
  return cached(`d:${alongX}:${wall}:${+closed}:${+bare}:${q}`, () => {
    const [c, , I] = tallCanvas(q), fr = boxCol('#7a5030'), leaf = boxCol('#b07a44');
    if (bare) I.box(...(alongX ? [-0.36, -T, 0.36, T + 0.06] : [-T, -0.36, T + 0.06, 0.36]), 0, 2, boxCol(STONE));
    if (alongX) {
      I.box(-0.5, -T, -0.36, T, 0, DOOR_H, fr);
      if (closed) {
        I.box(-0.36, -0.05, 0.36, 0.05, 0, DOOR_H - 4, leaf);
        for (const u of [-0.18, 0, 0.18]) I.faceL(0.05, u, u + 0.02, 0, DOOR_H - 4, '#8a5a30');
        for (const z of [12, DOOR_H - 16]) I.faceL(0.05, -0.36, 0.36, z, z + 2, '#8a5a30');
        I.faceL(0.05, 0.22, 0.28, 28, 31, '#3a2a1a');
      } else I.box(-0.36, -0.1, -0.3, 0.45, 0, DOOR_H - 6, leaf);
      I.box(0.36, -T, 0.5, T, 0, DOOR_H, fr);
    } else {
      I.box(-T, -0.5, T, -0.36, 0, DOOR_H, fr);
      if (closed) {
        I.box(-0.05, -0.36, 0.05, 0.36, 0, DOOR_H - 4, leaf);
        for (const u of [-0.18, 0, 0.18]) I.faceR(0.05, u, u + 0.02, 0, DOOR_H - 4, '#7a4a28');
        for (const z of [12, DOOR_H - 16]) I.faceR(0.05, -0.36, 0.36, z, z + 2, '#7a4a28');
        I.faceR(0.05, 0.22, 0.28, 28, 31, '#3a2a1a');
      } else I.box(-0.1, -0.36, 0.45, -0.3, 0, DOOR_H - 6, leaf);
      I.box(-T, 0.36, T, 0.5, 0, DOOR_H, fr);
    }
    // The wall above the door, with the wooden lintel underneath
    const run = alongX ? [-0.5, 0.5, -T, T] : [-T, T, -0.5, 0.5];
    if (bare) { I.box(run[0], run[2], run[1], run[3], DOOR_H - 4, DOOR_H, fr); I.flush(); return outlined(c); }
    wallRun(I, run, w, false, DOOR_H);
    I.box(run[0], run[2], run[1], run[3], DOOR_H - 4, DOOR_H, fr);
    const cap = alongX ? [-0.5, 0.5, -T - 0.02, T + 0.02] : [-T - 0.02, T + 0.02, -0.5, 0.5];
    I.box(cap[0], cap[2], cap[1], cap[3], WALL_H, WALL_H + 2, boxCol(ramp(w.col).d));
    I.flush();
    return outlined(c);
  });
}

// Hearth with a chimney: the stone column rises up to the eave (the roof continues it above)
// q: which way it faces, seen from the camera (quarter turns)
export function hearthSprite(q = 0) {
  return cached(`hogar:${q}`, () => {
    const c = mk(WALL_W, WALL_CH), g = c.getContext('2d'), I = iso(g, WALL_AX, WALL_AY, 1, q);
    drawHearth(I, g, WALL_H + 2);
    I.flush();
    return outlined(c);
  });
}

// ---------- Roofs: hipped, with a real slope ----------
// Each tile's surface is a fan of triangles around its centre, one for each pair of
// consecutive edge points (corners and the midpoints of the sides). Two neighbouring tiles share the
// points of their common side at the same height, so the faces fit without gaps. Each triangle is
// painted by which way it falls, seen from the camera: down to the left on screen with the base
// colour and rows of tiles; down to the right, darker and also with rows; the faces that fall
// backward, darker or lighter and plain (they are almost never seen: they are edge-on or facing away).
export const ROOF_W = 40, ROOF_H = 210, ROOF_AX = 20, ROOF_AY = 198;   // a taller canvas: the roof goes on the walls and rises
export const ROOF_RISE = 16;          // pixels per height level
export const ROOF_Z0 = WALL_H + 2;    // z of the eave (the roof's edge)
const ROOFS = { tejado_rojo: '#c95a3c', tejado_azul: '#4a6aa8', tejado_paja: '#d8b060', tejado_gris: '#6a6e78', tejado_verde: '#4a8a5a', slab_roof: '#a8a294', glass_roof: '#b6d0cc', upper_floor: '#9a7048' };
const EAVE = 4;     // the eave's edge, in pixels
const ROW = 4;      // spacing between rows of tiles, in z
const RING = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];                      // the edge, in order
const SIDES = { n: ['nw', 'n', 'ne'], e: ['ne', 'e', 'se'], s: ['se', 's', 'sw'], w: ['sw', 'w', 'nw'] };

// The level drawn at the centre. A lone tile (eave on all four sides) rises to level 1:
// at 0.5 it would be almost flat. As it has no neighbours, it does not clash with anyone.
const centerLevel = (h, eaves) => (eaves.n && eaves.e && eaves.s && eaves.w ? Math.max(h.c, 1) : h.c);
// z of the roof surface at the tile's centre (the chimney starts from there)
export const roofTopZ = (h, eaves) => ROOF_Z0 + centerLevel(h, eaves) * ROOF_RISE;

// The tile's points [x, y, z], with the tile centred on the origin. h brings the levels of the corners
// (nw, ne, se, sw) and the centre (c); if it also brings the midpoints of the sides (n, e, s, w) they are used,
// and if not, each midpoint goes halfway between its two corners.
function roofPoints(h, eaves) {
  const z = lvl => ROOF_Z0 + lvl * ROOF_RISE;
  const mid = (k, a, b) => z(typeof h[k] === 'number' ? h[k] : (a + b) / 2);
  return {
    c: [0, 0, roofTopZ(h, eaves)],
    nw: [-0.5, -0.5, z(h.nw)], n: [0, -0.5, mid('n', h.nw, h.ne)], ne: [0.5, -0.5, z(h.ne)], e: [0.5, 0, mid('e', h.ne, h.se)],
    se: [0.5, 0.5, z(h.se)], s: [0, 0.5, mid('s', h.se, h.sw)], sw: [-0.5, 0.5, z(h.sw)], w: [-0.5, 0, mid('w', h.sw, h.nw)],
  };
}
// The plane of triangle (c, p, q): z = zc + a·x + b·y
function plane(c, p, q) {
  const det = p[0] * q[1] - q[0] * p[1], dp = p[2] - c[2], dq = q[2] - c[2];
  return { zc: c[2], a: (dp * q[1] - dq * p[1]) / det, b: (p[0] * dq - q[0] * dp) / det };
}
// Clips segment AB (grid points [x, y]) to triangle T. Returns the two ends or null.
function clipToTri(A, B, T) {
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    const [x1, y1] = T[i], [x2, y2] = T[(i + 1) % 3], [x3, y3] = T[(i + 2) % 3];
    let nx = y1 - y2, ny = x2 - x1;
    if (nx * (x3 - x1) + ny * (y3 - y1) < 0) { nx = -nx; ny = -ny; }   // inward normal
    const fa = nx * (A[0] - x1) + ny * (A[1] - y1), fb = nx * (B[0] - x1) + ny * (B[1] - y1);
    if (fa < 0 && fb < 0) return null;
    if (fa < 0) t0 = Math.max(t0, fa / (fa - fb));
    else if (fb < 0) t1 = Math.min(t1, fa / (fa - fb));
  }
  // It is shortened a hair at each end that touches the edge, so that on rounding it does not peek outside the triangle
  const e = 0.04 / Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (t0 > 0) t0 += e;
  if (t1 < 1) t1 -= e;
  if (t0 >= t1) return null;
  const at = t => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
  return [at(t0), at(t1)];
}
// Rows of tiles of a triangle: contour lines of the plane every ROW pixels of z, with each row's edge
// in shadow (and a light underneath on the south face) and the joints between tiles staggered.
function roofRows(g, I, r, { pl, T, dir }) {
  const { zc, a, b } = pl, zs = T.map(p => p[2]), zmin = Math.min(...zs), zmax = Math.max(...zs);
  const alongY = Math.abs(b) > Math.abs(a);   // the slope goes mostly in y
  const onLevel = (v, L) => (alongY ? [v, (L - zc - a * v) / b] : [(L - zc - b * v) / a, v]);
  const zAt = p => zc + a * p[0] + b * p[1];
  const dark = dir === 's' ? r.d : r.d2;   // 's': falls toward the left of the view; 'e', toward the right
  const seg = (A, B, col, dz = 0) => {
    const s = clipToTri(A, B, T);
    if (s) line(g, ...I.P(s[0][0], s[0][1], zAt(s[0]) + dz), ...I.P(s[1][0], s[1][1], zAt(s[1]) + dz), col);
  };
  for (let k = Math.ceil((zmin - ROOF_Z0) / ROW); k * ROW + ROOF_Z0 < zmax; k++) {
    const L = ROOF_Z0 + k * ROW;
    if (L <= zmin) continue;
    const A = onLevel(-1, L), B = onLevel(1, L);
    seg(A, B, dark);
    if (dir === 's') seg(A, B, r.l, -1);
    for (let u = -0.5 + (k % 2 ? 0.25 : 0); u <= 0.5; u += 0.5) seg(onLevel(u, L - 1), onLevel(u, L - ROW + 1), dark);
  }
}
// A stone chimney on the roof surface, from z0 up to z0 + 24, with a dark cap (q: turned)
function roofChimney(g, I, z0, q) {
  const st = ramp(STONE), s = 0.15, top = Math.min(z0 + 24, ROOF_AY - 2);
  // A little shadow on the tiles, toward the south and the east
  I.quad([-s, s, z0], [s, s, z0], [s + 0.05, 0.4, z0 - 6], [-s + 0.05, 0.4, z0 - 6], 'rgba(30,14,14,.28)');
  I.quad([s, -s, z0], [s, s, z0], [0.4, s + 0.05, z0 - 6], [0.4, -s + 0.05, z0 - 6], 'rgba(30,14,14,.28)');
  const c = mk(ROOF_W, ROOF_H), cg = c.getContext('2d'), J = iso(cg, ROOF_AX, ROOF_AY, 1, q, true);
  J.box(-s, -s, s, s, z0, top - 2, { top: st.l, left: st.b, right: st.d });
  for (let z = z0 + 5; z < top - 4; z += 6) for (const [n, a, b] of [[[0, 1], [-s, s], [s, s]], [[1, 0], [s, -s], [s, s]], [[0, -1], [-s, -s], [s, -s]], [[-1, 0], [-s, -s], [-s, s]]]) J.edge(n, [...a, z], [...b, z], J.side(n) === 'left' ? st.d : st.d2);
  J.box(-s - 0.05, -s - 0.05, s + 0.05, s + 0.05, top - 2, top, { top: st.d, left: st.d, right: st.d2 });
  J.quad([-0.08, -0.08, top], [0.08, -0.08, top], [0.08, 0.08, top], [-0.08, 0.08, top], '#2a2426');
  g.drawImage(outlined(c), 0, 0);
}
// Which way each side of the tile faces, and which side follows each end of its edge (for the corners)
const NORMAL = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const NEXT = { n: ['w', 'e'], e: ['n', 's'], s: ['e', 'w'], w: ['s', 'n'] };
// h: { nw, ne, se, sw, c } levels (multiples of 0.5, from 0 to 4) of the tile's corners and centre
//   (nw = corner (x, y), ne = (x+1, y), se = (x+1, y+1), sw = (x, y+1)); it may also bring n, e, s, w.
// eaves: { n, e, s, w } true where the neighbouring tile in that direction has no roof (n = y-1, e = x+1…)
// chimney: true if there is a hearth underneath (draws the chimney at the centre)
// Returns a ROOF_W×ROOF_H canvas anchored (ROOF_AX, ROOF_AY) at the ground point of the tile's centre.
// q: turned with the camera (the heights and the eaves stay in the world)
export function roofSprite(id, h, eaves, chimney = false, q = 0) {
  const key = `r:${id}:${['nw', 'ne', 'se', 'sw', 'c', 'n', 'e', 's', 'w'].map(k => h[k] ?? '').join(',')}:${+!!eaves.n}${+!!eaves.e}${+!!eaves.s}${+!!eaves.w}:${+!!chimney}:${q}`;
  return cached(key, () => {
    const c = mk(ROOF_W, ROOF_H), g = c.getContext('2d'), I = iso(g, ROOF_AX, ROOF_AY, 1, q, true, SEAM(q)), r = ramp(ROOFS[id] || ROOFS.tejado_rojo);
    const pts = roofPoints(h, eaves), below = p => [p[0], p[1], p[2] - EAVE];
    // The eave's edge: a vertical strip under the edge, on the sides facing the camera
    for (const side of ['n', 'w', 's', 'e']) if (eaves[side] && I.shows(NORMAL[side])) {
      const [p, m, q2] = SIDES[side].map(k => pts[k]);
      I.face([p, m, q2, below(q2), below(m), below(p)], I.side(NORMAL[side]) === 'left' ? r.d2 : mixHex(r.d2, '#000000', 0.18));
    }
    // The surface: a triangle for each pair of consecutive edge points, only those that are seen
    const rows = [], seen = {};
    for (let i = 0; i < 8; i++) {
      const p = pts[RING[i]], q = pts[RING[(i + 1) % 8]], [ax, ay] = I.P(...pts.c), [bx, by] = I.P(...p), [cx, cy] = I.P(...q);
      const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);   // > 0: seen from above
      seen[RING[i] + RING[(i + 1) % 8]] = cross > -1e-6;
      if (cross < 1e-6) continue;   // edge-on or facing away
      // Which way it falls (downhill, -∇z), seen from the camera: toward it on the left ('s') or on the
      // right ('e'); facing away, up to the right ('n') or to the left ('w')
      const pl = plane(pts.c, p, q), flat = Math.abs(pl.a) < 1e-6 && Math.abs(pl.b) < 1e-6;
      const [ux, uy] = I.P(-pl.a, -pl.b, 0).map((v, k) => v - I.P(0, 0, 0)[k]), [du, dv] = [(ux / 16 + uy / 8) / 2, (uy / 8 - ux / 16) / 2];
      const dir = flat ? 'flat' : du + dv > 1e-6 ? (dv >= du ? 's' : 'e') : dv <= du ? 'n' : 'w';
      I.face([pts.c, p, q], { s: r.b, e: r.d, n: r.d2, w: r.l, flat: r.b }[dir]);
      if (dir === 's' || dir === 'e') rows.push({ pl, T: [pts.c, p, q], dir });
    }
    for (const row of rows) roofRows(g, I, r, row);
    // The eaves' outline: the top edge (on the back sides, only if it is in view), and on those
    // that face the camera also the edge and its ends when the next side is another eave
    const L = (p, q2, col = OUTLINE) => line(g, ...I.P(...p), ...I.P(...q2), col);
    for (const side of ['n', 'w', 'e', 's']) if (eaves[side]) {
      const [a, b, c2] = SIDES[side], p = pts[a], m = pts[b], q2 = pts[c2];
      const front = I.shows(NORMAL[side]);
      if (front || seen[a + b]) L(p, m);
      if (front || seen[b + c2]) L(m, q2);
      if (!front) continue;
      L(below(p), below(m)); L(below(m), below(q2));
      if (eaves[NEXT[side][0]]) L(p, below(p));
      if (eaves[NEXT[side][1]]) L(q2, below(q2));
    }
    if (chimney) roofChimney(g, I, pts.c[2], q);
    return c;
  });
}

// ---------- Fences: a post with half bars toward the neighbours (bits: 1 +x, 2 -x, 4 +y, 8 -y) ----------
const FENCES = { valla: '#c8925a', valla_piedra: '#a09a90' };
export function fenceSprite(id, mask, q = 0) {
  return cached(`v:${id}:${mask}:${q}`, () => {
    const [c, , I] = canvas(q), col = boxCol(FENCES[id]), stone = id === 'valla_piedra';
    const h = stone ? 12 : 16, t = stone ? 0.14 : 0.05;
    const rails = stone ? [[0, 12]] : [[5, 7], [11, 13]];
    const rail = (x0, y0, x1, y1) => { for (const [z0, z1] of rails) I.box(x0, y0, x1, y1, z0, z1, col); };
    if (mask & 8) rail(-t, -0.5, t, 0);
    if (mask & 2) rail(-0.5, -t, 0, t);
    I.box(-0.08, -0.08, 0.08, 0.08, 0, h + 2, col);
    if (mask & 1) rail(0, -t, 0.5, t);
    if (mask & 4) rail(-t, 0, t, 0.5);
    I.flush();
    return outlined(c);
  });
}

// A post (its icon): a timber on its stone, or a pillar with its base and its capital
export function postSprite(id, q = 0) {
  return cached(`po:${id}:${q}`, () => {
    const [c, , I] = canvas(q), stone = id !== 'post', col = boxCol(WALLS[id === 'stone_column' ? 'ashlar_wall' : stone ? 'muro_piedra' : 'muro_madera'].col), foot = boxCol(WALLS.muro_piedra.col), r = stone ? 0.2 : 0.11;
    I.box(-r - 0.1, -r - 0.1, r + 0.1, r + 0.1, 0, stone ? 5 : 3, foot);
    I.box(-r, -r, r, r, stone ? 5 : 3, WALL_H - 4, col);
    I.box(-r - (stone ? 0.1 : 0.22), -r - (stone ? 0.1 : 0.02), r + (stone ? 0.1 : 0.22), r + (stone ? 0.1 : 0.02), WALL_H - 4, WALL_H, col);
    I.flush();
    return outlined(c);
  });
}

// A water pipe (its icon): a length of dark iron on the ground with a coupling, and a riser with its elbow at one end
export function pipeSprite(q = 0) {
  return cached(`pipe:${q}`, () => {
    const [c, , I] = canvas(q), iron = boxCol('#4f5254'), ring = boxCol('#6e6a62');
    I.box(-0.5, -0.05, 0.36, 0.05, 0, 4, iron);
    I.box(-0.06, -0.07, 0.06, 0.07, 0, 5, ring);
    I.box(0.33, -0.06, 0.45, 0.06, 0, 22, iron);
    I.box(0.31, -0.08, 0.47, 0.08, 22, 25, ring);
    I.flush();
    return outlined(c);
  });
}

// The doorway with its bell (its icon)
export function bellSprite(q = 0) {
  return cached(`bell:${q}`, () => {
    const [c, , I] = canvas(q), col = boxCol(WALLS.muro_piedra.col), dark = boxCol('#6f5a34');
    I.box(-0.5, -0.12, -0.28, 0.12, 0, WALL_H, col);
    I.box(-0.28, -0.12, 0.28, 0.12, 22, WALL_H, col);
    I.box(-0.4, -0.14, -0.2, 0.14, WALL_H, WALL_H + 12, col);
    I.box(-0.16, -0.1, 0.16, 0.1, WALL_H + 3, WALL_H + 9, dark);
    I.box(0.28, -0.12, 0.5, 0.12, 0, WALL_H, col);
    I.box(0.2, -0.14, 0.4, 0.14, WALL_H, WALL_H + 12, col);
    I.box(-0.42, -0.16, 0.42, 0.16, WALL_H + 12, WALL_H + 15, col);
    I.flush();
    return outlined(c);
  });
}

// The iron bars and the cell's door (their icons): a sill, a beam and what is between, a leaf with its lock for the door
export function barsSprite(door = false, q = 0) {
  return cached(`bars:${+door}:${q}`, () => {
    const [c, , I] = canvas(q), iron = boxCol('#4a4644'), st = boxCol(WALLS.muro_piedra.col), wd = boxCol('#7a5030');
    I.box(-0.5, -0.12, 0.5, 0.12, 0, 3, st);
    I.box(-0.5, -0.1, 0.5, 0.1, WALL_H - 4, WALL_H, wd);
    for (const z of [12, 24]) I.box(-0.5, -0.03, 0.5, 0.03, z, z + 1.5, iron);
    for (let i = 0; i < 8; i++) { const x = -0.44 + i * 0.125; I.box(x - 0.02, -0.02, x + 0.02, 0.02, 3, WALL_H - 4, iron); }
    if (door) { for (const x of [-0.42, 0.36]) I.box(x, -0.05, x + 0.06, 0.05, 0, WALL_H - 4, iron); I.box(0.14, -0.08, 0.34, 0.08, 15, 21, iron); }
    I.flush();
    return outlined(c);
  });
}

// The city's pieces with an opening (their icons): a piece of wall and, in it, what they have
export const CITY_ICONS = new Set(['shop_window', 'french_window', 'rose_window', 'stone_arch', 'glass_door', 'street_door', 'iron_balcony', 'wood_balcony']);
export function citySprite(id, q = 0) {
  return cached(`city:${id}:${q}`, () => {
    const [c, g, I] = canvas(q), st = boxCol('#d6cdba'), wall = boxCol('#ece8de'), iron = boxCol('#3b4144'), H = WALL_H, at = T + 0.001, F = (u0, u1, v0, v1, col) => I.faceL(at, u0, u1, v0, v1, col, 1);
    const dot = (u, v, r, col) => { const [x, y] = I.P(u, at, v), [x1] = I.P(u + r, at, v), [, y1] = I.P(u, at, v + r * 34); g.fillStyle = col; g.beginPath(); g.ellipse(x, y, Math.abs(x1 - x), Math.abs(y1 - y), 0.2, 0, 7); g.fill(); };
    if (id === 'iron_balcony') {
      I.box(-0.5, -0.5, 0.5, 0.5, 8, 12, st);
      for (let i = 0; i < 7; i++) { const u = -0.46 + i * 0.153; I.box(u - 0.015, 0.45, u + 0.015, 0.48, 12, 30, iron); I.box(0.45, u - 0.015, 0.48, u + 0.015, 12, 30, iron); }
      I.box(-0.5, 0.44, 0.5, 0.49, 30, 32, iron); I.box(0.44, -0.5, 0.49, 0.5, 30, 32, iron);
      I.flush(); return outlined(c);
    }
    if (id === 'wood_balcony') {
      const wd = boxCol('#8a5f3c'), dk = boxCol('#6a4a31');
      I.box(-0.5, -0.5, 0.5, 0.5, 8, 11, wd);
      for (let i = 0; i < 6; i++) { const u = -0.42 + i * 0.165; I.box(u - 0.025, 0.44, u + 0.025, 0.48, 11, 28, wd); I.box(0.44, u - 0.025, 0.48, u + 0.025, 11, 28, wd); }
      I.box(-0.5, 0.42, 0.5, 0.5, 28, 32, dk); I.box(0.42, -0.5, 0.5, 0.5, 28, 32, dk);
      I.flush(); return outlined(c);
    }
    if (id === 'stone_arch') {
      I.box(-0.5, -T, -0.3, T, 0, H, st); I.box(0.3, -T, 0.5, T, 0, H, st); I.box(-0.3, -T, 0.3, T, H - 10, H, st);
      I.box(-0.3, -T, -0.18, T, H - 16, H - 10, st); I.box(0.18, -T, 0.3, T, H - 16, H - 10, st);
      I.flush(); return outlined(c);
    }
    I.box(-0.5, -T, 0.5, T, 0, H, id === 'rose_window' ? st : wall); I.flush();
    if (id === 'shop_window') { F(-0.5, 0.5, 8, H - 10, '#27302f'); F(-0.45, 0.45, 10, H - 12, '#8fb8c4'); F(-0.35, -0.2, 14, H - 16, '#c8e2ea'); F(-0.5, 0.5, H - 9, H - 2, '#27302f'); F(-0.4, 0.4, H - 6, H - 5, '#c9a457'); }
    else if (id === 'french_window') { F(-0.34, 0.34, 0, H - 6, '#d6cdba'); F(-0.28, 0.28, 0, H - 9, '#f2efe6'); for (const [a, b] of [[-0.24, -0.03], [0.03, 0.24]]) F(a, b, 12, H - 12, '#7ab8e0'); for (let i = 0; i < 8; i++) F(-0.36 + i * 0.1, -0.34 + i * 0.1, 0, 15, '#2c3234'); F(-0.38, 0.38, 15, 17, '#2c3234'); }
    else if (id === 'rose_window') { dot(0, H * 0.55, 0.36, '#b3a88f'); dot(0, H * 0.55, 0.3, '#7c2723'); dot(0, H * 0.55, 0.2, '#26407a'); dot(0, H * 0.55, 0.09, '#d8a83a'); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4, p = I.P(Math.cos(a) * 0.3, at, H * 0.55 + Math.sin(a) * 10), s = I.P(-Math.cos(a) * 0.3, at, H * 0.55 - Math.sin(a) * 10); line(g, ...p, ...s, '#d6cdba'); } }
    else if (id === 'glass_door') { F(-0.3, 0.3, 0, H - 9, '#27302f'); F(-0.24, 0.24, 3, H - 12, '#8fb8c4'); F(-0.18, -0.08, 8, H - 18, '#c8e2ea'); F(0.14, 0.19, 14, 22, '#c9ccce'); }
    else { F(-0.34, 0.34, 0, H - 7, '#d6cdba'); F(-0.27, 0.27, 0, H - 11, '#3f5a48'); for (const [a, b] of [[-0.21, -0.03], [0.03, 0.21]]) { F(a, b, 4, 15, '#335040'); F(a, b, 18, H - 21, '#335040'); F(a, b, H - 18, H - 13, '#1c2422'); } F(-0.03, 0.03, 16, 18, '#d8a83a'); }
    return outlined(c);
  });
}
// Icon of a building piece for the palette: what is drawn in the sprite (without the empty canvas),
// shrunk so it fits whole and centred in 36×36
export function pieceIcon(img) {
  const c = mk(36, 36), g = c.getContext('2d'), d = img.getContext('2d').getImageData(0, 0, img.width, img.height).data;
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if (d[(y * img.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return c;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(34 / w, 34 / h, 1);
  g.imageSmoothingEnabled = false;
  g.drawImage(img, x0, y0, w, h, Math.round(18 - (w * k) / 2), Math.round(18 - (h * k) / 2), Math.round(w * k), Math.round(h * k));
  return c;
}
