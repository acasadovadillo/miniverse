// Clothes get dirty and are washed (ROADMAP FASE 3 Durabilidad, «La ropa se lava (hoy solo el cuerpo)»; switch
// ?ropasucia=0: no clothes dirt at all, none gained, drawn, sent, smelt or washed, as before).
//   soil 0..100 on each worn garment: it.soil on the pieces of inv.equip, kept with the piece as its tear is
//   (inventory.js extraOf and pieceOf, hats.js), so it is saved with the clothes, in the bag, in chests and on the ground.
//   An old save's clothes have none: clean. It grows only while worn, in survival, about every TICK s:
//     - by itself, slowly (BASE_H hours of wear to the full);
//     - with what dirties the body (body.js dirt, mud and blood going up: tool and farm work, a hit, a carcass, lying on
//       the ground, mud underfoot): a share of each rise, by where it lands (the feet and legs take the mud, the upper
//       body the blood); an apron or a coat takes the upper body's share for what is under it;
//     - sweat (sprinting, heat: SWEAT_H hours to the full on the upper body);
//     - walking on soil still wet after the rain (puddles.js W): splashes on the feet and legs;
//     - a wound bleeding (wounds.js bleedOf): where it is, the legs or the upper body.
//   Swimming clothed rinses them a little (down to SWIM_MIN).
//   Drawn: the shader overlay's cloth channel (three/grime.js uCloth: duller and darker, in stains, on the cloth only),
//   from body.surface().cloth; the other players see it through st.cs (live.js: 1..15, sent only when nonzero; a game
//   from before neither sends nor reads it). Each garment its own dirt: zones (what shows at the feet, the legs, the upper body
//   and the head, and each upper piece), in body.surface().cloths and, for the others, st.cz (four of 0..15 in one number).
//   Social: hygiene.js hygiene() drops by up to SMELL_K × the mean soil (the neighbours smell it as body dirt), and above
//   FILTHY the remark 'filthy' holds (body.js conditions), as body dirt's does.
//   Washing, "Wash your clothes" (WASH_T s, standing still; moving stops it): at a sink on tap (pipes.js fixtureAction),
//   at a basin (ui/menus.js onBasin), or crouched at fresh water, the bank of a river or a lake or wading (body.js
//   washAlt: the same reach as the scrub). With a soap in the bag (one is used) they come out clean; without, SOAPLESS of
//   the soil stays. Afterwards they are wet: body.wet up to DAMP, which dries and cools you as any wet does (body.js,
//   bodytemp through body.feelC).
// Contract: Laundry(game) on game.laundry; on; avg (mean soil of what is worn, 0..100); k (drawn, 0..1); cs (sent, 0..15);
//   filthy(); smell(); state() ('clean', 'worn', 'dirty', 'filthy'); canWash(at); orClothes(action, at); start(at); stop(); washing; update(dt); reset(); testSet(n) (console)
//   at: { o } a placed sink or basin, or { x, y } a world point of fresh water
// Console: pueblo.laundry.testSet(80) (every worn piece at 80), pueblo.laundry.avg, pueblo.laundry.start({ x, y })
import { apagada } from './opciones.js';
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { keys } from './input.js';
import { GARMENTS } from './clothing.js';

export const LAUNDRY_ON = !apagada('ropasucia');
const TICK = 1;                       // s between two looks (nothing is touched in between)
const BASE_H = 24, SWEAT_H = 5;       // hours of wear, of steady sweat, to the full
const DIRT_K = 0.6, MUD_K = { feet: 1, legs: 0.7, upper: 0.1 }, BLOOD_K = { feet: 0, legs: 0.3, upper: 1 };
const SPLASH = 0.06;                  // soil a second, × W, walking on wet soil (sprinting: twice)
const BLEED = 0.4;                    // soil a second, × the bleeding, where the wound is
const UNDER = 0.35;                   // what reaches a piece under an apron or a coat (of the dirt and blood)
const SWIM = 3, SWIM_MIN = 20;        // a second swimming, down to
const WASH_FROM = 10;                 // the wash is offered when a worn piece is above this
const WASH_T = 12, SOAPLESS = 0.3, DAMP = 55;
const FILTHY = 80, SMELL_K = 0.25;
const VIS = 0.85;                     // the drawn share at 100 of soil
// Where each worn piece is drawn dirty (zones: three/grime.js CLOTH_AT): what shows at the feet, the legs, the upper body and the
// head, and each of the upper pieces and the gloves by itself
const Z = { feet: 0, legs: 1, upper: 2, head: 3, torso: 4, encima: 5, outer: 6, manos: 7 };
const FEET = new Set(['pies', 'calcetines']), LEGS = new Set(['piernas', 'interiorAbajo']);
const UNDER_SLOTS = new Set(['torso', 'interiorArriba']);
// Which worn pieces get dirty: the garments (not the hair's, not the backpack)
export const soilable = (slot, it) => !!it && !!GARMENTS[it.id] && slot !== 'pelo' && slot !== 'espalda';
const zoneOf = slot => (FEET.has(slot) ? 'feet' : LEGS.has(slot) ? 'legs' : 'upper');
const legZone = z => /^(thigh|shin|foot)/.test(z || '');
// The gestures the network knows (social.js EMOTE_KINDS), read lazily as body.js does
let emoteKinds = [];
import('./social.js').then(m => { emoteKinds = m.EMOTE_KINDS || []; }, () => {});

