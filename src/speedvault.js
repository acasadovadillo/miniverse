// The speed vault (the user, 2026-12-12: «al saltar vallas de madera el personaje en vez de saltar normal haga una animación
// de pasavallas de parkour, o speed vault»). On foot, Space with a fence, a closed gate or a low stone wall ahead: the jump
// is the jump of always (entities.js jump: as high, as long, and what is low is passed only while high, HOP), drawn as a
// vault: one hand on the top rail, the body turned on its side and the legs swung over together, the feet down on the far
// side running on (three/vault3d.js, three/actors.js). Planned at the jump's first step from how it goes (planVault): only
// when the hop clears what is ahead at this speed, by the hop's own sums, so the body never vaults what it then bumps into;
// else the plain jump. ?vault=0: never (the plain jump, as before).
// Slower than that (a stroll, or standing against the fence, touching it: from any farther a jump standing still is a jump on
// the spot; the user, 2026-12-26: «only if I am literally up against the fence»), the vault carries the body over by itself: assistVault plans it
// at the least speed that clears it, and entities.js holds that speed (go) until the far side (out), whatever the keys say. The
// user, 2026-12-26: «I want the fence always jumped with the parkour animation, even at the slowest speed».
// V = { seq, s, D, mid, hx, hy, rail, t, v, cut }:
//   s      +1 the left hand on the rail (the body leans left, the legs go over on the right), -1 the right hand
//   D      s from the jump to the feet down on the far side, as drawn (the jump itself lasts AIR: after D the body is drawn
//          on the ground running, actors.js, and the steps sound, entities.js)
//   mid    s from the jump to the hips over the rail
//   hx, hy where the hand goes (the world's x, y), rail: the height of the top rail over the ground there, m
//   t      s since the jump; cut: the t it was cut at (the keys let go before the rail, or a stop: it fades out, CUT_S)
//   v      m/s at the jump (only here: whether it still goes)
//   seq, cutAt  another player's only (live.js): the count of their vault, and the t their game cut it at, met by our clock
// Other players see it by st.vt (live.js): [seq, s, D, mid, hx, hy, rail, t, cut] while it lasts (t how far it has gone,
// cut only once cut), then only seq (0 before the first one); a game from before sends none and sees the plain jump, and
// one from before the t and the cut reads the first seven and draws it whole from its message.
import { apagada } from './opciones.js';

const OFF = apagada('vault');
// minV: m/s, slower than this a jump is a hop on the spot (a stroll goes at 1.4: it vaults). hand: m along the rail from
// where the hips cross it to where the hand goes. land: s from the hips over the rail to the feet down, at 0 m/s, less per
// m/s, within [landMin, landMax]; D within [dMin, dMax] and never past the jump. margin: s before the hop would come down
// to HOP over the far side (a vault planned that close might scrape: the plain jump). rail: the top rail of what has none
// marked (scenes.js: a wooden fence 0.82, a gate's leaf 0.83, a stone wall 0.62). hipOver: m the hips go over the rail at
// the top of the vault (three/actors.js lifts the drawn body to it). cutV: the speed falling under this share of v before
// the rail cuts it. postPad: m, with only posts ahead (no rail, no shut leaf), the way must go this close to a post's own
// footprint, not the body's (brushing one is a jump past it, not a vault over it). goV: the speeds a carried vault is tried at,
// m/s, the slowest first; goNear, goStill: how far ahead of the body's edge the fence may be for it, m, walking and standing;
// goSquare: how square on to the rail the way must go for it (the cosine: along a fence, no)
export const VAULT = { minV: 1.2, hand: 0.28, land: 0.34, landK: 0.025, landMin: 0.18, landMax: 0.3, dMin: 0.45, dMax: 0.72, margin: 0.03, rail: 0.82, hipOver: 0.32, cutV: 0.5, CUT_S: 0.15, goV: [2.2, 2.6, 3, 3.4, 3.8], goNear: 0.9, goStill: 0.08, goSquare: 0.5, fpDip: 0.07, fpTilt: 0.07, postPad: 0.06 };

