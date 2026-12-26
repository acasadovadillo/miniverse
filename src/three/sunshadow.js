// The sun's shadows, with what is fixed kept. The shadow map is a single one (the sun light's, the usual one: neither
// the shaders change nor is anything recompiled), but almost everything in it does not move: houses, trees, furniture,
// roofs. Before, it was redone whole every two frames just because people were walking. Now:
// - What is fixed is painted only when needed (the shadow zone moves, the sun turns or the world changes) and copied to
//   a cache of the same size.
// - Every frame, where something moving left its shadow in the previous one, what is fixed is put back (a copy of
//   that rectangle from the cache, colour and depth) and on top, without clearing, only what moves is painted: people,
//   animals, dropped objects, the waterwheel. The depth test does the rest (someone under a roof stays in its
//   shadow). So the shadows of what moves go in every frame, not in one of every two.
// - The shadow zone moves in steps of a map texel (the fixed shadows neither tremble nor swim when walking) and the sun
//   stays still between repaints (otherwise, the cache would not match what is new).
// ?sombras=0 (or =todas) goes back to the old way (the whole map every two frames), to compare (see opciones.js); and if
// the graphics card does not allow copying between targets (no WebGL2), too.
import { SHADOW_LAYER } from './mh/tiers.js';
import * as THREE from 'three';
import { apagada } from '../opciones.js';

const ALL = apagada('sombras');
const HALF_GAP = 1;      // m the zone's size may stray from the wanted one before it is redone
const MOVE = 2;          // m the shadow zone may stay away from where it would want before moving it (the faded edge of
                         // look.js is tied to it: any more, and that edge would jump into view in the background)
const TURN = 0.0018;     // rad (~0.1°) the sun turns, when high, before redoing what is fixed: with the real clock, once every ~25 s
const TURN_MIN = 0.0002; // … and with the sun low, less (see place)
const EVERY = 2;         // frames, at least, between two repaints of what is fixed asked for by the world (stale)
const SAFETY = 20000;    // ms: what is fixed is redone anyway every so often (in case something changed without notice); the notices already
                         // cover what changes, and each extra repaint is a stutter
const MARGIN = 2;        // extra texels around each thing that moves (the smoothing reads the neighbours)
const PERSON_R = 1.3;    // m: the minimum around a person (arms when walking, when crouching, the backpack)
const RIDE_R = 2.8;      // … mounted on a horse or in a boat (with the oars)
const UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), BX = new THREE.Box3(), SP = new THREE.Sphere();
const AX = new THREE.Vector3(), AY = new THREE.Vector3(), AZ = new THREE.Vector3(), V2 = new THREE.Vector3(), BOX = new THREE.Box3(), PM = new THREE.Matrix4();

export class SunShadow {
  constructor(view) {
    this.v = view;
    this.dir = new THREE.Vector3(0, 1, 0);   // the sun's direction what is fixed is painted with (the light goes with it)
    this.center = new THREE.Vector3();
    this.zone = new THREE.Frustum(); this.zoneSet = false;   // the shadow's box at the last repaint of what is fixed
    this.dirSet = false;
    this.staticDirty = true;  // what is fixed must be repainted now
    this.pending = false;     // the world has changed: repaint it as soon as due (see EVERY)
    this.parked = false;      // in caves, the sun is moved away (see place)
    this.skip = false;        // this frame the map is not touched (caves, no sun)
    this.hold = false;        // the bench: this frame without shadows
    this.prev = [];           // rectangles where what moves was painted in the last pass
    this.n = 0; this.lastStatic = -1e9; this.lastStaticT = 0;
    this.cache = null;
    const r = view.renderer;
    this.ok = !ALL && r.capabilities.isWebGL2 && typeof r.getContext().blitFramebuffer === 'function';
    this.checked = false;
    // The figures for F3 and the bench: repaints of what is fixed, calls and rectangles of what moves, over the last half
    // second
    this.stats = { fijos: 0, callsFijo: 0, movil: 0, parches: 0, frames: 0, t: performance.now(), out: null };
    this.nStatic = 0;
    this.wrap();
  }
  // (Three calls shadowMap.render inside renderer.render, with the matrices and the skeletons already up to date: it is
  // wrapped there)
  wrap() {
    const sm = this.v.renderer.shadowMap, orig = sm.render.bind(sm);
    sm.render = (lights, scene, cam) => this.render(lights, scene, cam, orig);
  }
  // The graphics card lost the context and has come back. Three redoes its shadow pass (another shadowMap: it must be
  // wrapped again) and uploads again what it has in memory, but what was painted on the graphics card is lost: the cache
  // of what is fixed is remade from scratch (otherwise, the copy would fail and switch off forever) and what is fixed is
  // repainted now
  restored() {
    const r = this.v.renderer;
    this.wrap();
    this.cache = null; this.prev = []; this.checked = false; this.staticDirty = true; this.zoneSet = false;
    this.ok = !ALL && r.capabilities.isWebGL2 && typeof r.getContext().blitFramebuffer === 'function';
  }

