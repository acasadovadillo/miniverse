// The shapes of the small wild animals (three/fauna3d.js, aves3d.js, reptiles3d.js, sealife3d.js) and of the garden's birds
// (visitors3d.js): modelled in Blender (tools/blender/critters.py) into one small file, asked for the first time any of them is
// seen. No picture: the colour and the shade go in the vertices, so they are drawn with the game's shared paint (geo.js mat).
import * as THREE from 'three';

const URL_ = 'assets/critters/critters.bin?v=1';   // (v: bumped when the file changes, so that no browser goes on with the old one)
const MADE = new Map();
let state = 0, head = null, bufs = null;   // (0 not asked for, 1 loading, 2 here, -1 it failed)
export const crittersReady = () => state === 2;

// sRGB (0..255) to the linear light the paint's colours are in
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

// One shape by its name; left: its mirror image (a left wing). Shared: never dispose of it. Until the file is here it is empty,
// and it draws nothing; then it is filled in place
export function critter(name, left = false) {
  const k = left ? name + '<' : name;
  let g = MADE.get(k);
  if (!g) {
    MADE.set(k, g = new THREE.BufferGeometry());
    g.userData.name = name; g.userData.left = left;
    if (state === 2) fill(g);
  }
  if (!state) load();
  return g;
}
async function load() {
  state = 1;
  try {
    const r = await fetch(URL_);
    if (!r.ok) throw new Error(`critters.bin ${r.status}`);
    const bin = await r.arrayBuffer(), n = new DataView(bin).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n)));
    let at = 4 + n;
    const take = (T, count) => { const a = new T(bin, at, count); at += a.byteLength; return a; };
    bufs = { pos: take(Int16Array, h.nv * 4), nor: take(Int8Array, h.nv * 4), col: take(Uint8Array, h.nv * 4), idx: take(Uint16Array, h.ni) };
    head = h.items; state = 2;
    for (const g of MADE.values()) fill(g);
  } catch (e) { state = -1; console.warn('critters3d: the models of the small animals did not come', e); }
}
function fill(g) {
  const it = head[g.userData.name];
  if (!it) { console.warn('critters3d: no shape', g.userData.name); return; }
  const [s, v0, nv, i0, ni] = it, m = g.userData.left ? -1 : 1, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint16Array(ni);
  for (let i = 0; i < nv; i++) for (let j = 0; j < 3; j++) {
    const k = (v0 + i) * 4 + j, o = i * 3 + j, f = j ? 1 : m;
    pos[o] = bufs.pos[k] / 32767 * s * f; nor[o] = bufs.nor[k] / 127 * f; col[o] = LIN[bufs.col[k]];
  }
  for (let i = 0; i < ni; i += 3) { idx[i] = bufs.idx[i0 + i]; idx[i + 1] = bufs.idx[i0 + i + (m < 0 ? 2 : 1)]; idx[i + 2] = bufs.idx[i0 + i + (m < 0 ? 1 : 2)]; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = null; g.computeBoundingSphere();
}
