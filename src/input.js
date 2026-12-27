// Keyboard, mouse and touch controls. It keeps what is pressed and announces the actions.
import { Audio } from './audio.js';
import { CAM, DIST, ARCH, lookBy, mouseLook } from './camera.js';
import { installKeymap } from './keymap.js';

// use: the use button is held down (to keep felling without pressing the key again)
// dive: Shift held (swimming, it dives: entities.js diveStep; down is S, backwards, and has nothing to do with it)
// run: W held after a second tap (jog, or sprint with sprint too). sprint: W held after a third tap. See pressW and gaitOf.
// mapFast: on the map, Shift held (it moves faster; its own key, so it never leaves a jog behind when the map closes)
// (holdE, holdX: E and X held down on foot, for what acts as long as they are, the car lift's controls: workshop.js)
export const keys = { up: false, down: false, left: false, right: false, run: false, sprint: false, use: false, space: false, dive: false, mapFast: false, holdE: false, holdX: false };
const handlers = { chat: () => false, use: () => {}, jump: () => {}, interact: () => {}, pause: () => {}, map: () => {}, bag: () => {}, craft: () => {}, build: () => {}, rotate: () => {}, erase: () => {}, select: () => {}, cycle: () => {}, enabled: () => false };
// Greeting (social.js): Y, or right click on a person; a tap greets, held it provokes
export const SOCIAL_KEY = 'KeyY', SOCIAL_BUTTON = 2;
let socialBtn = false;   // (the right button went to a greeting: its letting go ends it)
let aimBtn = false;      // (the right button went to a gun's aim, firearms.js: its letting go lets the aim go)
let chordL = false;      // (the left button pressed while the right one aims: a shot, and held, as a click)
// A button pressed or let go while another is held comes as a pointermove (button 0 or 2, buttons: those down), never as a
// pointerdown or a pointerup (Pointer Events: chorded buttons): aiming with the right one, the left one fires; held left,
// the right one aims; either let go, as if alone
function chord(e) {
  if (e.pointerType !== 'mouse' || e.button < 0) return;
  const L = !!(e.buttons & 1), Rt = !!(e.buttons & 2);
  if (e.button === 2 && Rt && !aimBtn) { if (handlers.enabled() && handlers.aim?.(true, 'mouse') === true) aimBtn = true; }
  else if (e.button === 2 && !Rt && aimBtn) { aimBtn = false; handlers.aim?.(false, 'mouse'); }
  if (e.button === 0 && L && aimBtn && !chordL) { chordL = true; if (handlers.enabled() && !handlers.building?.()) { Audio.start(); if (!handlers.seated?.()) keys.use = true; handlers.use(); } }
  else if (e.button === 0 && !L) { chordL = false; keys.use = false; handlers.release?.(); }
}
const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
// In the game the arrows move the camera (turn and tilt) and + and − bring it closer or further; while they are
// held, the camera moves smoothly. With the map open, the arrows move the map like WASD.
const CAMKEYS = { ArrowLeft: ['turn', 1], ArrowRight: ['turn', -1], ArrowUp: ['tilt', 1], ArrowDown: ['tilt', -1] };
// Playing there is no cursor (the user, 2026-12-26: «no cursor at any moment while playing, only in the pause menu, or in menus
// as the inventory or the crafting one»): the mouse (or the trackpad) turns the camera, in first and in third person. For
// that the pointer is caught (pointer lock): a menu, a window, a question or build mode lets it go, and it is caught again on
// the way back; Esc lets it go and opens the pause. want: it should be caught; locked: it is; asked: already asked for. A
// browser may say no (just after Esc, or before any click): then a key or a click asks again, the arrow is hidden all the
// same (body.aiming, index.html) and the mouse turns the camera as far as the window goes. denied: how many times it has said no
export const aimLock = { want: false, locked: false, asked: false, freed: false, exitAt: 0, askAt: -1e9, denied: 0 };
const no = () => { aimLock.denied++; };
const askLock = () => { const c = document.getElementById('c'); aimLock.asked = true; aimLock.askAt = performance.now(); try { const r = c.requestPointerLock?.(); if (!r) { if (!c.requestPointerLock) no(); } else r.catch?.(no); } catch { no(); } };
// can: the game is being played, with no window over it; cross: the crosshair shows (first person, or a bow in the hand)
export function syncLook(can, cross = CAM.first) {
  const want = aimLock.want = !!(mouseLook() && can && !(document.activeElement instanceof HTMLInputElement));
  const touch = document.body.classList.contains('mobile');   // (a phone looks round with a finger, mobile.js: no mouse to lock, nothing to ask)
  document.body.classList.toggle('aiming', want);
  document.body.classList.toggle('cross', want && cross);
  document.body.classList.toggle('aim-free', want && !aimLock.locked && !touch);
  if (!want) { aimLock.asked = false; if (aimLock.locked) { aimLock.freed = true; document.exitPointerLock?.(); } }
  else if (!aimLock.locked && !aimLock.asked && !touch) askLock();
}
const held = new Map();   // key → [axis, direction]
function camAxes() {
  CAM.turn = CAM.tilt = CAM.zoom = 0;
  for (const [axis, d] of held.values()) CAM[axis] = Math.max(-1, Math.min(1, CAM[axis] + d));
}
// Three speeds, as in GTA: W walks; a second press soon after the first (a tap, then press and hold) jogs, and a third
// press soon after the second (tap, tap, press and hold) sprints. Letting go of W goes back to walking: the next press
// walks unless it comes soon after a tap. A press counts as "soon" within TAP_WINDOW of the press before, or within
// TAP_GAP of letting go when that press was a tap (held up to TAP_HOLD: a slow tap). Key repeat never counts. The
// times are the events' own (e.timeStamp), so a long frame does not stretch or squeeze the taps.
// Crouching, the second tap of W stands up too, and jogs
export const TAP_WINDOW = 350, TAP_GAP = 250, TAP_HOLD = 300;   // ms
const W_TAPS = { down: -1e9, up: -1e9, tier: 0, held: false };
// Shift is the posture key (rest.js posture): a tap (let go before SHIFT_HOLD) acts when it is let go, a hold acts when
// SHIFT_HOLD is reached (or, if the timer was late, when it is let go). Only Shift alone: with another key pressed meanwhile
// (Shift+R, Shift+Q, the map's fast move) it is neither. Swimming (handlers.swimming), a hold dives (keys.dive, held) and
// a tap does nothing. Times are the events' own (e.timeStamp, the clock of performance.now()): a long frame between the
// keydown and the keyup does not turn a quick tap into a hold. The hold's timer, if it fires late (that long frame), waits
// once more (SHIFT_LATE) so that a keyup already queued is read first
export const SHIFT_HOLD = 300, SHIFT_LATE = 80;   // ms
export const HOLD_X = 0.3;   // s: X held, for what is not undone (ui/prompts.js: an action's alt.hold)
// A key with a tap and a hold (the Shift's rules, for any key): pressed at down, a hold acts when hold ms are reached (its
// timer, armed by arm(); if the timer fires late, it waits once more, late ms, so that a keyup already queued is read first)
// or, if the timer never came, at the letting go; a tap acts at the letting go; end() when a hold is let go. other(): another
// key meanwhile (Shift+R): neither the tap nor the hold. Times are the events' own (performance.now()'s clock)
export class TapHold {
  constructor({ hold = SHIFT_HOLD, late = SHIFT_LATE, tap = null, held = null, end = null } = {}) { Object.assign(this, { ms: hold, lateMs: late, onTap: tap, onHold: held, onEnd: end, down: null, alone: false, done: false, timer: 0, late: false }); }
  get on() { return this.down !== null; }
  press(now = performance.now()) { clearTimeout(this.timer); Object.assign(this, { down: now, alone: true, done: false, late: false }); }
  arm() { clearTimeout(this.timer); this.timer = setTimeout(() => this.fire(), this.ms + 5); }
  fire() {
    const now = performance.now();
    if (this.down === null) return;
    if (!this.late && now - this.down > this.ms + this.lateMs) { this.late = true; this.timer = setTimeout(() => this.fire(), 30); return; }
    this.tick(now);
  }
  other() { this.alone = false; }
  tick(now = performance.now()) {
    if (this.down === null || !this.alone || this.done || now - this.down < this.ms) return;
    this.done = true;
    this.onHold?.();
  }
  // → 'tap', 'hold' (a hold let go, or reached only now: a late timer) or '' (nothing pressed, or not alone)
  release(now = performance.now()) {
    clearTimeout(this.timer);
    let was = '';
    if (this.down !== null && this.alone) {
      if (!this.done) this.tick(now);
      was = this.done ? 'hold' : 'tap';
    }
    this.forget();
    if (was === 'tap') this.onTap?.(); else if (was === 'hold') this.onEnd?.();
    return was;
  }
  forget() { clearTimeout(this.timer); Object.assign(this, { down: null, alone: false, done: false, late: false }); }
}
// (the hold: only playing, not on the map, not swimming; there it is taken and nothing done)
const SHIFT = new TapHold({ held: () => { if (handlers.enabled() && !handlers.mapOpen?.() && !handlers.swimming?.()) posture(true); }, tap: () => { if (handlers.enabled() && !handlers.mapOpen?.() && !handlers.swimming?.()) posture(false); } });
export function pressShift(now = performance.now()) { SHIFT.press(now); keys.dive = true; }
// A posture that changed (rest.js posture says so) stops the running; one that did nothing (walking, on a horse, in a
// boat) leaves the gait as it was
const posture = hold => { if (handlers.posture?.(hold)) walkOnly(); };
export function shiftWithOther() { SHIFT.other(); }
export function shiftTick(now = performance.now()) { SHIFT.tick(now); }
export function releaseShift(now = performance.now()) { keys.dive = false; SHIFT.release(now); }
function forgetShift() { SHIFT.forget(); }
// The tier the keys ask for: 0 walk, 1 jog, 2 sprint (entities.js gates it: a load, the wheelbarrow, exhaustion)
export const gaitOf = k => (k.run ? (k.sprint ? 2 : 1) : 0);
export function pressW(now = performance.now()) {
  const T = W_TAPS;
  if (T.held) return;   // (a second keydown without its keyup: the press already counted)
  const soon = now - T.down <= TAP_WINDOW || (now - T.up <= TAP_GAP && T.up - T.down <= TAP_HOLD);
  T.tier = soon ? Math.min(2, T.tier + 1) : 0;
  T.down = now; T.held = true;
  keys.run = T.tier >= 1; keys.sprint = T.tier === 2;
  if (T.tier === 1) handlers.crouch?.(false);   // (crouching, the second tap stands up, jogging)
}
export function releaseW(now = performance.now()) {
  const T = W_TAPS;
  if (T.held) T.up = now;
  T.held = false;
  keys.run = keys.sprint = false;
}
// Out of breath while sprinting (needs.js, through game.update): down to a jog; sprinting again needs three new taps
export function dropSprint() { if (W_TAPS.tier === 2) W_TAPS.tier = 1; keys.sprint = false; }
// A Shift posture (crouching, sitting) or anything else that stops the running: walking, and the taps start again
function walkOnly() { W_TAPS.tier = 0; W_TAPS.down = W_TAPS.up = -1e9; keys.run = keys.sprint = false; }
// An event's own time, on performance.now()'s clock (0 or a time from the future, as some synthetic events have: now)
const evTime = e => { const n = performance.now(), t = e.timeStamp; return t > 0 && t <= n ? t : n; };
const zoomOf = e => (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd' ? -1 : e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract' ? 1 : 0);

