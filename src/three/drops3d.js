// What lies on the ground, each thing with its own model (the user's request, 2026-12-26: they were their icon made a flat piece).
// They are modelled and baked in Blender into two small files of geometry with a picture each: what is gathered, felled, mined or
// hunted (tools/blender/drops.py) and what is made, worn or caught (gear.py and clothes.py). All that is out shares two textures
// and a few materials. What has a model somewhere else in the game, held or placed, uses that one (icons.js dropModel)
import * as THREE from 'three';

const BASE = 'assets/drops/';
// Two lots (V: bumped when the files change, so that no browser goes on with the old ones). The first, what is gathered, comes soon after
// the start; the second, what is made, worn and caught (tools/blender/gear.py), only when one of its things is on the ground
const pack = (name, V) => ({ name, V, state: 0, head: null, bufs: null, mats: null });   // (state: 0 not asked for, 1 loading, 2 here, -1 it failed)
const FIRST = pack('drops', '1'), GEAR = pack('gear', '1');
// Its things: the insects, the clothes and the rest. What shares a shape: the sizes of a rug and the metals of an armour (the game's colour)
export const GEAR_IDS = new Set(`lasso cepillo herraduras alforjas belt_pouch sealed_letter small_parcel rattle deer_call caballo lamp_oil frasco disinfectant antibiotic tattoo_ink tinderbox
mapa_vacio mapa paper_map phone compass_north rifle_cartridge shotgun_shell bread_roll sponge_cake tattoo_kit bandage suture_kit splint painkiller poultice fuel_can fuel_can_empty spare_tyre
engine_parts lamp_unit wrench oar glass leather_quiver alfombra alfombra_persa alfombra_rayas alfombra_rombos alfombra_trenzada mariposa polilla mariquita escarabajo saltamontes grillo libelula luciernaga
camisa linen_shirt rolled_shirt camiseta_interior tunica tunica_larga dress wool_jumper chaleco delantal leather_apron pantalon jeans cargo_trousers shorts dungarees falda long_skirt calzoncillos bragas
calcetines wool_socks botas lined_boots trainers gloves wool_coat sheepskin_jacket wolf_lined_coat denim_jacket leather_jacket raincoat long_coat sombrero gorro cap lazo diadema flor_pelo horquillas corona_flores
hijab scarf armour_helmet armour_cuirass armour_greaves armour_boots costume_ghost costume_scarecrow costume_witch costume_vampire costume_pirate costume_skeleton costume_animal costume_pumpkin costume_shepherd
costume_king costume_angel costume_snowman costume_reindeer costume_farmer costume_grape_picker`.split(/\s+/));
const SHAPE = { casco: 'armour_helmet', peto: 'armour_cuirass', grebas: 'armour_greaves', botas: 'armour_boots' }, RUG_K = { '1x2': 1.1, '2x2': 1.2, '2x3': 1.3, '3x4': 1.45 };
// Which model a thing has: [its lot, its name there, its scale], or null
const WHERE = new Map();
function where(id) {
  let w = WHERE.get(id);
  if (w !== undefined) return w;
  const rug = /^(alfombra\w*?)_(\dx\d)$/.exec(id), arm = /^(casco|peto|grebas|botas)_(cobre|hierro|oro)$/.exec(id), key = rug ? rug[1] : arm ? SHAPE[arm[1]] : id;
  w = GEAR_IDS.has(key) ? [GEAR, key, rug ? RUG_K[rug[2]] || 1 : 1] : FIRST.state === 2 && Object.hasOwn(FIRST.head.items, id) ? [FIRST, id, 1] : null;
  if (w || FIRST.state === 2) WHERE.set(id, w);
  return w;
}
export const dropsReady = () => FIRST.state === 2;
export const hasDrop = id => { const w = where(id); return !!w && w[0].state === 2 && Object.hasOwn(w[0].head.items, w[1]); };
// Whether it takes a colour (what is dyed, and the metal of an armour)
export const dropDyes = id => hasDrop(id) && where(id)[0].head.items[where(id)[1]].g.some(([c]) => c === 4 || c === 5);
// Whether its model is on its way (asked for now if it was not): until then nothing is drawn, rather than its icon for a moment
export function dropWaits(id, small = false) {
  const w = where(id);
  if (!w || w[0] !== GEAR) return false;
  if (!GEAR.state) load(GEAR, null, small);
  return GEAR.state === 1;
}

