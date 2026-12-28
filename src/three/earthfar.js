// The land and the sea far off (main.js puts it in the game's view). The world is made and
// drawn some 150 m round the player and the haze closes there: with real hills and a real sea, the hills behind the village would
// never be seen, nor the sea from them. So here, all round: one mesh of the same land (gen.groundAt and biomeAt, as everybody's), in
// rings that get wider up to FAR, with the light, the colours and the sky's haze of the hour.
//   It is drawn behind all the rest (at the very back of the depth, after the sky), its own rings from the farthest to the nearest, so
// it needs no depth of its own nor a farther camera. It is worked out again some way behind the player, a little each frame.
import * as THREE from 'three';
import { seasonalPalette } from '../art/seasons.js';
import { B, BIOMES, lookSeason } from '../world/biomes.js';
import { rgbOf, vnoise } from '../util.js';
import { isAway, inNear, awayHeight } from '../world/away.js';

const R0 = 50, FAR = 40000, RINGS = 98, SECTORS = 360, STEP = Math.pow(FAR / R0, 1 / (RINGS - 1));   // (metres; a ring every 7 %)
const MOVE = 90, LOST = 1200, SLICE_MS = 1.2, EARTH_R = 6371000;   // (metres walked before it is made again, ms a frame for it, and the planet's radius: the far sea sinks)
// (the colour of each biome from far: its ground, and over it the crowns of its trees)
// Where the snow lies, the crowns carry it too, as the near ones do (nature3d.js: the firs' boughs white on top, the snow on the
// pines' needles): the user, 2026-12-24, «las montañas lejanas se ven verdes o marrones sin nieve, aunque todo lo de cerca está nevado»
const CROWNS = rgbOf('#4c5a35'), SNOWY = rgbOf('#dfe4e6'), CROWNS_SNOW = CROWNS.map((c, i) => c + (SNOWY[i] - c) * 0.55), COVER = { [B.FOREST]: 0.6, [B.PINES]: 0.6, [B.MEADOW]: 0.14, [B.ROCKY]: 0.12 }, seen = new Map();
const farLand = (b, s) => { const k = b * 4 + s; if (!seen.has(k)) { const p = seasonalPalette(b, BIOMES[b], s), t = (COVER[b] || 0) * (s === 3 ? 0.6 : 1), C = s === 3 ? CROWNS_SNOW : CROWNS; seen.set(k, [0, 1, 2].map(i => (p[0][i] + p[1][i]) / 2 * (1 - t) + C[i] * t)); } return seen.get(k); };
const WOODS = { [B.FOREST]: 3, [B.PINES]: 3.5 };      // (the tops of the trees are what is seen of a wood)
const HAZE = [150, 850];                              // the haze of the near ground in clear weather, m (as made: 60 and 150)
const CLEAR = 20000;                                  // the real haze: what is this far keeps 37 % of its colour

// What grows on a hill nobody goes to, by its height: oaks and pines, the broom and the bare granite
const wild = (x, y, h) => { const n = vnoise(x * 0.0009, y * 0.0009, 1561) * 0.6 + vnoise(x * 0.004, y * 0.004, 1562) * 0.4; return h > 1750 + n * 500 ? B.ROCKY : h > 1250 + n * 500 ? B.MEADOW : n > 0.52 ? (h > 700 ? B.PINES : B.FOREST) : B.MEADOW; };

