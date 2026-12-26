// Dialogue portraits: the 3D face of whoever speaks (the same person as in the game, with their hairstyle,
// their eyes, their beard…), in three-quarter view, with the shoulders and a studio light. A single renderer for
// all; each portrait is painted the first time it is needed and is kept.
import * as THREE from 'three';
import { RealPerson } from './realperson.js';
import { TONE_MAPPING, CURVA, renderUngraded } from './look.js';
import { STUDIO } from './preview.js';
import { mhData, mhFailed } from './mh/ingame.js';
import { texturesReady } from './mh/person.js';
import { hairTextureReady } from './mh/hair.js';
import { mhOfLook } from './mh/folk.js';

export const PORTRAIT_SIZE = 192;
const FOV = 24;
const cache = new Map();
let R = null, size = PORTRAIT_SIZE + 'x' + PORTRAIT_SIZE;

function setup() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(PORTRAIT_SIZE, PORTRAIT_SIZE, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = TONE_MAPPING; renderer.toneMappingExposure = CURVA.exp;   // (as in the game: see STUDIO)
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight('#fff2dc', 2.5 * STUDIO); key.position.set(-1.4, 2.4, 3);
  const rim = new THREE.DirectionalLight('#cfe0ff', 1.3 * STUDIO); rim.position.set(2.2, 1.6, -2);
  scene.add(key, rim, new THREE.HemisphereLight('#eef2ff', '#7a5a3a', 1.15 * STUDIO));
  // (the camera is placed at the height of each head, with the shoulders: see portrait3D)
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 20);
  return (R = { renderer, scene, camera });
}

// (this renderer is another graphics context, which lives for ever: the prototype's mesh, material and canvas,
// which belong to all the people with this look, would stay uploaded here as long as the neighbour lives. It is painted
// with copies that only it knows, and they are released at the end: the copied texture shares the image, and releasing
// it only deletes it from here)
function ownCopies(p) {
  if (p.mhb) return mhCopies(p);
  const mesh = p.r.mesh, own = [mesh.geometry.clone(), mesh.material.clone()];
  const base = mesh.material;
  own[1].onBeforeCompile = base.onBeforeCompile; own[1].customProgramCacheKey = base.customProgramCacheKey;   // (clone() does not copy the skin patch)
  if (base.map) own.push((own[1].map = base.map.clone()));
  [mesh.geometry, mesh.material] = own;
  return own;
}
// A MakeHuman body (plan CR P5, ?creador=nuevo: three/mh/ingame.js), drawn whole: the same, for each of its near parts
// (the first three are a geometry, a material and a map, as the ring person's, for Figure.dispose)
function mhCopies(p) {
  p.mhLevel = 0;
  const own = [];
  for (const o of p.mhb.parts) {
    const g = o.geometry.clone(), one = m => {
      const c = m.clone();
      if (m.defines) c.defines = { ...m.defines };   // (three drops them: the clothes, the hair and the eyes were drawn the old way)
      if (m.onBeforeCompile) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; }
      for (const k of ['map', 'alphaMap', 'bumpMap']) if (m[k]) own.push((c[k] = m[k].clone()));
      own.push(c);
      return c;
    };
    o.geometry = g; o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    own.push(g);
  }
  const first = own.findIndex(x => x.isBufferGeometry), mat = own.find(x => x.isMaterial);
  return [own[first], mat, null, ...own.filter((x, i) => i !== first && x !== mat)];
}
// The size of what this renderer paints: a portrait's, or the figure's (Figure). Only touched when it changes
function sized(w, h) {
  const k = `${w}x${h}`;
  if (k !== size) { size = k; R.renderer.setSize(w, h, false); }
}
// Is the portrait of this look painted already? (then portrait3D is at once)
export const portraitReady = look => cache.has(JSON.stringify(look));
// Is this person whole, as it would be drawn in the world? A MakeHuman body wants its pack (it starts loading with the
// first person; the main menu asks for a face long before the game does) and its photos: drawn without them, the skin
// samples an empty texture and divides it by its mean, and the person came out black (and stayed so: portraits are kept)
const whole = p => !p.mhWant || (!!p.mhb && texturesReady() && hairTextureReady());
const blank = () => { const c = document.createElement('canvas'); c.width = c.height = PORTRAIT_SIZE; return c; };
const WAIT_MS = 20000;   // the longest a portrait waits for the pack and its photos; then it is painted as it is

