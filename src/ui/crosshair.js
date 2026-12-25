// A gun's crosshair and the phone's aim button (firearms.js; the user's play test, 2026-12-24: «no hay mirilla»). Only with a
// gun in the hand, on foot and in play: four short ticks round a dot, where the shot goes (the middle of the screen in first
// person, with the mouse camera or with no cursor in a close view; else at the cursor, which it stands in for: the arrow is
// hidden over the game). The ticks stand as far apart as the next shot may go (firearms.js spread, at the camera's field of
// view): tight aimed and still, wide from the hip, moving or just after a shot. Dimmed while loading. ?armas=0: never made.
// The phone's button (body.mobile): a tap aims and keeps aiming until tapped again; held, it aims while held (firearms.js
// aimHold, AIM_TAP_MS). It stands above the ✋ button, clear of the minimap in the top right corner down to 340 px high.
// From the high camera with no cursor (a phone), the crosshair stands where the shot goes: straight ahead of the body, AHEAD
// m off at chest height (nearer if that is off the screen), put on the screen through the camera's matrices (no allocation)
import { t } from '../i18n.js';

const STYLE = `
#gun-cross { position: fixed; left: 0; top: 0; width: 0; height: 0; pointer-events: none; z-index: 6; display: none; will-change: transform; --g: 12px; }
#gun-cross.on { display: block; }
#gun-cross i, #gun-cross b { position: absolute; background: #fff; box-shadow: 0 0 0 1px rgba(0, 0, 0, .45); border-radius: 1px; }
#gun-cross i.t, #gun-cross i.b { width: 2px; height: 8px; left: -1px; }
#gun-cross i.l, #gun-cross i.r { width: 8px; height: 2px; top: -1px; }
#gun-cross i.t { top: calc(-8px - var(--g)); } #gun-cross i.b { top: var(--g); }
#gun-cross i.l { left: calc(-8px - var(--g)); } #gun-cross i.r { left: var(--g); }
#gun-cross b { width: 2px; height: 2px; left: -1px; top: -1px; border-radius: 50%; }
#gun-cross.aim i.t, #gun-cross.aim i.b { height: 6px; } #gun-cross.aim i.t { top: calc(-6px - var(--g)); }
#gun-cross.aim i.l, #gun-cross.aim i.r { width: 6px; } #gun-cross.aim i.l { left: calc(-6px - var(--g)); }
#gun-cross.load { opacity: .35; }
body:not(.playing) #gun-cross, body.quick-open #gun-cross, body.inv-open #gun-cross, body.building #gun-cross { display: none !important; }
body.gun-cursor #c { cursor: none; }
#touch #gun-aim { display: none; right: 188px; bottom: 222px; width: 56px; height: 56px; font-size: 22px; }
body.gun-held #touch #gun-aim { display: flex; }
body.gun-aimed #touch #gun-aim { background: rgba(242, 201, 76, .55); border-color: #f2c94c; }
body.mobile.gun-held #hint { top: auto; bottom: calc(64px + env(safe-area-inset-bottom, 0px)); }`;   /* (a phone's hint sits near the middle, index.html: with a gun, over the crosshair; down above the bottom row instead) */
const TICK = 8, MIN_GAP = 3, MAX_GAP = 90, AHEAD = 18, CHEST = 1.3, EDGE = 0.85;   // (EDGE: project's margin, of the half screen)
const SCR = [0, 0];   // (project's result: reused)
// The world point (x, h up, y) on the screen, CSS px, into SCR; false behind the camera or off the screen (or in its margin)
function project(cam, x, h, y) {
  const v = cam.matrixWorldInverse.elements, q = cam.projectionMatrix.elements;
  const ex = v[0] * x + v[4] * h + v[8] * y + v[12], ey = v[1] * x + v[5] * h + v[9] * y + v[13], ez = v[2] * x + v[6] * h + v[10] * y + v[14], ew = v[3] * x + v[7] * h + v[11] * y + v[15];
  const cx = q[0] * ex + q[4] * ey + q[8] * ez + q[12] * ew, cy = q[1] * ex + q[5] * ey + q[9] * ez + q[13] * ew, cw = q[3] * ex + q[7] * ey + q[11] * ez + q[15] * ew;
  if (cw <= 1e-6) return false;
  const nx = cx / cw, ny = cy / cw;
  if (nx < -EDGE || nx > EDGE || ny < -EDGE || ny > EDGE) return false;
  SCR[0] = (nx + 1) / 2 * innerWidth; SCR[1] = (1 - ny) / 2 * innerHeight;
  return true;
}

