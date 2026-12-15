// The backpack as a list (the weight inventory, the default: see ../carry.js). Instead of the 27 slots of the
// backpack: the load bar (kg of what you carry and what you carry comfortably), what the arms carry, tabs by kind and one
// row per stack, the heaviest first. A click shows it in the details below (the same #inv-info); dragging a row to a
// slot of the hotbar puts it at hand, to the body puts it on, out of the window drops it. The chest window shows the same
// rows on the side of the backpack (packRows). Nothing of index.html changes: this file adds its elements and its CSS
import { ITEMS, conditionText } from '../items.js';
import { tearStage } from '../clothing.js';
import { HOTBAR } from '../inventory.js';
import { stackKg, stackL, BULKY, HEAVY, POCKETS_L } from '../carry-items.js';
import { itemIconUrl } from '../art/items.js';
import { stateText } from '../catch.js';
import { catchMark, catchText } from './catchmark.js';
import { t } from '../i18n.js';
import { wearWord } from '../worntool.js';
import { apagada } from '../opciones.js';

// (enfermar) A canteen or a jug with still water in it, not boiled (needs.js s.foul): said in its tooltip
const SICK_OFF = apagada('enfermar');
export const foulTag = s => (!SICK_OFF && s?.sips > 0 && s.foul > 0 ? ` · ${t('needs.canteen.dirty')}` : '');

const $ = id => document.getElementById(id);
const CSS = `
#pk-top { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
.pk-load { display: flex; align-items: center; gap: 8px; font-size: 15px; color: var(--dim); }
.pk-load > span { flex: none; }
.pk-bar { position: relative; flex: 1; height: 9px; background: rgba(0, 0, 0, .45); border: 1px solid rgba(255, 255, 255, .16); border-radius: 2px; overflow: hidden; }
.pk-bar i { position: absolute; left: 0; top: 0; bottom: 0; background: #8fbf62; transition: width .2s; }
.pk-bar.heavy i { background: #e3a948; } .pk-bar.over i { background: #e0603f; }
.pk-bar s { position: absolute; top: 0; bottom: 0; left: 66.67%; width: 2px; background: rgba(255, 248, 232, .55); }
.pk-bar u { position: absolute; top: 0; bottom: 0; background: repeating-linear-gradient(-45deg, #d9b45a 0 4px, #7a5a24 4px 7px); opacity: .9; }   /* (what the arms carry, apart) */
.pk-load b { flex: none; font: 500 16px/1 var(--font-title); letter-spacing: .02em; font-variant-numeric: tabular-nums; color: var(--cream); white-space: nowrap; }
.pk-load.heavy b { color: #ffc86a; } .pk-load.over b { color: #ff8a6a; }
.pk-vol { flex-wrap: wrap; } .pk-vol em { flex-basis: 100%; font-style: normal; font-size: 13px; color: var(--dim); text-align: right; } .pk-vol em[hidden] { display: none; }
.pk-arms { display: flex; align-items: center; gap: 8px; padding: 3px 4px 3px 8px; font-size: 15px; background: rgba(255, 178, 74, .12); box-shadow: inset 3px 0 0 var(--accent-2); border-radius: var(--r-s); }
.pk-arms img { width: 30px; height: 30px; } .pk-arms span { flex: 1; } .pk-arms .btn { width: auto; flex: none; margin: 0; padding: 3px 10px; font-size: 15px; }   /* (not the global .btn width: 100%) */
#pk-box { display: flex; flex-direction: column; gap: 5px; width: 428px; min-height: 120px; }
.pk-tabs { display: flex; gap: 3px; flex-wrap: wrap; }
.pk-tabs button { padding: 2px 8px; font: 500 14px var(--font-ui); color: var(--tab-ink); background: var(--tab-bg); border: 1px solid var(--tab-line); border-radius: 4px; cursor: pointer; }
.pk-tabs button.on { color: var(--tab-on-ink); border-color: var(--tab-on-line); background: var(--tab-on-bg); }
.pk-list { display: flex; flex-direction: column; gap: 2px; max-height: 204px; overflow-y: auto; padding-right: 4px; scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, .4) transparent; }
.pk-list::-webkit-scrollbar { width: 8px; } .pk-list::-webkit-scrollbar-track { background: rgba(0, 0, 0, .3); border-radius: 4px; } .pk-list::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, .4); border-radius: 4px; }
.pk-list.more { -webkit-mask-image: linear-gradient(#000 calc(100% - 30px), transparent); mask-image: linear-gradient(#000 calc(100% - 30px), transparent); }   /* (there is more below) */
.pk-more { margin-top: -2px; font-size: 13px; text-align: center; color: var(--gold); pointer-events: none; }
.pk-more[hidden] { display: none; }
.pk-row { display: grid; grid-template-columns: 30px 1fr auto 104px; align-items: center; gap: 8px; min-height: 32px; padding: 1px 6px; font-size: 15px; background: rgba(0, 0, 0, .28); border: 1px solid transparent; border-radius: 4px; cursor: pointer; touch-action: none; }
.pk-row { position: relative; }   /* (a garment's tear bar, under its name) */
.pk-row .tear { position: absolute; left: 44px; width: 120px; bottom: 2px; height: 3px; background: #1a120c; pointer-events: none; }
.pk-row .tear span { display: block; height: 100%; background: #a8865a; } .pk-row .tear.torn span { background: #7e4a2c; }
.pk-row:hover { background: rgba(255, 240, 210, .07); } .pk-row.sel { border-color: var(--gold); } .pk-row.lift { opacity: .4; }
.pk-row img { width: 30px; height: 30px; } .pk-row span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--cream); }
.pk-row em { font-style: normal; color: var(--dim); font-variant-numeric: tabular-nums; } .pk-row b { font-weight: 500; text-align: right; color: var(--dim); font-variant-numeric: tabular-nums; white-space: nowrap; }
/* (the glass look: the row chosen is a white bar with dark text) */
body:not(.ui-wood) .pk-row.sel { background: #fff; } body:not(.ui-wood) .pk-row.sel :is(span, em, b) { color: #0c0e12; }
.pk-none { padding: 8px 4px; font-size: 15px; color: var(--dim); }
#pk-top[hidden], #pk-box[hidden], .pk-arms[hidden], .pk-none[hidden], .pk-bar[hidden], #ch-pack[hidden] { display: none; }
body.pk-on #inv-grid { display: none; }
#ch-pack { display: flex; flex-direction: column; gap: 5px; width: 428px; margin-top: 5px; }
#ch-pack .pk-list { max-height: 170px; }
`;
let styled = false;
export function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }

// The kind of a thing, for the tabs
export function kindOf(id) {
  const d = ITEMS[id];
  if (!d) return 'other';
  if (d.wear) return 'clothes';
  if (d.tool || d.weapon || d.bow || id === 'flecha' || d.vehicle || id === 'brujula' || id === 'compass_north' || /^mapa/.test(id) || id === 'pelota' || id === 'cepillo') return 'tools';
  if (d.food || d.heal || d.potion || d.buff || d.canteen) return 'food';   // (the canteen and the jug go with the drinks)
  if (d.place || d.seed || d.sapling || d.flower || d.bug || d.fossil || d.relic || d.gem) return 'other';
  return 'materials';
}
const TABS = ['all', 'tools', 'materials', 'food', 'clothes', 'other'];
const kg = n => Math.round(n * 10) / 10;
const lit = n => (n >= 1 || n === 0 ? Math.round(n * 10) / 10 : Math.round(n * 100) / 100);
// The backpack's litres (a bar) and kg, and the pockets' litres: what limits what goes in (carry.js WeightInventory). Red
// over the limit (an older game, until its sack goes down)
export function volLine(el, inv) {
  const U = inv.use?.();
  el.hidden = !U;
  if (!U) return;
  if (!el.firstChild) el.innerHTML = '<span></span><div class="pk-bar"><i></i></div><b></b><em></em>';
  const [label, bar, num, sub] = el.children, bag = inv.bag, eps = 1e-6, P = U.pocketsL ?? POCKETS_L;   // (P: with a belt pouch, more: carry.js)
  const r = bag ? U.bagL / bag.L : U.pocketL / P, over = bag ? U.bagL > bag.L + eps || U.bagKg > bag.kg + eps : U.pocketL > P + eps;
  const cls = over ? 'over' : r > 0.85 || (bag && U.bagKg / bag.kg > 0.85) ? 'heavy' : '';
  label.textContent = t(bag ? 'gui.inventory.vol_bag_label' : 'gui.inventory.vol_pockets_label');
  bar.children[0].style.width = `${Math.min(1, r) * 100}%`;
  bar.className = 'pk-bar ' + cls; el.className = 'pk-load pk-vol ' + cls;
  num.textContent = t('gui.inventory.litres', { L: lit(bag ? U.bagL : U.pocketL), cap: bag ? bag.L : P });
  sub.textContent = bag ? t('gui.inventory.vol_sub', { kg: kg(U.bagKg), capKg: bag.kg, L: lit(U.pocketL), cap: P }) : '';
  sub.hidden = !bag;
}

