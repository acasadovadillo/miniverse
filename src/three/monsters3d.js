// The night's creatures drawn (src/mobs.js outside, src/combat.js in mines and temples): zombies, skeletons and bats. Their
// bodies are modelled and baked in Blender (tools/blender/monsters.py) into one file of geometry and one picture for all of
// them: one draw each, with a thinner body from FAR_M on. The zombies are the game's own people, dead; they and the skeleton
// have the bones of any person (mh/rig.js names), so what is dead falls loose as a person does (ragdoll.js). While the file
// has not come (the first night after opening the game) a creature is simply not drawn yet.
import * as THREE from 'three';
import { Ragdoll } from './ragdoll.js';

const BASE = 'assets/monsters/monsters', V = '1';
const FAR_M = 13;                              // m from the camera: from here on, the thin body
const LIE_S = 7, SINK_S = 2.2, BODIES = 6;     // how long a dead one lies, how long it takes to sink, and how many at once
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 0, 9, 10, 11, 2, 13, 14, 15, 0, 17, 18, 19];   // (of each bone, in the file's order)
const ZOMBIES = ['zombie_man', 'zombie_woman', 'zombie_old'];
export const LOOKS = { zombie: ZOMBIES, esqueleto: ['skeleton'], murcielago: ['bat'] };

let state = 0, head = null, bufs = null, mat = null;   // (state: 0 not asked for, 1 loading, 2 here, -1 it failed)
const GEO = new Map();
export const monstersReady = () => state === 2;
// Ask for them (small: the picture at half its size, for a phone or a slow card)
export async function loadMonsters(small = false) {
  if (state) return;
  state = 1;
  try {
    const get = ext => fetch(`${BASE}.${ext}?v=${V}`).then(r => { if (!r.ok) throw new Error(`${ext} ${r.status}`); return r; });
    const [bin, img] = await Promise.all([get('bin').then(r => r.arrayBuffer()), get('webp').then(r => r.blob()).then(async b => {
      const full = await createImageBitmap(b, { imageOrientation: 'flipY' });
      if (!small) return full;
      const half = await createImageBitmap(full, { resizeWidth: full.width >> 1, resizeHeight: full.height >> 1, resizeQuality: 'high' });
      full.close?.(); return half;
    })]);
    const n = new DataView(bin).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n)));
    let at = 4 + n;
    const take = (T, count) => { const a = new T(bin, at, count); at += a.byteLength; return a; };
    bufs = { position: take(Int16Array, h.nv * 4), normal: take(Int8Array, h.nv * 4), uv: take(Uint16Array, h.nv * 2), skinIndex: take(Uint8Array, h.nv * 4), skinWeight: take(Uint8Array, h.nv * 4), idx: take(Uint16Array, h.ni) };
    const map = new THREE.Texture(img); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4; map.needsUpdate = true;
    mat = new THREE.MeshStandardMaterial({ map, roughness: 0.86, metalness: 0, side: THREE.DoubleSide });   // (both sides: the tatters and the wings are a single skin)
    head = h; state = 2;
  } catch (e) { state = -1; console.warn('monsters3d: the creatures did not come', e); }
}

// (positions are kept as shares of 2 m)
function geometry(name, lod) {
  const k = name + lod;
  let g = GEO.get(k);
  if (g) return g;
  const [v0, vn, i0, n] = head.items[name].l[lod];
  g = new THREE.BufferGeometry();
  const cut = (key, w, norm) => g.setAttribute(key, new THREE.BufferAttribute(bufs[key].slice(v0 * w, (v0 + vn) * w), w, norm));
  const P = new Float32Array(vn * 3); for (let i = 0; i < vn; i++) for (let c = 0; c < 3; c++) P[i * 3 + c] = bufs.position[(v0 + i) * 4 + c] / 32767 * 2;
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  cut('normal', 4, true); cut('uv', 2, true); cut('skinIndex', 4, false); cut('skinWeight', 4, true);
  g.setIndex(new THREE.BufferAttribute(bufs.idx.slice(i0, i0 + n), 1));
  g.computeBoundingSphere(); g.boundingSphere.radius *= 1.35;   // (with an arm reaching out it is still inside)
  GEO.set(k, g);
  return g;
}

