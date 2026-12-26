// 2:1 isometric drawing (32×16 pixel tile) for the interface icons, and the camera's turn
// (VIEW) with which the map and the logic go from the screen to the world.
import { poly, ramp, line, ellipse } from './util.js';

export const HW = 16, HH = 8;
export const STEPS = 16;
// Cosine and sine of a turn of n steps (toward -y → -x, like (x, y) → (y, -x) every quarter turn), without
// rounding errors on the quarter turns
function turnOf(n) {
  const a = (-n * 2 * Math.PI) / STEPS, snap = v => (Math.abs(v) < 1e-9 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-9 ? Math.sign(v) : v);
  return [snap(Math.cos(a)), snap(Math.sin(a))];
}
const rotate = (x, y, c, s) => [x * c - y * s, x * s + y * c];

export const VIEW = { r: 0, c: 1, s: 0 };
// Continuous turn (in radians, the same direction as turnOf): the map uses it to turn with the 3D camera
export function setViewAngle(a) {
  VIEW.c = Math.cos(a); VIEW.s = Math.sin(a);
  VIEW.r = ((Math.round((-a * STEPS) / (2 * Math.PI)) % STEPS) + STEPS) % STEPS;
}
// From the world to the camera's view and back (it also works for directions)
export const toView = (x, y) => rotate(x, y, VIEW.c, VIEW.s);
export const fromView = (x, y) => rotate(x, y, VIEW.c, -VIEW.s);

// Helper to draw isometric figures on a canvas with origin (ox, oy).
// `s` shrinks the drawing (it is used to make icons with the same code as the sprites).
// `q` turns the object (in camera steps) to see it from another side. Unturned everything is painted at once,
// in the code's order; turned, the pieces are noted and flush() paints them from back to front (each with
// its 3D box) — except with `now`, for what does not hide itself (floors, roofs). The faces that
// end up facing away are not painted. `grow` widens in plan (not in height): with the camera between two quarter
// turns, the tiles fall between pixels and, on rounding where each is drawn, lines would be left between them.
export const SEAM = q => (q % (STEPS / 4) ? 1.07 : 1);
export function iso(g, ox, oy, s = 1, q = 0, now = false, grow = 1) {
  const [c, sn] = turnOf(q), R = (x, y) => rotate(x * grow, y * grow, c, sn);
  const V = (x, y, z = 0) => [ox + (x - y) * HW * s, oy + ((x + y) * HH - z) * s];   // already in the view
  const P = (x, y, z = 0) => { [x, y] = R(x, y); return V(x, y, z); };
  const ops = [], defer = q % STEPS !== 0 && !now;
  const toCam = rotate(1, 1, c, -sn);   // toward the camera, in the object
  // Box (in the object) of some points [x, y, z]
  const bounds = pts => {
    const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const [x, y, z = 0] of pts) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z); }
    return b;
  };
  const run = (pts, draw) => { if (defer) ops.push({ b: bounds(pts), draw, i: ops.length }); else draw(); };
  // Does a face with normal n ([x, y], in the object) face the camera? And on which side of the view it ends up
  const shows = n => { const [a, b] = R(...n); return a + b > 1e-6; };
  const side = n => { const [a, b] = R(...n); return a + b <= 1e-6 ? null : b >= a ? 'left' : 'right'; };
  return {
    P, q, shows, side,
    // A line on a face with normal n: only if that face faces the camera
    edge: (n, a, b, col) => { if (shows(n)) run([a, b], () => line(g, ...P(...a), ...P(...b), col)); },
    quad: (a, b, cc, d, col) => run([a, b, cc, d], () => poly(g, [P(...a), P(...b), P(...cc), P(...d)], col)),
    // Polygon with any number of points [x, y, z]
    face: (pts, col) => run(pts, () => poly(g, pts.map(p => P(...p)), col)),
    // Box: the sides facing the camera (col.left or col.right depending on where they end up) and the top
    box(x0, y0, x1, y1, z0, z1, col) {
      run([[x0, y0, z0], [x1, y1, z1]], () => {
        for (const [n, a, b] of [[[0, 1], [x0, y1], [x1, y1]], [[1, 0], [x1, y0], [x1, y1]], [[0, -1], [x0, y0], [x1, y0]], [[-1, 0], [x0, y0], [x0, y1]]]) {
          const sd = side(n);
          if (sd) poly(g, [P(...a, z0), P(...b, z0), P(...b, z1), P(...a, z1)], sd === 'left' ? col.left : col.right);
        }
        poly(g, [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], col.top);
      });
    },
    // Flat faces: plane y = at with the normal toward +y (or -y with n = -1), or plane x = at toward +x (or -x)
    faceL: (y, u0, u1, v0, v1, col, n = 1) => { if (shows([0, n])) run([[u0, y, v0], [u1, y, v1]], () => poly(g, [P(u0, y, v0), P(u1, y, v0), P(u1, y, v1), P(u0, y, v1)], col)); },
    faceR: (x, u0, u1, v0, v1, col, n = 1) => { if (shows([n, 0])) run([[x, u0, v0], [x, u1, v1]], () => poly(g, [P(x, u0, v0), P(x, u1, v0), P(x, u1, v1), P(x, u0, v1)], col)); },
    // Line, oval and rectangle of pixels at points of the object (dx, dy: offset in pixels)
    line: (a, b, col) => run([a, b], () => line(g, ...P(...a), ...P(...b), col)),
    ellipse: (p, rx, ry, col, dx = 0, dy = 0) => run([p], () => { const [x, y] = P(...p); ellipse(g, x + dx, y + dy, rx, ry, col); }),
    px: (p, dx, dy, w, h, col) => run([p], () => { const [x, y] = P(...p); g.fillStyle = col; g.fillRect(Math.round(x + dx), Math.round(y + dy), w, h); }),
    // Paints what was noted (if the object is turned), from back to front
    flush() { for (const op of depthOrder(ops, toCam)) op.draw(); ops.length = 0; },
  };
}

