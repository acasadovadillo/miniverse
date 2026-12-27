// The interface during the game: the interaction prompt, dialogues, the place's name and the fade to black.
// The lines and questions of say, ask and askText are GTA subtitles, as in a talk (talk.js): the speaker's name in their
// colour and the line, at the bottom in the middle (social.js subtitle), no box and no portrait. A line lasts by its length
// (readTime, counted while playing) and E, Space or a click skips it; a question's options are the talk's rows at the
// bottom right (ui/talkui.js, #ask-list), its text up as the subtitle meanwhile. dialogOpen: a line or a question is up
// (what waits for it keeps waiting); asking: a question, which keeps the player still and the cursor free. A line alone
// does not stop the player: who wants that sets game.busy. One at a time: what comes meanwhile waits its turn
import { Audio } from '../audio.js';
import { t, fmt } from '../i18n.js';
import { chip } from './frontend.js';
import { showKey, onKeysChange } from '../keymap.js';
import { keyProse } from './keytexts.js';
import { feed, KINDS } from './feed.js';
import { glyph } from './glyphs.js';
import { HudLog } from './hudlog.js';
import { accent } from './skin.js';
import { tkStyle, tkRow, nameColor } from './talkui.js';
import { safeEdges } from './routemark.js';
const PHONE_KEY = { E: 'touch.e', X: 'touch.x' };   // (a prompt's key, on a phone: the name of its button)

const $ = id => document.getElementById(id);
let shownCoords = null, shownHint = null, shownHintKey, shownHint2, shownHint3, shownClock = null, dialog = null;
let shownKey2, shownKey3, hintRaw = null, hintText = null;   // (hintRaw, hintText: the hint as given, and with the player's keys)
onKeysChange(() => { hintRaw = shownHint = shownHint2 = shownHint3 = null; });

// ---------- the subtitles of say, ask and askText ----------
const READ_MIN = 2.2, READ_MAX = 14, QUESTION = 1e6;   // s: a line of say (longer than a talk's: a page of the diary); a question's stays
export const readTime = text => Math.max(READ_MIN, Math.min(READ_MAX, 1.8 + String(text).length / 15));
const OTHER = 'var(--ink-2, #d8c8a8)';   // (a name that is nobody's: the board, a title)
const waiting = [];   // what wants the screen after the line or question up now
let ticking = false, askEl = null;
const whoOf = name => String(name ?? '').split('  ')[0];   // (without the hearts after it)
function colorOf(name) {
  const who = whoOf(name), me = hud.subs?.game?.player;
  if (me && who === me.name) return accent.color;
  const look = hud.faces[who];
  return look ? nameColor(look.cloth) : OTHER;
}
// d's line as the subtitle (one at a time), and still there while it lasts if something else cleared it
function line(d) { const S = hud.subs; if (!S || !d.text) return; S.subtitle(''); S.subtitle(d.text, d.life, { who: whoOf(d.name), color: colorOf(d.name) }); }
function keep(d) { const S = hud.subs, who = whoOf(d.name); if (S && d.text && !S.subLines.some(l => l.text === d.text && l.who === who)) S.subtitle(d.text, d.dur ? Math.max(0.3, d.dur - d.t) : d.life, { who: whoOf(d.name), color: colorOf(d.name) }); }
function unline(d) {   // (only d's: a line said meanwhile by somebody else stays)
  const S = hud.subs, who = whoOf(d.name);
  if (!S || !d.text || !S.subLines.some(l => l.text === d.text && l.who === who)) return;
  S.subLines = S.subLines.filter(l => !(l.text === d.text && l.who === who));
  S.paintSub();
}
// Now, or when what is up is over
function open(start) { if (dialog) waiting.push(start); else start(); }
function close() {
  dialog = null;
  rows(null);
  const n = waiting.shift();
  if (n) n();
}
// Each frame while something is up: the line's time runs while playing (not in the pause, nor in a menu screen)
function run() { if (!ticking) { ticking = true; requestAnimationFrame(tick); } }
function tick(now) {
  const d = dialog;
  if (!d) { ticking = false; return; }
  const dt = Math.min(0.1, Math.max(0, (now - (d.at ?? now)) / 1000));
  d.at = now;
  if (document.body.classList.contains('playing')) {
    keep(d);
    if (d.dur && (d.t += dt) >= d.dur) d.next(true);
  }
  requestAnimationFrame(tick);
}
// The question's rows (ui/talkui.js), or null: none
function rows(list, sel = 0, hover, pick) {
  if (typeof document === 'undefined') return [];
  document.body.classList.toggle('ask-on', !!list);
  if (!askEl && !list) return [];
  if (!askEl) { tkStyle(); askEl = document.createElement('div'); askEl.id = 'ask-list'; askEl.className = 'tk-list'; askEl.setAttribute('role', 'listbox'); document.body.append(askEl); }
  askEl.classList.toggle('on', !!list);
  if (!list) return [];   // (the last ones fade where they were)
  const els = list.map((text, i) => (text instanceof HTMLElement ? text : tkRow(text, i, hover, pick)));
  askEl.replaceChildren(...els);
  els.forEach((r, k) => r.classList.toggle('sel', k === sel));
  return els;
}

