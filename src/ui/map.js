// The big map (docs/planes/realismo/PLAN-R8-hud-mapa.md §3.8): only what has been explored. Two dimensions, from above, flat and
// with north up, or, at the closest zooms (SOLID and up) unless V says otherwise, with its relief, at a slant and turnable (Z, C:
// src/three/map3d.js): then this file says what is looked at (the middle, the scale, how tilted and turned) and what there is on
// it, and that one draws it. Six steps of zoom (LADDER, px per tile), eased round the cursor. The land is src/ui/mapground.js: the satellite
// pictures (sattiles.js, made in the ground worker) with what players and villages built or dug on top (mapoverlay.js); with no
// worker, or ?sat=0, the thumbnails of 1 px per tile made here in idle time, as before. What there is on it comes from the blip
// registry (blips.js) with its names; where two would overlap, only the one with the higher pri shows. The marked route (Plan J
// §2.7, §4.2; route.js sets map.route): its line and pin, the pins other players shared, toWorld for clicks and spotAt to snap one
// to a named spot. The screen round it (filters, cursor, card, index, keys) is src/ui/mapscreen.js (map.screen), and the minimap
// is ui/minimap.js, which uses the pictures, the overlay and the drawing of the route of this file. game.js sets map.game.
import { NORTH_YAW, NC, NS, onMap, offMap } from '../heading.js';
import { TOWNS } from '../world/towns.js';
import { CHUNK } from '../world/gen.js';
import { BIOMES, B } from '../world/biomes.js';
import { HALF, NORTH, SOUTH, nearX, wrapIndex, wrapX } from '../world/planet.js';
import { KIND } from '../world/routegrid.js';
import { t, getLang } from '../i18n.js';
import { SatTiles } from './sattiles.js';
import { MapOverlay } from './mapoverlay.js';
import { RoadLines } from './roadlines.js';
import { MapGround } from './mapground.js';
import { landPicture, drawLand } from './landmask.js';
import { blips, blipScale, stays, keepApart } from './blips.js';
import { sprite } from './mapglyphs.js';
import { accent } from './skin.js';
import { Settings } from '../settings.js';
import { Map3D, MAP3D } from '../three/map3d.js';
import { GLOBE } from '../three/globe3d.js';
import { EarthGlobe } from '../three/earthglobe.js';
import { surveyRelief } from '../reliefmap.js';
import { FarTiles } from './mapall.js';

const $ = id => document.getElementById(id);
export const LADDER = [0.5, 1, 2, 4, 8, 16];      // (px per tile)
const TOWN_FROM = [0, 0.002, 0.012, 0.03];   // (px per tile from which the names of the real towns show, by how much they matter)
export const ZOOM_NAMES = ['world', 'wide', 'region', 'area', 'close', 'street'];
export const SOLID = 3;                            // (the step of the zoom from which it has relief: 4 px per tile)
const TILT_S = 0.38, TURN_S = 0.35, TURN = Math.PI / 4;   // (s to tilt or flatten the view, and to turn it; a turn)
const ZOOM_S = 0.16, FLY_S = 0.5, PAN = [300, 760];   // (s of a step of the zoom, of a flight to a place; px/s with the keys, and with Shift)
const BIOME_SAMPLES_PER_FRAME = 200, PLANET_SAMPLES = [64, 32];   // (…and the whole planet's, shown by /map show: so many points along and down)
const QUEUE_ALL = 300;                             // (thumbnails waiting to be made here, with no worker and the whole map shown)
const rgbCss = c => `rgb(${c[0]},${c[1]},${c[2]})`;
// The dark edge of the route and of the pins; the pins shared by others, blue (not the neighbours' light blue); the land not explored and its grid
export const OUTLINE = '#120a10', SHARED = '#5a8cff', FOG = '#0d1016';
export const GRID = '#161b24';
const GRID_MIN = 24;   // (px between two lines, at least)
const BIG_D = 22, PERSON_D = 14, SMALL_D = 17;   // (a blip's disc, a neighbour's, a mark of your couple's)
const NAMES_FROM = 2, NEAR_NAMES_FROM = 4, PEOPLE_FROM = 6, ROOFS_FROM = 8;   // (px per tile from which names show: of places, of houses and shops, of neighbours; and the roofs, drawn sharp)
const FAR_NAMES = new Set(['home', 'route', 'partner', 'mark', 'goal']), NEAR_NAMES = new Set(['house', 'shop']);
const SPOT_FONT = '600 14px Barlow, system-ui, sans-serif';
const UNDER_S = 1.2, GLOBE_WAIT_S = 8;   // (s at most the flat map is painted under the globe before it shows again; waiting for the globe's first picture)
const ARRIVE_S = 0.12, IDLE_S = 1.2;   // (s between two drawings as pictures arrive; with nothing new, what dug ground filled with water may have changed)
const still = () => Settings.v.motion === 'reduced' || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// How a stretch of the route is drawn, by the kind of its points (routegrid.js KIND): solid on land and roads, dotted
// through water, dashed where the land is unexplored (a straight line that reveals nothing)
const DOTS = [2, 3], DASH = [7, 5];
export const styleOf = (a, b) => (a === KIND.unknown || b === KIND.unknown ? 2 : a === KIND.wade || a === KIND.swim || b === KIND.wade || b === KIND.swim ? 1 : 0);
// The route from point i0 on, through proj(x, y, out) (world → canvas pixels), in runs of one style, outline first, in its colour.
// u0: the part of the segment i0 already walked (route.js headU), not drawn: only the way ahead of you shows
const RL = [0, 0];
export function routeLine(g, pts, kinds, i0, proj, width, u0 = 0) {
  const n = pts.length >> 1, a = RL, i1 = Math.max(0, i0);
  if (n - i0 < 2) return;
  g.lineJoin = 'round'; g.lineCap = 'round';
  let i = i1;
  while (i < n - 1) {
    const st = styleOf(kinds[i], kinds[i + 1]);
    let j = i + 1;
    while (j < n - 1 && styleOf(kinds[j], kinds[j + 1]) === st) j++;
    const dash = st === 2 ? DASH : st === 1 ? DOTS : [];
    for (const [col, w] of [[OUTLINE, width + 2], [accent.route, width]]) {
      g.beginPath();
      for (let k = i; k <= j; k++) {
        if (k === i1 && u0 > 0) proj(pts[k * 2] + (pts[k * 2 + 2] - pts[k * 2]) * u0, pts[k * 2 + 1] + (pts[k * 2 + 3] - pts[k * 2 + 1]) * u0, a);
        else proj(pts[k * 2], pts[k * 2 + 1], a);
        if (k === i) g.moveTo(a[0], a[1]); else g.lineTo(a[0], a[1]);
      }
      g.setLineDash(dash.map(d => d * width / 3)); g.lineWidth = w; g.strokeStyle = col; g.stroke();
    }
    i = j;
  }
  g.setLineDash([]); g.lineCap = 'butt';
}
// A map pin: a teardrop whose tip is on (x, y); r: its head's radius
export function pin(g, x, y, r, col) {
  const cy = y - r * 1.9;
  g.beginPath(); g.moveTo(x, y); g.arc(x, cy, r, Math.PI * 0.78, Math.PI * 0.22); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 2; g.strokeStyle = OUTLINE; g.stroke();
  g.fillStyle = col; g.fill();
  g.beginPath(); g.arc(x, cy, r * 0.38, 0, Math.PI * 2); g.fillStyle = OUTLINE; g.fill();
}
// The player's marker: an arrow at (x, y) pointing along (dx, dy) on the screen, with a dark outline, like the map
// marker of Minecraft. L: from its middle to the tip, in pixels
function arrow(g, x, y, dx, dy, L, col) {
  const n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n, vx = -uy, vy = ux, W = L * 0.78;
  const pts = [[L, 0], [-L * 0.8, W], [-L * 0.35, 0], [-L * 0.8, -W]].map(([a, b]) => [x + ux * a + vx * b, y + uy * a + vy * b]);
  g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = OUTLINE; g.stroke();
  g.fillStyle = col; g.fill();
}
// (what is dug and has filled with water, the colour of shallow water: see floodOver)
const POOL = sat => (sat ? '#5b909c' : rgbCss(BIOMES[B.SHALLOW].rgb[1]));

