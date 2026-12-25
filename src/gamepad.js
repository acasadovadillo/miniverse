// A gamepad (the Gamepad API, a controller with the standard mapping), behind ?mando. Polled once a frame from game.run
// (game.padPoll). Nothing here is game logic of its own: a button is a key of the keyboard (its keydown and keyup at the
// real times, so tap and hold mean what they mean on a keyboard, as src/mobile.js's buttons), the left stick sets the
// same keys.up/down/left/right the joystick and W A S D set, the right stick turns the camera as the mouse does
// (camera.js lookBy: Ajustes' sensitivity and invert Y), RT and LB/RB go through input.js padUse/padCycle (the mouse's
// paths). Layout: A use (E), B back (Esc), X jump (Space), Y ride (F), RT use, LT aim (first person while held), LB/RB
// and the D-pad's up/down the item in hand, LT held with a gun in it: X reloads (R), Start the pause (P), Back the map (M), L3 sprint on/off, R3 crouch (Ctrl).
// In a menu screen (ui/frontend.js), a list (ui/glist.js) or a window (ui/windows.js): the D-pad or the left stick move
// the focus (the screens' own arrows; in a window a ring around the button), A presses it, B goes back.
// Prompts that show E show A instead while the pad was the last thing touched (keymap.js setPadGlyphs).
// Playing, the D-pad's left/right are Tab: a tap goes back to the item held before (the last two swap), held opens the tool
// wheel (ui/wheel.js). With the tool wheel or the vehicle's menu (ui/vehiclewheel.js) open, the right stick picks by its angle
// and the D-pad steps through it (up and left back, down and right on); in the vehicle's menu A runs the one picked. B with the pointer locked pauses, as
// Start (a made-up Esc does not free the pointer, so input.js would wait for a pause that never comes).
// Ajustes › Game › Controller (settings.js): each stick's dead zone, its own invert Y, the rumble (rumble(): game.pad.rumble).
import { keys, padUse, padCycle, aimLock } from './input.js';
import { CAM, lookBy } from './camera.js';
import { physOf, setPadGlyphs } from './keymap.js';
import { apagada } from './opciones.js';
import { hud } from './ui/hud.js';
import { Settings, padDead } from './settings.js';
import { t } from './i18n.js';