  // The sun's shadow map was let go for one of another size (engine.js shadowSize): what is fixed, painted again into the new
  // one at once (the cache follows its size: ensureCache), and the old patches, in texels of the old size, forgotten
  resized() { this.prev = []; this.staticDirty = true; this.zoneSet = false; }

  // What moves: they go in their own groups, hung from the scene (the rest of the scene is fixed)
  dynRoots() {
    const v = this.v;
    return (this.roots ||= [v.actors.group, v.fx.group, v.arrows.group, v.world.spin, v.viewmodel, v.vehicles3d?.group].filter(Boolean));
  }

  // Something of what is fixed has changed. now: repaint it in this same frame (change of world, of season); if not, as
  // soon as due, at most once every EVERY frames (a door that opens, a tree that shakes when felled).
  // box ([x0, z0, x1, z1] of the world, of what changed): if it is outside the painted shadow zone, it is not needed
  // (the chunks made in the distance while walking; when the zone gets there, everything is repainted anyway)
  stale(now = false, box = null) {
    if (box && this.zoneSet && !this.zone.intersectsBox(BOX.set(V.set(box[0], -40, box[1]), V2.set(box[2], 120, box[3])))) return;
    if (now) this.staticDirty = true; else this.pending = true;
  }

  // Where the shadow zone goes and where the sun comes from, every frame before drawing. target: what the camera looks at;
  // yaw and low: which way and how far the zone moves ahead (with the camera low one sees further); dir: toward the sun (or
  // the moon); half: half the side of the wanted zone, in metres
  place(target, yaw, low, cave, dir, half) {
    const sun = this.v.sun, sc = sun.shadow.camera;
    if (cave) {
      // (in caves the sun does not light: it is moved far away, so no pixel falls in its zone and the shader does not
      // even look at the map, and nothing is painted. Without touching castShadow, which would recompile every material
      // on entering)
      if (!this.parked) {
        sun.target.position.set(1e5, 0, 1e5); sun.position.set(1e5, 50, 1e5);
        sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sun.shadow.updateMatrices(sun);
        this.parked = true;
      }
      this.skip = true;
      return;
    }
    if (this.parked) { this.parked = false; this.staticDirty = true; this.zoneSet = false; }
    // (between sunset and full night there is no sun: the map is not even touched; when the light returns, what is
    // fixed is repainted)
    const off = sun.intensity < 0.02;
    if (this.skip && !off) this.staticDirty = true;
    this.skip = off;
    // (the size, in whole metres, as before, and only when it strays a metre or more from the wanted one: with the
    // camera going up and down over the roofs it does not repaint at every moment, and the zone is never more than a
    // metre short or long. The extremes, 24 and 30, are always reached: on the other side, the rounding leaves half a
    // metre at most)
    const want = Math.round(half);
    if (want !== sc.right && Math.abs(half - sc.right) >= HALF_GAP) {
      Object.assign(sc, { left: -want, right: want, top: want, bottom: -want }); sc.updateProjectionMatrix(); this.staticDirty = true;
    }
    // (the sun turns only when it has moved enough. The tip of the shadow of something of height H runs H·turn/sin²(the
    // sun's altitude): with the sun low, the same turn would take it half a metre in one jump. So the jump stays at a few
    // centimetres at any hour; at dawn and dusk what is fixed is repainted every few seconds)
    const el = Math.max(0.12, dir.y), turn = Math.max(TURN_MIN, TURN * Math.min(1, (el / 0.5) ** 2));
    if (!this.dirSet || this.dir.angleTo(dir) > turn) { this.dir.copy(dir); this.dirSet = true; this.staticDirty = true; }
    const ahead = 12 * low, wx = target.x - Math.sin(yaw) * ahead, wz = target.z - Math.cos(yaw) * ahead;
    // (at the height of what is looked at: at the top of a mountain, what is there also fits in the zone's depth)
    if (this.staticDirty || Math.hypot(wx - this.center.x, target.y - this.center.y, wz - this.center.z) > MOVE) {
      this.snapTexel(V.set(wx, target.y, wz), 2 * sc.right / sun.shadow.mapSize.x);
      this.staticDirty = true;
    }
    // (the light only moves when what is fixed is repainted: in between, the matrix of the moving pass must be the same)
    sun.target.position.copy(this.center);
    sun.position.copy(this.center).addScaledVector(this.dir, 50);
  }
  // The zone's centre, aligned to the map's texels: with the same axes as the shadow camera (Camera.lookAt
  // with the sun behind), what falls across the width and height of the map is rounded; what goes toward the sun does
  // not matter
  snapTexel(c, texel) {
    AZ.copy(this.dir);
    AX.crossVectors(UP, AZ);
    if (AX.lengthSq() < 1e-8) AX.set(1, 0, 0);
    AX.normalize(); AY.crossVectors(AZ, AX);
    const x = Math.round(c.dot(AX) / texel) * texel, y = Math.round(c.dot(AY) / texel) * texel, z = c.dot(AZ);
    this.center.copy(AX).multiplyScalar(x).addScaledVector(AY, y).addScaledVector(AZ, z);
  }

