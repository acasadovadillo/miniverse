// Nilo's refit catalogue (docs/planes/PLAN-construccion-realista.md §2.2, second half; docs/planes/MAPA-parte2.md "reforms"):
// GTA-style, the look of your house in the village chosen with a live preview, then the crew does it.
//   - Where: a talk option with Nilo ("Change the look of my house"), only when the house is yours as for his reform (talk.js
//     'house': the world's owner, not a guest; bought, not lodging at the inn) and nothing is under way on it.
//   - What: three rows (ui/refit.js): the walls' paint (paint.js WALL_PAINTS), the doors' and shutters' trim (TRIMS) and the roof
//     (REFIT_ROOFS), each "as it is" too. Only the outside: the walls and windows on the house's border that take paint (and show
//     it: three/build3d.js paintsAs, as the Paint tool of B), its doors and shutters, and every roof tile of it (not an upper floor
//     nor a glass roof).
//   - The preview: world.look (world/scenes.js paintAt, trimAt; three/world3d.js lookScene for the roof), redrawn with
//     world3d.relook. Local only: it is in no delta, so it is never saved nor sent; closing the catalogue always clears it (the
//     buttons, Esc, walking away, dying, a vehicle, another scene, a new game). The camera frames the house meanwhile (engine.js
//     showcase), and gives CAM's turn and first person back on closing.
//   - Paying: coins, REFIT_COIN per tile that changes (the crew brings the lime and the tiles), × the village's price factor. Then
//     a works.js 'refit' site of REFIT_H work hours, with scaffolding, helped with the hammer like a reform; done, game.applyRefit
//     puts the look on the house for real (scene setPaint, setTrim, swapRoof: ordinary edits, saved and synced) and keeps it in
//     the save as house.style, which game.layHouse puts back when the house grows. ?cuadrilla=0 or creative: at once.
//   - Playing together: as the reform, only whoever holds the world (never a guest: refit.host_only).
// ?pintura=0: no option and no catalogue; a refit already in the world still finishes (works.js).
import { PAINT_ON, WALL_PAINTS, TRIMS, TRIM_IDS, paintable, trimmable, wallHex, trimIndex } from './paint.js';
import { PIECES, parsePlaced } from './pieces.js';
import { paintsAs } from './three/build3d.js';
import { CHUNK } from './world/gen.js';
import { nearX } from './world/planet.js';
import { REFIT_H, finishAt, whenText } from './works.js';
import { talkOptions } from './talk.js';
import { Profile } from './accounts.js';
import { CAM } from './camera.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { openRefitPanel } from './ui/refit.js';
import { t } from './i18n.js';

// The roofs of the catalogue (the ones B swaps one for another: structure.js family 3)
export const REFIT_ROOFS = ['tejado_rojo', 'tejado_gris', 'tejado_azul', 'tejado_verde', 'tejado_paja', 'slab_roof'].filter(id => PIECES[id]);
// What the crew asks per tile that changes, in coins, lime and tiles included: a whole new look for the small house is some
// 120 (39 walls, 11 doors and shutters, 120 roof tiles), about a day's earnings; never less than REFIT_MIN
export const REFIT_COIN = { wall: 900, trim: 1500, roof: 2200 };
export const REFIT_MIN = 6000;
const WATCH_MS = 250, AWAY = 3;   // ms between two looks at whether the catalogue must close; tiles walked away that close it
// (a roof the refit can change: what B swaps, without the switch: a record of before ?pintura=0 still finishes)
const swapsRoof = id => PIECES[id]?.layer === 'roof' && !PIECES[id].deck && id !== 'glass_roof';
// (the world's own, never the preview: read from the delta)
const own = (w, f, x, y) => w.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK))?.[f]?.[`${x},${y}`];

