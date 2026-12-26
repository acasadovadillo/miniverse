// People's appearance ("look"): options of the character creator and default values. The saved games and
// the neighbours of before do not have the features added later (eyes, eyebrows, nose, ears, beard and
// cheeks): fullLook completes them from what they do have.
import { tearStage, canTear, cutOf } from './clothing.js';
export const LOOK_OPTIONS = {
  sex: [['chico', 'Chico'], ['chica', 'Chica']],
  hairStyle: [['corto', 'Corto'], ['largo', 'Largo'], ['coleta', 'Coleta'], ['rizado', 'Rizado'], ['mono', 'Moño'], ['rapado', 'Rapado'], ['calvo', 'Calvo'], ['pinchos', 'Pinchos'],
    ['melena', 'Melena'], ['coletas', 'Dos coletas'], ['trenza', 'Trenza'], ['cresta', 'Cresta'], ['tupe', 'Tupé'],
    ['afro', 'Afro'], ['rastas', 'Rastas'], ['coletaAlta', 'Coleta alta'], ['monos', 'Dos moños'], ['trenzas', 'Dos trenzas'],
    ['ondas', 'Ondas largas'], ['flequillo', 'Flequillo de lado'], ['mullet', 'Mullet'], ['tazon', 'Tazón'], ['samurai', 'Samurái']],
  hair: ['#2a1e1e', '#4a2c1c', '#7a4a2a', '#a8442a', '#d8742a', '#e8c060', '#f0e6c8', '#a8a4ac', '#e86aa0', '#4a7ae8', '#3aa86a', '#8a4ac8'],
  skin: ['#ffe0c4', '#f6c9a0', '#e8b07a', '#c98a5a', '#a86a42', '#8a5234', '#6a3c26', '#4a2a1c', '#9ec67a', '#a8b8e8'],
  eyeStyle: [['redondos', 'Redondos'], ['almendrados', 'Almendrados'], ['pestanas', 'Con pestañas'], ['entornados', 'Entornados'], ['pequenos', 'Pequeños']],
  eyes: ['#3a2a1e', '#7a4a24', '#c8902a', '#3a8a4a', '#2a6a6a', '#3a6ab8', '#7ab4e8', '#7a7a8a', '#8a4ac8', '#c83a4a'],
  brows: [['finas', 'Finas'], ['rectas', 'Rectas'], ['gruesas', 'Gruesas'], ['arqueadas', 'Arqueadas'], ['pobladas', 'Pobladas']],
  nose: [['boton', 'De botón'], ['respingona', 'Respingona'], ['larga', 'Larga'], ['ancha', 'Ancha'], ['puntiaguda', 'Puntiaguda']],
  ears: [['redondas', 'Redondas'], ['pequenas', 'Pequeñas'], ['grandes', 'Grandes'], ['elfo', 'De elfo'], ['soplillo', 'De soplillo']],
  beard: [['no', 'Sin barba'], ['bigote', 'Bigote'], ['perilla', 'Perilla'], ['candado', 'Candado'], ['completa', 'Completa'], ['larga', 'Larga']],
  cheeks: [[true, 'Con mofletes'], [false, 'Sin mofletes']],
  mouth: [['sonrisa', 'Sonrisa'], ['abierta', 'Riendo'], ['seria', 'Seria'], ['picara', 'Pícara'], ['sorpresa', 'Sorprendida'], ['lengua', 'Sacando la lengua']],
  hairAcc: [['ninguno', 'Ninguno'], ['lazo', 'Lazo'], ['diadema', 'Diadema'], ['flor_pelo', 'Flor'], ['horquillas', 'Horquillas'], ['corona_flores', 'Corona de flores']],
  accColor: ['#e86aa0', '#c83a3a', '#e8c050', '#f4f0e8', '#7ab4e8', '#3a5ab8', '#6a4ab8', '#4a9a4a', '#1c1c22'],
  outfit: [['delantal', 'Camisa y delantal'], ['tunica', 'Túnica con cinturón'], ['chaleco', 'Camisa y chaleco'], ['larga', 'Túnica larga']],
  cloth: ['#c83a3a', '#d8742a', '#e8c050', '#4a9a4a', '#2e8a8a', '#3a5ab8', '#6a4ab8', '#b84a8a', '#6a4a2e', '#4a4a5a', '#e8e0d0'],
};
export const DEFAULT_LOOK = {
  sex: 'chica', hairStyle: 'coleta', hair: '#a8442a', skin: '#e8b07a', outfit: 'delantal', cloth: '#3a5ab8', pants: '#4a3a2a',
  eyes: '#3a8a4a', eyeStyle: 'pestanas', brows: 'finas', nose: 'boton', ears: 'redondas', beard: 'no', cheeks: true,
  mouth: 'sonrisa', hairAcc: 'ninguno', accColor: '#e86aa0',
};
// The dyes: the colours each garment can be dyed (in the backpack)
export const DYES = ['#f4f0e8', '#d8d0c4', '#a8a4ac', '#4a4a5a', '#1c1c22', '#6a4a2e', '#8a5a34', '#c8925a', '#e8c050', '#d8742a', '#c83a3a', '#e86aa0', '#b84a8a', '#6a4ab8', '#3a5ab8', '#7ab4e8', '#2e8a8a', '#4a9a4a', '#9ac84a', '#efe6d4'];

