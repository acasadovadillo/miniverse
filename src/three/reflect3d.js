// Reflections (ROADMAP «Reflejos»; ?reflejos=0 or ?q=low: none, as before; settings.js GFX.refl, 0 off on Low, 64 px on
// Medium, 128 px on High). A small cube of what is near the player (the ground and what is built and grown: no grass, people,
// animals, vehicles, water, sky or particles), drawn rarely and one face a frame: when the player has gone more than MOVE m
// from where it was drawn, or the hour (a half-hour step), the rain or snow, or being indoors changes. Where nothing was
// drawn its alpha is 0 and its colour the sky's: the water (terrain.js) mixes it over its painted sky only where something
// is (a house, a tree, the bank's slope), and the shiny materials marked here (glass, metal, the kit's iron and the cars'
// chrome) take it as their reflection in place of the fixed grey ball (engine.js makeEnv), through Three's PMREM, which is
// made again only after each whole cube. Everything is made once and reused; nothing is allocated a frame.
// On High and Ultra, over it, still water and puddles mirror what stands behind them (mirror3d.js, this.mirror).
import * as THREE from 'three';
import { GFX, MIRROR_ON } from '../settings.js';
import { apagada } from '../opciones.js';
import { WET_GLOSS, RAIN } from './terrain.js';
import { Mirror } from './mirror3d.js';

export const REFL_ON = !apagada('reflejos') && new URLSearchParams(location.search).get('q') !== 'low';
// How far the cube sees (m: past it, the sky); how far the player goes before it is drawn again; how strong the near things
// show on the water at most (its painted sky keeps the rest)
const FAR = 70, MOVE = 30, WATER_K = 0.6, GLOSS = 0.42, GLOSS_REFL = 0.28;
// The materials that reflect it (weakly held: a tool's, dropped, goes as before), each with how strongly at full day in
// userData.reflK (as userData.env, which engine.js setEnv dims with the sky); added: how many were ever marked
const MATS = [];
let added = 0;
const OURS = new WeakSet();   // (the ones whose userData.env was set here, to be taken back)
let TOOL_PROTO = null;   // (a metal tool's head, for prewarm: kept, see there)
// Marks a MeshStandardMaterial as shiny (k: its reflection at full day, 0..1). Nothing with the switch off. Returns it
export function reflective(m, k) {
  if (!REFL_ON || !m?.isMeshStandardMaterial || m.userData.env != null || m.userData.reflK != null) return m;
  m.userData.reflK = k;
  MATS.push(new WeakRef(m));
  added++;
  if ((added & 255) === 0) eachMat(NOOP);   // (with the cube off, attach never runs: the dead ones dropped here now and then)
  return m;
}
const NOOP = () => {};
// Each marked material still alive (the dead ones are dropped as it goes)
function eachMat(fn) {
  let n = 0;
  for (let i = 0; i < MATS.length; i++) { const m = MATS[i].deref(); if (m) { MATS[n++] = MATS[i]; fn(m); } }
  MATS.length = n;
}

