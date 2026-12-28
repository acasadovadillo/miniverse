// The towns with their names on the maps: the real ones of the land that is open (planet.js LIMIT), from placed.js. Their names are proper
// names: the same in every language. { name, x, y, r (about how far they reach, m), rank: how much each matters: 1 shown from farther away … 3 }
import { HAMLET_LIST } from './placed.js';
import { CITY } from './city.js';
import { VILLAGE_NAME } from './village.js';

export const TOWNS = [{ name: CITY.name, x: CITY.x, y: CITY.y, r: 1800, rank: 1 }, { name: VILLAGE_NAME, x: 0, y: 0, r: 200, rank: 3 }].concat(
  HAMLET_LIST.map(h => ({ name: h.name, x: h.x, y: h.y, r: Math.min(1300, 60 + 24 * Math.sqrt(h.n)), rank: h.rank === 0 && h.n > 700 ? 1 : h.rank === 0 || (h.rank === 1 && h.n > 350) ? 2 : 3 })));
// How much of a city the place is, 0.12 (a handful of houses) to 1 (Castelló): how many cars and people there are in its streets
export function townSize(x, y) {
  let k = 0.12;
  for (const q of TOWNS) { const d = Math.hypot(q.x - x, q.y - y); if (d < q.r + 600) k = Math.max(k, Math.min(1, 0.1 + q.r / 1450)); }
  return k;
}
// The name of the town (x, y) is in or by, or '': the nearest for its size, up to some 600 m past its last houses
export function townNear(x, y) {
  let best = '', bd = Infinity;
  for (const q of TOWNS) { const d = Math.hypot(q.x - x, q.y - y); if (d < q.r + 600 && d - q.r < bd) { bd = d - q.r; best = q.name === CITY.name ? 'Castelló' : q.name; } }
  return best;
}
