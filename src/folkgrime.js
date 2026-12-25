// What the day leaves on the neighbours (neighbors.js), drawn with the player's overlay (three/grime.js, through actors.js
// surfaceOf: the neighbour's e.grime and its change key e.bdk). Only looks: nothing else reads it, nothing is saved or sent
// (every game works it out the same way from the weather it shares).
//   - Their trade's own (TRADE): the smith's sooty apron and dusty arms, the market gardener's earth, the fisher's muddy
//     boots from the bank. Always on them: their working clothes. Not on Low (Settings › Character quality 'performance',
//     the Low preset's): there the overlay's noise would run on their skin and clothes every frame for a look nobody misses,
//     so they are clean as before but for the mud below, which comes and goes with the wet.
//   - Mud on the boots and the hems: walking out in the rain, or on soil still wet after it (puddles.js W over WET_SOIL), it
//     climbs to MUD_MOST, wet (mud.js: dark and glossy); after that it dries to a pale dust and wears off slowly, faster once
//     they are home.
//   stepFolkGrime(n, dt, soaked)  one neighbour, every STEP s or so (neighbors.js): n.grime and, when what shows changed, n.bdk
import { mudWet } from './mud.js';
import { packBd } from './body.js';
import { Settings } from './settings.js';

// (0..1, as body.surface(): dirt on the arms and knees, mud at the feet, cloth the clothes' own dirt)
export const TRADE = {
  bruno: { dirt: 0.35, mud: 0.08, cloth: 0.4 },
  rosa: { dirt: 0.12, mud: 0.14, cloth: 0.16 },
  lia: { dirt: 0.06, mud: 0.24, cloth: 0.14 },
  ramiro: { mud: 0.06, cloth: 0.08 },
};
const MUD_MOST = 0.45, MUD_GAIN = 0.02, MUD_OFF = 0.0006, MUD_OFF_HOME = 0.004;   // per second
const NONE = {};
const q = v => Math.round(v * 15);
export function stepFolkGrime(n, dt, soaked, now = Date.now()) {
  const base = (Settings.v.people !== 'performance' && TRADE[n.id]) || NONE;   // (on Low, none: above)
  let m = n.mudW || 0;
  if (!n.hidden && soaked && (n.vx || n.vy)) { m = Math.min(MUD_MOST, m + MUD_GAIN * dt); n.mudAt = now; }
  else if (m > 0) m = Math.max(0, m - (n.hidden ? MUD_OFF_HOME : MUD_OFF) * dt);
  if (soaked && !n.hidden && m > 0) n.mudAt = now;   // (standing in the rain: still wet)
  n.mudW = m;
  const mud = Math.max(base.mud || 0, m), wet = mud > 0 ? mudWet(n.mudAt || 0, now) : 0;
  if (!(base.dirt || base.cloth || mud > 0.01)) { if (n.grime) { n.grime = null; n.bdk = 0; } return; }
  const s = n.grime || (n.grime = { dirt: 0, mud: 0, mudWet: 0, wet: 0, wetLegs: 0, snow: 0, blood: 0, shiver: 0, sweat: 0, cloth: 0 });
  s.dirt = base.dirt || 0; s.mud = mud; s.mudWet = wet; s.cloth = base.cloth || 0;
  // (the key actors.js compares to write the uniforms again: what the overlay would show differently, in steps of 1/15)
  const key = packBd(s) * 16 * 16 + q(wet) * 16 + q(s.cloth) + 1;
  if (key !== n.bdk) n.bdk = key;
}
