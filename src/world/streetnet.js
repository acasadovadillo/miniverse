// The streets of the towns as a net one can go along (world/city.js gives them link by link, without saying what joins what): the links, the
// nodes where they meet, which way one drives along each, where cars are parked and where there are traffic lights. For the traffic
// (src/traffic.js) and the people walking (src/passers.js). Everything comes out of the plan alone, so it is the same for everybody.
// Pure: no DOM, no Three. Metres, tiles; y grows to the south, so the right of (ux, uy) is (-uy, ux).
//
//   linkOf(s)            the link of a street of city.js: { s, len, half, kind, c (metres along at each point), way }
//   nodeOf(L, end)       the node at its end 0 (where its points start) or 1: { x, y, L: [{ l, end, a (its angle going out), ux, uy }] by angle }
//   at(L, m, off, o)     the point m along it, off m to its right: o = { x, y, ux, uy }
//   lightOf(n)           its traffic light, or null; groupOf(n, q) and lampOf(n, group, now) what it shows
//   postsIn(cx, cy)      the traffic light posts in a chunk
//   nodesNear(x, y, r), linksNear(x, y, r)
import { streetsIn, onLand, wayOf, parkOf, STREET, FOOT, ROAD, TRACK } from './city.js';
import { inBounds } from './village.js';
import { isAway } from './sheets.js';

const nodes = new Map(), MANY = 5000;
onLand(() => { nodes.clear(); posts.clear(); });
const keyOf = (x, y) => `${Math.round(x * 10)},${Math.round(y * 10)}`;

export function linkOf(s) {
  if (s.link) return s.link;
  const p = s.pts, n = p.length / 2, c = new Float64Array(n);
  for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
  // (shut: the traffic does not go through the village of one's own)
  let shut = false; for (let i = 0; i < n && !shut; i++) shut = inBounds(p[i * 2], p[i * 2 + 1]);
  return (s.link = { s, len: c[n - 1], half: s.half, kind: s.kind, c, way: wayOf(s), park: parkOf(s), shut, nodes: [null, null], zebraOn: [-9, -9], zebraWait: [-9, -9], path: [undefined, undefined] });
}

// ---------- along a link ----------
function mid(L, m, o) {
  const p = L.s.pts, c = L.c, n = c.length; m = Math.max(0, Math.min(L.len, m));
  let i = 1; while (i < n - 1 && c[i] < m) i++;
  const t = (m - c[i - 1]) / ((c[i] - c[i - 1]) || 1);
  o.x = p[i * 2 - 2] + (p[i * 2] - p[i * 2 - 2]) * t; o.y = p[i * 2 - 1] + (p[i * 2 + 1] - p[i * 2 - 1]) * t;
  return o;
}
const A = { x: 0, y: 0 }, B = { x: 0, y: 0 };
export function at(L, m, off, o) {
  mid(L, m, o);
  // (its direction over a stretch of 3 m: rounded where it bends)
  mid(L, m - 1.5, A); mid(L, m + 1.5, B);
  let ux = B.x - A.x, uy = B.y - A.y; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l;
  o.ux = ux; o.uy = uy; o.x -= uy * off; o.y += ux * off;
  return o;
}

// ---------- the nodes ----------
export function nodeOf(L, end) {
  const had = L.nodes[end];
  if (had) return had;
  const p = L.s.pts, i = end ? p.length - 2 : 0;
  return (L.nodes[end] = nodeAt(p[i], p[i + 1]));
}
function nodeAt(x, y) {
  const k = keyOf(x, y);
  let n = nodes.get(k);
  if (n) return n;
  if (nodes.size > MANY) nodes.clear();
  n = { x, y, k, L: [], light: undefined, cars: [], h: 0 };
  const S = new Set();
  for (const q of streetsIn(Math.floor(x / 16), Math.floor(y / 16)) || []) if (q[0].kind !== TRACK) S.add(q[0]);
  for (const s of S) {
    const c = s.pts, z = c.length;
    for (const end of [0, 1]) {
      const i = end ? z - 2 : 0;
      if (Math.abs(c[i] - x) > 0.06 || Math.abs(c[i + 1] - y) > 0.06) continue;
      const l = linkOf(s), o = mid(l, end ? l.len - 6 : 6, { x: 0, y: 0 }), dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy) || 1;
      n.L.push({ l, end, a: Math.atan2(dy, dx), ux: dx / d, uy: dy / d, g: 0, i: 0 });
    }
  }
  n.L.sort((a, b) => a.a - b.a); n.L.forEach((q, i) => { q.i = i; });
  let h = 7; for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) | 0;
  n.h = (h >>> 0) / 4294967296;
  nodes.set(k, n);
  return n;
}
// How far from a node a link's own stretch begins (within it, the junction): past the other streets' width
export function insetOf(n, q) {
  if (q.in !== undefined) return q.in;
  let w = 0; for (const o of n.L) if (o !== q && o.l.kind !== FOOT) w = Math.max(w, o.l.half * Math.min(1, Math.abs(Math.sin(o.a - q.a)) + 0.25));
  return (q.in = Math.min(q.l.len * 0.42, n.L.length === 2 ? Math.max(2, w * 0.6) : w + 1.4));
}
// Has it a zebra crossing painted at that end (city.js cityPaint)?
export const zebraAt = (L, end) => L.kind === STREET && L.len > 26 && L.half >= 1.7 && (end ? L.s.e1 : L.s.e0) > 2;
export const zebraM = L => L.half + 5;          // m from the node to its middle
// Where a car's nose stops before a node, m from it
export const stopM = (n, q) => (zebraAt(q.l, q.end) ? q.l.half + 7.8 : insetOf(n, q) + 0.5);

