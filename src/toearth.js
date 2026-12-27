// Brings a game of the world before the Earth to the Earth (worldversion.js openSave and openShared load it when one is opened; games
// begun on the Earth never do). Pure: it changes nothing of what it is given, and gives back a new { save, deltas, report }.
//
// What its players built stays at its tile, on the very ground it had: the old land is kept whole 330 m round the village (blended out at
// 1,250 m) and in a patch round each thing of theirs farther away (keptland.js; the old generator, oldland.js, is frozen for that). So
// nothing built needs another height, and cellars, dug ponds, jetties and wells go on as they were:
//   - a patch that falls in the sea stays as a small island;
//   - one that falls high inland stays as the floor of a valley: all the water of the world is at one height, so to lift it would dry its ponds
//     and leave its boats aground. Its sides go up gently (the rim is RIM_K times as wide as the land round it is high);
//   - nothing falls past the world's edge: the old world ended 41 km from the village, and this one goes out to 65.
// The places (hamlets, towers, landmarks) that something of the save hangs from stay with their land; the rest give way to the new ones.
// What can be moved and was left alone far away (boats, vehicles, animals, things on the ground) stays if its place is sound on the new land, and
// if not it is taken to the village. What was explored, drawn on maps, felled or picked on land that is no more is forgotten.
import { CHUNK, WORLD_SEED } from './world/gen.js';
import { WORLD } from './world/planet.js';
import { CENTER, SPAWN, inBounds } from './world/village.js';
import { climate as climateNow, reliefOf as reliefNow } from './world/earth.js';
import { climate, wetness, reliefOf } from './world/biomes.js';
import { keptRaw, useKept, keptLand } from './world/keptland.js';
import { climate as climateThen, reliefOf as reliefThen, wetness as wetThen, biomeAt as biomeThen, OLD_SEED, WHOLE } from './world/oldland.js';
import { Sites as OldSites, LegacyPlaces as OldPlaces, READY, LATER } from './world/oldsites.js';
import { readPlaces, freeze, extend, kindOf, boxOf, newBox, nearFrozen, gap, FORM } from './world/frozenplaces.js';

