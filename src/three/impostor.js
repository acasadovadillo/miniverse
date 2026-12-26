// The far trees as impostors: each species is painted once, at the start and on changing season, from 8
// sides and 2 heights (5° and 40°) into an atlas (its colour and its normal), and from afar each tree is a card that
// faces the camera blending the four nearest views. With the normal, the light is the game's (the sun or the moon, the
// sky, the reflection, the fog and the tone curve), so they are seen by day, at dusk, at night, with snow and with the
// leaves of each season, and they have the near tree's silhouette (leaf cards, the pine's tiers, palm fronds,
// the cactus's arms, bare branches in winter). Two triangles per tree instead of about 200.
//
// The baking does not freeze: it goes in steps (ImpostorAtlas.step, with a cap of time and of views per frame) and its
// programs are compiled in parallel before starting. It is done in the menu (View3D.idle, with the season of where one
// is going to play), so on entering play it is ready; and in the game, on changing season. Meanwhile, the far things
// come out with the old simple trees (buildFarNature). Without a screen (the server, ?modo=servidor) there is no View3D
// nor World3D: this is not even loaded.
import * as THREE from 'three';
import { buildNatureChunk, WIND, WIND_LEAN, DITHER, leafTint, LEAF_LIGHT } from './nature3d.js';
import { UNDER } from '../world/undergrowth.js';
import { treeK, ageOf, BROAD, pineLook } from '../world/treedims.js';
import { CHUNK } from '../world/gen.js';
import { ihash } from '../util.js';
import { opcion, apagada } from '../opciones.js';

const LOW_Q = opcion('q') === 'low';
// ?impostores=0: the far things with the old simple trees (to compare in the same code; see opciones.js)
export const IMPOSTORS_ON = !apagada('impostores');

// The species (one atlas row each): the oak in three (young and two different adults: in autumn, A with more green
// and gold and B with more orange and reddish, like the near oaks of the same variant) and the pine in three (the
// third, snowy; in winter they all get snow and it is one more), so that from afar they do not all look alike
// yaw: which way the tree turns with its rot (nature3d.js, pieces). What is placed with cos/sin(rot) (the branches of the
// oak and the willow, the palm's lean, the cactus's arms) turns the opposite way to what goes with the angle rot (the
// pine's tiers): in each species what shows most from the side rules, and the impostor turns with that
const SETS = [
  { id: 'roble joven', kind: 'oak', age: 0.75 }, { id: 'roble A', kind: 'oak', age: 1, variant: 0 }, { id: 'roble B', kind: 'oak', age: 1, variant: 1 },
  { id: 'frutal', kind: 'fruit', age: 1 }, { id: 'sauce', kind: 'swampTree', age: 1 },
  { id: 'pino A', kind: 'pine', pine: 'fir', age: 1, yaw: -1 }, { id: 'pino B', kind: 'pine', pine: 'fir', age: 1, yaw: -1 }, { id: 'pino C', kind: 'snowPine', age: 1, yaw: -1 },
  { id: 'palmera', kind: 'palm', age: 1 }, { id: 'cactus', kind: 'cactus', age: 1 },
  { id: 'aleppo', kind: 'pine', pine: 'aleppo', age: 1 }, { id: 'stone', kind: 'pine', pine: 'stone', age: 1 },
];
const AZ = 8, ELEV = [5, 40].map(d => d * Math.PI / 180), COLS = AZ * ELEV.length, ROWS = SETS.length;
// Cells of CELL pixels (the normals, half that): with the camera low, at the edge of what is near (about 50 m) a tree
// is about 250 pixels on a Retina screen; further, less. Each view is painted at double size (SS) and shrunk: the
// leaves' edges come out soft. MARGIN: the free pixels around the tree, so the mips (up to level 3)
// do not mix one cell with the next
const CELL = LOW_Q ? 128 : 256, NCELL = CELL / 2, SS = 2, SRC = CELL * SS, MARGIN = LOW_Q ? 4 : 8, INNER = (CELL - 2 * MARGIN) / CELL;
// What is done at most in one step: the views (each one, two drawings and two copies on the graphics card) and the time
const VIEWS_PER_STEP = { menu: 4, game: 2 };

