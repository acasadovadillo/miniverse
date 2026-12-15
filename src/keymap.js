// Every key the game listens to, and which key of the keyboard does each (Ajustes › Controles; the owner, 2026-12-12: «Sí,
// hazla»). The game's code reads its own keys (input.js, carkeys.js…: 'KeyE', 'KeyF'…), the canonical ones; a player who
// moves one to another key of the keyboard gets a translation, done once for every listener: a capture listener on window,
// installed before any other, rewrites the event's code (the pressed key → the canonical key it now does; a canonical key
// given away and not taken by another → 'Unbound', which nothing reads). Typing in a field is never translated. The arrows and the
// digits move too, but in a menu, a list or a talk (installKeymap's `listing`) the keyboard's own arrows still choose and
// its own digits still pick the row with that number; a key let go does what it did when it went down.
// Contract: BINDABLE [[code, i18n key of what it does, its params]]; physOf(code) (the keyboard's key that does it), keyLabel(code) (its
// name to show: 'E', 'Tab', 'Ctrl'…), showKey(letter) (a prompt's letter, 'E' or 'F', as the player's key), bind(code, phys)
// (a key taken by another is swapped), resetKeys(), onKeysChange(fn), capture(fn) (the next key pressed goes to fn: the
// settings' «press a key»). Saved on this device only (localStorage 'pueblo-brotes:teclas').
const STORE = 'pueblo-brotes:teclas';
export const BINDABLE = [
  ['KeyW', 'keys.do.forward'], ['KeyS', 'keys.do.back'], ['KeyA', 'keys.do.step_left'], ['KeyD', 'keys.do.step_right'],
  ['KeyE', 'keys.do.use'], ['KeyF', 'keys.do.ride'], ['Tab', 'keys.do.wheel'], ['KeyX', 'keys.do.alt'], ['KeyQ', 'keys.do.drop'],
  ['Space', 'keys.do.jump'], ['ShiftLeft', 'keys.do.posture'], ['ControlLeft', 'keys.do.crouch'], ['AltLeft', 'keys.do.gestures'],
  ['KeyY', 'keys.do.greet'], ['KeyV', 'keys.do.view'], ['KeyZ', 'keys.do.players'], ['KeyC', 'keys.do.craft'],
  ['KeyI', 'keys.do.bag'], ['KeyB', 'keys.do.build'], ['KeyR', 'keys.do.rotate'], ['KeyJ', 'keys.do.journal'], ['KeyO', 'keys.do.health'],
  ['KeyM', 'keys.do.map'], ['KeyT', 'keys.do.chat'], ['KeyN', 'keys.do.whistle'], ['KeyG', 'keys.do.pat'], ['KeyH', 'keys.do.horn'],
  ['KeyK', 'keys.do.engine_kick'], ['KeyL', 'keys.do.lights'], ['Comma', 'keys.do.left'], ['Period', 'keys.do.right'], ['KeyP', 'keys.do.pause'],
  ['KeyU', 'keys.do.architect'],
  ['ArrowLeft', 'keys.do.cam_left'], ['ArrowRight', 'keys.do.cam_right'], ['ArrowUp', 'keys.do.cam_up'], ['ArrowDown', 'keys.do.cam_down'],
  ...Array.from({ length: 9 }, (_, i) => [`Digit${i + 1}`, 'keys.do.slot', { n: i + 1 }]),
];
const CANON = new Set(BINDABLE.map(b => b[0]));
// (keys never given: Esc, Enter, the number pad; the browser's own: F1-F12, Meta)
const FIXED = /^(Escape|Numpad|F\d|Meta|OS|CapsLock|Backspace|Delete|Enter|NumLock|ContextMenu)/;
export const canBind = phys => !!phys && !FIXED.test(phys);
let user = {};        // canonical → the keyboard's key (only those moved)
let trans = new Map();   // the keyboard's key → the canonical key it does ('Unbound': none)
const fns = new Set();
let waiting = null;   // (capture: the next key pressed)
function rebuild() {
  trans = new Map();
  for (const [canon, phys] of Object.entries(user)) trans.set(phys, canon);
  for (const canon of Object.keys(user)) if (!trans.has(canon)) trans.set(canon, 'Unbound');
}
function load() {
  try { const v = JSON.parse(localStorage.getItem(STORE) || '{}'); for (const [c, p] of Object.entries(v)) if (CANON.has(c) && typeof p === 'string' && canBind(p) && p !== c) user[c] = p; } catch { user = {}; }
  // (an action added since, whose key another was moved onto: it takes that one's own key, a swap as bind() does, so no key does two)
  for (const c of CANON) if (!user[c]) { const other = Object.keys(user).find(o => user[o] === c); if (other && !Object.values(user).includes(other)) user[c] = other; }
  rebuild();
}
const store = () => { try { localStorage.setItem(STORE, JSON.stringify(user)); } catch { /* (this device keeps them only now) */ } };
const changed = () => { rebuild(); store(); for (const f of fns) try { f(); } catch { /* (a listener's own fault) */ } };
export const physOf = canon => user[canon] || canon;
export const canonOf = phys => trans.get(SIDES[phys] || phys) ?? phys;
// The key `canon` does now goes to `phys`; whoever had `phys` gets `canon`'s old key (a swap: nothing is left without a key)
export function bind(canon, phys) {
  if (!CANON.has(canon) || !canBind(phys)) return false;
  const old = physOf(canon), other = BINDABLE.find(([c]) => c !== canon && physOf(c) === phys)?.[0];
  if (phys === canon) delete user[canon]; else user[canon] = phys;
  if (other) { if (old === other) delete user[other]; else user[other] = old; }
  changed();
  return true;
}
export function resetKeys() { user = {}; changed(); }
export const keysMoved = () => Object.keys(user).length > 0;
export function onKeysChange(fn) { fns.add(fn); return () => fns.delete(fn); }
export function capture(fn) { waiting = fn; }
export const capturing = () => !!waiting;
// A key's name to show
const NAMES = { get Space() { return globalThis.document?.documentElement.lang === 'en' ? 'Space' : 'Espacio'; }, ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', ControlRight: 'Ctrl', AltLeft: 'Alt', AltRight: 'Alt Gr', Tab: 'Tab', Comma: ',', Period: '.', Semicolon: 'Ñ', Quote: "'", ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', BracketLeft: '`', BracketRight: '+', Backslash: 'Ç', Minus: "'", Equal: '¡', Slash: '-', IntlBackslash: '<', Backquote: 'º', Unbound: '—' };
// What the player's keyboard prints on each key, where the browser tells it (Chrome, Edge) and its letters are not QWERTY's: a
// code is a place on the keyboard, so on an AZERTY one KeyW is the key with a Z on it, and the game moves with Z Q S D as it
// comes. Null: QWERTY, or not known (and a keyboard without Latin letters keeps the codes' ones)
let printed = null;
async function readPrinted() {
  try {
    const map = await navigator.keyboard?.getLayoutMap?.();
    if (!map) return;
    let latin = 0, moved = false;
    for (let i = 97; i < 123; i++) { const l = String.fromCharCode(i), k = map.get(`Key${l.toUpperCase()}`); if (/^[a-z]$/.test(k)) latin++; if (k !== l) moved = true; }
    if (latin < 20 || !moved) return;
    printed = map;
    for (const f of fns) try { f(); } catch { /* (a listener's own fault) */ }
  } catch { /* (not allowed here: the codes' letters) */ }
}
const printedOn = c => (printed && !c.startsWith('Digit') ? printed.get(c)?.toUpperCase() : undefined);
export const nameOfCode = c => printedOn(c) ?? NAMES[c] ?? (/^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : c);
export const keyLabel = canon => nameOfCode(physOf(canon));
// A prompt's or a hint's key (a letter, 'Tab', 'Shift', 'Space'…, or 'mouse:l'), as the player has it
const LETTER = { Tab: 'Tab', Shift: 'ShiftLeft', Space: 'Space', Espacio: 'Space', Ctrl: 'ControlLeft', Alt: 'AltLeft', ',': 'Comma', '.': 'Period' };
// (?mando) The gamepad's glyph for a prompt's letter while the pad was the last thing touched (src/gamepad.js; null: none)
let padGlyph = null;
export function setPadGlyphs(fn) { padGlyph = fn; }
export function showKey(k) {
  if (padGlyph) { const g = padGlyph(k); if (g) return g; }
  return keyWord(k);
}
// (a slot of the hot bar's key, 1-9)
export const slotKey = n => keyLabel(`Digit${n}`);
// (the same, always the keyboard's: the written list of keys, ui/keytexts.js)
export function keyWord(k) {
  if (typeof k === 'string' && /^Digit\d$/.test(k)) return keyLabel(k);   // (a slot's, said by its code: a number alone may be a list's row)
  if ((!keysMoved() && !printed) || typeof k !== 'string') return k;
  const canon = /^[A-Z]$/.test(k) ? `Key${k}` : LETTER[k];
  if (!canon || !CANON.has(canon) || (physOf(canon) === canon && !printedOn(canon))) return k;   // (not moved: as it was said)
  return keyLabel(canon);
}

const SIDES = { ShiftRight: 'ShiftLeft', ControlRight: 'ControlLeft', AltRight: 'AltLeft' };
// The arrows and the digits, which keep their own place in a list: a real key only (the gamepad's and the touch buttons' are
// sent already as the player's: physOf)
const LISTED = /^(?:Arrow|Digit)/, NEVER = () => false;
const down = new Map();   // (the keyboard's key held → what it did going down)
let listing = NEVER;
// What a key of the keyboard does now (the same code: what it says)
export const doneBy = (phys, real = true) => (real && LISTED.test(phys) && listing(phys) ? phys : canonOf(phys));
let installed = false;
// listing(code): are the keyboard's arrow or digit keys a list's now?
export function installKeymap(inList = NEVER) {
  listing = inList;
  if (installed) return;
  installed = true;
  load();
  readPrinted();
  const typing = e => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target?.isContentEditable;
  const fix = e => {
    if (waiting && e.type === 'keydown') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      const f = waiting; waiting = null;
      f(e.code === 'Escape' ? null : e.code);
      return;
    }
    if (waiting) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    const phys = SIDES[e.code] || e.code, was = down.get(phys);   // (Shift, Ctrl and Alt: the right one is the left one)
    if (e.type === 'keyup') down.delete(phys);
    if (!trans.size || (typing(e) && !(was && e.type === 'keyup'))) return;
    const c = was && (e.repeat || e.type === 'keyup') ? was : doneBy(phys, e.isTrusted);
    if (e.type === 'keydown') down.set(phys, c);
    if (c === phys) return;
    Object.defineProperty(e, 'code', { value: c, configurable: true });
    // (a key given another thing to do does not do its sign's as well: + and − the zoom, / the chat)
    if (!e.shiftKey && /^[-+=_/]$/.test(e.key)) Object.defineProperty(e, 'key', { value: 'Unidentified', configurable: true });
  };
  addEventListener('keydown', fix, true);
  addEventListener('keyup', fix, true);
  addEventListener('blur', () => down.clear());
}
