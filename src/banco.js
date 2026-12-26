// Drawing benchmark (?banco=1). It always goes through the same stops of the same world, at the same hour and with
// the same weather (square, close up, low camera, far away, forest, night and first person; and at the end, a meadow
// close up, far away, with the low camera and in first person) and at each one it counts what is
// drawn (calls and triangles, those of the shadow map apart) and how long each frame really takes: it draws
// batches in a row and waits for the graphics card to finish them (reading a pixel forces them to finish), because without
// waiting it would only measure how long the browser takes to queue the work. banco.py launches it in a Chrome with the
// real graphics card, which collects the figures and a screenshot of each stop; it can also be opened by hand in the
// browser and the result read on screen. It saves nothing: the account is a test one and the game, new.
// banco.py --contra measures the previous version with this same file: what it reads from the game must work in both
// (what only one has, with ?. and without breaking if it is missing).
//   ?banco=1&px=1      resolution (×1 by default, to compare; px=2 is that of a Retina screen)
//   &lotes=5&n=30      how many batches of how many frames are measured at each stop
//   &solo=plaza,noche  only those stops
//   &ab=luces,cielo…   besides, what each thing costs (see variants), removing it in alternate batches
//   &estacion=0..3     another season (autumn by default: see SEASON)
// It enters as the game does (menus.js, play): in the dark until whenReady says everything is there, and each far stop is a
// real /tp (in the dark, if the version does it: Game.coverJump). At each stop, the worst frame (peor) and the
// worst of those seen (peorVisto: without the fade to black in front), which is the stall the player notices. At the end,
// the big map and the pause open (mapa, pausa) and how much is drawn with the window unfocused (sinFoco). And, last
// (diving, docs/planes/gta/PLAN-D-barras-buceo.md §4.3): costa, on the beach nearest the village with deep sea in front,
// the default camera looking out to sea (double-sided water, the bed paint: at most +0.3 ms and the same draw calls as
// before), and mar, out there diving some 6 m down with the camera under the water (it must cost less than pradera). And
// ruta (Plan J §6): the pradera stop again with a 300 m marked route ahead of the camera, its ribbon on the ground; besides
// the usual figures it measures the ribbon itself (on and off in alternate lots in the same stop, its processor time per
// frame and what a rebuild costs). banco.py compares it with pradera: it must cost under 0.15 ms. A version without routes
// measures pradera again (route.none). Then plaza-sucios (Plan E §11): the plaza with the player and four neighbours dirty,
// for the grime overlay's cost
import { CAM, PITCH, DIST } from './camera.js';
import { Profile } from './accounts.js';
import { CENTER } from './world/village.js';
import { runCommand } from './commands.js';
import { CHUNK } from './world/gen.js';
import { apagadas } from './opciones.js';