const BLOOM_TINT = { pear: [1, 1.04, 1.02], cherry: [1.04, 0.93, 0.97] };   // (beside the apple blossom of the atlas)
const BAKE_U = { value: 0 };   // 0: the colour; 1: the normal
const v3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), col = new THREE.Color();

// Where each sample tree is planted: any spot where its size for the spot comes out in the middle (k = its
// age), far from everything; the turn it gets there is noted, to orient each impostor like its near tree. It goes
// without tint (neutral: each far tree carries its own in its card's colour, see buildFarImpostors) and with its
// variant
function sample(def, i, season) {
  for (let n = 0; n < 400; n++) {
    const x = 9000.5 + i * 37 + n * 3, y = 9000.5 + n * 5;
    if (Math.abs(ihash(Math.floor(x * 7), Math.floor(y * 7), 11) - 0.5) < 0.04 || n === 399)
      return { kind: def.kind === 'snowPine' && season === 3 ? 'pine' : def.kind, x, y, key: 'impostor:' + i, age: def.age, variant: def.variant, pine: def.pine || 'fir', neutral: true };
  }
}
// The turn of a near tree (nature3d.js, pieces: rot)
const rotOf = o => ihash(Math.floor(o.x * 13) + 1, Math.floor(o.y * 13), 32) * Math.PI * 2;

// A piece of shader: the visibility of the near tree in the chunk of point p (xz), from World3D's mask (MASK
// × MASK chunks from impOrigin; 0: the far one is seen, 1: the near one; in between, blending), in vNear
export const MASK = 32;
export const MASK_GLSL = p => `{ ivec2 mt = ivec2(floor(${p} / ${CHUNK.toFixed(1)})) - ivec2(impOrigin);
        vNear = (all(greaterThanEqual(mt, ivec2(0))) && all(lessThan(mt, ivec2(${MASK})))) ? texelFetch(impMask, mt, 0).r : 0.0; }`;

export class ImpostorAtlas {
  // mask: World3D's mask uniforms ({ impMask, impOrigin, impFar })
  constructor(renderer, mask) {
    this.renderer = renderer;
    this.season = -1; this.ready = false; this.gen = 0; this.job = null;
    this.done = 0; this.total = ROWS * COLS; this.bakeMs = 0;
    this.sets = [];
    this.U = {
      impAlb: { value: null }, impNor: { value: null }, impGrid: { value: new THREE.Vector2(COLS, ROWS) },
      impRows: { value: new THREE.Vector2(ELEV[0], ELEV[1]) }, ...mask,
    };
    this.material = impostorMaterial(this.U);
  }
  // Starts baking the season (whatever was halfway is dropped)
  start(season) {
    this.cancel();
    this.season = season; this.ready = false; this.done = 0; this.bakeMs = 0; this.maxStep = 0; this.steps = 0;
    this.job = this.bake(season);
  }
  // Bakes again (the WebGL context was lost: the atlas is empty)
  invalidate() {
    const s = this.season;
    this.dropTargets();
    this.season = -1;
    if (s >= 0) this.start(s);
  }
  cancel() {
    if (this.job) { this.job.return(); this.job = null; }
    this.dropWork();
  }
  // A step of the baking, at most ms milliseconds (menu: more views per step, since in the menu no one is playing)
  step(ms, menu = false) {
    if (!this.job) return;
    const r = this.renderer, t0 = performance.now(), info = r.info.render;
    // (everything the baking touches in the renderer is left as it was: where it paints to, the clearing, the pending
    // shadow, the F3 and bench counts, and the wind, which if it moves makes the views not match)
    const rt = r.getRenderTarget(), ac = r.autoClear, cc = r.getClearColor(col).clone(), ca = r.getClearAlpha(), sm = r.shadowMap.needsUpdate;
    const calls = info.calls, tris = info.triangles, pts = info.points, lines = info.lines, frame = info.frame, wind = WIND.value;
    r.shadowMap.needsUpdate = false; r.autoClear = false; WIND.value = 0; const lean = WIND_LEAN.value.y; WIND_LEAN.value.y = 0;
    let views = 0;
    try {
      while (this.job) {
        const s = this.job.next();
        if (s.done) { this.job = null; break; }
        if (s.value === 'compilar' || s.value === 'preparar') break;   // (waiting for the programs; or something heavy: until the next one)
        if (s.value === 'vista' && ++views >= VIEWS_PER_STEP[menu ? 'menu' : 'game']) break;
        if (performance.now() - t0 > ms) break;
      }
    } catch (e) {
      console.warn('Impostores: no se han podido hornear', e);
      this.cancel(); this.season = -2;   // (it is not tried again: the far things stay with the simple trees)
    } finally {
      r.setRenderTarget(rt); r.autoClear = ac; r.setClearColor(cc, ca); r.shadowMap.needsUpdate = sm;
      info.calls = calls; info.triangles = tris; info.points = pts; info.lines = lines; info.frame = frame;
      WIND.value = wind; WIND_LEAN.value.y = lean;
    }
    const dt = performance.now() - t0;
    this.bakeMs += dt; this.maxStep = Math.max(this.maxStep || 0, dt); this.steps = (this.steps || 0) + 1;
  }

