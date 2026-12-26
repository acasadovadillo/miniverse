// The contact shadow on the graphics card (the shapes and the numbers: world/contact.js). A single world texture, with
// two channels and 25 cm per pixel, that covers the 5 × 5 ground blocks around the camera (terrain.js) with
// wrapping addresses: block bx goes to slot bx mod 5, so the world's neighbours are neighbours in the texture and
// filtering leaves no seams between blocks. It is read by the ground, the grass and the house floors: at the foot of a
// wall, under a table or next to a rock less sky light arrives, and under tree crowns too, and beyond the
// real shadows (at about 24-30 m), less sun too: the far forest stops floating.
// It is only redone where something changes (something is built, removed, felled, the season changes), in the ground's
// separate thread.
// ?contacto=0 turns it off (to compare in the same code) and ?contacto=ver paints only the occlusion, to tune it.
import * as THREE from 'three';
import { CHUNK } from '../world/gen.js';
import { wrapIndex } from '../world/planet.js';
import { AO_PX, TILE, shapesOf, shapesIn, rasterTile, hashShapes, seasonShapes } from '../world/contact.js';
import { opcion, apagada } from '../opciones.js';

const BLOCK = CHUNK * 4;                 // (the same as ground.js: 4 × 4 chunks per block)
const SLOTS = 5;                         // blocks a side (terrain.js's 2 × RADIUS + 1)
const SIDE = BLOCK * AO_PX;              // pixels a side of a block (256)
const ATLAS = SLOTS * SIDE;              // pixels a side of the texture (1280)
const WORLD = ATLAS / AO_PX;             // metres it spans before wrapping (320)
export const CONTACT_INV = 1 / WORLD;    // (world metres to the atlas's uv: the people's light reads it too, peoplelight.js)
const Q = opcion('contacto');
export const AO_ON = !apagada('contacto');   // (?contacto=0: without it; see opciones.js)
// (?contacto=rojo: red where there is contact and green where there is only crown, to see how far each thing reaches)
const SEE = Q === 'ver' ? 1 : Q === 'rojo' ? 2 : 0;
// How much the contact takes from direct light (the sun and nearby lights): less than from the sky, because the sun
// already has its real shadow; even so, at the foot of a wall, even in the sun, the ground settles. And the crown,
// outside the shadow zone, in the sun: there it acts as the tree's shadow
const K_DIRECT = 0.5, K_CANOPY_SUN = 1;
const CANOPY_H = 3.2;                    // m: at what height the crown is (to shift its far shadow away from where the sun comes from)
const OFF_MAX = 7;                       // … at most, with the sun low

// The texture and its copy in memory: they are the same buffer (if the graphics card loses the context, Three uploads it
// again from there).
// They are made with the game's renderer (setRenderer): without a screen (the server) there is neither
let DATA = null, atlas = null;
// k: x, how much the contact takes from the sun; y, how much the crown takes from the sun outside the shadow zone; z, see
// only the occlusion; w, on (only while the world is drawn: see engine.js, draw). off: which way the far crown shifts
export const CONTACT = { map: { value: null }, k: { value: new THREE.Vector4(K_DIRECT, K_CANOPY_SUN, SEE, 0) }, off: { value: new THREE.Vector2() } };
// The floor of the woods (terrain.js, litter: what the ground is like under the crowns, from this same texture): its colour by
// season, fallen leaves, set by whoever draws the ground cover (nature3d.js buildGround). And whether a renderer has the texture
export const LITTER = { value: new THREE.Color('#5d5138') };
export const contactIn = r => AO_ON && r === MAIN;
let MAIN = null;
export function setRenderer(r) {
  if (!AO_ON || MAIN) return;
  DATA = new Uint8Array(ATLAS * ATLAS * 2).fill(255);
  atlas = new THREE.DataTexture(DATA, ATLAS, ATLAS, THREE.RGFormat, THREE.UnsignedByteType);
  atlas.wrapS = atlas.wrapT = THREE.RepeatWrapping;
  atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.magFilter = THREE.LinearFilter;
  // (anisotropy 2: it is a soft texture, of 25 cm per pixel; with more, in first person one only pays more reads)
  atlas.generateMipmaps = true; atlas.anisotropy = 2; atlas.flipY = false;
  atlas.needsUpdate = true;
  CONTACT.map.value = atlas;
  MAIN = r; r.initTexture(atlas);
}
// Where the sun comes from (dir: toward it, the shadow map's): the shadow of a crown at CANOPY_H falls on the other
// side
export function contactSun(dir) {
  const k = CANOPY_H / Math.max(0.15, dir.y), o = CONTACT.off.value.set(dir.x * k, dir.z * k);
  if (o.length() > OFF_MAX) o.setLength(OFF_MAX);
}
export const contactOn = on => { CONTACT.k.value.w = on && MAIN ? 1 : 0; };
// The graphics card lost the context and has recovered it: the texture, whole again from its copy in memory
export function contactRestored() { if (MAIN) atlas.needsUpdate = true; }

