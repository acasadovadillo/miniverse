// The harvest festival's dressing (PENDIENTES.md #15, festivals.js): where it goes, round the plaza and about the village,
// while the harvest lasts. Every bit of it is a piece anyone can build too (items.js HARVEST_ITEMS: straw bales, heaps of
// pumpkins, maize sheaves, garland posts, a harvest cart, apple baskets, and a signpost; three/places3d.js draws them,
// three/harvest3d.js puts them up). Nothing goes on a tile with something of a player's (or a plan of theirs), on the path or
// where the neighbours walk, in the player's plot, on the ring of the night's show nor against what stands in the plaza; when
// what is built round about changes, it is laid out again (the next time it is asked). And the pumpkin contest of the evening
// at its table (HarvestContest, run by shows.js): the biggest pumpkin you grew against the neighbours', for a prize.
// Drawing and a local prize only: nothing of it is saved in the world nor sent. ?harvestdeco=0: none of it
import { WALK_NODES, PLAZA, FOUNTAIN, STALL, NILO, BOARD, HOUSES, TAVERN, houseStands, doorOf, hasBuilding, siteOf, townDigWhy, getVillage, inPlot, PUMP, SIGN, LAMP, MAILBOX } from './world/village.js';
import { CHUNK } from './world/gen.js';
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { Profile } from './accounts.js';
import { apagada } from './opciones.js';
import { festivalForced } from './festivals.js';
import { dxOf } from './world/planet.js';
import { ihash } from './util.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

export const harvestOff = () => apagada('harvestdeco');
const TAU = Math.PI * 2;
// What the village says of a tile that may be dressed: free grass, the plaza, by the market, a neighbour's garden, the tavern's yard
const okWhy = w => w === '' || w === 'why.dig.plaza' || w === 'why.dig.market' || w.startsWith('why.dig.garden') || w === 'why.dig.tavern_yard';
const kOf = (x, y) => Math.hypot((x - PLAZA.x) / PLAZA.rx, (y - PLAZA.y) / PLAZA.ry);
const yawTo = (x, y, fx, fy) => Math.atan2(fx - x, fy - y);   // (the model's front, +z, towards f)

