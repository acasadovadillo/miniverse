// Renting a house of yours out to somebody (ROADMAP «Alquilar a NPC»; ?alquilarnpc=0, opciones.js). For now, a house you bought in a
// hamlet (src/hamlethouses.js): its board, or one of the hamlet's people asking after it, offers to let it for a weekly rent that goes
// by its size and what is in it (a bed and a door it must have; a table, a chest and a stove or hearth raise it).
//   - Signed, a tenant (a worker passing through, made from the hamlet's id as its residents are: hamletfolk.js lookOf) moves in the
//     next day, if you are not inside then. From then on the house is theirs to live in: its door is locked for you, and nothing in it
//     is taken, taken apart or opened (game.js doorAction, chests; build.js lotNo). By day they are about by the door; at night, indoors.
//   - Every seven days the rent comes into your money, with a short notice. Something of it badly worn (wear.js): they complain, once
//     a week. No bed or no door any more: they leave at once.
//   - Ending the lease at the board gives them a week's notice; before they have moved in, it is undone there and then.
// Saved with the game (save.rentOut { list: [{ k (the hamlet's key, as hamletHouses'), rent, nm (the tenant's name), seed, from (the day
// they move in), paid (the day the week being paid started), end (the day they leave, or null), in (moved in), warned }] }). Local:
// the deeds of hamlet houses are each player's own, and so is who lives in them.
// A house you built yourself out in the country (not in the village, nor in a hamlet, nor on somebody else's plot: lots.js) is let
// the same way through a "To let" board (items.js to_let_sign, B › Outside) put up by its door: E on it is its board. The house is
// what is under your own roof behind that door (a flood over the roofed tiles, walls and all), and what is up on its upper floor
// counts too (world.upper). Its lease is keyed by the board's tile ('b<x>,<y>') and keeps the house's box (box: [x0, y0, x1, y1]);
// take the board down while it is let and the tenant has a week's notice. No tenant walks about there (they are a hamlet's).
import { Person } from './entities.js';
import { dxOf } from './world/planet.js';
import { parsePlaced, PIECES } from './pieces.js';
import { CHESTS } from './items.js';
import { lookOf, residentsOf } from './hamletfolk.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { reportFault } from './faults.js';
import { t, tList } from './i18n.js';
import { apagada } from './opciones.js';
import { inBounds } from './world/village.js';

export const RENT_OUT_ON = !apagada('alquilarnpc');
const PER_M2 = 0.7;                   // coins a week a square metre of house
const EXTRA = { table: 4, chest: 4, stove: 6 }, BED = 8;   // what each kind of furniture adds to the week (once each)
const WEEK = 7, NOTICE = 7;           // days between payments; days of notice when you end the lease
const BACK = 8;                       // weeks paid at most at once (a save left a long while)
const NEAR = 90;                      // tiles from the house within which the tenant is about
const MAX = 64;
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const num = Number.isFinite;
const inside = (o, tx, ty) => tx >= o.x0 && tx < o.x1 && ty >= o.y0 && ty < o.y1;
export const SIGN = 'to_let_sign';
const HOUSE_MAX = 400;                // roofed tiles at most of a house one built (a bigger roof is no house to let)
const SIDES4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const builtKey = (x, y) => `b${x},${y}`;

function readLease(v) {
  if (!isMap(v) || typeof v.k !== 'string' || !/^b?-?\d{1,7},-?\d{1,7}$/.test(v.k) || !num(v.rent) || !num(v.from) || !num(v.paid)) return null;
  const built = v.k[0] === 'b', box = built && Array.isArray(v.box) && v.box.length === 4 && v.box.every(num) ? v.box.map(Math.round) : null;
  if (built && (!box || box[2] <= box[0] || box[3] <= box[1] || (box[2] - box[0]) * (box[3] - box[1]) > HOUSE_MAX * 4)) return null;
  const L = { k: v.k, rent: Math.max(1, Math.round(v.rent)), nm: typeof v.nm === 'string' ? v.nm.slice(0, 40) : '', seed: num(v.seed) ? Math.abs(Math.round(v.seed)) % 1000 : 0, from: v.from, paid: v.paid, end: num(v.end) ? v.end : null, in: !!v.in, warned: num(v.warned) ? v.warned : -99, checked: -1, who: null };
  if (box) L.box = box;
  return L;
}

