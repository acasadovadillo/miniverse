// 3D models of what is placed and of what is in the world: workstations (bench, oven, anvil,
// loom, stove), furniture (bed, table, chairs, shelves, lamps, chests, rugs, flowerpots, display cases),
// things for the ranch and the garden (henhouse, stable, beehive, feeder, sprinkler, crops at each stage), the
// hearth with a chimney, the village's things (stalls, board, fountain, pier, mailbox, street lamp
// and sign), the places to discover (camp, tower, shipwreck, temple, altar, cave,
// lighthouse) and the treasure chests.
//
// Each model is made once, in local coordinates (the ground at y = 0, the centre of its tile at the origin
// and the front facing +z), with its pieces grouped by material to merge them later with those of the rest of the
// chunk into a few meshes. What is not merged (fire, glass, water) goes apart, as do its lights.
import * as THREE from 'three';
import { flowerBunch } from './flowers3d.js';
import { Builder, mat, rockGeo, snowCap } from './geo.js';
import { wood as wood0, stone as stone0, rockFace, rng, rug, rugDesign, notes, awning, planks, furrows, artwork, bark } from './textures.js';
import { animalModel, disposeAnimal } from './animals.js';
import { apagado } from '../arte.js';
import { fountain, FOUNT_MATS } from './fountain3d.js';
import { mailbox, MAIL_MATS } from './mailbox3d.js';
import { fuelPump, fuelStation, PUMP_MATS } from './pump3d.js';
import { CITY_MATS, CITY_THINGS } from './citypieces3d.js';
import { windmill, coachShelter, breadOven, MILL_MATS } from './mill3d.js';
import { carLift, toolBench, GARAGE_MATS } from './garage3d.js';
import { carport } from './carport3d.js';
import { gunCounter } from './gunshop3d.js';
import { clothesCounter } from './clothesshop3d.js';
import { meatCounter, gondola, drinksFridge, mirrorStation, examCouch, dentistChair, cashMachine } from './localpieces3d.js';
import { pew } from './chapel3d.js';
import { desk } from './law3d.js';
import { shopCounter, displayShelf, goodsCrate } from './shop3d.js';
import { cupModel, diceModel, tileBox, gameTable } from './tgmodels.js';
import { archModel, ringModel } from './wedding3d.js';
import { tintOf, grainOf } from './tints.js';
import { trough, hitchingPost } from './stable3d.js';
import { iceBox, washTub } from './washday3d.js';
import { rodRest } from './rest3d.js';
import { cloche } from './glass3d.js';
import { compostBin, manureHeap, troughFill, soilBits } from './soil3d.js';
import { weeds, eaten, slugs, holed, scarecrow } from './pests3d.js';
import { KIT, PLACE_MATS, placeMat } from './places3d.js';
import { ROAD_KIT, ROAD_MATS } from './roads3d.js';

// The models' boxes with bevelled edges, by their material: rounded on soft things (blankets, sheets,
// cushions, leather), with the edge worn on wood and a little on stone
const BEVEL = Object.assign(
  Object.fromEntries(['quilt', 'quiltB', 'quiltK', 'quiltK2', 'pillowK', 'sheet', 'cloth', 'sofa', 'sofaB', 'leather', 'leatherD', 'baby'].map(k => [k, 0.04])),
  Object.fromEntries(['wood', 'dark', 'light', 'plank', 'hull'].map(k => [k, 0.012])),
  Object.fromEntries(['stone', 'brick', 'temple', 'templeD', 'rock', 'marble', 'marbleD'].map(k => [k, 0.018])),
  { ashlar: 0.035, ashlarW: 0.02, ashlarV: 0.02, oldWood: 0.012, plankGrey: 0.01, splitWood: 0.006 },
);
import { CROPS, ITEMS } from '../items.js';
import { winterCrop } from './wintercrops.js';
import { BULKY } from '../carry-items.js';
import * as CARRY from '../carry-items.js';   // (BARROW: read as a namespace, so this file loads before the logic has it)
import { WALL_H, FLOOR_H } from './build3d.js';
import { SOLIDS, hull } from '../world/fit.js';
import { Kit, Sheet, bellTower, bellTowerIn } from './monuments3d.js';
import { L } from '../citylook.js';
import { TOWER, inHole, GALLERY, WATCHTOWERS, LIGHTHOUSES, BELLTOWERS, BELL, SIDE } from '../world/tower.js';
import { STAIR, UP_H, SCAFF_H, LADDER_RUN } from '../world/storey.js';
import { COACH, coachGeos } from './coachgeo.js';

// ---------- materiales ----------
let MATS;
export function modelMats() {
  if (MATS) return MATS;
  // (all colours muted, so they do not clash with the sober world: see apagado() in arte.js; what glows is not)
  const c = (color, o = {}) => mat({ color: apagado(color), surf: o.emissive || o.transparent || o.metalness === 1 ? 'off' : o.metalness > 0.3 ? 'metal' : o.roughness >= 0.95 ? 'cloth' : 'plain', ...o }), wood = b => wood0(apagado(b)), stone = (b, photo) => stone0(apagado(b), photo);
  MATS = {
    wood: mat({ map: wood('#8a5a34'), roughness: 0.7 }), dark: mat({ map: wood('#5e3b22'), roughness: 0.7 }), light: mat({ map: wood('#b88454'), roughness: 0.7 }),
    plank: mat({ map: planks(), roughness: 0.75, color: '#d2c6b6' }), stone: mat({ map: stone('#9a948a') }), brick: mat({ map: stone('#b0705a') }), soot: c('#2a2220', { roughness: 1 }),
    sheet: c('#f4efe6', { roughness: 0.95 }), quilt: c('#d0574a', { roughness: 0.95 }), quiltB: c('#f0c25a', { roughness: 0.95 }), cloth: c('#e8e0d0', { roughness: 0.95 }),
    pot: c('#b8643c', { roughness: 0.8 }), soil: c('#4a3020'), leaf: c('#4f9a3a', { flatShading: true }), leafD: c('#3f7a2e', { flatShading: true }),
    rug: mat({ map: rug(), roughness: 1 }), pelt: c('#8a7e6a', { roughness: 1 }), peltD: c('#4e463c', { roughness: 1 }), peltL: c('#cfc4ae', { roughness: 1 }), brass: c('#c89a48', { metalness: 0.7, roughness: 0.35 }), iron: c('#3a3634', { metalness: 0.55, roughness: 0.45 }), steel: c('#8a929a', { metalness: 0.7, roughness: 0.3 }),
    gold: c('#f0c840', { metalness: 0.8, roughness: 0.25 }), copper: c('#c8743a', { metalness: 0.6, roughness: 0.4 }),
    horn: c('#d9c7a2', { roughness: 0.45 }), hornTip: c('#3e3026', { roughness: 0.4 }),   // (Paco's hunting horn: the horn's ivory and its dark point)
    // (the legends' rugs, legendtrophy.js: the King of the Wood's cream-white hide; the Old One of the Hill's dark one, his back silver)
    peltW: c('#d8d0be', { roughness: 1 }), peltWD: c('#c2b8a4', { roughness: 1 }), peltWL: c('#ece6d8', { roughness: 1 }),
    peltB: c('#463c34', { roughness: 1 }), peltBD: c('#2e2620', { roughness: 1 }), peltBS: c('#9e988c', { roughness: 1 }),
    candle: c('#fff4dc', { roughness: 0.8 }), shade: c('#f4dca0', { emissive: '#ffb860', emissiveIntensity: 0.6, roughness: 0.9, side: THREE.DoubleSide }),
    books: ['#a83a32', '#3a5aa0', '#3f8a44', '#d8a83a', '#7a4aa0', '#e0e0d0'].map(x => c(x, { roughness: 0.8 })),
    red: c('#c83a32'), white: c('#f0ece4'), straw: c('#e0c060', { roughness: 1 }), hay: c('#d8b860', { roughness: 1 }), rope: c('#c8a870'),
    notes: mat({ map: notes() }), awning: mat({ map: awning('#a8483e', '#e0d8c8'), side: THREE.DoubleSide }), awningB: c('#3a6ab8', { side: THREE.DoubleSide }), awningG: c('#4a9a4a', { side: THREE.DoubleSide }),
    water: new THREE.MeshStandardMaterial({ color: '#47666a', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: '#8a9aa0', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.3, depthWrite: false }),
    glow: new THREE.MeshBasicMaterial({ color: '#ff9a3a' }), ember: c('#ff6a20', { emissive: '#ff4a10', emissiveIntensity: 1.2 }),
    sand: c('#d8c08a', { roughness: 1 }), moss: c('#5a7a3a', { flatShading: true }), dirt: mat({ map: furrows(), roughness: 1 }),
    canvas: c('#d8c8a0', { side: THREE.DoubleSide, roughness: 1 }), tentStripe: c('#a8442a', { side: THREE.DoubleSide }), lamp: c('#fff2c0', { emissive: '#ffd070', emissiveIntensity: 1.5 }),
    hull: mat({ map: wood('#6a4a30'), roughness: 0.9 }), temple: mat({ map: stone('#c8bca0') }), templeD: mat({ map: stone('#8a8070') }), crystal: c('#7ae0ff', { emissive: '#3ab0ff', emissiveIntensity: 0.8, roughness: 0.1 }), amethyst: c('#a860e8', { emissive: '#6a20c0', emissiveIntensity: 0.7, roughness: 0.15 }),
    snow: c('#f4f8fc', { roughness: 0.85 }), rock: mat({ map: stone('#8a857c', 'roca'), flatShading: true }), dark0: c('#0a0806', { roughness: 1 }), stripeR: c('#c83a32'), lens: c('#fff6c8', { emissive: '#ffe080', emissiveIntensity: 2 }),
    bee: c('#e8c040'), sofa: c('#3f6a5a', { roughness: 0.95 }), sofaB: c('#5a8a74', { roughness: 0.95 }), leather: c('#8a5a34', { roughness: 0.85 }), leatherD: c('#5e3b22', { roughness: 0.85 }),
    porcelain: c('#f4f2ee', { roughness: 0.22 }), quiltK: c('#5a9ad8', { roughness: 0.95 }), quiltK2: c('#e88aa8', { roughness: 0.95 }), pillowK: c('#f4d86a', { roughness: 0.95 }),
    rug_persa: mat({ map: rugDesign('persa'), roughness: 1 }), rug_rayas: mat({ map: rugDesign('rayas'), roughness: 1 }), rug_rombos: mat({ map: rugDesign('rombos'), roughness: 1 }),
    rug_trenzada: mat({ map: rugDesign('trenzada'), roughness: 1, alphaTest: 0.5 }),
    art_valle: mat({ map: artwork('valle'), roughness: 0.9 }), art_mar: mat({ map: artwork('mar'), roughness: 0.9 }), art_flores: mat({ map: artwork('flores'), roughness: 0.9 }), art_noche: mat({ map: artwork('noche'), roughness: 0.9 }),
    // The places' stone, without painted ashlars: each ashlar is a piece
    ashlar: mat({ map: rockFace(apagado('#b4ab9a')), roughness: 0.92 }), marble: mat({ map: rockFace(apagado('#d2c8b0')), roughness: 0.75 }), marbleD: mat({ map: rockFace(apagado('#9a907e')), roughness: 0.85 }),
    crag: mat({ map: rockFace(apagado('#8e887e')), flatShading: true, roughness: 0.95 }), snowcap: snowCap({ flatShading: true }),
    towerWall: towerCut(mat({ map: stone('#a8a090'), roughness: 0.92 })), towerStone: towerCut(mat({ map: rockFace(apagado('#9a907e')), roughness: 0.9 })),
    towerDark: towerCut(mat({ color: '#1c1714', roughness: 1 })),
    // (what is inside the cave's mouth: dark rock, seen toward the back)
    cavein: mat({ map: rockFace(apagado('#5a524a')), color: '#4a4440', flatShading: true, roughness: 1, side: THREE.BackSide }),
    // (the well: its stone lining, darker toward the bottom with the vertex colour, and the still water below, dark and
    // smooth as a mirror: what is seen in it is the sky of the opening, dimmed, which at night goes dark with it)
    wellShaft: mat({ map: rockFace(apagado('#8e867a')), vertexColors: true, roughness: 0.95 }), wellWater: c('#b4c6cc', { metalness: 1, roughness: 0.08 }),
    baby: c('#f4e6c8', { roughness: 0.95 }), mirror: c('#d8eef4', { metalness: 0.6, roughness: 0.08 }), plate: c('#f0ece0', { roughness: 0.4 }), plateB: c('#5a7ab8', { roughness: 0.4 }),
  };
  return MATS;
}

