// Motor vehicles' models (ROADMAP Phase 1): light glTF files in assets/vehicles/, built by script in Blender (tools/blender/
// offroad.py, hatch.py), with their moving parts as separate nodes (PLAN-coche-interior T1). Nothing here runs at start: GLTFLoader
// (three/addons: the same three 0.160 on jsDelivr, index.html's importmap) and each file are fetched the first time a vehicle
// of that kind is near (vehicleNear), once; the world server never asks unless it draws one. The frame is the game's: +Y up,
// facing +Z, the origin on the ground halfway between the axles; the wheels roll round their local X and the front ones steer
// round Y.
//   - Baked once per kind when it loads (bake): each node's opaque parts become ONE mesh with its colours per vertex and a
//     'metal' attribute, drawn with kit3d.js's shared material (KIT_MAT: no program of its own) inside, and the outer parts with
//     CAR_MAT (its glossy paint while there are reflections, matte as KIT_MAT without; and its mud); its glass stays as it is (the
//     game's glass); the body's cabin (seats, dash, dials) is a mesh apart that casts no shadow; every lamp is one mesh (lights)
//     with its function per vertex (FN), drawn with LIGHTS_MAT: each copy has its own clone of it whose only difference is a
//     mask of the lamps lit (setLights: a uniform, no new program; the program is compiled when the file loads, warmVehicle).
//     The dials' faces are one more such mesh (its function 'dial': backlit at night) inside the cabin.
//     So a near vehicle is ~29 draw calls (~25 farther than INNER_NEAR, where the dials, their needles and the glovebox's lid
//     hide), and farther than FAR_LOD it is one merged shape (body, glass, lamps: no moving parts) and its four wheels.
//   - The moving parts (MOVES: doors, tailgate, bonnet, windows, glovebox, wipers, needles) open with setOpen(g, name, 0..1),
//     each round its pivot in the model's frame; dents are pushed into each part once in its resting pose (dentVehicle), so
//     they stay on a door as it opens and opening recomputes nothing.
//   - Mud and dust (setVehicleMud: the record's mu and mw, vehicles.js): how muddy each vertex of the outer parts can get is baked
//     with them (the attribute 'mud', mudMask: the sills, the bumpers, the lower doors, the underside, the back it throws up and
//     the whole of the wheels); how muddy it is now and how wet that mud still is (mud.js) are two uniforms of the copy's own
//     clone of the paint's material (no new program: the same key). Its colours by the paint under it: pale dust and a lighter
//     brown on a dark car, darker earth on a pale one; wet, glossy; dry, matte. Clean, the branch is skipped.
//   - Copies share geometry and materials (userData.shared: nobody disposes them), except each copy's lights material and its
//     paint's (disposeVehicle).
// ?vehicles=0 (opciones.js PARTES): no model is ever loaded (vehicleNear gives null).
import * as THREE from 'three';
import { reflective, REFL_ON } from './reflect3d.js';
import { M } from './shapes.js';
import { KIT_MAT } from './kit3d.js';
import { apagada } from '../opciones.js';
import { STREET_KINDS, KINDS as STREET, COLOURS, kindOf } from '../carshapes.js';
import { bendStreet } from './streetcar3d.js';

// Each kind of vehicle (its id, as in brands.js) and its file. (The file name is the modeller's; the game shows brandName(id).)
// (the cars of the streets, 'st_…': the supermini's file, bent to each one's outline, streetcar3d.js)
export const VEHICLE_FILES = { offroad: 'assets/vehicles/offroad.glb', hatch: 'assets/vehicles/hatch.glb', coupe: 'assets/vehicles/coupe.glb', supercar: 'assets/vehicles/supercar.glb' };
for (const k of STREET_KINDS) VEHICLE_FILES[k] = VEHICLE_FILES.hatch;
// Ask for the model this far off (metres): well before the fog lets it be seen, so it is there when it is
export const LOAD_NEAR = 160;
// m from the camera: past FAR_LOD (± LOD_SLACK, so it does not flicker at the edge) the merged shape; within INNER_NEAR the
// small things inside (needles, the glovebox's lid)
export const FAR_LOD = 30, INNER_NEAR = 6;
const LOD_SLACK = 1.5;

