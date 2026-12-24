// A container by the player, as the Nearby part of the inventory window (ui/inventory.js; docs/pruebas-arte/inventario/
// boceto.html, photo 2): E on a chest, a wardrobe, a chest of drawers, a bedside table, a sack, a backpack on the ground,
// the wheelbarrow, the cart, a car's boot or glovebox (carbox.js), the horse's saddlebags (saddlebags.js), the inn's or the
// flat's chest (inn.js, rent.js). This file keeps the rules; the window draws it and moves things with these functions.
// The rules are those of the old two-sided window (ui/chest.js) and of the list that replaced it (ui/chestlist.js), from
// the same options game.onChest is given:
//   title()        its title, read again at each change (the cart's load, the boot's kg)
//   name()         (optional) its name for the header ("Boot · Land Cruiser"); else the title or the furniture's name
//   may()          may it be touched now (a vehicle's or the saddlebags' lock)
//   kind           whose compartments (ui/chest.js COMPARTMENTS: 'glovebox', 'boot', 'saddlebags'); a tile's, its piece
//   fits(c, s, n, compartment, out)   how many of a stack a compartment takes by weight (carbox.js); caps: its kg limits
//   loads          the big things: { list(), most, take(i), wait(i), sig() } (the boot); a wheelbarrow's come from barrow.js
//   keep()         may it stay open (instead of the distance to where it opened)
//   into           { noun } its name as a noun key ("the boot"), for "Store in the boot"
//   onClose()      its owner's closing (the lid shuts, the lock goes)
// What belongs where (ui/chestlist.js belongs): clothes only in the wardrobe and the chest of drawers; grain, flour, maize
// and hay in a sack; in a backpack on the ground what goes in a bag; anything else in the rest. A chest of the world (tile)
// takes its lock (chestlock.js, one writer at a time playing together) while open and writes with chestTouched (and the
// wheelbarrow's stacksChanged); the others (no tile) with onChange. Nothing is ever made or lost: what is taken out is what
// inv.add took, what goes in is what the container took (and only that leaves the inventory), every field of a stack kept.
import { t, noun } from '../i18n.js';
import { ITEMS } from '../items.js';
import { SACKABLE, bagOK, stackL, stackKg } from '../carry-items.js';
import { sameStack, blend } from '../catch.js';
import { parsePlaced } from '../pieces.js';
import { compartmentsOf } from './chest.js';
import { belongs } from './chestlist.js';
import { reportFault } from '../faults.js';

export const NEAR_REACH = 4;   // m one may walk from where it opened (as the old window's CHEST_REACH)
const CLOTHES = new Set(['armario', 'comoda']);
const nm = id => (t('item.' + id) !== 'item.' + id ? noun('item', id) : { name: ITEMS[id]?.name || id });

// Pure: as many of s (n at most) into the places a..b-1 of c: onto its stacks, then its empty places. What did not fit
export function fill(c, s, n, a = 0, b = c.length) {
  const max = ITEMS[s.id]?.stack || 0;   // (one of a newer version: only a place of its own)
  for (let j = a; j < b && n > 0 && max; j++) { const d = c[j]; if (d && d !== s && d.n < max && sameStack(d, s)) { const k = Math.min(n, max - d.n); blend(d, s, k); n -= k; } }
  for (let j = a; j < b && n > 0; j++) if (!c[j]) { c[j] = { ...s, n: max ? Math.min(n, max) : n }; n -= c[j].n; }
  return n;
}

export class Nearby {
  constructor(game) { this.game = game; this.on = false; this.opts = {}; this.v = 0; }

  // ---------- open and closed ----------
  open(src, tile, onChange, opts = {}) {
    if (this.on) this.close();
    const g = this.game, sc = g.scene;
    this.tile = Array.isArray(tile) ? [...tile] : null;
    this.src = src; this.onChange = onChange || null; this.opts = opts || {};
    // (which scene holds it: up on an upper floor the storey, world/scenes.js makeUpper)
    let at = sc;
    if (this.tile && Array.isArray(src) && sc?.chestAt?.(...this.tile) !== src && g.world?.upper?.chestAt?.(...this.tile) === src) at = g.world.upper;
    this.sc = at; this.scene0 = sc;
    this.kind = this.tile ? parsePlaced((at?.ownAt?.('placed', ...this.tile) ?? at?.at?.('placed', ...this.tile)) || '')[0] || '' : this.opts.kind || '';
    this.lock = this.tile ? g.chestlock || null : null;
    if (this.lock) this.lock.take(this.tile);
    const p = g.player;
    this.at = p && !this.opts.keep ? [p.x, p.y] : null;
    this.on = true; this.v++;
  }
  close() {
    if (!this.on) return;
    const { tile, lock, sc, opts } = this;
    this.on = false; this.src = this.onChange = null; this.opts = {}; this.tile = null; this.v++;
    if (lock) lock.release();
    if (tile) this.game.carry?.sackClosed?.(sc, tile);
    try { opts.onClose?.(); } catch (e) { reportFault(e, 'chest.onClose'); }
  }
  // Must it close now: gone, or left behind (its keep(), or walked away from where it opened)
  away() {
    const g = this.game, p = g.player;
    if (!this.on) return false;
    if (!p || g.mode !== 'play' || !this.arr()) return true;
    if (this.opts.keep) return !this.opts.keep();
    return !!this.at && Math.hypot(p.x - this.at[0], p.y - this.at[1]) > NEAR_REACH;
  }

