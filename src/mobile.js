// Phones and tablets (the owner, 2026-12-12: until now the game was desktop only). On a touch screen: held upright, a
// screen asks to turn it sideways, and the game only starts once it is (waitLandscape, main.js); turned back upright later,
// the same screen covers the game again. The first touch asks for full screen and a landscape lock (where the browser
// allows it). In play: a joystick at the bottom left (initJoystick: keys.up/down/left/right, pushed to the edge it jogs)
// and the buttons at the bottom right (index.html #touch, input.js); one finger dragged on the rest of the screen turns
// the camera.
import { keys } from './input.js';
import { physOf } from './keymap.js';
import { CAM, PITCH } from './camera.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';

export const isMobile = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 1024;
const portrait = () => innerHeight > innerWidth;
const es = () => /^es\b/i.test(navigator.language || '') || document.documentElement.lang === 'es';

let cover = null;
function show() { if (cover) cover.hidden = !portrait(); }
export function waitLandscape() {
  if (!isMobile()) return Promise.resolve();
  document.body.classList.add('mobile');
  cover = document.createElement('div');
  cover.id = 'rotate';
  cover.innerHTML = `<div class="rot-phone"></div><p>${es() ? 'Gira el móvil en horizontal para jugar' : 'Turn your phone sideways to play'}</p>`;
  document.body.append(cover);
  addEventListener('resize', show); addEventListener('orientationchange', show);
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

// The joystick: knob within the ring; past DEAD of the radius it moves, past RUN it jogs. The way is the camera's, as W A S D
const DEAD = 0.25, RUN = 0.85, SLANT = 0.38;
export function initJoystick(enabled) {
  const box = document.getElementById('touch');
  if (!box || document.getElementById('joy')) return;
  initKeys(box);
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
    if (e.pointerType !== 'touch' || drag || document.body.classList.contains('building') || e.target.closest?.('#touch, .win, .panel, button, input, textarea, #health-panel, .screen')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || !enabled()) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    const k = CAM.sens, ky = CAM.invY ? -k : k;   // (Ajustes' look sensitivity and invert Y: settings.js)
    CAM.yaw -= dx * 0.006 * k;
    // (the shoulder camera, the phone's own, tilts by CAM.look: CAM.pitch is only the high one's, and moving it did nothing)
    if (!CAM.first && CAM.view !== 'shoulder') CAM.pitch = Math.max(PITCH.min, Math.min(PITCH.max, CAM.pitch + dy * 0.004 * ky));
    else CAM.look = Math.max(-1.2, Math.min(1.2, (CAM.look || 0) - dy * 0.004 * ky));
  });
  const stop = e => { if (drag && e.pointerId === drag.id) drag = null; };
  addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
}

