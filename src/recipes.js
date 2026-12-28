// Recipes: what is crafted, where (by hand or at a station) and with what.
// A recipe unlocks when you have already had all its ingredients, except those someone teaches you (`teach`).
import { t, formatMessage } from './i18n.js';
import { ITEMS, itemNoun, FISH, RUG_MADE, rugId, ARMOR_PIECES, ARMOR_METALS } from './items.js';
import { small } from './catch.js';
import { GROW, seedOf } from './cropdata.js';
import { apagada } from './opciones.js';

export const STATIONS = {
  mano: { get name() { return t('station.hand'); } },
  banco: { get name() { return ITEMS.banco.name; } },
  cantero: { get name() { return ITEMS.cantero.name; }, fem: true },
  horno: { get name() { return ITEMS.horno.name; } },
  yunque: { get name() { return ITEMS.yunque.name; } },
  telar: { get name() { return ITEMS.telar.name; } },
  cocina: { get name() { return ITEMS.cocina.name; }, fem: true },
  quesera: { get name() { return ITEMS.quesera.name; }, fem: true },
  alambique: { get name() { return ITEMS.alambique.name; } },
  noria: { get name() { return ITEMS.noria.name; }, fem: true },
};
// (the bakery's brick bread oven, bakery.js; ?panaderia=0: none. Its name from the language files)
if (!apagada('panaderia')) for (const id of ['bread_oven', 'windmill']) Object.defineProperty(STATIONS, id, { enumerable: true, value: { get name() { return ITEMS[id].name; } } });   // (and the windmill that grinds its flour: machines.js)
// «un banco de carpintero», «una mesa de cantero» (a carpenter's bench, a mason's table): for the notices
export const aStation = id => formatMessage('{s, a}', { s: itemNoun(id) });

const R = (station, out, n, ins, extra = {}) => ({ id: out, station, out, n, ins, ...extra });
// A rug of each size: it costs according to what it takes up (the 2×2 one, four times the 1×1 one). The list shows
// the 1×1 one and the size is chosen when crafting it (variant: the 1×1 rug it belongs to)
const rugs = (kind, ins) => RUG_MADE.map(size => { const a = size[0] * size[1]; return R('telar', rugId(kind, size), 1, ins.map(([id, n]) => [id, n * a]), a > 1 ? { variant: kind } : {}); });