const MARGIN = 10, RIM = 64, RIM_SEA = 96, RIM_K = 3, RIM_MOST = 3000;   // m of old land past what is built; of blending; … by the sea; × the height to climb
const COVER = 9;                // m from something built to a place for that place to stay
const PADS_MOST = 6000, PLACES_MOST = 3000, SETTLED = 0.97;
// A chunk's fields that are not somebody's work: what nature had there, and what passes by itself
const NATURE = ['removed', 'picked', 'frostYear', 'mown', 'opened', 'dived', 'fished', 'firstPick', 'wet', 'moist', 'reaped', 'game', 'cq', 'gut', 'wolf', 'shoo', 'pkt', 'pilfer', 'carcass', 'fed', 'claim', 'idx'];
const LOOSE = ['boats', 'boatLoad', 'vehicles', 'vehicleBox'];
const IDLE = new Set(['v', ...NATURE, ...LOOSE]);
// The save's fields where a place or a point of the world is never something to keep land for (their own rules are below)
const NOT_REFS = new Set(['explored', 'inventory', 'animals', 'groundDrops', 'places1', 'found', 'foundAt', 'oldFound', 'spotted', 'lookouts', 'cam3d', 'stats', 'mapMarks', 'route', 'maps', 'player', 'relief', 'livePos', 'remarks', 'recap', 'lots', 'pred', 'travel', 'look', 'achievements', 'collected', 'rumours', 'wildhorses', 'oldLand', 'ui', 'volumes']);
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v), num = Number.isFinite;
const full = v => v !== null && v !== undefined && (typeof v !== 'object' || Object.keys(v).length > 0);
const chunkKey = (x, y) => `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
const KEY = /^-?\d{1,5},-?\d{1,5}$/, PLACE = /^(-?\d{1,5},-?\d{1,5})(?:[:@|/].*)?$/;   // (a chunk; and what names something of the place in it: a house of a hamlet…)
const built = d => isMap(d) && Object.keys(d).some(k => !IDLE.has(k) && full(d[k]));
const hashOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36); };

// land: the old land somebody else's world keeps already (a guest's own save: what it saw was there)
export function toEarth(save0, deltas0, { land = null } = {}) {
  const was = keptRaw();
  try { return bring(structuredClone(save0 || {}), new Map([...(deltas0 || [])].map(([k, d]) => [k, structuredClone(d)])), land); }
  finally { useKept(was); }   // (what the menu shows behind)
}

function bring(save, deltas, land) {
  const report = { boats: 0, vehicles: 0, animals: 0, things: 0, marks: 0, rowed: 0, player: false, chunks: 0, patches: 0, places: 0 };
  const foreign = save.seed !== undefined && save.seed !== OLD_SEED;   // (a game of a world older still: its nature was another)
  const chunks = [];
  for (const [k, d] of deltas) if (KEY.test(k) && isMap(d)) { const [cx, cy] = k.split(',').map(Number); chunks.push({ k, cx, cy, d, built: built(d) }); }
  report.chunks = chunks.length;

  // ---------- the old places, and which of them stay ----------
  const S = new OldSites(OLD_SEED), legacy = new OldPlaces(OLD_SEED, (x, y) => biomeThen(x, y, OLD_SEED));
  let left = 60000; while (!S.hunt() && left--);   // (the landmarks: oaks, fold, bridge… the stories go by them)
  let P = readPlaces(save.places1);
  const p0 = save.player || {}, points = [[p0.x, p0.y], save.worldSpawn, ...(save.animals || []).map(a => [a?.x, a?.y])].filter(q => Array.isArray(q) && num(q[0]) && num(q[1]));
  if (!P && save.places1 !== 0 && !land) P = freeze({ sites: S, legacy, deltas, found: save.found || [], points });
  if (P && P.r !== FORM) P = extend(P, { sites: S, deltas, points });
  P ||= { v: 2, k: {}, r: FORM, s: {} };
  // The place that stood in a chunk, as explore.js entry had it: { key, box, site?, legacy? } or null
  const seen = new Map();
  function placeAt(cx, cy) {
    const key = `${cx},${cy}`;
    if (seen.has(key)) return seen.get(key);
    let out = null;
    const kind = kindOf(P.k[key]);
    if (kind && kind !== '-') { const q = legacy.place(cx, cy, kind); out = { key, box: boxOf(q), legacy: true, x: q.x, y: q.y, id: q.id }; }
    else if (kind !== '-') {
      const s = S.at(cx, cy), h = S.hitos?.get(key);
      if (s && (READY.has(s.kind) || (LATER.has(s.kind) && P.s[key] !== '-')) && !nearFrozen(s, P.k, legacy)) out = { key, box: newBox(s), site: s, x: s.x, y: s.y, id: s.id };
      else if (h?.site) out = { key, box: [h.site.x - 14, h.site.y - 14, h.site.x + 14, h.site.y + 14], x: h.site.x, y: h.site.y };
    }
    seen.set(key, out);
    return out;
  }
  const stay = new Map(), boxes = [];
  const addBox = (x0, y0, x1, y1) => boxes.push([Math.floor(x0 - MARGIN), Math.floor(y0 - MARGIN), Math.ceil(x1 + MARGIN), Math.ceil(y1 + MARGIN)]);
  const keep = p => { if (!p || stay.has(p.key) || stay.size >= PLACES_MOST) return; stay.set(p.key, p); addBox(...p.box); };
  const round = (box, r, fn) => { for (let cy = Math.floor((box[1] - r) / CHUNK); cy <= Math.floor((box[3] + r) / CHUNK); cy++) for (let cx = Math.floor((box[0] - r) / CHUNK); cx <= Math.floor((box[2] + r) / CHUNK); cx++) fn(placeAt(cx, cy)); };
  // (the landmarks, always; and all that stood on the land round the village that stays whole)
  for (const key of S.hitos?.keys() || []) keep(placeAt(...key.split(',').map(Number)));
  round([CENTER.x, CENTER.y, CENTER.x, CENTER.y], WHOLE, p => { if (p && Math.hypot(p.x - CENTER.x, p.y - CENTER.y) < WHOLE) keep(p); });
  // (those something was built at, or by)
  const busy = chunks.filter(c => c.built);
  for (const { cx, cy } of busy) { const b = [cx * CHUNK, cy * CHUNK, (cx + 1) * CHUNK, (cy + 1) * CHUNK]; round(b, 40, p => { if (p && gap(b, p.box) < COVER) keep(p); }); }
  // (and those the save speaks of: a house of yours in a hamlet, a job half done, the story, a camp with a price on it…)
  const point = (x, y) => {
    if (!num(x) || !num(y) || Math.abs(x) > 33000 || Math.abs(y) > 33000) return;
    const b = [x - 2, y - 2, x + 2, y + 2];
    round(b, 30, p => { if (p && gap(b, p.box) === 0) keep(p); });
    if (Math.hypot(x - CENTER.x, y - CENTER.y) > WHOLE - 20) addBox(...b);
  };
  const walk = (v, depth) => {
    if (typeof v === 'string') { const m = PLACE.exec(v); if (m) keep(placeAt(...m[1].split(',').map(Number))); return; }
    if (!v || typeof v !== 'object' || depth > 9) return;
    if (Array.isArray(v)) { for (const q of v) walk(q, depth + 1); return; }
    if (num(v.x) && num(v.y)) point(v.x, v.y);
    if ([v.x0, v.y0, v.x1, v.y1].every(num) && v.x1 - v.x0 < 200 && v.y1 - v.y0 < 200 && v.x1 >= v.x0 && v.y1 >= v.y0) { point((v.x0 + v.x1) / 2, (v.y0 + v.y1) / 2); if (Math.hypot(v.x0 - CENTER.x, v.y0 - CENTER.y) > WHOLE - 100) addBox(v.x0, v.y0, v.x1, v.y1); }
    for (const [k, q] of Object.entries(v)) { if (NOT_REFS.has(k)) continue; if (PLACE.test(k)) walk(k, depth); walk(q, depth + 1); }
  };
  walk(save, 0);
  // (a cave or a mine with something left in it, 'u:k<its id>_<level>': there is no other way back to it)
  const caves = new Set();
  for (const [k, d] of deltas) { const m = /^u:[km](\d+)_/.exec(k); if (m && isMap(d) && full(d.placed)) caves.add(+m[1]); }
  if (caves.size) for (const k of Array.isArray(save.found) ? save.found : []) { const p = KEY.test(k) && placeAt(...k.split(',').map(Number)); if (p && caves.has(p.id)) keep(p); }
  if (Array.isArray(save.worldSpawn)) point(save.worldSpawn[0], save.worldSpawn[1]);
  if (Array.isArray(p0.spawn)) point(p0.spawn[0], p0.spawn[1]);
  // (the plots: the sold ones and those with a house on them keep their land; the rest out in the country are looked for again)
  const lots = isMap(save.lots) && Array.isArray(save.lots.list) ? save.lots : null;
  if (lots) {
    lots.list = lots.list.filter(l => {
      if (!isMap(l) || l.k !== 'wild' || ![l.x0, l.y0, l.x1, l.y1].every(num)) return true;
      const t = Array.isArray(l.sign) ? `${l.sign[0]},${l.sign[1]}` : '', sold = t && deltas.get(chunkKey(...l.sign))?.lot?.[t];
      if (!sold && !l.h) return false;
      addBox(l.x0, l.y0, l.x1, l.y1);
      return true;
    });
    delete lots.w;
  }

  // ---------- the patches ----------
  // Chunks built on, joined in rows and the rows in blocks
  const rows = new Map(), blocks = [];
  for (const { cx, cy } of busy) { if (!rows.has(cy)) rows.set(cy, []); rows.get(cy).push(cx); }
  for (const cy of [...rows.keys()].sort((a, b) => a - b)) {
    const runs = [];
    for (const x of rows.get(cy).sort((a, b) => a - b)) { const r = runs[runs.length - 1]; if (r && x <= r[1] + 2) r[1] = x; else runs.push([x, x]); }
    for (const [a, b] of runs) { const o = blocks.find(q => q.a === a && q.b === b && q.y1 === cy - 1); if (o) o.y1 = cy; else blocks.push({ a, b, y0: cy, y1: cy }); }
  }
  for (const q of blocks) addBox(q.a * CHUNK, q.y0 * CHUNK, (q.b + 1) * CHUNK, (q.y1 + 1) * CHUNK);
  const inWhole = b => [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].every(([x, y]) => Math.hypot(x - CENTER.x, y - CENTER.y) < WHOLE);
  const key4 = new Set(), list = [];
  for (const b of boxes) { const k = b.join(); if (key4.has(k) || inWhole(b)) continue; key4.add(k); list.push([...b, 0]); }
  // How wide each one's rim has to be: by how much the land of now is higher than its own
  const c = {}, hNow = (x, y) => { climateNow(x, y, WORLD_SEED, c); const u = wetness(c); return u > 0 ? (c.C < 0.36 ? -1 : c.W) : reliefNow(c, u, x, y, WORLD_SEED); };
  const hThen = (x, y) => { climateThen(x, y, OLD_SEED, c); const u = wetThen(c); return u > 0 ? 0 : reliefThen(c, u, x, y, OLD_SEED); };
  const climb = (q, r) => {
    let top = 0, sea = false;
    const n = Math.max(2, Math.ceil((q[2] - q[0]) / 40)), m = Math.max(2, Math.ceil((q[3] - q[1]) / 40));
    const look = (x, y) => { const a = hNow(x, y); if (a < 0) sea = true; top = Math.max(top, Math.abs(Math.max(0, a) - hThen(x, y))); };
    for (let i = 0; i <= n; i++) { const x = q[0] - r + (q[2] - q[0] + 2 * r) * i / n; look(x, q[1] - r); look(x, q[3] + r); }
    for (let j = 0; j <= m; j++) { const y = q[1] - r + (q[3] - q[1] + 2 * r) * j / m; look(q[0] - r, y); look(q[2] + r, y); }
    return [top, sea];
  };
  for (const q of list) {
    let rim = RIM;
    for (let i = 0; i < 4; i++) { const [top, sea] = climb(q, rim); const w = Math.min(RIM_MOST, Math.max(sea ? RIM_SEA : RIM, Math.ceil(top * RIM_K))); if (w <= rim) break; rim = w; }
    q[4] = rim;
  }
  // (neighbours share the widest of their rims, or one's bank would stand in the other's)
  if (list.length < 1500) for (let pass = 0; pass < 3; pass++) for (const a of list) for (const b of list) if (a !== b && b[4] > a[4]) { const e = Math.hypot(Math.max(0, b[0] - a[2], a[0] - b[2]), Math.max(0, b[1] - a[3], a[1] - b[3])); if (e < a[4]) a[4] = Math.max(a[4], Math.round(b[4] - e * 0.5)); }
  report.patches = list.length;
  if (isMap(land) && Array.isArray(land.list)) for (const q of land.list) if (!key4.has(q.slice(0, 4).join())) list.push([...q]);

  // ---------- the old places that stay ----------
  const marks = { v: 2, r: P.r, k: {}, s: {}, ...(P.b !== undefined && { b: P.b }) }, sites = [], hitos = {};
  for (const [key, p] of stay) {
    if (p.legacy) marks.k[key] = P.k[key]; else if (p.site) { sites.push(p.site); if (P.s[key]) marks.s[key] = P.s[key]; }
    const h = S.hitos?.get(key); if (h) hitos[key] = h;
  }
  if (isMap(land)) { for (const s of land.sites || []) if (!stay.has(s.key)) sites.push(s); }
  report.places = stay.size;
  const raw = { v: 1, list, sites: JSON.parse(JSON.stringify(sites)), hitos: JSON.parse(JSON.stringify(hitos)), pads: [] };
  raw.tag = 'k' + hashOf(JSON.stringify(raw));
  useKept(raw);
  const K = keptLand(), weightAt = K.weight, ownAt = (x, y) => K.own(x, y), placeKept = key => stay.has(key) || (land?.sites || []).some(s => s.key === key);
  const u = (x, y) => wetness(climate(x, y, WORLD_SEED, c)), height = (x, y) => { const w = u(x, y); return w > 0 ? -1 : reliefOf(c, w, x, y, WORLD_SEED); };

  // ---------- floors whose ground was not the generator's ----------
  // (a house in a dell or on a mesa of then, dells.js and mesas.js, that are not there now: the ground goes to its floor)
  raw.pads = pads(chunks, deltas, height);
  raw.tag = 'k' + hashOf(JSON.stringify(raw));
  useKept(raw);

  // ---------- what was nature's ----------
  const tileOwn = t => { const m = /(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(t); return !!m && ownAt(Math.floor(+m[1]) , Math.floor(+m[2])); };
  for (const { k, cx, cy, d } of chunks) {
    const whole = weightAt((cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK) >= SETTLED && !foreign;
    for (const f of ['removed', 'picked', 'mown', 'frostYear', 'firstPick', 'reaped']) if (isMap(d[f]) && !whole) for (const t of Object.keys(d[f])) if (foreign || !tileOwn(t)) delete d[f][t];
    if (isMap(d.opened)) for (const t of Object.keys(d.opened)) if (!placeKept(k) && !placeKept(t)) delete d.opened[t];
    for (const f of ['dived', 'fished']) if (d[f] && !whole) d[f] = {};
  }

  // ---------- what can be moved ----------
  const taken = new Set(), spots = freeSpots(deltas, height, taken), sea = seaSpots(u, weightAt);
  const sound = (x, y) => weightAt(x, y) >= SETTLED || (height(x, y) >= 0 && u(x, y) < -0.5 && Math.hypot(height(x + 2, y) - height(x - 2, y), height(x, y + 2) - height(x, y - 2)) < 2.4);
  const chunkAt = (x, y) => { const k = chunkKey(x, y); let d = deltas.get(k); if (!d) { d = { removed: {}, tilled: {}, v: 0 }; deltas.set(k, d); } return d; };
  for (const { d } of chunks) {
    if (isMap(d.boats)) for (const [id, b] of Object.entries(d.boats)) {
      if (!Array.isArray(b) || !num(b[0]) || !num(b[1]) || u(b[0], b[1]) > 0) continue;
      const q = sea.next(), nid = `${Math.round(q[0] * 10)}_${Math.round(q[1] * 10)}`, L = d.boatLoad?.[id], to = chunkAt(...q);
      delete d.boats[id]; b[0] = q[0]; b[1] = q[1]; (to.boats ||= {})[nid] = b;
      if (L) { delete d.boatLoad[id]; if (Array.isArray(L) && num(L[3]) && num(L[4])) { L[3] = q[0]; L[4] = q[1]; } (to.boatLoad ||= {})[nid] = L; }
      report.boats++;
    }
    if (isMap(d.vehicles)) for (const [id, v] of Object.entries(d.vehicles)) {
      if (!isMap(v) || !num(v.x) || !num(v.y) || sound(v.x, v.y)) continue;
      const q = spots.next(3.5), to = chunkAt(...q), box = d.vehicleBox?.[id];
      delete d.vehicles[id]; v.x = q[0]; v.y = q[1]; (to.vehicles ||= {})[id] = v;
      if (box) { delete d.vehicleBox[id]; (to.vehicleBox ||= {})[id] = box; }
      report.vehicles++;
    }
  }
  for (const a of save.animals || []) if (isMap(a) && num(a.x) && num(a.y) && !sound(a.x, a.y)) { [a.x, a.y] = spots.next(2); if (num(a.hx) && num(a.hy)) { a.hx = a.x; a.hy = a.y; } report.animals++; }
  for (const g of save.groundDrops || []) if (isMap(g) && num(g.x) && num(g.y) && !sound(g.x, g.y)) { [g.x, g.y] = spots.next(1.6); delete g.h; report.things++; }

  // ---------- the player ----------
  const bed = Array.isArray(p0.spawn) && num(p0.spawn[0]) && num(p0.spawn[1]) && weightAt(p0.spawn[0], p0.spawn[1]) >= SETTLED ? [p0.spawn[0], p0.spawn[1]] : [SPAWN.x, SPAWN.y];
  const settle = (p, own) => {
    if (!isMap(p) || p.inside || !num(p.x) || !num(p.y)) return;
    const wet = u(p.x, p.y) > 0;
    if (weightAt(p.x, p.y) >= SETTLED && (!p.boat || wet)) return;
    if (p.boat ? wet : sound(p.x, p.y)) return;
    // (the boat being rowed is in no chunk, unless it has a record there, crew.js: it is moored with the others)
    if (p.boat && own && ![...deltas.values()].some(d => isMap(d?.boats) && Object.values(d.boats).some(b => p.br && b?.[7] === p.br))) {
      const q = sea.next(), kind = typeof p.bk === 'string' ? p.bk : '';
      (chunkAt(...q).boats ||= {})[`${Math.round(q[0] * 10)}_${Math.round(q[1] * 10)}`] = [q[0], q[1], 0, ...(kind ? [0, 0, kind, ...(kind === 'motor' ? [num(p.bf) ? p.bf : 0] : [])] : [])];
      report.boats++; report.rowed = 1;
    }
    [p.x, p.y] = bed; p.boat = false;
    for (const f of ['br', 'bw', 'bk', 'bf']) delete p[f];
    report.player = true;
  };
  settle(save.player, true); settle(save.livePos);

  // ---------- a house bought in a hamlet of the shared world ----------
  // (that world was brought here without knowing of it: if its hamlet is not on the land it keeps, the house cannot be there and its price comes back)
  if (isMap(land) && isMap(save.hamletHouses) && Array.isArray(save.hamletHouses.list)) {
    const H = save.hamletHouses, there = h => { const x = (h.x0 + h.x1) / 2, y = (h.y0 + h.y1) / 2; return Math.hypot(x - CENTER.x, y - CENTER.y) < WHOLE || (land.list || []).some(q => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]); };
    const lost = H.list.filter(h => isMap(h) && !there(h));
    if (lost.length) {
      H.list = H.list.filter(h => !lost.includes(h));
      if (lost.some(h => h.k === H.wake)) H.wake = null;
      report.refund = lost.reduce((n, h) => n + (num(h.pr) && h.pr > 0 ? Math.round(h.pr) : 0), 0);
      report.houses = lost.length;
      save.money = (num(save.money) ? save.money : 0) + report.refund;
    }
  }

  // ---------- what was known of the old land ----------
  const centre = k => { const [cx, cy] = String(k).split(',').map(Number); return num(cx) && num(cy) && ownAt((cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK); };
  save.explored = (Array.isArray(save.explored) ? save.explored : []).filter(centre);
  for (const f of ['found', 'oldFound', 'spotted']) if (Array.isArray(save[f])) save[f] = save[f].filter(placeKept);
  for (const f of ['foundAt', 'lookouts']) if (isMap(save[f])) for (const k of Object.keys(save[f])) if (!placeKept(k)) delete save[f][k];
  if (Array.isArray(save.flags?.rumours)) save.flags.rumours = save.flags.rumours.filter(e => Array.isArray(e) && placeKept(e[0]));
  if (Array.isArray(save.mapMarks)) { const n = save.mapMarks.length; save.mapMarks = save.mapMarks.filter(m => isMap(m) && ownAt(m.x, m.y)); report.marks = n - save.mapMarks.length; }
  if (isMap(save.route) && !(num(save.route.x) && ownAt(save.route.x, save.route.y))) delete save.route;
  // (the drawn maps: their sheet stays, with only what is still so)
  if (isMap(save.maps)) for (const m of Object.values(save.maps)) if (isMap(m) && typeof m.seen === 'string' && num(m.x0) && num(m.y0)) {
    const n = Math.round(Math.sqrt(m.seen.length * 4)), hex = [...m.seen];
    for (let i = 0; i < n * n; i++) if (!ownAt(m.x0 + (i % n + 0.5) * CHUNK, m.y0 + (Math.floor(i / n) + 0.5) * CHUNK)) hex[i >> 2] = (parseInt(hex[i >> 2], 16) & ~(1 << (i & 3))).toString(16);
    m.seen = hex.join('');
  }
  // (a treasure map whose cross is on land that is no more: it points again the next time it is held)
  const maps = v => { if (!v || typeof v !== 'object') return; if (v.id === 'treasure_map' && Array.isArray(v.at) && !ownAt(v.at[0], v.at[1])) { delete v.at; delete v.from; } for (const q of Array.isArray(v) ? v : Object.values(v)) maps(q); };
  maps(save.inventory); maps(save.groundDrops); for (const { d } of chunks) for (const f of Object.keys(d)) if (['chest', 'pushed', 'vehicleBox', 'barrow'].includes(f.replace(/^(up_)+/, ''))) maps(d[f]);
  for (const f of ['relief', 'dellR', 'pondR', 'mesaR']) delete save[f];   // (how far the land had been seen without dells: worked out again, dells.js)

  if (save.places1 !== 0) save.places1 = marks;
  Object.assign(save, { world: WORLD, seed: WORLD_SEED, oldLand: raw });
  for (const { d } of chunks) d.v = (d.v || 0) + 1;
  return { save, deltas, report };
}

// The floors that would be buried, or high in the air: [[tx, ty, level]]. A house (its floors, walls and doors side by side) is looked at
// whole: on a slope its lowest corner is always above the ground, and its highest under a step
function pads(chunks, deltas, height) {
  const lv = new Map(), out = [];
  for (const { d } of chunks) if (isMap(d.lvl)) for (const [t, h] of Object.entries(d.lvl)) if (num(h) && (d.floor?.[t] || d.placed?.[t]) && d.dig?.[t] === undefined) { const [x, y] = t.split(',').map(Number); if (!inBounds(x + 0.5, y + 0.5)) lv.set(t, [x, y, h]); }
  const done = new Set();
  for (const [t, at] of lv) {
    if (done.has(t)) continue;
    const todo = [at], part = []; done.add(t);
    let low = Infinity, mid = 0;
    while (todo.length) {
      const q = todo.pop(), [x, y, h] = q;
      part.push(q);
      const c = [height(x, y), height(x + 1, y), height(x, y + 1), height(x + 1, y + 1)].map(v => Math.max(0, v));
      low = Math.min(low, h - Math.max(...c)); mid += h - (c[0] + c[1] + c[2] + c[3]) / 4;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + i},${y + j}`, n = lv.get(k); if (n && !done.has(k)) { done.add(k); todo.push(n); } }
    }
    // (a post or a fence by itself follows the slope: by the middle of its tile)
    if (part.length < 4 ? Math.abs(mid / part.length) > 0.8 : low < -0.3 || low > 1) for (const q of part) if (out.length < PADS_MOST) out.push(q);
  }
  return out;
}