// ---------- what never changes while the village does not ----------
let fixed = null;
function staticPart(w) {
  const cols = (w?.village?.colliders || []).filter(c => !c.pond);
  const sig = JSON.stringify(getVillage()) + `#${cols.length}`;
  if (fixed?.sig === sig) return fixed;
  const [px, py] = WALK_NODES.plaza, sx = px, sy = py - 1.6;   // (the show's performer: shows.js; the crowd, south of it)
  const rects = [STALL, ...['market_a', 'market_b'].map(id => siteOf(id)?.rect).filter(Boolean)];
  const discs = [[BOARD.x, BOARD.y, 1], ...[SIGN, LAMP, MAILBOX].map(o => [o.x, o.y, 0.8]), [NILO.x, NILO.y, 1.4], [PUMP.x + 0.5, PUMP.y + 0.5, 1.2]];
  if (hasBuilding('fountain')) discs.push([FOUNTAIN.x, FOUNTAIN.y, 2.1]);
  // (and every other thing the village stands about, as its colliders say: the tavern's sign, the law office's and the
  // clinic's, Bruno's anvil, the garden's trees...)
  for (const c of cols) if (c.r !== undefined) discs.push([c.x, c.y, c.r + 0.5]);
  const clear = (x, y) => {
    const d = Math.hypot(x - sx, y - sy);
    if (d < 1.8 || (d < 4.8 && y > sy - 0.8)) return false;
    for (const [cx, cy, r] of discs) if (Math.hypot(x - cx, y - cy) < r) return false;
    for (const R of rects) if (x > R.x0 - 0.4 && x < R.x1 + 0.4 && y > R.y0 - 0.4 && y < R.y1 + 0.4) return false;
    return true;
  };
  const ok = new Map(), tileOk = (tx, ty) => {
    const k = `${tx},${ty}`;
    if (!ok.has(k)) ok.set(k, !inPlot(tx, ty) && okWhy(townDigWhy(tx, ty)) && clear(tx + 0.5, ty + 0.5));
    return ok.get(k);
  };
  // (the tiles round the plaza, by how far out they are)
  const ring = [];
  for (let ty = Math.floor(PLAZA.y - PLAZA.ry * 1.9); ty <= Math.ceil(PLAZA.y + PLAZA.ry * 1.9); ty++) for (let tx = Math.floor(PLAZA.x - PLAZA.rx * 1.9); tx <= Math.ceil(PLAZA.x + PLAZA.rx * 1.9); tx++) {
    const k = kOf(tx + 0.5, ty + 0.5);
    if (k <= 1.8 && tileOk(tx, ty)) ring.push({ tx, ty, x: tx + 0.5, y: ty + 0.5, k, a: Math.atan2(ty + 0.5 - PLAZA.y, tx + 0.5 - PLAZA.x) });
  }
  // (by the neighbours' doors and the tavern's: a tile at each side, in the row of the door or the next, off their path)
  const doors = [];
  for (const h of Object.values(HOUSES)) if (houseStands(h)) { const D = doorOf(h); doors.push([D.x, D.y]); }
  if (WALK_NODES.tavern_door) doors.push([WALK_NODES.tavern_door[0], Math.max(TAVERN.y1 + 0.5, WALK_NODES.tavern_door[1] - 0.4)]);
  const doorSpots = [];
  for (const [x, y] of doors) for (const s of [-1, 1]) {
    const at = [[1.6, 0], [2.6, 0], [1.6, 1], [2.6, 1]].map(([dx, dy]) => [Math.floor(x + s * dx), Math.floor(y + dy)]).find(([tx, ty]) => tileOk(tx, ty));
    if (at) doorSpots.push({ tx: at[0], ty: at[1], x: at[0] + 0.5, y: at[1] + 0.5, side: s });
  }
  // (at both ends of each stall: Rosa's and the market's)
  const stallSpots = [];
  for (const R of rects) for (const [tx, s] of [[R.x0 - 1, 1], [R.x1, -1]]) {
    const ty = R.y0;
    if (tileOk(tx, ty)) stallSpots.push({ tx, ty, x: tx + 0.5 + s * 0.12, y: ty + 0.5, yaw: s * Math.PI / 2 });
  }
  // (what a swag hung high may not pass through: a house's, the tavern's or another village building's tiles, or a tall thing
  // of the village's)
  const poles = cols.filter(c => c.r !== undefined).map(c => [c.x, c.y, c.r + 0.3]);
  const HIGH = ['why.dig.tavern', 'why.dig.chapel', 'why.dig.law_office', 'why.dig.clinic', 'why.dig.bakery', 'why.dig.pharmacy', 'why.dig.notary', 'why.dig.mill', 'why.dig.coach_stop'];
  const overOk = (x, y) => { const why = townDigWhy(Math.floor(x), Math.floor(y)); return !why.startsWith('why.dig.house') && !HIGH.includes(why) && poles.every(([cx, cy, r]) => Math.hypot(x - cx, y - cy) >= r); };
  fixed = { sig, ring, doorSpots, stallSpots, tileOk, overOk, stage: [sx, sy] };
  return fixed;
}

