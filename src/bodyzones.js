// Blows by body zone between grown people (ROADMAP FASE 4 «Daño por zonas en personas» and «Extremidades rotas»). A fist
// blow that lands (brawl.js land, hurtMe) lands somewhere: the head, the torso, an arm or a leg, by the strike (a hook goes
// for the jaw), by how much higher or lower the other's chin is than the thrower's (brawl.js aimOf: reaching up, fewer
// reach the head) and by how they stand (the guard up: the forearms take what was going to the face; on the ground, a
// blow falls anywhere on the body).
//   head:  hurts more (HEAD_K) and dazes a moment (DAZE s: no blow of their own, no step)
//   arm:   that arm's blows weaker a while (a neighbour: ARM_K for WEAK_S s; you: the bruise, wounds.js armK)
//   leg:   a limp a while (a neighbour: LIMP_K of their speed for LIMP_S s; you: the bruise, wounds.js legSlow)
// A hard blow on an arm or a leg, or a knock-out fall (the hand put out), may break it: wounds.js 'fracture' for you (a broken
// arm throws no punch and holds no two-handed tool, a broken leg runs not: noRun, until splinted and healed); a neighbour's
// the same while it mends (NPC_MEND_S, real time; saved with the world and the same in every game: brawl.js limbs, bones).
// Children are never hurt: nothing here is ever called for a kid (brawl.js target turns them down).
// ?zonas=0: a blow is just its points, as before (a bruise on your head or torso), nothing breaks.
import { apagada } from './opciones.js';

export const ZONAS = !apagada('zonas');
export const HEAD_K = 1.3, DAZE = 0.9;             // × a head blow's damage; s dazed
export const ARM_K = 0.7, WEAK_S = 20;             // × a neighbour's blows with a hit arm, for so many s
export const LIMP_K = 0.7, LIMP_S = 20;            // × a neighbour's speed with a hit leg, for so many s
export const BROKEN_LEG_K = 0.45;               // × a neighbour's speed with a broken leg (walks, never runs; a broken arm: the other's blows only)
export const NPC_MEND_S = 3 * 86400;               // real s a neighbour's broken limb takes to mend (the doctor sets it)
export const KO_BREAK = 0.12;                      // the chance a knock-out fall breaks a forearm
// The tools that need both hands (gather.js: a broken arm cannot swing them)
export const TWO_HANDS = new Set(['hacha', 'pico', 'guadana', 'azada', 'pala', 'sledgehammer']);
// The series with only one arm (strikes.js arm: 0 the right, 1 the left): the left's is SERIES_TOOL, the right's this
export const RIGHT_ONLY = ['cross'];

// Where a blow lands. k: its strike; aim: m the other's chin is above the thrower's (brawl.js aimOf); guard: their guard
// up (fighting, or covering up); down: on the ground. → 'head' | 'torso' | 'arm' | 'leg'
export function zoneOf(k, aim = 0, guard = false, down = false) {
  let head, torso, arm, leg;
  if (down) { head = 0.25; torso = 0.4; arm = 0.2; leg = 0.15; }
  else {
    if (k === 'kick') { const r = Math.random(); return r < 0.55 ? 'torso' : r < 0.9 ? 'leg' : 'arm'; }   // (a kick never gets to the head of somebody standing)
    head = (k === 'hook' ? 0.55 : k === 'cross' ? 0.45 : 0.4) * Math.max(0.4, Math.min(1.5, 1 - aim * 1.5));
    torso = 0.35; arm = 0.1; leg = 0.05;
    if (guard) { arm += head * 0.4; head *= 0.6; }
  }
  let r = Math.random() * (head + torso + arm + leg);
  if ((r -= head) < 0) return 'head';
  if ((r -= torso) < 0) return 'torso';
  return r - arm < 0 ? 'arm' : 'leg';
}
// The chance a blow of n (fight points, brawl.js MINE/THEIRS × its strike) on an arm or a leg breaks it
export const breakChance = (zone, n, down = false) => (zone === 'arm' || zone === 'leg' ? Math.max(0, (n - 16) / 60) * (down ? 1.5 : 1) : 0);
// A wound zone of wounds.js for a blow zone of yours (side: 0 right, 1 left)
const SIDE = ['_r', '_l'];
export function woundZone(zone, side = Math.random() < 0.5 ? 0 : 1) {
  if (zone === 'head') return 'head';
  if (zone === 'torso') return Math.random() < 0.6 ? 'torso' : 'belly';
  if (zone === 'arm') return (Math.random() < 0.5 ? 'upper_arm' : 'forearm') + SIDE[side];
  return (Math.random() < 0.5 ? 'thigh' : 'shin') + SIDE[side];
}