export class Crosshair {
  constructor(game) { this.game = game; this.el = null; this.x = NaN; this.y = NaN; this.gap = -1; this.cls = ''; this.held = false; this.aimedCls = false; this.cursor = false; this.btn = null; }
  make() {
    if (this.el || typeof document === 'undefined') return;
    document.head.append(Object.assign(document.createElement('style'), { id: 'gun-cross-style', textContent: STYLE }));
    this.el = Object.assign(document.createElement('div'), { id: 'gun-cross', innerHTML: '<i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><b></b>' });
    document.body.append(this.el);
  }
  // The phone's aim button, once the touch buttons are there (mobile.js)
  button() {
    if (this.btn || !document.body.classList.contains('mobile')) return;
    const box = document.getElementById('touch');
    if (!box) return;
    const b = this.btn = document.createElement('button'), F = this.game.firearms;
    b.id = 'gun-aim'; b.className = 'tb tk'; b.setAttribute('aria-label', t('touch.aim'));
    b.innerHTML = `<span>⊕</span><small>${t('touch.aim')}</small>`;
    let down = false;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (down) return;
      down = true; F.aimHold('touch', true);
      b.classList.add('on');
    });
    const up = e => {
      if (!down) return;
      down = false; b.classList.remove('on');
      F.aimHold('touch', false, e.type === 'pointercancel');   // (a tap aims and stays; a tap while aimed, or held: off when let go)
    };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    const col = document.getElementById('tcol'); if (col) col.prepend(b); else box.append(b);   // (at the top of the column, mobile.js)
  }
  // Each step (firearms.js update): G the gun in the hand or null
  frame(G, p) {
    const g = this.game, F = g.firearms;
    if (!this.el) { if (!G) return; this.make(); }
    this.button();
    const held = !!(G && p && g.mode === 'play' && !p.swim && !p.mount && !p.boat && !p.aboard && !p.pose && !p.down && !g.vehicles?.seat && !g.build?.on);
    if (held !== this.held) { this.held = held; document.body.classList.toggle('gun-held', held); }
    const aimedNow = held && F.aimed;
    if (aimedNow !== this.aimedCls) { this.aimedCls = aimedNow; document.body.classList.toggle('gun-aimed', aimedNow); }
    let x = NaN, y = NaN, cursor = false;
    // (shown: not under the quick menu or the inventory, which hide it, so the arrow comes back over them)
    const B = document.body.classList, shown = held && !B.contains('quick-open') && !B.contains('inv-open');
    if (shown) {
      const cam = g.view3d?.camera;
      if (F.centerAim()) { x = innerWidth / 2; y = innerHeight / 2; }
      else if (g.mouse?.in) { x = g.mouse.x; y = g.mouse.y; cursor = true; }
      else if (cam && p.face) {   // (the high camera, no cursor: the shot goes ahead, level, firearms.js fire)
        const gy = g.view3d.groundY?.(g.scene, p.x, p.y) || 0;
        for (let d = AHEAD; d >= 2; d *= 0.7) if (project(cam, p.x + p.face.x * d, gy + (p.z || 0) + CHEST, p.y + p.face.y * d)) { x = SCR[0]; y = SCR[1]; break; }   // (nearer, if that far is off the screen)
      }
    }
    if (cursor !== this.cursor) { this.cursor = cursor; document.body.classList.toggle('gun-cursor', cursor); }
    const on = Number.isFinite(x);
    const cls = on ? (F.reloading ? 'on load' : F.zoomK > 0.5 ? 'on aim' : 'on') : '';
    if (cls !== this.cls) { this.cls = cls; this.el.className = cls; }
    if (!on) return;
    const rx = Math.round(x), ry = Math.round(y);
    if (rx !== this.x || ry !== this.y) { this.x = rx; this.y = ry; this.el.style.transform = `translate3d(${rx}px, ${ry}px, 0)`; }
    // (the gap: the spread's angle at the camera's field of view, in CSS pixels)
    const fov = (g.view3d?.camera?.fov || 55) * Math.PI / 180, focal = innerHeight / 2 / Math.tan(fov / 2);
    const gap = Math.round(Math.max(MIN_GAP, Math.min(MAX_GAP, Math.tan(F.spread(G)) * focal)));
    if (gap !== this.gap) { this.gap = gap; this.el.style.setProperty('--g', gap + 'px'); }
  }
  // (for the tests: what it shows)
  state() { return { on: !!this.el && this.cls.includes('on'), cls: this.cls, x: this.x, y: this.y, gap: this.gap, tick: TICK, held: this.held, button: !!this.btn }; }
}
