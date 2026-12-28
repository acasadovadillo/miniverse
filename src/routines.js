// The neighbours' routines (docs/planes/gta/PLAN-H-pueblo-vivo.md §2): where each one is at any moment, as a pure function of
// the village's clock (the host's: time.js now), the weekday, the weather hour by hour and the village's projects. So every game
// and the world server agree with nothing sent. What is only drawn (a chair taken away, someone stopped to talk, a detour
// round what a player built) is neighbors.js's and never goes into it.
//
//   planFor(id, realDay)      their day: [{ h, at, spot }], by hour (h: the nominal hour; at: with the minutes of that day)
//   placeAt(id, nowMs)        { x, y, spot, moving, yaw, slot, until, from, goal } (until: ms the slot ends)
//   slotAt(id, nowMs)         the slot, without the walk: { spot, prev, start, until, i }
//   shopHours(shop, realDay)  [from, to] that day; openAt(id, shop, nowMs): its keeper at the counter, within those hours
//   dayKind(realDay)          'work' | 'sat' | 'sun' (the national holidays count as Sunday)
//
// A day is a list of [hour, place] in PEOPLE[id].routine (work, sat, sun). A place is a point of the village (world/village.js
// WALK_NODES: 'stall', 'pond_w'…) or a token made into one for that day:
//   @home     their chair, and from the hour they go to bed (bed, 23 by default) to half an hour before they leave, their bed
//   @lunch, @dinner, @lunch_long   at home, or in the tavern that day (eatOut)
//   @market   the stall they sell at on Saturdays (the project 'mercado'); @browse, from stall to stall, looking
//   @chapel   a pew (the project 'chapel'); the square until there is one
//   @evening  a stroll, a visit to another neighbour or receiving one; @errand, something to see to
//   @patrol   the constable's round, from point to point; @desk, at his desk in the law office (the project 'law_office')
//   @surgery  the surgeon at his desk in the clinic (the site 'clinic'), seeing whoever comes
//   @pharmacy the surgeon behind the counter of the pharmacy (the site 'pharmacy'; without it, at his desk)
//   @bake     the baker before her bread oven (the site 'bakery'); @counter, behind its counter, selling
//   @away     out of the village (those of the tavern: they come and go down the road); seat, their place in the tavern
// A neighbour with only `schedule` (or only `seat` and `hours`) gets a day out of it: nothing else has to be written
import { sited } from './world/homeat.js';
import { HOUSES, TAVERN, FOUNTAIN, CHAPEL, LAW_OFFICE, CLINIC, BAKERY, PHARMACY, WALK_NODES, WALK_EDGES, hasBuilding, houseStands, onVillageChange } from './world/village.js';
import { chapelPews, lawOfficePlan, clinicPlan, bakeryPlan } from './world/blueprints.js';
import { SHOPS } from './economy.js';
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { ihash } from './util.js';
import { apagada } from './opciones.js';
import { sickOf, lowOn } from './folkstate.js';   // (S7: a cold at home, a low day)
import { UP_H, STAIR, stairOf, stairAt } from './world/storey.js';
import { RHYTHMS, weekOf, areFriends } from './rhythms.js';   // (the week: hobbies, the season's work, friends; ?rutinas=0)

export const ROUTINES = !apagada('routines');
// Neighbours upstairs (?vecinosarriba=0: as before): two more places in the tavern, the chairs of the inn's upstairs hall by its
// hearth, reached up the inn's stairs. A spot up there has z (its height: storey.js UP_H) and up; the points of its way, a third
// number, their height (0 if none): along() gives it, so the feet follow the steps. Only while the stairs and the floor up
// there are standing (neighbors.js looks: every game sees the same world, so every game has the same days)
export const UPSTAIRS = ROUTINES && !apagada('vecinosarriba');
let innUp = UPSTAIRS;
export const innUpOn = () => innUp;
export function setInnUp(on) { on = UPSTAIRS && !!on; if (on !== innUp) { innUp = on; forget(); } }
// A neighbour's house with an upper floor somebody built on it and a stairs they can walk up (world/upway.js, looked at by
// neighbors.js): some stretches at home they spend up there. house → [{ x, y, yaw, pts }…], a place for each who lives in it
const upIn = new Map();
export function setHouseUp(house, list) {
  const sig = UPSTAIRS && list ? JSON.stringify(list) : '';
  if (sig === (upIn.get(house)?.sig || '')) return;
  if (sig) upIn.set(house, { sig, list }); else upIn.delete(house);
  forget();
}
export const houseUp = house => upIn.get(house)?.list || null;   // (the console, the tests)
const UP_P = 0.55;   // (how often a stretch at home, reading or out of the rain, is up there)
const HOUR = 36e5, DAY = 864e5;
export const SPEED = 1.3;            // tiles (m) a second, walking: an unhurried pace, a little under the player's stroll (1.4, entities.js GAIT)
const BED_HOUR = 23, WAKE = 0.5, JITTER = 0.08;   // hours
export const BELL_HOUR = 11 + 5 / 6;              // 11:50, Sundays: the bell calls
const CALL = BELL_HOUR + 1 / 60;
// Month and day of the national holidays (they count as Sundays)
const HOLIDAYS = new Set(['1-1', '1-6', '5-1', '8-15', '10-12', '11-1', '12-6', '12-8', '12-25']);
// Their Sunday hours (the rest of the week, economy.js): shorter, never closed the whole day. The tavern's do not change
export const SUNDAY_HOURS = { rosa: [10, 14], bruno: [10, 14], lia: [8, 13], dani: [10, 14] };
const MARKET_OF = { bruno: 'market_a', lia: 'market_b' };
const WET = new Set(['lluvia', 'tormenta', 'nieve', 'granizo', 'aguanieve']);

// ---------- the calendar ----------
export const weekdayOf = realDay => (((realDay + 4) % 7) + 7) % 7;   // 0 Sunday … 6 Saturday
export function isHoliday(realDay) { const d = new Date(realDay * DAY); return HOLIDAYS.has(`${d.getUTCMonth() + 1}-${d.getUTCDate()}`); }
export const testDay = { kind: null };   // (the tests: the kind of every day)
export function dayKind(realDay) {
  if (testDay.kind) return testDay.kind;
  const w = weekdayOf(realDay);
  return w === 0 || isHoliday(realDay) ? 'sun' : w === 6 ? 'sat' : 'work';
}
export const isBellDay = realDay => dayKind(realDay) === 'sun';
export function shopHours(shop, realDay) {
  const S = SHOPS[shop];
  return S ? (ROUTINES && dayKind(realDay) === 'sun' && SUNDAY_HOURS[shop]) || S.hours : null;
}

