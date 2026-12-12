// The backpack as a list (docs/planes/PLAN-inventario-sin-menus.md, part 3), opened with I: what it carries, to take out to
// the hands or the pockets one stack at a time; what the hands and pockets carry, to put in it; and leaving it on the ground,
// full. Nothing goes from one container to another without passing through the player: a drawer's food is first taken out.
// Until the old inventory screen goes (part 6), the last row still opens it.
// The weight inventory (carry.js) decides what fits: inv.move refuses and says why (the pockets' 3 L, the bag's litres and kg).
import { t, noun } from '../i18n.js';
import { HOTBAR } from '../inventory.js';
import { ITEMS } from '../items.js';
import { bagOK } from '../carry-items.js';
import { hud } from './hud.js';
import { sameStack } from '../catch.js';

const BODY = new Set(['torso', 'piernas', 'calcetines', 'pies', 'encima']);   // (the clothes themselves: after the hat, glasses, gloves)
const count = s => (s.n > 1 ? `×${s.n}` : '');
// (an item with no name in the language files yet: the name in items.js, as the inventory screen shows it)
const nm = id => (t('item.' + id) !== 'item.' + id ? noun('item', id) : { name: ITEMS[id]?.name || id });

function bagSlots(inv) {
  if (inv.weight) return inv.listSlots();
  const out = [];
  for (let i = HOTBAR; i < inv.cap; i++) if (inv.slots[i]) out.push(i);
  return out;
}
// To the hands or pockets: onto the same stack there, or a free slot of the hotbar
function takeOut(game, i) {
  const inv = game.inv, s = inv.slots[i];
  if (!s) return;
  let to = -1;
  for (let k = 0; k < HOTBAR && to < 0; k++) if (inv.slots[k] && sameStack(inv.slots[k], s) && inv.slots[k].n < (ITEMS[s.id].stack || 1)) to = k;
  for (let k = 0; k < HOTBAR && to < 0; k++) if (!inv.slots[k]) to = k;
  if (to < 0) { hud.toast(t('bag.no_free_hand', { item: nm(s.id) })); return; }
  inv.move(i, to);
}
// Into the backpack: onto the same stack in it, or a free place (the weight inventory's list grows as needed)
function storeIn(game, i) {
  const inv = game.inv, s = inv.slots[i], S = inv.slots;
  if (!s) return;
  let to = -1;
  const end = inv.weight ? S.length : inv.cap;
  for (let k = HOTBAR; k < end && to < 0; k++) if (S[k] && sameStack(S[k], s) && S[k].n < (ITEMS[s.id].stack || 1)) to = k;
  for (let k = HOTBAR; k < end && to < 0; k++) if (!S[k]) to = k;
  let grew = false;
  if (to < 0 && inv.weight) { S.push(null); to = S.length - 1; grew = true; }
  if (to < 0) { hud.toast(t('bag.full', { item: nm(s.id) })); return; }
  inv.move(i, to);
  if (grew && !S[to]) S.pop();
}

export function bagRows(game, full) {
  const inv = game.inv, rows = [], worn = !!inv.equip.espalda;
  // What is worn (the backpack too: full, it cannot go to the hands, and the row says why; leaving it is below), then what
  // could be worn of what is carried
  // (the backpack and what goes over the clothes first, as GTA VI's strip; underwear last)
  const order = slot => (slot === 'espalda' ? 0 : /^interior/.test(slot) ? 3 : BODY.has(slot) ? 2 : 1);
  for (const [slot, it] of Object.entries(inv.equip).sort(([a], [b]) => order(a) - order(b))) {
    if (!it || !ITEMS[it.id]) continue;
    rows.push({ text: t('bag.unwear', { item: nm(it.id) }), run: () => { const why = inv.unwear(slot); if (why) hud.toast(why); } });
  }
  for (let i = 0; i < inv.slots.length; i++) {
    const s = inv.slots[i];
    if (s && ITEMS[s.id]?.wear && (i < HOTBAR || worn)) rows.push({ text: t('bag.wear', { item: nm(s.id) }), run: () => { if (!inv.wear(i)) hud.toast(t('bag.cant_wear')); } });
  }
  if (worn) for (const i of bagSlots(inv)) {
    const s = inv.slots[i];
    rows.push({ text: t('bag.take', { item: nm(s.id) }), note: count(s), run: () => { takeOut(game, i); } });
  }
  if (worn) for (let i = 0; i < HOTBAR; i++) {
    const s = inv.slots[i];
    if (s && ITEMS[s.id] && bagOK(s.id)) rows.push({ text: t('bag.store', { item: nm(s.id) }), note: count(s), run: () => { storeIn(game, i); } });
  }
  if (worn) rows.push({ text: t('bag.leave'), run: () => { const why = game.dropBackpack(); if (why) { hud.toast(why); return true; } hud.toast(t('gui.inventory.bag_left')); return false; } });
  if (full) rows.push({ text: t('bag.full_screen'), dim: false, run: () => { full(); return false; } });
  return rows;
}

export function openBag(game, list, full) {
  if (game.mode !== 'play' || game.busy || hud.asking) return false;
  return list.show({
    title: t('bag.carried'),
    rows: () => bagRows(game, full),
  });
}
