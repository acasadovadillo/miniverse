// The planet as a globe, as one sees it from space: what the big map turns into when, with the whole map shown (game.mapAll, /map
// show), one zooms out past its widest step. What is looked at and what there is on it is still ui/map.js's (MapView.globe, made the
// first time it is wanted); this draws it as the map in relief is drawn (map3d.js): with the game's own renderer, in the game's own
// canvas (there is no second WebGL context: phones lose it), and only when something in it changed.
//   Its shape     at the scale it is entered from (entry, px per tile) it is the flat map itself, pixel by pixel; while one zooms out
//                 its first step it bends into the sphere (bend: 0 flat, 1 round), and coming back it unbends. north is always up
//   Its picture   tiles of 256 px of an equirectangular map of the planet, from the game's own generator (world/globepixels.js, in the
//                 ground worker): first one of the whole planet, then finer ones only where one looks (level z: 2·2^z × 2^z of them);
//                 until one comes, what there is of it in a coarser one. A photo of the flat map covers the first step out
//   On it         the village, you, the other players, your route's pin, your marks, and from near the hamlets: elements of the page
//
//   globe.prepare(gen)           its programs and its first picture, asked for beforehand;  globe.ready: they are there
//   globe.enter(x, y, px, photo) from the flat map centred there (tiles) at px per tile; photo: its canvas, without marks, or null
//   globe.draw(dt, w, h)         each frame; false: it is back at the flat map's scale (leave() says where, hide() ends it)
//   globe.zoomAt(d, sx, sy), pinch(k, sx, sy), drag(dx, dy, from, to), release(), settle(), flyTo(x, y), pick(sx, sy), dispose()
// When the map closes all that it has in the graphics card goes back; the pictures' numbers stay (KEEP of them) while the land is the same.
// What changes with another planet is in methods (per, lonR, latR, at, pieces...): the real Earth, three/earthglobe.js
// (?globo=0, or no worker, a cave, a graphics card that cannot: the flat map and no more, ui/map.js canGlobe)
import * as THREE from 'three';
import { W, H, NORTH, wrapX } from '../world/planet.js';
import { CENTER } from '../world/village.js';
import { SAT } from '../ui/sattiles.js';
import { blips, blipScale } from '../ui/blips.js';
import { FOG } from '../ui/map.js';
import { accent } from '../ui/skin.js';
import { Settings } from '../settings.js';
import { getLang } from '../i18n.js';
import { rgbOf } from '../util.js';
import { opcion, apagada } from '../opciones.js';
import { reportFault } from '../faults.js';
import { isMobile } from '../mobile.js';
import { Map3D } from './map3d.js';
import { VILLAGE_NAME } from '../world/village.js';

export const GLOBE = SAT && !apagada('globo');
export const LOW = opcion('q') === 'low' || isMobile();
const TAU = Math.PI * 2, HALF_PI = Math.PI / 2, PER = TAU / W;      // (PER: radians per tile)
const FOV = 32, TAN = Math.tan(FOV * Math.PI / 360);
const N = 256, ROOT = [256, 129], SEG = LOW ? 16 : 24;             // (px of a tile; of the picture of the whole planet; divisions of a patch)
const Z_MIN = 2, Z_MAX = LOW ? 5 : 6, KEEP = LOW ? 40 : 96, KEEP_SHUT = LOW ? 16 : 48;   // (levels; pictures kept, and with the map closed)
const FLYING = 4, UPLOADS = 3, FAIL_S = 4;                        // (pictures in the worker at once; textures made in a frame)
const ROUND = 0.4, ZOOM_S = 0.42, FLY_S = 0.8, FADE_S = 0.24, SPIN_S = 0.5;   // (the planet's radius when it is all in sight, of the screen's lesser side; s a step lasts, a flight, the fade; how fast it stops turning)
const LAT_MAX = HALF_PI - 0.002, BLIPS_MAX = 40;
const GONE = new Set(['house', 'shop', 'tavern', 'home', 'neighbor', 'lot', 'garage', 'dog', 'cat', 'trap', 'constable', 'rumour', 'horse', 'boat', 'goal', 'bounty']);   // (too small to tell from the village, from up there)
const $ = id => document.getElementById(id);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ss = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const wrapPi = a => a - TAU * Math.floor((a + Math.PI) / TAU);
export const still = () => Settings.v.motion === 'reduced' || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const latR = y => HALF_PI - ((y - NORTH) / H) * Math.PI, yOf = lat => NORTH + ((HALF_PI - lat) / Math.PI) * H;
const keyOf = (z, i, j) => z * 1e8 + j * 1e4 + i;

// ---------- the materials (their programs stay when the map closes) ----------
// Colours are the screen's own, as they are in the pictures. The space is the view's: x to the right, y up, z towards who looks, in
// radii, with (0, 0, 0) the point looked at and the planet's middle at (0, 0, -1)
const PATCH_VS = `uniform vec4 uRect, uPic; uniform vec3 uLat; uniform float uBend, uLon; varying vec2 vU, vG; varying vec3 vN, vD;
  void main() {
    float l = uRect.x + position.x * uRect.z, f = uRect.y - position.y * uRect.w, c = cos(f), s = sin(f), k = c * cos(l);
    vN = vec3(c * sin(l), uLat.y * s - uLat.x * k, uLat.x * s + uLat.y * k);
    vD = vec3(c * sin(l + uLon), s, c * cos(l + uLon));
    vG = position.xy; vU = uPic.xy + position.xy * uPic.zw;
    gl_Position = projectionMatrix * viewMatrix * vec4(mix(vec3(l, f - uLat.z, 0.0), vN - vec3(0.0, 0.0, 1.0), uBend), 1.0);
  }`;