// The tower from inside: while the player is inside (and not in first person), what would hide them is not painted:
// what is above their head and the wall on the camera's side (engine.js sets it every frame)
export const TOWER_CUT = { player: { value: new THREE.Vector3() }, toCam: { value: new THREE.Vector2(0, 1) }, inside: { value: 0 } };
function towerCut(m) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tcPlayer: TOWER_CUT.player, tcCam: TOWER_CUT.toCam, tcIn: TOWER_CUT.inside });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTcW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvTcW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 tcPlayer;\nuniform vec2 tcCam;\nuniform float tcIn;\nvarying vec3 vTcW;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (tcIn > 0.5) {
        vec2 d = vTcW.xz - tcPlayer.xz;
        float ahead = dot(d, tcCam);
        if (length(d) < 6.0 && (vTcW.y > tcPlayer.y + 2.3 || (ahead > 0.3 && vTcW.y > tcPlayer.y + 0.25))) discard;
      }`);
  };
  m.customProgramCacheKey = () => 'torre-recorte';
  return m;
}

// ---------- a model being built ----------
// (each piece also notes its box in solids: what the model takes up, so it is not placed cutting through something
// else)
class Model {
  constructor() { this.parts = new Map(); this.extras = []; this.lights = []; this.fires = []; this.smoke = []; this.solids = []; }
  B(key) { let b = this.parts.get(key); if (!b) { this.parts.set(key, (b = new Builder())); b.grain = grainOf(key); } return b; }
  box(key, x0, y0, z0, x1, y1, z1, s = 0.5) {
    const b = [Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)];
    const r = BEVEL[key];
    if (r) this.B(key).roundBox(...b, r, { s }); else this.B(key).box(...b, { s });
    this.solids.push(b); return this;
  }
  geo(key, g, x, y, z, rot = [0, 0, 0], scale = [1, 1, 1]) {
    const m4 = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...(typeof scale === 'number' ? [scale, scale, scale] : scale)));
    this.B(key).addGeometry(g, m4);
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(m4);
    this.solids.push([bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z]);
    return this;
  }
  // A cylinder with its base at y (r0 at the bottom, r1 at the top)
  cyl(key, x, y, z, r0, r1, h, seg = 10, rot) { return this.geo(key, cylGeo(r0, r1, h, seg), x, y, z, rot); }
  ball(key, x, y, z, sx, sy = sx, sz = sx, seg = 10) { return this.geo(key, SPHERE[seg] ||= new THREE.SphereGeometry(1, seg, Math.max(4, seg - 2)), x, y, z, [0, 0, 0], [sx, sy, sz]); }
  extra(o) { this.extras.push(o); return this; }
  light(x, y, z, o = {}) { this.lights.push({ x, y, z, color: '#ffb870', intensity: 3, range: 8, flicker: false, ...o }); return this; }
  fire(x, y, z, s = 1) { this.fires.push([x, y, z, s]); return this; }
}
const SPHERE = {}, CYL = new Map();
function cylGeo(r0, r1, h, seg) {
  const k = `${r0}:${r1}:${h}:${seg}`;
  if (!CYL.has(k)) { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(0, h / 2, 0); CYL.set(k, g); }
  return CYL.get(k);
}
// A stave barrel: a sixteen-sided turning with the belly in the middle, flat-shaded so each stave shows
let BARREL;
function barrelGeo() {
  if (BARREL) return BARREL;
  const pts = [];
  for (let i = 0; i <= 8; i++) { const y = (i / 8) * 0.84; pts.push(new THREE.Vector2(0.27 + 0.05 * Math.sin(Math.PI * y / 0.84), y)); }
  const g = new THREE.LatheGeometry(pts, 16).toNonIndexed();
  g.computeVertexNormals();
  return (BARREL = g);
}
const CONE = new THREE.ConeGeometry(1, 1, 10), ICO = new THREE.IcosahedronGeometry(1, 0), ICO1 = new THREE.IcosahedronGeometry(1, 1), TORUS = new THREE.TorusGeometry(1, 0.08, 6, 20), DODECA = new THREE.DodecahedronGeometry(1, 0);

// ---------- pieces of revolution (the well) ----------
// A quad with a normal per vertex (and, if it goes with vertex colour, its tone), turned if needed so it
// faces where its normals say
function quad4(B, ps, ns, uvs, cs) {
  const [a, b, c] = ps, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], n = [0, 1, 2].map(k => ns[0][k] + ns[1][k] + ns[2][k] + ns[3][k]);
  const i = B.pos.length / 3, flip = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0;
  if (cs && !B.col) B.col = new Array(B.pos.length).fill(1);
  for (let j = 0; j < 4; j++) {
    B.pos.push(...ps[j]); B.nor.push(...ns[j]); B.uv.push(...uvs[j]);
    if (B.col) { const c = cs?.[j] ?? 1; B.col.push(c, c, c); }
  }
  B.idx.push(...(flip ? [i, i + 2, i + 1, i, i + 3, i + 2] : [i, i + 1, i + 2, i, i + 2, i + 3]));
}
// A piece of revolution: the profile (points [r, y], in order, closed) swept from a0 to a1 around the y axis, with each
// side of the profile smooth along the turn and the two end faces flat (a stone of the well's rim, the coping).
// s: metres per repetition of the texture
function sweep(B, prof, a0, a1, s = 0.6) {
  const seg = Math.max(2, Math.ceil((a1 - a0) / 0.2)), n = prof.length;
  let cr = 0, cy = 0;
  for (const [r, y] of prof) { cr += r / n; cy += y / n; }
  for (let e = 0; e < n; e++) {
    const [r0, y0] = prof[e], [r1, y1] = prof[(e + 1) % n];
    let nr = y1 - y0, ny = r0 - r1, l = Math.hypot(nr, ny) || 1;
    nr /= l; ny /= l;
    if (nr * ((r0 + r1) / 2 - cr) + ny * ((y0 + y1) / 2 - cy) < 0) { nr = -nr; ny = -ny; }   // (outward from the profile)
    for (let i = 0; i < seg; i++) {
      const aa = a0 + ((a1 - a0) * i) / seg, ab = a0 + ((a1 - a0) * (i + 1)) / seg, P = (r, y, a) => [Math.cos(a) * r, y, Math.sin(a) * r], N = a => [Math.cos(a) * nr, ny, Math.sin(a) * nr];
      const U = (a, r) => (a * (r0 + r1)) / 2 / s, V = (r, y) => (Math.abs(ny) > 0.7 ? r : y) / s;
      quad4(B, [P(r0, y0, aa), P(r0, y0, ab), P(r1, y1, ab), P(r1, y1, aa)], [N(aa), N(ab), N(ab), N(aa)], [[U(aa), V(r0, y0)], [U(ab), V(r0, y0)], [U(ab), V(r1, y1)], [U(aa), V(r1, y1)]]);
    }
  }
  // (the ends: the profile as a fan from its centre)
  for (const [a, sg] of [[a0, -1], [a1, 1]]) {
    const nn = [-Math.sin(a) * sg, 0, Math.cos(a) * sg], P = (r, y) => [Math.cos(a) * r, y, Math.sin(a) * r], c = P(cr, cy);
    for (let e = 0; e < n; e++) {
      const p = prof[e], q = prof[(e + 1) % n];
      quad4(B, [c, P(...p), P(...q), c], [nn, nn, nn, nn], [[cr / s, cy / s], [p[0] / s, p[1] / s], [q[0] / s, q[1] / s], [cr / s, cy / s]]);
    }
  }
}
// A tube (the inner or outer face of a cylinder), smooth, through the heights ys; inward: facing the axis. tone(y):
// the tone per vertex at each height (for what goes with vertex colour)
function tube(B, r, ys, inward, { seg = 28, s = 0.6, tone = null } = {}) {
  const sg = inward ? -1 : 1;
  for (let i = 0; i < seg; i++) for (let j = 0; j < ys.length - 1; j++) {
    const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2, y0 = ys[j], y1 = ys[j + 1], P = (q, y) => [Math.cos(q) * r, y, Math.sin(q) * r], N = q => [Math.cos(q) * sg, 0, Math.sin(q) * sg];
    const t0 = tone?.(y0), t1 = tone?.(y1);
    quad4(B, [P(a, y0), P(b, y0), P(b, y1), P(a, y1)], [N(a), N(b), N(b), N(a)], [[(a * r) / s, y0 / s], [(b * r) / s, y0 / s], [(b * r) / s, y1 / s], [(a * r) / s, y1 / s]], tone ? [t0, t0, t1, t1] : null);
  }
}
const BAIL = new THREE.TorusGeometry(0.128, 0.007, 4, 12, Math.PI);   // (the bucket's handle: half a ring)

// ---------- furniture and stations ----------
let DOME;
// The «?» of what this game does not know (from a newer version): five by seven little squares, top to bottom
const QUESTION = ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'];
// The tub's measures (BUILD.banera), in its local frame: the outside from z0 to z1 (two tiles along +z), half-width x,
// wall thickness t, the floor inside at `floor` and the water at `water`. actors.js puts the bather and the foam by them
export const TUB = { z0: -0.4, z1: 1.38, x: 0.42, t: 0.07, floor: 0.3, water: 0.52 };
const BUILD = {
  // What comes from a newer version of the game that this one does not know (see unknownObject in world/scenes.js): a
  // wooden box with a golden «?» on each side, so it shows that there is something there for which the page must be
  // reloaded to see it
  unknown(m) {
    const H = 0.7, R = 0.35, P = 0.07, E = 0.012;
    m.box('wood', -R, 0, -R, R, H, R);
    for (const y of [0, H - 0.06]) { m.box('dark', -R - 0.01, y, -R - 0.01, R + 0.01, y + 0.06, -R + 0.05); m.box('dark', -R - 0.01, y, R - 0.05, R + 0.01, y + 0.06, R + 0.01); }
    // (each little square, on the four faces: u across the face, v down from the top)
    QUESTION.forEach((row, v) => [...row].forEach((ch, u) => {
      if (ch !== '#') return;
      const a = -2.5 * P + u * P, y1 = H - 0.1 - v * P, y0 = y1 - P;
      m.box('gold', a, y0, R, a + P, y1, R + E).box('gold', -a - P, y0, -R - E, -a, y1, -R);
      m.box('gold', R, y0, -a - P, R + E, y1, -a).box('gold', -R - E, y0, a, -R, y1, a + P);
    }));
  },
  // (a picture or a rug from a newer version: a plank with the «?», hung on the wall or flat on the floor)
  unknown_hang(m) {
    const R = 0.3, y1 = 1.78, P = 0.07, z = -0.02;
    m.box('wood', -R, y1 - 0.62, -0.05, R, y1, z);
    QUESTION.forEach((row, v) => [...row].forEach((ch, u) => { if (ch === '#') m.box('gold', -2.5 * P + u * P, y1 - 0.07 - (v + 1) * P, z, -2.5 * P + (u + 1) * P, y1 - 0.07 - v * P, z + 0.012); }));
  },
  unknown_rug(m) {
    const R = 0.42, P = 0.07, y = FLOOR_H + 0.03;
    m.box('wood', -R, FLOOR_H, -R, R, y, R);
    QUESTION.forEach((row, v) => [...row].forEach((ch, u) => { if (ch === '#') m.box('gold', -2.5 * P + u * P, y, -3.5 * P + v * P, -2.5 * P + (u + 1) * P, y + 0.006, -3.5 * P + (v + 1) * P); }));
  },
  cama(m) {
    const L = 1.9, W = 0.98, z0 = -0.46, z1 = z0 + L;
    m.box('dark', -W / 2, 0, z0, -W / 2 + 0.08, 1.0, z0 + 0.08).box('dark', W / 2 - 0.08, 0, z0, W / 2, 1.0, z0 + 0.08).box('wood', -W / 2 + 0.08, 0.35, z0 + 0.01, W / 2 - 0.08, 0.92, z0 + 0.07);
    m.box('dark', -W / 2, 0, z1 - 0.08, -W / 2 + 0.08, 0.62, z1).box('dark', W / 2 - 0.08, 0, z1 - 0.08, W / 2, 0.62, z1).box('wood', -W / 2 + 0.08, 0.3, z1 - 0.07, W / 2 - 0.08, 0.55, z1 - 0.01);
    m.box('wood', -W / 2, 0.22, z0 + 0.08, W / 2, 0.34, z1 - 0.08).box('sheet', -W / 2 + 0.03, 0.34, z0 + 0.09, W / 2 - 0.03, 0.5, z1 - 0.09);
    m.box('quilt', -W / 2 + 0.01, 0.42, z0 + 0.62, W / 2 - 0.01, 0.53, z1 - 0.1).box('quilt', -W / 2 - 0.005, 0.2, z0 + 0.62, -W / 2 + 0.01, 0.53, z1 - 0.1).box('quilt', W / 2 - 0.01, 0.2, z0 + 0.62, W / 2 + 0.005, 0.53, z1 - 0.1);
    m.box('quiltB', -W / 2 + 0.005, 0.425, z0 + 0.62, W / 2 - 0.005, 0.535, z0 + 0.74).box('sheet', -0.34, 0.5, z0 + 0.14, 0.34, 0.64, z0 + 0.46);
  },
  // Double bed: two tiles wide (toward +x) and two long, with two pillows
  sofa(m) {   // two-seater (its tile and the one to its right, +x): legs, seat with two cushions, back and arms
    const x0 = -0.46, x1 = 1.46, z0 = -0.42, z1 = 0.4;
    for (const x of [x0 + 0.04, x1 - 0.1]) for (const z of [z0 + 0.04, z1 - 0.1]) m.box('dark', x, 0, z, x + 0.06, 0.12, z + 0.06);
    m.box('sofa', x0, 0.12, z0, x1, 0.3, z1);                                                       // the base
    m.box('sofaB', x0 + 0.14, 0.3, z0 + 0.16, 0.47, 0.44, z1 - 0.01).box('sofaB', 0.53, 0.3, z0 + 0.16, x1 - 0.14, 0.44, z1 - 0.01);   // the seat cushions
    m.box('sofa', x0, 0.3, z0, x1, 0.86, z0 + 0.18);                                                 // the back
    for (const x of [x0, x1 - 0.14]) m.box('sofa', x, 0.3, z0, x + 0.14, 0.6, z1);                // the arms
    m.box('sofaB', 0.15, 0.44, z0 + 0.16, 0.42, 0.7, z0 + 0.26, 0.5).box('quiltB', 0.7, 0.44, z0 + 0.17, 0.92, 0.66, z0 + 0.26);   // two back cushions
  },
  // Leather armchair, single seat: legs, base, seat cushion, high wing back, arms and a cushion
  sillon(m) {
    const X = 0.42, z0 = -0.4, z1 = 0.38, a = 0.13;
    for (const x of [-X + 0.04, X - 0.1]) for (const z of [z0 + 0.04, z1 - 0.1]) m.box('dark', x, 0, z, x + 0.06, 0.1, z + 0.06);
    m.box('leather', -X, 0.1, z0, X, 0.3, z1);                                                       // the base
    m.box('leather', -X + a, 0.3, z0 + 0.18, X - a, 0.43, z1 - 0.01, 0.6);                          // the seat cushion
    m.box('leather', -X, 0.3, z0, X, 1.02, z0 + 0.18);                                               // the back
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -X : X - a, x1 = x0 + a;
      m.box('leather', x0, 0.3, z0 + 0.18, x1, 0.6, z1);                                             // the arms
      m.box('leatherD', x0 - 0.01, 0.6, z0 + 0.18, x1 + 0.01, 0.64, z1 + 0.01);                       // with their trim
      m.box('leather', x0, 0.64, z0 + 0.18, x1, 0.96, z0 + 0.34);                                    // the wings
    }
    m.box('leatherD', -X, 0.98, z0 - 0.01, X, 1.04, z0 + 0.19);
    m.box('quiltB', -0.17, 0.43, z0 + 0.19, 0.17, 0.74, z0 + 0.3, 0.5);                              // the cushion
  },
  // Low coffee table: top, legs, a shelf below with two books and, on top, a cup and a book
  mesa_baja(m) {
    const X = 0.46, Z = 0.3;
    m.box('light', -X, 0.38, -Z, X, 0.44, Z);
    for (const [a, b] of [[-X + 0.03, -Z + 0.03], [X - 0.09, -Z + 0.03], [-X + 0.03, Z - 0.09], [X - 0.09, Z - 0.09]]) m.box('wood', a, 0, b, a + 0.06, 0.38, b + 0.06);
    m.box('wood', -X + 0.04, 0.1, -Z + 0.04, X - 0.04, 0.13, Z - 0.04);                              // the shelf
    m.B('books1').box(-0.3, 0.13, -0.12, -0.02, 0.17, 0.1, { s: 0.5 }); m.B('books3').box(-0.27, 0.17, -0.1, -0.05, 0.2, 0.08, { s: 0.5 });
    m.cyl('plate', 0.22, 0.44, 0.04, 0.045, 0.05, 0.08, 10).cyl('soot', 0.22, 0.52, 0.04, 0.04, 0.04, 0.002, 10);   // a cup
    m.geo('plate', new THREE.TorusGeometry(0.025, 0.008, 4, 8), 0.275, 0.48, 0.04);
    m.B('books4').box(-0.22, 0.44, -0.14, 0.04, 0.47, 0.06, { s: 0.5 });
  },
  // Bedside table: legs, body, a drawer with a pull and, below, an opening with a book
  mesita(m) {
    const X = 0.25, z0 = -0.2, z1 = 0.18;
    for (const x of [-X, X - 0.05]) for (const z of [z0, z1 - 0.05]) m.box('dark', x, 0, z, x + 0.05, 0.08, z + 0.05);
    m.box('wood', -X, 0.08, z0, X, 0.12, z1).box('wood', -X, 0.12, z0, -X + 0.03, 0.58, z1).box('wood', X - 0.03, 0.12, z0, X, 0.58, z1).box('wood', -X, 0.12, z0, X, 0.58, z0 + 0.03);
    m.box('wood', -X + 0.03, 0.36, z0 + 0.03, X - 0.03, 0.39, z1);                                  // the drawer's bottom
    m.box('dark', -X + 0.03, 0.39, z1 - 0.03, X - 0.03, 0.56, z1 + 0.01).ball('brass', 0, 0.475, z1 + 0.025, 0.022);   // the drawer
    m.box('light', -X - 0.02, 0.58, z0 - 0.02, X + 0.02, 0.62, z1 + 0.02);
    m.B('books0').box(-0.16, 0.12, -0.1, -0.12, 0.32, 0.1, { s: 0.5 }); m.B('books5').box(-0.11, 0.12, -0.1, -0.07, 0.3, 0.1, { s: 0.5 });
  },
  // Chest of drawers: three big drawers with two pulls each, top and plinth
  comoda(m) {
    const X = 0.46, z0 = -0.24, z1 = 0.2;
    for (const x of [-X + 0.02, X - 0.08]) for (const z of [z0 + 0.02, z1 - 0.06]) m.box('dark', x, 0, z, x + 0.06, 0.08, z + 0.06);
    m.box('wood', -X, 0.08, z0, X, 0.9, z1).box('dark', -X - 0.01, 0.08, z0 - 0.01, X + 0.01, 0.14, z1 + 0.01);
    m.box('light', -X - 0.03, 0.9, z0 - 0.03, X + 0.03, 0.95, z1 + 0.03);
    for (const y of [0.17, 0.42, 0.66]) {
      m.box('light', -X + 0.05, y, z1, X - 0.05, y + 0.21, z1 + 0.02);
      for (const x of [-0.22, 0.22]) m.box('brass', x - 0.06, y + 0.095, z1 + 0.02, x + 0.06, y + 0.115, z1 + 0.04);
    }
  },
  cama_doble(m) {
    const L = 1.9, x0 = -0.47, x1 = 1.47, z0 = -0.46, z1 = z0 + L;
    m.box('dark', x0, 0, z0, x0 + 0.09, 1.1, z0 + 0.09).box('dark', x1 - 0.09, 0, z0, x1, 1.1, z0 + 0.09).box('wood', x0 + 0.09, 0.35, z0 + 0.01, x1 - 0.09, 1.0, z0 + 0.07);
    m.box('light', x0 + 0.3, 0.72, z0 + 0.075, x1 - 0.3, 0.9, z0 + 0.085);   // (a lighter panel on the headboard)
    m.box('dark', x0, 0, z1 - 0.09, x0 + 0.09, 0.62, z1).box('dark', x1 - 0.09, 0, z1 - 0.09, x1, 0.62, z1).box('wood', x0 + 0.09, 0.3, z1 - 0.07, x1 - 0.09, 0.55, z1 - 0.01);
    m.box('wood', x0, 0.22, z0 + 0.09, x1, 0.34, z1 - 0.09).box('sheet', x0 + 0.03, 0.34, z0 + 0.1, x1 - 0.03, 0.5, z1 - 0.1);
    m.box('quilt', x0 + 0.01, 0.42, z0 + 0.66, x1 - 0.01, 0.53, z1 - 0.1).box('quilt', x0 - 0.005, 0.2, z0 + 0.66, x0 + 0.01, 0.53, z1 - 0.1).box('quilt', x1 - 0.01, 0.2, z0 + 0.66, x1 + 0.005, 0.53, z1 - 0.1);
    m.box('quiltB', x0 + 0.005, 0.425, z0 + 0.66, x1 - 0.005, 0.535, z0 + 0.78);
    m.box('sheet', x0 + 0.12, 0.5, z0 + 0.14, 0.42, 0.64, z0 + 0.46).box('sheet', 0.58, 0.5, z0 + 0.14, x1 - 0.12, 0.64, z0 + 0.46);
  },
  // Child's bed: like yours, but shorter and lower, with a blue quilt
  cama_nino(m) {
    const L = 1.62, W = 0.86, z0 = -0.42, z1 = z0 + L;
    m.box('light', -W / 2, 0, z0, -W / 2 + 0.07, 0.8, z0 + 0.07).box('light', W / 2 - 0.07, 0, z0, W / 2, 0.8, z0 + 0.07).box('wood', -W / 2 + 0.07, 0.3, z0 + 0.01, W / 2 - 0.07, 0.72, z0 + 0.06);
    m.geo('pillowK', ICO, 0, 0.62, z0 + 0.04, [0, 0, 0], [0.09, 0.09, 0.02]);   // (a star on the headboard)
    m.box('light', -W / 2, 0, z1 - 0.07, -W / 2 + 0.07, 0.5, z1).box('light', W / 2 - 0.07, 0, z1 - 0.07, W / 2, 0.5, z1).box('wood', -W / 2 + 0.07, 0.26, z1 - 0.06, W / 2 - 0.07, 0.44, z1 - 0.01);
    m.box('wood', -W / 2, 0.18, z0 + 0.07, W / 2, 0.28, z1 - 0.07).box('sheet', -W / 2 + 0.03, 0.28, z0 + 0.08, W / 2 - 0.03, 0.42, z1 - 0.08);
    m.box('quiltK', -W / 2 + 0.01, 0.35, z0 + 0.5, W / 2 - 0.01, 0.45, z1 - 0.08).box('quiltK', -W / 2 - 0.005, 0.17, z0 + 0.5, -W / 2 + 0.01, 0.45, z1 - 0.08).box('quiltK', W / 2 - 0.01, 0.17, z0 + 0.5, W / 2 + 0.005, 0.45, z1 - 0.08);
    m.box('pillowK', -0.28, 0.42, z0 + 0.12, 0.28, 0.54, z0 + 0.38);
  },
  // Cot: with bars, a mattress and a little blanket
  cuna(m) {
    const x = 0.4, z = 0.3, h = 0.78;
    for (const [a, b] of [[-x, -z], [x - 0.06, -z], [-x, z - 0.06], [x - 0.06, z - 0.06]]) m.box('light', a, 0, b, a + 0.06, h, b + 0.06);
    m.box('wood', -x, 0.24, -z, x, 0.3, z).box('sheet', -x + 0.05, 0.3, -z + 0.05, x - 0.05, 0.38, z - 0.05).box('quiltK2', -x + 0.06, 0.36, 0, x - 0.06, 0.41, z - 0.06);
    for (const y of [0.3, h - 0.05]) m.box('light', -x, y, -z, x, y + 0.05, -z + 0.04).box('light', -x, y, z - 0.04, x, y + 0.05, z).box('light', -x, y, -z, -x + 0.04, y + 0.05, z).box('light', x - 0.04, y, -z, x, y + 0.05, z);
    for (let i = 1; i < 8; i++) { const u = -x + i * (2 * x / 8); m.box('light', u - 0.012, 0.33, -z + 0.005, u + 0.012, h - 0.05, -z + 0.03).box('light', u - 0.012, 0.33, z - 0.03, u + 0.012, h - 0.05, z - 0.005); }
    for (let i = 1; i < 5; i++) { const v = -z + i * (2 * z / 5); m.box('light', -x + 0.005, 0.33, v - 0.012, -x + 0.03, h - 0.05, v + 0.012).box('light', x - 0.03, 0.33, v - 0.012, x - 0.005, h - 0.05, v + 0.012); }
  },
  // Kitchen: a stone sink on a cabinet, with its tap
  fregadero(m) {
    m.box('wood', -0.45, 0, -0.3, 0.45, 0.82, 0.24).box('dark', -0.4, 0.08, 0.24, -0.02, 0.74, 0.26).box('dark', 0.02, 0.08, 0.24, 0.4, 0.74, 0.26);
    m.ball('brass', -0.06, 0.44, 0.27, 0.02).ball('brass', 0.06, 0.44, 0.27, 0.02);
    m.box('stone', -0.47, 0.82, -0.32, 0.47, 0.9, 0.27).box('soot', -0.3, 0.9, -0.18, 0.3, 0.902, 0.16).box('water', -0.27, 0.902, -0.15, 0.27, 0.905, 0.13);
    m.cyl('brass', 0, 0.9, -0.26, 0.025, 0.025, 0.22, 8).box('brass', -0.016, 1.08, -0.26, 0.016, 1.11, -0.1).ball('brass', 0, 1.13, -0.27, 0.035);
  },
  // Dresser: a low cupboard with doors and, on top, shelves with plates and jars
  alacena(m) {
    m.box('wood', -0.46, 0, -0.26, 0.46, 0.86, 0.2).box('light', -0.48, 0.86, -0.28, 0.48, 0.92, 0.22);
    m.box('dark', -0.42, 0.08, 0.2, -0.02, 0.78, 0.22).box('dark', 0.02, 0.08, 0.2, 0.42, 0.78, 0.22).ball('brass', -0.07, 0.46, 0.235, 0.022).ball('brass', 0.07, 0.46, 0.235, 0.022);
    m.box('wood', -0.46, 0.92, -0.26, 0.46, 1.95, -0.2).box('dark', -0.46, 0.92, -0.26, -0.41, 1.95, 0.0).box('dark', 0.41, 0.92, -0.26, 0.46, 1.95, 0.0).box('light', -0.48, 1.92, -0.28, 0.48, 1.98, 0.03);
    for (const y of [1.3, 1.62]) m.box('light', -0.41, y, -0.2, 0.41, y + 0.035, 0.0);
    for (let i = 0; i < 4; i++) { const u = -0.3 + i * 0.2; m.cyl(i % 2 ? 'plateB' : 'plate', u, 1.335, -0.12, 0.1, 0.1, 0.018, 14, [Math.PI / 2 - 0.25, 0, 0]); }
    for (const [u, k, h] of [[-0.28, 'pot', 0.16], [-0.08, 'glass', 0.2], [0.12, 'pot', 0.13], [0.3, 'copper', 0.18]]) m.cyl(k, u, 1.655, -0.1, 0.06, 0.055, h, 10);
  },
  // Wardrobe: tall, with two panelled doors, a cornice and legs
  armario(m) {
    m.box('wood', -0.46, 0.08, -0.3, 0.46, 2.0, 0.22).box('light', -0.5, 2.0, -0.33, 0.5, 2.08, 0.26).box('dark', -0.48, 0.08, -0.31, 0.48, 0.14, 0.24);
    for (const x of [-0.44, 0.39]) for (const z of [-0.28, 0.17]) m.box('dark', x, 0, z, x + 0.05, 0.08, z + 0.05);
    m.box('dark', -0.42, 0.2, 0.22, -0.012, 1.92, 0.245).box('dark', 0.012, 0.2, 0.22, 0.42, 1.92, 0.245);
    for (const [x0, x1] of [[-0.36, -0.07], [0.07, 0.36]]) m.box('wood', x0, 0.34, 0.245, x1, 0.92, 0.256).box('wood', x0, 1.1, 0.245, x1, 1.78, 0.256);
    m.ball('brass', -0.045, 1.02, 0.26, 0.022).ball('brass', 0.045, 1.02, 0.26, 0.022);
  },
  // Bathroom cabinet: low and white, with a drawer and two doors, legs and, on top, two folded towels and a bar of soap
  mueble_bano(m) {
    m.box('white', -0.42, 0.08, -0.22, 0.42, 0.7, 0.14).box('porcelain', -0.45, 0.7, -0.24, 0.45, 0.74, 0.17);
    for (const x of [-0.39, 0.34]) for (const z of [-0.19, 0.08]) m.box('steel', x, 0, z, x + 0.05, 0.08, z + 0.05);
    m.box('cloth', -0.38, 0.54, 0.14, 0.38, 0.66, 0.155).box('brass', -0.07, 0.59, 0.155, 0.07, 0.61, 0.17);
    m.box('cloth', -0.38, 0.13, 0.14, -0.012, 0.5, 0.155).box('cloth', 0.012, 0.13, 0.14, 0.38, 0.5, 0.155);
    m.ball('brass', -0.05, 0.36, 0.165, 0.018).ball('brass', 0.05, 0.36, 0.165, 0.018);
    m.box('quiltK', -0.34, 0.74, -0.18, -0.04, 0.8, 0.06).box('sheet', -0.32, 0.8, -0.16, -0.06, 0.85, 0.04);
    m.box('quiltK2', 0.18, 0.74, -0.06, 0.28, 0.77, 0.02);
  },
  // Counter with drawers: the dresser's lower part, with two drawers above the doors. a and b: how far it
  // extends on the left and on the right to join what is beside it (the top and, up to its edge, the body)
  encimera(m, a, b) {
    const l = +a || 0, r = +b || 0, bl = l ? l + 0.02 : 0, br = r ? r + 0.02 : 0;
    m.box('wood', -0.46 - bl, 0, -0.26, 0.46 + br, 0.86, 0.2).box('light', -0.48 - l, 0.86, -0.28, 0.48 + r, 0.92, 0.22);
    m.box('dark', -0.42, 0.62, 0.2, -0.02, 0.8, 0.22).box('dark', 0.02, 0.62, 0.2, 0.42, 0.8, 0.22).box('brass', -0.28, 0.7, 0.22, -0.16, 0.725, 0.24).box('brass', 0.16, 0.7, 0.22, 0.28, 0.725, 0.24);
    m.box('dark', -0.42, 0.08, 0.2, -0.02, 0.56, 0.22).box('dark', 0.02, 0.08, 0.2, 0.42, 0.56, 0.22).ball('brass', -0.07, 0.32, 0.235, 0.022).ball('brass', 0.07, 0.32, 0.235, 0.022);
  },
  // Bathroom: a porcelain bathtub with brass feet (two tiles long), a toilet and a washbasin with a mirror
  // The stairs up to an upper floor (world/storey.js), as the inn's: fifteen steps over three tiles, from the back edge of its
  // tile up along +z, closed at the sides and at its top end, with a rail on its right
  // A builder's ladder: two stiles leaning from the back edge of its tile to SCAFF_H at its front, and rungs every 28 cm
  ladder(m) {
    const H = SCAFF_H + 0.75, W = LADDER_RUN.W / 2 - 0.03, z0 = -0.5, z1 = -0.5 + LADDER_RUN.L * (H / SCAFF_H) * 0.92;
    for (const x of [-W, W]) beam(m, 'wood', [x, 0.02, z0 + 0.04], [x, H, z1], 0.05, 0.07, [0, 0, 1]);
    for (let h = 0.28; h < H - 0.1; h += 0.28) { const z = z0 + 0.04 + (z1 - z0 - 0.04) * (h / H); m.box('light', -W, h - 0.018, z - 0.018, W, h + 0.018, z + 0.018); }
  },
  // A builder's scaffold: four poles, ledgers and the deck of planks at SCAFF_H, a guard rail and toe board along the back
  // (−z), a brace on one side
  scaffold(m) {
    const P = 0.46, H = SCAFF_H, top = H + 0.98;
    for (const x of [-P, P]) for (const z of [-P, P]) m.box('dark', x - 0.035, 0, z - 0.035, x + 0.035, top, z + 0.035);
    for (const z of [-P, P]) m.box('dark', -P, H - 0.12, z - 0.03, P, H - 0.05, z + 0.03);
    for (let i = 0; i < 4; i++) { const x = -P + 0.03 + i * 0.23; m.box('light', x, H - 0.05, -P - 0.02, x + 0.22, H, P + 0.02); }
    m.box('wood', -P, H + 0.9, -P - 0.06, P, H + 0.96, -P - 0.02).box('wood', -P, H + 0.45, -P - 0.06, P, H + 0.5, -P - 0.02).box('light', -P, H, -P - 0.06, P, H + 0.15, -P - 0.03);
    beam(m, 'dark', [P + 0.04, 0.1, -P], [P + 0.04, H - 0.15, P], 0.05, 0.05, [1, 0, 0]);
  },
  stairs(m) {
    const { L, W, n } = STAIR, H = UP_H, run = L / n, rise = H / n, z0 = -0.5, x = W / 2 - 0.04, I = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const h = rise * (i + 1), a = z0 + run * i;
      m.box('wood', -x, h - 0.05, a - 0.01, x, h, a + run + 0.01);   // (the tread, its nose over the riser)
      m.box('dark', -x, h - rise, a + 0.01, x, h - 0.05, a + 0.035);  // (the riser)
    }
    const side = [[0, 0], [L, 0], [L, H + 0.04], [0, rise + 0.04]];
    board(m, 'dark', side, [0, 0, 1], [0, 1, 0], [W / 2, 0, z0], I, 0.04);
    board(m, 'dark', side, [0, 0, 1], [0, 1, 0], [-W / 2 + 0.04, 0, z0], I, 0.04);
    m.box('dark', -x, 0, z0 + L - 0.04, x, H - 0.05, z0 + L);
    for (let i = 1; i < n; i += 3) { const h = rise * i, a = z0 + run * (i - 0.5); m.box('dark', x - 0.05, h, a - 0.02, x - 0.01, h + 0.9 - rise / 2, a + 0.02); }
    beam(m, 'wood', [x - 0.03, rise * 0.5 + 0.9, z0 + run * 0.5], [x - 0.03, H - rise * 0.5 + 0.9, z0 + L - run * 0.5], 0.05, 0.05, [0, 1, 0]);
  },
  banera(m) {
    const { z0, z1, x, t } = TUB;
    m.box('porcelain', -x, 0.14, z0, x, 0.3, z1);   // the bottom and, around it, the walls with their rim
    m.box('porcelain', -x, 0.3, z0, -x + t, 0.62, z1).box('porcelain', x - t, 0.3, z0, x, 0.62, z1).box('porcelain', -x, 0.3, z0, x, 0.62, z0 + t).box('porcelain', -x, 0.3, z1 - t, x, 0.62, z1);
    m.box('porcelain', -x - 0.03, 0.62, z0 - 0.03, x + 0.03, 0.66, z0 + t).box('porcelain', -x - 0.03, 0.62, z1 - t, x + 0.03, 0.66, z1 + 0.03);
    m.box('porcelain', -x - 0.03, 0.62, z0 + t, -x + t, 0.66, z1 - t).box('porcelain', x - t, 0.62, z0 + t, x + 0.03, 0.66, z1 - t);
    m.box('water', -x + t, 0.3, z0 + t, x - t, TUB.water, z1 - t);
    for (const [a, b] of [[-x + 0.06, z0 + 0.08], [x - 0.06, z0 + 0.08], [-x + 0.06, z1 - 0.08], [x - 0.06, z1 - 0.08]]) m.ball('brass', a, 0.09, b, 0.07, 0.09, 0.07);
    m.cyl('brass', 0, 0.66, z0 + 0.04, 0.025, 0.025, 0.2, 8).box('brass', -0.015, 0.84, z0 + 0.04, 0.015, 0.87, z0 + 0.18).ball('brass', -0.08, 0.72, z0 + 0.04, 0.03).ball('brass', 0.08, 0.72, z0 + 0.04, 0.03);
  },
  inodoro(m) {
    m.cyl('porcelain', 0, 0, 0.06, 0.14, 0.18, 0.3, 14).cyl('porcelain', 0, 0.28, 0.08, 0.21, 0.22, 0.12, 16).cyl('soot', 0, 0.399, 0.08, 0.15, 0.15, 0.002, 16);
    m.cyl('wood', 0, 0.4, 0.08, 0.22, 0.22, 0.03, 16).box('porcelain', -0.22, 0.3, -0.32, 0.22, 0.9, -0.12).box('porcelain', -0.24, 0.88, -0.34, 0.24, 0.94, -0.1);
    m.box('brass', 0.14, 0.78, -0.12, 0.2, 0.81, -0.08);
  },
  lavabo(m) {
    m.cyl('porcelain', 0, 0, -0.06, 0.1, 0.07, 0.72, 12).cyl('porcelain', 0, 0.7, -0.06, 0.16, 0.3, 0.16, 16).cyl('soot', 0, 0.86, -0.06, 0.24, 0.24, 0.002, 16).cyl('water', 0, 0.862, -0.06, 0.2, 0.2, 0.002, 16);
    m.cyl('brass', 0, 0.86, -0.3, 0.02, 0.02, 0.16, 8).box('brass', -0.014, 1.0, -0.3, 0.014, 1.03, -0.18);
    m.box('dark', -0.3, 1.12, -0.42, 0.3, 1.74, -0.36).box('mirror', -0.25, 1.17, -0.37, 0.25, 1.69, -0.355);
  },
  estanteria(m) {
    m.box('dark', -0.46, 0, -0.2, -0.42, 1.9, 0.15).box('dark', 0.42, 0, -0.2, 0.46, 1.9, 0.15).box('wood', -0.46, 1.86, -0.2, 0.46, 1.92, 0.17).box('wood', -0.42, 0, -0.2, 0.42, 1.86, -0.17);
    let r = 7;
    const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    for (const y of [0.06, 0.5, 0.94, 1.38]) {
      m.box('wood', -0.42, y, -0.17, 0.42, y + 0.04, 0.15);
      let u = -0.4;
      while (u < 0.36) {
        const bw = 0.04 + rnd() * 0.04, bh = 0.24 + rnd() * 0.14;
        if (rnd() < 0.14) { u += 0.08; continue; }
        m.B('books' + Math.floor(rnd() * 6)).box(u, y + 0.04, -0.15 + rnd() * 0.03, u + bw, y + 0.04 + bh, 0.1, { s: 0.5 });
        u += bw + 0.005;
      }
    }
  },
  mesa(m) {
    m.box('light', -0.5, 0.72, -0.42, 0.5, 0.8, 0.42);
    for (const [a, b] of [[-0.44, -0.36], [0.38, -0.36], [-0.44, 0.3], [0.38, 0.3]]) m.box('wood', a, 0, b, a + 0.06, 0.72, b + 0.06);
    m.box('wood', -0.42, 0.62, -0.34, 0.42, 0.7, -0.3).box('wood', -0.42, 0.62, 0.3, 0.42, 0.7, 0.34).box('sheet', -0.18, 0.8, -0.18, 0.18, 0.81, 0.18);
    m.cyl('pot', 0, 0.81, 0, 0.06, 0.05, 0.15).geo('books0', ICO, 0, 1.02, 0, [0, 0, 0], 0.06);
  },
  // Big table, of w × h tiles: top, legs at the corners (the chairs fit between them), apron, a table
  // runner along it, a vase with flowers in the middle and, at the sides, two candles
  mesa_grande(m, size = '2x1') {
    const [w, h] = size.split('x').map(Number), X = w / 2 - 0.04, Z = h / 2 - 0.04, along = w >= h;
    m.box('light', -X, 0.72, -Z, X, 0.8, Z);
    for (const [a, b] of [[-X + 0.04, -Z + 0.04], [X - 0.1, -Z + 0.04], [-X + 0.04, Z - 0.1], [X - 0.1, Z - 0.1]]) m.box('wood', a, 0, b, a + 0.06, 0.72, b + 0.06);
    m.box('wood', -X + 0.1, 0.62, -Z + 0.06, X - 0.1, 0.7, -Z + 0.1).box('wood', -X + 0.1, 0.62, Z - 0.1, X - 0.1, 0.7, Z - 0.06);
    m.box('wood', -X + 0.06, 0.62, -Z + 0.1, -X + 0.1, 0.7, Z - 0.1).box('wood', X - 0.1, 0.62, -Z + 0.1, X - 0.06, 0.7, Z - 0.1);
    if (along) m.box('sheet', -X + 0.18, 0.8, -0.17, X - 0.18, 0.806, 0.17); else m.box('sheet', -0.17, 0.8, -Z + 0.18, 0.17, 0.806, Z - 0.18);
    m.cyl('pot', 0, 0.806, 0, 0.07, 0.055, 0.17);
    for (const [x, y, z, k] of [[0, 1.02, 0, 'red'], [0.05, 0.99, 0.03, 'white'], [-0.05, 0.99, -0.02, 'quiltB'], [0.02, 1.0, -0.05, 'red']]) m.ball(k, x, y, z, 0.045);
    m.ball('leaf', 0, 0.96, 0, 0.07, 0.04, 0.07);
    const L = (along ? X : Z) - 0.42;
    if (L > 0.2) for (const s of [-1, 1]) { const [cx, cz] = along ? [s * L, 0] : [0, s * L]; m.cyl('brass', cx, 0.806, cz, 0.05, 0.035, 0.03).cyl('candle', cx, 0.836, cz, 0.022, 0.022, 0.14); }
  },
  valla(m) {   // (for its icon, its preview and lying on the ground; placed in the world it is drawn by build3d, joined to its neighbours)
    m.box('wood', -0.055, 0, -0.055, 0.055, 0.92, 0.055).box('dark', -0.07, 0.92, -0.07, 0.07, 0.96, 0.07);
    for (const y of [0.36, 0.72]) m.box('wood', -0.5, y, 0.055, 0.5, y + 0.1, 0.09).box('wood', -0.5, y, -0.09, 0.5, y + 0.1, -0.055);
  },
  puerta_valla(m) {   // (for its icon, its preview and lying on the ground; placed in the world, build3d)
    for (const x of [-0.5, 0.5]) m.box('wood', x - 0.07, 0, -0.07, x + 0.07, 1.02, 0.07).box('dark', x - 0.09, 1.02, -0.09, x + 0.09, 1.07, 0.09);
    for (const y of [0.26, 0.5, 0.74]) m.box('wood', -0.43, y, -0.035, 0.43, y + 0.09, 0.035);
    for (const x of [-0.41, 0.34]) m.box('wood', x, 0.18, -0.045, x + 0.07, 0.92, 0.045);
  },
  silla(m) {
    m.box('wood', -0.22, 0.42, -0.22, 0.22, 0.47, 0.22);
    for (const [a, b] of [[-0.21, -0.21], [0.16, -0.21], [-0.21, 0.16], [0.16, 0.16]]) m.box('dark', a, 0, b, a + 0.05, 0.42, b + 0.05);
    m.box('dark', -0.21, 0.47, -0.22, -0.16, 1.0, -0.17).box('dark', 0.16, 0.47, -0.22, 0.21, 1.0, -0.17).box('wood', -0.18, 0.62, -0.215, 0.18, 0.7, -0.175).box('wood', -0.18, 0.84, -0.215, 0.18, 0.96, -0.175);
  },
  lampara(m) {
    m.cyl('iron', 0, 0, 0, 0.15, 0.13, 0.04).cyl('iron', 0, 0.04, 0, 0.02, 0.02, 1.36, 6);
    m.cyl('shade', 0, 1.32, 0, 0.22, 0.13, 0.26, 12);
    m.light(0, 1.35, 0, { color: '#ffcf8a', intensity: 1.6, range: 5 });
  },
  maceta(m) {
    m.cyl('pot', 0, 0, 0, 0.15, 0.2, 0.34, 10).cyl('pot', 0, 0.31, 0, 0.22, 0.22, 0.06, 10).cyl('soil', 0, 0.36, 0, 0.18, 0.18, 0.01, 10);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.geo(i % 2 ? 'leaf' : 'leafD', ICO, Math.cos(a) * 0.12, 0.5 + (i % 3) * 0.12, Math.sin(a) * 0.12, [i, i * 2, 0], 0.16 + (i % 2) * 0.04); }
    m.geo('leaf', ICO, 0, 0.78, 0, [0, 0, 0], 0.17);
    for (let i = 0; i < 4; i++) { const a = i * 1.7; m.geo(['red', 'quiltB', 'white', 'books4'][i], ICO, Math.cos(a) * 0.14, 0.72 + (i % 2) * 0.1, Math.sin(a) * 0.14, [0, 0, 0], 0.05); }
  },
  // (Plan R3-5: a wolf's pelt laid flat, head to one end, legs spread and the tail out behind; a dark saddle down its back
  // and a pale belly edge)
  wolf_rug(m) {
    const fan = (mat, P, y, k = 1, dz = 0) => { const b = m.B(mat); for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], A = [a[0] * k, y, a[1] * k + dz], C = [c[0] * k, y, c[1] * k + dz], O = [0, y, dz]; if ((A[0] - O[0]) * (C[2] - O[2]) - (A[2] - O[2]) * (C[0] - O[0]) < 0) b.tri(O, A, C, [0, 1, 0], [[0.5, 0.5], [0, 0], [1, 0]]); else b.tri(O, C, A, [0, 1, 0], [[0.5, 0.5], [1, 0], [0, 0]]); } };
    const P = [[0, 0.8], [0.1, 0.66], [0.15, 0.42], [0.48, 0.47], [0.6, 0.34], [0.3, 0.22], [0.27, -0.28], [0.55, -0.4], [0.52, -0.55], [0.22, -0.5], [0.08, -0.6], [0.06, -0.98], [-0.06, -0.98], [-0.08, -0.6], [-0.22, -0.5], [-0.52, -0.55], [-0.55, -0.4], [-0.27, -0.28], [-0.3, 0.22], [-0.6, 0.34], [-0.48, 0.47], [-0.15, 0.42], [-0.1, 0.66]];
    fan('peltL', P, RUG_Y, 1.04);
    fan('pelt', P, RUG_Y + 0.004, 0.97);
    fan('peltD', [[0, 0.62], [0.09, 0.4], [0.14, 0.05], [0.1, -0.45], [0.05, -0.9], [-0.05, -0.9], [-0.1, -0.45], [-0.14, 0.05], [-0.09, 0.4]], RUG_Y + 0.008);
  },
  alfombra(m) { m.B('rug').quad([-0.9, RUG_Y, 0.6], [0.9, RUG_Y, 0.6], [0.9, RUG_Y, -0.6], [-0.9, RUG_Y, -0.6], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]); },
  cofre(m) {
    m.box('wood', -0.38, 0, -0.26, 0.38, 0.42, 0.26).box('dark', -0.4, 0.42, -0.28, 0.4, 0.58, 0.28);
    m.box('iron', -0.4, 0.05, -0.27, -0.34, 0.58, 0.27).box('iron', 0.34, 0.05, -0.27, 0.4, 0.58, 0.27).box('brass', -0.06, 0.32, 0.26, 0.06, 0.46, 0.29);
  },
  vela(m) {   // a candle in its candlestick
    m.cyl('brass', 0, 0, 0, 0.09, 0.08, 0.025, 12).cyl('brass', 0, 0.025, 0, 0.03, 0.035, 0.03, 10);
    m.geo('brass', new THREE.TorusGeometry(0.035, 0.008, 4, 10, Math.PI), 0.085, 0.05, 0, [0, 0, -Math.PI / 2]);
    m.cyl('candle', 0, 0.05, 0, 0.022, 0.022, 0.14, 10).cyl('soot', 0, 0.19, 0, 0.003, 0.003, 0.02, 4);
    m.fire(0, 0.22, 0, 0.22).light(0, 0.26, 0, { color: '#ffc070', intensity: 1.2, range: 4, flicker: true });
  },
  oil_lamp(m) {   // a clay oil lamp: a squat bowl, its spout with the wick alight, and a loop for a handle at the back
    m.cyl('pot', 0, 0, 0, 0.07, 0.09, 0.05, 12).cyl('pot', 0, 0.05, 0, 0.09, 0.06, 0.03, 12).cyl('soot', 0, 0.075, 0, 0.025, 0.025, 0.006, 8);
    m.box('pot', 0.06, 0.04, -0.022, 0.15, 0.07, 0.022).cyl('soot', 0.14, 0.07, 0, 0.006, 0.006, 0.015, 4);
    m.geo('pot', new THREE.TorusGeometry(0.03, 0.009, 4, 10, Math.PI), -0.09, 0.05, 0, [0, 0, Math.PI / 2]);
    m.fire(0.14, 0.1, 0, 0.12).light(0.14, 0.13, 0, { color: '#ffb860', intensity: 1, range: 4.5, flicker: true });
  },
  mochila(m) {   // a backpack on the floor, standing: body, flap with buckle, pocket and straps
    const bag = 'leather', dark = 'leatherD';
    m.box(bag, -0.17, 0, -0.1, 0.17, 0.42, 0.12).box(dark, -0.18, 0.3, -0.11, 0.18, 0.44, 0.135).box(dark, -0.12, 0.08, 0.12, 0.12, 0.22, 0.16);
    m.ball('brass', 0, 0.33, 0.14, 0.022, 0.022, 0.012);
    for (const x of [-0.09, 0.09]) m.box(dark, x - 0.02, 0.02, -0.13, x + 0.02, 0.42, -0.1);
  },
  // (the big one: taller and deeper, on a wooden frame, a bedroll strapped on top)
  mochila_grande(m) {
    const bag = 'leather', dark = 'leatherD';
    m.box(bag, -0.2, 0.04, -0.12, 0.2, 0.62, 0.16).box(dark, -0.21, 0.46, -0.13, 0.21, 0.64, 0.18).box(dark, -0.14, 0.12, 0.16, 0.14, 0.32, 0.21);
    m.ball('brass', 0, 0.5, 0.185, 0.024, 0.024, 0.012);
    for (const x of [-0.19, 0.19]) m.box('wood', x - 0.015, 0, -0.15, x + 0.015, 0.7, -0.12);
    m.box('wood', -0.2, 0.02, -0.15, 0.2, 0.05, -0.12);
    m.cyl('cloth', 0.23, 0.71, 0.01, 0.075, 0.075, 0.46, 10, [0, 0, Math.PI / 2]);   // (base at x 0.23, laid along -x)
    for (const x of [-0.12, 0.12]) m.box(dark, x - 0.015, 0.63, -0.07, x + 0.015, 0.8, 0.09);
  },
  // (ROADMAP F5: the leather bag, between the two: a soft sack of tanned hide with its flap laced down, no frame)
  leather_bag(m) {
    const bag = 'leather', dark = 'leatherD';
    m.box(bag, -0.18, 0, -0.11, 0.18, 0.5, 0.14).box(dark, -0.19, 0.36, -0.12, 0.19, 0.52, 0.155).box(dark, -0.13, 0.1, 0.14, 0.13, 0.26, 0.18);
    m.cyl('rope', 0, 0.4, 0.16, 0.008, 0.008, 0.08, 4);
    for (const x of [-0.1, 0.1]) m.box(dark, x - 0.02, 0.02, -0.14, x + 0.02, 0.5, -0.11);
  },
  // (a full sack of grain, flour, maize or hay lying on its side along x, tied at the neck (−x): carry-items.js; on the
  // shoulder it goes as the log does, carry3d.js HOLD.shoulder)
  sack_trigo(m) { grainSack(m); }, sack_harina(m) { grainSack(m); }, sack_maiz(m) { grainSack(m); }, sack_heno(m) { grainSack(m); },
  // (an older game's excess at your feet: a full sack, tied at the neck; carry.js dropOverflow)
  sack(m) {
    m.cyl('tarp', 0, 0, 0, 0.24, 0.27, 0.5, 12).ball('tarp', 0, 0.5, 0, 0.24, 0.1, 0.24);
    m.cyl('rope', 0, 0.58, 0, 0.06, 0.06, 0.05, 8).cyl('tarp', 0, 0.62, 0, 0.05, 0.11, 0.12, 8);
  },
  antorcha(m) {
    m.cyl('dark', 0, 0, 0, 0.04, 0.03, 1.05, 6).cyl('rope', 0, 0.92, 0, 0.055, 0.06, 0.14, 8);
    m.fire(0, 1.08, 0, 0.7).light(0, 1.25, 0, { color: '#ffa850', intensity: 3.2, range: 9, flicker: true, pool: 2.2 });
  },
  // The flowers that are picked: a posy of three (what is carried and dropped on the ground; see flowers3d.js)
  margarita(m) { flowerBunch(m, 'margarita'); },
  diente_leon(m) { flowerBunch(m, 'diente_leon'); },
  banco(m) {
    m.box('light', -0.55, 0.78, -0.32, 0.55, 0.86, 0.32);
    for (const [a, b] of [[-0.52, -0.29], [0.46, -0.29], [-0.52, 0.23], [0.46, 0.23]]) m.box('wood', a, 0, b, a + 0.06, 0.78, b + 0.06);
    m.box('wood', -0.5, 0.18, -0.28, 0.5, 0.22, 0.28).box('plank', -0.45, 0.22, -0.2, 0.4, 0.3, 0.15);
    m.box('iron', 0.38, 0.86, 0.12, 0.52, 0.98, 0.3).box('iron', 0.43, 0.98, 0.18, 0.47, 1.06, 0.24);   // bench vice
    m.box('steel', -0.4, 0.865, -0.1, -0.05, 0.875, 0.04).box('dark', -0.48, 0.86, -0.08, -0.38, 0.9, 0.02);   // sierra
    m.box('dark', 0.05, 0.86, -0.2, 0.3, 0.89, -0.17).box('iron', 0.24, 0.86, -0.24, 0.32, 0.92, -0.12);       // hammer
  },
  // The stonemason's table: two sturdy trestles with their frame, a thick slab on top and, on it, a half-
  // dressed ashlar (with the step of what is still to remove), the mallet, two chisels and the square; underneath, a
  // finished ashlar and rubble
  cantero(m) {
    for (const x of [-0.5, 0.38]) m.box('wood', x, 0, -0.3, x + 0.12, 0.62, -0.19).box('wood', x, 0, 0.19, x + 0.12, 0.62, 0.3).box('dark', x + 0.02, 0.2, -0.19, x + 0.1, 0.28, 0.19);
    m.box('wood', -0.5, 0.62, -0.32, 0.5, 0.7, 0.32);
    m.box('marbleD', -0.56, 0.7, -0.36, 0.56, 0.8, 0.36, 0.6);
    m.box('ashlar', -0.42, 0.8, -0.22, -0.06, 1.02, 0.14, 0.6).box('ashlar', -0.06, 0.8, -0.22, 0.04, 0.92, 0.14, 0.6);
    m.box('wood', 0.24, 0.8, -0.06, 0.37, 0.91, 0.08).box('dark', 0.285, 0.835, 0.08, 0.325, 0.875, 0.32);   // the mallet
    m.box('steel', 0.1, 0.8, -0.3, 0.13, 0.825, -0.08).box('steel', 0.17, 0.8, -0.31, 0.2, 0.825, -0.12);    // the chisels
    m.box('iron', 0.26, 0.8, -0.32, 0.5, 0.81, -0.29).box('iron', 0.47, 0.8, -0.29, 0.5, 0.81, -0.14);        // the square
    m.box('ashlar', -0.3, 0, -0.14, 0.06, 0.2, 0.14, 0.6);
    for (const [x, z, s] of [[0.2, 0.06, 0.07], [0.28, -0.1, 0.05], [0.12, -0.08, 0.04], [-0.08, 0.38, 0.05], [0.3, 0.4, 0.04]]) m.ball('ashlar', x, s * 0.4, z, s, s * 0.5, s * 0.8, 6);
  },
  horno(m) {
    m.box('stone', -0.48, 0, -0.42, 0.48, 0.7, 0.38, 0.6);
    m.ball('stone', 0, 0.7, -0.02, 0.48, 0.42, 0.42, 12);
    m.box('soot', -0.22, 0.14, 0.3, 0.22, 0.52, 0.39).box('stone', -0.28, 0.52, 0.3, 0.28, 0.6, 0.42, 0.6);
    m.cyl('brick', 0.12, 0.9, -0.2, 0.12, 0.1, 0.75, 8);
    m.geo('ember', ICO, 0, 0.2, 0.32, [0, 0, 0], [0.16, 0.06, 0.06]);
    m.fire(0, 0.18, 0.3, 0.55).light(0, 0.4, 0.55, { color: '#ff8a3a', intensity: 2.2, range: 6, flicker: true });
    m.smoke.push([0.12, 1.7, -0.2]);
  },
  yunque(m) {
    m.cyl('dark', 0, 0, 0, 0.3, 0.27, 0.5, 10);
    m.box('iron', -0.26, 0.5, -0.12, 0.2, 0.58, 0.12).box('iron', -0.14, 0.58, -0.08, 0.1, 0.68, 0.08).box('iron', -0.32, 0.68, -0.14, 0.26, 0.82, 0.14);
    m.geo('iron', CONE, 0.38, 0.75, 0, [0, 0, -Math.PI / 2], [0.09, 0.26, 0.09]);
    m.box('dark', 0.08, 0.82, 0.04, 0.3, 0.84, 0.08).box('iron', 0.24, 0.82, 0.0, 0.32, 0.88, 0.12);
  },
  telar(m) {
    for (const x of [-0.45, 0.39]) { m.box('wood', x, 0, -0.3, x + 0.06, 1.4, -0.24).box('wood', x, 0, 0.2, x + 0.06, 1.0, 0.26).box('wood', x, 0.9, -0.3, x + 0.06, 0.96, 0.26); }
    m.box('dark', -0.45, 1.3, -0.3, 0.45, 1.36, -0.24).box('dark', -0.45, 0.8, 0.2, 0.45, 0.86, 0.26).box('wood', -0.4, 0.42, 0.24, 0.4, 0.46, 0.4);
    for (let i = 0; i < 14; i++) { const x = -0.36 + i * 0.055; m.box(['red', 'quiltB', 'white'][i % 3], x, 0.86, -0.27 + (0.47 * 0), x + 0.012, 1.3, -0.26); }
    m.box('quilt', -0.36, 0.86, -0.28, 0.4, 1.0, -0.265).box('cloth', -0.4, 0.78, 0.18, 0.4, 0.84, 0.3);
  },
  cocina(m) {
    m.box('brick', -0.5, 0, -0.36, 0.5, 0.82, 0.34, 0.6).box('iron', -0.52, 0.82, -0.38, 0.52, 0.86, 0.36);
    m.box('soot', -0.2, 0.12, 0.28, 0.2, 0.42, 0.35).box('iron', -0.24, 0.42, 0.33, 0.24, 0.46, 0.37);
    m.cyl('iron', -0.2, 0.86, 0, 0.16, 0.18, 0.2, 12).cyl('copper', 0.22, 0.86, -0.05, 0.12, 0.1, 0.12, 10).box('dark', 0.3, 0.92, -0.05, 0.5, 0.94, -0.02);
    m.cyl('brick', 0.3, 0.86, -0.25, 0.1, 0.09, 1.0, 8);
    m.geo('ember', ICO, 0, 0.18, 0.3, [0, 0, 0], [0.13, 0.05, 0.05]);
    m.fire(0, 0.16, 0.3, 0.45).light(0, 0.4, 0.5, { color: '#ff8a3a', intensity: 1.8, range: 5, flicker: true });
    m.smoke.push([0.3, 1.9, -0.25]);
  },
  // Waterwheel: two trestles with the axle, the paddle wheel (which turns, apart: spin) and, to its right, the trough
  // that carries the water that rises up to the bank
  noria(m) {
    const H = 0.74, R = 0.95, M = modelMats();   // (the axle, a little lower than the radius: the wheel goes into the water)
    for (const x of [-0.34, 0.34]) {
      m.box('dark', x - 0.05, 0, -0.56, x + 0.05, 0.08, 0.56);                                        // the footing
      m.cyl('dark', x, 0, -0.48, 0.04, 0.04, 1.02, 6, [0.45, 0, 0]).cyl('dark', x, 0, 0.48, 0.04, 0.04, 1.02, 6, [-0.45, 0, 0]);   // the trestle
      m.box('iron', x - 0.06, H - 0.07, -0.07, x + 0.06, H + 0.07, 0.07);                             // the bearing
    }
    m.cyl('iron', -0.42, H, 0, 0.045, 0.045, 0.84, 8, [0, 0, -Math.PI / 2]);                         // the axle
    const y = H + R - 0.1;
    m.box('wood', 0.26, y, -0.13, 1.5, y + 0.04, 0.13).box('wood', 0.26, y + 0.04, -0.13, 1.5, y + 0.14, -0.1).box('wood', 0.26, y + 0.04, 0.1, 1.5, y + 0.14, 0.13);
    m.box('water', 0.26, y + 0.04, -0.1, 1.5, y + 0.09, 0.1);
    m.box('dark', 1.34, 0, -0.05, 1.44, y, 0.05);
    const wheel = new THREE.Group(), add = (geo, mt, x, yy, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mt); o.position.set(x, yy, z); o.rotation.set(rx, ry, rz); wheel.add(o); };
    add(new THREE.CylinderGeometry(0.12, 0.12, 0.46, 10), M.dark, 0, 0, 0, 0, 0, Math.PI / 2);      // the hub
    const rim = new THREE.TorusGeometry(R, 0.035, 6, 32), spoke = new THREE.BoxGeometry(0.05, R * 2, 0.05), paddle = new THREE.BoxGeometry(0.44, 0.24, 0.035);
    for (const x of [-0.18, 0.18]) {
      add(rim, M.wood, x, 0, 0, 0, Math.PI / 2, 0);
      for (let i = 0; i < 4; i++) add(spoke, M.dark, x, 0, 0, (i / 4) * Math.PI);
    }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; add(paddle, M.wood, 0, Math.cos(a) * (R - 0.08), Math.sin(a) * (R - 0.08), a); }
    wheel.position.set(0, H, 0); wheel.rotation.order = 'YXZ'; wheel.userData.spin = -0.7;
    m.extra(wheel);
    m.solids.push([-0.24, 0, -R, 0.24, H + R, R]);   // (what the wheel takes up: nothing is put on it)
  },
  // The well (n: the steps of LV_STEP, 0.25 m, it goes down to the bottom of its hole; without n, for the icon and the
  // preview, a little): a square slab that covers the hole (and, outside, its stone lining down to the bottom: it shows
  // from a hole beside it), the round rim of ashlars up to the waist with its coping, inside the lining darker and darker
  // and the still water at the bottom; two wooden posts set in the rim with the little gabled roof of shingles, the
  // windlass with the rope wound and its crank, and the bucket hanging over the opening, full of water
  pozo(m, n) { wellBody(m, wellDepth(n)); },
  // The big well (big_well): the same well over 2 × 2 tiles (see wellStretch)
  big_well(m, n) { wellStretch(m, wellDepth(n)); },
  aspersor(m) {
    m.cyl('copper', 0, 0, 0, 0.12, 0.1, 0.06, 10).cyl('copper', 0, 0.06, 0, 0.025, 0.025, 0.3, 6).box('copper', -0.16, 0.34, -0.02, 0.16, 0.38, 0.02).box('copper', -0.02, 0.34, -0.16, 0.02, 0.38, 0.16);
    for (const [x, z] of [[0.16, 0], [-0.16, 0], [0, 0.16], [0, -0.16]]) m.ball('steel', x, 0.36, z, 0.03);
  },
  // Houses with a door are drawn open or closed ('shut'). What sticks out in front (the door leaves, the
  // ramp) does not collide: one walks through there
  gallinero(m, shut) {
    const W = 1.2, D = 1, F = 0.36, H = 1.42, soft = (key, ...b) => m.B(key).box(...b, { s: 0.5 });
    for (const x of [-W, W - 0.1]) for (const z of [-D, D - 0.1]) m.box('dark', x, 0, z, x + 0.1, H, z + 0.1);   // the legs and the corners
    m.box('wood', -W + 0.03, F, -D + 0.03, W - 0.03, H, D - 0.03);
    soft('dark', -W, F - 0.05, D - 0.02, W, F + 0.04, D + 0.01); soft('dark', -W, H - 0.08, D - 0.02, W, H, D + 0.01);
    roofPrism(m, 'red', -W - 0.16, W + 0.16, -D - 0.2, D + 0.2, H, 0.72);
    soft('straw', -W + 0.1, 0, -D + 0.1, W - 0.1, 0.05, D - 0.1);   // (straw underneath)
    // The door, with its frame, and the ramp with its slats down to the ground
    soft('dark', -0.33, F, D - 0.02, 0.33, F + 0.72, D + 0.015);
    soft('soot', -0.27, F + 0.04, D, 0.27, F + 0.66, D + 0.025);
    if (shut) soft('wood', -0.26, F + 0.05, D + 0.01, 0.26, F + 0.65, D + 0.045), soft('dark', -0.26, F + 0.32, D + 0.04, 0.26, F + 0.38, D + 0.06), soft('iron', 0.14, F + 0.32, D + 0.05, 0.2, F + 0.38, D + 0.075);
    else soft('wood', 0.27, F + 0.05, D + 0.01, 0.31, F + 0.65, D + 0.52);
    for (let i = 0; i < 4; i++) soft('plank', -0.26, F - 0.08 - i * 0.09, D + i * 0.22, 0.26, F - 0.04 - i * 0.09, D + 0.24 + i * 0.22);
    // A small window on each side of the door and a nest outside
    for (const x of [-0.8, 0.8]) { soft('dark', x - 0.2, 0.82, D - 0.02, x + 0.2, 1.2, D + 0.012); soft('soot', x - 0.15, 0.87, D, x + 0.15, 1.15, D + 0.02); soft('iron', x - 0.012, 0.87, D, x + 0.012, 1.15, D + 0.03); soft('iron', x - 0.15, 1, D, x + 0.15, 1.02, D + 0.03); }
    m.box('wood', W - 0.04, 0.5, -0.5, W + 0.34, 0.92, 0.5);
    soft('straw', W + 0.02, 0.92, -0.46, W + 0.3, 0.95, 0.46);
    soft('red', W - 0.04, 0.98, -0.56, W + 0.42, 1.04, 0.56);
  },
  // (arg: 'shut', with the door closed; 'in', with no roof and low walls, to see inside when one is in it)
  establo(m, arg) {
    const shut = arg === 'shut', cut = arg === 'in', W = 2, D = 1.5, H = cut ? 0.8 : 1.95, DW = 0.85, DH = cut ? 0.8 : 1.55, soft = (key, ...b) => m.B(key).box(...b, { s: 0.5 });
    // The walls leave the door's opening: open, the straw, the pens and the hay inside show
    m.box('red', -W, 0, -D, W, H, -D + 0.1).box('red', -W, 0, -D, -W + 0.1, H, D).box('red', W - 0.1, 0, -D, W, H, D);
    m.box('red', -W, 0, D - 0.1, -DW, H, D).box('red', DW, 0, D - 0.1, W, H, D);
    if (!cut) { m.box('red', -DW, DH, D - 0.1, DW, H, D); soft('dark', -W + 0.05, H - 0.04, -D + 0.05, W - 0.05, H, D - 0.05); }   // (the lintel and the ceiling, from inside)
    soft('straw', -W + 0.1, 0, -D + 0.1, W - 0.1, 0.04, D - 0.1);
    for (const x of [-1.05, 1.05]) soft('white', x - 0.04, 0.05, -D + 0.1, x + 0.04, 0.72, -0.25);   // the pens
    soft('hay', -W + 0.14, 0.04, -D + 0.14, -1.15, 0.62, -0.5); soft('hay', 1.15, 0.04, -D + 0.14, W - 0.14, 0.42, -0.5);
    // The corners and the beams, in white
    for (const x of [-W - 0.03, W - 0.07]) for (const z of [-D - 0.03, D - 0.07]) m.box('white', x, 0, z, x + 0.1, H, z + 0.1);
    if (!cut) { soft('white', -W, H - 0.1, D, W, H, D + 0.02); soft('white', -W - 0.02, H - 0.1, -D, -W, H, D); soft('white', W, H - 0.1, -D, W + 0.02, H, D); roofPrism(m, 'dark', -W - 0.2, W + 0.2, -D - 0.25, D + 0.25, H, 1.1); }
    // The door's frame and its two leaves: together if it is closed; open to the sides if not
    soft('white', -DW - 0.08, 0, D, -DW, DH + 0.08, D + 0.03); soft('white', DW, 0, D, DW + 0.08, DH + 0.08, D + 0.03); soft('white', -DW - 0.08, DH, D, DW + 0.08, DH + 0.08, D + 0.03);
    const leaf = (x0, x1, z0, z1) => {
      soft('dark', x0, 0.02, z0, x1, DH - 0.02, z1);
      const out = [[0.02, 0.12], [DH / 2 - 0.05, DH / 2 + 0.05], [DH - 0.12, DH - 0.02]];
      for (const [y0, y1] of out) soft('white', x0 - 0.005, y0, z0 - 0.005, x1 + 0.005, y1, z1 + 0.005);
    };
    if (shut) { leaf(-DW, -0.01, D, D + 0.05); leaf(0.01, DW, D, D + 0.05); }
    else { leaf(-DW - 0.05, -DW, D, D + DW); leaf(DW, DW + 0.05, D, D + DW); }
    // The side windows and a bale of hay at the door
    if (!cut) for (const x of [-1.42, 1.42]) { soft('white', x - 0.3, 0.9, D, x + 0.3, 1.42, D + 0.015); soft('soot', x - 0.24, 0.96, D + 0.01, x + 0.24, 1.36, D + 0.02); soft('white', x - 0.02, 0.96, D + 0.01, x + 0.02, 1.36, D + 0.03); }
    soft('hay', 1.05, 0, D + 0.02, 1.75, 0.48, D + 0.5);
  },
  barra(m) {   // the tavern's bar: it joins the one beside it
    m.box('wood', -0.5, 0, -0.26, 0.5, 0.86, 0.26).box('light', -0.5, 0.86, -0.34, 0.5, 0.93, 0.34).box('dark', -0.5, 0, 0.26, 0.5, 0.1, 0.3);
    for (const x of [-0.32, 0.32]) m.box('dark', x - 0.03, 0.1, 0.26, x + 0.03, 0.86, 0.28);
    m.cyl('iron', 0.18, 0.93, 0.08, 0.055, 0.055, 0.13, 8).cyl('hay', 0.18, 1.06, 0.08, 0.05, 0.05, 0.015, 8);   // a jug
  },
  // The site pile's pallet: three bearers and seven boards across; what is on it, site3d.js (piles)
  site_pile(m) {
    for (const z of [-0.42, -0.03, 0.36]) m.box('dark', -0.48, 0, z, 0.48, 0.09, z + 0.07);
    for (let i = 0; i < 7; i++) { const x = -0.48 + i * 0.14; m.box('light', x, 0.09, -0.46, x + 0.12, 0.12, 0.46); }
  },
  barril(m) {
    // Pot-bellied, with sixteen staves seen one by one, three iron hoops and the plank lid
    m.geo('wood', barrelGeo(), 0, 0, 0);
    for (const y of [0.1, 0.42, 0.74]) { const r = 0.272 + 0.05 * Math.sin(Math.PI * (y + 0.02) / 0.84); m.cyl('iron', 0, y, 0, r, r, 0.045, 16); }
    for (let i = -2; i <= 2; i++) m.box('light', i * 0.1 - 0.048, 0.81, -0.24, i * 0.1 + 0.048, 0.83, 0.24);
    m.box('dark', -0.03, 0.2, 0.3, 0.03, 0.26, 0.38);   // the tap
  },
  taburete(m) {
    for (const [a, b] of [[-0.14, -0.14], [0.1, -0.14], [-0.14, 0.1], [0.1, 0.1]]) m.box('dark', a, 0, b, a + 0.04, 0.6, b + 0.04);
    m.box('dark', -0.14, 0.24, -0.14, 0.14, 0.27, 0.14);
    m.cyl('wood', 0, 0.6, 0, 0.2, 0.2, 0.05, 10);
  },
  // The barber's chair: an iron foot and column, a wooden seat and arms with leather, a leaning back with its headrest and a
  // footrest in front (Plan E §4.3). The seat's top, at 0.53 (rest.js BARBER)
  barber_chair(m) {
    m.cyl('iron', 0, 0, 0, 0.27, 0.25, 0.035, 14).cyl('iron', 0, 0.035, 0, 0.11, 0.06, 0.06, 10).cyl('iron', 0, 0.09, 0, 0.05, 0.05, 0.28, 8);
    m.box('dark', -0.25, 0.37, -0.25, 0.25, 0.44, 0.24);                                             // the seat's frame
    m.box('leather', -0.23, 0.44, -0.22, 0.23, 0.53, 0.23, 0.6);                                     // its cushion
    m.geo('dark', new THREE.BoxGeometry(0.46, 0.66, 0.04), 0, 0.8, -0.285, [-0.14, 0, 0]);           // the back, leaning
    for (const [y, h] of [[0.665, 0.2], [0.885, 0.2]]) m.geo('leather', new THREE.BoxGeometry(0.4, h, 0.07), 0, y, -0.222 - (y - 0.6) * 0.141, [-0.14, 0, 0]);
    m.geo('iron', new THREE.BoxGeometry(0.03, 0.22, 0.02), 0, 1.16, -0.335, [-0.14, 0, 0]).geo('leatherD', new THREE.BoxGeometry(0.2, 0.11, 0.07), 0, 1.23, -0.315, [-0.14, 0, 0]);   // the headrest
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -0.31 : 0.25;
      m.box('iron', s * 0.28 - 0.015, 0.42, 0.15, s * 0.28 + 0.015, 0.68, 0.18).box('iron', s * 0.28 - 0.015, 0.42, -0.2, s * 0.28 + 0.015, 0.68, -0.17);
      m.box('wood', x0, 0.68, -0.25, x0 + 0.06, 0.715, 0.22).box('leatherD', x0 + 0.005, 0.715, -0.12, x0 + 0.055, 0.735, 0.19);   // the arms
      m.geo('iron', new THREE.BoxGeometry(0.025, 0.025, 0.36), s * 0.15, 0.275, 0.34, [0.82, 0, 0]);   // the footrest's bars
    }
    m.box('dark', -0.2, 0.13, 0.36, 0.2, 0.155, 0.48).box('iron', -0.18, 0.155, 0.38, 0.18, 0.16, 0.395).box('iron', -0.18, 0.155, 0.43, 0.18, 0.16, 0.445);
  },
  // The tattooist's: the barber's foot and column, a longer leather seat, a lower back and one broad padded arm to lay yours on,
  // with the tray of the needles and the ink under it. The seat's top at 0.53 too
  tattoo_chair(m) {
    m.cyl('iron', 0, 0, 0, 0.27, 0.25, 0.035, 14).cyl('iron', 0, 0.035, 0, 0.1, 0.055, 0.06, 10).cyl('iron', 0, 0.09, 0, 0.045, 0.045, 0.28, 8);
    m.box('dark', -0.24, 0.37, -0.25, 0.24, 0.44, 0.28).box('leather', -0.22, 0.44, -0.22, 0.22, 0.53, 0.28, 0.6);
    m.geo('dark', new THREE.BoxGeometry(0.44, 0.56, 0.04), 0, 0.75, -0.285, [-0.2, 0, 0]).geo('leather', new THREE.BoxGeometry(0.38, 0.46, 0.07), 0, 0.77, -0.235, [-0.2, 0, 0]);
    m.box('iron', 0.28, 0.42, -0.02, 0.31, 0.7, 0.01).box('dark', 0.23, 0.7, -0.22, 0.39, 0.725, 0.34).box('leatherD', 0.24, 0.725, -0.21, 0.38, 0.765, 0.33);   // (the broad arm)
    m.box('iron', -0.295, 0.42, -0.015, -0.265, 0.68, 0.015).box('wood', -0.31, 0.68, -0.22, -0.25, 0.71, 0.2);
    m.box('iron', 0.283, 0.445, -0.015, 0.307, 0.46, 0.28).box('wood', 0.27, 0.46, -0.03, 0.42, 0.475, 0.3).cyl('soot', 0.31, 0.475, 0.12, 0.018, 0.02, 0.04, 8).cyl('soot', 0.31, 0.475, 0.18, 0.018, 0.02, 0.04, 8).box('iron', 0.35, 0.475, 0.1, 0.36, 0.483, 0.26).box('iron', 0.375, 0.475, 0.1, 0.385, 0.483, 0.26);
    for (const s of [-1, 1]) m.geo('iron', new THREE.BoxGeometry(0.025, 0.025, 0.36), s * 0.15, 0.275, 0.38, [0.82, 0, 0]);
    m.box('dark', -0.2, 0.13, 0.4, 0.2, 0.155, 0.52);
  },
  pew(m) { pew(m); },   // (chapel3d.js)
  desk(m) { desk(m); },   // (law3d.js)
  game_table(m) { gameTable(m); }, dice(m) { diceModel(m); }, tile_box(m) { tileBox(m); }, tg_cup(m) { cupModel(m); },   // (the table games: tgmodels.js)
  shop_counter(m) { shopCounter(m); },   // (a player's business: shop3d.js)
  display_shelf(m) { displayShelf(m); },
  goods_crate(m) { goodsCrate(m); },
  colmena(m) {
    for (const [x, z] of [[-0.25, -0.2], [0.21, -0.2], [-0.25, 0.16], [0.21, 0.16]]) m.box('dark', x, 0, z, x + 0.04, 0.3, z + 0.04);
    m.box('wood', -0.3, 0.3, -0.25, 0.3, 0.34, 0.25);
    for (let i = 0; i < 3; i++) m.box(i % 2 ? 'quiltB' : 'white', -0.26, 0.34 + i * 0.2, -0.22, 0.26, 0.52 + i * 0.2, 0.22);
    m.box('wood', -0.3, 0.94, -0.26, 0.3, 1.0, 0.26).box('soot', -0.08, 0.36, 0.22, 0.08, 0.39, 0.23);
    for (let i = 0; i < 5; i++) m.ball('bee', Math.sin(i * 2.1) * 0.35, 0.6 + (i % 3) * 0.15, 0.3 + Math.cos(i * 1.3) * 0.15, 0.025, 0.02, 0.03, 6);
  },
  comedero(m, level, kind) {
    m.box('wood', -0.48, 0.12, -0.25, 0.48, 0.16, 0.25).box('wood', -0.48, 0.16, -0.25, 0.48, 0.42, -0.21).box('wood', -0.48, 0.16, 0.21, 0.48, 0.42, 0.25).box('wood', -0.48, 0.16, -0.21, -0.44, 0.42, 0.21).box('wood', 0.44, 0.16, -0.21, 0.48, 0.42, 0.21);
    for (const x of [-0.42, 0.36]) m.box('dark', x, 0, -0.2, x + 0.06, 0.12, 0.2);
    troughFill(m, level, kind);   // (soil3d.js)
  },
  compost_bin(m, level) { compostBin(m, level); },
  cloche(m, size) { cloche(m, size); },
  scarecrow(m, kind, color, torn) { scarecrow(m, kind, color, torn); },
  trough(m, level) { trough(m, level); },
  hitching_post(m) { hitchingPost(m); },
  ice_box(m) { iceBox(m); },
  wash_tub(m, level) { washTub(m, level); },
  rod_rest(m) { rodRest(m); },
  manure_heap(m, size) { manureHeap(m, +size || 2); },
  // Farm, second part
  silo(m) {
    m.cyl('stone', 0, 0, 0, 0.42, 0.42, 0.25, 16).cyl('white', 0, 0.25, 0, 0.4, 0.4, 1.9, 16);
    for (const y of [0.7, 1.2, 1.7]) m.cyl('iron', 0, y, 0, 0.41, 0.41, 0.04, 16);
    m.geo('red', DOME ||= new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 2.15, 0, [0, 0, 0], [0.43, 0.32, 0.43]);
    m.box('dark', -0.12, 0.25, 0.38, 0.12, 0.75, 0.42).box('dark', 0.34, 0.25, 0.2, 0.38, 2.1, 0.24);
    for (let y = 0.4; y < 2.1; y += 0.22) m.box('dark', 0.3, y, 0.2, 0.42, y + 0.03, 0.24);
  },
  cuadra(m) {
    m.box('wood', -0.48, 0, -0.45, 0.48, 1.15, 0.45, 0.5);
    for (const x of [-0.5, 0.42]) for (const z of [-0.47, 0.39]) m.box('dark', x, 0, z, x + 0.08, 1.15, z + 0.08);
    roofPrism(m, 'dark', -0.6, 0.6, -0.55, 0.55, 1.15, 0.45);
    m.box('soot', -0.3, 0, 0.45, 0.3, 0.95, 0.46).box('light', -0.3, 0, 0.46, 0.3, 0.5, 0.5).box('dark', -0.3, 0.5, 0.46, 0.3, 0.54, 0.5);
    m.box('dark', -0.3, 0, 0.47, -0.26, 0.95, 0.5).box('dark', 0.26, 0, 0.47, 0.3, 0.95, 0.5).box('dark', -0.3, 0.92, 0.47, 0.3, 0.96, 0.5);
    m.box('hay', 0.32, 0, 0.5, 0.5, 0.22, 0.75).box('hay', 0.3, 0.22, 0.52, 0.46, 0.36, 0.72);
    m.geo('steel', new THREE.TorusGeometry(0.05, 0.012, 4, 10), 0, 0.82, 0.48);
  },
  conejera(m) {
    for (const [x, z] of [[-0.4, -0.25], [0.36, -0.25], [-0.4, 0.21], [0.36, 0.21]]) m.box('dark', x, 0, z, x + 0.04, 0.3, z + 0.04);
    m.box('light', -0.44, 0.3, -0.3, 0.44, 0.34, 0.3).box('light', -0.44, 0.34, -0.3, 0.44, 0.74, -0.26).box('light', -0.44, 0.34, -0.26, -0.4, 0.74, 0.3).box('light', 0.4, 0.34, -0.26, 0.44, 0.74, 0.3);
    m.box('light', 0.08, 0.34, 0.26, 0.44, 0.74, 0.3).box('straw', -0.4, 0.34, -0.26, 0.4, 0.38, 0.26);
    for (let x = -0.38; x < 0.08; x += 0.07) m.box('steel', x, 0.34, 0.27, x + 0.012, 0.74, 0.285);
    m.box('steel', -0.4, 0.53, 0.27, 0.08, 0.542, 0.285);
    roofPrism(m, 'red', -0.5, 0.5, -0.36, 0.36, 0.74, 0.2);
  },
  caseta(m) {
    m.box('light', -0.34, 0, -0.32, 0.34, 0.5, 0.3);
    roofPrism(m, 'red', -0.42, 0.42, -0.38, 0.36, 0.5, 0.3);
    m.box('soot', -0.14, 0, 0.3, 0.14, 0.34, 0.31).box('dark', -0.17, 0.34, 0.3, 0.17, 0.38, 0.33);
    m.cyl('steel', 0.3, 0, 0.48, 0.1, 0.09, 0.06, 12).cyl('soil', 0.3, 0.04, 0.48, 0.08, 0.08, 0.02, 10);
    m.box('white', -0.2, 0.01, 0.4, -0.02, 0.04, 0.46).ball('white', -0.22, 0.03, 0.43, 0.03).ball('white', 0, 0.03, 0.43, 0.03);   // a bone
  },
  cojin(m) {
    m.cyl('quiltK', 0, 0, 0, 0.3, 0.28, 0.1, 16).cyl('cloth', 0, 0.1, 0, 0.22, 0.2, 0.02, 14);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; m.ball('quiltB', Math.cos(a) * 0.29, 0.06, Math.sin(a) * 0.29, 0.035); }
  },
  palomar(m) {
    m.box('dark', -0.05, 0, -0.05, 0.05, 1.3, 0.05).box('dark', -0.22, 0, -0.03, 0.22, 0.04, 0.03);
    m.box('white', -0.3, 1.3, -0.24, 0.3, 1.72, 0.24).box('light', -0.34, 1.26, -0.28, 0.34, 1.3, 0.32);
    roofPrism(m, 'red', -0.38, 0.38, -0.3, 0.3, 1.72, 0.22);
    for (const x of [-0.15, 0.15]) { m.box('soot', x - 0.07, 1.42, 0.24, x + 0.07, 1.58, 0.25); m.box('light', x - 0.1, 1.38, 0.25, x + 0.1, 1.4, 0.32); }
    m.ball('white', 0.16, 1.47, 0.29, 0.05, 0.045, 0.06).ball('steel', 0.16, 1.53, 0.31, 0.03);   // a pigeon peeking out
  },
  incubadora(m) {
    m.box('copper', -0.3, 0, -0.24, 0.3, 0.42, 0.24).box('wood', -0.32, 0.42, -0.26, 0.32, 0.46, 0.26);
    m.box('glass', -0.26, 0.46, -0.2, 0.26, 0.64, 0.2).box('dark', -0.3, 0.64, -0.24, 0.3, 0.68, 0.24);
    m.box('straw', -0.24, 0.46, -0.18, 0.24, 0.5, 0.18);
    for (const [x, z] of [[-0.1, -0.05], [0.08, 0.04], [0.0, -0.08]]) m.ball('white', x, 0.55, z, 0.045, 0.06, 0.045);
    m.box('lamp', -0.04, 0.6, -0.04, 0.04, 0.64, 0.04).ball('ember', 0.2, 0.28, 0.25, 0.025);
    m.light(0, 0.7, 0, { color: '#ffc070', intensity: 0.8, range: 2.5 });
  },
  // Still: a stone base, the burner lit, the stand and three coloured flasks
  alambique(m) {
    m.cyl('stone', 0, 0, 0, 0.36, 0.34, 0.12, 12).cyl('dark', 0, 0.12, 0, 0.05, 0.05, 0.8, 8);
    m.cyl('iron', 0, 0.12, 0, 0.12, 0.1, 0.1, 10).ball('ember', 0, 0.26, 0, 0.05, 0.04, 0.05);
    m.box('dark', -0.3, 0.5, -0.02, 0.3, 0.53, 0.02).box('dark', -0.02, 0.5, -0.3, 0.02, 0.53, 0.3);
    for (const [x, z] of [[-0.24, 0], [0.24, 0], [0, 0.24]]) { m.cyl('glass', x, 0.3, z, 0.07, 0.05, 0.2, 10).cyl('wood', x, 0.5, z, 0.025, 0.025, 0.05, 6); }
    m.ball('red', -0.24, 0.36, 0, 0.055, 0.05, 0.055).ball('quiltB', 0.24, 0.36, 0, 0.055, 0.05, 0.055).ball('lamp', 0, 0.36, 0.24, 0.055, 0.05, 0.055);
    m.light(0, 0.35, 0, { color: '#ff9a4a', intensity: 0.6, range: 2 });
  },
  quesera(m) {
    for (const x of [-0.36, 0.3]) m.box('dark', x, 0, -0.2, x + 0.06, 1.05, -0.14).box('dark', x, 0, 0.14, x + 0.06, 1.05, 0.2);
    m.box('wood', -0.4, 0.3, -0.24, 0.4, 0.36, 0.24).box('wood', -0.4, 0.95, -0.2, 0.4, 1.05, 0.2);
    m.cyl('quiltB', 0, 0.36, 0, 0.2, 0.2, 0.16, 16).cyl('wood', 0, 0.52, 0, 0.22, 0.22, 0.05, 16);
    m.cyl('iron', 0, 0.57, 0, 0.03, 0.03, 0.38, 8).box('iron', -0.18, 0.86, -0.015, 0.18, 0.89, 0.015);
    m.cyl('quiltB', -0.25, 0, 0.32, 0.12, 0.12, 0.1, 14).cyl('quiltB', 0.22, 0, 0.34, 0.1, 0.1, 0.08, 14);
  },
  vitrina(m) {
    m.box('dark', -0.4, 0, -0.3, 0.4, 0.7, 0.3).box('wood', -0.42, 0.7, -0.32, 0.42, 0.74, 0.32).box('dark', -0.42, 1.36, -0.32, 0.42, 1.4, 0.32);
    for (const [x, z] of [[-0.42, -0.32], [0.38, -0.32], [-0.42, 0.28], [0.38, 0.28]]) m.box('dark', x, 0.74, z, x + 0.04, 1.36, z + 0.04);
    m.box('glass', -0.38, 0.74, -0.28, 0.38, 1.36, 0.28);
    m.geo('crystal', ICO, -0.12, 0.85, 0, [0.3, 0.2, 0], 0.08).geo('gold', ICO, 0.14, 0.82, 0.05, [0, 0, 0], 0.06).ball('white', 0.02, 0.8, -0.1, 0.06, 0.04, 0.05);
  },
  chimenea(m) {
    m.box('stone', -0.48, 0, -0.34, -0.26, 1.25, 0.26, 0.6).box('stone', 0.26, 0, -0.34, 0.48, 1.25, 0.26, 0.6).box('stone', -0.48, 0.95, -0.34, 0.48, 1.25, 0.26, 0.6);
    m.box('dark', -0.56, 1.25, -0.34, 0.56, 1.33, 0.34).box('stone', -0.26, 0, -0.34, 0.26, 0.95, -0.26, 0.6).box('soot', -0.26, 0, -0.26, 0.26, 0.95, -0.24);
    m.box('stone', -0.54, 0, 0.26, 0.54, 0.07, 0.5, 0.6).box('stone', -0.4, 1.33, -0.34, 0.4, 2.8, 0.14, 0.6);
    for (const s of [1, -1]) m.box('dark', -0.2, 0.04, -0.06 + s * 0.04, 0.2, 0.12, 0.04 + s * 0.04);
    m.fire(0, 0.12, 0, 0.75).light(0, 0.5, 0.45, { color: '#ff9a4a', intensity: 2.6, range: 7, flicker: true, always: true });
  },
};

// How far a well goes down (n: the LV_STEP steps, 0.25 m, from its rim to the bottom of its hole; without n, for the icon
// and the preview, very little)
const wellDepth = n => (n ? Math.max(1, +n * 0.25) : 0.15);
// The well itself, going down D metres (see BUILD.pozo). k: how many times wider it will be drawn (the gaps between the
// roof's boards stay as thin)
function wellBody(m, D, k = 1) {
  const R = rng2(41), TAU = Math.PI * 2, M = new THREE.Matrix4(), Qt = new THREE.Quaternion(), E = new THREE.Euler();
  const RI = 0.345, RO = 0.47, SQ = 0.52, TOP = 0.04, CAP = 0.77, H = 0.86;   // (the hole, the rim outside, half the slab, its top face, the coping and its cap)
  const WY = D > 1.2 ? Math.max(-D + 0.45, -1.1) : -D + 0.12;   // (the water: a good metre below the ground, like the water table's; in a hole just deep enough, a little above its bottom)
  // (no collision boxes: the small pieces do not count; the big ones go at the end)
  const put = (key, g, x, y, z, rot = [0, 0, 0], sc = [1, 1, 1]) => m.B(key).addGeometry(g, M.compose(new THREE.Vector3(x, y, z), Qt.setFromEuler(E.set(...rot)), new THREE.Vector3(...sc)));
  // The slab: on the sides, the stone lining down to the bottom; on top, from its square edge to the round opening
  const S = m.B('stone');
  S.box(-SQ, -D, -SQ, SQ, TOP, SQ, { s: 0.6, skip: 'py ny' });
  const NQ = 32, sq = a => { const c = Math.cos(a), sn = Math.sin(a), k = SQ / Math.max(Math.abs(c), Math.abs(sn)); return [c * k, sn * k]; };
  for (let i = 0; i < NQ; i++) {
    const a = (i / NQ) * TAU, b = ((i + 1) / NQ) * TAU, [x0, z0] = sq(a), [x1, z1] = sq(b), up = [0, 1, 0];
    quad4(S, [[Math.cos(a) * RI, TOP, Math.sin(a) * RI], [Math.cos(b) * RI, TOP, Math.sin(b) * RI], [x1, TOP, z1], [x0, TOP, z0]], [up, up, up, up], [[Math.cos(a) * RI / 0.6, Math.sin(a) * RI / 0.6], [Math.cos(b) * RI / 0.6, Math.sin(b) * RI / 0.6], [x1 / 0.6, z1 / 0.6], [x0 / 0.6, z0 / 0.6]]);
  }
  // The lining inside, from the opening to the water: darker the deeper it goes (the light that reaches it)
  const ys = [TOP, -0.25, -0.6, -1.1, -1.7, -2.5, -3.5, -5, -7, -10, -14, -20].filter(y => y > WY - 0.02).concat([WY - 0.02]);
  tube(m.B('wellShaft'), RI, ys, true, { tone: y => (y > 0 ? 0.92 : 0.16 + 0.72 * Math.exp(y / 0.55)) });
  // The water, still
  put('wellWater', CIRCLE, 0, WY, 0, [-Math.PI / 2, 0, 0], [RI + 0.01, RI + 0.01, 1]);
  // The rim: three courses of ashlars in a staggered bond (each of its own length and a little proud or sunk) over a
  // core of mortar that shows in the joints, and on top the coping of slabs that overhang a little on both sides
  const A = m.B('ashlar'), ch = 0.018;
  tube(m.B('sand'), RO - 0.012, [TOP, CAP], false, { seg: 24 });
  tube(m.B('sand'), RI + 0.015, [TOP, CAP], true, { seg: 24 });
  for (let k = 0; k < 3; k++) {
    const y0 = TOP + k * 0.245, y1 = y0 + 0.235, nS = 10, lens = Array.from({ length: nS }, () => 0.82 + R() * 0.36), sum = lens.reduce((t, v) => t + v, 0);
    let a = ((k % 2 ? 0.5 : 0) + R() * 0.2) * (TAU / nS);
    for (const l of lens) {
      const b = a + (l / sum) * TAU, out = RO + (R() - 0.5) * 0.016, inn = RI + 0.003 + R() * 0.006, gap = 0.012 / out;
      sweep(R() < 0.28 ? m.B('marbleD') : A, [[inn, y0], [out, y0], [out, y1 - ch], [out - ch, y1], [inn + ch, y1], [inn, y1 - ch]], a + gap / 2, b - gap / 2, 0.55);   // (some, from another quarry)
      a = b;
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2, b = ((i + 1) / 8) * TAU + 0.2, gap = 0.01 / 0.5, y1 = H - R() * 0.008;
    sweep(A, [[RI - 0.025, CAP], [RO + 0.04, CAP], [RO + 0.04, y1 - 0.02], [RO + 0.02, y1], [RI - 0.005, y1], [RI - 0.025, y1 - 0.02]], a + gap / 2, b - gap / 2, 0.55);
  }
  // The posts, set in the rim, the ridge beam on top and the little gabled roof of shingles (the upper ones lap
  // over the lower ones), with their rafters and the side trims
  const PX = 0.405, YR = 2.36, TH = 0.6, ZE = 0.68, L = ZE / Math.cos(TH);
  for (const sx of [-1, 1]) m.box('wood', sx * PX - 0.055, 0.5, -0.055, sx * PX + 0.055, YR - 0.1, 0.055);
  m.box('dark', -0.66, YR - 0.12, -0.05, 0.66, YR - 0.02, 0.05);
  const slope = (sz, sAt, h) => [YR - sAt * Math.sin(TH) + h * Math.cos(TH), sz * (sAt * Math.cos(TH) + h * Math.sin(TH))];
  for (const sz of [-1, 1]) {
    for (const x of [-0.62, -PX, PX, 0.62]) { const [y, z] = slope(sz, L / 2, -0.04); put('dark', BOXG, x, y, z, [sz * TH, 0, 0], [0.05, 0.06, L]); }
    for (let r = 0; r < 4; r++) {
      const s0 = 0.03 + r * 0.205, len = r === 3 ? L + 0.07 - s0 : 0.27;
      for (let i = 0; i < 8; i++) {
        const w = 1.36 / 8, x = -0.68 + (i + 0.5) * w + (R() - 0.5) * 0.01, l = len + (R() - 0.5) * 0.03, [y, z] = slope(sz, s0 + l / 2, 0.012 + (3 - r) * 0.011 + R() * 0.004);
        put(R() < 0.3 ? 'dark' : 'hull', BOXG, x, y, z, [sz * TH + (R() - 0.5) * 0.03, 0, (R() - 0.5) * 0.02], [w - 0.008 / k, 0.022, l]);
      }
    }
  }
  put('dark', BOXG, 0, YR + 0.045, 0, [0, 0, 0], [1.38, 0.05, 0.13]);   // (the ridge on top)
  m.solids.push([-0.69, YR - 0.5, -ZE - 0.05, 0.69, YR + 0.08, ZE + 0.05]);
  // The windlass: the drum with the rope wound, the pins through the posts and the crank outside, on the right
  const AY = 1.52;
  m.cyl('light', -0.35, AY, 0, 0.07, 0.07, 0.7, 12, [0, 0, -Math.PI / 2]);
  put('iron', cylGeo(0.022, 0.022, 1.02, 6), -0.51, AY, 0, [0, 0, -Math.PI / 2]);
  for (let i = 0; i < 13; i++) put('rope', cylGeo(0.084, 0.084, 0.02, 10), -0.16 + i * 0.025, AY, 0, [0, 0, -Math.PI / 2]);
  put('iron', BOXG, 0.5, AY - 0.1, 0, [0, 0, 0], [0.03, 0.24, 0.035]);
  put('dark', cylGeo(0.022, 0.022, 0.13, 8), 0.5, AY - 0.2, 0, [0, 0, -Math.PI / 2]);
  // The bucket, hung over the opening and full of water: staves, two hoops, the handle and the rope that comes down
  // from the windlass
  const BX = 0.05, BZ = 0.084, BY = 0.66, BH = 0.24;
  m.cyl('wood', BX, BY, BZ, 0.105, 0.13, BH, 14);
  for (const t of [0.04, 0.19]) put('iron', cylGeo(0.106 + t * 0.105 + 0.004, 0.106 + (t + 0.02) * 0.105 + 0.004, 0.02, 14), BX, BY + t, BZ);
  put('wellWater', CIRCLE, BX, BY + BH + 0.004, BZ, [-Math.PI / 2, 0, 0], [0.122, 0.122, 1]);
  put('iron', BAIL, BX, BY + BH, BZ);
  put('rope', cylGeo(0.011, 0.011, AY - (BY + BH + 0.128), 6), BX, BY + BH + 0.128, BZ);
  // (the slab with its lining and the rim, each a ring of four boxes around the opening, which stays hollow: an
  // arrow that goes in through it falls into the water, and one that hits the stone sticks in the stone, not in the air
  // above; and the posts. Walking, it collides with the box that wraps the low part: see world/scenes.js, freeObject)
  const ring = (y0, y1, o) => { const i = RI - 0.005; m.solids.push([-o, y0, -o, o, y1, -i], [-o, y0, i, o, y1, o], [-o, y0, -i, -i, y1, i], [i, y0, -i, o, y1, i]); };
  ring(-D, TOP + 0.002, SQ); ring(TOP, H, RO + 0.04);   // (the slab, a hair higher: what does not rise above 0.04 does not count, see SOLIDS.of)
  for (const sx of [-1, 1]) m.solids.push([sx * PX - 0.055, H, -0.055, sx * PX + 0.055, YR - 0.1, 0.055]);
}
// The big well: the small one twice as wide (x and z), and taller by less, so its rim stays at the waist (KNEE, the top of
// the rim, goes up LOW times) and, above it, the posts and the roof go up HIGH times: the roof keeps most of its slope and
// does not look squashed. Its lining goes down to the bottom of the hole all the same (the body is built for D / LOW).
// Keep LOW in step with WELLS.big_well in world/scenes.js (its water and what you bump into)
const BIG_WELL = { XZ: 2, LOW: 1.2, HIGH: 1.6, KNEE: 0.86 };
function wellStretch(m, D) {
  const { XZ, LOW, HIGH, KNEE } = BIG_WELL, src = new Model(), fy = y => (y <= KNEE ? y * LOW : KNEE * LOW + (y - KNEE) * HIGH);
  wellBody(src, D / LOW, XZ);
  for (const [key, B] of src.parts) {
    const b = new Builder();
    b.uv = B.uv.slice(); b.idx = B.idx.slice(); b.col = B.col && B.col.slice();
    for (let i = 0; i < B.pos.length; i += 3) {
      const y = B.pos[i + 1], sy = y <= KNEE ? LOW : HIGH, nx = B.nor[i] / XZ, ny = B.nor[i + 1] / sy, nz = B.nor[i + 2] / XZ, l = Math.hypot(nx, ny, nz) || 1;
      b.pos.push(B.pos[i] * XZ, fy(y), B.pos[i + 2] * XZ); b.nor.push(nx / l, ny / l, nz / l);
    }
    m.B(key).add(b);
  }
  for (const s of src.solids) m.solids.push([s[0] * XZ, fy(s[1]), s[2] * XZ, s[3] * XZ, fy(s[4]), s[5] * XZ]);
}
function roofPrism(m, key, x0, x1, z0, z1, y0, h) {
  const B = m.B(key), A = [x0, y0, z0], Bp = [x1, y0, z0], C = [x1, y0, z1], D = [x0, y0, z1], E = [x0, y0 + h, (z0 + z1) / 2], F = [x1, y0 + h, (z0 + z1) / 2];
  B.quadN(D, C, F, E, [0, 0.6, 0.8], [[x0, 0], [x1, 0], [x1, 1], [x0, 1]]);
  B.quadN(Bp, A, E, F, [0, 0.6, -0.8], [[x1, 0], [x0, 0], [x0, 1], [x1, 1]]);
  B.tri(A, D, E, [-1, 0, 0], [[z0, 0], [z1, 0], [(z0 + z1) / 2, h]]);
  B.tri(C, Bp, F, [1, 0, 0], [[z1, 0], [z0, 0], [(z0 + z1) / 2, h]]);
}

// ---------- cultivos ----------
// st: how it is besides its age (farm.js look): '' well, w wilted, f frost-bitten, o past its best, b gone to seed; dead: k of
// frost, d of drought, r rotten, e eaten; bitten by the pests: p, n, s (CROP_LOOK)
const BED = 0.06;   // (they stand on the bed, not on the ground under it)
function crop(M, id, stage, st = '') {
  const m = { geo: (k, g, x, y, ...r) => M.geo(k, g, x, y + BED, ...r), cyl: (k, x, y, ...r) => M.cyl(k, x, y + BED, ...r), ball: (k, x, y, ...r) => M.ball(k, x, y + BED, ...r) };
  if (st === 'e') return eaten(M, CROPS[id].leaf);   // (pests3d.js)
  if (st === 's') slugs(M, id, stage);
  if (stage > 0) return crop2(m, id, stage, st);   // (with real leaves: see crop2)
  m.geo('crumb', ICO1, 0, 0.005, 0, [0, 0, 0], [0.13, 0.045, 0.13]);
  if (stage < 0) { for (let i = 0; i < 4; i++) m.cyl('dry', Math.cos(i * 1.6) * 0.06, 0.02, Math.sin(i * 1.6) * 0.06, 0.01, 0.006, 0.18, 4, [Math.sin(i) * 0.6, 0, Math.cos(i) * 0.6]); return; }
  if (stage === 0) { for (let i = 0; i < 3; i++) m.ball('crumb', Math.cos(i * 2.1) * 0.08, 0.06, Math.sin(i * 2.1) * 0.08, 0.03, 0.02, 0.03, 6); }
}
// Crops with real leaves: elongated, with their vein, curved downward and with some randomness in each
// plant (fixed per species and stage); wheat with many stalks and an ear, maize with long leaves and cobs, a tomato plant with
// a stake and trusses, a ribbed pumpkin and roots that peek out. No cap on pieces: they go to the same material per colour
// Its states (CROP_LOOK): the colour the leaves and the fruit tend to and how much, how far the leaves hang (rad) and how tall
// it stands. The same shapes and the same shared materials (the colour goes per vertex)
const CROP_LOOK = {
  '': {},
  w: { leaf: ['#8a8a52', 0.55], hang: 0.75, tall: 0.82 },
  f: { leaf: ['#1f2a22', 0.72], tips: '#5a4a30', hang: 0.3, tall: 0.95 },
  o: { leaf: ['#a89a4a', 0.5], fruit: ['#5e3a22', 0.38], hang: 0.3, tall: 0.95 },
  b: { leaf: ['#9a9a4a', 0.4], hang: 0.35, tall: 0.9 },
  k: { leaf: ['#1c1a16', 0.92], fruit: ['#241a14', 0.7], hang: 1.1, tall: 0.55 },
  d: { leaf: ['#9a7a48', 0.95], fruit: ['#6a4c2c', 0.7], hang: 0.95, tall: 0.75 },
  // (p pecked by birds, n nibbled by a rabbit: its leaves bitten off, s eaten by slugs: holes)
  p: { pecked: true }, n: { bite: 0.5, tall: 0.8 }, s: { holes: true },
  r: { leaf: ['#6a5834', 0.85], fruit: ['#3a2a1c', 0.82], hang: 0.8, tall: 0.75, fallen: true },
};
const mixHex = (a, [b, k]) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
const WINTER = new Set(['potato', 'broad_bean', 'cabbage', 'garlic']);   // (wintercrops.js)
function crop2(m, id, stage, st) {
  const c = CROPS[id], L = CROP_LOOK[st] || CROP_LOOK[''], hang = L.hang || 0, TALL = L.tall || 1, ink = L.leaf ? mixHex(c.leaf, L.leaf) : c.leaf;
  const fruitKey = 'fruit:' + (L.fruit ? mixHex(c.color, L.fruit) : c.color), leafKey = 'leafc:' + ink, tipKey = L.tips ? 'leafc:' + L.tips : leafKey, R = rng2(id.length * 31 + stage * 7);
  // (a leaf: it comes out at its angle over the ground, rot[0], to its side, rot[1], and hangs if the plant is ill; low: how far
  // it can hang, so the ones by the soil lie on it. The order is YXZ: with XYZ the whole rosette tipped, half under the soil)
  const cut = L.holes ? holed : null, LF = cut ? cut(LEAF2) : LEAF2;
  if (L.bite) { const geo = m.geo; let i = 0; m = { ...m, geo: (key, g, x, y, z, rot, s, ...r) => { if (!key.startsWith('leafc:') || g === SPIKE) return geo(key, g, x, y, z, rot, s, ...r); if (++i % 5 === 0) return; const k = L.bite + ((i * 37) % 11) / 11 * 0.5, q = typeof s === 'number' ? [s, s, s] : s; geo(key, g, x, y, z, rot, q && [q[0], q[1] * k, q[2] * k], ...r); } }; }
  const leaf = (key, x, y, z, rot, scale, low = 1.3) => m.geo(key, LF, x, y, z, [Math.min(Math.max(low, rot[0]), rot[0] + hang), rot[1], rot[2], 'YXZ'], scale);
  if (WINTER.has(id)) return winterCrop(m, id, stage, st, L, c, mixHex, R, cut);
  m.geo('crumb', ICO1, 0, 0, 0, [0, 0, 0], [0.13, 0.04, 0.13]);
  const big = stage === 3 ? 1 : stage === 2 ? 0.75 : 0.45;
  // A tuft of leaves in a rosette: n leaves of length len, coming out with the tilt rise (the more negative, the flatter
  // they lie)
  const rosette = (n, len, rise, y = 0.03, wide = 0.28, key = leafKey, from = 0.015) => {   // (from: how far from the middle they come out)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + R() * 0.6, l = len * (0.75 + R() * 0.45);
      leaf(i % 3 === 1 ? (key === leafKey ? tipKey : key) : key, Math.sin(a) * from, y, Math.cos(a) * from, [rise + (R() - 0.5) * 0.35, a, (R() - 0.5) * 0.3], [l * wide, l, l], -0.36 + R() * 0.14);
    }
  };
  if (id === 'trigo' || id === 'maiz') {
    const tall = (id === 'maiz' ? 1.75 : 0.85) * big * TALL, n = id === 'maiz' ? 3 : 26;
    for (let i = 0; i < n; i++) {
      const a = R() * Math.PI * 2, r = id === 'maiz' ? 0.09 * Math.sqrt(R()) : 0.17 * Math.sqrt(R()), x = Math.cos(a) * r, z = Math.sin(a) * r, h = tall * (0.85 + R() * 0.25);
      const sway = hang ? 0.15 + hang * 0.45 : L.pecked && id === 'trigo' && i % 6 === 2 ? 0.8 : 0.15, lean = [(R() - 0.5) * sway, 0, (R() - 0.5) * sway], ripe = stage === 3 && id === 'trigo';
      m.cyl(ripe ? fruitKey : leafKey, x, 0.02, z, id === 'maiz' ? 0.022 : 0.006, id === 'maiz' ? 0.014 : 0.004, h, 5, lean);
      if (id === 'trigo') { if (stage >= 2 && !(L.pecked && i % 5 < 3)) m.geo(L.pecked && i % 5 === 3 ? 'straw' : ripe ? fruitKey : leafKey, SPIKE, x + lean[2] * h, h, z - lean[0] * h, lean, [0.016, 0.075, 0.016]); }
      else {
        for (let k = 0; k < 6; k++) leaf(k % 3 === 1 ? tipKey : leafKey, x, 0.25 + k * h * 0.13, z, [-0.35 - R() * 0.4, a + k * 2.4, 0], [0.09, 0.55 * big, 0.55 * big]);
        if (stage === 3 && L.pecked) for (const s of [0.45, 0.6]) {   // (the husk torn open, the cob bare with a few grains left)
          m.geo('fruit:#cfc3a0', SPIKE, x + 0.05, h * s, z, [0.35, a, 0], [0.028, 0.19, 0.028]);
          for (let k = 0; k < 5; k++) { const q = R() * 6.3, up = (R() - 0.75) * 0.2; m.ball(fruitKey, x + 0.05 + Math.cos(q) * 0.026, h * s + up, z + up * 0.35 + Math.sin(q) * 0.026, 0.012, 0.012, 0.012, 5); }
          for (let k = 0; k < 3; k++) leaf('leafc:#b8aa70', x + 0.05, h * s - 0.12, z, [0.5, a + k * 2.1, 0], [0.06, 0.2, 0.2]);
        } else if (stage === 3) for (const s of [0.45, 0.6]) m.geo(fruitKey, SPIKE, x + 0.05, h * s, z, [0.35, a, 0], [0.04, 0.2, 0.04]);
        m.geo(L.fruit ? fruitKey : 'fruit:#c9a36a', SPIKE, x, h, z, [0, 0, 0], [0.02, 0.14, 0.02]);   // (the tassel)
      }
    }
    return;
  }
  if (id === 'tomate') {
    const h = 1.1 * big * TALL;
    m.cyl('wood', 0.1, 0, 0, 0.012, 0.012, h + 0.15, 5);   // (the stake)
    m.cyl(leafKey, 0.02, 0.02, 0, 0.012, 0.008, h, 5, [0, 0, -0.05]);
    for (let k = 0; k < Math.round(9 * big); k++) {
      const y = 0.15 + (k / 9) * h, a = k * 2.4 + R();
      for (let j = 0; j < 3; j++) leaf(j === 1 ? tipKey : leafKey, 0.02, y, 0, [-0.5 - R() * 0.5, a + (j - 1) * 0.5, 0], [0.11, 0.24, 0.24]);
    }
    if (stage === 3) for (let k = 0; k < 9; k++) { const a = k * 2.1, y = L.fallen ? 0.03 : (0.25 + (k % 4) * 0.2) * TALL, q = L.fallen ? 0.1 + (k % 3) * 0.06 : 0.12; m.ball(fruitKey, Math.cos(a) * q, y, Math.sin(a) * q, 0.045, L.fallen ? 0.025 : 0.04, 0.045, 10); }
    return;
  }
  if (id === 'calabaza') {
    if (stage === 3) rosette(8, 0.3, -0.5, 0.02, 0.9, leafKey, 0.2); else rosette(9, 0.36 * big, -0.7, 0.03, 0.85);
    if (stage === 3) { m.geo(fruitKey, PUMPKIN, 0.06, L.fallen ? 0.12 : 0.19, 0.06, [L.fallen ? 0.25 : 0, 0.4, 0], [0.26, L.fallen ? 0.12 : 0.19, 0.26]); m.cyl(leafKey, 0.06, L.fallen ? 0.13 : 0.21, 0.06, 0.018, 0.012, 0.07, 5); }
    return;
  }
  if (id === 'fresa') {
    rosette(13, 0.22 * big, -0.6, 0.02, 0.9);
    if (stage === 3 && L.pecked) for (let k = 0; k < 5; k++) { const x = Math.cos(k * 1.26) * 0.19, z = Math.sin(k * 1.26) * 0.19; m.geo(fruitKey, CONE, x, 0.04, z, [Math.PI, 0, 0], k % 2 ? [0.018, 0.028, 0.02] : [0.028, 0.05, 0.028]); m.ball('fruit:#e8b0a0', x + 0.012, 0.055, z + 0.014, k % 2 ? 0.014 : 0.011, 0.012, 0.011, 5); if (k < 3) m.ball('fruit:#a83a34', x * 1.25 + 0.03, 0.006, z * 1.2, 0.008, 0.005, 0.008, 5); }
    else if (stage === 3) for (let k = 0; k < 7; k++) m.geo(fruitKey, CONE, Math.cos(k * 0.9) * 0.19, 0.04, Math.sin(k * 0.9) * 0.19, [Math.PI, 0, 0], [0.028, 0.05, 0.028]);
    return;
  }
  // Roots: the carrot with fine tall leaves; the turnip, wider. Ripe, the root peeks out
  rosette(id === 'zanahoria' ? 18 : 10, (id === 'zanahoria' ? 0.44 : 0.36) * big, id === 'zanahoria' ? -1.05 : -0.85, 0.02, id === 'zanahoria' ? 0.2 : 0.42);
  if (st === 'b') {   // (gone to seed: a tall stalk with its branches and their heads, yellow of the turnip, white umbels of the carrot)
    const H = id === 'zanahoria' ? 0.95 : 0.85, head = id === 'zanahoria' ? 'fruit:#e4e0d0' : 'fruit:#d8c23c';
    m.cyl(leafKey, 0, 0.03, 0, 0.016, 0.009, H, 6);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + R() * 0.5, y = H * (0.4 + i * 0.08), l = 0.22 - i * 0.012, x = Math.cos(a), z = Math.sin(a);
      m.cyl(leafKey, 0, y, 0, 0.006, 0.004, l * 1.25, 4, [z * 0.75, 0, -x * 0.75]);
      const tx = x * l * 0.85, tz = z * l * 0.85, ty = y + l * 0.92;
      if (id === 'zanahoria') for (let k = 0; k < 6; k++) m.ball(head, tx + Math.cos(k * 1.05) * 0.035, ty, tz + Math.sin(k * 1.05) * 0.035, 0.016, 0.008, 0.016, 5);
      else for (let k = 0; k < 5; k++) m.ball(head, tx + Math.cos(k * 2.4) * 0.02, ty - 0.035 + k * 0.018, tz + Math.sin(k * 2.4) * 0.02, 0.013, 0.013, 0.013, 5);
    }
    for (let k = 0; k < 8; k++) m.ball(head, Math.cos(k * 0.8) * 0.04, H + 0.03 + (k % 3) * 0.015, Math.sin(k * 0.8) * 0.04, 0.016, 0.01, 0.016, 5);
    return;
  }
  if (stage === 3) m.ball(fruitKey, 0, 0.04, 0, 0.07, id === 'nabo' ? 0.06 : 0.04, 0.07, 10);
}
const rng2 = s => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
// Leaf: lanceolate (wide in the first third, pointed), with the vein marked and curved downward; it comes out toward +z
const LEAF2 = (() => {
  const pos = [], N = 7;
  for (let i = 0; i <= N; i++) {
    const t = i / N, w = 0.5 * Math.sin(Math.PI * Math.pow(t, 0.7)) * (1 - t * 0.2), y = 0.12 * t - 0.3 * t * t, z = t;
    pos.push([-w, y - 0.02 * w, z], [0, y + 0.015, z], [w, y - 0.02 * w, z]);
  }
  const p = [];
  for (let i = 0; i < N; i++) for (const [a, b, c] of [[0, 1, 4], [0, 4, 3], [1, 2, 5], [1, 5, 4]]) { const q = k => pos[i * 3 + (k % 3) + (k >= 3 ? 3 : 0)]; p.push(...q(a), ...q(b), ...q(c)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2));
  return g;
})();
// Ear or cob: an elongated spindle
const SPIKE = (() => { const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector2(Math.sin(Math.PI * t) * (0.8 + 0.2 * t), t * 2 - 1)); } return new THREE.LatheGeometry(pts, 8); })();
// Pumpkin: squashed, with eight ribs and the hollow of the stalk
const PUMPKIN = (() => {
  const g = new THREE.SphereGeometry(1, 32, 16), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = 1 + 0.07 * Math.cos(a * 8), dip = 1 - 0.25 * Math.max(0, y) ** 6; p.setXYZ(i, x * r, y * dip, z * r); }
  g.computeVertexNormals(); return g;
})();


// A cloth awning that sags between the posts and has a wavy valance at the front edge
let AWNING;
function awningGeo() {
  if (AWNING) return AWNING;
  const g = new THREE.PlaneGeometry(2.3, 1.3, 16, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), u = x / 1.15, v = (y + 0.65) / 1.3;   // (v = 0: the front edge, the one that hangs)
    let z = -0.07 * (1 - u * u) * Math.sin(Math.PI * v) - 0.025 * (1 - u * u);
    if (v < 0.12) z -= (0.12 - v) * 1.4 * (0.8 + 0.2 * Math.cos(u * Math.PI * 4));   // the valance, with its waves
    p.setZ(i, z);
  }
  g.computeVertexNormals();
  return (AWNING = g);
}

// ---------- village things ----------
const VILLAGE = {
  // A 2×1-tile stall (the origin at its centre): counter, posts, awning and fruit crates
  stall(m, colors = ['#d8352a', '#f0a020', '#7ac040'], awn = 'awning') {
    m.box('wood', -0.9, 0, -0.1, 0.9, 0.9, 0.4).box('dark', -0.95, 0.9, -0.15, 0.95, 0.98, 0.45);
    for (const x of [-0.88, 0.88]) for (const z of [-0.42, 0.42]) m.box('dark', x - 0.05, 0, z - 0.05, x + 0.05, 2.2, z + 0.05);
    const aw = new THREE.Mesh(awningGeo(), modelMats()[awn]); aw.position.set(0, 2.15, 0.05); aw.rotation.x = -Math.PI / 2 + 0.38; aw.castShadow = aw.receiveShadow = true; m.extra(aw);
    colors.forEach((col, i) => {
      const x = -0.6 + i * 0.6; m.box('dark', x - 0.24, 0.98, -0.05, x + 0.24, 1.12, 0.32);
      for (let k = 0; k < 8; k++) m.ball('fruit:' + col, x - 0.15 + (k % 4) * 0.1, 1.15 + (k > 3 ? 0.03 : 0), 0.05 + (k > 3 ? 0.15 : 0), 0.06, 0.06, 0.06, 8);
    });
  },
  board(m) {
    for (const dx of [-0.55, 0.5]) m.box('dark', dx, 0, -0.04, dx + 0.08, 1.9, 0.04);
    m.box('dark', -0.62, 1.86, -0.2, 0.65, 1.92, 0.2).box('wood', -0.5, 0.93, -0.03, 0.52, 1.68, 0.02);
    m.B('notes').quad([-0.48, 0.95, 0.025], [0.5, 0.95, 0.025], [0.5, 1.66, 0.025], [-0.48, 1.66, 0.025], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  },
  // The rural mailbox by the plaza: painted sheet metal on a wooden post, door in front, flag raised (mailbox3d.js)
  mailbox(m) { mailbox(m); },
  lamp(m) {
    m.cyl('stone', 0, 0, 0, 0.2, 0.16, 0.3, 10).cyl('iron', 0, 0.3, 0, 0.06, 0.045, 2.6, 8);
    m.cyl('lamp', 0, 2.84, 0, 0.1, 0.13, 0.32, 6).geo('iron', CONE, 0, 3.25, 0, [0, 0, 0], [0.2, 0.18, 0.2]);
    m.light(0, 2.9, 0, { color: '#ffc070', intensity: 6, range: 12, pool: 3.5 });   // (pool: its pool of light on the ground, see glow.js)
  },
  sign(m) {
    m.box('dark', -0.05, 0, -0.05, 0.05, 1.5, 0.05);
    const s = new THREE.Shape([[-0.42, -0.14], [0.3, -0.14], [0.44, 0], [0.3, 0.14], [-0.42, 0.14]].map(([a, c]) => new THREE.Vector2(a, c)));
    m.geo('wood', new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), 0.05, 1.25, -0.025);
  },
  // The 3×3 plaza fountain: stone basin, baluster and bowl, real water, the jet, the falling sheet and the spray (fountain3d.js)
  fountain(m) { fountain(m, modelMats().water); },
  // A 4×1-tile pier over the water
  dock(m) {
    for (let i = 0; i < 9; i++) m.box('plank', -2 + i * 0.44, 0.0, -0.5, -2 + i * 0.44 + 0.4, 0.08, 0.5);
    for (const x of [-1.9, 0, 1.9]) for (const z of [-0.45, 0.45]) m.cyl('dark', x, -1, z, 0.07, 0.07, 1.25, 8);
  },
};

// ---------- places ----------
// At the scale of people (doors of 2 m and a bit), with every ashlar and every rock for real
const ROCKG = [];
const rockG = i => (ROCKG[i] ||= rockGeo(i + 1));
// A gabled roof with the ridge along z (the gables, in front and behind)
function roofPrismZ(m, key, x0, x1, z0, z1, y0, h) {
  const B = m.B(key), xm = (x0 + x1) / 2, A = [x0, y0, z1], Bp = [x1, y0, z1], C = [x1, y0, z0], D = [x0, y0, z0], E = [xm, y0 + h, z1], F = [xm, y0 + h, z0];
  B.quadN(D, A, E, F, [-0.6, 0.8, 0], [[z0, 0], [z1, 0], [z1, 1], [z0, 1]]);
  B.quadN(Bp, C, F, E, [0.6, 0.8, 0], [[z1, 0], [z0, 0], [z0, 1], [z1, 1]]);
  B.tri(A, Bp, E, [0, 0, 1], [[x0, 0], [x1, 0], [xm, h]]);
  B.tri(C, D, F, [0, 0, -1], [[x1, 0], [x0, 0], [xm, h]]);
}
// A column of drums (with its base and, if it is whole, its capital), h metres tall; if not, broken at that height
function column(m, key, x, z, h, whole, R, r = 0.24) {
  m.box(key, x - r * 1.25, 0, z - r * 1.25, x + r * 1.25, 0.18, z + r * 1.25, 0.6);
  for (let y = 0.18; y < h - 0.05; y += 0.55) { const top = Math.min(h, y + 0.55); m.cyl(key, x, y, z, r, r * 0.97, top - y - 0.012, 16, [0, R() * 6, 0]); }
  if (whole) m.box(key, x - r * 1.35, h, z - r * 1.35, x + r * 1.35, h + 0.2, z + r * 1.35, 0.6);
}
// The old tower, inside and out (the measurements, from world/tower.js): the round wall with the door, the arrow slits, the
// pillar, the spiral staircase, the terrace with its opening and the battlements
// (h: how tall; rock: of what stone: biomes.js, stoneOf. foot: how far down the base goes of one that is built, on ground that is
// not level)
function bigTower(m, h = TOWER.H, rock = 'limestone', foot = 0) {
  const tone = rock === 'granite' || rock === 'slate' ? '_' + rock : '', WALL = 'towerWall' + tone, STONE = 'towerStone' + tone;
  const T = TOWER, B = m.B(WALL), S = m.B(STONE), N = 56, TAU = Math.PI * 2, R = T.R, Ri = T.inner, H = h, DOOR = 2.2, TOPW = H + 0.5;
  const P = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
  // The wall: outside and inside (by the door, from its top), and its crown with the battlements
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU, am = (a0 + a1) / 2, door = am > T.door[0] && am < T.door[1], u0 = a0 * R, u1 = a1 * R, y0 = door ? DOOR : 0;
    B.quadN(P(a0, R, y0), P(a1, R, y0), P(a1, R, TOPW), P(a0, R, TOPW), [Math.sin(am), 0, Math.cos(am)], [[u0 / 2, y0 / 2], [u1 / 2, y0 / 2], [u1 / 2, TOPW / 2], [u0 / 2, TOPW / 2]]);
    B.quadN(P(a1, Ri, y0), P(a0, Ri, y0), P(a0, Ri, TOPW), P(a1, Ri, TOPW), [-Math.sin(am), 0, -Math.cos(am)], [[u1 / 2, y0 / 2], [u0 / 2, y0 / 2], [u0 / 2, TOPW / 2], [u1 / 2, TOPW / 2]]);
    if (door) B.quadN(P(a0, Ri, DOOR), P(a1, Ri, DOOR), P(a1, R, DOOR), P(a0, R, DOOR), [0, -1, 0], [[0, 0], [1, 0], [1, 0.25], [0, 0.25]]);   // (the lintel from below)
    B.quadN(P(a0, Ri, TOPW), P(a1, Ri, TOPW), P(a1, R, TOPW), P(a0, R, TOPW), [0, 1, 0], [[0, 0], [1, 0], [1, 0.25], [0, 0.25]]);
    if (i % 2 === 0) {   // (a merlon every two sections)
      const b0 = a0 + 0.015, b1 = a1 - 0.015, z1 = H + T.parapet;
      B.quadN(P(b0, R, TOPW), P(b1, R, TOPW), P(b1, R, z1), P(b0, R, z1), [Math.sin(am), 0, Math.cos(am)], [[0, 0], [0.4, 0], [0.4, 0.3], [0, 0.3]]);
      B.quadN(P(b1, Ri, TOPW), P(b0, Ri, TOPW), P(b0, Ri, z1), P(b1, Ri, z1), [-Math.sin(am), 0, -Math.cos(am)], [[0, 0], [0.4, 0], [0.4, 0.3], [0, 0.3]]);
      for (const [b, sg] of [[b0, -1], [b1, 1]]) B.quadN(P(b, Ri, TOPW), P(b, R, TOPW), P(b, R, z1), P(b, Ri, z1), [sg * Math.cos(b), 0, -sg * Math.sin(b)], [[0, 0], [0.25, 0], [0.25, 0.3], [0, 0.3]]);
      B.quadN(P(b0, Ri, z1), P(b1, Ri, z1), P(b1, R, z1), P(b0, R, z1), [0, 1, 0], [[0, 0], [0.4, 0], [0.4, 0.25], [0, 0.25]]);
    }
  }
  // The door's jambs (the wall's thickness, at the sides)
  for (const [a, sg] of [[T.door[0], 1], [T.door[1], -1]]) B.quadN(P(a, Ri, 0), P(a, R, 0), P(a, R, DOOR), P(a, Ri, DOOR), [sg * Math.cos(a), 0, -sg * Math.sin(a)], [[0, 0], [0.25, 0], [0.25, 1.1], [0, 1.1]]);
  // Arrow slits: some dark slits outside, at different heights
  for (let k = 0, y; (y = 3 + k * 1.3) < H - 1; k++) { const a = 1.2 + k * 0.85; m.geo('towerDark', BOXG, Math.sin(a) * (R + 0.01), y, Math.cos(a) * (R + 0.01), [0, a, 0], [0.16, 0.9, 0.04]); }
  // The pillar and the floor inside
  m.cyl(STONE, 0, 0, 0, T.r0, T.r0, H, 14);
  m.geo(STONE, CIRCLE, 0, foot ? 0.045 : 0.02, 0, [-Math.PI / 2, 0, 0], [Ri, Ri, 1]);
  // The staircase: steps from the pillar to the wall, each at the height of the ramp that is walked
  const n = Math.round(H / T.pitch * T.stepsPerTurn), da = TAU / T.stepsPerTurn, rm = (T.r0 + Ri) / 2, len = Ri - T.r0 + 0.06;
  for (let k = 0; k < n; k++) {
    const a = (k + 0.5) * da, top = ((k + 0.75) / T.stepsPerTurn) * T.pitch;
    m.geo(STONE, BOXG, Math.sin(a) * rm, top - 0.14, Math.cos(a) * rm, [0, a, 0], [rm * da * 1.15, 0.28, len]);
  }
  // The terrace: the top floor (and its underside), except the opening where the staircase arrives
  const W = 40;
  for (let i = 0; i < W; i++) {
    const a0 = (i / W) * TAU, a1 = ((i + 1) / W) * TAU;
    if (inHole((a0 + a1) / 2, H)) continue;
    S.quadN(P(a0, T.r0 - 0.1, H), P(a1, T.r0 - 0.1, H), P(a1, Ri + 0.02, H), P(a0, Ri + 0.02, H), [0, 1, 0], [[0, 0], [0.5, 0], [0.5, 1.4], [0, 1.4]]);
    S.quadN(P(a1, T.r0 - 0.1, H - 0.3), P(a0, T.r0 - 0.1, H - 0.3), P(a0, Ri + 0.02, H - 0.3), P(a1, Ri + 0.02, H - 0.3), [0, -1, 0], [[0, 0], [0.5, 0], [0.5, 1.4], [0, 1.4]]);
  }
  m.solids.push([-R, 0, -R, R, H + T.parapet, R]);
  if (!foot) return;
  // The base of one that is built: its square of masonry down into the ground, with a course of slabs round the edge
  const E = SIDE / 2, C = 0.5;
  m.box(WALL, -E, -foot, -E, E, 0.03, E, 0.5);
  for (const s of [-1, 1]) {
    m.box(STONE, -E - 0.05, -0.16, s * E - (s > 0 ? C : 0.05), E + 0.05, 0.04, s * E + (s > 0 ? 0.05 : C), 0.6);
    m.box(STONE, s * E - (s > 0 ? C : 0.05), -0.16, -E + C, s * E + (s > 0 ? 0.05 : C), 0.04, E - C, 0.6);
  }
  m.solids = [[-E, -foot, -E, E, H + T.parapet, E]];
}
function buildBells(m, foot) {
  const S = new Sheet(), K = new Kit(S, L);
  bellTower(K, 0, 0, 0, 0, foot + 0.1); bellTowerIn(K, 0, 0, 0, 0);
  // (and the slab it stands on, 11 × 11)
  S.tint('#d3c6a8'); K.w = -1; for (let i = 0; i < 4; i++) { const F = K.side(0, 0, 5.5 * Math.SQRT2, 4, i, Math.PI / 4); K.quad(F, 0, F.l, -foot, 0.02, 0, L.stone, 2.6); }
  K.ring(0, 0, BELL.R - 0.2, 5.5 * Math.SQRT2, 0.02, true, L.slab, { n: 4, a0: Math.PI / 4 });
  S.into(m, { [L.stone]: ['temple'], [L.slab]: ['marble'], [L.wall]: ['white', true], [L.dark]: ['dark0'], 0: ['white', true] });
  m.solids = [[-5.5, -foot, -5.5, 5.5, BELL.top, 5.5]];
}
const BOXG = new THREE.BoxGeometry(1, 1, 1), CIRCLE = new THREE.CircleGeometry(1, 28), RAIL_RING = {};
let HATCH_RING, CAP;   // (of the lighthouse: made with the first one)
// The world's places (poi:…): the big tower, the temple and the cave, and the camp, the beached ship, the
// altar and the lighthouse
const PLACES = {
  torre(m, snow, h, rock) { bigTower(m, +h || TOWER.H, rock); },
  templo(m) {
    const R = rng(7);
    // Three steps, columns around the cella (four in front), architrave and the pediment; the door, 2.05 m tall, faces +z
    for (let i = 0; i < 3; i++) { const e = 1.65 - i * 0.14; m.box('marbleD', -e, i * 0.15, -e, e, (i + 1) * 0.15, e, 0.6); }
    const y0 = 0.45, H = 2.6;
    const g = new Model();   // (the columns, on the steps)
    for (const [x, z] of [[-1.28, 1.28], [-0.43, 1.28], [0.43, 1.28], [1.28, 1.28], [-1.28, 0.2], [1.28, 0.2], [-1.28, -1.28], [1.28, -1.28], [-0.43, -1.28], [0.43, -1.28]]) column(g, 'marble', x, z, H, true, R, 0.19);
    for (const [k, B] of g.parts) m.B(k).addGeometry(B.geometry(), new THREE.Matrix4().makeTranslation(0, y0, 0));
    m.solids.push([-1.5, y0, -1.5, 1.5, y0 + H, 1.5]);
    const top = y0 + H + 0.2;
    m.box('marble', -1.5, top, -1.5, 1.5, top + 0.32, 1.5, 0.6);
    m.box('marbleD', -1.56, top + 0.32, -1.56, 1.56, top + 0.4, 1.56, 0.6);
    roofPrismZ(m, 'marbleD', -1.56, 1.56, -1.56, 1.56, top + 0.4, 0.85);
    // The cella, with the dark door
    m.box('marble', -0.85, y0, -1.0, 0.85, top, 0.3, 0.6).box('dark0', -0.45, y0, 0.3, 0.45, y0 + 2.05, 0.33);
    m.box('marbleD', -0.55, y0 + 2.05, 0.3, 0.55, y0 + 2.25, 0.36, 0.6);   // the lintel
    for (const [x, z] of [[-1.5, 1.4], [1.45, -1.3], [1.5, 0.9]]) m.geo('moss', ICO1, x, 0.05, z, [0, x, 0], [0.35, 0.08, 0.25]);
    m.geo('crystal', ICO, 0, top + 1.55, 0, [0, 0.5, 0], 0.2).light(0, top + 1.5, 0, { color: '#7ad8ff', intensity: 2, range: 6, always: true });
  },
  cueva(m, snow) {
    // A crag of big rocks with the opening (2.2 m tall) facing +z, framed by two jambs and a lintel of rock
    for (const [x, y, z, sx, sy, sz, i] of [[0, 0, -1.25, 2.2, 2.6, 1.1, 0], [-1.55, 0, -0.3, 0.8, 2.0, 1.0, 1], [1.55, 0, -0.35, 0.85, 1.8, 1.0, 2], [-1.2, 0, 0.35, 0.42, 2.0, 0.5, 2], [1.2, 0, 0.35, 0.45, 1.95, 0.5, 0], [0, 2.1, 0.15, 1.5, 0.5, 0.65, 1], [-1.85, 0, 0.9, 0.45, 0.4, 0.45, 0], [1.75, 0, 1.0, 0.38, 0.32, 0.4, 1]])
    { m.geo('crag', rockG(i), x, y + sy * 0.2, z, [0, x + z, 0], [sx, sy, sz]); if (snow) m.geo('snowcap', rockG(i), x, y + sy * 0.2 + 0.02, z, [0, x + z, 0], [sx * 1.03, sy * 1.03, sz * 1.03]); }   // (the snow, stuck to the rock)
    // The opening: inside, a vault of dark rock seen toward the back (not a black hole), and the floor that goes in
    m.geo('cavein', ICO1, 0, 0.0, -0.35, [0, 0, 0], [0.85, 2.15, 1.05]);
    m.box('soot', -0.62, 0, -1.2, 0.62, 0.012, 0.5);
  },
  campamento(m) {
    // A canvas tent, a campfire with stones and logs to sit on
    const B = m.B('canvas'), A = [-1.3, 0, -1.2], Bp = [0.2, 0, -1.2], C = [0.2, 0, 0.3], D = [-1.3, 0, 0.3], E = [-0.55, 1.3, -1.2], F = [-0.55, 1.3, 0.3];
    B.quadN(A, D, F, E, [-0.8, 0.6, 0], [[0, 0], [1.5, 0], [1.5, 1.5], [0, 1.5]]); B.quadN(C, Bp, E, F, [0.8, 0.6, 0], [[0, 0], [1.5, 0], [1.5, 1.5], [0, 1.5]]);
    m.B('tentStripe').tri(A, E, Bp, [0, 0, -1], [[0, 0], [0.5, 1], [1, 0]]);
    m.box('soot', -0.65, 0, 0.29, -0.45, 1.0, 0.31);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; m.geo('rock', DODECA, 1 + Math.cos(a) * 0.35, 0.06, 1 + Math.sin(a) * 0.35, [i, i, 0], [0.1, 0.07, 0.09]); }
    for (let i = 0; i < 3; i++) m.cyl('dark', 1 + Math.cos(i * 2.1) * 0.12, 0.05, 1 + Math.sin(i * 2.1) * 0.12, 0.04, 0.04, 0.35, 6, [Math.cos(i * 2.1) * 1.2, 0, Math.sin(i * 2.1) * 1.2]);
    m.fire(1, 0.08, 1, 0.9).light(1, 0.6, 1, { color: '#ff9a40', intensity: 4, range: 10, flicker: true, pool: 3 });
    m.smoke.push([1, 1.2, 1]);
    for (const [x, z, r] of [[1.9, 0.6, 0.3], [0.3, 1.9, 1.9]]) m.cyl('wood', x, 0.15, z, 0.14, 0.14, 0.7, 8, [0, r, Math.PI / 2]);
  },
  barco(m) {
    // A hull lying on its side and half buried in the sand, with the broken mast
    const g = new THREE.Group();
    const hull = new Builder();
    for (let i = 0; i < 7; i++) { const z = -1.6 + i * 0.5, w = 0.9 - Math.abs(i - 3) * 0.15; hull.box(-w, 0, z, w, 0.12, z + 0.45); hull.box(-w - 0.1, 0.1, z, -w, 0.9 - Math.abs(i - 3) * 0.08, z + 0.45); hull.box(w, 0.1, z, w + 0.1, 0.9 - Math.abs(i - 3) * 0.08, z + 0.45); }
    const hm = hull.mesh(modelMats().hull); hm.rotation.z = 0.35; hm.position.y = -0.1; hm.castShadow = true; g.add(hm);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 8), modelMats().dark); mast.position.set(-0.2, 0.9, 0.3); mast.rotation.set(0.5, 0, 0.6); mast.castShadow = true; g.add(mast);
    m.extra(g);
    m.geo('sand', ICO1, 0, -0.1, 0, [0, 0, 0], [1.6, 0.3, 2.0]);
  },
  altar(m) {
    m.box('templeD', -1, 0, -0.7, 1, 0.2, 0.7).box('temple', -0.6, 0.2, -0.4, 0.6, 0.95, 0.4).box('templeD', -0.7, 0.95, -0.5, 0.7, 1.05, 0.5);
    m.geo('crystal', ICO, 0, 1.3, 0, [0.3, 0.6, 0], 0.18).light(0, 1.4, 0, { color: '#9ae0ff', intensity: 2.5, range: 7, always: true });
    for (const x of [-1.2, 1.2]) { m.cyl('stone', x, 0, 0, 0.12, 0.1, 1.2, 8); m.fire(x, 1.22, 0, 0.5); }
  },
  // The lighthouse, with the gallery one stands on (its measures: world/tower.js, GALLERY). dark: left behind, not lit
  faro(m, snow, dark) { lighthouse(m, 'red', dark); },
};
// livery: red (white with red bands), black (the cold coasts'), stone (the rocky ones', unpainted). foot: how far down the base
// goes of one that is built
function lighthouse(m, livery = 'red', dark = false, foot = 0) {
  {
    const stone = livery === 'stone', worn = dark && livery !== 'red', WHITE = stone ? 'ashlarV' : worn ? 'whiteOld' : 'white', BAND = livery === 'black' ? (worn ? 'stripeG' : 'stripeK') : 'stripeR', CAP_C = stone ? 'slateCap' : BAND;
    const G = GALLERY, H = G.H, N = 28, TAU = Math.PI * 2, B0 = 0.7, B1 = 7.75, at = y => 1.36 - (y - B0) / (B1 - B0) * 0.36;
    const around = (n, fn, from = 0) => { for (let i = 0; i < n; i++) { const a = from + (i / n) * TAU; fn(Math.sin(a), Math.cos(a), a); } };
    // The base, of stone, and the shaft in bands
    if (!foot) m.cyl('stone', 0, 0, 0, G.base, G.base - 0.04, 0.35, N).cyl('stone', 0, 0.35, 0, 1.44, 1.4, 0.35, N);
    else {
      // (in courses of dressed stone, the base down into the ground)
      const B = m.B('ashlarD'), n = 36, ring = (r0, y0, r1, y1, up) => { for (let i = 0; i < n; i++) { const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, P = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r], q = a => (up ? [0, 1, 0] : [Math.sin(a), 0.05, Math.cos(a)]); quad4(B, [P(a0, r0, y0), P(a1, r0, y0), P(a1, r1, y1), P(a0, r1, y1)], [q(a0), q(a1), q(a1), q(a0)], up ? [[a0, r0], [a1, r0], [a1, r1], [a0, r1]] : [[a0 * 1.5, y0], [a1 * 1.5, y0], [a1 * 1.5, y1], [a0 * 1.5, y1]]); } };
      ring(G.base + 0.06, -foot, G.base, 0); ring(G.base, 0, G.base - 0.02, 0.36); ring(G.base - 0.02, 0.36, 1.43, 0.36, true); ring(1.43, 0.36, 1.4, B0); ring(1.4, B0, 1.3, B0, true);
      m.solids.push([-G.base, -foot, -G.base, G.base, B0, G.base]);
    }
    if (stone) { const B = m.B('ashlarW'), n = 40; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const y = B0 + j * (B1 - B0) / 3, y1 = B0 + (j + 1) * (B1 - B0) / 3, a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU, P = (a, yy) => [Math.sin(a) * at(yy), yy, Math.cos(a) * at(yy)], q = a => [Math.sin(a), 0.04, Math.cos(a)]; quad4(B, [P(a0, y), P(a1, y), P(a1, y1), P(a0, y1)], [q(a0), q(a1), q(a1), q(a0)], [[a0 * 1.2, y], [a1 * 1.2, y], [a1 * 1.2, y1], [a0 * 1.2, y1]]); } m.solids.push([-1.36, B0, -1.36, 1.36, B1, 1.36]); }
    else for (let i = 0; i < 6; i++) { const y = B0 + i * (B1 - B0) / 6, y1 = B0 + (i + 1) * (B1 - B0) / 6; m.cyl((livery === 'black' ? i === 1 || i === 4 || i === 5 : i % 2) ? BAND : WHITE, 0, y, 0, at(y), at(y1), y1 - y, N); }
    // The door (to +z, in its stone frame) and the small windows up the stairs
    m.box('stone', -0.6, 0, 1.14, 0.6, 2.2, 1.46, 0.6).box('wood', -0.4, 0.06, 1.4, 0.4, 1.98, 1.475, 0.8).box('iron', -0.36, 0.5, 1.47, 0.36, 0.56, 1.49).box('iron', -0.36, 1.5, 1.47, 0.36, 1.56, 1.49).ball('brass', 0.28, 1.0, 1.5, 0.045);
    m.box('stone', -0.75, 0, 1.4, 0.75, 0.06, 1.95, 0.6);
    for (const [a, y] of [[2.4, 3.1], [4.6, 4.7], [0.5, 6.2]]) { const r = at(y) - 0.02, s = Math.sin(a), c = Math.cos(a); m.geo('stone', BOXG, s * r, y, c * r, [0, a, 0], [0.5, 0.78, 0.1]).geo('dark0', BOXG, s * (r + 0.04), y, c * (r + 0.04), [0, a, 0], [0.3, 0.56, 0.06]); }
    // The cornice, the corbels and the gallery's deck
    m.cyl('stone', 0, B1, 0, 1.0, 1.1, 0.14, N);
    around(14, (s, c, a) => m.geo('stone', BOXG, s * 1.28, H - 0.36, c * 1.28, [0, a, 0], [0.16, 0.36, 0.68]));
    m.cyl(WHITE, 0, B1 + 0.14, 0, 1.0, 1.04, H - B1 - 0.3, N).cyl('stone', 0, H - 0.16, 0, G.deck - 0.03, G.deck, 0.16, 40);
    // The rail: posts, bars and a handrail
    around(16, (s, c, a) => m.cyl('iron', s * G.rail, H, c * G.rail, 0.028, 0.024, 1.04, 6).ball('iron', s * G.rail, H + 1.06, c * G.rail, 0.042, 0.042, 0.042, 6));
    for (const [y, t] of [[0.35, 0.014], [0.68, 0.014], [1.02, 0.024]]) m.geo('iron', RAIL_RING[t] ||= new THREE.TorusGeometry(G.rail, t, 5, 48), 0, H + y, 0, [Math.PI / 2, 0, 0]);
    // The hatch down, in the deck
    m.box('wood', -0.36, H - 0.02, 0.82, 0.36, H + 0.035, 1.46, 0.8).box('iron', -0.36, H + 0.03, 0.9, 0.36, H + 0.045, 0.95).box('iron', -0.36, H + 0.03, 1.33, 0.36, H + 0.045, 1.38);
    m.geo('iron', HATCH_RING ||= new THREE.TorusGeometry(0.07, 0.014, 5, 14), 0.2, H + 0.05, 1.14, [Math.PI / 2, 0, 0]);
    // The lantern: its low wall, the panes between the mullions, the lens, and the dome with its vent and its rod
    const L = G.lantern - 0.04, w = 0.5, g = 1.15, top = H + w + g;
    m.cyl(WHITE, 0, H, 0, L, L, w, 24).cyl('iron', 0, H + w, 0, L + 0.04, L + 0.04, 0.06, 24).box('iron', -0.2, H + 0.03, L - 0.05, 0.2, H + w, L + 0.015);
    m.cyl('glass', 0, H + w + 0.06, 0, L - 0.05, L - 0.05, g - 0.06, 16);
    around(8, (s, c) => m.cyl('iron', s * (L - 0.03), H + w, c * (L - 0.03), 0.022, 0.022, g, 5), TAU / 16);
    m.cyl('brass', 0, H + w, 0, 0.1, 0.07, 0.25, 10).ball(dark ? 'glass' : 'lens', 0, H + w + 0.55, 0, 0.26, 0.32, 0.26, 16).cyl('brass', 0, H + w + 0.28, 0, 0.17, 0.2, 0.03, 16).cyl('brass', 0, H + w + 0.8, 0, 0.2, 0.17, 0.03, 16);
    m.cyl('iron', 0, top, 0, L + 0.12, L + 0.12, 0.07, 24).geo(CAP_C, CAP ||= new THREE.SphereGeometry(1, 24, 8, 0, TAU, 0, Math.PI / 2), 0, top + 0.07, 0, [0, 0, 0], [L + 0.07, 0.48, L + 0.07]);
    m.cyl('iron', 0, top + 0.5, 0, 0.1, 0.09, 0.16, 12).ball('iron', 0, top + 0.72, 0, 0.1, 0.1, 0.1, 10).cyl('iron', 0, top + 0.75, 0, 0.014, 0.008, 0.6, 5);
    if (dark) return;
    m.light(0, H + w + 0.58, 0, { color: '#fff0b0', intensity: 12, range: 30, halo: 3 });   // (it lights at night, with its beam and its lens: by day, a sun up high)
    m.beacon = [0, H + w + 0.55, 0];
  }
}

// Treasure chest: closed or, once looted, open and empty (dark inside)
function treasure(m, open) {
  m.box('wood', -0.38, 0, -0.26, 0.38, 0.42, 0.26).box('iron', -0.4, 0.05, -0.27, -0.34, 0.45, 0.27).box('iron', 0.34, 0.05, -0.27, 0.4, 0.45, 0.27);
  if (open) { m.B('dark').orientedBox(0, -0.38, 0.8, 0.12, 0.42, 0.95, 0, {}); m.box('dark', -0.31, 0.4, -0.2, 0.31, 0.426, 0.2); }
  else m.box('dark', -0.4, 0.42, -0.28, 0.4, 0.62, 0.28).box('gold', -0.06, 0.3, 0.26, 0.06, 0.46, 0.29);
}

// Tilled earth of one tile (dry or wet). mask: which neighbours are tilled too (1 +x, 2 -x, 4 +z, 8 -z), like
// fences: towards them the bed and its furrows reach the tile edge, so a field is one piece of soil with long rows.
// The rows run along x, or along z in a strip that only has neighbours along z. Three ridges per tile, a third of a
// tile apart, so they keep the same spacing from one tile to the next
// look: 0 damp, 1 wet, 2 dry (farm.js soilLook: paler, with fine cracks). more: m straw spread over it, r rich soil, p poor
// soil (soil3d.js soilBits)
function tilled(m, look, mask = 0, more = '') {
  const mulch = more.includes('m');
  const mat = look === 1 ? 'dirtWet' : more.includes('r') ? (look === 2 ? 'dirt' : 'dirtRich') : look === 2 ? 'dirtDry' : 'dirt', e = bit => (mask & bit ? 0.5 : 0.46);
  m.box(mat, -e(2), 0, -e(8), e(1), 0.06, e(4), 1);
  const alongZ = !(mask & 3) && (mask & 12), r = bit => (mask & bit ? 0.5 : 0.42);
  for (let i = -1; i <= 1; i++) {
    const c = i / 3;
    if (alongZ) m.box(mat, c - 0.06, 0.06, -r(8), c + 0.06, 0.1, r(4), 1);
    else m.box(mat, -r(2), 0.06, c - 0.06, r(1), 0.1, c + 0.06, 1);
  }
  const R = rng2(71 + mask);
  if (look === 2) for (let i = 0; i < 11; i++) {   // (cracks: thin dark lines, some over the ridges)
    const x = (R() - 0.5) * 0.8, z = (R() - 0.5) * 0.8, l = 0.08 + R() * 0.14, a = R() * Math.PI, over = Math.abs(((alongZ ? x : z) * 3) - Math.round((alongZ ? x : z) * 3)) < 0.18;
    m.geo('crack', CRACK, x, (over ? 0.1 : 0.06) + 0.003, z, [0, a, 0], [l, 1, 0.007 + R() * 0.006]);
    m.geo('crack', CRACK, x + Math.cos(a) * l * 0.5, (over ? 0.1 : 0.06) + 0.003, z - Math.sin(a) * l * 0.5, [0, a + 0.9, 0], [l * 0.7, 1, 0.006]);
  }
  soilBits(m, more, alongZ, R);
  if (mulch) for (let i = 0; i < 46; i++) {
    const l = 0.12 + R() * 0.2, w = 0.45 - l / 2;
    m.geo(i % 4 ? 'straw' : 'hay', CRACK, (R() - 0.5) * 2 * w, 0.075 + R() * 0.05, (R() - 0.5) * 2 * w, [(R() - 0.5) * 0.3, R() * Math.PI, (R() - 0.5) * 0.3], [l, 1, 0.014 + R() * 0.012]);
  }
}
// (paler than the texture: its colour goes over 1; the same program as the other two)
const dirtDry = () => { const M = mat({ map: furrows(), roughness: 1 }); M.color.setRGB(1.5, 1.4, 1.22); return M; };
const dirtRich = () => { const M = mat({ map: furrows(), roughness: 1 }); M.color.setRGB(0.52, 0.47, 0.44); return M; };
const CRACK = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);   // (a flat strip lying on the soil)

// Pictures: a frame with its backing and the canvas a little sunk, at mid height, with its back against the wall (z =
// -0.05)
function painting(m, art, frame) {
  const z0 = -0.05, z1 = -0.015, x = 0.42, y0 = 1.1, y1 = 1.8, b = 0.06, z = -0.032;
  m.box(frame, -x, y0, z0, x, y1, z0 + 0.01);
  m.box(frame, -x, y0, z0, -x + b, y1, z1).box(frame, x - b, y0, z0, x, y1, z1).box(frame, -x + b, y0, z0, x - b, y0 + b, z1).box(frame, -x + b, y1 - b, z0, x - b, y1, z1);
  m.B(art).quadN([-x + b, y0 + b, z], [x - b, y0 + b, z], [x - b, y1 - b, z], [-x + b, y1 - b, z], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
}
// Paco's hunting horn (Plan R3-4): an old cow's horn, ivory with a dark point and a brass mouthpiece and bands, on a leather
// strap, hung from an oak plate on the wall (its back at z = -0.05, like the paintings)
function huntingHorn(m) {
  const z = -0.05, y = 1.38;
  m.B('dark').roundBox(-0.26, y - 0.2, z, 0.26, y + 0.2, z + 0.035, 0.03);
  const pts = [[-0.2, y + 0.02, 0.03], [-0.1, y - 0.1, 0.06], [0.05, y - 0.11, 0.07], [0.16, y - 0.03, 0.06], [0.2, y + 0.09, 0.04]].map(p => new THREE.Vector3(p[0], p[1], z + p[2]));
  const curve = new THREE.CatmullRomCurve3(pts), seg = 20, R = 10, tube = (a, b, r0, r1, key) => {
    const g = new THREE.TubeGeometry(curve, seg, 1, R, false), P = g.attributes.position, q = new THREE.Vector3();
    for (let i = 0; i <= seg; i++) { const k = i / seg, at = curve.getPointAt(k), r = k < a || k > b ? 0 : r0 + (r1 - r0) * ((k - a) / (b - a)) ** 1.6; for (let j = 0; j <= R; j++) { const n = i * (R + 1) + j; q.fromBufferAttribute(P, n).sub(at).multiplyScalar(r).add(at); P.setXYZ(n, q.x, q.y, q.z); } }
    g.computeVertexNormals(); m.B(key).addGeometry(g, new THREE.Matrix4());
  };
  tube(0, 1, 0.012, 0.062, 'horn');
  tube(0, 0.14, 0.016, 0.022, 'hornTip');
  for (const k of [0.32, 0.7]) { const a = curve.getPointAt(k), t = curve.getTangentAt(k), g = new THREE.TorusGeometry(0.012 + 0.05 * k ** 1.6 + 0.004, 0.005, 6, 16); g.lookAt(t); g.translate(a.x, a.y, a.z); m.B('brass').addGeometry(g, new THREE.Matrix4()); }
  const b = curve.getPointAt(0); m.B('brass').addGeometry(new THREE.CylinderGeometry(0.009, 0.012, 0.03, 8).rotateZ(Math.PI / 2).translate(b.x - 0.012, b.y, b.z), new THREE.Matrix4());
  const L = m.B('leather');
  L.box(-0.13, y - 0.04, z + 0.035, -0.115, y + 0.15, z + 0.045); L.box(0.11, y + 0.02, z + 0.035, 0.125, y + 0.15, z + 0.045); L.box(-0.13, y + 0.14, z + 0.035, 0.125, y + 0.155, z + 0.045);
  m.B('brass').box(-0.01, y + 0.13, z + 0.034, 0.01, y + 0.165, z + 0.05);
}
// The legends' heads on their oak shields (legendtrophy.js): the living legend's own head (animals.js: its coat, its antlers or
// its tusks; the stag's with his neck, the boar's with the front of his shoulders), baked as a carcass is (one material, its
// colours per vertex) and cut flat at the shield: what would be behind it is pressed into its back plate. They hang on a
// wall like a picture: world/scenes.js BACK moves them against the wall as it does the pictures, and their back is MOUNT_BACK
// behind the middle (the same in both)
const MOUNT_BACK = 0.06;
const MOUNT = {   // (from: the point of the animal on the shield's face; at: its height there; the shield W × H round cy)
  stag: { type: 'ciervo', breed: 'hard5', s: 0.95, from: [0, 1.05, 0.38], at: 1.3, W: 0.3, H: 0.38, cy: 1.42 },
  boar: { type: 'jabali', breed: undefined, s: 0.95, from: [0, 0.48, 0.24], at: 1.44, W: 0.34, H: 0.42, cy: 1.48 },
};
function legendMount(m, kind) {
  const D = MOUNT[kind], Z = -MOUNT_BACK, face = Z + 0.06;
  m.box('dark', -D.W, D.cy - D.H, Z, D.W, D.cy + D.H, Z + 0.035);
  m.box('wood', -D.W + 0.045, D.cy - D.H + 0.045, Z + 0.035, D.W - 0.045, D.cy + D.H - 0.045, face);
  const root = animalModel(D.type, D.breed, false, 1, false, '', kind), u = root.userData;
  root.updateMatrixWorld(true);
  const keep = o => (kind === 'stag' ? isIn(o, u.head) || isIn(o, u.neck) : isIn(o, u.body) && !u.legs.some(l => isIn(o, l.hip)) && !(u.tail && isIn(o, u.tail)));
  const B = m.B('carcass'), nm = new THREE.Matrix3(), v = new THREE.Vector3(), box = new THREE.Box3();
  B.col ||= new Array(B.pos.length).fill(1);
  root.traverse(o => {
    if (!o.isMesh || !keep(o)) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color, mc = o.material.color, off = B.pos.length / 3;
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      const x = (v.x - D.from[0]) * D.s, y = (v.y - D.from[1]) * D.s + D.at, z = Math.max(Z + 0.02 - face, (v.z - D.from[2]) * D.s) + face;
      B.pos.push(x, y, z); box.expandByPoint(v.set(x, y, z));
      if (nor) { v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); B.nor.push(v.x, v.y, v.z); } else B.nor.push(0, 0, 1);
      B.uv.push(0, 0);
      B.col.push((col ? col.getX(i) : 1) * mc.r, (col ? col.getY(i) : 1) * mc.g, (col ? col.getZ(i) : 1) * mc.b);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) B.idx.push(g.index.getX(i) + off); else for (let i = 0; i < pos.count; i++) B.idx.push(off + i);
  });
  if (!box.isEmpty()) m.solids.push([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]);
  disposeAnimal(root);
}
Object.assign(BUILD, {
  legend_stag_mount: m => legendMount(m, 'stag'), legend_boar_mount: m => legendMount(m, 'boar'),
  hunting_horn: huntingHorn,
  fuel_pump: fuelPump,   // (the petrol station's pump: pump3d.js)
  fuel_station: fuelStation,   // (the pump under its canopy: pump3d.js)
  car_lift: carLift, tool_bench: toolBench,   // (the mechanic's workshop: garage3d.js, workshop.js)
  carport,   // (the home garage, 'carport:shut|open[:in]': carport3d.js, garage.js)
  gun_counter: gunCounter,   // (the gun counter: gunshop3d.js, firearms.js)
  meat_counter: meatCounter, gondola, drinks_fridge: drinksFridge, mirror_station: mirrorStation, exam_couch: examCouch, dentist_chair: dentistChair, cash_machine: cashMachine,   // (the premises of a town: localpieces3d.js)
  clothes_counter: clothesCounter,   // (the clothes shop: clothesshop3d.js, clothesshop.js)
  // (the village bakery, bakery.js: the brick bread oven, a dome on a stone base with its iron door, embers and a flue; a shelf
  // of loaves and rolls)
  bread_oven: breadOven, windmill: m => windmill(m, modelMats()), coach_shelter: coachShelter,   // (and the windmill and the coach stop's shelter: mill3d.js)
  bread_shelf(m) {
    m.box('dark', -0.46, 0, -0.22, -0.42, 1.5, 0.18).box('dark', 0.42, 0, -0.22, 0.46, 1.5, 0.18).box('wood', -0.42, 0, -0.22, 0.42, 1.5, -0.19);
    for (const [i, y] of [0.08, 0.56, 1.04].entries()) {
      m.box('wood', -0.42, y, -0.19, 0.42, y + 0.04, 0.18);
      for (let k = 0; k < 4; k++) { const x = -0.3 + k * 0.2; if (i === 1) m.ball('quiltB', x, y + 0.1, 0, 0.08, 0.06, 0.08, 8); else m.ball('pot', x, y + 0.1, -0.02, 0.09, 0.07, 0.16, 8); }
    }
  },
  // (the pharmacy's, pharmacy.js: stoneware pots below, glass jars with their stoppers above, small bottles on the top shelf)
  jar_shelf(m) {
    m.box('dark', -0.46, 0, -0.22, -0.42, 1.7, 0.16).box('dark', 0.42, 0, -0.22, 0.46, 1.7, 0.16).box('wood', -0.42, 0, -0.22, 0.42, 1.7, -0.19).box('light', -0.48, 1.7, -0.22, 0.48, 1.75, 0.18);
    for (const [i, y] of [0.08, 0.5, 0.9, 1.3].entries()) {
      m.box('wood', -0.42, y, -0.19, 0.42, y + 0.035, 0.16);
      for (let k = 0; k < 4; k++) {
        const x = -0.3 + k * 0.2, b = y + 0.035;
        if (i === 0) m.cyl('pot', x, b, -0.02, 0.085, 0.07, 0.22, 10).cyl('light', x, b + 0.22, -0.02, 0.06, 0.07, 0.03, 10);
        else if (i === 3) m.cyl(k % 2 ? 'copper' : 'plateB', x, b, -0.02, 0.045, 0.045, 0.15, 8).cyl('wood', x, b + 0.15, -0.02, 0.02, 0.02, 0.05, 6);
        else m.cyl('plate', x, b, -0.02, 0.07, 0.065, 0.2, 10).cyl((i + k) % 2 ? 'quiltB' : 'copper', x, b + 0.2, -0.02, 0.05, 0.06, 0.035, 10);
      }
    }
  },
  cuadro_valle: m => painting(m, 'art_valle', 'dark'), cuadro_mar: m => painting(m, 'art_mar', 'light'),
  cuadro_flores: m => painting(m, 'art_flores', 'gold'), cuadro_noche: m => painting(m, 'art_noche', 'dark'),
});

// (the rugs, 1 cm above the floor: any closer, from afar they flickered with it)
const RUG_Y = FLOOR_H + 0.01;
// A rug of w × h tiles, a little smaller than them, with the pattern lengthwise (if it is wider than
// long, turned)
const RUG_MAT = { alfombra: 'rug', alfombra_persa: 'rug_persa', alfombra_rayas: 'rug_rayas', alfombra_rombos: 'rug_rombos', alfombra_trenzada: 'rug_trenzada' };
// The legends' rugs (legendtrophy.js): the whole pelt laid flat, head to +z, legs spread, as the wolf's; its edge, its coat and
// the line of its back, each a fan from its middle. w, h: the rug's tiles (it is made as big as fits in them; along the
// longer side); none, its own size (its icon)
const mirror = (top, right) => [top, ...right, ...right.slice().reverse().map(([x, z]) => [-x, z])];
const PELTS = {
  legend_stag_rug: { mats: ['peltWL', 'peltW', 'peltWD'], dz: -0.13,
    P: mirror([0, 0.98], [[0.07, 0.86], [0.1, 0.62], [0.14, 0.46], [0.5, 0.56], [0.56, 0.48], [0.26, 0.3], [0.25, -0.3], [0.5, -0.56], [0.46, -0.64], [0.2, -0.48], [0.08, -0.62], [0.05, -0.72]]),
    back: mirror([0, 0.8], [[0.06, 0.5], [0.1, 0.1], [0.08, -0.4], [0.04, -0.6]]) },
  legend_boar_rug: { mats: ['peltBD', 'peltB', 'peltBS'], dz: -0.08,
    P: mirror([0, 0.86], [[0.1, 0.74], [0.17, 0.5], [0.22, 0.4], [0.46, 0.42], [0.48, 0.32], [0.34, 0.22], [0.38, -0.25], [0.5, -0.36], [0.46, -0.46], [0.28, -0.42], [0.12, -0.62], [0.03, -0.7]]),
    back: mirror([0, 0.6], [[0.1, 0.3], [0.15, -0.1], [0.1, -0.45], [0.04, -0.58]]) },
};
function peltRug(m, id, w = 0, h = 0) {
  const S = PELTS[id], swap = w > h, hx = (swap ? h : w) / 2 - 0.06, hz = (swap ? w : h) / 2 - 0.06;
  const half = Math.max(...S.P.map(p => Math.abs(p[0]))) * 1.04, long = Math.max(...S.P.map(p => Math.abs(p[1] + S.dz))) * 1.04;
  const k = w ? Math.min(hx / half, hz / long) : 1;
  const at = (x, z, s) => { const X = x * s * k, Z = (z * s + S.dz) * k; return swap ? [Z, X] : [X, Z]; };
  const fan = (mat, P, y, s) => {
    const b = m.B(mat), [ox, oz] = at(0, 0, s);
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = at(...P[i], s), [cx, cz] = at(...P[(i + 1) % P.length], s), A = [ax, y, az], C = [cx, y, cz], O = [ox, y, oz];
      if ((A[0] - O[0]) * (C[2] - O[2]) - (A[2] - O[2]) * (C[0] - O[0]) < 0) b.tri(O, A, C, [0, 1, 0], [[0.5, 0.5], [0, 0], [1, 0]]); else b.tri(O, C, A, [0, 1, 0], [[0.5, 0.5], [1, 0], [0, 0]]);
    }
  };
  fan(S.mats[0], S.P, RUG_Y, 1.04);
  fan(S.mats[1], S.P, RUG_Y + 0.004, 0.97);
  fan(S.mats[2], S.back, RUG_Y + 0.008, 1);
}
Object.assign(BUILD, { legend_stag_rug: m => peltRug(m, 'legend_stag_rug'), legend_boar_rug: m => peltRug(m, 'legend_boar_rug') });
function rugModel(m, id, size) {
  if (PELTS[id]) return peltRug(m, id, ...size.split('x').map(Number));
  const [w, h] = size.split('x').map(Number), x = w / 2 - 0.06, z = h / 2 - 0.06, y = RUG_Y;
  m.B(RUG_MAT[ITEMS[id]?.rug || id] || 'rug').quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], [0, 1, 0], w > h ? [[0, 1], [0, 0], [1, 0], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 1]]);
}

// ---------- cache ----------
const CACHE = new Map();
// The model of something, by its name: 'banco', 'crop:tomate:3', 'poi:templo', 'village:stall', 'treasure:1',
// 'tilled:0'…
function grainSack(m) {
  const r = 0.15;
  m.cyl('tarp', 0.2, r, 0, r * 0.92, r, 0.36, 12, [0, 0, Math.PI / 2]);   // (from x 0.2 along −x)
  m.ball('tarp', 0.2, r, 0, 0.05, r * 0.95, r * 0.95, 10).ball('tarp', -0.16, r, 0, 0.06, r * 0.8, r * 0.8, 10);
  m.cyl('rope', -0.2, r, 0, 0.04, 0.04, 0.035, 8, [0, 0, Math.PI / 2]).cyl('tarp', -0.235, r, 0, 0.045, 0.08, 0.09, 8, [0, 0, Math.PI / 2]);
}
export function getModel(name) {
  if (CACHE.has(name)) return CACHE.get(name);
  const m = new Model(), [kind, a, b, d] = name.split(':');
  if (BUILD[kind]) BUILD[kind](m, a, b, d);
  else if (kind === 'crop') crop(m, a, +b, d);
  else if (kind === 'village') { if (a === 'stall2') VILLAGE.stall(m, ['#e0b850', '#f08a2a', '#e83a4a'], 'awningB'); else if (a === 'stall3') VILLAGE.stall(m, ['#9ad0ff', '#c8a870', '#f0e8f0'], 'awningG'); else VILLAGE[a](m); }
  else if (kind === 'poi') PLACES[a](m, b === 'snow', a === 'faro' ? b === 'dark' : b, d);
  else if (WATCHTOWERS[kind]) bigTower(m, WATCHTOWERS[kind].h, a, +b || 0.4);   // (the ones one builds: id:stone:how far down its base goes)
  else if (BELLTOWERS[kind]) buildBells(m, +b || 1.5);   // (the bell tower, as the Fadrí: its door to +z)
  else if (LIGHTHOUSES[kind]) lighthouse(m, kind === 'lighthouse' ? a || 'red' : LIGHTHOUSES[kind].light, b === 'dark', +d || 0.4);   // (id:how it is painted:dark or lit:how far down its base goes)
  else if (kind === 'signs') ROAD_KIT.signs(m, name.slice(6));   // (its names may have anything in them)
  else if (ROAD_KIT[kind]) ROAD_KIT[kind](m, a, b, d);   // (roads3d.js)
  else if (KIT[kind]) KIT[kind](m, a, b, d);   // (places3d.js)
  else if (kind === 'treasure') treasure(m, a === '1');
  else if (kind === 'tilled') tilled(m, +a, +b || 0, d);
  else if (kind === 'weeds') weeds(m, +a || 1, +b || 0);
  else if (kind === 'rug') rugModel(m, a, b);
  else return null;
  CACHE.set(name, m);
  return m;
}
// The boxes a model takes up (without those that do not rise from the floor, like a rug); if it is very small, the one
// that wraps them all
SOLIDS.of = name => {
  const m = getModel(name);
  if (!m) return null;
  if (!m.boxesFor) { const list = m.solids.filter(b => b[4] > 0.04); m.boxesFor = list.length > 60 ? [hull(list)] : list; }
  return m.boxesFor.length ? m.boxesFor : null;
};
SOLIDS.all = name => {
  const m = getModel(name);
  if (!m) return null;
  m.allBoxes ||= m.solids.filter(b => b[4] > 0.04);
  return m.allBoxes.length ? m.allBoxes : null;
};
// The material of a model piece by its key ('wood', 'books3', 'fruit:#e04a2a', 'leafc:#3f8a32'…)
const DYN = new Map();
// (the big things carried in the arms: made the first time one is drawn)
const OWN = {
  ...CITY_MATS,
  logBark: () => mat({ map: bark(), roughness: 0.95 }), logEnd: () => mat({ map: ringsTex(), roughness: 0.85 }),
  carcass: () => mat({ vertexColors: true, roughness: 0.85 }),
  // (the wheelbarrow's heap of sacks: the burlap of the tarp over them and of the sacks)
  baize: () => mat({ color: apagado('#2f6a48'), roughness: 1 }),   // (the game table's)
  tarp: () => mat({ color: apagado('#8c7b5a'), roughness: 1, side: THREE.DoubleSide }),
  // (the towers' other stones: the same textures, another tone)
  towerWall_granite: () => towerCut(mat({ map: modelMats().towerWall.map, color: '#ccd2d8', roughness: 0.92 })), towerStone_granite: () => towerCut(mat({ map: modelMats().towerStone.map, color: '#cfd5da', roughness: 0.9 })),
  towerWall_slate: () => towerCut(mat({ map: modelMats().towerWall.map, color: '#c2cad0', roughness: 0.88 })), towerStone_slate: () => towerCut(mat({ map: modelMats().towerStone.map, color: '#c0c8ce', roughness: 0.86 })),
  // (the village mailbox's paints and wood: mailbox3d.js; the fountain's stone: fountain3d.js)
  ...MAIL_MATS, ...FOUNT_MATS, ...PUMP_MATS, ...MILL_MATS, ...GARAGE_MATS,
  ...Object.fromEntries(Object.keys(PLACE_MATS).map(k => [k, () => placeMat(k)])),
  ...ROAD_MATS,
};
export function modelMat(key) {
  const M = modelMats();
  if (M[key]) return M[key];
  if (key.startsWith('books')) return M.books[+key.slice(5)];
  if (OWN[key]) return DYN.get(key) || (DYN.set(key, OWN[key]()), DYN.get(key));
  if (!DYN.has(key)) {
    const [k, c] = key.split(':');
    DYN.set(key, k === 'fruit' ? mat({ color: c, roughness: 0.45 }) : k === 'hide' ? mat({ color: apagado(c), roughness: 0.95 }) : k === 'leafc' ? mat({ color: c, flatShading: true, side: THREE.DoubleSide }) : key === 'dry' ? mat({ color: '#8a6a3a' }) : key === 'dirtWet' ? mat({ map: furrows(), color: '#7a6a60', roughness: 0.7 }) : key === 'dirtDry' ? dirtDry() : key === 'dirtRich' ? dirtRich() : mat({ color: tintOf(key)?.[1] || '#ff00ff' }));   // (what only has its paint, as the garden's soil: tints.js)
  }
  return DYN.get(key);
}
// Chandelier: a chain, an iron ring, six candles with their flame, hung at height y0 (the ceiling)
function chandelier(m, y0) {
  m.cyl('iron', 0, y0 - 0.7, 0, 0.012, 0.012, 0.7, 4).geo('iron', TORUS, 0, y0 - 0.75, 0, [Math.PI / 2, 0, 0], [0.38, 0.38, 0.38 / 0.38]).ball('brass', 0, y0 - 0.75, 0, 0.06);
  m.cyl('iron', 0, y0 - 0.04, 0, 0.07, 0.05, 0.04, 10);   // the ceiling rose
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, x = Math.cos(a) * 0.38, z = Math.sin(a) * 0.38;
    m.cyl('brass', x, y0 - 0.75, z, 0.04, 0.03, 0.03, 8).cyl('candle', x, y0 - 0.72, z, 0.022, 0.022, 0.14, 8);
    m.fire(x, y0 - 0.58, z, 0.12);
  }
  return m;
}
// ---------- the big things carried in the arms (carry-items.js; carry.js) ----------
// A log lying along x: the trees' own bark round it, a little lumpy and thicker at the butt (+x), the cut ends showing
// their rings and two broken branch stubs. Short enough to lie inside its tile (0.95 m, some 19 cm thick: what 25 kg of
// wood is); on the shoulder it is drawn longer, 1.2 m (carry3d.js HOLD.shoulder: the person is 1.7 m tall). Its geometry
// is made once (the stubs, pointed: a flat cut would look like a hole)
export const LOG = { L: 0.95, r: 0.095 };
let LOG_GEO;
function logGeos() {
  if (LOG_GEO) return LOG_GEO;
  const { L, r } = LOG, g = new THREE.CylinderGeometry(r * 0.9, r, L, 18, 6, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y / L;
    // (lumps that run along it, and a slight bend: no log is a perfect cylinder)
    const k = 1 + 0.045 * Math.sin(a * 3 + t * 4) + 0.03 * Math.sin(a * 7 + 1.3 + t * 9) + 0.02 * Math.cos(a * 11 - t * 6);
    p.setXYZ(i, x * k + 0.012 * Math.sin((t + 0.5) * Math.PI), y, z * k);
  }
  g.computeVertexNormals();
  g.rotateZ(Math.PI / 2);   // (the top, thinner, to -x; the butt to +x)
  const end = (rad, side) => { const c = new THREE.CircleGeometry(rad, 18); c.rotateY(side * Math.PI / 2); c.translate(side * (L / 2 - 0.004), 0, 0); return c; };
  return (LOG_GEO = { bark: g, butt: end(r * 0.97, 1), top: end(r * 0.87, -1) });
}
BUILD.log = m => {
  const { r } = LOG, G = logGeos();
  m.geo('logBark', G.bark, 0, r, 0).geo('logEnd', G.butt, 0, r, 0).geo('logEnd', G.top, 0, r, 0);
  m.cyl('logBark', 0.16, r * 1.75, 0.02, 0.026, 0.004, 0.1, 6, [0.5, 0, 0.35]).cyl('logBark', -0.26, r * 1.7, -0.03, 0.022, 0.004, 0.08, 6, [-0.6, 0, -0.3]);
};
// ---------- the smugglers' strongbox (missions/strongbox.js) and Bruno's anvil ----------
// An old oak chest, its planks greyed and its iron gone rusty from years in the ground: corner irons, two bands over the
// rounded lid, rivets, a ring at each end, the hasp and a heavy padlock, earth still stuck to it. The origin at the middle
// of its foot, its front (the lock) to +z. Open: the lid thrown back on its hinges, the padlock lying beside it
Object.assign(OWN, {
  sbOak: () => mat({ map: modelMats().dark.map, color: '#a89a8a', roughness: 0.92 }),
  sbOak2: () => mat({ map: modelMats().dark.map, color: '#a89a8a', roughness: 0.92, side: THREE.DoubleSide }),   // (the lid: its inside shows when open)
  sbIron2: () => mat({ color: apagado('#3b3029'), metalness: 0.45, roughness: 0.72, side: THREE.DoubleSide }),
  sbSeam: () => mat({ color: '#1e1712', roughness: 1 }),
  sbIron: () => mat({ color: apagado('#3b3029'), metalness: 0.45, roughness: 0.72 }),
  sbRust: () => mat({ color: apagado('#6a3f26'), metalness: 0.3, roughness: 0.85 }),
  sbDirt: () => mat({ color: apagado('#4d3a28'), roughness: 1 }),
});
const SB_DOME = new THREE.CylinderGeometry(1, 1, 1, 16, 1, false, 0, Math.PI);   // (half a drum: its round side to +x, along y)
function strongboxModel(m, open) {
  const W = 0.36, D = 0.24, H = 0.36, LID = 0.12, BANDS = [-0.19, 0.19];
  for (const z of [-0.17, 0.17]) m.box('sbOak', -W + 0.03, 0, z - 0.035, W - 0.03, 0.035, z + 0.035);   // (the runners)
  m.box('sbOak', -W, 0.035, -D, W, H, D);
  for (const y of [0.14, 0.25]) for (const s of [-1, 1]) m.box('sbSeam', -W - 0.002, y, s * D - 0.004, W + 0.002, y + 0.006, s * D + 0.004);   // (the seams between the planks)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {   // (the corner irons)
    m.box('sbIron', sx * (W - 0.065), 0.03, sz * D, sx * (W + 0.006), H, sz * (D + 0.008));
    m.box('sbIron', sx * W, 0.03, sz * (D - 0.065), sx * (W + 0.008), H, sz * (D + 0.006));
  }
  for (const b of BANDS) for (const s of [-1, 1]) {
    m.box('sbIron', b - 0.03, 0.03, s * D, b + 0.03, H, s * (D + 0.009));
    for (const y of [0.09, 0.2, 0.31]) m.ball('sbRust', b, y, s * (D + 0.011), 0.011, 0.011, 0.007, 6);
  }
  for (const sx of [-1, 1]) {   // (a ring at each end, on its plate)
    m.box('sbIron', sx * W, 0.19, -0.06, sx * (W + 0.01), 0.29, 0.06);
    m.geo('sbIron', TORUS, sx * (W + 0.022), 0.205, 0, [0, Math.PI / 2, 0.25], [0.05, 0.05, 0.08]);
  }
  // (the earth still on it: the foot and the corners)
  m.box('sbDirt', -W - 0.006, 0, D - 0.02, -0.05, 0.07, D + 0.014).box('sbDirt', 0.12, 0, -D - 0.014, W + 0.006, 0.05, -D + 0.02).box('sbDirt', W - 0.02, 0, -0.1, W + 0.012, 0.09, 0.16);
  const lid = (rx, at) => {   // (the lid and its bands, turned rx about the hinge at the back of the top)
    const turn = (x, y, z) => [x, at[1] + y * Math.cos(rx) - z * Math.sin(rx), at[2] + y * Math.sin(rx) + z * Math.cos(rx)];
    m.geo(rx ? 'sbOak2' : 'sbOak', SB_DOME, ...turn(0, 0, D), [rx, 0, Math.PI / 2], [LID, 2 * W + 0.02, D + 0.01]);
    for (const b of BANDS) m.geo(rx ? 'sbIron2' : 'sbIron', SB_DOME, ...turn(b, 0.002, D), [rx, 0, Math.PI / 2], [LID + 0.008, 0.06, D + 0.02]);
  };
  if (!open) {
    lid(0, [0, H, -D]);
    m.box('sbIron', -0.04, H - 0.12, D + 0.008, 0.04, H + 0.05, D + 0.02);              // (the hasp, down from the lid)
    m.box('sbRust', -0.05, H - 0.23, D + 0.02, 0.05, H - 0.11, D + 0.06);              // (the padlock)
    m.geo('sbIron', TORUS, 0, H - 0.1, D + 0.04, [0, 0, 0], [0.032, 0.04, 0.05]);
    m.box('sbSeam', -0.008, H - 0.2, D + 0.06, 0.008, H - 0.165, D + 0.062);          // (its keyhole)
    m.ball('sbDirt', -0.12, H + 0.09, 0.05, 0.07, 0.02, 0.05, 6).ball('sbDirt', 0.22, H + 0.07, -0.08, 0.05, 0.018, 0.06, 6);
  } else {
    lid(-1.95, [0, H, -D]);
    m.box('sbSeam', -W + 0.035, H, -D + 0.035, W - 0.035, H + 0.002, D - 0.035);        // (inside: dark, empty)
    m.box('sbOak', -W, H - 0.03, -D, W, H + 0.012, -D + 0.035).box('sbOak', -W, H - 0.03, D - 0.035, W, H + 0.012, D);   // (the rim of the walls)
    m.box('sbRust', W + 0.06, 0, 0.12, W + 0.16, 0.05, 0.24);                          // (the broken padlock, on the ground)
    m.geo('sbIron', TORUS, W + 0.11, 0.05, 0.25, [Math.PI / 2, 0, 0.6], [0.032, 0.04, 0.05]);
  }
}
BUILD.strongbox = m => strongboxModel(m, false);
BUILD.strongbox_open = m => strongboxModel(m, true);
// (the village's board, mailbox, street lamp, market stall and fountain, for whoever builds one: the same models)
BUILD.notice_board = m => VILLAGE.board(m); BUILD.rural_mailbox = m => VILLAGE.mailbox(m); BUILD.street_lamp = m => VILLAGE.lamp(m); BUILD.market_stall = m => VILLAGE.stall(m); BUILD.plaza_fountain = m => VILLAGE.fountain(m);
Object.assign(BUILD, CITY_THINGS); BUILD.wedding_arch = archModel; BUILD.ring = ringModel;   // (the wedding: wedding3d.js)
// Bruno's anvil, by his forge in the village: on an oak stump, its horn to +x, the hammer on its face, the tongs against the
// stump and the quench bucket beside it
VILLAGE.anvil = m => {
  m.cyl('logBark', 0, 0, 0, 0.3, 0.27, 0.55, 12).cyl('logEnd', 0, 0.55, 0, 0.27, 0.27, 0.006, 12);
  m.box('sbIron', -0.22, 0.556, -0.13, 0.2, 0.6, 0.13).box('sbIron', -0.12, 0.6, -0.075, 0.1, 0.7, 0.075).box('sbIron', -0.26, 0.7, -0.1, 0.21, 0.765, 0.1);
  m.box('steel', -0.28, 0.765, -0.11, 0.22, 0.8, 0.11).box('sbIron', -0.36, 0.745, -0.06, -0.27, 0.8, 0.06);
  m.geo('sbIron', CONE, 0.36, 0.772, 0, [0, 0, -Math.PI / 2], [0.07, 0.3, 0.06]);
  m.box('sbSeam', -0.2, 0.8, -0.02, -0.165, 0.802, 0.02);   // (the hardy hole)
  m.box('dark', -0.22, 0.8, 0.03, 0.06, 0.822, 0.055).box('sbIron', 0.04, 0.8, 0.005, 0.11, 0.85, 0.08);   // (the hammer)
  for (const s of [-1, 1]) m.geo('sbIron', new THREE.BoxGeometry(0.016, 0.6, 0.016), -0.28 + s * 0.012, 0.3, 0.24, [0.32, 0, s * 0.05]);   // (the tongs)
  m.cyl('sbOak', -0.62, 0, 0.12, 0.17, 0.19, 0.34, 14).cyl('water', -0.62, 0.3, 0.12, 0.165, 0.165, 0.006, 14);
  for (const y of [0.05, 0.27]) m.cyl('sbIron', -0.62, y, 0.12, 0.172 + y * 0.06, 0.174 + y * 0.06, 0.025, 14);
};
// The cut end of a log: the rings round a pith a little off centre, the heartwood darker, the bark round it and two
// cracks out from the middle
let RINGS;
function ringsTex() {
  if (RINGS) return RINGS;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), R = rng(41), cx = 66, cy = 62;
  g.fillStyle = apagado('#5a4030'); g.fillRect(0, 0, 128, 128);
  const grad = g.createRadialGradient(cx, cy, 2, 64, 64, 58);
  grad.addColorStop(0, apagado('#9a6a42')); grad.addColorStop(0.55, apagado('#b8875a')); grad.addColorStop(1, apagado('#d2aa78'));
  g.fillStyle = grad; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill();
  for (let i = 1; i <= 16; i++) {
    const k = i / 16, rr = 3 + k * 54;
    g.strokeStyle = `rgba(80,48,26,${0.18 + R() * 0.22})`; g.lineWidth = 0.8 + R() * 1.2;
    g.beginPath(); g.ellipse(cx + (64 - cx) * k, cy + (64 - cy) * k, rr, rr * (0.96 + R() * 0.06), R(), 0, Math.PI * 2); g.stroke();
  }
  g.strokeStyle = 'rgba(50,30,16,.55)'; g.lineWidth = 1.2;
  for (const a of [0.6, 3.9]) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30); g.stroke(); }
  g.fillStyle = 'rgba(60,36,20,.8)'; g.beginPath(); g.arc(cx, cy, 2.2, 0, Math.PI * 2); g.fill();
  g.strokeStyle = apagado('#3e2a1c'); g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (RINGS = t);
}

// A carcass: the living animal (animals.js, the same body, coat and head) posed dead and baked into one geometry with
// its colours per vertex (one material, 'carcass': one draw call for all the carcasses of a chunk). Smaller than the
// living one (CARCASS_SIZE: what one person can carry). Two poses: on the ground (its name), lying on its left side, the
// head at +x resting on the ground, the spine to -z and the legs to +z, loose; and carried (`<id>:held`, carry3d.js),
// draped across the back of someone's shoulders, in the chest bone's frame (x: their left, z: their front), as hunters
// carry a deer: the middle of it on the nape and both halves bending down over the shoulders (DRAPE), the spine up and
// back, so that from behind it is an arch with the neck and the head hanging at their right and the rump and the tail at
// their left; the legs come forward over both shoulders and hang in front of the chest, where the hands hold them
const CARCASS_SIZE = { carcass_deer: 0.66, carcass_hind: 0.6, carcass_cow: 0.6, carcass_boar: 0.68, carcass_goat: 0.72, carcass_sheep: 0.64, carcass_pig: 0.66 };
const CARCASS_BREED = { vaca: 'pinta', oveja: 'blanca', cabra: 'parda', cerdo: 'rosa' };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
// Where the parts point, in the final frame: per leg (f: front, u: the side up when lying / the leg further up when
// carried), the upper and the lower half; the neck; the head (its nose and the top of its head). Carried, as they end up
// after the drape (the head and the front legs turn with the front half, the hind legs with the hind one: see unbend)
const POSE = {
  ground: {
    basis: [[0, -1, 0], [0, 0, -1], [1, 0, 0]],   // (the animal's x, y, z: its left side down, its back to -z, its head to +x)
    leg: (f, u) => f ? [V3(u ? 0.55 : 0.35, u ? -0.3 : -0.12, 1), V3(u ? 0.3 : 0.1, u ? -0.22 : -0.06, 1)] : [V3(u ? -0.3 : -0.55, u ? -0.3 : -0.1, 1), V3(u ? -0.05 : -0.22, u ? -0.25 : -0.05, 1)],
    neck: V3(1, 0, -0.22), nose: V3(1, -0.1, -0.12), top: V3(0, 0, -1),
  },
  held: {
    basis: null,   // (made below: the head to -x, the back up and behind)
    leg: (f, u) => f ? [V3(0.12, u ? -0.05 : -0.18, 1), V3(0.03, -1, u ? 0.45 : 0.3)] : [V3(-0.12, u ? -0.05 : -0.18, 1), V3(-0.03, -1, u ? 0.45 : 0.3)],   // (forward over the shoulder, then down in front of it, to the hand)
    neck: V3(-0.3, -1, -0.12), nose: V3(-0.12, -1, 0.3), top: V3(-1, 0.1, -0.35),
  },
};
{ const z = new THREE.Vector3(-1, 0, 0), y = V3(0, 0.72, -0.7), x = new THREE.Vector3().crossVectors(y, z); POSE.held.basis = [x.toArray(), y.toArray(), z.toArray()]; }
const qOf = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)));
// Turn o (in its parent, whose orientation in the final frame is Qp) so that its own direction `rest` points to `dir`
function aimPart(o, rest, dir, Qp) {
  o.quaternion.setFromUnitVectors(rest.clone().normalize(), dir.clone().applyQuaternion(Qp.clone().invert()));
}
// A head (or anything) turned so that its +z points along nose and its +y as near to top as it can
function faceTo(o, nose, top, Qp) {
  const z = nose.clone().normalize(), x = new THREE.Vector3().crossVectors(top, z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  o.quaternion.copy(Qp.clone().invert().multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))));
}
// The drape of a carried carcass: its body bent down round a centre R below its middle, as far as X0 each way (beyond,
// the head and the rump only turn with it: by phi = X0 / R). bend: a point or a direction (w = 0) of the pose before it
// to after it; unbend: a direction after it to before it, at one end (phi < 0: the head's)
const DRAPE = { R: 0.3, k: 0.62 };
function bend(x, y, phi0, w = 1) {
  const R = DRAPE.R, X0 = phi0 * R, xc = w ? Math.max(-X0, Math.min(X0, x)) : 0, f = w ? xc / R : phi0, u = x - xc, v = y + R * w, c = Math.cos(f), s = Math.sin(f);
  return [u * c + v * s, -u * s + v * c - R * w];
}
const unbend = (d, f) => new THREE.Vector3(d.x * Math.cos(f) - d.y * Math.sin(f), d.x * Math.sin(f) + d.y * Math.cos(f), d.z);
// (pose: again on the same animal, with the head lower by drop; phi: the drape's turn at its ends, carried)
function poseCarcass(root, id, held, drop = 0, phi = 0) {
  const P = POSE[held ? 'held' : 'ground'], u = root.userData, Q = qOf(...P.basis), head0 = u.head0 ||= u.head?.position.clone();
  const pre = (d, f) => held && phi ? unbend(d, f).normalize() : d;
  root.quaternion.copy(Q); root.scale.setScalar(CARCASS_SIZE[id] || 0.8);
  u.body.quaternion.identity(); u.body.position.set(0, 0, 0); u.body.scale.set(1, 1, 1);
  for (const l of u.legs) {
    const front = l.hip.position.z > 0, up = held ? l.hip.position.x > 0 : l.hip.position.x < 0, f = front ? -phi : phi, [d0, d1] = P.leg(front, up).map(d => pre(d, f));
    aimPart(l.hip, l.knee.position, d0, Q);
    aimPart(l.knee, new THREE.Vector3(0, -1, front ? 0 : 0.25), d1, Q.clone().multiply(l.hip.quaternion));
  }
  if (u.head) {
    if (u.rig) {   // (the neck from its base, then the head at its tip)
      const r = u.rig, dir = pre(P.neck, -phi);
      if (drop) { dir.y -= drop / r.L; dir.normalize(); }
      u.neck.position.set(0, r.by, r.bz); u.neck.scale.set(1, 1, 1);
      aimPart(u.neck, new THREE.Vector3(0, 1, 0), dir, Q);
      u.head.position.set(0, r.by, r.bz).add(new THREE.Vector3(0, r.L, 0).applyQuaternion(u.neck.quaternion));
    } else if (drop) u.head.position.copy(head0).add(new THREE.Vector3(0, -drop, 0).applyQuaternion(Q.clone().invert()));
    faceTo(u.head, pre(P.nose, -phi), pre(P.top, -phi), Q);
  }
  if (u.tail) u.tail.rotation.set(held ? 0.4 : 0.9, 0, 0);
  root.updateMatrixWorld(true);
  return root;
}
// The animal posed. Carried, the drape measured on its body (the biggest of the body's own meshes) and the pose made
// again for it. On the ground, the head down to it (the neck lower, or the head of the short-necked ones): measured with
// the parts' boxes, one try more if it is still off
const _b = new THREE.Box3();
function posedCarcass(id, held) {
  const type = BULKY[id].prey, root = poseCarcass(animalModel(type, BULKY[id].female ? 'hind' : CARCASS_BREED[type]), id, held), u = root.userData;
  if (held) {
    let len = 0;
    for (const o of u.body.children) if (o.isMesh) { _b.setFromObject(o, true); len = Math.max(len, _b.max.x - _b.min.x); }
    u.phi = DRAPE.k * len / 2 / DRAPE.R;
    return poseCarcass(root, id, held, 0, u.phi);
  }
  if (!u.head) return root;
  const low = f => { let y = Infinity; root.traverse(o => { if (o.isMesh && f(isIn(o, u.head))) y = Math.min(y, _b.setFromObject(o, true).min.y); }); return y; };
  for (let k = 0, drop = 0; k < 2; k++) {
    const gap = low(h => h) - low(h => !h) - 0.01;
    if (gap < 0.02) break;
    drop += gap / (CARCASS_SIZE[id] || 0.8);
    poseCarcass(root, id, held, drop);
  }
  return root;
}
// The meshes of a posed animal in one list of triangles, in the final frame: positions, normals and colours
function bakeCarcass(root) {
  const out = [], nm = new THREE.Matrix3(), v = new THREE.Vector3();
  root.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = g.attributes.color, mc = o.material.color, idx = g.index;
    nm.getNormalMatrix(o.matrixWorld);
    // (the animals' meshes come unindexed, three corners per triangle: the same corners are joined again, about a sixth
    // of them. The corner, in whole numbers, by a hash; the same hash is checked)
    const P = [], N = [], C = [], I = [], box = new THREE.Box3(), seen = new Map(), at = [], K = [], q = new Int32Array(9);
    for (let i = 0; i < pos.count; i++) {
      const r = (col ? col.getX(i) : 1) * mc.r, gg = (col ? col.getY(i) : 1) * mc.g, b = (col ? col.getZ(i) : 1) * mc.b;
      q[0] = Math.round(pos.getX(i) * 1e4); q[1] = Math.round(pos.getY(i) * 1e4); q[2] = Math.round(pos.getZ(i) * 1e4);
      q[3] = Math.round(nor.getX(i) * 50); q[4] = Math.round(nor.getY(i) * 50); q[5] = Math.round(nor.getZ(i) * 50);
      q[6] = Math.round(r * 60); q[7] = Math.round(gg * 60); q[8] = Math.round(b * 60);
      let h = 0;
      for (let k = 0; k < 9; k++) h = Math.imul(h ^ q[k], 0x9e3779b1) >>> 0;
      let j, list = seen.get(h);
      if (list) for (const c of list) { let same = true; for (let k = 0; k < 9 && same; k++) same = K[c * 9 + k] === q[k]; if (same) { j = c; break; } }
      if (j === undefined) {
        j = P.length / 3;
        if (list) list.push(j); else seen.set(h, [j]);
        K.push(...q);
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z); box.expandByPoint(v);
        v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
        C.push(r, gg, b);
      }
      at.push(j);
    }
    if (idx) for (let i = 0; i < idx.count; i++) I.push(at[idx.getX(i)]); else for (let i = 0; i < pos.count; i++) I.push(at[i]);
    out.push({ P, N, C, I, box, body: o.parent === root.userData.body, leg: root.userData.legs.some(l => isIn(o, l.hip)) });
  });
  out.phi = root.userData.phi || 0;
  return out;
}
const isIn = (o, g) => { for (let q = o; q; q = q.parent) if (q === g) return true; return false; };
// Gutted (`<id>:gutted`, lying: quality.js): the belly open from the brisket to the groin, its normal away from the back
// (z+, lying): k 0..1 how much it is of the opening, and the lips round it
const CUT = { z: 0.87, dark: [0.06, 0.014, 0.011], flesh: [0.25, 0.06, 0.05], fat: [0.42, 0.27, 0.21], deep: 0.07 };
const ss = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
function carcassModel(m, id, held = false, gutted = false) {
  const parts = bakeCarcass(posedCarcass(id, held));
  // Where it goes: on the ground, standing on y = 0 and centred; carried, draped (bend) and its ends a little forward,
  // round the neck (z += WRAP x²), and the origin where it rests on the nape (HOLD.across): in the middle of it, the
  // front of its belly (so a fat one, the sheep, the pig, sits further back and does not go into the head) and its
  // lowest point there
  const all = new THREE.Box3(), trunk = new THREE.Box3();
  for (const p of parts) { all.union(p.box); if (p.body) trunk.union(p.box); }
  const c = (held ? trunk : all).getCenter(new THREE.Vector3()), dy = held ? -c.y : -all.min.y, WRAP = 0.3, phi = parts.phi, o = [0, 0, 0];
  const at = (p, i) => {
    let x = p.P[i] - c.x, y = p.P[i + 1] + dy, z = p.P[i + 2] - c.z, nx = p.N[i], ny = p.N[i + 1], nz = p.N[i + 2];
    if (held) {
      const f = Math.max(-phi, Math.min(phi, x / DRAPE.R));
      [nx, ny] = bend(nx, ny, f, 0); [x, y] = bend(x, y, phi);
      z += WRAP * x * x; nx -= 2 * WRAP * x * nz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    }
    return [x - o[0], y - o[1], z - o[2], nx, ny, nz];
  };
  if (held) {
    let y0 = Infinity, z0 = -Infinity;
    for (const p of parts) if (p.body) for (let i = 0; i < p.P.length; i += 3) { const [x, y, z] = at(p, i); if (Math.abs(x) < 0.1) { y0 = Math.min(y0, y); z0 = Math.max(z0, z); } }
    if (y0 < Infinity) o[1] = y0, o[2] = z0;
  }
  // (its trunk: the biggest of the body's own meshes)
  if (gutted) { let big = null; for (const p of parts) if (p.body && (!big || p.P.length > big.P.length)) big = p; if (big) big.trunk = true; }
  const B = m.B('carcass'), body = [], legs = [];
  B.col ||= new Array(B.pos.length).fill(1);
  let tipY = Infinity, tipZ = 0;
  for (const p of parts) {
    const off = B.pos.length / 3, box = new THREE.Box3();
    for (let i = 0; i < p.P.length; i += 3) {
      const [x, y, z, nx, ny, nz] = at(p, i);
      if (held && p.leg && z > 0 && y < tipY) { tipY = y; tipZ = z; }
      let r = p.C[i], gg = p.C[i + 1], b = p.C[i + 2], zz = z;
      if (gutted && p.body && p.trunk) {
        const u = (p.P[i] - p.box.min.x) / (p.box.max.x - p.box.min.x), jag = 0.02 * Math.sin(u * 23) + 0.012 * Math.sin(u * 47), along = ss(0.14, 0.24, u + jag * 0.5) * (1 - ss(0.74, 0.86, u + jag * 0.5));
        const open = along * ss(CUT.z + jag, CUT.z + 0.1 + jag, nz), lip = along * ss(CUT.z - 0.2 + jag, CUT.z + jag, nz) * (1 - open);
        if (lip > 0) { const f = Math.min(1, lip * 1.15), m2 = ss(0.35, 0.85, lip); r += (CUT.fat[0] + (CUT.flesh[0] - CUT.fat[0]) * m2 - r) * f; gg += (CUT.fat[1] + (CUT.flesh[1] - CUT.fat[1]) * m2 - gg) * f; b += (CUT.fat[2] + (CUT.flesh[2] - CUT.fat[2]) * m2 - b) * f; }
        if (open > 0) { r += (CUT.dark[0] - r) * open; gg += (CUT.dark[1] - gg) * open; b += (CUT.dark[2] - b) * open; zz -= CUT.deep * open; }
      }
      B.pos.push(x, y, zz); B.nor.push(nx, ny, nz); B.uv.push(0, 0); B.col.push(r, gg, b);
      box.expandByPoint(v3.set(x, y, z));
    }
    for (const i of p.I) B.idx.push(i + off);
    m.solids.push([box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]);
    if (held && !p.leg) for (let i = 0, n = Math.ceil(p.P.length / 3 / (p.body ? 500 : 40)); i < p.P.length; i += 3 * n) body.push(...at(p, i).slice(0, 3));   // (the neck and the head too: the sheep's, of wool, is thick)
    if (held && p.leg) for (let i = 0, n = Math.ceil(p.P.length / 3 / 40); i < p.P.length; i += 3 * n) { const q = at(p, i); if (q[2] > 0) legs.push(q[0], q[1], q[2]); }
  }
  // (carried, for the first person view, carry3d.js carriedView: where the hooves hang in front, the lowest of the legs,
  // and some points of the rest of it, to keep it out of sight, and of its legs in front, to keep them low)
  if (held) { m.tip = [tipY, tipZ]; m.trunk = body; m.legs = legs; }
}
const v3 = new THREE.Vector3();
// (the carried pose, made when there is time after the one on the ground: it is the next thing one does with it)
const later = f => (globalThis.requestIdleCallback ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(f, 500));
for (const id of Object.keys(BULKY)) if (BULKY[id].prey) BUILD[id] = (m, pose) => { carcassModel(m, id, pose === 'held', pose === 'gutted'); if (pose !== 'held') later(() => getModel(id + ':held')); };

// ---------- the wheelbarrow (carry-items.js BARROW; barrow.js) ----------
// An old wooden one: a tray of boards with flared sides and a sloping front over the wheel, on two shafts that run from
// the grips to the axle; one wheel of eight spokes with an iron tyre; two legs with a stretcher. Its measures are the
// logic's (BARROW): the origin in the middle of its footprint, on the ground, the wheel to +z and the grips to -z; parked,
// it rests on the wheel and the legs with the grips at GRIP_Y. What it carries goes in the tray, in the tray's own frame
// (TRAY: tipped a little, front up, so that pushed, with the grips lifted, it is nearly level): up to three big things
// (the logs along it, two side by side and one on top; the carcasses lying along it, one on another) and, with stacks
// in it ('f'), a heap of sacks under a tarp. Its solids are always those of the empty one (the logic, freeObject and
// fitFree, needs them not to change with what it carries), inside its footprint. One model per key, cached as any other
const BARROW0 = { ID: 'wheelbarrow', STACKS: 12, LOADS: 3, SLOW: 0.85, DEEP: 0.5, TURN: 3.0, LEN: 1.45, WIDTH: 0.62, WHEEL_Z: 0.55, WHEEL_R: 0.17, GRIP_Z: -0.725, GRIP_X: 0.27, GRIP_Y: 0.42, GRIP_AHEAD: 0.35, GRIP_H: 0.8 };
// (the logic's measures, or these same ones until carry-items.js has them)
export const barrowSize = () => CARRY.BARROW || BARROW0;
// What a model key says ('wheelbarrow', 'wheelbarrow:log,carcass_deer', 'wheelbarrow:log:f', 'wheelbarrow::f'): the big
// things (only those of BULKY, at most three, sorted) and whether there are stacks in it. Whatever comes from the network
// gives one of the keys this game makes (so a bad one cannot fill the cache)
export function barrowOf(key) {
  const [, a = '', b = ''] = String(key || '').split(':');
  const ids = a.split(',').filter(id => BULKY[id]).slice(0, 3).sort();
  return { ids, full: b === 'f' };
}
export const barrowName = key => { const { ids, full } = barrowOf(key); return 'wheelbarrow' + (ids.length || full ? ':' + ids.join(',') : '') + (full ? ':f' : ''); };
// The tray: its floor (x ±HW, z from Z0 to Z1, BOARD thick), the sides H high, flared out by FLARE, the back leaning back
// by BACK and the front leaning forward, FRONT from the ground; tipped up at the front by TIP and placed with the back of
// its floor on the shafts (its floor's middle at z = AT)
export const TRAY = { HW: 0.22, Z0: -0.34, Z1: 0.3, BOARD: 0.025, H: 0.24, T: 0.022, FLARE: 0.25, BACK: 0.24, FRONT: 0.96, TIP: 0.07, AT: -0.04 };
const AXLE_X = 0.075;   // (the shafts at the axle, either side of the hub)
// Where a shaft's middle line is at z (x, y), from the grip end to the axle
function shaftAt(S, z) { const s = (z - S.GRIP_Z) / (S.WHEEL_Z - S.GRIP_Z); return [S.GRIP_X + (AXLE_X - S.GRIP_X) * s, S.GRIP_Y + (S.WHEEL_R - S.GRIP_Y) * s]; }
// The tray's frame in the model's: its origin under the middle of its floor, tipped by TIP; the back of its floor on the shafts
function trayFrame(S) {
  const t = TRAY, back = shaftAt(S, t.AT + t.Z0)[1] + 0.026, y = back - t.Z0 * Math.sin(t.TIP);
  return new THREE.Matrix4().makeRotationX(-t.TIP).setPosition(0, y, t.AT);
}
// (the tray's floor at a z of the model, its height there: for the bearers)
function trayFloorY(S, F, z) { const v = new THREE.Vector3(0, 0, (z - TRAY.AT) / Math.cos(TRAY.TIP)).applyMatrix4(F); return v.y; }

// A builder's triangles, moved by m4, into another builder (with their colours, if they have them: the carcasses)
const NM3 = new THREE.Matrix3(), PV = new THREE.Vector3();
function addBuilder(dst, src, m4) {
  const off = dst.pos.length / 3, n = src.pos.length / 3;
  NM3.getNormalMatrix(m4);
  if (src.col && !dst.col) dst.col = new Array(off * 3).fill(1);
  for (let i = 0; i < n * 3; i += 3) {
    PV.set(src.pos[i], src.pos[i + 1], src.pos[i + 2]).applyMatrix4(m4); dst.pos.push(PV.x, PV.y, PV.z);
    PV.set(src.nor[i], src.nor[i + 1], src.nor[i + 2]).applyMatrix3(NM3).normalize(); dst.nor.push(PV.x, PV.y, PV.z);
  }
  for (let i = 0; i < src.uv.length; i++) dst.uv.push(src.uv[i]);
  if (dst.col) { if (src.col) for (let i = 0; i < src.col.length; i++) dst.col.push(src.col[i]); else dst.pushCol(n); }
  for (let i = 0; i < src.idx.length; i++) dst.idx.push(src.idx[i] + off);
}
// Every part of a model into this one, moved by m4 (its solids are not added)
function addModel(m, src, m4) { for (const [key, B] of src.parts) addBuilder(m.B(key), B, m4); }
const M4 = (p, r = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
// The frame of a piece that runs from p0 to p1: its z along it, its x across as square to hint as it can be
function along(p0, p1, hint = [0, 1, 0]) {
  const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1), z = b.clone().sub(a), L = z.length();
  z.normalize();
  const x = new THREE.Vector3().crossVectors(new THREE.Vector3(...hint), z).normalize(), y = new THREE.Vector3().crossVectors(z, x);
  return { m4: new THREE.Matrix4().makeBasis(x, y, z).setPosition(a.add(b).multiplyScalar(0.5)), L };
}
// A beam of w × h from p0 to p1, its edges worn, the grain along it
function beam(m, key, p0, p1, w, h, hint, frame) {
  const { m4, L } = along(p0, p1, hint), b = new Builder();
  b.roundBox(-w / 2, -h / 2, -L / 2, w / 2, h / 2, L / 2, Math.min(0.006, w * 0.3, h * 0.3), { s: 0.5 });
  addBuilder(m.B(key), b, frame ? frame.clone().multiply(m4) : m4);
}
// A round stick of radius r from p0 to p1
function stick(m, key, p0, p1, r, seg = 8, frame) {
  const { m4, L } = along(p0, p1, Math.abs(p1[1] - p0[1]) > 0.9 * Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) ? [0, 0, 1] : [0, 1, 0]);
  const g = new THREE.CylinderGeometry(r, r, L, seg, 1); g.rotateX(Math.PI / 2);
  m.B(key).addGeometry(g, frame ? frame.clone().multiply(m4) : m4); g.dispose();
}
// A board cut to a four-sided outline (in its own plane: u across, v up it), T thick, put with the frame of basis (u, v,
// and its thickness along u × v) at o. The wood's grain repeats every half metre, as in the boxes
function board(m, key, pts, u, v, o, frame, T = TRAY.T) {
  const sh = new THREE.Shape(); sh.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) sh.lineTo(...pts[i]); sh.lineTo(...pts[0]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: T - 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, 0.003);   // (with its bevel, from 0 to T)
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 2);
  const U = new THREE.Vector3(...u).normalize(), V = new THREE.Vector3(...v).normalize(), W = new THREE.Vector3().crossVectors(U, V);
  m.B(key).addGeometry(g, frame.clone().multiply(new THREE.Matrix4().makeBasis(U, V, W).setPosition(...o))); g.dispose();
}

function barrowBody(m, S) {
  const R = S.WHEEL_R, WZ = S.WHEEL_Z, t = TRAY, F = trayFrame(S);
  // The shafts: square, from the grips to past the axle, the grips rounded
  for (const sd of [-1, 1]) {
    const g0 = [sd * S.GRIP_X, S.GRIP_Y, S.GRIP_Z], a = [sd * AXLE_X, R, WZ], d = [a[0] - g0[0], a[1] - g0[1], a[2] - g0[2]], L = Math.hypot(...d), u = d.map(x => x / L);
    const at = (p, k) => p.map((x, i) => x + u[i] * k);
    stick(m, 'dark', at(g0, 0.004), at(g0, 0.16), 0.019, 10);
    beam(m, 'dark', at(g0, 0.15), at(a, 0.07), 0.042, 0.052);
    // (the legs, from under the shaft to the ground, a little splayed, with an iron shoe; and an iron plate where the axle goes through)
    const z = -0.31, [x, y] = shaftAt(S, z);
    beam(m, 'dark', [sd * x, y - 0.012, z], [sd * (x + 0.035), 0.02, z - 0.025], 0.04, 0.042, [0, 0, 1]);
    m.B('iron').roundBox(sd * (x + 0.035) - 0.024, 0, z - 0.049, sd * (x + 0.035) + 0.024, 0.025, z - 0.001, 0.004);
    m.B('iron').roundBox(sd * AXLE_X - 0.024, R - 0.035, WZ - 0.04, sd * AXLE_X + 0.024, R + 0.035, WZ + 0.04, 0.004);
  }
  { const z = -0.32, [x] = shaftAt(S, z); stick(m, 'dark', [-(x + 0.03), 0.14, z - 0.02], [x + 0.03, 0.14, z - 0.02], 0.013); }
  // The wheel: hub, eight spokes, the wooden rim and the iron tyre round it, on an iron axle
  { const W = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, R, WZ), sc = (k) => W.clone().multiply(new THREE.Matrix4().makeScale(1, 1, k));
    const tyre = new THREE.TorusGeometry(R - 0.013, 0.013, 6, 32), rim = new THREE.TorusGeometry(R - 0.036, 0.019, 6, 28);
    m.B('iron').addGeometry(tyre, sc(1.9)); m.B('dark').addGeometry(rim, sc(1.15)); tyre.dispose(); rim.dispose();
    stick(m, 'dark', [-0.05, R, WZ], [0.05, R, WZ], 0.04, 12);
    stick(m, 'iron', [-AXLE_X - 0.03, R, WZ], [AXLE_X + 0.03, R, WZ], 0.012, 6);
    for (let i = 0; i < 8; i++) { const q = (i / 8) * Math.PI * 2 + 0.2, c = Math.cos(q), s = Math.sin(q); stick(m, 'dark', [0, R + s * 0.035, WZ + c * 0.035], [0, R + s * (R - 0.045), WZ + c * (R - 0.045)], 0.0095, 6); }
  }
  // The bearers: cross pieces on the shafts that hold the floor of the tray
  for (const z of [t.AT + t.Z0 + 0.05, t.AT - 0.02, t.AT + t.Z1 - 0.06]) {
    const [x, y] = shaftAt(S, z), top = trayFloorY(S, F, z);
    m.B('dark').roundBox(-x - 0.035, y + 0.015, z - 0.025, x + 0.035, top + 0.004, z + 0.025, 0.006, { s: 0.5 });
  }
  // The tray: three boards for its floor, the two sides (wider at the top and longer forward, where the front leans out),
  // the back and the front; the sides capped along their top and held by iron straps
  const H = t.H, out = Math.tan(t.FLARE) * H, hw = t.HW, zf = t.Z1 + H / Math.tan(t.FRONT), zb = t.Z0 - H * Math.tan(t.BACK);
  for (const x of [-0.149, 0, 0.149]) { const b = new Builder(); b.roundBox(x - 0.071, 0, t.Z0, x + 0.071, t.BOARD, t.Z1, 0.004, { s: 0.5 }); addBuilder(m.B('wood'), b, F); }
  for (const sd of [-1, 1]) {
    const u = [0, 0, 1], v = [sd * Math.sin(t.FLARE), Math.cos(t.FLARE), 0], L = H / Math.cos(t.FLARE);
    // (its thickness goes along u × v: inwards on the right side, outwards on the left; so it starts at its outer face or its inner one)
    board(m, 'wood', [[t.Z0 - 0.022, 0], [t.Z1 + 0.024, 0], [zf + 0.026, L], [zb - 0.02, L]], u, v, [sd > 0 ? hw + t.T : -hw, 0, 0], F);
    const top = [sd * (hw + out + t.T * 0.5), H + 0.006];
    beam(m, 'dark', [top[0], top[1], zb - 0.02], [top[0], top[1], zf + 0.03], 0.034, 0.02, [0, 1, 0], F);
    for (const z of [t.Z0 + 0.06, t.Z1 - 0.02]) beam(m, 'iron', [sd * (hw + t.T + 0.002), 0.01, z], [sd * (hw + t.T + out + 0.002), H - 0.004, z], 0.005, 0.03, [0, 0, 1], F);
  }
  { const L = H / Math.cos(t.BACK); board(m, 'wood', [[-hw, 0], [hw, 0], [hw + out, L], [-hw - out, L]], [1, 0, 0], [0, Math.cos(t.BACK), -Math.sin(t.BACK)], [0, 0, t.Z0 - t.T], F); }
  { const L = H / Math.sin(t.FRONT); board(m, 'wood', [[-hw, 0], [hw, 0], [hw + out, L], [-hw - out, L]], [1, 0, 0], [0, Math.sin(t.FRONT), Math.cos(t.FRONT)], [0, 0, t.Z1], F); }
  return F;
}
// The heap of sacks under a tarp, h high, on the floor of the tray (F): the tarp over them, lumpy, a strap across it and
// the corner of a sack showing at the back
function barrowSacks(m, F, h) {
  const t = TRAY, rx = t.HW - 0.01, rz = (t.Z1 - t.Z0) / 2 - 0.01, cz = (t.Z0 + t.Z1) / 2, y0 = t.BOARD;
  const g = new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.07 * Math.sin(x * 9 + z * 5) * Math.sin(z * 7 - x * 3) * y;
    p.setXYZ(i, x * rx * (1 + 0.12 * y), y0 + y * h * k, cz + z * rz * (1 + 0.12 * y));   // (fuller at the top: it fills the flared tray)
  }
  g.computeVertexNormals();
  m.B('tarp').addGeometry(g, F); g.dispose();
  const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * (rx + 0.008) * (1 + 0.12 * Math.sin(a)), y0 + Math.sin(a) * h + 0.008, cz)); }
  const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.008, 5); m.B('dark').addGeometry(rope, F); rope.dispose();   // (a dark strap: one draw call fewer)
  const sack = new THREE.SphereGeometry(1, 10, 7); m.B('tarp').addGeometry(sack, F.clone().multiply(M4([rx * 0.55, y0 + h * 0.55, t.Z0 + 0.1], [0.3, 0.4, 0.2], [0.08, Math.max(0.06, h * 0.55), 0.07]))); sack.dispose();
}
// (how big a thing lies: the box round its model's solids)
function lieBox(id) { const m = getModel(id), b = new THREE.Box3(); for (const s of m?.solids || []) { b.expandByPoint(PV.set(s[0], s[1], s[2])); b.expandByPoint(PV.set(s[3], s[4], s[5])); } return b; }
// What it carries, in the tray (F): the logs along it (thinner than on the ground: 0.7 of their length, so they fit
// between the front and the back), two side by side and the third on them; then the carcasses on them, lying across
// it on their side as on the ground (a little smaller), their legs towards the wheel, over the sloping front, and never
// lower than the top of the sides (they are longer than the tray is wide: their head and rump lie over the sides); the
// next one on it, turned round (its legs to the grips)
export const LOAD_IN = { log: { len: 0.68, thick: 0.85, side: 0.088 }, carcass: { k: 0.74, rise: 0.62 } };
function barrowLoads(m, F, ids, y) {
  const logs = ids.filter(id => id === 'log'), meat = ids.filter(id => id !== 'log'), L = LOAD_IN.log, cz = (TRAY.Z0 + TRAY.Z1) / 2;   // (the strongbox lies as the carcasses do)
  if (logs.length) {
    const at = logs.length === 1 ? [[0, y, cz]] : [[-L.side, y, cz - 0.01], [L.side, y, cz + 0.01]];
    if (logs.length === 3) at.push([0, y + 0.135, cz]);
    for (const p of at) addModel(m, getModel('log'), F.clone().multiply(M4(p, [0, Math.PI / 2, 0], [L.len, L.thick, L.thick])));
    y += logs.length === 3 ? 0.27 : 2 * LOG.r * L.thick - 0.01;
  }
  const C = LOAD_IN.carcass;
  y = Math.max(y, TRAY.H + 0.02);   // (longer than the tray is wide: across its top, its head and its rump over the sides)
  meat.forEach((id, i) => {
    const b = lieBox(id);
    addModel(m, getModel(id), F.clone().multiply(M4([0, y - 0.01, cz + (i % 2 ? 0.05 : -0.05)], [0, i % 2 ? Math.PI : 0, 0], C.k)));
    y += (b.max.y - b.min.y) * C.k * C.rise;
  });
}
BUILD.wheelbarrow = (m, a, b) => {
  // (loaded, the empty one's parts copied: made once)
  const S = barrowSize(), { ids, full } = barrowOf(`wheelbarrow:${a || ''}:${b || ''}`), loaded = ids.length || full;
  const F = loaded ? trayFrame(S) : barrowBody(m, S);
  if (loaded) addModel(m, getModel('wheelbarrow'), new THREE.Matrix4());
  let y = TRAY.BOARD;
  if (full) { barrowSacks(m, F, ids.length ? 0.09 : 0.2); y += ids.length ? 0.06 : 0; }
  if (ids.length) barrowLoads(m, F, ids, y);
  // (the solids, always the empty one's, inside the footprint: the tray, the grips, the legs, the shafts under the front and the wheel)
  const hx = S.WIDTH / 2, gz = S.GRIP_Z, [lx] = shaftAt(S, -0.31);
  m.solids = [[-hx, 0.24, -0.42, hx, 0.7, 0.47], [-S.GRIP_X - 0.02, 0.33, gz, S.GRIP_X + 0.02, 0.47, -0.42], [-lx - 0.06, 0, -0.37, lx + 0.06, 0.36, -0.28],
    [-0.14, 0.15, 0.3, 0.14, 0.3, 0.6], [-0.06, 0, 0.38, 0.06, 2 * S.WHEEL_R, Math.min(S.LEN / 2, S.WHEEL_Z + S.WHEEL_R)]];
};

// ---------- the horse cart (carry-items.js CART; cart.js, Plan R4-5) ----------
// A two-wheeled farm cart of the north, a «carro de varas»: a bed of boards on a frame of two beams that run on forward
// into the shafts, three stakes a side with two planks between them and a rail on top, a tailboard, a low front board and
// a bench across the front with a footboard; the frame rests on a wooden axle-tree over the iron axle, and the two big
// wheels, ten spokes each, have a wooden felloe and an iron tyre. The shafts bend up and in to the horse's shoulders, with
// an iron ferrule at each tip and the leather loops where the harness holds them, at the horse's middle. Its measures are
// the logic's (CART): the origin on the ground under the middle of the axle, the shafts to +z. Keys (carry-items.js
// cartKey): 'cart:<ids>:<f>:d' is the body alone, level, without its wheels (what is driven: cart3d.js turns the wheels);
// 'cart:<ids>:<f>:h' is parked with its horse (level, with its wheels); 'cart' or 'cart:<ids>:<f>:' unhitched, tipped
// forward round the axle until its shafts' tips rest on the ground. What it carries lies on the bed behind the bench: the
// logs along it, the carcasses and the strongbox on them, and a heap of sacks under a tarp when there are stacks in it.
// Its solids are always the bed and the wheels (cart.js parks it with them; the shafts are not in them)
const CART0 = { ID: 'cart', STACKS: 24, LOADS: 4, HITCH: 2.15, WHEEL_R: 0.46, TRACK: 0.62, HUB: 0.73, BED_X: 0.52, BED_Z0: -0.98, BED_Z1: 0.84, BED_Y: 0.6, BED_H: 0.3, SEAT_Z: 0.56, SEAT_Y: 0.98, SEAT_X: 0.27, SHAFT_X0: 0.46, SHAFT_X1: 0.34, SHAFT_Z: 2.78, SHAFT_Y: 0.86 };
export const cartSize = () => CARRY.CART || CART0;
// What a key says: its big things (BULKY, at most four, sorted), stacks in it, and its state ('', 'h' or 'd')
export function cartOf(key) {
  const [, a = '', b = '', c = ''] = String(key || '').split(':');
  return { ids: a.split(',').filter(id => BULKY[id]).slice(0, 4).sort(), full: b === 'f', state: c === 'h' || c === 'd' ? c : '' };
}
export const cartName = (key, state) => { const { ids, full } = cartOf(key); return `cart:${ids.join(',')}:${full ? 'f' : ''}:${state}`; };
const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
function cartBody(m, S) {
  const R = S.WHEEL_R, Y = S.BED_Y, X = S.BED_X, Z0 = S.BED_Z0, Z1 = S.BED_Z1, yb = Y - 0.075, rb = (k, ...a) => m.B(k).roundBox(...a, 0.006, { s: 0.5 });
  // The iron axle through the hubs, and the axle-tree over it that the frame rests on, with a block under each beam
  stick(m, 'iron', [-S.TRACK - 0.13, R, 0], [S.TRACK + 0.13, R, 0], 0.024, 6);
  beam(m, 'dark', [-S.TRACK + 0.11, R + 0.055, 0], [S.TRACK - 0.11, R + 0.055, 0], 0.1, 0.09, [0, 1, 0]);
  for (const sd of [-1, 1]) {
    const x0 = sd * S.SHAFT_X0;
    rb('dark', x0 - 0.04, R + 0.1, -0.07, x0 + 0.04, yb - 0.04, 0.07);
    // The frame's beam, and on from its front the shaft: up and in, in two runs (a gentle bend), to the tip at the shoulder
    beam(m, 'dark', [x0, yb, Z0], [x0, yb, Z1 + 0.05], 0.07, 0.09);
    const a = [x0, yb, Z1 + 0.03], b = [sd * (S.SHAFT_X0 * 0.62 + S.SHAFT_X1 * 0.38), (yb + S.SHAFT_Y) / 2 + 0.05, 1.7], c = [sd * S.SHAFT_X1, S.SHAFT_Y, S.SHAFT_Z];
    beam(m, 'dark', a, b, 0.062, 0.078); beam(m, 'dark', b, c, 0.052, 0.064);
    stick(m, 'iron', lerp3(b, c, 0.965), lerp3(b, c, 1.012), 0.036, 8);    // (the ferrule)
    // (where the harness holds it, at the horse's middle: the leather loop of the tug, and an iron stop before it)
    const tug = lerp3(b, c, (S.HITCH - 1.7) / (S.SHAFT_Z - 1.7)), stop = lerp3(b, c, (S.HITCH - 0.12 - 1.7) / (S.SHAFT_Z - 1.7));
    m.B('leatherD').roundBox(tug[0] - 0.045, tug[1] - 0.075, tug[2] - 0.055, tug[0] + 0.045, tug[1] + 0.05, tug[2] + 0.055, 0.012, { s: 0.5 });
    stick(m, 'iron', [stop[0] - sd * 0.05, stop[1], stop[2]], [stop[0] + sd * 0.012, stop[1] + 0.01, stop[2]], 0.012, 5);
    // (the side's three stakes, two planks and its rail, leaning out a little; an iron strap on each stake)
    const xo = sd * (X + 0.02);
    for (const z of [Z0 + 0.05, -0.07, Z1 - 0.05]) { rb('dark', xo - 0.03, Y - 0.12, z - 0.032, xo + 0.03, Y + S.BED_H + 0.05, z + 0.032); rb('iron', xo - 0.034, Y - 0.1, z - 0.036, xo + 0.034, Y - 0.04, z + 0.036); }
    for (const [y0, y1] of [[Y + 0.015, Y + 0.14], [Y + 0.155, Y + S.BED_H - 0.02]]) rb('wood', sd > 0 ? X : -X - 0.028, y0, Z0 + 0.01, sd > 0 ? X + 0.028 : -X, y1, Z1 - 0.01);
    rb('dark', xo - 0.035, Y + S.BED_H - 0.02, Z0 - 0.02, xo + 0.035, Y + S.BED_H + 0.015, Z1 + 0.02);
    // (the bench's upright on this side)
    rb('dark', sd * (X - 0.08) - 0.035, Y, S.SEAT_Z - 0.045, sd * (X - 0.08) + 0.035, S.SEAT_Y - 0.045, S.SEAT_Z + 0.045);
  }
  // The bearers under the floor, and the bar across the shafts in front of the bed
  for (const z of [Z0 + 0.07, -0.42, 0.28, Z1 - 0.07]) rb('dark', -S.SHAFT_X0 - 0.05, Y - 0.105, z - 0.035, S.SHAFT_X0 + 0.05, Y - 0.03, z + 0.035);
  beam(m, 'dark', [-S.SHAFT_X0 + 0.01, yb + 0.03, Z1 + 0.26], [S.SHAFT_X0 - 0.01, yb + 0.03, Z1 + 0.26], 0.06, 0.06, [0, 1, 0]);
  // The floor: five boards along it, a finger's gap between them
  for (let i = 0; i < 5; i++) { const w = (2 * X) / 5, x0 = -X + i * w; m.B('wood').roundBox(x0 + 0.005, Y - 0.03, Z0, x0 + w - 0.005, Y, Z1, 0.004, { s: 0.5 }); }
  // The tailboard (two planks, with its iron straps) and the low front board
  rb('wood', -X, Y, Z0 - 0.035, X, Y + 0.12, Z0 - 0.005); rb('wood', -X, Y + 0.13, Z0 - 0.035, X, Y + S.BED_H - 0.03, Z0 - 0.005);
  for (const x of [-X * 0.6, X * 0.6]) rb('iron', x - 0.02, Y + 0.02, Z0 - 0.042, x + 0.02, Y + S.BED_H - 0.04, Z0 - 0.03);
  rb('wood', -X, Y, Z1 + 0.005, X, Y + 0.16, Z1 + 0.035);
  // The bench, a thick plank across, and the footboard sloping down in front of it
  m.B('light').roundBox(-X - 0.03, S.SEAT_Y - 0.05, S.SEAT_Z - 0.15, X + 0.03, S.SEAT_Y, S.SEAT_Z + 0.13, 0.012, { s: 0.5 });
  { const g = new THREE.BoxGeometry(0.86, 0.026, 0.34); m.B('wood').addGeometry(g, M4([0, Y - 0.035, Z1 + 0.19], [0.42, 0, 0])); g.dispose(); }
}
// The heap of sacks under a tarp at the back of the bed (h high), and the corner of a sack showing
function cartSacks(m, S, h) {
  const rx = S.BED_X - 0.05, rz = 0.4, cz = -0.52, y0 = S.BED_Y, F = new THREE.Matrix4();
  const g = new THREE.SphereGeometry(1, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.08 * Math.sin(x * 9 + z * 5) * Math.sin(z * 7 - x * 3) * y;
    p.setXYZ(i, x * rx * (1 + 0.1 * y), y0 + y * h * k, cz + z * rz * (1 + 0.1 * y));
  }
  g.computeVertexNormals();
  m.B('tarp').addGeometry(g, F); g.dispose();
  for (const zz of [-0.25, 0.25]) {
    const pts = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * (rx + 0.01) * (1 + 0.1 * Math.sin(a)), y0 + Math.sin(a) * h + 0.008, cz + zz)); }
    const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.009, 5); m.B('rope').addGeometry(rope, F); rope.dispose();
  }
  const sack = new THREE.SphereGeometry(1, 10, 7); m.B('tarp').addGeometry(sack, M4([rx * 0.5, y0 + h * 0.5, cz - rz + 0.1], [0.3, 0.4, 0.2], [0.13, Math.max(0.08, h * 0.5), 0.1])); sack.dispose();
}
// What it carries, on the bed (from y): the logs along it, side by side and one on two; then the carcasses and the
// strongbox along it on them, two side by side, the next pair on those
function cartLoads(m, S, ids, y) {
  const logs = ids.filter(id => id === 'log'), meat = ids.filter(id => id !== 'log'), cz = -0.3, Ls = 1.38;
  const rows = { 1: [[0, 0]], 2: [[-0.105, 0], [0.105, 0]], 3: [[-0.2, 0], [0, 0], [0.2, 0]], 4: [[-0.2, 0], [0, 0], [0.2, 0], [-0.1, 1]] }[logs.length] || [];
  for (const [x, up] of rows) addModel(m, getModel('log'), M4([x, y + up * 0.172, cz + (x * 0.3)], [0, Math.PI / 2, 0], [Ls, 1, 1]));
  if (logs.length) y += (logs.length === 4 ? 0.36 : 0.19) - 0.01;
  meat.forEach((id, i) => {
    const b = lieBox(id), k = id === 'strongbox' ? 1 : 0.86, x = meat.length > 1 ? (i % 2 ? 0.25 : -0.25) : 0, lvl = Math.floor(i / 2);
    const h = (b.max.y - b.min.y) * k * 0.72;
    addModel(m, getModel(id), M4([x, y + lvl * h, cz + (i % 2 ? 0.06 : -0.06)], [0, id === 'strongbox' ? 0 : (i % 2 ? -Math.PI / 2 : Math.PI / 2), 0], k));
  });
}
BUILD.cart = (m, a = '', b = '', c = '') => {
  const S = cartSize(), { ids, full, state } = cartOf(`cart:${a || ''}:${b || ''}:${c || ''}`);
  if (state === 'd') {
    // (the body alone, level; loaded, the empty body's parts copied: made once)
    if (ids.length || full) addModel(m, getModel('cart:::d'), new THREE.Matrix4()); else cartBody(m, S);
    let y = S.BED_Y;
    if (full) { cartSacks(m, S, ids.length ? 0.13 : 0.3); y += ids.length ? 0.1 : 0; }
    if (ids.length) cartLoads(m, S, ids, y);
  } else {
    // (parked: its body, level with its horse in the shafts, or tipped onto the tips of its shafts; and its two wheels)
    const T = state === 'h' ? new THREE.Matrix4() : new THREE.Matrix4().makeTranslation(0, S.WHEEL_R, 0).multiply(new THREE.Matrix4().makeRotationX(CARRY.CART_TILT ?? 0.308)).multiply(new THREE.Matrix4().makeTranslation(0, -S.WHEEL_R, 0));
    addModel(m, getModel(cartName(`cart:${ids.join(',')}:${full ? 'f' : ''}`, 'd')), T);
    for (const sd of [-1, 1]) addModel(m, getModel('cart_wheel'), M4([sd * S.TRACK, S.WHEEL_R, 0]));
  }
  m.solids = [[-S.HUB, 0, S.BED_Z0, S.HUB, S.BED_Y + S.BED_H, S.BED_Z1]];
};
// The stagecoach a player builds (B › Outside, items.js stagecoach): the one that drives between the village and the hamlets
// (coach.js), parked and unhitched, its pole down on the ground. The same parts (coachgeo.js), with their colours per vertex
BUILD.stagecoach = m => {
  const S = coachGeos(), B = m.B('carcass'), I = new THREE.Matrix4();
  vcolInto(B, S.body, I); vcolInto(B, S.rest, I);
  for (const [z, r, geo] of [[COACH.REAR_Z, COACH.REAR_R, S.rear], [COACH.FRONT_Z, COACH.FRONT_R, S.front]]) for (const s of [-1, 1]) vcolInto(B, geo, M4([s * COACH.TRACK, r, z]));
  m.B('glass').addGeometry(S.glass, I);
  m.solids = [[-COACH.TRACK - 0.1, 0, -1.7, COACH.TRACK + 0.1, 2.75, 2.15], [-0.08, 0, 2.15, 0.08, 0.6, 3.76]];
};
// A geometry with its colours per vertex into a part of a model, moved by m4
function vcolInto(B, geo, m4) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, off = B.pos.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m4), v = new THREE.Vector3();
  B.col ||= new Array(B.pos.length).fill(1);
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m4); B.pos.push(v.x, v.y, v.z);
    v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); B.nor.push(v.x, v.y, v.z);
    B.uv.push(0, 0); B.col.push(C.getX(i), C.getY(i), C.getZ(i));
  }
  if (geo.index) for (let i = 0; i < geo.index.count; i++) B.idx.push(geo.index.getX(i) + off);
  else for (let i = 0; i < P.count; i++) B.idx.push(i + off);
}
// A wheel, its hub at the origin, turning round x: the iron tyre on a wooden felloe, ten spokes, the hub with its two
// iron bands and the linchpin's cap
BUILD.cart_wheel = m => {
  const R = cartSize().WHEEL_R, Y = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  const tyre = new THREE.TorusGeometry(R - 0.014, 0.015, 4, 30), rim = new THREE.TorusGeometry(R - 0.048, 0.03, 4, 22);
  m.B('iron').addGeometry(tyre, Y.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 2.3))); m.B('dark').addGeometry(rim, Y.clone().multiply(new THREE.Matrix4().makeScale(1, 1, 1.35)));
  tyre.dispose(); rim.dispose();
  stick(m, 'dark', [-0.11, 0, 0], [0.11, 0, 0], 0.075, 10);
  for (const x of [-0.085, 0.085]) stick(m, 'iron', [x - 0.012, 0, 0], [x + 0.012, 0, 0], 0.082, 10);
  stick(m, 'iron', [-0.15, 0, 0], [0.15, 0, 0], 0.032, 6);
  for (let i = 0; i < 10; i++) { const q = (i / 10) * Math.PI * 2 + 0.15, c = Math.cos(q), s = Math.sin(q); stick(m, 'dark', [0, s * 0.07, c * 0.07], [0, s * (R - 0.07), c * (R - 0.07)], 0.016, 5); }
  m.solids = [[-0.075, -R, -R, 0.075, R, R]];
};

// The hanging one (origin on the floor, hung from the ceiling, with its light)
BUILD.candelabro = m => chandelier(m, WALL_H).light(0, WALL_H - 0.6, 0, { color: '#ffd08a', intensity: 4.5, range: 11, halo: 0 });   // (no halo: its candles carry it)

// ---------- the bath (Plan E §5.4) ----------
// The foam over the water while someone bathes (actors.js shows it with the bather, so another player's bath shows too):
// a soft sheet a little smaller than the inside of the tub, around the body, with a few heaps of bubbles. Its origin is at
// the water level, under the bather's hip, and it reaches forward over the legs (+z). One shared geometry and material,
// made the first time (vertex colours, as most models: a program the game already has)
let FOAM = null;
export function bathFoam() {
  if (!FOAM) {
    const parts = [], white = '#f3f0e8', shade = '#dcd8ce';
    const sheet = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
    sheet.scale(TUB.x - TUB.t - 0.035, 1, 0.6).translate(0, 0.004, 0.32);
    parts.push(paintGeo(sheet, white));
    let q = 1234567;
    const rnd = () => ((q = (Math.imul(q, 1103515245) + 12345) >>> 0) / 4294967296);
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()), r = 0.03 + rnd() * 0.05;
      const bx = Math.cos(a) * rr * (TUB.x - TUB.t - 0.09), bz = 0.32 + Math.sin(a) * rr * 0.5;
      const b = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(r, r * 0.6, r).translate(bx, 0, bz);
      parts.push(paintGeo(b, i % 3 ? white : shade));
    }
    let n = 0;
    for (const g of parts) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [];
    let o = 0;
    for (const g of parts) {
      pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
      for (const k of g.index.array) idx.push(k + o);
      o += g.attributes.position.count; g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeBoundingSphere();
    FOAM = { geo, mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }) };
  }
  const m = new THREE.Mesh(FOAM.geo, FOAM.mat);
  m.receiveShadow = true; m.userData.shared = true;   // (never disposed with the person: shared by every bath)
  return m;
}
function paintGeo(g, c) {
  const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