// The size (px) of what a screen of w × h covers of a drawing turned to have the north up
const frameOf = (w, h) => [Math.ceil(Math.abs(w * NC) + Math.abs(h * NS)), Math.ceil(Math.abs(w * NS) + Math.abs(h * NC))];
export class MapView {
  constructor() {
    this.big = $('bigmap');
    this.thumbs = new Map();
    this.step = 3; this.px = LADDER[3];   // (the step of the zoom, and px per tile now: between two steps while it eases)
    this.zooming = null; this.flying = null;
    this.yaw = NORTH_YAW; this.tilt = 0;   // (3D: towards where the top of the screen looks, 0: -y, clockwise; NORTH_YAW: the north, as the flat map has it; 0: straight from above, 1: at a slant)
    this.turning = null; this.tilting = null;
    this.relief = null;          // (the 3D view, three/map3d.js: made the first time it is wanted)
    this.globe = null;           // (the planet from space, three/earthglobe.js: past the widest step; made the first time)
    this.toGlobe = null;         // (asked to go to it: { sx, sy, t0 }, until it is ready)
    this.landing = 0;            // (since when it is back at the flat map's scale, the flat map being painted under it; 0: it is not)
    this.globeAt = 0;            // (its last frame)
    this.pan = { x: 0, y: 0 };   // how far the big map has moved from the player, in tiles
    this.labels = [];            // the names that could be placed in the last drawing
    this.people = [];            // the neighbours who are outside: { x, y, name }
    this.face = null;            // where the player faces ({ x, y }, from game.js): their arrow points there
    this.seenBiomes = new Set(); // the biomes of what is explored (for the legend)
    this.biomesFrom = new Set(); // the chunks already checked
    this.queue = [];
    this.route = null;           // the marked route (route.js puts itself here)
    this.center = null;          // where the big map was centred in its last drawing ([x, y], for toWorld)
    this.me = null;              // where you were then
    this.game = null;            // (game.js; until then there are no satellite pictures and no blips)
    this.screen = null;          // (mapscreen.js: frame(), each frame the map is open)
    this.tiles = new SatTiles({ terrain: () => this.game?.view3d?.terrain || null, world: () => this.world || null, places: () => this.game?.places || null, game: () => this.game || null });
    this.built = new MapOverlay({ world: () => this.world || null, places: () => this.game?.places || null, all: () => this.game?.wholeMap || null });
    this.far = new FarTiles(() => this.game?.view3d?.terrain || null);   // (the land of the whole map, /map show: mapall.js)
    this.ground = new MapGround(this);
    this.roadLines = new RoadLines(() => this.game, () => this.game?.view3d?.terrain || null);
    this.now = 0;                // (performance.now() of the last drawing, in s)
    this.hits = [];              // the named spots and pins of the last big map, with their place on the screen (sx, sy)
    this.drawn = 0;              // (how many times it has been drawn)
    this.widths = new Map();
  }

  // The missing thumbnails are prepared in the browser's idle moments
  // (or, with a worker, they come from it: sattiles.js)
  thumb(gen, key, pri = 0) {
    if (this.tiles.ready) { const i = key.indexOf(','); return this.tiles.thumb(gen, +key.slice(0, i), +key.slice(i + 1), gen.season, pri); }
    const id = `${gen.seed}:${key}`, t = this.thumbs.get(id);
    if (!t && !(this.game?.mapAll && this.queue.length >= QUEUE_ALL) && !this.queue.some(q => q.id === id)) { this.queue.push({ id, gen, key }); this.schedule(); }
    return t;
  }
  schedule() {
    if (this.waiting) return;
    this.waiting = true;
    const idle = window.requestIdleCallback || (cb => setTimeout(() => cb({ timeRemaining: () => 10 }), 20));
    idle(deadline => {
      this.waiting = false;
      do {
        const q = this.queue.shift();
        if (!q) break;
        const [cx, cy] = q.key.split(',').map(Number);
        this.thumbs.set(q.id, q.gen.thumbnail(cx, cy));
        if (this.thumbs.size > 3000) this.thumbs.delete(this.thumbs.keys().next().value);
      } while (deadline.timeRemaining() > 4);
      if (this.queue.length) this.schedule();
    }, { timeout: 300 });
  }