// The game's materials for the glTF's names (sRGB colours: M tones them down like the rest of the world). Only their colours
// are used for the baked parts (and metal: chrome and rims shine), except the glass
let MATS = null;
function mats() {
  if (MATS) return MATS;
  const glass = reflective(new THREE.MeshStandardMaterial({ color: '#27313a', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false }), 0.9);   // (reflect3d.js)
  return (MATS = {
    paint: M('#56664a', { roughness: 0.5 }), roof: M('#dad8cf', { roughness: 0.5 }), trim: M('#1d1d1c', { roughness: 0.8 }), glass,
    chrome: M('#a2a4a3', { roughness: 0.3, metalness: 0.8 }), lamp: M('#f0eee4', { roughness: 0.15, emissive: '#2a2924' }),
    amber: M('#d4822e', { roughness: 0.3 }), red: M('#9c2a20', { roughness: 0.3 }), tyre: M('#1b1b1b', { roughness: 0.95 }),
    rim: M('#8e908b', { roughness: 0.45, metalness: 0.5 }), seat: M('#2b2723', { roughness: 0.9 }), cabin: M('#2f2f2e', { roughness: 0.85 }),
    tell: M('#1a1c1a', { roughness: 0.3 }), dial: M('#e6e1d2', { roughness: 0.4 }), plate: M('#e8e6df', { roughness: 0.5 }),
  });
}
// A kind's own colours for some names (baked into its parts: no new material): the supermini blue with a black roof
const KIND_COLORS = {
  hatch: { paint: '#2d5d9f', roof: '#151517', rim: '#b4b6b8' },
  coupe: { paint: '#b3121d', roof: '#121214', rim: '#6c6f74', seat: '#5a3422', cabin: '#38373b' }, supercar: { paint: '#d9601a', roof: '#101012', rim: '#54575c', seat: '#46281e', cabin: '#343338' },
};
for (const k of STREET_KINDS) { const c = COLOURS[STREET[kindOf(k)].own?.[0] ?? 0]; KIND_COLORS[k] = { paint: c, roof: c, rim: '#a9adb1', livery: '#1d3f86', beacon: '#1b55d8', cabin: '#26272a', seat: '#34363a' }; }
const kindColor = {};
const colorOf = (kind, n) => { const c = KIND_COLORS[kind]?.[n]; return c ? (kindColor[kind + n] ||= M(c).color) : (mats()[n] || mats().paint).color; };
const METAL = { chrome: 1, rim: 0.6 };
// The body's paint (ROADMAP «Reflejos»; ?reflejos=0 or ?q=low: none, matte as KIT_MAT, as before): the outer parts drawn with
// CAR_MAT, KIT_MAT's shader and one more mark, a negative 'metal' (-1) on the vertices of the paint and the roof, a waxed coat
// (roughness PAINT_R, no metalness) that shows a little of what is near (reflect3d.js) and the sky. One program for every car
// (each copy a clone of it for its own mud: paintMat; a plain MeshStandardMaterial: no clearcoat pass)
const GLOSSY = new Set(['paint', 'roof']), PAINT_R = 0.32;
// (on Low, matte as KIT_MAT, but a material of the cars' own all the same: it carries their mud)
const GLOSS_ON = REFL_ON;
// The mud (above): its uniforms per material (a WeakMap: clone() copies userData by JSON), the GLSL
const MUD_U = new WeakMap();
const mudOf = m => { let u = MUD_U.get(m); if (!u) MUD_U.set(m, (u = { uMud: { value: 0 }, uMudWet: { value: 0 } })); return u; };
const MUD_FRAG_DECL = `uniform float uMud;
uniform float uMudWet;
varying float vMud;
varying vec3 vMudP;
float cdHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cdNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(cdHash(i), cdHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(cdHash(i + vec3(0.0, 1.0, 0.0)), cdHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(cdHash(i + vec3(0.0, 0.0, 1.0)), cdHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(cdHash(i + vec3(0.0, 1.0, 1.0)), cdHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`;
// (a film that climbs with the mud, its edge broken, and splashes above it; LINEAR colours, as diffuseColor is; every smoothstep
// with edge0 < edge1. cdK and cdW go on to the roughness and the metal: dry dust matte, wet mud glossy, neither shines as metal)
const MUD_FRAG = `float cdK = 0.0, cdW = 0.0;
if (uMud > 0.0 && vMud > 0.002) {
  float n = 0.6 * cdNoise(vMudP * 7.0) + 0.4 * cdNoise(vMudP * 19.0 + 1.7), m = vMud * uMud;
  float film = smoothstep(0.1, 0.5, m * (0.45 + n));
  float sp = 0.0;
  if (m > 0.02) sp = smoothstep(0.62, 0.76, cdNoise(vMudP * 33.0 + 3.0) * (0.45 + 0.7 * n)) * smoothstep(0.02, 0.2, m);
  cdK = clamp(max(film * (0.75 + 0.2 * n), sp * 0.8), 0.0, 0.92);
  cdW = clamp(uMudWet * (0.6 + 0.5 * vMud), 0.0, 1.0);
  float dark = 1.0 - smoothstep(0.03, 0.3, dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)));
  vec3 dry = mix(vec3(0.24, 0.19, 0.13), vec3(0.36, 0.3, 0.22), dark) * (0.85 + 0.3 * n);
  vec3 wet = mix(vec3(0.085, 0.06, 0.035), vec3(0.13, 0.09, 0.05), dark) * (0.8 + 0.4 * n);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(dry, wet, cdW), cdK);
}`;
const CAR_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
CAR_MAT.onBeforeCompile = function (sh) {
  const U = mudOf(this);
  sh.uniforms.uMud = U.uMud; sh.uniforms.uMudWet = U.uMudWet;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float metal;\nattribute float mud;\nvarying float vMetal;\nvarying float vMud;\nvarying vec3 vMudP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal; vMud = mud; vMudP = position;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vMetal;\n' + MUD_FRAG_DECL)
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + MUD_FRAG)
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.7, max(vMetal, 0.0)) * (1.0 - cdK);')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(mix(roughnessFactor, 0.3, max(vMetal, 0.0)), ${PAINT_R.toFixed(2)}, max(-vMetal, 0.0)), mix(1.0, 0.25, cdW), cdK);`);
};
CAR_MAT.customProgramCacheKey = () => 'car-paint';
if (GLOSS_ON) reflective(CAR_MAT, 0.4);
// A copy's own paint: the same program, its own mud (and, with reflections, marked again: reflect3d.js puts the cube on it)
function paintMat() {
  const m = CAR_MAT.clone();
  m.onBeforeCompile = CAR_MAT.onBeforeCompile; m.customProgramCacheKey = CAR_MAT.customProgramCacheKey;
  m.envMap = null; delete m.userData.env; delete m.userData.reflK;
  mudOf(m);
  if (GLOSS_ON) reflective(m, 0.4);
  return m;
}
const INSIDE = new Set(['seat', 'cabin', 'dial']);   // (the body's cabin: a mesh apart, never dented, no shadow)

// The moving parts: round an axis of the model's frame through their pivot (a: the angle at 1, rad), their height scaled (sy:
// a front window wound down into its door), or slid (slide: m in the door's frame, a rear door's front pane)
const D = Math.PI / 180, SCREEN_N = [0, Math.sin(7.24 * D), Math.cos(7.24 * D)];   // (the windscreen's normal: the wipers sweep round it)
export const MOVES = {
  door_fl: { axis: [0, 1, 0], a: -65 * D }, door_fr: { axis: [0, 1, 0], a: 65 * D }, door_rl: { axis: [0, 1, 0], a: -70 * D }, door_rr: { axis: [0, 1, 0], a: 70 * D },
  tailgate: { axis: [0, 1, 0], a: 100 * D }, bonnet: { axis: [1, 0, 0], a: -55 * D }, glovebox_lid: { axis: [1, 0, 0], a: -70 * D },
  window_fl: { sy: 0.03 }, window_fr: { sy: 0.03 }, window_rl: { slide: [0, 0, -0.36] }, window_rr: { slide: [0, 0, -0.36] },
  wiper_l: { axis: SCREEN_N, a: -90 * D }, wiper_r: { axis: SCREEN_N, a: -90 * D },
  needle_speed: { axis: [0, 0, 1], a: 270 * D }, needle_fuel: { axis: [0, 0, 1], a: 180 * D },
};
// A kind's own ways (MOVES with some changed): the supermini's tailgate is hinged at its top and lifts, its rear windows wind
// down as the front ones, its wipers sweep its raked windscreen
const HATCH_SCREEN_N = [0, Math.sin(55.2 * D), Math.cos(55.2 * D)];
const KIND_MOVES = {
  hatch: { ...MOVES, tailgate: { axis: [1, 0, 0], a: 75 * D }, bonnet: { axis: [1, 0, 0], a: -50 * D }, window_rl: { sy: 0.03 }, window_rr: { sy: 0.03 },
    wiper_l: { axis: HATCH_SCREEN_N, a: -80 * D }, wiper_r: { axis: HATCH_SCREEN_N, a: -80 * D } },
};
// (the sports cars: the coupé's liftgate of glass; the supercar's luggage lid is ahead and opens as a bonnet, its engine's behind, sports.py)
const LONG_DOOR = { door_fl: { axis: [0, 1, 0], a: -60 * D }, door_fr: { axis: [0, 1, 0], a: 60 * D } }, sweep = (y, z) => ({ wiper_l: { axis: [0, y, z], a: -80 * D }, wiper_r: { axis: [0, y, z], a: -80 * D } });
KIND_MOVES.coupe = { ...KIND_MOVES.hatch, ...LONG_DOOR, tailgate: { axis: [1, 0, 0], a: 55 * D }, ...sweep(0.893, 0.45) };
KIND_MOVES.supercar = { ...KIND_MOVES.hatch, ...LONG_DOOR, tailgate: { axis: [1, 0, 0], a: -50 * D }, bonnet: { axis: [1, 0, 0], a: 55 * D }, ...sweep(0.927, 0.375) };
export const movesOf = kind => KIND_MOVES[kind] || (kindOf(kind) >= 0 ? KIND_MOVES.hatch : MOVES);
// (over this height, m, a dent is pushed down: the roof's; by kind)
const ROOF_OF = { hatch: 1.3, coupe: 1.14, supercar: 1.03 };
for (const k of STREET_KINDS) ROOF_OF[k] = STREET[kindOf(k)].h - 0.17;
// The seats' marks in the order of drive.js SPEC.seats (0 driver, 1 passenger, 2 rear left, 3 rear right, 4 rear middle),
// and the other empties (points to animate and to put things: doors' handles move with them, the grips with the wheel)
const SEAT_NODES = ['seat_driver', 'seat_passenger', 'seat_rear_l', 'seat_rear_r', 'seat_rear_m'];
const EMPTIES = ['eye_driver', 'gear_knob', 'glovebox', 'boot', 'grip_l', 'grip_r', 'handle_out_tg', ...['fl', 'fr', 'rl', 'rr'].flatMap(k => ['handle_out_' + k, 'handle_in_' + k])];
const INNER = ['glovebox_lid', 'needle_speed', 'needle_fuel'];   // (hidden past INNER_NEAR; nor do they cast shadows)
const NO_DENT = new Set(['spare_wheel', 'steering_wheel', ...INNER]);

