// The status bars at the top left (health, hunger, thirst, energy, air), for both HUDs, as in GTA V and VI. Design:
// docs/planes/gta/PLAN-D-barras-buceo.md §1 (markup and CSS in index.html, the rules in §1.3 and §1.4).
//
// Since 2026-12-28 (the owner's ask): survival icons that empty, as in DayZ, instead of the bars of GTA: thirst, hunger, warmth,
// blood and health in one row (ui/vitalicons.js draws them: white, yellow, red and blinking; little arcs for which way each
// goes). Under them, bars only for what changes in seconds: energy (stamina), a thin line, with the part of the track that
// low rest takes away drawn as a faint locked tail on the right; your fight health (red, brawl.js hp; plan C6), only while
// your guard is up in a fist fight; air (pale cyan), only under water; the horse's stamina (warm tan, Plan F §1.4 and §4.1),
// only while riding, with a tick at the 40 % it must reach again while it is winded. An icon or a row takes room only while
// it is in sight (and for the half second it takes to fade out): what is in sight sits packed from the corner, and the clock
// and the first steps under it follow (--nd-end, written here on the page).
//
// Contract:
//   main.js builds it once, before useSmartHud: game.needsBar = new NeedsBar(game) (not on the world server, so
//   callers use game.needsBar?.…); game.js calls game.needsBar?.frame() every frame, right after smartHud.frame.
//   NeedsBar is the ONLY writer of the classes nd-on, nd-off, low, zero and nd-gone (on the rows), of the
//   captions (.nd-cap, nd-tab, nd-tag), of body.uw-low and of --nd-end on the page. windows.js asks bottomAll() where to open the left window.
//   SmartHud never touches them: it calls show(id, secs), crit(id, on) and context(all, quiet), and reset() from its
//   start() and destroy() (then kick()).
//   Ids: 'hp' | 'food' | 'water' | 'temp' | 'blood' (icons) | 'en' | 'fight' | 'air' | 'horse' (bars). Their name key is 'hud.need.' + NEED_KEY[id].
//   Values read in frame(): combat.hp / HP_MAX, combat.hunger / HUNGER_MAX, needs.thirst / THIRST_MAX,
//   needs.stamina / STAMINA_MAX, needs.cap / STAMINA_MAX, needs.rest / REST_MAX, needs.air / needs.airMax,
//   horse.stam / STAM_MAX and horse.winded (src/horse.js; the horse row only while player.mount, never with ?vinculo=0).
//   body.underwater is set by the view (Track C); NeedsBar sets body.uw-low (air ≤ 30 % while the head is under).
//
// Full HUD: the icons and energy always in sight, air while under water or not yet full again, the horse whenever you ride;
// hovering the strip shows the captions (each one's name and %). Minimal HUD (body.hud-min): each on only while SmartHud keeps
// it on (show, crit), while its own rule does (warmth and blood, here: own()) or while a window or the tool wheel is open
// (context); Z held shows every one but air, with the captions; on a phone, a tap on the corner where they live does, for
// PEEK s. The first 3 times one comes on by itself (per device, Settings.v.ndSeen) and whenever it turns critical, its name
// shows by it for 2 s.
//
// Nothing here reads the DOM each frame: values are rounded to 1/200 and the page is written only when one changes (the
// sizes of the rows are read from the CSS only when the rows in sight change, or the window is resized).
import { t, onLangChange } from '../i18n.js';
import { HP_MAX, HUNGER_MAX } from '../combat.js';
import { THIRST_MAX, STAMINA_MAX, REST_MAX, AIR_MAX } from '../needs.js';
import { STAM_MAX, WINDED_CLEAR } from '../horse.js';
import { MARK } from '../horsecare.js';
import { apagada } from '../opciones.js';
import { Settings } from '../settings.js';
import { Audio } from '../audio.js';
import { glyph } from './glyphs.js';
import { ICON_IDS, iconCell, fillIcon, trendIcon, MID, BLOOD_LOW, Trends, warmth, bloodOf, iconsOff } from './vitalicons.js';