// ---------- what the players have built ----------
// Is there anything of a player's on the tile, or of the world's (the village's pieces), or a plan drawn?
function busy(w, tx, ty) {
  const k = `${tx},${ty}`, d = w.delta?.(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
  if (w.builtAt?.(d, k) || d?.crops?.[k] || d?.trees?.[k] || d?.lvl?.[k] !== undefined || w.at?.('placed', tx, ty) || w.at?.('floor', tx, ty) || w.at?.('roof', tx, ty) || w.footAt?.(tx, ty)) return true;
  const P = d?.plan;
  return !!(P && (P[`placed:${k}`] || P[`floor:${k}`] || P[`roof:${k}`]));
}

// The same clearance for other festive things (fair.js, the travelling fair's booths): tileOk(tx, ty), a tile that may be
// dressed (village land off the path and the neighbours' walks, clear of every village collider and of the show's ring);
// overOk(x, y), nothing tall (a house, the tavern, a lamp, a sign) at that point; busy(tx, ty), something of anybody's on it
export function dressClearance(w) {
  const S = staticPart(w);
  return { tileOk: S.tileOk, overOk: S.overOk, busy: (tx, ty) => busy(w, tx, ty) };
}

// ---------- the layout ----------
let laid = null, laidN = 0;
// What goes where now: { items: [{ name, x, y, yaw, up }], posts: [[x, y]], swags: [[i, j]], table: { x, y } | null }. Cached:
// laid out again only when the village or the tiles it looks at change
export function harvestLayout(w) {
  const S = staticPart(w), all = [...S.ring, ...S.doorSpots, ...S.stallSpots];
  let sig = S.sig + '|';
  for (const c of all) sig += busy(w, c.tx, c.ty) ? '1' : '0';
  // (and the tiles under the swags and beside the cart, which may lie outside those: as they were when it was laid out)
  if (laid?.base === sig && laid.under.every(([tx, ty, b]) => busy(w, tx, ty) === b)) return laid;
  const under = new Map(), busyUnder = (tx, ty) => { const k = `${tx},${ty}`; if (!under.has(k)) under.set(k, [tx, ty, busy(w, tx, ty)]); return under.get(k)[2]; };
  const free = c => !busy(w, c.tx, c.ty), taken = new Set(), K = (tx, ty) => `${tx},${ty}`;
  const items = [], posts = [], swags = [], centres = [];
  const put = (name, x, y, yaw, up = 0) => items.push({ name, x, y, yaw, up });
  const usable = (tx, ty) => S.tileOk(tx, ty) && !taken.has(K(tx, ty)) && !busy(w, tx, ty);
  const far = (x, y, r) => centres.every(([cx, cy, cr]) => Math.hypot(x - cx, y - cy) >= r + cr);
  const ring = S.ring.filter(free);
  // (the harvest cart: its tile and the one in front, side on to the plaza, on its rim; its wheels stand out over the tiles
  // at its sides, so those must be free too)
  const F = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const sidesOf = (tx, ty, r) => { const [dx, dy] = F[r]; return [[tx - dy, ty + dx], [tx + dy, ty - dx], [tx + dx - dy, ty + dy + dx], [tx + dx + dy, ty + dy - dx]]; };
  const cartOk = (c, r) => usable(c.tx + F[r][0], c.ty + F[r][1]) && sidesOf(c.tx, c.ty, r).every(([tx, ty]) => S.tileOk(tx, ty) && !taken.has(K(tx, ty)) && !busyUnder(tx, ty));
  for (const c of [...ring].sort((a, b) => Math.abs(a.k - 1.15) - Math.abs(b.k - 1.15))) {
    if (c.k < 0.75 || c.k > 1.6 || !usable(c.tx, c.ty)) continue;
    const rx = Math.cos(c.a), ry = Math.sin(c.a), rot = [0, 1, 2, 3].sort((p, q) => Math.abs(F[p][0] * rx + F[p][1] * ry) - Math.abs(F[q][0] * rx + F[q][1] * ry)).find(r => cartOk(c, r));
    if (rot === undefined) continue;
    const fx = c.tx + F[rot][0], fy = c.ty + F[rot][1];
    taken.add(K(c.tx, c.ty)); taken.add(K(fx, fy));
    for (const [tx, ty] of sidesOf(c.tx, c.ty, rot)) taken.add(K(tx, ty));
    put('harvest_cart', c.x, c.y, rot * Math.PI / 2);
    centres.push([(c.x + fx + 0.5) / 2, (c.y + fy + 0.5) / 2, 1.4]);
    break;
  }
  // (the contest table: three bales in a row, a heap of pumpkins on the middle one and apples at the ends, and a signpost;
  // as near the show as it can be)
  let table = null;
  const [sx, sy] = S.stage;
  for (const c of [...ring].sort((a, b) => Math.hypot(a.x - sx, a.y - sy) - Math.hypot(b.x - sx, b.y - sy))) {
    if (c.k > 1.4) continue;
    const row = [[1, 0], [0, 1]].find(([dx, dy]) => [-1, 0, 1, 2].every(i => usable(c.tx + dx * i, c.ty + dy * i)));
    if (!row) continue;
    const [dx, dy] = row, along = dx ? 0 : Math.PI / 2, face = yawTo(c.x, c.y, sx, sy);
    for (const i of [-1, 0, 1]) { const x = c.x + dx * i, y = c.y + dy * i; put('straw_bale', x, y, along); put(i ? 'apple_basket' : 'pumpkin_pile:bare', x, y, face, 0.42); }
    for (const i of [-1, 0, 1, 2]) taken.add(K(c.tx + dx * i, c.ty + dy * i));
    put('signpost', c.x + dx * 2, c.y + dy * 2, face);
    table = { x: c.x, y: c.y };
    centres.push([c.x + dx * 0.5, c.y + dy * 0.5, 2]);
    break;
  }
  // (the garland posts: up to six round the rim, about evenly, and the swags between neighbours not too far apart)
  const rim = ring.filter(c => c.k >= 0.95 && c.k <= 1.5);
  for (let i = 0; i < 6; i++) {
    const want = -Math.PI + (i + 0.5) * TAU / 6, gap = c => Math.abs(Math.atan2(Math.sin(c.a - want), Math.cos(c.a - want)));
    const c = rim.filter(q => gap(q) < 0.45 && usable(q.tx, q.ty) && far(q.x, q.y, 0.6)).sort((p, q) => gap(p) - gap(q))[0];
    if (!c) continue;
    taken.add(K(c.tx, c.ty)); posts.push([c.x, c.y, c.a]); centres.push([c.x, c.y, 0.6]);
    put('harvest_garland:post', c.x, c.y, yawTo(c.x, c.y, PLAZA.x, PLAZA.y));
  }
  posts.sort((p, q) => p[2] - q[2]);
  // (a swag only where nothing stands under it: no piece of anybody's, no house nor tavern, no lamp nor sign; looked at every
  // half metre along it)
  const clearUnder = ([x0, y0], [x1, y1]) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.5));
    for (let s = 1; s < n; s++) {
      const x = x0 + (x1 - x0) * s / n, y = y0 + (y1 - y0) * s / n, tx = Math.floor(x), ty = Math.floor(y);
      if (busyUnder(tx, ty) || !S.overOk(x, y)) return false;
    }
    return true;
  };
  for (let i = 0; i < posts.length && posts.length > 1; i++) {
    const j = (i + 1) % posts.length;
    if (j === i || (posts.length === 2 && i === 1)) continue;
    if (Math.hypot(posts[j][0] - posts[i][0], posts[j][1] - posts[i][1]) <= 11 && clearUnder(posts[i], posts[j])) swags.push([i, j]);
  }
  // (the rest: groups round the plaza, every so far, facing it)
  const KINDS = ['pumpkins', 'bales', 'sheaf', 'stack', 'pumpkins', 'sheaf'];
  let n = 0;
  for (const c of [...ring].sort((a, b) => a.a - b.a)) {
    if (n >= 14) break;
    if (c.k < 0.7 || c.k > 1.65 || !usable(c.tx, c.ty) || !far(c.x, c.y, 1.1)) continue;
    const kind = KINDS[n++ % KINDS.length], face = yawTo(c.x, c.y, PLAZA.x, PLAZA.y);
    if (kind === 'pumpkins') put('pumpkin_pile', c.x, c.y, face);
    else if (kind === 'sheaf') put('corn_sheaf', c.x, c.y, face);
    else if (kind === 'bales') { put('straw_bale', c.x, c.y, face + Math.PI / 2); put('pumpkin_pile:bare', c.x, c.y, face, 0.42); }
    else { put('straw_bale', c.x, c.y, face + Math.PI / 2); put('straw_bale', c.x, c.y, face, 0.42); }
    taken.add(K(c.tx, c.ty)); centres.push([c.x, c.y, 1.1]);
  }
  // (by the doors: a heap of pumpkins at one side, a sheaf at the other, facing out of the house)
  for (const c of S.doorSpots) if (!busy(w, c.tx, c.ty) && !taken.has(K(c.tx, c.ty))) {
    taken.add(K(c.tx, c.ty));
    put(c.side < 0 ? 'pumpkin_pile' : 'corn_sheaf', c.x, c.y, 0);
  }
  // (and a basket of apples at each end of the stalls)
  for (const c of S.stallSpots) if (!busy(w, c.tx, c.ty) && !taken.has(K(c.tx, c.ty))) { taken.add(K(c.tx, c.ty)); put('apple_basket', c.x, c.y, c.yaw); }
  const U = [...under.values()];
  // (base: what the cache compares; sig, what three/harvest3d.js does: new on every new layout)
  laid = { base: sig, sig: `${sig}#${++laidN}`, under: U, items, posts: posts.map(([x, y]) => [x, y]), swags, table };
  return laid;
}

