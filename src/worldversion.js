// Which world a saved game, or a shared world, is of (world/planet.js WORLD). Every save says it (save.world), and so do the shared world
// (planet.world, live.js worldOf) and each player in the greeting (w, live.js hi). What says nothing is of the world there was before the
// Earth. When the world changes, the same numbers are other places: a game of an older one begins again on the new land with a clean
// world. First it is kept whole, as it was, in a copy nothing ever writes again (accounts.js keepBefore), and only then a new one is made
// from it: the character, all they carry and know, their money, their children, their pets and their horses go on; what was built, sown
// and stored in the old world does not (cleanSave). If anything of it fails, it throws and the old one stays where it is.
import { WORLD, PLANET } from './world/planet.js';
import { WORLD_SEED } from './world/gen.js';
import { SPAWN, DOOR } from './world/village.js';
import { needLand, fetchLand } from './world/city.js';
import { ANIMALS } from './art/farm.js';

export const BEFORE = 'miniverse-1';   // the world before the Earth
export const worldOfSave = save => save?.world || BEFORE;
export const worldOfShared = world => world?.planet?.world || world?.shared?.world || BEFORE;
export const oursSave = save => worldOfSave(save) === WORLD;
export const oursShared = world => worldOfShared(world) === WORLD;
// (one of the worlds there have been: any other is of a newer game than this)
const known = id => id === BEFORE || id.startsWith('earth-1/') || id.startsWith('earth-2/');
// A shared world with nothing in it yet is of no world: it can be begun
export const emptyShared = world => !world || (!world.planet && ![...(world.deltas || [])].length && !Object.keys(world.shared || {}).length);
// (what each text of the failure is: menus.js, server.js)
const failed = (step, e) => Object.assign(new Error(e?.message || String(e)), { toEarth: step, cause: e });

// The towns' ground has to be here before a game begins on it: round the player, and round home (world/city.js)
const ROUND = 700;
export async function landFor(...points) {
  for (const p of points) if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) { const need = needLand(p.x - ROUND, p.y - ROUND, p.x + ROUND, p.y + ROUND); if (need) await fetchLand(need); }
}

// The game as it has to be opened: { save, deltas }. keep(): keeps the copy of the old one, and throws if it could not
export async function openSave(save, deltas, { keep } = {}) {
  if (!oursSave(save)) {
    if (!known(worldOfSave(save))) throw failed('newer', new Error(worldOfSave(save)));
    try { await keep(); } catch (e) { throw failed('copy', e); }
    try { save = cleanSave(save); deltas = new Map(); } catch (e) { throw failed('convert', e); }
  }
  await landFor(SPAWN, save.player, save.livePos);
  return { save, deltas };
}
// The same with a shared world: { deltas, shared, planet, … }
export async function openShared(world, { keep } = {}) {
  if (!oursShared(world)) {
    if (!known(worldOfShared(world))) throw failed('newer', new Error(worldOfShared(world)));
    try { await keep(); } catch (e) { throw failed('copy', e); }
    try { world = { ...world, planet: PLANET, shared: cleanShared(world.shared || {}), deltas: [] }; } catch (e) { throw failed('convert', e); }
  }
  await landFor(SPAWN);
  return world;
}

// What is the character's own and goes on as it is: what they are, know and carry, and how they like to play
const MINE = ['eur', 'money', 'xp', 'skills', 'stats', 'achievements', 'collected', 'collectPaid', 'storyPages', 'groups', 'steps', 'guide', 'fishRecords', 'fishLog', 'seen', 'taught', 'forgot', 'planos', 'lessons',
  'housePlans', 'licences', 'firearms', 'pharm', 'cold', 'mind', 'hyg', 'nutri', 'wounds', 'med', 'hp', 'hunger', 'exhaust', 'thirst', 'dry', 'rest', 'restAt', 'napAt', 'rested', 'body', 'fair', 'tattoo', 'remarks', 'playMs', 'can',
  'friends', 'rep', 'nature', 'hunt', 'recap', 'pala', 'hammer', 'retouch', 'gamemode', 'admin', 'cam3d', 'ui', 'lang', 'volumes', 'v', 'fishShift', 'wearTip', 'savedAt'];
