// The tattooist: Inés, who draws maps, at her place in the tavern (neighbors.js service 'tattoo'); and yourself, with a kit and
// ink, on a chair of your own (tattoo_chair) or, for a small trade without any licence, a traveller of the roads who wants one
// (travellers.js). The window is the creator's once more, with a live preview (ui/menus.js onMirror('tattoo'), its rows in
// ui/tattoorows.js). What a tattoo is and how the look keeps it: tattoos.js; how it is drawn: three/mh/ink.js.
//
//   tattooPrice(x, factor), removePrice(x, factor)   coins, by the skin it covers; colour, a quarter more; taking one off, half
//                         as much again as making it. factor: the reputation's, 0 in creative
//   canTattoo(game)       there is a body to draw it on (the new creator's), and nothing else under way
//   openTattooist(game)   the talk's option: sits you by her, if there is a free seat, and opens the window
//   Tattooist (game.tattoo): begin({ add, drop, self }) starts the session: it lasts a while, seated; getting up stops it and
//                         nothing is paid nor drawn; at its end it is paid, drawn, and sore for two days (wounds.js 'tattoo').
//                         busy; save, reset, update(dt); offer(e), poke(T, e): the travellers
// ?tatuajes=0: none of it can be done nor is drawn (the look keeps the ones already worn)
import { PLACES, BANDS, DESIGNS, INK_IDS, STAGE, cleanInk, inkOf, withInk, spotOf } from './tattoos.js';
import { packMh, mhOf, MH_ON } from './three/mh/folk.js';
import { nearX } from './world/planet.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { apagada } from './opciones.js';
import { t } from './i18n.js';

export const TATTOO_ON = !apagada('tatuajes');
export const KIT = 'tattoo_kit', INK = 'tattoo_ink';
export const SETUP = 5000, PER_CM2 = 250, COLOUR_K = 1.25, REMOVE_K = 1.5;
const DAY = 86400000, HEAL = 2 * DAY, SETTLE = 120 * DAY;   // (real days, as everything on the body)
const CHECK = 30;                           // s between two looks at how they heal
const TRADE_DAY = 3;                        // travellers you may tattoo in a day
const SEATS = new Set(['silla', 'taburete', 'barber_chair']);

// The skin it covers, cm² (a band, the strip round the limb)
export const areaOf = x => { const h = PLACES[x.place].half * 2 * (x.size / 100) * 100; return BANDS.has(x.design) ? h * 0.5 * 26 : h * h; };
const whole = (n, factor) => (factor > 0 ? Math.max(500, Math.round((n * factor) / 500) * 500) : 0);
export const tattooPrice = (x, factor = 1) => whole((SETUP + areaOf(x) * PER_CM2) * (x.ink === 'k' ? 1 : COLOUR_K), factor);
export const removePrice = (x, factor = 1) => whole((SETUP + areaOf(x) * PER_CM2) * REMOVE_K, factor);
export const secondsOf = x => Math.round(Math.min(30, 8 + areaOf(x) / 12));
export const inkUses = x => (areaOf(x) > 120 ? 2 : 1);      // (pots of ink, doing it yourself)
export const tattooFactor = game => (game.gamemode === 'creative' ? 0 : game.rep?.buyFactor() ?? 1);
export const canTattoo = game => TATTOO_ON && MH_ON && !!game.player?.look?.mh && !game.player.look.mh.kid && !game.tattoo?.busy;
export const hasKit = game => game.gamemode === 'creative' || ((game.inv?.count(KIT) || 0) > 0 && (game.inv?.count(INK) || 0) > 0);

