// The city's shops one walks into from the street, with no loading: their hours, what they sell, who serves, and which ones are open to
// the player now. Of the thousands there are only those by the player are real: their front is taken away from the house (the walls'
// lid, city.js; the picture, three/city3d.js cOpen) and drawn with its window, its door and what is inside (cityrooms.js,
// three/cityrooms3d.js). What they sell is what there is in the game.
import { CITY } from './world/city.js';
import { CHUNK } from './world/gen.js';
import { dxOf, nearX } from './world/planet.js';
import { bounds, obb } from './world/fit.js';
import { KINDS, PORTAL, HOME } from './citylook.js';
import { CityTrades, TRADE_ACTS } from './citytrades.js';
import { CityFlats } from './cityflats.js';
import { LOOKS, COPS } from './passers.js';
import { CityHalls } from './cityhalls.js';
import { inRects } from './citygrand.js';
import { isAway } from './world/away.js';
import { inBull } from './world/bullring.js';
import { at, yawOf, doorSpan, roomOf, flatRoom, homeFloors } from './cityrooms.js';
import { flightOf, flightBox, riseOf, holeFrom, upperOf } from './homes.js';
import { SHOPS } from './economy.js';
import { BUYS } from './bizrules.js';
import { Person } from './entities.js';
import { ihash } from './util.js';
import { hud } from './ui/hud.js';
import { CAM } from './camera.js';
import { Audio } from './audio.js';
import { t, tList } from './i18n.js';

// ---------- what they sell ----------
const ids = (...l) => l.map(e => (typeof e === 'string' ? { id: e } : e)), of = (shop, but = []) => (SHOPS[shop]?.stock || []).filter(e => e.id && !but.includes(e.id));
const HOURS = { bakery: [[8, 14.5], [17, 20.5]], cafe: [[7.5, 23]], chemist: [[9, 21]], tattoo: [[10.5, 14], [16.5, 21]], market: [[7.5, 20.5]], church: [[8, 21]], town_hall: [[8.5, 19]], casino: [[9, 24]], post: [[8.5, 20.5]], theatre: [[10, 24]], police: [[0, 24]], dealer: [[9, 21]],
  supermarket: [[9, 21]], sweets: [[8, 14.5], [17, 21]], bank: [[8.5, 14.5]], council: [[8, 15]], guards: [[0, 24]], hairdresser: [[9.5, 14], [16.5, 20.5]], restaurant: [[12.5, 17], [20, 24]], hostel: [[0, 24]], clinic: [[8, 22]], garage: [[8.5, 14], [16, 19.5]], metalwork: [[8.5, 14], [16, 19]], builders: [[8, 14], [16, 19.5]], bazaar: [[9.5, 21.5]], tobacconist: [[8.5, 14], [17, 20.5]] }, USUAL = [[9, 14], [17, 20.5]];