// ---------- the world they read ----------
// weather(realDay, hour): the village's weather then, as time.js and moreweather.js have it for this world; key: when it changes,
// the plans are made again
const env = { key: '', weather: null };
const plans = new Map(), roads = new Map(), spots = new Map();
const skies = new Map();   // (realDay → its weather: [[hour it comes in, weather]…])
const states = new Map(), now = new Map();   // (now: the slot each one is in, until it ends)
export function forget() { now.clear(); states.clear(); plans.clear(); skies.clear(); roads.clear(); spots.clear(); graph = null; }
export function setEnv(key, weather) { if (env.key !== key) { env.key = key; plans.clear(); skies.clear(); states.clear(); now.clear(); } env.weather = weather; }
onVillageChange(forget);
export const idNum = id => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 9973; return h; };
const roll = (id, realDay, k) => ihash(realDay, idNum(id), 2600 + k);
// The weather of a day: when each comes in (looked at every ten minutes, then to the half minute)
const LOOK = 1 / 6;
function skyOf(realDay) {
  let S = skies.get(realDay);
  if (S) return S;
  const at = h => env.weather?.(realDay, h);
  S = [[0, at(0)]];
  for (let n = 1; n < 144; n++) {
    const h = n * LOOK, w = at(h);
    if (w === S[S.length - 1][1]) continue;
    let a = h - LOOK, b = h;
    for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (at(m) === w) b = m; else a = m; }
    S.push([b, w]);
  }
  if (skies.size > 60) skies.clear();
  skies.set(realDay, S);
  return S;
}
const skyAt = (realDay, hour) => { const S = skyOf(realDay); let w = S[0][1]; for (const [h, v] of S) if (h <= hour) w = v; return w; };
// A slot of theirs from h to end, cut where the rain or the snow starts and where it is over: [[from, wet]…]. A lull shorter than
// LULL does not bring them out, nor the last half hour of the slot; not what falls in its first or last minutes either
const LULL = 0.9;
function wetParts(id, realDay, h, end) {
  const likes = PEOPLE[id]?.weather?.likes, spells = [], S = skyOf(realDay);
  S.forEach(([a, w], i) => {
    if (!WET.has(w) || likes?.includes(w)) return;
    const b = S[i + 1]?.[0] ?? 24, q = spells[spells.length - 1];
    if (q && a - q[1] < LULL) q[1] = b; else spells.push([a, b]);
  });
  const t0 = h + 0.15, out = [[h, spells.some(([a, b]) => t0 >= a && t0 < b)]];
  for (const [a, b] of spells) {
    if (a > t0 && a < end - 0.25) out.push([a, true]);
    if (b > t0 && b < end - 0.5) out.push([b, false]);
  }
  return out;
}
const here = id => { const d = PEOPLE[id]; return !!d && (!d.site || hasBuilding(d.site)); };
const housed = () => Object.keys(PEOPLE).filter(id => PEOPLE[id].home && here(id));

// ---------- the walk ----------
let graph = null;
function links() {
  if (graph) return graph;
  graph = {};
  for (const [a, b, need] of WALK_EDGES) if ((!need || hasBuilding(need)) && WALK_NODES[a] && WALK_NODES[b]) { (graph[a] ||= []).push(b); (graph[b] ||= []).push(a); }
  return graph;
}
const gap = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
// (up a stairs, the height too: the steps take a little longer than the floor)
const walkGap = (p, q) => { const dz = (q[2] || 0) - (p[2] || 0); return dz ? Math.hypot(p[0] - q[0], p[1] - q[1], dz) : gap(p, q); };
// The shortest way between two nodes: their names, both ends in, or null
export function nodesBetween(from, to) {
  const G = links(), best = { [from]: 0 }, prev = {}, open = new Set([from]);
  while (open.size) {
    let n = null;
    for (const o of open) if (n === null || best[o] < best[n]) n = o;
    if (n === to) { const out = [n]; while (prev[n]) out.unshift(n = prev[n]); return out; }
    open.delete(n);
    for (const m of G[n] || []) { const d = best[n] + gap(WALK_NODES[n], WALK_NODES[m]); if (!(m in best) || d < best[m]) { best[m] = d; prev[m] = n; open.add(m); } }
  }
  return null;
}
// The way from a spot to another: { pts, at: [distance to each], len }
function road(a, b) {
  const k = `${a.key}>${b.key}`;
  let r = roads.get(k);
  if (r) return r;
  const nodes = nodesBetween(a.node, b.node), raw = [];
  // (from a seat or a bed: they stand where they walk to it from)
  for (const p of [...a.via].reverse()) raw.push(p);
  for (const n of nodes || [a.node, b.node]) raw.push(WALK_NODES[n]);
  for (const p of b.via) raw.push(p);
  // (a spot whose node is passed in both directions would be walked to and back: not when they stay under the same roof)
  const same = !!a.room && a.room === b.room, pts = same ? [...[...a.via].reverse().slice(0, -2), ...b.via.slice(2)] : raw;
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + walkGap(pts[i - 1], pts[i]));
  roads.set(k, r = { pts, at, len: at[at.length - 1] || 0, from: a, to: b, out: same ? null : [a.via.length, raw.length - 1 - b.via.length] });
  return r;
}
export const roadBetween = (a, b) => road(a, b);
// The point of a road at a distance, which way it goes and how high it is: [x, y, dx, dy, z]
export function along(R, d) {
  const { pts, at } = R;
  if (pts.length < 2) return [pts[0]?.[0] ?? 0, pts[0]?.[1] ?? 0, 0, 1, pts[0]?.[2] || 0];
  let i = 1;
  while (i < pts.length - 1 && at[i] < d) i++;
  const [a, b] = [pts[i - 1], pts[i]], L = at[i] - at[i - 1] || 1, k = Math.max(0, Math.min(1, (d - at[i - 1]) / L)), za = a[2] || 0;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, (b[0] - a[0]) / L, (b[1] - a[1]) / L, za + ((b[2] || 0) - za) * k];
}

