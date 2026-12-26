// Economy: what each thing is worth when selling it and what it costs to buy it in the neighbours' shops.
import { ITEMS, CROPS, FISH } from './items.js';
import { seedOf } from './cropdata.js';
import { t } from './i18n.js';
import { RECIPES } from './recipes.js';
import { RACES, RACE_IDS } from './horsebreeds.js';
import { hooks, isFish, unitG, typicalG, freshK, stateOf, spoiled } from './catch.js';
import { sellCoins, buyCoins, refillCoins } from './prices.js';
import { apagada } from './opciones.js';
import { feastsOfCostume } from './festivals.js';

// No resale for profit (ROADMAP FASE 3 «Economía realista»; ?reventa=0: the old prices, below): what an NPC gives for a thing
// is always below the least it can be bought for at any stall, so nothing bought is worth selling again (resaleCap). A few stall
// prices go up with it (fair()), where the old one sat below what the thing is worth when made, caught or raised: the hamlets'
// fish, fine wool, felt and goat's cheese and milk, Anselmo's beer and dice
export const RESALE_ON = !apagada('reventa');
const fair = (was, now) => (RESALE_ON ? now : was);

const BASE = {
  madera: 2, piedra: 2, clay: 1, brick: 3, fibra: 2, carbon: 6, cobre: 10, hierro: 18, oro: 40, bellota: 5, pina: 5,
  coco: 15, harina: 30, manzana: 12, pear: 16, cherry: 9, bayas: 6, pulpa: 10, huevo: 20, leche: 30, lana: 45, miel: 40, tablas: 2, abono: 6,
  amatista: 80, esmeralda: 140, rubi: 200, diamante: 400, fosil_concha: 60, fosil_hueso: 120, fosil_ambar: 150,
  calavera: 30, moneda_antigua: 100, lingote_cobre: 36, lingote_hierro: 57, lingote_oro: 114,
  pocion_rapidez: 60, pocion_fuerza: 80, pocion_resistencia: 90, pocion_regeneracion: 90,
  carne_ave: 14, carne_conejo: 16, carne_vaca: 30, carne_cordero: 26, carne_cabra: 24, carne_cerdo: 26, carne_venado: 30, carne_jabali: 30, piel: 20, wolf_hide: 80, wolf_rug: 120, hueso: 6, manteca: 14, seal_meat: 24, seal_roast: 60, seal_blubber: 12, lamp_oil: 16, oil_lamp: 30, asta: 60, colmillo: 45,
  huevo_pato: 35, huevo_oro: 300, plumas: 12, leche_cabra: 40, nata: 60, lana_fina: 140, angora: 55, trufa: 250, heno: 3, straw: 2, manure: 2, glass: 4, cloche: 9,
  // Thirst and diving: what the sea bed gives (Rosa buys it all), and what is made, below what the shops sell it for
  seashell: 5, pearl: 180, mussel: 4, seaweed: 2, canteen: 24, water_jug: 20, apple_juice: 30,
  // The body (Plan E §2.3): soap sells for less than Rosa asks
  soap: 10,
  ice_block: 1,
  bandage: 5, disinfectant: 15, suture_kit: 20, splint: 12,
  tattoo_kit: 70, tattoo_ink: 10,   // (tattooist.js)
  painkiller: 8, antibiotic: 25,   // (medicine.js)
  phone: 120,   // (phone.js: second hand, well below Rosa's price)
  // Folk remedies (remedios): the herbs, the infusions and the honey poultice
  chamomile: 2, mint: 2, willow_bark: 2, chamomile_tea: 6, mint_tea: 6, willow_tea: 6, poultice: 18,
  // The hunt (Plan R3-4): what Rosa gives for Paco's things, far below what he asks for the call
  deer_call: 90, hunting_horn: 70,
  // Knives (knives.js): what Rosa gives, below what Bruno asks
  hunting_knife: 45, kitchen_knife: 30,
  // Firearms (firearms.js): what Rosa gives, far below the gun counter's prices
  hunting_rifle: 220, shotgun: 160, rifle_cartridge: 1, shotgun_shell: 1,
  // The legends' trophies (legendtrophy.js): far above any ordinary hide, antlers or tusks; mounted, or made a rug, more still
  legend_stag_hide: 400, legend_boar_hide: 300, legend_stag_head: 600, legend_boar_head: 450, legend_stag_mount: 950, legend_boar_mount: 750, legend_stag_rug: 700, legend_boar_rug: 550,
  // Tackle (Plan R1-2): all of it sells for less than Lía asks
  worm: 1, cut_bait: 3, spoon: 12, jig: 15, fish_trap: 20,
  // The catch (Plan R1-3): what each of these is worth when it does not say what fish it was (stackPrice)
  salt: 3, rotten_fish: 2, fillet: 40, salted_fish: 120,
  // Motor vehicles (Phase 1): their prices are in cents, in prices.js
  fuel_can: sellCoins('fuel_can'), fuel_can_empty: sellCoins('fuel_can_empty'),
};
// A bite takes 15-60 s (fishwater.js), not 2-7 s as before 2026-11-24: each fish is worth more, so that an hour of ordinary
// fishing earns about 70 % of what it did and a good dusk more than that (measured: pruebas.js, «fish (english): income»)
export const FISH_PRICE_K = 5;
const cache = new Map();
// (the feasts' costumes, costumes.js: each on sale only while its festival lasts, festivals.js (feasts: their ids; the shop
// shows it on those days, ui/shop.js), k times the price)
const COSTUME_PRICE = { costume_ghost: 45, costume_scarecrow: 70, costume_witch: 110, costume_vampire: 130, costume_pirate: 95, costume_skeleton: 90, costume_animal: 85, costume_pumpkin: 60,
  costume_shepherd: 70, costume_king: 140, costume_angel: 100, costume_snowman: 110, costume_reindeer: 80, costume_farmer: 65, costume_grape_picker: 75 };
