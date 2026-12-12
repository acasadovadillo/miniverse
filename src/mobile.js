// Phones and tablets (the owner, 2026-12-12: until now the game was desktop only). On a touch screen: held upright, a
// screen asks to turn it sideways, and the game only starts once it is (waitLandscape, main.js); turned back upright later,
// the same screen covers the game again. The first touch asks for full screen and a landscape lock (where the browser
// allows it). In play: a joystick at the bottom left (initJoystick: keys.up/down/left/right, pushed to the edge it jogs)
// and the buttons at the bottom right (index.html #touch, input.js); one finger dragged on the rest of the screen turns
// the camera.
import { keys } from './input.js';
import { CAM, PITCH } from './camera.js';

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
    if (e.pointerType !== 'touch' || drag || e.target.closest?.('#touch, .win, .panel, button, #health-panel, .screen')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || !enabled()) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    CAM.yaw -= dx * 0.006;
    if (!CAM.first) CAM.pitch = Math.max(PITCH.min, Math.min(PITCH.max, CAM.pitch + dy * 0.004));
    else CAM.look = Math.max(-1.2, Math.min(1.2, (CAM.look || 0) - dy * 0.004));
  });
  const stop = e => { if (drag && e.pointerId === drag.id) drag = null; };
  addEventListener('pointerup', stop); addEventListener('pointercancel', stop);
}
