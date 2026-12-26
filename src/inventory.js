// Inventory: 36 slots. The first 9 are the hotbar (what fits in the hands and the pockets);
// the other 27 can only be used with a backpack on. Each slot is { id, n } or null (the clothes carry
// their colour as well: { id, n: 1, color }). equip: what is being worn, by body slot
// (see WEAR_SLOTS in items.js), as { id, color }.
import { ITEMS, LEGACY_ITEMS, modernSlots } from './items.js';
import './buildables.js';   // (it notes in LEGACY_ITEMS the furniture and the stations, which are no longer items)
import { BULKY, BULKY_PARTS } from './carry-items.js';   // (the big things carried in the arms: see carry.js)
import { tracked, stamp, joins, blend, sameStack, takeOrder, plain, FIELDS } from './catch.js';   // (the fish: each stack its weight and its day)
import { t } from './i18n.js';

export const SLOTS = 36, HOTBAR = 9;
const PREV_MS = 500;   // (held this long, what was in hand counts as "the one before" for a tap of F: see remember)
// Lo que distingue una cosa de otra igual (el color de una prenda, lo gastada que está una herramienta o una
// armadura: dur, los usos que le quedan; the water left in a canteen or a jug: sips (still water, not boiled: foul, the
// chance of a sickness, needs.js); how worn a garment is: tear, 0..100,
// Plan E §3.2, never dur, which the anvil reads as metal wear; a garment that has been worn: donned, 1, so putting it on
// again is never "new clothes", body.js scanWorn; the cut a garment was bought in: fit, 'close' or 'loose', clothing.js; of the fish, what catch.js says; a lamp's oil left: oil, handlamp.js);
// undefined si no hay nada
export const extraOf = s => { const e = {}; if (s?.color) e.color = s.color; if (s?.dur !== undefined) e.dur = s.dur; if (s?.map) e.map = s.map; if (s?.sips > 0) e.sips = s.sips; if (s?.sips > 0 && s.foul > 0) e.foul = s.foul; if (s?.tear > 0) e.tear = s.tear; if (s?.soil > 0) e.soil = s.soil; if (s?.donned) e.donned = 1; if (s?.fit) e.fit = s.fit; if (s?.oil > 0) e.oil = s.oil; if (s && tracked(s.id)) for (const k of FIELDS) if (s[k] !== undefined) e[k] = s[k]; return Object.keys(e).length ? e : undefined; };
// What a piece keeps when it goes from a slot to the body or back: its colour, its wear (dur), its tear, donned and its fit
const pieceOf = (s, color) => ({ color, ...(s.dur !== undefined && { dur: s.dur }), ...(s.tear > 0 && { tear: s.tear }), ...(s.soil > 0 && { soil: s.soil }), ...(s.donned && { donned: 1 }), ...(s.fit && { fit: s.fit }) });

export class Inventory {
  constructor(data) {
    this.slots = Array.from({ length: SLOTS }, (_, i) => (data?.slots?.[i] ? { ...data.slots[i] } : null));
    this.spill = modernSlots(this.slots);   // (what is no longer an item, by its materials; spill: what did not fit, which the game leaves at one's feet)
    // A big thing (carry-items.js) is never in a slot or waiting in keep: the first one found goes to armsSaved (the
    // weight inventory puts it back in the arms; this one gives its parts: Carry.reset), the others become their parts.
    // (A save of the weight inventory keeps what is carried in keep, with arms: 1; an older game may have put it in a slot)
    this.armsSaved = null;
    const big = s => { if (!this.armsSaved) this.armsSaved = { id: s.id, ...(s.day !== undefined && { day: s.day }), ...(s.cq && { cq: s.cq }) }; else for (const [m, k] of BULKY_PARTS[s.id] || [[s.id, 1]]) this.spill.push([m, k]); };   // (the strongbox, its own part: itself)
    this.slots.forEach((s, i) => { if (s && BULKY[s.id]) { big(s); this.slots[i] = null; } });
    // What is from a newer version of the game (an id this one does not know): it is neither seen nor used, but it is not
    // lost. It is set aside (kept: [{ i: its slot, s }]; keptEquip: what is worn, by body slot) and on saving it goes
    // back to its place (toSave). keep: what last time had no place to go back to
    this.kept = [];
    this.slots.forEach((s, i) => { if (s && !ITEMS[s.id]) { this.kept.push({ i, s }); this.slots[i] = null; } });
    this.selected = data?.selected ?? 0;
    // The empty hand (the tool wheel's slot to the right, as GTA VI's unarmed: src/ui/wheel.js): nothing held, whatever is in
    // the selected slot. It is no slot: nothing picked up ever goes into it. Saved as hand: 1
    this.bare = !!data?.hand;
    this.equip = Object.fromEntries(Object.entries(data?.equip || {}).filter(([, v]) => v && ITEMS[v.id]));
    this.keptEquip = Object.fromEntries(Object.entries(data?.equip || {}).filter(([, v]) => v?.id && !ITEMS[v.id]));
    // (what of keep is now known, to a usable slot: without a backpack, its slots are not)
    for (const s of Array.isArray(data?.keep) ? data.keep : []) {
      if (!s?.id) continue;
      if (BULKY[s.id]) { big(s); continue; }
      const free = ITEMS[s.id] ? this.slots.findIndex((x, k) => !x && k < this.cap) : -1;
      if (free >= 0) this.slots[free] = { ...s }; else this.kept.push({ i: -1, s: { ...s } });
    }
    this.onChange = null;
    this.infinite = false;   // admin mode: using or spending something does not remove it (moving, dropping or storing it does)
    this.v = 0;              // goes up with each change (to know whether the doll must be redone)
    // What was in hand before ({ slot, id }), for a tap of F (src/ui/wheel.js): not saved. selectedAt: when the slot changed
    this.prev = null;
    this.selectedAt = 0;
    this.armsFull = false;   // (both hands busy, pushing the wheelbarrow: nothing is in the hand. Carry.syncArms sets it, in either inventory)
  }
  get held() { return this.armsFull || this.bare ? null : this.slots[this.selected]; }
  // Slots that can be used: the hotbar and, with a backpack, its own
  get cap() { const b = this.equip.espalda; return HOTBAR + (b ? ITEMS[b.id].bag || 0 : 0); }
  usable(i) { return i < this.cap; }
  changed() { this.v++; this.onChange?.(); }

