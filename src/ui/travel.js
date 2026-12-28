// Travelling at once to the other land there is, from the map («Travel», mapscreen.js; on a phone, its button): home, the three places that are
// being made (Madrigal de la Vera, Castelló, the Torre de la Sal) and every town of the land that is open. Alone or with others: only
// whoever asks goes. As /tp (commands.js), without having to know its name.
import { HAMLET_LIST } from '../world/placed.js';
import { CITY } from '../world/city.js';
import { isAway, AWAY_KM } from '../world/away.js';
import { nearX } from '../world/planet.js';
import { t } from '../i18n.js';
import { hud } from './hud.js';
import { distText } from './compass.js';

const COAST = [14.5, 2.4];   // (by the Torre de la Sal, where the world's own 0, 0 is)
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
let towns = null;
// The places one can go to: [{ id, name, x, y, home, main }], the towns by their name; find: what their name has to have in it
export function travelList(game, find = '') {
  towns ||= HAMLET_LIST.map(h => ({ id: `town:${h.key}`, name: h.name, x: h.spots[0][0], y: h.spots[0][1], big: h.rank === 0, away: isAway(h.x, h.y) })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const [hx, hy] = game.wakeSpot(), vera = towns.find(q => q.away), q = plain(find.trim());
  const all = [{ id: 'home', name: t('map.travel.home'), x: hx, y: hy, home: true, main: true }, ...(vera ? [{ ...vera, main: true }] : []), { id: 'city', name: CITY.name, x: CITY.x + 8.1, y: CITY.y + 5, main: true }, { id: 'coast', name: t('map.travel.coast'), x: COAST[0], y: COAST[1], main: true }, ...towns.filter(h => h !== vera)];
  return q ? all.filter(h => plain(h.name).includes(q)) : all;
}
// How far it is, as it is on the ball
export function travelFar(p, q) { return isAway(p.x, p.y) !== isAway(q.x, q.y) ? `${AWAY_KM} km` : distText(Math.hypot(nearX(q.x, p.x) - p.x, q.y - p.y)); }
// Why one cannot go now, or ''
export function travelWhy(game) { const p = game.player; return game.law?.jailed ? t('map.travel.jail') : !p || p.down || game.dying || game.jumping ? t('map.travel.not_now') : ''; }
export function travelTo(game, q) {
  const why = travelWhy(game);
  if (why) { hud.toast(why, 'warn'); return false; }
  if (game.vehicles?.seat) game.vehicles.getOut(true);
  if (!game.teleport(q.x, q.y, true)) return false;
  hud.toast(t('map.travel.there', { place: q.name })); game.onSave?.();
  return true;
}