// The shaders' code. It is added only in the game's renderer: the portrait, the preview and the icons have
// their own (another context, another program cache: the same key does not clash) and there the texture would be uploaded for
// nothing. mode: 'frag' (ground and house floors: read at each pixel; pos, what gives the world xz position if there is
// already a varying for it), 'vert' or 'vertInst' (the grass: read at the vertex, and not at each pixel of the blades; with
// instances, at the foot of each blade, given by its blade attribute)
const INV = (1 / WORLD).toFixed(8);
export const CONTACT_UV = INV;
const PARS = 'uniform sampler2D uContact;\nuniform vec4 uCK;\nuniform vec2 uCOff;\n';
// (what is missing of the shadow zone: 0 inside, 1 outside, with the same ramp look.js uses to fade the shadow toward
// its edge. So, where the real shadow goes, the crown's comes in, without adding up or leaving a gap)
const OUTSIDE = `float cOut = 1.0;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
    vec4 cSc = vDirectionalShadowCoord[ 0 ]; cSc.xyz /= cSc.w;
    vec2 cBd = abs(cSc.xy * 2.0 - 1.0);
    cOut = cSc.z > 1.0 ? 1.0 : smoothstep(0.82, 1.0, max(cBd.x, cBd.y));
  #endif`;
// (what it does with the light: to the sky, the contact and the crown; to the sun, part of the contact and, outside the
// shadow zone, the crown shifted toward the sun)
const APPLY = `
    cA = mix(vec2(1.0), cA, uCK.w); cG = mix(1.0, cG, uCK.w);
    float cAmb = cA.r * cA.g, cDir = mix(1.0, cA.r, uCK.x) * mix(1.0, cG, cOut * uCK.y);
    reflectedLight.indirectDiffuse *= cAmb; reflectedLight.indirectSpecular *= cAmb;
    reflectedLight.directDiffuse *= cDir; reflectedLight.directSpecular *= cDir;
    if (uCK.z > 0.5 && uCK.w > 0.5) {
      reflectedLight.directDiffuse = vec3(0.0); reflectedLight.directSpecular = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0);
      reflectedLight.indirectDiffuse = uCK.z > 1.5 ? (cA.r < 0.97 ? vec3(1.0, 0.0, 0.0) : cA.g < 0.97 ? vec3(0.0, 1.0, 0.0) : vec3(0.2)) : vec3(0.6 * cAmb * mix(1.0, cG, cOut));
    }`;
