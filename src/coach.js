// The stagecoach between the village and the hamlets (PENDIENTES.md #20). From the village board it takes you to a hamlet you
// know (places.js knownPlaces, the nearest ones), for a fare by the distance; at a hamlet, its trader also sells the ticket
// back to the village. Prices, destinations and when it goes are those of before; what follows is how it is seen.
//
// The coach (three/coach3d.js: the body, two draft horses, the coachman on the box) waits at its stop: by the village street,
// a little south of the plaza and beside it (never on what a player built: villageStop), by day (DAY); and at a hamlet's
// stop, on its street towards the village, after it has brought you there (it stays a while: STAY). E at a coach waiting
// opens the same menu as the board (or, at a hamlet, the ticket back). Taking it you sit inside (p.pose, a seat: the camera
// goes high behind it, CAM, and comes back as it was), and it drives off along the street and the road for DRIVE seconds,
// walking and then trotting (its wheels turning, the horses' legs at their gait); then the screen goes dark and you are at
// the other stop (game.js teleport, covered), stepping down by its door. Getting up (Space, E or the touch jump) skips the
// drive: dark at once. Without a stop where it fits, as before: dark, and there.
// Cosmetic and local: nothing of it is saved in the world or sent. In a shared game the trip is in the dark, as
// before (some seconds of it, byRoad; the others would see you sitting on the road, sliding along it: actors.js puts a remote player sitting where no
// seat is on the floor); the coaches still wait at their stops. Only your arrival is saved if the game is saved during a
// drive (save), and the ride's minutes (coachRide), passed with their hunger and thirst once it is loaded. ?coachtrip=0 (opciones.js): as before (no coach seen, no stop, the jump in the dark). The coach a player
// builds and parks (items.js stagecoach, models.js) is the same, with its pole down.
//
// Fast travel by timetable (ROADMAP «Viaje rápido», switch viajerapido): at a stop (the village board, E at a coach, a
// hamlet's trader) a timetable lists where it goes: from the village the hamlets you have found, from a hamlet the village
// and the other hamlets you know; each with its fare (as before, by the distance) and its time on the road (rideMins). It
// leaves only at DEPARTS (the stop's local hours, boarding BOARD_H before it pulls away); out of hours you may sit on the
// stop's bench until the next one (the screen dark, the time passed). On arrival the clock has gone on by the ride (the
// shared shift, time.js, as /time set) and hunger, thirst and tiredness with it, as for that time sitting (never under
// NEED_FLOOR: a ride alone never starves anyone). No seat for the wanted (law.js), for a carcass or a log in the arms, the
// wheelbarrow or an overloaded pack; a horse on the lead stays at the stop (horselead.js letGo); a dog that follows you
// comes along on the box (ranch.js brings it to you). Only alone (live.aloneInWorld, the clock not frozen): in a shared
// game nobody else's clock can jump, so it goes when asked and the clock is not touched: the road takes some seconds, in the dark (byRoad; the timetable says so). ?viajerapido=0: as before
// Past the hamlets, the coast you have found: a lighthouse a track reaches (world/roads.js track) is a stop of its own, set down by
// its door at the track's end; a lighthouse with no track, or a wreck on the beach, is reached through the hamlet you know nearest
// to it, and from there on foot (the row says how far). COAST_MAX of them, the nearest first
import { BOARD, villagePaths, inBounds } from './world/village.js';
import { solid } from './world/walkways.js';
import { streetEnds } from './world/hamlets.js';
import { along } from './world/travel.js';
import { dxOf, nearX, wrapX } from './world/planet.js';
import { Person } from './entities.js';
import { personOf } from './travellers.js';
import { CAM } from './camera.js';
import { apagada } from './opciones.js';
import { reportFault } from './faults.js';
import { CHUNK } from './world/gen.js';
import { COACH, coachModel, poseCoach, coachSeen, disposeCoach } from './three/coach3d.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { THIRST_MAX, DRY_IDLE, REST_MAX, AWAKE_MIN, RATES } from './needs.js';
import { HEAVY } from './carry-items.js';
import { DEPARTS, DAY, BENCH, signHours } from './coachstop.js';

const MAX = 6, BASE = 10, PER_M = 1 / 25;
export const fare = d => BASE + Math.round(d * PER_M);

