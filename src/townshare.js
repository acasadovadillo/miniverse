// The cars and the people of a town, the same for all who play (the user, 2026-12-28: «with two players we have to see the same cars and
// NPCs»). Each one is moved by one game, whoever's streets it came out in (traffic.js, passers.js), which tells the others near where it is
// five times a second ({ t: 'tn' }); in the other games it is a ghost (far: the connection of who moves it), in the very same lists, drawn
// between one message and the next (interp.js), and everything there takes it into account: they stop for it, walk round it, run into it.
// Whoever does something to one (a blow, a talk, a car that comes at it) takes it over: it is their game's from then on, with a higher
// ver, and the one that had it lets it go on hearing so. Nothing else is asked nor answered: two that take the same one at once settle it
// by ver and then by the lower connection. When a player leaves, or goes indoors, whoever is still near takes theirs over.
// How many there are is counted together, by the lowest graphics of those near, so the one on Low is not left with more than it can draw.
// The traffic lights go by the clock of the lowest connection near. A game from before ignores the message: it sees its own, as ever.
import { Track } from './interp.js';
import { clock, setClock } from './world/streetnet.js';
import { Profile } from './accounts.js';
import { tList } from './i18n.js';

const EVERY = 0.2, FULL = 2, STALE = 5;   // s: between two messages, between two that list them all, and without any before theirs are taken over
const NEAR = 420, SEE = 230, MOST = 110;  // m: a player this near is told; which ones, by how near them; the most taken from one player
const LEVELS = ['performance', 'balanced', 'quality'], SPLIT = 2 ** 20;
const BASE = Math.floor(Math.random() * 2 ** 30);
let made = 0;
export const newId = () => BASE * SPLIT + ++made;   // (never the same in two games)
export const track = () => new Track({ DELAY: 230, EXTRA: 300, VMAX: 26, STEP: 200, GAP: 500 });
const int = Number.isInteger, num = Number.isFinite;

export class TownShare {
  constructor(game) { this.game = game; this.near = []; this.peers = new Map(); this.sent = new Map(); this.ev = {}; this.t = 0; this.fullT = 0; this.bytes = 0; }
  reset() { this.near.length = 0; this.peers.clear(); this.sent.clear(); this.ev = {}; }
  get me() { return this.game.live?.net?.me ?? 0; }

  update(dt) {
    const g = this.game, L = g.live, p = g.player, N = this.near, T = g.traffic, W = g.passers;
    const had = N.map(q => q.conn); N.length = 0;
    if (L?.joined && !Profile.server && p) for (const [conn, q] of L.peers) if (q.playing && !q.server && q.sc === 'world' && q.entity && Math.hypot(q.entity.x - p.x, q.entity.y - p.y) < NEAR) N.push({ conn, x: q.entity.x, y: q.entity.y });
    // (somebody gone, or silent: theirs are looked after here)
    for (const [conn, S] of this.peers) if (!N.some(q => q.conn === conn) || g.time - S.at > STALE) { this.peers.delete(conn); this.orphans(conn, 3); }
    if (!N.length || !(T?.on || W?.on)) { if (this.sent.size) this.sent.clear(); this.ev = {}; return; }
    if (N.some(q => !had.includes(q.conn))) this.t = this.fullT = 0;
    this.fullT -= dt;
    if ((this.t -= dt) <= 0) { this.t = EVERY; this.send(); }
  }
  // Is somebody else by there, who would see it come or go?
  watched(x, y, r = 90) { for (const q of this.near) if (Math.hypot(q.x - x, q.y - y) < r) return true; return false; }
  // The graphics to count by: the lowest of those near
  least(level) { let i = Math.max(0, LEVELS.indexOf(level)); for (const S of this.peers.values()) if (S.q < i) i = S.q; return LEVELS[i]; }
  // Who has it now: does the word of that connection win over what is known here? (o: a car or somebody on foot)
  wins(o, conn, ver) { const by = o.far ?? this.me; return conn === o.far ? ver >= o.ver : ver > (o.ver || 0) || (ver === (o.ver || 0) && conn < by); }
  hurry() { this.t = 0; }
  // Something that happens once: al an alarm, sy something said, em a gesture
  tell(k, e) { if (this.near.length) { (this.ev[k] ||= []).push(e); this.hurry(); } }