// The load line: a bar that fills up to 150 % (the mark: 100 %), green, amber when loaded and red when overloaded; in
// creative, "No limit"
// arms: the kg of what the arms carry (0: nothing), shown apart: a striped stretch after the load and "+ 25" in the
// numbers (the speed rules do not add it: carry.js; but you should see you carry it)
export function loadLine(el, inv, arms = 0) {
  if (!el.firstChild) el.innerHTML = '<span></span><div class="pk-bar"><i></i><u></u><s></s></div><b></b>';
  const [label, bar, num] = el.children, r = inv.load, inf = !isFinite(inv.capKg), cls = r > HEAVY ? 'over' : r > 1 ? 'heavy' : '';
  label.textContent = t('gui.inventory.load_label');
  bar.hidden = inf;
  const w = Math.min(1, r / HEAVY), a = inf || !arms ? 0 : Math.min(1 - w, arms / inv.capKg / HEAVY);
  bar.children[0].style.width = `${w * 100}%`;
  bar.children[1].style.cssText = `left: ${w * 100}%; width: ${a * 100}%`;
  bar.className = 'pk-bar ' + cls; el.className = 'pk-load ' + (inf ? '' : cls);
  const v = { kg: kg(inv.kg), cap: inv.capKg, arms };
  num.textContent = inf ? t('gui.inventory.no_limit') : t(arms ? 'gui.inventory.load_arms' : 'gui.inventory.load', v);
  el.title = inf ? '' : t(arms ? 'gui.inventory.load_title_arms' : 'gui.inventory.load_title', v);
}
// One row per stack of the list (rows: the slots), in the element given; pick(i) on a click. Reuses the rows it has
function paintRows(list, inv, slots, picked, onRow) {
  const rows = list.children;
  while (rows.length > slots.length) list.lastChild.remove();
  slots.forEach((i, k) => {
    let el = rows[k];
    if (!el) { el = document.createElement('div'); el.className = 'pk-row'; el.innerHTML = '<img alt="" draggable="false"><span></span><em></em><b></b>'; list.append(el); onRow(el); }
    const s = inv.slots[i], [img, name, n, w] = el.children, url = itemIconUrl(s.id, s.color);
    el.dataset.i = i;
    if (img.getAttribute('src') !== url) img.src = url;
    const gone = stateText(s);
    name.textContent = ITEMS[s.id].name + (gone ? ` · ${gone}` : '');
    n.textContent = s.n > 1 ? `×${s.n}` : '';
    w.textContent = t('gui.inventory.kg_l', { kg: kg(stackKg(s)), L: lit(stackL(s)) });   // (what it weighs and takes: the backpack has a limit of both, creative too)
    el.title = ITEMS[s.id].name + (ITEMS[s.id].dur ? ` (${s.dur ?? ITEMS[s.id].dur}/${ITEMS[s.id].dur})${wearWord(s) ? ` · ${wearWord(s)}` : ''}` : ITEMS[s.id].canteen ? ` (${s.sips || 0}/${ITEMS[s.id].canteen})${foulTag(s)}` : s.tear >= 40 ? ` (${conditionText(s)})` : catchText(s) ? ` (${catchText(s)})` : '');   // (a worn garment: its condition, Plan E §3.2)
    el.classList.toggle('sel', i === picked);
    rowTear(el, s);
    catchMark(el, s);
  });
}
// A garment's condition (Plan E §3.2 and §7.2): the same muted brown bar as on the slots (ui/inventory.js tearBar), thin,
// under the name, once it has some tear; darker once torn
function rowTear(el, s) {
  const tear = s && !ITEMS[s.id]?.dur && ITEMS[s.id]?.wear ? s.tear || 0 : 0;
  let bar = el.querySelector('.tear');
  if (!(tear >= 0.5)) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('i'); bar.className = 'tear'; bar.innerHTML = '<span></span>'; el.append(bar); }
  const w = `${Math.max(4, 100 - tear)}%`;
  if (bar.firstChild.style.width !== w) bar.firstChild.style.width = w;
  bar.classList.toggle('torn', tearStage(tear) >= 2);
}
// The list says when there is more below than shows (a fade at the bottom and "+8 more"), as it scrolls
function moreBelow(list, more) {
  const sync = () => {
    const hid = list.scrollHeight - list.clientHeight - list.scrollTop > 4, rows = list.children, n = hid ? [...rows].filter(r => r.offsetTop - list.offsetTop >= list.scrollTop + list.clientHeight - 6).length : 0;
    list.classList.toggle('more', hid);
    if (more) { more.hidden = !n; more.textContent = n ? t('gui.inventory.more', { n }) : ''; }
  };
  if (!list.dataset.more) { list.dataset.more = '1'; list.addEventListener('scroll', sync, { passive: true }); }
  sync();
}
// The slots of the list, the heaviest first, with the tab's kind
const rowsOf = (inv, tab = 'all') => inv.listSlots().filter(i => tab === 'all' || kindOf(inv.slots[i].id) === tab).sort((a, b) => stackKg(inv.slots[b]) - stackKg(inv.slots[a]) || a - b);

