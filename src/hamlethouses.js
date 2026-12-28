// Houses for sale in the hamlets (ROADMAP «Mercado inmobiliario › Casas en otros pueblos»). In each hamlet of now (world/hamlets.js)
// one house nobody lives in is for sale: an empty one (no furniture: world/hamlets.js h.empty) or else one past those its residents
// sleep in (hamletfolk.js residentsOf). A «for sale» board stands by its door (three/hamlethouses3d.js: the inn's saleBoard, which
// anyone can put up), and its residents tell of it the first time one talks to them. The price goes by its size and by what the
// hamlet lives on (WEALTH), the same on every computer.
//   - Until it is bought it is the hamlet's: nothing of it is taken apart (explore.js livedAt asks gate: 'lived').
//   - Bought, it is yours (each player's own, saved with the game: save.hamletHouses { list: [{ k (the hamlet's key), x0, y0, x1, y1
//     (the house, x1 and y1 out), at: [x, y] (inside, by the door), sx, sy (its board), pr (what was paid), nm (the hamlet's name),
//     day }], wake (the key of the one you wake in, or null) }): you take apart, add and furnish it as at home; its bed (its own or
//     one you put) is where you wake once you sleep in it (game.wakeSpot), until you sleep anywhere else; a house on the maps.
//   - Sold back at the board for 70% of what was paid: what you left inside stays with the house.
// No tax: kept simple. Not shared with the others when playing together (each has their own deeds).
// ?casasaldea=0: no board, no offers, nothing protected, no homes in the hamlets to wake in; a save's list is kept as it is.
import { ihash } from './util.js';
import { CHUNK } from './world/gen.js';
import { nearX } from './world/planet.js';
import { inOwnHouse, inTavern } from './world/village.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { blips } from './ui/blips.js';
import { reportFault } from './faults.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';

export const HAMLET_HOUSES_ON = !apagada('casasaldea');
const PER_M2 = 86000;                 // cents a square metre (a tile) of house, before the hamlet's wealth
const WEALTH = { fishing: 1.15, farmers: 1.2, miners: 1.05, woodcutters: 0.95, shepherds: 0.9 };
const BARE = 0.85;                    // an empty house (no furniture) costs less
const RESALE = 0.7;                   // what selling it back gives, of what was paid
const REACH = 1.6, AIM = 10;          // tiles from its board: to use it without a mouse; to aim at it
const LOOK = 3, EVERY = 0.5;          // chunks round the player looked at for hamlets; seconds between looks
const MAX = 64;                       // houses one may own, at most (a save's list)
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const num = Number.isFinite;

// The house for sale of a hamlet (its plan L), or null: { key, x0, y0, x1, y1, at, sx, sy, yaw (its board's), price, bare, nm }
export function saleOf(poi, L) {
  if (!L?.homes?.length || L.town) return null;   // (the real towns' houses are their people's; one lives there in a flat: cityflats.js)
  const full = L.homes.filter(h => !h.empty), n = Math.min(3, full.length, L.work.length, 1 + Math.floor(ihash(poi.id, 51, 7177) * 3));   // (as hamletfolk.js residentsOf)
  const h = L.homes.find(o => o.empty) || full[n];
  if (!h) return null;
  const [dx0, dy0] = h.door, dx = dx0 - Math.max(h.x, Math.min(h.x + h.w, dx0)), dy = dy0 - Math.max(h.y, Math.min(h.y + h.h, dy0));
  const alongY = Math.abs(dy) >= Math.abs(dx), ox = alongY ? 0 : Math.sign(dx) || 1, oy = alongY ? Math.sign(dy) || 1 : 0;
  // (the door's tile is 1.2 in from where its people stand; a step further in, inside; the board a little to one side of it)
  const at = [dx0 - ox * 2.2, dy0 - oy * 2.2], sx = dx0 + (alongY ? 1.4 : 0), sy = dy0 + (alongY ? 0 : 1.4);
  const k = (WEALTH[L.specialty] || 1) * (0.9 + 0.2 * ihash(poi.id, 52, 7177)) * (h.empty ? BARE : 1);
  return { key: poi.key, x0: h.x, y0: h.y, x1: h.x + h.w, y1: h.y + h.h, at, sx, sy, yaw: alongY ? 0 : Math.PI / 2, price: Math.max(50000, Math.round((h.w * h.h * PER_M2 * k) / 50000) * 50000), bare: !!h.empty, w: h.w, h: h.h };
}
const inside = (r, tx, ty) => tx >= r.x0 && tx < r.x1 && ty >= r.y0 && ty < r.y1;

function readOwned(v) {
  if (!isMap(v) || typeof v.k !== 'string' || !/^-?\d{1,7},-?\d{1,7}$/.test(v.k)) return null;
  const { x0, y0, x1, y1 } = v;
  if (![x0, y0, x1, y1].every(Number.isInteger) || x1 - x0 < 2 || y1 - y0 < 2 || x1 - x0 > 40 || y1 - y0 > 40) return null;
  if (!Array.isArray(v.at) || !num(v.at[0]) || !num(v.at[1]) || !num(v.sx) || !num(v.sy)) return null;
  return { k: v.k, x0, y0, x1, y1, at: [+v.at[0], +v.at[1]], sx: +v.sx, sy: +v.sy, pr: num(v.pr) ? Math.max(0, Math.round(v.pr)) : 0, nm: typeof v.nm === 'string' ? v.nm.slice(0, 40) : '', day: num(v.day) ? v.day : 0 };
}