  // ---------- telling ----------
  send() {
    const g = this.game, p = g.player, T = g.traffic, W = g.passers, ox = Math.round(p.x), oy = Math.round(p.y), full = this.fullT <= 0, now = new Set();
    if (full) this.fullT = FULL;
    const id = i => (Math.floor(i / SPLIT) === BASE ? i % SPLIT : i), X = x => Math.round((x - ox) * 20), Y = y => Math.round((y - oy) * 20);
    const pack = (list, of) => {
      const out = [];
      for (const o of list) {
        if (o.far || o.lost || o.seat || !this.watched(o.x, o.y, SEE)) continue;
        const e = of(o), key = `${o.x.toFixed(2)},${o.y.toFixed(2)},${JSON.stringify(e)}`; now.add(o.id);
        if (!full && this.sent.get(o.id) === key) continue;
        this.sent.set(o.id, key); out.push([id(o.id), o.ver || 0, X(o.x), Y(o.y), ...e]);
      }
      return out;
    };
    const c = pack(T?.cars || [], o => T.told(o)), w = pack(W?.list || [], o => W.told(o));
    // (those that are no more: said at once, or they would stand there till the next full list. Not those another game has taken)
    const gone = []; for (const k of this.sent.keys()) if (!now.has(k)) { this.sent.delete(k); if (!T?.cars.some(o => o.id === k && o.far != null) && !W?.byId(k)) gone.push(id(k)); }
    const m = { t: 'tn', b: BASE, o: [ox, oy], ts: Math.round(performance.now()), q: LEVELS.indexOf(W?.mine() ?? T.mine()), cl: Math.round(clock() * 100) / 100, c, w, ...this.ev };
    if (gone.length) m.x = gone;
    if (full) m.f = (T?.on ? 1 : 0) | (W?.on ? 2 : 0);
    this.ev = {}; this.out(m);
  }
  out(m) { this.game.live?.net?.send(m); }
  // One's own are let go of, all of them (indoors, a jump far away): 1 the cars, 2 the people
  left(kind) { if (this.near.length && this.game.live?.joined) this.out({ t: 'tn', by: kind }); }

  // ---------- being told ----------
  heard(conn, peer, m) {
    const g = this.game, T = g.traffic, W = g.passers;
    if (Profile.server || !g.player || !m) return;
    if (m.by) { this.orphans(conn, m.by & 3); return; }
    if (!Array.isArray(m.o) || !num(m.o[0]) || !num(m.o[1]) || !int(m.b) || m.b < 0 || m.b >= 2 ** 30) return;
    const S = this.peers.get(conn) || {}; S.at = g.time; S.q = int(m.q) && m.q >= 0 && m.q < 3 ? m.q : 1; this.peers.set(conn, S);
    // (the lights: by the clock of the lowest connection)
    let low = this.me; for (const c of this.peers.keys()) low = Math.min(low, c);
    if (low === conn && num(m.cl) && Math.abs(m.cl - clock()) > 0.4) setClock(m.cl);
    const at = performance.now(), ts = num(m.ts) ? m.ts : undefined;
    const take = (H, list, bit) => {
      if (!H?.on || !Array.isArray(list)) return;
      const ids = new Set();
      for (const e of list.slice(0, MOST)) {
        if (!Array.isArray(e) || !int(e[0]) || e[0] < 0 || !int(e[1]) || !num(e[2]) || !num(e[3])) continue;
        const id = e[0] < SPLIT ? m.b * SPLIT + e[0] : e[0]; ids.add(id);
        H.told_(conn, id, e[1], m.o[0] + e[2] / 20, m.o[1] + e[3] / 20, e.slice(4), at, ts);
      }
      if (m.f & bit) H.only(conn, ids);
    };
    take(T, m.c, 1); take(W, m.w, 2);
    if (Array.isArray(m.x)) { const ids = new Set(m.x.slice(0, 200).filter(int).map(i => (i < SPLIT ? m.b * SPLIT + i : i))); T?.gone(conn, ids); W?.gone(conn, ids); }
    if (!W?.on) return;
    for (const a of Array.isArray(m.al) ? m.al.slice(0, 6) : []) if (Array.isArray(a) && a.every(num)) W.alarm(a[0], a[1], Math.min(60, a[2]), null, a[3] > 1 ? 2 : 1, true);
    for (const a of Array.isArray(m.sy) ? m.sy.slice(0, 6) : []) if (Array.isArray(a) && typeof a[1] === 'string' && /^passer\.[a-z.]{1,24}$/.test(a[1]) && int(a[2]) && a[2] >= 0) { const e = W.byId(a[0])?.e, l = e && tList(a[1]); if (l?.length && !e.down) g.social?.say(e, l[a[2] % l.length], { name: e.name }); }
    for (const a of Array.isArray(m.em) ? m.em.slice(0, 12) : []) if (Array.isArray(a) && ['punch', 'hook', 'stagger', 'cross', 'windup', 'pound', 'flinch', 'kick'].includes(a[1])) { const e = W.byId(a[0])?.e; if (e) { g.social?.emote(e, a[1], { local: true }); if ((a[2] === 0 || a[2] === 1) && e.emote) e.emote.arm = a[2]; } }
  }
  orphans(conn, kinds) { if (kinds & 1) this.game.traffic?.orphans(conn); if (kinds & 2) this.game.passers?.orphans(conn); }
}