// Drawing order of the pieces of a turned object: the one behind goes first. If they overlap in plan,
// the lower one; if not, the one further from the camera along the axes that separate them; when
// in doubt, the code's order. `cam`: where the camera is, in the object.
const E = 1e-6;
function behind(a, b, cam) {
  const ox = a.x0 < b.x1 - E && b.x0 < a.x1 - E, oy = a.y0 < b.y1 - E && b.y0 < a.y1 - E;
  if (ox && oy) return a.z1 <= b.z0 + E ? -1 : b.z1 <= a.z0 + E ? 1 : 0;
  const sx = a.x1 <= b.x0 + E ? -1 : b.x1 <= a.x0 + E ? 1 : 0, sy = a.y1 <= b.y0 + E ? -1 : b.y1 <= a.y0 + E ? 1 : 0;
  const k = sx * cam[0] + sy * cam[1];
  return Math.abs(k) < 1e-6 ? 0 : Math.sign(k);
}
function depthOrder(ops, cam) {
  const n = ops.length, after = ops.map(() => []), need = new Int32Array(n);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const c = behind(ops[i].b, ops[j].b, cam);
    if (c < 0) { after[i].push(j); need[j]++; } else if (c > 0) { after[j].push(i); need[i]++; }
  }
  // Kahn: among those that can already go, the first in the code
  const out = [], ready = [], done = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (!need[i]) ready.push(i);
  while (out.length < n) {
    if (!ready.length) { const k = done.findIndex(v => !v); need[k] = 0; ready.push(k); }   // a cycle: it is broken
    ready.sort((a, b) => a - b);
    const i = ready.shift();
    if (done[i]) continue;
    done[i] = 1;
    out.push(ops[i]);
    for (const j of after[i]) if (--need[j] === 0) ready.push(j);
  }
  return out;
}
export const boxCol = hex => { const r = ramp(hex); return { top: r.l, left: r.b, right: r.d }; };
