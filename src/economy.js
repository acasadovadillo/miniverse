// Economy: what each thing is worth when selling it and what it costs to buy it in the neighbours' shops.
import { ITEMS, CROPS, FISH } from './items.js';
import { seedOf } from './cropdata.js';
import { t } from './i18n.js';
import { RECIPES } from './recipes.js';
import { RACES, RACE_IDS } from './horsebreeds.js';
import { hooks, isFish, unitG, typicalG, freshK, stateOf, spoiled } from './catch.js';
import { REFILL } from './prices.js';
import { real, BEASTS, FISH_KILO, KILO_K } from './realprices.js';
import { apagada } from './opciones.js';
import { feastsOfCostume } from './festivals.js';

// No resale for profit (ROADMAP FASE 3 «Economía realista»; ?reventa=0: the old prices, below): what an NPC gives for a thing
// is always below the least it can be bought for at any stall, so nothing bought is worth selling again (resaleCap). A few stall
// prices go up with it (fair()), where the old one sat below what the thing is worth when made, caught or raised: the hamlets'
// fish, fine wool, felt and goat's cheese and milk, Anselmo's beer and dice
export const RESALE_ON = !apagada('reventa');
const fair = (was, now) => (RESALE_ON ? now : was);

// (what each thing costs in a shop and what one is given for it: realprices.js, in cents)
const cache = new Map();
// (the feasts' costumes, costumes.js: each on sale only while its festival lasts, festivals.js (feasts: their ids; the shop
// shows it on those days, ui/shop.js))
const COSTUMES = Object.keys(ITEMS).filter(id => id.startsWith('costume_'));
const costumes = () => COSTUMES.map(id => ({ id, feasts: feastsOfCostume(id) }));
// (a plan on paper: what is written here is in tenths of a euro)
const plans = list => Object.entries(list).map(([plan, price]) => ({ plan, price: price * 10 }));

// What a typical one of a fish costs at the fishmonger's: by the kilo (realprices.js)
const fishPrice = id => Math.max(1, Math.round((FISH_KILO[id] ?? 8) * typicalG(id) / 10));
// What is given for one of a thing, in cents (of fish, a typical one, fresh: stackPrice for a stack of them)
export function priceOf(id) {
  if (cache.has(id)) return cache.get(id);
  cache.set(id, 0);   // contra recetas circulares
  let p = real(id)?.[1];
  if (p === undefined && FISH[id]) p = Math.round(fishPrice(id) * KILO_K);
  if (p === undefined) {   // (something without a price of its own: what it is made of, and some of the work)
    const r = RECIPES.find(r => r.out === id);
    p = r ? Math.round((r.ins.reduce((t, [i, n]) => t + priceOf(i) * n, 0) / r.n) * 1.3) : 50;
  }
  p = Math.max(1, p);
  cache.set(id, p);
  return p;
}
hooks.price = priceOf;
// What each one of a stack sells for: fish by the kilo and by how fresh it is; what is made of a fish, what the fish was worth
// (val); the rest, priceOf
export function stackPrice(s) {
  if (!s) return 0;
  if (stateOf(s) === 'rotten') return spoiled(s) ? 0 : priceOf('rotten_fish');   // (food gone off is worth nothing to anybody; a fish gone off is bait)
  if (isFish(s.id)) return Math.max(1, Math.round(priceOf(s.id) * unitG(s) / typicalG(s.id) * freshK(s)));
  return s.val > 0 || freshK(s) !== 1 ? Math.max(1, Math.round((s.val > 0 ? s.val : priceOf(s.id)) * freshK(s))) : priceOf(s.id);
}
// What one costs in a shop, in cents
export const buyPrice = id => real(id)?.[0] ?? (FISH[id] ? fishPrice(id) : Math.max(5, Math.round(priceOf(id) * 2.5)));
// What Marta asks to mend a garment (Plan E §3.2): a quarter of what it costs new (her stall's price when she sells it,
// else buyPrice), × factor (the reputation's buyFactor)
export const MEND_SHARE = 0.25;
export const mendPrice = (id, factor = 1) => Math.max(1, Math.round((SHOPS.marta.stock.find(e => e.id === id)?.price ?? buyPrice(id)) * MEND_SHARE * factor));

