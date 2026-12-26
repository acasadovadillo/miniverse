// Icons made from the 3D models: what is placed (furniture, stations, ranch things), the tools and
// weapons, and the food, drink, fish and potions (the models of food3d.js, the same ones seen in the hand and on
// the ground) are drawn once with the same model as in the world, three-quarter view, on a small canvas (ICON3D
// pixels, with an outline, like the pixel icons), and kept. The materials, seeds, crops that are not
// eaten, the bugs, the clothes, the rugs and the pictures stay pixel art (art/items.js): at 16 pixels they read better
// drawn by hand. It also gives the miniature model of what is dropped on the ground.
// They are made when requested (the first time they are seen); at the start of the game, prewarmIcons gets ahead in idle
// moments with the food's programs and the icons of what is carried, so that opening the backpack or a shop does not
// stutter.
import { foodModel, hasFood, foodView, seabedFind } from './food3d.js';
import { roundDrop } from './kit3d.js';
import { drop3d } from './drops3d.js';
import * as THREE from 'three';
import { safeCompileAsync } from './safecompile.js';
import { getModel, modelMat } from './models.js';
import { toolModel, boatModel } from './actors.js';
import { boatRig } from './boats3d.js';
import { horseModel, disposeAnimal } from './animals.js';
import { ITEMS } from '../items.js';
import { mk, outlined } from '../util.js';

export const ICON3D = 36;   // icon pixels (the interface scales them, like the pixel ones)
const SS = 4;               // it is drawn at SS times the size and shrunk, to smooth the edges
// Where it is viewed from (the model's front faces +z). The food, by its family (food3d.js, foodView): three-quarter view,
// more from above for flat things (plates, bowls, meats), more from the side for tall things (jugs, glasses, bottles,
// flasks) and the fish lying diagonally, from the side, like the pixel ones
const VIEW = { placed: [-1, 0.95, 1.2], tool: [0.25, 0.5, 1], food: [-1, 1.15, 1.2], flat: [-0.6, 1.8, 1.0], drink: [-1, 0.7, 1.3], fish: [0.15, 0.55, 1], horse: [1, 0.3, 0.25] };
const PIXEL = new Set(['cana', 'cana_fibra', 'red']);   // (long and thin: at 36 pixels they cannot be read; they stay pixel art)
const LIT = [['lamp', 1.5], ['shade', 0.6], ['lens', 2]];   // (the glow of those that light up at night, for the icon)
const FLAME = new THREE.MeshBasicMaterial({ color: '#ffb040' }), FLAME_GEO = new THREE.SphereGeometry(0.08, 8, 6);
const cache = new Map();
let R = null, idle = 0;
// This renderer is another graphics context, with its own copy of each texture and each program it uses. It is only
// needed while icons are requested (on opening the backpack or the creative inventory): half a minute after the last one
// it is let go entirely, and created again if another is needed. (not less: going through the creative inventory the icons
// are requested little by little, and recreating it every so often would mean compiling again)
const IDLE_MS = 30000;
// (on letting it go, also the 'dispose' listeners it put on the materials, textures and geometries it shares with the
// game: Three does not remove them, and each would hold on to the whole dead renderer, one more each time it is created
// again.
// They are noted while it draws: in that time, what is added is its own)
const OWN = [];
function release() {
  if (!R) return;
  for (const [o, f] of OWN) o.removeEventListener('dispose', f);
  OWN.length = 0;
  R.renderer.dispose(); R.renderer.forceContextLoss();
  R = null;
}
function drawOwn(renderer, scene, camera, compile = false) {
  const ED = THREE.EventDispatcher.prototype, add = ED.addEventListener;
  ED.addEventListener = function (type, f) { if (type === 'dispose' && !this.hasEventListener(type, f)) OWN.push([this, f]); return add.call(this, type, f); };
  try { if (compile) renderer.compile(scene, camera); else renderer.render(scene, camera); } finally { ED.addEventListener = add; }
}