const OFF = apagada('coachtrip');
// (DAY, coachstop.js: the local hours it waits at the village stop; any other time it is fetched when a ticket is bought)
const DRIVE = 14;                    // s of driving before the screen goes dark
const VMAX = 4.4, ACC = 0.8;         // m/s at its trot, and how fast it gets there (m/s²)
const SHOW_R = 90, HIDE_R = 120;     // m: a coach is made this near you, and let go this far
const STAY = 150;                    // s a coach that brought you stays at a hamlet's stop
const USE_R = 3.4;                   // m from its middle (or the box) to take it with E
const CAM_TRIP = { dist: 13, pitch: 0.3 };   // the camera while riding: high, behind
const PATH_MAX = 160;                // m of road it may need ahead
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const FAST = !apagada('viajerapido');
// (DEPARTS, coachstop.js: the local hours it leaves a stop, viajerapido)
const BOARD_H = 0.5;                  // h it waits at the stop for passengers before each departure
const TROT_KMH = 9, HITCH_MIN = 10;   // its pace on the road, stops for the horses included; and the minutes to load and hitch
const HUNGER_S = 150;                 // s sitting for half a drumstick of hunger (combat.js IDLE)
const COAST = new Set(['faro', 'barco']), COAST_MAX = 3;   // the coast places that are stops or near one (viajerapido)
const ROAD_S = [8, 20], ROAD_K = 0.6;   // (a shared game) s of the road in the dark, and how many a minute of the trip
const NEED_FLOOR = 3;                 // half-units: a ride or a wait never takes hunger or thirst under this
const REST_FLOOR = 10;                // nor tiredness past this (rest, of REST_MAX)
export const rideMins = d => HITCH_MIN + Math.round(d / 1000 / TROT_KMH * 60);
const hhmm = h => `${Math.floor(h) % 24}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
const span = m => (m = Math.max(1, Math.round(m))) < 60 ? t('coach.tt.min', { n: m }) : t('coach.tt.hmin', { h: Math.floor(m / 60), m: String(m % 60).padStart(2, '0') });

export class Coach {
  constructor(game) { this.game = game; this.coaches = new Map(); this.trip = null; this.owed = 0; this.hStops = new Map(); this.vStop = undefined; this.vAt = -1e9; this.tmp = { x: 0, y: 0, ux: 0, uy: 0, i: 0 }; }
  get world() { return this.game.world; }

  // ---------- the menus (board.js, explore.js) ----------
  stops() {
    const P = this.game.places;
    const L = (P?.knownPlaces?.() || []).filter(p => p.kind === 'aldea');
    return L.map(p => ({ p, d: Math.hypot(dxOf(p.x, BOARD.x), p.y - BOARD.y) })).sort((a, b) => a.d - b.d).slice(0, MAX);
  }
  // Pay and go: the trip, seen, if there is a stop at each end that it fits (go: { from, to }); if not, as before, in the dark
  ride(x, y, price, go = null, mins = 0) {
    const g = this.game;
    if (g.money < price) { Audio.error?.(); hud.toast?.(t('coach.poor', { n: price }), 'bad'); return false; }
    if (g.player?.mount || g.player?.aboard || g.vehicles?.seat) { Audio.error?.(); hud.toast?.(t('coach.mounted'), 'bad'); return false; }
    g.addMoney(-price);
    let seen = false;
    if (go && !OFF) try { seen = this.depart(go, x, y); } catch (e) { reportFault(e, 'Coach.depart'); this.drop(); }
    if (seen) { if (this.trip) this.trip.mins = mins; return true; }
    if (go && this.byRoad(x, y, go)) return true;
    g.teleport(x, y, true);
    this.passTime(mins, false);
    hud.toast?.(t('coach.arrived'), 'good');
    return true;
  }
  // In a shared game nobody's clock can jump, and it is not touched: the trip takes a while of everybody's time instead (by its
  // length, ROAD_S), in the dark, and then the other stop. Until then you are still at the stop for the game and the others, so
  // nothing is out of step; a blow, and you are off at once. false: not now (it goes as before, at once)
  byRoad(x, y, go) {
    const g = this.game, p = g.player;
    if (!FAST || !g.live || g.live.aloneInWorld || g.jumping || g.scene !== this.world || typeof document === 'undefined') return false;
    const from = go.from || p, d = Math.hypot(dxOf(x, from.x), y - from.y), s = Math.max(ROAD_S[0], Math.min(ROAD_S[1], rideMins(d) * ROAD_K));
    this.onRoad(x, y, s).catch(e => reportFault(e, 'Coach.onRoad'));
    return true;
  }
  async onRoad(x, y, s) {
    const g = this.game, p = g.player, x0 = p.x, y0 = p.y, hp = g.combat?.hp ?? 0, mine = (g.covers = (g.covers || 0) + 1);
    // (as a jump of the game's own, game.js coverJump: kept still, nothing opens in the dark; dying or leaving the world takes over)
    const on = () => g.covers === mine && g.jumping === mine && g.player === p && !g.dying && Math.hypot(dxOf(p.x, x0), p.y - y0) < 5;   // (moved by somebody else, an op: no trip)
    g.jumping = mine;
    p.stop();
    hud.toast?.(t('coach.road'), 'good');
    let there = false;
    try {
      await hud.fade(true);
      for (const end = performance.now() + s * 1000; on() && performance.now() < end && (g.combat?.hp ?? 0) >= hp - 0.5;) await new Promise(r => setTimeout(r, 200));
      there = on();
    } finally { if (g.jumping === mine) g.jumping = false; }
    if (!there) { if (g.covers === mine) hud.fade(false); return; }
    g.teleport(x, y, true);
    if (!g.jumping) hud.fade(false);   // (too near for a jump of its own)
    hud.toast?.(t('coach.arrived'), 'good');
  }

  // ---------- the timetable (viajerapido) ----------
  // Can the time be passed here? Alone in the world, with the clock running (time.js; /gamerule doDaylightCycle)
  timed() { const g = this.game; return FAST && !!g.days && !!g.live?.aloneInWorld && g.rules?.doDaylightCycle !== false; }
  // The next departure from a stop at longitude x: { at (local hour), wait (h; 0: boarding now) }
  nextDeparture(x) {
    const h = this.game.days?.hourAt?.(x) ?? 12;
    for (const D of DEPARTS) if (h < D + BOARD_H) { const w = D - h; return { at: D, wait: w > 1 / 120 ? w : 0 }; }
    return { at: DEPARTS[0], wait: DEPARTS[0] + 24 - h };
  }
  // Where it goes from a stop (from: { home } the village's, or { poi } a hamlet's): [{ name, d, n (fare), mins, x, y, go() }]
  destinations(from) {
    const g = this.game, P = g.places, fx = from.home ? BOARD.x : from.poi.x, fy = from.home ? BOARD.y : from.poi.y;
    const out = [];
    const fromStop = () => from.home ? this.villageStop() : this.hamletStop(from.poi);
    if (!from.home) {
      const d = Math.hypot(dxOf(BOARD.x, fx), BOARD.y - fy);
      out.push({ name: t('coach.tt.village'), d, x: BOARD.x, y: BOARD.y + 1.6, go: () => ({ from: fromStop(), to: this.villageStop() }) });
    }
    const L = (P?.knownPlaces?.() || []).filter(p => p.kind === 'aldea' && p.key !== from.poi?.key)
      .map(p => ({ p, d: Math.hypot(dxOf(p.x, fx), p.y - fy) })).sort((a, b) => a.d - b.d).slice(0, MAX);
    for (const { p, d } of L) {
      const at = P.planOf?.(p)?.trader || [p.x, p.y];
      out.push({ name: P.title(p), d, x: at[0] + 1.5, y: at[1] + 1.5, go: () => ({ from: fromStop(), to: this.hamletStop(p) }) });
    }
    if (FAST) this.coast(from, fx, fy, fromStop, out);
    for (const s of out) { s.n = fare(s.d); s.mins = rideMins(s.d); }
    return out;
  }
  // (destinations) The lighthouses and wrecks you have found: by their track, or to the hamlet you know nearest and then on foot
  coast(from, fx, fy, fromStop, out) {
    const g = this.game, P = g.places, R = g.world?.gen?.roads, known = P?.knownPlaces?.() || [];
    const C = known.filter(p => COAST.has(p.kind)).map(p => ({ p, d: Math.hypot(dxOf(p.x, fx), p.y - fy) })).sort((a, b) => a.d - b.d).slice(0, COAST_MAX);
    for (const { p, d } of C) {
      let r = null;
      if (R && p.kind === 'faro') try { r = R.track(p); } catch (e) { reportFault(e, 'Coach.coast'); }
      if (r && r.n >= 2) {   // (set down where the track meets its door, the point before its last: world/roads.js traceTrack)
        const i = r.n - 2, x = wrapX(r.pts[i * 2]), y = r.pts[i * 2 + 1];
        out.push({ name: P.title(p), d, x, y, go: () => ({ from: fromStop(), to: null }) });
        continue;
      }
      let best = null, bd = Infinity;
      for (const h of known) { if (h.kind !== 'aldea') continue; const q = Math.hypot(dxOf(h.x, p.x), h.y - p.y); if (q < bd) { bd = q; best = h; } }
      if (!best || best.key === from.poi?.key) continue;   // (none, or this very hamlet: walk from here)
      const at = P.planOf?.(best)?.trader || [best.x, best.y], dh = Math.hypot(dxOf(best.x, fx), best.y - fy);
      out.push({ name: t('coach.tt.on_foot', { place: P.title(p), hamlet: P.title(best), km: (bd / 1000).toFixed(1) }), d: dh, x: at[0] + 1.5, y: at[1] + 1.5, go: () => ({ from: fromStop(), to: this.hamletStop(best) }) });
    }
  }
  // Will the coachman take you? (a toast if not)
  mayBoard(price) {
    const g = this.game, p = g.player, no = k => { Audio.error?.(); hud.toast?.(t(k, { n: price }), 'bad'); return false; };
    if (g.money < price) return no('coach.poor');
    if (p?.mount || p?.aboard || g.vehicles?.seat) return no('coach.mounted');
    const lv = g.law?.level?.();
    if (lv === 'wanted' || lv === 'hunted' || g.law?.jailed) return no('coach.tt.law');
    if (p?.carrying || g.barrow?.pushing || (g.carry?.on && !g.carry.free?.() && g.inv?.load > HEAVY)) return no('coach.tt.load');
    return true;
  }
  // The timetable at a stop; true if you went
  async timetable(from) {
    const g = this.game, x = from.home ? BOARD.x : from.poi.x;
    const S = this.destinations(from);
    if (!S.length) { await hud.say(t('coach.title'), [t('coach.none')]); return false; }
    for (;;) {
      const timed = this.timed(), N = this.nextDeparture(x), now = !timed || N.wait <= 0;
      const shared = FAST && !!this.game.live && !this.game.live.aloneInWorld;   // (a shared game: nobody's clock jumps, so it goes now and the road takes some seconds: onRoad)
      const head = (!timed ? t('coach.ask') : now ? t('coach.tt.boarding', { h: hhmm(N.at) }) : t('coach.tt.next', { h: hhmm(N.at), w: span(N.wait * 60) })) + (shared ? ' ' + t('coach.tt.shared_road') : '');
      const rows = S.map(s => t('coach.tt.row', { name: s.name, km: (s.d / 1000).toFixed(1), n: s.n, time: span(s.mins) }));
      const opts = [...rows, ...(now ? [] : [t('coach.tt.wait', { h: hhmm(N.at) })]), t('common.back')];
      const k = await hud.ask(t('coach.tt.title'), head, opts);
      if (k < 0 || k >= opts.length - 1) return false;
      if (k >= S.length) { await this.wait(N.wait); continue; }
      const s = S[k];
      if (!this.mayBoard(s.n)) return false;
      if (!now) {
        const q = await hud.ask(t('coach.tt.title'), t('coach.tt.wait_ask', { h: hhmm(N.at), w: span(N.wait * 60) }), [t('coach.tt.wait_go', { h: hhmm(N.at) }), t('common.back')]);
        if (q !== 0) continue;
        await this.wait(N.wait);
        if (!this.mayBoard(s.n)) return false;
      }
      this.leaveHorse();
      return this.ride(s.x, s.y, s.n, OFF ? null : s.go(), timed ? s.mins : 0);
    }
  }
  // Sitting on the stop's bench for h hours: dark, the time passed, the screen back
  async wait(h) {
    if (!(h > 0) || !this.timed()) return;
    const g = this.game;
    await hud.fade(true);
    try { this.passTime(h * 60, true); } catch (e) { reportFault(e, 'Coach.wait'); }
    if (!g.jumping) hud.fade(false);
    hud.toast?.(t('coach.tt.waited'), 'good');
  }
  // No room for a horse: one on the lead stays here (tied where it stands)
  leaveHorse() {
    const L = this.game.horselead;
    if (L?.mine) { const name = L.mine.name; L.letGo(); hud.toast?.(t('coach.tt.horse_stays', { name: name || '' })); }
  }
  // mins of the world's time gone by (a ride, or a wait on the bench: bench), and the body with them: sitting, hunger and
  // thirst at their idle pace; tiredness, awake on the jolting road, or rested on the bench (needs.js restSit)
  passTime(mins, bench) {
    const g = this.game;
    if (!(mins > 0) || !this.timed()) return;
    g.days.shift += mins / 60;
    const s = mins * 60, C = g.combat, N = g.needs;
    if (C?.survival && g.difficulty !== 'peaceful' && C.hunger > NEED_FLOOR) { C.hunger = Math.max(NEED_FLOOR, Math.round(C.hunger - s / HUNGER_S)); }
    if (N?.thirstOn && N.thirst > NEED_FLOOR) N.thirst = Math.max(NEED_FLOOR, Math.min(THIRST_MAX, N.thirst - s / DRY_IDLE));
    if (N?.fatigueOn) {
      if (bench) N.rest = Math.min(REST_MAX, N.rest + RATES.restSit * s);
      else if (N.rest > REST_FLOOR) N.rest = Math.max(REST_FLOOR, N.rest - s * REST_MAX / (AWAKE_MIN * 60));
    }
    g.combat?.paint?.();
  }

  // (board.js) Where it goes from the village
  async board() {
    if (FAST) return this.timetable({ home: true });
    const S = this.stops(), P = this.game.places;
    if (!S.length) { await hud.say(t('coach.title'), [t('coach.none')]); return false; }
    const k = await hud.ask(t('coach.title'), t('coach.ask'), [...S.map(s => t('coach.row', { name: P.title(s.p), n: fare(s.d), km: (s.d / 1000).toFixed(1) })), t('common.back')]);
    if (k < 0 || k >= S.length) return false;
    const s = S[k], L = P.planOf?.(s.p), at = L?.trader || [s.p.x, s.p.y];
    return this.ride(at[0] + 1.5, at[1] + 1.5, fare(s.d), OFF ? null : { from: this.villageStop(), to: this.hamletStop(s.p) });
  }
  // (explore.js) A hamlet's trader: the shop, or the coach back to the village
  async trader(poi, shop) {
    const d = Math.hypot(dxOf(poi.x, BOARD.x), poi.y - BOARD.y), n = fare(d);
    const k = await hud.ask(t('place.trader.name'), t('coach.trader_ask'), [t('coach.shop'), FAST ? t('coach.tt.trader') : t('coach.back', { n }), t('common.close')]);
    if (k === 0) shop();
    else if (k === 1) { if (FAST) await this.timetable({ poi }); else this.back(poi, n); }
  }
  back(poi, n) { return this.ride(BOARD.x, BOARD.y + 1.6, n, OFF ? null : { from: this.hamletStop(poi), to: this.villageStop() }); }
  // E at a coach waiting at its stop
  async openAt(c) {
    if (c.home) { await this.board(); return; }
    if (FAST && c.poi) { await this.timetable({ poi: c.poi }); return; }
    const poi = c.poi, d = Math.hypot(dxOf(poi.x, BOARD.x), poi.y - BOARD.y), n = fare(d);
    const k = await hud.ask(t('coach.title'), t('coach.back_ask'), [t('coach.back', { n }), t('common.close')]);
    if (k === 0) this.back(poi, n);
  }

  // ---------- the shelter of a stop (coachstop.js; the village's and the ones built) ----------
  // E on it (game.js placedAction): its board; X, its bench (in build mode, on one of yours: taken down, pick)
  shelterAction(o, pick) { return { text: t('coach.sign.read'), run: () => { this.readSign(o); }, alt: pick || { text: t('place.sit'), run: () => this.sitIn(o) } }; }
  // On its bench, on the seat nearer to you
  sitIn(o) {
    const p = this.game.player, a = o.yaw || 0, ux = Math.cos(a), uy = -Math.sin(a), vx = Math.sin(a), vy = Math.cos(a);
    const side = dxOf(o.x, p.x) * ux + (p.y - o.y) * uy, [s0, s1] = BENCH.seats, s = Math.abs(side - s0) < Math.abs(side - s1) ? s0 : s1;
    this.game.rest.sit({ placed: 'stone_bench', x: o.x + ux * s + vx * BENCH.z, y: o.y + uy * s + vy * BENCH.z, yaw: a });
  }
  // The stop a shelter is at: the village's, a hamlet's you know, or null (one built anywhere else: only what the board says)
  stopBy(o) {
    const R = 45;
    if (inBounds(o.x, o.y) || Math.hypot(dxOf(BOARD.x, o.x), o.y - BOARD.y) < R) return { home: true };
    const poi = (this.game.places?.knownPlaces?.() || []).find(p => p.kind === 'aldea' && Math.hypot(dxOf(p.x, o.x), p.y - o.y) < R);
    return poi ? { poi } : null;
  }
  // What its board says: the hours it leaves and where it goes; at a stop, the coach itself can be taken there
  async readSign(o) {
    const at = this.stopBy(o), S = this.destinations(at || { home: true }).slice(0, 5);
    const hours = t(FAST ? 'coach.sign.times' : 'coach.sign.day', { h: signHours().join(' · ') });
    const goes = S.length ? t('coach.sign.goes', { list: S.map(s => t('coach.sign.row', { name: s.name, n: s.n, time: span(s.mins) })).join('; ') }) : t('coach.none');
    if (!at) { await hud.say(t('coach.tt.title'), [hours, goes, t('coach.sign.far')]); return; }
    if (!S.length) { await hud.say(t('coach.tt.title'), [hours, goes]); return; }
    const k = await hud.ask(t('coach.tt.title'), `${hours} ${goes}`, [t('coach.take'), t('common.back')]);
    if (k === 0) await this.openAt({ home: !!at.home, poi: at.poi });
  }

  // ---------- the stops ----------
  // Does a coach standing at (x, y) heading yaw fit there? Nothing built under it (a player's or the village's and the
  // hamlets' own), nothing grown or tilled by a player, no water, no tree, rock or anything else that stands in the way
  // (scenes.js collidersNear: the chunks' own, the motor vehicles near), no vehicle parked by it, and (in the village) none of
  // its colliders and none of the lanes to the houses. avoid: more to keep off ({ props } of a hamlet's plan)
  fits(x, y, yaw, avoid = null) {
    const g = this.game, w = this.world, fx = Math.sin(yaw), fy = Math.cos(yaw), lanes = inBounds(x, y) ? villagePaths().slice(1) : null;
    // (the village's own colliders: solid already, as the neighbours have them; the neighbours walking and what is upstairs, no)
    const vill = new Set(w.village?.colliders || []), cols = (w.collidersNear?.(x, y) || []).filter(c => !c.up && !c.npc && !c.pond && !vill.has(c));
    const cars = [];
    for (const v of g.vehicles?.list || []) if (v?.rec && Math.hypot(dxOf(v.rec.x, x), v.rec.y - y) < COACH.FRONT + 6) cars.push(v.rec);
    for (let z = COACH.BACK; z <= COACH.FRONT + 0.01; z += 0.5) for (let s = -COACH.HALF; s <= COACH.HALF + 0.01; s += 0.5) {
      const px = x + fx * z + fy * s, py = y + fy * z - fx * s;
      if (this.blocked(px, py)) return false;
      if (lanes) for (const L of lanes) for (let i = 0; i + 1 < L.length; i++) if (segD(px, py, L[i], L[i + 1]) < 0.9) return false;
      if (avoid?.props) for (const o of avoid.props) if (Math.hypot(o.x - px, o.y - py) < 1.1) return false;
      for (const c of cols) if (c.r !== undefined ? Math.hypot(dxOf(c.x, px), c.y - py) < c.r + 0.3 : c.x0 !== undefined && px > c.x0 - 0.3 && px < c.x1 + 0.3 && py > c.y0 - 0.3 && py < c.y1 + 0.3) return false;
      for (const r of cars) if (Math.hypot(dxOf(r.x, px), r.y - py) < 2.2) return false;
    }
    return true;
  }
  // (strict, where it stands: nothing built at all, nothing a player laid, tilled, sowed or planted (the hamlets' own street is
  // not a player's: it is free) and, in the village, nor its colliders nor a plot for sale, lots.js; driving by, what the
  // neighbours go round, walkways.js solid: an open gate or a door is no wall to it)
  blocked(x, y, strict = true) {
    const w = this.world, tx = Math.floor(x), ty = Math.floor(y);
    if (w.water?.(x, y)) return true;
    if (!strict) return solid(w, tx, ty);
    if (w.at('placed', tx, ty)) return true;
    const d = w.delta?.(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), k = `${tx},${ty}`;
    if (d && (d.floor?.[k] || d.roof?.[k] || d.crops?.[k] || d.trees?.[k] || (d.tilled && d.tilled[k] !== undefined))) return true;
    return inBounds(x, y) && (solid(w, tx, ty) || !!this.game.lots?.lotAt?.(tx, ty));
  }
  // The village's stop: beside the street (south of the plaza), parallel to it, the first of a few places where it fits.
  // Looked for again every 20 s (something may have been built there), or null
  villageStop() {
    const g = this.game;
    if (this.vStop !== undefined && g.time - this.vAt < 20) return this.vStop;
    this.vAt = g.time;
    const P = villagePaths()[0];
    let found = null;
    // ([which stretch of the street, how far along it, how far to its side]: + east of it, - west)
    for (const [i, s, off] of [[4, 3, 2.1], [4, 3, -2.1], [4, 2, 2.5], [5, 3, 2.1], [5, 3, -2.1], [5, 6.5, 2.1], [5, 6.5, -2.1], [5, 9, 2.3], [5, 9, -2.3], [4, 1.5, 2.1]]) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      const x = a[0] + ux * s + uy * off, y = a[1] + uy * s - ux * off, yaw = Math.atan2(ux, uy);
      if (this.fits(x, y, yaw)) { found = { key: 'v', home: true, x, y, yaw, seg: i, s, off }; break; }
    }
    if (this.vStop && found && this.vStop.x === found.x && this.vStop.y === found.y) return this.vStop;
    return (this.vStop = found);
  }
  // A hamlet's stop: on its street, the end towards the village, the horses at the street's end (or just outside it), or null
  hamletStop(poi) {
    if (!poi) return null;
    const had = this.hStops.get(poi.key), g = this.game;
    if (had !== undefined && g.time - had.at < 30) return had.stop;
    let stop = null;
    const L = g.places?.planOf?.(poi);
    if (L) {
      const ends = streetEnds(L, poi), vx = dxOf(BOARD.x, poi.x), vy = BOARD.y - poi.y, vl = Math.hypot(vx, vy) || 1;
      ends.sort((a, b) => (b.i * vx + b.j * vy) / vl - (a.i * vx + a.j * vy) / vl);
      for (const e of ends) {
        const yaw = Math.atan2(e.i, e.j);
        for (const a of [e.a - COACH.FRONT + 0.2, e.a - COACH.FRONT - 1.5, e.a - COACH.FRONT + 2, e.a + 3, e.a + 6]) {
          if (a < 2) continue;
          const x = e.ox + e.i * a, y = e.oy + e.j * a;
          if (this.fits(x, y, yaw, L)) { stop = { key: `h:${poi.key}`, home: false, poi, x, y, yaw, end: e, a }; break; }
        }
        if (stop) break;
      }
    }
    this.hStops.set(poi.key, { stop, at: g.time });
    if (this.hStops.size > 30) this.hStops.delete(this.hStops.keys().next().value);
    return stop;
  }
  // Where one steps down at a stop: beside its door, on the side that is free (towards the street, at the village); [x, y, dx, dy]
  doorOf(stop) {
    const c = Math.cos(stop.yaw), s = Math.sin(stop.yaw), out = [];
    for (const sd of [1, -1]) out.push([stop.x + sd * COACH.DOOR * c, stop.y - sd * COACH.DOOR * s, sd * c, -sd * s]);
    if (stop.home) out.sort((a, b) => Math.abs(a[0] - BOARD.x) - Math.abs(b[0] - BOARD.x) || 0);
    return out.find(d => !this.blocked(d[0], d[1])) || out[0];
  }

  // ---------- the trip ----------
  // Sit in the coach at go.from and drive off; false if it cannot be seen (no stop here, or not in the world now)
  depart(go, x, y) {
    const g = this.game, p = g.player, w = this.world, from = go.from;
    if (!from || !p || g.scene !== w || !g.view3d?.fx?.group || g.live?.joined) return false;
    if (Math.hypot(dxOf(from.x, p.x), from.y - p.y) > SHOW_R) return false;
    const path = this.pathFrom(from);
    if (!path) return false;
    if (p.pose) g.rest?.stand?.(false);
    const c = this.coachAt(from);
    Object.assign(c, { path, s: 0, v: 0, driving: true, until: 0 });
    this.ensureModel(c);
    const cam = { view: CAM.view, dist: CAM.dist, pitch: CAM.pitch, first: CAM.first, look: CAM.look };
    const to = go.to || null, door = to ? this.doorOf(to) : [x, y, 0, 1];
    const pose = { kind: 'sit', yaw: c.yaw, h: 0, min: Infinity, coach: true };
    this.trip = { c, to, door, cam, pose, p0: p, t: 0, ending: false };
    CAM.first = false; CAM.view = 'high'; CAM.dist = CAM_TRIP.dist; CAM.pitch = CAM_TRIP.pitch; CAM.look = 0;
    CAM.yaw = Math.atan2(-Math.sin(c.yaw), -Math.cos(c.yaw));
    Object.assign(p, { vx: 0, vy: 0, crouch: false, sleeping: false });
    p.pose = pose;
    this.seat(c);
    Audio.door?.();
    hud.toast?.(t('coach.boarded'), 'good');
    return true;
  }
  // The way it drives from a stop, as a line ({ pts, at, n, len }: travel.js along): from the village's, back onto the street,
  // down it and out along the road; from a hamlet's, along its street and out along its road. Cut short before anything
  // built in the way; null if it has no room at all
  pathFrom(stop) {
    const pts = [[stop.x, stop.y]];
    let dir;
    if (stop.home) {
      const P = villagePaths()[0], a = P[stop.seg], b = P[stop.seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      // (back onto the street, 6 m ahead, and down it to the road)
      const s1 = stop.s + 6;
      if (s1 < L) pts.push([a[0] + ux * s1, a[1] + uy * s1]);
      for (let i = stop.seg + 1; i < P.length; i++) pts.push([P[i][0], P[i][1]]);
      const e = pts[pts.length - 1], q = pts[pts.length - 2];
      dir = [e[0] - q[0], e[1] - q[1]];
    } else {
      const E = stop.end, out = E.a + 0.6;
      if (out > stop.a + 1) pts.push([E.ox + E.i * out, E.oy + E.j * out]);
      dir = [E.i, E.j];
    }
    const e = pts[pts.length - 1], dl = Math.hypot(dir[0], dir[1]) || 1;
    const road = this.roadFrom(e[0], e[1], dir[0] / dl, dir[1] / dl);
    if (road) for (const q of road) pts.push(q);
    else { const l = pts.reduce((n, q, i) => n + (i ? Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0); pts.push([e[0] + dir[0] / dl * Math.max(20, PATH_MAX - l), e[1] + dir[1] / dl * Math.max(20, PATH_MAX - l)]); }
    const line = lineOf(pts);
    // (the horses are COACH.FRONT ahead of its middle: it stops short of the first thing in the way, the stop's own ground aside)
    for (let s = 2; s < line.len; s += 0.5) {
      along(line, s, this.tmp);
      const { x, y, ux, uy } = this.tmp;
      if (this.blocked(x, y, false) || this.blocked(x - uy * 0.6, y + ux * 0.6, false) || this.blocked(x + uy * 0.6, y - ux * 0.6, false)) { line.len = Math.max(0, s - COACH.FRONT - 0.5); break; }
    }
    return line.len >= 0 ? line : null;
  }
  // The road known here (roads.js: only the lines already worked out, nothing is traced now) that starts near (x, y), followed
  // the way away (ux, uy), as points; or null
  roadFrom(x, y, ux, uy) {
    const R = this.world?.gen?.roads;
    if (!R?.lines) return null;
    let best = null, bd = 7;
    for (const r of R.lines.values()) {
      if (!r?.pts || !r.n) continue;
      const off = nearX(r.pts[0], x) - r.pts[0];
      if (r.box && (x < r.box[0] + off - bd || x > r.box[2] + off + bd || y < r.box[1] - bd || y > r.box[3] + bd)) continue;
      for (let i = 0; i < r.n; i++) { const d = Math.hypot(r.pts[i * 2] + off - x, r.pts[i * 2 + 1] - y); if (d < bd) { bd = d; best = { r, i, off }; } }
    }
    if (!best) return null;
    const { r, i, off } = best, P = r.pts, j = Math.min(r.n - 1, i + 2), k = Math.max(0, i - 2);
    const fw = (P[j * 2] - P[i * 2]) * ux + (P[j * 2 + 1] - P[i * 2 + 1]) * uy, bw = (P[k * 2] - P[i * 2]) * ux + (P[k * 2 + 1] - P[i * 2 + 1]) * uy;
    const step = fw >= bw ? 1 : -1, out = [];
    let len = 0, px = x, py = y;
    for (let n = i + step; n >= 0 && n < r.n && len < PATH_MAX; n += step) {
      const qx = P[n * 2] + off, qy = P[n * 2 + 1];
      len += Math.hypot(qx - px, qy - py); out.push([qx, qy]); px = qx; py = qy;
    }
    return out.length ? out : null;
  }
  // Each step of the drive
  drive(T, dt) {
    const g = this.game, p = g.player, c = T.c;
    // (got up: skip; taken out of it some other way, a teleport, the player gone: over, without arriving)
    if (!p || p !== T.p0) { this.drop(); return; }
    if (g.scene !== this.world || (!T.ending && Math.hypot(dxOf(p.x, c.seatX ?? p.x), p.y - (c.seatY ?? p.y)) > 3)) { this.drop(); return; }
    if (!T.ending && p.pose !== T.pose) { this.finish(T); return; }
    T.t += dt;
    const left = c.path.len - c.s;
    c.v = Math.min(VMAX, c.v + ACC * dt, Math.max(0.6, Math.sqrt(Math.max(0, 2 * 1.2 * left))));
    if (left <= 0.02) c.v = 0;
    const ds = Math.min(c.v * dt, Math.max(0, left));
    c.s += ds; c.ds = ds;
    along(c.path, c.s, this.tmp);
    c.x = this.tmp.x; c.y = this.tmp.y;
    along(c.path, Math.min(c.path.len, c.s + 2.5), this.tmp);
    const ax = this.tmp.x - c.x, ay = this.tmp.y - c.y;
    if (Math.hypot(ax, ay) > 0.3) c.yaw += wrapA(Math.atan2(ax, ay) - c.yaw) * Math.min(1, dt * 3);
    if (!T.ending) {
      this.seat(c);
      CAM.first = false;
      CAM.yaw += wrapA(Math.atan2(-Math.sin(c.yaw), -Math.cos(c.yaw)) - CAM.yaw) * Math.min(1, dt * 2.2);
      if (T.t >= DRIVE || (left <= 0.05 && T.t > 2)) this.finish(T);
    }
  }
  // The player on the seat inside, where it is now
  seat(c) {
    const p = this.game.player, T = this.trip;
    if (!p || !T) return;
    const [lx, ly, lz] = COACH.SEAT, fx = Math.sin(c.yaw), fy = Math.cos(c.yaw), x = c.x + fx * lz + fy * lx, y = c.y + fy * lz - fx * lx;
    p.x = wrapX(x); p.y = y; p.vx = p.vy = 0; p.z = 0;
    c.seatX = p.x; c.seatY = p.y;
    T.pose.yaw = c.yaw;
    T.pose.h = this.hipOver(c, lx, ly, lz, x, y);
  }
  // How high over the ground at (x, y) a point (lx, ly, lz) of a coach is, less the hips' height of the chair pose (actors.js SEAT_HIP)
  hipOver(c, lx, ly, lz, x, y) {
    const v = this.game.view3d, P = c.pose3;
    if (!v?.groundY || !P) return ly - 0.36;
    const at = P.y + ly * Math.cos(P.pitch) + lz * Math.sin(P.pitch);
    return at - v.groundY(this.world, x, y) - 0.36;
  }
  // The drive is over (its time, its end or skipped): dark, then at the other stop
  async finish(T) {
    if (T.ending) return;
    T.ending = true;
    await hud.fade(true);
    // (over some other way while it went dark, drop or reset: the screen back, unless a jump of the game's own has it)
    if (this.trip !== T) { if (!this.game.jumping) hud.fade(false); return; }
    try { this.arrive(T); } catch (e) { reportFault(e, 'Coach.arrive'); this.drop(); hud.fade(false); }
  }
  arrive(T) {
    const g = this.game, p = g.player;
    this.trip = null;
    this.camBack(T.cam);
    if (p && p.pose === T.pose) { p.pose = null; p.riseUntil = performance.now() + 450; }
    // (the coach that left: the village's goes back to its stop, out of sight now; a hamlet's is gone)
    this.home(T.c);
    const [x, y, dx, dy] = T.door;
    if (T.to) { const c = this.coachAt(T.to); c.until = g.time + STAY; }
    g.teleport(x, y, true);
    this.passTime(T.mins || 0, false);
    if (p) { p.face = { x: dx, y: dy }; p.dir = [dx, dy]; p.faceTo?.(dx, dy); }
    if (!g.jumping) hud.fade(false);
    hud.toast?.(t('coach.arrived'), 'good');
  }
  // Out of a drive without arriving (or anything gone wrong): the camera as it was, up from the seat, the coach home
  drop() {
    const T = this.trip, p = this.game.player;
    if (!T) return;
    this.trip = null;
    this.camBack(T.cam);
    if (p && p.pose === T.pose) p.pose = null;
    this.home(T.c);
  }
  camBack(cam) { if (cam) Object.assign(CAM, cam); }
  home(c) {
    if (!c) return;
    c.driving = false; c.path = null; c.v = 0; c.ds = 0;
    if (c.home && c.stop) Object.assign(c, { x: c.stop.x, y: c.stop.y, yaw: c.stop.yaw });
    else this.remove(c);
  }

  // ---------- the coaches seen ----------
  // The coach of a stop (made if there is none): { key, stop, home, poi, x, y, yaw, model, driver, … }
  coachAt(stop) {
    let c = this.coaches.get(stop.key);
    if (!c) {
      c = { key: stop.key, stop, home: !!stop.home, poi: stop.poi || null, x: stop.x, y: stop.y, yaw: stop.yaw, model: null, driver: null, v: 0, ds: 0, until: 0 };
      this.coaches.set(stop.key, c);
    }
    if (!c.driving && stop !== c.stop) Object.assign(c, { stop, x: stop.x, y: stop.y, yaw: stop.yaw });
    return c;
  }
  remove(c) {
    disposeCoach(c.model); c.model = null; c.driver = null;
    this.coaches.delete(c.key);
  }
  ensureModel(c) {
    const v = this.game.view3d;
    if (c.model || !v?.fx?.group) return;
    c.model = coachModel();
    v.fx.group.add(c.model);   // (with what moves: its shadow is drawn each frame, three/sunshadow.js)
    // (the coachman: always the same man, a look of the village's travellers, on the box)
    const q = personOf({ seed: 0.6180339, type: 'pedlar' });
    c.driver = Object.assign(new Person({ x: c.x, y: c.y, look: q.look }), { id: `coach:${c.key}`, eid: `coach:${c.key}`, name: q.name, temper: 'kind', coachman: true, hidden: false, step: 0, gait: 0, pose: { kind: 'sit', yaw: c.yaw, h: 1.6 } });
  }
  update(dt) {
    const g = this.game, p = g.player, w = this.world;
    if (!p || !w) return;
    if (this.owed > 0 && g.mode === 'play' && g.days) { const m = this.owed; this.owed = 0; this.passTime(m, false); }   // (loaded at the stop: the ride's time gone by)
    if (OFF) return;
    if (this.trip) this.drive(this.trip, dt);
    // (the village's coach waits at its stop by day, and while it has brought someone)
    const near = Math.hypot(dxOf(BOARD.x, p.x), BOARD.y - p.y) < SHOW_R + 40;
    if (near || this.coaches.has('v')) {
      const vs = near ? this.villageStop() : this.vStop, h = g.days?.hourAt?.(BOARD.x) ?? 12, day = h >= DAY[0] && h < DAY[1];
      const c = this.coaches.get('v');
      // (out of its hours it goes once it has brought you and you are not by it: never out of thin air before your eyes)
      const away = k => Math.hypot(dxOf(k.x, p.x), k.y - p.y) > 40 || g.scene !== w;
      // (and it comes by day while you are elsewhere, or is there already when the game starts)
      const come = !c && vs && day && (this.vSeen && !away(vs));
      this.vSeen = true;
      if (vs && (day || c) && !come) { const k = this.coachAt(vs); if (!day && !k.driving && !(k.until > g.time) && away(k)) this.remove(k); }
      else if (c && !c.driving && away(c)) this.remove(c);
    }
    for (const c of [...this.coaches.values()]) {
      const d = Math.hypot(dxOf(c.x, p.x), c.y - p.y);
      if (!c.home && !c.driving && !(c.until > g.time) && d > 30) { this.remove(c); continue; }
      if (!c.driving && d > HIDE_R) { if (c.model) { disposeCoach(c.model); c.model = null; c.driver = null; } continue; }
      if (g.scene !== w) { if (c.model) c.model.visible = false; continue; }
      if (!c.model && d < SHOW_R) this.ensureModel(c);
      if (c.model) this.place(c, dt);
    }
  }
  // The model where the coach is: on the ground under its axles (pitched with it), each horse on the ground under it, the wheels
  // and the horses moving; and the coachman on the box. Standing at its stop, where it stands is looked at again only every
  // couple of seconds (the ground under it may come in finer as it loads); its horses breathe and shift only while it is near
  // and in sight
  place(c, dt) {
    const g = this.game, v = g.view3d, w = this.world, M = c.model, p = g.player;
    const x = nearX(c.x, p.x), fx = Math.sin(c.yaw), fy = Math.cos(c.yaw), gy = (a, b) => v.groundY(w, a, b), A = c.at3;
    const still = !c.driving && A && A.M === M && A.x === c.x && A.y === c.y && A.yaw === c.yaw && g.time - A.t < 2;
    if (!still) {
      const gR = gy(x + fx * COACH.REAR_Z, c.y + fy * COACH.REAR_Z), gF = gy(x + fx * COACH.FRONT_Z, c.y + fy * COACH.FRONT_Z);
      const span = COACH.FRONT_Z - COACH.REAR_Z, pitch = Math.atan2(gF - gR, span), y = gR + (gF - gR) * (-COACH.REAR_Z / span);
      M.rotation.set(-pitch, c.yaw, 0);
      c.pose3 = { y, pitch };
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      for (const h of M.userData.horses) {
        const hz = h.position.z, hx = h.position.x, gh = gy(x + fx * hz + fy * hx, c.y + fy * hz - fx * hx);
        h.position.y = (gh - y - hz * sp) / cp;
      }
      c.at3 = { M, x: c.x, y: c.y, yaw: c.yaw, t: g.time };
    }
    M.visible = true;
    M.position.set(x, c.pose3.y, c.y);
    const live = c.driving || (Math.hypot(x - p.x, c.y - p.y) < 60 && coachSeen(M, v.camera));
    poseCoach(M, c.ds || 0, c.v || 0, g.time, dt, live);
    c.ds = 0;
    const D = c.driver;
    if (D) {
      const [lx, ly, lz] = COACH.BOX, dx = c.x + fx * lz + fy * lx, dy = c.y + fy * lz - fx * lx;
      D.x = dx; D.y = dy; D.vx = D.vy = 0; D.yaw = c.yaw; D.dir = [fx, fy];
      D.pose.yaw = c.yaw;
      if (!still) D.pose.h = this.hipOver(c, lx, ly, lz, nearX(dx, p.x), dy);
    }
  }
  // (actors.js) The coachmen of the coaches near
  entities(scene) {
    if (OFF || scene !== this.world || !this.coaches.size) return null;
    const out = (this.shown ||= []);
    out.length = 0;
    for (const c of this.coaches.values()) if (c.model && c.driver) out.push(c.driver);
    return out.length ? out : null;
  }
  // (game.js) E at a coach waiting: what it does
  waiting(p) {
    if (OFF || this.trip || !p || p.pose || p.mount || this.game.vehicles?.seat) return null;
    let best = null, bd = USE_R;
    for (const c of this.coaches.values()) {
      if (c.driving || !c.model) continue;
      const fx = Math.sin(c.yaw), fy = Math.cos(c.yaw), bx = c.x + fx * COACH.BOX[2], by = c.y + fy * COACH.BOX[2];
      const d = Math.min(Math.hypot(dxOf(c.x, p.x), c.y - p.y) - 0.6, Math.hypot(dxOf(bx, p.x), by - p.y));
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  interact(p, sc) {
    if (sc !== this.world) return null;
    const c = this.waiting(p);
    return c ? { text: t('coach.take'), run: () => { this.openAt(c); } } : null;
  }
  aimables(p, sc, box) {
    if (sc !== this.world || !this.waiting(p)) return null;
    const out = [];
    for (const c of this.coaches.values()) {
      if (c.driving || !c.model || Math.hypot(dxOf(c.x, p.x), c.y - p.y) > USE_R + 3) continue;
      const act = () => ({ text: t('coach.take'), run: () => { this.openAt(c); } }), fx = Math.sin(c.yaw), fy = Math.cos(c.yaw);
      out.push({ kind: 'sys', e: null, box: box(nearX(c.x, p.x), c.y, 0.95, 0.95, 0.4, 2.4), act });
      if (c.driver) out.push({ kind: 'sys', e: c.driver, box: box(nearX(c.x + fx * COACH.BOX[2], p.x), c.y + fy * COACH.BOX[2], 0.4, 0.4, 1.5, 2.9), act });
    }
    return out.length ? out : null;
  }
  hint() {
    if (!this.trip || this.trip.ending) return '';
    // (the key in the player's language, or as they moved it: hud.js hint; on a touch screen, no key: the jump button gets up)
    if (typeof document !== 'undefined' && document.body?.classList.contains('mobile')) return { text: t('coach.skip'), key: '' };
    return { text: t('coach.skip'), key: t('key.space') };
  }
  // A game saved during a drive is saved where it was going, the camera as it was
  save(out) {
    const T = this.trip;
    if (!T || !out?.player) { if (this.owed > 0 && out) out.coachRide = { mins: this.owed }; return; }
    out.player.x = +wrapX(T.door[0]).toFixed(2); out.player.y = +T.door[1].toFixed(2);
    if (T.mins > 0) out.coachRide = { mins: Math.round(T.mins) };   // (the ride's time and hunger, owed on loading: reset, update)
    if (out.cam3d && T.cam) Object.assign(out.cam3d, { pitch: +T.cam.pitch.toFixed(3), dist: +T.cam.dist.toFixed(2), first: T.cam.first, look: +T.cam.look.toFixed(3) });
  }
  reset(save) {
    const m = save?.coachRide?.mins;
    this.owed = Number.isFinite(m) && m > 0 ? Math.min(m, 24 * 60) : 0;   // (a game saved during a ride: its minutes still to pass)
    try {
      if (this.trip) this.camBack(this.trip.cam);
      this.trip = null;
      for (const c of this.coaches.values()) disposeCoach(c.model);
    } catch (e) { reportFault(e, 'Coach.reset'); }
    this.coaches.clear(); this.hStops.clear(); this.vStop = undefined; this.vAt = -1e9; this.vSeen = false;
  }
}

// ---------- pure helpers ----------
const segD = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l)) : 0; return Math.hypot(px - a[0] - k * dx, py - a[1] - k * dy); };
// A line through points [[x, y]…], as travel.js along wants it
function lineOf(pts) {
  const n = pts.length, P = new Float64Array(n * 2), at = new Float32Array(n);
  let len = 0;
  for (let i = 0; i < n; i++) { P[i * 2] = pts[i][0]; P[i * 2 + 1] = pts[i][1]; if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); at[i] = len; }
  return { pts: P, at, n, len };
}