// Bar id → its i18n name key suffix (hud.need.health…)
export const NEED_KEY = { hp: 'health', fight: 'fight', food: 'hunger', water: 'thirst', en: 'energy', air: 'air', horse: 'horse', temp: 'temp', blood: 'blood' };
const GLYPH = { fight: 'person', air: 'bubbles', horse: 'horseshoe' };   // (at its left, ui/glyphs.js; energy's line has none)
const BARS = ['en', 'fight', 'air', 'horse'];   // (top to bottom, as on the page; horse: Plan F's row, #nd-horse)
const IDS = [...ICON_IDS, ...BARS], ICON = new Set(ICON_IDS), ASIDE = new Set(['air', 'horse', 'fight']);   // (ASIDE: only when it is their moment, never with Z)
// The bars that only some pages have: without their element the rest still works (a test page from before them)
const OPTIONAL = new Set(['horse', 'fight']);
// (the fight's row, made after energy's, and its look: only while it is on, in both HUDs, Tab or not)
const FIGHT_ROW = '<div class="nd-row nd-gone"><div class="nd nd-fight" id="nd-fight"><i></i></div></div>';
const FIGHT_CSS = '.nd-fight { --c: #c8553f; transition: opacity .5s ease; } .nd.nd-fight:not(.nd-on) { opacity: 0 !important; } .nd-fight:not(.nd-on) + .gl { visibility: hidden; }';
// Thresholds (shares of the bar). LOW: the bar pulses; air at LOW also darkens the vignette and beats; the horse at LOW
// pulses (SmartHud keeps it in sight then: crit)
export const LOW = { hp: 0.4, food: 0.3, water: 0.3, rest: 0.25, air: 0.3, horse: 0.2 };
const PEEK = 5, TAP_MS = 350, TAP_PX = 12;   // (a phone: s the captions stay after a tap, and what a tap is)
const TAG_SECS = 2, TAG_TIMES = 3;   // the name over a bar that comes on: for 2 s, the first 3 times
const HIT = 0.04;                    // (the share of health a blow takes for the cross to flash)
const BEAT_EVERY = 1;                // seconds between heartbeats with little air left
const LEGEND_EVERY = 0.25;           // seconds between repaints of the captions while they show
const CHANGE_SECS = 5;               // seconds blood or warmth stays in sight after a change of its state
// (the horse's: what its bar says beside it, Plan R4-2: a drop, grass, a loose shoe, a bandage)
const HORSE_MARKS = [['thirst', 'droplet'], ['hunger', 'drumgrass'], ['shoe', 'horseshoe'], ['sore', 'bandage']], MARK_LINGER = 5;
const FOLD_AFTER = 0.5;              // seconds a bar that goes keeps its row (its fade out, in index.html), before the row folds away
const q = v => Math.round(Math.max(0, Math.min(1, v)) * 200) / 200;   // (rounded to 1/200: a write only on a real change)
const now = () => performance.now() / 1000;

export class NeedsBar {
  constructor(game) {
    this.game = game;
    this.el = null;          // the elements, found on the first frame (null: this page has no strip, e.g. an old test page)
    this.until = {};         // id → until when show() keeps it on (seconds)
    this.critOn = {};        // id → crit(id, on) from SmartHud
    this.all = false;        // context: a window or the tool wheel open (every row but air)
    this.quiet = false;      // context: in a dialogue (only the critical rows)
    this.hover = false;      // the mouse over the strip (full HUD: the captions)
    this.peekUntil = 0;      // (a phone: the captions until then, after a tap)
    this.trends = new Trends();
    this.ids = IDS;          // (the bars this page has: IDS, less an OPTIONAL one without its element; find() sets it)
    this.offLang = onLangChange(() => this.kick());
    addEventListener('resize', () => { this.laySig = ''; });   // (the rows are thicker from 1536 px wide: measured again)
    this.clear();
  }

