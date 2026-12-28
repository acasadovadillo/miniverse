// Bounty hunters (ROADMAP FASE 4 «Cazarrecompensas»; ?cazarrecompensas=0: none, as before). Two sides of it:
//
// After you: while you owe WANTED or more in some region (law.js by region) and are out of the village (Ramiro's land), now and
// then a bounty hunter (a grown stranger, never anybody's child) comes looking for you. He goes by your trail: where you were seen
// in the open TRAIL_S ago, never where you are now. He walks there and searches round it; if he sees you (in sight, not under a
// roof, less far if you crouch or it is night) he runs after you at Ramiro's chasing speed (lawrules.js SPEEDS, so the sprint and
// its stamina outrun him), and if he keeps hold of you a moment he grabs you, as Ramiro's arrest: pay him all you owe (settled as at
// Ramiro's desk: law.js 'payall') or go with him to the cell. He never hurts anybody: hit him and he defends himself with his fists
// (brawl.js), and knocked out he gives up. Hide under a roof, outrun him or leave him far behind, and he loses you; at the village's
// edge he stops. Each game its own, never saved; the record he settles is the host's (law.js lawdo).
//
// Yours to bring in: Ramiro (a talk, or the notices at his desk) offers one bounty a day on an outlaw (a grown stranger, made up from
// a seed) last seen at a hamlet near the village. Go there: when he sees you he runs (and tires) or fights. Knock him out in a
// fist fight (brawl.js), tie his hands with a rope and walk him to Ramiro's office for the reward. Alive only: beaten to death, it
// is over with no reward (and seen, or by day, it is a murder: law.js). The bounty you took is saved with your game (bountyJob).
import { Person } from './entities.js';
import { personOf } from './travellers.js';
import { RAMIRO, OFFICE } from './law.js';
import { WANTED, SPEEDS, minsOf } from './lawrules.js';
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { talkOptions } from './talk.js';
import { BODY_S, BODY_FAR } from './deaths.js';
import { inBounds } from './world/village.js';
import { nearX, dxOf } from './world/planet.js';
import { dirOf8 } from './lookout.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t, tList, formatMessage, getLang } from './i18n.js';
import { blips } from './ui/blips.js';
import { apagada } from './opciones.js';
import { knifeOf } from './knives.js';

const OFF = apagada('cazarrecompensas');
// After you: s of being wanted out of the village before the first one, and between one and the next; how old the trail he follows is;
// m from it he starts; how far he sees you; his walk; s he searches round your trail; m he gives up at
const FIRST = [150, 300], NEXT = [420, 780], TRAIL_S = 30, START = [40, 55], SIGHT = 20, WALK = 1.5, SEARCH_S = 45, GONE_R = 90;
const CATCH_R = 1.1, CATCH_S = 1, LOST_S = 20, CHASE_S = 120, ANSWER_S = 30;
// Yours: m from the hamlet he is about; how near he notices you; his run, s before he tires and then his pace; m and s away he is lost;
// m from Ramiro's desk (or from him) he is handed over; the reward
const NEAR_R = 80, NOTICE_R = 10, RUN = 4.4, TIRE_S = 25, TIRED = 2.4, ESCAPE_R = 55, ESCAPE_S = 12, HAND_R = 7, ACT_R = 2.4;
const REWARD = [30000, 90000], SEARCH_R = 1800, CRIMES = 4, ROPE = 'cuerda';
// On the maps: m round where he was last seen (the hamlet), and how far off its centre is from the hamlet (a share of it: never the spot)
const AREA_R = 60, AREA_OFF = 0.4;
const TYPES = ['pedlar', 'woodcutter', 'fisher', 'pilgrim'];
const rnd = ([a, b]) => a + Math.random() * (b - a);
const any = key => { const l = tList(key); return l.length ? l[Math.floor(Math.random() * l.length)] : ''; };
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);

let uid = 0;

