// The calendar's festivals (PENDIENTES.md #15), by the real date in Madrid (the same days for everybody): the harvest (end of
// September), the costumes (Halloween) and the winter lights (13 December to 6 January). On a festival day it is said once
// in the feed when you come to the village, there is a show in the plaza every night (shows.js, with the festival's act),
// for the winter lights the plaza is strung with coloured bulbs (three/festive3d.js) and for the harvest the plaza and the
// village are dressed with straw bales, pumpkins, maize sheaves, garlands, a cart and apple baskets, and there is a
// pumpkin contest at its table in the evening (harvestdeco.js, three/harvest3d.js).
// Each has its own costumes (costumes.js: what the neighbours wear on its day, and what Marta and the clothes counters sell
// while it lasts, economy.js; out of the festivals, none): the costumes' festival the old ones, the winter lights the
// nativity's and the snow's, the harvest the fields' and the vineyards'.
// To look at one out of its dates: ?fiesta=harvest (or costume, lights; ?fiesta=none: none at all), or from the console
// (await import('./src/festivals.js')).forceFestival('harvest') — forceFestival(null) goes back to the calendar. Local only
import { madridMs } from './time.js';
import { opcion } from './opciones.js';

export const FESTIVALS = [
  { id: 'harvest', from: [9, 22], to: [9, 30], act: 'dance', costumes: ['costume_scarecrow', 'costume_farmer', 'costume_grape_picker'] },
  { id: 'costume', from: [10, 30], to: [11, 1], act: 'parade', costumes: ['costume_ghost', 'costume_scarecrow', 'costume_witch', 'costume_vampire', 'costume_pirate', 'costume_skeleton', 'costume_animal', 'costume_pumpkin'] },
  { id: 'lights', from: [12, 13], to: [1, 6], act: 'carols', costumes: ['costume_shepherd', 'costume_king', 'costume_angel', 'costume_snowman', 'costume_reindeer'] },
];
// The festivals a costume belongs to (ids), and the costume ids of a festival
export const feastsOfCostume = id => FESTIVALS.filter(f => f.costumes.includes(id)).map(f => f.id);
export const costumesOf = feast => FESTIVALS.find(f => f.id === feast)?.costumes || [];
const md = (m, d) => m * 100 + d;
let forced = opcion('fiesta') || null;
// (the console's and ?fiesta's: an id of FESTIVALS, 'none', or null for the calendar)
export function forceFestival(id = null) { forced = id || null; return festivalOn(); }
// Is the festival forced (a look only: no prizes, and what the game does by the calendar goes on as on any day)?
export const festivalForced = () => !!forced;
// The festival on a day (Madrid ms), or null. real: by the calendar alone, never the forced one (for what changes the game
// and must be the same for every player: the fair's days, the neighbours' show schedule)
export function festivalOn(ms = madridMs(), real = false) {
  if (forced && !real) return FESTIVALS.find(f => f.id === forced) || null;
  const D = new Date(ms), k = md(D.getUTCMonth() + 1, D.getUTCDate());
  return FESTIVALS.find(f => {
    const a = md(...f.from), b = md(...f.to);
    return a <= b ? k >= a && k <= b : k >= a || k <= b;
  }) || null;
}