// The portrait of a look, as a PORTRAIT_SIZE × PORTRAIT_SIZE canvas (transparent background). Until its person can be drawn
// whole, an empty canvas that is not kept (portraitSoon waits for it); force: painted anyway, but kept only if whole (a
// face painted before its photos came is black: the next ask paints it again)
export function portrait3D(look, { force = false } = {}) {
  const k = JSON.stringify(look);
  if (cache.has(k)) return cache.get(k);
  const { renderer, scene, camera } = R || setup();
  let p;
  try { p = new RealPerson(look, { now: true }); }
  catch (err) {   // (if it cannot be made, an empty portrait: the game goes on)
    console.warn('Miniverse: no se pudo hacer el retrato', err);
    const out = blank();
    cache.set(k, out);
    return out;
  }
  if (!force && !whole(p)) { p.mhb?.skel.dispose(); p.r.mesh.skeleton?.dispose(); p.dispose(); return blank(); }   // (its shape stays made: ingame.js keeps it)
  const keep = whole(p);
  const own = ownCopies(p);
  p.facing = 0.32;
  p.update(0.5, 0);
  p.root.rotation.y = 0.32;   // three-quarter view, looking a little to the right
  scene.add(p.root);
  p.root.updateMatrixWorld(true);
  const head = p.head.getWorldPosition(new THREE.Vector3());
  if (camera.fov !== FOV || camera.aspect !== 1) { camera.fov = FOV; camera.aspect = 1; camera.updateProjectionMatrix(); }
  camera.position.set(0, head.y + 0.1, 1.15); camera.lookAt(0, head.y + 0.02, 0);
  sized(PORTRAIT_SIZE, PORTRAIT_SIZE);
  renderUngraded(renderer, scene, camera);   // (a studio picture: no colour grade, look.js)
  scene.remove(p.root);
  // (the copies and the person are released, not their real mesh nor canvas: they are the same as those of whoever has this
  // look in the world, and geometry.dispose would also delete them from the game's graphics context. They are freed together
  // when no one uses them any more: persona.js trim)
  for (const x of own) x?.dispose();
  p.r.mesh.skeleton?.dispose();
  p.mhb?.skel.dispose();   // (its bones' texture: one for each person painted would stay here)
  p.dispose();
  const out = blank();
  out.getContext('2d').drawImage(renderer.domElement, 0, 0);
  if (keep) cache.set(k, out);
  return out;
}
// The portrait of a look once its person can be drawn whole (the menus, before the game has loaded anything): the pack
// first (cheap to ask, nothing is built meanwhile), then its photos, asked for by the first try
export async function portraitSoon(look) {
  const k = JSON.stringify(look), t0 = performance.now(), late = () => performance.now() - t0 > WAIT_MS;
  const nap = () => new Promise(go => setTimeout(go, 150));
  if (mhOfLook(look, false, false)) while (!cache.has(k) && !mhData() && !mhFailed() && !late()) await nap();   // (else no MakeHuman body: at once)
  for (let tries = 0; !cache.has(k); tries++) {
    if (late()) return portrait3D(look, { force: true });
    if (!tries || (texturesReady() && hairTextureReady())) { const out = portrait3D(look); if (cache.has(k)) return out; }
    await nap();
  }
  return cache.get(k);
}

// The whole body, standing, in a 2D canvas: the pause's Character page (src/ui/charpage.js). It is painted with the
// portraits' renderer (no other context) and only when asked: on opening, on turning and on new clothes. Its person is
// made in look() and let go, with its copies in the graphics card, in dispose() (the page calls it when it is left)
export class Figure {
  static held = null;
  constructor(canvas) { this.canvas = canvas; this.angle = 0.3; this.person = null; this.own = null; this.lookNow = null; }
  look(look, surface = null) {
    if (look !== this.lookNow || !this.person || (this.person.mhWant && !this.person.mhb && mhData())) {   // (made before the pack had come: again)
      this.dispose();
      if (!R) setup();
      try { this.person = new RealPerson({ ...look }, { now: true }); } catch (err) { console.warn('Miniverse: no se pudo hacer la figura', err); return; }
      this.own = ownCopies(this.person);
      this.lookNow = look; this.made = performance.now();
      this.person.update(0.5, 0);
    }
    try { this.person.setGrime?.(surface); } catch { /* (drawn clean) */ }
  }
  // Can it be drawn whole? (not yet: the page draws it again a moment later, see charpage.js)
  get ready() { return !this.person || whole(this.person); }
  // w × h: the canvas, in its own pixels
  draw(w, h) {
    const p = this.person, cv = this.canvas;
    if (!p || !(w > 0) || !(h > 0)) return;
    const { renderer, scene, camera } = R;
    cv.width = w; cv.height = h;
    if (!this.ready && performance.now() - this.made < WAIT_MS) return;   // (empty until it can be drawn whole, never black)
    p.facing = this.angle; p.root.rotation.y = this.angle; p.root.position.y = 0;
    scene.add(p.root);
    const tall = p.height * 1.16, a = w / h, half = Math.tan(FOV / 2 * Math.PI / 180), d = Math.max(tall / 2 / half, 1.15 / 2 / (half * a));
    camera.fov = FOV; camera.aspect = a; camera.updateProjectionMatrix();
    camera.position.set(0, p.height * 0.58, d); camera.lookAt(0, p.height * 0.5, 0);
    sized(w, h);
    renderUngraded(renderer, scene, camera);   // (a studio picture: no colour grade, look.js)
    scene.remove(p.root);
    const g = cv.getContext('2d'), foot = new THREE.Vector3(0, 0, 0).project(camera), fy = (1 - foot.y) / 2 * h, r = 0.4 / (2 * half * d) * h;
    // (its shadow on the floor)
    const sh = g.createRadialGradient(0, 0, 0, 0, 0, r);
    sh.addColorStop(0, 'rgba(0, 0, 0, .5)'); sh.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.save(); g.translate(w / 2, fy); g.scale(1, 0.22); g.fillStyle = sh; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
    g.drawImage(renderer.domElement, 0, 0);
  }
  dispose() {
    if (this.person) {
      // (its program stays, with the last material that used it, without its map: compiling it again would be a stumble of a
      // tenth of a second each time the page opens)
      const [geo, mat, map, ...more] = this.own;
      geo.dispose(); map?.dispose(); mat.map = null;
      for (const x of more) x.dispose();   // (a MakeHuman body's other parts)
      this.person.mhb?.skel.dispose();
      Figure.held?.dispose();
      Figure.held = mat;
      this.person.r.mesh.skeleton?.dispose();
      this.person.dispose();
      this.person = this.own = null;
      sized(PORTRAIT_SIZE, PORTRAIT_SIZE);   // (and its bigger buffer)
    }
    this.lookNow = null;
  }
}
// (for the tests: what the portraits' renderer keeps in the graphics card)
export const portraitMemory = () => (R ? { ...R.renderer.info.memory } : null);