export class Bounty {
  constructor(game) { this.game = game; this.job = null; this.lastDay = -1; this.clear(); }
  clear() {
    this.people = []; this.hunter = null; this.outlaw = null; this.poi = null; this.seen = null;
    this.wait = rnd(FIRST); this.lookT = 0; this.trailT = 0; this.jobT = 0; this.asking = false; this.mark = null;
  }
  get world() { return this.game.world; }
  get p() { return this.game.player; }
  reset(save) {
    this.clear();
    const j = save?.bountyJob;
    this.job = isMap(j) && typeof j.place === 'string' && Number.isFinite(j.seed) && Number.isFinite(j.n) ? { place: j.place.slice(0, 24), seed: j.seed, name: String(j.name || '').slice(0, 24), crime: Math.max(1, Math.min(CRIMES, j.crime | 0)), n: Math.max(1, Math.min(REWARD[1], Math.round(j.n))), fights: !!j.fights } : null;
    this.lastDay = Number.isFinite(save?.bountyDay) ? save.bountyDay : -1;
  }
  save(out) { if (this.job) out.bountyJob = this.job; if (this.lastDay >= 0) out.bountyDay = this.lastDay; }
  onEnd() { this.clear(); }

  // ---------- people ----------
  person(x, y, seed, type, temper, role) {
    const q = personOf({ seed, type }), e = new Person({ x, y, look: q.look });
    return Object.assign(e, { id: `bh:${++uid}`, eid: `bh:${uid}`, name: q.name, temper, encounter: true, bounty: role, hidden: false, step: 0, gait: 0 });
  }
  add(e) { this.people.push(e); }
  drop(e) { const i = this.people.indexOf(e); if (i >= 0) this.people.splice(i, 1); const F = this.game.brawl?.npcs.get(e.id); if (F) this.game.brawl.end(F); }
  dist(e) { const p = this.p; return Math.hypot(dxOf(e.x, p.x), e.y - p.y); }
  say(e, key, more = {}) { if (!e || e.dead) return; const s = any(key); if (s) this.game.social?.say(e, formatMessage(s, { name: this.p?.name || '', ...more }), { name: e.name }); }
  // Somewhere a person can stand round (x, y), r m off: not water, not in the way, not in the village
  spotNear(x, y, r, a0) {
    const w = this.world;
    for (let i = 0; i < 8; i++) {
      const a = a0 + i * 0.785, qx = x + Math.sin(a) * r, qy = y + Math.cos(a) * r;
      if (!w.water?.(qx, qy) && !w.blocked?.(qx, qy) && !inBounds(qx, qy)) return [qx, qy];
    }
    return null;
  }
  // Is the player in sight of e, from m away at most (less crouched or at night; never under a roof)?
  sees(e, range = SIGHT) {
    const g = this.game, p = this.p, d = this.dist(e);
    if (g.law?.sheltered?.(p.x, p.y) || p.inside) return false;
    const r = range * (p.crouch ? 0.45 : 1) * (g.days?.isNight?.() ? 0.6 : 1);
    return d <= r && (d < 2 || this.world.reaches(e.x, e.y, nearX(p.x, e.x), p.y));
  }

  // ---------- each frame ----------
  update(dt) {
    const g = this.game, p = this.p;
    if (OFF || !p || Profile.server || g.mode !== 'play') return;
    if (g.scene !== this.world) { if (this.hunter) this.hunterGone(false); return; }
    for (const e of this.people) e.driven = !!g.brawl?.drive(e, dt);
    this.hunt(dt);
    this.bring(dt);
  }

