// The crabs, snakes and scorpions of src/reptiles.js, drawn for three/fauna3d.js: instanced meshes painted by vertex (the
// shared paint), one per shape. A snake is a chain of body segments laid along a wave behind its head, so it slithers: the
// wave runs back along it as it goes, it is a tight S while it hisses, and it lies in loose curves at rest. Past FLAP the wave
// stops. The frog's hind legs, the seal's fore flippers and the fox's and ibex's legs are instances of their own, set on the body
// each frame: a trot, a hop that kicks out and tucks, a hitch of both flippers (past FLAP they hold still). All composed in
// reused objects: no allocation per frame.
import * as THREE from 'three';
import { mergeParts, paint } from './geo.js';

export const RCAP = { crab: 24, snake: 6, scorpion: 8, frog: 12, seal: 8, arctic_fox: 3, ibex: 12 };
export const RCULL = { crab: 45, snake: 45, scorpion: 35, frog: 30, seal: 95, arctic_fox: 75, ibex: 110 };
// (how high each bobs as it goes, and how much it rolls: a frog's hops, a seal's humping, a trot, the scuttle of the small ones)
const BOB = { crab: 0.006, scorpion: 0.006, frog: 0.05, seal: 0.035, arctic_fox: 0.025, ibex: 0.035 }, ROLL = { crab: 0.06, scorpion: 0.06 };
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

// A common frog (some 8 cm, drawn a bit larger): olive-brown, squat, its hind legs folded, facing +z
function frogGeo() {
  const c = '#6b6436', d = '#4a4426';
  return mergeParts([ball(c, 0, 0.032, 0, -0.25, 0, 0, 0.036, 0.024, 0.055), ball('#a89c6a', 0, 0.022, 0.01, 0, 0, 0, 0.03, 0.014, 0.045),
    ball(d, 0.017, 0.05, 0.035, 0, 0, 0, 0.011), ball(d, -0.017, 0.05, 0.035, 0, 0, 0, 0.011),
    ball('#111', 0.019, 0.054, 0.039, 0, 0, 0, 0.006), ball('#111', -0.019, 0.054, 0.039, 0, 0, 0, 0.006),
    stick(c, 0.005, 0.03, 0.022, 0.012, 0.035, 0, 0, 0.3), stick(c, 0.005, 0.03, -0.022, 0.012, 0.035, 0, 0, -0.3)]);
}
// One hind leg, folded back from the hip (0) along -z: the thigh and the long foot (drawn per frog: it tucks and kicks out)
const frogLegGeo = () => mergeParts([ball('#6b6436', 0, 0, -0.03, 0, 0, 0, 0.016, 0.014, 0.042), ball('#4a4426', 0, -0.006, -0.068, 0, 0, 0, 0.01, 0.006, 0.02)]);
// A ringed seal hauled out (about 1.3 m): grey, darker along the back, a round head, the flippers; facing +z, lying at 0
function sealGeo() {
  const c = '#7d7d78', d = '#4c4c4a', fl = '#3e3e3c';
  return mergeParts([ball(c, 0, 0.19, 0, 0, 0, 0, 0.25, 0.19, 0.6), ball(d, 0, 0.26, -0.03, 0, 0, 0, 0.19, 0.1, 0.5),
    ball(c, 0, 0.27, 0.58, -0.2, 0, 0, 0.14, 0.13, 0.15), ball('#8c8a84', 0, 0.25, 0.71, 0, 0, 0, 0.075, 0.065, 0.065),
    ball('#111', 0.06, 0.31, 0.68, 0, 0, 0, 0.022), ball('#111', -0.06, 0.31, 0.68, 0, 0, 0, 0.022), ball('#222', 0, 0.26, 0.77, 0, 0, 0, 0.018),
    ball(fl, 0.07, 0.1, -0.66, 0, 0.3, 0, 0.05, 0.02, 0.14), ball(fl, -0.07, 0.1, -0.66, 0, -0.3, 0, 0.05, 0.02, 0.14)]);
}
// One fore flipper, hanging from the shoulder (0): drawn per seal (it hitches the body along)
const flipperGeo = () => paint(at(new THREE.SphereGeometry(1, 8, 6), 0, -0.04, 0.02, 0, 0, 0, 0.04, 0.025, 0.11), '#3e3e3c');
// One leg hanging from the hip (0) down to the foot at -h: drawn per animal, it swings
const legGeo = (c, r, h) => stick(c, r, h, 0, -h / 2, 0);
// An arctic fox in its winter coat (about 0.55 m and a bushy tail): white, dark eyes and nose; facing +z, its feet at 0
function arcticFoxGeo() {
  const c = '#ecebe6', d = '#d6d4cc';
  const parts = [ball(c, 0, 0.25, 0, 0, 0, 0, 0.1, 0.1, 0.24), ball(c, 0, 0.32, 0.25, 0, 0, 0, 0.075, 0.07, 0.085),
    ball(d, 0, 0.3, 0.34, 0, 0, 0, 0.034, 0.03, 0.05), ball('#151515', 0, 0.305, 0.385, 0, 0, 0, 0.012),
    ball('#151515', 0.032, 0.345, 0.31, 0, 0, 0, 0.009), ball('#151515', -0.032, 0.345, 0.31, 0, 0, 0, 0.009),
    ball(c, 0.04, 0.4, 0.23, 0, 0, 0.2, 0.026, 0.036, 0.012), ball(c, -0.04, 0.4, 0.23, 0, 0, -0.2, 0.026, 0.036, 0.012),
    ball(c, 0, 0.24, -0.36, -0.5, 0, 0, 0.065, 0.065, 0.19)];
  return mergeParts(parts);   // (the legs: legGeo, LEGS)
}
// An Iberian ibex (about 1.4 m long, 0.75 m at the shoulder): grey-brown, a paler belly, dark legs, the horns curving up and
// back; facing +z, its feet at 0
function ibexGeo() {
  const c = '#8a7458', d = '#4a3c2e', b = '#c2b296';
  const horn = (x) => paint(at(new THREE.TorusGeometry(0.15, 0.022, 4, 10, Math.PI * 0.85), x, 1.05, 0.38, 0, -Math.PI / 2, 0), '#6e6250');
  const parts = [ball(c, 0, 0.63, 0, 0, 0, 0, 0.19, 0.2, 0.42), ball(b, 0, 0.55, 0.02, 0, 0, 0, 0.16, 0.13, 0.34),
    stick(c, 0.08, 0.36, 0, 0.84, 0.36, 0.6), ball(c, 0, 0.98, 0.54, 0.5, 0, 0, 0.075, 0.08, 0.15), ball(d, 0, 0.92, 0.6, 0, 0, 0, 0.03, 0.06, 0.03),
    ball('#111', 0.06, 1.0, 0.55, 0, 0, 0, 0.012), ball('#111', -0.06, 1.0, 0.55, 0, 0, 0, 0.012), ball(d, 0, 0.66, -0.43, 0.6, 0, 0, 0.03, 0.05, 0.03),
    horn(0.04), horn(-0.04)];
  return mergeParts(parts);   // (the legs: legGeo, LEGS)
}

