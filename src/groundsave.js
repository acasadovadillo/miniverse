// What lies on the ground, saved with the world (Phase 0 of the expansion, ROADMAP.md: «Objetos 🟡 … falta guardar los objetos
// sueltos del suelo»). Until now the drops of gather.js lived only in memory: a restart of the world server, or of a game played
// alone, lost them. Now the save has groundDrops, a list, and the drops come back from it (gather.js reset).
//
// Only the world's ground: a cave is each player's (it goes in their own save, and its drops with it as before: nothing). In a
// shared world it is one of SHARED (livesync.js), so it goes in the world's blob (live.js worldOf), to whoever comes in (enter)
// and never in a guest's own save (guestSave puts back their own). A game from before ignores it (it keeps it as it is, as all
// that it does not know: unknownShared).
//
// So that the blob does not grow for ever: at most KEPT, the newest, and each one KEEP_MS after it fell, in real time (as the
// carcasses go by real days, carry.js): a world closed for a few days finds its ground clean. Whoever decides the world (alone,
// the host or the world server) takes away the ones past it, telling the others (live.js taken), as if somebody had picked
// them up. The newest go first if there are too many: the ones left out are still on the ground until the next restart.
//
// Each one keeps its network id (nid), so that taking it after a restart, or from a game that came in later, is the same drop
// for everybody (live.js grab and take). One that had none (thrown alone, before playing together) gets one here.
//
// ROADMAP FASE 3 «Soltar cosas que se queden guardadas en el mundo» (switch guardarsuelo; ?guardarsuelo=0: all as above):
//   - What is dropped stays for many days (KEEP_DAYS, real time), not two, and up to KEPT_MORE in the whole world, but at most
//     CELL_MOST piles in each CELL × CELL m area: past it, the oldest of that area go (when this game decides the world).
//   - Things of the same kind lying together (within PILE m, settled for SETTLED s) become one pile, a drop with its count,
//     when the world is saved: a pocketful thrown with Q is one pile, not fifty. Playing together, the host makes the pile and
//     tells everybody (live.js dropped and taken), as a new drop in place of the old ones.
//   - Food keeps its day on the ground (stamped when it falls: dated), so it goes off there as anywhere (catch.js), and once
//     rotten for ROT_GONE more days it has rotted away (or the animals had it): it goes. A trophy never rots.
//   - What you drop on dying in the world stays as well (combat.js dropAll: no ttl); in a cave it still goes after a while.
import { apagada } from './opciones.js';
import { perishes, stateOf, ageOf, rotDays, hooks } from './catch.js';
import { DROP_PHYS_ON, adopt, restRel, disturb } from './dropphysics.js';

export const DROPS_SAVE_ON = !apagada('drops');   // (?drops=0: nothing saved nor brought back, as before)
export const GROUND_KEEPS = DROPS_SAVE_ON && !apagada('guardarsuelo');
const KEEP_DAYS = 30, KEPT_MORE = 1200;            // real days a drop is kept with guardarsuelo; drops in the save at most
export const KEPT = GROUND_KEEPS ? KEPT_MORE : 400; // drops kept in the save at most (the newest)
export const KEEP_MS = (GROUND_KEEPS ? KEEP_DAYS * 24 : 48) * 3600 * 1000;   // ms (real time) a drop is kept after it fell
const CELL = 16, CELL_MOST = 64;                   // m side of an area; piles kept in one at most
const PILE = 1.5, SETTLED = 20, ROT_GONE = 3;      // m apart two drops join in a pile; s on the ground before; days rotten before it goes
const MOST = 9999, ID_MOST = 64, NID_MOST = 80;
const r2 = v => Math.round(v * 100) / 100;
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
let nidN = 0;
const newNid = () => `g:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 6)}:${++nidN}`;
// Does this game decide the world (alone, the host, the world server)? Then it clears what is too old
const decides = g => !g.live?.joined || g.live.role === 'host';

// The list for the save: the world's drops, newest first, at most KEPT, without the ones past KEEP_MS (cleared here when
// this game decides) or past their own ttl (what is dropped on dying: the time it has left goes with it)
export function dropsToSave(g, now = Date.now()) {
  if (!DROPS_SAVE_ON || !g.world) return undefined;
  const list = g.gather.drops, keep = [], mine = decides(g);
  if (GROUND_KEEPS && mine) tidy(g, list, now);
  for (let i = list.length - 1; i >= 0; i--) {
    const d = list[i];
    if (d.scene !== g.world) continue;
    d.at ??= now;   // (first seen by a save: one from the network, a fish tossed… within a save's time of when it fell)
    if (d.ttl && d.t >= d.ttl) continue;
    if (now - d.at > KEEP_MS) { if (mine) { list.splice(i, 1); g.live?.taken(d); } continue; }
    keep.push(d);
  }
  keep.sort((a, b) => b.at - a.at);
  if (GROUND_KEEPS) capAreas(g, list, keep, mine);
  return keep.slice(0, KEPT).map(d => {
    d.nid ??= newNid();
    const n = d.count > 1 ? Math.min(MOST, d.count | 0) : 0, o = { id: d.id, x: r2(d.x), y: r2(d.y), at: d.at, nid: d.nid };
    if (n > 1) o.n = n;
    if (isMap(d.extra)) o.extra = d.extra;
    const h = restRel(d);   // (soltarfisica: at rest up on something, or floating: that high over the ground)
    if (h) o.h = h;
    if (d.ttl) o.ttl = Math.max(1, Math.round(d.ttl - Math.max(0, d.t)));
    return o;
  });
}