  // ---------- after you ----------
  // What you owe where it is WANTED or more (0: nobody comes)
  wanted() {
    const L = this.game.law;
    if (!L?.active || L.jailed || this.game.gamemode !== 'survival') return 0;
    let s = 0;
    for (const q of L.regions()) if (q.n >= WANTED) s += q.n;
    return s;
  }
  hunt(dt) {
    const g = this.game, p = this.p, H = this.hunter;
    if (!H) {
      if ((this.lookT -= dt) > 0) return;
      this.lookT = 1;
      if (!this.wanted() || inBounds(p.x, p.y) || g.gamemode === 'spectator') return;
      // (your trail: where you were in the open, renewed every TRAIL_S; he goes by that)
      if ((this.trailT -= 1) <= 0 && !g.law?.sheltered?.(p.x, p.y) && !p.inside && !p.crouch) { this.seen = [p.x, p.y]; this.trailT = TRAIL_S; }
      if (this.seen && (this.wait -= 1) <= 0) this.wait = this.spawnHunter() ? Infinity : 20;
      return;
    }
    const e = H.e, d = this.dist(e);
    H.t += dt;
    if (e.dead) { if ((H.deadT = (H.deadT || 0) + dt) > BODY_S || d > BODY_FAR) this.hunterGone(false); return; }
    if (d > GONE_R) { this.hunterGone(false); return; }
    if (e.driven) {
      const F = g.brawl.npcs.get(e.id);
      if (F?.st === 'ko') H.beaten = true;
      // (you knocked out by him: he stops, and takes you when you are up)
      if (!H.beaten && p.down?.kind === 'ko' && F) { g.brawl.end(F); H.st = 'grab'; }
      return;
    }
    if (H.beaten && H.st !== 'leave') { this.say(e, 'bounty.say.hunter.beaten'); this.leave(H); }
    if (H.st === 'hold') { e.vx = e.vy = 0; e.faceTo(nearX(p.x, e.x) - e.x, p.y - e.y); return; }
    if (H.st === 'grab') { if (!p.down && d < 4) this.arrest(); else if (!p.down) this.chase(H, 'chase'); return; }
    if (H.st === 'leave') {
      const s = Math.sign(dxOf(e.x, p.x)) || 1;
      g.brawl?.step(e, e.x + s * 6, e.y + (e.y > p.y ? 6 : -6), WALK, dt);
      if (d > 60 || H.t - H.leftAt > 40) this.hunterGone(false);
      return;
    }
    if (!this.wanted() || g.law?.jailed) { this.leave(H); return; }
    if (H.st === 'track' || H.st === 'search') {
      if ((H.lookT -= dt) <= 0) { H.lookT = 0.5; if (this.sees(e)) { this.chase(H, 'spot'); return; } }
      const [gx, gy] = H.goal, gd = Math.hypot(dxOf(gx, e.x), gy - e.y);
      g.brawl?.step(e, nearX(gx, e.x), gy, WALK, dt, 0.3);
      if (gd < 1 || (H.stepT -= dt) <= 0) {
        if (H.st === 'track') { H.st = 'search'; H.searchT = 0; }
        const c = this.seen || H.goal, q = this.spotNear(c[0], c[1], 4 + Math.random() * 10, Math.random() * 6.28);
        if (q) H.goal = q;
        H.stepT = 8;
      }
      if (H.st === 'search' && (H.searchT += dt) > SEARCH_S) { this.say(e, 'bounty.say.hunter.lost'); this.leave(H); }
      return;
    }
    // (after you: as Ramiro, law.js constable)
    const free = !p.mount && !p.boat && !p.aboard && !p.sleeping && !p.swim && !g.vehicles?.driving, seen = this.sees(e, SIGHT + 8);
    H.lost = seen ? 0 : H.lost + dt;
    H.near = d < CATCH_R && free && seen ? H.near + dt : Math.max(0, H.near - dt * 0.5);
    g.brawl?.step(e, nearX(p.x, e.x), p.y, (g.law?.level?.() === 'hunted' ? SPEEDS.hunted : SPEEDS.wanted), dt, 0.8);
    if (e.vx || e.vy) e.gait = 2;
    if (H.near >= CATCH_S && !this.asking) { this.arrest(); return; }
    if (H.lost > LOST_S || H.t - H.chaseAt > CHASE_S || inBounds(p.x, p.y)) { this.say(e, 'bounty.say.hunter.lost'); hud.toast(t('bounty.hunter.lost'), 'good'); this.leave(H); }
  }
  spawnHunter() {
    const s = this.seen, q = s && this.spotNear(s[0], s[1], rnd(START), Math.random() * 6.28);
    if (!q) return false;
    const e = this.person(q[0], q[1], Math.random(), Math.random() < 0.5 ? 'woodcutter' : 'pedlar', 'gruff', 'hunter');
    this.hunter = { e, st: 'track', t: 0, goal: [s[0], s[1]], lookT: 0, stepT: 60, lost: 0, near: 0, chaseAt: 0, leftAt: 0, beaten: false };
    this.add(e);
    return true;
  }
  chase(H, why) {
    H.st = 'chase'; H.chaseAt = H.t; H.lost = 0; H.near = 0;
    if (why === 'spot') { this.say(H.e, 'bounty.say.hunter.spot'); this.game.social?.emote(H.e, 'point', { local: true }); hud.toast(t('bounty.hunter.after'), 'warn'); Audio.error(); }
  }
  leave(H) { if (H.st !== 'leave') { H.st = 'leave'; H.leftAt = H.t; } }
  hunterGone(beaten) {
    const H = this.hunter;
    if (!H) return;
    this.drop(H.e);
    this.hunter = null;
    this.wait = rnd(NEXT) * (beaten || H.beaten ? 1.5 : 1);
  }
  // He has you: pay him all of it, or the cell (law.js: 'payall', 'serve')
  async arrest() {
    const g = this.game, L = g.law, H = this.hunter, p = this.p;
    if (!H || this.asking || !p) return;
    if (!L?.active || !L.bounty() || L.jailed) { this.leave(H); return; }
    if (!L.freeToAnswer) { H.near = 0; return; }
    H.st = 'hold';
    const n = L.settle(undefined, false), mins = minsOf(L.arrestCost()), list = [];
    if (g.money >= n) list.push(['payall', t('law.pay', { n })]);
    list.push(['serve', t('bounty.hunter.go', { mins })]);
    const last = list.length - 1;
    let a = 'serve';
    this.asking = true;
    try {
      g.social?.cancel?.(); g.archery?.cancel?.();
      if (g.build?.on) g.build.toggle(false);
      g.closeWindows?.();
      g.busy = true; p.stop();
      g.social?.emote(H.e, 'arrest', { local: true });
      const pick = await hud.ask(H.e.name, t('bounty.hunter.q', { n, name: p.name }), list.map(q => q[1]), { timeout: ANSWER_S, pick: last });
      a = list[pick]?.[0] || list[last][0];
      if (g.player) L.ask(a);
    } finally { this.asking = false; g.busy = false; }
    if (this.hunter !== H) return;
    this.say(H.e, a === 'serve' ? 'bounty.say.hunter.taken' : 'bounty.say.hunter.paid');
    this.leave(H);
  }