const T_MODULE = performance.now();   // (when this code arrives: what came before is loading the page and the game)
const Q = new URLSearchParams(location.search);
const STEP = 1 / 60, PX = +Q.get('px') || 1, LOTS = +Q.get('lotes') || 5, N = +Q.get('n') || 30;
const ONLY = Q.get('solo')?.split(',');
const LOOK = { sex: 'chica', hairStyle: 'trenzas', hair: '#2a1e1e', skin: '#c98a5a', outfit: 'delantal', cloth: '#b84a8a', pants: '#4a3a2a', eyes: '#3a2a1e' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => performance.now();
const sec = ms => +(ms / 1000).toFixed(1);
const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
// The next frame without touching the shadow map, or redoing it whole. With the cache of what is fixed (sunshadow.js) it
// is asked of it; in older versions, with the frame counter and the zone's mark
const noShadows = v => { if (v.shadows) v.shadows.hold = true; else { v.frames = 1; v.shadowDirty = false; } };
const allShadows = v => { if (v.shadows) v.shadows.stale(true); else v.frames = 0; };
// The season, fixed: the game's comes from the real calendar, and in another one the grass changes (in winter less than
// half is left), the trees' leaves and even which chunk is the meadow. So a measurement from today can be compared with
// another a month later. Autumn (2), like the baseline measurement (9f538e8, 10-11-2026)
const SEASON = Q.has('estacion') ? Math.max(0, Math.min(3, Math.floor(+Q.get('estacion') || 0))) : 2;

// The stops: where the player is, how the camera looks and at what hour
const PLAZA = () => [CENTER.x, CENTER.y + 3];
const STOPS = [
  { name: 'plaza', at: PLAZA, cam: { yaw: Math.PI / 4, pitch: 0.84, dist: 22 }, hour: 12 },
  { name: 'cerca', at: PLAZA, cam: { yaw: Math.PI / 4 + 0.6, pitch: 0.42, dist: DIST.min }, hour: 12 },
  { name: 'plaza-baja', at: PLAZA, cam: { yaw: Math.PI / 4, pitch: PITCH.min + 0.05, dist: 22 }, hour: 12 },
  { name: 'lejos', at: PLAZA, cam: { yaw: Math.PI / 4 + 1.2, pitch: 0.6, dist: DIST.max }, hour: 12 },
  { name: 'bosque', at: g => forest(g), cam: { yaw: Math.PI / 4, pitch: 0.84, dist: 22 }, hour: 12 },
  { name: 'bosque-baja', at: g => forest(g), cam: { yaw: Math.PI / 4 + 2, pitch: PITCH.min + 0.05, dist: 18 }, hour: 12 },
  { name: 'noche', at: PLAZA, cam: { yaw: Math.PI / 4, pitch: 0.84, dist: 22 }, hour: 23 },
  { name: 'primera', at: PLAZA, cam: { yaw: Math.PI / 4 + Math.PI, first: true }, hour: 12 },
  // (the meadow ones, at the end: the earlier ones are measured as always, in the same order and with the same behind
  // them)
  { name: 'pradera', at: g => meadow(g), cam: { yaw: Math.PI / 4, pitch: 0.84, dist: 22 }, hour: 12 },
  { name: 'pradera-lejos', at: g => meadow(g), cam: { yaw: Math.PI / 4 + 1.2, pitch: 0.6, dist: DIST.max }, hour: 12 },
  { name: 'pradera-baja', at: g => meadow(g), cam: { yaw: Math.PI / 4 + 2, pitch: PITCH.min + 0.05, dist: 18 }, hour: 12 },
  { name: 'pradera-primera', at: g => meadow(g), cam: { yaw: Math.PI / 4 + Math.PI, first: true }, hour: 12 },
  // (with the big map or the pause in front, in the square: what a frame costs while the world is not seen)
  { name: 'mapa', at: PLAZA, cam: { yaw: Math.PI / 4, pitch: 0.84, dist: 22 }, hour: 12, mode: 'map' },
  { name: 'pausa', at: PLAZA, cam: { yaw: Math.PI / 4, pitch: 0.84, dist: 22 }, hour: 12, mode: 'pause' },
  // (diving: after all the others, so those are measured as always, in the same order and with the same behind them)
  { name: 'costa', at: g => sea(g).shore, cam: { yaw: g => sea(g).yaw, pitch: 0.84, dist: 22 }, hour: 12 },
  { name: 'mar', at: g => sea(g).deep, cam: { yaw: g => sea(g).yaw + Math.PI, pitch: 0.84, dist: 22 }, hour: 12, hold: diveDown },
  // (the marked route: last, so everything before is measured as always; the same place and camera as pradera)
  { name: 'ruta', at: g => meadow(g), cam: { yaw: Math.PI / 4, pitch: 0.84, dist: 22 }, hour: 12, prep: routeOn, measure: routeCost, done: routeOff },
  // (Plan E §11: the plaza with the player and the four nearest neighbours wearing dirt, mud, wet, snow and blood, to
  // measure the grime overlay, three/grime.js; last, so the others are measured as always. Compare it with plaza)
  { name: 'plaza-sucios', at: PLAZA, cam: { yaw: Math.PI / 4, pitch: 0.84, dist: 22 }, hour: 12, hold: grimy },
].filter(s => !ONLY || ONLY.includes(s.name));

// The deep sea nearest the village, for costa and mar: on rings round the village every 32 m, the first point with the bed
// below -9 m (gen.groundAt: the world's, the same for every version of the drawing), and walking back from it towards
// the village, the first dry land: the beach, 3 m inland. yaw: the camera behind the player looking out to sea (dirOf in
// engine.js puts the camera at (sin yaw, cos yaw) from the player). Without sea in 2.5 km, the plaza (the stops say so)
let seaAt = null;
function sea(game) {
  if (seaAt) return seaAt;
  const gen = game.world.gen;
  for (let r = 64; r <= 2500 && !seaAt; r += 32) {
    const n = Math.max(8, Math.round(r * Math.PI * 2 / 32));
    for (let i = 0; i < n && !seaAt; i++) {
      const a = (i / n) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), x = CENTER.x + dx * r, y = CENTER.y + dy * r;
      if (!(gen.groundAt(x, y) < -9)) continue;
      for (let d = 1; d < 400; d++) {
        const bx = x - dx * d, by = y - dy * d;
        if (gen.groundAt(bx, by) > 0.15) { seaAt = { deep: [Math.floor(x) + 0.5, Math.floor(y) + 0.5], shore: [Math.floor(bx - dx * 3) + 0.5, Math.floor(by - dy * 3) + 0.5], yaw: Math.atan2(-dx, -dy) }; break; }
      }
    }
  }
  return (seaAt ||= { deep: PLAZA(), shore: PLAZA(), yaw: Math.PI / 4, none: true });
}
// mar: swimming, some 5.3 m below sink (the deepest the bed allows there; entities.js clamps it), every frame after the
// game has moved (with nothing held, a diver drifts up). A version without diving just swims at the surface
function diveDown(game) {
  const p = game.player;
  if (!p?.swim) return;
  p.dive = 5.3; p.sink = Math.max(p.sink || 0, 0.5);
}

// ruta: a 300 m route from the player straight away from the camera (engine.js puts it at (sin yaw, cos yaw) from the
// player, so the ribbon runs up the screen), through land marked explored (a fresh game knows only the 5×5 chunks round
// it, and unexplored stretches have no ribbon). Then it waits for the worker's path (up to ROUTE_WAIT ms); without one (a
// version whose search is not there yet, or it failed) a made-up path of the same length with gentle bends, all land, so the
// ribbon is still measured (route.madeUp). Last, frames until the ribbon's program is ready and it is fully shown
const ROUTE_M = 300, ROUTE_WAIT = 10000;
async function routeOn(game, v, frame) {
  const r = game.route, p = game.player;
  if (!r?.set || !p) return { none: true };
  const yaw = Math.PI / 4, dx = -Math.sin(yaw), dy = -Math.cos(yaw);
  for (let d = -32; d <= ROUTE_M + 48; d += 8) for (let o = -32; o <= 32; o += 16) game.explored.add(`${Math.floor((p.x + dx * d - dy * o) / CHUNK)},${Math.floor((p.y + dy * d + dx * o) / CHUNK)}`);
  r.set({ x: p.x + dx * ROUTE_M, y: p.y + dy * ROUTE_M, kind: 'point' }, { quiet: true });
  const t0 = now();
  while (r.state !== 'ready' && now() - t0 < ROUTE_WAIT) { frame(); await sleep(30); }
  const out = { state: r.state, waitMs: Math.round(now() - t0) };
  if (r.state !== 'ready') {
    const n = ROUTE_M / 4 + 1, pts = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const d = i * 4, o = Math.sin(d / 40) * 6; pts[2 * i] = p.x + dx * d - dy * o; pts[2 * i + 1] = p.y + dy * d + dx * o; }
    try { Object.assign(r, { pts, kinds: new Uint8Array(n), len: ROUTE_M, state: 'ready' }); r.version++; out.madeUp = true; }
    catch { out.madeUp = 'failed'; }
  }
  out.metres = Math.round(r.len);
  for (let i = 0; i < 120 && !(v.routeView?.compiled && v.routeView.vis >= 1); i++) { frame(); await sleep(16); }
  return out;
}
// What the ribbon costs, in the same stop: lots with it and without it, alternate (the minimum of each side, as &ab); its
// processor time per frame (cpu.ruta, from cpuSplit) and ROUTE_REBUILDS rebuilds in a row (the median and the worst)
const ROUTE_REBUILDS = 30;
async function routeCost(game, v, frame, sync, cpu) {
  const rv = v.routeView;
  if (!rv) return { shown: false };
  const on = [], off = [];
  for (let i = 0; i < Math.max(LOTS, 9); i++) {
    rv.muted = true; frame(); off.push(timeLot(frame, sync));
    rv.muted = false; rv.vis = 1; frame(); on.push(timeLot(frame, sync));
    await sleep(0);
  }
  const ms = [];
  for (let i = 0; i < ROUTE_REBUILDS; i++) { const t = now(); rv.rebuild(game, game.scene, performance.now() / 1000); ms.push(now() - t); }
  frame();
  return {
    shown: rv.mesh.visible, vertices: rv.n * 2, costMs: +(Math.min(...on) - Math.min(...off)).toFixed(2),
    cpuMs: cpu?.ruta ?? null, rebuildMs: +median(ms).toFixed(3), rebuildMaxMs: +Math.max(...ms).toFixed(3),
  };
}
function routeOff(game) { game.route?.clear?.('user'); }

