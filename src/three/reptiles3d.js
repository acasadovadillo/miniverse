// The crabs, snakes and scorpions of src/reptiles.js, drawn for three/fauna3d.js: instanced meshes painted by vertex (the
// shared paint), one per shape. A snake is a chain of body segments laid along a wave behind its head, so it slithers: the
// wave runs back along it as it goes, it is a tight S while it hisses, and it lies in loose curves at rest. Past FLAP the wave
// stops. All composed in reused objects: no allocation per frame.
import * as THREE from 'three';
import { mergeParts, paint } from './geo.js';

export const RCAP = { crab: 24, snake: 6, scorpion: 8 };
export const RCULL = { crab: 45, snake: 45, scorpion: 35 };
const SEGS = 10, SEG_L = 0.068, FLAP = 30;
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
const ball = (c, ...p) => paint(at(new THREE.SphereGeometry(1, 8, 6), ...p), c);
const stick = (c, r, h, ...p) => paint(at(new THREE.CylinderGeometry(r, r, h, 4), ...p), c);

// A shore crab (a shell some 9 cm across, green-brown, a little larger than life to be seen), facing +z, its feet at 0
function crabGeo() {
  const shell = '#5a5a2e', leg = '#6a6234', claw = '#7a5a30';
  const parts = [ball(shell, 0, 0.045, 0, 0, 0, 0, 0.06, 0.025, 0.048), ball('#8a7a48', 0, 0.035, 0.01, 0, 0, 0, 0.05, 0.015, 0.035),
    ball('#111', 0.018, 0.068, 0.045, 0, 0, 0, 0.007), ball('#111', -0.018, 0.068, 0.045, 0, 0, 0, 0.007),
    ball(claw, 0.05, 0.04, 0.065, 0, 0.4, 0, 0.022, 0.014, 0.03), ball(claw, -0.05, 0.04, 0.065, 0, -0.4, 0, 0.022, 0.014, 0.03)];
  for (let i = 0; i < 4; i++) for (const s of [1, -1]) parts.push(stick(leg, 0.005, 0.07, s * 0.075, 0.025, 0.025 - i * 0.02, 0, 0, s * 1.05));
  return mergeParts(parts);
}
// A yellow desert scorpion (some 8 cm and a tail, drawn a bit larger), its tail curled up over its back, facing +z
function scorpionGeo() {
  const c = '#b89a52', d = '#8a6e38', parts = [ball(c, 0, 0.022, 0, 0, 0, 0, 0.025, 0.012, 0.05), ball(c, 0, 0.022, 0.045, 0, 0, 0, 0.02, 0.011, 0.02)];
  for (let i = 0; i < 5; i++) { const a = i * 0.5; parts.push(ball(d, 0, 0.03 + Math.sin(a) * 0.05, -0.05 - Math.cos(a) * 0.03 + i * 0.006, 0, 0, 0, 0.009)); }
  parts.push(ball('#3a2a18', 0, 0.09, -0.02, 0, 0, 0, 0.007, 0.007, 0.012));   // (the sting)
  for (const s of [1, -1]) {
    parts.push(stick(c, 0.004, 0.05, s * 0.03, 0.02, 0.07, 1.1, s * 0.4, 0), ball(d, s * 0.04, 0.02, 0.095, 0, 0, 0, 0.012, 0.007, 0.018));   // (the pincers)
    for (let i = 0; i < 4; i++) parts.push(stick(c, 0.003, 0.045, s * 0.03, 0.012, 0.02 - i * 0.015, 0, 0, s * 1.1));
  }
  return mergeParts(parts);
}
// A snake's body segment (a slim ellipsoid along +z) and its head; grass snake: olive; viper: grey-brown, a dark zigzag
const seg = (c, dark) => mergeParts([ball(c, 0, 0.022, 0, 0, 0, 0, 0.022, 0.018, 0.045), ...(dark ? [ball(dark, 0, 0.034, 0, 0, 0.6, 0, 0.01, 0.008, 0.03)] : [])]);
function headGeo(c, collar, viper) {
  return mergeParts([ball(c, 0, 0.024, 0.02, 0, 0, 0, viper ? 0.024 : 0.019, 0.015, 0.035), ball(collar, 0, 0.026, -0.012, 0, 0, 0, 0.021, 0.016, 0.012),
    ball('#111', 0.014, 0.033, 0.03, 0, 0, 0, 0.005), ball('#111', -0.014, 0.033, 0.03, 0, 0, 0, 0.005)]);
}

