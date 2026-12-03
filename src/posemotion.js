// How long it takes to get into a pose and out of it (the user, 2026-11-29: «animations when sitting down, lying down and
// getting up»). three/actors.js draws the way between standing and the pose (or between two poses) in this time, for
// anyone (the player, the others, the neighbours: it follows what their pose says, nothing more goes on the network); rest.js
// keeps the player from walking off while they get up (most of it: RISE_LOCK).
export const LYING = new Set(['lie', 'floorLie']);
const DOWN = { sit: 0.7, floorSit: 0.9, bath: 0.9, lie: 1.2, floorLie: 1.0 };
const UP = { sit: 0.6, floorSit: 0.8, bath: 0.8, lie: 1.0, floorLie: 0.9 };
export const RISE_LOCK = 0.8;
// Lying, from the root to the head and to the feet there is less than the body's height: the bed's length (three/actors.js
// slides the body towards its feet by the rest); a child's, by KID_REF. rest.js reads them to put the hip where it was
export const LIE_LEN = 1.36, KID_REF = 0.66;
// Lying low on bedding on the ground: in a tent (rest.js tentLie, h 0.2; a bed's is 0.6). Only kind and h go on the network,
// so the others' tents are known by this too: the way in and out goes ducking through the mouth (three/actors.js)
export const lowLie = pz => pz?.kind === 'lie' && (pz.h ?? 1) < 0.4;
// from, to: pose kinds, or '' standing
export function poseTime(from, to) {
  if (!from) return DOWN[to] ?? 0.7;
  if (!to) return UP[from] ?? 0.6;
  // (on the floor, sitting to lying and back: the trunk hinges about the hip, the legs stay; slower going down onto the
  // elbows and back than a plain pose to pose)
  if (from === 'floorSit' && to === 'floorLie') return 1.1;
  if (from === 'floorLie' && to === 'floorSit') return 1.2;
  return LYING.has(from) !== LYING.has(to) ? 0.9 : 0.6;   // (from one pose to another: sitting up, lying back, another seat)
}
