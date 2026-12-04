// Motor vehicles' models (ROADMAP Phase 1): light glTF files in assets/vehicles/, built by script in Blender (tools/blender/
// offroad.py), with their wheels and steering wheel as separate nodes. Nothing here runs at start: GLTFLoader (three/addons:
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
export const VEHICLE_FILES = { offroad: 'assets/vehicles/offroad.glb' };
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
// (a failed import is forgotten, so a later try fetches it again instead of failing at once for good)
const loader = () => (loaderP ||= import('three/addons/loaders/GLTFLoader.js').then(m => new m.GLTFLoader(), e => { loaderP = null; throw e; }));
const ready = new Map(), pending = new Map();   // id → { scene, tris, ms } once loaded / its promise while it loads
// id → when (performance.now ms) it may be tried again after a failure: the drawing asks every frame while one is near, and a
// file that is not there (multijugador.py's own page serves no assets; offline; a 404) must not be fetched and warned each frame
const failed = new Map(), RETRY_MS = 60000;
export const vehicleStats = id => ready.get(id) || null;

// Loads a kind's model once (a promise of its template; null if it cannot be: unknown id, switched off, or the file failed)
export function loadVehicle(id) {
  if (ready.has(id)) return Promise.resolve(ready.get(id).scene);
  if (!VEHICLE_FILES[id] || apagada('vehicles')) return Promise.resolve(null);
  if (!pending.has(id) && performance.now() < (failed.get(id) ?? -Infinity)) return Promise.resolve(null);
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
      failed.delete(id);
      return root;
    }).catch(e => { console.warn('vehicle model ' + id + ': ' + (e?.message || e) + ' (tried again in ' + RETRY_MS / 1000 + ' s)'); pending.delete(id); failed.set(id, performance.now() + RETRY_MS); return null; }));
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
// the wheels, the steering wheel or the cabin's seats and lining); each mesh touched gets a geometry of its own (userData.geo0 keeps the shared one, which
// undentVehicle puts back, freeing the copy). A few ms, once per change of the dents (vehicles3d.js compares their
// signature); nothing per frame.
const DENT_R = 0.3, DENT_RK = 3, ROOF_Y = 1.85;   // m: the radius of a dent (DENT_R + DENT_RK × its depth); over ROOF_Y a dent is pushed down
const SPLIT = 0.16, LEVELS = 4, MOST_TRIS = 6000;   // (the cutting: edges under SPLIT m; at most MOST_TRIS triangles a mesh)
const INSIDE = new Set(['seat', 'cabin']);         // (the cabin's parts are never dented: the body takes the blow)
const MV = new THREE.Matrix4(), MI = new THREE.Matrix4(), M3 = new THREE.Matrix3(), PV = new THREE.Vector3(), DV = new THREE.Vector3(), CV = new THREE.Vector3();
export const dentSig = dn => (Array.isArray(dn) && dn.length ? dn.map(q => q.join(',')).join(';') : '');
export function dentVehicle(g, dn) {
  undentVehicle(g);
  const list = (Array.isArray(dn) ? dn : []).map(q => {
    const x = q[0] / 100, y = q[1] / 100, z = q[2] / 100, d = q[3] / 100;
    // (inwards: across the body, and back from the ends of it; on the roof, down)
    const ix = -x, iz = -(z - Math.max(-1.4, Math.min(1.4, z)) * 0.6), n = Math.hypot(ix, iz) || 1;
    return { x, y, z, d, r: DENT_R + DENT_RK * d, dir: y > ROOF_Y ? [0, -1, 0] : [ix / n, 0, iz / n] };
  });
  if (!list.length) return 0;
  const wheels = new Set(Object.values(g.userData.wheels || {}).filter(Boolean)), steer = g.userData.steer?.o;
  let moved = 0;
  g.updateMatrixWorld(true);
  MI.copy(g.matrixWorld).invert();
  const meshes = [];
  g.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return;
    for (let a = o; a && a !== g; a = a.parent) if (wheels.has(a) || a === steer) return;
    if (!INSIDE.has(o.userData.part)) meshes.push(o);
  });
  for (const o of meshes) {
    MV.multiplyMatrices(MI, o.matrixWorld);   // (the mesh's frame → the model's)
    const geo = cutNear(o.geometry, MV, list);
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
  return moved;
}
// A copy of a mesh's geometry (as separate triangles) with those near any dent cut into four until their edges are short, or
// null if none is near. M: the mesh's frame → the model's (the dents are in the model's)
function cutNear(geo0, M, list) {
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
    if (lv >= LEVELS || out.length > MOST_TRIS || Math.max(e(t[0], t[1]), e(t[1], t[2]), e(t[2], t[0])) < SPLIT || !near(t[0][1], t[1][1], t[2][1])) { out.push(t); return; }
    const mid = (u, w) => [u[0].map((x, j) => (x + w[0][j]) / 2), u[1].map((x, j) => (x + w[1][j]) / 2)];
    const ab = mid(t[0], t[1]), bc = mid(t[1], t[2]), ca = mid(t[2], t[0]);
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
// Back to the shared geometry, freeing the dented copies
export function undentVehicle(g) {
  g.traverse(o => { if (o.isMesh && o.userData.geo0) { o.geometry.dispose(); o.geometry = o.userData.geo0; delete o.userData.geo0; } });
}
