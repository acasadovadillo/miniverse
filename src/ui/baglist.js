// What you carry, as a list (docs/planes/PLAN-inventario-sin-menus.md, parts 2, 3 and 6), opened with I or with E in the
// tool wheel: there is no inventory screen any more. One row per thing, as GTA VI's lists; picking one opens what can be
// done with it (a sub-list: Esc goes back):
//   what is worn (the backpack and what goes over the clothes first, underwear last): take it off, dye it
//   what the hands and pockets carry: put it on, eat or drink it, put it in the backpack, drop one or all of it (creative: delete it)
//   what the backpack carries: take it out (to the hands or the pockets) — one press, no sub-list
// then (admin mode) every item there is, by kind.
// Nothing goes from one container to another without passing through the player: a drawer's food is first taken out of
// the backpack here, then put in the drawer (ui/chestlist.js). The weight inventory (carry.js) decides what fits: inv.move
// refuses and says why (the pockets' 3 L, the bag's litres and kg).
import { t, noun } from '../i18n.js';
import { slotKey } from '../keymap.js';
import { HOTBAR } from '../inventory.js';
import { ITEMS, LEGACY_ITEMS } from '../items.js';
import { bagOK, catOf, CATS } from '../carry-items.js';
import { DYES } from '../looks.js';
import { hud } from './hud.js';
import { sameStack } from '../catch.js';

const BODY = new Set(['torso', 'piernas', 'calcetines', 'pies', 'encima']);   // (the clothes themselves: after the hat, glasses, gloves)
const count = s => (s.n > 1 ? `×${s.n}` : '');
// (an item with no name in the language files yet: the name in items.js, as the old screen showed it)
const nm = id => (t('item.' + id) !== 'item.' + id ? noun('item', id) : { name: ITEMS[id]?.name || id });
const nameOf = id => t('bag.name', { item: nm(id) });
const edible = id => { const d = ITEMS[id]; return !!d && (!!d.food || !!d.heal || !!d.buff || !!d.drink || !!d.med || catOf(id) === 'fish'); };

function bagSlots(inv) {
  if (inv.weight) return inv.listSlots();
  const out = [];
  for (let i = HOTBAR; i < inv.cap; i++) if (inv.slots[i]) out.push(i);
  return out;
}
// To the hands or pockets: onto the same stack there, or a free slot of the hotbar
function takeOut(inv, i) {
  const s = inv.slots[i];
  if (!s) return;
  let to = -1;
  for (let k = 0; k < HOTBAR && to < 0; k++) if (inv.slots[k] && sameStack(inv.slots[k], s) && inv.slots[k].n < (ITEMS[s.id].stack || 1)) to = k;
  for (let k = 0; k < HOTBAR && to < 0; k++) if (!inv.slots[k]) to = k;
  if (to < 0) { hud.toast(t('bag.no_free_hand', { item: nm(s.id) })); return; }
  inv.move(i, to);
}
// Into the backpack: onto the same stack in it, or a free place (the weight inventory's list grows as needed)
function storeIn(inv, i) {
  const s = inv.slots[i], S = inv.slots;
  if (!s) return false;
  let to = -1;
  const end = inv.weight ? S.length : inv.cap;
  for (let k = HOTBAR; k < end && to < 0; k++) if (S[k] && sameStack(S[k], s) && S[k].n < (ITEMS[s.id].stack || 1)) to = k;
  for (let k = HOTBAR; k < end && to < 0; k++) if (!S[k]) to = k;
  let grew = false;
  if (to < 0 && inv.weight) { S.push(null); to = S.length - 1; grew = true; }
  if (to < 0) { hud.toast(t('bag.full', { item: nm(s.id) })); return false; }
  inv.move(i, to);
  if (grew && !S[to]) S.pop();
  return S[i] !== s;
}
function drop(game, i, all) {
  const inv = game.inv, s = inv.slots[i];
  if (!s) return;
  const n = all ? s.n : 1, { id, n: _, inHands: _h, ...extra } = s;
  if (game.gather.throwOut(id, n, Object.keys(extra).length ? extra : undefined)) inv.take(i, n, true);
  else hud.toast(t('gui.inventory.no_drop_inside'));
}

