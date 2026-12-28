// The engine of a vehicle, made with Web Audio in the style of audio.js (ROADMAP Phase 1: "engine sound by revs"). It stands
// alone: it knows nothing of the vehicle, which gives it numbers each frame.
//   const box = new Gearbox(kind);             an automatic gearbox: speed (m/s) and throttle → gear, rpm and load
//   const eng = create({ remote, kind });      a voice: nothing is made yet (kind: ENGINES' id, drive.js SPEC engine; none: the 4x4's)
//   eng.start(d);                              the starter (d s of it: CRANK.d), and the engine catching (a flare of revs, then idle)
//   eng.crank(d);                              the starter alone, and it does not catch (a cold or battered engine's try)
//   box.step(speed, throttle, dt, reverse);    each frame…
//   eng.set(box.rpm, box.load, throttle);      …and its voice follows
//   eng.at(x, y, z);                           another player's vehicle: where it is (listen() says where you are)
//   eng.stop();                                the engine dying down; its nodes are let go right after
// A diesel four of about 2.5 litres (the first vehicle, brands.js 'offroad'): idle 800 rpm, redline 4000. Its voice: the
// crank's harmonics (one oscillator with a wave of its own: the firing orders strong, the odd ones weaker, as an uneven four
// sounds) through a lowpass that opens with load and revs and a fixed resonance of the exhaust; a sub at the firing rate; the
// diesel's clatter (noise in a band, pulsed at the firing rate); the breath of intake and exhaust (noise, with the throttle);
// and the turbo's whistle under boost. Each kind of vehicle has its own engine (ENGINES: its revs, its gearbox and the tone of its
// voice): the supermini's ('hatch') a small petrol three with a turbo, idling higher, revving to 6000, softer, with no clatter.
// Into the effects' bus (Settings' effects volume; muffled under water like the rest).
// Nothing is made before a voice is first heard (and no AudioContext of its own: Audio.start makes it, on the first key). A
// voice out of earshot, or with the sound off, lets go of its nodes after SLEEP s and makes them again when heard; stop() lets
// go of all of them. Per frame, set() only stores numbers, and touches the audio 30 times a second at most.
// ?enginesound=0: silent voices that make nothing (the gearbox and the helpers still work).
import { Audio } from './audio.js';
import { dxOf } from './world/planet.js';
import { apagada } from './opciones.js';

const OFF = apagada('enginesound');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// The engine: idle, redline, the cut-off (the governor), cylinders, and the converter's stall speed (full throttle, standing)
export const ENGINE = { idle: 800, red: 4000, cut: 4200, cyl: 4, stall: 2200 };
// The gearbox: five forward gears and reverse; the final drive times the transfer box's high range; the tyre's radius (m).
// Shift points by throttle (none → full, rpm). With these, a shift up never lands under the point of shifting down again (the
// widest step, 1st → 2nd, keeps 58 % of the revs), so it does not hunt. Times (s): a shift up, down, and none again before calm.
// dip: how far the revs sag in the middle of a shift up (share of the revs it started at)
export const GEARBOX = { ratios: [3.69, 2.13, 1.40, 1.00, 0.77], reverse: 3.53, final: 3.54 * 1.211, wheelR: 0.40,
  up: [1900, 3500], down: [1000, 1800], upTime: 0.3, downTime: 0.2, calm: 0.6, dip: 0.06 };
