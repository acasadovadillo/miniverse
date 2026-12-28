// Fist fights (the user, 2026-11-29: GTA's «pelea a puñetazos»). Left click on somebody within reach punches them (never
// with the tool: the fists). Whoever takes enough is knocked out a few seconds (down.js, the body loose) and gets up.
// The first punch needs the cursor on them (2026-12-03): nobody standing in front is hit by a click meant for something
// else; with the guard up, the click goes to whom you are fighting, or into the air. Both hands, in turn (actors.js
// emote); every blow tires (needs.js stamina), and no blow goes through a wall or a fence, either way.
//
// Fists can kill (the user, 2026-12-02: «que puedas matar a puñetazos a alguien, cualquier personaje del juego»): somebody
// knocked out on the ground can be hit again, and after LETHAL of those blows they die: the body stays where it is, loose (a
// down of kind 'dead') and does not get up. Any grown character: every neighbour (Nilo and Ramiro too), the strangers of an
// encounter, the travellers of the roads, the people of the hamlets, the crew's hired hands and the other players. NEVER a
// child or a baby (target: the family's kids are no target at all). Who is dead and until when: deaths.js.
//
// Neighbours: hitting one is a crime (law.js 'assault', seen by them), costs friendship and reputation, and they answer as
// they are (PEOPLE[id].temper): the gruff and the wry fight back, the rest run off calling Ramiro. Ramiro does not fight
// back (the law does: a bounty). The game of whoever started it moves that neighbour while the fight lasts (as law.js moves
// Ramiro) and tells the others where they are ('bw' npc, four times a second; the body of a dead one too, while it lies).
// Killing one, seen by somebody (stealth.js, as a theft is: reputation.js witness) or in the village by day, is the crime
// 'murder' (hunted at once), the village's reputation falls REP_MURDER and the gossip tells it; unseen, only they will
// remember it (neighbors.js greeting: the friendship at nothing and a cold line). A traveller, a hamlet's resident or a
// hired hand: the same rule, without the gossip; their fights are this game's only (as the encounters'), their death is
// the world's. An encounter's stranger: no law at all.
//
// A gun (firearms.js, shot): it hits only who shootable says, never a neighbour of the village, a child or a player. In the head
// it kills at once; elsewhere it is a great blow, and somebody already on the ground dies of it.
//
// Players: a punch that lands on another player counts as it does on a neighbour (the user, 2026-12-02: nobody is challenged
// and nobody has to accept). It takes their fight health, and at nothing they are knocked out; a blow on a knocked-out
// player takes their real health (GROUND_HP: combat.js hurt 'beaten'), so they die and come back by the game's own rules.
// No crime, no reputation. Each game counts what it takes ('bw' hp, from the one who punched).
import { ITEMS } from './items.js';
import { kickLoose } from './dropphysics.js';
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { RAMIRO, OFFICE } from './law.js';
import { RISE_S } from './down.js';
import { DEAD_DAYS, STRANGER_DAYS, TRAVELLER_DAYS, BODY_S, BODY_FAR } from './deaths.js';
import { inBounds } from './world/village.js';
import { apagada } from './opciones.js';
import { nearX } from './world/planet.js';
import { collide } from './physics.js';
import { aabb, rayHits } from './world/fit.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { keyLabel } from './keymap.js';
import { t, tList, formatMessage } from './i18n.js';
import { EVENT } from './senses.js';
import { ZONAS, HEAD_K, DAZE, ARM_K, WEAK_S, LIMP_K, LIMP_S, BROKEN_LEG_K, NPC_MEND_S, KO_BREAK, RIGHT_ONLY, zoneOf, breakChance, woundZone } from './bodyzones.js';
import { STRIKES, SOUND, NPC_KICK, STEP_IN, UPRIGHT, LUNGE, LUNGE_V, MISS, DOWN_START, DOWN_AT, DOWN_MISS, SERIES, SERIES_TOOL, LEFT_POUND, landS, travel, WIND, REC, REC_HIT, AIM_COS, KB_T, KB_PER_M, KB_WALL, KB_LOOSE, kbOf, kbAt } from './strikes.js';

// m: the farthest (centre to centre) a blow is ever begun from: a jab with the step in at somebody fleeing. Who can be hit,
// and from how far, by the strike: strikes.js (STRIKES reach, STEP_IN, LUNGE), startOf
export const REACH = STRIKES.punch.reach * 1.12 + LUNGE;   // (1.12: the longest arm, reachOf)
// (?recompensaregion=0: a hamlet's folk call no law, as before. With it, punching one of them or killing one by day is a crime
// of their hamlet: law.js by region)
const HAMLET_LAW = !apagada('recompensaregion');
const FRONT = 0.35;                 // cos: in front enough
// (the gap between two blows of yours is the strike's own length, strikes.js dur; a click in its last EARLY of it is kept
// and thrown the moment it ends: chaining never cuts a blow)
const EARLY = 0.25;
const NPC_MISS = 0.25;              // m past its reach at which a neighbour's blow went into the air
const SERIES_RESET = 1.2;           // s without a blow, and the series starts again with the jab
const HP = 100, REGEN = 9, REGEN_AFTER = 4;   // fight health, of yours and theirs; what comes back each second after that long
// What a jab takes, yours and a neighbour's (times its strike's dmg, strikes.js: cross ×1.3, hook ×1.6; plan B10: 6-8 of
// yours knock one out in 3-5 s; theirs come with a warning, WIND)
const MINE = [12, 16], THEIRS = [10, 14];
const KO_S = 7, PLAYER_KO_S = 6;   // s on the ground knocked out
// Killing with the fists (how long they are gone and how long the body lies: deaths.js DEAD_DAYS, BODY_S, BODY_FAR)
export const LETHAL = 3;            // blows on somebody knocked out on the ground, and they die
const GROUND_FULL = 12;             // fight points of a whole blow on the ground (a jab's least, MINE): a softer one counts for less (groundK)
const GROUND_KO = 3;                // s more on the ground after each of them: nobody gets up in the middle
export const GROUND_HP = 7;         // real health (of 20) each of them takes from a knocked-out player: three kill
export const REP_MURDER = -150;     // the village's reputation for a murder seen or done in the village by day
const WITNESS_PTS = -60;            // friendship with who saw it
const KICK_MOB = 1.4;               // m: a creature this near in front takes the kick
// Armour under a fist or a kick (combat.js wearArmor): the uses a blow of GROUND_FULL points takes from the piece over where
// it lands, by zone (items.js WEAR_SLOTS; the arms have none)
const ARMOR_FIST = 0.15, ARMOR_AT = { head: 'cabeza', torso: 'encima', leg: 'piernas' };
const STALE = 90;                   // steps without being moved by its owner, and a stranger's fight is forgotten
const STANCE_S = 5;                 // s in the guard after the last punch given or taken
const APART = 16;                   // m: this far from you, a neighbour's fight is over
const FOE_NEAR = 3;                 // m: a foe this near, and a click with nobody under the cursor is a punch at the air
const LOCK_S = 0.12;                // s the body keeps facing the blow after it lands (entities.js faceLock)
const DOWN_STEP = 0.6;              // of a blow on the ground's time to its contact: its step in, before the knee is down
const COST = { punch: 5, cross: 5, hook: 5, pound: 5, kick: 8, air: 3 }, TIRED = 15, TIRED_GAP = 1.4, TIRED_HIT = 0.7;   // stamina per blow (needs.js); under TIRED, slower and softer
const SLOT = 50 * Math.PI / 180;    // the places round you of two or more fighting you, this far apart (seen from you)
const APART_NPC = 0.6;              // m: two fighters never closer (they have no colliders of their own)
const AWAY_S = 4;                   // s: riding, rowing or swimming away from a fight, and it is over
// (speed closes in within 4 m, run is beyond it and fleeing; flee is how long they flee, s. The player's gaits are 1.4, 3.4
// and 5.8 (entities.js GAIT.foot): a fighter runs faster than your stroll and slower than your jog, so jogging gets you away
// and catches one who flees, as with the old 3.2/4.8 and his 4.4)
// (close: their short steps within FAR m of you, back: backing off from nearer than their reach - BACK, both at what the
// guard's planted feet can draw; within their reach ± BAND they stand and only turn to you. every: s between two blows, its
// warning (WIND) and what follows it (REC) apart. flee: s they run from you at most, or till FLEE_FAR m away; give: the wry
// give up at that much fight health, the gruff fight till they fall)
const NPC = { speed: 2.0, run: 3.1, close: 1.1, back: 1.2, every: [0.7, 1.3], flee: 8, calm: 25, give: 14 };   // m/s, s (how near they stand: their jab's reach, reachOf)
const FAR = 2.5, BAND = 0.10, BACK = 0.20, FLEE_FAR = 14;   // m
// A blow taken (plan B9, B10): STUN s with no step, no turn and no blow of their own; the third within CHAIN s does not
// stun (or they would be chained for ever); a fighter may cover up (by temper, COVER), taking COVER_HIT of it and no stun
const STUN = 0.35, CHAIN = 1.2, COVER = { gruff: 0.25, wry: 0.45, stranger: 0.35 }, COVER_HIT = 0.3;
// The weight of a blow that lands (plan C6): both bodies held FREEZE s (FREEZE_KO who knocks out), the shoulder camera jolted
// JOLT_GIVE m giving, JOLT_TAKE m and JOLT_ROLL rad taking (three/engine.js jolt); a knock-out by you, playing alone, a
// moment of slow motion (KO_SLOW_MS, game.js slowScale)
const FREEZE = 0.06, FREEZE_KO = 0.11, JOLT_GIVE = 0.05, JOLT_TAKE = 0.12, JOLT_ROLL = 0.026, KO_SLOW_MS = 350;
// The fight's memory (plan B11): a fight over less than SORE_S s ago is the same fight (no new crime, no new line), their
// health as it was, coming back at REGEN, never under SORE_MIN. Who sees it: the neighbours within CROWD_R m in sight hold
// CROWD_HOLD s and look (the shy and the kind back off to SHY_BACK m), CROWD_SAY of them say something
const SORE_S = 60, SORE_MIN = 25, CROWD_R = 12, CROWD_HOLD = 3, SHY_BACK = 5, CROWD_SAY = 2;
const SEND_S = 0.25, REMOTE_S = 1.2;
const FIGHTERS = new Set(['gruff', 'wry']);
const fights = (id, temper) => FIGHTERS.has(temper) && !(own(PEOPLE, id) && PEOPLE[id].flees);   // (a neighbour who flees whatever his temper: the surgeon)
const TOUGH = new Set(['shepherds', 'woodcutters', 'miners']);   // (the hamlets' trades that hit back)
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// The key of somebody in a fight, and in the record of the dead (deaths.js): a neighbour's id, an encounter's stranger's,
// 'tv:' a traveller, 'wk:' a hired hand, 'hf:' somebody of a hamlet
const keyOf = c => (c.kind !== 'traveller' || c.e.encounter || c.e.fid ? c.id : c.e.hired ? `wk:${c.id}` : `tv:${c.id}`);
const daysOf = id => (own(PEOPLE, id) ? DEAD_DAYS : id.startsWith('tv:') ? TRAVELLER_DAYS : STRANGER_DAYS);
const r2 = v => Math.round(v * 100) / 100;
const any = l => l[Math.floor(Math.random() * l.length)] || '';
const rnd = ([a, b]) => a + Math.random() * (b - a);
const me = () => Profile.id || 'me';
// How much of a whole blow n points are on somebody knocked out (the weak left fist, a kick, a tired one: less)
const groundK = n => (ZONAS ? Math.max(0.25, Math.min(1, n / GROUND_FULL)) : 1);
// A strike's name as another game sends it (an older one sends none: the jab)
const strikeOf = k => (typeof k === 'string' && own(STRIKES, k) ? k : 'punch');
// A body zone as another game sends it (bodyzones.js; an older one sends none: null, and it is chosen here)
const ZONE_SET = new Set(['head', 'torso', 'arm', 'leg']);
// The broken limbs of a save or another game (Brawl.bones), whole and within their limits: id → { arm, leg, until }
const sideIn = s => (s === 0 || s === 1 ? s : -1);
function cleanBones(v) {
  const out = new Map(), now = Date.now() / 1000;
  if (!v || typeof v !== 'object') return out;
  for (const id in v) {
    const b = v[id];
    if (!own(PEOPLE, id) || !Array.isArray(b) || !(b[2] > now)) continue;
    const arm = sideIn(b[0]), leg = sideIn(b[1]);
    if (arm >= 0 || leg >= 0) out.set(id, { arm, leg, until: Math.min(b[2], now + NPC_MEND_S) });
  }
  return out;
}
const BONE_HOLD = 20;   // s one broken here waits to be in the world's record
const bonePose = L => ({ arm: L.arm, fore: true, leg: L.leg, lk: L.leg >= 0 ? 0.8 : 0 });   // (actors.js woundBones)
const zoneIn = z => (ZONAS && ZONE_SET.has(z) ? z : null);

