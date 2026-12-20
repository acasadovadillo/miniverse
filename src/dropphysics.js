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
//
// Things meet each other too (ROADMAP «Objetos con físicas reales > Empujar, apilar, lanzar»; the same switch): each is an upright
// cylinder (sizeOf) that hits the others by their weight, stands on a flat one and rolls off a round one (bodies, bodyTop), so a
// pile is a pile. What hits them moves them: whoever walks or rides into one that they are not about to pick up (shove), the
// vehicle driven here (carHit), a kick (K: kickLoose). One asleep costs nothing but the test of whether something hits it; at
// most AWAKE_MOST are awake at once (past it, the next one lies where it is). Playing together, whoever moved a thing runs it and
// tells the others where it goes, a few times a second, and where it stopped ('dm', sendMoves and heardMoves: a game from before
// leaves it where it was). The big things (a log, a sack) are loosebig.js, with the solver of here (simulate).
import { apagada } from './opciones.js';
import { WATER_Y, dxOf, wrapX } from './world/planet.js';
import { ITEMS } from './items.js';
import { weightOf, volOf } from './carry-items.js';
import { collide } from './physics.js';
import { floorAt } from './entities.js';
import { Audio } from './audio.js';
import { Profile } from './accounts.js';
import { waterY } from './world/rivers.js';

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

// The contacts between things: what is left of the speed between two that hit (BODY_E); the closing speed that wakes one asleep
// (WAKE_V); m two may overlap in height and still be one on the other (ON_TOL); how often and how far its neighbours are looked
// for (NEAR_S, NEAR_M: again when it has moved NEAR_M / 2); a thing caught between others for CRAM_S climbs on them
const BODY_E = 0.15, WAKE_V = 0.15, ON_TOL = 0.04, NEAR_S = 0.2, NEAR_M = 1.2, CRAM_S = 0.6, AWAKE_MOST = 48;
const STILL_S = 1, STILL_M = 0.03;   // s in which it gets less than that far (m): it sleeps where it is
const AIR_K = 0.886;           // half the air's density × a ball's drag × π: × r² / kg, what each m/s takes off per metre gone
const LOG_MU = 0.15;           // a big log rolling over grass (loosebig.js)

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

// How big it is for the others: { r, h (m), round }, about what is drawn (three/fx.js: 0.45 m a tool lying, 0.25 m food, 0.36 m a flat one)
const sizes = new Map();
export function sizeOf(id) {
  let s = sizes.get(id);
  if (!s) {
    const d = ITEMS[id], round = ROLLS.has(id);
    s = id === 'pelota' ? { r: 0.15, h: 0.3, round } : round ? { r: 0.1, h: 0.17, round } : d?.tool || d?.weapon || d?.bow || d?.gun || d?.fish ? { r: 0.16, h: 0.07, round }
      : d?.food || d?.drink ? { r: 0.1, h: 0.2, round } : d?.place === 'furniture' || d?.place === 'station' ? { r: 0.18, h: 0.32, round } : { r: 0.15, h: 0.06, round };
    s.air = AIR_K * Math.cbrt(volOf(id) * 0.00024) ** 2;   // (by its volume, l, as a ball: what is drawn is bigger than life)
    sizes.set(id, s);
  }
  return s;
}
const kgOf = d => Math.max(0.02, weightOf(d.id) * (d.count > 1 ? d.count : 1));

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
  if (v < IMPACT_V || d.quiet || !p || game.scene !== sc) return;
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
    collide(Q, ONE, ph.r || R);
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
  if (ph.skip && ph.cols) ph.cols = ph.cols.filter(c => !ph.skip(c));   // (a big thing's own box: simulate)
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
  if (z > 0 || vz) { const g = groundAt(sc, d.x, d.y); ph.h = (waterAt(sc, d.x, d.y) ? Math.max(g, waterY(d.x, d.y)) : g) + z; return d; }   // (over water, from its surface, not from the bottom)
  ph.awake = false; ph.air = false; ph.rel = rel; ph.h = NaN;   // (asleep: its height found on its first frame, step)
  ph.on = rel > 0.02 ? 1 : 0; ph.s = rel; ph.tch = sc?.touches ?? 0; ph.gv = sc?.groundV ?? 0;
  return d;
}
// Shake it awake (the pull of a pickup moved it, the ground changed under it)
export function wake(d) { const ph = d.ph; if (ph && !ph.awake) { ph.awake = true; ph.rest = 0; ph.life = 0; ph.vz = 0; ph.stillT = 0; ph.sx = NaN; ph.cram = 0; ph.nest = false; if (!Number.isFinite(ph.h)) ph.h = groundAt(d.scene, d.x, d.y) + ph.rel; } }

