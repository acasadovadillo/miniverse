// A light carried in the hand (2026-12-15): the torch (antorcha), the old copper lamp (lampara) and the clay oil lamp
// (oil_lamp) give a small warm light at the hand while it is dark (three/actors.js: one light source, reused, lent one of
// the engine's six PointLights; none by day). The lamps burn oil while they give it: what is left lives on the stack as
// s.oil, ms of burning (inventory.js extraOf keeps it in chests and on the ground). When it runs dry a bottle of lamp oil
// from the pack is poured in, a bottle's worth as a placed oil lamp (items.js FIRE_MS); with none, it goes dark. A torch just
// burns. The other players see it: live.js sends hl (handLit) with what is in the hand. Old saves: a lamp without s.oil is an empty one, filled from the first bottle.
import { ITEMS, FIRE_MS } from './items.js';
import { t } from './i18n.js';

export const HAND_LIGHT = {
  antorcha: { intensity: 3, range: 8, color: '#ffa850' },
  lampara: { intensity: 2.2, range: 6.5, color: '#ffc070' },
  oil_lamp: { intensity: 1.6, range: 5, color: '#ffb860' },
};
const OIL = 'lamp_oil', TANK = FIRE_MS.oil_lamp;
let lit = false;     // (whether it gave light the last time it was asked)
let warned = null;   // (the stack told it has no oil: once, not every frame)

// Pour a bottle into the lamp s (the one in hand, or an empty one in the inventory window: ui/inventory.js); false if there is none
export function pour(game, s) {
  const inv = game.inv;
  if (!(inv.count(OIL) > 0)) {
    if (warned !== s) { warned = s; game.gather?.float(t('handlamp.no_oil', { item: ITEMS[s.id].name }), '#ffb0a0'); }
    return false;
  }
  inv.remove(OIL, 1); s.oil = TANK; warned = null;
  game.gather?.float(t('handlamp.filled', { item: ITEMS[s.id].name, h: Math.round(TANK / 36e5) }), '#ffe0a0');
  return true;
}

// The light of what is in the hand now (HAND_LIGHT's), or null: not a light, daylight, or a lamp out of oil. dark: it is
// dark enough to light it; dt: seconds since the last frame, burnt off the lamp's oil
export function handLight(game, dark, dt) { const L = lightOf(game, dark, dt); lit = !!L; return L; }
export const handLit = () => lit;
function lightOf(game, dark, dt) {
  const s = game.inv?.held, L = s && HAND_LIGHT[s.id];
  if (!L || !dark) return null;
  if (s.id === 'antorcha') return L;
  if (!(s.oil > 0) && !pour(game, s)) return null;
  s.oil = Math.max(0, s.oil - dt * 1000);
  return L;
}