// ---------- Seated in a vehicle (docs/planes/PLAN-coche-interior.md T0) ----------
// One router owns, before any handler on foot sees them, the keys a vehicle uses or will use: R V G H K L , . X Q Shift Enter,
// the digits, B and F (carKey: src/carkeys.js, where each later batch registers the ones it uses). The arrows turn the camera in both views (never drive:
// only WASD does), and + − step the chase camera (near, mid, far; on foot CAM.dist is left alone). C and E act when let go:
// C a tap crafts, held it looks back (until let go); E a tap gets out, held opens the vehicle's menu (ui/vehiclewheel.js). Only a keydown
// that came while seated counts, so the E (or Enter) still held from getting in does nothing. In a dialogue or a talk, E,
// Enter and the digits are theirs, as on foot. On the map, the map's keys
// (the owner's controls, 2026-12-12: F gets you off, V the view, J a tap the journal and held your window; E a tap the menu too)
const CAR_KEYS = new Set(['KeyR', 'KeyG', 'KeyH', 'KeyK', 'KeyL', 'Comma', 'Period', 'KeyX', 'Delete', 'Backspace', 'KeyQ', 'KeyB', 'ShiftLeft', 'ShiftRight', 'Enter']);
const CAR_J = new TapHold({ hold: TAP_HOLD, tap: () => handlers.journal?.(), held: () => handlers.carWindow?.() });
const CAR_C = new TapHold({ hold: TAP_HOLD, tap: () => handlers.craft(), held: () => handlers.lookBack?.(true), end: () => handlers.lookBack?.(false) });
const CAR_E = new TapHold({ hold: TAP_HOLD, tap: () => { if (handlers.seated?.() && handlers.enabled()) { if (CAR_E.touch) handlers.interact(true); else handlers.carMenu?.(); } }, held: () => { if (handlers.seated?.() && handlers.enabled()) handlers.carMenu?.(); } });
// On foot, E at something whose action has a hold (a car's door, bonnet or tailgate: cardoors.js; DECISION 6 = A) acts when
// let go, and held (TAP_HOLD) opens that hold (its short menu); at anything else E still acts at its keydown
const FOOT_E = new TapHold({ hold: TAP_HOLD, tap: () => { if (handlers.enabled() && !handlers.seated?.()) handlers.interact(FOOT_E.touch); }, held: () => { if (handlers.enabled() && !handlers.seated?.()) handlers.interactHeld?.(); } });
// C on foot (the owner's controls): a tap crafts when let go, held it looks back until let go (CAM.back: three/engine.js)
const FOOT_C = new TapHold({ hold: TAP_HOLD, tap: () => handlers.craft(), held: () => { CAM.back = true; }, end: () => { CAM.back = false; } });
// Ctrl alone (a tap, nothing else pressed meanwhile: Ctrl+Q, Ctrl+wheel, Ctrl+click are theirs): crouch or stand up
const CTRL = new TapHold({ hold: 400, tap: () => { if (handlers.enabled() && !handlers.seated?.() && !handlers.mapOpen?.()) handlers.crouch?.(); } });
const isCtrl = c => c === 'ControlLeft' || c === 'ControlRight', isAlt = c => c === 'AltLeft' || c === 'AltRight';
const WASD = new Set();   // (W A S D physically down: an arrow let go while seated never lets go of the throttle W holds)
const isDigit = c => /^Digit[0-9]$/.test(c);
function seatedKey(e) {
  if (!handlers.seated?.() || !handlers.enabled() || handlers.mapOpen?.()) return false;
  const c = e.code;
  if ((c === 'KeyE' || c === 'Enter' || isDigit(c)) && handlers.talking?.()) return false;
  if (CAMKEYS[c]) { held.set(c, CAMKEYS[c]); camAxes(); e.preventDefault(); return true; }
  if (zoomOf(e) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (!e.repeat) handlers.chaseZoom?.(zoomOf(e)); return true; }
  if ((e.metaKey || e.ctrlKey) && (CAR_KEYS.has(c) || isDigit(c) || c === 'KeyC' || c === 'KeyE' || c === 'KeyF' || c === 'KeyJ')) return true;   // (Cmd+R, Cmd+F, Cmd+L, Cmd+C: the browser's, and nothing in the car)
  if (c === 'KeyC' || c === 'KeyE' || c === 'KeyJ') { e.preventDefault(); if (!e.repeat) { const K = c === 'KeyC' ? CAR_C : c === 'KeyJ' ? CAR_J : CAR_E; K.touch = !e.isTrusted; K.press(evTime(e)); K.arm(); } return true; }
  if (c === 'KeyF') { e.preventDefault(); if (!e.repeat) handlers.getOn?.(); return true; }   // (F: off)
  if (CAR_KEYS.has(c) || isDigit(c)) { e.preventDefault(); if (!e.repeat) handlers.carKey?.(c, true, evTime(e)); return true; }
  return false;
}
// (the tests: what the router would do with a key, without a real event)
export const footE = FOOT_E;
export const seatedKeys = { C: CAR_C, E: CAR_E, J: CAR_J, owns: c => CAR_KEYS.has(c) || isDigit(c) || !!CAMKEYS[c] || c === 'KeyC' || c === 'KeyE' || c === 'KeyJ' || c === 'KeyF' };

