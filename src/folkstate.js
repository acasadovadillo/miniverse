// Survival S7 (docs/planes/PLAN-supervivencia.md): the neighbours' own state, simplified. Pure functions of the day and the
// hour, like routines.js, so every game and the world server agree with nothing sent (off camera the "accounts" are just
// the clock).
//   sickOf(id, realDay)  null or { day, of, first }: a cold that goes round a house. Now and then (more in winter) one of
//     the house falls ill for SICK_DAYS; each of the others catches it, or not, a day or two later. A sick neighbour stays
//     at home (their shop shuts: routines.openAt), and on the first day goes to the surgeon (routines.js '@patient').
//   lowOn(id, realDay)   a low day (the same roll as talktopics.moodOf): in the evening they seek company in the tavern
//   feelingOf(id, game)  what they would tell you of how they are: 'sick', 'house_sick', 'tired', 'hungry', 'low',
//     'happy' or '' (talktopics.js topic 'feeling')
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { ihash } from './util.js';

const DAY = 864e5, SICK_DAYS = 3, CATCH = 0.6, OUTBREAK = 0.007;
const idNum = id => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return h; };
const housemates = house => Object.keys(PEOPLE).filter(q => PEOPLE[q].home === house).sort();
const winter = realDay => { const m = new Date(realDay * DAY).getUTCMonth(); return m === 11 || m <= 1; };
const cache = new Map();

export function sickOf(id, realDay) {
  const H = PEOPLE[id]?.home;
  if (!H || PEOPLE[id]?.fixed || id === 'octavio') return null;   // (the surgeon works through it)
  const k = `${id}:${realDay}`;
  if (cache.has(k)) return cache.get(k);
  if (cache.size > 600) cache.clear();
  let out = null;
  const L = housemates(H), hn = idNum(H);
  for (let s = realDay - SICK_DAYS - 2; s <= realDay && !out; s++) {
    if (ihash(s, hn, 5100) >= OUTBREAK * (winter(s) ? 2 : 1)) continue;
    const first = L[Math.floor(ihash(s, hn, 5101) * L.length)];
    let from = s;
    if (first !== id) {
      if (ihash(s, idNum(id), 5102) >= CATCH) continue;
      from = s + 1 + (ihash(s, idNum(id), 5103) < 0.5 ? 0 : 1);
    }
    if (realDay >= from && realDay < from + SICK_DAYS) out = { day: realDay - from, of: first, first: first === id };
  }
  cache.set(k, out);
  return out;
}
export const lowOn = (id, realDay) => ihash(realDay, idNum(id), 431) < 0.2;

export function feelingOf(id, game) {
  const T = game.days, day = T?.realDay, h = T?.hour ?? 12, d = PEOPLE[id];
  if (!Number.isFinite(day) || !d) return '';
  if (sickOf(id, day)) return 'sick';
  if (d.home && housemates(d.home).some(q => q !== id && sickOf(q, day))) return 'house_sick';
  if (h >= (d.bed ?? 23) - 1 || h < 7) return 'tired';
  if ((h >= 13 && h < 14) || (h >= 20.5 && h < 21)) return 'hungry';
  if (lowOn(id, day)) return 'low';
  if (ihash(day, idNum(id), 431) > 0.85) return 'happy';
  return '';
}