function bonesOf(name) {
  if (name === 'bat') {
    const B = [new THREE.Bone(), new THREE.Bone(), new THREE.Bone(), new THREE.Bone(), new THREE.Bone()], at = [[0, 0, 0], [0.036, 0.016, 0.028], [0.205, 0.026, 0.05], [-0.036, 0.016, 0.028], [-0.205, 0.026, 0.05]], up = [-1, 0, 1, 0, 3];
    B.forEach((b, i) => { b.name = ['body', 'wingL', 'tipL', 'wingR', 'tipR'][i]; const p = up[i] < 0 ? [0, 0, 0] : at[up[i]]; b.position.set(at[i][0] - p[0], at[i][1] - p[1], at[i][2] - p[2]); if (up[i] >= 0) B[up[i]].add(b); });
    return B;
  }
  const J = head.items[name].J;
  const B = head.bones.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
  B.forEach((b, i) => { const p = PARENT[i] < 0 ? [0, 0, 0] : J[head.bones[PARENT[i]]], q = J[b.name]; b.position.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (PARENT[i] >= 0) B[PARENT[i]].add(b); });
  return B;
}

// One creature: root (put where it is and turned by whoever draws it), its bones by name, and its two bodies
export function creature(type, id = 0) {
  const root = new THREE.Group();
  root.userData = { type, id: Math.abs(id | 0), k: 0, sleepK: 0, hitK: 0, reach: 0 };
  return root;
}
function build(root) {
  const U = root.userData, L = LOOKS[U.type], name = L[U.id % L.length];
  if (!L || !head.items[name]) return false;
  const list = bonesOf(name), skel = new THREE.Skeleton(list), inner = new THREE.Group();
  inner.add(list[0]); root.add(inner);
  U.name = name; U.inner = inner; U.list = list; U.B = Object.fromEntries(list.map(b => [b.name, b])); U.skel = skel;
  U.rest = list.map(b => b.position.clone());
  // (nobody quite as tall as the next one, nor walking the same)
  const r = k => { const v = Math.sin((U.id + 1) * k) * 43758.5; return v - Math.floor(v); };
  U.size = name === 'bat' ? 1.15 + r(3.1) * 0.25 : 0.95 + r(3.1) * 0.1; inner.scale.setScalar(U.size);
  U.gait = { limp: r(5.3), lean: r(7.7), arm: r(9.1), head: (r(11.9) - 0.5) * 2, pace: 0.9 + r(2.7) * 0.2 };
  // (the inverses of the rest pose, in the body's own frame: the root may be anywhere already)
  const at = list.map(() => new THREE.Vector3()); list.forEach((b, i) => { at[i].copy(b.position); if (b.parent?.isBone) at[i].add(at[list.indexOf(b.parent)]); skel.boneInverses[i].makeTranslation(-at[i].x, -at[i].y, -at[i].z); });
  U.mesh = [0, 1].map(i => { const m = new THREE.SkinnedMesh(geometry(name, i), mat); m.bind(skel, new THREE.Matrix4()); m.castShadow = true; m.receiveShadow = true; m.visible = i === 0; m.frustumCulled = true; inner.add(m); return m; });
  return true;
}
const E = new THREE.Euler();
const turn = (b, x, y = 0, z = 0) => b && b.quaternion.setFromEuler(E.set(x, y, z));
const lerp = (a, b, k) => a + (b - a) * k;

