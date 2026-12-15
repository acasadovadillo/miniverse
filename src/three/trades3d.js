// Trade animations (ROADMAP FASE 2 «Rutinas de NPC complejas: Trabajar»; ?oficios=0: they stand at their posts as before). A
// neighbour at work, standing still at their post, and a hamlet's resident at their work spot do their trade with their hands
// while the player is near: Bruno hammers at the anvil, Rosa (and whoever keeps a market stall) arranges the goods, Lía casts
// her rod from the pond's edge or mends her line, Dani dabs at the easel, Anselmo polishes a mug behind the bar; in the hamlets
// the farmers hoe, the woodcutters split, the fishers mend their nets. Each blow is one of the tool gestures of three/actors.js
// (GESTURES: hold, the same a hired hand's hammer plays, works.js), the prop in the hand its tool or food model, so it costs
// what a held tool costs; only within FAR of the player (the far bodies are posed less often anyway: actors.js BONE_DT).
// Seated ones (Marta, the surgeon, the constable at his desk) are left as they were. Drawing only: nothing is sent or saved,
// every game works it out the same for itself (the neighbours and the folk are each game's own)
import { apagada } from '../opciones.js';
import { dxOf } from '../world/planet.js';
import { Audio } from '../audio.js';
import { GESTURE_DUR, HIT_K } from '../gestures.js';

export const OFICIOS = !apagada('oficios');
const FAR = 22, SLOW = 0.5, LOUD = 9;   // m from the player they work within; s between two looks; m within which the anvil rings
// The trades: held (what is in the hand: an item id, or a list to take one from each burst, or null for the bare hand), kind
// (the gesture), burst (strokes in a row, from to), rest (s between two bursts, from to), sound (at the blow, near). alt: a
// second way of the same trade, taken every other burst or so (the fisher: a cast now, mending the line then)
const TRADES = {
  smith: { held: 'hammer', kind: 'anvil', burst: [3, 6], rest: [1.4, 2.8], sound: 'stone' },   // (sound: audio.js hammer's sharpest ring, for the iron)
  shop: { held: ['manzana', 'tomate', 'zanahoria', 'fresa', 'huevo', 'pan'], kind: 'arrange', burst: [1, 3], rest: [2.5, 6] },
  market: { held: null, kind: 'arrange', burst: [1, 3], rest: [2.5, 6] },
  fisher: { held: 'cana', kind: 'lanzar', burst: [1, 1], rest: [7, 12], alt: { held: null, kind: 'mend', burst: [3, 6], rest: [2, 4] } },
  clothier: { held: null, kind: 'arrange', burst: [2, 4], rest: [2.5, 6] },   // (folding, at a clothes counter: clothesshop.js)
  painter: { held: null, kind: 'paint', burst: [2, 5], rest: [2, 5] },
  barman: { held: 'cerveza', kind: 'polish', burst: [2, 4], rest: [3, 7] },
  farmers: { held: 'azada_hierro', kind: 'cavar', burst: [3, 6], rest: [2.5, 5], beat: 1.05 },
  woodcutters: { held: 'hacha_hierro', kind: 'chop', burst: [2, 4], rest: [2.5, 5], beat: 1.1 },
  fishing: { held: null, kind: 'mend', burst: [3, 6], rest: [2, 5] },
};
// A neighbour's trade by where they work (routines.js nodeSpot: the spot's node; the tavern's keeper, keeper)
const AT_NODE = { forge: 'smith', stall: 'shop', market_a: 'market', market_b: 'market', pond_s: 'fisher', easel: 'painter' };
const rnd = (r, u) => r[0] + (r[1] - r[0]) * u;
// (the strokes' count, one for all: actors.js hold plays a stroke when a tool's swing passes the last it saw on that body, so a
// tool picked up again never starts under what the hand already played)
let SW = 0;

