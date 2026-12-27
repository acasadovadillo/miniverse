// The city's shops one walks into from the street, with no loading: their hours, what they sell, who serves, and which ones are open to
// the player now. Of the thousands there are only those by the player are real: their front is taken away from the house (the walls'
// lid, city.js; the picture, three/city3d.js cOpen) and drawn with its window, its door and what is inside (cityrooms.js,
// three/cityrooms3d.js). What they sell is what there is in the game.
import { CITY } from './world/city.js';
import { CHUNK } from './world/gen.js';
import { dxOf, nearX } from './world/planet.js';
import { bounds, obb } from './world/fit.js';
import { KINDS, PORTAL } from './citylook.js';
import { CityFlats } from './cityflats.js';
import { at, yawOf, doorSpan, roomOf } from './cityrooms.js';
import { SHOPS } from './economy.js';
import { BUYS } from './bizrules.js';
import { Person } from './entities.js';
import { ihash } from './util.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { t, tList } from './i18n.js';

// ---------- what they sell ----------
const ids = (...l) => l.map(e => (typeof e === 'string' ? { id: e } : e)), of = (shop, but = []) => (SHOPS[shop]?.stock || []).filter(e => e.id && !but.includes(e.id));
const HOURS = { bakery: [[8, 14.5], [17, 20.5]], cafe: [[7.5, 23]], chemist: [[9, 21]], tattoo: [[10.5, 14], [16.5, 21]] }, USUAL = [[9, 14], [17, 20.5]];
const FEET = new Set(['botas', 'lined_boots', 'trainers', 'calcetines', 'wool_socks']);
const STOCK = {
  clothes: () => of('clothier').filter(e => !FEET.has(e.id)),
  bakery: () => of('baker'),
  books: () => ids({ id: 'paper_map', price: 60 }, 'mapa_vacio', 'cuadro_valle', 'cuadro_mar', 'cuadro_flores', 'cuadro_noche', 'dice', 'tile_box'),
  chemist: () => [...of('pharmacy'), ...ids({ id: 'soap', price: 25 }, { id: 'chamomile', price: 8 }, { id: 'mint', price: 8 }, { id: 'willow_bark', price: 8 })],
  cellar: () => ids({ id: 'sidra', price: 40 }, { id: 'cerveza', price: 50 }, { id: 'hidromiel', price: 90 }, { id: 'apple_juice', price: 35 }, 'barril', 'frasco'),
  fruit: () => ids({ id: 'manzana', price: 30 }, 'pear', 'cherry', 'coco', 'tomate', 'zanahoria', 'potato', 'garlic', 'cabbage', 'broad_bean', 'fresa', 'calabaza', 'maiz', 'pinones', 'miel', 'huevo'),
  shoes: () => of('clothier').filter(e => FEET.has(e.id)),
  optician: () => ids('brujula', { id: 'lampara', price: 220 }, 'frasco', { id: 'glass' }, { id: 'cap', price: 55 }),
  watches: () => ids('ring', { id: 'phone', price: 350 }, 'brujula', 'compass_north', 'candelabro'),
  hardware: () => ids('hammer', 'wrench', { id: 'hacha_hierro', price: 400 }, { id: 'pico_hierro', price: 400 }, 'pala_hierro', 'cuerda', 'glass', 'ladder', 'brick', 'oil_lamp', { id: 'lamp_oil', price: 22 }, { id: 'antorcha', price: 15 }, 'tinderbox', { id: 'regadera', price: 200 }),
  cafe: () => ids('chamomile_tea', 'mint_tea', { id: 'apple_juice', price: 35 }, { id: 'cerveza', price: 50 }, { id: 'sidra', price: 40 }, { id: 'tostada_miel', price: 60 }, { id: 'sponge_cake', price: 140 }, { id: 'bread_roll', price: 18 }, 'tortilla', 'potato_omelette'),
  flowers: () => ids({ id: 'maceta', price: 90 }, 'flor_pelo', 'corona_flores', 'margarita', 'diente_leon', { id: 'abono', price: 25 }, 'semilla_fresa', 'semilla_tomate', { id: 'regadera', price: 200 }),
  tattoo: () => ids('tattoo_kit', 'tattoo_ink', { id: 'soap', price: 25 }),
};
const TAKES = { clothes: ['cloth', 'wear'], bakery: ['dairy'], cellar: ['drink'], fruit: ['fruit', 'crop'], shoes: ['cloth'], watches: ['gem'], hardware: ['tool', 'ore'], cafe: ['dish', 'drink'], flowers: ['flower'] };
export const shopId = kind => `city_${KINDS[kind]}`;
export const hoursOf = kind => HOURS[KINDS[kind]] || USUAL;
export const opensNow = (kind, h) => hoursOf(kind).some(([a, b]) => h >= a && h < b);
for (const [i, k] of KINDS.entries()) {
  if (i === PORTAL) continue;
  const id = `city_${k}`; let S = null;
  // (its stock is looked up when it is first asked for: the other shops' lists it takes from are finished by then)
  SHOPS[id] = { get title() { return t(`shop.title.${id}`); }, hours: [hoursOf(i)[0][0], hoursOf(i).at(-1)[1]], get stock() { return (S ||= STOCK[k]()); } };
  BUYS[id] = { kinds: TAKES[k] || [], ids: [] };
}
const clock = h => `${Math.floor(h)}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;

// ---------- which ones are open to the player ----------
const NEAR = 8.5, KEEP = 11, LOOK = 0.2, FOLK = 6;   // m from its door a shop is made real, and is kept so; s between looks; how many different people serve
const NAMES = { chica: ['Carme', 'Empar', 'Lledó', 'Amparo', 'Neus', 'Rosana'], chico: ['Vicent', 'Ximo', 'Pasqual', 'Andreu', 'Quique', 'Batiste'] };
const SKIN = ['#f0c8a8', '#e8b07a', '#f6c9a0', '#c98a5a'], HAIR = ['#2a1e1e', '#5a3a24', '#8a8480', '#a8442a'], CLOTH = ['#3a5ab8', '#2e8a8a', '#7a3a4a', '#4a4a5a', '#5c6b48', '#8a5a34'];
export class CityShops {
  constructor(city) { this.city = city; this.open = []; this.lookT = 0; this.floors = new Map(); this.folk = new Map(); this.people = []; this.sold = 0; this.flats = new CityFlats(this); }
  get game() { return this.city.game; }
  // A shop's floor, by the chunks it is in
  put(o) {
    const P = [at(o, 0, 0), at(o, o.w, 0), at(o, 0, o.d), at(o, o.w, o.d)], X = P.map(p => Math.floor(p[0] / CHUNK)), Y = P.map(p => Math.floor(p[1] / CHUNK));
    for (let cy = Math.min(...Y); cy <= Math.max(...Y); cy++) for (let cx = Math.min(...X); cx <= Math.max(...X); cx++) { const k = this.city.key(cx, cy), L = this.floors.get(k); if (L) L.push(o); else this.floors.set(k, [o]); }
  }
  // The shop whose floor (x, y) is on, or null (m: that much in from its walls)
  shopAt(x, y, m = 0) {
    const L = this.floors.get(this.city.key(Math.floor(x / CHUNK), Math.floor(y / CHUNK)));
    if (L) for (const o of L) { const u = x - CITY.x - o.x, v = y - CITY.y - o.y, s = u * o.ux + v * o.uy, q = u * o.vx + v * o.vy; if (s >= m && s <= o.w - m && q >= m && q <= o.d - m) return o; }
    return null;
  }
  // (their ceilings, for the camera: three/engine.js camHits)
  ceilings() { if (this.flats.up) return [this.flats.ceiling()]; return this.open.length ? this.open.map(o => (o.over ||= (() => { const [x, y] = at(o, o.w / 2, o.d / 2), b = obb(x, y, o.w / 2, o.d / 2, yawOf(o)); return { ...bounds(b), obb: b, wall: true, city: true, ceil: o.top }; })())) : null; }
  nameAt(x, y) { if (this.flats.up) return this.flats.title(); const o = this.city.ready && this.shopAt(x, y); return o ? o.kind === PORTAL ? this.flats.address(o) : SHOPS[shopId(o.kind)].title : null; }
  // The height of the floor at (x, y), over the sea: a shop's, a hall's, or the house's whose flat one is in; null: none
  floorAt(x, y) { const U = this.flats.up; return U && this.flats.holds(U, x, y, 0.9) ? U.P.h.y : this.shopAt(x, y)?.f ?? null; }
  // What is over tile (tx, ty) on storey n, as a roof: the floor of the flat one is in, or a ceiling
  roofAt(tx, ty, n) { const U = this.flats.up; if (U) return this.flats.holds(U, tx + 0.5, ty + 0.5, 0.8) ? (n < U.n ? 'upper_floor' : 'tejado_gris') : null; return !n && this.shopAt(tx + 0.5, ty + 0.5) ? 'tejado_gris' : null; }
  isOpen(o) { return o.kind === PORTAL || this.game.gamemode === 'creative' || opensNow(o.kind, ((this.game.days?.hour ?? 12) + 24) % 24); }
  doorOf(o) { const [a, b] = doorSpan(o); return at(o, (a + b) / 2, 0); }
  // The walls that take the place of its front (city.js wall's, put out of the way: 'lid')
  lid(o, on) { for (const c of o.lid || []) { if (!on && !c.was) { c.was = [c.x0, c.x1, c.obb.x]; c.x0 = c.x1 = c.obb.x = 1e9; } else if (on && c.was) { [c.x0, c.x1, c.obb.x] = c.was; c.was = null; } } }
  shut(o) { o.on = false; this.lid(o, true); const w = this.folk.get(o.n % FOLK); if (w?.shop === o) w.shop = null; }
  clear() { for (const o of this.open) this.shut(o); this.open.length = 0; this.people.length = 0; }
  // How many at once: each is some fifteen draws (three/cityrooms3d.js)
  get most() { return this.game.view3d?.low ? 2 : 4; }
  update(dt) {
    const g = this.game, p = g.player;
    if (!this.city.ready || !p || g.scene !== g.world || !this.city.near(p, 20)) { if (this.open.length) this.clear(); if (this.flats.up) this.flats.leave(); return; }
    this.flats.update(dt);
    if (this.flats.up) { if (this.open.length) this.clear(); this.here = null; return; }
    this.here = this.shopAt(p.x, p.y);
    if ((this.lookT -= dt) > 0 && !(this.here && !this.open.includes(this.here))) return;
    this.lookT = LOOK;
    const L = [], cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of this.city.doors.get(this.city.key(cx + i, cy + j)) || []) {
      if (o === this.here) { L.push([-1, o]); continue; }
      const [x, y] = this.doorOf(o), d = Math.hypot(dxOf(x, p.x), y - p.y);
      if (d < (o.on ? KEEP : NEAR) && !this.here && this.isOpen(o)) L.push([d - (o.on ? 1.5 : 0), o]);
    }
    // (in one of them, that one alone, and those that were open while they are not in the way)
    L.sort((a, b) => a[0] - b[0]);
    const want = L.slice(0, this.most).map(l => l[1]);
    if (this.here && !want.includes(this.here)) want.unshift(this.here);
    for (const o of this.open) if (!want.includes(o)) this.shut(o);
    for (const o of want) if (!o.on) o.on = true;
    this.open = want;
    // (the way in is free once it is drawn: three/cityrooms3d.js)
    for (const o of want) if (o.drawn || o === this.here || !g.view3d) this.lid(o, false);
    this.staff(p);
  }
  // Who serves: a few people, always the same, that go from one shop to the next (making a person anew costs a tenth of a second)
  staff(p) {
    this.people.length = 0;
    for (const o of this.open) {
      if (o.kind === PORTAL) continue;
      const [x, y] = this.doorOf(o);
      if (!(o === this.here || (Math.hypot(dxOf(x, p.x), y - p.y) < 6 && this.people.length < 2))) continue;
      const k = o.n % FOLK; let w = this.folk.get(k);
      if (!w) {
        const sex = k % 2 ? 'chico' : 'chica';
        w = new Person({ x, y, look: { sex, skin: SKIN[k % SKIN.length], hair: HAIR[k * 3 % HAIR.length], eyes: '#3a2a1e', cloth: CLOTH[k], pants: '#33373f', hairStyle: sex === 'chico' ? 'corto' : k % 4 ? 'mono' : 'largo', outfit: 'larga' } });
        Object.assign(w, { resident: true, here: true, trade: 'clothier', said: 0 }); this.folk.set(k, w);
      }
      if (w.shop && w.shop !== o && w.shop.on && w.shop !== this.here && this.people.includes(w)) continue;
      if (w.shop !== o) { const [a, b] = at(o, ...roomOf(o).post), sex = w.look.sex; w.shop = o; w.x = a; w.y = b; w.faceTo(-o.vx, -o.vy); w.name = NAMES[sex][Math.floor(ihash(o.n, 3, 41) * NAMES[sex].length)]; }
      this.people.push(w);
    }
  }
  entities(scene) { return this.people.length && scene === this.game.world ? this.people : null; }
  // What is aimed at: who serves and their counter, the seats, and from the street the door of what is shut
  aimables(p, sc, box) {
    if (!this.city.ready || sc !== this.game.world) return null;
    const F = this.flats.aimables(p, this.here);
    if (F) return F;
    const out = [], o = this.here;
    if (o?.on) {
      const R = roomOf(o), w = this.people.find(q => q.shop === o), yaw = yawOf(o), B = (s, q, hs, hq, y0, y1) => { const [x, y] = at(o, s, q); return { ...obb(nearX(x, p.x), y, hs, hq, yaw), y0, y1 }; };
      if (w) out.push({ kind: 'sys', e: w, box: box(nearX(w.x, p.x), w.y, 0.35, 0.35, 0, 1.75), act: () => this.serve(o, w) });
      out.push({ kind: 'sys', o, box: B(R.counter[0], R.counter[1], R.counter[2], R.counter[3], 0, 1.2), act: () => this.serve(o, w) });
      for (const s of R.seats) out.push({ kind: 'sys', o: s, box: B(s.s, s.q, 0.3, 0.3, 0, 0.9), act: () => this.seat(o, s) });
      return out;
    }
    for (const q of this.city.doors.get(this.city.key(Math.floor(p.x / CHUNK), Math.floor(p.y / CHUNK))) || []) {
      if (q.on || this.isOpen(q)) continue;
      const [x, y] = this.doorOf(q);
      if (Math.hypot(dxOf(x, p.x), y - p.y) < 2.5) out.push({ kind: 'sys', o: q, box: { ...obb(nearX(x, p.x), y, 0.5, 0.12, yawOf(q)), y0: 0, y1: 2.05 }, act: () => ({ text: t('city.shop.shut', { shop: SHOPS[shopId(q.kind)].title }), run: () => this.tellHours(q) }) });
    }
    return out.length ? out : null;
  }
  tellHours(o) { hud.toast(t('city.shop.hours', { hours: hoursOf(o.kind).map(([a, b]) => `${clock(a)}–${clock(b)}`).join(', ') })); Audio.click?.(); }
  serve(o, w) {
    if (!w) return null;
    const tattoo = KINDS[o.kind] === 'tattoo';
    return { text: t(tattoo ? 'city.shop.tattoo' : 'city.shop.talk', { name: w.name }), run: () => { this.buy(o, w, tattoo); }, alt: tattoo ? { text: t('city.shop.things', { name: w.name }), run: () => { this.buy(o, w, false); } } : undefined };
  }
  async buy(o, w, tattoo) {
    const g = this.game, p = g.player;
    if (g.busy || g.law?.jailed) return;
    if (!this.isOpen(o)) { hud.toast(t('city.shop.closing', { name: w.name })); this.tellHours(o); return; }
    w.faceTo(dxOf(p.x, w.x), p.y - w.y); g.social?.emote?.(w, 'nod');
    if (tattoo) { if (g.onMirror?.('tattoo') === false || !g.onMirror) hud.toast(t('city.shop.no_tattoo', { name: w.name })); else this.sold++; return; }
    const L = tList('city.shop.hello');
    g.busy = true;
    try { await hud.say(w.name, [L[w.said++ % (L.length || 1)] || ''], { e: w }); } finally { g.busy = false; w.faceTo(-o.vx, -o.vy); }
    if (this.here !== o) return;
    this.sold++; g.onShop?.(shopId(o.kind));
  }
  seat(o, s) {
    const g = this.game, [x, y] = at(o, s.s, s.q);
    if (g.player.pose) return null;
    return { text: t('act.sit'), run: () => { g.rest.sit({ placed: s.id, x, y, yaw: yawOf(o) + s.a }); } };
  }
}