// (?mando) The gamepad's triggers and bumpers (src/gamepad.js): RT is the mouse's left button (use, held to keep using), LB
// and RB the wheel (the item in hand). The same paths as the mouse's, with the same gates
export function padUse(on) {
  if (!on) { keys.use = false; handlers.release?.(); return; }
  if (handlers.wheelOpen?.() || handlers.quickOpen?.() || !handlers.enabled()) return;
  Audio.start();
  if (!handlers.seated?.()) keys.use = true;
  handlers.use();
}
export function padCycle(d) {
  if (handlers.wheelOpen?.() || handlers.quickOpen?.() || handlers.seated?.() || !handlers.enabled()) return;
  handlers.cycle(d);
}
export function clearKeys() { for (const k in keys) keys[k] = false; walkOnly(); W_TAPS.held = false; forgetShift(); held.clear(); camAxes(); WASD.clear(); CAR_C.forget(); CAR_E.forget(); CAR_J.forget(); FOOT_E.forget(); FOOT_C.forget(); CTRL.forget(); CAM.back = false; handlers.lookBack?.(false); handlers.carKeysForget?.(); }
// Letting go of W (or A, S, D) always stops: macOS sends no keyup for a key let go while Cmd is down, so letting go of Cmd
// lets go of the movement keys too (one still held comes back with its next key repeat)
// (seated, C and E too: a C held looking back stops looking; their keyup may never come)
function releaseMoves() { keys.up = keys.down = keys.left = keys.right = false; WASD.clear(); releaseW(); if (CAR_C.done) handlers.lookBack?.(false); CAR_C.forget(); CAR_E.forget(); CAR_J.forget(); FOOT_E.forget(); FOOT_C.forget(); CAM.back = false; handlers.carKeysForget?.(); }