export class Laundry {
  constructor(game) {
    this.game = game;
    this.on = LAUNDRY_ON;
    this.last = { dirt: -1, mud: 0, blood: 0 };   // (the body's channels at the last look: only their rises count)
    this.gain = { feet: 0, legs: 0, upper: 0, under: 0 };
    this.zones = new Float32Array(8);   // (0..1 each, in the order of Z)
    this.reset();
  }
  reset() {
    this.acc = 0; this.avg = 0; this.worst = 0; this.k = 0; this.cs = 0; this.cz = 0;
    this.zones.fill(0);
    this.last.dirt = -1;
    this.job = null;   // { t, px, py, sc, o, x, y, water, crouch, soap, emoteAt } while washing
  }
  get washing() { return !!this.job; }
  get counts() { const g = this.game; return this.on && !!g.player && g.gamemode === 'survival' && !!g.inv?.equip; }
  filthy() { return this.counts && this.avg >= FILTHY; }
  // Is a wash (or its stop) worth offering somewhere? (body.js aimables: the water target)
  offered() { return this.on && (!!this.job || (this.counts && this.worst >= WASH_FROM)); }
  // In words, for the health panel (laundry.state.<id>)
  state() { const a = this.avg; return a < 20 ? 'clean' : a < 50 ? 'worn' : a < FILTHY ? 'dirty' : 'filthy'; }
  // Hygiene points the clothes take away (hygiene.js hygiene())
  smell() { return this.counts ? this.avg * SMELL_K : 0; }

