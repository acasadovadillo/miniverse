// Dressing up for the calendar's feasts (festivals.js): home-made costumes of cloth, papier-mâché, straw and paint. A
// costume is one garment worn over the clothes (slot `costume`): sewn at the loom (recipes.js), or bought from Marta or at a
// clothes counter (economy.js); dyed as any other. How they look: three/mh/costume.js (children wear kinder ones).
//   When: the neighbours dress up on one day of each feast (DAYS: the last evening of the harvest, the night of 31 October,
//   the eve of the winter lights' end), from mid-morning until the small hours, and take them off by the next day. By the real
//   date in Madrid, the same for every player, so nothing travels: each game works it out alike. With a feast forced
//   (?fiesta=costume, or forceFestival in the console), all the time.
//   Who: each neighbour picks by character (WEARER): the surgeon a skeleton, the old barber a vampire, the shy one a sheet to
//   hide in; Ramiro is on duty and wears none. The family's children too, each always the same one for the same feast.
//   They are dressed and undressed while nobody is looking (out of SEEN m, hidden or in bed); at the start, at once.
//   What they say: of yours (remarks.js: each costume has its own lines; on an ordinary day, that it is not the day), and of
//   their own when you talk (lineOf).
// Contract: COSTUMES, dressingUp(ms), costumeOf(id, feast), Costumes (game.costumes): update, conditions(out), lineOf(id)
import { clothesFor, fullLook, dressed } from './looks.js';
import { madridMs } from './time.js';
import { festivalOn, festivalForced } from './festivals.js';
import { Profile } from './accounts.js';
import { tList } from './i18n.js';
import { nearX } from './world/planet.js';
import { PEOPLE } from './neighbors.js';

// The ids are in COSTUME_ITEMS of items.js (what they cost is in economy.js, how they are made in recipes.js)
export const COSTUMES = ['costume_ghost', 'costume_scarecrow', 'costume_witch', 'costume_vampire', 'costume_pirate', 'costume_skeleton', 'costume_animal', 'costume_pumpkin'];
// feast → the day it is worn (month, day), and what is worn then (the harvest's: of the fields; the winter's: the old masks
// of animals and straw that go round the houses)
export const DAYS = {
  harvest: { on: [9, 30], of: ['costume_scarecrow', 'costume_pumpkin', 'costume_animal'] },
  costume: { on: [10, 31], of: COSTUMES },
  lights: { on: [1, 5], of: ['costume_animal', 'costume_scarecrow', 'costume_ghost'] },
};
const FROM_H = 10, UNTIL_H = 5, HOUR = 3600e3;   // (Madrid's hours: from ten until five the next morning)
const SEEN = 30, TICK = 2, LINE = 0.45;          // m; s; how often they speak of their own costume in a talk that day
const WEARER = {
  rosa: ['costume_witch', '#2f2a3a'], lia: ['costume_ghost', '#e6e1d4'], bruno: ['costume_pumpkin', '#c8691e'], dani: ['costume_pirate', '#8c2c28'],
  anselmo: ['costume_scarecrow', '#8a5a3c'], eusebio: ['costume_vampire', '#5e1c22'], ines: ['costume_animal', '#a8592c'], marta: ['costume_witch', '#3a2c2c'],
  paco: ['costume_animal', '#6e665c'], octavio: ['costume_skeleton', '#e4dcc6'], tomasa: ['costume_pumpkin', '#b8741e'], nilo: ['costume_scarecrow', '#5e6a4a'],
};
// (the colours of the same few when another costume is worn than one's own)
const DYE = { costume_animal: ['#a8592c', '#6e665c', '#5a4030'], costume_scarecrow: ['#8a5a3c', '#5e6a4a', '#6a5a78'], costume_pumpkin: ['#c8691e', '#b8741e'] };
const KIDS = ['costume_ghost', 'costume_animal', 'costume_pumpkin', 'costume_pirate', 'costume_skeleton', 'costume_witch', 'costume_scarecrow', 'costume_vampire'];
const HIDDEN = new Set(['torn', 'underwear', 'barefoot', 'new_clothes']);   // (remarks.js: of the clothes under a costume)
const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };

// The feast everybody is dressed up for now (an id of festivals.js), or null
export function dressingUp(ms = madridMs()) {
  if (festivalForced()) return festivalOn(ms)?.id ?? null;
  // (the small hours belong to the evening before)
  const d = new Date(ms - UNTIL_H * HOUR), h = d.getUTCHours() + UNTIL_H;
  if (h < FROM_H) return null;
  for (const id in DAYS) if (DAYS[id].on[0] === d.getUTCMonth() + 1 && DAYS[id].on[1] === d.getUTCDate()) return id;
  return null;
}
// What neighbour id wears on that feast: { id, color }, or null (none for them)
export function costumeOf(id, feast) {
  const own = WEARER[id], of = DAYS[feast]?.of;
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
  // What a neighbour may say of how you are dressed up (REMARKS ids, remarks.js)
  conditions(out) {
    const id = this.game.inv?.equip?.costume?.id;
    if (!id || !COSTUMES.includes(id)) return;
    // (what it covers is not seen; the animal's mask goes with one's own clothes)
    if (id !== 'costume_animal') for (let i = out.length - 1; i >= 0; i--) if (HIDDEN.has(out[i])) out.splice(i, 1);
    out.push(this.day ? id : 'costume_late');
  }
  // A neighbour of their own costume, now and then, as you start to talk (neighbors.js greeting): a line, or null
  lineOf(id) {
    if (!this.day || Math.random() >= LINE) return null;
    // (npc.costume.<id>: of the one they chose for the night of costumes, or why they wear none)
    const N = this.game.neighbors, own = this.day === 'costume' || !WEARER[id];
    return PEOPLE[id] && tList(own ? `npc.costume.${id}` : 'npc.costume_day').length ? (own ? N.line(`npc.costume.${id}`) : N.line('npc.costume_day')) : null;
  }
}
