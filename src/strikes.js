// The strikes of a fist fight (plan B8, C2), shared by the rules (brawl.js) and the body (three/actors.js EMOTES). The keys
// are the gestures' names, which travel (social.js EMOTE_KINDS): 'punch' is the jab (its name since before: an older game
// shows its old straight one), 'hook' the hook, 'cross' the rear hand's straight one.
//   dur    s, the whole gesture (its EMOTES row lasts as long)
//   hit    of dur, the frame the fist reaches: the blow counts then, never on the click (jab 0.13 s, cross 0.20, hook 0.22)
//   arm    the hand that throws it, 0 right, 1 left: the guard is orthodox, the left ahead (a tool in the right hand: only
//          the left's, jab and hook)
//   reach  m centre to centre at which the fist meets the other's chin, for a body of 1.75 m (brawl.js reachOf scales it by
//          the thrower's height; measured on the sheet docs/pruebas-arte/t10/a-golpes.js)
//   push   m the blow shoves who takes it (B12, brawl.js kb), amp how hard it rocks them (C4, actors.js reel), dmg what it
//          takes against a jab's (plan B10.4: cross ×1.3, hook ×1.6, on brawl.js MINE/THEIRS); side: it lands from the
//          side (the hook): who takes it goes off to the thrower's right as much as back (travel)
//   sound  the body of its thud (audio.js punch): low-passed noise at f Hz, d s long, v loud
export const STRIKES = {
  punch: { dur: 0.36, hit: 0.36, arm: 1, reach: 0.86, push: 0.12, amp: 0.7, dmg: 1 },
  cross: { dur: 0.50, hit: 0.40, arm: 0, reach: 0.84, push: 0.22, amp: 1, dmg: 1.3 },
  hook: { dur: 0.52, hit: 0.42, arm: 1, reach: 0.75, push: 0.15, amp: 1.15, dmg: 1.6, side: true },
  // (on somebody knocked out on the ground, plan B13, C7: down on a knee and the fist down onto them; reach from the hip of
  // the one kneeling to the hip of the one lying)
  pound: { dur: 0.80, hit: 0.50, arm: 0, reach: 0.45, push: 0, amp: 0.6, dmg: 1 },
  // (the kick, K on foot: the right sole straight ahead at the belly or the thigh; it shoves more than it hurts, and needs no
  // arm: arm null. Low, onto somebody on the ground: actors.js EMOTES kick)
  kick: { dur: 0.75, hit: 0.42, arm: null, reach: 0.98, push: 0.45, amp: 0.8, dmg: 0.7 },
};
// The chance a neighbour's blow is a kick (brawl.js nextOf)
export const NPC_KICK = 0.12;
// × a blow on the ground thrown with the left fist because the right arm is broken (brawl.js strikeAt)
export const LEFT_POUND = 0.6;
export const SOUND = { punch: [210, 0.07, 0.45], cross: [170, 0.10, 0.6], hook: [150, 0.10, 0.6], pound: [120, 0.14, 0.6], kick: [130, 0.12, 0.6] };
// (the reaches: the plan's 0.90, 0.90 and 0.70 put on MakeHuman bodies, measured: a 1.63 m thrower's jab stopped 9-12 cm off
// the other's face at 0.84, the cross 5 cm at 0.84, the hook 1 cm at 0.70; then the cross 9 cm short at 0.88 against a 1.86 m
// one in guard: 0.84)
// The step in that carries the fist to the other (B8): against somebody standing their ground at most STEP_IN m (the guard's
// planted feet draw it: a longer one lets go of the stance and the fist lands off the chin); against somebody fleeing, or
// running, up to LUNGE m, at LUNGE_V m/s at most (slower, one fleeing at 4.4 m/s can never be caught). Somebody on the
// ground: a blow from DOWN_START m of where the body lies (their hips), a short step in to DOWN_AT before the knee goes down,
// a miss past DOWN_MISS (plan B13: the pound's reach and a little). A blow that reached no nearer than its reach + MISS m
// went into the air
// UPRIGHT: somebody not in their guard (e.fight) stands straight, the chin that much further back: the step in is as much
// longer, and the fist meets the chin (a first jab at a 1.86 m one standing straight stopped 10 cm short)
export const UPRIGHT = 0.07;
export const STEP_IN = 0.25, LUNGE = 0.55, LUNGE_V = 6, MISS = 0.30, DOWN_START = 0.9, DOWN_AT = 0.55, DOWN_MISS = 0.95;
// The series of an empty-handed fighter, and of one with a tool in the right hand
export const SERIES = ['punch', 'cross', 'punch', 'hook'], SERIES_TOOL = ['punch', 'hook'];
// s into a strike when its fist reaches
export const landS = k => (STRIKES[k] ? STRIKES[k].dur * STRIKES[k].hit : 0.14);
// Where a blow sends who takes it, from dir (the unit way from the thrower to them, [x, y]): back, or for one from the side
// (the left hook) off to the thrower's right as much as back
export const travel = (k, dir) => {
  if (!STRIKES[k]?.side) return dir;
  const x = 0.8 * -dir[1] + 0.6 * dir[0], y = 0.8 * dir[0] + 0.6 * dir[1], l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};
// The neighbour's warning before each blow (plan B10): WIND s with the arm drawn back and the aim frozen; after it, REC s
// still (your blows then take REC_HIT times more); a blow counts only within AIM_COS of the way it was aimed (26°: a step
// of 0.41 m aside in the 0.245 s it takes, from a standstill, gets you out of it)
export const WIND = 0.45, REC = 0.5, REC_HIT = 1.25, AIM_COS = 0.90;
// How far a blow shoves who takes it, over how long (plan B12): push m (STRIKES), in KB_T + KB_PER_M·push s, eased out;
// against something right behind them KB_WALL of it; somebody not in their guard (fleeing) KB_LOOSE of it
export const KB_T = 0.18, KB_PER_M = 0.4, KB_WALL = 0.4, KB_LOOSE = 0.5;
export const kbOf = (k, dir, D = STRIKES[k]?.push ?? 0.12) => ({ x: dir[0], y: dir[1], D, t: 0, T: KB_T + KB_PER_M * D });
// m of a shove done by time t of it (ease out)
export const kbAt = (K, t) => K.D * (1 - (1 - Math.min(1, t / K.T)) ** 2);