  // ---------- API (SmartHud and Combat.paint) ----------
  // Force a repaint next frame (Combat.paint, a HUD swap, a language change). The values are read each frame anyway, so
  // this writes the classes and the legend again, but keeps the timers and the name tag running
  // (Combat.paint calls it on every change of health or hunger, many times a second while working or sprinting)
  kick() { this.dirty = true; }
  // (minimal HUD) Keep bar id on for secs from now
  show(id, secs) { const T = now() + secs; if (!(this.until[id] >= T)) this.until[id] = T; }
  // (minimal HUD) Keep bar id on while on is true (critical); quiet: on, but without its name tag (health while short of
  // air: the tag goes by the air's row, which is the one that matters)
  crit(id, on, quiet = false) { this.critOn[id] = on ? (quiet ? 'quiet' : true) : false; }
  // (minimal HUD, each frame) all: a window or the tool wheel is open, every row but air shows; quiet: a dialogue, only
  // the critical rows show
  context(all, quiet) { this.all = !!all; this.quiet = !!quiet; }
  // Clear every timer and class (SmartHud.start and SmartHud.destroy call it)
  reset() {
    this.until = {}; this.critOn = {}; this.all = false; this.quiet = false;
    const el = this.el;
    if (el) {
      for (const id of this.ids) el.bar[id].classList.remove('nd-on', 'low', 'zero', 'winded', 'mid', 'cold', 'hot');
      this.untag();
    }
    document.body.classList.remove('uw-low');
    this.clear();
  }
  // (internal) everything written again from the next values, keeping what SmartHud asked for
  refresh() {
    const keep = { until: this.until, critOn: this.critOn, all: this.all, quiet: this.quiet };
    this.clear();
    Object.assign(this, keep);
    this.untag();
    document.body.classList.remove('uw-low');
  }
  // (internal) forget what was written, so the next frame writes everything again
  clear() {
    this.v = {}; this.cls = {}; this.on = {}; this.own = {}; this.wasCrit = {};
    this.arcs = {}; this.state = {}; this.pct = {};
    this.tagUntil = 0; this.uwLow = false; this.beatAt = 0;
    this.legendOn = undefined; this.legendAt = 0; this.lockW = undefined;
    this.dirty = false; this.gm = undefined; this.min = undefined;
    this.capW = undefined; this.hMarks = undefined; this.hMarkAt = {};
    this.laid = {}; this.goneAt = {}; this.at = {}; this.laySig = ''; this.tagId = null;
    this.shown = {};         // (reused each frame: the rows in sight)
  }

