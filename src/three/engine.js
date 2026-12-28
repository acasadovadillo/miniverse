// The game drawn in 3D. Each frame copies the game's state (the world by chunks, what is built, the
// people, the animals, the effects) into a Three.js scene and paints it from a camera that orbits
// round the player: it turns (← →), tilts from ground level to nearly overhead (↑ ↓) and zooms in or out
// (+ −), always with smooth acceleration and braking. It does not go through the ground and, if a house comes between
// it and the player, it rises just enough to see them over the roof. The sun follows the game's hour (and the moon at
// night), the sky has clouds, and there is rain, snow, storms and fog as the weather says.
import { HOME_H } from '../world/homeat.js';
import { NORTH_YAW } from '../heading.js';
import { CityView } from './city3d.js';
import { TrafficView } from './traffic3d.js';
import { CrowdView } from './crowd3d.js';
import { BoundaryView } from './boundary3d.js';
import { hitsCircle } from '../world/fit.js';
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
import { CENTER, inBounds } from '../world/village.js';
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
import { FellingView } from './felling3d.js';
import { safeCompileAsync } from './safecompile.js';
import { Actors, toolModel, swingArm, pullBow, wearLook, gunParts } from './actors.js';
import { eyeStroke } from './toolpose3d.js';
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
const SKY_LAST = 1e6;   // the sky's draw order (see makeSky)

// The near lights (hearths, torches…) are at most six (see makeLights). They are not Three's PointLights: their uniform arrays,
// with the boxes below 330 numbers, cost a third of the graphics card's frame on the Air (14 of 39 ms in the village, by day) in
// every pixel, read or not. They go in a small texture (poolTex: a row a light), read only by the pixels within a light's reach,
// where the sum is Three's own (getDistanceAttenuation, RE_Direct). A row: x y z and reach; the colour by its intensity, and
// whether it has boxes; its boxes. poolBox: the box outside which each one adds nothing that is seen (its middle and its half
// sides: where its light fades out, cut to its room), the only thing every pixel looks at: by day the six change 2 or 3 pixels in
// a hundred. poolK: how many are lit (updateLights puts them first) and the whole metres all of it is measured from, so it is as
// fine far from the origin. It is all put in before any material is compiled: the chunk is shared by
// all, also by the other renderers (portraits, icons), where poolK says none is lit (render)
// And each one only where it really reaches (structure.js lightRoom): a light inside a closed room does not go through its
// walls, its roof or its floor, only out of its open doors and windows. POINT_ROOMS: per light, LIGHT_BOXES boxes of the world
// (two vec4 each: x0 h0 y0 on, x1 h1 y1 soft); with its first box off, the light lights all round. ?roomlight=0: no clipping
const ROOM_LIGHT = !apagada('roomlight'), ROOM_W = LIGHT_BOXES * 2, POOL_N = 6, POOL_W = ROOM_W + 2, POOL_DECAY = 1.4;
export const POINT_ROOMS = Array.from({ length: POOL_N * ROOM_W }, () => new THREE.Vector4());
export const POOL_K = new Float32Array(4), POOL_BOX = new Float32Array(POOL_N * 8), POOL_DATA = new Float32Array(POOL_W * POOL_N * 4);
export const POOL_TEX = new THREE.DataTexture(POOL_DATA, POOL_W, POOL_N, THREE.RGBAFormat, THREE.FloatType);
POOL_TEX.isTexture = false;   // (Three clones a material's textures with its uniforms, and a clone would not hear of the changes: this way it is passed on as it is)
POOL_TEX.needsUpdate = true;
{
  const C = THREE.ShaderChunk, head = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )\n', top = C.lights_fragment_begin.indexOf(head);
  if (top >= 0 && C.lights_pars_begin.includes('float getDistanceAttenuation(')) {
    C.lights_fragment_begin = C.lights_fragment_begin.slice(0, top) + `#if defined( RE_Direct )
	if ( poolK.x > 0.5 ) {
		vec3 plP = ( vec4( geometryPosition, 0.0 ) * viewMatrix ).xyz + ( cameraPosition - poolK.yzw );
		for ( int i = 0; i < ${POOL_N}; i ++ ) {
			if ( float( i ) > poolK.x - 0.5 ) break;
			vec3 plB = abs( plP - poolBox[ i * 2 ].xyz ) - poolBox[ i * 2 + 1 ].xyz;
			if ( max( plB.x, max( plB.y, plB.z ) ) >= 0.0 ) continue;
			vec4 pl = texelFetch( poolTex, ivec2( 0, i ), 0 );
			vec3 plV = pl.xyz - plP;
			float plD = dot( plV, plV );
			if ( plD >= pl.w * pl.w ) continue;
			vec4 plC = texelFetch( poolTex, ivec2( 1, i ), 0 );
			float plR = plC.a > 0.5 ? pointRoomK( i, plP ) : 1.0;
			if ( plR <= 0.0 ) continue;
			plD = sqrt( plD );
			directLight.color = plC.rgb * ( plR * getDistanceAttenuation( plD, pl.w, ${POOL_DECAY.toFixed(1)} ) );
			directLight.direction = ( viewMatrix * vec4( plV / max( plD, 1e-4 ), 0.0 ) ).xyz;
			directLight.visible = true;
			RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		}
	}
#endif
` + C.lights_fragment_begin.slice(top);
    C.lights_pars_begin += `
uniform vec4 poolK;
uniform vec4 poolBox[ ${POOL_N * 2} ];
uniform highp sampler2D poolTex;
float pointRoomK( const in int i, const in vec3 p ) {
	float k = 0.0;
	for ( int b = 0; b < ${LIGHT_BOXES}; b ++ ) {
		vec4 lo = texelFetch( poolTex, ivec2( 2 + b * 2, i ), 0 );
		if ( lo.w < 0.5 ) break;
		vec4 hi = texelFetch( poolTex, ivec2( 3 + b * 2, i ), 0 );
		float d = length( max( max( lo.xyz - p, p - hi.xyz ), 0.0 ) );
		k = max( k, hi.w > 0.0 ? 1.0 - smoothstep( 0.0, hi.w, d ) : step( d, 0.0 ) );
	}
	return k;
}`;
    for (const S of Object.values(THREE.ShaderLib)) if (S.uniforms?.pointLights) { S.uniforms.poolK = { value: POOL_K }; S.uniforms.poolBox = { value: POOL_BOX }; S.uniforms.poolTex = { value: POOL_TEX }; }
  } else console.warn('Luces de cerca: el trozo de Three ha cambiado y no se ven');
}

// The order of what is opaque: the near things first, then the ground and, last, the far trees, so that what is behind them is not worked
// out to be covered straight after. Three goes by material (and only then by depth, by an object's own origin, which for the
// world's meshes is the world's): in the village each pixel was worked out 1.9 times, and this way 1.4, a quarter less of the
// graphics card's frame on the Air, for the same picture. By steps, each twice as far as the one before, and by material inside
// each: with the exact distance the materials changed twice as often, which is paid in JavaScript.
// ORDER: the frame (the step is worked out once a frame for each object), the camera, and the groups that go late
const ORDER = { n: 0, at: new THREE.Vector3(), late: new Map() }, ORDER_C = new THREE.Vector3();
function orderStep(o) {
  if (o.orderN === ORDER.n) return o.orderK;
  o.orderN = ORDER.n;
  let late = 0;
  for (let q = o; q && !late; q = q.parent) late = ORDER.late.get(q) || 0;
  const b = (o.isInstancedMesh && o.boundingSphere) || o.geometry?.boundingSphere;
  const d = b ? Math.max(0, ORDER_C.copy(b.center).applyMatrix4(o.matrixWorld).distanceTo(ORDER.at) - b.radius * 0.5) : 0;
  return (o.orderK = late * 100 + Math.floor(Math.log2(1 + d)));
}
const nearFirst = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || orderStep(a.object) - orderStep(b.object) || a.material.id - b.material.id || a.z - b.z || a.id - b.id;