  // ---------- what it is ----------
  // Its stacks now (read again each time: another player's change, the host's word), or null (gone)
  arr() {
    if (!this.on) return null;
    if (this.tile) {
      if (this.game.scene !== this.scene0) return null;
      const c = this.sc?.chestAt?.(...this.tile);
      return Array.isArray(c) ? c : null;
    }
    const c = typeof this.src === 'function' ? this.src() : this.src;
    return Array.isArray(c) ? c : null;
  }
  // Its compartments: [{ id, a, b }] (one, the whole of it, for a plain chest)
  parts(c = this.arr()) { return c ? compartmentsOf(this.kind, c.length) : []; }
  partOf(j, c = this.arr()) { return this.parts(c).findIndex(p => j >= p.a && j < p.b); }
  caps() { const C = this.opts.caps; return C && typeof C === 'object' ? C : null; }
  // Its name: short (the phone's tab, "Move to…"), for the header, and as a noun ("Store in the boot")
  short() {
    const o = this.opts;
    if (this.tile && ITEMS[this.kind]) return ITEMS[this.kind].name;
    if (o.kind === 'boot' || o.kind === 'glovebox') return t('vehicle.' + o.kind);
    if (o.kind === 'saddlebags') return t('gui.chest.saddlebags');
    return (typeof o.title === 'function' && o.title()) || t('chest.list_title_any');
  }
  label() {
    const o = this.opts;
    if (typeof o.name === 'function') return o.name();
    if (typeof o.title === 'function' && !o.caps) return o.title();
    return this.short();
  }
  noun() {
    const o = this.opts;
    if (this.tile && ITEMS[this.kind]) return nm(this.kind);
    if (o.into?.noun) return { noun: o.into.noun };
    if (o.kind === 'saddlebags') return noun('near', 'saddlebags');
    return nm('cofre');
  }

  // ---------- who may touch it ----------
  may() { return this.on && (!this.lock || this.lock.mine(this.tile)) && (!this.opts.may || !!this.opts.may()); }
  // Why it may not be touched now ('' if it may): another has it open, or its lock is on its way
  lockText() {
    if (this.may()) return '';
    if (!this.on) return '';
    const L = this.lock, s = L && this.tile ? L.state(this.tile) : '';
    if (!s) return t('barrow.wait');   // (a vehicle's or the saddlebags' lock: carbox.js, saddlebags.js)
    return s === 'ok' || s === 'wait' ? t('gui.chest.lock_wait') : t('gui.chest.lock_busy', { name: s });
  }
  belongs(id) { return belongs(this.kind, id); }
  // Why the stack s may not go in ('' if it may, room aside)
  storeWhy(s) {
    if (!s || !ITEMS[s.id]) return t('gui.chest.no_room');
    if (!this.belongs(s.id)) {
      const item = nm(s.id), chest = this.noun();
      if (CLOTHES.has(this.kind)) return t('near.clothes_only', { chest, item });
      if (this.kind === 'sack') return t('near.sack_only', { chest, list: SACKABLE.map(id => ITEMS[id]?.name ?? id) });
      return t('carry.hands_only', { item });
    }
    return this.may() ? '' : this.lockText();
  }

