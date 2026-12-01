// Fist fights (the user, 2026-11-29: GTA's «pelea a puñetazos»). Left click on somebody within reach punches them (never
// with the tool: the fists). Nobody dies of it: whoever takes enough is knocked out a few seconds (down.js, the body loose)
// and gets up.
//
// Neighbours: hitting one is a crime (law.js 'assault', seen by them), costs friendship and reputation, and they answer as
// they are (PEOPLE[id].temper): the gruff and the wry fight back, the rest run off calling Ramiro. Never a child, a
// traveller or a hired hand; Ramiro does not fight back (the law does: a bounty). The game of whoever started it moves that
// neighbour while the fight lasts (as law.js moves Ramiro) and tells the others where they are ('bw' npc, four times a second).
//
// Players: only a fight both want. The first punch to another player does nothing but challenge them; if they punch back
// within CONSENT_S, from then on the punches count, on both sides, until one is knocked out, they walk apart or nobody
// punches for a while. No crime, no reputation. Each game counts what it takes ('bw' hit, from the one who punched).
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { RAMIRO } from './law.js';
import { RISE_S } from './down.js';
import { nearX } from './world/planet.js';
import { collide } from './physics.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t, tList, formatMessage } from './i18n.js';
import { EVENT } from './senses.js';

export const REACH = 1.55;          // m: a punch reaches someone this near (centre to centre) and in front
const FRONT = 0.35;                 // cos: in front enough
const LAND_S = 0.14;                // s into the punch when it lands
const GAP_S = 0.42;                 // s between two punches of yours
const HP = 100, REGEN = 9, REGEN_AFTER = 4;   // fight health, of yours and theirs; what comes back each second after that long
const MINE = [22, 30], THEIRS = [13, 19];       // what a punch takes: yours, a neighbour's
const KO_S = 7, PLAYER_KO_S = 6;   // s on the ground knocked out
const STANCE_S = 5;                 // s in the guard after the last punch given or taken
const CONSENT_S = 25, FIGHT_S = 30, APART = 16;   // s to punch back for a fight to start; quiet this long or this far apart, over
const NPC = { speed: 3.3, run: 4.4, near: 1.15, every: [1.0, 1.7], flee: 3.2, calm: 25, give: 14 };   // m/s, m, s
const SEND_S = 0.25, REMOTE_S = 1.2;
const FIGHTERS = new Set(['gruff', 'wry']);
const r2 = v => Math.round(v * 100) / 100;
const any = l => l[Math.floor(Math.random() * l.length)] || '';
const rnd = ([a, b]) => a + Math.random() * (b - a);
const me = () => Profile.id || 'me';

export class Brawl {
  constructor(game) { this.game = game; this.reset(); }
  reset() {
    this.hp = HP; this.lastHurt = -1e9; this.gapT = 0; this.stanceUntil = -1e9; this.side = 0;
    this.npcs = new Map();    // id → what this game does with that neighbour: { n, st: 'fight' | 'flee' | 'ko' | 'up' | 'stand', hp, t, ... }
    this.remote = new Map();  // id → where another game says that neighbour is: { x, y, yaw, run, st, dn, until }
    this.pvp = new Map();     // player id → { gave (s, the last punch you gave), took (the last they gave you), on (the fight is on) }
    this.pending = null; this.sendT = 0; this.seq = 0;
  }
  get p() { return this.game.player; }
  get stance() { const g = this.game; return !!this.p && !this.p.down && (g.time < this.stanceUntil || [...this.npcs.values()].some(F => F.st === 'fight')); }