// The voice's tone (voiceOf): base (the wave's first harmonic over the crank's turn: 1 for a four; ½ for a three, whose firings
// are every two thirds of a turn) and wave (its harmonics' strength: the firings strong); the lowpass (cut: at rest, by load,
// revs and throttle), the body's and the sub's gains, the clatter (a diesel's knock; a petrol's faint tick), the breath, the
// turbo's whistle, and the exhaust's resonance (res: Hz, dB)
const TONES = {
  diesel: { base: 1, wave: h => (h === 1 ? 0.25 : h % 2 ? 0.35 / Math.pow(h, 0.9) : 1 / Math.pow(h / 2, 0.8)), cut: [220, 900, 600, 250], body: [0.16, 0.12, 0.06], sub: [0.1, 0.08],
    clat: [0.05, 0.05], clatF: [1500, 500], breath: [0.012, 0.05], breathF: [250, 500, 400], turbo: 0.004, turboF: [1900, 2600], res: [160, 6], flare: 1450 },
  petrol3: { base: 0.5, wave: h => (h % 3 ? 0.22 / Math.pow(h, 0.9) : 1 / Math.pow(h / 3, 0.85)), cut: [520, 1300, 1700, 450], body: [0.11, 0.08, 0.05], sub: [0.05, 0.04],
    clat: [0.006, 0.004], clatF: [2800, 1600], breath: [0.01, 0.042], breathF: [420, 700, 900], turbo: 0.003, turboF: [2600, 3400], res: [240, 4], flare: 1800 },
  // (a six: its firings three a turn, smooth and full; a V8 of a flat crank: four a turn, hard and bright, a rasp over it as it opens)
  six: { base: 1, wave: h => (h % 3 ? 0.16 / Math.pow(h, 0.8) : 1 / Math.pow(h / 3, 0.7)), cut: [420, 1500, 2600, 700], body: [0.12, 0.09, 0.07], sub: [0.08, 0.07],
    clat: [0.003, 0.003], clatF: [3000, 1800], breath: [0.01, 0.05], breathF: [380, 900, 1300], turbo: 0, turboF: [2600, 3400], res: [190, 6], flare: 2300 },
  v8: { base: 1, wave: h => (h % 4 ? (h % 2 ? 0.1 : 0.3) / Math.pow(h, 0.7) : 1 / Math.pow(h / 4, 0.55)), cut: [480, 1900, 3400, 900], body: [0.13, 0.1, 0.08], sub: [0.09, 0.09],
    clat: [0.004, 0.005], clatF: [2600, 2200], breath: [0.012, 0.06], breathF: [420, 1100, 1700], turbo: 0, turboF: [2600, 3400], res: [230, 7], flare: 2800 },
};
// Each kind's engine (drive.js SPEC engine names it; none: the 4x4's): its revs (as ENGINE), its gearbox (as GEARBOX) and tone
export const ENGINES = {
  offroad: { engine: ENGINE, box: GEARBOX, tone: 'diesel' },
  // a 1.2 litre petrol three with a turbo, 75 kW: idle 900, redline 6000
  hatch: { engine: { idle: 900, red: 6000, cut: 6300, cyl: 3, stall: 2600 }, tone: 'petrol3',
    box: { ratios: [3.42, 1.95, 1.28, 0.97, 0.76], reverse: 3.33, final: 4.07, wheelR: 0.31, up: [2000, 5600], down: [1200, 3000], upTime: 0.25, downTime: 0.18, calm: 0.5, dip: 0.05 } },
  // the coupé's, a four litre six, revving to 7200; the supercar's, a V8 to 8400: quick gearboxes of six and seven gears
  coupe: { engine: { idle: 800, red: 7200, cut: 7500, cyl: 6, stall: 2700 }, tone: 'six',
    box: { ratios: [3.4, 2.05, 1.5, 1.18, 0.96, 0.8], reverse: 3.2, final: 3.9, wheelR: 0.345, up: [2400, 6900], down: [1300, 3600], upTime: 0.14, downTime: 0.12, calm: 0.4, dip: 0.05 } },
  supercar: { engine: { idle: 900, red: 8400, cut: 8700, cyl: 8, stall: 3000 }, tone: 'v8',
    box: { ratios: [3.2, 2.1, 1.55, 1.22, 1, 0.84, 0.7], reverse: 3, final: 4.1, wheelR: 0.345, up: [2600, 8100], down: [1400, 4200], upTime: 0.09, downTime: 0.1, calm: 0.35, dip: 0.04 } },
};
for (const P of Object.values(ENGINES)) { P.T = TONES[P.tone]; P.rpmPerMs = P.box.final * 60 / (2 * Math.PI * P.box.wheelR); }   // (rpm per m/s with a ratio of 1)
export const engineOf = kind => ENGINES[kind] || ENGINES.offroad;
const ratioOf = (g, P) => (g < 0 ? P.box.reverse : P.box.ratios[clamp(g | 0, 1, P.box.ratios.length) - 1]);