export function initInput(h) {
  Object.assign(handlers, h);
  installKeymap(code => !handlers.enabled() || !!handlers.listing?.(code));   // (first: its capture listener translates the keys a player moved, before any of these)

  addEventListener('keydown', e => {
    if (aimLock.want && !aimLock.locked && !document.body.classList.contains('mobile') && performance.now() - Math.max(aimLock.askAt + 200, aimLock.exitAt + 800) > 500) askLock();   // (a key catches the pointer again, as a click does)
    if (!isCtrl(e.code)) CTRL.other(); else if (!e.repeat) CTRL.press(evTime(e));
    if (handlers.frontKey?.(e)) return;   // (a menu screen is open: ui/frontend.js)
    if (e.target instanceof HTMLInputElement) return;
    if (/^Key[WASD]$/.test(e.code)) WASD.add(e.code);
    // The tool wheel open (src/ui/wheel.js): Esc cancels it (without the pause), a digit equips that slot, walking,
    // running, crouching and jumping go on as always, and nothing else does anything (the hand is on the mouse: an E
    // by mistake would open a door)
    if (handlers.wheelOpen?.()) {
      if (e.code === 'Escape') { e.preventDefault(); handlers.wheelCancel?.(); return; }
      if (/^Digit[1-9]$/.test(e.code)) { e.preventDefault(); handlers.wheelPick?.(+e.code.slice(5) - 1); return; }
      if (e.code === 'Tab') { e.preventDefault(); return; }
      if (!(KEYMAP[e.code] || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space')) return;
    }
    // The places near open (src/ui/quickplaces.js): the same
    if (handlers.quickOpen?.()) {
      if (e.code === 'Escape') { e.preventDefault(); handlers.quickCancel?.(); return; }
      if (/^Digit[1-9]$/.test(e.code)) { e.preventDefault(); handlers.quickPick?.(+e.code.slice(5) - 1); return; }
      if (e.code === 'Tab') { e.preventDefault(); return; }
      if (!(KEYMAP[e.code] || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'Space')) return;
    }
    // The vehicle's menu open (ui/vehiclewheel.js): Esc or E close it, a digit runs that entry, W A S D and Space still drive (a car
    // keeps moving), the arrows still turn the camera, and nothing else does anything
    if (handlers.carMenuOpen?.()) {
      if (e.code === 'Escape' || e.code === 'KeyE') { e.preventDefault(); if (!e.repeat) handlers.carMenuCancel?.(); return; }
      if (/^Digit[1-9]$/.test(e.code)) { e.preventDefault(); if (!e.repeat) handlers.carMenuPick?.(+e.code.slice(5) - 1); return; }
      if (!(KEYMAP[e.code] || e.code === 'Space')) { if (!e.metaKey && !e.ctrlKey) e.preventDefault(); return; }
    }
    if (e.code === 'Escape') {
      if (aimLock.locked || performance.now() - aimLock.exitAt < 400) return;   // (Esc releases the pointer and that already opens the pause)
      if (handlers.pause()) e.preventDefault();
      return;
    }
    if (e.code === 'KeyP' && !e.repeat && !e.metaKey && !e.ctrlKey) { if (handlers.pause()) e.preventDefault(); return; }   // (P: the pause too)
    // M: a tap, the big map (when it is let go: input of quickplaces.js); held, the places near. Where those cannot open, the map at once
    if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey) { if (handlers.mapPress?.() || handlers.map()) e.preventDefault(); return; }
    if (e.code === 'Tab') e.preventDefault();   // (never the browser's focus)
    if (e.code === 'KeyZ' && !e.metaKey && !e.ctrlKey && !handlers.mapOpen?.()) { e.preventDefault(); if (!e.repeat) handlers.players?.(true); return; }   // (held: who is playing)
    // Alt held: the gestures (ui/gestures.js); its letting go picks the one under the mouse
    if (isAlt(e.code)) { e.preventDefault(); if (!e.repeat && handlers.enabled() && !handlers.seated?.() && !handlers.mapOpen?.()) handlers.gestures?.(true); return; }
    if (seatedKey(e)) return;   // (seated in a vehicle: its keys first)
    if (e.code === 'KeyI' && !e.repeat) { if (handlers.bag()) e.preventDefault(); return; }
    if (e.code === 'KeyC' && !e.repeat) { e.preventDefault(); if (handlers.mapOpen?.() || !handlers.enabled()) handlers.craft(); else { FOOT_C.press(evTime(e)); FOOT_C.arm(); } return; }
    if (e.code === 'KeyB' && !e.repeat) { if (handlers.build()) e.preventDefault(); return; }
    if (e.code === 'KeyU' && !e.repeat) { if (handlers.architect?.()) e.preventDefault(); return; }   // (build mode: the architect's view, build.js archCam)
    if (e.code === 'KeyJ' && !e.repeat) { if (handlers.journal?.()) e.preventDefault(); return; }
    if (e.code === 'KeyO' && !e.repeat) { if (handlers.health?.()) e.preventDefault(); return; }   // (the health panel, ui/healthpanel.js)
    // With the map open, WASD, arrows and Shift move the map
    if (handlers.mapOpen?.()) {
      if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.mapFast = true;
      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { handlers.mapZoom?.(1); e.preventDefault(); }
      if (e.key === '-' || e.code === 'NumpadSubtract') { handlers.mapZoom?.(-1); e.preventDefault(); }
      return;
    }
    if (!handlers.enabled()) return;
    const isShift = e.code === 'ShiftLeft' || e.code === 'ShiftRight';
    if (isShift && !e.repeat) { pressShift(evTime(e)); SHIFT.arm(); }
    else if (!isShift && !e.repeat) shiftWithOther();   // (a held W's key repeat is not another key)
    if (isShift) keys.dive = true;   // (held: swimming, down; it never runs)
    // The camera: arrows to turn and tilt it, + and − to bring it closer (Cmd/Ctrl + is still the browser's zoom)
    // (in first person the camera goes with the mouse: the arrows walk, like WASD. Over the shoulder they also turn it:
    // looking back, a little up and down; the user, 2026-12-01)
    if (CAMKEYS[e.code] && !(CAM.first && document.getElementById('c').requestPointerLock)) { held.set(e.code, CAMKEYS[e.code]); camAxes(); e.preventDefault(); return; }
    if (zoomOf(e) && !e.metaKey && !e.ctrlKey) { held.set(e.code, ['zoom', zoomOf(e)]); camAxes(); e.preventDefault(); return; }
    // Chat: T opens it; / opens it with the slash already typed (without the key being typed twice)
    if ((e.code === 'KeyT' || e.key === '/') && !e.repeat) { if (handlers.chat(e.key === '/' ? '/' : '')) e.preventDefault(); return; }
    if (e.code === 'F3') { e.preventDefault(); if (!e.repeat) handlers.debug?.(); return; }   // (the debug panel, as in Minecraft)
    // Tab held: the tool wheel; a tap, back to what you held before (the owner's controls, 2026-12-12; before, F)
    if (e.code === 'Tab') { if (!e.repeat && !handlers.seated?.()) handlers.wheelPress?.(); return; }
    // F: getting on and off (a vehicle, a horse, a boat, a cart, the wheelbarrow: game.rideAction). Not with Cmd or Ctrl
    if (e.code === 'KeyF' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (!e.repeat) handlers.getOn?.(); return; }
    if (e.code === SOCIAL_KEY && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (!e.repeat) handlers.social?.(true, 'key'); return; }   // (greet; held, provoke)
    if (e.code === 'KeyQ' && !e.repeat) { handlers.drop?.(e.ctrlKey || e.metaKey || e.shiftKey); e.preventDefault(); return; }   // drop (with Ctrl or Shift, the stack)
    Audio.start();
    // (after Audio.start: the whistle is heard) The horse (Plan F): N whistles for it from anywhere; riding, G pats it and H rears (on foot G and H do nothing yet)
    if (e.code === 'KeyN' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); if (!e.repeat) handlers.whistle?.(); return; }
    if ((e.code === 'KeyG' || e.code === 'KeyH') && !e.metaKey && !e.ctrlKey && !e.repeat) { if (handlers.ride?.(e.code === 'KeyG' ? 'pat' : 'rear')) e.preventDefault(); return; }
    if (e.code === 'KeyK' && !e.metaKey && !e.ctrlKey) { if (!e.repeat) handlers.kick?.(); return; }   // (on foot: a kick, brawl.js; seated, the engine: seatedKey)
    if (e.code === 'KeyL' && !e.metaKey && !e.ctrlKey) { if (!e.repeat && handlers.lamp?.()) e.preventDefault(); return; }   // (on foot: light or put out the torch or the lamp in the hand, handlamp.js; seated, the car's lights: seatedKey)
    if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
    if (e.code === 'KeyW' && !e.repeat) pressW(evTime(e));
    if (/^Digit[1-9]$/.test(e.code)) handlers.select(+e.code.slice(5) - 1);
    if (e.code === 'KeyR' && !e.repeat) handlers.rotate(e.shiftKey ? -1 : 1);   // (free things turn while it is held)
    if (e.code === 'KeyV' && !e.repeat) { e.preventDefault(); if (handlers.sizing?.()) handlers.size?.(); else if (!CAM.arch) CAM.first = !CAM.first; }   // (first or third person; a rug or a big table in the hand: its size)
    if (e.code === 'KeyX') keys.holdX = true;
    if (e.code === 'KeyE') keys.holdE = true;
    if ((e.code === 'KeyX' || e.code === 'Delete' || e.code === 'Backspace') && !e.repeat) handlers.erase();
    if (e.code === 'Space') { e.preventDefault(); keys.space = true; if (!e.repeat) handlers.jump(); }   // jump (with a dialog open, continue)
    if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); if (e.code === 'KeyE' && handlers.interactHold?.()) { FOOT_E.touch = !e.isTrusted; FOOT_E.press(evTime(e)); FOOT_E.arm(); } else handlers.interact(!e.isTrusted); }
  });
  addEventListener('keyup', e => {
    if (held.delete(e.code)) camAxes();
    WASD.delete(e.code);
    // (seated, an arrow never drove: its letting go lets go of a direction only if no W A S D holds it; one held on foot
    // before getting in is let go here)
    if (KEYMAP[e.code]) { const d = KEYMAP[e.code]; if (!(e.code.startsWith('Arrow') && handlers.seated?.() && [...WASD].some(k => KEYMAP[k] === d))) keys[d] = false; }
    if (e.code === 'KeyC') { CAR_C.release(evTime(e)); FOOT_C.release(evTime(e)); }
    if (e.code === 'KeyJ') CAR_J.release(evTime(e));
    if (e.code === 'KeyQ') handlers.dropEnd?.();   // (held: thrown, game.js tossRelease)
    if (isCtrl(e.code)) CTRL.release(evTime(e));
    if (isAlt(e.code)) handlers.gestures?.(false);
    if (e.code === 'KeyE') { keys.holdE = false; CAR_E.release(evTime(e)); FOOT_E.release(evTime(e)); }
    if (e.code === 'KeyX') keys.holdX = false;
    if ((CAR_KEYS.has(e.code) || isDigit(e.code)) && handlers.seated?.()) handlers.carKey?.(e.code, false, evTime(e));
    if (e.code === 'KeyW') releaseW(evTime(e));
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      keys.mapFast = false;
      if (handlers.mapOpen?.()) { keys.dive = false; forgetShift(); }   // (with the map, Shift moves it faster)
      else releaseShift(evTime(e));   // (the posture: a tap; swimming, nothing, and a fast swim goes on)
    }
    if (e.key === 'Meta') releaseMoves();
    if (e.code === 'Space') keys.space = false;
    if (e.code === 'KeyR') handlers.rotateEnd?.();
    if (e.code === 'KeyX' || e.code === 'Delete' || e.code === 'Backspace') handlers.eraseEnd?.();
    if (e.code === 'KeyZ') handlers.players?.(false);
    if (e.code === 'Tab') handlers.wheelRelease?.();
    if (e.code === 'KeyM') handlers.mapRelease?.();
    if (e.code === SOCIAL_KEY) handlers.social?.(false, 'key');
  });
  addEventListener('blur', () => { handlers.dropCancel?.(); handlers.wheelCancel?.(true); handlers.quickCancel?.(); handlers.carMenuCancel?.(); handlers.socialCancel?.(); handlers.eraseEnd?.(); socialBtn = false; chordL = false; if (aimBtn) aimBtn = false; handlers.aim?.(false, 'mouse', true); clearKeys(); });

  // Mouse over the game: click to use (hold to keep going), wheel to change item.
  // In build mode, the mouse (or the finger) aims at the tile: click places, right click removes, dragging paints.
  const canvas = document.getElementById('c');
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('pointerlockchange', () => {
    const was = aimLock.locked;
    aimLock.locked = document.pointerLockElement === canvas;
    if (aimLock.locked) aimLock.denied = 0;
    if (was && !aimLock.locked) {
      if (!aimLock.freed && aimLock.want) { handlers.wheelCancel?.(); handlers.quickCancel?.(); handlers.carMenuCancel?.(); aimLock.exitAt = performance.now(); handlers.pause(); clearKeys(); }   // (lo ha soltado Esc; the tool wheel, if open, closes first)
      aimLock.freed = false;
    }
  });
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !aimLock.locked) handlers.mouse?.(e.clientX, e.clientY, false); });
  // (with the tool wheel open the mouse is its own: wheel.js stops these on window before they get here; just in case)
  canvas.addEventListener('pointermove', e => {
    chord(e);
    if (handlers.wheelOpen?.() || handlers.quickOpen?.()) return;
    if (aimLock.locked) { if (Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) lookBy(e.movementX, e.movementY); return; }   // (sometimes it gives huge jumps: they are ignored)
    if (aimLock.want) { if (e.pointerType === 'mouse' && Math.abs(e.movementX) < 100 && Math.abs(e.movementY) < 100) lookBy(e.movementX, e.movementY); return; }   // (not caught yet: it turns the camera all the same)
    if (e.pointerType === 'mouse') { handlers.mouse?.(e.clientX, e.clientY, true); handlers.hover?.(e.clientX, e.clientY); }   // the tile under the mouse (for placing)
    if (!handlers.building?.()) return;
    handlers.point(e.clientX, e.clientY);
    if (e.buttons === 1) handlers.paint(e.clientX, e.clientY, true);
    else if (e.buttons & 2) handlers.unpaint(e.clientX, e.clientY, true);   // (the right one, alone or pressed while the left drags: chorded, no pointerdown)
  });
  canvas.addEventListener('pointerdown', e => {
    if (handlers.wheelOpen?.() || handlers.quickOpen?.()) return;
    shiftWithOther(); CTRL.other();   // (Shift+clic no agacha ni se sienta; Ctrl+click, macOS's right click, does not crouch)
    if (!handlers.enabled()) return;
    Audio.start();
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();   // (if one was typing in a search box, WASD moves again)
    if (e.pointerType === 'mouse' && aimLock.want && !aimLock.locked) { askLock(); if (aimLock.denied < 3) return; }   // (this click is for capturing the pointer; where the browser never lets it be caught, the click does what it says)
    if (handlers.building?.()) {
      handlers.point(e.clientX, e.clientY);
      if (e.button === 2) handlers.unpaint(e.clientX, e.clientY); else handlers.paint(e.clientX, e.clientY, false);
      return;
    }
    // (right click with a gun in the hand: held, it aims, as in shooting games; tapped, it keeps aiming until tapped again, for
    // a trackpad, whose one button cannot hold the secondary click and fire; firearms.js aimHold)
    if (e.pointerType === 'mouse' && e.button === 2 && handlers.aim?.(true, 'mouse') === true) { aimBtn = true; return; }
    // (right click: on a person, greet them, held, provoke them, social.js; on nobody, sit the dog down)
    if (e.pointerType === 'mouse' && e.button === SOCIAL_BUTTON) {
      const mid = aimLock.locked || aimLock.want, x = mid ? innerWidth / 2 : e.clientX, y = mid ? innerHeight / 2 : e.clientY;
      if (handlers.social?.(true, 'mouse', x, y) === true) { socialBtn = true; return; }
      handlers.secondary?.(x, y);
      return;
    }
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (!handlers.seated?.()) keys.use = true;   // (seated in a vehicle the button held uses nothing: only a dialogue's click, handlers.use)
    handlers.use();
  });
  addEventListener('pointerup', e => { if (e.pointerType === 'mouse') keys.use = false; if (aimBtn && e.button === 2) { aimBtn = false; handlers.aim?.(false, 'mouse'); } if (e.pointerType === 'mouse') chordL = false; if (socialBtn && e.button === SOCIAL_BUTTON) { socialBtn = false; handlers.social?.(false, 'mouse'); } handlers.release?.(); });
  let wheelAt = 0;
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    // Ctrl + wheel (or pinching the touchpad): bring the camera closer or further; the wheel alone changes item
    if (handlers.wheelOpen?.() || handlers.quickOpen?.()) return;
    if (handlers.seated?.()) return;   // (seated in a vehicle: the wheel neither changes the item nor the camera on foot. A trackpad's two fingers send many)
    if (e.ctrlKey && CAM.arch) { CAM.archDist = Math.max(ARCH.min, Math.min(ARCH.max, CAM.archDist * Math.exp(e.deltaY * 0.01))); return; }
    if (e.ctrlKey) { CAM.dist = Math.max(DIST.min, Math.min(DIST.max, CAM.dist * Math.exp(e.deltaY * 0.01))); return; }
    if (!handlers.enabled() || performance.now() - wheelAt < 60) return;
    wheelAt = performance.now();
    handlers.cycle(e.deltaY > 0 ? 1 : -1);
  }, { passive: false });

  // Touch buttons
  document.querySelectorAll('[data-k]').forEach(b => {
    const k = b.dataset.k;
    const up = () => { b.classList.remove('on'); if (k in keys) keys[k] = false; };
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (k === 'bag') { handlers.bag(); return; }
      if (k === 'build') { handlers.build(); return; }
      if (k === 'pause') { handlers.pause(); return; }
      if (k === 'craft') { handlers.craft(); return; }
      if (!handlers.enabled()) return;
      Audio.start();
      b.classList.add('on');
      if (k === 'act') handlers.interact();
      else if (k === 'use') { keys.use = true; handlers.use(); }
      else if (k === 'jump') handlers.jump();
      else if (k === 'crouch') handlers.crouch?.();
      else if (k === 'greet') handlers.social?.(true, 'touch', innerWidth / 2, innerHeight / 2);
      else keys[k] = true;
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, up));
  });
}
