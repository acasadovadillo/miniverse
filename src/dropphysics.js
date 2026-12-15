// Dropped things with physics (ROADMAP «Objetos con físicas reales > Soltar y coger en cualquier sitio»; switch soltarfisica,
// ?soltarfisica=0: the old drop, a bounce on the spot where it is put and a slow spin floating over the ground).
//
// What is dropped or thrown (gather.js throwOut, Q) leaves the hand with the player's facing and speed, falls with gravity,
// bounces off the ground losing most of its speed, slides or rolls down a slope and stops on flat ground. It hits walls,
// houses, trees, fences and furniture (the scene's colliders, physics.js collide) and comes to rest on top of a table, a
// crate or a rock if it lands there (a free-placed thing's box has its height: world/fit.js placeBoxes; a rock its dome:
// entities.js floorAt; a bed its mattress). In water a light thing (less dense than water, or wood) floats and drifts to a
// stop; a heavy one (metal, stone, glass) sinks slowly to the bottom. Once at rest it sleeps: nothing is computed for it
// until something moves it (the pickup's pull, the ground changed under it).
//
// The state lives in d.ph (never saved as it is): { h: the height of its bottom (m, as the scene's ground), vx, vy, vz (m/s),
// awake, rest (s slow), life (s awake), on: 0 ground, 1 on top of something, 2 floating, 3 sunk; rel: its height over the
// ground when asleep; cols: the colliders near (refreshed every COLS_S s or COLS_M m) }. The save keeps rel (groundsave.js),
// so a thing that came to rest on a table is on the table again after a restart.
import { apagada } from './opciones.js';
import { WATER_Y, dxOf } from './world/planet.js';
import { ITEMS } from './items.js';
import { weightOf, volOf } from './carry-items.js';
import { collide } from './physics.js';
import { floorAt } from './entities.js';
import { Audio } from './audio.js';

export const DROP_PHYS_ON = !apagada('soltarfisica');

const G = 9.8;                 // m/s²
const R = 0.12;                // m: the radius a thing on the ground takes (against walls)
const OLD_Z = 24;              // the old drop's z and vz were in 1/24 m (gather.js): a drop from before starts from them
const BOUNCE = 0.32, MIN_BOUNCE = 1.1;   // what is left of the speed into the ground after a bounce; below it (m/s) no bounce
const WALL_E = 0.3, WALL_T = 0.75;       // off a wall: what is left of the speed into it, and along it
const MU = 0.55, MU_ROLL = 0.06;         // friction (slides) and rolling resistance (round things), as a part of G
const ROLL_K = 5 / 7;                    // a rolling ball goes down a slope at 5/7 of what slides freely
const STOP_V = 0.04, REST_S = 0.25, MAX_AWAKE = 20;   // m/s, s still before it sleeps, s awake at most
const STEP = 0.1;              // m: what a thing on the ground climbs (a ledge of the terrain, a floor's edge) instead of stopping
const WATER_DRAG = 2.2, WATER_DRAG_V = 6;   // 1/s in water, along and up and down
const FLOAT_IN = 0.04;         // m a floating thing sits under the surface
const SINK_G = 0.5;            // a sinking thing falls at this part of G (what the water holds up)
const TILE_TOP = 0.8, TILE_MOST = 3.1;   // m: a furniture box placed by tiles whose height is not known (c.tall: scenes.js heightOf), and its widest side
const LOW_TOP = 1;             // m: a fence's or a hitching post's height when it says none
const COLS_S = 0.5, COLS_M = 1;
const SUB = 1 / 60;            // s: the longest step
const WAKE_R = 16;             // m: asleep, what is this near the player looks again when something was built or dug