// A free seat by her, or the barber's chair, or null (then you stand)
function seatBy(game, n) {
  const p = game.player, w = game.world;
  if (!p || !n || game.scene !== w) return null;
  let best = null, bd = 2.6;
  for (const o of w.placedNear?.(n.x, n.y, 4) || []) {
    if (!SEATS.has(o.placed)) continue;
    const d = Math.hypot(nearX(o.x, n.x) - n.x, o.y - n.y);
    const taken = q => Math.hypot(nearX(q.x, o.x) - o.x, q.y - o.y) < 0.5;
    if (d < 0.5 || d > bd || game.neighbors?.people.some(q => !q.hidden && taken(q)) || game.live?.others?.some(q => q.sc === 'world' && q.entity?.pose && taken(q.entity))) continue;
    best = o; bd = d;
  }
  return best;
}
export function openTattooist(game) {
  const p = game.player;
  if (!canTattoo(game) || typeof game.onMirror !== 'function') return false;
  const o = !game.carry?.held && !p.mount && !p.boat && !p.aboard ? seatBy(game, game.neighbors?.people.find(q => q.def.service === 'tattoo')) : null;
  let sat = false;
  if (o) { if (p.pose) game.rest.stand(); game.rest.sit(o); sat = p.pose?.kind === 'sit'; }
  if (game.onMirror('tattoo') === false) { if (sat) game.rest.stand(); return false; }
  return true;
}
// Your own chair (game.js placedAction): sat in it, the window, if you have a kit and ink
export function openOwnChair(game, o) {
  if (game.carry?.refuse()) return;
  game.rest.sit(o);
  if (!canTattoo(game) || game.player.pose?.kind !== 'sit') return;
  if (!hasKit(game)) { hud.toast(t('tattoo.need_kit')); return; }
  game.onMirror?.('tattoo-self');
}

export class Tattooist {
  constructor(game) { this.game = game; this.reset(); }
  reset(save) {
    const s = save?.tattoo;
    this.at = {}; this.job = null; this.next = 0; this.day = Number(s?.day) || 0; this.done = Number(s?.done) || 0;   // (at: when each was done, by its place)
    for (const [k, v] of Object.entries(s?.at || {})) if (Number.isFinite(v)) this.at[k] = v;
  }
  save(out) { if (Object.keys(this.at).length || this.done) out.tattoo = { at: { ...this.at }, day: this.day, done: this.done }; }
  get busy() { return !!this.job; }
  // add: a tattoo to make; drop: the place of one to take off ('forearm.l'); self: by yourself, with your kit. '' or why not
  begin({ add = null, drop = null, self = false }) {
    const g = this.game, p = g.player, list = inkOf(p?.look), x = add && cleanInk({ ...add, stage: STAGE.fresh }), old = drop && list.find(q => spotOf(q) === drop);
    if (!canTattoo(g) || (!x && !old)) return 'no';
    if (x && list.some(q => spotOf(q) === spotOf(x))) return 'taken';
    if (self && (!x || !PLACES[x.place].self)) return 'reach';
    const price = self ? 0 : x ? tattooPrice(x, tattooFactor(g)) : removePrice(old, tattooFactor(g)), free = g.gamemode === 'creative';
    if (g.money < price) return 'poor';
    if (self && !free && (!g.inv.count(KIT) || g.inv.count(INK) < inkUses(x))) return 'ink';
    const T = free ? 2 : secondsOf(x || old);
    this.job = { x, drop: old ? drop : null, self, price, T, t: 0, beat: 0, sat: p.pose?.kind === 'sit', px: p.x, py: p.y, zone: (x || old).place, side: (x || old).side };
    hud.toast(t(self ? 'tattoo.start.self' : x ? 'tattoo.start' : 'tattoo.start.off', { n: T }));
    return '';
  }
  stop(key = 'tattoo.stopped') { if (!this.job) return; this.job = null; hud.toast(t(key), 'warn'); }
  update(dt) {
    const g = this.game, p = g.player, J = this.job;
    if (!p) return;
    if (J) {
      // (up from the seat, or gone: it stays undone and unpaid)
      if (p.dead || (J.sat ? p.pose?.kind !== 'sit' : Math.hypot(nearX(p.x, J.px) - J.px, p.y - J.py) > 0.6)) { this.stop(); return; }
      J.t += dt;
      if (J.t - J.beat > 1.6) { J.beat = J.t; Audio.ui?.('tick'); }
      if (J.t >= J.T) { this.job = null; this.finish(J); }
      return;
    }
    if ((this.next -= dt) > 0) return;
    this.next = CHECK;
    this.heal();
  }
  finish(J) {
    const g = this.game, p = g.player, free = g.gamemode === 'creative';
    if (g.money < J.price || (J.self && !free && g.inv.count(INK) < inkUses(J.x))) { this.stop(J.self ? 'tattoo.no_ink' : 'tattoo.poor'); return; }
    if (J.price) g.addMoney(-J.price);
    if (J.self && !free) g.inv.remove(INK, inkUses(J.x));
    const list = inkOf(p.look).filter(x => spotOf(x) !== J.drop);
    if (J.drop) delete this.at[J.drop];
    if (J.x) { list.push(J.x); this.at[spotOf(J.x)] = Date.now(); }
    this.wear(list);
    // (sore for two days, and no more: it neither bleeds nor takes dirt; none in creative, nor with the wounds off)
    const W = g.combat?.wounds;
    if (W && !W.off && !free) {
      const z = PLACES[J.zone].zone, zone = z === 'torso' || z === 'neck' ? z : `${z}_${J.side}`, same = W.list.find(w => w.k === 'tattoo' && w.z === zone);
      if (same) { same.s = 1; same.t = Date.now() / 1000; } else W.list.push({ z: zone, k: 'tattoo', s: 1, b: 0, t: Date.now() / 1000, g: 0 });
      g.combat.sync?.();
    }
    Audio.craft();
    hud.toast(t(J.x ? 'tattoo.done' : 'tattoo.done.off'));
  }
  // The list onto the player's look; the portraits and the other players get it as any change of look (barber.js)
  wear(list) {
    const g = this.game, p = g.player, L = withInk(p.look, list);
    p.look = { ...L, mh: packMh(L.mh) };
    if (hud.faces[p.name]) hud.faces = { ...hud.faces, [p.name]: p.look };
    g.inv.changed();
  }
  // Two days red, then healed; and after some months the ink has settled: softer and a little greyer
  heal() {
    const list = inkOf(this.game.player?.look), now = Date.now();
    let some = false;
    const out = list.map(x => {
      const k = spotOf(x);
      if (x.stage === STAGE.settled) return x;
      const at = (this.at[k] ||= x.stage === STAGE.fresh ? now : now - HEAL), age = now - at, stage = age > SETTLE ? STAGE.settled : age > HEAL ? STAGE.healed : x.stage;
      if (stage === x.stage) return x;
      some = true;
      return { ...x, stage };
    });
    if (some) this.wear(out);
  }

