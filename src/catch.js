// The catch as a thing you carry (Plan R1-3, docs/planes/realismo/PLAN-R1-pesca.md §3.7): what a stack of fish says of itself,
// when two of them are one, how fresh it is, what it weighs, feeds and gives at the kitchen. Only data and pure functions:
// it imports items.js and i18n.js and nothing else (inventory.js and carry-items.js import it). Who makes it rot, and the
// kitchen's work: freshness.js. What it is worth: economy.js stackPrice.
//
// The fields of a stack ({ id, n, … }), besides the usual ones:
//   g     grams of EACH of them (the mean of the stack), so taking some out, dropping them one by one or an older game's
//         copy of the stack never makes weight out of nothing; putting two stacks together works the mean out (pour)
//   day   the real day it was caught (TimeSystem.realDay, the clock of the carcasses): raw fish and fillets only
//   tr, cm   a trophy (1) and its length: it never stacks and nothing takes it by itself (count and remove skip it)
//   val   coins for each, for what is made of a fish (fillets, grilled, salted): what the fish was worth goes along
// A stack without them (from an older game, the shop, /give, a present) is a typical fish of today: what it was always
// worth. An older game keeps them when it moves the stack, and loses them when it merges it (a typical fish again)
//
// Food that spoils (ROADMAP phase 3, switch estropear): the rest of what goes off (SPOIL) has its day too, and nothing else of
// the fish's: bread goes stale, milk sour, fruit and meat rot, each at its pace. Unlike the fish it never turns into another
// thing: past its days it is spoiled (stateOf 'rotten'), worth next to nothing, feeds little and can make you ill
// (nutrition.js), and nothing takes it by itself (plain): no recipe, order or errand. Stacks of close days join (the mean day).
//   ck    the minute (of the clock) its place was last looked at: where it is cool it goes off slower (spoilRate), and the
//         days it was not going off are given back on its day (cool). A cellar is a cave; snow and winter are the air
import { ITEMS, FISH } from './items.js';
import { defineNames, t } from './i18n.js';
import { apagada } from './opciones.js';

// What others know and this file must not import: the real day (game.js sets it) and an item's price (economy.js)
export const hooks = { today: () => 0, price: () => 0 };

export const FRESH_DAYS = 2, ROT_DAYS = 4;            // whole days it stays fresh; from which it is rotten
export const OLD_PRICE = 0.6, OLD_FOOD = 0.7;         // a few days old
const STALE_FOOD = 0.85, ROT_FOOD = 0.3;              // food that spoils: past its best; gone off
export const GRILL_G = 2000, CLEAN_G = 600;           // g up to which one is grilled whole; from which it is worth cleaning
export const FILLET_G = 600, SCRAP_G = 1500, FILLET_YIELD = 0.55;   // g of fish for each fillet and each piece of bait; what of it is flesh
export const SALT_KEEP = 0.45, SALT_PRICE = 1.3, SALT_FOOD = 1.3;   // what is left of its weight dried; its price and its food
export const GRILL_PRICE = 1.5, GRILL_MORE = 8;       // (as any dish: economy.js priceOf)

// ---------- the new things (names and descriptions from the language files) ----------
// (ice_block: cut from a frozen pond, needs.js chipIce; it keeps an icebox cold, freshness.js)
const NEW = { fillet: { food: 10 }, salted_fish: { food: 6 }, rotten_fish: {}, salt: {}, ice_block: { stack: 4 } };
for (const id of Object.keys(NEW)) ITEMS[id] = NEW[id] = { name: id, desc: '', stack: 99, ...NEW[id] };
defineNames(NEW, 'item');
// (the fish whose description was still in items.js: how it is sold and what the kitchen does with it)
for (const [id, f] of Object.entries(FISH)) if (!f.rare && Object.getOwnPropertyDescriptor(ITEMS[id], 'desc')?.writable) Object.defineProperty(ITEMS[id], 'desc', { configurable: true, enumerable: true, get: () => t('fish.desc') });