// What each neighbour sells. `season`: only that season; `project`: only with that project finished;
// `animal`: it is not an item, it is an animal for your farm; `horse`: a horse of that breed (horsebreeds.js); `price`: fixed price; `plan`: not an item either, it is the
// plan of something built with B (buildables.js, PLANS): it is bought once and teaches how to build it
export const SHOPS = {
  rosa: {
    get title() { return t('shop.title.rosa'); }, hours: [9, 18], buysAll: true,
    stock: [
      ...Object.keys(CROPS).map(c => ({ id: seedOf(c), seasons: CROPS[c].glass ? [...CROPS[c].seasons, ...CROPS[c].glass] : CROPS[c].seasons })),
      { id: 'semilla_manzano' }, { id: 'pear_sapling' }, { id: 'cherry_sapling' }, { id: 'abono' },
      { animal: 'gallina', name: 'Gallina', price: BEASTS.gallina }, { animal: 'pato', name: 'Pato', price: BEASTS.pato }, { animal: 'conejo', name: 'Conejo', price: BEASTS.conejo },
      { animal: 'cabra', name: 'Cabra', price: BEASTS.cabra }, { animal: 'cerdo', name: 'Cerdo', price: BEASTS.cerdo }, { animal: 'oveja', name: 'Oveja', price: BEASTS.oveja }, { animal: 'vaca', name: 'Vaca', price: BEASTS.vaca, project: 'mercado' },
      ...RACE_IDS.map(horse => ({ horse, price: RACES[horse].price })),
      { id: 'maceta' }, { id: 'alfombra' }, { id: 'lampara' },
      { id: 'pan' }, { id: 'manzana' }, { id: 'soap' }, { id: 'mochila' }, { id: 'bandage' }, { id: 'disinfectant' }, { id: 'suture_kit' }, { id: 'splint' },
      { id: 'salt' },
    ],
  },
  anselmo: {
    get title() { return t('shop.title.anselmo'); }, hours: [10, 26],
    stock: [{ id: 'cerveza' }, { id: 'sidra' }, { id: 'apple_juice' }, { id: 'hidromiel' }, { id: 'pan' }, { id: 'pollo_asado' }, { id: 'estofado' }, { id: 'filete' }, { id: 'venado_asado' }, { plan: 'taburete', price: 400 }, { plan: 'barra', price: 900 }, { plan: 'barril', price: 1600 }, { id: 'dice' }, { id: 'tile_box' }, { plan: 'game_table', price: 2000 }, { plan: 'barber_chair', price: 2200 }, { plan: 'tattoo_chair', price: 2400 }, { id: 'tattoo_kit' }, { id: 'tattoo_ink' }],
  },
  bruno: {
    get title() { return t('shop.title.bruno'); }, hours: [8, 17],
    stock: [{ id: 'carbon' }, { id: 'piedra' }, { id: 'lingote_cobre' }, { id: 'lingote_hierro' }, { id: 'antorcha' }, { id: 'espada' }, { id: 'pico_hierro' }, { id: 'hacha_hierro' }, { id: 'guadana_hierro' }, { id: 'azada_hierro' }, { id: 'pala_hierro' }, { id: 'hammer' }, { id: 'herraduras' }, { id: 'arco' }, { id: 'flecha' },
      // (a can of diesel for the vehicles: its price in cents in prices.js, turned into coins here; an empty one filled again:
      // no id, so that what goes by a stock's ids (bizrules.js stallPrice, talktopics.js) does not take it for one sold)
      { id: 'fuel_can' }, { refill: 'fuel_can_empty', gives: 'fuel_can', price: REFILL.fuel_can }],
  },
  // (Lía's canteen is sold empty: shop stacks carry no sips)
  lia: {
    get title() { return t('shop.title.lia'); }, hours: [6, 20],
    stock: [{ id: 'cana' }, { id: 'cana_fibra' }, { id: 'regadera' }, { id: 'canteen' }, { plan: 'barca', price: 6000 }, { id: 'sardina' },
      { id: 'worm' }, { id: 'spoon' }, { id: 'jig' }, { id: 'landing_net' }, { id: 'fish_trap' }, { id: 'salt' }],
  },
  // Nilo, in the square at all hours: the plans of the usual furniture (the others, Dani, when he comes to the village)
  nilo: {
    get title() { return t('shop.title.nilo'); }, hours: [0, 24],
    stock: [...plans({ silla: 30, mesa: 40, cofre: 60, estanteria: 50, mesita: 60, cama: 120, cama_nino: 100, cuna: 100, cama_doble: 250, chimenea: 150, pew: 80, shop_counter: 180 }),
      // (whole buildings, to lay out with B › Plans: houseplans.js; their prices are there)
      { house: 'cabin' }, { house: 'shed' }, { house: 'barn' }, { house: 'house' }],
  },
  // Marta, the tavern regular who spends the day knitting (Plan E §4.4): clothes by the village season (0 spring, 1 summer,
  // 2 autumn, 3 winter: game.days.season, which the shop window filters by), plus wool and cloth; at her tavern seat's
  // hours. She also mends (neighbors.js, at mendPrice). Her title comes from the language files
  marta: {
    get title() { return t('shop.title.marta'); }, hours: [17, 26],
    stock: [
      { id: 'wool_coat', seasons: [2, 3] }, { id: 'sheepskin_jacket', seasons: [3] },
      { id: 'wool_socks', seasons: [2, 3] }, { id: 'lined_boots', seasons: [3] }, { id: 'gloves', seasons: [2, 3] }, { id: 'gorro', seasons: [2, 3] },
      { id: 'linen_shirt', seasons: [0, 1] }, { id: 'sombrero', seasons: [0, 1] },
      { id: 'wool_jumper', seasons: [2, 3] }, { id: 'scarf', seasons: [2, 3] }, { id: 'long_skirt' },
      // (her wool at a knitter's price, not buyPrice's 113: the socks are made of one and must cost more than it)
      { id: 'leather_apron' }, { id: 'lana' }, { id: 'tela' },
      // (the backpacks too, also made by hand / at the telar: the small one at Rosa's as well)
      { id: 'mochila' }, { id: 'mochila_grande' },
      ...costumes(),
      // (ROADMAP F5: the leather ones sewn from a hide; ?cuero=0: not sold)
      ...(apagada('cuero') ? [] : [{ id: 'belt_pouch' }, { id: 'leather_quiver' }, { id: 'leather_bag' }]),
    ],
  },
  // The traders of the hamlets, by what each lives on (explore.js, shopOf; the farmers' is the trader of always, 'viajero'). Each hamlet
  // has its own prices
  hamlet_fishing: { hours: [7, 21], stock: [{ id: 'cana' }, { id: 'worm' }, { id: 'spoon' }, { id: 'jig' }, { id: 'landing_net' }, { id: 'sardina' }, { id: 'trucha' }, { id: 'salt' }, { id: 'cuerda' }, { plan: 'barca', price: 4800 }] },
  hamlet_shepherds: { hours: [7, 21], stock: [{ id: 'lana' }, { id: 'lana_fina' }, { id: 'queso' }, { id: 'queso_cabra' }, { id: 'leche_cabra' }, { id: 'fieltro' }, { id: 'cuero' }, { id: 'heno' }, { id: 'lasso' }, { id: 'caballo' }] },
  hamlet_woodcutters: { hours: [7, 21], stock: [{ id: 'madera' }, { id: 'tablas' }, { id: 'carbon' }, { id: 'hacha_hierro' }, { id: 'bellota' }, { id: 'semilla_manzano' }, { id: 'cuerda' }, { id: 'antorcha' }, { plan: 'wheelbarrow', price: 2200 }] },
  hamlet_miners: { hours: [7, 21], stock: [{ id: 'antorcha' }, { id: 'cuerda' }, { id: 'pico_hierro' }, { id: 'pala_hierro' }, { id: 'carbon' }, { id: 'piedra' }, { id: 'lingote_cobre' }, { id: 'lingote_hierro' }, { id: 'pocion' }] },
  dani: {
    get title() { return t('shop.title.dani'); }, hours: [10, 19],
    stock: [{ id: 'maceta' }, { id: 'alfombra' }, { id: 'lampara' }, { id: 'caballo' },
      ...plans({ mesa_baja: 60, mesa_grande: 120, sillon: 220, sofa: 300, comoda: 250, armario: 280, vitrina: 200, encimera: 90, alacena: 140, mueble_bano: 110, fregadero: 180, lavabo: 180, inodoro: 180, banera: 320, wheelbarrow: 250, cart: 600, display_shelf: 90, goods_crate: 50, desk: 180, wedding_arch: 300 })],
  },
};
// Medicines (medicine.js): a box of painkillers and a course of antibiotics at Rosa's, with the health kit
SHOPS.rosa.stock.push({ id: 'lamp_oil' });   // (lamp oil by the bottle, for the clay oil lamp: items.js OIL_ITEMS)
if (!apagada('medicinas')) SHOPS.rosa.stock.push({ id: 'painkiller' }, { id: 'antibiotic' });
// The doctor's pharmacy counter (medic.js; ?medico=0: none): Octavio sells it at his desk in the clinic (talk.js 'pharmacy':
// his consulting hours, not these). The health kit at Rosa's prices, and the medicines (medicine.js; ?medicinas=0: not these,
// a little cheaper than Rosa's); it buys back only what it sells
if (!apagada('medico')) SHOPS.pharmacy = {
  get title() { return t('shop.title.pharmacy'); }, hours: [0, 24],
  stock: [{ id: 'bandage' }, { id: 'disinfectant' }, { id: 'suture_kit' }, { id: 'splint' },
    ...(apagada('medicinas') ? [] : [{ id: 'painkiller' }, { id: 'antibiotic' }]), { plan: 'jar_shelf', price: 900 }],
};
// (and Nilo sells the plans of the village's pharmacy and notary's office: houseplans.js)
if (!apagada('medico')) SHOPS.nilo.stock.push({ house: 'pharmacy' });
if (!apagada('lots')) SHOPS.nilo.stock.push({ house: 'notary' });
// Folk remedies (remedios): Rosa sells the dried herbs and the bark, for who has none nearby (?remedios=0: not on her stall)
if (!apagada('remedios')) SHOPS.rosa.stock.push({ id: 'chamomile' }, { id: 'mint' }, { id: 'willow_bark' });
// Knives (knives.js): Bruno forges and sells both (?cuchillos=0: not in his window)
// (the spare parts and the spanners for the vehicles, workshop.js: ?averias=0, not sold)
if (!apagada('averias')) SHOPS.bruno.stock.push({ id: 'spare_tyre' }, { id: 'engine_parts' }, { id: 'lamp_unit' }, { id: 'wrench' });
// The mobile phone (phone.js; ?telefono=0: not on her stall)
if (!apagada('telefono')) SHOPS.rosa.stock.push({ id: 'phone' });
// (a paper map, src/papermap.js: Nilo, who sells the plans, sells it too; ?mapapapel=0, not)
if (!apagada('mapapapel')) SHOPS.nilo.stock.push({ id: 'paper_map' });
if (!apagada('cuchillos')) SHOPS.bruno.stock.push({ id: 'hunting_knife' }, { id: 'kitchen_knife' });
// More boats (ROADMAP FASE 6, boats.js): Lía and the fishing hamlets sell the plans of the sailing dinghy and the motorboat
if (!apagada('masbarcos')) for (const s of [SHOPS.lia, SHOPS.hamlet_fishing]) s.stock.push({ plan: 'sailboat', price: 9000 }, { plan: 'motorboat', price: 18000 });
// The gun counter (firearms.js; ?armas=0: none): Bruno's guns and ammunition, sold at a counter a player built, only to who holds
// the weapons licence (firearms.js checks it before the window opens). It buys back only what it sells
if (!apagada('armas')) SHOPS.gunsmith = {
  get title() { return t('shop.title.gunsmith'); }, hours: [0, 24],
  stock: [{ id: 'hunting_rifle' }, { id: 'shotgun' }, { id: 'rifle_cartridge' }, { id: 'shotgun_shell' }],
};

