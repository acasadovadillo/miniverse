// The weight inventory and carrying big things in the arms: the default for everybody since 2026-11-21.5 (see
// weightMode; it was a prototype behind ?inventario=peso, which still works). ?inventario=casillas is a temporary way
// back to the slot inventory (inventory.js): then Carry answers 1, false and nothing, and a save is the same as before.
// Design and reasons: docs/planes/gta/PLAN-C-peso.md.
//   - Everything weighs (carry-items.js, weightOf). What you carry comfortably: 25 kg, 70 with the backpack. The load
//     never refuses anything (every add() and room() stay as they were): it only changes how you move (speedMul, noRun,
//     jumpMul). The hotbar stays; the rest of the backpack is a list without a limit of stacks.
//   - The big things (a felled tree's log, a hunted deer…) are carried one at a time in the arms: Q puts it down, E on
//     the bench saws the log into planks, E on the kitchen butchers the carcass (more than in the field).
//   - Building (B) and crafting (C) also take what is missing from the chests within 16 tiles (have, spend).
// Only game.js imports this file (and the tests): inventory.js imports carry-items.js, never this one (a cycle with
// `extends Inventory` would stop the game from loading).
import { Inventory, HOTBAR, SLOTS } from './inventory.js';
import { tracked, stamp, joins, blend, takeOrder, plain, sameStack, PLACE_GROUND, PLACE_TRUNK } from './catch.js';
import { ITEMS, LEGACY_ITEMS, CHESTS } from './items.js';
import { BULKY, CARCASS_OF, CARCASS_DAYS, BASE_CAP, BAG_CAP, HEAVY, BARROW, POCKETS_L, SACK, SACK_N, SACKABLE, BAGS, QUIVER, QUIVER_N, POUCH, POUCH_L, LEATHER_BAG, ARROW, PARCEL_BOX, weightOf, stackKg, stackL, bagOK, onBody, bagOf, holdOf, vehicleOf } from './carry-items.js';
import { qualityOn, cleanCq, dayOfCq, starsOf, starText, whyOf, isGame, kgOf, slowOf, fieldDrops, kitchenList, partsList, warmAt, F, GUT_TTL } from './quality.js';
import { reportFault } from './faults.js';
import { BUILD_STATION_REACH } from './build.js';
import { parsePlaced } from './pieces.js';
import { apagada } from './opciones.js';
import { Profile } from './accounts.js';
import { CHUNK } from './world/gen.js';
import { wrapIndex } from './world/planet.js';
import { SWIM_IN } from './entities.js';
import { Audio } from './audio.js';
import { t, noun, fmt } from './i18n.js';
import { hud } from './ui/hud.js';
import { keys, HOLD_X } from './input.js';
import { EVENT } from './senses.js';
import { bestKnife, KNIVES_ON } from './knives.js';
import { workUses, harvestMat, bodyMat } from './toolwear.js';

// The trees that leave a log when felled (cactus and bushes, as before)
const LOG_TREES = new Set(['oak', 'pine', 'snowPine', 'fruit', 'pear', 'cherry', 'swampTree', 'palm']);
const SPLIT_HITS = 3;          // axe blows to split a log where it lies
const NO_RUN = 1.25;           // a load above this: no running
const SLOWEST = 0.45;          // the speed from HEAVY up, by the load alone
const FLOOR = 0.36;            // the load and something big in the arms together never go below this (out of anywhere, walking)
const JUMP_MIN = 0.86;         // the jump never goes below this (about 0.6 m: out of a hole of one block, DIG_H 0.5, with margin)
const SAY_EVERY = 3;           // seconds between two "your hands are full"
const ROT_EVERY = 2;           // seconds between two looks for carcasses that have rotted
const BONES_TTL = 900;         // seconds the bones of a rotted carcass stay on the ground (nobody may be near to pick them)
const SHOW_LOAD = 3;           // seconds the load meter stays after the load changes
const COOLDOWN = 0.32;         // (as gather.js: between two blows)
const SAY_RUN = 10;            // seconds between two "too loaded to run"
const MINE_FIRST = 3;          // seconds a felled log or a hunted carcass is only for whoever got it (as the drops: live.js)
const OLD_WARN_AFTER = 2.5;    // seconds of play with the world in sight before the notice of an old game carrying too much
const GUT_S = 6, GUT_AWAY = 0.35;   // s it takes to gut a carcass (with the bare hands: a knife carried, less, knives.js); moving this far from where you began leaves it
const KNIFE_WEAR = 2;                // uses a knife wears gutting a carcass (butchering one: 1); by its hide and size, toolwear.js workUses
const GUT_KG = 30;                   // kg of the carcass that takes those
const BUTCHER_HAND_S = 1.5;          // s of X held to butcher one with the bare hands (a knife carried: HOLD_X, and one more piece of meat; knives.js)
const PICK_KEEP = 60;          // (seconds a note of who got it stays in its chunk: older ones go when another is written)
const HANDS_SLOW = 0.85;       // the speed with a thing that goes in no bag in the hands (a lamp, a rug, a picture)
const SACK_AFTER = 3;          // seconds of play with the world in sight before what did not fit goes down in a sack

// On unless ?inventario=casillas (or =0: opciones.js), the temporary way back to the slot inventory; never on the world
// server (its player is a still spectator: it keeps the slot one, and what others carry goes by the network).
// ?inventario=peso, the prototype's switch, is simply the default now. Carry.force: the tests turn it on and off without
// the URL
export const weightMode = () => Carry.force ?? (!apagada('inventario') && !Profile.server);
// The backpack's description says what it does in the inventory there is (items.js has the old one, of the slots)
// ROADMAP F5 (?cuero=0: the quiver, the belt pouch and the leather bag do nothing, and are not offered: carry-items.js)
const LEATHER_ON = !apagada('cuero');
if (!LEATHER_ON) for (const id of [QUIVER, POUCH, LEATHER_BAG]) ITEMS[id].hide = true;
for (const id of ['mochila', 'mochila_grande', LEATHER_BAG]) Object.defineProperty(ITEMS[id], 'desc', { configurable: true, enumerable: true, get: () => t(weightMode() ? `item.${id}.desc` : 'item.mochila.desc_slots', { base: BASE_CAP, L: BAGS[id].L, kg: BAGS[id].kg, comfort: BASE_CAP + BAGS[id].comfort, pockets: POCKETS_L, n: ITEMS[id].bag }) });   // (its litres and kg: carry-items.js BAGS)

