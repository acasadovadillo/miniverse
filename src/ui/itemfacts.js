// What one stack can tell the player, for the inventory window (ui/inventory.js): its card (name, where it is, meters,
// facts, the actions it allows and why one cannot be done now) and the little state on its tile (a pill and a thin bar).
// Only what the game's own data and systems already know (items.js, carry-items.js, catch.js, clothing.js, worntool.js,
// firearms.js, nutrition.js, wounds.js, medicine.js, handlamp.js…): nothing here invents a mechanic, and nothing here
// changes the game. The actions are ids; ui/inventory.js runs them through the game's own functions.
// Contract:
//   itemFacts(s, game, ctx) → { id, name, sub, desc, meters: [{ label, value, k (0..1), colour }], tags: [{ text, tone }],
//     facts: [[label, text]], actions: [{ id, label, key, enabled, why, primary }], kg, L, dye }
//     s: the stack ({ id, n, … }) or a worn piece; ctx: { where: 'hands'|'body'|'pockets'|'bag'|'worn'|'arms', slot (its
//     index, or -1), wear (its body slot, worn), key (the hotbar key's label, or ''), boil: { ok, why } (a canteen of still
//     water: whether a lit fire is near, from ui/inventory.js), weight (the weight inventory), bag (a backpack worn) }
//   tileState(s, game) → { pill: { text, tone } | null, bar: { k, colour } | null, warn, dot }
//   tabOf(id) → 'tools' | 'food' | 'clothes' | 'materials' | 'other' (the backpack's tabs, by catOf alone)
import { ITEMS, TOOL_COST, FIRE_MS, pctOf, hungerOf, thirstOf } from '../items.js';
import { stackKg, stackL, catOf, bagOK, onBody, BAGS, POCKETS_L, POUCH, POUCH_L, QUIVER, QUIVER_N, BULKY, BASE_CAP, SIP_KG } from '../carry-items.js';
import { GARMENTS, tearMul, TEAR, canTear } from '../clothing.js';
import { wearStage, SLIP_P } from '../worntool.js';
import { GUNS, ARMS_ON } from '../firearms.js';
import { foodDef, stateOf, perishes, freshDays, rotDays, ageOf, isFish, unitG, canClean, canSalt, spoilRisk, tracked } from '../catch.js';
import { rawRisk, herbalOf } from '../nutrition.js';
import { KINDS, TREAT_ITEM } from '../wounds.js';
import { mendMat, repairMat } from '../crafting.js';
import { HAND_LIGHT, handLit, oilText, REFILL_BELOW, LAMPS, phone } from '../handlamp.js';
import { LAUNDRY_ON } from '../laundry.js';
import { apagada } from '../opciones.js';
import { t, fmt, has } from '../i18n.js';
import { keyLabel } from '../keymap.js';

// The colours of the meters and pills (index.html's tokens)
export const COL = { water: 'var(--inv-water)', dirt: 'var(--inv-dirt)', warn: 'var(--accent-2)', good: 'var(--good)', bad: 'var(--bad)', torn: 'var(--inv-torn)', white: '#fff' };
const SICK_OFF = apagada('enfermar');
const LAMP_TANK = FIRE_MS.oil_lamp, OIL = 'lamp_oil';
const num = (v, d = 1) => fmt.num(Math.round(v * 10 ** d) / 10 ** d, { maximumFractionDigits: d });
const pct = k => `${Math.round(k * 100)} %`;
const wearK = k => (k >= 0.5 ? COL.good : k >= 0.2 ? COL.warn : COL.bad);
const hours = ms => (ms >= 36e5 ? t('inv.h', { n: num(ms / 36e5, ms < 36e5 * 10 ? 1 : 0) }) : t('inv.min', { n: Math.max(1, Math.round(ms / 6e4)) }));

// The backpack's tabs, from the one category of carry-items.js (catOf): the tile, the card and the tab always agree
const TAB = { tool: 'tools', weapon: 'tools', ammo: 'tools', tackle: 'tools', light: 'tools', food: 'food', drink: 'food', fish: 'food', clothing: 'clothes', armor: 'clothes', bag: 'clothes', material: 'materials', plant: 'materials', seed: 'materials' };
export const tabOf = id => TAB[catOf(id)] || 'other';