// The colours a worn thing can be dyed (looks.js DYES), each with its swatch
function dyeList(game, list, slot) {
  const inv = game.inv, it = inv.equip[slot];
  list.show({
    title: t('bag.dye_title', { item: nm(it.id) }),
    rows: () => DYES.map((c, k) => ({ text: t('dye.' + k), swatch: c, note: inv.equip[slot]?.color === c ? '✓' : '', run: () => { const w = inv.equip[slot]; if (!w) return false; w.color = c; inv.changed(); return false; } })),
  }, true);
}
// What can be done with what is worn in a slot
function wornList(game, list, slot) {
  const inv = game.inv;
  list.show({
    title: () => (inv.equip[slot] ? nameOf(inv.equip[slot].id) : ''),
    rows: () => {
      const it = inv.equip[slot];
      if (!it) return [];
      const out = [{ text: t('bag.unwear', { item: nm(it.id) }), run: () => { const why = inv.unwear(slot); if (why) { hud.toast(why); return true; } return false; } }];
      if (ITEMS[it.id]?.wear && !ITEMS[it.id].armor && !ITEMS[it.id].noDye && slot !== 'espalda') out.push({ text: t('bag.dye'), note: '›', run: () => { dyeList(game, list, slot); } });
      if (slot === 'espalda') out.push({ text: t('bag.leave'), run: () => { const why = game.dropBackpack(); if (why) { hud.toast(why); return true; } hud.toast(t('gui.inventory.bag_left')); list.close(true); return true; } });
      return out;
    },
  }, true);
}
// Which of the keys 1-9 a thing goes on (what the old screen did by dragging): swapped with what was there
function keyList(game, list, i) {
  const inv = game.inv;
  list.show({
    title: t('bag.to_key'),
    rows: () => Array.from({ length: HOTBAR }, (_, k) => ({
      text: t('bag.key_n', { n: slotKey(k + 1) }), note: inv.slots[k] ? nameOf(inv.slots[k].id) : '', dim: k === i,
      run: () => { inv.move(i, k); list.close(); list.close(); return true; },   // (back to what you carry: the thing's own list is of the other key now)
    })),
  }, true);
}
// What can be done with what the hands or pockets carry in slot i
function carriedList(game, list, i) {
  const inv = game.inv, was = inv.slots[i]?.id;
  list.show({
    title: () => (inv.slots[i] ? nameOf(inv.slots[i].id) : ''),
    rows: () => {
      const s = inv.slots[i];
      if (!s || s.id !== was) return [];
      const out = [];
      if (ITEMS[s.id]?.wear) out.push({ text: t('bag.wear', { item: nm(s.id) }), run: () => { if (!inv.wear(i)) { hud.toast(t('bag.cant_wear')); return true; } return false; } });
      if (edible(s.id)) out.push({ text: t(ITEMS[s.id]?.med ? 'bag.take_med' : ITEMS[s.id]?.drink ? 'bag.drink' : 'bag.eat', { item: nm(s.id) }), run: () => { game.gather.eat(i); return !!inv.slots[i]; } });
      if (inv.equip.espalda && bagOK(s.id)) out.push({ text: t('bag.store', { item: nm(s.id) }), run: () => !storeIn(inv, i) });
      out.push({ text: t('bag.to_key'), note: `${slotKey(i + 1)} ›`, run: () => { keyList(game, list, i); } });
      out.push({ text: t('bag.drop_one'), run: () => { drop(game, i, false); return !!inv.slots[i]; } });
      // (creative: gone for good, all of it, nothing left on the ground)
      if (game.admin) out.push({ text: t('bag.delete'), note: count(s), run: () => { if (inv.slots[i]) inv.take(i, inv.slots[i].n, true); hud.toast(t('bag.deleted', { item: nm(s.id) })); return false; } });
      if (s.n > 1) out.push({ text: t('bag.drop_all', { n: s.n }), run: () => { drop(game, i, true); return false; } });
      return out;
    },
  }, true);
}
// Admin mode: every item there is, by kind (what the old screen's catalogue gave): a whole stack, as it did
function giveList(game, list) {
  const kinds = new Map();
  for (const id of Object.keys(ITEMS)) {
    if (LEGACY_ITEMS[id] || ITEMS[id].hide) continue;
    const k = catOf(id);
    if (!kinds.has(k)) kinds.set(k, []);
    kinds.get(k).push(id);
  }
  const order = Object.keys(CATS).filter(k => kinds.has(k));
  list.show({
    title: t('bag.all_items'),
    rows: () => order.map(k => ({ text: t('cat.' + k), note: `${kinds.get(k).length} ›`, run: () => {
      const ids = kinds.get(k).slice().sort((a, b) => (ITEMS[a].name || a).localeCompare(ITEMS[b].name || b));
      list.show({
        title: t('cat.' + k),
        rows: () => ids.map(id => ({ text: nameOf(id), run: () => {
          const inv = game.inv, n = ITEMS[id].stack || 1;
          if (inv.add(id, n) === n) hud.toast(t(!bagOK(id) ? 'carry.hands_full' : inv.equip.espalda ? 'carry.no_room_bag' : 'carry.no_room_pockets', { item: nm(id) }));
          else hud.toast(t('bag.given', { item: nm(id) }));
        } })),
      }, true);
    } })),
  }, true);
}

export function bagRows(game, list) {
  const inv = game.inv, rows = [], worn = !!inv.equip.espalda;
  const order = slot => (slot === 'espalda' ? 0 : /^interior/.test(slot) ? 3 : BODY.has(slot) ? 2 : 1);
  for (const [slot, it] of Object.entries(inv.equip).sort(([a], [b]) => order(a) - order(b))) {
    if (!it || !ITEMS[it.id]) continue;
    rows.push({ text: nameOf(it.id), note: t('bag.worn') + ' ›', run: () => { wornList(game, list, slot); } });
  }
  for (let i = 0; i < HOTBAR; i++) {
    const s = inv.slots[i];
    if (s && ITEMS[s.id]) rows.push({ text: nameOf(s.id), note: `${count(s)} ›`, run: () => { carriedList(game, list, i); } });
  }
  if (worn) for (const i of bagSlots(inv)) {
    const s = inv.slots[i];
    rows.push({ text: t('bag.take', { item: nm(s.id) }), note: count(s), run: () => { takeOut(inv, i); } });
  }
  if (game.admin) rows.push({ text: t('bag.all_items'), note: '›', run: () => { giveList(game, list); } });
  return rows;
}

export function openBag(game, list) {
  if (game.mode !== 'play' || game.busy || hud.asking) return false;
  return list.show({ title: t('bag.carried'), rows: () => bagRows(game, list) });
}