// Round things roll; the rest slide
const ROLLS = new Set(['pelota', 'manzana', 'pear', 'coco', 'calabaza', 'cabbage', 'potato', 'huevo', 'huevo_pato', 'huevo_oro', 'bayas', 'cherry', 'pearl', 'seashell', 'piedra']);
// Metals, stone and glass sink whatever their packed volume says; wood floats
const SINKS = /hierro|_oro$|^oro$|lingote|cobre|piedra|espada|hammer|wrench|knife|rifle|shotgun|cartridge|shell$|herraduras|engine|spare_tyre|glass|frasco|calavera|ring|gem|anvil|yunque/;
const FLOATS = new Set(['madera', 'tablas', 'pelota', 'coco', 'straw', 'heno', 'plumas', 'fibra', 'cuerda', 'corcho', 'barca']);
// Raw meat, its fat and its hide stay at the surface: what is shot over deep water can be picked up from a boat or swimming
const CARCASS = /^carne_|^seal_(meat|blubber)$|^piel$/;
const floatsMemo = new Map();
export function floats(id) {
  let f = floatsMemo.get(id);
  if (f === undefined) {
    const d = ITEMS[id];
    f = FLOATS.has(id) || CARCASS.test(id) || (!SINKS.test(id) && !d?.gem && !d?.armor && !(d?.tool && !/madera|wood/.test(id)) && weightOf(id) / Math.max(0.001, volOf(id)) < 1);
    floatsMemo.set(id, f);
  }
  return f;
}

// What it is made of, for the sound of its fall (Audio.dropped)
const WOODEN = /^(madera|tablas|oar|arco|flecha|cana|cana_fibra|red|landing_net|rod_rest|antorcha|barca|splint|cepillo|dice|tile_box|coco|fish_trap)$|madera|wood|plank|_log$/;
const METAL = /hierro|_oro$|^oro$|lingote|cobre|espada|hammer|wrench|knife|rifle|shotgun|cartridge|shotgun_shell|herraduras|engine|regadera|brujula|compass|ring$|yunque|anvil|fuel_can|canteen|horquillas|^spoon$|^jig$|^moneda|(^|_)key$/;
const STONY = /piedra|stone|carbon$|fosil|calavera|hueso|^asta$|brick|seashell|mussel/;
const GLASSY = /glass|frasco|pocion|disinfectant|cloche|pearl|lamp_unit/;
const madeMemo = new Map();
export function madeOf(id) {
  let m = madeMemo.get(id);
  if (m === undefined) {
    const d = ITEMS[id];
    m = (d?.wear && !d.armor) || /^huevo|cuero|leather|lana/.test(id) ? 'soft' : WOODEN.test(id) ? 'wood' : GLASSY.test(id) ? 'glass' : d?.armor || METAL.test(id) ? 'metal' : STONY.test(id) || d?.gem ? 'stone' : d?.tool ? 'wood' : d?.weapon ? 'metal' : 'soft';
    madeMemo.set(id, m);
  }
  return m;
}
// The sound of one hitting what is under it at v m/s: only near the player, and one every IMPACT_MS at most (several thrown
// together land together)
const HEAR = 14, IMPACT_MS = 70, IMPACT_V = 1.2;
let lastImpact = -1e9;
function impact(game, d, ph, sc, v) {
  const p = game.player;
  if (v < IMPACT_V || !p || game.scene !== sc) return;
  const far = Math.hypot(dxOf(d.x, p.x), d.y - p.y), now = performance.now();
  if (far > HEAR || now - lastImpact < IMPACT_MS) return;
  lastImpact = now;
  const kg = weightOf(d.id) * Math.min(6, d.count || 1);
  Audio.dropped(madeOf(d.id), Math.min(1, v / 5) * (0.4 + 0.6 * Math.min(1, kg / 2)) * (1 - far / HEAR), kg, ph.on === 1 || sc?.kind !== 'world' || (sc.levelAt?.(d.x, d.y) ?? null) !== null);   // (hard: on something, inside, or on a built floor)
}

// The ground at (x, y) in a scene: what is built, dug or natural (the world), a cave's floor
export function groundAt(sc, x, y) {
  if (sc?.surfaceAt) return sc.surfaceAt(x, y);
  return sc?.floorY ? sc.floorY(x, y) : 0;
}
const waterAt = (sc, x, y) => (sc?.waterDepth ? sc.waterDepth(x, y) > 0 : false);

