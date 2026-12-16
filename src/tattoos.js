// Tattoos on the body: what each is and how it is written in the look. No Three and no imports here: the server, the shop, the
// menu and the body (three/mh/ink.js draws them) all read it.
//
//   DESIGNS               the designs, in the order of their cells in the drawn sheet (three/mh/ink.js DRAW); band: round a limb
//   PLACES                where on the body: sides (l and r, or the middle), half its height in metres at 100 %, the wound's zone,
//                         self: you can reach it yourself, bare: what must come off to see it (ui/menus.js)
//   INKS                  black, and four muted colours: what each lets through (linear light), as ink under the skin does
//   parseInk(s), writeInk(list)   look.mh.skin.ink, a short string, 'swallow.forearm.l.100.0.0.k.2:…' (design, place, side, size in
//                         %, turn in degrees, mirrored, ink, stage): an older game keeps the string and ignores it
//   inkOf(look)           the list of a look, [] for a child: nobody under age has one, whatever the look says
//   STAGE                 0 fresh (red round it, two days), 1 healed, 2 settled after some months (softer and a little greyer)
export const DESIGNS = [
  'swallow', 'anchor', 'compass', 'rose', 'sprig', 'wheat', 'mountain', 'wave', 'sunmoon', 'feather', 'snake', 'mandala',
  'key', 'lighthouse', 'trout', 'moth', 'braid', 'leaf_band',
];
export const BANDS = new Set(['braid', 'leaf_band']);
export const PLACES = {
  shoulder: { sides: ['l', 'r'], half: 0.05, zone: 'upper_arm', self: true, bare: 'arms' },
  arm: { sides: ['l', 'r'], half: 0.052, zone: 'upper_arm', self: true, band: true, bare: 'arms' },
  forearm: { sides: ['l', 'r'], half: 0.045, zone: 'forearm', self: true, band: true, bare: 'arms' },
  forearm_in: { sides: ['l', 'r'], half: 0.045, zone: 'forearm', self: true, bare: 'arms' },
  hand: { sides: ['l', 'r'], half: 0.026, zone: 'hand', self: true, bare: 'arms' },
  chest: { sides: ['l', 'r'], half: 0.046, zone: 'torso', self: true, bare: 'arms' },
  back: { sides: ['c'], half: 0.085, zone: 'torso', bare: 'arms' },
  blade: { sides: ['l', 'r'], half: 0.055, zone: 'torso', bare: 'arms' },
  nape: { sides: ['c'], half: 0.027, zone: 'neck', bare: 'arms' },
  neck: { sides: ['l', 'r'], half: 0.025, zone: 'neck', bare: 'arms' },
  calf: { sides: ['l', 'r'], half: 0.055, zone: 'shin', self: true, band: true, bare: 'legs' },
};
export const PLACE_IDS = Object.keys(PLACES);
export const INKS = { k: [0.10, 0.125, 0.14], r: [0.42, 0.11, 0.095], b: [0.09, 0.17, 0.36], g: [0.10, 0.25, 0.13], o: [0.62, 0.33, 0.09] };
export const INK_IDS = Object.keys(INKS);
export const INK_SWATCH = { k: '#23282b', r: '#8c3a34', b: '#34507c', g: '#3a6344', o: '#a8702e' };
export const SIZE = [60, 140], MAX_INKS = 8;
export const STAGE = { fresh: 0, healed: 1, settled: 2 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const whole = (v, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : d; };
// One of any source made good, or null: a design or a place not known (a newer game's) is left out
export function cleanInk(x) {
  const P = x && Object.hasOwn(PLACES, x.place) ? PLACES[x.place] : null;
  if (!P || !DESIGNS.includes(x.design) || !P.sides.includes(x.side) || (BANDS.has(x.design) && !P.band)) return null;
  return { design: x.design, place: x.place, side: x.side, size: clamp(whole(x.size, 100), ...SIZE), turn: ((whole(x.turn, 0) % 360) + 360) % 360, flip: x.flip ? 1 : 0,
    ink: Object.hasOwn(INKS, x.ink) ? x.ink : 'k', stage: clamp(whole(x.stage, 1), 0, 2) };
}
export const spotOf = x => `${x.place}.${x.side}`;
let lastS = '', lastL = [];
export function parseInk(s) {
  if (typeof s !== 'string' || !s) return [];
  if (s === lastS) return lastL;   // (asked for again and again by the same body: not parsed twice)
  const out = [], seen = new Set();
  for (const part of s.slice(0, 600).split(':')) {
    const [design, place, side, size, turn, flip, ink, stage] = part.split('.'), x = cleanInk({ design, place, side, size, turn, flip: flip === '1', ink, stage });
    if (!x || seen.has(spotOf(x)) || out.length >= MAX_INKS) continue;   // (one in each place)
    seen.add(spotOf(x)); out.push(x);
  }
  lastS = s; lastL = out;
  return out;
}
export const writeInk = list => list.map(x => [x.design, x.place, x.side, x.size, x.turn, x.flip ? 1 : 0, x.ink, x.stage].join('.')).join(':');
export function inkOf(look) {
  const mh = look?.mh;
  if (!mh || mh.kid || mh.baby) return [];
  return parseInk(mh.skin?.ink);
}
// The look with these tattoos (a copy; none: the field goes)
export function withInk(look, list) {
  const skin = { ...(look.mh?.skin || {}) };
  if (list.length) skin.ink = writeInk(list); else delete skin.ink;
  return { ...look, mh: { ...(look.mh || {}), skin } };
}
