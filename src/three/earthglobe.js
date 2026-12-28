// The real Earth as the map's globe (ui/map.js), past the widest step of the flat map. It is the globe of globe3d.js, turned and zoomed the same way, with what is different in a planet of true size:
//   its size      a radius of 6371 km: some 13 doublings of the scale from the flat map to the whole planet instead
//                 of 4, so a step of the zoom is more of them. It is always round: so near, round and flat are the same image
//   its picture   baked ones (docs/planes/mapa/tierra/esfera/bake-globe.py), each finer and of less land, one over another: the
//                 planet, Spain, the coast of Castellón; and round what one looks at, where the world is open, its own land, from its generator in
//                 the ground worker (world/globepixels.js). One gets as near as they allow: down to the flat map, only there
//   its names     continents, oceans, seas, countries and towns (world/earthnames.js)
// The pictures: heights and sea bed, ETOPO 2022 v1, 60 arc seconds (NOAA NCEI 2022, https://doi.org/10.25921/fd45-gt74), CC0 1.0;
// coasts, lakes, ice and plant cover, Natural Earth 10 m and Natural Earth II (naturalearthdata.com), public domain. The colours ours.
import * as THREE from 'three';
import { Globe3D, patchFS, PIC, clamp, wrapPi, LOW } from './globe3d.js';
import { R as RE, HOME, lonLatOf, fromLonLat } from '../world/sheets.js';
import { NAMES } from '../world/earthnames.js';
import { TOWNS } from '../world/towns.js';
import { isAway } from '../world/away.js';
import { LIMIT } from '../world/planet.js';
import { t, getLang, fmt } from '../i18n.js';
import { distText } from '../ui/compass.js';
import { hud } from '../ui/hud.js';

const RAD = Math.PI / 180, HALF_PI = Math.PI / 2, R = RE * 0.9963;   // (R: tiles in a radian round here, sheets.js: so that round and flat are the same image)
const LON = HOME.lon * RAD, LAT = HOME.lat * RAD;
// The pictures, the coarsest first: their corner, size (degrees); near: the px of the planet's radius up to which they are good enough
const PICS = [
  { src: 'assets/earth/globe.f5e10b66.jpg', west: -180, north: 90, w: 360, h: 180, near: 1900 },
  { src: 'assets/earth/globe-spain.09b843ea.jpg', west: -11, north: 47, w: 16, h: 12, near: 36000 },
  { src: 'assets/earth/globe-coast.3d1ea8e3.jpg', west: -0.6185, north: 40.7535, w: 1.6, h: 1.2, near: 240000 },
];
const OWN = LOW ? 256 : 512, OWN_R = 8800, OWN_MOVE = 3500;   // (px of the world's own land, 2 × OWN_R wide; looking so far from its middle, another is made)
const STEP = 2.2, SNAP = 0.36;             // (doublings in a step of the zoom; the village so near the pointer, of the screen's lesser side, is what one goes to)
const SEG = LOW ? 16 : 24, RELAX_S = 0.35;

// (relative to the point looked at, in sums that keep their figures when the whole screen is a millionth of the planet)
const VS = `uniform vec4 uRect, uPic, uP0, uP1, uP2, uP3; uniform vec3 uLat; uniform float uLon; varying vec2 vU, vG; varying vec3 vN, vD; varying vec4 vA, vB;
  void main() {
    float l = uRect.x + position.x * uRect.z, e = uRect.y - position.y * uRect.w, f = uLat.z + e, s = sin(f), c = cos(f), q = sin(l * 0.5), g = sin(e * 0.5), k = 2.0 * q * q * c;
    vec3 p = vec3(c * sin(l), sin(e) + uLat.x * k, -2.0 * g * g - uLat.y * k);
    vN = p + vec3(0.0, 0.0, 1.0); vD = vec3(c * sin(l + uLon), s, c * cos(l + uLon));
    vG = position.xy; vU = uPic.xy + position.xy * uPic.zw;
    vA = vec4(uP0.xy + position.xy * uP0.zw, uP1.xy + position.xy * uP1.zw); vB = vec4(uP2.xy + position.xy * uP2.zw, uP3.xy + position.xy * uP3.zw);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`;
