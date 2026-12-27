// Materials shared by painting each piece with its per-vertex colour: so, what in a chunk is of
// wood (beams, frames, furniture…), of stone, of plain colour or of metal goes in a single mesh per material,
// instead of one per colour (far fewer draw calls).
import * as THREE from 'three';
import { mat } from './geo.js';
import { wood, stone, plaster, siding } from './textures.js';
import { sobrio } from '../arte.js';
import { SURF_ON } from './surface3d.js';

let MATS;
export function tintMats() {
  return (MATS ||= {
    paint: mat({ vertexColors: true, roughness: 0.8, surf: 'plain' }),
    paintFlat: mat({ vertexColors: true, roughness: 0.9, flatShading: true, surf: 'plain' }),
    paintDouble: mat({ vertexColors: true, roughness: 0.85, flatShading: true, side: THREE.DoubleSide }),
    metal: mat({ vertexColors: true, metalness: 0.6, roughness: 0.4, surf: 'metal' }),
    woodT: mat({ vertexColors: true, map: wood('#d4d4d4'), roughness: 0.75 }),
    stoneT: mat({ vertexColors: true, map: stone('#d0d0d0'), roughness: 0.9 }),
    // (painted walls, src/paint.js: their plaster or their boards, the colour per vertex; 'wallp:<hex>', 'sidep:<hex>')
    plasterT: mat({ vertexColors: true, map: plaster(), roughness: 0.92 }),
    sidingT: mat({ vertexColors: true, map: siding() }),
  });
}
// Material key → [shared material, colour]: the sober palette (worn wood, toned-down stone and lime, the straw and
// the cloth without shouting; the colour comes from the shutters, verdigris)
const WOOD = c => ['woodT', c], STONE = c => ['stoneT', c], PAINT = c => ['paint', c], FLAT = c => ['paintFlat', c], METAL = c => ['metal', c];
const TINT = {
  // building pieces
  stone: STONE('#958f84'), wallStone: STONE('#9d968a'), fenceStone: STONE('#8a857b'),
  timber: WOOD('#5f4e3e'), frame: WOOD('#4f4438'), shutter: WOOD('#3f7f5a'), door: WOOD('#7d5e46'), box: WOOD('#76604a'), fence: WOOD('#857058'), roofEdge: WOOD('#4f4438'),
  soil: PAINT('#4f4538'), crack: PAINT('#3a2e22'), crumb: PAINT('#4c3826'),
  // modelos
  wood: WOOD('#82694f'), dark: WOOD('#5f4e3e'), light: WOOD('#a58c6c'), hull: WOOD('#6a5642'),
  brick: STONE('#9c6e5c'), ruin: STONE('#a8a194'), temple: STONE('#bab09a'), templeD: STONE('#7c7468'), rock: STONE('#7f7b71'),
  soot: PAINT('#2a2220'), sheet: PAINT('#e0dacd'), quilt: PAINT('#a85a4c'), quiltB: PAINT('#c8a660'), cloth: PAINT('#d6cfc0'), pot: PAINT('#a0664a'),
  leaf: FLAT('#5d6d42'), leafD: FLAT('#46553a'), moss: FLAT('#5a6a40'), candle: PAINT('#fff4dc'), red: PAINT('#a8483e'), white: PAINT('#dcd7cc'),
  straw: PAINT('#b8a070'), hay: PAINT('#b39b68'), rope: PAINT('#a8946e'), sand: PAINT('#b1a27f'), snow: PAINT('#dfe4e6'), dark0: PAINT('#0a0806'),
  // (the garden's soil, manure and fodder: soil3d.js)
  dung: PAINT('#453627'), dungD: PAINT('#36291d'), dungL: PAINT('#574532'), humus: PAINT('#241c15'), humusL: PAINT('#33281d'), strawD: PAINT('#8a7448'), dust: PAINT('#a08a68'), pebble: PAINT('#8c857a'), pebbleD: PAINT('#6c665d'),
  burlap: PAINT('#a08a62'), slime: PAINT('#a9a68e'),   // (the scarecrow's sack; what a slug leaves behind it: pests3d.js)
  grain: PAINT('#b8934a'), grainL: PAINT('#cba862'), grainD: PAINT('#94733a'), turnip: PAINT('#ddd6cc'), turnipTop: PAINT('#8a5a78'),
  stripeR: PAINT('#a8483e'), stripeK: PAINT('#34373a'), whiteOld: PAINT('#b9b4a8'), stripeO: PAINT('#8b5c53'), stripeG: PAINT('#54585a'),
  // the places and the hamlets (places3d.js): dressed stone, silvered wood, fresh sawn wood, what a fire leaves…
  // (a city's shops and windows: citypieces3d.js)
  shopDark: PAINT('#27302f'), shopSteel: PAINT('#a7afb3'), shopTrim: PAINT('#8d7440'), glassRed: PAINT('#7c2723'), glassBlue: PAINT('#26407a'), glassGold: PAINT('#b98a2c'), glassGreen: PAINT('#2f6a45'),
  ashlarW: ['ashlarT', '#c8bfac'], ashlarV: ['ashlarT', '#d6cdba'], ashlarD: ['ashlarT', '#9b9384'],
  oldWood: WOOD('#8a8073'), plankGrey: WOOD('#9a9184'), splitWood: WOOD('#c0a57e'), rockDark: STONE('#4d4943'), oreVein: STONE('#8a6a4e'), slateCap: STONE('#5d6165'),
  char: PAINT('#23201e'), dune: PAINT('#ab9768'), ash: PAINT('#8d8982'), sawdust: PAINT('#a58c66'), bareSoil: PAINT('#8d8068'), springBed: PAINT('#4a4a40'), bronze: METAL('#7f6a42'), bee: PAINT('#e8c040'), awningB: null, dry: PAINT('#857050'),
  iron: METAL('#4f5254'), brass: METAL('#a08850'), gold: METAL('#f0c840'), copper: METAL('#a8704a'), steel: METAL('#8a929a'),
};
const BOOKS = ['#a83a32', '#3a5aa0', '#3f8a44', '#d8a83a', '#7a4aa0', '#e0e0d0'];
// Is it wood, whose grain runs along each piece (geo.js Builder.grain)? (a bucket's or a material's key; ?materiales=0: none, as before)
const GRAINED = new Set(['woodT', 'plank', 'wood', 'dark', 'light', 'hull', 'timber', 'frame', 'door', 'shutter', 'fence', 'sbOak', 'sbOak2']);
export const grainOf = key => SURF_ON && (GRAINED.has(key) || tintOf(key)?.[0] === 'woodT' || /^paint\d$/.test(key));
// [shared material, colour] of a key, or null if it goes with its own material
export function tintOf(key) {
  if (key in TINT) return TINT[key];
  if (key.startsWith('books')) return PAINT(sobrio(BOOKS[+key.slice(5)]));
  if (key.startsWith('fruit:')) return PAINT(sobrio(key.slice(6)));   // (the fruits, somewhat toned down)
  if (key.startsWith('hide:')) return PAINT(sobrio(key.slice(5)));    // (the hide of a carcass: carry-items.js; its colour per vertex, as the fruit)
  if (key.startsWith('leafc:')) return ['paintDouble', sobrio(key.slice(6))];
  if (key.startsWith('wallp:')) return ['plasterT', key.slice(6)];   // (a painted wall: build3d.js paintedExt)
  if (key.startsWith('sidep:')) return ['sidingT', key.slice(6)];
  return null;
}
