// Who a place is (docs/planes/realismo/PLAN-R7-mundo.md §3.2): its name, its state and its history, always the same for
// the same site. Pure, like sites.js. The names are the real ones of the land, the same in every language: a town's, its own
// (localities.js); a tower's or a lighthouse's that stands there, its own (greatplaces.js); any other place is called after what is
// nearest to it of its kind: a peak, a spring, a cave, a beach (toponyms.js). What is said of it (the title, the line of its
// history) is texts of the language files: place.title.*, place.story.*, place.builder.*, place.state.*
import { ihash } from '../util.js';
import { B } from './biomes.js';
import { townOf } from './placed.js';
import { TOPONYMS } from './toponyms.js';
import { AWAY_TOPONYMS } from './awayplaces.js';

// What of the land a site is named after
export function featureOf(s) {
  if (s.kind === 'faro' || s.kind === 'barco') return 'coast';
  if (s.kind === 'cueva') return 'cave';
  if (s.kind === 'manantial') return 'water';
  if (s.kind === 'torre' || s.kind === 'risco' || s.kind === 'mina' || s.biome === B.ROCKY || s.biome === B.SNOW) return 'high';
  if (s.biome === B.BEACH || s.sea) return 'coast';
  return s.water ? 'water' : 'land';
}
const B90 = c => (c > 92 ? c - 36 : c - 35), lists = {};
// (a list of names, opened when first asked for: x and y of each, and its name)
function listOf(land) {
  let L = lists[land];
  if (L) return L;
  const all = [TOPONYMS[land], AWAY_TOPONYMS[land]].filter(Boolean).join('~').split('~'), at = new Float64Array(all.length * 2);
  const names = all.map((q, i) => { for (const k of [0, 1]) at[i * 2 + k] = (B90(q.charCodeAt(k * 2)) * 90 + B90(q.charCodeAt(k * 2 + 1))) * 17 - 65992; return q.slice(4); });
  return (lists[land] = { at, names });
}
// The name of the land nearest to (x, y), of a kind ('high', 'water', 'coast', 'cave', 'tower', 'land'): { name, d (m) }
export function toponymAt(land, x, y) {
  const { at, names } = listOf(land);
  let best = 0, bd = Infinity;
  for (let i = 0; i < names.length; i++) { const dx = at[i * 2] - x, dy = at[i * 2 + 1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
  return { name: names[best], d: Math.sqrt(bd) };
}
export function nameOf(s) { return s.name || (s.kind === 'aldea' && townOf(s.key)?.name) || toponymAt(featureOf(s), s.x, s.y).name; }
const pick = (s, salt, list) => list[Math.floor(ihash(s.id, salt, 7177) * list.length)];
// lived (someone lives there), kept (looked after, nobody inside), empty (left behind, intact) or null (nature's, a cave).
// hamlet: how far the nearest hamlet is (metres)
export function stateOf(s, hamlet = Infinity) {
  if (s.kind === 'aldea') return 'lived';
  if (s.kind === 'faro') { const r = ihash(s.id, 11, 7177); return r < 0.6 ? 'lived' : r < 0.8 ? 'kept' : 'empty'; }
  if (s.kind === 'torre') return hamlet < 1000 ? 'kept' : 'empty';
  if (s.kind === 'campamento') return hamlet < 500 || ihash(s.id, 11, 7177) < 0.5 ? 'kept' : 'empty';   // (far from any hamlet, half of them are deserted)
  return s.kind === 'templo' || s.kind === 'barco' || s.kind === 'mina' ? 'empty' : null;
}
const YEARS = { aldea: [1580, 1790], torre: [1180, 1640], faro: [1780, 1930], templo: [880, 1290], barco: [1870, 1931], campamento: [1850, 1930], cueva: [1600, 1900], mina: [1780, 1910], manantial: [1700, 1900], arbol: [1500, 1750], salegar: [1800, 1920] };
const BUILDERS = { aldea: ['shepherds', 'fishers', 'woodcutters', 'settlers'], torre: ['people', 'guard', 'lord'], faro: ['coast', 'fishers', 'port'], templo: ['pilgrims', 'caravans', 'unknown'], barco: ['fishers', 'family'], campamento: ['shepherds', 'woodcutters', 'charcoal'], cueva: ['shepherds', 'miners', 'smugglers'], mina: ['miners'], manantial: ['shepherds'], arbol: ['people', 'shepherds'], salegar: ['shepherds'] };
export const STORIES = 4;   // (lines of history per kind: place.story.<kind>.1 to .4; of these, fewer)
export const STORIES_OF = { manantial: 2, arbol: 2, risco: 2, salegar: 2, mina: 2 };
// { year, builder, line }: what the line of its history says. hamletName: the hamlet it belongs to, if there is one near
// (without one, nobody built it for a hamlet)
export function storyOf(s, hamletName = null) {
  const [a, b] = YEARS[s.kind] || [1700, 1900];
  const list = (BUILDERS[s.kind] || ['unknown']).filter(q => q !== 'people' || hamletName);
  return { year: a + Math.floor(ihash(s.id, 12, 7177) * (b - a)), builder: pick(s, 13, list), hamlet: hamletName, line: 1 + Math.floor(ihash(s.id, 14, 7177) * (STORIES_OF[s.kind] || STORIES)) };
}
// The name the ground at (x, y) goes by: the ravine or river's by the water, else the peak's, the spot's or the beach's close by; '' with none near
let nameKey = NaN, nameHad = '';
export function groundName(x, y, river = false) {
  const k = (Math.floor(x / 32) * 8192 + Math.floor(y / 32)) * 2 + (river ? 1 : 0);
  if (k === nameKey) return nameHad;
  nameKey = k; nameHad = '';
  for (const [land, reach] of river ? [['water', 900]] : [['high', 260], ['coast', 450], ['land', 700]]) { const q = toponymAt(land, x, y); if (q.d < reach) { nameHad = q.name; break; } }
  return nameHad;
}
// What a place is called: a real one that stands there, by its own name; one of nature's whose name says already what it is, or that of the
// spot, as it is; the rest, what they are and where (place.title.*). t: i18n's
const OWN = /^(castell|castillo|torre|far |faro|ermita|sant|san |cov|cueva|sima|avenc|font|fuente|ull|manantial|penya|peña|tossal|mina|mines|roca)/i;
export const titleWith = (kind, name, t) => (OWN.test(name) ? name : t(`place.title.${kind}`, { name }));
export const titleOf = (s, t) => s.name || titleWith(s.kind, nameOf(s), t);