const HEAD = `varying vec4 vA, vB;
    uniform sampler2D uM0, uM1, uM2, uM3; uniform vec4 uHave; uniform float uCloud;
    float within(vec2 p) { vec2 e = min(p, 1.0 - p); return smoothstep(0.0, 0.1, min(e.x, e.y)); }
    vec4 land() {
      vec3 c = texture2D(uM0, vA.xy).rgb;
      c = mix(c, texture2D(uM1, vA.zw).rgb, within(vA.zw) * uHave.y);
      c = mix(c, texture2D(uM2, vB.xy).rgb, within(vB.xy) * uHave.z);
      // (the world's own: its sea gives way sooner, for its edge not to be seen on an even blue)
      vec4 o = texture2D(uM3, vB.zw); float r = length(vB.zw * 2.0 - 1.0);
      c = mix(c, o.rgb, smoothstep(1.0, 0.75, r) * mix(1.0, smoothstep(0.75, 0.05, r), o.a) * uHave.w);
      return vec4(c, smoothstep(0.03, 0.12, c.b - c.r) * step(c.r, 0.45));
    }`;

const CSS = `#earth-names { position: absolute; inset: 0 auto auto 0; z-index: 0; }
#earth-names span { position: absolute; left: 0; top: 0; white-space: nowrap; color: #f4f2ea; text-shadow: 0 0 3px rgba(6, 9, 16, .95), 0 0 6px rgba(6, 9, 16, .7); will-change: transform; }
#earth-names .continent { font: 700 17px/20px Barlow, system-ui, sans-serif; letter-spacing: 3px; text-transform: uppercase; }
#earth-names.small .continent { font-size: 13px; letter-spacing: 1px; } #earth-names.small .ocean { font-size: 13px !important; letter-spacing: 0 !important; }
#earth-names .ocean { font: italic 500 15px/18px Barlow, system-ui, sans-serif; letter-spacing: 1px; color: #b9d6ee; }
#earth-names .sea { font: italic 500 13px/16px Barlow, system-ui, sans-serif; color: #b9d6ee; }
#earth-names .country { font: 600 14px/17px Barlow, system-ui, sans-serif; letter-spacing: 1px; text-transform: uppercase; color: #ffe9bd; }
#earth-names .city { font: 500 13px/16px Barlow, system-ui, sans-serif; }
#earth-names .city::before { content: ''; position: absolute; left: -9px; top: 6px; width: 5px; height: 5px; border-radius: 50%; background: #fff; box-shadow: 0 0 2px 1px rgba(6, 9, 16, .9); }`;
// From how many px of radius each is shown, by how much it matters, and up to how many
const FROM = { continent: [0], ocean: [0], sea: [0, 1100, 2400, 6000], country: [0, 900, 1500], city: [0, 1150, 2400, 3000, 5500] };
const UPTO = { continent: 900, ocean: 9000, sea: 40000, country: 16000, city: Infinity };
const ORDER = ['continent', 'ocean', 'country', 'sea', 'city'], MOST = LOW ? 24 : 60;

export class EarthGlobe extends Globe3D {
  constructor(view) {
    super(view);
    this.per = 1 / R;
    this.pics = PICS.map(p => ({ ...p, img: null, tex: null, asked: false }));
    this.ownTex = null; this.reach = 0; this.movedAt = 0; this.toldAt = -99;
    this.labels = []; this.spans = []; this.namesKey = '';
    for (const kind of ORDER) for (const [id, lon, lat, r] of NAMES[kind]) this.labels.push({ id, kind, lon: lon * RAD, lat: lat * RAD, from: FROM[kind][r], upto: UPTO[kind], r });
    for (const q of TOWNS) if (q.name !== 'Castelló de la Plana') { const [lon, lat] = lonLatOf(q.x, q.y); this.labels.push({ id: '', name: q.name, kind: 'city', lon: lon * RAD, lat: lat * RAD, from: [0, 40000, 110000, 220000][q.rank], upto: Infinity, r: 4 + q.rank }); }   // (Castelló is in NAMES)
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
  }