  // ---------- yours to bring in ----------
  jobPoi() {
    const J = this.job;
    if (!J) return null;
    if (this.poi?.key !== J.place) { try { this.poi = this.game.places?.poiOf?.(J.place) || null; } catch { this.poi = null; } }
    return this.poi;
  }
  // (the maps, blips.js) The area he was last seen about while the bounty is yours: a circle round the hamlet, its centre off it
  // by the job's seed (where in it he stands is for you to find). None once his hands are tied: he is with you. Made once a job
  // (and language)
  area() {
    const J = this.job, poi = J && this.jobPoi();
    if (!poi || this.outlaw?.st === 'tied') return null;
    const M = this.mark, lang = getLang();
    if (M?.job === J && M.lang === lang) return M;
    const a = (J.seed * 37 % 1) * Math.PI * 2, off = AREA_R * AREA_OFF * (0.4 + 0.6 * (J.seed * 53 % 1)), x = poi.x + Math.sin(a) * off, y = poi.y + Math.cos(a) * off;
    return (this.mark = { job: J, lang, x, y, r: AREA_R, name: t('map.bounty', { name: J.name }), sub: t('map.card.bounty'), to: { x, y, kind: 'point' } });
  }
  bring(dt) {
    const g = this.game, p = this.p, J = this.job, O = this.outlaw;
    if (!O) {
      if (!J || (this.jobT -= dt) > 0) return;
      this.jobT = 1;
      const poi = this.jobPoi();
      if (poi && Math.hypot(dxOf(poi.x, p.x), poi.y - p.y) < NEAR_R) this.spawnOutlaw(poi);
      return;
    }
    const e = O.e, d = this.dist(e);
    O.t += dt;
    if (O.st === 'dead') { if (O.t > BODY_S || d > BODY_FAR) this.outlawGone(); return; }
    if (e.driven) {
      const F = g.brawl.npcs.get(e.id);
      O.st = F?.st === 'ko' ? 'beaten' : F?.st === 'up' ? 'beaten' : 'fight';
      return;
    }
    // (up again before his hands were tied: off he goes, tired)
    if (O.st === 'beaten' || O.st === 'fight') { O.st = 'flee'; O.run = TIRE_S; O.far = 0; }
    if (O.st === 'idle') {
      if (d > NEAR_R * 1.5) { this.outlawGone(); return; }
      if (d < NOTICE_R && (O.lookT -= dt) <= 0) { O.lookT = 0.5; if (this.sees(e, NOTICE_R)) this.react(O); }
      return;
    }
    if (O.st === 'flee') {
      const ax = dxOf(e.x, p.x), ay = e.y - p.y, m = Math.hypot(ax, ay) || 1;
      O.run += dt;
      g.brawl?.step(e, e.x + ax / m * 6, e.y + ay / m * 6, O.run < TIRE_S ? RUN : TIRED, dt);
      if (e.vx || e.vy) e.gait = O.run < TIRE_S ? 2 : 1;
      O.far = d > ESCAPE_R ? O.far + dt : 0;
      if (O.far > ESCAPE_S) { if (!O.cut) hud.toast(t('bounty.outlaw.escaped', { name: e.name }), 'warn'); this.outlawGone(); this.jobT = 120; }
      return;
    }
    if (O.st === 'tied') {
      // (tied: walked behind you; left far behind (a horse, a door), he is brought along on the rope)
      if (d > 25) { const f = p.face || { x: 0, y: 1 }; e.x = p.x - (f.x || 0) * 1.5; e.y = p.y - (f.y || 1) * 1.5; }
      else g.brawl?.step(e, nearX(p.x, e.x), p.y, Math.max(1.3, Math.min(5.5, d * 1.6)), dt, 1.3);
      const n = g.law?.man, atDesk = Math.hypot(dxOf(OFFICE.desk[0], e.x), OFFICE.desk[1] - e.y) < HAND_R || (!!OFFICE.out && Math.hypot(dxOf(OFFICE.out[0], e.x), OFFICE.out[1] - e.y) < HAND_R);
      if ((atDesk || (n && !n.hidden && Math.hypot(dxOf(n.x, e.x), n.y - e.y) < 4)) && d < HAND_R) this.handOver();
    }
  }
  spawnOutlaw(poi) {
    const J = this.job, q = this.spotNear(poi.x, poi.y, 6 + (J.seed * 97 % 1) * 6, J.seed * 6.28);
    if (!q) { this.jobT = 10; return; }
    const e = this.person(q[0], q[1], J.seed, TYPES[Math.floor(J.seed * 13) % TYPES.length], J.fights ? 'gruff' : 'kind', 'outlaw');
    e.name = J.name || e.name;
    e.faceTo(Math.sin(J.seed * 40), Math.cos(J.seed * 40));
    this.outlaw = { e, st: 'idle', t: 0, run: 0, far: 0, lookT: 0 };
    this.add(e);
  }
  // He sees you coming: runs, or fights
  react(O) {
    const e = O.e;
    if (O.st !== 'idle') return;
    if (this.job?.fights) { O.st = 'fight'; this.say(e, 'bounty.say.outlaw.fight'); this.game.brawl?.start(e, 'gruff'); }
    else { O.st = 'flee'; O.run = 0; O.far = 0; this.say(e, 'bounty.say.outlaw.flee'); }
    Audio.error?.();
  }
  outlawGone() { const O = this.outlaw; if (!O) return; this.drop(O.e); this.outlaw = null; }
  tie() {
    const g = this.game, O = this.outlaw;
    if (!O || O.st !== 'beaten' || !O.e.down || !this.job) return;
    if ((g.inv?.count?.(ROPE) || 0) < 1) { g.gather?.float?.(t('bounty.need_rope'), '#ffb0a0'); Audio.error(); return; }
    g.inv.remove(ROPE, 1);
    const F = g.brawl?.npcs.get(O.e.id);
    if (F) g.brawl.end(F);
    Object.assign(O.e, { down: null, fight: false, tied: true });
    O.st = 'tied';
    g.social?.emote(this.p, 'inspect', { local: false });
    this.say(O.e, 'bounty.say.outlaw.tied');
    hud.toast(t('bounty.tied', { name: O.e.name }), 'good');
  }
  // A knife in the hand cuts the rope on his wrists (knives.js): he is let go, off he runs, tired, and the bounty is given up
  // (the rope, cut, is lost)
  cutFree() {
    const g = this.game, O = this.outlaw;
    if (!O || O.st !== 'tied' || !knifeOf(g.inv?.held?.id)) return;
    O.e.tied = false;
    Object.assign(O, { st: 'flee', run: TIRE_S, far: 0, cut: true });
    g.social?.emote(this.p, 'inspect', { local: false });
    Audio.noiseHit?.(420, 0.08, 0.15);
    const J = this.job;
    if (J) { this.job = null; hud.toast(t('bounty.cut', { name: O.e.name })); }
    g.onSave?.();
  }
  handOver() {
    const g = this.game, J = this.job, O = this.outlaw;
    if (!J || !O) return;
    g.addMoney?.(J.n);
    Audio.coins ? Audio.coins() : Audio.pickup();
    hud.toast(t('bounty.paid', { n: J.n, name: O.e.name }), 'money');
    g.rep?.change?.(3, 'help');
    const n = g.law?.man;
    if (n) g.social?.say(n, formatMessage(any('bounty.say.ramiro.thanks'), { name: this.p?.name || '' }), { name: PEOPLE[RAMIRO]?.name || '' });
    this.job = null; this.outlawGone();
    g.onSave?.();
  }

