// ROADMAP «Durabilidad > Herramientas»: a worn tool works worse and looks it (?herramientagastada=0: a tool works and looks
// the same down to its last use, and no wear word is shown, as before).
// - Stage by the uses left (dur / def.dur): new, used, worn (under half: each blow a little slower), about to break (under
//   a fifth: slower still, a blow now and then glances off doing nothing, and what is felled or mined gives one less).
//   Mending it at the anvil (crafting.js repair, merge) puts the uses back, and with them the stage: as new.
// - Only the iron tools that wear (def.tool with dur, tier above 1): the level-1 rod and insect net, weapons and armour as
//   before. Nothing is saved: the stage is read from dur, which old saves already carry.
// - Drawn on the tool in the hand (three/actors.js wearLook): darker, rusting iron and, from worn on, a chip out of the edge.
import { ITEMS } from './items.js';
import { apagada } from './opciones.js';
import { t } from './i18n.js';

const WORDS = ['new', 'used', 'worn', 'breaking'];
const SLOW = [1, 1, 1.15, 1.3];   // (the blow's cooldown, and so its gesture: gather.js use)
export const SLIP_P = 0.15;        // (about to break: the chance a blow glances off)

// 0 new, 1 used, 2 worn, 3 about to break; -1: not a tool that wears this way (or the switch off)
export function wearStage(s) {
  const def = s && ITEMS[s.id];
  if (!def?.tool || !def.dur || (def.tier || 1) <= 1 || apagada('herramientagastada')) return -1;
  const k = (s.dur ?? def.dur) / def.dur;
  return k >= 0.9 ? 0 : k >= 0.5 ? 1 : k >= 0.2 ? 2 : 3;
}
// How much longer a blow with it takes (1: as new)
export const slowOf = s => { const w = wearStage(s); return w > 1 ? SLOW[w] : 1; };
// This blow glances off (about to break, now and then)
export const slips = s => wearStage(s) === 3 && Math.random() < SLIP_P;
// What it fells or mines gives one less of each thing (never below one)
export const poorYield = s => wearStage(s) === 3;
// The word for the tooltip, the hotbar's name and the wheel ('' when it does not apply)
export const wearWord = s => { const w = wearStage(s); return w < 0 ? '' : t('toolworn.' + WORDS[w]); };
