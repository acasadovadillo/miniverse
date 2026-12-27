// Climbing (the user, 2026-12-26: «I want the character to be able to climb… the code must somehow detect how high the surface
// I want to climb is, and play a different animation»). On foot, Space facing something one could stand on, up against it:
// instead of the jump on the spot, the body goes up. How, by how high its edge is over the feet (KINDS): a step up; both
// hands on it and a push up (a car's bonnet, a table); hands on the edge, a pull up with the feet on its side (a car's roof);
// or crouch, jump with the arms stretched, catch the edge and pull up (the eaves of a low house, a bare wall). Higher than
// that, farther, or with no room to stand up there: the plain jump. A fence is vaulted, as always (speedvault.js, first).
//
// How high things are comes from what is drawn, never from their colliders: a field of heights per model (HEIGHTS.of, set by
// three/climb3d.js from the model's own triangles, only what is wide enough to stand on), a house's roof by the function it
// is drawn with (world/roof.js), a wall with no roof by its top. Everything here is in world heights («abs»), m; the player's
// z is over the ground at its feet (groundOf).
//
// C, a climb: { seq, kind, T, t, ex, ey, eh, fx, fy, h, d, L, k, off, hl, hr }
//   kind        its KINDS index; T: how long, s; t: s since it began
//   ex, ey, eh  the middle of the edge the hands go to, in the world, and its height
//   fx, fy      the way up, square to the edge; h: the edge over the feet at the start, d: how far ahead it was
//   L, k        how far in from the edge one ends up standing, and how much the surface rises per m in from it
//   b           how much it bulges in between over the straight line (a bonnet's rounded front)
//   off         how far to the left of the body's line the climb goes (to have both hands on it, by a corner)
//   hw, hl, hr  half the distance between the hands; the surface's height under each (left, right), abs
// Other players see it by st.cl (live.js), as the vault by st.vt. ?climb=0: never (the plain jump, as before).
import { apagada } from './opciones.js';
import { ITEMS } from './items.js';
import { PIECES } from './pieces.js';
import { CHUNK } from './world/gen.js';
import { roofShape, roofPitch, ROOF_LOOK, WALL_TOP } from './world/roof.js';
import { UPPER } from './world/storey.js';

export const CLIMB_ON = !apagada('climb');
// Model name → { x0, z0, nx, nz, c, h: Float32Array, lo, top } (its heights over its own ground, 0: nothing to stand on), or null
export const HEIGHTS = { of: null };
export const KINDS = ['low', 'mid', 'high', 'hang'];
// low, mid, high, hang: up to how high each goes, m over the feet; min: under it one just steps or jumps. near: how far ahead of
// the body's middle the edge may be, m (a car's side and the body's own radius are 0.45), and per m/s more; back: an eave may be
// behind one, who stands against the wall under it. turn: how askew to the edge one may face, rad. step: what the feet go up by
// themselves; room: to stand up there under something, m. in: how far in from the edge one ends up, m, at most
export const CLIMB = { min: 0.3, low: 0.5, mid: 1.35, high: 2.15, hang: 2.98, near: 0.66, perV: 0.07, back: 0.95, turn: 0.75, step: 0.3, room: 1.62, in: 0.36, T: [0.62, 1.05, 1.5, 2.15], slip: 3 };
// (never: cloth, what turns, what is walked up or in already, wells, what has its own way)
const NOT = /stall|tent|tienda|scarecrow|windmill|noria|well|pozo|bell|stair|ladder|scaffold|jetty|bridge|dock|rail$|pennant|ivy|antorcha|lampara|carcass|crop|tilled|weeds|rug|treasure|mine_front|beached|sawpit|charcoal_heap|sand_drift|arch/;

// The ground the feet are drawn on (three/engine.js groundY): a floor's boards rise 3 cm
export const groundOf = (scene, x, y) => scene.surfaceAt(x, y) + (scene.at?.('floor', Math.floor(x), Math.floor(y)) ? 0.03 : 0);