  // ---------- your punches ----------
  // Left click (main.js): true when it was a punch (then nothing else is done with the click)
  use() {
    const g = this.game, p = this.p, S = g.social;
    if (!p || p.down || p.mount || p.boat || p.aboard || p.swim || p.pose || g.carry?.held || !S?.can?.() || g.gamemode === 'spectator' || g.scene !== g.world) return false;
    const m = g.mouse, c = this.target(m?.in ? S.pick(m.x, m.y) : null) || this.target(S.pick(null, null, true));
    if (!c) return false;
    if (g.time < this.gapT) return true;
    this.gapT = g.time + GAP_S;
    const dx = nearX(c.e.x, p.x) - p.x, dy = c.e.y - p.y, d = Math.hypot(dx, dy) || 1;
    p.face = { x: dx / d, y: dy / d }; p.dir = [dx, dy];
    // (a straight one with the free hand; with nothing in the other, now and then a hook with it)
    const hook = !g.inv?.held && (this.side = 1 - this.side) === 1;
    S.emote(p, hook ? 'hook' : 'punch');
    this.stanceUntil = g.time + STANCE_S;
    g.combat?.exert?.(0.15);
    this.pending = { c, t: LAND_S, hook };
    return true;
  }
  // Someone a punch can go to: a neighbour (not a child, not asleep or in bed), Nilo, or another player; in reach and in front
  target(c) {
    const p = this.p;
    if (!c || !p || !(c.kind === 'npc' || c.kind === 'player' || (c.kind === 'traveller' && c.e.encounter))) return null;   // (a stranger of an encounter on the road: encounters.js)
    if ((c.kind === 'npc' || c.kind === 'traveller') && (c.e.asleep || c.e.hidden || c.e.down)) return null;
    if (c.kind === 'player' && (c.e.down || c.e.mount || c.e.boat || c.e.swim)) return null;
    const dx = nearX(c.e.x, p.x) - p.x, dy = c.e.y - p.y, d = Math.hypot(dx, dy);
    return d <= REACH ? c : null;
  }
  // The punch lands, if they are still there
  land(P) {
    const g = this.game, p = this.p, c = P.c, e = c.e;
    const dx = nearX(e.x, p.x) - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
    const fx = p.face?.x ?? 0, fy = p.face?.y ?? 1;
    if (d > REACH + 0.2 || (dx * fx + dy * fy) / d < FRONT || e.down) { Audio.swish(); return; }   // (it went into the air)
    Audio.noiseHit(P.hook ? 150 : 190, 0.09, 0.55);
    if (g.scene === g.world) g.wildlife?.noise?.(p.x, p.y, EVENT.shout);
    const n = Math.round(rnd(MINE) * (P.hook ? 1.15 : 1)), dir = [dx / d, dy / d];
    if (c.kind === 'player') this.hitPlayer(c, n, dir);
    else this.hitNpc(c, n, dir);
  }

