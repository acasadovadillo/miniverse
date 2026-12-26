// Phones and tablets (the owner, 2026-12-12: until now the game was desktop only). On a touch screen: held upright, a
// screen asks to turn it sideways, and the game only starts once it is (waitLandscape, main.js); turned back upright later,
// the same screen covers the game again. The first touch asks for full screen and a landscape lock (where the browser
// allows it). In play: a joystick at the bottom left (initJoystick: keys.up/down/left/right, pushed to the edge it jogs)
// and the buttons at the bottom right (index.html #touch, input.js); one finger dragged on the rest of the screen turns
// the camera and tilts it (phoneCamera: the shoulder camera higher than on a desktop). Left alone for IDLE_MS, the joystick and
// the buttons fade out, and any touch brings them back (idleFade).
import { keys } from './input.js';
import { physOf } from './keymap.js';
import { CAM, PITCH, LOOK, SHOULDER } from './camera.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';

export const isMobile = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 1024;
const portrait = () => innerHeight > innerWidth;
const es = () => /^es\b/i.test(navigator.language || '') || document.documentElement.lang === 'es';

let cover = null;
export const SHORT = 360;
function show() { if (cover) cover.hidden = !portrait(); }
export function waitLandscape() {
  if (!isMobile()) return Promise.resolve();
  document.body.classList.add('mobile');
  phoneCamera();
  cover = document.createElement('div');
  cover.id = 'rotate';
  cover.innerHTML = `<div class="rot-phone"></div><p>${es() ? 'Gira el móvil en horizontal para jugar' : 'Turn your phone sideways to play'}</p>`;
  document.body.append(cover);
  addEventListener('resize', show); addEventListener('orientationchange', show);
  // (a short window, under SHORT px high (Safari's bars in sight on an iPhone held sideways): body.short, read on a resize, never
  // in a frame. index.html and minimap.js make the HUD smaller for it)
  const short = () => document.body.classList.toggle('short', innerHeight < SHORT);
  addEventListener('resize', short); short();
  // (full screen and the lock need a touch to ask)
  const ask = () => {
    const d = document.documentElement;
    try { (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d)?.catch?.(() => {}); } catch { /* not allowed: as it is */ }
    try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch { /* idem */ }
  };
  addEventListener('pointerdown', ask, { once: true });
  show();
  return new Promise(res => {
    const check = () => { if (!portrait()) { removeEventListener('resize', check); removeEventListener('orientationchange', check); res(); } };
    addEventListener('resize', check); addEventListener('orientationchange', check);
    check();
  });
}

// The shoulder camera on a phone (camera.js SHOULDER; the user, 2026-12-24: on foot it sat at ground level and a finger could
// not tilt it): by default PHONE_CAM.pitch0 rad down (as made, 0.12: nearly level, which on a short landscape screen shows
// little but the ground ahead) and far × farther back; a finger tilts it from low (a little under the head, looking up) to
// high (nearly straight down). CAM.look's limits follow from the pitches (pitch = pitch0 - look × 0.85)
const PHONE_CAM = { pitch0: 0.36, low: -0.4, high: 1.25, far: 1.25 };
export function phoneCamera() {
  const P = PHONE_CAM;
  Object.assign(SHOULDER, { pitch0: P.pitch0, pitchMax: P.high, lookMin: (P.pitch0 - P.high) / 0.85, lookMax: (P.pitch0 - P.low) / 0.85, far: P.far });
}