// ---------- what there is to stand on ----------
// A model's height over its own ground at (u, v) in its own frame, or 0. Between cells it goes smoothly along a slope, never
// across an edge
function fieldAt(F, u, v) {
  const a = (u - F.x0) / F.c - 0.5, b = (v - F.z0) / F.c - 0.5, i = Math.floor(a), j = Math.floor(b);
  const g = (p, q) => (p < 0 || q < 0 || p >= F.nx || q >= F.nz ? 0 : F.h[q * F.nx + p]);
  const near = g(Math.round(a), Math.round(b)), h00 = g(i, j), h10 = g(i + 1, j), h01 = g(i, j + 1), h11 = g(i + 1, j + 1);
  if (Math.max(h00, h10, h01, h11) - Math.min(h00, h10, h01, h11) > 0.13) return near;
  const s = a - i, t = b - j;
  return (h00 * (1 - s) + h10 * s) * (1 - t) + (h01 * (1 - s) + h11 * s) * t;
}
// One thing by its model: at(x, y): the abs height of its top there, or -Infinity
function thing(name, x, y, yaw, base, extra) {
  const F = HEIGHTS.of?.(name);
  if (!F) return null;
  const c = Math.cos(yaw), s = Math.sin(yaw), tp = Math.tan(extra?.pitch || 0), tr = Math.tan(extra?.roll || 0);
  // (its own x goes along (c, -s), its z along (s, c): world/fit.js)
  return {
    kind: 'thing', x, y, base, lo: F.lo, R: Math.hypot(Math.max(-F.x0, F.x0 + F.nx * F.c), Math.max(-F.z0, F.z0 + F.nz * F.c)), ...extra,
    at(px, py) {
      const dx = px - x, dy = py - y, u = dx * c - dy * s, v = dx * s + dy * c, h = fieldAt(F, u, v);
      return h > 0 ? base + h - v * tp + u * tr : -Infinity;
    },
    // (is there something small on it just there, a jug, a candlestick: not where to put a foot if it can be helped)
    clut(px, py) {
      const dx = px - x, dy = py - y, i = Math.floor((dx * c - dy * s - F.x0) / F.c), j = Math.floor((dx * s + dy * c - F.z0) / F.c);
      return i >= 0 && j >= 0 && i < F.nx && j < F.nz && !!F.clut?.[j * F.nx + i];
    },
  };
}
// A house's roof over the tile (tx, ty): its whole region, kept a little while (REG). Not of glass, nor an upper floor
const REG = new WeakMap(), REG_MS = 3000, REG_MAX = 500;
function roofOver(scene, tx, ty) {
  let M = REG.get(scene);
  const now = performance.now();
  if (!M || now - M.at > REG_MS) REG.set(scene, (M = { at: now, by: new Map() }));
  const key = `${tx},${ty}`;
  if (M.by.has(key)) return M.by.get(key);
  const seen = new Set([key]), todo = [[tx, ty]], tiles = [];
  let bad = false;
  while (todo.length && tiles.length < REG_MAX) {
    const [x, y] = todo.pop();
    tiles.push([x, y]);
    if (scene.at('roof', x, y) === UPPER || scene.glassRoofAt?.(x, y)) bad = true;
    for (const [i, j] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const k = `${i},${j}`; if (!seen.has(k) && scene.roofAt(i, j)) { seen.add(k); todo.push([i, j]); } }
  }
  let R = null;
  if (!bad && !todo.length) {
    const pitch = roofPitch(scene, tiles), S = roofShape(tiles, null, pitch), slab = pitch < 1 && S.gable, thick = slab ? ROOF_LOOK.slabThick : ROOF_LOOK.thick, over = slab ? ROOF_LOOK.slabOver : ROOF_LOOK.over;
    // (its height: that of the house, the highest of its tiles; three/world3d.js regionLevel)
    let L = null, porch = 0;
    for (const [x, y] of tiles) { const h = scene.levelAt(x + 0.5, y + 0.5); if (h !== null) L = Math.max(L ?? h, h); else porch = Math.max(porch, scene.levelAt(x + 0.5, y + 0.5, true) || 0); }
    const level = Math.max(0, L ?? porch), top = level + WALL_TOP + thick, slope = ROOF_LOOK.level * pitch;
    R = {
      kind: 'roof', key, level, thick, base: level, lo: WALL_TOP,
      at(px, py) {
        // (out past the walls, the eaves go on down with the slope; past a gable, level)
        const ox = Math.max(S.x0 - px, px - S.x1, 0), oy = Math.max(S.y0 - py, py - S.y1, 0);
        if (ox > over || oy > over) return -Infinity;
        if (S.gable) { const o = S.alongX ? oy : ox; return top + (o > 0 ? -o * slope : S.H(px, py) * ROOF_LOOK.level); }
        if (S.has(Math.floor(px), Math.floor(py))) return top + S.H(px, py) * ROOF_LOOK.level;
        let o = Infinity;
        for (const e of S.edges) o = Math.min(o, Math.max(e[0] - px, 0, px - e[2], e[1] - py, py - e[3]));
        return o > over ? -Infinity : top - o * slope;
      },
    };
  }
  for (const k of seen) M.by.set(k, R);
  return R;
}
// Everything one could stand on round (x, y), but the rocks, the beds and the stairs (entities.js floorAt has those)
const REACH = 3.2;
export function climbables(scene, x, y) {
  const out = [];
  if (!scene.contentFor || !scene.surfaceAt || !scene.at) return out;
  const add = C => { if (C && Math.hypot(C.x - x, C.y - y) < REACH + C.R) out.push(C); };
  const CH = CHUNK, seen = new Set();
  for (const [dx, dy] of [[0, 0], [-6, 0], [6, 0], [0, -6], [0, 6], [-6, -6], [6, -6], [-6, 6], [6, 6]]) {
    const cx = Math.floor((x + dx) / CH), cy = Math.floor((y + dy) / CH), key = `${cx},${cy}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const data = scene.contentFor(cx, cy);
    for (const o of data.objects) {
      if (o.upper || Math.abs(o.x - x) > 9 || Math.abs(o.y - y) > 9) continue;
      const placed = o.placed && o.layer === 'placed' && !PIECES[o.placed] && ITEMS[o.placed];
      const name = placed ? o.model || o.placed : o.decor;
      if (!name || NOT.test(name) || (placed && NOT.test(o.placed))) continue;
      add(thing(name, o.x, o.y, o.yaw ?? (o.rot || 0) * Math.PI / 2, placed ? scene.levelAt(o.tile[0] + 0.5, o.tile[1] + 0.5, true) || 0 : o.z || 0, { o }));
    }
    // (the walls with no roof over them: their top)
    for (const c of data.colliders) {
      if (!c.wall || c.city || c.up || c.zmin !== undefined || c.x0 === undefined || c.x0 > x + REACH || c.x1 < x - REACH || c.y0 > y + REACH || c.y1 < y - REACH) continue;
      const mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2, tx = Math.floor(mx), ty = Math.floor(my);
      if (scene.roofAt(tx, ty) || Math.min(c.x1 - c.x0, c.y1 - c.y0) < 0.15) continue;
      const base = scene.levelAt(mx, my, true) || 0, h = base + WALL_TOP;
      out.push({ kind: 'wall', c, x: mx, y: my, R: 1, base, lo: WALL_TOP, at: (px, py) => (px >= c.x0 - 0.02 && px <= c.x1 + 0.02 && py >= c.y0 - 0.02 && py <= c.y1 + 0.02 ? h : -Infinity) });
    }
  }
  for (const o of scene.village?.objects || []) if (o.model === 'fountain') add(thing('village:fountain', (o.fx[0] + o.fx[1]) / 2, (o.fy[0] + o.fy[1]) / 2, 0, 0, { o }));
  for (const V of scene.vehicleTops?.(x, y) || []) add(thing(`vehicle:${V.k}`, V.x, V.y, V.yaw, V.h, { vehicle: V.id, pitch: V.pitch, roll: V.roll }));
  const tx = Math.floor(x), ty = Math.floor(y);
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (scene.roofAt(tx + i, ty + j)) { const R = roofOver(scene, tx + i, ty + j); if (R && !out.includes(R)) out.push(R); }
  return out;
}
// The highest of them at (x, y) no higher than max (abs): { h, c }, or null
export function standAt(list, x, y, max) {
  let best = null;
  for (const c of list) { const h = c.at(x, y); if (h <= max && h > -Infinity && (!best || h > best.h)) best = { h, c }; }
  return best;
}
// Whose collider c is (of the list), or null
export function ownerOf(list, c) {
  for (const C of list) {
    if (C.c ? C.c === c : C.vehicle !== undefined ? c.vehicle === C.vehicle : C.o && (C.o.obb ? c.obb === C.o.obb : false)) return C;
  }
  if (c.wall || c.low || c.npc !== undefined || c.vehicle !== undefined) return null;
  const mx = c.obb ? c.obb.x : c.r !== undefined ? c.x : (c.x0 + c.x1) / 2, my = c.obb ? c.obb.y : c.r !== undefined ? c.y : (c.y0 + c.y1) / 2;
  for (const C of list) if (C.o && !C.vehicle && Math.hypot(C.x - mx, C.y - my) < 0.75 * Math.max(0.3, C.R)) return C;
  return null;
}
// Is there something in the way of the feet at abs height `feet`, a body's radius ahead of (x, y) going (dx, dy): a part of one
// of them too high to step on (a car's cabin from its bonnet)? The roof one goes under is not
export function inTheWay(list, x, y, dx, dy, feet) {
  for (const c of list) for (const r of [0, 0.28]) {
    const h = c.at(x + dx * r, y + dy * r);
    if (h > feet + CLIMB.step + 0.05 && !(c.kind === 'roof' && h - c.thick > feet + 1.7)) return true;
  }
  return false;
}

// ---------- the plan ----------
// The climb of someone on foot at (x, y), the feet at abs height `feet`, facing (fx, fy) (of length 1) and going at v m/s, or null
export function planClimb(scene, list, x, y, feet, fx, fy, v = 0) {
  if (!CLIMB_ON) return null;
  let best = null;
  for (const c of list) {
    const P = planOn(scene, list, c, x, y, feet, fx, fy, v, true);
    // (what is nearer first; the roof and the bare wall, only with nothing else there)
    if (P && (!best || (c.kind === 'roof') - (best.on.kind === 'roof') < 0 || ((c.kind === 'roof') === (best.on.kind === 'roof') && P.d < best.d))) { best = P; best.on = c; }
  }
  return best;
}
const DS = 0.03, TRY = [0, 0.14, -0.14, 0.28, -0.28];
function planOn(scene, list, c, x, y, feet, fx, fy, v, again) {
  const lx = fy, ly = -fx, roof = c.kind === 'roof';   // (the left of whoever faces (fx, fy))
  const at = (s, q) => c.at(x + fx * s + lx * q, y + fy * s + ly * q) - feet;
  const from = roof ? -CLIMB.back : -0.12, to = CLIMB.near + CLIMB.perV * Math.min(4, v);
  if (at(from, 0) > CLIMB.min || (!roof && at(0, 0) > CLIMB.step)) return null;   // (in it, or under it)
  // (straight ahead first, then a little to a side; where there is nothing in the way of the feet up there, if anywhere)
  for (const t of c.clut ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0, 1, 2, 3, 4]) {
    const off = TRY[t % 5], tidy = !!c.clut && t < 5;
    const E = edge(at, off, from, to);
    if (!E || E.h < CLIMB.min || E.h > CLIMB.hang) continue;
    // (both hands on it: the edge at each side, not too askew; then the way up is square to it)
    let hw = 0, eL = 0, eR = 0;
    for (const w of [0.23, 0.17, 0.12]) {
      const a = sideEdge(at, off + w, E), b = sideEdge(at, off - w, E);
      if (a !== null && b !== null) { hw = w; eL = a; eR = b; break; }
    }
    if (!hw) { if (E.h < CLIMB.low) hw = 0.12, eL = eR = E.s; else continue; }
    const ang = Math.atan2(eL - eR, 2 * hw);   // (> 0: the left farther: the way up is turned to the right)
    if (Math.abs(ang) > CLIMB.turn) continue;
    if (again && Math.abs(ang) > 0.05) {
      // (turned round the point of the edge ahead, so that a wide angle does not lose it)
      const ca = Math.cos(ang), sa = Math.sin(ang), gx = fx * ca - lx * sa, gy = fy * ca - ly * sa;
      const P = planOn(scene, list, c, x, y, feet, gx, gy, v + 2, false);
      if (P) return P;
      continue;
    }
    // (how deep it is, up to where one stands)
    let deep = 0, last = at(E.s + 0.01, off);
    for (let s = DS; s <= CLIMB.in + 0.13; s += DS) { const h = at(E.s + s, off); if (!(Math.abs(h - last) <= 0.07)) break; last = h; deep = s; }
    if (deep < 0.12) continue;
    let L = deep >= CLIMB.in + 0.1 ? CLIMB.in : Math.max(0.08, Math.min(CLIMB.in, deep * 0.55));
    if (tidy && littered(c, x, y, fx, fy, lx, ly, E.s, off, L)) { L *= 0.6; if (L < 0.12 || littered(c, x, y, fx, fy, lx, ly, E.s, off, L)) continue; }
    const hL = at(E.s + L, off);
    if (at(E.s + L + 0.1, off) > hL + 0.25 || at(E.s + L + 0.2, off) > hL + 0.25) continue;   // (room for the toes and the knees: not a ledge under a car's sloping back)
    if (at(E.s + L, off + 0.14) > hL + 0.12 || at(E.s + L, off - 0.14) > hL + 0.12) continue;   // (both feet level: a cooker's pipe, a step)
    const X = x + fx * (E.s + L) + lx * off, Y = y + fy * (E.s + L) + ly * off;
    // (room to stand up there: nothing over it, nothing of another thing in it, no roof too low)
    let room = true;
    for (const o of list) {
      if (o === c) continue;
      const h = o.at(X, Y) - feet, low = o.kind === 'roof' ? h - o.thick : h;
      if (o.kind === 'roof' ? low - hL < CLIMB.room : h > hL + CLIMB.step) { room = false; break; }
    }
    if (!room || (c.kind === 'thing' && scene.reaches && !scene.reaches(x, y, X, Y))) continue;
    // (over the feet, all of it; the hands' own heights a little in from the edge)
    const h = E.h, k = (hL - h) / L;
    let b = 0;   // (how much it bulges over the straight line from the edge to there)
    for (let s = DS; s < L; s += DS) b = Math.max(b, at(E.s + s, off) - h - k * s);
    const kind = h <= CLIMB.low ? 0 : h <= CLIMB.mid ? 1 : h <= CLIMB.high ? 2 : 3;
    const hand = q => { const z = at(E.s + 0.05, off + q); return feet + (Math.abs(z - h) < 0.25 ? z : h); };
    return {
      kind, T: CLIMB.T[kind], t: 0, ex: x + fx * E.s + lx * off, ey: y + fy * E.s + ly * off, eh: feet + h, fx, fy, h, d: E.s, L, k, b: Math.min(0.1, b), off, hw,
      hl: hand(hw), hr: hand(-hw), ...(c.vehicle !== undefined && { vehicle: c.vehicle, vx: c.x, vy: c.y }),
    };
  }
  return null;
}
// Something small under either foot up there, from where the first one steps to where one stands
function littered(c, x, y, fx, fy, lx, ly, s0, off, L) {
  for (let s = Math.min(0.06, L); s <= L + 0.14; s += 0.05) for (const q of [-0.14, -0.09, -0.04, 0.04, 0.09, 0.14]) if (c.clut(x + fx * (s0 + s) + lx * (off + q), y + fy * (s0 + s) + ly * (off + q))) return true;
  return false;
}
// The first edge along the way, off m to the left: where it rises at once to something level enough to stand on: { s, h }
function edge(at, off, from, to) {
  for (let s = from + DS; s <= to + 0.45; s += DS) {
    const b = at(s, off);
    if (!(b > CLIMB.min)) continue;
    const c = at(s + 0.05, off), e = at(s + 0.1, off);
    if (!(c > CLIMB.min && e > CLIMB.min) || Math.abs(e - b) > 0.085 || Math.abs(c - b) > 0.06) continue;
    // (back from there to where it starts)
    let s0 = s;
    while (s0 - 0.01 > from && at(s0 - 0.01, off) >= b - 0.1) s0 -= 0.01;
    if (s0 > to) return null;
    const h = at(s0 + 0.01, off);
    return at(s0 - 0.2, off) > h - 0.27 ? null : { s: s0, h };   // (a slope one walks up is no edge)
  }
  return null;
}
function sideEdge(at, q, E) {
  if (at(E.s - 0.3, q) > E.h - 0.2) return null;
  for (let s = E.s - 0.27; s <= E.s + 0.27; s += 0.015) if (Math.abs(at(s, q) - E.h) < 0.2) return s;
  return null;
}

// ---------- the way up ----------
// Everything that moves in a climb, by u (0..1): in m from the edge (s, in from it; y, over it; q, to the left). The hips are HIP
// over the root. Each is a list of [u, ...values], gone through smoothly (track)
export const HIP = 0.95;
const max = Math.max, min = Math.min;
// The last part, the same for the three of the hands: from hanging on straight arms (the root Y0 under the edge, at u0) over
// it to standing: a foot over the edge out to the side, the other after it
function mantle(C, u0, Y0) {
  const w = k => u0 + (1 - u0) * k, L = C.L, a = min(0.12, L * 0.6), o = C.o;
  return {
    root: [[w(0), -0.36 - o, Y0], [w(0.2), -0.34 - o * 0.6, -0.8], [w(0.42), -0.18, -0.6], [w(0.6), min(0.04, L * 0.4), -0.42], [w(0.8), L * 0.75, -0.13], [1, L, 0]],
    pitch: [[w(0), 0.4 + 1.2 * o], [w(0.2), 0.75 + 0.3 * o], [w(0.42), 1.05], [w(0.6), 0.85], [w(0.8), 0.3], [1, 0]],
    lead: [[w(0.12), -0.42 - o, Y0 + 0.12, 0.18], [w(0.27), -0.3 - o * 0.6, -0.3, 0.36], [w(0.38), -0.06, 0.13, 0.36], [w(0.5), a, 0, 0.2], [w(0.8), a, 0, 0.14], [1, L, 0, 0.09]],
    trail: [[w(0.12), -0.46 - o, Y0 + 0.02, 0.12], [w(0.45), -0.46 - o, -0.55, 0.14], [w(0.62), -0.24, -0.16, 0.22], [w(0.72), -0.05, 0.13, 0.2], [w(0.86), L * 0.9, 0.02, 0.1], [1, L, 0, 0.09]],
    hand: [[w(0.45), 1, 0, 0], [w(0.6), 0, 0.02, 0.1]],
  };
}
function tracks(C) {
  const h = C.h, d = C.d, g = -h, L = C.L;
  // (g: the ground, from the edge; o: how far what is under the edge sticks out of it, a bumper, a car's side under its roof: what
  // keeps the body off it, up against it; st: where one stands to go up)
  const o = (C.o = C.kind === 3 ? 0 : max(0, min(C.kind === 2 ? 0.1 : 0.28, d - 0.3))), st = (C.kind === 2 ? 0.31 : 0.36) + o;
  const start = [0, -d, g];
  if (C.kind === 0) {
    return {
      root: [start, [0.3, -max(0.2, d * 0.7), g + 0.02], [0.62, L * 0.35, -0.12], [1, L, 0]], pitch: [[0, 0], [0.4, 0.28], [0.75, 0.15], [1, 0]],
      lead: [[0, -d, g, 0.09], [0.08, -d, g, 0.09], [0.26, -0.16, 0.1, 0.11], [0.42, L * 0.7, 0, 0.1], [0.8, L * 0.7, 0, 0.1], [1, L, 0, 0.09]],
      trail: [[0, -d, g, 0.09], [0.42, -d, g, 0.09], [0.62, -0.17, 0.02, 0.1], [0.74, -0.03, 0.13, 0.1], [0.92, L, 0, 0.09], [1, L, 0, 0.09]], hand: [[0, 0, 0, 0], [1, 0, 0, 0]],
    };
  }
  const join = (A, M) => { const o = {}; for (const k in M) o[k] = A[k].concat(M[k]); return o; };
  if (C.kind === 1) {
    const low = g - 0.1 - max(0, 0.95 - h) * 0.5, Y0 = max(low - 0.02, -0.86);   // (the lower the thing, the deeper the crouch, for the hands to get down to it)
    return join({
      root: [start, [0.16, -st, low]], pitch: [[0, 0], [0.16, 0.35 + 0.8 * o]],
      lead: [[0, -d, g, 0.09], [0.1, -st - 0.03, g, 0.1], [0.26, -st - 0.03, g, 0.12]], trail: [[0, -d, g, 0.09], [0.1, -st - 0.06, g, 0.1], [0.3, -st - 0.08, g, 0.12]],
      hand: [[0, 0, -st, g + 0.85], [0.08, 1, -st + 0.05, max(g + 1, 0.16)], [0.16, 1, -0.12 - o * 0.3, 0.2], [0.23, 1, 0, 0]],
    }, mantle(C, 0.3, Y0));
  }
  const reach = C.kind === 2 ? -1.49 : -1.53;   // (hanging from the edge on arms all but straight, the shortest body's too: the root under it)
  if (C.kind === 2) {
    const Y = max(g, reach), hop = Y > g + 0.02;
    return join({
      root: [start, [0.11, -st - 0.02, g - (hop ? 0.16 : 0.08)], [0.24, -st - 0.02, Y], [0.31, -st - 0.02, Y + (hop ? 0 : 0.02)]], pitch: [[0, 0], [0.11, 0.18], [0.24, 0], [0.36, 0.12]],
      lead: [[0, -d, g, 0.09], [0.1, -st, g, 0.1], [0.16, -st, g, 0.1], [0.24, -st, hop ? Y : g, 0.12], [0.36, -0.2 - o, max(g + 0.35, -1.3), 0.14], [0.44, -0.2 - o, -1.15, 0.14]],
      trail: [[0, -d, g, 0.09], [0.1, -st - 0.04, g, 0.1], [0.27, -st - 0.04, hop ? Y : g, 0.1], [0.4, -0.22 - o, -1.4 > g ? -1.4 : g + 0.1, 0.13]],
      hand: [[0, 0, -st, g + 0.85], [0.09, 1, -st + 0.12, g + 1.25], [0.17, 1, -0.2 - o * 0.4, 0.12], [0.24, 1, 0, 0]],
    }, mantle(C, 0.48, -1.0));
  }
  // (hang: a step back from under it if need be, down, up with the arms stretched, caught, a little swing, and the pull)
  const back = 0.3;
  return join({
    root: [start, [0.09, -back - 0.12, g], [0.17, -back - 0.13, g - 0.3], [0.29, -back + 0.02, max(reach, g)], [0.34, -back + 0.03, max(reach, g) - 0.05], [0.42, -back - 0.02, max(reach, g)]], pitch: [[0, 0], [0.09, 0], [0.17, 0.42], [0.25, 0], [0.34, -0.1], [0.42, 0.05]],
    lead: [[0, -d, g, 0.09], [0.045, (-d - back) / 2 - 0.06, g + 0.05, 0.1], [0.09, -back - 0.12, g, 0.11], [0.2, -back - 0.12, g, 0.11], [0.29, -back - 0.08, max(reach, g) + 0.02, 0.1], [0.42, -back - 0.05, max(reach, g) + 0.1, 0.1], [0.55, -back - 0.08, -1.2, 0.13]],
    trail: [[0, -d, g, 0.09], [0.03, -d, g, 0.09], [0.075, -back - 0.15, g + 0.04, 0.1], [0.11, -back - 0.16, g, 0.11], [0.21, -back - 0.16, g, 0.11], [0.29, -back - 0.16, max(reach, g) + 0.06, 0.1], [0.42, -back + 0.02, max(reach, g), 0.1], [0.55, -back - 0.16, -1.25, 0.12]],
    hand: [[0, 0, -d, g + 0.8], [0.1, 0, -back - 0.05, g + 0.8], [0.17, 1, -back - 0.2, g + 0.75], [0.225, 1, -back + 0.02, g + 1.75], [0.27, 1, -0.12, 0.12], [0.3, 1, 0, 0]],
  }, mantle(C, 0.58, -1.02));
}
// A track at u: monotone cubics through its keys (no overshoot, no stop at each)
function track(K, u, n, out) {
  let i = 1;
  while (i < K.length - 1 && u > K[i][0]) i++;
  const A = K[i - 1], B = K[i], w = B[0] - A[0] || 1e-6, t = max(0, min(1, (u - A[0]) / w)), t2 = t * t, t3 = t2 * t;
  const sl = (j, c) => (j < 1 || j >= K.length ? null : (K[j][c] - K[j - 1][c]) / (K[j][0] - K[j - 1][0] || 1e-6));
  const tan = (j, c) => { const a = sl(j, c), b = sl(j + 1, c); return a === null || b === null || a * b <= 0 ? 0 : 2 * a * b / (a + b); };
  for (let c = 1; c <= n; c++) out[c - 1] = A[c] + (B[c] - A[c]) * (3 * t2 - 2 * t3) + (tan(i - 1, c) * (t3 - 2 * t2 + t) + tan(i, c) * (t3 - t2)) * w;
  return out;
}
export const climbU = C => max(0, min(1, C.t / C.T));
// Where all of it is at u: root [s, y], pitch, lead and trail [s, y, q] (the soles), hand: [0..1 how much the climb moves them, s and y from their place on the edge]
const POSE = { root: [0, 0], pitch: [0], lead: [0, 0, 0], trail: [0, 0, 0], hand: [0, 0, 0] };
export function climbAt(C, u = climbU(C), out = POSE) {
  const K = (C.K ||= tracks(C)), up = p => { const s = min(p[0], C.L); if (s > 0) p[1] += C.k * s + (C.b || 0) * Math.sin(Math.PI * s / C.L); };   // (in from the edge, with the surface's slope)
  track(K.root, u, 2, out.root); track(K.pitch, u, 1, out.pitch); track(K.lead, u, 3, out.lead); track(K.trail, u, 3, out.trail); track(K.hand, u, 3, out.hand);
  up(out.root); up(out.lead); up(out.trail);
  // (from beside to in front of where the hands go, while getting ready)
  out.q = -C.off * (1 - max(0, min(1, u / (C.kind ? 0.16 : 0.4))));
  return out;
}
// A point of the climb's frame in the world: [x, y, abs height]
export const climbPoint = (C, s, q, y, out = []) => { out[0] = C.ex + C.fx * s + C.fy * q; out[1] = C.ey + C.fy * s - C.fx * q; out[2] = C.eh + y; return out; };

// ---------- over the network ----------
// (st.cl: the climb going on, all of it and how far it has gone; after it, the count of the last one only; 0 before the first)
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
export const climbNet = (C, seq) => (C ? [seq, C.kind, r2(C.t), r2(C.ex), r2(C.ey), r2(C.eh), r3(Math.atan2(C.fx, C.fy)), r2(C.h), r2(C.d), r2(C.L), r2(C.k), r2(C.off), r2(C.hw), r2(C.hl), r2(C.hr), r2(C.b)] : seq || 0);
// Another player's, checked (a bad message is no climb); lag: how far behind it is drawn, s
export function climbFromNet(a, lag = 0) {
  if (!Array.isArray(a) || a.length < 15 || !a.every(Number.isFinite)) return null;
  const [, kind, t, ex, ey, eh, yaw, h, d, L, k, off, hw, hl, hr, b = 0] = a;
  if (!KINDS[kind] || !(h > 0.1 && h < 3.3) || Math.abs(d) > 1.6 || !(L > 0 && L < 1) || Math.abs(k) > 2 || Math.abs(off) > 0.6 || !(hw > 0 && hw < 0.5) || Math.abs(hl - eh) > 0.6 || Math.abs(hr - eh) > 0.6) return null;
  return { kind, T: CLIMB.T[kind], t: max(0, t) - lag, ex, ey, eh, fx: Math.sin(yaw), fy: Math.cos(yaw), h, d, L, k, b: max(0, min(0.1, b)), off, hw, hl, hr };
}