// ---- The gearbox (pure helpers, and the box; kind: ENGINES' id, none the 4x4's) ----
// The revs the wheels would give in a gear at a speed (m/s), with nothing slipping
export const wheelRpm = (speed, gear, kind) => { const P = engineOf(kind); return Math.abs(speed) * ratioOf(gear, P) * P.rpmPerMs; };
// …and the speed (m/s) a gear gives at some revs: the top of each gear is speedAt(ENGINE.red, g)
export const speedAt = (rpm, gear, kind) => { const P = engineOf(kind); return rpm / (ratioOf(gear, P) * P.rpmPerMs); };
// The engine's revs in a gear: the wheels' ones, but the torque converter lets it run above them at low speed: standing, idle
// with the throttle up and the stall speed with it down; as the wheels catch up the two blend (a soft maximum, so the revs never
// fall while it gathers speed) and it is the wheels' alone well above it. Never over the cut-off
export function rpmFor(speed, gear, throttle = 0, kind) {
  const w = wheelRpm(speed, gear, kind), E = engineOf(kind).engine, s = E.idle + clamp(+throttle || 0, 0, 1) * (E.stall - E.idle);
  return Math.min(E.cut, Math.pow(w ** 6 + s ** 6, 1 / 6));
}
// The gear an automatic would want now: one step at a time, up over the shift point of this throttle (or the redline), down
// under the point of shifting down (full throttle: the kick-down)
export function gearFor(speed, throttle, gear, kind) {
  const P = engineOf(kind), X = P.box, n = X.ratios.length, g = clamp(gear | 0, 1, n), th = clamp(throttle, 0, 1), w = wheelRpm(speed, g, kind);
  const up = X.up[0] + (X.up[1] - X.up[0]) * th, down = X.down[0] + (X.down[1] - X.down[0]) * th;
  if (g < n && (w > up || w > P.engine.red)) return g + 1;
  if (g > 1 && w < down) return g - 1;
  return g;
}
// What a gear is called on the dashboard: R, N, 1…7
export const gearLabel = g => (g < 0 ? 'R' : g === 0 ? 'N' : String(g));

// An automatic gearbox: step() each frame with the speed (m/s; its sign does not matter, reverse says the way), the throttle
// (0..1) and dt. It gives gear, rpm, load (0..1: what the engine is pulling, the throttle but cut in a shift up, while the next
// gear takes up, and half there in a shift down) and shifting (1 up, -1 down, 0 none)
export class Gearbox {
  constructor(kind) { this.kind = kind; this.P = engineOf(kind); this.gear = 1; this.rpm = this.P.engine.idle; this.load = 0; this.shifting = 0; this.shiftT = 0; this.shiftD = 1; this.from = this.rpm; this.calm = 0; }
  step(speed, throttle = 0, dt = 1 / 60, reverse = false) {
    const th = clamp(+throttle || 0, 0, 1), v = Math.abs(+speed || 0), X = this.P.box, k = this.kind;
    this.calm = Math.max(0, this.calm - dt);
    const want = reverse ? -1 : this.gear < 1 ? 1 : this.calm > 0 || this.shiftT > 0 ? this.gear : gearFor(v, th, this.gear, k);
    if (want !== this.gear) {
      const up = want > this.gear && this.gear > 0;
      this.from = this.rpm; this.shifting = up ? 1 : -1; this.gear = want; this.calm = X.calm;
      this.shiftD = this.shiftT = up ? X.upTime : X.downTime;
    }
    const to = rpmFor(v, this.gear, th, k);
    if (this.shiftT > 0) {
      this.shiftT = Math.max(0, this.shiftT - dt);
      const s = 1 - this.shiftT / this.shiftD, e = s * s * (3 - 2 * s);
      this.rpm = this.from + (to - this.from) * e - (this.shifting > 0 ? X.dip * this.from * Math.sin(Math.PI * s) : 0);
      this.load = th * (this.shifting > 0 ? 0.2 : 0.6);
      if (!this.shiftT) this.shifting = 0;
    } else { this.rpm = to; this.load = th; }
    this.rpm = Math.max(this.P.engine.idle * 0.9, this.rpm);
    return this;
  }
  get label() { return gearLabel(this.gear); }
}

