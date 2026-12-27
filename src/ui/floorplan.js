// The floor plan of the storey you are on (PLAN-construccion-realista §3.3): up on an upper floor (world/storey.js), the
// minimap (ui/minimap.js) shows it, closer in, even under a roof, as it shows a cave: the boards of the upper floor, the
// stairwell, the walls built up there, their doors and their windows, over the land and the houses. Coming down, the minimap
// is as it always was. ?planta2=0: none.
//
// Contract:
//   main.js makes it once (game.floorPlan); it adds its draw() to game.minimap.overlays (drawn over the ground and under the
//   blips, turned as the map is). The minimap asks floorPlan.up (UP_PLAN) to know whether you are up there.
// What it draws is worked out again only when the world changes (world.touches) or you go into another chunk: nothing per frame
// but a few comparisons; the drawing itself, when the minimap draws what stands upright (a few times a second at most).
import { CHUNK } from '../world/gen.js';
import { UPPER } from '../world/storey.js';
import { PIECES } from '../pieces.js';
import { apagada } from '../opciones.js';

export const UP_PLAN = !apagada('planta2');
const MAX_TILES = 2400;   // (what is looked at, at most: the 3 × 3 chunks round you)
const COL = { floor: 'rgba(196, 160, 112, .9)', hole: 'rgba(24, 18, 14, .9)', wall: '#2a2018', door: '#8a5a30', window: '#a8d8ee', edge: 'rgba(20, 14, 10, .55)' };
const BITS = [[1, 1, 0], [2, -1, 0], [4, 0, 1], [8, 0, -1]];
const isWin = id => id.startsWith('ventana') || id === 'glass_wall';

export class FloorPlan {
  constructor(game) {
    this.game = game;
    this.memo = { key: '', floors: [], holes: [], walls: [] };
    this.drawn = '';
    this.fn = (ctx, toMap, me, a, map) => this.draw(ctx, toMap, a);
    this.fn.live = () => this.up() && this.key() !== this.drawn;   // (something built up there while you stand still: drawn again)
    if (UP_PLAN) game.minimap?.overlays.push(this.fn);
  }
  destroy() { const L = this.game.minimap?.overlays, i = L ? L.indexOf(this.fn) : -1; if (i >= 0) L.splice(i, 1); }
  // Are you up on an upper floor of the world?
  up() { const g = this.game, p = g.player, w = g.world; return (UP_PLAN && p && w && g.scene === w && w.upstairs?.(p.x, p.y, p.z)) || 0; }
  key() { const g = this.game, p = g.player; return `${g.world.touches}|${this.up()}|${Math.floor(p.x / CHUNK)},${Math.floor(p.y / CHUNK)}`; }
  // The storey round you: the upper floor's tiles (and its holes over a stairs) and what stands up there
  plan() {
    const g = this.game, w = g.world, p = g.player, M = this.memo, key = this.key();
    if (M.key === key) return M;
    const on = this.up();
    M.key = key; M.floors = []; M.holes = []; M.walls = [];
    const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK), up = new Map();
    let n = 0;
    // (contentFor of a chunk across the planet's seam gives it where you see it)
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of w.contentFor(cx + i, cy + j).objects) {
      if (!o.tile || n > MAX_TILES) continue;
      if (o.layer === 'roof' && o.placed === UPPER && (o.upper || 0) === on - 1) { (o.mask === 'h' ? M.holes : M.floors).push([o.tile[0], o.tile[1]]); n++; }
      else if (o.upper === on && o.layer === 'placed' && o.placed) {
        const k = PIECES[o.placed]?.kind;
        if (k === 'wall' || k === 'door') { up.set(`${o.tile[0]},${o.tile[1]}`, [o.tile[0], o.tile[1], k === 'door' ? 'door' : isWin(o.placed) ? 'window' : 'wall']); n++; }
      }
    }
    // (each wall from its middle toward the walls beside it, as it is drawn: art/build.js wallRuns)
    for (const [x, y, kind] of up.values()) {
      let m = 0;
      for (const [bit, dx, dy] of BITS) if (up.has(`${x + dx},${y + dy}`)) m |= bit;
      M.walls.push([x, y, kind, m]);
    }
    return M;
  }
  draw(g, toMap, a) {
    if (!this.up()) { this.drawn = ''; return; }
    const M = this.plan();
    this.drawn = M.key;
    const quad = (x0, y0, x1, y1) => { const A = toMap(x0, y0), B = toMap(x1, y0), C = toMap(x1, y1), D = toMap(x0, y1); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.lineTo(D[0], D[1]); g.closePath(); };
    const fill = (list, col) => { if (!list.length) return; g.beginPath(); for (const [x, y] of list) quad(x, y, x + 1, y + 1); g.fillStyle = col; g.fill(); };
    fill(M.floors, COL.floor);
    fill(M.holes, COL.hole);
    if (M.floors.length) { g.beginPath(); for (const [x, y] of M.floors) quad(x, y, x + 1, y + 1); g.lineWidth = 0.5; g.strokeStyle = COL.edge; g.stroke(); }
    // (the walls, a line along each; doors and windows in their colours)
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.6, a * 0.28);
    for (const kind of ['wall', 'window', 'door']) {
      g.beginPath();
      let any = false;
      for (const [x, y, k, m] of M.walls) {
        if (k !== kind) continue;
        any = true;
        const cx = x + 0.5, cy = y + 0.5, c = toMap(cx, cy);
        if (!m) { const A = toMap(x, cy), B = toMap(x + 1, cy); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); continue; }
        for (const [bit, dx, dy] of BITS) if (m & bit) { const E = toMap(cx + dx * 0.5, cy + dy * 0.5); g.moveTo(c[0], c[1]); g.lineTo(E[0], E[1]); }
      }
      if (any) { g.strokeStyle = COL[kind]; g.stroke(); }
    }
    g.lineCap = 'butt';
  }
}