const costumes = k => Object.entries(COSTUME_PRICE).map(([id, price]) => ({ id, price: Math.round(price * k), feasts: feastsOfCostume(id) }));
const plans = list => Object.entries(list).map(([plan, price]) => ({ plan, price }));

// Precio de venta de un objeto (0 si no se vende; of fish, a typical one, fresh: stackPrice for a stack of them)
export function priceOf(id) {
  if (cache.has(id)) return cache.get(id);
  cache.set(id, 0);   // contra recetas circulares
  const def = ITEMS[id];
  let p = BASE[id];
  if (p === undefined) {
    if (CROPS[id]) p = CROPS[id].price;
    else if (def.seed) p = Math.round(CROPS[def.seed].price * 0.2);
    else if (FISH[id]) p = Math.round((FISH[id].rare ? 400 : 15 + FISH[id].size * 9 + FISH[id].dif * 80) * FISH_PRICE_K);   // (the harder ones are worth more)
    else {
      const r = RECIPES.find(r => r.out === id);
      p = r ? Math.round((r.ins.reduce((t, [i, n]) => t + priceOf(i) * n, 0) / r.n) * (def.food ? 1.5 : def.tool ? 0.5 : 1.3) + (def.food ? 8 : 2)) : 5;
    }
  }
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
export const buyPrice = id => Math.max(5, Math.round(priceOf(id) * 2.5));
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
      ...Object.keys(CROPS).map(c => ({ id: seedOf(c), seasons: CROPS[c].glass ? [...CROPS[c].seasons, ...CROPS[c].glass] : CROPS[c].seasons, price: CROPS[c].seed ?? Math.round(CROPS[c].price * 0.5) })),
      { id: 'semilla_manzano', price: 120 }, { id: 'pear_sapling', price: 140 }, { id: 'cherry_sapling', price: 160 }, { id: 'abono', price: 25 },
      { animal: 'gallina', name: 'Gallina', price: 400 }, { animal: 'pato', name: 'Pato', price: 500 }, { animal: 'conejo', name: 'Conejo', price: 700 },
      { animal: 'cabra', name: 'Cabra', price: 1000 }, { animal: 'cerdo', name: 'Cerdo', price: 1300 }, { animal: 'oveja', name: 'Oveja', price: 1200 }, { animal: 'vaca', name: 'Vaca', price: 1500, project: 'mercado' },
      ...RACE_IDS.map(horse => ({ horse, price: RACES[horse].price })),
      { id: 'maceta', price: 90 }, { id: 'alfombra', price: 160 }, { id: 'lampara', price: 220 },
      { id: 'pan', price: 70 }, { id: 'manzana', price: 30 }, { id: 'soap', price: 25 }, { id: 'mochila', price: 200 }, { id: 'bandage', price: 15 }, { id: 'disinfectant', price: 45 }, { id: 'suture_kit', price: 60 }, { id: 'splint', price: 40 },
      { id: 'salt', price: 8 },
    ],
  },
  anselmo: {
    get title() { return t('shop.title.anselmo'); }, hours: [10, 26],
    stock: [{ id: 'cerveza', price: fair(45, 50) }, { id: 'sidra', price: 40 }, { id: 'apple_juice', price: 35 }, { id: 'hidromiel', price: 90 }, { id: 'pan', price: 70 }, { id: 'pollo_asado', price: 90 }, { id: 'estofado', price: 150 }, { id: 'filete', price: 130 }, { id: 'venado_asado', price: 160 }, { plan: 'taburete', price: 40 }, { plan: 'barra', price: 90 }, { plan: 'barril', price: 160 }, { id: 'dice', price: fair(40, 85) }, { id: 'tile_box', price: 60 }, { plan: 'game_table', price: 200 }, { plan: 'barber_chair', price: 220 }, { plan: 'tattoo_chair', price: 240 }, { id: 'tattoo_kit', price: 180 }, { id: 'tattoo_ink', price: 35 }],
  },
  bruno: {
    get title() { return t('shop.title.bruno'); }, hours: [8, 17],
    stock: [{ id: 'carbon', price: 18 }, { id: 'piedra', price: 6 }, { id: 'lingote_cobre', price: 90 }, { id: 'lingote_hierro', price: 160 }, { id: 'antorcha', price: 15 }, { id: 'espada', price: 450 }, { id: 'pico_hierro', price: 400 }, { id: 'hacha_hierro', price: 400 }, { id: 'guadana_hierro', price: 400 }, { id: 'azada_hierro', price: 400 }, { id: 'pala_hierro', price: 400 }, { id: 'hammer', price: 60 }, { id: 'herraduras', price: 350 }, { id: 'arco', price: 300 }, { id: 'flecha', price: 8 },
      // (a can of diesel for the vehicles: its price in cents in prices.js, turned into coins here; an empty one filled again:
      // no id, so that what goes by a stock's ids (bizrules.js stallPrice, talktopics.js) does not take it for one sold)
      { id: 'fuel_can', price: buyCoins('fuel_can') }, { refill: 'fuel_can_empty', gives: 'fuel_can', price: refillCoins('fuel_can') }],
  },
  // (Lía's canteen is sold empty: shop stacks carry no sips)
  lia: {
    get title() { return t('shop.title.lia'); }, hours: [6, 20],
    stock: [{ id: 'cana', price: 150 }, { id: 'cana_fibra', price: 1500 }, { id: 'regadera', price: 200 }, { id: 'canteen', price: 60 }, { plan: 'barca', price: 600 }, { id: 'sardina', price: 400 },
      { id: 'worm', price: 2 }, { id: 'spoon', price: 25 }, { id: 'jig', price: 30 }, { id: 'landing_net', price: 120 }, { id: 'fish_trap', price: 80 }, { id: 'salt', price: 8 }],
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
      { id: 'wool_coat', price: 450, seasons: [2, 3] }, { id: 'sheepskin_jacket', price: 600, seasons: [3] },
      { id: 'wool_socks', price: 90, seasons: [2, 3] }, { id: 'lined_boots', price: 280, seasons: [3] }, { id: 'gloves', price: 140, seasons: [2, 3] }, { id: 'gorro', price: 120, seasons: [2, 3] },
      { id: 'linen_shirt', price: 120, seasons: [0, 1] }, { id: 'sombrero', seasons: [0, 1] },
      { id: 'wool_jumper', price: 260, seasons: [2, 3] }, { id: 'scarf', price: 130, seasons: [2, 3] }, { id: 'long_skirt', price: 150 },
      // (her wool at a knitter's price, not buyPrice's 113: the socks are made of one and must cost more than it)
      { id: 'leather_apron', price: 220 }, { id: 'lana', price: 60 }, { id: 'tela' },
      // (the backpacks too, also made by hand / at the telar: the small one at Rosa's as well)
      { id: 'mochila', price: 180 }, { id: 'mochila_grande', price: 650 },
      ...costumes(1),
      // (ROADMAP F5: the leather ones sewn from a hide; ?cuero=0: not sold)
      ...(apagada('cuero') ? [] : [{ id: 'belt_pouch', price: 70 }, { id: 'leather_quiver', price: 120 }, { id: 'leather_bag', price: 380 }]),
    ],
  },
  // The traders of the hamlets, by what each lives on (explore.js, shopOf; the farmers' is the trader of always, 'viajero'). Each hamlet
  // has its own prices
  hamlet_fishing: { hours: [7, 21], stock: [{ id: 'cana', price: 150 }, { id: 'worm', price: 2 }, { id: 'spoon', price: 25 }, { id: 'jig', price: 30 }, { id: 'landing_net', price: 120 }, { id: 'sardina', price: fair(60, 380) }, { id: 'trucha', price: fair(110, 700) }, { id: 'salt', price: 8 }, { id: 'cuerda', price: 14 }, { plan: 'barca', price: 480 }] },
  hamlet_shepherds: { hours: [7, 21], stock: [{ id: 'lana', price: 60 }, { id: 'lana_fina', price: fair(110, 220) }, { id: 'queso', price: 120 }, { id: 'queso_cabra', price: fair(140, 160) }, { id: 'leche_cabra', price: fair(45, 50) }, { id: 'fieltro', price: fair(90, 200) }, { id: 'cuero', price: 70 }, { id: 'heno', price: 12 }, { id: 'lasso', price: 90 }, { id: 'caballo', price: 2600 }] },
  hamlet_woodcutters: { hours: [7, 21], stock: [{ id: 'madera', price: 9 }, { id: 'tablas', price: 6 }, { id: 'carbon', price: 14 }, { id: 'hacha_hierro', price: 380 }, { id: 'bellota', price: 8 }, { id: 'semilla_manzano', price: 85 }, { id: 'cuerda', price: 14 }, { id: 'antorcha', price: 12 }, { plan: 'wheelbarrow', price: 220 }] },
  hamlet_miners: { hours: [7, 21], stock: [{ id: 'antorcha', price: 10 }, { id: 'cuerda', price: 14 }, { id: 'pico_hierro', price: 380 }, { id: 'pala_hierro', price: 380 }, { id: 'carbon', price: 14 }, { id: 'piedra', price: 5 }, { id: 'lingote_cobre', price: 80 }, { id: 'lingote_hierro', price: 150 }, { id: 'pocion', price: 120 }] },
  dani: {
    get title() { return t('shop.title.dani'); }, hours: [10, 19],
    stock: [{ id: 'maceta', price: 80 }, { id: 'alfombra', price: 140 }, { id: 'lampara', price: 200 }, { id: 'caballo', price: 3000 },
      ...plans({ mesa_baja: 60, mesa_grande: 120, sillon: 220, sofa: 300, comoda: 250, armario: 280, vitrina: 200, encimera: 90, alacena: 140, mueble_bano: 110, fregadero: 180, lavabo: 180, inodoro: 180, banera: 320, wheelbarrow: 250, cart: 600, display_shelf: 90, goods_crate: 50, desk: 180, wedding_arch: 300 })],
  },
};
// Medicines (medicine.js): a box of painkillers and a course of antibiotics at Rosa's, with the health kit
SHOPS.rosa.stock.push({ id: 'lamp_oil', price: 22 });   // (lamp oil by the bottle, for the clay oil lamp: items.js OIL_ITEMS)
if (!apagada('medicinas')) SHOPS.rosa.stock.push({ id: 'painkiller', price: 25 }, { id: 'antibiotic', price: 80 });
// The doctor's pharmacy counter (medic.js; ?medico=0: none): Octavio sells it at his desk in the clinic (talk.js 'pharmacy':
// his consulting hours, not these). The health kit at Rosa's prices, and the medicines (medicine.js; ?medicinas=0: not these,
// a little cheaper than Rosa's); it buys back only what it sells
if (!apagada('medico')) SHOPS.pharmacy = {
  get title() { return t('shop.title.pharmacy'); }, hours: [0, 24],
  stock: [{ id: 'bandage', price: 15 }, { id: 'disinfectant', price: 45 }, { id: 'suture_kit', price: 60 }, { id: 'splint', price: 40 },
    ...(apagada('medicinas') ? [] : [{ id: 'painkiller', price: 18 }, { id: 'antibiotic', price: 70 }]), { plan: 'jar_shelf', price: 90 }],
};
// (and Nilo sells the plans of the village's pharmacy and notary's office: houseplans.js)
if (!apagada('medico')) SHOPS.nilo.stock.push({ house: 'pharmacy' });
if (!apagada('lots')) SHOPS.nilo.stock.push({ house: 'notary' });
// Folk remedies (remedios): Rosa sells the dried herbs and the bark, for who has none nearby (?remedios=0: not on her stall)
if (!apagada('remedios')) SHOPS.rosa.stock.push({ id: 'chamomile', price: 8 }, { id: 'mint', price: 8 }, { id: 'willow_bark', price: 8 });
// Knives (knives.js): Bruno forges and sells both (?cuchillos=0: not in his window)
// (the spare parts and the spanners for the vehicles, workshop.js: ?averias=0, not sold)
if (!apagada('averias')) SHOPS.bruno.stock.push({ id: 'spare_tyre', price: 120 }, { id: 'engine_parts', price: 260 }, { id: 'lamp_unit', price: 60 }, { id: 'wrench', price: 90 });
// The mobile phone (phone.js; ?telefono=0: not on her stall)
if (!apagada('telefono')) SHOPS.rosa.stock.push({ id: 'phone', price: 350 });
// (a paper map, src/papermap.js: Nilo, who sells the plans, sells it too; ?mapapapel=0, not)
if (!apagada('mapapapel')) SHOPS.nilo.stock.push({ id: 'paper_map', price: 60 });
if (!apagada('cuchillos')) SHOPS.bruno.stock.push({ id: 'hunting_knife', price: 160 }, { id: 'kitchen_knife', price: 110 });
// More boats (ROADMAP FASE 6, boats.js): Lía and the fishing hamlets sell the plans of the sailing dinghy and the motorboat
if (!apagada('masbarcos')) for (const s of [SHOPS.lia, SHOPS.hamlet_fishing]) s.stock.push({ plan: 'sailboat', price: 900 }, { plan: 'motorboat', price: 1800 });
// The gun counter (firearms.js; ?armas=0: none): Bruno's guns and ammunition, sold at a counter a player built, only to who holds
// the weapons licence (firearms.js checks it before the window opens). It buys back only what it sells
if (!apagada('armas')) SHOPS.gunsmith = {
  get title() { return t('shop.title.gunsmith'); }, hours: [0, 24],
  stock: [{ id: 'hunting_rifle', price: 650 }, { id: 'shotgun', price: 480 }, { id: 'rifle_cartridge', price: 4 }, { id: 'shotgun_shell', price: 3 }],
};

