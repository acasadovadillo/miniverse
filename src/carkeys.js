// The keys seated in a vehicle (docs/planes/PLAN-coche-interior.md §3): input.js's router (seatedKey) sends every key a vehicle
// owns (R V G H K L , . X Q Shift Enter, the digits, B and F) here, as handlers.carKey(code, down, time); each batch registers
// the ones it uses, so the lights, the seats, the windows, the radio and the engine add their keys without touching the
// same lines of input.js:
//   register(code or [codes], { tap, hold, end, down, up, alone }) → a function that takes it away again
//     down(code) / up(code)  at once, when it is pressed / let go (the horn: it sounds while held)
//     tap()                  let go before TAP_HOLD (0.3 s): acts when let go
//     hold()                 held TAP_HOLD: acts then (its timer); end() when that hold is let go
//     alone                  another vehicle key pressed meanwhile cancels its tap and hold (as Shift+R on foot)
//   Several codes registered together are one key (ShiftLeft and ShiftRight). A code registered again replaces the one before
//   (with a warning: two batches asking for the same key is a mistake). A key with nothing registered does nothing.
// Times are the events' own (performance.now()'s clock), as input.js's TapHold. forget() lets go of everything with no tap
// nor hold (getting out, the window losing the focus, Cmd let go: their keyups may never come).
import { TapHold, TAP_HOLD } from './input.js';

const byCode = new Map();   // code → its entry: { spec, th (a TapHold, if it has a tap or a hold), codes, held }

export function register(codes, spec = {}) {
  const list = (Array.isArray(codes) ? codes : [codes]).filter(c => typeof c === 'string' && c);
  const E = { spec, codes: list, held: false, th: spec.tap || spec.hold ? new TapHold({ hold: TAP_HOLD, tap: () => spec.tap?.(), held: () => spec.hold?.(), end: () => spec.end?.() }) : null };
  for (const c of list) { if (byCode.has(c)) { console.warn(`[carkeys] ${c} registered again: the last one wins`); drop(byCode.get(c)); } byCode.set(c, E); }
  return () => { if (list.some(c => byCode.get(c) === E)) drop(E); };
}
function drop(E) { E.th?.forget(); E.held = false; for (const c of E.codes) if (byCode.get(c) === E) byCode.delete(c); }

// input.js: a key owned seated went down (down true) or up. → whether something is registered for it
export function carKey(code, down, now = performance.now()) {
  const E = byCode.get(code);
  if (down) for (const O of new Set(byCode.values())) if (O !== E && O.held && O.spec.alone) O.th?.other();
  if (!E) return false;
  if (down) {
    if (E.held) return true;   // (the other Shift while one is held: one key)
    E.held = true;
    E.spec.down?.(code);
    if (E.th) { E.th.press(now); E.th.arm(); }
  } else {
    if (!E.held) return true;
    E.held = false;
    E.th?.release(now);
    E.spec.up?.(code);
  }
  return true;
}
// Everything let go without acting: no tap nor hold; end() for a hold that had acted (a flash ends), up() for a key held (the horn stops)
export function forgetCarKeys() { for (const E of new Set(byCode.values())) { if (E.th?.done) E.spec.end?.(); E.th?.forget(); if (E.held) { E.held = false; E.spec.up?.(E.codes[0]); } } }
// (the tests) What is registered
export const carKeysTaken = () => [...byCode.keys()];
