// The law's numbers (docs/planes/gta/PLAN-H-pueblo-vivo.md §4), with nothing of the game in them: what each crime costs, the levels,
// how a bounty goes down by itself and how long the cell is. And what a player's record may hold: anything else is left out
//   law[playerId] = { name, look, bounty, crimes: [[ms, kind, n, key?]], since, clean (the day of the last crime), cut (the last day it
//     went down), jail: { until (real ms), mins } | null, chases, regions? }
// regions (ROADMAP FASE 4, ?recompensaregion=0 to go without): the bounty split by where its crimes were, each part with its own
// clean day: { village | a hamlet's place key 'cx,cy' (explore.js): [n, clean, cut?] }. Its parts add up to bounty (fitRegions)
// (murder: beaten to death with the fists, brawl.js: over HUNTED at once; no_licence: hunting, fishing, a weapon, driving or a
// boat without the licence, seen, licences.js: larger each time, up to 150, past WANTED; gunfire: a gun fired in or near the
// village with a neighbour in earshot, 60, or past a person anywhere, 300 (wanted at once): firearms.js)
export const FINES = { theft_house: 20000, theft_stall: 15000, shove: 30000, shove_constable: 75000, evade: 0, assault: 40000, assault_constable: 100000, murder: 250000, murder_constable: 400000, no_licence: 7500, gunfire: 30000 };
// The most one of them can cost (what a guest asks for is capped: live.js 'crime')
const MOST = { theft_house: 70000, theft_stall: 15000, shove: 30000, shove_constable: 75000, evade: 250000, assault: 40000, assault_constable: 100000, murder: 250000, murder_constable: 400000, no_licence: 75000, gunfire: 200000 };
export const KINDS = Object.keys(FINES);
export const REPORTED = ['theft_house', 'theft_stall', 'shove', 'shove_constable', 'assault', 'assault_constable', 'murder', 'murder_constable', 'no_licence', 'gunfire'];   // (what each game says of itself; evade is the host's)
export const WANTED = 50000, HUNTED = 200000, BOUNTY_MAX = 1000000, CRIMES_KEPT = 12;
export const SIGHT = { fined: 6, wanted: 14, hunted: 24 };       // tiles: how far Ramiro sees you
// tiles/s. The design (PLAN-H §4.4): walking about as the player strolls, chasing at some 0.81 (wanted) and 0.86 (hunted) of
// the player's sprint, so escaping needs the sprint and its stamina; the player: 1.4 strolling, 3.4 jogging (he catches a
// jog), 5.8 sprinting (a full sprint gains about 20 tiles), entities.js GAIT
export const SPEEDS = { walk: 1.3, wanted: 4.7, hunted: 5.0 };
export const EVADE = 0.25, SURRENDER = 0.2, MINS_MAX = 5, COINS_A_MIN = 30000;
export const DECAY = 0.1, DECAY_MIN = 5000, CLEAN_DAYS = 2;

export const levelOf = n => (!(n > 0) ? null : n >= HUNTED ? 'hunted' : n >= WANTED ? 'wanted' : 'fined');
export const fineOf = (kind, n) => { const k = KINDS.includes(kind) ? kind : null, v = Math.round(Number.isFinite(n) ? n : 0); return !k ? 0 : Math.max(FINES[k], Math.min(MOST[k], v)); };
export const minsOf = bounty => Math.max(1, Math.min(MINS_MAX, Math.ceil(bounty / COINS_A_MIN)));
export const surrendered = bounty => Math.max(1, Math.round(bounty * (1 - SURRENDER)));
export const evadeOf = bounty => Math.max(5000, Math.round(bounty * EVADE));
// A record as of that day, after what it has gone down since (10 % a day, at least 10 coins, from the second clean day on)
export function decayed(rec, today) {
  const clean = Math.min(rec.clean, today), from = Math.max(Number.isFinite(rec.cut) ? Math.min(rec.cut, today) : -Infinity, clean + CLEAN_DAYS - 1);
  let b = rec.bounty, n = Math.min(400, today - from);
  if (!(n > 0)) return { bounty: b, clean, cut: Number.isFinite(rec.cut) ? Math.min(rec.cut, today) : null, changed: false };
  for (; n > 0 && b > 0; n--) b -= Math.max(DECAY_MIN, Math.round(b * DECAY));
  return { bounty: Math.max(0, b), clean, cut: today, changed: true };
}
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, a, b, d) => (Number.isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : d);
const text = (s, n) => String(typeof s === 'string' ? s : '').replace(/[\u0000-\u001f<>]/g, '').slice(0, n);
export const cleanName = s => text(s, 24);
// A record from outside (a save, the network), whole and within its limits; null if it is not one
export function cleanRecord(r, now = Date.now()) {
  if (!isMap(r) || !(Number.isFinite(r.bounty) && r.bounty > 0)) return null;
  const out = { name: text(r.name, 24), look: isMap(r.look) ? r.look : null, bounty: int(r.bounty, 1, BOUNTY_MAX, 1), crimes: [], since: int(r.since, 0, 1e14, now), clean: int(r.clean, 0, 1e6, 0), jail: null, chases: int(r.chases, 0, 999, 0) };
  if (Number.isFinite(r.cut)) out.cut = int(r.cut, 0, 1e6, 0);
  const R = cleanRegions(r.regions);
  if (R) out.regions = R;
  for (const c of Array.isArray(r.crimes) ? r.crimes.slice(-CRIMES_KEPT) : []) if (Array.isArray(c) && KINDS.includes(c[1]) && Number.isFinite(c[2])) { const q = [int(c[0], 0, 1e14, now), c[1], int(c[2], 0, BOUNTY_MAX, 0)]; if (typeof c[3] === 'string') q.push(text(c[3], 40)); out.crimes.push(q); }
  // (a sentence never runs longer than the longest one, whatever the clock it was written with)
  if (isMap(r.jail) && Number.isFinite(r.jail.until)) { const mins = int(r.jail.mins, 1, MINS_MAX, 1); out.jail = { until: Math.min(Math.round(r.jail.until), now + mins * 6e4), mins }; }
  return out;
}