// The tiles it takes, for what is put up besides it (fair.js, the fair's booths): a Set of 'x,y', of every piece, of the cart with
// what its wheels stand over and of what is under the swags. The same one until it is laid out again
const tilesOf = { sig: '', set: null };
export function harvestTiles(w) {
  const L = harvestLayout(w);
  if (tilesOf.set && tilesOf.sig === L.sig) return tilesOf.set;
  const T = new Set(), add = (x, y) => T.add(`${Math.floor(x)},${Math.floor(y)}`);
  for (const it of L.items) {
    add(it.x, it.y);
    if (it.name !== 'harvest_cart') continue;
    const dx = Math.round(Math.sin(it.yaw)), dy = Math.round(Math.cos(it.yaw));
    for (const f of [0, 1]) for (const s of [-1, 0, 1]) add(it.x + dx * f + dy * s, it.y + dy * f - dx * s);
  }
  for (const [i, j] of L.swags) {
    const [x0, y0] = L.posts[i], [x1, y1] = L.posts[j], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.25);
    for (let s = 0; s <= n; s++) { const x = x0 + (x1 - x0) * s / n, y = y0 + (y1 - y0) * s / n; for (const a of [-0.2, 0.2]) for (const b of [-0.2, 0.2]) add(x + a, y + b); }
  }
  tilesOf.sig = L.sig;
  return (tilesOf.set = T);
}