// A collider as something a thing at rel m over the ground meets: its top (Infinity: it is a wall all the way up), or -1 if
// it does not count (dug ground, a pond's edge, people, what is above or below)
function topOf(c, rel) {
  if (c.dig || c.pond || c.npc !== undefined || c.player || c.stair || c.deck !== undefined || c.spiral || c.gallery) return -1;
  if (c.zmax !== undefined && rel > c.zmax) return -1;
  if (c.zmin !== undefined && rel < c.zmin) return -1;
  if (c.mattress) return c.mattress.h;
  if (c.obb) return c.obb.y1 ?? Infinity;
  if (c.wall || c.vehicle) return Infinity;
  if (c.low) return c.rail ?? LOW_TOP;
  if (c.x0 !== undefined && !c.r && !c.rx && c.x1 - c.x0 <= TILE_MOST && c.y1 - c.y0 <= TILE_MOST) return c.tall ?? TILE_TOP;
  return Infinity;   // (a trunk, a post, a well: a wall)
}
// Is (x, y) over c's footprint (for resting on its top)?
function over(c, x, y) {
  const b = c.obb;
  if (b) { const dx = x - b.x, dy = y - b.y; return Math.abs(dx * b.ux + dy * b.uy) <= b.hx && Math.abs(dx * b.vx + dy * b.vy) <= b.hy; }
  if (c.x0 !== undefined) return x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1;
  return false;
}
// The support under a thing at (x, y), rel m over the ground: the highest top under it no higher than rel + STEP (m over
// the ground)
function supportAt(sc, cols, x, y, rel) {
  let s = 0;
  if (cols) {
    for (const c of cols) {
      if (c.top !== undefined && !c.spiral && !c.gallery && c.r !== undefined) continue;   // (the rocks: floorAt below)
      const t = topOf(c, rel);
      if (t < 0 || t === Infinity || t > rel + STEP || t <= s || !over(c, x, y)) continue;
      s = t;
    }
    const rock = rocksUnder(cols, x, y, rel);
    if (rock > s && rock <= rel + STEP) s = rock;
  }
  const up = sc?.upperFloor?.(x, y, rel);
  if (up != null && up <= rel + STEP && up > s) s = up;
  return s;
}
const ROCKS = [];
function rocksUnder(cols, x, y, rel) {
  ROCKS.length = 0;
  for (const c of cols) if (c.top !== undefined && c.r !== undefined && !c.spiral && !c.gallery && Math.abs(c.x - x) < c.r + 0.3 && Math.abs(c.y - y) < c.r + 0.3) ROCKS.push(c);
  const h = ROCKS.length ? floorAt(x, y, ROCKS, rel) : 0;
  ROCKS.length = 0;
  return h;
}

const ONE = [null], Q = { x: 0, y: 0 };
// Push the thing out of what it went into at rel m over the ground, bouncing its speed off it. true if it hit something
function walls(sc, ph, d, rel) {
  let hit = false;
  if (!sc?.waterDepth && sc?.blocked?.(d.x, d.y)) {   // (a cave's rock: back where it was)
    d.x = ph.px; d.y = ph.py; ph.vx *= -WALL_E; ph.vy *= -WALL_E; return true;
  }
  const cols = ph.cols;
  if (!cols) return false;
  for (const c of cols) {
    if (c.top !== undefined && c.r !== undefined && !c.spiral && !c.gallery) {   // (a rock: a wall only where its dome is over the thing)
      const dd = Math.hypot(d.x - c.x, d.y - c.y);
      if (dd >= c.r || c.top * Math.sqrt(1 - (dd / c.r) ** 2) <= rel + 0.3) continue;
    } else {
      const t = topOf(c, rel);
      if (t < 0 || rel >= t - 0.02) continue;
    }
    Q.x = d.x; Q.y = d.y; ONE[0] = c;
    collide(Q, ONE, R);
    const mx = Q.x - d.x, my = Q.y - d.y, m = Math.hypot(mx, my);
    if (m < 1e-5) continue;
    d.x = Q.x; d.y = Q.y; hit = true;
    const nx = mx / m, ny = my / m, vn = ph.vx * nx + ph.vy * ny;
    if (vn < 0) {
      const tx = ph.vx - vn * nx, ty = ph.vy - vn * ny;
      ph.vx = tx * WALL_T - vn * WALL_E * nx; ph.vy = ty * WALL_T - vn * WALL_E * ny;
    }
  }
  ONE[0] = null;
  return hit;
}