// A drawing of the nature book (three/plates.js) in this same renderer (no second WebGL context), through drawOwn, in steps
// that never make the game wait for the card: the programs are asked for and left to compile; then it is drawn and its
// pixels asked for through a pixel buffer (reading them at once, or a 2D canvas of them, waits for every frame the game
// has queued: 0.1-0.7 s on the user's Mac); then they are fetched when they have arrived. made: what only this drawing
// owned (geometries, InstancedMeshes), freed after it with the 'dispose' listeners it left. Plan G §4.3
// → a job: step() → undefined (call it again in another frame), the pixels (Uint8Array, RGBA premultiplied, bottom row
// first) or null (no document: a worker; or the graphics failed); cancel() frees it
const POLLS = 600;
// (its own picture of the plate's size, kept with the renderer: sizing the canvas of the icons instead waits for the card,
// twice a plate. isXRRenderTarget: Three tones it and gives it its colours as it does on a canvas, with the same programs)
function plateTarget(own, w, h) {
  if (own.rt?.width === w && own.rt.height === h) return own.rt;
  own.rt?.dispose();
  const rt = own.rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace, generateMipmaps: false });
  rt.isXRRenderTarget = true;
  return rt;
}
export function offscreenJob(scene, camera, w, h, made) {
  let own = null, mats = null, sync = null, pbo = null, n = 0, done = typeof document === 'undefined';
  const awake = () => { clearTimeout(idle); idle = setTimeout(release, IDLE_MS); };
  const end = out => {
    done = true;
    const gl = own?.renderer.getContext();
    if (gl && !gl.isContextLost()) { if (sync) gl.deleteSync(sync); if (pbo) gl.deleteBuffer(pbo); }
    sync = pbo = null;
    if (made?.length) {
      for (const o of made) o.dispose?.();
      const gone = new Set(made);
      for (let i = OWN.length; i--;) if (gone.has(OWN[i][0])) OWN.splice(i, 1);   // (already freed: Three removed its listener)
    }
    return out;
  };
  const step = () => {
    if (done) return null;
    try {
      if (!own) {
        own = R || setup();
        awake();
        const ED = THREE.EventDispatcher.prototype, add = ED.addEventListener;
        ED.addEventListener = function (type, f) { if (type === 'dispose' && !this.hasEventListener(type, f)) OWN.push([this, f]); return add.call(this, type, f); };
        try { mats = [...own.renderer.compile(scene, camera)]; } finally { ED.addEventListener = add; }
        return undefined;
      }
      if (R !== own) return end(null);   // (let go meanwhile)
      awake();
      const { renderer } = own, gl = renderer.getContext();
      if (mats) {
        if (n++ < POLLS && mats.some(m => renderer.properties.get(m).currentProgram?.isReady?.() === false)) return undefined;
        mats = null; n = 0;
        const rt = plateTarget(own, w, h), READ = gl.READ_FRAMEBUFFER;
        try {
          renderer.setRenderTarget(rt);
          drawOwn(renderer, scene, camera);
          renderer.state.bindFramebuffer(READ, renderer.properties.get(rt).__webglFramebuffer);
          pbo = gl.createBuffer();
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
          gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
        } finally { renderer.state.bindFramebuffer(READ, null); renderer.setRenderTarget(null); }
        return undefined;
      }
      const st = gl.clientWaitSync(sync, 0, 0);
      if (st === gl.TIMEOUT_EXPIRED && n++ < POLLS) return undefined;
      if (st === gl.WAIT_FAILED || st === gl.TIMEOUT_EXPIRED) return end(null);
      const px = new Uint8Array(w * h * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      return end(px);
    } catch (e) { console.warn('Plates: the drawing failed', e); return end(null); }
  };
  return { step, cancel: () => { if (!done) end(null); } };
}

function setup() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  safeCompileAsync(renderer);   // (let go while its programs may still be made: done, not an error thrown every 10 ms)
  renderer.setPixelRatio(1);
  renderer.setSize(ICON3D * SS, ICON3D * SS, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight('#fff2dc', 2.4); key.position.set(-2, 3, 2.5);
  const rim = new THREE.DirectionalLight('#cfe0ff', 0.9); rim.position.set(2.5, 1.5, -1.5);
  scene.add(key, rim, new THREE.HemisphereLight('#eef2ff', '#7a5a3a', 1.45));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  return (R = { renderer, scene, camera });
}

// What kind an object's model is: 'tool' (tool or weapon), 'placed' (what is placed), 'food' (the food, the
// drink, the fish and the potions) or nothing (it goes pixel art)
export function modelKind(id) {
  const def = ITEMS[id];
  if (!def || def.wear || PIXEL.has(id)) return null;
  if (def.tool || def.weapon || def.bow) return 'tool';
  if (((def.place && def.place !== 'wall' && !def.rug) || def.flower || def.tableKit || def.icon3d) && getModel(id)) return 'placed';
  if (hasFood(id)) return 'food';
  return null;
}

// An object's model as a group of meshes (made: the geometries made here, so they can be let go)
function build(id, kind, made) {
  const g = new THREE.Group();
  if (kind === 'tool') { const t = toolModel(id); t.rotation.set(0, 0, 0); g.add(t); return g; }
  if (kind === 'food') { g.add(foodModel(id)); return g; }
  const m = getModel(id);
  for (const [key, B] of m.parts) if (!B.empty) { const mesh = B.mesh(modelMat(key), { cast: false, receive: false }); made?.push(mesh.geometry); g.add(mesh); }
  for (const e of m.extras) g.add(e.clone());
  for (const [x, y, z, s] of m.fires) { const f = new THREE.Mesh(FLAME_GEO, FLAME); f.position.set(x, y + 0.06 * s, z); f.scale.setScalar(s); g.add(f); }
  return g;
}

// The icon of a horse of a breed (Rosa's list: ui/shop.js), from the side, in the bay coat; '' without a document
const HORSE_URL = new Map();
export function horseIconUrl(race) {
  if (!HORSE_URL.has(race)) HORSE_URL.set(race, typeof document === 'undefined' ? '' : shot('horse:' + race, 'horse', made => { const h = horseModel('castano', false, false, 1, false, race === 'espanol' ? '' : race); made.push(h); return h; }).toDataURL());
  return HORSE_URL.get(race);
}
// The icon of an object with a 3D model (an ICON3D × ICON3D canvas with an outline), or null if it goes pixel art
export function modelIcon(id) {
  if (cache.has(id)) return cache.get(id);
  const kind = modelKind(id);
  return kind ? shot(id, kind, made => build(id, kind, made)) : null;
}
function shot(id, kind, make) {
  const { renderer, scene, camera } = R || setup(), made = [];
  let g = make(made);
  const view = kind === 'food' ? foodView(id) : kind;
  if (kind === 'tool') g.rotation.z = -0.75;   // (the handle at the bottom left and the head at the top right)
  if (kind === 'food') g = forIcon(g, view);
  scene.add(g);
  g.updateMatrixWorld(true);
  // The camera, looking at the model's centre from its side; the framing, just what its corners take up (the food, with
  // a little more margin: it is rounded and the outline must not touch the edge)
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(...VIEW[view]).normalize();
  camera.position.copy(c).addScaledVector(dir, 10);
  camera.lookAt(c);
  camera.updateMatrixWorld(true);
  const v = new THREE.Vector3(); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(camera.matrixWorldInverse);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  }
  const half = Math.max(x1 - x0, y1 - y0) / 2 * (kind === 'food' ? 1.12 : 1.08), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  Object.assign(camera, { left: cx - half, right: cx + half, top: cy + half, bottom: cy - half, near: 0.1, far: 30 });
  camera.updateProjectionMatrix();
  // (the food, somewhat more exposed: its colours, toned down for the world, came out dark with this curve at this
  // size)
  renderer.toneMappingExposure = kind === 'food' ? 1.15 : kind === 'horse' ? 1.6 : 1;   // (a bay horse, so that it reads on the dark rows)
  // (the lanterns, the shades and the lens share a material with the world, which lights them at night: the icon, always
  // with its lit glow, whatever the time when it is requested)
  const lit = kind === 'placed' ? LIT.map(([k, v]) => { const m = modelMat(k), was = m.emissiveIntensity; m.emissiveIntensity = v; return [m, was]; }) : [];
  try { drawOwn(renderer, scene, camera); } finally { for (const [m, was] of lit) m.emissiveIntensity = was; }
  renderer.toneMappingExposure = 1;
  scene.remove(g);
  for (const geo of made) geo.isObject3D ? disposeAnimal(geo) : geo.dispose();
  if (made.length) { const gone = new Set(made); for (let i = OWN.length; i--;) if (gone.has(OWN[i][0])) OWN.splice(i, 1); }   // (already let go: Three has removed its listener)
  const out = mk(ICON3D, ICON3D), ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(renderer.domElement, 0, 0, ICON3D, ICON3D);
  const icon = outlined(out);
  cache.set(id, icon);
  clearTimeout(idle); idle = setTimeout(release, IDLE_MS);
  return icon;
}