  // ---------- where things are ----------
  lonLatR(x, y) { const [lon, lat] = lonLatOf(x, y); return [lon * RAD, lat * RAD]; }
  tileOf(lon, lat) { return fromLonLat(lon / RAD, lat / RAD); }
  wide() { return this.per / this.cosL; }
  bendOf() { return 1; }
  where() { return `${this.lon.toFixed(9)},${this.lat.toFixed(9)}|${this.px.toPrecision(7)}`; }
  look() { super.look(); this.lat0 = this.lat; }
  turnTo(lon, lat) { super.turnTo(lon, lat); this.lat0 = this.lat; }
  // Metres from the village (or from another place)
  away(lon, lat, lon0 = LON, lat0 = LAT) { const a = Math.sin((lat - lat0) / 2), b = Math.sin(wrapPi(lon - lon0) / 2); return 2 * R * Math.asin(Math.min(1, Math.sqrt(a * a + Math.cos(lat) * Math.cos(lat0) * b * b))); }
  // (the flat map has only the land one can go to: farther, the point of its edge that way)
  leave() {
    { const q = this.tileOf(this.lon, this.lat); if (isAway(...q)) return this.edge = { x: q[0], y: q[1] }; }   // (the other land there is: world/away.js)
    const d = this.away(this.lon, this.lat);
    if (d > HALF_PI * R) return this.edge ||= { x: HOME.x, y: HOME.y };
    const [x, y] = this.tileOf(this.lon, this.lat), dx = x - HOME.x, dy = y - HOME.y, k = LIMIT * 0.999 / Math.max(LIMIT * 0.999, Math.hypot(dx, dy));
    return this.edge = { x: HOME.x + dx * k, y: HOME.y + dy * k };
  }
  pick(sx, sy) { if (!this.under(sx, sy)) return null; const q = this.tileOf(this.pLon, this.pLat); return this.away(this.pLon, this.pLat) < LIMIT || isAway(...q) ? q : null; }
  // What the map says of the point under the pointer, and of the one looked at (ui/mapscreen.js)
  coords(lon, lat) { const n = v => fmt.num(Math.abs(v) / RAD, { minimumFractionDigits: 1, maximumFractionDigits: 1 }); lon = wrapPi(lon); return t('earth.globe.coords', { lat: n(lat), ns: lat < 0 ? 'south' : 'north', lon: n(lon), ew: lon < 0 ? 'west' : 'east' }); }
  tell(sx, sy) { return this.under(sx, sy) ? `${this.coords(this.pLon, this.pLat)}\n${distText(this.away(this.pLon, this.pLat))}` : t('earth.globe.name'); }
  looking() { return t('earth.globe.looking', { at: this.coords(this.lon, this.lat) }); }

  // ---------- its pictures ----------
  load() {
    for (const p of this.pics) {
      if (p.asked) continue;
      p.asked = true;
      const img = new Image();
      img.src = p.src;
      img.decode().then(() => { p.img = img; this.v++; }, () => { p.asked = p !== this.pics[0]; });   // (without the planet's there is no globe: asked for again)
    }
  }
  prepare(gen) {
    if (this.broken || this.gl.isContextLost()) return false;
    this.load();
    super.prepare(gen);
    return this.ready;
  }
  get ready() { return this.compiled && !!this.pics?.[0].img; }
  // (only one is made by the worker: the world's own land, round what is looked at)
  ask(z) {
    const now = performance.now() / 1000, gen = this.gen, seed = this.seed, season = gen.season;
    if (z >= 0 || this.flights.has(-1) || now - (this.failed.get(-1) ?? -1e9) < 4) return;
    const w = OWN_R / R / RAD, h = w, lon = this.lon / RAD, lat = this.lat / RAD, k = Math.cos(this.lat), box = { west: lon - w / k, north: lat + h, w: 2 * w / k, h: 2 * h };
    const job = { geo: box, w: 2 * OWN_R, h: 2 * OWN_R, n: OWN, m: OWN, season };
    const id = this.view3d.terrain.askMap('globe', gen, 0, 0, 4e5, job, r => {
      if (this.seed !== seed) return;
      this.flights.delete(-1);
      if (!r) { this.failed.set(-1, performance.now() / 1000); return; }
      this.kept.get(-1)?.tex?.dispose();
      this.kept.set(-1, { key: -1, z: -1, i: 0, j: 0, data: r.data, n: OWN, m: OWN, tex: null, season, box, lon: lon * RAD, lat: lat * RAD, used: this.turn });
      this.stats.made++; this.stats.ms += r.ms; this.v++;
    });
    if (id) this.flights.set(-1, id); else this.failed.set(-1, now);
  }
  pump() {
    const q = this.kept.get(-1);
    if (this.away(this.lon, this.lat) < LIMIT + OWN_R && this.px * R > 2 ** 15 && (!q || q.season !== this.gen.season || this.away(this.lon, this.lat, q.lon, q.lat) > OWN_MOVE)) this.ask(-1);
  }
  patchMaterial(photo) {
    const m = super.patchMaterial(photo), u = m.uniforms, E = (this.E ||= { uM0: { value: null }, uM1: { value: null }, uM2: { value: null }, uM3: { value: null }, uHave: { value: new THREE.Vector4() }, uCloud: { value: 0 } });
    m.vertexShader = VS; m.fragmentShader = photo ? patchFS(PIC[0], PIC[1], '0.0') : patchFS(HEAD, 'land()', '0.42 * uCloud');
    Object.assign(u, E);
    for (let i = 0; i < 4; i++) u[`uP${i}`] = { value: new THREE.Vector4() };
    return m;
  }
  make() {
    const had = this.scene;
    super.make();
    if (!had) for (let i = 0; i < 4; i++) this.E[`uM${i}`].value = this.blank;
  }
  textures() {
    const E = this.E, have = E.uHave.value, made = this.pics.some(p => p.tex);
    this.pics.forEach((p, i) => {
      // (one in each frame after the first: they are big)
      if (p.img && !p.tex && (i === 0 || (made && this.uploads > 0))) {
        this.uploads = 0;
        const T = (p.tex = new THREE.Texture(p.img));
        T.flipY = false; T.generateMipmaps = true; T.minFilter = THREE.LinearMipmapLinearFilter; T.anisotropy = LOW ? 2 : 8;
        if (!i) T.wrapS = THREE.RepeatWrapping;
        T.needsUpdate = true;
        this.again = true;
      } else if (p.img && !p.tex) this.again = true;
      E[`uM${i}`].value = p.tex || this.blank; have.setComponent(i, p.tex ? 1 : 0);
    });
    const q = this.kept.get(-1), T = q && this.textureOf(q);
    E.uM3.value = T || this.blank; have.w = T ? clamp((Math.log2(this.px * R) - 15.5) / 1.8, 0, 1) : 0;   // (from farther, only a spot)
  }
  free() {
    super.free();
    for (const p of this.pics || []) { p.tex?.dispose(); p.tex = null; }
    if (this.E) for (let i = 0; i < 4; i++) this.E[`uM${i}`].value = null;
    this.spans = []; this.holder = null; this.namesKey = '';
  }
  get memory() { const m = super.memory; for (const p of this.pics) if (p.tex) m.tex += Math.round(p.img.width * p.img.height * 4 * 4 / 3); return m; }