export const RECIPES = [
  R('mano', 'tablas', 2, [['madera', 1]]),
  R('mano', 'cuerda', 1, [['fibra', 3]]),
  R('mano', 'site_pile', 1, [['tablas', 4]]),
  R('banco', 'ladder', 1, [['tablas', 4]]),   // (a builder's ladder and scaffold: a roof is done from up there, world/storey.js)
  R('banco', 'scaffold', 1, [['tablas', 6], ['cuerda', 1]]),   // (a pallet by a building site: its materials, PLAN-construccion-realista §1.3)
  R('mano', 'mochila', 1, [['fibra', 8], ['cuerda', 2]]),
  R('telar', 'mochila_grande', 1, [['cuero', 4], ['tela', 3], ['tablas', 2], ['cuerda', 3]]),
  R('mano', 'sombrero', 1, [['fibra', 6], ['cuerda', 1]]),
  R('mano', 'banco', 1, [['tablas', 6], ['piedra', 2]], { teach: 'Nilo' }),
  // The mason's table, by hand like the bench: with it nearby the stone things are built (pieces.js) and at it one
  // makes what is mostly of stone
  R('mano', 'cantero', 1, [['piedra', 8], ['tablas', 2]]),

  R('cantero', 'horno', 1, [['piedra', 14]]),
  R('banco', 'telar', 1, [['tablas', 8], ['cuerda', 4]]),
  R('banco', 'cocina', 1, [['piedra', 8], ['tablas', 4], ['lingote_cobre', 2]]),
  R('banco', 'silla', 1, [['tablas', 4]]),
  R('banco', 'mesa', 1, [['tablas', 6]]),
  R('banco', 'mesa_grande', 1, [['tablas', 12]]),
  R('banco', 'cofre', 1, [['tablas', 8]]),
  R('banco', 'estanteria', 1, [['tablas', 6]]),
  R('cantero', 'maceta', 1, [['piedra', 3], ['fibra', 2]]),
  R('banco', 'cama', 1, [['tablas', 6], ['tela', 2]]),
  R('banco', 'cama_doble', 1, [['tablas', 10], ['tela', 4]]),
  R('banco', 'sofa', 1, [['tablas', 8], ['tela', 4], ['fibra', 4]]),
  R('banco', 'sillon', 1, [['tablas', 4], ['tela', 3], ['fibra', 3]]),
  R('banco', 'mesa_baja', 1, [['tablas', 4]]),
  R('banco', 'mesita', 1, [['tablas', 5]]),
  R('banco', 'comoda', 1, [['tablas', 10]]),
  R('banco', 'cama_nino', 1, [['tablas', 5], ['tela', 2]]),
  R('banco', 'cuna', 1, [['tablas', 6], ['tela', 1]]),
  R('banco', 'alacena', 1, [['tablas', 8], ['piedra', 2]]),
  R('banco', 'armario', 1, [['tablas', 10], ['cuerda', 1]]),
  R('banco', 'mueble_bano', 1, [['tablas', 4], ['tela', 1]]),
  R('banco', 'ice_box', 1, [['tablas', 10], ['fibra', 6], ['lingote_hierro', 1]]),   // (double walls packed with fibre)
  R('banco', 'wash_tub', 1, [['tablas', 6], ['lingote_hierro', 1]]),
  R('cantero', 'chimenea', 1, [['piedra', 8]]),
  // (the fences and their gates are not crafted: they are built with B, with a bench nearby; see pieces.js)
  // Pictures: a frame of planks, the canvas of cloth and berries for the colours
  ...['cuadro_valle', 'cuadro_mar', 'cuadro_flores', 'cuadro_noche'].map(id => R('banco', id, 1, [['tablas', 1], ['tela', 1], ['bayas', 2]])),
  R('banco', 'encimera', 1, [['tablas', 5], ['piedra', 1]]),
  R('cantero', 'fregadero', 1, [['piedra', 8], ['tablas', 2], ['lingote_cobre', 1]]),
  R('cantero', 'banera', 1, [['piedra', 12], ['lingote_cobre', 2]]),
  R('cantero', 'inodoro', 1, [['piedra', 6], ['tablas', 1], ['lingote_cobre', 1]]),
  R('cantero', 'lavabo', 1, [['piedra', 5], ['lingote_cobre', 1], ['lingote_hierro', 1]]),
  R('banco', 'lampara', 1, [['lingote_cobre', 1], ['tablas', 1], ['carbon', 1]]),
  R('mano', 'antorcha', 3, [['madera', 1], ['carbon', 1]]),

  // (smelting ores and making charcoal takes its time and fuel: see machines.js)
  R('horno', 'yunque', 1, [['lingote_cobre', 3], ['piedra', 6]]),
  R('horno', 'frasco', 3, [['piedra', 2], ['carbon', 1]]),
  R('horno', 'glass', 2, [['piedra', 2], ['carbon', 1]]),
  R('horno', 'cloche', 1, [['glass', 2]]),
  R('yunque', 'alambique', 1, [['lingote_hierro', 2], ['piedra', 4], ['frasco', 1]]),
  R('banco', 'mapa_vacio', 1, [['tela', 2], ['carbon', 1]]),
  R('banco', 'noria', 1, [['tablas', 24], ['piedra', 12], ['lingote_hierro', 2]]),
  // (the well: in a 5-block hole dug with the shovel; the costly part is digging it. See scenes.js, fitWell)
  R('cantero', 'pozo', 1, [['piedra', 16], ['tablas', 6], ['cuerda', 3]]),
  // (the big well, on 2 × 2 tiles: three times the small one; digging its hole is four times the work)
  R('cantero', 'big_well', 1, [['piedra', 48], ['tablas', 18], ['cuerda', 9]]),
  // (the watchtowers: the same as the world's, so anyone may have theirs)
  R('cantero', 'watchtower', 1, [['piedra', 140], ['tablas', 24], ['lingote_hierro', 4]]),
  R('cantero', 'watchtower_tall', 1, [['piedra', 190], ['tablas', 30], ['lingote_hierro', 6]]),
  // (what the places of the world have: PLAN-R7 §3.6.1)
  // (the bell tower, as the Fadrí of Castelló: a village's work of a season)
  R('cantero', 'bell_tower', 1, [['piedra', 420], ['tablas', 60], ['lingote_hierro', 12], ['lingote_cobre', 16]]),
  ...['lighthouse', 'lighthouse_stone', 'lighthouse_black'].map(id => R('cantero', id, 1, [['piedra', 120], ['tablas', 16], ['lingote_hierro', 6], ['lingote_cobre', 4]])),
  R('mano', 'tent', 1, [['tela', 6], ['tablas', 4], ['cuerda', 2]]),
  R('mano', 'campfire', 1, [['piedra', 6], ['madera', 2]]),
  R('yunque', 'brazier', 1, [['lingote_hierro', 2], ['piedra', 4]]),
  R('banco', 'signpost', 1, [['tablas', 3]]),
  R('cantero', 'stone_bench', 1, [['piedra', 6]]),
  R('cantero', 'stone_trough', 1, [['piedra', 8]]),
  R('banco', 'jetty', 1, [['tablas', 24], ['madera', 8]]),
  R('banco', 'timber_bridge', 1, [['tablas', 20], ['madera', 10]]),
  R('cantero', 'stone_bridge', 1, [['piedra', 90]]),
  R('cantero', 'bell_frame', 1, [['piedra', 20], ['lingote_cobre', 4], ['tablas', 2]]),
  // (the village's plaza and market)
  R('banco', 'notice_board', 1, [['tablas', 8], ['carbon', 1]]),
  R('yunque', 'rural_mailbox', 1, [['lingote_hierro', 1], ['tablas', 2]]),
  R('banco', 'awning', 1, [['tela', 4], ['lingote_hierro', 1]]), R('banco', 'parasol', 1, [['tela', 3], ['tablas', 2]]), R('yunque', 'iron_bench', 1, [['lingote_hierro', 2], ['tablas', 3]]),
  R('yunque', 'litter_bin', 1, [['lingote_hierro', 1]]), R('yunque', 'bollard', 1, [['lingote_hierro', 1]]), R('yunque', 'traffic_light', 1, [['lingote_hierro', 3], ['lingote_cobre', 1], ['glass', 2]]), R('yunque', 'elevator', 1, [['lingote_hierro', 8], ['lingote_cobre', 2], ['glass', 4]]),   // (three/citypieces3d.js)
  R('cantero', 'stone_column', 1, [['piedra', 10]]), R('cantero', 'altar', 1, [['piedra', 16], ['tela', 1], ['lingote_cobre', 1], ['vela', 2]]), R('yunque', 'candle_stand', 1, [['lingote_hierro', 2], ['vela', 6]]),
  R('banco', 'theatre_seat', 1, [['tablas', 2], ['tela', 2]]), R('banco', 'stage_deck', 1, [['tablas', 5]]), R('banco', 'stage_curtain', 1, [['tela', 5], ['lingote_cobre', 1]]), R('banco', 'show_platform', 1, [['tablas', 3], ['lingote_hierro', 1]]),
  R('yunque', 'street_lamp', 1, [['lingote_hierro', 3], ['piedra', 2], ['glass', 1]]),
  R('banco', 'market_stall', 1, [['tablas', 16], ['tela', 3], ['cuerda', 1]]),
  R('cantero', 'plaza_fountain', 1, [['piedra', 60], ['lingote_cobre', 2]]),
  R('banco', 'net_rack', 1, [['tablas', 3], ['cuerda', 4]]),
  R('banco', 'fish_rack', 1, [['tablas', 3], ['cuerda', 2]]),
  R('banco', 'hide_rack', 1, [['tablas', 2], ['cuerda', 2], ['cuero', 1]]),
  R('mano', 'log_pile', 1, [['madera', 8]]),
  R('mano', 'firewood', 1, [['madera', 6]]),
  R('mano', 'plank_stack', 1, [['tablas', 12]]),
  R('banco', 'sawpit', 1, [['tablas', 8], ['madera', 2], ['lingote_hierro', 2]]),
  R('mano', 'chop_block', 1, [['madera', 2]]),
  R('mano', 'charcoal_clamp', 1, [['madera', 10]]),
  R('mano', 'charcoal_heap', 1, [['carbon', 6], ['fibra', 4]]),
  R('mano', 'hayrick', 1, [['heno', 12], ['tablas', 1]]),
  R('mano', 'hay_pile', 1, [['heno', 6]]),
  R('yunque', 'ore_cart', 1, [['tablas', 8], ['lingote_hierro', 3]]),
  R('yunque', 'rail', 1, [['lingote_hierro', 1], ['tablas', 1]]),
  R('mano', 'spoil_heap', 1, [['piedra', 12]]),
  R('banco', 'mine_front', 1, [['madera', 12], ['tablas', 8], ['piedra', 30]]),
  R('cantero', 'crypt_hatch', 1, [['piedra', 14]]),
  ...['up', 'trestle', 'side', 'keel', 'buried'].map(p => R('banco', `beached_${p}`, 1, [['tablas', 16], ['cuerda', 2]])),
  ...(apagada('puertas') ? [] : [R('banco', 'beached_hull', 1, [['tablas', 60], ['madera', 12], ['cuerda', 4]])]),   // (the big wreck, walked into: three/places3d.js wreckHull)
  R('banco', 'pennant', 1, [['tablas', 2], ['tela', 1]]),
  R('yunque', 'post_lantern', 1, [['lingote_hierro', 1], ['tablas', 1], ['carbon', 1]]),
  R('yunque', 'fuel_pump', 1, [['lingote_hierro', 6], ['lingote_cobre', 2], ['piedra', 8], ['glass', 1]]),   // (fuelpump.js)
  ...(apagada('gasolinera') ? [] : [R('yunque', 'fuel_station', 1, [['lingote_hierro', 16], ['lingote_cobre', 2], ['piedra', 12], ['glass', 1], ['tablas', 4]])]),   // (the pump under its canopy: fuelpump.js)
  // (the mechanic's workshop and its spare parts: workshop.js, carparts.js; ?averias=0, none)
  ...(apagada('averias') ? [] : [R('yunque', 'car_lift', 1, [['lingote_hierro', 14], ['lingote_cobre', 2], ['piedra', 6]]), R('yunque', 'tool_bench', 1, [['lingote_hierro', 3], ['tablas', 4]]),
    R('yunque', 'wrench', 1, [['lingote_hierro', 2]]), R('yunque', 'engine_parts', 1, [['lingote_hierro', 1], ['lingote_cobre', 1]]), R('yunque', 'lamp_unit', 1, [['glass', 1], ['lingote_cobre', 1]])]),
  ...(apagada('garaje') ? [] : [R('yunque', 'carport', 1, [['piedra', 40], ['tablas', 24], ['lingote_hierro', 6]])]),   // (the home garage, its steel door of iron: garage.js)
  R('mano', 'ivy', 1, [['fibra', 8]]),
  R('mano', 'sand_drift', 1, [['piedra', 6]]),
  R('mano', 'salt_lick', 1, [['piedra', 4], ['salt', 4]]),
  // (the harvest festival's dressing, items.js HARVEST_ITEMS)
  R('mano', 'straw_bale', 1, [['straw', 8], ['cuerda', 1]]),
  R('mano', 'pumpkin_pile', 1, [['calabaza', 5], ['straw', 2]]),
  R('mano', 'corn_sheaf', 1, [['maiz', 4], ['straw', 4], ['tablas', 1]]),
  R('banco', 'harvest_garland', 1, [['tablas', 3], ['straw', 3], ['fibra', 2], ['cuerda', 2]]),
  R('mano', 'apple_basket', 1, [['fibra', 6], ['manzana', 8]]),
  R('banco', 'harvest_cart', 1, [['tablas', 12], ['madera', 2], ['lingote_hierro', 2], ['calabaza', 3], ['straw', 6]]),

  R('telar', 'tela', 1, [['fibra', 4]]),
  R('telar', 'grain_sack', 2, [['tela', 2], ['cuerda', 1]]),   // (phase 4: sacks of 40, carry-items.js)
  R('telar', 'tela', 2, [['lana', 1]], { id: 'tela_lana' }),
  R('banco', 'regadera', 1, [['lingote_cobre', 1], ['tablas', 1]]),
  R('banco', 'cana', 1, [['tablas', 2], ['cuerda', 2]]),
  R('banco', 'landing_net', 1, [['tablas', 2], ['cuerda', 2]]),
  R('banco', 'fish_trap', 1, [['tablas', 3], ['cuerda', 2]]),
  R('banco', 'rod_rest', 1, [['tablas', 2]]),
  R('banco', 'jig', 2, [['plumas', 1], ['lingote_cobre', 1]]),
  R('yunque', 'spoon', 3, [['lingote_cobre', 1]]),
  R('banco', 'gallinero', 1, [['tablas', 20], ['fibra', 10]]),
  R('banco', 'establo', 1, [['tablas', 30], ['piedra', 20]]),
  R('banco', 'colmena', 1, [['tablas', 6], ['fibra', 4]]),
  R('banco', 'comedero', 1, [['tablas', 4]]),
  R('mano', 'compost_bin', 1, [['tablas', 6]]),
  R('mano', 'scarecrow', 1, [['tablas', 2], ['fibra', 2]]),
  R('banco', 'trough', 1, [['tablas', 4]]),
  R('banco', 'hitching_post', 1, [['tablas', 2], ['cuerda', 1]]),
  R('banco', 'stairs', 1, [['tablas', 10]]),   // (up to an upper floor: world/storey.js)
  R('banco', 'silo', 1, [['tablas', 30], ['piedra', 30], ['lingote_cobre', 2]]),
  R('banco', 'cuadra', 1, [['tablas', 35], ['piedra', 15]]),
  R('banco', 'conejera', 1, [['tablas', 12], ['fibra', 6]]),
  R('banco', 'caseta', 1, [['tablas', 10]]),
  R('banco', 'palomar', 1, [['tablas', 14], ['fibra', 4]]),
  R('banco', 'incubadora', 1, [['tablas', 6], ['piedra', 4], ['lingote_cobre', 2]]),
  R('banco', 'quesera', 1, [['tablas', 10], ['piedra', 6], ['lingote_hierro', 1]]),
  R('banco', 'cepillo', 1, [['tablas', 1], ['fibra', 3]]),
  R('telar', 'cojin', 1, [['tela', 2], ['fibra', 4]]),
  R('telar', 'alforjas', 1, [['tela', 4], ['cuerda', 2]]),
  R('telar', 'cuero', 1, [['piel', 2]]),
  R('telar', 'alforjas', 1, [['cuero', 3], ['cuerda', 2]], { id: 'alforjas_cuero' }),
  R('telar', 'botas', 1, [['cuero', 2]], { id: 'botas_cuero' }),
  R('banco', 'sillon', 1, [['tablas', 4], ['cuero', 2], ['fibra', 3]], { id: 'sillon_cuero' }),
  R('telar', 'fieltro', 1, [['angora', 2]]),
  R('mano', 'pelota', 1, [['fibra', 4]]),
  R('mano', 'vela', 2, [['miel', 1], ['fibra', 1]]),
  R('yunque', 'candelabro', 1, [['lingote_hierro', 2], ['vela', 6], ['cuerda', 1]]),
  R('quesera', 'queso', 1, [['leche', 2]], { id: 'queso_quesera' }),
  R('quesera', 'queso_cabra', 1, [['leche_cabra', 2]]),
  R('quesera', 'mantequilla', 1, [['nata', 1]]),
  R('quesera', 'mantequilla', 1, [['leche', 3]], { id: 'mantequilla_leche' }),
  R('cocina', 'tortilla', 1, [['huevo_pato', 1], ['huevo', 1]], { id: 'tortilla_pato' }),
  R('yunque', 'aspersor', 1, [['lingote_cobre', 2], ['lingote_hierro', 1]]),
  R('mano', 'abono', 2, [['fibra', 2], ['bayas', 1]]),
  R('yunque', 'espada', 1, [['lingote_hierro', 2], ['tablas', 1]]),
  R('yunque', 'espada_oro', 1, [['lingote_oro', 3], ['rubi', 1]]),
  // Armour: the same as in Minecraft (helmet 5 ingots, chestplate 8, leggings 7, boots 4)
  ...ARMOR_METALS.flatMap(([metal]) => ARMOR_PIECES.map(([piece], i) => R('yunque', `${piece}_${metal}`, 1, [[`lingote_${metal}`, [5, 8, 7, 4][i]]]))),
  R('cocina', 'pocion', 1, [['chamomile', 2], ['miel', 1]]),
  R('banco', 'barca', 1, [['tablas', 40], ['cuerda', 6]]),
  R('banco', 'wheelbarrow', 1, [['tablas', 10], ['lingote_hierro', 1]]),
  R('banco', 'cart', 1, [['tablas', 12], ['lingote_hierro', 2], ['cuero', 2], ['cuerda', 2]]),   // (the tyres and the axle iron, the harness leather and rope: cart.js)   // (the wheel and its axle are iron, like the waterwheel's: see barrow.js)
  R('banco', 'stagecoach', 1, [['tablas', 30], ['lingote_hierro', 6], ['cuero', 4], ['cuerda', 4], ['glass', 2]]),   // (its body and wheels, the tyres, axles and springs, the leather of the boot and the box, its windows: coachgeo.js)
  R('banco', 'red', 1,[['tablas', 2], ['tela', 1], ['cuerda', 1]]),
  R('banco', 'vitrina', 1, [['tablas', 8], ['piedra', 2]]),
  R('cocina', 'tortilla', 1, [['huevo', 2]]),
  R('cocina', 'queso', 1, [['leche', 2]]),
  R('cocina', 'pan', 1, [['trigo', 3]]),
  R('cocina', 'pan', 1, [['harina', 2]], { id: 'pan_harina' }),
  R('cocina', 'tarta_calabaza', 1, [['calabaza', 1], ['huevo', 1], ['trigo', 1]]),
  R('cocina', 'sopa_verduras', 1, [['nabo', 1], ['zanahoria', 1], ['tomate', 1]]),
  R('cocina', 'sopa_verduras', 1, [['cabbage', 1], ['potato', 1], ['garlic', 1]], { id: 'sopa_invierno' }),
  R('cocina', 'baked_potato', 1, [['potato', 1]]),
  R('cocina', 'potato_omelette', 1, [['potato', 2], ['huevo', 2]]),
  R('cocina', 'garlic_soup', 1, [['garlic', 2], ['pan', 1]]),
  R('cocina', 'bean_stew', 1, [['broad_bean', 2], ['cabbage', 1], ['potato', 1]]),
  // Grilled fish: any fish of up to 2 kg (ok: which of its stacks will do; the big ones are cleaned first: freshness.js), or a
  // fillet. A single one in the list (group), and which fish is chosen there (more: not counted in Progress, as before)
  ...[...new Set(['sardina', 'carpa', 'trucha', 'perca', ...Object.keys(FISH), 'fillet'])].map((id, i) => R('cocina', 'pescado_asado', 1, [[id, 1]], { id: 'asado_' + id, group: 'pescado_asado', ok: small, ...(i > 3 && { more: true }) })),
  R('cocina', 'mermelada_fresa', 1, [['fresa', 3]]),
  R('cocina', 'palomitas', 1, [['maiz', 2]]),
  R('cocina', 'tostada_miel', 1, [['pan', 1], ['miel', 1]]),
  ...rugs('alfombra', [['tela', 3]]),
  ...rugs('alfombra_persa', [['tela', 3], ['bayas', 2]]),
  ...rugs('alfombra_rayas', [['tela', 2], ['lana', 2]]),
  ...rugs('alfombra_rombos', [['tela', 3], ['lana', 1]]),
  ...rugs('alfombra_trenzada', [['fibra', 6], ['tela', 1]]),
  // Clothes (at the loom)
  R('telar', 'camisa', 1, [['tela', 2]]),
  R('telar', 'pantalon', 1, [['tela', 2]]),
  R('telar', 'falda', 1, [['tela', 2]]),
  R('telar', 'chaleco', 1, [['tela', 2]]),
  R('telar', 'delantal', 1, [['tela', 2]]),
  R('telar', 'tunica', 1, [['tela', 3]]),
  R('telar', 'tunica_larga', 1, [['tela', 4]]),
  R('telar', 'camiseta_interior', 1, [['tela', 1]]),
  R('telar', 'calzoncillos', 1, [['tela', 1]]),
  R('telar', 'bragas', 1, [['tela', 1]]),
  R('telar', 'calcetines', 1, [['tela', 1]]),
  R('telar', 'botas', 1, [['tela', 2], ['cuerda', 1]]),
  R('telar', 'gorro', 1, [['lana', 2]]),
  R('telar', 'hijab', 1, [['tela', 2]]),
  R('telar', 'lazo', 1, [['tela', 1]]),
  R('telar', 'diadema', 1, [['tela', 1], ['tablas', 1]]),
  // The warm and the light clothes (docs/planes/gta/PLAN-E-cuerpo-aspecto.md §3.1): small things, so no plan, as the shirt
  R('telar', 'wool_coat', 1, [['lana', 3], ['tela', 2]]),
  R('telar', 'sheepskin_jacket', 1, [['cuero', 2], ['lana', 2]]),
  R('telar', 'linen_shirt', 1, [['tela', 2], ['fibra', 2]]),
  R('telar', 'wool_socks', 1, [['lana', 1]]),
  R('telar', 'lined_boots', 1, [['cuero', 2], ['lana', 1]]),
  R('telar', 'gloves', 1, [['cuero', 1], ['lana', 1]]),
  R('telar', 'leather_apron', 1, [['cuero', 3]]),
  // (more clothes, three/mh/wardrobe.js: the buttons, the rivets and the zip of copper)
  R('telar', 'rolled_shirt', 1, [['tela', 2]]),
  R('telar', 'wool_jumper', 1, [['lana', 3]]),
  R('telar', 'dress', 1, [['tela', 4]]),
  R('telar', 'jeans', 1, [['tela', 3]]),
  R('telar', 'cargo_trousers', 1, [['tela', 3]]),
  R('telar', 'shorts', 1, [['tela', 1], ['cuerda', 1]]),
  R('telar', 'long_skirt', 1, [['tela', 3]]),
  R('telar', 'dungarees', 1, [['tela', 4]]),
  R('telar', 'denim_jacket', 1, [['tela', 4], ['lingote_cobre', 1]]),
  R('telar', 'leather_jacket', 1, [['cuero', 4], ['lingote_cobre', 1]]),
  R('telar', 'raincoat', 1, [['tela', 4], ['miel', 1]]),
  R('telar', 'long_coat', 1, [['lana', 4], ['tela', 3]]),
  R('telar', 'trainers', 1, [['tela', 2], ['cuero', 1], ['cuerda', 1]]),
  R('telar', 'cap', 1, [['tela', 1]]),
  R('telar', 'scarf', 1, [['lana', 2]]),
  // (Plan R3-5: the wolf's hide, as a rug or as the lining of a winter coat)
  R('telar', 'wolf_rug', 1, [['wolf_hide', 1], ['tela', 1]]),
  R('telar', 'wolf_lined_coat', 1, [['wool_coat', 1], ['wolf_hide', 1]]),
  // The feasts' costumes (costumes.js), of what is at home: old sheets, sacking, flour paste, straw, a pumpkin of the garden
  R('telar', 'costume_ghost', 1, [['tela', 3]]),
  R('telar', 'costume_scarecrow', 1, [['tela', 2], ['straw', 4]]),
  R('telar', 'costume_witch', 1, [['tela', 4], ['lana', 1]]),
  R('telar', 'costume_vampire', 1, [['tela', 5]]),
  R('telar', 'costume_pirate', 1, [['tela', 3], ['cuero', 1]]),
  R('telar', 'costume_skeleton', 1, [['tela', 3], ['harina', 1], ['carbon', 1]]),
  R('telar', 'costume_animal', 1, [['tela', 1], ['harina', 1], ['lana', 2]]),
  R('telar', 'costume_pumpkin', 1, [['calabaza', 1], ['tela', 2]]),
  // (the winter lights': a sheepskin for the shepherd, a crown of beaten copper, feathers for the wings, wool to pad a snowman,
  // felt for the antlers; the harvest's: straw for the hat, rushes for the basket)
  R('telar', 'costume_shepherd', 1, [['tela', 3], ['piel', 1]]),
  R('telar', 'costume_king', 1, [['tela', 5], ['cobre', 1]]),
  R('telar', 'costume_angel', 1, [['tela', 4], ['plumas', 6]]),
  R('telar', 'costume_snowman', 1, [['tela', 3], ['lana', 3], ['carbon', 1]]),
  R('telar', 'costume_reindeer', 1, [['tela', 2], ['fieltro', 2], ['lana', 1]]),
  R('telar', 'costume_farmer', 1, [['tela', 3], ['straw', 4]]),
  R('telar', 'costume_grape_picker', 1, [['tela', 2], ['fibra', 6]]),
  R('mano', 'flor_pelo', 1, [['fibra', 2], ['bayas', 1]]),
  R('yunque', 'horquillas', 2, [['lingote_cobre', 1]]),
  R('mano', 'corona_flores', 1, [['fibra', 4], ['bayas', 2]]),

  R('cocina', 'manzana_asada', 1, [['manzana', 1]]),
  R('cocina', 'mermelada', 1, [['bayas', 3]]),
  R('cocina', 'coco_tostado', 1, [['coco', 1]]),
  R('cocina', 'pinones', 1, [['pina', 2]]),
  R('cocina', 'pan_bellota', 1, [['bellota', 3]]),
  R('banco', 'arco', 1, [['tablas', 3], ['cuerda', 3]]),
  R('banco', 'flecha', 4, [['tablas', 1], ['piedra', 1], ['plumas', 1]]),
  R('banco', 'barra', 1, [['tablas', 4]]),
  R('banco', 'barril', 1, [['tablas', 5], ['lingote_hierro', 1]]),
  R('banco', 'taburete', 1, [['tablas', 2]]),
  R('banco', 'pew', 1, [['tablas', 5]]),
  R('banco', 'desk', 1, [['tablas', 8], ['lingote_cobre', 1]]),
  R('banco', 'shop_counter', 1, [['tablas', 10], ['lingote_cobre', 1]]),
  R('banco', 'display_shelf', 1, [['tablas', 8]]),
  // (what a town's premises have: three/localpieces3d.js)
  R('banco', 'meat_counter', 1, [['lingote_hierro', 4], ['glass', 3], ['tablas', 2]]), R('banco', 'gondola', 1, [['lingote_hierro', 3], ['tablas', 2]]), R('banco', 'drinks_fridge', 1, [['lingote_hierro', 4], ['glass', 2], ['lingote_cobre', 1]]),
  R('banco', 'mirror_station', 1, [['tablas', 4], ['glass', 2]]), R('banco', 'exam_couch', 1, [['lingote_hierro', 2], ['cuero', 2], ['tela', 1]]), R('banco', 'dentist_chair', 1, [['lingote_hierro', 5], ['cuero', 3], ['lingote_cobre', 1]]), R('banco', 'cash_machine', 1, [['lingote_hierro', 8], ['glass', 1], ['lingote_cobre', 2]]),
  R('banco', 'goods_crate', 1, [['tablas', 4]]),
  // (table games, tablegames.js)
  R('banco', 'game_table', 1, [['tablas', 8], ['tela', 1]]),
  R('banco', 'dice', 1, [['hueso', 1], ['cuero', 1]]),
  R('banco', 'tile_box', 1, [['tablas', 3], ['hueso', 1]]),
  // (the strongbox's lure: missions/strongbox.js)
  R('mano', 'rattle', 1, [['hueso', 2], ['cuerda', 1]]),
  // (the wedding: missions/wedding.js)
  R('banco', 'wedding_arch', 1, [['tablas', 6], ['madera', 4], ['margarita', 8]]),
  R('cocina', 'wedding_cake', 1, [['harina', 2], ['huevo', 2], ['leche', 1], ['miel', 1]]),
  R('banco', 'barber_chair', 1, [['tablas', 4], ['cuero', 2], ['lingote_hierro', 1]]),
  // (tattoos, tattooist.js: the chair, the needles in their roll of leather, and ink of soot in a little spirit)
  R('banco', 'tattoo_chair', 1, [['tablas', 4], ['cuero', 3], ['lingote_hierro', 1]]),
  R('yunque', 'tattoo_kit', 1, [['lingote_hierro', 1], ['cuero', 1], ['cuerda', 1]]),
  R('mano', 'tattoo_ink', 2, [['carbon', 1], ['frasco', 1], ['disinfectant', 1]]),
  R('cocina', 'sidra', 2, [['manzana', 3]]),
  R('cocina', 'cerveza', 2, [['trigo', 2], ['miel', 1]]),
  R('cocina', 'hidromiel', 1, [['miel', 2]]),
  R('banco', 'abono', 3, [['hueso', 1]], { id: 'abono_hueso' }),
  R('banco', 'abono', 2, [['rotten_fish', 1]], { id: 'abono_pescado' }),
  R('banco', 'vela', 2, [['manteca', 1], ['cuerda', 1]], { id: 'vela_manteca' }),
  R('banco', 'vela', 2, [['seal_blubber', 1], ['cuerda', 1]], { id: 'vela_blubber' }),   // (a seal's blubber, rendered: reptiles.js)
  // Lamp oil (items.js OIL_ITEMS): lard gives little, a seal's blubber plenty (?reptiles=0: no seals, so not that one); and the lamp
  R('cocina', 'lamp_oil', 1, [['manteca', 2], ['frasco', 1]], { id: 'lamp_oil_lard' }),
  ...(apagada('reptiles') ? [] : [R('cocina', 'lamp_oil', 2, [['seal_blubber', 1], ['frasco', 2]], { id: 'lamp_oil_blubber' })]),
  R('horno', 'oil_lamp', 1, [['piedra', 2], ['carbon', 1], ['cuerda', 1]]),   // (fired clay, a rope wick)
  R('yunque', 'tinderbox', 1, [['lingote_hierro', 1], ['piedra', 1], ['tela', 1]]),   // (a steel striker, a flint and char cloth in a tin: handlamp.js)
  R('cocina', 'estofado', 1, [['pulpa', 2], ['bayas', 1]]),
  R('cocina', 'pollo_asado', 1, [['carne_ave', 1]]),
  R('cocina', 'conejo_asado', 1, [['carne_conejo', 1]]),
  R('cocina', 'filete', 1, [['carne_vaca', 1]]),
  R('cocina', 'cordero_asado', 1, [['carne_cordero', 1]]),
  R('cocina', 'cabra_asada', 1, [['carne_cabra', 1]]),
  R('cocina', 'chuleta', 1, [['carne_cerdo', 1]]),
  R('cocina', 'venado_asado', 1, [['carne_venado', 1]]),
  R('cocina', 'jabali_asado', 1, [['carne_jabali', 1]]),
  R('cocina', 'seal_roast', 1, [['seal_meat', 1]]),
  // Thirst and diving (docs/planes/gta/PLAN-D-barras-buceo.md §3.2): the canteen and the jug are made empty (no sips)
  R('telar', 'canteen', 1, [['cuero', 1], ['cuerda', 1]]),
  R('horno', 'water_jug', 1, [['piedra', 3], ['carbon', 1]]),
  R('cocina', 'apple_juice', 1, [['manzana', 2]]),
  R('mano', 'abono', 2, [['seaweed', 3]], { id: 'abono_alga' }),
  // Seeds you save (docs/planes/realismo/PLAN-R2-huerto.md §3.6), from the fruit or the grain (roots: left to go to seed, farm.js)
  ...Object.entries(GROW).filter(([, g]) => g.seeds).map(([id, g]) => R('mano', seedOf(id), g.seeds[1], [[id, g.seeds[0]]])),
  // The body (docs/planes/gta/PLAN-E-cuerpo-aspecto.md §2.3): soap, from lard and ash (the charcoal), two a time
  R('cocina', 'soap', 2, [['manteca', 1], ['carbon', 1]]),
  // The health kit (plan S1): bandages torn from cloth, splints of two slats and a cord, spirit distilled at the kitchen
  R('mano', 'bandage', 3, [['tela', 1]]),
  R('mano', 'splint', 1, [['tablas', 2], ['cuerda', 1]]),
  R('cocina', 'disinfectant', 1, [['sidra', 2]]),
];
// Tools: all of iron, at the anvil
for (const tool of ['hacha', 'pico', 'guadana', 'azada', 'pala']) RECIPES.push(R('yunque', `${tool}_hierro`, 1, [['lingote_hierro', 3], ['tablas', 1]]));
RECIPES.push(R('yunque', 'hammer', 1, [['lingote_hierro', 1], ['tablas', 1]]));
// Knives (knives.js), at the anvil: an iron blade on a wooden handle (?cuchillos=0: not listed)
if (!apagada('cuchillos')) RECIPES.push(R('yunque', 'hunting_knife', 1, [['lingote_hierro', 1], ['tablas', 1]]), R('yunque', 'kitchen_knife', 1, [['lingote_hierro', 1], ['tablas', 1]]));
// The gun counter (firearms.js), at the workbench: a glass case on an oak counter, an iron rack behind (?armas=0: not listed)
if (!apagada('armas')) RECIPES.push(R('banco', 'gun_counter', 1, [['tablas', 10], ['lingote_hierro', 2], ['glass', 2]]));
// The guns and their ammunition (firearms.js), at the anvil: barrels and a lock of iron with copper fittings on an oak stock
// (the rifle, a leather sling), a little under the shop's price in metal; the cases of copper, the powder of charcoal and
// salts, the shells wadded with fibre. licence: only with the weapons licence (crafting.js problem), as at Bruno's counter
if (!apagada('armas')) RECIPES.push(
  R('yunque', 'hunting_rifle', 1, [['lingote_hierro', 8], ['lingote_cobre', 2], ['tablas', 3], ['cuero', 1]], { licence: 'weapons' }),
  R('yunque', 'shotgun', 1, [['lingote_hierro', 6], ['lingote_cobre', 2], ['tablas', 3]], { licence: 'weapons' }),
  R('yunque', 'rifle_cartridge', 20, [['lingote_cobre', 1], ['carbon', 2], ['salt', 1]], { licence: 'weapons' }),
  R('yunque', 'shotgun_shell', 20, [['lingote_cobre', 1], ['carbon', 1], ['salt', 1], ['fibra', 4]], { licence: 'weapons' }),
);
// The clothes counter (clothesshop.js), at the workbench: an oak counter, an iron rail for the hanging clothes and cloth for the
// dress form (?tiendaropa=0: not listed)
if (!apagada('tiendaropa')) RECIPES.push(R('banco', 'clothes_counter', 1, [['tablas', 10], ['lingote_hierro', 1], ['tela', 2]]));
// The "To let" board (rentout.js), at the workbench: two planks, the letters in charcoal (?alquilarnpc=0: not listed)
if (!apagada('alquilarnpc')) RECIPES.push(R('banco', 'to_let_sign', 1, [['tablas', 2], ['carbon', 1]]));
// The sledgehammer (wreck.js, PLAN-construccion-realista §3.1), at the workbench: an iron head on an ash handle (?romper=0: not listed)
// ROADMAP F5, leather bags and quiver (?cuero=0: not made): a hunted hide scraped, tanned and sewn at the workbench with
// rope for the seams and straps (what they do: carry-items.js QUIVER, POUCH, LEATHER_BAG)
if (!apagada('cuero')) RECIPES.push(R('banco', 'leather_quiver', 1, [['piel', 1], ['cuerda', 1], ['tablas', 1]]), R('banco', 'belt_pouch', 1, [['piel', 1], ['cuerda', 1]]), R('banco', 'leather_bag', 1, [['piel', 3], ['cuerda', 2]]));
if (!apagada('romper')) RECIPES.push(R('banco', 'sledgehammer', 1, [['lingote_hierro', 2], ['tablas', 2]]));
// More boats (ROADMAP FASE 6, boats.js): the dinghy's hull, mast, sail and sheets; the motorboat's hull and its outboard (iron and copper)
if (!apagada('masbarcos')) RECIPES.push(R('banco', 'sailboat', 1, [['tablas', 34], ['tela', 8], ['cuerda', 10]]), R('banco', 'motorboat', 1, [['tablas', 40], ['lingote_hierro', 6], ['lingote_cobre', 2], ['cuerda', 4]]));
// The hunt (Plan R3-4): what Paco teaches (huntcode.js: buying his deer call, and his horn at his full respect)
RECIPES.push(R('banco', 'deer_call', 1, [['asta', 1], ['piel', 1]], { teach: 'Paco' }), R('banco', 'hunting_horn', 1, [['asta', 1], ['tablas', 1], ['cuero', 1]], { teach: 'Paco' }));
// The legends' trophies (legendtrophy.js): the head salted and mounted on an oak shield at the bench, the hide edged with
// cloth at the loom (?legendtrophy=0: not in the lists)
if (!apagada('legendtrophy')) for (const k of ['stag', 'boar']) RECIPES.push(R('banco', `legend_${k}_mount`, 1, [[`legend_${k}_head`, 1], ['tablas', 2], ['salt', 1]]), R('telar', `legend_${k}_rug`, 1, [[`legend_${k}_hide`, 1], ['tela', 1]]));
// Folk remedies (the switch remedios: nutrition.js herbal, wounds.js poultice): infusions steeped at the kitchen, and a poultice
// of honey and crushed chamomile spread on a strip of cloth, by hand (?remedios=0: not listed)
if (!apagada('remedios')) RECIPES.push(R('cocina', 'chamomile_tea', 1, [['chamomile', 2]]), R('cocina', 'mint_tea', 1, [['mint', 2]]), R('cocina', 'willow_tea', 1, [['willow_bark', 2]]), R('mano', 'poultice', 2, [['miel', 1], ['chamomile', 1], ['tela', 1]]));
// A paper map (src/papermap.js): a sheet of leather and charcoal to draw with, at the bench (?mapapapel=0: not listed)
// (?tale4=0: neither the spare oar nor the boat on its trestles is made: items.js TALE4_ITEMS)
if (!apagada('historia') && !apagada('tale4')) RECIPES.push(R('banco', 'oar', 1, [['tablas', 2]]), R('banco', 'boat_trestles', 1, [['tablas', 14], ['madera', 4]]));
if (!apagada('mapapapel')) RECIPES.push(R('banco', 'paper_map', 1, [['cuero', 1], ['carbon', 1]]), R('yunque', 'compass_north', 1, [['lingote_hierro', 1], ['glass', 1]]));   // (and the pocket compass that points north)
if (!apagada('coachtrip')) RECIPES.push(R('banco', 'coach_shelter', 1, [['tablas', 22], ['lingote_hierro', 1]]));   // (the coach stop's shelter: coachstop.js)
for (const r of RECIPES) if (!ITEMS[r.out] || r.ins.some(([id]) => !ITEMS[id])) throw new Error(`Receta rota: ${r.id}`);

