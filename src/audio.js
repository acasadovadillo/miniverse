// Sounds synthesized with Web Audio: steps, door, dialogues and birds.
import { apagada } from './opciones.js';
let ac = null, on = true, noise = null, master = null, sfx = null, musicBus = null;
// voices: the voices & ambience bus (murmurs, laughs, birds, crickets, owls and the ambience beds), beside the effects' with a
// volume of its own (Settings › Audio, ROADMAP FASE 6); with ?opcionesmenu=0 settings.js gives it the effects' volume, as before
let voices = null;
// amb and uiBus (?optionsplus=0: none, as before): the ambience (wind, leaves, water and sea beds, rain, hail, thunder, birds,
// crickets, owls) and the interface (menu clicks, notices) on buses of their own, each with its volume (Settings › Audio).
// Without them amb is the voices' bus and the rain and the interface go to the effects', as before
const MIX = !apagada('optionsplus') && !apagada('opcionesmenu');
let amb = null, uiBus = null;
const vol = { master: 0.7, music: 0.5, sfx: 1, voices: 1, amb: 1, ui: 1 };

function tone(seq, out = sfx) {
  if (!ac || !on) return;
  let t = ac.currentTime;
  for (const [fr, d, type = 'square', v = 0.05] of seq) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = fr;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02); t += d;
  }
}
let hailNext = 0;
const HAIL_CLICKS = 9;   // (clicks a quarter of a second, hail)
let rainSrc = null, rainGain = null, rainTone = null, lowpass = null, musicLow = null, duckLow = null, duckGain = null, ducked = false;
const MUFFLE_HZ = { sfx: 600, music: 1600 };   // (the lowpass of each bus under the water: see muffle)
const DUCK = { hz: 700, gain: 0.55 };          // (the music behind the pause: see duck)
const lowPass = () => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; f.Q.value = 0.7; return f; };
// musicBus → [duckLow → duckGain] → [musicLow] → master: each one only once it has been needed
function wireMusic() {
  musicBus.disconnect();
  let at = musicBus;
  if (duckLow) { duckGain.disconnect(); at = at.connect(duckLow).connect(duckGain); }
  if (musicLow) at = at.connect(musicLow);
  at.connect(master);
}
function chirp() {
  if (!ac || !on || Audio.indoors || Audio.quietBirds) return;
  const base = 2600 + Math.random() * 1400;
  let t = ac.currentTime;
  for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.07);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(amb); o.start(t); o.stop(t + 0.1); t += 0.14;
  }
}

