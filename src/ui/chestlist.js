// What a container holds, as a list (docs/planes/PLAN-inventario-sin-menus.md, parts 4 and 5), in place of the window: a
// chest, wardrobe, chest of drawers, bedside table, sack, a backpack on the ground, the wheelbarrow, the cart, the car's boot
// and glovebox and the horse's saddlebags. What it holds, to take out (to you: hands, pockets or your backpack, as inv.add
// decides); what your hands and pockets carry that belongs there, to put in; and its big things (a carcass in the boot or the
// wheelbarrow), to the arms. Nothing goes from your backpack to it directly: first out of the backpack (I), then in here.
// What belongs where: clothes in the wardrobe and the chest of drawers; grain, flour, maize and hay in a sack; anything else in
// the rest. The same rules as the window (ui/chest.js), from the same options game.onChest is given:
//   title()         its title, read again at each change (the cart's load, the boot's kg)
//   may()           may it be touched now (a vehicle's or the saddlebags' lock: carbox.js, saddlebags.js)
//   fits(c, s, n, compartment)   how many of a stack a compartment takes by weight (carbox.js); kind: whose compartments
//   loads           the big things: { list(), take(i), wait(i) } (the boot); a wheelbarrow's come from barrow.js
//   keep()          may it stay open (instead of the distance to where it opened: the glovebox while seated, the saddlebags)
//   onClose()       its owner's closing (the lid shuts, the lock goes)
// A chest of the world (tile) takes its lock (chestlock.js) while open, as the window did, and writes with chestTouched; the
// others (no tile) with onChange, as the window did.
import { t, noun } from '../i18n.js';
import { HOTBAR } from '../inventory.js';
import { ITEMS, CHESTS } from '../items.js';
import { SACKABLE, bagOK } from '../carry-items.js';
import { sameStack, blend } from '../catch.js';
import { parsePlaced } from '../pieces.js';
import { compartmentsOf } from './chest.js';
import { hud } from './hud.js';

const nm = id => (t('item.' + id) !== 'item.' + id ? noun('item', id) : { name: ITEMS[id]?.name || id });
const count = s => (s.n > 1 ? `×${s.n}` : '');
const CLOTHES = new Set(['armario', 'comoda']);

export const belongs = (kind, id) => (CLOTHES.has(kind) ? !!ITEMS[id]?.wear : kind === 'sack' ? SACKABLE.includes(id) : ITEMS[kind]?.bag ? bagOK(id) : true);

// As many of s (n at most) as fit in places a..b of the chest: onto its stacks, then its empty places; how many went in
function fill(chest, s, n, a = 0, b = chest.length) {
  const max = ITEMS[s.id]?.stack || 1;
  let left = n;
  for (let j = a; j < b && left > 0; j++) {
    const c = chest[j];
    if (!c || !sameStack(c, s) || c.n >= max) continue;
    const k = Math.min(left, max - c.n); blend(c, { ...s }, k); left -= k;
  }
  for (let j = a; j < b && left > 0; j++) if (!chest[j]) { const k = Math.min(left, max); chest[j] = { ...s, n: k }; left -= k; }
  return n - left;
}

export function openChestList(game, list, src, tile, more, opts = {}, onChange = null) {
  const sc = game.scene, inv = game.inv, lock = tile ? game.chestlock : null;
  const arr = () => { const c = typeof src === 'function' ? src() : src; return Array.isArray(c) ? c : null; };
  const kind = tile ? parsePlaced(sc.ownAt?.('placed', ...tile) || '')[0] || '' : opts.kind || '';
  const title = typeof opts.title === 'function' ? opts.title
    : CHESTS[kind] ? t('chest.list_title', { item: nm(kind) }) : t('chest.list_title_any');
  if (lock) lock.take(tile);
  const may = () => (!lock || lock.mine(tile)) && (!opts.may || opts.may());
  const touched = () => { if (tile) { sc.chestTouched(...tile); game.barrow?.stacksChanged?.(tile); } else onChange?.(); };
  const busy = () => { hud.toast((lock && lock.why(tile)) || t('gui.chest.lock_wait')); };
  const barrowAt = tile && sc === game.world && game.barrow?.isAt?.(tile);
  const loads = opts.loads && typeof opts.loads.list === 'function' ? {
    list: () => opts.loads.list(), take: i => opts.loads.take(i), wait: i => !!opts.loads.wait?.(i),
  } : barrowAt ? {
    list: () => game.barrow.loadsAt(tile), take: i => game.barrow.takeLoad(tile, i), wait: i => !!game.barrow.waiting?.('take', tile, i),
  } : null;
  // (its compartments by weight: the glovebox and the door pocket; one, the whole of it, for the rest)
  const parts = c => (opts.fits && opts.kind ? compartmentsOf(opts.kind, c.length) : [{ id: undefined, a: 0, b: c.length }]);
  const put = (c, s) => {
    let moved = 0;
    for (const P of parts(c)) {
      const want = s.n - moved;
      if (want <= 0) break;
      const most = opts.fits ? Math.min(want, opts.fits(c, s, want, P.id)) : want;
      if (most > 0) moved += fill(c, s, most, P.a, P.b);
    }
    return moved;
  };
  const rows = () => {
    const out = [], c = arr();
    if (!c) return out;
    c.forEach((s, j) => {
      if (!s || !ITEMS[s.id]) return;
      out.push({ text: t('chest.take', { item: nm(s.id) }), note: count(s), run: () => {
        if (!may()) return busy();
        const C = arr(), here = C?.[j];
        if (!here) return;
        const { id, n, ...extra } = here;
        const left = inv.add(id, n, Object.keys(extra).length ? extra : undefined);
        if (left === n) { hud.toast(t('bag.no_free_hand', { item: nm(id) })); return; }
        if (left > 0) here.n = left; else C[j] = null;
        touched();
      } });
    });
    if (loads) (loads.list() || []).forEach(([id], i) => {
      if (!ITEMS[id]) return;
      const wait = loads.wait(i);
      out.push({ text: t('chest.take_load', { item: nm(id) }), note: wait ? t('barrow.wait') : '', dim: wait, run: () => { if (!may()) return busy(); loads.take(i); } });
    });
    for (let i = 0; i < HOTBAR; i++) {
      const s = inv.slots[i];
      if (!s || !ITEMS[s.id] || !belongs(kind, s.id)) continue;
      out.push({ text: t('chest.store', { item: nm(s.id) }), note: count(s), run: () => {
        if (!may()) return busy();
        const now = inv.slots[i], C = arr();
        if (!now || !C) return;
        const k = put(C, now);
        if (!k) { hud.toast(t(opts.fits ? 'gui.chest.too_heavy' : 'gui.chest.no_room')); return; }
        inv.take(i, k, true);
        touched();
      } });
    }
    if (more) out.push({ text: t('chest.more'), run: () => { list.close(); more(); return false; } });   // (closed first: its lock is let go before the window takes it)
    return out;
  };
  return list.show({
    title, rows, empty: t('chest.empty'),
    at: opts.keep ? null : undefined, keep: opts.keep || null, chest: true,
    onClose: () => { if (lock) lock.release(); if (tile) game.carry?.sackClosed?.(sc, tile); opts.onClose?.(); },
  });
}