// ---------- the weight inventory ----------
// The same slots as Inventory, of variable length: 0-8 the hotbar (as always), 9… the list (with a backpack, without a
// limit of stacks). Taking something out leaves a hole (null), as always, because many places write inv.slots[i] = null
// or keep an index between two calls; add() fills the holes first and then adds at the end. Only toSave() compacts (the
// copy it saves): the first 36 positions go in slots and the rest in keep, which every Inventory, also an older one,
// already reads (and keeps aside if it has no room). What is carried in the arms goes in keep too, with arms: 1
export class WeightInventory extends Inventory {
  constructor(data) {
    // (with a backpack, what keep holds is the end of the list: it goes back to the end, not to the hotbar's holes, where
    // Inventory would put it, so nothing changes place from one load to the next. Without one, as Inventory does)
    const keep = Array.isArray(data?.keep) ? data.keep : [], bag = data?.equip?.espalda?.id;
    const later = bag && ITEMS[bag]?.bag ? keep.filter(s => s?.id && ITEMS[s.id] && !BULKY[s.id] && !LEGACY_ITEMS[s.id]) : [];
    super(later.length ? { ...data, keep: keep.filter(s => !later.includes(s)) } : data);
    for (const s of later) this.slots.push({ ...s });
    this.weight = true;
    this.armsFull = false;    // (Carry: with something in the arms, nothing is in the hand: held is null)
    this.armsItem = null;     // ({ id, day, cq }: what the arms carry, for the save)
    this.kgV = -1; this.kgNow = 0;
    // (what waited aside because it did not fit, and is known: to the list, now that there is room)
    if (this.equip.espalda) this.kept = this.kept.filter(e => { if (e.i < 0 && ITEMS[e.s.id] && !LEGACY_ITEMS[e.s.id]) { this.slots.push({ ...e.s }); return false; } return true; });
    // What did not fit (litres, kg, the hands), of a game from before the backpack had a volume: Carry drops it in a sack at
    // your feet once the world is in sight (dropOverflow). Saved in keep meanwhile, so nothing is lost
    this.overflow = [];
    this.useV = -1; this.useNow = null; this.saidAt = -1e9;
    // (a game from before the quiver and the pouch had their own slot: the first of each, wherever it is, put on. Once: hung 1
    // in the save, so one taken off stays off)
    if (LEATHER_ON && data?.equip && !data.hung) for (const id of [QUIVER, POUCH]) {
      const slot = ITEMS[id].wear, i = this.equip[slot] || this.keptEquip[slot] ? -1 : this.slots.findIndex(s => s?.id === id);
      if (i >= 0) { this.equip[slot] = { id }; this.slots[i] = null; }
    }
    this.fitAll();
  }
  get held() { return this.armsFull || this.bare ? null : this.slots[this.selected]; }
  // With a backpack there is always one more slot for a stack (the list: what limits it is its litres and kg, not its
  // stacks); without one, the hotbar
  get cap() { return this.equip.espalda ? this.slots.length + 1 : HOTBAR; }
  // (the garment folded in the hands can be moved out of its slot with no backpack too: toHands)
  usable(i) { return i < this.cap || !!this.slots[i]?.inHands; }
  // The backpack worn ({ L, kg, comfort }), or null
  get bag() { return bagOf(this.equip.espalda?.id); }
  // What all of it weighs (kg, one decimal): the slots and the armour worn (the clothes and the backpack on, nothing).
  // Only counted again when the inventory changes (v)
  get kg() {
    if (this.kgV !== this.v) {
      let k = 0;
      for (const s of this.slots) if (s) k += stackKg(s);   // (a canteen's water too)
      for (const it of Object.values(this.equip)) if (it && ITEMS[it.id]?.armor) k += weightOf(it.id);
      this.kgNow = Math.round(k * 10) / 10; this.kgV = this.v;
    }
    return this.kgNow;
  }
  get capKg() { return this.infinite ? Infinity : BASE_CAP + (this.equip.espalda ? this.bag?.comfort ?? BAG_CAP : 0); }
  get load() { return this.kg / this.capKg; }
  // What is used: the backpack's litres and kg (the list) and the pockets' litres (the hotbar's things that neither hang
  // from the body nor go in the hands). Counted again when the inventory changes (v)
  // (ROADMAP F5: the arrows the leather quiver holds take no litres, the hotbar's first: quiver; the pouch on the belt
  // widens the pockets: pocketsL)
  use() {
    if (this.useV !== this.v || !this.useNow) {
      let bagL = 0, bagKg = 0, pocketL = 0, q = this.quiverCap(), quiver = 0, pocketsL = this.pouchOn() ? POCKETS_L + POUCH_L : POCKETS_L;
      this.slots.forEach((s, i) => {
        if (!s || !ITEMS[s.id]) return;
        let L = stackL(s);
        if (q > 0 && s.id === ARROW && s.n > 0) { const k = Math.min(q, s.n); q -= k; quiver += k; L *= (s.n - k) / s.n; }
        if (s.inHands) return;   // (a garment carried in the hands takes no room in the bag: toHands)
        if (i >= HOTBAR) { bagL += L; bagKg += stackKg(s); }
        else if (bagOK(s.id) && !onBody(s.id)) pocketL += L;
        else if (LEATHER_ON && s.id === POUCH) pocketsL = POCKETS_L + POUCH_L;
      });
      this.useNow = { bagL, bagKg, pocketL, quiver, pocketsL }; this.useV = this.v;
    }
    return this.useNow;
  }
  // The pockets' litres: POCKETS_L, more with a belt pouch worn, or hanging in the hotbar (ROADMAP F5)
  pocketsL() { return this.use().pocketsL; }
  pouchOn() { return LEATHER_ON && this.equip.pouch?.id === POUCH; }
  // How many arrows the leather quiver holds (0 without one worn or in the hotbar, or with ?cuero=0), and how many more fit in it
  quiverCap() { if (!LEATHER_ON) return 0; if (this.equip.quiver?.id === QUIVER) return QUIVER_N; for (let i = 0; i < HOTBAR; i++) if (this.slots[i]?.id === QUIVER) return QUIVER_N; return 0; }
  quiverFree() { return Math.max(0, this.quiverCap() - this.use().quiver); }
  // The slot of what the hands carry, or -1: in the hotbar, a thing that goes in no bag; past the bag's, a garment bought
  // with no room for it (hands: toHands)
  handsSlot() {
    const S = this.slots;
    for (let i = 0; i < HOTBAR; i++) { const s = S[i]; if (s && ITEMS[s.id] && !bagOK(s.id)) return i; }
    for (let i = HOTBAR; i < S.length; i++) if (S[i]?.inHands && ITEMS[S[i].id]) return i;
    return -1;
  }
  // (the hands are free for one such thing: none in the hotbar, nothing big in the arms, no wheelbarrow, and a hole for it)
  handsFree() { return this.handsSlot() < 0 && !this.armsItem && !this.armsFull && this.slots.some((s, k) => k < HOTBAR && !s); }
  // A garment with no room for it (the bag full and no hole in the hotbar: bought at a shop, ui/shop.js), carried folded in
  // the hands as a piece of furniture is: its stack after the bag's (inHands: 1, saved; it takes none of the bag's litres or
  // kg, use), held and selected; the hands busy until it is worn, moved into a hole that fits or put down (Q). Moved, it is
  // an ordinary stack again (move); one worn from the hands leaves what it replaces in them (wear)
  canHand(id) { return !!ITEMS[id]?.wear && !BULKY[id] && this.handsSlot() < 0 && !this.armsItem && !this.armsFull; }
  toHands(id, extra) {
    if (!this.canHand(id)) return false;
    const S = this.slots;
    let i = S.findIndex((s, k) => k >= HOTBAR && !s);
    if (i < 0) { S.push(null); i = S.length - 1; }
    S[i] = { id, n: 1, ...(extra || { color: ITEMS[id].dye }), inHands: 1 };
    if (this.selected < HOTBAR) this.handSel = this.selected;
    this.selected = i; this.bare = false;
    this.changed();
    return true;
  }
  // (out of the hands, the hotbar's slot it had again)
  changed() { if (this.selected >= HOTBAR && !this.slots[this.selected]?.inHands) this.selected = this.handSel ?? 0; super.changed(); }
  why(text) { const now = performance.now(); if (now - this.saidAt > 1500) { this.saidAt = now; hud.toast(text); Audio.error(); } }
  // As Inventory.add, but by litres and kg: tools and weapons to the hotbar's holes first (they hang from the body); the
  // rest to the pockets' stacks, the backpack (its stacks, its holes, then at the end) and last the pockets' holes, as many
  // as fit. A thing that goes in no bag, to the hands (one, if they are free). A big thing never goes in (Carry.place)
  add(id, n, extra) {
    const L = LEGACY_ITEMS[id];
    if (L) { let left = 0; for (const [m, k] of L) left += this.add(m, n * k); return left; }
    if (!ITEMS[id] || BULKY[id] || !(n > 0)) return n;
    const max = ITEMS[id].stack, S = this.slots, bag = this.bag, start = n, eps = 1e-6;
    extra ||= ITEMS[id].wear ? { color: ITEMS[id].dye } : undefined;
    if (extra?.inHands) { extra = { ...extra }; delete extra.inHands; }   // (in the hands only by toHands: picked up again, as any other)
    const fish = tracked(id) ? (extra = stamp(id, extra)) : null, whole = fish?.tr ? 1 : max;   // (as Inventory.add)
    if (!bagOK(id)) {
      if (!this.handsFree()) return n;
      const i = S.findIndex((s, k) => k < HOTBAR && !s);
      S[i] = { id, n: 1, ...extra }; this.selected = i; this.bare = false;
      this.changed();
      return n - 1;
    }
    const one = { id, n: 1, ...extra }, u = stackL(one), w = stackKg(one), body = onBody(id), U = this.use();
    let pL = U.pocketsL - U.pocketL, bL = bag ? bag.L - U.bagL : 0, bK = bag ? bag.kg - U.bagKg : 0, qf = id === ARROW ? this.quiverFree() : 0;   // (qf: arrows that go in the quiver, taking no litres)
    const inPockets = k => (body ? k : Math.max(0, Math.min(k, u > 0 ? Math.floor((pL + qf * u + eps) / u) : k)));
    const inBag = k => (bag ? Math.max(0, Math.min(k, u > 0 ? Math.floor((bL + qf * u + eps) / u) : k, w > 0 ? Math.floor((bK + eps) / w) : k)) : 0);
    const same = s => s && s.id === id && s.n < max && (fish ? joins(s, fish) : !s.color), join = !extra || fish;
    const free = k => { const f = Math.min(k, qf); qf -= f; return k - f; };
    const toBag = k => { bK -= k * w; bL -= free(k) * u; };
    if (join) for (let i = 0; i < HOTBAR && n > 0; i++) { const s = S[i]; if (same(s)) { const k = inPockets(Math.min(n, max - s.n)); if (k > 0) { blend(s, fish || s, k); n -= k; if (!body) pL -= free(k) * u; } } }
    if (body) for (let i = 0; i < HOTBAR && n > 0; i++) if (!S[i]) { const k = Math.min(n, whole); S[i] = { id, n: k, ...extra }; n -= k; }
    if (bag) {
      if (join) for (let i = HOTBAR; i < S.length && n > 0; i++) { const s = S[i]; if (same(s)) { const k = inBag(Math.min(n, max - s.n)); if (k > 0) { blend(s, fish || s, k); n -= k; toBag(k); } } }
      for (let i = HOTBAR; i < S.length && n > 0; i++) if (!S[i]) { const k = inBag(Math.min(n, whole)); if (k <= 0) break; S[i] = { id, n: k, ...extra }; n -= k; toBag(k); }
      while (n > 0) { const k = inBag(Math.min(n, whole)); if (k <= 0) break; S.push({ id, n: k, ...extra }); n -= k; toBag(k); }
    }
    if (!body) for (let i = 0; i < HOTBAR && n > 0; i++) if (!S[i]) { const k = inPockets(Math.min(n, whole)); if (k <= 0) break; S[i] = { id, n: k, ...extra }; n -= k; pL -= free(k) * u; }
    if (n < start) this.changed();
    return n;
  }
  // How many more of a thing fit (the pockets or the hotbar's holes, and the backpack by its litres and kg)
  room(id) {
    if (LEGACY_ITEMS[id]) id = LEGACY_ITEMS[id][0][0];
    if (!ITEMS[id] || BULKY[id]) return 0;
    if (!bagOK(id)) return this.handsFree() ? 1 : 0;
    const S = this.slots, max = ITEMS[id].stack, fish = tracked(id) ? stamp(id) : null, one = { id, n: 1, ...fish }, u = stackL(one), w = stackKg(one), U = this.use(), bag = this.bag, eps = 1e-6;
    let hot = 0;
    for (let i = 0; i < HOTBAR; i++) { const s = S[i]; hot += !s ? max : s.id === id && (fish ? joins(s, fish) : !s.color) ? max - s.n : 0; }
    const qf = id === ARROW ? this.quiverFree() : 0;   // (arrows: the quiver's room too, ROADMAP F5)
    if (!onBody(id) && u > 0) hot = Math.min(hot, Math.max(0, Math.floor((U.pocketsL - U.pocketL + eps) / u)) + (bag ? 0 : qf));
    const inBag = bag ? Math.max(0, Math.min(u > 0 ? Math.max(0, Math.floor((bag.L - U.bagL + eps) / u)) + qf : 1e6, w > 0 ? Math.floor((bag.kg - U.bagKg + eps) / w) : 1e6)) : 0;
    return hot + inBag;
  }
  // Does what is carried now fit, against how it was before (a move never makes a full place fuller)? strict: against the
  // limits alone. '' if it fits; if not, where: 'pockets', 'bag' (litres) or 'heavy' (the backpack's kg)
  fitsNow(before, strict = false) {
    const A = this.use(), bag = this.bag, eps = 1e-6, most = (cap, was) => (strict ? cap : Math.max(cap, was ?? 0)) + eps;
    if (A.pocketL > most(A.pocketsL, before?.pocketL)) return 'pockets';
    if (bag && A.bagL > most(bag.L, before?.bagL)) return 'bag';
    if (bag && A.bagKg > most(bag.kg, before?.bagKg)) return 'heavy';
    return '';
  }
  whyText(k, id) { return t(k === 'pockets' ? 'carry.no_room_pockets' : k === 'heavy' ? 'carry.bag_too_heavy' : 'carry.no_room_bag', { item: noun('item', id) }); }
  // Moving a stack (the inventory window): as many as fit where it goes, or nothing (and why). The hands' thing stays in
  // the hotbar
  move(from, to) {
    const S = this.slots, a = S[from], b = S[to];
    if (from === to || !a) return super.move(from, to);
    if ((to >= HOTBAR && !bagOK(a.id)) || (from >= HOTBAR && b && !bagOK(b.id))) { this.why(t('carry.hands_only', { item: noun('item', !bagOK(a.id) ? a.id : b.id) })); return; }
    const was = [{ ...a }, b && { ...b }], before = { ...this.use() };
    super.move(from, to);
    for (const i of [from, to]) if (S[i]?.inHands) delete S[i].inHands;   // (out of the hands, where it fits: an ordinary stack)
    const bad = this.fitsNow(before);
    if (!bad) return;
    S[from] = was[0]; S[to] = was[1]; this.changed();
    // (to an empty slot or onto the same stack: as many as fit, the most first)
    if (!b || sameStack(a, b)) for (let k = Math.min(a.n, b ? ITEMS[b.id].stack - b.n : a.n) - 1; k >= 1; k--) {
      const A = { ...was[0], n: was[0].n - k }, B = b ? { ...was[1] } : { ...was[0], n: k };
      if (b) blend(B, { ...was[0] }, k);
      S[from] = A.n > 0 ? A : null; S[to] = B; this.changed();
      if (!this.fitsNow(before)) return;
      S[from] = was[0]; S[to] = was[1]; this.changed();
    }
    this.why(this.whyText(bad, a.id));
  }
  // With something in the hands, it stays selected: first place it or put it down (Q)
  select(i, on = false) {
    const h = this.handsSlot();
    if (h >= 0 && (i + HOTBAR) % HOTBAR !== h) {
      this.why(this.busyText(h));
      if (this.selected !== h || this.bare) { this.selected = h; this.bare = false; this.changed(); }
      return;
    }
    super.select(i, on);
  }
  hand() { const h = this.handsSlot(); if (h >= 0) { this.why(this.busyText(h)); return; } super.hand(); }
  // (a lamp is placed or put down; a garment in the hands is worn, put in the bag or put down)
  busyText(h) { const id = this.slots[h].id; return t(bagOK(id) ? 'carry.hands_busy_garment' : 'carry.hands_busy', { item: noun('item', id) }); }
  // Putting on a backpack (or any piece from a slot): what the list holds must fit in the new one (strict), and nothing
  // gets fuller than it was
  wear(i) {
    const bagBefore = this.equip.espalda?.id || null, before = { ...this.use() }, was = this.slots.map(s => (s ? { ...s } : null)), eq = { ...this.equip };
    if (!super.wear(i)) return false;
    if (was[i]?.inHands && this.slots[i]) { this.slots[i].inHands = 1; this.selected = i; this.bare = false; this.changed(); }   // (worn from the hands: what it replaces stays in them; changed: use() may have been counted, by a window redrawn, with it in the bag)
    const strict = (this.equip.espalda?.id || null) !== bagBefore, bad = this.fitsNow(strict ? null : before, strict);
    if (!bad) return true;
    this.slots.length = 0; this.slots.push(...was); this.equip = eq; this.changed();
    this.why(t(strict ? 'carry.bag_too_small' : 'carry.no_room_bag', { item: noun('item', was[i]?.id || 'mochila') }));
    return false;
  }
  // (a game from before: what does not fit, to overflow; the first thing for the hands, to the hotbar. See the constructor)
  fitAll() {
    const S = this.slots, out = this.overflow, bag = this.bag, eps = 1e-6, pend = [];
    let hands = this.armsSaved ? 1 : 0;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      if (s?.inHands && (i < HOTBAR || hands || this.armsSaved)) delete s.inHands;   // (one garment in the hands at most, and never with something else)
      if (s?.inHands) { hands = 1; this.selected = i; this.bare = false; continue; }
      if (!s || !ITEMS[s.id] || bagOK(s.id)) continue;
      const j = hands ? -1 : i < HOTBAR ? i : S.findIndex((x, k) => k < HOTBAR && !x);
      if (j < 0) { out.push({ ...s }); S[i] = null; continue; }
      hands = 1;
      if (s.n > 1) out.push({ ...s, n: s.n - 1 });
      S[i] = null; S[j] = { ...s, n: 1 }; this.selected = j; this.bare = false;
    }
    // (ROADMAP F5: the quiver's arrows take no litres, the hotbar's first; the belt pouch widens the pockets. As use())
    let pL = 0, q = this.quiverCap(), cap = this.pouchOn() ? POCKETS_L + POUCH_L : POCKETS_L;
    const quivered = s => { if (q <= 0 || s.id !== ARROW || !(s.n > 0)) return 0; const k = Math.min(q, s.n); q -= k; return k; };
    for (let i = 0; i < HOTBAR; i++) if (S[i] && ITEMS[S[i].id] && bagOK(S[i].id) && !onBody(S[i].id)) { const s = S[i], k = quivered(s); pL += k ? stackL(s) * (s.n - k) / s.n : stackL(s); } else if (LEATHER_ON && S[i]?.id === POUCH) cap = POCKETS_L + POUCH_L;
    for (let i = HOTBAR - 1; i >= 0 && pL > cap + eps; i--) {
      const s = S[i];
      if (!s || !ITEMS[s.id] || !bagOK(s.id) || onBody(s.id)) continue;
      const u = stackL({ ...s, n: 1 }), k = Math.min(s.n, u > 0 ? Math.ceil((pL - cap - eps) / u) : s.n);
      pend.push({ ...s, n: k }); s.n -= k; pL -= k * u;
      if (s.n <= 0) S[i] = null;
    }
    if (!bag) {
      out.push(...pend);
      for (let i = HOTBAR; i < S.length; i++) if (S[i] && !S[i].inHands) { out.push(S[i]); S[i] = null; }
      this.kept = this.kept.filter(e => { if (e.i < 0 && ITEMS[e.s.id] && !LEGACY_ITEMS[e.s.id]) { out.push({ ...e.s }); return false; } return true; });   // (known, with nowhere to go)
    }
    else {
      S.push(...pend);
      let L = 0, K = 0;
      for (let i = HOTBAR; i < S.length; i++) if (S[i] && ITEMS[S[i].id] && !S[i].inHands) { const k = quivered(S[i]); L += k ? stackL(S[i]) * (S[i].n - k) / S[i].n : stackL(S[i]); K += stackKg(S[i]); }
      for (let i = S.length - 1; i >= HOTBAR && (L > bag.L + eps || K > bag.kg + eps); i--) {
        const s = S[i];
        if (!s || !ITEMS[s.id] || s.inHands) continue;
        const u = stackL({ ...s, n: 1 }), w = stackKg(s) / s.n;
        const k = Math.min(s.n, Math.max(1, L > bag.L + eps && u > 0 ? Math.ceil((L - bag.L - eps) / u) : 0, K > bag.kg + eps && w > 0 ? Math.ceil((K - bag.kg - eps) / w) : 0));
        out.push({ ...s, n: k }); s.n -= k; L -= k * u; K -= k * w;
        if (s.n <= 0) S[i] = null;
      }
    }
    if (out.length) this.changed();
  }
  // Taking off clothes or armour: with a backpack the list has no limit, so there is always a hole for it (at the end)
  unwear(slot) {
    const it = this.equip[slot], hung = !!it && !!ITEMS[it.id]?.hung, before = hung ? { ...this.use() } : null, was = hung ? this.slots.slice() : null;
    if (slot !== 'espalda' && this.equip.espalda && it && !this.slots.includes(null)) this.slots.push(null);
    const why = super.unwear(slot);
    if (why || !hung) return why;
    // (the quiver or the pouch: not while what it holds has nowhere else to go)
    const A = this.use(), bad = A.pocketL - A.pocketsL > Math.max(0, before.pocketL - before.pocketsL) + 1e-6 ? 'pockets' : this.fitsNow({ ...before, pocketL: Infinity });
    if (!bad) return null;
    this.slots.length = 0; this.slots.push(...was); this.equip[slot] = it; this.changed();
    return t('carry.empty_first', { item: noun('item', it.id) });
  }
  // The rows of the list: the slot of each stack after the hotbar (holes skipped)
  // (a garment folded in the hands is past the hotbar too, but not in the backpack: toHands)
  listSlots() { const out = []; for (let i = HOTBAR; i < this.slots.length; i++) if (this.slots[i] && !this.slots[i].inHands) out.push(i); return out; }
  toSave() {
    const S = this.slots, hot = Array.from({ length: HOTBAR }, (_, i) => (S[i] ? { ...S[i] } : null));
    const list = S.slice(HOTBAR).filter(Boolean).map(s => ({ ...s }));
    const slots = [...hot, ...list.slice(0, SLOTS - HOTBAR)];
    while (slots.length < SLOTS) slots.push(null);
    const keep = list.slice(SLOTS - HOTBAR), equip = { ...this.equip };
    // (what is kept aside from a newer version: back to its slot if it is free and usable; if not, in keep)
    for (const { i, s } of this.kept) { if (i >= 0 && i < SLOTS && !slots[i] && (i < HOTBAR || this.equip.espalda)) slots[i] = { ...s }; else keep.push({ ...s }); }
    for (const [k, it] of Object.entries(this.keptEquip)) { if (!equip[k]) equip[k] = { ...it }; else keep.push({ ...it, n: 1 }); }
    for (const o of this.overflow) keep.push({ ...o });   // (not yet in its sack: see dropOverflow)
    if (this.armsItem) keep.push({ id: this.armsItem.id, n: 1, arms: 1, ...(this.armsItem.day !== undefined && this.armsItem.day !== null && { day: this.armsItem.day }), ...(this.armsItem.cq && { cq: this.armsItem.cq }) });
    return { slots, selected: this.selected, equip, wardrobe: 2, ...(keep.length && { keep }), ...(this.bare && { hand: 1 }), w: 1, hung: 1 };
  }
}

