// The mirror of still water and puddles (ROADMAP «Reflejos»; the same switch and row as the cube of reflect3d.js: ?reflejos=0,
// ?q=low, Low, Medium and phones have none; settings.js GFX.mirror, 1 on High, 2 on Ultra). What stands behind the water, the
// houses, the trees and the people, drawn again from under its level into a small target every other frame:
//   - the camera reflected in the plane of the water (a proper turn, not an inside-out one: the image comes out swapped left to
//     right and the matrix it is read with, uMirM, puts it back), its near plane laid on that plane, so nothing under the water
//     is in it; only to FAR m, the haze drawn in to it so nothing pops; no grass, sky, water, particles nor marks
//   - one plane at a time, the one most seen: the lakes' and the sea's (WATER_Y), a dell's pond or, with puddles about, the
//     ground's where the nearest one lies. Looked for every LOOK frames with a few rays from the camera; none seen, none drawn
//   - the water (terrain.js) and the puddles read it where their surface is at that plane (faded out over a hand's breadth), along the
//     ray their waves reflect, so these bend it, over the painted sky, which stays where nothing stood (alpha 0); the cube's
//     picture, seen from elsewhere, gives way to it
// The target says it is a headset's (isXRRenderTarget): Three draws into it with the same programs as on the canvas, tone curve
// and sRGB included (r160: WebGLPrograms.getParameters, setProgram), so nothing compiles again, nor does each material change
// program twice a frame. What is read is then already as on the screen, and it is mixed in after the tone curve (MIRROR_MIX).
// With the frames too slow it draws half as often, then not at all, and tries again later (pace). Nothing is made a frame.
import * as THREE from 'three';
import { GFX, MIRROR_PACE } from '../settings.js';
import { WATER_Y } from '../world/planet.js';
import { contactOn } from './contact3d.js';
import { peopleOn } from './peoplelight.js';
import { waterY } from '../world/rivers.js';

// What each level is: the part of the canvas's side, how far it sees (m), and how many frames from one to the next
const LEVELS = [null, { down: 4, far: 85, every: 2 }, { down: 2, far: 120, every: 2 }];
const SAMPLES = 4;            // (the hair's and the far trees' cut edges are made by the MSAA, as on the canvas)
const MARGIN = 1.1;           // (a little wider than the view: it is read a frame or two later, and bent by the waves)
const MAX_PX = 1280;          // (its width at most)
const LOOK = 8, HOLD = 1.5;   // frames between looks; s it is kept after the last water seen
const COLS = 8, ROWS = 6;     // (the rays of a look)
const FADE_S = 0.35;          // s to fade in or out, or before it changes plane
const SAME = 0.06;            // m between planes taken as the same one
const IDLE = 60;              // s with nothing to mirror before its target is let go
const PUDDLE_MIN = 0.03;      // (the puddles' level under which there is nothing to see)
// The pace: under SLOW of the wanted frame rate for SLOW_S s, a step down; over FAST of it for FAST_S s and the wait over, a step
// up; the wait starts at WAIT s and doubles with each step down, to WAIT_MAX
const SLOW = 0.7, SLOW_S = 2, FAST = 0.9, FAST_S = 8, WAIT = 45, WAIT_MAX = 720;

// Read by the water's, the ground's and the gravel floors' shaders (shared objects). k: x how strong (0: not read), y the
// plane's level, z the rain now, w the time; hor, top: the sky's colours, for the puddles
export const MIRROR = { map: { value: null }, m: { value: new THREE.Matrix4() }, k: { value: new THREE.Vector4(0, 0, 0, 0) }, hor: { value: new THREE.Color() }, top: { value: new THREE.Color() } };
export function mirrorUniforms(u) { u.uMir = MIRROR.map; u.uMirM = MIRROR.m; u.uMirK = MIRROR.k; u.uMirHor = MIRROR.hor; u.uMirTop = MIRROR.top; }
// mirHere: how much the mirror is good at p (the world), far m off. mirAt: what is reflected at p along R, as the screen shows
// it (after the tone curve), and in a how much of it there is; d: how far along the ray the picture is taken to be (what the
// waves bend grows with it)
export const MIRROR_PARS = `uniform sampler2D uMir;
uniform highp mat4 uMirM;
uniform highp vec4 uMirK;
uniform vec3 uMirHor;
uniform vec3 uMirTop;
float mirHere(vec3 p, float far) { return uMirK.x * (1.0 - smoothstep(0.08, 0.3, abs(p.y - uMirK.y))) * (1.0 - smoothstep(60.0, 120.0, far)); }
vec4 mirAt(vec3 p, vec3 R, float d) {
  highp vec4 q = uMirM * vec4(p + R * d, 1.0);
  if (q.w <= 0.01) return vec4(0.0);
  vec2 uv = q.xy / q.w, e = smoothstep(vec2(0.0), vec2(0.03), uv) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - uv);
  vec4 c = textureLod(uMir, clamp(uv, 0.0, 1.0), 0.0);
  return vec4(c.rgb, clamp(c.a, 0.0, 1.0) * e.x * e.y);
}
`;
// After the tone curve (in place of <colorspace_fragment>): what is reflected (mirC, its a how much) added to the light of what
// stays, squared and rooted (near enough sRGB there and back)
export const MIRROR_MIX = `#include <colorspace_fragment>
        if (mirC.a > 0.0) gl_FragColor.rgb = sqrt(gl_FragColor.rgb * gl_FragColor.rgb + mirC.rgb * mirC.rgb * mirC.a);`;