// ---------- the pumpkin contest ----------
// On a harvest day, from 18:00 to the dance at 21:00 (village time), the table of the contest in the plaza: come to it with a
// pumpkin you grew in the bag and the judges weigh your best (the more you bring, the likelier a big one) against Rosa's,
// Paco's and Bruno's. First, second and third take a prize. Once a village day each (kept in this browser), local only
export const CONTEST = { FROM: 18, TO: 21, NEAR: 3.2, RIVALS: ['rosa', 'paco', 'bruno'], PRIZES: [20000, 6000, 2500] };
const KEY = 'pueblo-brotes:harvest-contest', HOUR = 36e5, DAY = 864e5;
const seedOf = s => { let h = 7; for (const ch of String(s || 'me')) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0; return h; };
// The weight of a pumpkin, kg: a rival's (by the day), or the best of n of yours
export const rivalKg = (day, i) => Math.round((7 + 6.5 * ihash(day, i, 9151) ** 1.3) * 10) / 10;
export function yourKg(day, n, who = Profile.id) {
  let best = 0;
  for (let i = 0; i < Math.min(8, Math.max(0, n)); i++) best = Math.max(best, 4 + 10.5 * ihash(day, i + 11, seedOf(who)) ** 1.15);
  return Math.round(best * 10) / 10;
}
export class HarvestContest {
  constructor() { this.told = -1; this.hint = -1; this.key = null; this.done = -1; }
  // (shows.js, every 2 s on a harvest day, in the world): ms, village time
  update(g, ms) {
    if (harvestOff() || !g.world) return;
    const p = g.player, day = Math.floor(ms / DAY), h = (ms - day * DAY) / HOUR;
    if (!p || h < CONTEST.FROM - 1 || h >= CONTEST.TO) return;
    if (Math.hypot(dxOf(PLAZA.x, p.x), p.y - PLAZA.y) > 70) return;   // (far from the village: not even laid out)
    // (the day it was played, by account and world: another game in this browser has its own contest)
    const key = `${KEY}:${Profile.id || 'me'}:${g.world.seed ?? ''}`;
    if (this.key !== key) { this.key = key; try { this.done = +(globalThis.localStorage?.getItem(key)) || -1; } catch { this.done = -1; } }
    const T = harvestLayout(g.world).table;
    if (!T) return;
    const d = Math.hypot(p.x - T.x, p.y - T.y);
    // (said once, an hour before, to who is round the plaza)
    if (this.told !== day && d < 60) { this.told = day; hud.feed?.push?.({ kind: 'world', key: 'harvest_contest', text: t('harvest.contest.tonight') }); }
    if (h < CONTEST.FROM || d > CONTEST.NEAR || this.done === day) return;
    const n = g.inv?.count?.('calabaza') || 0;
    if (!n) { if (this.hint !== day) { this.hint = day; hud.feed?.push?.({ kind: 'world', key: 'harvest_contest', text: t('harvest.contest.bring') }); } return; }
    this.done = day;
    const trial = festivalForced();   // (a festival forced with ?fiesta or the console: a look, weighed but no prize)
    if (!trial) try { globalThis.localStorage?.setItem(this.key, String(day)); } catch {}
    const mine = yourKg(day, n), rivals = CONTEST.RIVALS.map((id, i) => ({ id, kg: rivalKg(day, i) })).sort((a, b) => b.kg - a.kg);
    const place = 1 + rivals.filter(r => r.kg > mine).length, prize = CONTEST.PRIZES[place - 1] || 0, top = rivals[0], who = PEOPLE[top.id]?.name || top.id;
    if (prize && !trial) g.addMoney?.(prize);
    const text = place === 1 ? t('harvest.contest.win', { kg: mine, coins: prize }) : prize ? t(`harvest.contest.place${place}`, { kg: mine, coins: prize, who, top: top.kg }) : t('harvest.contest.lose', { kg: mine, who, top: top.kg });
    hud.feed?.push?.({ kind: 'world', key: 'harvest_contest_result', text: trial ? `${text} ${t('harvest.contest.trial')}` : text });
    // (the neighbours round the table cheer the winner)
    const N = g.neighbors;
    for (const q of N?.people || []) if (Math.hypot((q.entity || q).x - T.x, (q.entity || q).y - T.y) < 12 && Math.random() < 0.6) N.gesture?.(q.id, q.entity || q, 'cheer');
  }
}