// ---------- which ones ----------
const fin = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
export const isFish = id => !!FISH[id];
// The rest of the food that goes off: [kind (its words: spoil.<kind>.old/rotten), whole days fresh, the day it is spoiled
// from, ids]. Days at a cool room's temperature (the clock goes on while nobody plays). Honey, jams, salt, grain and flour,
// salted fish, nuts, popcorn, cider, beer and mead keep for ever
export const SPOILS = !apagada('estropear');
const SPOIL = {};
if (SPOILS) for (const [kind, fresh, rot, ids] of [
  ['meat', 1, 3, ['carne_ave', 'carne_conejo', 'carne_vaca', 'carne_cordero', 'carne_cabra', 'carne_cerdo', 'carne_venado', 'carne_jabali', 'seal_meat']],
  ['meat', 1, 2, ['mussel']],
  ['dish', 2, 4, ['pollo_asado', 'conejo_asado', 'filete', 'cordero_asado', 'cabra_asada', 'chuleta', 'venado_asado', 'jabali_asado', 'seal_roast', 'pescado_asado', 'estofado', 'tortilla', 'sopa_verduras', 'baked_potato', 'potato_omelette', 'garlic_soup', 'bean_stew', 'manzana_asada']],
  ['bread', 2, 7, ['pan', 'pan_bellota', 'tostada_miel']],
  ['bread', 3, 6, ['tarta_calabaza', 'wedding_cake']],
  ['milk', 1, 2, ['leche', 'leche_cabra']],
  ['milk', 1, 3, ['nata']],
  ['milk', 2, 5, ['apple_juice']],
  ['fat', 10, 30, ['mantequilla']],
  ['fat', 4, 12, ['seal_blubber']],
  ['cheese', 30, 90, ['queso', 'queso_cabra']],
  ['egg', 14, 35, ['huevo', 'huevo_pato']],
  ['produce', 2, 5, ['fresa', 'bayas', 'seaweed']],
  ['produce', 3, 7, ['cherry', 'pulpa']],
  ['produce', 4, 10, ['maiz', 'broad_bean']],
  ['produce', 5, 12, ['tomate', 'trufa']],
  ['produce', 10, 25, ['pear']],
  ['produce', 14, 30, ['cabbage']],
  ['produce', 14, 35, ['nabo', 'zanahoria']],
  ['produce', 14, 40, ['manzana']],
  ['produce', 30, 60, ['coco']],
  ['produce', 40, 100, ['potato', 'calabaza']],
  ['produce', 60, 180, ['garlic']],
  ['ice', 1, 2, ['ice_block']],   // (it melts by the same clock: nothing is left of it, freshness.js)
]) for (const id of ids) if (!FISH[id] && id !== 'fillet') SPOIL[id] = { kind, fresh, rot, join: Math.floor(fresh / 4) };   // (join: days apart two stacks of it still join)
export const spoils = id => !!SPOIL[id];
export const perishes = id => !!FISH[id] || id === 'fillet' || !!SPOIL[id];  // (has its day)
const VALUED = new Set(['fillet', 'salted_fish', 'pescado_asado']);          // (carries its val)
const WEIGHED = new Set(['fillet', 'salted_fish', 'rotten_fish']);           // (and its g, with the fish)
export const tracked = id => !!FISH[id] || VALUED.has(id) || WEIGHED.has(id) || !!SPOIL[id];
// The days it stays fresh, and the day it is spoiled from
export const freshDays = id => SPOIL[id]?.fresh ?? FRESH_DAYS;
export const rotDays = id => SPOIL[id]?.rot ?? ROT_DAYS;
// (nothing that picks by itself takes a trophy, nor food gone off)
export const plain = s => !s.tr && !(SPOIL[s.id] && stateOf(s) === 'rotten');
// Food gone off (not the fish: that turns into rotten fish)
export const spoiled = s => !!s && !!SPOIL[s.id] && stateOf(s) === 'rotten';
// Grams of a typical one: the mean of those that bite (fishwater.js sizeOf: u²), so fishing pays the same per hour by the
// kilo as by the fish, and a fish of an older save is worth what it was
const typical = new Map();
export function typicalG(id) {
  let g = typical.get(id);
  if (g !== undefined) return g;
  const f = FISH[id];
  if (f) { const a = f.cm[0], s = f.cm[1] - a; g = Math.round((f.k || 12) * (a ** 3 + a * a * s + 3 * a * s * s / 5 + s ** 3 / 7) / 1000); }
  else g = id === 'salted_fish' ? 400 : id === 'rotten_fish' ? 500 : id === 'fillet' ? 300 : 0;
  typical.set(id, Math.max(1, g));
  return typical.get(id);
}
export const unitG = s => (fin(s?.g, 0.01, 1e6) ? s.g : typicalG(s?.id));