// A look as it may be kept and applied: { wall, trim, roof }, each null when it stays as it is; null when nothing changes
export function cleanLook(o) {
  if (!o || typeof o !== 'object') return null;
  const wall = wallHex(o.wall) ? o.wall : null, trim = trimIndex(o.trim), roof = REFIT_ROOFS.includes(o.roof) ? o.roof : null;
  return wall || trim !== null || roof ? { wall, trim, roof } : null;
}
// The house's rect [x0, y0, x1, y1] (inclusive) from village.js's { x0, y0, x1, y1 } (x1, y1 exclusive)
export const rectOf = H => [H.x0, H.y0, H.x1 - 1, H.y1 - 1];
// What of a rect the catalogue touches: the walls and windows on its border that show paint, its doors and shutters there,
// and its roof tiles. → { walls: [[x, y]], trims: [[x, y]], roofs: [[x, y, id]] }
export function refitTiles(w, R) {
  const walls = [], trims = [], roofs = [];
  for (let y = R[1]; y <= R[3]; y++) for (let x = R[0]; x <= R[2]; x++) {
    const r = w.at('roof', x, y), rid = r && parsePlaced(r)[0];
    if (swapsRoof(rid)) roofs.push([x, y, rid]);
    if (x !== R[0] && x !== R[2] && y !== R[1] && y !== R[3]) continue;
    const raw = w.at('placed', x, y), id = raw && parsePlaced(raw)[0], wall = !!id && paintable(id), trim = !!id && trimmable(id);
    if (!wall && !trim) continue;
    const shows = paintsAs(w, x, y);   // (a window drawn as its stone wall, a corner's shutters: as the Paint tool, build.js paintCheck)
    if (wall && shows !== 'stone') walls.push([x, y]);
    if (trim && !shows) trims.push([x, y]);
  }
  return { walls, trims, roofs };
}
// What a look changes there: { paint: Map('x,y' → id), trim: Map('x,y' → i), roof: Map('x,y' → id), n }
export function refitTodo(w, R, look) {
  const paint = new Map(), trim = new Map(), roof = new Map(), L = cleanLook(look);
  if (L) {
    const T = refitTiles(w, R);
    if (L.wall) for (const [x, y] of T.walls) if (own(w, 'paint', x, y) !== L.wall) paint.set(`${x},${y}`, L.wall);
    if (L.trim !== null) for (const [x, y] of T.trims) if (own(w, 'trim', x, y) !== L.trim) trim.set(`${x},${y}`, L.trim);
    if (L.roof) for (const [x, y, id] of T.roofs) if (id !== L.roof) roof.set(`${x},${y}`, L.roof);
  }
  return { paint, trim, roof, n: paint.size + trim.size + roof.size };
}
// The look put on the world for real (edits like the Paint tool's and B's roof swap: saved and synced). → how many tiles changed
export function applyLook(w, R, look) {
  const T = refitTodo(w, R, look), at = k => k.split(',').map(Number);
  for (const [k, v] of T.paint) w.setPaint(...at(k), v);
  for (const [k, v] of T.trim) w.setTrim(...at(k), v);
  for (const [k, v] of T.roof) w.swapRoof(...at(k), v);
  return T.n;
}

