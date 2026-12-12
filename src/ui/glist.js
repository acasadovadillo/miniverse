// The list (docs/planes/PLAN-inventario-sin-menus.md, part 1): in place of a window, a short column at the right of the
// screen, as GTA VI does. Up and down (arrows, the mouse wheel) move the mark, E picks the marked row, Esc closes it, and so
// does walking away from where it was opened (more than AWAY m). A tap or a click on a row picks it too (phones).
// open({ title, rows, at }) — rows: () => [{ text, run, dim }] (read again after each pick: what was taken leaves it);
// a row's run returns true to keep the list open (the default) or false to close it. `at`: {x, y} in the world, or null;
// keep(): instead of the distance, whether it may stay open (the glovebox while seated, the saddlebags by the horse).
// The keys are read before the game's (a capture listener installed on the first open, after keymap.js's, so the codes
// are already the player's canonical ones) and swallowed while it is open, so E never also uses what is aimed at.
import { t } from '../i18n.js';
import { Audio } from '../audio.js';

const AWAY = 3;   // m from where it opened
const MOVE = { ArrowUp: -1, ArrowDown: 1 };

export class GList {
  constructor(game) {
    this.game = game;
    this.el = null; this.spec = null; this.i = 0; this.items = []; this.eaten = new Set(); this.raf = 0;
  }
  get open() { return !!this.spec; }
  install() {
    if (this.el) return;
    const el = this.el = document.createElement('div');
    el.id = 'glist';
    el.style.cssText = 'position:fixed;right:6%;top:30%;min-width:230px;max-width:340px;z-index:40;display:none;font:600 15px/1.25 system-ui,sans-serif;color:#f4efe4;user-select:none;pointer-events:auto';
    document.body.appendChild(el);
    window.addEventListener('keydown', e => this.key(e), true);
    window.addEventListener('keyup', e => { if (this.eaten.delete(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    window.addEventListener('wheel', e => { if (!this.spec) return; e.preventDefault(); e.stopImmediatePropagation(); this.step(e.deltaY > 0 ? 1 : -1); }, { capture: true, passive: false });
  }
  show(spec) {
    this.install();
    const p = this.game.player;
    this.spec = { ...spec, at: spec.at === undefined && p ? { x: p.x, y: p.y } : spec.at };
    this.i = 0;
    this.paint();
    Audio.tick?.();
    if (!this.raf) { const loop = () => { this.raf = this.spec ? requestAnimationFrame(loop) : 0; this.watch(); }; this.raf = requestAnimationFrame(loop); }
    return true;
  }
  close() {
    if (!this.spec) return;
    const then = this.spec.onClose;
    this.spec = null;
    if (this.el) this.el.style.display = 'none';
    then?.();
  }
  watch() {
    const s = this.spec, p = this.game.player;
    if (!s) return;
    if (!p || this.game.mode !== 'play' || (s.keep ? !s.keep() : s.at && Math.hypot(p.x - s.at.x, p.y - s.at.y) > AWAY)) this.close();
  }
  key(e) {
    if (!this.spec || e.target?.closest?.('input,textarea,select')) return;
    const c = e.code;
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); this.eaten.add(c); };
    if (c === 'ArrowUp' || c === 'ArrowDown') { eat(); this.step(MOVE[c]); return; }
    if (c === 'KeyE') { eat(); if (!e.repeat) this.pick(this.i); return; }
    if (c === 'Escape') { eat(); this.close(); return; }
    if (c === 'Tab' || c === 'KeyI') { eat(); if (!e.repeat) this.close(); }
  }
  step(d) {
    const n = this.items.length;
    if (!n) return;
    this.i = (this.i + d + n) % n;
    Audio.tick?.();
    this.paint(false);
  }
  pick(i) {
    const r = this.items[i];
    if (!r || r.dim || !r.run) { Audio.error?.(); return; }
    const keep = r.run() !== false;
    if (!this.spec) return;
    if (!keep) { this.close(); return; }
    this.paint();
  }
  paint(read = true) {
    const s = this.spec, el = this.el;
    if (!s || !el) return;
    if (read) { this.items = s.rows() || []; if (this.i >= this.items.length) this.i = Math.max(0, this.items.length - 1); }
    el.innerHTML = '';
    const box = (bg, extra = '') => { const d = document.createElement('div'); d.style.cssText = `background:${bg};padding:7px 12px;${extra}`; return d; };
    const head = box('rgba(20,18,14,.92)', 'font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#d9c9a3;border-radius:6px 6px 0 0');
    head.textContent = (typeof s.title === 'function' ? s.title() : s.title) || '';
    el.appendChild(head);
    if (!this.items.length) {
      const d = box('rgba(30,27,22,.82)', 'color:#a59c8a;font-weight:500');
      d.textContent = s.empty || t('glist.empty');
      el.appendChild(d);
    }
    this.items.forEach((r, k) => {
      const on = k === this.i;
      const d = box(on ? 'rgba(244,239,228,.95)' : 'rgba(30,27,22,.82)', `color:${on ? '#1c1a16' : r.dim ? '#8a8272' : '#f4efe4'};cursor:pointer;display:flex;justify-content:space-between;gap:12px`);
      const a = document.createElement('span'); a.textContent = r.text; d.appendChild(a);
      if (r.note) { const b = document.createElement('span'); b.textContent = r.note; b.style.cssText = 'opacity:.7;font-weight:500'; d.appendChild(b); }
      d.onpointerdown = ev => { ev.preventDefault(); ev.stopPropagation(); this.i = k; this.pick(k); };
      el.appendChild(d);
    });
    const foot = box('rgba(20,18,14,.92)', 'font-size:12px;font-weight:500;color:#bfb39a;border-radius:0 0 6px 6px');
    foot.textContent = t('glist.hint');
    el.appendChild(foot);
    el.style.display = 'block';
  }
}