// (drops thrown together, or lying near each other, share one list for a moment: collidersNear makes a new one each time)
const SHARED = { sc: null, x: 0, y: 0, at: -1, cols: null };
function refreshCols(sc, ph, d, dt) {
  ph.colsT -= dt;
  if (ph.cols && ph.colsT > 0 && Math.abs(d.x - ph.cx) < COLS_M && Math.abs(d.y - ph.cy) < COLS_M) return;
  const now = performance.now();
  if (SHARED.sc === sc && now - SHARED.at < COLS_S * 600 && Math.abs(d.x - SHARED.x) < 0.5 && Math.abs(d.y - SHARED.y) < 0.5) ph.cols = SHARED.cols;
  else { ph.cols = sc?.collidersNear?.(d.x, d.y) || null; SHARED.sc = sc; SHARED.x = d.x; SHARED.y = d.y; SHARED.at = now; SHARED.cols = ph.cols; }
  ph.cx = d.x; ph.cy = d.y; ph.colsT = COLS_S;
}
// The ground's slope under (x, y) (its fall, per m, as ax, ay), kept for the triangle of the ground mesh it is on: the
// natural ground is flat on each (world/scenes.js naturalAt)
function slopeAt(sc, ph, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y), k = (tx * 4096 + ty) * 2 + (x - tx + y - ty <= 1 ? 0 : 1);
  if (ph.gk === k) return;
  const cx = tx + (k & 1 ? 0.66 : 0.33), cy = ty + (k & 1 ? 0.66 : 0.33), e = 0.15;
  ph.ax = -(groundAt(sc, cx + e, cy) - groundAt(sc, cx - e, cy)) / (2 * e);
  ph.ay = -(groundAt(sc, cx, cy + e) - groundAt(sc, cx, cy - e)) / (2 * e);
  ph.gk = k;
}

// A thing leaving the hand at (x, y), its bottom h0 m high (as the ground), with that speed (m/s)
export function launch(d, h0, vx, vy, vz) {
  d.z = 0; d.vz = 0;   // (the old bounce: never, gather.js update)
  d.ph = { h: h0, vx, vy, vz, awake: true, air: true, rest: 0, life: 0, on: 0, s: 0, rel: 0, cols: null, cx: 0, cy: 0, colsT: 0, px: d.x, py: d.y, wet: false, spin: 0, tch: 0, gv: 0, gk: NaN, ax: 0, ay: 0 };
  return d;
}
// A drop that has none yet (from before, from the network, from a save, made elsewhere): lying where it is, or falling from
// its old z and vz (1/24 m). rel: from the save, its height over the ground at rest
export function adopt(d, rel = 0) {
  const sc = d.scene, z = d.z > 0 ? d.z / OLD_Z : 0, vz = d.vz ? d.vz / OLD_Z : 0;
  launch(d, 0, 0, 0, vz);
  const ph = d.ph;
  if (z > 0 || vz) { const g = groundAt(sc, d.x, d.y); ph.h = (waterAt(sc, d.x, d.y) ? Math.max(g, WATER_Y) : g) + z; return d; }   // (over water, from its surface, not from the bottom)
  ph.awake = false; ph.air = false; ph.rel = rel; ph.h = NaN;   // (asleep: its height found on its first frame, step)
  ph.on = rel > 0.02 ? 1 : 0; ph.s = rel; ph.tch = sc?.touches ?? 0; ph.gv = sc?.groundV ?? 0;
  return d;
}
// Shake it awake (the pull of a pickup moved it, the ground changed under it)
export function wake(d) { const ph = d.ph; if (ph && !ph.awake) { ph.awake = true; ph.rest = 0; ph.life = 0; ph.vz = 0; if (!Number.isFinite(ph.h)) ph.h = groundAt(d.scene, d.x, d.y) + ph.rel; } }

