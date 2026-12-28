// The body's condition (docs/planes/PLAN-supervivencia.md, S1): wounds per body zone, as in Project Zomboid, summed up
// in the one health bar (combat.hp, HP_MAX scale), as in GTA. No more "20 points that food fills": a blow leaves a wound
// in a zone; a wound bleeds (blood, 0..100: at BLOOD_DEAD you die), hurts, may get infected and heals over real days
// (the game's clock is the real one). Bandages, disinfectant, stitches and splints treat them (the health panel,
// ui/healthpanel.js, key O). `sys` is the damage that is not a wound (hunger, thirst, drowning, old saves' missing
// health): it comes back when fed and watered.
//
// Contract: Wounds(game); list; blood; sys; health() 0..1; pain() 0..1; hitBy(from, dmg); hurtBy(cause, dmg, floorK);
// update(dt, fedOK); treat(i, act) → '' or why not; canTreat(w, act); noRun(); clear(); save(); reset(save).
// ?heridas=0: the old health (no zones: damage and food healing as before, the panel off).
// Folk remedies (ROADMAP FASE 3 Medicina, the switch remedios): a honey poultice laid under a clean bandage (w.pl, the time) mends
// 20 % faster and infects at half the rate until the bandage is changed or dirty; willow bark tea (nutrition.js herbal) dulls the
// pain by a quarter. Weaker than the real kit: disinfectant still stops an infection, the poultice only slows it. ?remedios=0: neither
// Only the player for now (NPCs: S7). Children are never hurt (nothing here touches them).
import { ITEMS } from './items.js';
import { apagada } from './opciones.js';
import { t as tr } from './i18n.js';
import { BodyTemp } from './bodytemp.js';
import { AB_CLEAR } from './medicine.js';
import { ZONAS } from './bodyzones.js';

export const ZONES = ['head', 'neck', 'torso', 'belly', 'groin', 'upper_arm_l', 'upper_arm_r', 'forearm_l', 'forearm_r', 'hand_l', 'hand_r',
  'thigh_l', 'thigh_r', 'shin_l', 'shin_r', 'foot_l', 'foot_r'];