// plaza-sucios: creative keeps Body inert (body.js), so the surface is put here: the player's through body.surface (what
// actors.js draws every frame), the neighbours' as a fixed surface (actors.js surfaceOf, e.grime). Looked for until four
// are near (they come in after the /tp), for two seconds of frames at most. A version without the overlay draws them clean
const GRIMY = { dirt: 0.8, mud: 0.6, wet: 0.5, wetLegs: 0, snow: 0.4, blood: 0.5, shiver: 0, sweat: 0 };
let grimyTries = 0;
function grimy(game) {
  if (grimyTries < 0 || grimyTries++ > 120) return;
  const p = game.player, A = game.view3d?.actors;
  if (!p || !A?.models) return;
  if (game.body) game.body.surface = () => GRIMY;
  const near = [...A.models].filter(([e, m]) => m.kind === 'person' && e !== p && !e.remote && Math.hypot(e.x - p.x, e.y - p.y) < 25)
    .sort(([a], [b]) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)).slice(0, 4);
  for (const [e] of near) e.grime = GRIMY;
  if (near.length >= 4) grimyTries = -1;   // (done: nothing more per frame)
}

// The chunk with the most trees near the village (always the same: the world comes from the same seed)
let forestAt = null;
function forest(game) {
  if (forestAt) return forestAt;
  const w = game.world, cx = Math.floor(CENTER.x / CHUNK), cy = Math.floor(CENTER.y / CHUNK);
  let best = -1;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) continue;   // (outside the village)
    const n = w.contentFor(cx + dx, cy + dy).objects.filter(o => ['oak', 'pine'].includes(o.kind) && !o.poi).length;
    if (n > best) { best = n; forestAt = [(cx + dx + 0.5) * CHUNK, (cy + dy + 0.5) * CHUNK]; }
  }
  return forestAt;
}

// The most meadow-like chunk near the village, to measure the grass: the one with the most tiles with grass
// (gen.grassAt, one in four) and the fewest trees, rocks or houses covering it (each one, about twelve tiles seen from
// above), counting the chunks around it too (the usual camera sees about ±12 tiles and the far one, much more); its
// own counts double. The player, on the tile with grass nearest the centre that has nothing on it. It only reads the
// world that comes from the seed and the season (fixed, SEASON): it does not depend on the drawing's version, but it
// does on the world's (gen.js), so each stop saves where it was placed and banco.py --contra warns if it does not match.
// It searches ±7 chunks: with those around they are the same ±8 forest() has already looked at, and the chunk cache
// (300) is not churned
let meadowAt = null;
function meadow(game) {
  if (meadowAt) return meadowAt;
  const w = game.world, gen = w.gen, cx = Math.floor(CENTER.x / CHUNK), cy = Math.floor(CENTER.y / CHUNK);
  const counted = new Map(), grass = (x, y) => {
    const k = `${x},${y}`;
    if (!counted.has(k)) { let n = 0; for (let ty = y * CHUNK; ty < (y + 1) * CHUNK; ty += 2) for (let tx = x * CHUNK; tx < (x + 1) * CHUNK; tx += 2) if (gen.grassAt(tx, ty) > 0) n++; counted.set(k, n); }
    return counted.get(k);
  };
  const solids = new Map(), solid = (x, y) => {   // (flowers do not cover the grass)
    const k = `${x},${y}`;
    if (!solids.has(k)) solids.set(k, w.contentFor(x, y).objects.filter(o => !o.flower));
    return solids.get(k);
  }, open = (x, y) => grass(x, y) - 3 * solid(x, y).length;
  let best = -Infinity, at = null;
  for (let dy = -7; dy <= 7; dy++) for (let dx = -7; dx <= 7; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) continue;   // (outside the village)
    const x = cx + dx, y = cy + dy;
    let score = open(x, y);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) score += open(x + i, y + j);
    if (score > best) { best = score; at = [x, y]; }
  }
  const [bx, by] = at, objs = solid(bx, by), mx = (bx + 0.5) * CHUNK, my = (by + 0.5) * CHUNK;
  let d = Infinity;
  meadowAt = [mx, my];
  for (let ty = by * CHUNK; ty < (by + 1) * CHUNK; ty++) for (let tx = bx * CHUNK; tx < (bx + 1) * CHUNK; tx++) {
    const x = tx + 0.5, y = ty + 0.5, e = Math.hypot(x - mx, y - my);
    if (e < d && gen.grassAt(tx, ty) > 0 && !objs.some(o => Math.hypot(o.x - x, o.y - y) < 1.5)) { d = e; meadowAt = [x, y]; }
  }
  return meadowAt;
}

// A test account and a new game (if ?modo=pruebas&parte=mirar has not already done it)
async function setup(game) {
  if (game.player) return;
  const key = crypto.subtle ? await crypto.subtle.importKey('raw', new Uint8Array(32).fill(7), 'AES-GCM', false, ['encrypt', 'decrypt']) : null;
  Object.defineProperties(Profile, { id: { get: () => 'banco', configurable: true }, name: { get: () => 'Banco', configurable: true }, admin: { get: () => true, configurable: true } });
  Profile.worldKey = () => Promise.resolve(key);
  Profile.store = () => Promise.resolve({ local: false, remote: null });
  Profile.storeWorld = () => Promise.resolve();
  ['s-login', 's-menu', 's-creator'].forEach(id => document.getElementById(id)?.classList.remove('show'));
  document.body.classList.add('playing');
  // (like menus.js, play: in the dark until the view says it is ready)
  const fade = document.getElementById('fade');
  fade?.classList.add('on');
  game.visiting = true;
  game.start({ player: { name: 'Banco', x: PLAZA()[0], y: PLAZA()[1], look: { ...LOOK } } });
  game.onSave = null;
  const t0 = now();
  (game.view3d.whenReady?.(2000) || Promise.resolve()).then(() => { fade?.classList.remove('on'); entered = sec(now() - t0); });
}
let entered = null;   // (seconds until uncovering on entering)
// Covered? The fade to black in front, the view held still before covering (hold) or getting ready in the dark (prep)
const covered = v => !!v.hold || !!(v.prep && !v.prep.end) || !!document.getElementById('fade')?.classList.contains('on');

