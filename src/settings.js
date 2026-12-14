// Ajustes del jugador (de este dispositivo): volúmenes, tamaño de los píxeles, texto grande,
// reducir destellos, la interfaz (hud: 'minimal' o 'full'; main.js la cambia en caliente), su aspecto (skin: 'glass' o
// 'wood', ui/skin.js), los sonidos de los menús (menuSfx), su movimiento (motion: 'full' o 'reduced'), las pistas de teclas
// (hints, ui/smarthud.js) y los comentarios de los vecinos al pasar (remarks, remarks.js). Se
// guardan en el navegador; si no se puede, se usan los de siempre.
// Los volúmenes van además en la partida de cada cuenta: al entrar con tu cuenta se usan los tuyos, en
// cualquier ordenador.
// musicMode (Plan J §3.6): 'dynamic' (the score follows what happens: ride, danger, stingers) or 'calm' (moods still
// change, never ride, tense or stingers). It travels with the volumes in the save (a save without it keeps
// this device's, 'dynamic' by default); an unknown value reads 'dynamic'.
// Music reads it as Music.calm, set in apply() (music.js cannot import this file: it would be a cycle)
// prompts ('object' or 'cursor': where what the keys do shows) and feed ('all' or 'important': which notices show), PLAN-R8;
// blipSize (how big what is on the maps is: 's', 'm', 'l'), routeCol (the marked route's colour) and mapHide (a list, with no row here: what the
// big map's filters hide, ui/blips.js) and mapFlat (the big map without relief, its key V), too
// carBack: the chase camera of a vehicle comes back behind by itself (three/vehicles3d.js; on by default, as GTA; on foot the
// owner took it away); carZoom (no row, no default here: 1): its distance, 0 near, 1 mid, 2 far (+ and − seated: vehicles.js chaseStep)
// shake: a small jolt of the shoulder camera when a blow lands, given or taken (three/engine.js jolt; the owner, 2026-12-03:
// on by default, with its switch)
// people: how well the near people are drawn: 'performance', 'balanced' or 'quality' (three/mh/tiers.js; read each frame)
// blood (Plan G §5.3, §8): wounded animals' trails are drawn with a muted red; off, scuffed soil instead (no red). Only
// on this device (not in the save); three/tracks3d.js reads Settings.v.blood and fieldhud.js says "scuffed" with it off
// The options menu (ROADMAP FASE 6; ?opcionesmenu=0: none of these, as before): viewDist ('near', 'normal', 'far': how far the
// haze lets you see, GFX.viewK, three/engine.js), fpsCap (0: unlimited, 30 or 60: game.js draws no more often, GFX.frameMs),
// lookSens (0.1..2: the mouse's and the finger's camera, CAM.sens) and invertY (CAM.invY: camera.js lookBy, mobile.js), voices
// (the voices & ambience bus: murmurs, laughs, birds, crickets and the ambience beds; Audio.setVolumes; in the save with the
// volumes). The graphics preset has no field: it sets scale, people and viewDist at once (PRESETS) and reads back from them
// Its leftovers (?optionsplus=0: none, as before): ambience and uiVolume (the ambience's and the interface's buses, audio.js; in the
// save with the volumes) and detail ('normal' or 'low': ?q=low), bakedAo and contactShadow (?ao=0, ?contacto=0), which are read once
// at start: opciones.js puts them in as if they came in the address, so they take effect on the next reload
import { Audio } from './audio.js';
import { Music } from './music.js';
import { useLangSetting } from './i18n.js';
import { applySkin, applyRouteColour } from './ui/skin.js';
import { CAM } from './camera.js';
import { apagada } from './opciones.js';