// ---- The lamps: one mesh, each vertex its lamp's function (FN: offroad.py's numbers), lit by the bits of a mask (LIGHT) ----
export const FN = { head: 0, position: 1, ind_l: 2, ind_r: 3, tail: 4, reverse: 5, fog_front: 6, fog_rear: 7, plate: 8, dome: 9, tell_ind: 10, tell_high: 11, tell_warn: 12, dial: 13 };
export const LIGHT = { low: 1, high: 2, indL: 4, indR: 8, tail: 16, brake: 32, reverse: 64, fog: 128, dome: 256, warn: 512, dash: 1024 };
export const LIGHTS_ALL = 2047;
// (each function: its colour lit, and how bright for which bits: the headlamps dipped or full, the tail lamps on or braking;
// the dials' faces (13) are the body's, given their own mesh with this material to be backlit at night (bake))
// How much light a lamp gives: by day brighter (it must show in the sun), at night less; a coloured one (amber, red) far less
// than a white one, or the tone mapping (look.js, exposure 2.2) washes it out (amber read white and red pink at 2.2:
// docs/pruebas-arte/t10/car-luces-tone.js); a white one stays bright.
// LAMP_NIGHT: the night now, 0..1, one uniform for every copy (carlights3d.js sets it each frame)
export const LAMP_NIGHT = { value: 0 };
const LIGHTS_GLSL = `
float lbit(float b) { return mod(floor(lmask / exp2(b) + 0.001), 2.0); }
vec4 lampOf(float f) {
  int i = int(f + 0.5);
  if (i == 0) return vec4(1.0, 0.93, 0.78, max(lbit(0.0) * 0.8, lbit(1.0)));
  if (i == 1) return vec4(1.0, 0.95, 0.85, lbit(4.0) * 0.45);
  if (i == 2) return vec4(1.0, 0.25, 0.0, lbit(2.0));
  if (i == 3) return vec4(1.0, 0.25, 0.0, lbit(3.0));
  if (i == 4) return vec4(1.0, 0.02, 0.01, max(lbit(4.0) * 0.4, lbit(5.0)));
  if (i == 5) return vec4(1.0, 1.0, 0.95, lbit(6.0));
  if (i == 6) return vec4(1.0, 0.92, 0.7, lbit(7.0));
  if (i == 7) return vec4(1.0, 0.02, 0.01, lbit(7.0) * 0.8);
  if (i == 8) return vec4(1.0, 0.97, 0.9, lbit(4.0) * 0.5);
  if (i == 9) return vec4(1.0, 0.85, 0.6, lbit(8.0) * 0.7);
  if (i == 10) return vec4(0.2, 1.0, 0.25, max(lbit(2.0), lbit(3.0)));
  if (i == 11) return vec4(0.25, 0.45, 1.0, lbit(1.0));
  if (i == 12) return vec4(1.0, 0.1, 0.05, lbit(9.0));
  return vec4(1.0, 0.62, 0.3, lbit(10.0) * 0.28);
}`;
export const LIGHTS_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0 });
LIGHTS_MAT.onBeforeCompile = function (sh) {
  sh.uniforms.lmask = this.userData.lmask || (this.userData.lmask = { value: 0 });
  sh.uniforms.lnight = LAMP_NIGHT;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float lfn;\nvarying float vLfn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLfn = lfn;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float lmask;\nuniform float lnight;\nvarying float vLfn;' + LIGHTS_GLSL)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nvec4 lampC = lampOf(vLfn);\nbool lampW = min(lampC.r, lampC.g) > 0.8;\nfloat lampK = mix(lampW ? 2.2 : 1.0, lampW ? 1.3 : 0.42, lnight);\ndiffuseColor.rgb = mix(diffuseColor.rgb, lampC.rgb, lampC.a * mix(0.6, 0.25, lnight));\ntotalEmissiveRadiance += lampC.rgb * lampC.a * lampK;');
};
LIGHTS_MAT.customProgramCacheKey = () => 'car-lights';
// A copy's own: the same program, its own mask
function lightsMat() {
  const m = LIGHTS_MAT.clone();
  m.onBeforeCompile = LIGHTS_MAT.onBeforeCompile; m.customProgramCacheKey = LIGHTS_MAT.customProgramCacheKey; m.userData = { lmask: { value: 0 } };
  return m;
}

let loaderP = null;
// (a failed import is forgotten, so a later try fetches it again instead of failing at once for good)
const loader = () => (loaderP ||= import('three/addons/loaders/GLTFLoader.js').then(m => new m.GLTFLoader(), e => { loaderP = null; throw e; }));
const ready = new Map(), pending = new Map();   // id → { scene, tris, ms, bakeMs, compileMs, compileWait } once loaded / its promise while it loads
// id → when (performance.now ms) it may be tried again after a failure: the drawing asks every frame while one is near, and a
// file that is not there (multijugador.py's own page serves no assets; offline; a 404) must not be fetched and warned each frame
const failed = new Map(), RETRY_MS = 60000;
export const vehicleStats = id => ready.get(id) || null;
// The drawing's renderer, camera and scene (vehicles3d.js gives them): the new programs are compiled when a file loads, before
// its model is handed out, not on the frame it first shows
let VIEW = null;
export const setVehicleView = view => { VIEW = view; };

