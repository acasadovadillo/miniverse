// The numbers of breaking and knocking down (docs/planes/PLAN-construccion-realista.md §3.1; src/wreck.js does it), with nothing
// heavy imported, so world/scenes.js and pieces.js may read them. Decision 3 = A: only a wooden fence is broken by a vehicle, and
// a house never falls by itself.
//   A broken fence: d.broke["x,y"] = { t: the world's day ms it broke, by: who drove }, a field of its chunk, saved and synced as
//   any other (an old game keeps it unseen and draws the fence whole). Its piece stays in 'placed': whose it is, its plans and
//   its wear are as they were. The hammer mends it.
//   Rubble: d.rubble["x,y"] = { m: [[material, n]…] (what taking the piece down with B would have given back), k: 'wood' |
//   'stone' | 'mixed', id: the piece it was }, the same; up on an upper floor, up_rubble (world/scenes.js upView).
import { apagada } from './opciones.js';

export const WRECK_ON = !apagada('romper');
// What a vehicle breaks: the wooden fence only (not the stone one, the gates, the iron bars nor a hedge)
export const WOOD_FENCES = new Set(['valla']);
// The vehicle: over this speed (m/s) a 4x4 of RAM_MASS kg breaks one; a lighter one needs more (as the square root of the mass:
// the same energy), between RAM_V_MIN and RAM_V_MAX
export const RAM_V = 3.5, RAM_MASS = 2050, RAM_V_MIN = 3, RAM_V_MAX = 5;
export const ramSpeed = mass => Math.max(RAM_V_MIN, Math.min(RAM_V_MAX, RAM_V * Math.sqrt(RAM_MASS / Math.max(300, mass || RAM_MASS))));
// …and how much of its speed it loses with each one (a lighter one, more), at most RAM_LOSS_MAX in one step
export const ramLoss = mass => Math.max(0.05, Math.min(0.2, 0.08 * RAM_MASS / Math.max(300, mass || RAM_MASS)));
export const RAM_LOSS_MAX = 0.3;
// The planks that fly off it (only seen in the driver's game): so many a fence, at most DEBRIS_MAX at once, each for DEBRIS_S s
export const DEBRIS_EACH = 4, DEBRIS_MAX = 24, DEBRIS_S = 4;
// Mending a broken fence: swings of the hammer, and what it costs (free in creative)
export const MEND_HITS = 3, MEND_COST = [['tablas', 1]];
// The sledgehammer: which pieces it knocks down (of the placed layer) and how many blows each takes, by what it is made of
export const SLEDGE = 'sledgehammer';
export const KNOCKS = new Set(['wall', 'door', 'post', 'fence', 'gate']);
export function knockHits(id, piece) {
  const cost = piece?.cost || [], has = m => cost.some(([k]) => k === m), stone = cost.reduce((n, [k, v]) => n + (k === 'piedra' ? v : 0), 0);
  if (has('glass')) return 3;
  if (has('lingote_hierro')) return 6;
  if (stone >= 3) return 8;
  if (stone) return piece.kind === 'fence' ? 4 : 6;
  return piece?.kind === 'fence' || piece?.kind === 'gate' || piece?.kind === 'post' ? 3 : 4;
}
// What its rubble looks like: by its materials
export function rubbleKind(cost) {
  const s = cost.some(([m]) => m === 'piedra' || m === 'glass'), w = cost.some(([m]) => m === 'tablas' || m === 'fibra' || m === 'tela');
  return s && w ? 'mixed' : s ? 'stone' : 'wood';
}
// A rubble record as it came (from the chunk, or another game): its materials, or null. Only what its piece costs (costOf(id):
// PIECES[id].cost) and never more of each than that: a record of no piece, or one made up, gives nothing and is just cleared
export function rubbleMats(r, known, costOf) {
  if (!r || typeof r !== 'object' || !Array.isArray(r.m)) return null;
  const cost = typeof r.id === 'string' ? costOf(r.id) : null, left = new Map(), out = [];
  if (!Array.isArray(cost)) return out;
  for (const [m, n] of cost) left.set(m, (left.get(m) || 0) + n);
  for (const e of r.m.slice(0, 6)) {
    if (!Array.isArray(e) || typeof e[0] !== 'string' || !known(e[0]) || !Number.isInteger(e[1]) || e[1] <= 0) continue;
    const n = Math.min(e[1], left.get(e[0]) || 0);
    if (n > 0) { out.push([e[0], n]); left.set(e[0], left.get(e[0]) - n); }
  }
  return out;
}