// Is it unlocked? `seen`: items the player has had at some point; `taught`: recipes learnt (those someone
// teaches, teach, and those that need their plan, plan: see buildables.js, are only learnt this way)
export const unlocked = (r, seen, taught) => taught.has(r.id) || (!r.teach && !r.plan && r.ins.every(([id]) => seen.has(id)));

// Hint for a locked recipe
export function lockedHint(r, seen) {
  if (r.teach) return t('craft.ask_who', { name: r.teach });
  const missing = r.ins.filter(([id]) => !seen.has(id)).map(([id]) => ITEMS[id].name.toLowerCase());
  return t('craft.get_first', { items: missing.join(', ') });
}
// The pharmacy's shelf of jars (pharmacy.js; ?medico=0: none), at the bench
if (!apagada('medico')) RECIPES.push(R('banco', 'jar_shelf', 1, [['tablas', 6], ['glass', 2]]));
// The village bakery (bakery.js; ?panaderia=0: none): the brick bread oven, built at the mason's table, and a shelf of loaves at
// the bench; in the oven, two loaves from three of flour, rolls and a sponge cake
if (!apagada('panaderia')) RECIPES.push(
  R('horno', 'brick', 4, [['clay', 4], ['carbon', 1]]),   // (clay dug by the water, gather.js)
  R('cantero', 'bread_oven', 1, [['brick', 16], ['piedra', 6], ['lingote_hierro', 1]]),
  R('banco', 'windmill', 1, [['piedra', 60], ['tablas', 40], ['tela', 8], ['lingote_hierro', 4]]),
  R('banco', 'bread_shelf', 1, [['tablas', 6]]),
  R('bread_oven', 'pan', 2, [['harina', 3]], { id: 'pan_horno' }),
  R('bread_oven', 'bread_roll', 3, [['harina', 1]]),
  R('bread_oven', 'sponge_cake', 1, [['harina', 2], ['huevo', 2], ['miel', 1]]),
);
