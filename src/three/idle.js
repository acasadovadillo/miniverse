// Batch 8 of the people plan (docs/planes/PLAN-personajes-realistas.md): life in the posture. ?idle=0: all as before.
//   the hands: empty, the fingers a little curled (the fist's shape, ingame.js fistMorph, at a fraction), near only; let go
//     with something in the hand, the arms busy, a gesture or swimming
//   the stance: whoever is not a player, standing still for a moment with nothing to do, takes a rest pose of their own (by
//     temper for a neighbour, else by who they are): a hand on the belt, the hands behind the back, clasped in front or the
//     arms crossed, or just hanging; and everyone standing sways slowly from one foot to the other. Any gesture, a tool, a
//     step, sitting or a fight lets it go at once (three/actors.js poseBones, after the shiver, before the head)
//   the face: the warm face (a slight smile, the brows a little up: one shape of the game's few, mh/shape.js EXPR_MIX, in
//     the room of the talking lips' pucker) at rest by temper, more or less by what the village thinks of the player when
//     they look at them (reputation.js), and stronger for a moment on a greeting (wave, nod): the brows' flash
// Drawing only: nothing is sent or saved
import * as THREE from 'three';
import { apagada } from '../opciones.js';

export const IDLE = !apagada('idle');

const rad = d => d * Math.PI / 180;
// The rest poses: per arm, the arm's turns in degrees as the left arm's (x forward -, y, z out +, applied z then y then x;
// the right one mirrored: y and z the other way, as real/persona.js POSTURAS), the forearm's bend (-) and the hand's turns
const STANCES = {
  hang: null,
  belt: { L: { arm: [14, -72, 30], fore: -92, hand: [0, 0, 12] } },
  back: { R: { arm: [15, -125, 10], fore: -82, hand: [0, 0, 0] }, L: { arm: [15, -125, 10], fore: -86, hand: [0, 0, 0] } },
  front: { R: { arm: [-10, -48, 8], fore: -58, hand: [0, 0, 0] }, L: { arm: [-10, -48, 8], fore: -54, hand: [0, 0, 0] } },
  cross: { R: { arm: [-8, -62, 14], fore: -98, hand: [0, 0, 0] }, L: { arm: [-6, -66, 20], fore: -94, hand: [0, 0, 0] } },
};
// (by temper: neighbours.js PEOPLE temper; the rest by a seed of who they are)
const BY_TEMPER = { gruff: ['cross', 'belt'], wry: ['belt', 'back'], kind: ['front', 'back'], cheerful: ['belt', 'hang'], shy: ['front', 'hang'] };
const ANY = ['hang', 'back', 'front', 'belt'], KIDS = ['hang', 'back'];
// The warm face at rest by temper; the player's standing with the village (reputation.js levels, outcast to beloved)
// times it when they look at the player. A greeting adds GREET_UP for GREET_T s, up fast and down slower
const SMILE = { cheerful: 0.36, kind: 0.28, shy: 0.14, wry: 0.2, gruff: 0, other: 0.18 };
const REP_K = [0, 0.5, 1, 1.1, 1.25, 1.4];
const GREET = new Set(['wave', 'nod']), GREET_T = 1.4, GREET_UP = 0.6;
export const RELAX = 0.3, RELAX_KID = 0.22;   // how far the fingers curl at rest (the fist's shape)
const STILL_S = 1.2, IN = 1.1, OUT = 5;   // s standing still before the rest pose; 1/s in, out
const SWAY = 0.009;   // m: the hips' slow sway from one foot to the other

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const seedOf = e => hash(String(e.id ?? e.name ?? '') + '|' + String(e.look?.mh?.preset ?? e.look?.skin ?? ''));
// The stance of somebody (null for nobody: a player, a baby)
export function stanceOf(e, kid) {
  if (e.baby) return null;
  const s = seedOf(e), tp = e.def?.temper, list = kid ? KIDS : BY_TEMPER[tp] || ANY;
  return list[s % list.length];
}
export const smileOf = e => SMILE[e.def?.temper] ?? SMILE.other;

const Q = new THREE.Quaternion(), EU = new THREE.Euler(), TQ = {};
// (each stance's arm turns as quaternions, made once)
const armQ = (st, S) => {
  const k = st + S;
  if (TQ[k] !== undefined) return TQ[k];
  const q = STANCES[st]?.[S === 'L' ? 'L' : 'R'], sg = S === 'L' ? 1 : -1;
  return (TQ[k] = q ? { q: new THREE.Quaternion().setFromEuler(EU.set(rad(q.arm[0]), sg * rad(q.arm[1]), sg * rad(q.arm[2]), 'ZYX')), fore: rad(q.fore), hand: q.hand.map((a, i) => (i ? sg : 1) * rad(a)) } : null);
};

// The rest pose and the sway (P: the RealPerson; free: nothing else is posing them, standing; dt; t the clock). m.idleK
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
  if (!(k > 0.001) || !I.st || I.st === 'hang') return k;
  for (let i = 0; i < 2; i++) {
    const S = i === 0 ? 'R' : 'L', a = armQ(I.st, S);
    if (!a) continue;
    const A = P.arms[i], F = P.fore?.[i], H = P.r?.bones?.['hand' + S];
    A.quaternion.slerp(a.q, k);
    if (F) F.rotation.x += (a.fore - F.rotation.x) * k;
    if (H) { H.rotation.x += (a.hand[0] - H.rotation.x) * k; H.rotation.y += (a.hand[1] - H.rotation.y) * k; H.rotation.z += (a.hand[2] - H.rotation.z) * k; }
  }
  return k;
}

// The face's weights for this frame (F: the person's own object, read by MhBody.face on the next): relax (the hands),
// warm (0..1). hands: the hands are free; looking: they look at the player; rep: the player's level (0..5) or undefined
export function idleFace(F, m, e, P, dt, hands, looking, rep) {
  F.relax = hands ? (P.kid ? RELAX_KID : RELAX) : 0;
  const base = m.idleSmile ?? (m.idleSmile = smileOf(e));
  const want = base * (looking && rep !== undefined ? REP_K[rep] ?? 1 : 1);
  F.rest = (F.rest ?? want) + (want - (F.rest ?? want)) * Math.min(1, dt * 2);
  const em = e.emote, g = em && GREET.has(em.k) && em.t < GREET_T ? em.t / GREET_T : -1;
  F.warm = Math.min(1, F.rest + (g >= 0 ? GREET_UP * Math.min(1, g * 5) * (1 - g) ** 0.6 : 0));
  return F;
}
