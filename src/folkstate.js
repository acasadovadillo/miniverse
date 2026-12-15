// Survival S7 (docs/planes/PLAN-supervivencia.md): the neighbours' own state, simplified. Pure functions of the day and the
// hour, like routines.js, so every game and the world server agree with nothing sent (off camera the "accounts" are just
// the clock).
//   sickOf(id, realDay)  null or { day, of, first }: a cold that goes round a house. Now and then (more in winter) one of
//     the house falls ill for SICK_DAYS; each of the others catches it, or not, a day or two later. A sick neighbour stays
//     at home (their shop shuts: routines.openAt), and on the first day goes to the surgeon (routines.js '@patient').
//   pharmacyBuy(id, day) whether, on the first day of a cold (day: the day it began), seeing the surgeon at ten in his
//     consulting hours (not on Sundays), they also bought a box of painkillers at his pharmacy counter (economy.js
//     SHOPS.pharmacy): if they could afford it that week (a roll) and the counter still had one of the PHARMACY_WEEK
//     boxes it gets each Monday for the village (first come, first served, by day and then by id). With it the cold lasts
//     a day less. ?medico=0 or ?medicinas=0: never (as before)
//   pharmacyLeft(realDay) the boxes left for the village at the counter that day (after that day's buyers)
//   lowOn(id, realDay)   a low day (the same roll as talktopics.moodOf): in the evening they seek company in the tavern
//   feelingOf(id, game)  what they would tell you of how they are: 'sick', 'sick_meds' (with the pharmacy's painkillers), 'house_sick', 'tired', 'hungry', 'low',
//     'happy' or '' (talktopics.js topic 'feeling')
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { ihash } from './util.js';
import { dayKind } from './routines.js';   // (a cycle too, read only inside functions)
import { apagada } from './opciones.js';

const DAY = 864e5, SICK_DAYS = 3, CATCH = 0.6, OUTBREAK = 0.007;
const MEDS_ON = !apagada('medico') && !apagada('medicinas'), PHARMACY_WEEK = 3, AFFORD = 0.7;
const idNum = id => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return h; };
const housemates = house => Object.keys(PEOPLE).filter(q => PEOPLE[q].home === house).sort();
const winter = realDay => { const m = new Date(realDay * DAY).getUTCMonth(); return m === 11 || m <= 1; };
const cache = new Map();

// The day their cold began, if one began on that day (the outbreak's first that day; the others a day or two after)
function beganOn(id, day) {
  const H = PEOPLE[id]?.home;
  if (!H || PEOPLE[id]?.fixed || id === 'octavio') return false;
  const L = housemates(H), hn = idNum(H);
  for (let s = day - 2; s <= day; s++) {
    if (ihash(s, hn, 5100) >= OUTBREAK * (winter(s) ? 2 : 1)) continue;
    const first = L[Math.floor(ihash(s, hn, 5101) * L.length)];
    if (first === id) { if (s === day) return true; continue; }
    if (ihash(s, idNum(id), 5102) < CATCH && s + 1 + (ihash(s, idNum(id), 5103) < 0.5 ? 0 : 1) === day) return true;
  }
  return false;
}
// Would they buy, stock aside: ill from that day, the surgeon in (not Sunday, he is there at ten), the money that week
const wouldBuy = (id, day) => MEDS_ON && !!PEOPLE.octavio && dayKind(day) !== 'sun' && ihash(day, idNum(id), 5104) < AFFORD && beganOn(id, day);
export const weekStart = day => day - ((day + 3) % 7);   // (Monday: day 0, 1 Jan 1970, was a Thursday)
const buys = new Map();
// The village's buyers at the counter from Monday to that day, in order: [id…]
function buyersTo(day) {
  const k = `buyers:${day}`;
  if (buys.has(k)) return buys.get(k);
  if (buys.size > 200) buys.clear();
  const out = [], ids = Object.keys(PEOPLE).sort();
  for (let d = weekStart(day); d <= day && out.length < PHARMACY_WEEK; d++) for (const q of ids) if (out.length < PHARMACY_WEEK && wouldBuy(q, d)) out.push(q);
  buys.set(k, out);
  return out;
}
export const pharmacyBuy = (id, day) => wouldBuy(id, day) && buyersTo(day).includes(id);
export const pharmacyLeft = realDay => (MEDS_ON ? PHARMACY_WEEK - buyersTo(realDay).length : 0);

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
    if (realDay < from) continue;
    const meds = realDay < from + SICK_DAYS && pharmacyBuy(id, from);   // (the painkillers: up a day sooner)
    if (realDay < from + SICK_DAYS - (meds ? 1 : 0)) out = { day: realDay - from, of: first, first: first === id, meds };
  }
  cache.set(k, out);
  return out;
}
export const lowOn = (id, realDay) => ihash(realDay, idNum(id), 431) < 0.2;

export function feelingOf(id, game) {
  const T = game.days, day = T?.realDay, h = T?.hour ?? 12, d = PEOPLE[id];
  if (!Number.isFinite(day) || !d) return '';
  const ill = sickOf(id, day);
  if (ill) return ill.meds && (ill.day > 0 || h >= 11) ? 'sick_meds' : 'sick';   // (bought at ten, at the surgeon's)
  if (d.home && housemates(d.home).some(q => q !== id && sickOf(q, day))) return 'house_sick';
  if (h >= (d.bed ?? 23) - 1 || h < 7) return 'tired';
  if ((h >= 13 && h < 14) || (h >= 20.5 && h < 21)) return 'hungry';
  if (lowOn(id, day)) return 'low';
  if (ihash(day, idNum(id), 431) > 0.85) return 'happy';
  return '';
}