  // ---------- neighbours ----------
  hitNpc(c, n, dir) {
    const g = this.game, id = c.id, e = c.e;
    // (another game moves them now: it is told, and it counts the punch)
    const R = this.remote.get(id);
    if (R && g.time <= R.until) { this.send({ a: 'hn', id, n, dx: r2(dir[0]), dy: r2(dir[1]) }); g.social?.emote(e, 'stagger', { local: true }); return; }
    let F = this.npcs.get(id);
    const first = !F, stranger = !!e.encounter;   // (a stranger of an encounter on the road: no law, no village; encounters.js)
    if (!F) {
      const temper = stranger ? e.temper || 'kind' : id === RAMIRO ? 'law' : PEOPLE[id]?.temper || 'kind';
      F = { id, n: e, hp: HP, st: id === 'nilo' ? 'stand' : FIGHTERS.has(temper) ? 'fight' : id === RAMIRO ? 'stand' : 'flee', temper, t: 0, hitAt: g.time, punchT: rnd(NPC.every), seq: 0 };
      this.npcs.set(id, F);
      this.take(F);
    }
    F.hp -= n; F.hitAt = g.time; F.calm = 0;
    if (F.st === 'stand' && id !== 'nilo' && id !== RAMIRO) F.st = FIGHTERS.has(F.temper) ? 'fight' : 'flee';
    if (first || F.st === 'flee') F.fleeT = NPC.flee;
    // (the crime, the friendship and the village: once per fight, and again for a knock out)
    if (first && !stranger) {
      g.law?.assaulted?.(id, e);
      g.rep?.change?.(-6, 'assault');
      if (id !== 'nilo') g.neighbors?.addPoints?.(id, -40);
      this.line(F, F.st === 'fight' ? 'brawl.npc.fight' : 'brawl.npc.flee');
    }
    if (stranger) g.encounters?.hit?.(e, F, first);
    if (F.hp <= 0) { this.npcDown(F, dir); if (!stranger) g.law?.assaulted?.(id, e); g.gather?.float?.(t('brawl.ko_them', { name: c.name }), '#ffb0a0'); return; }
    // (the blow: a step back and the head snapping)
    g.social?.emote(e, 'stagger', { local: true }); F.emK = 'stagger';
    if (id !== 'nilo') { e.x += dir[0] * 0.18; e.y += dir[1] * 0.18; }
    this.sendNpc(F, true);
  }
  // Somebody who starts the fight themselves (an encounter's robber: encounters.js): after you, as a gruff neighbour would
  start(e, temper = 'gruff') {
    const g = this.game;
    if (!e?.id || this.npcs.has(e.id)) return;
    const F = { id: e.id, n: e, hp: HP, st: 'fight', temper, t: 0, hitAt: g.time, punchT: 0.6, seq: 0 };
    this.npcs.set(e.id, F);
    this.take(F);
    this.stanceUntil = g.time + STANCE_S;
  }
  // A neighbour this game moves from now on (as law.js take; their routine takes them back after)
  take(F) {
    const n = F.n;
    if (F.id === 'nilo') return;
    n.pose = null; delete n.yaw; n.hidden = n.atHome = n.asleep = n.meal = n.still = false; n.spot = null; n.path = ['brawl']; n.node = 'brawl'; n.lag = 0; n.hold = 0;
  }
  loose(F) { const n = F.n; n.fight = false; n.down = null; delete n.gait; n.vx = n.vy = 0; if (F.id !== 'nilo') { n.path = []; n.now = null; n.wayOf = null; } }
  npcDown(F, dir) {
    const e = F.n;
    F.st = 'ko'; F.t = KO_S; e.fight = false;
    e.down = { seq: ++this.seq, kind: 'ko', v: [dir[0] * 1, 0.2, dir[1] * 1], hit: 'head', hv: [dir[0] * 3.2, 0.6, dir[1] * 3.2] };
    Audio.noiseHit(110, 0.2, 0.6);
    this.sendNpc(F, true);
  }
  // neighbors.js update, for each neighbour: true when this (or another game's fight) moves them now
  drive(n, dt) {
    const F = this.npcs.get(n.id);
    if (F && F.n === n && F.st !== 'stand') { this.run(F, dt); return true; }
    if (F) return false;   // (standing where they are: Ramiro, whom the law moves; update runs it)
    const R = this.remote.get(n.id);
    if (R) {
      if (this.game.time > R.until || R.st === 'end') { this.remote.delete(n.id); n.fight = false; n.down = null; delete n.gait; n.path = []; n.now = null; return false; }
      if (Math.hypot(R.x - n.x, R.y - n.y) > 12) { n.x = R.x; n.y = R.y; }
      const k = 1 - Math.exp(-dt * 10), dx = (R.x - n.x) * k, dy = (R.y - n.y) * k;
      n.vx = dt > 0 ? dx / dt : 0; n.vy = dt > 0 ? dy / dt : 0; n.x += dx; n.y += dy; n.step += Math.hypot(dx, dy) * 3.2;
      n.gait = R.run ? 2 : 0; n.fight = R.st === 'fight'; n.down = R.dn; n.pose = null; n.hidden = false;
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
    if (F.st === 'ko') {
      n.vx = n.vy = 0;
      if ((F.t -= dt) <= 0) { n.down = null; F.st = 'up'; F.t = RISE_S + 0.4; this.sendNpc(F, true); }
    } else if (F.st === 'up') {
      n.vx = n.vy = 0;
      if ((F.t -= dt) <= 0) { this.line(F, 'brawl.npc.beaten'); this.end(F); return; }
    } else if (F.st === 'flee') {
      // (away from you, round what is in the way; then back to their day)
      if ((F.fleeT -= dt) <= 0 || d > APART) { this.end(F); return; }
      this.step(n, n.x - dx / d * 4, n.y - dy / d * 4, NPC.run, dt);
    } else if (F.st === 'stand') {
      n.vx = n.vy = 0; n.faceTo(dx, dy);
      if (g.time - F.hitAt > 6) { this.end(F); return; }
    } else if (F.st === 'fight') {
      // (you knocked out, gone far or left alone long enough: it is over)
      if (p.down?.kind === 'ko' || p.down?.kind === 'dead') { if (!F.won) { F.won = true; this.line(F, 'brawl.npc.won'); } F.calm = (F.calm || 0) + dt; if (F.calm > 2.5) { this.end(F); return; } }
      else if (d > APART || g.time - F.hitAt > NPC.calm) { this.end(F); return; }
      if (d > NPC.near) this.step(n, nearX(p.x, n.x), p.y, d > 4 ? NPC.run : NPC.speed, dt, NPC.near);
      else { n.vx = n.vy = 0; n.faceTo(dx, dy); }
      if ((F.punchT -= dt) <= 0 && d < REACH && !p.down) {
        F.punchT = rnd(NPC.every); F.hook = !F.hook;
        g.social?.emote(n, F.hook ? 'hook' : 'punch', { local: true }); F.emK = F.hook ? 'hook' : 'punch';
        F.landT = LAND_S;
        this.sendNpc(F, true);
      }
      if (F.landT !== undefined && (F.landT -= dt) <= 0) {
        F.landT = undefined;
        const fx = n.dir?.[0] ?? 0, fy = n.dir?.[1] ?? 1, l = Math.hypot(fx, fy) || 1;
        if (d <= REACH + 0.15 && (dx * fx + dy * fy) / (d * l) > FRONT && !p.down) this.hurtMe(Math.round(rnd(THEIRS)), [dx / d, dy / d], PEOPLE[F.id]?.name || F.n?.name || '');
        else Audio.swish();
      }
    }
    if ((F.sendT = (F.sendT || 0) - dt) <= 0) this.sendNpc(F);
  }
  // A step of a neighbour towards (tx, ty), stopping stop away, sliding along what is in the way (as law.js move)
  step(n, tx, ty, speed, dt, stop = 0) {
    const w = this.game.world, dx = tx - n.x, dy = ty - n.y, d = Math.hypot(dx, dy);
    if (!(dt > 0) || d < stop + 0.02) { n.vx = n.vy = 0; return; }
    const sp = Math.min(speed, (d - stop) / dt), q = { x: n.x + dx / d * sp * dt, y: n.y + dy / d * sp * dt };
    const cols = w.collidersNear(n.x, n.y).filter(c => !c.shut && !c.pond && !c.dig && c.npc === undefined && c.top === undefined);
    collide(q, cols, 0.28);
    if (w.blocked?.(q.x, q.y) && !w.blocked(n.x, n.y)) { if (!w.blocked(q.x, n.y)) q.y = n.y; else if (!w.blocked(n.x, q.y)) q.x = n.x; else { q.x = n.x; q.y = n.y; } }
    const mx = q.x - n.x, my = q.y - n.y, m = Math.hypot(mx, my);
    n.vx = mx / dt; n.vy = my / dt; n.x = q.x; n.y = q.y; n.step += m * 3.2;
    n.gait = speed > NPC.speed + 0.1 && m > 2 * dt ? 2 : 0;
    n.faceTo(m > 0.2 * dt ? mx : dx, m > 0.2 * dt ? my : dy);
  }
  end(F) {
    this.npcs.delete(F.id);
    this.loose(F);
    this.sendNpc(F, true, true);
  }
  line(F, key) {
    const l = tList(`${key}.${F.temper}`), list = l.length ? l : tList(key);
    if (list.length) this.game.social?.say(F.n, formatMessage(any(list), { name: this.p?.name || '' }), { name: PEOPLE[F.id]?.name || F.n?.name || '' });
  }

  // ---------- you, hit ----------
  // dir: where the blow goes (from them to you)
  hurtMe(n, dir, who) {
    const g = this.game, p = this.p;
    if (!p || p.down || g.dying) return;
    this.hp -= n; this.lastHurt = g.time; this.stanceUntil = g.time + STANCE_S;
    g.flashHurt = g.time + 0.2;
    Audio.noiseHit(170, 0.1, 0.6);
    if (this.hp <= 0) {
      this.hp = HP * 0.35;
      if (g.down?.knock('ko', { v: [dir[0] * 1, 0.2, dir[1] * 1], s: PLAYER_KO_S, hit: 'head', hv: [dir[0] * 3.2, 0.6, dir[1] * 3.2] })) hud.toast(t('brawl.ko_you', { name: who }), 'warn');
      return;
    }
    g.social?.emote(p, 'stagger', { local: false });
    if (!p.down) { const w = g.world; const x = p.x + dir[0] * 0.15, y = p.y + dir[1] * 0.15; if (!w?.blocked?.(x, y)) { p.x = x; p.y = y; } }
  }

  // ---------- players ----------
  hitPlayer(c, n, dir) {
    const g = this.game, id = c.id, F = this.duel(id);
    F.gave = g.time;
    const on = this.isOn(F);
    if (!on && !F.asked) { F.asked = true; hud.toast(t('brawl.challenged_them', { name: c.name }), 'social'); }
    if (on && !F.on) { F.on = true; hud.toast(t('brawl.on', { name: c.name }), 'social'); }
    this.send({ a: 'hp', to: id, n, dx: r2(dir[0]), dy: r2(dir[1]) });
  }
  duel(id) { let F = this.pvp.get(id); if (!F) this.pvp.set(id, (F = { gave: -1e9, took: -1e9 })); return F; }
  // Both punched each other within CONSENT_S, and nobody stopped: the fight is on
  isOn(F) { const g = this.game; return !!F.on || (g.time - F.gave < CONSENT_S && g.time - F.took < CONSENT_S); }

  // ---------- the network ----------
  send(m) { const L = this.game.live; if (L?.joined && !Profile.server) L.net?.send({ t: 'bw', ...m }); }
  sendNpc(F, now = false, end = false) {
    F.sendT = SEND_S;
    const n = F.n, L = this.game.live;
    if (!L?.joined || Profile.server) return;
    const yaw = Math.atan2(n.dir?.[0] ?? 0, n.dir?.[1] ?? 1), D = n.down;
    this.send({ a: 'npc', id: F.id, x: r2(n.x), y: r2(n.y), yaw: r2(yaw), run: n.gait === 2 ? 1 : undefined, st: end ? 'end' : F.st, dn: D ? [D.seq, r2(D.v[0]), r2(D.v[1]), r2(D.v[2])] : undefined, em: now && F.emK ? F.emK : undefined });
    if (now) F.emK = null;
  }
  // A 'bw' from another player (live.js)
  heard(conn, peer, m) {
    const g = this.game, p = this.p;
    if (!p || !peer?.id || g.scene !== g.world) return;
    const num = v => Number.isFinite(v) ? v : 0;
    if (m.a === 'npc' && typeof m.id === 'string' && Object.prototype.hasOwnProperty.call(PEOPLE, m.id)) {
      if (![m.x, m.y, m.yaw].every(Number.isFinite) || !['fight', 'flee', 'ko', 'up', 'stand', 'end'].includes(m.st)) return;
      const n = m.id === 'nilo' ? g.world.nilo : g.neighbors.people.find(q => q.id === m.id);
      if (!n) return;
      const was = this.remote.get(m.id), dn = Array.isArray(m.dn) && Number.isFinite(m.dn[0]) ? (was?.dn?.raw === m.dn[0] ? was.dn : { raw: m.dn[0], seq: 1e6 + m.dn[0] + Math.random(), kind: 'ko', v: [num(m.dn[1]), num(m.dn[2]), num(m.dn[3])].map(v => Math.max(-8, Math.min(8, v))), hit: 'head' }) : null;
      if (this.npcs.has(m.id)) return;   // (this game moves them: its own word wins)
      this.remote.set(m.id, { x: m.x, y: m.y, yaw: m.yaw, run: !!m.run, st: m.st, dn, until: g.time + (m.st === 'end' ? 0.05 : REMOTE_S) });
      if (m.id === 'nilo') { n.down = dn; n.fight = m.st === 'fight'; }
      if (typeof m.em === 'string' && ['punch', 'hook', 'stagger'].includes(m.em)) g.social?.emote(n, m.em, { local: true });
      return;
    }
    // (a punch to a neighbour this game moves, from another player: counted here)
    if (m.a === 'hn' && typeof m.id === 'string') {
      const F = this.npcs.get(m.id), d = Math.hypot(num(m.dx), num(m.dy)) || 1;
      if (F && F.st !== 'ko' && F.st !== 'up') this.hitNpc({ kind: 'npc', id: m.id, e: F.n, name: PEOPLE[m.id]?.name || '' }, Math.max(0, Math.min(40, num(m.n))), [num(m.dx) / d, num(m.dy) / d]);
      return;
    }
    // (a punch to you: only in a fight you both want)
    if (m.a === 'hp' && m.to === me()) {
      const F = this.duel(peer.id), e = peer.entity;
      F.took = g.time;
      if (!e || Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y) > REACH + 1.5) return;
      if (!this.isOn(F)) { if (!F.told || g.time - F.told > 10) { F.told = g.time; hud.toast(t('brawl.challenged_you', { name: peer.name }), 'social'); } return; }
      if (!F.on) { F.on = true; hud.toast(t('brawl.on', { name: peer.name }), 'social'); }
      const d = Math.hypot(num(m.dx), num(m.dy)) || 1;
      this.hurtMe(Math.max(0, Math.min(40, num(m.n))), [num(m.dx) / d, num(m.dy) / d], peer.name);
    }
  }

  update(dt) {
    const g = this.game, p = this.p;
    if (!p) return;
    const P = this.pending;
    if (P && (P.t -= dt) <= 0) { this.pending = null; if (!p.down) this.land(P); }
    // (Nilo, who is not one of the walking neighbours, and whoever only stands: run here)
    for (const F of [...this.npcs.values()]) if (F.id === 'nilo' || F.st === 'stand') this.run(F, dt);
    if (this.hp < HP && g.time - this.lastHurt > REGEN_AFTER) this.hp = Math.min(HP, this.hp + REGEN * dt);
    p.fight = this.stance;
    // (a fight between players: over when apart, or quiet long enough)
    for (const [id, F] of this.pvp) {
      const q = [...(g.live?.peers?.values() || [])].find(x => x.id === id), e = q?.entity;
      const far = !e || Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y) > APART;
      if ((F.on && (far || (g.time - F.gave > FIGHT_S && g.time - F.took > FIGHT_S))) || (!F.on && g.time - Math.max(F.gave, F.took) > CONSENT_S + 5)) {
        if (F.on) hud.toast(t('brawl.over'), 'social');
        this.pvp.delete(id);
      }
    }
  }
}
