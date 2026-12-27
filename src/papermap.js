// A paper map (switch mapapapel; ROADMAP «Mapa de papel como objeto > El mapa no marca tu posición"). An item, paper_map:
// made at the bench of leather and charcoal, or bought from Nilo, small and light (carry-items.js). Used from the hand it
// opens, full screen, the land you have explored (game.explored, from the big map's pictures: ui/map.js thumb) drawn as an
// old map: sepia ink on parchment, the places you know written by hand, your own marks (src/mapmarks.js) in pencil. It
// never shows where you are: that you work out yourself. A click puts a pencil mark there; a right click on one rubs it
// out; dragging moves the sheet, the wheel brings it closer. Using it again, Esc, or putting it away folds it. The minimap
// and the big map are untouched (whether they go without a map is still to decide). Nothing is put in the world.
//
// Contract: PaperMap(game) on game.papermap (null with ?mapapapel=0); toggle() → whether it opened; close(); isOpen.
import { NORTH_YAW } from './heading.js';
import { t } from './i18n.js';
import { CHUNK } from './world/gen.js';
import { CENTER, BOUNDS } from './world/village.js';
import { nearX, wrapIndex, NORTH, SOUTH } from './world/planet.js';
import { blips } from './ui/blips.js';
import { surveyRelief } from './reliefmap.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';

export const PAPER_MAP = 'paper_map';
const ZOOMS = [0.5, 1, 2, 3, 4], ZOOM0 = 2;   // (screen px per tile)
const EVERY = 250, CLICK_PX = 6, NEAR_PX = 14;  // (ms between two looks; what is a click and not a drag; how near a right click takes a mark)
const LABELS = new Set(['home', 'tavern', 'shop', 'place']);   // (what is written on it: the places you know, never people nor animals)
const VILLAGE_FROM = 2;                         // (px per tile from which the village's places are written one by one; farther, only its name)
const LABEL_MAX = 160, DOT_GAP = 6;             // (names looked at in a drawing; px between two dots, at least)
const INK = '#3a2614', PENCIL = '#46423c', WASH = '#55767c';   // (WASH: a pond's water, a thin blue-grey wash)
const SHORE_N = 16;                             // (a pond's shore: so many points round its oval)
const RANK = { home: 1, hamlet: 2, tavern: 3, place: 4, shop: 5 };   // (which name goes first where two do not fit: the village's, 0)
const shores = new WeakMap();                   // dell → its pond's shore, as fractions of its oval's radius (made once)
const HAND = '"Segoe Script", "Bradley Hand", "Snell Roundhand", "Apple Chancery", "Comic Sans MS", cursive';
const CSS = `
#paper-map { position: fixed; inset: 0; z-index: 45; overflow: hidden; cursor: crosshair; touch-action: none; user-select: none;
  background: radial-gradient(ellipse at 50% 45%, #f1e3bd 0%, #e6d09d 55%, #c9a96b 88%, #a8854c 100%); }
#paper-map canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
#paper-map .pm-land { filter: sepia(.92) saturate(.5) contrast(.9) brightness(1.06); mix-blend-mode: multiply; opacity: .88; }
#paper-map .pm-grain { position: absolute; inset: 0; pointer-events: none; mix-blend-mode: multiply;
  background: repeating-linear-gradient(83deg, rgba(120, 90, 50, .05) 0 2px, transparent 2px 7px), repeating-linear-gradient(-7deg, rgba(110, 80, 40, .04) 0 1px, transparent 1px 5px),
    radial-gradient(circle at 18% 22%, rgba(140, 100, 50, .18), transparent 22%), radial-gradient(circle at 82% 70%, rgba(140, 100, 50, .14), transparent 26%), radial-gradient(circle at 60% 12%, rgba(150, 110, 60, .1), transparent 18%);
  box-shadow: inset 0 0 140px 30px rgba(90, 58, 22, .55), inset 0 0 18px 4px rgba(70, 44, 16, .5); }
#paper-map .pm-foot { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; pointer-events: none; font: italic 15px/1.3 ${HAND}; color: rgba(58, 38, 20, .8); }
#paper-map .pm-fold { position: absolute; right: 22px; top: 18px; padding: 6px 14px; border: 1.5px solid rgba(58, 38, 20, .6); border-radius: 6px; background: rgba(241, 227, 189, .6); color: #3a2614; font: italic 16px/1.2 ${HAND}; cursor: pointer; }
#paper-map .pm-fold:hover { background: rgba(255, 244, 214, .85); }
#paper-map .pm-title { position: absolute; left: 0; right: 0; top: 16px; text-align: center; pointer-events: none; font: 600 26px/1.2 ${HAND}; color: rgba(58, 38, 20, .85); letter-spacing: .04em; }
`;