export class HamletHouses {
  constructor(game) { this.game = game; this.owned = new Map(); this.wake = null; this.near = []; this.lookAt = -1; this.lookCx = null; this.lookCy = null; this.aims = []; }
  get on() { return HAMLET_HOUSES_ON; }
  reset(save) {
    this.owned.clear(); this.wake = null; this.near.length = 0; this.lookAt = -1; this.cache = null;
    const s = isMap(save?.hamletHouses) ? save.hamletHouses : null;
    for (const v of Array.isArray(s?.list) ? s.list.slice(0, MAX) : []) { const r = readOwned(v); if (r) this.owned.set(r.k, r); }
    this.wake = typeof s?.wake === 'string' && this.owned.has(s.wake) ? s.wake : null;
  }
  save(out) {
    if (!this.owned.size) return;
    out.hamletHouses = { list: [...this.owned.values()].map(({ to, ...r }) => r), wake: this.wake };
  }
  // ---------- where ----------
  // The houses for sale (or yours) of the hamlets round the player, looked for twice a second: [sale]
  around() {
    const g = this.game, p = g.player, P = g.places;
    if (!this.on || !p || !P || g.scene !== g.world) { this.near.length = 0; return this.near; }
    const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    if (this.lookAt >= 0 && g.time - this.lookAt < EVERY && cx === this.lookCx && cy === this.lookCy) return this.near;
    this.lookAt = g.time; this.lookCx = cx; this.lookCy = cy; this.near.length = 0;
    for (let dy = -LOOK; dy <= LOOK; dy++) for (let dx = -LOOK; dx <= LOOK; dx++) {
      const poi = P.poi(cx + dx, cy + dy);
      if (poi?.kind !== 'aldea' || !poi.form) continue;
      const s = this.saleAt(poi);
      if (s && !this.near.includes(s)) this.near.push(s);
    }
    return this.near;
  }
  // (explore.js livedAt) A tile of a hamlet's house for sale: 'sale' (the hamlet's: not taken apart), 'own' (yours), or null
  gate(poi, tx, ty) {
    if (!this.on || poi?.kind !== 'aldea') return null;
    const o = this.owned.get(poi.key);
    if (o) return inside(o, tx, ty) ? 'own' : null;
    const s = this.saleAt(poi);
    return s && inside(s, tx, ty) ? 'sale' : null;
  }
  // The house for sale of a hamlet (worked out once), or null
  saleAt(poi) {
    const C = (this.cache ||= new Map());
    if (!C.has(poi.key)) {
      let s = null;
      try { const P = this.game.places; s = saleOf(poi, P.planOf(poi)); if (s) s.nm = P.nameOf(poi); } catch (e) { reportFault(e, 'HamletHouses.saleOf'); }
      C.set(poi.key, s);
    }
    return C.get(poi.key);
  }
  // The house of yours a tile is in, or null
  ownAt(tx, ty) { if (!this.on) return null; for (const o of this.owned.values()) if (inside(o, tx, ty)) return o; return null; }
  mine(s) { return this.owned.get(s.key) || null; }
  // ---------- waking ----------
  spot() { if (!this.on || !this.wake) return null; const o = this.owned.get(this.wake); return o ? [...o.at] : null; }
  // (game.bed) A bed of the house itself (fixed): from now on, where you come round
  bedHere(o) {
    const h = o?.tile && this.game.scene === this.game.world ? this.ownAt(o.tile[0], o.tile[1]) : null;
    if (!h) return;
    const p = this.game.player;
    if (p?.spawn?.length === 4 && !inside(h, p.spawn[2], p.spawn[3])) p.spawn = null;
    if (this.wake !== h.k) { this.wake = h.k; hud.toast(t('hhouse.wake_here'), 'good'); }
  }
  // (needs.js sleep) Slept in one of yours: you wake there; anywhere else (your main house, the inn, another home), not
  slept(o) {
    const g = this.game, p = g.player;
    if (!this.on || !p || g.scene !== g.world) return;
    const x = o?.tile ? o.tile[0] + 0.5 : p.x, y = o?.tile ? o.tile[1] + 0.5 : p.y, h = this.ownAt(Math.floor(x), Math.floor(y));
    if (h) { if (this.wake !== h.k) { this.wake = h.k; hud.toast(t('hhouse.wake_here'), 'good'); } return; }
    if (this.wake && (o?.tile || inOwnHouse(x, y) || inTavern(x, y))) this.wake = null;
  }
  // ---------- the board ----------
  signText(s) { return this.mine(s) ? t('hhouse.sign_yours') : t('hhouse.sign_sale', { n: s.price }); }
  action(s) {
    const own = this.mine(s);
    if (own && this.game.rentout?.on) return this.game.rentout.boardAction(own);   // (let it, or sell it: rentout.js)
    if (own) return { text: t('hhouse.action_yours'), run: () => { this.offerSell(own).catch(e => reportFault(e, 'HamletHouses.sell')); } };
    return { text: t('hhouse.action_buy', { n: s.price }), run: () => { this.offer(s, t('lots.sign')).catch(e => reportFault(e, 'HamletHouses.offer')); } };
  }
  boardNear(p, r) {
    let best = null, bd = r;
    for (const s of this.around()) { const d = Math.hypot(nearX(s.sx, p.x) - p.x, s.sy - p.y); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  interact(p, sc) {
    if (!this.on || sc !== this.game.world || !p) return null;
    const s = this.boardNear(p, REACH);
    return s ? this.action(s) : null;
  }
  aimables(p, sc, box) {
    if (!this.on || sc !== this.game.world || !p) return null;
    const out = this.aims;
    out.length = 0;
    for (const s of this.around()) {
      const x = nearX(s.sx, p.x);
      if (Math.hypot(x - p.x, s.sy - p.y) < AIM) out.push({ kind: 'sys', box: box(x, s.sy, 0.5, 0.5, 0, 1.7), act: () => this.action(s) });
    }
    return out;
  }
  // ---------- buying and selling ----------
  async offer(s, who) {
    const g = this.game;
    if (this.mine(s) || this.owned.size >= MAX) return;
    const ok = g.money >= s.price, T = g.loans?.offerOf('home', s.price);
    const text = [t('hhouse.offer', { w: s.w, h: s.h, name: s.nm, n: s.price }), t(s.bare ? 'hhouse.offer_bare' : 'hhouse.offer_furnished'), ok ? '' : t('lots.poor', { n: s.price }), ok || T ? '' : g.loans?.tell('home', s.price)].filter(Boolean).join(' ');
    const opts = [...(ok ? [['pay', t('lots.yes', { n: s.price })]] : []), ...(T ? [['loan', g.loans.label(T)]] : []), ['', t(ok || T ? 'npc.nilo.not_now' : 'npc.nilo.later')]];
    const pick = opts[await hud.ask(who, text, opts.map(o => o[1]))]?.[0];
    if (!pick || this.mine(s)) return;
    const L = pick === 'loan' ? g.loans.take('home', `hh ${s.key}`, t('loan.of.town', { name: s.nm || '' }), s.price) : null;
    if (g.money < s.price) { g.loans?.undo(L); return; }
    g.addMoney(-s.price);
    this.owned.set(s.key, { k: s.key, x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, at: [...s.at], sx: s.sx, sy: s.sy, pr: s.price, nm: s.nm || '', day: g.days?.realDay ?? 0 });
    Audio.unlock?.();
    hud.toast(t('hhouse.bought'), 'good'); g.loans?.done(L);
    g.onSave?.();
  }
  async offerSell(o) {
    const g = this.game, n = Math.floor(o.pr * RESALE);
    const pick = await hud.ask(t('lots.sign'), t('hhouse.sell_offer', { n }), [t('hhouse.sell_yes', { n }), t('npc.nilo.not_now')]);
    if (pick !== 0 || this.owned.get(o.k) !== o) return;
    this.owned.delete(o.k);
    if (this.wake === o.k) this.wake = null;
    const p = g.player;
    if (p?.spawn?.length === 4 && inside(o, p.spawn[2], p.spawn[3])) p.spawn = null;
    g.addMoney(g.loans ? g.loans.sold(`hh ${o.k}`, n) : n);
    Audio.coin?.();
    hud.toast(t('hhouse.sold', { n }), 'good');
    g.onSave?.();
  }
  // (hamletfolk.js talkTo) The first time one talks to a resident: the house for sale there, and the offer
  async folkTalk(poi, who) {
    if (!this.on) return;
    const s = this.saleAt(poi), own = s && this.mine(s);
    if (own) { await this.game.rentout?.folkTalk(own, who); return; }   // (yours: its tenant, or one who would rent it, rentout.js)
    if (who.toldSale) return;
    who.toldSale = true;
    if (!s) return;
    await hud.say(who.name, [t('hhouse.folk_tell', { n: s.price })], { e: who });
    await this.offer(s, who.name);
  }
  // (the console, the tests) What is for sale round here and what is yours
  list() { return { near: this.around().map(s => ({ key: s.key, x: s.sx, y: s.sy, price: s.price, bare: s.bare, yours: !!this.mine(s) })), owned: [...this.owned.values()].map(({ to, ...r }) => r), wake: this.wake }; }
}

// ---------- on the maps: your houses in the hamlets ----------
blips.source('hamletHouses', (out, { game }) => {
  const H = game.hamletHouses;
  if (!H?.on) return;
  for (const o of H.owned.values()) {
    const b = out.add('home', (o.x0 + o.x1) / 2, (o.y0 + o.y1) / 2);
    b.name = t('hhouse.map', { name: o.nm || '?' });
    b.to = (o.to ||= { x: o.at[0], y: o.at[1], kind: 'point' });
  }
});