  // ---------- the zoom and the place ----------
  // Screen pixels per tile on the big map
  get tile() { return this.px; }
  // The step of the zoom (0-5), at once
  get zoom() { return this.step; }
  set zoom(v) { this.step = clamp(Math.round(v) || 0, 0, LADDER.length - 1); this.px = LADDER[this.step]; this.zooming = null; }
  // ---------- the 3D view ----------
  // Can it be had at all here and now? (a world with its pictures, not a cave, a graphics card that can)
  get canSolid() { const G = this.game; return MAP3D && !!G && G.mode === 'map' && G.scene?.kind !== 'grid' && this.tiles.ready && !this.relief?.broken && !G.view3d.prep; }
  // Is it wanted: close enough, and not turned off with V (kept in the settings)
  get wantsSolid() { return this.canSolid && this.step >= SOLID && !Settings.v.mapFlat; }
  get solid() { return !!this.relief?.on && this.game.mode === 'map'; }   // (is it what is seen now)
  // ---------- the globe ----------
  get canGlobe() { const G = this.game; return GLOBE && G?.mode === 'map' && G.scene?.kind !== 'grid' && this.tiles.ready && !this.globe?.broken && !G.view3d.prep; }
  // Is there anything nearer, or farther, than this
  get canIn() { return !!this.globe?.on || this.step < LADDER.length - 1; }
  get canOut() { return this.globe?.on ? this.globe.canOut : this.step > 0 || this.canGlobe; }
  // True: the globe is what is seen, and nothing else has to be drawn. It comes from the flat map at its widest step and goes back to
  // it, each time with the same picture (a photo of the flat map; and the flat map painted under the globe before it goes)
  drawGlobe(gen, explored, w, h) {
    const T = this.toGlobe, can = this.canGlobe;
    if (!this.globe?.on) {
      this.landing = 0;
      if (!can || this.step > 0) { this.toGlobe = null; return false; }
      const D = (this.globe ||= new EarthGlobe(this)), ready = D.prepare(gen);
      if (!T || this.zooming || this.solid) return false;
      if (!ready) { if (this.now - T.t0 > GLOBE_WAIT_S) this.toGlobe = null; return false; }
      const c = this.big, me = this.me, cx = me[0] + this.pan.x, cy = me[1] + this.pan.y;
      this.toGlobe = null; this.flying = null;
      if (c.width > 1) this.drawFlat(c.getContext('2d'), gen, explored, cx, cy, c.width / w, w, h, true);
      D.enter(cx, cy, this.px, c.width > 1 ? c : null);
      D.zoomAt(-1, T.sx, T.sy);
    }
    const D = this.globe, dt = this.globeAt ? this.now - this.globeAt : 0;
    this.globeAt = this.now;
    const far = D.draw(Math.max(0, dt), w, h), at = D.leave();
    this.pan.x = nearX(at.x, this.me[0]) - this.me[0]; this.pan.y = at.y - this.me[1];
    this.center = [this.me[0] + this.pan.x, at.y];
    if (!D.on) { this.globeAt = 0; this.bigKey = ''; return false; }
    if (!can) { D.hide(); this.globeAt = 0; this.bigKey = ''; return false; }
    if (far) {
      this.landing = 0; this.far.wanted.length = 0;   // (the flat map's pictures not begun yet would go before the globe's)
      this.relief?.rest(this.now);
      if (D.settled && this.big.width > 1) { this.ground.free(); this.big.width = this.big.height = 1; this.bigKey = ''; }
      return true;
    }
    this.landing ||= this.now;
    if (D.flying || D.spin) return false;   // (it gets there first)
    if (this.now - this.landing > UNDER_S || (this.now - this.landing > 0.15 && !this.ground.busy && !this.tiles.wanted.size && !this.tiles.flying.size && !this.far.wanted.length && !this.far.flying.size)) this.land();
    return false;
  }
  land() { this.globe.hide(); this.globeAt = this.landing = 0; }
  // V: with relief, or flat. Turning: a step of 45° (Z, C), or north up again (d: 0)
  setFlat(v) { if (!this.canSolid || this.step < SOLID) return false; Settings.set('mapFlat', !!v); return true; }
  turn(d) {
    if (!this.solid || !this.wantsSolid) return false;
    const to = d ? (Math.round(((this.turning ? this.turning.to : this.yaw) - NORTH_YAW) / TURN) + d) * TURN + NORTH_YAW : Math.round((this.yaw - NORTH_YAW) / (Math.PI * 2)) * Math.PI * 2 + NORTH_YAW;
    if (!d && Math.abs(to - this.yaw) < 1e-4) return false;
    this.turning = { from: this.yaw, to, t0: performance.now() / 1000 };
    if (still()) this.ease();
    return true;
  }
  tiltTo(v) {
    const T = this.tilting;
    if ((T ? T.to : this.tilt) === v) return;
    this.tilting = { from: this.tilt, to: v, t0: performance.now() / 1000 };
    // (flattening, north comes up again)
    if (!v && (this.turned || this.turning)) { const y = this.turned + NORTH_YAW; this.yaw = y; this.turning = { from: y, to: NORTH_YAW, t0: performance.now() / 1000, s: TILT_S }; }
    if (still()) this.ease();
  }
  // How far it is turned from having the north up (radians, -π to π)
  get turned() { const d = this.yaw - NORTH_YAW, a = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(a) < 1e-6 ? 0 : a; }
  // (dx, dy) px of the screen, as tiles of the land
  across(dx, dy) {
    if (!this.solid) return offMap(dx / this.px, dy / this.px);
    const v = dy / (this.px * this.relief.squash), x = dx / this.px, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [x * c - v * s, x * s + v * c];
  }
  // Moves the big map by how far it was dragged or pressed, in screen pixels (from, to: where the pointer was and is, so that
  // in 3D what is held stays under it)
  scroll(dx, dy, from = null, to = null) {
    if (this.globe?.on) { this.globe.drag(dx, dy, from, to); return; }
    this.flying = null;
    const held = from && this.solid ? this.relief.drag(from, to) : null, [x, y] = held || this.across(dx, dy);
    this.pan.x += x; this.pan.y += y;
    if (this.zooming) { this.zooming.ox += x; this.zooming.oy += y; }
  }
  // Zooming in or out keeping still what is at point (sx, sy) of the screen (if not given, the centre)
  zoomAt(d, sx = innerWidth / 2, sy = innerHeight / 2) {
    if (this.globe?.on) { if (!this.landing || d < 0) return this.globe.zoomAt(d, sx, sy); this.land(); }
    const to = clamp(this.step + Math.sign(d), 0, LADDER.length - 1);
    if (d < 0 && to === this.step && this.canGlobe) { if (this.toGlobe) return false; this.toGlobe = { sx, sy, t0: performance.now() / 1000 }; return true; }
    if (to === this.step) return false;
    this.toGlobe = null;
    this.flying = null;
    this.step = to;
    // (vx, vy: from the middle to what is under that point, in px: what does not move while the scale changes)
    const at = this.solid ? this.relief.floor(sx, sy) : this.across(sx - innerWidth / 2, sy - innerHeight / 2), [vx, vy] = at ? [at[0] * this.px, at[1] * this.px] : offMap(sx - innerWidth / 2, sy - innerHeight / 2);
    this.zooming = { from: this.px, to: LADDER[to], t0: performance.now() / 1000, vx, vy, ox: this.pan.x + vx / this.px, oy: this.pan.y + vy / this.px };
    if (still()) this.ease();
    return true;
  }
  // The whole map was shown or hidden (mapall.js): all is drawn again, and hidden, no picture of land not explored is kept
  allChanged(on) {
    if (!on) {
      this.globe?.forget(); this.toGlobe = null; this.landing = this.globeAt = 0;
      const E = this.game.explored;
      this.far.clear(); this.far.gen = null; this.roadLines.drop(); this.tiles.keepOnly(k => E.has(k));
      this.queue = this.queue.filter(q => E.has(q.key));
      for (const id of this.thumbs.keys()) if (!E.has(id.slice(id.indexOf(':') + 1))) this.thumbs.delete(id);
    }
    this.ground.free(); this.built.forget();
    this.bigKey = this.roofKey = ''; this.roofList = [];
  }
  // The middle goes to (x, y), in a moment
  flyTo(x, y) {
    if (!this.me) return;
    if (this.globe?.on) { this.globe.flyTo(x, y); return; }
    this.endZoom();
    this.flying = { x0: this.pan.x, y0: this.pan.y, x1: nearX(x, this.me[0]) - this.me[0], y1: y - this.me[1], t0: performance.now() / 1000 };
    if (still()) this.ease();
  }
  endZoom() { if (this.zooming) { this.zooming.t0 = -Infinity; this.ease(); } }
  ease() {
    const now = performance.now() / 1000, Z = this.zooming, F = this.flying, T = this.tilting, U = this.turning;
    if (Z) {
      const k = still() ? 1 : clamp((now - Z.t0) / ZOOM_S, 0, 1), e = 1 - (1 - k) ** 3;
      this.px = k >= 1 ? Z.to : Z.from * (Z.to / Z.from) ** e;
      this.pan.x = Z.ox - Z.vx / this.px; this.pan.y = Z.oy - Z.vy / this.px;
      if (k >= 1) this.zooming = null;
    }
    if (F) {
      const k = still() ? 1 : clamp((now - F.t0) / FLY_S, 0, 1), e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      this.pan.x = F.x0 + (F.x1 - F.x0) * e; this.pan.y = F.y0 + (F.y1 - F.y0) * e;
      if (k >= 1) this.flying = null;
    }
    if (T) {
      const k = still() ? 1 : clamp((now - T.t0) / TILT_S, 0, 1), e = k * k * (3 - 2 * k);
      this.tilt = T.from + (T.to - T.from) * e;
      if (k >= 1) this.tilting = null;
    }
    if (U) {
      const k = still() ? 1 : clamp((now - U.t0) / (U.s || TURN_S), 0, 1), e = 1 - (1 - k) ** 3;
      this.yaw = U.from + (U.to - U.from) * e;
      if (k >= 1) { this.yaw = U.to; this.yaw = this.turned + NORTH_YAW; this.turning = null; }
    }
  }
  // WASD or arrows with the map open (Shift, faster)
  update(keys, dt) {
    const v = PAN[keys.mapFast ? 1 : 0] * dt, dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
    if (dx || dy) { this.scroll(dx * v, dy * v); this.screen?.byKeys(); }
  }
  // Back to you: at once, or in a flight
  recenter(fly = false) { if (fly && this.me) this.flyTo(this.me[0], this.me[1]); else { this.endZoom(); this.flying = null; this.pan.x = this.pan.y = 0; } }
  get moved() { return Math.hypot(this.pan.x, this.pan.y) > 2; }
  // The map was closed: what only it needs, back
  close() {
    this.endZoom(); this.flying = null; this.ground.free(); this.bigKey = ''; this.hits = []; this.big.width = this.big.height = 1;
    this.yaw = NORTH_YAW; this.tilt = 0; this.turning = this.tilting = null;
    this.relief?.close();
    this.globe?.dispose(); this.toGlobe = null; this.landing = this.globeAt = 0;
  }