// ---------- its freshness ----------
export const dayOf = s => (fin(s?.day, 0, 1e7) ? Math.min(Math.floor(s.day), hooks.today()) : hooks.today());
export const ageOf = s => (perishes(s?.id) ? Math.max(0, hooks.today() - dayOf(s)) : 0);
// 'fresh', 'old' or 'rotten' ('' what does not go off). A trophy dries whole: never rotten
export function stateOf(s) {
  if (!s || !perishes(s.id)) return '';
  const age = ageOf(s);
  return age < freshDays(s.id) ? 'fresh' : age < rotDays(s.id) || s.tr ? 'old' : 'rotten';
}
export const freshK = s => (stateOf(s) === 'old' ? OLD_PRICE : 1);
// A stack settled on today, in place: what it lacks is given (a typical fish of today), a day to come is today, and what
// has gone off is rotten fish, as many and as heavy. Returns 0 (as it was), 1 (completed) or 2 (gone off)
export function settle(s, canRot = true) {
  if (!s || !perishes(s.id)) return 0;
  let out = 0;
  const today = hooks.today();
  if (!fin(s.day, 0, 1e7) || (SPOILS ? s.day >= today + 1 : s.day > today)) { s.day = today; out = 1; }   // (with estropear a day may be part of today: what a cool place gave back)
  if (isFish(s.id) && !fin(s.g, 0.01, 1e6)) { s.g = typicalG(s.id); out = 1; }
  if (!canRot || SPOIL[s.id] || stateOf(s) !== 'rotten') return out;
  s.g = unitG(s); s.id = 'rotten_fish';
  for (const k of ['day', 'val', 'tr', 'cm']) delete s[k];
  return 2;
}

