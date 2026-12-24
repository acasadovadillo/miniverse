// A gun's crosshair and the phone's aim button (firearms.js; the user's play test, 2026-12-24: «no hay mirilla»). Only with a
// gun in the hand, on foot and in play: four short ticks round a dot, where the shot goes (the middle of the screen in first
// person, with the mouse camera or with no cursor in a close view; else at the cursor, which it stands in for: the arrow is
// hidden over the game). The ticks stand as far apart as the next shot may go (firearms.js spread, at the camera's field of
// view): tight aimed and still, wide from the hip, moving or just after a shot. Dimmed while loading. ?armas=0: never made.
// The phone's button (body.mobile): a tap aims and keeps aiming until tapped again; held, it aims while held (TAP_MS)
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
#touch #gun-aim { display: none; right: 30px; bottom: 222px; width: 56px; height: 56px; font-size: 22px; }
body.gun-held #touch #gun-aim { display: flex; }
body.gun-aimed #touch #gun-aim { background: rgba(242, 201, 76, .55); border-color: #f2c94c; }`;
const TAP_MS = 350;      // (a press of the phone's button let go sooner is a tap: it keeps aiming)
const TICK = 8, MIN_GAP = 3, MAX_GAP = 90;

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
    let down = -1, was = false;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      if (down >= 0) return;
      down = e.timeStamp; was = !!F.aimBy.touch;
      if (!was) F.aimHold('touch', true);
      b.classList.add('on');
    });
    const up = e => {
      if (down < 0) return;
      const held = e.timeStamp - down >= TAP_MS;
      down = -1; b.classList.remove('on');
      if (was || held || e.type === 'pointercancel') F.aimHold('touch', false);   // (a tap on it aimed: off; held: off when let go)
    };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    box.append(b);
  }
  // Each step (firearms.js update): G the gun in the hand or null
  frame(G, p) {
    const g = this.game, F = g.firearms;
    if (!this.el) { if (!G) return; this.make(); }
    this.button();
    const held = !!(G && p && g.mode === 'play' && !p.swim && !p.mount && !p.boat && !p.aboard && !p.pose && !p.down && !g.vehicles?.seat);
    if (held !== this.held) { this.held = held; document.body.classList.toggle('gun-held', held); }
    const aimedNow = held && F.aimed;
    if (aimedNow !== this.aimedCls) { this.aimedCls = aimedNow; document.body.classList.toggle('gun-aimed', aimedNow); }
    let x = NaN, y = NaN, cursor = false;
    if (held) {
      if (F.centerAim()) { x = innerWidth / 2; y = innerHeight / 2; }
      else if (g.mouse?.in) { x = g.mouse.x; y = g.mouse.y; cursor = true; }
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