// How much a wound there weighs on the whole (the head and the neck most)
const ZONE_W = { head: 1.6, neck: 1.6, torso: 1.2, belly: 1.2, groin: 1, hand_l: 0.5, hand_r: 0.5, foot_l: 0.5, foot_r: 0.5 };
const zoneW = z => ZONE_W[z] ?? 0.7;
const HP_MAX_K = 20;   // (combat.js HP_MAX: the bar's scale; not imported, combat.js imports this)
const ARMS = new Set(['upper_arm_l', 'upper_arm_r', 'forearm_l', 'forearm_r', 'hand_l', 'hand_r']);
const LEGS = new Set(['thigh_l', 'thigh_r', 'shin_l', 'shin_r', 'foot_l', 'foot_r']);
const DAY = 86400;
// The kinds. bleed: % of blood a minute at full severity; clot: s for it to stop by itself (0: never, untreated); heal: days
// treated (slow: × of that speed untreated; floor: as far as it gets untreated); pain, load (on health) at full severity;
// germ: the chance it carries dirt that infects; treat: what helps it
export const KINDS = {
  bruise:   { bleed: 0,   clot: 0,    heal: 1,  slow: 1,   floor: 0,   pain: 0.3, load: 0.5, germ: 0,    treat: [] },
  scratch:  { bleed: 0.3, clot: 300,  heal: 1,  slow: 0.8, floor: 0,   pain: 0.2, load: 0.3, germ: 0.15, treat: ['bandage', 'disinfect'] },
  cut:      { bleed: 1.5, clot: 900,  heal: 3,  slow: 0.6, floor: 0,   pain: 0.5, load: 0.8, germ: 0.35, treat: ['bandage', 'disinfect', 'stitch'] },
  deep:     { bleed: 4,   clot: 0,    heal: 7,  slow: 0.3, floor: 0.4, pain: 0.8, load: 1,   germ: 0.5,  treat: ['bandage', 'disinfect', 'stitch'] },
  bite:     { bleed: 2,   clot: 1200, heal: 4,  slow: 0.5, floor: 0.2, pain: 0.6, load: 0.9, germ: 0.6,  treat: ['bandage', 'disinfect', 'stitch'] },
  puncture: { bleed: 3,   clot: 3600, heal: 5,  slow: 0.5, floor: 0.2, pain: 0.7, load: 1,   germ: 0.4,  treat: ['bandage', 'disinfect'] },
  fracture: { bleed: 0,   clot: 0,    heal: 14, slow: 0.5, floor: 0.3, pain: 0.9, load: 0.9, germ: 0,    treat: ['splint'] },
  frostbite: { bleed: 0,  clot: 0,    heal: 8,  slow: 0.7, floor: 0,   pain: 0.5, load: 0.6, germ: 0.2,  treat: ['bandage', 'disinfect'] },
  burn:     { bleed: 0,   clot: 0,    heal: 5,  slow: 0.6, floor: 0,   pain: 0.7, load: 0.8, germ: 0.3,  treat: ['bandage', 'disinfect'] },
  tattoo:   { bleed: 0,   clot: 0,    heal: 2,  slow: 1,   floor: 0,   pain: 0.11, load: 0.1, germ: 0,   treat: [] },   // (a new tattoo, tattooist.js: sore, not a wound to hold)
};
// What each treatment uses
export const TREAT_ITEM = { bandage: 'bandage', disinfect: 'disinfectant', stitch: 'suture_kit', splint: 'splint', poultice: 'poultice' };
const BLOOD_DEAD = 45;              // % of blood at which you die (some 2 litres lost)
const BLOOD_REGEN = 4, BLOOD_REGEN_LOW = 1;   // % an hour, fed and watered or not
const SYS_REGEN = 0.1;              // of health an hour, fed and watered
const BANDAGE_STOP = 0.85;          // a clean bandage holds back this much of the bleeding
const BANDAGE_DIRTY_H = 12;         // hours until a bandage is dirty (or soaked: bleeding through it)
const INFECT_GRACE_H = 2;           // hours before a dirty wound starts to infect: disinfect before
const INFECT_RATE = 0.2;            // an hour, once it starts
const INFECT_CURE = 0.6;            // up to this, disinfectant clears it; over it, each use takes CURE_STEP off
const CURE_STEP = 0.2;
// A wound left open and dirty (ROADMAP, dirt over time): after DIRT_H hours of it, each more may bring the dirt in (DIRT_GERM an hour,
// × the kind's own germ; at a filthy skin); from then on it infects as any other that had it, and is treated as any other
const DIRT_FROM = 0.45, DIRT_H = 4, DIRT_GERM = 0.05, DIRT_FADE = 4;   // (how dirty counts, 0..1; hours; a chance; × as fast clean)
const FEVER_LOAD = 0.3;             // what a full infection weighs on health
const MAX_WOUNDS = 24;
const OLD_REGEN = 1 / 20 / 4;      // ?heridas=0: half a heart every 4 s, fed, as before
const now = () => Date.now() / 1000;
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp01 = v => Math.max(0, Math.min(1, v));

