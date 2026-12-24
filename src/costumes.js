// Dressing up for the calendar's feasts (festivals.js): home-made costumes of cloth, papier-mâché, straw and paint. A
// costume is one garment worn over the clothes (slot `costume`): sewn at the loom (recipes.js), or bought from Marta or at a
// clothes counter (economy.js); dyed as any other. How they look: three/mh/costume.js (children wear kinder ones).
//   Each festival has its own costumes and only those (festivals.js costumes): the costumes' festival the old ones, the winter
//   lights the nativity's and the snow's (shepherd, king, angel, snowman, reindeer), the harvest the fields' and the vineyards'
//   (scarecrow, farmer, grape picker). Marta and the clothes counters sell a festival's while it lasts (economy.js, ui/shop.js).
//   When: the neighbours dress up on the days of each feast (DAYS: the last evening of the harvest, the night of 31 October,
//   Christmas Eve's living nativity and the eve of the Kings), from mid-morning until the small hours, and take them off by the next day. By the real
//   date in Madrid, the same for every player, so nothing travels: each game works it out alike. With a feast forced
//   (?fiesta=costume, or forceFestival in the console), all the time.
//   Who: each neighbour picks by character (WEARER, and FEAST_WEARER for the other feasts): the surgeon a skeleton, the old
//   barber a vampire, the shy one a sheet to hide in; Ramiro is on duty and wears none. The family's children too, each always
//   the same one for the same feast.
//   They are dressed and undressed while nobody is looking (out of SEEN m, hidden or in bed); at the start, at once.
//   What they say: of yours (remarks.js: each costume has its own lines; on an ordinary day, that it is not the day), and of
//   their own when you talk (lineOf). On a dressing-up day the first talk of the day with each of them always speaks of a
//   costume (firstLine): yours if you wear one, else theirs (friends[id].cday: that real day). In creative too.
// Contract: COSTUMES, dressingUp(ms), costumeOf(id, feast), Costumes (game.costumes): update, conditions(out), worn(),
// lineOf(id), firstLine(id)
import { clothesFor, fullLook, dressed } from './looks.js';
import { madridMs } from './time.js';
import { festivalOn, festivalForced, costumesOf } from './festivals.js';
import { Profile } from './accounts.js';
import { tList, has } from './i18n.js';
import { nearX } from './world/planet.js';
import { PEOPLE } from './neighbors.js';

// The ids are in COSTUME_ITEMS of items.js (what they cost is in economy.js, how they are made in recipes.js)
export const COSTUMES = ['costume_ghost', 'costume_scarecrow', 'costume_witch', 'costume_vampire', 'costume_pirate', 'costume_skeleton', 'costume_animal', 'costume_pumpkin',
  'costume_shepherd', 'costume_king', 'costume_angel', 'costume_snowman', 'costume_reindeer', 'costume_farmer', 'costume_grape_picker'];