  // What is dug and has filled with water (the thumbnails are of the world and do not have it): a water tile on top, of
  // those of a rectangle of tiles [x0, x0 + w) × [y0, y0 + h) drawn from (ox, oy) with s pixels per tile. They are few
  // (those that have been dug) and the world already has them at hand (scenes.js, floodList). Only in what is explored (the
  // keys of explored, as in game.js): the channels someone else dug far away do not show in the black
  floodOver(g, explored, x0, y0, w, h, s, ox = 0, oy = 0) {
    const list = this.world?.floodList?.(x0, y0, x0 + w, y0 + h);
    if (!list?.length) return;
    g.fillStyle = POOL(this.tiles.ready);
    for (const [x, y] of list) if (explored.has(`${wrapIndex(Math.floor(x / CHUNK), CHUNK)},${Math.floor(y / CHUNK)}`)) g.fillRect(Math.round(ox + (x - x0) * s), Math.round(oy + (y - y0) * s), Math.ceil(s), Math.ceil(s));
  }

  // Where a world point falls on screen, with the big map centred on (cx, cy) and north up
  toScreen(x, y, cx, cy, w = innerWidth, h = innerHeight) { const p = onMap(this.tile * (nearX(x, cx) - cx), this.tile * (y - cy)); p[0] += w / 2; p[1] += h / 2; return p; }
  // The other way: the world point (tiles, x inside the planet) under the screen pixel (sx, sy) of the big map as it was
  // last drawn (null before the first drawing)
  toWorld(sx, sy, w = innerWidth, h = innerHeight) {
    if (!this.center) return null;
    if (this.globe?.on) return this.globe.pick(sx, sy);
    if (this.solid) return this.relief.pick(sx, sy);
    const [x, y] = offMap((sx - w / 2) / this.tile, (sy - h / 2) / this.tile);
    return [wrapX(this.center[0] + x), this.center[1] + y];
  }
  // The named spot or pin nearest to the screen pixel (sx, sy) within r pixels in the last big map (not you), or null
  spotAt(sx, sy, r) {
    let best = null, bd = r;
    for (const q of this.hits) {
      if (q.dir) continue;
      const d = Math.hypot(q.sx - sx, (q.pin ? q.sy - 8 : q.sy) - sy);   // (a pin is aimed at by its head, above its tip)
      if (d <= bd) { bd = d; best = q; }
    }
    return best;
  }