// A puddle (pudK of it here, at P3): the sky and what stands behind it by Fresnel, broken by the drops while it rains. It
// needs gNoise (terrain.js NOISE), which the puddles have already
export const PUDDLE_MIRROR = P3 => `vec4 mirC = vec4(0.0);
        if (pudK > 0.01 && uMirK.x > 0.0) {
          vec3 pmV = cameraPosition - ${P3};
          float pmD = length(pmV);
          pmV /= pmD;
          vec2 pmS = (vec2(gNoise(${P3}.xz * 7.0 + uMirK.w * 1.7), gNoise(${P3}.zx * 7.0 + 9.1 - uMirK.w * 1.9)) - 0.5) * (0.015 + 0.16 * uMirK.z) * (1.0 - smoothstep(15.0, 45.0, pmD));
          vec3 pmR = reflect(-pmV, normalize(vec3(pmS.x, 1.0, pmS.y)));
          pmR.y = max(pmR.y, 0.02);
          float pmF = (0.04 + 0.96 * pow(1.0 - clamp(pmV.y, 0.0, 1.0), 5.0)) * pudK * uMirK.x * (1.0 - smoothstep(60.0, 120.0, pmD));
          vec4 pmC = mirAt(${P3}, pmR, 3.0);
          pmC.a *= mirHere(${P3}, pmD) / uMirK.x;
          outgoingLight = outgoingLight * (1.0 - pmF) + mix(uMirHor, uMirTop, pow(pmR.y, 0.55)) * pmF * (1.0 - pmC.a);
          mirC = vec4(pmC.rgb, pmC.a * pmF);
        }
        #include <opaque_fragment>`;

const SIZE = new THREE.Vector2(), CLR = new THREE.Color(), POS = new THREE.Vector3(), PLANE = new THREE.Plane(), CLIP = new THREE.Vector4(), Q = new THREE.Vector4();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
// The haze's colour while it is drawn: the one on the screen, whatever colour space Three asks it in (for a target, r160 asks
// for the linear one, and these programs write the screen's)
const FOG = new THREE.Color();
FOG.getRGB = out => { out.r = FOG.r; out.g = FOG.g; out.b = FOG.b; return out; };

