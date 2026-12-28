// Which of the towns' streets can be one way: those one can go round to drive along again, so that no street is left with no way in or out for
// the traffic (src/world/city.js wayOf). Writes src/world/oneway.js; after bake.py, whenever the streets change. With JavaScriptCore:
//   jsc root.js -m tools/towns/oneway.mjs > out.js   (root.js: globalThis.ROOT = '…/', and whatever of a browser city.js asks for); then to src/world/
const ROOT = globalThis.ROOT;   // (the project's folder, ending in /)
const C = await import(ROOT + 'src/world/city.js'), { REGIONS } = await import(ROOT + 'src/world/townindex.js'), { inBounds } = await import(ROOT + 'src/world/village.js');
const DETOUR = 700, said = globalThis.SAY || (() => {});   // (m, how far round at most)
// All that is driven along, as the traffic sees it (streetnet.js)
const L = [], N = new Map(), node = (x, y) => { const k = Math.round(x * 10) + ',' + Math.round(y * 10); let n = N.get(k); if (!n) N.set(k, (n = [])); return n; };
for (const k of REGIONS) {
  const I = Math.floor(k / 1024) - 512, J = k % 1024 - 512; C.putLand(k, readFile(`${ROOT}assets/towns/land/${I}_${J}.bin`, 'binary').buffer);
  for (let j = 0; j < C.SIDE; j++) for (let i = 0; i < C.SIDE; i++) for (const s of C.streetsBy(C.CITY.x + ((I * C.SIDE + i) + 0.5) * C.BLOCK, C.CITY.y + ((J * C.SIDE + j) + 0.5) * C.BLOCK)) {
    if (s.kind === C.FOOT || s.kind === C.TRACK) continue;
    const p = s.pts, z = p.length; let shut = false; for (let q = 0; q < z && !shut; q += 2) shut = inBounds(p[q], p[q + 1]);
    if (shut) continue;
    const l = { s, len: s.len, half: s.half, want: C.wayWanted(s), one: 0, key: C.wayKey(s), n: [node(p[0], p[1]), node(p[z - 2], p[z - 1])], arcs: null, x: p[0], y: p[1] };
    l.arcs = [{ l, end: 0, g: 0, d: 0 }, { l, end: 1, g: 0, d: 0 }]; l.n[0].push([l, 0]); l.n[1].push([l, 1]); L.push(l);
  }
}
const open = a => a.l.one === 0 || (a.l.one > 0) === (a.end === 1);
const on = a => { const r = []; for (const [l, e] of a.l.n[a.end]) if (l !== a.l) r.push(l.arcs[1 - e]); return r; };   // (where one can go on from it: no turning round)
// The arcs each way of a street are all in the same whole, those one can drive along for ever
function whole() {
  let t = 0, best = null; const st = [], all = [];
  for (const l of L) for (const a of l.arcs) { a.i = -1; a.c = -1; a.on = false; }
  for (const l0 of L) for (const r of l0.arcs) {
    if (r.i >= 0 || !open(r)) continue;
    const cs = [[r, on(r), 0]]; r.i = r.low = t++; st.push(r); r.on = true;
    while (cs.length) {
      const f = cs[cs.length - 1], v = f[0];
      if (f[2] < f[1].length) { const w = f[1][f[2]++]; if (!open(w)) continue; if (w.i < 0) { w.i = w.low = t++; st.push(w); w.on = true; cs.push([w, on(w), 0]); } else if (w.on) v.low = Math.min(v.low, w.i); }
      else { cs.pop(); if (cs.length) { const u = cs[cs.length - 1][0]; u.low = Math.min(u.low, v.low); } if (v.low === v.i) { const c = []; let w; do { w = st.pop(); w.on = false; w.c = all.length; c.push(w); } while (w !== v); all.push(c); } }
    }
  }
  return all;
}
const before = whole(), size = before.map(c => c.reduce((s, a) => s + a.l.len, 0));
for (const l of L) l.was = l.arcs.map(a => a.c);
// Without the arc a: can whoever would have taken it get to where it led, not too far round?
let gen = 0;
function round(a) {
  if (before[a.was].length < 2) return true;   // (nobody goes along it anyway: a dead end)
  const from = a.l.n[1 - a.end].filter(q => q[0] !== a.l).map(([l, e]) => l.arcs[e]).filter(q => open(q) && q.was === a.was), to = new Set(on(a).filter(q => open(q) && q.was === a.was));
  if (!to.size) return !from.length;
  for (const f of from) {
    const g = ++gen, Q = [f], left = new Set(to); f.g = g; f.d = 0; left.delete(f);
    for (let i = 0; i < Q.length && left.size; i++) { const v = Q[i]; for (const w of on(v)) { if (w === a || w.g === g || !open(w)) continue; w.g = g; w.d = v.d + w.l.len; left.delete(w); if (w.d < DETOUR) Q.push(w); } }
    // (back by where one came from does not count)
    for (const q of [...left]) if (q.l === f.l) left.delete(q);
    if (left.size) return false;
  }
  return true;
}
for (const l of L) l.arcs.forEach((a, e) => { a.was = l.was[e]; });
// A whole stretch of a street by its name; if it cannot be, link by link
const groups = []; for (const l of L) if (l.want.one && !l.g) { const G = [l]; l.g = G; for (let i = 0; i < G.length; i++) for (const n of G[i].n) for (const [o] of n) if (!o.g && o.want.one && l.s.name && o.s.name === l.s.name) { o.g = G; G.push(o); } groups.push(G); }
const fits = l => round(l.arcs[l.one > 0 ? 0 : 1]) && before[l.arcs[l.one > 0 ? 1 : 0].was].length > 1;
groups.sort((a, b) => b.reduce((s, l) => s + l.len, 0) - a.reduce((s, l) => s + l.len, 0));
for (const G of groups) {
  // (the way it would like, or the other)
  let done = false; for (const w of [1, -1]) { for (const l of G) l.one = l.want.one * w; if ((done = G.every(fits))) break; }
  if (done) continue;
  for (const l of G) l.one = 0;
  for (const l of G) { l.one = l.want.one; if (!fits(l)) { l.one = -l.want.one; if (!fits(l)) l.one = 0; } }
}
// (and what still shut something off: both ways again)
for (let t = 0; t < 30; t++) {
  const now = whole(); let n = 0;
  const main = new Map(); now.forEach((c, i) => { const m = c.reduce((s, a) => s + a.l.len, 0); const w = c[0].was; if (m > (main.get(w)?.m || 0)) main.set(w, { m, i }); });
  const bad = new Set(); for (const l of L) for (const a of l.arcs) if (open(a) && before[a.was].length > 1 && a.c !== main.get(a.was)?.i) for (const nn of l.n) for (const [o] of nn) if (o.one) bad.add(o);
  for (const o of bad) { o.one = 0; n++; }
  said('round', t, 'both ways again', n); if (!n) break;
}
const now = whole(), near = l => Math.hypot(l.x - C.CITY.x, l.y - C.CITY.y) < 700, city = l => Math.hypot(l.x - C.CITY.x, l.y - C.CITY.y) < 1800;
const big = all => { const m = new Set(); all.forEach((c, i) => { if (c.reduce((s, a) => s + a.l.len, 0) > 400) m.add(i); }); return l => l.arcs.some(a => open(a) && m.has(a.c)); }, ok = big(now);
const sum = f => L.filter(f).reduce((s, l) => s + l.len, 0) / 1000;
for (const [n, f] of [['all', () => true], ['city', city], ['centre', near]]) said(n, 'km', sum(f).toFixed(1), 'driven', sum(l => f(l) && ok(l)).toFixed(1), 'wanted one way', sum(l => f(l) && l.want.one).toFixed(1), 'one way', sum(l => f(l) && l.one).toFixed(1), 'wanted parking', sum(l => f(l) && l.want.park).toFixed(1), 'parking', sum(l => f(l) && l.one && l.want.park).toFixed(1));
const K = [...new Set(L.filter(l => l.one).map(l => l.key * 2 + (l.one === l.want.one ? 0 : 1)))].sort((a, b) => a - b), ch = v => String.fromCharCode(v < 57 ? 35 + v : 36 + v);
let out = '', v = 0; for (const k of K) { let d = k - v; v = k; const D = [d % 45]; while ((d = Math.floor(d / 45))) D.unshift(d % 45 + 45); out += D.map(ch).join(''); }
const no = new Set(L.filter(l => !l.one && l.want.one).map(l => l.key)); said('links', L.length, 'one way', K.length, 'taken for one by mistake', K.filter(k => no.has(Math.floor(k / 2))).length, 'chars', out.length);
print(`// The one way streets of the towns: tools/towns/oneway.mjs writes it (the differences between their numbers, city.js wayKey, in order; twice the number, and one more if the other way round). Derived work of data of the Instituto Geografico Nacional (CC BY 4.0 scne.es)\nexport const ONEWAY = '${out.replace(/'/g, "\\'")}';`);