export class RentOut {
  constructor(game) { this.game = game; this.leases = new Map(); this.tick = 0; this.f = { bed: 0, table: 0, chest: 0, stove: 0, door: 0, worn: 0 }; }
  get on() { return RENT_OUT_ON && !!this.game.hamletHouses?.on; }
  reset(save) {
    this.leases.clear(); this.tick = 0;
    const s = isMap(save?.rentOut) ? save.rentOut : null;
    for (const v of Array.isArray(s?.list) ? s.list.slice(0, MAX) : []) { const r = readLease(v); if (r) this.leases.set(r.k, r); }
  }
  save(out) {
    if (!this.leases.size) return;
    out.rentOut = { list: [...this.leases.values()].map(({ who, checked, o, ...r }) => r) };
  }
  get day() { return this.game.days?.realDay ?? 0; }
  // The house of a lease: a hamlet's (hamlethouses.js owned; null with that switch off), or one you built (from its box)
  houseOf(L) {
    if (!L.box) return this.on ? this.game.hamletHouses.owned.get(L.k) : null;
    if (!L.o) { const [x0, y0, x1, y1] = L.box, [sx, sy] = L.k.slice(1).split(',').map(Number); L.o = { k: L.k, x0, y0, x1, y1, built: true, sign: [sx, sy] }; }
    return L.o;
  }
  // ---------- the house ----------
  // What is in a house of yours (an object reused: read it at once)
  furnish(o) {
    const w = this.game.world, f = this.f;
    f.bed = f.table = f.chest = f.stove = f.door = f.worn = 0;
    this.count(w, o, false);
    if (o.built && w.upper) this.count(w.upper, o, true);   // (and what is up on its upper floor: world/storey.js)
    return f;
  }
  count(w, o, up) {
    const f = this.f;
    for (let y = o.y0; y < o.y1; y++) for (let x = o.x0; x < o.x1; x++) {
      const v = up ? w.ownAt('placed', x, y) : w.at('placed', x, y);
      if (!v) continue;
      const id = parsePlaced(v)[0], kind = PIECES[id]?.kind;
      if (kind === 'door') { if (!up) f.door++; }   // (the way in is downstairs)
      else if (id.startsWith('cama')) f.bed++;
      else if (id.startsWith('mesa')) f.table++;
      else if (CHESTS[id]) f.chest++;
      else if (kind === 'hearth' || id === 'cocina') f.stove++;
      if (w.wearAt('placed', x, y) >= 2) f.worn++;
    }
  }
  rentOf(o, f = this.furnish(o)) {
    let n = (o.x1 - o.x0) * (o.y1 - o.y0) * PER_M2 + (f.bed ? BED : 0);
    for (const k in EXTRA) if (f[k]) n += EXTRA[k];
    return Math.max(10, Math.round(n));
  }
  // (build.js lotNo, game.js doors and chests) Is this tile of a house let to somebody now living in it?
  lockedAt(tile) {
    const g = this.game;
    if (!RENT_OUT_ON || !this.leases.size || g.scene !== g.world || !tile) return false;
    for (const L of this.leases.values()) { const o = L.in && this.houseOf(L); if (o && inside(o, tile[0], tile[1])) return true; }
    return false;
  }
  why() { return t('rentout.why'); }
  // ---------- the board ----------
  boardAction(o) {
    const L = this.leases.get(o.k);
    return { text: L ? t('rentout.action_let', { name: L.nm }) : t('rentout.action_yours'), run: () => { this.board(o).catch(e => reportFault(e, 'RentOut.board')); } };
  }
  async board(o, who = t('lots.sign')) {
    const g = this.game, H = g.hamletHouses, L = this.leases.get(o.k), day = this.day;
    if (L) {
      if (L.end !== null) { await hud.say(who, [t('rentout.leaving', { name: L.nm, d: Math.max(0, L.end - day) })]); return; }
      const pick = await hud.ask(who, t(L.in ? 'rentout.board_let' : 'rentout.board_coming', { name: L.nm, n: L.rent, d: Math.max(0, L.paid + WEEK - day) }), [t('rentout.end_yes'), t('npc.nilo.not_now')]);
      if (pick !== 0 || this.leases.get(o.k) !== L || L.end !== null) return;
      if (!L.in) { this.leases.delete(o.k); hud.toast(t('rentout.cancelled', { name: L.nm })); }
      else { L.end = day + NOTICE; hud.toast(t('rentout.notice', { name: L.nm })); }
      g.onSave?.();
      return;
    }
    const built = !!o.built, f = this.furnish(o), fit = f.bed > 0 && f.door > 0, rent = this.rentOf(o, f), sell = built ? 0 : Math.floor(o.pr * 0.7);
    const text = [t('rentout.board', { n: rent }), fit ? t('rentout.board_more') : t('rentout.need_bed')].join(' ');
    const sellOpt = built ? [] : [t('hhouse.sell_yes', { n: sell })];   // (a house you built is not sold back: it is nobody's to buy)
    const opts = fit ? [t('rentout.rent_yes', { n: rent }), ...sellOpt, t('npc.nilo.not_now')] : [...sellOpt, t('npc.nilo.not_now')];
    const pick = await hud.ask(who, text, opts), sellAt = built ? -2 : fit ? 1 : 0;
    if (pick === sellAt) { await H.offerSell(o); return; }
    if (!fit || pick !== 0 || this.leases.has(o.k) || (built ? this.taken(o) : H.owned.get(o.k) !== o)) return;
    const poi = built ? null : g.places?.poiOf(o.k), seed = (day * 7 + o.x0 + o.y0) % 1000;
    const nm = poi ? lookOf(poi.id, 7 + seed % 9, '', null).name : built ? lookOf(Math.abs(o.x0 * 7919 + o.y0 * 104729) % 1e6, 7 + seed % 9, '', null).name : '';
    const lease = { k: o.k, rent, nm, seed, from: day + 1, paid: day + 1, end: null, in: false, warned: -99, checked: -1, who: null };
    if (built) { lease.box = [o.x0, o.y0, o.x1, o.y1]; lease.o = o; }
    this.leases.set(o.k, lease);
    Audio.unlock?.();
    hud.toast(t('rentout.signed', { name: nm }), 'good');
    g.onSave?.();
  }
  // (hamlethouses.js folkTalk) Talking to somebody of a hamlet where a house is yours: the tenant, or one who would rent it
  async folkTalk(o, who) {
    if (!this.on) return;
    const L = this.leases.get(o.k);
    if (who.tenant) { const l = tList(this.furnish(o).worn ? 'rentout.tenant_complain' : 'rentout.tenant_happy'); if (l.length) await hud.say(who.name, [l[this.day % l.length]], { e: who }); return; }
    if (L || who.toldRent) return;
    who.toldRent = true;
    const f = this.furnish(o);
    if (!f.bed || !f.door) return;
    await hud.say(who.name, [t('rentout.folk_tell', { n: this.rentOf(o, f) })], { e: who });
    await this.board(o, who.name);
  }
  // ---------- the days ----------
  update(dt) {
    if (!this.leases.size || (this.tick -= dt) > 0) return;
    this.tick = 1;
    if (!RENT_OUT_ON) return;
    const day = this.day;
    for (const L of this.leases.values()) { try { this.step(L, day); } catch (e) { reportFault(e, 'RentOut.step'); } }
  }
  step(L, day) {
    if (!L.box && !this.on) return;   // (a hamlet's, with its switch off: kept as it was)
    const g = this.game, o = this.houseOf(L), p = g.player;
    if (!o) { this.leave(L, null); return; }   // (sold: the lease goes with it)
    if (day < L.from) return;
    const near = !!p && g.scene === g.world && Math.hypot(dxOf((o.x0 + o.x1) / 2, p.x), (o.y0 + o.y1) / 2 - p.y) < NEAR;
    // (a house you built: its board taken down ends the lease, with the week's notice; before they move in, at once. Looked at
    // only near, where its chunk is surely there)
    if (L.box && L.end === null && near && !this.signAt(o.sign[0], o.sign[1])) {
      if (!L.in) { this.leave(L, 'rentout.cancelled'); return; }
      L.end = day + NOTICE; hud.toast(t('rentout.sign_down', { name: L.nm })); g.onSave?.();
    }
    if (!L.in) {
      if (near && inside(o, Math.floor(p.x), Math.floor(p.y))) return;   // (not while you are inside)
      L.in = true; L.paid = Math.max(L.paid, day);
      this.shut(o); this.unwake(o);
      hud.toast(t(L.box ? 'rentout.moved_in_built' : 'rentout.moved_in', { name: L.nm }), 'good');
      g.onSave?.();
    }
    if (L.end !== null && day >= L.end) { this.leave(L, 'rentout.left'); return; }
    if (L.checked !== day) {
      L.checked = day;
      const f = this.furnish(o);
      if (!f.bed || !f.door) { this.leave(L, 'rentout.left_unfit'); return; }
      if (f.worn && day - L.warned >= WEEK) { L.warned = day; hud.toast(t('rentout.complain', { name: L.nm })); }
    }
    const weeks = Math.floor((day - L.paid) / WEEK);
    if (weeks > 0) {
      const n = L.rent * Math.min(weeks, BACK);
      L.paid += weeks * WEEK;
      g.addMoney(n); Audio.coin?.();
      hud.toast(t('rentout.paid', { name: L.nm, n }), 'good');
      g.onSave?.();
    }
    if (near && !L.box) this.about(L, o);
  }
  // You will not wake in a house somebody else lives in (hamlethouses.js wake; a spot by its bed: game.bed)
  unwake(o) {
    const H = this.game.hamletHouses, p = this.game.player;
    if (H && H.wake === o.k) H.wake = null;
    if (p?.spawn?.length === 4 && inside(o, p.spawn[2], p.spawn[3])) p.spawn = null;
  }
  // Shut the doors of the house (moving in)
  shut(o) {
    const w = this.game.world;
    for (let y = o.y0; y < o.y1; y++) for (let x = o.x0; x < o.x1; x++) {
      const v = w.at('placed', x, y);
      if (v && PIECES[parsePlaced(v)[0]]?.kind === 'door' && !w.doorClosed(x, y)) w.toggleDoor(x, y);
    }
  }
  // The tenant among the hamlet's people (hamletfolk.js moves and shows them as one of its residents)
  about(L, o) {
    const P = this.game.places, poi = P?.poiOf(L.k);
    if (!poi?.form) return;
    const list = residentsOf(P, poi);
    if (!list) return;
    if (!L.who) {
      const plan = P.planOf(poi), h = plan?.homes?.find(q => q.x === o.x0 && q.y === o.y0);
      if (!h) return;
      const d = h.door, alongY = d[1] < o.y0 || d[1] >= o.y1, s = alongY ? (d[1] < o.y0 ? -1 : 1) : (d[0] < o.x0 ? -1 : 1);
      const work = alongY ? [d[0] + 1.6, d[1] + s * 0.8] : [d[0] + s * 0.8, d[1] + 1.6], square = alongY ? [d[0] - 1.4, d[1] + s * 1.6] : [d[0] + s * 1.6, d[1] - 1.4];
      const q = lookOf(poi.id, 7 + L.seed % 9, plan.specialty, null);
      L.who = Object.assign(new Person({ x: d[0], y: d[1], look: q.look }), { name: L.nm || q.name, trade: plan.specialty, stops: { work, home: d, square, mid: null }, here: false, resident: true, tenant: true, place: poi.key, fid: `hf:${poi.key}:r`, at: null, path: [], hold: 0 });
    }
    if (!list.includes(L.who)) list.push(L.who);
  }
  leave(L, key) {
    this.leases.delete(L.k);
    const list = this.game.places?.folk?.get(L.k), i = L.who && list ? list.indexOf(L.who) : -1;
    if (i >= 0) list.splice(i, 1);
    if (key) hud.toast(t(key, { name: L.nm }));
    this.game.onSave?.();
  }
  // ---------- a house you built: its "To let" board (game.js placedAction) ----------
  signAt(x, y) { const v = this.game.world?.ownAt('placed', x, y); return !!v && parsePlaced(v)[0] === SIGN; }
  signAction(o, pick) {
    const [sx, sy] = o.tile, L = this.leases.get(builtKey(sx, sy));
    return { text: L ? t('rentout.action_let', { name: L.nm }) : t('rentout.action_sign'), run: () => { this.signBoard(sx, sy).catch(e => reportFault(e, 'RentOut.sign')); }, alt: L ? null : pick };
  }
  async signBoard(sx, sy) {
    const who = t('item.to_let_sign'), L = this.leases.get(builtKey(sx, sy));
    if (L) { await this.board(this.houseOf(L), who); return; }
    const o = this.builtAt(sx, sy);
    if (o.no) { await hud.say(who, [o.no]); return; }
    await this.board(o, who);
  }
  // Does another lease of a house you built take in some of this one?
  taken(o) {
    for (const L of this.leases.values()) if (L.box && L.k !== o.k && L.box[0] < o.x1 && o.x0 < L.box[2] && L.box[1] < o.y1 && o.y0 < L.box[3]) return true;
    return false;
  }
  // The house a board at (sx, sy) stands at the door of: { k, x0, y0, x1, y1 (its roofed tiles and a tile round them, for its walls),
  // built, sign }, or { no: why not }
  builtAt(sx, sy) {
    const g = this.game, w = g.world, no = k => ({ no: t(k) });
    if (!w || g.scene !== w) return no('rentout.sign_nohouse');
    if (inBounds(sx + 0.5, sy + 0.5)) return no('rentout.sign_village');
    if (g.places?.inAldea?.(sx + 0.5, sy + 0.5, 6)) return no('rentout.sign_hamlet');
    const lot = g.lots?.why?.(sx, sy);
    if (lot) return { no: lot };
    // (its door: beside the board, one you built; and the roofed tile behind it, yours too)
    let start = null;
    for (let dy = -1; dy <= 1 && !start; dy++) for (let dx = -1; dx <= 1 && !start; dx++) {
      const x = sx + dx, y = sy + dy, v = w.ownAt('placed', x, y);
      if (!v || PIECES[parsePlaced(v)[0]]?.kind !== 'door') continue;
      for (const [a, b] of SIDES4) if (w.ownAt('roof', x + a, y + b) && (x + a !== sx || y + b !== sy)) { start = [x + a, y + b]; break; }
    }
    if (!start) return no('rentout.sign_nodoor');
    // (the house: the roofed tiles that touch, yours all of them)
    const seen = new Set([`${start[0]},${start[1]}`]), todo = [start[0], start[1]];
    let x0 = start[0], y0 = start[1], x1 = x0, y1 = y0;
    for (let i = 0; i < todo.length; i += 2) {
      const x = todo[i], y = todo[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const [a, b] of SIDES4) {
        const nx = x + a, ny = y + b, k = `${nx},${ny}`;
        if (seen.has(k) || !w.ownAt('roof', nx, ny)) continue;
        seen.add(k); todo.push(nx, ny);
        if (seen.size > HOUSE_MAX) return no('rentout.sign_big');
      }
    }
    const o = { k: builtKey(sx, sy), x0: x0 - 1, y0: y0 - 1, x1: x1 + 2, y1: y1 + 2, built: true, sign: [sx, sy] };
    if (this.taken(o)) return no('rentout.sign_taken');
    return o;
  }
  // (the console, the tests) The leases
  list() { return [...this.leases.values()].map(({ who, o, ...r }) => r); }
}