const KEY = 'pueblo-brotes:ajustes';
const MENU = !apagada('opcionesmenu');
const MIX = MENU && !apagada('optionsplus');
const VOLUMES = ['master', 'music', 'sfx', 'voices', ...(MIX ? ['ambience', 'uiVolume'] : []), 'musicOn', 'musicMode'];
// Bloom (?bloom=0: none, and the presets as before): 'off', 'soft' or 'normal', how strong the glow round what is brighter than
// the rest is (three/bloom.js; GFX.bloom, 0 off). The presets set it too: off on Low, soft on Medium, normal on High
const BLOOM = !apagada('bloom');
export const BLOOM_K = { off: 0, soft: 0.45, normal: 0.8 };
// Reflections (?reflejos=0: none, as before): the size of the cube of what is near (three/reflect3d.js; GFX.refl, 0 off): refl,
// 'off', 'low' (64 px) or 'high' (128 px), its own row (ui/settings.js). The presets set it too (off on Low, low on Medium, high
// on High); never chosen (a device from before), it follows how well the people are drawn, as it did
const REFL = !apagada('reflejos');
export const REFL_PX = { performance: 0, balanced: 64, quality: 128 };
// The gamepad (?mando=0: none of these, as before): the sticks' dead zones (of 1: src/gamepad.js), its own invert Y (apart
// from the mouse's) and its rumble (a hit taken, a shot, a fish's bite: gamepad.js rumble)
const PAD = !apagada('mando');
export const PAD_DEAD = { padDeadL: [0.05, 0.5, 0.22], padDeadR: [0.05, 0.5, 0.15] };   // [min, max, default]
export const padDead = k => { const v = +Settings.v[k], r = PAD_DEAD[k]; return v >= r[0] && v <= r[1] ? v : r[2]; };   // (read each frame: no array made)
export const REFL_SIZE = { off: 0, low: 64, high: 128 };
const REFL_OF_PEOPLE = { performance: 'off', balanced: 'low', quality: 'high' };
export const reflOf = v => (typeof v.refl === 'string' && Object.hasOwn(REFL_SIZE, v.refl) ? v.refl : REFL_OF_PEOPLE[v.people] || 'low');
// Quality levels (ROADMAP «Niveles de calidad»; ?gradacion=0: none of these, as before): grass, how much of it ('few': about half
// the grassy tiles keep their tuft, 'lots' gives about a quarter of them a second one; read when a chunk's grass is next built, three/nature3d.js buildGround; dens), and how soon
// the far tufts thin (lod: GRASS.lodK, three/world3d.js updateGrass, at once); shadowDist, how far round the view the sun's
// shadows reach (shadowK: the shadow zone's half side, three/engine.js). Their own rows (ui/settings.js); the presets set them
// (few/near on Low, normal on Medium, lots/far on High); never chosen (a device from before), they follow the people's quality
const QUALITY = !apagada('gradacion');
export const GRASS_Q = { few: { dens: 0.55, lod: 1.3 }, normal: { dens: 1, lod: 1 }, lots: { dens: 1.25, lod: 0.8 } };
export const SHADOW_K = { near: 0.75, normal: 1, far: 1.2 };
const GRASS_OF_PEOPLE = { performance: 'few', balanced: 'normal', quality: 'lots' }, SHADOW_OF_PEOPLE = { performance: 'near', balanced: 'normal', quality: 'far' };
export const grassOf = v => (typeof v.grass === 'string' && Object.hasOwn(GRASS_Q, v.grass) ? v.grass : GRASS_OF_PEOPLE[v.people] || 'normal');
export const shadowOf = v => (typeof v.shadowDist === 'string' && Object.hasOwn(SHADOW_K, v.shadowDist) ? v.shadowDist : SHADOW_OF_PEOPLE[v.people] || 'normal');
export const VIEW_K = { near: 0.7, normal: 1, far: 1.25 };
export const FPS_CAPS = [30, 60, 0];
// The graphics presets: what each sets (ui/settings.js shows «Custom» when the three do not match one)
export const PRESETS = { low: { scale: 3, people: 'performance', viewDist: 'near' }, medium: { scale: 'auto', people: 'balanced', viewDist: 'normal' }, high: { scale: 1, people: 'quality', viewDist: 'far' } };
if (BLOOM) { PRESETS.low.bloom = 'off'; PRESETS.medium.bloom = 'soft'; PRESETS.high.bloom = 'normal'; }
if (REFL && MENU) { PRESETS.low.refl = 'off'; PRESETS.medium.refl = 'low'; PRESETS.high.refl = 'high'; }
if (QUALITY && MENU) { Object.assign(PRESETS.low, { grass: 'few', shadowDist: 'near' }); Object.assign(PRESETS.medium, { grass: 'normal', shadowDist: 'normal' }); Object.assign(PRESETS.high, { grass: 'lots', shadowDist: 'far' }); }
// Ultra (the quality levels' top; with ?gradacion=0 or ?reflejos=0 none, as before): High with a sharper cube of reflections, 256 px,
// which is also a value of its own in the reflections' row. For strong graphics: the cube is drawn a face a frame, as the others
if (QUALITY && MENU && REFL) { REFL_SIZE.ultra = 256; PRESETS.ultra = { ...PRESETS.high, refl: 'ultra' }; }
// Colour grading (ROADMAP «Corrección de color», the same switch: ?gradacion=0, none): how strong the grade by hour and weather
// is (three/look.js gradeAt; GFX.grade). Its own row, not in the presets (it costs nothing: a matter of taste); unknown reads normal
export const GRADE_K = { off: 0, soft: 0.5, normal: 1 };
export const gradingOf = v => (typeof v.grading === 'string' && Object.hasOwn(GRADE_K, v.grading) ? v.grading : 'normal');
// The bloom in use: anything unknown reads 'soft' (the Medium one)
const bloomOf = v => (typeof v === 'string' && Object.hasOwn(BLOOM_K, v) ? v : 'soft');
// What the drawing reads each frame, set in apply (three/engine.js viewK, game.js frameMs)
export const GFX = { viewK: 1, frameMs: 0, bloom: 0, refl: 0, grass: 1, grassLod: 1, shadowK: 1, grade: 1 };
export const MUSIC_MODES = ['dynamic', 'calm'];
// What each one is worth until it is chosen (Ajustes › R puts it back)
export const DEFAULTS = Object.freeze({ master: 0.7, music: 0.5, sfx: 1, scale: 'auto', bigText: false, noFlash: false, musicOn: true, musicMode: 'dynamic', hud: 'minimal', skin: 'glass', menuSfx: true, motion: 'full', blood: true,
  prompts: 'object', feed: 'all', blipSize: 'm', routeCol: 'mine', hints: true, remarks: true, camera: 'shoulder', shake: true,
  carBack: true, people: 'balanced', mouseCam: false, voices: 1, viewDist: 'normal', fpsCap: 0, lookSens: 1, invertY: false, ...(BLOOM ? { bloom: 'soft' } : {}),
  ...(PAD ? { padDeadL: 0.22, padDeadR: 0.15, padInvertY: false, padRumble: true } : {}),
  ...(MIX ? { ambience: 1, uiVolume: 1, detail: 'normal', bakedAo: true, contactShadow: true } : {}) });