// Free ground by the village, for what has to be taken there: next(r) gives the middle of a clear spot r metres round, each another
function freeSpots(deltas, height, taken) {
  const busy = (x, y, r) => {
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      const d = deltas.get(chunkKey(tx, ty)), t = `${tx},${ty}`;
      if (taken.has(t) || inBounds(tx + 0.5, ty + 0.5) || (d && (d.placed?.[t] || d.floor?.[t] || d.dig?.[t] !== undefined || d.tilled?.[t] !== undefined))) return true;
    }
    return false;
  };
  let i = 0;
  return { next(r) {
    for (; i < 20000; i++) {
      const a = i * 2.39996, q = 30 + Math.sqrt(i) * 2.2, x = Math.round(SPAWN.x + Math.cos(a) * q) + 0.5, y = Math.round(SPAWN.y + Math.sin(a) * q) + 0.5;
      const h = height(x, y);
      if (h < 0 || h > 3 || busy(x, y, r) || [[r, 0], [-r, 0], [0, r], [0, -r]].some(([m, n]) => { const g = height(x + m, y + n); return g < 0 || Math.abs(g - h) > 0.8; })) continue;
      for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) taken.add(`${tx},${ty}`);
      return [x, y];
    }
    return [SPAWN.x, SPAWN.y];
  } };
}
// Moorings on the sea's shore nearest the village, one beside the other: next() gives each
function seaSpots(u, kept) {
  let spots = null, n = 0;
  const find = () => {
    const out = [];
    // (the open sea, not a lake: still water 60 m further out)
    for (let r = 200; r < 12000 && !out.length; r += 20) for (let i = 0; i < 48; i++) {
      const a = i / 48 * Math.PI * 2, i1 = Math.cos(a), j1 = Math.sin(a), x = CENTER.x + i1 * r, y = CENTER.y + j1 * r;
      if (kept(x, y) < 0.3 && u(x, y) > 0 && u(x + i1 * 60, y + j1 * 60) > 3 && u(x + i1 * 200, y + j1 * 200) > 3) { out.push([x, y, i1, j1]); break; }
    }
    return out[0] || [CENTER.x, CENTER.y, 1, 0];
  };
  return { next() {
    spots ||= find();
    const [x, y, i, j] = spots, side = (n % 2 ? -1 : 1) * Math.ceil(n / 2) * 7; n++;
    let px = x - j * side, py = y + i * side;
    for (let k = 0; k < 400 && u(px, py) > 0; k++) { px -= i; py -= j; }        // (to the shore…
    for (let k = 0; k < 400 && u(px, py) < 1.5; k++) { px += i; py += j; }      // …and a couple of metres out from it)
    return [Math.round(px * 10) / 10, Math.round(py * 10) / 10];
  } };
}
