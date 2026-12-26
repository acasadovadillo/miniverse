// Crafting: which recipes the player knows, which stations they have nearby and making things.
import { ITEMS, itemNoun } from './items.js';
import { t } from './i18n.js';
import { RECIPES, STATIONS, unlocked } from './recipes.js';
import { Audio } from './audio.js';
import { parsePlaced } from './pieces.js';
import { BUILDABLE, PLANS_V, PLAN_BORN } from './buildables.js';
import { GARMENTS } from './clothing.js';
import { stackPrice } from './economy.js';
import { plain, grilledVal } from './catch.js';
import { bakedIn } from './bakery.js';

export const STATION_REACH = 2.4;   // how many tiles away a station may be to use it
const worn = it => !!it && !!ITEMS[it.id]?.dur && it.dur !== undefined && it.dur < ITEMS[it.id].dur;
// What each thing is repaired with: the tools, with iron; the armour and the swords, with their ingot
export function repairMat(id) {
  const def = ITEMS[id];
  if (def.metal) return `lingote_${def.metal}`;
  if (id === 'espada') return 'lingote_hierro';
  if (id === 'espada_oro') return 'lingote_oro';
  if (def.knife) return 'lingote_hierro';   // (the knives: knives.js)
  if (def.tool === 'cana' || def.tool === 'red') return 'cuerda';
  return def.tool ? 'lingote_hierro' : null;
}

// Mending clothes (Plan E §3.2): what each garment is mended with at the loom (one unit sets its tear back to 0, no xp):
// wool with wool, leather with leather, the straw hat with fiber, the rest with cloth. MEND_MIN: less tear than this is
// not worth a mend (it is not listed)
const MEND_MAT = { wolf_lined_coat: 'lana', wool_coat: 'lana', wool_socks: 'lana', gorro: 'lana', sheepskin_jacket: 'cuero', lined_boots: 'cuero', gloves: 'cuero', botas: 'cuero', leather_apron: 'cuero', sombrero: 'fibra', wool_jumper: 'lana', scarf: 'lana', long_coat: 'lana', leather_jacket: 'cuero' };
export const MEND_MIN = 1;
export const mendMat = id => MEND_MAT[id] || 'tela';
const torn = it => !!it && !!GARMENTS[it.id] && !GARMENTS[it.id].noTear && (it.tear || 0) >= MEND_MIN;

export class Crafting {
  constructor(game) {
    this.game = game;
    this.seen = new Set();      // items that one has had at some point
    this.taught = new Set();    // recipes someone has taught you
    this.forgot = new Set();    // recipes removed with /recipe take
    this.known = new Set();     // recetas desbloqueadas
    this.fresh = new Set();     // unlocked and not looked at yet
    this.onNotice = null;       // the crafting screen, if it is open, shows the notices itself
  }
  say(text, color) {
    if (this.game.windows?.isOpen('s-craft') && this.onNotice) this.onNotice(text);
    else this.game.gather.float(text, color);
  }

  reset(save) {
    // (the games saved while the clock kept its day under the same name lost this list: it is rebuilt
    // with what one has)
    this.seen = new Set(Array.isArray(save.seen) ? save.seen : this.owned());
    this.taught = new Set(save.taught || []);
    this.forgot = new Set(save.forgot || []);
    this.lessons = { ...(save.lessons || {}) };   // (the day of the last lesson with each neighbour: lessons.js)
    this.known = new Set();
    this.fresh = new Set();
    // (the plans came later: whoever could already build those things, from having had their materials, keeps them)
    if ((save.planos | 0) < PLANS_V && Array.isArray(save.seen)) {
      for (const s of this.game.inv.slots) if (s) this.seen.add(s.id);
      for (const r of RECIPES) if (r.plan && !PLAN_BORN.has(r.out) && r.ins.every(([id]) => this.seen.has(id))) this.taught.add(r.id);
    }
    this.check(true);
  }
  toSave() { return { seen: [...this.seen], taught: [...this.taught], forgot: [...this.forgot], planos: PLANS_V, lessons: this.lessons || {} }; }
  // The shops' plans: is it already known how to build that?, and learning it (all its recipes) on buying its plan
  hasPlan(id) { return this.known.has(BUILDABLE[id]?.recipe); }
  learnPlan(id) {
    for (const r of RECIPES) if (r.out === id) { this.forgot.delete(r.id); this.taught.add(r.id); }
    this.check(true);
    this.game.build?.onChange?.();
  }
  // /recipe give|take: one recipe (by what is crafted) or all (*). The removed ones do not come back by themselves on
  // having their ingredients; they do on being given again. They return how many
  grant(id) {
    let n = 0;
    for (const r of RECIPES) if (id === '*' || r.out === id) { this.forgot.delete(r.id); if (!this.known.has(r.id)) { this.taught.add(r.id); n += r.variant ? 0 : 1; } }
    this.check(true);
    return n;
  }
  revoke(id) {
    let n = 0;
    for (const r of RECIPES) if (id === '*' || r.out === id) { if (this.known.delete(r.id) && !r.variant) n++; this.taught.delete(r.id); this.forgot.add(r.id); this.fresh.delete(r.id); }
    return n;
  }
  // What one has now: in the backpack, worn, placed in the world and in the chests
  owned() {
    const g = this.game, out = new Set(), add = id => { if (ITEMS[id]) out.add(id); };
    for (const s of g.inv?.slots || []) if (s) add(s.id);
    for (const w of Object.values(g.inv?.equip || {})) if (w) add(w.id);
    for (const d of g.world?.deltas.values() || []) {
      for (const layer of ['placed', 'hang', 'rug']) for (const raw of Object.values(d[layer] || {})) add(parsePlaced(raw)[0]);
      for (const chest of Object.values(d.chest || {})) for (const s of chest || []) if (s) add(s.id);
    }
    return out;
  }

