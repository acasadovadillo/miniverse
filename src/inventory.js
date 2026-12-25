// Inventario: 36 casillas. Las 9 primeras son la barra rápida (lo que cabe en las manos y los bolsillos);
// las otras 27 solo se pueden usar con una mochila puesta. Cada casilla es { id, n } o null (la ropa lleva
// además su color: { id, n: 1, color }). equip: lo que se lleva puesto, por hueco del cuerpo
// (ver WEAR_SLOTS en items.js), como { id, color }.
import { ITEMS, LEGACY_ITEMS, modernSlots } from './items.js';
import './buildables.js';   // (apunta en LEGACY_ITEMS los muebles y las estaciones, que ya no son objetos)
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
    this.spill = modernSlots(this.slots);   // (lo que ya no es un objeto, por sus materiales; spill: lo que no ha cabido, que el juego deja a los pies)
    // A big thing (carry-items.js) is never in a slot or waiting in keep: the first one found goes to armsSaved (the
    // weight inventory puts it back in the arms; this one gives its parts: Carry.reset), the others become their parts.
    // (A save of the weight inventory keeps what is carried in keep, with arms: 1; an older game may have put it in a slot)
    this.armsSaved = null;
    const big = s => { if (!this.armsSaved) this.armsSaved = { id: s.id, ...(s.day !== undefined && { day: s.day }), ...(s.cq && { cq: s.cq }) }; else for (const [m, k] of BULKY_PARTS[s.id] || [[s.id, 1]]) this.spill.push([m, k]); };   // (the strongbox, its own part: itself)
    this.slots.forEach((s, i) => { if (s && BULKY[s.id]) { big(s); this.slots[i] = null; } });
    // Lo de una versión más nueva del juego (un id que este no conoce): no se ve ni se usa, pero no se pierde. Se aparta
    // (kept: [{ i: su casilla, s }]; keptEquip: lo puesto, por hueco del cuerpo) y al guardar vuelve a su sitio (toSave).
    // keep: lo que la última vez no tuvo sitio donde volver
    this.kept = [];
    this.slots.forEach((s, i) => { if (s && !ITEMS[s.id]) { this.kept.push({ i, s }); this.slots[i] = null; } });
    this.selected = data?.selected ?? 0;
    // The empty hand (the tool wheel's slot to the right, as GTA VI's unarmed: src/ui/wheel.js): nothing held, whatever is in
    // the selected slot. It is no slot: nothing picked up ever goes into it. Saved as hand: 1
    this.bare = !!data?.hand;
    this.equip = Object.fromEntries(Object.entries(data?.equip || {}).filter(([, v]) => v && ITEMS[v.id]));
    this.keptEquip = Object.fromEntries(Object.entries(data?.equip || {}).filter(([, v]) => v?.id && !ITEMS[v.id]));
    // (lo de keep que ya se conoce, a una casilla que se pueda usar: sin mochila, las suyas no)
    for (const s of Array.isArray(data?.keep) ? data.keep : []) {
      if (!s?.id) continue;
      if (BULKY[s.id]) { big(s); continue; }
      const free = ITEMS[s.id] ? this.slots.findIndex((x, k) => !x && k < this.cap) : -1;
      if (free >= 0) this.slots[free] = { ...s }; else this.kept.push({ i: -1, s: { ...s } });
    }
    this.onChange = null;
    this.infinite = false;   // modo admin: usar o gastar algo no lo quita (moverlo, tirarlo o guardarlo sí)
    this.v = 0;              // sube con cada cambio (para saber si hay que rehacer el muñeco)
    // What was in hand before ({ slot, id }), for a tap of F (src/ui/wheel.js): not saved. selectedAt: when the slot changed
    this.prev = null;
    this.selectedAt = 0;
    this.armsFull = false;   // (both hands busy, pushing the wheelbarrow: nothing is in the hand. Carry.syncArms sets it, in either inventory)
  }
  get held() { return this.armsFull || this.bare ? null : this.slots[this.selected]; }
  // Casillas que se pueden usar: la barra rápida y, con mochila, las suyas
  get cap() { const b = this.equip.espalda; return HOTBAR + (b ? ITEMS[b.id].bag || 0 : 0); }
  usable(i) { return i < this.cap; }
  changed() { this.v++; this.onChange?.(); }

  // Añade y devuelve lo que no haya cabido. Primero completa montones, luego usa huecos (barra rápida antes).
  // extra: lo propio de la prenda (su color); sin él, la ropa sale del color de fábrica
  add(id, n, extra) {
    const L = LEGACY_ITEMS[id] || (!this.weight && BULKY_PARTS[id]);   // (a big thing, in this inventory: its parts)
    if (L) { let left = 0; for (const [m, k] of L) left += this.add(m, n * k); return left; }   // (una valla o un mueble sueltos de antes: sus materiales)
    if (!ITEMS[id]) return n;   // (de una versión más nueva: no cabe, y quien lo daba se lo queda)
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
  // Cuántos de un objeto caben todavía
  room(id) {
    if (LEGACY_ITEMS[id]) id = LEGACY_ITEMS[id][0][0];
    const max = ITEMS[id].stack, fish = tracked(id) ? stamp(id) : null;
    return this.slots.slice(0, this.cap).reduce((t, s) => t + (!s ? max : s.id === id && (fish ? joins(s, fish) : !s.color) ? max - s.n : 0), 0);
  }
  // Quita n de un objeto, de donde esté (primero de las casillas de la mochila, luego de la barra rápida; of fish, the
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
  // Quita n de una casilla concreta (y lo devuelve, con su color). force: también en modo admin (al tirarlo
  // o guardarlo en un cofre)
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
  // Mover de una casilla a otra: junta montones del mismo objeto o intercambia (sin mochila, las suyas no se usan)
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

  // ---------- Ropa ----------
  // Ponerse lo de una casilla: lo que hubiera en ese hueco del cuerpo pasa a la casilla
  wear(i) {
    const s = this.slots[i], slot = s && ITEMS[s.id].wear;
    if (!slot) return false;
    const old = this.equip[slot];
    this.equip[slot] = { id: s.id, ...pieceOf(s, s.color || ITEMS[s.id].dye) };
    this.slots[i] = old ? { id: old.id, n: 1, ...pieceOf(old, old.color) } : null;
    this.changed();
    return true;
  }
  // Quitarse lo de un hueco y guardarlo en la primera casilla libre. Devuelve un motivo si no se puede.
  // La mochila, solo vacía (y va a la barra rápida, que es lo que queda sin ella).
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

  // Sin mochila, lo apartado que iba en sus casillas ya no tiene casilla propia (se guardaría donde no se puede usar, y
  // una mochila que te pongas luego lo pisaría): vuelve con lo demás, a donde quepa al guardar (toSave)
  unbag() { for (const e of this.kept) if (e.i >= HOTBAR) e.i = -1; }
  // Algo de una versión más nueva que vuelve a ti (de un cofre que se cambia de sitio, por ejemplo): se aparta con lo demás
  keepUnknown(s) { this.kept.push({ i: -1, s: { ...s } }); }
  // Lo apartado de una versión más nueva que estaba en esa casilla (para dejarlo con los demás al soltar la mochila)
  takeKept(i) { const k = this.kept.findIndex(e => e.i === i); return k < 0 ? null : this.kept.splice(k, 1)[0].s; }

  // wardrobe: qué ropa había cuando se guardó (2: con calcetines), para dar a las partidas de antes la que falte. Lo
  // apartado (kept) vuelve a su casilla o, si ya está ocupada, a otra libre que se pueda usar; si no hay ninguna, a keep
  toSave() {
    const slots = this.slots.map(s => (s ? { ...s } : null)), equip = { ...this.equip }, keep = [], cap = this.cap;
    for (const { i, s } of this.kept) { const j = i >= 0 && i < cap && !slots[i] ? i : slots.findIndex((x, k) => !x && k < cap); if (j >= 0) slots[j] = { ...s }; else keep.push({ ...s }); }
    for (const [k, it] of Object.entries(this.keptEquip)) { if (!equip[k]) equip[k] = { ...it }; else keep.push({ ...it, n: 1 }); }
    return { slots, selected: this.selected, equip, wardrobe: 2, ...(keep.length && { keep }), ...(this.bare && { hand: 1 }) };
  }
}
