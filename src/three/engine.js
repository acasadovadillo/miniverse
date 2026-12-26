// Dibujo del juego en 3D. Cada fotograma copia el estado del juego (el mundo por trozos, lo construido, las
// personas, los animales, los efectos) a una escena de Three.js y la pinta desde una cámara que orbita
// alrededor del jugador: gira (← →), se inclina de ras de suelo a casi cenital (↑ ↓) y se acerca o aleja
// (+ −), siempre con aceleración y frenado suaves. No atraviesa el suelo y, si una casa se pone entre ella y
// el jugador, sube lo justo para verlo por encima del tejado. El sol sigue la hora del juego (y la luna de
// noche), el cielo tiene nubes, y hay lluvia, nieve, tormentas y niebla según el tiempo.
import { TOWER_CUT, modelMats } from './models.js';
import { baseMaterials } from './build3d.js';
import { tintMats } from './tints.js';
import { SURF } from './surface3d.js';
import { photoBases } from './textures.js';
import * as THREE from 'three';
import { Outline } from './outline.js';
import { AimDot } from '../ui/aimdot.js';
import { AnimalMarks } from './animalmarks.js';
import { CAM, aimCenter, closeView, PITCH, DIST, LOOK, ARCH, SHOULDER } from '../camera.js';
import { keys } from '../input.js';
import { setViewAngle } from '../iso.js';
import { CENTER } from '../world/village.js';
import { CHUNK } from '../world/gen.js';
import { Settings, GFX, BLOOM_K } from '../settings.js';
import { paneFrame } from './glass3d.js';
import { Terrain, WATER_Y, WET, RAIN, CAUST, PUDDLE, groundDetail } from './terrain.js';
import { PuddleFx, PUDDLES_ON } from './puddles3d.js';
import { PondFx } from './ponds3d.js';
import { inside as inDell } from '../dells.js';
import { B, climate } from '../world/biomes.js';
import { apagada } from '../opciones.js';
import { Audio } from '../audio.js';
import { PAL } from '../arte.js';
import { World3D } from './world3d.js';
import { safeCompileAsync } from './safecompile.js';
import { Actors, toolModel, swingArm, pullBow, wearLook, gunParts } from './actors.js';
import { wearStage } from '../worntool.js';
import { ITEMS } from '../items.js';
import { Fx } from './fx.js';
import { ArrowsView } from './arrows.js';
import { GutView } from './gut3d.js';
import { LooseBigView } from './loosebig3d.js';
import { WreckView } from './wreck3d.js';
import { ShedView } from './sheds3d.js';
import { LiftView } from './lift3d.js';
import { KillView } from './kill3d.js';
import { LandTint } from './landtint3d.js';
import { Tracks3D } from './tracks3d.js';
import { Landmarks } from './landmarks3d.js';
import { RoutineView } from './routine3d.js';
import { TradeView } from './trades3d.js';
import { VisitorsView } from './visitors3d.js';
import { Fauna3D } from './fauna3d.js';
import { BusinessView } from './business3d.js';
import { FestiveView } from './festive3d.js';
import { LungeView } from './lunge3d.js';
import { FairView } from './fair3d.js';
import { InnView } from './inn3d.js';
import { LotsView } from './lots3d.js';
import { HamletHousesView } from './hamlethouses3d.js';
import { EncounterView } from './encounters3d.js';
import { LawView } from './poster3d.js';
import { TableView } from './tg3d.js';
import { routeGround } from './route3d.js';
import { Glow } from './glow.js';
import { prewarmKit } from './kit3d.js';
import { prewarmSite } from './site3d.js';
import { carriedView, pushedView } from './carry3d.js';
import { Cave3D } from './cave3d.js';
import { SunShadow } from './sunshadow.js';
import { setRenderer as contactRenderer, contactOn, contactSun, contactRestored } from './contact3d.js';
import { TONE_MAPPING, CURVA, lightAt, toneOut, GRADING, GRADE, gradeAt } from './look.js';
import { preloadPhotos, photosSettled } from './photos.js';
import { trackVram, vramLost } from './vram.js';
import { warmObjects } from './warmup.js';
import { peopleRenderer, peopleOn, peopleFrame, peopleRestored } from './peoplelight.js';
import { FeetShadow } from './feetshadow.js';
import { lightRoom, areaVersion, LIGHT_BOXES } from '../structure.js';
import { VehiclesView } from './vehicles3d.js';
import { reportFault } from '../faults.js';
import { vaultTilt } from '../speedvault.js';
import { UP_H } from '../world/storey.js';
import { Rainbow } from './rainbow3d.js';
import { Bloom } from './bloom.js';
import { SSAO } from './ssao.js';
import { Reflections, REFL_ON } from './reflect3d.js';
import { waterY } from '../world/rivers.js';
// Bloom (?bloom=0: none, as before; ?q=low: none either): the glow pass after the frame, three/bloom.js; how strong, from the
// settings (GFX.bloom). With it on, the Low preset also halves the sun's shadow map (at once: shadowSize)
const BLOOM = !apagada('bloom');
const RAINBOW = !apagada('arcoiris');   // (?arcoiris=0: no rainbow after the rain)
const MOON_PHASES = !apagada('fasesluna');   // (?fasesluna=0: the full moon every night, as before; time.js moonPhase)
const DAY_LENGTH = !apagada('duraciondia');   // (?duraciondia=0: the old fixed day, time.js DAY_LENGTH: the moon's lit side as before)
const DEG = Math.PI / 180, SIN50 = Math.sin(50 * DEG);   // (the sun's height at noon: 50° is the old sky's, time.js FIXED_SUN)
const FIXED_SUN = { rise: 6, set: 20, len: 14, noon: 13, peak: 50 };   // (no game yet: the old fixed day)
const OUTLINE = apagada('contorno');   // (?contorno=0: the yellow outline of before, in place of the white dot)

const LOW_Q = new URLSearchParams(location.search).get('q') === 'low';
const SKY_LAST = 1e6;   // orden de dibujo del cielo (ver makeSky)

// Las luces de cerca (hogares, antorchas…) son siempre las mismas seis (ver makeLights), y Three las calcula en cada
// píxel aunque estén apagadas (de día) o el píxel quede fuera de su alcance: buena parte del trabajo de la
// gráfica. Aquí, cada una se salta donde no da luz (su color, ya con la distancia, es cero): sale lo mismo, porque
// lo que se saltaba sumaba cero. (Antes de que se compile ningún material: el trozo es común a todos.)
// And each one only where it really reaches (structure.js lightRoom): a light inside a closed room does not go through its
// walls, its roof or its floor, only out of its open doors and windows. POINT_ROOMS: per light, LIGHT_BOXES boxes of the world
// (two vec4 each: x0 h0 y0 on, x1 h1 y1 soft), shared by every material (the same Vector4s in all their uniforms: ShaderLib's
// array is copied, not its items); with its first box off, the light lights all round as before. The point of the pixel in the
// world comes from the view one (the view matrix has no scale). ?roomlight=0: no clipping, as before
const ROOM_LIGHT = !apagada('roomlight'), ROOM_W = LIGHT_BOXES * 2;
export const POINT_ROOMS = Array.from({ length: 6 * ROOM_W }, () => new THREE.Vector4());
{
  const C = THREE.ShaderChunk, from = C.lights_fragment_begin.indexOf('for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {'), call = '\t\tRE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const head = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )\n', top = C.lights_fragment_begin.indexOf(head);
  const at = C.lights_fragment_begin.indexOf(call, from);
  const clip = ROOM_LIGHT ? '\t\tif ( directLight.visible ) { float lrK = pointRoomK( UNROLLED_LOOP_INDEX, lrP ); directLight.color *= lrK; directLight.visible = lrK > 0.0; }\n' : '';
  if (from >= 0 && at > from && top >= 0 && top < from) {
    const L = C.lights_fragment_begin, pos = ROOM_LIGHT ? '\tvec3 lrP = ( vec4( geometryPosition - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz;\n' : '';
    C.lights_fragment_begin = L.slice(0, top + head.length) + pos + L.slice(top + head.length, at) + clip + '\t\tif ( directLight.visible ) ' + call.trimStart() + L.slice(at + call.length);
    if (ROOM_LIGHT) {
      C.lights_pars_begin += `
#if NUM_POINT_LIGHTS > 0
uniform vec4 pointRooms[ NUM_POINT_LIGHTS * ${ROOM_W} ];
float pointRoomK( const in int i, const in vec3 p ) {
	if ( pointRooms[ i * ${ROOM_W} ].w < 0.5 ) return 1.0;
	float k = 0.0;
	for ( int b = 0; b < ${LIGHT_BOXES}; b ++ ) {
		vec4 lo = pointRooms[ i * ${ROOM_W} + b * 2 ], hi = pointRooms[ i * ${ROOM_W} + b * 2 + 1 ];
		if ( lo.w < 0.5 ) break;
		float d = length( max( max( lo.xyz - p, p - hi.xyz ), 0.0 ) );
		k = max( k, hi.w > 0.0 ? 1.0 - smoothstep( 0.0, hi.w, d ) : step( d, 0.0 ) );
	}
	return k;
}
#endif`;
      for (const S of Object.values(THREE.ShaderLib)) if (S.uniforms?.pointLights) S.uniforms.pointRooms = { value: POINT_ROOMS };
    }
  } else console.warn('Luces de cerca: el trozo de Three ha cambiado y no se ahorran');
}

const ROOM_EVERY = 250;   // ms (see lightBoxes)
// Three sends a uniform array again each time the material changes (its single values it keeps, the arrays not): with a light near,
// pointRooms (6 lights × LIGHT_BOXES × 2 vec4: 288 numbers) and the sun's shadow matrices went for each of some 260 draws a frame, a
// third of the frame's JavaScript in the village, most of it waiting on the graphics process. A program keeps what it was given last:
// the same numbers are not sent to it again. Each program once, as it appears (draw; a look at the list each frame: some come as others go)
const KEEP_ARRAYS = ['pointRooms', 'directionalShadowMatrix'], keptProgs = new WeakSet();
// (only once the graphics card has made it: getUniforms on one still compiling waits for it there and then, so a program asked
// ahead by gate or prepare, KHR_parallel_shader_compile, stalled this frame anyway, 50-250 ms on the Air while riding. One drawn
// meanwhile sends its arrays as before; the next frame after it is ready keeps them)
function keepArrays(renderer) {
  for (const p of renderer.info.programs || []) {
    if (keptProgs.has(p) || !ready(p)) continue;
    keptProgs.add(p);
    const map = p.getUniforms().map;
    for (const id of KEEP_ARRAYS) if (typeof map[id]?.setValue === 'function' && map[id].size) keepLast(map[id]);
  }
}
function keepLast(u) {
  const send = u.setValue;
  let last = null;
  u.setValue = function (gl, v, tex) {
    const n = Math.min(v?.length || 0, this.size);
    let same = !!last, i = 0;
    last ||= new Float64Array(this.size * 16);
    for (let k = 0; k < n; k++) {
      const e = v[k], a = e.elements;
      if (a) { for (let j = 0; j < 16; j++, i++) if (last[i] !== a[j]) { same = false; last[i] = a[j]; } }
      else {
        if (last[i] !== e.x) { same = false; last[i] = e.x; }
        if (last[i + 1] !== e.y) { same = false; last[i + 1] = e.y; }
        if (last[i + 2] !== e.z) { same = false; last[i + 2] = e.z; }
        if (last[i + 3] !== e.w) { same = false; last[i + 3] = e.w; }
        i += 4;
      }
    }
    if (!same) send.call(this, gl, v, tex);
  };
}
const SWIM_EYE = 0.7;   // (ver feetY)
const NECK_BEND = { fwd: 0.08, down: 0.04 };   // m the eyes go forward and down looking straight down, from your own eyes (firstPerson)
// How upright the trunk must be (the neck over the chest: 1 straight up, 0 flat) for the eyes to go forward along the view;
// lying, that "forward" is over your own chest and shoulders, so the eyes stay at the head (firstPerson)
const UPRIGHT = [0.3, 0.7];
// ...and there they go from the head's joint to where the eyes are, in the head's own frame (m up it, m out of the face)
const LIE_EYE = { up: 0.07, out: 0.09 };
const UP_N = new THREE.Vector3(), UP_T = new THREE.Vector3();
// How far the camera sees: 420 m as made, with Ajustes' view distance (Near 320, Far 525: always past where the haze closes and
// the landmarks over it, landmarks3d.js lmFar × 2.1); under the water, only to the end of the fog
const farPlane = () => Math.max(320, 420 * GFX.viewK);
// Diving (docs/planes/gta/PLAN-D-barras-buceo.md §4.3; ?buceo=0 turns it off: no underwater camera, as before). With the
// head under the water (p.headUnder, entities.js), the camera follows the diver close and level; with the camera itself
// under it, the view goes under (updateUnder): murk fog and background, no sky, less sun, caustics on the bed, everything
// far hidden and not updated, the sound muffled. UW_*: the murk colours (sea and lake, linear) and how bright they are by
// day and by night, how long the change lasts when crossing the surface (s) and the tint of the sky light down there
const DIVING = !apagada('buceo');
const UW_SEA = new THREE.Color(PAL.agua.bajo), UW_LAKE = new THREE.Color(PAL.agua.bajoLago), UW_HEMI = new THREE.Color('#6ab0c0');
const UW_DAY = 2.4, UW_NIGHT = 0.16, UW_EASE = 0.3;
const UW_MURK = new THREE.Color(), UW_OUT = new THREE.Color(), UW_C = {};
// (the player's head under the water: the getter of entities.js, or the same rule for one from before it)
const headUnder = p => !!p && (p.headUnder ?? (!!p.swim && (p.sink || 0) + (p.dive || 0) > 0.42));

// The shoulder camera (shoulder): how far back (m) on foot, inside, in a cave, riding, drawing the bow and diving; how far to the
// right of the head and how far over it; its field of view; how far it looks up and down; the ceiling inside a house over
// the feet; what it keeps from what is in the way; how often the colliders round it are looked for (s)
// The shoulder camera steering with the player (steer): the arrows' hand wins while held and this long (s) after; only going
// within this angle (rad) of its forward; from this speed (m/s), at full rate from that one; the rate (1/s) per rad off, never
// past max (rad/s); how fast that rate eases in, and out when it stops (1/s: out, at most max / easeOut rad more)
const STEER = { hand: 1.5, cone: Math.PI / 3, minSpeed: 0.5, fullSpeed: 3.4, gain: 1.6, max: 1.0, ease: 4, easeOut: 10 };
// The third-person cameras against the layered ground (relief, dells, mesas: terrain.heightAt, the mesh): along the arm, every
// step m, the camera keeps margin m over the highest ground within r m round it (r grows from 0 at the pivot to full at
// grow m out), so the lens never sits against a sinkhole's wall or a mesa's cliff, where a margin straight down was a few cm
// across the slope and the near plane cut into it. Off with ?relieve=0 (as the dells and mesas: the arm as before)
const ARM_GROUND = !apagada('relieve');
// Cheaper (about 35 heightAt a frame for the 22 m arm, not 220): every step m only for the first near m, then every far m
// (both on the step grid); the four side probes where this sample or the last one is under watch m of clearance (more when
// the arm is steep: what a far step and r can hide) and on the last lens m before the end, where the camera sits; a crossing
// found coarse or straight down, or the probes coming on after a sample without them, is walked again every step m with
// them from a step before (back: what r reaches along the arm), so the reach is the one walking it all so gave. The reach is
// kept for up to keep calls while the pivot moves under still m and the arm turns under turn (cos of 0.5°)
const ARM = { step: 0.5, r: 0.5, grow: 1.5, near: 4, far: 1.5, watch: 1.5, lens: 1, still: 0.03, turn: Math.cos(0.5 * Math.PI / 180), keep: 8 };
// The ground straight under the arm on that grid (ARM.step m up to ARM.near, then ARM.far m), looked up once a frame for an arm
// (from, dir) and shared by clearance and armWalk (armGm): at most n samples (DIST.max 46 m: 36)
const CAM_TILES = 128;   // (camGround's tiles kept for a frame, by a hash of their place: a power of 2)
const ARM_G = { nearN: Math.round(ARM.near / ARM.step), n: 64 };
// Riding, driving or sailing (shoulder; vehicles3d.js): where the pivot and the arm will be in s seconds, going and turning as
// now, is looked at too (a sample every m along it, margin m over the ground), and the arm starts to come in towards that
// (rate /s, never under min for it) before the dell's rim or the mesa's wall gets there, not all at once in one frame. Only
// for ground over rise m higher than under the pivot (on the flat, looking up, nothing changes), and only from this speed
// (m/s) or turn (rad/s)
const AHEAD = { s: 0.8, margin: 0.4, rate: 5, min: 1.2, rise: 0.5, speed: 1.5, turn: 0.3, turnMax: 0.8, smooth: 10 };
// A long gun from your own eyes (gunView): where its grip is in the camera's frame [right, up, back (+) or ahead (-)] and its
// turn [up, left, roll] low at the hip, aimed (the front sight on the middle of the view: its height, adsRifle or adsShot)
// and loading; the kick's push back (m) and lift (rad). Aimed, the muzzle is tipped up adsTilt rad about the front sight (post:
// how far ahead of the grip the rifle's post and the shotgun's bead are, actors.js gunModel), so the sight stays on the middle
// of the view and the dark action drops under it with the barrel seen running up to the sight, not the action's back end
// filling the middle of the screen
const VM_GUN = { hip: [0.2, -0.2, -0.32, -0.16, 0.1, 0], ads: [0, 0, -0.36, 0, 0, 0], adsShot: -0.026, adsRifle: -0.037, adsTilt: 0.04, postShot: 0.79, postRifle: 0.87, load: [0.08, -0.22, -0.42, 0.12, 0.2, 0.5], kickBack: 0.07, kickUp: 0.14 };
const SH = { dist: 3.3, inside: 2.2, cave: 2.4, ride: 4.6, aim: 1.9, dive: 3, side: 0.55, sideIn: 0.38, over: 0.12, fov: 55, ceiling: 2.5, margin: 0.2, colsS: 0.2, watch: 0.3 };
// The camera's own room by what stands round it (the user, 2026-12-24: «la cámara se mete en el tronco de un árbol: un plano marrón
// enorme tapa media pantalla»): with a near plane of 0.1 m and the wide view of a phone in landscape, a trunk 0.3 m from the lens
// filled half the screen. So the camera keeps trunk m clear of a round collider (a trunk, a post: their radius is already the
// trunk's and a little), wall m of a box; the shoulder's pivot slides in from the shoulder towards the head when the shoulder
// is against one (gap m: a trunk on one's right no longer puts the pivot inside it); and the high camera, which only kept
// off the ground and the houses, comes in before a trunk too, only where its end is down among the trunks (trunkH m over the
// ground: higher, round the lens there is a crown, faded near it, camFade) and from the trunks of the chunks round that end,
// with no list made (trunkNear). A shrub (col.shrub, world/gen.js) is no trunk: wall m, as before, so the shoulder's camera
// does not pull in or slide off the shoulder at every bush in the scrub
const CAM_ROOM = { trunk: 0.5, wall: 0.12, gap: 0.5, sideStep: 0.05, highStep: 0.15, trunkH: 8, near: 3.5 };
const isTrunk = c => c.r !== undefined && c.top === undefined && !c.low && !c.shrub;   // (a trunk, a post: round, as tall as the camera)
const nearTrunk = (c, x, z, n) => isTrunk(c) && !c.up && c.npc === undefined && !c.vehicle && !c.player && Math.abs(c.x - x) < n && Math.abs(c.y - z) < n;
// Riding on a phone (body.mobile; the user, 2026-12-24: «the view is odd»): a short wide screen with the joystick, the buttons
// and the hotbar along its bottom. Farther back (dist), the pivot dropped from over the head to the rider's middle (drop, m)
// and looked down at a little more (pitch, rad; never lower than low), nearly behind the middle (side), and the view no wider across than hfov°
// (55° up and down on a phone held sideways is 97° across: the horse small and stretched at the edges). Eased in and out (in, /s)
const PHONE_RIDE = { dist: 6.4, drop: 1.05, pitch: 0.14, low: 0.02, side: 0.18, hfov: 78, in: 3 };
// A gun aimed over the shoulder (firearms.js zoomK): the shot goes through the middle of the screen, so the tilt eases to the
// one the guns were tuned on (the desktop's SHOULDER.pitch0 as made). A phone's own tilt (mobile.js PHONE_CAM, 0.36 rad down)
// or its riding one would put the middle of the screen, and the shot, on the ground a few metres ahead
const AIM_PITCH0 = 0.12;
const onPhone = () => typeof document !== 'undefined' && !!document.body?.classList.contains('mobile');

