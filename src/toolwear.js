// ROADMAP FASE 3 "Que se rompan según material": desgaste (?desgaste=0: every use takes one use off, whatever is hit, as before).
// - A tool or a weapon wears by what it works: a pickaxe on rock or ore more than an axe on a bush, an axe more on oak than
//   on pine, a sword more on a skeleton's bones than on a slime. Gold is soft: on hard things it wears faster than iron.
//   uses(id, mat) says how many uses one blow takes (0, 1, 2…): the fraction by chance, so dur stays a whole number and
//   saves, the anvil and the bars read it as before (gather.js wearOut).
// - Fragile things carried (eggs, glass jars and bottles, potions, jam jars, garden glass) may break in a hard fall
//   (down.js fell): a small chance per stack, larger the higher the fall. Survival only; local, the guest's own inventory.
import { ITEMS, itemNoun } from './items.js';
import { apagada } from './opciones.js';
import { t } from './i18n.js';

// How hard each material is on an edge (1: one use a blow, as before)
export const MAT_WEAR = {
  soil: 0.8, sand: 0.6, grass: 0.5, brush: 0.5, twig: 0.6, pulp: 0.6, fibrous: 0.9, softwood: 1, hardwood: 1.25,
  stone: 1.3, ore: 1.5, gem: 1.8, slime: 0.5, soft: 0.6, flesh: 0.8, hide: 1, bone: 1.3,
};
const HARD = 1.2;   // from here on a material is hard: gold and edges meant for soft work suffer more
// What each harvested thing is made of (items.js HARVEST)
const KIND_MAT = {
  oak: 'hardwood', fruit: 'hardwood', pear: 'hardwood', cherry: 'hardwood', pine: 'softwood', snowPine: 'softwood',
  swampTree: 'softwood', palm: 'fibrous', cactus: 'pulp', bush: 'brush', margarita: 'brush', diente_leon: 'brush',
  deadBush: 'twig', stump: 'hardwood', rock: 'stone', boulder: 'stone', snowBoulder: 'stone', veta_piedra: 'stone', veta_fosil: 'stone',
  veta_cobre: 'ore', veta_hierro: 'ore', veta_oro: 'ore', veta_amatista: 'gem', veta_esmeralda: 'gem', veta_rubi: 'gem',
  veta_diamante: 'gem',
};
// Creatures (combat.js MONSTERS, hunt.js PREY): what a blade meets
const BODY_MAT = { limo: 'slime', murcielago: 'soft', esqueleto: 'bone', gallina: 'soft', pato: 'soft', cisne: 'soft', jabali: 'hide', vaca: 'hide' };
// Tools whose edge is not for stone (an axe, a scythe, a hoe or a knife on rock: chipped)
const SOFT_EDGE = new Set(['guadana', 'azada', 'hacha']);
const STONY = new Set(['stone', 'ore', 'gem']);

export const harvestMat = kind => KIND_MAT[kind] || null;
export const bodyMat = type => BODY_MAT[type] || 'flesh';

// How many uses a blow of this item on this material takes (1 with the switch off or nothing known)
export function uses(id, mat) {
  const def = ITEMS[id], base = mat && MAT_WEAR[mat];
  if (!def || !base || apagada('desgaste')) return 1;
  let k = base;
  if (/_oro$/.test(id)) k *= base >= HARD ? 1.5 : 1.1;   // (gold: soft metal)
  if (STONY.has(mat) && (SOFT_EDGE.has(def.tool) || def.knife)) k *= 1.3;
  const n = Math.floor(k);
  return n + (Math.random() < k - n ? 1 : 0);
}

// Whole uses a piece of work takes (carry.js: gutting, butchering): base, by how hard the material is and how big the piece is
// (size, 1 the usual one: from 0.7 to 1.7 times), the fraction by chance. The switch off: base, as before
export function workUses(base, mat, size = 1) {
  if (apagada('desgaste')) return base;
  const k = base * (MAT_WEAR[mat] ?? 1) * Math.max(0.7, Math.min(1.7, size)), n = Math.floor(k);
  return n + (Math.random() < k - n ? 1 : 0);
}

// Fragile: what a hard fall can break (potions: every bottle, by their potion colour)
const FRAGILE = new Set(['huevo', 'huevo_pato', 'frasco', 'mermelada', 'glass', 'cloche']);
export const fragile = id => FRAGILE.has(id) || !!ITEMS[id]?.potion;

// A hard fall (down.js fell: h, the metres fallen): each fragile stack may lose a few. Returns how many things broke
export function fallBreak(game, h) {
  const inv = game.inv;
  if (apagada('desgaste') || !inv || inv.infinite || game.gamemode !== 'survival') return 0;
  const p = Math.min(0.35, 0.1 + 0.04 * Math.max(0, h - 3.5));
  let lost = 0, what = null;
  for (let i = 0; i < inv.slots.length; i++) {
    const s = inv.slots[i];
    if (!s || !fragile(s.id) || Math.random() >= p) continue;
    const k = Math.min(s.n, 1 + Math.floor(Math.random() * Math.min(3, s.n)));
    s.n -= k; lost += k; what = s.id;
    if (s.n <= 0) inv.slots[i] = null;
  }
  if (!lost) return 0;
  inv.changed();
  game.gather?.float(lost > 1 ? t('wear.fall_broke_many', { n: lost }) : t('wear.fall_broke', { item: itemNoun(what) }), '#ffb0a0');
  return lost;
}