// One frame of a drop: false if it sleeps (nothing done)
export function step(game, d, dt) {
  const ph = d.ph, sc = d.scene;
  if (!Number.isFinite(ph.h)) {   // (once: from the save, or woken from it)
    ph.h = groundAt(sc, d.x, d.y) + ph.rel;
    const lv = waterY(d.x, d.y); if (waterAt(sc, d.x, d.y) && ph.h < lv + 0.01) ph.on = floats(d.id) && ph.h > lv - 0.1 ? 2 : 3;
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
  if (++AWAKE.next > AWAKE_MOST) { settleNow(d, ph, sc, game); return false; }
  refreshCols(sc, ph, d, dt);
  neighbours(game, d, ph, dt);
  const n = Math.min(4, Math.ceil(dt / SUB)), h = dt / n;
  for (let i = 0; i < n && ph.awake; i++) sub(game, d, ph, sc, h);
  if (!Number.isFinite(d.x) || !Number.isFinite(d.y) || !Number.isFinite(ph.h)) {   // (never: but a drop lost is worse than one stopped)
    if (Number.isFinite(ph.px) && Number.isFinite(ph.py)) { d.x = ph.px; d.y = ph.py; }
    ph.h = groundAt(sc, d.x, d.y); ph.vx = ph.vy = ph.vz = 0; sleep(d, ph, sc);
  }
  // (leaning on a wall or on another down a slope, or wedged among others: awake and getting nowhere. It rests there)
  if (ph.awake && (ph.stillT = (ph.stillT || 0) + dt) > STILL_S) {
    if (!ph.air && Math.abs(d.x - ph.sx) + Math.abs(d.y - ph.sy) + Math.abs(ph.h - ph.sh) < STILL_M) sleep(d, ph, sc);
    ph.stillT = 0; ph.sx = d.x; ph.sy = d.y; ph.sh = ph.h;
  }
  if (ph.awake && ph.life > MAX_AWAKE) sleep(d, ph, sc);   // (never for ever: where it is)
  return ph.awake;
}

function sub(game, d, ph, sc, dt) {
  ph.px = d.x; ph.py = d.y;
  const id = d.id, lv = waterY(d.x, d.y), wet = waterAt(sc, d.x, d.y) && ph.h < lv;
  if (wet && !ph.wet) { ph.wet = true; if (ph.vz < -1) game.gather?.splash?.(d.x, d.y, 5, Math.min(1.4, -ph.vz / 4)); }
  if (!wet) ph.wet = false;
  // (in the air or in water: falling, the water slowing it and holding up what floats)
  if (wet) {
    const k = Math.exp(-WATER_DRAG * dt), kv = Math.exp(-WATER_DRAG_V * dt);
    ph.vx *= k; ph.vy *= k;
    if (floats(id)) ph.vz = ph.vz * kv + ((lv - FLOAT_IN) - ph.h) * 40 * dt;
    else ph.vz = ph.vz * kv - G * SINK_G * dt;
  } else {
    ph.vz -= G * dt;
    const v3 = Math.hypot(ph.vx, ph.vy, ph.vz);   // (the air: a ball or a feather, light for its size, slows; a hammer hardly)
    if (v3 > 0.5) { const k = 1 / (1 + Math.min(sizeOf(id).air / kgOf(d), 1.5) * v3 * dt); ph.vx *= k; ph.vy *= k; ph.vz *= k; }
  }
  d.x += ph.vx * dt; d.y += ph.vy * dt;
  const cram = ph.near?.length ? bodies(game, d, ph, dt) : false;
  let g = groundAt(sc, d.x, d.y), rel = ph.h - g;
  if (walls(sc, ph, d, rel)) { g = groundAt(sc, d.x, d.y); rel = ph.h - g; }
  if (g > ph.h + STEP && groundAt(sc, ph.px, ph.py) <= ph.h + STEP) {   // (a bank or a ledge of the ground higher than it: off it, as off a wall)
    d.x = ph.px; d.y = ph.py; ph.vx *= -WALL_E; ph.vy *= -WALL_E;
    g = groundAt(sc, d.x, d.y); rel = ph.h - g;
  }
  const was = ph.h;
  ph.h += ph.vz * dt;
  rel = ph.h - g;
  let s = supportAt(sc, ph.cols, d.x, d.y, Math.max(rel, 0));
  if (ph.near?.length) { const top = bodyTop(d, ph, Math.max(was, ph.h)) - g; if (top > s) s = top; }
  const floor = g + s;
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
    const rolls = ph.rolls || ROLLS.has(id), mu = (ph.rolls ? LOG_MU : rolls ? MU_ROLL : MU) * (wet ? 1.5 : 1), slope = Math.hypot(ax, ay), pull = G * (rolls ? ROLL_K : 1) * (wet ? SINK_G : 1);
    const v = Math.sqrt(v2);
    if (v < STOP_V && slope * pull <= mu * G) { ph.vx = ph.vy = 0; if (cram) ph.rest = 0; else if ((ph.rest += dt) > REST_S) sleep(d, ph, sc); return; }
    ph.rest = 0;
    ph.vx += ax * pull * dt; ph.vy += ay * pull * dt;
    const v1 = Math.hypot(ph.vx, ph.vy), f = mu * G * dt;
    if (v1 <= f) { ph.vx = ph.vy = 0; } else { const k = (v1 - f) / v1; ph.vx *= k; ph.vy *= k; }
    ph.spin += v1 * dt * (rolls ? 5 : 1.5);
    return;
  }
  ph.air = true;
  // (floating: drifts to a stop and sleeps there)
  if (wet && floats(id) && Math.abs(ph.h - (lv - FLOAT_IN)) < 0.03 && Math.abs(ph.vz) < 0.1) {
    ph.on = 2; ph.air = false;
    if (v2 < STOP_V * STOP_V) { if ((ph.rest += dt) > REST_S * 2) { ph.vx = ph.vy = ph.vz = 0; ph.h = lv - FLOAT_IN; sleep(d, ph, sc); } return; }
  }
  ph.rest = 0;
  ph.spin += dt * (wet ? 1 : 7);   // (tumbling in the air)
}

