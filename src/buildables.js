// The buildables that used to be backpack items: the furniture, the stations (with the waterwheel) and the ranch's
// houses and contraptions, which do not fit in the hand. They are placed
// with build mode (B, see build.js), paying their materials on placing them (those of their recipe) and with their
// station nearby (the carpenter's bench for almost all); on removing them they return the materials, and with Move they
// are relocated at no cost. They are still in ITEMS (their name, their icon, their model and what they do when placed),
// but they are no longer crafted with C nor go in the backpack: whatever was left saved from before is swapped for its
// materials (LEGACY_ITEMS).
import { ITEMS, LEGACY_ITEMS } from './items.js';
import { RECIPES } from './recipes.js';
import { apagada } from './opciones.js';

export const BUILD_CATS = {
  Muebles: ['silla', 'mesa', 'mesa_grande', 'mesa_baja', 'game_table', 'mesita', 'sofa', 'sillon', 'cama', 'cama_doble', 'cama_nino', 'cuna', 'cofre', 'armario', 'comoda', 'estanteria', 'vitrina', 'chimenea', 'taburete', 'barra', 'barril', 'barber_chair', 'tattoo_chair', 'pew', 'desk', 'stairs'],
  Business: ['shop_counter', 'display_shelf', 'goods_crate', 'meat_counter', 'gondola', 'drinks_fridge', 'mirror_station', 'exam_couch', 'dentist_chair', 'cash_machine'],   // (a player's own business, business.js; its name, build.cat.Business)
  'Cocina y baño': ['encimera', 'alacena', 'fregadero', 'banera', 'lavabo', 'inodoro', 'mueble_bano', 'ice_box', 'wash_tub'],
  Estaciones: ['banco', 'cantero', 'horno', 'telar', 'cocina', 'yunque', 'quesera', 'alambique', 'noria'],
  Exterior: ['barca', 'pozo', 'big_well', 'wheelbarrow', 'cart', 'stagecoach', 'site_pile', 'ladder', 'scaffold', 'tent', 'campfire', 'brazier', 'signpost', 'notice_board', 'rural_mailbox', 'street_lamp', 'market_stall', 'plaza_fountain', 'stone_bench', 'stone_trough', 'jetty', 'timber_bridge', 'stone_bridge', 'watchtower', 'watchtower_tall', 'lighthouse', 'lighthouse_stone', 'lighthouse_black', 'bell_frame', 'net_rack', 'fish_rack', 'hide_rack', 'log_pile', 'firewood', 'plank_stack', 'sawpit', 'chop_block', 'charcoal_clamp', 'fuel_pump', 'charcoal_heap', 'hayrick', 'hay_pile', 'ore_cart', 'rail', 'spoil_heap', 'mine_front', 'crypt_hatch', 'beached_up', 'beached_trestle', 'beached_side', 'beached_keel', 'beached_buried', 'pennant', 'post_lantern', 'ivy', 'sand_drift', 'salt_lick', 'wedding_arch', 'straw_bale', 'pumpkin_pile', 'corn_sheaf', 'harvest_garland', 'apple_basket', 'harvest_cart'],   // (the boat: it is moored in the water, see crew.js; the well, in a hole dug with the shovel, see scenes.js)
  City: ['bell_tower', 'elevator', 'awning', 'parasol', 'iron_bench', 'litter_bin', 'bollard', 'traffic_light', 'stone_column', 'altar', 'candle_stand', 'theatre_seat', 'stage_deck', 'stage_curtain', 'show_platform'],   // (its name, build.cat.City)
  Rancho: ['gallinero', 'establo', 'cuadra', 'conejera', 'caseta', 'palomar', 'comedero', 'silo', 'colmena', 'incubadora', 'compost_bin', 'scarecrow', 'trough', 'hitching_post'],
};
// (?masbarcos=0: only the rowing boat; with it, the sailing dinghy and the motorboat beside it, with their plans: boats.js)
if (!apagada('masbarcos')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('barca') + 1, 0, 'sailboat', 'motorboat');
// (?gasolinera=0: no petrol station, the pump under its canopy, among what is built: fuelpump.js)
if (!apagada('gasolinera')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('fuel_pump') + 1, 0, 'fuel_station');
// (?averias=0: no mechanic's workshop, the lift and the tool bench, among what is built: workshop.js)
if (!apagada('averias')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('fuel_pump') + 1, 0, 'car_lift', 'tool_bench');
// (?puertas=0: no big wreck among what is built: three/places3d.js wreckHull)
if (!apagada('puertas')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('beached_buried') + 1, 0, 'beached_hull');
// (?armas=0: no gun counter among what is built: firearms.js)
if (!apagada('armas')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('fuel_pump') + 1, 0, 'gun_counter');
// (?garaje=0: no home garage among what is built: garage.js)
if (!apagada('garaje')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('fuel_pump') + 1, 0, 'carport');
// (?tiendaropa=0: no clothes counter among what is built: clothesshop.js)
if (!apagada('tiendaropa')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('fuel_pump') + 1, 0, 'clothes_counter');
// (?panaderia=0: no bread oven among the stations nor shelf of loaves among the business pieces: bakery.js)
if (!apagada('panaderia')) { BUILD_CATS.Estaciones.push('bread_oven', 'windmill'); BUILD_CATS.Business.push('bread_shelf'); }
// (?medico=0: no shelf of jars among the business pieces: pharmacy.js)
if (!apagada('medico')) BUILD_CATS.Business.push('jar_shelf');
// (?coachtrip=0: no coach, no stop's shelter: coachstop.js)
if (!apagada('coachtrip')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('stagecoach') + 1, 0, 'coach_shelter');
// (?alquilarnpc=0: no "To let" board for a house one built: rentout.js)
if (!apagada('alquilarnpc')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('signpost') + 1, 0, 'to_let_sign');
// (?tale4=0: no boat on its trestles among what is built: mainstory.js epilogue, three/places3d.js boat_trestles)
if (!apagada('historia') && !apagada('tale4')) BUILD_CATS.Exterior.splice(BUILD_CATS.Exterior.indexOf('beached_trestle') + 1, 0, 'boat_trestles');
// id → { name, cat, cost: [[material, n]…], needs: the station one must have nearby (or null: by hand), recipe: the
// recipe one must know for it to show on the bar }
export const BUILDABLE = {};
for (const [cat, ids] of Object.entries(BUILD_CATS)) for (const id of ids) {
  const r = RECIPES.find(q => q.out === id && q.n === 1 && !q.variant);
  if (!r || !ITEMS[id]) continue;
  // (name read when asked: the big well's comes from the language files, which can change while playing)
  BUILDABLE[id] = { get name() { return ITEMS[id].name; }, cat, cost: r.ins, needs: r.station === 'mano' ? null : r.station, recipe: r.id };
  for (const q of RECIPES) if (q.out === id) q.build = true;   // (it no longer shows in the crafting window)
  LEGACY_ITEMS[id] = r.ins;
}
// (?carro=0: no cart is built here; one that is parked is still taken down with B › Remove, and gives back its materials)
if (apagada('carro')) BUILD_CATS.Exterior = BUILD_CATS.Exterior.filter(id => id !== 'cart');
// (?coachtrip=0: no stagecoach is built here either; one that is parked is still taken down with B › Remove)
if (apagada('coachtrip')) BUILD_CATS.Exterior = BUILD_CATS.Exterior.filter(id => id !== 'stagecoach');