export const Settings = {
  v: { ...DEFAULTS },
  load() {
    try { Object.assign(this.v, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* ajustes por defecto */ }
    this.apply();
  },
  set(k, val) {
    // ('preset' is no field: from the console, set('preset', 'low') does what the Settings row does, so the shadow map follows)
    if (BLOOM && k === 'preset') return this.setPreset(val);
    this.v[k] = val;
    this.store();
    this.apply();
    if (VOLUMES.includes(k)) this.onVolume?.();
    if (k === 'hud') this.onHud?.(val);   // (the interface, swapped while playing: main.js)
  },
  // The music mode in use: anything but 'calm' (an old save, a hand-edited value) is 'dynamic'
  get musicMode() { return this.v.musicMode === 'calm' ? 'calm' : 'dynamic'; },
  // The graphics preset that matches scale, people and viewDist now, or null (custom)
  get preset() {
    const v = this.v, vd = VIEW_K[v.viewDist] ? v.viewDist : 'normal', pp = ['performance', 'quality'].includes(v.people) ? v.people : 'balanced';
    for (const [id, P] of Object.entries(PRESETS)) if (String(P.scale) === String(v.scale ?? 'auto') && P.people === pp && P.viewDist === vd && (!BLOOM || P.bloom === bloomOf(v.bloom)) && (!P.refl || P.refl === reflOf(v)) && (!P.grass || P.grass === grassOf(v)) && (!P.shadowDist || P.shadowDist === shadowOf(v))) return id;
    return null;
  },
  setPreset(id) {
    if (!PRESETS[id]) return;
    Object.assign(this.v, PRESETS[id]);
    this.store();
    this.apply();
  },
  // The language: 'auto', 'en' or 'es' (i18n.js reads it at startup; here it is saved and switched without reloading)
  setLang(v) { this.set('lang', v); return useLangSetting(v); },
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* no pasa nada */ } },
  // Los volúmenes, para guardarlos en la partida, y ponerlos desde ella
  volumes() { return Object.fromEntries(VOLUMES.map(k => [k, k === 'musicMode' ? this.musicMode : this.v[k]])); },
  useVolumes(v) {
    if (!v) return;
    for (const k of VOLUMES) if (k in v && (k !== 'musicMode' || MUSIC_MODES.includes(v[k]))) this.v[k] = v[k];   // (a save without musicMode keeps this device's)
    this.store();
    this.apply();
  },
  apply() {
    const v = this.v;
    CAM.view = v.camera === 'high' ? 'high' : 'shoulder';
    CAM.mouse = !!v.mouseCam;   // (the mouse camera: camera.js aimCenter)   // (the third person's camera: camera.js)
    const sens = +v.lookSens, voices = +v.voices, amb = +v.ambience, ui = +v.uiVolume;
    CAM.sens = MENU && sens >= 0.1 && sens <= 2 ? sens : 1;
    CAM.invY = MENU && v.invertY === true;
    GFX.viewK = MENU ? VIEW_K[v.viewDist] || 1 : 1;
    GFX.bloom = BLOOM ? BLOOM_K[bloomOf(v.bloom)] : 0;
    GFX.refl = !REFL ? 0 : MENU ? REFL_SIZE[reflOf(v)] : REFL_PX[v.people] ?? REFL_PX.balanced;
    { const q = QUALITY && MENU, g = q ? GRASS_Q[grassOf(v)] : GRASS_Q.normal; GFX.grass = g.dens; GFX.grassLod = g.lod; GFX.shadowK = q ? SHADOW_K[shadowOf(v)] : 1; GFX.grade = q ? GRADE_K[gradingOf(v)] : 1; }
    GFX.frameMs = MENU && FPS_CAPS.includes(+v.fpsCap) && +v.fpsCap > 0 ? 1000 / +v.fpsCap : 0;
    // (voices off: as loud as the effects, as before; amb and ui are only heard with optionsplus: audio.js)
    Audio.setVolumes({ master: v.master, music: v.musicOn ? v.music : 0, sfx: v.sfx, voices: MENU && voices >= 0 && voices <= 1 ? voices : v.sfx,
      amb: amb >= 0 && amb <= 1 ? amb : 1, ui: ui >= 0 && ui <= 1 ? ui : 1 });
    Music.enabled = v.musicOn;
    Music.calm = this.musicMode === 'calm';
    Audio.menuSounds = v.menuSfx !== false;
    document.body.classList.toggle('big-text', v.bigText);
    document.body.classList.toggle('still-menus', v.motion === 'reduced');
    applySkin(v.skin);   // (dark glass, or the wood of before: ui/skin.js)
    applyRouteColour(v.routeCol);
    this.onApply?.();
  },
};