// The clothes shop (clothesshop.js; ?tiendaropa=0: none): sold at a clothes counter a player built, by its shop assistant in
// shop hours. The garments the game has by the village season (as Marta's: 0 spring … 3 winter), the everyday ones all year;
// Marta's winter pieces a little dearer than at her tavern seat (a shop has its rent), the rest at a village tailor's price.
// It buys back only clothes and cloth (bizrules.js)
if (!apagada('tiendaropa')) SHOPS.clothier = {
  get title() { return t('shop.title.clothier'); }, hours: [9, 20],
  stock: [
    // the cold months
    { id: 'wool_coat', seasons: [2, 3] }, { id: 'sheepskin_jacket', seasons: [3] }, { id: 'lined_boots', seasons: [3] },
    { id: 'gloves', seasons: [2, 3] }, { id: 'gorro', seasons: [2, 3] }, { id: 'wool_socks', seasons: [2, 3] },
    // the warm ones
    { id: 'linen_shirt', seasons: [0, 1] }, { id: 'sombrero', seasons: [0, 1] }, { id: 'falda', seasons: [0, 1] },
    { id: 'shorts', seasons: [0, 1] }, { id: 'cap', seasons: [0, 1, 2] }, { id: 'dress', seasons: [0, 1, 2] },
    // (more for the cold and the rain)
    { id: 'wool_jumper', seasons: [2, 3] }, { id: 'scarf', seasons: [2, 3] }, { id: 'long_coat', seasons: [2, 3] }, { id: 'raincoat', seasons: [0, 2, 3] },
    // all year
    { id: 'rolled_shirt' }, { id: 'jeans' }, { id: 'cargo_trousers' }, { id: 'dungarees' }, { id: 'long_skirt' },
    { id: 'denim_jacket' }, { id: 'leather_jacket' }, { id: 'trainers' },
    { id: 'camisa' }, { id: 'pantalon' }, { id: 'tunica' }, { id: 'tunica_larga' },
    { id: 'chaleco' }, { id: 'delantal' }, { id: 'botas' }, { id: 'calcetines' }, { id: 'hijab' },
    { id: 'camiseta_interior' }, { id: 'calzoncillos' }, { id: 'bragas' },
    { id: 'lazo' }, { id: 'diadema' }, { id: 'horquillas' },
    ...costumes(),
  ],
};