  // ---------- each frame ----------
  frame() {
    const g = this.game, p = g.player;
    if (!p || !g.world) return;
    if (!this.el && !this.find()) return;
    const T = now(), surv = g.gamemode === 'survival', min = !!g.smartHud;
    // (a new game mode or a HUD swap: everything written again, and no name tag left over; kicked: the classes again)
    if (this.gm !== undefined && (g.gamemode !== this.gm || min !== this.min)) this.refresh();
    else if (this.dirty) { this.dirty = false; this.cls = {}; this.lockW = undefined; this.arcs = {}; this.names(); this.legendAt = 0; }
    this.gm = g.gamemode; this.min = min;
    if (!surv) { this.setUwLow(false); this.trends.reset(); return; }   // (creative and spectator: the strip is hidden by the CSS)

    const c = g.combat, n = g.needs || {}, H = g.horse;
    const airMax = n.airMax || AIR_MAX, under = !!n.headUnder;
    const cap = Number.isFinite(n.cap) ? n.cap : STAMINA_MAX;
    const W = warmth(g);
    const val = {
      temp: W.v, blood: bloodOf(g),
      hp: c.hp / HP_MAX,
      food: c.hunger / HUNGER_MAX,
      water: Number.isFinite(n.thirst) ? n.thirst / THIRST_MAX : 1,
      en: Number.isFinite(n.stamina) ? n.stamina / STAMINA_MAX : 1,
      air: Number.isFinite(n.air) ? n.air / airMax : 1,
      horse: Number.isFinite(H?.stam) ? H.stam / STAM_MAX : 1,
      fight: Number.isFinite(g.brawl?.hp) ? g.brawl.hp / 100 : 1,
    };
    const rest = Number.isFinite(n.rest) ? n.rest / REST_MAX : 1;
    const off = this.offs(), ids = this.ids;
    off.temp = this.noTemp || !(g.body?.weatherOn || Math.abs(W.core - 37) > 0.5);   // (peaceful, or no weather on the body: no thermometer)
    const riding = !!p.mount && ids === IDS;   // (the horse row: only in the saddle, and only on a page that has it)
    const fighting = !!g.brawl?.stance;   // (the fight's: only with the guard up)

    // The fills (and a flash of the cross on a blow)
    for (const id of ids) {
      const v = q(val[id]);
      if (v === this.v[id]) continue;
      const was = this.v[id];
      this.v[id] = v;
      if (ICON.has(id)) fillIcon(this.el.bar[id], v); else this.el.fill[id].style.transform = `scaleX(${v})`;
      if (id === 'hp' && was - v >= HIT) this.hit();
    }
    // Which way each goes: the arcs
    this.trends.update(g, val, T);
    for (const id of ICON_IDS) { const a = this.trends.t[id]; if (a !== this.arcs[id]) { this.arcs[id] = a; trendIcon(this.el.bar[id], a); } }
    // The locked tail of energy: what low rest takes away from the stamina cap
    const lock = q(1 - cap / STAMINA_MAX);
    if (lock !== this.lockW) { this.lockW = lock; this.el.lock.style.width = `${(lock * 100).toFixed(1)}%`; }

    // The horse's: what hunger or thirst takes from its breath (the dim end of its track) and what its marks say
    let hSays = false;
    if (ids === IDS) {
      const C = g.horsecare, r = riding && C ? H?.ridden : null, hcap = q(r ? C.cap(r) : 1), bits = r ? C.marks(r) : 0;
      if (hcap !== this.capW) { this.capW = hcap; this.el.bar.horse.style.setProperty('--cap', hcap); }
      hSays = this.horseMarks(bits, riding, T);
    }

    // Mid (yellow), low (red, pulses) and zero (empty and hurting: quicker); the thermometer's: cold, hot, low
    for (const id of ['hp', 'food', 'water', 'blood']) this.klass(id, 'mid', val[id] <= MID[id]);
    this.klass('blood', 'low', val.blood <= BLOOD_LOW);
    this.klass('temp', 'cold', W.cls === 'cold'); this.klass('temp', 'hot', W.cls === 'hot'); this.klass('temp', 'low', W.cls === 'low');
    if (min) this.own2(g, W, val, T);
    this.klass('hp', 'low', val.hp <= LOW.hp);
    this.klass('food', 'low', val.food <= LOW.food); this.klass('food', 'zero', c.hunger <= 0);
    this.klass('water', 'low', val.water <= LOW.water); this.klass('water', 'zero', val.water <= 0);
    this.klass('en', 'low', rest <= LOW.rest || val.en <= 0);
    this.klass('air', 'low', val.air <= LOW.air); this.klass('air', 'zero', under && val.air <= 0);
    if (ids === IDS) { this.klass('horse', 'low', riding && val.horse < LOW.horse); this.klass('horse', 'winded', riding && !!H?.winded); }
    if (this.el.bar.fight) this.klass('fight', 'low', val.fight <= LOW.hp);
    for (const id of ids) this.klass(id, 'nd-off', !!off[id]);

    // Which are on (and, in the minimal HUD, which Tab shows: every bar but air)
    const tab = min && (!!g.smartHud?.on?.all || this.peeking(T));
    const airLive = under || (n.air ?? airMax) < airMax - 1e-3;
    for (const id of ids) {
      let on, own = false, critical = false;
      if (off[id] || (id === 'horse' && !riding) || (id === 'fight' && !fighting)) on = false;   // (the horse: never on foot, whatever SmartHud last asked)
      else if (!min || id === 'fight') on = id === 'air' ? airLive : true;
      else {
        critical = !!this.critOn[id];
        own = critical || (this.until[id] || 0) > T || (id === 'horse' && hSays);
        // (a window, the tool wheel or Z: every one but air; the horse's, only in the saddle: above)
        on = critical || (!this.quiet && (own || (this.all && !ASIDE.has(id)) || (this.all && id === 'horse') || (tab && id !== 'air')));
        // (its name by it: when it turns critical, and the first times it comes on by itself)
        if (on && critical && !this.wasCrit[id]) { if (this.critOn[id] !== 'quiet') this.nameTag(id, T); }
        else if (on && own && !this.own[id] && this.seenTimes(id) < TAG_TIMES) { this.countSeen(id); this.nameTag(id, T); }
      }
      this.wasCrit[id] = critical && on;
      this.own[id] = own && on;
      this.klass(id, 'nd-on', on);
      this.on[id] = on;
    }
    if (this.tagId && (T > this.tagUntil || !this.on[this.tagId])) this.untag();
    // The captions: with Z held or after a tap (minimal HUD), or the mouse over the strip (full HUD)
    const legend = min ? tab : this.hover;
    if (legend !== this.legendOn) { this.legendOn = legend; this.legendAt = 0; this.el.root.classList.toggle('nd-tab', legend); }
    if (legend && T >= this.legendAt) { this.legendAt = T + LEGEND_EVERY; this.paintCaps(val, rest, W); }
    const shown = this.shown;
    for (const id of ids) shown[id] = !off[id] && this.on[id];
    this.lay(shown, T);

    // Little air left under water: the vignette closes in and a soft heartbeat, once a second
    const uwLow = under && val.air <= LOW.air && !off.air;
    this.setUwLow(uwLow);
    if (uwLow && g.mode === 'play' && T >= this.beatAt) { this.beatAt = T + BEAT_EVERY; heartbeat(); }   // (not over the pause menu)
  }