// ---------- the spots ----------
// A spot: { key, kind (what it is called: npc.where.<kind>), goal (npc.goal.<goal>), node (where it hangs from), via (the points
// from the node to it), x, y, yaw, pose, tile (the piece of furniture it needs, or null), room (indoors: whose), home, work
// (their counter), meal, hidden }
const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2, S = 0;
const CHAIR = 0.14, STOOL = 0.27, BED = 0.6, PEW = 0.1;
const sit = (yaw, h = CHAIR) => ({ kind: 'sit', yaw, h });
function make(o) {
  const last = o.via[o.via.length - 1] || WALK_NODES[o.node];
  const s = { x: last[0], y: last[1], yaw: null, pose: null, tile: null, room: null, home: null, work: false, meal: false, hidden: false, ...o };
  s.goal ||= s.kind;
  return s;
}
export const makeSpot = make;   // (business.js: before a counter, at a table of a player's tavern)
const spot = (key, fn) => { let s = spots.get(key); if (!s) spots.set(key, s = make({ key, ...fn() })); return s; };
const residents = house => Object.keys(PEOPLE).filter(id => PEOPLE[id].home === house);
// Inside a house: from its door to the room (the same for the whole house: road() takes the first two off indoors)
const enter = H => [[H.x0 + 6.5, H.y1 - 0.5], [H.x0 + 6.5, H.y1 - 1.9]];
// The law office: at the desk, and the bed of the back room (world/blueprints.js lawOfficePlan)
// (where the law office stands in this world: villagesites.js; again whenever the village changes)
let LAW, LX, LY, LAW_IN;
const placeLaw = () => { LAW = lawOfficePlan(LAW_OFFICE); LX = LAW_OFFICE.x0; LY = LAW_OFFICE.y0; LAW_IN = [[LX + 4.5, LY + 8.5], [LX + 4.5, LY + 7.3], [LX + 4.6, LY + 5.6]]; };
placeLaw();
onVillageChange(placeLaw);
const deskSpot = (kind = 'home') => spot(`law:${kind}`, () => ({ kind, goal: kind, node: 'door_law', via: [...LAW_IN, [LX + 5.7, LY + 5.4], [LAW.chair[0] + 0.5, LAW.chair[1] + 0.44]], yaw: S, pose: sit(S, STOOL), tile: LAW.chair, room: 'law_office', home: 'law_office', work: kind === 'law_desk' }));
const lawBed = () => spot('bed:law', () => ({ kind: 'asleep', goal: 'home', node: 'door_law', via: [...LAW_IN, [LX + 5.5, LY + 4.5], [LX + 5.5, LY + 3.2], [LX + 5.9, LY + 2.6]], pose: { kind: 'lie', yaw: S, h: BED }, tile: LAW.bed, room: 'law_office', home: 'law_office' }));
// The clinic: his chair behind the desk (at work, or at home in the evening), the patient's chair (a visitor's) and his bed
// (world/blueprints.js clinicPlan: the same rooms as the law office's, so the same way in)
let CLI, CLX, CLY, CLI_IN;
const placeClinic = () => { CLI = clinicPlan(CLINIC); CLX = CLINIC.x0; CLY = CLINIC.y0; CLI_IN = [[CLX + 4.5, CLY + 8.5], [CLX + 4.5, CLY + 7.3], [CLX + 4.6, CLY + 5.6]]; };
placeClinic();
onVillageChange(placeClinic);
const surgerySpot = (kind = 'home') => spot(`clinic:${kind}`, () => ({ kind, goal: kind, node: 'door_clinic', via: [...CLI_IN, [CLX + 5.7, CLY + 5.4], [CLI.chair[0] + 0.5, CLI.chair[1] + 0.44]], yaw: S, pose: sit(S), tile: CLI.chair, room: 'clinic', home: 'clinic', work: kind === 'clinic' }));
const patientSpot = who => spot(`visit:clinic:${who}`, () => ({ kind: 'visit', goal: 'visit', node: 'door_clinic', via: [...CLI_IN.slice(0, 2), [CLX + 5.5, CLY + 7.5], [CLI.patient[0] + 0.5, CLI.patient[1] + 0.56]], yaw: N, pose: sit(N), tile: CLI.patient, room: 'clinic', who }));
const clinicBed = () => spot('bed:clinic', () => ({ kind: 'asleep', goal: 'home', node: 'door_clinic', via: [...CLI_IN, [CLX + 5.5, CLY + 4.5], [CLX + 5.5, CLY + 3.2], [CLX + 5.9, CLY + 2.6]], pose: { kind: 'lie', yaw: S, h: BED }, tile: CLI.bed, room: 'clinic', home: 'clinic' }));
// The bakery (bakery.js): before the oven, behind the counter, her chair and her bed (world/blueprints.js bakeryPlan: the
// clinic's rooms, so the same way in)
let BK, BKX, BKY, BK_IN;
const placeBakery = () => { BK = bakeryPlan(BAKERY); BKX = BAKERY.x0; BKY = BAKERY.y0; BK_IN = [[BKX + 4.5, BKY + 8.5], [BKX + 4.5, BKY + 7.3], [BKX + 4.6, BKY + 5.6]]; };
placeBakery();
onVillageChange(placeBakery);
const ovenSpot = () => spot('bakery:oven', () => ({ kind: 'bakery', goal: 'bakery', node: 'door_bakery', via: [...BK_IN.slice(0, 2), [BKX + 2.5, BKY + 7.2], [BK.oven[0] + 0.5, BK.oven[1] + 0.35]], yaw: N, room: 'bakery', home: 'bakery', work: true }));
const counterSpot = () => spot('bakery:counter', () => ({ kind: 'bakery', goal: 'bakery', node: 'door_bakery', via: [...BK_IN, [BK.counter[0] + 0.5, BK.counter[1] + 0.45]], yaw: S, room: 'bakery', home: 'bakery', work: true }));
const bakeryChair = (kind = 'home') => spot(`bakery:${kind}`, () => ({ kind, goal: kind, node: 'door_bakery', via: [...BK_IN, [BKX + 5.5, BKY + 4.5], [BKX + 5.5, BKY + 3.4], [BKX + 3.5, BKY + 2.5], [BK.chair[0] + 0.5, BK.chair[1] + 0.44]], yaw: S, pose: sit(S), tile: BK.chair, room: 'bakery', home: 'bakery' }));
// (a visitor: at the counter, on the customers' side)
const bakeryGuest = who => spot(`visit:bakery:${who}`, () => ({ kind: 'visit', goal: 'visit', node: 'door_bakery', via: [...BK_IN.slice(0, 2), [BK.counter[0] + 0.5, BK.counter[1] + 2.4]], yaw: N, room: 'bakery', who }));
const bakeryBed = () => spot('bed:bakery', () => ({ kind: 'asleep', goal: 'home', node: 'door_bakery', via: [...BK_IN, [BKX + 5.5, BKY + 4.5], [BKX + 5.5, BKY + 3.2], [BKX + 5.9, BKY + 2.6]], pose: { kind: 'lie', yaw: S, h: BED }, tile: BK.bed, room: 'bakery', home: 'bakery' }));
// The pharmacy (pharmacy.js): Octavio behind its counter, past its east end
const pharmacySpot = () => spot('pharmacy:counter', () => { const { x0, y0 } = PHARMACY; return { kind: 'pharmacy', goal: 'pharmacy', node: 'door_pharmacy', via: [[x0 + 3.5, y0 + 6.5], [x0 + 3.5, y0 + 5.3], [x0 + 4.75, y0 + 4.4], [x0 + 4.75, y0 + 2.5], [x0 + 2.5, y0 + 2.45]], yaw: S, room: 'pharmacy', work: true }; });
const ROUNDS = ['plaza', 'board', 'p29', 'p34', 'p37', 'p41', 'p43', 'p46', 'p52', 'p55', 'p57', 'p46', 'p37', 'p29', 'easel'];
// A stop of the round: a step aside of the point, where nobody else stands
const roundSpot = node => spot(`round:${node}`, () => { const [x, y] = WALK_NODES[node]; return { kind: 'patrol', node, via: [[x + 0.62, y + 0.72]] }; });
function chairOf(house, i, who, kind = 'home') {
  if (house === 'law_office') return deskSpot();
  if (house === 'clinic') return kind === 'visit' ? patientSpot(who) : surgerySpot();
  if (house === 'bakery') return kind === 'visit' ? bakeryGuest(who) : bakeryChair();
  const H = HOUSES[house], left = i % 2 === 0, x = H.x0 + (left ? 7.62 : 9.38), y = H.y0 + 4.5;
  return spot(`${kind}:${house}:${i % 2}:${kind === 'visit' ? who : ''}`, () => ({ kind, goal: kind, node: `door_${house}`, via: [...enter(H), [H.x0 + (left ? 6.9 : 9.4), H.y0 + 5.9], [x, y]],
    yaw: left ? E : W, pose: sit(left ? E : W), tile: [H.x0 + (left ? 7 : 9), H.y0 + 4], room: house, home: kind === 'home' ? house : null, who }));
}
// The bed (the second one of a house with two, along the west wall; world/blueprints.js)
function bedOf(house, i) {
  if (house === 'law_office') return lawBed();
  if (house === 'clinic') return clinicBed();
  if (house === 'bakery') return bakeryBed();
  const H = HOUSES[house], second = i > 0;
  return spot(`bed:${house}:${i}`, () => ({ kind: 'asleep', goal: 'home', node: `door_${house}`, via: [...enter(H), [H.x0 + 3.2, H.y0 + (second ? 6.6 : 3.9)], second ? [H.x0 + 2.4, H.y0 + 6.5] : [H.x0 + 2.3, H.y0 + 2.6]],
    pose: { kind: 'lie', yaw: second ? E : S, h: BED }, tile: [H.x0 + 1, H.y0 + (second ? 5 : 1)], room: house, home: house }));
}
const TD = [[TAVERN.x0 + 5.5, TAVERN.y1 - 0.5], [TAVERN.x0 + 5.5, TAVERN.y1 - 1.7]], TX = TAVERN.x0, TY = TAVERN.y0;
// The free places of the tavern: the stool in the middle, the chairs nobody has and three places standing at the bar
const tavernSeats = () => [
  { via: [[TX + 4.5, TY + 4.4], [TX + 4.5, TY + 3.5]], yaw: N, pose: sit(N, STOOL), tile: [TX + 4, TY + 3] },
  { via: [[TX + 4.6, TY + 5.5], [TX + 3.38, TY + 5.5]], yaw: W, pose: sit(W), tile: [TX + 3, TY + 5] },
  { via: [[TX + 5.5, TY + 4.5], [TX + 5.5, TY + 5.5], [TX + 6.62, TY + 5.5]], yaw: E, pose: sit(E), tile: [TX + 6, TY + 5] },   // (the inn's stairs took the chair beyond: world/inn.js)
  { via: [[TX + 5.2, TY + 4.5], [TX + 5.5, TY + 3.35]], yaw: N },
  { via: [[TX + 4.5, TY + 4.5], [TX + 3.5, TY + 3.4]], yaw: N },
  { via: [[TX + 4.5, TY + 4.5], [TX + 1.5, TY + 3.5]], yaw: N },
  // (upstairs, UPSTAIRS: the two chairs of the hall's table, by the hearth; world/blueprints.js innUpperBlueprint)
  { via: [...upWay(), [TX + 4.5, TY + 2.5, UP_H], [TX + 4.5, TY + 1.5, UP_H], [TX + 3.38, TY + 1.5, UP_H]], yaw: W, pose: sit(W), tile: [TX + 3, TY + 1], z: UP_H, up: true },
  { via: [...upWay(), [TX + 1.62, TY + 2.5, UP_H], [TX + 1.62, TY + 1.5, UP_H]], yaw: E, pose: sit(E), tile: [TX + 1, TY + 1], z: UP_H, up: true },
];
// The way up the inn's stairs (blueprints.js tavernBlueprint: up northwards by the east wall), from the tavern's door to the hall
// up there: along the south wall to the stairs' foot, up its steps (the height rising with them) and onto the landing
function upWay() {
  const S = stairOf(TX + 8.5, TY + 5.5, Math.PI), at = (s, z) => [...stairAt(S, s), z];
  return [[TX + 5.5, TY + 6.3], at(-0.5, 0), at(0, 0), at(STAIR.L, UP_H), at(STAIR.L + 0.5, UP_H)];
}
export const SEATS = 6, BAR_FROM = 3;   // (how many, and from which one on they are standing at the bar)
const seatsNow = () => (innUp ? SEATS + 2 : SEATS);   // (with the hall upstairs, its two chairs too)
export const tavernSpot = (i, meal = true) => spot(`tavern:${i}:${meal ? 1 : 0}`, () => { const q = tavernSeats()[i]; return { kind: 'taberna', goal: 'taberna', node: 'tavern_door', room: 'taberna', meal, ...q, via: [...TD, ...q.via] }; });
// Their own place there (PEOPLE seat): the way to it
const SEAT_VIA = sited({ anselmo: [[-96.5, -3.4], [-94.5, -3.7], [-94.5, -6.55]], eusebio: [[-97.6, -3.6], [-99.5, -3.7]], ines: [[-96.5, -3.5], [-95.5, -3.7]], marta: [[-97.6, -3.6], [-100.4, -3.5]], paco: [[-96.4, -2.4]] });
const seatSpot = id => spot(`seat:${id}`, () => {
  const d = PEOPLE[id], [x, y, yaw] = d.seat, keeper = !!d.shop && !d.sits;
  return { kind: 'taberna', goal: 'taberna', node: 'tavern_door', via: [...TD, ...(SEAT_VIA[id] || []), [x, y]], yaw, pose: d.sits ? sit(yaw, d.sits) : null, tile: d.sits ? [Math.floor(x), Math.floor(y)] : null, room: 'taberna', work: d.work === 'taberna', meal: !keeper && !d.mends, seat: true, keeper };
});
// Who eats out takes the same place all day, and nobody else has it
function seatIndex(id, realDay) { const i = housed().indexOf(id), n = seatsNow(); return (Math.max(0, i) + Math.floor(ihash(realDay, 5, 2611) * n)) % n; }
// The pews, or a place by the fountain, in the order of PEOPLE
function chapelSpot(id) {
  const i = Object.keys(PEOPLE).filter(q => !PEOPLE[q].fixed).indexOf(id);
  if (!hasBuilding('chapel')) return spot(`fountain:${i}`, () => {
    const a = (100 + (i % 5) * 40) * Math.PI / 180, r = i < 5 ? 2.3 : 3.1, x = FOUNTAIN.x + Math.cos(a) * r, y = FOUNTAIN.y + Math.sin(a) * r;
    return { kind: 'plaza', goal: 'plaza', node: 'p29', via: [[x, y]], yaw: Math.atan2(FOUNTAIN.x - x, FOUNTAIN.y - y), gather: true };
  });
  const L = chapelPews(CHAPEL.x0, CHAPEL.y0), q = L[i % L.length], [tx, ty] = q.seat, x = tx + 0.5, y = ty + 0.5, cx = CHAPEL.x0 + 3.5;
  return spot(`pew:${i}`, () => ({ kind: 'chapel', goal: 'chapel', node: 'chapel_door', via: [[cx, CHAPEL.y1 - 0.5], [cx, CHAPEL.y1 - 1.6], [cx, y - 0.62], [x, y - 0.62], [x, y]], yaw: N, pose: sit(N, PEW), tile: q.tile, room: 'chapel', gather: true }));
}
const awaySpot = () => spot('away', () => ({ kind: 'away', goal: 'away', node: 'road_s', via: [], hidden: true }));
// A point of the village. Two people on a stroll at the same one do not stand in each other (aside: by who they are)
const FACE = { stall: S, forge: S, easel: W, market_a: S, market_b: S, pond_w: E, pond_s: N, board: W, shop_front: N, browse_a: N, browse_b: N };
function nodeSpot(id, node, { work = false, kind, aside = !work } = {}) {
  const k = kind || (node.startsWith('pond') ? 'pond' : node.startsWith('market') ? 'market' : node.startsWith('browse') || node === 'shop_front' ? 'shopping' : node.startsWith('door') ? 'home' : node);
  if (node.startsWith('door')) return spot(node, () => ({ kind: 'home', goal: 'home', node, via: [], hidden: true, home: node.slice(5), room: null, door: true }));
  return spot(`${node}:${work ? 'w' : ''}:${aside ? id : ''}`, () => {
    const [x, y] = WALK_NODES[node], a = idNum(id) * 2.4, r = 0.42;
    return { kind: k, node, via: aside ? [[x + Math.sin(a) * r, y + Math.cos(a) * r]] : [], yaw: FACE[node] ?? null, work };
  });
}