// The food for its icon: the fish, lying diagonally with the head at the top left; the glass, less transparent
// (in the dark slot, the glass or the jar would hardly be seen; what is inside is still seen). The potion flasks
// (userData.clear) stay thin: what is read is their colour. It is a clone: the hand's materials do not change
const ICON_GLASS = new Map();
function forIcon(g, view) {
  g.traverse(o => {
    if (!o.isMesh || !o.material.transparent || o.material.opacity > 0.5 || o.material.userData.clear) return;
    let m = ICON_GLASS.get(o.material);
    if (!m) { m = o.material.clone(); m.opacity = 0.5; ICON_GLASS.set(o.material, m); }
    o.material = m;
  });
  if (view !== 'fish') return g;
  const roll = new THREE.Group();
  g.rotation.y = -Math.PI / 2; roll.rotation.z = -0.35;
  roll.add(g);
  return roll;
}

// The miniature model of an item dropped on the ground (centred, about 0.45 m tall at most), or null
// (what is round and has no model of its own, the ball, the pearl, a stone, and the shells, which the sea bed draws: their own,
// at their size, not the icon made a flat piece: kit3d.js roundDrop, food3d.js seabedFind)
const SHELL_MAT = new Map();
function shellDrop(id) {
  const f = seabedFind(id);
  if (!f) return null;
  let m = SHELL_MAT.get(id);
  if (!m) SHELL_MAT.set(id, m = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.6 }));
  const g = new THREE.Group(), o = new THREE.Mesh(f.geometry, m), b = f.geometry.boundingBox || (f.geometry.computeBoundingBox(), f.geometry.boundingBox);
  o.scale.setScalar(1.6); o.position.y = -0.8 * (b.min.y + b.max.y); o.castShadow = true; g.add(o);   // (a little bigger than life, as what lies about; centred, as the others: fx.js dropLay)
  return g;
}
// (baked: with its own model from drops3d.js, a textured one; false for whoever melts it down to plain colours, business3d.js)
// What has a model that is only seen in the hand, on a wall or on a back: that one, and how big it lies about (m, its longest side)
const LIES = { cana: 1.05, cana_fibra: 1.05, red: 0.8, hunting_rifle: 1.05, shotgun: 1, mochila: 0.44, mochila_grande: 0.62, leather_bag: 0.48, hunting_horn: 0.46, cloche: 0.5, cuadro_valle: 0.6, cuadro_mar: 0.6, cuadro_flores: 0.6, cuadro_noche: 0.6 };
const BOATS = { barca: '', sailboat: 'sail', motorboat: 'motor' };   // (a boat, its own model made small)
function heldDrop(id) {
  if (Object.hasOwn(BOATS, id)) { const g = boatRig(boatModel(), BOATS[id]); return [g, 0.75]; }
  if (!Object.hasOwn(LIES, id)) return null;
  const d = ITEMS[id];
  return [build(id, d.tool || d.gun ? 'tool' : 'placed'), LIES[id]];
}
export function dropModel(id, baked = true, color = null) {
  const lies = baked && drop3d(id, color);
  if (lies) return lies;
  const own = roundDrop(id) || (id === 'seashell' || id === 'mussel' ? shellDrop(id) : null);
  if (own) return own;
  const held = baked && heldDrop(id), kind = held ? 'held' : modelKind(id), food = kind === 'food';   // (the food and the drink, with their model from food3d.js)
  if (!kind) return null;
  const g = held ? held[0] : build(id, kind);
  if (kind === 'tool') g.rotation.z = -0.75;
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = (held ? held[1] : food ? 0.25 : 0.45) / Math.max(size.x, size.y, size.z, 0.01);
  const root = new THREE.Group();
  g.position.copy(c).multiplyScalar(-k);
  g.scale.setScalar(k);
  root.add(g);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return root;
}