const ROOM_EVERY = 250;   // ms (see lightBoxes)
// Three sends a uniform array again each time the material changes (its single values it keeps, the arrays not): with a light near,
// the sun's shadow matrices went for each of some 260 draws a frame (and, before their texture, the near lights' boxes: a third of the
// frame's JavaScript in the village), most of it waiting on the graphics process. A program keeps what it was given last:
// the same numbers are not sent to it again. Each program once, as it appears (draw; a look at the list each frame: some come as others go)
const KEEP_ARRAYS = ['poolBox', 'directionalShadowMatrix'], keptProgs = new WeakSet();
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
    const flat = typeof v?.[0] === 'number', n = flat ? 0 : Math.min(v?.length || 0, this.size);   // (flat: numbers in a row, not vectors)
    let same = !!last, i = 0;
    last ||= new Float64Array(this.size * 16);
    if (flat) for (; i < v.length; i++) if (last[i] !== v[i]) { same = false; last[i] = v[i]; }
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
const SWIM_EYE = 0.7;   // (see feetY)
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
const UP_AXIS = new THREE.Vector3(0, 1, 0);
export class View3D {
  constructor(canvas) {
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW_Q, stencil: true, powerPreference: 'high-performance' }));
    safeCompileAsync(r);   // (a material let go while its program is still being made: done, not an error thrown every 10 ms)
    r.msaaOpaque = !LOW_Q;   // (an opaque canvas drawn with MSAA: the people's hair uses alpha-to-coverage only there, three/mh/hair.js hairA2C)
    this.pixelRatio = Math.min(devicePixelRatio, LOW_Q ? 1 : 2);
    r.setPixelRatio(this.pixelRatio);
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = TONE_MAPPING;   // (look.js's curve and exposure)
    r.toneMappingExposure = CURVA.exp;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.setOpaqueSort(nearFirst);
    r.shadowMap.autoUpdate = false;   // what is fixed, only when needed; what moves, every frame (see sunshadow.js)
    r.info.autoReset = false;
    trackVram(r.getContext());   // (what it takes up on the graphics card, for F3 and the bench: see vram.js)
    // (the textures' photos, from now: they arrive while one signs in, before any material is made)
    preloadPhotos();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.3, 420);
    this.camera.layers.enable(2);
    this.clock = new THREE.Clock();
    this.makeSky();
    this.makeLights();
    this.terrain = new Terrain(this.scene);
    contactRenderer(r);   // (the contact shadow, only in this renderer: see contact3d.js)
    peopleRenderer(r);    // (the people's sky and place, only in this renderer: peoplelight.js)
    this.world = new World3D(this);
    this.actors = new Actors(this);
    this.feet = new FeetShadow(this);   // (the soft dark under the people's and the horses' feet: feetshadow.js)
    // In first person, what is held in the hand shows at the bottom right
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
    this.city3d = new CityView(this); this.traffic3d = new TrafficView(this); this.crowd3d = new CrowdView(this); this.boundary3d = new BoundaryView(this);   // (the city's houses: city3d.js)
    this.landmarks = new Landmarks(this);   // (what stands out far off: landmarks3d.js)
    this.tracks3d = new Tracks3D(this);   // (prints, blood and bent grass on the ground: src/tracks.js, Plan G)
    this.glow = new Glow(this);   // (the halos, the windows and the pools of light at night)
    this.vehicles3d = new VehiclesView(this);   // (the motor vehicles near, and the camera of whoever sits in one: vehicles3d.js)
    this.shadows = new SunShadow(this);   // (after everything that moves: they are its groups)
    this.terrain.onReshape = box => this.shadows.stale(false, box);   // (a new hole: its walls cast shadow)
    this.caves = new Map();       // cave scene → its view
    this.cave = null;
    this.cam = { target: new THREE.Vector3(CENTER.x, HOME_H, CENTER.y), vel: 0, pvel: 0, zvel: 0, pitchNow: null, distNow: null, low: 0 };
    this.ray = new THREE.Vector3(); this.probe = new THREE.Vector3(); this.probe2 = new THREE.Vector3(); this.probe3 = new THREE.Vector3(); this.pdir = new THREE.Vector3(); this.armC = { n: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, max: 0, margin: 0, min: 0, dive: false, scene: null, reach: 0 }; this.armGm = { s: 1, x: NaN, y: 0, z: 0, dx: 0, dy: 0, dz: 0, dive: false, scene: null, g: new Float64Array(ARM_G.n), at: new Int32Array(ARM_G.n) }; this.camT = { s: 1, scene: null, digV: undefined, terrain: null, looks: 0, at: new Int32Array(CAM_TILES), x: new Int32Array(CAM_TILES), z: new Int32Array(CAM_TILES), kind: new Uint8Array(CAM_TILES), v: new Float64Array(CAM_TILES * 6) }; this.armA = { x: NaN, z: NaN, yaw: 0, vx: 0, vz: 0, w: 0, c: 0, r: Infinity, t: 0, skip: false }; this.clC = [0, 1].map(() => ({ n: 0, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, max: 0, inside: null, houses: false, block: false, dive: false, scene: null, reach: 0, blocked: false, ground: false })); this.clR = { reach: 0, blocked: false, ground: false }; this.from = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();
    this.frames = 0; this.acc = 0;
    this.drawn = 0;   // world frames painted (before the first, nothing waits for its programs: see gate)
    // (for F3: what waited for its programs and how long, what was painted at once for being near, what it costs
    // to ask for them after entering, and the last program that hit the cap without being ready)
    this.gateStats = { held: 0, ms: 0, prep: 0, prepMs: 0, near: 0, askMs: 0, asked: 0, known: 0, top: '' };
    // (if the graphics card loses the context: see restored)
    canvas.addEventListener('webglcontextrestored', () => this.restored());
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  // Resolution: in Auto it starts at the highest and comes down by itself if it runs slow; otherwise the one chosen in
  // the settings
  resize() {
    const q = Settings.v.scale, fixed = { 1: Math.min(devicePixelRatio, 2), 2: 1, 3: 0.75, 4: 0.5 }[q];
    const auto = !fixed && !LOW_Q;
    if (auto && this.auto === false) { this.scaling = null; this.pixelRatio = Math.min(devicePixelRatio, 2); this.renderer.setPixelRatio(this.pixelRatio); }   // (back to Auto: from the highest)
    this.auto = auto;
    if (fixed && fixed !== this.pixelRatio) { this.pixelRatio = fixed; this.renderer.setPixelRatio(fixed); }
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.redraw = true;   // (the canvas was cleared: in the pause, the picture behind is repainted; see Game.render)
    this.renderer.domElement.style.width = innerWidth + 'px';
    this.renderer.domElement.style.height = innerHeight + 'px';
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    if (BLOOM) this.shadowSize();
    this.low = LOW_Q || Settings.preset === 'low';   // (see updateLights)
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

  // ---------- sky and light ----------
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
    // (after everything opaque and truly at the back: so the card only paints the clouds where sky shows, instead
    // of on the whole screen for the ground to cover later; before the transparent things, which blend with it)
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
    // (depth just around what is seen: what is further toward the sun casts no shadow here)
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 18, far: 84 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun, sun.target);
    this.hemi = new THREE.HemisphereLight('#dcebff', '#6a7f48', 0.9);
    this.scene.add(this.hemi);
    // Near lights (hearths, torches, lamps, candelabra, glass): always the same ones, shared out
    // each frame among the nearest sources (so the number of lights never changes)
    // Plain records, not lights of the scene: they go to the shaders in a texture (POOL_TEX, above). visible: the bench's switch
    this.pool = Array.from({ length: POOL_N }, () => ({ position: new THREE.Vector3(), color: new THREE.Color('#ffb870'), intensity: 0, distance: 9, visible: true }));
    this.makeEnv();
    this.envNow = -1;
    this.scene.traverse(o => { if (o.isLight) o.layers.enable(2); });
  }
  // The sky's reflection (painted on the graphics card: if the context is lost, it is made again)
  makeEnv() {
    const pm = new THREE.PMREMGenerator(this.renderer), env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ side: THREE.BackSide, color: '#b9c6cf' })));
    const ground = new THREE.Mesh(new THREE.CircleGeometry(9, 16), new THREE.MeshBasicMaterial({ color: '#6b5f4e' }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -1; env.add(ground);
    const old = this.scene.environment;
    this.scene.environment = pm.fromScene(env, 0.04).texture;
    old?.dispose();
    // (the reflection stays; what made it does not: the generator keeps a 768×1024 floating-point work canvas, 6 MB
    // of the card that are of no further use)
    pm.dispose();
    env.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  }
  // The graphics card lost the context (the driver restarted, memory ran out…) and came back. Three uploads again
  // by itself only what it has in memory (geometries, textures with their image, programs on painting); what was painted
  // on the card is lost and is redone here: the sky's reflection, the cache of the fixed shadows, the impostors' atlas
  // (baked again) and the contact shadow's (from its copy in memory). What was waiting for its programs is
  // shown at once (those programs no longer exist) and those being compiled ahead of time are asked for again
  restored() {
    console.warn('Gráfica: contexto recuperado; se rehace lo pintado en ella');
    vramLost(this.renderer.getContext());
    try { this.makeEnv(); } catch (e) { console.warn(e); }
    this.envNow = -1;
    this.shadows.restored();
    // (what was being compiled ahead of time for the impostors will not finish: those programs no longer exist. It is
    // asked for again when the atlas is baked again)
    this.world.stopWarm();
    this.world.impostorsLost();
    contactRestored();
    peopleRestored();
    this.refl?.restored();
    for (const g of this.gated?.splice(0) || []) { try { g.show(); } catch (e) { console.warn(e); } }
    this.known = null;   // (what had been seen ready no longer is)
    if (this.prep) { this.prep.busy = null; this.prep.seen = null; this.prep.warm = false; this.prep.warmed = null; }
    if (this.glow) this.glow.warm = false;
    if (this.outline) this.outline.warm = false;
    this.kitWarm = false;
  }
  // How much the sky's reflection lights (in this version of Three it goes in each material: they are walked when it
  // changes a lot, and every 120 frames for whatever came later, which Three creates with 1). A material with its own
  // value (userData.env: the hair 0.05, the teeth 0.15, the lashes 0; as the creator's preview.js) keeps it by full day,
  // and dims with the sky as the world's does (night, indoors): the sky reflected is a fixed grey ball, at night it would
  // glow
  setEnv(v) {
    if (Math.abs(v - this.envNow) < 0.02 && this.frames % 120) return;
    const k = Math.min(1, v / ENV_DAY);
    this.scene.traverse(o => { const m = o.material; if (m) for (const x of [].concat(m)) if (x.isMeshStandardMaterial) x.envMapIntensity = x.userData.env != null ? x.userData.env * k : v; });
    this.envNow = v;
  }

  // Sun, moon, sky, fog and weather by the hour. hour: 0–24; dark: the game's darkness (0–0.85)
  updateSky(game, dt) {
    const days = game.player ? game.days : null, hour = days ? days.localHour : 16.5, info = days?.info || {};   // (the hour where you are on the planet)
    const dark = days ? days.darkness() : 0, rain = info.rain || 0, snow = !!info.snow, fog = !!info.fog || game.days?.weatherHere === 'niebla';
    const glass = !!game.underGlass, indoors = !!game.indoors && !glass;   // (in a greenhouse one sees the sky, the weather and, outside, the rain: fx.js keeps it out)
    // (worked out with x the east and z the south, and turned to where they really are: heading.js)
    // The sun rises in the east and sets in the west, passing through the south (through the north, south of the
    // tropic: side) (today's sunrise and sunset where you are, time.js sunTimes: the old 6:00 and 20:00 with
    // ?duraciondia=0. The sun is higher at noon in summer and lower in winter and towards the poles: peak, its height at
    // noon)
    const S = days ? days.sunTimes() : FIXED_SUN, rise = S.rise, set = S.set;
    const a = ((hour - rise) / S.len) * Math.PI, day = (hour > rise - 0.5 && hour < set + 0.5) || hour < set - 23.5;
    const up = S.peak === 50 ? 1 : Math.max(0.5, Math.min(1.25, Math.sin(Math.max(1, S.peak) * DEG) / SIN50));
    // (south of the sun's latitude, in the southern hemisphere or the tropics in their summer, the noon sun crosses the north,
    // and the moon's path turns round with it: side, 1 as before, -1 mirrored, eased over 10° round the latitude where the sun
    // stands overhead. The moon keeps a little of its tilt there, so it is never straight up: the sky's disk is turned by it)
    const side = S.south === undefined ? 1 : Math.max(-1, Math.min(1, S.south / 10)), moonSide = side >= 0 ? Math.max(0.25, side) : Math.min(-0.25, side);
    const sunDir = new THREE.Vector3(Math.cos(a), Math.max(0.12, Math.sin(a)) * 1.1 * up, 0.45 * side).normalize().applyAxisAngle(UP_AXIS, -NORTH_YAW);
    const moonDir = new THREE.Vector3(-Math.cos(a + Math.PI) * 0.6, 0.85, -0.4 * moonSide).normalize().applyAxisAngle(UP_AXIS, -NORTH_YAW);
    const night = Math.min(1, dark / 0.72), dusk = Math.max(0, 1 - Math.abs(hour - (hour < S.noon ? rise + 0.5 : set - 1)) / 1.6) * (1 - night * 0.6);
    const flash = days?.flash || 0;
    this.sunDir = day && night < 0.9 ? sunDir : moonDir;
    this.skyU.night.value = night;
    this.skyU.cloudy.value = rain ? 1 : info.name === 'Nubes' || (game.days?.more ? game.days.weatherHere : game.days?.weather) === 'nubes' ? 0.75 : 0.3;   // (more weather: the clouds where one is)
    this.skyU.sunDir.value.copy(day ? sunDir : moonDir);
    // (the moon comes out little by little as the direction changes: at 20:30 it is nearly night and its disc does not jump,
    // neither in the sky nor in the water; at dawn it goes the same way)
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
    // The light of look.js's table, mixed by the hour and the weather. Indoors, the sky's light
    // and its reflection at half: the warm lights rule
    const L = lightAt(night, dusk, rain || fog ? 1 : 0);
    // (the colour grade by hour and weather, eased: look.js; before the fog's colour, which goes through it)
    if (GRADING) gradeAt(night, dusk, Math.max(0, 1 - Math.abs(hour - S.noon) / 3), indoors ? 0 : rain, fog && !indoors ? 1 : 0, snow && !indoors ? 1 : 0, Math.max(0, (this.skyU.cloudy.value - 0.3) / 0.7), indoors || !!this.cave, dt || 0, GFX.grade);
    this.skyU.top.value.copy(L.top); this.skyU.horizon.value.copy(L.horizon);
    this.skyU.glow.value = (1 - night) * (rain ? 0.1 : 0.45); this.skyU.cloudK.value = L.cloud;
    toneOut(L.horizon, CURVA.exp, this.scene.fog.color);
    // (the clear haze, by Ajustes' view distance: GFX.viewK, 1 as made; the weather's fog stays as thick)
    this.scene.fog.near = fog ? 12 : L.near * GFX.viewK; this.scene.fog.far = fog ? 70 : L.far * GFX.viewK;
    this.sun.color.copy(L.sun); this.sun.intensity = (day ? 1 : night * this.moonK) + flash * 3;   // (between sunset and full night the sun is no longer there)
    this.hemi.color.copy(L.hemiC); this.hemi.groundColor.copy(L.hemiS); this.hemi.intensity = (indoors ? 0.5 : 1) + flash;
    this.setEnv((ENV_DAY * (1 - night) + 0.02 * night) * (indoors ? 0.5 : 1));   // (little: it lightened and flattened the contrast)
  }

  // ---------- camera ----------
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
    // Turn, tilt and zoom: they speed up and brake smoothly
    c.vel += (CAM.turn * 2.1 - c.vel) * Math.min(1, dt * (CAM.turn ? 5 : 7));
    c.pvel += (CAM.tilt * 0.75 - c.pvel) * Math.min(1, dt * (CAM.tilt ? 5 : 7));
    c.zvel += (CAM.zoom * 0.85 - c.zvel) * Math.min(1, dt * (CAM.zoom ? 6 : 8));
    const cave = scene.kind === 'grid';
    CAM.yaw += c.vel * dt;
    const p = game.player, menu = !p || !game.scene;
    this.aimUp = (p && scene.kind === 'world' && scene.upstairs?.(p.x, p.y, p.z)) || 0;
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
    // Whom it follows: the player, or (in the menu) a slow tour of the village
    let tx, ty, tz;
    if (menu) { const t = game.time; tx = CENTER.x + Math.sin(t * 0.07) * 6; tz = CENTER.y + Math.cos(t * 0.05) * 5; ty = HOME_H; CAM.yaw += dt * 0.05; }
    else { tx = p.x; tz = p.y; ty = this.feetY(scene, p); }
    // Inside a tower (and not in first person): what would cover the view is cut away (see models.js, TOWER_CUT)
    { const inT = !menu && !cave && !!p.tower?.spiral && p.floor < p.tower.h - 0.3 && !closeView();   // (whichever tower: entities.js; up on the terrace nothing is in the way)
      TOWER_CUT.inside.value = inT ? 1 : 0;
      if (inT) { TOWER_CUT.player.value.set(p.x, ty + (p.z || 0) - (p.floor || 0), p.y); TOWER_CUT.toCam.value.set(Math.sin(CAM.yaw), Math.cos(CAM.yaw)); } }
    this.camScene = cave ? null : scene;   // (for camGround: the digging there)
    const inside = !menu && !cave && this.world.insideHouse;
    // In caves, the camera goes higher and closer; inside a house, somewhat higher
    // Diving, at most 6 m away and nearly level, just low enough for the whole camera to stay under the water (room: what
    // there is between the diver and the surface; with little, a little below the diver, looking up at them): with the
    // camera of always (22 m, pitch 0.84), a diver 10 m down would be 13 m away, lost in the murk
    const wantDist = dive ? Math.min(CAM.dist, 6) : cave ? Math.min(CAM.dist, 18) : inside ? Math.min(CAM.dist, 19) : CAM.dist;
    const wantPitch = dive ? Math.max(-0.25, Math.min(0.3, Math.asin(Math.max(-1, Math.min(1, (lv - 0.25 - (ty + 0.9)) / wantDist))))) : cave ? Math.max(0.95, CAM.pitch) : inside ? Math.min(PITCH.max, CAM.pitch + 0.14) : CAM.pitch;
    c.target.lerp(this.from.set(tx, ty + 0.9 + (dive ? 0 : c.low * 0.5), tz), ease(8));
    // If a house covers the player, it rises just enough to see them over the roof (checked from the waist). Inside
    // a hole, the same with its walls: the camera lifts until it sees them from above (otherwise it stuck to them level with
    // the edge and the ground around covered them). In dug ground with water, no: one is level with the water, as in a river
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
    setViewAngle(CAM.yaw - Math.PI / 4);   // the map turns with the camera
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
    this.upCam = (!cave && scene?.upstairs?.(p.x, p.y, p.z)) || 0;   // (upstairs: the walls up there stop the camera too, and those below do not)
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
      this.shCols = all.filter(c => c.npc === undefined && !c.vehicle && !c.stair && (!c.up || (this.upCam === c.up && c.wall)) && !c.dig && !c.pond && !c.player && (c.r !== undefined ? Math.hypot(c.x - x, c.y - z) < c.r + R : c.x0 !== undefined && x > c.x0 - R && x < c.x1 + R && z > c.y0 - R && z < c.y1 + R));
      const C = scene?.ceilings?.(); if (C) for (const c of C) this.shCols.push(c);   // (the ceilings of the city's rooms: cityrooms.js)
    }
    return this.shCols;
  }
  // Is a point at height y, its ground g0 (undefined: looked up), within room m of a collider c of the camera's (to its height)?
  camHits(c, x, y, z, g0, trunk, wall, cave) {
    if (!(c.r !== undefined ? Math.hypot(x - c.x, z - c.y) < c.r + trunk : c.obb && c.city ? hitsCircle(c.obb, x, z, wall) : c.x0 !== undefined && x > c.x0 - wall && x < c.x1 + wall && z > c.y0 - wall && z < c.y1 + wall)) return false;
    const g = cave ? 0 : g0 ?? this.camGround(x, z);
    if (c.city) return c.ceil !== undefined ? y > c.ceil - 0.2 && y < c.ceil + (c.over ?? 1.5) : y < (c.tall ?? c.camTop ?? Infinity) + 0.2;   // (camTop: a wall or a thing of a floor up there, cityflats.js)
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
        return Math.max(c.city ? 0.18 : 0.5, d - M);   // (a room of a town's house: never out through its wall, however close one stands to it)
      }
    }
    return max;
  }
  // First person: the camera at the player's eyes (it bobs a little when walking, with their head);
  // ← → turn the gaze, ↑ ↓ look up and down. The rest (world, lights, shadows) follows the player.
  firstPerson(game, scene, c, dt) {
    CAM.look = Math.max(LOOK.min, Math.min(LOOK.max, CAM.look + c.pvel * dt * 1.6));
    if (CAM.look === LOOK.min || CAM.look === LOOK.max) c.pvel = 0;
    const p = game.player, ground = this.feetY(scene, p), head = this.actors.player?.person.head;
    const eye = head ? head.getWorldPosition(this.probe) : this.probe.set(p.x, ground + 1.55, p.y);   // (no head yet: the eyes of a standing person)
    // (in the water, the eyes never below it, except diving: with the head under water, always under it and never in
    // the surface's strip, so the near plane does not cut it; ?buceo=0, peeking out as before)
    if (p.swim || p.depth > 0) eye.y = this.diveCam ? Math.min(eye.y, this.camLv - 0.15) : Math.max(eye.y, (p.wl ?? waterY(p.x, p.y)) + 0.1);
    dirOf(CAM.yaw, 0, this.ray).negate();   // forward, level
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
    const fov = 70 - 12 * (game.archery?.k || 0) - 18 * (game.firearms?.zoomK || 0) + (game.places?.look?.breath || 0);   // (drawing the bow, it zooms in a little; aiming a gun, more: firearms.js zoomK)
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
  // What is held in the hand, in first person: at the bottom right, with the walking sway and the gesture when used
  updateViewmodel(game, first) {
    const vm = this.viewmodel, m = this.actors.player;
    // (something big in the arms, with the weight inventory: it shows at the bottom of the screen; the wheelbarrow being
    // pushed, on the ground ahead. carry.js viewKey: 'carry:<id>', 'push:<key>', 'bow:<id>' (rowing: the boat shows it
    // already) or null; carry3d.js)
    const away = game.player?.swim || game.player?.pose?.kind === 'bath';   // (swimming or in the tub, the hands are free: nothing shows)
    const vk = first && !away ? (game.carry?.viewKey ? game.carry.viewKey() : game.carry?.held ? 'carry:' + game.carry.held : null) : null;
    const big = vk?.startsWith('carry:') ? vk.slice(6) : null, push = vk?.startsWith('push:') ? vk.slice(5) : null;
    const id = big || push ? vk : first && !away ? (m?.anim ? m.anim.item : game.plans?.handId() ?? game.inv?.held?.id) || null : null;   // (swimming, it is put away)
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
        // (the tool, turned on its handle so the edge of the axe or the scythe faces the centre of
        // the screen; tilted forward and inward)
        const kind = ITEMS[id]?.tool;
        tool.rotation.set(0, ITEMS[id]?.bow ? Math.PI + 0.42 : kind === 'hacha' || kind === 'guadana' || kind === 'hammer' ? Math.PI + 0.35 : 0.25, 0);
        if (kind === 'pala') tool.rotation.set(-1.05, 0.15, 0);   // (the shovel, lying forward with the blade up: one sees whether it carries earth)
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
    // (the bow: when drawn, to the centre and with the string back)
    const pull = game.archery?.k || 0;
    pullBow(vm, pull);
    if (ITEMS[this.vmItem]?.bow) { const k = Math.min(1, pull * 3); hold.position.set(0.42 - 0.12 * k, -0.2 + 0.03 * k, -0.86); hold.rotation.set(0, 0, 0); return; }
    hold.rotation.z = 0;
    hold.position.set(0.38 + Math.cos(game.time * 4.5) * 0.01 * walk, -0.44 + Math.abs(Math.sin(game.time * 4.5)) * 0.015 * walk - Math.min(0, arm) * 0.025, -0.72);
    hold.rotation.x = -arm * 0.38;
    // (a big tool, worked with both hands: its own way, toolpose3d.js)
    const S = eyeStroke(m?.anim);
    if (S) { hold.position.x += S[0]; hold.position.y += S[1] + Math.min(0, arm) * 0.025; hold.position.z += S[2]; hold.rotation.set(S[3], S[4], S[5], 'YXZ'); } else hold.rotation.y = 0;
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
  // How far the camera can move away without going into the ground; with houses, also without crossing a house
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
  // The ground for the camera: the natural one (the mesh's) or, in dug ground and piled earth, that tile's (flat). With
  // the natural one, in a hole the air above counted as earth: the camera stuck to the player or climbed onto the edge
  // (asked by tile, not by point: the arm's samples and the four probes round each fall on a few tiles, and each tile is looked
  // up once a frame, camT; the height at the point is then heightAt's own sum, so the same to the last bit)
  camGround(x, z) {
    const tx = Math.floor(x), tz = Math.floor(z), T = this.camT, i = (Math.imul(tx, 73856093) ^ Math.imul(tz, 19349663)) & (CAM_TILES - 1), S = this.camScene;
    if (T.scene !== S || T.digV !== S?.digV || T.terrain !== this.terrain) { T.scene = S; T.digV = S?.digV; T.terrain = this.terrain; T.s++; }
    const o = i * 6, V = T.v;
    if (T.at[i] !== T.s || T.x[i] !== tx || T.z[i] !== tz) {
      T.at[i] = T.s; T.x[i] = tx; T.z[i] = tz; T.looks++;
      const D = S?.digH?.(tx, tz);
      // (in dug ground with water, the water: the camera does not go under it, as in real water)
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
    // (the water, like the ground: the camera does not go under it; diving, it does: the ground is the bottom)
    return this.diveCam ? h : Math.max(h, waterY(x, z), lv);
  }
  // The bed under (x, y) as drawn (the mesh), for what goes on it: dive.js reach, seabed3d.js
  bedY(x, y) { return this.terrain.heightAt(x, y); }
  // (pit: the player is in a hole, and the ground covers too; there it rises up to 1.45 even if that is more than 0.8: a
  // deep narrow hole can only be seen from high above)
  pitchOver(from, pitch, dist, inside, pit = false) {
    const dir = this.pdir, shut = (q, keep) => { const r = this.clearance(from, dirOf(CAM.yaw, q, dir), dist, inside, true, keep, !pit); return r.blocked || (pit && r.ground); };
    if (!shut(pitch, 1)) return pitch;
    const top = pit ? Math.max(pitch, 1.45) : Math.min(1.4, pitch + 0.8);
    for (let q = pitch + 0.05; q <= top; q += 0.05) if (!shut(q)) return q;
    return pit ? top : pitch;
  }
  // Where the player's feet are (for the camera): in the water, on the bottom (as actors.js draws them) or, swimming, where
  // the camera looks at their head, level with the water (with the real feet, a good metre down, it looked under the water
  // and stuck to them). Walking through deep water or jumping from there to the shore, no lower than swimming: the camera
  // does not sink at once
  feetY(scene, p) {
    if (p.swim) return (p.wl ?? waterY(p.x, p.y)) - SWIM_EYE - (DIVING ? (p.dive || 0) + (this.diveCam ? Math.max(0, p.sink || 0) : 0) : 0);   // (diving, that much deeper)
    if (p.depth > 0 && !p.boat && !p.aboard) return waterY(p.x, p.y) - Math.min(p.depth, SWIM_EYE);
    // (by boat along a dug canal, level with the water as in a river: there groundY gives its bottom, and the camera went into
    // the boat)
    if (p.boat || p.aboard) return Math.max(this.groundY(scene, p.x, p.y), (scene?.boatLv?.(p.x, p.y) ?? waterY(p.x, p.y)) - 0.3);
    return this.groundY(scene, p.x, p.y) + (p.floor || 0);   // (standing on something: a rock, the tower)
  }
  // The height of the ground where something steps (in caves the floor is flat; but for the steep slopes of a natural cave,
  // cavegen.js floorY)
  groundY(scene, x, y) {
    if (scene?.kind === 'grid') return scene.floorY ? scene.floorY(x, y) : 0;
    const L = scene?.levelAt?.(x, y);   // (on what is built: at its height; see scenes.js)
    if (L !== null && L !== undefined) return L + (this.world.floorAt(x, y) ? 0.03 : 0);
    if (this.world.floorAt(x, y)) return (inBounds(x, y) ? HOME_H : 0) + 0.03;   // (the village's own houses: on its ground)
    const D = scene?.digH?.(Math.floor(x), Math.floor(y));   // (what is dug with the shovel, flat at its height: see scenes.js)
    if (D !== null && D !== undefined) return D;
    return Math.max(this.terrain.heightAt(x, y), waterY(x, y) - 0.3);
  }
  // What the mouse points at (and where the tile's frame goes): groundY's ground, and in dug ground with water, its
  // surface. With the bottom, the ray crossed the water and landed on the wall or the opposite bank, and the frame was under
  // the water, unseen: one could not tell which tile of the canal would be dug or filled
  aimY(scene, x, y) {
    // (up on an upper floor one built: one aims at it, world/storey.js)
    if (this.aimUp && scene?.storey?.(this.aimUp - 1).upperAt(Math.floor(x), Math.floor(y))) return this.groundY(scene, x, y) + this.aimUp * UP_H;
    const h = this.groundY(scene, x, y);
    const lv = waterY(Math.floor(x) + 0.5, Math.floor(y) + 0.5);
    return h < lv && scene?.floodAt?.(Math.floor(x), Math.floor(y)) !== undefined ? lv : h;
  }

  // ---------- frame ----------
  // (the near lights are this renderer's alone: put out for the others, which share the materials' code. See POOL_K)
  render(game) { try { this.renderWorld(game); } finally { POOL_K[0] = 0; } }
  renderWorld(game) {
    // (a jump about to be covered: the last picture stays while it fades to black; see Game.coverJump)
    if (this.hold) return;
    const dt = Math.min(0.05, this.clock.getDelta()), t = game.time;
    // (in the tool wheel's slow motion the bodies and the particles go slower too; the camera and the sky, at real pace)
    const sdt = dt * (game.simScale ?? 1);
    // The textures' photos, before the world's first frame (2.5 s at most; nearly always they have already arrived on
    // the sign-in screen): so the materials are made with the shared photo from the start (see textures.js, photoTex).
    // If they do not arrive in time, it goes on with the painted canvases and the photo on top when it comes: just as
    // good, with more memory.
    // A single wait: if the menu already waited and got the materials ahead (idle), it does not wait again; if it began
    // to wait, the time limit counts from then. (before reading snapNext: the camera's jump at the start is not lost)
    if (!this.photosOk) {
      this.photoT0 ||= this.idleT0 || performance.now();
      if (!this.warm && !photosSettled() && performance.now() - this.photoT0 < 2500) { this.renderer.setClearColor('#000000'); this.renderer.clear(); return; }
      this.photosOk = true;
    }
    const snap = this.snapNext; this.snapNext = false;
    // In the dark (on entering, in a jump: whenReady), what is around is made in batches of FILL_MS, without painting,
    // instead of all in the first frame: on the Air it was 1.4-2.1 s in one go (the chunks, nature, the far land), with the
    // game and the network stopped. So the game keeps responding and whenReady uncovers when everything is ready (see
    // World3D.behind)
    const fill = this.prep && !this.prep.end ? FILL_MS : 0;
    const ease = rate => (snap ? 1 : Math.min(1, dt * rate));
    const scene = game.scene || game.menuWorld, cave = scene.kind === 'grid';
    this.shown = scene;
    // The view of the cave one is in (or none). Those of caves no longer stepped in are let go at the end of the frame
    // (after drawing the new one, which so inherits their programs without compiling them again): each time one enters or
    // changes level the scene is another one, and one never goes back to the same. The last one is kept, hidden, on going
    // out to the world (about 3 MB): otherwise its programs (the clipping, the ceiling, the ice…) would be let go with it
    // and entering the next cave would mean compiling them again, with a stutter
    if (cave && !this.caves.has(scene)) this.caves.set(scene, new Cave3D(this, scene));
    if (cave) this.lastCave = scene;
    for (const [s, v] of this.caves) v.group.visible = s === scene;
    this.cave = cave ? this.caves.get(scene) : null;
    this.terrain.group.visible = this.terrain.water.group.visible = this.world.group.visible = this.world.spin.visible = this.sky.visible = !cave;
    this.updateSky(game, dt);
    // (the background, with the clear colour: a scene background would clear the picture in each of the three passes)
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
      this.terrain.world = scene.padK ? scene : null;   // (the ground, flat next to what is built)
      this.terrain.update(scene.gen, target.x, target.z, snap && !fill ? 1e9 : 8, fill);
      this.world.update(game, scene, target, dt, snap, fill);
      (this.fellingView ||= new FellingView(this)).frame(game, scene, dt);
    } else this.cave.update(game, dt);
    // (how long the actors take, averaged every half second: for F3 and the bench)
    { const t0 = performance.now(); this.actors.update(game, scene, sdt, t); const ms = performance.now() - t0; this.actorsAcc = (this.actorsAcc || 0) + ms; this.actorsN = (this.actorsN || 0) + 1; this.actorsT = (this.actorsT || 0) + dt; if (this.actorsT >= 0.5) { this.actorsMs = this.actorsAcc / this.actorsN; this.actorsAcc = this.actorsN = this.actorsT = 0; } }
    this.first = CAM.first && !!game.player && !!game.scene && !game.player.down;
    { const p = game.player; this.wet = !!p && !!game.scene && !p.boat && !p.aboard && (p.swim || p.depth > 0.35 || !!game.vehicles?.seat || !!game.couple?.on); }   // (seated in a vehicle too: no silhouette through its body; nor through whom you embrace, couple.js)   // (see draw; wading with the water below the knee, nearly the whole body is out and the usual silhouette, which shows them behind the trees, will do)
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
    this.city3d.update(game, scene);
    this.traffic3d.update(game, scene);
    this.crowd3d.update(game, scene); this.boundary3d.update(game);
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
    // The ground gets wet with the rain (in a minute) and dries slowly (about five); the water, with its drops
    { const r = game.days?.info?.rain || 0, k = r ? 1 : 0; this.wetNow = (this.wetNow || 0) + (k - (this.wetNow || 0)) * Math.min(1, dt * (k > (this.wetNow || 0) ? 0.05 : 0.01)); WET.value = this.wetNow; RAIN.value = r ? (r === 2 ? 1 : 0.6) : 0; SURF.wet.value = cave ? 0 : this.wetNow; SURF.q.value = LOW_Q || GFX.surf < 0 ? -1 : GFX.surf; }   // (the surface of what is built: surface3d.js)
    try { (this.ponds ||= new PondFx(this)).update(game, scene, dt); } catch (e) { reportFault(e, 'PondFx.update'); }   // (the ponds in the deepest dells: ponds3d.js, dells.js)
    if (PUDDLES_ON) try { (this.puddleFx ||= new PuddleFx(this)).update(game, scene, cave, dt, WET, PUDDLE); } catch (e) { reportFault(e, 'PuddleFx.update'); }   // (the soil's wetness and the puddles: puddles3d.js)
    this.skyU.time.value = t;
    this.sky.position.copy(this.camera.position);
    if (RAINBOW) try { (this.rainbow ||= new Rainbow(this)).update(game, cave, dt); } catch (e) { reportFault(e, 'Rainbow.update'); }   // (after the rain, low sun: rainbow3d.js)
    { const L = this.updateLights(game, scene, target); this.glow.update(game, scene, L.src, L.lit, this.cave ? this.cave.flames() : this.world.flames(), t, this.vehicles3d.lamps.glows); }
    // Shadows around what is seen (with the camera low one sees further: the area grows and moves ahead), aligned to the
    // map's texels so they do not shimmer; the sun, still between repaints of what is fixed (see sunshadow.js)
    this.shadows.place(target, CAM.yaw, this.cam.low, cave, this.sunDir, (24 + 6 * this.cam.low) * GFX.shadowK);   // (GFX.shadowK: the preset's shadow reach, settings.js; 1 as made)
    contactSun(this.shadows.dir);   // (the far shadow of the treetops falls toward where the shadows' sun is painted)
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
    // (what was waiting for its programs and now has them, in view; and on entering, dark until what is around is
    // compiled: see prepare)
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
  // In the menu and on entering (the world is not drawn: see Game.render), the far trees of the season of the place
  // one will play in are baked, so they are ready at the start
  idle(game) {
    // (with the photos already here: the trees' bark goes into the bake; 2.5 s at most, like the first frame)
    if (!photosSettled() && performance.now() - (this.idleT0 ||= performance.now()) < 2500) return;
    // The materials of what is built, of the models and of the dyes, the ground's detail and the photos uploaded to the card,
    // one per frame: so they are not all made at once in the world's first frame (painting the mean of each variant
    // and uploading each photo is nearly a second on a laptop)
    if (!this.warm) this.warm = (function* (r) { baseMaterials(); yield; modelMats(); yield; tintMats(); yield; groundDetail(); yield; for (const t of photoBases()) { r.initTexture(t); yield; } })(this.renderer);
    if (!this.warm.done && !this.warm.next().done) return;
    this.warm.done = true;
    let season = 0;
    try {
      // (the place's: with a player, where they are; in the menu, where the saved game is; otherwise, the village's)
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
  // The sky the water reflects (the same one that is seen: horizon and zenith, the sun or the moon, its halo, the night and
  // the clouds) and the bank reflected next to the shore: the colour of the season's grass (or snow) in the light of now,
  // a little darker (what rises on the shore, tall grass and trees, is seen more in shade than the ground)
  updateWater(t) {
    const U = this.terrain.water.uniforms, S = this.skyU;
    U.time.value = t;
    U.sky.value.copy(S.horizon.value); U.skyTop.value.copy(S.top.value); U.sunDir.value.copy(S.sunDir.value);
    U.glow.value = S.glow.value; U.night.value = S.night.value; U.moon.value = S.moon.value * (0.12 + 0.88 * S.moonLit.value); U.cloudy.value = S.cloudy.value; U.cloudK.value = S.cloudK.value;
    const a = BANK[this.terrain.season] || BANK[0], k = Math.max(0.15, this.sunDir?.y || 0) * this.sun.intensity;
    U.bank.value.copy(this.hemi.color).multiplyScalar(this.hemi.intensity).add(TMP_C.copy(this.sun.color).multiplyScalar(k)).multiply(a).multiplyScalar(0.6 / Math.PI);
  }
  // Shares the near lights out among the sources closest to the player (or to what the camera looks at). Returns the sources
  // of the world or the cave (src, without the player's lantern) and those that really have light now (lit), for the halos
  // and the pools of light (glow.js)
  updateLights(game, scene, target) {
    const src = this.cave ? this.cave.lights() : this.world.lights(), lit = this.litNow ||= new Set();
    const near = src.concat(this.actors.lights, this.inn3d?.lights || [], this.city3d?.rooms.lights || []).map(s => [s, s.borrow ? -1 : (s.x - target.x) ** 2 + (s.z - target.z) ** 2]).sort((a, b) => a[1] - b[1]);   // (borrow: a vehicle's headlamps take their slot first, three/carlights3d.js)
    const t = game.time;
    // (on Low, out in the daylight, what is lit inside the houses is not reckoned: it changes a pixel here and there, a beam under the
    // eaves, for a third of the graphics card's work. Eased, for whoever goes in or comes out)
    const inside = this.cave || (game.indoors && !game.underGlass), want = !this.low || inside ? 1 : Math.min(1, this.night * 5);
    this.roomK = this.roomK === undefined ? want : this.roomK + Math.max(-0.05, Math.min(0.05, want - this.roomK));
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
      if (ROOM_LIGHT) { const boxes = this.lightBoxes(s, scene, game); this.clipLight(i, boxes); if (boxes) { l.intensity *= this.roomK; if (l.intensity < 0.01) l.intensity = 0; } }
    });
    if (ROOM_LIGHT) for (let i = 0; i < this.pool.length; i++) if (!this.pool[i].intensity) POINT_ROOMS[i * ROOM_W].w = 0;
    this.sendPool(target);
    return { src, lit };
  }
  // The lit ones, in the first rows of the texture the shaders read (POOL_TEX, 1.3 kB): sent only when something in it has changed
  sendPool(target) {
    const D = POOL_DATA, K = POOL_K, ax = Math.round(target.x), ay = Math.round(target.y), az = Math.round(target.z);
    const seen = 0.003 + 0.02 * (this.cave ? 0 : 1 - this.night);   // (light under this is lost in the rest: by day, much more)
    let n = 0, o = 0, changed = false;
    const put = (x, y, z, w) => {
      // (as it is kept, in 32 bits: otherwise it would always look changed)
      x = Math.fround(x); y = Math.fround(y); z = Math.fround(z); w = Math.fround(w);
      if (D[o] !== x || D[o + 1] !== y || D[o + 2] !== z || D[o + 3] !== w) { D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = w; changed = true; }
      o += 4;
    };
    for (let i = 0; i < this.pool.length; i++) {
      const l = this.pool[i], c = l.color, k = l.intensity;
      if (!(k > 0) || !l.visible) continue;
      const R = i * ROOM_W, rooms = ROOM_LIGHT && POINT_ROOMS[R].w > 0.5;
      this.poolBox(n * 8, l, rooms ? R : -1, seen, ax, ay, az);
      o = n++ * POOL_W * 4;
      put(l.position.x - ax, l.position.y - ay, l.position.z - az, l.distance);
      put(c.r * k, c.g * k, c.b * k, rooms ? 1 : 0);
      if (rooms) for (let b = 0; b < ROOM_W; b++) { const q = POINT_ROOMS[R + b]; put(q.x - ax, q.y - ay, q.z - az, q.w); }
    }
    if (changed) POOL_TEX.needsUpdate = true;
    K[0] = n; K[1] = ax; K[2] = ay; K[3] = az;
  }
  // The box of a near light in POOL_BOX (from o on): as far as it gives more than seen, and no further than its room's boxes (R, the first
  // of them in POINT_ROOMS; -1, none) with their soft edge
  poolBox(o, l, R, seen, ax, ay, az) {
    const B = POOL_BOX, p = l.position, top = l.intensity * Math.max(l.color.r, l.color.g, l.color.b), d = l.distance;
    let a = 0, b = d;   // (getDistanceAttenuation, turned round by halves: it only falls)
    for (let i = 0; i < 8; i++) { const m = (a + b) / 2, q = 1 - (m / d) ** 4; if (top * q * q / Math.max(m ** POOL_DECAY, 0.01) > seen) a = m; else b = m; }
    let x0 = p.x - b, x1 = p.x + b, y0 = p.y - b, y1 = p.y + b, z0 = p.z - b, z1 = p.z + b;
    if (R >= 0) {
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, w0 = Infinity, w1 = -Infinity;
      for (let i = 0; i < ROOM_W && POINT_ROOMS[R + i].w > 0.5; i += 2) {
        const lo = POINT_ROOMS[R + i], hi = POINT_ROOMS[R + i + 1], e = Math.max(0, hi.w) + 0.01;
        u0 = Math.min(u0, lo.x - e); v0 = Math.min(v0, lo.y - e); w0 = Math.min(w0, lo.z - e); u1 = Math.max(u1, hi.x + e); v1 = Math.max(v1, hi.y + e); w1 = Math.max(w1, hi.z + e);
      }
      x0 = Math.max(x0, u0); x1 = Math.min(x1, u1); y0 = Math.max(y0, v0); y1 = Math.min(y1, v1); z0 = Math.max(z0, w0); z1 = Math.min(z1, w1);
    }
    B[o] = (x0 + x1) / 2 - ax; B[o + 1] = (y0 + y1) / 2 - ay; B[o + 2] = (z0 + z1) / 2 - az;
    B[o + 4] = (x1 - x0) / 2; B[o + 5] = (y1 - y0) / 2; B[o + 6] = (z1 - z0) / 2;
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
  // Three passes: the world (the player only leaves their shadow), their silhouette where something covers them, and the player.
  // In first person, only the first, with the body in it from the neck down (actors.js fpBody: the head does not cut the
  // view; the shadow and the water's mirror see it whole). In the water (wet), only the first, with the player in it: what
  // is under the water is seen through it, like the others (with the silhouette, the water covered them and they came out white,
  // like a ghost)
  draw() {
    const r = this.renderer, first = this.first, mats = this.actors.playerMaterials(first), wet = this.wet && !first;
    ORDER.n++; ORDER.at.copy(this.camera.position);
    if (!ORDER.late.size) { ORDER.late.set(this.terrain.group, 1); ORDER.late.set(this.world.farRoot, 2); }
    r.autoClear = true;
    if (!wet && !first) for (const m of mats) { m.colorWrite = false; m.depthWrite = false; }
    this.actors.fpBody(first ? this.camera : null, first && this.viewmodel.visible);
    this.camera.layers.enableAll(); this.camera.layers.disable(1);
    r.shadowMap.needsUpdate = true;   // (every frame: sunshadow.js decides what is redone)
    keepArrays(r);   // (the programs made since the last frame: their uniform arrays, sent only when they change)
    // (the contact shadow, only in the world pass and outside caves: outside draw, whoever draws with the same
    // materials does not read it)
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
  // Frames per second, with real time (dt comes clipped: with it it would never go under 20). In Auto, if it runs
  // slow for a while, one step less of resolution is tried (see autoScale)
  stats(dt) {
    const now = performance.now(), real = (now - (this.lastFrame ?? now)) / 1000;
    this.lastFrame = now;
    // (a stall or the tab hidden do not count; without focus, at 20 fps on purpose, neither: the automatic resolution would
    // come down)
    if (real > 0 && real < 0.25 && !this.capped) { this.frames++; this.acc += real; }
    if (this.acc > 0.5) {
      this.fps = this.frames / this.acc;
      if (this.auto) this.autoScale(this.fps, this.acc);
      this.frames = 0; this.acc = 0;
    }
    const info = this.renderer.info.render;
    this.lastInfo = { calls: info.calls, triangles: info.triangles };   // (the last frame's, for the F3 panel)
    this.renderer.info.reset();
  }

  // Automatic resolution: it starts at the highest (×2 on a Retina screen) and, if it runs slow for a few seconds,
  // comes down a step. Then it checks whether that helped: if it is not at least 10 % better, it goes back to the one
  // before and comes down no further. Below a certain point what slows it is not the graphics card (on a MacBook Air,
  // from ×1 to ×0.75 one gains 1-3 ms and the picture blurs), and losing sharpness without gaining frames is not worth
  // it.
  autoScale(fps, span) {
    const a = (this.scaling ||= { slow: 0, sum: 0, floor: 0.75, trial: null });
    if (a.trial) {
      if ((a.trial.wait -= span) > 0) return;   // (a moment for the change to settle)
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

  // The tile under a point of the screen: the ray from the camera to the ground
  // (it moves along the ray, in steps that grow with the distance, until it goes below the ground: so it also hits
  // right on sloping terrain and with the camera in first person)
  tileAt(clientX, clientY) { const p = this.pointAt(clientX, clientY); return p && [Math.floor(p[0]), Math.floor(p[1])]; }
  // The point of the ground under the mouse (x, y of the grid, with decimals)
  // The ray from the camera through a point of the screen: origin and direction, [x, height, y] of the world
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
        // Refining between the previous step and this one
        let a = prev, b = t;
        for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (o.y + d.y * m <= this.aimY(scene, o.x + d.x * m, o.z + d.z * m)) b = m; else a = m; }
        return [o.x + d.x * b, o.z + d.z * b];
      }
      prev = t;
    }
    return null;
  }
  // No transitions in the next frame (at the start, on changing scene)
  snap() { this.snapNext = true; this.snapT = performance.now(); this.cam.pitchNow = this.cam.distNow = null; if (this.world) this.world.behind = true; }
  // Waits (ms at most) until the ground around the camera is made and its shader programs compiled:
  // so as not to uncover the view over the void nor with the game stopped compiling (see prepare). It always ends: if
  // the view never paints (an error every frame) or another wait takes its place, by time (WAIT_MAX more)
  whenReady(ms = 1500) {
    const T0 = performance.now(), target = this.cam.target, P = { t0: T0, ms, busy: null };
    let frames = 0, t0 = T0;   // (two frames of margin: that the view has already moved to the new world)
    this.prep = P;
    // (while render waits for the photos, no ground is asked for: the time limit starts when that wait ends, which lasts 2.5 s
    // at most)
    return new Promise(res => {
      const look = () => {
        const now = performance.now();
        if (!this.photosOk && now - T0 < ms + 2600) { frames = 0; t0 = now; }
        // (and what is around, done: with fill it goes in batches, and the people nearby; at most PREP_MAX more, like
        // compiling)
        const built = ((this.cave || !this.world.behind) && !this.actors.waitNear) || now - t0 > ms + PREP_MAX;
        const mine = this.prep === P, ground = (this.cave || this.terrain.ready(target.x, target.z) || now - t0 > ms) && built;
        // (with the ground ready and what is around compiled, still two frames painted in the dark: the programs of the
        // shadow pass that cannot be foreseen come out there, and not on uncovering. Compiling may stretch the wait up to
        // PREP_MAX)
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

  // ---------- shader programs ----------
  // Compiling a program (on an Iris Plus, tens to hundreds of ms each) while painting stops the whole game: the graphics
  // card needs it right away. With KHR_parallel_shader_compile it can be asked for earlier and we go on with our work while
  // the card does it on the side. So:
  // - on entering play or a cave (whenReady), in the dark, everything around is compiled before painting anything
  //   (prepare), and the fade does not freeze;
  // - afterwards, what world3d.js and actors.js put together goes through gate: if it brings a program the card does not
  //   have, it hides until it is ready (a few hundred ms, at the edge of what is seen) instead of stopping everything to
  //   paint it. What is near does not: better a stall than a hole next to the player (see gateNear).
  // Each time, also the programs of the shadow pass that can be foreseen (depthProxies).
  // What is already compiled is recognised at once (Three's program cache): it costs no more than asking.
  // Returns the programs that are not ready yet: the new ones and those someone else asked for that are being compiled
  compileFor(root) {
    const r = this.renderer, P = r.info.programs, n0 = P ? P.length : 0, wait = new Set();
    const rt = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
    try {
      // (no target: with the tone curve and the screen's sRGB, as when painting the world)
      r.setRenderTarget(null);
      // (in both passes, also those someone else asked for and are not ready: Three reuses the pending one)
      const add = mats => { for (const m of mats) { const p = r.properties.get(m).currentProgram; if (p && !ready(p)) wait.add(p); } };
      add(r.compile(root, this.camera, this.scene));
      // (the shadow is painted on its map: no curve and linear, and no scene, so no fog, with the same lights. The
      // target does not matter as long as there is one: the map does not exist yet before the first frame)
      const D = this.depthProxies(root), fog = this.scene.fog;
      if (D.children.length) { r.setRenderTarget(this.depthRT ||= new THREE.WebGLRenderTarget(1, 1)); this.scene.fog = null; try { add(r.compile(D, this.camera, this.scene)); } finally { this.scene.fog = fog; } }
    } catch (e) { console.warn('Programas: no se han podido pedir antes', e); }
    finally {
      r.setRenderTarget(rt, face, mip);
      // (the copies, gone even if something fails: they hold on to the real objects; and the depth ones do not keep the
      // textures: those of a person who is no longer there would never be let go)
      if (this.depthRoot) this.depthRoot.children.length = 0;
      for (const d of this.depthMats?.values() || []) d.map = d.alphaMap = d.displacementMap = null;
    }
    if (P) for (let i = n0; i < P.length; i++) if (P[i] && !ready(P[i])) wait.add(P[i]);   // (the list can shrink meanwhile: a season change rebuilds the ground)
    return [...wait];
  }
  // What casts shadow, with the material Three's shadow pass paints it with on the map (getDepthMaterial):
  // its own (customDepthMaterial) or a depth one with what Three copies from its material (the side, the texture,
  // the clipping). The shared one is shared by all and its program depends on the order they are painted in: so all the
  // variants that may come up are made (one too many, in parallel; better than one too few while painting). They are empty
  // copies of the object (Object.create), only for compiling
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
        // (with what Three puts on that material just before painting)
        d.side = m.shadowSide !== null ? m.shadowSide : SHADOW_SIDE[m.side];
        d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; d.displacementMap = m.displacementMap; d.displacementScale = m.displacementScale;
        const p = Object.create(o);
        p.children = []; p.material = d;
        D.children.push(p);
      }
    });
    return D;
  }
  // What newly enters the scene (a chunk, a far block, a roof, a person or an animal): if its programs are already
  // ready, show() at once; if not, they are asked for and show() when they are. Without show, it is hidden (visible) and
  // shown later: only for groups whose visibility nobody else touches. box ([x0, z0, x1, z1] of the world, what it covers):
  // if it is near, at once (see gateNear); on showing it, the fixed shadows are only repainted if it falls in their area.
  // Before the first frame, and during prepare, everything goes through without waiting
  gate(obj, show = null, box = null) {
    if (!this.drawn || this.prep || !this.renderer.extensions.has('KHR_parallel_shader_compile')) { show?.(); return; }
    if (this.gateNear(box)) { this.gateStats.near++; show?.(); return; }
    // (asking Three costs: it walks the whole scene for the lights and works out each mesh's key, about 0.4 ms
    // per mesh on an Iris Plus. What has already been seen ready, without asking: see unknown)
    const t = performance.now(), fresh = this.unknown(obj), progs = fresh.length ? this.compileFor(obj) : [];
    this.gateStats.askMs += performance.now() - t; this.gateStats[fresh.length ? 'asked' : 'known']++;
    if (!progs.length) { this.remember(fresh); show?.(); return; }
    // (on showing it, the fixed part of the shadow map is repainted: while it was hidden it cast no shadow)
    if (!show) { obj.visible = false; show = () => { obj.visible = true; this.shadows?.stale(false, box); }; }
    (this.gated ||= []).push({ progs, show, fresh, t0: performance.now() });
    this.gateStats.held++;
  }
  // The meshes of obj whose program has not been seen ready yet: material (and its version), kind of mesh (instanced,
  // with a colour per piece, with a skeleton…), whether it receives and casts shadow, and what data the geometry brings;
  // with what of the scene changes the program (the lights are always the same: the sun, the sky and fixed PointLights).
  // If something slips through, it is compiled while painting, as before gate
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
  // Near the camera? What is closer than GATE_NEAR does not wait hidden for its programs: a hole next to the player
  // (the chunk they stand on, the house they edit, a monster coming at them) is far more visible than a stall. After a
  // jump (snap: /tp, crossing the pole, going home on dying) what is around arrives over several frames, all new: for
  // a couple of seconds, also what is a little further. What is at the edge of what is seen does wait
  gateNear(box) {
    if (!box) return false;
    const t = this.cam.target, dx = Math.max(box[0] - t.x, 0, t.x - box[2]), dz = Math.max(box[1] - t.z, 0, t.z - box[3]);
    const R = performance.now() - (this.snapT ?? -1e9) < 2000 ? GATE_NEAR_SNAP : GATE_NEAR;
    return dx * dx + dz * dz < R * R;
  }
  // Each frame, before painting: what already has its programs (or has waited too long) is shown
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
      // (for F3: which program did not arrive in time, to know why)
      if (ok) this.remember(g.fresh); else this.gateStats.top = g.progs.filter(p => !ready(p)).map(p => p.name).join(', ');
      try { g.show(); } catch (e) { console.warn(e); }
    }
  }
  // On entering (whenReady), until uncovering: each time there is something new in the scene, everything missing is
  // compiled in parallel, and nothing is painted until it is ready. Returns true if this frame is not painted
  prepare() {
    const P = this.prep;
    if (!P || P.end) return false;
    const now = performance.now();
    if (P.busy) { const ok = P.busy.every(ready); if (now - P.busyT < PREP_MAX && !ok) return true; if (!ok) P.late = true; P.busy = null; }
    // (what is around arrives over several frames, from the other thread and in batches: each time, only what has not
    // been looked at yet, with empty copies of each object; the first time, also the ground and the water, which come
    // last)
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
    // (everything of the entrance, ready: gate does not ask about it again. If something hit the cap without being
    // ready, nothing is noted)
    if (P.done && !progs.length && !P.late) this.remember(P.fresh || []);
    if (P.done) P.fresh = null;
    if (!P.done) { P.busy = progs; P.busyT = now; return true; }
    // (and, until whenReady says everything is there, nothing is painted either: it is covered, and what arrives in
    // batches is not seen; so the card is free to compile. The two frames after P.end are painted, still covered)
    return true;
  }
  // Is there free time in the dark? Covered (whenReady), with what is around already made and waiting for something that is
  // not this thread (the programs the card compiles on the side, the ground the other thread works out): there the people
  // can be got ahead (Actors.prewarm) without stretching the time in the dark. Without whenReady, covered by something
  // else: yes (as before)
  coverSpare() {
    const P = this.prep;
    if (!P || P.end) return !P;
    if ((!this.cave && this.world.behind) || this.actors.waitNear) return false;
    return !!P.busy || (!this.cave && !this.terrain.ready(this.cam.target.x, this.cam.target.z));
  }
}
// (the colour of the bank reflected in the water, by season: spring grass, summer grass, brown in autumn, and snow)
const BANK = ['#4f6a3a', '#5c6a38', '#6e5a36', '#c9ced2'].map(c => new THREE.Color(c)), TMP_C = new THREE.Color();
const ENV_DAY = 0.08;   // the sky's reflection in full daylight (setEnv: little, it lightened and flattened the contrast)
const FILL_MS = 40;      // ms per frame to make what is around while it is covered (see render; twice as much for what is new)
const PREP_MAX = 6000;   // ms compiling may stretch the wait on entering (in the dark, but without stopping the game)
const GATE_MAX = 4000;   // ms something new may stay hidden waiting for its programs (then it is painted anyway)
const WAIT_MAX = 3000;   // ms more that whenReady waits, at most, for the view to paint in the dark (then it uncovers anyway)
const GATE_NEAR = 28;        // m around the camera within which what is new is painted at once (see gateNear)
const GATE_NEAR_SNAP = 56;   // and right after a jump (what is around is made all at once, NEAR chunks)
// A program ready, or let go while it was waited for (WebGLProgram.destroy leaves program empty: it will never be
// ready, and asking it gives an error every frame)
const ready = p => p.program === undefined || p.isReady();
// (the side Three's shadow pass paints, by the material's: see depthProxies)
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const SILHOUETTE = new THREE.MeshBasicMaterial({ color: '#ffe8b0', transparent: true, opacity: 0.45, depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false });
const dirOf = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
