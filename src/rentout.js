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
// take the board down while it is let and the tenant has a week's notice.
// Playing together each roof is noted as whose it is (scenes.js roofNote): one of somebody else's (not your couple's) is not let.
// So are its walls and doors (wallNote): with more than half of them somebody else's, it is not let either (those with no note,
// from before or built alone, count as yours).
// Its tenant is somebody you see (a Person, never saved, made again the same from the lease: only within TENANT_R of you, one a
// lease): in the evening and at night at home, by the bed or the table; by day out, at the nearest road (or towards the village,
// or a few steps out of the door). E on them, a word; a knock at the door, an answer (in, in the evening: they open and ask you
// in). The other players see them too (v, shared as 'tenants', livesync.js): each game tells whoever runs the world who lives in
// its houses ('let'), and everybody draws them from that, at the same spots by the same clock (others).
// With an upper floor and a stairs they can walk up (world/upway.js), some half hours of the evening up there, and the night if
// the bed is there. In a let house uninvited, while they are in, you are trespassing (reputation.js houseAt: the tenant's home
// while let).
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
import { Profile } from './accounts.js';
import { areCouple } from './social.js';
import { inBounds, CENTER as VILLAGE } from './world/village.js';
import { upstairsOf } from './world/upway.js';
import { storeysOf } from './world/storey.js';
import { UPSTAIRS } from './routines.js';

export const RENT_OUT_ON = !apagada('alquilarnpc');
const PER_M2 = 120;                   // cents a week a square metre of house
const EXTRA = { table: 300, chest: 200, stove: 500 }, BED = 800;   // what each kind of furniture adds to the week (once each)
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
const TENANT_R = 60, TALK_R = 1.6;  // tiles: a built house's tenant is about within this of you; and talked to within this
const HOME_H = [19, 8];               // hours: at home from the evening to the morning
const T_WALK = 1.2;                   // m/s
const SPOT_S = 4;                     // seconds between looks at whether a let house you built changed (its tenant's spots)
const ROAD_R = 14;                    // tiles round the door the nearest road is looked for in
const DOOR_OPEN = 1.2, DOOR_SHUT = 0.8, DOOR_HEAR = 14;   // tiles from the door: opened coming to it, shut once through; heard within

const me = () => Profile.id || 'me';
const OWNERS = 200, TELL_S = 5;       // players whose tenants are kept at most; seconds between two tells of the same

function readLease(v) {
  if (!isMap(v) || typeof v.k !== 'string' || !/^b?-?\d{1,7},-?\d{1,7}$/.test(v.k) || !num(v.rent) || !num(v.from) || !num(v.paid)) return null;
  const built = v.k[0] === 'b', box = built && Array.isArray(v.box) && v.box.length === 4 && v.box.every(num) ? v.box.map(Math.round) : null;
  if (built && (!box || box[2] <= box[0] || box[3] <= box[1] || (box[2] - box[0]) * (box[3] - box[1]) > HOUSE_MAX * 4)) return null;
  const L = { k: v.k, rent: Math.max(1, Math.round(v.rent)), nm: typeof v.nm === 'string' ? v.nm.slice(0, 40) : '', seed: num(v.seed) ? Math.abs(Math.round(v.seed)) % 1000 : 0, from: v.from, paid: v.paid, end: num(v.end) ? v.end : null, in: !!v.in, warned: num(v.warned) ? v.warned : -99, checked: -1, who: null };
  if (box) L.box = box;
  return L;
}

// A tenant as the others are told of them ({ k, nm, seed, box: the house }), checked; or null
function readTenant(v) {
  if (!isMap(v) || typeof v.k !== 'string' || !/^b?-?\d{1,7},-?\d{1,7}$/.test(v.k) || !Array.isArray(v.box) || v.box.length !== 4 || !v.box.every(Number.isInteger)) return null;
  const [x0, y0, x1, y1] = v.box;
  if (x1 <= x0 || y1 <= y0 || (x1 - x0) * (y1 - y0) > HOUSE_MAX * 4) return null;
  return { k: v.k, nm: typeof v.nm === 'string' ? v.nm.slice(0, 40) : '', seed: num(v.seed) ? Math.abs(Math.round(v.seed)) % 1000 : 0, box: [x0, y0, x1, y1] };
}
const readTenants = l => (Array.isArray(l) ? l.slice(0, MAX).map(readTenant).filter(Boolean) : []);

