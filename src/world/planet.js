// The planet: the Earth as it is, at its real size (a tile is a metre). x grows to the east and y to the south, with the village at
// tile (0, 30), on the coast of Castellón; where each tile lies on the ball: sheets.js. For now the world goes as far as LIMIT from the
// village, all round: there one is stopped gently (game.js aroundPlanet). The land goes on past it, to be seen (earth.js).
// Where the map of the Earth comes from (the full list, layer by layer: assets/LICENCIAS.md, «Mapa de la Tierra»):
//   heights and sea floor: ETOPO 2022, 60 arc-seconds, ice surface. NOAA National Centers for Environmental Information,
//     2022. https://doi.org/10.25921/fd45-gt74 (CC0 1.0)
//   coasts, rivers, lakes, ice, plant cover (Natural Earth II) and towns: Natural Earth, https://www.naturalearthdata.com
//     (public domain)
import { vnoise } from '../util.js';
import { TABLE, HOME, lonLatOf } from './sheets.js';
import { inAway } from './away.js';

// The version of the world: what the saves and the players say to each other, so that two different worlds never mix (worldversion.js).
// It changes if a tile stops being where it was or the ground under what is built moves; not when the land only grows
export const WORLD = `earth-2/${TABLE}`;
export const PLANET = { id: 'earth', name: 'Earth', world: WORLD, homeLat: HOME.lat };
export const LIMIT = 65000;   // metres from the village
// The square the numbers are kept in (the keys of chunks and tiles): a little more than that circle
export const HALF = 65536, W = 2 * HALF, H = W, NORTH = -HALF, SOUTH = HALF;
// The height of the water (the sea, the rivers and the lakes: all the same), in metres. Here, in a module that imports nothing of the
// world: entities.js cannot import biomes.js (it would load it before gen.js, in a cycle with it, and the game would not start)
export const WATER_Y = -0.12;

// The world has no seam: a place has one x only. (These are what everybody asks: when the cuts of the Earth open, they are the place
// where the other side of one is brought next to this one)
export const wrapX = x => x;
export const dxOf = (a, b) => a - b;                                   // from b to a
export const distOf = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const nearX = x => x;                                           // (x as seen from another one)
export const wrapIndex = i => i;                                       // (the same with chunks and blocks)
export const inPlanet = (x, y) => { const dx = x - HOME.x, dy = y - HOME.y; return dx * dx + dy * dy < LIMIT * LIMIT || inAway(x, y); };   // (away.js: the other land there is)

// Latitude and longitude, degrees (more than 0: north, east)
export const latOf = (x, y) => lonLatOf(x, y)[1];
export const lonOf = (x, y) => lonLatOf(x, y)[0];
// Is it south of the equator (the other season)? The half of the world that is open now is all north
export const southOf = () => false;
// How many hours ahead of the village's clocks a place is: its time zone. One for all of Spain
export const zoneOf = () => 0;

// The noise of frequency f (a tile)
export const wrapNoise = f => (x, y, s) => vnoise(x * f, y * f, s);