// One frame of a drop: false if it sleeps (nothing done)
export function step(game, d, dt) {
  const ph = d.ph, sc = d.scene;
  if (!Number.isFinite(ph.h)) {   // (once: from the save, or woken from it)
    ph.h = groundAt(sc, d.x, d.y) + ph.rel;
    if (waterAt(sc, d.x, d.y) && ph.h < WATER_Y + 0.01) ph.on = floats(d.id) && ph.h > WATER_Y - 0.1 ? 2 : 3;
  }
  if (!ph.awake && sc?.groundV !== undefined && ph.gv !== sc.groundV) {   // (a dell or a mesa decided round it, scenes.js groundChanged: on the ground as it is now)
    const moved = sc.groundMoved(ph.gv, d.x, d.y, 1);
    ph.gv = sc.groundV;
    if (moved) {
      ph.h = NaN;   // (re-placed at its height over the new ground, as from the save)
      const p = game.player;
      if (p && game.scene === sc && Math.abs(p.x - d.x) < WAKE_R && Math.abs(p.y - d.y) < WAKE_R) wake(d);   // (near: it may slide or roll down the new slope)
      else return false;
    }
  }
  if (!ph.awake) {
    if (sc?.touches !== undefined && ph.tch !== sc.touches) {   // (something was built or dug: near the player, look again)
      const p = game.player;
      if (p && game.scene === sc && Math.abs(p.x - d.x) < WAKE_R && Math.abs(p.y - d.y) < WAKE_R) { ph.tch = sc.touches; wake(d); }
      else return false;
    } else return false;
  }
  ph.life += dt;
  refreshCols(sc, ph, d, dt);
  const n = Math.min(4, Math.ceil(dt / SUB)), h = dt / n;
  for (let i = 0; i < n && ph.awake; i++) sub(game, d, ph, sc, h);
  if (!Number.isFinite(d.x) || !Number.isFinite(d.y) || !Number.isFinite(ph.h)) {   // (never: but a drop lost is worse than one stopped)
    if (Number.isFinite(ph.px) && Number.isFinite(ph.py)) { d.x = ph.px; d.y = ph.py; }
    ph.h = groundAt(sc, d.x, d.y); sleep(d, ph, sc);
  }
  if (ph.awake && ph.life > MAX_AWAKE) sleep(d, ph, sc);   // (never for ever: where it is)
  return ph.awake;
}