export class Refit {
  constructor(game) {
    this.game = game;
    this.panel = null;           // the catalogue, open (ui/refit.js)
    this.cam = null;             // its camera, round the house (three/engine.js showcase): { x, y, dist, pitch }
    this.w = null; this.R = null; this.at = null;
    this.choice = { wall: null, trim: null, roof: null };
    this.todo = null;            // what the choice changes (refitTodo), worked out once per choice
    this.done = null; this.watch = 0; this.ownBusy = false; this.saved = null;
  }
  // Is the catalogue offered? Your house, as Nilo's reform (talk.js 'house'), with nothing under way on it
  offered() {
    const g = this.game, H = g.house;
    return PAINT_ON && !Profile.server && Profile.admin && !g.live?.guest && !!H && (!!H.built || !H.lodger) && !g.works?.reformOf() && !g.works?.refitOf();
  }
  get isOpen() { return !!this.panel; }
  get rows() { return REFIT_ROWS; }
  // Opens it (Nilo's talk option; or the console). Its promise ends when it closes
  async open() {
    const g = this.game, p = g.player;
    if (this.panel || !PAINT_ON || Profile.server || !p || g.scene !== g.world || typeof document === 'undefined') return;
    if (g.live?.guest) { hud.toast(t('refit.host_only'), 'warn'); return; }
    if (g.house?.lodger && !g.house.built) return;
    if (await g.reformBusy?.()) return;   // (a reform or a refit under way: when it will be ready)
    if (this.panel) return;
    this.w = g.world; this.R = rectOf(g.houseRect()); this.at = [p.x, p.y];
    this.choice = { wall: null, trim: null, roof: null };
    this.todo = null;
    if (!g.busy) { g.busy = true; p.stop(); this.ownBusy = true; }   // (from Nilo's talk the talk keeps it: talk.js handoff)
    this.frame();
    return new Promise(resolve => {
      this.done = resolve;
      this.panel = openRefitPanel(g, this);
      this.watch = setInterval(() => { try { this.check(); } catch (e) { console.warn(e); this.close(); } }, WATCH_MS);   // (close() itself keeps off dying and the menu)
    });
  }
  // A choice of a row: cat 'wall' | 'trim' | 'roof', v its id (null: as it is). The house shows it at once
  pick(cat, v) {
    if (!this.panel || !(cat in this.choice)) return;
    this.choice[cat] = v ?? null;
    Audio.blip();
    this.preview();
    this.panel.refresh();
  }
  preview() {
    const w = this.w;
    if (!w) return;
    w.look = null;   // (what changes is worked out from the world's own)
    const T = (this.todo = refitTodo(w, this.R, this.choice));
    if (T.n) w.look = { w, rect: this.R, paint: T.paint, trim: T.trim, roof: T.roof };
    this.game.view3d?.world?.relook?.(this.R);
  }
  // The price and when: { n, coins, free, atOnce, ok, when }
  quote() {
    const g = this.game, T = this.todo, n = T?.n || 0, free = !!g.admin, atOnce = free || !g.works?.on;
    const raw = n ? T.paint.size * REFIT_COIN.wall + T.trim.size * REFIT_COIN.trim + T.roof.size * REFIT_COIN.roof : 0;
    const coins = free || !n ? 0 : Math.max(REFIT_MIN, Math.round(raw * (g.rep?.buyFactor() ?? 1)));
    const now = g.works?.now?.() ?? Date.now();
    return { n, coins, free, atOnce, ok: n > 0 && (free || g.money >= coins), when: atOnce ? '' : whenText(finishAt(now, REFIT_H * 60), now) };
  }
  // The line under the rows: the price and when it will be ready
  quoteText(Q = this.quote()) {
    if (!Q.n) return t('refit.nothing');
    if (Q.free) return t('refit.quote_free');
    const line = Q.atOnce ? t('refit.quote_now', { coins: Q.coins }) : t('refit.quote', { coins: Q.coins, when: Q.when });
    return Q.ok ? line : `${line} · ${t('refit.cant', { money: Math.floor(this.game.money) })}`;
  }
  // Order: paid, then the crew's site (or, at once, the look itself)
  order() {
    const g = this.game, W = g.works, Q = this.quote(), look = cleanLook(this.choice);
    if (!this.panel) return;
    if (!Q.n || !look) { hud.toast(t('refit.nothing'), 'warn'); Audio.error(); return; }
    if (!Q.ok) { Audio.error(); return; }
    if (!Q.atOnce && !W.decides()) { hud.toast(t('refit.host_only'), 'warn'); Audio.error(); return; }
    this.close();   // (the preview goes first: what is written next is the world's own)
    if (Q.coins) g.addMoney(-Q.coins);
    Audio.unlock();
    if (Q.atOnce) { g.applyRefit(look); hud.toast(t('refit.done_now'), 'good'); }
    else { W.startRefit(look); hud.say('Nilo', [t('refit.started', { when: W.whenOf(W.refitOf()?.s) })]); }
    g.onSave?.();
  }
  // Closes it: the preview cleared, the camera given back. keep: its promise is kept (not when the game is over or one dies:
  // what waits for it, Nilo's talk, would let go of game.busy then, as hud.closeDialog)
  close(keep = true) {
    if (!this.panel) return;
    const g = this.game, w = this.w;
    clearInterval(this.watch); this.watch = 0;
    this.panel.remove(); this.panel = null;
    if (w?.look) { w.look = null; g.view3d?.world?.relook?.(this.R); }
    this.todo = null;
    this.unframe();
    if (this.ownBusy) { this.ownBusy = false; if (keep && !g.dying) g.busy = false; }
    const d = this.done;
    this.done = null;
    if (keep && !g.dying && g.player && g.mode !== 'menu') d?.();
  }
  // (each WATCH_MS while open) What closes it by itself
  check() {
    const g = this.game, p = g.player;
    if (!this.panel) return;
    if (!p || g.dying || g.mode === 'menu') { this.close(false); return; }
    if (g.world !== this.w || g.scene !== this.w || g.vehicles?.seat || p.mount || p.boat || p.aboard || g.build?.on) { this.close(); return; }
    if (Math.hypot(nearX(p.x, this.at[0]) - this.at[0], p.y - this.at[1]) > AWAY) this.close();   // (walked away: something let go of game.busy)
  }
  // The camera on the house, from its front (the door's side, south) and a little to the east: three quarters
  frame() {
    const H = this.game.houseRect(), w = H.x1 - H.x0, h = H.y1 - H.y0;
    this.saved = { yaw: CAM.yaw, first: CAM.first };
    CAM.first = false;
    CAM.yaw = 0.45;
    this.cam = { x: (H.x0 + H.x1) / 2, y: (H.y0 + H.y1) / 2, dist: Math.max(w, h) * 1.45 + 8, pitch: 0.42 };
  }
  unframe() {
    const S = this.saved;
    this.cam = null; this.saved = null;
    if (S) { CAM.yaw = S.yaw; CAM.first = S.first; }
  }
  // (a new game, or another one loaded) Never open across it
  reset() { this.close(false); }
  // (game.snapshot, after cam3d) Saved while open: the camera as it was before the framing, not the framing's
  save(out) {
    const S = this.saved;
    if (S && out.cam3d) { out.cam3d.yaw = +S.yaw.toFixed(3); out.cam3d.first = S.first || !!out.cam3d.first; }
  }
}

// Nilo's talk option (talk.js): after his reform's
if (PAINT_ON) talkOptions.add({ id: 'refit', order: 60.5, when: c => c.id === 'nilo' && !!c.game.refit?.offered(), label: () => t('refit.ask'), run: c => ({ modal: true, open: () => c.game.refit.open() }) });

// (for ui/refit.js: the rows' choices, in order)
export const REFIT_ROWS = {
  wall: Object.keys(WALL_PAINTS).map(id => ({ v: id, hex: WALL_PAINTS[id], label: () => t('paint.wall.' + id) })),
  trim: TRIM_IDS.map((id, i) => ({ v: i, hex: TRIMS[id], label: () => t('paint.trim.' + id) })),
  roof: REFIT_ROOFS.map(id => ({ v: id, piece: id, label: () => t('refit.roof.' + id) })),
};
