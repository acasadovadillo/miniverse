// Iconos hechos desde los modelos 3D: lo que se coloca (muebles, estaciones, cosas del rancho), las herramientas y
// armas, y la comida, la bebida, los peces y las pociones (los modelos de food3d.js, los mismos que se ven en la mano y en
// el suelo) se dibujan una vez con el mismo modelo que en el mundo, de tres cuartos, en un lienzo pequeño (ICON3D
// píxeles, con contorno, como los iconos de píxel), y se guardan. Los materiales, las semillas, los cultivos que no se
// comen, los bichos, la ropa, las alfombras y los cuadros siguen a píxel (art/items.js): a 16 píxeles se leen mejor
// dibujados a mano. También da el modelo en miniatura de lo que se tira al suelo.
// Se hacen cuando se piden (la primera vez que se ven); al empezar la partida, prewarmIcons adelanta en ratos libres los
// programas de la comida y los iconos de lo que se lleva, para que abrir la mochila o una tienda no dé un tirón.
import { foodModel, hasFood, foodView, seabedFind } from './food3d.js';
import { roundDrop } from './kit3d.js';
import * as THREE from 'three';
import { safeCompileAsync } from './safecompile.js';
import { getModel, modelMat } from './models.js';
import { toolModel } from './actors.js';
import { horseModel, disposeAnimal } from './animals.js';
import { ITEMS } from '../items.js';
import { mk, outlined } from '../util.js';

export const ICON3D = 36;   // píxeles del icono (la interfaz los escala, como a los de píxel)
const SS = 4;               // se dibuja a SS veces el tamaño y se reduce, para suavizar los bordes
// Desde dónde se mira (el frente del modelo mira a +z). La comida, según su familia (food3d.js, foodView): de tres cuartos,
// más desde arriba lo plano (platos, cuencos, carnes), más de lado lo alto (jarras, vasos, botellas, frascos) y el pez
// tumbado en diagonal, de lado, como los de píxel
const VIEW = { placed: [-1, 0.95, 1.2], tool: [0.25, 0.5, 1], food: [-1, 1.15, 1.2], flat: [-0.6, 1.8, 1.0], drink: [-1, 0.7, 1.3], fish: [0.15, 0.55, 1], horse: [1, 0.3, 0.25] };
const PIXEL = new Set(['cana', 'cana_fibra', 'red']);   // (largos y finos: a 36 píxeles no se leen; siguen a píxel)
const LIT = [['lamp', 1.5], ['shade', 0.6], ['lens', 2]];   // (el brillo de los que se encienden de noche, para el icono)
const FLAME = new THREE.MeshBasicMaterial({ color: '#ffb040' }), FLAME_GEO = new THREE.SphereGeometry(0.08, 8, 6);
const cache = new Map();
let R = null, idle = 0;
// Este renderizador es otro contexto de la gráfica, con su propia copia de cada textura y cada programa que usa. Solo hace
// falta mientras se piden iconos (al abrir la mochila o el inventario creativo): medio minuto después del último se suelta
// entero, y se vuelve a crear si hace falta otro. (no menos: al pasar por el inventario creativo los iconos se piden poco
// a poco, y recrearlo cada rato sería compilar otra vez)
const IDLE_MS = 30000;
// (al soltarlo, también los oyentes de 'dispose' que puso en los materiales, texturas y geometrías que comparte con el
// juego: Three no los quita, y cada uno retendría entero el renderizador ya muerto, uno más cada vez que se vuelve a crear.
// Se apuntan mientras dibuja: en ese rato, lo que se añade es suyo)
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

// De qué clase es el modelo de un objeto: 'tool' (herramienta o arma), 'placed' (lo que se coloca), 'food' (la comida, la
// bebida, los peces y las pociones) o nada (va a píxel)
export function modelKind(id) {
  const def = ITEMS[id];
  if (!def || def.wear || PIXEL.has(id)) return null;
  if (def.tool || def.weapon || def.bow) return 'tool';
  if (((def.place && def.place !== 'wall' && !def.rug) || def.flower || def.tableKit || def.icon3d) && getModel(id)) return 'placed';
  if (hasFood(id)) return 'food';
  return null;
}