function sub(game, d, ph, sc, dt) {
  ph.px = d.x; ph.py = d.y;
  const id = d.id, wet = waterAt(sc, d.x, d.y) && ph.h < WATER_Y;
  if (wet && !ph.wet) { ph.wet = true; if (ph.vz < -1) game.gather?.splash?.(d.x, d.y, 5, Math.min(1.4, -ph.vz / 4)); }
  if (!wet) ph.wet = false;
  // (in the air or in water: falling, the water slowing it and holding up what floats)
  if (wet) {
    const k = Math.exp(-WATER_DRAG * dt), kv = Math.exp(-WATER_DRAG_V * dt);
    ph.vx *= k; ph.vy *= k;
    if (floats(id)) ph.vz = ph.vz * kv + ((WATER_Y - FLOAT_IN) - ph.h) * 40 * dt;
    else ph.vz = ph.vz * kv - G * SINK_G * dt;
  } else ph.vz -= G * dt;
  d.x += ph.vx * dt; d.y += ph.vy * dt;
  let g = groundAt(sc, d.x, d.y), rel = ph.h - g;
  if (walls(sc, ph, d, rel)) { g = groundAt(sc, d.x, d.y); rel = ph.h - g; }
  if (g > ph.h + STEP && groundAt(sc, ph.px, ph.py) <= ph.h + STEP) {   // (a bank or a ledge of the ground higher than it: off it, as off a wall)
    d.x = ph.px; d.y = ph.py; ph.vx *= -WALL_E; ph.vy *= -WALL_E;
    g = groundAt(sc, d.x, d.y); rel = ph.h - g;
  }
  ph.h += ph.vz * dt;
  rel = ph.h - g;
  const s = supportAt(sc, ph.cols, d.x, d.y, Math.max(rel, 0)), floor = g + s;
  const v2 = ph.vx * ph.vx + ph.vy * ph.vy;
  if (ph.h <= floor + 0.002) {
    // (on the ground or on something: a bounce, or lying on it)
    ph.h = floor; ph.s = s; ph.air = false;
    ph.on = s > 0.01 ? 1 : wet ? 3 : 0;
    if (!wet) impact(game, d, ph, sc, -ph.vz);
    if (ph.vz < -MIN_BOUNCE && !wet) { ph.vz = -ph.vz * BOUNCE; ph.vx *= 0.7; ph.vy *= 0.7; return; }
    ph.vz = 0;
    // (a slope pulls it down: the ground's, never a table's, which is flat)
    let ax = 0, ay = 0;
    if (ph.on !== 1) { slopeAt(sc, ph, d.x, d.y); ax = ph.ax; ay = ph.ay; }
    const rolls = ROLLS.has(id), mu = (rolls ? MU_ROLL : MU) * (wet ? 1.5 : 1), slope = Math.hypot(ax, ay), pull = G * (rolls ? ROLL_K : 1) * (wet ? SINK_G : 1);
    const v = Math.sqrt(v2);
    if (v < STOP_V && slope * pull <= mu * G) { ph.vx = ph.vy = 0; if ((ph.rest += dt) > REST_S) sleep(d, ph, sc); return; }
    ph.rest = 0;
    ph.vx += ax * pull * dt; ph.vy += ay * pull * dt;
    const v1 = Math.hypot(ph.vx, ph.vy), f = mu * G * dt;
    if (v1 <= f) { ph.vx = ph.vy = 0; } else { const k = (v1 - f) / v1; ph.vx *= k; ph.vy *= k; }
    ph.spin += v1 * dt * (rolls ? 5 : 1.5);
    return;
  }
  ph.air = true;
  // (floating: drifts to a stop and sleeps there)
  if (wet && floats(id) && Math.abs(ph.h - (WATER_Y - FLOAT_IN)) < 0.03 && Math.abs(ph.vz) < 0.1) {
    ph.on = 2; ph.air = false;
    if (v2 < STOP_V * STOP_V) { if ((ph.rest += dt) > REST_S * 2) { ph.vx = ph.vy = ph.vz = 0; ph.h = WATER_Y - FLOAT_IN; sleep(d, ph, sc); } return; }
  }
  ph.rest = 0;
  ph.spin += dt * (wet ? 1 : 7);   // (tumbling in the air)
}

function sleep(d, ph, sc) {
  ph.awake = false; ph.vx = ph.vy = ph.vz = 0; ph.rest = 0; ph.life = 0;
  ph.rel = Math.max(0, ph.h - groundAt(sc, d.x, d.y));
  ph.cols = null;   // (let them go: they are got again when it wakes)
  ph.tch = sc?.touches ?? 0; ph.gv = sc?.groundV ?? 0;
}

// The height to keep in the save (m over the ground), or 0
export function restRel(d) { const ph = d.ph; return ph && !ph.awake && ph.rel > 0.02 ? Math.round(ph.rel * 100) / 100 : 0; }