const NOISE = `float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
// (uFar: 0 as the flat map, 1 from space: the light of the day, the shine, the air; the clouds only where they cost little)
// (head, pic: where its colour comes from, the water in a; cloud: how much the clouds cover)
export const patchFS = (head, pic, cloud) => `${head} uniform vec3 uSun; uniform float uFar, uCam; varying vec2 vU, vG; varying vec3 vN, vD;
  #ifdef PHOTO
    uniform float uPhoto, uBend;
  #endif
  ${LOW ? '' : NOISE}
  void main() {
    vec4 t = ${pic}; vec3 n = normalize(vN), v = normalize(vec3(0.0, 0.0, uCam) - n), c = t.rgb; float wet = t.a, a = 1.0;
    #ifdef PHOTO
      // (the photo of the flat map: what it had not painted lets the picture under it through, and its edges fade)
      vec2 e = min(vG, 1.0 - vG);
      a = smoothstep(0.11, 0.17, max(c.r, max(c.g, c.b))) * smoothstep(0.0, 0.07, min(e.x, e.y)) * uPhoto * step(uBend * 0.02, n.z);
      wet = smoothstep(0.05, 0.14, c.b - c.r) * step(c.r, 0.45);
      if (a < 0.004) discard;
    #endif
    float s = dot(n, uSun), day = smoothstep(-0.14, 0.22, s), rim = pow(1.0 - max(0.0, dot(n, v)), 3.0);
    vec3 d = c;
    ${LOW ? '' : `float w = noise(vD * vec3(5.0, 9.0, 5.0) + 3.0) * 0.55 + noise(vD * vec3(13.0, 21.0, 13.0)) * 0.3 + noise(vD * 41.0) * 0.15;
    d = mix(d, vec3(0.93, 0.95, 0.97), smoothstep(0.56, 0.8, w) * ${cloud});`}
    vec3 h = normalize(uSun + v);
    d = mix(d * vec3(0.4, 0.47, 0.64) + vec3(0.01, 0.016, 0.035), d * (0.86 + 0.2 * smoothstep(0.1, 0.9, s)), day);
    d += (vec3(1.0, 0.93, 0.78) * pow(max(0.0, dot(n, h)), 42.0) * 0.42 + vec3(0.16, 0.24, 0.3) * pow(max(0.0, dot(n, h)), 6.0) * 0.3) * wet * day;
    d = mix(d, vec3(0.42, 0.66, 0.95), rim * (0.12 + 0.6 * day));
    gl_FragColor = vec4(mix(c, d, uFar), a);
  }`;
export const PIC = ['uniform sampler2D map;', 'texture2D(map, vU)', '0.5'];
const SKY_VS = 'uniform vec2 uSize; varying vec2 vR; void main() { vR = position.xy * uSize; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const SKY_FS = `uniform vec3 uFog, uSun; uniform mat3 uTurn; uniform float uCam, uBend, uFar; varying vec2 vR;
  float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  void main() {
    vec3 d = normalize(vec3(vR, -1.0)), q = vec3(0.0, 0.0, uCam) - d * d.z * uCam; float b = length(q);
    vec3 w = uTurn * d * 64.0, i = floor(w), o = vec3(hash(i + 3.1), hash(i + 7.7), hash(i + 1.9)) * 0.6 + 0.2; float h = hash(i);
    float star = step(0.93, h) * smoothstep(0.16, 0.02, length(w - i - o)) * (0.25 + 0.75 * fract(h * 91.0));
    vec3 c = vec3(0.012, 0.016, 0.03) + vec3(0.85, 0.9, 1.0) * star;
    float g = max(0.0, b - 1.0), day = 0.2 + 0.8 * smoothstep(-0.35, 0.35, dot(q / max(b, 1e-4), uSun));
    c += vec3(0.32, 0.58, 1.0) * day * (0.75 * exp(-g * 46.0) + 0.16 * exp(-g * 11.0));
    gl_FragColor = vec4(mix(uFog, c, uBend * uBend * uFar), 1.0);
  }`;

export class Globe3D {
  constructor(view) {
    this.view = view;
    this.view3d = view.game.view3d;
    this.on = false; this.broken = false; this.compiled = this.asked = false;
    this.per = PER; this.lat0 = 0;          // (radians per tile; the latitude its pieces are placed from)
    this.lon = 0; this.lat = 0;             // the point looked at, in radians
    this.px = this.entry = 1; this.min = 0.01;   // px per tile at it; the flat map's; with the whole planet in sight
    this.w = this.h = 1;
    this.zooming = this.flying = null; this.spin = false; this.vLon = this.vLat = 0; this.heldAt = 0;
    this.kept = new Map();                  // "key" → { key, z, i, j, data, n, m, tex, season, used }: the least used first. key -1: the whole planet
    this.flights = new Map(); this.failed = new Map();
    this.seed = null; this.v = 0; this.turn = 0;   // (v: goes up with each picture that comes)
    this.scene = null; this.pool = []; this.patches = []; this.leaves = []; this.missing = [];
    this.photo = null;
    this.frames = 0; this.stats = { made: 0, ms: 0, msMax: 0, tiles: 0, level: 0 };
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 100);
    this.p = [0, 0, 0]; this.sun = new THREE.Vector3(0, 0, 1);
    // (the marks over the canvas, and what is hidden under the map, are the map in relief's own)
    for (const k of ['clear', 'blip', 'put']) this[k] = Map3D.prototype[k];
    this.box = document.createElement('div');
    this.box.id = 'map-globe';
    this.box.setAttribute('aria-hidden', 'true');
    $('bigmap').after(this.box);
    this.gl = this.view3d.renderer.getContext();
    this.view3d.renderer.domElement.addEventListener('webglcontextlost', () => this.drop());
  }
  // Where a tile is on the planet, in radians, and back; how much of a turn a px of the flat map is there (a photo of it is so wide)
  lonLatR(x, y) { return [wrapPi(x * PER), latR(y)]; }
  tileOf(lon, lat) { return [wrapX(lon / PER), yOf(lat)]; }
  wide() { return this.per; }
  get shownFor() { return this.view.now - this.shownAt; }
  get settled() { return this.on && this.shownFor > FADE_S; }
  get ready() { return this.compiled && this.kept.has(-1); }

  // ---------- made and given back ----------
  materials() {
    if (this.mats) return this.mats;
    const U = (this.U = {
      uLat: { value: new THREE.Vector3() }, uLon: { value: 0 }, uBend: { value: 0 }, uFar: { value: 0 }, uCam: { value: 2 }, uSun: { value: this.sun },
      uFog: { value: new THREE.Vector3(...rgbOf(FOG).map(v => v / 255)) }, uTurn: { value: new THREE.Matrix3() }, uSize: { value: new THREE.Vector2(1, 1) }, uPhoto: { value: 1 },
    });
    return (this.mats = {
      sky: new THREE.ShaderMaterial({ uniforms: { uFog: U.uFog, uSun: U.uSun, uTurn: U.uTurn, uCam: U.uCam, uBend: U.uBend, uFar: U.uFar, uSize: U.uSize }, vertexShader: SKY_VS, fragmentShader: SKY_FS, depthTest: false, depthWrite: false }),
      patch: this.patchMaterial(false), photo: this.patchMaterial(true),
    });
  }
  patchMaterial(photo) {
    const U = this.U, o = { uniforms: { uLat: U.uLat, uLon: U.uLon, uBend: U.uBend, uFar: U.uFar, uCam: U.uCam, uSun: U.uSun, map: { value: null }, uRect: { value: new THREE.Vector4() }, uPic: { value: new THREE.Vector4() } }, vertexShader: PATCH_VS, fragmentShader: patchFS(...PIC) };
    if (photo) { o.defines = { PHOTO: 1 }; o.transparent = true; o.depthTest = o.depthWrite = false; o.uniforms.uPhoto = U.uPhoto; }
    return new THREE.ShaderMaterial(o);
  }
  make() {
    if (this.scene) return;
    const M = this.materials(), S = (this.scene = new THREE.Scene()), k = SEG + 1, pos = new Float32Array(k * k * 3), idx = new Uint16Array(SEG * SEG * 6);
    for (let j = 0, o = 0; j < k; j++) for (let i = 0; i < k; i++, o += 3) { pos[o] = i / SEG; pos[o + 1] = j / SEG; }
    for (let j = 0, o = 0; j < SEG; j++) for (let i = 0; i < SEG; i++) { const a = j * k + i; idx[o++] = a; idx[o++] = a + k; idx[o++] = a + 1; idx[o++] = a + 1; idx[o++] = a + k; idx[o++] = a + k + 1; }
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const s = (this.skyGeo = new THREE.BufferGeometry());
    s.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const add = (o, order) => { o.frustumCulled = false; o.renderOrder = order; S.add(o); return o; };
    this.sky = add(new THREE.Mesh(s, M.sky), 0);
    this.photoMesh = add(new THREE.Mesh(g, M.photo), 2); this.photoMesh.visible = false;
    this.blank = new THREE.DataTexture(new Uint8Array([70, 120, 135, 255]), 1, 1); this.blank.needsUpdate = true;
    this.patches = [];
    this.patch(0);
    this.key = this.domKey = '';
  }
  // The mesh of the i-th piece of the planet on the screen (they share their shape and their program)
  patch(i) {
    let m = this.patches[i];
    if (!m) { m = this.patches[i] = new THREE.Mesh(this.geo, i ? this.patchMaterial(false) : this.mats.patch); m.frustumCulled = false; m.renderOrder = 1; m.material.uniforms.map.value = this.blank; this.scene.add(m); }
    return m;
  }
  programs() {
    if (this.compiled || this.broken) return this.compiled;
    const r = this.view3d.renderer;
    try {
      if (!this.asked) {
        this.photoMesh.visible = true;
        this.mats.photo.uniforms.map.value = this.blank;
        r.compile(this.scene, this.camera);
        this.photoMesh.visible = false;
        this.asked = true;
      }
      const P = [this.mats.sky, this.mats.patch, this.mats.photo].map(m => r.properties.get(m).currentProgram);
      if (!P.every(p => p && p.isReady())) return false;
      for (const p of P) if (!this.gl.getProgramParameter(p.program, this.gl.LINK_STATUS)) throw new Error('a program of the globe does not link');
      this.compiled = true;
    } catch (e) { this.broken = true; reportFault(e, 'Globe3D.programs'); }
    return this.compiled;
  }
  // Another land: its pictures are no good
  use(gen) {
    this.gen = gen;
    if (this.seed === gen.seed) return;
    this.seed = gen.seed;
    for (const q of this.kept.values()) q.tex?.dispose();
    this.kept.clear(); this.flights.clear(); this.failed.clear();
    this.v++; this.key = '';
  }
  prepare(gen) {
    if (this.broken || this.gl.isContextLost()) return false;
    this.use(gen);
    this.make();
    this.programs();
    const root = this.kept.get(-1);
    if (!root || root.season !== gen.season) this.ask(-1, 0, 0, 0);
    return this.ready;
  }
  enter(x, y, px, photo = null) {
    const [lon, lat] = this.lonLatR(x, y);
    this.lon = lon; this.lat = clamp(lat, -LAT_MAX, LAT_MAX);
    this.px = this.entry = px;
    this.zooming = this.flying = null; this.spin = false;
    this.make();
    this.fit(innerWidth, innerHeight); this.look();
    if (photo) this.takePhoto(photo, px);
    this.on = true; this.shownAt = this.view.now; this.key = this.domKey = '';
    const c = $('s-pause').classList;
    clearTimeout(this.outTimer); clearTimeout(this.view.relief?.outTimer); this.outTimer = 0;   // (nor the map in relief's, if it has just gone)
    c.remove('map3d-out'); c.add('map3d');
    this.clear(true);
  }
  // The flat map as it was, without its marks, on the place it was of: the first step out begins with the very same image
  takePhoto(canvas, px) {
    this.dropPhoto();
    const w = innerWidth, h = innerHeight, k = Math.min(1, (LOW ? 1024 : 2048) / Math.max(w, h)), cv = document.createElement('canvas');
    if (w / px > W * 0.9 || canvas.width < 2) return;
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    const g = cv.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, 0, 0, cv.width, cv.height);
    const T = new THREE.CanvasTexture(cv);
    T.flipY = false; T.generateMipmaps = true; T.minFilter = THREE.LinearMipmapLinearFilter;
    this.photo = { tex: T, cv, lon: this.lon, lat: this.lat, w: w / px * this.wide(), h: h / px * this.per };
    this.mats.photo.uniforms.map.value = T;
  }
  dropPhoto() {
    const P = this.photo;
    if (!P) return;
    this.photo = null;
    P.tex.dispose(); P.cv.width = P.cv.height = 1;
    if (this.photoMesh) this.photoMesh.visible = false;
    this.mats.photo.uniforms.map.value = null;
  }
  // Where the flat map goes on from: the point looked at, in tiles
  leave() { const [x, y] = this.tileOf(this.lon, this.lat); return { x, y }; }
  hide() {
    if (!this.on) return;
    this.on = false;
    const c = $('s-pause').classList;
    c.remove('map3d'); c.add('map3d-out');
    clearTimeout(this.outTimer);
    this.outTimer = setTimeout(() => { this.outTimer = 0; if (!this.view.relief?.on) { c.remove('map3d-out'); this.clear(false); } if (!this.on) this.free(); }, FADE_S * 1000);
    for (const el of this.pool) this.put(el, null);
  }
  // Its memory in the graphics card, back
  free() {
    if (!this.scene) return;
    this.dropPhoto();
    for (const q of this.kept.values()) if (q.tex) { q.tex.dispose(); q.tex = null; }
    this.mats.photo.uniforms.map.value = null;
    this.geo.dispose(); this.skyGeo.dispose(); this.blank.dispose();
    for (const m of this.patches) { m.material.uniforms.map.value = null; if (m.material !== this.mats.patch) m.material.dispose(); }
    this.patches = []; this.leaves.length = this.missing.length = 0;
    this.scene = this.geo = this.skyGeo = this.sky = this.photoMesh = this.blank = null;
    this.trim(KEEP_SHUT);
    this.box.replaceChildren(); this.pool = [];
  }
  dispose() {
    const was = this.on;
    this.on = false; this.zooming = this.flying = null; this.spin = false;
    if (was || this.outTimer) { $('s-pause').classList.remove('map3d', 'map3d-out'); this.clear(false); }
    clearTimeout(this.outTimer); this.outTimer = 0;
    this.free();
    if (was || this.painted) this.view3d.redraw = true;
    this.painted = false;
  }
  // The whole map was hidden (ui/mapall.js): nor are the pictures' numbers kept, nor those still on their way
  forget() { this.dispose(); this.kept.clear(); this.flights.clear(); this.failed.clear(); this.missing.length = 0; this.seed = null; this.v++; }
  // (the graphics card lost what it had)
  drop() { if (this.on) this.hide(); this.free(); this.asked = this.compiled = false; }
  get memory() { let n = 0; for (const q of this.kept.values()) if (q.tex) n++; return { tex: Math.round(n * N * N * 4 * 4 / 3) + (this.photo ? Math.round(this.photo.cv.width * this.photo.cv.height * 4 * 4 / 3) : 0), ram: this.kept.size * N * N * 4, geo: this.scene ? (SEG + 1) ** 2 * 12 + SEG * SEG * 12 : 0 }; }

  // ---------- its pictures ----------
  ask(z, i, j) {
    const key = z < 0 ? -1 : keyOf(z, i, j), T = this.view3d.terrain, now = performance.now() / 1000;
    if (this.flights.has(key) || now - (this.failed.get(key) ?? -1e9) < FAIL_S) return;
    const a = H / 2 ** Math.max(0, z), gen = this.gen, seed = this.seed, season = gen.season, [n, m] = z < 0 ? ROOT : [N, N];
    const job = z < 0 ? { x0: -W / 2, y0: NORTH, w: W, h: H, n, m, season } : { x0: -W / 2 + i * a, y0: NORTH + j * a, w: a, h: a, n, m, season };
    // (cx, cy: only which of the worker threads makes it. The whole planet's, which one waits for to get in, before the flat map's own)
    const id = T.askMap('globe', gen, (i & 1) * 4, (j & 1) * 4, z < 0 ? -2000 : 4e5, job, r => {
      if (this.seed !== seed) return;
      this.flights.delete(key);
      if (!r) { this.failed.set(key, performance.now() / 1000); return; }
      this.kept.get(key)?.tex?.dispose();
      this.kept.delete(key);
      this.kept.set(key, { key, z, i, j, data: r.data, n, m, tex: null, season, used: this.turn });
      this.stats.made++; this.stats.ms += r.ms; this.stats.msMax = Math.max(this.stats.msMax, r.ms);
      this.trim(this.scene ? KEEP : KEEP_SHUT);
      this.v++;
    });
    if (id) this.flights.set(key, id); else this.failed.set(key, now);
  }
  // At most so many: out with those not used for longest (never the whole planet's, nor those on the screen)
  trim(most) {
    while (this.kept.size > most) {
      let old = null;
      for (const q of this.kept.values()) if (q.key !== -1 && (!old || q.used < old.used)) old = q;
      if (!old || (this.on && old.used === this.turn && this.kept.size < most * 2)) return;
      old.tex?.dispose();
      this.kept.delete(old.key);
    }
  }
  textureOf(q) {
    q.used = this.turn;
    if (q.tex) return q.tex;
    if (this.uploads <= 0 && q.key !== -1) { this.again = true; return null; }   // (the next frame)
    this.uploads--;
    const T = (q.tex = new THREE.DataTexture(q.data, q.n, q.m));
    T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true;
    T.anisotropy = LOW ? 2 : 4;
    T.needsUpdate = true;
    return T;
  }

  // ---------- where things are ----------
  // How far the eye is, in radii, for px per tile at the point looked at
  distOf(px, h = this.h) { return h / 2 / TAN / (px / this.per); }
  // The scale at which the whole planet is in sight (seen from a distance its rim is nearer than its half)
  fitPx(w, h) { const F = h / 2 / TAN, a = Math.atan(Math.min(w, h) * ROUND / F); return F / (1 / Math.sin(a) - 1) * this.per; }
  fit(w, h) {
    const whole = this.px <= this.min * 1.01;
    this.w = w; this.h = h;
    this.min = Math.min(this.fitPx(w, h), this.entry / 2);
    if (!this.zooming) this.px = whole ? this.min : Math.max(this.px, this.min);
  }
  bendOf(px) { return ss((this.entry - px) / (this.entry / 2)); }
  // A point of the planet in the view's space (into p), and whether it is on this side of it
  place(lon, lat) {
    const p = this.p, l = wrapPi(lon - this.lon), c = Math.cos(lat), s = Math.sin(lat), k = c * Math.cos(l), b = this.bend, x = c * Math.sin(l), y = this.cosL * s - this.sinL * k, z = this.sinL * s + this.cosL * k;
    p[0] = l + (x - l) * b; p[1] = (lat - this.lat) + (y - lat + this.lat) * b; p[2] = (z - 1) * b;
    return z > (1 / (1 + this.D) + 2) * b - 2;
  }
  at(lon, lat) {
    const seen = this.place(lon, lat), p = this.p, f = this.F / (this.D - p[2]);
    this.sx = this.w / 2 + p[0] * f; this.sy = this.h / 2 - p[1] * f;
    return seen;
  }
  // (as map3d.js's, for the marks: x, y in tiles)
  project(x, y) { return this.at(...this.lonLatR(x, y)) && this.sx === this.sx ? [this.sx, this.sy] : null; }
  // The point of the planet under one of the screen: true, in this.pLon and this.pLat; false: the sky
  under(sx, sy) {
    const X = (sx - this.w / 2) / this.F, Y = (this.h / 2 - sy) / this.F, D = this.D, a = X * X + Y * Y + 1, b = 1 + D, d = b * b - a * (b * b - 1), flat = this.bend < 1;
    let round = false;
    if (this.bend > 0 && d >= 0) {
      const t = (b - Math.sqrt(d)) / a, x = X * t, y = Y * t, z = b - t;
      this.pLat = Math.asin(clamp(this.cosL * y + this.sinL * z, -1, 1)); this.pLon = this.lon + Math.atan2(x, this.cosL * z - this.sinL * y);
      round = true;
    }
    if (!flat) return round;
    const l = X * D, f = this.lat + Y * D, e = round ? this.bend : 0;
    this.pLon = this.lon + (round ? wrapPi(this.pLon - this.lon) * e : 0) + l * (1 - e); this.pLat = (round ? this.pLat * e : 0) + f * (1 - e);
    if (this.bend === 0) return Math.abs(f) <= HALF_PI;
    // (half bent: looked for from there)
    for (let i = 0; i < 8; i++) {
      const lo = this.pLon, la = clamp(this.pLat, -HALF_PI, HALF_PI), h = 1e-4;
      this.at(lo, la); const x0 = this.sx, y0 = this.sy, ex = sx - x0, ey = sy - y0;
      if (ex * ex + ey * ey < 0.04) { this.pLat = la; return true; }
      this.at(lo + h, la); const ax = (this.sx - x0) / h, ay = (this.sy - y0) / h;
      this.at(lo, la + h); const bx = (this.sx - x0) / h, by = (this.sy - y0) / h, det = ax * by - ay * bx;
      if (Math.abs(det) < 1e-3) return false;
      this.pLon = lo + clamp((ex * by - ey * bx) / det, -0.5, 0.5); this.pLat = la + clamp((ax * ey - ay * ex) / det, -0.5, 0.5);
    }
    return false;
  }
  pick(sx, sy) { return this.under(sx, sy) ? this.tileOf(this.pLon, clamp(this.pLat, -HALF_PI, HALF_PI)) : null; }
  // What the rest works with: the scale, the shape and the eye
  look() {
    this.F = this.h / 2 / TAN; this.D = this.distOf(this.px); this.bend = this.bendOf(this.px);
    this.cosL = Math.cos(this.lat); this.sinL = Math.sin(this.lat);
  }
  turnTo(lon, lat) { this.lon = wrapPi(lon); this.lat = clamp(lat, -LAT_MAX, LAT_MAX); this.cosL = Math.cos(this.lat); this.sinL = Math.sin(this.lat); }
  // The planet is turned (north up) until (lon, lat) is under that point of the screen, or as near as it gets
  hold(lon, lat, sx, sy) {
    let bl = this.lon, bf = this.lat, best = Infinity;
    for (let i = 0; i < 6; i++) {
      const seen = this.at(lon, lat), d = seen ? Math.hypot(this.sx - sx, this.sy - sy) : 1e6;
      if (d < best) { best = d; bl = this.lon; bf = this.lat; }
      if (d < 0.05 || !this.under(sx, sy)) break;
      this.turnTo(this.lon + clamp(wrapPi(lon - this.pLon), -0.7, 0.7), this.lat + clamp(lat - this.pLat, -0.5, 0.5));
    }
    const seen = this.at(lon, lat);
    if (!seen || Math.hypot(this.sx - sx, this.sy - sy) > best) this.turnTo(bl, bf);
  }

  // ---------- moving it ----------
  get target() { return this.zooming ? this.zooming.to : this.px; }
  get canOut() { return this.target > this.min * 1.001; }
  zoomAt(d, sx = this.w / 2, sy = this.h / 2) {
    const t = this.target, k = Math.log2(this.entry / t);
    let to = d < 0 ? this.entry / 2 ** Math.floor(k + 1 + 1e-3) : this.entry / 2 ** Math.max(0, Math.ceil(k - 1 - 1e-3));
    if (to < this.min * 1.3) to = this.min;
    if (d > 0 && to <= t * 1.001) to = Math.min(this.entry, t * 2);
    if (Math.abs(to / t - 1) < 1e-3) return false;
    this.zoomTo(to, sx, sy, k < 0.01 && d < 0 ? ZOOM_S * 1.4 : ZOOM_S);
    return true;
  }
  zoomTo(to, sx, sy, s = ZOOM_S) {
    this.flying = null; this.spin = false;
    this.look();
    const on = this.under(sx, sy);
    this.zooming = { from: this.px, to, t0: this.view.now, s, on, lon: this.pLon, lat: this.pLat, sx, sy };
    if (still()) this.ease(0);
  }
  // Two fingers: k times nearer, at once
  pinch(k, sx, sy) {
    this.look();
    const on = this.under(sx, sy), lon = this.pLon, lat = this.pLat;
    this.zooming = this.flying = null; this.spin = false;
    this.px = clamp(this.px * k, this.min, this.entry);
    this.look();
    if (on) this.hold(lon, lat, sx, sy);
  }
  atEdge(k) { return k > 1 && this.px >= this.entry * 0.999; }
  // What is held at a point of the screen goes to another (from, to), or it turns (dx, dy) px that way: as the flat map's scroll
  drag(dx, dy, from = null, to = null) {
    this.flying = null; this.spin = false;
    if (this.zooming) { this.zooming.on = false; }
    this.look();
    const lon = this.lon, lat = this.lat;
    if (from && to && this.under(from[0], from[1]) && this.facing(this.pLon, this.pLat)) { const a = this.pLon, b = this.pLat; if (this.under(to[0], to[1])) this.hold(a, b, to[0], to[1]); else this.roll(dx, dy); }
    else this.roll(dx, dy);
    if (!from) return;
    const now = performance.now() / 1000, dt = now - this.heldAt, e = dt < 0.12 ? 0.45 : 1, t = Math.max(0.008, Math.min(dt, 0.12));
    this.heldAt = now;
    this.vLon += (clamp(wrapPi(this.lon - lon) / t, -8, 8) - this.vLon) * e; this.vLat += (clamp((this.lat - lat) / t, -8, 8) - this.vLat) * e;
  }
  // (near the rim a px is a lot of land: there it is turned by how much it moved)
  facing(lon, lat) { this.place(lon, lat); return this.bend < 1 || this.p[2] > -0.75; }
  roll(dx, dy) { const k = this.per / this.px; this.turnTo(this.lon + dx * k / Math.max(0.3, this.cosL), this.lat - dy * k); }
  // Let go: it goes on turning, less and less
  release() {
    const v = Math.hypot(this.vLon * this.cosL, this.vLat) * this.px / this.per;
    this.spin = !still() && !this.zooming && performance.now() / 1000 - this.heldAt < 0.09 && v > 60;
    this.settle();
  }
  settle() {
    if (this.px > this.entry * 0.75 && this.px < this.entry && !this.zooming) this.zoomTo(this.entry, this.w / 2, this.h / 2);   // (pinched nearly to the flat map: to it)
  }
  flyTo(x, y) {
    this.spin = false; this.zooming = null;
    const [lon, lat] = this.lonLatR(x, y);
    this.flying = { lon: this.lon, lat: this.lat, dl: wrapPi(lon - this.lon), df: clamp(lat, -LAT_MAX, LAT_MAX) - this.lat, t0: this.view.now };
    if (still()) this.ease(0);
  }
  ease(dt) {
    const now = this.view.now, Z = this.zooming, F = this.flying;
    if (Z) {
      const k = still() ? 1 : clamp((now - Z.t0) / Z.s, 0, 1), e = ss(k);
      this.px = k >= 1 ? Z.to : Z.from * (Z.to / Z.from) ** e;
      this.look();
      if (Z.on) this.hold(Z.lon, Z.lat, Z.sx, Z.sy);
      if (k >= 1) this.zooming = null;
    }
    if (F) {
      const k = still() ? 1 : clamp((now - F.t0) / FLY_S, 0, 1), e = ss(k);
      this.turnTo(F.lon + F.dl * e, F.lat + F.df * e);
      if (k >= 1) this.flying = null;
    }
    if (this.spin) {
      this.turnTo(this.lon + this.vLon * dt, this.lat + this.vLat * dt);
      const e = Math.exp(-dt / SPIN_S);
      this.vLon *= e; this.vLat *= e;
      if (Math.hypot(this.vLon * this.cosL, this.vLat) * this.px / this.per < 4) this.spin = false;
    }
  }

  // ---------- a frame ----------
  draw(dt, w, h) {
    if (this.gl.isContextLost()) { this.hide(); return true; }
    const r = this.view3d.renderer, c = r.domElement, gen = this.view.world?.gen || this.gen;
    try {
      this.use(gen);
      if (w !== this.w || h !== this.h) this.fit(w, h);
      this.look();
      this.ease(Math.min(0.1, dt));
      this.look();
      this.sunAt();
      const cam = `${this.where()}|${w}x${h}`, key = `${cam}|${c.width}x${c.height}|${this.v}|${this.view3d.drawn}|${gen.season}|${this.sunKey}`;
      if (key !== this.key || this.again) { this.key = key; this.again = false; this.paint(gen); }
      else if (this.missing.length && this.flights.size < FLYING) this.pump();
      this.spots(cam);
    } catch (e) { this.broken = true; reportFault(e, 'Globe3D.draw'); this.hide(); return true; }
    return this.zooming !== null || this.px < this.entry * 0.9999;
  }
  where() { return `${this.lon.toFixed(6)},${this.lat.toFixed(6)}|${this.px.toFixed(6)}`; }
  farOf() { return ss(Math.log2(this.entry / this.px) / 2.2); }   // (0: as the flat map; 1: from space)
  // Where the sun is over the planet: by the village's hour (its longitude is 0), and as high as it is there today at noon (time.js)
  sunAt() {
    const D = this.view.game.days, hour = D?.hour ?? 12, S = D?.villageSun?.();
    this.sunLon = wrapPi(((S?.noon ?? 13) - hour) * Math.PI / 12);
    this.sunLat = Number.isFinite(S?.south) ? clamp(this.lonLatR(CENTER.x, CENTER.y)[1] - S.south * Math.PI / 180, -0.42, 0.42) : 0;
    this.sunKey = `${Math.round(this.sunLon * 200)},${Math.round(this.sunLat * 100)}`;
    const l = this.sunLon - this.lon, c = Math.cos(this.sunLat), s = Math.sin(this.sunLat), k = c * Math.cos(l);
    this.sun.set(c * Math.sin(l), this.cosL * s - this.sinL * k, this.sinL * s + this.cosL * k);
  }
  // The pieces of the planet in sight, each at the level its place on the screen asks for
  visit(z, i, j) {
    const a = Math.PI / 2 ** z, lon = -Math.PI + (i + 0.5) * a, lat = HALF_PI - (j + 0.5) * a, p = this.p, b = this.bend;
    const c = Math.cos(Math.max(0, Math.abs(lat) - a / 2)), rad = Math.hypot(a / 2, a / 2 * (b < 1 ? 1 : c));
    this.place(lon, lat);
    // (beyond the horizon, or out of the screen)
    if (b >= 1 && Math.acos(clamp(p[2] + 1, -1, 1)) - rad > this.horizon) return;
    const depth = this.D - p[2], F = this.F, w = this.w / 2, h = this.h / 2, m = rad * 1.05;
    if (Math.abs(p[0]) * F - depth * w > m * this.lenW || Math.abs(p[1]) * F - depth * h > m * this.lenH || depth < -m) return;
    // (as fine as its px on the screen: fewer towards the rim, seen aslant, and towards the poles, where a tile is narrow)
    const n = p[2] + 1, dist = Math.hypot(p[0], p[1], depth) || 1, face = b < 1 ? 1 : clamp((n * (1 + this.D) - 1) / dist, 0.12, 1);
    const fine = z < Z_MIN ? Z_MAX : clamp(Math.ceil(Math.log2(128 * this.per * this.dpr * F / Math.max(0.05, depth) * Math.sqrt(face * c)) - 0.5), Z_MIN, Z_MAX);
    if (z < fine) { for (let k = 0; k < 4; k++) this.visit(z + 1, i * 2 + (k & 1), j * 2 + (k >> 1)); return; }
    this.leaves.push(z, i, j, Math.hypot(p[0], p[1]));
  }
  paint(gen) {
    const U = this.U, r = this.view3d.renderer, dpr = Math.min(LOW ? 1 : 1.35, r.domElement.width / this.w || 1), D = this.D;
    this.turn++; this.uploads = UPLOADS;
    this.dpr = dpr;
    this.horizon = Math.acos(1 / (1 + D)); this.lenW = Math.hypot(this.F, this.w / 2); this.lenH = Math.hypot(this.F, this.h / 2);
    U.uLat.value.set(this.sinL, this.cosL, this.lat); U.uLon.value = this.lon; U.uBend.value = this.bend; U.uFar.value = this.farOf(); U.uCam.value = 1 + D; U.uSize.value.set(this.w / 2 / this.F, this.h / 2 / this.F);
    { const s = Math.sin(this.lon), c = Math.cos(this.lon); U.uTurn.value.set(c, -this.sinL * s, this.cosL * s, 0, this.cosL, this.sinL, -s, -this.sinL * c, this.cosL * c); }
    this.pieces(gen);
    // The flat map's photo, until it is too small to matter
    const P = this.photo;
    if (P) {
      const k = this.entry / this.px, a = 1 - ss((k - 3) / 4);
      if (a <= 0) this.dropPhoto();
      else { const u = this.mats.photo.uniforms; this.photoMesh.visible = true; U.uPhoto.value = a; u.uRect.value.set(wrapPi(P.lon - this.lon) - P.w / 2, P.lat + P.h / 2 - this.lat0, P.w, P.h); u.uPic.value.set(0, 0, 1, 1); }
    }
    const c = this.camera;
    c.aspect = this.w / this.h; c.near = Math.max(1e-4, D * 0.2); c.far = D + 2.5;
    c.position.set(0, 0, D);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    r.setRenderTarget(null);
    r.setClearColor(FOG);
    r.autoClear = true;
    r.info.reset();
    r.render(this.scene, c);
    this.info = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    r.info.reset();
    this.frames++;
    this.painted = true;
  }
  // The pieces in sight, with their pictures
  pieces(gen) {
    const L = this.leaves, M = this.missing, less = Math.max(0, Math.round(Math.log2(this.px / this.target)));   // (zooming out: what is asked for is what will be needed there)
    L.length = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) this.visit(1, i, j);
    let n = 0, lv = 0;
    M.length = 0;
    for (let o = 0; o < L.length; o += 4, n++) {
      const z = L[o], i = L[o + 1], j = L[o + 2], m = this.patch(n), u = m.material.uniforms, a = Math.PI / 2 ** z;
      m.visible = true;
      if (z > lv) lv = z;
      u.uRect.value.set(wrapPi(-Math.PI + (i + 0.5) * a - this.lon) - a / 2, HALF_PI - j * a, a, a);
      // (its picture, or what there is of it in one of a level above, or in the whole planet's)
      const top = Math.max(Z_MIN, z - less);
      let q = null, T = null, k = 0;
      for (; k < z; k++) {
        q = this.kept.get(keyOf(z - k, i >> k, j >> k));
        if ((!q || q.season !== gen.season) && (z - k === top || z - k === top - 2)) this.want(z - k, i >> k, j >> k, L[o + 3] + (z - k === top ? 10 : 0));
        if (q && (T = this.textureOf(q))) break;
      }
      if (T) { const s = 1 / 2 ** k, e = (N - 1) / N; u.uPic.value.set(0.5 / N + (i * s - (i >> k)) * e, 0.5 / N + (j * s - (j >> k)) * e, s * e, s * e); }
      else {
        q = this.kept.get(-1); T = q ? this.textureOf(q) : this.blank;
        const s = 1 / 2 ** z, ex = (ROOT[0] - 1) / ROOT[0], ey = (ROOT[1] - 1) / ROOT[1];
        u.uPic.value.set(0.5 / ROOT[0] + i * s / 2 * ex, 0.5 / ROOT[1] + j * s * ey, s / 2 * ex, s * ey);
      }
      u.map.value = T;
    }
    for (let i = n; i < this.patches.length; i++) this.patches[i].visible = false;
    this.stats.tiles = n; this.stats.level = lv;
    M.sort(this.byPri ||= (a, b) => a.pri - b.pri);
    this.pump();
  }
  want(z, i, j, pri) {
    const key = keyOf(z, i, j);
    if (this.flights.has(key)) return;
    for (const q of this.missing) if (q.key === key) { q.pri = Math.min(q.pri, pri); return; }
    this.missing.push({ key, z, i, j, pri });
  }
  pump() {
    const M = this.missing;
    if (this.kept.get(-1)?.season !== this.gen.season) this.ask(-1, 0, 0);
    while (M.length && this.flights.size < FLYING) { const q = M.shift(); this.ask(q.z, q.i, q.j); }
  }

  // ---------- what there is on it ----------
  // The village (one mark for all of it), you, who plays with you, your pins and marks; from near, the hamlets you know
  spots(cam) {
    const V = this.view, A = V.face, k = `${cam}|${blips.v}|${V.stamp}|${accent.v}|${Settings.v.blipSize}|${getLang()}|${V.me[0].toFixed(1)},${V.me[1].toFixed(1)}|${A ? Math.round(Math.atan2(A.y, A.x) * 36 / Math.PI) : ''}`;
    if (k === this.domKey) return;
    this.domKey = k;
    const K = blipScale(), near = this.px > this.entry * 0.2, all = V.spotList().spots, home = all.find(q => q.kind === 'home');
    const list = all.filter(q => !GONE.has(q.kind) && (q.kind !== 'place' || (near && q.glyph === 'village')));
    list.splice(1, 0, { x: CENTER.x, y: CENTER.y, name: VILLAGE_NAME, col: '#ffcf87', size: Math.round(22 * K), kind: 'home', glyph: 'village', mark: 0, to: home?.to });
    const { shown, labels } = V.layout(list, this.toPx ||= q => this.project(q.x, q.y), 2, this.w, this.h, BLIPS_MAX), name = new Map(labels.map(l => [l.q, l]));
    this.laid = { shown, labels };
    shown.forEach((q, i) => this.put(this.pool[i] || this.blip(), q, name.get(q), K, shown.length - i));
    for (let i = shown.length; i < this.pool.length; i++) this.put(this.pool[i], null);
  }
}