  update(dt) {
    if (!this.on) return;
    const g = this.game, p = g.player;
    if (this.job) this.washStep(dt, p);
    if ((this.acc += dt) < TICK) return;
    const s = Math.min(this.acc, 5);
    this.acc = 0;
    if (!this.counts || !p) { this.avg = this.worst = this.k = 0; this.cs = this.cz = 0; this.zones.fill(0); this.last.dirt = -1; if (this.job) this.stop(); return; }
    this.soilStep(s, p);
    this.look();
  }
  // The soil gained in s seconds, laid on the worn pieces in place
  soilStep(s, p) {
    const g = this.game, b = g.body, eq = g.inv.equip, L = this.last, G = this.gain;
    let dD = 0, dM = 0, dB = 0;
    if (b && !b.off?.surface) {
      if (L.dirt >= 0) { dD = Math.max(0, b.dirt - L.dirt); dM = Math.max(0, b.mud - L.mud); dB = Math.max(0, b.blood - L.blood); }
      L.dirt = b.dirt; L.mud = b.mud; L.blood = b.blood;
    }
    const base = s * 100 / (BASE_H * 3600);
    const sweat = p.sprinting || (b?.heat || 0) > 0.3 ? s * 100 / (SWEAT_H * 3600) : 0;
    const P = g.puddles, wetSoil = P && !P.off && P.W > 0.2 && p.moving && !p.swim && !p.wading && !p.mount && !p.boat && !p.aboard && g.scene === g.world && !g.indoors ? s * SPLASH * P.W * (p.sprinting ? 2 : 1) : 0;
    let bleedLegs = 0, bleedUp = 0;
    const W = g.combat?.wounds;
    if (W && !W.off && W.list?.length) for (const w of W.list) { const r = W.bleedOf(w); if (r > 0) { if (legZone(w.z)) bleedLegs += r; else bleedUp += r; } }
    G.feet = base + dD * DIRT_K + dM * MUD_K.feet + wetSoil;
    G.legs = base + dD * DIRT_K + dM * MUD_K.legs + dB * BLOOD_K.legs + wetSoil * 0.6 + bleedLegs * BLEED * s;
    G.upper = base + dD * DIRT_K + dM * MUD_K.upper + dB * BLOOD_K.upper + sweat + bleedUp * BLEED * s;
    // (under an apron or a coat: the sweat all, the dirt and blood a share)
    G.under = base + (dD * DIRT_K + dM * MUD_K.upper + dB * BLOOD_K.upper + bleedUp * BLEED * s) * UNDER + sweat;
    const covered = !!(eq.encima || eq.outer), swim = p.swim ? s * SWIM : 0;
    for (const k in eq) {
      const it = eq[k];
      if (!soilable(k, it)) continue;
      const z = zoneOf(k);
      const n = z === 'upper' && covered && UNDER_SLOTS.has(k) ? G.under : G[z];
      let v = Number.isFinite(it.soil) ? it.soil : 0;
      if (swim > 0) { if (v > SWIM_MIN) v = Math.max(SWIM_MIN, v - swim); }
      else v = Math.min(100, v + n);
      if (v !== (it.soil || 0)) it.soil = v;   // (in place, unrounded as tear is: a second's gain is under 0.01. Saved with the equip)
    }
  }
  // The mean (what the neighbours smell), the worst (whether a wash is worth it) and what is drawn and sent
  look() {
    const eq = this.game.inv.equip;
    let sum = 0, n = 0, worst = 0, vis = 0, vn = 0;
    for (const k in eq) {
      const it = eq[k];
      if (!soilable(k, it)) continue;
      const v = it.soil || 0;
      sum += v; n++; if (v > worst) worst = v;
      if (k !== 'interiorArriba' && k !== 'interiorAbajo' && k !== 'calcetines') { vis += v; vn++; }
    }
    this.avg = n ? sum / n : 0; this.worst = worst;
    this.k = vn ? (vis / vn / 100) * VIS : 0;
    this.cs = Math.max(0, Math.min(15, Math.round(this.k * 15)));
    // each piece its own: the outermost over each part of the body (a tunic alone covers the legs too)
    const D = this.zones, at = k => (soilable(k, eq[k]) ? (eq[k].soil || 0) / 100 * VIS : -1), or = (a, b) => (a >= 0 ? a : b);
    D[Z.torso] = Math.max(0, or(at('torso'), at('interiorArriba')));
    D[Z.encima] = Math.max(0, at('encima')); D[Z.outer] = Math.max(0, at('outer')); D[Z.manos] = Math.max(0, at('manos')); D[Z.head] = Math.max(0, at('cabeza'));
    D[Z.upper] = or(at('outer'), or(at('encima'), D[Z.torso]));
    D[Z.legs] = or(at('piernas'), Math.max(0, or(at('torso'), at('interiorAbajo'))));
    D[Z.feet] = Math.max(0, or(at('pies'), at('calcetines')));
    let cz = 0;
    for (let i = 3; i >= 0; i--) cz = cz * 16 + Math.max(0, Math.min(15, Math.round(D[i] * 15)));
    this.cz = cz;
  }