function sleep(d, ph, sc) {
  ph.awake = false; ph.vx = ph.vy = ph.vz = 0; ph.rest = 0; ph.life = 0;
  ph.rel = Math.max(0, ph.h - groundAt(sc, d.x, d.y));
  ph.cols = null;   // (let them go: they are got again when it wakes)
  if (ph.near) { ph.near.length = 0; ph.nearT = 0; }
  ph.tch = sc?.touches ?? 0; ph.gv = sc?.groundV ?? 0;
}

// The height to keep in the save (m over the ground), or 0
export function restRel(d) { const ph = d.ph; return ph && !ph.awake && ph.rel > 0.02 ? Math.round(ph.rel * 100) / 100 : 0; }

// ---------- things against each other ----------
const AWAKE = { n: 0, next: 0 };   // (how many ran in the last frame, and so far in this one)
// The start of a frame (gather.js update, once before its drops)
export function beginDrops() { AWAKE.n = AWAKE.next; AWAKE.next = 0; }
export const awakeDrops = () => AWAKE.n;
// Who is near it, from the whole list a few times a second (the drops are a few hundred and few are awake: no index is cheaper)
function neighbours(game, d, ph, dt) {
  const L = (ph.near ||= []);
  if ((ph.nearT = (ph.nearT ?? 0) - dt) > 0 && Math.abs(d.x - ph.nx) < NEAR_M / 2 && Math.abs(d.y - ph.ny) < NEAR_M / 2) return;
  L.length = 0; ph.nearT = NEAR_S; ph.nx = d.x; ph.ny = d.y;
  for (const e of game.gather.drops) if (e !== d && e.scene === d.scene && e.ph && Math.abs(e.x - d.x) < NEAR_M && Math.abs(e.y - d.y) < NEAR_M) L.push(e);
}
// Wake it because something hit it, if there is room for one more awake; who moved what hit it runs it too (by: its drop)
function nudge(game, e, by) {
  const q = e.ph;
  if (!q.awake) { if (AWAKE.n + AWAKE.next >= AWAKE_MOST * 2 || AWAKE.next >= AWAKE_MOST - 4) return false; wake(e); disturb(game, e); }
  if (by ? by.mine && !e.mine : true) claim(game, e);
  return true;
}
// What lies on e (or where it lay: it was taken) looks again at what holds it
export function disturb(game, e) {
  const q = e.ph;
  if (!q) return;
  const A = sizeOf(e.id);
  for (const o of game.gather.drops) {
    const p = o.ph;
    if (!p || p.awake || p.on !== 1 || o === e || o.scene !== e.scene || Math.abs(o.x - e.x) > 0.5 || Math.abs(o.y - e.y) > 0.5) continue;
    if (!Number.isFinite(p.h) || !Number.isFinite(q.h) || p.h >= q.h + A.h * 0.5) wake(o);
  }
}
// The others it has gone into: both bounce off by their weight, one asleep is woken by a hit hard enough and is a wall for a
// softer one. true: it is still caught among them (too much overlap to rest so)
function bodies(game, d, ph, dt) {
  const A = sizeOf(d.id), ma = kgOf(d);
  let tight = false;
  for (const e of ph.near) {
    const q = e.ph;
    if (!q || !Number.isFinite(q.h)) continue;
    const B = sizeOf(e.id), R2 = A.r + B.r;
    let dx = d.x - e.x, dy = d.y - e.y, l = Math.hypot(dx, dy);
    if (l >= R2 || ph.h >= q.h + B.h - ON_TOL || q.h >= ph.h + A.h - ON_TOL) continue;
    if (l < 1e-3) { const a = (d.x * 12.9898 + d.y * 78.233 + ma + ph.life) * 43.7; dx = Math.cos(a); dy = Math.sin(a); l = 0; } else { dx /= l; dy /= l; }
    const vn = (ph.vx - q.vx) * dx + (ph.vy - q.vy) * dy, mb = kgOf(e);
    if (vn < 0) {
      const free = (q.awake || (-vn * (1 + BODY_E) * ma / (ma + mb) > WAKE_V && nudge(game, e, d))), j = free ? -(1 + BODY_E) * vn / (1 / ma + 1 / mb) : -vn * ma;
      ph.vx += dx * j / ma; ph.vy += dy * j / ma;
      if (free) { q.vx -= dx * j / mb; q.vy -= dy * j / mb; q.rest = 0; if (d.mine && !e.mine) claim(game, e); }
    }
    // (apart: one asleep stays where it is; two awake, each by the other's weight)
    const o = (R2 - l) * 0.5, k = q.awake ? mb / (ma + mb) : 1;
    d.x += dx * o * k; d.y += dy * o * k;
    if (k < 1) { e.x -= dx * o * (1 - k); e.y -= dy * o * (1 - k); }
    if (o > 0.005) tight = true;
  }
  ph.cram = Math.max(0, (ph.cram || 0) + (tight ? dt : -dt / 2));
  if (ph.cram > CRAM_S) ph.nest = true; else if (ph.nest && ph.vx * ph.vx + ph.vy * ph.vy > 0.1) ph.nest = false;
  return tight;
}
// The top (as the ground) of the highest thing it stands on at (x, y), its bottom h before the step: none over it, none falling; a
// round one holds only what lies flat on its middle, and nothing round. Caught among them (bodies) for CRAM_S, it climbs on them
// little by little and rests there, in the hollow between (ph.nest)
function bodyTop(d, ph, h) {
  const A = sizeOf(d.id), nest = ph.nest;
  let top = -Infinity, up = ph.cram > CRAM_S;
  if (up) for (const e of ph.near) {   // (not with another lying on it: it would go up through it)
    const q = e.ph, B = sizeOf(e.id);
    if (q && q.h > ph.h + ON_TOL && q.h < h + A.h + ON_TOL && Math.hypot(d.x - e.x, d.y - e.y) < A.r + B.r) { up = false; break; }
  }
  for (const e of ph.near) {
    const q = e.ph;
    if (!q || !Number.isFinite(q.h) || (q.awake && (q.air || q.h > ph.h))) continue;
    const B = sizeOf(e.id), t = q.h + B.h;
    if (t <= top || t > h + (up ? B.h + 0.01 : ON_TOL)) continue;
    const l = Math.hypot(d.x - e.x, d.y - e.y);
    if (nest ? l >= A.r + B.r - 0.01 : l > B.r * (B.round ? (A.round ? 0 : 0.6) : 0.95)) continue;
    top = Math.min(t, h + ON_TOL);
  }
  return top;
}
// Down where it is, at once: too many awake
function settleNow(d, ph, sc, game) {
  const g = groundAt(sc, d.x, d.y);
  refreshCols(sc, ph, d, 1); neighbours(game, d, ph, 1);
  const s = supportAt(sc, ph.cols, d.x, d.y, Math.max(0, ph.h - g)), wet = waterAt(sc, d.x, d.y) && g + s < waterY(d.x, d.y);
  ph.s = s; ph.h = wet && floats(d.id) ? waterY(d.x, d.y) - FLOAT_IN : Math.max(g + s, Math.min(ph.h, bodyTop(d, ph, ph.h)));
  ph.on = wet ? (floats(d.id) ? 2 : 3) : ph.h > g + 0.01 ? 1 : 0; ph.s = ph.h - g; ph.air = false;
  sleep(d, ph, sc);
}