const RUN = 0.8, SLANT = 0.38, TRIGGER = 0.45;   // (the dead zones: Ajustes, settings.js padDead)
const LOOK_X = 1100, LOOK_Y = 700;   // (px a second of mouse at full tilt, before lookBy's own scale)
const NAV_FIRST = 350, NAV_EVERY = 130;   // ms: a direction held in a menu repeats
// The standard mapping's buttons
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, BACK = 8, START = 9, L3 = 10, R3 = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
const N = 17;
const GLYPHS = { E: 'Ⓐ', F: 'Ⓨ' };
const KEY_OF = { Space: ' ', Escape: 'Escape', Enter: 'Enter', ControlLeft: 'Control', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' };

const prev = new Uint8Array(N);   // a button down in the last poll
const sent = new Array(N).fill(null);   // the key code a button's press sent (its letting go sends the same one)
const stick = { on: false, up: false, down: false, left: false, right: false, run: false, sprint: false };
const nav = { dir: 0, at: 0, next: 0 };   // (a direction held in a menu: 1 up, 2 down, 3 left, 4 right)
let sprint = false, aimed = false, padAim = false, wasFirst = false, rtOn = false, padLast = false, lastNow = 0, focusEl = null, count = 0;
let padIdx = -1, menuAim = false, aimX = 0, aimY = 0;   // (the pad in use; the right stick in a radial menu, where it was last sent)

function send(type, code) {
  dispatchEvent(new KeyboardEvent(type, { code, key: KEY_OF[code] || code.replace(/^Key/, '').toLowerCase(), bubbles: true, cancelable: true }));
}
// (a canonical key: the keyboard's key that does it now, which keymap.js translates back)
const keyDown = (i, canon) => { const c = physOf(canon); sent[i] = c; send('keydown', c); };
const keyUp = i => { if (sent[i]) { send('keyup', sent[i]); sent[i] = null; } };
const tapKey = canon => { const c = physOf(canon); send('keydown', c); send('keyup', c); };

function setPadLast(on) {
  if (padLast === on) return;
  padLast = on;
  document.body.classList.toggle('pad-input', on);
  hud.promptRefresh?.();   // (the prompts' E becomes A, or back)
  if (!on) unfocus();
}
function unfocus() { focusEl?.classList.remove('pad-focus'); focusEl = null; }

// What is open: 'front' (a menu screen or a list: their own arrows and Enter), 'win' (a window: the ring), or '' (playing)
function menuKind(game) {
  if (game.mode === 'map') return '';
  if (document.querySelector('.fe-open') || game.glist?.open) return 'front';
  if (document.querySelector('.win.show')) return 'win';
  return '';
}
const visible = el => el.offsetParent !== null && !el.disabled && !el.closest('[hidden]');
const FOCUSABLE = 'button, [role="button"], a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
// The ring to the next button that way (1 up, 2 down, 3 left, 4 right) in the window in front
function moveFocus(dir) {
  const wins = document.querySelectorAll('.win.show');
  let win = wins[wins.length - 1], best = null, bestD = Infinity;
  for (const w of wins) if ((+getComputedStyle(w).zIndex || 0) >= (+getComputedStyle(win).zIndex || 0)) win = w;
  if (!win) return;
  if (focusEl && !win.contains(focusEl)) unfocus();
  const all = win.querySelectorAll(FOCUSABLE);
  if (!focusEl) { for (const el of all) if (visible(el)) { best = el; break; } }
  else {
    const r = focusEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (const el of all) {
      if (el === focusEl || !visible(el)) continue;
      const q = el.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
      const along = dir === 1 ? -dy : dir === 2 ? dy : dir === 3 ? -dx : dx, across = dir <= 2 ? Math.abs(dx) : Math.abs(dy);
      if (along <= 2) continue;
      const d = along + across * 2;
      if (d < bestD) { bestD = d; best = el; }
    }
  }
  if (!best) return;
  unfocus();
  focusEl = best;
  best.classList.add('pad-focus');
  best.focus?.({ preventScroll: true });
  best.scrollIntoView?.({ block: 'nearest' });
}
const NAV_KEYS = [null, 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
function navStep(kind, dir) { if (kind === 'front') tapKey(NAV_KEYS[dir]); else moveFocus(dir); }

// The left stick lets go of what it set (only what it set: W A S D held meanwhile are the keyboard's)
function stickOff() {
  if (!stick.on) return;
  stick.on = false;
  if (stick.up) keys.up = false; if (stick.down) keys.down = false; if (stick.left) keys.left = false; if (stick.right) keys.right = false;
  if (stick.run) keys.run = keys.sprint = false;
  stick.up = stick.down = stick.left = stick.right = stick.run = stick.sprint = false;
}
function stickMove(x, y, can, dead) {
  const m = Math.min(1, Math.hypot(x, y));
  if (m < dead || !can) { stickOff(); return; }
  const ux = x / m, uy = y / m;
  // (out of breath, needs.js dropSprint took the sprint: the toggle goes off too, as the keyboard's three taps)
  if (stick.sprint && !keys.sprint) sprint = false;
  stick.on = true;
  keys.up = stick.up = uy < -SLANT; keys.down = stick.down = uy > SLANT; keys.left = stick.left = ux < -SLANT; keys.right = stick.right = ux > SLANT;
  stick.run = m > RUN;
  keys.run = stick.run; keys.sprint = stick.sprint = stick.run && sprint;
}

function press(i, game, kind) {
  if (kind) {
    if (i === A) { if (kind === 'win') { if (focusEl?.isConnected) focusEl.click(); else moveFocus(2); } else keyDown(i, 'Enter'); }
    else if (i === B || i === START) keyDown(i, 'Escape');
    else if (i === X && kind === 'win') game.invPad?.quick();   // (the inventory in front: X moves the chosen thing between the hands and the backpack, ui/inventory.js)
    else if (i === UP || i === DOWN || i === LEFT || i === RIGHT) { const dir = i - UP + 1; navStep(kind, dir); nav.dir = dir; nav.next = lastNow + NAV_FIRST; }
    return;
  }
  // (a radial menu open: the vehicle's, or the tool wheel)
  const cm = game.carMenu?.open ? game.carMenu : null, ring = cm || (game.wheel?.open ? game.wheel : null);
  if (cm && i === A) { if (cm.sel >= 0) cm.pick(cm.sel); else cm.cancel(); return; }
  switch (i) {
    case A: keyDown(i, 'KeyE'); break;
    case B: keyDown(i, aimLock.locked && !ring && !game.quick?.open ? 'KeyP' : 'Escape'); break;
    case LEFT: case RIGHT: if (ring) ring.step(i === LEFT ? -1 : 1); else if (game.mode === 'play') keyDown(i, 'Tab'); break;
    case X: keyDown(i, aimed && game.firearms?.gun() ? 'KeyR' : 'Space'); break;   // (aiming a gun: reload it, firearms.js)
    case Y: keyDown(i, 'KeyF'); break;
    case START: keyDown(i, game.mode === 'map' ? 'Escape' : 'KeyP'); break;
    case BACK: keyDown(i, 'KeyM'); break;
    case R3: keyDown(i, 'ControlLeft'); break;
    case L3: sprint = !sprint; break;
    case UP: case DOWN: if (ring) ring.step(i === UP ? -1 : 1); else padCycle(i === UP ? -1 : 1); break;
    case LB: padCycle(-1); break;
    case RB: padCycle(1); break;
  }
}

function poll(game, now) {
  const dt = Math.min(0.1, Math.max(0, (now - lastNow) / 1000));
  lastNow = now;
  if (!count) return;
  const pads = navigator.getGamepads?.();
  let p = null;
  if (pads) for (let i = 0; i < pads.length; i++) if (pads[i]?.connected && pads[i].mapping === 'standard') { p = pads[i]; padIdx = i; break; }
  if (!p) { stickOff(); padIdx = -1; return; }
  const deadL = padDead('padDeadL'), deadR = padDead('padDeadR');
  const bt = p.buttons, ax = p.axes, kind = menuKind(game), playing = game.mode === 'play' && !kind;
  let any = false;
  for (let i = 0; i < N && i < bt.length; i++) {
    const v = i === LT || i === RT ? bt[i].value > TRIGGER : bt[i].pressed;
    if (v) any = true;
    if (v === !!prev[i]) continue;
    prev[i] = v ? 1 : 0;
    if (v) press(i, game, kind);
    else { keyUp(i); if (i - UP + 1 === nav.dir) nav.dir = 0; }
  }
  // RT: the mouse's left button; LT: aim, first person while held (back to the view it was when let go)
  const rt = !!prev[RT] && playing;
  if (rt !== rtOn) { rtOn = rt; padUse(rt); }
  const lt = !!prev[LT] && playing && !CAM.arch;
  if (lt !== aimed) { aimed = lt; if (lt) { wasFirst = CAM.first; CAM.first = true; } else CAM.first = wasFirst; }
  if (lt !== padAim) { if (lt) padAim = game.firearms?.aimHold('pad', true) === true; else { padAim = false; game.firearms?.aimHold('pad', false); } }   // (with a gun in the hand, LT aims it too: firearms.js)
  const lx = ax[0] || 0, ly = ax[1] || 0, rx = ax[2] || 0, ry = ax[3] || 0;
  if (Math.hypot(lx, ly) > deadL || Math.hypot(rx, ry) > deadR) any = true;
  if (any) setPadLast(true);
  if (kind) {
    stickOff();
    // (the left stick in a menu: a direction, as the D-pad, with the same repeat)
    if (!nav.dir || prev[UP] + prev[DOWN] + prev[LEFT] + prev[RIGHT] === 0) {
      const m = Math.hypot(lx, ly), dir = m < 0.5 ? 0 : Math.abs(ly) > Math.abs(lx) ? (ly < 0 ? 1 : 2) : (lx < 0 ? 3 : 4);
      if (dir !== nav.dir) { nav.dir = dir; if (dir) { navStep(kind, dir); nav.next = now + NAV_FIRST; } }
    }
    if (nav.dir && now >= nav.next) { navStep(kind, nav.dir); nav.next = now + NAV_EVERY; }
    return;
  }
  nav.dir = 0;
  if (focusEl) unfocus();
  stickMove(lx, ly, game.mode === 'play' || game.mode === 'map', deadL);
  if (!playing) { menuAim = false; return; }
  const rm = Math.hypot(rx, ry);
  // (a radial menu open: the right stick is its, as the mouse is; sent again only when it moved)
  const ring = game.carMenu?.open ? game.carMenu : game.wheel?.open ? game.wheel : null;
  if (ring) {
    if (rm > deadR) { if (!menuAim || Math.abs(rx - aimX) + Math.abs(ry - aimY) > 0.03) { menuAim = true; aimX = rx; aimY = ry; ring.aimAt(rx, ry); } }
    else if (menuAim) { menuAim = false; ring.aimAt(0, 0); }
    return;
  }
  menuAim = false;
  // The right stick: the camera, a curve for fine aim near the middle (its own invert Y: lookBy turns it with the mouse's)
  if (rm > deadR) {
    const k = (rm - deadR) / (1 - deadR) / rm, c = k * k * rm, inv = (Settings.v.padInvertY === true) !== CAM.invY ? -1 : 1;
    lookBy(rx * c * LOOK_X * dt, inv * ry * c * LOOK_Y * dt);
  }
}

// A short, weak rumble (a hit taken, a shot, a fish's bite), if the pad has one, is in use and Ajustes allows it. strong and
// weak: 0-1, the two motors; ms: how long
function rumble(strong, weak, ms) {
  if (!count || !padLast || padIdx < 0 || Settings.v.padRumble === false) return;
  const act = navigator.getGamepads?.()[padIdx]?.vibrationActuator;
  if (!act?.playEffect) return;
  try { act.playEffect('dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch { /* (no rumble) */ }
}

export function initGamepad(game) {
  if (apagada('mando') || !navigator.getGamepads) return;
  const css = document.createElement('style');
  css.textContent = '.pad-focus { outline: 3px solid #f2c94c !important; outline-offset: 2px; border-radius: 6px; }';
  document.head.append(css);
  addEventListener('gamepadconnected', e => {
    if (e.gamepad?.mapping !== 'standard') return;
    count++;
    hud.toast(t('pad.connected'), 'ok');
  });
  addEventListener('gamepaddisconnected', e => {
    if (e.gamepad?.mapping !== 'standard') return;
    count = Math.max(0, count - 1);
    // (everything it held is let go)
    for (let i = 0; i < N; i++) { if (prev[i]) keyUp(i); prev[i] = 0; }
    stickOff(); if (rtOn) { rtOn = false; padUse(false); } if (aimed) { aimed = false; CAM.first = wasFirst; } if (padAim) { padAim = false; game.firearms?.aimHold('pad', false); }
    setPadLast(false);
    hud.toast(t('pad.disconnected'), 'warn');
  });
  // (the keyboard or the mouse touched: the prompts show the keys again)
  const away = e => { if (e.isTrusted) setPadLast(false); };
  addEventListener('keydown', away, true);
  addEventListener('pointerdown', away, true);
  addEventListener('mousemove', e => { if (e.isTrusted && (Math.abs(e.movementX) > 2 || Math.abs(e.movementY) > 2)) setPadLast(false); }, true);
  setPadGlyphs(k => (padLast ? GLYPHS[k] || null : null));
  game.padPoll = now => poll(game, now);
  game.pad = { get connected() { return count > 0; }, get last() { return padLast; }, rumble };   // (for the console; rumble: combat.js, brawl.js, firearms.js, fishing.js)
}