  // The baking, in steps: 'arbol' (assemble a sample tree and request its programs), 'compilar' (wait until they are
  // ready), 'preparar' (upload the textures to the graphics card and reserve the target ones, each in its step) and
  // 'vista'. None of that goes over a few ms: in the game (on changing season) it is not noticed
  *bake(season) {
    const r = this.renderer, W = (this.work = { groups: [], mats: new Map(), scene: new THREE.Scene() });
    const cam = (W.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 100)), waiting = new Set();
    // (each batch of programs is compiled in parallel; compileAsync only waits for the last program of each material,
    // which is why each baking copy has a single use: with or without colour per piece, see bakeMaterial. And with a
    // target texture set, as when painting: otherwise, they come out with the screen's tone curve and sRGB, and on
    // painting they would be compiled again, all at once)
    W.rtA = new THREE.WebGLRenderTarget(SRC, SRC, { colorSpace: THREE.SRGBColorSpace, depthBuffer: true });
    W.rtN = new THREE.WebGLRenderTarget(SRC, SRC, { depthBuffer: true });
    const compile = (obj) => { r.setRenderTarget(W.rtA); const p = r.compileAsync(obj, cam, W.scene).catch(() => {}).finally(() => waiting.delete(p)); waiting.add(p); };
    W.copy = copyPass();
    compile(W.copy.scene);
    // 1. The sample trees, at the origin, with materials that give the colour and the normal instead of the light
    const sets = [], maps = new Set();
    for (let i = 0; i < SETS.length; i++) {
      const def = SETS[i], o = sample(def, i, season), g = buildNatureChunk([o], season, () => 0, false).group;
      g.position.set(-o.x, 0, -o.y);
      g.updateMatrixWorld(true);
      let y0 = Infinity, y1 = -Infinity, R = 0, cr = 0, cg = 0, cb = 0, cn = 0;
      // (the size, with the vertices of each piece already placed: with the corners of their boxes, the pine's tiers
      // and the palm's fronds came out a good deal wider, and their atlas cell was left half empty)
      for (const im of g.children) {
        const pos = im.geometry.attributes.position;
        for (let k = 0; k < im.count; k++) {
          im.getMatrixAt(k, m4);
          for (let c = 0; c < pos.count; c++) {
            v3.fromBufferAttribute(pos, c).applyMatrix4(m4);
            const x = v3.x - o.x, z = v3.z - o.y;
            y0 = Math.min(y0, v3.y); y1 = Math.max(y1, v3.y); R = Math.max(R, Math.hypot(x, z));
          }
          if (im.instanceColor) { im.getColorAt(k, col); cr += col.r; cg += col.g; cb += col.b; cn++; }
        }
        if (im.material.map) maps.add(im.material.map);
        im.material = this.bakeMaterial(im.material, W.mats, !!im.instanceColor);
        im.frustumCulled = false;
      }
      y0 = Math.max(y0, -0.3);   // (what goes underground does not count)
      R += 0.12; y1 += 0.06;     // (and a little more for the sway, which with the wind still is not zero: see nature3d.js, sway)
      const H = y1 - y0, hw = R / INNER, hh = Math.max(...ELEV.map(e => (H / 2) * Math.cos(e) + R * Math.sin(e))) / INNER;
      // (the fill colour of what is transparent, in case the mips reach it: the leaves' middle, darker through the texture)
      const fill = cn ? new THREE.Color(cr / cn, cg / cn, cb / cn).multiplyScalar(0.7) : new THREE.Color('#4a3a2c');
      g.visible = false;
      W.scene.add(g); W.groups.push(g);
      sets.push({ id: def.id, row: i, kind: o.kind, k: treeK(o), rot: rotOf(o), yaw: def.yaw || 1, yc: (y0 + y1) / 2, hw, hh, H, R, fill, g });
      compile(g);
      yield 'arbol';
    }
    // 2. The textures of the leaves and the bark, to the graphics card; the target ones, reserved (and empty); and the
    //   programs, ready
    for (const t of maps) { r.initTexture(t); yield 'preparar'; }
    this.makeTargets();
    for (const t of [W.rtA, W.rtN, this.atlasA, this.atlasN]) { t.scissorTest = false; r.setRenderTarget(t); r.setClearColor(0x000000, 0); r.clear(true, true, false); yield 'preparar'; }
    while (waiting.size) yield 'compilar';
    // 3. The views: each one is painted (colour and normal) into W.rtA and W.rtN at double size, and copied to its cell
    for (const s of sets) {
      s.g.visible = true;
      for (let e = 0; e < ELEV.length; e++) for (let a = 0; a < AZ; a++) {
        const th = (a / AZ) * Math.PI * 2, el = ELEV[e], D = s.R + s.H + 4;
        Object.assign(cam, { left: -s.hw, right: s.hw, top: s.hh, bottom: -s.hh, near: 0.05, far: D * 2 + s.R });
        cam.updateProjectionMatrix();
        cam.position.set(Math.sin(th) * Math.cos(el) * D, s.yc + Math.sin(el) * D, Math.cos(th) * Math.cos(el) * D);
        cam.up.set(0, 1, 0); cam.lookAt(0, s.yc, 0);
        for (const [mode, rt] of [[0, W.rtA], [1, W.rtN]]) {
          BAKE_U.value = mode;
          r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, true, false);
          r.render(W.scene, cam);
        }
        yield 'pintada';   // (the two passes and the two copies, in separate steps if time is tight)
        const last = s === sets[sets.length - 1] && e === ELEV.length - 1 && a === AZ - 1, col0 = a + e * AZ;
        this.copyTo(W, this.atlasA, col0 * CELL, s.row * CELL, CELL, 0, s.fill, last);
        this.copyTo(W, this.atlasN, col0 * NCELL, s.row * NCELL, NCELL, 1, s.fill, last);
        this.done++;
        yield 'vista';
      }
      s.g.visible = false;
    }
    // 4. Done: the atlas to the material and out with the baking things
    this.sets = sets.map(({ g, ...s }) => s);
    this.U.impAlb.value = this.atlasA.texture; this.U.impNor.value = this.atlasN.texture;
    this.dropWork();
    this.ready = true; this.gen++;
  }
  // The copy of a view to its cell: it shrinks (each pixel, the mean of SS × SS or of 2·SS × 2·SS, weighted by what it
  // covers) and, where there is nothing, it puts the colour of the neighbour with something nearest (dilated): so, when
  // moving away, the mips do not mix the leaves' edge with black or with white
  copyTo(W, target, x, y, size, mode, fill, last) {
    const r = this.renderer, U = W.copy.material.uniforms;
    U.srcA.value = W.rtA.texture; U.srcN.value = W.rtN.texture; U.mode.value = mode; U.S.value = SRC / size;
    U.origin.value.set(x, y); U.fill.value.copy(mode ? col.setRGB(0.5, 1, 0.5) : fill);
    target.viewport.set(x, y, size, size); target.scissor.set(x, y, size, size); target.scissorTest = true;
    // (the mips, only once at the end: otherwise those of the whole atlas are redone on each copy)
    target.texture.generateMipmaps = last;
    r.setRenderTarget(target);
    r.render(W.copy.scene, W.cam);
    target.texture.generateMipmaps = false;
  }
  makeTargets() {
    if (this.atlasA) return;
    const opts = { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter };
    this.atlasA = new THREE.WebGLRenderTarget(COLS * CELL, ROWS * CELL, { ...opts, colorSpace: THREE.SRGBColorSpace });
    this.atlasN = new THREE.WebGLRenderTarget(COLS * NCELL, ROWS * NCELL, opts);
    this.atlasA.texture.anisotropy = this.atlasN.texture.anisotropy = 4;
  }
  dropTargets() {
    for (const k of ['atlasA', 'atlasN']) if (this[k]) { this[k].dispose(); this[k] = null; }
    this.U.impAlb.value = this.U.impNor.value = null;
    this.ready = false;
  }
  // The baking things (the sample trees, their materials and the intermediate textures); GEO belongs to everyone and is
  // not touched
  dropWork() {
    const W = this.work;
    if (!W) return;
    for (const g of W.groups) for (const im of g.children) im.dispose();
    for (const m of W.mats.values()) m.dispose();
    W.rtA?.dispose(); W.rtN?.dispose();
    if (W.copy) { W.copy.material.dispose(); W.copy.geometry.dispose(); }
    this.work = null;
  }
  // The copy of a tree material that, instead of the light, gives its colour (the map by the piece's colour, after the
  // cards' cutout) or its normal in the baking's world; with the rest of its shader (the sway, the cards
  // on both faces)
  bakeMaterial(m, cache, colored) {
    const key = m.uuid + (colored ? ':c' : '');
    if (cache.has(key)) return cache.get(key);
    const c = m.clone(), prevKey = m.customProgramCacheKey(), prev = m.onBeforeCompile;
    c.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.uBake = BAKE_U;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBake;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 bkN = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        gl_FragColor = uBake < 0.5 ? vec4(diffuseColor.rgb, 1.0) : vec4(bkN * 0.5 + 0.5, 1.0);
        return;`);
    };
    c.customProgramCacheKey = () => prevKey + ':bake';
    cache.set(key, c);
    return c;
  }
  // The species of a far tree (or null: what it does not have, like the flowers)
  pick(o) {
    const S = this.byId ||= new Map(), sets = this.sets;
    if (S.gen !== this.gen) { S.clear(); for (const s of sets) S.set(s.id, s); S.gen = this.gen; }
    const h = ihash(Math.floor(o.x * 3), Math.floor(o.y * 3), 91);
    switch (o.kind) {
      case 'oak': return S.get(ageOf(o) <= 0.75 ? 'roble joven' : h < 0.5 ? 'roble A' : 'roble B');
      // (the fruit trees, all with the apple tree's row, tall or narrow and tinted as each is; in spring that one is in
      // blossom: those that are not, farm.js farLook, with the young oak's)
      case 'fruit': case 'pear': case 'cherry': return S.get(this.season === 0 && o.look !== 'b' && o.look !== undefined ? 'roble joven' : 'frutal');
      case 'swampTree': return S.get('sauce');
      case 'pine': if (pineLook(o) !== 'fir') return S.get(o.pine);
        return S.get(this.season === 3 ? ['pino A', 'pino B', 'pino C'][Math.floor(h * 3)] : h < 0.5 ? 'pino A' : 'pino B');
      case 'snowPine': return S.get(this.season === 3 ? ['pino A', 'pino B', 'pino C'][Math.floor(h * 3)] : 'pino C');
      case 'palm': return S.get('palmera');
      case 'cactus': return S.get('cactus');
    }
    return null;
  }
  // For F3
  stats() {
    if (this.season === -2) return 'impostores: no se han podido hornear (lo lejano, sencillo)';
    if (!this.ready) return `impostores: horneando ${this.done}/${this.total}`;
    const mb = (COLS * CELL * ROWS * CELL + COLS * NCELL * ROWS * NCELL) * 4 * 4 / 3 / 1048576;
    return `impostores: listos (${ROWS} especies, ${Math.round(mb)} MB, horneados en ${Math.round(this.bakeMs)} ms en ${this.steps} pasos, el mayor ${Math.round(this.maxStep)} ms)`;
  }
}

// The impostors of a far block: one card per tree (in its place, at its scale and with its turn), in a single mesh
export function buildFarImpostors(objs, groundY, atlas) {
  const list = [];
  for (const o of objs) { const s = atlas.pick(o); if (s) list.push([o, s]); }
  if (!list.length) return null;
  // (the card, each block's own: on letting it go it is thrown away whole, with its aImp)
  const n = list.length, aImp = new Float32Array(n * 2), geo = new THREE.PlaneGeometry(1, 1);
  geo.setAttribute('aImp', new THREE.InstancedBufferAttribute(aImp, 2));
  const im = new THREE.InstancedMesh(geo, atlas.material, n);
  list.forEach(([o, s], i) => {
    // (its size beside the sample's: of another kind, how wide and how tall by their measures. farK, farW: a great tree; explore.js)
    const sg = (o.farK || treeK(o)) / s.k, A = o.kind !== s.kind && BROAD[o.kind], B = A && BROAD[s.kind], gx = (B ? sg * A[1] / B[1] : sg) * (o.farW || 1), gy = B ? sg * A[0] / B[0] : sg, y = groundY(o.x, o.y);
    m4.makeScale(2 * s.hw * gx, 2 * s.hh * gy, 1).setPosition(o.x, y + s.yc * gy, o.y);
    im.setMatrixAt(i, m4);
    // (turned like its near tree: rot, in the sample, ends up as the tree's rot, in its species' direction)
    aImp[i * 2] = s.yaw * (s.rot - rotOf(o)); aImp[i * 2 + 1] = s.row;
    // (the colour: in the leafy ones, the tint of its crown, the same as the near one, nature3d.js, leafTint; it also
    // falls on the trunk, which from afar is hardly seen and is dark. The others, like their sample, the same as up
    // close)
    if (BROAD[o.kind]) im.setColorAt(i, atlas.season === 0 && o.look === 'b' ? col.setRGB(...(BLOOM_TINT[o.kind] || [1, 1, 1])) : col.copy(leafTint(o, atlas.season)));
    else im.setColorAt(i, col.setRGB(1, 1, 1));
  });
  im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
  im.castShadow = im.receiveShadow = false;
  im.computeBoundingSphere();   // (the card turns: its sphere, that of the card's box, covers it from any side)
  im.userData.own = true;       // (its geometry is its own: it is thrown away with the block)
  return im;
}

// The impostors' material (one for all): a card that faces the camera and, of the 16 views of its species,
// blends the four nearest (two turns and two heights), with the baked colour and normal and the game's light
function impostorMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, alphaToCoverage: !LOW_Q });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aImp;
      uniform sampler2D impMask; uniform vec2 impOrigin; uniform float impFar; uniform vec2 impGrid; uniform vec2 impRows;
      varying vec4 vA; varying vec4 vB; varying vec2 vW; varying float vNear; varying float vYaw;`)
      // (the centre and the size, from the instance's matrix; the card, facing the camera)
      .replace('#include <begin_vertex>', `
      vec3 iC = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
      vec2 iS = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      vec3 iV = cameraPosition - iC; float iD = length(iV); iV /= max(iD, 1e-4);
      vec3 iR = cross(vec3(0.0, 1.0, 0.0), iV); iR = dot(iR, iR) > 1e-6 ? normalize(iR) : vec3(1.0, 0.0, 0.0);
      vec3 iU = cross(iV, iR);
      vec3 transformed = iC + iR * position.x * iS.x + iU * position.y * iS.y;
      // (de dónde se mira, en el árbol sin girar: qué dos giros y qué dos alturas, y cuánto de cada uno)
      float ic = cos(aImp.x), is = sin(aImp.x);
      vec3 iL = vec3(ic * iV.x - is * iV.z, iV.y, is * iV.x + ic * iV.z);
      float fa = fract(atan(iL.x, iL.z) / 6.2831853) * ${AZ.toFixed(1)}, a0 = floor(fa), a1 = mod(a0 + 1.0, ${AZ.toFixed(1)});
      vW = vec2(fa - a0, clamp((asin(clamp(iL.y, -1.0, 1.0)) - impRows.x) / (impRows.y - impRows.x), 0.0, 1.0));
      vYaw = aImp.x;
      vec2 q = uv;
      vA = vec4((vec2(a0, aImp.y) + q) / impGrid, (vec2(a1, aImp.y) + q) / impGrid);
      vB = vec4((vec2(a0 + ${AZ.toFixed(1)}, aImp.y) + q) / impGrid, (vec2(a1 + ${AZ.toFixed(1)}, aImp.y) + q) / impGrid);
      ${MASK_GLSL('iC.xz')}`)
      .replace('#include <project_vertex>', `vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      // (donde ya está del todo el de cerca, o donde la niebla ya lo tapa entero, ni se pinta. La niebla va por la
      // profundidad de la vista, no por la distancia: a los lados de la pantalla, un árbol lejano está menos hondo)
      float iZ = -(viewMatrix * vec4(iC, 1.0)).z;
      if (vNear > 0.999 || iZ > impFar + max(iS.x, iS.y)) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`)
      .replace('#include <worldpos_vertex>', `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
        vec4 worldPosition = vec4(transformed, 1.0);
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D impAlb; uniform sampler2D impNor;
      varying vec4 vA; varying vec4 vB; varying vec2 vW; varying float vNear; varying float vYaw;
      // (las cuatro vistas, pesadas por lo que cubre cada una: así el borde de una no aclara ni oscurece el color de otra;
      // con la cámara justo en una altura, solo dos)
      vec4 impMix(sampler2D t, out float cover) {
        vec4 a = texture2D(t, vA.xy), b = texture2D(t, vA.zw);
        float wa = (1.0 - vW.x) * (1.0 - vW.y), wb = vW.x * (1.0 - vW.y), wc = (1.0 - vW.x) * vW.y, wd = vW.x * vW.y;
        vec4 s = vec4(a.rgb * a.a, a.a) * wa + vec4(b.rgb * b.a, b.a) * wb;
        if (vW.y > 0.002) { vec4 c = texture2D(t, vB.xy), d = texture2D(t, vB.zw); s += vec4(c.rgb * c.a, c.a) * wc + vec4(d.rgb * d.a, d.a) * wd; }
        cover = s.a;
        return vec4(s.a > 1e-4 ? s.rgb / s.a : a.rgb, s.a);
      }`)
      // (the colour: the atlas's; the edge, sharpened with what changes from one pixel to the next, so the crown does not
      // thin from afar with the mips; and the dithering, the opposite of the near one's: between the two, each pixel once)
      .replace('#include <map_fragment>', `float impCov;
      vec4 impA = impMix(impAlb, impCov);
      diffuseColor.rgb *= impA.rgb;
      float impCv = (impCov - 0.5) / max(fwidth(impCov), 1e-4) + 0.5;
      if (impCv <= ${LOW_Q ? '0.5' : '0.0'}) discard;
      if (${DITHER} < vNear) discard;
      diffuseColor.a = clamp(impCv, 0.0, 1.0);`)
      // (the normal: the atlas's, turned like the tree and to the view)
      .replace('#include <normal_fragment_begin>', `float impNc;
      vec3 nT = impMix(impNor, impNc).xyz * 2.0 - 1.0;
      float iyc = cos(vYaw), iys = sin(vYaw);
      vec3 nW = normalize(vec3(iyc * nT.x + iys * nT.z, nT.y, -iys * nT.x + iyc * nT.z) + vec3(0.0, 1e-4, 0.0));
      vec3 normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
      float faceDirection = 1.0;
      vec3 nonPerturbedNormal = normal;`)
      // (the sun through the leaves, as in the near trees: nature3d.js)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + (UNDER ? '\n' + LEAF_LIGHT : ''))
      // (with OPAQUE, Three would set the alpha to 1 and the coverage would do nothing)
      .replace('#include <opaque_fragment>', 'gl_FragColor = vec4(outgoingLight, diffuseColor.a);');
  };
  m.customProgramCacheKey = () => 'impostor-v2' + (LOW_Q ? '-q' : '');
  return m;
}

