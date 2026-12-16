// Which world a saved game, or a shared world, is of (world/planet.js WORLD). Every save says it (save.world), and so do the shared world
// (planet.world, live.js worldOf) and each player in the greeting (w, live.js hi). What says nothing is of the world there was before the
// Earth: the same numbers are other places there, so nothing of it can be opened here, only refused, and left as it is.
import { WORLD } from './world/planet.js';

export const BEFORE = 'miniverse-1';   // the world before the Earth (its generator is in the history: src/world/biomes.js up to 2026-12-16.5)
export const worldOfSave = save => save?.world || BEFORE;
export const worldOfShared = world => world?.planet?.world || BEFORE;
const ours = v => v === WORLD;
// Can this game be opened? { save, deltas } (deltas: a Map) as it has to be opened, or null if it is of a world that cannot be brought here.
// CONVERSION GOES HERE: whoever brings the games of the world before to the Earth gives back here a new { save, deltas } made from the old one,
// with save.world = WORLD, and never writes on the old one. (For a shared world, openShared, the same with { deltas, shared, planet })
export function openSave(save, deltas) { return ours(worldOfSave(save)) ? { save, deltas } : null; }
export function openShared(world) { return ours(worldOfShared(world)) ? world : null; }
// A shared world with nothing in it yet is of no world: it can be begun
export const emptyShared = world => !world || (!world.planet && ![...(world.deltas || [])].length && !Object.keys(world.shared || {}).length);
