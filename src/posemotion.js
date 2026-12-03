// How long it takes to get into a pose and out of it (the user, 2026-11-29: «animations when sitting down, lying down and
// getting up»). three/actors.js draws the way between standing and the pose (or between two poses) in this time, for
// anyone (the player, the others, the neighbours: it follows what their pose says, nothing more goes on the network); rest.js
// keeps the player from walking off while they get up (most of it: RISE_LOCK).
export const LYING = new Set(['lie', 'floorLie']);
// (real times, plan T2.4: a body lowered by its legs takes a second or more; down onto the floor and up off it, longer)
const DOWN = { sit: 1.1, floorSit: 1.6, bath: 1.8, lie: 2.2, floorLie: 2.6 };
const UP = { sit: 1.0, floorSit: 1.7, bath: 1.8, lie: 2.0, floorLie: 2.3 };
// (getting up, the player is held still for this much of the way: by time, not by where the drawn hip is; running lets
// them off for its last third, entities.js riseCut)
export const RISE_LOCK = 0.9;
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
  return 0.9;   // (from one pose to another: sitting up, lying back, another seat)
}
// The way's whole time: through a tent's mouth (low: lowLie), ducking, a quarter longer. three/actors.js trStart draws it in
// this; rest.js stand holds the player for RISE_LOCK of it
export const poseDur = (from, to, low = false) => poseTime(from, to) * (low ? 1.25 : 1);
