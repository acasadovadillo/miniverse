// Survival S3 (docs/planes/PLAN-supervivencia.md): what you eat, as in Project Zomboid with Minecraft's saturation.
// The hunger bar (combat.js hunger, 0..20) stays the stomach; on top of it:
//   - saturation (sat, up to the hunger): what fills you for long. While there is some, the effort spends it before the
//     hunger (combat.exert). Meat, fish, cheese and eggs give much; bread and stews some; fruit, honey and drinks little.
//   - the diet: each food's share of protein, carbohydrate and fat (KIND), kept as a running mix (mix). Little protein
//     slows the healing of wounds (wounds.healK).
//   - the weight: hunger units eaten over a full stomach (you may stuff yourself up to STUFF more) or spent with it empty
//     (starving) go to a balance (bal); every KG_UNITS of it is one kg, and the MakeHuman body follows (macro.weight).
//     Thin (BMI < 18.5) feels the cold more; heavy (BMI > 30) tires and walks a little slower.
//   - a few dishes do something for a while (BUFFS): warm (soups and stews: bodytemp.js), energy (honey and jams: less
//     hunger from the effort), tipsy (cider, beer, mead: warm, and the aim shakes).
//   - food poisoning: raw meat or fish, fish gone old or rotten (catch.js stateOf), other food past its days (catch.js
//     spoilRisk, the switch estropear). For POISON minutes: the stomach and the
//     thirst empty, it hurts, slower; strong, it does damage (combat.hurt 'poisoned').
//   - illness (ROADMAP FASE 3, the switch enfermar): each raw thing its own chance (RAW_RISK: raw chicken, pork and boar the
//     most, beef and mutton less, a raw egg a little; fish as before; fruit and greens none), and still water drunk (needs.js
//     drankFoul: a pond, a swamp, a lake) the same sickness with its own words (src 'water'). A soup, a stew or a potion
//     while ill shortens it (remedy). ?enfermar=0: raw meat 35 % as before, eggs safe, no water sickness
//   - folk remedies (ROADMAP FASE 3 Medicina, the switch remedios): an infusion drunk gives its buff for a while, milder than
//     real medicine. Chamomile (calm: sleep a little better, needs.js quality; and a stomach sickness a little shorter), mint
//     (settled: the stomach keeps what it has while ill) and willow bark (eased: pain weighs 25 % less, wounds.js pain).
//     ?remedios=0: none of it, as before
// Contract: Nutrition(game); eat(stack, fed, cooked) after eating; spend(units) → units the hunger must still lose;
// canStuff(); update(dt); slow(); coldK(); kg(); bmi(); save(); reset(save); sicken(sev, src); remedy(id); herbal(id)
import { isFish, stateOf, spoilRisk } from './catch.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';

// [protein, carbohydrate, fat] shares and saturation per hunger unit
const MEAT = { m: [0.5, 0.05, 0.45], sat: 0.9 }, FISH = { m: [0.7, 0, 0.3], sat: 0.8 }, DAIRY = { m: [0.3, 0.1, 0.6], sat: 0.8 };
const BREAD = { m: [0.12, 0.7, 0.18], sat: 0.5 }, SWEET = { m: [0.03, 0.9, 0.07], sat: 0.2 }, DISH = { m: [0.3, 0.45, 0.25], sat: 0.7 };
const DRINK = { m: [0, 1, 0], sat: 0.1 }, NUTS = { m: [0.15, 0.25, 0.6], sat: 0.6 }, FAT = { m: [0.02, 0, 0.98], sat: 0.3 };   // (FAT: a seal's raw blubber)
export function kindOf(id) {
  if (isFish(id) || /fillet|salted_fish|pescado/.test(id)) return FISH;
  if (id === 'seal_blubber') return FAT;
  if (/^carne_|^seal_(meat|roast)$|asad|filete|chuleta|pollo/.test(id)) return MEAT;
  if (/huevo|leche|nata|mantequilla|queso/.test(id)) return DAIRY;
  if (/^pan|tarta|palomitas|tostada|bread_roll|sponge_cake/.test(id)) return BREAD;
  if (/sopa|estofado|tortilla|guiso/.test(id)) return DISH;
  if (/sidra|cerveza|hidromiel|_tea$/.test(id)) return DRINK;
  if (/pinones|coco|trufa/.test(id)) return NUTS;
  return SWEET;   // (fruit, berries, honey, jams, cactus pulp)
}
// [buff, seconds]
const BUFF_OF = id => (/sopa|estofado|guiso/.test(id) ? ['warm', 1200] : /miel|mermelada/.test(id) ? ['energy', 900] : /sidra|cerveza|hidromiel/.test(id) ? ['tipsy', 600] : null);
// The chance of a poisoning: raw meat; fish raw, old, rotten
const RAW = id => /^carne_|^seal_meat$/.test(id);
// (enfermar: the chance of each raw thing, the first that matches; none for fruit, greens and what is cooked)
const RAW_RISK = [[/^carne_(ave|cerdo|jabali)$/, 0.45], [/^carne_(venado|conejo)$/, 0.35], [/^carne_|^seal_meat$/, 0.25], [/^huevo(_pato)?$/, 0.06]];
export const rawRisk = id => { if (apagada('enfermar')) return RAW(id) ? 0.35 : 0; for (const [re, k] of RAW_RISK) if (re.test(id)) return k; return 0; };
// What shortens a sickness (enfermar): a broth or a stew, a healing potion; the share of the time left it takes away
const REMEDY = id => (/sopa|estofado|guiso|garlic_soup|bean_stew/.test(id) ? 0.3 : /^pocion(_regeneracion)?$/.test(id) ? 0.5 : 0);
// The folk remedies (remedios): [buff, seconds, share of a stomach sickness's time it takes away]
const HERBAL = { chamomile_tea: ['calm', 3600, 0.15], mint_tea: ['settled', 1800, 0.05], willow_tea: ['eased', 2400, 0] };
export const herbalOf = id => (HERBAL[id] && !apagada('remedios') ? HERBAL[id] : null);
const STUFF = 6, KG_UNITS = 20, MIX_K = 0.15, LOW_PROTEIN = 0.12;
const POISON = { min: 20 * 60, max: 40 * 60, tick: 60 };
const KG_RANGE = [40, 140];