  // ---------- a frame ----------
  // (the light, the air and the clouds of space come while one goes far: none over the village's own land)
  farOf() { const k = clamp((Math.log2(this.px * R) - 11.5) / 6, 0, 1); return 1 - k * k * (3 - 2 * k); }
  sunAt() { super.sunAt(); this.sunLon = wrapPi(this.sunLon + LON); const l = this.sunLon - this.lon, c = Math.cos(this.sunLat), s = Math.sin(this.sunLat), k = c * Math.cos(l); this.sun.set(c * Math.sin(l), this.cosL * s - this.sinL * k, this.sinL * s + this.cosL * k); }
  visit(z, i, j) {
    const a = Math.PI / 2 ** z, lon = -Math.PI + (i + 0.5) * a, lat = HALF_PI - (j + 0.5) * a, p = this.p, rad = Math.hypot(a / 2, a / 2 * Math.cos(Math.max(0, Math.abs(lat) - a / 2)));
    this.place(lon, lat);
    if (Math.acos(clamp(p[2] + 1, -1, 1)) - rad > this.horizon) return;
    const depth = this.D - p[2], m = rad * 1.05, F = this.F;
    if (Math.abs(p[0]) * F - depth * this.w / 2 > m * this.lenW || Math.abs(p[1]) * F - depth * this.h / 2 > m * this.lenH || depth < -m) return;
    if (z < this.fine) { for (let k = 0; k < 4; k++) this.visit(z + 1, i * 2 + (k & 1), j * 2 + (k >> 1)); return; }
    this.leaves.push(z, i, j);
  }
  // All of one level, as fine as for its sides not to show: the pictures are whole ones, not in pieces
  pieces() {
    const L = this.leaves, size = Math.sqrt(2 / (this.px * R)) * SEG;   // (radians of a piece whose sides are a quarter of a px off the round)
    this.fine = clamp(Math.ceil(Math.log2(Math.PI / size)), 2, 9);
    this.E.uCloud.value = LOW ? 0 : clamp(1.6 - Math.log2(this.px / this.min) / 1.6, 0, 1);
    this.textures();
    L.length = 0;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) this.visit(1, i, j);
    let n = 0;
    const put = (v, box, west, north, d, e = 0) => v.set(e / 2 + (west - box.west) / box.w * (1 - e), e / 2 + (box.north - north) / box.h * (1 - e), d / box.w * (1 - e), d / box.h * (1 - e));
    const own = this.kept.get(-1)?.box;
    for (let o = 0; o < L.length; o += 3, n++) {
      const m = this.patch(n), u = m.material.uniforms, a = Math.PI / 2 ** L[o], d = a / RAD, west = -180 + L[o + 1] * d, north = 90 - L[o + 2] * d;
      m.visible = true;
      u.uRect.value.set(wrapPi((west + d / 2) * RAD - this.lon) - a / 2, north * RAD - this.lat, a, a);
      for (let i = 0; i < 3; i++) put(u[`uP${i}`].value, this.pics[i], west, north, d);
      if (own) put(u.uP3.value, own, west, north, d, 1 / OWN);   // (its first and last pixels are on its very edges)
    }
    for (let i = n; i < this.patches.length; i++) this.patches[i].visible = false;
    this.stats.tiles = n; this.stats.level = this.fine;
    this.pump();
  }
  draw(dt, w, h) {
    const r = super.draw(dt, w, h);
    if (this.on) this.relax();
    return r;
  }

  // ---------- moving it ----------
  // The px per metre up to which what there is at a point is good enough to be looked at
  limit(lon, lat, slack = 1) {
    if (this.away(lon, lat) < LIMIT * (slack > 1 ? 1.02 : 1)) return this.entry;
    let near = 0;
    const x = wrapPi(lon) / RAD, y = lat / RAD;
    for (const p of this.pics) { const u = (x - p.west) / p.w, v = (p.north - y) / p.h; if (p.w === 360 || Math.min(u, v, 1 - u, 1 - v) > 0.08) near = p.near; }
    return Math.max(near / R, this.min * 4);
  }
  // Is the village near that point of the screen: one is going to it
  snaps(sx, sy) { return this.at(LON, LAT) && Math.hypot(this.sx - sx, this.sy - sy) < Math.min(this.w, this.h) * SNAP; }
  zoomAt(d, sx = this.w / 2, sy = this.h / 2) {
    const T = this.target, all = Math.log2(this.entry / this.min), n = Math.max(2, Math.round(all / STEP)), k = Math.log2(this.entry / T) / all * n;
    const to = this.entry * 2 ** (-all * (d < 0 ? Math.min(n, Math.floor(k + 1.02)) : Math.max(0, Math.ceil(k - 1.02))) / n);
    if (Math.abs(to / T - 1) < 1e-3) return false;
    if (d < 0) { this.zoomTo(to, sx, sy, 0.62); return true; }
    this.look();
    const lim = this.under(sx, sy) ? this.limit(this.pLon, this.pLat) : 0;
    if (to <= lim * 1.001) { this.zoomTo(to, sx, sy, 0.62); return true; }
    if (this.snaps(sx, sy)) { this.goHome(to); return true; }
    if (lim > T * 1.2) { this.zoomTo(lim, sx, sy, 0.5); return true; }
    if (this.view.now - this.toldAt > 8) { this.toldAt = this.view.now; hud.toast(t('earth.globe.nearest'), 'warn'); }
    return false;
  }
  // Nearer, with the village coming to the middle
  goHome(to) {
    const dl = this.lon - LON, df = this.lat - LAT;
    this.zoomTo(to, this.w / 2, this.h / 2, 0.8);
    if (this.zooming) { this.zooming.on = false; this.zooming.home = [wrapPi(dl), df]; } else { this.look(); this.turnTo(LON, LAT); }
  }
  ease(dt) {
    const Z = this.zooming;
    super.ease(dt);
    if (Z?.home) { const e = clamp(Math.log(this.px / Z.from) / Math.log(Z.to / Z.from), 0, 1), q = (1 - e) * Z.from / this.px; this.look(); this.turnTo(LON + Z.home[0] * q, LAT + Z.home[1] * q); }
  }
  drag(...a) { this.movedAt = performance.now() / 1000; super.drag(...a); }
  pinch(k, sx, sy) {
    this.look();
    const was = this.px, lim = this.under(sx, sy) ? this.limit(this.pLon, this.pLat) : 0;
    super.pinch(Math.min(k, Math.max(1, lim / was)), sx, sy);
    this.reach = Math.min(this.entry, Math.max(lim, this.min)); this.movedAt = performance.now() / 1000;
  }
  atEdge(k) { return k > 1 && this.px >= (this.reach || this.entry) * 0.999; }
  // Taken away from where there is such detail: it goes back to what there is here
  relax() {
    if (this.zooming || this.flying || this.spin || performance.now() / 1000 - this.movedAt < RELAX_S) return;
    const lim = this.limit(this.lon, this.lat, 1.25);
    if (this.px > lim * 1.05) this.zoomTo(lim, this.w / 2, this.h / 2, 0.7);
  }

  // ---------- its names ----------
  spots(cam) {
    super.spots(cam);
    const key = `${cam}|${this.domKey}`;
    if (key === this.namesKey) return;
    this.namesKey = key;
    this.names();
  }
  names() {
    if (!this.holder) { this.holder = document.createElement('div'); this.holder.id = 'earth-names'; this.box.prepend(this.holder); this.spans = []; }
    const small = Math.min(this.w, this.h) < 560;   // (a phone)
    if (this.small !== small) { this.small = small; for (const l of this.labels) l.lang = ''; }
    this.holder.classList.toggle('small', small);
    const { shown = [], labels = [] } = this.laid || {}, lang = getLang(), r = this.px * R, taken = [], rim = this.F / Math.sqrt((1 + this.D) ** 2 - 1) * 0.97, w = this.w, h = this.h, top = this.head(w, h);   // (nor under the screen's heading)
    for (const q of shown) { const m = q.size / 2 + 2; taken.push([q.sx - m, q.sy - m, q.sx + m, q.sy + m]); }
    for (const l of labels) taken.push([l.x - 2, l.y - 10, l.x + (this.view.widths.get(l.q.name) || 90) + 4, l.y + 10]);
    let n = 0;
    for (const l of this.labels) {
      if (r < l.from || r > l.upto || n >= MOST) continue;
      if (!this.at(l.lon, l.lat) || this.p[2] < -0.6) continue;   // (near the rim there is no room for it)
      if (l.lang !== lang) { l.lang = lang; l.text = l.name || t(`earth.geo.${l.id}`); l.wide = this.widthOf(l); }
      const city = l.kind === 'city', x = Math.round(city ? this.sx + 9 : this.sx - l.wide / 2), y = Math.round(this.sy - 9), b = [x - (city ? 12 : 2), y, x + l.wide + 2, y + 18];
      if (b[0] < 4 || b[2] > w - 4 || b[1] < top || b[3] > h - 4 || Math.max(w / 2 - b[0], b[2] - w / 2) ** 2 + (this.sy - h / 2) ** 2 > rim * rim || taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
      taken.push(b);
      const el = (this.spans[n] ||= this.holder.appendChild(document.createElement('span'))), tr = `translate(${x}px, ${y}px)`, a = clamp((this.p[2] + 0.6) / 0.2, 0.25, 1).toFixed(2);
      if (el.said !== l.text) { el.said = l.text; el.textContent = l.text; }
      if (el.className !== l.kind) el.className = l.kind;
      if (el.tr !== tr) { el.tr = tr; el.style.transform = tr; }
      if (el.a !== a) { el.a = a; el.style.opacity = a; }
      if (el.off) { el.off = false; el.style.display = ''; }
      n++;
    }
    this.named = n;
    for (let i = n; i < this.spans.length; i++) if (!this.spans[i].off) { this.spans[i].off = true; this.spans[i].style.display = 'none'; }
  }
  head(w, h) { if (this.headFor !== `${w}x${h}`) { this.headFor = `${w}x${h}`; this.headH = Math.round(document.querySelector('#s-pause .ps-top')?.getBoundingClientRect().bottom || 4); } return this.headH; }
  widthOf(l) {
    const g = (this.ruler ||= document.createElement('canvas').getContext('2d')), S = this.small, [font, gap, caps] = { continent: [S ? '700 13px' : '700 17px', S ? 1 : 3, 1], ocean: [S ? 'italic 500 13px' : 'italic 500 15px', S ? 0 : 1, 0], sea: ['italic 500 13px', 0, 0], country: ['600 14px', 1, 1], city: ['500 13px', 0, 0] }[l.kind];
    g.font = `${font} Barlow, system-ui, sans-serif`;
    const s = caps ? l.text.toUpperCase() : l.text;
    return Math.ceil(g.measureText(s).width + gap * s.length);
  }
}