// The rounds in the gun of that kind (they are kept per kind of gun, not on the item: firearms.js)
const loadedOf = (game, def) => (def?.gun && GUNS[def.gun] ? Math.max(0, game.firearms?.loaded?.[def.gun] || 0) : 0);
// Freshness of what goes off: 'fresh' | 'old' | 'rotten' | ''
const freshOf = s => (s && perishes(s.id) ? stateOf(s) : '');

// ---------- the tile ----------
export function tileState(s, game) {
  const def = s && ITEMS[s.id], out = { pill: null, bar: null, warn: false, dot: null };
  if (!def) return out;
  if (def.canteen) {
    const k = Math.min(1, (s.sips || 0) / def.canteen), foul = !SICK_OFF && s.sips > 0 && s.foul > 0;
    out.bar = { k, colour: foul ? COL.dirt : COL.water };
    if (foul) out.pill = { text: t('inv.pill.dirty'), tone: 'dirt' };
    return out;
  }
  if (LAMPS.has(s.id)) {
    const ms = Math.max(0, s.oil || 0);
    out.bar = { k: Math.min(1, ms / LAMP_TANK), colour: COL.warn };
    out.pill = { text: ms > 0 ? oilText(ms) : t('inv.pill.no_oil'), tone: ms > 0 ? 'oil' : 'bad' };   // (the same words as the hint: handlamp.js)
    return out;
  }
  if (def.gun && GUNS[def.gun]) {
    out.pill = { text: `${loadedOf(game, def)}/${GUNS[def.gun].mag}`, tone: 'white' };
    if (def.dur) { const k = (s.dur ?? def.dur) / def.dur; out.bar = { k, colour: wearK(k) }; }
    return out;
  }
  if (s.id === 'phone') {
    const b = Math.max(0, Math.min(100, s.bat ?? 100));
    out.pill = { text: `${Math.round(b)} %`, tone: b < 20 ? 'bad' : 'white' };
    out.bar = { k: b / 100, colour: b < 20 ? COL.bad : COL.good };
    return out;
  }
  if (def.dur) {
    const k = (s.dur ?? def.dur) / def.dur;
    if (k < 1) out.bar = { k, colour: wearK(k) };
    if (wearStage(s) === 3) { out.pill = { text: '!', tone: 'bad' }; out.warn = true; }
    return out;
  }
  if (def.wear && GARMENTS[s.id]) {
    const tear = s.tear || 0;
    if (tear >= 0.5) out.bar = { k: Math.max(0.04, 1 - tear / 100), colour: tear >= TEAR.torn ? COL.torn : COL.good };
    if (tear >= TEAR.torn) out.pill = { text: t('inv.pill.torn'), tone: 'torn' };
    if (LAUNDRY_ON && (s.soil || 0) >= 30) out.dot = COL.dirt;
    return out;
  }
  const st = freshOf(s);
  if (st) out.pill = { text: t('inv.pill.' + st), tone: st === 'fresh' ? 'good' : st === 'old' ? 'oil' : 'bad' };
  return out;
}