// Where a ray from (x, y) along (dx, dy) goes into and out of a low thing's footprint grown by radius (a circle's r, a
// box's sides): [in, out] in m along it, or null
function rayHit(c, x, y, dx, dy, radius) {
  if (c.r !== undefined) {
    const R = c.r + radius, ox = x - c.x, oy = y - c.y, b = ox * dx + oy * dy, cc = ox * ox + oy * oy - R * R, disc = b * b - cc;
    if (disc < 0) return null;
    const s = Math.sqrt(disc);
    return [-b - s, -b + s];
  }
  if (c.x0 === undefined) return null;
  let t0 = -Infinity, t1 = Infinity;
  for (const [p, d, lo, hi] of [[x, dx, c.x0 - radius, c.x1 + radius], [y, dy, c.y0 - radius, c.y1 + radius]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return null; continue; }
    let a = (lo - p) / d, b = (hi - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

// Whether the way really crosses a rail or a shut leaf (a box): grown by the body's radius across its thickness, but only by
// postPad along its length, so that running through an open gate a little off its middle, past the end of the fence's
// rail beside it, is not a vault over that rail's end
function railCrossed(c, x, y, dx, dy, radius) {
  const alongX = c.x1 - c.x0 >= c.y1 - c.y0, gx = alongX ? VAULT.postPad : radius, gy = alongX ? radius : VAULT.postPad;
  const h = rayHit({ x0: c.x0 - gx, x1: c.x1 + gx, y0: c.y0 - gy, y1: c.y1 + gy }, x, y, dx, dy, 0);
  return !!h && h[1] > 0;
}

// The vault of a jump on foot just begun at (x, y) going (vx, vy) m/s, up at vz with gravity g; HOP: how high the feet must
// be for the low things to be passed (entities.js); radius: the body's. near: the colliders round it (scenes.js
// collidersNear). rightBusy: something in the right hand (the left goes on the rail then). Null: a plain jump
export function planVault(x, y, vx, vy, vz, g, hop, radius, near, rightBusy = false) {
  if (OFF || !near?.length) return null;
  const v = Math.hypot(vx, vy), disc = vz * vz - 2 * g * hop;
  if (v < VAULT.minV || !(disc > 0)) return null;
  const dx = vx / v, dy = vy / v, sq = Math.sqrt(disc), ta = (vz - sq) / g, tb = (vz + sq) / g, reach = v * tb;
  // (what is low and ahead within what the hop can reach while high: the nearest, and what touches it, a post and its rails)
  const hits = [];
  for (const c of near) {
    if (!c.low || c.obb || c.top !== undefined || c.mattress || c.dig || c.pond) continue;
    const h = rayHit(c, x, y, dx, dy, radius);
    if (!h || h[1] <= 0 || h[0] > reach) continue;
    hits.push({ c, a: Math.max(0, h[0]), b: h[1] });
  }
  if (!hits.length) return null;
  hits.sort((p, q) => p.a - q.a);
  // (the nearest run of what touches, worth a vault: with a rail or a shut leaf in it; posts alone only if the way goes over
  // one itself, not past it, and never a gate's (scenes.js gatePost): an open gate is gone through, not vaulted, however
  // near its posts the body runs. A run passed by goes on to the next)
  let over = null, tin = 0, tout = 0;
  for (let i = 0; i < hits.length && !over;) {
    const run = [hits[i]];
    let b = hits[i].b, j = i + 1;
    for (; j < hits.length && hits[j].a <= b + 0.05; j++) { b = Math.max(b, hits[j].b); run.push(hits[j]); }
    if (run.some(o => (o.c.x0 !== undefined && railCrossed(o.c, x, y, dx, dy, radius)) || (!o.c.gatePost && rayHit(o.c, x, y, dx, dy, VAULT.postPad)?.[1] > 0))) { over = run; tin = run[0].a; tout = b; }
    i = j;
  }
  if (!over) return null;
  // (the hop's sums: against it, the body waits there till the feet are over HOP (ta), and must be past it before they
  // come down to HOP again (tb))
  const tOver = Math.max(tin / v, ta), exit = tOver + (tout - tin) / v;
  if (exit > tb - VAULT.margin) return null;
  const mid = tOver + (tout - tin) / 2 / v, air = 2 * vz / g;
  const land = Math.max(VAULT.landMin, Math.min(VAULT.landMax, VAULT.land - VAULT.landK * v));
  let D = Math.max(VAULT.dMin, Math.min(VAULT.dMax, mid + land));
  D = Math.max(Math.min(D, air - 0.02), Math.min(air, mid + 0.12));
  // (the line of what is crossed: a rail's long side; a post alone, across the way)
  const box = over.find(o => o.c.x0 !== undefined)?.c;
  let tx = -dy, ty = dx;
  if (box) { const alongX = box.x1 - box.x0 >= box.y1 - box.y0; tx = alongX ? 1 : 0; ty = alongX ? 0 : 1; }
  // (the hand on the side the line is nearer: going across it slanted to the right, its left part comes first. Straight
  // across, or with something in the right hand, the left)
  const lx = dy, ly = -dx;   // (the body's left, going (dx, dy): three/ik.js, a person faces +z with its left +x)
  let nx = -ty, ny = tx;
  if (nx * dx + ny * dy < 0) { nx = -nx; ny = -ny; }
  const lat = nx * lx + ny * ly;
  const s = rightBusy || Math.abs(lat) < 0.15 ? 1 : lat > 0 ? 1 : -1;
  if (tx * lx * s + ty * ly * s < 0) { tx = -tx; ty = -ty; }
  const dm = (tin + tout) / 2, cx = x + dx * dm, cy = y + dy * dm;
  const rails = over.filter(o => (box ? o.c.x0 !== undefined : true) && o.c.rail > 0).map(o => o.c.rail);
  return { s, D, mid, hx: cx + tx * VAULT.hand, hy: cy + ty * VAULT.hand, rail: rails.length ? Math.max(...rails) : VAULT.rail, t: 0, v, near: tin, out: exit, sq: Math.abs(tx * dy - ty * dx) };
}
// The vault that carries the body over, when the jump alone would not clear what is ahead (planVault, null): going (dx, dy), of
// length 1, at v m/s, still: no key held. The same plan with go = { x, y } to hold V.v along until V.out, or null
export function assistVault(x, y, dx, dy, v, still, vz, g, hop, radius, near, rightBusy = false) {
  for (const s of VAULT.goV) {
    if (s < v) continue;
    const V = planVault(x, y, dx * s, dy * s, vz, g, hop, radius, near, rightBusy);
    if (!V) continue;
    if (V.near > (still ? VAULT.goStill : VAULT.goNear) || V.sq < VAULT.goSquare) return null;
    V.go = { x: dx, y: dy };
    return V;
  }
  return null;
}

// How far through the vault, 0 at the jump, 0.5 the hips over the rail, 1 the feet down (by time: the halves need not last
// as long, the first goes by how far the rail was)
export function vaultU(V) {
  const t = Math.max(0, V.t);
  if (t < V.mid) return 0.5 * t / Math.max(0.01, V.mid);
  return Math.min(1, 0.5 + 0.5 * (t - V.mid) / Math.max(0.01, V.D - V.mid));
}
const smooth = k => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
// How much of the vault is drawn (in from the take-off, out on landing; and out over CUT_S once cut)
export function vaultW(V) {
  const u = vaultU(V), w = Math.min(smooth(u / 0.12), smooth((1 - u) / 0.14));
  return V.cut !== undefined ? w * (1 - smooth((V.t - V.cut) / VAULT.CUT_S)) : w;
}
// The drawn height over the floor of a vault's body at z (m over the ground, with floor under it): the jump's own while
// it is lower, at most peak·sin(πu) (peak, actors.js: the hips at hipOver over the rail; a dip in first person); after the
// feet are down, on the floor while the jump still goes
export function vaultZ(V, z, floor, peak) {
  const u = vaultU(V), lift = V.t >= V.D ? 0 : peak * Math.sin(Math.PI * u), w = V.cut !== undefined ? 1 - smooth((V.t - V.cut) / VAULT.CUT_S) : 1;
  const drawn = floor + Math.min(z - floor, lift);
  return z + (drawn - z) * w;
}
// First person (engine.js): the view rolled a little to the hand's side, over the rail
export function vaultTilt(V) { return V.s * VAULT.fpTilt * Math.sin(Math.PI * vaultU(V)) * vaultW(V); }
// The wrist on the rail (by IK, three/actors.js), 0..1: from a little before the hips get to the rail (as far before as the
// arm reaches at this speed) to a little after
export function vaultHandW(V) {
  const v = Math.max(1, V.v || 3), a = V.mid - 0.42 / v, b = V.mid + 0.3 / v;
  return Math.min(smooth((V.t - (a - 0.08)) / 0.08), smooth((b + 0.1 - V.t) / 0.1));
}
// Over the network (st.vt, live.js): the vault going on (V), all of it, how far it has gone and, once cut, when; after it,
// the count of the last one only. (Never a null in it: a game from before wants every element a number)
const r2 = v => Math.round(v * 100) / 100;
export const vaultNet = (V, seq) => {
  if (!V) return seq || 0;
  const a = [seq, V.s, r2(V.D), r2(V.mid), r2(V.hx), r2(V.hy), r2(V.rail), r2(Math.max(0, V.t))];
  if (V.cut !== undefined) a.push(r2(V.cut));
  return a;
};
// Another player's, from st.vt: checked (a bad message is no vault). Its clock from how far it had gone when sent (a game
// from before sends none: from 0), lag s behind (live.js: drawn from the timed buffer, the jump shows INTERP.DELAY late)
export function vaultFromNet(a, lag = 0) {
  if (!Array.isArray(a) || a.length < 7 || !a.every(Number.isFinite)) return null;
  const [, s, D, mid, hx, hy, rail, t] = a;
  if (!(D > 0.2 && D < 1.2) || !(mid > 0 && mid < D) || !(rail > 0 && rail < 1.6)) return null;
  const V = { s: s < 0 ? -1 : 1, D, mid, hx, hy, rail, t: (t >= 0 ? Math.min(t, D + 0.5) : 0) - lag, v: 0 };
  vaultCutNet(V, a);
  return V;
}
// A later message of the same vault (or its first): cut short in their game, at their t. Drawn as theirs, faded from when
// our clock gets there (three/actors.js), so both see it cut at the same point of it
export function vaultCutNet(V, a) {
  const c = Array.isArray(a) ? a[8] : undefined;
  if (V && V.cutAt === undefined && Number.isFinite(c) && c >= 0 && c < V.D + 0.5) V.cutAt = c;
}
