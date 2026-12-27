// Effects in 3D: the tile or the object aimed at, the preview of what is about to be placed or built, the
// dropped objects (with their icon), the texts that rise over the player, the splinters of what is hit, the
// fire of hearths, ovens and torches, the smoke of the chimneys, the rain and the snow, the water
// of the fountain, the hearts of the double bed, the lighthouse's light, the line and the float when fishing, the ripples
// of whoever swims or wades and the red flash on taking a blow. Diving: the bubbles of every diver (also the other
// players') and the specks drifting in the water around the camera while it is under it. The body (Plan E §5.4): the
// breath of the people near you in the cold, and the drops falling from the soaked ones.
import * as THREE from 'three';
import { itemIcon } from '../art/items.js';
import { dropModel } from './icons.js';
import { loadDrops, hasDrop, dropWaits, dropDyes } from './drops3d.js';
import { yawOf, rugRect, tableRect } from '../art/stations.js';
import { ITEMS } from '../items.js';
import { PIECES } from '../pieces.js';
import { getModel } from './models.js';
import { boatModel } from './actors.js';
import { boatRig } from './boats3d.js';
import { FishingView } from './fishing3d.js';
import { ReinsView } from './reins3d.js';
import { LassoView } from './lasso3d.js';
import { RodRestView } from './rodrest3d.js';
import { Petals } from './wedding3d.js';
import { FOUNTAIN_U } from './fountain3d.js';
import { WALL_H } from './build3d.js';
import { WATER_Y } from './terrain.js';
import { pondLevel } from '../dells.js';
import { nearX, dxOf } from '../world/planet.js';
import { climate } from '../world/biomes.js';
import { TEMP, SEASON_C, WEATHER_C } from '../clothing.js';
import { apagada } from '../opciones.js';
import { Settings } from '../settings.js';
import { LEAKS } from '../wearrules.js';
import { ihash } from '../util.js';
import { GRADING, GRADE } from './look.js';
import { Audio } from '../audio.js';
import { waterY } from '../world/rivers.js';
const MORE_WX = !apagada('masclima');   // (more weather, time.js: hail, sleet and the rain eased in and out)
// (the URL switches of Plan E §11: ?frio=0, no breath in the cold; ?cuerpo=0, no drops from the soaked)
const PUFFS_ON = !apagada('frio'), DRIPS_ON = !apagada('cuerpo');
// Textures painted for the fire, the smoke and the flakes: a drop-shaped flame (white, the colour goes per instance)
// and a soft ball
// (one per kind: the embers and the snow use the same ball)
const SPRITES = new Map();
function spriteTex(kind) {
  let t = SPRITES.get(kind);
  if (!t) SPRITES.set(kind, (t = paintSprite(kind)));
  return t;
}
function paintSprite(kind) {
  const W = 64, H = kind === 'llama' ? 128 : 64, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (kind === 'llama') for (let i = 0; i < 40; i++) {
    const t = i / 40, y = H * (0.86 - t * 0.78), r = W * 0.4 * (1 - t) ** 0.75 + 1, gr = g.createRadialGradient(W / 2, y, 0, W / 2, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  } else if (kind === 'onda') {   // (a ring of foam with soft edges: what is inside and outside, transparent)
    const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.62, 'rgba(255,255,255,0)'); gr.addColorStop(0.82, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.9, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  } else { const gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(kind === 'copo' ? 0.4 : 0.5, `rgba(255,255,255,${kind === 'copo' ? 0.8 : 0.5})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// A material with per-instance opacity (attribute fade): the smoke fades as it rises
function fading(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float fade;\nvarying float vFade;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vFade;');
  };
  m.customProgramCacheKey = () => 'fade';
  return m;
}
const qCam = new THREE.Quaternion(), qRoll = new THREE.Quaternion(), ZAX = new THREE.Vector3(0, 0, 1);

const tmp = new THREE.Object3D(), col = new THREE.Color(), v3 = new THREE.Vector3(), V3B = new THREE.Vector3(), V2 = new THREE.Vector2();
const RIPPLES = 48, RIPPLE_LIFE = 1.8;   // (the ripples on the water: how many at once and how long each lasts, in s)
// Diving: at most BUBBLES bubbles at once, a puff from each diver's mouth every 1-2 s (BUBBLE_EVERY), rising at some
// 0.5-0.8 m/s with a wobble until they break at the surface with a small ring; SNOW specks in a SNOW_BOX m box round the
// camera, seen up to SNOW_R m (one draw call; they move in the shader, nothing on the processor)
const BUBBLES = 96, BUBBLE_EVERY = [1, 2], SNOW = 300, SNOW_BOX = 12, SNOW_R = 6;
const HEAD_UNDER = 0.42, SWIM_EYE = 0.7;   // (as entities.js and engine.js: only for a diver without a head drawn yet)
// The body: a puff of breath every PUFF_EVERY s from each person within PUFF_R m while the air there is under PUFF_AIR °C
// (at most PUFFS alive, each PUFF_LIFE s), and DRIP_RATE drops a second from each person within DRIP_R m with wet ≥
// DRIP_WET (at most DRIPS falling). The air is worked out here, from the climate at the player, once every AIR_EVERY s
// (people within 15 m share it); under a roof, in a cave or in the water, no breath shows
const PUFFS = 18, PUFF_EVERY = 2.6, PUFF_LIFE = 1.9, PUFF_R = 15, PUFF_AIR = 3, AIR_EVERY = 1;
// What flies off a blow (updateChips): a splinter of eight uneven faces, stretched by what it is of: [x, y, z]
function shardGeo() {
  const g = new THREE.OctahedronGeometry(0.04, 0), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); P.setXYZ(i, x * (x > 0 ? 1.25 : 0.7) + z * 0.2, y * (y > 0 ? 0.8 : 1.1), z * (z > 0 ? 1 : 0.75) - x * 0.15); }
  g.computeVertexNormals();
  return g;
}
const SHARD = { stone: [0.85, 0.7, 0.75], dirt: [0.8, 0.75, 0.8], wood: [0.45, 0.28, 1.35], twig: [0.22, 0.22, 1.5], leaf: [0.4, 0.07, 1.3], straw: [0.12, 0.1, 1.7], feather: [0.35, 0.08, 1.2], cactus: [0.7, 0.5, 0.8], water: [0.5, 0.7, 0.5], sawdust: [0.3, 0.2, 0.4], mortar: [0.55, 0.45, 0.55], heart: [0.8, 0.8, 0.8] };
const DROP_DRAW_R = 96;   // m: the drops on the ground drawn round the player (updateDrops)
// How a drop rests (soltarfisica): what is long or flat lies down, its thinnest side up and down (lie: the turn that does it,
// about x or z), tumbling as it falls (TUMBLE: of its spin) and leaning as the ground does; the rest stands on its base. hy and ht: half of what it
// measures upright, and lying. DROP_FLOAT: m a floating one's middle is over its bottom at least, so that it shows
const TUMBLE = 0.6, DROP_FLOAT = 0.06, DROP_LEAN = 0.7;   // (DROP_LEAN: m per m, steeper is a step and not a slope)
const STANDS = new Set(['pelota']);   // (round: it does not lie)
function dropLay(box, lies) {
  const hx = Math.max(-box.min.x, box.max.x), hy = Math.max(-box.min.y, box.max.y), hz = Math.max(-box.min.z, box.max.z), ht = Math.min(hx, hz);
  return { z: hx < hz, hy, ht, lie: lies && ht < hy ? Math.PI / 2 : 0 };
}
const UP_Y = new THREE.Vector3(0, 1, 0), AX_X = new THREE.Vector3(1, 0, 0), AX_Z = new THREE.Vector3(0, 0, 1), LEAN_N = new THREE.Vector3(), LEAN_Q = new THREE.Quaternion();
const LEAK_H = 2.74, NO_LEAKS = [];   // (from the boards of the ceiling to the floor)
const DRIPS = 28, DRIP_RATE = 2.5, DRIP_R = 12, DRIP_WET = 0.6;
// The horse (Plan F phase 2): a puff kicked up by the hooves at the gallop on dry ground (dust; sand on the beach and in the
// desert, powder on snow), at most KICKS alive, each KICK_LIFE s; and in the cold a horse's breath from its nostrils, every
// HORSE_PUFF s standing and every HORSE_PUFF_HARD s while it gallops or is winded (the people's breath pool, PUFFS)
const KICKS = 16, KICK_LIFE = 1.4, HORSE_PUFF = 3.4, HORSE_PUFF_HARD = 1.05;
export const KICK_COLOR = { dust: '#9a8a6c', sand: '#c9b893', snow: '#f1f3f6', smoke: '#c2c2c6' };   // (smoke: a gun's, muzzleFlash)
const KICK_RGB = Object.fromEntries(Object.entries(KICK_COLOR).map(([k, c]) => [k, new THREE.Color(c)]));   // (parsed once: not a string a frame)
// A gun's shot (firearms.js shots; ?armas=0: never made): at the muzzle a hot sprite and one of the engine's pooled lights
// borrowed for FLASH_FRAMES frames, shrinking; FLASH_LIGHT its light; then a puff of smoke drifting ahead (kick, 'smoke')
const ARMS_ON = !apagada('armas'), FLASH_FRAMES = 3, FLASH_SIZE = 0.42;
const FLASH_LIGHT = { color: '#ffc070', range: 7, intensity: 14 };

// Which way a wall, a door or a fence in this tile runs (0: along x), from what it joins
function wallYaw(scene, tx, ty) {
  const j = (x, y) => !!scene.pieceAt?.(x, y)?.kind;
  return !(j(tx - 1, ty) || j(tx + 1, ty)) && (j(tx, ty - 1) || j(tx, ty + 1)) ? Math.PI / 2 : 0;
}
const SMOKES = [null, null], NONE = [];   // (the smoke's sources: the chimneys and fires, the engines)
export class Fx {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    // Tile aimed at: a frame on the ground; object aimed at: a ring
    const frame = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 0.02, 1));
    this.tile = new THREE.LineSegments(frame, new THREE.LineBasicMaterial({ color: '#ffd77a', transparent: true, depthWrite: false }));
    this.tileFill = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd77a', transparent: true, opacity: 0.18, depthWrite: false }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.66, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd77a', transparent: true, opacity: 0.8, depthWrite: false }));
    for (const o of [this.tile, this.tileFill, this.ring]) { o.renderOrder = 3; this.group.add(o); }
    this.ghost = null; this.ghostKey = null;
    this.ghostMat = new THREE.MeshStandardMaterial({ color: '#c8ffd0', transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.6, emissive: '#2a6a3a', emissiveIntensity: 0.4 });
    // Dropped objects: their icon, facing the camera, with a little shadow
    this.drops = new Map();
    this.blob = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.25, depthWrite: false }));
    this.dropLays = new Map();   // (how each kind of item lies on the ground: dropLayOf)
    this.dropMods = new Map();   // (the 3D model of each item on the ground, built once: dropMesh)
    this.solids = new Map(); this.solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });   // (the objects on the ground, in 3D)
    this.icons = new Map();
    // Splinters, flames, smoke, fountain drops
    this.chips = new THREE.InstancedMesh(shardGeo(), new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), 256);
    this.chips.count = 0; this.chips.frustumCulled = false; this.group.add(this.chips);
    // The hearts that float over the double bed: facing the camera
    const hs = new THREE.Shape(); hs.moveTo(0, -1); hs.bezierCurveTo(-1.4, -0.1, -1.15, 1, -0.5, 1); hs.bezierCurveTo(-0.2, 1, 0, 0.75, 0, 0.5); hs.bezierCurveTo(0, 0.75, 0.2, 1, 0.5, 1); hs.bezierCurveTo(1.15, 1, 1.4, -0.1, 0, -1);
    this.hearts = new THREE.InstancedMesh(new THREE.ExtrudeGeometry(hs, { depth: 0.28, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.14), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), 96);
    this.hearts.count = 0; this.hearts.frustumCulled = false; this.hearts.renderOrder = 4; this.group.add(this.hearts);
    this.petals = new Petals(this.group);   // (a wedding's: wedding3d.js)
    // Three-layer flames facing the camera (reddish outside, orange in the middle, almost white inside), sparks that
    // rise and smoke of soft puffs that grow and fade
    const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.flame2 = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: spriteTex('llama'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 1200);
    this.flame2.setColorAt(0, col.set('#ffffff')); this.flame2.count = 0; this.flame2.frustumCulled = false; this.flame2.renderOrder = 4; this.group.add(this.flame2);
    this.ember = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: spriteTex('copo'), color: '#ffb050', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 600);
    this.ember.count = 0; this.ember.frustumCulled = false; this.ember.renderOrder = 4; this.group.add(this.ember);
    const pg = new THREE.PlaneGeometry(1, 1); pg.setAttribute('fade', new THREE.InstancedBufferAttribute(new Float32Array(400), 1));
    this.puff2 = new THREE.InstancedMesh(pg, fading(new THREE.MeshBasicMaterial({ map: spriteTex('humo'), color: '#b8b8bc', transparent: true, depthWrite: false })), 400);
    // The ripples on the water of whoever swims or wades (see rippleAt; ripple is the float's): a ring that opens and
    // fades, at water level and with whatever light there is (at night, barely)
    const rg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); rg.setAttribute('fade', new THREE.InstancedBufferAttribute(new Float32Array(RIPPLES), 1));
    this.rings = new THREE.InstancedMesh(rg, fading(new THREE.MeshStandardMaterial({ map: spriteTex('onda'), color: '#e4eeee', roughness: 0.4, transparent: true, depthWrite: false })), RIPPLES);
    this.rings.count = 0; this.rings.frustumCulled = false; this.rings.renderOrder = 2; this.group.add(this.rings);
    this.ripples = [];
    this.puff2.count = 0; this.puff2.frustumCulled = false; this.puff2.renderOrder = 5; this.group.add(this.puff2);
    // Rain (streaks) and snow (flakes), in a box around the camera
    const N = 1800, rp = new Float32Array(N * 6);
    this.rainGeo = new THREE.BufferGeometry(); this.rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(this.rainGeo, new THREE.LineBasicMaterial({ color: '#c8d2dc', transparent: true, opacity: 0.32 }));
    this.rain.frustumCulled = false; this.group.add(this.rain);
    this.drop = Array.from({ length: N }, () => [Math.random(), Math.random(), Math.random()]);
    const sp = new Float32Array(N * 3);
    this.snowGeo = new THREE.BufferGeometry(); this.snowGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.snow = new THREE.Points(this.snowGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.13, map: spriteTex('copo'), transparent: true, opacity: 0.95, depthWrite: false }));
    this.snow.frustumCulled = false; this.group.add(this.snow);
    // Lighthouse: a beam that turns at night. An open cone of 26 m (from the lens, at the origin, toward +x) that is seen as light in the
    // air: stronger next to the lens and nothing at the tip, and edge-on (where less thickness of beam is seen) it fades away entirely,
    // with no edge. When it points at the viewer (head-on, the cone is seen edge-on all around) it flashes: it is looked at along
    // the whole beam (also with no edge: the flash fades just the same edge-on, only later). The fog, by hand, as in glow.js: Three's would add its colour to it (a light square appears over the forest)
    this.beamU = { k: { value: 0 }, fogNear: { value: 24 }, fogFar: { value: 90 }, ...(GRADING ? GRADE : null) };   // (+ look.js's colour grade: gradacion)
    this.beam = new THREE.Mesh(new THREE.ConeGeometry(3, 26, 24, 1, true).translate(0, -13, 0).rotateZ(Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.beamU, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vAx;
        void main() {
          vT = clamp(position.x / 26.0, 0.0, 1.0);
          vec4 w = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; vAx = normalize(mat3(modelMatrix) * vec3(1.0, 0.0, 0.0));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `uniform float k; uniform float fogNear; uniform float fogFar; varying float vT; varying vec3 vN; varying vec3 vV; varying vec3 vAx;
        void main() {
          float d = length(vV), face = abs(dot(normalize(vN), vV / d)), along = pow(max(dot(normalize(vAx), vV / d), 0.0), 12.0);
          float a = max(pow(face, 1.6), along * 0.7 * smoothstep(0.0, 0.25, face)) * (1.0 - vT) * (1.0 - vT) * smoothstep(0.0, 0.06, vT) * smoothstep(1.0, 6.0, d) * (1.0 - smoothstep(fogNear, fogFar, d));
          gl_FragColor = vec4(vec3(1.0, 0.957, 0.753) * 0.32 * k, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.beam.visible = false; this.group.add(this.beam);
    this.beams = [this.beam];   // (one per nearby lighthouse: if there are two in view, both turn)
    this.rests = new RodRestView(this);   // (the rods laid on their rests: rodrest3d.js)
    this.reins = new ReinsView(this);   // (the reins, the lead rope and the knots: reins3d.js)
    this.lasso = new LassoView(this);   // (the lasso flying, and its noose round a neck: lasso3d.js)
    this.fishing = new FishingView(this);   // (the lines, the floats and the catch: fishing3d.js)
    // Floating texts (HTML over the canvas) and the red flash of the blows
    this.layer = document.getElementById('floaters') || Object.assign(document.body.appendChild(document.createElement('div')), { id: 'floaters' });
    this.hurt = document.getElementById('hurt') || Object.assign(document.body.appendChild(document.createElement('div')), { id: 'hurt' });
    this.tags = new Map();
    this.makeUnder();
    this.makeBody();
  }
  // The breath puffs (soft sprites facing the camera, fading: the smoke's program) and the drops (small stretched
  // spheres, pale and see-through like the diving bubbles: their program too; the fountain's old spray is gone, its
  // water is its own shader since 2026-11-23.2)
  makeBody() {
    const pg = new THREE.PlaneGeometry(1, 1); pg.setAttribute('fade', new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1));
    this.breath = new THREE.InstancedMesh(pg, fading(new THREE.MeshBasicMaterial({ map: spriteTex('humo'), color: '#eef1f4', transparent: true, depthWrite: false })), PUFFS);
    this.breath.count = 0; this.breath.frustumCulled = false; this.breath.renderOrder = 5; this.breath.visible = false; this.group.add(this.breath);
    this.drips = new THREE.InstancedMesh(new THREE.SphereGeometry(0.011, 5, 3), new THREE.MeshBasicMaterial({ color: '#dcecf4', transparent: true, opacity: 0.7, depthWrite: false }), DRIPS);
    this.drips.count = 0; this.drips.frustumCulled = false; this.drips.visible = false; this.group.add(this.drips);
    // (the wet floor under a leak of the roof: wear.js, LEAKS at most)
    const pool = new THREE.CircleGeometry(1, 36), pp = pool.attributes.position;
    for (let i = 1; i < pp.count - 1; i++) { const a = (i - 1) / 36 * Math.PI * 2, k = 0.84 + 0.09 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 5 + 2); pp.setXY(i, pp.getX(i) * k, pp.getY(i) * k); }
    pp.setXY(pp.count - 1, pp.getX(1), pp.getY(1));
    this.pools = new THREE.InstancedMesh(pool.rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#1b1f22', roughness: 0.12, transparent: true, opacity: 0.4, depthWrite: false }), LEAKS);
    this.pools.count = 0; this.pools.frustumCulled = false; this.pools.renderOrder = 1; this.pools.visible = false; this.pools.receiveShadow = true; this.group.add(this.pools);
    this.leakAt = new Map();   // "x,y" of a leaking tile → { t: when its next drop falls, wet: how big its pool is, 0 to 1 }
    this.puffs = []; this.falling = []; this.breathAt = new WeakMap(); this.dripAcc = new WeakMap(); this.air = null; this.airAt = -1;
    // (the hooves' dust: soft sprites like the smoke's, their colour per instance)
    const kg = new THREE.PlaneGeometry(1, 1); kg.setAttribute('fade', new THREE.InstancedBufferAttribute(new Float32Array(KICKS), 1));
    this.kickMesh = new THREE.InstancedMesh(kg, fading(new THREE.MeshBasicMaterial({ map: spriteTex('humo'), color: '#ffffff', transparent: true, depthWrite: false })), KICKS);
    this.kickMesh.setColorAt(0, col.set('#ffffff'));
    this.kickMesh.count = 0; this.kickMesh.frustumCulled = false; this.kickMesh.renderOrder = 5; this.kickMesh.visible = false; this.group.add(this.kickMesh);
    this.kicks = [];
  }
  // A puff of what the hooves kick up (actors.js, as a galloping hoof lands): at (x, y, z), drifting back from the way
  // the horse goes (fx, fz); kind: dust, sand or snow
  kick(x, y, z, fx, fz, kind, t = this.t || 0) {
    if (this.kicks.length >= KICKS) this.kicks.shift();
    this.kicks.push({ x, y, z, vx: -fx * (0.5 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.5, vz: -fz * (0.5 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.5, roll: Math.random() * 6.28, t0: t, c: KICK_COLOR[kind] || KICK_COLOR.dust, rgb: KICK_RGB[kind] || KICK_RGB.dust, s: kind === 'snow' ? 0.85 : kind === 'smoke' ? 0.6 : 1 });
  }
  // The flash of the player's own shot (firearms.js shots, counted): a sprite and a borrowed light at the gun's muzzle (the tip
  // actors.js gunModel marks) for a few frames, and a puff of smoke; all made once, at the first shot
  muzzleFlash(game, playing, t) {
    const F = game.firearms;
    if (F && F.shots !== this.shotsSeen) {
      const fresh = this.shotsSeen !== undefined;
      this.shotsSeen = F.shots;
      const tip = fresh && playing ? (this.view.first && this.view.viewmodel?.visible && this.view.vmTool?.userData.muzzle) || this.view.actors.player?.hand?.children[0]?.userData.muzzle : null;   // (from your own eyes, the gun you see: engine.js gunView)
      if (tip) {
        const f = this.flash ||= this.makeFlash();
        tip.getWorldPosition(v3); V3B.setFromMatrixColumn(tip.parent.matrixWorld, 1).normalize();
        f.sprite.position.copy(v3).addScaledVector(V3B, 0.06); f.sprite.material.rotation = Math.random() * 6.28;
        f.light.x = v3.x; f.light.y = v3.y; f.light.z = v3.z; f.n = FLASH_FRAMES;
        if (!this.view.cave) this.kick(v3.x, v3.y - 0.08, v3.z, -V3B.x, -V3B.z, 'smoke', t);
      }
    }
    const M = this.flash;
    if (!M) return;
    const L = this.view.actors.lights, i = L.indexOf(M.light);
    if (M.n > 0 && playing) {
      const k = M.n / FLASH_FRAMES;
      M.sprite.visible = true; M.sprite.scale.setScalar(FLASH_SIZE * (0.55 + 0.45 * k));
      M.light.intensity = FLASH_LIGHT.intensity * k;
      if (i < 0) L.push(M.light);
      M.n--;
    } else {
      M.n = 0;
      if (M.sprite.visible) M.sprite.visible = false;
      if (i >= 0) L.splice(i, 1);
    }
  }
  makeFlash() {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: spriteTex('copo'), color: '#ffd890', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    sprite.visible = false; sprite.renderOrder = 6; sprite.frustumCulled = false; this.group.add(sprite);
    // (as a vehicle's headlamps: first among the borrowed lights, no rooms worked out for it, no halo of its own)
    const light = { x: 0, y: 0, z: 0, color: FLASH_LIGHT.color, range: FLASH_LIGHT.range, intensity: 0, always: true, noRoom: true, borrow: true, halo: 0 };
    return { sprite, light, n: 0 };
  }
  updateKicks(playing, t) {
    const K = this.kicks;
    if (!playing) { if (K.length) K.length = 0; }
    if (!K.length) { if (this.kickMesh.visible) { this.kickMesh.visible = false; this.kickMesh.count = 0; } return; }
    const fade = this.kickMesh.geometry.attributes.fade;
    qCam.copy(this.view.camera.quaternion);
    let n = 0;
    for (let i = 0; i < K.length; i++) {
      const q = K[i], k = (t - q.t0) / KICK_LIFE;
      if (k >= 1 || k < 0) { K.splice(i--, 1); continue; }
      const e = 1 - (1 - k) * (1 - k);
      tmp.position.set(q.x + q.vx * e * 0.9, q.y + 0.08 + 0.3 * e, q.z + q.vz * e * 0.9);
      tmp.quaternion.copy(qCam).multiply(qRoll.setFromAxisAngle(ZAX, q.roll + k * 0.6));
      tmp.scale.setScalar((0.28 + 0.95 * e) * q.s); tmp.updateMatrix();
      fade.array[n] = Math.min(1, k / 0.08) * (1 - k) * 0.78;
      this.kickMesh.setColorAt(n, q.rgb);
      this.kickMesh.setMatrixAt(n++, tmp.matrix);
    }
    this.kickMesh.count = n; this.kickMesh.visible = n > 0;
    if (n) { this.kickMesh.instanceMatrix.needsUpdate = true; this.kickMesh.instanceColor.needsUpdate = true; fade.needsUpdate = true; }
  }
  // Diving: the bubbles (instanced little spheres, pale and see-through) and the marine snow (points that wrap round the
  // camera in the shader, faded with the distance by hand: they are only drawn under the water, inside its murk)
  makeUnder() {
    this.bubbleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ color: '#d6e8ea', transparent: true, opacity: 0.55, depthWrite: false }), BUBBLES);
    this.bubbleMesh.count = 0; this.bubbleMesh.visible = false; this.bubbleMesh.frustumCulled = false; this.bubbleMesh.renderOrder = 3; this.group.add(this.bubbleMesh);
    this.bubbles = []; this.puffAt = new WeakMap();
    const pos = new Float32Array(SNOW * 3), size = new Float32Array(SNOW);
    let q = 987654321;
    const rnd = () => ((q = Math.imul(q ^ (q >>> 13), 1597334677) + 12345 >>> 0) / 4294967296);
    for (let i = 0; i < SNOW; i++) { pos[i * 3] = rnd() * SNOW_BOX; pos[i * 3 + 1] = rnd() * SNOW_BOX; pos[i * 3 + 2] = rnd() * SNOW_BOX; size[i] = 0.015 + rnd() * 0.03; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.snowU = { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uScale: { value: 400 }, uTop: { value: WATER_Y - 0.05 }, uColor: { value: new THREE.Color('#9fb4b0') }, ...(GRADING ? GRADE : null) };
    this.specks = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.snowU, transparent: true, depthWrite: false, fog: false,
      vertexShader: `uniform vec3 uCam; uniform float uTime; uniform float uScale; uniform float uTop; attribute float aSize; varying float vA;
        void main() {
          vec3 p = position + vec3(sin(uTime * 0.13 + position.y) * 0.3, -uTime * 0.05, uTime * 0.08);
          p = mod(p - uCam + ${SNOW_BOX / 2}.0, ${SNOW_BOX}.0) - ${SNOW_BOX / 2}.0 + uCam;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          vA = (1.0 - smoothstep(${SNOW_R - 2}.0, ${SNOW_R}.0, distance(p, uCam))) * smoothstep(0.25, 0.7, d) * step(p.y, uTop);
          gl_PointSize = aSize * uScale / max(d, 0.1);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uColor; varying float vA;
        void main() {
          float a = (1.0 - smoothstep(0.12, 0.5, length(gl_PointCoord - 0.5))) * vA * 0.7;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.specks.frustumCulled = false; this.specks.visible = false; this.specks.renderOrder = 3; this.group.add(this.specks);
  }
  // Copies of the diving effects, visible, for engine.js prepare: their programs compiled before the first dive (the
  // originals are hidden, and the compile skips what is hidden)
  underProxies() {
    if (this.underProxyGroup) return this.underProxyGroup;
    const g = new THREE.Group(), b = new THREE.InstancedMesh(this.bubbleMesh.geometry, this.bubbleMesh.material, 1), sp = new THREE.Points(this.specks.geometry, this.specks.material);
    b.frustumCulled = sp.frustumCulled = false;
    g.add(b, sp);
    return (this.underProxyGroup = g);
  }

  update(game, scene, dt, t) {
    this.t = t;
    const playing = !!game.player && game.scene === scene && game.mode !== 'menu';
    const view = this.view, gy = (x, y) => view.groundY(scene, x, y);
    this.updateTarget(game, scene, playing, t, gy);
    this.updateDrops(game, scene, playing, t, gy);
    this.updateChips(game, playing);
    this.updateRipples(t);
    this.updateHearts(game, scene, playing, t);
    { const P = playing ? game.missions?.petalList() : null; if (P?.length || this.petals.mesh.count) this.petals.update(P || [], dt, gy, x => nearX(x, game.player.x)); }
    this.updateFlames(scene, t);
    this.updateSmoke(scene, t, game);
    this.updateFountains(t);
    this.updateWeather(t);
    this.fishing.update(game, scene, playing, t);
    this.reins.update(game, scene, playing);
    this.lasso.update(game, scene, playing);
    this.rests.update(game, scene, playing, t);
    this.updateBeacon(scene, t);
    this.updateFloaters(game, playing);
    this.updateBubbles(game, playing);
    this.updateDivers(game, scene, playing, dt, t);
    this.updateBody(game, scene, playing, dt, t);
    if (ARMS_ON) this.muzzleFlash(game, playing, t);
    this.updateKicks(playing && !this.view.cave, t);
    // (the red at the edges: a moment when hurt; and in a fist fight with your guard up, under half your fight health, a lasting
    // tint as deep as it is low, brawl.js, plan C6. Written only when it changes)
    const B = game.brawl, low = playing && B?.stance && B.hp < 50 ? Math.round(0.45 * (1 - B.hp / 50) * 20) / 20 : 0;
    const op = String(playing && game.flashHurt > game.time ? 1 : low);
    if (op !== this.hurtOp) { this.hurtOp = op; this.hurt.style.opacity = op; }
  }

  // ---------- aiming and placing ----------
  updateTarget(game, scene, playing, t, gy) {
    const ay = (x, y) => this.view.aimY(scene, x, y);   // (the tile's frame: see showTile)
    this.tile.visible = this.tileFill.visible = this.ring.visible = false;
    let ghost = null, ghostOk = true, at = null, yaw = 0, ghostLvl = null, swap = false, plan = false;
    if (playing) {
      const b = game.build;
      const pulse = Math.sin(t * 6) > 0 ? '#fff3c0' : '#ffd77a';
      if (b.on && !b.heldItem()) {
        const tt = b.target();
        if (tt) {
          const c = b.check(tt);
          this.showTile(tt, ay, c.ok ? (c.plan ? '#9ad2ff' : pulse) : '#ff7a6a');
          if (!b.erase && !b.move && !b.tool && c.plan !== 'hammer' && !game.plans?.holding) { plan = !!c.plan; ghost = 'piece:' + b.piece; ghostOk = c.ok; at = [tt[0] + 0.5, tt[1] + 0.5]; if (b.up) ghostLvl = ay(...at); swap = !!c.swap && c.ok; if (swap) yaw = wallYaw(b.scene, tt[0], tt[1]); }
        }
      } else {
        const tg = game.gather.target;
        if (tg?.free) {   // (the free things: where and how it would end up, with no tile)
          ghost = tg.model; ghostOk = tg.ok && (!b.on || b.check().ok); at = [tg.x, tg.y]; yaw = tg.a;
          // (a well says its height; the big one, also its 2 × 2, marked at that height: see scenes.js, fitWell)
          if (tg.fit?.lvl !== undefined) ghostLvl = tg.fit.lvl;
          if (tg.up) ghostLvl = ay(tg.x, tg.y);   // (up on an upper floor: world/storey.js)
          if (tg.fit?.square) { const [sx, sy, n] = tg.fit.square; this.showTile([sx, sy], ay, ghostOk ? pulse : '#ff7a6a', n, ghostLvl); }
        }
        else if (tg?.tile && (tg.ok || tg.place || tg.mark)) {   // (mark: the shovel, also in red where it cannot)
          this.showTile(tg.tile, ay, tg.ok ? pulse : '#ff7a6a');
          // (the rug and the big table, whole, at the chosen size; the rest, against the wall behind)
          if (tg.moor) { const [mx, my, ma, , , kind] = tg.moor; ghost = `boat:${kind || ''}`; ghostOk = tg.ok; at = [mx, my]; yaw = ma; ghostLvl = Math.max((game.world.boatLv?.(mx, my) ?? waterY(mx, my)) - 0.12, gy(mx, my)); }   // (a boat: its own kind, afloat where it will be moored, world3d.js)
          else if (tg.place && ITEMS[tg.place].place === 'rug') { const r = rugRect(...tg.tile, tg.rot); ghost = `rug:${tg.place}:${r.w}x${r.h}`; ghostOk = tg.ok; at = [r.x0 + r.w / 2, r.y0 + r.h / 2]; }
          else if (tg.place === 'mesa_grande') { const r = tableRect(...tg.tile, tg.rot); ghost = `mesa_grande:${r.w}x${r.h}`; ghostOk = tg.ok; at = [r.x0 + r.w / 2, r.y0 + r.h / 2]; }
          else if (tg.place) { const [sx, sy] = (tg.up ? game.world.upper : game.scene).shiftFor?.(tg.place, ...tg.tile, tg.rot) || [0, 0]; ghost = tg.place; ghostOk = tg.ok; at = [tg.tile[0] + 0.5 + sx, tg.tile[1] + 0.5 + sy]; yaw = yawOf(tg.rot); }
          if (tg.up && at) ghostLvl = ay(...at);   // (up on an upper floor: world/storey.js)
        } else if (tg?.obj && game.highlight?.tree !== tg.obj && !this.view.gatherAim?.(game)) {   // (a tree, a rock or a bush has its outline instead)
          this.ring.visible = true;
          this.ring.position.set(tg.obj.x, gy(tg.obj.x, tg.obj.y) + 0.04, tg.obj.y);
          this.ring.material.color.set(pulse);
          this.ring.scale.setScalar(1 + Math.sin(t * 6) * 0.06);
        }
      }
    }
    if (ghost !== this.ghostKey) {
      if (this.ghost) this.group.remove(this.ghost);
      this.ghost = ghost ? this.makeGhost(ghost) : null;
      if (this.ghost) this.group.add(this.ghost);
      this.ghostKey = ghost;
    }
    if (this.ghost) {
      // (at the height it will have: see scenes.js, levelFor)
      const gid = ghost.startsWith('piece:') ? ghost.slice(6) : ghost.split(':')[0], lvl = ghostLvl ?? (scene.levelFor && scene.kind === 'world' ? scene.levelFor(Math.floor(at[0]), Math.floor(at[1]), gid) : null);
      this.ghost.position.set(at[0], (lvl ?? gy(...at)) + 0.01, at[1]);
      this.ghost.rotation.y = yaw;
      this.ghost.scale.set(swap ? 1.02 : 1, 1, swap ? 1.3 : 1);   // (over the wall it takes the place of, not inside it)
      this.ghostMat.opacity = ghostOk ? 0.55 : 0.5;   // (in red, clearly visible: so one sees what it cuts through)
      this.ghostMat.color.set(swap ? '#8dffa0' : plan && ghostOk ? '#8ec6ff' : ghostOk ? '#c8ffd0' : '#ffb0a0');   // (a plan: blueprint blue)
      this.ghostMat.emissive.set(plan && ghostOk ? '#1c4a7a' : '#2a6a3a');
    }
  }
  // (gy: the height of what is aimed at, aimY in engine.js: in what is dug with water, the frame goes over the water)
  // (n: tiles a side, from (tx, ty); at: its height, if it is not the ground's)
  showTile([tx, ty], gy, color, n = 1, at = null) {
    const y = (at ?? gy(tx + n / 2, ty + n / 2)) + 0.04;
    this.tile.visible = this.tileFill.visible = true;
    this.tile.position.set(tx + n / 2, y, ty + n / 2); this.tileFill.position.set(tx + n / 2, y, ty + n / 2);
    this.tile.scale.set(n, 1, n); this.tileFill.scale.set(n, 1, n);
    this.tile.material.color.set(color); this.tileFill.material.color.set(color);
  }
  // Preview: the model of what is placed, or a simple shape of the piece (wall, floor, roof…)
  makeGhost(key) {
    const g = new THREE.Group(), M = this.ghostMat;
    if (key.startsWith('piece:')) {
      const id = key.slice(6), p = PIECES[id], kind = p?.kind, layer = p?.layer;
      const box = (x0, y0, z0, x1, y1, z1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), M); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(m); };
      if (layer === 'floor') box(-0.5, 0, -0.5, 0.5, 0.05, 0.5);
      else if (layer === 'roof') { box(-0.5, WALL_H, -0.5, 0.5, WALL_H + 0.16, 0.5); }
      else if (kind === 'wall') { box(-0.5, 0, -0.12, 0.5, WALL_H, 0.12); if (id.startsWith('ventana')) box(-0.3, 1.0, -0.14, 0.3, 1.95, 0.14); }
      else if (kind === 'door') { box(-0.5, 2.05, -0.12, 0.5, WALL_H, 0.12); box(-0.5, 0, -0.12, -0.42, 2.05, 0.12); box(0.42, 0, -0.12, 0.5, 2.05, 0.12); box(-0.4, 0, -0.03, 0.4, 2.0, 0.03); if (p.bell) { box(-0.66, WALL_H, -0.2, 0.66, WALL_H + 0.6, 0.2); box(-0.66, WALL_H + 0.6, -0.2, -0.31, WALL_H + 1.4, 0.2); box(0.31, WALL_H + 0.6, -0.2, 0.66, WALL_H + 1.4, 0.2); box(-0.66, WALL_H + 1.4, -0.2, 0.66, WALL_H + 2.1, 0.2); } }
      else if (kind === 'gate') return this.modelGhost('puerta_valla');
      else if (kind === 'fence') { box(-0.06, 0, -0.06, 0.06, 0.95, 0.06); box(-0.5, 0.36, -0.04, 0.5, 0.46, 0.04); box(-0.5, 0.72, -0.04, 0.5, 0.82, 0.04); }
      else if (kind === 'post') { const r = p.r; box(-r - 0.08, 0, -r - 0.08, r + 0.08, 0.16, r + 0.08); box(-r, 0.16, -r, r, WALL_H - 0.16, r); box(-r - 0.1, WALL_H - 0.16, -r - 0.1, r + 0.1, WALL_H, r + 0.1); }
      else if (kind === 'hearth') return this.modelGhost('chimenea');
      else if (kind === 'pipe') { box(-0.5, 0, -0.04, 0.5, 0.08, 0.04); box(-0.055, -0.01, -0.055, 0.055, 0.095, 0.055); }   // (a pipe: pipes.js)
      return g;
    }
    if (key.startsWith('boat:')) return this.boatGhost(key.slice(5));
    return this.modelGhost(key);
  }
  // (the hull and its rig, boats3d.js: made once for each kind, '' the rowing boat)
  boatGhost(kind) {
    const B = (this.boatGhosts ||= {});
    if (!B[kind]) { B[kind] = boatRig(boatModel(), kind); B[kind].traverse(o => { if (o.isMesh) { o.material = this.ghostMat; o.castShadow = o.receiveShadow = false; } }); }
    return B[kind];
  }
  modelGhost(name) {
    const m = getModel(name), g = new THREE.Group();
    if (!m) return g;
    for (const B of m.parts.values()) g.add(B.mesh(this.ghostMat, { cast: false, receive: false }));
    for (const e of m.extras) { const o = e.clone(); o.traverse(q => { if (q.isMesh) q.material = this.ghostMat; }); g.add(o); }
    return g;
  }

  // ---------- dropped objects ----------
  // (the clothes, with their colour)
  icon(id, color) {
    const k = color ? `${id}|${color}` : id;
    if (!this.icons.has(k)) {
      const t = new THREE.CanvasTexture(itemIcon(id, color)); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
      this.icons.set(k, new THREE.SpriteMaterial({ map: t, transparent: true, alphaTest: 0.3 }));
    }
    return this.icons.get(k);
  }
  // What lies on the ground, as in Minecraft: the icon made into a piece (each pixel, a little cube with thickness) or, if
  // it has one, the miniature 3D model, which turns slowly and floats rising and falling, with its shadow underneath
  // (only within DROP_DRAW_R of the player: since the ground is saved with the world there may be a few hundred about, and a
  // drop that far is smaller than a pixel)
  updateDrops(game, scene, playing, t, gy) {
    // (their own models, asked for once playing: what was drawn without them is drawn again when they come)
    if (playing && !this.dropsAsked) {
      this.dropsAsked = true;
      setTimeout(() => loadDrops(() => {
        for (const o of this.drops.values()) this.group.remove(o.s, o.b);
        this.drops.clear(); this.dropMods.clear(); this.dropLays.clear();
      }, Settings.preset === 'low'), game.gather.drops.length ? 0 : 2500);
    }
    const p = game.player, R2 = DROP_DRAW_R * DROP_DRAW_R, near = d => !p || (dxOf(d.x, p.x) ** 2 + (d.y - p.y) ** 2 < R2);
    const list = playing ? game.gather.drops.filter(d => d.scene === scene && near(d)) : [], seen = new Set();
    const ease = Math.min(1, Math.max(0, t - (this.dropT ?? t)) * 14); this.dropT = t;
    for (const d of list) {
      seen.add(d);
      let o = this.drops.get(d);
      if (!o && dropWaits(d.id, Settings.preset === 'low')) continue;   // (its model on its way)
      if (!o) { const s = this.dropMesh(d.id, d.extra?.color || ITEMS[d.id]?.dye) || new THREE.Mesh(this.solid(d.id, d.extra?.color), this.solidMat); s.castShadow = true; const b = this.blob.clone(), lay = this.dropLayOf(d.id, s); o = { s, b, seed: Math.random() * 6, lay, a: d.ph?.air ? 0 : lay.lie, spin: d.ph?.spin || 0, lx: 0, lz: 0, gx: 0, gz: 0, fresh: true, kx: NaN, ky: NaN, kg: NaN }; this.group.add(s, b); this.drops.set(d, o); }
      const g = gy(d.x, d.y), ph = d.ph;
      if (ph) {   // (soltarfisica: where it fell and rests, still; floating, rocking a little; dropphysics.js)
        const h = Number.isFinite(ph.h) ? ph.h : g + ph.rel, base = ph.air || ph.on >= 2 ? h : g + (ph.on === 1 ? ph.s : 0);
        this.restDrop(o, d, ph, g, gy, ease);
        const lift = Math.abs(Math.cos(o.a)) * o.lay.hy + Math.abs(Math.sin(o.a)) * o.lay.ht, floats = ph.on === 2 && !ph.air;
        o.s.position.set(d.x, base + (floats ? Math.max(DROP_FLOAT, lift) + Math.sin(t * 1.7 + o.seed) * 0.015 : lift + 0.005), d.y);
        o.b.position.set(d.x, (ph.air ? g : base) + 0.02, d.y);
        o.b.scale.setScalar(1 - Math.min(0.5, Math.max(0, h - g) / 2));
        o.b.visible = ph.on !== 2 && ph.on !== 3;
        continue;
      }
      const bob = Math.sin(t * 2.6 + o.seed) * 0.05;
      o.s.position.set(d.x, g + 0.26 + d.z / 24 + bob, d.y);
      o.s.rotation.y = t * 1.6 + o.seed;
      o.b.position.set(d.x, g + 0.02, d.y);
      o.b.scale.setScalar(1 - Math.min(0.5, d.z / 40) + bob);
    }
    for (const [d, o] of this.drops) if (!seen.has(d)) { this.group.remove(o.s, o.b); this.drops.delete(d); }
  }
  // How it is turned: tumbling in the air, settling on its side once down, and leaning with the ground under it (looked at
  // only when it or the ground moves)
  restDrop(o, d, ph, g, gy, ease) {
    const L = o.lay, Q = o.s.quaternion;
    Q.setFromAxisAngle(UP_Y, o.seed + ph.spin);
    if (!L.lie && !L.own) return;
    const lying = !ph.air && (ph.on === 0 || ph.on === 3), half = L.own || L.up ? Math.PI * 2 : Math.PI;   // (own: a model made lying down as it should, drops3d.js; up: a painting, its picture to the sky; they end the right way up)
    if (ph.air) o.a += (ph.spin - o.spin) * TUMBLE;
    else { const to = L.lie + Math.round((o.a - L.lie) / half) * half; o.a += (to - o.a) * ease; }   // (on whichever side is nearer)
    o.spin = ph.spin;
    if (lying && (o.kx !== d.x || o.ky !== d.y || o.kg !== g)) {
      o.kx = d.x; o.ky = d.y; o.kg = g;
      const e = 0.15, sx = (gy(d.x + e, d.y) - gy(d.x - e, d.y)) / (2 * e), sz = (gy(d.x, d.y + e) - gy(d.x, d.y - e)) / (2 * e), ok = Math.abs(sx) < DROP_LEAN && Math.abs(sz) < DROP_LEAN;
      o.gx = ok ? sx : 0; o.gz = ok ? sz : 0;
    }
    const k = o.fresh ? 1 : ease; o.fresh = false;
    o.lx += ((lying ? o.gx : 0) - o.lx) * k; o.lz += ((lying ? o.gz : 0) - o.lz) * k;
    Q.multiply(LEAN_Q.setFromAxisAngle(L.z ? AX_Z : AX_X, o.a));
    if (o.lx || o.lz) Q.premultiply(LEAN_Q.setFromUnitVectors(UP_Y, LEAN_N.set(-o.lx, 1, -o.lz).normalize()));
  }
  // (once per kind of thing, with the model it has on the ground: the tools, the fish, the cut flowers and what is drawn from its icon, flat, lie)
  dropLayOf(id, s) {
    let L = this.dropLays.get(id);
    if (!L) {
      const d = ITEMS[id], own = hasDrop(id), flat = !own && !this.dropMods.get(id);
      L = dropLay(new THREE.Box3().setFromObject(s), !own && !STANDS.has(id) && (flat || !!(d?.tool || d?.weapon || d?.bow || d?.gun || d?.fish || d?.flower || id.startsWith('cuadro_') || id === 'hunting_horn')));
      L.own = own;
      if (L.up = id.startsWith('cuadro_')) L.lie = -L.lie;
      this.dropLays.set(id, L);
    }
    return L;
  }
  // The 3D model of a drop: built once per item and kept (dropMods), each drop a clone that shares its geometry and materials.
  // A drop leaves the drawn set when the player walks away and comes back when they return: a fresh build each time would cost
  // ms and leave geometries behind (Builder.mesh makes new ones), so nothing here is ever disposed. Few: one per kind of item seen
  dropMesh(id, color = null) {
    const k = color && dropDyes(id) ? `${id}|${color}` : id;   // (what is dyed, one for each colour)
    if (!this.dropMods.has(k)) this.dropMods.set(k, dropModel(id, true, color));
    return this.dropMods.get(k)?.clone() || null;
  }
  // The 3D piece of an object, from its 18×18 icon: at the front and the back every pixel; at the
  // sides, only where the drawing ends (the sides, somewhat darker). It is 0.36 wide
  solid(id, color) {
    const k = color ? `${id}|${color}` : id;
    if (this.solids.has(k)) return this.solids.get(k);
    const c = itemIcon(id, color), W = c.width, H = c.height, px = c.getContext('2d').getImageData(0, 0, W, H).data;
    const S = 0.36 / W, D = S * 0.75, pos = [], col = [], at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && px[(y * W + x) * 4 + 3] > 100;
    const quad = (a, b, c2, d2, r, g, bl) => { pos.push(...a, ...b, ...c2, ...a, ...c2, ...d2); for (let i = 0; i < 6; i++) col.push(r, g, bl); };
    const tc = new THREE.Color();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!at(x, y)) continue;
      const i = (y * W + x) * 4;
      tc.setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.SRGBColorSpace);
      const { r, g, b } = tc, x0 = (x - W / 2) * S, x1 = x0 + S, y1 = (H / 2 - y) * S, y0 = y1 - S;
      quad([x0, y0, D], [x1, y0, D], [x1, y1, D], [x0, y1, D], r, g, b);         // front
      quad([x1, y0, -D], [x0, y0, -D], [x0, y1, -D], [x1, y1, -D], r, g, b);     // back
      const k2 = 0.72;
      if (!at(x - 1, y)) quad([x0, y0, -D], [x0, y0, D], [x0, y1, D], [x0, y1, -D], r * k2, g * k2, b * k2);
      if (!at(x + 1, y)) quad([x1, y0, D], [x1, y0, -D], [x1, y1, -D], [x1, y1, D], r * k2, g * k2, b * k2);
      if (!at(x, y - 1)) quad([x0, y1, D], [x1, y1, D], [x1, y1, -D], [x0, y1, -D], r * 0.9, g * 0.9, b * 0.9);
      if (!at(x, y + 1)) quad([x0, y0, -D], [x1, y0, -D], [x1, y0, D], [x0, y0, D], r * k2, g * k2, b * k2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    this.solids.set(k, geo);
    return geo;
  }
  // A ripple on the water at (x, z): size, how far it opens (m of radius), and a, how visible it is at the start
  // (y: not on the water but on a floor, at that height)
  rippleAt(x, z, size = 1, a = 0.5, y = waterY(x, z) + 0.012) {
    if (this.ripples.length >= RIPPLES) this.ripples.shift();
    this.ripples.push({ x, z, y, t0: this.view.clock.elapsedTime, size, a });
  }
  updateRipples() {
    const R = this.ripples, now = this.view.clock.elapsedTime, fade = this.rings.geometry.attributes.fade;
    while (R.length && (now - R[0].t0 > RIPPLE_LIFE || this.view.cave)) R.shift();
    let n = 0;
    for (const q of R) {
      const k = (now - q.t0) / RIPPLE_LIFE, r = q.size * (0.25 + 0.75 * Math.sqrt(k));   // (fast at first, then slowly)
      tmp.position.set(q.x, q.y, q.z); tmp.rotation.set(0, 0, 0); tmp.scale.set(r * 2, 1, r * 2); tmp.updateMatrix();
      this.rings.setMatrixAt(n, tmp.matrix); fade.array[n] = q.a * (1 - k) * (1 - k) * Math.min(1, k * 12); n++;
    }
    this.rings.count = n;
    if (n) { this.rings.instanceMatrix.needsUpdate = true; fade.needsUpdate = true; }
  }
  updateChips(game, playing) {
    const parts = playing ? game.gather.parts : [];
    let n = 0;
    for (const q of parts) {
      if (n >= 256 || q.z === undefined) continue;
      const k = 1 - q.t / q.life;
      tmp.position.set(q.x, q.z, q.y); tmp.rotation.set(q.t * 9, q.t * 7, 0); const sh = SHARD[q.k] || SHARD.stone, z = Math.max(0.1, k) * (q.s || 1) * (0.7 + 0.6 * ((n * 0.618) % 1)); tmp.scale.set(sh[0] * z, sh[1] * z, sh[2] * z);
      tmp.updateMatrix(); this.chips.setMatrixAt(n, tmp.matrix); this.chips.setColorAt(n, col.set(q.col)); n++;
    }
    this.chips.count = n;
    this.chips.instanceMatrix.needsUpdate = true;
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true;
  }

  updateHearts(game, scene, playing, t) {
    const list = playing && game.player ? game.family.hearts : [], me = game.player;
    let n = 0;
    for (const h of list) {
      if (n >= 96) break;
      const k = h.t / h.life, grow = Math.min(1, h.t * 3) * Math.min(1, (1 - k) * 4);   // (it appears and shrinks away)
      const beat = h.big ? 1 + Math.sin(t * 5) * 0.08 : 1, sway = h.big ? 0 : Math.sin(h.t * 2.4 + h.ph) * 0.14;
      tmp.position.set(nearX(h.x, me.x) + sway, this.view.groundY(scene, h.x, h.y) + h.z + (h.big ? Math.sin(t * 1.5) * 0.05 : 0), h.y);
      tmp.quaternion.copy(this.view.camera.quaternion);
      if (!h.big) tmp.rotateZ(Math.sin(h.t * 1.8 + h.ph) * 0.3);
      tmp.scale.setScalar(Math.max(0.001, h.s * grow * beat));
      tmp.updateMatrix(); this.hearts.setMatrixAt(n, tmp.matrix);
      this.hearts.setColorAt(n, col.set(h.big ? '#f0306e' : ['#f0406e', '#ff5f8f', '#ff86aa'][Math.floor(h.ph * 3 / 6.3)]));
      n++;
    }
    tmp.quaternion.identity();
    this.hearts.count = n;
    this.hearts.instanceMatrix.needsUpdate = true;
    if (this.hearts.instanceColor) this.hearts.instanceColor.needsUpdate = true;
  }

  // ---------- fire, smoke and water ----------
  // Each fire: three flat flames facing the camera (turning only vertically), which flicker and stretch out of
  // step, and three sparks that rise and go out
  updateFlames(scene, t) {
    const src = this.view.cave ? this.view.cave.flames() : this.view.world.flames(), target = this.view.cam.target, cp = this.view.camera.position;
    let n = 0, e = 0;
    for (const [x, y, z, s] of src) {
      if (n >= 1197 || Math.abs(x - target.x) > 40 || Math.abs(z - target.z) > 40) continue;
      const yaw = Math.atan2(cp.x - x, cp.z - z);
      for (const [k, w, h, c] of [[0, 0.38, 0.62, '#c8401a'], [1, 0.27, 0.48, '#ff8a2a'], [2, 0.14, 0.27, '#ffe6a0']]) {
        const fl = 1 + Math.sin(t * 11 + x * 7 + k * 2) * 0.14 + Math.sin(t * 23 + z * 5 + k) * 0.09;
        tmp.position.set(x + Math.sin(t * 5 + k) * 0.01 * s, y - 0.02 * s, z); tmp.rotation.set(0, yaw, Math.sin(t * 6 + x + k) * 0.08);
        tmp.scale.set(w * s * (2 - fl), h * s * fl, 1); tmp.updateMatrix();
        this.flame2.setMatrixAt(n, tmp.matrix); this.flame2.setColorAt(n++, col.set(c));
      }
      for (let i = 0; i < 3 && e < 600; i++) {
        const q = (t * 0.7 + i / 3 + x * 0.37) % 1, a = i * 2.1 + x;
        tmp.position.set(x + Math.cos(a) * 0.06 * s + Math.sin(q * 9 + i) * 0.05, y + q * 0.9 * s, z + Math.sin(a) * 0.06 * s); tmp.quaternion.copy(this.view.camera.quaternion);
        tmp.scale.setScalar(0.035 * s * (1 - q)); tmp.updateMatrix(); this.ember.setMatrixAt(e++, tmp.matrix);
      }
    }
    this.flame2.count = n; this.ember.count = e;
    this.flame2.instanceMatrix.needsUpdate = this.ember.instanceMatrix.needsUpdate = true;
    if (this.flame2.instanceColor) this.flame2.instanceColor.needsUpdate = true;
  }
  // The smoke: flat puffs facing the camera that rise, lean with the wind, grow and fade
  // (and from the bonnets of worn engines running, workshop.js smoke: ?averias=0, none)
  updateSmoke(scene, t, game) {
    if (this.view.cave) { this.puff2.count = 0; return; }
    const target = this.view.cam.target, fade = this.puff2.geometry.attributes.fade;
    SMOKES[0] = this.view.world.smoke(); SMOKES[1] = game?.workshop?.smoke?.() || NONE;
    qCam.copy(this.view.camera.quaternion);
    let n = 0;
    for (const src of SMOKES) for (const [x, y, z] of src) {
      if (Math.abs(x - target.x) > 45 || Math.abs(z - target.z) > 45) continue;
      for (let i = 0; i < 12 && n < 400; i++) {
        const q = (t * 0.16 + i / 12 + x * 0.13) % 1;
        tmp.position.set(x + q * q * 1.8 + Math.sin(q * 6 + i) * 0.12, y + q * 3.0, z + Math.cos(q * 5 + i) * 0.12 + q * 0.4);
        tmp.quaternion.copy(qCam).multiply(qRoll.setFromAxisAngle(ZAX, i * 1.3 + q * 1.5));
        tmp.scale.setScalar(0.3 + q * 1.3); tmp.updateMatrix();
        fade.array[n] = Math.min(1, q / 0.12) * (1 - q) * 0.5;
        this.puff2.setMatrixAt(n++, tmp.matrix);
      }
    }
    this.puff2.count = n;
    this.puff2.instanceMatrix.needsUpdate = true; fade.needsUpdate = true;
  }
  // The fountains' falling water, spray and rings move in their own shader (fountain3d.js): here only its clock and the sky
  // its water reflects, as the game's water (darker at night)
  updateFountains(t) {
    const U = this.view.terrain?.water?.uniforms;
    FOUNTAIN_U.fTime.value = t;
    if (U) FOUNTAIN_U.fSky.value.copy(U.sky.value).lerp(U.skyTop.value, 0.5).multiplyScalar(1 - 0.85 * U.night.value);
  }
  updateBeacon(scene, t) {
    const list = [];
    if (!this.view.cave) for (const c of this.view.world.chunks.values()) if (c.beacon) list.push(c.beacon);
    if (!this.view.cave) for (const b of this.view.landmarks?.beacons || []) { if (list.length >= 4) break; list.push(b); }   // (and those of the lighthouses too far for their chunk)
    // (it comes in gradually at dusk, instead of switching on all at once)
    const k = list.length ? Math.max(0, Math.min(1, (this.view.night - 0.3) / 0.3)) : 0, fog = this.view.scene.fog;
    this.beamU.k.value = k; this.beamU.fogNear.value = fog.near; this.beamU.fogFar.value = fog.far;
    while (this.beams.length < Math.min(list.length, 4)) { const m = this.beam.clone(); this.beams.push(m); this.group.add(m); }
    this.beams.forEach((m, i) => {
      const b = list[i];
      m.visible = !!b && k > 0;
      // (each lighthouse, with its phase: they do not turn together)
      if (b) { m.position.set(b[0], b[1], b[2]); m.rotation.y = t * 0.8 + b[0] * 0.37 + b[2] * 0.11; }
    });
  }

  // ---------- ambience ----------
  updateWeather(t) {
    if (MORE_WX) { this.updateWeather2(t); return; }
    const w = this.view.weather || {}, c = this.view.camera.position, rain = w.rain || 0, N = this.drop.length;
    const glass = (rain || w.snow) && !this.view.cave ? this.view.world.panesNear(c) : null;   // (neither falls inside a greenhouse, which one sees into)
    this.rain.visible = !!rain && !this.view.cave;
    this.snow.visible = !!w.snow && !this.view.cave;
    if (this.rain.visible) {
      const p = this.rainGeo.attributes.position.array, n = Math.floor(N * (rain === 2 ? 1 : 0.6)), fall = rain === 2 ? 22 : 16;
      for (let i = 0; i < N; i++) {
        const [a, b, h] = this.drop[i];
        if (i >= n) { p.fill(0, i * 6, i * 6 + 6); continue; }
        const y = 18 - ((t * fall + h * 18) % 18), x = c.x + (a - 0.5) * 50 + y * 0.2, z = c.z + (b - 0.5) * 50, L = 0.7 + h * 0.4;
        if (glass && this.view.world.underPanes(glass, x, y + this.view.cam.target.y - 2, z)) { p.fill(0, i * 6, i * 6 + 6); continue; }
        p.set([x, y + c.y * 0 + this.view.cam.target.y - 2, z, x - 0.14 * L / 0.5, y + L + this.view.cam.target.y - 2, z], i * 6);
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }
    if (this.snow.visible) {
      const p = this.snowGeo.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const [a, b, h] = this.drop[i], y = 16 - ((t * (1.0 + h * 0.5) + h * 16) % 16);
        const x = c.x + (a - 0.5) * 44 + Math.sin(t + i) * 0.4, z = c.z + (b - 0.5) * 44 + Math.cos(t * 0.7 + i) * 0.4, Y = y + this.view.cam.target.y - 2;
        if (glass && this.view.world.underPanes(glass, x, Y, z)) { p[i * 3 + 1] = -1e4; continue; }
        p.set([x, Y, z], i * 3);
      }
      this.snowGeo.attributes.position.needsUpdate = true;
    }
  }

  // More weather (time.js, ?masclima=0: updateWeather above, as before): the same streaks and flakes, eased in and out over
  // a few seconds (rain does not start or stop at a stroke), and two more: hail, white pellets falling fast that bounce off
  // the ground, and sleet, rain with wet flakes falling fast among it
  updateWeather2(t) {
    const w = this.view.weather || {}, c = this.view.camera.position, N = this.drop.length, cave = this.view.cave;
    const dt = Math.min(0.2, Math.max(0, t - (this.wxT ?? t))); this.wxT = t;
    const rainT = cave ? 0 : w.hail ? 0.45 : w.rain === 2 ? 1 : w.rain ? 0.6 : 0, mode = w.hail ? 2 : w.sleet ? 1 : w.snow ? 0 : this.flakeMode ?? 0;
    const flakeT = cave ? 0 : w.hail ? 0.7 : w.sleet ? 0.35 : w.snow ? 1 : 0;
    if (w.rain) this.fallNow = w.rain === 2 ? 22 : 16;
    if (mode !== this.flakeMode) { this.flakeMode = mode; this.snow.material.size = mode === 2 ? 0.08 : mode === 1 ? 0.11 : 0.13; this.snow.material.opacity = mode === 1 ? 0.8 : 0.95; }
    // (going in or out of a house or a cave: at once, as before; only the weather's own changes ease)
    const where = cave ? 2 : w.in ? 1 : 0, ease = where !== this.wxWhere ? 1 : Math.min(1, dt * 0.35);
    this.wxWhere = where;
    this.rainK = (this.rainK || 0) + (rainT - (this.rainK || 0)) * ease;
    this.flakeK = (this.flakeK || 0) + (flakeT - (this.flakeK || 0)) * ease;
    if (rainT === 0 && this.rainK < 0.01) this.rainK = 0;
    if (flakeT === 0 && this.flakeK < 0.01) this.flakeK = 0;
    const rainK = this.rainK, flakeK = this.flakeK, base = this.view.cam.target.y - 2;
    const glass = (rainK || flakeK) && !cave ? this.view.world.panesNear(c) : null;   // (neither falls inside a greenhouse, which one sees into)
    this.rain.visible = rainK > 0 && !cave;
    this.snow.visible = flakeK > 0 && !cave;
    if (this.rain.visible) {
      const p = this.rainGeo.attributes.position.array, n = Math.floor(N * rainK), fall = this.fallNow || 16;
      for (let i = 0; i < N; i++) {
        const [a, b, h] = this.drop[i];
        if (i >= n) { p.fill(0, i * 6, i * 6 + 6); continue; }
        const y = 18 - ((t * fall + h * 18) % 18), x = c.x + (a - 0.5) * 50 + y * 0.2, z = c.z + (b - 0.5) * 50, L = 0.7 + h * 0.4;
        if (glass && this.view.world.underPanes(glass, x, y + base, z)) { p.fill(0, i * 6, i * 6 + 6); continue; }
        p[i * 6] = x; p[i * 6 + 1] = y + base; p[i * 6 + 2] = z; p[i * 6 + 3] = x - 0.14 * L / 0.5; p[i * 6 + 4] = y + L + base; p[i * 6 + 5] = z;
      }
      this.rainGeo.attributes.position.needsUpdate = true;
    }
    if (this.snow.visible) {
      const p = this.snowGeo.attributes.position.array, n = Math.floor(N * flakeK), tg = this.view.cam.target;
      // (hail bounces off the ground under the camera's target, worked out once a frame)
      const gy = mode === 2 ? (this.view.terrain?.heightAt?.(tg.x, tg.z) ?? base + 0.4) : 0;
      for (let i = 0; i < N; i++) {
        if (i >= n) { p[i * 3 + 1] = -1e4; continue; }
        const [a, b, h] = this.drop[i];
        let x, Y, z;
        if (mode === 2) {
          // (a pellet: 14 m down at 13-18 m/s, then a hop of up to a few tens of cm, then the next one)
          const v = 13 + h * 5, ft = 14 / v, ph = (t + h * 7.3) % (ft + 0.4);
          x = c.x + (a - 0.5) * 40; z = c.z + (b - 0.5) * 40;
          if (ph < ft) Y = gy + 14 - ph * v;
          else { const u = ph - ft; Y = gy + 0.03 + u * (2.6 - 6.5 * u) * (0.5 + h); x += u * (a - 0.5) * 1.5; z += u * (b - 0.5) * 1.5; }
        } else {
          // (snow drifts down; sleet's wet flakes fall faster, nearly straight)
          const sp = mode === 1 ? 2.6 + h * 1.2 : 1.0 + h * 0.5, sw = mode === 1 ? 0.12 : 0.4, y = 16 - ((t * sp + h * 16) % 16);
          x = c.x + (a - 0.5) * 44 + Math.sin(t + i) * sw; z = c.z + (b - 0.5) * 44 + Math.cos(t * 0.7 + i) * sw; Y = y + base;
        }
        if (glass && this.view.world.underPanes(glass, x, Y, z)) { p[i * 3 + 1] = -1e4; continue; }
        p[i * 3] = x; p[i * 3 + 1] = Y; p[i * 3 + 2] = z;
      }
      this.snowGeo.attributes.position.needsUpdate = true;
    }
  }

  // ---------- diving ----------
  // Every diver (the player and the others: their head under the water, headUnder) lets out a puff of 3-5 bubbles from
  // the mouth every 1-2 s; they rise wobbling and break at the surface with a small ring, so a diver can be found from
  // above. And under the water, the marine snow round the camera
  updateDivers(game, scene, playing, dt, t) {
    const B = this.bubbles, view = this.view, A = view.actors, out = !playing || !!view.cave || scene !== game.world;
    if (out) { if (B.length) B.length = 0; this.bubbleMesh.count = 0; this.bubbleMesh.visible = this.specks.visible = false; return; }
    const me = game.player, divers = [];
    if (me && (me.headUnder ?? (me.swim && (me.sink || 0) + (me.dive || 0) > HEAD_UNDER))) divers.push(me);
    // (the others, only where they are drawn: in this scene and in sight of the actors)
    if (game.live?.peers) for (const peer of game.live.peers.values()) { const e = peer.entity; if (e && A?.models.get(e)?.root.visible && (e.headUnder ?? (e.swim && (e.sink || 0) + (e.dive || 0) > HEAD_UNDER))) divers.push(e); }
    for (const e of divers) {
      const at = this.puffAt.get(e);
      if (at === undefined) { this.puffAt.set(e, t + 0.3 + Math.random() * 0.5); continue; }
      if (t < at) continue;
      this.puffAt.set(e, t + BUBBLE_EVERY[0] + Math.random() * (BUBBLE_EVERY[1] - BUBBLE_EVERY[0]));
      const pl = e.depth > 0 ? NaN : pondLevel(game.dells, e.x, e.y), lv = pl === pl ? pl : waterY(e.x, e.y);   // (the level of the water they are in: a dell's pond's own, dells.js)
      const m = A?.models.get(e), head = m?.person?.head, x = me ? nearX(e.x, me.x) : e.x;
      if (head && m.root.visible) head.getWorldPosition(v3); else v3.set(x, lv - SWIM_EYE - (e.sink || 0) - (e.dive || 0) + 0.85, e.y);
      const f = e.face || { x: 0, y: 1 }, n = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        if (B.length >= BUBBLES) B.shift();
        B.push({ x: v3.x + f.x * 0.12 + (Math.random() - 0.5) * 0.06, y: v3.y - 0.05 - i * 0.07, z: v3.z + f.y * 0.12 + (Math.random() - 0.5) * 0.06, vy: 0.5 + Math.random() * 0.3, r: 0.02 + Math.random() * 0.03, ph: Math.random() * 6.28, lv });
      }
    }
    let n = 0;
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      b.y += b.vy * dt; b.vy = Math.min(0.9, b.vy + dt * 0.15);
      if (b.y >= b.lv - 0.04) { this.rippleAt(b.x, b.z, 0.25 + b.r * 4, 0.3, b.lv + 0.012); B.splice(i--, 1); continue; }
      tmp.position.set(b.x + Math.sin(t * 5 + b.ph) * 0.03, b.y, b.z + Math.cos(t * 4.3 + b.ph) * 0.03); tmp.rotation.set(0, 0, 0);
      tmp.scale.set(b.r, b.r * 0.85, b.r); tmp.updateMatrix(); this.bubbleMesh.setMatrixAt(n++, tmp.matrix);
    }
    this.bubbleMesh.count = n;
    this.bubbleMesh.visible = n > 0;   // (none: not even an empty draw call)
    if (n) this.bubbleMesh.instanceMatrix.needsUpdate = true;
    // (the specks: only with the camera under the water; lit by the hour, as the murk)
    const under = !!view.under;
    this.specks.visible = under;
    if (under) {
      const cam = view.camera, U = this.snowU, k = view.underLight ?? 1;
      U.uCam.value.copy(cam.position); U.uTime.value = t; U.uTop.value = (view.uwLv ?? WATER_Y) - 0.05;
      U.uScale.value = view.renderer.getDrawingBufferSize(V2).y * 0.5 / Math.tan(cam.fov * Math.PI / 360);
      U.uColor.value.setRGB(0.35 * k, 0.45 * k, 0.43 * k);
    }
  }

  // ---------- the body (Plan E §5.4) ----------
  // The air outdoors where the player is (°C): the formula of body.js §2.2 without the roof, the fire or the clothes (those
  // are the player's own; for the breath of everyone around, the open air is what counts)
  outdoorAir(game) {
    const p = game.player, D = game.days, gen = game.world?.gen;
    if (!p || !D || !gen) return null;
    const c = climate(p.x, p.y, gen.seed, (this.airC ||= {})), w = D.weatherHere;
    let a = TEMP.base + (c.Tl - TEMP.tlRef) * TEMP.tlScale + (SEASON_C[D.localSeason] || 0) + TEMP.dayAmp * Math.cos(2 * Math.PI * (D.localHour - TEMP.warmHour) / 24) + (WEATHER_C[w] || 0);
    if (w === 'nieve') a = Math.min(a, TEMP.snowCap);
    return Number.isFinite(a) ? a : null;
  }
  // Breath in the cold and drops from the soaked: for every person the actors draw (the player, the others, the
  // neighbours), from what each one's body says (actors.js m.surf: body.surface(), RemotePlayer.grime)
  updateBody(game, scene, playing, dt, t) {
    const view = this.view, A = view.actors, me = game.player, P = this.puffs, D = this.falling;
    const live = playing && !!A && !!me && !view.cave && scene === game.world;
    if (live && t - this.airAt >= AIR_EVERY) { this.airAt = t; this.air = this.outdoorAir(game); }
    if (live) {
      const cold = PUFFS_ON && this.air !== null && this.air < PUFF_AIR, wo = view.world;
      for (const [e, m] of A.models) {
        if (cold && (m.horse || m.root.userData?.horse) && m.root.visible) this.horseBreath(game, e, m, me, t);
        if (m.kind !== 'person' || !m.root.visible || !m.person) continue;
        const x = nearX(e.x, me.x), d = Math.hypot(x - me.x, e.y - me.y), S = m.surf;
        const inWater = e.swim || e.depth > 0.5 || e.pose?.kind === 'bath' || e.bathing;
        // breath: outdoors (the player: not indoors; the others: not on a tile under a roof), head out of the water
        // (not your own in first person: the puff would fill the view)
        // (the roof is looked up only when a puff is due: no key string per person per frame)
        if (cold && d < PUFF_R && !inWater && !(e === me && view.first)) {
          const at = this.breathAt.get(e);
          if (at === undefined) this.breathAt.set(e, t + Math.random() * PUFF_EVERY);
          else if (t >= at) {
            this.breathAt.set(e, t + PUFF_EVERY * (0.85 + Math.random() * 0.3));
            if (!(e === me ? game.indoors : wo?.regionOf?.has(`${Math.floor(e.x)},${Math.floor(e.y)}`))) this.puff(m, t);
          }
        }
        // drops: soaked, out of the water
        if (DRIPS_ON && S && S.wet >= DRIP_WET && d < DRIP_R && !inWater) {
          let acc = (this.dripAcc.get(e) || 0) + dt * DRIP_RATE * (0.6 + 0.4 * S.wet);
          for (; acc >= 1; acc--) this.drip(m, scene);
          this.dripAcc.set(e, acc);
        }
      }
    } else { if (P.length) P.length = 0; if (D.length) D.length = 0; }
    // the puffs: from the mouth, forward and a little up, growing and fading
    const fade = this.breath.geometry.attributes.fade;
    qCam.copy(view.camera.quaternion);
    let n = 0;
    for (let i = 0; i < P.length; i++) {
      const q = P[i], k = (t - q.t0) / PUFF_LIFE;
      if (k >= 1 || k < 0) { P.splice(i--, 1); continue; }
      const e = Math.sqrt(k);
      tmp.position.set(q.x + q.fx * 0.28 * e, q.y + 0.12 * k, q.z + q.fz * 0.28 * e);
      tmp.quaternion.copy(qCam).multiply(qRoll.setFromAxisAngle(ZAX, q.roll + k));
      tmp.scale.setScalar((0.08 + 0.36 * e) * (q.big || 1)); tmp.updateMatrix();
      fade.array[n] = Math.min(1, k / 0.1) * (1 - k) * Math.sqrt(1 - k);   // (thinner was lost against snow and a night sky)
      this.breath.setMatrixAt(n++, tmp.matrix);
    }
    this.breath.count = n; this.breath.visible = n > 0;
    if (n) { this.breath.instanceMatrix.needsUpdate = true; fade.needsUpdate = true; }
    this.updateLeaks(game, scene, live, dt, t);
    // the drops: falling until the ground they were above
    let k = 0;
    for (let i = 0; i < D.length; i++) {
      const q = D[i];
      q.vy -= 9.8 * dt; q.y += q.vy * dt;
      if (q.y <= q.gy) { D.splice(i--, 1); if (q.leak) this.splash(q); continue; }
      tmp.position.set(q.x, q.y, q.z); tmp.rotation.set(0, 0, 0); tmp.scale.set(q.leak ? 0.42 : 1, q.leak ? Math.max(0.8, Math.min(3, -q.vy)) : 1.8, q.leak ? 0.42 : 1); tmp.updateMatrix();
      this.drips.setMatrixAt(k++, tmp.matrix);
    }
    this.drips.count = k; this.drips.visible = k > 0;
    if (k) this.drips.instanceMatrix.needsUpdate = true;
  }
  // The leaks of a worn roof while it rains (wear.js says which, near the player): drops from the boards to the floor, each
  // from its place in the tile, and the floor wet under them. It grows while it drips and dries when it stops
  updateLeaks(game, scene, live, dt, t) {
    const W = game.wear, on = live && W?.raining, L = on ? W.leaks : NO_LEAKS, S = this.leakAt;
    for (const q of L) {
      const k = q.x + ',' + q.y;
      let e = S.get(k);
      if (!e) { const a = ihash(q.x, q.y, 71), b = ihash(q.x, q.y, 72); S.set(k, (e = { x: q.x, y: q.y, dx: 0.25 + 0.5 * a, dz: 0.25 + 0.5 * b, t: t + a, wet: 0, on: 0 })); }
      e.on = t;
      if (t < e.t) continue;
      e.t = t + 0.4 + 0.9 * Math.random();
      const x = nearX(q.x + e.dx, game.player.x) + (Math.random() - 0.5) * 0.05, z = q.y + e.dz + (Math.random() - 0.5) * 0.05, gy = this.view.groundY(scene, x, z);
      if (this.falling.length >= DRIPS) this.falling.shift();
      this.falling.push({ x, z, y: gy + LEAK_H, vy: 0, gy, leak: true, d: q.d });
    }
    if (!S.size) { if (this.pools.visible) { this.pools.visible = false; this.pools.count = 0; } return; }
    let n = 0;
    for (const [k, e] of S) {
      const wet = t - e.on < 1;
      e.wet = Math.max(0, Math.min(1, e.wet + (wet ? dt / 25 : -dt / 60)));
      if (!live || (!wet && e.wet <= 0)) { S.delete(k); continue; }
      if (n >= LEAKS) continue;
      const x = nearX(e.x + e.dx, game.player.x), z = e.y + e.dz, r = 0.05 + 0.2 * Math.sqrt(e.wet);
      tmp.position.set(x, this.view.groundY(scene, x, z) + 0.012, z); tmp.rotation.set(0, (e.dx * 37) % 6.28, 0); tmp.scale.set(r, 1, r * 0.86); tmp.updateMatrix();
      this.pools.setMatrixAt(n++, tmp.matrix);
    }
    this.pools.count = n; this.pools.visible = n > 0;
    if (n) this.pools.instanceMatrix.needsUpdate = true;
  }
  // A drop of a leak on the floor: a small ring and two droplets
  splash(q) {
    this.rippleAt(q.x, q.z, 0.07, 0.5, q.gy + 0.016);
    for (let i = 0; i < 2 && this.falling.length < DRIPS; i++) this.falling.push({ x: q.x + (Math.random() - 0.5) * 0.06, z: q.z + (Math.random() - 0.5) * 0.06, y: q.gy + 0.01, vy: 0.7 + Math.random() * 0.5, gy: q.gy });
    if (q.d < 7) Audio.drip(1 - q.d / 7);
  }
  // A horse's breath in the cold (Plan F phase 2): its own one (an animal model) or the one under a rider (m.horse); harder
  // and more often while it gallops or is winded (actors.js m.hs, m.gallopK). Not the one you ride in first person; none with
  // ?vinculo=0
  horseBreath(game, e, m, me, t) {
    const h = m.horse || m.root, u = h.userData, head = u?.head;
    if (!head || !h.visible || (e === me && this.view.first) || game.horse?.off) return;
    const x = nearX(e.x, me.x), d = Math.hypot(x - me.x, e.y - me.y);
    if (d > PUFF_R || e.depth > 0.9 || (e === me && game.indoors)) return;
    const key = m.horse ? m : e, at = this.breathAt.get(key), hard = (m.hs?.winded || 0) > 0.3 || (m.gallopK || 0) > 0.5 || (m.speed || 0) > 4.5;
    if (at === undefined) { this.breathAt.set(key, t + Math.random() * HORSE_PUFF); return; }
    if (t < at) return;
    this.breathAt.set(key, t + (hard ? HORSE_PUFF_HARD : HORSE_PUFF) * (0.85 + Math.random() * 0.3));
    if (this.puffs.length >= PUFFS) return;
    head.getWorldDirection(V3B);
    const l = Math.hypot(V3B.x, V3B.z) || 1, fx = V3B.x / l, fz = V3B.z / l;
    head.localToWorld(v3.set(0, -0.22, 0.36));
    this.puffs.push({ x: v3.x + fx * 0.05, y: v3.y - 0.02, z: v3.z + fz * 0.05, fx: fx * (hard ? 1.5 : 1.15), fz: fz * (hard ? 1.5 : 1.15), roll: Math.random() * 6.28, t0: t, big: hard ? 1.5 : 1.25 });
  }
  // One puff from this person's mouth (their head bone, forward of it, where they face)
  puff(m, t) {
    const P = m.person;
    if (!P.head || this.puffs.length >= PUFFS) return;
    P.head.getWorldPosition(v3);
    const yaw = (m.root.rotation.y || 0) + (P.root.rotation.y || 0), fx = Math.sin(yaw), fz = Math.cos(yaw);
    this.puffs.push({ x: v3.x + fx * 0.13, y: v3.y + 0.02, z: v3.z + fz * 0.13, fx, fz, roll: Math.random() * 6.28, t0: t });
  }
  // One drop from this person: from the hands or the hem, round the body, falling to the ground under it
  drip(m, scene) {
    if (this.falling.length >= DRIPS) this.falling.shift();
    const o = m.root.position, h = m.person.height || 1.7, a = Math.random() * Math.PI * 2, r = 0.16 + Math.random() * 0.1;
    const x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r;
    this.falling.push({ x, z, y: o.y + h * (0.32 + Math.random() * 0.25), vy: -0.3 * Math.random(), gy: this.view.groundY(scene, x, z) });
  }

  // ---------- textos flotantes ----------
  updateFloaters(game, playing) {
    const list = playing ? game.gather.floaters : [], seen = new Set(), cam = this.view.camera, w = innerWidth, h = innerHeight;
    for (const f of list) {
      seen.add(f);
      let el = this.tags.get(f);
      if (!el) { el = document.createElement('div'); el.className = 'floater'; el.textContent = f.text; el.style.color = f.color; this.layer.appendChild(el); this.tags.set(f, el); }
      // (over the player's own head when it rose where they stand: a tall body's or a child's, not at a fixed 2.1 m)
      const pm = this.view.actors?.player, pl = game.player, by = pm?.person?.head && pl && Math.hypot(f.x - pl.x, f.y - pl.y) < 0.8 ? (pm.person.head.getWorldPosition(v3), v3.y + 0.42) : this.view.groundY(game.scene, f.x, f.y) + 2.1;
      const y = by + (f.row || 0) * 0.32 + f.t * 0.6;
      v3.set(f.x, y, f.y).project(cam);
      el.style.transform = `translate(${((v3.x + 1) / 2) * w}px, ${((1 - v3.y) / 2) * h}px) translate(-50%, -50%)`;
      el.style.opacity = String(Math.min(1, 2.5 - f.t * 1.8));
    }
    for (const [f, el] of this.tags) if (!seen.has(f)) { el.remove(); this.tags.delete(f); }
  }
  // The lines people say (social.js): a bubble over each one's head, following them (in the layer of the floating texts).
  // Made when the line is said, measured once; each frame, one projection and one transform. Far away (> 20 tiles) or
  // behind the camera, hidden. Two that would overlap on screen: the newer one goes up over the older one, and the name
  // labels of the other players are kept clear too (theirs goes over their label, without a name: the label says it).
  // How far each one went up (b.lift) only grows while it lasts, easing in: one that goes away never makes the others jump
  updateBubbles(game, playing) {
    const S = game.social, list = playing && S ? S.bubbles : [], els = (this.bubbleEls ||= new Map());
    if (!list.length && !els.size) return;
    const cam = this.view.camera, w = innerWidth, h = innerHeight, me = game.player, A = this.view.actors, put = [];
    const now = performance.now(), dt = Math.min(0.1, (now - (this.bubbleT ?? now)) / 1000), ease = Math.min(1, dt / 0.15);
    this.bubbleT = list.length ? now : undefined;
    const seen = new Set();
    // (the other players' labels in sight: obstacles)
    if (list.length && game.live?.peers) for (const peer of game.live.peers.values()) {
      const m = peer.entity && A?.models.get(peer.entity), tag = m?.tag;
      if (!tag || !m.root.visible || !tag.visible) continue;
      tag.getWorldPosition(v3); const top = v3.y + tag.scale.y / 2;
      v3.project(cam); if (v3.z > 1) continue;
      const cx = ((v3.x + 1) / 2) * w, cy = ((1 - v3.y) / 2) * h;
      tag.getWorldPosition(v3); v3.y = top; v3.project(cam);
      const th = Math.max(4, 2 * (cy - ((1 - v3.y) / 2) * h)), tw = th * tag.scale.x / tag.scale.y;
      put.push([cx - tw / 2, cy - th / 2, tw, th]);
    }
    for (const b of list) {
      const e = b.e, x = me ? nearX(e.x, me.x) : e.x, m = A?.models.get(e);
      let el = els.get(b);
      if (!el) {
        el = document.createElement('div'); el.className = 'say-bubble' + (b.mine ? ' mine' : '');
        if (b.name && !m?.tag) { const n = document.createElement('b'); n.textContent = b.name; el.append(n); }
        el.append(b.text);
        this.layer.appendChild(el); els.set(b, el);
        b.w = el.offsetWidth; b.h = el.offsetHeight;
      }
      seen.add(b);
      const P = m?.person, far = me && Math.hypot(x - me.x, e.y - me.y) > 20;
      if (P?.head && m.root.visible) {
        P.head.getWorldPosition(v3); v3.y += 0.36;
        if (m.tag?.visible) { const y = v3.y; m.tag.getWorldPosition(v3); v3.y = Math.max(y, v3.y + m.tag.scale.y / 2 + 0.06); }   // (over their label)
      } else v3.set(x, this.view.groundY(game.scene, x, e.y) + 1.9, e.y);
      v3.project(cam);
      if (far || v3.z > 1) { if (!b.off) { b.off = true; el.style.visibility = 'hidden'; } continue; }
      if (b.off) { b.off = false; el.style.visibility = ''; }
      // (kept inside the screen: a person at the edge has their bubble a little to the side, never cut)
      const sx = Math.max(6, Math.min(w - b.w - 6, ((v3.x + 1) / 2) * w - b.w / 2)), nat = ((1 - v3.y) / 2) * h - b.h - 9;
      let sy = nat - (b.lift || 0);
      for (const o of put) if (sx < o[0] + o[2] && sx + b.w > o[0] && sy < o[1] + o[3] && sy + b.h > o[1]) sy = o[1] - b.h - 4;
      const need = Math.max(0, nat - sy);
      if (b.lift === undefined) b.lift = need;   // (a new one: it is still fading in, so straight there)
      else if (need > b.lift) b.lift += (need - b.lift) * ease;
      sy = Math.max(6, nat - b.lift);
      put.push([sx, sy, b.w, b.h]);
      el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
      el.style.opacity = String(Math.max(0, Math.min(1, b.t / 0.15, (b.life - b.t) / 0.4)));
    }
    for (const [b, el] of els) if (!seen.has(b)) { el.remove(); els.delete(b); }
  }

}