// The inventory window. ui: { pick(i), picked(), wear(i), drop(i, n), say(text) } (from ui/inventory.js)
export function initPackList(game, ui) {
  style();
  const box = document.querySelector('#s-inv .inv-bagbox'), top = document.createElement('div'), pack = document.createElement('div');
  top.id = 'pk-top'; pack.id = 'pk-box';
  top.innerHTML = '<div class="pk-load"></div><div class="pk-load pk-vol"></div><div class="pk-arms" hidden><img alt=""><span></span><button class="btn" type="button"></button></div>';
  pack.innerHTML = `<div class="pk-tabs"></div><div class="pk-list"></div><div class="pk-more" hidden></div><div class="pk-none" hidden></div>`;
  box.parentNode.insertBefore(top, box.previousElementSibling);   // (above "Backpack": the load is of everything, the hotbar too)
  box.prepend(pack);
  const load = top.children[0], vol = top.children[1], arms = top.children[2], tabs = pack.children[0], list = pack.children[1], more = pack.children[2], none = pack.children[3];
  let tab = 'all';
  for (const k of TABS) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.k = k;
    b.onclick = () => { tab = k; list.scrollTop = 0; refresh(); };
    tabs.append(b);
  }
  arms.querySelector('button').onclick = () => { game.carry?.drop(); refresh(); };
  // Dragging a row: to a slot of the hotbar (at hand), to the body (put on) or out of the window (dropped)
  const ghost = $('inv-ghost');
  let drag = null;
  const onRow = el => {
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* (a pointer the page did not see go down) */ } drag = { i: +el.dataset.i, el, x: e.clientX, y: e.clientY, moving: false }; });
    el.addEventListener('pointermove', e => {
      if (!drag || drag.el !== el) return;
      if (!drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
        const s = game.inv.slots[drag.i];
        if (!s) { drag = null; return; }
        drag.moving = true; el.classList.add('lift');
        ghost.src = itemIconUrl(s.id, s.color); ghost.hidden = false;
      }
      if (drag.moving) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; }
    });
    el.addEventListener('pointerup', e => {
      if (!drag || drag.el !== el) return;
      const d = drag;
      drag = null; ghost.hidden = true; el.classList.remove('lift');
      if (!d.moving) { ui.pick(d.i); return; }
      const under = document.elementFromPoint(e.clientX, e.clientY), to = under?.closest('#inv-quick .slot');
      if (to) { game.inv.move(d.i, +to.dataset.i); ui.pick(+to.dataset.i); }
      else if (under?.closest('#inv-wear, #inv-me')) { if (ITEMS[game.inv.slots[d.i]?.id]?.wear) ui.wear(d.i); }
      else if (!under?.closest('.inv-panel, .win, #hotbar')) ui.drop(d.i, Infinity);
    });
    el.addEventListener('pointercancel', () => { drag = null; ghost.hidden = true; el.classList.remove('lift'); });
  };
  function refresh() {
    const inv = game.inv;
    if (!inv.weight) return;
    const held = game.carry?.held;
    loadLine(load, inv, game.carry?.armsKg() || 0);   // (riding or rowing: 0, the horse or the boat carries it)
    volLine(vol, inv);
    arms.hidden = !held;
    if (held) {
      const img = arms.children[0], url = itemIconUrl(held);
      if (img.getAttribute('src') !== url) img.src = url;
      arms.children[1].textContent = t('gui.inventory.in_arms', { item: ITEMS[held], kg: BULKY[held].kg });
      arms.children[2].textContent = t('gui.inventory.put_down');
    }
    for (const b of tabs.children) { b.textContent = t('gui.inventory.tab.' + b.dataset.k); b.classList.toggle('on', b.dataset.k === tab); }
    const slots = rowsOf(inv, tab);
    paintRows(list, inv, slots, ui.picked(), onRow);
    moreBelow(list, more);
    none.hidden = slots.length > 0 || inv.cap <= HOTBAR;
    none.textContent = t(inv.listSlots().length ? 'gui.inventory.none_here' : 'gui.inventory.pack_empty');
  }
  // (a game without the weight inventory, after one with it: the grid back)
  const show = on => { document.body.classList.toggle('pk-on', on); top.hidden = pack.hidden = !on; };
  // (each time the window opens: from the top, where the heaviest are)
  const toTop = () => { tab = 'all'; list.scrollTop = 0; };
  return { refresh, show, toTop };
}