// The camera reflected in the plane y = level: from cam into out (its matrices written by hand: matrixWorldAutoUpdate off), seeing
// to far m and nothing under level, and the matrix that reads its picture from a point of the world into read
export function mirrorCamera(cam, level, far, out, read) {
  const e = cam.matrixWorld.elements, P = out.projectionMatrix;
  // (reflected, right × −1 so that it stays a turn)
  X.set(-e[0], e[1], -e[2]); Y.set(e[4], -e[5], e[6]); Z.set(e[8], -e[9], e[10]);
  out.matrixWorld.makeBasis(X, Y, Z).setPosition(e[12], 2 * level - e[13], e[14]);
  out.matrixWorldInverse.copy(out.matrixWorld).invert();
  out.matrixWorld.decompose(out.position, out.quaternion, out.scale);
  P.copy(cam.projectionMatrix);
  const p = P.elements, n = cam.near;
  p[0] /= MARGIN; p[5] /= MARGIN; p[8] = -p[8];
  p[10] = -(far + n) / (far - n); p[14] = -2 * far * n / (far - n);
  out.near = n; out.far = far;
  // (the near plane laid on the water: Lengyel's oblique one)
  PLANE.setFromNormalAndCoplanarPoint(UP, POS.set(e[12], level + 0.01, e[14])).applyMatrix4(out.matrixWorldInverse);
  CLIP.set(PLANE.normal.x, PLANE.normal.y, PLANE.normal.z, PLANE.constant);
  Q.set((Math.sign(CLIP.x) + p[8]) / p[0], (Math.sign(CLIP.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
  CLIP.multiplyScalar(2 / CLIP.dot(Q));
  p[2] = CLIP.x; p[6] = CLIP.y; p[10] = CLIP.z + 1; p[14] = CLIP.w;
  out.projectionMatrixInverse.copy(P).invert();
  read.copy(BIAS).multiply(P).multiply(out.matrixWorldInverse);
}

export class Mirror {
  constructor(view) {
    this.v = view;
    this.rt = null; this.w = this.h = 0;
    this.cam = new THREE.PerspectiveCamera(50, 1, 0.3, 100);
    this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false;
    // (as the game's camera, without the people's shadow stand-ins, layer 1, nor the grass, 3)
    this.cam.layers.enableAll(); this.cam.layers.disable(1); this.cam.layers.disable(3);
    this.level = 0;          // (the plane drawn)
    this.want = null;        // (the one to draw: null, none seen)
    this.k = 0;              // (how much of it shows now, 0..1)
    this.idle = 0;           // (s with nothing to mirror)
    this.drawn = false;      // (there is a picture of this plane)
    this.seenAt = -1e9; this.n = 0; this.jit = 0;
    this.pass = new THREE.Matrix4();
    this.vis = []; this.roots = []; this.ponds = [];
    // (the pace: step 0 as made, 1 half as often, 2 none)
    this.step = 0; this.last = 0; this.avg = 0; this.slow = 0; this.fast = 0; this.wait = 0; this.wait0 = WAIT;
    this.best = { water: 0, pond: 0, puddle: 0, pondY: 0, puddleY: 0, puddleT: 0 };
  }
  // Each frame, before the world is drawn
  update(game, cave) {
    const v = this.v, q = LEVELS[GFX.mirror | 0], now = performance.now(), gap = this.last ? now - this.last : 0;
    this.last = now;
    if (!q) { if (this.rt) this.dispose(); this.k = 0; this.step = 0; MIRROR_PACE.step = 0; return; }
    this.pace(gap);
    const out = cave || v.under || v.uwK > 0 || !game.world || v.shown !== game.world;   // (none at once; else it fades out)
    if (out || this.step > 1 || (game.indoors && !game.underGlass)) { this.want = null; this.seenAt = -1e9; }
    else if (this.n++ % LOOK === 0) {
      const y = this.look(game, q.far);
      if (y !== null) { this.want = y; this.seenAt = now; }
      else if (now - this.seenAt > HOLD * 1000) this.want = null;
    }
    // (another plane: this one faded out first; a pond's level that moves a little, followed)
    const same = this.want !== null && Math.abs(this.want - this.level) < SAME, cy = v.camera.position.y;
    if (same) this.level = this.want;
    else if (this.want !== null && this.k <= 0) { this.level = this.want; this.drawn = false; }
    const on = this.want !== null && Math.abs(this.want - this.level) < SAME && this.drawn && cy > this.level + 0.08, d = Math.min(gap, 100) / 1000 / FADE_S;
    this.k = out || cy <= this.level + 0.08 ? 0 : on ? Math.min(1, this.k + d) : Math.max(0, this.k - d);
    if (!this.k) this.drawn = false;
    // (no water for a good while: its memory back)
    this.idle = this.k || this.want !== null ? 0 : this.idle + Math.min(gap, 1000) / 1000;
    if (this.rt && this.idle > IDLE) this.dispose();
    const U = v.terrain.water.uniforms;
    MIRROR.hor.value.copy(U.sky.value); MIRROR.top.value.copy(U.skyTop.value);
  }
  // What the frames' rate allows (gap: ms since the last one; the long ones, a tab in the background or loading, not counted)
  pace(gap) {
    if (!(gap > 0) || gap > 250) { this.slow = this.fast = 0; return; }
    const s = gap / 1000, most = GFX.frameMs || 1000 / 60;
    this.avg = this.avg ? this.avg + (gap - this.avg) * Math.min(1, s * 2) : gap;
    this.wait = Math.max(0, this.wait - s);
    // (slow counts only while it draws: else it is not its doing)
    const busy = this.want !== null && this.step < 2;
    this.slow = busy && this.avg > most / SLOW ? this.slow + s : 0;
    this.fast = this.avg < most / FAST ? this.fast + s : 0;
    if (this.slow > SLOW_S) { this.step++; this.slow = this.fast = 0; this.wait = this.wait0; this.wait0 = Math.min(WAIT_MAX, this.wait0 * 2); }
    else if (this.step && !this.wait && this.fast > FAST_S) { this.step--; this.fast = 0; }
    MIRROR_PACE.step = this.step; MIRROR_PACE.wait = this.wait; MIRROR_PACE.fps = Math.round(SLOW * 1000 / most);   // (for Settings › Reflections: it says when it is left out, and under what rate)
  }
  // The level of the water most seen, by a grid of rays from the camera (moved a little each time, so that a small pond does not
  // slip through), the near and the grazing ones counting more (straight down, water mirrors next to nothing); null: none
  look(game, far) {
    const v = this.v, cam = v.camera, e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, T = v.terrain, B = this.best, wy = waterY(v.cam.target.x, v.cam.target.z), Pz = game.puddles;
    const cx = e[12], cy = e[13], cz = e[14], ponds = this.ponds;
    // (the dells' ponds, of water and not of ice: half the side of the square each lies in is in its dell's R)
    ponds.length = 0;
    if (v.ponds?.group.visible) for (const [d, m] of v.ponds.sheets) if (m.material === T.water.pool) { m.userData.mirR = d.R * 1.5; ponds.push(m); }
    const tgt = v.cam.target, wet = Pz && !Pz.off && Pz.P > PUDDLE_MIN && !Pz.snowy, gy = wet ? T.heightAt(tgt.x, tgt.z) : 0;
    B.water = B.pond = B.puddle = 0; B.puddleT = Infinity;
    const j = (this.jit = (this.jit + 0.618034) % 1), j2 = (j * 7.13) % 1;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const u = ((c + j) / COLS * 2 - 1) / p[0], w = ((r + j2) / ROWS * 1.7 - 1) / p[5];
      let dx = e[0] * u + e[4] * w - e[8], dy = e[1] * u + e[5] * w - e[9], dz = e[2] * u + e[6] * w - e[10];
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz);
      dx /= l; dy /= l; dz /= l;
      if (dy > -0.008) continue;
      const g = (1 + dy) ** 3;
      let t = (wy - cy) / dy;
      if (t > 0 && t < far && T.heightAt(cx + dx * t, cz + dz * t) < wy - 0.02) B.water += g / (t + 3);
      for (let i = 0; i < ponds.length; i++) {
        const m = ponds[i], y = m.position.y, R = m.userData.mirR;
        t = (y - cy) / dy;
        if (!(t > 0 && t < far)) continue;
        const x = cx + dx * t, z = cz + dz * t;
        if (Math.abs(x - m.position.x) < R && Math.abs(z - m.position.z) < R && T.heightAt(x, z) < y - 0.02) { B.pond += g / (t + 3); B.pondY = y; }
      }
      if (!wet) continue;
      t = (gy - cy) / dy;
      if (!(t > 0 && t < 40)) continue;
      const x = cx + dx * t, z = cz + dz * t;
      if (!Pz.puddleAt(x, z)) continue;
      const h = T.heightAt(x, z);
      if (Math.abs(h - gy) > 0.6 || h < wy + 0.08) continue;
      B.puddle += 0.6 * g / (t + 3);
      if (t < B.puddleT) { B.puddleT = t; B.puddleY = h; }
    }
    // (the plane in use stays unless another is clearly better)
    let best = 0.002, y = null;
    const L = this.level, on = this.k > 0;
    for (let i = 0; i < 3; i++) {
      const s = i === 0 ? B.water : i === 1 ? B.pond : B.puddle, ly = i === 0 ? wy : i === 1 ? B.pondY : B.puddleY;
      if (!s) continue;
      const near = on && Math.abs(ly - L) < (i === 2 ? 0.12 : SAME), sc = near ? s * 1.6 : s;
      if (sc > best) { best = sc; y = near && i === 2 ? L : ly; }
    }
    return y;
  }
  // Round the drawing of the world on the canvas (engine.js draw): read only there, never while it is drawn itself nor by anything
  // else drawn with the same materials
  begin(rain, time) {
    const on = this.k > 0 && this.rt;
    MIRROR.map.value = on ? this.rt.texture : null;
    MIRROR.k.value.set(on ? this.k * 0.95 : 0, this.level, rain, time % 1000);
  }
  end() { MIRROR.map.value = null; MIRROR.k.value.x = 0; }
  // After the canvas is done, every other frame, with what the frame has just left in its place (matrices and shadows): for the next
  draw(cave) {
    const q = LEVELS[GFX.mirror | 0], v = this.v;
    if (!q || cave || this.want === null || this.step > 1 || this.level !== this.want || document.hidden || v.camera.position.y <= this.level + 0.08) return;
    if (this.drawn && v.drawn % (q.every << this.step)) return;
    const r = v.renderer;
    if (r.getRenderTarget() !== null) return;
    this.fit(q.down);
    const scene = v.scene, fog = scene.fog, fogC = fog.color, fn = fog.near, ff = fog.far, kids = scene.children, vis = this.vis, keep = this.list();
    const sm = r.shadowMap, smU = sm.needsUpdate, auto = r.autoClear, mau = scene.matrixWorldAutoUpdate, WU = v.terrain.water.uniforms, cube = WU.uReflCube?.value ?? null, cubeK = cube ? WU.uReflK.value : 0, ca = r.getClearAlpha();
    r.getClearColor(CLR);
    mirrorCamera(v.camera, this.level, q.far, this.cam, MIRROR.m.value);
    THREE.Color.prototype.getRGB.call(fogC, FOG, r.outputColorSpace);
    for (let i = 0; i < kids.length; i++) { const o = kids[i]; vis[i] = o.visible; if (o.visible && !o.isLight && !keep.includes(o)) o.visible = false; }
    try {
      sm.needsUpdate = false; scene.matrixWorldAutoUpdate = false;
      // (a well's or a fountain's water reads the cube, and the cube is made again while it is drawn: not here)
      if (cube) { WU.uReflCube.value = null; WU.uReflK.value = 0; }
      fog.color = FOG; fog.far = Math.min(ff, q.far); fog.near = Math.min(fn, fog.far * 0.55);
      contactOn(true); peopleOn(true);
      r.setRenderTarget(this.rt);
      r.state.buffers.color.setClear(FOG.r, FOG.g, FOG.b, 0);   // (the haze's colour where nothing is, with alpha 0: no dark edges)
      r.clear(true, true, true);
      r.autoClear = false;
      r.render(scene, this.cam);
      this.drawn = true;
    } finally {
      contactOn(false); peopleOn(false);
      fog.color = fogC; fog.near = fn; fog.far = ff;
      for (let i = 0; i < kids.length; i++) kids[i].visible = vis[i];
      if (cube) { WU.uReflCube.value = cube; WU.uReflK.value = cubeK; }
      r.autoClear = auto; sm.needsUpdate = smU; scene.matrixWorldAutoUpdate = mau;
      r.setRenderTarget(null);
      r.setClearColor(CLR, ca);
    }
  }
  // What is reflected, of the scene's children (the ground, the built and the grown, who and what moves, and the lamps' halos)
  list() {
    const v = this.v, L = this.roots;
    L.length = 0;
    L.push(v.terrain.group, v.world.group, v.world.spin, v.actors.group, v.vehicles3d?.group, v.visitors3d?.group, v.fauna3d?.group, v.trades3d?.group,
      v.routine3d?.group, v.business3d?.group, v.festive3d?.group, v.fair3d?.group, v.inn3d?.group, v.landmarks?.group, v.wrecks?.group, v.glow?.group);
    return L;
  }
  // The target, a part of the canvas (made when it is first drawn, its size followed)
  fit(down) {
    const r = this.v.renderer;
    r.getDrawingBufferSize(SIZE);
    const f = Math.min(1 / down, MAX_PX / Math.max(1, SIZE.x)), w = Math.max(16, Math.round(SIZE.x * f)), h = Math.max(16, Math.round(SIZE.y * f));
    if (!this.rt) {
      // (stencil only for its 24-bit depth: alone, r160 may give 16, too few with the near plane laid over)
      this.rt = new THREE.WebGLRenderTarget(w, h, { samples: SAMPLES, depthBuffer: true, stencilBuffer: true, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: r.outputColorSpace });
      this.rt.texture.internalFormat = 'RGBA8';   // (as written: the programs have made the sRGB already)
      this.rt.isXRRenderTarget = true;            // (the canvas's own programs: see the top)
    } else if (w !== this.w || h !== this.h) this.rt.setSize(w, h);
    this.w = w; this.h = h;
  }
  // (the graphics card lost it, or it is switched off)
  dispose() {
    this.end();
    this.rt?.dispose(); this.rt = null;
    this.k = 0; this.drawn = false; this.want = null; this.seenAt = -1e9;
  }
  // For the console: pueblo.view3d.refl.mirror.state()
  state() { return { level: GFX.mirror | 0, plane: this.want === null ? null : +this.want.toFixed(2), k: +this.k.toFixed(2), size: this.rt ? [this.w, this.h] : null, step: this.step, ms: +this.avg.toFixed(1) }; }
}