export function reptileMeshes(mk) {
  return {
    crab: mk(crabGeo(), RCAP.crab), scorpion: mk(scorpionGeo(), RCAP.scorpion),
    frog: mk(frogGeo(), RCAP.frog), seal: mk(sealGeo(), RCAP.seal), arctic_fox: mk(arcticFoxGeo(), RCAP.arctic_fox), ibex: mk(ibexGeo(), RCAP.ibex),
    frogLeg: mk(frogLegGeo(), RCAP.frog * 2), sealFlipper: mk(flipperGeo(), RCAP.seal * 2),
    arctic_foxLeg: mk(legGeo('#d6d4cc', 0.02, 0.18), RCAP.arctic_fox * 4), ibexLeg: mk(legGeo('#4a3c2e', 0.035, 0.48), RCAP.ibex * 4),
    snakeSeg: mk(seg('#5c6a3a', null), RCAP.snake * SEGS), snakeHead: mk(headGeo('#5c6a3a', '#d8c24a', false), RCAP.snake),
    viperSeg: mk(seg('#8a7a64', '#2e2620'), RCAP.snake * SEGS), viperHead: mk(headGeo('#7a6a54', '#2e2620', true), RCAP.snake),
  };
}
const N = { crab: 0, scorpion: 0, frog: 0, seal: 0, arctic_fox: 0, ibex: 0, frogLeg: 0, sealFlipper: 0, arctic_foxLeg: 0, ibexLeg: 0, snakeSeg: 0, snakeHead: 0, viperSeg: 0, viperHead: 0 };
export function reptilesBegin() { for (const k in N) N[k] = 0; }
export function reptilesEnd(m) { if (!m.crab) return; for (const k in N) { m[k].count = N[k]; m[k].instanceMatrix.needsUpdate = true; } }

const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler();
const EB = new THREE.Euler(0, 0, 0, 'YXZ'), W = new THREE.Matrix4(), SH = new THREE.Vector3(), LQ = new THREE.Quaternion(), LE = new THREE.Euler(), LS = new THREE.Vector3();
const put = (mesh, k) => { if (N[k] >= mesh.instanceMatrix.count) return false; mesh.setMatrixAt(N[k]++, M.compose(P, Q, S)); return true; };
// A limb of the body just put (M): from its joint SH, turned by LE, stretched along its length by LS
const limb = (mesh, k) => { if (N[k] < mesh.instanceMatrix.count) mesh.setMatrixAt(N[k]++, W.compose(SH, LQ.setFromEuler(LE), LS).premultiply(M)); };
// The legs drawn apart: the hips [x, y, z] (the left ones mirrored) and, for the four-legged, the trot's phases (fore left with
// hind right, then the other pair, as three/animals.js TROT)
const TROT = [0, Math.PI, Math.PI, 0], LEGGED = { frog: 1, seal: 1, arctic_fox: 1, ibex: 1 }, LEGK = { arctic_fox: 'arctic_foxLeg', ibex: 'ibexLeg' };
const HIPS = { arctic_fox: [[0.055, 0.18, 0.15], [-0.055, 0.18, 0.15], [0.055, 0.18, -0.15], [-0.055, 0.18, -0.15]],
  ibex: [[0.1, 0.48, 0.27], [-0.1, 0.48, 0.27], [0.1, 0.48, -0.27], [-0.1, 0.48, -0.27]] };