// ---- The voice ----
// What the voice is at some revs, load and throttle (pure: the test prints it). f0: the wave's first harmonic (Hz: the crank's
// turn, or half of it for a three), fire: the firing rate (two per turn in a four, one and a half in a three); cut: the lowpass
// over the body; the gains of each part and the frequencies of the clatter's band, the breath's lowpass and the turbo's whistle
export function voiceOf(rpm, load = 0, throttle = 0, kind) {
  const P = engineOf(kind), E = P.engine, T = P.T;
  const r = Math.max(0, +rpm || 0), n = clamp((r - E.idle) / (E.red - E.idle), 0, 1.2), L = clamp(+load || 0, 0, 1), th = clamp(+throttle || 0, 0, 1), f0 = r / 60, n1 = Math.min(1, n);
  return {
    f0: f0 * T.base, fire: f0 * E.cyl / 2,
    cut: T.cut[0] + T.cut[1] * L + T.cut[2] * n + T.cut[3] * th, body: T.body[0] + T.body[1] * L + T.body[2] * n, sub: T.sub[0] + T.sub[1] * L,
    clat: T.clat[0] + T.clat[1] * L * (1 - 0.5 * n1), clatF: T.clatF[0] + T.clatF[1] * n,   // (a diesel knocks most low down, pulling)
    breath: T.breath[0] + T.breath[1] * th * (0.4 + n), breathF: T.breathF[0] + T.breathF[1] * th + T.breathF[2] * n,
    turbo: T.turbo * L * n1 * n1, turboF: T.turboF[0] + T.turboF[1] * Math.pow(n1, 1.5) * (0.5 + 0.5 * L),
  };
}
// How another's engine is heard at d metres: whole within ref, then falling as 1/d (the inverse model of a PannerNode, rolloff
// roll), faded out over the last fade metres to nothing at far. air: the lowpass of the distance (the air takes the highs)
export const HEAR = { ref: 4, roll: 1, far: 90, fade: 20, air: 18000, airK: 12 };
export function hearing(d) {
  if (!(d < HEAR.far)) return 0;
  return (d <= HEAR.ref ? 1 : HEAR.ref / (HEAR.ref + HEAR.roll * (d - HEAR.ref))) * Math.min(1, (HEAR.far - d) / HEAR.fade);
}
export const airOf = d => HEAR.air / (1 + Math.max(0, d) / HEAR.airK);
// Where you hear from: the vehicle step calls it each frame while another's engine runs (the player, and CAM.yaw as
// wildlife.js panOf does: right of the view pans right)
const ear = { x: 0, y: 0, z: 0, yaw: 0 };
export function listen(x, y, z = 0, yaw = 0) { ear.x = x; ear.y = y; ear.z = z; ear.yaw = yaw; }

const VOL = 0.7;          // the whole voice, into the effects' bus
const STEP = 1 / 30;      // s: set() touches the audio at most this often
const TAU = 0.04;         // s: how fast its parameters follow
const SLEEP = 2;          // s out of earshot (or with the sound off) before its nodes are let go
export const CRANK = { d: 0.85, rate: 6.5, settle: 1.3 };   // the starter: how long, compressions a second; the catch (its flare: TONES)
// (live voices and their nodes now; how many times made and let go; one-shot nodes of starts and stops)
const stats = { voices: 0, nodes: 0, built: 0, released: 0, shots: 0, cranks: 0 };
export const engineStats = () => ({ ...stats });
// One wave and one second of noise per AudioContext, made the first time a voice is (the crank's orders: 2, 4, 6… are the
// firings of a four and carry it; the odd ones, its unevenness, rougher at the bottom)
// (each tone its wave: TONES' wave)
const waves = new WeakMap(), noises = new WeakMap();
function waveOf(ac, tone = 'diesel') {
  let m = waves.get(ac);
  if (!m) waves.set(ac, (m = new Map()));
  let w = m.get(tone);
  if (w) return w;
  const N = 48, re = new Float32Array(N + 1), im = new Float32Array(N + 1), f = TONES[tone].wave;
  for (let h = 1; h <= N; h++) im[h] = f(h);
  m.set(tone, (w = ac.createPeriodicWave(re, im)));
  return w;
}
function noiseOf(ac) {
  let b = noises.get(ac);
  if (b) return b;
  b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  noises.set(ac, b);
  return b;
}
const wall = () => performance.now() / 1000;
const CAB_LP = 0.45, CAB_VOL = 0.3;   // (the cabin shut: the lowpass this much lower, the voice this much quieter)
const follow = (p, v, t, tau = TAU) => p.setTargetAtTime(v, t, tau);