// One hoof on the ground at time t (see Audio.hooves): filtered noise for the impact, and a short tone under it (on hard
// ground the shoe's knock, on soft ground the thump)
function clop(t, hard, v) {
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createOscillator(), og = ac.createGain();
  src.buffer = noise;
  if (hard) { f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 500; f.Q.value = 1.4; } else { f.type = 'lowpass'; f.frequency.value = 360 + Math.random() * 80; }
  const d = hard ? 0.07 : 0.11;
  g.gain.setValueAtTime((hard ? 0.26 : 0.2) * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
  src.connect(f).connect(g).connect(sfx); src.start(t, Math.random() * 0.8, d + 0.03);
  o.type = hard ? 'triangle' : 'sine'; o.frequency.setValueAtTime(hard ? 280 + Math.random() * 40 : 95, t); o.frequency.exponentialRampToValueAtTime(hard ? 180 : 60, t + d);
  og.gain.setValueAtTime((hard ? 0.05 : 0.09) * v, t); og.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(og).connect(sfx); o.start(t); o.stop(t + d + 0.02);
}

// ---- The farm and the wild's voices (Audio.animal, src/animalcalls.js) ----
// Where one voice goes: its loudness (k), a lowpass that closes as it is farther, and a stereo panner (pan -1..1)
function voiceOut(pan, k, lp) {
  const out = ac.createGain(), f = ac.createBiquadFilter(), P = ac.createStereoPanner ? ac.createStereoPanner() : null;
  f.type = 'lowpass'; f.frequency.value = lp * (0.45 + 0.55 * k); out.gain.value = k;
  if (P) { P.pan.value = Math.max(-1, Math.min(1, pan)) * 0.8; out.connect(f).connect(P).connect(sfx); } else out.connect(f).connect(sfx);
  return out;
}
// One note of a voice at t, d s long, into out: an oscillator whose pitch follows pts ([fraction of d, Hz]...), through
// bandpass formants (fm: [Hz, Q, Hz it sweeps to by mid-note]...) or bare, with a vibrato (vib: [Hz, depth in Hz]) or a
// roughness (am: Hz of a throb on its loudness), at gain v
function note(out, t, d, type, pts, v, { fm = null, vib = null, am = 0, atk = 0.03 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(), more = [], a = Math.min(atk, d * 0.3);
  o.type = type; o.frequency.setValueAtTime(pts[0][1], t);
  for (let i = 1; i < pts.length; i++) o.frequency.exponentialRampToValueAtTime(pts[i][1], t + d * pts[i][0]);
  if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg).connect(o.frequency); more.push(l); }
  let src = o;
  if (am) { const r = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); r.gain.value = 0.6; l.frequency.value = am; lg.gain.value = 0.4; l.connect(lg).connect(r.gain); o.connect(r); src = r; more.push(l); }
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  if (fm) for (const [f, q, f2] of fm) {
    const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t);
    if (f2) b.frequency.linearRampToValueAtTime(f2, t + d * 0.5);
    src.connect(b).connect(g);
  } else src.connect(g);
  g.connect(out);
  for (const x of [o, ...more]) { x.start(t); x.stop(t + d + 0.05); }
}
// A breath of filtered noise at t into out (a hiss, a snuffle, the scrape in a bark)
function breath(out, t, d, type, f, v, q = 1) {
  const src = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noise; b.type = type; b.frequency.value = f; b.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.08, d * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.loop = true;   // (the noise buffer is 1 s: loop it so a long hiss is never cut short)
  src.connect(b).connect(g).connect(out); src.start(t, Math.random() * 0.5, d + 0.05);
}
const rr = (a, b) => a + Math.random() * (b - a);
// Each species' call (kind: the game's id), at t0 into out; scared: startled or fleeing
const VOICES = {
  // A cow's moo: a low hum that opens from «mm» into «oo» (a formant sweeping up and back) and sinks at the end
  vaca(out, t0) {
    const f = rr(100, 125), d = rr(1.1, 1.7);
    note(out, t0, d, 'sawtooth', [[0, f], [0.3, f * 1.25], [0.75, f * 1.15], [1, f * 0.8]], 0.3, { fm: [[280, 3, 620], [900, 5, 1100]], atk: 0.25 });
    breath(out, t0, d * 0.9, 'lowpass', 400, 0.05);
  },
  // A sheep's bleat: «baa-aa», a nasal note with a slow wobble; a goat's higher and shaking hard
  oveja(out, t0, scared, goat = false) {
    const f = goat ? rr(420, 520) : rr(300, 380), n = scared ? 2 : 1 + (Math.random() < 0.4 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.75, d = rr(0.55, 0.85);
      note(out, t, d, 'sawtooth', [[0, f * 0.85], [0.15, f * 1.05], [1, f * 0.8]], 0.3, { fm: [[goat ? 1300 : 1000, 3], [goat ? 2600 : 2200, 6]], vib: goat ? [rr(9, 11), f * 0.09] : [rr(5.5, 7), f * 0.04], atk: 0.05 });
      breath(out, t, d * 0.4, 'bandpass', 1800, 0.03);
    }
  },
  cabra(out, t0, scared) { VOICES.oveja(out, t0, scared, true); },
  // A pig: a few low rough grunts; now and then (and always scared) a short squealing oink
  cerdo(out, t0, scared) {
    if (scared || Math.random() < 0.25) {
      const f = scared ? rr(550, 700) : rr(300, 380), n = scared ? 3 : 1;
      for (let i = 0; i < n; i++) note(out, t0 + i * 0.4, rr(0.22, 0.35), 'sawtooth', [[0, f], [0.35, f * 1.45], [1, f * 0.8]], 0.3, { fm: [[1100, 3], [2400, 5]], am: 30 });
      return;
    }
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * rr(0.28, 0.45), f = rr(85, 115);
      note(out, t, rr(0.13, 0.22), 'sawtooth', [[0, f], [1, f * 0.85]], 0.45, { fm: [[420, 2]], am: 24, atk: 0.02 });
      breath(out, t, 0.12, 'lowpass', 350, 0.08);
    }
  },
  // A hen: soft «bok»s that drop; sometimes (and scared) a cackle, quick boks and a long «baaak» that rises
  gallina(out, t0, scared) {
    const n = scared ? 6 : 3 + Math.floor(Math.random() * 3), cackle = scared || Math.random() < 0.2;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (cackle ? rr(0.11, 0.15) : rr(0.18, 0.32)), f = rr(380, 480);
      note(out, t, 0.07, 'square', [[0, f * 1.15], [1, f * 0.8]], 0.12, { fm: [[1300, 4]], atk: 0.01 });
    }
    if (cackle) { const t = t0 + n * 0.14 + 0.05; note(out, t, 0.45, 'sawtooth', [[0, 620], [0.3, 950], [1, 700]], 0.18, { fm: [[1500, 3], [2800, 5]], vib: [16, 25], atk: 0.02 }); }
  },
  // A duck's quack: short, flat and nasal, two to four in a row (more and faster scared)
  pato(out, t0, scared) {
    const n = scared ? 5 : 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (scared ? 0.16 : rr(0.22, 0.34)), f = rr(230, 270), d = rr(0.13, 0.2);
      note(out, t, d, 'sawtooth', [[0, f * 1.08], [1, f * 0.9]], 0.32, { fm: [[1100, 5], [1900, 6]], am: 45, atk: 0.01 });
      breath(out, t, d * 0.8, 'bandpass', 1400, 0.025, 2);
    }
  },
  // A swan: a soft trumpeting honk or two; scared, a long hiss with the neck stretched
  cisne(out, t0, scared) {
    if (scared) { breath(out, t0, 1.1, 'highpass', 2400, 0.12); breath(out, t0 + 0.05, 0.9, 'bandpass', 4200, 0.06, 1.5); return; }
    const n = 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) note(out, t0 + i * 0.5, rr(0.28, 0.4), 'square', [[0, rr(400, 440)], [0.4, 470], [1, 380]], 0.2, { fm: [[950, 3], [2100, 5]], atk: 0.04 });
  },
  // A fox at night: a hoarse yapping bark, three or four; rarely its scream, long, harsh and falling
  zorro(out, t0) {
    if (Math.random() < 0.25) {
      note(out, t0, rr(0.8, 1.1), 'sawtooth', [[0, 700], [0.2, 1250], [0.6, 1050], [1, 560]], 0.28, { fm: [[1500, 2], [3000, 4]], vib: [22, 40], atk: 0.04 });
      breath(out, t0, 0.9, 'bandpass', 2500, 0.07);
      return;
    }
    const n = 3 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * rr(0.45, 0.65);
      note(out, t, 0.16, 'sawtooth', [[0, 520], [0.3, 880], [1, 480]], 0.3, { fm: [[1300, 2]], atk: 0.01 });
      breath(out, t, 0.12, 'bandpass', 1700, 0.06);
    }
  },
  // A rabbit makes no call: only, fleeing, the thump of its hind feet, very quiet
  conejo(out, t0) {
    note(out, t0, 0.07, 'sine', [[0, 85], [1, 55]], 0.25, { atk: 0.004 });
    breath(out, t0, 0.06, 'lowpass', 220, 0.12);
  },
  // A herring gull (src/fauna2.js): its long call, a «kyow» that rises and breaks, then a few short laughing «ha-ha-ha»
  // falling away; startled, only the hard «ka-ka» of alarm
  gull(out, t0, scared) {
    if (scared) { for (let i = 0; i < 3; i++) note(out, t0 + i * 0.16, 0.1, 'sawtooth', [[0, rr(900, 1000)], [1, 700]], 0.18, { fm: [[1600, 3], [3200, 5]], atk: 0.01 }); return; }
    note(out, t0, rr(0.35, 0.45), 'sawtooth', [[0, 750], [0.35, 1350], [0.7, 1250], [1, 800]], 0.22, { fm: [[1500, 3, 1900], [3000, 5]], vib: [28, 30], atk: 0.03 });
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) note(out, t0 + 0.5 + i * rr(0.15, 0.2), 0.11, 'sawtooth', [[0, 1100 - i * 40], [0.4, 1250 - i * 50], [1, 850 - i * 40]], 0.16 * (1 - i * 0.12), { fm: [[1500, 3], [3000, 5]], atk: 0.01 });
  },
};
// The eagles, parrots and herons of src/aves2.js (the vultures are silent; ?aves2=0: none)
Object.assign(VOICES, {
  // A golden eagle: not a scream, a thin high yelping «kyee-kyee», three to six, a little hoarse
  eagle(out, t0) {
    const n = 3 + Math.floor(Math.random() * 4), f0 = rr(1500, 1700);
    for (let i = 0; i < n; i++) note(out, t0 + i * rr(0.22, 0.3), rr(0.13, 0.17), 'triangle', [[0, f0 * 0.85], [0.3, f0], [1, f0 * 0.78]], 0.2 * (1 - i * 0.08), { fm: [[f0, 4], [f0 * 2.1, 6]], vib: [30, 25], atk: 0.015 });
  },
  // A parrot: a harsh rasping squawk, or (perched, at ease) a chatter of short notes and a whistle; scared, loud screeches
  parrot(out, t0, scared) {
    const n = scared ? 2 + Math.floor(Math.random() * 2) : 1;
    for (let i = 0; i < n; i++) {
      const t = t0 + i * rr(0.25, 0.35), f = rr(1100, 1500);
      note(out, t, rr(0.18, 0.3), 'sawtooth', [[0, f], [0.35, f * 1.5], [1, f * 1.05]], scared ? 0.26 : 0.2, { fm: [[1800, 2, 2400], [3200, 4]], am: rr(55, 80), atk: 0.012 });
    }
    if (!scared && Math.random() < 0.4) for (let i = 0; i < 3; i++) note(out, t0 + 0.4 + i * 0.12, 0.08, 'sine', [[0, rr(1900, 2300)], [1, rr(2400, 2900)]], 0.12, { atk: 0.01 });
  },
  // A grey heron: a harsh, deep, rasping croak, «fraank», now and then; flushed, louder and twice
  heron(out, t0, scared) {
    const n = scared ? 2 : 1;
    for (let i = 0; i < n; i++) note(out, t0 + i * rr(0.4, 0.55), rr(0.22, 0.32), 'sawtooth', [[0, rr(420, 500)], [0.3, rr(560, 620)], [1, rr(330, 380)]], scared ? 0.26 : 0.2, { fm: [[900, 3], [1700, 5]], am: rr(35, 50), atk: 0.02 });
  },
});
// The frogs and seals of src/reptiles.js (the arctic fox barks as the fox; ?reptiles=0: none)
Object.assign(VOICES, {
  // A common frog: a soft, low purring croak, «grrok-grrok», three to six in a quick run
  frog(out, t0) {
    const n = 3 + Math.floor(Math.random() * 4), f = rr(120, 160);
    for (let i = 0; i < n; i++) note(out, t0 + i * rr(0.16, 0.22), 0.1, 'sawtooth', [[0, f], [1, f * 0.85]], 0.2, { fm: [[600, 2]], am: rr(45, 60), atk: 0.01 });
  },
  // A ringed seal hauled out: a low grunting moan, or a short snort through the nose (always the snort, startled)
  seal(out, t0, scared) {
    if (scared || Math.random() < 0.4) { breath(out, t0, 0.25, 'lowpass', 700, 0.12); return; }
    const f = rr(90, 130), d = rr(0.7, 1.3);
    note(out, t0, d, 'sawtooth', [[0, f], [0.4, f * 1.35], [1, f * 0.75]], 0.26, { fm: [[350, 3], [800, 5]], vib: [5, f * 0.05], atk: 0.12 });
  },
  // A snake (src/reptiles.js): not the swan's long breath but short sharp puffs of air, each one snapping on at once, held
  // a moment and cut short; a grass snake gives one or two, a viper standing its ground (hard) three, longer and louder
  snake(out, t0, hard) {
    const n = hard ? 3 : 1 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * rr(0.42, 0.55), d = hard ? rr(0.35, 0.5) : rr(0.22, 0.32), v = hard ? 0.14 : 0.1;
      const src = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = noise; src.loop = true; b.type = 'bandpass'; b.Q.value = 0.7; b.frequency.setValueAtTime(rr(3600, 4300), t); b.frequency.linearRampToValueAtTime(rr(3000, 3400), t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v * 0.8, t + d * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      src.connect(b).connect(g).connect(out); src.start(t, Math.random() * 0.5, d + 0.03);
    }
  },
});
// The squirrels and storks of src/small3.js (its mallards quack as the farm's ducks; ?small3=0: none)
Object.assign(VOICES, {
  // A red squirrel scolding from a trunk: a run of dry, hollow «chuk-chuk-chuk», then now and then a drawn-out whine
  squirrel(out, t0) {
    const n = 4 + Math.floor(Math.random() * 5), f = rr(1100, 1400);
    for (let i = 0; i < n; i++) { const t = t0 + i * rr(0.09, 0.14); breath(out, t, 0.03, 'bandpass', f * 2, 0.1, 2); note(out, t, 0.045, 'triangle', [[0, f * 1.3], [1, f * 0.8]], 0.12, { atk: 0.004 }); }
    if (Math.random() < 0.3) note(out, t0 + n * 0.12 + 0.1, 0.35, 'sawtooth', [[0, f * 1.6], [1, f * 1.1]], 0.05, { fm: [[2400, 3]], am: 38, atk: 0.03 });
  },
  // A white stork: it has no voice, it claps its bill, a hollow wooden rattle that quickens and dies away
  stork(out, t0, scared) {
    if (scared) { breath(out, t0, 0.4, 'highpass', 2500, 0.05); return; }
    let t = t0;
    for (let i = 0; i < 26; i++) { const k = Math.sin(Math.PI * (i + 1) / 27); breath(out, t, 0.018, 'bandpass', rr(1500, 1900), 0.2 * k, 5); note(out, t, 0.02, 'triangle', [[0, 900], [1, 620]], 0.12 * k, { atk: 0.002 }); t += 0.1 - 0.045 * k; }
  },
});
// The dolphins and monkeys of src/sealife.js (?marina=0: none)
Object.assign(VOICES, {
  // A dolphin surfacing: the sharp «pff» of its blow; now and then a whistle that rises and bends, and a burst of clicks
  dolphin(out, t0, jump) {
    breath(out, t0, 0.35, 'bandpass', 900, 0.14, 0.8);
    if (jump) breath(out, t0 + 0.9, 0.5, 'lowpass', 1200, 0.18);   // (falling back in: the splash)
    const f = rr(5000, 7000);
    note(out, t0 + 0.3, rr(0.4, 0.7), 'sine', [[0, f], [0.4, f * 1.35], [0.8, f * 1.1], [1, f * 1.4]], 0.06, { atk: 0.04 });
    for (let i = 0; i < 6; i++) breath(out, t0 + 0.35 + i * 0.03, 0.012, 'highpass', 6000, 0.05);
  },
  // A capuchin: a chatter of short high squeaks and chirps; alarmed, loud harsh shrieks and barks
  monkey(out, t0, scared) {
    const n = scared ? 3 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (scared ? rr(0.16, 0.22) : rr(0.1, 0.16)), f = scared ? rr(1300, 1700) : rr(1600, 2400);
      note(out, t, scared ? rr(0.15, 0.22) : rr(0.05, 0.09), scared ? 'sawtooth' : 'triangle', [[0, f * 0.9], [0.4, f * 1.2], [1, f * 0.85]], scared ? 0.2 : 0.12, { fm: [[f, 3], [f * 2, 5]], am: scared ? 60 : 0, atk: 0.01 });
    }
  },
});