// A hotbar slot or the list dropped on the list: to the list (the first hole, or at the end). Only with a backpack
export function toList(inv, i) {
  if (!inv.weight || inv.cap <= HOTBAR || i >= HOTBAR) return false;
  const S = inv.slots, j = S.findIndex((s, k) => k >= HOTBAR && !s);
  if (j >= 0) inv.move(i, j);
  else { S.push(null); inv.move(i, S.length - 1); if (!S[S.length - 1]) { S.pop(); inv.changed(); } }   // (by move: as many as fit, carry.js)
  return true;
}

// The side of the backpack in the chest window: the load and the rows (onPick(i): to the chest)
// top: from the top of the list (the window has just opened). arms: the kg of what the arms carry. bind(row): the
// row's own handlers instead of onPick on a press (the chest window: a click or a drag, ui/chest.js)
export function packRows(parent, inv, onPick, { top = false, arms = 0, bind = null } = {}) {
  style();
  let el = $('ch-pack');
  if (!el) {
    el = document.createElement('div'); el.id = 'ch-pack';
    el.innerHTML = '<div class="pk-load"></div><div class="pk-load pk-vol"></div><div class="pk-list"></div><div class="pk-more" hidden></div>';
    parent.after(el);
  }
  loadLine(el.children[0], inv, arms);
  volLine(el.children[1], inv);
  if (top) el.children[2].scrollTop = 0;
  paintRows(el.children[2], inv, rowsOf(inv), null, bind || (row => row.addEventListener('pointerdown', e => { e.preventDefault(); onPick(+row.dataset.i); })));
  moreBelow(el.children[2], el.children[3]);
  return el;
}