class EngineVoice {
  constructor(o = {}) {
    this.remote = !!o.remote; this.ctx = o.ctx || null; this.out = o.out || null; this.kind = o.kind; this.P = engineOf(o.kind);
    this.n = null; this.on = false; this.dying = 0; this.until = 0; this.sent = -1; this.quiet = 0;
    this.rpm = this.P.engine.idle; this.load = 0; this.th = 0; this.pos = null; this.k = this.remote ? 0 : 1; this.pan = 0; this.d = 0;
    this.cab = 0;   // (heard from inside the cabin, 0..1: carcabin.js)
  }
  get ac() { return this.ctx || Audio.ctx; }
  get bus() { return this.out || Audio.sfxBus; }
  get live() { return !!this.n; }
  // The starter (d s of it) and the engine catching. Without audio yet, or out of earshot, it just runs
  start(d = CRANK.d) {
    if (OFF) return this;
    this.on = true; this.dying = 0; this.sent = -1;
    const ac = this.ac;
    if (!ac) return this;
    if (this.remote) this.hear();
    if (!this.audible() || (!this.n && !this.build())) return this;
    const N = this.n, t = ac.currentTime, tc = t + d, f = rpm => rpm / 60, P = this.P, fire = P.engine.cyl / 2;
    crank(ac, N.post, t, d);
    // (silent while it cranks; it catches low, flares and settles to idle: set() leaves it alone until then)
    for (const [p, k] of [[N.osc.frequency, P.T.base], [N.sub.frequency, fire], [N.am.frequency, fire]]) {
      p.cancelScheduledValues(t); p.setValueAtTime(f(500) * k, t); p.setValueAtTime(f(500) * k, tc);
      p.linearRampToValueAtTime(f(P.T.flare) * k, tc + 0.25); p.setTargetAtTime(f(P.engine.idle) * k, tc + 0.3, 0.35);
    }
    const g = N.mix.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(0, t); g.setValueAtTime(0, tc - 0.02); g.linearRampToValueAtTime(1, tc + 0.08);
    this.until = t + d + CRANK.settle;   // (on the audio's clock)
    return this;
  }
  // The starter alone for d s, and the engine does not catch: silent under it, and not running (stop() lets its nodes go)
  crank(d = CRANK.d) {
    if (OFF) return this;
    const ac = this.ac;
    if (!ac) return this;
    if (this.remote) this.hear();
    if (!this.audible() || (!this.n && !this.build())) return this;
    const N = this.n, t = ac.currentTime, g = N.mix.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(0, t);
    crank(ac, N.post, t, d);
    stats.cranks++;
    return this;
  }
  // Each frame: the revs, the load (0..1) and the throttle (0..1). Running from then on (a voice heard already going needs no start)
  set(rpm, load = 0, throttle = 0) {
    if (OFF) return this;
    this.rpm = +rpm || 0; this.load = +load || 0; this.th = +throttle || 0;
    if (!this.on) { if (this.dying) this.revive(); this.on = true; this.dying = 0; }
    this.apply();
    return this;
  }
  // Heard from inside its cabin (carcabin.js): 0 not at all … 1 every window shut, from the seat: lower (its lowpass closes CAB_LP)
  // and quieter (CAB_VOL); the next apply() takes it
  cabin(k) { k = clamp(+k || 0, 0, 1); if (k !== this.cab) { this.cab = k; this.sent = -1; } return this; }
  // Where another's vehicle is (game coordinates: x, y on the ground, z up)
  at(x, y, z = 0) { this.pos = [+x || 0, +y || 0, +z || 0]; return this; }
  // The engine stopping: the revs fall, it shudders on its mounts and is still; its nodes go after. { now: true }: at once, silent
  stop(o = {}) {
    this.on = false;
    const N = this.n, ac = this.ac;
    if (!N || o.now || !ac || this.k <= 0) { this.release(); return this; }
    const t = ac.currentTime, tok = ++this.dying;
    for (const p of [N.osc.frequency, N.sub.frequency, N.am.frequency]) { const v = Math.max(1, p.value); p.cancelScheduledValues(t); p.setValueAtTime(v, t); p.exponentialRampToValueAtTime(v * 0.3, t + 0.5); }
    const g = N.mix.gain;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.setTargetAtTime(0, t + 0.15, 0.12);
    clunk(ac, N.post, t + 0.45);
    setTimeout(() => { if (this.dying === tok && !this.on) this.release(); }, 900);
    return this;
  }
  // (set() again within the stop's fall, with no start(): the stop's ramps cancelled where they are, or the pitch would still
  // drop once at their end before set() brought it back)
  revive() {
    const N = this.n, ac = this.ac;
    if (!N || !ac) return;
    const t = ac.currentTime;
    for (const p of [N.osc.frequency, N.sub.frequency, N.am.frequency, N.mix.gain]) { const v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); }
  }
  // Whether it can be heard now (another's: in earshot; any: with the sound on, unless it plays into a context of its own)
  audible() { return this.k > 0 && (!!this.ctx || Audio.on); }
  hear() {
    if (!this.pos) { this.k = 0; return; }
    const [x, y, z] = this.pos, dx = dxOf(x, ear.x), dy = y - ear.y, d = Math.hypot(dx, dy, z - ear.z), l = Math.hypot(dx, dy) || 1;
    this.d = d; this.k = hearing(d) * (Audio.indoors ? 0.45 : 1);
    this.pan = clamp((dx * Math.cos(ear.yaw) - dy * Math.sin(ear.yaw)) / l, -1, 1) * Math.min(1, d / 3);   // (right by you, in the middle)
  }
  apply() {
    const ac = this.ac, now = wall();
    if (!ac || !this.on || now - this.sent < STEP) return;
    this.sent = now;
    if (this.remote) this.hear();
    // (out of earshot at once, a jump: faded to silence now, so its nodes are not cut off loud SLEEP s later)
    if (!this.audible()) { if (this.n && !this.quiet) follow(this.n.dist.gain, 0, ac.currentTime, 0.08); if (!this.quiet) this.quiet = now; else if (this.n && now - this.quiet > SLEEP) this.release(); return; }
    this.quiet = 0;
    if (!this.n && !this.build()) return;
    const N = this.n, t = ac.currentTime;
    follow(N.dist.gain, VOL * this.k * (1 - CAB_VOL * this.cab), t, 0.08);
    if (this.remote) { follow(N.air.frequency, airOf(this.d), t, 0.1); N.pan && follow(N.pan.pan, this.pan, t, 0.08); }
    if (t < this.until) return;   // (the start's flare plays on its own)
    const v = voiceOf(this.rpm, this.load, this.th, this.kind);
    follow(N.osc.frequency, v.f0, t, 0.03); follow(N.sub.frequency, v.fire, t, 0.03); follow(N.am.frequency, v.fire, t, 0.03);
    follow(N.lp.frequency, v.cut * (1 - CAB_LP * this.cab), t); follow(N.bodyG.gain, v.body, t); follow(N.subG.gain, v.sub, t);
    follow(N.bp.frequency, v.clatF, t); follow(N.clatG.gain, v.clat * 0.55, t); follow(N.amG.gain, v.clat * 0.45, t);
    follow(N.blp.frequency, v.breathF, t); follow(N.breathG.gain, v.breath, t);
    follow(N.turbo.frequency, v.turboF, t, 0.15); follow(N.turboG.gain, v.turbo, t, 0.15);
    follow(N.mix.gain, 1, t, 0.05);
  }
  // The nodes, made once heard: body (wave → lowpass → exhaust resonance), sub, clatter (noise → band, its gain pulsed by a
  // square at the firing rate), breath (the same noise → lowpass), turbo; all into mix → post → [air → pan] → dist → bus
  build() {
    const ac = this.ac, bus = this.bus;
    if (!ac || !bus) return false;
    const v = voiceOf(this.rpm, this.load, this.th, this.kind), t = ac.currentTime;
    const osc = (type, f) => { const o = ac.createOscillator(); if (type === 'wave') o.setPeriodicWave(waveOf(ac, this.P.tone)); else o.type = type; o.frequency.value = f; return o; };
    const gain = g => { const x = ac.createGain(); x.gain.value = g; return x; };
    const filt = (type, f, q) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
    const N = {
      osc: osc('wave', v.f0), sub: osc('sine', v.fire), am: osc('square', v.fire), turbo: osc('sine', v.turboF), noise: ac.createBufferSource(),
      lp: filt('lowpass', v.cut, 0.9), res: filt('peaking', 160, 1.1), bp: filt('bandpass', v.clatF, 0.9), blp: filt('lowpass', v.breathF, 0.7),
      bodyG: gain(v.body), subG: gain(v.sub), clatG: gain(v.clat * 0.55), amG: gain(v.clat * 0.45), breathG: gain(v.breath), turboG: gain(v.turbo),
      mix: gain(1), post: gain(1), dist: gain(0),
    };
    N.res.frequency.value = this.P.T.res[0]; N.res.gain.value = this.P.T.res[1];
    N.noise.buffer = noiseOf(ac); N.noise.loop = true;
    N.osc.connect(N.lp).connect(N.res).connect(N.bodyG).connect(N.mix);
    N.sub.connect(N.subG).connect(N.mix);
    N.noise.connect(N.bp).connect(N.clatG).connect(N.mix); N.am.connect(N.amG).connect(N.clatG.gain);
    N.noise.connect(N.blp).connect(N.breathG).connect(N.mix);
    N.turbo.connect(N.turboG).connect(N.mix);
    N.mix.connect(N.post);
    if (this.remote) {
      N.air = filt('lowpass', airOf(this.d), 0.7);
      N.pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
      if (N.pan) { N.pan.pan.value = this.pan; N.post.connect(N.air).connect(N.pan).connect(N.dist); } else N.post.connect(N.air).connect(N.dist);
    } else N.post.connect(N.dist);
    N.dist.connect(bus);
    follow(N.dist.gain, VOL * this.k, t, 0.08);   // (from silence: no click)
    for (const s of [N.osc, N.sub, N.am, N.turbo]) s.start(t);
    N.noise.start(t, Math.random() * 0.9);
    N.count = Object.values(N).filter(Boolean).length;
    this.n = N;
    stats.voices++; stats.nodes += N.count; stats.built++;
    return true;
  }
  // Let go of every node (they stop, are cut off and left to the collector)
  release() {
    const N = this.n;
    if (!N) return;
    this.n = null; this.until = 0;
    for (const s of [N.osc, N.sub, N.am, N.turbo, N.noise]) { try { s.stop(); } catch { /* (not started) */ } }
    for (const k in N) { if (k !== 'count' && N[k]) try { N[k].disconnect(); } catch { /* (already) */ } }
    stats.voices--; stats.nodes -= N.count; stats.released++;
  }
}