// The plans: all the furniture (the house's, the kitchen's and the bathroom's and the tavern's) and the boat are not
// learnt by themselves on having had their materials, like the stations and the ranch's things; their plan is bought in a
// shop (economy.js, { plan }) and teaches how to build them for ever (crafting.js, learnPlan). Whoever already knew how to
// make them when the plans arrived keeps them (crafting.js, reset; PLANS_V: the batch of plans, so it also holds when more
// are added)
const NO_PLAN = new Set(['stairs', 'ice_box', 'wash_tub']);   // (a carpenter knows them)
export const PLANS = new Set([...BUILD_CATS.Muebles, ...BUILD_CATS['Cocina y baño'], 'barca', 'sailboat', 'motorboat', 'wheelbarrow', 'cart', 'wedding_arch', ...BUILD_CATS.Business].filter(id => BUILDABLE[id] && !NO_PLAN.has(id)));
export const PLANS_V = 2;
// What was born with its plan: nobody could build it before, so an old save never gets it for free (crafting.js, reset),
// whatever its planos number
export const PLAN_BORN = new Set(['sailboat', 'motorboat', 'wheelbarrow', 'cart', 'barber_chair', 'tattoo_chair', 'pew', 'desk', 'game_table', 'wedding_arch', ...BUILD_CATS.Business]);
for (const r of RECIPES) if (PLANS.has(r.out)) r.plan = true;