export class Nutrition {
  constructor(game) { this.game = game; this.herbs = !apagada('remedios'); this.clear(); }
  clear() { this.sat = 5; this.bal = 0; this.stuffed = 0; this.mix = [0.25, 0.5, 0.25]; this.buffs = {}; this.poison = null; this.tick = 0; this.weighT = 0; }
  save() {
    const r = v => Math.round(v * 100) / 100, nowS = this.game.time || 0, b = {};
    for (const k in this.buffs) if (this.buffs[k] > nowS) b[k] = Math.round(this.buffs[k] - nowS);
    return { s: r(this.sat), b: r(this.bal), m: this.mix.map(r), f: b, ...(this.poison && { p: [r(this.poison.sev), Math.round(this.poison.left), ...(this.poison.src === 'water' ? [1] : [])] }) };
  }
  reset(save) {
    this.clear();
    if (!save) return;
    if (Number.isFinite(save.s)) this.sat = save.s;
    if (Number.isFinite(save.b)) this.bal = save.b;
    if (Array.isArray(save.m) && save.m.length === 3) this.mix = save.m.map(Number);
    const nowS = this.game.time || 0;
    for (const k in save.f || {}) this.buffs[k] = nowS + save.f[k];
    if (Array.isArray(save.p) && Number.isFinite(save.p[0]) && Number.isFinite(save.p[1])) this.poison = { sev: save.p[0], left: save.p[1], src: save.p[2] ? 'water' : 'food' };
  }
  buff(k) { return (this.buffs[k] || 0) > (this.game.time || 0); }
  herb(k) { return this.herbs && this.buff(k); }   // (a remedy's buff: none with ?remedios=0, even one from a save)
  canStuff() { return this.stuffed < STUFF; }
  // What the effort takes: the saturation first. units → what the hunger must still lose (0 while there is saturation);
  // with the hunger at 0 the units are spent from the body (bal: thinner)
  spend(units, hunger) {
    let left = units;
    const s = Math.min(this.sat, left); this.sat -= s; left -= s;
    if (left > 0 && hunger <= 0) { this.bal -= left; left = 0; }
    this.stuffed = Math.max(0, this.stuffed - units);
    return left;
  }
  // After eating one of stack.id: fed hunger units, got what the bar took (the rest was over a full stomach)
  eat(stack, fed, got, cooked) {
    const id = stack.id, K = kindOf(id), hunger = this.game.combat?.hunger ?? 0;
    const over = Math.min(Math.max(0, fed - got), Math.max(0, STUFF - this.stuffed));   // (the stomach takes STUFF more at most)
    if (over) { this.bal += over; this.stuffed += over; }
    this.sat = Math.min(hunger, this.sat + fed * (K.sat + (cooked ? 0.15 : 0)));
    if (fed) for (let i = 0; i < 3; i++) this.mix[i] += (K.m[i] - this.mix[i]) * Math.min(1, MIX_K * fed / 4);
    const b = BUFF_OF(id);
    if (b) { this.buffs[b[0]] = (this.game.time || 0) + b[1]; this.say('food.buff.' + b[0]); }
    // poisoning
    const st = isFish(id) || id === 'fillet' ? stateOf(stack) : null;
    const sp = spoilRisk(stack), gone = st === 'rotten' || sp >= 0.5;   // (food that spoils, gone off)
    const raw = cooked ? 0 : rawRisk(id);
    const risk = Math.max(sp, raw || (st === 'rotten' ? 0.9 : st === 'old' ? 0.4 : isFish(id) && !cooked ? 0.15 : 0));
    if (risk && Math.random() < risk) this.sicken(gone ? 0.8 : 0.45, 'food');
  }
  // Taken ill (src 'food' or 'water': its words); sev adds to one already there, and the time starts again
  sicken(sev, src = 'food') {
    const s = Math.min(1, (this.poison?.sev || 0) + sev);
    this.poison = { sev: s, left: POISON.min + Math.random() * (POISON.max - POISON.min), src };
    this.say(src === 'water' ? 'water.sick' : 'food.poisoned');
  }
  // (would this ease the sickness there is? gather.eat does not refuse it then, at full health)
  eases(id) { return !!this.poison && !apagada('enfermar') && REMEDY(id) > 0; }
  // Something eaten or drunk while ill (enfermar): a broth, a stew or a potion shortens it and eases it a little
  remedy(id) {
    const k = this.poison && !apagada('enfermar') ? REMEDY(id) : 0;
    if (!k) return;
    this.poison.left *= 1 - k; this.poison.sev = Math.max(0.2, this.poison.sev - k * 0.5);
    this.say('sick.eased');
  }
  // An infusion drunk (remedios): its buff, and a sickness a little shorter
  herbal(id) {
    const h = herbalOf(id);
    if (!h) return;
    this.buffs[h[0]] = (this.game.time || 0) + h[1];
    if (h[2] && this.poison) { this.poison.left *= 1 - h[2]; this.poison.sev = Math.max(0.2, this.poison.sev - h[2]); }
    this.say('remedy.' + h[0]);
  }
  say(key) { this.game.gather?.float(t(key), '#ffe0a0'); }
  kg() {
    const look = this.game.player?.look, m = look?.mh?.macro;
    if (!m) return null;
    return this._kg?.(look) ?? null;
  }
  bmi() { const look = this.game.player?.look; return look?.mh?.macro && this._bmi ? this._bmi(look) : 22; }
  coldK() { const b = this.bmi(); return b < 18.5 ? -2 : b > 30 ? 2 : 0; }   // (°C a thin or heavy body feels, bodytemp.js)
  slow() { const b = this.bmi(); return (b > 30 ? 0.94 : b < 17 ? 0.94 : 1) * (this.poison ? 0.9 : 1); }
  lowProtein() { return this.mix[0] < LOW_PROTEIN; }
  // The diet's word (health.diet.*)
  diet() { const [p, c, f] = this.mix; return p < LOW_PROTEIN ? 'protein' : c < 0.15 ? 'carbs' : f < 0.08 ? 'fat' : f > 0.6 ? 'fatty' : 'ok'; }
  update(dt) {
    const g = this.game, C = g.combat;
    if (!C?.survival) return;
    this.sat = Math.min(this.sat, C.hunger);
    if (C.wounds) C.wounds.healK = this.lowProtein() ? 0.7 : 1;
    // poisoning: once a minute the stomach and the thirst empty a little; strong, it hurts
    if (this.poison) {
      this.poison.left -= dt;
      if ((this.tick += dt) >= POISON.tick) {
        this.tick = 0;
        if (C.hunger > 0 && !this.herb('settled')) { C.hunger--; this.sat = Math.min(this.sat, C.hunger); C.paint?.(); }
        if (g.needs && g.needs.thirst > 0) { g.needs.thirst = Math.max(0, g.needs.thirst - 1); g.needs.paint?.(); }
        if (this.poison.sev > 0.7) C.hurt(1, 'poisoned');
      }
      if (this.poison.left <= 0) { const w = this.poison.src === 'water'; this.poison = null; this.say(w ? 'water.sick_over' : 'food.poison_over'); }
    }
    // the weight follows the balance, a kg at a time, every so often
    if ((this.weighT += dt) >= 30 && Math.abs(this.bal) >= KG_UNITS) { this.weighT = 0; this.weigh(Math.sign(this.bal)); }
  }
  async weigh(sign) {
    const p = this.game.player, look = p?.look;
    if (!look?.mh?.macro || this.busy) return;
    this.busy = true;
    try {
      const M = await import('./ui/creatornew.js');
      this._kg = M.kgOf; this._bmi = l => M.kgOf(l) / (M.cmOf(l) / 100) ** 2;
      const kg = M.kgOf(look), next = Math.max(KG_RANGE[0], Math.min(KG_RANGE[1], Math.round(kg) + sign));
      this.bal -= sign * KG_UNITS;
      if (next === Math.round(kg)) return;
      const mh = { ...look.mh, macro: { ...look.mh.macro } };
      mh.macro.weight = M.weightFor({ ...look, mh }, next);
      if (mh.macro.weight === look.mh.macro.weight) return;
      p.look = { ...look, mh };
      this.game.body?.applyGrowth?.();
      this.game.inv?.changed?.();
      this.say(sign > 0 ? 'food.weight_up' : 'food.weight_down');
    } finally { this.busy = false; }
  }
  // (the helpers for kg and BMI, loaded once at the start so that the panel can show them)
  async init() {
    const M = await import('./ui/creatornew.js');
    this._kg = M.kgOf; this._bmi = l => M.kgOf(l) / (M.cmOf(l) / 100) ** 2;
  }
}
