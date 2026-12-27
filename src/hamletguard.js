// A hamlet's guard (ROADMAP FASE 6): one of its own people with an armband, who walks its street by day, from one end to the
// other by the square, and sleeps at night. Made from the hamlet's id as its residents are (hamletfolk.js, its last one) and
// moved by each game on its own: nothing of it is saved or sent. He knows what each player owes his hamlet (law.js by region)
// and nothing of the village's: a fine, he asks for it; wanted there, he runs after you and, caught, you pay it to him or go
// to Ramiro's cell. Weaker than Ramiro: he sees less far, runs slower, tires sooner, leaves you at the hamlet's edge and a
// getaway costs nothing more. In a shared game each player's own game moves him after that player only. He fights back if he is
// hit (brawl.js, gruff). No law (no office yet, peaceful, ?law=0) or ?recompensaregion=0: he only walks about.
import { Person } from './entities.js';
import { dxOf, nearX } from './world/planet.js';
import { levelOf, minsOf } from './lawrules.js';
import { reportFault } from './faults.js';
import { hud } from './ui/hud.js';
import { t, tList, formatMessage } from './i18n.js';

export const ON_DUTY = [7, 21];                       // the hamlet's hours he walks about
const WALK = 1.15, PAUSE_S = 7, LEGS = [2, 4, 6];       // m/s; a stop at each end; the points of a street he goes by (one every 4 m)
const SIGHT = { fined: 5, wanted: 11, hunted: 16 };   // (Ramiro's: 6, 14, 24)
const SPEED = { wanted: 4.0, hunted: 4.3 };           // (Ramiro's: 4.7, 5.0)
const CATCH_R = 1.1, CATCH_S = 1.2, LOST_S = 8, CHASE_S = 40, ASK_R = 1.6, ASK_FAR = 9, ANSWER_S = 30;
const AGAIN = 15 * 60, REST_S = 90, LOOK_S = 0.5;
const any = k => { const l = tList(k); return l[Math.floor(Math.random() * l.length)] || ''; };

// He: look and name from hamletfolk.js (q), home one of its houses; or null where there is nowhere to walk
export function makeGuard(poi, L, q) {
  const home = L.homes.find(h => !h.empty);   // (the first: never the one for sale, hamlethouses.js)
  if (!home) return null;
  const mid = [poi.x, poi.y], round = [];
  // (up each street that leaves its middle, some 25 m, and back)
  for (const e of L.exits || []) { const l = LEGS.filter(k => k < e.pts.length).map(k => e.pts[k]); if (!l.length) continue; l.forEach((q, i) => round.push([q[0], q[1], i === l.length - 1 ? e.yaw : null])); for (const q of l.slice(0, -1).reverse()) round.push([q[0], q[1], null]); round.push([...mid, null]); }
  if (!round.length) round.push([...mid, null], [mid[0] + 3, mid[1], null]);
  const who = new Person({ x: mid[0], y: mid[1], look: { ...q.look, cloth: '#3c4a3a', pants: '#2e2a2a', outfit: 'larga', armband: true } });
  return Object.assign(who, { name: q.name === 'Ramiro' ? 'Gonzalo' : q.name, trade: 'guard', temper: 'gruff', guard: true, stops: { work: mid, home: home.door, square: mid, mid }, here: false, resident: true, place: poi.key, fid: `hf:${poi.key}:g`, at: null, path: [], hold: 0, duty: { st: 'patrol', round, i: 0, wait: 0, stuck: 0, t: 0, lost: 0, near: 0, lookT: 0, ask: 0, rest: 0 } });
}