// ---------- two stacks ----------
// The fields of something that comes in (extra: what it says of itself, or nothing), whole and in their limits
export function stamp(id, extra) {
  const e = {};
  if (isFish(id)) {
    e.g = fin(extra?.g, 0.01, 1e6) ? extra.g : typicalG(id);
    if (extra?.tr) { e.tr = 1; if (fin(extra.cm, 1, 1000)) e.cm = extra.cm; }
  } else if (WEIGHED.has(id) && fin(extra?.g, 0.01, 1e6)) e.g = extra.g;
  if (perishes(id)) e.day = SPOILS && fin(extra?.day, 0, 1e7) ? r4(topDay(extra.day)) : dayOf(extra);   // (food that spoils: what its place gave back, too)
  if (VALUED.has(id) && fin(extra?.val, 0.01, 1e6)) e.val = extra.val;
  return e;
}
// Does e (a stack, or its fields) go into s, of the same id?
export const joins = (s, e) => !s.color && !s.tr && !e.tr && (!perishes(s.id) || (SPOIL[s.id] ? Math.abs(dayOf(s) - dayOf(e)) <= SPOIL[s.id].join : dayOf(s) === dayOf(e)));
export const sameStack = (a, b) => a.id === b.id && (tracked(a.id) ? joins(a, b) : !a.color && !b.color);
// k of them, with e's fields, into s: each field the mean of all
const r2 = v => Math.round(v * 100) / 100, r4 = v => Math.round(v * 1e4) / 1e4;
// (a day as written, never past today's end: dayOf takes its whole part)
const topDay = v => Math.min(v, hooks.today() + 0.9999), dayRaw = s => (fin(s?.day, 0, 1e7) ? topDay(s.day) : hooks.today());
export function blend(s, e, k) {
  if (tracked(s.id)) {
    const was = k + s.n;
    if (SPOIL[s.id]) s.day = r4((dayRaw(s) * s.n + dayRaw(e) * k) / was);   // (close days: the mean)
    else if (perishes(s.id)) s.day = SPOILS ? dayRaw(s) : dayOf(s);   // (the same day: with estropear, what a cool place gave back stays)
    if (s.g !== undefined || e.g !== undefined) s.g = r2((unitG(s) * s.n + unitG({ id: s.id, g: e.g }) * k) / was);
    if (s.val !== undefined || e.val !== undefined) { const d = hooks.price(s.id); s.val = r2(((s.val ?? d) * s.n + (e.val ?? d) * k) / was); }
  }
  s.n += k;
}
// What a stack says of itself beyond its id and n, to go along with it (inventory.js extraOf)
export const FIELDS = ['g', 'day', 'tr', 'cm', 'val'];
// The slots of list that hold id and pass ok, in the order they are taken by themselves: of fish, the oldest first; the
// rest, from the end (the backpack before the hotbar)
export function takeOrder(list, id, ok = plain) {
  const out = [];
  for (let i = list.length - 1; i >= 0; i--) if (list[i]?.id === id && ok(list[i])) out.push(i);
  if (perishes(id) && out.length > 1) out.sort((a, b) => dayOf(list[a]) - dayOf(list[b]) || b - a);
  return out;
}

// ---------- what it feeds and what it gives ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// A raw fish by its weight (of each), less when it is a few days old; salted, what the fish it was would, and more
export function foodOf(s) {
  const def = ITEMS[s?.id];
  if (!def?.food) return 0;
  const raw = g => clamp(Math.round(g / 1000 * 8), 2, 20);
  if (isFish(s.id)) return raw(unitG(s)) * (stateOf(s) === 'old' ? OLD_FOOD : 1);
  if (SPOIL[s.id]) { const st = stateOf(s); return def.food * (st === 'rotten' ? ROT_FOOD : st === 'old' ? STALE_FOOD : 1); }
  if (s.id === 'salted_fish') return raw(unitG(s) / SALT_KEEP) * SALT_FOOD;
  return def.food * (stateOf(s) === 'old' ? OLD_FOOD : 1);
}
// Its definition with what this one feeds (the same object when there is nothing to say)
export function foodDef(s) {
  const def = ITEMS[s?.id];
  return def?.food && tracked(s.id) ? { ...def, food: foodOf(s) } : def;
}
export const small = s => plain(s) && unitG(s) <= GRILL_G && stateOf(s) !== 'rotten';   // (grilled whole)
// What cleaning or salting one gives: [[id, n, fields]…], and what salting takes. price: what one is worth (economy.js)
export const filletsOf = g => Math.ceil(g / FILLET_G), scrapsOf = g => Math.ceil(g / SCRAP_G), saltFor = g => Math.ceil(g / 1000);
export const canClean = s => !!s && isFish(s.id) && stateOf(s) !== 'rotten' && unitG(s) > CLEAN_G;
export const canSalt = s => !!s && isFish(s.id) && stateOf(s) !== 'rotten';
export function cleaned(s, price) {
  const g = unitG(s), n = filletsOf(g), k = freshK(s);   // (the price as fresh: the fillets carry its day, and lose theirs by it)
  return [['fillet', n, { g: r2(g * FILLET_YIELD / n), day: dayOf(s), val: r2(price / k / n) }], ['cut_bait', scrapsOf(g)]];
}
export const salted = (s, price) => [['salted_fish', 1, { g: r2(unitG(s) * SALT_KEEP), val: r2(price * SALT_PRICE) }]];
export const grilledVal = price => r2(price * GRILL_PRICE + GRILL_MORE);
// For the windows: 'a few days old', 'rotten' or nothing
export const stateText = s => {
  const st = stateOf(s), k = SPOIL[s?.id]?.kind;
  if (k && st) return st === 'fresh' ? '' : t(`spoil.${k}.${st}`);
  return st === 'old' ? t('fish.fresh.old') : st === 'rotten' ? t('fish.fresh.rotten') : '';
};