// The clothes of a look (the kind of clothes and their colours, as the creator chooses them): those the player starts
// with and those the neighbours wear. bag: with a backpack. Returns the body slots → { id, color }.
const darken = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
export function clothesFor(look, bag = false) {
  const L = fullLook(look), girl = L.sex === 'chica', cloth = L.cloth || '#3a5ab8', e = {};
  e.interiorAbajo = girl ? { id: 'bragas', color: '#f4d8e2' } : { id: 'calzoncillos', color: '#f2efe8' };
  if (girl) e.interiorArriba = { id: 'camiseta_interior', color: '#f2efe8' };
  if (L.outfit === 'tunica') e.torso = { id: 'tunica', color: cloth };
  else if (L.outfit === 'larga') e.torso = { id: 'tunica_larga', color: cloth };
  else {
    e.torso = { id: 'camisa', color: cloth };
    e.encima = L.outfit === 'delantal' ? { id: 'delantal', color: '#efe6d4' } : { id: 'chaleco', color: darken(cloth, 0.6) };
  }
  if (L.outfit !== 'larga') e.piernas = { id: 'pantalon', color: L.pants || '#4a3a2a' };
  e.calcetines = { id: 'calcetines', color: '#ece6da' };
  e.pies = { id: 'botas', color: '#5a3a24' };
  // (the new creator's coat or sheepskin jacket, when one was chosen: plan CR, ui/creatornew.js)
  if (L.outer === 'wool_coat' || L.outer === 'sheepskin_jacket') e.outer = { id: L.outer, color: L.outer === 'wool_coat' ? '#5a4a3a' : '#8a6a48' };
  if (L.hairAcc && L.hairAcc !== 'ninguno') e.pelo = { id: L.hairAcc, color: L.accColor || '#e86aa0' };
  if (bag) e.espalda = { id: 'mochila', color: '#8a5a34' };
  return e;
}
// The appearance of a child (boy or girl): the skin, between their parents'; the hair, the eyes and the ears, from one
// or the other; the hairstyle and the clothes, a child's
const blend = (a, b) => '#' + [1, 3, 5].map(i => Math.round((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 2).toString(16).padStart(2, '0')).join('');
export function childLook(a, b, sex, rnd = Math.random) {
  const A = fullLook(a), B = fullLook(b), pick = (x, y) => (rnd() < 0.5 ? x : y), any = list => list[Math.floor(rnd() * list.length)];
  const styles = sex === 'chica' ? ['coleta', 'coletas', 'trenzas', 'monos', 'melena', 'flequillo'] : ['corto', 'rizado', 'pinchos', 'tazon', 'flequillo', 'afro'];
  return {
    sex, skin: blend(A.skin, B.skin), hair: pick(A.hair, B.hair), eyes: pick(A.eyes, B.eyes), ears: pick(A.ears, B.ears),
    hairStyle: any(styles), eyeStyle: 'redondos', brows: 'finas', nose: 'boton', beard: 'no', cheeks: true,
    outfit: any(['tunica', 'delantal', 'chaleco']), cloth: any(LOOK_OPTIONS.cloth.slice(0, 8)), pants: '#4a3a2a',
  };
}

// El look con la ropa que se lleva puesta (es lo que dibuja el muñeco). Plan E §5.1: a worn or torn piece says so (r, 1 or
// 2) in the slots whose wear is drawn (real/persona.js), and grow ({ hair, beard }, body.applied) adds the growth steps of
// the hair and the beard. They go only in what is built here, never in the saved look; without wear or growth the result
// is the one of always
const TEAR_DRAWN = new Set(['torso', 'piernas', 'outer']);
export const wearStage = (slot, it) => (TEAR_DRAWN.has(slot) && it.tear > 0 && canTear(slot, it) ? tearStage(it.tear) : 0);
export function dressed(look, equip, grow = null) {
  const wear = {};
  for (const [k, it] of Object.entries(equip)) {
    if (k === 'quiver' || k === 'pouch') continue;   // (hung from the body, no clothes: the quiver is drawn with the tools, kit.js)
    const r = wearStage(k, it), f = cutOf(it);
    wear[k] = r ? { id: it.id, color: it.color, r } : { id: it.id, color: it.color };
    if (f) wear[k].f = f;   // (bought close or loose, clothing.js: a game from before ignores it)
  }
  const out = { ...look, wear };
  if (grow?.hair > 0) out.hairGrow = grow.hair;
  if (grow?.beard > 0) out.beardGrow = grow.beard;
  return out;
}

// A look with all its features (what is missing is deduced: the girls of before had eyelashes; the boys, straight
// eyebrows)
export function fullLook(L) {
  const girl = L.sex === 'chica';
  return {
    ...L,
    eyes: L.eyes || '#3a2a1e',
    eyeStyle: L.eyeStyle || (girl ? 'pestanas' : 'redondos'),
    brows: L.brows || (girl ? 'finas' : 'rectas'),
    nose: L.nose || 'boton',
    ears: L.ears || 'redondas',
    beard: typeof L.beard === 'string' ? L.beard : L.beard ? 'completa' : 'no',
    cheeks: L.cheeks ?? true,
    mouth: L.mouth || 'sonrisa',
  };
}