export class TradeView {
  constructor(view) {
    this.view = view;
    this.st = new Map();   // the one working → { k, row, way, tool, t, n, hit }
    this.slow = 0;
    this.seen = new Set();
    this.p = null; this.dt = 0;
    this.each = (S, e) => this.work(e, S, this.dt, this.p);   // (one function for every frame: no closure made each time)
  }
  // A neighbour's trade now, or null: at work, at their post, standing (not seated), not eating nor asleep
  ofNeighbour(n) {
    const s = n.spot;
    if (!(s?.work || s?.trade) || !n.still || n.hidden || n.path?.length || n.meal || n.asleep || s.pose || n.pose) return null;
    return s.trade || (s.keeper ? 'barman' : AT_NODE[s.node] || null);   // (trade: a hobby's, rhythms.js: a cast at the pond, the hoe at home)
  }
  // A hamlet resident's: at their work spot, arrived
  ofFolk(who) { return who.here && who.at === 'work' && !who.path?.length ? (TRADES[who.trade] ? who.trade : null) : null; }
  update(game, scene, dt) {
    const p = game.player;
    if (!OFICIOS || !p || scene !== game.world) { if (this.st.size) this.clear(); return; }
    if ((this.slow -= dt) <= 0) { this.slow = SLOW; this.look(game, p); }
    this.p = p; this.dt = dt;
    this.st.forEach(this.each);
  }
  // Who is at their trade near the player: those who start get their tool, those who stop put it down
  look(game, p) {
    const seen = this.seen;
    seen.clear();
    const near = e => Math.hypot(dxOf(e.x, p.x), e.y - p.y) < FAR, ok = e => !e.fight && !e.down && !e.dead && !e.carrying && !e.mount;
    for (const n of game.neighbors?.people || []) { const k = near(n) && ok(n) && this.ofNeighbour(n); if (k) this.start(n, k, seen); }
    for (const list of game.places?.folk?.values() || []) for (const w of list || []) { const k = near(w) && ok(w) && this.ofFolk(w); if (k) this.start(w, k, seen); }
    for (const w of game.clothes?.people || []) { const k = near(w) && ok(w) && !w.hidden && this.ofFolk(w); if (k) this.start(w, k, seen); }
    for (const e of this.st.keys()) if (!seen.has(e)) this.stop(e);
  }
  start(e, k, seen) {
    let S = this.st.get(e);
    if (e.tool && e.tool !== S?.tool) return;   // (a tool of something else's, works.js: left alone, and stopped here)
    seen.add(e);
    if (S?.k === k) return;
    const row = TRADES[k];
    S = { k, row, tool: { held: null, swing: SW, swingItem: null, swingKind: null, swingDur: 0, cooldown: 0 }, t: 0.6 + Math.random() * 2, n: 0, hit: -1, way: row };
    this.st.set(e, S);
    this.pick(S);
    e.tool = S.tool;
  }
  stop(e) {
    const S = this.st.get(e);
    if (S && e.tool === S.tool) e.tool = null;   // (actors.js lets the hand go: hold, with nothing)
    this.st.delete(e);
  }
  clear() { for (const e of [...this.st.keys()]) this.stop(e); }
  // A new burst: which way of the trade (the fisher's alt about one burst in three), what is in the hand, how many strokes
  pick(S) {
    const R = S.row;
    S.way = R.alt && Math.random() < (S.way === R ? 0.4 : 0.6) ? R.alt : R;
    const W = S.way, h = Array.isArray(W.held) ? W.held[Math.floor(Math.random() * W.held.length)] : W.held, T = S.tool;
    T.held = h; T.swingItem = h; T.swingKind = W.kind; T.swingDur = GESTURE_DUR[W.kind] || 0.6;
    S.n = Math.round(rnd(W.burst, Math.random()));
  }
  work(e, S, dt, p) {
    if (e.fight || e.down) { this.stop(e); return; }   // (no tool in a fist fight: put down at once)
    if (S.hit >= 0 && (S.hit -= dt) < 0 && S.way.sound && Math.hypot(dxOf(e.x, p.x), e.y - p.y) < LOUD) Audio.hammer?.(S.way.sound);
    if (e.emote || e.hold > 0 || e.talkWith || e.talking || (S.t -= dt) > 0) return;   // (a word, a gesture or a talk first, the tool kept in the hand: social.js, neighbors.js, hamletfolk.js)
    const W = S.way;
    if (S.n <= 0) { S.t = rnd(W.rest, Math.random()); this.pick(S); return; }
    S.n--;
    S.tool.swing = ++SW;
    const d = S.tool.swingDur;
    S.t = Math.max(d, W.beat || d) + Math.random() * 0.08;
    S.hit = W.sound ? d * (HIT_K[W.kind] ?? 0.55) : -1;
  }
}