  // ---------- Ramiro's notices ----------
  // (talk: from a talk with him, which keeps the game busy itself)
  async offer(talk = false) {
    const g = this.game, L = g.law, p = this.p, who = PEOPLE[RAMIRO]?.name || '';
    if (OFF || !L?.active || !p || (g.busy && !talk) || this.job) return;
    const day = L.today();
    if (this.lastDay === day) { await hud.say(who, [t('bounty.offer.none')]); return; }
    let poi = null;
    // (the nearest hamlet, or on odd days the next one)
    try { poi = g.places?.nearest?.(p.x, p.y, ['aldea'], SEARCH_R) || null; if (poi && day % 2) poi = g.places.nearest(p.x, p.y, ['aldea'], SEARCH_R, new Set([poi.key])) || poi; } catch { poi = null; }
    if (!poi) { await hud.say(who, [t('bounty.offer.nobody')]); return; }
    const seed = ((day * 7919 + (poi.key.length * 131)) % 9973) / 9973 + 0.0001, q = personOf({ seed, type: TYPES[Math.floor(seed * 13) % TYPES.length] });
    const crime = 1 + Math.floor(seed * 1000) % CRIMES, far = Math.hypot(dxOf(poi.x, p.x), poi.y - p.y);
    const n = Math.round(Math.min(REWARD[1], REWARD[0] + far * 30));
    const place = g.places.title(poi), dir = t(`place.dir.${dirOf8(dxOf(poi.x, p.x), poi.y - p.y)}`);
    if (!talk) g.busy = true;
    let pick = 1;
    try { pick = await hud.ask(who, t('bounty.offer.q', { name: q.name, crime: t(`bounty.crime.${crime}`), place, dir, n }), [t('bounty.offer.take'), t('law.not_now')]); } finally { if (!talk) g.busy = false; }
    if (pick !== 0 || !g.player) return;
    this.job = { place: poi.key, seed, name: q.name, crime, n, fights: Math.floor(seed * 100) % 2 === 0 };
    this.lastDay = day; this.poi = null; this.jobT = 0;
    hud.toast(t('bounty.taken', { name: q.name, place }), 'good');
    g.onSave?.();
  }
  async giveUp(talk = false) {
    const g = this.game, J = this.job;
    if (!J || (g.busy && !talk)) return;
    if (!talk) g.busy = true;
    let pick = 1;
    try { pick = await hud.ask(PEOPLE[RAMIRO]?.name || '', t('bounty.drop.q', { name: J.name }), [t('bounty.drop.yes'), t('law.not_now')]); } finally { if (!talk) g.busy = false; }
    if (pick !== 0 || this.job !== J) return;
    this.job = null; this.outlawGone();
    hud.toast(t('bounty.dropped', { name: J.name }));
    g.onSave?.();
  }
  // (law.js deskAction) The notices at his desk, as an alt
  deskAlt() {
    if (OFF || Profile.server || !this.game.law?.active) return null;
    return this.job ? { text: t('bounty.opt.drop', { name: this.job.name }), run: () => this.giveUp() } : { text: t('bounty.desk'), run: () => this.offer() };
  }