// Loads a kind's model once (a promise of its template; null if it cannot be: unknown id, switched off, or the file failed)
export function loadVehicle(id) {
  if (ready.has(id)) return Promise.resolve(ready.get(id).scene);
  if (!VEHICLE_FILES[id] || apagada('vehicles')) return Promise.resolve(null);
  if (!pending.has(id) && performance.now() < (failed.get(id) ?? -Infinity)) return Promise.resolve(null);
  if (!pending.has(id)) {
    const t0 = performance.now(), url = new URL('../../' + VEHICLE_FILES[id], import.meta.url).href;
    pending.set(id, loader().then(L => L.loadAsync(url)).then(async gltf => {
      const t1 = performance.now(), root = gltf.scene, st = kindOf(id); if (st >= 0) bendStreet(root, st, id);
      const nodes = new Set((gltf.parser?.json?.nodes || []).map(n => n.name).filter(Boolean));
      const tris = bake(root, nodes, id), lamps = lampSpots(root), bakeMs = +(performance.now() - t1).toFixed(1);
      const W = await warmVehicle(root);
      ready.set(id, { scene: root, tris, lamps, ms: +(performance.now() - t0).toFixed(1), bakeMs, ...W });
      failed.delete(id);
      return root;
    }).catch(e => { console.warn('vehicle model ' + id + ': ' + (e?.message || e) + ' (tried again in ' + RETRY_MS / 1000 + ' s)'); pending.delete(id); failed.set(id, performance.now() + RETRY_MS); return null; }));
  }
  return pending.get(id);
}