// The starter: the motor's whine near 190 Hz, slowed at each compression, and a low knock per compression under it
function crank(ac, out, t, d = CRANK.d) {
  const o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(195, t + 0.25);
  f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.1;
  lfo.frequency.value = CRANK.rate; lg.gain.value = 22; lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.05); g.gain.setValueAtTime(0.05, t + d - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.05);
  o.connect(f).connect(g).connect(out);
  for (const x of [o, lfo]) { x.start(t); x.stop(t + d + 0.1); }
  stats.shots += 5;
  for (let s = t + 0.08; s < t + d; s += 1 / CRANK.rate) thump(ac, out, s, 260, 0.09, 0.16, 70);
}
// The engine stopping: it rocks once on its mounts (a dull knock), with a rattle of the body
function clunk(ac, out, t) { thump(ac, out, t, 180, 0.22, 0.3, 55); thump(ac, out, t + 0.06, 900, 0.05, 0.05, 0); }
// A knock at t: noise through a lowpass at f (dur s, gain v) and a low sine under it (hz, none if 0)
function thump(ac, out, t, f, dur, v, hz) {
  const src = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noiseOf(ac); lp.type = 'lowpass'; lp.frequency.value = f;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(lp).connect(g).connect(out); src.start(t, Math.random() * 0.8, dur + 0.05);
  stats.shots += 3;
  if (!hz) return;
  const o = ac.createOscillator(), og = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz * 0.6, t + dur);
  og.gain.setValueAtTime(v * 0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(og).connect(out); o.start(t); o.stop(t + dur + 0.02);
  stats.shots += 2;
}