// The clothes shop (clothesshop.js; ?tiendaropa=0: none): sold at a clothes counter a player built, by its shop assistant in
// shop hours. The garments the game has by the village season (as Marta's: 0 spring … 3 winter), the everyday ones all year;
// Marta's winter pieces a little dearer than at her tavern seat (a shop has its rent), the rest at a village tailor's price.
// It buys back only clothes and cloth (bizrules.js)
if (!apagada('tiendaropa')) SHOPS.clothier = {
  get title() { return t('shop.title.clothier'); }, hours: [9, 20],
  stock: [
    // the cold months
    { id: 'wool_coat', price: 480, seasons: [2, 3] }, { id: 'sheepskin_jacket', price: 640, seasons: [3] }, { id: 'lined_boots', price: 300, seasons: [3] },
    { id: 'gloves', price: 150, seasons: [2, 3] }, { id: 'gorro', price: 130, seasons: [2, 3] }, { id: 'wool_socks', price: 95, seasons: [2, 3] },
    // the warm ones
    { id: 'linen_shirt', price: 125, seasons: [0, 1] }, { id: 'sombrero', price: 70, seasons: [0, 1] }, { id: 'falda', price: 95, seasons: [0, 1] },
    { id: 'shorts', price: 80, seasons: [0, 1] }, { id: 'cap', price: 55, seasons: [0, 1, 2] }, { id: 'dress', price: 170, seasons: [0, 1, 2] },
    // (more for the cold and the rain)
    { id: 'wool_jumper', price: 275, seasons: [2, 3] }, { id: 'scarf', price: 135, seasons: [2, 3] }, { id: 'long_coat', price: 560, seasons: [2, 3] }, { id: 'raincoat', price: 320, seasons: [0, 2, 3] },
    // all year
    { id: 'rolled_shirt', price: 110 }, { id: 'jeans', price: 160 }, { id: 'cargo_trousers', price: 170 }, { id: 'dungarees', price: 210 }, { id: 'long_skirt', price: 150 },
    { id: 'denim_jacket', price: 240 }, { id: 'leather_jacket', price: 520 }, { id: 'trainers', price: 190 },
    { id: 'camisa', price: 100 }, { id: 'pantalon', price: 110 }, { id: 'tunica', price: 130 }, { id: 'tunica_larga', price: 170 },
    { id: 'chaleco', price: 90 }, { id: 'delantal', price: 60 }, { id: 'botas', price: 220 }, { id: 'calcetines', price: 25 }, { id: 'hijab', price: 60 },
    { id: 'camiseta_interior', price: 30 }, { id: 'calzoncillos', price: 20 }, { id: 'bragas', price: 20 },
    { id: 'lazo', price: 15 }, { id: 'diadema', price: 20 }, { id: 'horquillas', price: 10 },
    ...costumes(1.1),
  ],
};

// The village bakery (bakery.js; ?panaderia=0: none): Tomasa's bread, rolls and cakes at her counter, from 7 to 14, a little
// cheaper than the loaf at Rosa's or the tavern (it is hers, and still warm); and the plan of her shelf of loaves
if (!apagada('panaderia')) SHOPS.baker = {
  get title() { return t('shop.title.baker'); }, hours: [7, 14],
  stock: [{ id: 'pan', price: 55 }, { id: 'bread_roll', price: 18 }, { id: 'sponge_cake', price: 140 }, { id: 'tarta_calabaza', price: 150, seasons: [2] },
    { id: 'tostada_miel', price: 60 }, { id: 'harina', price: 40 }, { plan: 'bread_shelf', price: 90 }],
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
  const low = Math.min(lowestBuyPrice(id, k, rosaK), madeLow(id, k, rosaK));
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
// What an NPC gives for one, at most: p (what it would give else), held below that line (0: nothing)
export function resaleCap(id, p, s, k = 1, rosaK = ROSA_DISCOUNT) {
  if (!RESALE_ON || !(p > 0)) return p;
  const line = resaleLine(id, s, k, rosaK);
  return line === Infinity ? p : Math.max(0, Math.min(p, line - 1));
}
