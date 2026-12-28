// The people on the pavements (src/passers.js) that are not near enough to have a body of their own: the same looks, taken once from the
// very bodies of the game (their middle distance one, three/mh) in FRAMES moments of a step, kept in a picture and drawn all those of a
// look in one go; the shader walks them by the metres they have gone. Farther than FAR m, one with a fifth of the triangles.
import * as THREE from 'three';
import { RealPerson } from './realperson.js';
import { mhData, shapeReady, requestShape } from './mh/ingame.js';
import { LOOKS, looksNow } from '../passers.js';

const FRAMES = 12, FAR = 24, MANY = 40;
const SKIN = [0.62, 0.52, 0.45], ONE = [1, 1, 1];
const M4 = new THREE.Matrix4(), FR = new THREE.Frustum(), SP = new THREE.Sphere(new THREE.Vector3(), 1.1), V = new THREE.Vector3();

// The far one: the corners of each little cube of m metres, as one
function fewer(pos, idx, m) {
  const at = new Map(), who = new Int32Array(pos.length / 3), rep = [];
  for (let i = 0; i < who.length; i++) { const y = pos[i * 3 + 1], s = y > 1.42 ? m * 0.62 : m, k = (Math.round(pos[i * 3] / s) + 100) * 1e6 + (Math.round(y / s) + 100) * 1e3 + Math.round(pos[i * 3 + 2] / s) + 100; let r = at.get(k); if (r === undefined) { at.set(k, (r = i)); rep.push(i); } who[i] = r; }
  const out = [], had = new Set(); for (let t = 0; t < idx.length; t += 3) { const a = who[idx[t]], b = who[idx[t + 1]], c = who[idx[t + 2]]; if (a === b || b === c || a === c) continue; const lo = Math.min(a, b, c), hi = Math.max(a, b, c), k = lo * 1e10 + (a + b + c - lo - hi) * 1e5 + hi; if (had.has(k)) continue; had.add(k); out.push(a, b, c); }
  return out;
}
function material(tex, nor, w, h) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { fPos: { value: tex }, fNor: { value: nor }, fW: { value: w } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      precision highp sampler2D; uniform sampler2D fPos, fNor; uniform int fW; attribute float aI; attribute vec2 iF; varying float vK;
      ivec2 cell(float f) { int n = int(aI + 0.5) + int(f) * ${h}; return ivec2(n % fW, n / fW); }`)
      // (iF: the moment of the step, 0…${FRAMES}, and how much it walks: standing, the last moment)
      .replace('#include <beginnormal_vertex>', `float f0 = floor(iF.x), f1 = f0 + 1.0 > ${FRAMES}.0 - 0.5 ? 0.0 : f0 + 1.0, ft = iF.x - f0; vec3 objectNormal = normalize(mix(mix(texelFetch(fNor, cell(f0), 0).xyz, texelFetch(fNor, cell(f1), 0).xyz, ft), texelFetch(fNor, cell(${FRAMES}.0), 0).xyz, 1.0 - iF.y) * 2.0 - 1.0);`)
      .replace('#include <begin_vertex>', `vec3 transformed = mix(mix(texelFetch(fPos, cell(f0), 0).xyz, texelFetch(fPos, cell(f1), 0).xyz, ft), texelFetch(fPos, cell(${FRAMES}.0), 0).xyz, 1.0 - iF.y); vK = 0.72 + 0.28 * smoothstep(0.0, 0.9, transformed.y);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vK;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vK;');
  };
  m.customProgramCacheKey = () => `crowd-${h}`;
  return m;
}