const FEET = new Set(['botas', 'lined_boots', 'trainers', 'calcetines', 'wool_socks']);
const STOCK = {
  clothes: () => of('clothier').filter(e => !FEET.has(e.id)),
  bakery: () => of('baker'),
  books: () => ids({ id: 'paper_map' }, 'mapa_vacio', 'cuadro_valle', 'cuadro_mar', 'cuadro_flores', 'cuadro_noche', 'dice', 'tile_box'),
  chemist: () => [...of('pharmacy'), ...ids({ id: 'soap' }, { id: 'chamomile' }, { id: 'mint' }, { id: 'willow_bark' })],
  cellar: () => ids({ id: 'sidra' }, { id: 'cerveza' }, { id: 'hidromiel' }, { id: 'apple_juice' }, 'barril', 'frasco'),
  fruit: () => ids({ id: 'manzana' }, 'pear', 'cherry', 'coco', 'tomate', 'zanahoria', 'potato', 'garlic', 'cabbage', 'broad_bean', 'fresa', 'calabaza', 'maiz', 'pinones', 'miel', 'huevo'),
  shoes: () => of('clothier').filter(e => FEET.has(e.id)),
  optician: () => ids('brujula', { id: 'lampara' }, 'frasco', { id: 'glass' }, { id: 'cap' }),
  watches: () => ids('ring', { id: 'phone' }, 'brujula', 'compass_north', 'candelabro'),
  hardware: () => ids('hammer', 'wrench', { id: 'hacha_hierro' }, { id: 'pico_hierro' }, 'pala_hierro', 'cuerda', 'glass', 'ladder', 'brick', 'oil_lamp', { id: 'lamp_oil' }, { id: 'antorcha' }, 'tinderbox', { id: 'regadera' }),
  cafe: () => ids('chamomile_tea', 'mint_tea', { id: 'apple_juice' }, { id: 'cerveza' }, { id: 'sidra' }, { id: 'tostada_miel' }, { id: 'sponge_cake' }, { id: 'bread_roll' }, 'tortilla', 'potato_omelette'),
  flowers: () => ids({ id: 'maceta' }, 'flor_pelo', 'corona_flores', 'margarita', 'diente_leon', { id: 'abono' }, 'semilla_fresa', 'semilla_tomate', { id: 'regadera' }),
  fish: () => ids('trucha', 'sea_bream', 'mackerel', 'squid', 'crayfish', 'mussel', 'seaweed', 'salt', { id: 'pescado_asado' }),
  meat: () => ids('carne_ave', 'carne_conejo', 'carne_cerdo', 'carne_cordero', 'carne_vaca', 'manteca', { id: 'pollo_asado' }),
  cheese: () => ids('leche', 'leche_cabra', 'queso', 'queso_cabra', 'mantequilla', 'nata', 'huevo', 'miel'),
  spices: () => ids('salt', 'garlic', { id: 'chamomile' }, { id: 'mint' }, 'pinones', 'bellota', 'harina', 'miel', 'apple_juice'),
  post: () => ids({ id: 'paper_map' }, 'cuerda', 'frasco', 'tela', { id: 'phone' }, 'rural_mailbox'),
  // (a real town's other premises: citylook.js LOCAL)
  grocery: () => ids({ id: 'pan' }, { id: 'leche' }, 'huevo', 'queso', 'queso_cabra', 'miel', 'manzana', 'tomate', 'potato', 'garlic', 'harina', 'salt', 'mermelada', { id: 'apple_juice' }, { id: 'cerveza' }),
  supermarket: () => ids({ id: 'pan' }, { id: 'bread_roll' }, { id: 'leche' }, 'huevo', 'mantequilla', 'nata', 'queso', 'harina', 'salt', 'manzana', 'tomate', 'potato', 'zanahoria', 'cabbage', 'carne_ave', 'carne_cerdo', 'sardina', 'mermelada', { id: 'apple_juice' }, { id: 'cerveza' }, { id: 'sidra' }, { id: 'soap' }, 'vela'),
  sweets: () => ids({ id: 'palomitas' }, { id: 'sponge_cake' }, { id: 'bread_roll' }, { id: 'pan' }, 'mermelada_fresa', 'miel', 'queso', { id: 'apple_juice' }, { id: 'paper_map' }),
  butcher: () => ids('carne_ave', 'carne_conejo', 'carne_cerdo', 'carne_cordero', 'carne_cabra', 'carne_vaca', 'manteca', 'queso_cabra', { id: 'pollo_asado' }),
  bank: () => [], council: () => [], guards: () => [], lottery: () => ids({ id: 'paper_map' }),
  hairdresser: () => ids({ id: 'soap' }, 'horquillas', 'diadema', 'flor_pelo'),
  restaurant: () => ids({ id: 'garlic_soup' }, { id: 'bean_stew' }, { id: 'sopa_verduras' }, { id: 'potato_omelette' }, { id: 'filete' }, { id: 'chuleta' }, { id: 'cordero_asado' }, { id: 'cabra_asada' }, { id: 'pescado_asado' }, { id: 'tarta_calabaza' }, { id: 'apple_juice' }, { id: 'cerveza' }, { id: 'sidra' }),
  hostel: () => ids({ id: 'tostada_miel' }, { id: 'bread_roll' }, 'chamomile_tea', { id: 'apple_juice' }, { id: 'soap' }, { id: 'paper_map' }),
  clinic: () => of('pharmacy'), dentist: () => ids('painkiller', { id: 'disinfectant' }, { id: 'soap' }), physio: () => ids('painkiller', 'splint', 'poultice', { id: 'bandage' }),
  garage: () => ids('spare_tyre', 'engine_parts', 'lamp_unit', 'fuel_can', 'wrench', { id: 'lamp_oil' }),
  metalwork: () => ids('lingote_hierro', 'lingote_cobre', 'hammer', 'wrench', 'ladder', 'candelabro', 'horquillas'),
  builders: () => ids({ id: 'brick' }, 'piedra', 'clay', 'glass', 'tablas', 'cuerda', 'hammer', 'sledgehammer', { id: 'pala_hierro' }, 'ladder', 'lavabo', 'inodoro', 'fregadero'),
  timber: () => ids({ id: 'tablas' }, 'madera', 'ladder', 'hacha_hierro', 'hammer', 'silla', 'mesa', 'estanteria', 'barril'),
  feed: () => ids({ id: 'heno' }, 'straw', 'trigo', 'maiz', { id: 'abono' }, 'manure', 'comedero', 'trough', 'cepillo', 'semilla_tomate', 'semilla_fresa', { id: 'regadera' }, 'cuerda'),
  pottery: () => ids({ id: 'maceta' }, 'frasco', 'water_jug', 'clay', 'brick'),
  frames: () => ids('cuadro_valle', 'cuadro_mar', 'cuadro_flores', 'cuadro_noche', 'glass', 'tablas'),
  sewing: () => ids({ id: 'tela' }, 'lana', 'lana_fina', 'angora', 'fieltro', 'delantal', 'scarf', 'dress', 'long_skirt'),
  tobacconist: () => ids('tinderbox', { id: 'soap' }, { id: 'paper_map' }, 'lamp_oil', 'vela', 'frasco', 'phone'),
  stationer: () => ids({ id: 'paper_map' }, 'mapa_vacio', { id: 'soap' }, 'vela', 'dice', 'tile_box', 'cuadro_flores'),
  appliances: () => ids('phone', 'lampara', 'cocina', 'ice_box', 'drinks_fridge', 'wash_tub', 'oil_lamp', 'sofa', 'sillon', 'cama'),
  bazaar: () => ids('vela', 'frasco', { id: 'soap' }, 'maceta', 'cuerda', 'hammer', 'pelota', 'dice', 'silla', 'taburete', 'canteen', 'mochila', 'scarf', 'cap', 'alfombra', { id: 'paper_map' }),
  mill: () => ids('harina', 'broad_bean', 'garlic', 'salt', 'pinones', 'miel', 'queso', { id: 'sidra' }, 'trigo'),
  tattoo: () => ids('tattoo_kit', 'tattoo_ink', { id: 'soap' }),
};
const TAKES = { grocery: ['crop', 'fruit', 'dairy'], butcher: ['meat'], restaurant: ['dish'], metalwork: ['ore', 'tool'], sewing: ['cloth'], feed: ['crop'], clothes: ['cloth', 'wear'], bakery: ['dairy'], cellar: ['drink'], fruit: ['fruit', 'crop'], shoes: ['cloth'], watches: ['gem'], hardware: ['tool', 'ore'], cafe: ['dish', 'drink'], flowers: ['flower'], fish: ['fish', 'bait'], meat: ['meat'], cheese: ['dairy'] };
export const shopId = kind => `city_${KINDS[kind]}`;
export const hoursOf = kind => HOURS[KINDS[kind]] || USUAL;
// Its name, and who attends in it: { s, q, fs, fq (where they look), shop (what they sell) or act, c: its counter }
export const titleOf = o => (o.grand ? t(o.own.title || `city.place.${KINDS[o.kind]}`) : SHOPS[shopId(o.kind)].title);
const postsOf = o => { const R = roomOf(o); if (o.home) return R.posts; return (R.posts ||= [{ s: R.post[0], q: R.post[1], fs: 0, fq: -1, shop: shopId(o.kind), act: KINDS[o.kind] === 'tattoo' ? 'tattoo' : TRADE_ACTS[KINDS[o.kind]], c: [...R.counter] }]); };
export const opensNow = (kind, h) => hoursOf(kind).some(([a, b]) => h >= a && h < b);
for (const [i, k] of [...KINDS.slice(0, PORTAL).entries(), ...KINDS.slice(HOME + 1).map((k, i) => [HOME + 1 + i, k]), ...['fish', 'meat', 'cheese', 'spices', 'post'].map(k => [KINDS.indexOf(k === 'post' ? 'post' : 'market'), k])]) {
  const id = `city_${k}`; let S = null;
  // (its stock is looked up when it is first asked for: the other shops' lists it takes from are finished by then)
  SHOPS[id] = { get title() { return t(`shop.title.${id}`); }, hours: [hoursOf(i)[0][0], hoursOf(i).at(-1)[1]], get stock() { return (S ||= STOCK[k]()); } };
  BUYS[id] = { kinds: TAKES[k] || [], ids: [] };
}
const clock = h => `${Math.floor(h)}:${String(Math.round(h % 1 * 60)).padStart(2, '0')}`;