// Left alone (the user, 2026-12-24: «too many buttons on screen»): IDLE_MS after the last finger is lifted, with the drawer
// shut, body.touch-idle fades the joystick and the buttons out (index.html; still there to be pressed); any touch on the
// screen brings them back at once. Only fingers and pens count: a mouse never fades them (on a desktop they are not shown)
const IDLE_MS = 4000;
function idleFade() {
  const down = new Set();
  let timer = 0;
  const fade = () => {
    timer = 0;
    if (down.size) return;
    if (document.getElementById('tdrawer')?.hidden === false) { timer = setTimeout(fade, IDLE_MS); return; }   // (the drawer open: it waits)
    document.body.classList.add('touch-idle');
  };
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    down.add(e.pointerId);
    clearTimeout(timer); timer = 0;
    const body = document.body;
    if (!body.classList.contains('touch-idle')) return;
    body.classList.remove('touch-idle');
    // (a finger on a faded button only brings the buttons back: it does not press what it cannot see. The joystick is the
    // exception, so that one can walk at once)
    if (e.target.closest?.('#touch') && !e.target.closest('#joy')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  const up = e => {
    if (!down.delete(e.pointerId) || down.size) return;
    clearTimeout(timer); timer = setTimeout(fade, IDLE_MS);
  };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}

// The joystick: knob within the ring; past DEAD of the radius it moves, past RUN it jogs. The way is the camera's, as W A S D
const DEAD = 0.25, RUN = 0.85, SLANT = 0.38;
// enabled(): the game is being played; seated(): in a vehicle (its cameras tilt with CAM.look, vehicles3d.js)
export function initJoystick(enabled, seated = () => false) {
  const box = document.getElementById('touch');
  if (!box || document.getElementById('joy')) return;
  initKeys(box);
  idleFade();
  const ring = document.createElement('div'); ring.id = 'joy';
  const knob = document.createElement('i'); ring.append(knob); box.append(ring);
  let id = null;
  const set = (dx, dy) => {
    const r = ring.clientWidth / 2 || 75, m = Math.min(1, Math.hypot(dx, dy) / r), a = Math.atan2(dy, dx);
    const kx = Math.cos(a) * m * r, ky = Math.sin(a) * m * r;
    knob.style.transform = `translate(${kx}px, ${ky}px)`;
    const on = m > DEAD && enabled(), ux = Math.cos(a), uy = Math.sin(a);
    keys.up = on && uy < -SLANT; keys.down = on && uy > SLANT; keys.left = on && ux < -SLANT; keys.right = on && ux > SLANT;
    keys.run = on && m > RUN; keys.sprint = false;
  };
  const center = () => { const b = ring.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; };
  ring.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { ring.setPointerCapture?.(id); } catch { /* (a pointer that is not live any more) */ } const [cx, cy] = center(); set(e.clientX - cx, e.clientY - cy); });
  ring.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const [cx, cy] = center(); set(e.clientX - cx, e.clientY - cy); });
  const end = e => { if (e.pointerId !== id) return; id = null; set(0, 0); knob.style.transform = ''; };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => ring.addEventListener(t, end));
  // One finger on the world (not on a button, a window or the joystick): the camera turns and tilts
  let drag = null;
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || drag || document.body.classList.contains('building') || e.target.closest?.('#touch, #prompt .pr, .win, .panel, button, input, textarea, #health-panel, .screen')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || !enabled()) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    const k = CAM.sens, ky = CAM.invY ? -k : k;   // (Ajustes' look sensitivity and invert Y: settings.js)
    CAM.yaw -= dx * 0.006 * k;
    // (a finger down: the view looks further down. The high camera tilts with CAM.pitch; the shoulder one, first person and the
    // vehicles' cameras with CAM.look, which each keeps within its own limits: the shoulder's are SHOULDER's, the rest LOOK's)
    if (CAM.first || seated()) CAM.look = Math.max(LOOK.min, Math.min(LOOK.max, (CAM.look || 0) - dy * 0.004 * ky));
    else if (CAM.view === 'shoulder') CAM.look = Math.max(SHOULDER.lookMin, Math.min(SHOULDER.lookMax, (CAM.look || 0) - dy * (0.004 / 0.85) * ky));
    else CAM.pitch = Math.max(PITCH.min, Math.min(PITCH.max, CAM.pitch + dy * 0.004 * ky));
  });
  const stop = e => { if (drag && e.pointerId === drag.id) drag = null; };
  addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
}

