// A chest, wardrobe, chest of drawers, bedside table, sack or backpack on the ground as a list (docs/planes/
// PLAN-inventario-sin-menus.md, part 4), in place of the window: what it holds, to take out (to you: hands, pockets or your
// backpack, as inv.add decides), and what your hands and pockets carry that belongs there, to put in. Nothing goes from
// your backpack to it directly: first out of the backpack (I), then in here, as the player asked.
// What belongs where: clothes in the wardrobe and the chest of drawers; grain, flour, maize and hay in a sack; anything else in
// the rest. Playing together, the chest's lock (chestlock.js) is taken while the list is open, as the window did.
// The cart and the wheelbarrow too (the cart's title, its load in kg, read again at each change). The car's boot and
// glovebox and the saddlebags keep the window for now (their compartments' weights and their locks: part 5).
import { t, noun } from '../i18n.js';
import { HOTBAR } from '../inventory.js';
import { ITEMS, CHESTS } from '../items.js';
import { SACKABLE, bagOK } from '../carry-items.js';
import { sameStack, blend } from '../catch.js';
import { parsePlaced } from '../pieces.js';
import { hud } from './hud.js';

const nm = id => (t('item.' + id) !== 'item.' + id ? noun('item', id) : { name: ITEMS[id]?.name || id });
const count = s => (s.n > 1 ? `×${s.n}` : '');
const CLOTHES = new Set(['armario', 'comoda']);

export const belongs = (kind, id) => (CLOTHES.has(kind) ? !!ITEMS[id]?.wear : kind === 'sack' ? SACKABLE.includes(id) : ITEMS[kind]?.bag ? bagOK(id) : true);

// As many of s as fit in the chest (onto its stacks, then its empty places); how many went in
function fill(chest, s, n) {
  const max = ITEMS[s.id]?.stack || 1;
  let left = n;
  for (let j = 0; j < chest.length && left > 0; j++) {
    const c = chest[j];
    if (!c || !sameStack(c, s) || c.n >= max) continue;
    const k = Math.min(left, max - c.n); blend(c, { ...s }, k); left -= k;
  }
  for (let j = 0; j < chest.length && left > 0; j++) if (!chest[j]) { const k = Math.min(left, max); chest[j] = { ...s, n: k }; left -= k; }
  return n - left;
}

export function openChestList(game, list, chest, tile, more, titleOf = null) {
  const sc = game.scene, inv = game.inv, lock = game.chestlock;
  const kind = parsePlaced(sc.ownAt?.('placed', ...tile) || '')[0] || '';
  const title = titleOf || (CHESTS[kind] ? t('chest.list_title', { item: nm(kind) }) : t('chest.list_title_any'));   // (a function: read at each change, the cart's load)
  if (lock) lock.take(tile);
  const may = () => !lock || lock.mine(tile);
  const touched = () => { sc.chestTouched(...tile); game.barrow?.stacksChanged?.(tile); };
  const busy = () => { hud.toast(lock?.why(tile) || t('gui.chest.lock_wait')); };
  const rows = () => {
    const out = [];
    chest.forEach((s, j) => {
      if (!s || !ITEMS[s.id]) return;
      out.push({ text: t('chest.take', { item: nm(s.id) }), note: count(s), run: () => {
        if (!may()) return busy();
        const { id, n, ...extra } = chest[j] || {};
        if (!id) return;
        const left = inv.add(id, n, Object.keys(extra).length ? extra : undefined);
        if (left === n) { hud.toast(t('bag.no_free_hand', { item: nm(id) })); return; }
        if (left > 0) chest[j].n = left; else chest[j] = null;
        touched();
      } });
    });
    for (let i = 0; i < HOTBAR; i++) {
      const s = inv.slots[i];
      if (!s || !ITEMS[s.id] || !belongs(kind, s.id)) continue;
      out.push({ text: t('chest.store', { item: nm(s.id) }), note: count(s), run: () => {
        if (!may()) return busy();
        const now = inv.slots[i];
        if (!now) return;
        const k = fill(chest, now, now.n);
        if (!k) { hud.toast(t('gui.chest.no_room')); return; }
        inv.take(i, k, true);
        touched();
      } });
    }
    if (more) out.push({ text: t('chest.more'), run: () => { list.close(); more(); return false; } });   // (closed first: its lock is let go before the window takes it)
    return out;
  };
  return list.show({ title, rows, empty: t('chest.empty'), onClose: () => { if (lock) lock.release(); game.carry?.sackClosed?.(sc, tile); } });
}
