// Chest: two sides (the furniture and the backpack). A click on a slot moves the stack to the other side. It also serves
// for the backpack left on the ground, the horse's saddlebags, the bedside table, the chest of drawers and the wardrobe (in which only
// clothes fit). And the parked wheelbarrow: its 12 stacks and, below them, the row of its big things, each with its «Take»
// (barrow.js takeLoad); this file makes that row (index.html does not have it)
// The container's side is a column of compartments, DayZ style (the user, 2026-12-03): a wardrobe has its hanging rail,
// a shelf and two drawers, a chest of drawers three drawers… (COMPARTMENTS). Only a look over the same flat array of
// stacks: each compartment is a run of its slots, so saves, the network and the number of slots do not change. A header
// folds its compartment (its count, «3/6», and the icons of what is inside stay in view). Dragging a stack moves it to a
// slot (joining or swapping), onto a header (the first room of that compartment) or to the other side; a click still
// moves the whole stack across, Shift+click half of it
import { ITEMS, CHESTS, UNKNOWN_NAME } from '../items.js';
import { SLOTS, extraOf } from '../inventory.js';
import { blend, sameStack } from '../catch.js';
import { catchMark, catchText } from './catchmark.js';
import { itemIconUrl } from '../art/items.js';
import { HOTBAR } from '../inventory.js';
import { packRows } from './packlist.js';
import { stackL, stackKg, bagOK } from '../carry-items.js';
import { t, noun } from '../i18n.js';
import { shiftWithOther } from '../input.js';

const $ = id => document.getElementById(id);

// Each container's compartments, top to bottom: [id, stacks] (their names: gui.chest.part.<id>). The last one takes
// whatever the array has left (a chest that grew with modernSlots); one beyond a shorter, old array is left out. The
// saddlebags (no piece of furniture) split in two halves; anything else unknown is one space
export const COMPARTMENTS = {
  cofre: [['hold', 18]],
  armario: [['rail', 9], ['shelf', 6], ['drawer_top', 6], ['drawer_bottom', 6]],
  comoda: [['drawer_top', 6], ['drawer_middle', 6], ['drawer_bottom', 6]],
  mesita: [['top', 3], ['drawer', 6]],
  mochila: [['main', 19], ['pocket_left', 4], ['pocket_right', 4]],
  wheelbarrow: [['tray', 12]],
  cart: [['bed', 20], ['seat_box', 4]],
  // (a motor vehicle's, carbox.js: from a front seat the glovebox and that seat's door pocket; the boot and its side pockets)
  glovebox: [['glovebox', 4], ['door_pocket', 2]],
  boot: [['boot', 16], ['side_pocket_left', 2], ['side_pocket_right', 2]],
};
// Pure: the compartments of a container of that kind with len slots: [{ id, a, b }] (slots a to b - 1)
export function compartmentsOf(kind, len) {
  const plan = kind === 'saddlebags' ? [['bag_left', Math.ceil(len / 2)], ['bag_right', len]] : COMPARTMENTS[kind] || [['hold', len]], out = [];
  let a = 0;
  plan.forEach(([id, n], k) => { if (a >= len) return; const b = k === plan.length - 1 ? len : Math.min(len, a + n); out.push({ id, a, b }); a = b; });
  return out;
}