  // ---------- brawl.js ----------
  // One of ours was punched by you
  hit(e) {
    if (!this.people.includes(e)) return;
    const H = this.hunter, O = this.outlaw;
    if (H?.e === e && H.st !== 'leave' && H.st !== 'chase') this.chase(H, 'hit');
    if (O?.e === e && (O.st === 'idle' || O.st === 'flee')) { if (O.st === 'idle') this.say(e, 'bounty.say.outlaw.fight'); O.st = 'fight'; }
  }
  // One of ours died of your fists: the bounty is gone; seen, or by day, a murder (law.js)
  died(e) {
    if (!this.people.includes(e)) return;
    const g = this.game, H = this.hunter, O = this.outlaw;
    if (O?.e === e) { O.st = 'dead'; O.t = 0; if (this.job) { hud.toast(t('bounty.outlaw.dead', { name: e.name }), 'warn'); this.job = null; g.onSave?.(); } }
    if (H?.e === e) { H.deadT = 0; this.wait = rnd(NEXT) * 2; }
    if (g.rep?.witness?.(e.x, e.y, null) || !g.days?.isNight?.()) g.law?.murdered?.(e.eid, e);
  }

  // ---------- what E does, what is drawn, what they say ----------
  entities(scene) { return scene === this.world && this.people.length ? this.people : null; }
  action(e) {
    const O = this.outlaw;
    if (!O || O.e !== e || e.dead) return null;
    if (O.st === 'idle') return { text: t('bounty.outlaw.confront', { name: e.name }), run: () => this.react(O) };
    if (O.st === 'beaten' && e.down) return { text: t('bounty.outlaw.tie'), hold: 1, run: () => this.tie() };
    if (O.st === 'tied' && knifeOf(this.game.inv?.held?.id)) return { text: t('bounty.outlaw.cut', { name: e.name }), hold: 1, run: () => this.cutFree() };
    return null;
  }
  aimables(p, sc, box) {
    const O = this.outlaw;
    if (!O || sc !== this.world || this.dist(O.e) > 4) return null;
    const e = O.e, act = this.action(e);
    return act ? [{ kind: 'sys', e, box: box(nearX(e.x, p.x), e.y, 0.4, 0.4, 0, this.game.view3d?.personHeight?.(e, 1.6) ?? 1.6), act: () => this.action(e) }] : null;
  }
  interact(p, sc) {
    const O = this.outlaw;
    return O && sc === this.world && Math.hypot(dxOf(O.e.x, p.x), O.e.y - p.y) < ACT_R ? this.action(O.e) : null;
  }
  // (social.js) Their answer to a greeting or a provocation
  answer(e, a) { return { text: formatMessage(any(e.bounty === 'hunter' ? 'bounty.say.hunter.greet' : 'bounty.say.outlaw.greet'), { name: this.p?.name || '' }), gesture: a ? 'dismiss' : 'nod' }; }
}

// ---------- Ramiro, in a talk ----------
const ramiro = c => !OFF && c.id === RAMIRO && !!c.game.law?.active && !!c.game.bounty;
talkOptions.add({ id: 'bounty_ask', order: 14, when: c => ramiro(c) && !c.game.bounty.job, label: () => t('bounty.opt.ask'), run: c => ({ modal: true, open: () => c.game.bounty.offer(true) }) });
talkOptions.add({ id: 'bounty_drop', order: 15, when: c => ramiro(c) && !!c.game.bounty.job, label: c => t('bounty.opt.drop', { name: c.game.bounty.job.name }), run: c => ({ modal: true, open: () => c.game.bounty.giveUp(true) }) });

// ---------- on the maps ----------
// (the paper/satellite map and the minimap: a ring where the outlaw of your bounty was last seen, while the job is yours)
blips.source('bounty', (out, { game }) => {
  const m = !OFF && game.bounty?.area();
  if (!m) return;
  const b = out.add('bounty', m.x, m.y);
  b.r = m.r; b.name = m.name; b.sub = m.sub; b.to = m.to;
});