// ---------- carrying in the arms, the load and the chests nearby ----------
// The site pile (PLAN-construccion-realista §1.3): a piece within PILE_R tiles of one is paid from it (and from a wheelbarrow,
// a cart or a boot within PILE_BY of it), not from the backpack; standing within PILE_HAND m of it, a blow unloads first
// what you carry of the materials of building (plans.js). ?monton=0: as before
const PILE_ON = !apagada('monton');
export const PILE_R = 12, PILE_BY = 5, PILE_HAND = 4.5;
// (a chest, a pile or a cart on somebody else's plot, or in a house for sale: not this player's to pay from. lots.js why)
const foreignAt = (g, o) => !!o.tile && !!g.lots?.why?.(o.tile[0], o.tile[1]);
export class Carry {
  static force = null;
  constructor(game) {
    this.game = game;
    this.held = null;        // the id of what the arms carry (a key of BULKY), or null
    this.day = null;         // (a carcass: the day it was hunted, so it keeps rotting on the ground: see today)
    this.cq = null;          // (a hunted carcass: its record, quality.js)
    this.gutting = null;     // ({ k, tile, o, sc, x, y, t, beat, need }: gutting one, see gut)
    this.owner = null;       // (the player it belongs to: a new game does not get the last one's)
    this.splits = new Map(); // the axe blows each log on the ground has had
    this.woods = new Map();  // tile → the tree a log came from, felled in this session (its wood: hard or soft on the axe)
    this.saidAt = -1e9; this.rotAt = 0; this.oldWarn = false; this.oldWarnIn = 0; this.level = 0; this.shownKg = 0; this.shownUntil = 0; this.runSaidAt = -1e9; this.runWas = false;
  }
  // On with the weight inventory in this game (the default; not with ?inventario=casillas)
  get on() { return !!this.game.inv?.weight; }
  get survival() { return this.game.gamemode === 'survival'; }
  get bigNow() { return this.on && this.survival; }   // (only then do the big things exist as such: in creative, their parts)
  // Why not (hands full, put it down first…): a notice fixed on the screen, not a floating one (those rise fast, out of the
  // top with the camera close, and are hard to read over the body)
  say(text) { hud.toast(text); }

  // What the arms carry: the inventory (held is null meanwhile, and it goes in the save) and the player (the drawing and
  // the network: carrying, armsBusy; entities.js does not hop fences or swim with it)
  set(id, day = null, cq = null) {
    const g = this.game, inv = g.inv, p = g.player;
    this.held = id || null; this.day = id ? day : null; this.cq = id && isGame(id) ? cleanCq(cq) : null; this.owner = p;
    if (inv.weight) inv.armsItem = id ? { id, day, ...(this.cq && { cq: this.cq }) } : null;
    this.syncArms(true);
  }
  // Are both hands busy? Pushing the wheelbarrow (barrow.js), or a big thing in the arms on foot (riding or rowing, it goes
  // on the horse or in the bow: the hands are on the reins or the oars, and the tool can be used)
  handsBusy() { const g = this.game, p = g.player; return !!g.barrow?.pushing || (!!this.held && !p?.mount && !p?.boat); }
  // The id of what the hands carry in the hotbar (a thing that goes in no bag: WeightInventory.handsSlot), or null
  handsId() { const inv = this.game.inv, i = inv?.weight ? inv.handsSlot() : -1; return i >= 0 ? inv.slots[i].id : null; }
  // (a lamp, a rug: slow and no running; a folded garment in the hands, neither)
  handsBig() { const id = this.handsId(); return !!id && !bagOK(id); }
  // The parcel of a delivery (missions/parcel.js, the stranger's: strangerjob.js), in both hands with nothing else in them: PARCEL_BOX
  // or null. With a tool out, riding, rowing, swimming, sitting or lying it is put away. It is only seen: the hands are not
  // busy, so taking out a tool just works. Whose the job's is, looked at twice a second
  parcel() {
    const g = this.game, p = g.player, inv = g.inv;
    if (!p || !inv || p.mount || p.boat || p.aboard || p.swim || p.pose || p.down || g.barrow?.pushing || g.gamemode === 'spectator') return null;
    const at = g.time || 0, v = inv.v;
    if (!(Math.abs(at - (this.boxAt ?? -1e9)) < 0.5) || this.boxV !== v) { this.boxAt = at; this.boxV = v; this.boxOn = !!g.missions?.inHands?.() || inv.count('small_parcel') > 0; }
    const held = inv.held;
    return this.boxOn && (!held || held.id === 'small_parcel') ? PARCEL_BOX : null;
  }
  // The arms as the inventory (held is null while busy: either inventory) and the body (the drawing and the network:
  // carrying, armsBusy, pushing) see them. Asked every step: it only writes what changed (changed: always tell the inventory)
  syncArms(changed = false) {
    const g = this.game, inv = g.inv, p = g.player, push = g.barrow?.pushing || null, busy = this.handsBusy();
    const hands = this.handsId() || (this.held ? null : this.parcel());   // (a thing that goes in no bag, in the hands, or a delivery's parcel: drawn and sent as what the arms carry)
    if (p) { p.carrying = this.held || hands; p.pushing = push; p.armsBusy = push ? 'push' : (this.held || hands) && !p.mount && !p.boat ? holdOf(this.held || hands) : null; }
    if (!inv) return;
    if (inv.armsFull !== busy) { inv.armsFull = busy; changed = true; }
    if (changed) inv.changed();
  }
  // What first person shows in front (three/engine.js): 'carry:<id>' in the arms, 'push:<key>' pushing the wheelbarrow,
  // 'bow:<id>' rowing with it in the bow; null riding (it goes behind the saddle), swimming or with nothing
  viewKey() {
    const g = this.game, p = g.player;
    if (g.barrow?.pushing) return 'push:' + g.barrow.pushing;
    const id = this.held || this.handsId() || this.parcel();   // (a thing in the hands too, hugged in front)
    if (!id || !p || p.swim || p.mount) return null;
    return p.boat ? (this.held ? 'bow:' + this.held : null) : 'carry:' + id;
  }
  reset(save) {
    const g = this.game, inv = g.inv, saved = inv.armsSaved;
    this.held = null; this.day = null; this.cq = null; this.gutting = null; this.owner = g.player; this.splits.clear(); this.woods.clear(); this.saidAt = -1e9;
    if (g.player) { g.player.carrying = null; g.player.armsBusy = null; g.player.pushing = null; }
    inv.armsFull = false;
    if (inv.weight) inv.armsItem = null;
    if (saved) { inv.armsSaved = null; if (this.bigNow && BULKY[saved.id]) this.set(saved.id, saved.day == null ? null : this.dayOf(saved.day), saved.cq); else this.giveParts(saved.id, cleanCq(saved.cq)); }
    // (a game of slots opened for the first time with the weight inventory may carry far too much: nothing is thrown away,
    // it is only said once. Its save has no w until this game saves it, so it is said again only if it is not saved, or
    // after playing it with ?inventario=casillas. Said by update, once the world is in sight and the notices of the start,
    // the collections', have gone: said now, it would go by under the dark of the way in)
    this.oldWarn = !!(this.bigNow && save?.inventory && !save.inventory.w && inv.load > HEAVY && !Profile.server); this.oldWarnIn = OLD_WARN_AFTER;
    this.level = this.levelOf(); this.shownKg = this.on ? inv.kg : 0;
  }
  // What a big thing is worth, into the backpack (what does not fit, at your feet). cq: of a hunted carcass, its record
  // (→ what went into the backpack, [[id, n]…]: live.js tookPlaced)
  giveParts(id, cq = null) {
    const g = this.game, given = [];
    if (BULKY[id]?.self) { const left = g.inv.add(id, 1); if (left) g.gather.throwOut(id, left); else given.push([id, 1]); return given; }   // (the strongbox: itself)
    for (const [m, n] of partsList(id, cq, this.now())) { const left = g.inv.add(m, n); if (left) g.gather.throwOut(m, left); if (n > left) given.push([m, n - left]); }
    return given;
  }