const CSS = `
#s-chest #ch-grid { display: flex; flex-direction: column; gap: 6px; max-height: 400px; overflow-y: auto; overscroll-behavior: contain; padding-right: 4px; scrollbar-gutter: stable; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, .4) transparent; }
.ch-sec { display: flex; flex-direction: column; gap: 4px; flex: none; }
.ch-sec-h { display: flex; align-items: center; gap: 8px; box-sizing: border-box; width: 100%; height: 28px; margin: 0; padding: 0 8px; font: 600 14px/1 var(--font-title); letter-spacing: .06em; text-transform: uppercase; text-align: left; color: var(--cream); background: rgba(0, 0, 0, .3); border: 1px solid transparent; border-radius: 4px; cursor: pointer; touch-action: none; }
.ch-sec-h:hover { background: rgba(255, 240, 210, .08); }
.ch-sec-h.drop-ok { border-color: var(--gold); }
.ch-sec-h i { flex: none; width: 10px; font-style: normal; font-size: 11px; color: var(--dim); transition: transform .12s; }
.ch-sec.shut .ch-sec-h i { transform: rotate(-90deg); }
.ch-sec-h span { flex: none; white-space: nowrap; }
.ch-sec-h .pv { flex: 1; display: flex; justify-content: flex-end; gap: 2px; min-width: 0; overflow: hidden; }
.ch-sec-h .pv img { flex: none; width: 20px; height: 20px; image-rendering: pixelated; opacity: .85; }
.ch-sec-h em { flex: none; min-width: 38px; font: 500 14px/1 var(--font-ui); font-style: normal; letter-spacing: 0; text-align: right; text-transform: none; color: var(--dim); font-variant-numeric: tabular-nums; }
.ch-sec-h em.full { color: #ffc86a; }
.ch-sec-g { display: grid; grid-template-columns: repeat(9, 44px); gap: 4px; }
.ch-sec.shut .ch-sec-g { display: none; }
body.ui-wood #ch-grid .slot.drop-ok { border-color: var(--gold); }
#ch-ghost { position: fixed; width: 40px; height: 40px; transform: translate(-50%, -50%); image-rendering: pixelated; pointer-events: none; z-index: 60; }
/* (the glass look: light headers, the player's colour on the one a stack goes to) */
body:not(.ui-wood) .ch-sec-h { color: var(--ink); background: rgba(255, 255, 255, .07); border-radius: var(--r-s); transition: background-color var(--t-sel); }
body:not(.ui-wood) .ch-sec-h:hover { background: rgba(255, 255, 255, .14); }
body:not(.ui-wood) .ch-sec-h.drop-ok { border-color: var(--accent); box-shadow: inset 3px 0 0 var(--accent); }
body:not(.ui-wood) .ch-sec-h i, body:not(.ui-wood) .ch-sec-h em { color: var(--ink-2); }
body:not(.ui-wood) .ch-sec-h em.full { color: var(--accent-2); }
`;
let styled = false;
function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }

// The compartments folded, by kind of container and compartment ('armario:rail'): for this session, all containers alike
const shut = new Set();

function cell(parent, onDown) {
  const el = document.createElement('div');
  el.className = 'slot';
  el.innerHTML = '<img alt="" draggable="false"><b></b>';
  el.addEventListener('pointerdown', onDown);
  parent.append(el);
  return el;
}
function paint(el, s) {
  const img = el.querySelector('img');
  if (s) { const url = itemIconUrl(s.id, s.color); if (img.getAttribute('src') !== url) img.src = url; img.hidden = false; const of = catchText(s); el.title = (ITEMS[s.id]?.name || UNKNOWN_NAME) + (of ? ` (${of})` : ''); }   // (without ITEMS: from a newer version)
  else { img.hidden = true; el.title = ''; }
  catchMark(el, s);
  el.querySelector('b').textContent = s && s.n > 1 ? s.n : '';
}
// Pure: n of the stack s into the slots a to b - 1 of chest: first onto stacks of its own, then into holes. What did not fit
function fill(chest, s, n, a, b) {
  const max = ITEMS[s.id]?.stack || 0;   // (one of a newer version: only a hole of its own)
  for (let j = a; j < b && n > 0 && max; j++) { const c = chest[j]; if (c && c !== s && c.n < max && sameStack(c, s)) { const k = Math.min(n, max - c.n); blend(c, s, k); n -= k; } }   // (fish, with those of its day)
  for (let j = a; j < b && n > 0; j++) if (!chest[j]) { chest[j] = { ...s, n: max ? Math.min(n, max) : n }; n -= chest[j].n; }
  return n;
}