// The copy of a view to its atlas cell (see ImpostorAtlas.copyTo): a quad that covers the cell
function copyPass() {
  const material = new THREE.ShaderMaterial({
    uniforms: { srcA: { value: null }, srcN: { value: null }, mode: { value: 0 }, S: { value: 2 }, origin: { value: new THREE.Vector2() }, fill: { value: new THREE.Color() } },
    depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D srcA; uniform sampler2D srcN; uniform float mode; uniform float S; uniform vec2 origin; uniform vec3 fill;
      vec4 grab(ivec2 p) {
        p = clamp(p, ivec2(0), ivec2(${SRC - 1}));
        vec4 a = texelFetch(srcA, p, 0);
        if (mode > 0.5) a.rgb = texelFetch(srcN, p, 0).rgb;
        return a;
      }
      void main() {
        int s = int(S + 0.5);
        ivec2 o = ivec2(floor(gl_FragCoord.xy - origin));
        vec3 c = vec3(0.0); float a = 0.0;
        for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) {
          if (i >= s || j >= s) continue;
          vec4 t = grab(o * s + ivec2(i, j));
          c += t.rgb * t.a; a += t.a;
        }
        if (a > 0.0) { gl_FragColor = vec4(c / a, a / float(s * s)); return; }
        const ivec2 D8[8] = ivec2[8](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1), ivec2(1, 1), ivec2(-1, 1), ivec2(1, -1), ivec2(-1, -1));
        const int RAD[6] = int[6](1, 2, 3, 5, 8, 12);
        for (int r = 0; r < 6; r++) {
          vec3 acc = vec3(0.0); float w = 0.0;
          for (int d = 0; d < 8; d++) { vec4 t = grab((o + D8[d] * RAD[r]) * s + ivec2(s / 2)); acc += t.rgb * t.a; w += t.a; }
          if (w > 0.0) { gl_FragColor = vec4(acc / w, 0.0); return; }
        }
        gl_FragColor = vec4(fill, 0.0);
      }`,
  });
  const geometry = new THREE.PlaneGeometry(2, 2), mesh = new THREE.Mesh(geometry, material), scene = new THREE.Scene();
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { material, geometry, scene };
}