// The prompt in sight
const prompt = { el: null, sig: '', chips: [], follow: false, x: NaN, y: NaN, w: 0, h: 0, held: null, heldK: 0 };
const one = { key: 'E', text: '' }, single = [one], none = [];
addEventListener('resize', () => { prompt.w = 0; });
// An amount of money in el, with the coin after it
function coins(el, n) {
  if (!el) return;
  if (!el.querySelector('.gl')) el.innerHTML = `<span></span>${glyph('coin')}`;
  el.firstChild.textContent = fmt.num(Number(n) || 0);
}
const BIG_GAP = 20, BIG_HOLD = 3000, BIG_OUT = 700;
let bigAt = -Infinity, bigT = 0, bigOut = 0;
function big(title, sub) {
  const el = $('title-msg');
  el.textContent = '';
  for (const [tag, text] of [['b', title], ['i', ''], ['span', sub]]) { const e = document.createElement(tag); e.textContent = text; el.append(e); }
  el.classList.remove('out'); el.hidden = false;
  bigAt = performance.now() / 1000;
  clearTimeout(bigT); clearTimeout(bigOut);
  bigT = setTimeout(() => el.classList.add('out'), BIG_HOLD);
  bigOut = setTimeout(() => { el.hidden = true; }, BIG_HOLD + BIG_OUT);
}