// feast → the days it is worn ([month, day] each), and what is worn then: its own (festivals.js)
export const DAYS = {
  harvest: { on: [[9, 30]], of: costumesOf('harvest') },
  costume: { on: [[10, 31]], of: costumesOf('costume') },
  lights: { on: [[12, 24], [1, 5]], of: costumesOf('lights') },
};
const FROM_H = 10, UNTIL_H = 5, HOUR = 3600e3;   // (Madrid's hours: from ten until five the next morning)
const SEEN = 30, TICK = 2, LINE = 0.45;          // m; s; how often they speak of their own costume in a talk that day
const WEARER = {
  rosa: ['costume_witch', '#2f2a3a'], lia: ['costume_ghost', '#e6e1d4'], bruno: ['costume_pumpkin', '#c8691e'], dani: ['costume_pirate', '#8c2c28'],
  anselmo: ['costume_scarecrow', '#8a5a3c'], eusebio: ['costume_vampire', '#5e1c22'], ines: ['costume_animal', '#a8592c'], marta: ['costume_witch', '#3a2c2c'],
  paco: ['costume_animal', '#6e665c'], octavio: ['costume_skeleton', '#e4dcc6'], tomasa: ['costume_pumpkin', '#b8741e'], nilo: ['costume_scarecrow', '#5e6a4a'],
};
// The other feasts', by character too: the tailor an angel she sewed, the old innkeeper and the surgeon kings, the hunter a
// shepherd in his own sheepskin, the baker a snowman (she is floury anyway); at the harvest the forge and the barber farmers,
// the women of the tavern and the shop grape pickers, the old ones scarecrows
const FEAST_WEARER = {
  lights: {
    rosa: ['costume_reindeer', '#7a5434'], lia: ['costume_angel', '#ece8e0'], bruno: ['costume_shepherd', '#6a5a44'], dani: ['costume_reindeer', '#6a4a30'],
    anselmo: ['costume_king', '#7a2a3a'], eusebio: ['costume_shepherd', '#7a6248'], ines: ['costume_snowman', '#eeeeea'], marta: ['costume_angel', '#e8e2d6'],
    paco: ['costume_shepherd', '#5e5040'], octavio: ['costume_king', '#2e3a6a'], tomasa: ['costume_snowman', '#f0eee8'], nilo: ['costume_king', '#3e5a3a'],
  },
  harvest: {
    rosa: ['costume_grape_picker', '#5a3a52'], lia: ['costume_scarecrow', '#6a5a78'], bruno: ['costume_farmer', '#5a6a8a'], dani: ['costume_grape_picker', '#6a3a3a'],
    anselmo: ['costume_scarecrow', '#8a5a3c'], eusebio: ['costume_farmer', '#a8402e'], ines: ['costume_grape_picker', '#4a3a5a'], marta: ['costume_grape_picker', '#5a3a52'],
    paco: ['costume_farmer', '#4a6a4a'], octavio: ['costume_farmer', '#7a3a2e'], tomasa: ['costume_grape_picker', '#6a4a3a'], nilo: ['costume_scarecrow', '#5e6a4a'],
  },
};
// (the colours of the same few when another costume is worn than one's own)
const DYE = { costume_animal: ['#a8592c', '#6e665c', '#5a4030'], costume_scarecrow: ['#8a5a3c', '#5e6a4a', '#6a5a78'], costume_pumpkin: ['#c8691e', '#b8741e'],
  costume_king: ['#7a2a3a', '#2e3a6a', '#3e5a3a'], costume_shepherd: ['#7a6248', '#6a5a44'], costume_reindeer: ['#7a5434', '#6a4a30'], costume_farmer: ['#a8402e', '#5a6a8a', '#4a6a4a'], costume_grape_picker: ['#5a3a52', '#6a3a3a', '#4a3a5a'] };
const KIDS = ['costume_ghost', 'costume_animal', 'costume_pumpkin', 'costume_pirate', 'costume_skeleton', 'costume_witch', 'costume_scarecrow', 'costume_vampire',
  'costume_angel', 'costume_shepherd', 'costume_reindeer', 'costume_snowman', 'costume_king', 'costume_farmer', 'costume_grape_picker'];
const HIDDEN = new Set(['torn', 'underwear', 'barefoot', 'new_clothes']);   // (remarks.js: of the clothes under a costume)
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

// The feast everybody is dressed up for now (an id of festivals.js), or null
export function dressingUp(ms = madridMs()) {
  if (festivalForced()) return festivalOn(ms)?.id ?? null;
  // (the small hours belong to the evening before)
  const d = new Date(ms - UNTIL_H * HOUR), h = d.getUTCHours() + UNTIL_H;
  if (h < FROM_H) return null;
  const m = d.getUTCMonth() + 1, day = d.getUTCDate();
  for (const id in DAYS) if (DAYS[id].on.some(([a, b]) => a === m && b === day)) return id;
  return null;
}
// What neighbour id wears on that feast: { id, color }, or null (none for them)
export function costumeOf(id, feast) {
  const own = FEAST_WEARER[feast]?.[id] || WEARER[id], of = DAYS[feast]?.of;
  if (!own || !of) return null;
  if (of.includes(own[0])) return { id: own[0], color: own[1] };
  const h = hash(id + feast), c = of[h % of.length], d = DYE[c];
  return { id: c, color: d ? d[(h >>> 5) % d.length] : '#e6e1d4' };
}
const kidCostume = (key, feast) => { const l = KIDS.filter(c => DAYS[feast].of.includes(c)), h = hash(key + '|' + feast), c = l[h % l.length], d = DYE[c]; return { id: c, ...(d ? { color: d[(h >>> 4) % d.length] } : null) }; };
const withCostume = (look, c) => { const L = look.wear ? look : dressed(look, clothesFor(fullLook(look))); return { ...L, wear: { ...L.wear, costume: c } }; };

