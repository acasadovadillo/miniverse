// The car radio's talk station (ROADMAP FASE 6 «Radio en vehículos», ?radio=0: none, the four music stations as before:
// carradio.js). Under a quiet bed (musicscore.js radio_talk, played by the band as any station) two hosts talk: murmured
// syllables (no words, as Audio.voice), and between them the station's chime, the time signal (pips and the hour), the
// weather jingle (and the sky over the car) and a short piece of village news. All WebAudio made here, through the radio's
// band (RADIO_BAND) into the music's bus: at the music's volume, nothing downloaded.
// Heard as the station's music is (musicstate.js bandOf on the car's venue): whole inside, quieter and duller from outside
// (the glass's lowpass), nothing beyond its reach; so a player near a car with it on hears the talk too, fading with distance.
// What is said shows in the feed only to whoever sits in that car (a line each time, weather or news, not every phrase).
// Cost: nothing with no talk station heard; a few short-lived nodes per syllable while one is.
import { Audio } from './audio.js';
import { bandOf } from './musicstate.js';
import { t, tList } from './i18n.js';
import { hud } from './ui/hud.js';

export const TALK_BAND = [320, 3400];     // (Hz: the radio's highpass and lowpass, as music.js RADIO_BAND)
export const TALK_GAIN = 0.9;             // (the voices' level inside, over the bed)
export const HOSTS = [118, 205];          // (the two hosts' pitch, Hz: a man's and a woman's)
// What follows what, round and round (each segment a few seconds; a gap of TALK_GAP s between them)
export const PROGRAM = ['ident', 'talk', 'time', 'talk', 'weather', 'talk', 'ident', 'talk', 'news', 'talk'];
export const TALK_GAP = [0.6, 1.6];
// The sky's id (time.js WEATHER) → the forecast's kind (radio.talk.weather.<kind>)
const SKY = { sol: 'fair', nubes: 'cloudy', lluvia: 'wet', aguanieve: 'wet', tormenta: 'storm', granizo: 'storm', niebla: 'fog', nieve: 'snow', ventisca: 'snow' };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const hhmm = h => { const m = Math.round((((h % 24) + 24) % 24) * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

export class TalkShow {
  constructor(game, name) {
    this.game = game; this.name = name;   // (name(): the station's name, for the feed)
    this.C = null;          // (the chain, made the first time it is heard: { ac, input, hp, lp, out, noise })
    this.level = 0;         // (how much is heard now, 0..1)
    this.at = 0;            // (the AudioContext time the next segment may start)
    this.i = 0;             // (where in PROGRAM)
    this.seed = (Math.random() * 233280) | 0;
    this.host = 0;
  }
  rnd() { this.seed = (this.seed * 9301 + 49297) % 233280; return this.seed / 233280; }
  chain() {
    if (this.C) return this.C;
    const ac = Audio.ctx, bus = Audio.musicBus;
    if (!ac || !bus) return null;
    const input = ac.createGain(), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), out = ac.createGain();
    hp.type = 'highpass'; hp.frequency.value = TALK_BAND[0]; lp.type = 'lowpass'; lp.frequency.value = TALK_BAND[1]; out.gain.value = 0;
    input.connect(hp).connect(lp).connect(out).connect(bus);
    const noise = ac.createBuffer(1, ac.sampleRate >> 1, ac.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (this.C = { ac, input, hp, lp, out, noise });
  }
  // Each step: spec the venue of the loudest car with the talk station on (or null); inside: this player sits in it
  update(spec, inside) {
    const g = this.game, level = spec && g.player && g.scene === g.world ? bandOf(g, spec, g.player) : 0;
    if (!(level > 0.01) && !(this.level > 0)) return;
    const C = this.chain();
    if (!C) return;
    const now = C.ac.currentTime;
    if (Math.abs(level - this.level) > 0.004 || (level <= 0.01 && this.level > 0)) {
      const v = level > 0.01 ? level : 0;
      C.out.gain.setTargetAtTime(v * TALK_GAIN, now, 0.12);
      C.lp.frequency.setTargetAtTime(v >= 0.99 ? TALK_BAND[1] : Math.min(TALK_BAND[1], spec?.lp || 900), now, 0.12);
      this.level = v;
    }
    if (!(this.level > 0) || now < this.at) return;
    const what = PROGRAM[this.i++ % PROGRAM.length], t0 = now + 0.05, station = inside ? this.name() : '';
    let d = 0;
    if (what === 'ident') d = this.chime(t0, [76, 81, 85, 88], 0.2, 'sine');
    else if (what === 'time') { d = this.pips(t0); d += this.talk(t0 + d + 0.2, 1); if (inside) this.say(t('radio.talk.time', { name: station, time: hhmm(g.days?.localHour ?? 12) })); }
    else if (what === 'weather') { d = this.chime(t0, [67, 71, 74, 79, 83], 0.12, 'triangle'); d += this.talk(t0 + d + 0.25, 2); if (inside) this.say(t('radio.talk.weather.' + (SKY[g.days?.weatherHere] || 'fair'), { name: station })); }
    else if (what === 'news') { d = this.chime(t0, [64, 64, 71, 69], 0.16, 'square'); d += this.talk(t0 + d + 0.25, 3); if (inside) { const L = tList('radio.talk.news'); if (L.length) this.say(t('radio.talk.news_line', { name: station, line: L[Math.floor(this.rnd() * L.length)] })); } }
    else d = this.talk(t0, 3 + Math.floor(this.rnd() * 3));
    this.at = t0 + d + TALK_GAP[0] + this.rnd() * (TALK_GAP[1] - TALK_GAP[0]);
  }
  say(text) { hud.toast(text); }
  // A jingle of bell-like notes (midi), each len s: its length (s)
  chime(t0, notes, len, type) {
    const { ac, input } = this.C;
    for (let i = 0; i < notes.length; i++) {
      const t = t0 + i * len, o = ac.createOscillator(), g = ac.createGain(), last = i === notes.length - 1, d = last ? len * 4 : len * 1.6;
      o.type = type; o.frequency.value = hz(notes[i]);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(type === 'square' ? 0.05 : 0.12, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(input); o.start(t); o.stop(t + d + 0.02);
    }
    return len * (notes.length - 1) + len * 4;
  }
  // The time signal: three short pips and a long one
  pips(t0) {
    const { ac, input } = this.C;
    for (let i = 0; i < 4; i++) {
      const t = t0 + i * 0.7, d = i === 3 ? 0.55 : 0.1, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = 1000;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.008); g.gain.setValueAtTime(0.09, t + d - 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(input); o.start(t); o.stop(t + d + 0.02);
    }
    return 2.1 + 0.55;
  }
  // A host talking: phrases of murmured syllables, now and then the other host answering. Its length (s)
  talk(t0, phrases) {
    let t = t0;
    for (let p = 0; p < phrases; p++) {
      if (p > 0 && this.rnd() < 0.4) this.host = 1 - this.host;
      const f0 = HOSTS[this.host] * (0.96 + this.rnd() * 0.08), n = 5 + Math.floor(this.rnd() * 9);
      for (let i = 0; i < n; i++) {
        const d = 0.08 + this.rnd() * 0.08, k = 1 + 0.12 * Math.sin((i / Math.max(1, n - 1)) * Math.PI) - (i === n - 1 ? 0.12 : 0);
        this.syllable(t, f0 * k, d, 0.07);
        t += d + (this.rnd() < 0.15 ? 0.08 : 0.012);
      }
      t += 0.3 + this.rnd() * 0.35;
    }
    return t - t0;
  }
  // One syllable (as audio.js syllable): a sawtooth through two formants, and sometimes a consonant's hiss
  syllable(t, f0, d, v) {
    const { ac, input, noise } = this.C;
    const o = ac.createOscillator(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), g = ac.createGain(), mix = ac.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * (0.95 + this.rnd() * 0.12), t); o.frequency.linearRampToValueAtTime(f0 * (0.9 + this.rnd() * 0.15), t + d);
    f1.type = 'bandpass'; f1.frequency.value = 350 + this.rnd() * 450; f1.Q.value = 6;
    f2.type = 'bandpass'; f2.frequency.value = 1000 + this.rnd() * 1300; f2.Q.value = 8;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.025); g.gain.setValueAtTime(v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(f1).connect(mix); o.connect(f2).connect(mix); mix.connect(g).connect(input);
    o.start(t); o.stop(t + d + 0.02);
    if (this.rnd() < 0.5) {
      const n = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain();
      n.buffer = noise; nf.type = 'highpass'; nf.frequency.value = 2200 + this.rnd() * 1000;
      ng.gain.setValueAtTime(v * 0.35, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      n.connect(nf).connect(ng).connect(input); n.start(t, this.rnd() * 0.4, 0.05);
    }
  }
  // Silent at once (the game reset, the world left)
  reset() { if (this.C) this.C.out.gain.setValueAtTime(0, this.C.ac.currentTime); this.level = 0; this.at = 0; }
}
