// A phone's buttons of the moment (the user, 2026-12-27: «if I come near somebody I cannot hit them, there is no button for the
// bare fists»): what each key and the click would do right now with what is in front of you and what you hold, so that the
// column (mobile.js touchContext) offers all that a keyboard and a mouse can. Worked out by game.js render, only on a phone.
//   touchNeeds(game, hint, hk, click) → { use, E, K, R, Q, G, V, car, engine, jump, crouch }
//     use: the click's word, or null (not needed); K R Q G V: that key's word, or null; car: 0 on foot, 1 a passenger, 2 the
//     driver; E, jump, crouch: what E, Space and Shift say now (i18n keys); engine: K is the engine's key, not a kick
import { ITEMS } from './items.js';
import { isHandLight } from './handlamp.js';
import { t } from './i18n.js';

const NEAR = 2.2, EVERY = 5;   // m: a creature a kick or a blow is offered at; frames between two looks round for somebody to hit
const OPENS = new Set(['paper_map', 'phone', 'compass_north', 'mapa_vacio']);   // (a click opens or reads them: no hint says so)
const N = { use: null, E: 'touch.e', K: null, R: null, Q: null, G: null, V: null, car: 0, jump: 'touch.jump', crouch: 'touch.shift' };
let foe = null, kick = null, foeAt = -99;

export function touchNeeds(g, hint, hk, click) {
  const p = g.player, S = g.vehicles?.seat, held = g.inv?.held, def = held && ITEMS[held.id], G = g.gather;
  N.use = click ? t('gui.touch.use') : null; N.K = N.R = N.Q = N.G = N.V = null;
  N.car = S ? (S.seat === 0 ? 2 : 1) : 0;
  N.E = S || p.mount || p.aboard || p.boat ? 'vehicle.get_out' : 'touch.e'; N.engine = !!S;
  N.jump = S ? 'touch.brake' : p.swim ? 'touch.up' : 'touch.jump'; N.crouch = p.swim ? 'touch.dive' : 'touch.shift';
  // (a hint that names a key of its own: Q puts the log down, R changes the bait, G is the passenger's)
  if (hk) for (const [k, s] of [[hk.key, hk.text], [hk.key2, hk.text2], [hk.key3, hk.text3]]) if (k && k in N && k.length === 1) N[k] = s || t('gui.touch.use');
  // (building: the piece in the hand turned and resized; the bar has the rest)
  if (g.build.on) { N.use = click ? t('touch.put') : null; N.R ||= t('touch.turn'); if (G?.sizable?.()) N.V = t('touch.v'); }
  const foot = !S && !p.mount && !p.boat && !p.aboard && !p.swim && !p.down && !p.pose && !g.build.on && !g.busy && g.mode === 'play' && g.gamemode !== 'spectator';
  if (!foot) { foe = kick = null; return N; }
  if (def?.gun) { N.use = t('touch.shoot'); N.R ||= t('touch.reload'); }
  else if (def?.bow) N.use = t('touch.draw');
  else if (def?.weapon) N.use = t('touch.hit');
  else if (held && (OPENS.has(held.id) || isHandLight(held.id))) N.use ||= t('gui.touch.use');
  if (def?.place && (G?.target?.free || G?.target?.ok)) N.R ||= t('touch.turn');
  if (G?.sizable?.()) N.V = t('touch.v');
  // Somebody a fist reaches, or a creature: the blow and the kick
  if (g.frameNo - foeAt >= EVERY || g.frameNo < foeAt) { foeAt = g.frameNo; foe = kick = null; if (!g.carry?.held) { foe = (g.combat?.monsters?.length && g.combat.inFront(p, NEAR)) || g.brawl?.foe?.() || null; kick = foe || g.brawl?.foe?.(true) || null; } }
  if (foe && !def?.gun && !def?.bow) N.use = t('touch.hit');
  if (kick) N.K = t('touch.kick');
  return N;
}