// What is of everybody in it, and of no place: the calendar and the rules
const WORLDS = ['clock', 'dayBase', 'timeShift', 'seenDay', 'frozenHour', 'rules', 'weatherLock', 'difficulty', 'defaultGamemode', 'family'];
const take = (from, keys) => { const out = {}; for (const k of keys) if (from[k] !== undefined && from[k] !== null) out[k] = structuredClone(from[k]); return out; };
const map = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), num = Number.isFinite;

// The house: whoever had one has it again, as it was sold; the others go on lodging at the inn
const houseOf = h => (map(h).built && !map(h).lodger ? { big: false, family: false, built: false, v: 4 } : { big: false, family: false, built: false, v: 4, lodger: true });
// The pets, and the horses with what is in their bags: by the house, side by side. The rest of the farm lived in what is no more
function petsOf(list) {
  const out = [];
  for (const a of Array.isArray(list) ? list : []) {
    const K = ANIMALS[a?.type];
    if (!K || !(K.ride || K.pet) || a.wild) continue;
    const n = out.length, x = DOOR.x - 3 + (n % 5) * 1.6, y = DOOR.y + 4 + Math.floor(n / 5) * 1.6;
    const { lead: _l, bagsBy: _b, callBy: _c, callAt: _t, halt: _h, drove: _d, home: _o, grazeHome: _g, tx: _x, ty: _y, ...own } = structuredClone(a);
    out.push({ ...own, x, y, at: [x, y] });
  }
  return out;
}
export function cleanSave(old) {
  const p = map(old.player), owned = map(old.house).built && !map(old.house).lodger;
  const inventory = structuredClone(map(old.inventory));
  // (a treasure map points at another place the next time it is held, and a drawn map is blank again)
  (function look(v) { if (!v || typeof v !== 'object') return; if (v.id === 'treasure_map') { delete v.at; delete v.from; } if (v.id === 'mapa') { v.id = 'mapa_vacio'; delete v.map; } for (const q of Object.values(v)) look(q); })(inventory);
  const refund = (Array.isArray(map(old.hamletHouses).list) ? old.hamletHouses.list : []).reduce((n, h) => n + (num(h?.pr) && h.pr > 0 ? Math.round(h.pr) : 0), 0);   // (the houses bought in hamlets)
  const save = { world: WORLD, seed: WORLD_SEED, ...take(old, MINE), ...take(old, WORLDS), inventory, house: houseOf(old.house), animals: petsOf(old.animals), innFix: 2, worldNews: { refund } };
  if (num(save.money) || refund) save.money = (num(save.money) ? save.money : 0) + refund;   // (of the kind of money it had: eurosave.js)
  save.player = { name: p.name, look: structuredClone(p.look), ...(owned ? { x: DOOR.x, y: DOOR.y + 2 } : { x: SPAWN.x, y: SPAWN.y }), view: 'front' };   // (at their door, or, wakeInn, waking up in their room upstairs at the inn: game.js start)
  if (!owned) save.wakeInn = true;
  save.fromBefore = { savedAt: old.savedAt || 0, at: Date.now(), world: worldOfSave(old) };
  return save;
}
export const cleanShared = old => ({ ...take(old, WORLDS), house: houseOf(old.house), animals: petsOf(old.animals), world: WORLD });

// What is told the first time a game of an older world is played here (ui/menus.js tellNews), and which copy it came from
// (accounts.js, slots.js). game.worldNews; reset(save), save(out)
export class WorldNews {
  constructor() { this.from = this.news = null; }
  reset(save) { this.from = save.fromBefore || null; this.news = save.worldNews || null; }
  save(out) { if (this.from) out.fromBefore = this.from; if (this.news) out.worldNews = this.news; }
}
