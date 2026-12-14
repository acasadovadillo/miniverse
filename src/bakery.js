// The village bakery (2026-12-14; ?panaderia=0, opciones.js: no bakery, no baker, no bread oven to build, as before).
// A sited building of the village (world/village.js SITES.bakery, world/blueprints.js bakeryBlueprint), east of the square
// beyond the pond: the shop in front with its brick bread oven, two shelves of loaves, the counter and a lamp; behind, the room
// of Tomasa, the baker (neighbors.js), who bakes before dawn (routines.js @bake), sells at the counter from 7 to 14 (@counter,
// economy.js SHOPS.baker) and rests in the afternoon. E on the counter while she is behind it opens her window; the oven is a
// station like any other (crafting.js): bread from flour, rolls and a sponge cake. Anyone can build one (B › Stations, at the
// mason's table) and the shelf of loaves (B › Business, its plan at her counter).
//   BAKERY_ON, BAKER, bakeryAction(g, o, pick) (game.js)
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { apagada } from './opciones.js';
import { inBakery } from './world/village.js';

export const BAKERY_ON = !apagada('panaderia');
export const BAKER = 'tomasa';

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
