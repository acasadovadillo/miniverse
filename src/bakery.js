// The village bakery (2026-12-14; ?panaderia=0, opciones.js: no bakery, no baker, no bread oven to build, as before).
// A sited building of the village (world/village.js SITES.bakery, world/blueprints.js bakeryBlueprint), east of the square
// beyond the pond: the shop in front with its brick bread oven, two shelves of loaves, the counter and a lamp; behind, the room
// of Tomasa, the baker (neighbors.js), who bakes before dawn (routines.js @bake), sells at the counter from 7 to 14 (@counter,
// economy.js SHOPS.baker) and rests in the afternoon. E on the counter while she is behind it opens her window; the oven is a
// station like any other (crafting.js): bread from flour, rolls and a sponge cake. Anyone can build one (B › Stations, at the
// mason's table) and the shelf of loaves (B › Business, its plan at her counter).
// The oven's fire (embers, glow, light, smoke) only while it is hot: the bakery's from BAKE_FROM to BAKE_TO (Tomasa bakes before
// dawn and the bricks keep the heat through the morning), and any bread oven for WARM_MS after somebody bakes in it
// (crafting.js). Kept in memory: a game loaded later finds its ovens cold, as they would be.
//   BAKERY_ON, BAKER, bakeryAction(g, o, pick) (game.js), ovenCold(g, tx, ty) (world/scenes.js through world.ovenCold),
//   bakedIn(g, o) (crafting.js)
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { apagada } from './opciones.js';
import { inBakery } from './world/village.js';
import { CHUNK } from './world/gen.js';
import { wrapIndex } from './world/planet.js';

export const BAKERY_ON = !apagada('panaderia');
export const BAKER = 'tomasa';
const BAKE_FROM = 4.5, BAKE_TO = 10;   // hours: the bakery's oven is hot
const WARM_MS = 30 * 60e3;             // a bread oven stays hot this long after one bakes in it (real time, as the fires: items.js FIRE_MS)
const warm = new Map();                // "tx,ty" → until when (Date.now) it is hot

// Is the bread oven at this tile cold now? (no fire drawn in it: world/scenes.js)
export function ovenCold(g, tx, ty) {
  const until = warm.get(`${tx},${ty}`);
  if (until !== undefined) { if (until > Date.now()) return false; warm.delete(`${tx},${ty}`); }
  if (!inBakery(tx + 0.5, ty + 0.5) || g.deaths?.gone?.(BAKER)) return true;
  const h = g.days?.hour ?? 12;
  return !(h >= BAKE_FROM && h < BAKE_TO);
}
// Somebody has just baked in this oven: hot for a while, drawn so at once
export function bakedIn(g, o) {
  const w = g.world;
  if (!BAKERY_ON || !o?.tile || !w || o.placed !== 'bread_oven') return;
  const [tx, ty] = o.tile, cx = wrapIndex(Math.floor(tx / CHUNK), CHUNK);
  warm.set(`${tx},${ty}`, Date.now() + WARM_MS);
  w.merged?.delete(`${cx},${Math.floor(ty / CHUNK)}`); w.touches++;
}

// game.js action on the bakery's counter (a kitchen counter of the village inside the bakery); null: as any other piece
export function bakeryAction(g, o, pick) {
  if (!BAKERY_ON || g.scene !== g.world || !o.fixed || !inBakery(o.x, o.y)) return null;
  return { text: t('bakery.counter'), run: () => openBakery(g), alt: pick };
}
export function openBakery(g) {
  const N = g.neighbors;
  if (g.law?.jailed || !N) return false;
  if (!N.isOpen(BAKER) && g.gamemode !== 'creative') { hud.toast(N.awayText(BAKER) || t('bakery.closed')); Audio.error(); return false; }
  g.onShop?.('baker');
  return true;
}