export class CrowdView {
  constructor(view) { this.view = view; this.kinds = []; this.group = null; this.stats = { drawn: 0, tris: 0, made: 0 }; }
  // One look a time, a step a frame: its body made (three/mh, a few ms a frame), put on, and its moments taken
  bake(k) {
    const S = (this.kinds[k] ||= { state: 'body' });
    if (S.state === 'done' || S.state === 'none') return false;
    if (S.state === 'body') {
      if (!mhData()) return true;
      S.p ||= new RealPerson(LOOKS[k], { folk: true, world: true });
      if (!S.p.mhWant && !S.p.mhb) { S.state = 'none'; return false; }
      if (!S.p.mhb && !ready(S.p)) return true;
      if (!S.p.mhb && !S.p.wearMh()) return true;
      const low = S.p.mhb.low; if (!low) { S.state = 'none'; S.p.dispose(); S.p = null; return false; }
      S.p.mhLevel = 1; for (let i = 0; i < 40; i++) S.p.animate(1 / 30, 1.3, 0, 1, 1.3 / 30);
      const n = low.geometry.attributes.position.count, w = 256, rows = Math.ceil(n * (FRAMES + 1) / w);
      Object.assign(S, { state: 'frames', f: 0, low, n, w, rows, pos: new Uint16Array(w * rows * 4), nor: new Uint8Array(w * rows * 4), all: new Float32Array(n * 3), len: S.p.r.zancadas[0] * (S.p.mhb.kLeg || 1) });
      return true;
    }
    if (S.state === 'frames') {
      const { p, low, n, f } = S, stand = f === FRAMES;
      if (!S.same) { const at = new Map(), g = low.geometry.attributes.position.array; S.same = new Int32Array(n); for (let i = 0; i < n; i++) { const q = Math.round((g[i * 3] + 1.2) * 1700) * 1.7e7 + Math.round((g[i * 3 + 1] + 0.3) * 1700) * 4096 + Math.round((g[i * 3 + 2] + 1.2) * 1700), h = at.get(q); if (h === undefined) at.set(q, i); S.same[i] = h ?? i; } return true; }   // (the corners that are the same one)
      if (stand) for (let i = 0; i < 30; i++) p.animate(1 / 30, 0, 0, 1, 0); else p.r.seek(f / FRAMES);
      p.mhb.afterPose(); p.root.updateMatrixWorld(true); p.dirty = true; low.skeleton.update();
      const inv = new THREE.Matrix4().copy(low.matrixWorld), P = S.all, idx = low.geometry.index.array, N = new Float32Array(n * 3), H = THREE.DataUtils.toHalfFloat;
      for (let i = 0; i < n; i++) { low.getVertexPosition(i, V).applyMatrix4(inv); P[i * 3] = V.x; P[i * 3 + 1] = V.y; P[i * 3 + 2] = V.z; }
      for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const e of [idx[t], idx[t + 1], idx[t + 2]]) { const o = S.same[e] * 3; N[o] += x; N[o + 1] += y; N[o + 2] += z; } }
      for (let i = 0; i < n; i++) { const o = (f * n + i) * 4, s = S.same[i] * 3, l = Math.hypot(N[s], N[s + 1], N[s + 2]) || 1; S.pos[o] = H(P[i * 3]); S.pos[o + 1] = H(P[i * 3 + 1]); S.pos[o + 2] = H(P[i * 3 + 2]); S.pos[o + 3] = 15360; for (let e = 0; e < 3; e++) S.nor[o + e] = Math.round((N[s + e] / l * 0.5 + 0.5) * 255); }
      if (stand) S.state = 'less'; else S.f++;
      return true;
    }
    if (S.state === 'less') { S.few = fewer(S.all, S.low.geometry.index.array, 0.062); S.state = 'mesh'; return true; }
    this.finish(k, S); return false;
  }
  finish(k, S) {
    const { low, n, w, rows } = S, g0 = low.geometry, lc = g0.attributes.lc, idx = Array.from(g0.index.array), T = (a, type) => { const t = new THREE.DataTexture(a, w, rows, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
    const c = new Float32Array(n * 3), id = new Float32Array(n); // (the skin a little darker and redder: this plain light burns it out)
    for (let i = 0; i < n; i++) { const k = lc.getW(i) > 0.01 ? SKIN : ONE; for (let e = 0; e < 3; e++) c[i * 3 + e] = Math.max(0, lc.array[i * 4 + e]) * k[e]; id[i] = i; }
    const mat = material(T(S.pos, THREE.HalfFloatType), T(S.nor, THREE.UnsignedByteType), w, n), few = S.few;
    if (!this.group) { this.group = new THREE.Group(); this.group.name = 'crowd'; this.view.scene.add(this.group); }
    S.mesh = [idx, few].map((ix, l) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(S.all, 3)); g.setAttribute('normal', new THREE.BufferAttribute(S.all, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aI', new THREE.BufferAttribute(id, 1)); g.setIndex(ix);
      const f = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 2), 2); f.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iF', f);
      const b = new THREE.InstancedMesh(g, mat, MANY); b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); b.frustumCulled = false; b.count = 0; b.visible = false; b.receiveShadow = true; this.group.add(b); return b;
    });
    S.p.dispose(); S.p = S.low = S.pos = S.nor = S.same = S.few = null; S.state = 'done'; this.stats.made++;
  }
  // Is its own body on already? (until then its place in the crowd stays drawn)
  bodyOn(P) { const m = P.e && this.view.actors?.models?.get?.(P.e); return !!m?.person?.mhb && m.root.visible !== false; }
  update(game, scene) {
    const W = game.passers, on = !!W && scene === game.world && W.list.length > 0;
    if (this.group) this.group.visible = on;
    if (!on) return;
    // (the looks not taken yet, one after another)
    if ((this.tick = (this.tick || 0) + 1) % 3 === 0) for (let k = 0, n = looksNow(); k < n; k++) { const S = this.kinds[k]; if (S?.state === 'done' || S?.state === 'none') continue; this.bake(k); break; }
    if (!this.group) return;
    const cam = this.view.camera, p = game.player, ox = Math.round(p.x / 32) * 32, oz = Math.round(p.y / 32) * 32, G = game.world.gen, ready = this.kinds.map((S, k) => (S?.state === 'done' ? k : -1)).filter(k => k >= 0);
    if (!ready.length) return;
    this.group.position.set(ox, 0, oz); M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); FR.setFromProjectionMatrix(M4);
    const n = this.kinds.map(() => [0, 0]); let tris = 0, drawn = 0;
    for (const P of W.list) {
      if (P.held || this.bodyOn(P)) continue;
      const k = this.kinds[P.k]?.state === 'done' ? P.k : ready[P.id % ready.length], S = this.kinds[k];
      if (P.hAt === undefined || Math.abs(P.x - P.hx) + Math.abs(P.y - P.hy) > 0.7) { const h = G.groundAt(P.x, P.y); P.hAt = P.hAt === undefined ? h : P.hAt; P.hTo = h; P.hx = P.x; P.hy = P.y; }
      P.hAt += (P.hTo - P.hAt) * 0.2;
      SP.center.set(P.x, P.hAt + 0.9, P.y); if (!FR.intersectsSphere(SP)) continue;
      const d = Math.hypot(P.x - cam.position.x, P.y - cam.position.z), l = d < FAR ? 0 : 1, b = S.mesh[l], i = n[k][l]; if (i >= MANY) continue; n[k][l]++; drawn++;
      const a = b.instanceMatrix.array, o = i * 16, s = P.ux, c = P.uy, z = 0.965 + (P.id % 997 * 0.618 % 1) * 0.07;   // (some a little taller)
      a[o] = c * z; a[o + 1] = 0; a[o + 2] = -s * z; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = z; a[o + 6] = 0; a[o + 7] = 0; a[o + 8] = s * z; a[o + 9] = 0; a[o + 10] = c * z; a[o + 11] = 0; a[o + 12] = P.x - ox; a[o + 13] = P.hAt; a[o + 14] = P.y - oz; a[o + 15] = 1;
      P.wk = (P.wk ?? 1) + ((P.v > 0.2 ? 1 : 0) - (P.wk ?? 1)) * 0.15;
      const F = b.geometry.attributes.iF.array; F[i * 2] = (P.s / (S.len * z * (P.flee > 0 ? 1.6 : 1))) % 1 * FRAMES; F[i * 2 + 1] = P.wk;
    }
    this.kinds.forEach((S, k) => { if (S.state !== 'done') return; S.mesh.forEach((b, l) => { const c = n[k][l]; b.count = c; b.visible = c > 0; if (!c) return; tris += c * b.geometry.index.count / 3; for (const a of [b.instanceMatrix, b.geometry.attributes.iF]) { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = true; } }); });
    this.stats.drawn = drawn; this.stats.tris = tris;
  }
}
const ready = p => shapeReady(p.look, p.mhWant) || (requestShape(p.look, p.mhWant, 60), false);