  // ---------- the load ----------
  levelOf() { const r = this.on && this.survival ? this.game.inv.load : 0; return r <= 1 ? 0 : r <= HEAVY ? 1 : 2; }
  // Not on a horse, in a boat or as a passenger (the horse and the boat carry it), nor in creative or as a spectator
  free() { const p = this.game.player; return !this.on || !p || !this.survival || p.mount || p.boat || p.aboard; }
  // (pushing the wheelbarrow, in survival: BARROW.SLOW and no running, with either inventory: before free(), which is 1
  // without the weight one. What it carries does not count in your kg; your backpack's load still does)
  speedMul() {
    const b = this.game.barrow?.pushing && this.survival ? BARROW.SLOW : 1;
    if (this.free()) return b;
    const r = this.game.inv.load;
    const k = r <= 1 ? 1 : r <= HEAVY ? 1 - (1 - 0.6) * (r - 1) / (HEAVY - 1) : SLOWEST;
    const help = this.held && this.game.missions?.helpSlow?.(this.held);   // (the strongbox with the crew beside: missions.js)
    return Math.max(FLOOR, k * (help || (this.held ? slowOf(this.held, this.cq) : this.handsBig() ? HANDS_SLOW : 1))) * b;
  }
  // No sprinting (the three speeds, entities.js GAIT): loaded past NO_RUN, something in the arms or the wheelbarrow
  noRun() {
    if (this.game.barrow?.pushing && this.survival) return true;
    return !this.free() && (!!this.held || this.handsBig() || this.game.inv.load > NO_RUN);
  }
  // Not even jogging, only walking: pushing the wheelbarrow, or overloaded (past HEAVY). In the arms you can jog
  noJog() {
    if (this.game.barrow?.pushing && this.survival) return true;
    return !this.free() && this.game.inv.load > HEAVY;
  }
  jumpMul() {
    if (this.free()) return 1;
    const r = this.game.inv.load;
    return this.held ? JUMP_MIN : r <= 1 ? 1 : Math.max(JUMP_MIN, 1 - 0.18 * Math.min(1, (r - 1) / (HEAVY - 1)));
  }
  // For the meter (ui/loadmeter.js) and the minimal interface: { kg, cap, r, bulky }
  hud() { const inv = this.game.inv; return { kg: inv.kg, cap: inv.capKg, r: inv.load, bulky: this.held, arms: this.armsKg() }; }
  // What the arms carry weighs (kg; 0 with nothing): the meter shows it apart, the speed rules do not add it to the load.
  // Riding or rowing it goes on the horse or in the bow, which carry it: 0 then too (the meter would say overloaded)
  armsKg() { const p = this.game.player; return this.held && !p?.mount && !p?.boat ? kgOf(this.held, this.cq) : 0; }
  // Should the load show now (the minimal interface)? For a while after it changes, and while it is near the limit
  showLoad() { return this.on && this.survival && (performance.now() < this.shownUntil || this.game.inv.load > 0.9 || !!this.held); }

  update(dt) {
    const g = this.game, p = g.player;
    // (the carcasses rot also in a game without the weight inventory, like the world server's: see rot)
    if ((this.rotAt += dt) >= ROT_EVERY) { this.rotAt = 0; this.rot(); }
    this.gutTick(dt);
    if (p) this.syncArms();   // (mounting, getting off, boarding, the wheelbarrow: the hands follow, in either inventory)
    if (!this.on || !p) return;
    const inv = g.inv;
    if (this.oldWarn && g.mode === 'play' && !globalThis.document?.getElementById('fade')?.classList.contains('on') && (this.oldWarnIn -= dt) <= 0) {
      this.oldWarn = false;
      if (inv.load > HEAVY) { hud.toast(t('hud.load.too_heavy_old'), 'warn'); this.shownUntil = performance.now() + SHOW_LOAD * 2000; }   // (and the meter, a while)
    }
    // (an older game's excess: down in a sack at your feet, once the world is in sight and the way in has gone)
    if (inv.overflow?.length && g.mode === 'play' && !g.busy && !globalThis.document?.getElementById('fade')?.classList.contains('on') && (this.sackIn = (this.sackIn ?? SACK_AFTER) - dt) <= 0) { this.sackIn = 5; this.dropOverflow(); }
    if (this.survival && !p.mount && !p.boat && !p.aboard) {
      // Walking loaded tires you (hunger), more the more you carry; and with something in the arms, a bit always
      const moved = Math.hypot(p.vx, p.vy) * dt, r = inv.load;
      let n = 0;
      if (r > 1) n += moved * 0.04 * Math.min(1, (r - 1) / (HEAVY - 1));
      if (this.held) n += moved * 0.05;
      if (n > 0) g.combat?.exert(n);
    }
    // When the load goes from one level to another, a small notice; the meter shows a while when it changes
    const lv = this.levelOf();
    if (lv !== this.level) { this.level = lv; g.gather.float(t(['hud.load.normal', 'hud.load.heavy', 'hud.load.overloaded'][lv]), lv ? '#ffd07a' : '#d8f0c0'); this.shownUntil = performance.now() + SHOW_LOAD * 1000; }
    if (Math.abs(inv.kg - this.shownKg) >= 1) { this.shownKg = inv.kg; this.shownUntil = performance.now() + SHOW_LOAD * 1000; }
    // (trying to jog or sprint when it cannot be: said once in a while, when the tap asks for it)
    const jogNo = !!keys.run && this.noJog(), sprintNo = !!keys.sprint && !jogNo && this.noRun(), run = jogNo || sprintNo;
    if (run && !this.runWas && g.time - this.runSaidAt > SAY_RUN) { this.runSaidAt = g.time; this.say(t(g.barrow?.pushing ? 'barrow.no_run' : jogNo ? 'carry.no_run_heavy' : this.held ? 'carry.no_sprint_arms' : 'carry.no_sprint_heavy')); }
    this.runWas = run;
  }
  // The carcasses left on the ground for CARCASS_DAYS days: only bones are left. Playing together, the world's ones are
  // rotted by one game only, the one that decides the world (rotsWorld): alone, yours; with others, the host's game or
  // the world server's, which has every chunk and rots them wherever they are. A guest never does it: two guests near the
  // same carcass would each turn it into bones (the drops go by the network, so the bones would be doubled); the host's
  // change reaches everybody as any other change of the chunk (d.placed and d.carcass, livesync.js). A cave is always
  // the player's own (its state is not shared): its carcasses rot in the game of whoever is in it
  rotsWorld() { const L = this.game.live; return !L?.joined || L.role === 'host'; }
  // The days of the carcasses are real days (TimeSystem.realDay, with the world's shift of the clock), not the world's day
  // number: your own world and the shared one have different calendars (dayBase), and what the arms carry and the caves
  // go from one to the other with you. dayOf: a day as noted (a number below 1e4 is a day number of the prototype, of
  // this world's calendar), never in the future
  today() { return this.game.days?.realDay ?? 0; }
  dayOf(v) { const d = this.game.days; return Math.min(this.today(), v < 1e4 ? v + (d?.base ?? 0) : v); }
  // Is a carcass of that day only bones by now? Its days where it lies count as the food's do (freshness.js aged: in the cold they
  // hardly do). x, y of the world and place (rateAt's), or the steady rate of a cave (fixed)
  gone(day, x, y, place = PLACE_GROUND, fixed = -1) {
    const n = this.today() - this.dayOf(day);
    if (!(n >= CARCASS_DAYS)) return false;   // (also a day that is not a number. No rate makes two days of one)
    const F = this.game.freshness;
    return !F?.aged || F.aged(n, x, y, place, fixed) >= CARCASS_DAYS;
  }
  rot() {
    const g = this.game, w = g.world, sc = g.scene;
    if (sc?.state && sc !== w && g.player) {
      const C = sc.state.carcass, rate = g.freshness?.sceneRate?.(sc) ?? 1;
      for (const [k, day] of Object.entries(C || {})) {
        if (!this.gone(day, NaN, NaN, PLACE_GROUND, rate)) continue;
        const [tx, ty] = k.split(',').map(Number), id = sc.at?.('placed', tx, ty);
        const q = sc.state.cq?.[k];
        delete C[k];
        if (sc.state.cq) delete sc.state.cq[k];
        if (BULKY[id]?.prey) { sc.unplace({ tile: [tx, ty], layer: 'placed', placed: id }); this.bones(tx, ty, sc, q); }
        sc.touched?.();
      }
    }
    if (!w?.deltas || !this.rotsWorld()) return;
    const work = [];   // (the chunks with a wheelbarrow's or a boat's things: barrow.js sweeps them after this loop, which it may add chunks to)
    for (const [key, d] of w.deltas) {
      if (d && (d.barrow || d.pushed || d.boatLoad || d.claim) && !key.startsWith('u:')) work.push(key);
      const C = d?.carcass;
      if (d && (d.cq || d.gut) && !key.startsWith('u:')) this.tidy(key, d);
      if (!C || key.startsWith('u:')) continue;   // (u:… are the caves' states)
      let stale = false;
      for (const [k, day] of Object.entries(C)) {
        const [tx, ty] = k.split(',').map(Number);
        if (!this.gone(day, tx + 0.5, ty + 0.5)) continue;
        const raw = w.ownAt('placed', tx, ty), id = raw && raw.split('@')[0];
        const q = d.cq?.[k];
        delete C[k];
        if (d.cq) delete d.cq[k];
        if (BULKY[id]?.prey) { w.unplace({ tile: [tx, ty], layer: 'placed', placed: id }); this.bones(tx, ty, w, q); }
        else stale = true;   // (its carcass was taken some other way: only the note goes)
      }
      if (stale) { const [cx, cy] = key.split(',').map(Number); w.touch(cx, cy); }
    }
    try { g.vehicles?.box?.rot((day, x, y) => this.gone(day, x, y, PLACE_TRUNK)); } catch (e) { reportFault(e, 'CarBox.rot'); }   // (and in the vehicles' bays: carbox.js)
    if (work.length && g.barrow) try { g.barrow.sweep(work); } catch (e) { reportFault(e, 'Barrow.sweep'); }
  }
  // (the records of what is no longer there, taken by an older game, and the old gut piles)
  tidy(key, d) {
    const now = this.now();
    let gone = false;
    for (const k of Object.keys(d.cq || {})) if (!(k in (d.carcass || {}))) { delete d.cq[k]; gone = true; }
    for (const [k, at] of Object.entries(d.gut || {})) if (!(now - at < GUT_TTL)) { delete d.gut[k]; gone = true; }
    if (gone) { const [cx, cy] = key.split(',').map(Number); this.game.world.note(cx, cy); }
  }
  // (cq: the record of the carcass: the arrows left in it lie there too)
  bones(tx, ty, sc, cq = null) {
    const n = 1 + (Math.random() < 0.5 ? 1 : 0), ar = cleanCq(cq)?.[3] || 0;
    for (let i = 0; i < ar; i++) this.game.gather.addDrop({ id: 'flecha', x: tx + 0.2 + Math.random() * 0.6, y: ty + 0.2 + Math.random() * 0.6, z: 2, vz: 20, t: 0, ttl: BONES_TTL, scene: sc });
    for (let i = 0; i < n; i++) this.game.gather.addDrop({ id: 'hueso', x: tx + 0.3 + Math.random() * 0.4, y: ty + 0.3 + Math.random() * 0.4, z: 2, vz: 20, t: 0, ttl: BONES_TTL, scene: sc });
  }