// ---- The night's creatures (Audio.monster, src/monstersounds.js): skeletons, zombies and bats ----
// A click of noise at t into out: f Hz through a bandpass of Q q, d s long, at v (a bone on a bone, a drop, a crack)
function clackAt(out, t, f, d, v, q = 2) {
  const src = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.connect(b).connect(g).connect(out); src.start(t, Math.random() * Math.max(0, 0.9 - d), d + 0.03);
}
// A wet slosh at t into out: noise through a filter (type, Q q) that sweeps from f0 to f1 Hz in d s, at v
function slosh(out, t, d, f0, f1, v, type = 'lowpass', q = 4) {
  const src = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = noise; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.012, d * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.connect(b).connect(g).connect(out); src.start(t, Math.random() * Math.max(0, 0.9 - d), d + 0.03);   // (within the 1 s of noise)
}
// A dead throat at t into out: a rough low voice at f Hz (ending at f * to) through the mouth's two resonances, with breath in
// it, d s long, at v
function groan(out, t, d, f, v, to = 1) {
  const o = ac.createOscillator(), w = ac.createOscillator(), wg = ac.createGain(), src = ac.createBufferSource(), ng = ac.createGain(), g = ac.createGain(), rough = ac.createGain(), rl = ac.createOscillator(), rg = ac.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 0.92, t); o.frequency.linearRampToValueAtTime(f * (1 + to) / 2, t + d * 0.35); o.frequency.linearRampToValueAtTime(f * to * 0.86, t + d);
  w.frequency.value = rr(4, 7); wg.gain.value = f * 0.035; w.connect(wg).connect(o.frequency);          // (it wavers)
  rl.type = 'triangle'; rl.frequency.value = rr(24, 34); rg.gain.value = 0.35; rough.gain.value = 0.65; rl.connect(rg).connect(rough.gain);   // (and rattles)
  src.buffer = noise; src.loop = true; ng.gain.value = 0.22;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.18, d * 0.3)); g.gain.setValueAtTime(v, t + d * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(rough); src.connect(ng).connect(rough);
  for (const [bf, q, k] of [[rr(380, 460), 4, 1], [rr(820, 980), 6, 0.6], [2300, 5, 0.14]]) { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = 'bandpass'; b.frequency.setValueAtTime(bf, t); b.frequency.linearRampToValueAtTime(bf * 0.82, t + d); b.Q.value = q; bg.gain.value = k * 2.4; rough.connect(b).connect(bg).connect(g); }
  g.connect(out);
  for (const x of [o, w, rl]) { x.start(t); x.stop(t + d + 0.05); } src.start(t, Math.random() * 0.5); src.stop(t + d + 0.05);
}
// Wings beating at t into out: soft low noise throbbing rate times a second, d s long, at v
function flap(out, t, d, rate, v) {
  const src = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain();
  src.buffer = noise; b.type = 'bandpass'; b.frequency.value = rr(650, 950); b.Q.value = 0.9;
  a.gain.value = 0.5; l.type = 'triangle'; l.frequency.value = rate; lg.gain.value = 0.5; l.connect(lg).connect(a.gain);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.05); g.gain.setValueAtTime(v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  src.connect(b).connect(a).connect(g).connect(out);
  src.start(t, Math.random() * Math.max(0, 0.9 - d), d + 0.05); l.start(t); l.stop(t + d + 0.05);
}
// Each creature's sounds (kind: the game's id; what: 'step' | 'moan' | 'flutter' | 'squeak' | 'hit' | 'death'), at t0 into
// out. Each returns how long it sounds (s), for the cap on how many at once (monstersounds.js)
const MONSTER = {
  esqueleto: {
    // A footfall: the foot's dry clack and a hollow knock, then the loose bones knocking after it; now and then a longer rattle
    step(out, t0) {
      clackAt(out, t0, rr(1600, 2400), 0.03, 0.3);
      note(out, t0, 0.05, 'triangle', [[0, rr(650, 850)], [1, 420]], 0.1, { atk: 0.003 });
      const n = Math.random() < 0.25 ? 5 + Math.floor(Math.random() * 4) : 1 + Math.floor(Math.random() * 2);
      for (let i = 0; i < n; i++) clackAt(out, t0 + 0.04 + i * rr(0.02, 0.045), rr(2200, 4200), 0.018, rr(0.06, 0.15), 4);
      return 0.4;
    },
    // Struck: a dry crack of bone and a hollow knock, the ribs rattling after it
    hit(out, t0) {
      clackAt(out, t0, rr(1200, 1500), 0.06, 0.55, 1.2);
      note(out, t0, 0.08, 'triangle', [[0, 320], [1, 190]], 0.22, { atk: 0.003 });
      for (let i = 0; i < 4; i++) clackAt(out, t0 + 0.06 + i * rr(0.025, 0.05), rr(2000, 3800), 0.02, rr(0.1, 0.2), 4);
      return 0.3;
    },
    // Killed: the crack, then the bones tumbling down in a heap (clicks and knocks thinning out) and the skull's thud last
    death(out, t0) {
      clackAt(out, t0, 1300, 0.07, 0.6, 1.2);
      note(out, t0, 0.09, 'triangle', [[0, 300], [1, 170]], 0.22, { atk: 0.003 });
      let t = t0 + 0.08;
      for (let i = 0; i < 13; i++) {
        const v = 0.3 * (1 - i / 15);
        clackAt(out, t, rr(1500, 4200), 0.025, v * rr(0.6, 1), 3);
        if (i % 3 === 0) note(out, t, 0.04, 'triangle', [[0, rr(500, 900)], [1, 350]], v * 0.4, { atk: 0.003 });
        t += rr(0.025, 0.07) * (1 + i * 0.08);
      }
      note(out, t + 0.03, 0.1, 'sine', [[0, 140], [1, 80]], 0.25, { atk: 0.004 });
      clackAt(out, t + 0.03, 400, 0.08, 0.35, 0.8);
      return t + 0.15 - t0;
    },
  },
  zombie: {
    // A footfall: a dull heavy tread and the other foot dragged after it over the ground
    step(out, t0) {
      note(out, t0, 0.09, 'sine', [[0, rr(95, 120)], [1, 55]], 0.2, { atk: 0.006 });
      clackAt(out, t0, rr(260, 380), 0.06, 0.2, 0.8);
      slosh(out, t0 + 0.12, rr(0.2, 0.34), rr(700, 1000), rr(380, 520), 0.11, 'bandpass', 0.8);
      return 0.45;
    },
    // Its moan: a hoarse low voice through an open mouth, that rises a little and gives out
    moan(out, t0) { const d = rr(1.1, 2.1); groan(out, t0, d, rr(78, 108), 0.24, rr(1.05, 1.3)); return d; },
    // Struck: a wet thud and a short grunt
    hit(out, t0) {
      slosh(out, t0, 0.12, 900, 240, 0.5, 'lowpass', 2);
      note(out, t0, 0.1, 'sine', [[0, 150], [1, 70]], 0.3, { atk: 0.004 });
      groan(out, t0 + 0.03, 0.28, rr(110, 135), 0.3, 0.75);
      return 0.34;
    },
    // Killed: its breath leaving it, and the body's fall
    death(out, t0) {
      slosh(out, t0, 0.12, 900, 240, 0.5, 'lowpass', 2);
      groan(out, t0 + 0.03, 0.9, rr(105, 125), 0.34, 0.5);
      note(out, t0 + 0.62, 0.16, 'sine', [[0, 95], [1, 42]], 0.4, { atk: 0.005 }); slosh(out, t0 + 0.62, 0.2, 600, 160, 0.3, 'lowpass', 1);
      note(out, t0 + 0.8, 0.1, 'sine', [[0, 80], [1, 45]], 0.18, { atk: 0.005 });
      return 1;
    },
  },
  murcielago: {
    // Its wings: a soft fast throb of air
    flutter(out, t0) { const d = rr(0.35, 0.45); flap(out, t0, d, rr(13, 18), 0.16); return d; },
    // Its call: two to four high, short squeaks, each falling
    squeak(out, t0) {
      const n = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) { const f = rr(4200, 6200); note(out, t0 + i * rr(0.06, 0.09), 0.04, 'sine', [[0, f], [1, f * 0.7]], 0.06, { atk: 0.004 }); }
      return n * 0.09 + 0.05;
    },
    // Struck: a shriller squeal and a beat of the wings
    hit(out, t0) {
      note(out, t0, 0.12, 'triangle', [[0, 5200], [0.3, 6000], [1, 2600]], 0.1, { atk: 0.004 });
      flap(out, t0, 0.2, 20, 0.2);
      return 0.25;
    },
    // Killed: a long squeal falling away, the wings giving out, and the small body landing
    death(out, t0) {
      note(out, t0, 0.3, 'sine', [[0, 4800], [1, 1400]], 0.1, { vib: [30, 300], atk: 0.004 });
      flap(out, t0, 0.28, 11, 0.16);
      note(out, t0 + 0.36, 0.06, 'sine', [[0, 120], [1, 70]], 0.18, { atk: 0.003 });
      clackAt(out, t0 + 0.36, 500, 0.05, 0.18, 0.8);
      return 0.45;
    },
  },
};