  // ---------- washing ----------
  // Can the worn clothes be washed there now? (at: { o } a sink or a basin; { x, y } fresh water within the scrub's reach)
  canWash(at) {
    const g = this.game, p = g.player;
    if (!this.counts || !p || this.worst < WASH_FROM || !at) return false;
    if (p.swim || p.pose || p.boat || p.aboard || p.mount || p.headUnder) return false;
    if (at.o) return true;
    if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || g.scene !== g.world) return false;
    if (g.needs?.waterKind?.(at.x, at.y) === 'salt') return false;   // (the sea: salt stiffens them; fresh water only)
    return !!g.body?.canScrubAt?.(p, at.x, at.y);
  }
  // An action that washes the body or the face (a, or null) joined with the clothes' wash when it is offered there: one
  // of them alone as it is, both asked (the basin's way). While washing them: stop
  orClothes(a, at) {
    if (!this.on) return a;
    if (this.job) return { text: t('laundry.stop'), run: () => this.stop() };
    if (!this.canWash(at)) return a;
    const c = { text: t('laundry.wash'), run: () => this.start(at) };
    if (!a) return c;
    return { text: t('laundry.wash_either'), run: () => this.ask(a, c) };
  }
  async ask(a, c) {
    const g = this.game;
    if (!g.player || g.busy || hud.dialogOpen) return;
    g.busy = true;
    let pick;
    try { pick = await hud.ask(g.player.name, t('laundry.q'), [a.text, c.text, t('body.basin.nothing')]); }
    finally { g.busy = false; }
    if (!g.player || g.mode !== 'play') return;
    if (pick === 0) a.run(); else if (pick === 1) c.run();
  }
  start(at) {
    const g = this.game, p = g.player, b = g.body;
    if (this.job) { this.stop(); return false; }
    if (!this.canWash(at) || g.busy || b?.bath || b?.scrubbing) return false;
    if (g.carry?.refuse?.()) return false;   // (both hands are needed)
    if (g.needs?.drinking) g.needs.stopDrinking();
    const tub = at.o?.placed === 'wash_tub', water = !at.o || tub, from = tub ? at.o : at;   // (on one's knees by the tub, as at the bank: washtub.js)
    this.job = { t: 0, px: p.x, py: p.y, sc: g.scene, o: at.o || null, x: water ? from.x : p.x, y: water ? from.y : p.y, water, crouch: !!p.crouch, soap: !!b?.hasSoap?.(), emoteAt: -Infinity };
    if (water) p.crouch = true;   // (st.cr shows it to the others)
    if (at.o) g.pipes?.flow?.(at.o, WASH_T, () => this.job?.o === at.o);
    Audio.plop();
    if (water) g.gather?.chips?.(from.x, from.y, 'water', 6, 0.4 + (tub ? p.z || 0 : 0));   // (a tub may be upstairs)
    g.gather?.float(t('laundry.started'), '#a8f0ff');
    return true;
  }
  stop() {
    const j = this.job, p = this.game.player;
    this.job = null;
    if (j?.water && p && !p.swim) p.crouch = j.crouch;
  }
  washStep(dt, p) {
    const g = this.game, j = this.job;
    if (!p) { this.job = null; return; }
    const moved = Math.hypot(p.x - j.px, p.y - j.py) > (j.water ? 0.6 : 0.5);
    if (keys.up || keys.down || keys.left || keys.right || keys.space || moved || p.swim || p.pose || p.boat || p.mount || p.aboard || g.scene !== j.sc || g.carry?.held || g.busy || !this.counts) { this.stop(); return; }
    j.t += dt;
    if (!p.emote && g.time - j.emoteAt > 1.6 && emoteKinds.includes('scrub') && g.social?.canEmote?.(p)) { j.emoteAt = g.time; g.social.emote(p, 'scrub'); }
    if (Math.floor(j.t / 2) !== Math.floor((j.t - dt) / 2)) { Audio.plop(); if (j.water) g.gather?.chips?.(j.x, j.y, 'water', 4, 0.4 + (j.o ? p.z || 0 : 0)); }
    if (j.t >= WASH_T) this.finish(j);
  }
  finish(j) {
    const g = this.game, b = g.body, eq = g.inv.equip;
    const soap = j.soap && !!b?.hasSoap?.();
    if (soap && !g.inv.infinite) g.inv.remove('soap', 1);
    for (const k in eq) {
      const it = eq[k];
      if (!soilable(k, it) || !(it.soil > 0)) continue;
      const v = soap ? 0 : it.soil * SOAPLESS;
      if (v > 0) it.soil = v; else delete it.soil;
    }
    // (wet now: they dry on you, and cool you meanwhile, as any wet does)
    if (b && b.counts && !b.off?.surface && b.wet < DAMP) b.wet = DAMP;
    this.stop();
    this.look();
    g.gather?.float(t(soap ? 'laundry.done_soap' : 'laundry.done'), '#a8f0ff');
    Audio.blip?.();
    g.onSave?.();
  }

  // ---------- console ----------
  // Every worn piece's soil set to n (0..100), at once
  testSet(n) {
    const eq = this.game.inv?.equip, v = Math.max(0, Math.min(100, Number(n) || 0));
    if (!eq) return 0;
    let c = 0;
    for (const k in eq) if (soilable(k, eq[k])) { if (v > 0) eq[k].soil = v; else delete eq[k].soil; c++; }
    this.look();
    return c;
  }
}