export class RentOut {
  constructor(game) { this.game = game; this.leases = new Map(); this.tick = 0; this.f = { bed: 0, table: 0, chest: 0, stove: 0, door: 0, worn: 0 }; this.shown = []; this.knocked = null; this.dt = [0, 0]; this.v = {}; this.others = new Map(); this.toldAt = -1e9; }
  get on() { return RENT_OUT_ON && !!this.game.hamletHouses?.on; }
  reset(save) {
    this.leases.clear(); this.tick = 0; this.shown.length = 0; this.knocked = null;
    this.others.clear(); this.toldAt = -1e9; this.v = {};
    if (isMap(save?.tenants)) for (const id of Object.keys(save.tenants).slice(0, OWNERS)) { const l = readTenants(save.tenants[id]); if (l.length) this.v[id] = l; }
    this.meet();
    const w = this.game.world;
    if (w) w.roofer = () => (this.game.live?.joined ? me() : null);
    const s = isMap(save?.rentOut) ? save.rentOut : null;
    for (const v of Array.isArray(s?.list) ? s.list.slice(0, MAX) : []) { const r = readLease(v); if (r) this.leases.set(r.k, r); }
  }
  save(out) {
    if (Object.keys(this.v).length) out.tenants = this.v;
    if (!this.leases.size) return;
    out.rentOut = { list: [...this.leases.values()].map(({ who, checked, o, sp, sig, sigAt, shutWait, intr, inv, ...r }) => r) };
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
    if (o.built && w.upper) for (let n = 1; n <= storeysOf(w, o); n++) this.count(w.storey(n), o, true);   // (and what is up on its upper floors: world/storey.js)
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
    return Math.max(2000, Math.round(n / 100) * 100);
  }
  // (build.js lotNo, game.js doors and chests) Is this tile of a house let to somebody now living in it?
  lockedAt(tile) {
    const g = this.game;
    if (!RENT_OUT_ON || !this.leases.size || g.scene !== g.world || !tile) return false;
    return !!this.leaseAt(tile[0], tile[1]);
  }
  // The lease of a house somebody lives in now, this tile in it (or null)
  leaseAt(tx, ty) {
    for (const L of this.leases.values()) { const o = L.in && this.houseOf(L); if (o && inside(o, tx, ty)) return L; }
    return null;
  }
  // (reputation.js houseAt) A let house is its tenant's home while they live in it: 'tenant', or null
  homeAt(tx, ty) {
    const g = this.game;
    return RENT_OUT_ON && this.leases.size && g.scene === g.world && this.leaseAt(tx, ty) ? 'tenant' : null;
  }
  // Is the tenant of this lease at home now (a built house's: indoors at their hours; a hamlet's: not out among its people)?
  tenantIn(L) { return L.box ? (L.who?.at ? L.who.at !== 'out' : this.homeHour()) : !!L.who && !L.who.here; }
  // Indoors, up there now? At night where the bed is; in the evening, one half hour in three (the same in every game)
  upNow(L) {
    const U = L.sp?.up;
    if (!U) return false;
    const D = this.game.days, h = D?.hour ?? 12;
    return h >= 22.5 || h < HOME_H[1] ? U.bed : (Math.floor(h * 2) + L.seed + (D?.realDay ?? 0)) % 3 === 0;
  }
  homeHour() { const h = this.game.days?.hour ?? 12; return h >= HOME_H[0] || h < HOME_H[1]; }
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
    if (this.shown.length) this.walk(dt);
    if ((this.tick -= dt) > 0) return;
    this.tick = 1;
    if (!RENT_OUT_ON) return;
    if (this.game.live?.joined) { try { this.tell(); } catch (e) { reportFault(e, 'RentOut.tell'); } }
    if (this.others.size) this.stepOthers();
    const day = this.day;
    for (const L of this.leases.values()) { try { this.step(L, day); } catch (e) { reportFault(e, 'RentOut.step'); } }
  }
  // ---------- playing together: the tenants of the others' houses ----------
  // Once a second: who lives in your houses, told to whoever runs the world when it is not what everybody has (a host from
  // before takes no notice: it is said again now and then, no more)
  tell() {
    const g = this.game, L = g.live, had = this.v[me()];
    if (!this.leases.size && !had) return;
    const l = [];
    for (const q of this.leases.values()) { const o = q.in && this.houseOf(q); if (o) l.push({ k: q.k, nm: q.nm, seed: q.seed, box: [o.x0, o.y0, o.x1, o.y1] }); }
    if (JSON.stringify(l) === JSON.stringify(had || [])) return;
    if (!L.guest) this.put(me(), l);
    else if (L.hostConn !== null && g.time - this.toldAt > TELL_S) { this.toldAt = g.time; L.net?.send({ t: 'let', l }, L.hostConn); }
  }
  // (whoever runs the world) What a guest says of their own houses
  heard(peer, m) { if (typeof peer?.id === 'string' && peer.id) this.put(peer.id, readTenants(m.l)); }
  put(id, l) {
    if (l.length) { if (!Object.hasOwn(this.v, id) && Object.keys(this.v).length >= OWNERS) return; this.v[id] = l; } else delete this.v[id];
    this.meet();
  }
  // (a guest) As whoever runs the world has it
  share(v) { this.v = isMap(v) ? v : {}; this.meet(); }
  // The others' tenants, made again from v: those that go on are the same people
  meet() {
    const now = new Map(), mine = me();
    for (const id of Object.keys(this.v)) {
      if (id === mine) continue;
      for (const q of readTenants(this.v[id])) {
        const key = `${id}|${q.k}`, sig = JSON.stringify(q), was = this.others.get(key);
        if (was?.same === sig) { now.set(key, was); continue; }
        const [x0, y0, x1, y1] = q.box, built = q.k[0] === 'b', o = { k: q.k, x0, y0, x1, y1 };
        if (built) Object.assign(o, { built: true, sign: q.k.slice(1).split(',').map(Number) });
        now.set(key, { ...q, o, who: null, owner: id, same: sig, built });
      }
    }
    for (const [key, F] of this.others) if (now.get(key) !== F) this.part(F);
    this.others = now;
  }
  // One of them no longer about
  part(F) {
    const T = F.who;
    if (!T) return;
    const i = this.shown.indexOf(T), list = this.game.places?.folk?.get(F.k), j = list ? list.indexOf(T) : -1;
    if (i >= 0) this.shown.splice(i, 1);
    if (j >= 0) list.splice(j, 1);
    if (T.opened) this.shutBehind(T, true);
    F.who = null;
  }
  stepOthers() {
    const g = this.game, p = g.player;
    for (const F of this.others.values()) {
      try {
        if (F.built) this.tend(F, F.o, this.day);
        else if (!this.leases.has(F.k) && p && g.scene === g.world && Math.hypot(dxOf((F.o.x0 + F.o.x1) / 2, p.x), (F.o.y0 + F.o.y1) / 2 - p.y) < NEAR) this.about(F, F.o);
      } catch (e) { reportFault(e, 'RentOut.others'); }
    }
  }
  // Is it this game that opens and shuts the door for another's tenant? One only: their landlord's, if near enough to have
  // them about; if not, of those near, the first by id
  minds(F) {
    const g = this.game, o = F.o, mine = me(), cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2;
    if (!g.live?.joined) return true;
    for (const q of g.live.peers.values()) {
      if (!q.playing || q.server || q.sc !== 'world' || !q.entity || Math.hypot(dxOf(cx, q.entity.x), cy - q.entity.y) >= TENANT_R) continue;
      if (q.id === F.owner || q.id < mine) return false;
    }
    return true;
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
      L.shutWait = !this.shut(o); this.unwake(o);
      hud.toast(t(L.box ? 'rentout.moved_in_built' : 'rentout.moved_in', { name: L.nm }), 'good');
      g.onSave?.();
    }
    if (L.end !== null && day >= L.end) { this.leave(L, 'rentout.left'); return; }
    // (a door they could not shut, you in its doorway: shut once you are out of it; not once they asked you in, nor while they
    // are going through it themselves)
    if (L.shutWait && (L.inv === day || (!L.who?.opened && this.shut(o)))) L.shutWait = false;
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
    if (L.box) this.tend(L, o, day);
  }
  // You will not wake in a house somebody else lives in (hamlethouses.js wake; a spot by its bed: game.bed)
  unwake(o) {
    const H = this.game.hamletHouses, p = this.game.player;
    if (H && H.wake === o.k) H.wake = null;
    if (p?.spawn?.length === 4 && inside(o, p.spawn[2], p.spawn[3])) p.spawn = null;
  }
  // Shut the doors of the house (moving in; going out): never one you stand in the doorway of (game.js doorBlocked, as your own
  // door toggle). False if one was left open so (step shuts it once you are out of the way)
  shut(o) {
    const w = this.game.world, k = this.dt;
    let all = true;
    for (let y = o.y0; y < o.y1; y++) for (let x = o.x0; x < o.x1; x++) {
      const v = w.at('placed', x, y);
      if (!v || PIECES[parsePlaced(v)[0]]?.kind !== 'door' || w.doorClosed(x, y)) continue;
      k[0] = x; k[1] = y;
      if (this.game.doorBlocked?.(k)) all = false; else w.toggleDoor(x, y);
    }
    return all;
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
  // ---------- the tenant of a house you built ----------
  // Once a second: shown within TENANT_R of you (made the first time, from the lease: the same look and name always), where
  // their hour has them; far from you, there at once, near, walking (walk). Uninvited in their house while they are in: trespass
  tend(L, o, day) {
    const g = this.game, p = g.player, i = this.shown.indexOf(L.who);
    const close = !!p && g.scene === g.world && Math.hypot(dxOf((o.x0 + o.x1) / 2, p.x), (o.y0 + o.y1) / 2 - p.y) < TENANT_R;
    if (!close) { if (i >= 0) this.shown.splice(i, 1); if (L.who) this.shutBehind(L.who, true); return; }
    if (!L.sp || !(Math.abs(g.time - L.sigAt) < SPOT_S)) this.respot(L, o);   // (every SPOT_S s; a new game's clock: looked at again)
    if (!L.sp) return;
    const S = L.sp;
    if (!L.who) {
      const q = lookOf(Math.abs(o.x0 * 7919 + o.y0 * 104729) % 1e6, 7 + L.seed % 9, '', null);   // (as its name was made: board)
      L.who = Object.assign(new Person({ x: S.home[0], y: S.home[1], look: q.look }), { name: L.nm || q.name, tenant: true, at: null, path: [], talking: false });
    }
    const T = L.who, want = this.homeHour() ? (this.upNow(L) ? 'up' : 'home') : 'out', to = S[want];
    if (i < 0) this.shown.push(T);
    T.dw = S.door; T.dk = S.dk; T.minds = !L.owner || this.minds(L);
    if (T.at === null || Math.hypot(dxOf(T.x, p.x), T.y - p.y) > 30) { if (T.at !== want) { T.x = to[0]; T.y = to[1]; T.z = T.floor = to[2] || 0; T.vx = T.vy = 0; T.path.length = 0; T.climb = false; this.shutBehind(T, true); } }
    else if (T.at !== want) {
      if (T.path.length && (T.climb || want === 'up')) return;   // (on their way up or down, or coming in: there first)
      T.path.length = 0; T.climb = T.at === 'up' || want === 'up';
      if (T.at === 'up') T.path.push(...S.up.back); else if (T.at === 'out') T.path.push(S.door, S.home);
      if (want === 'up') T.path.push(...S.up.pts); else if (want === 'out') T.path.push(S.door, S.out);
    }
    if (T.at !== 'out' && T.at !== null && want === 'out' && T.minds && !this.shut(o)) L.shutWait = true;   // (going out for the day, they shut the door after them)
    T.at = want;
    if (L.owner) return;   // (another player's tenant: only seen)
    const px = Math.floor(p.x), py = Math.floor(p.y);   // (under its roof: the doorstep is no trespass)
    if (want !== 'out' && !T.path.length && L.inv !== day && L.intr !== day && inside(o, px, py) && g.world.ownAt('roof', px, py)) {
      L.intr = day;
      g.gather?.float(t('rentout.tenant_intrude', { name: T.name }), '#ffb0a0');
      g.rep?.change(-3, 'trespass');
    }
  }
  // Their spots, made again when the house changed (furniture placed or taken, a door moved, a roof): looked at every SPOT_S
  // seconds, by a sum of what is in it. Those walking keep on, to the new spots; one standing at an old spot walks to its new one
  respot(L, o) {
    L.sigAt = this.game.time;
    const h = this.sigOf(o);
    if (L.sp && L.sig === h) return;
    const old = L.sp, S = this.spotsOf(o);
    L.sig = h; L.sp = S;
    const T = L.who;
    if (!old || !T) return;
    if (!S) { const i = this.shown.indexOf(T); if (i >= 0) this.shown.splice(i, 1); this.shutBehind(T, true); T.at = null; T.path.length = 0; return; }   // (no door now: not about)
    // (up there, or on the stairs, and the house changed: down by the bed or the table, till they are next looked at)
    if (T.at === 'up' || T.climb) { T.climb = false; T.path.length = 0; T.at = 'home'; T.x = S.home[0]; T.y = S.home[1]; T.z = T.floor = 0; T.vx = T.vy = 0; }
    if (old.dk[0] !== S.dk[0] || old.dk[1] !== S.dk[1]) { this.shutBehind(T, true); if (T.opened) L.shutWait = true; T.opened = false; }
    T.dw = S.door; T.dk = S.dk;
    for (let i = 0; i < T.path.length; i++) { const q = T.path[i]; T.path[i] = q === old.door ? S.door : q === old.home ? S.home : q === old.out ? S.out : q; }
    const was = T.at && old[T.at], now = T.at && S[T.at];
    if (!T.path.length && was && (was[0] !== now[0] || was[1] !== now[1])) T.path.push(now);
  }
  sigOf(o) {
    const w = this.game.world, sx = o.sign[0], sy = o.sign[1];
    const n = o.built && w.upper ? storeysOf(w, o) : 1;
    let h = 0;
    const add = (v, x, y) => { h = (h * 31 + x * 73 + y * 151) | 0; for (let i = 0; i < v.length; i++) h = (h * 31 + v.charCodeAt(i)) | 0; };
    for (let y = o.y0; y < o.y1; y++) for (let x = o.x0; x < o.x1; x++) {
      const v = w.at('placed', x, y);
      if (v) add(v, x, y);
      const r = w.ownAt('roof', x, y);
      if (r) h = (h * 31 + r.charCodeAt(0)) | 0;   // (an upper floor is not a roof)
      for (let i = 1; i <= n; i++) { const u = w.storey?.(i).ownAt('placed', x, y); if (u) add(u, x, y); }
    }
    for (let y = sy - 1; y <= sy + 1; y++) for (let x = sx - 1; x <= sx + 1; x++) { const v = w.ownAt('placed', x, y); if (v) add(v, x, y); }
    return h;
  }
  // Where they are at each hour: home (by the bed, or the table, indoors), door (the doorway), out (the nearest road; or a few
  // tiles towards the village; or out of the door). Tile centres; null without a door
  spotsOf(o) {
    const w = this.game.world, [sx, sy] = o.sign, roads = w.gen?.roads;
    let door = null, step = null;
    for (let dy = -1; dy <= 1 && !door; dy++) for (let dx = -1; dx <= 1 && !door; dx++) {
      const x = sx + dx, y = sy + dy, v = w.ownAt('placed', x, y);
      if (!v || PIECES[parsePlaced(v)[0]]?.kind !== 'door') continue;
      for (const [a, b] of SIDES4) if (w.ownAt('roof', x + a, y + b)) { door = [x, y]; step = [a, b]; break; }
    }
    if (!door) return null;
    const free = (x, y) => !!w.ownAt('roof', x, y) && !w.at('placed', x, y);
    let home = [door[0] + step[0], door[1] + step[1]];
    for (const pick of ['cama', 'mesa']) {
      let got = null;
      for (let y = o.y0; y < o.y1 && !got; y++) for (let x = o.x0; x < o.x1 && !got; x++) {
        const v = w.at('placed', x, y);
        if (!v || !parsePlaced(v)[0].startsWith(pick)) continue;
        for (const [a, b] of SIDES4) if (free(x + a, y + b)) { got = [x + a, y + b]; break; }
      }
      if (got) { home = got; break; }
    }
    // (out: land one can stand on: no water, nothing solid, under no roof (another house, or this one); else the doorstep)
    const landAt = (cx, cy) => {
      const x = Math.floor(cx), y = Math.floor(cy);
      if (inside(o, x, y) || w.roofAt(x, y) || w.water(cx, cy) || w.blocked?.(cx, cy)) return false;
      return !w.collidersNear(cx, cy).some(q => !q.dig && (q.r !== undefined ? Math.hypot(q.x - cx, q.y - cy) < q.r + 0.2 : !q.rx && cx > q.x0 - 0.15 && cx < q.x1 + 0.15 && cy > q.y0 - 0.15 && cy < q.y1 + 0.15));
    };
    const land = (x, y) => landAt(x + 0.5, y + 0.5);
    let out = null, best = Infinity;
    for (let y = door[1] - ROAD_R; y <= door[1] + ROAD_R; y++) for (let x = door[0] - ROAD_R; x <= door[0] + ROAD_R; x++) {
      const d = Math.hypot(x - door[0], y - door[1]);
      if (d < best && !inside(o, x, y) && roads?.onRoad(x, y) && land(x, y)) { best = d; out = [x, y]; }
    }
    if (!out) {
      const vx = dxOf(VILLAGE.x, door[0]), vy = VILLAGE.y - door[1], vd = Math.hypot(vx, vy);
      out = vd < 120 && vd > 8 ? [Math.round(door[0] + vx / vd * 8), Math.round(door[1] + vy / vd * 8)] : [door[0] - step[0] * 4, door[1] - step[1] * 4];
      if (!land(out[0], out[1])) out = [door[0] - step[0], door[1] - step[1]];
    }
    // (they walk to it straight from the door: every half tile of the way, past the door's own tile, must be land too; else
    // they stop at the last good point before what is in the way, or on the doorstep)
    const step0 = [door[0] - step[0], door[1] - step[1]];
    if (out[0] !== step0[0] || out[1] !== step0[1]) {
      const ax = door[0] + 0.5, ay = door[1] + 0.5, ex = out[0] - door[0], ey = out[1] - door[1], len = Math.hypot(ex, ey);
      let last = null;
      for (let k = 1; k * 0.5 < len; k++) {
        const f = k * 0.5 / len, px = ax + ex * f, py = ay + ey * f;
        if (k * 0.5 < 0.9 || (Math.floor(px) === door[0] && Math.floor(py) === door[1])) continue;   // (the door and its frame)
        if (!landAt(px, py)) { out = last || step0; break; }
        last = [px - 0.5, py - 0.5];   // (c below adds the half back)
      }
    }
    const c = q => [q[0] + 0.5, q[1] + 0.5];
    const S = { home: c(home), door: c(door), out: c(out), dk: door, up: null };
    if (UPSTAIRS) try { S.up = this.upOf(o, S.home); } catch (e) { reportFault(e, 'RentOut.up'); }
    return S;
  }
  // Their place on the upper floor, if there is one and a way up to it: [x, y, height] with bed (it is by a bed), pts (the way
  // from home) and back (the way down)
  upOf(o, home) {
    const q = upstairsOf(this.game.world, o, home)?.[0];
    return q ? Object.assign([q.x, q.y, q.pts[q.pts.length - 1][2]], { bed: q.bed, pts: q.pts, back: [...q.pts.slice(0, -1).reverse(), home] }) : null;
  }
  // Each frame: those shown walk their way (no allocation: their path is two points made once)
  walk(dt) {
    const p = this.game.player, step = T_WALK * dt;
    for (const T of this.shown) {
      if (T.dk && (T.opened || T.path.length)) this.doorOf(T);
      const near = !p || Math.abs((p.z || 0) - (T.z || 0)) < 1.5;   // (on the same floor)
      if (T.talking || !T.path.length) { T.vx = T.vy = 0; if (!T.talking && p && near && Math.hypot(dxOf(T.x, p.x), T.y - p.y) < 3) T.faceTo(dxOf(p.x, T.x), p.y - T.y); continue; }
      const q = T.path[0], dx = q[0] - T.x, dy = q[1] - T.y, d = Math.hypot(dx, dy);
      if (p && near && Math.hypot(p.x - T.x - dx / (d || 1) * 0.6, p.y - T.y - dy / (d || 1) * 0.6) < 0.5) { T.vx = T.vy = 0; continue; }   // (not through you)
      if (d <= Math.max(0.05, step)) { T.x = q[0]; T.y = q[1]; T.z = T.floor = q[2] || 0; T.path.shift(); T.vx = T.vy = 0; if (!T.path.length) T.climb = false; continue; }
      T.z = T.floor = (T.z || 0) + ((q[2] || 0) - (T.z || 0)) * (step / d);   // (up the steps, evenly: the way there is straight)
      T.vx = dx / d * T_WALK; T.vy = dy / d * T_WALK; T.x += T.vx * dt; T.y += T.vy * dt; T.faceTo(dx, dy); T.step += step * 3.2;
    }
  }
  // The door on their way: a closed one they open as they come to it, and shut behind them once through (as the player does:
  // its state in the world, its sound). One already open is left as it is
  doorOf(T) {
    const w = this.game.world, k = T.dk, d = Math.hypot(k[0] + 0.5 - T.x, k[1] + 0.5 - T.y);
    if (!T.opened) {
      if (T.minds !== false && T.path[0] === T.dw && d < DOOR_OPEN && w.doorClosed(k[0], k[1])) { w.toggleDoor(k[0], k[1]); T.opened = true; this.doorSound(k); }
    } else if (T.path[0] !== T.dw && d > DOOR_SHUT) this.shutBehind(T);
  }
  // (now: they are put where their hour has them, or no longer shown: shut at once, unless you stand in the doorway)
  shutBehind(T, now = false) {
    if (!T.opened) return;
    const w = this.game.world, k = T.dk;
    if (w.doorClosed(k[0], k[1]) || w.pieceAt(k[0], k[1])?.kind !== 'door') { T.opened = false; return; }   // (you shut it meanwhile; or it is gone)
    if (this.game.doorBlocked?.(k)) return;
    w.toggleDoor(k[0], k[1]); T.opened = false;
    if (!now) this.doorSound(k);
  }
  doorSound(k) { const p = this.game.player; if (p && Math.hypot(dxOf(k[0] + 0.5, p.x), k[1] + 0.5 - p.y) < DOOR_HEAR) Audio.door?.(); }
  entities(scene) { return RENT_OUT_ON && this.shown.length && scene === this.game.world ? this.shown : null; }
  interact(p, sc) {
    if (!RENT_OUT_ON || !this.shown.length || sc !== this.game.world || this.game.busy) return null;
    for (const M of [this.leases, this.others]) for (const L of M.values()) {
      const T = L.who;
      if (T && !T.talking && Math.abs((p.z || 0) - (T.z || 0)) < 1.5 && Math.hypot(dxOf(T.x, p.x), T.y - p.y) < TALK_R && this.shown.includes(T)) return { text: t('place.resident.talk', { name: T.name }), run: () => { this.talkTenant(L).catch(e => reportFault(e, 'RentOut.talk')); } };
    }
    return null;
  }
  async talkTenant(L) {
    const g = this.game, T = L.who, p = g.player, o = L.owner ? L.o : this.houseOf(L);
    if (!T || !o) return;
    g.busy = true; T.talking = true;
    T.faceTo(dxOf(p.x, T.x), p.y - T.y);
    try {
      const hi = tList(T.at !== 'out' ? 'rentout.tenant_greet_home' : 'rentout.tenant_greet_out'), l = tList(this.furnish(o).worn ? 'rentout.tenant_complain' : 'rentout.tenant_happy');
      const lines = [hi[this.day % (hi.length || 1)], l[this.day % (l.length || 1)]].filter(Boolean);
      if (lines.length) await hud.say(T.name, lines, { e: T });
    } finally { g.busy = false; T.talking = false; }
  }
  // (game.js doorAction) The closed door of a let house: knocking at it, once in a while (else null: it is locked)
  knockAction(door) {
    const g = this.game, L = RENT_OUT_ON && g.scene === g.world ? this.leaseAt(door[0], door[1]) : null, k = String(door);
    if (!L || !g.world.doorClosed(...door) || (this.knocked?.k === k && g.time < this.knocked.until)) return null;
    return { text: t('rentout.knock'), run: () => this.knock(L, door) };
  }
  knock(L, door) {
    const g = this.game, k = String(door), h = g.days?.hour ?? 12;
    this.knocked = { k, until: g.time + 8 };
    Audio.knock?.();
    setTimeout(() => {
      if (this.leases.get(L.k) !== L || !g.player) return;   // (another game loaded, or back at the menu, meanwhile)
      if (!this.tenantIn(L)) { g.gather?.float(t('rentout.knock_none'), '#d8c3a0'); return; }
      if (h >= 22 || h < 7) { g.gather?.float(t('rentout.knock_late', { name: L.nm }), '#fff3c0'); return; }
      g.gather?.float(t('rentout.knock_in', { name: L.nm }), '#fff3c0');
      L.inv = this.day;   // (asked in: no trespass today)
      if (g.world.doorClosed(...door)) { g.world.toggleDoor(...door); Audio.door?.(); }
    }, 900);
  }
  leave(L, key) {
    const s = L.who ? this.shown.indexOf(L.who) : -1;
    if (s >= 0) { this.shown.splice(s, 1); this.shutBehind(L.who, true); }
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
    if (this.othersRoof(start[0], start[1])) return no('rentout.sign_others');
    // (the house: the roofed tiles that touch, yours all of them)
    const seen = new Set([`${start[0]},${start[1]}`]), todo = [start[0], start[1]];
    let x0 = start[0], y0 = start[1], x1 = x0, y1 = y0;
    for (let i = 0; i < todo.length; i += 2) {
      const x = todo[i], y = todo[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const [a, b] of SIDES4) {
        const nx = x + a, ny = y + b, k = `${nx},${ny}`;
        if (seen.has(k) || !w.ownAt('roof', nx, ny)) continue;
        if (this.othersRoof(nx, ny)) return no('rentout.sign_others');
        seen.add(k); todo.push(nx, ny);
        if (seen.size > HOUSE_MAX) return no('rentout.sign_big');
      }
    }
    const o = { k: builtKey(sx, sy), x0: x0 - 1, y0: y0 - 1, x1: x1 + 2, y1: y1 + 2, built: true, sign: [sx, sy] };
    if (this.othersWalls(o, seen)) return no('rentout.sign_others');
    if (this.taken(o)) return no('rentout.sign_taken');
    return o;
  }
  // Was this roof put by somebody else, not your couple? (scenes.js roofNote; on a plot of yours, what stands there is yours)
  othersRoof(x, y, f = 'roofBy') {
    const w = this.game.world, by = w.ownAt(f, x, y);
    return typeof by === 'string' && by !== me() && !areCouple(this.game.family?.v, by, me()) && w.lotGate?.(x, y) !== 'own';
  }
  // Are more than half of its walls and doors (under its roof, seen, or against it) somebody else's?
  othersWalls(o, seen) {
    const w = this.game.world;
    let all = 0, theirs = 0;
    for (let y = o.y0; y < o.y1; y++) for (let x = o.x0; x < o.x1; x++) {
      const v = w.ownAt('placed', x, y), kind = v && PIECES[parsePlaced(v)[0]]?.kind;
      if ((kind !== 'wall' && kind !== 'door') || !(seen.has(`${x},${y}`) || SIDES4.some(([a, b]) => seen.has(`${x + a},${y + b}`)))) continue;
      all++;
      if (this.othersRoof(x, y, 'wallBy')) theirs++;
    }
    return theirs * 2 > all;
  }
  // (the console, the tests) The leases
  list() { return [...this.leases.values()].map(({ who, o, sp, ...r }) => r); }
}
