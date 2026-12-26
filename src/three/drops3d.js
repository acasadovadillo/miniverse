// What falls to the ground when something is felled, mown, mined, hunted or dug up, each thing with its own model (the user's
// request, 2026-12-26: the wood, the ores, the hides... were their icon made a flat piece). They are modelled and baked in
// Blender (tools/blender/drops.py) into one small file of geometry and one picture, so all of them together are one texture and
// four materials. Loaded once, a while after the start; until then a thing is drawn as before (icons.js dropModel, fx.js)
import * as THREE from 'three';

const BASE = 'assets/drops/', V = '1';   // (V: bumped when the files change, so that no browser goes on with the old ones)
let state = 0, head = null, bufs = null, mats = null;   // (0 not asked for, 1 loading, 2 here, -1 it failed)
const GEO = new Map();
export const dropsReady = () => state === 2;
export const hasDrop = id => state === 2 && Object.hasOwn(head.items, id);

// Ask for them (small: the picture at half its size on a phone or a slow card); done() once they can be drawn
export async function loadDrops(done, small = false) {
  if (state) return;
  state = 1;
  try {
    const [bin, img] = await Promise.all([
      fetch(`${BASE}drops.bin?v=${V}`).then(r => { if (!r.ok) throw new Error('drops.bin ' + r.status); return r.arrayBuffer(); }),
      fetch(`${BASE}drops.webp?v=${V}`).then(r => { if (!r.ok) throw new Error('drops.webp ' + r.status); return r.blob(); }).then(picture(small)),
    ]);
    const n = new DataView(bin).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n)));
    let at = 4 + n;
    const take = (T, count) => { const a = new T(bin, at, count); at += a.byteLength; return a; };
    bufs = { pos: take(Int16Array, h.nv * 4), nor: take(Int8Array, h.nv * 4), uv: take(Uint16Array, h.nv * 2), idx: take(Uint16Array, h.ni) };
    head = h;
    const map = new THREE.Texture(img); map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4; map.needsUpdate = true;
    mats = [
      new THREE.MeshStandardMaterial({ map, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ map, roughness: 0.38, metalness: 0.12 }),
      new THREE.MeshStandardMaterial({ map, roughness: 0.8, side: THREE.DoubleSide }),
      new THREE.MeshStandardMaterial({ map, roughness: 0.12, transparent: true, opacity: 0.86, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.16 }),   // (a gem, ice: some of the light goes through it)
    ];
    state = 2;
    done?.();
  } catch (e) { state = -1; console.warn('drops3d: the models of what lies about did not come, their icons stay', e); }
}
// (upside down as Blender's rows go: v runs up in the picture)
const picture = small => async blob => {
  const full = await createImageBitmap(blob, { imageOrientation: 'flipY' });
  if (!small) return full;
  const half = await createImageBitmap(full, { resizeWidth: full.width >> 1, resizeHeight: full.height >> 1, resizeQuality: 'high' });
  full.close?.();
  return half;
};

function geometry(id) {
  let g = GEO.get(id);
  if (g) return g;
  const it = head.items[id], [v0, vn] = it.v, n = it.g.reduce((s, x) => s + x[2], 0);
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

// The model of a thing, centred on the origin and at its size (as dropModel's), or null. Its geometry and materials are shared:
// never dispose of them
export function drop3d(id) {
  if (!hasDrop(id)) return null;
  const it = head.items[id], root = new THREE.Group(), o = new THREE.Mesh(geometry(id), it.g.length > 1 ? it.g.map(([c]) => mats[c]) : mats[it.g[0][0]]);
  o.scale.setScalar(it.s); o.castShadow = true; o.userData.shared = true;
  root.add(o);
  return root;
}
