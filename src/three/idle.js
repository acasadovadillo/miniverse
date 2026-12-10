// Batch 8 of the people plan (docs/planes/PLAN-personajes-realistas.md): life in the posture. ?idle=0: all as before.
//   the hands: the fingers a little curled, more towards the little one, as a hand hangs: part of the game bodies' own shape
//     (mh/ingame.js fistMorph), so it costs nothing to draw and the creator's hands stay as they are; near only
//   the stance: whoever is not a player, standing still for a moment with nothing to do, takes a rest pose of their own (by
//     temper for a neighbour, else by who they are): a hand on the belt, the hands behind the back, clasped in front or the
//     arms crossed, or just hanging; and everyone standing sways slowly from one foot to the other. Any gesture, a tool, a
//     step, sitting or a fight lets it go at once (three/actors.js poseBones, after the shiver, before the head)
//     (Anyone who carries something of their trade, a traveller's staff, pack or creel, keeps the arms hanging; a pregnant
//     belly has no hands through it)
//   the face: the warm face (a slight smile, the brows a little up: one shape of the game's few, mh/shape.js EXPR_MIX, in
//     the room of the talking lips' pucker) at rest by temper, more or less by what the village thinks of the player when
//     they look at them (reputation.js), and stronger for a moment on a greeting (wave, nod): the brows' flash
// Drawing only: nothing is sent or saved
import * as THREE from 'three';
import { apagada } from '../opciones.js';

export const IDLE = !apagada('idle');

const rad = d => d * Math.PI / 180;
// The rest poses, per arm: the ways the upper arm (u) and the forearm (f) point from the chest, as the left one's (x out to
// the side, y up, z ahead; the right one's mirrored), and the hand's turns over the forearm in degrees (x, y, z). By ways and
// not by angles, as a MakeHuman arm's own rest line is another for each body (stanceArm)
export const STANCES = {
  hang: null,
  belt: { L: { u: [0.42, -0.87, -0.2], f: [-0.49, -0.66, 0.58], hand: [0, 0, 0] } },
  back: { R: { u: [0.2, -0.94, -0.28], f: [-0.7, -0.62, -0.36], hand: [0, 0, 0] }, L: { u: [0.2, -0.94, -0.24], f: [-0.68, -0.66, -0.36], hand: [0, 0, 0] } },
  front: { R: { u: [0.18, -0.96, 0.16], f: [-0.58, -0.62, 0.54], hand: [0, 0, 0] }, L: { u: [0.18, -0.96, 0.13], f: [-0.58, -0.66, 0.48], hand: [0, 0, 0] } },
  cross: { R: { u: [0.17, -0.89, 0.42], f: [-0.94, 0.15, 0.27], hand: [0, 0, 0] }, L: { u: [0.24, -0.91, 0.32], f: [-0.96, 0.02, 0.18], hand: [0, 0, 0] } },
};
// (by temper: neighbours.js PEOPLE temper; the rest by a seed of who they are)
const BY_TEMPER = { gruff: ['belt', 'cross'], wry: ['back', 'belt'], kind: ['front', 'back'], cheerful: ['belt', 'hang'], shy: ['front', 'hang'] };
const ANY = ['hang', 'back', 'front', 'belt'], KIDS = ['hang', 'back'];
// The warm face at rest by temper; the player's standing with the village (reputation.js levels, outcast to beloved)
// times it when they look at the player. A greeting adds GREET_UP for GREET_T s, up fast and down slower
const SMILE = { cheerful: 0.45, kind: 0.38, shy: 0.22, wry: 0.28, gruff: 0, other: 0.25 };
const REP_K = [0, 0.5, 1, 1.1, 1.25, 1.4];
const GREET = new Set(['wave', 'nod']), GREET_T = 1.4, GREET_UP = 0.35, WARM_MAX = 0.8, WARM_KID = 0.4;   // (a child's small mouth: past that, its cheeks crease)
export const PLAIN = { warm: 0 };   // (a player's face: only the lips shut at rest, MhBody.face)
// Cross gestures: no smile with them nor for CROSS_S s after them, nor after being provoked or shoved (e.crossAt, ms: social.js)
const SOUR = new Set(['fist', 'dismiss', 'flinch', 'stagger', 'hips']), CROSS_S = 8;
const STILL_S = 1.2, IN = 1.1, OUT = 5;   // s standing still before the rest pose; 1/s in, out
const SWAY = 0.009;   // m: the hips' slow sway from one foot to the other

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const seedOf = e => hash(String(e.id ?? e.name ?? '') + '|' + String(e.look?.mh?.preset ?? e.look?.skin ?? ''));
// (a neighbour's temper, or a traveller's: travellers.js make)
const temperOf = e => e.def?.temper ?? e.temper;
// The stance of somebody (null for nobody: a player, a baby)
export function stanceOf(e, kid) {
  if (e.baby) return null;
  if (e.gear) return 'hang';   // (travellers3d.js dress: what hangs from the hand or the chest would go through a posed arm)
  const s = seedOf(e), list = kid ? KIDS : BY_TEMPER[temperOf(e)] || ANY;
  return list[s % list.length];
}
export const smileOf = e => SMILE[temperOf(e)] ?? SMILE.other;

