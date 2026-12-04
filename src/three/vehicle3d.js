// Motor vehicles' models (ROADMAP Phase 1): light glTF files in assets/vehicles/, built by script in Blender (tools/blender/
// defender.py), with their wheels and steering wheel as separate nodes. Nothing here runs at start: GLTFLoader (three/addons:
// the same three 0.160 on jsDelivr, index.html's importmap) and each file are fetched the first time a vehicle of that kind is
// near (vehicleNear), once; the world server never asks unless it draws one. A model is made of the game's own materials
// (shapes.js M, toned like everything else) picked by the glTF material's name, so the file carries no textures; its copies share
// geometry and materials (userData.shared: nobody disposes them). The frame is the game's: +Y up, facing +Z, the origin on the
// ground halfway between the axles; the wheels roll round their local X and the front ones steer round Y.
// ?vehicles=0 (opciones.js PARTES): no model is ever loaded (vehicleNear gives null).
import * as THREE from 'three';
import { M } from './shapes.js';
import { apagada } from '../opciones.js';

// Each kind of vehicle (its id, as in brands.js) and its file. (The file name is the modeller's; the game shows brandName(id).)
export const VEHICLE_FILES = { offroad: 'assets/vehicles/defender.glb' };
// Ask for the model this far off (metres): well before the fog lets it be seen, so it is there when it is
export const LOAD_NEAR = 160;

// The game's materials for the glTF's names (sRGB colours: M tones them down like the rest of the world)
let MATS = null;
function mats() {
  if (MATS) return MATS;
  const glass = new THREE.MeshStandardMaterial({ color: '#27313a', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.32, depthWrite: false });
  return (MATS = {
    paint: M('#56664a', { roughness: 0.5 }), roof: M('#dad8cf', { roughness: 0.5 }), trim: M('#1d1d1c', { roughness: 0.8 }), glass,
    chrome: M('#a2a4a3', { roughness: 0.3, metalness: 0.8 }), lamp: M('#f0eee4', { roughness: 0.15, emissive: '#2a2924' }),
    amber: M('#d4822e', { roughness: 0.3 }), red: M('#9c2a20', { roughness: 0.3 }), tyre: M('#1b1b1b', { roughness: 0.95 }),
    rim: M('#8e908b', { roughness: 0.45, metalness: 0.5 }), seat: M('#2b2723', { roughness: 0.9 }), cabin: M('#2f2f2e', { roughness: 0.85 }),
  });
}

let loaderP = null;
const loader = () => (loaderP ||= import('three/addons/loaders/GLTFLoader.js').then(m => new m.GLTFLoader()));
const ready = new Map(), pending = new Map();   // id → { scene, tris, ms } once loaded / its promise while it loads
export const vehicleStats = id => ready.get(id) || null;

// Loads a kind's model once (a promise of its template; null if it cannot be: unknown id, switched off, or the file failed)
export function loadVehicle(id) {
  if (ready.has(id)) return Promise.resolve(ready.get(id).scene);
  if (!VEHICLE_FILES[id] || apagada('vehicles')) return Promise.resolve(null);
  if (!pending.has(id)) {
    const t0 = performance.now(), url = new URL('../../' + VEHICLE_FILES[id], import.meta.url).href;
    pending.set(id, loader().then(L => L.loadAsync(url)).then(gltf => {
      const T = mats(), root = gltf.scene;
      let tris = 0;
      root.traverse(o => {
        if (!o.isMesh) return;
        const n = o.material?.name;
        o.material = T[n] || T.paint;
        o.castShadow = o.material !== T.glass; o.receiveShadow = true;
        o.userData.shared = true; o.userData.part = n;   // (its part: paint, glass, seat… to recolour or hide one)
        tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      });
      ready.set(id, { scene: root, tris, ms: +(performance.now() - t0).toFixed(1) });
      return root;
    }).catch(e => { console.warn('vehicle model ' + id + ': ' + (e?.message || e)); pending.delete(id); return null; }));
  }
  return pending.get(id);
}

// A copy of a kind's model, or null while it is not loaded. Its userData: wheels (fl, fr, rl, rr), steer (the steering wheel,
// with its resting turn), seats and eye (local positions: where a seated person's hips go, the driver's eye)
export function vehicleModel(id) {
  const R = ready.get(id);
  if (!R) return null;
  const g = R.scene.clone(true), u = g.userData = { id };
  const by = n => g.getObjectByName(n);
  u.wheels = { fl: by('wheel_fl'), fr: by('wheel_fr'), rl: by('wheel_rl'), rr: by('wheel_rr') };
  const s = by('steering_wheel');
  if (s) u.steer = { o: s, q0: s.quaternion.clone() };
  u.seats = ['seat_driver', 'seat_passenger'].map(n => by(n)?.position.clone()).filter(Boolean);
  u.eye = by('eye_driver')?.position.clone() || null;
  for (const w of Object.values(u.wheels)) if (w) w.rotation.order = 'YXZ';   // (steer round Y first, then roll round the turned X)
  return g;
}

// The call for whatever places vehicles in the world: the model if the vehicle is within LOAD_NEAR (asking for it the first
// time; null until it arrives), null if it is farther (nothing is loaded for far vehicles)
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
