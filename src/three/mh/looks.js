// How a game look picks the parts of the new creator's person (plan CR): hair, brows and lashes from MakeHuman's CC0
// system assets (until P4 makes our own), and the medieval clothes of P3 (tools/mh_garments.py). Only the creator reads this
import { clothesFor, fullLook } from '../../looks.js';
const HAIR = {
  corto: 'short02', largo: 'long01', coleta: 'ponytail01', rizado: 'afro01', mono: 'bob01', rapado: 'short04', calvo: null,
  pinchos: 'short01', melena: 'bob02', coletas: 'ponytail01', trenza: 'braid01', cresta: 'short04', tupe: 'short03',
  afro: 'afro01', rastas: 'afro01', coletaAlta: 'ponytail01', monos: 'bob01', trenzas: 'braid01', ondas: 'long01',
  flequillo: 'bob01', mullet: 'short03', tazon: 'bob02', samurai: 'ponytail01', panuelo: null,
};
const BROWS = { finas: 'eyebrow010', rectas: 'eyebrow004', gruesas: 'eyebrow001', arqueadas: 'eyebrow002', pobladas: 'eyebrow009' };
export const hairOf = look => (look.hairStyle in HAIR ? HAIR[look.hairStyle] : 'short02');
export const browsOf = look => BROWS[look.brows] || (look.sex === 'chico' ? 'eyebrow004' : 'eyebrow010');
export const lashesOf = look => (look.sex === 'chico' ? 'eyelashes01' : 'eyelashes02');
// The clothes a look wears, as garments to dress: { name, colour, colour2, tear (0, 1 worn, 2 torn), leather, fleece, from, cut }, from
// the worn slots (look.wear, as the game builds it) or, for a look being made, the creator's outfit (looks.js clothesFor).
// Order is inside out: each garment sits over the ones before. from: metres down from its top where it starts to be drawn
// (a skirt under a tunic: only below the tunic's hem); upto: metres down where it stops (socks in boots). cut: bought close (-1) or loose (1), clothing.js;
// drawn only where nothing is worn over it, which would press it or be pierced. low: an undershirt let down to under the arms, a
// straight edge round the chest: in the tattooist's window only (ui/menus.js), to see a woman's shoulders and upper back
const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
const FLEECE = '#d9cbae', WOLF = '#8c8276';
// (the tunic's hem, measured down the skirt from its waistband on MakeHuman's base body: tools/mh_garments.py)
const SKIRT_UNDER_TUNIC = 0.32;
// (the socks' cloth goes down from the top of the body: down to 4 cm into a boot, and a lined one's, metres)
const SOCKS_IN = [0.565, 0.54];
// A piece's colour as '#rrggbb', or null (a colour of another kind, from an old or odd save, takes the default: never a broken body)
export const hexOf = c => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : null);
// (the garments cut by code, wardrobe.js: their cloth and their second colour: buttons, buckles, a zip's teeth)
const LEG_PIECES = { jeans: { fabric: 'denim', colour2: '#b0723a' }, cargo_trousers: { fabric: 'twill', colour2: '#4a4438' }, shorts: { fabric: 'twill', colour2: '#8a7a5c' }, long_skirt: { colour2: '#6a5238' }, dungarees: { fabric: 'denim', colour2: '#b08a48' } };
const OUTER_PIECES = { denim_jacket: { fabric: 'denim', colour2: '#b0723a' }, leather_jacket: { leather: true, colour2: '#a8a59c' }, raincoat: { leather: true, fabric: 'wax', colour2: '#4a4a48' }, long_coat: { fabric: 'twill', colour2: '#2e2620' } };
// (a tunic's belt: leather; a costume's own, costume.js: the witch's none, a gold cord, a rope)
const TUNIC_BELT = { own: ['#4a3020', '#b8964a'], costume_witch: null, costume_angel: ['#c9a23a', '#e8d070'], costume_king: ['#b8902e', '#e8d070'], costume_shepherd: ['#8a7450', '#8a7450'] };
const BOOT_UNDER = -6.6;   // (dm on the base body: their legs fall over the boots, and the boots' tops under them are not drawn)
export function garmentsOf(look) {
  const W = look.wear || clothesFor(fullLook(look)), out = [];
  const put = (name, it, o = {}) => { const c = hexOf(it?.color) || o.colour || '#8a7a6a'; out.push({ name, colour: c, colour2: o.colour2 || shade(c, 0.72), tear: it?.r || 0, leather: !!o.leather, fleece: !!o.fleece, from: o.from || 0, upto: o.upto || 0, cut: o.cut && (it?.f === 1 || it?.f === -1) ? it.f : 0, fabric: o.fabric || null, tuck: !!o.tuck, above: o.above || 0, below: o.below || 0, low: !!it?.low }); };
  const torso = W.torso?.id, top = W.encima?.id, legs = W.piernas?.id, outer = W.outer?.id, feet = W.pies?.id, socks = W.calcetines?.id;
  // (under a tunic, only the trousers' legs: their seat is hidden and would cross the skirt. A coat is closed down to the knee
  // but parts as one walks: the whole trousers)
  const dress = torso === 'dress', tunic = torso === 'tunica' || torso === 'tunica_larga' || dress, long = torso === 'tunica_larga' || dress, coat = outer === 'wool_coat' || outer === 'wolf_lined_coat' || outer === 'long_coat';
  // (wardrobe.js: a shirt goes tucked into these, or into any trousers if it is the one with its sleeves rolled)
  const cutLegs = LEG_PIECES[legs], overBoots = cutLegs && !tunic && legs !== 'shorts' && legs !== 'long_skirt' ? BOOT_UNDER : 0, tuck = !!cutLegs || (torso === 'rolled_shirt' && legs === 'pantalon');
  const trousers = (cutLegs && legs !== 'shorts' && legs !== 'long_skirt') || legs === 'pantalon' || !!legs?.startsWith('grebas_');
  // (what is not seen is not drawn: the underwear under trousers, a skirt, a tunic or a coat, the socks in boots under trousers)
  if (W.interiorAbajo && !legs && !tunic && !coat) put(W.interiorAbajo.id === 'bragas' ? 'bragas' : 'calzoncillos', W.interiorAbajo);
  // (in boots, only what shows over them: the foot inside would poke through the boot)
  if (socks && feet === 'trainers') put(socks === 'wool_socks' ? 'medias' : 'calcetines', W.calcetines, { above: -7.3, below: trousers && !long ? -7.05 : 0 });
  else if (socks && (!feet || (!trousers && !long))) put(socks === 'wool_socks' ? 'medias' : 'calcetines', W.calcetines, { upto: feet ? SOCKS_IN[feet === 'lined_boots' ? 1 : 0] : 0 });
  if (cutLegs && !tunic && legs !== 'dungarees') put(legs, W.piernas, { ...cutLegs, cut: !coat, ...(look.costumeOf === 'costume_vampire' ? { fabric: 'twill', colour2: '#3a3632' } : null) });   // (the vampire's: of the same cut, in plain cloth)
  else if (trousers && (tunic || !cutLegs)) put(tunic ? 'calzas' : 'pantalon', W.piernas, { cut: !tunic && !coat, below: look.costumeOf === 'costume_ghost' ? -2.5 : 0 });   // (under a ghost's sheet, only what shows at its hem)
  else if (legs === 'long_skirt' && torso === 'tunica') put(legs, W.piernas, { ...cutLegs, below: -0.6 });
  if (feet === 'lined_boots') put('botas_forro', W.pies, { leather: true, fleece: true, colour2: FLEECE, below: overBoots });
  else if (feet === 'trainers') put('trainers', W.pies, { fabric: 'canvas', colour2: '#e6e2d8' });
  else if (feet) put('botas', W.pies, { leather: true, colour2: '#2e2018', below: overBoots });
  // (the headscarf goes under a collar: tucked in)
  if (W.cabeza?.id === 'hijab') put('hijab', W.cabeza);
  if (dress) put('dress', W.torso);
  else if (tunic) { put(torso, W.torso); const b = TUNIC_BELT[look.costumeOf] ?? TUNIC_BELT.own; if (b) put('cinturon', null, { colour: b[0], colour2: b[1], leather: true }); }
  else if (torso === 'linen_shirt') put('camisa_corta', W.torso, { cut: !tuck && !top && !outer && legs !== 'falda', tuck });
  else if (torso === 'rolled_shirt') put('rolled_shirt', W.torso, { cut: !tuck && !top && !outer && legs !== 'falda', tuck, colour2: '#e2d9c4' });
  else if (torso === 'wool_jumper') put('jumper', W.torso, { fabric: 'knit', tuck: legs === 'dungarees', colour2: shade(hexOf(W.torso.color) || '#8a7a6a', 0.86) });
  else if (torso) put('camisa', W.torso, { cut: !tuck && !top && !outer && legs !== 'falda', tuck });
  else if (W.interiorArriba) put('camiseta', W.interiorArriba, { tuck });
  if (legs === 'dungarees' && !tunic) put(legs, W.piernas, cutLegs);
  // (a skirt over the shirt, tucked in; under a tunic only what shows below it; a coat or a long tunic hides it all)
  if (legs === 'falda' && !long && !coat) {
    if (torso === 'tunica') out.splice(out.findIndex(g => g.name === 'tunica'), 0, { ...skirt(W.piernas), from: SKIRT_UNDER_TUNIC });
    else put('falda', W.piernas);
  }
  if (top === 'chaleco') put('chaleco', W.encima);
  else if (top === 'delantal' || top === 'leather_apron') put('delantal', W.encima, { leather: top === 'leather_apron' });
  if (outer === 'sheepskin_jacket') put('zamarra', W.outer, { leather: true, fleece: true, colour2: '#d9cbae', cut: true });
  else if (outer === 'wolf_lined_coat') { put('abrigo', W.outer, { fleece: true, colour2: WOLF }); put('cuello_lobo', null, { colour: WOLF, colour2: WOLF, fleece: true }); }
  else if (OUTER_PIECES[outer]) put(outer, W.outer, OUTER_PIECES[outer]);
  else if (outer) put('abrigo', W.outer, { cut: true });
  // (the animal costume's collar of fur, costume.js)
  if (W.costume?.id === 'costume_animal') { const c = look.mh?.kid ? '#97805f' : hexOf(W.costume.color) || '#a8592c'; put('cuello_lobo', null, { colour: c, colour2: c, fleece: true }); }
  // (gloves, over the cuffs: leather, the wool lining turned out at the top; tools/mh_garments.py guantes)
  if (W.manos?.id === 'gloves') put('guantes', W.manos, { leather: true, fleece: true, colour2: FLEECE });
  // (a scarf: over the coat or the jacket if there is one)
  if (W.cuello) put(outer ? 'scarf_over' : 'scarf', W.cuello, { fabric: 'knit' });
  return out;
  function skirt(it) { const c = hexOf(it?.color) || '#8a7a6a'; return { name: 'falda', colour: c, colour2: shade(c, 0.72), tear: it?.r || 0, leather: false, fleece: false }; }
}
