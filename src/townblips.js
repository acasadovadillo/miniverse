// The shops and services of a real town on both maps: the premises of Madrigal de la Vera (premises.js), each with the icon
// of its kind, its name, its hours and whether it is open now (faded when shut); a row of the legend for each group, which
// hides it as any other (ui/mapscreen.js). Asked for only while you are in the municipality.
import { PREMISES } from './premises.js';
import { CITY } from './world/city.js';
import { isAway } from './world/away.js';
import { KINDS } from './citylook.js';
import { hoursOf, opensNow } from './cityshops.js';
import { hhmm } from './routines.js';
import { blips, KINDS as BLIPS } from './ui/blips.js';
import { t, getLang } from './i18n.js';

// group: [its icon, its colour, the trades in it]
const GROUPS = {
  food: ['bread', '#f0c27a', ['grocery', 'supermarket', 'bakery', 'butcher', 'sweets', 'fruit', 'cellar', 'mill']],
  bars: ['tavern', '#ffb36a', ['cafe', 'restaurant']],
  sleep: ['bed', '#c3b1ff', ['hostel']],
  health: ['clinic', '#ff9aa6', ['clinic', 'dentist', 'physio', 'chemist', 'optician']],
  offices: ['law', '#c9d4e8', ['council', 'guards', 'bank', 'post']],
  trades: ['garage', '#c4ccd4', ['garage', 'metalwork', 'builders', 'timber', 'feed']],
};
const groupOf = k => Object.keys(GROUPS).find(g => GROUPS[g][2].includes(k)) || 'others';
let list = null, lang = '';
function all() {
  if (list && lang === getLang()) return list;
  lang = getLang(); list = [];
  for (const id in PREMISES) {
    const a = PREMISES[id].split(' ');
    for (let i = 0; i < a.length; i += 3) {
      const k = a[i], kind = KINDS.indexOf(k), x = +a[i + 1] + CITY.x, y = +a[i + 2] + CITY.y, g = groupOf(k), G = GROUPS[g] || ['shop', '#9fd8a4'], H = hoursOf(kind);
      const hours = H.length === 1 && H[0][1] - H[0][0] >= 24 ? t('map.premise.always') : H.map(([p, q]) => `${hhmm(p)}–${hhmm(q % 24)}`).join(', ');
      list.push({ kind, x, y, glyph: G[0], color: G[1], legend: `map.legend.premise.${g}`, group: g, name: t(`shop.title.city_${k}`), hours, to: { x, y, kind: 'place', id: `premise:${id}:${i}` } });
    }
  }
  return list;
}
// The sights, always there: [its name, its icon, x, y]
const SIGHTS = [['city.place.parish', 'chapel', 75843, 68100], ['city.place.bridge', 'bridge', 76592, 68905], ['city.place.pool', 'water', 76640, 68884]];
BLIPS.sight = { glyph: 'chapel', color: '#e8dcc0', filter: 'village', legend: 'map.legend.sight', pri: 51, mini: true };
BLIPS.premise = { glyph: 'shop', color: '#9fd8a4', filter: 'village', legend: 'map.legend.premise.others', pri: 49, mini: true };
blips.source('premises', (out, { game }) => {
  const p = game.player;
  if (!p || !isAway(p.x, p.y)) return;
  for (const [k, glyph, x, y] of SIGHTS) { const b = out.add('sight', x + CITY.x, y + CITY.y); b.glyph = glyph; b.name = t(k); b.to = { x: x + CITY.x, y: y + CITY.y, kind: 'place', id: k }; }
  const h = ((game.days?.hour ?? 12) + 24) % 24;
  for (const q of all()) {
    const open = game.gamemode === 'creative' || opensNow(q.kind, h), b = out.add('premise', q.x, q.y);
    b.glyph = q.glyph; b.color = q.color; b.legend = q.legend; b.group = q.group; b.name = q.name; b.dim = !open; b.to = q.to;
    b.sub = t(open ? 'map.premise.open' : 'map.premise.shut', { hours: q.hours });
  }
});