// A voice for an engine: { remote } for another player's (heard by distance and side: at(), listen()); { ctx, out } play into
// another context and node (the test renders it offline). Nothing is made until it is heard
export const create = (o = {}) => new EngineVoice(o);

// ---- The horn (PLAN-coche-interior T4): two tones a minor third apart (a car's pair of horns), square waves through a band
// that gives them their bray. on() while it sounds (each frame: it fades in once), stop() lets it fade and go. Another's is
// heard by distance and side as an engine is (at(), listen()), farther (HORN_FAR_K: a horn carries). Nothing is made while
// the sound is off or it is out of earshot.
const HORN_F = [415, 495], HORN_VOL = 0.22, HORN_FAR_K = 0.6;
class HornVoice {
  constructor(o = {}) { this.remote = !!o.remote; this.ctx = o.ctx || null; this.out = o.out || null; this.n = null; this.pos = null; this.k = this.remote ? 0 : 1; this.pan = 0; this.d = 0; this.sent = -1; }
  get ac() { return this.ctx || Audio.ctx; }
  get bus() { return this.out || Audio.sfxBus; }
  at(x, y, z = 0) { this.pos = [+x || 0, +y || 0, +z || 0]; return this; }
  hear() {
    if (!this.remote) return;
    if (!this.pos) { this.k = 0; return; }
    const [x, y, z] = this.pos, dx = dxOf(x, ear.x), dy = y - ear.y, d = Math.hypot(dx, dy, z - ear.z), l = Math.hypot(dx, dy) || 1;
    this.d = d; this.k = hearing(d * HORN_FAR_K) * (Audio.indoors ? 0.45 : 1);
    this.pan = clamp((dx * Math.cos(ear.yaw) - dy * Math.sin(ear.yaw)) / l, -1, 1) * Math.min(1, d / 3);
  }
  on() {
    if (OFF) return this;
    const ac = this.ac, now = wall();
    if (!ac || now - this.sent < STEP) return this;
    this.sent = now;
    this.hear();
    const live = this.k > 0 && (!!this.ctx || Audio.on);
    if (!live) { if (this.n) this.stop(); return this; }
    if (!this.n) this.build();
    const N = this.n, t = ac.currentTime;
    follow(N.g.gain, HORN_VOL * this.k, t, 0.012);
    if (N.air) follow(N.air.frequency, airOf(this.d * HORN_FAR_K), t, 0.1);
    if (N.pan) follow(N.pan.pan, this.pan, t, 0.08);
    return this;
  }
  build() {
    const ac = this.ac, t = ac.currentTime, N = { o: HORN_F.map(f => { const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = f; return o; }) };
    N.bp = ac.createBiquadFilter(); N.bp.type = 'bandpass'; N.bp.frequency.value = 1100; N.bp.Q.value = 0.8;
    N.g = ac.createGain(); N.g.gain.value = 0;
    for (const o of N.o) o.connect(N.bp);
    let tail = N.bp.connect(N.g);
    if (this.remote) { N.air = ac.createBiquadFilter(); N.air.type = 'lowpass'; N.air.frequency.value = airOf(this.d); tail = tail.connect(N.air); if (ac.createStereoPanner) { N.pan = ac.createStereoPanner(); N.pan.pan.value = this.pan; tail = tail.connect(N.pan); } }
    tail.connect(this.bus);
    for (const o of N.o) o.start(t);
    this.n = N;
    stats.voices++; stats.built++;
  }
  // (it fades out in some 40 ms and its nodes go after it)
  stop() {
    const N = this.n, ac = this.ac;
    this.n = null; this.sent = -1;
    if (!N || !ac) return this;
    const t = ac.currentTime;
    N.g.gain.cancelScheduledValues(t); N.g.gain.setValueAtTime(N.g.gain.value, t); N.g.gain.setTargetAtTime(0, t, 0.015);
    for (const o of N.o) o.stop(t + 0.12);
    setTimeout(() => { for (const k of ['g', 'bp', 'air', 'pan']) try { N[k]?.disconnect(); } catch { /* (already) */ } for (const o of N.o) try { o.disconnect(); } catch { /* (already) */ } }, 200);
    stats.voices--; stats.released++;
    return this;
  }
}
export const horn = (o = {}) => new HornVoice(o);
// ---- A police car's siren (police.js): two tones by turns, a fourth apart, heard as the horn is
class SirenVoice extends HornVoice {
  on() { super.on(); const N = this.n; if (N) { const t = this.ac.currentTime, hi = wall() % 1.1 < 0.55; if (N.hi !== hi) { N.hi = hi; N.o.forEach((o, i) => o.frequency.setTargetAtTime((hi ? 585 : 440) * (i ? 1.006 : 1), t, 0.012)); } } return this; }
  build() { super.build(); const N = this.n; for (const o of N.o) o.type = 'sawtooth'; N.bp.frequency.value = 1000; N.bp.Q.value = 0.6; }
}
export const siren = (o = {}) => new SirenVoice(o);