export class Brawl {
  constructor(game) { this.game = game; this.reset(); }
  reset(save = null) {
    this.hp = HP; this.lastHurt = -1e9; this.gapT = 0; this.stanceUntil = -1e9; this.side = 0; this.lastAt = -1e9; this.early = 0; this.queued = null;
    this.npcs = new Map();    // id → what this game does with that neighbour: { n, st: 'fight' | 'flee' | 'ko' | 'up' | 'stand', hp, t, ... }
    this.remote = new Map();  // id → where another game says that neighbour is: { x, y, yaw, run, st, dn, until }
    this.pending = null; this.hitP = null; this.sendT = 0; this.seq = 0; this.tick = 0; this.lastHn = null;
    this.pvp = new Map();     // player id → until when you and they are trading blows (a cursorless punch may go to them)
    this.sore = new Map();    // id → { hp, at, gave }: a fight that ended a moment ago (plan B11)
    this.watch = [];          // neighbours looking at a fight: { n, e: the one hit, until, back: they back off }
    this.slowUntil = 0;       // performance.now() ms: a knock-out's slow motion (game.js slowScale)
    if (this.limbs) for (const L of this.limbs.values()) if (L.e?.woundPose?.fore) L.e.woundPose = null;   // (nobody left held or limping)
    this.limbs = new Map();   // id → a neighbour's broken limb while it mends: { e: null till drawn, arm, leg: side or -1, until: real s, at: game s it broke here } (bodyzones.js)
    this.limbT = 0;
    this.rawBones = save?.npcBones;   // (with ?zonas=0 nothing is broken: kept as it came)
    if (ZONAS) for (const [id, B] of cleanBones(this.rawBones)) this.limbs.set(id, { e: null, ...B, at: -1e9 });
  }
  save(out) { const B = this.bones(); if (B) out.npcBones = B; }
  // The neighbours' broken limbs still mending, as they are saved and shared (livesync.js npcBones): { id: [arm, leg, until] }
  // (arm, leg: the side, 0 right, 1 left, or -1; until: real s). Only theirs: a stranger's is this game's alone
  bones() {
    if (!ZONAS) return this.rawBones ?? null;
    const out = {}, now = Date.now() / 1000;
    for (const [id, L] of this.limbs) if (own(PEOPLE, id) && L.until > now) out[id] = [L.arm, L.leg, Math.round(L.until)];
    return out;
  }
  // (a guest) The world's record from whoever runs it: one broken here a moment ago, not in it yet, stays
  shareBones(v) {
    if (!ZONAS) { this.rawBones = v; return; }
    const B = cleanBones(v);
    for (const [id, L] of this.limbs) if (own(PEOPLE, id) && !B.has(id) && this.game.time - L.at > BONE_HOLD) { if (L.e?.woundPose?.fore) L.e.woundPose = null; this.limbs.delete(id); }
    for (const [id, b] of B) this.addBone(id, b);
  }
  // One broken in another game ('bw' lb), or in the world's record: added to what is known of them, drawn by the next look (update)
  addBone(id, { arm, leg, until }) {
    const L = this.limbs.get(id);
    if (!L) this.limbs.set(id, { e: null, arm, leg, until, at: -1e9 });
    else {
      if (L.arm === arm && L.leg === leg && L.until >= until - 1) return;
      if (L.arm < 0) L.arm = arm; if (L.leg < 0) L.leg = leg;
      L.until = Math.max(L.until, until);
      if (L.e?.woundPose?.fore) L.e.woundPose = null;
    }
    this.limbT = 0;
  }
  get p() { return this.game.player; }
  // (sprinting away, the guard is down: the time after the last blow does not keep it up, a fight going on does: plan C3)
  get stance() { const g = this.game, p = this.p; return !!p && !p.down && ((g.time < this.stanceUntil && !p.sprinting) || [...this.npcs.values()].some(F => F.st === 'fight')); }