// ---- The ambience (ambience.js says how loud each is, four times a second) ----
// Beds: looping noise, filtered as each sounds, swaying slowly of its own (an LFO on the filter and one on the gain), into a
// bus of their own with a lowpass (indoors, as through the walls) and then the effects' bus. level 0..1 each
const BED = {
  wind: { type: 'bandpass', f: 420, q: 0.6, sway: 260, rate: 0.07, beat: 0.11, depth: 0.45, g: 0.09, pitch: 1 },
  leaves: { type: 'highpass', f: 2600, q: 0.5, sway: 900, rate: 0.13, beat: 0.31, depth: 0.6, g: 0.035, pitch: 1 },
  water: { type: 'lowpass', f: 650, q: 0.9, sway: 120, rate: 0.23, beat: 0.37, depth: 0.25, g: 0.07, pitch: 0.9 },
  sea: { type: 'lowpass', f: 480, q: 0.6, sway: 160, rate: 0.05, beat: 0.09, depth: 0.85, g: 0.12, pitch: 0.7 },
  murmur: { type: 'bandpass', f: 520, q: 1.4, sway: 220, rate: 0.9, beat: 1.7, depth: 0.55, g: 0.05, pitch: 1.3 },
};
const beds = {};
let bedBus = null, bedLow = null;
function bedOf(name) {
  if (beds[name]) return beds[name];
  const B = BED[name], t = ac.currentTime;
  if (!bedBus) { bedBus = ac.createGain(); bedLow = lowPass(); bedBus.connect(bedLow).connect(amb); }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), amp = ac.createGain();
  src.buffer = noise; src.loop = true; src.playbackRate.value = B.pitch;
  f.type = B.type; f.frequency.value = B.f; f.Q.value = B.q;
  g.gain.value = 0;
  // (the sway: the filter wanders a little, the loudness breathes)
  const lf = ac.createOscillator(), lfG = ac.createGain(), lb = ac.createOscillator(), lbG = ac.createGain();
  lf.frequency.value = B.rate * (0.8 + Math.random() * 0.4); lfG.gain.value = B.sway; lf.connect(lfG).connect(f.frequency);
  lb.frequency.value = B.beat * (0.8 + Math.random() * 0.4); lbG.gain.value = B.depth * 0.5; amp.gain.value = 1 - B.depth * 0.5; lb.connect(lbG).connect(amp.gain);
  src.connect(f).connect(amp).connect(g).connect(bedBus);
  src.start(t, Math.random()); lf.start(t); lb.start(t);
  return (beds[name] = { g, B });
}
// A voice that murmurs (Audio.voice): a sawtooth at the speaker's pitch through two formants that change every syllable, a
// breath of noise at some starts, and its pitch rising and falling as a sentence does
function syllable(t, f0, d, v, rnd) {
  const o = ac.createOscillator(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), g = ac.createGain(), mix = ac.createGain(), lp = ac.createBiquadFilter();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * (0.95 + rnd() * 0.12), t); o.frequency.linearRampToValueAtTime(f0 * (0.9 + rnd() * 0.15), t + d);
  f1.type = 'bandpass'; f1.frequency.value = 350 + rnd() * 450; f1.Q.value = 6;
  f2.type = 'bandpass'; f2.frequency.value = 1000 + rnd() * 1300; f2.Q.value = 8;
  lp.type = 'lowpass'; lp.frequency.value = 2600;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.025); g.gain.setValueAtTime(v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(f1).connect(mix); o.connect(f2).connect(mix); mix.connect(lp).connect(g).connect(voices);
  o.start(t); o.stop(t + d + 0.02);
  if (rnd() < 0.55) { const n = ac.createBufferSource(), nf = ac.createBiquadFilter(), ng = ac.createGain(); n.buffer = noise; nf.type = 'highpass'; nf.frequency.value = 2500 + rnd() * 2500; ng.gain.setValueAtTime(v * 0.35, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.04); n.connect(nf).connect(ng).connect(voices); n.start(t, rnd() * 0.8, 0.05); }
}