const V = { x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), u: new THREE.Vector3(), f: new THREE.Vector3() }, M = new THREE.Matrix4(), AHEAD = new THREE.Vector3(0, 0, 1);
// (the turn whose -y is `down` and whose +z is as near `fwd` as it can be: ik.js)
const frame = (down, fwd) => { V.y.copy(down).negate(); V.z.copy(fwd).addScaledVector(down, -fwd.dot(down)).normalize(); V.x.crossVectors(V.y, V.z); return new THREE.Quaternion().setFromRotationMatrix(M.makeBasis(V.x, V.y, V.z)); };
// Arm i's turn and elbow in a stance, for this body's own bones; null when the stance leaves it hanging
function stanceArm(P, st, i) {
  const q = STANCES[st]?.[i === 0 ? 'R' : 'L'], F = P.fore?.[i], sg = i === 0 ? -1 : 1;
  if (!q || !F) return null;
  V.u.set(sg * q.u[0], q.u[1], q.u[2]).normalize(); V.f.set(sg * q.f[0], q.f[1], q.f[2]).normalize();
  const flex = V.u.angleTo(V.f), turn = frame(V.u, V.f);
  turn.multiply(frame(V.u.copy(F.position).normalize(), AHEAD).invert());   // (from the arm's own rest line)
  return { q: turn, fore: -flex, hand: q.hand.map((a, k) => (k ? sg : 1) * rad(a)) };
}

// The rest pose and the sway (P: the RealPerson; free: nothing else is posing them, standing; dt; t the clock). m.idle.k
// eases in after STILL_S still and out at once. Returns how much of it is on
export function idleBones(m, e, P, free, dt, t) {
  const I = (m.idle ||= { k: 0, still: 0, st: undefined, ph: 0, sway: 0 });
  if (I.st === undefined) { I.st = stanceOf(e, P.kid); I.ph = (seedOf(e) % 1000) / 1000 * Math.PI * 2; I.per = 6 + (seedOf(e) % 7) * 0.5; }
  I.still = free ? I.still + dt : 0;
  const want = free && I.still > STILL_S ? 1 : 0;
  I.k = want ? Math.min(1, I.k + dt * IN) : Math.max(0, I.k - dt * OUT);
  // (the sway: whoever stands, the rest pose or not)
  I.sway += ((free ? 1 : 0) - I.sway) * Math.min(1, dt * (free ? 1 : 6));
  if (I.sway > 0.01) {
    const kk = P.kid ? 0.66 : 1, d = SWAY * kk * I.sway * Math.sin(t * Math.PI * 2 / I.per + I.ph), L = Math.max(0.3, P.hipY || 0.9);
    P.body.position.x += d;
    for (const l of P.legs) l.rotation.z -= d / L;   // (the feet stay where they are: each leg turns back by what the hips moved)
    P.torso.rotation.z -= d * 1.6;   // (the shoulders lean back a little over the hips)
  }
  const k = I.k * I.k * (3 - 2 * I.k);
  if (!(k > 0.001) || !STANCES[I.st] || !P.fore?.[0] || (P.belly?.visible && I.st !== 'back')) return k;
  if (I.arms?.of !== P.fore[0].position.y || I.arms.st !== I.st) { I.arms = [stanceArm(P, I.st, 0), stanceArm(P, I.st, 1)]; I.arms.of = P.fore[0].position.y; I.arms.st = I.st; }   // (made again when its MakeHuman body comes on)
  for (let i = 0; i < 2; i++) {
    const a = I.arms[i];
    if (!a) continue;
    const A = P.arms[i], F = P.fore[i], H = P.r?.bones?.[i === 0 ? 'handR' : 'handL'];
    A.quaternion.slerp(a.q, k);
    F.rotation.x += (a.fore - F.rotation.x) * k;
    if (H) { H.rotation.x += (a.hand[0] - H.rotation.x) * k; H.rotation.y += (a.hand[1] - H.rotation.y) * k; H.rotation.z += (a.hand[2] - H.rotation.z) * k; }
  }
  return k;
}

// The face's weight for this frame (F: the person's own object, read by MhBody.face on the next): warm, 0..1. calm: not
// fighting, hurt, lying, shivering or hurrying off (no smile then, nor when cross: SOUR); looking: they look at the player; rep: the player's level (0..5) or undefined
export function idleFace(F, m, e, kid, dt, calm, looking, rep) {
  const em = e.emote, now = performance.now();
  if (em && SOUR.has(em.k)) e.crossAt = now;
  if (now - (e.crossAt ?? -Infinity) < CROSS_S * 1000) calm = false;
  const base = m.idleSmile ?? (m.idleSmile = smileOf(e));
  const want = !calm ? 0 : base * (looking && rep !== undefined ? REP_K[rep] ?? 1 : 1);
  F.rest = (F.rest ?? want) + (want - (F.rest ?? want)) * Math.min(1, dt * (calm ? 2 : 6));
  const g = calm && em && GREET.has(em.k) && em.t < GREET_T ? em.t / GREET_T : -1;
  const up = g >= 0 ? GREET_UP * (1 - g) ** 0.6 : 0;
  F.up = (F.up || 0) + (up - (F.up || 0)) * Math.min(1, dt * (g >= 0 ? 8 : 2.5));   // (the gesture over, it goes away slowly)
  F.warm = Math.min(kid ? WARM_KID : WARM_MAX, F.rest + F.up);
  return F;
}