  // ---------- your punches ----------
  // Left click (main.js): true when it was a punch (then nothing else is done with the click). The first punch at somebody
  // needs the aim on them (the owner, 2026-12-03: the cursor, or the centre in first person): whoever happens to stand in
  // front of you is never hit by a click meant for the bread, the crop or the lamp. With the guard up, a click with nobody
  // under the cursor goes to the one you are fighting (nearestFoe), or into the air if a foe is near (whiff)
  use() {
    const g = this.game, p = this.p, S = g.social;
    if (!p || p.down || p.mount || p.boat || p.aboard || p.swim || p.pose || g.carry?.held || !S?.can?.() || g.gamemode === 'spectator' || g.scene !== g.world || this.noFist()) return false;
    const c = this.foe();
    if (!c) return this.whiff();
    if (this.busy('use')) return true;
    return this.strikeAt(c);
  }
  // The kick (K on foot, input.js): at whoever the punch would go to (use: the aim on them, or the one you are fighting),
  // a creature in front of you (combat.js), or the air. It needs no arm, only both legs whole. Nothing with ?zonas=0
  kick() {
    const g = this.game, p = this.p, S = g.social;
    if (!ZONAS || !p || p.down || p.mount || p.boat || p.aboard || p.swim || p.pose || g.carry?.held || !S?.can?.()) return false;
    if (this.busy('kick')) return true;
    if (g.combat?.survival && g.combat.wounds?.brokenLeg?.()) { this.gapT = g.time + 0.6; this.early = 0; g.gather?.float?.(t('zones.no_kick'), '#ffd27a'); return true; }
    p.crouch = false;
    const c = this.foe(true);
    if (c) return this.strikeAt(c, true);
    const K = STRIKES.kick, T = landS('kick'), m = g.combat?.monsters?.length ? g.combat.inFront(p, KICK_MOB) : null;
    if (m) { const dx = nearX(m.x, p.x) - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy) || 1; p.face = { x: dx / d, y: dy / d }; p.dir = [dx, dy]; }
    this.gapT = g.time + K.dur * (this.tired() ? TIRED_GAP : 1); this.early = EARLY * K.dur;
    p.lunge = null;
    if (p.face) p.faceLock = { x: p.face.x, y: p.face.y, left: T + LOCK_S };
    S.emote(p, 'kick');
    Audio.swish();
    if (this.stance) this.stanceUntil = g.time + STANCE_S;
    g.needs?.spend(COST.kick, true);
    this.pending = { c: null, m, t: T, k: 'kick' };
    return true;
  }
  // A blow thrown at c (use, kick): the next of the series, the one on the ground, or the kick
  strikeAt(c, kick = false) {
    const g = this.game, p = this.p, S = g.social;
    const [ex, ey] = this.at(c.e), dx = nearX(ex, p.x) - p.x, dy = ey - p.y, d = Math.hypot(dx, dy) || 1, fx = dx / d, fy = dy / d;
    // (the series, jab, cross, jab, hook: its strike, its length and the frame its fist reaches, strikes.js. Somebody knocked
    // out on the ground: down on a knee and the fist onto them, pound, plan B13)
    const down = c.e.down?.kind === 'ko', k = kick ? 'kick' : down ? 'pound' : this.next(d, c), K = STRIKES[k], T = landS(k), reach = this.reachOf(p, k);
    this.gapT = g.time + K.dur * (this.tired() ? TIRED_GAP : 1); this.early = EARLY * K.dur;
    p.face = { x: fx, y: fy }; p.dir = [dx, dy];
    // (the body keeps facing them until the blow lands, whatever the keys say: entities.js; and the blow is judged against
    // that direction, not against where the keys turned you meanwhile)
    p.faceLock = { x: fx, y: fy, left: T + LOCK_S };   // (in game time, as the blow lands: entities.js counts it down)
    // (the step in, plan B8: the fist meets them at its reach, carried by the body till the frame it lands; entities.js lunge.
    // Short against somebody standing their ground, long at somebody running; none at somebody on the ground)
    // (somebody standing straight, out of their guard: their chin further back, the step as much longer, UPRIGHT)
    // (on the ground: a short step to DOWN_AT of their hips, taken before the knee goes down, DOWN_STEP of the blow)
    const up = c.e.fight ? 0 : UPRIGHT, step = down ? Math.max(0, d - DOWN_AT) : c.e.down ? 0 : Math.min((this.fleeing(c) ? LUNGE : STEP_IN) + up, Math.max(0, d - reach + up));
    const Ts = down ? T * DOWN_STEP : T;
    // (left: the metres still to go, so the whole step is taken by the frame the blow lands, however the frames fall)
    p.lunge = step > 0.01 ? { x: fx, y: fy, v: Math.min(LUNGE_V, step / Ts), left: step, until: performance.now() + (Ts + 0.1) * 1000 } : null;
    // (the blow on the ground with the left when the right arm is broken, or holds a tool: actors.js swap; broken, it lands softer)
    const left = k === 'pound' && this.brokenArms() === 1, arm = k === 'pound' && (left || g.inv?.held) ? 1 : K.arm;
    S.emote(p, k, { low: kick && down });
    Audio.swish();   // (the throw's sound, landing or not: plan C6)
    if (p.emote?.k === k) { p.emote.aim = this.aimOf(p, c.e); p.emote.to = c.e; if (left) p.emote.arm = 1; }   // (the fist at their chin, however tall: actors.js EMOTES; to: whom, drawn here, never sent)
    this.stanceUntil = g.time + STANCE_S;
    g.combat?.exert?.(0.15);
    g.needs?.spend(COST[k] ?? COST.punch, true);   // (true: no refill for a moment, as a jump)
    this.pending = { c, t: T, k, fx, fy, arm, w: left ? LEFT_POUND : 1 };
    return true;
  }
  // A blow still being thrown: true (the click is spent). In its last EARLY of it, the click is kept (queued) and thrown the
  // moment it ends (update): a quick double click chains two blows, it never cuts the first
  busy(how) {
    const g = this.game;
    if (g.time >= this.gapT) return false;
    if (g.time >= this.gapT - this.early) this.queued = how;
    return true;
  }
  // The next strike of the series (strikes.js SERIES: with a tool in the right hand, only the left's). A fight's first blow,
  // or one after a pause, is the jab; out of its reach (the hook is shorter), the jab
  // (a broken arm, bodyzones.js: only the other's blows; the left broken, the right's cross)
  next(d, c) {
    const g = this.game, B = this.brokenArms(), L = B === 2 ? RIGHT_ONLY : g.inv?.held || B === 1 ? SERIES_TOOL : SERIES;
    if (g.time - this.lastAt > SERIES_RESET) this.side = 0;
    this.lastAt = g.time;
    const k = L[this.side++ % L.length];
    return !c || c.e.down || d <= this.reachOf(this.p, k) + (this.fleeing(c) ? LUNGE : STEP_IN) ? k : L[0];
  }
  // Your broken arms (wounds.js brokenArms: 1 the right, 2 the left, 3 both; 0 with ?zonas=0 or out of survival)
  brokenArms() { const C = this.game.combat; return ZONAS && C?.survival ? C.wounds?.brokenArms?.() || 0 : 0; }
  // No fist to throw: both arms broken, or the left with a tool in the right hand
  noFist() { const B = this.brokenArms(); return B === 3 || (B === 2 && !!this.game.inv?.held); }
  // Running from you (a neighbour fleeing, or anybody going faster than a jog's start): the long step in
  fleeing(c) {
    const F = c.kind === 'player' ? null : this.npcs.get(keyOf(c));
    return F?.st === 'flee' || Math.hypot(c.e.vx || 0, c.e.vy || 0) > 2.5;
  }
  // How far a blow is begun from at c (centre to centre; lying, from where the body lies): a jab's reach and its step in
  startOf(c) { return c.e.down ? DOWN_START : this.reachOf(this.p, 'punch') + (this.fleeing(c) ? LUNGE : STEP_IN); }   // (never from where the fist could not reach)
  // How far (centre to centre) strike k of e meets the other's chin: strikes.js's, for a body of 1.75 m, by e's height (on
  // the sheet, a-golpes.js: at 0.90 a 1.63 m jab stopped short, a 1.86 m one went into the face)
  reachOf(e, k) { const h = this.game.view3d?.personHeight?.(e, 1.8) ?? 1.8; return (STRIKES[k] || STRIKES.punch).reach * Math.max(0.85, Math.min(1.12, (h - 0.05) / 1.75)); }
  // How much higher the other's chin is than the thrower's (m; on the ground, the body at their hip's height): the strikes
  // aim there (actors.js EMOTES aimUp)
  aimOf(a, b) {
    const v = this.game.view3d, h = e => (v?.personHeight?.(e, 1.6) ?? 1.6) * 0.87;
    return Math.max(-1.1, Math.min(0.4, (b.down ? 0.25 : h(b)) - h(a)));
  }
  // Nobody to hit with a foe near (a neighbour fighting you within FOE_NEAR, or a player you are trading blows with): a
  // punch at the air, never the bread or the tool. Nobody near: false, and the click is the hand's (gather.js; an empty hand
  // with nothing to take punches the air there too: air)
  whiff() {
    const g = this.game, p = this.p, near = e => Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y) < FOE_NEAR;
    const foe = [...this.npcs.values()].some(F => F.st === 'fight' && near(F.n)) || (this.hitP && g.time < this.hitP.until) ||
      g.social.candidates().some(c => c.kind === 'player' && this.pvp.get(c.id) > g.time && near(c.e));
    return foe ? this.air(true) : false;
  }
  // A punch at nothing (gather.js, an empty hand with nothing aimed at; whiff): it swishes when the arm is out. guard: it
  // keeps the guard up (in a fight); an empty hand out of one does not raise it. false where no punch can be thrown
  air(guard = false) {
    const g = this.game, p = this.p;
    if (!p || p.down || p.mount || p.boat || p.aboard || p.swim || p.pose || g.carry?.held || this.noFist()) return false;
    if (this.busy(guard ? 'airGuard' : 'air')) return true;
    // (the series, as the aimed ones: use)
    const k = this.next(0, null);
    this.gapT = g.time + STRIKES[k].dur * (this.tired() ? TIRED_GAP : 1); this.early = EARLY * STRIKES[k].dur;
    p.lunge = null;
    g.social?.emote(p, k);
    Audio.swish();
    if (guard) this.stanceUntil = g.time + STANCE_S;
    g.needs?.spend(COST.air, true);
    this.pending = { c: null, t: landS(k), k };
    return true;
  }
  tired() { const N = this.game.needs; return !!N?.staminaOn && N.stamina < TIRED; }
  // Nothing in between (a wall, a shut door, a fence): no punch goes through, either way
  sees(x0, y0, x1, y1) { const w = this.game.world; return !w?.reaches || w.reaches(x0, y0, nearX(x1, x0), y1, true); }
  // Someone a punch can go to: a neighbour (not asleep or in bed), Nilo, a stranger (a traveller, a hired hand, an
  // encounter's, a hamlet's) or another player, in reach and in sight; knocked out on the ground too (not dead, nor down of
  // anything else). NEVER a child or a baby: the family's kids (kind 'kid') are no target
  target(c) {
    const p = this.p;
    if (!c || !p || c.kind === 'kid' || !this.able(c)) return null;
    const [ex, ey] = this.at(c.e), d = Math.hypot(nearX(ex, p.x) - p.x, ey - p.y);
    return d <= this.startOf(c) && this.sees(p.x, p.y, ex, ey) ? c : null;
  }
  // Somebody there to be punched at all, wherever they are (a kid is: target turns them down, under lets them stand in the
  // way): not hidden, not dead, not down of anything but a knock out, not asleep, not a player riding, rowing or swimming
  able(c) {
    if (!(c.kind === 'npc' || c.kind === 'player' || c.kind === 'traveller' || c.kind === 'kid')) return false;
    if (c.e.hidden || c.e.dead || (c.e.down && c.e.down.kind !== 'ko')) return false;
    if (c.kind === 'player' ? c.e.mount || c.e.boat || c.e.swim : c.e.asleep) return false;
    return true;
  }
  // Where somebody is for a punch: knocked out, where the body lies (three/ragdoll.js: its hips), not where they stood
  at(e) {
    const h = e.down ? this.game.view3d?.actors?.models?.get?.(e)?.rag?.hip : null;
    return h && Number.isFinite(h.x) && Number.isFinite(h.z) && Math.hypot(nearX(h.x, e.x) - e.x, h.z - e.y) < 4 ? [h.x, h.z] : [e.x, e.y];
  }
  // Everybody a punch could go to: whom the greeting lists (social.js candidates: neighbours, Nilo, strangers, players, the
  // people of the hamlets and their traders, and the kids, whom target turns down)
  people() { return this.game.social.candidates(); }
  // Who is under the cursor (in first person, the centre: game.js): the first one the camera's ray cuts, standing (their
  // box, as social.js pick) or knocked out (a low box round where the body lies, at), in sight; then target says whether a
  // punch can go there. A kid in the way, or anybody out of reach, and nobody: null. Nor when the ray meets something
  // else that is used first (game.js aimed: the pile, the barrel, the chest, the door, an animal in front of them): the
  // click was meant for that. (Those who are not there to be punched, able, neither hide anybody nor are hit)
  under() {
    const g = this.game, p = this.p, w = g.world, v = g.view3d, ray = g.rayNow?.();
    if (!ray || !v?.groundY) return null;
    let best = null, bt = Infinity;
    const list = this.people();
    for (const c of list) {
      if (!this.able(c)) continue;
      const [ax, ay] = this.at(c.e), ex = nearX(ax, p.x);
      if (Math.abs(ex - p.x) > REACH + 2 || Math.abs(ay - p.y) > REACH + 2) continue;
      const lying = !!c.e.down, r = lying ? 0.6 : c.kind === 'kid' ? 0.3 : 0.35, gy = v.groundY(w, ex, ay);
      const h = lying ? 0.5 : v.personHeight?.(c.e, c.kind === 'kid' ? 1.1 : 1.5) ?? 1.5;
      const t = rayHits(ray.o, ray.d, { ...aabb(ex - r, ay - r, ex + r, ay + r), y0: gy, y1: gy + h });
      if (t !== null && t < bt && this.sees(p.x, p.y, ex, ay)) { bt = t; best = c; }
    }
    if (!best) return null;
    // (a person aimed at is weighed above, by their own box; anything else nearer along the ray wins the click)
    const a = g.aimed?.();
    if (a && a.t < bt && !(a.e && list.some(c => c.e === a.e))) return null;
    return this.target(best);
  }
  // Whoever a blow would go to now, or null: who is aimed at; with the guard up, the one you are fighting; on a phone, where
  // nothing is aimed at (no cursor), whoever stands in front of you in reach (inFront)
  foe(kick = false) {
    const g = this.game;
    if (g.scene !== g.world) return null;
    return (g.mouse?.in ? this.under() : null) || (this.stance ? this.nearestFoe() : null) || (g.touchCtx ? this.inFront(kick) : null);
  }
  // (a phone) The nearest one in front of you that a blow reaches: with the hands empty, a weapon or a tool in them, and nothing
  // else there that they would take (the crop, the bush, the soil or the lamp comes first); a kick, whatever they hold
  inFront(kick = false) {
    const g = this.game, p = this.p, held = g.inv?.held, T = g.gather?.target, fx = p.face?.x ?? 0, fy = p.face?.y ?? 1;
    const def = held && ITEMS[held.id], takes = !!(T?.obj || T?.use || (held && T?.ok));
    if (!kick && !def?.weapon && ((held && !def?.tool) || takes)) return null;
    let best = null, bd = Infinity;
    for (const c of this.people()) {
      if (!this.target(c)) continue;
      const [ex, ey] = this.at(c.e), dx = nearX(ex, p.x) - p.x, dy = ey - p.y, d = Math.hypot(dx, dy);
      if (d >= bd || (d > 0.4 && (dx * fx + dy * fy) / d < FRONT)) continue;
      bd = d; best = c;
    }
    return best;
  }
  // With the guard up and nobody under the cursor: the one you are fighting, in front of you and in reach. Standing first
  // (a neighbour fighting you, then one fleeing or getting up, or the player you are trading blows with), a body knocked out
  // on the ground only when nobody stands in reach; nearest first. Never somebody not in the fight yet (the first punch is
  // aimed: use)
  nearestFoe() {
    const g = this.game, p = this.p, fx = p.face?.x ?? 0, fy = p.face?.y ?? 1;
    let best = null, bk = Infinity;
    for (const c of this.people()) {
      const F = c.kind === 'player' ? null : this.npcs.get(keyOf(c));
      const rank = c.kind === 'player' ? (this.pvp.get(c.id) > g.time ? (c.e.down ? 2 : 0) : -1) : !F || F.n !== c.e || F.st === 'dead' ? -1 : F.st === 'ko' ? 2 : F.st === 'fight' ? 0 : 1;
      if (rank < 0 || !this.target(c)) continue;
      const [ex, ey] = this.at(c.e), dx = nearX(ex, p.x) - p.x, dy = ey - p.y, d = Math.hypot(dx, dy);
      if (d > 0.4 && (dx * fx + dy * fy) / d < FRONT) continue;
      if (rank * 10 + d < bk) { bk = rank * 10 + d; best = c; }
    }
    return best;
  }
  // The punch lands, if they are still there
  // (against the direction it was thrown in, P.fx/P.fy: what the keys did meanwhile does not count)
  // (the swish was the throw's, use: a blow into the air makes no other sound; one that lands, the thud of its strike, a grunt
  // from who takes it, both bodies held a moment and the camera jolted along it, plan C6)
  land(P) {
    const g = this.game, p = this.p, c = P.c;
    // (a kick at a creature, if it is still in front: as a bare hand's blow, combat.js land)
    if (P.m && g.combat?.monsters?.length && g.combat.inFront(p, KICK_MOB + 0.3) === P.m) g.combat.land(P.m, null, null);
    if (!c && !P.m && P.k === 'kick' && !kickLoose(g, p)) g.loosebig?.kick(p);   // (nobody there: what lies in front of the boot)
    if (!c) return;   // (a punch at the air: air)
    // (the fist reached no nearer than its reach and a little: it went into the air; on the ground, from where the body lies)
    const e = c.e, [ex, ey] = this.at(e), dx = nearX(ex, p.x) - p.x, dy = ey - p.y, d = Math.hypot(dx, dy) || 1, K = STRIKES[P.k] || STRIKES.punch;
    if (d > (e.down ? DOWN_MISS : this.reachOf(p, P.k) + MISS) || (d > 0.4 && (dx * P.fx + dy * P.fy) / d < FRONT) || e.dead || e.hidden || (e.down && e.down.kind !== 'ko') || !this.sees(p.x, p.y, ex, ey)) return;   // (it went into the air)
    Audio.punch(...(SOUND[P.k] || SOUND.punch));
    this.grunt(e, 0.9);
    if (g.scene === g.world) g.wildlife?.noise?.(p.x, p.y, EVENT.shout);
    // (where it lands, bodyzones.js: by the strike, how high their chin is and their guard; a hurt arm of yours hits softer)
    const z = ZONAS ? zoneOf(P.k, this.aimOf(p, e), !!e.fight, !!e.down) : null, armK = ZONAS && P.arm !== null && g.combat?.survival ? g.combat.wounds?.armK?.(P.arm) ?? 1 : 1;
    const n = Math.round(rnd(MINE) * K.dmg * (this.tired() ? TIRED_HIT : 1) * armK * (P.w ?? 1)), dir = travel(P.k, [dx / d, dy / d]);   // (a hook sends them aside)
    const was = !!e.down;
    if (c.kind === 'player') this.hitPlayer(c, n, dir, P.k, z);
    else this.hitNpc(c, n, dir, null, P.k, z);
    // (who falls is the ragdoll's: only the one who hit is held, a little longer)
    this.freeze(p, !was && e.down ? FREEZE_KO : FREEZE); if (!e.down) this.freeze(e, FREEZE);
    g.view3d?.jolt?.(P.fx, P.fy, JOLT_GIVE);
  }
  // Hold somebody's bones as drawn s seconds (actors.js m.freeze: the blow's hit-stop, each body its own; the world goes on)
  freeze(e, s) { const m = this.game.view3d?.actors?.models?.get?.(e); if (m) m.freeze = Math.max(m.freeze || 0, s); }
  // A grunt from somebody who takes a blow, or throws one (their voice, audio.js; as loud as they are near)
  grunt(e, v = 1) {
    const p = this.p;
    if (!e || !p) return;
    const d = e === p ? 0 : Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y);
    if (d > 14) return;
    Audio.voice((e.look?.sex === 'chica' ? 205 : 118) * 0.85, 1, v * (1 - d / 14), Math.floor(Math.random() * 1e5));
  }
  // Somebody takes a blow (plan C4): the reel of their body, from where it came (actors.js reel), and the blow they were
  // throwing, or getting ready to, is gone (plan B9)
  hitOn(e, dir, k, pow = STRIKES[k]?.amp ?? 1) {
    e.hit = { seq: (e.hit?.seq || 0) + 1, dx: dir[0], dy: dir[1], pow, at: performance.now() };
    if (STRIKES[e.emote?.k] || e.emote?.k === 'windup') delete e.emote;
  }

  // ---------- neighbours ----------
  // Can a shot hit them? The strangers only: the roads' travellers, an encounter's, an outlaw, a hamlet's, a hired hand
  shootable(c) { return c.kind === 'traveller' && !c.e.kid && !c.e.baby && !own(PEOPLE, keyOf(c)) && this.able(c); }
  // Your shot hits them (d: the way it flew; n: fight points; z: where, bodyzones.js, or the head: dead at once)
  shot(c, n, d, z) {
    if (!this.shootable(c)) return;
    const l = Math.hypot(d[0], d[2]) || 1;
    this.grunt(c.e);
    this.hitNpc(c, Math.max(1, Math.round(n)), [d[0] / l, d[2] / l], null, 'punch', z, z === 'head' ? 2 : 1);
  }
  // by: the player whose punch it is, told by their game ('hn': this game moves that neighbour); null, yours. k: the strike
  // z: the body zone it lands on (bodyzones.js; null: chosen here, or none with ?zonas=0)
  // gun: 1 a shot, 2 a shot in the head (shot)
  hitNpc(c, n, dir, by = null, k = 'punch', z = null, gun = 0) {
    const g = this.game, id = keyOf(c), e = c.e;
    if (e.passer) g.passers?.take(e.passer);   // (another game moved them till now: this one does, townshare.js)
    // (another game moves them now: it is told, and it counts the punch)
    const R = this.remote.get(id);
    if (R && g.time <= R.until) { this.send({ a: 'hn', id, n, dx: r2(dir[0]), dy: r2(dir[1]), k, z: z || undefined }); this.lastHn = { id, t: g.time }; if (!e.down) this.hitOn(e, dir, k); return; }
    let F = this.npcs.get(id);
    // (stranger: of an encounter on the road, no law, no village, encounters.js; known: a neighbour, with the law and a friendship)
    // (first: a new fight. One that ended under SORE_S ago goes on: their health as it was, no new crime, no new line, B11)
    const S = F ? null : this.sore.get(id), same = !!S && g.time - S.at <= SORE_S, first = !F && !same, stranger = !!e.encounter, known = own(PEOPLE, id);
    if (!F) {
      const temper = known ? (id === RAMIRO ? 'law' : PEOPLE[id].temper || 'kind') : e.temper || (e.hired || TOUGH.has(e.trade) ? 'gruff' : 'kind');
      const hp = same ? Math.max(SORE_MIN, Math.min(HP, S.hp + REGEN * (g.time - S.at))) : HP;
      F = { id, n: e, hp, st: id === 'nilo' ? 'stand' : same && S.gave ? 'flee' : fights(id, temper) ? 'fight' : id === RAMIRO ? 'stand' : 'flee', temper, t: 0, hitAt: g.time, punchT: rnd(NPC.every), seq: 0, tick: this.tick, v: 0 };
      // (already on the ground, knocked out by somebody else: an encounter's loser. They stay there)
      if (e.down?.kind === 'ko') Object.assign(F, { st: 'ko', hp: 0, t: KO_S });
      e.bid = id;
      this.npcs.set(id, F);
      this.take(F);
    }
    if (F.st === 'dead') return;
    if (gun === 2 || (gun && F.st === 'ko')) { this.crowd(e); this.kill(F, c, dir, by); return; }   // (murdered: the law and who saw it)
    let zone = ZONAS ? zoneIn(z) || zoneOf(k, 0, F.st === 'fight', F.st === 'ko') : null;
    if (F.st === 'ko') { if (zone) this.zoneNpc(F, zone, n, true); this.ground(F, c, dir, by, groundK(n)); return; }
    // (plan B9, B10: who is throwing, or getting ready to, loses that blow; caught after their own, it hurts more; the third
    // within CHAIN does not stun; a fighter not busy with a blow may cover up, by temper)
    const T = g.time, busy = F.wind > 0 || F.landT !== undefined;
    F.recent = (F.recent || []).filter(t0 => T - t0 < CHAIN); F.recent.push(T);
    const cover = !gun && F.st === 'fight' && !busy && F.recent.length >= 2 && Math.random() < (COVER[F.temper] ?? COVER.stranger);
    if (cover && zone) zone = 'arm';   // (covered up: the forearms take it)
    n = Math.round(n * (F.rec > 0 ? REC_HIT : 1) * (cover ? COVER_HIT : 1) * (zone === 'head' ? HEAD_K : 1));
    F.hp -= n; F.hitAt = T; F.calm = 0;
    if (F.st === 'stand' && id !== 'nilo' && id !== RAMIRO) F.st = fights(id, F.temper) ? 'fight' : 'flee';
    if (first || F.st === 'flee') F.fleeT = NPC.flee;
    // (the crime, the friendship and the village: once per fight, and again for a knock out)
    if (first && known) {
      g.law?.assaulted?.(id, e);
      g.rep?.change?.(-6, 'assault');
      if (id !== 'nilo') g.neighbors?.addPoints?.(id, -40);
      g.gossip?.news?.('assault', id);   // (they tell it: gossip.js)
      this.line(F, F.st === 'fight' ? 'brawl.npc.fight' : 'brawl.npc.flee');
    } else if (first && !stranger) {
      this.line(F, F.st === 'fight' ? 'brawl.npc.fight' : 'brawl.far.flee');
      if (HAMLET_LAW && e.place && !e.hired) g.law?.assaulted?.(id, e);   // (a hamlet's own: its law, law.js by region)
    }   // (a traveller, a hamlet's, a hired hand: their word, and no law for a punch: nobody calls Ramiro)
    if (first) this.crowd(e);
    if (stranger) { g.encounters?.hit?.(e, F, first); g.bounty?.hit?.(e, F, first); g.passers?.hit(e, F, first, by); }
    if (F.hp <= 0) { this.npcDown(F, dir, by); if (zone && Math.random() < KO_BREAK) this.breakNpc(F, 'arm'); if (known) g.law?.assaulted?.(id, e); g.gather?.float?.(t('brawl.ko_them', { name: c.name }), '#ffb0a0'); return; }
    // (the wry give up, hands up, and it is over with no knock-out; the gruff fight till they fall: plan B10)
    if (F.st === 'fight' && F.temper === 'wry' && F.hp <= NPC.give) {
      F.gave = true; if (busy) { F.wind = 0; F.landT = undefined; F.lunge = null; }
      this.hitOn(e, dir, k, 0.4); g.social?.emote(e, 'flinch', { local: true }); F.emK = 'flinch';
      this.line(F, 'brawl.npc.beaten'); this.sendNpc(F, true); this.end(F); return;
    }
    // (the blow: the body reels from where it came, actors.js reel, and is shoved back over a moment, knock; covered, a little
    // of it, arms up)
    if (busy) { F.wind = 0; F.landT = undefined; F.lunge = null; }
    if (!cover && F.recent.length < 3) F.stun = zone === 'head' ? DAZE : STUN;   // (a blow to the head dazes: bodyzones.js)
    if (zone) this.zoneNpc(F, zone, n, false);
    F.punchT = Math.max(F.punchT, 0.45 + Math.random() * 0.3);
    this.hitOn(e, dir, k, cover ? (STRIKES[k]?.amp ?? 1) * COVER_HIT : undefined);
    if (cover) { g.social?.emote(e, 'flinch', { local: true }); F.emK = 'flinch'; } else F.emK = 'stagger';
    if (id !== 'nilo' && (F.st === 'fight' || F.st === 'flee')) this.shove(F, k, dir, cover ? COVER_HIT : 1);
    this.sendNpc(F, true);
  }
  // What a blow on that zone leaves on a neighbour (bodyzones.js): a leg, a limp a while; an arm, weaker blows a while; hard
  // enough, it breaks
  zoneNpc(F, zone, n, down) {
    const g = this.game;
    if (zone === 'leg') F.limpT = g.time + LIMP_S;
    else if (zone === 'arm') F.weakT = g.time + WEAK_S;
    if (Math.random() < breakChance(zone, n, down)) this.breakNpc(F, zone);
  }
  // A neighbour's arm or leg broken: drawn held or limped on (actors.js woundBones) until it mends, NPC_MEND_S real s
  // (a neighbour's saved and shared, bones; the rest, this game's only)
  breakNpc(F, limb) {
    const e = F.n, side = Math.random() < 0.5 ? 0 : 1;
    let L = this.limbs.get(F.id);
    if (!L) { L = { e, arm: -1, leg: -1, until: 0, at: 0 }; this.limbs.set(F.id, L); }
    if (limb === 'arm') { if (L.arm >= 0) return; L.arm = side; } else { if (L.leg >= 0) return; L.leg = side; }
    L.until = Date.now() / 1000 + NPC_MEND_S; L.at = this.game.time; L.e = e;
    e.woundPose = bonePose(L);
    if (own(PEOPLE, F.id)) { this.send({ a: 'lb', id: F.id, arm: L.arm, leg: L.leg, u: Math.round(L.until) }); this.game.onSave?.(); }
    Audio.noiseHit(1400, 0.05, 0.35);
    this.game.gather?.float?.(t(limb === 'arm' ? 'zones.broke_arm_them' : 'zones.broke_leg_them', { name: PEOPLE[F.id]?.name || e.name || '' }), '#ffb0a0');
  }
  // × a neighbour's speed: a broken leg, a kicked one (bodyzones.js)
  legK(F) { const L = this.limbs.get(F.id); return L && L.leg >= 0 ? BROKEN_LEG_K : F.limpT > this.game.time ? LIMP_K : 1; }
  // A blow shoves who takes it back over a moment, never in one jump (plan B12; knock moves them): its strike's push, less
  // against something right behind them, half out of their guard (fleeing)
  shove(F, k, dir, f = 1) {
    const n = F.n, K = kbOf(k, dir);
    K.D *= f * (F.st === 'fight' ? 1 : KB_LOOSE);
    const q = this.slide(n, { x: n.x + dir[0] * K.D, y: n.y + dir[1] * K.D });
    if (Math.hypot(q.x - n.x, q.y - n.y) < 0.5 * K.D) K.D *= KB_WALL;
    if (!(K.D > 0.005)) return;
    K.T = KB_T + KB_PER_M * K.D; F.kb = K; n.kbUntil = performance.now() + K.T * 1000;
  }
  // A neighbour shoved by a blow, this step of it: along it against what is in the way, never turned to where it moves
  knock(F, dt) {
    const n = F.n, K = F.kb;
    if (!K || !(dt > 0)) { n.vx = n.vy = 0; return; }
    const a = kbAt(K, K.t), b = kbAt(K, (K.t += dt)), q = this.slide(n, { x: n.x + K.x * (b - a), y: n.y + K.y * (b - a) });
    n.vx = (q.x - n.x) / dt; n.vy = (q.y - n.y) / dt; n.x = q.x; n.y = q.y;
    if (K.t >= K.T) F.kb = null;
  }
  // The neighbours near who see a fight start, or somebody fall in it (plan B11): they stop and look a moment (neighbors.js
  // hold), the shy and the kind back off a little, the nearest say something by their temper
  crowd(e) {
    const g = this.game, list = [];
    for (const n of g.neighbors?.people || []) {
      if (n === e || n.hidden || n.asleep || n.pose || n.talkWith || n.dead || n.down || this.holds(n.id)) continue;
      const d = Math.hypot(nearX(n.x, e.x) - e.x, n.y - e.y);
      if (d < CROWD_R && this.sees(n.x, n.y, e.x, e.y)) list.push([d, n]);
    }
    list.sort((a, b) => a[0] - b[0]);
    list.forEach(([, n], i) => {
      const temper = PEOPLE[n.id]?.temper || 'kind';
      n.hold = Math.max(n.hold || 0, CROWD_HOLD);
      this.watch = this.watch.filter(W => W.n !== n);
      this.watch.push({ n, e, until: g.time + CROWD_HOLD, back: temper === 'shy' || temper === 'kind' });
      if (i < CROWD_SAY) g.social?.later?.(() => {
        if (n.hidden || this.holds(n.id)) return;
        const l = tList(`brawl.crowd.${temper}`), all = l.length ? l : tList('brawl.crowd');
        if (all.length) g.social?.say(n, formatMessage(any(all), { name: this.p?.name || '' }), { name: PEOPLE[n.id]?.name || '' });
      }, 0.3 + Math.random() * 0.9);
    });
  }
  // Somebody who starts the fight themselves (an encounter's robber: encounters.js): after you, as a gruff neighbour would
  start(e, temper = 'gruff') {
    const g = this.game;
    if (!e?.id || this.npcs.has(e.id)) return;
    const F = { id: e.id, n: e, hp: HP, st: 'fight', temper, t: 0, hitAt: g.time, punchT: 0.6, seq: 0, tick: this.tick, v: 0 };
    this.npcs.set(e.id, F);
    this.take(F);
    this.stanceUntil = g.time + STANCE_S;
  }
  // A neighbour this game moves from now on (as law.js take; their routine takes them back after)
  take(F) {
    const n = F.n;
    if (F.id === 'nilo') return;
    if (!n.def && !n.encounter) { n.pose = null; return; }   // (a traveller, a hired hand, a hamlet's: no routine to take them from)
    n.pose = null; delete n.yaw; n.hidden = n.atHome = n.asleep = n.meal = n.still = false; n.spot = null; n.path = ['brawl']; n.node = 'brawl'; n.lag = 0; n.hold = 0;
  }
  loose(F) { const n = F.n; n.fight = false; n.down = null; delete n.gait; delete n.fightHp; n.kbUntil = 0; n.vx = n.vy = 0; if (F.id !== 'nilo') { n.path = []; n.now = null; n.wayOf = null; } }
  // Is their body this game's now (a fight of its own, or another game's word of one)?
  holds(id) { return this.npcs.has(id) || this.remote.has(id); }
  // Are they on the ground or getting up from it now, in this game's fight or by another game's word? (law.js: Ramiro
  // catches and asks nobody meanwhile, nor in the game that runs the world, which only hears that word)
  grounded(id) {
    const F = this.npcs.get(id), R = F ? null : this.remote.get(id), st = F ? F.st : R && this.game.time <= R.until ? R.st : null;
    return st === 'ko' || st === 'up' || st === 'dead';
  }
  npcDown(F, dir, by = null) {
    const e = F.n;
    F.st = 'ko'; F.t = KO_S; e.fight = false; F.wind = 0; F.landT = undefined; F.lunge = F.kb = null;
    if (!by) this.slowUntil = performance.now() + KO_SLOW_MS;   // (your knock-out: a moment of slow motion, alone, game.js)
    this.crowd(e);
    // (Nilo never leaves his spot, so he gets up where he stood: a fall that does not carry him off it, run 'ko')
    const v = F.id === 'nilo' ? 0 : 1, hv = F.id === 'nilo' ? 1.2 : 3.2;
    e.down = { seq: ++this.seq, kind: 'ko', v: [dir[0] * v, 0.2, dir[1] * v], hit: 'head', hv: [dir[0] * hv, 0.6, dir[1] * hv] };
    Audio.noiseHit(110, 0.2, 0.6);
    this.sendNpc(F, true);
  }
  // A blow on somebody knocked out on the ground: the body jolts and stays down longer; at LETHAL of them, dead
  // (w: how much of a whole blow it is, groundK)
  ground(F, c, dir, by, w = 1) {
    const g = this.game, e = F.n;
    F.ground = (F.ground || 0) + w; F.hitAt = g.time; F.t = Math.max(F.t, GROUND_KO);
    if (by) Audio.noiseHit(120, 0.16, 0.6);   // (yours sounded as it landed: land)
    if (F.ground >= LETHAL) { this.kill(F, c, dir, by); return; }
    // (low and along the ground, no hop: the body shifts, it is not lifted; plan B13. Nilo, off his spot by nothing: he gets up
    // there, npcDown)
    const v = F.id === 'nilo' ? 0 : 0.4, hv = F.id === 'nilo' ? 0.6 : 1.5;
    e.down = { seq: ++this.seq, kind: 'ko', v: [dir[0] * v, 0.1, dir[1] * v], hit: 'torso', hv: [dir[0] * hv, 0.25, dir[1] * hv] };
    this.sendNpc(F, true);
  }
  // Dead: the body lies there, loose (this game holds it BODY_S, or until you are BODY_FAR away), and the world is told
  kill(F, c, dir, by) {
    const g = this.game, e = F.n;
    F.st = 'dead'; F.t = BODY_S; e.fight = false; e.dead = true;
    e.down = { seq: ++this.seq, kind: 'dead', v: [dir[0] * 0.3, 0.4, dir[1] * 0.3], hit: 'head', hv: [dir[0] * 2, 0.8, dir[1] * 2] };
    Audio.noiseHit(85, 0.3, 0.7);
    this.sendNpc(F, true);
    // (an encounter's stranger: nobody's record, no law; the encounter ends with them there)
    if (e.encounter) { g.gather?.float?.(t('brawl.dead_them', { name: c.name }), '#ff8a7a'); g.encounters?.died?.(e); g.bounty?.died?.(e); g.passers?.died(e, by); return; }
    g.deaths?.kill(F.id, e, daysOf(F.id));
    // (whose crime it is: whoever landed the last blow; another player's, their own game is told)
    if (by) this.send({ a: 'kd', id: F.id, to: by });
    else this.murdered(F.id, e, c.name);
  }
  // You killed them. A neighbour will remember it (neighbors.js greeting). Seen by somebody (stealth.js: reputation.js
  // witness) or done in the village by day: the crime, the village's reputation and, of a neighbour, the gossip
  murdered(id, e, name) {
    const g = this.game, N = g.neighbors, known = own(PEOPLE, id);
    g.gather?.float?.(t('brawl.dead_them', { name }), '#ff8a7a');
    if (known && N) { const f = N.friend(id); f.pts = 0; f.killed = g.days?.realDay ?? 0; }
    const seen = g.rep?.witness?.(e.x, e.y, null) || null, open = (inBounds(e.x, e.y) || (HAMLET_LAW && !!e.place && !e.hired)) && !g.days?.isNight?.();   // (a hamlet's own by day: their hamlet knows)
    if (seen || open) {
      const who = seen ? (seen.n === g.world?.nilo ? 'nilo' : seen.n.id) : null;
      g.law?.murdered?.(id, e);
      g.rep?.change?.(REP_MURDER, 'murder');
      if (known) g.gossip?.news?.('murder', who || '*', id);
      if (who) {
        if (g.rep?.counts) N.addPoints(who, WITNESS_PTS);
        // (the hamlet's trader is «the trader», no name: only the lines that do not say it, explore.js common)
        const l = [...tList(`brawl.witness.${PEOPLE[who]?.temper}`), ...tList('brawl.witness')].filter(s => !e.common || !s.includes('{victim}'));
        if (l.length) g.social?.say(seen.n, formatMessage(any(l), { name: this.p?.name || '', victim: name }), { name: PEOPLE[who]?.name || '' });
      }
    }
    g.onSave?.();
  }
  // neighbors.js update, for each neighbour: true when this (or another game's fight) moves them now
  drive(n, dt) {
    const id = n.id ?? n.bid, F = id === undefined ? undefined : this.npcs.get(id);
    if (F) F.tick = this.tick;
    if (F && F.n === n && F.st !== 'stand') { this.run(F, dt); return true; }
    if (F) return false;   // (standing where they are: Ramiro, whom the law moves; update runs it)
    const R = n.id === undefined ? undefined : this.remote.get(n.id);
    if (R) {
      if (this.game.time > R.until || R.st === 'end') { this.remote.delete(n.id); n.fight = false; n.down = null; delete n.gait; n.path = []; n.now = null; return false; }
      // (Ramiro only standing there while the law is after somebody: the law moves him, as in the game that holds the fight;
      // so the world's server, which hears this word too, never follows the word of its own Ramiro back)
      if (n.id === RAMIRO && R.st === 'stand' && this.game.law?.state !== 'routine') return false;
      if (Math.hypot(R.x - n.x, R.y - n.y) > 12) { n.x = R.x; n.y = R.y; }
      const k = 1 - Math.exp(-dt * 10), dx = (R.x - n.x) * k, dy = (R.y - n.y) * k;
      n.vx = dt > 0 ? dx / dt : 0; n.vy = dt > 0 ? dy / dt : 0; n.x += dx; n.y += dy; n.step += Math.hypot(dx, dy) * 3.2;
      n.gait = R.run ? 1 : 0; n.fight = R.st === 'fight'; n.down = R.dn; n.pose = null; n.hidden = false; n.atHome = n.asleep = false;
      n.faceTo(Math.sin(R.yaw), Math.cos(R.yaw));
      return true;
    }
    return false;
  }
  // What a neighbour in a fight does (this game moves them)
  run(F, dt) {
    const g = this.game, p = this.p, n = F.n;
    if (!p || g.scene !== g.world) { this.end(F); return; }
    const dx = nearX(p.x, n.x) - n.x, dy = p.y - n.y, d = Math.hypot(dx, dy) || 1;
    if (F.hp < HP && g.time - F.hitAt > REGEN_AFTER) F.hp = Math.min(HP, F.hp + REGEN * dt);
    n.fight = F.st === 'fight';
    if (F.st === 'dead') {
      // (the body, where it fell: gone after a while or when you are far; then they are nowhere until their day, deaths.js)
      n.vx = n.vy = 0;
      if ((F.t -= dt) <= 0 || d > BODY_FAR) { this.end(F); return; }
    } else if (F.st === 'ko') {
      n.vx = n.vy = 0;
      if ((F.t -= dt) <= 0) {
        // (they get up where the body lies, not where they stood: no sliding back along the ground. Nilo stays at his spot)
        const R = g.view3d?.actors?.models?.get?.(n)?.rag, h = R?.ok && !R.up ? R.hip : null;
        if (h && F.id !== 'nilo' && Number.isFinite(h.x) && Number.isFinite(h.z) && Math.hypot(nearX(h.x, n.x) - n.x, h.z - n.y) < 8 && !g.world.blocked?.(h.x, h.z)) { n.x = nearX(h.x, n.x); n.y = h.z; }
        n.down = null; F.st = 'up'; F.t = RISE_S + 0.4; this.sendNpc(F, true);
      }
    } else if (F.st === 'up') {
      n.vx = n.vy = 0;
      if ((F.t -= dt) <= 0) { this.line(F, 'brawl.npc.beaten'); this.end(F); return; }
    } else if (F.st === 'flee') {
      // (away from you, round what is in the way, or to Ramiro's door if there is law and it is not past you; till FLEE_FAR
      // m away or NPC.flee s; then back to their day. Shoved by a blow first)
      if ((F.fleeT -= dt) <= 0 || d > FLEE_FAR) { this.end(F); return; }
      if (F.kb) this.knock(F, dt);
      else {
        const o = g.law?.active && F.id !== RAMIRO ? OFFICE.out : null, ox = o ? nearX(o[0], n.x) - n.x : 0, oy = o ? o[1] - n.y : 0, od = Math.hypot(ox, oy);
        const sp = NPC.run * this.legK(F);   // (limping: bodyzones.js)
        if (o && od > 1 && (ox * dx + oy * dy) / (od * d) < 0.3) this.step(n, n.x + ox, n.y + oy, sp, dt, 0.8);
        else if (o && od <= 1) { n.vx = n.vy = 0; n.faceTo(dx, dy); }
        else this.step(n, n.x - dx / d * 4, n.y - dy / d * 4, sp, dt);
      }
    } else if (F.st === 'stand') {
      n.vx = n.vy = 0; n.faceTo(dx, dy);
      if (g.time - F.hitAt > 6) { this.end(F); return; }
    } else if (F.st === 'fight') {
      // (you knocked out, gone far or left alone long enough: it is over)
      if (p.down?.kind === 'ko' || p.down?.kind === 'dead') { if (!F.won) { F.won = true; this.line(F, 'brawl.npc.won'); } F.calm = (F.calm || 0) + dt; if (F.calm > 2.5) { this.end(F); return; } }
      else if (d > APART || g.time - F.hitAt > NPC.calm) { this.end(F); return; }
      // (riding, rowing or swimming: nothing to hit, and after a while it is over)
      const away = !!(p.mount || p.boat || p.aboard || p.swim);
      if (away) { F.away = (F.away || 0) + dt; if (F.away > AWAY_S) { this.end(F); return; } } else F.away = 0;
      // (the first in comes up to you; the others round to their place: placeOf. Shoved by a blow, stunned, winding up or getting
      // over their own blow: no step and no turn; a blow on its way: its step in along it, the aim held, plan B8, B10)
      if (F.stun > 0) F.stun -= dt;
      if (F.rec > 0) F.rec -= dt;
      const [tx, ty, j] = this.placeOf(F, p), td = Math.hypot(tx - n.x, ty - n.y), near = this.reachOf(n, 'punch');
      if (F.kb) this.knock(F, dt);
      else if (F.landT !== undefined) this.lunge(F, dt);
      else if (F.wind > 0 || F.stun > 0 || F.rec > 0) { n.vx = n.vy = 0; F.v = 0; }
      else this.close(F, dx, dy, d, near, tx, ty, j, td, dt);
      this.apart(F);
      const sees = this.sees(n.x, n.y, p.x, p.y), busy = F.wind > 0 || F.landT !== undefined;
      // (the next of their series, if it reaches with its step in (strikes.js): first its warning, WIND s with the arm drawn
      // back and the aim frozen; never on arriving, nor stunned)
      if (!busy && !(F.stun > 0)) F.punchT -= dt;
      if (d > near + BACK) F.punchT = Math.max(F.punchT, 0.35);
      const k = !busy && !F.kb && !(F.stun > 0) && !(F.rec > 0) && F.punchT <= 0 && !p.down && !away && sees ? this.nextOf(F, d) : null;
      if (k) {
        F.wind = WIND; F.k = k; F.kick = undefined; if (k !== 'kick') F.si = (F.si ?? -1) + 1; F.aim = [dx / d, dy / d]; F.punchT = rnd(NPC.every);
        g.social?.emote(n, 'windup', { local: true }); if (n.emote?.k === 'windup') n.emote.arm = STRIKES[k].arm ?? undefined;
        F.emK = 'windup'; this.grunt(n, 0.7);
        this.sendNpc(F, true);
      }
      if (F.wind > 0 && (F.wind -= dt) <= 0) {
        // (the blow leaves along the frozen aim; its step in as far as that way still needs)
        F.wind = 0;
        const k2 = F.k, T = landS(k2), [ax, ay] = F.aim, step = Math.min(STEP_IN, Math.max(0, dx * ax + dy * ay - this.reachOf(n, k2)));
        F.lunge = step > 0.01 ? { v: Math.min(LUNGE_V, step / T), t: T } : null;
        g.social?.emote(n, k2, { local: true }); F.emK = k2;
        if (n.emote?.k === k2) { n.emote.aim = this.aimOf(n, p); n.emote.to = p; }
        F.landT = T;
        if (d < 12) Audio.swish();
        this.sendNpc(F, true);
      }
      if (F.landT !== undefined && (F.landT -= dt) <= 0) {
        F.landT = undefined; F.lunge = null; F.rec = REC;
        // (against the way it was thrown, F.aim, within AIM_COS: you stepping aside during the warning is a miss)
        const K = STRIKES[F.k] || STRIKES.punch, [fx, fy] = F.aim || [n.dir?.[0] ?? 0, n.dir?.[1] ?? 1], l = Math.hypot(fx, fy) || 1;
        if (d <= this.reachOf(n, F.k) + NPC_MISS && (dx * fx + dy * fy) / (d * l) >= AIM_COS && !p.down && !away && this.sees(n.x, n.y, p.x, p.y)) {
          this.freeze(n, FREEZE); this.freeze(p, FREEZE);
          // (where it lands on you and how hard, by their hit arm: bodyzones.js)
          const zm = ZONAS ? zoneOf(F.k, this.aimOf(n, p), !!p.fight, false) : null, ak = ZONAS && F.weakT > g.time ? ARM_K : 1;
          this.hurtMe(Math.round(rnd(THEIRS) * K.dmg * ak), travel(F.k, [dx / d, dy / d]), PEOPLE[F.id]?.name || F.n?.name || '', F.k, zm);
        }
      }
    }
    n.fightHp = Math.max(0, F.hp) / HP;   // (their bar over the head, actors.js fightBar)
    if ((F.sendT = (F.sendT || 0) - dt) <= 0) this.sendNpc(F);
  }
  // A neighbour's next strike (their series, as yours: strikes.js; a hired hand's hammer in the right hand, only the left's),
  // or null when not even the jab reaches with its step in
  // (now and then a kick, as yours, with both legs whole and one not limping: rolled once for each blow. Nobody in a fight is a child)
  nextOf(F, d) {
    F.kick ??= ZONAS && Math.random() < NPC_KICK;
    if (F.kick && this.legK(F) === 1 && d < this.reachOf(F.n, 'kick') + STEP_IN) return 'kick';
    const A = this.limbs.get(F.id)?.arm ?? -1, L = A === 1 ? RIGHT_ONLY : F.n.tool || A === 0 ? SERIES_TOOL : SERIES, k = L[((F.si ?? -1) + 1) % L.length];   // (a broken arm: the other's, bodyzones.js)
    return d < this.reachOf(F.n, k) + STEP_IN ? k : d < this.reachOf(F.n, L[0]) + STEP_IN ? L[0] : null;
  }
  // A fighter's feet (plan B10), by bands round their jab's reach (near): from afar they come at a walk (a run beyond 4 m);
  // within FAR m in short steps at NPC.close, always facing you; within near ± BAND they stand and only turn; nearer than
  // near - BACK they back off, facing you. The speed eases (F.v), so a few centimetres of yours are no start of theirs
  close(F, dx, dy, d, near, tx, ty, j, td, dt) {
    const n = F.n;
    let want = 0, to = null;
    if (d > FAR) { want = d > 4 ? NPC.run : NPC.speed; to = [tx, ty]; }
    else if (d < near - BACK) { want = NPC.back; to = [n.x - dx / d, n.y - dy / d]; }
    else if (j === 0 ? d > near + BAND : td > 0.3) { want = NPC.close; to = [tx, ty]; }
    want *= this.legK(F);   // (limping: bodyzones.js)
    F.v = (F.v || 0) + (want - (F.v || 0)) * Math.min(1, dt * 8);
    if (to) F.to = to;
    if (F.v > 0.03 && F.to) this.step(n, F.to[0], F.to[1], F.v, dt, 0, d <= FAR ? [dx, dy] : null);
    else { F.to = null; n.vx = n.vy = 0; n.faceTo(dx, dy); }
  }
  // A neighbour's step in while their blow is on its way (plan B8): along the blow, F.aim, at its speed, against what is in
  // the way as step is but never turned to where it moves (the aim stays) and no walking cycle of its own (the guard's
  // planted feet draw it, actors.js)
  lunge(F, dt) {
    const n = F.n, L = F.lunge;
    if (!L || !(dt > 0) || !(L.t > 0) || !F.aim) { n.vx = n.vy = 0; return; }
    const s = Math.min(dt, L.t), q = this.slide(n, { x: n.x + F.aim[0] * L.v * s, y: n.y + F.aim[1] * L.v * s });
    L.t -= dt;
    n.vx = (q.x - n.x) / dt; n.vy = (q.y - n.y) / dt; n.x = q.x; n.y = q.y;
  }
  // Where a fighter goes: their jab's reach from you (reachOf), the first of those fighting you straight in from where they are, each of the
  // others SLOT to either side of that one in turn (seen from you), so two never come in from the same side. In this game's
  // x (nearX of the fighter's)
  placeOf(F, p) {
    const n = F.n, all = [...this.npcs.values()].filter(G => G.st === 'fight' && !G.n.down), j = Math.max(0, all.indexOf(F)), A = all[0] || F;
    const ax = nearX(A.n.x, p.x) - p.x, ay = A.n.y - p.y, l = Math.hypot(ax, ay) || 1;
    const a = j === 0 ? 0 : (j % 2 ? 1 : -1) * Math.ceil(j / 2) * SLOT, c = Math.cos(a), s = Math.sin(a);
    const ux = (ax * c - ay * s) / l, uy = (ax * s + ay * c) / l;
    const near = this.reachOf(n, 'punch');
    return [nearX(p.x, n.x) + ux * near, p.y + uy * near, j];
  }
  // Two fighters never melt into one: pushed apart to APART_NPC (they have no colliders, step leaves them out)
  apart(F) {
    for (const G of this.npcs.values()) if (G !== F && !G.n.down && G.st !== 'dead') {
      const ax = F.n.x - nearX(G.n.x, F.n.x), ay = F.n.y - G.n.y, l = Math.hypot(ax, ay);
      if (l > 1e-3 && l < APART_NPC) { const k = (APART_NPC - l) / 2 / l, q = this.slide(F.n, { x: F.n.x + ax * k, y: F.n.y + ay * k }); F.n.x = q.x; F.n.y = q.y; }
    }
  }
  // Where n ends up going to q, against what is in the way (step's colliders, sliding along a wall; never from a free spot
  // into a blocked one)
  slide(n, q) {
    const w = this.game.world;
    collide(q, w.collidersNear(n.x, n.y).filter(c => !c.shut && !c.pond && !c.dig && c.npc === undefined && c.top === undefined), 0.28);
    if (w.blocked?.(q.x, q.y) && !w.blocked(n.x, n.y)) { if (!w.blocked(q.x, n.y)) q.y = n.y; else if (!w.blocked(n.x, q.y)) q.x = n.x; else { q.x = n.x; q.y = n.y; } }
    return q;
  }
  // A step of a neighbour towards (tx, ty), stopping stop away, sliding along what is in the way (as law.js move)
  // (face: where they keep facing meanwhile, [dx, dy]: in a fight, you, coming in or backing off)
  step(n, tx, ty, speed, dt, stop = 0, face = null) {
    const dx = tx - n.x, dy = ty - n.y, d = Math.hypot(dx, dy);
    if (!(dt > 0) || d < stop + 0.02) { n.vx = n.vy = 0; if (face) n.faceTo(face[0], face[1]); return; }
    const sp = Math.min(speed, (d - stop) / dt), q = this.slide(n, { x: n.x + dx / d * sp * dt, y: n.y + dy / d * sp * dt });
    const mx = q.x - n.x, my = q.y - n.y, m = Math.hypot(mx, my);
    n.vx = mx / dt; n.vy = my / dt; n.x = q.x; n.y = q.y; n.step += m * 3.2;
    n.gait = speed > NPC.speed + 0.1 && m > 2 * dt ? 1 : 0;   // (running: a jog, real/persona.js)
    if (face) n.faceTo(face[0], face[1]); else n.faceTo(m > 0.2 * dt ? mx : dx, m > 0.2 * dt ? my : dy);
  }
  end(F) {
    this.npcs.delete(F.id);
    // (a fight that ends is remembered a while: hit again soon, it is the same one, plan B11)
    const g = this.game;
    for (const [id, S] of this.sore) if (g.time - S.at > SORE_S) this.sore.delete(id);
    if (F.st !== 'dead') this.sore.set(F.id, { hp: F.hp, at: g.time, gave: !!F.gave });
    delete F.n.fightHp;
    // (a dead stranger of an encounter stays lying there until the encounter is over: encounters.js)
    if (F.st === 'dead' && F.n.encounter) { F.n.vx = F.n.vy = 0; return; }
    // (the body is gone: nowhere until their day, deaths.js; Nilo's is hidden there)
    if (F.st === 'dead' && F.id === 'nilo') { this.sendNpc(F, true, true); return; }
    if (F.st === 'dead') { F.n.hidden = true; if (F.n.resident) F.n.here = false; }
    this.loose(F);
    this.sendNpc(F, true, true);
  }
  line(F, key) {
    const l = tList(`${key}.${F.temper}`), list = l.length ? l : tList(key);
    if (list.length) this.game.social?.say(F.n, formatMessage(any(list), { name: this.p?.name || '' }), { name: PEOPLE[F.id]?.name || F.n?.name || '' });
  }

  // The neighbours watching a fight (crowd): facing it while they hold; the shy and the kind back off to SHY_BACK m
  look(dt) {
    const g = this.game;
    this.watch = this.watch.filter(W => {
      const n = W.n, e = W.e;
      if (g.time > W.until || n.hidden || n.pose || n.talkWith || this.holds(n.id)) return false;
      const dx = nearX(e.x, n.x) - n.x, dy = e.y - n.y, d = Math.hypot(dx, dy) || 1;
      // (moved off their spot: no longer drawn at it, so when the hold ends they walk back (neighbors.js update head) instead of
      // being put there in one frame)
      if (W.back && d < SHY_BACK && dt > 0) { const q = this.slide(n, { x: n.x - dx / d * 1.3 * dt, y: n.y - dy / d * 1.3 * dt }); n.x = q.x; n.y = q.y; n.still = false; }
      n.faceTo(dx, dy);
      return true;
    });
  }

  // ---------- you, hit ----------
  // dir: where the blow goes (from them to you); k: its strike
  // z: the body zone (bodyzones.js; null: chosen here, none with ?zonas=0)
  hurtMe(n, dir, who, k = 'punch', z = null) {
    const g = this.game, p = this.p;
    if (!p || p.down || g.dying) return;
    const zone = ZONAS ? zoneIn(z) || zoneOf(k, 0, !!p.fight, false) : null;
    if (zone === 'head') n = Math.round(n * HEAD_K);
    this.hp -= n; this.lastHurt = g.time; this.stanceUntil = g.time + STANCE_S;
    if (g.combat?.survival) {
      // (a bruise where it landed: wounds.js. By zone, bodyzones.js: a leg's limps, an arm's weakens its punches; hard, it breaks)
      if (zone) {
        const W = g.combat.wounds, wz = woundZone(zone);
        if (ARMOR_AT[zone]) g.combat.wearArmor(ARMOR_FIST * n / GROUND_FULL, ARMOR_AT[zone]);
        W.add(wz, 'bruise', zone === 'head' ? 0.35 : zone === 'torso' ? 0.25 : 0.8);
        if (Math.random() < breakChance(zone, n)) this.breakMe(wz, zone);
      } else g.combat.wounds.add(k === 'punch' || k === 'cross' || k === 'hook' ? 'head' : 'torso', 'bruise', 0.25);
      g.combat.sync();
    }
    g.flashHurt = g.time + 0.2;
    Audio.punch(...(SOUND[k] || SOUND.punch)); this.grunt(p, 1);
    g.pad?.rumble?.(zone === 'head' ? 0.45 : 0.3, 0.3, 140);   // (?mando: a short, weak rumble)
    g.view3d?.jolt?.(dir[0], dir[1], JOLT_TAKE * (zone === 'head' ? 1.5 : 1), (Math.random() < 0.5 ? -1 : 1) * JOLT_ROLL * (zone === 'head' ? 2 : 1));
    // (your blow not landed yet is lost, unless it is about to: then the two trade; the next waits a moment. Plan B9, C5)
    if (this.pending && this.pending.t > 0.04) { this.pending = null; p.lunge = null; }
    this.gapT = Math.max(this.gapT, g.time + 0.30); this.queued = null;
    if (this.hp <= 0) {
      this.hp = HP * 0.35;
      if (zone && g.combat?.survival && Math.random() < KO_BREAK) this.breakMe(woundZone('arm').replace('upper_arm', 'forearm'), 'arm');   // (the hand put out as you fall)
      if (g.down?.knock('ko', { v: [dir[0] * 1, 0.2, dir[1] * 1], s: PLAYER_KO_S, hit: 'head', hv: [dir[0] * 3.2, 0.6, dir[1] * 3.2] })) hud.toast(t('brawl.ko_you', { name: who }), 'warn');
      return;
    }
    // (dazed by a blow to the head: no blow of yours a moment, bodyzones.js)
    if (zone === 'head') { this.gapT = Math.max(this.gapT, g.time + DAZE); this.pending = null; p.lunge = null; g.gather?.float?.(t('zones.dazed'), '#ffd27a'); }
    // (sitting, lying or in a tub: up at once, not shoved off the seat still sitting)
    if (p.pose) { g.rest?.stand?.(); return; }
    // (the body reels from where it came (actors.js reel; the others are told 'stagger' and draw the same) and is shoved back
    // over a moment through its own collision, entities.js kb, plan B12)
    this.hitOn(p, dir, k);
    g.social?.emote(p, 'stagger', { local: false });
    if (!p.down && !p.mount && !p.boat && !p.aboard && !p.swim) { const K = kbOf(k, dir); if (g.world?.blocked?.(p.x + dir[0] * K.D, p.y + dir[1] * K.D)) K.D *= KB_WALL; K.T = KB_T + KB_PER_M * K.D; p.kb = K; p.kbUntil = performance.now() + K.T * 1000; }
  }

  // Your arm or leg broken (bodyzones.js): a fracture there (wounds.js; splinted, it mends), said once
  breakMe(wz, zone) {
    const g = this.game;
    g.combat.wounds.add(wz, 'fracture', 4);
    Audio.noiseHit(1400, 0.05, 0.4);
    hud.toast(t(zone === 'arm' ? 'zones.broke_arm_kick' : 'zones.broke_leg', { key: keyLabel('KeyK') }), 'warn');
  }
  // A blow while you lie knocked out: it takes real health (combat.js), and at nothing you die of it, as of anything else;
  // and you stay down a little longer. Survival only: in creative nothing hurts, so nothing keeps you down either (you
  // get up when the knock-out is over, as before, however many times you are hit)
  // (n: its points, a soft one takes less: groundK)
  groundMe(n = GROUND_FULL) {
    const g = this.game, p = this.p, D = p?.down;
    if (!p || g.dying || D?.kind !== 'ko' || !g.combat?.survival) return;
    D.until = Math.max(D.until, g.time + GROUND_KO);
    this.lastHurt = g.time;
    Audio.noiseHit(120, 0.16, 0.6);
    if (ZONAS) g.combat.wearArmor(ARMOR_FIST * 2, 'encima');
    g.combat.hurt(GROUND_HP * groundK(n), 'beaten', 0);
  }

  // ---------- players ----------
  // A punch that landed on another player: their own game counts it ('hp', heard below), and this one waits to see them
  // fall (or, already knocked out, die)
  hitPlayer(c, n, dir, k = 'punch', z = null) {
    this.send({ a: 'hp', to: c.id, n, dx: r2(dir[0]), dy: r2(dir[1]), k, z: z || undefined });
    if (!c.e.down) this.hitOn(c.e, dir, k);   // (drawn here at once: their 'stagger', when it comes, is the same blow, actors.js)
    this.hitP = { e: c.e, name: c.name, until: this.game.time + (c.e.down ? 2.5 : 1.5), ground: !!c.e.down };
    this.pvp.set(c.id, this.game.time + STANCE_S);
  }

  // ---------- the network ----------
  send(m) { const L = this.game.live; if (L?.joined && !Profile.server) L.net?.send({ t: 'bw', ...m }); }
  sendNpc(F, now = false, end = false) {
    F.sendT = SEND_S;
    const n = F.n, L = this.game.live;
    if (!L?.joined || Profile.server) return;
    const yaw = Math.atan2(n.dir?.[0] ?? 0, n.dir?.[1] ?? 1), D = n.down;
    if (n.passer) { this.game.passers?.fought(F, now, F.emK === 'windup' && STRIKES[F.k] ? STRIKES[F.k].arm ?? undefined : undefined); if (now) F.emK = null; return; }   // (somebody of a town's pavements: townshare.js tells it)
    if (!own(PEOPLE, F.id)) return;   // (a stranger's fight is this game's only: the others do not have that body)
    // (dn's fifth: 1, dead; a game from before reads a knock-out)
    this.send({ a: 'npc', id: F.id, x: r2(n.x), y: r2(n.y), yaw: r2(yaw), run: n.gait > 0 ? 1 : undefined, st: end ? 'end' : F.st, dn: D ? [D.seq, r2(D.v[0]), r2(D.v[1]), r2(D.v[2]), ...(D.kind === 'dead' ? [1] : [])] : undefined, em: now && F.emK ? F.emK : undefined, wa: now && F.emK === 'windup' && STRIKES[F.k] ? STRIKES[F.k].arm ?? undefined : undefined });
    if (now) F.emK = null;
  }
  // A 'bw' from another player (live.js)
  heard(conn, peer, m) {
    const g = this.game, p = this.p;
    // (a neighbour's limb broken in their fight: noted wherever this player is, and by the world's server, which saves it)
    if (m.a === 'lb') { if (peer?.id && ZONAS && typeof m.id === 'string') for (const [id, b] of cleanBones({ [m.id]: [m.arm, m.leg, m.u] })) this.addBone(id, b); return; }
    if (!peer?.id || g.scene !== g.world || (!p && !Profile.server)) return;
    // (the world's server only takes where the neighbours are and how they lie: it runs the law, law.js constable)
    if (Profile.server && m.a !== 'npc') return;
    const num = v => Number.isFinite(v) ? v : 0;
    if (m.a === 'npc' && typeof m.id === 'string' && Object.prototype.hasOwnProperty.call(PEOPLE, m.id)) {
      if (![m.x, m.y, m.yaw].every(Number.isFinite) || !['fight', 'flee', 'ko', 'up', 'stand', 'dead', 'end'].includes(m.st)) return;
      const n = m.id === 'nilo' ? g.world.nilo : g.neighbors.people.find(q => q.id === m.id);
      if (!n) return;
      const was = this.remote.get(m.id), dn = Array.isArray(m.dn) && Number.isFinite(m.dn[0]) ? (was?.dn?.raw === m.dn[0] ? was.dn : { raw: m.dn[0], seq: 1e6 + m.dn[0] + Math.random(), kind: m.dn[4] === 1 ? 'dead' : 'ko', v: [num(m.dn[1]), num(m.dn[2]), num(m.dn[3])].map(v => Math.max(-8, Math.min(8, v))), hit: 'head' }) : null;
      if (this.npcs.has(m.id)) return;   // (this game moves them: its own word wins)
      this.remote.set(m.id, { x: m.x, y: m.y, yaw: m.yaw, run: !!m.run, st: m.st, dn, until: g.time + (m.st === 'end' ? 0.05 : REMOTE_S) });
      if (m.st === 'dead') g.deaths?.expect(m.id);   // (dead here too from now, until the world's record says so: deaths.js)
      if (m.id === 'nilo') { n.down = dn; n.fight = m.st === 'fight'; }
      if (typeof m.em === 'string' && ['punch', 'hook', 'stagger', 'cross', 'windup', 'pound', 'flinch', 'kick'].includes(m.em)) g.social?.emote(n, m.em, { local: true });
      // (the warning drawn with the hand that will throw, wa: 0 right, 1 left; a game from before sends none: the right)
      if (m.em === 'windup' && (m.wa === 0 || m.wa === 1) && n.emote?.k === 'windup') n.emote.arm = m.wa;
      return;
    }
    // (a punch to a neighbour this game moves, from another player: counted here)
    if (m.a === 'hn' && typeof m.id === 'string') {
      const F = own(PEOPLE, m.id) ? this.npcs.get(m.id) : null, d = Math.hypot(num(m.dx), num(m.dy)) || 1, e = peer.entity;
      // (knocked out too: their blows on the ground count here, and the last one is their crime, 'kd')
      if (F && F.st !== 'up' && F.st !== 'dead' && e && Math.hypot(nearX(e.x, F.n.x) - F.n.x, e.y - F.n.y) <= REACH + 2.5) this.hitNpc({ kind: 'npc', id: m.id, e: F.n, name: PEOPLE[m.id]?.name || '' }, Math.max(0, Math.min(40, num(m.n))), [num(m.dx) / d, num(m.dy) / d], peer.id, strikeOf(m.k), zoneIn(m.z));
      return;
    }
    // (the neighbour you were punching, whom another game moves, died of your blow: the crime is yours)
    if (m.a === 'kd' && m.to === me() && typeof m.id === 'string' && own(PEOPLE, m.id)) {
      const L = this.lastHn, n = m.id === 'nilo' ? g.world.nilo : g.neighbors.people.find(q => q.id === m.id);
      if (n && L?.id === m.id && g.time - L.t < 4) { this.lastHn = null; this.murdered(m.id, n, PEOPLE[m.id].name); }
      return;
    }
    // (a punch to you: it counts, as a neighbour's does; not where target() would not let one go, nor from too far)
    if (m.a === 'hp' && m.to === me()) {
      const e = peer.entity;
      if (!e || Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y) > REACH + 1.5) return;
      if (p.mount || p.boat || p.aboard || p.swim || g.gamemode === 'spectator') return;
      const d = Math.hypot(num(m.dx), num(m.dy)) || 1;
      this.pvp.set(peer.id, g.time + STANCE_S);
      if (p.down?.kind === 'ko') this.groundMe(Math.max(0, Math.min(40, num(m.n))));
      else this.hurtMe(Math.max(0, Math.min(40, num(m.n))), [num(m.dx) / d, num(m.dy) / d], peer.name, strikeOf(m.k), zoneIn(m.z));
    }
  }

  update(dt) {
    const g = this.game, p = this.p;
    if (!p) return;
    const P = this.pending;
    this.tick++;
    if (P && (P.t -= dt) <= 0) { this.pending = null; if (!p.down) this.land(P); }
    // (a click kept in the last of a blow: thrown now it is over, at whoever is under the cursor then)
    if (this.queued && g.time >= this.gapT) { const q = this.queued; this.queued = null; if (!p.down) { if (q === 'use') this.use(); else if (q === 'kick') this.kick(); else this.air(q === 'airGuard'); } }
    // (Nilo, who is not one of the walking neighbours, and whoever only stands: run here)
    for (const F of [...this.npcs.values()]) {
      if (F.id === 'nilo' || F.st === 'stand') this.run(F, dt);
      // (a stranger whose owner no longer moves them: gone with their encounter, left behind on the road, or you went into
      // a mine, a cave or a house in the middle of it. Over as any fight is: knocked out, they are up; dead, the body is gone)
      else if (!own(PEOPLE, F.id) && this.tick - F.tick > STALE) this.end(F);
    }
    // (and Nilo's body as another game says it lies: its word over, he is as he was)
    const RN = this.remote.get('nilo'), nilo = g.world?.nilo;
    if (RN && (g.time > RN.until || RN.st === 'end')) { this.remote.delete('nilo'); if (nilo) { nilo.down = null; nilo.fight = false; } }
    if (this.hp < HP && g.time - this.lastHurt > REGEN_AFTER) this.hp = Math.min(HP, this.hp + REGEN * dt);
    // (the neighbours' broken limbs that have mended: bodyzones.js; every 2 s)
    if (this.limbs.size && (this.limbT -= dt) <= 0) {
      this.limbT = 2;
      const now = Date.now() / 1000;
      for (const [id, L] of this.limbs) {
        if (now > L.until) { if (L.e?.woundPose?.fore) L.e.woundPose = null; this.limbs.delete(id); continue; }
        // (from a save or another game: drawn on their body once it is here)
        if (!L.e && own(PEOPLE, id)) L.e = (id === 'nilo' ? g.world?.nilo : g.neighbors?.people?.find(q => q.id === id)) || null;
        if (L.e && !L.e.woundPose) L.e.woundPose = bonePose(L);
      }
    }
    p.fight = this.stance;
    if (this.watch.length) this.look(dt);
    // (the player your last punch landed on, knocked out by it: said as a neighbour's is)
    const K = this.hitP;
    if (K?.ground) { if (K.e.down?.kind === 'dead') { this.hitP = null; g.gather?.float?.(t('brawl.dead_them', { name: K.name }), '#ff8a7a'); } else if (g.time > K.until) this.hitP = null; }
    else if (K && (K.e.down || g.time > K.until)) { this.hitP = null; if (K.e.down?.kind === 'ko') g.gather?.float?.(t('brawl.ko_them', { name: K.name }), '#ffb0a0'); }
  }
}
