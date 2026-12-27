// The vehicle's menu (docs/planes/PLAN-coche-interior.md T2): seated in a vehicle, E held (input.js CAR_E) opens a ring like the
// tool wheel's (wheel.js sector, the same glass look) with what can be done from that seat. Each batch adds its entries:
//   registerVehicleMenu({ id, label, show(ctx), run(ctx) }) → a function that takes it away again
//     label  an i18n key (t), or (ctx) => the text
//     show   whether it is offered now (none: always); run: what it does (the menu closes first)
//     ctx    { game, vehicles, id (the vehicle's), seat (0 driver, 1 beside, 2-4 behind), driver, rec (its record) }
// At most nine, in the order registered (an id registered again replaces the one before, in its place). The mouse picks one
// like a virtual stick (its direction past a dead zone) and a click runs it; 1-9 run that one; Esc, E or a right click close
// it. An entry may open a page of its own in the same ring: show({ title (an i18n key), entries }) from its run (carseats.js:
// the seats). The game never goes slow for it (a car keeps moving: W A S D and Space still drive). While open the mouse is the menu's
// (capture listeners on window, removed when it closes). Nothing is drawn or listened to while it is closed.
import { t, onLangChange } from '../i18n.js';
import { sector } from './wheel.js';
import { hud } from './hud.js';
import { keys } from '../input.js';
import { reportFault } from '../faults.js';

export const MENU_MOST = 9;
const STICK = 120, DEAD = 28;   // px of mouse movement: the stick's reach and its dead zone
const R_OUT = 160, R_IN = 78, GAP = 1.6;
const SWALLOW_MS = 800;         // ms: the click that ran an entry, its pointerup and click swallowed (they would land under it)
const ENTRIES = [];

export function registerVehicleMenu(entry) {
  if (!entry || typeof entry.id !== 'string' || typeof entry.run !== 'function' || !(typeof entry.label === 'string' || typeof entry.label === 'function')) throw new Error('vehicle menu: { id, label, run } needed');
  const i = ENTRIES.findIndex(e => e.id === entry.id);
  if (i >= 0) ENTRIES[i] = entry; else ENTRIES.push(entry);
  return () => { const j = ENTRIES.indexOf(entry); if (j >= 0) ENTRIES.splice(j, 1); };
}
export const vehicleMenuIds = () => ENTRIES.map(e => e.id);

const CSS = `
#vwheel { position: fixed; left: 50%; top: 50%; z-index: 28; width: ${R_OUT * 2 + 20}px; height: ${R_OUT * 2 + 20}px; margin: ${-(R_OUT + 10)}px 0 0 ${-(R_OUT + 10)}px; pointer-events: none;
  opacity: 0; visibility: hidden; transform: scale(.92); transition: opacity .12s ease, transform .12s ease, visibility 0s linear .12s; }
#vwheel.on { opacity: 1; visibility: visible; transform: none; transition: opacity .12s ease, transform .12s ease-out, visibility 0s; }
#vwheel svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
#vwheel path { fill: var(--glass); stroke: var(--hair); stroke-width: 1; transition: transform .08s ease-out, fill var(--t-sel); }
#vwheel path.on { fill: rgba(62, 68, 78, .82); stroke: #fff; stroke-width: 2.5; transform: scale(1.05); }
#vwheel .vs { position: absolute; left: 50%; top: 50%; width: 96px; margin: -20px 0 0 -48px; text-align: center; font: 500 13px/1.15 var(--font-ui); color: var(--ink-2); text-shadow: var(--shadow-text); }
#vwheel .vs b { display: block; font: 600 15px/1 var(--font-title); color: var(--ink-2); margin-bottom: 3px; }
#vwheel .vs.on, #vwheel .vs.on b { color: #fff; }
#vwheel-mid { position: absolute; left: 50%; top: 50%; width: ${R_IN * 2 - 14}px; height: ${R_IN * 2 - 14}px; margin: ${-(R_IN - 7)}px 0 0 ${-(R_IN - 7)}px; border-radius: 50%;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; padding: 0 12px; box-sizing: border-box; text-align: center;
  background: var(--glass-hi); box-shadow: inset 0 0 0 1px var(--hair); }
#vwheel-title { font: 600 17px/1.1 var(--font-title); text-transform: uppercase; letter-spacing: .06em; color: var(--ink); }
#vwheel-name { font: 500 14px/1.15 var(--font-ui); color: var(--ink); }
#vwheel-help { font: 500 11px/1.2 var(--font-ui); color: var(--ink-2); }
#vwheel-dot { position: absolute; left: 50%; top: 50%; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 6px rgba(0, 0, 0, .6); opacity: 0; }
body.vwheel-open, body.vwheel-open * { cursor: none !important; }
body.vwheel-open #crosshair, body.vwheel-open #aim-free, body.vwheel-open #prompt, body.vwheel-open #hint, body.vwheel-open #hud-tip { visibility: hidden !important; }
`;