  // Warmth and blood come into sight by themselves (the others: SmartHud): the thermometer while the cold or the heat changes
  // what you can do (the body chip's own answer, with its hysteresis: ui/bodychip.js) or the body is off its temperature; the
  // drop while a wound bleeds, or with much blood lost; and each for a while when its state changes
  own2(g, W, val, T) {
    const talk = g.bodyChip, weather = talk?.cond?.cold || talk?.cond?.hot, bleeds = (g.combat?.wounds?.bleeding?.() || 0) > 0.02;
    this.crit('temp', W.cls === 'low'); this.crit('blood', val.blood <= BLOOD_LOW);
    if (weather || W.cls) this.show('temp', 1.5);
    if (bleeds) this.show('blood', 1.5);
    this.change('temp', W.cls, T); this.change('blood', val.blood <= BLOOD_LOW ? 2 : val.blood <= MID.blood ? 1 : 0, T);
  }
  change(id, state) { if (this.state[id] !== undefined && state !== this.state[id]) this.show(id, CHANGE_SECS); this.state[id] = state; }
  // Does the thermometer say the cold and the heat (then the chip under it need not: ui/bodychip.js)
  get thermo() { return !!this.el && !this.noTemp; }
  // (a phone) The captions after a tap
  peeking(T = now()) { return T < this.peekUntil; }

  // The marks on the horse's row: each while what it says holds and MARK_LINGER s after it ends (drawn fainter). Whether any
  // is in sight
  horseMarks(bits, riding, T) {
    const el = this.el.marks, at = this.hMarkAt;
    let on = 0, gone = 0;
    if (!bits && this.hMarks === 0) return false;
    for (let i = 0; i < HORSE_MARKS.length; i++) {
      const k = HORSE_MARKS[i][0], b = MARK[k];
      if (bits & b) { on |= b; at[k] = T; } else if (riding && at[k] !== undefined && T - at[k] < MARK_LINGER) gone |= b; else at[k] = undefined;
    }
    const sig = on * 256 + gone;
    if (sig !== this.hMarks && el) {
      this.hMarks = sig;
      el.innerHTML = HORSE_MARKS.map(([k, g]) => ((on | gone) & MARK[k] ? glyph(g, `nd-mk mk-${k}${on & MARK[k] ? '' : ' going'}`) : '')).join('');
    }
    return (on | gone) !== 0;
  }