// ---------- the card ----------
export function itemFacts(s, game, ctx = {}) {
  const inv = game.inv, id = s.id, def = ITEMS[id];
  const out = { id, name: def?.name ?? id, sub: '', desc: '', meters: [], tags: [], facts: [], actions: [], kg: 0, L: 0, dye: false };
  if (!def) return out;
  const where = ctx.where || 'bag', worn = where === 'worn', arms = where === 'arms', n = s.n || 1, slot = ctx.slot ?? -1;
  const fact = (k, text, p) => { if (text) out.facts.push([t('inv.f.' + k, p), text]); };
  const meter = (k, value, v, colour) => out.meters.push({ label: t('inv.m.' + k), value, k: Math.max(0, Math.min(1, v)), colour });
  const act = (aid, enabled = true, why = '', key = '', p) => out.actions.push({ id: aid, label: t('inv.a.' + aid, p), key, enabled, why, primary: false });
  const cat = t('item.cat.' + catOf(id));
  out.sub = [cat, t('inv.where.' + where), ctx.key && t('inv.key', { key: ctx.key })].filter(Boolean).join(' · ');
  out.desc = def.desc || '';
  if (ctx.weight !== false && !arms) { out.kg = worn && !def.armor ? 0 : stackKg(s); out.L = worn ? 0 : stackL(s); }

  // ---- the big thing in the arms ----
  if (arms) {
    const B = BULKY[id];
    out.kg = B?.kg || 0;
    fact('carry', t('inv.t.arms', { key: keyLabel('KeyQ') }));
    if (B?.slow) fact('speed', t('inv.t.speed', { n: Math.round(B.slow * 100) }));
    act('put_down', true, '', 'KeyQ');
    return finish(out);
  }

  // ---- what it is ----
  if (def.canteen) {
    const sips = Math.max(0, s.sips || 0), foul = !SICK_OFF && sips > 0 && s.foul > 0;
    meter('water', t('inv.v.sips', { n: sips, max: def.canteen }), sips / def.canteen, foul ? COL.dirt : COL.water);
    if (foul) out.tags.push({ text: t('inv.tag.dirty'), tone: 'dirt' });
    else if (sips > 0) out.tags.push({ text: t('inv.tag.clean'), tone: 'water' });
    if (foul) {
      const r = s.foul;
      fact('risk', t('inv.t.risk', { level: t(r >= 0.3 ? 'inv.level.high' : r >= 0.15 ? 'inv.level.medium' : 'inv.level.low'), n: Math.round(r * 100) }));
      fact('clean', t('inv.t.boil'));
    }
    if (!sips) fact('fill', t('inv.t.fill'));
    fact('weight', t('inv.t.sip_kg', { kg: num(stackKg({ id, n: 1 }), 2), sip: num(SIP_KG, 2) }));
    act('drink', sips > 0, sips > 0 ? '' : t('inv.why.empty'), 'KeyE');
    if (foul) act('boil', !!ctx.boil?.ok, ctx.boil?.why || '');
  } else if (LAMPS.has(id) || id === 'antorcha') {
    // (the owner's play test, 2026-12-24: the oil was a mechanic nobody saw. What is left, the spare bottles, how it is lit
    // and filled, as handlamp.js does it: nothing by itself)
    if (LAMPS.has(id)) {
      const ms = Math.max(0, s.oil || 0), spare = inv.count(OIL);
      meter('oil', ms > 0 ? oilText(ms) : t('inv.v.empty'), ms / LAMP_TANK, COL.warn);
      fact('spare', spare ? t('inv.t.spare', { n: spare, h: num(spare * LAMP_TANK / 36e5, 0) }) : t('inv.t.no_spare'));
      fact('dry', t(phone() ? 'inv.t.lamp_fill_tap' : 'inv.t.lamp_fill'));
      if (ms > 0 && ms < LAMP_TANK * 0.25) out.tags.push({ text: t('inv.tag.low_oil'), tone: 'bad' });
      act('fill_lamp', spare > 0 && ms < REFILL_BELOW, !(spare > 0) ? t('inv.why.no_oil') : ms >= REFILL_BELOW ? t('inv.why.lamp_full') : '');
    } else fact('fuel', t('inv.t.torch'));
    fact('lit', phone() ? t('inv.t.light_how_tap') : t('inv.t.light_how', { key: keyLabel('KeyL') }));   // (on the phone: the use button, no click nor L)
    if (HAND_LIGHT[id]) fact('light', t('inv.t.hand_light', { m: HAND_LIGHT[id].range }));
    if (handLit() && inv.held === s) out.tags.push({ text: t('inv.tag.lit'), tone: 'oil' });
  } else if (id === OIL) {
    fact('use', t('inv.t.lamp_oil', { h: num(LAMP_TANK / 36e5, 0) }));
  } else if (def.gun && GUNS[def.gun]) {
    const G = GUNS[def.gun], loaded = loadedOf(game, def), ammo = inv.infinite ? Infinity : inv.count(G.ammo);
    meter('loaded', `${loaded} / ${G.mag}`, loaded / G.mag, COL.white);
    if (def.dur) { const k = (s.dur ?? def.dur) / def.dur; meter('state', t('inv.v.uses', { n: s.dur ?? def.dur, max: def.dur }), k, wearK(k)); }
    if (!ARMS_ON) fact('off', t('guns.off'));
    fact('range', t('inv.t.range', { m: G.range }));
    fact('ammo', t('inv.t.ammo', { item: ITEMS[G.ammo].name, n: ammo === Infinity ? '∞' : ammo }));
    const L = game.licences;
    if (L?.counts) fact('licence', L.has('weapons') ? t('inv.t.licence_yes') : t('inv.t.licence_no'));
    fact('kept', t('inv.t.loaded_kind'));
    if (ARMS_ON) act('reload', where !== 'bag' && loaded < G.mag && ammo > 0, where === 'bag' ? t('inv.why.to_hand') : loaded >= G.mag ? t('inv.why.full') : !ammo ? t('guns.no_ammo') : '', 'KeyR');
    const mat = repairMat(id);
    if (def.dur && mat && ITEMS[mat]) fact('mend', t('inv.t.anvil', { item: ITEMS[mat].name }));
  } else if (def.ammo) {
    const G = Object.values(GUNS).find(g => g.ammo === id);
    if (G) { fact('for', ITEMS[G.item].name); fact('loaded', `${Math.max(0, game.firearms?.loaded?.[G.k] || 0)} / ${G.mag}`); }
  } else if (def.dur && !def.wear) {
    const left = s.dur ?? def.dur, k = left / def.dur, st = wearStage(s);
    meter('uses', t('inv.v.uses', { n: left, max: def.dur }), k, wearK(k));
    if (st >= 0) out.tags.push({ text: t('toolworn.' + ['new', 'used', 'worn', 'breaking'][st]), tone: st === 3 ? 'bad' : st === 2 ? 'oil' : 'white' });
    if (st === 2) fact('effect', t('inv.t.worn_effect'));
    if (st === 3) fact('effect', t('inv.t.breaking_effect', { n: Math.round(SLIP_P * 100) }));
    if (typeof def.weapon === 'number') fact('damage', num(def.weapon));
    const cost = def.tool && TOOL_COST[def.tool];
    if (cost) fact('stamina', t('inv.t.effort.' + (cost >= 1.2 ? 'hard' : cost >= 1 ? 'normal' : cost >= 0.5 ? 'light' : 'easy')));
    const mat = repairMat(id);
    if (mat && ITEMS[mat]) fact('mend', t('inv.t.anvil', { item: ITEMS[mat].name }));
  }

  // food and drink (fish too), medicines
  const food = foodDef(s);
  if (def.med) {
    fact('treats', t('inv.t.med.' + def.med));
    act('take', true, '', 'KeyE');
  } else if (food?.food || food?.heal || food?.buff || def.drink) {
    const r = [];
    if (food.food) r.push(t('item.restores.hunger', { n: pctOf(hungerOf(food)) }));
    if (thirstOf(food) > 0) r.push(t('item.restores.thirst', { n: pctOf(thirstOf(food)) }));
    if (food.heal) r.push(t('item.restores.health', { n: pctOf(food.heal) }));
    if (r.length) fact('restores', fmt.list(r));
    if (def.buff && has('buff.name.' + def.buff[0])) fact('effect', t('inv.t.buff', { name: t('buff.name.' + def.buff[0]), n: Math.max(1, Math.round(def.buff[1] / 60)) }));
    const herb = herbalOf(id);
    if (herb) fact('effect', t('inv.t.herbal.' + herb[0], { n: Math.round(herb[1] / 60) }));
    const raw = rawRisk(id);
    if (raw > 0 && !SICK_OFF) fact('raw', t('inv.t.raw', { n: Math.round(raw * 100) }));
    act(def.drink ? 'drink_it' : 'eat', true, '', 'KeyE');
  }
  const st = freshOf(s);
  if (st) {
    out.tags.push({ text: t('inv.tag.' + st), tone: st === 'fresh' ? 'good' : st === 'old' ? 'oil' : 'bad' });
    const age = ageOf(s), toOld = freshDays(id) - age, toOff = rotDays(id) - age;
    fact('age', age <= 0 ? t('inv.t.today') : t('inv.t.days_ago', { n: age }));
    if (st === 'fresh' && !s.tr) fact('keeps', t('inv.t.keeps', { n: Math.max(1, toOld) }));
    else if (st === 'old' && !s.tr) fact('keeps', t('inv.t.goes_off', { n: Math.max(1, toOff) }));
    const risk = spoilRisk(s);
    if (risk > 0 && !SICK_OFF) fact('risk', t('inv.t.spoil_risk', { n: Math.round(risk * 100) }));
  }
  if (isFish(id) || (tracked(id) && s.g > 0)) {
    fact('each', t('inv.t.grams', { g: fmt.num(Math.round(unitG(s))) }));
    if (s.tr) fact('trophy', s.cm > 0 ? t('fish.cm', { cm: fmt.num(Math.round(s.cm)) }) : t('fish.trophy'));
    if (canClean(s)) fact('clean_fish', t('inv.t.clean_fish'));
    if (canSalt(s)) fact('salt', t('inv.t.salt'));
  }

  // garments (not the armour: its points)
  if (def.armor) {
    if (def.dur) { const k = (s.dur ?? def.dur) / def.dur; meter('uses', t('inv.v.uses', { n: s.dur ?? def.dur, max: def.dur }), k, wearK(k)); }
    fact('armor', t('inv.t.armor', { n: def.armor, p: def.armor * 4 }));
    const mat = repairMat(id);
    if (mat && ITEMS[mat]) fact('mend', t('inv.t.anvil', { item: ITEMS[mat].name }));
  }
  const G = def.wear && GARMENTS[id];
  if (G) {
    const tear = s.tear || 0, soil = s.soil || 0;
    if (canTear(ctx.wear || def.wear, s)) meter('condition', t(tear >= TEAR.rags ? 'item.cond.rags' : tear >= TEAR.torn ? 'item.cond.torn' : tear >= TEAR.worn ? 'item.cond.worn' : 'inv.v.good'), 1 - tear / 100, tear >= TEAR.torn ? COL.torn : tear >= TEAR.worn ? COL.warn : COL.good);
    if (LAUNDRY_ON && def.wear !== 'pelo' && def.wear !== 'espalda') meter('dirt', pct(soil / 100), soil / 100, COL.dirt);
    if (G.warm > 0) fact('warmth', tear >= TEAR.torn ? t('inv.t.warm_now', { now: num(G.warm * tearMul(tear)), n: num(G.warm) }) : num(G.warm));
    if (G.rain > 0) fact('rain', pct(G.rain));
    if (G.shade > 0) fact('shade', t('item.shade'));
    if (G.work > 0) fact('work', t('inv.t.work', { n: Math.round(G.work * 100) }));
    if (s.fit === 'close' || s.fit === 'loose') fact('fit', t('clothes.fit.' + s.fit));
    if (canTear(ctx.wear || def.wear, s)) { const m = mendMat(id); if (tear >= 1) fact('mend', t('inv.t.loom', { item: ITEMS[m]?.name ?? m })); }
    else fact('tear', t('inv.t.no_tear'));
    if (LAUNDRY_ON && soil >= 1) fact('wash', t('inv.t.wash'));
  }
  // bags
  const B = BAGS[id];
  if (B) {
    fact('holds', t('inv.t.bag', { L: B.L, kg: B.kg }));
    fact('comfort', t('inv.t.comfort', { n: B.comfort, all: BASE_CAP + B.comfort }));
    if (worn && ctx.weight !== false && inv.use) { const U = inv.use(); fact('inside', t('inv.t.inside', { L: num(U.bagL), cap: B.L, kg: num(U.bagKg), capKg: B.kg })); }
  }
  if (id === QUIVER) fact('holds', t('inv.t.quiver', { n: QUIVER_N }));
  if (id === POUCH) fact('holds', t('inv.t.pouch', { n: POUCH_L, all: POCKETS_L + POUCH_L }));
  // health kit (what each kind of wound it is used on: wounds.js KINDS)
  const treat = Object.keys(TREAT_ITEM).find(k => TREAT_ITEM[k] === id);
  if (treat) {
    if (treat === 'poultice') fact('treats', t('inv.t.poultice'));
    else { const kinds = Object.keys(KINDS).filter(k => KINDS[k].treat.includes(treat)).map(k => t('wound.' + k)); if (kinds.length) fact('treats', fmt.list(kinds)); }
    fact('use', t('inv.t.health_panel', { key: keyLabel('KeyO') }));
  }
  // maps, the compass, the phone
  if (id === 'phone') {
    const b = Math.max(0, Math.min(100, s.bat ?? 100));
    meter('battery', `${Math.round(b)} %`, b / 100, b < 20 ? COL.bad : COL.good);
    if (b <= 0) fact('battery', t('phone.dead'));
    if (game.phone) act('open_phone', true, '', 'KeyE');
  }
  if (id === 'mapa') fact('use', t('inv.t.map'));
  if (id === 'paper_map') { fact('use', t('inv.t.paper_map')); if (game.papermap) act('unfold', where !== 'bag', where === 'bag' ? t('inv.why.to_hand') : '', 'KeyE'); }
  if (id === 'mapa_vacio' && game.maps) act('draw_map', true, '', 'KeyE');
  if (id === 'treasure_map') fact('use', t('inv.t.treasure_map'));
  if (id === 'compass_north') { fact('use', t('inv.t.compass')); if (!apagada('mapapapel')) act('bearing', true, '', 'KeyE'); }
  if (id === 'flecha' && inv.quiverCap?.()) fact('quiver', t('inv.t.in_quiver', { n: inv.use().quiver, max: inv.quiverCap() }));

  // ---- where it goes, and the common actions ----
  if (ctx.weight !== false && !worn) fact('carried', t(s.inHands ? 'inv.t.folded_hands' : !bagOK(id) ? 'inv.t.goes_hands' : onBody(id) ? 'inv.t.goes_body' : 'inv.t.goes_bag'));   // (inHands: a garment bought with no room, carry.js toHands)
  if (worn) {
    act('unwear', true, '', 'KeyE');
    act('drop_worn', true, '', 'KeyQ');
  } else {
    if (def.wear) act('wear', true, '', 'KeyE');
    if (where === 'body' || where === 'pockets') act('hold', true, '', out.actions.some(a => a.key === 'KeyE') ? '' : 'KeyE');
    if (where === 'bag') act('to_hand', true, '', 'KeyX');
    else if (ctx.bag && bagOK(id)) act('to_bag', true, '', 'KeyX');
    if (n > 1) act('split');
    if (n > 1) act('drop1', true, '', 'KeyQ');
    act(n > 1 ? 'drop_all' : 'drop', true, '', 'KeyQ', { n });
  }
  out.dye = !!def.wear && !def.noDye;   // (backpacks too: their colour is part of the look)
  return finish(out);
}
// What the main key never does on its own: dropping or splitting is always asked for by its own key or button
export const NOT_MAIN = new Set(['drop', 'drop1', 'drop_all', 'drop_worn', 'split']);
// The first action that can be done with the main key is the main one (E, Enter, a double click, A); with none, the first
// harmless one (a move between the hands and the bag); with none of those, nothing: E does nothing rather than drop it
function finish(out) {
  const main = out.actions.find(a => a.key === 'KeyE' && a.enabled) || out.actions.find(a => a.enabled && !NOT_MAIN.has(a.id));
  if (main) main.primary = true;
  return out;
}