export class FarEarth {
  constructor(view) {
    this.view = view;
    const n = RINGS * SECTORS, g = this.geo = new THREE.BufferGeometry(), idx = [];
    for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['aSea', 1], ['aOrg', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * s), s));
    for (let r = RINGS - 2; r >= 0; r--) for (let a = 0; a < SECTORS; a++) { const b = (a + 1) % SECTORS, p = r * SECTORS + a, q = r * SECTORS + b, u = p + SECTORS, v = q + SECTORS; idx.push(u, p, q, u, q, v); }
    g.setIndex(idx);
    this.U = { sunDir: { value: new THREE.Vector3(0, 1, 0) }, sun: { value: new THREE.Color() }, hemiC: { value: new THREE.Color() }, hemiS: { value: new THREE.Color() }, horizon: view.skyU.horizon, top: view.skyU.top, clear: { value: CLEAR }, off: { value: new THREE.Vector3() } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.U, vertexColors: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: `attribute float aSea; attribute vec2 aOrg; varying vec2 vG; varying vec3 vN; varying vec3 vC; varying vec3 vP; varying float vSea;
        void main(){ vN = normal; vC = color; vSea = aSea; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz - cameraPosition; vG = aOrg; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w * 0.9999999; }`,
      fragmentShader: `uniform vec3 sunDir; uniform vec3 sun; uniform vec3 hemiC; uniform vec3 hemiS; uniform vec3 horizon; uniform vec3 top; uniform float clear; varying vec3 vN; varying vec3 vC; varying vec3 vP; varying float vSea; varying vec2 vG;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){ vec3 n = normalize(vN), v = normalize(-vP); float d = length(vP);
          // (the crowns, the clearings and the scrub, which the rings are too wide to show: darker and lighter patches of 9, 60 and 300 m)
          float far = smoothstep(2500.0, 600.0, d), m = (n2(vG / 9.0) - 0.5) * 0.7 * far + (n2(vG / 60.0) - 0.5) * 0.55 * smoothstep(9000.0, 2500.0, d) + (n2(vG / 300.0) - 0.5) * 0.35;
          vec3 c = vC * (vSea > 0.5 ? 1.0 : 0.86 + m * 0.8) * 0.31831 * (sun * max(dot(n, sunDir), 0.0) + mix(hemiS, hemiC, 0.5 * n.y + 0.5));
          // (the sea: it gives back the sky, more the lower one looks, and its own blue under it; the waves keep it from being a mirror)
          float F = mix(0.04, 0.66, pow(1.0 - clamp(v.y, 0.0, 1.0), 5.0));
          c = mix(c, mix(c, mix(horizon, top, 0.45), F), step(0.5, vSea));
          c = mix(horizon, c, exp(-d / clear));
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.mesh.renderOrder = view.sky.renderOrder + 1; this.mesh.frustumCulled = false; this.mesh.visible = false;
    view.scene.add(this.mesh);
    this.at = null; this.job = null; this.c = new THREE.Color();
    // (the near haze is the engine's, put each frame: here right after it, farther)
    const sky = view.updateSky.bind(view);
    view.updateSky = (game, dt) => { sky(game, dt); this.frame(game); };
  }
  frame(game) {
    const V = this.view, w = game.world, p = game.player, M = this.mesh, gen = w?.gen;
    const out = !!p && game.scene === w && !V.fogNow, wet = V.weather?.rain || 0;
    if (out && !V.weather.in) { const f = V.scene.fog, k = 1 - Math.min(1, wet); f.near += (HAZE[0] - f.near) * k; f.far += (HAZE[1] - f.far) * k; }
    M.visible = out && !!this.at;
    // (the flat sheet of water under what is not made yet, terrain.js: here the far land and the far sea are there, and it would cover the
    // land past the near ground)
    const sheet = V.terrain?.water?.mesh; if (sheet) sheet.visible = !M.visible;
    if (!out) return;
    this.U.sunDir.value.copy(V.sun.position).sub(V.sun.target.position).normalize();
    this.U.sun.value.copy(V.sun.color).multiplyScalar(V.sun.intensity);
    this.U.hemiC.value.copy(V.hemi.color).multiplyScalar(V.hemi.intensity); this.U.hemiS.value.copy(V.hemi.groundColor).multiplyScalar(V.hemi.intensity);
    this.U.clear.value = CLEAR * (1 - 0.93 * Math.min(1, wet));
    // (after a jump, a coach trip or a game opened far off, what there is is of somewhere else and shows gaps: made anew at once; and at a car's pace, sooner)
    const off = this.at ? Math.hypot(p.x - this.at.x, p.y - this.at.y) : Infinity;
    if (this.job && Math.hypot(p.x - this.job.x, p.y - this.job.y) > LOST) this.job = null;
    if (!this.job && (!this.at || Math.hypot(p.x - this.at.x, p.y - this.at.y) > MOVE || this.at.season !== gen.season)) this.job = { x: p.x, y: p.y, season: gen.season, k: 0, h: new Float32Array(RINGS * SECTORS), P: new Float32Array(RINGS * SECTORS * 3), C: new Float32Array(RINGS * SECTORS * 3), S: new Float32Array(RINGS * SECTORS), O: new Float32Array(RINGS * SECTORS * 2) };
    if (this.job) this.work(gen, off > LOST ? 12 : off > MOVE * 3 ? SLICE_MS * 2.5 : SLICE_MS);
  }
  work(gen, ms) {
    const J = this.job, t0 = performance.now(), n = RINGS * SECTORS, sea = this.c, away = isAway(J.x, J.y);
    while (J.k < n) {
      if (!(J.k & 31) && performance.now() - t0 > ms) return;
      const k = J.k++, r = Math.floor(k / SECTORS), d = R0 * Math.pow(STEP, r), a = ((k % SECTORS) / SECTORS) * Math.PI * 2, x = J.x + Math.sin(a) * d, y = J.y + Math.cos(a) * d;
      // (from each of the two lands, only its own: away.js. Past the ground the other one has, the hills there are beyond, with their woods up to where they stop)
      const own = away === isAway(x, y) && (!away || inNear(x, y)), g = own ? gen.groundAt(x, y) : away ? awayHeight(x, y) : -1, wet = own ? g < 0 : !away, b = wet ? 0 : own ? gen.biomeAt(x, y) : wild(x, y, g), c = wet ? null : farLand(b, lookSeason(J.season, x, y));
      // (a little lower close by, where the world itself is drawn; and the far one under the curve of the Earth)
      J.O[k * 2] = x - Math.floor(J.x / 4096) * 4096; J.O[k * 2 + 1] = y - Math.floor(J.y / 4096) * 4096;   // (small numbers, for the graphics card's noise)
      J.P[k * 3] = x; J.P[k * 3 + 2] = y; J.P[k * 3 + 1] = (wet ? -0.12 : g + (WOODS[b] || 0) * Math.min(1, d / 400)) - (d < 300 ? 1.6 * (1 - d / 300) : 0) - d * d / (2 * EARTH_R);
      if (wet) sea.setRGB(0.028, 0.085, 0.105); else sea.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
      J.C[k * 3] = sea.r; J.C[k * 3 + 1] = sea.g; J.C[k * 3 + 2] = sea.b; J.S[k] = wet ? 1 : 0;
    }
    const G = this.geo.attributes, N = G.normal.array, P = J.P;
    for (let r = 0; r < RINGS; r++) for (let a = 0; a < SECTORS; a++) {
      const k = (r * SECTORS + a) * 3, i = (Math.min(RINGS - 1, r + 1) * SECTORS + a) * 3, o = (Math.max(0, r - 1) * SECTORS + a) * 3, l = (r * SECTORS + (a + 1) % SECTORS) * 3, m = (r * SECTORS + (a + SECTORS - 1) % SECTORS) * 3;
      const ux = P[i] - P[o], uy = P[i + 1] - P[o + 1], uz = P[i + 2] - P[o + 2], vx = P[l] - P[m], vy = P[l + 1] - P[m + 1], vz = P[l + 2] - P[m + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, s = (ny < 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
      N[k] = nx * s; N[k + 1] = ny * s; N[k + 2] = nz * s;
    }
    G.position.array.set(P); G.color.array.set(J.C); G.aSea.array.set(J.S); G.aOrg.array.set(J.O);
    for (const k of ['position', 'normal', 'color', 'aSea', 'aOrg']) G[k].needsUpdate = true;
    this.at = { x: J.x, y: J.y, season: J.season }; this.job = null;
  }
}