  // Checks the backpack for new items and announces the recipes that are unlocked
  check(silent = false) {
    for (const s of this.game.inv.slots) if (s) this.seen.add(s.id);
    const news = RECIPES.filter(r => !this.known.has(r.id) && !this.forgot.has(r.id) && unlocked(r, this.seen, this.taught));
    for (const r of news) {
      this.known.add(r.id);
      if (!silent && !r.variant && !r.build) this.fresh.add(r.id);   // (the other sizes of a rug do not count separately; what is built shows on the build bar)
    }
    const shown = news.filter((r, i) => !r.variant && !(r.group && RECIPES.some(q => q.group === r.group && (news.indexOf(q) >= 0 ? news.indexOf(q) < i : this.known.has(q.id)))));   // (of a group, the first one only)
    if (!silent && shown.length) {
      Audio.unlock();
      const item = itemNoun(shown[0].out), n = shown.length;
      const built = shown.filter(r => r.build).length;
      this.say(n === 1 ? t(built ? 'craft.new.build_one' : 'craft.new.recipe_one', { item }) : built === n ? t('craft.new.build_many', { n }) : t(built ? 'craft.new.recipes_build' : 'craft.new.recipes', { n }), '#ffe08a');
      this.game.build?.onChange?.();
    }
  }
  teach(id) {
    this.taught.add(id);
    this.check();
  }

  // Stations placed within the player's reach ({ banco: object, ... }); "mano" (by hand) is always there
  stationsNear() {
    const g = this.game, p = g.player, out = { mano: true };
    if (!p || p.inside) return out;
    for (const o of g.world.placedNear(p.x, p.y, STATION_REACH)) if (STATIONS[o.placed] && !out[o.placed]) out[o.placed] = o;
    return out;
  }

  // Can it be crafted now? Returns the reason if not.
  problem(r) {
    const inv = this.game.inv;
    if (!this.known.has(r.id)) return t('craft.unknown');
    if (!this.stationsNear()[r.station]) return t('craft.be_near', { station: STATIONS[r.station].name.toLowerCase() });
    const no = r.licence ? this.game.firearms?.craftWhy() : '';   // (guns and ammunition: the weapons licence, firearms.js)
    if (no) return no;
    const missing = !inv.infinite && r.ins.find(([id, n]) => this.have(id, r) < n);
    if (missing) return t('craft.missing', { item: itemNoun(missing[0]) });
    if (inv.room(r.out) < r.n && !r.ins.some(([id, n]) => inv.count(id, r.ok || plain) === n)) return t('craft.no_room');
    return null;
  }
  // How many times in a row it could be crafted with what there is
  times(r) {
    const inv = this.game.inv;
    if (inv.infinite) return 99;
    return Math.min(...r.ins.map(([id, n]) => Math.floor(this.have(id, r) / n)));
  }
  // How many there are to craft with: the backpack and, with the weight inventory, the chests nearby (carry.js)
  // (r: for that recipe, which may not want any of them: r.ok)
  have(id, r = null) { const g = this.game, ok = r?.ok || null; return g.carry ? g.carry.have(id, !!ok, ok) : g.inv.count(id, ok || plain); }

  // ---------- Repairing at the anvil ----------
  // What is worn that one carries (in the slots or worn) and what it is mended with: each unit of the material gives it
  // back a quarter of what it withstands and costs one experience level, as at Minecraft's anvil.
  // [{ where: slot or body slot, it, mat }]
  repairable() {
    const inv = this.game.inv, out = [];
    inv.slots.forEach((it, i) => { if (worn(it)) out.push({ where: i, it, mat: repairMat(it.id) }); });
    for (const [slot, it] of Object.entries(inv.equip)) if (worn(it)) out.push({ where: slot, it, mat: repairMat(it.id) });
    return out.filter(r => r.mat);
  }
  repair(r) {
    const g = this.game, inv = g.inv, it = typeof r.where === 'number' ? inv.slots[r.where] : inv.equip[r.where], max = it && ITEMS[it.id].dur;
    if (!worn(it) || !this.stationsNear().yunque) return t('craft.anvil');
    if (!inv.infinite && inv.count(r.mat) < 1) return t('craft.missing', { item: itemNoun(r.mat) });
    if (!g.xp.spend(1)) return t('craft.need_level');
    inv.remove(r.mat, 1);
    it.dur = Math.min(max, (it.dur ?? max) + Math.ceil(max / 4));
    inv.changed();
    Audio.craft();
    this.say(t('craft.uses', { item: ITEMS[it.id].name, n: String(it.dur), max: String(max) }), '#fff3c0');
    return null;
  }

