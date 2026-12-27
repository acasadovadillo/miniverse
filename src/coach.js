// The stagecoach between the village and the hamlets (PENDIENTES.md #20). From the village board it takes you to a hamlet you
// know (places.js knownPlaces, the nearest ones), for a fare by the distance; at a hamlet, its trader also sells the ticket
// back to the village. Prices, destinations and when it goes are those of before; what follows is how it is seen.
//
// The coach (three/coach3d.js: the body, two draft horses, the coachman on the box) waits at its stop: by the village street,
// a little south of the plaza and beside it (never on what a player built: villageStop), by day (DAY); and at a hamlet's
// stop, on its street towards the village, after it has brought you there (it stays a while: STAY). E at a coach waiting
// opens the same menu as the board (or, at a hamlet, the ticket back). Taking it you sit inside (p.pose, a seat: the camera
// goes high behind it, CAM, and comes back as it was), and it drives the whole way there (the user, 2026-12-24: route), out
// of the streets at a walk, along the roads at a trot (on the open road sped up, the clock as fast alone: drive, hint), through
// the streets of the hamlets on the way, and into the other's, where it pulls in at its stop and you step down by its door
// (arriveHere). Its whole way is worked out a moment after you sit, the coach still at its stop (plan); it goes over the bridges
// and through the fords (way) and round what is built on a road where it cannot pass beside it (detour). On the open road the
// world ahead is asked for before it gets there, and the speed-up waits while it is still being made (ahead). It stops for
// anybody, any animal or vehicle in its way, the coachman calls out and people step off the road (scan, makeWay). Getting up (Space, E or the touch jump) skips the rest: dark, and there. With no roads known (only the
// Earth's are) or nothing to go by, as before: off along the street and the road for DRIVE seconds, then dark, and there.
// Without a stop where it fits, as before: dark, and there.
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
import { CITY } from './world/city.js';
import { BOARD, villagePaths, inBounds } from './world/village.js';
import { solid } from './world/walkways.js';
import { streetEnds } from './world/hamlets.js';
import { along } from './world/travel.js';
import { dxOf, nearX, wrapX } from './world/planet.js';
import { obb, bounds, distTo } from './world/fit.js';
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

// The city's: what it costs at most, from anywhere, and where it may wait on the Plaza Mayor ([x, y] from CITY, which way)
const CITY_FARE = 80, CITY_STOPS = [[0.4, -6.7, 2.081], [-3.5, -3.4, 2.081], [6.2, 1.5, 2.081], [2.9, 7.9, 0.51], [9.1, 6.7, -1.061]];
const OFF = apagada('coachtrip');
// (DAY, coachstop.js: the local hours it waits at the village stop; any other time it is fetched when a ticket is bought)
const DRIVE = 14;                    // s of driving before the screen goes dark
const VMAX = 4.4, ACC = 0.8;         // m/s at its trot, and how fast it gets there (m/s²)
const SHOW_R = 90, HIDE_R = 120;     // m: a coach is made this near you, and let go this far
const STAY = 150;                    // s a coach that brought you stays at a hamlet's stop
const USE_R = 3.4;                   // m from its middle (or the box) to take it with E
const CAM_TRIP = { dist: 13, pitch: 0.3 };   // the camera while riding: high, behind
const CAM_FREE = 4;                  // s the camera is left where it was turned before it eases back behind the coach
const PATH_MAX = 160;                // m of road it may need ahead
// Its body with its wheels, and its two horses: [how far ahead of its middle, half its width, half its length]
const BOXES = [[(COACH.BACK + 1.62) / 2, 0.98, (1.62 - COACH.BACK) / 2], [(1.7 + COACH.FRONT) / 2, 0.86, (COACH.FRONT - 1.7) / 2]], WALL_R = 40;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const FAST = !apagada('viajerapido');
// (DEPARTS, coachstop.js: the local hours it leaves a stop, viajerapido)
const BOARD_H = 0.5;                  // h it waits at the stop for passengers before each departure
const TROT_KMH = 9, HITCH_MIN = 10;   // its pace on the road, stops for the horses included; and the minutes to load and hitch
const HUNGER_S = 150;                 // s sitting for half a drumstick of hunger (combat.js IDLE)
const COAST = new Set(['faro', 'barco']), COAST_MAX = 3;   // the coast places that are stops or near one (viajerapido)
const ROAD_S = [8, 20], ROAD_K = 0.6;   // (a shared game) s of the road in the dark, and how many a minute of the trip
// The whole way driven (the user, 2026-12-24: «not cut to a few seconds with a fade»; route): on the open road it is shown sped
// up (warp: at most WARP_MAX times, so that the road lasts about WARP_S s), the clock going as many times faster (alone, timed;
// a note says so: hint), eased in and out at WARP_EASE /s; at its own pace through the streets (SLOW_M past the start, before the
// end, either side of a hamlet it goes through) and whenever anything is on its way within BUSY_M
const WARP_MAX = 5, WARP_S = 100, WARP_EASE = 1.2, SLOW_M = [40, 70, 60], BUSY_M = 90;
const STREET_V = 1.7, STREET_IN = 8;  // m/s (a walk: coach3d.js gait) in the streets of the village and the hamlets (route streets), and m before them it slows
const STEP_M = 3;                     // m between two points of its way along a road
const LOOP_TURN = 2.2, LOOP_R = 7, APPROACH = 6, CLEAR_M = 3.5, CLEAR_NEAR = 160, CLEAR_FALL = [0.35, 0.7, 1, 1, 0.7, 0.35];   // rad: a turn sharper than this is made round a loop beside the way, m round;
                                      // m straight in along a hamlet's street to the stop it pulls in at (arrival); m it may
                                      // keep off the middle of a road to pass what is built at its side (clear)
