// World generator: from a seed it decides the biome, the ground and the nature of any tile.
// Everything is deterministic: the same seed and the same tile always give the same thing.
import { mk, ihash, vnoise, rgbOf } from '../util.js';
import * as village from './village.js';
import { B, BIOMES, climate, classify, biomeAt, wetness, depthOfWet, heightOf, reliefOf, deepOf, shoreOf, WATER_Y, treeAt, shrubsAt, lookSeason } from './biomes.js';
import { wrapNoise, wrapIndex } from './planet.js';
import { keptLand } from './keptland.js';
import { inCity, cityOwn } from './city.js';

export const CHUNK = 16;
// There is only one world, the same for all saved games: this is its seed
// (20261030 was the world before the Earth)
export const WORLD_SEED = 20261216;
export const RES = 4;   // climate samples per tile (the climate changes slowly: there is no need to compute it per pixel)
const ROOF = '#c95a3c', PATH = '#c99e66', POND = '#3f8fd0';
const PATCH = wrapNoise(0.45), THICK = wrapNoise(0.05), PINE_MIX = wrapNoise(0.04);
// (the patches of the ground's tones at a point, as a chunk's field has them: for the far pictures of the maps, satpixels.js farPixels)
export const patchAt = (x, y, seed) => PATCH(x, y, seed);
// (the chunks are always counted within the planet: the one at the other end of the seam is the same)
const own = cx => wrapIndex(cx, CHUNK);
// The seed of what grows on a tile: this world's, or that of before the Earth where the game keeps the land of then (keptland.js)
const seedAt = (tx, ty, seed) => { const K = keptLand(); return K && K.own(tx, ty) ? K.seed : seed; };

// How much grass there is in each biome (the share of its tiles that have it) and after how many days of mowing it (or
// of the grazing animals eating it: ranch.js and wildlife.js) it grows back
const GRASS_DENSITY = { [B.MEADOW]: 0.95, [B.FOREST]: 0.78, [B.PINES]: 0.6, [B.SWAMP]: 0.5 };
export const GRASS_REGROW = 7;
// The wild flowers that are picked (nature objects, in patches across the meadow and some in the forest). They all
// come out in spring, almost all in summer, fewer in autumn and none in winter
export const FLOWER_KINDS = new Set(['margarita', 'diente_leon']);
export const flowerShows = (o, season) => ihash(Math.floor(o.x), Math.floor(o.y), 77) < [1, 0.85, 0.4, 0][season];

// The seabed finds (seabed): what a chunk without any answers, how many chunks are remembered, one sunken chest in how many
// chunks (only those with deep sea bed get one) and at most how many seaweeds per chunk
const NO_SEABED = Object.freeze({ finds: Object.freeze([]) });
const SEABED_CACHE = 200, SUNK_EVERY = 12, WEEDS_MAX = 32;

export class WorldGen {
  constructor(seed) {
    this.seed = seed | 0;
    this.cache = new Map();
    this.biomes = new Map();   // "cx,cy" → the half-tile biomes of a chunk already computed (255: not yet)
    this.fields = new Map();   // "cx,cy" → field(cx, cy)
    this.season = 0;   // the year as the land is painted, the same for all of it: the season and the snow's line (earth.js yearCode); at a place, lookSeason
    this.here = 0;     // the season as it looks where the player is (time.js), 0 to 3: the plants round them, the sounds
    this.roads = null; this.roadsV = 0;   // the world's roads (roads.js; null: none) and how many times they have changed
  }

  // The roads of the world being played (explore.js; in the workers, what it tells them), or null: nothing grows on them
  setRoads(r) { this.roads = r; this.roadsV++; this.cache.clear(); this.satTrees?.clear(); }