// The drops of a save, as gather.js has them: lying still on the ground, ready to be picked up (t past the wait), without the
// ones past KEEP_MS. Whatever does not look like one is left out. The ball is no longer the dog's (back: anybody takes it)
export function dropsFromSave(g, list, now = Date.now()) {
  if (!DROPS_SAVE_ON || !Array.isArray(list) || !g.world) return [];
  const out = [];
  for (const r of list.slice(0, KEPT)) {
    if (!isMap(r) || typeof r.id !== 'string' || !r.id || r.id.length > ID_MOST || !Number.isFinite(r.x) || !Number.isFinite(r.y)) continue;
    const at = Number.isFinite(r.at) && r.at <= now ? r.at : now;
    if (now - at > KEEP_MS) continue;
    const n = Number.isInteger(r.n) && r.n > 1 ? Math.min(MOST, r.n) : 0, ttl = Number.isFinite(r.ttl) && r.ttl > 0 ? Math.min(r.ttl, 3600) : 0;
    const d = { id: r.id, x: r.x, y: r.y, z: 0, vz: 0, t: 1, scene: g.world, at, back: true };
    if (n) d.count = n;
    if (isMap(r.extra)) d.extra = r.extra;
    if (ttl) d.ttl = ttl + 1;
    if (typeof r.nid === 'string' && r.nid && r.nid.length <= NID_MOST) d.nid = r.nid;
    if (DROP_PHYS_ON && Number.isFinite(r.h) && r.h > 0) adopt(d, Math.min(r.h, 60));
    out.push(d);
  }
  return out;
}

// (guardarsuelo) Food that falls without its day gets today's, so that it goes on going off where it lies
export function dated(d) {
  if (!GROUND_KEEPS || !perishes(d.id) || Number.isFinite(d.extra?.day)) return d;
  const today = hooks.today();
  if (today > 0) d.extra = { ...(isMap(d.extra) ? d.extra : null), day: today };   // (no clock yet: as it was)
  return d;
}
const cellOf = (x, y) => Math.floor(x / CELL) * 65536 + Math.floor(y / CELL);
const settled = d => !d.ttl && d.t >= SETTLED && !(d.z > 0) && !d.vz && !d.ph?.awake && d.id !== 'pelota' && d.ask === undefined;
// Rotten for ROT_GONE days or more (a trophy dries whole: never)
function rottedAway(d) {
  const e = d.extra;
  if (!perishes(d.id) || !Number.isFinite(e?.day) || e.tr || !(hooks.today() > 0)) return false;
  const s = { id: d.id, day: e.day };
  return stateOf(s) === 'rotten' && ageOf(s) >= rotDays(d.id) + ROT_GONE;
}
// (whoever decides the world, on saving it) What has rotted away goes, and the drops of the same kind lying together become
// one pile: a new drop with all of them, in place of the others (so that everybody playing together sees the same)
function tidy(g, list, now) {
  const cells = new Map(), gone = new Set(), piles = [];
  for (const d of list) {
    if (d.scene !== g.world || !settled(d)) continue;
    if (rottedAway(dated(d))) { gone.add(d); continue; }   // (one from an older save or game: its day starts today)
    const k = cellOf(d.x, d.y), sig = d.id + '|' + (d.extra ? JSON.stringify(d.extra) : ''), n = d.count || 1;
    let c = cells.get(k);
    if (!c) cells.set(k, c = []);
    const p = c.find(q => q.sig === sig && q.n + n <= MOST && Math.abs(q.d.x - d.x) <= PILE && Math.abs(q.d.y - d.y) <= PILE);
    if (p) { p.n += n; p.with.push(d); p.at = Math.max(p.at, d.at ?? now); } else c.push({ sig, d, n, with: [], at: d.at ?? now });
  }
  for (const c of cells.values()) for (const p of c) if (p.with.length) { gone.add(p.d); for (const d of p.with) gone.add(d); piles.push(p); }
  if (!gone.size) return;
  let w = 0;
  for (let r = 0; r < list.length; r++) { const d = list[r]; if (gone.has(d)) g.live?.taken(d); else list[w++] = d; }
  list.length = w;
  if (DROP_PHYS_ON) for (const d of gone) disturb(g, d);   // (what lay on one of them falls)
  for (const p of piles) {
    const o = p.d, d = { id: o.id, x: o.x, y: o.y, z: 0, vz: 0, t: SETTLED, scene: g.world, at: p.at, back: true, count: p.n };
    if (o.extra) d.extra = o.extra;
    if (o.ph) d.ph = o.ph;   // (soltarfisica: where the first one rests, on a table too)
    list.push(d); g.live?.dropped(d);
  }
}
// (guardarsuelo) At most CELL_MOST piles in each area, the newest (keep is newest first): the older ones are not saved, and
// whoever decides the world takes them away now, telling the others
function capAreas(g, list, keep, mine) {
  const per = new Map();
  let w = 0;
  for (const d of keep) {
    const k = cellOf(d.x, d.y), n = (per.get(k) || 0) + 1;
    per.set(k, n);
    if (n <= CELL_MOST) { keep[w++] = d; continue; }
    if (mine) { const i = list.indexOf(d); if (i >= 0) list.splice(i, 1); g.live?.taken(d); }
  }
  keep.length = w;
}