  // Adds and returns what did not fit. First it completes stacks, then uses empty slots (hotbar first).
  // extra: what is particular to the garment (its colour); without it, the clothes come in the factory colour
  add(id, n, extra) {
    const L = LEGACY_ITEMS[id] || (!this.weight && BULKY_PARTS[id]);   // (a big thing, in this inventory: its parts)
    if (L) { let left = 0; for (const [m, k] of L) left += this.add(m, n * k); return left; }   // (a loose fence or piece of furniture from before: its materials)
    if (!ITEMS[id]) return n;   // (from a newer version: it does not fit, and whoever was giving it keeps it)
    const max = ITEMS[id].stack, cap = this.cap;
    extra ||= ITEMS[id].wear ? { color: ITEMS[id].dye } : undefined;
    if (extra?.inHands) { extra = { ...extra }; delete extra.inHands; }   // (a garment once carried folded in the hands, carry.js toHands: an ordinary stack here)
    const fish = tracked(id) ? (extra = stamp(id, extra)) : null, whole = fish?.tr ? 1 : max;   // (fish: with those of its day; a trophy, on its own)
    if (!extra || fish) for (let i = 0; i < cap && n > 0; i++) { const s = this.slots[i]; if (s && s.id === id && s.n < max && (fish ? joins(s, fish) : !s.color)) { const k = Math.min(n, max - s.n); blend(s, fish || s, k); n -= k; } }
    for (let i = 0; i < cap && n > 0; i++) if (!this.slots[i]) { const k = Math.min(n, whole); this.slots[i] = { id, n: k, ...extra }; n -= k; }
    this.changed();
    return n;
  }
  // (ok: which of its stacks count; by itself, all but the trophies)
  count(id, ok = plain) { return this.slots.reduce((t, s) => t + (s?.id === id && ok(s) ? s.n : 0), 0); }
  // How many of an item still fit
  room(id) {
    if (LEGACY_ITEMS[id]) id = LEGACY_ITEMS[id][0][0];
    const max = ITEMS[id].stack, fish = tracked(id) ? stamp(id) : null;
    return this.slots.slice(0, this.cap).reduce((t, s) => t + (!s ? max : s.id === id && (fish ? joins(s, fish) : !s.color) ? max - s.n : 0), 0);
  }
  // Removes n of an item, from wherever it is (first from the backpack's slots, then from the hotbar; of fish, the
  // oldest first and never a trophy). ok: of which stacks; took(s, k): told each stack and how many of it
  remove(id, n, ok = plain, took = null) {
    if (this.infinite) { this.changed(); return; }
    for (const i of takeOrder(this.slots, id, ok)) {
      if (n <= 0) break;
      const s = this.slots[i], k = Math.min(n, s.n);
      took?.(s, k);
      s.n -= k; n -= k;
      if (s.n <= 0) this.slots[i] = null;
    }
    this.changed();
  }
  // Removes n from a specific slot (and returns it, with its colour). force: also in admin mode (when dropping it
  // or storing it in a chest)
  take(i, n = 1, force = false) {
    const s = this.slots[i];
    if (!s) return null;
    const k = Math.min(n, s.n), out = { ...s, n: k };
    if (!this.infinite || force) {
      s.n -= k;
      if (s.n <= 0) this.slots[i] = null;
    }
    this.changed();
    return out;
  }
  // Moving from one slot to another: it joins stacks of the same item or swaps (without a backpack, its slots are not
  // used)
  move(from, to) {
    if (from === to || !this.usable(from) || !this.usable(to)) return;
    const a = this.slots[from], b = this.slots[to];
    if (a && b && sameStack(a, b)) {
      const k = Math.min(a.n, ITEMS[b.id].stack - b.n);
      if (k > 0) blend(b, a, k);
      a.n -= k;
      if (a.n <= 0) this.slots[from] = null;
    } else {
      this.slots[from] = b; this.slots[to] = a;
    }
    this.changed();
  }
  // on: picked on purpose (1-9, the tool wheel): what was in hand becomes "the one before" however briefly it was there.
  // Otherwise only if it stayed PREV_MS (the mouse wheel goes through several slots in a row: those do not count)
  select(i, on = false) {
    const j = (i + HOTBAR) % HOTBAR;
    if (j !== this.selected || this.bare) {
      const now = performance.now();
      if (on || now - this.selectedAt >= PREV_MS) this.remember();
      this.selectedAt = now;
    }
    this.selected = j; this.bare = false;
    this.changed();
  }
  // The empty hand (see bare): on purpose, as select's on
  hand() {
    if (this.bare) return;
    this.remember(); this.selectedAt = performance.now();
    this.bare = true;
    this.changed();
  }
  remember() { this.prev = this.bare ? { slot: -1, id: null } : { slot: this.selected, id: this.held?.id ?? null }; }
  // Back to the one before (a tap of F). If that slot no longer has it (used up or moved), the same id elsewhere in the
  // hotbar; if it is not there, nothing (false)
  back() {
    const p = this.prev;
    if (!p) return false;
    if (p.slot === -1) { if (this.bare) return false; this.hand(); return true; }
    let i = p.slot;
    if ((this.slots[i]?.id ?? null) !== p.id) i = p.id ? this.slots.findIndex((s, k) => k < HOTBAR && s?.id === p.id) : -1;
    if (i < 0 || (i === this.selected && !this.bare)) return false;
    this.select(i, true);
    return true;
  }