  // ---------- what the hands can do ----------
  // The hint below: { text, key } (the key on its label: Q, or none). In build mode, B's own hint (what it costs, why not)
  hint() {
    const g = this.game;
    if (!this.held || g.build?.on) return '';
    const p = g.player, sc = g.scene, item = noun('item', this.held);
    if (p?.mount) return { text: t('carry.tip_ride', { item }), key: 'Q' };   // (riding: Q puts it down beside the horse)
    // (rowing: Q puts it on the shore ahead only when there is one close; out on the water nothing, the bow's tip says it)
    if (p?.boat) return this.dropTile() ? { text: t('hud.tip.carry', { item }), key: 'Q' } : '';
    if (p && !p.boat && sc?.waterDepth && [0.6, 1, 1.4].some(d => sc.waterDepth(p.x + p.face.x * d, p.y + p.face.y * d) >= SWIM_IN || (sc === g.world && p.pondDeep?.(p.x + p.face.x * d, p.y + p.face.y * d, SWIM_IN)))) return { text: t('carry.no_swim'), key: '' };
    return { text: t('hud.tip.carry', { item }), key: 'Q' };
  }
  // A click with something in the arms (or the hands on the wheelbarrow): nothing (no punches, no picking by hand), and now
  // and then it says why
  handsFull(auto = false) {
    const now = this.game.time;
    if (!auto || now - this.saidAt > SAY_EVERY) { this.saidAt = now; this.say(t(this.game.barrow?.pushing ? 'barrow.hands_full' : 'carry.hands_full')); if (!auto) Audio.error(); }
  }
  // Mounting, getting in a boat, sitting, lying down, sleeping or going down a cave with it: first put it down (true:
  // refused). dropFirst: what the hint of those says meanwhile ('' if nothing stops it). kind: 'mount', 'boat' (rowing) and
  // 'cave' refuse only the wheelbarrow (a big thing rides on the horse, in the bow, and goes down caves as before); without
  // kind (sitting, the bed, a passenger's seat), the wheelbarrow or a big thing
  dropFirst(kind) {
    if (this.game.barrow?.pushing) return t('barrow.drop_first');
    if (this.game.cart?.rec && kind !== 'mount') return t('cart.get_down_first');   // (on a cart's bench: cart.js)
    if (kind === 'mount' || kind === 'boat' || kind === 'cave') return '';
    return this.held ? t('carry.drop_first', { item: noun('item', this.held) }) : '';
  }
  refuse(kind) {
    const why = this.dropFirst(kind);
    if (!why) return false;
    this.say(why);
    Audio.error();
    return true;
  }
  // E on a big thing on the ground: on the shoulder (X on a carcass: butcher it there). With the slot inventory
  // (?inventario=casillas), or in creative, picking it up gives its parts
  placedAction(o) {
    const id = o.placed, item = noun('item', id);   // (a noun: "the log", "la pieza de ciervo")
    const wait = this.notYours(o);
    if (wait) return { text: wait, run: () => { this.say(wait); Audio.error(); } };
    if (!this.bigNow) return { text: t('carry.take', { item }), run: () => this.take(o) };
    const why = this.cantTake();
    if (why) return { text: why, run: () => { this.say(why); Audio.error(); } };
    const q = BULKY[id].prey ? this.cqAt(o.tile) : null, G = this.gutting;
    if (G && G.k === String(o.tile) && G.sc === this.game.scene) return { text: t('carry.gutting', { item }), run: () => {}, alt: { text: t('carry.gut'), hold: G.need || GUT_S, run: () => {} } };
    const text = q ? t('carry.carry_stars', { item, stars: starText(starsOf(q, this.now())), kg: kgOf(id, q) }) : t('carry.shoulder', { item });
    return { text, run: () => this.take(o), alt: BULKY[id].sack ? { text: t('carry.sack_empty'), hold: HOLD_X, run: () => this.emptySack(o) } : !BULKY[id].prey ? null : q && !q[1] ? { text: t(bestKnife(this.game.inv) ? 'carry.gut_knife' : 'carry.gut'), hold: HOLD_X, run: () => this.gut(o) } : this.butcherAlt(o) };
  }
  // Phase 4: an empty sack filled with SACK_N of what you have most of, at the water mill or the silo (X held; null: no)
  sackFill(o) {
    const g = this.game;
    if (!this.bigNow || this.held || (o.placed !== 'noria' && o.placed !== 'windmill' && o.placed !== 'silo') || !(g.inv.count('grain_sack') > 0)) return null;
    const crop = SACKABLE.filter(c => g.inv.count(c) >= SACK_N).sort((a, b) => g.inv.count(b) - g.inv.count(a))[0];
    if (!crop) return null;
    return { text: t('carry.sack_fill', { n: SACK_N, item: ITEMS[crop].name.toLowerCase() }), hold: HOLD_X, run: () => {
      if (this.held || g.inv.count('grain_sack') < 1 || g.inv.count(crop) < SACK_N) { Audio.error(); return; }
      g.inv.remove('grain_sack', 1); g.inv.remove(crop, SACK_N);
      this.set('sack_' + crop);
      Audio.pickup();
      g.onSave?.();
    } };
  }
  // A sack put down, X held: into the backpack, and the empty sack too
  emptySack(o) {
    const g = this.game, why = this.notYours(o);
    if (why) { this.say(why); Audio.error(); return; }
    if (g.scene.unplace(o) === false) { Audio.error(); return; }
    this.forget(o.tile);
    const got = this.giveParts(o.placed);
    g.gather.float(got.map(([m, n]) => `+${n} ${ITEMS[m].name}`).join(' · '), '#fff3c0');
    Audio.pickup();
    g.onSave?.();
  }
  // E on a station with something in the arms: the bench saws the log, the kitchen butchers the carcass (null: nothing)
  stationAction(o) {
    const id = this.held, B = id && BULKY[id];
    if (!B) return null;
    if (B.saw && o.placed === 'banco') return { text: t('carry.saw'), run: () => this.convert(B.saw) };
    if (B.prey && o.placed === 'cocina') return { text: t('carry.butcher_here'), run: () => this.convert(kitchenList(id, this.cq, this.now())) };
    return null;
  }
  // Sold whole to Anselmo (talk.js): the money, and the arrows that were in it
  sellCarcass(price, then) {
    const g = this.game, ar = this.cq?.[3] || 0;
    if (!this.held || !(price > 0)) return null;
    if (isGame(this.held) && starsOf(this.cq, this.now()) >= 3) g.gossip?.news('big_game', 'anselmo', BULKY[this.held].prey);   // (he tells the whole bar: gossip.js)
    g.huntcode?.used(this.cq);
    this.set(null);
    g.addMoney(price);
    g.stats?.add('ventas', price);
    if (ar) { const left = g.inv.add('flecha', ar); if (left) g.gather.throwOut('flecha', left); }
    g.gather.float(`+${fmt.money(price)}`, '#ffe08a');
    Audio.pickup();
    g.onSave?.();
    return then?.();
  }
  // Why it cannot go in the arms here ('' if it can): riding, rowing, as a passenger, swimming, sitting or lying down
  cantTake() {
    const p = this.game.player;
    if (!p) return '';
    if (p.mount || p.boat || p.aboard) return t('carry.not_riding');
    return p.swim || p.pose ? t('carry.cant_take_here') : '';
  }
  take(o) {
    const g = this.game, p = g.player, sc = g.scene;
    if (!p || g.gamemode === 'spectator') return;
    if (this.held || (this.bigNow && this.handsId())) { this.say(t('carry.hands_full')); Audio.error(); return; }
    const why = this.notYours(o) || (this.bigNow && this.cantTake());
    if (why) { this.say(why); Audio.error(); return; }
    const day = this.dayAt(o.tile), cq = this.cqAt(o.tile);
    if (sc.unplace(o) === false) { Audio.error(); return; }
    this.forget(o.tile);
    if (this.bigNow) this.set(o.placed, Number.isFinite(day) ? this.dayOf(day) : BULKY[o.placed].prey ? this.today() : null, cq);
    else this.giveParts(o.placed, cq);
    Audio.pickup();
    g.onSave?.();
  }
  // What it becomes at the station, into the backpack
  convert(list) {
    const g = this.game, id = this.held;
    if (!id) return;
    if (BULKY[id].prey) g.huntcode?.used(this.cq);   // (a clean kill, used: huntcode.js)
    this.set(null);
    const sum = new Map();   // (the same thing twice, the most and the extra: one notice, "+3 Bone")
    for (const [m, n] of list) sum.set(m, (sum.get(m) || 0) + n);
    const got = [];   // (all of it in one notice: four at a time at most, and a new recipe would push one out)
    for (const [m, n] of sum) { const left = g.inv.add(m, n); if (left) g.gather.throwOut(m, left); got.push(`+${n} ${ITEMS[m].name}`); }
    g.gather.float(got.join(' · '), '#fff3c0');
    if (BULKY[id].prey) g.body?.butchered();   // (butchering leaves blood and dirt on you: Plan E §2.3)
    if (BULKY[id].saw) g.gather.chips(g.player.x + g.player.face.x, g.player.y + g.player.face.y, 'wood', 14);
    Audio.craft();
    g.onSave?.();
  }
  // X held on a hunted carcass on the ground (Plan R3-3): GUT_S seconds there, without moving, and it is gutted: lighter, its
  // meat keeps, and a gut pile stays beside it (d.gut, gone in a day). Leaving loses nothing
  gut(o) {
    const g = this.game, p = g.player, wait = this.notYours(o);
    if (wait) { this.say(wait); Audio.error(); return; }
    if (!p || this.held || this.gutting || p.pose || p.swim || this.cqAt(o.tile)?.[1] !== 0) return;
    g.body?.stopScrub?.(); g.needs?.stopDrinking?.();   // (one crouch at a time)
    const dx = o.x - p.x, dy = o.y - p.y, l = Math.hypot(dx, dy);
    p.stop();
    if (l > 0.05) { p.face = { x: dx / l, y: dy / l }; p.dir = [dx, dy]; }
    // (need: the seconds it takes, less with a knife carried: knives.js)
    this.gutting = { k: String(o.tile), tile: o.tile, o, sc: g.scene, x: p.x, y: p.y, t: 0, beat: 0, crouch: !!p.crouch, need: bestKnife(g.inv)?.k.gut || GUT_S };
    p.crouch = true;   // (st.cr shows it to the others)
  }
  gutTick(dt) {
    const G = this.gutting;
    if (!G) return;
    const g = this.game, p = g.player, off = why => { this.gutting = null; if (p && !p.swim) p.crouch = G.crouch; hud.promptHold('X', -1); if (why) this.say(t(why)); };
    if (!p || g.scene !== G.sc || g.mode !== 'play' || g.busy || g.gamemode === 'spectator' || this.held || p.mount || p.swim || p.pose || keys.up || keys.down || keys.left || keys.right || keys.space || Math.hypot(p.x - G.x, p.y - G.y) > GUT_AWAY) { off(p && g.scene === G.sc && g.mode === 'play' && !g.busy ? 'carry.gut_left' : ''); return; }
    const q = this.cqAt(G.tile), raw = G.sc.ownAt?.('placed', ...G.tile) ?? G.sc.at?.('placed', ...G.tile);
    if (!q || q[1] || !raw || String(raw).split('@')[0] !== G.o.placed) { off(''); return; }   // (taken, or gutted by someone else)
    G.t += dt;
    if (!p.emote && g.social?.canEmote?.(p)) g.social.emote(p, 'scrub');   // (both hands at work)
    if ((G.beat -= dt) <= 0) { G.beat = 1.1; Audio.noiseHit(260, 0.12, 0.12); g.gather.chips(G.o.x, G.o.y, 'dirt', 3); }
    hud.promptHold('X', Math.min(1, G.t / G.need));
    if (G.t < G.need) return;
    hud.promptHold('X', 1, true);
    this.gutting = null; p.crouch = G.crouch;
    const now = Math.round(this.now()), r = [...q];
    r[1] = now; if (warmAt(g, G.o.x, G.o.y)) r[6] |= F.WARM_GUT;
    this.setCq(G.tile, r);
    const at = this.gutSpot(G.tile), P = this.mapOf(at, 'gut', true);
    if (P) P[String(at)] = now;
    if (G.sc === g.world) { const c = v => Math.floor(v / CHUNK); g.world.touch(c(G.tile[0]), c(G.tile[1])); if (c(at[0]) !== c(G.tile[0]) || c(at[1]) !== c(G.tile[1])) g.world.note(c(at[0]), c(at[1])); } else G.sc.touched?.();
    g.body?.butchered();
    this.knifeWear(G.need < GUT_S ? KNIFE_WEAR : 0, G.o.placed);
    Audio.noiseHit(180, 0.2, 0.35);
    const s = starsOf(r, now), why = s < 3 ? whyOf(r, now) : '';
    g.gather.float(`${starText(s)} ${t(`hunt.quality.${s}`)}${why ? ` · ${t(`hunt.quality.why.${why}`)}` : ''}`, '#ffe08a');
    hud.toast(t('carry.gutted'));
    g.onSave?.();
  }
  // Where the gut pile lies: a free tile by the carcass, away from you; its own if none
  gutSpot([tx, ty]) {
    const g = this.game, p = g.player, sc = g.scene, free = ([x, y]) => !(sc.water?.(x + 0.5, y + 0.5)) && !sc.wall?.(x, y) && !sc.ownAt?.('placed', x, y) && !(Math.floor(p.x) === x && Math.floor(p.y) === y);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => [tx + i, ty + j]).sort((a, b) => Math.hypot(b[0] + 0.5 - p.x, b[1] + 0.5 - p.y) - Math.hypot(a[0] + 0.5 - p.x, a[1] + 0.5 - p.y)).find(free) || [tx, ty];
  }
  // X held on a carcass on the ground (a hunted one, once gutted): butchered there, the least of each (by its stars, quality.js)
  // With a knife carried it is quick and clean (one more piece of meat); with the bare hands slow and torn (one less, never
  // none). ?cuchillos=0: as before, the same either way
  butcherAlt(o) {
    if (!KNIVES_ON) return { text: t('carry.butcher'), hold: HOLD_X, run: () => this.butcher(o) };
    const k = bestKnife(this.game.inv);
    return { text: t(k ? 'carry.butcher_knife' : 'carry.butcher_hand'), hold: k ? HOLD_X : BUTCHER_HAND_S, run: () => this.butcher(o) };
  }
  butcher(o) {
    const g = this.game, B = BULKY[o.placed], wait = this.notYours(o);
    if (wait) { this.say(wait); Audio.error(); return; }
    const cq = this.cqAt(o.tile);
    if (!B?.prey || g.scene.unplace(o) === false) return;
    this.forget(o.tile);
    const drops = fieldDrops(o.placed, cq, this.now());
    if (KNIVES_ON) {   // (the meat: B.drops' first, knives.js)
      const d = bestKnife(g.inv) ? 1 : -1, m = drops.find(e => e[0] === B.drops[0][0]);
      if (m) { m[1] = Math.max(1, m[1] + d); m[2] = Math.max(1, m[2] + d); }
    }
    g.gather.spawnDrops(o, { drops });
    g.huntcode?.used(cq);   // (a clean kill, used: huntcode.js)
    g.gather.chips(o.x, o.y, 'dirt', 14);
    g.body?.butchered();
    this.knifeWear(1, o.placed);
    Audio.noiseHit(180, 0.2, 0.35);
    g.onSave?.();
  }
  // The knife carried wears n uses with the field's work (knives.js; none carried, or ?cuchillos=0: nothing)
  // (id: the carcass, its hide and its size: a cow blunts it more than a goat)
  knifeWear(n, id) {
    const g = this.game, B = BULKY[id];
    if (n && B?.prey) n = workUses(n, bodyMat(B.prey), B.kg / GUT_KG);
    for (let i = 0; i < n; i++) { const k = bestKnife(g.inv); if (!k) return; g.gather.wearOut(k.slot); }
  }
  // Q (only Q: E always does what it says, never drops it): put it down in front, or on the tile the cursor points at if
  // it is close
  drop() {
    const g = this.game, p = g.player;
    if (!this.held || !p || g.busy || g.mode !== 'play') return false;
    const tile = this.dropTile();
    if (!tile) { this.say(t('carry.cant_here')); Audio.error(); return false; }
    const rolls = g.loosebig?.letGo(tile);   // (on a slope or over an edge: where it stops, and its way there; loosebig.js)
    this.putAt(rolls ? rolls.to : tile);
    if (rolls) g.loosebig.start(rolls);
    Audio.place();
    if (g.scene === g.world) g.wildlife?.noise(p.x, p.y, EVENT.drop);   // (a thud the wild animals hear)
    g.onSave?.();
    return true;
  }
  // Where it goes down: the tile pointed at (if close), the one in front and, only if that one is in reach, its sides.
  // Never where you stand, behind a wall or a closed door (reached), or in a doorway or right before or after one (it
  // would block the way in)
  dropTile(player = this.game.player) {
    const g = this.game, p = g.player, sc = g.scene, id = this.held, px = Math.floor(p.x), py = Math.floor(p.y);
    const seen = ([x, y]) => this.reached(p, x + 0.5, y + 0.5);
    const door = ([x, y]) => !!sc.doorNear?.(x + 0.5, y + 0.5, 1.05);
    const ok = q => !(player && q[0] === px && q[1] === py) && seen(q) && !door(q) && !!sc.canPlace?.(q[0], q[1], id, player);
    const at = (a, s) => [Math.floor(p.x + p.face.x * a + p.face.y * s), Math.floor(p.y + p.face.y * a - p.face.x * s)];
    // (riding: beside the horse, then behind it; rowing: on the shore ahead, 2.5 m at most)
    if (p.mount) return [at(0, 1.1), at(0, -1.1), at(-1.4, 0), at(-1.1, 1.1), at(-1.1, -1.1)].find(ok) || null;
    if (p.boat) return [1.1, 1.6, 2.1, 2.5].map(a => at(a, 0)).find(ok) || null;
    const out = [], mt = g.mouse?.in ? g.mouseTile() : null, fx = Math.floor(p.x + p.face.x * 1.1), fy = Math.floor(p.y + p.face.y * 1.1);
    if (mt && Math.hypot(mt[0] + 0.5 - p.x, mt[1] + 0.5 - p.y) <= 2.5) out.push(mt);
    out.push([fx, fy]);
    if (seen([fx, fy]) && !sc.wall?.(fx, fy)) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) out.push([fx + i, fy + j]);
    return out.find(ok) || null;
  }
  // Is a point reached from the player without a wall or a closed door between? (the world says it; a cave, its walls)
  reached(p, x, y) {
    const sc = this.game.scene;
    if (sc.reaches) return sc.reaches(p.x, p.y, x, y);
    if (!sc.blocked) return true;
    for (let i = 1; i <= 6; i++) { const k = i / 6; if (sc.blocked(p.x + (x - p.x) * k, p.y + (y - p.y) * k)) return false; }
    return true;
  }
  putAt([tx, ty]) {
    const g = this.game, p = g.player, sc = g.scene, id = this.held;
    if (BULKY[id].prey) this.setDay([tx, ty], this.day ?? this.today());
    if (BULKY[id].prey) this.setCq([tx, ty], this.cq);
    sc.place(tx, ty, id, Math.abs(p.face.x) > Math.abs(p.face.y) ? 0 : 1);
    this.set(null);
  }
  // (the day of a carcass: in the world by the chunk, d.carcass, which goes by the network and in the save like d.mown;
  // in a cave, in its own state, saved with it)
  daysOf(tile, create) { return this.mapOf(tile, 'carcass', create); }
  mapOf([tx, ty], f, create) {
    const g = this.game, w = g.world, sc = g.scene;
    if (sc === w) { const d = w.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), create); return d && (create ? (d[f] ||= {}) : d[f]); }
    const st = sc?.state;
    return st && (create ? (st[f] ||= {}) : st[f]);
  }
  now() { return this.game.days?.now ?? Date.now(); }
  // The record of a hunted carcass on a tile (quality.js), or null: its own (of the day it has), not one left by another
  cqAt(tile) {
    const q = qualityOn() ? cleanCq(this.mapOf(tile, 'cq', false)?.[String(tile)]) : null;
    return q && dayOfCq(q) >= this.dayAt(tile) ? q : null;   // (a day to come is noted as today: dayOf)
  }
  setCq(tile, q) {
    const C = this.mapOf(tile, 'cq', !!q);
    if (!C) return;
    if (q) C[String(tile)] = q; else delete C[String(tile)];
  }
  dayAt(tile) { return this.daysOf(tile, false)?.[String(tile)] ?? null; }
  setDay(tile, day) {
    const C = this.daysOf(tile, day !== null);
    if (!C) return;
    if (day === null) delete C[String(tile)]; else C[String(tile)] = day;
    if (this.game.scene !== this.game.world) this.game.scene.touched?.();
  }
  // A big thing gone from a tile: its day, its axe blows and who got it
  forget(tile) {
    this.setDay(tile, null); this.setCq(tile, null); this.splits.delete(String(tile)); this.woods.delete(String(tile));
    const P = this.picks(tile, false);
    if (P) delete P[String(tile)];
  }
  // Playing together, a felled log or a hunted carcass is only for whoever got it for MINE_FIRST seconds, as what breaks
  // leaves (live.js mayTake): its chunk notes who and when (d.firstPick: { "x,y": [player, world clock] }), which goes by
  // the network with the chunk. Two pressing E at the same moment is the same race as with the drops. Alone: nothing
  picks(tile, create) {
    const w = this.game.world, d = w?.delta?.(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK), create);
    return d && (create ? (d.firstPick ||= {}) : d.firstPick);
  }
  markMine(tile) {
    const g = this.game, w = g.world;
    if (!g.live?.joined || g.scene !== w || !Profile.id) return;
    const P = this.picks(tile, true), now = w.clock || 0;
    for (const [k, [, at]] of Object.entries(P)) if (!(now - at < PICK_KEEP)) delete P[k];
    P[String(tile)] = [Profile.id, Math.round(now * 10) / 10];
  }
  // The same for another player's id, and also alone (a boat's big thing put on the shore for its owner: see toShore)
  markFor(tile, id) {
    const w = this.game.world;
    if (!id || !w) return;
    const P = this.picks(tile, true), now = w.clock || 0;
    for (const [k, [, at]] of Object.entries(P)) if (!(now - at < PICK_KEEP)) delete P[k];
    P[String(tile)] = [id, Math.round(now * 10) / 10];
  }
  // (whoever decides) Is that tile's big thing still only for someone else than by? (a guest's request to load it: barrow.js)
  reservedFor(tile, by) {
    const w = this.game.world, m = this.picks(tile, false)?.[String(tile)];
    if (!Array.isArray(m) || m[0] === by) return false;
    const age = (w.clock || 0) - m[1];
    return age >= -MINE_FIRST && age < MINE_FIRST;
  }
  // '' if you may take it; if not, why (for the hint and the notice)
  notYours(o) {
    const g = this.game, w = g.world;
    const lot = o?.tile ? g.lots?.why?.(o.tile[0], o.tile[1]) : '';   // (on somebody else's plot: lots.js; also alone)
    if (lot) return lot;
    if (!g.live?.joined || g.scene !== w || !o?.tile) return '';
    const m = this.picks(o.tile, false)?.[String(o.tile)];
    if (!Array.isArray(m) || m[0] === Profile.id) return '';
    const age = (w.clock || 0) - m[1];
    if (!(age >= -MINE_FIRST && age < MINE_FIRST)) return '';   // (also a clock far off: it is free)
    const name = g.live.nameOf?.(m[0]);
    return name ? t('carry.first_pick', { name }) : t('carry.first_pick_anon');
  }

  // ---------- where they come from ----------
  // A tree felled with the weight inventory: its log, lying where the tree falls (away from you), instead of the wood; the
  // fruit and the seeds as always. Tried: one tile on in that direction, the tree's own, and the two to the sides (never
  // where you stand). Playing together, the game of whoever fells it places it (a change of the chunk, as any other).
  // false: as before (no room, the slot inventory, or creative)
  // way: [x, y], the way it fell (felling.js); the log lies along it, clear of the stump
  felled(o, rule, way = null) {
    const g = this.game, p = g.player, sc = g.scene;
    if (!this.bigNow || sc !== g.world || !p || !LOG_TREES.has(o.kind)) return false;
    let dx = o.x - p.x, dy = o.y - p.y;
    const l = Math.hypot(dx, dy);
    if (way) [dx, dy] = way;
    else if (l < 0.05) { dx = p.face.x; dy = p.face.y; } else { dx /= l; dy /= l; }
    const sx = Math.round(dx), sy = Math.round(dy), ox = Math.floor(o.x), oy = Math.floor(o.y);
    const tile = [...(way ? [[ox + 2 * sx, oy + 2 * sy]] : []), [ox + sx, oy + sy], [ox, oy], [ox - sy, oy + sx], [ox + sy, oy - sx]].find(([x, y]) => sc.canPlace(x, y, 'log', p));
    if (!tile) return false;
    this.markMine(tile);
    sc.place(...tile, 'log', Math.abs(dx) > Math.abs(dy) ? 0 : 1);
    this.woods.set(String(tile), o.kind);
    const rest = rule.drops.filter(([id]) => id !== 'madera');
    if (rest.length) g.gather.spawnDrops(o, { ...rule, drops: rest });
    return true;
  }
  // A hunted adult deer, boar, cow, sheep, goat or pig leaves its carcass where it fell (or next to it). Playing together,
  // it is placed by the game of whoever hunted it (hunt.js reward: the host tells the hunter). false: as before
  // cq: its record (quality.js)
  hunted(type, x, y, female = false, cq = null) {
    const g = this.game;
    if (!this.bigNow || g.scene !== g.world) return false;
    return this.placeCarcass(type, x, y, g.live?.joined ? Profile.id || null : null, female, cq);
  }
  // A carcass in the world chunk at (x, y) or on a free tile next to it, whatever scene this game is in (the host may be in
  // a cave; the world server has no player), with its day (it rots from today) and, with forId, reserved for that player
  // for MINE_FIRST seconds, as every kill. hunted() uses it for a normal kill; hunt.js bledOut for an animal that bled out
  // (Plan G §3.2). The caller decides whether big things exist (bigNow). false: nothing placed (no carcass for that
  // animal, or no room)
  placeCarcass(type, x, y, forId = null, female = false, cq = null) {
    const g = this.game, w = g.world, id = (female && CARCASS_OF[type + ':f']) || CARCASS_OF[type];
    if (!id || !w || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const tx = Math.floor(x), ty = Math.floor(y), who = g.scene === w ? g.player || null : null;
    const tile = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].map(([i, j]) => [tx + i, ty + j]).find(([a, b]) => w.canPlace(a, b, id, who));
    if (!tile) return false;
    // (its day by the world chunk, d.carcass, as daysOf does in the world: not by the scene this game is in)
    const d = w.delta(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK), true);
    (d.carcass ||= {})[String(tile)] = cq ? dayOfCq(cq) : this.today();
    if (cq && isGame(id)) (d.cq ||= {})[String(tile)] = cq; else if (d.cq) delete d.cq[String(tile)];
    if (forId) this.markFor(tile, forId);
    w.place(...tile, id, Math.floor(Math.random() * 4));
    return true;
  }
  // Splitting a log on the ground with the axe (a target of gather.js: a click, SPLIT_HITS blows)
  target(p, held, def) {
    if (!this.bigNow || this.held || def?.tool !== 'hacha') return null;
    const o = this.aimedLog(p);
    return o ? { label: t('carry.split'), ok: true, auto: true, use: () => this.split(o) } : null;
  }
  aimedLog(p) {
    const g = this.game;
    if (g.mouse) { const a = g.aimed(); return a?.kind === 'placed' && a.o.placed === 'log' ? a.o : null; }
    return (g.scene.placedNear?.(p.x, p.y, 1.7) || []).find(o => o.placed === 'log') || null;
  }
  // (the axe's gesture on the click, facing the log; the blow when the edge comes down on it: gather.js strikeAt, plan U1)
  split(o) {
    const g = this.game, G = g.gather, wait = this.notYours(o), slot = g.inv.selected;
    G.cooldown = COOLDOWN;
    if (wait) { if (g.time - this.saidAt > SAY_EVERY) { this.saidAt = g.time; this.say(wait); Audio.error(); } return; }
    G.faceUse(o.x, o.y);
    G.strikeAt(g.inv.held?.id || null, () => this.chop(o, slot), undefined, 'golpe');   // (down to the log on the ground, not into a trunk)
  }
  // (the log still lying there: not split or taken meanwhile)
  chop(o, slot) {
    const g = this.game, k = String(o.tile), raw = g.scene.at?.('placed', ...o.tile);
    if (!raw || String(raw).split('@')[0] !== 'log' || !g.gather.spend('hacha', slot, harvestMat(this.woods.get(k)) || 'softwood')) return;   // (oak wears the edge more than pine; not known, one use)
    const n = (this.splits.get(k) || 0) + 1;
    g.gather.chips(o.x, o.y, 'wood');
    Audio.chop();
    if (n < SPLIT_HITS) { this.splits.set(k, n); return; }
    this.splits.delete(k); this.woods.delete(k);
    if (g.scene.unplace(o) === false) return;
    // (the felling skill's extra, rolled here: the log does not keep it)
    g.gather.spawnDrops(o, { drops: BULKY.log.field.map(([m, q]) => [m, q, q]) }, Math.random() < (g.skills?.bonus('tala') || 0));
    g.gather.chips(o.x, o.y, 'wood', 16);
    g.skills?.gain('tala', 1);
    Audio.fell();
    g.onSave?.();
  }

  // ---------- other moments ----------
  // Dying: what the arms carry stays where you fell (on your tile or one next to it; if none, its parts, as the rest)
  onDeath(ttl) {
    if (!this.held) return;
    const g = this.game, p = g.player, sc = g.scene, id = this.held, tx = Math.floor(p.x), ty = Math.floor(p.y);
    const tile = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => [tx + i, ty + j]).find(([a, b]) => sc.canPlace?.(a, b, id, null));
    if (tile) { this.putAt(tile); return; }
    const parts = partsList(id, this.cq, this.now());
    this.set(null);
    for (const [m, n] of parts) g.gather.addDrop({ id: m, count: n, x: p.x, y: p.y, z: 4, vz: 30, t: 0, scene: sc, sceneKey: g.sceneKey?.(sc), ttl });
  }
  // Creative or spectator with something in the arms: creative has no big things (its parts, to the backpack); the
  // spectator touches nothing (put down, or its parts)
  onMode(gm) {
    if (!this.held || this.owner !== this.game.player || gm === 'survival') return;
    const id = this.held, tile = gm === 'spectator' ? this.dropTile() : null;
    if (tile) { this.putAt(tile); return; }
    const cq = this.cq;
    this.set(null);
    this.giveParts(id, cq);
  }
  // What did not fit of an older game (WeightInventory.overflow): in a sack (a chest that goes once it is emptied) on the
  // nearest free tile within 3 that is reached from you. More than a sack holds: another one later. true: one went down
  dropOverflow() {
    const g = this.game, p = g.player, sc = g.scene, inv = g.inv;
    if (!p || !sc?.place || !sc.canPlace || !sc.chestAt || g.gamemode === 'spectator' || p.mount || p.boat || p.aboard) return false;
    const tx0 = Math.floor(p.x), ty0 = Math.floor(p.y);
    let tile = null;
    // (first where you could put it yourself; then, in the village (its paths and squares take nothing a player builds),
    // any free tile too: the sack is only for a while, and the things in it are yours)
    for (const any of [false, true]) {
      const was = sc.buildAnywhere;
      if (any) sc.buildAnywhere = true;
      try {
        for (let r = 1; r <= 3 && !tile; r++) for (let j = -r; j <= r && !tile; j++) for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const tx = tx0 + i, ty = ty0 + j;
          if (sc.canPlace(tx, ty, SACK, p) && this.reached(p, tx + 0.5, ty + 0.5)) { tile = [tx, ty]; break; }
        }
      } finally { sc.buildAnywhere = was; }
      if (tile) break;
    }
    if (!tile) return false;
    sc.place(tile[0], tile[1], SACK, 0);
    const chest = sc.chestAt(...tile);
    if (!Array.isArray(chest)) { sc.unplace?.({ tile, layer: 'placed', placed: SACK }); return false; }
    const rest = [];
    for (const o of inv.overflow) { const j = chest.findIndex(x => !x); if (j >= 0) chest[j] = { ...o }; else rest.push(o); }
    inv.overflow = rest; inv.changed();
    sc.chestTouched?.(...tile);
    hud.toast(t('carry.overflow_sack'), 'warn');
    Audio.place();
    g.onSave?.();
    return true;
  }
  // A sack's window closed: emptied, it goes (ui/chest.js)
  sackClosed(sc, tile) {
    if (!sc?.ownAt || !tile || !sc.chestAt) return;
    if (parsePlaced(sc.ownAt('placed', ...tile) || '')[0] !== SACK || sc.chestAt(...tile)?.some(Boolean)) return;
    sc.unplace({ tile, layer: 'placed', placed: SACK });
  }
  // For the network (live.js, st.ca): only when carrying something, or pushing the wheelbarrow (its model key)
  state() {
    if (this.game.gamemode === 'spectator') return undefined;
    return this.game.barrow?.pushing || this.held || this.handsId() || this.parcel() || undefined;
  }

  // ---------- a big thing in a boat (crew.js; PLAN-C2 §4) ----------
  // The boats have no owner: a boat with a big thing in it belongs, while it is there, to whoever brought it (its owner) and
  // their partner. d.boatLoad[boat] = [id, owner, day, x, y, n, cq?], with n in d.boats[boat][3] too: only then is it that boat's
  // (a boat's id is its place, rounded: another moored there later does not get an old one)
  loadOf(b) {
    const w = this.game.world, d = b && w?.delta(Math.floor(b.x / CHUNK), Math.floor(b.y / CHUNK)), L = d?.boatLoad?.[b.id], n = d?.boats?.[b.id]?.[3];
    return Array.isArray(L) && BULKY[L[0]] && n && L[5] === n ? { id: L[0], owner: L[1], day: L[2] ?? null, x: L[3], y: L[4], n, cq: cleanCq(L[6]), raw: L } : null;
  }
  mineOrPartner(owner) { return !owner || owner === (Profile.id || 'me') || !!this.game.social?.isPartnerId?.(owner); }
  // Someone else's big thing in it: nobody else boards it or takes it apart meanwhile (the text; '' if you may)
  boatGuardText(b) { const L = this.loadOf(b); return L && !this.mineOrPartner(L.owner) ? t('boat.loaded_other', { item: noun('item', L.id) }) : ''; }
  boatGuard(b) { const why = this.boatGuardText(b); if (!why) return false; this.say(why); Audio.error(); return true; }
  // Diving off a boat while rowing with it: it stays in the boat, moored (id, n: crew.js dive)
  toBoat(boatId, n, x, y, quiet = false) {
    const g = this.game, w = g.world, id = this.held;
    if (!id || !w) return;
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), d = w.delta(cx, cy, true);
    (d.boatLoad ||= {})[boatId] = [id, Profile.id || 'me', this.day ?? null, Math.round(x * 100) / 100, Math.round(y * 100) / 100, n, ...(this.cq ? [this.cq] : [])];
    this.set(null);
    w.touch(cx, cy);
    if (!quiet) hud.toast(t('carry.on_boat_left', { item: noun('item', id) }));
  }
  // Boarding (or taking apart: shoreOnly) a moored boat with a big thing in it (L: loadOf, read before unmooring): its owner,
  // with empty arms, gets it back (in the bow); otherwise it goes on the shore for its owner. Playing together as a guest,
  // a request: it reaches the arms only with the host's ok (barrow.js resolve)
  fromBoat(b, shoreOnly = false, L = this.loadOf(b)) {
    const g = this.game, w = g.world;
    if (!L || !w) return;
    const arms = !shoreOnly && L.owner === (Profile.id || 'me') && !this.held && this.bigNow;
    if (g.barrow?.guest()) {
      g.barrow.claim('boat', `${wrapIndex(Math.floor(b.x / CHUNK), CHUNK)},${Math.floor(b.y / CHUNK)}`, { boat: b.id, n: L.n, to: arms ? 'arms' : 'shore' }, v => {
        if (!v?.ok) return;
        if (arms) { if (!this.held) this.set(v.id || L.id, v.day ?? L.day, L.cq); else this.toShore([v.id || L.id, L.owner, v.day ?? L.day, b.x, b.y, 0, L.cq], b.x, b.y); }
        else if (v.parts) { this.giveParts(v.id || L.id, L.cq); hud.toast(t('carry.to_parts', { item: noun('item', L.id) })); }   // (no land near: its parts, to you)
        else hud.toast(t('carry.to_shore', { item: noun('item', L.id) }));
      });
      return;
    }
    const cx = Math.floor(b.x / CHUNK), cy = Math.floor(b.y / CHUNK), d = w.delta(cx, cy);
    if (d?.boatLoad) delete d.boatLoad[b.id];
    w.touch(cx, cy);
    if (arms) { this.set(L.id, L.day, L.cq); return; }
    hud.toast(t(this.toShore(L.raw, b.x, b.y) ? 'carry.to_shore' : 'carry.to_parts', { item: noun('item', L.id) }));
  }
  // A big thing on the shore near (x, y), for its owner (L: [id, owner, day…]): the nearest land tile in rings of up to 8; if
  // there is none, its parts to whoever does it here (local) or as drops where it was. Never lost. true: on land
  toShore(L, x, y, local = true) {
    const g = this.game, id = L?.[0];
    if (!BULKY[id] || !g.world || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (this.toLand(L, x, y)) return true;
    if (local && g.player) this.giveParts(id, cleanCq(L[6]));
    else for (const [m, n] of partsList(id, cleanCq(L[6]), this.now())) g.gather?.addDrop({ id: m, count: n, x, y, z: 4, vz: 30, t: 0, scene: g.world });
    return false;
  }
  // (only the land: false, and nothing done, if there is none within 8)
  toLand(L, x, y) {
    const w = this.game.world, id = L?.[0];
    if (!BULKY[id] || !w || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const tx0 = Math.floor(x), ty0 = Math.floor(y);
    for (let r = 0; r <= 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const tx = tx0 + i, ty = ty0 + j;
      if (!w.canPlace(tx, ty, id, null)) continue;
      const day = Number.isFinite(L[2]) ? L[2] : BULKY[id].prey ? this.today() : null;
      if (day !== null) { const d = w.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true); (d.carcass ||= {})[`${tx},${ty}`] = day; const q = cleanCq(L[6]); if (q && isGame(id)) (d.cq ||= {})[`${tx},${ty}`] = q; else if (d.cq) delete d.cq[`${tx},${ty}`]; }
      if (L[1] && L[1] !== 'me') this.markFor([tx, ty], L[1]);
      w.place(tx, ty, id, 0);
      return true;
    }
    return false;
  }

  // ---------- the site pile (PLAN-construccion-realista §1.3) ----------
  // The pile a piece at (x, y) is paid from: the nearest you would open within PILE_R of it, as { o, c, d }; null: none, it
  // is paid as always (the backpack, the chests near you)
  pileFor(x, y) {
    const g = this.game, sc = g.scene;
    if (!PILE_ON || !this.on || g.admin || g.inv.infinite || !sc?.placedNear || sc !== g.world) return null;
    let best = null, bd = Infinity;
    for (const o of sc.placedNear(x, y, PILE_R)) {
      if (o.placed !== 'site_pile' || o.fixed || o.unknown || g.chestlock?.busy(o.tile) || foreignAt(g, o)) continue;
      const c = sc.chestAt?.(...o.tile), d = Math.hypot(o.x - x, o.y - y);
      if (c && d < bd) { bd = d; best = { o, c, d: 0 }; }
    }
    return best;
  }
  // What a pile pays from: itself, and what was brought beside it, a wheelbarrow or a cart parked by it and the boot of a
  // vehicle of yours (the nearest first: the pile)
  pileSources(P) {
    const g = this.game, sc = g.scene, out = [P];
    for (const o of sc.placedNear(P.o.x, P.o.y, PILE_BY)) {
      if (!vehicleOf(o.placed) || o.fixed || o.unknown || g.chestlock?.busy(o.tile) || foreignAt(g, o)) continue;
      const c = sc.chestAt?.(...o.tile);
      if (c) out.push({ o, c, d: 1 + Math.hypot(o.x - P.o.x, o.y - P.o.y) });
    }
    if (g.vehicles?.box) out.push(...g.vehicles.box.payable(P.o.x, P.o.y, PILE_BY + 2).map(q => ({ ...q, d: 2 + q.d })));
    return out;
  }
  // How many of each thing there are in some sources
  countIn(list) { const n = new Map(); for (const { c } of list) for (const s of c) if (s && ITEMS[s.id] && plain(s)) n.set(s.id, (n.get(s.id) || 0) + s.n); return n; }
  // Unload on to the pile what you carry of the given things (the materials of building): as many as fit. → [[id, n]…]
  unloadOnto(P, ids) {
    const g = this.game, inv = g.inv, c = P.c, moved = [];
    for (const id of ids) {
      let n = inv.count(id), put = 0;
      const max = ITEMS[id]?.stack || 64;
      if (!n) continue;
      for (let i = 0; i < c.length && n > 0; i++) { const s = c[i]; if (s && s.id === id && plain(s) && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; put += k; } }
      for (let i = 0; i < c.length && n > 0; i++) if (!c[i]) { const k = Math.min(n, max); c[i] = { id, n: k }; n -= k; put += k; }
      if (put) { inv.remove(id, put); moved.push([id, put]); }
    }
    if (moved.length) { g.scene.chestTouched(...P.o.tile); this.near = null; }
    return moved;
  }

  // ---------- building and crafting from the chests nearby ----------
  // The chests you would open with E (never a neighbor's), within BUILD_STATION_REACH: [{ o, c }], the nearest first. Also
  // the saddlebags of your (or your partner's) horse that this game may write now (Plan F §1.8, saddlebags.js canTouch):
  // { o: { tile: null, placed: 'alforjas', horse }, c: its bags }
  chests() {
    const g = this.game, p = g.player, sc = g.scene, out = [];
    if (!p || !sc?.placedNear) return out;
    for (const o of sc.placedNear(p.x, p.y, BUILD_STATION_REACH)) {
      if (!CHESTS[o.placed] || o.fixed || o.unknown || g.chestlock?.busy(o.tile)) continue;   // (another player has its window open: chestlock.js)
      if (foreignAt(g, o)) continue;   // (on somebody else's plot, or in a house for sale: not yours to pay from. lots.js)
      const c = sc.chestAt?.(...o.tile);
      if (c) out.push({ o, c, d: Math.hypot(o.x - p.x, o.y - p.y) });
    }
    if (g.saddlebags) for (const { a, d } of g.saddlebags.nearby(p.x, p.y, BUILD_STATION_REACH)) out.push({ o: { tile: null, placed: 'alforjas', x: a.x, y: a.y, horse: a }, c: a.bags, d });
    if (g.vehicles?.box && sc === g.world) out.push(...g.vehicles.box.payable(p.x, p.y, BUILD_STATION_REACH));   // (the boot of an ours vehicle: { o: { vbox: its id }, c: its stacks }, carbox.js)
    return out.sort((a, b) => a.d - b.d);   // (placedNear does not sort them)
  }
  // How many of a thing there are to build or craft with: in the backpack and, with the weight inventory, in the chests nearby.
  // Asked every frame, so the chests are counted again at most twice a second, or at once when the backpack changes (a
  // chest window moves things both ways) or you move; fresh: counted now (to pay: what another player took meanwhile)
  // ok: which of its stacks count (catch.js; by itself, all but the trophies): counted each time
  have(id, fresh = false, ok = null) {
    const g = this.game, inv = g.inv, own = inv.count(id, ok || plain), p = g.player;
    if (!this.on || g.admin || inv.infinite || !p) return own;
    if (ok) return own + (this.inChests(ok).get(id) || 0);
    const now = performance.now(), N = this.near;
    if (fresh || !N || now - N.t > 500 || N.v !== inv.v || N.sc !== g.scene || Math.hypot(N.x - p.x, N.y - p.y) > 1) this.near = { t: now, x: p.x, y: p.y, sc: g.scene, v: inv.v, n: this.inChests() };
    return own + (this.near.n.get(id) || 0);
  }
  inChests(ok = plain) {
    const n = new Map();
    for (const { c } of this.chests()) for (const s of c) if (s && ITEMS[s.id] && ok(s)) n.set(s.id, (n.get(s.id) || 0) + s.n);
    return n;
  }
  // Pay a cost ([[id, n]…]): the backpack first, then the chests, the nearest first. All or nothing: if, counted now,
  // something is missing, nothing is taken and it answers false (whoever builds or crafts does not go on). It says what
  // came from where. ok: of which stacks; took(s, k): told each stack and how many of it (the kitchen: what they were worth)
  // only: pay from these sources alone, never the backpack (a site pile and what is beside it: pileSources)
  spend(cost, ok = plain, took = null, only = null) {
    const g = this.game, inv = g.inv;
    if (!this.on || g.admin || inv.infinite) { for (const [m, n] of cost) inv.remove(m, n, ok, took); return true; }
    const need = new Map();
    for (const [m, n] of cost) need.set(m, (need.get(m) || 0) + n);
    const chests = only || this.chests(), there = new Map(), mine = m => (only ? 0 : inv.count(m, ok));
    for (const { c } of chests) for (const s of c) if (s && ITEMS[s.id] && ok(s)) there.set(s.id, (there.get(s.id) || 0) + s.n);
    this.near = null;
    for (const [m, n] of need) if (mine(m) + (there.get(m) || 0) < n) return false;
    const from = [];
    for (const [m, total] of need) {
      let n = total;
      const k = Math.min(n, mine(m));
      if (k) inv.remove(m, k, ok, took);
      n -= k;
      if (n <= 0) continue;
      for (const { o, c } of chests) {
        let got = 0;
        for (const j of takeOrder(c, m, ok)) {
          if (n <= 0) break;
          const s = c[j], q = Math.min(n, s.n);
          took?.(s, q);
          s.n -= q; n -= q; got += q;
          if (s.n <= 0) c[j] = null;
        }
        if (got && o.vbox) { g.vehicles?.box?.changed(o.vbox); from.push(t('carry.from_chest', { n: got, item: ITEMS[m], chest: { noun: 'vehicle.boot_noun' } })); }
        else if (got && o.horse) { g.saddlebags?.changed(o.horse); from.push(t('carry.from_chest', { n: got, item: ITEMS[m], chest: { name: t('gui.chest.saddlebags'), g: 'fp', plural: true } })); }
        else if (got) { g.scene.chestTouched(...o.tile); if (vehicleOf(o.placed)) g.barrow?.stacksChanged(o.tile); from.push(t('carry.from_chest', { n: got, item: ITEMS[m], chest: { name: ITEMS[o.placed].name, g: CHESTS[o.placed][1].startsWith('la ') ? 'f' : 'm' } })); }
        if (n <= 0) break;
      }
    }
    if (from.length) g.gather.float(from.join(' · '), '#fff3c0');
    return true;
  }
}
