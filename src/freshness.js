// The catch, day after day and at the kitchen (Plan R1-3; what a stack says of itself: catch.js). Fish is fresh for two real
// days, worth less for two more, and then it is rotten fish (the best bait for catfish, eel and crab, and it makes compost).
//   - Your backpack goes off in your game: on loading it and every OWN_EVERY s. What has no day (from an older game) starts
//     today. Changing to another world's clock (playing together, or coming back) is not time gone by: the days go along
//     (frame), so nothing is ever found rotten on the way in.
//   - Chests, the parked wheelbarrow and the saddlebags go off in the game that decides the world (as the carcasses:
//     carry.js rotsWorld), every WORLD_EVERY s, and only those nobody is near: a guest with that chest's window open would
//     otherwise write over it. What comes out of one already gone off turns in the backpack.
//   - Cleaning and salting at the kitchen (E on it: ui/crafting.js lists what there is, yours and, with the weight inventory,
//     of the chests that also pay for crafting). Salted fish never goes off.
//   - Food that spoils (switch estropear, catch.js SPOIL): the rest of the food goes off as well, by the same passes. Its
//     state is worked out when it is looked at (its day and the clock), so the passes only write the day of what has none
//     and, now and then (CHEST_NOTE), what its place gave back: the backpack at the air you feel (body.airC), a chest at
//     the day's mean air where it stands (under a roof, the room's), a cave's at the cave's (the cellar), so a chest is
//     touched at most once every few hours. What goes off in your backpack is said, once. A chest upstairs (d.up_chest, world/
//     scenes.js makeUpper) keeps as a room; a vehicle's glovebox and boot (carbox.js, whoever decides, not while somebody holds
//     its lock) as the shade outside, and a closed car on a clear warm day warms up (TRUNK_SUN). An icebox (ice_box) keeps as a
//     cellar, and as a cold larder while there is ice in it (catch.js boxRate); the ice melts by the same clock, and is gone.
//     The weather is the one of that place, not the village's (skyAt). The big carcasses (on the ground, in a wheelbarrow, in a
//     vehicle's bay) turn to bones by these same rates (aged, carry.js gone): in the cold they last longer, never less.
import { ITEMS, itemNoun } from './items.js';
import { settle, perishes, sameStack, blend, unitG, canClean, canSalt, cleaned, salted, saltFor, hooks, SPOILS, spoils, spoiled, spoilRate, due, cool, ICE, ICE_BOX, boxRate, PLACE_GROUND, PLACE_UP, PLACE_TRUNK } from './catch.js';
import { climate } from './world/biomes.js';
import { TEMP, feelOf } from './clothing.js';
import { seasonAt } from './fieldclimate.js';
import { stackPrice } from './economy.js';
import { BARROW, vehicleOf } from './carry-items.js';
import { Profile } from './accounts.js';
import { distOf } from './world/planet.js';
import { weatherAt } from './wind.js';
import { Audio } from './audio.js';
import { splitUp, upField } from './world/storey.js';
import { t } from './i18n.js';

const OWN_EVERY = 60, WORLD_EVERY = 30, NEAR = 8, SETTLE = 10;   // s; s; m; s after changing worlds in which the clock's jumps are not time gone by
const DAY_MS = 864e5, HOUR_MS = 36e5;
const CHEST_NOTE = 180, OWN_MOST = 10;   // min between two looks at a chest's place; min of the backpack's counted at most (a longer gap: the game was shut)
const TRUNK_SUN = 6, TRUNK_WARM = 15;   // °C a shut vehicle in the clear sun adds to the air; °C of air from which it does

const AGED_MOST = 40;   // days back a carcass's cold days are counted at most
const idOf = raw => (typeof raw === 'string' ? raw.split('@')[0] : '');

export class Freshness {
  constructor(game) {
    this.game = game;
    hooks.today = () => this.game.days?.realDay ?? 0;
    this._env = { cave: false, indoors: false, Tl: TEMP.tlRef, season: 0, hour: TEMP.warmHour + 6, weather: 'sol', fireD: Infinity, swim: null, W: 0, rain: 0, shade: 0, wet: 0, raining: false };
    this._feel = {}; this._clim = {};
    this.ages = new Map(); this.agesDay = NaN;   // (aged: what it worked out today)
    this.seen = new WeakSet();   // (the stacks of the backpack seen still good: one of them gone off is said, once)
    this.reset(null);
  }
  reset(save) {
    this.ownT = 0; this.worldT = 5;
    this.frame = Number.isFinite(save?.fishShift) ? save.fishShift : null;   // (hours the clock was shifted by when the days were written)
    this.key = null; this.settling = 0;
  }
  save(out) { if (this.frame !== null) out.fishShift = this.frame; }
  get shift() { const T = this.game.days; return T.remote?.sh ?? T.shift ?? 0; }