export function injectContact(sh, renderer, mode, pos = null) {
  if (!AO_ON || renderer !== MAIN) return;
  sh.uniforms.uContact = CONTACT.map; sh.uniforms.uCK = CONTACT.k; sh.uniforms.uCOff = CONTACT.off;
  if (mode === 'frag') {
    let P = pos;
    if (!P) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCW;')
        .replace('#include <project_vertex>', 'vCW = (modelMatrix * vec4(transformed, 1.0)).xz;\n#include <project_vertex>');
      P = 'vCW';
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS + (pos ? '' : 'varying vec2 vCW;\n'))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  {
    vec2 cUV = ${P} * ${INV}, cDx = dFdx(cUV), cDy = dFdy(cUV);
    vec2 cA = vec2(1.0); float cG = 1.0;
    ${OUTSIDE}
    // (solo se lee con la sombra encendida: uCK.w es igual en toda la pasada, así que el if no cuesta. La copa corrida,
    // solo donde hace falta: fuera de la zona de sombras, con las derivadas de fuera del if)
    if (uCK.w > 0.5) {
      cA = texture2D(uContact, cUV).rg;
      if (cOut > 0.001) cG = textureGrad(uContact, cUV + uCOff * ${INV}, cDx, cDy).g;
    }
    ${APPLY}
  }`);
    return;
  }
  // (in the clumps, the foot of each blade: the clump fills its whole tile, and next to a wall its centre is almost a
  // metre away, where the shadow no longer reaches; the nine corners of a blade read the same, so the whole blade darkens
  // alike.
  // The blades the level of detail has sunk into their root (gk = 0: from afar 28 or 10 of 72 are left, and none past the
  // end of the grass) read nothing: they are not seen. With a real if, not with ?:, so the second read is not always
  // done)
  const root = mode === 'vertInst' ? '(modelMatrix * instanceMatrix * vec4(blade.y, 0.0, blade.z, 1.0)).xz' : '(modelMatrix * vec4(position, 1.0)).xz';
  const live = mode === 'vertInst' ? 'uCK.w > 0.5 && gk > 0.001' : 'uCK.w > 0.5';
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PARS + 'varying vec4 vAO;')
    .replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
  vAO = vec4(1.0);
  if (${live}) {
    vec2 cUV = ${root} * ${INV};
    vAO.rg = texture2D(uContact, cUV).rg;
    ${OUTSIDE}
    vAO.a = cOut;
    if (cOut > 0.001) vAO.b = texture2D(uContact, cUV + uCOff * ${INV}).g;
  }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS + 'varying vec4 vAO;')
    .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  {
    vec2 cA = vAO.rg; float cG = vAO.b, cOut = vAO.a;
    ${APPLY}
  }`);
}
// The program key with the contact shadow (so it does not share a program with the one without it)
export const contactKey = key => (AO_ON ? key + '-c' : key);

// ---------- the atlas, by blocks ----------
const slot = b => ((b % SLOTS) + SLOTS) % SLOTS;
const POLL_MS = 120;
const SAP_MS = 20000;     // how often it checks whether any chunk has changed (it only compares numbers: about 400 lookups)
const PUMP_MS = 1.5;     // what each frame may spend gathering shapes (and, with no separate thread, painting them)
const UPLOADS = 3;       // blocks uploaded to the graphics card at most per frame
const SCRATCH = new Map();
// What the contact shadow keeps of terrain.js's ground blocks: the shapes of each chunk (with their version, to
// know when to redo them), which chunks of each block are still to paint, what was asked of the thread and what must be
// uploaded
export class ContactField {
  constructor(terrain) {
    this.t = terrain;
    this.chunks = new Map();   // "cx,cy" → { v, season, S, hash, stale }
    this.world = null; this.vil = null; this.season = -1;
    this.poll = 0;
    this.area = null;          // [cx0, cy0, cx1, cy1]: the chunks of the 5 × 5 blocks (what is outside is not looked at)
    // The chunks outside the area that were taken as empty when painting an edge block. When the area moves and
    // they come in, on gathering their shapes for the first time what is around is repainted: otherwise, on each line
    // between blocks crossed while walking a strip would be left without the occlusion (or the crown) of what is on the
    // other side
    this.emptied = new Set();
    this.clean = new Set();    // the atlas slots that are blank on the graphics card too (no need to upload them)
    this.villageSplit = null;
    this.stats = { tiles: 0, uploads: 0, ms: 0, frames: 0, local: 0, t: performance.now() };
    this.local = false;        // (the separate thread failed with one of these jobs: they are painted here)
  }
  get on() { return !!MAIN; }
  // Another game or another world: everything blank
  reset() {
    if (DATA) { DATA.fill(255); atlas.needsUpdate = true; for (let i = 0; i < SLOTS * SLOTS; i++) this.clean.add(i); }
    this.chunks.clear(); this.emptied.clear(); this.world = null; this.vil = null; this.villageSplit = null;
  }
  // A new block: its slot blank already (otherwise for a moment the occlusion of the block that held it before would show)
  // and its 16 chunks to paint
  added(blk) {
    if (!MAIN) return;   // (off: nothing to paint nor wait for)
    const hx = slot(blk.bx) * SIDE, hz = slot(blk.bz) * SIDE, h = slot(blk.bz) * SLOTS + slot(blk.bx), clean = this.clean.has(h);
    if (!clean) for (let j = 0; j < SIDE; j++) DATA.fill(255, ((hz + j) * ATLAS + hx) * 2, ((hz + j) * ATLAS + hx + SIDE) * 2);
    // (upNow: the blank slot is uploaded now, whole, if it was not already so on the graphics card; blank: it is a
    // freshly emptied slot, which goes before the others when uploading)
    blk.ao = { dirty: new Set(Array.from({ length: 16 }, (_, i) => i)), urgent: false, seq: new Uint32Array(16), flying: new Set(), up: [0, 0, 3, 3], upNow: !clean, blank: !clean };
  }
  // The season changed: the crowns (the deciduous ones, in winter, hardly cover the sky). Only their strength changes:
  // it is changed in the shapes already there (without gathering them again: that would be 400 chunks) and painted
  // again where there are any
  seasonChanged(season) {
    for (const c of this.chunks.values()) {
      if (c.stale) continue;
      const hash = hashShapes(seasonShapes(c.S, season));
      if (hash !== c.hash) { c.hash = hash; this.mark(c.cx, c.cy, false); }
    }
  }
  // The village houses changed (a finished project): their shapes, again
  villageChanged() { this.villageSplit = null; for (const c of this.chunks.values()) c.stale = true; }