const PLAN_S = 0.6;                   // s sat before its whole way is worked out (plan)
const AHEAD_S = 0.4, AHEAD_M = 64;    // s between two pieces of the world asked for ahead of it on the open road, and m on (ahead)
const RETRACE_M = 1.5;                // m: a road that goes out and back to within this of where it turned is cut short there (loops)
// What clear cannot pass (a house's corner on the road, the user's build by it): round it on the ground's tiles (detour), from
// DETOUR_PAD m before to as far past, stretches nearer than DETOUR_JOIN m taken as one, searched in a box DETOUR_BOX m round
// them and at most DETOUR_MAX tiles a side
const DETOUR_PAD = 6, DETOUR_JOIN = 12, DETOUR_BOX = 14, DETOUR_MAX = 160, WIDE = 0.6;
// Nobody is driven through (the user: it went through people standing on the road): every SCAN_S s it looks LOOK_M along its
// way at its pace (more as fast as it goes) for anybody, any animal or vehicle in it: it pulls up (BRAKE m/s²) GAP_M short of
// them, the coachman calls out (every CALL_S s while held up) and the neighbours step off the road (makeWay, carreact.js coachStep).
// Held up STUCK_S s by something that does not move: dark, and at the other stop. EDGE: m off its middle line that count as in
// its way, past its half and theirs
const STEP_CLEAR = 2.5, STEP_MOST = 4;   // m: off its middle line that somebody steps aside to (makeWay), and the most they go
const SCAN_S = 0.2, LOOK_M = 26, BRAKE = 2.2, GAP_M = 2.2, CALL_S = 5, STUCK_S = 30, EDGE = 0.35, SAMPLES = 40;
const SAMPLE = new Float64Array(SAMPLES * 3);   // (the points ahead looked at: x, y and how far along; reused)
const NEED_FLOOR = 3;                 // half-units: a ride or a wait never takes hunger or thirst under this
const REST_FLOOR = 10;                // nor tiredness past this (rest, of REST_MAX)
export const rideMins = d => HITCH_MIN + Math.round(d / 1000 / TROT_KMH * 60);
const hhmm = h => `${Math.floor(h) % 24}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
const span = m => (m = Math.max(1, Math.round(m))) < 60 ? t('coach.tt.min', { n: m }) : t('coach.tt.hmin', { h: Math.floor(m / 60), m: String(m % 60).padStart(2, '0') });

export class Coach {
  constructor(game) { this.game = game; this.coaches = new Map(); this.trip = null; this.owed = 0; this.hStops = new Map(); this.vStop = undefined; this.vAt = -1e9; this.tmp = { x: 0, y: 0, ux: 0, uy: 0, i: 0 }; this.mover = { x: 0, y: 0, fx: 0, fy: 1 }; }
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
    const g = this.game, P = g.places, at0 = from.home ? BOARD : from.city ? CITY : from.poi, fx = at0.x, fy = at0.y;
    const out = [];
    const fromStop = () => from.home ? this.villageStop() : from.city ? null : this.hamletStop(from.poi);   // (out of the city, in the dark: its streets are not of the net of roads)
    if (!from.home) {
      const d = Math.hypot(dxOf(BOARD.x, fx), BOARD.y - fy);
      out.push({ name: t('coach.tt.village'), d, x: BOARD.x, y: BOARD.y + 1.6, go: () => ({ from: fromStop(), to: this.villageStop() }) });
    }
    // (the city, which everybody knows of: the mail coach, one price from anywhere)
    if (!from.city) { const [x, y] = this.cityDoor(); out.push({ name: CITY.name, city: true, d: Math.hypot(dxOf(x, fx), y - fy), x, y, go: () => ({ from: fromStop(), to: null }) }); }
    const L = (P?.knownPlaces?.() || []).filter(p => p.kind === 'aldea' && p.key !== from.poi?.key)
      .map(p => ({ p, d: Math.hypot(dxOf(p.x, fx), p.y - fy) })).sort((a, b) => a.d - b.d).slice(0, MAX);
    for (const { p, d } of L) {
      const at = P.planOf?.(p)?.trader || [p.x, p.y];
      out.push({ name: P.title(p), d, x: at[0] + 1.5, y: at[1] + 1.5, go: () => ({ from: fromStop(), to: this.hamletStop(p) }) });
    }
    if (FAST) this.coast(from, fx, fy, fromStop, out);
    for (const s of out) { s.n = s.city || from.city ? Math.min(fare(s.d), CITY_FARE) : fare(s.d); s.mins = rideMins(s.d); }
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
    const g = this.game, x = from.home ? BOARD.x : from.city ? CITY.x : from.poi.x;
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
    this.bodyFor(mins, bench);
  }
  // (passTime, and the road sped up: drive) The body for mins of sitting, the clock aside
  bodyFor(mins, bench) {
    const g = this.game;
    if (!(mins > 0)) return;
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
    if (c.city || c.stop?.city) { await this.timetable({ city: true }); return; }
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
    const vill = new Set(w.village?.colliders || []), cols = (w.collidersNear?.(x, y) || []).filter(c => !c.up && !c.npc && !c.pond && !c.coach && !vill.has(c));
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
  // Driving by: what it cannot go over. What the neighbours go round (walkways.js solid), deep water and water in what a player
  // dug; a bridge's deck, and a ford's shallow water where a road crosses a brook with no bridge, it drives over (the user,
  // 2026-12-25: it stopped at every bridge and ford)
  // By the tile (its middle), so that the way worked out (route) and what it looks at as it goes (scan) say the same; while a
  // way is worked out, each tile is looked at once (wayMemo)
  way(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y), M = this.wayMemo, k = M ? tx * 67108864 + ty : 0;
    if (M) { const v = M.get(k); if (v !== undefined) return v; }
    const w = this.world, cx = tx + 0.5, cy = ty + 0.5, wt = w.water?.(cx, cy);
    const v = wt && (w.deckAt?.(cx, cy) ?? null) === null && (wt !== 'shallow' || (w.digH?.(tx, ty) ?? null) !== null) ? true : solid(w, tx, ty);
    if (M) M.set(k, v);
    return v;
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
  // The city's stop: on the Plaza Mayor, before the town hall, where it fits (looked for again every 20 s), or null
  cityStop() {
    const g = this.game;
    if (!g.city?.ready) return null;
    if (this.cStop !== undefined && g.time - this.cAt < 20) return this.cStop;
    this.cAt = g.time;
    let found = null;
    for (const [dx, dy, yaw] of CITY_STOPS) if (this.fits(CITY.x + dx, CITY.y + dy, yaw)) { found = { key: 'c', city: true, home: false, x: CITY.x + dx, y: CITY.y + dy, yaw }; break; }
    if (this.cStop && found && this.cStop.x === found.x && this.cStop.y === found.y) return this.cStop;
    return (this.cStop = found);
  }
  cityDoor() { const [dx, dy, yaw] = CITY_STOPS[0]; return [CITY.x + dx + Math.cos(yaw) * (COACH.DOOR + 0.6), CITY.y + dy - Math.sin(yaw) * (COACH.DOOR + 0.6)]; }
  // A hamlet's stop: on its street, the horses at the street's end (or just outside it), or null. The end towards the village;
  // toward ([x, y]): the end nearest that point instead (where the road comes in, route)
  hamletStop(poi, toward = null) {
    const S = this.hamletStops(poi);
    if (!S.length) return null;
    if (toward) { let best = null, bd = Infinity; for (const st of S) { const e = st.end, d = Math.hypot(dxOf(e.ox + e.i * e.a, toward[0]), e.oy + e.j * e.a - toward[1]); if (d < bd) { bd = d; best = st; } } return best; }
    const vx = dxOf(BOARD.x, poi.x), vy = BOARD.y - poi.y;
    let best = null, bk = -Infinity;
    for (const st of S) { const k = st.end.i * vx + st.end.j * vy; if (k > bk) { bk = k; best = st; } }
    return best;
  }
  // (hamletStop) The stop at each end of its street where one fits, looked for again every 30 s
  hamletStops(poi) {
    if (!poi) return [];
    const had = this.hStops.get(poi.key), g = this.game;
    if (had !== undefined && g.time - had.at < 30) return had.stops;
    const stops = [], L = g.places?.planOf?.(poi);
    if (L) for (const e of streetEnds(L, poi)) {
      const yaw = Math.atan2(e.i, e.j);
      for (const a of [e.a - COACH.FRONT + 0.2, e.a - COACH.FRONT - 1.5, e.a - COACH.FRONT + 2, e.a + 3, e.a + 6]) {
        if (a < 2) continue;
        const x = e.ox + e.i * a, y = e.oy + e.j * a;
        if (this.fits(x, y, yaw, L)) { stops.push({ key: `h:${poi.key}`, home: false, poi, x, y, yaw, end: e, a }); break; }
      }
    }
    this.hStops.set(poi.key, { stops, at: g.time });
    if (this.hStops.size > 30) this.hStops.delete(this.hStops.keys().next().value);
    return stops;
  }
  // Where a coach that drove in stands at a stop: on the same ground, turned the other way (it came in along the street: the
  // horses inwards), its middle that much further out; { x, y, yaw, home, poi }
  parkOf(stop) {
    const f = COACH.BACK + COACH.FRONT;
    return { x: stop.x + Math.sin(stop.yaw) * f, y: stop.y + Math.cos(stop.yaw) * f, yaw: wrapA(stop.yaw + Math.PI), home: stop.home, poi: stop.poi };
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
    // (all the way there by the roads when there is one, route: worked out a moment after you sit, plan; until then, and if
    // there is none, as before: off along the road, and then dark)
    const path = this.pathFrom(from), roads = this.world?.gen?.roads;
    if (!path) return false;
    if (p.pose) g.rest?.stand?.(false);
    const c = this.coachAt(from);
    if (c.parked) { Object.assign(c, { x: from.x, y: from.y, yaw: from.yaw }); c.parked = false; }   // (it had come in the other way: turned round to go)
    Object.assign(c, { path, s: 0, v: 0, driving: true, until: 0 });
    this.ensureModel(c);
    const cam = { view: CAM.view, dist: CAM.dist, pitch: CAM.pitch, first: CAM.first, look: CAM.look };
    const to = go.to || null, door = to ? this.doorOf(to) : [x, y, 0, 1];
    const pose = { kind: 'sit', yaw: c.yaw, h: 0, min: Infinity, coach: true };
    const plan = to && roads?.trip && roads.baked ? { from, to } : null;
    this.trip = { c, to, door, cam, pose, p0: p, t: 0, ending: false, plan, full: false, park: null, turned: false, streets: null, slow: null, W: 1, warp: 1, aheadT: 0, block: Infinity, busy: false, scanT: 0, callT: -1e9, stuck: 0, shifted: 0, bodyS: 0, camYaw: 0, userT: -1e9, told: false };
    CAM.first = false; CAM.view = 'high'; CAM.dist = CAM_TRIP.dist; CAM.pitch = CAM_TRIP.pitch; CAM.look = 0;
    CAM.yaw = Math.atan2(-Math.sin(c.yaw), -Math.cos(c.yaw));
    this.trip.camYaw = CAM.yaw;
    Object.assign(p, { vx: 0, vy: 0, crouch: false, sleeping: false });
    p.pose = pose;
    this.seat(c);
    Audio.door?.();
    hud.toast?.(t('coach.boarded'), 'good');
    return true;
  }
  // (drive) The whole way there (route), worked out once you are sat, before it moves: a moment's work, with the coach still at
  // its stop, not while it goes. None: as before (pathFrom)
  plan(T) {
    const P = T.plan;
    T.plan = null;
    let R = null;
    try { R = this.route(P.from, P.to); } catch (e) { reportFault(e, 'Coach.route'); R = null; }
    if (!R || this.trip !== T) return;
    const c = T.c;
    c.path = R.line; c.s = 0; c.v = 0;
    Object.assign(T, { to: R.to, door: this.doorOf(R.park), full: true, park: R.park, turned: !!R.turned, streets: R.streets, slow: R.slow, W: Math.max(1, Math.min(WARP_MAX, R.road / (VMAX * WARP_S))) });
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
      if (this.way(x, y) || this.way(x - uy * 0.6, y + ux * 0.6) || this.way(x + uy * 0.6, y - ux * 0.6)) { line.len = Math.max(0, s - COACH.FRONT - 0.5); break; }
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
  // The whole way from a stop to another (the user, 2026-12-24): out of its streets, along the roads (roads.js trip: through the
  // hamlets on the way by their streets, through), into the streets of the other end and up to its stop, where it stands turned
  // the way it came (parkOf). { line (travel.js along), to (the stop it ends at: of a hamlet, the end the road comes in by),
  // park, road (m of it on the roads), slow ([from, to] m along it at its own pace) } or null: no roads known here (only the
  // Earth's are), no stop at either end, or something in the way in a street (then as before)
  route(from, to) {
    this.wayMemo = new Map();
    try { return this.routeOf(from, to); } finally { this.wayMemo = null; }
  }
  routeOf(from, to) {
    const R = this.world?.gen?.roads;
    this.whyNot = null;
    if (!R?.trip || !R.baked || !from || !to || from.key === to.key) return null;
    const P = villagePaths()[0], head = from.home ? this.outOfVillage(from, P) : [[from.x, from.y]];
    if (!from.home && from.end.a + 0.6 > from.a + 1) head.push(this.mouthOf(from.end, 0.6));   // (out of its street, as pathFrom)
    const A = head[head.length - 1], B = to.home ? P[P.length - 1] : [to.poi.x, to.poi.y], joins = [];
    const tr = R.trip(A[0], A[1], nearX(B[0], A[0]), B[1], joins);
    if (!tr || tr.length < 4) return null;
    // (the roads' points, and through each node it goes from one road onto the next)
    // (from a hamlet: if its road leaves by another end, through its streets to it first (round a loop out of this one, loops);
    // if by this one, the road's first points in its street, or behind the coach, left out)
    let i0 = 0;
    const lead = [];
    if (!from.home) {
      const e = from.end, eo = this.endNear(from.poi, [tr[0], tr[1]]);
      if (eo && (eo.i !== e.i || eo.j !== e.j)) { const via = this.through(R, from.poi.key, A, [tr[0], tr[1]]); if (!via) return this.why('through', from.poi.key); for (const v of via) { v.pin = true; lead.push(v); } }
      else while (i0 + 4 < tr.length) { const u = (tr[i0] - e.ox) * e.i + (tr[i0 + 1] - e.oy) * e.j, w = Math.abs((tr[i0] - e.ox) * e.j - (tr[i0 + 1] - e.oy) * e.i); if (w < 4 && u < Math.max(e.a, from.a + COACH.FRONT) + 1) i0 += 2; else break; }
    }
    // (to a hamlet: up to where the roads reach it, the rest its own streets: arrival)
    let n = tr.length;
    if (!to.home) for (const [id, i] of joins) if (id === to.poi.key && i >= 2) { n = i; break; }
    const at = new Map(joins.map(([id, i]) => [i, id])), mid = [...lead];
    for (let i = i0; i < n; i += 2) {
      const id = i > i0 ? at.get(i) : undefined;
      if (id !== undefined) {
        const q = mid[mid.length - 1];
        if (Math.hypot(tr[i] - q[0], tr[i + 1] - q[1]) > 3) { const via = this.through(R, id, q, [tr[i], tr[i + 1]]); if (!via) return this.why('through', id); for (const v of via) { v.pin = true; mid.push(v); } }
      }
      const q = mid[mid.length - 1];
      if (!q || Math.hypot(tr[i] - q[0], tr[i + 1] - q[1]) > 0.3) mid.push([tr[i], tr[i + 1]]);
    }
    // (into the other end: arrival)
    const end = to.home ? null : this.arrival(to.poi, mid);
    if (!to.home && !end) return this.why('arrival');
    const stop = to.home ? to : end.stop, park = to.home ? this.parkOf(stop) : end.park, tail = to.home ? this.intoVillage(stop, park, P) : end.tail;
    // (on from the end of the streets to the first of the road, and from the last of it into the other's)
    const pts = [...head], a0 = pts.length;
    for (const q of densify(mid[0] && Math.hypot(mid[0][0] - A[0], mid[0][1] - A[1]) < 0.3 ? mid.slice(1) : mid, A)) pts.push(q);
    const a1 = pts.length;
    for (const q of tail) pts.push(q);
    // (turned right round somewhere, out of a hamlet's street onto the road the other way: round a loop beside it)
    if (!this.loops(pts, a0 - 1, a1)) return this.why('loop');
    const b0 = pts.findIndex(q => q.road), b1 = pts.length - 1 - [...pts].reverse().findIndex(q => q.road);
    soften(pts, Math.max(1, b0), b1 + 1);
    this.clear(pts, Math.max(1, b0), b1 + 1);
    // (round what is still in its way, anywhere on it: detour, which looks along the whole way, its width (what scan looks at as
    // it goes, and more): one that would stop is not taken. The stretches it puts in are of the streets, pinned)
    if (!this.detour(pts)) return null;
    const line = lineOf(pts), sAt = i => line.at[Math.max(0, Math.min(line.n - 1, i))];
    const B0 = pts.findIndex(q => q.road), B1 = pts.length - 1 - [...pts].reverse().findIndex(q => q.road), s0 = sAt(B0), s1 = sAt(B1);
    const slow = [[0, s0 + SLOW_M[0]], [s1 - SLOW_M[1], line.len]];
    for (let i = B0; i <= B1; i++) if (pts[i].pin) { const a = line.at[i] - SLOW_M[2], b = line.at[i] + SLOW_M[2], q = slow[slow.length - 1]; if (slow.length > 2 && a <= q[1]) q[1] = b; else slow.push([a, b]); }
    // (its streets, the ends' and those of the hamlets it goes through: at a walk)
    // (by where they are: within a hamlet's ground, its own, the other end's, or one of those its roads go through, a road that
    // runs down its street too)
    const streets = [[0, s0], [s1, line.len]], boxes = [];
    for (const id of new Set([from.poi?.key, to.poi?.key, ...joins.map(j => j[0])])) {
      const q = id && this.game.places?.poiOf?.(id), L = q?.kind === 'aldea' && this.game.places.planOf?.(q), b = L?.box;
      if (b && Number.isFinite(b[0])) boxes.push([b[0] - 3, b[1] - 3, b[2] + 3, b[3] + 3]);
    }
    for (let i = B0; i <= B1; i++) {
      const q = pts[i];
      if (!q.pin && !boxes.some(b => q[0] > b[0] && q[0] < b[2] && q[1] > b[1] && q[1] < b[3])) continue;
      const a = line.at[i] - 4, z = streets[streets.length - 1];
      if (streets.length > 2 && a <= z[1] + 8) z[1] = line.at[i] + 4; else streets.push([a, line.at[i] + 4]);
    }
    return { line, to: stop, park, turned: to.home || !!end.turned, road: Math.max(0, s1 - s0), slow, streets };
  }
  // (route) Why there is no way (kept for the tests: g.coach.whyNot), null
  why(k, at = null) { if (!this.whyNot) this.whyNot = at ? [k, at] : [k]; return null; }
  // (route) Into a hamlet, its road's points mid ending in it (the last are at or in its street's end): the end they come in by
  // (that nearest their last point); its stop if there is one, the coach pulled in turned the way it came (turned: parkOf), from
  // straight out along that street (its points that far in left out); if not, on through its streets to a stop at another end,
  // standing as at it. { stop, park, tail, turned } or null
  arrival(poi, mid) {
    const L = this.game.places?.planOf?.(poi);
    if (!L) return null;
    const ends = streetEnds(L, poi), S = this.hamletStops(poi), last = mid[mid.length - 1];
    if (!ends.length || !S.length || !last) return null;
    let ein = null, bd = Infinity;
    for (const e of ends) { const m = this.mouthOf(e, 0.6), d = Math.hypot(m[0] - last[0], m[1] - last[1]); if (d < bd) { bd = d; ein = e; } }
    const proj = (e, q) => [(q[0] - e.ox) * e.i + (q[1] - e.oy) * e.j, Math.abs((q[0] - e.ox) * e.j - (q[1] - e.oy) * e.i)];
    const here = S.find(st => st.end.i === ein.i && st.end.j === ein.j);
    if (here) {
      const park = this.parkOf(here), ap = here.a + COACH.BACK + COACH.FRONT;
      // (the road's points that far in, or past where it stands, out; then in straight along the street, from APPROACH m out)
      while (mid.length > 1) { const [u, w] = proj(ein, mid[mid.length - 1]); if (w < 4 && u < ap + APPROACH + 0.5) mid.pop(); else break; }
      const tail = [[ein.ox + ein.i * (ap + APPROACH), ein.oy + ein.j * (ap + APPROACH)], [park.x, park.y]];
      return { stop: here, park, tail, turned: true };
    }
    // (no stop at that end: in along its street, round the corner into another and up to its stop, the horses outwards)
    const st = S[0], e = st.end;
    while (mid.length > 1) { const [u, w] = proj(ein, mid[mid.length - 1]); if (w < 4 && u < ein.a + 1) mid.pop(); else break; }
    const tail = [this.mouthOf(ein, 0.6), this.mouthOf(ein, -1)];
    if (ein.i * e.i + ein.j * e.j > -0.5) { const h = ein.i ? ein : e, v = ein.i ? e : ein; tail.push([v.ox, h.oy]); }
    tail.push([st.x, st.y]);
    let q = tail[0];
    for (const w of tail) {
      const l = Math.hypot(w[0] - q[0], w[1] - q[1]);
      if (l > 0.01) for (let k = 0; k <= l; k += 0.5) {
        const x = q[0] + (w[0] - q[0]) * k / l, y = q[1] + (w[1] - q[1]) * k / l;
        if (this.way(x, y)) return this.why('built in', [x, y]);
        if (L.props) for (const o of L.props) if (Math.hypot(o.x - x, o.y - y) < COACH.HALF + 0.4) return this.why('prop in', [x, y, o.m]);
      }
      q = w;
    }
    return { stop: st, park: { x: st.x, y: st.y, yaw: st.yaw, home: false, poi }, tail, turned: false };
  }
  // (route) Along the roads, its whole width clear of what is built beside them (a road may go past a house's corner, the
  // village's south one, closer than a coach is wide): a point that is not, moved off to the side, up to CLEAR_M, the points
  // either side of it half as much. One that cannot be is left: it stops at it as it goes (scan)
  clear(pts, i0, i1) {
    const H = COACH.HALF + 0.25, free = (x, y, ux, uy) => !this.way(x, y) && !this.way(x + uy * H, y - ux * H) && !this.way(x - uy * H, y + ux * H);
    // (only near its ends and the hamlets it goes through: out in the country nothing is built by a road but what a player put
    // there, and that it stops at)
    const near = [], add = (a, b) => near.push([a, b]);
    let at = 0;
    const S = [0];
    for (let i = 1; i < pts.length; i++) S.push(at += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    add(0, S[i0] + CLEAR_NEAR); add(S[Math.min(i1, pts.length - 1)] - CLEAR_NEAR, Infinity);
    for (let i = i0; i < i1; i++) if (pts[i].pin) add(S[i] - CLEAR_NEAR / 2, S[i] + CLEAR_NEAR / 2);
    const inNear = i => near.some(([a, b]) => S[i] >= a && S[i] <= b);
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      for (let i = Math.max(1, i0 - 1); i < i1 && i + 1 < pts.length; i++) {
        if (!inNear(i)) continue;
        const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.01) continue;
        const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
        for (let k = 0; k <= l; k += 0.5) {
          const x = a[0] + ux * k, y = a[1] + uy * k;
          if (free(x, y, ux, uy)) continue;
          // (the least it can go aside here, and both ends of this stretch go as much, as far as they may)
          let d = 0;
          for (let o = 0.5; o <= CLEAR_M && !d; o += 0.5) for (const sd of [1, -1]) if (free(x + uy * o * sd, y - ux * o * sd, ux, uy)) { d = o * sd; break; }
          if (!d) break;
          for (let o = -2; o <= 3; o++) { const q = pts[i + o], f = CLEAR_FALL[o + 2]; if (q && i + o >= i0 && i + o < i1 && !q.pin && q.road) { q[0] += uy * d * f; q[1] -= ux * d * f; } }
          moved = true;
          break;
        }
      }
      if (!moved) break;
    }
  }
  // (route) Round what clear could not take it past: each stretch of its way whose width is not clear (WIDE either side of its
  // middle), from DETOUR_PAD m before it to as far past, searched again on the ground's tiles (a tile it may go over is clear,
  // and the eight round it: its whole width), the corners of what is found cut where it can see along, and put in its place (of
  // the streets: pinned, at a walk). false: no way round one (why)
  detour(pts) {
    const bad = (x, y, ux, uy) => this.way(x, y) || this.way(x - uy * WIDE, y + ux * WIDE) || this.way(x + uy * WIDE, y - ux * WIDE);
    let i0 = 0;   // (where it looks on from: the way before it is clear already)
    for (let guard = 0; guard < 12; guard++) {
      const S = [0];
      for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      // (the first stretch that is not clear: [sa, sb] m along, the ones close after it with it)
      let sa = -1, sb = -1;
      for (let i = i0; i + 1 < pts.length; i++) {
        if (sb >= 0 && S[i] > sb + DETOUR_JOIN) break;
        const a = pts[i], b = pts[i + 1], l = S[i + 1] - S[i];
        if (l < 0.01) continue;
        const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
        for (let k = 0; k <= l; k += 0.5) {
          if (S[i] + k < 2 || !bad(a[0] + ux * k, a[1] + uy * k, ux, uy)) continue;
          if (sa < 0) sa = S[i] + k;
          sb = S[i] + k;
        }
      }
      if (sa < 0) return true;
      let ia = 0, ib = pts.length - 1;
      for (let i = 0; i < pts.length; i++) { if (S[i] <= sa - DETOUR_PAD) ia = i; if (S[i] >= sb + DETOUR_PAD) { ib = i; break; } }
      const way = this.search(pts, ia, ib);
      if (!way) return !!this.why('detour', [+pts[ia][0].toFixed(1), +pts[ia][1].toFixed(1), Math.round(sa), Math.round(sb)]);
      for (const q of way) { q.road = true; q.pin = true; }
      pts.splice(ia + 1, ib - ia - 1, ...densify(way, pts[ia]).slice(0, -1));
      i0 = ia;
    }
    return !!this.why('detour', ['many']);
  }
  // (detour) A way on the ground's tiles from pts[ia] to pts[ib] (A*, eight ways, in a box round the points between, its whole
  // width clear: the tile and the eight round it), its corners cut where it can see along: the points after pts[ia] up to pts[ib]
  // itself, or null
  search(pts, ia, ib) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = ia; i <= ib; i++) { const q = pts[i]; x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    x0 = Math.floor(x0 - DETOUR_BOX); y0 = Math.floor(y0 - DETOUR_BOX); x1 = Math.floor(x1 + DETOUR_BOX); y1 = Math.floor(y1 + DETOUR_BOX);
    const W = x1 - x0 + 1, H = y1 - y0 + 1;
    if (W > DETOUR_MAX || H > DETOUR_MAX) return null;
    const N = W * H, hit = new Int8Array(N).fill(-1), ok = new Int8Array(N).fill(-1);
    const wayT = (i, j) => { if (i < 0 || j < 0 || i >= W || j >= H) return true; const k = j * W + i; if (hit[k] < 0) hit[k] = this.way(x0 + i + 0.5, y0 + j + 0.5) ? 1 : 0; return hit[k] === 1; };
    const free = (i, j) => { if (i < 0 || j < 0 || i >= W || j >= H) return false; const k = j * W + i; if (ok[k] < 0) { let f = 1; for (let b = -1; b <= 1 && f; b++) for (let a = -1; a <= 1; a++) if (wayT(i + a, j + b)) { f = 0; break; } ok[k] = f; } return ok[k] === 1; };
    const A = pts[ia], Z = pts[ib], si = Math.floor(A[0]) - x0, sj = Math.floor(A[1]) - y0, zi = Math.floor(Z[0]) - x0, zj = Math.floor(Z[1]) - y0;
    if (!free(zi, zj) && wayT(zi, zj)) return null;
    const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), heap = new Heap();
    const h = (i, j) => { const dx = Math.abs(i - zi), dy = Math.abs(j - zj); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
    const s = sj * W + si, z = zj * W + zi;
    g[s] = 0; heap.push(s, h(si, sj));
    let found = false;
    while (heap.n) {
      const k = heap.pop();
      if (done[k]) continue;
      done[k] = 1;
      if (k === z) { found = true; break; }
      const i = k % W, j = (k - i) / W;
      for (let d = 0; d < 8; d++) {
        const di = DIR8[d * 2], dj = DIR8[d * 2 + 1], ni = i + di, nj = j + dj, nk = nj * W + ni;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H || done[nk]) continue;
        if (nk !== z && !free(ni, nj)) continue;
        if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue;
        const ng = g[k] + (di && dj ? 1.4142 : 1);
        if (ng < g[nk]) { g[nk] = ng; from[nk] = k; heap.push(nk, ng + h(ni, nj)); }
      }
    }
    if (!found) return null;
    const cells = [];
    for (let k = from[z]; k >= 0 && k !== s; k = from[k]) cells.push([x0 + (k % W) + 0.5, y0 + Math.floor(k / W) + 0.5]);
    cells.reverse();
    const list = [[A[0], A[1]], ...cells, [Z[0], Z[1]]], out = [];
    // (its corners cut: from each point on to the farthest it sees along clear tiles)
    const sees = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 0.5; t < l; t += 0.5) { const x = a[0] + (b[0] - a[0]) * t / l, y = a[1] + (b[1] - a[1]) * t / l; if (!free(Math.floor(x) - x0, Math.floor(y) - y0)) return false; } return true; };
    for (let a = 0; a < list.length - 1;) {
      let b = a + 1;
      while (b + 1 < list.length && sees(list[a], list[b + 1])) b++;
      out.push(b === list.length - 1 ? Z : list[b]);
      a = b;
    }
    return out;
  }
  // (route) Where its way turns right back (more than LOOP_TURN, between i0 and i1), a loop out beside it instead, LOOP_R m round
  // (or less), on ground it can go over; false: none fits
  loops(pts, i0, i1) {
    for (let i = Math.max(1, i0); i < Math.min(i1, pts.length - 1); i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      let ax = b[0] - a[0], ay = b[1] - a[1], cx = c[0] - b[0], cy = c[1] - b[1];
      const la = Math.hypot(ax, ay), lc = Math.hypot(cx, cy);
      if (la < 0.05 || lc < 0.05) continue;
      ax /= la; ay /= la; cx /= lc; cy /= lc;
      if (ax * cx + ay * cy > Math.cos(LOOP_TURN)) continue;
      // (a road that goes a little way out and comes back the same way, as into a node and out of it again: that bit left out;
      // on the roads only, never the coach's own way out of its street)
      let m = 0;
      while (i - m - 1 >= i0 && i + m + 1 < i1 && pts[i - m - 1].road && pts[i + m + 1].road && Math.hypot(pts[i - m - 1][0] - pts[i + m + 1][0], pts[i - m - 1][1] - pts[i + m + 1][1]) < RETRACE_M) m++;
      if (m > 0 && i - m > i0) { pts.splice(i - m + 1, 2 * m); i1 -= 2 * m; i = Math.max(i0, i - m - 1); continue; }
      let loop = null;
      for (const r of [LOOP_R, LOOP_R * 0.7, LOOP_R * 0.55]) for (const sd of [1, -1]) {
        if (loop) break;
        // (a drop shape: on out, round, and back in to where it turned; its middle r * 1.5 out)
        const ox = b[0] + ax * r * 1.5, oy = b[1] + ay * r * 1.5, L = [], a0 = Math.atan2(-ax, -ay);
        for (let k = 1; k <= 9; k++) {
          const th = a0 + sd * (0.7 + (2 * Math.PI - 1.4) * (k - 1) / 8), x = ox + Math.sin(th) * r, y = oy + Math.cos(th) * r;
          if (this.way(x, y) || this.way(x + (x - ox) / r * 1.2, y + (y - oy) / r * 1.2)) { L.length = 0; break; }
          const q = [x, y]; q.road = true; L.push(q);
        }
        if (L.length) loop = L;
      }
      if (!loop) return false;
      pts.splice(i + 1, 0, ...loop, [b[0], b[1]]);
      i += loop.length + 1; i1 += loop.length + 1;
    }
    return true;
  }
  // (route) Out of the village: from its stop back onto the street and down it to its end; and into it, up the street to the
  // stop, pulling in where it stands (park)
  outOfVillage(stop, P) {
    const a = P[stop.seg], b = P[stop.seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, s1 = stop.s + 6, out = [[stop.x, stop.y]];
    if (s1 < L) out.push([a[0] + ux * s1, a[1] + uy * s1]);
    for (let i = stop.seg + 1; i < P.length; i++) out.push([P[i][0], P[i][1]]);
    return out;
  }
  intoVillage(stop, park, P) {
    const out = [];
    for (let i = P.length - 1; i > stop.seg; i--) out.push([P[i][0], P[i][1]]);
    const a = P[stop.seg], b = P[stop.seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, s1 = stop.s + COACH.BACK + COACH.FRONT + 7;
    if (s1 < L - 0.5) out.push([a[0] + ux * s1, a[1] + uy * s1]);
    out.push([park.x, park.y]);
    return out;
  }
  // (route) The end of a hamlet's street (streetEnds) whose mouth is nearest q, within 12 m, or null
  endNear(poi, q) {
    const L = this.game.places?.planOf?.(poi);
    let best = null, bd = 12;
    if (L) for (const e of streetEnds(L, poi)) { const m = this.mouthOf(e, 0.6), d = Math.hypot(m[0] - q[0], m[1] - q[1]); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  // (route) A street's end (streetEnds: e), out past its last tile by out m
  mouthOf(e, out) { return [e.ox + e.i * (e.a + out), e.oy + e.j * (e.a + out)]; }
  // (route) From one road onto the next through node id, from a (where the one ends) to b (where the next begins): through a
  // hamlet, along its streets (they cross at its middle: the corner where the two meet), with nothing of it in the way; another
  // node (the village's end, a landmark), straight on. null: no way through
  through(R, id, a, b) {
    const n = R.node?.(id);
    if (!n || n.kind !== 'aldea') return [];
    const poi = this.game.places?.poiOf?.(id), L = poi && this.game.places.planOf?.(poi);
    if (!L) return this.why('no plan', id);
    const ends = streetEnds(L, poi), near = q => { let best = null, bd = 12; for (const e of ends) { const m = this.mouthOf(e, 0.6), d = Math.hypot(m[0] - q[0], m[1] - q[1]); if (d < bd) { bd = d; best = e; } } return best; };
    const ea = near(a), eb = near(b);
    if (!ea || !eb) return this.why('no end', [id, a, b, ends.map(e => this.mouthOf(e, 0.6))]);
    if (ea === eb) return [];   // (in by an end and out by the same: no need to go in)
    const out = [this.mouthOf(ea, -1)];
    if (ea !== eb && ea.i * eb.i + ea.j * eb.j > -0.5) { const h = ea.i ? ea : eb, v = ea.i ? eb : ea; out.push([v.ox, h.oy]); }   // (a turn from one street into the other)
    if (ea !== eb) out.push(this.mouthOf(eb, -1));
    // (nothing built, grown or set out on the way, the plan's own things too)
    let q = a;
    for (const w of [...out, b]) {
      const l = Math.hypot(w[0] - q[0], w[1] - q[1]);
      if (l > 0.01) for (let k = 0; k <= l; k += 0.5) {
        const x = q[0] + (w[0] - q[0]) * k / l, y = q[1] + (w[1] - q[1]) * k / l;
        if (this.way(x, y)) return this.why('built', [x, y]);
        if (L.props) for (const o of L.props) if (Math.hypot(o.x - x, o.y - y) < COACH.HALF + 0.4) return this.why('prop', [x, y, o.m]);
      }
      q = w;
    }
    return out;
  }
  // Each step of the drive
  drive(T, dt) {
    const g = this.game, p = g.player, c = T.c;
    // (got up: skip; taken out of it some other way, a teleport, the player gone: over, without arriving)
    if (!p || p !== T.p0) { this.drop(); return; }
    if (g.scene !== this.world || (!T.ending && Math.hypot(dxOf(p.x, c.seatX ?? p.x), p.y - (c.seatY ?? p.y)) > 3)) { this.drop(); return; }
    if (!T.ending && p.pose !== T.pose) { this.finish(T); return; }
    T.t += dt;
    if (T.plan && T.t >= PLAN_S) this.plan(T);
    const left = c.path.len - c.s;
    // (what is in its way, every SCAN_S s: scan; the warp, where it may and nothing is near)
    if ((T.scanT -= dt) <= 0 && !T.ending) { T.scanT = SCAN_S; try { this.scan(T); } catch (e) { reportFault(e, 'Coach.scan'); T.block = Infinity; } }
    // (and while what is ahead is still being made, World3D.behind, at its own pace: the ground is never driven onto unmade.
    // What it will come to is asked for ahead of it, a piece of the world every AHEAD_S s, AHEAD_M on: ahead)
    const lag = !!g.view3d?.world?.behind;
    const wantW = T.full && !T.busy && !T.ending && !lag && !within(T.slow, c.s, 0) ? T.W : 1;
    if (T.full && T.warp > 1.05 && (T.aheadT -= dt) <= 0) { T.aheadT = AHEAD_S; this.ahead(c); }
    T.warp += Math.sign(wantW - T.warp) * Math.min(Math.abs(wantW - T.warp), WARP_EASE * dt * Math.max(1, T.warp));
    // (its pace: the trot, by the warp; never past where it pulls up for what is in its way, nor its end)
    let want = Math.min(VMAX * T.warp, Math.max(0.6, Math.sqrt(Math.max(0, 2 * 1.2 * left))));
    if (T.streets && within(T.streets, c.s, STREET_IN)) want = Math.min(want, STREET_V);   // (through the streets, at a walk)
    if (T.block < Infinity) want = Math.min(want, Math.sqrt(2 * BRAKE * Math.max(0, T.block - c.s)));
    if (T.plan) want = 0;   // (still at its stop while its way is worked out)
    c.v = want > c.v ? Math.min(want, c.v + ACC * Math.max(1, T.warp) * dt) : Math.max(want, c.v - Math.max(BRAKE, (c.v - want) * 2) * dt);
    if (left <= 0.02 || (T.block < Infinity && T.block - c.s < 0.05)) c.v = Math.min(c.v, 0);
    const ds = Math.max(0, Math.min(c.v * dt, left, T.block - c.s));
    c.s += ds; c.ds = ds;
    T.stuck = ds < 0.002 && T.block < Infinity && left > 0.05 ? T.stuck + dt : 0;
    along(c.path, c.s, this.tmp);
    c.x = this.tmp.x; c.y = this.tmp.y;
    along(c.path, Math.min(c.path.len, c.s + 2.5), this.tmp);
    const ax = this.tmp.x - c.x, ay = this.tmp.y - c.y;
    if (Math.hypot(ax, ay) > 0.3) c.yaw += wrapA(Math.atan2(ax, ay) - c.yaw) * Math.min(1, dt * Math.max(3, c.v * 0.9));
    // (the time sped up with the road, alone with the clock running: as many times faster; the body's needs with it, by the minute)
    if (T.warp > 1.001 && this.timed()) { const x = (T.warp - 1) * dt; this.game.days.shift += x / 3600; T.shifted += x / 60; if ((T.bodyS += x) >= 60) { this.bodyFor(T.bodyS / 60, false); T.bodyS = 0; } }
    if (!T.ending) {
      this.seat(c);
      CAM.first = false;
      // (the camera behind it, unless it was turned (the arrows, the mouse, a finger): then left alone a while)
      if (Math.abs(wrapA(CAM.yaw - T.camYaw)) > 1e-4 || CAM.turn) T.userT = T.t;
      if (T.t - T.userT > CAM_FREE) CAM.yaw += wrapA(Math.atan2(-Math.sin(c.yaw), -Math.cos(c.yaw)) - CAM.yaw) * Math.min(1, dt * (T.full ? 1.2 : 2.2));
      T.camYaw = CAM.yaw;
      if (T.warp > 1.5 && !T.told) { T.told = true; hud.toast?.(t(this.timed() ? 'coach.fast' : 'coach.fast_view', { k: Math.round(T.W) }), 'good'); }
      if (T.stuck > STUCK_S) { hud.toast?.(t('coach.blocked')); this.finish(T); return; }
      if (T.full ? left <= 0.05 && c.v <= 0.01 && T.t > 2 : T.t >= DRIVE || (left <= 0.05 && T.t > 2)) T.full ? this.arriveHere(T) : this.finish(T);
    }
  }
  // (drive) The pieces of the world it will come to, on its way AHEAD_M on: asked for now (scenes.js contentFor: what the ground
  // and what is on it are made from), so that they are ready by the time it is there
  ahead(c) {
    const w = this.world;
    if (!w?.contentFor) return;
    along(c.path, Math.min(c.path.len, c.s + AHEAD_M), this.tmp);
    try { w.contentFor(Math.floor(wrapX(this.tmp.x) / CHUNK), Math.floor(this.tmp.y / CHUNK)); } catch (e) { reportFault(e, 'Coach.ahead'); }
  }
  // What is in its way now, along it ahead (SAMPLE: the points its nose will go through, LOOK_M on and more as fast as it goes):
  // the people of every system (the neighbours, the children, the hamlets', the travellers, the other players), the animals and
  // the vehicles, by where they are drawn (a step aside counted); what is built in its way. T.block: how far along it stops for
  // them (Infinity: nothing); T.busy: anything on its way within BUSY_M (no warp). People in its way are asked to step aside, and
  // the coachman calls out
  scan(T) {
    const g = this.game, c = T.c, w = this.world, path = c.path, look = Math.min(path.len - c.s, LOOK_M + c.v * c.v / (2 * BRAKE) + (T.warp > 1.01 ? BUSY_M : 0));
    // (from its back to past its nose: who is beside it keeps off the road until it is by; only what is ahead holds it up)
    let n = 0;
    const span = look + COACH.FRONT - COACH.BACK, step = Math.max(1, span / (SAMPLES - 1));
    for (let k = 0; k < SAMPLES && k * step <= span + 1e-6; k++) {
      const o = COACH.BACK + k * step, past = c.s + o - path.len;
      along(path, c.s + o, this.tmp);
      // (past its end, on the way it last went: where its horses will stand when it pulls up there)
      if (past > 0) { this.tmp.x += this.tmp.ux * past; this.tmp.y += this.tmp.uy * past; }
      SAMPLE[n * 3] = this.tmp.x; SAMPLE[n * 3 + 1] = this.tmp.y; SAMPLE[n * 3 + 2] = o; n++;
    }
    this.sampleN = n;
    let block = Infinity, busy = false, who = null;
    const R = span + 6, me = g.player, D = c.driver;
    // (one thing at (x, y), r round: the first sample it is in; and whether it is near the way at all)
    const test = (e, x, y, r, sys = null) => {
      if (Math.abs(dxOf(x, c.x)) > R || Math.abs(y - c.y) > R) return;
      const xx = nearX(x, c.x), lim = COACH.HALF + r + EDGE, wide = lim + 2.2;
      let kw = -1;
      for (let k = 0; k < n; k++) {
        const dx = xx - SAMPLE[k * 3], dy = y - SAMPLE[k * 3 + 1], d2 = dx * dx + dy * dy;
        if (d2 >= wide * wide) continue;
        const o = SAMPLE[k * 3 + 2];
        if (o > COACH.FRONT - 0.5) busy = true;
        if (d2 < lim * lim && o > COACH.FRONT - 0.5) { const at = c.s + o - COACH.FRONT - GAP_M; if (at < block) { block = at; who = e; } this.makeWay(T, e, k, sys); return; }
        if (kw < 0) kw = k;
      }
      if (kw >= 0 && e.carStep) this.makeWay(T, e, kw, sys);   // (stepped aside already: kept there while it goes by)
    };
    for (const sys of g.systems) {
      if (sys === this) continue;
      const L = sys.entities?.(w);
      if (L) for (const e of L) if (e && e !== me && e !== D && !e.hidden && !e.coachman && !e.dead && !((e.z || 0) > 2) && Number.isFinite(e.x)) test(e, e.x + (e.vox || 0), e.y + (e.voy || 0), e instanceof Person ? 0.32 : 0.6, sys);
    }
    for (const v of g.vehicles?.list || []) {
      const P = g.vehicles.shown?.get(v.id), x = P ? P.x : v.rec?.x, y = P ? P.y : v.rec?.y;
      if (Number.isFinite(x) && Number.isFinite(y)) test(v, x, y, 1.2);
    }
    // (what is built, set or grown in its way: the next metres, as the neighbours go round it)
    for (let k = 0; k < n && SAMPLE[k * 3 + 2] < COACH.FRONT + 14; k++) {
      const o = SAMPLE[k * 3 + 2];
      if (o < COACH.FRONT) continue;
      if (this.way(SAMPLE[k * 3], SAMPLE[k * 3 + 1])) { const at = c.s + o - COACH.FRONT - GAP_M; if (at < block) { block = at; who = null; } break; }
    }
    T.block = block; T.busy = busy || block < Infinity; T.who = who;
    // (held up by somebody near: the coachman calls out)
    if (block < Infinity && block - c.s < LOOK_M && who && g.time - T.callT > CALL_S) { T.callT = g.time; this.callOut(c); }
  }
  // (scan) Somebody in its way (e, at its sample k, of system sys): asked to step off the road to the side they are on
  // (carreact.js), if they are a person who can; a wild animal takes fright at it and runs off (wildlife.js alarm, once in a
  // while). A player is not moved, nor a farm animal or a vehicle: it waits for them
  makeWay(T, e, k, sys = null) {
    const g = this.game, CR = g.carReact, c = T.c;
    if (sys && sys === g.wildlife && !e.flight && !(g.time - (e.coachT ?? -1e9) < 3)) { e.coachT = g.time; try { g.wildlife.alarm(e, c.x, c.y); } catch (err) { reportFault(err, 'Coach.makeWay'); } return; }
    if (!CR?.coachStep || !(e instanceof Person) || e.remote || e.isPlayer) return;
    // (stepped aside already: kept there while it goes by, the same step, unless its way comes round to it again)
    const S = e.carStep, ex = nearX(e.x, c.x), n = this.sampleN, lim = COACH.HALF + 0.32 + EDGE + 0.3;
    if (S && S.until > g.time && Math.hypot(S.x, S.y) > 0.1) {
      let clear = true;
      for (let i = 0; i < n && clear; i++) if ((ex + S.x - SAMPLE[i * 3]) ** 2 + (e.y + S.y - SAMPLE[i * 3 + 1]) ** 2 < (lim - 0.3) ** 2) clear = false;
      if (clear) { CR.coachStep(e, S.x, S.y, c); return; }
    }
    // (from the point of its way nearest them: to the side they are on, as far as clear of it; if that is built over or
    // still in its way (a corner it turns), the other side or further)
    let best = k, bd = Infinity;
    for (let i = 0; i < n; i++) { const d = (ex - SAMPLE[i * 3]) ** 2 + (e.y - SAMPLE[i * 3 + 1]) ** 2; if (d < bd) { bd = d; best = i; } }
    along(c.path, c.s + SAMPLE[best * 3 + 2], this.tmp);
    const { x, y, ux, uy } = this.tmp, side = (ex - x) * uy - (e.y - y) * ux, sd0 = side >= 0 ? 1 : -1;
    let ox = 0, oy = 0, found = false;
    const fits = (tx, ty) => {
      const px = ex + tx, py = e.y + ty;
      if (this.blocked(px, py, false)) return false;
      for (let i = 0; i < n; i++) if ((px - SAMPLE[i * 3]) ** 2 + (py - SAMPLE[i * 3 + 1]) ** 2 < lim * lim) return false;
      ox = tx; oy = ty; return (found = true);
    };
    for (const sd of [sd0, -sd0]) for (const more of [0, 1]) {
      const L = sd * (STEP_CLEAR + more) - side;
      if (!found && Math.abs(L) <= STEP_MOST) fits(uy * L, -ux * L);
    }
    // (where it turns about them, a corner or round a loop: any way off it, nearest first)
    for (const r of [2.5, 3.5, STEP_MOST]) for (let a = 0; a < 8 && !found; a++) { const th = Math.atan2(uy * sd0, -ux * sd0) + a * Math.PI / 4; fits(Math.cos(th) * r, Math.sin(th) * r); }
    if (!found) { const L = sd0 * STEP_CLEAR - side; ox = uy * L; oy = -ux * L; }
    CR.coachStep(e, ox, oy, c);
  }

  // The coachman's call to clear the way: his voice, a whistle, and what he says over his head
  callOut(c) {
    const g = this.game, D = c.driver, p = g.player;
    if (!D) return;
    const v = Math.max(0, 1 - Math.hypot(dxOf(c.x, p.x), c.y - p.y) / 40);
    Audio.voice?.(118, 4, v, 7); setTimeout(() => Audio.whistle?.(), 380);
    try { g.social?.say?.(D, t('coach.make_way'), { name: D.name || '', life: 2.6 }); } catch (e) { reportFault(e, 'Coach.callOut'); }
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
    if (T.to) { const c = this.coachAt(T.to); c.until = g.time + STAY; if (T.park && T.turned && !c.driving) Object.assign(c, { x: T.park.x, y: T.park.y, yaw: T.park.yaw, parked: true }); }   // (skipped on the way: there as it would have come in)
    g.teleport(x, y, true);
    this.passTime(this.minsLeft(T), false);
    if (p) { p.face = { x: dx, y: dy }; p.dir = [dx, dy]; p.faceTo?.(dx, dy); }
    if (!g.jumping) hud.fade(false);
    hud.toast?.(t('coach.arrived'), 'good');
  }
  // (a ride's timetable minutes) What is still to pass on arriving: less the drive's own time and what the warp went on by
  minsLeft(T) {
    if (T.bodyS > 0) { this.bodyFor(T.bodyS / 60, false); T.bodyS = 0; }
    return Math.max(0, (T.mins || 0) - T.t / 60 - T.shifted);
  }
  // There, driven all the way (route): the coach stands at the stop the way it came in (parkOf), and stays a while as the one
  // of that stop (its model and coachman go over to it: nothing made again before your eyes); you step down by its door
  arriveHere(T) {
    const g = this.game, p = g.player, c = T.c;
    if (T.ending) return;
    T.ending = true;
    this.trip = null;
    this.camBack(T.cam);
    const k = this.coachAt(T.to);
    if (k !== c) {
      if (c.model) { if (k.model) disposeCoach(k.model); k.model = c.model; k.driver = c.driver; c.model = null; c.driver = null; k.at3 = null; if (k.driver) Object.assign(k.driver, { id: `coach:${k.key}`, eid: `coach:${k.key}` }); }
      this.home(c);
    } else { c.driving = false; c.path = null; }
    Object.assign(k, { x: c.x, y: c.y, yaw: c.yaw, v: 0, ds: 0, parked: !!T.turned, until: g.time + STAY });
    if (p && p.pose === T.pose) { p.pose = null; p.riseUntil = performance.now() + 450; }
    const [x, y, dx, dy] = this.doorOf({ x: k.x, y: k.y, yaw: k.yaw, home: T.to.home });
    if (p) { Object.assign(p, { x: wrapX(x), y, vx: 0, vy: 0, z: 0 }); p.face = { x: dx, y: dy }; p.dir = [dx, dy]; p.faceTo?.(dx, dy); g.updatePlace?.(); }
    this.passTime(this.minsLeft(T), false);
    Audio.door?.();
    hud.toast?.(t('coach.arrived_here'), 'good');
  }
  // Out of a drive without arriving (or anything gone wrong): the camera as it was, up from the seat, the coach home
  drop() {
    const T = this.trip, p = this.game.player;
    if (!T) return;
    if (T.bodyS > 0) this.bodyFor(T.bodyS / 60, false);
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
    // (the city's waits at its own all day long)
    if (Math.hypot(dxOf(CITY.x, p.x), CITY.y - p.y) < SHOW_R + 60) { const cs = this.cityStop(); if (cs) this.coachAt(cs); else if (this.coaches.has('c')) this.remove(this.coaches.get('c')); }
    else if (this.coaches.has('c')) this.remove(this.coaches.get('c'));
    for (const c of [...this.coaches.values()]) {
      const d = Math.hypot(dxOf(c.x, p.x), c.y - p.y);
      if (!c.home && !c.stop?.city && !c.driving && !(c.until > g.time) && d > 30) { this.remove(c); continue; }
      // (one that came in the other way turns round to its stop's way once you are off and it is out of your sight)
      if (c.parked && !c.driving && c.stop && (d > 30 || (c.model && !coachSeen(c.model, g.view3d?.camera)))) { Object.assign(c, { x: c.stop.x, y: c.stop.y, yaw: c.stop.yaw, parked: false }); }
      // (the one of the stop the coach you are in drives to is not there meanwhile: it is the one that comes, arriveHere)
      if (!c.driving && (d > HIDE_R || (this.trip?.full && c !== this.trip.c && c.key === this.trip.to?.key))) { if (c.model) { disposeCoach(c.model); c.model = null; c.driver = null; } continue; }
      if (g.scene !== w) { if (c.model) c.model.visible = false; continue; }
      if (!c.model && d < SHOW_R) this.ensureModel(c);
      if (c.model) this.place(c, dt);
    }
    this.walls();
  }
  // What stands of it, for whoever walks, rides or drives (the user, 2026-12-26: one went through the coach and its horses):
  // a turned box round its body and its wheels and another round its pair, of the coaches near that are not driving (scenes.js
  // collidersNear, vehicles.js movers). One that has come where you stand is not a wall until you are out of it
  walls() {
    const w = this.world, p = this.game.player, out = (w.coachColliders ||= []);
    out.length = 0;
    for (const c of this.coaches.values()) {
      if (c.driving || !c.model || Math.hypot(dxOf(c.x, p.x), c.y - p.y) > WALL_R) { c.over = true; continue; }
      const fx = Math.sin(c.yaw), fy = Math.cos(c.yaw), x = nearX(c.x, p.x), B = BOXES.map(([z, hx, hz]) => obb(x + fx * z, c.y + fy * z, hx, hz, c.yaw));
      if (c.over && B.some(b => distTo(b, p.x, p.y) < 0.25)) continue;
      c.over = false;
      for (const b of B) out.push({ ...bounds(b), obb: b, coach: c.key });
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
    const T = this.trip;
    if (!T || T.ending) return '';
    // (the key in the player's language, or as they moved it: hud.js hint; on a touch screen, no key: the jump button gets up.
    // With the road sped up, how much: the clock goes as fast, alone; a shared game's or a stopped one's, only the view)
    // (made again only when what it says changes: not a new text each frame)
    const k = T.warp > 1.2 ? Math.round(T.warp) : 0, timed = k > 1 && this.timed(), mob = typeof document !== 'undefined' && !!document.body?.classList.contains('mobile');
    const H = (this.hintO ||= { text: '', key: '', k: -1, timed: false, mob: null });
    if (H.k !== k || H.timed !== timed || H.mob !== mob) {
      H.k = k; H.timed = timed; H.mob = mob;
      H.text = k > 1 ? t(timed ? 'coach.skip_fast' : 'coach.skip_fast_view', { k }) : t('coach.skip');
      H.key = mob ? '' : t('key.space');
    }
    return H;
  }
  // A game saved during a drive is saved where it was going, the camera as it was
  save(out) {
    const T = this.trip;
    if (!T || !out?.player) { if (this.owed > 0 && out) out.coachRide = { mins: this.owed }; return; }
    out.player.x = +wrapX(T.door[0]).toFixed(2); out.player.y = +T.door[1].toFixed(2);
    if (T.mins > 0) { const m = Math.max(0, T.mins - T.t / 60 - T.shifted); if (m >= 1) out.coachRide = { mins: Math.round(m) }; }   // (the ride's time still to pass and its hunger, owed on loading: reset, update)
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
// (drive) Is s in one of the stretches [a, b] of list, or pre m before it?
function within(list, s, pre) {
  for (let i = 0; i < list.length; i++) if (s > list[i][0] - pre && s < list[i][1]) return true;
  return false;
}
// (route) The points of a way from `from` through those of list, none more than STEP_M apart (each of list kept, and its pin;
// all of them marked road: what is softened and where the streets end, route)
function densify(list, from) {
  const out = [];
  let px = from[0], py = from[1], pin = false;
  for (const q of list) {
    const l = Math.hypot(q[0] - px, q[1] - py), n = Math.ceil(l / STEP_M);
    // (the points put in between two of a hamlet's street are of the street too: pinned, not softened)
    for (let k = 1; k < n; k++) { const r = [px + (q[0] - px) * k / n, py + (q[1] - py) * k / n]; r.road = true; r.pin = pin && !!q.pin; out.push(r); }
    q.road = true; out.push(q); px = q[0]; py = q[1]; pin = !!q.pin;
  }
  return out;
}
// (route) Its corners along the roads softened, as roads.js lineFrom does: points i0 to i1 - 1 that are not pinned (the hamlets'
// streets, a node's corner), each pulled half way to between its neighbours, three times; the streets' own points stay
function soften(pts, i0, i1) {
  for (let t = 0; t < 3; t++) {
    let px = pts[i0 - 1][0], py = pts[i0 - 1][1];
    for (let i = i0; i < i1 && i + 1 < pts.length; i++) {
      const q = pts[i], x = q[0], y = q[1];
      if (!q.pin) { q[0] = x * 0.5 + (px + pts[i + 1][0]) * 0.25; q[1] = y * 0.5 + (py + pts[i + 1][1]) * 0.25; }
      px = x; py = y;
    }
  }
}
// (detour) The eight ways from a tile, and the open list of its search: the least first
const DIR8 = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, 1, -1, -1, 1, -1, -1];
class Heap {
  constructor() { this.k = []; this.v = []; this.n = 0; }
  push(k, v) {
    let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.v[p] <= v) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; }
    this.k[i] = k; this.v[i] = v;
  }
  pop() {
    const top = this.k[0], k = this.k[--this.n], v = this.v[this.n];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.n) break;
      if (c + 1 < this.n && this.v[c + 1] < this.v[c]) c++;
      if (this.v[c] >= v) break;
      this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c;
    }
    this.k[i] = k; this.v[i] = v;
    return top;
  }
}
// A line through points [[x, y]…], as travel.js along wants it
function lineOf(pts) {
  const n = pts.length, P = new Float64Array(n * 2), at = new Float32Array(n);
  let len = 0;
  for (let i = 0; i < n; i++) { P[i * 2] = pts[i][0]; P[i * 2 + 1] = pts[i][1]; if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); at[i] = len; }
  return { pts: P, at, n, len };
}
