// The neighbours' week (ROADMAP «Rutinas de NPC complejas»), on top of their routine (routines.js): what they do with their
// free time. Each one has one or two hobbies (HABITS: fishing at the pond, reading by the window at home, tending the patch
// before their door, a walk up and down the lane), the work of the season (the harvest out in the fields in autumn, wood in
// the forest in winter), friends they visit some evenings or meet at the tavern, and after Sunday's chapel a while in the
// square. A pure function of the day and who they are (ihash): worked out with the rest of their day, once a day (routines.js
// planFor keeps it), so every game and the world server see the same with nothing sent. Ill (folkstate.js) they stay at home
// as before, and rain or snow keeps them indoors (routines.js resolve). ?rutinas=0: their days as before
//
//   weekOf(id, realDay, kind, T)   their template of the day (routines.js template) with the week's tokens in it:
//       @hobby:<what>:<place>   the hobby, or the place of before when the weather or the hour does not allow it
//       @season:<what>:<place>  the season's work (harvest, wood), the same way
//       @evening:<what>         a visit, a meet at the tavern or their low day first (routines.js), else the hobby
//   friendsOf(id), habitsOf(id)
import { ihash } from './util.js';
import { apagada } from './opciones.js';

export const RHYTHMS = !apagada('routines') && !apagada('rutinas');
// Who does what: hobbies (fish, read, garden, walk), friends (whom they visit or meet), season (they lend a hand with the
// harvest and the wood). Anybody not here: a walk now and then, nobody in particular, no fields
export const HABITS = {
  rosa: { hobbies: ['garden', 'read'], friends: ['dani', 'bruno', 'marta'], season: true },
  lia: { hobbies: ['walk', 'read'], friends: ['ines', 'rosa'], season: true },
  bruno: { hobbies: ['fish', 'walk'], friends: ['paco', 'anselmo', 'rosa'], season: true },
  dani: { hobbies: ['read', 'garden'], friends: ['rosa', 'marta'], season: true },
  octavio: { hobbies: ['read', 'walk'], friends: ['ramiro'], season: false },
  ramiro: { hobbies: ['walk'], friends: ['octavio'], season: false },
};
const DEFAULT = { hobbies: ['walk'], friends: [], season: false };
export const habitsOf = id => HABITS[id] || DEFAULT;
export const friendsOf = id => habitsOf(id).friends;
export const areFriends = (a, b) => friendsOf(a).includes(b) || friendsOf(b).includes(a);

const DAY = 864e5;
// The seasons (time.js SEASON_START: month from 0, day), and the hour it is too dark for anything outdoors in each
const SEASON_START = [[2, 20], [5, 21], [8, 22], [11, 21]];
const DUSK = [20.5, 21.5, 19, 17.75];
const AUTUMN = 2, WINTER = 3;
export function seasonNum(realDay) {
  const d = new Date(realDay * DAY), m = d.getUTCMonth(), dd = d.getUTCDate();
  let s = WINTER;
  for (let k = 0; k < 4; k++) { const [sm, sd] = SEASON_START[k]; if (m > sm || (m === sm && dd >= sd)) s = k; }
  return s;
}
// What their free time can turn into: the places they stroll to (not their work)
const LEISURE = new Set(['@errand', 'plaza', 'board', 'pond_w', 'pond_s']);
const HOBBY_SHARE = 0.5, SEASON_SHARE = 0.6, SQUARE_H = 0.5;
const num = id => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return h; };
const lot = (id, realDay, k) => ihash(realDay, num(id), 2900 + k);
// A hobby for a slot from `from` to `to`, or null: outdoors only until dusk (reading at home whenever)
function hobbyFor(id, realDay, k, to) {
  const L = habitsOf(id).hobbies, what = L[Math.floor(lot(id, realDay, 30 + k) * L.length)];
  if (what === 'read' || to <= DUSK[seasonNum(realDay)] + 0.25) return what;
  return L.includes('read') ? 'read' : null;
}

export function weekOf(id, realDay, kind, T, d) {
  if (!RHYTHMS || !d || d.law || !Array.isArray(T)) return T;
  const out = [], housed = !!d.home, season = seasonNum(realDay), dusk = DUSK[season];
  // (autumn and winter, on two working days in three: an afternoon in the fields or the forest)
  let toil = housed && habitsOf(id).season && kind === 'work' && (season === AUTUMN || season === WINTER) && lot(id, realDay, 0) < SEASON_SHARE ? (season === AUTUMN ? 'harvest' : 'wood') : null;
  for (let i = 0; i < T.length; i++) {
    const [h, token] = T[i], to = T[i + 1]?.[0] ?? 24;
    // (Sunday: from the chapel a while in the square, then where they were going)
    if (T[i - 1]?.[1] === '@chapel' && token !== 'plaza' && to > h + SQUARE_H + 0.25) { out.push([h, 'plaza'], [h + SQUARE_H, token]); continue; }
    if (!housed || h < 12 || token === d.work) { out.push(T[i]); continue; }
    // (back before dark: from dusk on, the place of before)
    if (toil && h < dusk - 0.75 && (LEISURE.has(token) || token === d.evening)) { out.push([h, `@season:${toil}:${token}`]); if (to > dusk) out.push([dusk, token]); toil = null; continue; }
    if (token === '@evening') { const w = lot(id, realDay, 10 + i) < HOBBY_SHARE && hobbyFor(id, realDay, i, to); out.push(w ? [h, `@evening:${w}`] : T[i]); continue; }
    if ((LEISURE.has(token) || token === d.evening) && lot(id, realDay, 10 + i) < HOBBY_SHARE) { const w = hobbyFor(id, realDay, i, to); if (w) { out.push([h, `@hobby:${w}:${token}`]); continue; } }
    out.push(T[i]);
  }
  return out;
}