  // The biome of a point. The points at half tiles (the centres and the corners, which are the ones the
  // world, the ground and the map ask for) are remembered per chunk: the climate is costly and asked for a lot
  biomeAt(x, y) {
    const hx = x * 2, hy = y * 2;
    if (hx !== (hx | 0) || hy !== (hy | 0)) return biomeAt(x, y, this.seed);
    const cx = own(Math.floor(x / CHUNK)), cy = Math.floor(y / CHUNK), k = `${cx},${cy}`;
    let grid = this.biomes.get(k);
    if (!grid) { grid = new Uint8Array(CHUNK * CHUNK * 4).fill(255); this.biomes.set(k, grid); if (this.biomes.size > 3000) this.biomes.delete(this.biomes.keys().next().value); }
    const li = (hy - cy * CHUNK * 2) * CHUNK * 2 + (((hx % (CHUNK * 2)) + CHUNK * 2) % (CHUNK * 2));   // (the half tile within the chunk)
    let b = grid[li];
    if (b === 255) grid[li] = b = biomeAt(x, y, this.seed);
    return b;
  }
  // How far the ground sinks because of the water at (x, y), continuous (0 on land): see wetness
  depthAt(x, y) { const c = climate(x, y, this.seed, this.tmpC ||= {}); return depthOfWet(wetness(c), c, x, y, this.seed); }
  // The ground height at (x, y) without what is built: sunk by the water or, on land, the relief (see reliefOf)
  groundAt(x, y) { const c = climate(x, y, this.seed, this.tmpC ||= {}), u = wetness(c); return heightOf(c, u, x, y, this.seed); }
  // The same, but the top of the water where there is some (its level, not its bed): what is built over it stands on that
  topAt(x, y) { const c = climate(x, y, this.seed, this.tmpC ||= {}), u = wetness(c); return u > 0 ? c.W : reliefOf(c, u, x, y, this.seed); }
  // Noting biomes already computed in another thread (ground.js: blockHeights): the corners (m per side from
  // (x0 - 1, z0 - 1)) and the centres (BLOCK per side from the block)
  seedBiomes(x0, z0, corners, m, centers, w) {
    const put = (x, y, b) => {
      const cx = own(Math.floor(x / CHUNK)), cy = Math.floor(y / CHUNK), k = `${cx},${cy}`;
      let grid = this.biomes.get(k);
      if (!grid) { grid = new Uint8Array(CHUNK * CHUNK * 4).fill(255); this.biomes.set(k, grid); }
      grid[(y * 2 - cy * CHUNK * 2) * CHUNK * 2 + ((((x * 2) % (CHUNK * 2)) + CHUNK * 2) % (CHUNK * 2))] = b;
    };
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) put(x0 - 1 + i, z0 - 1 + j, corners[j * m + i]);
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) put(x0 + i + 0.5, z0 + j + 0.5, centers[j * w + i]);
  }
  // A tile's grass, like Minecraft's: each tile of meadow, forest, pine wood or swamp has it or not (in
  // patches), and the one that has it is filled entirely. It gives its height (0 if there is none). In winter there is
  // less. It is mown with the scythe and grows back after GRASS_REGROW days (scenes.js, grassAt and mow); nature3d.js
  // draws it (buildGround)
  grassAt(tx, ty) {
    const d = GRASS_DENSITY[this.biomeAt(tx + 0.5, ty + 0.5)];
    if (!d) return 0;
    if (this.roads?.onRoad(tx, ty) || cityOwn(tx, ty)) return 0;
    const s = seedAt(tx, ty, this.seed), patch = 0.7 + vnoise(tx * 0.13, ty * 0.13, s + 11) * 0.6;
    if (ihash(tx, ty, s + 10) > d * patch * (lookSeason(this.season, tx, ty) === 3 ? 0.45 : 1)) return 0;
    return 0.75 + ihash(tx, ty, s + 40) * 0.55;
  }
  nearVillage(cx, cy) {
    const bx = own(cx) * CHUNK, by = cy * CHUNK, V = village.BOUNDS;
    return bx + CHUNK > V.x0 && bx < V.x1 && by + CHUNK > V.y0 && by < V.y1;
  }

  // Biome of a chunk on a grid of quarter tiles. The climate changes slowly: it is computed once
  // per tile and interpolated, and with that the biome of each sample is decided.
  field(cx, cy) {
    cx = own(cx);
    const fk = `${cx},${cy}`, had = this.fields.get(fk);
    if (had) return had;
    const out = this.computeField(cx, cy);
    this.fields.set(fk, out);
    if (this.fields.size > 320) this.fields.delete(this.fields.keys().next().value);
    return out;
  }
  computeField(cx, cy) {
    const s = this.seed, nc = CHUNK + 1, c = {}, K0 = keptLand();
    const K = ['T', 'M', 'C', 'R', 'L', 'K', 'P', 'f', 'Q', 'Tl', 'Ml', 'G'], coarse = K.map(() => new Float32Array(nc * nc));
    for (let j = 0, i = 0; j < nc; j++) {
      for (let k = 0; k < nc; k++, i++) {
        climate(cx * CHUNK + k, cy * CHUNK + j, s, c);
        for (let q = 0; q < K.length; q++) coarse[q][i] = c[K[q]];
      }
    }
    const n = CHUNK * RES + 1, biome = new Uint8Array(n * n), patch = new Float32Array(n * n), v = new Float32Array(K.length);
    const wet = new Float32Array(n * n), shore = new Uint8Array(n * n), cw = {};   // (the water, continuous, and the kind of shore)
    // (the extra depth of the deep sea and the big lakes, deepOf, for the bed paint; with lake 1 where it is a lake's. Both
    // null in a chunk with nothing deep, which is nearly all of them)
    // gravel: how much of the ground is a river's gravel bed, or null where there is none
    let deep = null, lake = null, gravel = null;
    for (let j = 0, i = 0; j < n; j++) {
      for (let k = 0; k < n; k++, i++) {
        const fx = k / RES, fy = j / RES, x0 = Math.min(nc - 2, fx | 0), y0 = Math.min(nc - 2, fy | 0), u = fx - x0, w = fy - y0, b = y0 * nc + x0;
        for (let q = 0; q < K.length; q++) {
          const a = coarse[q], p00 = a[b], p10 = a[b + 1], p01 = a[b + nc], p11 = a[b + nc + 1];
          v[q] = p00 + (p10 - p00) * u + (p01 - p00) * w + (p00 - p10 - p01 + p11) * u * w;
        }
        // The noise is tied to the position in the world, so it matches at the edge between two chunks. The edge of
        // each biome moves with it (in patches, not loose samples: a dithering would look like a maze of tiles)
        const gk = cx * CHUNK * RES + k, gj = cy * CHUNK * RES + j;
        patch[i] = PATCH(gk / RES, gj / RES, s);
        if (K0) { const k = K0.weight(gk / RES, gj / RES); if (k > 0) patch[i] += (PATCH(gk / RES, gj / RES, K0.seed) - patch[i]) * k; }
        biome[i] = classify(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], (patch[i] - 0.5) * 0.03, v[8], v[9], v[10]);
        for (let q = 0; q < K.length; q++) cw[K[q]] = v[q];
        wet[i] = wetness(cw); shore[i] = shoreOf(v[0], v[1], v[2], v[11]);
        if (v[11] > 0) (gravel ||= new Float32Array(n * n))[i] = v[11];
        if (wet[i] > 2.5) {
          const e = deepOf(cw, gk / RES, gj / RES, s);
          if (e > 0) {
            if (!deep) { deep = new Float32Array(n * n); lake = new Uint8Array(n * n); }
            deep[i] = e; lake[i] = cw.T >= 0.32 && (cw.L - 0.82) / 0.03 > (0.36 - cw.C) / 0.02 ? 1 : 0;
          }
        }
      }
    }
    return { n, biome, patch, wet, shore, deep, lake, gravel };
  }

  // The finds on the sea and lake beds of a chunk, apart from content() (docs/planes/gta/PLAN-D-barras-buceo.md §4.6):
  // { finds: [{ kind: 'seashell' | 'seaweed' | 'oyster' | 'mussel' | 'sunken_chest', key: `${kind}:${tx},${ty}`, x, y,
  // bed (the gen bed height h), tall? (seaweed), yaw? (chest)}] }, deterministic, with its own LRU cache. Only dive.js
  // and three/seabed3d.js call it; never merged into content, farObjects or colliders (content() runs for hundreds of
  // chunks: the contact shadows, the far trees; every reader of its objects would pay for these).
  // Like content(), cx wraps round the planet and x, y are those of the chunk's own copy (the caller adds the offset
  // beyond the seam). At most one find per tile. Per tile, the cheap roll first, then the cached biome, and only then
  // one climate call for the bed (sea or lake, and how deep): some 25-70 climate calls in a sea chunk, none on land
  seabed(cx, cy) {
    cx = own(cx);
    const key = `${cx},${cy}`, C = (this.beds ||= new Map()), hit = C.get(key);
    if (hit) { C.delete(key); C.set(key, hit); return hit; }
    const out = this.computeSeabed(cx, cy);
    C.set(key, out);
    if (C.size > SEABED_CACHE) C.delete(C.keys().next().value);
    return out;
  }
  computeSeabed(cx, cy) {
    const s = this.seed, x0 = cx * CHUNK, y0 = cy * CHUNK, c = (this.tmpS ||= {});
    // (nothing of this in the village, nor in a chunk without a water biome at its corners and centre: it would be all land)
    if (this.nearVillage(cx, cy)) return NO_SEABED;
    if (![[0.5, 0.5], [CHUNK - 0.5, 0.5], [0.5, CHUNK - 0.5], [CHUNK - 0.5, CHUNK - 0.5], [CHUNK / 2, CHUNK / 2]].some(([i, j]) => BIOMES[this.biomeAt(x0 + i, y0 + j)].water)) return NO_SEABED;
    const finds = [], taken = new Set();
    // The bed at (x, y): its height h and whether it is the sea (else a lake, a river or a pond: fresh water). null on land
    const bed = (x, y) => {
      climate(x, y, s, c);
      const u = wetness(c);
      if (u <= 0) return null;
      return { h: depthOfWet(u, c, x, y, s), sea: (0.36 - c.C) / 0.02 >= u - 1e-6, lake: c.T >= 0.32 && (c.L - 0.82) / 0.03 >= u - 1e-6 };
    };
    const water = (tx, ty) => { const b = this.biomeAt(tx + 0.5, ty + 0.5); return b === B.OCEAN || b === B.SHALLOW || b === B.LAKE; };
    // (a little off the tile's centre, the same every time: a bed of shells in a grid would look planted)
    const spot = (tx, ty, k) => [tx + 0.2 + 0.6 * ihash(tx, ty, s + k), ty + 0.2 + 0.6 * ihash(tx, ty, s + k + 1)];
    const add = (kind, tx, ty, x, y, h, extra) => { taken.add(ty * 65536 + tx); finds.push({ kind, key: `${kind}:${tx},${ty}`, x, y, bed: h, ...extra }); };
    // A sunken chest: one chunk in SUNK_EVERY, on deep sea bed (up to three tries for its tile)
    if (ihash(cx, cy, s + 905) < 1 / SUNK_EVERY) for (let i = 0; i < 3; i++) {
      const tx = x0 + Math.floor(ihash(cx, cy, s + 910 + i) * CHUNK), ty = y0 + Math.floor(ihash(cx, cy, s + 920 + i) * CHUNK);
      if (!water(tx, ty)) continue;
      const x = tx + 0.5, y = ty + 0.5, b = bed(x, y);
      if (!b || !b.sea || b.h > -6) continue;
      add('sunken_chest', tx, ty, x, y, b.h, { yaw: ihash(tx, ty, s + 930) * Math.PI * 2 });
      break;
    }
    let weeds = 0;
    for (let ty = y0; ty < y0 + CHUNK; ty++) for (let tx = x0; tx < x0 + CHUNK; tx++) {
      if (taken.has(ty * 65536 + tx)) continue;
      // (the rolls, cheapest first: no climate call for a tile that would hold nothing)
      const oyster = vnoise(tx * 0.05, ty * 0.05, s + 906) > 0.7 && ihash(tx, ty, s + 904) < 0.05;
      const mussel = !oyster && ihash(tx, ty, s + 907) < 0.006;
      const shell = !oyster && !mussel && ihash(tx, ty, s + 901) < 0.02;
      const weed = !oyster && !mussel && !shell && weeds < WEEDS_MAX && vnoise(tx * 0.08, ty * 0.08, s + 902) > 0.62 && ihash(tx, ty, s + 903) < 0.3;
      if (!(oyster || mussel || shell || weed) || !water(tx, ty)) continue;
      const [x, y] = spot(tx, ty, oyster ? 940 : mussel ? 942 : shell ? 944 : 946), b = bed(x, y);
      if (!b) continue;
      const h = b.h;
      if (oyster && b.sea && h < -4) add('oyster', tx, ty, x, y, h, { yaw: ihash(tx, ty, s + 950) * Math.PI * 2 });
      else if (mussel && b.lake && !b.sea && h < -3) add('mussel', tx, ty, x, y, h, { yaw: ihash(tx, ty, s + 951) * Math.PI * 2 });
      // (shells always at swimming depth, never in the wading band: there they would be gather targets on foot)
      else if (shell && b.sea && h > -5 && h < -1.2) add('seashell', tx, ty, x, y, h, { yaw: ihash(tx, ty, s + 952) * Math.PI * 2 });
      else if (weed && (b.sea || b.lake) && h > -10 && h < -1.5) {
        // (never poking out of the water: at most 0.4 m under it)
        const tall = Math.min(0.6 + ihash(tx, ty, s + 908) * 1.2, WATER_Y - h - 0.4);
        if (tall >= 0.3) { add('seaweed', tx, ty, x, y, h, { tall, yaw: ihash(tx, ty, s + 953) * Math.PI * 2 }); weeds++; }
      }
    }
    return finds.length ? { finds } : NO_SEABED;
  }

  // Trees, bushes and rocks of a chunk. Each object carries its type (kind), a unique key,
  // and its collision (col); so the world can remove them and put them back.
  // Everything goes at the centre of its tile (tx + 0.5, ty + 0.5) and there is at most one object per tile,
  // as in Minecraft: so the player can build tile by tile around what is there,
  // and each tile is free or fully occupied, never half.
  // keep: keep it in the cache (false: it is only looked at, like the contact shadow, which asks for many chunks once)
  content(cx, cy, keep = true) {
    cx = own(cx);
    const key = `${cx},${cy}`, hit = this.cache.get(key);
    // (on a hit, the key goes to the end: the cache evicts the least used, not the first that came in)
    if (hit) { if (keep) { this.cache.delete(key); this.cache.set(key, hit); } return hit; }
    const s = this.seed;
    const objects = [];
    const taken = new Set();   // tiles already occupied ("tx,ty"): the first that arrives keeps it
    // (a road: nothing grows on it, nor anything big by its sides. What would have been there keeps its tile: the rest is as without it)
    const road = this.roads?.mask(cx, cy) || null, town = inCity(cx * CHUNK + 8, cy * CHUNK + 8, 200);   // (the city's own land has its own trees: src/city.js)
    const add = (kind, tx, ty, r) => {
      const t = `${tx},${ty}`;
      if (taken.has(t)) return;
      taken.add(t);
      if (town && cityOwn(tx, ty)) return;
      if (road && road[(ty - cy * CHUNK) * CHUNK + tx - cx * CHUNK] & (FLOWER_KINDS.has(kind) ? 1 : 2)) return;
      const x = tx + 0.5, y = ty + 0.5;   // centre of the tile
      const o = { kind, x, y, key: `${x.toFixed(2)},${y.toFixed(2)}` };
      if (r) o.col = { x, y, r };
      // (the rocks have a height, top: one climbs on top walking, and the ground collision does not count them; see
      // entities.js)
      if (r && (kind === 'rock' || kind === 'boulder' || kind === 'snowBoulder')) o.col.top = kind === 'rock' ? 0.3 : 0.85;
      if (r && kind === 'bush') o.col.shrub = true;   // (a shrub, not a trunk: the camera keeps less room from it, three/engine.js CAM_ROOM)
      if (FLOWER_KINDS.has(kind)) o.flower = true;
      objects.push(o);
    };
    // (the slopes where the ground is rock: no bushes or flowers grow there. With the unlevelled relief, which is the one
    // known here; sl: the rise per metre, with rock from about 0.6 (see terrain.js and grassKeep in ground.js))
    const steep = (x, y, sl) => !village.inBounds(x, y) && Math.hypot(this.groundAt(x + 0.5, y) - this.groundAt(x - 0.5, y), this.groundAt(x, y + 0.5) - this.groundAt(x, y - 0.5)) > sl;
    // The bushes of the village garden: like the others, they are mown (and what is mown does not come back)
    for (const [tx, ty] of village.gardenBushes()) if (Math.floor(tx / CHUNK) === cx && Math.floor(ty / CHUNK) === cy) add('bush', tx, ty, 0.45);

    // Big plants: at most one per cell of 2×2 tiles. Chance chooses which of the four
    // tiles of the cell it takes (the same one where the loose point used to fall, but now centred).
    for (let ty = cy * CHUNK; ty < (cy + 1) * CHUNK; ty += 2) {
      for (let tx = cx * CHUNK; tx < (cx + 1) * CHUNK; tx += 2) {
        const s = seedAt(tx, ty, this.seed);
        const px = tx + (ihash(tx, ty, s + 50) < 0.5 ? 0 : 1), py = ty + (ihash(tx, ty, s + 51) < 0.5 ? 0 : 1);
        const x = px + 0.5, y = py + 0.5;
        if (village.keepClear(x, y)) continue;
        const b = this.biomeAt(x, y), roll = ihash(tx, ty, s + 52) / village.clearing(x, y);
        { const k = treeAt(tx, ty, b, s); if (k !== undefined) { if (k) k[0] === '=' ? add(k.slice(1), tx, ty, 0.35) : add(k, px, py, 0.35); continue; } }   // (earth.js; = in its row)
        const thick = 0.6 + THICK(x, y, s + 9) * 0.6;   // clearings inside the forests
        const pineMix = PINE_MIX(x, y, s + 60) > 0.58;
        if (b === B.MEADOW && roll < 0.06) add(ihash(tx, ty, s + 53) < 0.06 ? 'fruit' : pineMix ? 'pine' : 'oak', px, py, 0.35);
        else if (b === B.FOREST && roll < 0.55 * thick) add(pineMix ? 'pine' : ihash(tx, ty, s + 53) < 0.03 ? 'fruit' : 'oak', px, py, 0.35);
        else if (b === B.PINES && roll < 0.6 * thick) add('pine', px, py, 0.35);
        else if (b === B.SNOW && roll < 0.28 * thick) add('snowPine', px, py, 0.35);
        else if (b === B.SWAMP && roll < 0.22) add('swampTree', px, py, 0.4);
        else if (b === B.DESERT && roll < 0.07) add('cactus', px, py, 0.3);
        else if (b === B.BEACH && roll < 0.05 && climate(x, y, s).T > 0.45) add('palm', px, py, 0.3);   // palms only on warm beaches
        else if (b === B.ROCKY && roll < 0.14) add('boulder', px, py, 0.7);
        else if (b === B.ROCKY && roll < 0.2) add('pine', px, py, 0.35);
      }
    }
    // Bushes, scrub and loose rocks, only on tiles that are left free
    const mixed = !!keptLand(), few = shrubsAt(cx * CHUNK + 8, cy * CHUNK + 8, s);   // (how many: see also earth.js)
    for (let ty = cy * CHUNK; ty < (cy + 1) * CHUNK; ty++) {
      for (let tx = cx * CHUNK; tx < (cx + 1) * CHUNK; tx++) {
        const s = seedAt(tx, ty, this.seed), r = ihash(tx, ty, s + 70);
        if (r > (mixed ? shrubsAt(tx, ty, s) : few) || taken.has(`${tx},${ty}`)) continue;
        const x = tx + 0.5, y = ty + 0.5;
        if (village.keepClear(x, y) || (village.clearing(x, y) < 0.3 && r > 0.006)) continue;
        const b = this.biomeAt(x, y);
        if (BIOMES[b].water || b === B.ICE) continue;   // (nothing grows on the water and the ice)
        if (b === B.DESERT) { add('deadBush', tx, ty, 0); continue; }
        if (b === B.SNOW) { if (r < 0.006) add('snowBoulder', tx, ty, 0.6); continue; }
        if (r < 0.005 || b === B.ROCKY || b === B.BEACH) {
          const i = Math.floor(ihash(tx, ty, s + 71) * 4);   // four sizes of rock
          add('rock', tx, ty, 0.25 + i * 0.05);
        } else if (!steep(x, y, 0.62)) {
          add('bush', tx, ty, 0.45);
        }
      }
    }
    // Flowers, in patches, on the tiles still free (also in the village grass)
    for (let ty = cy * CHUNK; ty < (cy + 1) * CHUNK; ty++) for (let tx = cx * CHUNK; tx < (cx + 1) * CHUNK; tx++) {
      const s = seedAt(tx, ty, this.seed);
      if (taken.has(`${tx},${ty}`) || vnoise(tx * 0.21, ty * 0.21, s + 7) < 0.64) continue;
      const x = tx + 0.5, y = ty + 0.5, b = this.biomeAt(x, y);
      if ((b !== B.MEADOW && b !== B.FOREST) || ihash(tx, ty, s + 75) > (b === B.MEADOW ? 0.42 : 0.12) || village.keepClear(x, y) || !village.isGrass(x, y) || steep(x, y, 0.55)) continue;
      add(vnoise(tx * 0.09 + 3, ty * 0.09, s + 8) > 0.5 ? 'margarita' : 'diente_leon', tx, ty, 0);
    }
    const out = { objects };
    if (!keep) return out;
    this.cache.set(key, out);
    if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value);
    return out;
  }

  // Thumbnail of the chunk for the map: one pixel per tile
  thumbnail(cx, cy) {
    cx = own(cx);
    const c = mk(CHUNK, CHUNK), g = c.getContext('2d'), img = g.createImageData(CHUNK, CHUNK);
    for (let j = 0; j < CHUNK; j++) {
      for (let i = 0; i < CHUNK; i++) {
        const x = cx * CHUNK + i + 0.5, y = cy * CHUNK + j + 0.5;
        let col = BIOMES[this.biomeAt(x, y)].rgb[1];
        if (village.inBounds(x, y)) {
          if (village.inOwnHouse(x, y) || village.inTavern(x, y) || Object.values(village.HOUSES).some(h => village.houseStands(h) && x > h.x0 && x < h.x1 && y > h.y0 && y < h.y1)) col = rgbOf(ROOF);
          else if (village.pondDist(x, y) < 1) col = rgbOf(POND);
          else if (village.distToPath(x, y) < 0.8) col = rgbOf(PATH);
        }
        img.data.set([...col, 255], (j * CHUNK + i) * 4);
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }
}