// ---------- the keys (the owner, 2026-12-12: the chat, X, sitting by holding crouch… had no way on a phone) ----------
// Every button is a keyboard key: pressed, the game gets its keydown; let go, its keyup, at the real times, so that
// tap and hold mean what they mean on a keyboard (input.js: Shift held sits down, E held…; the tool wheel's
// round button is the exception, one tap opens it: touchHooks). The keyup is caught on window before anything (the tool wheel swallows the
// pointer while it is open). TAP keys go down and up together when the finger lifts (the chat: iOS shows the keyboard only
// for a field focused on a lifted finger).
const KEY_OF = { Space: ' ', ShiftLeft: 'Shift', Tab: 'Tab' };
// (code: what the button does; sent as the key the player has for it, which keymap.js turns back)
const send = (type, code) => dispatchEvent(new KeyboardEvent(type, { code: physOf(code), key: KEY_OF[code] || code.replace(/^Key/, '').toLowerCase(), bubbles: true, cancelable: true }));
const TAP = new Set(['KeyT']);
// What the game hangs here for a button that is not a key (main.js): wheel, the round button in the middle of the bottom row,
// which opens the tool wheel with one tap and leaves it open until a slot or the outside is tapped (the user, 2026-12-26:
// «press the button once and the wheel shows; it does not close until you pick a slot, or tap outside it»; ui/wheel.js tap)
export const touchHooks = { wheel: null };
// [code, glyph, label key], top to bottom. One column at the right edge under the minimap (the user, 2026-12-25, on an
// iPhone 12 Pro: «put all these buttons in a column at the right margin, under the minimap»): over them the context slot
// (the gun's aim, crosshair.js, and the car's radio). Jump and crouch first, right under the minimap (the user, 2026-12-26),
// always there and so always in the same place (CSS order); under them what shows only when it does something (touchContext). #tcol shares its height out: the
// buttons are pills up to TK_H px high that grow thinner when more of them show (a gun in the hands), the use button
// one more of them, the same size (the user, 2026-12-25: «all the buttons on the right the same size»), and the hidden
// ones (seated, building, a talk) take no room
const MAIN = [
  ['KeyX', 'X', 'touch.x'], ['KeyE', 'E', 'touch.e'], 'use', ['ShiftLeft', '⤓', 'touch.shift'], ['Space', '⤒', 'touch.jump'],
];
const TK_H = 40;   // (the width: the minimap's, --mm, the user 2026-12-26: «as wide as the minimap»; routemark.js keeps the route's mark clear of it)
// the bottom row, in the middle of the screen, ROW_STEP apart, with the tool wheel (Tab) right in its middle (the user,
// 2026-12-26: «the bottom bar centred, and the tool wheel in the centre of its icons»): the menu, the bag and the map on its
// left, the chat, crafting (out of the drawer, so that both sides have three) and the drawer behind ⋯ on its right
const ROW_STEP = 52;
const ROW = [['pause'], ['KeyI', '🎒', 'touch.i'], ['KeyM', '🗺', 'touch.m'], ['Tab', '◎', 'touch.f'], ['KeyT', '💬', 'touch.t'], ['KeyC', '🧰', 'touch.c'], ['more', '⋯', 'touch.more']];
const rowLeft = i => `calc(50% + ${(i - (ROW.length - 1) / 2) * ROW_STEP - 22}px)`;
const DRAWER = [
  ['KeyB', '🔨', 'touch.b'], ['KeyJ', '📖', 'touch.j'], ['KeyO', '❤', 'touch.o'], ['KeyV', '👁', 'touch.z'],
  ['KeyQ', '⤵', 'touch.q'], ['KeyR', '⟳', 'touch.r'], ['KeyF', '🐎', 'touch.ride'], ['KeyN', '♪', 'touch.n'], ['KeyG', '✋', 'touch.g'],
  ['KeyH', '⤴', 'touch.h'], ['KeyZ', '👥', 'touch.tab'], ['KeyU', '📐', 'touch.u'], ['KeyK', '🦵', 'touch.kick'], ['KeyY', '✋', 'touch.y'],
];
const label = k => { const v = t(k); return v === k ? '' : v; };
// What the column shows (the user, 2026-12-26: «jump, crouch and the tool wheel always; action, remove and use only as what
// I come near to, and what I hold, lets me»; and then: «over the thing, as in GTA VI», so E and X are mostly rows over it,
// the prompt's): game.js render says, each frame, whether E, X and the use button are needed in the column here. One that does shows at once; one that stops doing it goes CTX_LINGER ms later (a glance away does not take it from
// under the finger), and never while it is pressed
const CTX_LINGER = 900, ctxUntil = { E: 0, X: 0, use: 0 };
let ctxEls = null;
export function touchContext(e, x, use) {
  if (!ctxEls) {
    const c = document.getElementById('tcol');
    if (!c) return;
    ctxEls = { E: c.querySelector("[data-key='KeyE']"), X: c.querySelector("[data-key='KeyX']"), use: c.querySelector("[data-k='use']") };
  }
  const T = performance.now();
  for (const [k, on] of [['E', e], ['X', x], ['use', use]]) {
    const b = ctxEls[k];
    if (!b) continue;
    if (on || b.classList.contains('on')) ctxUntil[k] = T + CTX_LINGER;
    const off = T >= ctxUntil[k];
    if (off !== b.classList.contains('ctx-off')) b.classList.toggle('ctx-off', off);
  }
}
function initKeys(box) {
  // (the old buttons that now are keys go; «use» and the pause stay as they were)
  box.querySelectorAll('[data-k]').forEach(b => { if (b.dataset.k !== 'use' && b.dataset.k !== 'pause') b.remove(); });
  const css = document.createElement('style');
  css.textContent = `
  #touch .tk { position: fixed; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; padding: 0; margin-right: env(safe-area-inset-right, 0px); margin-bottom: env(safe-area-inset-bottom, 0px); }
  #touch .tk small { font: 600 8.5px var(--font-ui, sans-serif); opacity: .85; margin-top: 2px; letter-spacing: .02em; }
  /* (the row at the bottom, in the middle: 44 px squares 8 px apart, ROW) */
  #touch .tr, body.mobile #touch [data-k='pause'] { position: fixed; right: auto; bottom: 12px; width: 44px; height: 44px; border-radius: 12px; font-size: 20px; padding: 0; margin: 0 0 env(safe-area-inset-bottom, 0px); }
  #touch .tr[data-key='Tab'] { border-radius: 50%; font-size: 22px; }   /* (the tool wheel, in the middle: round, as the wheel it opens) */
  /* (the column: from under the minimap to the bottom, filled from the top down; the full interface's time goes left of it, index.html) */
  #tcol { position: fixed; right: calc(10px + env(safe-area-inset-right, 0px)); top: calc(var(--mm, 104px) + 14px); bottom: calc(6px + env(safe-area-inset-bottom, 0px)); width: var(--mm, 104px); display: flex; flex-direction: column; align-items: center; justify-content: flex-start; gap: 4px; pointer-events: none; }
  #touch #tcol [data-key='Space'] { order: -2; } #touch #tcol [data-key='ShiftLeft'] { order: -1; }   /* (jump and crouch, always there: first, right under the minimap) */
  #touch #tcol > * { position: static !important; margin: 0 !important; pointer-events: auto; }
  #touch #tcol .tk { flex: 0 1 ${TK_H}px; width: 100%; height: auto; min-height: 0; max-height: ${TK_H}px; overflow: hidden; border-radius: 12px; flex-direction: row; justify-content: flex-start; gap: 6px; padding: 0 8px; font-size: 16px; box-sizing: border-box; }
  #touch #tcol .tk > span { flex: none; width: 18px; text-align: center; }
  #touch #tcol .tk small { margin: 0; font-size: 10.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #touch #tcol [data-k='use'] { flex: 0 1 ${TK_H}px; width: 100%; height: auto; min-height: 0; max-height: ${TK_H}px; overflow: hidden; border-radius: 12px; display: flex; flex-direction: row; align-items: center; justify-content: flex-start; gap: 6px; padding: 0 8px; box-sizing: border-box; font-size: 16px; line-height: 1; }
  #touch #tcol .ctx-off { display: none !important; }   /* (E, X and use with nothing to do: touchContext) */
  #touch #tcol [data-k='use'] > span { flex: none; width: 18px; text-align: center; }
  #touch #tcol [data-k='use'] small { margin: 0; font: 600 10.5px var(--font-ui, sans-serif); opacity: .85; white-space: nowrap; }
  /* (the drawer behind the dots: six columns of 54 x 50 over the row, scrolled if a short window cannot hold it) */
  #tdrawer { position: fixed; left: 50%; transform: translateX(-50%); bottom: 64px; display: grid; grid-template-columns: repeat(6, 54px); grid-auto-rows: 50px; gap: 6px; padding: 10px; box-sizing: border-box; max-height: calc(100vh - 72px - env(safe-area-inset-bottom, 0px)); overflow-y: auto; overscroll-behavior: contain; border-radius: 14px; background: rgba(12, 14, 18, .82); border: 1px solid rgba(255, 255, 255, .15); margin-bottom: env(safe-area-inset-bottom, 0px); }
  #tdrawer[hidden] { display: none; }
  #tdrawer button { position: static; width: 54px; height: 50px; border-radius: 10px; font-size: 18px; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 0; margin: 0; }
  #tdrawer small { font: 600 8.5px var(--font-ui, sans-serif); margin-top: 3px; opacity: .85; max-width: 52px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  body.building #touch [data-key='KeyE'], body.building #touch [data-key='KeyY'] { display: none; }
  #touch .tradio { display: none; } body.car-radio #touch .tradio { display: flex; }
  /* (seated in a vehicle: crouch, the tools and remove do nothing there, and the dashboard goes where they were. In a talk, or a
     question of hud.ask, its list of answers takes the right side, so the arc goes, and a finger cannot press it through the list) */
  body.dash-on #touch [data-key='ShiftLeft'], body.dash-on #touch [data-key='Tab'], body.dash-on #touch [data-key='KeyX'],
  body.tk-on #touch .tk, body.tk-on #touch [data-k='use'], body.mobile.tk-on #touch #gun-aim,
  body.ask-on #touch .tk, body.ask-on #touch [data-k='use'], body.mobile.ask-on #touch #gun-aim { display: none; }`;
  document.head.append(css);
  const mk = (code, glyph, lk, cls) => {
    const b = document.createElement('button');
    b.className = 'tb ' + cls; b.dataset.key = code; b.setAttribute('aria-label', label(lk) || code);
    b.innerHTML = `<span>${glyph}</span>`;
    return b;
  };
  const col = document.createElement('div'); col.id = 'tcol'; box.append(col);
  // (?radio) The car radio's button, only while seated (carradio.js: body.car-radio): R pressed, so a tap changes station and a hold turns it off
  if (!apagada('radio')) {
    const b = mk('KeyR', '📻', 'touch.radio', 'tk tradio');
    b.insertAdjacentHTML('beforeend', `<small>${label('touch.radio')}</small>`);
    col.append(b);
  }
  for (const m of MAIN) {
    if (m === 'use') {   // (the old use button, index.html: a pill like the others, the same size)
      const use = box.querySelector("[data-k='use']");
      if (use) { use.innerHTML = `<span>${use.textContent.trim() || '⚒'}</span><small>${label('gui.touch.use')}</small>`; col.append(use); }
      continue;
    }
    const [code, glyph, lk] = m, b = mk(code, glyph, lk, 'tk');
    b.insertAdjacentHTML('beforeend', `<small>${label(lk)}</small>`);
    col.append(b);
  }
  ROW.forEach(([code, glyph, lk], i) => {
    if (code === 'pause') { const b = box.querySelector("[data-k='pause']"); if (b) b.style.left = rowLeft(i); return; }   // (the old pause button, index.html)
    const b = mk(code, glyph, lk, 'tr'); b.style.left = rowLeft(i); box.append(b);
  });
  const drawer = document.createElement('div'); drawer.id = 'tdrawer'; drawer.hidden = true;
  for (const [code, glyph, lk] of DRAWER) { const b = mk(code, glyph, lk, 'td'); b.dataset.tap = '1'; b.insertAdjacentHTML('beforeend', `<small>${label(lk)}</small>`); drawer.append(b); }
  box.append(drawer);
  const down = new Map();   // pointerId → { code, tap, b, use? }
  // The rows over a thing or a person (hud.prompt, ui/prompts.js: «E Open the door», «Y Greet»): on a phone each is a button
  // (the user, 2026-12-26: «the buttons of the context over the thing, as in GTA VI»): pressed, its key goes down, let go, up,
  // so a row that is held (X to gut, Y to provoke, E for a car's menu) is held with the finger. A tap's row («mouse:l»: fell,
  // pick, a plan's swings) presses the use button. Caught before anything, so the finger does not turn the camera too
  const ROW_KEY = k => k === 'mouse:l' ? 'use' : /^[A-Z]$/.test(k) ? 'Key' + k : null;
  addEventListener('pointerdown', e => {
    const row = e.target.closest?.('#prompt.show .pr[data-key]');
    if (!row) return;
    e.preventDefault(); e.stopPropagation();
    const code = ROW_KEY(row.dataset.key);
    if (!code || down.has(e.pointerId)) return;
    row.classList.add('on');
    if (code === 'use') {
      const u = box.querySelector("[data-k='use']");
      if (!u) return;
      u.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: e.pointerId, pointerType: 'touch', isPrimary: true }));
      down.set(e.pointerId, { code, tap: false, b: row, use: u });
      return;
    }
    down.set(e.pointerId, { code, tap: false, b: row });
    send('keydown', code);
  }, true);
  box.addEventListener('pointerdown', e => {
    const b = e.target.closest?.('[data-key]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const code = b.dataset.key;
    if (code === 'more') { drawer.hidden = !drawer.hidden; return; }
    if (code === 'Tab' && touchHooks.wheel) { touchHooks.wheel(); return; }   // (the tool wheel: a tap opens it, see touchHooks)
    const tap = TAP.has(code) || !!b.dataset.tap;
    down.set(e.pointerId, { code, tap, b });
    b.classList.add('on');
    if (!tap) send('keydown', code);
  });
  const up = e => {
    const d = down.get(e.pointerId);
    if (!d) return;
    down.delete(e.pointerId); d.b.classList.remove('on');
    if (d.use) { d.use.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: e.pointerId, pointerType: 'touch' })); return; }
    if (d.tap) {
      if (e.type === 'pointercancel') return;
      if (d.b.closest('#tdrawer')) drawer.hidden = true;
      send('keydown', d.code);
    }
    send('keyup', d.code);
  };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}
