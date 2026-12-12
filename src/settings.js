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
import { Audio } from './audio.js';
import { Music } from './music.js';
import { useLangSetting } from './i18n.js';
import { applySkin, applyRouteColour } from './ui/skin.js';
import { CAM } from './camera.js';

const KEY = 'pueblo-brotes:ajustes';
const VOLUMES = ['master', 'music', 'sfx', 'musicOn', 'musicMode'];
export const MUSIC_MODES = ['dynamic', 'calm'];
// What each one is worth until it is chosen (Ajustes › R puts it back)
export const DEFAULTS = Object.freeze({ master: 0.7, music: 0.5, sfx: 1, scale: 'auto', bigText: false, noFlash: false, musicOn: true, musicMode: 'dynamic', hud: 'minimal', skin: 'glass', menuSfx: true, motion: 'full', blood: true,
  prompts: 'object', feed: 'all', blipSize: 'm', routeCol: 'mine', hints: true, remarks: true, camera: 'shoulder', shake: true,
  carBack: true, people: 'balanced', mouseCam: false });
export const Settings = {
  v: { ...DEFAULTS },
  load() {
    try { Object.assign(this.v, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* ajustes por defecto */ }
    this.apply();
  },
  set(k, val) {
    this.v[k] = val;
    this.store();
    this.apply();
    if (VOLUMES.includes(k)) this.onVolume?.();
    if (k === 'hud') this.onHud?.(val);   // (the interface, swapped while playing: main.js)
  },
  // The music mode in use: anything but 'calm' (an old save, a hand-edited value) is 'dynamic'
  get musicMode() { return this.v.musicMode === 'calm' ? 'calm' : 'dynamic'; },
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
    Audio.setVolumes({ master: v.master, music: v.musicOn ? v.music : 0, sfx: v.sfx });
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