  // ---------- Clothes ----------
  // Putting on what is in a slot: whatever was in that body slot goes to the slot
  wear(i) {
    const s = this.slots[i], slot = s && ITEMS[s.id].wear;
    if (!slot) return false;
    const old = this.equip[slot];
    this.equip[slot] = { id: s.id, ...pieceOf(s, s.color || ITEMS[s.id].dye) };
    this.slots[i] = old ? { id: old.id, n: 1, ...pieceOf(old, old.color) } : null;
    this.changed();
    return true;
  }
  // Taking off what is in a body slot and storing it in the first free slot. Returns a reason if it cannot.
  // The backpack, only empty (and it goes to the hotbar, which is what is left without it).
  unwear(slot) {
    const it = this.equip[slot];
    if (!it) return null;
    if (slot === 'espalda' && this.slots.slice(HOTBAR).some(s => s && !s.inHands)) return t('gui.inventory.empty_bag_first');   // (a garment folded in the hands is not in it: carry.js toHands)
    const free = this.slots.findIndex((s, i) => !s && i < (slot === 'espalda' ? HOTBAR : this.cap));
    if (free < 0) return t('gui.inventory.no_free_slot');
    this.slots[free] = { id: it.id, n: 1, ...pieceOf(it, it.color) };
    delete this.equip[slot];
    if (slot === 'espalda') this.unbag();
    this.changed();
    return null;
  }

  // Without a backpack, what was set aside in its slots no longer has a slot of its own (it would be stored where it
  // cannot be used, and a backpack you put on later would overwrite it): it goes back with the rest, to wherever it
  // fits on saving (toSave)
  unbag() { for (const e of this.kept) if (e.i >= HOTBAR) e.i = -1; }
  // Something from a newer version that comes back to you (from a chest that is moved, for example): it is set aside with
  // the rest
  keepUnknown(s) { this.kept.push({ i: -1, s: { ...s } }); }
  // What was set aside from a newer version that was in that slot (to leave it with the others on taking off the
  // backpack)
  takeKept(i) { const k = this.kept.findIndex(e => e.i === i); return k < 0 ? null : this.kept.splice(k, 1)[0].s; }

  // wardrobe: which clothes there were when it was saved (2: with socks), to give the older saved games those missing.
  // What was set aside (kept) goes back to its slot or, if it is already taken, to another free usable one; if there is
  // none, to keep
  toSave() {
    const slots = this.slots.map(s => (s ? { ...s } : null)), equip = { ...this.equip }, keep = [], cap = this.cap;
    for (const { i, s } of this.kept) { const j = i >= 0 && i < cap && !slots[i] ? i : slots.findIndex((x, k) => !x && k < cap); if (j >= 0) slots[j] = { ...s }; else keep.push({ ...s }); }
    for (const [k, it] of Object.entries(this.keptEquip)) { if (!equip[k]) equip[k] = { ...it }; else keep.push({ ...it, n: 1 }); }
    return { slots, selected: this.selected, equip, wardrobe: 2, ...(keep.length && { keep }), ...(this.bare && { hand: 1 }) };
  }
}
