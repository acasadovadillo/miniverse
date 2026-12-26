// Pieces of the handmade models (animals, monsters, tools, boat): unit geometries, materials per
// colour toned down with sobrio() and merging meshes. (They came from the dolls of before, people.js, which are gone:
// they are the same, with the same numbers, so all that looks the same.)
import * as THREE from 'three';
import { mat } from './geo.js';
import { sobrio } from '../arte.js';

// The unit geometries: they are scaled and placed in each piece
export const G = { ball: new THREE.SphereGeometry(1, 18, 14), cone: new THREE.ConeGeometry(1, 1, 10), cyl: new THREE.CylinderGeometry(1, 1, 1, 14), box: new THREE.BoxGeometry(1, 1, 1) };

const cache = new Map();
// (each colour looks toned down with sobrio(), so it does not shout over the sober world; the skin, with { piel: true
// })
export const M = (c, o = {}) => { const k = c + JSON.stringify(o); if (!cache.has(k)) { const { piel, ...rest } = o; cache.set(k, mat({ color: sobrio(c, piel ? 'piel' : undefined), roughness: 0.75, ...rest })); } return cache.get(k); };

export function mesh(geo, m, { p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0] } = {}, parent) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(...p); o.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); o.rotation.set(...r);
  o.castShadow = true;
  parent?.add(o);
  return o;
}

// Merges a group's direct child meshes into one (position, normal and its material's colour). What carries a
// cloth pattern is merged apart, one mesh per cloth and colour, with its texture coordinates. To everything, a little
// shade on what faces down (like the light bouncing off the ground)
const SKIN = mat({ vertexColors: true, roughness: 0.7 }), SHADED = new Map(), WHITE_C = new THREE.Color(1, 1, 1);
// made: an array the merged geometries are pushed to, in order. reuse ({ geos, i, miss }): those of a model built the same
// way before (animals.js finish), taken in the same order instead of merging again, when their vertices are as many as the
// pieces' (if not, merged as always and reuse.miss set)
export function mergeInto(group, made = null, reuse = null) {
  const parts = group.children.filter(o => o.isMesh && !o.userData.keep);   // (keep: it stays apart, with its own material)
  if (parts.length < 2) return;
  const sets = new Map();
  for (const o of parts) { const k = o.material.map ? o.material : SKIN; if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o); }
  for (const [m, list] of sets) {
    const tex = m !== SKIN, had = reuse ? reuse.geos[reuse.i++] : null;
    if (had) {
      let n = 0;
      for (const o of list) n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
      if (n === had.attributes.position.count && !!had.attributes.uv === tex) {
        for (const o of list) group.remove(o);
        if (tex && !SHADED.has(m)) { const c = m.clone(); c.vertexColors = true; SHADED.set(m, c); }
        made?.push(had);
        group.add(new THREE.Mesh(had, tex ? SHADED.get(m) : SKIN));
        continue;
      }
      reuse.miss = true;
    }
    const pos = [], nor = [], col = [], uv = [];
    for (const o of list) {
      o.updateMatrix();
      const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix), c = tex ? WHITE_C : o.material.color;
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
      if (tex) uv.push(...(g.attributes.uv?.array || new Float32Array(g.attributes.position.count * 2)));
      const n = g.attributes.normal, vc = g.attributes.color;   // (if the piece brings its per-vertex colour, that one, instead of the material's)
      for (let i = 0; i < g.attributes.position.count; i++) { const k = 0.8 + 0.2 * (0.5 + 0.5 * n.getY(i)); col.push((vc ? vc.getX(i) : 1) * c.r * k, (vc ? vc.getY(i) : 1) * c.g * k, (vc ? vc.getZ(i) : 1) * c.b * k); }
      group.remove(o);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    if (tex) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    if (tex && !SHADED.has(m)) { const c = m.clone(); c.vertexColors = true; SHADED.set(m, c); }
    made?.push(geo);
    group.add(new THREE.Mesh(geo, tex ? SHADED.get(m) : SKIN));
  }
}