// ---------- which ones are open to the player ----------
const NEAR = 8.5, KEEP = 11, FAR = 16, HOME_NEAR = 4.5, HOME_KEEP = 7.5, SHUTS = 4, LOOK = 0.2, FOLK = 6;   // m from its door a shop is made real, and is kept so (and a great building, further; a home, only from by its door: they are one next to another), and how far one goes before a home's door shuts; s between looks; how many different people serve
const NAMES = { chica: ['Carme', 'Empar', 'Lledó', 'Amparo', 'Neus', 'Rosana'], chico: ['Vicent', 'Ximo', 'Pasqual', 'Andreu', 'Quique', 'Batiste'] };
const NAMES_ES = { chica: ['Pilar', 'Teresa', 'Rosario', 'Carmen', 'Milagros', 'Isabel'], chico: ['Julián', 'Félix', 'Andrés', 'Tomás', 'Eugenio', 'Marcelino'] };
const SKIN = ['#f0c8a8', '#e8b07a', '#f6c9a0', '#c98a5a'], HAIR = ['#2a1e1e', '#5a3a24', '#8a8480', '#a8442a'], CLOTH = ['#3a5ab8', '#2e8a8a', '#7a3a4a', '#4a4a5a', '#5c6b48', '#8a5a34'];
// (the floors over it, each open where its stair comes up, and its roof: from one floor the camera does not go into another)
function homeCeilings(o) {
  const L = [], F = flightOf(o), top = o.up - 1, put = (a, c, b, d, y, over) => { if (b - a < 0.05 || d - c < 0.05) return; const [x, z] = at(o, (a + b) / 2, (c + d) / 2), q = obb(x, z, (b - a) / 2, (d - c) / 2, yawOf(o)); L.push({ ...bounds(q), obb: q, wall: true, city: true, ceil: y, over }); };
  for (let n = 1; n <= top; n++) { const [a, b, c, d] = flightBox(F, holeFrom(o, n), F.L), y = o.f + riseOf(o, n); put(o.i0, 0, o.i1, b, y, 0.12); put(o.i0, d, o.i1, o.d, y, 0.12); put(o.i0, b, a, d, y, 0.12); put(c, b, o.i1, d, y, 0.12); }
  put(o.i0, 0, o.i1, o.d, o.f + riseOf(o, top) + 2.9, 1.5);
  return L;
}
export class CityShops {
  constructor(city) { this.city = city; this.open = []; this.lookT = 0; this.floors = new Map(); this.folk = new Map(); this.people = []; this.sold = 0; this.flats = new CityFlats(this); this.halls = new CityHalls(this); this.trades = new CityTrades(this); }
  get game() { return this.city.game; }
  // A shop's floor, by the chunks it is in
  put(o, b) {
    const P = [at(o, 0, 0), at(o, o.w, 0), at(o, 0, o.d), at(o, o.w, o.d)], X = P.map(p => Math.floor(p[0] / CHUNK)), Y = P.map(p => Math.floor(p[1] / CHUNK));
    for (let cy = Math.min(...Y); cy <= Math.max(...Y); cy++) for (let cx = Math.min(...X); cx <= Math.max(...X); cx++) { this.city.put(b, this.floors, this.city.key(cx, cy), o); }
  }
  // The shop whose floor (x, y) is on, or null (m: that much in from its walls)
  shopAt(x, y, m = 0) {
    const L = this.floors.get(this.city.key(Math.floor(x / CHUNK), Math.floor(y / CHUNK)));
    if (L) for (const o of L) { const u = x - CITY.x - o.x, v = y - CITY.y - o.y, s = u * o.ux + v * o.uy, q = u * o.vx + v * o.vy; if (s >= (o.i0 || 0) + m && s <= (o.i1 ?? o.w) - m && q >= m && q <= o.d - m && (!o.rects || inRects(o, s, q, m))) return o; }
    return null;
  }
  // In a home with floors over its ground one: [which one is on with the feet at z, its height], or null (not in one)
  homeUp(x, y, z) {
    const o = this.city.ready && !this.flats.up && this.shopAt(x, y);
    if (!o || !o.home || !flightOf(o)) return null;
    let n = 0; while (n < o.up - 1 && z > riseOf(o, n + 1) - 1) n++;
    return [n, riseOf(o, n)];
  }
  // (their ceilings, for the camera: three/engine.js camHits)
  ceilings() { if (this.flats.up) return [this.flats.ceiling()]; return this.open.length ? this.open.flatMap(o => (o.over ||= o.home && flightOf(o) ? homeCeilings(o) : (o.zones || [[0, o.w, 0, o.d, o.top - o.f]]).map(([a, c, d, e, h]) => { const [x, y] = at(o, (a + c) / 2, (d + e) / 2), b = obb(x, y, (c - a) / 2, (e - d) / 2, yawOf(o)); return { ...bounds(b), obb: b, wall: true, city: true, ceil: o.f + h }; }))) : null; }
  nameAt(x, y) { if (this.flats.up) return this.flats.title(); const o = this.city.ready && this.shopAt(x, y); if (!o && this.city.ready && inBull(x, y, -0.5)) return t('city.place.bullring'); return o ? o.kind === PORTAL || o.home ? this.flats.address(o) : titleOf(o) : null; }
  // The height of the floor at (x, y), over the sea: a shop's, a hall's, or the house's whose flat one is in; null: none
  floorAt(x, y) { const U = this.flats.up; return U && this.flats.holds(U, x, y, 0.9) ? U.P.h.y : this.shopAt(x, y)?.f ?? null; }
  // What is over tile (tx, ty) on storey n, as a roof: the floor of the flat one is in, or a ceiling
  roofAt(tx, ty, n) { const U = this.flats.up; if (U) return this.flats.holds(U, tx + 0.5, ty + 0.5, 0.8) ? (n < U.n ? 'upper_floor' : 'tejado_gris') : null; const o = this.shopAt(tx + 0.5, ty + 0.5), top = o?.home && flightOf(o) ? o.up - 1 : 0; return !o || n > top ? null : n < top ? 'upper_floor' : 'tejado_gris'; }
  isOpen(o) { return o.kind === PORTAL || o.home || this.game.gamemode === 'creative' || opensNow(o.kind, ((this.game.days?.hour ?? 12) + 24) % 24); }
  doorOf(o) { const [a, b] = doorSpan(o); return at(o, (a + b) / 2, 0); }
  // The walls that take the place of its front (city.js wall's, put out of the way: 'lid')
  lid(o, on) { for (const c of o.lid || []) { if (!on && !c.was) { c.was = [c.x0, c.x1, c.obb.x]; c.x0 = c.x1 = c.obb.x = 1e9; } else if (on && c.was) { [c.x0, c.x1, c.obb.x] = c.was; c.was = null; } } }
  shut(o) { o.on = o.door = false; this.lid(o, true); for (const w of this.folk.values()) if (w.shop === o) { w.post.who = w.post = null; w.shop = null; } }
  clear() { for (const o of this.open) this.shut(o); this.open.length = 0; this.people.length = 0; }
  // How many at once: each is some fifteen draws (three/cityrooms3d.js)
  get most() { return this.game.view3d?.low ? 2 : 4; }
  update(dt) {
    const g = this.game, p = g.player;
    g.world.homeColliders = null;
    if (!this.city.ready || !p || g.scene !== g.world || !this.city.near(p, 20)) { if (this.open.length) this.clear(); if (this.flats.up) this.flats.leave(); return; }
    this.flats.update(dt);
    if (this.flats.up) { if (this.open.length) this.clear(); this.here = null; return; }
    this.here = this.shopAt(p.x, p.y);
    if (this.here?.home) g.world.homeColliders = homeFloors(this.here);   // (its stairs and what is over them)
    if ((this.lookT -= dt) > 0 && !(this.here && !this.open.includes(this.here))) return;
    this.lookT = LOOK;
    const L = [], cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of this.city.doors.get(this.city.key(cx + i, cy + j)) || []) {
      if (o === this.here) { L.push([-1, o]); continue; }
      const [x, y] = this.doorOf(o), d = Math.hypot(dxOf(x, p.x), y - p.y);
      if (o.door && !this.here && d > SHUTS) { o.door = false; Audio.door?.(); }
      if (d < (o.home ? (o.on ? HOME_KEEP : HOME_NEAR) : (o.on ? KEEP : NEAR) + (o.grand ? FAR - NEAR : 0)) && !this.here && this.isOpen(o)) L.push([d - (o.on ? 1.5 : 0), o]);
    }
    // (in one of them, that one alone, and those that were open while they are not in the way)
    L.sort((a, b) => a[0] - b[0]);
    const want = L.slice(0, this.most).map(l => l[1]);
    if (this.here && !want.includes(this.here)) want.unshift(this.here);
    for (const o of this.open) if (!want.includes(o)) this.shut(o);
    for (const o of want) if (!o.on) o.on = true;
    this.open = want;
    // (the way in is free once it is drawn: three/cityrooms3d.js)
    for (const o of want) if (o.home) this.lid(o, !o.door); else if (o.drawn || o === this.here || !g.view3d) this.lid(o, false);
    this.staff(p);
  }
  // Who serves: a few people, always the same, that go from one shop to the next (making a person anew costs a tenth of a second)
  staff(p) {
    this.people.length = 0;
    // (the posts one may see somebody at, the nearest first: no more than there are people for)
    const L = [];
    for (const o of this.open) {
      if (o.kind === PORTAL || (o.home && !o.door && o !== this.here)) continue;
      const [x, y] = this.doorOf(o);
      if (o !== this.here && !(Math.hypot(dxOf(x, p.x), y - p.y) < 6)) continue;
      for (const [i, P] of postsOf(o).entries()) { const [a, b] = at(o, P.s, P.q), d = Math.hypot(dxOf(a, p.x), b - p.y); if (d < 24) L.push({ o, P, i, x: a, y: b, d: d - (P.who ? 1.5 : 0) }); }
    }
    L.sort((a, b) => a.d - b.d); L.length = Math.min(L.length, this.here ? (this.game.view3d?.low ? 3 : 5) : 2);
    const used = new Set(L.map(l => l.P.who).filter(Boolean));
    for (const l of L) {
      let w = l.P.who;
      const cop = KINDS[l.o.kind] === 'police' || KINDS[l.o.kind] === 'guards'; for (let j = 0; !w && j < (cop ? 2 : FOLK); j++) { const k = cop ? FOLK + (l.i + j) % 2 : (l.o.n + l.i + j) % FOLK, q = this.folk.get(k); if (!q) w = this.hire(k, l.x, l.y); else if (!used.has(q)) w = q; }
      if (!w) continue;
      used.add(w);
      if (w.post !== l.P) { const o = l.o, P = l.P, N = (isAway(l.x, l.y) ? NAMES_ES : NAMES)[w.look.sex]; if (w.post) w.post.who = null; w.post = P; P.who = w; w.shop = o; w.x = l.x; w.y = l.y; this.face(w); w.name = N[Math.floor(ihash(o.n, 3 + l.i, 41) * N.length)]; }
      this.people.push(w);
    }
  }
  hire(k, x, y) {
    if (k >= FOLK) { const w = new Person({ x, y, look: { ...LOOKS[COPS + k - FOLK] } }); Object.assign(w, { resident: true, here: true, trade: 'clothier', said: 0 }); this.folk.set(k, w); return w; }   // (the police station's, in uniform)
    const sex = k % 2 ? 'chico' : 'chica';
    const w = new Person({ x, y, look: { sex, skin: SKIN[k % SKIN.length], hair: HAIR[k * 3 % HAIR.length], eyes: '#3a2a1e', cloth: CLOTH[k], pants: '#33373f', hairStyle: sex === 'chico' ? 'corto' : k % 4 ? 'mono' : 'largo', outfit: 'larga' } });
    Object.assign(w, { resident: true, here: true, trade: 'clothier', said: 0 }); this.folk.set(k, w);
    return w;
  }
  // (back to looking over their counter)
  face(w) { const { shop: o, post: P } = w; w.faceTo(o.ux * P.fs + o.vx * P.fq, o.uy * P.fs + o.vy * P.fq); }
  entities(scene) { return this.people.length && scene === this.game.world ? this.people : null; }
  // What is aimed at: who serves and their counter, the seats, and from the street the door of what is shut
  aimables(p, sc, box) {
    if (!this.city.ready || sc !== this.game.world) return null;
    const F = this.flats.aimables(p, this.here);
    if (F && this.flats.up) return F;
    const out = F || [], o = this.here;
    if (F) return F;
    // (on an upper floor of a home: the seats there are on it, and nothing of what is under it)
    const up = o?.home && this.homeUp(p.x, p.y, p.z || 0);
    if (up?.[0]) { const U = upperOf(o, up[0]); for (const s of flatRoom(U).seats) { const [x, y] = at(U, s.m ?? s.s, s.q); if (Math.hypot(dxOf(x, p.x), y - p.y) < 3) out.push({ kind: 'sys', o: s, box: { ...obb(nearX(x, p.x), y, 0.3, 0.3, yawOf(U)), y0: up[1], y1: up[1] + 0.9 }, act: () => this.seat(U, s) }); } return out; }
    // (a home's door, from the street and from inside, if one looks towards it: not through it, from behind one's back)
    for (const q of this.open) if (q.home) { const [a, b, h] = q.hole, [x, y] = at(q, (a + b) / 2, 0.1); const dx = dxOf(x, p.x), dy = y - p.y, m = Math.hypot(dx, dy); if (m < 2.6 && (m < 0.6 || -dx * Math.sin(CAM.yaw) - dy * Math.cos(CAM.yaw) > m * 0.2)) out.push({ kind: 'sys', o: q, box: { ...obb(nearX(x, p.x), y, (b - a) / 2, 0.12, yawOf(q)), y0: 0, y1: h }, act: () => ({ text: t(q.door ? 'act.door.close' : 'act.door.open'), run: () => this.door(q) }) }); }
    if (o?.on) {
      const R = roomOf(o), yaw = yawOf(o), near = (s, q, m = 5) => { const [x, y] = at(o, s, q); return Math.hypot(dxOf(x, p.x), y - p.y) < m; }, B = (s, q, hs, hq, y0, y1) => { const [x, y] = at(o, s, q); return { ...obb(nearX(x, p.x), y, hs, hq, yaw), y0, y1 }; };
      for (const P of postsOf(o)) {
        const w = P.who;
        if (!w || !near(P.s, P.q)) continue;
        out.push({ kind: 'sys', e: w, box: box(nearX(w.x, p.x), w.y, 0.35, 0.35, 0, 1.75), act: () => this.serve(o, P, w) });
        out.push({ kind: 'sys', o: P, box: B(...P.c, 0, 1.2), act: () => this.serve(o, P, w) });
      }
      for (const S of R.spots || []) if (near(S.s, S.q, 3)) out.push({ kind: 'sys', o: S, box: B(S.s, S.q, S.hs, S.hq, 0, S.y1), act: () => this.halls.spot(o, S) });
      for (const s of R.seats) if (near(s.s, s.q, 3)) out.push({ kind: 'sys', o: s, box: B(s.s, s.q, 0.3, 0.3, 0, 0.9), act: () => this.seat(o, s) });
      return out;
    }
    for (const q of this.city.doors.get(this.city.key(Math.floor(p.x / CHUNK), Math.floor(p.y / CHUNK))) || []) {
      if (q.on || this.isOpen(q)) continue;
      const [x, y] = this.doorOf(q);
      if (Math.hypot(dxOf(x, p.x), y - p.y) < 2.5) out.push({ kind: 'sys', o: q, box: { ...obb(nearX(x, p.x), y, 0.5, 0.12, yawOf(q)), y0: 0, y1: 2.05 }, act: () => ({ text: t('city.shop.shut', { shop: titleOf(q) }), run: () => this.tellHours(q) }) });
    }
    return out.length ? out : null;
  }
  // Whoever lives there asks one in, or says what there is to see round about
  async greet(o, w) {
    const g = this.game, p = g.player, L = tList(o.home === 'public' ? 'city.home.office' : isAway(p.x, p.y) ? 'city.home.vera' : 'city.home.hello');
    if (g.busy || g.law?.jailed) return;
    w.faceTo(dxOf(p.x, w.x), p.y - w.y); g.social?.emote?.(w, 'nod'); g.busy = true;
    try { await hud.say(w.name, [L[(o.n + w.said++) % (L.length || 1)] || ''], { e: w }); } finally { g.busy = false; if (w.shop) this.face(w); }
  }
  tellHours(o) { hud.toast(t('city.shop.hours', { hours: hoursOf(o.kind).map(([a, b]) => `${clock(a)}–${clock(b)}`).join(', ') })); Audio.click?.(); }
  serve(o, P, w) {
    if (!w || w.post !== P) return null;
    if (P.act === 'home') return { text: t('city.shop.talk', { name: w.name }), run: () => { this.greet(o, w); } };
    if (TRADE_ACTS[KINDS[o.kind]] && P.act) return this.trades.serve(o, P, w);
    if (P.act && P.act !== 'tattoo') return this.halls.serve(o, P, w);
    const tattoo = P.act === 'tattoo';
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
    try { await hud.say(w.name, [L[w.said++ % (L.length || 1)] || ''], { e: w }); } finally { g.busy = false; if (w.shop) this.face(w); }
    if (this.here !== o || !w.post?.shop) return;
    this.sold++; g.onShop?.(w.post.shop);
  }
  // A home's door, opened or shut by hand. (Not on oneself: from the middle of the doorway it stays open)
  door(o) {
    const p = this.game.player, u = dxOf(p.x, CITY.x) - o.x, v = p.y - CITY.y - o.y, s = u * o.ux + v * o.uy, q = u * o.vx + v * o.vy;
    if (o.door && q > -0.4 && q < 0.65 && s > o.hole[0] - 0.3 && s < o.hole[1] + 0.3) return;
    o.door = !o.door; Audio.door?.(); this.lid(o, !o.door); this.lookT = 0;
  }
  seat(o, s) {
    const g = this.game, [x, y] = at(o, s.s, s.q);
    if (g.player.pose) return null;
    return { text: t('act.sit'), run: () => { g.rest.sit({ placed: s.id, x, y, yaw: yawOf(o) + s.a }); } };
  }
}