export class VehicleWheel {
  constructor(game) {
    this.game = game;
    this.isOpen = false;
    this.list = []; this.sel = -1; this.sx = this.sy = 0; this.ctxNow = null;
    const style = this.style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    const el = this.el = document.createElement('div');
    el.id = 'vwheel';
    el.setAttribute('aria-hidden', 'true');
    document.body.append(el);
    const stop = e => { e.stopPropagation(); e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
    let lastX = null, lastY = null, wheelAt = 0;
    this.listeners = [
      ['pointermove', e => {
        stop(e);
        let dx = e.movementX, dy = e.movementY;
        if (!dx && !dy && lastX !== null) { dx = e.clientX - lastX; dy = e.clientY - lastY; }
        lastX = e.clientX; lastY = e.clientY;
        if (Math.abs(dx) < 300 && Math.abs(dy) < 300) this.move(dx, dy);
      }],
      ['pointerdown', e => { stop(e); this.swallowUntil = performance.now() + SWALLOW_MS;
        // (a finger picks what it lands on; in the middle or off the ring, it closes)
        if (e.pointerType === 'touch') { const x = e.clientX - innerWidth / 2, y = e.clientY - innerHeight / 2, r = Math.hypot(x, y), n = this.list.length; if (r < R_IN * 0.7 || r > R_OUT + 30 || !n) this.cancel(); else this.pick(Math.round(((Math.atan2(y, x) * 180 / Math.PI + 450) % 360) / (360 / n)) % n); return; }
        if (e.button === 0) this.pick(this.sel); else if (e.button === 2) this.cancel(); }],
      ['wheel', e => { stop(e); if (e.ctrlKey || performance.now() - wheelAt < 60) return; wheelAt = performance.now(); this.step(e.deltaY > 0 ? 1 : -1); }],
      ...['pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'auxclick'].map(type => [type, stop]),
    ];
    this.reset = () => { lastX = lastY = null; };
    // (closed by a click: what is left of that click is swallowed, or it would land on what the entry opened)
    this.swallowUntil = 0;
    this.swallow = ['pointerup', 'mouseup', 'click', 'contextmenu', 'auxclick'].map(type => [type, e => { if (!this.isOpen && performance.now() < this.swallowUntil) { stop(e); if (type === 'click' || type === 'auxclick' || type === 'contextmenu') this.swallowUntil = 0; } }]);
    for (const [type, fn] of this.swallow) addEventListener(type, fn, true);
    this.onHide = () => { if (document.hidden) this.cancel(); };
    document.addEventListener('visibilitychange', this.onHide);
    this.offLang = onLangChange(() => { if (this.isOpen) this.paint(); });
  }
  get open() { return this.isOpen; }
  // Whether it can open now (and stay open): playing, seated in a vehicle, no question on screen. A page from outside (its foot:
  // { id, part }, cardoors.js footPage, E held at a door on foot): standing near that vehicle instead
  can(page = this.page) { const g = this.game, f = page?.foot; return g.mode === 'play' && (f ? !!g.vehicles?.carDoors?.footOk(f) : !!g.vehicles?.seat) && !hud.asking && !document.hidden; }
  ctx(page = this.page) {
    const g = this.game, V = g.vehicles, S = V?.seat, f = page?.foot;
    if (f) return { game: g, vehicles: V, id: f.id, seat: -1, driver: false, rec: V.find(f.id)?.rec || null, part: f.part };
    return S ? { game: g, vehicles: V, id: S.id, seat: S.seat, driver: S.seat === 0, rec: V.find(S.id)?.rec || null } : null;
  }
  // E held seated (input.js): open, with the entries offered now (page: another page's { title, entries } instead)
  show(page = null) {
    if (this.isOpen || !this.can(page)) return false;
    this.page = page;
    const ctx = this.ctxNow = this.ctx(page);
    this.list = (page?.entries || ENTRIES).filter(e => { try { return !e.show || !!e.show(ctx); } catch (err) { reportFault(err, 'VehicleWheel.show'); return false; } }).slice(0, MENU_MOST);
    this.sel = -1; this.sx = this.sy = 0; this.reset();
    this.isOpen = true;
    keys.use = false;
    for (const [type, fn] of this.listeners) addEventListener(type, fn, { capture: true, passive: false });
    this.paint();
    document.body.classList.add('vwheel-open');
    this.el.classList.add('on');
    return true;
  }
  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    for (const [type, fn] of this.listeners) removeEventListener(type, fn, { capture: true });
    document.body.classList.remove('vwheel-open');
    this.el.classList.remove('on');
    this.list = []; this.ctxNow = null; this.page = null;
  }
  cancel() { this.close(); }
  // An entry (0-based: 1-9 from input.js, the click the one picked): it closes, then the entry runs. false: no such entry
  pick(i) {
    if (!this.isOpen) return false;
    const e = this.list[i], ctx = this.ctxNow;
    this.close();
    if (!e) return false;
    try { e.run(ctx); } catch (err) { reportFault(err, 'VehicleWheel.run'); }
    return true;
  }
  // Each step while open (vehicles.js update): closed when it can no longer be (out of the vehicle, the pause)
  frame() { if (this.isOpen && !this.can()) this.cancel(); }

  // ---------- picking ----------
  move(dx, dy) {
    if (!this.isOpen || !this.list.length) return;
    let x = this.sx + dx, y = this.sy + dy;
    const len = Math.hypot(x, y);
    if (len > STICK) { x *= STICK / len; y *= STICK / len; }
    this.sx = x; this.sy = y;
    if (Math.hypot(x, y) > DEAD) { const n = this.list.length, a = (Math.atan2(y, x) * 180 / Math.PI + 90 + 360) % 360; this.sel = Math.round(a / (360 / n)) % n; }
    this.mark();
  }
  // (?mando) A gamepad's stick, x and y of 1: its direction picks, as the mouse's past the dead zone (0, 0: the dot back home)
  aimAt(x, y) { if (!this.isOpen) return; this.sx = this.sy = 0; this.move(x * STICK, y * STICK); }
  step(d) { if (!this.isOpen || !this.list.length) return; const n = this.list.length; this.sel = ((this.sel < 0 ? (d > 0 ? -1 : 0) : this.sel) + d + n) % n; this.sx = this.sy = 0; this.mark(); }

  // ---------- the page (made when it opens: the entries offered change) ----------
  labelOf(e) { try { return typeof e.label === 'function' ? String(e.label(this.ctxNow) ?? '') : t(e.label); } catch (err) { reportFault(err, 'VehicleWheel.label'); return e.id; } }
  paint() {
    const n = this.list.length, c = R_OUT + 10, S = 360 / Math.max(1, n), esc = s => s.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    let paths = '', slots = '';
    this.list.forEach((e, k) => {
      const a = k * S, q = (a - 90) * Math.PI / 180, r = (R_IN + R_OUT) / 2;
      paths += n === 1 ? `<path d="${sector(0, 180 - GAP / 2, R_IN, R_OUT)} ${sector(180 + GAP / 2, 360 - GAP / 2, R_IN, R_OUT)}"/>` : `<path d="${sector(a - S / 2 + GAP / 2, a + S / 2 - GAP / 2, R_IN, R_OUT)}"/>`;
      slots += `<div class="vs" style="transform: translate(${(Math.cos(q) * r).toFixed(1)}px, ${(Math.sin(q) * r).toFixed(1)}px)"><b>${k + 1}</b>${esc(this.labelOf(e))}</div>`;
    });
    this.el.innerHTML = `<svg viewBox="${-c} ${-c} ${c * 2} ${c * 2}">${n ? paths : `<circle r="${(R_IN + R_OUT) / 2}" fill="none" stroke="var(--hair)" stroke-width="${R_OUT - R_IN}" opacity=".5"/>`}</svg>${slots}` +
      `<div id="vwheel-mid"><b id="vwheel-title">${esc(t(this.page?.title || 'vehicle.menu'))}</b><span id="vwheel-name"></span><small id="vwheel-help">${esc(t(document.body.classList.contains('mobile') ? (n ? 'vehicle.menu_tap' : 'vehicle.menu_none') : n ? 'vehicle.menu_help' : 'vehicle.menu_empty'))}</small></div><i id="vwheel-dot"></i>`;
    this.paths = [...this.el.querySelectorAll('path')]; this.slots = [...this.el.querySelectorAll('.vs')];
    this.nameEl = this.el.querySelector('#vwheel-name'); this.dot = this.el.querySelector('#vwheel-dot');
    this.marked = -2; this.mark();
  }
  mark() {
    const len = Math.hypot(this.sx, this.sy), out = len > DEAD, r = out ? (R_IN - 9) / len : 0;
    if (this.dot) { this.dot.style.transform = `translate(${(this.sx * r).toFixed(1)}px, ${(this.sy * r).toFixed(1)}px)`; this.dot.style.opacity = out ? '.95' : '0'; }
    if (this.sel === this.marked) return;
    this.paths[this.marked]?.classList.remove('on'); this.slots[this.marked]?.classList.remove('on');
    this.marked = this.sel;
    this.paths[this.sel]?.classList.add('on'); this.slots[this.sel]?.classList.add('on');
    if (this.nameEl) this.nameEl.textContent = this.sel >= 0 && this.list[this.sel] ? this.labelOf(this.list[this.sel]) : '';
  }

  destroy() {
    this.close();
    for (const [type, fn] of this.swallow) removeEventListener(type, fn, true);
    document.removeEventListener('visibilitychange', this.onHide);
    this.offLang?.();
    this.el.remove(); this.style.remove();
  }
}