// ---------- the keys (the owner, 2026-12-12: the chat, X, sitting by holding crouch… had no way on a phone) ----------
// Every button is a keyboard key: pressed, the game gets its keydown; let go, its keyup, at the real times, so that
// tap and hold mean what they mean on a keyboard (input.js: Shift held sits down, F held opens the tool wheel and the same
// finger dragged picks a tool, E held…). The keyup is caught on window before anything (the tool wheel swallows the
// pointer while it is open). TAP keys go down and up together when the finger lifts (the chat: iOS shows the keyboard only
// for a field focused on a lifted finger).
const KEY_OF = { Space: ' ', ShiftLeft: 'Shift', Tab: 'Tab' };
// (code: what the button does; sent as the key the player has for it, which keymap.js turns back)
const send = (type, code) => dispatchEvent(new KeyboardEvent(type, { code: physOf(code), key: KEY_OF[code] || code.replace(/^Key/, '').toLowerCase(), bubbles: true, cancelable: true }));
const TAP = new Set(['KeyT']);
// [code, glyph, label key, right, bottom, size]
const MAIN = [
  ['KeyE', 'E', 'touch.e', 30, 150, 56], ['Space', '⤒', 'touch.jump', 112, 64, 60], ['KeyX', 'X', 'touch.x', 112, 140, 52],
  ['ShiftLeft', '⤓', 'touch.shift', 190, 24, 54], ['Tab', '◎', 'touch.f', 190, 92, 52], ['KeyY', '✋', 'touch.y', 190, 160, 52],
];
// the bottom middle row (with the old pause button last) and the drawer behind ⋯
const ROW = [['KeyI', '🎒', 'touch.i'], ['KeyM', '🗺', 'touch.m'], ['KeyT', '💬', 'touch.t'], ['more', '⋯', 'touch.more']];
const DRAWER = [
  ['KeyC', '🧰', 'touch.c'], ['KeyB', '🔨', 'touch.b'], ['KeyJ', '📖', 'touch.j'], ['KeyO', '❤', 'touch.o'], ['KeyV', '👁', 'touch.z'],
  ['KeyQ', '⤵', 'touch.q'], ['KeyR', '⟳', 'touch.r'], ['KeyF', '🐎', 'touch.ride'], ['KeyN', '♪', 'touch.n'], ['KeyG', '✋', 'touch.g'],
  ['KeyH', '⤴', 'touch.h'], ['KeyZ', '👥', 'touch.tab'], ['KeyU', '📐', 'touch.u'], ['KeyK', '🦵', 'touch.kick'],
];
const label = k => { const v = t(k); return v === k ? '' : v; };
function initKeys(box) {
  // (the old buttons that now are keys go; «use» and the pause stay as they were)
  box.querySelectorAll('[data-k]').forEach(b => { if (b.dataset.k !== 'use' && b.dataset.k !== 'pause') b.remove(); });
  const css = document.createElement('style');
  css.textContent = `
  #touch .tk { position: fixed; border-radius: 50%; display: flex; flex-direction: column; align-items: center; justify-content: center; line-height: 1; padding: 0; margin-right: env(safe-area-inset-right, 0px); margin-bottom: env(safe-area-inset-bottom, 0px); }
  #touch .tk small { font: 600 8.5px var(--font-ui, sans-serif); opacity: .85; margin-top: 2px; letter-spacing: .02em; }
  #touch .tr { position: fixed; bottom: 8px; width: 46px; height: 46px; border-radius: 12px; font-size: 20px; padding: 0; margin-bottom: env(safe-area-inset-bottom, 0px); }
  body.mobile #touch [data-k='pause'] { left: calc(50% + 86px); right: auto; bottom: 8px; width: 46px; height: 46px; border-radius: 12px; margin-bottom: env(safe-area-inset-bottom, 0px); }
  #tdrawer { position: fixed; left: calc(172px + env(safe-area-inset-left, 0px)); bottom: 64px; display: grid; grid-template-columns: repeat(4, 62px); gap: 8px; padding: 10px; border-radius: 14px; background: rgba(12, 14, 18, .82); border: 1px solid rgba(255, 255, 255, .15); margin-bottom: env(safe-area-inset-bottom, 0px); }
  #tdrawer[hidden] { display: none; }
  #tdrawer button { position: static; width: 62px; height: 54px; border-radius: 10px; font-size: 18px; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 0; }
  #tdrawer small { font: 600 9px var(--font-ui, sans-serif); margin-top: 3px; opacity: .85; }
  body.building #touch [data-key='KeyE'], body.building #touch [data-key='KeyY'] { display: none; }
  #touch .tradio { display: none; } body.car-radio #touch .tradio { display: flex; }`;
  document.head.append(css);
  const mk = (code, glyph, lk, cls) => {
    const b = document.createElement('button');
    b.className = 'tb ' + cls; b.dataset.key = code; b.setAttribute('aria-label', label(lk) || code);
    b.innerHTML = `<span>${glyph}</span>`;
    return b;
  };
  for (const [code, glyph, lk, r, bt, sz] of MAIN) {
    const b = mk(code, glyph, lk, 'tk');
    Object.assign(b.style, { right: r + 'px', bottom: bt + 'px', width: sz + 'px', height: sz + 'px', fontSize: (sz * 0.38 | 0) + 'px' });
    b.insertAdjacentHTML('beforeend', `<small>${label(lk)}</small>`);
    box.append(b);
  }
  // (?radio) The car radio's button, only while seated (carradio.js: body.car-radio): R pressed, so a tap changes station and a hold turns it off
  if (!apagada('radio')) {
    const b = mk('KeyR', '📻', 'touch.radio', 'tk tradio');
    Object.assign(b.style, { right: '30px', bottom: '222px', width: '48px', height: '48px', fontSize: '18px' });
    b.insertAdjacentHTML('beforeend', `<small>${label('touch.radio')}</small>`);
    box.append(b);
  }
  ROW.forEach(([code, glyph, lk], i) => { const b = mk(code, glyph, lk, 'tr'); b.style.left = `calc(50% - 130px + ${i * 54}px)`; box.append(b); });
  const drawer = document.createElement('div'); drawer.id = 'tdrawer'; drawer.hidden = true;
  for (const [code, glyph, lk] of DRAWER) { const b = mk(code, glyph, lk, 'td'); b.dataset.tap = '1'; b.insertAdjacentHTML('beforeend', `<small>${label(lk)}</small>`); drawer.append(b); }
  box.append(drawer);
  const down = new Map();   // pointerId → { code, tap }
  box.addEventListener('pointerdown', e => {
    const b = e.target.closest?.('[data-key]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const code = b.dataset.key;
    if (code === 'more') { drawer.hidden = !drawer.hidden; return; }
    const tap = TAP.has(code) || !!b.dataset.tap;
    down.set(e.pointerId, { code, tap, b });
    b.classList.add('on');
    if (!tap) send('keydown', code);
  });
  const up = e => {
    const d = down.get(e.pointerId);
    if (!d) return;
    down.delete(e.pointerId); d.b.classList.remove('on');
    if (d.tap) {
      if (e.type === 'pointercancel') return;
      if (d.b.closest('#tdrawer')) drawer.hidden = true;
      send('keydown', d.code);
    }
    send('keyup', d.code);
  };
  addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
}
