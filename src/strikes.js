// The strikes of a fist fight (plan B8, C2), shared by the rules (brawl.js) and the body (three/actors.js EMOTES). The keys
// are the gestures' names, which travel (social.js EMOTE_KINDS): 'punch' is the jab (its name since before: an older game
// shows its old straight one), 'hook' the hook, 'cross' the rear hand's straight one.
//   dur    s, the whole gesture (its EMOTES row lasts as long)
//   hit    of dur, the frame the fist reaches: the blow counts then, never on the click (jab 0.13 s, cross 0.20, hook 0.22)
//   arm    the hand that throws it, 0 right, 1 left: the guard is orthodox, the left ahead (a tool in the right hand: only
//          the left's, jab and hook)
//   reach  m centre to centre at which the fist meets the other's chin, for a body of 1.75 m (brawl.js reachOf scales it by
//          the thrower's height; measured on the sheet docs/pruebas-arte/t10/a-golpes.js)
//   push   m the blow shoves who takes it (B12, not yet), amp how hard it rocks them (C4, not yet), dmg what it takes against
//          a jab's; side: it lands from the side (the hook): who takes it goes off to the thrower's right as much as back (travel)
export const STRIKES = {
  punch: { dur: 0.36, hit: 0.36, arm: 1, reach: 0.86, push: 0.12, amp: 0.7, dmg: 1 },
  cross: { dur: 0.50, hit: 0.40, arm: 0, reach: 0.84, push: 0.22, amp: 1, dmg: 1.1 },
  hook: { dur: 0.52, hit: 0.42, arm: 1, reach: 0.75, push: 0.15, amp: 1.15, dmg: 1.15, side: true },
};
// (the reaches: the plan's 0.90, 0.90 and 0.70 put on MakeHuman bodies, measured: a 1.63 m thrower's jab stopped 9-12 cm off
// the other's face at 0.84, the cross 5 cm at 0.84, the hook 1 cm at 0.70; then the cross 9 cm short at 0.88 against a 1.86 m
// one in guard: 0.84)
// The step in that carries the fist to the other (B8): against somebody standing their ground at most STEP_IN m (the guard's
// planted feet draw it: a longer one lets go of the stance and the fist lands off the chin); against somebody fleeing, or
// running, up to LUNGE m, at LUNGE_V m/s at most (slower, one fleeing at 4.4 m/s can never be caught). Somebody on the
// ground: no step, from DOWN_START m of where the body lies, a miss past DOWN_MISS. A blow that reached no nearer than its
// reach + MISS m went into the air
// UPRIGHT: somebody not in their guard (e.fight) stands straight, the chin that much further back: the step in is as much
// longer, and the fist meets the chin (a first jab at a 1.86 m one standing straight stopped 10 cm short)
export const UPRIGHT = 0.07;
export const STEP_IN = 0.25, LUNGE = 0.55, LUNGE_V = 6, MISS = 0.30, DOWN_START = 1.1, DOWN_MISS = 1.3;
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