  // ---------- Mending clothes at the loom (Plan E §3.2), or paying Marta ----------
  // The torn clothes carried (in the slots or worn) and what mends each: [{ where: slot index or body slot, it, mat }],
  // the worn ones first
  mendable() {
    const inv = this.game.inv, out = [];
    for (const [slot, it] of Object.entries(inv.equip)) if (torn(it)) out.push({ where: slot, it, mat: mendMat(it.id) });
    inv.slots.forEach((it, i) => { if (torn(it)) out.push({ where: i, it, mat: mendMat(it.id) }); });
    return out;
  }
  // Mend one (r from mendable): its tear back to 0. At the loom it takes one of its material (with the weight inventory,
  // also from the chests nearby, as crafting does); coins: Marta's mend instead, paid in coins anywhere (neighbors.js,
  // at economy.js mendPrice). Returns why not, or null when done
  mend(r, coins) {
    const g = this.game, inv = g.inv, it = typeof r?.where === 'number' ? inv.slots[r.where] : inv.equip[r?.where];
    if (!it || it !== r.it) return t('craft.mend.gone');
    if (!torn(it)) return null;   // (already mended)
    if (coins !== undefined) {
      if (g.money < coins) return t('barber.poor');
      g.addMoney(-coins);
    } else {
      if (!this.stationsNear().telar) return t('craft.mend.loom');
      const mat = [[r.mat, 1]];
      if (!inv.infinite && this.have(r.mat) < 1) return t('craft.mend.need', { mat: itemNoun(r.mat) });
      if (g.carry) { if (!g.carry.spend(mat)) return t('craft.mend.need', { mat: itemNoun(r.mat) }); } else inv.remove(r.mat, 1);
    }
    delete it.tear;
    inv.changed();
    Audio.craft();
    if (coins === undefined) this.say(t('craft.mend.done', { item: itemNoun(it.id) }), '#fff3c0');   // (Marta says it in the dialogue)
    return null;
  }

  // Joining at the anvil two equal things from the backpack, if either is worn: they add up what they withstand and a
  // little more, for 2 levels. [{ a, b, it, cost }] (a and b: their
  // slots; it: what comes out; cost: the levels it costs)
  combinable() {
    const slots = this.game.inv.slots, out = [], used = new Set();
    slots.forEach((x, a) => {
      if (!x || used.has(a) || !ITEMS[x.id].dur || ITEMS[x.id].stack > 1) return;
      const b = slots.findIndex((y, j) => j > a && !used.has(j) && y?.id === x.id && (worn(x) || worn(y)));
      if (b < 0) return;
      used.add(a); used.add(b);
      const max = ITEMS[x.id].dur, dur = Math.min(max, (x.dur ?? max) + (slots[b].dur ?? max) + Math.floor(max * 0.12));
      out.push({ a, b, it: { ...x, dur }, cost: 2 });
    });
    return out;
  }
  merge(c) {
    const g = this.game, inv = g.inv;
    if (!this.stationsNear().yunque) return t('craft.anvil');
    if (inv.slots[c.a]?.id !== c.it.id || inv.slots[c.b]?.id !== c.it.id) return t('craft.gone');
    if (!g.xp.spend(c.cost)) return t('craft.need_levels', { n: c.cost });
    inv.slots[c.a] = c.it; inv.slots[c.b] = null;
    inv.changed();
    Audio.craft();
    this.say(t('craft.uses', { item: ITEMS[c.it.id].name, n: String(c.it.dur), max: String(ITEMS[c.it.id].dur) }), '#fff3c0');
    return null;
  }

  craft(r, times = 1) {
    const g = this.game;
    let made = 0;
    for (let i = 0; i < times && !this.problem(r); i++) {
      let worth = 0;   // (of a fish grilled: the dish is worth what it was)
      const ok = r.ok || plain, took = r.group ? (s, k) => { worth += stackPrice(s) * k; } : null;
      if (g.carry) { if (!g.carry.spend(r.ins, ok, took)) break; } else for (const [id, n] of r.ins) g.inv.remove(id, n, ok, took);   // (all or nothing: carry.js)
      const extra = worth ? { val: grilledVal(worth) } : undefined, left = g.inv.add(r.out, r.n, extra);
      if (left) g.gather.throwOut(r.out, left, extra);
      made++;
    }
    if (made) {
      if (r.station === 'cocina') { g.skills?.gain('cocina', 3 * made); g.stats?.add('cocinados', made); g.xp?.add(0.35 * made); }
      if (r.station === 'bread_oven') bakedIn(g, this.stationsNear().bread_oven);   // (its fire lit for a while: bakery.js)
      Audio.craft();
      this.say(`+${made * r.n} ${ITEMS[r.out].name}`, '#fff3c0');
    } else Audio.error();
    return made;
  }
}