// ---------- where it is kept (the switch estropear) ----------
// How fast food goes off at c °C, as a share of its days: frozen, it stops; a cold larder or the snow, a quarter; a cellar
// or a cave, a half; a room, as it says; the summer's heat, faster
export const spoilRate = c => (c <= -1 ? 0 : c < 5 ? 0.25 : c < 12.5 ? 0.5 : c < 26 ? 1 : 1.25);
// The icebox (items.js ice_box): its thick walls keep it as a cellar; with ice in it, as a cold larder, while the ice lasts
export const ICE = 'ice_block', ICE_BOX = 'ice_box';
const BOX_RATE = 0.5, ICED_RATE = 0.25;
export const PLACE_GROUND = 0, PLACE_UP = 1, PLACE_TRUNK = 2;   // (where a thing is kept, freshness.js rateAt: under the ground's roofs or not, upstairs, a vehicle)
// The rate in one (c: its slots; s: a stack of it), where the air would give rate, over the minutes since s was last looked at:
// the part of them the ice was there (it melts at ICED_RATE) and the rest
export function boxRate(c, s, rate, now) {
  const dry = Math.min(rate, BOX_RATE), cold = Math.min(rate, ICED_RATE);
  let until = -1;   // (the minute the last of its ice is gone)
  for (const i of c) if (i?.id === ICE) { const at = fin(i.ck, 0, 1e9) ? Math.min(i.ck, now) : now; until = Math.max(until, cold > 0 ? at + Math.max(0, rotDays(ICE) - (at / 1440 - dayRaw(i))) / cold * 1440 : Infinity); }
  if (until < 0) return dry;
  const from = fin(s.ck, 0, 1e9) ? Math.min(s.ck, now) : now, gap = now - from;
  if (!gap || until >= now) return cold;
  const k = Math.max(0, until - from) / gap;
  return cold * k + dry * (1 - k);
}
// Is it time to look at its place again? now: minutes of the clock; least: minutes between two looks
export const due = (s, now, least) => !!s && perishes(s.id) && (!fin(s.ck, 0, 1e9) || now < s.ck || now - s.ck >= least);
// The minutes since it was last looked at, at the rate of the place it is in (counted up to most: the rest goes as in a
// room), given back on its day. Returns 0 (nothing), 1 (only noted) or 2 (its day moved)
export function cool(s, rate, now, most = Infinity) {
  if (!s || !perishes(s.id)) return 0;
  if (!fin(s.ck, 0, 1e9) || now < s.ck) { s.ck = now; return 1; }   // (the first look, or a clock put back)
  const gap = Math.min(now - s.ck, most);
  s.ck = now;
  if (!gap || rate === 1 || !fin(s.day, 0, 1e7)) return 1;
  const was = s.day;
  s.day = r4(topDay(s.day + gap / 1440 * (1 - rate)));
  return s.day !== was ? 2 : 1;
}
// The chance that eating one makes you ill, for food that spoils (0 for the rest: nutrition.js has its own for raw meat and
// fish). Stale bread or soft fruit do no harm; meat, milk, eggs and dishes gone a bit, some; anything gone off, much
export function spoilRisk(s) {
  const P = SPOIL[s?.id];
  if (!P) return 0;
  const st = stateOf(s), soft = P.kind === 'bread' || P.kind === 'produce';
  return st === 'rotten' ? (soft ? 0.5 : 0.9) : st === 'old' && !soft && P.kind !== 'cheese' && P.kind !== 'fat' ? 0.2 : 0;
}