const all = [];
export function linksNear(x, y, r) {
  const S = new Set(); all.length = 0;
  for (let cy = Math.floor((y - r) / 16); cy <= Math.floor((y + r) / 16); cy++) for (let cx = Math.floor((x - r) / 16); cx <= Math.floor((x + r) / 16); cx++) for (const q of streetsIn(cx, cy) || []) if (q[0].kind !== TRACK && !S.has(q[0])) { S.add(q[0]); all.push(linkOf(q[0])); }
  return all;
}
export function nodesNear(x, y, r) {
  const S = new Set();
  for (const L of linksNear(x, y, r).slice()) for (const e of [0, 1]) { const p = L.s.pts, i = e ? p.length - 2 : 0; if (Math.hypot(p[i] - x, p[i + 1] - y) <= r) S.add(nodeOf(L, e)); }
  return [...S];
}

// ---------- the traffic lights ----------
// Where three wide streets or more meet; of two such places close together, only one. The streets of a node take turns in two groups
const BIG = 3.5, APART = 75, CYCLE = [17, 3, 2, 13, 3, 2], ROUND = CYCLE.reduce((a, b) => a + b, 0);
const wide = n => n.L.length > 2 && n.L.filter(q => q.l.kind === STREET && q.l.half >= BIG && !q.l.shut).length > 2 && n.L.some(q => zebraAt(q.l, q.end));
export function lightOf(n) {
  if (n.light !== undefined) return n.light;
  n.light = null;
  if (!wide(n) || isAway(n.x, n.y)) return null;   // (none in the Vera: there are none for miles round)
  for (const o of nodesNear(n.x, n.y, APART)) if (o !== n && wide(o) && (o.h < n.h || (o.h === n.h && o.k < n.k))) return null;
  // (the first group: the widest street and what goes on from it)
  const m = n.L.reduce((a, q) => (q.l.half > a.l.half + 0.01 ? q : a));
  for (const q of n.L) q.g = Math.abs(Math.cos(q.a - m.a)) > 0.72 ? 0 : 1;
  if (n.L.every(q => q.g === 0)) n.L.reduce((a, q) => (q !== m && (a === m || Math.abs(Math.cos(q.a - m.a)) < Math.abs(Math.cos(a.a - m.a))) ? q : a), m).g = 1;
  return (n.light = { h: n.h });
}
// What a group's light shows now: [0 green, 1 amber, 2 red; seconds left of it]
const OUT = [0, 0];
export function lampOf(h, g, now) {
  let t = (now + h * ROUND) % ROUND; if (g) t = (t + ROUND - (CYCLE[0] + CYCLE[1] + CYCLE[2])) % ROUND;
  const G = g ? CYCLE[3] : CYCLE[0], Y = 3;
  if (t < G) { OUT[0] = 0; OUT[1] = G - t; } else if (t < G + Y) { OUT[0] = 1; OUT[1] = G + Y - t; } else { OUT[0] = 2; OUT[1] = ROUND - t; }
  return OUT;
}
let late = 0;
export const clock = () => Date.now() / 1000 + late;   // (everybody's: the lights are the same for all who play)
export const setClock = now => { late = now - Date.now() / 1000; };   // (townshare.js: two computers' clocks never agree)
const posts = new Map();
// The posts of a chunk: [x, y, the way its light looks (yaw), the node's number h, its group]
export function postsIn(cx, cy) {
  const k = cy * 65536 + cx, had = posts.get(k);
  if (had !== undefined) return had;
  let out = null;
  if (streetsIn(cx, cy)) {
    const o = {};
    for (const n of nodesNear(cx * 16 + 8, cy * 16 + 8, 30)) {
      const T = lightOf(n);
      if (T) for (const q of n.L) {
        const L = q.l;
        if (L.kind === FOOT || !zebraAt(L, q.end) || !comes(L, q.end)) continue;
        // (on the right of who arrives, by the line where one stops)
        const dir = q.end ? 1 : -1;
        at(L, q.end ? L.len - L.half - 7.3 : L.half + 7.3, dir * (L.half + 0.55), o);
        if (Math.floor(o.x / 16) === cx && Math.floor(o.y / 16) === cy) (out ||= []).push([o.x, o.y, Math.atan2(-o.ux * dir, -o.uy * dir), T.h, q.g]);
      }
    }
  }
  if (posts.size > 3000) posts.clear();
  posts.set(k, out);
  return out;
}

// ---------- driving along them ----------
// Does anybody drive along it towards that end (0, 1)?
export const comes = (L, end) => L.kind !== FOOT && !L.shut && (L.way.one === 0 || (L.way.one > 0) === (end === 1));
// How far to the right of its middle one drives, going to that end
export function laneOf(L, end) {
  const w = L.way;
  if (!w.one) return Math.min(L.half / 2, 1.8);
  const c = ((w.park & 2 ? 1 : 0) - (w.park & 1 ? 1 : 0)) * PARK_W / 2;
  return end ? c : -c;
}
export const PARK_W = 2.05;
// Can one go on from it, driving to that end? (not into a street with no way out, looked at some links ahead)
export function through(L, end, deep = 6) {
  const had = L.path[end];
  if (had !== undefined) return had;
  if (deep <= 0) return true;
  const n = nodeOf(L, end);
  let ok = false;
  for (const q of n.L) if (q.l !== L && comes(q.l, 1 - q.end) && through(q.l, 1 - q.end, deep - 1)) { ok = true; break; }
  if (deep === 6) L.path[end] = ok;
  return ok;
}
export { STREET, FOOT, ROAD, TRACK };