  // ---------- the moves (each returns '' or why it did not happen) ----------
  touched() {
    const g = this.game;
    if (this.tile) { this.sc?.chestTouched?.(...this.tile); g.barrow?.stacksChanged?.(this.tile); } else this.onChange?.();
    this.v++;
  }
  // n of the inventory's slot i (all of it, by default) into the container: anywhere, or into the compartment part
  store(i, n = Infinity, part = null) {
    const g = this.game, I = g.inv, s = I.slots[i];
    if (!s) return '';
    const why = this.storeWhy(s);
    if (why) return why;
    const C = this.arr();
    if (!C) return t('gui.chest.no_room');
    const want = Math.min(n, s.n), a = part ? part.a : 0, b = Math.min(part ? part.b : C.length, C.length);
    const left = this.opts.fits ? this.fillKg(C, s, want, a, b) : fill(C, s, want, a, b);
    if (left >= want) return t(this.opts.fits && C.slice(a, b).some(c => !c || sameStack(c, s)) ? 'gui.chest.too_heavy' : 'gui.chest.no_room');
    I.take(i, want - left, true);
    this.touched();
    return '';
  }
  // n of the container's stack j (all of it, by default) to the player: where inv.add puts it (hands, pockets, backpack)
  take(j, n = Infinity) {
    const g = this.game, I = g.inv;
    if (!this.may()) return this.lockText();
    const C = this.arr(), s = C?.[j];
    if (!s || !ITEMS[s.id]) return '';   // (one of a newer version stays in it: here it cannot be used, and it is not lost)
    const want = Math.min(n, s.n), { id, n: _n, ...extra } = s;
    const left = I.add(id, want, Object.keys(extra).length ? { ...extra } : undefined);
    if (left >= want) return this.takeWhy(s);
    const rest = s.n - want + left;
    C[j] = rest > 0 ? { ...s, n: rest } : null;
    g.freshness?.own?.();   // (gone off in it: it turns now)
    this.touched();
    return '';
  }
  // Why nothing of s went to the player: the litres, the kg or the hands (carry.js)
  takeWhy(s) {
    const I = this.game.inv, item = nm(s.id);
    if (!I.weight) return t('bag.no_free_hand', { item });
    if (!bagOK(s.id)) return t('carry.hands_full');
    const U = I.use(), one = stackL({ ...s, n: 1 }), w = stackKg({ ...s, n: 1 });
    return t(I.bag && U.bagKg + w > I.bag.kg && U.bagL + one <= I.bag.L ? 'carry.bag_too_heavy' : I.bag ? 'carry.no_room_bag' : 'carry.no_room_pockets', { item });
  }
  // The container's stack j into another of its compartments (part: { a, b })
  toPart(j, part) {
    if (!this.may()) return this.lockText();
    const C = this.arr(), s = C?.[j];
    if (!s || !part || (j >= part.a && j < part.b)) return '';
    const b = Math.min(part.b, C.length), left = this.opts.fits ? this.fillKg(C, s, s.n, part.a, b, j) : fill(C, s, s.n, part.a, b);
    if (left >= s.n) return t(this.opts.fits ? 'gui.chest.too_heavy' : 'gui.chest.no_room');
    if (left) s.n = left; else C[j] = null;
    this.touched();
    return '';
  }
  // (with weights, carbox.js: compartment by compartment, as many as each takes; out: a place of c the stack leaves, not counted)
  fillKg(c, s, n, a, b, out = -1) {
    let left = n;
    for (const p of this.parts(c)) {
      if (left <= 0) break;
      const x = Math.max(a, p.a), y = Math.min(b, p.b);
      if (x >= y) continue;
      const k = Math.max(0, Math.min(left, this.opts.fits(c, s, left, p.id, out)));
      if (k) left -= k - fill(c, s, k, x, y);
    }
    return left;
  }

  // ---------- its big things (the boot's bay, the wheelbarrow's and the cart's) ----------
  loads() {
    const o = this.opts.loads, g = this.game, tile = this.tile;
    if (!this.on) return null;
    if (o && typeof o.list === 'function') return { list: () => o.list() || [], take: i => o.take(i), wait: i => !!o.wait?.(i), most: o.most, sig: () => String(o.sig?.() ?? '') };
    if (tile && this.sc === g.world && g.barrow?.isAt?.(tile)) return { list: () => g.barrow.loadsAt(tile) || [], take: i => g.barrow.takeLoad(tile, i), wait: i => !!g.barrow.waiting?.('take', tile, i), most: undefined, sig: () => String(g.barrow.pending?.size || 0) };
    return null;
  }
  loadList() { const L = this.loads(); return L ? L.list() : []; }
  takeLoad(i) {
    const L = this.loads(), it = L?.list()[i];
    if (!it) return '';
    if (!this.may()) return this.lockText();
    if (L.wait(i)) return t('barrow.wait');
    L.take(i);
    this.v++;
    return '';
  }

  // What it shows now, to see when another changed it
  sig() {
    if (!this.on) return '';
    const L = this.loads();
    let c = '';
    try { c = JSON.stringify(this.arr()); } catch { c = String(this.v); }
    return `${c}|${L ? JSON.stringify(L.list()) + L.sig() : ''}|${this.may()}|${this.lockText()}|${this.label()}`;
  }
}