const SWING = { arctic_fox: [0.35, 0.7], ibex: [0.3, 0.6] };   // (how far a leg swings, rad: walking, running)
// Its legs, from the gait's phase ph (live: near enough to move, walk: going)
function legs(m, a, live, walk) {
  const k = a.kind;
  if (k === 'arctic_fox' || k === 'ibex') {   // (a trot: the diagonal pairs swing together, the lower leg kept straight)
    const amp = live && walk ? SWING[k][a.st === 'run' ? 1 : 0] : 0, H = HIPS[k], key = LEGK[k], mesh = m[key];
    LS.set(1, 1, 1);
    for (let i = 0; i < 4; i++) { SH.set(H[i][0], H[i][1], H[i][2]); LE.set(amp * Math.sin(a.ph + TROT[i]), 0, 0); limb(mesh, key); }
    return;
  }
  if (k === 'frog') {   // (a hop: the hind legs kick out back and down as it springs, and fold under it again to land)
    const kick = live && walk ? Math.max(0, Math.sin(a.ph * 2)) : 0;
    LS.set(1, 1, 1 + kick * 0.9);
    for (let s = 1; s >= -1; s -= 2) { SH.set(s * 0.043, 0.018, 0); LE.set(-0.35 * kick, s * (0.3 - 0.2 * kick), 0); limb(m.frogLeg, 'frogLeg'); }
    return;
  }
  if (k === 'seal' && a.sea) {   // (swimming: the fore flippers stroke in turn, a few strokes and then a glide; spread wider, to steer)
    const amp = live ? 0.12 + 0.6 * Math.max(0, Math.sin(a.ph * 0.23)) : 0;
    LS.set(1, 1, 1);
    for (let s = 1; s >= -1; s -= 2) { SH.set(s * 0.2, 0.12, 0.27); LE.set(Math.sin(a.ph + (s > 0 ? 0 : Math.PI)) * amp, 0, s * 0.95); limb(m.sealFlipper, 'sealFlipper'); }
    return;
  }
  if (k === 'seal') {   // (both fore flippers push together at each hitch; on the dash for the water it slides, the claws pulling in turn)
    const slide = a.st === 'run' && a.wet;
    LS.set(1, 1, 1);
    for (let s = 1; s >= -1; s -= 2) {
      const sw = live && walk ? (slide ? Math.sin(a.ph * 2 + (s > 0 ? 0 : Math.PI)) * 0.45 : Math.sin(a.ph * 2) * 0.55) : 0;
      SH.set(s * 0.2, 0.12, 0.27); LE.set(sw, 0, s * 0.5); limb(m.sealFlipper, 'sealFlipper');
    }
  }
}
// One of them (x: its x near the player's, ground: the ground's height there, d: how far from the player)
export function reptileDraw(m, a, x, ground, d) {
  if (!m.crab) return;
  if (a.kind !== 'snake') {
    if (!m[a.kind]) return;
    const live = d < FLAP, walk = live && (a.st === 'walk' || a.st === 'run'), k = a.kind;
    const slide = k === 'seal' && a.st === 'run' && a.wet, h = walk && !slide ? Math.abs(Math.sin(a.ph)) : 0, bob = h * BOB[k];
    // (a frog tips its nose up as it springs; a seal rocks fore and aft as it humps along, bunching and stretching)
    const pitch = !walk ? 0 : k === 'frog' ? -0.3 * Math.max(0, Math.sin(a.ph * 2)) : k === 'seal' && !slide ? -0.09 * Math.sin(a.ph * 2) : 0;
    P.set(x, ground + a.z + bob, a.y); EB.set(pitch, a.yaw, walk ? Math.sin(a.ph * 2) * (ROLL[k] || 0) : 0); Q.setFromEuler(EB);
    if (k === 'seal' && a.sea) {   // (in the water, reptiles.js swim: it rocks on the top, or goes down nose first; the hind end sculls)
      const w = live ? 1 : 0;
      P.y += w * Math.sin(a.ph * 0.4) * 0.012;
      EB.set(a.pitch, a.yaw + w * 0.05 * Math.sin(a.ph), w * 0.05 * Math.sin(a.ph * 0.5)); Q.setFromEuler(EB);
    }
    S.set(1, k === 'scorpion' && a.st === 'guard' ? 1.15 : 1, k === 'seal' && walk && !slide ? 1 - 0.05 * h : 1);   // (the tail up a little more)
    if (put(m[k], k) && LEGGED[k]) legs(m, a, live, walk);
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