// ---- Baking a kind's template (once): see the head of this file ----
const V3 = new THREE.Vector3(), N3 = new THREE.Vector3(), MR = new THREE.Matrix4(), MN = new THREE.Matrix3();
// One geometry of several: [{ geo, m (to the merged frame, or null), c (colour), metal }], with colour, metal and (the lamps)
// the function per vertex
function merge(list, withFn = false) {
  let nv = 0, ni = 0;
  for (const { geo } of list) { const n = geo.attributes.position.count; nv += n; ni += geo.index ? geo.index.count : n; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), met = new Float32Array(nv), fn = withFn ? new Float32Array(nv) : null;
  const idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  let v = 0, i = 0;
  for (const { geo, m, c, metal } of list) {
    const P = geo.attributes.position, Nm = geo.attributes.normal, F = geo.attributes._fn || geo.attributes.lfn, n = P.count;
    if (m) MN.getNormalMatrix(m);
    for (let k = 0; k < n; k++) {
      const j = v + k;
      V3.fromBufferAttribute(P, k); if (m) V3.applyMatrix4(m);
      pos[j * 3] = V3.x; pos[j * 3 + 1] = V3.y; pos[j * 3 + 2] = V3.z;
      if (Nm) { N3.fromBufferAttribute(Nm, k); if (m) N3.applyMatrix3(MN).normalize(); nor[j * 3] = N3.x; nor[j * 3 + 1] = N3.y; nor[j * 3 + 2] = N3.z; }
      col[j * 3] = c.r; col[j * 3 + 1] = c.g; col[j * 3 + 2] = c.b; met[j] = metal;
      if (fn) fn[j] = F ? F.getX(k) : 0;
    }
    if (geo.index) for (let k = 0; k < geo.index.count; k++) idx[i++] = geo.index.getX(k) + v;
    else for (let k = 0; k < n; k++) idx[i++] = v + k;
    v += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('metal', new THREE.BufferAttribute(met, 1));
  if (fn) g.setAttribute('lfn', new THREE.BufferAttribute(fn, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
  return g;
}
// (gloss: the paint and the roof marked -1, for CAR_MAT; only on the outer parts, and only with it)
const entry = (o, kind, gloss = false) => { const n = o.material?.name || 'paint'; return { geo: o.geometry, m: null, c: colorOf(kind, n), metal: METAL[n] || (gloss && GLOSSY.has(n) ? -1 : 0), n }; };
function made(geo, mat, part, shadow, name) {
  const o = new THREE.Mesh(geo, mat);
  o.name = name; o.castShadow = shadow; o.receiveShadow = true; o.userData.shared = true; o.userData.part = part;
  return o;
}
// The template's nodes baked (in place) and its far shape made; its triangles drawn near (kind: its id, the model's root node's
// name and its own colours)
function bake(root, nodes, kind) {
  const T = mats(), cache = new Map(), work = [];
  root.traverse(o => { if (o !== root && nodes.has(o.name)) work.push(o); });
  let tris = 0;
  for (const N of work) {
    const own = N.isMesh ? [N] : N.children.filter(c => c.isMesh && !nodes.has(c.name));
    if (!own.length) continue;
    const lights = N.name === 'lights', body = N.name === 'body', inner = INNER.includes(N.name) || N.name === 'steering_wheel';
    const groups = { out: [], in: [], glass: [], dial: [] };
    for (const o of own) { const n = o.material?.name; groups[n === 'glass' && !lights ? 'glass' : body && n === 'dial' ? 'dial' : body && INSIDE.has(n) ? 'in' : 'out'].push(o); }
    const key = k => k + ':' + groups[k].map(o => o.geometry.uuid).join(',');
    const geoOf = k => { const id = key(k); if (!cache.has(id)) cache.set(id, merge(groups[k].map(o => entry(o, kind, GLOSS_ON && k === 'out' && !lights)), lights || k === 'dial')); return cache.get(id); };
    const parts = [];
    if (groups.out.length) parts.push(made(geoOf('out'), lights ? LIGHTS_MAT : CAR_MAT, lights ? 'lights' : 'paint', !lights && !inner, N.name + '#out'));
    if (groups.in.length) parts.push(made(geoOf('in'), KIT_MAT, 'cabin', false, N.name + '#in'));
    // (the dials' faces: a lamp of their own, FN.dial, backlit at night with the copy's lamps' material; hidden past INNER_NEAR)
    if (groups.dial.length) { const d = made(geoOf('dial'), LIGHTS_MAT, 'lights', false, N.name + '#dial'); d.geometry.attributes.lfn?.array.fill(FN.dial); d.userData.dial = true; parts.push(d); }
    for (const o of groups.glass) { o.material = T.glass; o.castShadow = false; o.receiveShadow = true; o.userData.shared = true; o.userData.part = 'glass'; }
    if (NO_DENT.has(N.name)) N.userData.noDent = true;
    if (N.isMesh) {
      // (a node that is itself its one mesh: given the baked geometry and material in place, its children kept)
      if (groups.glass.length) continue;
      const p = parts[0]; N.geometry = p.geometry; N.material = p.material; N.castShadow = p.castShadow; N.receiveShadow = true; N.userData.shared = true; N.userData.part = p.userData.part;
    } else {
      for (const o of [...groups.out, ...groups.in, ...groups.dial]) N.remove(o);
      for (const p of parts) N.add(p);
    }
  }
  root.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
  mudMask(root, root.getObjectByName(kind) || root);
  // The far shape: everything but the wheels and what is inside, in its resting pose, in the model's frame
  root.updateMatrixWorld(true);
  const base = root.getObjectByName(kind) || root, inv = new THREE.Matrix4().copy(base.matrixWorld).invert(), F = { out: [], glass: [], lights: [] };
  base.traverse(o => {
    if (!o.isMesh) return;
    for (let a = o; a && a !== base; a = a.parent) if (/^wheel_/.test(a.name) || INNER.includes(a.name) || a.name === 'steering_wheel') return;
    const part = o.userData.part, m = MR.multiplyMatrices(inv, o.matrixWorld).clone();
    if (part === 'cabin' || o.userData.dial) return;
    if (part === 'glass') F.glass.push({ geo: o.geometry, m, c: T.glass.color, metal: 0 });
    else if (part === 'lights') F.lights.push({ geo: o.geometry, m, c: new THREE.Color(1, 1, 1), metal: 0, vc: true });
    else F.out.push({ geo: o.geometry, m, c: null, metal: 0, vc: true });
  });
  const far = new THREE.Group(); far.name = 'lod_far'; far.visible = false; far.userData.noDent = true;
  far.add(made(mergeKeep(F.out), CAR_MAT, 'paint', true, 'lod_far#out'), made(mergeKeep(F.glass), T.glass, 'glass', false, 'lod_far#glass'), made(mergeKeep(F.lights, true), LIGHTS_MAT, 'lights', false, 'lod_far#lights'));
  base.add(far);
  return tris;
}
// Where each lamp that throws a halo is (once per kind, carlights3d.js): the lights mesh's vertices of those functions, in
// clusters (one per lamp: within LAMP_GAP of its first vertex), each { fn, p (its middle), d (the way it shines: forwards,
// backwards or to a side) } in the model's frame
const HALO_FN = new Set([FN.head, FN.ind_l, FN.ind_r, FN.tail, FN.reverse, FN.fog_front, FN.fog_rear]), LAMP_GAP = 0.3;
function lampSpots(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), out = [];
  root.traverse(o => {
    if (!o.isMesh || o.userData.part !== 'lights' || o.userData.dial || !o.geometry.attributes.lfn) return;
    for (let a = o; a; a = a.parent) if (a.name === 'lod_far') return;
    const F = o.geometry.attributes.lfn, P = o.geometry.attributes.position, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      const fn = Math.round(F.getX(i));
      if (!HALO_FN.has(fn)) continue;
      V3.fromBufferAttribute(P, i).applyMatrix4(M);
      let c = out.find(c => c.fn === fn && Math.hypot(c.a[0] - V3.x, c.a[1] - V3.y, c.a[2] - V3.z) < LAMP_GAP);
      if (!c) out.push((c = { fn, a: [V3.x, V3.y, V3.z], s: [0, 0, 0], n: 0 }));
      c.s[0] += V3.x; c.s[1] += V3.y; c.s[2] += V3.z; c.n++;
    }
  });
  return out.map(({ fn, s, n }) => { const p = s.map(v => +(v / n).toFixed(3)); return { fn, p, d: Math.abs(p[2]) > 1.5 ? [0, 0, Math.sign(p[2])] : [Math.sign(p[0]), 0, 0] }; });
}
// As merge, keeping each source's own colours, metal, mud and functions (already baked) when it has them
function mergeKeep(list, withFn = false) {
  const g = merge(list.map(e => ({ ...e, c: e.c || new THREE.Color(1, 1, 1) })), withFn);
  let v = 0;
  const col = g.attributes.color.array, met = g.attributes.metal.array, mud = list.some(e => e.geo.attributes.mud) ? new Float32Array(g.attributes.position.count) : null;
  for (const e of list) {
    const n = e.geo.attributes.position.count, C = e.geo.attributes.color, Mt = e.geo.attributes.metal, Md = e.geo.attributes.mud;
    if (C) for (let k = 0; k < n; k++) { col[(v + k) * 3] = C.getX(k); col[(v + k) * 3 + 1] = C.getY(k); col[(v + k) * 3 + 2] = C.getZ(k); if (Mt) met[v + k] = Mt.getX(k); }
    if (mud && Md) for (let k = 0; k < n; k++) mud[v + k] = Md.getX(k);
    v += n;
  }
  if (mud) g.setAttribute('mud', new THREE.BufferAttribute(mud, 1));
  return g;
}
// How muddy each vertex of the outer parts can get (the attribute 'mud', 0..1), from where it is on the model at rest (its frame:
// y up from the ground, z forwards) and where it faces: the lower body up to about the door handles, more at the very bottom,
// all that faces down, the back it throws its mud on, and the whole of each wheel. Once per kind, when it loads
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function mudMask(root, base) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(base.matrixWorld).invert(), list = [], M = new THREE.Matrix4(), NM = new THREE.Matrix3();
  base.traverse(o => { if (o.isMesh && o.userData.part === 'paint' && o.geometry.attributes.metal && !o.geometry.attributes.mud) list.push(o); });
  let z0 = Infinity, z1 = -Infinity;
  for (const o of list) {
    M.multiplyMatrices(inv, o.matrixWorld);
    const P = o.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) { const z = V3.fromBufferAttribute(P, i).applyMatrix4(M).z; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  }
  for (const o of list) {
    const g = o.geometry;
    if (g.attributes.mud) continue;   // (shared by two nodes: the first one's)
    let wheel = false;
    for (let a = o; a && a !== base; a = a.parent) if (/^wheel_|^spare_wheel/.test(a.name)) wheel = /^wheel_/.test(a.name);
    M.multiplyMatrices(inv, o.matrixWorld); NM.getNormalMatrix(M);
    const P = g.attributes.position, N = g.attributes.normal, out = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      if (wheel) { out[i] = 1; continue; }
      V3.fromBufferAttribute(P, i).applyMatrix4(M);
      const ny = N ? N3.fromBufferAttribute(N, i).applyMatrix3(NM).normalize().y : 0, y = V3.y;
      let k = 1 - smooth(0.3, 0.85, y);
      k = Math.max(k, 0.9 * smooth(-0.3, -0.7, ny) * (1 - smooth(0.6, 0.9, y)));                  // (what faces down)
      if (V3.z < z0 + 0.45) k = Math.max(k, 0.7 * (1 - smooth(0.55, 1.15, y)));                    // (the back)
      out[i] = Math.min(1, k);
    }
    g.setAttribute('mud', new THREE.BufferAttribute(out, 1));
  }
}
// The programs a kind's model needs that the game may not have made yet (its lamps' and the baked parts'), compiled now while
// it loads: off the frame it first shows. Without a view (tests of the logic, the world server) nothing
async function warmVehicle(root) {
  const r = VIEW?.renderer, cam = VIEW?.camera, scene = VIEW?.scene;
  if (!r?.compileAsync || !cam || !scene) return { compileMs: null, compileWait: null };
  const tmp = new THREE.Group(), ms = [];
  root.traverse(o => { if (o.isMesh && !ms.includes(o.material)) ms.push(o.material); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3)); g.setAttribute('metal', new THREE.Float32BufferAttribute([0, 0, 0], 1)); g.setAttribute('lfn', new THREE.Float32BufferAttribute([0, 0, 0], 1)); g.setAttribute('mud', new THREE.Float32BufferAttribute([0, 0, 0], 1));
  for (const m of ms) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; tmp.add(o); }
  const t0 = performance.now();
  let p = null;
  try { p = r.compileAsync(tmp, cam, scene); } catch (e) { console.warn(e); }
  const compileMs = +(performance.now() - t0).toFixed(1);
  if (p) await Promise.race([p.catch(() => {}), new Promise(ok => setTimeout(ok, 8000))]);
  g.dispose();
  return { compileMs, compileWait: +(performance.now() - t0).toFixed(1) };
}