  // ---------- inside ----------
  find() {
    const $ = id => document.getElementById(id), root = $('needs');
    if (!root) return false;
    const bar = {}, fill = {}, row = {};
    const ids = [];
    const icons = $('nd-icons');
    if (!icons) return false;   // (a page from before the icons)
    if (!icons.children.length) icons.innerHTML = ICON_IDS.map(iconCell).join('');
    // (the fight's row: made here, under energy's, with its look)
    if (!$('nd-fight') && $('nd-en')?.parentElement) {
      $('nd-en').parentElement.insertAdjacentHTML('afterend', FIGHT_ROW);
      if (!$('nd-fight-css')) { const st = document.createElement('style'); st.id = 'nd-fight-css'; st.textContent = FIGHT_CSS; document.head.append(st); }
    }
    for (const id of IDS) {
      bar[id] = $('nd-' + id); fill[id] = ICON.has(id) ? bar[id] : bar[id]?.querySelector('i'); row[id] = ICON.has(id) ? bar[id] : bar[id]?.parentElement;
      if (fill[id]) ids.push(id); else if (!OPTIONAL.has(id)) return false;
    }
    this.ids = ids.length === IDS.length ? IDS : ids;
    for (const id of ids) if (!ICON.has(id)) {
      if (GLYPH[id] && !row[id].querySelector('.gl')) bar[id].insertAdjacentHTML('afterend', glyph(GLYPH[id]));
      if (!row[id].querySelector('.nd-cap')) row[id].insertAdjacentHTML('beforeend', '<span class="nd-cap"><small></small><b></b></span>');
    }
    const cap = {};
    for (const id of ids) cap[id] = { b: row[id].querySelector('.nd-cap b'), name: row[id].querySelector('.nd-cap small') };
    let marks = row.horse?.querySelector('.nd-marks') || null;
    if (row.horse && !marks) { marks = document.createElement('span'); marks.className = 'nd-marks'; row.horse.append(marks); }
    // (a winded horse gallops again at WINDED_CLEAR: its tick goes there, index.html .nd-horse.winded)
    bar.horse?.style.setProperty('--nd-wind', `${WINDED_CLEAR * 100}%`);
    this.el = { root, icons, bar, fill, row, marks, cap, lock: bar.en.querySelector('u') };
    if (!this.el.lock) { this.el = null; return false; }
    this.names();
    root.addEventListener('mouseenter', () => { this.hover = true; });
    root.addEventListener('mouseleave', () => { this.hover = false; });
    this.taps();
    return true;
  }
  // The needs turned off by a URL switch (src/opciones.js): never in sight, their row folded away
  offs() {
    if (!this.offCache) {
      const noStam = apagada('aguante'), noRest = apagada('cansancio');
      // (energy shows rest too: it hides only when both stamina and rest are off)
      this.noTemp = iconsOff().temp;
      this.offCache = { blood: iconsOff().blood, water: apagada('sed'), en: noStam && noRest, air: apagada('buceo'), horse: apagada('vinculo') };
    }
    return this.offCache;
  }
  // Toggle a class only when the answer changes
  klass(id, cls, on) {
    const k = id + cls;
    if (this.cls[k] === on) return;
    this.cls[k] = on;
    this.el.bar[id].classList.toggle(cls, on);
  }
  // A blow: the cross flashes once
  hit() {
    const c = this.el.bar.hp.classList;
    c.remove('hit'); void this.el.bar.hp.offsetWidth; c.add('hit');   // (one layout a blow: the animation again from its start)
  }
  // Its name by it, for TAG_SECS: under an icon, right of a bar
  nameTag(id, T) {
    if (this.tagId !== id) { this.untag(); this.tagId = id; this.el.row[id].classList.add('nd-tag'); }
    this.tagUntil = T + TAG_SECS;
  }
  untag() { if (this.tagId) { this.el?.row[this.tagId].classList.remove('nd-tag'); this.tagId = null; } }
  // The names of the captions (made once, and again in another language)
  names() { if (this.el) for (const id of this.ids) this.el.cap[id].name.textContent = t('hud.need.' + NEED_KEY[id]); }
  // (a phone) A quick tap on the corner where the icons live shows them all with their captions for PEEK s, whether any was in
  // sight or not. It only listens: a finger that drags from there still turns the camera, and the buttons keep their taps
  taps() {
    let at = null;
    addEventListener('pointerdown', e => {
      at = null;
      if (e.pointerType === 'mouse' || !document.body.classList.contains('mobile') || this.game.mode !== 'play' || this.game.gamemode !== 'survival') return;
      if (e.target.closest?.('button, input, #touch > *, #prompt, .win')) return;
      const cs = getComputedStyle(document.body), x = this.el.root.getBoundingClientRect().left, px = k => parseFloat(cs.getPropertyValue(k)) || 0;
      if (e.clientX < x + 5 * px('--vi') + 60 && e.clientY < px('--nd-y') + px('--vi') + 24) at = { x: e.clientX, y: e.clientY, T: e.timeStamp, id: e.pointerId };
    }, true);
    addEventListener('pointerup', e => {
      if (!at || e.pointerId !== at.id) return;
      if (e.timeStamp - at.T < TAP_MS && Math.hypot(e.clientX - at.x, e.clientY - at.y) < TAP_PX) this.peekUntil = this.peeking() ? 0 : now() + PEEK;   // (again: put away)
      at = null;
    }, true);
  }
  // Which rows take room: the bars in sight, and for FOLD_AFTER more the ones fading out, so the bars in sight sit packed
  // from the corner down. Written only on a change: the rows (.nd-gone), where the strip ends (--nd-end, on the page: the
  // clock and the first steps go under it, index.html) and the name tag's place
  lay(shown, T) {
    let sig = this.legendOn ? 'c' : this.tagId && ICON.has(this.tagId) ? 't' : '';
    for (const id of this.ids) {
      if (shown[id]) { this.laid[id] = true; this.goneAt[id] = undefined; }
      else if (this.laid[id]) { this.goneAt[id] ??= T + FOLD_AFTER; if (T >= this.goneAt[id]) this.laid[id] = false; }
      if (!this.laid[id]) this.goneAt[id] = undefined;
      sig += this.laid[id] ? '1' : '0';
    }
    if (sig === this.laySig) return;
    this.laySig = sig;
    const m = this.metrics();
    let y = 0;
    for (const id of this.ids) {
      this.el.row[id].classList.toggle('nd-gone', !this.laid[id]);
      if (this.laid[id] && !ICON.has(id)) y += this.rowH(id, m) + m.gap;
    }
    // (the row of icons: with what their captions take while they show)
    const any = ICON_IDS.some(id => this.laid[id]), cap = this.legendOn ? m.capAll : this.tagId && ICON.has(this.tagId) ? m.capName : 0;
    this.el.icons.style.height = any ? `${m.icon + cap}px` : '0px';
    this.el.icons.style.marginBottom = any ? `${m.gap}px` : '0px';
    if (any) y += m.icon + cap + m.gap;
    // (nothing in sight: --hud-top, 8 px under it, is the corner)
    document.documentElement.style.setProperty('--nd-end', `${y ? m.y + y - m.gap : m.y - 8}px`);
  }
  // The sizes of the strip, from the CSS (whole pixels: index.html)
  metrics() {
    const cs = getComputedStyle(document.body), px = k => parseFloat(cs.getPropertyValue(k)) || 0;
    return { y: px('--nd-y'), h: px('--nd-r') || px('--nd-h'), gap: px('--nd-gap'), en: px('--nd-rl') || 12, icon: (px('--vi') || 28) + 12, capAll: 30, capName: 15 };   // (12: room for the arcs under them)
  }
  rowH(id, m) { return id === 'en' ? m.en : m.h; }
  // Where the strip ends (page y) with the rows an open window shows (every bar but air and the horse, and those two while
  // they are in sight), or 0 when there is no strip (creative, spectator): windows.js opens the left window under it, and
  // keeps windows off it
  bottomAll() {
    if (this.game.gamemode !== 'survival' || !document.getElementById('needs')) return 0;
    const m = this.metrics(), off = this.offs();
    let y = m.icon + m.gap;
    for (const id of BARS) if (this.ids.includes(id) && !off[id] && ((id !== 'air' && id !== 'horse' && id !== 'fight') || this.on[id] || (id === 'horse' && !!this.game.player?.mount))) y += this.rowH(id, m) + m.gap;
    return y ? m.y + y - m.gap : 0;
  }
  setUwLow(on) {
    if (on === this.uwLow) return;
    this.uwLow = on;
    document.body.classList.toggle('uw-low', on);
  }
  seenTimes(id) { return Settings.v.ndSeen?.[id] || 0; }
  countSeen(id) {
    const s = Settings.v.ndSeen && typeof Settings.v.ndSeen === 'object' ? Settings.v.ndSeen : (Settings.v.ndSeen = {});
    s[id] = (s[id] || 0) + 1;
    Settings.store();
  }
  // The captions: what each has left (the thermometer: the body's temperature; energy, with its rest)
  paintCaps(val, rest, W) {
    const pct = v => t('hud.need.pct', { pct: Math.round(Math.max(0, Math.min(1, v)) * 100) });
    for (const id of this.ids) {
      if (!this.on[id]) continue;
      const s = id === 'temp' ? t('hud.need.deg', { c: fmtDeg(W.core) }) : id === 'en' && !apagada('cansancio') ? `${pct(val.en)} · ${t('hud.need.rest', { pct: Math.round(rest * 100) })}` : pct(val[id]);
      if (s !== this.pct[id]) { this.pct[id] = s; this.el.cap[id].b.textContent = s; }
    }
  }
}
const fmtDeg = c => new Intl.NumberFormat(document.documentElement.lang || 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(c);

// A soft heartbeat (lub-dub): low and short filtered noise
function heartbeat() {
  try {
    Audio.noiseHit(70, 0.09, 0.22, 'lowpass');
    setTimeout(() => Audio.noiseHit(60, 0.08, 0.14, 'lowpass'), 170);
  } catch { /* no sound: the vignette says it */ }
}