// The village bakery (bakery.js; ?panaderia=0: none): Tomasa's bread, rolls and cakes at her counter, from 7 to 14, a little
// cheaper than the loaf at Rosa's or the tavern (it is hers, and still warm); and the plan of her shelf of loaves
if (!apagada('panaderia')) SHOPS.baker = {
  get title() { return t('shop.title.baker'); }, hours: [7, 14],
  stock: [{ id: 'pan' }, { id: 'bread_roll' }, { id: 'sponge_cake' }, { id: 'tarta_calabaza', seasons: [2] },
    { id: 'tostada_miel' }, { id: 'harina' }, { plan: 'bread_shelf', price: 900 }],
};

// ---------- no resale for profit ----------
// The discounts that lower a stall's price (ui/shop.js discount): the reputation's (k, the buyer's own: reputation.js buyFactor),
// Rosa's to a friend (flags.descuento) and a hamlet's, the cheapest of them (explore.js openShop: 0.85 to 1.15)
export const ROSA_DISCOUNT = 0.9;
const HAMLET_LOW = 0.85;
let stallLows = null;   // id → [Rosa's price, the hamlets' least, the other stalls' least], before any discount
// (a hamlet's own cheaper goods and its market day, hamletlife.js: the least factor a hamlet's stall can take off that thing on top
// of HAMLET_LOW; null, none: ?aldeasvivas=0, as before)
let hamletLow = null;
export const setHamletLow = f => { hamletLow = f; stallLows = null; };
// (Rosa's goods that the hamlets send the village, hamletlife.js: the least factor its stock can take off them; null, none)
let villageLow = null;
export const setVillageLow = f => { villageLow = f; stallLows = null; };
// The least one can be bought for at any stall, with those discounts, rounded as the shop rounds (Infinity: no stall sells it).
// The pedlar's goods are left out: they change by the day and always cost more than buyPrice (travellers.js goodsOf)
export function lowestBuyPrice(id, k = 1, rosaK = ROSA_DISCOUNT) {
  if (!stallLows) {   // (once, at the first sale: by then explore.js has added the hamlets' trader, SHOPS.viajero)
    stallLows = new Map();
    for (const [sid, S] of Object.entries(SHOPS)) {
      if (sid === 'pedlar') continue;
      const i = sid === 'rosa' ? 0 : sid === 'viajero' || sid.startsWith('hamlet_') ? 1 : 2;
      for (const e of S.stock) {
        if (!e.id || e.refill || !ITEMS[e.id]) continue;
        const L = stallLows.get(e.id) || [Infinity, Infinity, Infinity];
        L[i] = Math.min(L[i], (e.price ?? buyPrice(e.id)) * (i === 1 && hamletLow ? hamletLow(sid, e.id) : 1) * (i === 0 && villageLow ? villageLow(e.id) : 1));
        stallLows.set(e.id, L);
      }
    }
  }
  const L = stallLows.get(id);
  return L ? Math.min(Math.round(L[0] * k * rosaK), Math.round(L[1] * k * HAMLET_LOW), Math.round(L[2] * k)) : Infinity;
}
// The first price no NPC pays for one of that stack (s, optional): the least it is sold for; a fish's by its weight (a stall's
// is a typical one: catch.js stamp)
export function resaleLine(id, s, k = 1, rosaK = ROSA_DISCOUNT) {
  const low = Math.min(lowestBuyPrice(id, k, rosaK), handLow(id, k, rosaK));
  return low !== Infinity && s && isFish(id) ? Math.max(1, Math.floor(low * unitG(s) / typicalG(id))) : low;
}
// The least one costs made from things all bought at stalls, with those discounts, rounded up (Infinity: some of what goes into
// every recipe of it is not sold anywhere). Under the line too: flour bought at the bakery and baked into rolls is not worth more
// to anybody than the flour was, or three rolls sold (to a shop, or to your own business's customers: bizrules.js stallPrice)
// would give back more than the flour cost. What is made of your own wheat, eggs or honey keeps its price
const madeBy = new Map();   // id → the recipes that make it
function madeLow(id, k, rosaK, depth = 0) {
  if (depth > 3) return Infinity;   // (and no recipe goes round in a circle)
  let L = madeBy.get(id);
  if (!L) madeBy.set(id, L = RECIPES.filter(r => r.out === id && r.n > 0 && r.ins?.length));
  let best = Infinity;
  for (const r of L) {
    let sum = 0;
    for (const [i, n] of r.ins) {
      const c = Math.min(lowestBuyPrice(i, k, rosaK), madeLow(i, k, rosaK, depth + 1));
      if (c === Infinity) { sum = Infinity; break; }
      sum += c * n;
    }
    if (sum / r.n < best) best = sum / r.n;
  }
  return best === Infinity ? best : Math.ceil(best);
}
// ... and the work of whoever made it, that is worth something too: what is made of bought things, HANDS of what it is given for at
// least; but with no more than WORK times what its materials cost (and LEAST more), or a chimney of two euros of stones would be a wage
const HANDS = 0.7, WORK = 3, LEAST = 100;
const handLow = (id, k, rosaK) => { const m = madeLow(id, k, rosaK); return m === Infinity ? m : Math.max(m, Math.min(Math.round(priceOf(id) * HANDS), m * WORK + LEAST)); };
// What an NPC gives for one, at most: p (what it would give else), held below that line (0: nothing)
export function resaleCap(id, p, s, k = 1, rosaK = ROSA_DISCOUNT) {
  if (!RESALE_ON || !(p > 0)) return p;
  const line = resaleLine(id, s, k, rosaK);
  return line === Infinity ? p : Math.max(0, Math.min(p, line - 1));
}
