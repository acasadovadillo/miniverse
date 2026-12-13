// The stagecoach between the village and the hamlets (PENDIENTES.md #20). From the village board it takes you to a hamlet you
// know (places.js knownPlaces, the nearest ones), for a fare by the distance; at a hamlet, its trader also sells the ticket
// back to the village. The journey is not played: the screen goes dark and you are there (game.js teleport, cover), by the
// hamlet's trader or by the board.
import { BOARD } from './world/village.js';
import { dxOf } from './world/planet.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

const MAX = 6, BASE = 10, PER_M = 1 / 25;
export const fare = d => BASE + Math.round(d * PER_M);

export class Coach {
  constructor(game) { this.game = game; }
  stops() {
    const P = this.game.places;
    const L = (P?.knownPlaces?.() || []).filter(p => p.kind === 'aldea');
    return L.map(p => ({ p, d: Math.hypot(dxOf(p.x, BOARD.x), p.y - BOARD.y) })).sort((a, b) => a.d - b.d).slice(0, MAX);
  }
  ride(x, y, price) {
    const g = this.game;
    if (g.money < price) { Audio.error?.(); hud.toast?.(t('coach.poor', { n: price }), 'bad'); return false; }
    if (g.player?.mount || g.player?.aboard || g.vehicles?.seat) { Audio.error?.(); hud.toast?.(t('coach.mounted'), 'bad'); return false; }
    g.addMoney(-price);
    g.teleport(x, y, true);
    hud.toast?.(t('coach.arrived'), 'good');
    return true;
  }
  // (board.js) Where it goes from the village
  async board() {
    const S = this.stops(), P = this.game.places;
    if (!S.length) { await hud.say(t('coach.title'), [t('coach.none')]); return false; }
    const k = await hud.ask(t('coach.title'), t('coach.ask'), [...S.map(s => t('coach.row', { name: P.title(s.p), n: fare(s.d), km: (s.d / 1000).toFixed(1) })), t('common.back')]);
    if (k < 0 || k >= S.length) return false;
    const s = S[k], L = P.planOf?.(s.p), at = L?.trader || [s.p.x, s.p.y];
    return this.ride(at[0] + 1.5, at[1] + 1.5, fare(s.d));
  }
  // (explore.js) A hamlet's trader: the shop, or the coach back to the village
  async trader(poi, shop) {
    const d = Math.hypot(dxOf(poi.x, BOARD.x), poi.y - BOARD.y), n = fare(d);
    const k = await hud.ask(t('place.trader.name'), t('coach.trader_ask'), [t('coach.shop'), t('coach.back', { n }), t('common.close')]);
    if (k === 0) shop();
    else if (k === 1) this.ride(BOARD.x, BOARD.y + 1.6, n);
  }
}