  // Every frame (from Terrain.update): checks whether something changed, gathers shapes and requests them, and uploads
  // what has arrived
  update(x, z) {
    if (!MAIN) return;
    const t0 = performance.now(), T = this.t, w = T.world;
    if (!w?.colliderShapes) return;
    if (w !== this.world) { this.chunks.clear(); this.emptied.clear(); this.world = w; this.vil = w.village; this.villageSplit = null; }
    if (w.village !== this.vil) { this.vil = w.village; this.villageSplit = null; for (const c of this.chunks.values()) c.stale = true; }
    const now = T.gen?.here ?? 0;
    if (now !== this.season) { const was = this.season; this.season = now; if (was !== -1) this.seasonChanged(this.season); }
    const bx = Math.floor(x / BLOCK), bz = Math.floor(z / BLOCK), n = BLOCK / CHUNK;
    const area = [(bx - 2) * n, (bz - 2) * n, (bx + 3) * n - 1, (bz + 3) * n - 1];
    if (!this.area || area[0] !== this.area[0] || area[1] !== this.area[1]) {
      this.area = area;
      for (const k of this.chunks.keys()) { const [cx, cy] = k.split(',').map(Number); if (!this.inArea(cx, cy)) this.chunks.delete(k); }
      // (those taken as empty that no longer touch any block: neither inside nor in the ring around)
      for (const k of this.emptied) { const [cx, cy] = k.split(',').map(Number); if (cx < area[0] - 1 || cx > area[2] + 1 || cy < area[1] - 1 || cy > area[3] + 1) this.emptied.delete(k); }
    }
    // (if the separate thread failed, what had been asked of it goes back to the list: it is painted here)
    const local = this.local || !T.workers.length;
    if (local) for (const b of T.blocks.values()) if (b.ao?.flying.size) { for (const i of b.ao.flying) b.ao.dirty.add(i); b.ao.flying.clear(); }
    if (t0 > this.poll) { this.poll = t0 + POLL_MS; this.check(t0); }
    this.pump(x, z, t0, local);
    this.flush(x, z);
    const s = this.stats; s.ms += performance.now() - t0; s.frames++;
  }
  inArea(cx, cy) { const a = this.area; return !!a && cx >= a[0] && cx <= a[2] && cy >= a[1] && cy <= a[3]; }
  // Has any chunk changed? (its version: Overworld.touch raises it when building, removing, felling… and the multiplayer
  // when receiving a change). It is marked, and so are those around it (walls and fences join their neighbours)
  // Planted saplings grow with the days without the chunk's version changing: the chunks that have any are checked
  // again every SAP_MS (if nothing changed, the footprint is the same and nothing is painted)
  check(now) {
    const w = this.world, sap = now > (this.sapT || 0);
    if (sap) this.sapT = now + SAP_MS;
    for (const c of this.chunks.values()) {
      if (c.stale) continue;
      // (the version first: a real change is urgent and reaches the neighbours, even if it is time to check the
      // saplings)
      if (deltaV(w, c.cx, c.cy) !== c.v) {
        c.stale = true; c.near = true;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const o = this.chunks.get(`${c.cx + dx},${c.cy + dy}`); if (o) { o.stale = true; o.near = true; } }
      } else if (sap && c.sap) c.stale = true;
    }
  }
  // A chunk's shapes (the cache's if they hold; if not, they are remade and, if they changed, marked to paint the
  // chunks they reach)
  shapes(cx, cy) {
    const k = `${cx},${cy}`;
    if (!this.inArea(cx, cy)) { this.emptied.add(k); return EMPTY; }
    const c = this.chunks.get(k);
    if (c && !c.stale) return c.S;
    const w = this.world, T = this.t, v = deltaV(w, cx, cy);
    const data = w.colliderShapes(cx, cy);
    const at = { lifted: (tx, ty) => (w.levelAt(tx + 0.5, ty + 0.5) ?? 0) - T.heightAt(tx + 0.5, ty + 0.5) > 0.28, floorAt: (tx, ty) => !!w.at('floor', tx, ty) };
    const S = shapesOf(data, this.season, at, this.villageIn(cx, cy)), hash = hashShapes(S);
    // (if it changed; or, the first time, if some edge block painted it while it was still outside, as empty)
    const was = this.emptied.delete(k);
    if (c ? c.hash !== hash : was && S.length) this.mark(cx, cy, !!c?.near);
    this.chunks.set(k, { cx, cy, v, S, hash, stale: false, near: false, sap: data.objects.some(o => o.sapling) });
    return S;
  }
  // What is fixed in the village that falls in the chunk (its collisions go apart, in village.colliders; without the
  // pond's ellipse)
  villageIn(cx, cy) {
    const vil = this.world.village;
    if (!vil) return null;
    if (!this.villageSplit) {
      const m = (this.villageSplit = new Map()), at = (x, y) => { const key = `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`; if (!m.has(key)) m.set(key, { colliders: [], objects: [] }); return m.get(key); };
      for (const c of vil.colliders) if (c.rx === undefined) at(c.x ?? (c.x0 + c.x1) / 2, c.y ?? (c.y0 + c.y1) / 2).colliders.push(c);
      for (const o of vil.objects) if (o.nature) at(o.x, o.y).objects.push(o);
    }
    return this.villageSplit.get(`${cx},${cy}`) || null;
  }
  // Paint again the chunks around chunk (cx, cy): a chunk's shapes reach at most the next one
  mark(cx, cy, urgent) {
    const T = this.t;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx, y = cy + dy, b = T.blocks.get(`${Math.floor(x / 4)},${Math.floor(y / 4)}`);
      if (!b?.ao) continue;
      b.ao.dirty.add((y - b.bz * 4) * 4 + (x - b.bx * 4));
      if (urgent) b.ao.urgent = true;
    }
  }
  // What is left to paint, from urgent (something that just changed) and near to far: the shapes that
  // reach the block are gathered and its chunks asked of the separate thread at once (or, without it, painted here,
  // little by little)
  pump(x, z, t0, local) {
    const T = this.t, over = () => performance.now() - t0 > PUMP_MS;
    // First, the shapes that must be remade (what changed, the season, the village), from near to far: so
    // one knows which chunks must be painted again (only those that something that changed reaches)
    const dist = (cx, cy) => Math.abs((cx + 0.5) * CHUNK - x) + Math.abs((cy + 0.5) * CHUNK - z);
    const stale = [];
    for (const c of this.chunks.values()) if (c.stale) stale.push(c);
    if (stale.length) {
      stale.sort((a, b) => (b.near - a.near) || dist(a.cx, a.cy) - dist(b.cx, b.cy));
      for (const c of stale) { if (over() && !c.near) break; this.shapes(c.cx, c.cy); }
    }
    const list = [];
    for (const b of T.blocks.values()) if (b.ao?.dirty.size) list.push(b);
    if (!list.length) return;
    const d = b => (b.ao.urgent ? -1e9 : 0) + Math.hypot(b.bx * BLOCK + BLOCK / 2 - x, b.bz * BLOCK + BLOCK / 2 - z);
    list.sort((a, b) => d(a) - d(b));
    for (const b of list) {
      if (over() && !b.ao.urgent) break;
      // The shapes of the 6 × 6 chunks (the block and its ring) that reach the block. The missing ones are made now,
      // until this frame's time runs out (the urgent ones, all): if it does not suffice, it continues in the next
      const lists = [], c0x = b.bx * 4, c0y = b.bz * 4;
      let full = true;
      for (let cy = c0y - 1; cy <= c0y + 4 && full; cy++) for (let cx = c0x - 1; cx <= c0x + 4; cx++) {
        if (!this.fresh(cx, cy) && over() && !b.ao.urgent) { full = false; break; }
        lists.push(this.shapes(cx, cy));
      }
      if (!full) break;
      const x0 = b.bx * BLOCK, z0 = b.bz * BLOCK, tiles = [...b.ao.dirty];
      const S = shapesIn(lists, x0 - 4, z0 - 4, x0 + BLOCK + 4, z0 + BLOCK + 4);
      const pri = b.ao.urgent ? -1 : d(b) / BLOCK + 0.75;
      b.ao.dirty.clear(); b.ao.urgent = false;
      if (local) {
        // (with no thread: right here, one chunk at a time and until what is due this frame runs out; the rest, in the
        // next)
        const px = (this.px ||= new Uint8Array(TILE * TILE * 2));
        for (let i = 0; i < tiles.length; i++) {
          if (i && performance.now() - t0 > PUMP_MS * 2) { for (const r of tiles.slice(i)) b.ao.dirty.add(r); break; }
          const ti = tiles[i];
          rasterTile(S, x0 + (ti % 4) * CHUNK, z0 + ((ti / 4) | 0) * CHUNK, px);
          this.paste(b, ti, px); this.stats.local++;
        }
        continue;
      }
      // (each chunk with its number: what arrives from an earlier, older request does not overwrite the new one)
      const seqs = tiles.map(ti => (b.ao.seq[ti] = ++SEQ));
      for (const ti of tiles) b.ao.flying.add(ti);
      T.ask('ao', `${b.bx},${b.bz}`, pri, { bx: b.bx, bz: b.bz, x0, z0, tiles, seqs, shapes: S }, [S.buffer]);
      this.stats.tiles += tiles.length;
    }
  }
  fresh(cx, cy) { if (!this.inArea(cx, cy)) return true; const c = this.chunks.get(`${cx},${cy}`); return !!c && !c.stale; }
  // What the separate thread returns (terrain.js, onResult)
  result(m) {
    const b = this.t.blocks.get(`${m.bx},${m.bz}`);
    if (!b?.ao) return;
    m.tiles.forEach((ti, i) => { if (m.seqs[i] !== b.ao.seq[ti]) return; b.ao.flying.delete(ti); this.paste(b, ti, m.pixels[i]); });
  }
  // A job that failed in the thread: its chunks, back to the list, and from now on they are painted here
  failed(m) {
    const b = this.t.blocks.get(`${m.bx},${m.bz}`);
    this.local = true;
    if (b?.ao) for (const ti of m.tiles || []) { b.ao.flying.delete(ti); b.ao.dirty.add(ti); }
  }
  // A chunk's pixels, to the copy in memory and to the list of what must be uploaded
  paste(b, ti, px) {
    const ci = ti % 4, cj = (ti / 4) | 0, hx = slot(b.bx) * SIDE + ci * TILE, hz = slot(b.bz) * SIDE + cj * TILE;
    this.clean.delete(slot(b.bz) * SLOTS + slot(b.bx));
    for (let j = 0; j < TILE; j++) DATA.set(px.subarray(j * TILE * 2, (j + 1) * TILE * 2), ((hz + j) * ATLAS + hx) * 2);
    const u = b.ao.up;
    if (!b.ao.upNow) { b.ao.upNow = true; u[0] = u[2] = ci; u[1] = u[3] = cj; }
    else { u[0] = Math.min(u[0], ci); u[1] = Math.min(u[1], cj); u[2] = Math.max(u[2], ci); u[3] = Math.max(u[3], cj); }
  }
  // To the graphics card, what changed in a few blocks (one rectangle per block), from nearest to furthest and the
  // freshly emptied slots before anything; and the mipmaps of the whole texture, only once at the end
  flush(x, z) {
    const todo = [];
    for (const b of this.t.blocks.values()) if (b.ao?.upNow && b.mesh) todo.push(b);
    if (!todo.length) return;
    const done = () => { for (const b of todo) { b.ao.upNow = false; b.ao.blank = false; } };
    // (if it is already going to be uploaded whole, because it was requested and nothing has been drawn with it yet, it
    // already carries everything: Three uploads it from the copy in memory)
    if (MAIN.properties.get(atlas).__version !== atlas.version) { done(); return; }
    // (many freshly emptied slots, more than those of a row and a column of blocks, as when teleporting: whole,
    // once. Otherwise, for a few frames the ground where one arrived would show the occlusion of the previous spot.
    // Walking, at most 9 come in, two blocks away, in the fog: those go in parts, the empty ones first)
    let blank = 0;
    for (const b of todo) if (b.ao.blank) blank++;
    if (blank > 2 * SLOTS - 1) { atlas.needsUpdate = true; done(); return; }
    const d = b => (b.ao.blank ? -1e9 : 0) + Math.hypot(b.bx * BLOCK + BLOCK / 2 - x, b.bz * BLOCK + BLOCK / 2 - z);
    todo.sort((a, b) => d(a) - d(b));
    todo.length = Math.min(todo.length, UPLOADS);
    try {
      todo.forEach((b, n) => {
        const u = b.ao.up, ci0 = u[0], cj0 = u[1], wpx = (u[2] - u[0] + 1) * TILE, hpx = (u[3] - u[1] + 1) * TILE;
        const hx = slot(b.bx) * SIDE + ci0 * TILE, hz = slot(b.bz) * SIDE + cj0 * TILE, key = wpx * 10000 + hpx;
        let s = SCRATCH.get(key);
        if (!s) { s = new THREE.DataTexture(new Uint8Array(wpx * hpx * 2), wpx, hpx, THREE.RGFormat, THREE.UnsignedByteType); SCRATCH.set(key, s); }
        const dd = s.image.data;
        for (let j = 0; j < hpx; j++) dd.set(DATA.subarray(((hz + j) * ATLAS + hx) * 2, ((hz + j) * ATLAS + hx + wpx) * 2), j * wpx * 2);
        // (copyTextureToTexture redoes the mipmaps of the whole texture on each copy: they are turned off for all but the
        // last.
        // It can be done because there is no whole upload pending (see above): generateMipmaps goes into the key with which
        // Three keeps the texture on the graphics card, but that key is only checked when uploading it whole)
        atlas.generateMipmaps = n === todo.length - 1;
        MAIN.copyTextureToTexture(V2.set(hx, hz), s, atlas);
        b.ao.upNow = false; b.ao.blank = false;
        this.stats.uploads++;
      });
    } catch (e) {
      // (if the partial copy does not work, the whole texture, at most three times per second)
      if (!this.warned) { this.warned = true; console.warn('Sombra de contacto: no se puede subir por partes; se sube entera', e); }
      if (performance.now() > (this.whole || 0)) { this.whole = performance.now() + 300; atlas.needsUpdate = true; done(); }
    } finally { atlas.generateMipmaps = true; }
  }
  // Is anything left to do? (for the tests and the bench)
  busy() {
    if (!MAIN) return false;
    for (const b of this.t.blocks.values()) if (b.ao && (b.ao.dirty.size || b.ao.flying.size || b.ao.upNow)) return true;
    return false;
  }
  // For F3: pending chunks (to request and in the thread), requests and uploads per second, and what it costs here
  text() {
    let dirty = 0, flying = 0;
    for (const b of this.t.blocks.values()) if (b.ao) { dirty += b.ao.dirty.size; flying += b.ao.flying.size; }
    const s = this.stats, now = performance.now(), dt = (now - (s.t || now)) / 1000 || 1;
    const out = `contacto: ${dirty} trozos por pedir · ${flying} en el hilo · ${(s.tiles / dt).toFixed(1).replace('.', ',')} pedidos/s · ${(s.uploads / dt).toFixed(1).replace('.', ',')} subidas/s · ${s.frames ? (s.ms / s.frames).toFixed(2).replace('.', ',') : '0'} ms por fotograma · ${this.chunks.size} trozos con formas${this.local || !this.t.workers.length ? ` · ${s.local} pintados aquí` : ''}`;
    if (dt > 2) { s.tiles = s.uploads = s.ms = s.frames = 0; s.t = now; }
    return out;
  }
}
const V2 = new THREE.Vector2(), EMPTY = new Float32Array(0);
let SEQ = 0;
// A chunk's version (without delta(), which adds fields to those of old games), or -1 if it has no changes. Beyond
// the planet's seam, that of the same chunk one lap earlier
const deltaV = (w, cx, cy) => w.deltas.get(`${wrapIndex(cx, CHUNK)},${cy}`)?.v ?? -1;
