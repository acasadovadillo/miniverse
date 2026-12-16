// Survival S2 (docs/planes/PLAN-supervivencia.md): the temperature of the body, by zones, as in Project Zomboid.
// Body (body.js) already finds every 2 s what the air feels like (clothing.js feelOf: air, fire, wet, rain, the clothes'
// warmth W as a whole). Here that warmth is split by where each garment covers (COVER): a coat warms the torso and the
// arms and a little the legs, the boots and socks the feet, only gloves the hands. Each group of zones (GROUPS) has its own
// felt temperature (zoneC); the core temperature (core, 37 °C) drifts down while the body as a whole is cold and up
// while it is hot, and comes back slowly once it is not.
//   core < 35.5  mild hypothermia: shivering (body.js already shows it), a little slower
//   core < 34    moderate: slower, no running;   core < 32  severe: it hurts (combat.hurt 'cold'), it can kill
//   core > 38.5  heat exhaustion: slower;  > 40  heatstroke: it hurts ('heat')
//   hands or feet felt under FROST.at for a while: frostbite (a wound, wounds.js KINDS.frostbite)
// Contract: BodyTemp(game); update(dt); zoneC(zone) °C; core; slow() 0..1; noRun(); save(); reset(save, savedAt)
import { GARMENTS, TEMP, feelOf, tearMul } from './clothing.js';
import { ITEMS } from './items.js';
import { t } from './i18n.js';

export const GROUPS = {
  head: ['head', 'neck'], torso: ['torso', 'belly', 'groin'], arms: ['upper_arm_l', 'upper_arm_r', 'forearm_l', 'forearm_r'],
  hands: ['hand_l', 'hand_r'], legs: ['thigh_l', 'thigh_r', 'shin_l', 'shin_r'], feet: ['foot_l', 'foot_r'],
};
const GROUP_OF = {};
for (const g in GROUPS) for (const z of GROUPS[g]) GROUP_OF[z] = g;
// How fully a garment in that slot covers each group (its warmth counts that much there)
const COVER = {
  cabeza: { head: 1 }, cuello: { head: 0.6, torso: 0.6 }, pelo: {}, espalda: {},
  torso: { torso: 1, arms: 0.8 }, interiorArriba: { torso: 1, arms: 0.4 }, encima: { torso: 1 },
  outer: { torso: 1, arms: 1, legs: 0.4 },
  piernas: { legs: 1, torso: 0.2 }, interiorAbajo: { torso: 0.3, legs: 0.2 },
  pies: { feet: 1 }, calcetines: { feet: 1 }, manos: { hands: 3 },   // (gloves count little on the whole body, much on the hands)
};
// What each group feels on top of the air with nothing on: the trunk keeps its own warmth, the ends lose it first
const BASE = { head: 1, torso: 3, arms: 0, hands: -3, legs: 0, feet: -2 };
const CORE = 37;
// °C per real minute: how fast the core falls at full cold (cold 1) or climbs at full heat, and comes back
const RATE = { cold: 0.04, heat: 0.03, back: 0.06, fire: 0.15 };
export const FROST = { at: -4, need: 600 };   // (hands felt at −15: about 16 min; at −5: about 100 min)

export class BodyTemp {
  constructor(game) { this.game = game; this.core = CORE; this.feel = {}; this.frost = { hands: 0, feet: 0 }; this.t = 0; for (const g in GROUPS) this.feel[g] = 20; }
  save() { return Math.round(this.core * 100) / 100; }
  // (the time away warms or cools nobody: back to normal as fast as it would come back)
  reset(save, at) {
    this.core = Number.isFinite(save) ? save : CORE;
    const away = at ? Math.max(0, (Date.now() / 1000 - at) / 60) : 0;
    this.core += Math.sign(CORE - this.core) * Math.min(Math.abs(CORE - this.core), away * RATE.back);
    this.frost.hands = this.frost.feet = 0;
  }
  zoneC(z) { return this.feel[GROUP_OF[z] || z]; }
  // The insulation per group from what is worn now
  warmth() {
    const eq = this.game.inv?.equip || {}, w = {};
    for (const g in GROUPS) w[g] = 0;
    for (const slot in eq) {
      const it = eq[slot], gm = it && GARMENTS[it.id];
      if (!gm || !(gm.warm > 0)) continue;
      const cov = COVER[gm.slot || ITEMS[it.id]?.wear || slot] || {};
      for (const g in cov) w[g] += gm.warm * tearMul(it.tear || 0) * cov[g];
    }
    return w;
  }
  poll() {
    const body = this.game.body, env = body?._env;
    if (!env || env.Tl === undefined) return;
    const naked = feelOf({ ...env, W: 0 }).raw, w = this.warmth();
    const N = this.game.combat?.nutri, extra = N ? N.coldK() + (N.buff('warm') ? 4 : 0) + (N.buff('tipsy') ? 2 : 0) : 0;   // (thin or heavy, a hot soup, a drink: nutrition.js)
    for (const g in GROUPS) this.feel[g] = naked + TEMP.warmK * w[g] + BASE[g] + extra;
  }
  update(dt) {
    const p = this.game.player, body = this.game.body;
    if (!p || !body) return;
    if ((this.t -= dt) <= 0) { this.t = TEMP.poll; this.poll(); }
    const m = dt / 60, cold = body.cold || 0, heat = body.heat || 0;
    if (cold > 0.35) this.core -= (cold - 0.35) / 0.65 * RATE.cold * m;
    else if (heat > 0.35) this.core += (heat - 0.35) / 0.65 * RATE.heat * m;
    else if (this.core !== CORE) {
      const k = (body.fireD < TEMP.fireR ? RATE.fire : RATE.back) * m;
      this.core += Math.sign(CORE - this.core) * Math.min(Math.abs(CORE - this.core), k);
    }
    this.core = Math.max(25, Math.min(43, this.core));
    // frostbite: the ends felt far under zero
    const W = this.game.combat?.wounds;
    for (const g of ['hands', 'feet']) {
      const f = this.feel[g];
      if (f < FROST.at) this.frost[g] += dt * (FROST.at - f + 1) / 20;
      else this.frost[g] = Math.max(0, this.frost[g] - dt * 2);
      if (this.frost[g] >= FROST.need && W) {
        this.frost[g] = 0;
        const zs = GROUPS[g].filter(z => !W.list.some(x => x.z === z && x.k === 'frostbite'));
        if (zs.length) { W.add(zs[Math.floor(Math.random() * zs.length)], 'frostbite', 1); this.game.gather?.float(t('health.frostbite'), '#a8c8ff'); }
      }
    }
    // the core far out of its range hurts, once a minute
    if (this.core < 32 || this.core > 40) {
      this.hurtT = (this.hurtT || 0) + dt;
      if (this.hurtT >= 60) { this.hurtT = 0; this.game.combat?.hurt(1, this.core < 32 ? 'cold' : 'heat'); }
    } else this.hurtT = 0;
  }
  slow() { const c = this.core; return c < 34 ? 0.75 : c < 35.5 ? 0.9 : c > 40 ? 0.75 : c > 38.5 ? 0.9 : 1; }
  noRun() { return this.core < 34 || this.core > 40; }
  // The word for the core (health.core.*): hypothermia and heat by stage
  stage() { const c = this.core; return c < 32 ? 'hypo3' : c < 34 ? 'hypo2' : c < 35.5 ? 'hypo1' : c > 40 ? 'heat2' : c > 38.5 ? 'heat1' : 'ok'; }
}
