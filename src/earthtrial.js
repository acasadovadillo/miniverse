// «Trial Earth» (?tierra=1 or ?earth=1 in the address): a walk on the real coast of Castellón, 9 km round the village, apart from
// everything else (phase 1 of docs/planes/mapa/tierra/PLAN-tierra.md). main.js loads this file only with that switch.
//   the land     world/earth.js, put in the place of the generator's (here and in the workers: world/earthworker.js)
//   the game     a new one each time, alone: no account, no menu, no server. It is never saved
//   the storage  from here on this page cannot write in the browser nor open its data base, whatever asks for it: the player's games
//                are neither read nor touched. (Their settings are read as ever: language, keys, quality; what is changed here is lost)
import { t, onLangChange } from './i18n.js';
import { setLand } from './world/biomes.js';
import { setCoords, PLANET } from './world/planet.js';
import { LAND, REACH, latAt, lonAt } from './world/earth.js';
import { HOME, evergreen } from './world/earthdata.js';
import { HOJAS } from './arte.js';
import { seasonOf } from './time.js';
import { CENTER } from './world/village.js';
import { Profile } from './accounts.js';
import { hud } from './ui/hud.js';
import { FarEarth } from './three/earthfar.js';
import { EarthGlobe } from './three/earthglobe.js';
import { ensureMh } from './ui/creatornew.js';

const nothing = () => Promise.resolve({ local: false, remote: null });

// Before the game is made
export function prepareTrial() {
  evergreen(HOJAS);
  setLand(LAND); setCoords(latAt, lonAt); PLANET.homeLat = HOME.lat;
  try { for (const k of ['setItem', 'removeItem', 'clear']) Storage.prototype[k] = () => {}; } catch { /* (no storage at all) */ }
  try { IDBFactory.prototype.open = IDBFactory.prototype.deleteDatabase = () => { throw new Error('trial Earth: no data base'); }; } catch { /* (none) */ }
  for (const el of document.querySelectorAll('[data-earth]')) el.hidden = false;   // (the credits of its data, index.html: only here until the game uses them)
  for (const k of ['store', 'storeSingle', 'storeWorld']) Profile[k] = nothing;
}

const LOOK = { sex: 'chica', hairStyle: 'trenza', hair: '#2a1e1e', skin: '#c98a5a', outfit: 'camisa', cloth: '#5a7a8c', pants: '#4a3a2a', eyes: '#3a2a1e' };
export function startTrial(game, menus) {
  const tag = document.createElement('div'), write = () => { tag.textContent = t('earth.tag'); };
  tag.id = 'earth-tag';
  tag.style.cssText = 'position:fixed;left:50%;top:max(8px,env(safe-area-inset-top));transform:translateX(-50%);padding:3px 12px;border-radius:6px;background:rgba(12,14,18,.62);color:#f2f0ea;font:600 13px var(--font-ui,sans-serif);letter-spacing:.02em;pointer-events:none;white-space:nowrap';
  write(); onLangChange(write);
  const first = document.querySelector('.screen');   // (under the map and the menus, which have their own heading there)
  if (first) first.before(tag); else document.body.append(tag);
  // (no snow on this coast: the winter looks as the end of the autumn. The sun keeps its own hours)
  Object.defineProperty(game.days, 'season', { get() { return Math.min(2, seasonOf(this.realDay).season); }, configurable: true });
  // (nor out of the sky: the snow and the sleet of the calendar's winter, and of the hills in late autumn, are rain)
  const days = game.days, M = days.more, rain = f => (...a) => { const w = f(...a); return w === 'nieve' || w === 'aguanieve' ? 'lluvia' : w; };
  days.weatherFor = rain(days.weatherFor.bind(days));
  if (M) M.shape = rain(M.shape.bind(M));
  game.map.game = game;   // (game.js says so in its first frame)
  game.map.globe = new EarthGlobe(game.map);   // (past the map's widest step, the real Earth from space)
  game.farEarth = new FarEarth(game.view3d);   // (the hills and the sea far off)
  // As far as the land goes: there one stops (a vehicle is left where it is)
  const around = game.aroundPlanet.bind(game);
  let told = -99;
  game.aroundPlanet = () => {
    const p = game.player, dx = p.x - CENTER.x, dy = p.y - CENTER.y, d = Math.hypot(dx, dy);
    if (d > REACH) {
      if (game.vehicles?.seat) game.vehicles.getOut(true);
      const k = (REACH - 1) / d;
      p.x = CENTER.x + dx * k; p.y = CENTER.y + dy * k; p.vx = p.vy = 0;
      if (game.time - told > 8) { told = game.time; hud.toast(t('earth.edge'), 'warn'); }
    }
    around();
  };
  // (a face and an age of her own, as the creator gives them: without them she was given a grey-haired one)
  const look = { ...LOOK };
  ensureMh(look).macro.years = 30; ensureMh(look);
  menus.walk({ player: { name: t('earth.walker'), look }, mapAll: 1, retouch: 1 }, () => hud.toast(t('earth.welcome')));
}