  // The shadow pass (instead of Three's, which is called from here)
  render(lights, scene, cam, orig) {
    const v = this.v, r = v.renderer, sm = r.shadowMap, sun = v.sun;
    // (another scene, like the impostors' baking: to Three's, as is)
    if (scene !== v.scene || !lights.includes(sun)) return orig(lights, scene, cam);
    const draw = () => { cam.layers.enable(SHADOW_LAYER); try { orig([sun], scene, cam); } finally { cam.layers.disable(SHADOW_LAYER); } };   // (the near people's stand-ins, mh/tiers.js: in this pass alone)
    if (!sm.needsUpdate) return;   // (draw()'s second and third pass, the outline of what is aimed at)
    const hold = this.hold;
    this.hold = false;
    if (!sm.enabled) { this.staticDirty = true; return; }   // (on switching them on again, what is fixed is repainted)
    const now = performance.now();
    if (this.skip || hold) { sm.needsUpdate = false; if (this.skip) this.rest(now); return; }
    this.n++;
    if (this.pending && this.n - this.lastStatic >= EVERY) this.staticDirty = true;
    if (now - this.lastStaticT > SAFETY) this.staticDirty = true;
    // As before: the whole map, every two frames or when what is fixed must be repainted
    if (!this.ok) {
      if (this.staticDirty || this.n % 2 === 0) { this.count(draw, 'callsFijo'); this.done(now); }
      sm.needsUpdate = false;
      return;
    }
    const dyn = this.dynRoots();
    let ok = true;
    if (this.staticDirty || !sun.shadow.map || !this.cache) {
      // What is fixed: everything in the scene except what moves, to the map, and from there to the cache
      for (const g of dyn) { g.userData.shWas = g.visible; g.visible = false; }
      try { this.count(draw, 'callsFijo'); }
      finally { for (const g of dyn) g.visible = g.userData.shWas; }
      // (what the painting spans: what changes outside does not force a repaint; see stale)
      const sc = sun.shadow.camera;
      this.zone.setFromProjectionMatrix(PM.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse)); this.zoneSet = true;
      this.ensureCache();
      ok = this.blit(sun.shadow.map, this.cache, null);
      this.done(now);
      this.prev = [];
    } else if (this.prev.length) ok = this.blit(this.cache, sun.shadow.map, this.prev);   // (where what moves was, what is fixed again)
    // (if the graphics card does not allow copying, it goes back to the old way forever, and in this frame everything
    // is painted)
    if (!ok) {
      console.warn('Sombras: no se puede copiar el mapa de sombras; se rehace entero, como antes');
      this.ok = false; this.cache?.dispose(); this.cache = null; this.prev = [];
      sm.needsUpdate = true; draw();
      return;
    }
    // What moves, on top, without clearing (inside its pass, Three clears the target: that clearing is taken away for a
    // moment)
    sun.shadow.updateMatrices(sun);
    const cur = this.rects();
    if (cur.length) {
      const stat = [];
      for (const o of scene.children) if (o.visible && !o.isLight && !dyn.includes(o)) { o.visible = false; stat.push(o); }
      const clear = r.clear;
      r.clear = () => {};
      sm.needsUpdate = true;
      try { this.count(draw, 'movil'); }
      finally { r.clear = clear; for (const o of stat) o.visible = true; }
      this.stats.parches += cur.length;
    }
    this.prev = cur;
    sm.needsUpdate = false;
    this.tally(now);
  }
  done(now) { this.staticDirty = false; this.pending = false; this.lastStatic = this.n; this.lastStaticT = now; this.nStatic++; this.stats.fijos++; }
  count(f, k) { const info = this.v.renderer.info.render, c0 = info.calls; f(); this.stats[k] += info.calls - c0; }
  // Without sun there are no figures: the earlier ones are forgotten (F3 does not show those from outside) and counting
  // starts afresh on returning
  rest(now) { const s = this.stats; s.out = null; s.fijos = s.movil = s.parches = s.frames = s.callsFijo = 0; s.t = now; }
  // Every half second, the figures per second and per frame
  tally(now) {
    const s = this.stats;
    s.frames++;
    if (now - s.t < 500) return;
    const sec = (now - s.t) / 1000;
    s.out = { fijosPorSegundo: s.fijos / sec, llamadasFijo: s.fijos ? s.callsFijo / s.fijos : 0, llamadasMovil: s.movil / s.frames, parches: s.parches / s.frames };
    s.fijos = s.movil = s.parches = s.frames = 0; s.callsFijo = 0; s.t = now;
  }
  // The cache: of the same size and format as the map (copying colour and depth between the two requires that they
  // match)
  ensureCache() {
    const m = this.v.sun.shadow.map, r = this.v.renderer;
    if (this.cache && this.cache.width === m.width && this.cache.height === m.height) return;
    this.cache?.dispose();
    this.cache = new THREE.WebGLRenderTarget(m.width, m.height, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    // (so Three creates its framebuffer now: r160 has no initRenderTarget)
    const cur = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
    r.setRenderTarget(this.cache); r.setRenderTarget(cur, face, mip);
  }
  // Copies rectangles (in texels; null, all) from one target to another: colour (the packed depth the
  // shader reads) and depth (against which what moves is tested). false if the graphics card does not allow it
  blit(from, to, rects) {
    const r = this.v.renderer, gl = r.getContext(), st = r.state, P = r.properties;
    const fa = P.get(from).__webglFramebuffer, fb = P.get(to).__webglFramebuffer;
    if (!fa || !fb) return false;
    const cur = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
    if (!this.checked) for (let i = 0; i < 16 && gl.getError() !== gl.NO_ERROR; i++);
    // (the copy is affected by the scissor's clipping; the masks are left open in case the driver applies them)
    st.setScissorTest(false); st.buffers.color.setMask(true); st.buffers.depth.setMask(true);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, fa); st.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb);
    const bits = gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT;
    if (!rects) gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, bits, gl.NEAREST);
    else for (const q of rects) gl.blitFramebuffer(q[0], q[1], q[2], q[3], q[0], q[1], q[2], q[3], bits, gl.NEAREST);
    st.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    r.setRenderTarget(cur, face, mip);
    // (the first time the graphics card is asked whether it went well; afterwards not, since waiting for the answer
    // slows down. Before copying the error queue is emptied, which keeps those of any earlier call: an unrelated one
    // does not switch off the cache)
    if (!this.checked) { this.checked = true; const e = gl.getError(); if (e) { console.warn('Sombras: error al copiar', e); return false; } }
    return true;
  }

  // The rectangles (in map texels) of everything that moves and casts shadow in this frame
  rects() {
    const v = this.v, out = [];
    for (const m of v.actors.models.values()) {
      if (!m.root.visible || m.kind === 'none' || !m.root.parent) continue;
      const p = m.root.position, P = m.person;
      if (P) {
        const lying = Math.abs(m.root.rotation.x) > 0.5, h = P.height || 1.7;
        if (lying) this.sphere(out, p.x, p.y + 0.3, p.z, h + 0.4);
        else this.sphere(out, p.x, p.y + P.root.position.y + h * 0.5, p.z, Math.max(PERSON_R * Math.min(1, h / 1.6), h * 0.6 + 0.45));
        if (m.horse?.visible) this.sphere(out, p.x, p.y + 1, p.z, RIDE_R);
        if (m.boat?.visible) this.sphere(out, p.x, p.y + 0.4, p.z, RIDE_R);
        // (what they hold, as it is now: an axe raised, a rod)
        if (m.hand?.children.length) this.box(out, m.hand);
      } else if (m.kind === 'baby') this.sphere(out, p.x, p.y + 0.2, p.z, 0.8);
      else {
        // (animals and monsters: their box once, without scale, as a sphere around their root; it turns with them)
        const s = m.root.scale.x || 1;
        if (!m.shS) {
          BX.setFromObject(m.root);
          if (BX.isEmpty()) continue;
          BX.getBoundingSphere(SP);
          m.shS = [(SP.center.y - p.y) / s, (Math.hypot(SP.center.x - p.x, SP.center.z - p.z) + SP.radius) / s + 0.4];
        }
        this.sphere(out, p.x, p.y + m.shS[0] * s, p.z, m.shS[1] * s);
      }
    }
    // The dropped objects and the preview of what is being placed (their box, each time: there are few)
    for (const o of v.fx.group.children) {
      if (!o.visible) continue;
      let cast = o.userData.shCast;
      if (cast === undefined) { cast = false; o.traverse(q => { if (q.castShadow && q.isMesh) cast = true; }); o.userData.shCast = cast; }
      if (cast) this.box(out, o);
    }
    // What turns in the models (the waterwheel's wheel) and the doors while they open: their sphere, once, around
    // their axis (the hinge)
    for (const o of v.world.spin?.children || []) {
      if (!o.visible) continue;
      if (!o.userData.shS) { BX.setFromObject(o); BX.getBoundingSphere(SP); o.userData.shS = SP.radius + SP.center.distanceTo(o.position) + 0.2; }
      this.sphere(out, o.position.x, o.position.y, o.position.z, o.userData.shS);
    }
    return out;
  }
  box(out, o) {
    BX.setFromObject(o);
    if (BX.isEmpty()) return;
    BX.getBoundingSphere(SP);
    this.sphere(out, SP.center.x, SP.center.y, SP.center.z, SP.radius);
  }
  // A world sphere, on the map: the projection is orthographic, so it is a circle of the same radius
  sphere(out, x, y, z, rad) {
    const sh = this.v.sun.shadow, sc = sh.camera, W = sh.mapSize.x, H = sh.mapSize.y;
    V.set(x, y, z).applyMatrix4(sc.matrixWorldInverse);
    const kx = W / (sc.right - sc.left), ky = H / (sc.top - sc.bottom);
    const px = (V.x - sc.left) * kx, py = (V.y - sc.bottom) * ky, rx = rad * kx + MARGIN, ry = rad * ky + MARGIN;
    const x0 = Math.max(0, Math.floor(px - rx)), y0 = Math.max(0, Math.floor(py - ry)), x1 = Math.min(W, Math.ceil(px + rx)), y1 = Math.min(H, Math.ceil(py + ry));
    if (x1 > x0 && y1 > y0) out.push([x0, y0, x1, y1]);
  }
  // For F3
  text() {
    const o = this.stats.out;
    if (!this.ok) return `sombras: todo el mapa cada dos fotogramas${ALL ? ' (?sombras=0)' : ' (sin copia entre destinos)'}`;
    if (this.skip) return 'sombras: sin sol (el mapa no se toca)';
    if (!o) return 'sombras: aún sin cifras';
    const f = x => x.toFixed(1).replace('.', ',');
    return `sombras: fijo ${f(o.fijosPorSegundo)}/s (${Math.round(o.llamadasFijo)} llamadas) · móvil ${f(o.llamadasMovil)} llamadas · ${f(o.parches)} parches`;
  }
}