export function initChestUI(game, { onClose }) {
  style();
  // The content is not kept: another player, or whoever runs the world, may change it or remove the furniture with the
  // window open. tile: where the furniture is (and scene, in which scene); source: where to read what is not in a tile
  // from (the horse's saddlebags, which notify with onChange)
  let tile = null, scene = null, source = null, onChange = null, wardrobe = false, hintTimer = 0, shown = '';
  let titleOf = null, may = null;   // (the saddlebags: their title with the kg, and whether this game may move their stacks now)
  let fits = null, own = null;     // (a vehicle's, carbox.js: how many of a stack its compartment takes by weight; its own big things' row)
  let kind = 'cofre', built = '', parts = [];   // (the compartments drawn: [{ id, a, b, el, head }])
  const grid = $('ch-grid'), chestCells = [], bagCells = [];
  for (let i = 0; i < SLOTS; i++) bagCells.push(cell($('ch-bag'), e => grab(e, 'bag', i)));

  const current = () => (tile ? (game.scene === scene ? game.scene.chestAt?.(...tile) : null) : source?.()) || null;
  const changed = () => { if (tile) { game.scene.chestTouched(...tile); game.barrow?.stacksChanged(tile); } else onChange?.(); refresh(); };
  // (the wheelbarrow's big things: a row under its stacks)
  const loadsEl = document.createElement('div');
  loadsEl.id = 'ch-loads';
  loadsEl.style.cssText = 'display:none;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0 2px;font-size:15px';   // (display, not hidden: an inline display would beat it)
  grid.after(loadsEl);
  const loadsOf = () => (own ? own.list() : tile && game.scene === game.world && game.barrow?.isAt?.(tile) ? game.barrow.loadsAt(tile) : null);
  const loadsSig = loads => (loads ? JSON.stringify(loads) + (own ? own.sig?.() || '' : game.barrow.pending?.size || 0) : '');
  function paintLoads(loads) {
    loadsEl.style.display = loads ? 'flex' : 'none';
    loadsEl.textContent = '';
    if (!loads) return;
    const label = document.createElement('span');
    label.textContent = own ? t('gui.chest.loads_of', { n: loads.length, of: own.most }) : t('gui.chest.loads', { n: loads.length });
    loadsEl.append(label);
    loads.forEach(([id], i) => {
      const b = document.createElement('button'), wait = own ? !!own.wait?.(i) : game.barrow.waiting('take', tile, i);
      b.className = 'btn'; b.style.cssText = 'width:auto;margin:0;padding:4px 10px;font-size:15px';
      b.textContent = `${ITEMS[id]?.name || UNKNOWN_NAME} · ${wait ? t('barrow.wait') : t('gui.chest.take_load')}`;
      b.title = t('carry.take', { item: noun('item', id) });
      b.disabled = wait;
      b.addEventListener('pointerdown', e => { e.preventDefault(); const at = tile; if (own) own.take(i); else game.barrow.takeLoad(at, i); refresh(); });
      loadsEl.append(b);
    });
  }

  // The compartments of this container, drawn once per kind and size (the cells stay the same elements in between)
  function build(len) {
    grid.textContent = ''; chestCells.length = 0; grid.style.minHeight = '';
    built = `${kind}:${len}`;
    parts = compartmentsOf(kind, len).map((p, k) => {
      const el = document.createElement('div'), head = document.createElement('button'), cells = document.createElement('div');
      el.className = 'ch-sec'; el.dataset.part = p.id; el.classList.toggle('shut', shut.has(`${kind}:${p.id}`));
      head.type = 'button'; head.className = 'ch-sec-h'; head.dataset.k = k;
      head.innerHTML = '<i>▾</i><span></span><div class="pv"></div><em></em>';
      head.children[1].textContent = t('gui.chest.part.' + p.id);
      head.addEventListener('click', () => fold(k));
      cells.className = 'ch-sec-g';
      for (let j = p.a; j < p.b; j++) { const c = cell(cells, e => grab(e, 'chest', j)); c.dataset.i = j; chestCells.push(c); }
      el.append(head, cells); grid.append(el);
      return { ...p, el, head };
    });
  }
  // The column keeps the height it has with everything open: folding leaves the room below, nothing under it jumps
  function fit() {
    if (!grid.offsetParent || grid.style.minHeight) return;
    const was = parts.map(p => p.el.classList.contains('shut'));
    parts.forEach(p => p.el.classList.remove('shut'));
    const h = grid.scrollHeight;
    parts.forEach((p, k) => p.el.classList.toggle('shut', was[k]));
    grid.style.minHeight = `${Math.min(h, 400)}px`;
  }
  function fold(k) {
    const p = parts[k];
    if (!p) return;
    fit();
    const key = `${kind}:${p.id}`, now = !shut.has(key);
    if (now) shut.add(key); else shut.delete(key);
    p.el.classList.toggle('shut', now);
    paintHead(p, current());
  }
  // A header: its count and, folded, the icons of what it holds
  function paintHead(p, chest) {
    const em = p.head.lastChild, pv = p.head.children[2], inside = chest ? chest.slice(p.a, p.b).filter(Boolean) : [], n = p.b - p.a;
    em.textContent = t('gui.chest.part_count', { n: inside.length, of: n });
    em.classList.toggle('full', inside.length >= n);
    p.head.title = t('gui.chest.part_title', { n: inside.length, of: n });
    const icons = p.el.classList.contains('shut') ? inside.slice(0, 6).map(s => itemIconUrl(s.id, s.color)) : [];
    if (pv.dataset.sig === icons.join()) return;
    pv.dataset.sig = icons.join(); pv.textContent = '';
    for (const url of icons) { const img = document.createElement('img'); img.alt = ''; img.draggable = false; img.src = url; pv.append(img); }
  }

  // (the saddlebags' lock, or a chest's of the world, chestlock.js, is not, or no longer, this game's: nothing moves)
  const frozen = () => (!!may && !may()) || (!!tile && !!game.chestlock && !game.chestlock.mine(tile));
  let lockShown = 'ok';
  // The chest's lock, said in the hint line: «Opening the chest…» or who is using it
  function lockHint() {
    const s = tile && game.chestlock ? game.chestlock.state(tile) : 'ok';
    if (s === lockShown) return;
    lockShown = s;
    if (s === 'ok') { hint(); return; }
    const el = $('ch-hint');
    el.textContent = s === 'wait' ? t('gui.chest.lock_wait') : t('gui.chest.lock_busy', { name: s }); el.classList.add('no');
    clearTimeout(hintTimer);
  }
  function refuse(text) {
    const el = $('ch-hint');
    el.textContent = text; el.classList.add('no');
    clearTimeout(hintTimer); hintTimer = setTimeout(hint, 1800);
  }
  // n of the chest's stack i (all of it, by default) to the backpack
  function toBag(i, n = Infinity) {
    if (frozen()) return;
    const chest = current(), s = chest?.[i];
    if (!s || !ITEMS[s.id]) return;   // (what comes from a newer version stays in the chest: here it cannot be used, and it is not lost)
    const want = Math.min(n, s.n), left = game.inv.add(s.id, want, extraOf(s)), rest = s.n - want + left;
    chest[i] = rest ? { ...s, n: rest } : null;
    if (left < want) game.freshness?.own();   // (gone off in the chest: it turns now)
    // (nothing went: why, by litres, kg or the hands; carry.js)
    if (left === want && game.inv.weight) { const I = game.inv, U = I.use(), one = stackL({ ...s, n: 1 }), w = stackKg({ ...s, n: 1 }); refuse(!bagOK(s.id) ? t('carry.hands_full') : t(I.bag && U.bagKg + w > I.bag.kg && U.bagL + one <= I.bag.L ? 'carry.bag_too_heavy' : I.bag ? 'carry.no_room_bag' : 'carry.no_room_pockets', { item: noun('item', s.id) })); }
    changed();
  }
  // n of the backpack's stack i (all of it, by default) to the chest: anywhere (where: null), to the slot where.at or
  // into the compartment where.part
  function toChest(i, n = Infinity, where = null) {
    if (frozen()) return;
    const chest = current(), s = game.inv.slots[i];
    if (!chest || !s) return;
    if (wardrobe && !ITEMS[s.id].wear) { refuse(t('gui.chest.wardrobe_only', { item: { name: ITEMS[s.id].name } })); return; }
    const want = Math.min(n, s.n), [a, b] = where?.at !== undefined ? [where.at, where.at + 1] : where?.part ? [where.part.a, where.part.b] : [0, chest.length];
    const left = fits ? fillKg(chest, s, want, a, Math.min(b, chest.length)) : fill(chest, s, want, a, Math.min(b, chest.length));
    if (left === want) { if (where || fits) refuse(t(fits && chest.slice(a, b).some(c => !c || sameStack(c, s)) ? 'gui.chest.too_heavy' : 'gui.chest.no_room')); return; }
    game.inv.take(i, want - left, true);
    changed();
  }
  // (with weights, carbox.js: compartment by compartment, as many as each takes; out: a slot of the chest the stack leaves, not counted)
  const partAt = i => parts.find(p => i >= p.a && i < p.b) || null;
  function fillKg(chest, s, n, a, b, out = -1) {
    let left = n;
    for (const p of parts) {
      if (left <= 0) break;
      const x = Math.max(a, p.a), y = Math.min(b, p.b);
      if (x >= y) continue;
      const k = Math.max(0, Math.min(left, fits(chest, s, left, p.id, out)));
      if (k) left -= k - fill(chest, s, k, x, y);
    }
    return left;
  }
  // Within the chest: the stack i onto the slot j (joined if it is the same, swapped if not) or into the compartment part
  function moveIn(i, j) {
    if (i === j || frozen()) return;
    const chest = current(), s = chest?.[i];
    if (!s || !(j >= 0 && j < chest.length)) return;
    const d = chest[j], max = ITEMS[s.id]?.stack || 0;
    if (fits && partAt(i) !== partAt(j)) {   // (into another compartment: its weight; a swap, the other stack's into this one's)
      const swap = d && !(max && sameStack(d, s));
      if (fits(chest, s, s.n, partAt(j)?.id, swap ? [i, j] : [i]) < s.n || (swap && fits(chest, d, d.n, partAt(i)?.id, [i, j]) < d.n)) { refuse(t('gui.chest.too_heavy')); return; }
    }
    if (d && max && d.n < max && sameStack(d, s)) { const k = Math.min(s.n, max - d.n); blend(d, s, k); s.n -= k; if (!s.n) chest[i] = null; }
    else { chest[i] = d || null; chest[j] = s; }
    changed();
  }
  function moveToPart(i, part) {
    if (frozen() || (i >= part.a && i < part.b)) return;
    const chest = current(), s = chest?.[i];
    if (!s) return;
    const left = fits ? fillKg(chest, s, s.n, part.a, Math.min(part.b, chest.length), i) : fill(chest, s, s.n, part.a, Math.min(part.b, chest.length));
    if (left === s.n) { refuse(t(fits ? 'gui.chest.too_heavy' : 'gui.chest.no_room')); return; }
    if (left) s.n = left; else chest[i] = null;
    changed();
  }

  // Dragging a stack (from a cell of the chest, a slot of the hotbar or a row of the backpack): a press without moving
  // is the click of always, on release. The image that follows the cursor is this window's own, on the body: #inv-ghost
  // lives in the inventory window (hidden while it is shut, and under this one when not), and its drags are its own
  const ghost = document.createElement('img');
  ghost.id = 'ch-ghost'; ghost.alt = ''; ghost.hidden = true; ghost.draggable = false;
  document.body.append(ghost);
  let drag = null, hot = null;
  function grab(e, from, i) {
    e.preventDefault();
    shiftWithOther();   // (Shift+click moves half: it does not crouch or sit too, as on the canvas, input.js)
    if (e.button > 0) return;
    drag = { from, i, x: e.clientX, y: e.clientY, shift: e.shiftKey, el: e.currentTarget, moving: false };
  }
  const stackOf = d => (d.from === 'chest' ? current()?.[d.i] : game.inv.slots[d.i]) || null;
  function targetAt(x, y) {
    const under = document.elementFromPoint(x, y);
    const c = under?.closest?.('#ch-grid .slot');
    if (c) return { el: c, at: +c.dataset.i };
    const h = under?.closest?.('.ch-sec-h');
    if (h) return { el: h, part: parts[+h.dataset.k] };
    if (under?.closest?.('#ch-bag, #ch-pack, #ch-hint')) return { bag: true };
    return null;
  }
  const light = el => { if (hot === el) return; hot?.classList.remove('drop-ok'); hot = el; hot?.classList.add('drop-ok'); };
  function endDrag() {
    if (drag?.el) drag.el.classList.remove('lift');
    drag = null; light(null);
    ghost.hidden = true;
  }
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    if (e.isTrusted && !e.buttons) { endDrag(); return; }   // (released where the page did not see it)
    if (!drag.moving) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) <= 5) return;
      const s = stackOf(drag);
      if (!s || frozen()) { drag = null; return; }
      drag.moving = true; drag.el?.classList.add('lift');
      ghost.src = itemIconUrl(s.id, s.color); ghost.hidden = false;
    }
    ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
    const to = targetAt(e.clientX, e.clientY);
    light(to?.el && !(to.at === drag.i && drag.from === 'chest') ? to.el : null);
  }, true);
  window.addEventListener('pointerup', e => {
    if (!drag) return;
    const d = drag;
    endDrag();
    if (!d.moving) {   // (a click: the whole stack across; with Shift, half of it)
      if (!d.el?.contains(e.target)) return;
      const s = stackOf(d), n = d.shift && s ? Math.ceil(s.n / 2) : Infinity;
      if (d.from === 'chest') toBag(d.i, n); else toChest(d.i, n);
      return;
    }
    const to = targetAt(e.clientX, e.clientY);
    if (!to) return;
    if (d.from === 'chest') { if (to.bag) toBag(d.i); else if (to.part) moveToPart(d.i, to.part); else moveIn(d.i, to.at); }
    else if (!to.bag) toChest(d.i, Infinity, to);
  }, true);
  window.addEventListener('pointercancel', () => { if (drag) endDrag(); }, true);
  window.addEventListener('blur', () => { if (drag) endDrag(); });

  function refresh(top = false) {
    const chest = current();
    if (!chest) return;
    if (built !== `${kind}:${chest.length}`) build(chest.length);
    const loads = loadsOf();
    shown = JSON.stringify(chest) + loadsSig(loads);
    if (titleOf) { const s = titleOf(); if ($('ch-title').textContent !== s) $('ch-title').textContent = s; }
    chestCells.forEach((el, i) => paint(el, chest[i]));
    for (const p of parts) paintHead(p, chest);
    paintLoads(loads);
    // (the weight inventory: the hotbar and, below it, the list of the backpack, packlist.js)
    if (game.inv.weight) { bagCells.forEach((el, i) => { el.hidden = i >= HOTBAR; if (i < HOTBAR) paint(el, game.inv.slots[i]); }); packRows($('ch-bag'), game.inv, toChest, { top, arms: game.carry?.armsKg() || 0, bind: row => row.addEventListener('pointerdown', e => grab(e, 'bag', +row.dataset.i)) }).hidden = false; }
    else {
      if ($('ch-pack')) { $('ch-pack').hidden = true; for (const el of bagCells) el.hidden = false; }   // (a game without it, after one with it)
      bagCells.forEach((el, i) => { paint(el, game.inv.slots[i]); el.classList.toggle('locked', !game.inv.usable(i)); });
    }
  }
  let into = null;   // (the furniture as a noun, { name, g }; null: the saddlebags)
  function hint() { const el = $('ch-hint'); el.classList.remove('no'); el.textContent = wardrobe ? t('gui.chest.hint_wardrobe') : into ? t('gui.chest.hint', { chest: into }) : t('gui.chest.hint_bags'); }
  $('ch-close').onclick = () => onClose();
  return {
    refresh,
    // Every so often, with the window open: if the furniture is no longer there, false (it must be closed); if it has
    // changed, it is repainted
    check() {
      const chest = current();
      if (!chest) return false;
      fit();
      if (JSON.stringify(chest) + loadsSig(loadsOf()) !== shown) refresh();
      lockHint();
      return true;
    },
    close() { if (tile) game.chestlock?.release(); if (tile && scene) game.carry?.sackClosed?.(scene, tile); tile = scene = source = onChange = titleOf = may = fits = own = null; loadsEl.style.display = 'none'; endDrag(); },
    // src: what is inside, only for what is not in a tile: a function that returns it
    // opts: { title, may } (the saddlebags: see game.onChest in menus.js); a vehicle's (carbox.js) also { kind (its compartments,
    // COMPARTMENTS), into (its name as a noun, for the hint), fits(chest, s, n, compartment, out) (how many of s its weight
    // lets in), loads: { list(), most, take(i), wait(i), sig() } (its big things' row) }
    open(src, at, cb, opts = {}) {
      if (at) game.chestlock?.take(at); else if (tile) game.chestlock?.release();   // (playing together: one writer at a time, chestlock.js)
      tile = at; scene = game.scene; source = typeof src === 'function' ? src : () => src; onChange = cb;
      titleOf = typeof opts.title === 'function' ? opts.title : null; may = typeof opts.may === 'function' ? opts.may : null;
      fits = typeof opts.fits === 'function' ? opts.fits : null; own = opts.loads && typeof opts.loads.list === 'function' ? opts.loads : null;
      const id = at && (game.scene.at?.('placed', ...at) || '').split('@')[0], c = CHESTS[id] ? id : 'cofre';
      into = at ? { name: ITEMS[c].name, g: CHESTS[c][1].startsWith('la ') ? 'f' : 'm' } : opts.into || null; wardrobe = id === 'armario';
      kind = at ? c : COMPARTMENTS[opts.kind] ? opts.kind : 'saddlebags'; built = '';   // (drawn again: a new opening measures its own height)
      $('ch-title').textContent = at ? ITEMS[c].name : titleOf ? titleOf() : t('gui.chest.saddlebags');
      clearTimeout(hintTimer); hint(); lockShown = 'ok'; lockHint();
      endDrag();
      refresh(true);
      requestAnimationFrame(fit);
    },
  };
}