export class PaperMap {
  constructor(game) {
    this.game = game;
    this.el = null; this.land = null; this.ink = null; this.style = null; this.timer = 0;
    this.cx = CENTER.x; this.cy = CENTER.y; this.z = ZOOM0;   // (where the sheet was left: the village at first, never where you are)
    this.key = ''; this.missing = false; this.places = [];
    this.down = null;   // { x, y, cx, cy, far }: a press on it
    this.onKey = e => { if (this.el && e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); this.close(); } };
    this.onDown = e => { e.stopPropagation(); if (e.button !== 0 || e.target.closest?.('button')) return; if (this.down && e.isPrimary === false) { this.down.far = true; return; } this.down = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: this.cx, cy: this.cy, far: false }; this.el.setPointerCapture?.(e.pointerId); };
    this.onMove = e => {
      const d = this.down;
      if (!d || e.pointerId !== d.id) return;   // (a second finger moves nothing)
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.far && Math.hypot(dx, dy) > CLICK_PX) d.far = true;
      if (d.far) { this.cx = d.cx - dx / ZOOMS[this.z]; this.cy = Math.max(NORTH, Math.min(SOUTH, d.cy - dy / ZOOMS[this.z])); this.draw(); }
    };
    this.onUp = e => { const d = this.down; if (d && e.pointerId !== d.id) return; this.down = null; if (d && !d.far && e.button === 0) this.pencil(e.clientX, e.clientY); };
    this.onWheel = e => {
      e.preventDefault(); e.stopPropagation();
      const z = Math.max(0, Math.min(ZOOMS.length - 1, this.z + (e.deltaY < 0 ? 1 : -1)));
      if (z === this.z) return;
      const [wx, wy] = this.toWorld(e.clientX, e.clientY);   // (what is under the cursor stays under it)
      this.z = z;
      const s = ZOOMS[z];
      this.cx = wx - (e.clientX - innerWidth / 2) / s; this.cy = Math.max(NORTH, Math.min(SOUTH, wy - (e.clientY - innerHeight / 2) / s));
      this.draw();
    };
    this.onMenu = e => { e.preventDefault(); e.stopPropagation(); this.rubOut(e.clientX, e.clientY); };
  }
  reset() { this.close(); this.cx = CENTER.x; this.cy = CENTER.y; this.z = ZOOM0; }
  get isOpen() { return !!this.el; }
  held() { return this.game.inv?.held?.id === PAPER_MAP; }

  toggle() {
    const g = this.game;
    if (this.el) { this.close(); return false; }
    if (Profile.server || typeof document === 'undefined' || !this.held()) return false;
    if (g.scene !== g.world) { g.gather?.float(t('papermap.not_here'), '#ffb0a0'); Audio.error?.(); return false; }
    if (!this.style) { this.style = document.createElement('style'); this.style.textContent = CSS; document.head.append(this.style); }
    const el = this.el = document.createElement('div');
    el.id = 'paper-map'; el.className = 'panel';
    el.innerHTML = `<canvas class="pm-land"></canvas><canvas class="pm-ink"></canvas><div class="pm-grain"></div><div class="pm-title"></div><div class="pm-foot"></div><button class="pm-fold"></button>`;
    [this.land, this.ink] = el.querySelectorAll('canvas');
    el.querySelector('.pm-title').textContent = t('papermap.title');
    el.querySelector('.pm-foot').textContent = t('papermap.hint');
    const fold = el.querySelector('.pm-fold');
    fold.textContent = t('papermap.fold');
    fold.addEventListener('click', () => this.close());
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', e => { if (e.pointerId === this.down?.id) this.down = null; });
    el.addEventListener('wheel', this.onWheel, { passive: false });
    el.addEventListener('contextmenu', this.onMenu);
    document.body.append(el);
    addEventListener('keydown', this.onKey, true);
    this.key = ''; this.learn(); this.draw();
    this.timer = setInterval(() => this.tick(), EVERY);
    Audio.blip?.();
    return true;
  }
  close() {
    if (!this.el) return;
    clearInterval(this.timer); this.timer = 0;
    removeEventListener('keydown', this.onKey, true);
    this.el.remove(); this.el = this.land = this.ink = null; this.down = null;
  }
  // Each frame while it is open: the dells of the land explored, a few at a time (reliefmap.js)
  update() { if (this.el && (!this.game.mapAll || ZOOMS[this.z] >= 2)) surveyRelief(this.game, this.cx, this.cy); }
  // (folded when it leaves the hand, the game is left or paused, or you go into a cave or a house)
  tick() {
    const g = this.game;
    if (!this.held() || g.mode !== 'play' || g.scene !== g.world || !g.player) { this.close(); return; }
    this.learn();
    this.draw();
  }
  // The places you know, from what the maps show (blips.js: places only once found), copied: a pool's blips are reused
  learn() {
    const g = this.game, out = this.places;
    out.length = 0;
    for (const b of blips.refresh(g, performance.now() / 1000)) if (LABELS.has(b.kind) && b.name && out.length < 200) {
      const town = b.x > BOUNDS.x0 && b.x < BOUNDS.x1 && b.y > BOUNDS.y0 && b.y < BOUNDS.y1;
      out.push({ x: b.x, y: b.y, name: b.name, big: b.kind !== 'place' && b.kind !== 'shop', town: town && b.kind !== 'home', rank: RANK[b.town ? 'hamlet' : b.kind] });
    }
    out.push({ x: CENTER.x, y: CENTER.y, name: t('map.village'), big: true, whole: true, rank: 0 });
    out.sort((a, b) => a.rank - b.rank);
  }

  toWorld(sx, sy) { const s = ZOOMS[this.z]; return [this.cx + (sx - innerWidth / 2) / s, this.cy + (sy - innerHeight / 2) / s]; }
  toScreen(x, y) { const s = ZOOMS[this.z]; return [innerWidth / 2 + (nearX(x, this.cx) - this.cx) * s, innerHeight / 2 + (y - this.cy) * s]; }
  pencil(sx, sy) {
    const M = this.game.marks, [x, y] = this.toWorld(sx, sy);
    if (!M || !M.add(x, y)) return;
    Audio.blip?.();
    this.draw();
  }
  rubOut(sx, sy) {
    const M = this.game.marks;
    if (!M) return;
    let best = null, bd = NEAR_PX;
    for (const m of M.list) { const [u, v] = this.toScreen(m.x, m.y), d = Math.hypot(u - sx, v - sy); if (d < bd) { bd = d; best = m; } }
    if (!best) return;
    M.remove(best);
    this.draw();
  }

  // ---------- drawing it (only when something changed) ----------
  draw() {
    if (!this.el) return;
    const g = this.game, W = innerWidth, H = innerHeight, r = Math.min(2, devicePixelRatio || 1), s = ZOOMS[this.z];
    const key = `${W}x${H}x${r}|${this.cx.toFixed(1)},${this.cy.toFixed(1)}|${this.z}|${g.mapSeen.size}|${g.marks?.v ?? 0}|${this.places.length}|${g.map?.tiles?.v ?? 0}|${g.map?.far?.v ?? 0}|${g.wholeMap?.v ?? 0}|${g.dells?.made ?? 0}`;
    if (key === this.key && !this.missing) return;
    this.key = key;
    // (the land at one canvas px per screen px: soft ink on paper, and half the memory of a sharp one; the ink sharp)
    if (this.land.width !== W || this.land.height !== H) { this.land.width = W; this.land.height = H; }
    if (this.ink.width !== Math.round(W * r) || this.ink.height !== Math.round(H * r)) { this.ink.width = Math.round(W * r); this.ink.height = Math.round(H * r); }
    // The land: each explored chunk, its picture (the parchment shows through what is not explored)
    const L = this.land.getContext('2d'), gen = g.world.gen, size = CHUNK * s;
    L.setTransform(1, 0, 0, 1, 0, 0); L.clearRect(0, 0, this.land.width, this.land.height);
    L.imageSmoothingEnabled = true;
    const x0 = this.cx - W / 2 / s, y0 = this.cy - H / 2 / s;
    const i0 = Math.floor(x0 / CHUNK), i1 = Math.floor((x0 + W / s) / CHUNK), j0 = Math.max(Math.floor(NORTH / CHUNK), Math.floor(y0 / CHUNK)), j1 = Math.min(Math.floor(SOUTH / CHUNK), Math.floor((y0 + H / s) / CHUNK));
    let missing = false;
    // (the whole map, /map show: the pictures of big squares of land, and held far only they; ui/mapall.js)
    const all = g.mapAll && !!g.map.tiles.ready, far = all && s < 2;
    if (all) { g.wholeMap.look(this.cx, this.cy, W / s, H / s); g.map.far.draw(L, gen, this.cx, this.cy, s, W, H); }
    const E = far ? g.explored : g.mapSeen;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = `${wrapIndex(i, CHUNK)},${j}`;
      if (!E.has(k)) continue;
      const pic = g.map?.thumb(gen, k);
      if (!pic) { missing = true; continue; }
      L.drawImage(pic, Math.floor((i * CHUNK - x0) * s), Math.floor((j * CHUNK - y0) * s), Math.ceil(size) + 1, Math.ceil(size) + 1);
    }
    this.missing = missing;
    // The ink: the places you know, by hand, and your pencil marks. No dot of yours
    const I = this.ink.getContext('2d');
    I.setTransform(r, 0, 0, r, 0, 0); I.clearRect(0, 0, W, H);
    this.hollows(I, x0, y0, W, H, s);
    I.textAlign = 'center'; I.textBaseline = 'bottom';
    this.names(I, W, H, s);
    I.strokeStyle = PENCIL; I.fillStyle = PENCIL; I.lineWidth = 1.6; I.lineCap = 'round';
    I.font = `13px ${HAND}`;
    for (const m of g.marks?.list || []) {
      const [u, v] = this.toScreen(m.x, m.y);
      if (u < -60 || v < -30 || u > W + 60 || v > H + 30) continue;
      I.beginPath(); I.moveTo(u - 5, v - 5); I.lineTo(u + 5, v + 5); I.moveTo(u + 5, v - 5); I.lineTo(u - 5, v + 5); I.stroke();
      I.textAlign = 'left'; I.textBaseline = 'middle';
      I.fillText(m.n || t(`map.marker.${m.g}`), u + 9, v);
      I.textAlign = 'center'; I.textBaseline = 'bottom';
    }
    this.rose(I, W - 70, H - 90);
  }
  // The places' names, the more important first (RANK): each over its dot, or under it, or at a side, where it covers no other
  // name, dot nor pencil mark; with no room, only its dot (closer, its name too). Held far, the village is one name
  names(I, W, H, s) {
    const taken = [], dots = [], free = (x0, y0, x1, y1, over) => !taken.some(o => x0 < o[2] && x1 > o[0] && y0 < o[3] && y1 > o[1]) && (over || !dots.some(o => x0 < o.u + 3 && x1 > o.u - 3 && y0 < o.v + 3 && y1 > o.v - 3));
    I.font = `13px ${HAND}`;
    for (const m of this.game.marks?.list || []) {
      const [u, v] = this.toScreen(m.x, m.y);
      if (u > -60 && v > -30 && u < W + 60 && v < H + 30) taken.push([u - 6, v - 8, u + 10 + I.measureText(m.n || t(`map.marker.${m.g}`)).width, v + 8]);
    }
    for (const q of this.places) {
      if (dots.length >= LABEL_MAX) break;
      if (s < VILLAGE_FROM ? q.town : q.whole) continue;
      const [u, v] = this.toScreen(q.x, q.y);
      if (u < -60 || v < -30 || u > W + 60 || v > H + 30) continue;
      if (dots.some(o => Math.hypot(o.u - u, o.v - v) < DOT_GAP)) continue;   // (under another, more important: that one speaks for it)
      dots.push({ q, u, v });
    }
    I.fillStyle = INK;
    for (const { q, u, v } of dots) {
      I.beginPath(); I.arc(u, v, q.big ? 3.2 : 2.4, 0, Math.PI * 2); I.fill();
      const px = q.big ? 17 : 14, h = px * 1.15;
      I.font = `italic ${px}px ${HAND}`;
      const w = I.measureText(q.name).width, r = 7;
      // (x: the middle of the name; y: its foot)
      // (the village's and your home's, over another's dot if there is no other room)
      for (let n = 0; n < (q.rank < 2 ? 8 : 4); n++) {
        const k = n % 4, x = k < 2 ? u : k === 2 ? u + r + w / 2 : u - r - w / 2, y = k === 0 ? v - 5 : k === 1 ? v + 5 + h : v + h / 2;
        if (!free(x - w / 2 - 2, y - h, x + w / 2 + 2, y, n > 3)) continue;
        I.fillText(q.name, x, y);
        taken.push([x - w / 2 - 2, y - h, x + w / 2 + 2, y]);
        break;
      }
    }
  }
  // The dells and sinkholes of the land explored (dells.js), as a hand draws a hollow: its rim, and short ticks down into it
  // (not when the sheet is held far: too small to draw)
  hollows(I, x0, y0, W, H, s) {
    const g = this.game, D = g.dells;
    if (!D || s < 1) return;
    I.save(); I.strokeStyle = INK; I.globalAlpha = 0.55; I.lineWidth = 1;
    D.each(x0, y0, x0 + W / s, y0 + H / s, d => {
      if (!g.mapSeen.has(`${wrapIndex(Math.floor(d.x / CHUNK), CHUNK)},${Math.floor(d.y / CHUNK)}`)) return;
      const u = (d.x - x0) * s, v = (d.y - y0) * s, a = d.R * d.e * s, b = d.R * s, c = d.c, sn = d.s;
      if (d.pond) this.pond(I, D, d, u, v, a, b);
      I.beginPath(); I.ellipse(u, v, a, b, Math.atan2(sn, c), 0, Math.PI * 2); I.stroke();
      const n = Math.max(6, Math.min(16, Math.round((a + b) / 3))), L = Math.min(4, b * 0.4);
      I.beginPath();
      for (let k = 0; k < n; k++) {
        const w = k / n * Math.PI * 2, ex = Math.cos(w) * a, ey = Math.sin(w) * b, px = u + ex * c - ey * sn, py = v + ex * sn + ey * c;
        const dx = u - px, dy = v - py, m = Math.hypot(dx, dy) || 1;
        I.moveTo(px, py); I.lineTo(px + dx / m * L, py + dy / m * L);
      }
      I.stroke();
    });
    I.restore();
  }
  // A dell's still pond (dells.js d.pond), washed in where its level stands over the floor (u, v: its middle on the sheet; a, b:
  // its oval's half axes there), and its shore inked thin
  pond(I, D, d, u, v, a, b) {
    let f = shores.get(d);
    if (!f) {
      f = new Float32Array(SHORE_N);
      for (let k = 0; k < SHORE_N; k++) {
        const w = k / SHORE_N * Math.PI * 2, ex = Math.cos(w) * d.e, ey = Math.sin(w), ox = ex * d.c - ey * d.s, oy = ex * d.s + ey * d.c;
        let r = 0;
        for (let q = 0.05; q < 1; q += 0.05) { if (D.groundIn(d, d.x + ox * d.R * q, d.y + oy * d.R * q) >= d.pond.lv) break; r = q; }
        f[k] = r;
      }
      shores.set(d, f);
    }
    I.beginPath();
    for (let k = 0; k < SHORE_N; k++) {
      const w = k / SHORE_N * Math.PI * 2, ex = Math.cos(w) * a * f[k], ey = Math.sin(w) * b * f[k], px = u + ex * d.c - ey * d.s, py = v + ex * d.s + ey * d.c;
      if (k) I.lineTo(px, py); else I.moveTo(px, py);
    }
    I.closePath();
    const was = I.globalAlpha;
    I.fillStyle = WASH; I.globalAlpha = 0.4; I.fill();
    I.globalAlpha = was * 0.8; I.stroke();
    I.globalAlpha = was;
  }
  // A compass rose in a corner, turned: the sheet is drawn along the street, not with the north up
  rose(I, x, y) {
    I.save(); I.translate(x, y); I.rotate(NORTH_YAW);
    I.strokeStyle = INK; I.fillStyle = INK; I.lineWidth = 1.2;
    I.beginPath(); I.arc(0, 0, 26, 0, Math.PI * 2); I.stroke();
    for (let k = 0; k < 4; k++) {
      I.rotate(Math.PI / 2);
      I.beginPath(); I.moveTo(0, -34); I.lineTo(5, 0); I.lineTo(-5, 0); I.closePath();
      if (k === 3) I.fill(); else I.stroke();
    }
    I.font = `600 16px ${HAND}`; I.textAlign = 'center'; I.textBaseline = 'bottom';
    I.fillText(t('papermap.north'), 0, -36);
    I.restore();
  }
}