export class Costumes {
  constructor(game) { this.game = game; this.acc = TICK; this.first = true; this.day = null; }
  reset() { this.first = true; this.acc = TICK; }
  get feast() { return this.day; }
  update(dt) {
    if ((this.acc += dt) < TICK) return;
    this.acc = 0;
    if (Profile.server) return;
    const g = this.game, day = this.day = dressingUp();
    if (!g.world || !g.player) return;
    for (const n of g.neighbors?.people || []) this.dress(n, n.id, day, false);
    if (g.world.nilo) this.dress(g.world.nilo, 'nilo', day, false);
    const kids = g.family?.ents;
    if (kids) for (const [id, e] of kids) if (e.kid && !e.baby) this.dress(e, id, day, true);
    this.first = false;
  }
  // (e.plainLook: their own, kept while they are dressed up; e.feast: what they are dressed for)
  dress(e, id, day, kid) {
    if ((e.feast ?? null) === day || !e.look) return;
    const p = this.game.player;
    if (!this.first && !e.hidden && !e.asleep && this.game.scene === this.game.world && Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y) < SEEN) return;
    const c = day && (kid ? kidCostume(id, day) : costumeOf(id, day));
    if (e.plainLook) { e.look = e.plainLook; e.plainLook = null; }
    if (c) { e.plainLook = e.look; e.look = withCostume(e.look, c); }
    e.feast = day;
  }
  // The costume you wear (an id of COSTUMES), or null
  worn() { const id = this.game.inv?.equip?.costume?.id; return id && COSTUMES.includes(id) ? id : null; }
  // What a neighbour may say of how you are dressed up (REMARKS ids, remarks.js)
  conditions(out) {
    const id = this.worn();
    if (!id) return;
    // (what it covers is not seen; the animal's mask goes with one's own clothes)
    if (id !== 'costume_animal') for (let i = out.length - 1; i >= 0; i--) if (HIDDEN.has(out[i])) out.splice(i, 1);
    out.push(this.day ? id : 'costume_late');
  }
  // A neighbour of their own costume, now and then, as you start to talk (neighbors.js greeting): a line, or null
  lineOf(id) {
    if (!this.day || Math.random() >= LINE) return null;
    return this.ownLine(id);
  }
  // (npc.costume.<id>: of the one they chose for the night of costumes, or why they wear none; npc.wearing.<costume>: of
  // the one they wear on another feast's day; npc.costume_day: any)
  ownLine(id) {
    const N = this.game.neighbors, c = costumeOf(id, this.day)?.id;
    if (!PEOPLE[id] || !N) return null;
    const key = (this.day === 'costume' || !c) && tList(`npc.costume.${id}`).length ? `npc.costume.${id}` : c && has(`npc.wearing.${c}`) ? `npc.wearing.${c}` : 'npc.costume_day';
    return tList(key).length ? N.line(key) : null;
  }
  // The first talk of a dressing-up day with neighbour id (neighbors.js greeting): always of a costume, yours if you wear one
  // (remarks.js forCostume: what that costume's remark says), else theirs. Once a real day per neighbour; null otherwise
  firstLine(id) {
    const g = this.game, day = this.day, f = PEOPLE[id] && g.neighbors?.friend(id), today = g.days?.realDay;
    if (!day || !f || today === undefined || f.cday === today) return null;
    f.cday = today;
    const mine = this.worn();
    return (mine && g.remarks?.forCostume(id, mine)?.text) || this.ownLine(id);
  }
}