export function reptileMeshes(mk) {
  return {
    crab: mk(crabGeo(), RCAP.crab), scorpion: mk(scorpionGeo(), RCAP.scorpion),
    snakeSeg: mk(seg('#5c6a3a', null), RCAP.snake * SEGS), snakeHead: mk(headGeo('#5c6a3a', '#d8c24a', false), RCAP.snake),
    viperSeg: mk(seg('#8a7a64', '#2e2620'), RCAP.snake * SEGS), viperHead: mk(headGeo('#7a6a54', '#2e2620', true), RCAP.snake),
  };
}
const N = { crab: 0, scorpion: 0, snakeSeg: 0, snakeHead: 0, viperSeg: 0, viperHead: 0 };
export function reptilesBegin() { for (const k in N) N[k] = 0; }
export function reptilesEnd(m) { if (!m.crab) return; for (const k in N) { m[k].count = N[k]; m[k].instanceMatrix.needsUpdate = true; } }

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
const put = (mesh, k) => { if (N[k] < mesh.instanceMatrix.count) mesh.setMatrixAt(N[k]++, M.compose(P, Q, S)); };
// One of them (x: its x near the player's, ground: the ground's height there, d: how far from the player)
export function reptileDraw(m, a, x, ground, d) {
  if (!m.crab) return;
  if (a.kind === 'crab' || a.kind === 'scorpion') {
    const walk = d < FLAP && (a.st === 'walk' || a.st === 'run'), bob = walk ? Math.abs(Math.sin(a.ph)) * 0.006 : 0;
    P.set(x, ground + a.z + bob, a.y); E.set(0, a.yaw, walk ? Math.sin(a.ph * 2) * 0.06 : 0); Q.setFromEuler(E);
    S.set(1, a.kind === 'scorpion' && a.st === 'guard' ? 1.15 : 1, 1);   // (the tail up a little more)
    put(m[a.kind], a.kind);
    return;
  }
  // (a snake: from the head back, each segment on the wave, turned along the line from the one before)
  const v = a.viper, segM = v ? m.viperSeg : m.snakeSeg, headM = v ? m.viperHead : m.snakeHead, sk = v ? 'viperSeg' : 'snakeSeg', hk = v ? 'viperHead' : 'snakeHead';
  if (N[hk] >= RCAP.snake) return;
  const guard = a.st === 'guard', amp = guard ? 0.07 : a.st === 'rest' ? 0.05 : 0.06, ph = d < FLAP ? a.ph : 0, len = v ? 0.85 : 1;
  const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), rx = fz, rz = -fx;
  let px = x, pz = a.y, y0 = ground + a.z, prevOff = 0;
  P.set(px, y0 + (guard ? 0.04 : 0), pz); E.set(guard ? -0.3 : 0, a.yaw, 0); Q.setFromEuler(E); S.set(1, 1, 1);
  put(headM, hk);
  for (let i = 1; i <= SEGS; i++) {
    const s = i * SEG_L * len, off = amp * Math.sin(ph - i * 0.85) * Math.min(1, i / 3), taper = 1 - Math.max(0, i - SEGS + 4) * 0.17;
    const nx = x - fx * s + rx * off, nz = a.y - fz * s + rz * off;
    P.set(nx, y0 + (guard && i < 3 ? 0.03 / i : 0), nz);
    E.set(0, Math.atan2(px - nx, pz - nz), 0); Q.setFromEuler(E); S.set(taper * len, 1, (1 + Math.abs(off - prevOff) * 2) * len);
    put(segM, sk);
    px = nx; pz = nz; prevOff = off;
  }
}