// ---------- what hits them ----------
const FOOT = { r: 0.26, kg: 45, up: 0.5 }, HORSE = { r: 0.6, kg: 400, up: 1.2 };
const PUSH_E = 0.1, LIGHT_V = 0.08;        // a bit faster than what pushes it; under this closing speed (m/s), nothing
const CAR = { near: 4.5, v: 0.5, clear: 0.22, wheel: 0.17, side: 0.35, hop: 0.16, hopMost: 3.5, over: 1.1, most: 18 };   // (clear: m, what is lower goes under it, but for its wheels)
// Whoever walks or rides here goes into a drop they are not picking up: it is pushed ahead of them. Once a drop a frame, near only
export function shove(game, d) {
  const p = game.player, ph = d.ph;
  if (!ph || p.pose || p.boat || p.aboard || p.vseat || p.swim || game.gamemode === 'spectator') return;
  const K = p.mount ? HORSE : FOOT, A = sizeOf(d.id), R2 = K.r + A.r;
  let dx = dxOf(d.x, p.x), dy = d.y - p.y, l = Math.hypot(dx, dy);
  if (l >= R2 || !Number.isFinite(ph.h)) return;
  const pv = Math.hypot(p.vx || 0, p.vy || 0);
  if (pv < LIGHT_V) return;
  const foot = groundAt(d.scene, p.x, p.y) + Math.max(p.z || 0, p.floor || 0);
  if (ph.h > foot + K.up || ph.h + A.h < foot - 0.02) return;
  if (l < 1e-3) { dx = p.vx / pv; dy = p.vy / pv; l = 0; } else { dx /= l; dy /= l; }
  const vn = ((p.vx || 0) - ph.vx) * dx + ((p.vy || 0) - ph.vy) * dy;
  if (vn < LIGHT_V || !nudge(game, d, null)) return;
  const k = K.kg / (K.kg + kgOf(d));
  ph.vx += dx * vn * k * (1 + PUSH_E); ph.vy += dy * vn * k * (1 + PUSH_E); ph.rest = 0; ph.life = 0;
  if (pv > 3 && !ph.air) ph.vz = Math.max(ph.vz, Math.min(1.2, vn * 0.12 * k));   // (at a run it hops off the boot)
  d.x += dx * (R2 - l) * 0.5; d.y += dy * (R2 - l) * 0.5;
}
// The vehicle driven here, as it is this frame, or null (gather.js: once a frame, and carHit for each drop near it)
const HULL = { x: 0, y: 0, h: 0, fx: 0, fy: 0, v: 0, hx: 0, hz: 0, cz: 0, track: 0, base: 0, kg: 0 };
export function driven(game) {
  const V = game.vehicles, D = V?.driveId ? V.drive : null, P = D?.ok ? D.cur : null, S = D?.S;
  if (!P || !S?.foot || game.scene !== game.world || !(Math.abs(D.v) > CAR.v)) return null;
  HULL.x = P.x; HULL.y = P.y; HULL.h = P.h; HULL.fx = Math.sin(P.yaw); HULL.fy = Math.cos(P.yaw); HULL.v = D.v;
  [HULL.hx, HULL.hz, HULL.cz] = S.foot; HULL.cz ||= 0; HULL.track = S.track || 0.7; HULL.base = S.base || 1.2; HULL.kg = D.m || S.mass || 1500;
  return HULL;
}
export function carHit(game, d, C) {
  const ph = d.ph, dx = dxOf(d.x, C.x), dy = d.y - C.y;
  if (!ph || Math.abs(dx) > CAR.near || Math.abs(dy) > CAR.near || !Number.isFinite(ph.h) || ph.h > C.h + CAR.over || ph.h < C.h - CAR.over) return false;
  const A = sizeOf(d.id), z = dx * C.fx + dy * C.fy - C.cz, x = dx * C.fy - dy * C.fx;   // (z: ahead of its middle; x: to its left)
  if (Math.abs(x) >= C.hx + A.r || Math.abs(z) >= C.hz + A.r) return false;
  const sg = C.v < 0 ? -1 : 1, av = Math.abs(C.v), top = ph.h + A.h - C.h, own = (ph.vx * C.fx + ph.vy * C.fy) * sg, side = x < 0 ? -1 : 1;
  let vf, vs, vz;
  if (top < CAR.clear) {   // (low: under it, unless a wheel flicks it out)
    if (Math.abs(Math.abs(x) - C.track) > CAR.wheel || Math.abs(Math.abs(z + C.cz) - C.base) > 0.45 || (ph.awake && Math.hypot(ph.vx, ph.vy) > av * 0.2)) return false;
    vf = -av * 0.12; vs = side * Math.min(4, av * 0.3); vz = Math.min(2, av * 0.15);
  } else if (z * sg > C.hz - 0.9) {   // (its front, or its back reversing)
    if (own >= av) return false;
    vf = Math.min(CAR.most, av * 1.1); vs = x / C.hx * av * 0.2; vz = Math.min(CAR.hopMost, av * CAR.hop);
    const o = C.hz + A.r - z * sg; d.x += C.fx * sg * o; d.y += C.fy * sg * o;
  } else {   // (its side)
    vf = av * 0.3; vs = side * Math.max(1, av * CAR.side); vz = 0;
    const o = C.hx + A.r - Math.abs(x); d.x += C.fy * side * o; d.y -= C.fx * side * o;
  }
  if (!nudge(game, d, null)) return false;
  const k = C.kg / (C.kg + kgOf(d));
  ph.vx = (C.fx * sg * vf + C.fy * vs) * k; ph.vy = (C.fy * sg * vf - C.fx * vs) * k; ph.vz = Math.max(ph.vz, vz * k); ph.rest = 0; ph.life = 0;
  return true;
}
// The kick (K, brawl.js land) at what lies just in front: the nearest few, the faster the lighter. How many it sent off
const KICK = { J: 13, foot: 0.9, most: 11, reach: 1.35, wide: 0.4, up: 0.36, n: 3 };
export function kickLoose(game, p = game.player) {
  if (!DROP_PHYS_ON || !p?.face) return 0;
  const foot = groundAt(game.scene, p.x, p.y) + Math.max(p.z || 0, p.floor || 0);
  let n = 0;
  for (const d of game.gather.drops) {
    const ph = d.ph;
    if (n >= KICK.n || !ph || d.scene !== game.scene) continue;
    const dx = dxOf(d.x, p.x), dy = d.y - p.y, f = dx * p.face.x + dy * p.face.y, s = dy * p.face.x - dx * p.face.y, r = sizeOf(d.id).r;
    if (f < 0 || f > KICK.reach + r || Math.abs(s) > KICK.wide || !Number.isFinite(ph.h) || Math.abs(ph.h - foot) > 0.7 || !nudge(game, d, null)) continue;
    const v = Math.min(KICK.most, KICK.J / (kgOf(d) + KICK.foot)), a = s * 0.5, fx = p.face.x - p.face.y * a, fy = p.face.y + p.face.x * a, l = Math.hypot(fx, fy);
    ph.vx = fx / l * v; ph.vy = fy / l * v; ph.vz = v * KICK.up; ph.rest = 0; ph.life = 0;
    if (d.t > -0.8) { if (d.ttl) d.ttl -= d.t + 0.8; d.t = -0.8; }   // (off before it is picked up again; its time left, the same)
    impact(game, d, ph, d.scene, Math.max(2, v * 0.6));
    n++;
  }
  return n;
}
// A big thing let go at (x, y), its bottom h high, at that speed: its whole way worked out now (loosebig.js shows it). at(x, y, h):
// told each step, false to stop there. roll: a log, round across its way; skip(c): colliders that do not count (its own)
export function simulate(game, sc, id, x, y, h, vx, vy, vz, { at, roll = false, skip = null, r = 0.35, most = 6, dt = 1 / 30 } = {}) {
  const d = launch({ id, x, y, scene: sc, quiet: true }, h, vx, vy, vz), ph = d.ph;
  ph.r = r; ph.rolls = roll; ph.skip = skip;
  for (let t = 0; t < most && ph.awake; t += dt) {
    refreshCols(sc, ph, d, dt);
    for (let i = 0; i < 2 && ph.awake; i++) sub(game, d, ph, sc, dt / 2);
    if (!Number.isFinite(d.x + d.y + ph.h) || at(d.x, d.y, ph.h) === false) break;
  }
  return d;
}