  update(dt) {
    const g = this.game;
    if (!g.inv || !g.days) return;
    this.follow(dt);
    if ((this.ownT -= dt) <= 0 && !(this.settling > 0)) { this.ownT = OWN_EVERY; this.own(); }
    if ((this.worldT -= dt) <= 0) { this.worldT = WORLD_EVERY; this.sweep(); }
  }
  // Another world's clock: each day carried moves by as many as the clock jumped, so every fish keeps its age
  follow(dt) {
    const now = this.shift, L = this.game.live, key = (L?.joined ? 1 : 0) + (L?.role === 'host' ? 2 : L?.role === 'guest' ? 4 : 0) + (this.game.days.remote?.sh !== undefined ? 8 : 0);
    if (key !== this.key) { this.key = key; this.settling = SETTLE; }
    if (this.settling > 0) {   // (who runs the world and its clock do not arrive at once)
      this.settling -= dt;
      if (this.frame !== null && this.frame !== now) this.rebase(this.frame, now);
    }
    this.frame = now;   // (the same world's clock put forward or back: that is time gone by, as for the carcasses)
  }
  rebase(from, to) {
    const T = this.game.days, was = Math.floor((T.now + (from - to) * HOUR_MS) / DAY_MS), k = T.realDay - was;
    if (k) for (const s of this.game.inv.slots) if (s && perishes(s.id) && Number.isFinite(s.day)) s.day += k;
  }
  // What you carry
  own() {
    const g = this.game, I = g.inv, S = I.slots;
    if (Profile.server) return 0;
    let n = 0, any = false;
    for (let i = 0; i < S.length; i++) {
      const s = S[i], r = s ? settle(s, !I.infinite) : 0;
      if (!r) continue;
      any = true;
      if (r === 2) { n += s.n; this.gather(S, i); }
    }
    if (SPOILS) any = this.keep(S) || any;
    if (any) I.changed();
    if (n && g.mode === 'play') g.gather?.float(t('fish.rotted', { n }), '#c8b060');
    return n;
  }
  // The food that spoils in the backpack: kept at the air you feel; what has just gone off, said. Returns whether a day moved
  keep(S) {
    const g = this.game, c = g.body?.airC, rate = spoilRate(Number.isFinite(c) ? c : 15), now = this.minute;
    let moved = false, names = null;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (!s || !perishes(s.id)) continue;
      if (cool(s, rate, now, OWN_MOST) === 2) moved = true;
      if (s.id === ICE) {   // (melted: it runs out of the bag)
        if (!spoiled(s) || g.inv.infinite) continue;
        S[i] = null; moved = true;
        if (g.mode === 'play') g.gather?.float(t('ice.melted'), '#cfe8f4');
        continue;
      }
      if (!spoils(s.id)) continue;
      if (!spoiled(s)) this.seen.add(s);
      else if (this.seen.delete(s) && !(names ||= []).includes(s.id)) names.push(s.id);
    }
    if (names && g.mode === 'play') g.gather?.float(t('spoil.went_off', { items: names.slice(0, 3).map(id => ITEMS[id].name).join(', ') }), '#c8b060');
    return moved;
  }
  get minute() { return Math.floor(this.game.days.now / 6e4); }
  // How fast food goes off kept at x, y of the world (spoilRate): the day's mean air of that place and its weather, a
  // room's under a roof (upstairs always one); a vehicle's, the shade outside, warmer shut in the clear sun
  // back: how many days ago (its weather that day)
  rateAt(x, y, place = PLACE_GROUND, back = 0) {
    const g = this.game, w = g.world, T = g.days, e = this._env;
    e.Tl = w?.gen ? climate(x, y, w.gen.seed, this._clim).Tl : TEMP.tlRef;
    e.season = seasonAt(T.season ?? 0, Math.floor(y), Math.floor(x));
    e.weather = this.skyAt(x, y, back);
    e.indoors = place === PLACE_UP || (place === PLACE_GROUND && !!w?.roofAt?.(Math.floor(x), Math.floor(y)));
    let c = feelOf(e, this._feel).airC;
    if (place === PLACE_TRUNK && e.weather === 'sol' && c >= TRUNK_WARM) c += TRUNK_SUN;
    return spoilRate(c);
  }
  // The weather at (x, y) now, or some days back at five in the afternoon there (more weather: moreweather.js, by regions)
  skyAt(x, y, back = 0) {
    const T = this.game.days, polar = weatherAt(T, y, x);
    if (T.locked || polar !== T.weather) return polar || 'sol';
    if (T.more) return (back ? T.more.weatherAt(T.dayIndex - back, 17, x, y) : T.more.now(T.more.region(x, y))) || 'sol';
    return (back ? T.weatherFor(T.dayIndex - back) : T.weather) || 'sol';
  }
  // How old a carcass of n days is, kept at (x, y) (place: rateAt's) or at a rate already known (fixed): each day at the rate of
  // its weather there, in whole days' worth. Without the switch, its days. Remembered for the day: asked every few seconds
  aged(n, x, y, place = PLACE_GROUND, fixed = -1) {
    if (!SPOILS || n > AGED_MOST) return n;
    if (fixed >= 0) return n * fixed;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return n;
    const day = this.game.days.realDay, k = `${Math.round(x)},${Math.round(y)},${place},${n}`;
    if (day !== this.agesDay || this.ages.size > 400) { this.ages.clear(); this.agesDay = day; }
    let a = this.ages.get(k);
    if (a === undefined) {
      a = 0;
      for (let b = 1; b <= n; b++) a += this.rateAt(x, y, place, b);
      this.ages.set(k, a);
    }
    return a;
  }
  // The steady rate of a scene that is not the world (a cave: a cellar's)
  sceneRate(sc) { return sc?.kind === 'grid' ? spoilRate(TEMP.caveC) : 1; }
  // (what has just gone off, with the other rotten fish there is)
  gather(list, i) {
    const s = list[i], max = ITEMS.rotten_fish.stack;
    for (let j = 0; j < list.length && s.n > 0; j++) {
      const o = list[j];
      if (j === i || !o || o.n >= max || !sameStack(o, s)) continue;
      const k = Math.min(s.n, max - o.n);
      blend(o, s, k); s.n -= k;
    }
    if (s.n <= 0) list[i] = null;
  }
  // A chest, the bags. Returns whether something changed. For the food that spoils, where it is kept: x, y of the world, or
  // the rate of its place when it is known (fixed: a cave's, a room's); place: rateAt's; id: the furniture it is (an icebox)
  list(c, x = NaN, y = NaN, fixed = -1, place = PLACE_GROUND, id = '') {
    let out = false, rate = fixed, now = 0;
    if (!Array.isArray(c)) return false;
    const where = SPOILS && (fixed >= 0 || Number.isFinite(x));
    if (where) now = this.minute;
    const box = id === ICE_BOX, L = c.length;   // (an icebox: its ice last, so the rest counts the time it was there)
    for (let j = 0; j < (box ? 2 * L : L); j++) {
      const i = j % L, s = c[i];
      if (!s || !perishes(s.id) || (box && (s.id === ICE) !== (j >= L))) continue;
      const r = settle(s);
      if (r) out = true;
      if (r === 2) { this.gather(c, i); continue; }
      if (where && due(s, now, CHEST_NOTE)) {
        if (rate < 0) rate = this.rateAt(x, y, place);
        if (cool(s, box ? boxRate(c, s, rate, now) : rate, now)) out = true;
        if (s.id === ICE && spoiled(s)) { c[i] = null; out = true; }   // (melted)
      }
    }
    return out;
  }
  // The world's (whoever decides it), and the cave you are in, which is only yours
  sweep() {
    const g = this.game, w = g.world, sc = g.scene;
    if (sc?.state && sc !== w && sc.state.chest) {
      const fixed = this.sceneRate(sc);   // (a cave keeps as a cellar)
      let any = false;
      for (const [tp, c] of Object.entries(sc.state.chest)) if (this.list(c, NaN, NaN, fixed, PLACE_GROUND, idOf(sc.state.placed?.[tp]))) any = true;
      if (any) sc.touched?.();
    }
    if (!w?.deltas || !g.carry?.rotsWorld()) return;
    const L = g.live, near = [];
    if (L?.joined) for (const p of L.peers.values()) if (p.playing && p.entity) near.push(p.entity);
    const free = (x, y) => near.every(e => distOf(e.x, e.y, x, y) > NEAR);
    for (const [key, d] of w.deltas) {
      const ups = d && Object.keys(d).filter(f => f.startsWith('up_') && f.endsWith('_chest'));
      if (!d || !(d.chest || ups.length) || key.startsWith('u:')) continue;
      if (d.chest) for (const [tp, c] of Object.entries(d.chest)) {
        if (!Array.isArray(c) || !c.some(s => s && perishes(s.id))) continue;
        const [tx, ty] = tp.split(',').map(Number);
        if (!free(tx + 0.5, ty + 0.5) || !this.list(c, tx + 0.5, ty + 0.5, -1, PLACE_GROUND, idOf(d.placed?.[tp]))) continue;
        w.chestTouched(tx, ty);
        if (vehicleOf(d.placed?.[tp])) g.barrow?.stacksChanged([tx, ty]);
      }
      if (SPOILS) for (const f of ups) for (const [tp, c] of Object.entries(d[f] || {})) {   // (upstairs: a room's air)
        if (!Array.isArray(c) || !c.some(s => s && perishes(s.id))) continue;
        const [tx, ty] = tp.split(',').map(Number);
        if (free(tx + 0.5, ty + 0.5) && this.list(c, tx + 0.5, ty + 0.5, -1, PLACE_UP, idOf(d[upField(splitUp(f)[0], 'placed')]?.[tp]))) w.storey(splitUp(f)[0]).chestTouched(tx, ty);
      }
    }
    const V = g.vehicles, B = V?.box;
    if (SPOILS && B) for (const { id, rec } of V.list || []) {   // (a vehicle's glovebox and boot: none while somebody has it open)
      const E = B.entry(id);
      if (!E || !free(rec.x, rec.y)) continue;
      for (const part of ['gb', 'bt']) if (Array.isArray(E[part]) && E[part].some(s => s && perishes(s.id)) && !B.holder(id, part) && this.list(E[part], rec.x, rec.y, -1, PLACE_TRUNK)) B.changed(id, part);
    }
    for (const a of g.ranch?.animals || []) if (Array.isArray(a.bags) && g.saddlebags?.canTouch(a) && free(a.x, a.y) && this.list(a.bags, a.x, a.y)) g.saddlebags.changed(a);
  }

  // ---------- the kitchen ----------
  // Each stack that can be cleaned or salted: [{ s, i } of the backpack, or { s, c, j, o } of a chest nearby (carry.js chests)],
  // trophies last
  stacks() {
    const g = this.game, out = [];
    g.inv.slots.forEach((s, i) => { if (canClean(s) || canSalt(s)) out.push({ s, i }); });
    if (g.carry?.on && !g.admin && !g.inv.infinite) for (const { c, o } of g.carry.chests()) c.forEach((s, j) => { if (s && ITEMS[s.id] && (canClean(s) || canSalt(s))) out.push({ s, c, j, o }); });
    return out.sort((a, b) => (a.s.tr || 0) - (b.s.tr || 0));
  }
  // 'clean' or 'salt' one of it. Returns why not, or null when done
  work(kind, e) {
    const g = this.game, I = g.inv, at = e.c ? e.c[e.j] : I.slots[e.i];
    if (!g.craft.stationsNear().cocina) return t('kitchen.far');
    if (!at || at !== e.s || !(kind === 'clean' ? canClean : canSalt)(at)) return t('kitchen.gone');
    const price = stackPrice(at), out = kind === 'clean' ? cleaned(at, price) : salted(at, price), need = kind === 'salt' ? saltFor(unitG(at)) : 0;
    if (need && !I.infinite && g.craft.have('salt') < need) return t('kitchen.need_salt', { n: need, item: itemNoun('salt') });
    if (need) { if (g.carry) { if (!g.carry.spend([['salt', need]])) return t('kitchen.need_salt', { n: need, item: itemNoun('salt') }); } else I.remove('salt', need); }
    if (e.c) {
      if ((e.o.horse && !g.saddlebags?.canTouch(e.o.horse)) || (e.o.vbox && !g.vehicles?.box?.canTouch(e.o.vbox, 'bt'))) return t('kitchen.gone');
      at.n--;
      if (at.n <= 0) e.c[e.j] = null;
      if (e.o.horse) g.saddlebags.changed(e.o.horse);
      else if (e.o.vbox) g.vehicles.box.changed(e.o.vbox);   // (a vehicle's boot: carbox.js)
      else { g.scene.chestTouched(...e.o.tile); if (vehicleOf(e.o.placed)) g.barrow?.stacksChanged(e.o.tile); }
      g.carry.near = null;
    } else I.take(e.i, 1);
    const got = [];
    for (const [id, n, extra] of out) {
      const left = I.add(id, n, extra);
      if (left) g.gather.throwOut(id, left, extra);
      got.push(`+${n} ${ITEMS[id].name}`);
    }
    g.skills?.gain('cocina', 3); g.stats?.add('cocinados', 1); g.xp?.add(0.35);
    Audio.craft();
    g.craft.say(got.join(' · '), '#fff3c0');
    return null;
  }
}