// A copy of a kind's model, or null while it is not loaded. Its userData: wheels (fl, fr, rl, rr), steer (the steering wheel,
// with its resting turn), seats (local positions where a seated person's hips go, in drive.js SPEC.seats' order) and eye (the
// driver's), pieces (the moving parts, MOVES: { o, q0, p0, s0, k }), empties (by name), lights (this copy's lamps' material),
// far (its far shape) and near (what the far shape stands for)
export function vehicleModel(id) {
  const R = ready.get(id);
  if (!R) return null;
  const g = R.scene.clone(true), u = g.userData = { id };
  const by = n => g.getObjectByName(n);
  u.wheels = { fl: by('wheel_fl'), fr: by('wheel_fr'), rl: by('wheel_rl'), rr: by('wheel_rr') };
  const s = by('steering_wheel');
  if (s) u.steer = { o: s, q0: s.quaternion.clone() };
  u.seats = SEAT_NODES.map(n => by(n)?.position.clone()).filter(Boolean);
  u.eye = by('eye_driver')?.position.clone() || null;
  for (const w of Object.values(u.wheels)) if (w) w.rotation.order = 'YXZ';   // (steer round Y first, then roll round the turned X)
  u.pieces = {};
  for (const n in movesOf(id)) { const o = by(n); if (o) u.pieces[n] = { o, q0: o.quaternion.clone(), p0: o.position.clone(), s0: o.scale.clone(), k: 0 }; }
  u.empties = {};
  for (const n of [...SEAT_NODES, ...EMPTIES]) { const o = by(n); if (o) u.empties[n] = o; }
  u.lights = lightsMat();
  u.paintMat = paintMat();   // (not u.paint: that is the workshop's colour, vehicles3d.js)
  g.traverse(o => { if (o.isMesh && o.userData.part === 'lights') o.material = u.lights; else if (o.isMesh && o.material === CAR_MAT) o.material = u.paintMat; });
  const base = by(id) || g, wheels = new Set(Object.values(u.wheels));
  u.far = by('lod_far');
  u.near = base.children.filter(o => o !== u.far && !wheels.has(o));
  u.inner = INNER.map(by).filter(Boolean);
  g.traverse(o => { if (o.userData.dial) u.inner.push(o); });   // (the dials' backlit faces: only near too)
  u.lampSpots = R.lamps || [];   // (where its lamps are, shared by every copy: carlights3d.js)
  u.lod = 'near'; u.innerOn = true;
  return g;
}
// The copy's own material gone with it (the rest is shared)
export function disposeVehicle(g) { const u = g.userData; if (u.lights?.isMaterial) u.lights.dispose(); if (u.paintMat?.isMaterial) u.paintMat.dispose(); }
// How muddy it looks now (0..1) and how wet that mud still is (0 dry dust … 1 fresh: mud.js): two uniforms of the copy's paint
export function setVehicleMud(g, mud, wet = 0) {
  const m = g.userData.paintMat, U = m && MUD_U.get(m);
  if (!U) return;
  mud = mud > 0 ? (mud < 1 ? mud : 1) : 0; wet = wet > 0 ? (wet < 1 ? wet : 1) : 0;
  if (Math.abs(U.uMud.value - mud) > 0.004 || (!mud && U.uMud.value)) U.uMud.value = mud;
  if (Math.abs(U.uMudWet.value - wet) > 0.004 || (!wet && U.uMudWet.value)) U.uMudWet.value = wet;
}

// A moving part opened k (0 shut … 1 fully open); false if the model has no such part
const QA = new THREE.Quaternion(), VA = new THREE.Vector3();
export function setOpen(g, name, k) {
  const P = g.userData.pieces?.[name], M = movesOf(g.userData.id)[name];
  if (!P || !M) return false;
  k = Math.max(0, Math.min(1, +k || 0));
  if (P.k === k) return true;
  P.k = k;
  const o = P.o;
  if (M.axis) o.quaternion.copy(QA.setFromAxisAngle(VA.fromArray(M.axis), M.a * k)).multiply(P.q0);
  else if (M.sy) o.scale.set(P.s0.x, P.s0.y * (1 + (M.sy - 1) * k), P.s0.z);
  else if (M.slide) o.position.copy(P.p0).addScaledVector(VA.fromArray(M.slide), k);
  return true;
}
export const openOf = (g, name) => g.userData.pieces?.[name]?.k ?? 0;
// The lamps lit (a mask of LIGHT's bits): a uniform, no program changes
export function setLights(g, mask) { const L = g.userData.lights?.userData.lmask; if (L) L.value = Math.max(0, Math.min(LIGHTS_ALL, mask | 0)); }
// An empty's place in the model's frame now (it moves with its door or the wheel), into out; null if there is none
const MI0 = new THREE.Matrix4();
export function emptyAt(g, name, out = new THREE.Vector3()) {
  const e = g.userData.empties?.[name];
  if (!e) return null;
  g.updateMatrixWorld(true);
  return out.setFromMatrixPosition(e.matrixWorld).applyMatrix4(MI0.copy(g.matrixWorld).invert());
}
// An empty's place in a kind's model at rest (doors shut, the wheel straight), in the model's frame: [x, y, z], or null (the file
// not loaded yet, or no such empty). Worked out once per name, from the template (cardoors.js: where a door's handle is)
const restAt = new Map();
export function restEmpty(kind, name) {
  const key = kind + '|' + name;
  if (restAt.has(key)) return restAt.get(key);
  const R = ready.get(kind);
  if (!R) return null;
  const o = R.scene.getObjectByName(name);
  R.scene.updateMatrixWorld(true);
  const v = o ? new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(MI0.copy(R.scene.matrixWorld).invert()).toArray().map(n => +n.toFixed(3)) : null;
  restAt.set(key, v);
  return v;
}
// How much is drawn for a camera d m away: the far shape past FAR_LOD, the small things inside within INNER_NEAR (each
// switched only when it changes). keep: the near model at any distance (a door open, dents: the far shape has neither)
export function detailVehicle(g, d, keep = false) {
  const u = g.userData;
  if (!u.far) return;
  const dl = keep ? Math.min(d, FAR_LOD - LOD_SLACK - 0.01) : d;
  const lod = u.lod === 'near' ? (dl > FAR_LOD + LOD_SLACK ? 'far' : 'near') : (dl < FAR_LOD - LOD_SLACK ? 'near' : 'far');
  if (lod !== u.lod) { u.lod = lod; u.far.visible = lod === 'far'; for (const o of u.near) o.visible = lod === 'near'; if (lod === 'near') u.innerOn = null; }
  const inner = d < INNER_NEAR;
  if (inner !== u.innerOn && lod === 'near') { u.innerOn = inner; for (const o of u.inner) o.visible = inner; }
}