export async function runBench(game) {
  const tStart = now();
  await setup(game);
  const tSetup = now();
  game.onSave = null;
  if (game.mouse) game.mouse.in = false;
  const v = game.view3d, r = v.renderer, gl = r.getContext(), px = new Uint8Array(4);
  // The benchmark runs the loop: the browser's no longer advances nor draws
  const step = game.update.bind(game), draw = game.render.bind(game);
  game.update = () => {}; game.render = () => {};
  let hold = null;   // (what a stop keeps as it is after every step: mar, the depth)
  const frame = () => { step(STEP); hold?.(game); draw(); };
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const fixRes = () => { v.resize(); v.auto = false; v.pixelRatio = PX; r.setPixelRatio(PX); r.setSize(innerWidth, innerHeight, false); };
  fixRes();
  addEventListener('resize', fixRes);
  const say = () => {};
  runCommand(game, '/gamerule doDaylightCycle false', say);
  runCommand(game, '/weather clear forever', say);
  runCommand(game, '/gamemode creative', say);   // (so nothing attacks them nor do they go hungry while measuring)
  // (the season, fixed: the game's clock takes it from the date; in the village, in the north, the one here is the
  // same)
  try { Object.defineProperty(game.days, 'season', { get: () => SEASON, configurable: true }); game.days.applySeason?.(); } catch {}
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const out = {
    gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    ua: navigator.userAgent, dpr: devicePixelRatio, px: PX, lienzo: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`,
    fecha: new Date().toISOString(), version: document.querySelector('meta[name="miniverse-version"]')?.content || '?',
    lotes: LOTS, n: N, paradas: [],
    // (in seconds since the page opens: the code arrives, the game is created, the game started, the first drawing)
    tiempos: { modulo: sec(T_MODULE), juego: sec(tStart), partida: sec(tSetup) },
  };
  // (how long each part of the code took to arrive: Three.js comes from outside)
  const res = performance.getEntriesByType('resource').filter(e => /\.js(\?|$)/.test(e.name));
  out.tiempos.three = sec(res.find(e => e.name.includes('three'))?.responseEnd || 0);
  out.tiempos.ultimoCodigo = sec(Math.max(0, ...res.map(e => e.responseEnd)));
  const tf = now(); frame(); out.tiempos.primerDibujo = sec(now()); out.tiempos.primerDibujoDura = sec(now() - tf);
  out.estacion = game.world.gen.season;
  console.log(`BANCO empieza: ${out.gpu}, lienzo ${out.lienzo}`);
  let hour = null;
  for (const s of STOPS) {
    const t0 = now();
    if (s.hour !== hour) { runCommand(game, `/time set ${String(s.hour).padStart(2, '0')}:00`, say); hour = s.hour; }
    const [x, y] = s.at(game);
    hold = s.hold || null;
    game.teleport(x, y, true);   // (like a /tp: far, in the dark if the version does it)
    Object.assign(CAM, { turn: 0, tilt: 0, zoom: 0, first: !!s.cam.first, look: 0, yaw: typeof s.cam.yaw === 'function' ? s.cam.yaw(game) : s.cam.yaw });
    if (!s.cam.first) Object.assign(CAM, { pitch: s.cam.pitch, dist: s.cam.dist });
    Object.assign(v.cam, { vel: 0, pvel: 0, zvel: 0 });
    v.snap();
    const ready = await settle(game, v, frame);
    const extra = s.prep ? await s.prep(game, v, frame) : null;   // (ruta: the route set and its ribbon shown)
    if (!out.arranque) out.arranque = sec(now());   // (from opening the page until the first stop is ready)
    // What is drawn: a frame without touching the shadow map, another redoing it whole (what is fixed and what moves)
    // and a normal one (only what moves, if the version keeps what is fixed)
    noShadows(v); frame();
    const main = { ...v.lastInfo };
    allShadows(v); frame();
    const all = { ...v.lastInfo };
    // (so a repaint of what is fixed does not slip in: something pending in the world, the safety net. If there is one even
    // so, it repeats)
    const quiet = () => { if (v.shadows) { v.shadows.pending = false; v.shadows.lastStaticT = performance.now(); } return v.shadows?.nStatic; };
    const n0 = quiet(); frame();
    if (v.shadows && v.shadows.nStatic !== n0) { quiet(); frame(); }
    const moving = { ...v.lastInfo };
    const parts = breakdown(v, frame);
    if (s === STOPS[0]) for (let i = 0; i < 3; i++) { timeLot(frame, sync); await sleep(0); }   // (warming up: the first batch always comes out worse)
    // (the map or the pause, in front: the game decides what it draws; the view, still as it was)
    if (s.mode) { game.mode = s.mode; frame(); }
    // How long it takes: batches of N frames as in the game (shadows every two) and others without redoing the shadows
    // (and apart, how long advancing the game takes and how long queuing the drawing takes, without waiting for the
    // graphics card)
    const lots = [], flat = [], up = [], dr = [];
    for (let i = 0; i < LOTS; i++) {
      let a = 0, b = 0;
      lots.push(timeLot(() => { const t = now(); step(STEP); hold?.(game); const t2 = now(); draw(); a += t2 - t; b += now() - t2; }, sync));
      up.push(a / N); dr.push(b / N);
      flat.push(timeLot(() => { noShadows(v); frame(); }, sync));
      await sleep(0);
    }
    const cpu = cpuSplit(v, frame);
    if (extra && s.measure && !extra.none) Object.assign(extra, await s.measure(game, v, frame, sync, cpu));
    if (Q.get('diag') === 'programas') {   // (which materials make Three pick a program again every frame)
      const count = new Map(), users = new Map();
      v.scene.traverse(o => { if (!o.material) return; for (const m of [].concat(o.material)) {
        if (!users.has(m)) { users.set(m, new Set()); const f = m.customProgramCacheKey; m.customProgramCacheKey = function () { count.set(m, (count.get(m) || 0) + 1); return f.call(this); }; m.__f = f; }
        users.get(m).add(`${o.isSkinnedMesh ? 'esqueleto' : o.isInstancedMesh ? 'instancias' : 'malla'}${o.receiveShadow ? '+recibe' : ''}${o.castShadow ? '+da' : ''}`);
      } });
      for (let i = 0; i < 10; i++) frame();
      const top = [...count].sort((a, b) => b[1] - a[1]).slice(0, 12);
      for (const [m, n] of top) console.log(`BANCO programas: ${(n / 10).toFixed(1)}/fotograma  ${m.type} ${m.name || ''} color=${m.color?.getHexString?.() || ''} map=${!!m.map} vc=${m.vertexColors} usos=${[...users.get(m)].join(',')}`);
      for (const m of users.keys()) { m.customProgramCacheKey = m.__f; delete m.__f; }
    }
    if (Q.get('perfil') && s === STOPS[0]) {   // (banco.py --perfil: Chrome's profiler, during a few batches)
      console.log('BANCO perfil: empieza'); await sleep(1500);
      for (let i = 0; i < 4; i++) { timeLot(frame, sync); await sleep(0); }
      console.log('BANCO perfil: acaba'); await sleep(1500);
    }
    // (in the same page, without the noise of comparing two Chromes)
    let ab = null;
    if (Q.get('ab')) {
      // (&ab=grupos,luces…: what each thing costs, removing it in batches alternating with everything on; what comes
      // out is how many ms are saved without it)
      // (with the minimum of each side: outside load that uses the graphics card in bursts can only add time, never
      // take it away)
      ab = {};
      for (const [k, set] of variants(v, Q.get('ab').split(','))) {
        const on = [], off = [];
        for (let i = 0; i < Math.max(LOTS, 9); i++) { set(false); frame(); off.push(timeLot(frame, sync)); set(true); frame(); on.push(timeLot(frame, sync)); await sleep(0); }
        ab[k] = +(Math.min(...on) - Math.min(...off)).toFixed(1);
      }
      console.log(`BANCO ${s.name}: cuesta (ms) ` + Object.entries(ab).map(([k, x]) => `${k} ${x}`).join(', '));
    }
    parts.contadores = counters(v, frame);
    const ms = median(lots), stop = {
      name: s.name, at: [+x.toFixed(1), +y.toFixed(1)], llamadas: main.calls, triangulos: main.triangles, llamadasSombra: all.calls - main.calls, triangulosSombra: all.triangles - main.triangles,
      llamadasSombraMovil: moving.calls - main.calls, triangulosSombraMovil: moving.triangles - main.triangles,
      ms: +ms.toFixed(1), fps: +(1000 / ms).toFixed(1), msSinSombra: +median(flat).toFixed(1), min: +Math.min(...lots).toFixed(1), max: +Math.max(...lots).toFixed(1),
      avanzar: +median(up).toFixed(2), encargar: +median(dr).toFixed(2), preparar: sec(now() - t0), ...ready, desglose: parts, cpu, ...(ab && { ab }),
      // (if the version has them: the people counters the game itself keeps)
      ...(v.actors.stats && typeof v.actors.stats === 'object' && { personas: { ...v.actors.stats, ...(Number.isFinite(v.actorsMs) && { ms: +v.actorsMs.toFixed(2) }) } }),
    };
    if (s.mode) { stop.modo = s.mode; game.mode = 'play'; }
    if (extra) { stop.route = extra; console.log(`BANCO ${s.name}: route ${JSON.stringify(extra)}`); }
    if (s.hold || s.name === 'costa') { stop.bajoAgua = !!v.under; stop.hondo = +(game.world.gen.groundAt(x, y)).toFixed(1); if (sea(game).none) stop.sinMar = true; }
    out.paradas.push(stop);
    console.log(`BANCO ${s.name}: ${stop.ms} ms (${stop.fps} fps), sin sombras ${stop.msSinSombra} ms; ${stop.llamadas} llamadas + ${stop.llamadasSombra} de sombra (${stop.llamadasSombraMovil} de lo móvil); ${Math.round(stop.triangulos / 1000)} k + ${Math.round(stop.triangulosSombra / 1000)} k triángulos`);
    // The screenshot, right after drawing (afterwards the canvas is cleared)
    frame();
    const img = r.domElement.toDataURL('image/jpeg', 0.85);
    await post('/banco/captura', { parada: s.name, img });
    s.done?.(game);
  }
  CAM.first = false; hold = null;
  out.entrada = entered;
  // Unfocused: with the game's real loop (requestAnimationFrame), how many drawings per second and how much processor
  // drawing takes, with focus and without it (a blur event, as when switching to another window)
  if (!ONLY || ONLY.includes('sinfoco')) {
    game.update = step; game.render = draw;
    const P = game.perf, look = async () => {
      const d0 = v.drawn, f0 = P?.frames, w0 = P?.draw, t0 = now();
      await sleep(3000);
      const T = (now() - t0) / 1000;
      return { dibujosPorSegundo: +((v.drawn - d0) / T).toFixed(1), fotogramasPorSegundo: P ? +((P.frames - f0) / T).toFixed(1) : null, msDibujoPorSegundo: P ? +((P.draw - w0) / T).toFixed(0) : null };
    };
    await sleep(500);
    const con = await look();
    dispatchEvent(new Event('blur'));
    await sleep(300);
    const sin = await look();
    dispatchEvent(new Event('focus'));
    game.update = () => {}; game.render = () => {};
    out.sinFoco = { conFoco: con, sinFoco: sin };
    console.log(`BANCO sin foco: ${con.dibujosPorSegundo} → ${sin.dibujosPorSegundo} dibujos por segundo; dibujar, ${con.msDibujoPorSegundo} → ${sin.msDibujoPorSegundo} ms por segundo`);
  }
  out.programas = r.info.programs?.length ?? null;
  // (what was compiled before painting it and what waited for its programs, see engine.js, gate; and the parts the address
  // leaves as before, see opciones.js: so a measurement says what it was taken with)
  if (v.gateStats) out.precompilado = Object.fromEntries(Object.entries(v.gateStats).map(([k, x]) => [k, typeof x === 'number' ? Math.round(x) : x]));
  out.apagadas = apagadas();
  out.geometrias = r.info.memory.geometries;
  out.texturas = r.info.memory.textures;
  out.memoria = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  // (the real video memory: what the textures and the buffers ask for, see three/vram.js; the versions without it, nothing)
  { const m = vramMB(r); if (m) { out.vramMB = m.tex; out.buferesMB = m.rb; if (m.geo !== null) out.geometriaMB = m.geo; } }
  // (the relief: how many blocks came from what was saved and how many were computed, and how long each one took; with
  // banco.py --mismo-perfil, the first round comes out cold and the rest warm, as when reloading the page)
  if (v.terrain?.stats) out.relieve = Object.fromEntries(Object.entries(v.terrain.stats).map(([k, x]) => [k, Math.round(x * 10) / 10]));
  out.total = +(now() / 1000).toFixed(1);
  console.log('BANCO ' + JSON.stringify(out));
  await post('/banco', out);
  show(out);
  return out;
}

// Which group each drawn thing belongs to (ground, houses, nature, far things, people…): that of the nearest known root
// going up (the grass goes inside nature and the grass wins: the innermost is looked at first)
function labeler(v) {
  const L = new Map(), put = (o, name) => { if (o) L.set(o, name); };
  put(v.terrain.group, 'suelo'); put(v.terrain.water.group, 'agua'); put(v.sky, 'cielo');
  put(v.world.group, 'mundo, otros'); put(v.world.spin, 'trozos');
  for (const c of v.world.chunks.values()) put(c.group, 'trozos');
  for (const b of v.world.nature.values()) { put(b.group, 'naturaleza'); put(b.ground, 'hierba'); }
  for (const g of v.world.far.values()) put(g, 'lejanos');
  for (const r of v.world.regions.values()) { put(r.roof, 'tejados'); put(r.ceil, 'tejados'); }
  put(v.world.villageGroup, 'pueblo');
  put(v.actors.group, 'actores, otros');
  for (const m of v.actors.models.values()) put(m.root, groupOf(m));
  put(v.fx.group, 'efectos'); put(v.arrows?.group, 'flechas'); put(v.viewmodel, 'en la mano');
  const memo = new Map();
  return o => {
    let k = memo.get(o);
    if (k === undefined) { k = 'otros'; for (let p = o; p; p = p.parent) if (L.has(p)) { k = L.get(p); break; } memo.set(o, k); }
    return k;
  };
}

// The group of a person, an animal or a monster (the night ones, apart: otherwise they count as animals)
const groupOf = m => m.kind === 'person' || m.kind === 'baby' ? 'personas' : m.kind === 'monster' ? 'monstruos' : 'animales';

// How many triangles a call really draws, with the same counts as Three (r160, renderBufferDirect and
// WebGLInfo): only the stretch drawRange asks for (the levels of detail draw the start of the geometry), the
// group's if the mesh carries several materials, and per instance. -1 if Three cuts it without drawing (it does not
// count as a call); 0 if they are lines or points
function trianglesOf(geometry, material, object, group) {
  const index = geometry.index, pos = geometry.attributes.position, R = geometry.drawRange;
  let start = R.start, end = R.start + R.count;
  if (group) { start = Math.max(start, group.start); end = Math.min(end, group.start + group.count); }
  if (index) { start = Math.max(start, 0); end = Math.min(end, index.count); }
  else if (pos) { start = Math.max(start, 0); end = Math.min(end, pos.count); }
  const n = end - start, inst = instancesOf(geometry, object);
  if (n < 0 || n === Infinity || inst === 0) return -1;   // (with no instances, Three does not get to draw it either)
  if (!(object.isMesh || object.isSprite) || material.wireframe) return 0;
  return Math.round(n / 3 * inst);
}
const instancesOf = (geometry, object) => object.isInstancedMesh ? object.count
  : geometry.isInstancedBufferGeometry ? Math.min(geometry.instanceCount, geometry._maxInstanceCount ?? Infinity) : 1;

// Replaces a function of an object with another made from it (make(f)) and notes in undo how to leave it as it was
function patch(obj, name, make, undo) {
  if (!obj || typeof obj[name] !== 'function') return;
  const own = Object.prototype.hasOwnProperty.call(obj, name), f = obj[name];
  obj[name] = make(f);
  undo.push(() => { if (own) obj[name] = f; else delete obj[name]; });
}

// What is drawn in each call, by groups (ground, houses, nature, far things, people…), in the normal pass and in
// the shadow map's: a frame that redoes the shadows, noting each call and what it draws
function breakdown(v, frame) {
  const labelOf = labeler(v), r = v.renderer, out = { principal: {}, sombra: {} }, undo = [];
  patch(r, 'renderBufferDirect', orig => function (camera, scene, geometry, material, object, group) {
    const n = trianglesOf(geometry, material, object, group);
    if (n < 0) return orig.apply(this, arguments);   // (it is cut without drawing: it does not count)
    const into = camera.isOrthographicCamera && camera !== v.camera ? out.sombra : out.principal, k = labelOf(object), e = (into[k] ||= [0, 0]);
    e[0]++; e[1] += n;
    return orig.apply(this, arguments);
  }, undo);
  try { allShadows(v); frame(); } finally { for (const u of undo.reverse()) u(); }
  return out;   // group → [calls, triangles]
}

// Counters of a few normal frames, as in the game (without forcing the shadows or timing anything), to see
// why what it takes changes: how many people, animals and monsters get drawn (those that pass the camera's
// culling), in the normal pass and in the shadow one; in how many frames the shadow map is redone and with how many
// calls and triangles; how many instances are drawn per group (the grass clumps, the trees…) and what there is on the
// graphics card. It goes after measuring the stop, so it does not change what was measured
const COUNT_N = 12;   // (even: without the cache of what is fixed, the shadows are redone every two frames)
function counters(v, frame) {
  const labelOf = labeler(v), r = v.renderer, undo = [];
  const owner = new Map(), memo = new Map();
  for (const m of v.actors.models.values()) owner.set(m.root, m);
  const modelOf = o => {
    let m = memo.get(o);
    if (m === undefined) { m = null; for (let p = o; p; p = p.parent) if (owner.has(p)) { m = owner.get(p); break; } memo.set(o, m); }
    return m;
  };
  const main = new Set(), shade = new Set();
  let depth = 0;
  const sh = { fotogramas: 0, pasadas: 0, llamadas: 0, triangulos: 0 }, inst = {}, seen = { personas: 0, personasSombra: 0, animales: 0, animalesSombra: 0, monstruos: 0, monstruosSombra: 0 };
  // (a shadow pass that draws something is a repaint: with the cache of what is fixed, the one with only what moves
  // counts too)
  patch(r.shadowMap, 'render', orig => function (...a) {
    const c0 = sh.llamadas;
    depth++;
    try { return orig.apply(this, a); } finally { if (--depth === 0 && sh.llamadas > c0) sh.pasadas++; }
  }, undo);
  patch(r, 'renderBufferDirect', orig => function (camera, scene, geometry, material, object, group) {
    const n = trianglesOf(geometry, material, object, group);
    if (n >= 0) {
      if (depth) { sh.llamadas++; sh.triangulos += n; }
      else if (object.isInstancedMesh) { const k = labelOf(object); inst[k] = (inst[k] || 0) + object.count; }
      const m = modelOf(object);
      if (m) (depth ? shade : main).add(m);
    }
    return orig.apply(this, arguments);
  }, undo);
  const fixed0 = v.shadows?.nStatic;
  try {
    for (let i = 0; i < COUNT_N; i++) {
      main.clear(); shade.clear();
      const c0 = sh.llamadas;
      frame();
      if (sh.llamadas > c0) sh.fotogramas++;
      for (const m of main) seen[groupOf(m)]++;
      for (const m of shade) seen[groupOf(m) + 'Sombra']++;
    }
  } finally { for (const u of undo.reverse()) u(); }
  const per = x => +(x / COUNT_N).toFixed(2), models = [...v.actors.models.values()];
  const tally = list => ({ modelos: list.length, encendidos: list.filter(m => m.root.visible).length });
  return {
    fotogramas: COUNT_N,
    personas: { ...tally(models.filter(m => groupOf(m) === 'personas')), dibujadas: per(seen.personas), enSombra: per(seen.personasSombra) },
    animales: { ...tally(models.filter(m => groupOf(m) === 'animales')), dibujados: per(seen.animales), enSombra: per(seen.animalesSombra) },
    monstruos: { ...tally(models.filter(m => groupOf(m) === 'monstruos')), dibujados: per(seen.monstruos), enSombra: per(seen.monstruosSombra) },
    sombras: { rehechasPorFotograma: per(sh.fotogramas), pasadasPorFotograma: per(sh.pasadas), llamadasPorFotograma: per(sh.llamadas), triangulosPorFotograma: Math.round(sh.triangulos / COUNT_N),
      // (with the cache of what is fixed: in how many frames what is fixed is repainted; the rest only carry what
      // moves)
      ...(fixed0 !== undefined && { fijoPorFotograma: per(v.shadows.nStatic - fixed0) }) },
    instancias: Object.fromEntries(Object.entries(inst).map(([k, n]) => [k, Math.round(n / COUNT_N)])),
    memoria: { geometrias: r.info.memory.geometries, texturas: r.info.memory.textures, programas: r.info.programs?.length ?? null, vramMB: vramMB(r)?.tex ?? null },
  };
}
// The graphics card's MB that vram.js notes in the game's context (textures and drawing buffers), or null if it does not
// have it.
// Without importing it: banco.py --contra runs this file through versions that do not have it
function vramMB(r) {
  const V = r.getContext().__vram;
  if (!V) return null;
  let t = 0, b = 0, g = 0;
  for (const e of V.tex.values()) t += e.bytes;
  for (const x of V.rb.values()) b += x;
  for (const x of V.buf?.values() || []) g += x;   // (the geometry's buffers: versions before 2026-12-06 do not count them)
  return { tex: Math.round(t / 104857.6) / 10, rb: Math.round(b / 104857.6) / 10, geo: V.buf ? Math.round(g / 104857.6) / 10 : null };
}

// Where each frame's processor time goes (without waiting for the graphics card), by parts of the drawing: N
// frames with each part timed; inside Three, the matrices and the shadow map apart
function cpuSplit(v, frame) {
  const parts = {}, undo = [];
  const wrap = (obj, name, label) => patch(obj, name, f => function (...a) { const t = now(); try { return f.apply(this, a); } finally { parts[label] = (parts[label] || 0) + now() - t; } }, undo);
  wrap(v, 'updateSky', 'cielo'); wrap(v, 'updateCamera', 'cámara'); wrap(v.terrain, 'update', 'suelo'); wrap(v.world, 'update', 'mundo');
  // (inside the world; the signatures also go inside the chunks and nature. What a version does not have does not show)
  wrap(v.world, 'updateNature', 'mundo: naturaleza'); wrap(v.world, 'updateGrass', 'mundo: hierba'); wrap(v.world, 'updateFar', 'mundo: lejanos');
  wrap(v.world, 'updateRegions', 'mundo: casas'); wrap(v.world, 'updateFade', 'mundo: desvanecer'); wrap(v.world, 'signature', 'mundo: firmas');
  // (the shader programs requested before painting what is new and what waits for its own: see engine.js, gate)
  if (v.gate) { wrap(v, 'gate', 'programas'); wrap(v, 'openGates', 'programas'); }
  wrap(v.routeView, 'update', 'ruta');   // (the marked route's ribbon, once there is one: three/route3d.js)
  wrap(v.actors, 'update', 'actores'); wrap(v.fx, 'update', 'efectos'); wrap(v, 'updateLights', 'luces'); if (v.glow) wrap(v.glow, 'update', 'luz de noche'); wrap(v, 'updateViewmodel', 'en la mano');
  wrap(v.renderer, 'render', 'three'); wrap(v.scene, 'updateMatrixWorld', 'three: matrices'); wrap(v.renderer.shadowMap, 'render', 'three: sombras');
  wrap(v.renderer, 'renderBufferDirect', 'three: llamadas');   // (inside each call: program, uniforms and drawing)
  wrap(v, 'render', 'total');
  try { for (let i = 0; i < N; i++) frame(); } finally { for (const u of undo.reverse()) u(); }
  const out = {};
  for (const [k, t] of Object.entries(parts)) out[k] = +(t / N).toFixed(2);
  return out;   // part → ms per frame
}

// What can be removed to see what it costs: set(true) leaves it as in the game, set(false) removes it
function variants(v, want) {
  const out = [], hide = list => on => { for (const o of list) o.visible = on; };
  if (want.includes('grupos') || want.includes('personas')) {
    const G = new Map(), put = (k, o) => { if (o) { if (!G.has(k)) G.set(k, []); G.get(k).push(o); } };
    for (const c of v.world.chunks.values()) put('casas y objetos', c.group);
    for (const r of v.world.regions.values()) { put('casas y objetos', r.roof); put('casas y objetos', r.ceil); }
    for (const b of v.world.nature.values()) put('naturaleza', b.group);
    for (const g of v.world.far.values()) put('lejanos', g);
    put('pueblo', v.world.villageGroup); put('suelo', v.terrain.group); put('agua', v.terrain.water.group); put('efectos', v.fx.group);
    // (the people and the animals, inside: their root is switched on and off by the game, blinking if they are hit)
    for (const m of v.actors.models.values()) for (const o of m.root.children) put(groupOf(m), o);
    for (const [k, list] of G) if (want.includes('grupos') || want.includes(k)) out.push([k, hide(list)]);
  }
  if (want.includes('luces')) out.push(['luces de cerca', hide(v.pool)]);
  // (the far trees as impostors against the simple ones from before: everything far is redone on switching)
  if (want.includes('impostores')) out.push(['impostores', on => v.world.setImpostors(on)]);
  // (resX: how much is saved lowering the benchmark's resolution to ×X)
  for (const w of want) if (/^res[\d.]+$/.test(w)) {
    const x = +w.slice(3), r = v.renderer;
    out.push([`bajar a ×${x}`, on => { r.setPixelRatio(on ? PX : x); r.setSize(innerWidth, innerHeight, false); }]);
  }
  if (want.includes('cielo')) out.push(['cielo', hide([v.sky])]);
  if (want.includes('cielo-primero')) out.push(['cielo al final (no al principio)', on => { v.sky.renderOrder = on ? -1 : 1e6; }]);
  if (want.includes('sombra')) out.push(['mapa de sombras', on => { v.renderer.shadowMap.enabled = on; v.scene.traverse(o => { const m = o.material; if (m) for (const x of [].concat(m)) x.needsUpdate = true; }); }]);
  return out;
}

// A batch of N frames, waiting for the graphics card at the start and at the end: how long each one takes, in ms
function timeLot(fn, sync) {
  sync();
  const t0 = now();
  for (let i = 0; i < N; i++) fn();
  sync();
  return (now() - t0) / N;
}

// Draw until everything around is made: the ground (a separate thread works it out) and what is assembled little by
// little
async function settle(game, v, frame) {
  const T = v.terrain, size = () => { let n = 0; v.scene.traverse(() => n++); return n; };
  let last = -1, same = 0, worst = 0, i = 0, slow = 0, seen = 0, seenSlow = 0, hidden = 0;
  for (; i < 900; i++) {
    const t = now(), dark = covered(v);
    frame();
    const d = now() - t;
    worst = Math.max(worst, d); if (d > 500) slow += d;
    if (dark) hidden += d; else { seen = Math.max(seen, d); if (d > 500) seenSlow += d; }   // (what is seen: with nothing in front)
    if (i % 3 === 0) await sleep(0);
    if (i % 10 === 9) {
      const n = size();
      const I = v.world.useImpostors ? v.world.impostors : null, baked = !I || I.ready || I.season === -2;   // (and the impostors, baked)
      same = n === last && !T.pending.size && !T.jobs.size && baked && !covered(v) ? same + 1 : 0;
      last = n;
      if (same >= 3 && i >= 60) break;
    }
  }
  // (how many frames were needed, the worst and what those over half a second added up to: compiling, assembling)
  return { fotogramas: i + 1, peor: Math.round(worst), parones: sec(slow), peorVisto: Math.round(seen), paronesVistos: sec(seenSlow), tapado: sec(hidden), objetos: last };
}

async function post(path, body) {
  try { await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch {}
}

// The result on screen (when opened by hand), with a button to copy it
function show(out) {
  const box = document.createElement('div'), pre = document.createElement('pre'), copy = document.createElement('button');
  box.style.cssText = 'position:fixed;inset:12px;z-index:200;overflow:auto;padding:14px;background:rgba(10,8,6,.88);color:#f4ead8;font:13px/1.45 ui-monospace,monospace;border-radius:8px';
  const rows = out.paradas.map(p => { const c = p.desglose?.contadores;
    return `${p.name.padEnd(16)} ${String(p.ms).padStart(6)} ms ${String(p.fps).padStart(5)} fps  sin sombras ${String(p.msSinSombra).padStart(6)}  llamadas ${p.llamadas}+${p.llamadasSombra}${p.llamadasSombraMovil !== undefined ? ` (móvil ${p.llamadasSombraMovil})` : ''}  triángulos ${Math.round(p.triangulos / 1000)}k+${Math.round(p.triangulosSombra / 1000)}k` +
      (c ? `  personas ${c.personas.dibujadas}/${c.personas.modelos}  sombras ${c.sombras.rehechasPorFotograma}/fotograma` + (c.sombras.fijoPorFotograma !== undefined ? ` (fijo ${c.sombras.fijoPorFotograma})` : '') : ''); });
  pre.textContent = [`Banco · ${out.version} · ${out.gpu}`, `lienzo ${out.lienzo} (px ${out.px}, pantalla ×${out.dpr}) · listo en ${out.arranque} s · ${out.programas} programas`, '', ...rows].join('\n');
  pre.style.cssText = 'margin:0;white-space:pre-wrap';
  copy.textContent = 'Copiar el resultado';
  copy.style.cssText = 'margin-top:12px;padding:8px 14px;font-size:15px';
  copy.onclick = () => navigator.clipboard?.writeText(JSON.stringify(out)).then(() => { copy.textContent = 'Copiado'; }, () => { copy.textContent = 'No se ha podido copiar'; });
  box.append(pre, copy);
  document.body.append(box);
}