// ---------- the day ----------
const eatsOut = (id, realDay, meal) => {
  const base = PEOPLE[id].eatOut ?? 0, w = weekdayOf(realDay), p = meal === 'lunch_long' ? 0.6 : meal === 'dinner' && (w === 5 || w === 6) ? base * 2 : base;
  return roll(id, realDay, meal === 'dinner' ? 2 : 1) < p;
};
// Some evenings, somebody visits somebody (not with rain or snow at VISIT_H): { who, host } or null
const VISIT_H = 20;
export function visitOf(realDay) {
  const L = housed().filter(q => !PEOPLE[q].law);
  if (L.length < 2 || ihash(realDay, 31, 2671) > 0.4 || WET.has(skyAt(realDay, VISIT_H))) return null;
  const who = L[Math.floor(ihash(realDay, 32, 2671) * L.length)], all = L.filter(q => PEOPLE[q].home !== PEOPLE[who].home);
  // (rhythms.js: a friend's house, if they have one in the village)
  const pals = RHYTHMS ? all.filter(q => areFriends(who, q)) : [], to = pals.length ? pals : all;
  return to.length ? { who, host: to[Math.floor(ihash(realDay, 33, 2671) * to.length)] } : null;
}
// Some other evenings (rhythms.js), two friends meet at the tavern, or one goes to find a friend who is always there:
// { a, b (the other one, if they live in the village too) } or null
export function meetOf(realDay) {
  if (!RHYTHMS || ihash(realDay, 34, 2671) > 0.35) return null;
  const v = visitOf(realDay), L = housed().filter(q => !PEOPLE[q].law && q !== v?.who && q !== v?.host);
  const pals = a => Object.keys(PEOPLE).filter(q => q !== a && areFriends(a, q) && here(q) && (L.includes(q) || (PEOPLE[q].seat && !PEOPLE[q].home)));
  const can = L.filter(q => pals(q).length);
  if (!can.length) return null;
  const a = can[Math.floor(ihash(realDay, 35, 2671) * can.length)], P = pals(a), b = P[Math.floor(ihash(realDay, 36, 2671) * P.length)];
  return { a, b: L.includes(b) ? b : null, with: b };
}
const ERRANDS = { bruno: ['shop_front', 'pond_s', 'plaza'], dani: ['shop_front', 'board', 'pond_s'], rosa: ['board', 'plaza'], lia: ['shop_front', 'board'], octavio: ['shop_front', 'board', 'plaza'] };
const shelter = (id, realDay, k) => (roll(id, realDay, 40 + k) < 0.45 && PEOPLE[id].home ? tavernSpot(seatIndex(id, realDay), false) : null);
const chairAt = id => { const h = PEOPLE[id].home; return chairOf(h, residents(h).indexOf(id), null); };
// (up there, or null: not the first stretch of the day, the one they get up in)
function upHome(id, realDay, i) {
  const h = PEOPLE[id].home, k = residents(h).indexOf(id), q = upIn.get(h)?.list[k];
  if (!q || !i || roll(id, realDay, 90 + i) >= UP_P) return null;
  return spot(`up:${h}:${k}`, () => ({ kind: 'home', goal: 'home', node: `door_${h}`, via: [enter(HOUSES[h])[0], q.pts[0].slice(0, 2), ...q.pts], yaw: q.yaw, room: h, home: h, z: UP_H, up: true }));
}
// (wet: it rains or snows then, and they do not like it)
function resolve(id, token, realDay, i, wet = false) {
  const d = PEOPLE[id];
  // (the week's tokens, rhythms.js: @hobby:<what>:<place>, @season:<what>:<place>, @evening:<what>)
  if (token.charCodeAt(0) === 64 && token.indexOf(':') > 0) {
    const [tag, what, was] = token.split(':');
    const sp = (tag === '@evening' && eveningOf(id, realDay, d)) || weekSpot(id, what, realDay, i, wet);
    if (sp) return sp;
    token = tag === '@evening' ? '@evening' : was;
  }
  switch (token) {
    case 'seat': return seatSpot(id);
    case '@away': return awaySpot();
    case '@home': return d.home ? upHome(id, realDay, i) || chairAt(id) : awaySpot();
    case '@lunch': case '@dinner': case '@lunch_long': {
      if (!d.home) return d.seat ? seatSpot(id) : awaySpot();
      return eatsOut(id, realDay, token.slice(1)) ? tavernSpot(seatIndex(id, realDay)) : mealAt(id);
    }
    case '@market': return MARKET_OF[id] && hasBuilding(MARKET_OF[id]) ? nodeSpot(id, MARKET_OF[id], { work: true }) : d.work && WALK_NODES[d.work] ? nodeSpot(id, d.work, { work: true }) : nodeSpot(id, 'plaza');
    case '@browse': return nodeSpot(id, ((q => (q !== 'shop_front' && !hasBuilding(q === 'browse_a' ? 'market_a' : 'market_b') ? 'shop_front' : q))(['browse_a', 'shop_front', 'browse_b'][(i + idNum(id)) % 3])));
    case '@chapel': return chapelSpot(id);
    case '@desk': return deskSpot('law_desk');
    case '@surgery': return surgerySpot('clinic');
    case '@pharmacy': return pharmacySpot();
    case '@bake': return ovenSpot();
    case '@counter': return counterSpot();
    case '@patient': return patientSpot(id);
    case '@patrol': return roundSpot(ROUNDS[(i + Math.floor(roll(id, realDay, 9) * ROUNDS.length)) % ROUNDS.length]);
    case '@evening': {
      const e = eveningOf(id, realDay, d);
      if (e) return e;
      token = d.evening || 'plaza';
      break;
    }
    case '@errand': { const L = ERRANDS[id] || ['plaza', 'board']; token = L[Math.floor(roll(id, realDay, 7) * L.length)]; break; }
  }
  if (token === d.work) return nodeSpot(id, token, { work: true });
  if (token.startsWith('door')) return nodeSpot(id, token);
  // (what is for pleasure, not with rain or snow: home, or the tavern)
  if (wet && d.home) return shelter(id, realDay, i) || upHome(id, realDay, i) || chairAt(id);
  return nodeSpot(id, token);
}
// An evening's visit, receiving one, a low day's company (S7) or a friend at the tavern (rhythms.js): their spot, or null
function eveningOf(id, realDay, d) {
  const v = visitOf(realDay);
  if (v?.who === id) { const H = PEOPLE[v.host].home; return chairOf(H, 1, v.host, 'visit'); }
  if (v?.host === id) { const h = d.home; return chairOf(h, 0, null); }
  if (d.home && lowOn(id, realDay)) return tavernSpot(seatIndex(id, realDay), false);   // (a low day: company, S7)
  const m = RHYTHMS && d.home ? meetOf(realDay) : null;
  if (m && (m.a === id || m.b === id)) { const t = tavernSpot(seatIndex(id, realDay), false), who = m.a === id ? m.with : m.a, k = `meet:${t.key}:${who}`; return spot(k, () => ({ ...t, key: k, hobby: 'tavern', who })); }
  return null;
}
// ---------- the week's places (rhythms.js) ----------
// The lane they walk up and down, a stop every STROLL hours; the patch before a house's door (x from its west wall)
const STROLL_NODES = ['p37', 'p41', 'p43', 'p46', 'p52', 'p55', 'p57', 'p55', 'p52', 'p46', 'p43', 'p41'], STROLL = 0.3;
const GARDEN_X = { rosa: 9.6, bruno: 3.4, dani: 9.6 };
const strollSpot = (id, q) => {
  const node = STROLL_NODES[(q + idNum(id)) % STROLL_NODES.length];
  return spot(`stroll:${node}:${id}`, () => { const [x, y] = WALK_NODES[node], a = idNum(id) * 2.4; return { kind: 'stroll', goal: 'stroll', node, via: [[x + Math.sin(a) * 0.5, y + Math.cos(a) * 0.5]], hobby: 'walk', stroll: true }; });
};
// At the pond's edge, along the shore from its point (not on whoever works there), facing the water: they cast (three/trades3d.js)
const fishSpot = (id, node) => spot(`fish:${node}:${id}`, () => {
  const [x, y] = WALK_NODES[node], off = idNum(id) % 2 ? 1.3 : -1.3, along = node === 'pond_w';
  return { kind: 'fish', goal: 'pond', node, via: [along ? [x, y + off] : [x + off, y]], yaw: FACE[node] ?? null, trade: 'fisher', hobby: 'fish' };
});
const gardenSpot = (id, house) => spot(`garden:${house}:${id}`, () => {
  const H = HOUSES[house], x = H.x0 + (GARDEN_X[house] ?? 3.4) + residents(house).indexOf(id) * 1.2;
  return { kind: 'garden', goal: 'garden', node: `door_${house}`, via: [[x, H.y1 + 1.1]], yaw: N, trade: 'farmers', hobby: 'garden' };
});
// Out of the village down the road, to the fields or the forest, and back
const toilSpot = what => spot(`toil:${what}`, () => ({ kind: what, goal: what, node: 'road_s', via: [], hidden: true, toil: true, hobby: what }));
// Their hobby or the season's work as a spot, or null (the place of before): with rain or snow only reading at home
function weekSpot(id, what, realDay, i, wet) {
  const d = PEOPLE[id];
  if (what === 'read') { if (!d.home) return null; const c = upHome(id, realDay, i) || chairAt(id); return spot(`read:${c.key}`, () => ({ ...c, key: `read:${c.key}`, kind: 'read', goal: 'home', hobby: 'read' })); }
  if (wet) return null;
  if (what === 'fish') return fishSpot(id, roll(id, realDay, 70 + i) < 0.5 ? 'pond_w' : 'pond_s');
  if (what === 'garden') return d.home && HOUSES[d.home] && houseStands(HOUSES[d.home]) ? gardenSpot(id, d.home) : null;
  if (what === 'walk') return strollSpot(id, Math.floor(roll(id, realDay, 80 + i) * STROLL_NODES.length));
  if (what === 'harvest' || what === 'wood') return toilSpot(what);
  return null;
}
// What they did (or are doing) of the week's today, by that moment: 'fish', 'read', 'garden', 'walk', 'harvest', 'wood',
// 'tavern', or null (chatter.js: they tell each other)
export function didToday(id, nowMs) {
  if (!RHYTHMS || !PEOPLE[id] || PEOPLE[id].fixed) return null;
  const day = Math.floor(nowMs / DAY), hour = (nowMs - day * DAY) / HOUR, P = planFor(id, day);
  let out = null;
  for (let i = 0; i < P.length && P[i].at <= hour; i++) if (P[i].spot.hobby) out = P[i].spot.hobby;
  return out;
}
const mealAt = id => { const c = chairAt(id); return spot(`meal:${c.key}`, () => ({ ...c, key: `meal:${c.key}`, meal: true })); };
// The template of their day, as [hour, place]
function template(id, realDay) {
  const d = PEOPLE[id], kind = dayKind(realDay), R = d.routine || {};
  // (S7, folkstate.js: ill, a day at home; the first day, the surgeon at ten)
  const ill = d.home && id !== 'octavio' ? sickOf(id, realDay) : null;
  if (ill) return ill.day === 0 && PEOPLE.octavio ? [[0, '@home'], [10, '@patient'], [11, '@home']] : [[0, '@home']];
  // (the pharmacy not built in this world: the surgeon stays at his desk)
  const L = R[kind] || R.work;
  if (L) return weekOf(id, realDay, kind, hasBuilding('pharmacy') ? L : L.filter(e => e[1] !== '@pharmacy'), d);
  if (d.seat) {
    const [a, b] = d.hours;
    return b > 24 ? [[0, 'seat'], [b - 24, '@away'], [a, 'seat']] : [[0, '@away'], [a, 'seat'], [b, '@away']];
  }
  return d.schedule || [[0, '@away']];
}
export function planFor(id, realDay) {
  const k = `${id}:${realDay}`;
  let P = plans.get(k);
  if (P) return P;
  if (plans.size > 400) { plans.clear(); now.clear(); }
  const d = PEOPLE[id], T = template(id, realDay), out = [], bed = d.bed ?? BED_HOUR, own = d.home ? residents(d.home).indexOf(id) : -1;
  T.forEach(([h, token], i) => {
    const end = T[i + 1]?.[0] ?? 24, parts = wetParts(id, realDay, h, end), sp = resolve(id, token, realDay, i, parts[0][1]);
    // (a walk for pleasure starts some minutes later or earlier each day; work, meals and the call, at their hour)
    const free = !sp.work && !sp.meal && !sp.gather && h > 0 && token !== '@home' && token !== 'seat' && token !== '@away';
    const at = h + (free ? roll(id, realDay, 60 + i) * JITTER : 0);
    if (token === '@home' && d.home) {
      // (the night's sleep: at 0 h until half an hour before they go out, and from their bed hour on; they get up at their chair)
      const asleep = bedOf(d.home, own), wake = Math.max(0, end - WAKE);
      if (h < 6) { out.push({ h, at, spot: asleep }); if (wake < end) out.push({ h: wake, at: wake, spot: sp, wake: true }); return; }
      if (h >= bed) { out.push({ h, at, spot: asleep }); return; }
      out.push({ h, at, spot: sp });
      if (bed < end) out.push({ h: bed, at: bed, spot: asleep });
      return;
    }
    out.push({ h, at, spot: sp });
    // (the round: a stop every twelve minutes)
    if (token === '@patrol') for (let q = 1; h + q * 0.2 < end - 0.1; q++) out.push({ h, at: at + q * 0.2, spot: resolve(id, token, realDay, i + q) });
    // (a walk: up and down the lane, a stop every STROLL hours)
    const walk = (h0, at0, to) => { for (let q = 1; h0 + q * STROLL < to - 0.1; q++) out.push({ h: h0, at: at0 + q * STROLL, spot: strollSpot(id, Math.floor(roll(id, realDay, 80 + i) * STROLL_NODES.length) + q) }); };
    if (sp.stroll) walk(h, at, parts[1]?.[0] ?? end);
    // (round the market: from stall to stall)
    if (token === '@browse') for (let q = 1; h + q * 0.35 < end - 0.1; q++) out.push({ h, at: h + q * 0.35, spot: resolve(id, token, realDay, i + q) });
    // (the weather changes meanwhile: under cover when the rain or the snow starts, and out again once it is over. What does
    // not depend on it, their work or a meal, is the same place: nothing to do. h, the hour people say: to the quarter)
    let cur = sp;
    for (let k = 1; k < parts.length; k++) {
      const [from, wet] = parts[k], s = resolve(id, token, realDay, i, wet);
      if (s === cur) continue;
      cur = s;
      const h0 = Math.round(from * 4) / 4, at0 = from + roll(id, realDay, 60 + i) * JITTER;
      out.push({ h: h0, at: at0, spot: s });
      if (s.stroll) walk(from, at0, parts[k + 1]?.[0] ?? end);
    }
  });
  plans.set(k, P = out);
  return P;
}
const lastOf = (id, realDay) => { const P = planFor(id, realDay); return P[P.length - 1]; };
export function slotAt(id, nowMs) {
  const was = now.get(id);
  if (was && nowMs >= was.start && nowMs < was.end) return was;
  const day = Math.floor(nowMs / DAY), hour = (nowMs - day * DAY) / HOUR, P = planFor(id, day);
  let i = 0;
  while (i + 1 < P.length && P[i + 1].at <= hour) i++;
  const prev = i > 0 ? P[i - 1].spot : lastOf(id, day - 1).spot;
  // (the end: the next slot that is somewhere else, tomorrow's if there is none today)
  let next = null;
  for (let j = i + 1; j < P.length && !next; j++) if (P[j].spot !== P[i].spot) next = { ms: day * DAY + P[j].at * HOUR, h: P[j].h, spot: P[j].spot };
  if (!next) for (const s of planFor(id, day + 1)) if (s.spot !== P[i].spot) { next = { ms: (day + 1) * DAY + s.at * HOUR, h: s.h, spot: s.spot }; break; }
  const out = { spot: P[i].spot, prev, start: day * DAY + P[i].at * HOUR, end: day * DAY + (P[i + 1]?.at ?? 24) * HOUR, until: next?.ms ?? (day + 2) * DAY, untilHour: next?.h ?? null, next: next?.spot || null, i, day };
  now.set(id, out);
  return out;
}
// At home: the (nominal) hour they go out, today or tomorrow, or null
export function leavesHome(id, nowMs) {
  const s = slotAt(id, nowMs);
  for (const [day, from] of [[s.day, s.i + 1], [s.day + 1, 0], [s.day + 2, 0]]) { const P = planFor(id, day); for (let j = from; j < P.length; j++) if (!P[j].spot.home) return P[j].h; }
  return null;
}
// Their free time that day: [[from, to]…], hours (business.js: when they may go shopping). Not at work, at a meal, at the chapel or
// asleep; of their time out of the village, the last two hours before they come
export function freeSlots(id, realDay) {
  const P = planFor(id, realDay), out = [];
  P.forEach((e, i) => {
    const s = e.spot, end = P[i + 1]?.at ?? 24, seated = s.seat && !s.keeper;
    if (s.work || s.gather || s.door || s.toil || s.kind === 'asleep' || (s.meal && !seated)) return;
    const from = s.kind === 'away' ? Math.max(e.at, end - 2) : e.at;
    if (s.kind === 'away' && !P[i + 1]) return;
    // (those who spend the day at the tavern, not while they eat there)
    for (const [a, b] of seated ? [[from, Math.min(end, 13.5)], [Math.max(from, 15.5), Math.min(end, 20.5)], [Math.max(from, 22.5), end]] : [[from, end]]) {
      if (b <= a) continue;
      const q = out[out.length - 1];
      if (q && a - q[1] < 0.01) q[1] = b; else out.push([a, b]);
    }
  });
  return out;
}
// And the time of their meals
export function mealSlots(id, realDay) {
  const P = planFor(id, realDay), out = [];
  P.forEach((e, i) => {
    const s = e.spot, end = P[i + 1]?.at ?? 24;
    if (!s.meal) return;
    if (!s.seat) out.push([e.at, end]);
    else for (const [a, b] of [[13.5, 15], [20.5, 22]]) if (Math.min(end, b) - Math.max(e.at, a) > 0.5) out.push([Math.max(e.at, a), Math.min(end, b)]);
  });
  return out;
}
// The way they have to walk in a slot (what neighbors.js draws may go round a wall: detour(R, slot))
export const roadOf = s => (s.prev === s.spot || (s.prev.room === s.spot.room && Math.hypot(s.prev.x - s.spot.x, s.prev.y - s.spot.y) < 0.02) ? null : road(s.prev, s.spot));
export function placeAt(id, nowMs, detour = null) {
  const s = slotAt(id, nowMs);
  let R = roadOf(s);
  if (R && detour) R = detour(R, s);
  const d = R ? Math.max(0, (nowMs - s.start) / 1000) * SPEED : 0;
  if (R && d < R.len) {
    const [x, y, dx, dy, z] = along(R, d);
    return { x, y, z, dx, dy, spot: s.spot, moving: true, yaw: null, slot: s };
  }
  return { x: s.spot.x, y: s.spot.y, z: s.spot.z || 0, dx: 0, dy: 0, spot: s.spot, moving: false, yaw: s.spot.yaw, slot: s };
}
// Is their shop open: them at the counter (not walking to it) within the day's hours
export function openAt(id, shop, nowMs) {
  const day = Math.floor(nowMs / DAY), hour = (nowMs - day * DAY) / HOUR;
  const H = shopHours(shop, day), h = H && H[1] > 24 && hour < 6 ? hour + 24 : hour;
  if (!H || h < H[0] || h >= H[1]) return false;
  if (PEOPLE[id]?.fixed) return true;
  const a = placeAt(id, nowMs);
  return a.spot.work && !a.moving;
}
// When it opens next: { hour, day (days from now) } or null (within a week)
export function opensNext(id, shop, nowMs) {
  const step = 5 * 6e4;
  for (let t = Math.ceil(nowMs / step) * step, n = 0; n < 7 * 288; n++, t += step) if (openAt(id, shop, t)) { const ms = opening(id, shop, t, step, nowMs); return { hour: (ms % DAY) / HOUR, day: Math.floor(ms / DAY) - Math.floor(nowMs / DAY), ms }; }
  return null;
}
// When neighbour id is next at work, a service without a shop (the surgeon at his desk): { hour, day (days from now), ms } or
// null (not within a week). For a slot still to come, the hour it starts (they set off then, from next door); for the one
// they are in already but still walking to, the minute they get there (not a time that has gone)
export function worksNext(id, nowMs, room = null) {
  const step = 5 * 6e4, at = t => { const a = placeAt(id, t); return a.spot.work && !a.moving && (!room || a.spot.room === room) ? a : null; };
  for (let t = Math.floor(nowMs / step) * step + step, n = 0; n < 7 * 288; n++, t += step) {
    const a = at(t);
    if (!a) continue;
    let ms = a.slot.start;
    if (ms <= nowMs) { ms = t; while (ms - 6e4 > nowMs && at(ms - 6e4)) ms -= 6e4; }
    return { hour: (ms % DAY) / HOUR, day: Math.floor(ms / DAY) - Math.floor(nowMs / DAY), ms };
  }
  return null;
}
// (the hour they set off for the counter or the shop's hour, not the minute they get there)
function opening(id, shop, t, step, nowMs) {
  const s = slotAt(id, t).start, day = Math.floor(t / DAY), h = day * DAY + shopHours(shop, day)[0] * HOUR, ms = Math.max(s, h > t ? -Infinity : h);
  return ms > t - step - 6e4 && ms > nowMs - 6e4 ? ms : t;
}
// A shop for the map: { open, at: [x, y] where its keeper sells (or will), change: ms it opens or closes } (kept until then)
export function shopState(id, shop, nowMs) {
  let s = states.get(id);
  if (s && nowMs >= s.from && nowMs < s.change) return s;
  const open = openAt(id, shop, nowMs), step = 6e4;
  let t = Math.floor(nowMs / step) * step + step;
  // (by the minute within the hour, then every five)
  for (let n = 0; n < 2100 && openAt(id, shop, t) === open; n++) t += n < 60 ? step : step * 5;
  for (let n = 0; n < 4 && openAt(id, shop, t - step) !== open; n++) t -= step;
  if (!open) t = Math.max(nowMs + 1, opening(id, shop, t, step, nowMs));
  const sp = slotAt(id, open ? nowMs : t).spot, def = PEOPLE[id];
  states.set(id, s = { from: nowMs, open, change: t, at: sp.work ? [sp.x, sp.y] : WALK_NODES[def.work] || [sp.x, sp.y] });
  return s;
}
// Is the bell calling: from 11:50 on a Sunday or a holiday, for BELL_S seconds. Seconds into it, or -1
export const BELL_S = 26;
export function bellAt(nowMs) {
  const day = Math.floor(nowMs / DAY);
  if (!ROUTINES || !hasBuilding('chapel') || !isBellDay(day)) return -1;
  const s = (nowMs - day * DAY - BELL_HOUR * HOUR) / 1000;
  return s >= 0 && s < BELL_S ? s : -1;
}
// «14:45»
export const hhmm = h => { const m = Math.round(((h % 24) + 24) % 24 * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