// Ask for the first lot (small: the picture at half its size on a phone or a slow card); done() once they can be drawn
export const loadDrops = (done, small = false) => load(FIRST, done, small);
export const loadGear = (done, small = false) => load(GEAR, done, small);
async function load(P, done, small) {
  if (P.state) return;
  P.state = 1;
  try {
    const url = ext => `${BASE}${P.name}.${ext}?v=${P.V}`, get = ext => fetch(url(ext)).then(r => { if (!r.ok) throw new Error(`${P.name}.${ext} ${r.status}`); return r; });
    const [bin, img] = await Promise.all([get('bin').then(r => r.arrayBuffer()), get('webp').then(r => r.blob()).then(picture(small))]);
    const n = new DataView(bin).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n)));
    let at = 4 + n;
    const take = (T, count) => { const a = new T(bin, at, count); at += a.byteLength; return a; };
    P.bufs = { pos: take(Int16Array, h.nv * 4), nor: take(Int8Array, h.nv * 4), uv: take(Uint16Array, h.nv * 2), idx: take(Uint16Array, h.ni) };
    P.head = h;
    const map = new THREE.Texture(img); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4; map.needsUpdate = true;
    P.mats = CLASSES.map(f => f(map));
    P.state = 2;
    done?.();
  } catch (e) { P.state = -1; console.warn('drops3d: the models of what lies about did not come, their icons stay', e); }
}
// The materials, by class (tools/blender/drops.py). Of three kinds of program only: what is alike shares it
const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); WHITE.colorSpace = THREE.SRGBColorSpace; WHITE.needsUpdate = true;
const std = o => new THREE.MeshStandardMaterial(o);
const CLASSES = [
  map => std({ map, roughness: 0.88 }),
  map => std({ map, roughness: 0.38, metalness: 0.12 }),
  map => std({ map, roughness: 0.8, side: THREE.DoubleSide }),
  map => std({ map, roughness: 0.12, transparent: true, opacity: 0.86, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.16 }),   // (a gem, ice: some of the light goes through)
  map => std({ map, roughness: 0.92, side: THREE.DoubleSide }),       // (dyed cloth: its colour, DYED)
  map => std({ map, roughness: 0.4, metalness: 0.45 }),               // (an armour's metal: the same)
  () => std({ map: WHITE, color: '#cfe2dc', roughness: 0.06, transparent: true, opacity: 0.24, depthWrite: false, emissiveMap: WHITE, emissive: '#cfe2dc', emissiveIntensity: 0.06 }),   // (glass)
  map => std({ map, roughness: 0.4, metalness: 0.45 }),
];
const DYED = new Map(), GEO = new Map();
function matOf(P, c, color) {
  if (!color || (c !== 4 && c !== 5)) return P.mats[c];
  const k = c + color;
  let m = DYED.get(k);
  if (!m) { m = P.mats[c].clone(); m.color.set(color); DYED.set(k, m); }
  return m;
}
// (upside down as Blender's rows go: v runs up in the picture)
const picture = small => async blob => {
  const full = await createImageBitmap(blob, { imageOrientation: 'flipY' });
  if (!small) return full;
  const half = await createImageBitmap(full, { resizeWidth: full.width >> 1, resizeHeight: full.height >> 1, resizeQuality: 'high' });
  full.close?.();
  return half;
};

function geometry(P, id) {
  let g = GEO.get(id);
  if (g) return g;
  const { head, bufs } = P, it = head.items[id], [v0, vn] = it.v, n = it.g.reduce((s, x) => s + x[2], 0);
  g = new THREE.BufferGeometry();
  // (a part of the shared numbers copied out: three.js sends each attribute's whole array to the card)
  g.setAttribute('position', new THREE.BufferAttribute(bufs.pos.slice(v0 * 4, (v0 + vn) * 4), 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(bufs.nor.slice(v0 * 4, (v0 + vn) * 4), 4, true));
  g.setAttribute('uv', new THREE.BufferAttribute(bufs.uv.slice(v0 * 2, (v0 + vn) * 2), 2, true));
  g.setIndex(new THREE.BufferAttribute(bufs.idx.slice(it.i, it.i + n), 1));
  it.g.forEach(([, start, count], i) => g.addGroup(start, count, i));
  g.computeBoundingBox(); g.computeBoundingSphere();
  GEO.set(id, g);
  return g;
}

// The model of a thing, centred on the origin and at its size (as dropModel's), or null; color: its dye. Its geometry and materials are
// shared: never dispose of them
export function drop3d(id, color = null) {
  if (!hasDrop(id)) return null;
  const [P, key, k] = where(id), it = P.head.items[key], root = new THREE.Group(), o = new THREE.Mesh(geometry(P, key), it.g.length > 1 ? it.g.map(([c]) => matOf(P, c, color)) : matOf(P, it.g[0][0], color));
  o.scale.setScalar(it.s * k); o.castShadow = true; o.userData.shared = true;
  root.add(o);
  return root;
}