// ---------- the bounty by region (ROADMAP FASE 4) ----------
export const VILLAGE = 'village';
export const RUMOUR = 0.3;       // of what is owed in other places, what is known here by hearsay
export const SURCHARGE = 0.25;   // settling at Ramiro's desk what is owed in a hamlet costs this much more
const RG = /^(village|-?\d{1,7},-?\d{1,7})$/;
export const isRegion = k => typeof k === 'string' && RG.test(k);
// The regions of a record from outside, whole and within their limits; null if there are none
export function cleanRegions(v) {
  if (!isMap(v)) return null;
  const out = {};
  let n = 0;
  for (const [k, a] of Object.entries(v)) {
    if (!isRegion(k) || !Array.isArray(a) || !(Number.isFinite(a[0]) && a[0] > 0) || ++n > 40) continue;
    const q = [int(a[0], 1, BOUNTY_MAX, 1), int(a[1], 0, 1e6, 0)];
    if (Number.isFinite(a[2])) q.push(int(a[2], 0, 1e6, 0));
    out[k] = q;
  }
  return n ? out : null;
}
// Its regions made to add up to its bounty (in place): what no region holds (an old save's whole bounty) is the village's; if they
// hold more (it went down without them), each goes down alike
export function fitRegions(r) {
  const R = isMap(r.regions) ? r.regions : (r.regions = {});
  let sum = 0;
  for (const k in R) sum += R[k][0];
  if (sum === r.bounty) return r;
  // (a new part keeps the record's clean and cut days, so an old save's bounty does not go down twice for the same days)
  if (sum < r.bounty) { const v = (R[VILLAGE] ||= Number.isFinite(r.cut) ? [0, r.clean || 0, r.cut] : [0, r.clean || 0]); v[0] += r.bounty - sum; return r; }
  const keys = Object.keys(R).sort((a, b) => R[b][0] - R[a][0] || (a < b ? -1 : 1)), k = r.bounty / sum;
  let left = r.bounty;
  for (const key of keys) { R[key][0] = Math.floor(R[key][0] * k); left -= R[key][0]; }
  if (keys.length) R[keys[0]][0] += left;
  for (const key of keys) if (!(R[key][0] > 0)) delete R[key];
  return r;
}
// Each region goes down by itself from its own second clean day (decayed); the bounty is what is left. Whether anything changed
export function decayRegions(r, today) {
  const R = fitRegions(r).regions;
  let changed = false, sum = 0;
  for (const k of Object.keys(R)) {
    const a = R[k], q = decayed({ bounty: a[0], clean: a[1], cut: a[2] }, today);
    a[1] = q.clean;
    if (q.changed) { changed = true; a[0] = q.bounty; a.length = 2; if (Number.isFinite(q.cut)) a.push(q.cut); }
    if (a[0] > 0) sum += a[0]; else delete R[k];
  }
  r.bounty = sum;
  return changed;
}
// What settling it all costs at Ramiro's: the village's (a fifth less if one gives oneself up) and the rest with the surcharge
export function settleOf(r, sur) {
  const v = r.regions?.[VILLAGE]?.[0] || 0, far = Math.max(0, r.bounty - v);
  return Math.max(1, (v ? (sur ? surrendered(v) : v) : 0) + Math.round(far * (1 + SURCHARGE)));
}
