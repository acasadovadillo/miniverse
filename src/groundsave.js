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
import { apagada } from './opciones.js';

export const DROPS_SAVE_ON = !apagada('drops');   // (?drops=0: nothing saved nor brought back, as before)
export const KEPT = 400;                           // drops kept in the save at most (the newest)
export const KEEP_MS = 48 * 3600 * 1000;           // ms (real time) a drop is kept after it fell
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
  for (let i = list.length - 1; i >= 0; i--) {
    const d = list[i];
    if (d.scene !== g.world) continue;
    d.at ??= now;   // (first seen by a save: one from the network, a fish tossed… within a save's time of when it fell)
    if (d.ttl && d.t >= d.ttl) continue;
    if (now - d.at > KEEP_MS) { if (mine) { list.splice(i, 1); g.live?.taken(d); } continue; }
    keep.push(d);
  }
  keep.sort((a, b) => b.at - a.at);
  return keep.slice(0, KEPT).map(d => {
    d.nid ??= newNid();
    const n = d.count > 1 ? Math.min(MOST, d.count | 0) : 0, o = { id: d.id, x: r2(d.x), y: r2(d.y), at: d.at, nid: d.nid };
    if (n > 1) o.n = n;
    if (isMap(d.extra)) o.extra = d.extra;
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
    out.push(d);
  }
  return out;
}