  drawBig(gen, explored, px, py, time) {
    const c = this.big, r = clamp(Math.round(devicePixelRatio || 1), 1, 2), w = innerWidth, h = innerHeight;
    this.now = performance.now() / 1000;
    if (!Number.isFinite(this.pan.x) || !Number.isFinite(this.pan.y)) this.recenter();
    this.ease();
    this.me = [px, py];
    const R = this.route, stamp = R ? `${R.version}:${R.pinsVersion}:${R.state}` : '';
    if (this.game) blips.refresh(this.game, this.now, stamp !== this.stamp || this.people !== this.seenPeople);
    this.stamp = stamp; this.seenPeople = this.people;
    if (this.drawGlobe(gen, explored, w, h)) { this.screen?.frame(); return; }
    this.keepIn(explored, px, py);
    const cx = px + this.pan.x, cy = py + this.pan.y;
    this.center = [cx, cy];
    this.sampleBiomes(gen, explored);
    const [fw, fh] = frameOf(w, h);   // (what of the land there is under the screen, turned)
    if (explored.all) this.game?.wholeMap?.look(cx, cy, fw / this.px, fh / this.px);
    if (this.game && gen === this.game.world?.gen && (!explored.all || this.px >= 2)) surveyRelief(this.game, cx, cy);   // (the dells and mesas of the land explored, a few at a time)
    this.roadLines.warm(gen, cx, cy, fw / this.px, fh / this.px);
    if (this.drawSolid(gen, explored, cx, cy, stamp, w, h)) { this.screen?.frame(); return; }
    if (c.width !== w * r || c.height !== h * r) { c.width = w * r; c.height = h * r; c.style.width = w + 'px'; c.style.height = h + 'px'; this.bigKey = ''; }
    // Only if something of what is seen changes: the place, the zoom, the size, the pictures that arrive, what is explored, the
    // places, the neighbours (by tile); and, just in case (what is dug filling with water), now and then. Repainting it full
    // screen every frame, with the map still, was wasted work (and meanwhile the world behind is no longer drawn: see
    // Game.render) (pictures that arrive one after another: painted together, every ARRIVE_S)
    const key = `${w}x${h}x${r}|${this.px}|${cx.toFixed(2)},${cy.toFixed(2)}|${px.toFixed(1)},${py.toFixed(1)}|${this.face ? Math.round(Math.atan2(this.face.y, this.face.x) * 36 / Math.PI) : ''}|${explored.size}|${blips.v}|${stamp}|${accent.v}|${Settings.v.blipSize}|${getLang()}`;
    const came = `${this.tiles.v}|${this.thumbs.size}|${this.built.v}|${this.roadLines.version(gen)}|${this.far.v}`, due = this.ground.busy || ((came !== this.cameV || this.built.pending) && Math.abs(this.now - (this.cameAt || 0)) > ARRIVE_S);
    if (key !== this.bigKey || due || this.now - this.bigAt > IDLE_S || this.drawnGen !== gen) {
      this.cameV = came; this.cameAt = this.now; this.bigKey = key; this.bigAt = this.now; this.drawnGen = gen;
      this.drawFlat(c.getContext('2d'), gen, explored, cx, cy, r, w, h);
      this.drawn++;
    }
    this.screen?.frame();
  }
  // The 3D view, if it is what is to be seen: it begins flat, just as the 2D map is, and tilts; to go, it flattens first. True if it
  // was drawn (or nothing in it had to be)
  drawSolid(gen, explored, cx, cy, stamp, w, h) {
    const wants = this.wantsSolid;
    if (!wants && !this.solid) { this.relief?.rest(this.now); return false; }
    const D = (this.relief ||= new Map3D(this)), V = { gen, explored, cx, cy, px: this.px, to: this.zooming ? this.zooming.to : this.px, yaw: this.yaw, tilt: this.tilt, w, h, stamp };
    if (!D.on) {
      if (!D.prepare(V)) return false;   // (the relief has not come yet: the flat one, meanwhile)
      this.tilt = 0; this.yaw = NORTH_YAW; this.turning = this.tilting = null;
      D.show();
    } else if (!this.canSolid && (D.broken || this.game?.scene?.kind === 'grid' || !this.tiles.ready)) { D.hide(); this.tilt = 0; this.yaw = NORTH_YAW; this.turning = this.tilting = null; this.bigKey = ''; return false; }
    this.tiltTo(wants ? 1 : 0);
    if (!wants && this.tilt === 0 && this.turned === 0 && !this.zooming) { D.hide(); this.bigKey = ''; return false; }
    V.yaw = this.yaw; V.tilt = this.tilt;
    D.frame(V);
    if (D.broken) { D.hide(); this.bigKey = ''; return false; }
    if (D.settled && this.big.width > 1) { this.ground.free(); this.big.width = this.big.height = 1; }   // (what only the flat one needs)
    return true;
  }
  // So that one cannot go beyond what is explored (and get lost in the black), nor beyond what is on the map
  // (the limit, allowing for what is explored being on the other side of the planet's seam: if the player is outside the
  // box, it is not limited)
  keepIn(explored, px, py) {
    if (this.game?.mapAll) { this.pan.y = clamp(this.pan.y, NORTH - py, SOUTH - 1 - py); return; }   // (the whole planet, from pole to pole and all the way round)
    const b = this.bounds(explored);
    let x0 = b.x0, x1 = b.x1, y0 = b.y0, y1 = b.y1;
    if (px < x0 - CHUNK || px > x1 + CHUNK || (x0 <= -HALF && x1 >= HALF)) { x0 = -Infinity; x1 = Infinity; }   // (explored on both sides of the seam: it goes on round the planet)
    if (py < y0 - CHUNK || py > y1 + CHUNK) { y0 = -Infinity; y1 = Infinity; }
    for (const q of this.game ? blips.list : []) { const x = nearX(q.x, px); if (x < x0) x0 = x; if (x > x1) x1 = x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; }
    const x = clamp(this.pan.x, x0 - px, x1 - px), y = clamp(this.pan.y, y0 - py, y1 - py);
    if (x !== this.pan.x || y !== this.pan.y) {
      if (this.zooming) { this.zooming.ox += x - this.pan.x; this.zooming.oy += y - this.pan.y; }
      this.pan.x = x; this.pan.y = y;
    }
  }
  // What is explored in plan, with each chunk in its place, and on top what has a name (bare: without the route nor the
  // marks)
  // (the land is drawn with -y up, as its pictures are, on a canvas of its own as big as what the turned screen covers; and that one is
  // laid turned, for the north to be up)
  drawFlat(out, gen, explored, cx, cy, r, sw, sh, bare = false) {
    const a = this.px, Z = this.zooming, me = this.me, [w, h] = frameOf(sw, sh), sheet = (this.sheet ||= document.createElement('canvas'));
    if (sheet.width !== w * r || sheet.height !== h * r) { sheet.width = w * r; sheet.height = h * r; }
    let g = sheet.getContext('2d', { alpha: false });
    const at0 = (x, y) => [w / 2 + a * (nearX(x, cx) - cx), h / 2 + a * (y - cy)];
    g.setTransform(r, 0, 0, r, 0, 0);
    g.fillStyle = FOG;
    g.fillRect(0, 0, w, h);
    this.grid(g, cx, cy, a, r, w, h);
    const to = Z ? Z.to : a;
    // (the whole map: the pictures of big squares, and over them the chunks' own; at the widest zooms, only those of what is explored)
    const far = explored.all && this.tiles.ready;
    if (far) this.far.draw(g, gen, cx, cy, a, w, h, r);
    this.ground.draw(g, { gen, explored: far && to <= 1 ? this.game.explored : explored, cx, cy, a, w, h, r, to, tx: Z ? me[0] + Z.ox - Z.vx / to : cx, ty: Z ? me[1] + Z.oy - Z.vy / to : cy });
    if (a >= 1) { const x0 = Math.floor(cx - w / 2 / a), y0 = Math.floor(cy - h / 2 / a), [sx, sy] = at0(x0, y0); this.floodOver(g, explored, x0, y0, Math.ceil(w / a) + 2, Math.ceil(h / a) + 2, a, sx, sy); }
    if (a >= ROOFS_FROM && this.tiles.ready) this.roofs(g, explored, cx, cy, a, w, h);
    this.roadLines.flat(g, gen, [cx - w / 2 / a, cy - h / 2 / a, cx + w / 2 / a, cy + h / 2 / a], off => g.setTransform(r * a, 0, 0, r * a, r * (w / 2 + a * (off - cx)), r * (h / 2 - a * cy)), a);
    // The village's land washed and your plot's edge (landmask.js): what is free to build is the rest
    { const L = landPicture(); g.setTransform(r * a, 0, 0, r * a, r * (w / 2 + a * (nearX(L.x0, cx) - cx)), r * (h / 2 + a * (L.y0 - cy))); drawLand(g, explored); }
    g.setTransform(r, 0, 0, r, 0, 0);
    out.setTransform(NC, -NS, NS, NC, sw * r / 2, sh * r / 2);
    out.imageSmoothingEnabled = true;
    out.drawImage(sheet, -w * r / 2, -h * r / 2);
    g = out; g.setTransform(r, 0, 0, r, 0, 0);
    if (bare) { this.bigKey = ''; return; }
    // The marked route: from where you are on it to the pin (the pin goes with the spots, for its label)
    const R = this.route;
    if (R?.dbgCells?.length) {   // (?ruta=ver: the tiles the last search expanded)
      g.fillStyle = 'rgba(255, 90, 200, .28)';
      const c = R.dbgCells;
      for (let i = 0; i < c.length; i += 2) { const [sx, sy] = this.toScreen(c[i], c[i + 1], cx, cy, sw, sh); g.fillRect(sx, sy, Math.max(1, a), Math.max(1, a)); }
    }
    if (R?.active) routeLine(g, R.pts, R.kinds, R.seg, (x, y, o) => { const p = this.toScreen(x, y, cx, cy, sw, sh); o[0] = p[0]; o[1] = p[1]; }, 5, me && R.outside ? R.headU(me[0], me[1]) : 0);
    this.towns(g, cx, cy, a, sw, sh);
    this.spots(g, cx, cy, a, r, sw, sh);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  // The land not explored: a faint grid, a line every chunk (or every few, far out)
  grid(g, cx, cy, a, r, w, h) {
    let n = CHUNK;
    while (n * a < GRID_MIN) n *= 2;
    const x0 = Math.ceil((cx - w / 2 / a) / n) * n, y0 = Math.ceil((cy - h / 2 / a) / n) * n, at = v => Math.round(v * r) / r;
    g.fillStyle = GRID;
    for (let x = x0; x < cx + w / 2 / a; x += n) g.fillRect(at(w / 2 + (x - cx) * a), 0, 1, h);
    for (let y = y0; y < cy + h / 2 / a; y += n) g.fillRect(0, at(h / 2 + (y - cy) * a), w, 1);
  }
  // The roofs, sharp over their picture at the closest zooms: their two slopes, the ridge, a thin edge and a shadow of 1 px
  roofs(g, explored, cx, cy, a, w, h) {
    const rx = w / 2 / a + 4, ry = h / 2 / a + 4, K = `${Math.floor(cx / 24)},${Math.floor(cy / 24)},${this.step},${w}x${h},${this.built.v},${explored.size}`;
    if ((K !== this.roofKey || this.now - this.roofAt > 2) && (!this.zooming || !this.roofList)) {
      this.roofKey = K; this.roofAt = this.now;
      this.built.begin(4);
      const seen = (x, y) => explored.has(`${wrapIndex(Math.floor(x / CHUNK), CHUNK)},${Math.floor(y / CHUNK)}`);
      this.roofList = this.built.footprints(cx - rx - 24, cy - ry - 24, cx + rx + 24, cy + ry + 24).filter(q => seen((q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2));
      if (this.built.pending) this.roofKey = '';
    }
    for (const q of this.roofList) {
      const x = w / 2 + (nearX(q.x0, cx) - cx) * a, y = h / 2 + (q.y0 - cy) * a, W = (q.x1 - q.x0) * a, H = (q.y1 - q.y0) * a;
      if (x > w || y > h || x + W < 0 || y + H < 0) continue;
      const wide = W >= H, m = Math.min(W, H) / 2, e = m * 0.45, A = wide ? [x + e, y + m] : [x + m, y + e], Bp = wide ? [x + W - e, y + m] : [x + m, y + H - e];
      g.fillStyle = 'rgba(0, 0, 0, .4)'; g.fillRect(x + 1, y + 1, W + 1.5, H + 1.5);
      g.fillStyle = q.color; g.fillRect(x, y, W, H);
      const face = (f, ...p) => { g.beginPath(); p.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v))); g.closePath(); g.fillStyle = f; g.fill(); };
      const nw = [x, y], ne = [x + W, y], se = [x + W, y + H], sw = [x, y + H], LIT = 'rgba(255, 255, 255, .13)', DIM = 'rgba(0, 0, 0, .2)', MID = 'rgba(0, 0, 0, .08)';
      if (wide) { face(LIT, nw, ne, Bp, A); face(DIM, sw, se, Bp, A); face(MID, ne, se, Bp); face(LIT, nw, sw, A); } else { face(LIT, nw, sw, Bp, A); face(DIM, ne, se, Bp, A); face(LIT, nw, ne, A); face(MID, sw, se, Bp); }
      g.beginPath(); g.moveTo(...A); g.lineTo(...Bp); g.lineWidth = 1; g.strokeStyle = 'rgba(255, 255, 255, .22)'; g.stroke();
      g.strokeStyle = 'rgba(0, 0, 0, .45)'; g.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
    }
  }
  // What has a name, in order of importance: you and whatever is on the map (blips.js, the highest pri first). The name goes
  // beside the point, where it fits; if it does not fit without overlapping another, that one does not show (on zooming in, it
  // does) (to: where a route to it goes, Plan J: a house's door, a place's centre, where a neighbour is now)
  spotList() {
    const K = blipScale(), me = this.me, spots = [{ x: me[0], y: me[1], name: t('gui.map.you'), col: '#ffffff', size: 13, dir: this.face ? [this.face.x, this.face.y] : [0, -1], kind: 'you' }], rings = [];
    for (const b of this.game ? blips.list : []) {
      if (!blips.shown(b) || (b.kind === 'goal' && !b.name)) continue;
      if (b.r) rings.push(b);   // (an area: a dashed ring)
      if (b.r && !b.name) continue;
      const pinCol = b.pin === 'route' ? accent.route : SHARED;
      spots.push({ x: b.x, y: b.y, z: b.z, name: b.name, sub: b.sub, col: b.pin ? pinCol : b.color, size: b.pin ? (b.pin === 'route' ? 9 : 8) : Math.round((b.kind === 'neighbor' ? PERSON_D : b.small ? SMALL_D : BIG_D) * K), pin: b.pin || undefined, conn: b.conn, to: b.to, kind: b.kind, glyph: b.glyph, dim: b.dim, mark: b.mark || 0 });
    }
    return { spots, rings };
  }
  // Which of them show, where (proj(q): its place on the screen, or null) and which names, beside them where there is room. Both
  // views use it; max: at most so many
  layout(spots, proj, a, w, h, max = Infinity) {
    const taken = [], clear = b => !taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const g = (this.measure ||= document.createElement('canvas').getContext('2d'));
    g.font = SPOT_FONT;
    const near = [];
    for (const q of spots) { const at = proj(q); if (at && at[0] > -60 && at[0] < w + 60 && at[1] > -20 && at[1] < h + 20) near.push({ ...q, sx: Math.round(at[0]), sy: Math.round(at[1]) }); }
    const put = [], P = { x: 0, y: 0, size: 0, still: true };   // (the buildings' marks that show, where they are drawn)
    // (of two that would cover each other, only the more important: closer, both)
    const shown = [], labels = [];
    // (and two buildings' that only touch, a little apart)
    const hidden = q => shown.some(o => !o.dir && !o.pin && Math.hypot(o.sx - q.sx, o.sy - q.sy) < (o.size + q.size) * 0.32);
    for (const q of near) {
      if (shown.length >= max) break;
      if (!q.dir && !q.pin) {
        if (hidden(q)) continue;
        if (stays(q)) {
          const x = q.sx, y = q.sy;
          P.x = x; P.y = y; P.size = q.size; keepApart(P, put);
          q.sx = Math.round(P.x); q.sy = Math.round(P.y);
          if (hidden(q)) { q.sx = x; q.sy = y; }
          put.push({ x: q.sx, y: q.sy, size: q.size, still: true });
        }
      }
      shown.push(q);
    }
    for (const q of shown) { const m = q.dir ? 6 : q.size / 2 - 1; taken.push(q.pin ? [q.sx - 5, q.sy - 14, q.sx + 5, q.sy] : [q.sx - m, q.sy - m, q.sx + m, q.sy + m]); }
    if (this.widths.size > 600) this.widths.clear();
    for (const q of shown) {
      if (!q.name || (q.kind === 'neighbor' ? a < PEOPLE_FROM : NEAR_NAMES.has(q.kind) ? a < NEAR_NAMES_FROM : a < NAMES_FROM && !FAR_NAMES.has(q.kind))) continue;
      let tw = this.widths.get(q.name);
      if (tw === undefined) this.widths.set(q.name, tw = g.measureText(q.name).width);
      const off = (q.size >> 1) + 4, ly = q.pin ? q.sy - 9 : q.sy;   // (a pin's label beside its head)
      const at = [[q.sx + off, ly], [q.sx - off - tw, ly], [q.sx - tw / 2, ly - off - 7], [q.sx - tw / 2, q.sy + off + 7]].find(([tx, ty]) => clear([tx - 1, ty - 8, tx + tw + 1, ty + 8]) && tx > 0 && tx + tw < w && ty > 8 && ty < h - 8);
      if (!at) continue;
      taken.push([at[0] - 1, at[1] - 8, at[0] + tw + 1, at[1] + 8]);
      labels.push({ q, x: at[0], y: at[1] });
    }
    this.hits = shown;
    this.labels = labels.map(l => l.q.name);
    return { shown, labels };
  }
  // The real towns (world/towns.js): for now only their names, where they are, explored or not
  towns(g, cx, cy, a, w, h) {
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3;
    for (const q of TOWNS) {
      if (a < TOWN_FROM[q.rank]) continue;
      const [sx, sy] = this.toScreen(q.x, q.y, cx, cy, w, h);
      if (sx < -80 || sx > w + 80 || sy < -20 || sy > h + 20) continue;
      g.font = `italic ${q.rank === 1 ? 14 : 12.5}px Barlow, system-ui, sans-serif`;
      const x = sx - g.measureText(q.name).width / 2;
      g.strokeStyle = 'rgba(10, 12, 16, .7)'; g.strokeText(q.name, x, sy);
      g.fillStyle = '#e9e0c9'; g.fillText(q.name, x, sy);
    }
  }
  spots(g, cx, cy, a, r, w, h) {
    const K = blipScale(), { spots, rings } = this.spotList();
    for (const b of rings) {
      const [sx, sy] = this.toScreen(b.x, b.y, cx, cy, w, h);
      g.beginPath(); g.arc(sx, sy, b.r * a, 0, Math.PI * 2);
      g.globalAlpha = 0.12; g.fillStyle = b.color; g.fill(); g.globalAlpha = 0.85; g.setLineDash([7, 5]); g.lineWidth = 2; g.strokeStyle = b.color; g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    }
    const { shown, labels } = this.layout(spots, q => this.toScreen(q.x, q.y, cx, cy, w, h), a, w, h);
    // (first the points, from bottom to top, so the important ones stay on top)
    for (const q of [...shown].reverse()) {
      const n = q.size, m = n / 2;
      if (q.dir) { const d = onMap(q.dir[0], q.dir[1]); arrow(g, q.sx, q.sy, d[0], d[1], 10, q.col); continue; }   // (you: an arrow where you face)
      if (q.pin) { pin(g, q.sx, q.sy, q.size * 0.55 * K, q.col); continue; }   // (the route's pin and the shared ones: a teardrop on the spot)
      g.drawImage(sprite(q.glyph, q.col, n, r, q.dim), q.sx - m - 1, q.sy - m - 1, n + 2, n + 2);
    }
    g.font = SPOT_FONT;   // (the map is painted again now and then, so once the font is in, it is used)
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const l of labels) {
      g.strokeStyle = 'rgba(10, 12, 16, .85)'; g.lineWidth = 3; g.strokeText(l.q.name, l.x, l.y);
      g.fillStyle = '#fff'; g.fillText(l.q.name, l.x, l.y);
    }
  }
  // The biomes of what is explored (for the legend), a few chunks at a time
  sampleBiomes(gen, explored) {
    if (this.biomesGen !== gen || this.biomesAll !== !!explored.all) { this.biomesGen = gen; this.biomesAll = !!explored.all; this.biomesAt = 0; this.seenBiomes.clear(); this.biomesFrom.clear(); this.biomesN = -1; }
    if (explored.all) {   // (the whole planet's, from points all over it)
      const [nx, ny] = PLANET_SAMPLES, b = explored.box;
      for (let k = 0; k < BIOME_SAMPLES_PER_FRAME && this.biomesAt < nx * ny; k++, this.biomesAt++) this.seenBiomes.add(gen.biomeAt(b.x0 + (this.biomesAt % nx + 0.4) / nx * (b.x1 - b.x0), b.y0 + (Math.floor(this.biomesAt / nx) + 0.4) / ny * (b.y1 - b.y0)));
      return;
    }
    if (this.biomesN === explored.size) return;
    let n = 0;
    for (const key of explored) {
      if (this.biomesFrom.has(key)) continue;
      this.biomesFrom.add(key);
      const [kx, ky] = key.split(',').map(Number);
      for (const [i, j] of [[4, 4], [12, 4], [8, 8], [4, 12], [12, 12]]) this.seenBiomes.add(gen.biomeAt(kx * CHUNK + i + 0.5, ky * CHUNK + j + 0.5));
      if (++n >= BIOME_SAMPLES_PER_FRAME) return;
    }
    this.biomesN = explored.size;
  }
  // Rectangle (in tiles) of what is explored; it is only recomputed when something new is explored
  bounds(explored) {
    if (explored.all) return explored.box;
    if (this.boundsFor !== explored.size || this.boundsOf !== explored) {   // (another game's, with as many chunks)
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const key of explored) { const [cx, cy] = String(key).split(',').map(Number); if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue; x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy); }   // (a badly noted area does not spoil the map)
      this.boundsBox = Number.isFinite(x0) ? { x0: x0 * CHUNK, y0: y0 * CHUNK, x1: (x1 + 1) * CHUNK, y1: (y1 + 1) * CHUNK } : { x0: 0, y0: 0, x1: 0, y1: 0 };
      this.boundsFor = explored.size; this.boundsOf = explored;
    }
    return this.boundsBox;
  }
}