const cat = [0, 0];   // (prompt's point, moved so the key sits on it: reused)
export const hud = {
  get dialogOpen() { return !!dialog; },
  faces: {},   // nombre → aspecto: their face in the Brief tab (ui/brief.js) and the colour of their name in the subtitles
  subs: null,  // the subtitles and the voices (social.js Social, which sets itself here)
  log: new HudLog(),   // (the last lines said and the last notices: the pause's Brief tab)

  feed,        // the lines above the minimap (ui/feed.js); toast() is its old door

  // What the keys do here: up to three rows, each a key and a text ([{ key: 'E', text, hold?, dim? }]; a key of chip(),
  // ui/frontend.js: 'E', 'mouse:l'…), or one text (a string, the old form: one row with key). hold: that key has to be held
  // (its chip has a ring: promptHold). at: [x, y] on the screen, beside which it goes (ui/prompts.js: the thing aimed at, or
  // the cursor); without it, at the bottom, in the middle. The page is written only when the rows change or it moves a pixel
  // head: whose rows they are, over them (a neighbour: talk.js focus), { name, tier, hearts, doing, mood }
  // (its chips drawn again at the next prompt(): the keys' names changed, ?mando's pad glyphs)
  promptRefresh() { prompt.sig = ''; },
  // (a row's key as a chip; on a phone the keys that have a button of their own on the screen say the button's name, as
  // «Action» for E: mobile.js MAIN)
  keyChip(key, hold = false) {
    const el = chip(key, hold), w = PHONE_KEY[key];
    if (w && document.body.classList.contains('mobile') && el.firstChild?.nodeType === 3) { el.firstChild.nodeValue = t(w); el.classList.add('word'); }
    return el;
  },
  // (centre: at is the point of the thing itself, and the first row's key goes right on it, its text to its right, as GTA VI
  // does on a door's handle: a phone's rows, ui/prompts.js)
  prompt(rows, at = null, key = 'E', head = null, centre = false) {
    if (typeof rows === 'string' || rows === null || rows === undefined) { one.key = key; one.text = rows || ''; rows = rows ? single : none; }
    const P = prompt, el = P.el ||= $('prompt');
    let sig = head && rows.length ? `${head.name}\u0001${head.tier}\u0001${head.hearts}\u0001${head.doing}\u0001${head.mood}\u0003` : '';
    for (const r of rows) sig += `${r.key}\u0001${r.text}\u0001${r.hold ? 1 : 0}${r.dim ? 1 : 0}\u0002`;
    if (sig !== P.sig) {
      P.sig = sig;
      el.classList.toggle('show', !!rows.length);
      document.body.classList.toggle('prompt-on', !!rows.length);
      if (rows.length) this.paintPrompt(rows, head);   // (none: the last ones fade where they were)
    }
    if (!rows.length) return;
    const follow = !!at;
    if (follow !== P.follow) { P.follow = follow; P.x = P.y = NaN; el.classList.toggle('follow', follow); if (!follow) el.style.transform = ''; }
    if (!follow) return;
    if (!P.w) {   // (measured once per content, not per frame; and where the first key's centre is in the box)
      P.w = el.offsetWidth; P.h = el.offsetHeight;
      const k = P.chips?.[0]?.el, b = el.getBoundingClientRect(), r = k?.getBoundingClientRect();
      P.cx = r ? r.left - b.left + r.width / 2 : 0; P.cy = r ? r.top - b.top + r.height / 2 : 0;
    }
    if (centre) { cat[0] = at[0] - P.cx; cat[1] = at[1] - P.cy; at = cat; }
    const safe = 24 * Math.max(0.85, Math.min(1.3, innerHeight / 1080));
    let lo = safe, hi = innerWidth - P.w - safe, top = safe, bot = innerHeight - P.h - safe;
    // (a phone: out of the notches, and off the joystick at the bottom left and the column of buttons on the right, as wide
    // as the minimap, mobile.js #tcol; the safe areas are read once per resize, routemark.js. Up and down: under the minimap
    // and the objective at the top corners, and over the row of square buttons and the home bar at the bottom: its top is
    // 12 + 44 + 8 px over the safe bottom)
    const E = safeEdges();
    if (E.phone) { top = Math.max(top, 120); bot = Math.min(bot, innerHeight - E.b - 64 - P.h); }
    const y = Math.round(Math.max(top, Math.min(bot, at[1])));
    if (E.phone) {
      const low = innerHeight - E.b - y - P.h;   // (px from the bottom of the box to the safe bottom)
      lo = Math.max(lo, E.l + 12 + (low < 140 ? 150 : 0));
      hi = Math.min(hi, innerWidth - E.r - 10 - (parseFloat(document.documentElement.style.getPropertyValue('--mm')) || 104) - 10 - P.w);
    }
    const x = Math.round(Math.max(lo, Math.min(hi, at[0])));
    if (x !== P.x || y !== P.y) { P.x = x; P.y = y; el.style.transform = `translate3d(${x}px, ${y}px, 0)`; }
  },
  paintPrompt(rows, head = null) {
    const P = prompt, box = $('prompt-text');
    box.textContent = '';
    if (head) {
      const el = document.createElement('div'), add = (tag, text, cls = '') => { if (!text) return; const q = document.createElement(tag); q.textContent = text; q.className = cls; el.append(q); };
      el.className = 'pr-head';
      add('b', head.name);
      add('span', [head.tier, head.hearts].filter(Boolean).join(' '));
      add('small', [head.doing, head.mood].filter(Boolean).join(' · '));
      box.append(el);
    }
    P.chips = rows.map(r => {
      // (on a phone the row is the button, mobile.js: its key as the plain letter, as a pad's glyph, not the column's word)
      const phone = document.body.classList.contains('mobile');
      const row = document.createElement('div'), k = phone ? chip(r.key, !!r.hold) : this.keyChip(r.key, !!r.hold), text = document.createElement('span');
      row.className = r.dim ? 'pr dim' : 'pr';
      row.dataset.key = r.key;
      text.textContent = r.text;
      row.append(k, text);
      box.append(row);
      return { key: r.key, el: k, hold: !!r.hold };
    });
    P.w = 0;
    if (P.held) this.promptHold(P.held, P.heldK);
  },
  // (it goes to another thing: a short fade, so it does not look like a jump)
  promptFade() { prompt.el?.animate?.([{ opacity: 0.2 }, { opacity: 1 }], { duration: 120, easing: 'ease-out' }); },
  // The key of a row, being held: its ring at k (0 to 1), or let go of (k < 0: it empties). done: it filled, a white flash.
  // Returns whether that key has a row in sight
  promptHold(key, k, done = false) {
    const P = prompt, c = P.sig ? P.chips.find(c => c.key === key && c.hold) || P.chips.find(c => c.key === key) : null;   // (a key in two rows, a tap and a hold: the hold's)
    P.held = c && k >= 0 && !done ? key : null; P.heldK = k;
    if (!c) return false;
    const n = k < 0 ? 0 : Math.round(Math.min(1, k) * 100);
    if (n && !c.el.querySelector('.ring')) { const full = this.keyChip(key, true); full.className = c.el.className + ' hold'; c.el.replaceWith(full); c.el = full; }   // (a tap key that can also be held: its ring comes with the hold)
    if (c.n !== n || done) {
      c.n = n;
      c.el.classList.toggle('filling', k >= 0 && !done);   // (no transition while it fills; emptying, 0.15 s)
      c.el.style.setProperty('--p', done ? 0 : n / 100);
      if (done) c.el.animate?.([{ filter: 'brightness(1.8)', boxShadow: '0 0 14px #fff' }, { filter: 'none', boxShadow: 'none' }], { duration: 220 });
    }
    return true;
  },

  // Name of the place (the full interface; the minimal one has its card, smarthud.js); with flash, it stands out for a
  // moment
  place(text, flash = false) {
    $('place-name').textContent = text;
    if (flash) $('place').animate([{ transform: 'scale(1.15)', borderColor: '#fff3c0' }, { transform: 'scale(1)' }], { duration: 600, easing: 'ease-out' });
  },
  money(n) { coins($('money'), n); },
  coins,
  // The time, and the glyph of the weather after it
  clock(text, sky) {
    const el = $('clock');
    if (shownClock === null) { el.textContent = ''; el.append(document.createElement('span')); el.insertAdjacentHTML('beforeend', '<i></i>'); }
    if (shownClock?.text !== text) el.firstChild.textContent = text;
    if (shownClock?.sky !== sky) el.lastChild.innerHTML = glyph(sky);
    shownClock = { text, sky };
  },
  // key: the key on its label (undefined: the click, as always; '': none; 'Q'…: that one)
  // (the keys, and those its words name, as the player has them: keymap.js showKey, keytexts.js)
  hint(text, key, key2, text2, key3, text3) {
    if (key) key = showKey(key);
    if (text2) key2 = showKey(key2);
    if (text3) key3 = showKey(key3);
    if (text !== hintRaw) { hintRaw = text; hintText = keyProse(text); }
    text = hintText;
    if (text === shownHint && key === shownHintKey && text2 === shownHint2 && text3 === shownHint3 && (!text2 || key2 === shownKey2) && (!text3 || key3 === shownKey3)) return;
    // (a second key and its words, after the first: R and the bait, fishing.js; a third: G and the glovebox, a passenger's, vehicles.js)
    const more = (id, k, tx) => {
      let el = $(id);
      if (!el && tx) { el = document.createElement('span'); el.id = id; el.className = 'hint-more'; el.append(document.createElement('kbd'), document.createElement('span')); $('hint').append(el); }
      if (el) { el.style.display = tx ? '' : 'none'; if (tx) { el.firstChild.textContent = k; el.lastChild.textContent = tx; } }
    };
    if (text2 !== shownHint2 || key2 !== shownKey2) { shownHint2 = text2; shownKey2 = key2; more('hint-more', key2, text2); }
    if (text3 !== shownHint3 || key3 !== shownKey3) { shownHint3 = text3; shownKey3 = key3; more('hint-more3', key3, text3); }
    shownHint = text; shownHintKey = key;
    $('hint').classList.toggle('show', !!text);
    if (text) $('hint-text').textContent = text;
    const click = $('hint').querySelector('kbd[data-i18n]');
    let own = $('hint-key');
    if (key !== undefined && !own) { own = document.createElement('kbd'); own.id = 'hint-key'; click?.after(own); }
    if (click) click.style.display = key !== undefined ? 'none' : '';   // (kbd is inline-block: hidden would not hide it)
    const word = document.body.classList.contains('mobile') ? 'key.tap' : 'key.click';   // (a phone has no mouse: a tap does it)
    if (click && click.dataset.i18n !== word) { click.dataset.i18n = word; click.textContent = t(word); }
    if (own) { own.style.display = key ? '' : 'none'; own.textContent = key || ''; }
  },
  coords(xy) {
    const text = xy ? `${xy[0]}, ${xy[1]}` : '';
    if (text !== shownCoords) { shownCoords = text; $('coords').textContent = text; }
  },

  // Lines said by name, one after another as subtitles; resolves after the last one. e: who says them, if known (their voice;
  // else found by name: social.js speak)
  say(name, lines, { e = null } = {}) {
    const list = (Array.isArray(lines) ? lines : [lines]).filter(l => l != null && l !== '').map(String);
    return new Promise(resolve => open(() => {
      let i = 0;
      const d = dialog = { name, text: '', t: 0, dur: 0, life: 0 };
      const show = () => {
        d.text = list[i]; d.t = 0; d.dur = readTime(d.text); d.life = d.dur + 0.3;
        line(d); hud.log.say(name, d.text);
        try { hud.subs?.speak(name, d.text, e); } catch { /* (no voice) */ }
      };
      d.next = auto => {
        if (dialog !== d) return;
        if (!auto) Audio.blip();
        unline(d);
        if (++i < list.length) { show(); return; }
        close(); resolve();
      };
      if (!list.length) { close(); resolve(); return; }
      show(); run();
    }));
  },
  // A question with options; returns the index chosen. It is chosen with the mouse, arrows, W/S or numbers, and confirmed with E,
  // Space, Enter or a click on the row. timeout (s): with nothing picked by then, option pick (law.js: an arrest does not wait for
  // ever)
  ask(name, text, options, { timeout = 0, pick = 0 } = {}) {
    return new Promise(resolve => open(() => {
      let sel = 0;
      const d = dialog = { name, text: String(text ?? ''), life: QUESTION };
      if (hud.faces[whoOf(name)]) hud.log.say(name, d.text);   // (somebody asks: what they say with it; not a menu's question)
      line(d);
      const paint = () => els.forEach((r, k) => { r.classList.toggle('sel', k === sel); r.setAttribute('aria-selected', k === sel); });
      d.move = dd => { sel = (sel + dd + options.length) % options.length; paint(); Audio.blip(); };
      d.pick = i => { if (i < options.length) { sel = i; d.next(); } };
      d.next = () => { if (dialog !== d) return; Audio.blip(); unline(d); close(); resolve(sel); };
      const els = rows(options.map(String), 0, i => { if (i !== sel) { sel = i; paint(); } }, d.pick);
      paint();
      if (timeout > 0) setTimeout(() => { if (dialog === d) { sel = pick; d.next(); } }, timeout * 1000);
      run();
    }));
  },
  // Asks for a text (a name): it is typed and accepted with Enter or with the button. If left empty, def.
  askText(name, text, def = '') {
    return new Promise(resolve => open(() => {
      const d = dialog = { name, text: String(text ?? ''), life: QUESTION, move() {}, pick() {}, next() {} };   // (it only closes by accepting)
      line(d);
      const row = document.createElement('div'), input = document.createElement('input'), ok = chip(t('common.ok'));
      row.className = 'tk field sel';
      Object.assign(input, { type: 'text', maxLength: 16, value: def, autocomplete: 'off' });
      input.setAttribute('aria-label', d.text);
      row.append(input, ok);
      const done = () => { if (dialog !== d) return; const v = input.value.trim() || def; Audio.blip(); unline(d); close(); resolve(v); };
      ok.onpointerdown = e => { if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); done(); };
      input.onpointerdown = e => e.stopPropagation();
      input.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); done(); } };
      rows([row]);
      run();
      setTimeout(() => input.focus(), 30);
    }));
  },
  get asking() { return !!dialog?.move; },
  get saying() { return !!dialog && !dialog.move; },
  next() { dialog?.next(); },
  // The left button while something is up: it skips a line; a question is answered on its rows (with the pointer caught, in
  // first person and no cursor, the click takes the one picked)
  click() { if (dialog && (!dialog.move || document.pointerLockElement)) dialog.next(); },
  // All of it gone (the game over): what was waiting too, and nobody's promise is kept
  closeDialog() { const d = dialog; waiting.length = 0; dialog = null; if (d) unline(d); rows(null); },

  // A big text in the middle of the screen (/title), which goes away by itself
  title(text) { big(text, ''); },
  // A big message in the middle for what happens seldom: a new day, a level, a record, the first time in a place. One every
  // BIG_GAP seconds at most, and never over a dialogue, the tool wheel or a menu: then it is not shown (false), and who
  // asks says it in the feed. line: that line of the feed, if given (it is pushed here)
  big({ title, sub = '', line = '', kind = 'good' }) {
    const T = performance.now() / 1000;
    if (T - bigAt >= BIG_GAP && !feed.busy() && document.body.classList.contains('playing')) { big(title, sub); Audio.ui('stamp'); hud.log.note(line || title, kind); return true; }
    if (line) hud.toast(line, kind);
    return false;
  },
  // A notice: a line of the feed (ui/feed.js). kind: one of its KINDS ('good' for good news); the old '' and 'ok' still do
  toast(text, kind = '') { hud.log.note(text, kind); feed.push({ kind: KINDS[kind] ? kind : kind === 'ok' ? 'good' : 'world', text: String(text) }); },

  fade(on) {
    $('fade').classList.toggle('on', on);
    return new Promise(r => setTimeout(r, 280));
  },
};
// Moving the choice with the keyboard while there is a question (not while a name is typed)
addEventListener('keydown', e => {
  if (!dialog?.move || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  const k = e.code, digit = /^(?:Digit|Numpad)([1-9])$/.exec(k);
  if (k === 'ArrowUp' || k === 'KeyW') dialog.move(-1);
  else if (k === 'ArrowDown' || k === 'KeyS') dialog.move(1);
  else if (digit) { if (!e.repeat) dialog.pick(+digit[1] - 1); }
  else if (k === 'Enter' || k === 'NumpadEnter') { if (!e.repeat) dialog.next(); }
  else return;
  e.preventDefault(); e.stopImmediatePropagation();
}, true);