let feedAt = -1;
// The footsteps (Audio.step): filter, its frequency and Q, how loud, how long (s), and a low knock (Hz, how loud) or none
const STEPS = {
  grass: { type: 'lowpass', f: 520, q: 0.7, g: 0.15, d: 0.11 },
  soil: { type: 'lowpass', f: 420, q: 0.9, g: 0.2, d: 0.09 },
  mud: { type: 'lowpass', f: 300, q: 2, g: 0.22, d: 0.16 },
  stone: { type: 'bandpass', f: 2300, q: 1.6, g: 0.2, d: 0.05, knock: 130, kg: 0.05 },
  wood: { type: 'bandpass', f: 1000, q: 1, g: 0.3, d: 0.1, knock: 165, kg: 0.06 },
  snow: { type: 'bandpass', f: 1500, q: 0.8, g: 0.16, d: 0.2 },
  sand: { type: 'highpass', f: 1700, q: 0.7, g: 0.1, d: 0.13 },
  // (only somebody else's, othersteps.js: a step with the water at the knees, as Audio.wade)
  wade: { type: 'lowpass', f: 650, q: 0.7, g: 0.12, d: 0.18 },
};
export const Audio = {
  indoors: false,
  start() {
    if (ac) return;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    master = ac.createGain(); master.gain.value = on ? vol.master : 0; master.connect(ac.destination);
    sfx = ac.createGain(); sfx.gain.value = vol.sfx; sfx.connect(master);
    voices = ac.createGain(); voices.gain.value = vol.voices; voices.connect(master);
    if (MIX) { amb = ac.createGain(); amb.gain.value = vol.amb; amb.connect(master); uiBus = ac.createGain(); uiBus.gain.value = vol.ui; uiBus.connect(master); }
    else { amb = voices; uiBus = sfx; }
    musicBus = ac.createGain(); musicBus.gain.value = vol.music; musicBus.connect(master);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (ducked) Audio.duck(true);
    (function bird() { setTimeout(() => { chirp(); bird(); }, 2500 + Math.random() * 6000); })();
  },
  // A footstep, by what is under it (game.js stepKind): 'grass', 'soil', 'mud', 'stone', 'wood', 'snow', 'sand' (true: wood,
  // false: grass, as before). Each a filtered noise of its own length, and a low knock on wood and stone.
  // vol and pan: somebody else's step (othersteps.js), as loud as near (0..1, and duller the farther: voiceOut) and where it is
  // (-1..1); the player's own, neither (as before)
  step(kind, vol = 1, pan = 0) {
    if (!ac || !on || !(vol > 0.01)) return;
    const k = kind === true ? 'wood' : kind === false || !STEPS[kind] ? 'grass' : kind, S = STEPS[k], r = 0.85 + Math.random() * 0.3;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
    const out = vol < 1 || pan ? voiceOut(pan, Math.min(1, vol), 6000) : sfx;
    src.buffer = noise; f.type = S.type; f.frequency.value = S.f * r; f.Q.value = S.q;
    g.gain.setValueAtTime(S.g * (0.8 + Math.random() * 0.4), t); g.gain.exponentialRampToValueAtTime(0.001, t + S.d);
    src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 0.8, S.d + 0.05);
    if (!S.knock) return;
    if (out === sfx) { tone([[S.knock * r, 0.05, 'triangle', S.kg]]); return; }
    const o = ac.createOscillator(), og = ac.createGain();
    o.type = 'triangle'; o.frequency.value = S.knock * r;
    og.gain.setValueAtTime(S.kg, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(og).connect(out); o.start(t); o.stop(t + 0.07);
  },
  door: () => tone([[180, 0.08, 'triangle', 0.08], [140, 0.12, 'triangle', 0.08]]),
  // A motor vehicle's door shut (k: how loud, by how far; light: the bonnet or the tailgate let down) and its lock (two short
  // beeps locking, one unlocking: cardoors.js)
  carDoor(k = 1, light = false) { if (!(k > 0.02)) return; Audio.noiseHit(light ? 260 : 150, light ? 0.16 : 0.22, (light ? 0.4 : 0.6) * k, 'lowpass'); Audio.noiseHit(1700, 0.04, 0.12 * k); tone([[light ? 120 : 82, 0.09, 'sine', 0.12 * k]]); },
  carLock(lock = true, k = 1) { if (!(k > 0.02)) return; tone(lock ? [[1320, 0.07, 'square', 0.03 * k], [20, 0.06, 'sine', 0.0001], [1320, 0.07, 'square', 0.03 * k]] : [[1320, 0.1, 'square', 0.03 * k]]); Audio.noiseHit(900, 0.03, 0.1 * k); },
  chop() { Audio.noiseHit(500, 0.09, 0.35); tone([[110, 0.06, 'triangle', 0.08]]); },
  // The table games: three dice on the wood, a tile put down
  dice() { for (let i = 0; i < 7; i++) setTimeout(() => { Audio.noiseHit(1500 + Math.random() * 1400, 0.025, 0.16 - i * 0.015); tone([[820 + Math.random() * 500, 0.018, 'triangle', 0.03]]); }, 90 + i * 62 + Math.random() * 26); },
  tile() { Audio.noiseHit(1250, 0.035, 0.24); tone([[430, 0.03, 'triangle', 0.06], [250, 0.03, 'triangle', 0.05]]); },
  clink() { tone([[1400, 0.04, 'square', 0.04], [1050, 0.06, 'square', 0.03]]); Audio.noiseHit(2500, 0.05, 0.15); },
  // The hammer: a short knock of iron on wood (or on stone, or into straw); and the chalk line of a plan
  hammer(kind) {
    const k = 0.92 + Math.random() * 0.16;
    if (kind === 'stone') { tone([[1250 * k, 0.03, 'square', 0.022], [820 * k, 0.05, 'triangle', 0.04]]); Audio.noiseHit(1900 * k, 0.05, 0.2); }
    else if (kind === 'twig') { Audio.noiseHit(1400 * k, 0.07, 0.2); tone([[150 * k, 0.05, 'triangle', 0.05]]); }
    else { Audio.noiseHit(850 * k, 0.045, 0.32); tone([[310 * k, 0.025, 'triangle', 0.09], [165 * k, 0.06, 'triangle', 0.08]]); }
  },
  chalk() { Audio.noiseHit(2600, 0.06, 0.05, 'highpass'); },
  // A building site's (plans.js siteGesture): three strokes of a saw; a trowel scraping mortar and the stone set on it;
  // straw pulled tight; a tile set down on the battens
  saw() { const k = 0.92 + Math.random() * 0.16; for (let i = 0; i < 3; i++) setTimeout(() => Audio.noiseHit((i % 2 ? 1500 : 2100) * k, 0.13, 0.13, 'bandpass'), i * 105); },
  trowel() { Audio.noiseHit(2300, 0.09, 0.07, 'highpass'); setTimeout(() => { Audio.noiseHit(520, 0.07, 0.2); tone([[140, 0.05, 'triangle', 0.05]]); }, 120); },
  straw() { Audio.noiseHit(3200, 0.12, 0.1, 'highpass'); setTimeout(() => Audio.noiseHit(1100, 0.05, 0.08), 110); },
  // (a small dry tick: choosing the bait)
  tick() { tone([[760, 0.025, 'triangle', 0.05]]); },
  swish() { Audio.noiseHit(3000, 0.08, 0.12, 'highpass'); },
  // A blow that lands (brawl.js, plan C6): the body's thud by the strike (f, d, v: strikes.js SOUND), a short crack and a low
  // knock under it. The swish is the throw's, not this
  punch(f = 210, d = 0.07, v = 0.45) { Audio.noiseHit(f, d, v, 'lowpass'); Audio.noiseHit(1100, 0.035, 0.3); tone([[90, 0.07, 'sine', 0.12]]); },
  till() { Audio.noiseHit(300, 0.12, 0.3); },
  // The shovel: on digging, the edge going in scraping and the dull thud of the block coming out; on dropping the earth, the
  // soft thud and some clods falling behind
  dig() { Audio.noiseHit(1800, 0.07, 0.12, 'highpass'); setTimeout(() => { Audio.noiseHit(260, 0.16, 0.42); tone([[95, 0.09, 'triangle', 0.07]]); }, 70); },
  dump() { Audio.noiseHit(170, 0.2, 0.5, 'lowpass'); tone([[80, 0.1, 'sine', 0.08]]); for (let i = 0; i < 3; i++) setTimeout(() => Audio.noiseHit(700 + Math.random() * 600, 0.04, 0.09), 90 + i * 55 + Math.random() * 30); },
  // A tree coming down (felling.js), v how loud: the wood creaking and cracking, the rush of its crown through the air, the thump
  treeFall(k, v = 1) {
    if (k === 'creak') {
      for (let i = 0; i < 7; i++) setTimeout(() => { Audio.noiseHit(620 + Math.random() * 700, 0.03 + Math.random() * 0.03, (0.12 + i * 0.03) * v); tone([[150 + Math.random() * 90, 0.05, 'sawtooth', 0.018 * v], [105 + Math.random() * 40, 0.06, 'sawtooth', 0.014 * v]]); }, i * 95 + Math.random() * 60);
      setTimeout(() => Audio.noiseHit(1500, 0.07, 0.5 * v), 640);
    } else if (k === 'rush') { Audio.noiseHit(900, 0.7, 0.16 * v); setTimeout(() => Audio.noiseHit(1700, 0.5, 0.14 * v), 220); }
    else {
      Audio.noiseHit(95, 0.4, 0.95 * v, 'lowpass'); tone([[62, 0.12, 'sine', 0.16 * v], [44, 0.2, 'sine', 0.12 * v]]);
      for (let i = 0; i < 8; i++) setTimeout(() => Audio.noiseHit(900 + Math.random() * 2200, 0.05, 0.22 * v * (1 - i / 9)), 30 + i * 55 + Math.random() * 40);
    }
  },
  fell: () => tone([[180, 0.08, 'triangle', 0.08], [120, 0.1, 'triangle', 0.08], [80, 0.16, 'triangle', 0.08]]),
  pickup: () => tone([[880, 0.03, 'square', 0.03], [1320, 0.04, 'square', 0.03]]),
  eat: () => tone([[300, 0.05, 'square', 0.04], [240, 0.05, 'square', 0.04], [300, 0.05, 'square', 0.04]]),
  error: () => tone([[160, 0.1, 'sawtooth', 0.04]]),
  // The menus (src/ui/frontend.js): short, soft, at half the volume of the effects; none with Settings › Menu sounds off
  menuSounds: true,
  ui(name) {
    if (!ac || !on || !Audio.menuSounds) return;
    if (name === 'feed') { const T = ac.currentTime; if (T - feedAt < 0.5) return; feedAt = T; Audio.noiseHit(1500, 0.12, 0.035, 'bandpass', uiBus); }   // (a line of the feed: a soft airy touch, one every half second at most)
    else if (name === 'stamp') { tone([[82, 0.22, 'sine', 0.09], [61, 0.3, 'sine', 0.06]], uiBus); Audio.noiseHit(180, 0.25, 0.1, 'lowpass', uiBus); }   // (a big message)
    else if (name === 'tick') tone([[1600, 0.018, 'sine', 0.03]], uiBus);
    else if (name === 'select') tone([[660, 0.05, 'triangle', 0.04], [990, 0.05, 'triangle', 0.04]], uiBus);
    else if (name === 'back') tone([[990, 0.05, 'triangle', 0.035], [660, 0.05, 'triangle', 0.035]], uiBus);
    else if (name === 'deny') tone([[220, 0.04, 'square', 0.02], [1, 0.03, 'sine', 0.0002], [220, 0.04, 'square', 0.02]], uiBus);
    else if (name === 'tab' || name === 'open') {   // (a short airy sweep; opening, over a low thump)
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), now = ac.currentTime;
      src.buffer = noise; f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(900, now); f.frequency.exponentialRampToValueAtTime(2800, now + 0.09);
      g.gain.setValueAtTime(0.05, now); g.gain.exponentialRampToValueAtTime(0.0005, now + 0.09);
      src.connect(f).connect(g).connect(uiBus); src.start(now, Math.random() * 0.8, 0.1);
      if (name === 'open') tone([[110, 0.06, 'sine', 0.05]], uiBus);
    }
  },
  place() { Audio.noiseHit(220, 0.1, 0.35); tone([[140, 0.08, 'triangle', 0.08]]); },
  craft() { Audio.clink(); setTimeout(() => tone([[660, 0.05, 'square', 0.03], [880, 0.05, 'square', 0.03], [1320, 0.08, 'square', 0.03]]), 120); },
  love: () => tone([[523, 0.22, 'sine', 0.06], [659, 0.22, 'sine', 0.06], [784, 0.22, 'sine', 0.06], [659, 0.22, 'sine', 0.05], [880, 0.3, 'sine', 0.06], [784, 0.3, 'sine', 0.05], [1047, 0.7, 'sine', 0.06]]),
  unlock: () => tone([[523, 0.08, 'triangle', 0.06], [659, 0.08, 'triangle', 0.06], [784, 0.08, 'triangle', 0.06], [1047, 0.16, 'triangle', 0.06]]),
  // A filtered noise hit (wood, stone, earth…)
  noiseHit(freq, dur, vol, type = 'bandpass', out = sfx) {
    if (!ac || !on) return;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime;
    src.buffer = noise; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 0.8, dur + 0.05);
  },
  blip: () => tone([[880, 0.03, 'square', 0.03]]),
  // A dropped thing hitting the ground (dropphysics.js impact): by what it is made of ('metal', 'wood', 'stone', 'glass' or
  // 'soft'), k how loud (0..1), kg what it weighs (heavier, lower) and hard: on a floor or a table, where metal, stone and
  // glass ring; on soil only the thud
  dropped(kind, k = 1, kg = 0.5, hard = false) {
    if (!ac || !on || !(k > 0.03)) return;
    const f = (1.2 - 0.5 * Math.min(1, kg / 4)) * (0.9 + Math.random() * 0.2);
    Audio.noiseHit(230 * f, 0.1, (hard ? 0.12 : 0.22) * k, 'lowpass');   // (the thud, under all of them)
    if (kind === 'metal') { Audio.noiseHit((hard ? 2600 : 1300) * f, 0.05, (hard ? 0.16 : 0.08) * k); tone([[(hard ? 1450 : 720) * f, hard ? 0.09 : 0.04, 'triangle', (hard ? 0.035 : 0.02) * k]]); }
    else if (kind === 'wood') { Audio.noiseHit(850 * f, 0.05, (hard ? 0.24 : 0.14) * k); tone([[250 * f, 0.045, 'triangle', (hard ? 0.07 : 0.04) * k]]); }
    else if (kind === 'stone') { Audio.noiseHit(1700 * f, 0.04, (hard ? 0.2 : 0.1) * k); tone([[190 * f, 0.04, 'triangle', 0.045 * k]]); }
    else if (kind === 'glass') { Audio.noiseHit(3200 * f, 0.03, (hard ? 0.12 : 0.05) * k); tone([[2100 * f, 0.05, 'sine', (hard ? 0.03 : 0.012) * k]]); }
  },
  // Knock, knock, knock: knocking on a door
  knock() { for (let i = 0; i < 3; i++) setTimeout(() => { Audio.noiseHit(380, 0.07, 0.5); tone([[150, 0.05, 'triangle', 0.06]]); }, i * 170); },
  // The chapel's bell: the partials of a small bell (hum, prime, the minor third that makes it one, fifth, octave…), each
  // dying on its own, and the knock of the clapper. v: how loud; lo: the stroke back, a little duller
  bell(v = 1, lo = 0) {
    if (!ac || !on) return;
    const t0 = ac.currentTime, f = 523;
    for (const [k, a, d] of [[0.5, 0.05, 3.6], [1, 0.07, 2.6], [1.183, 0.05, 2.0], [1.506, 0.03, 1.4], [2, 0.05, 1.5], [2.51, 0.02, 0.8], [3.01, 0.014, 0.5], [4.17, 0.008, 0.3]]) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * k * (lo ? 0.998 : 1);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(a * v * (lo && k > 2 ? 0.6 : 1), t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g).connect(sfx); o.start(t0); o.stop(t0 + d + 0.02);
    }
    Audio.noiseHit(2600, 0.03, 0.06 * v);
  },
  // Animals: the rooster at dawn, the dog, the cat, the horse and the whistle
  crow() { tone([[520, 0.12, 'sawtooth', 0.025], [700, 0.1, 'sawtooth', 0.03], [880, 0.35, 'sawtooth', 0.025], [620, 0.2, 'sawtooth', 0.02]]); },
  bark() { tone([[320, 0.06, 'sawtooth', 0.05], [240, 0.08, 'square', 0.03]]); Audio.noiseHit(600, 0.08, 0.2); },
  // Wild animals (Plan R3): a deer's forefoot on the ground (a dull thud, twice), its bark of alarm (a short hoarse shout that
  // falls) and a boar's huff (air blown through the snout; squeal: a grunt under it, running off). k: how loud (further, less)
  stamp(k = 1) {
    if (!ac || !on || !(k > 0.01)) return;
    const t = ac.currentTime;
    for (const [at, v] of [[0, 1], [0.16, 0.6]]) {
      const o = ac.createOscillator(), g = ac.createGain(), s = t + at;
      o.type = 'sine'; o.frequency.setValueAtTime(110, s); o.frequency.exponentialRampToValueAtTime(48, s + 0.1);
      g.gain.setValueAtTime(0.16 * k * v, s); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.14);
      o.connect(g).connect(sfx); o.start(s); o.stop(s + 0.16);
    }
    Audio.noiseHit(300, 0.06, 0.14 * k);
  },
  alarmBark(k = 1) {
    if (!ac || !on || !(k > 0.01)) return;
    const t = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.2;
    o.frequency.setValueAtTime(330, t); o.frequency.exponentialRampToValueAtTime(420, t + 0.04); o.frequency.exponentialRampToValueAtTime(170, t + 0.24);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * k, t + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    o.connect(f).connect(g).connect(sfx); o.start(t); o.stop(t + 0.3);
    Audio.noiseHit(1000, 0.16, 0.12 * k, 'bandpass');
  },
  huff(k = 1, squeal = false) {
    if (!ac || !on || !(k > 0.01)) return;
    Audio.noiseHit(520, 0.22, 0.3 * k, 'bandpass');
    if (squeal) tone([[150, 0.09, 'sawtooth', 0.05 * k], [110, 0.14, 'sawtooth', 0.045 * k]]);
  },
  // The rut (Plan R3-4): a stag's roar, far off (k: how loud; pan: -1 left .. 1 right): a low hoarse bellow that rises, holds
  // with a tremble and falls, twice or three times in a row, through a stereo panner. And the deer call, blown by you: a
  // shorter, thinner version of it, through a horn
  roar(pan = 0, k = 1) {
    if (!ac || !on || !(k > 0.01)) return;
    const t0 = ac.currentTime, P = ac.createStereoPanner ? ac.createStereoPanner() : null, out = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 700 + 900 * k; out.gain.value = 0.55 * k;
    if (P) { P.pan.value = Math.max(-1, Math.min(1, pan)); out.connect(lp).connect(P).connect(sfx); } else out.connect(lp).connect(sfx);
    const n = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.95, d = i === n - 1 ? 1.5 : 0.75, o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), vib = ac.createOscillator(), vg = ac.createGain();
      o.type = 'sawtooth'; o2.type = 'square';
      o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(150, t + d * 0.35); o.frequency.linearRampToValueAtTime(120, t + d * 0.8); o.frequency.exponentialRampToValueAtTime(70, t + d);
      o2.frequency.setValueAtTime(48, t); o2.frequency.linearRampToValueAtTime(74, t + d * 0.35); o2.frequency.exponentialRampToValueAtTime(36, t + d);
      vib.frequency.value = 7 + Math.random() * 3; vg.gain.value = 9; vib.connect(vg); vg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.12); g.gain.setValueAtTime(0.3, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); o2.connect(g); g.connect(out);
      for (const x of [o, o2, vib]) { x.start(t); x.stop(t + d + 0.05); }
    }
    // (the breath in it)
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), ng = ac.createGain();
    src.buffer = noise; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = 0.8;
    ng.gain.setValueAtTime(0.0001, t0); ng.gain.exponentialRampToValueAtTime(0.09, t0 + 0.2); ng.gain.exponentialRampToValueAtTime(0.0001, t0 + n * 0.95 + 0.6);
    src.connect(f).connect(ng).connect(out); src.start(t0, Math.random() * 0.4, n * 0.95 + 0.7);
  },
  // (Plan R3-5, predators.js) A wolf's howl, far off: a long sine glide up from about 400 to 700 Hz, held with a slow
  // vibrato and falling away; with a pack (n), others join in a moment later, a little higher or lower. Panned
  howl(pan = 0, k = 1, n = 1) {
    if (!ac || !on || !(k > 0.01)) return;
    const t0 = ac.currentTime, P = ac.createStereoPanner ? ac.createStereoPanner() : null, out = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900 + 1600 * k; out.gain.value = 0.32 * k;
    if (P) { P.pan.value = Math.max(-1, Math.min(1, pan)); out.connect(lp).connect(P).connect(sfx); } else out.connect(lp).connect(sfx);
    const voices = Math.max(1, Math.min(4, n | 0));
    for (let i = 0; i < voices; i++) {
      const t = t0 + (i ? 0.8 + i * 0.9 + Math.random() * 0.6 : 0), d = 3.2 + Math.random() * 1.2, f0 = 380 + Math.random() * 40 + i * 25 * (i % 2 ? 1 : -1), top = f0 * (1.7 + Math.random() * 0.15);
      const o = ac.createOscillator(), g = ac.createGain(), vib = ac.createOscillator(), vg = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(top, t + d * 0.3); o.frequency.setValueAtTime(top, t + d * 0.7); o.frequency.exponentialRampToValueAtTime(f0 * 0.82, t + d);
      vib.frequency.value = 4.5 + Math.random() * 1.5; vg.gain.value = 6 + i * 2; vib.connect(vg); vg.connect(o.frequency);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 / (1 + i * 0.3), t + 0.6); g.gain.setValueAtTime(0.2 / (1 + i * 0.3), t + d * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(out);
      for (const x of [o, vib]) { x.start(t); x.stop(t + d + 0.05); }
    }
  },
  // A dog's low growl (a wolf about): a rough, pulsing hum under 120 Hz; and a wolf's snarl as it nips, short and harsh
  growl(k = 1) {
    if (!ac || !on) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), am = ac.createOscillator(), ag = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(82, t + 1.4);
    f.type = 'lowpass'; f.frequency.value = 420;
    am.frequency.value = 26; ag.gain.value = 0.5; am.connect(ag); ag.connect(g.gain);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * k, t + 0.15); g.gain.setValueAtTime(0.08 * k, t + 1.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.connect(f).connect(g).connect(sfx);
    for (const x of [o, am]) { x.start(t); x.stop(t + 1.55); }
  },
  snarl(k = 1) { tone([[180, 0.08, 'sawtooth', 0.07 * k], [140, 0.12, 'sawtooth', 0.06 * k]]); Audio.noiseHit(900, 0.18, 0.3 * k, 'bandpass'); },
  deerCall() {
    if (!ac || !on) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
    o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 1.4;
    o.frequency.setValueAtTime(130, t); o.frequency.linearRampToValueAtTime(205, t + 0.5); o.frequency.linearRampToValueAtTime(170, t + 1.1); o.frequency.exponentialRampToValueAtTime(95, t + 1.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.1); g.gain.setValueAtTime(0.2, t + 1.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55);
    o.connect(f).connect(g).connect(sfx); o.start(t); o.stop(t + 1.6);
    Audio.noiseHit(600, 0.6, 0.08, 'bandpass');
  },
  meow() { if (!ac || !on) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = 'triangle'; o.frequency.setValueAtTime(600, t); o.frequency.linearRampToValueAtTime(900, t + 0.15); o.frequency.linearRampToValueAtTime(500, t + 0.4); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42); o.connect(g).connect(sfx); o.start(t); o.stop(t + 0.45); },
  // An animal's call (src/animalcalls.js): kind, the game's species id (VOICES); pan -1..1; k, how loud by how far; scared:
  // startled or fleeing. true if it has a voice
  animal(kind, pan = 0, k = 1, scared = false) {
    const V = VOICES[kind];
    if (!V || !ac || !on || !(k > 0.01)) return false;
    V(voiceOut(pan, Math.min(1, k), kind === 'vaca' || kind === 'cerdo' ? 2200 : 5200), ac.currentTime + 0.02, scared);
    return true;
  },
  // A skeleton's, a zombie's or a bat's sound (src/monstersounds.js): kind, the game's id (MONSTER); what, which ('step',
  // 'moan', 'flutter', 'squeak', 'hit', 'death'); pan -1..1; k, how loud by how far. How long it sounds (s), 0 if none
  monster(kind, what, pan = 0, k = 1) {
    const f = MONSTER[kind]?.[what];
    if (!f || !ac || !on || !(k > 0.01)) return 0;
    return f(voiceOut(pan, Math.min(1, k), kind === 'murcielago' ? 12000 : 7000), ac.currentTime + 0.01) || 0.3;
  },
  neigh(k = 1) { tone([[700, 0.08, 'sawtooth', 0.025 * k], [900, 0.1, 'sawtooth', 0.025 * k], [760, 0.12, 'sawtooth', 0.02 * k], [600, 0.18, 'sawtooth', 0.015 * k]]); },
  whistle() { tone([[1800, 0.12, 'sine', 0.05], [2400, 0.25, 'sine', 0.05]]); },
  // The horse (Plan F §5.4). The long whistle that gets no answer (too far): up, held, and falling away
  whistleLong() {
    if (!ac || !on) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = 'sine';
    o.frequency.setValueAtTime(1650, t); o.frequency.exponentialRampToValueAtTime(2450, t + 0.22); o.frequency.setValueAtTime(2450, t + 0.62); o.frequency.exponentialRampToValueAtTime(1750, t + 1.05);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.04); g.gain.setValueAtTime(0.05, t + 0.62); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(g).connect(sfx); o.start(t); o.stop(t + 1.15);
  },
  // A scared whinny (Plan F phase 2): shriller than the neigh, it jumps up and shakes (a fast vibrato that widens), then
  // falls away in a rough, breathy squeal. k: how loud
  whinnyScared(k = 1) {
    if (!ac || !on || !(k > 0.01)) return;
    const t = ac.currentTime, o = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(), vib = ac.createOscillator(), vd = ac.createGain();
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(820, t); o.frequency.exponentialRampToValueAtTime(1480, t + 0.12); o.frequency.setValueAtTime(1480, t + 0.34); o.frequency.exponentialRampToValueAtTime(640, t + 0.95);
    o2.frequency.setValueAtTime(1235, t); o2.frequency.exponentialRampToValueAtTime(2190, t + 0.12); o2.frequency.exponentialRampToValueAtTime(950, t + 0.95);
    vib.frequency.setValueAtTime(11, t); vib.frequency.linearRampToValueAtTime(17, t + 0.9);
    vd.gain.setValueAtTime(18, t); vd.gain.linearRampToValueAtTime(70, t + 0.9);
    vib.connect(vd); vd.connect(o.frequency); vd.connect(o2.frequency);
    f.type = 'bandpass'; f.Q.value = 2.2; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.95);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * k, t + 0.05); g.gain.setValueAtTime(0.045 * k, t + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    const g2 = ac.createGain(); g2.gain.value = 0.35;
    o.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(sfx);
    for (const x of [o, o2, vib]) { x.start(t); x.stop(t + 1.02); }
    this.snort(k * 0.5);
  },
  // A snort: air blown hard through the nostrils, a breathy hiss that falls, fluttering (the lips) at about 26 Hz.
  // k: how loud (a horse further away, quieter)
  snort(k = 1) {
    if (!ac || !on || !(k > 0.01)) return;
    const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), am = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    src.buffer = noise; f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(1100, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34 * k, t + 0.035); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    am.gain.value = 0.6; lfo.frequency.value = 26 + Math.random() * 6; depth.gain.value = 0.4;
    lfo.connect(depth).connect(am.gain);
    src.connect(f).connect(am).connect(g).connect(sfx);
    src.start(t, Math.random() * 0.4, 0.6); lfo.start(t); lfo.stop(t + 0.6);
  },
  // One hoof strike (three/actors.js plays it as each hoof lands: 2 a cycle at the trot, its diagonal pairs land
  // together; at the gallop each strike sounds its pair, a beat apart, so the four beats come from 2 calls a cycle).
  // hard: a path, stone or something built (a ringing clop: a sharp click and the shoe's knock); otherwise grass or earth
  // (a soft, low thud). k: how loud, 0..1 (another's horse further away, quieter); the walk is lighter
  hooves(gait = 1, hard = false, k = 1) {
    if (!ac || !on || !(k > 0.01)) return;
    const t = ac.currentTime, v = k * (gait === 0 ? 0.7 : 1);   // (3, the canter: its three beats are three calls a cycle, the diagonal pair in one)
    clop(t, hard, v);
    if (gait === 2) clop(t + 0.034, hard, v * 0.8);
  },
  // A sliding stop: hooves ploughing the ground, a rasp that falls and dies in about 0.6 s, with a low thump as it digs in
  skid(k = 1) {
    if (!ac || !on || !(k > 0.01)) return;
    const t = ac.currentTime, src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    src.buffer = noise; src.loop = true; f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3 * k, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    src.connect(f).connect(g).connect(sfx);
    src.start(t, Math.random() * 0.4); src.stop(t + 0.7);
    clop(t, false, k); clop(t + 0.07, false, k * 0.8);
  },
  // The cart (cart.js): its iron tyres over the ground, a bump each half metre (on stone and paths harder and higher); and the
  // wood of the shafts creaking in a turn
  rumble(hard = false, k = 1) { Audio.noiseHit(hard ? 260 + Math.random() * 90 : 150 + Math.random() * 60, 0.12, (hard ? 0.16 : 0.1) * k, 'lowpass'); if (hard && Math.random() < 0.3) Audio.noiseHit(1800, 0.02, 0.03 * k); },
  creak(k = 1) { if (!ac || !on) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime, f = 180 + Math.random() * 80; o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + 0.22); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.018 * k, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.connect(g).connect(sfx); o.start(t); o.stop(t + 0.3); },
  // Fishing: the float falls into the water, a fake bite, the splash on hooking and the reel on reeling in
  drip(k = 1) { const f = 900 + Math.random() * 500; tone([[f, 0.025, 'sine', 0.035 * k], [f * 1.6, 0.04, 'sine', 0.02 * k]]); Audio.noiseHit(2600, 0.02, 0.05 * k); },   // (a drop from a leaking roof)
  plop() { Audio.noiseHit(900, 0.12, 0.22, 'lowpass'); tone([[420, 0.05, 'sine', 0.05], [260, 0.08, 'sine', 0.04]]); },
  nibble: () => tone([[1200, 0.02, 'sine', 0.025], [1500, 0.02, 'sine', 0.02]]),
  // Fishing: the float going under (a real bite; low: a deeper one), the reel's ratchet, the line crying before it breaks
  // (for s seconds, rising) and its snap
  bob(low) { Audio.noiseHit(low ? 420 : 620, 0.16, 0.2, 'lowpass'); tone(low ? [[300, 0.06, 'sine', 0.05], [170, 0.1, 'sine', 0.05]] : [[480, 0.05, 'sine', 0.04], [320, 0.07, 'sine', 0.035]]); },
  reel(k = 0.6) { Audio.noiseHit(2300 + 900 * k, 0.018, 0.07 + 0.08 * k); },
  lineCry(s = 1) {
    if (!ac || !on) return;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), now = ac.currentTime, d = Math.max(0.15, Math.min(1.5, s));
    src.buffer = noise; src.loop = true; f.type = 'bandpass'; f.Q.value = 9;
    f.frequency.setValueAtTime(1300, now); f.frequency.exponentialRampToValueAtTime(3400, now + d);
    g.gain.setValueAtTime(0.0005, now); g.gain.exponentialRampToValueAtTime(0.16, now + d);
    src.connect(f).connect(g).connect(sfx); src.start(now); src.stop(now + d);
  },
  // A little brass bell on the tip of a rod (v: how near), and a wicker trap hauled out: water running off, the creel creaking,
  // and what is in it (n) scrabbling
  fishBell(v = 1) {
    if (!ac || !on) return;
    const t0 = ac.currentTime;
    for (const [dt, k] of [[0, 1], [0.11, 0.7], [0.2, 0.85], [0.33, 0.5]]) for (const [f, a, d] of [[2093, 0.05, 0.5], [3140, 0.03, 0.35], [5230, 0.012, 0.2]]) {
      const o = ac.createOscillator(), g = ac.createGain(), at = t0 + dt;
      o.type = 'sine'; o.frequency.value = f * (1 + dt * 0.02);
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(a * v * k, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
      o.connect(g).connect(sfx); o.start(at); o.stop(at + d + 0.02);
    }
  },
  trapRattle(n = 0) {
    Audio.splash();
    for (let i = 0; i < 3; i++) setTimeout(() => Audio.noiseHit(500 + 150 * i, 0.12, 0.1, 'bandpass'), 180 + i * 190);
    for (let i = 0; i < Math.min(9, n * 3); i++) setTimeout(() => Audio.noiseHit(2600 + Math.random() * 1800, 0.02, 0.09, 'highpass'), 260 + i * 85 + Math.random() * 40);
  },
  lineSnap() { Audio.noiseHit(3600, 0.05, 0.4, 'highpass'); tone([[900, 0.03, 'square', 0.04], [300, 0.05, 'triangle', 0.05]]); },
  // A horse drinking (a deep, round gulp) and grazing (a tear and a chew)
  glass(k = 1) { tone([[2350, 0.05, 'sine', 0.05 * k], [3120, 0.09, 'sine', 0.035 * k]]); Audio.noiseHit(5200, 0.02, 0.06 * k, 'highpass'); },   // (a pane or a bell of glass, set down or struck)
  gulp() { Audio.noiseHit(320, 0.09, 0.12, 'lowpass'); tone([[150, 0.05, 'sine', 0.045], [105, 0.08, 'sine', 0.035]]); },
  munch() { Audio.noiseHit(2600, 0.05, 0.05, 'bandpass'); setTimeout(() => Audio.noiseHit(900, 0.07, 0.04, 'bandpass'), 130); },
  wade() { Audio.noiseHit(500 + Math.random() * 300, 0.18, 0.06, 'lowpass'); },   // (a step with the water up to the knees)
  swim() { Audio.noiseHit(700 + Math.random() * 300, 0.32, 0.1, 'lowpass'); setTimeout(() => Audio.noiseHit(2600, 0.12, 0.03, 'highpass'), 60); },   // (a stroke: the water being pushed aside)
  splash() { Audio.noiseHit(1400, 0.3, 0.35, 'lowpass'); Audio.noiseHit(4000, 0.15, 0.1, 'highpass'); },
  // The ambience's beds (see BED): { wind, leaves, water, sea, murmur } 0..1 each; indoors, as through the walls
  beds(levels, indoors = false) {
    if (!ac || !on) return;
    const t = ac.currentTime;
    for (const name in BED) { const L = levels[name] || 0; if (!L && !beds[name]) continue; const b = bedOf(name); b.g.gain.setTargetAtTime(L * b.B.g * (indoors ? 0.45 : 1), t, 1.2); }
    bedLow?.frequency.setTargetAtTime(indoors ? 900 : 20000, t, 0.4);
  },
  // Somebody saying something, murmured (not words: their voice): f0 their pitch (a man about 120 Hz, a woman 210), n
  // syllables, v how loud (by how far), seed their own way of saying it
  voice(f0, n, v = 1, seed = 1) {
    if (!ac || !on || !(v > 0.02)) return;
    let s = Math.abs(Math.floor(seed)) % 233280;
    const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    let t = ac.currentTime + 0.02;
    for (let i = 0; i < n; i++) {
      const d = 0.085 + rnd() * 0.08, k = 1 + 0.12 * Math.sin(i / Math.max(1, n - 1) * Math.PI) - (i === n - 1 ? 0.1 : 0);
      syllable(t, f0 * k, d, 0.06 * v, rnd);
      t += d + (rnd() < 0.18 ? 0.09 : 0.012);
    }
  },
  // Little things of the ambience: a cricket's chirp, an owl's hoot, the forge's anvil, a dog far off, a laugh
  cricket(v = 1) { if (!ac || !on) return; let t = ac.currentTime; const f = 4200 + Math.random() * 600; for (let i = 0; i < 3; i++) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.012 * v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035); o.connect(g).connect(amb); o.start(t); o.stop(t + 0.04); t += 0.05; } },
  owl(v = 1) { if (!ac || !on) return; const t = ac.currentTime, hoot = (at, f, d) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f, at); o.frequency.linearRampToValueAtTime(f * 0.92, at + d); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.045 * v, at + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, at + d); o.connect(g).connect(amb); o.start(at); o.stop(at + d + 0.02); }; hoot(t, 420, 0.35); hoot(t + 0.55, 400, 0.22); hoot(t + 0.85, 390, 0.6); },
  anvil(v = 1) { const k = 0.95 + Math.random() * 0.1; tone([[1850 * k, 0.04, 'triangle', 0.05 * v], [2780 * k, 0.25, 'sine', 0.025 * v]]); Audio.noiseHit(3200, 0.03, 0.08 * v, 'highpass'); },
  barkFar(v = 0.4) { tone([[300, 0.06, 'sawtooth', 0.03 * v], [230, 0.08, 'square', 0.02 * v]]); Audio.noiseHit(500, 0.08, 0.1 * v, 'lowpass'); },
  laugh(v = 1, f0 = 150) { if (!ac || !on) return; let t = ac.currentTime; const n = 3 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { syllable(t, f0 * (1.15 - i * 0.04), 0.09, 0.05 * v, Math.random); t += 0.14; } },
  // Lluvia de fondo: 0 = nada, 1 = lluvia, 2 = tormenta
  // (glass: on the roof of a greenhouse, over one's head: brighter, a patter)
  rain(level, glass = false) {
    if (!ac) return;
    if (!rainSrc) {
      rainSrc = ac.createBufferSource(); rainSrc.buffer = noise; rainSrc.loop = true;
      const f = rainTone = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.4;
      rainGain = ac.createGain(); rainGain.gain.value = 0;
      rainSrc.connect(f).connect(rainGain).connect(MIX ? amb : sfx); rainSrc.start();
    }
    const v = glass ? level * 0.075 : Audio.indoors ? level * 0.02 : level * 0.06;
    rainTone.frequency.setTargetAtTime(glass ? 3600 : 1800, ac.currentTime, 0.4);
    rainGain.gain.setTargetAtTime(v, ac.currentTime, 0.8);
  },
  // Hail (time.js, more weather): level 0..1; a batch of little hard clicks every quarter of a second, scheduled ahead (no
  // node lives longer than its click). roof: on a roof over one's head, lower and hollower
  hail(level, roof = false) {
    if (!ac || !on || !noise || !(level > 0)) return;
    const now = ac.currentTime;
    if (hailNext > now + 0.1) return;
    const t0 = Math.max(now + 0.02, hailNext), v = (Audio.indoors && !roof ? 0.3 : 1) * level;
    for (let i = 0; i < HAIL_CLICKS; i++) {
      const f = roof ? 1100 + Math.random() * 1300 : 2600 + Math.random() * 2600;
      clackAt(MIX ? amb : sfx, t0 + Math.random() * 0.25, f, 0.018 + Math.random() * 0.03, (0.01 + Math.random() * 0.022) * v, roof ? 3 : 2);
    }
    hailNext = t0 + 0.25;
  },
  thunder() {
    if (!ac || !on) return;
    const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + 0.3 + Math.random() * 0.8;
    src.buffer = noise; src.loop = true; f.type = 'lowpass'; f.frequency.value = 160;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.08); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    src.connect(f).connect(g).connect(MIX ? amb : sfx); src.start(t); src.stop(t + 2.4);
  },
  // Under the water the world sounds muffled: a lowpass of about 600 Hz on the effects bus while on (diving: engine.js
  // calls it when the camera goes under or comes up), eased over a fifth of a second. The music gets its own gentler one
  // (1.6 kHz, Plan J §3.5) on the same call, so the score stays soft but clear instead of turning to mud. Both are made
  // the first time they are needed (sfx → lowpass → master, musicBus → musicLow → master)
  muffle(down) {
    if (!ac || !master) return;
    if (!lowpass) {
      if (!down) return;
      lowpass = lowPass(); musicLow = lowPass();
      sfx.disconnect(); sfx.connect(lowpass).connect(master);
      voices.disconnect(); voices.connect(lowpass);
      if (MIX) { amb.disconnect(); amb.connect(lowpass); }   // (the interface's bus stays clear: the pause's menu under the water)
      wireMusic();
    }
    lowpass.frequency.setTargetAtTime(down ? MUFFLE_HZ.sfx : 20000, ac.currentTime, 0.06);
    musicLow.frequency.setTargetAtTime(down ? MUFFLE_HZ.music : 20000, ac.currentTime, 0.06);
  },
  // The pause (src/ui/pausehub.js): the music goes on quieter and muffled, as through a wall. The effects stay (the menu's own
  // sounds are there)
  duck(down) {
    ducked = down;
    if (!ac || !master) return;
    if (!duckLow) {
      if (!down) return;
      duckLow = lowPass(); duckGain = ac.createGain();
      wireMusic();
    }
    duckLow.frequency.setTargetAtTime(down ? DUCK.hz : 20000, ac.currentTime, 0.05);
    duckGain.gain.setTargetAtTime(down ? DUCK.gain : 1, ac.currentTime, 0.05);
  },
  get ducked() { return ducked; },
  get on() { return on; },
  toggle() { on = !on; if (master) master.gain.value = on ? vol.master : 0; return on; },
  get ctx() { return ac; },
  get musicBus() { return musicBus; },
  // (the effects' bus, for voices that live in other files: enginesound.js. Its volume is Settings' effects, and the water's
  // muffle comes after it)
  get sfxBus() { return sfx; },
  get volumes() { return { ...vol }; },
  // Volumes from 0 to 1: master, music, effects and voices and ambience (voices); with optionsplus, the ambience (amb) and the interface (ui)
  // apart
  setVolumes(v) {
    Object.assign(vol, v);
    if (!ac) return;
    master.gain.value = on ? vol.master : 0;
    sfx.gain.value = vol.sfx;
    voices.gain.value = vol.voices;
    if (MIX) { amb.gain.value = vol.amb; uiBus.gain.value = vol.ui; }
    musicBus.gain.value = vol.music;
  },
};