// ---------- playing together ----------
const SEND_S = 0.2, LIST_MOST = 24, JUMP_MOST = 40;   // s between two messages; things in one; m one may move a thing at most
let sendIn = 0;
const r2 = v => Math.round(v * 100) / 100;
// It is run by this game from now (c: how many times it changed hands, so that everybody agrees who has it: the last, or with
// the same c the higher id)
export function claim(game, d) {
  if (!game.live?.joined || !d.nid || d.scene !== game.world) return;
  if (!d.mine || d.by !== Profile.id) d.cl = (d.cl || 0) + 1;
  d.mine = true; d.by = Profile.id; d.calm = false;
}
// Dropped or thrown here: where it stops is told too (live.js dropped). Not while it flies: the others run it from the same start
export function ownDrop(d) { if (d.ph) { d.mine = true; d.by = Profile.id; d.cl = 1; d.calm = true; } }
export function sendMoves(game, dt) {
  if ((sendIn -= dt) > 0) return;
  sendIn = SEND_S;
  const L = game.live;
  if (!L?.joined || !L.net?.ready) return;
  let out = null;
  for (const d of game.gather.drops) {
    if (!d.mine || !d.nid || !d.ph || !Number.isFinite(d.ph.h) || (d.calm && d.ph.awake)) continue;
    const ph = d.ph, e = [d.nid, r2(d.x), r2(d.y), r2(ph.h), d.cl || 1];
    if (ph.awake) e.push(r2(ph.vx), r2(ph.vy), r2(ph.vz)); else { e.push(ph.on); d.mine = false; d.calm = false; }
    (out ||= []).push(e);
    if (out.length >= LIST_MOST) break;
  }
  if (out) L.net.send({ t: 'dm', l: out });
}
// Where another player's things go: [id, x, y, h, c, vx, vy, vz], or lying still [id, x, y, h, c, on]
export function heardMoves(game, peer, list) {
  if (!DROP_PHYS_ON || !Array.isArray(list) || !game.world) return;
  const D = game.gather.drops;
  for (const e of list.slice(0, LIST_MOST)) {
    if (!Array.isArray(e) || typeof e[0] !== 'string' || (e.length !== 8 && e.length !== 6)) continue;
    let ok = true;
    for (let i = 1; i < e.length; i++) if (!Number.isFinite(e[i])) ok = false;
    const d = ok && D.find(q => q.nid === e[0]);
    if (!d || d.scene !== game.world || Math.abs(dxOf(e[1], d.x)) > JUMP_MOST || Math.abs(e[2] - d.y) > JUMP_MOST || Math.abs(e[3]) > 500) continue;
    const c = e[4], mine = d.cl || 0;
    if (c < mine || (c === mine && d.by !== peer.id && d.by !== undefined && String(d.by) > String(peer.id))) continue;
    if (!d.ph) adopt(d);
    const ph = d.ph;
    disturb(game, d);
    d.mine = false; d.calm = false; d.by = peer.id; d.cl = c;
    d.x = wrapX(e[1]); d.y = e[2]; ph.h = e[3]; ph.rest = 0; ph.gk = NaN; ph.px = d.x; ph.py = d.y;
    if (e.length === 8) {
      if (!ph.awake) wake(d);
      ph.vx = capV(e[5]); ph.vy = capV(e[6]); ph.vz = capV(e[7]); ph.air = true; ph.life = 0;
    } else {
      ph.on = e[5] === 1 || e[5] === 2 || e[5] === 3 ? e[5] : 0; ph.air = false;
      sleep(d, ph, d.scene); ph.s = ph.rel;
    }
  }
}
const capV = v => Math.max(-40, Math.min(40, v));