// Each frame: phase, how far along its walk; speed, m/s; e, the creature (sleep, cool, hurt); near: the distance to whoever it
// goes for (m); far: how far the camera is
export function animate(root, phase, speed, e, dt, t, near = 99, far = 0) {
  const U = root.userData;
  if (!U.mesh) { if (state !== 2 || !build(root)) return; }
  const lod = far > FAR_M ? 1 : 0;
  U.mesh[0].visible = !lod; U.mesh[1].visible = !!lod;
  const B = U.B, G = U.gait, ease = (k, r) => 1 - Math.exp(-k * r);
  if (U.type === 'murcielago') {
    const f = Math.sin(t * 19 + U.id), g = Math.sin(t * 19 + U.id - 0.9);
    turn(B.wingL, 0, 0.12, 0.15 + f * 0.85); turn(B.wingR, 0, -0.12, -0.15 - f * 0.85); turn(B.tipL, 0, 0, g * 0.6); turn(B.tipR, 0, 0, -g * 0.6);
    turn(B.body, -0.25 + 0.1 * Math.sin(t * 2.1 + U.id)); B.body.position.y = -f * 0.035;
    return;
  }
  const dead = U.type === 'esqueleto', walk = (U.walk = lerp(U.walk || 0, Math.min(1, speed / 0.9), ease(dt, 6)));
  U.reach = lerp(U.reach, near < 4.5 && !e.sleep ? 1 : 0, ease(dt, 3));
  U.hitK = lerp(U.hitK, e.hurt > 0.1 ? 1 : 0, ease(dt, e.hurt > 0.1 ? 22 : 7));
  U.sleepK = lerp(U.sleepK, e.sleep ? 1 : 0, ease(dt, 2.5));
  // The bite: from its own clock where it is known (cool jumps up when it bites), or whenever it is on top of somebody
  if (e.cool > (U.cool || 0) + 0.5) U.bite = 0; else if (near < 0.9 && !(U.bite < 1.4)) U.bite = 0;
  U.cool = e.cool || 0; U.bite = Math.min(9, (U.bite ?? 9) + dt);
  const bite = U.bite < 0.55 ? Math.sin(U.bite / 0.55 * Math.PI) : 0;
  const p = phase * 0.62 * G.pace, s = Math.sin(p), c = Math.cos(p), sway = Math.sin(t * 0.9 + U.id * 1.7), br = Math.sin(t * 1.5 + U.id), R = U.reach, H = U.hitK;
  if (dead) {
    // The skeleton: upright and stiff, quick on its feet, its head cocked and its jaw to one side; its arms hang and jerk
    const st = 0.55 * walk, jit = Math.sin(t * 23 + U.id) * 0.02 * walk;
    turn(B.legL, -s * st - 0.04, 0, 0.02); turn(B.legR, s * st - 0.04, 0, -0.02);
    turn(B.shinL, Math.max(0, c) * 0.95 * walk + 0.05); turn(B.shinR, Math.max(0, -c) * 0.95 * walk + 0.05);
    turn(B.footL, s * 0.18 * walk); turn(B.footR, -s * 0.18 * walk);
    turn(B.body, 0.04 + 0.05 * walk, s * 0.1 * walk, c * 0.03 * walk); turn(B.spine, 0.05 + br * 0.008, -s * 0.09 * walk, sway * 0.015); turn(B.torso, 0.06 - H * 0.35 + bite * 0.25, -s * 0.12 * walk + jit, 0);
    turn(B.neck, 0.05, 0, G.head * 0.06); turn(B.head, -0.06 + bite * 0.12, G.head * 0.15 + sway * 0.10, G.head * 0.14 + jit * 2);
    const a = lerp(0, 1.05, R), hit = bite * 0.7;
    turn(B.armL, s * 0.45 * walk - a * (0.75 + 0.2 * G.arm) - hit * 0.6, 0, 0.09 + R * 0.05); turn(B.armR, -s * 0.45 * walk - a - 0.05 - hit * 1.5 + H * 0.4, 0, -0.09 - R * 0.05);
    turn(B.foreL, -0.22 - 0.25 * walk - R * 0.42); turn(B.foreR, -0.22 - 0.25 * walk - R * 0.65 + hit * 0.8);
    turn(B.handL, -0.1 - R * 0.2); turn(B.handR, -0.1 + sway * 0.05);
    B.body.position.y = U.rest[0].y - 0.012 - Math.abs(s) * 0.022 * walk;
  } else {
    // The dead who walk: bent forward, dragging one leg, the head lolling; near somebody both arms come up to grab them
    const L = 0.35 + 0.4 * G.limp, st = 0.42 * walk, dr = 1 - 0.6 * L;   // (how lame the right leg is)
    turn(B.legL, -s * st - 0.12, 0, 0.035); turn(B.legR, s * st * dr - 0.02, -0.12 * L, -0.05);
    turn(B.shinL, Math.max(0, c) * 0.7 * walk + 0.16); turn(B.shinR, Math.max(0, -c) * 0.55 * walk * dr + 0.07);
    turn(B.footL, s * 0.12 * walk - 0.04); turn(B.footR, 0.10 * L * walk, -0.18 * L, 0);
    const lean = 0.14 + 0.14 * G.lean;
    turn(B.body, 0.05 + lean * 0.3 + 0.04 * walk, s * 0.08 * walk, -0.05 * L + c * 0.055 * walk); turn(B.spine, lean * 0.6 + br * 0.012, 0, 0.03 * sway + 0.05 * L); turn(B.torso, lean * 0.7 + bite * 0.3 - H * 0.45, -s * 0.10 * walk + sway * 0.05, -0.05 * c * walk);
    turn(B.neck, -0.02 + bite * 0.25, 0, G.head * 0.12); turn(B.head, 0.06 - lean * 0.9 * R + bite * 0.2 - H * 0.2, G.head * 0.18 + sway * 0.07, G.head * 0.24 + Math.sin(t * 1.1 + U.id * 2) * 0.05);
    const up = R * (1.12 + 0.12 * G.arm), grab = bite * 0.35, w = Math.sin(t * 2.3 + U.id) * 0.07 * R;
    turn(B.armL, -0.10 + s * 0.16 * walk - up - w - grab, R * 0.10, 0.10 + 0.05 * sway - R * 0.05); turn(B.armR, -0.06 - s * 0.12 * walk - up * (0.88 - 0.25 * G.limp) + w - grab, -R * 0.10, -0.12 + R * 0.06);
    turn(B.foreL, -0.28 - 0.18 * G.arm - R * 0.20 - bite * 0.5); turn(B.foreR, -0.16 - R * 0.32 - bite * 0.5);
    turn(B.handL, 0.22 - R * 0.15 + w, 0, 0.05); turn(B.handR, 0.12 + R * 0.12 - w, 0, -0.08);
    B.body.position.y = U.rest[0].y - 0.022 - (0.018 * Math.abs(s) + 0.008) * walk; B.body.position.x = c * 0.022 * walk;
  }
  // Asleep (a job's guard): sitting slumped on the ground, the chin on the chest
  const k = U.sleepK;
  if (k > 0.01) {
    const to = (b, x, y = 0, z = 0) => { if (b) b.quaternion.slerp(Q.setFromEuler(E.set(x, y, z)), k); }, hip = U.rest[0].y;
    to(B.body, -0.12); to(B.spine, 0.22 + br * 0.015); to(B.torso, 0.30 + br * 0.02); to(B.neck, 0.35); to(B.head, 0.38, 0, G.head * 0.15);
    to(B.legL, -1.42, 0, 0.16); to(B.legR, -1.36, 0, -0.18); to(B.shinL, 0.14); to(B.shinR, 0.30); to(B.footL, 0.25); to(B.footR, 0.3);
    to(B.armL, 0.02, 0, 0.16); to(B.armR, -0.12, 0, -0.14); to(B.foreL, -0.3); to(B.foreR, -0.55); to(B.handL, -0.2); to(B.handR, -0.1);
    B.body.position.y = lerp(B.body.position.y, dead ? 0.085 : 0.115, k);
  }
}
const Q = new THREE.Quaternion();

