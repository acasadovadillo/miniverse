// Who is dead, and until which day (the user, 2026-12-02: «que puedas matar a puñetazos a alguien, cualquier personaje del
// juego»). Fists can kill any grown character (brawl.js: knocked out at fight health 0, then LETHAL more blows on the ground).
// A player dies and comes back by the game's own rules (combat.js die). Everybody else is written here, the world's record:
//   v[key] = the day (days.realDay) they are back
// key: a neighbour's id (PEOPLE: Nilo and Ramiro too), who is gone DEAD_DAYS days, as Rockstar does with the named people of
// Red Dead Redemption 2; 'tv:<slot>' a traveller of the roads (travellers.js), 'hf:<place>:<i>' somebody of a hamlet, a
// lighthouse or the fold (hamletfolk.js; 'hf:<place>:t' the hamlet's trader, explore.js), 'wk:<site>:<i>' a hired hand of
// the crew (works.js): until their next day. The strangers of an encounter (encounters.js) are nobody's record: they die
// with their encounter.
//
// While somebody is in it they are gone from everywhere: not drawn, not in their routine, their shop shut, nobody home, no
// talk (neighbors.js buries them; Nilo, who is not one of the walking neighbours, is hidden here); Ramiro dead, no constable
// and no chases (law.js). The body lies where it fell BODY_S, or until whoever killed them is BODY_FAR away (brawl.js holds
// it meanwhile). Back, they remember it: the friendship of whoever killed them at nothing and a cold line of their own
// (neighbors.js greeting; each player's, in their save).
//
// The same in every game of a shared world: SHARED 'deaths' and its blob (livesync.js), written only by whoever runs the world;
// a guest asks ('dead', as a crime is said: law.js) and holds them as dead meanwhile (pend). Alone, it goes in the save. A save
// or a game from before, without it: nobody is dead.
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { distOf } from './world/planet.js';

export const DEAD_DAYS = 3;                // days a neighbour is gone
export const STRANGER_DAYS = 1;            // a hamlet's resident, a hired hand: back the next day
export const TRAVELLER_DAYS = 2;           // a traveller's slot is one day's walk (its id has the day): kept past its midnight
export const BODY_S = 60, BODY_FAR = 40;   // s the body lies where it fell; m: whoever killed them this far, it is gone
const PEND_S = 20;                         // s a death is held here before the world's record says so
const ASK_GAP = 0.9, ASK_R = 24, KEPT = 120;
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const r2 = v => Math.round(v * 100) / 100;
// (a traveller's key has its road's id, 'a>b': never shown, so only what could not be a key is left out)
const validKey = k => typeof k === 'string' && k.length > 0 && k.length <= 160 && !/[\u0000-\u001f]/.test(k) && k !== '__proto__';
// How long that one is gone: a neighbour always DEAD_DAYS, whatever is asked
export const daysFor = (key, n = STRANGER_DAYS) => (own(PEOPLE, key) ? DEAD_DAYS : Math.max(1, Math.min(TRAVELLER_DAYS, Math.round(Number.isFinite(n) ? n : STRANGER_DAYS))));
// A record from outside (a save, the network), whole and within its limits: nobody is dead longer than DEAD_DAYS from today
export function cleanDeaths(v, today) {
  const out = {};
  for (const [k, d] of Object.entries(isMap(v) ? v : {}).slice(-KEPT)) if (validKey(k) && Number.isFinite(d) && d > today) out[k] = Math.min(Math.round(d), today + (own(PEOPLE, k) ? DEAD_DAYS : TRAVELLER_DAYS));
  return out;
}

export class Deaths {
  constructor(game) { this.game = game; this.v = {}; this.pend = new Map(); this.asked = new Map(); this.day = 0; this.secT = 0; }
  get today() { return this.game.days?.realDay ?? 0; }
  decides() { const L = this.game.live; return !L?.joined || L.role === 'host'; }
  reset(save) { this.pend.clear(); this.asked.clear(); this.secT = 0; this.day = this.today; this.v = cleanDeaths(save?.deaths, this.day); }
  save(out) { out.deaths = this.v; }
  // (livesync.js: the world's record, as whoever runs it has it)
  share(v) { this.day = this.today; this.v = cleanDeaths(v, this.day); }
  // Is that one dead now?
  gone(key) { const d = this.v[key]; return (d !== undefined && own(this.v, key) && this.day < d) || (this.pend.size > 0 && (this.pend.get(key) ?? -1) > this.game.time); }
  any() { for (const k in this.v) return true; return this.pend.size > 0; }
  // Another game says they died (brawl.js 'bw' npc): held as dead here until the world's record comes
  expect(key) { if (validKey(key)) this.pend.set(key, this.game.time + PEND_S); }
  // Somebody died here, at e: written if this game runs the world; if not, asked of whoever does
  kill(key, e, days = STRANGER_DAYS) {
    const g = this.game, L = g.live;
    if (!validKey(key)) return;
    this.expect(key);
    if (this.decides()) this.set(key, days);
    else if (L?.hostConn !== null && L?.hostConn !== undefined) L.net?.send({ t: 'dead', id: key, x: r2(e?.x ?? 0), y: r2(e?.y ?? 0), n: days }, L.hostConn);
  }
  set(key, days) {
    this.day = this.today;
    this.v[key] = this.day + daysFor(key, days);
    const keys = Object.keys(this.v);
    for (const k of keys.slice(0, Math.max(0, keys.length - KEPT))) delete this.v[k];
    this.game.onSave?.();
  }
  // (whoever runs the world; live.js 'dead') A guest says somebody died by them: only near where they are, one a second
  heard(peer, m) {
    const g = this.game, id = peer?.id;
    if (!this.decides() || typeof id !== 'string' || !id || !validKey(m.id) || ![m.x, m.y].every(Number.isFinite)) return false;
    if (peer.at && distOf(peer.at[0], peer.at[1], m.x, m.y) > ASK_R) return false;
    if (g.time - (this.asked.get(id) ?? -Infinity) < ASK_GAP) return false;
    this.asked.set(id, g.time);
    this.set(m.id, m.n);
    return true;
  }
  // (an op, or a test) Back at once
  revive(key) { this.pend.delete(key); if (own(this.v, key) && this.decides()) { delete this.v[key]; this.game.onSave?.(); } }
  update(dt) {
    const g = this.game, w = g.world;
    if ((this.secT -= dt) <= 0) {
      this.secT = 1;
      this.day = this.today;
      for (const [k, until] of this.pend) if (until <= g.time) this.pend.delete(k);
      // (whoever runs the world: those whose day has come are out of the record)
      if (this.decides()) { let n = 0; for (const k of Object.keys(this.v)) if (!(this.v[k] > this.day)) { delete this.v[k]; n++; } if (n) g.onSave?.(); }
    }
    // Nilo, always at his place in the square: there or not (his body lying: brawl.js holds it)
    const nilo = w?.nilo;
    if (!nilo) return;
    const gone = this.gone('nilo'), held = !!g.brawl?.holds('nilo'), off = gone && !held;
    if (!gone && !held && nilo.dead) { nilo.dead = false; nilo.down = null; }   // (back, or never written by whoever runs the world: as he was)
    if (off === !!nilo.hidden) return;
    nilo.hidden = off;
    if (off) { nilo.down = null; nilo.fight = false; w.entities = (w.entities || []).filter(e => e !== nilo); }
    else if (!w.entities?.includes(nilo)) w.entities = [nilo, ...(w.entities || [])];
  }
}
