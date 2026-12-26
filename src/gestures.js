// The gestures of what is used in the hand (three/actors.js GESTURES draws them): which one each thing plays, how long it
// lasts and the moment of it when the tool lands. No three here: gather.js times the blow's effect with it (plan U1), and
// whatever has no screen may read it too
import { ITEMS } from './items.js';

// How long each one lasts, in seconds, when nothing shortens it
// (golpe, cavar, palear, mow and chop: the big tools', both hands on them, three/toolpose3d.js)
export const GESTURE_DUR = { golpe: 0.85, cavar: 0.8, palear: 0.9, mow: 0.85, barrer: 0.4, tajo: 0.36, regar: 0.7, lanzar: 0.6, nail: 0.55, mano: 0.3, chop: 0.85, saw: 0.55, trowel: 0.55, tie: 0.55, fit: 0.55, anvil: 0.6, arrange: 0.95, polish: 0.85, mend: 0.9, paint: 0.7 };
// The moment (0 to 1) the tool reaches what it hits: the lowest point of the pick's swing and of the axe's on a log on the
// ground (golpe), the shovel's (measured on the bodies: docs/pruebas-arte/t10/golpes.js), the axe's blade biting into the
// trunk (chop) and the hoe's into the ground ahead (cavar: docs/pruebas-arte/t10/a-reach.js), the scythe across the middle
// of its sweep, the hand at its farthest, the water pouring
export const HIT_K = { golpe: 0.62, cavar: 0.6, palear: 0.54, mow: 0.5, barrer: 0.5, tajo: 0.55, regar: 0.3, lanzar: 0.55, nail: 0.55, mano: 0.45, chop: 0.6, saw: 0.55, trowel: 0.55, tie: 0.55, fit: 0.55, anvil: 0.55, arrange: 0.55, polish: 0.5, mend: 0.55, paint: 0.5 };
// (the trades' at their posts, three/trades3d.js: the hammer on the anvil, goods set on a counter, a mug rubbed, a line pulled,
// a dab of paint)
// (the building site's, by the piece: plans.js siteGesture. They land as the hammer does, IMPACT)

// Which gesture a thing in the hand plays (none: the empty hand's)
export function gestureOf(id) {
  const d = id && ITEMS[id];
  if (!d) return 'mano';
  if (d.weapon) return 'tajo';
  return { hacha: 'chop', pico: 'golpe', azada: 'cavar', pala: 'palear', guadana: 'mow', red: 'barrer', regadera: 'regar', cana: 'lanzar', hammer: 'nail' }[d.tool] || 'golpe';
}
// How long one blow of it lasts: as long as it takes to be able to strike again (cooldown), so blows held down chain, but
// never under 0.22 s nor over its own length
export const gestureDur = (kind, cooldown = 0) => (cooldown > 0 ? Math.max(0.22, Math.min(GESTURE_DUR[kind], cooldown)) : GESTURE_DUR[kind]);