// ---------- dead ----------
// A killed one stays where it fell: its body goes loose (the skeleton, with its joints giving way at once), lies a while and
// sinks into the ground. Kept apart from the living: actors.js calls fall when one of its own goes, and step every frame.
export class Fallen {
  constructor(group) { this.group = group; this.list = []; }
  // root: as animate left it; from: [x, z] whoever hit it, or null; ground(x, z), solids(x, z): as Ragdoll's
  fall(root, from, ground, solids) {
    const U = root.userData;
    if (!U.mesh) return false;
    while (this.list.length >= BODIES) this.drop(this.list[0]);
    this.group.add(root); root.visible = true; root.updateMatrixWorld(true);
    const a = from ? Math.atan2(root.position.x - from[0], root.position.z - from[1]) : root.rotation.y + Math.PI, dead = U.type === 'esqueleto';
    const o = { root, t: 0, y: root.position.y, ground, rag: null };
    if (U.B.legL) {
      const v = dead ? 0.6 : 1.1, r = new Ragdoll({ r: { bones: U.B, root: U.inner } }, ground, [Math.sin(a) * v, dead ? -0.4 : 0.1, Math.cos(a) * v], { node: 'torso', v: [Math.sin(a) * 1.9, 0.3, Math.cos(a) * 1.9] }, solids);
      if (r.ok) o.rag = r;
    } else { o.vx = Math.sin(a) * 0.8; o.vz = Math.cos(a) * 0.8; o.vy = 0.6; }
    this.list.push(o);
    return true;
  }
  step(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i], U = o.root.userData;
      o.t += dt;
      if (o.rag) { o.rag.step(dt); o.rag.apply(); }
      else if (!o.down) {   // (the bat: it tumbles down with its wings folded)
        o.vy -= 9.8 * dt; o.root.position.x += o.vx * dt; o.root.position.z += o.vz * dt; o.root.position.y += o.vy * dt; o.root.rotation.z += dt * 5; o.root.rotation.x += dt * 3;
        const g = o.ground(o.root.position.x, o.root.position.z) + 0.05;
        if (o.root.position.y <= g) { o.root.position.y = g; o.root.rotation.x = 0; o.root.rotation.z = Math.PI * 0.94; o.down = true; }
        const f = Math.min(1, o.t * 3); turn(U.B.wingL, 0, 0.5 * f, 0.3 * f); turn(U.B.wingR, 0, -0.5 * f, -0.3 * f); turn(U.B.tipL, 0, 1.2 * f, 0); turn(U.B.tipR, 0, -1.2 * f, 0);
      }
      if (o.t > LIE_S) { o.root.position.y -= dt * 0.16; if (o.t > LIE_S + SINK_S) this.drop(o); }
    }
  }
  drop(o) { const i = this.list.indexOf(o); if (i >= 0) this.list.splice(i, 1); this.group.remove(o.root); o.root.userData.skel?.dispose(); }
  clear() { while (this.list.length) this.drop(this.list[0]); }
}
export const release = root => root.userData.skel?.dispose();   // (the bones' picture on the card; the shapes and the material are everybody's)
