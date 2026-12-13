// The calendar's festivals (PENDIENTES.md #15), by the real date in Madrid (the same days for everybody): the harvest (end of
// September), the costumes (Halloween) and the winter lights (13 December to 6 January). On a festival day it is said once
// in the feed when you come to the village, there is a show in the plaza every night (shows.js, with the festival's act),
// and for the winter lights the plaza is strung with coloured bulbs (three/festive3d.js).
import { madridMs } from './time.js';

export const FESTIVALS = [
  { id: 'harvest', from: [9, 22], to: [9, 30], act: 'dance' },
  { id: 'costume', from: [10, 30], to: [11, 1], act: 'parade' },
  { id: 'lights', from: [12, 13], to: [1, 6], act: 'carols' },
];
const md = (m, d) => m * 100 + d;
// The festival on a day (Madrid ms), or null
export function festivalOn(ms = madridMs()) {
  const D = new Date(ms), k = md(D.getUTCMonth() + 1, D.getUTCDate());
  return FESTIVALS.find(f => {
    const a = md(...f.from), b = md(...f.to);
    return a <= b ? k >= a && k <= b : k >= a || k <= b;
  }) || null;
}