// El modelo de un objeto como grupo de mallas (made: las geometrías hechas aquí, para poder soltarlas)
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
// El icono de un objeto con modelo 3D (lienzo de ICON3D × ICON3D con contorno), o null si va a píxel
export function modelIcon(id) {
  if (cache.has(id)) return cache.get(id);
  const kind = modelKind(id);
  return kind ? shot(id, kind, made => build(id, kind, made)) : null;
}
function shot(id, kind, make) {
  const { renderer, scene, camera } = R || setup(), made = [];
  let g = make(made);
  const view = kind === 'food' ? foodView(id) : kind;
  if (kind === 'tool') g.rotation.z = -0.75;   // (el mango abajo a la izquierda y la cabeza arriba a la derecha)
  if (kind === 'food') g = forIcon(g, view);
  scene.add(g);
  g.updateMatrixWorld(true);
  // La cámara, mirando al centro del modelo desde su lado; el encuadre, justo el que ocupan sus esquinas (la comida, con
  // algo más de margen: es redondeada y el contorno no debe tocar el borde)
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
  // (la comida, algo más expuesta: sus colores, apagados para el mundo, con esta curva salían oscuros a este tamaño)
  renderer.toneMappingExposure = kind === 'food' ? 1.15 : kind === 'horse' ? 1.6 : 1;   // (a bay horse, so that it reads on the dark rows)
  // (los faroles, las pantallas y la lente comparten material con el mundo, que los enciende de noche: el icono, siempre
  // con su brillo de encendido, sea la hora que sea al pedirlo)
  const lit = kind === 'placed' ? LIT.map(([k, v]) => { const m = modelMat(k), was = m.emissiveIntensity; m.emissiveIntensity = v; return [m, was]; }) : [];
  try { drawOwn(renderer, scene, camera); } finally { for (const [m, was] of lit) m.emissiveIntensity = was; }
  renderer.toneMappingExposure = 1;
  scene.remove(g);
  for (const geo of made) geo.isObject3D ? disposeAnimal(geo) : geo.dispose();
  if (made.length) { const gone = new Set(made); for (let i = OWN.length; i--;) if (gone.has(OWN[i][0])) OWN.splice(i, 1); }   // (ya soltadas: Three ha quitado su oyente)
  const out = mk(ICON3D, ICON3D), ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(renderer.domElement, 0, 0, ICON3D, ICON3D);
  const icon = outlined(out);
  cache.set(id, icon);
  clearTimeout(idle); idle = setTimeout(release, IDLE_MS);
  return icon;
}

// La comida para su icono: el pez, tumbado en diagonal con la cabeza arriba a la izquierda; el vidrio, menos transparente
// (en la ranura oscura, el vaso o el tarro casi no se verían; lo de dentro se sigue viendo). Los frascos de las pociones
// (userData.clear) se quedan finos: lo que se lee es su color. Es un clon: los materiales de la mano no cambian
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

// El modelo en miniatura de un objeto tirado al suelo (centrado, de unos 0,45 m de alto como mucho), o null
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
export function dropModel(id) {
  const own = roundDrop(id) || (id === 'seashell' || id === 'mussel' ? shellDrop(id) : null);
  if (own) return own;
  const kind = modelKind(id), food = kind === 'food';   // (la comida y la bebida, con su modelo de food3d.js)
  if (!kind) return null;
  const g = build(id, kind);
  if (kind === 'tool') g.rotation.z = -0.75;
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const k = (food ? 0.25 : 0.45) / Math.max(size.x, size.y, size.z, 0.01);
  const root = new THREE.Group();
  g.position.copy(c).multiplyScalar(-k);
  g.scale.setScalar(k);
  root.add(g);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return root;
}

// Adelantar los iconos en ratos libres, al empezar la partida: primero se compilan sin parar el juego los programas de la
// comida (con su vidrio, sus dos caras y su metal: el primer icono de comida los compilaría de golpe, de 50 a 200 ms), y
// luego se dibujan, de uno en uno y solo en ratos libres de verdad, los de lo que se lleva (first) y los de toda la comida,
// la bebida y los peces. draw: el que hace el icono y lo guarda (art/items.js, itemIcon). Nada se guarda en el navegador: en memoria
// ocupan poco y así no se llena el almacenamiento, que comparte el sitio con otros juegos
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
  // (un rato libre de verdad, con margen: el juego va justo y un icono cuesta varios milisegundos, sobre todo al copiarlo
  // de la gráfica. Si el rato llega por plazo vencido, la ventana no ha tenido ninguno: solo se adelanta lo de la mochila,
  // que se va a ver enseguida, y de uno en uno; lo demás espera a un rato libre o a que se pida)
  const free = deadline => !deadline.didTimeout && deadline.timeRemaining() > 8;
  // 1) Las mallas de la comida, unas pocas en cada rato (montarlas todas de golpe ya es un tirón): una de cada material
  const g = new THREE.Group(), seen = new Set(), todo = food.slice();
  const gather = deadline => {
    if (run !== warmT) return;
    const t0 = performance.now(), budget = free(deadline) ? Math.min(10, deadline.timeRemaining() - 4) : 3;
    while (todo.length && performance.now() - t0 < budget) {
      const id = todo.shift();
      try { forIcon(build(id, 'food'), foodView(id)).traverse(o => { if (o.isMesh && !seen.has(o.material)) { seen.add(o.material); g.add(new THREE.Mesh(o.geometry, o.material)); } }); } catch { /* (se hará cuando se pida) */ }
    }
    later(todo.length ? gather : compile);
  };
  // 2) Sus programas, sin parar el juego: compile los pide sin esperar a que estén (y apunta sus oyentes como suyos);
  // compileAsync espera a que la gráfica los acabe, con un plazo por si el renderizador se suelta mientras (si no, su
  // sondeo fallaría y no se seguiría nunca)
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
  // 3) Los iconos, de uno en uno por rato libre
  const step = deadline => {
    if (run !== warmT) return;
    if (!R && still && !still()) { later(step); return; }
    const i = free(deadline) ? 0 : list.findIndex(id => mine.has(id));
    if (i >= 0 && list.length) { const [id] = list.splice(i, 1); if (!cache.has(id)) try { draw(id); } catch { /* (se hará cuando se pida) */ } }
    if (list.length) later(step);
  };
  later(gather);
}