// Getting ahead with the icons in idle moments, at the start of the game: first the food's programs are compiled without stopping
// the game (with its glass, its two faces and its metal: the first food icon would compile them all at once, 50 to 200 ms), and
// then, one by one and only in real idle moments, those of what is carried (first) and those of all the food,
// drink and fish are drawn. draw: the one that makes the icon and keeps it (art/items.js, itemIcon). Nothing is stored in the
// browser: in memory they take little and so the storage does not fill up, which the site shares with other games
// still(): whether the player is standing still (game.js; none: always). Making this renderer is a second graphics context,
// some 150-450 ms of the page on the Air: in the middle of a ride it was a jolt. So the steps that would make it wait till the
// player stops (the bag's icons, when it is opened, are made then as always)
let warmT = 0;
export function prewarmIcons(first, draw, still = null) {
  if (typeof document === 'undefined') return;
  const run = ++warmT, later = f => (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 3000 }) : setTimeout(() => f({ timeRemaining: () => 6, didTimeout: true }), 50));
  const food = Object.keys(ITEMS).filter(id => !ITEMS[id].bulky && modelKind(id) === 'food');   // (the big things of the weight inventory: never warmed, carry-items.js)
  const mine = new Set(first().filter(id => ITEMS[id] && !cache.has(id)));
  const list = [...new Set([...mine, ...food])].filter(id => !cache.has(id));
  if (!list.length) return;
  // (a real idle moment, with margin: the game runs tight and an icon costs several milliseconds, above all when copying
  // it from the graphics card. If the moment comes because a deadline passed, the window has had none: only the backpack's
  // is done ahead, which will be seen straight away, and one by one; the rest waits for an idle moment or until requested)
  const free = deadline => !deadline.didTimeout && deadline.timeRemaining() > 8;
  // 1) The food's meshes, a few in each moment (assembling them all at once is already a stutter): one of each material
  const g = new THREE.Group(), seen = new Set(), todo = food.slice();
  const gather = deadline => {
    if (run !== warmT) return;
    const t0 = performance.now(), budget = free(deadline) ? Math.min(10, deadline.timeRemaining() - 4) : 3;
    while (todo.length && performance.now() - t0 < budget) {
      const id = todo.shift();
      try { forIcon(build(id, 'food'), foodView(id)).traverse(o => { if (o.isMesh && !seen.has(o.material)) { seen.add(o.material); g.add(new THREE.Mesh(o.geometry, o.material)); } }); } catch { /* (it will be done when requested) */ }
    }
    later(todo.length ? gather : compile);
  };
  // 2) Their programs, without stopping the game: compile requests them without waiting for them (and notes their
  // listeners as its own); compileAsync waits until the graphics card finishes them, with a deadline in case the
  // renderer is let go meanwhile (otherwise, its polling would fail and it would never go on)
  const compile = async () => {
    if (run !== warmT) return;
    if (!R && still && !still()) { later(compile); return; }
    try {
      const own = R || setup(), { renderer, scene, camera } = own;
      scene.add(g);
      drawOwn(renderer, scene, camera, true);
      if (renderer.compileAsync) await Promise.race([renderer.compileAsync(scene, camera).catch(() => {}), new Promise(ok => setTimeout(ok, 8000))]);
      scene.remove(g);
      if (R === own) { clearTimeout(idle); idle = setTimeout(release, IDLE_MS); }
    } catch (e) { console.warn('Iconos: no se han podido adelantar los programas', e); }
    later(step);
  };
  // 3) The icons, one per idle moment
  const step = deadline => {
    if (run !== warmT) return;
    if (!R && still && !still()) { later(step); return; }
    const i = free(deadline) ? 0 : list.findIndex(id => mine.has(id));
    if (i >= 0 && list.length) { const [id] = list.splice(i, 1); if (!cache.has(id)) try { draw(id); } catch { /* (it will be done when requested) */ } }
    if (list.length) later(step);
  };
  later(gather);
}