// The jolt's way back: how fast its move (back) and its roll (rollBack) fade, /s; how much the view narrows per m of it (fov°);
// after s seconds it is over (what is left then: under 1/40000 of it)
const JOLT = { back: 18, rollBack: 14, fov: 20, s: 0.6 };
export class View3D {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW_Q, stencil: true, powerPreference: 'high-performance' }));
    safeCompileAsync(r);   // (a material let go while its program is still being made: done, not an error thrown every 10 ms)
    r.msaaOpaque = !LOW_Q;   // (an opaque canvas drawn with MSAA: the people's hair uses alpha-to-coverage only there, three/mh/hair.js hairA2C)
    this.pixelRatio = Math.min(devicePixelRatio, LOW_Q ? 1 : 2);
    r.setPixelRatio(this.pixelRatio);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = TONE_MAPPING;   // (la curva y la exposición de look.js)
    r.toneMappingExposure = CURVA.exp;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.shadowMap.autoUpdate = false;   // lo fijo, solo cuando hace falta; lo que se mueve, en cada fotograma (ver sunshadow.js)
    r.info.autoReset = false;
    trackVram(r.getContext());   // (lo que ocupa en la gráfica, para F3 y el banco: ver vram.js)
    // (las fotos de las texturas, desde ya: llegan mientras se entra con la cuenta, antes de hacer ningún material)
    preloadPhotos();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.3, 420);
    this.camera.layers.enable(2);
    this.clock = new THREE.Clock();
    this.makeSky();
    this.makeLights();
    this.terrain = new Terrain(this.scene);
    contactRenderer(r);   // (la sombra de contacto, solo en este renderer: ver contact3d.js)
    peopleRenderer(r);    // (the people's sky and place, only in this renderer: peoplelight.js)
    this.world = new World3D(this);
    this.actors = new Actors(this);
    this.feet = new FeetShadow(this);   // (the soft dark under the people's and the horses' feet: feetshadow.js)
    // En primera persona, lo que se lleva en la mano se ve abajo a la derecha
    this.viewmodel = new THREE.Group(); this.viewmodel.visible = false; this.scene.add(this.viewmodel);
    this.fx = new Fx(this);
    this.arrows = new ArrowsView(this);
    this.guts = new GutView(this);
    this.looseBig = new LooseBigView(this);   // (a log or a sack on its way down a slope: src/loosebig.js)
    this.wrecks = new WreckView(this);   // (rubble, and the planks off a fence a vehicle broke: src/wreck.js)
    this.sheds = new ShedView(this);   // (the cast antlers of spring: huntcode.js)
    this.lifts = new LiftView(this);   // (the car lifts' carriages and arms, at their height: workshop.js)
    this.kills = new KillView(this);   // (the wolves' kill sites: predators.js)
    this.landTint = new LandTint(this);   // (the village's land on the ground, with B or a shovel in hand: landtint3d.js)
    this.law3d = new LawView(this);   // (the posters on the village's board)
    this.business3d = new BusinessView(this);
    this.festive3d = new FestiveView(this);   // (the winter lights of the plaza: festivals.js)
    this.lunge3d = new LungeView(this);   // (the rope while taming a wild horse: wildhorses.js)
    this.inn3d = new InnView(this);   // (the inn's travellers asleep and the «for sale» board: inn3d.js)
    this.lots3d = new LotsView(this);   // (the signs of the plots for sale: lots3d.js, src/lots.js)
    this.hamletHouses3d = new HamletHousesView(this);   // (the boards of the hamlets' houses for sale: hamlethouses3d.js, src/hamlethouses.js)
    this.fair3d = new FairView(this);   // (the travelling fair's booths: fair.js)
    this.encounters3d = new EncounterView(this);   // (what an encounter on the road has that is not a person: the cart on its side)   // (the goods on sale in the players' shops, and their slates)
    this.tables3d = new TableView(this);   // (the table games: the dice, the tiles, the pot)
    this.routine3d = new RoutineView(this);   // (the neighbours' routines: meals, the card, the windows, the bell)
    this.trades3d = new TradeView(this);      // (their trades at their posts: the anvil, the counter, the rod, the bar…)
    this.visitors3d = new VisitorsView(this);   // (the birds that come down to the garden: src/visitors.js)
    this.fauna3d = new Fauna3D(this);   // (the wild rabbits and the gulls: src/fauna2.js; nothing while ?fauna2=0, as game.fauna2 is null)
    this.landmarks = new Landmarks(this);   // (what stands out far off: landmarks3d.js)
    this.tracks3d = new Tracks3D(this);   // (prints, blood and bent grass on the ground: src/tracks.js, Plan G)
    this.glow = new Glow(this);   // (los halos, las ventanas y los charcos de luz de noche)
    this.vehicles3d = new VehiclesView(this);   // (the motor vehicles near, and the camera of whoever sits in one: vehicles3d.js)
    this.shadows = new SunShadow(this);   // (después de todo lo que se mueve: son sus grupos)
    this.terrain.onReshape = box => this.shadows.stale(false, box);   // (un hoyo nuevo: sus paredes dan sombra)
    this.caves = new Map();       // escena de cueva → su vista
    this.cave = null;
    this.cam = { target: new THREE.Vector3(CENTER.x, 0, CENTER.y), vel: 0, pvel: 0, zvel: 0, pitchNow: null, distNow: null, low: 0 };
    this.ray = new THREE.Vector3(); this.probe = new THREE.Vector3(); this.probe2 = new THREE.Vector3(); this.probe3 = new THREE.Vector3(); this.pdir = new THREE.Vector3(); this.armC = { n: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, max: 0, margin: 0, min: 0, dive: false, scene: null, reach: 0 }; this.armGm = { s: 1, x: NaN, y: 0, z: 0, dx: 0, dy: 0, dz: 0, dive: false, scene: null, g: new Float64Array(ARM_G.n), at: new Int32Array(ARM_G.n) }; this.camT = { s: 1, scene: null, digV: undefined, terrain: null, looks: 0, at: new Int32Array(CAM_TILES), x: new Int32Array(CAM_TILES), z: new Int32Array(CAM_TILES), kind: new Uint8Array(CAM_TILES), v: new Float64Array(CAM_TILES * 6) }; this.armA = { x: NaN, z: NaN, yaw: 0, vx: 0, vz: 0, w: 0, c: 0, r: Infinity, t: 0, skip: false }; this.clC = [0, 1].map(() => ({ n: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, max: 0, inside: null, houses: false, block: false, dive: false, scene: null, reach: 0, blocked: false, ground: false })); this.clR = { reach: 0, blocked: false, ground: false }; this.from = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.frames = 0; this.acc = 0;
    this.drawn = 0;   // fotogramas del mundo pintados (antes del primero, nada espera a sus programas: ver gate)
    // (para F3: lo que ha esperado a sus programas y cuánto, lo que se pintó en el acto por estar cerca, lo que cuesta
    // pedirlos después de entrar y el último programa que llegó al tope sin estar)
    this.gateStats = { held: 0, ms: 0, prep: 0, prepMs: 0, near: 0, askMs: 0, asked: 0, known: 0, top: '' };
    // (si la gráfica pierde el contexto: ver restored)
    canvas.addEventListener('webglcontextrestored', () => this.restored());
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  // Resolución: en Auto empieza al máximo y baja sola si va lento; si no, la que se elija en los ajustes
  resize() {
    const q = Settings.v.scale, fixed = { 1: Math.min(devicePixelRatio, 2), 2: 1, 3: 0.75, 4: 0.5 }[q];
    const auto = !fixed && !LOW_Q;
    if (auto && this.auto === false) { this.scaling = null; this.pixelRatio = Math.min(devicePixelRatio, 2); this.renderer.setPixelRatio(this.pixelRatio); }   // (vuelta a Auto: desde el máximo)
    this.auto = auto;
    if (fixed && fixed !== this.pixelRatio) { this.pixelRatio = fixed; this.renderer.setPixelRatio(fixed); }
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.redraw = true;   // (el lienzo se ha borrado: en la pausa, que se repinte la imagen de detrás; ver Game.render)
    this.renderer.domElement.style.width = innerWidth + 'px';
    this.renderer.domElement.style.height = innerHeight + 'px';
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    if (BLOOM) this.shadowSize();
  }
  // The sun's shadow map's side (px): halved on ?q=low, and on the Low preset with bloom on
  shadowMapPx() { return LOW_Q || (BLOOM && Settings.preset === 'low') ? 1024 : 2048; }
  // The preset changed (Settings.apply, through resize): the shadow map at its new size now, not after a reload. The old one
  // let go; Three makes the new one at the next shadow pass, and what is fixed is painted into it again (sunshadow.js resized)
  shadowSize() {
    const sh = this.sun?.shadow, n = this.shadowMapPx();
    if (!sh || sh.mapSize.x === n) return;
    sh.map?.dispose(); sh.map = null;
    sh.mapSize.set(n, n);
    this.shadows?.resized();
  }

  // ---------- cielo y luz ----------
  makeSky() {
    this.skyU = { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, glow: { value: 1 }, time: { value: 0 }, night: { value: 0 }, moon: { value: 0 }, moonPhase: { value: 0.5 }, moonLit: { value: 1 }, moonFlip: { value: 0 }, cloudy: { value: 0.3 }, cloudK: { value: 1 } };
    if (GRADING) Object.assign(this.skyU, GRADE);   // (the sky is graded with the rest: look.js gradeAt)
    this.moonK = 1;   // (how much the moonlight is scaled by the phase: updateSky)
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform float glow; uniform float time; uniform float night; uniform float moon; uniform float moonPhase; uniform float moonLit; uniform float moonFlip; uniform float cloudy; uniform float cloudK; varying vec3 vDir;
        float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
        float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * n2(p); p *= 2.03; a *= 0.5; } return v; }
        void main(){ vec3 d = normalize(vDir); float h = clamp(d.y, 0.0, 1.0); vec3 c = mix(horizon, top, pow(h, 0.55));
          float s = max(dot(d, sunDir), 0.0); c += vec3(1.0, 0.85, 0.6) * (pow(s, 24.0) * 0.35 + pow(s, 600.0) * 1.5) * glow;
          // Estrellas de noche y la luna (moon: sunDir es ya la dirección de la luna, no la del sol poniéndose): el disco y un
          // halo frío alrededor. Antes de las nubes, que la tapan
          if (night > 0.0) {
            if (d.y > 0.0) { vec2 st = floor(d.xz / (d.y + 0.3) * 160.0); float star = step(0.9975, h2(st)); c += vec3(star) * night * 0.9 * smoothstep(0.05, 0.3, d.y); }
            float mo = dot(d, sunDir), disk = smoothstep(0.99935, 0.99965, mo);
            // (its phase: the disk as a ball lit from the side the sun is on, moonPhase 0 new, 0.5 full; waxing, lit on
            // the right, on the left in the south: moonFlip turns the lit side half round the disk. The dark side keeps a faint
            // earthshine; the halo dims with how much is lit)
            if (disk > 0.0 && moonLit < 0.999) {
              vec3 rt = normalize(cross(sunDir, vec3(0.0, 1.0, 0.0))), up = cross(rt, sunDir);
              vec2 q = vec2(dot(d, rt), dot(d, up)) / 0.033;
              vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
              float th = moonPhase * 6.2831853, fl = moonFlip * 3.1415927;
              disk *= mix(0.05, 1.0, smoothstep(-0.12, 0.04, dot(n, vec3(sin(th) * cos(fl), sin(th) * sin(fl), -cos(th)))));
            }
            c += vec3(0.82, 0.87, 1.0) * (disk * 1.4 + pow(max(mo, 0.0), 60.0) * 0.10 * (0.2 + 0.8 * moonLit)) * night * moon;
          }
          if (d.y > 0.0) {
            vec2 uv = d.xz / (d.y + 0.12) * 1.3 + vec2(time * 0.006, time * 0.003);
            float cl = smoothstep(0.62 - cloudy * 0.3, 0.86 - cloudy * 0.2, fbm(uv)), shade = smoothstep(0.55, 0.95, fbm(uv * 1.3 + 4.0));
            vec3 cc = mix(vec3(1.0, 0.98, 0.95), vec3(0.62, 0.66, 0.74), shade * (0.6 + cloudy * 0.4)) * mix(1.0, 0.2, night) * cloudK;
            c = mix(c, cc, cl * smoothstep(0.0, 0.22, d.y) * 0.9);
          }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    // (después de todo lo opaco y en el fondo de verdad: así la gráfica solo pinta las nubes donde se ve cielo, en vez
    // de en toda la pantalla para que luego lo tape el suelo; antes de lo transparente, que se mezcla con él)
    this.sky.renderOrder = SKY_LAST;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.scene.fog = new THREE.Fog('#c9d2d0', 60, 150);
  }
  makeLights() {
    const sun = (this.sun = new THREE.DirectionalLight('#fff0d8', 2.8));
    sun.castShadow = true;
    const n = this.shadowMapPx();
    sun.shadow.mapSize.set(n, n);
    // (de profundidad, lo justo alrededor de lo que se ve: lo que está más lejos hacia el sol no da sombra aquí)
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 18, far: 84 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun, sun.target);
    this.hemi = new THREE.HemisphereLight('#dcebff', '#6a7f48', 0.9);
    this.scene.add(this.hemi);
    // Luces de cerca (hogares, antorchas, lámparas, candelabros, cristales): siempre las mismas, que se
    // reparten cada fotograma entre las fuentes más cercanas (así el número de luces no cambia nunca)
    this.pool = Array.from({ length: 6 }, () => { const l = new THREE.PointLight('#ffb870', 0, 9, 1.4); this.scene.add(l); return l; });
    this.makeEnv();
    this.envNow = -1;
    this.scene.traverse(o => { if (o.isLight) o.layers.enable(2); });
  }
  // Reflejo del cielo (se pinta en la gráfica: si se pierde el contexto, se vuelve a hacer)
  makeEnv() {
    const pm = new THREE.PMREMGenerator(this.renderer), env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: '#b9c6cf' })));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 16), new THREE.MeshBasicMaterial({ color: '#6b5f4e' }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -1; env.add(ground);
    const old = this.scene.environment;
    this.scene.environment = pm.fromScene(env, 0.04).texture;
    old?.dispose();
    // (el reflejo se queda; lo de hacerlo, no: el generador guarda un lienzo de trabajo de 768×1024 en coma flotante, 6 MB
    // de la gráfica que no vuelven a servir)
    pm.dispose();
    env.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  // La gráfica ha perdido el contexto (el controlador se ha reiniciado, falta memoria…) y ha vuelto. Three vuelve a subir
  // solo lo que tiene en memoria (geometrías, texturas con su imagen, programas al pintar); lo que se pintó en la gráfica
  // se ha perdido y se rehace aquí: el reflejo del cielo, la caché de las sombras de lo fijo, el atlas de los impostores
  // (se hornea otra vez) y el de la sombra de contacto (de su copia en memoria). Lo que esperaba a sus programas se
  // enseña ya (esos programas ya no existen) y los que se compilaban antes de tiempo se vuelven a pedir
  restored() {
    console.warn('Gráfica: contexto recuperado; se rehace lo pintado en ella');
    vramLost(this.renderer.getContext());
    try { this.makeEnv(); } catch (e) { console.warn(e); }
    this.envNow = -1;
    this.shadows.restored();
    // (lo que se estaba compilando antes de tiempo para los impostores no acabará: esos programas ya no existen. Se vuelve
    // a pedir cuando el atlas esté horneado otra vez)
    this.world.stopWarm();
    this.world.impostorsLost();
    contactRestored();
    peopleRestored();
    this.refl?.restored();
    for (const g of this.gated?.splice(0) || []) { try { g.show(); } catch (e) { console.warn(e); } }
    this.known = null;   // (lo que se había visto listo ya no lo está)
    if (this.prep) { this.prep.busy = null; this.prep.seen = null; this.prep.warm = false; this.prep.warmed = null; }
    if (this.glow) this.glow.warm = false;
    if (this.outline) this.outline.warm = false;
    this.kitWarm = false;
  }
  // Cuánto alumbra el reflejo del cielo (en esta versión de Three va en cada material: se recorre cuando cambia mucho, y
  // cada 120 fotogramas por lo que haya llegado después, que Three crea con 1). A material with its own value
  // (userData.env: the hair 0.05, the teeth 0.15, the lashes 0; as the creator's preview.js) keeps it by full day, and
  // dims with the sky as the world's does (night, indoors): the sky reflected is a fixed grey ball, at night it would glow
  setEnv(v) {
    if (Math.abs(v - this.envNow) < 0.02 && this.frames % 120) return;
    const k = Math.min(1, v / ENV_DAY);
    this.scene.traverse(o => { const m = o.material; if (m) for (const x of [].concat(m)) if (x.isMeshStandardMaterial) x.envMapIntensity = x.userData.env != null ? x.userData.env * k : v; });
    this.envNow = v;
  }

  // Sol, luna, cielo, niebla y tiempo según la hora. hour: 0–24; dark: oscuridad del juego (0–0.85)
  updateSky(game, dt) {
    const days = game.player ? game.days : null, hour = days ? days.localHour : 16.5, info = days?.info || {};   // (la hora de donde estás en el planeta)
    const dark = days ? days.darkness() : 0, rain = info.rain || 0, snow = !!info.snow, fog = !!info.fog || game.days?.weatherHere === 'niebla';
    const glass = !!game.underGlass, indoors = !!game.indoors && !glass;   // (in a greenhouse one sees the sky, the weather and, outside, the rain: fx.js keeps it out)
    // El sol sale por el este (+x) y se pone por el oeste, pasando por el sur (por el norte, al sur del trópico: side)
    // (today's sunrise and sunset where you are, time.js sunTimes: the old 6:00 and 20:00 with ?duraciondia=0. The sun is
    // higher at noon in summer and lower in winter and towards the poles: peak, its height at noon)
    const S = days ? days.sunTimes() : FIXED_SUN, rise = S.rise, set = S.set;
    const a = ((hour - rise) / S.len) * Math.PI, day = (hour > rise - 0.5 && hour < set + 0.5) || hour < set - 23.5;
    const up = S.peak === 50 ? 1 : Math.max(0.5, Math.min(1.25, Math.sin(Math.max(1, S.peak) * DEG) / SIN50));
    // (south of the sun's latitude, in the southern hemisphere or the tropics in their summer, the noon sun crosses the north,
    // and the moon's path turns round with it: side, 1 as before, -1 mirrored, eased over 10° round the latitude where the sun
    // stands overhead. The moon keeps a little of its tilt there, so it is never straight up: the sky's disk is turned by it)
    const side = S.south === undefined ? 1 : Math.max(-1, Math.min(1, S.south / 10)), moonSide = side >= 0 ? Math.max(0.25, side) : Math.min(-0.25, side);
    const sunDir = new THREE.Vector3(Math.cos(a), Math.max(0.12, Math.sin(a)) * 1.1 * up, 0.45 * side).normalize();
    const moonDir = new THREE.Vector3(-Math.cos(a + Math.PI) * 0.6, 0.85, -0.4 * moonSide).normalize();
    const night = Math.min(1, dark / 0.72), dusk = Math.max(0, 1 - Math.abs(hour - (hour < S.noon ? rise + 0.5 : set - 1)) / 1.6) * (1 - night * 0.6);
    const flash = days?.flash || 0;
    this.sunDir = day && night < 0.9 ? sunDir : moonDir;
    this.skyU.night.value = night;
    this.skyU.cloudy.value = rain ? 1 : info.name === 'Nubes' || (game.days?.more ? game.days.weatherHere : game.days?.weather) === 'nubes' ? 0.75 : 0.3;   // (more weather: the clouds where one is)
    this.skyU.sunDir.value.copy(day ? sunDir : moonDir);
    // (la luna sale poco a poco al cambiar de dirección: a las 20:30 ya es casi de noche y su disco no salta de golpe, ni en el
    // cielo ni en el agua; al amanecer se va igual)
    const ssH = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    this.skyU.moon.value = day ? 0 : hour >= 12 ? ssH(set + 0.5, set + 1.3, hour) : Math.min(ssH(set + 0.5, set + 1.3, hour + 24), 1 - ssH(rise - 1.3, rise - 0.5, hour));
    // The moon's phase (the same for every player: time.js moonPhase, from the game's clock). The moonlight is a little
    // stronger at full moon and weaker at new moon, eased in with the moon itself (isNight and darkness, the game's, unchanged)
    const phase = MOON_PHASES && days ? days.moonPhase() : 0.5, lit = (1 - Math.cos(phase * 2 * Math.PI)) / 2;
    // (south of the sun's latitude the moon is seen upside down: waxing, lit on the left. Eased with side; ?fasesluna=0 or
    // ?duraciondia=0, as before)
    this.skyU.moonPhase.value = phase; this.skyU.moonLit.value = lit; this.skyU.moonFlip.value = MOON_PHASES && DAY_LENGTH ? (1 - side) / 2 : 0;
    this.moonK = MOON_PHASES && days ? 1 + (0.7 + 0.42 * lit - 1) * this.skyU.moon.value : 1;
    this.night = night; this.dusk = dusk;
    this.weather = { rain: indoors ? 0 : rain, snow: !indoors && snow, hail: !indoors && !!info.hail, sleet: !indoors && !!info.sleet, in: indoors };   // (hail, sleet: time.js more weather)
    this.fogNow = fog && !indoors;
    // La luz de la tabla de look.js, mezclada según la hora y el tiempo. Dentro de casa, la luz del cielo
    // y su reflejo a la mitad: mandan las luces cálidas
    const L = lightAt(night, dusk, rain || fog ? 1 : 0);
    // (the colour grade by hour and weather, eased: look.js; before the fog's colour, which goes through it)
    if (GRADING) gradeAt(night, dusk, Math.max(0, 1 - Math.abs(hour - S.noon) / 3), indoors ? 0 : rain, fog && !indoors ? 1 : 0, snow && !indoors ? 1 : 0, Math.max(0, (this.skyU.cloudy.value - 0.3) / 0.7), indoors || !!this.cave, dt || 0, GFX.grade);
    this.skyU.top.value.copy(L.top); this.skyU.horizon.value.copy(L.horizon);
    this.skyU.glow.value = (1 - night) * (rain ? 0.1 : 0.45); this.skyU.cloudK.value = L.cloud;
    toneOut(L.horizon, CURVA.exp, this.scene.fog.color);
    // (the clear haze, by Ajustes' view distance: GFX.viewK, 1 as made; the weather's fog stays as thick)
    this.scene.fog.near = fog ? 12 : L.near * GFX.viewK; this.scene.fog.far = fog ? 70 : L.far * GFX.viewK;
    this.sun.color.copy(L.sun); this.sun.intensity = (day ? 1 : night * this.moonK) + flash * 3;   // (entre la puesta y la noche cerrada, el sol ya no está)
    this.hemi.color.copy(L.hemiC); this.hemi.groundColor.copy(L.hemiS); this.hemi.intensity = (indoors ? 0.5 : 1) + flash;
    this.setEnv((ENV_DAY * (1 - night) + 0.02 * night) * (indoors ? 0.5 : 1));   // (poco: aclaraba y apagaba el contraste)
  }

  // ---------- cámara ----------
  // The architect's view: high over the player, looking nearly straight down, the arrows turning it and + / − (or Ctrl + the wheel)
  // bringing it nearer or further; it eases there from wherever the camera was, and back (CAM.arch, camera.js)
  architect(game, scene, c, dt, ease) {
    const p = game.player;
    if (this.camera.near !== 0.3) { this.camera.near = 0.3; this.camera.updateProjectionMatrix(); }
    CAM.archDist = Math.max(ARCH.min, Math.min(ARCH.max, CAM.archDist * Math.exp(c.zvel * dt)));
    TOWER_CUT.inside.value = 0;
    this.camScene = scene;
    // (square with the tiles: let go of the arrows, it eases to the nearest quarter turn, so a drag across the screen is a room's side)
    if (!CAM.turn && Math.abs(c.vel) < 0.05) { const q = Math.round(CAM.yaw / (Math.PI / 2)) * (Math.PI / 2); CAM.yaw += (q - CAM.yaw) * ease(5); }
    c.target.lerp(this.from.set(p.x, this.feetY(scene, p) + 0.3, p.y), ease(6));
    c.pitchNow = (c.pitchNow ?? ARCH.pitch) + (ARCH.pitch - (c.pitchNow ?? ARCH.pitch)) * ease(4);
    c.distNow = (c.distNow ?? CAM.archDist) + (CAM.archDist - (c.distNow ?? CAM.archDist)) * ease(4);
    c.low = 0;
    if (Math.abs(this.camera.fov - ARCH.fov) > 0.01) { this.camera.fov = ARCH.fov; this.camera.updateProjectionMatrix(); }
    dirOf(CAM.yaw, c.pitchNow, this.ray);
    this.camera.position.copy(c.target).addScaledVector(this.ray, c.distNow);
    this.camera.lookAt(c.target);
    setViewAngle(CAM.yaw - Math.PI / 4);
  }
  // The refit catalogue's camera (src/refit.js): round the house's middle S ({ x, y, dist, pitch }), at CAM.yaw (which the
  // catalogue sets to the house's front and gives back on closing; the arrows still turn it). CAM's distance and pitch are not touched
  showcase(game, scene, c, dt, ease, S) {
    if (this.camera.near !== 0.3) { this.camera.near = 0.3; this.camera.updateProjectionMatrix(); }
    TOWER_CUT.inside.value = 0;
    this.camScene = scene;
    c.target.lerp(this.from.set(S.x, this.terrain.heightAt(S.x, S.y) + 2, S.y), ease(4));
    c.pitchNow = (c.pitchNow ?? S.pitch) + (S.pitch - (c.pitchNow ?? S.pitch)) * ease(4);
    c.distNow = (c.distNow ?? S.dist) + (S.dist - (c.distNow ?? S.dist)) * ease(4);
    c.low = 0;
    if (Math.abs(this.camera.fov - 40) > 0.01) { this.camera.fov = 40; this.camera.updateProjectionMatrix(); }
    dirOf(CAM.yaw, c.pitchNow, this.ray);
    this.camera.position.copy(c.target).addScaledVector(this.ray, c.distNow);
    const cp = this.camera.position;
    cp.y = Math.max(cp.y, this.camGround(cp.x, cp.z) + 0.35);
    this.camera.lookAt(c.target);
    setViewAngle(CAM.yaw - Math.PI / 4);
  }
  updateCamera(game, scene, dt, ease) {
    const c = this.cam;
    this.armGm.s++; this.camT.s++;   // (the arm's ground samples and the tiles under them: looked up again each frame)
    // Giro, inclinación y zoom: aceleran y frenan suave
    c.vel += (CAM.turn * 2.1 - c.vel) * Math.min(1, dt * (CAM.turn ? 5 : 7));
    c.pvel += (CAM.tilt * 0.75 - c.pvel) * Math.min(1, dt * (CAM.tilt ? 5 : 7));
    c.zvel += (CAM.zoom * 0.85 - c.zvel) * Math.min(1, dt * (CAM.zoom ? 6 : 8));
    const cave = scene.kind === 'grid';
    CAM.yaw += c.vel * dt;
    const p = game.player, menu = !p || !game.scene;
    this.aimUp = !!p && scene.kind === 'world' && !!scene.upstairs?.(p.x, p.y, p.z);
    // (diving: the head under the water. The camera comes close and level behind the diver, and it eases back when the head
    // comes up: diveK. CAM, the saved camera, does not change)
    const dive = (this.diveCam = DIVING && !menu && !cave && headUnder(p));
    // (the water the player swims or rows in: the world's, at WATER_Y, or a dell's still pond's, at its own level: dells.js)
    this.camPond = !menu && !cave && (p.boat || p.aboard || (p.swim && p.pond > 0)) ? game.dells?.pondOf(p.x, p.y) || null : null;
    const lv = (this.camLv = this.camPond ? this.camPond.pond.lv : menu || cave ? WATER_Y : waterY(p.x, p.y));
    c.diveK = (c.diveK || 0) + ((dive ? 1 : 0) - (c.diveK || 0)) * ease(7);
    // (in a vehicle: its own cameras, behind it or from the seat: vehicles3d.js)
    const VP = !menu && !cave && !p.down ? this.vehicles3d.seatedPose(game) : null;
    if (VP) return this.vehicles3d.camera(game, scene, c, dt, ease, VP);
    if (game.refit?.cam && !menu && !cave && !p.down) return this.showcase(game, scene, c, dt, ease, game.refit.cam);   // (Nilo's catalogue open: the house, src/refit.js)
    if (CAM.arch && !menu && !cave && !p.down) return this.architect(game, scene, c, dt, ease);   // (build mode, from above: build.js archCam)
    if (CAM.first && !menu && !p?.down) return this.firstPerson(game, scene, c, dt);   // (on the ground, the body loose: from behind, down.js)
    if (CAM.view === 'shoulder' && !menu) return this.shoulder(game, scene, c, dt, ease, dive, cave);
    if (this.camera.near !== 0.3) { this.camera.near = 0.3; this.camera.updateProjectionMatrix(); }
    CAM.pitch = Math.max(PITCH.min, Math.min(PITCH.max, CAM.pitch + c.pvel * dt));
    if (CAM.pitch === PITCH.min || CAM.pitch === PITCH.max) c.pvel = 0;
    CAM.dist = Math.max(DIST.min, Math.min(DIST.max, CAM.dist * Math.exp(c.zvel * dt)));
    // A quién sigue: al jugador, o (en el menú) una vuelta lenta por el pueblo
    let tx, ty, tz;
    if (menu) { const t = game.time; tx = CENTER.x + Math.sin(t * 0.07) * 6; tz = CENTER.y + Math.cos(t * 0.05) * 5; ty = 0; CAM.yaw += dt * 0.05; }
    else { tx = p.x; tz = p.y; ty = this.feetY(scene, p); }
    // Dentro de una torre (y no en primera persona): lo que tape se recorta (ver models.js, TOWER_CUT)
    { const inT = !menu && !cave && !!p.tower?.spiral && p.floor < p.tower.h - 0.3 && !closeView();   // (whichever tower: entities.js; up on the terrace nothing is in the way)
      TOWER_CUT.inside.value = inT ? 1 : 0;
      if (inT) { TOWER_CUT.player.value.set(p.x, ty + (p.z || 0) - (p.floor || 0), p.y); TOWER_CUT.toCam.value.set(Math.sin(CAM.yaw), Math.cos(CAM.yaw)); } }
    this.camScene = cave ? null : scene;   // (para camGround: lo cavado de ahí)
    const inside = !menu && !cave && this.world.insideHouse;
    // En cuevas, la cámara va más alta y cerca; dentro de casa, algo más alta
    // Diving, at most 6 m away and nearly level, just low enough for the whole camera to stay under the water (room: what
    // there is between the diver and the surface; with little, a little below the diver, looking up at them): with the
    // camera of always (22 m, pitch 0.84), a diver 10 m down would be 13 m away, lost in the murk
    const wantDist = dive ? Math.min(CAM.dist, 6) : cave ? Math.min(CAM.dist, 18) : inside ? Math.min(CAM.dist, 19) : CAM.dist;
    const wantPitch = dive ? Math.max(-0.25, Math.min(0.3, Math.asin(Math.max(-1, Math.min(1, (lv - 0.25 - (ty + 0.9)) / wantDist))))) : cave ? Math.max(0.95, CAM.pitch) : inside ? Math.min(PITCH.max, CAM.pitch + 0.14) : CAM.pitch;
    c.target.lerp(this.from.set(tx, ty + 0.9 + (dive ? 0 : c.low * 0.5), tz), ease(8));
    // Si una casa tapa al jugador, se sube lo justo para verlo por encima del tejado (comprobado desde la cintura). Dentro de
    // un hoyo, igual con sus paredes: la cámara se levanta hasta verlo desde arriba (si no, se pegaba a él a ras del borde y
    // el suelo de alrededor lo tapaba). En lo cavado que tiene agua, no: se está a ras del agua, como en un río
    const pit = !menu && !cave && scene.digH?.(Math.floor(p.x), Math.floor(p.y)) != null && scene.floodAt?.(Math.floor(p.x), Math.floor(p.y)) === undefined;
    const goal = menu || cave || dive ? wantPitch : this.pitchOver(this.probe2.set(tx, ty + 0.5, tz), wantPitch, wantDist, inside, pit);
    c.pitchNow ??= goal;
    c.pitchNow += (goal - c.pitchNow) * (Math.abs(c.pvel) > 0.01 && goal === wantPitch ? 1 : ease(4));
    c.low = 1 - Math.max(0, Math.min(1, (c.pitchNow - PITCH.min) / 0.75));
    const fov0 = 30 + c.low * c.low * 12, fov = fov0 + (50 - fov0) * c.diveK + (menu ? 0 : game.places?.look?.breath || 0);   // (diving, 50°: close, the diver and round them)
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    dirOf(CAM.yaw + (CAM.back ? Math.PI : 0), c.pitchNow, this.ray);   // (C held: looking back; CAM.yaw untouched)
    const reach = cave ? wantDist : this.armReach(c.target, this.ray, Math.min(wantDist, this.clearance(c.target, this.ray, wantDist, inside, false, 0).reach), 0.35, 1.5);   // (ARM: up to what clearance leaves, the same as the min of both)
    c.distNow ??= reach;
    c.distNow += (reach - c.distNow) * (reach < c.distNow ? ease(14) : ease(3));
    if (!menu && !dive) c.distNow = this.trunkRoom(scene, c.target, this.ray, c.distNow, cave);   // (never inside a trunk: in at once)
    // (diving: never above WATER_Y - 0.25, along the ray: the distance shortens, the camera does not squash down; so the
    // near plane never cuts the surface)
    if (dive && this.ray.y > 1e-3) { const d = (lv - 0.25 - c.target.y) / this.ray.y; if (d < c.distNow) c.distNow = Math.max(1.2, d); }
    this.camera.position.copy(c.target).addScaledVector(this.ray, c.distNow);
    if (!cave) {
      // (the floor: the bed while diving and, just after the head comes up, on its way back up to the water: no jump)
      const cp = this.camera.position, fl = (ARM_GROUND ? this.camNear(cp.x, cp.z, ARM.r * Math.min(1, c.distNow / ARM.grow)) : this.camGround(cp.x, cp.z)) + 0.35;   // (ARM: round it too)
      cp.y = Math.max(cp.y, dive || !c.diveK ? fl : fl - (this.camPond ? game.dells.pondDepth(cp.x, cp.z) : Math.max(0, waterY(cp.x, cp.z) - this.terrain.heightAt(cp.x, cp.z))) * c.diveK);
      if (dive) cp.y = Math.min(cp.y, lv - 0.25);
    }
    this.camera.lookAt(c.target);
    setViewAngle(CAM.yaw - Math.PI / 4);   // el mapa gira con la cámara
  }
  // Steering, as in GTA (the user, 2026-12-03: «debe seguir un poco al personaje si este gira levemente»): going forward-ish
  // (W, alone or with A or D, and the way gone within STEER.cone of the camera's forward), its yaw eases towards that way,
  // more the further off and the faster, so W+D curves round to the right (the keys go with the camera). Never with A or D
  // alone, S or standing; nor while an arrow is held or for STEER.hand s after (handT: then it comes back by itself); nor
  // drawing the bow, on the ground, talking or carried as a passenger. Riding, the way the horse goes. It never swings round
  // behind the player (that, removed on 2026-12-02, was «un lío»)
  steer(game, p, c, dt) {
    const hand = CAM.turn || CAM.tilt || performance.now() - CAM.movedAt < 150;   // (the mouse or the stick moving, as an arrow held)
    c.handT = hand ? 0 : (c.handT ?? STEER.hand) + dt;
    const sp = Math.hypot(p.vx || 0, p.vy || 0);
    let want = 0, d = 0;
    if (!hand && c.handT >= STEER.hand && keys.up && !keys.down && sp > STEER.minSpeed && !(game.archery?.k > 0) && !(game.firearms?.zoomK > 0) && !p.down && !p.aboard && !game.busy && !game.talk?.on && game.mode === 'play') {
      const a = Math.atan2(-p.vx, -p.vy) - CAM.yaw;   // (the way gone as a camera yaw: forward is (-sin yaw, -cos yaw))
      d = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(d) < STEER.cone) want = Math.sign(d) * Math.min(STEER.max, Math.abs(d) * STEER.gain) * Math.min(1, sp / STEER.fullSpeed);
    }
    // (eased in and out, never past the way gone; the arrows stop it at once)
    c.steerV = hand || Math.abs(c.steerV || 0) < 1e-4 && !want ? 0 : (c.steerV || 0) + (want - (c.steerV || 0)) * Math.min(1, dt * (want ? STEER.ease : STEER.easeOut));
    if (c.steerV && dt > 0) CAM.yaw += want ? Math.sign(c.steerV) * Math.min(Math.abs(c.steerV) * dt, Math.abs(d)) : c.steerV * dt;
  }
  // Over the shoulder (camera.js view 'shoulder'; the user, 2026-12-01, «more like Rockstar's games»): behind the right shoulder,
  // turned and tilted with the arrows (CAM.yaw and CAM.look; the cursor stays free to point at things, as before: the user,
  // 2026-12-02), and steering a little with the player who curves going forward (steer, above). Closer as soon as something
  // is in the way (a wall, a trunk, the ground, a house that is not the one you are in), back out slowly; inside a house, a cave
  // or under water, closer and lower; riding, higher and farther; drawing the bow, in close over the shoulder
  // A blow's jolt of the shoulder camera (brawl.js, plan C6): dist m along the blow (dx, dy: its way, in the world's plane) and
  // roll rad about the view, easing back in a few frames; the camera's own yaw never moves (no follow: the owner, 2026-12-02).
  // How much is left goes by the time since it (at): one taken in first person or with the high camera is long over when the
  // shoulder camera comes back. Off with Ajustes › Comfort › Camera shake (Settings.v.shake)
  jolt(dx, dy, dist, roll = 0) {
    if (Settings.v.shake === false) return;
    const J = (this.joltS ||= { v: new THREE.Vector3(), roll: 0, at: -1e9 });
    J.v.set(dx * dist, 0, dy * dist); J.roll = roll; J.at = performance.now();
  }
  // What is left of the last jolt now: [what is left of its move (of 1), rad of roll], or null when it is over (JOLT.s after it)
  joltNow() {
    const J = this.joltS, age = J ? (performance.now() - J.at) / 1000 : Infinity;
    return age >= 0 && age < JOLT.s ? [Math.exp(-JOLT.back * age), J.roll * Math.exp(-JOLT.rollBack * age)] : null;
  }
  shoulder(game, scene, c, dt, ease, dive, cave) {
    CAM.look = Math.max(SHOULDER.lookMin, Math.min(SHOULDER.lookMax, CAM.look + c.pvel * dt * 1.6));
    if (CAM.look === SHOULDER.lookMin || CAM.look === SHOULDER.lookMax) c.pvel = 0;
    if (this.camera.near !== 0.1) { this.camera.near = 0.1; this.camera.updateProjectionMatrix(); }
    const p = game.player, feet = this.feetY(scene, p), inside = !cave && this.world.insideHouse;
    this.camScene = cave ? null : scene;
    this.upCam = !cave && !!scene?.upstairs?.(p.x, p.y, p.z);   // (upstairs: the walls up there stop the camera too, and those below do not)
    this.steer(game, p, c, dt);
    // (k: drawing the bow or aiming a gun, firearms.js zoomK: in close over the shoulder)
    const ride = !!p.mount || !!p.driving, gk = game.firearms?.zoomK || 0, k = Math.max(game.archery?.k || 0, gk), fast = (p.gait || 0) >= 2 && Math.hypot(p.vx || 0, p.vy || 0) > 3;
    let dist = ride ? SH.ride * SHOULDER.far : cave ? SH.cave : inside ? SH.inside : SH.dist * SHOULDER.far;   // (far: farther on a phone, camera.js)
    if (fast) dist += 0.4;
    const PR = PHONE_RIDE, ph = (c.phK = (c.phK || 0) + ((ride && !cave && !inside && !dive && onPhone() ? 1 : 0) - (c.phK || 0)) * ease(PR.in)) > 1e-3 ? c.phK : (c.phK = 0);
    if (ph) dist += (PR.dist - dist) * ph;
    dist -= (dist - SH.aim) * k;
    if (dive) dist = Math.min(dist, SH.dive);
    // (the pivot: a little over the head, as the body is drawn: crouched, sitting, riding or on the ground it goes with it)
    const head = this.actors.player?.person?.head, hy = head ? head.getWorldPosition(this.probe).y : feet + 1.55;
    dirOf(CAM.yaw, 0, this.ray).negate();   // (forward, level)
    const rx = -this.ray.z, rz = this.ray.x, py = Math.max(hy - PR.drop * ph, feet + 0.5) + SH.over;
    const side = this.sideRoom(scene, p.x, p.y, py, rx, rz, ((inside || cave ? SH.sideIn : SH.side) + (PR.side - SH.side) * ph) * (1 - 0.35 * k), dist, inside, cave);
    this.from.set(p.x + rx * side, py, p.y + rz * side);
    if (!c.shOn || c.target.distanceTo(this.from) > 6) { c.target.copy(this.from); c.shOn = true; c.shD = dist; }
    else c.target.lerp(this.from, ease(14));
    c.low = 1;
    // (to the camera: behind, and lower when looking up, higher when looking down)
    // (riding on a phone, never from under the horse's belly looking up through the grass: at least level with the pivot; and its
    // own tilt, PR.pitch over the desktop's 0.12, in place of the phone's on-foot SHOULDER.pitch0)
    const p0 = SHOULDER.pitch0 + (0.12 + PR.pitch - SHOULDER.pitch0) * ph, floor = -0.55 + (PR.low + 0.55) * ph;
    // (riding on a phone, the finger tilts no further than that floor: a look past it would be a stretch of the drag that does
    // nothing, and the same stretch to undo before the camera moves back up)
    if (ph) { const top = Math.min(SHOULDER.lookMax, (p0 - floor) / 0.85); if (CAM.look > top) { CAM.look = top; if (c.pvel > 0) c.pvel = 0; } }
    const pitch = Math.max(floor, Math.min(SHOULDER.pitchMax, p0 + (AIM_PITCH0 - p0) * gk - CAM.look * 0.85));
    dirOf(CAM.yaw, pitch, this.ray);
    const reach = cave ? this.shoulderReach(scene, c.target, this.ray, dist, inside, cave) : this.armReach(c.target, this.ray, Math.min(dist, this.shoulderReach(scene, c.target, this.ray, dist, inside, cave)), 0.25, 0.6);
    c.shD = this.armEase(c.shD ?? reach, reach, !cave && !inside && !dive && (ride || p.boat || p.aboard) ? this.armAhead(c.target, CAM.yaw, pitch, dist, dt) : dist, ease);
    const cp = this.camera.position.copy(c.target).addScaledVector(this.ray, c.shD);
    if (!cave) cp.y = Math.max(cp.y, (ARM_GROUND ? this.camNear(cp.x, cp.z, ARM.r * Math.min(1, c.shD / ARM.grow)) : this.camGround(cp.x, cp.z)) + 0.25);
    if (inside) cp.y = Math.min(cp.y, feet + SH.ceiling);
    if (dive) cp.y = Math.min(cp.y, this.camLv - 0.25);
    this.camera.lookAt(this.probe2.copy(cp).sub(this.ray));
    // (a blow's jolt, given or taken: moved along it and rolled, both easing back at once; jolt)
    const Jn = this.joltNow();
    let jd = 0;
    if (Jn) { jd = this.joltS.v.length() * Jn[0]; cp.addScaledVector(this.joltS.v, Jn[0]); this.camera.rotateZ(Jn[1]); }
    const fw = ph ? Math.min(SH.fov, 2 * Math.atan(Math.tan(PR.hfov * Math.PI / 360) / (this.camera.aspect || 1)) * 180 / Math.PI) : SH.fov;
    const fov = SH.fov + (fw - SH.fov) * ph - 12 * k - 4 * gk + (game.places?.look?.breath || 0) - JOLT.fov * jd;
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    setViewAngle(CAM.yaw - Math.PI / 4);
  }
  // How far the shoulder camera can go back from (from) along (dir) before something is in the way: the ground, a house that
  // is not the one you are in, and the scene's colliders (walls, doors, trunks, posts, rocks to their height), looked for round
  // the pivot every SH.colsS s
  // What stops the camera round (x, z), within max m and a little: the scene's colliders (walls, doors, trunks, posts, rocks to
  // their height), looked for again every SH.colsS s or 1.5 m (the same list for the shoulder's pivot and its arm)
  camCols(scene, x, z, max) {
    const t = performance.now();
    // (kept for a reach 1 m over the one asked: a camera that eases out, riding on a phone or after an aim, asks a little more
    // each frame and would make the list again every frame)
    if (!this.shCols || this.shColsS !== scene || t - this.shColsT > SH.colsS * 1000 || Math.abs(this.shColsX - x) > 1.5 || Math.abs(this.shColsZ - z) > 1.5 || max > this.shColsR) {
      this.shColsT = t; this.shColsX = x; this.shColsZ = z; this.shColsS = scene; this.shColsR = max + 1;
      const R = max + 2.5, all = scene?.collidersNear?.(x, z) || [];
      this.shCols = all.filter(c => c.npc === undefined && !c.vehicle && !c.stair && (!c.up || (this.upCam && c.wall)) && !c.dig && !c.pond && !c.player && (c.r !== undefined ? Math.hypot(c.x - x, c.y - z) < c.r + R : c.x0 !== undefined && x > c.x0 - R && x < c.x1 + R && z > c.y0 - R && z < c.y1 + R));
    }
    return this.shCols;
  }
  // Is a point at height y, its ground g0 (undefined: looked up), within room m of a collider c of the camera's (to its height)?
  camHits(c, x, y, z, g0, trunk, wall, cave) {
    if (!(c.r !== undefined ? Math.hypot(x - c.x, z - c.y) < c.r + trunk : c.x0 !== undefined && x > c.x0 - wall && x < c.x1 + wall && z > c.y0 - wall && z < c.y1 + wall)) return false;
    const g = cave ? 0 : g0 ?? this.camGround(x, z);
    const top = c.top !== undefined ? g + c.top : c.mattress ? g + c.mattress.over : c.low ? g + 1.1 : Infinity;   // (a bed or a crib: to its height, scenes.js MATTRESS)
    return !(y > top + 0.1 || (c.zmax !== undefined && y > g + c.zmax + 0.1) || (c.zmin !== undefined && y < g + c.zmin));   // (zmin, zmax: a storey's, world/storey.js)
  }
  // How far out to the shoulder (side m along (rx, rz) from the head at (x, y, z)) the pivot may go: less where the shoulder is
  // against a trunk or a wall (CAM_ROOM.gap clear of it), down to the head itself
  sideRoom(scene, x, z, y, rx, rz, side, max, inside, cave) {
    const cols = this.camCols(scene, x, z, max), G = CAM_ROOM.gap;
    let g;
    for (let s = side; s > 1e-6; s -= CAM_ROOM.sideStep) {
      const qx = x + rx * s, qz = z + rz * s;
      let hit = false;
      for (const c of cols) if (c.r !== undefined || c.wall) { g ??= cave ? 0 : this.camGround(x, z); if (this.camHits(c, qx, y, qz, g, isTrunk(c) ? G : CAM_ROOM.wall, CAM_ROOM.wall, cave)) { hit = true; break; } }
      if (!hit) return s;
    }
    return 0;
  }
  // The high camera: how far along dir from from it may go keeping CAM_ROOM.trunk clear of a trunk or a post. Only where its
  // end is down among the trunks (under trunkH m over the ground there: the view from above, 16 m up, never looks), and only
  // near that end, where it matters: from d back towards from in highStep m, the first spot clear (from itself: d as it is).
  // Its trunks: those within CAM_ROOM.near m of the end, from the chunks round it, into one list kept (no garbage per frame)
  trunkRoom(scene, from, dir, d, cave) {
    if (cave || d <= 0.5 || !scene?.contentFor) return d;
    const end = this.probe3.copy(from).addScaledVector(dir, d), H = CAM_ROOM.trunkH, T = CAM_ROOM.trunk, N = CAM_ROOM.near;
    if (end.y > this.camGround(end.x, end.z) + H) return d;
    const near = (this.trunkNear ||= []), ex = end.x, ez = end.z;
    near.length = 0;
    const V = scene.village?.colliders;   // (the village's own: its garden trees, lamps, posts)
    if (V) for (const c of V) if (nearTrunk(c, ex, ez, N)) near.push(c);
    for (let cy = Math.floor((ez - N) / CHUNK); cy <= Math.floor((ez + N) / CHUNK); cy++) for (let cx = Math.floor((ex - N) / CHUNK); cx <= Math.floor((ex + N) / CHUNK); cx++) {
      for (const c of scene.contentFor(cx, cy).colliders) if (nearTrunk(c, ex, ez, N)) near.push(c);
    }
    if (!near.length) return d;
    for (let e = d; e > 0.5; e -= CAM_ROOM.highStep) {
      const q = this.probe3.copy(from).addScaledVector(dir, e);
      let hit = false, g;
      for (const c of near) {
        if (Math.hypot(q.x - c.x, q.z - c.y) >= c.r + T) continue;
        g ??= this.camGround(q.x, q.z);
        if (q.y < g + H && this.camHits(c, q.x, q.y, q.z, g, T, 0, cave)) { hit = true; break; }
      }
      if (!hit) { near.length = 0; return e; }
    }
    near.length = 0;
    return 0.5;
  }
  shoulderReach(scene, from, dir, max, inside, cave) {
    this.camCols(scene, from.x, from.z, max);
    // (the ground: from the arm's grid, shared with the armReach that comes after, and looked up at each d only where that grid
    // passes near it; armReach is the one that keeps off what falls between two of its samples)
    const boxes = cave ? null : this.world.houseBoxes(), M = SH.margin, grid = ARM_GROUND && !cave;
    let i = 0, b = 0, fa = 0, fb = 0;
    if (grid) { this.armGo(from, dir); fb = from.y - this.armGAt(0, from) - 0.22; }
    for (let d = 0.3; d <= max; d += 0.12) {
      const q = this.probe.copy(from).addScaledVector(dir, d);
      let g = null;
      if (grid) while (d > b + 1e-9) { fa = fb; b = this.armGrid(++i); const w = this.probe3.copy(from).addScaledVector(dir, b); fb = w.y - this.armGAt(b, w) - 0.22; }
      if (!cave && (!grid || fa < SH.watch || fb < SH.watch)) { g = this.camGround(q.x, q.z); if (q.y < g + 0.22) return Math.max(0.6, d - 0.15); }
      if (boxes) for (const h of boxes) if (h !== inside && q.x > h.x0 && q.x < h.x1 && q.z > h.z0 && q.z < h.z1 && q.y < h.top(q.x, q.z) + 0.3) return Math.max(0.5, d - M);
      for (const c of this.shCols) {
        // (a trunk or a post: CAM_ROOM.trunk round it, so the lens never stands against one; a box, as close as before)
        if (!this.camHits(c, q.x, q.y, q.z, cave ? 0 : g ?? undefined, isTrunk(c) ? CAM_ROOM.trunk : CAM_ROOM.wall, CAM_ROOM.wall, cave)) continue;
        return Math.max(0.5, d - M);
      }
    }
    return max;
  }
  // Primera persona: la cámara en los ojos del jugador (sube y baja un poco al andar, con su cabeza);
  // ← → giran la mirada, ↑ ↓ miran arriba y abajo. El resto (mundo, luces, sombras) sigue al jugador.
  firstPerson(game, scene, c, dt) {
    CAM.look = Math.max(LOOK.min, Math.min(LOOK.max, CAM.look + c.pvel * dt * 1.6));
    if (CAM.look === LOOK.min || CAM.look === LOOK.max) c.pvel = 0;
    const p = game.player, ground = this.feetY(scene, p), head = this.actors.player?.person.head;
    const eye = head ? head.getWorldPosition(this.probe) : this.probe.set(p.x, ground + 1.55, p.y);   // (sin cabeza aún: los ojos de una persona de pie)
    // (en el agua, los ojos nunca por debajo de ella, salvo buceando: con la cabeza bajo el agua, siempre bajo ella y nunca en
    // la franja de la superficie, para que el plano cercano no la corte; ?buceo=0, asomada como antes)
    if (p.swim || p.depth > 0) eye.y = this.diveCam ? Math.min(eye.y, this.camLv - 0.15) : Math.max(eye.y, (p.wl ?? waterY(p.x, p.y)) + 0.1);
    dirOf(CAM.yaw, 0, this.ray).negate();   // hacia delante, en horizontal
    c.target.set(p.x, ground + 0.9, p.y);
    c.low = 1;
    // (looking down, the head bends forward on the neck: the eyes go forward and a little down, over the chest to the feet.
    // Lying, in bed, in a tent or on the floor, that "forward" would put them inside your own chest: there, and on the way down
    // and up, they go forward as much as the trunk is upright. Swimming, flat too, the head leads: forward is off the body)
    const wet = p.swim || p.depth > 0, bend = Math.max(0, -CAM.look), up = wet ? 1 : THREE.MathUtils.smoothstep(this.upright(p), UPRIGHT[0], UPRIGHT[1]);
    this.camera.position.copy(eye).addScaledVector(this.ray, (0.14 + NECK_BEND.fwd * Math.sin(bend)) * up);
    if (!wet) this.camera.position.y -= NECK_BEND.down * (1 - Math.cos(bend)) * up;
    if (up < 1 && head) {   // (lying: up the head and out of the face, as the head lies)
      const M = head.matrixWorld, k = 1 - up;
      this.camera.position.addScaledVector(UP_N.setFromMatrixColumn(M, 1).normalize(), LIE_EYE.up * k).addScaledVector(UP_T.setFromMatrixColumn(M, 2).normalize(), LIE_EYE.out * k);
    }
    const look = this.from.copy(this.ray).multiplyScalar(Math.cos(CAM.look));
    look.y = Math.sin(CAM.look);
    this.camera.lookAt(look.add(this.camera.position));
    if (p.vault) this.camera.rotateZ(vaultTilt(p.vault));   // (over a fence: the view rolls a little to the hand's side, speedvault.js)
    const fov = 70 - 12 * (game.archery?.k || 0) - 18 * (game.firearms?.zoomK || 0) + (game.places?.look?.breath || 0);   // (al tensar el arco, se acerca un poco; aiming a gun, more: firearms.js zoomK)
    if (this.camera.fov !== fov || this.camera.near !== 0.05) { this.camera.fov = fov; this.camera.near = 0.05; this.camera.updateProjectionMatrix(); }
    setViewAngle(CAM.yaw - Math.PI / 4);
  }
  // How upright the player's trunk is: 1 standing, sitting or riding, 0 lying flat (the neck over the chest, as drawn this
  // frame); a body with no such bones, by its pose
  upright(p) {
    const b = this.actors.player?.person?.r?.bones;
    if (!b?.neck || !b.torso) return p.pose && (p.pose.kind === 'lie' || p.pose.kind === 'floorLie') ? 0 : 1;
    b.neck.getWorldPosition(UP_N); b.torso.getWorldPosition(UP_T);
    const d = UP_N.distanceTo(UP_T);
    return d > 1e-4 ? (UP_N.y - UP_T.y) / d : 1;
  }
  // Lo que se lleva en la mano, en primera persona: abajo a la derecha, con el vaivén de andar y el gesto al usarlo
  updateViewmodel(game, first) {
    const vm = this.viewmodel, m = this.actors.player;
    // (something big in the arms, with the weight inventory: it shows at the bottom of the screen; the wheelbarrow being
    // pushed, on the ground ahead. carry.js viewKey: 'carry:<id>', 'push:<key>', 'bow:<id>' (rowing: the boat shows it
    // already) or null; carry3d.js)
    const away = game.player?.swim || game.player?.pose?.kind === 'bath';   // (swimming or in the tub, the hands are free: nothing shows)
    const vk = first && !away ? (game.carry?.viewKey ? game.carry.viewKey() : game.carry?.held ? 'carry:' + game.carry.held : null) : null;
    const big = vk?.startsWith('carry:') ? vk.slice(6) : null, push = vk?.startsWith('push:') ? vk.slice(5) : null;
    const id = big || push ? vk : first && !away ? (m?.anim ? m.anim.item : game.plans?.handId() ?? game.inv?.held?.id) || null : null;   // (nadando, se guarda)
    if (this.vmItem !== id) {
      this.vmItem = id;
      this.vmTool = null; this.vmWear = 0;
      vm.clear();
      if (big) vm.add(carriedView(big));
      if (push) vm.add(pushedView(push));
      const tool = !big && id && toolModel(id);
      this.vmTool = tool || null;   // (its wear drawn below, worntool.js)
      if (tool && ITEMS[id]?.gun) {
        // (a long gun: its line straight ahead, its top up and the bolt on the right (mirrored, as in the hand); the pose each
        // frame, gunView)
        const turn = new THREE.Group(), hold = new THREE.Group();
        turn.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, -1, 0)));
        turn.scale.set(-1, 1, 1);
        tool.traverse(o => { if (o.isMesh) o.castShadow = false; });
        turn.add(tool); hold.add(turn); vm.add(hold);
      } else if (tool) {
        // (la herramienta, girada sobre su mango para que el filo del hacha o de la guadaña mire al centro de
        // la pantalla; inclinada hacia delante y hacia dentro)
        const kind = ITEMS[id]?.tool;
        tool.rotation.set(0, ITEMS[id]?.bow ? Math.PI + 0.42 : kind === 'hacha' || kind === 'guadana' || kind === 'hammer' ? Math.PI + 0.35 : 0.25, 0);
        if (kind === 'pala') tool.rotation.set(-1.05, 0.15, 0);   // (la pala, tumbada hacia delante con la hoja arriba: se ve si lleva tierra)
        tool.traverse(o => { if (o.isMesh) o.castShadow = false; });
        const tilt = new THREE.Group(), hold = new THREE.Group();
        tilt.rotation.set(ITEMS[id]?.bow ? 0 : -0.35, 0, ITEMS[id]?.bow ? 0.3 : 0.32);
        tilt.add(tool);
        hold.scale.setScalar(0.85);
        hold.add(tilt);
        vm.add(hold);
      }
    }
    vm.visible = !!vm.children.length;
    if (!vm.visible) return;
    const vw = this.vmTool && id === game.inv?.held?.id ? Math.max(0, wearStage(game.inv.held)) : 0;   // (the tool worn: drawn so, only on a change)
    if (vw !== this.vmWear) { this.vmWear = vw; wearLook(this.vmTool, vw); }
    if (push) {
      // (at the feet, turned as the camera looks; the wheelbarrow turns slower than the camera: its lag, at most 60° each
      // way so that it never leaves the screen; and tipped with the ground, as the body's one)
      const root = m?.root, f = game.player.face || { x: 0, y: 1 }, cam = CAM.yaw + Math.PI;
      if (root) vm.position.copy(root.position); else vm.position.set(game.player.x, this.feetY(game.scene, game.player), game.player.y);
      vm.rotation.set(0, cam, 0);
      let turn = Math.atan2(f.x, f.y) - cam;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const g = vm.children[0];
      g.rotation.y = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, turn));
      g.children[0].rotation.x = m?.carriedWhere === 'push' && m.carriedObj ? m.carriedObj.rotation.x : 0;
      return;
    }
    vm.position.copy(this.camera.position);
    vm.quaternion.copy(this.camera.quaternion);
    if (big) { const walk = Math.min(1, (m?.speed || 0) / 3); vm.children[0].position.set(0, Math.abs(Math.sin(game.time * 3.6)) * 0.02 * walk, 0); return; }   // (it sways a little walking)
    const hold = vm.children[0], arm = swingArm(m), walk = Math.min(1, (m?.speed || 0) / 3);
    if (ITEMS[this.vmItem]?.gun && game.firearms) { this.gunView(game, hold, walk); return; }
    // (el arco: al tensarlo, al centro y con la cuerda hacia atrás)
    const pull = game.archery?.k || 0;
    pullBow(vm, pull);
    if (ITEMS[this.vmItem]?.bow) { const k = Math.min(1, pull * 3); hold.position.set(0.42 - 0.12 * k, -0.2 + 0.03 * k, -0.86); hold.rotation.set(0, 0, 0); return; }
    hold.rotation.z = 0;
    hold.position.set(0.38 + Math.cos(game.time * 4.5) * 0.01 * walk, -0.44 + Math.abs(Math.sin(game.time * 4.5)) * 0.015 * walk - Math.min(0, arm) * 0.025, -0.72);
    hold.rotation.x = -arm * 0.38;
  }
  // A long gun from your own eyes (firearms.js pose): low at the right, its muzzle a little down and in, swaying with the
  // walk; aimed (zoom), up to the eye, the sights in the middle of the view; kicked back and up by a shot; the rifle's bolt
  // worked (the gun canted and dipped a little), and loading, down before the chest and turned, a dip each round; the
  // shotgun broken open (actors.js gunParts). In m of the camera's frame and rad (VM_GUN)
  gunView(game, hold, walk) {
    const Q = game.firearms.pose, z = Q.zoom * (1 - Q.rk), rk = Q.rk, kick = Q.kick, H = VM_GUN.hip, A = VM_GUN.ads, L = VM_GUN.load;
    const shot = Q.k === 'shotgun', ay = (shot ? VM_GUN.adsShot : VM_GUN.adsRifle) - VM_GUN.adsTilt * (shot ? VM_GUN.postShot : VM_GUN.postRifle);   // (the eye over the rifle's sights, or along the shotgun's rib to its bead; lowered as much as the tilt lifts the sight)
    const w = walk * (1 - 0.85 * z), t = game.time * 4.5;
    const lerp3 = i => (H[i] + ((i === 1 ? ay : i === 3 ? VM_GUN.adsTilt : A[i]) - H[i]) * z) * (1 - rk) + L[i] * rk;
    const dip = Q.phase > 0 ? Math.sin(Q.phase * Math.PI) * 0.02 : 0;
    hold.position.set(lerp3(0) + Math.cos(t) * 0.01 * w, lerp3(1) + Math.abs(Math.sin(t)) * 0.012 * w - dip - 0.02 * Q.bolt * (1 - rk) - 0.012 * kick, lerp3(2) + VM_GUN.kickBack * kick);
    hold.rotation.set(lerp3(3) + VM_GUN.kickUp * kick * (1 - 0.4 * z), lerp3(4), lerp3(5) + 0.14 * Q.bolt * (1 - rk));
    gunParts(this.vmTool, Q.bolt, Q.open);
    const cheek = z < 0.6;   // (aimed, the stock is under the cheek: out of the view)
    if (this.vmTool.userData.stock && this.vmTool.userData.stock[0].visible !== cheek) for (const o of this.vmTool.userData.stock) o.visible = cheek;
  }
  // Hasta dónde puede alejarse la cámara sin meterse en el suelo; con houses, también sin cruzar una casa
  // (ARM: the ground looked up on the arm's grid, armGm, shared with armWalk, and every step m only through the stretches where
  // a grid sample at either end is under watch m over it: what a grid step can hide is a bump that high, so the reach is the
  // one of looking every step m all along; the houses, every step m as always. keep: 0 the arm's, 1 pitchOver's first, kept
  // as armC while the pivot and the arm stay still. block: only whether a house is in the way matters (pitchOver out of a pit),
  // so the ground is looked at only up to the first house, if any. The answer is read at once: the same object again next call)
  clearance(from, dir, max, inside, houses = true, keep = -1, block = false) {
    const step = 0.4, boxes = houses ? this.world.houseBoxes() : null;
    if (!ARM_GROUND) {
      for (let d = step; d <= max; d += step) {
        const q = this.probe.copy(from).addScaledVector(dir, d);
        if (q.y < this.camGround(q.x, q.z) + 0.3) return { reach: Math.max(1.5, d * 0.92), blocked: false, ground: true };
        if (boxes) for (const h of boxes) if (h !== inside && q.x > h.x0 && q.x < h.x1 && q.z > h.z0 && q.z < h.z1 && q.y < h.top(q.x, q.z) + 0.35) return { reach: d, blocked: true };
      }
      return { reach: max, blocked: false };
    }
    const K = keep >= 0 ? this.clC[keep] : null;
    if (K && K.n > 0 && Math.abs(K.max - max) < 0.02 && K.inside === inside && K.houses === houses && K.block === block && K.dive === !!this.diveCam && K.scene === this.camScene
      && (from.x - K.x) ** 2 + (from.y - K.y) ** 2 + (from.z - K.z) ** 2 < ARM.still * ARM.still && dir.x * K.dx + dir.y * K.dy + dir.z * K.dz > ARM.turn) { K.n--; return K; }
    const R = this.clWalk(from, dir, max, inside, boxes, step, block);
    if (K) {
      K.n = ARM.keep; K.x = from.x; K.y = from.y; K.z = from.z; K.dx = dir.x; K.dy = dir.y; K.dz = dir.z; K.max = max; K.inside = inside; K.houses = houses; K.block = block;
      K.dive = !!this.diveCam; K.scene = this.camScene; K.reach = R.reach; K.blocked = R.blocked; K.ground = R.ground;
    }
    return R;
  }
  clWalk(from, dir, max, inside, boxes, step, block) {
    const R = this.clR, watch = Math.max(ARM.watch, Math.abs(dir.y) * ARM.far);
    R.blocked = false; R.ground = false;
    if (block) {
      let hit = 0;
      if (boxes?.length) for (let d = step; d <= max && !hit; d += step) {
        const q = this.probe.copy(from).addScaledVector(dir, d);
        for (const h of boxes) if (h !== inside && q.x > h.x0 && q.x < h.x1 && q.z > h.z0 && q.z < h.z1 && q.y < h.top(q.x, q.z) + 0.35) { hit = d; break; }
      }
      if (!hit) { R.reach = max; return R; }
      max = hit;   // (the same d as walking: the ground before it, or that house)
    }
    this.armGo(from, dir);
    let i = 0, b = 0, gb = 0, fa = -1, fb = -1;   // (the grid sample i at b m, gb under it, fb over that; fa at the one before; at the pivot, -1: walked)
    for (let d = step; d <= max; d += step) {
      const q = this.probe.copy(from).addScaledVector(dir, d);
      while (d > b + 1e-9) {
        fa = fb; b = Math.min(max, this.armGrid(++i));
        const p = this.probe3.copy(from).addScaledVector(dir, b);
        gb = this.armGAt(b, p); fb = p.y - gb - 0.3;
      }
      if ((fa < watch || fb < watch) && q.y < (Math.abs(d - b) < 1e-9 ? gb : this.camGround(q.x, q.z)) + 0.3) { R.reach = Math.max(1.5, d * 0.92); R.ground = true; return R; }
      if (boxes) for (const h of boxes) if (h !== inside && q.x > h.x0 && q.x < h.x1 && q.z > h.z0 && q.z < h.z1 && q.y < h.top(q.x, q.z) + 0.35) { R.reach = d; R.blocked = true; return R; }
    }
    R.reach = max;
    return R;
  }
  // The arm's grid: sample i at ARM.step m each up to ARM.near, then ARM.far m each; and the sample at d m, or -1 off it
  armGrid(i) { return i <= ARM_G.nearN ? i * ARM.step : ARM.near + (i - ARM_G.nearN) * ARM.far; }
  armIdx(d) {
    const k = d <= ARM.near ? d / ARM.step : ARM_G.nearN + (d - ARM.near) / ARM.far;
    return k === Math.floor(k) && k < ARM_G.n ? k : -1;
  }
  // (the arm the samples are for: others, from here on, until the next frame)
  armGo(from, dir) {
    const M = this.armGm;
    if (M.x !== from.x || M.y !== from.y || M.z !== from.z || M.dx !== dir.x || M.dy !== dir.y || M.dz !== dir.z || M.scene !== this.camScene || M.dive !== !!this.diveCam) {
      M.s++; M.x = from.x; M.y = from.y; M.z = from.z; M.dx = dir.x; M.dy = dir.y; M.dz = dir.z; M.scene = this.camScene; M.dive = !!this.diveCam;
    }
  }
  // camGround under q, d m along the arm of armGo (kept when on the grid)
  armGAt(d, q) {
    const M = this.armGm, i = this.armIdx(d);
    if (i >= 0 && M.at[i] === M.s) return M.g[i];
    const g = this.camGround(q.x, q.z);
    if (i >= 0) { M.g[i] = g; M.at[i] = M.s; }
    return g;
  }
  // The ground round (x, z) for the camera: the highest camGround at it and r m away on the four sides (ARM)
  camNear(x, z, r) { return this.camRound(x, z, r, this.camGround(x, z)); }
  // Where the camera's floor is at the end of an arm d m long: camNear, its sides growing with d as along the arm (ARM)
  camFloor(x, z, d) { return ARM_GROUND ? this.camNear(x, z, ARM.r * Math.min(1, d / ARM.grow)) : this.camGround(x, z); }
  // (g: camGround at (x, z), already looked up)
  camRound(x, z, r, g) {
    return r > 0 ? Math.max(g, this.camGround(x + r, z), this.camGround(x - r, z), this.camGround(x, z + r), this.camGround(x, z - r)) : g;
  }
  // How far along dir from from the camera can go keeping margin over camNear (ARM): sampled along the arm, the crossing
  // found between the last two samples (so the reach does not jump by a step as the player moves); never under min, and
  // max if the pivot itself is already low (standing against a wall: nothing to keep from there). Kept while still (ARM.keep)
  armReach(from, dir, max, margin, min) {
    if (!ARM_GROUND || max <= min) return max;
    const C = this.armC;
    if (C.n > 0 && Math.abs(C.max - max) < 0.02 && C.margin === margin && C.min === min && C.dive === !!this.diveCam && C.scene === this.camScene
      && (from.x - C.x) ** 2 + (from.y - C.y) ** 2 + (from.z - C.z) ** 2 < ARM.still * ARM.still && dir.x * C.dx + dir.y * C.dy + dir.z * C.dz > ARM.turn) { C.n--; return C.reach; }
    const reach = this.armWalk(from, dir, max, margin, min);
    C.n = ARM.keep; C.x = from.x; C.y = from.y; C.z = from.z; C.dx = dir.x; C.dy = dir.y; C.dz = dir.z;
    C.max = max; C.margin = margin; C.min = min; C.dive = !!this.diveCam; C.scene = this.camScene; C.reach = reach;
    return reach;
  }
  // How far the arm will be able to go AHEAD.s from now (from: the pivot; yaw, pitch: the arm's), or max: with nothing in the
  // way then, going slowly, or just cut to somewhere else (looking back, another place: nothing to come in smoothly for)
  armAhead(from, yaw, pitch, max, dt) {
    if (!ARM_GROUND || dt <= 0) return max;
    const A = this.armA, dx = from.x - A.x, dz = from.z - A.z, da = Math.atan2(Math.sin(yaw - A.yaw), Math.cos(yaw - A.yaw)), far = 60 * dt + 0.5;
    A.x = from.x; A.z = from.z; A.yaw = yaw;
    if (!(dx * dx + dz * dz < far * far) || Math.abs(da) > 0.4) { A.vx = A.vz = A.w = A.c = A.t = 0; return max; }
    const k = Math.min(1, dt * AHEAD.smooth);
    // (c: how fast its way bends, rad/s, from how far the smoothed way is behind the one gone now: round a bend the pivot does not go straight on)
    A.c += (Math.atan2(A.vx * dz - A.vz * dx, A.vx * dx + A.vz * dz) * AHEAD.smooth - A.c) * k;
    A.vx += (dx / dt - A.vx) * k; A.vz += (dz / dt - A.vz) * k; A.w += (da / dt - A.w) * k;
    // (the shortest one found stays until the arm gets there, AHEAD.s later: a rim seen coming is not forgotten as the look
    // ahead goes past it. Looked up every other frame)
    A.t -= dt;
    if ((A.skip = !A.skip) || (A.vx * A.vx + A.vz * A.vz < AHEAD.speed * AHEAD.speed && Math.abs(A.w) < AHEAD.turn)) return A.t > 0 ? Math.min(max, A.r) : max;
    const r = this.armThen(from, yaw, pitch, max);
    if (r < max && (A.t <= 0 || r <= A.r)) { A.r = r; A.t = AHEAD.s; }
    return A.t > 0 ? Math.min(max, A.r) : max;
  }
  // (the look itself: how far the arm goes there, or max)
  armThen(from, yaw, pitch, max) {
    const A = this.armA;
    // (the pivot as high over the ground there as it is here)
    const b = Math.max(-AHEAD.turnMax, Math.min(AHEAD.turnMax, A.c * (AHEAD.s / 2 + 1 / AHEAD.smooth))), cb = Math.cos(b) * AHEAD.s, sb = Math.sin(b) * AHEAD.s;
    const x = from.x + A.vx * cb - A.vz * sb, z = from.z + A.vx * sb + A.vz * cb, g0 = this.camGround(x, z), up = from.y - this.camGround(from.x, from.z);
    const dir = dirOf(yaw + Math.max(-AHEAD.turnMax, Math.min(AHEAD.turnMax, A.w * AHEAD.s)), pitch, this.pdir);
    let d0 = 0, f0 = up - AHEAD.margin;
    if (f0 <= 0) return max;
    while (d0 < max) {
      const d = Math.min(max, d0 + 1), g = this.camGround(x + dir.x * d, z + dir.z * d), f = g0 + up + dir.y * d - g - AHEAD.margin;
      if (f < 0) return g - g0 > AHEAD.rise ? Math.min(max, Math.max(AHEAD.min, d0 + (d - d0) * f0 / (f0 - f))) : max;
      d0 = d; f0 = f;
    }
    return max;
  }
  // How far the arm goes over the ground alone, now (armWalk), never kept: asked for another pitch than the arm's own
  // (vehicles3d.js, the chase camera rising over a rim)
  armOver(from, dir, max, margin, min) { return ARM_GROUND ? this.armWalk(from, dir, max, margin, min) : max; }
  // The arm's length D, this frame: never past reach (in at once), coming in smoothly towards ahead (armAhead), and back out slowly
  armEase(D, reach, ahead, ease) {
    return reach < D ? reach : ahead < D ? D + (ahead - D) * ease(AHEAD.rate) : D + (Math.min(reach, ahead) - D) * ease(3);
  }
  // The clearance d m along the arm: over camNear (sides) or over camGround straight down only (ARM)
  armF(from, dir, d, margin, sides) {
    const q = this.probe3.copy(from).addScaledVector(dir, d), g = this.armGAt(d, q);
    return q.y - (sides ? this.camRound(q.x, q.z, ARM.r * Math.min(1, d / ARM.grow), g) : g) - margin;
  }
  armWalk(from, dir, max, margin, min) {
    this.armGo(from, dir);
    const fFrom = from.y - this.armGAt(0, from) - margin;   // (r 0 at the pivot: camNear is camGround)
    if (fFrom <= 0) return max;
    const watch = Math.max(ARM.watch, Math.abs(dir.y) * (ARM.far + ARM.r)), hor = Math.max(0.25, Math.sqrt(dir.x * dir.x + dir.z * dir.z));
    const back = ARM.step * Math.ceil(ARM.r / hor / ARM.step - 1e-6);
    let d0 = 0, f0 = fFrom, s0 = true;   // (s0: f0 is over camNear, with the side probes)
    while (d0 < max) {
      const d = Math.min(max, d0 + (d0 < ARM.near - 1e-6 ? ARM.step : ARM.far));
      const q = this.probe3.copy(from).addScaledVector(dir, d), g = this.armGAt(d, q);
      let f = q.y - g - margin, s = false;
      const w = f0 < watch || f < watch;
      if (w || d > max - ARM.lens - 1e-6) { f = q.y - this.camRound(q.x, q.z, ARM.r * Math.min(1, d / ARM.grow), g) - margin; s = true; }
      if (f < 0 || (w && !s0)) {
        // (two fine samples with the side probes: as always; else walked again every step m with them, from the last one
        // that had them, or from back before the last one; further back while that one is not clear either)
        if (s0 && d - d0 <= ARM.step + 1e-6) return Math.max(min, d0 + (d - d0) * f0 / (f0 - f));
        let a = d0, fa = f0;
        if (!s0) { a = Math.max(0, d0 - back) + ARM.step; do { a = Math.max(0, a - ARM.step); fa = a > 0 ? this.armF(from, dir, a, margin, true) : fFrom; } while (fa < 0); }
        const fd = s ? f : this.armF(from, dir, d, margin, true);
        while (a < d - 1e-6) {
          const b = Math.min(d, a + ARM.step), fb = b < d - 1e-6 ? this.armF(from, dir, b, margin, true) : fd;
          if (fb < 0) return Math.max(min, a + (b - a) * fa / (fa - fb));
          a = b; fa = fb;
        }
        f = fd; s = true;   // (clear up to d, with them)
      }
      d0 = d; f0 = f; s0 = s;
    }
    return max;
  }
  // El suelo para la cámara: el natural (el de la malla) o, en lo cavado y en la tierra apilada, el de esa casilla (llano). Con
  // el natural, en un hoyo el aire de encima contaba como tierra: la cámara se pegaba al jugador o se subía al borde
  // (asked by tile, not by point: the arm's samples and the four probes round each fall on a few tiles, and each tile is looked
  // up once a frame, camT; the height at the point is then heightAt's own sum, so the same to the last bit)
  camGround(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z), T = this.camT, i = (Math.imul(tx, 73856093) ^ Math.imul(tz, 19349663)) & (CAM_TILES - 1), S = this.camScene;
    if (T.scene !== S || T.digV !== S?.digV || T.terrain !== this.terrain) { T.scene = S; T.digV = S?.digV; T.terrain = this.terrain; T.s++; }
    const o = i * 6, V = T.v;
    if (T.at[i] !== T.s || T.x[i] !== tx || T.z[i] !== tz) {
      T.at[i] = T.s; T.x[i] = tx; T.z[i] = tz; T.looks++;
      const D = S?.digH?.(tx, tz);
      // (en lo cavado con agua, el agua: la cámara no se mete bajo ella, como en el agua de verdad)
      if (D !== null && D !== undefined) { T.kind[i] = 1; const wy = waterY(tx + 0.5, tz + 0.5); V[o] = D < wy && S.floodAt?.(tx, tz) !== undefined ? wy : D; }
      else T.kind[i] = this.terrain.tileAt?.(tx, tz, V, o) ? 2 : 0;
    }
    const P = this.diveCam ? null : this.camPond, lv = P && inDell(P, x, z) ? this.camLv : -Infinity;   // (swimming in a dell's pond: its water too, unless diving)
    if (T.kind[i] === 1) return Math.max(V[o], lv);
    let h;
    if (T.kind[i] === 2) {
      const fu = x - V[o] - (tx - V[o]), fv = z - V[o + 1] - (tz - V[o + 1]), a = V[o + 2], b = V[o + 3], c = V[o + 4], d = V[o + 5];
      h = fu + fv <= 1 ? a + (b - a) * fu + (c - a) * fv : d + (c - d) * (1 - fu) + (b - d) * (1 - fv);
    } else h = this.terrain.heightAt(x, z);
    // (el agua, como el suelo: la cámara no se mete bajo ella; buceando, sí: el suelo es el fondo)
    return this.diveCam ? h : Math.max(h, waterY(x, z), lv);
  }
  // The bed under (x, y) as drawn (the mesh), for what goes on it: dive.js reach, seabed3d.js
  bedY(x, y) { return this.terrain.heightAt(x, y); }
  // (pit: el jugador está en un hoyo, y el suelo también tapa; ahí se sube hasta 1,45 aunque sea más de 0,8: un hoyo hondo y
  // estrecho solo se ve desde muy arriba)
  pitchOver(from, pitch, dist, inside, pit = false) {
    const dir = this.pdir, shut = (q, keep) => { const r = this.clearance(from, dirOf(CAM.yaw, q, dir), dist, inside, true, keep, !pit); return r.blocked || (pit && r.ground); };
    if (!shut(pitch, 1)) return pitch;
    const top = pit ? Math.max(pitch, 1.45) : Math.min(1.4, pitch + 0.8);
    for (let q = pitch + 0.05; q <= top; q += 0.05) if (!shut(q)) return q;
    return pit ? top : pitch;
  }
  // Dónde tiene los pies el jugador (para la cámara): en el agua, en el fondo (como lo dibuja actors.js) o, nadando, donde
  // la cámara mira a su cabeza, a ras del agua (con los pies de verdad, a un metro largo, miraba bajo el agua y se pegaba a
  // él). Andando por lo hondo o saltando de ahí a la orilla, no más abajo que nadando: la cámara no se hunde de golpe
  feetY(scene, p) {
    if (p.swim) return (p.wl ?? waterY(p.x, p.y)) - SWIM_EYE - (DIVING ? (p.dive || 0) + (this.diveCam ? Math.max(0, p.sink || 0) : 0) : 0);   // (diving, that much deeper)
    if (p.depth > 0 && !p.boat && !p.aboard) return waterY(p.x, p.y) - Math.min(p.depth, SWIM_EYE);
    // (en barca por un canal cavado, a ras del agua como en un río: ahí groundY da su fondo, y la cámara se metía en la barca)
    if (p.boat || p.aboard) return Math.max(this.groundY(scene, p.x, p.y), (scene?.boatLv?.(p.x, p.y) ?? waterY(p.x, p.y)) - 0.3);
    return this.groundY(scene, p.x, p.y) + (p.floor || 0);   // (subido a algo: a una roca, a la torre)
  }
  // Altura del suelo donde pisa algo (en cuevas, el suelo es plano; but for the steep slopes of a natural cave, cavegen.js floorY)
  groundY(scene, x, y) {
    if (scene?.kind === 'grid') return scene.floorY ? scene.floorY(x, y) : 0;
    const L = scene?.levelAt?.(x, y);   // (sobre lo construido: a su altura; ver scenes.js)
    if (L !== null && L !== undefined) return L + (this.world.floorAt(x, y) ? 0.03 : 0);
    if (this.world.floorAt(x, y)) return 0.03;
    const D = scene?.digH?.(Math.floor(x), Math.floor(y));   // (lo cavado con la pala, llano a su altura: ver scenes.js)
    if (D !== null && D !== undefined) return D;
    return Math.max(this.terrain.heightAt(x, y), waterY(x, y) - 0.3);
  }
  // Lo que se apunta con el ratón (y donde va el marco de la casilla): el suelo de groundY, y en lo cavado que tiene agua, su
  // superficie. Con el fondo, el rayo cruzaba el agua y caía en la pared o en la orilla de enfrente, y el marco quedaba bajo
  // el agua, sin verse: no se sabía qué casilla del canal se iba a cavar o a rellenar
  aimY(scene, x, y) {
    // (up on an upper floor one built: one aims at it, world/storey.js)
    if (this.aimUp && scene?.upperAt?.(Math.floor(x), Math.floor(y))) return this.groundY(scene, x, y) + UP_H;
    const h = this.groundY(scene, x, y);
    const lv = waterY(Math.floor(x) + 0.5, Math.floor(y) + 0.5);
    return h < lv && scene?.floodAt?.(Math.floor(x), Math.floor(y)) !== undefined ? lv : h;
  }

  // ---------- fotograma ----------
  render(game) {
    // (un salto a punto de taparse: la última imagen se queda mientras se funde a negro; ver Game.coverJump)
    if (this.hold) return;
    const dt = Math.min(0.05, this.clock.getDelta()), t = game.time;
    // (in the tool wheel's slow motion the bodies and the particles go slower too; the camera and the sky, at real pace)
    const sdt = dt * (game.simScale ?? 1);
    // Las fotos de las texturas, antes del primer fotograma del mundo (como mucho 2,5 s; casi siempre ya han llegado en
    // la pantalla de entrada): así los materiales se hacen ya con la foto compartida (ver textures.js, photoTex). Si no
    // llegan a tiempo, se sigue con los lienzos pintados y la foto encima cuando llegue: igual de bien, con más memoria.
    // Una sola espera: si el menú ya ha esperado y adelantado los materiales (idle), no se vuelve a esperar; si empezó a
    // esperar, el plazo cuenta desde entonces. (antes de leer snapNext: el salto de cámara al empezar no se pierde)
    if (!this.photosOk) {
      this.photoT0 ||= this.idleT0 || performance.now();
      if (!this.warm && !photosSettled() && performance.now() - this.photoT0 < 2500) { this.renderer.setClearColor('#000000'); this.renderer.clear(); return; }
      this.photosOk = true;
    }
    const snap = this.snapNext; this.snapNext = false;
    // A oscuras (al entrar, en un salto: whenReady), lo de alrededor se hace por tandas de FILL_MS, sin pintar, en vez de
    // todo en el primer fotograma: en el Air eran 1,4-2,1 s de un tirón (los trozos, la naturaleza, lo lejano), con el juego
    // y la red parados. Así el juego sigue respondiendo y whenReady destapa cuando ya está todo (ver World3D.behind)
    const fill = this.prep && !this.prep.end ? FILL_MS : 0;
    const ease = rate => (snap ? 1 : Math.min(1, dt * rate));
    const scene = game.scene || game.menuWorld, cave = scene.kind === 'grid';
    this.shown = scene;
    // La vista de la cueva en la que se está (o ninguna). Las de las que ya no se pisan se sueltan al final del fotograma
    // (después de dibujar la nueva, que así hereda sus programas sin compilarlos otra vez): cada vez que se entra o se
    // cambia de nivel la escena es otra, y nunca se vuelve a la misma. La última se guarda, escondida, al salir al mundo
    // (unos 3 MB): si no, sus programas (el recorte, el techo, el hielo…) se soltarían con ella y entrar en la próxima
    // cueva sería compilarlos otra vez, con un tirón
    if (cave && !this.caves.has(scene)) this.caves.set(scene, new Cave3D(this, scene));
    if (cave) this.lastCave = scene;
    for (const [s, v] of this.caves) v.group.visible = s === scene;
    this.cave = cave ? this.caves.get(scene) : null;
    this.terrain.group.visible = this.terrain.water.group.visible = this.world.group.visible = this.world.spin.visible = this.sky.visible = !cave;
    this.updateSky(game, dt);
    // (el fondo, con el color de borrar: un fondo de escena borraría la imagen en cada una de las tres pasadas)
    if (cave) { this.scene.fog.color.set('#05050a'); this.scene.fog.near = 14; this.scene.fog.far = 40; this.renderer.setClearColor('#05050a'); }
    else this.renderer.setClearColor('#000000');
    try { this.vehicles3d.update(game, scene, sdt); } catch (e) { reportFault(e, 'VehiclesView.update'); }   // (before the camera: a seated one's goes with the vehicle)
    this.updateCamera(game, scene, dt, ease);
    // (a gun's kick: the view tipped up after a shot, easing back, firearms.js camKick; every view sets its own aim afresh each
    // frame above, so this never piles up. Off with Ajustes › Comfort › Camera shake)
    { const gk = game.firearms?.camKick || 0; if (gk > 1e-4 && game.player && !game.vehicles?.seat && !CAM.arch && !game.refit?.cam && Settings.v.shake !== false) this.camera.rotateX(gk); }
    this.updateUnder(game, scene, cave, dt);   // (with this frame's camera; after updateSky and the cave's fog, which it overrides)
    const target = this.cam.target;
    if (!cave) {
      this.terrain.world = scene.padK ? scene : null;   // (el suelo, llano junto a lo construido)
      this.terrain.update(scene.gen, target.x, target.z, snap && !fill ? 1e9 : 8, fill);
      this.world.update(game, scene, target, dt, snap, fill);
    } else this.cave.update(game, dt);
    // (lo que tardan los actores, de media cada medio segundo: para F3 y el banco)
    { const t0 = performance.now(); this.actors.update(game, scene, sdt, t); const ms = performance.now() - t0; this.actorsAcc = (this.actorsAcc || 0) + ms; this.actorsN = (this.actorsN || 0) + 1; this.actorsT = (this.actorsT || 0) + dt; if (this.actorsT >= 0.5) { this.actorsMs = this.actorsAcc / this.actorsN; this.actorsAcc = this.actorsN = this.actorsT = 0; } }
    this.first = CAM.first && !!game.player && !!game.scene && !game.player.down;
    { const p = game.player; this.wet = !!p && !!game.scene && !p.boat && !p.aboard && (p.swim || p.depth > 0.35 || !!game.vehicles?.seat); }   // (seated in a vehicle too: no silhouette through its body)   // (ver draw; vadeando con el agua por debajo de la rodilla, casi todo el cuerpo queda fuera y vale la silueta de siempre, que lo deja ver tras los árboles)
    this.updateViewmodel(game, this.first && !game.vehicles?.seat);   // (in a vehicle, nothing in the hand shows)
    this.routine3d.update(game, scene, sdt);
    this.trades3d.update(game, scene, sdt);
    this.visitors3d.update(game, scene);
    this.fauna3d.update(game, scene);
    this.business3d.update(game, scene, sdt);
    this.festive3d.update(game, scene, sdt);
    this.lunge3d.update(game, scene);
    this.fair3d.update(game, scene);
    this.inn3d.update(game, scene);
    this.lots3d.update(game, scene);
    this.hamletHouses3d.update(game, scene);
    this.encounters3d.update(game, scene);
    this.law3d.update(game, scene, sdt);
    this.tables3d.update(game, scene, dt);
    this.landmarks.update(game, scene, t);   // (before fx: it gives the far beams)
    this.fx.update(game, scene, sdt, t);
    (this.marks ||= new AnimalMarks(this)).update(game, scene);   // (a heart and a fork and knife over the animals: animalmarks.js)
    routeGround(this, game, scene, t);   // (the marked route on the ground: nothing at all without one, route3d.js)
    this.arrows.update(game, scene);
    this.guts.update(game, scene);
    this.looseBig.frame(game, scene);
    this.wrecks.update(game, scene);
    this.sheds.update(game, scene);
    this.lifts.update(game, scene);
    this.kills.update(game, scene);
    this.landTint.update(game, scene);
    this.tracks3d.update(game, scene);
    this.updateWater(t);
    paneFrame(this, game, dt, t);   // (the glass: glass3d.js)
    // El suelo se moja con la lluvia (en un minuto) y se seca despacio (unos cinco); el agua, con sus gotas
    { const r = game.days?.info?.rain || 0, k = r ? 1 : 0; this.wetNow = (this.wetNow || 0) + (k - (this.wetNow || 0)) * Math.min(1, dt * (k > (this.wetNow || 0) ? 0.05 : 0.01)); WET.value = this.wetNow; RAIN.value = r ? (r === 2 ? 1 : 0.6) : 0; SURF.wet.value = cave ? 0 : this.wetNow; SURF.q.value = LOW_Q || GFX.surf < 0 ? -1 : GFX.surf; }   // (the surface of what is built: surface3d.js)
    try { (this.ponds ||= new PondFx(this)).update(game, scene, dt); } catch (e) { reportFault(e, 'PondFx.update'); }   // (the ponds in the deepest dells: ponds3d.js, dells.js)
    if (PUDDLES_ON) try { (this.puddleFx ||= new PuddleFx(this)).update(game, scene, cave, dt, WET, PUDDLE); } catch (e) { reportFault(e, 'PuddleFx.update'); }   // (the soil's wetness and the puddles: puddles3d.js)
    this.skyU.time.value = t;
    this.sky.position.copy(this.camera.position);
    if (RAINBOW) try { (this.rainbow ||= new Rainbow(this)).update(game, cave, dt); } catch (e) { reportFault(e, 'Rainbow.update'); }   // (after the rain, low sun: rainbow3d.js)
    { const L = this.updateLights(game, scene, target); this.glow.update(game, scene, L.src, L.lit, this.cave ? this.cave.flames() : this.world.flames(), t, this.vehicles3d.lamps.glows); }
    // Sombras alrededor de lo que se ve (con la cámara baja se ve más lejos: la zona crece y se adelanta), alineadas a los
    // texels del mapa para que no tiemblen; el sol, quieto entre repintado y repintado de lo fijo (ver sunshadow.js)
    this.shadows.place(target, CAM.yaw, this.cam.low, cave, this.sunDir, (24 + 6 * this.cam.low) * GFX.shadowK);   // (GFX.shadowK: the preset's shadow reach, settings.js; 1 as made)
    contactSun(this.shadows.dir);   // (la sombra lejana de las copas cae hacia donde está pintado el sol de las sombras)
    if (cave) { this.sun.intensity = 0; this.hemi.intensity = 0.4; this.hemi.color.set('#8a9ac0'); this.hemi.groundColor.set('#2a2018'); this.setEnv(0.1); }
    // (under the water: less sun the deeper, the sky light tinted by the water, and the caustics on the bed by day; and the
    // sun's shadow map left as it is, neither what is fixed nor what moves: down there shadows are faint)
    if (!cave && this.uwK > 0) {
      const k = this.uwK;
      this.sun.intensity *= 1 + (Math.exp(-0.12 * (this.uwDepth || 0)) - 1) * k;
      this.hemi.color.lerp(UW_HEMI, 0.5 * k);
    }
    CAUST.k.value = !cave && this.under ? (1 - (this.night || 0)) * Math.max(0, Math.min(1, (this.sunDir?.y || 0) * 2)) * this.uwK : 0;
    CAUST.t.value = t;
    CAUST.u.value = !cave && this.under ? this.uwK : 0;   // (the shore's paint under the water, as wet mud: terrain.js BED_GLSL)
    if (this.under) this.shadows.hold = true;
    peopleFrame(this, cave, !!game.indoors && !game.underGlass);   // (the people's sky, after the light of the hour, the cave's and the water's)
    try { this.feet.update(game, scene, cave); } catch (e) { reportFault(e, 'FeetShadow.update'); }
    // (lo que esperaba a sus programas y ya los tiene, a la vista; y al entrar, a oscuras hasta que lo de alrededor está
    // compilado: ver prepare)
    this.openGates();
    if (this.prepare()) { this.renderer.setClearColor('#000000'); this.renderer.clear(); return; }
    // (what is near, in a small cube for the water, glass and metal: three/reflect3d.js; nothing at all with ?reflejos=0)
    if (REFL_ON && !this.reflFailed) try { (this.refl ||= new Reflections(this)).update(game, cave, target); } catch (e) { this.reflFailed = true; reportFault(e, 'Reflections.update'); try { this.refl?.mirror?.dispose(); this.refl?.resize(0); } catch {} }
    this.draw();
    this.refl?.afterFrame(cave);   // (what still water mirrors, for the next frames: mirror3d.js)
    this.drawn++;
    if (OUTLINE && !this.outliner.warm) this.outliner.prewarm();   // (its programs, before the first thing is aimed at)
    if (!this.kitWarm) { this.kitWarm = true; prewarmKit(this.renderer, this.camera, this.scene); prewarmSite(this.renderer, this.camera, this.scene); }   // (and the tools on the body's: kit3d.js)
    for (const [s, v] of this.caves) if (s !== scene && s !== this.lastCave) { v.dispose(); this.caves.delete(s); }
    this.stats(dt);
  }
  // En el menú y al entrar (el mundo no se dibuja: ver Game.render), se hornean los árboles lejanos de la estación de
  // donde se va a jugar, para que al empezar ya estén
  idle(game) {
    // (con las fotos ya aquí: la corteza de los árboles va en el horneado; como mucho 2,5 s, como el primer fotograma)
    if (!photosSettled() && performance.now() - (this.idleT0 ||= performance.now()) < 2500) return;
    // Los materiales de lo construido, de los modelos y de los tintes, el detalle del suelo y las fotos subidas a la gráfica,
    // uno por fotograma: así no se hacen todos de golpe en el primer fotograma del mundo (pintar la media de cada variante
    // y subir cada foto es casi un segundo en un portátil)
    if (!this.warm) this.warm = (function* (r) { baseMaterials(); yield; modelMats(); yield; tintMats(); yield; groundDetail(); yield; for (const t of photoBases()) { r.initTexture(t); yield; } })(this.renderer);
    if (!this.warm.done && !this.warm.next().done) return;
    this.warm.done = true;
    let season = 0;
    try {
      // (la del sitio: con jugador, la de donde está; en el menú, la de donde está la partida guardada; si no, la del pueblo)
      const d = game.days, at = game.player ? null : game.savedAt?.();
      season = d.season;
      season = d.lookAt(...(at || [d.here.x, d.here.y]));
    } catch {}
    this.world.prebake(season, game);
  }
  // Under the water (diving): is the camera under it (in the sea, a lake, a river or a flooded hole), and the view that goes
  // with it, eased over UW_EASE so crossing the surface never flashes. The fog and the background, the murk (its colour
  // through the same tone curve as the sky's horizon, so a level look shows no band between them), darker the deeper and
  // at night, closing in to 22 m by day, 14 at night and 16 in rain or in a lake, never nearer than 2.6 times the camera's
  // distance (the diver stays clear of it); no sky; the camera sees only to the fog. Never touches castShadow, the shadow
  // map switch or the fog's type: each would compile every program again. body.underwater (the #uw vignette, index.html)
  // and the muffled sound, only when it changes
  // Out of the water at once (game.render, when the game is left for the menu: render stops, so updateUnder would never
  // see the camera come out and the sound would stay muffled)
  leaveUnder() {
    if (this.under) {
      this.under = false;
      try { document.body.classList.remove('underwater'); } catch {}
      try { Audio.muffle(false); } catch {}
    }
    this.uwK = 0; this.underLight = 1;
    const far = farPlane();
    if (this.camera.far !== far) { this.camera.far = far; this.camera.updateProjectionMatrix(); }
  }
  updateUnder(game, scene, cave, dt) {
    const cp = this.camera.position;
    let under = false;
    if (DIVING && !cave && game.player && game.scene && cp.y < waterY(cp.x, cp.z) - 0.05 && this.terrain.heightAt(cp.x, cp.z) < cp.y)
      under = !!scene.natWater?.(cp.x, cp.z) || scene.floodAt?.(Math.floor(cp.x), Math.floor(cp.z)) !== undefined;
    // (in a dell's still pond, dells.js: only diving in it, under its own level)
    const D = game.dells, P = DIVING && !cave && this.diveCam ? this.camPond : null, lv = P ? this.camLv : waterY(cp.x, cp.z);
    if (P && cp.y < lv - 0.05 && D.pondDepth(cp.x, cp.z) > lv - cp.y) under = true;
    if (under) this.uwLv = lv;   // (kept while the view comes out of it; fx.js: the marine snow under it alone)
    if (under !== !!this.under) {
      this.under = under;
      if (under) this.uwKindAt = 0;
      try { document.body.classList.toggle('underwater', under); } catch {}
      try { Audio.muffle(under); } catch {}
    }
    const k0 = this.uwK || 0, k = (this.uwK = k0 + ((under ? 1 : 0) - k0) * Math.min(1, dt / UW_EASE));
    if (!under && k < 0.003) {
      this.uwK = 0; this.underLight = 1;
      const far = farPlane();
      if (this.camera.far !== far) { this.camera.far = far; this.camera.updateProjectionMatrix(); }
      return;
    }
    const depth = (this.uwDepth = Math.max(0, (this.uwLv ?? WATER_Y) - cp.y)), now = performance.now();
    // (sea or fresh water, twice a second: a lake's water is greener and murkier)
    if (under && now > (this.uwKindAt || 0)) {
      this.uwKindAt = now + 500;
      const b = scene.gen?.biomeAt?.(cp.x, cp.z);
      // (the shallow band of the sea is sea; rivers, lake shores and ponds, fresh: by the coast value, as classify)
      this.uwLake = !!P || b === B.LAKE || (b === B.SHALLOW && !!scene.gen && climate(cp.x, cp.z, scene.gen.seed, UW_C).C >= 0.36);
    }
    const night = this.night || 0, rain = this.weather?.rain ? 1 : 0, lake = !!this.uwLake;
    const light = (UW_DAY + (UW_NIGHT - UW_DAY) * night) * (rain ? 0.75 : 1) * Math.exp(-0.06 * depth);
    this.underLight = light / UW_DAY;   // (fx.js: the marine snow, lit as the murk)
    UW_MURK.copy(lake ? UW_LAKE : UW_SEA).multiplyScalar(light);
    this.terrain.water.uniforms.uMurk.value.copy(UW_MURK);   // (the surface seen from below, outside Snell's window)
    toneOut(UW_MURK, CURVA.exp, UW_OUT);
    let far = 22 + (14 - 22) * night;
    if (rain || lake) far = Math.min(far, 16);
    if (!CAM.first) far = Math.max(far, 2.6 * cp.distanceTo(this.cam.target));
    const fog = this.scene.fog;
    fog.color.lerp(UW_OUT, k); fog.near += (0.5 - fog.near) * k; fog.far += (far - fog.far) * k;
    if (under) { this.sky.visible = false; this.renderer.setClearColor(fog.color); }
    const want = under ? Math.ceil(fog.far + 4) : farPlane();
    if (this.camera.far !== want) { this.camera.far = want; this.camera.updateProjectionMatrix(); }
  }
  // El cielo que refleja el agua (el mismo que se ve: horizonte y cenit, el sol o la luna, su halo, la noche y las nubes) y
  // la ribera que se refleja junto a la orilla: el color de la hierba (o de la nieve) de la estación con la luz de ahora,
  // algo más oscuro (lo que sube en la orilla, hierba alta y árboles, se ve más en sombra que el suelo)
  updateWater(t) {
    const U = this.terrain.water.uniforms, S = this.skyU;
    U.time.value = t;
    U.sky.value.copy(S.horizon.value); U.skyTop.value.copy(S.top.value); U.sunDir.value.copy(S.sunDir.value);
    U.glow.value = S.glow.value; U.night.value = S.night.value; U.moon.value = S.moon.value * (0.12 + 0.88 * S.moonLit.value); U.cloudy.value = S.cloudy.value; U.cloudK.value = S.cloudK.value;
    const a = BANK[this.terrain.season] || BANK[0], k = Math.max(0.15, this.sunDir?.y || 0) * this.sun.intensity;
    U.bank.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity).add(TMP_C.copy(this.sun.color).multiplyScalar(k)).multiply(a).multiplyScalar(0.6 / Math.PI);
  }
  // Reparte las luces de cerca entre las fuentes más próximas al jugador (o a lo que mira la cámara). Devuelve las fuentes
  // del mundo o de la cueva (src, sin el farol del jugador) y las que tienen ahora luz de verdad (lit), para los halos y los
  // charcos de luz (glow.js)
  updateLights(game, scene, target) {
    const src = this.cave ? this.cave.lights() : this.world.lights(), lit = this.litNow ||= new Set();
    const near = src.concat(this.actors.lights, this.inn3d?.lights || []).map(s => [s, s.borrow ? -1 : (s.x - target.x) ** 2 + (s.z - target.z) ** 2]).sort((a, b) => a[1] - b[1]);   // (borrow: a vehicle's headlamps take their slot first, three/carlights3d.js)
    const t = game.time;
    lit.clear();
    this.pool.forEach((l, i) => {
      const s = near[i]?.[0];
      if (!s || near[i][1] > 30 * 30) { l.intensity = 0; return; }
      lit.add(s);
      l.position.set(s.x, s.y, s.z);
      l.color.set(s.color || '#ffb870');
      l.distance = s.range || 8;
      const flick = s.flicker ? 0.86 + Math.sin(t * 13 + i) * 0.07 + Math.sin(t * 29 + i * 2) * 0.06 : 1;
      l.intensity = (s.intensity ?? 3) * flick * (s.always ? 1 : 0.35 + 0.65 * Math.max(this.night, this.cave ? 1 : 0, game.indoors && !game.underGlass ? 0.8 : 0));
      if (ROOM_LIGHT) this.clipLight(i, this.lightBoxes(s, scene, game));
    });
    if (ROOM_LIGHT) for (let i = 0; i < this.pool.length; i++) if (!this.pool[i].intensity) POINT_ROOMS[i * ROOM_W].w = 0;
    return { src, lit };
  }
  // The boxes of a near light (structure.js lightRoom), kept on it: looked at again every ROOM_EVERY ms, and worked out again
  // only when something around it changed (a door, a wall, a window: areaVersion). In a cave, for one of the actors (a
  // player's lantern) or one marked noRoom (a vehicle's headlamps, moving too fast for it: three/carlights3d.js), none
  lightBoxes(s, scene, game) {
    if (s.noRoom || this.cave || !scene || scene !== game.world || s.x === undefined || !scene.deltas) return null;
    const now = performance.now(), c = s.room;
    if (c && c.scene === scene && now - c.at < ROOM_EVERY) return c.boxes;
    const v = areaVersion(scene, Math.floor(s.x), Math.floor(s.z));
    if (c && c.scene === scene && c.v === v) { c.at = now; return c.boxes; }
    let boxes = null;
    try { boxes = lightRoom(scene, s.x, s.z); } catch (e) { console.warn(e); }
    s.room = { scene, v, at: now, boxes };
    return boxes;
  }
  clipLight(i, boxes) {
    const R = POINT_ROOMS, o = i * ROOM_W;
    if (!boxes) { R[o].w = 0; return; }
    for (let b = 0; b < LIGHT_BOXES; b++) {
      const q = boxes[b], lo = R[o + b * 2], hi = R[o + b * 2 + 1];
      if (!q) { lo.w = 0; return; }
      lo.set(q[0], q[4], q[1], 1); hi.set(q[2], q[5], q[3], q[6]);
    }
  }
  // Tres pasadas: el mundo (el jugador solo deja su sombra), su silueta donde algo lo tapa y el jugador.
  // En primera persona, solo la primera y con el cuerpo dentro, del cuello abajo (actors.js fpBody: la cabeza no corta la
  // vista; la sombra y el espejo del agua lo ven entero). En el agua (wet), solo la primera y con el jugador dentro: lo que
  // queda bajo el agua se ve a través de ella, como los demás (con la silueta, el agua lo tapaba y salía blanco, como un fantasma)
  draw() {
    const r = this.renderer, first = this.first, mats = this.actors.playerMaterials(first), wet = this.wet && !first;
    r.autoClear = true;
    if (!wet && !first) for (const m of mats) { m.colorWrite = false; m.depthWrite = false; }
    this.actors.fpBody(first ? this.camera : null, first && this.viewmodel.visible);
    this.camera.layers.enableAll(); this.camera.layers.disable(1);
    r.shadowMap.needsUpdate = true;   // (en cada fotograma: sunshadow.js decide qué se rehace)
    keepArrays(r);   // (the programs made since the last frame: their uniform arrays, sent only when they change)
    // (la sombra de contacto, solo en la pasada del mundo y fuera de las cuevas: fuera de draw, quien dibuje con los mismos
    // materiales no la lee)
    contactOn(!this.cave);
    peopleOn(!this.cave);   // (in every pass, the player's too: peoplelight.js)
    this.refl?.beforeWorld();   // (the water's mirror, read only in this pass: mirror3d.js)
    r.render(this.scene, this.camera);
    this.refl?.afterWorld();
    contactOn(false);
    if (first || wet) { peopleOn(false); this.drawAo(); this.drawBloom(); this.drawOutline(); this.actors.fpBody(null); return; }
    r.autoClear = false;
    this.camera.layers.set(2);
    const back = mats.length ? this.onlyPlayer() : null;
    this.scene.overrideMaterial = SILHOUETTE;
    if (mats.length) r.render(this.scene, this.camera);
    this.scene.overrideMaterial = null;
    for (const m of mats) { m.colorWrite = true; m.depthWrite = true; }
    if (mats.length) r.render(this.scene, this.camera);
    back?.();
    peopleOn(false);
    this.camera.layers.enableAll(); this.camera.layers.disable(1);
    this.drawAo();
    this.drawBloom();
    this.drawOutline();
  }
  // The two passes of the player alone go over nothing else: each one walked the whole scene (over a thousand objects in the open
  // country), twice, for a body. The rest is out of sight for them (the lights stay: they are part of each program), and no matrix is
  // worked out again, as the world's pass has just done it. Returns what puts it all back
  onlyPlayer() {
    const S = this.scene, was = [], auto = S.matrixWorldAutoUpdate, body = this.actors.player?.obj;
    let o = body;
    while (o && o !== S) { const up = o.parent; if (!up) break; for (const c of up.children) if (c !== o && c.visible && !c.isLight) { c.visible = false; was.push(c); } o = up; }
    S.matrixWorldAutoUpdate = false;
    return () => { for (const c of was) c.visible = true; S.matrixWorldAutoUpdate = auto; };
  }
  // The screen-space occlusion (three/ssao.js; Ultra's aoMode 'screen', GFX.ao), multiplied over the finished frame before the
  // bloom: made the first time it is wanted and freed when it is switched off, never with ?ao=0, ?opcionesmenu=0, ?q=low or on phones
  drawAo() {
    if (!GFX.ao || LOW_Q || this.aoFailed) { if (this.ssao) { this.ssao.dispose(); this.ssao = null; } return; }
    // (a fault turns it off until the page is reloaded: not one report a frame)
    try { (this.ssao ||= new SSAO(this.renderer)).draw(this.scene, this.camera, this.sun, this.hemi); } catch (e) { this.aoFailed = true; this.ssao?.dispose(); this.ssao = null; reportFault(e, 'SSAO.draw'); }
  }
  // The glow round what is bright (three/bloom.js), over the finished frame and before the aim's mark: made the first time it
  // is wanted, never with ?bloom=0 or ?q=low
  drawBloom() {
    if (!BLOOM || LOW_Q || this.bloomFailed || !(GFX.bloom > 0)) return;
    // (a fault turns it off until the page is reloaded: not one report a frame)
    try { (this.bloom ||= new Bloom(this.renderer)).draw(GFX.bloom, this.cave ? 1 : this.night, GFX.bloom > BLOOM_K.soft ? 'normal' : 'soft'); } catch (e) { this.bloomFailed = true; reportFault(e, 'Bloom.draw'); }
  }
  // What is aimed at with the cursor (game.highlight), marked: a white dot in its middle (ui/aimdot.js; the key and what it
  // does go to its right, ui/prompts.js), or with ?contorno=0 the yellow outline of before. Not a mark on the ground
  // (tracks.js): its tag says it, and what the click would take there keeps its own mark
  drawOutline() {
    const g = this.game, h = g?.touchCtx && g.mouse?.front ? null : g?.highlight, a =   // (a phone in third person: the row stands on the thing itself, no dot; ui/prompts.js)
      g && this.shown === g.scene && ((h && h.track === undefined ? h : null) || this.gatherAim(g));
    if (OUTLINE) { if (a) this.outliner.draw(this.renderer, this.camera, a, g.scene, g.player, g.time); return; }
    (this.dot ||= new AimDot()).show(a && g.player ? this.outliner.point(a, g.scene, g.player) : null, this.camera);
    this.dotFor = this.dot.at ? a : null;
  }
  // The dot's place on the screen ([x, y] CSS pixels) while it is on a, else null (ui/prompts.js)
  dotAt(a) { return a && a === this.dotFor ? this.dot.at : null; }
  // What the tool in hand goes for (gather.js target) when it is a tree, a rock or a bush drawn by nature3d.js: outlined
  // like the rest, with its own instances (fx.js no longer puts a ring at its feet). Null otherwise
  gatherAim(g) {
    const o = g.mode === 'play' && !(g.highlight && g.highlight.track === undefined) && !g.build?.on && g.scene === g.world && g.gather?.target?.obj;
    if (!o?.key || !this.world.natureParts?.(o.key)?.length) return null;
    return (this.gatherA?.tree === o) ? this.gatherA : (this.gatherA = { kind: 'gather', tree: o, box: null });
  }
  // How tall the person drawn for e is, for its aim box (game.js aimTargets); def if it is not a person
  personHeight(e, def) { const P = this.actors?.models.get(e)?.person; return P?.height ? P.height + 0.05 : def; }
  // (also what the cursor aims at against the real shapes: game.js aimed)
  get outliner() { return (this.outline ||= new Outline(this)); }
  // Fotogramas por segundo, con el tiempo de verdad (dt viene recortado: con él nunca bajaría de 20). En Auto, si va
  // lento un rato, se prueba un escalón de resolución menos (ver autoScale)
  stats(dt) {
    const now = performance.now(), real = (now - (this.lastFrame ?? now)) / 1000;
    this.lastFrame = now;
    // (un parón o la pestaña oculta no cuentan; sin el foco, a 20 fps a propósito, tampoco: la resolución automática bajaría)
    if (real > 0 && real < 0.25 && !this.capped) { this.frames++; this.acc += real; }
    if (this.acc > 0.5) {
      this.fps = this.frames / this.acc;
      if (this.auto) this.autoScale(this.fps, this.acc);
      this.frames = 0; this.acc = 0;
    }
    const info = this.renderer.info.render;
    this.lastInfo = { calls: info.calls, triangles: info.triangles };   // (lo del último fotograma, para el panel de F3)
    this.renderer.info.reset();
  }

  // Resolución automática: empieza al máximo (×2 en una pantalla Retina) y, si va lento unos segundos, baja un
  // escalón. Luego mira si ha servido: si no va al menos un 10 % mejor, vuelve al de antes y ya no baja más. Por
  // debajo de cierto punto lo que frena no es la gráfica (en un MacBook Air, de ×1 a ×0,75 se ganan 1-3 ms y la
  // imagen se emborrona), y perder nitidez sin ganar fotogramas no compensa.
  autoScale(fps, span) {
    const a = (this.scaling ||= { slow: 0, sum: 0, floor: 0.75, trial: null });
    if (a.trial) {
      if ((a.trial.wait -= span) > 0) return;   // (un momento para que se asiente el cambio)
      a.trial.t += span; a.trial.sum += fps * span;
      if (a.trial.t < 2) return;
      if (a.trial.sum / a.trial.t < a.trial.before * 1.1) { a.floor = a.trial.from; this.setScale(a.trial.from); }
      a.trial = null; a.slow = a.sum = 0;
      return;
    }
    if (fps < 40) { a.slow += span; a.sum += fps * span; } else a.slow = a.sum = 0;
    const next = Math.round((this.pixelRatio - 0.25) * 4) / 4;
    if (a.slow >= 2 && next >= a.floor) { a.trial = { from: this.pixelRatio, before: a.sum / a.slow, t: 0, sum: 0, wait: 1 }; this.setScale(next); }
  }
  setScale(x) { this.pixelRatio = x; this.renderer.setPixelRatio(x); this.resize(); }

  // Casilla bajo un punto de la pantalla: el rayo desde la cámara hasta el suelo
  // (se avanza por el rayo, a pasos que crecen con la distancia, hasta que baja del suelo: así acierta
  // también con el terreno en cuesta y con la cámara en primera persona)
  tileAt(clientX, clientY) { const p = this.pointAt(clientX, clientY); return p && [Math.floor(p[0]), Math.floor(p[1])]; }
  // El punto del suelo bajo el ratón (x, y de la rejilla, con decimales)
  // El rayo que sale de la cámara por un punto de la pantalla: origen y dirección, [x, altura, y] del mundo
  rayAt(clientX, clientY) {
    if (!this.shown) return null;
    this.raycaster.setFromCamera(new THREE.Vector2((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1), this.camera);
    const { origin: o, direction: d } = this.raycaster.ray;
    return { o: [o.x, o.y, o.z], d: [d.x, d.y, d.z] };
  }
  pointAt(clientX, clientY) {
    const scene = this.shown;
    if (!scene) return null;
    const ndc = new THREE.Vector2((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const o = this.raycaster.ray.origin, d = this.raycaster.ray.direction;
    if (d.y > -1e-3) return null;
    let prev = 0;
    for (let t = 0.05; t < 160; t += 0.08 + t * 0.015) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y <= this.aimY(scene, x, z)) {
        // Afinar entre el paso anterior y este
        let a = prev, b = t;
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (o.y + d.y * m <= this.aimY(scene, o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        return [o.x + d.x * b, o.z + d.z * b];
      }
      prev = t;
    }
    return null;
  }
  // Sin transiciones en el próximo fotograma (al empezar, al cambiar de escena)
  snap() { this.snapNext = true; this.snapT = performance.now(); this.cam.pitchNow = this.cam.distNow = null; if (this.world) this.world.behind = true; }
  // Espera (como mucho ms) a que el suelo de alrededor de la cámara esté hecho y sus programas de sombreado compilados:
  // para no destapar la vista sobre el vacío ni con el juego parado compilando (ver prepare). Siempre acaba: si la vista
  // no llega a pintar (un error en cada fotograma) o otra espera ocupa su sitio, por tiempo (WAIT_MAX de más)
  whenReady(ms = 1500) {
    const T0 = performance.now(), target = this.cam.target, P = { t0: T0, ms, busy: null };
    let frames = 0, t0 = T0;   // (dos fotogramas de margen: que la vista haya pasado ya al mundo nuevo)
    this.prep = P;
    // (mientras render espera a las fotos, no se pide suelo: el plazo empieza al acabar esa espera, que dura 2,5 s como mucho)
    return new Promise(res => {
      const look = () => {
        const now = performance.now();
        if (!this.photosOk && now - T0 < ms + 2600) { frames = 0; t0 = now; }
        // (y lo de alrededor, hecho: con fill va por tandas, y las personas de cerca; como mucho hasta PREP_MAX de más, como
        // compilar)
        const built = ((this.cave || !this.world.behind) && !this.actors.waitNear) || now - t0 > ms + PREP_MAX;
        const mine = this.prep === P, ground = (this.cave || this.terrain.ready(target.x, target.z) || now - t0 > ms) && built;
        // (con el suelo listo y lo de alrededor compilado, aún dos fotogramas pintados a oscuras: los programas de la pasada
        // de sombras que no se pueden prever salen ahí, y no al destapar. Compilar puede alargar la espera hasta PREP_MAX)
        if (ground && (P.done || !mine || now - T0 > ms + PREP_MAX)) { P.end = true; P.d0 ??= this.drawn; }
        const done = ++frames > 2 && P.end && this.drawn - P.d0 >= 2;
        if (done || now - T0 > ms + 2600 + PREP_MAX + WAIT_MAX) {
          if (!done) console.warn('Gráfica: la entrada no ha acabado de prepararse a tiempo; se destapa igual');
          if (this.prep === P) this.prep = null;
          res();
        } else requestAnimationFrame(look);
      };
      look();
    });
  }

  // ---------- programas de sombreado ----------
  // Compilar un programa (en una Iris Plus, de decenas a cientos de ms cada uno) al pintar para el juego entero: la gráfica
  // lo necesita ya. Con KHR_parallel_shader_compile se puede pedir antes y seguir a lo nuestro mientras la gráfica lo hace
  // aparte. Así:
  // - al entrar a jugar o en una cueva (whenReady), a oscuras, se compila todo lo de alrededor antes de pintar nada
  //   (prepare), y el fundido no se queda parado;
  // - después, lo nuevo que montan world3d.js y actors.js pasa por gate: si trae un programa que la gráfica no tiene, se
  //   esconde hasta que está (unos cientos de ms, en el borde de lo que se ve) en vez de parar todo al pintarlo. Lo de
  //   cerca no: mejor un parón que un hueco junto al jugador (ver gateNear).
  // Cada vez, también los programas de la pasada de sombras que se pueden prever (depthProxies).
  // Lo que ya está compilado se reconoce en el acto (la caché de programas de Three): no cuesta más que preguntar.
  // Devuelve los programas que aún no están: los nuevos y los que ya pidió otro y se están compilando
  compileFor(root) {
    const r = this.renderer, P = r.info.programs, n0 = P ? P.length : 0, wait = new Set();
    const rt = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
    try {
      // (sin destino: con la curva de tono y el sRGB de la pantalla, como al pintar el mundo)
      r.setRenderTarget(null);
      // (en las dos pasadas, también los que ya había pedido otro y aún no están: Three reutiliza el pendiente)
      const add = mats => { for (const m of mats) { const p = r.properties.get(m).currentProgram; if (p && !ready(p)) wait.add(p); } };
      add(r.compile(root, this.camera, this.scene));
      // (la sombra se pinta en su mapa: sin curva y en lineal, y sin escena, así que sin niebla, con las mismas luces. El
      // destino da igual mientras sea uno: el mapa aún no existe antes del primer fotograma)
      const D = this.depthProxies(root), fog = this.scene.fog;
      if (D.children.length) { r.setRenderTarget(this.depthRT ||= new THREE.WebGLRenderTarget(1, 1)); this.scene.fog = null; try { add(r.compile(D, this.camera, this.scene)); } finally { this.scene.fog = fog; } }
    } catch (e) { console.warn('Programas: no se han podido pedir antes', e); }
    finally {
      r.setRenderTarget(rt, face, mip);
      // (las copias, fuera aunque algo falle: retienen los objetos de verdad; y las de profundidad no se quedan con las
      // texturas: las de una persona que ya no está no se soltarían)
      if (this.depthRoot) this.depthRoot.children.length = 0;
      for (const d of this.depthMats?.values() || []) d.map = d.alphaMap = d.displacementMap = null;
    }
    if (P) for (let i = n0; i < P.length; i++) if (P[i] && !ready(P[i])) wait.add(P[i]);   // (the list can shrink meanwhile: a season change rebuilds the ground)
    return [...wait];
  }
  // Lo que da sombra, con el material con el que lo pinta en el mapa la pasada de sombras de Three (getDepthMaterial):
  // el suyo propio (customDepthMaterial) o uno de profundidad con lo que Three le copia del material (la cara, la textura,
  // el recorte). El común lo comparten todos y su programa depende del orden en que se pintan: así salen todas las
  // variantes que pueden tocar (alguna de más, en paralelo; mejor que una de menos al pintar). Son copias vacías del objeto
  // (Object.create), solo para compilar
  depthProxies(root) {
    const D = (this.depthRoot ||= new THREE.Group()), C = (this.depthMats ||= new Map());
    root.traverse(o => {
      if (!o.castShadow || !o.material || !(o.isMesh || o.isLine || o.isPoints)) return;
      for (const m of [].concat(o.material)) {
        if (!m || !m.visible) continue;
        let d = o.customDepthMaterial;
        if (!d) {
          const k = `${m.side}|${m.shadowSide}|${!!m.map}|${!!m.alphaMap}|${m.alphaTest > 0}|${!!m.displacementMap}`;
          if (!(d = C.get(k))) C.set(k, (d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })));
        }
        // (con lo que le pone Three a ese material justo antes de pintar)
        d.side = m.shadowSide !== null ? m.shadowSide : SHADOW_SIDE[m.side];
        d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; d.displacementMap = m.displacementMap; d.displacementScale = m.displacementScale;
        const p = Object.create(o);
        p.children = []; p.material = d;
        D.children.push(p);
      }
    });
    return D;
  }
  // Lo nuevo que entra en la escena (un trozo, un bloque lejano, un tejado, una persona o un animal): si sus programas ya
  // están, show() en el acto; si no, se piden y show() cuando estén. Sin show, se esconde (visible) y se enseña luego: solo
  // para grupos cuya visibilidad no toca nadie más. box ([x0, z0, x1, z1] del mundo, lo que ocupa): si queda cerca, en el
  // acto (ver gateNear); al enseñarlo, solo se repintan las sombras de lo fijo si cae en su zona. Antes del primer
  // fotograma, y mientras prepare, todo pasa sin esperar
  gate(obj, show = null, box = null) {
    if (!this.drawn || this.prep || !this.renderer.extensions.has('KHR_parallel_shader_compile')) { show?.(); return; }
    if (this.gateNear(box)) { this.gateStats.near++; show?.(); return; }
    // (preguntar a Three cuesta: recorre la escena entera para las luces y calcula la clave de cada malla, unos 0,4 ms
    // por malla en una Iris Plus. Lo que ya se ha visto listo, sin preguntar: ver unknown)
    const t = performance.now(), fresh = this.unknown(obj), progs = fresh.length ? this.compileFor(obj) : [];
    this.gateStats.askMs += performance.now() - t; this.gateStats[fresh.length ? 'asked' : 'known']++;
    if (!progs.length) { this.remember(fresh); show?.(); return; }
    // (al enseñarlo, lo fijo del mapa de sombras se repinta: mientras estaba escondido no daba sombra)
    if (!show) { obj.visible = false; show = () => { obj.visible = true; this.shadows?.stale(false, box); }; }
    (this.gated ||= []).push({ progs, show, fresh, t0: performance.now() });
    this.gateStats.held++;
  }
  // Las mallas de obj cuyo programa no se ha visto aún listo: material (y su versión), clase de malla (instanciada, con
  // color por pieza, con esqueleto…), si recibe y da sombra y qué datos trae la geometría; con lo que de la escena cambia
  // el programa (las luces son siempre las mismas: el sol, el cielo y PointLights fijas). Si algo se escapa, se compila
  // al pintar, como antes de gate
  unknown(obj) {
    const r = this.renderer, fog = this.scene.fog, ctx = `${r.shadowMap.enabled}|${r.toneMapping}|${r.outputColorSpace}|${fog ? fog.isFogExp2 ? 2 : 1 : 0}`;
    if (this.known?.ctx !== ctx) this.known = { ctx, m: new WeakMap() };
    const K = this.known.m, out = [];
    obj.traverse(o => {
      if (!o.material || !(o.isMesh || o.isLine || o.isPoints)) return;
      const g = o.geometry, a = g?.attributes, mo = g?.morphAttributes;
      const sig = `${o.isInstancedMesh ? 'i' : ''}${o.instanceColor ? 'c' : ''}${o.isSkinnedMesh ? 's' : ''}${o.isBatchedMesh ? 'b' : ''}${o.receiveShadow ? 'r' : ''}${o.castShadow ? 'd' + (o.customDepthMaterial?.id ?? '') : ''}${o.isPoints ? 'p' : o.isLine ? 'l' : ''}|${a ? Object.keys(a).join() : ''}|${a?.color?.itemSize || 0}|${mo ? Object.keys(mo).join() : ''}`;
      for (const m of [].concat(o.material)) if (m && !K.get(m)?.has(sig + '|' + m.version)) out.push([m, sig + '|' + m.version]);
    });
    return out;
  }
  remember(list) {
    const K = this.known?.m;
    if (K) for (const [m, k] of list) { let s = K.get(m); if (!s) K.set(m, (s = new Set())); s.add(k); }
  }
  // ¿Cerca de la cámara? Lo que queda a menos de GATE_NEAR no espera escondido a sus programas: un hueco junto al jugador
  // (el trozo que pisa, la casa que edita, un monstruo que se le acerca) se ve mucho más que un parón. Tras un salto
  // (snap: /tp, cruzar el polo, volver a casa al morir) lo de alrededor llega en varios fotogramas, todo nuevo: durante
  // un par de segundos, también lo de un poco más lejos. Lo del borde de lo que se ve sí espera
  gateNear(box) {
    if (!box) return false;
    const t = this.cam.target, dx = Math.max(box[0] - t.x, 0, t.x - box[2]), dz = Math.max(box[1] - t.z, 0, t.z - box[3]);
    const R = performance.now() - (this.snapT ?? -1e9) < 2000 ? GATE_NEAR_SNAP : GATE_NEAR;
    return dx * dx + dz * dz < R * R;
  }
  // Cada fotograma, antes de pintar: lo que ya tiene sus programas (o lleva demasiado esperando) se enseña
  openGates() {
    const G = this.gated;
    if (!G?.length) return;
    const now = performance.now();
    for (let i = G.length - 1; i >= 0; i--) {
      const g = G[i];
      const ok = g.progs.every(ready);
      if (now - g.t0 < GATE_MAX && !ok) continue;
      G.splice(i, 1);
      this.gateStats.ms = Math.max(this.gateStats.ms, now - g.t0);
      // (para F3: qué programa no ha llegado a tiempo, para saber por qué)
      if (ok) this.remember(g.fresh); else this.gateStats.top = g.progs.filter(p => !ready(p)).map(p => p.name).join(', ');
      try { g.show(); } catch (e) { console.warn(e); }
    }
  }
  // Al entrar (whenReady), hasta destapar: cada vez que hay algo nuevo en la escena se compila todo lo que falte, en
  // paralelo, y no se pinta hasta que está. Devuelve true si este fotograma no se pinta
  prepare() {
    const P = this.prep;
    if (!P || P.end) return false;
    const now = performance.now();
    if (P.busy) { const ok = P.busy.every(ready); if (now - P.busyT < PREP_MAX && !ok) return true; if (!ok) P.late = true; P.busy = null; }
    // (lo de alrededor llega en varios fotogramas, del otro hilo y por tandas: cada vez, solo lo que no se ha mirado aún,
    // con copias vacías de cada objeto; la primera, también el suelo y el agua, que llegan los últimos)
    const seen = (P.seen ||= new WeakSet()), N = (this.prepRoot ||= new THREE.Group());
    if (!P.warm) { P.warm = true; N.children.push(...this.terrain.proxies().children, ...this.world.seabed.proxies().children, ...this.world.traps.proxies().children, ...this.fx.underProxies().children, ...this.tracks3d.proxies().children); }
    // (and the variants on the list, warmup.js: those that can be made already; the rest on a later frame of this entry)
    N.children.push(...warmObjects(P.warmed ||= new Set()));
    this.scene.traverse(o => { if (o.material && !seen.has(o)) { seen.add(o); const q = Object.create(o); q.children = []; N.children.push(q); } });
    let progs = [];
    if (N.children.length) {
      const t = performance.now();
      (P.fresh ||= []).push(...this.unknown(N));
      progs = this.compileFor(N);
      N.children.length = 0;
      this.gateStats.prepMs += performance.now() - t; this.gateStats.prep += progs.length;
    }
    P.done = !progs.length || !this.renderer.extensions.has('KHR_parallel_shader_compile');
    // (todo lo de la entrada, listo: gate no lo vuelve a preguntar. Si algo llegó al tope sin estar, no se apunta nada)
    if (P.done && !progs.length && !P.late) this.remember(P.fresh || []);
    if (P.done) P.fresh = null;
    if (!P.done) { P.busy = progs; P.busyT = now; return true; }
    // (y, hasta que whenReady dice que está todo, tampoco se pinta: está tapado, y lo que va llegando por tandas no se ve;
    // así la gráfica queda libre para compilar. Los dos fotogramas de después de P.end sí se pintan, aún tapados)
    return true;
  }
  // ¿Hay rato libre a oscuras? Tapado (whenReady), con lo de alrededor ya hecho y esperando a algo que no es este hilo (los
  // programas que compila la gráfica aparte, el suelo que calcula el otro hilo): ahí se pueden adelantar las personas
  // (Actors.prewarm) sin alargar lo que se está a oscuras. Sin whenReady, tapado por otra cosa: sí (como antes)
  coverSpare() {
    const P = this.prep;
    if (!P || P.end) return !P;
    if ((!this.cave && this.world.behind) || this.actors.waitNear) return false;
    return !!P.busy || (!this.cave && !this.terrain.ready(this.cam.target.x, this.cam.target.z));
  }
}
// (el color de la ribera reflejada en el agua, por estación: hierba de primavera, de verano, parda de otoño y nieve)
const BANK = ['#4f6a3a', '#5c6a38', '#6e5a36', '#c9ced2'].map(c => new THREE.Color(c)), TMP_C = new THREE.Color();
const ENV_DAY = 0.08;   // el reflejo del cielo a pleno día (setEnv: poco, aclaraba y apagaba el contraste)
const FILL_MS = 40;      // ms por fotograma para hacer lo de alrededor mientras está tapado (ver render; el doble para lo nuevo)
const PREP_MAX = 6000;   // ms que compilar puede alargar la espera al entrar (a oscuras, pero sin parar el juego)
const GATE_MAX = 4000;   // ms que algo nuevo puede quedar escondido esperando a sus programas (luego se pinta igual)
const WAIT_MAX = 3000;   // ms de más que whenReady espera, como mucho, a que la vista pinte a oscuras (luego se destapa igual)
const GATE_NEAR = 28;        // m alrededor de la cámara en los que lo nuevo se pinta en el acto (ver gateNear)
const GATE_NEAR_SNAP = 56;   // y justo después de un salto (lo de alrededor que se hace con todo, NEAR trozos)
// Un programa listo, o soltado mientras se esperaba (WebGLProgram.destroy deja program sin nada: no estará nunca, y
// preguntarle da error en cada fotograma)
const ready = p => p.program === undefined || p.isReady();
// (la cara que pinta la pasada de sombras de Three según la del material: ver depthProxies)
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const SILHOUETTE = new THREE.MeshBasicMaterial({ color: '#ffe8b0', transparent: true, opacity: 0.45, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });
const dirOf = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