export class Wounds {
  constructor(game) { this.game = game; this.off = apagada('heridas'); this.herbs = !apagada('remedios'); this.temp = new BodyTemp(game); this.clear(); }
  clear() { this.list = []; this.blood = 100; this.sys = 0; this.at = now(); if (this.temp) this.temp.core = 37; }
  save() { return { l: this.list.map(w => ({ ...w })), b: Math.round(this.blood * 10) / 10, s: Math.round(this.sys * 1000) / 1000, c: this.temp.save(), at: Math.round(now()) }; }
  // old: the health an old save had (before wounds), taken as `sys` so that it comes back the same way
  reset(save, oldHp) {
    this.clear();
    this.temp.reset(save?.c, save?.at);
    if (save && Array.isArray(save.l)) {
      this.list = save.l.filter(w => w && KINDS[w.k] && ZONES.includes(w.z)).slice(0, MAX_WOUNDS);
      this.blood = Number.isFinite(save.b) ? save.b : 100; this.sys = clamp01(+save.s || 0);
      // (the time away: the wounds heal and infect, the bleeding is taken as stopped; an hour at a time, two days at most)
      let away = Math.min(2 * DAY, Math.max(0, now() - (save.at || now())));
      for (const w of this.list) w.b = 0;
      while (away > 1) { const step = Math.min(3600, away); this.update(step, true, true); away -= step; }
    } else if (Number.isFinite(oldHp)) this.sys = clamp01(1 - oldHp / HP_MAX_K);
  }
  // ---- the summary ----
  load() { let L = 0; for (const w of this.list) L += w.s * KINDS[w.k].load * zoneW(w.z) * 0.5 + (w.i || 0) * FEVER_LOAD; return L; }
  health() { return clamp01(1 - this.load() - this.sys - Math.max(0, 100 - this.blood) / (100 - BLOOD_DEAD)); }
  pain() { let P = 0; for (const w of this.list) P += w.s * KINDS[w.k].pain * (w.sp || w.st ? 0.6 : 1); return clamp01(P / 2) * this.medK() * (this.game.combat?.nutri?.herb('eased') ? 0.75 : 1); }   // (willow bark tea: remedios)
  // (a painkiller taken: the pain felt and the limp, less; medicine.js. 1 without one or with the switch medicinas off)
  medK() { return this.game.combat?.med?.painK() ?? 1; }
  limpK() { return this.game.combat?.med?.limpK() ?? 1; }
  bleeding() { return this.list.reduce((t, w) => t + this.bleedOf(w), 0); }
  bleedOf(w) { return (w.b || 0) * KINDS[w.k].bleed * w.s * (w.st ? 0 : w.bn ? 1 - BANDAGE_STOP : 1); }
  infected(w) { return (w.i || 0) > 0.05; }
  dirtyBandage(w, t = now()) { return !!w.bn && (t - w.bn) / 3600 > BANDAGE_DIRTY_H; }
  // A honey poultice under this bandage, still good (remedios): laid since the bandage was, and the bandage clean
  poulticed(w, t = now()) { return this.herbs && !!w.pl && !!w.bn && w.pl >= w.bn && !this.dirtyBandage(w, t); }
  // How much the aim shakes (radians, at most): pain anywhere, and more for a hurt arm or hand (archery.js fire). S6 adds stress
  aimShake() {
    if (this.off) return 0;
    let arm = 0;
    for (const w of this.list) if (ARMS.has(w.z)) arm += w.s * KINDS[w.k].pain * (w.sp || w.st ? 0.5 : 1);
    arm *= this.medK();
    const M = this.game.combat?.mind;
    return Math.min(0.15, (M ? M.shake.bind(M) : s => s)(0.06 * this.pain() + 0.05 * Math.min(1, arm) + (this.game.combat?.nutri?.buff('tipsy') ? 0.03 : 0) + (this.game.needs?.rest < 15 ? 0.02 : 0)));   // (worn out: S4; the mind: S6)
  }
  // How fast a hurt leg lets you walk (× speed): a fracture most (splinted, less), then deep wounds and bites
  legSlow() {
    if (this.off) return 1;
    let k = 1;
    const lk = this.limpK();
    for (const w of this.list) {
      if (!LEGS.has(w.z) || w.s < 0.1) continue;
      const f = w.k === 'fracture' ? (w.sp ? 0.75 : 0.55) : w.k === 'deep' || w.k === 'bite' || w.k === 'puncture' ? 0.85 : ZONAS && w.k === 'bruise' ? 0.8 : 1;   // (a kicked or punched leg: a limp, bodyzones.js)
      k = Math.min(k, 1 - (1 - f) * Math.min(1, w.s * 1.5) * lk);
    }
    return k * this.temp.slow() * (this.game.combat?.nutri?.slow() ?? 1) * (this.game.needs?.rest < 15 ? 0.92 : 1);   // (hypothermia or heat: bodytemp.js; weight, poisoning: nutrition.js)
  }
  // How the body shows it (three/actors.js woundBones): the arm with the worst wound (0 right, 1 left; fore: forearm or
  // hand, else the upper arm), held a little bent and covered by the other hand; the leg that hurts most, limped on (lk 0..1).
  // null: nothing to show. Travels to the others as st.wp (live.js)
  posture() {
    if (this.off) return null;
    let arm = -1, fore = false, aw = 0, leg = -1, lw = 0;
    for (const w of this.list) {
      const side = w.z.endsWith('_l') ? 1 : w.z.endsWith('_r') ? 0 : -1;
      if (side < 0) continue;
      const v = w.s * KINDS[w.k].pain + (this.bleedOf(w) > 0.01 ? 0.5 : 0);
      if (ARMS.has(w.z) && v > 0.12 && v > aw) { aw = v; arm = side; fore = !w.z.startsWith('upper'); }
      if (LEGS.has(w.z) && v > 0.12 && v > lw) { lw = v; leg = side; }
    }
    return arm < 0 && leg < 0 ? null : { arm, fore, leg, lk: Math.min(1, lw * 1.5) * this.limpK() };
  }
  // The arms broken (bodyzones.js): 1 the right, 2 the left, 3 both; a fracture there not yet mended (splinted, it heals)
  brokenArms() {
    if (this.off || !ZONAS) return 0;
    let m = 0;
    for (const w of this.list) if (w.k === 'fracture' && w.s > 0.15 && ARMS.has(w.z)) m |= w.z.endsWith('_l') ? 2 : 1;
    return m;
  }
  // A leg broken: no kick stands on it, nor is thrown with it (brawl.js kick)
  brokenLeg() { return !this.off && ZONAS && this.list.some(w => w.k === 'fracture' && w.s > 0.15 && LEGS.has(w.z)); }
  // How hard a punch thrown with that arm lands (side: 0 right, 1 left): its bruises and cuts weaken it (bodyzones.js)
  armK(side) {
    if (this.off || !ZONAS) return 1;
    const end = side ? '_l' : '_r';
    let s = 0;
    for (const w of this.list) if (w.k !== 'fracture' && ARMS.has(w.z) && w.z.endsWith(end)) s += w.s;
    return 1 - 0.6 * Math.min(1, s) * this.medK();
  }
  // A leg that cannot carry a run: a fracture there, or a deep wound not stitched
  noRun() { return this.temp.noRun() || this.list.some(w => LEGS.has(w.z) && w.s > 0.15 && (w.k === 'fracture' || (w.k === 'deep' && !w.st))); }
  // ---- new wounds ----
  // dmg on the old health scale (HP_MAX): the wound is made so that it takes about that much now (the bleeding, later, more)
  add(z, k, dmg) {
    if (this.off) { this.sys = clamp01(this.sys + dmg / HP_MAX_K); return; }   // (?heridas=0: points, as before)
    const K = KINDS[k], per = K.load * zoneW(z) * 0.5;
    let s = (dmg / HP_MAX_K) / per, over = 0;
    if (s > 1) { over = (s - 1) * per; s = 1; }
    const same = this.list.find(w => w.z === z && w.k === k);
    const dirt = (this.game.body?.dirt || 0) / 100;
    if (same) { same.s = Math.min(1, same.s + s); same.b = 1; same.t = now(); }
    else {
      if (this.list.length >= MAX_WOUNDS) this.list.sort((a, b) => a.s - b.s).shift();
      this.list.push({ z, k, s: Math.max(0.05, s), b: K.bleed ? 1 : 0, t: now(), g: K.germ && Math.random() < K.germ * (0.6 + 0.6 * dirt) ? 1 : 0 });
    }
    if (over > 0) this.sys = clamp01(this.sys + over);
  }
  // A blow from something (combat.hit): what it is says where and what
  hitBy(from, dmg) {
    const ty = String(from?.type || from?.kind || from?.def?.id || '');
    if (from?.arrow || /esqueleto|skeleton|arrow|flecha/.test(ty)) return this.add(pick(['torso', 'belly', 'upper_arm_l', 'upper_arm_r', 'thigh_l', 'thigh_r']), 'puncture', dmg);
    if (/jabali|boar/.test(ty)) return this.add(pick(['thigh_l', 'thigh_r', 'shin_l', 'shin_r']), dmg > 3 ? 'deep' : 'cut', dmg);
    if (/lobo|wolf|zorro|fox|perro|dog|arana|spider|bear|oso/.test(ty)) return this.add(pick(['forearm_l', 'forearm_r', 'hand_l', 'hand_r', 'shin_l', 'shin_r', 'thigh_l', 'thigh_r']), 'bite', dmg);
    if (/zombi|zombie/.test(ty)) return this.add(pick(['forearm_l', 'forearm_r', 'neck', 'hand_l', 'hand_r']), dmg > 2 ? 'bite' : 'scratch', dmg);
    this.add(pick(['torso', 'belly', 'upper_arm_l', 'upper_arm_r', 'head']), dmg > 3 ? 'cut' : 'bruise', dmg);
  }
  // Harm with a cause (combat.hurt): falls break legs, beatings bruise; hunger, thirst and drowning are not wounds (sys).
  // floorK: the share of health it must not go under (the difficulty's floor for needs)
  hurtBy(cause, dmg, floorK = 0) {
    if (cause === 'fell') {
      const leg = pick(['shin_l', 'shin_r', 'foot_l', 'foot_r', 'thigh_l', 'thigh_r']);
      // (a heavy fall: the hand put out may break the forearm too, bodyzones.js)
      if (dmg >= 4) { this.add(leg, 'fracture', dmg * 0.7); if (ZONAS && Math.random() < 0.3) this.add(pick(['forearm_l', 'forearm_r']), 'fracture', dmg * 0.4); else this.add(pick(['torso', 'forearm_l', 'forearm_r']), 'bruise', dmg * 0.3); }
      else this.add(leg, 'bruise', dmg);
    } else if (cause === 'beaten') this.add(pick(['head', 'head', 'torso', 'belly']), 'bruise', dmg);
    else if (cause === 'thrown') this.add(pick(['torso', 'upper_arm_l', 'upper_arm_r', 'thigh_l', 'thigh_r']), 'bruise', dmg);
    else if (cause === 'shot') this.add(pick(['torso', 'upper_arm_l', 'upper_arm_r', 'forearm_l', 'thigh_l', 'thigh_r', 'shin_l', 'shin_r']), dmg > 2.4 ? 'deep' : 'cut', dmg);   // (the police: police.js)
    else if (cause === 'punched') this.add(pick(['head', 'head', 'torso', 'belly']), 'bruise', dmg);
    else {
      const room = Math.max(0, this.health() - floorK);
      this.sys = clamp01(this.sys + Math.min(room, dmg / HP_MAX_K));
    }
  }
  // ---- time ----
  // fedOK: hunger and thirst high enough to mend; away: the time away (no bleeding, no fever checks)
  update(dt, fedOK, away = false) {
    if (this.off) { if (fedOK) this.sys = Math.max(0, this.sys - dt * OLD_REGEN); return; }
    if (!away) this.temp.update(dt);
    const h = dt / 3600, t = now(), cov = !!this.game.combat?.med?.covered();   // (an antibiotic course: medicine.js)
    for (const w of this.list) {
      const K = KINDS[w.k];
      // the bleeding stops by itself (small ones), with a bandage it slows, stitched it is over
      if (w.b > 0) {
        if (w.st) w.b = 0;
        else if (K.clot) w.b = Math.max(0, w.b - dt / K.clot * (w.bn ? 3 : 1));
        else if (w.bn) w.b = Math.max(0, w.b - dt / 1800);
        if (!away) this.blood -= this.bleedOf(w) * dt / 60;
      }
      // infection: dirt in it, not disinfected in time
      // (an antibiotic covering you: it does not grow and fades; a finished course (w.ab): it fades like one disinfected in time)
      const pl = this.poulticed(w, t);
      if (w.g && !w.d && !cov && (t - w.t) / 3600 > INFECT_GRACE_H) w.i = Math.min(1, (w.i || 0) + INFECT_RATE * h * (this.dirtyBandage(w, t) ? 1.5 : w.bn ? 0.7 : 1) * (pl ? 0.5 : 1));
      if (cov) { if ((w.i || 0) > 0) w.i = Math.max(0, w.i - AB_CLEAR * h); }
      else if ((w.d || w.ab) && (w.i || 0) > 0 && (w.ab || w.i <= INFECT_CURE)) w.i = Math.max(0, w.i - 0.5 * h);
      if (!away && K.germ) this.dirtStep(w, K, h, t);
      // mending: by its days, treated or not; infected, it stops
      if ((w.i || 0) < 0.3) {
        const treated = K.treat.length === 0 || (w.k === 'fracture' ? w.sp : w.k === 'deep' ? w.st : w.bn || w.st || w.k === 'scratch');
        const rate = (treated ? 1 : K.slow) * (fedOK ? 1 : 0.4) * (this.healK ?? 1) * (pl ? 1.2 : 1) / (K.heal * 24);   // (healK: little protein, nutrition.js; pl: a poultice)
        const floor = treated ? 0 : K.floor;
        if (w.s > floor) w.s = Math.max(floor, w.s - rate * h);
      }
    }
    this.list = this.list.filter(w => w.s > 0.01 || (w.i || 0) > 0.05);
    this.blood = Math.min(100, this.blood + (fedOK ? BLOOD_REGEN : BLOOD_REGEN_LOW) * h);
    if (fedOK) this.sys = Math.max(0, this.sys - SYS_REGEN * h);
  }
  // The dirt of the body, or of a bandage past its hours, in an open wound (w.dh: the hours of it so far, fading once clean)
  dirtStep(w, K, h, t) {
    if (w.g || w.d || w.ab || w.s < 0.08) { if (w.dh) delete w.dh; return; }
    const b = this.game.body, C = this.game.combat;
    const skin = b && !b.off?.surface && C?.survival ? Math.max(b.dirt || 0, LEGS.has(w.z) ? b.mud || 0 : 0) / 100 : 0;
    const dirt = w.bn ? (this.dirtyBandage(w, t) ? Math.max(0.6, skin) : 0) : skin;
    if (dirt < DIRT_FROM) { if (w.dh > 0) { w.dh -= h * DIRT_FADE; if (w.dh <= 0) delete w.dh; } return; }
    const was = w.dh || 0;
    w.dh = was + h;
    if (was < DIRT_H / 2 && w.dh >= DIRT_H / 2) this.game.gather?.float?.(tr('wound.dirt_warn'), '#ffe0a0');
    if (w.dh > DIRT_H && Math.random() < DIRT_GERM * K.germ * dirt * (w.st ? 0.5 : 1) * h) { w.g = 1; delete w.dh; }
  }
  // ---- treating ----
  // The surgeon (talk.js 'treat'): what he would charge, and everything done at once: stitched, splinted, disinfected (an
  // infection cured), bandaged, and the blood helped back a little
  surgeonCost() { return Math.round(this.list.reduce((t, w) => (w.k === 'tattoo' ? t : t + 10 + 40 * w.s * KINDS[w.k].load + 60 * (w.i || 0)), 0)); }
  surgeon() {
    const t = now();
    for (const w of this.list) {
      const K = KINDS[w.k];
      if (K.treat.includes('stitch')) { w.st = 1; w.b = 0; }
      if (K.treat.includes('splint')) w.sp = 1;
      if (K.treat.includes('disinfect')) { w.d = 1; w.g = 0; w.i = 0; }
      if (K.treat.includes('bandage')) { w.bn = t; w.b = 0; }
    }
    this.blood = Math.min(100, this.blood + 10);
  }
  canTreat(w, act) {
    if (act === 'poultice') return this.herbs && !!w.bn && !this.dirtyBandage(w) && !this.poulticed(w);   // (on a clean bandage, once)
    return KINDS[w.k].treat.includes(act) && !(act === 'stitch' && w.st) && !(act === 'splint' && w.sp) && !(act === 'disinfect' && w.d && !(w.i > INFECT_CURE)); }
  treat(i, act) {
    const w = this.list[i], inv = this.game.inv, id = TREAT_ITEM[act];
    if (!w || !this.canTreat(w, act)) return 'no';
    if (!ITEMS[id] || !inv?.count?.(id)) return 'missing';
    inv.remove(id, 1);
    if (act === 'bandage') w.bn = now();
    else if (act === 'disinfect') { w.d = 1; w.g = 0; if ((w.i || 0) > INFECT_CURE) w.i = Math.max(0, w.i - CURE_STEP); }
    else if (act === 'stitch') { w.st = 1; w.b = 0; }
    else if (act === 'splint') w.sp = 1;
    else if (act === 'poultice') w.pl = now();
    return '';
  }
}