// The call for whatever places vehicles in the world: the model if the vehicle is within LOAD_NEAR (asking for it the first
// time; null until it arrives), null if it is farther (nothing is loaded for far vehicles). Once it gives a model, that one is
// the caller's to keep (each call after the load makes a NEW copy: call it only until it gives one, as vehicles3d.js does)
export function vehicleNear(id, dist) {
  if (!(dist <= LOAD_NEAR)) return null;
  const m = vehicleModel(id);
  if (!m) loadVehicle(id);
  return m;
}

// Pose: roll (rad, + forwards) on every wheel, steer (rad, + to the left) on the front ones and the steering wheel (turned
// SPIN times as much, as a real one turns several times the road wheels' angle)
const SPIN = 8, QZ = new THREE.Quaternion(), ZA = new THREE.Vector3(0, 0, 1);
export function poseVehicle(g, roll, steer = 0) {
  const u = g.userData, W = u.wheels;
  for (const k in W) { const w = W[k]; if (!w) continue; w.rotation.x = roll; w.rotation.y = k[0] === 'f' ? steer : 0; }
  if (u.steer) u.steer.o.quaternion.copy(u.steer.q0).multiply(QZ.setFromAxisAngle(ZA, -steer * SPIN));
}

// Dents (drive.js, the record's dn: [[x, y, z, d], …] in cm, the model's frame): the body pushed in round each one, d at its
// middle and none at its edge (a radius growing with its depth), inwards: across to the body's middle line and back from its
// ends, or down on the roof. The model is low-poly (a door is a few big triangles), so first the triangles near a dent are
// cut into four, again and again, until their edges are under SPLIT (at most LEVELS times); then their corners are pushed
// and the triangles moved get their own flat normal (a crumpled panel), the rest keep theirs. Only the body's meshes (never
// the wheels, the spare, the steering wheel, the cabin's mesh, the needles and the far shape); each mesh touched gets a geometry
// of its own (userData.geo0 keeps the shared one, which undentVehicle puts back, freeing the copy). Each moving part is
// dented in its resting pose (put there for the while), so the dent is in its own frame and goes with it as it opens. A few
// ms, once per change of the dents (vehicles3d.js compares their signature); nothing per frame.
const DENT_R = 0.3, DENT_RK = 3, ROOF_Y = 1.85;   // m: the radius of a dent (DENT_R + DENT_RK × its depth); over ROOF_Y a dent is pushed down
const SPLIT = 0.16, LEVELS = 4, MORE_TRIS = 3500;   // (the cutting: edges under SPLIT m; at most MORE_TRIS new triangles in all, shared by the parts, the nearest first: as the old whole body had)
const MV = new THREE.Matrix4(), MI = new THREE.Matrix4(), M3 = new THREE.Matrix3(), PV = new THREE.Vector3(), DV = new THREE.Vector3(), CV = new THREE.Vector3();
export const dentSig = dn => (Array.isArray(dn) && dn.length ? dn.map(q => q.join(',')).join(';') : '');
export function dentVehicle(g, dn) {
  undentVehicle(g);
  const list = (Array.isArray(dn) ? dn : []).map(q => {
    const x = q[0] / 100, y = q[1] / 100, z = q[2] / 100, d = q[3] / 100;
    // (inwards: across the body, and back from the ends of it; on the roof, down)
    const ix = -x, iz = -(z - Math.max(-1.4, Math.min(1.4, z)) * 0.6), n = Math.hypot(ix, iz) || 1;
    return { x, y, z, d, r: DENT_R + DENT_RK * d, dir: y > (ROOF_OF[g.userData.id] ?? ROOF_Y) ? [0, -1, 0] : [ix / n, 0, iz / n] };
  });
  if (!list.length) return 0;
  const wheels = new Set(Object.values(g.userData.wheels || {}).filter(Boolean)), steer = g.userData.steer?.o;
  let moved = 0;
  // (every moving part in its resting pose for the while)
  const pieces = Object.values(g.userData.pieces || {}), was = pieces.map(P => [P.o.quaternion.clone(), P.o.position.clone(), P.o.scale.clone()]);
  for (const P of pieces) { P.o.quaternion.copy(P.q0); P.o.position.copy(P.p0); P.o.scale.copy(P.s0); }
  g.updateMatrixWorld(true);
  MI.copy(g.matrixWorld).invert();
  const meshes = [];
  g.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    for (let a = o; a && a !== g; a = a.parent) if (wheels.has(a) || a === steer || a.userData.noDent) return;
    if (!INSIDE.has(o.userData.part)) meshes.push(o);
  });
  // (a part no dent reaches, by its bounding sphere, is not even looked at; the others, the nearest to a dent first)
  const reach = [];
  for (const o of meshes) {
    const M = new THREE.Matrix4().multiplyMatrices(MI, o.matrixWorld), bs = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere), br = bs.radius * M.getMaxScaleOnAxis();
    CV.copy(bs.center).applyMatrix4(M);
    const gap = Math.min(...list.map(q => Math.hypot(q.x - CV.x, q.y - CV.y, q.z - CV.z) - q.r));
    if (gap < br) reach.push({ o, M, gap });
  }
  reach.sort((a, b) => a.gap - b.gap);   // (by their middles: a door before the body round it)
  const budget = { n: MORE_TRIS };
  for (const { o, M } of reach) {
    MV.copy(M);   // (the mesh's frame → the model's)
    const geo = cutNear(o.geometry, MV, list, budget);
    if (!geo) continue;
    const inv = M3.setFromMatrix4(new THREE.Matrix4().copy(MV).invert()), pos = geo.attributes.position, nor = geo.attributes.normal, hit = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      PV.fromBufferAttribute(pos, i).applyMatrix4(MV);
      DV.set(0, 0, 0);
      for (const q of list) {
        const dd = Math.hypot(PV.x - q.x, PV.y - q.y, PV.z - q.z);
        if (dd >= q.r) continue;
        const k = 1 - (dd / q.r) ** 2, s = q.d * k * k;
        DV.x += q.dir[0] * s; DV.y += q.dir[1] * s; DV.z += q.dir[2] * s;
      }
      if (!DV.x && !DV.y && !DV.z) continue;
      DV.applyMatrix3(inv);
      pos.setXYZ(i, pos.getX(i) + DV.x, pos.getY(i) + DV.y, pos.getZ(i) + DV.z);
      hit[i] = 1; moved++;
    }
    // (each triangle moved: its own flat normal)
    if (nor) for (let i = 0; i + 2 < pos.count; i += 3) {
      if (!hit[i] && !hit[i + 1] && !hit[i + 2]) continue;
      const a = PV.fromBufferAttribute(pos, i), b = DV.fromBufferAttribute(pos, i + 1).sub(a), c = CV.fromBufferAttribute(pos, i + 2).sub(a), n = b.cross(c).normalize();
      for (let j = 0; j < 3; j++) nor.setXYZ(i + j, n.x, n.y, n.z);
    }
    geo.computeBoundingSphere();
    o.userData.geo0 = o.geometry; o.geometry = geo;
  }
  pieces.forEach((P, i) => { P.o.quaternion.copy(was[i][0]); P.o.position.copy(was[i][1]); P.o.scale.copy(was[i][2]); });
  g.updateMatrixWorld(true);
  return moved;
}
// A copy of a mesh's geometry (as separate triangles) with those near any dent cut into four until their edges are short, or
// null if none is near. M: the mesh's frame → the model's (the dents are in the model's); budget.n: the new triangles still allowed
// (shared by all the parts dented at once)
function cutNear(geo0, M, list, budget) {
  if (geo0.groups?.length) return null;   // (a mesh of several materials: left as it is; GLTFLoader makes one mesh a material)
  const src = geo0.index ? geo0.toNonIndexed() : geo0, P = src.attributes.position, names = Object.keys(src.attributes);
  const A = names.map(n => src.attributes[n]), sizes = A.map(a => a.itemSize), stride = sizes.reduce((t, n) => t + n, 0);
  const V3 = new THREE.Vector3(), mp = i => V3.fromBufferAttribute(P, i).applyMatrix4(M).toArray();
  const vert = i => { const v = new Float32Array(stride); let o = 0; A.forEach((a, k) => { for (let j = 0; j < sizes[k]; j++) v[o + j] = a.array[i * sizes[k] + j]; o += sizes[k]; }); return v; };
  const near = (a, b, c) => {
    const cx = (a[0] + b[0] + c[0]) / 3, cy = (a[1] + b[1] + c[1]) / 3, cz = (a[2] + b[2] + c[2]) / 3;
    const rad = Math.max(...[a, b, c].map(p => Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz)));
    return list.some(q => Math.hypot(q.x - cx, q.y - cy, q.z - cz) < q.r + rad);
  };
  const out = [];   // [[v, mv]×3]: the vertices (all their attributes) and their places in the model
  let cut = false;
  for (let i = 0; i + 2 < P.count; i += 3) {
    const t = [[vert(i), mp(i)], [vert(i + 1), mp(i + 1)], [vert(i + 2), mp(i + 2)]];
    if (near(t[0][1], t[1][1], t[2][1])) { cut = true; split(t, 0); } else out.push(t);
  }
  function split(t, lv) {
    const e = (u, w) => Math.hypot(u[1][0] - w[1][0], u[1][1] - w[1][1], u[1][2] - w[1][2]);
    if (lv >= LEVELS || budget.n <= 0 || Math.max(e(t[0], t[1]), e(t[1], t[2]), e(t[2], t[0])) < SPLIT || !near(t[0][1], t[1][1], t[2][1])) { out.push(t); return; }
    const mid = (u, w) => [u[0].map((x, j) => (x + w[0][j]) / 2), u[1].map((x, j) => (x + w[1][j]) / 2)];
    const ab = mid(t[0], t[1]), bc = mid(t[1], t[2]), ca = mid(t[2], t[0]);
    budget.n -= 3;
    split([t[0], ab, ca], lv + 1); split([ab, t[1], bc], lv + 1); split([ca, bc, t[2]], lv + 1); split([ab, bc, ca], lv + 1);
  }
  if (src !== geo0) src.dispose();
  if (!cut) return null;
  const geo = new THREE.BufferGeometry(), n = out.length * 3;
  let o = 0;
  names.forEach((name, k) => {
    const arr = new Float32Array(n * sizes[k]);
    let w = 0;
    for (const t of out) for (const [v] of t) for (let j = 0; j < sizes[k]; j++) arr[w++] = v[o + j];
    geo.setAttribute(name, new THREE.BufferAttribute(arr, sizes[k]));
    o += sizes[k];
  });
  geo.userData = { dent: true };
  return geo;
}
// Its paint (the record's pc: carparts.js PAINTS; hex, or null: its kind's own): the vertices of the kind's paint take the new
// colour in a geometry that shares everything else with the kind's, made once for each colour and shared by every copy of it (the
// far shape too). With no dents on it: undentVehicle first, dentVehicle after (vehicles3d.js)
const PAINTED = new Map();
export function paintVehicle(g, hex) {
  const own = colorOf(g.userData.id, 'paint'), c = hex ? M(hex).color : null;
  g.traverse(o => {
    if (!o.isMesh || o.userData.part !== 'paint' || !o.geometry.attributes.color) return;
    const base = o.userData.geoOwn || o.geometry;
    if (!c) { o.geometry = base; delete o.userData.geoOwn; return; }
    const key = base.uuid + hex;
    let q = PAINTED.get(key);
    if (!q) {
      const A = base.attributes.color, col = new Float32Array(A.array);
      for (let i = 0; i < A.count; i++) if (Math.abs(col[i * 3] - own.r) < 1e-4 && Math.abs(col[i * 3 + 1] - own.g) < 1e-4 && Math.abs(col[i * 3 + 2] - own.b) < 1e-4) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      q = new THREE.BufferGeometry();
      for (const n in base.attributes) q.setAttribute(n, n === 'color' ? new THREE.BufferAttribute(col, 3) : base.attributes[n]);
      q.setIndex(base.index); q.boundingSphere = base.boundingSphere;
      PAINTED.set(key, q);
    }
    o.userData.geoOwn = base; o.geometry = q;
  });
}
// Back to the shared geometry, freeing the dented copies
export function undentVehicle(g) {
  g.traverse(o => { if (o.isMesh && o.userData.geo0) { o.geometry.dispose(); o.geometry = o.userData.geo0; delete o.userData.geo0; } });
}