// This frame's round of his; false: off duty, his evening is as everybody's (hamletfolk.js). far: nobody near to see him walk
export function driveGuard(places, who, h, far, dt) {
  const g = places.game, D = who.duty;
  if (h < ON_DUTY[0] || h >= ON_DUTY[1]) { if (D.st !== 'patrol') calm(who); if (who.at === 'patrol') { delete who.gait; who.vx = who.vy = 0; } return false; }
  if (who.at === null || far) {
    const q = D.round[D.i % D.round.length];
    who.x = q[0]; who.y = q[1];
    if (D.st !== 'patrol' && D.st !== 'hold') calm(who);
  }
  who.at = 'patrol'; who.here = true; who.path.length = 0;
  if (far) { who.vx = who.vy = 0; return true; }
  try { if (after(g, who, D, dt)) return true; } catch (e) { reportFault(e, 'hamletguard'); calm(who); }
  const p = g.player;
  if (who.hold > 0) { who.hold -= dt; who.vx = who.vy = 0; return true; }
  if (who.talking || D.wait > 0 || Math.hypot(dxOf(p.x, who.x), p.y - who.y) < 0.8) { D.wait -= dt; who.vx = who.vy = 0; return true; }
  const q = D.round[D.i % D.round.length], x0 = who.x, y0 = who.y;
  g.brawl?.step(who, nearX(q[0], who.x), q[1], WALK, dt);
  // (there, or something in the way that he cannot walk round: the next one)
  const there = Math.hypot(dxOf(q[0], who.x), q[1] - who.y) < 0.4;
  D.stuck = there || Math.hypot(who.x - x0, who.y - y0) > WALK * dt * 0.3 ? 0 : D.stuck + dt;
  if (there || D.stuck > 1.5) { D.i = (D.i + 1) % D.round.length; D.stuck = 0; if (there && q[2] !== null) { D.wait = PAUSE_S; who.faceTo(Math.sin(q[2]), Math.cos(q[2])); } }
  return true;
}
function calm(who) { const D = who.duty; D.st = 'patrol'; D.t = D.lost = D.near = 0; delete who.gait; who.vx = who.vy = 0; }
const say = (g, who, k) => { const s = any(k); if (s) g.social?.say(who, formatMessage(s, { name: g.player?.name || '' }), { name: who.name }); };
// What this player owes his hamlet, if its law counts for them now
const owed = (g, who) => (g.law?.counts && g.scene === g.world ? g.law.regionOwes?.(who.place) || 0 : 0);
const free = (g, p) => !p.mount && !p.boat && !p.aboard && !p.sleeping && !p.swim && !p.down && !g.vehicles?.driving;
function sees(g, who, p, range) {
  if (p.inside || g.law?.sheltered?.(p.x, p.y)) return false;
  const d = Math.hypot(dxOf(p.x, who.x), p.y - who.y);
  return d <= range * (p.crouch ? 0.45 : 1) && (d < 2 || g.world.reaches(who.x, who.y, nearX(p.x, who.x), p.y));
}
// The player of this game, owing here: asked, or run after. true: busy with it
function after(g, who, D, dt) {
  const p = g.player;
  if (D.st === 'hold') { who.vx = who.vy = 0; who.faceTo(dxOf(p.x, who.x), p.y - who.y); return true; }
  const n = owed(g, who), lvl = levelOf(n);
  if (D.st === 'patrol') {
    if (!lvl || (D.lookT -= dt) > 0) return false;
    D.lookT = LOOK_S;
    if ((lvl === 'fined' ? D.ask : D.rest) > g.time || who.talking || !free(g, p) || !sees(g, who, p, SIGHT[lvl])) return false;
    D.st = lvl === 'fined' ? 'ask' : 'chase'; D.t = D.lost = D.near = D.wait = 0; who.hold = 0;
    say(g, who, D.st === 'ask' ? 'law.say.ask' : 'law.say.chase');
    if (D.st === 'chase') g.social?.emote(who, 'point', { local: true });
    return true;
  }
  if (!lvl) { calm(who); return false; }   // (paid, or gone by itself)
  const d = Math.hypot(dxOf(p.x, who.x), p.y - who.y), out = g.law.regionAt(p.x, p.y) !== who.place;
  D.t += dt;
  if (D.st === 'ask') {
    if (lvl !== 'fined') { D.st = 'chase'; D.t = 0; return true; }
    if (out || d > ASK_FAR || D.t > 20 || !free(g, p)) { D.ask = g.time + 120; calm(who); return true; }
    g.brawl?.step(who, nearX(p.x, who.x), p.y, WALK * 1.15, dt, ASK_R - 0.3);
    if (d < ASK_R) stop(g, who, n, true);
    return true;
  }
  const seen = sees(g, who, p, SIGHT.hunted + 4);
  D.lost = seen ? 0 : D.lost + dt;
  D.near = d < CATCH_R && seen && free(g, p) ? D.near + dt : Math.max(0, D.near - dt * 0.5);
  if (D.near >= CATCH_S) { stop(g, who, n, false); return true; }
  if (out || D.lost > LOST_S || D.t > CHASE_S) { say(g, who, 'law.guard.lost'); D.rest = g.time + REST_S; calm(who); return true; }
  g.brawl?.step(who, nearX(p.x, who.x), p.y, SPEED[lvl] || SPEED.wanted, dt, 0.8);
  who.gait = who.vx || who.vy ? 2 : 0;
  return true;
}
// He has you: what his hamlet is owed, paid to him; or later (a fine), or Ramiro's cell (law.js 'payrg', 'serve')
async function stop(g, who, n, ask) {
  const L = g.law, D = who.duty, p = g.player;
  // (in a talk, at a window, with something after you: in a while)
  if (!L.freeToAnswer || L.settling || L.waiting || g.windowsOpen || g.build?.on || g.fishing?.state) { if (ask) { D.ask = g.time + 60; calm(who); } else D.near = 0; return; }
  const mins = minsOf(L.arrestCost()), list = [];
  if (g.money >= n) list.push(['payrg', t('law.pay', { n })]);
  list.push(ask ? ['later', t('law.later')] : ['serve', t('law.guard.go', { mins })]);
  const last = list.length - 1;
  D.st = 'hold'; delete who.gait;
  L.settling = true;
  try {
    g.social?.cancel?.(); g.archery?.cancel?.();
    g.busy = true; p.stop();
    if (!ask) g.social?.emote(who, 'arrest', { local: true });
    const text = ask ? formatMessage(any('law.ask.q'), { n, name: p.name }) : t('law.guard.q', { n, mins, place: L.regionName(who.place) });
    const pick = await hud.ask(who.name, text, list.map(q => q[1]), { timeout: ANSWER_S, pick: last });
    const a = list[pick]?.[0] || list[last][0];
    if (g.player === p && p && a !== 'later') L.ask(a, a === 'payrg' ? { rg: who.place, n } : {});
  } catch (e) { reportFault(e, 'hamletguard.stop'); } finally { L.settling = false; g.busy = false; }
  D.ask = g.time + AGAIN; D.rest = g.time + REST_S;
  calm(who);
}
