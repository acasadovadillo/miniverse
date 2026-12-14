// The clothes shop (ROADMAP FASE 6 «Tiendas de ropa»; ?tiendaropa=0, opciones.js: no clothes counter built, none open, no
// fitting, as before). A counter the player builds with B › Outside at a workbench (three/clothesshop3d.js: folded clothes
// on an oak counter, a rail of hanging coats and shirts, a dress form), kept by a shop assistant during shop hours
// (OPEN_HOURS): E on it opens the clothier's window (economy.js SHOPS.clothier), the garments the game has by the village
// season (coats, gloves and lined boots in the cold months, linen and straw hats in the warm ones, the everyday clothes all
// year). Every garment there (and at Marta's) can be tried on first: the fitting (ui/shop.js) shows you in 3D wearing it,
// nothing changes until you pay. Its customers stand at +z, as the gun counter's.
// Local and per player: each player's money and bag (guests keep their own saves); the counter is a piece of the world (the
// host's, as any other). A counter already built stays drawn and is taken down as usual with the switch off.
//   CLOTHES_ON, CLOTHES_COUNTER, OPEN_HOURS, clothesAction(g, o, pick) (game.js), openClothier(g)
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { apagada } from './opciones.js';

export const CLOTHES_ON = !apagada('tiendaropa');
export const CLOTHES_COUNTER = 'clothes_counter';
export const OPEN_HOURS = [9, 20];   // (a village shop's day: the assistant opens at nine and closes at eight)

export const clothierOpen = g => { const h = g.days?.hour ?? 12; return h >= OPEN_HOURS[0] && h < OPEN_HOURS[1]; };

// game.js action on a built clothes counter (null: as any other piece, with the switch off or away from the world)
export function clothesAction(g, o, pick) {
  if (!CLOTHES_ON || g.scene !== g.world) return null;
  return { text: t('clothier.counter'), run: () => openClothier(g), alt: pick };
}
export function openClothier(g) {
  if (g.law?.jailed) return false;
  if (!clothierOpen(g) && g.gamemode !== 'creative') { hud.toast(t('clothier.closed', { from: OPEN_HOURS[0], to: OPEN_HOURS[1] })); Audio.error(); return false; }
  g.onShop?.('clothier');
  return true;
}