const SKY = new THREE.Color(), CLR = new THREE.Color(), NO_INFO = {};
export class Reflections {
  constructor(view) {
    this.v = view;
    this.size = 0; this.rt = null; this.cam = null;
    this.face = 6;        // (the next face to draw; 6: none being drawn)
    this.ready = false;   // (a whole cube has been drawn: the materials and the water use it)
    this.busy = false;    // (its programs compiling, out of the frame)
    this.at = new THREE.Vector3(); this.key = -1; this.used = 0;
    this.vis = [];
    this.keep = null;
  }
  // Each frame, before the world is drawn. target: what the camera follows; cave: in a cave (none there)
  update(game, cave, target) {
    if (MIRROR_ON) this.updateMirror(game, cave);
    const size = cave ? 0 : GFX.refl | 0;
    if (size !== this.size) this.resize(size);
    if (!size || this.busy) return;
    if (this.face < 6) {
      this.drawFace(this.face++);
      if (this.face === 6) {
        this.rt.texture.needsPMREMUpdate = true;
        if (!this.ready) { this.ready = true; this.attach(); }
      }
      return;
    }
    // (the marked materials made after it was put on: tools picked up, a car come near)
    if (this.ready && this.used !== added) this.attach();
    const d = game.days, info = d?.info || NO_INFO, hour = d ? d.localHour : 12;
    const key = Math.floor(hour * 2) * 16 + (info.rain | 0) * 4 + (info.snow ? 2 : 0) + (game.indoors ? 1 : 0);
    const dx = target.x - this.at.x, dz = target.z - this.at.z;
    if (key === this.key && this.ready && dx * dx + dz * dz < MOVE * MOVE) return;
    this.key = key;
    this.at.set(target.x, target.y + 1.5, target.z);
    this.cam.position.copy(this.at);
    this.cam.updateMatrixWorld(true);
    this.face = 0;
  }
  // The cube at its size (0: none, and the materials and the water back as before). Each size's cube is made once and kept
  // (a copy of a material made while it was on keeps a live texture); the programs, compiled once
  resize(size) {
    this.detach();
    this.size = size; this.face = 6; this.ready = false; this.key = -1;
    if (!size) { this.rt = this.cam = null; return; }
    const c = (this.cubes ||= {})[size] ||= (() => {
      const rt = new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      const cam = new THREE.CubeCamera(0.3, FAR, rt);
      cam.coordinateSystem = this.v.renderer.coordinateSystem;
      cam.updateCoordinateSystem();
      return { rt, cam };
    })();
    this.rt = c.rt; this.cam = c.cam;
    if (!this.compiled) { this.compiled = true; this.compile(); }
  }
  // What it draws, as it is drawn into a target (no tone curve: other programs than the canvas's), compiled out of the
  // frame where the browser can (KHR_parallel_shader_compile) before the first face: no stall on the Air
  compile() {
    const v = this.v, r = v.renderer, old = r.getRenderTarget();
    if (typeof r.compileAsync !== 'function') return;
    this.busy = true;
    let p;
    try {
      r.setRenderTarget(this.rt, 0);
      // (at most 5 s: should a program never say it is ready, the faces are drawn anyway)
      p = Promise.race([Promise.all(this.roots().map(g => r.compileAsync(g, this.cam.children[0], v.scene))), new Promise(ok => setTimeout(ok, 5000))]);
    } catch (e) { console.warn(e); p = Promise.resolve(); } finally { r.setRenderTarget(old); }
    p.catch(e => console.warn(e)).finally(() => { this.busy = false; });
  }
  roots() { return (this.keep ||= [this.v.terrain.group, this.v.world.group]); }
  // One face: only the ground and the world's group (the grass is on layer 3, which the cube's cameras do not see), cleared
  // to the sky's colour with alpha 0; the shadows as they are (not drawn again), the matrices as the frame left them.
  // Nothing drawn into the cube may read it: the water of a well, a fountain or a trough is in the world's group with the
  // game's pool material (world3d.js placeModel), which samples the cube itself (uReflCube): taken off while a face is
  // drawn (else WebGL's "feedback loop" between the framebuffer and the texture, and that draw dropped). And its PMREM is
  // not made again in the middle of a face (Three r160 would set the cube back as the target at face 0, not this one)
  drawFace(i) {
    const v = this.v, r = v.renderer, scene = v.scene, sm = r.shadowMap, kids = scene.children, vis = this.vis, keep = this.roots();
    const old = r.getRenderTarget(), auto = r.autoClear, smU = sm.needsUpdate, mau = scene.matrixWorldAutoUpdate;
    const U = v.terrain.water.uniforms, tex = this.rt.texture, pm = tex.needsPMREMUpdate, cube = U.uReflCube?.value ?? null;
    SKY.copy(U.sky.value).lerp(U.skyTop.value, 0.5);
    r.getClearColor(CLR);
    const ca = r.getClearAlpha();
    for (let j = 0; j < kids.length; j++) { const o = kids[j]; vis[j] = o.visible; if (!o.isLight && o !== keep[0] && o !== keep[1]) o.visible = false; }
    try {
      sm.needsUpdate = false; scene.matrixWorldAutoUpdate = false;
      tex.needsPMREMUpdate = false;
      if (cube) U.uReflCube.value = null;
      r.setRenderTarget(this.rt, i);
      r.state.buffers.color.setClear(SKY.r, SKY.g, SKY.b, 0);   // (not premultiplied: the colour stays where alpha is 0)
      r.clear(true, true, false);
      r.autoClear = false;
      r.render(scene, this.cam.children[i]);
    } finally {
      for (let j = 0; j < kids.length; j++) kids[j].visible = vis[j];
      r.autoClear = auto; sm.needsUpdate = smU; scene.matrixWorldAutoUpdate = mau;
      tex.needsPMREMUpdate = pm;
      if (cube) U.uReflCube.value = cube;
      r.setRenderTarget(old);
      r.setClearColor(CLR, ca);
    }
  }
  // Put on the marked materials and the water (and the wet ground a little glossier: terrain.js WET_GLOSS)
  attach() {
    const tex = this.rt.texture;
    eachMat(m => {
      if (m.envMap) return;   // (already on, or one with its own reflection: kept)
      m.envMap = tex;
      if (m.userData.env == null) { m.userData.env = m.userData.reflK; OURS.add(m); }
    });
    this.used = added;
    if (!(this.warmed ||= new Set()).has(this.size)) { this.warmed.add(this.size); this.prewarm(tex); }
    const U = this.v.terrain.water.uniforms;
    if (U.uReflCube) { U.uReflCube.value = tex; U.uReflK.value = WATER_K; }
    WET_GLOSS.value = GLOSS_REFL;
    this.v.envNow = -1;   // (engine.js setEnv: every material's strength, again)
  }
  // The first time a material is drawn with the cube it compiles again (its program has the reflection in it), and a tool
  // picked up or a car come near would stall that frame. Once per cube size (the program depends on it), as soon as the cube
  // is ready: every marked material alive (the kit's iron, the cars' paint and glass, the glass's iron, the tools held) and
  // a stand-in for a metal tool's head made later, compiled for the frame (not the cube) out of it, where the browser can.
  // A one-triangle mesh each, let go after; the stand-in's material is kept, so its program stays while no tool is out
  prewarm(tex) {
    const v = this.v, r = v.renderer;
    if (typeof r?.compileAsync !== 'function') return;
    TOOL_PROTO ||= new THREE.MeshStandardMaterial({ color: '#c8d0d8', metalness: 0.65, roughness: 0.32 });
    TOOL_PROTO.envMap = tex;
    const g = new THREE.BufferGeometry(), tmp = new THREE.Group();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
    g.setAttribute('metal', new THREE.Float32BufferAttribute([0, 1, 0], 1));
    const add = m => { if (m.envMap === tex) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; tmp.add(o); } };
    eachMat(add);
    add(TOOL_PROTO);
    const old = r.getRenderTarget();
    let p;
    try { r.setRenderTarget(null); p = r.compileAsync(tmp, v.camera, v.scene); }
    catch (e) { console.warn(e); p = Promise.resolve(); } finally { r.setRenderTarget(old); }
    p.catch(e => console.warn(e)).finally(() => g.dispose());
  }
  detach() {
    const tex = this.rt?.texture;
    if (tex) eachMat(m => { if (m.envMap === tex) { m.envMap = null; if (OURS.has(m)) { delete m.userData.env; OURS.delete(m); } } });
    this.used = 0;
    const U = this.v.terrain.water.uniforms;
    if (U.uReflCube) { U.uReflCube.value = null; U.uReflK.value = 0; }
    WET_GLOSS.value = GLOSS;
    this.v.envNow = -1;
  }
  // The mirror of the water (a fault turns it off until the page is reloaded; the cube goes on)
  updateMirror(game, cave) { if (!this.noMirror) try { (this.mirror ||= new Mirror(this.v)).update(game, cave); } catch (e) { this.dropMirror(e); } }
  // Round the world's pass on the canvas, and once the canvas is done (engine.js draw)
  beforeWorld() { this.mirror?.begin(RAIN.value, this.v.clock.elapsedTime); }
  afterWorld() { this.mirror?.end(); }
  afterFrame(cave) { if (this.mirror) try { this.mirror.draw(cave); } catch (e) { this.dropMirror(e); } }
  dropMirror(e) { console.warn('Mirror:', e); this.noMirror = true; try { this.mirror?.dispose(); } catch { /* nothing left to free */ } this.mirror = null; }
  // The graphics card lost what was drawn on it: drawn again (Three makes its PMREM again after the whole cube)
  restored() { this.key = -1; this.face = 6; this.mirror?.dispose(); }
}