  // ---------- the small trade: a traveller who wants one ----------
  // (a grown-up of the roads, once each, with your kit and ink on you: no licence, no chair, a design of theirs on the back of the hand, which their sleeves leave in sight)
  today() { const d = this.game.days?.realDay ?? Math.floor(Date.now() / DAY); if (d !== this.day) { this.day = d; this.done = 0; } return this.done; }
  offer(e) {
    const g = this.game;
    if (!TATTOO_ON || e.inked || this.today() >= TRADE_DAY || !(g.inv?.count(KIT) > 0) || !(g.inv.count(INK) > 0)) return null;
    const r = k => ((e.slot?.seed ?? 0.5) * (k * 97 + 13)) % 1, design = DESIGNS.filter(d => !BANDS.has(d))[Math.floor(r(1) * (DESIGNS.length - BANDS.size))];
    const x = cleanInk({ design, place: 'hand', side: r(2) < 0.5 ? 'l' : 'r', size: 100 + Math.round(r(3) * 4) * 10, turn: 0, ink: r(4) < 0.75 ? 'k' : INK_IDS[1 + Math.floor(r(5) * 4)], stage: STAGE.fresh });
    return { x, price: Math.round(tattooPrice(x) * 0.6 / 500) * 500 };
  }
  // True when it is done: paid, the ink spent, and theirs to show
  poke(e) {
    const g = this.game, o = this.offer(e);
    if (!o) return false;
    g.inv.remove(INK, 1); g.addMoney(o.price); this.done++;
    e.inked = true;
    if (MH_ON && e.look) e.look = withInk({ ...e.look, mh: mhOf(e.look) }, [o.x]);
    Audio.craft();
    return true;
  }
}
