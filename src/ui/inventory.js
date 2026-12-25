// The hotbar of the HUD (the first 9 slots: hands and pockets) and the inventory window (docs/pruebas-arte/inventario/
// boceto.html): what you wear round your 3D figure, what you carry by where it is (the hands, hung on the body, the
// pockets, the backpack) as tiles with their state, and the card of the chosen thing (ui/itemfacts.js: its facts and what
// can be done with it). Moving things: a click chooses, a double click does its main action, a right click is the quick
// move (hands ↔ backpack); dragging to a tile, a section, a body slot or the ground strip (Shift: half the stack); let go
// outside the window, nothing happens. The keyboard and the controller: the arrows (the D-pad) move a ring, E or Enter (A)
// the main action, X the quick move, Q drops one (held: all), 1-9 give it that key. On a phone, sideways: the whole screen,
// the touch controls hidden, two panes (tabs over one list; the card), a tap chooses (a finger that moves scrolls), the
// card's "Move to" row and its "how many" move it, a glowing section or free place takes it on a tap, a long press drags.
// The figure is drawn only when something changes (it turns by itself only above Low; on a phone, only on its tab).
// Without a backpack, the backpack is closed. The old slot inventory (?inventario=casillas) keeps its slots: the
// backpack's tiles are its 27 slots, empty ones too.
// A container opened with E (game.onChest, ui/menus.js) is the window's Nearby part (photo 2 of the mockup; its rules in
// ui/nearby.js): under the backpack, with its name, its kg or its places and its compartments; the hands, the body and the
// pockets go into one row above. X or a right click passes the chosen thing to the other side, dragging works both ways
// (Shift: half), the card's actions say "Store in…" / "Take", Esc or walking away closes that part. On a phone, its own tab.
import { ITEMS, WEAR_SLOTS, wearSlotLabel, clothesText, LEGACY_ITEMS } from '../items.js';
import { DYES } from '../looks.js';
import { tearStage, clothesOf, TEAR } from '../clothing.js';
import { HOTBAR } from '../inventory.js';
import { itemIconUrl } from '../art/items.js';
import { CharacterPreview } from '../three/preview.js';
import { toList, foulTag, loadLine, style as packStyle } from './packlist.js';
import { stackKg, stackL, bagOK, onBody, catOf, BULKY, HEAVY } from '../carry-items.js';
import { catchMark, catchText } from './catchmark.js';
import { t, fmt, noun } from '../i18n.js';
import { slotKey, onKeysChange, keyLabel } from '../keymap.js';
import { wearWord } from '../worntool.js';
import { batBar } from './phone.js';   // (the phone's battery on its slot)
import { itemFacts, tileState, tabOf } from './itemfacts.js';
import { pour } from '../handlamp.js';
import { Settings } from '../settings.js';
import { Nearby } from './nearby.js';
import { hud } from './hud.js';

const $ = id => document.getElementById(id);
const TABS = ['all', 'tools', 'food', 'clothes', 'materials', 'other'];
// The phone's tabs over the one list: what you carry on you (hands, body, pockets), the backpack, the clothes (the figure),
// and the container open (its own, 'near'). A tab is also a drop target for a drag: TAB_SEC, the section it stands for
const PTABS = ['on', 'bag', 'clothes'];
const TAB_SEC = { on: 'pockets', bag: 'bag', near: 'near' }, SEC_TAB = { hands: 'on', body: 'on', pockets: 'on', bag: 'bag', near: 'near' };
// (the card's actions the phone shows as its "Move to" row and its "how many" instead)
const PHONE_MOVES = new Set(['hold', 'to_hand', 'to_bag', 'split', 'drop1', 'drop', 'drop_all', 'store', 'take_half']);
const LONG_PRESS = 350, HOLD_Q = 450;
const r1 = v => fmt.num(Math.round(v * 10) / 10, { maximumFractionDigits: 1 });
const lit = v => fmt.num(v >= 1 || v === 0 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100, { maximumFractionDigits: 2 });
const low = () => Settings.v?.people === 'performance';

// ---------- the HUD's hotbar slots (and the chest window's: these bars are shared) ----------
function slotEl(i, cls) {
  const el = document.createElement('div');
  el.className = cls;
  el.dataset.i = i;
  el.innerHTML = '<img alt="" draggable="false"><b></b>';
  return el;
}
function paint(el, s) {
  const img = el.querySelector('img'), n = el.querySelector('b');
  if (s) {
    const url = itemIconUrl(s.id, s.color);
    if (img.getAttribute('src') !== url) img.src = url;
    img.hidden = false;
    n.textContent = s.n > 1 ? s.n : '';
    const def = ITEMS[s.id];
    const clothes = (!def.dur && clothesText(def, s)) || catchText(s);   // (a garment: what it does for the body, "Warmth +1", and how worn it is; fish: its weight and how fresh)
    el.title = def.dur ? t('gui.inventory.item_uses', { item: def.name, n: s.dur ?? def.dur, max: def.dur }) + wornTag(s) : def.canteen ? `${def.name} (${s.sips || 0}/${def.canteen})${foulTag(s)}` : clothes ? `${def.name} (${clothes})` : def.name;
  } else {
    img.hidden = true;
    n.textContent = '';
    el.title = '';
  }
  wearBar(el, s);
  sipsBar(el, s);
  tearBar(el, s);
  batBar(el, s);
  catchMark(el, s);
}
// A worn tool's word after its uses, ' · Worn' ('' when it does not apply: worntool.js)
export const wornTag = s => { const w = wearWord(s); return w ? ` · ${w}` : ''; };
// How worn a tool or a piece of armour is: a little bar below, green to red (only once it has been used)
export function wearBar(el, s) {
  const max = s && ITEMS[s.id].dur, left = max && s.dur !== undefined && s.dur < max ? s.dur / max : null;
  let bar = el.querySelector('.dur:not(.sips)');
  if (left === null) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('span'); bar.className = 'dur'; bar.innerHTML = '<span></span>'; el.append(bar); }
  bar.firstChild.style.width = `${Math.max(4, left * 100)}%`;
  bar.firstChild.style.background = `hsl(${Math.round(left * 120)}, 75%, 50%)`;
}
// The water left in a canteen or a jug: a second little bar, always there (empty too: it says it can be filled), blue as
// the thirst bar. Its own class: never .dur alone, which the anvil's repair and wearOut read as wear
export function sipsBar(el, s) {
  const max = s && ITEMS[s.id]?.canteen;
  let bar = el.querySelector('.dur.sips');
  if (!max) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('span'); bar.className = 'dur sips'; bar.innerHTML = '<span></span>'; el.append(bar); }
  bar.firstChild.style.width = `${Math.min(1, (s.sips || 0) / max) * 100}%`;
  bar.firstChild.style.background = '#4a9fd8';
}
// How worn a garment is (Plan E §3.2: tear 0..100 on the piece): a muted brown bar of what is left, only once it has some
// tear, darker once torn (index.html .slot .tear). Its own class, never .dur (the anvil's repair and wearOut read that as
// metal wear)
export function tearBar(el, s) {
  const tear = s && !ITEMS[s.id]?.dur ? s.tear || 0 : 0;
  let bar = el.querySelector('.tear');
  if (!(tear >= 0.5)) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('span'); bar.className = 'tear'; bar.innerHTML = '<span></span>'; el.append(bar); }
  const w = `${Math.max(4, 100 - tear)}%`;
  if (bar.firstChild.style.width !== w) bar.firstChild.style.width = w;
  bar.classList.toggle('torn', tearStage(tear) >= 2);
}

// ---------- a tile of the window: icon, name, count, its key, a pill and a thin bar of its state ----------
function tileEl() {
  const el = document.createElement('div');
  el.className = 'iv-t';
  el.tabIndex = 0;
  el.innerHTML = '<img alt="" draggable="false"><span class="key"></span><span class="pill"></span><span class="sb"><i></i></span><i class="dot"></i><b class="n"></b><span class="nm"></span>';
  return el;
}
// (redrawn only when what it shows changed: its signature)
function paintTile(el, s, game, { i = -1, key = '', sel = false, wide = false, ghost = '', arms = null, kg = 0 } = {}) {
  const st = s ? tileState(s, game) : null, def = s && ITEMS[s.id];
  const name = arms ? `${ITEMS[arms]?.name ?? arms}` : def ? def.name : ghost;
  const n = arms ? t('inv.kg', { kg: r1(kg) }) : s && s.n > 1 ? String(s.n) : '';
  const sig = [s?.id, s?.color, n, key, name, wide, !!ghost, st?.pill?.text, st?.pill?.tone, st?.bar && Math.round(st.bar.k * 50), st?.bar?.colour, st?.dot, st?.warn, s?.tr, arms].join('|');
  el.dataset.i = i;
  el.classList.toggle('sel', sel);
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  const [img, keyEl, pill, sb, dot, nEl, nm] = el.children;
  el.className = 'iv-t' + (wide ? ' wide' : '') + (ghost && !s && !arms ? (i >= 0 && !wide ? ' empty' : ' ghost') : '') + (st?.warn ? ' warnb' : '') + (sel ? ' sel' : '');
  const icon = arms || s?.id;
  if (icon) { const url = itemIconUrl(icon, s?.color); if (img.getAttribute('src') !== url) img.src = url; img.hidden = false; } else img.hidden = true;
  keyEl.textContent = key;
  pill.hidden = !st?.pill;
  if (st?.pill) { pill.textContent = st.pill.text; pill.className = 'pill t-' + st.pill.tone; }
  sb.hidden = !st?.bar;
  if (st?.bar) { sb.firstChild.style.width = `${Math.max(3, st.bar.k * 100)}%`; sb.firstChild.style.background = st.bar.colour; }
  dot.hidden = !st?.dot;
  if (st?.dot) dot.style.background = st.dot;
  nEl.textContent = n;
  nm.textContent = name;
  el.title = def ? def.name + (s.n > 1 ? ` ×${s.n}` : '') : arms ? name : '';
  el.setAttribute('aria-label', el.title || name);
  // (a trophy fish keeps its little crown: catchmark.js)
  let tr = el.querySelector('.trophy');
  if (s?.tr) { if (!tr) { tr = document.createElement('i'); tr.className = 'trophy'; tr.textContent = '♛'; el.append(tr); } } else tr?.remove();
}
// The pool of tiles of a row: as many as needed, the same elements each time
function pool(box, n, bind) {
  while (box.children.length > n) box.lastChild.remove();
  while (box.children.length < n) { const el = tileEl(); bind(el); box.append(el); }
  return box.children;
}

export function initInventoryUI(game, { onClose, onCraft }) {
  packStyle();   // (the load bar's look: packlist.js)
  // ---------- the HUD's hotbar ----------
  const bar = $('hotbar-slots'), hb = [];
  for (let i = 0; i < HOTBAR; i++) {
    const el = slotEl(i, 'slot');
    el.insertAdjacentHTML('beforeend', '<i></i>');
    el.addEventListener('pointerdown', e => { e.preventDefault(); game.inv.select(i); });
    bar.append(el);
    hb.push(el);
  }
  const nameKeys = () => { hb.forEach((el, i) => { el.querySelector(':scope > i').textContent = slotKey(i + 1); }); if (isOpen()) { forget(); refresh(); } };   // (its key, as the player has it)
  onKeysChange(nameKeys);

  const win = $('s-inv'), carry = $('inv-carry'), ghost = $('inv-ghost');
  const isOpen = () => win.classList.contains('show');
  const phone = () => document.body.classList.contains('mobile');
  // (fixed in place: it is not dragged by its title, nor does it fold away when the mouse leaves: windows.js)
  win.addEventListener('pointerleave', e => e.stopImmediatePropagation());
  win.querySelector('h2').addEventListener('pointerdown', e => e.stopImmediatePropagation());

  // ---------- state ----------
  let sel = null;         // what is chosen: { i } a slot, { wear } a body slot, { arms: true } the big thing in the arms
  let tab = 'all', sort = 'kg', ptab = 'on';
  let refusal = null;     // { text, offer: slot } the last move refused, shown on the card
  let confirm = null;     // { i } dropping a whole stack: asked first; { wear, text, go } (the phone) a worn piece to the ground
  let qty = null, qtyFor = '';   // (the phone: how many of the chosen stack a move takes; null, all of it)
  const inv = () => game.inv;
  const N = new Nearby(game);   // (the container opened with E: ui/nearby.js)
  game.invNear = N;   // (for the tests)

  // ---------- what you wear ----------
  // The slots at both sides of the figure, about at the height of what they dress: on the left the outer clothes, head to
  // feet; on the right the backpack, the quiver, the pouch and what goes under. Empty, a grey sample piece and its name
  const LABEL = Object.fromEntries(WEAR_SLOTS.map(([k]) => [k, wearSlotLabel(k)]));
  const SIDES = { 'inv-wear-l': ['cabeza', 'cuello', 'torso', 'encima', 'outer', 'piernas', 'pies', 'manos'], 'inv-wear-r': ['pelo', 'espalda', 'quiver', 'pouch', 'interiorArriba', 'interiorAbajo', 'calcetines', 'costume'] };
  const SAMPLE = { costume: 'costume_ghost', manos: 'gloves', cabeza: 'sombrero', cuello: 'scarf', torso: 'camisa', encima: 'chaleco', outer: 'wool_coat', piernas: 'pantalon', pies: 'botas', interiorArriba: 'camiseta_interior', interiorAbajo: 'calzoncillos', calcetines: 'calcetines', espalda: 'mochila', quiver: 'leather_quiver', pouch: 'belt_pouch', pelo: 'lazo' };
  const FEW = ['cabeza', 'torso', 'outer', 'piernas', 'pies', 'espalda'];   // (the phone's narrow column: these, the rest behind "Clothes")
  const wears = {};       // slot → [its elements]
  const wearEl = slot => {
    const el = document.createElement('div');
    el.className = 'iv-w';
    el.tabIndex = 0;
    el.dataset.wear = slot;
    el.innerHTML = `<img class="ph" alt="" draggable="false" src="${itemIconUrl(SAMPLE[slot])}"><img class="it" alt="" draggable="false"><span class="tb" hidden><i></i></span><i class="dot" hidden></i>`;
    bindDrag(el, () => (inv().equip[slot] ? { wear: slot } : null));
    (wears[slot] ||= []).push(el);
    return el;
  };
  for (const [col, slots] of Object.entries(SIDES)) for (const slot of slots) {
    if (ITEMS[SAMPLE[slot]]?.hung && ITEMS[SAMPLE[slot]].hide) continue;   // (with ?cuero=0 they do nothing: no slot)
    $(col).append(wearEl(slot));
  }
  for (const slot of FEW) if (wears[slot]) $('inv-few').append(wearEl(slot));
  // (the phone's Clothes tab: every slot in one grid of big cells, each with its name, in body order)
  for (const slot of [...SIDES['inv-wear-l'], ...SIDES['inv-wear-r']]) if (wears[slot]) { const el = wearEl(slot); el.insertAdjacentHTML('beforeend', '<span class="wl"></span>'); $('inv-wgrid').append(el); }
  $('inv-clothes').onclick = () => { $('inv-wear').classList.toggle('clothes'); };

  // ---------- the figure, in 3D: drawn when something changes (and turning by itself above Low) ----------
  const me = new CharacterPreview($('inv-me'));
  me.walk = false;
  me.lateBody = true;   // (put the MakeHuman body on here if the world has not made this look's shape yet: the stage stayed empty, as in the shop's fitting)
  game.invPreview = me;   // (for the tests)
  let meLook = null, meKit = null, meAngle = 0.3, meDrag = null, rafOn = false, until = 0, last = 0, meSize = '';
  const fig = $('inv-me');
  fig.addEventListener('pointerdown', e => { meDrag = e.clientX; fig.setPointerCapture(e.pointerId); wake(); });
  fig.addEventListener('pointermove', e => { if (meDrag === null) return; meAngle += (e.clientX - meDrag) * 0.012; meDrag = e.clientX; wake(); });
  for (const ev of ['pointerup', 'pointercancel']) fig.addEventListener(ev, () => { meDrag = null; wake(); });
  const figOn = () => !phone() || ptab === 'clothes';   // (on a phone it shows on its tab only: not drawn behind)
  function sizeFigure() {
    if (!figOn()) return;
    const box = fig.parentElement, w = Math.max(60, box.clientWidth), h = Math.max(80, box.clientHeight), k = `${w}x${h}|${low()}`;
    if (k === meSize) return;
    meSize = k;
    me.renderer.setPixelRatio(low() ? 1 : Math.min(devicePixelRatio, 2));
    me.resize(w, h);
    wake();
  }
  function lookNow() {
    if (!figOn()) return;
    const look = game.appearance(), kit = game.kitIds();
    if (look && look !== meLook) { meLook = look; me.setLook(look); wake(1200); }
    if (kit !== meKit) { meKit = kit; me.setKit(kit); wake(); }   // (the tools carried, on the body: see kit.js)
  }
  function wake(ms = 900) { if (!figOn()) return; until = Math.max(until, performance.now() + ms); if (!rafOn && isOpen()) { rafOn = true; requestAnimationFrame(frame); } }
  function frame(now) {
    if (!isOpen() || !figOn()) { rafOn = false; return; }
    const spin = !low() && meDrag === null;
    if (spin) meAngle += Math.min(0.05, (now - last) / 1000 || 0) * 0.35;
    last = now;
    me.setAngle(meAngle);
    me.render(now);
    const P = me.person, pending = !!P?.mhWant && !P.mhb;   // (its body still on its way: looked at again now and then)
    if (spin || meDrag !== null || now < until) requestAnimationFrame(frame);
    else if (pending) setTimeout(() => requestAnimationFrame(frame), 400);
    else rafOn = false;
  }
  addEventListener('resize', () => { if (isOpen()) { sizeFigure(); refresh(); } });

  // ---------- all the items (admin mode) ----------
  // One gives a whole stack; if it does not fit, it goes to the hand's slot. The search filters by the name (without
  // accents or capitals) and Enter takes the first one left
  const all = $('inv-all-grid'), found = [];
  const plain = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const give = id => {
    const I = inv(), n = ITEMS[id].stack;
    // (the weight inventory: only what fits, by litres and kg, or the hands; nothing fits, it says why. The slots: in hand)
    if (I.add(id, n) === n) {
      if (I.weight) { refuse(t(!bagOK(id) ? 'carry.hands_full' : I.equip.espalda ? 'carry.no_room_bag' : 'carry.no_room_pockets', { item: noun('item', id) })); return; }
      I.slots[I.selected] = { id, n, ...(ITEMS[id].wear && { color: ITEMS[id].dye }) }; I.changed();
    }
    const i = I.slots.findIndex(s => s?.id === id);
    choose(i >= 0 ? { i } : null);
  };
  // (each icon is drawn when it shows in the list: all of them at the start, the 3D ones waiting for the graphics one by
  // one, held the game back tens of seconds)
  const lazy = new IntersectionObserver(seen => {
    for (const e of seen) if (e.isIntersecting) { lazy.unobserve(e.target); paint(e.target, { id: e.target.dataset.id, n: 1 }); }
  }, { root: all, rootMargin: '96px 0px' });
  for (const id of Object.keys(ITEMS)) {
    if (LEGACY_ITEMS[id] || ITEMS[id].hide) continue;   // (what is built with B is not a thing of the backpack; nor the spade with earth)
    const el = slotEl(-1, 'slot');
    el.dataset.id = id;
    el.title = ITEMS[id].name;
    el.querySelector('img').hidden = true;
    lazy.observe(el);
    el.addEventListener('pointerdown', e => { e.preventDefault(); give(id); });
    all.append(el);
    found.push([el, id, plain(`${ITEMS[id].name} ${id.replace(/_/g, ' ')}`)]);
  }
  const search = $('inv-all-q');
  search.addEventListener('input', () => {
    const q = plain(search.value.trim());
    let any = false;
    for (const [el, , text] of found) { el.hidden = !!q && !text.includes(q); any ||= !el.hidden; }
    $('inv-all-none').hidden = any;
    all.scrollTop = 0;
  });
  search.addEventListener('keydown', e => {
    if (e.key === 'Enter') { const hit = found.find(([el]) => !el.hidden); if (hit) give(hit[1]); }
    if (e.key === 'Escape') search.blur();
  });
  $('inv-alltoggle').onclick = () => { $('inv-all').classList.toggle('open'); if ($('inv-all').classList.contains('open')) search.focus(); };

  // ---------- where each thing is ----------
  const heldIndex = () => { const I = inv(); return I.bare || I.armsFull ? -1 : I.selected; };
  const whereOf = i => (inv().slots[i]?.inHands ? 'hands' : i >= HOTBAR ? 'bag' : i === heldIndex() ? 'hands' : onBody(inv().slots[i]?.id) ? 'body' : 'pockets');
  const freeHot = () => inv().slots.findIndex((s, k) => k < HOTBAR && !s);
  // The chosen thing now, with what the card needs: { s, where, slot, wear, key }, or null
  function current() {
    const I = inv();
    if (sel?.arms) { const id = game.carry?.held; return id ? { s: { id, n: 1 }, where: 'arms', slot: -1 } : null; }
    if (sel?.wear) { const it = I.equip[sel.wear]; return it ? { s: { ...it, n: 1 }, where: 'worn', slot: -1, wear: sel.wear } : null; }
    if (sel && sel.i >= 0) { const s = I.slots[sel.i]; return s ? { s, where: whereOf(sel.i), slot: sel.i, key: sel.i < HOTBAR ? slotKey(sel.i + 1) : '' } : null; }
    if (sel && sel.n >= 0) { const s = N.arr()?.[sel.n]; return s && ITEMS[s.id] ? { s, where: 'near', slot: -1, n: sel.n } : null; }
    if (sel && sel.load >= 0) { const l = N.loadList()[sel.load]; return l && ITEMS[l[0]] ? { s: { id: l[0], n: 1 }, where: 'load', slot: -1, load: sel.load } : null; }
    return null;
  }
  function choose(s) {
    if (JSON.stringify(s) !== JSON.stringify(sel)) { refusal = null; confirm = null; }
    sel = s;
    refresh();
  }

  // ---------- doing things (each through the game's own functions) ----------
  // What the inventory says when it refuses (carry.js why: a toast) is caught here, to show it on the card instead
  // (while it runs, the window is not drawn again, once at the end: a move tried and undone, carry.js move, or a part split
  // off and put back, would leave the chosen place empty or smaller for a moment and lose the choice and its "how many")
  let trying = 0, missed = false;
  const settle = () => { if (!--trying && missed) { missed = false; refresh(); } };
  function quiet(fn) {
    trying++;
    try { return fn(); } finally { settle(); }
  }
  function caught(fn) {
    const I = inv(), own = Object.prototype.hasOwnProperty.call(I, 'why'), was = I.why;
    let said = '';
    I.why = text => { said = text; };
    trying++;
    try { fn(); } finally { if (own) I.why = was; else delete I.why; settle(); }
    return said;
  }
  function refuse(text, offer = -1) {
    if (!text) return;
    const s = offer >= 0 ? inv().slots[offer] : null;
    refusal = { text, offer: s && !bagOK(s.id) ? offer : -1 };   // (a thing that goes in no bag: carry it in the hands)
    refresh();
  }
  // Moving a slot to another, and the choice going with it; a refusal shown with its reason
  function moveTo(i, j) {
    const I = inv(), s = I.slots[i], id = s?.id;
    if (!s || i === j) return;
    const said = caught(() => I.move(i, j));
    if (said) { refuse(said, i); return; }
    if (I.slots[j]?.id === id) sel = { i: j };
    else if (I.slots[i] === s && !I.weight) refuse(t('gui.inventory.no_free_slot'));
    refresh();
  }
  function toHand(i, hold = true) {
    const I = inv();
    if (i < HOTBAR) { if (hold) { const said = caught(() => I.select(i, true)); if (said) refuse(said); else choose({ i }); } return; }
    const k = freeHot();
    if (k < 0) { refuse(t('inv.why.no_free_hot')); return; }
    const s = I.slots[i], said = caught(() => I.move(i, k));
    if (said) { refuse(said, i); return; }
    if (I.slots[k]?.id === s.id) { if (hold) caught(() => I.select(k, true)); sel = { i: k }; }
    refresh();
  }
  function toBag(i) {
    const I = inv();
    if (i >= HOTBAR && !I.slots[i]?.inHands) return;
    if (I.cap <= HOTBAR) { refuse(t('inv.why.no_bag')); return; }
    if (i >= HOTBAR) {   // (the garment folded in the hands: into a hole of the list, by move, if it fits: carry.js toHands)
      let j = I.slots.findIndex((s, k) => k >= HOTBAR && k !== i && !s);
      if (j < 0) { I.slots.push(null); j = I.slots.length - 1; }
      const id = I.slots[i].id, said = caught(() => I.move(i, j));
      if (!I.slots[j] && j === I.slots.length - 1) I.slots.pop();
      if (said) { refuse(said); return; }
      if (I.slots[j]?.id === id) sel = { i: j };
      refresh();
      return;
    }
    if (I.weight && !bagOK(I.slots[i]?.id)) { refuse(t('carry.hands_only', { item: noun('item', I.slots[i].id) }), i); return; }
    if (I.weight) {
      const j0 = I.slots.findIndex((s, k) => k >= HOTBAR && !s), j = j0 >= 0 ? j0 : I.slots.length, id = I.slots[i].id;
      let ok = false;
      const said = caught(() => { ok = toList(I, i); });
      if (said || !ok) { refuse(said || t('inv.why.no_bag'), i); return; }
      sel = I.slots[j]?.id === id ? { i: j } : sel;
      refresh();
      return;
    }
    const j = I.slots.findIndex((s, k) => k >= HOTBAR && k < I.cap && !s);
    if (j < 0) { refuse(t('gui.inventory.no_free_slot')); return; }
    moveTo(i, j);
  }
  // k of the stack apart (half, by default): to a hole of the same place (the backpack's list, or the hotbar)
  function split(i, k) {
    const I = inv(), s = I.slots[i];
    if (!s || s.n < 2) return -1;
    let j;
    if (i >= HOTBAR) { j = I.weight ? I.slots.findIndex((x, k) => k >= HOTBAR && !x) : I.slots.findIndex((x, k) => k >= HOTBAR && k < I.cap && !x); if (j < 0 && I.weight) { I.slots.push(null); j = I.slots.length - 1; } }
    else j = freeHot();
    if (j < 0) { refuse(t('gui.inventory.no_free_slot')); return -1; }
    k = Math.max(1, Math.min(s.n - 1, k ?? Math.floor(s.n / 2)));
    s.n -= k;
    I.slots[j] = { ...s, n: k };
    I.changed();
    return j;
  }
  // Out of the hands onto the ground, every field kept (the phone's battery, a map's place…)
  function dropFrom(i, n) {
    const I = inv(), s = I.slots[i];
    if (!s) return;
    const k = Math.min(n, s.n), { id, n: _, inHands: _h, ...rest } = s;
    if (game.gather.throwOut(id, k, Object.keys(rest).length ? { ...rest } : undefined)) I.take(i, k, true);
    else refuse(t('gui.inventory.no_drop_inside'));
    confirm = null;
    if (!I.slots[i]) sel = null;
    refresh();
  }
  function askDrop(i) {
    const s = inv().slots[i];
    if (!s) return;
    if (s.n > 1) { confirm = { i }; refresh(); $('inv-acts').querySelector('.p')?.focus({ preventScroll: true }); }
    else dropFrom(i, 1);
  }
  function wearIt(i) {
    const I = inv(), s = I.slots[i], slot = s && ITEMS[s.id].wear;
    if (!slot) { refuse(t('gui.inventory.not_wearable')); return; }
    let ok = false;
    const said = caught(() => { ok = I.wear(i); });
    if (said) { refuse(said); return; }
    if (ok) sel = { wear: slot };
    refresh();
  }
  function unwearIt(slot) {
    const I = inv(), it = I.equip[slot];
    if (!it) return -1;
    const before = I.slots.slice();
    let why = null;
    const said = caught(() => { why = I.unwear(slot); });
    // (a full backpack is not put away: it is left on the ground, in front, with everything in it)
    if (why && slot === 'espalda') { why = game.dropBackpack(); if (!why) { sel = null; refuse(t('gui.inventory.bag_left')); return -1; } }
    if (why || said) { refuse(why || said); return -1; }
    const j = I.slots.findIndex((s, k) => s && s !== before[k]);
    sel = j >= 0 ? { i: j } : null;
    refresh();
    return j;
  }
  function dropWorn(slot) {
    if (slot === 'espalda') { const why = game.dropBackpack(); sel = null; refuse(why || t('gui.inventory.bag_left')); return; }
    const j = unwearIt(slot);
    if (j >= 0) dropFrom(j, 1);
  }
  function putDown() { game.carry?.drop(); sel = null; refresh(); }
  // A canteen of still water: boiled at a lit fire, a range or a hearth near (needs.js boilAction, offered there by E, for one
  // in the hand or in the pack). The card asks the same thing E would: is what E does now the boiling? Then it boils this one
  function boilNear(i) {
    const I = inv(), s = I.slots[i];
    if (!s || !game.needs?.boilAction) return { ok: false, why: t('inv.why.boil_fire') };
    const was = [I.selected, I.bare];
    if (i < HOTBAR) { I.selected = i; I.bare = false; }
    let near = null, b = null;
    try { b = game.needs.boilAction(); near = b && game.nearest?.(); } finally { [I.selected, I.bare] = was; }
    const ok = !!b && !!near && near.text === b.text;
    return { ok, why: ok ? '' : t('inv.why.boil_fire'), run: ok ? () => game.needs.boil(s) : null };
  }
  function bindKey(i, k) {
    const I = inv();
    if (i === k || !I.slots[i]) return;
    moveTo(i, k);
  }
  // ---------- the container nearby (ui/nearby.js): to it and from it ----------
  // What the container says when it refuses is shown on the card, as the inventory's own refusals
  function storeNear(i, n = Infinity, part = null) {
    const s = inv().slots[i];
    if (!s) return;
    const why = N.store(i, n, part);
    if (why) { refuse(why, i); return; }
    if (!inv().slots[i]) sel = null;
    refresh();
  }
  function takeNear(j, n = Infinity) {
    const why = N.take(j, n);
    if (why) { refuse(why); return; }
    if (!N.arr()?.[j]) sel = null;
    refresh();
  }
  function partNear(j, k) {
    const why = N.toPart(j, N.parts()[k]);
    if (why) refuse(why); else refresh();
  }
  function loadNear(i) {
    if (game.carry?.held) { refuse(t('carry.hands_full')); return; }
    const why = N.takeLoad(i);
    if (why) { refuse(why); return; }
    sel = game.carry?.held ? { arms: true } : null;
    refresh();
  }
  function closeNear() {
    if (!N.on) return;
    N.close();
    if (sel?.n >= 0 || sel?.load >= 0) sel = null;
    if (ptab === 'near') ptab = 'on';
    refusal = null; confirm = null;
    refresh();
  }
  // ---------- the phone's moves: the card's "Move to" row, "how many", tap-to-place ----------
  // How many of the chosen stack a move takes (Infinity: all of it)
  function qtyNow(c) { return qty !== null && c?.s && qty < c.s.n ? qty : Infinity; }
  // n of slot i moved by fn (all of it: fn(i) itself); a part is split off first, and goes back onto its stack if refused.
  // With no free place beside it to split into (the keys all taken), the whole stack goes and the rest comes back to i
  function some(i, n, fn) { quiet(() => someNow(i, n, fn)); }
  function someNow(i, n, fn) {
    const I = inv(), s = I.slots[i];
    if (!s) return;
    if (!(n < s.n)) { fn(i); return; }
    const id = s.id, before = refusal;
    const j = hole(i) ? split(i, n) : -1;
    if (j >= 0) {
      fn(j);
      if (refusal && refusal !== before && I.slots[j] && I.slots[i]?.id === I.slots[j].id) { caught(() => I.move(j, i)); refresh(); }
      return;
    }
    const n0 = s.n;
    fn(i);
    // (what went beyond n comes back: the rest of the stack, or what of it fitted beyond n)
    const at = sel?.i, left = I.slots[i]?.id === id ? I.slots[i].n : I.slots[i] ? -1 : 0, extra = n0 - left - n;
    if ((refusal && refusal !== before) || left < 0 || extra <= 0 || !(at >= 0) || at === i || I.slots[at]?.id !== id || I.slots[at].n <= extra) return;
    const r = split(at, extra);
    if (r >= 0) { caught(() => I.move(r, i)); refresh(); }
  }
  // (is there a free place of the same part as slot i, for a split: the hotbar's keys, or the backpack)
  function hole(i) {
    const I = inv();
    if (i < HOTBAR) return freeHot() >= 0;
    return I.weight || I.slots.some((x, k) => k >= HOTBAR && k < I.cap && !x);
  }
  // Why the chosen thing (a slot of yours) cannot go to dest now, '' if it can: 'hands', 'pockets' (the body, for what
  // hangs from it), 'bag', 'near' (the container open) or 'ground'
  function destWhy(c, dest) {
    const I = inv(), i = c.slot, id = c.s.id, held = i === heldIndex(), item = noun('item', id);
    if (dest === 'hands') return held ? t('inv.why.in_hand') : i >= HOTBAR && freeHot() < 0 ? t('inv.why.no_free_hot') : '';
    if (dest === 'pockets') {
      if (i >= HOTBAR) return freeHot() < 0 ? t('inv.why.no_free_hot') : '';
      if (!held) return t('inv.why.already_here');
      return I.weight && !bagOK(id) ? t('carry.hands_only', { item }) : '';
    }
    if (dest === 'bag') return i >= HOTBAR && !c.s.inHands ? t('inv.why.already_here') : I.cap <= HOTBAR ? t('inv.why.no_bag') : I.weight && !bagOK(id) ? t('carry.hands_only', { item }) : '';
    if (dest === 'near') return N.storeWhy(c.s);
    return '';
  }
  // The places the card offers: yours (with the container open, first and wide), or the container's other compartments
  function dests(c) {
    if (c.where === 'near') {
      const P = N.parts(), own = N.partOf(c.n);
      if (P.length < 2) return [];
      return P.map((p, k) => ({ k: 'part', part: k, label: t('gui.chest.part.' + p.id), why: k === own ? t('inv.why.already_here') : N.lockText() }));
    }
    if (c.slot < 0) return [];
    const out = [];
    if (N.on) out.push({ k: 'near', label: t('near.a.store', { chest: N.noun() }), wide: true });
    out.push({ k: 'hands', label: t('inv.sec.hands') }, { k: 'pockets', label: t(onBody(c.s.id) ? 'inv.tab.body' : 'inv.sec.pockets') }, { k: 'bag', label: t('inv.sec.bag') }, { k: 'ground', label: t('inv.ground_short') });
    for (const d of out) d.why = destWhy(c, d.k);
    return out;
  }
  // A move of the "Move to" row; one that cannot be done says why on the card
  function sendTo(c, d) {
    if (d.why) { refuse(d.why); return; }
    if (d.k === 'part') { done(() => partNear(c.n, d.part), () => $('inv-nparts').children[d.part]); return; }
    const I = inv(), i = c.slot, n = qtyNow(c);
    if (d.k === 'ground' && !(n < c.s.n) && c.s.n > 1) { askDrop(i); return; }   // (the whole stack: asked first)
    done(() => {
      if (d.k === 'hands') { if (i < HOTBAR) toHand(i, true); else some(i, n, j => toHand(j, true)); }
      else if (d.k === 'pockets') {
        if (i !== heldIndex()) some(i, n, j => toHand(j, false));
        else { const said = caught(() => I.hand()); if (said) refuse(said); else refresh(); }   // (the hand empty: it stays where it is)
      }
      else if (d.k === 'bag') some(i, n, j => toBag(j));
      else if (d.k === 'near') storeNear(i, n);
      else dropFrom(i, n);
    }, () => (d.k === 'pockets' ? (sel?.i >= 0 && sel.i < HOTBAR ? whereOf(sel.i) : 'pockets') : d.k));
  }
  // With something chosen, a tap on a glowing place (a section, a free place, a compartment, a body slot) puts it there
  function place(el) {
    const c = current();
    if (!c) return;
    if (el.dataset.sec === 'ground' && c.slot >= 0 && !(qtyNow(c) < c.s.n) && c.s.n > 1) { askDrop(c.slot); return; }
    const d = { src: sel, qty: qtyNow(c) };
    if (wornRisk(c, el)) { askWorn(c, () => done(() => dropOn(d, el), el)); return; }
    done(() => dropOn(d, el), el);
  }
  // (the phone: a worn piece that a move would leave on the ground, asked first. The ground itself, or a backpack with
  // things in it, which cannot be taken off and goes down whole, full)
  const fullBag = c => c?.wear === 'espalda' && inv().slots.slice(HOTBAR).some(s => s && !s.inHands);
  const wornRisk = (c, el) => c?.where === 'worn' && !el.dataset.wear && (el.dataset.sec === 'ground' || fullBag(c));
  function askWorn(c, go) {
    const item = noun('item', c.s.id);
    confirm = { wear: c.wear, text: t(fullBag(c) ? 'inv.confirm_bag' : 'inv.confirm_worn', { item }), go: () => { confirm = null; go(); } };
    refresh();
  }
  // The phone: a move done (something changed and nothing was refused) flashes where it went, and that tab
  function done(fn, to) {
    if (!phone()) { fn(); return; }
    const I = inv(), v = I.v, nv = N.v;
    refusal = null;
    fn();
    if (!refusal && (I.v !== v || N.v !== nv)) flash(typeof to === 'function' ? to() : to);
  }
  let flashT = 0;
  function flash(to) {
    if (!to) return;
    const els = typeof to === 'string' ? [...carry.querySelectorAll(`[data-sec='${to}']`)] : [to];
    const tab = SEC_TAB[typeof to === 'string' ? to : to.closest?.('[data-sec]')?.dataset.sec];
    if (tab) els.push(...$('inv-ptabs').querySelectorAll(`[data-k='${tab}']`));
    for (const el of win.querySelectorAll('.flash')) el.classList.remove('flash');
    void win.offsetWidth;   // (the animation from the start again)
    for (const el of els) el.classList.add('flash');
    clearTimeout(flashT);
    flashT = setTimeout(() => { for (const el of win.querySelectorAll('.flash')) el.classList.remove('flash'); }, 700);
  }
  function setQty(v, c) {
    qty = v === null || v >= c.s.n ? null : Math.max(1, v);
    refresh();
  }
  // The quick move (X, a right click): the backpack ↔ the pockets; a worn piece off; the big thing down. With a container
  // open, to the other side: yours into it, its out to you
  function quick(c = current()) {
    if (!c) return;
    if (c.where === 'near') return takeNear(c.n);
    if (c.where === 'load') return loadNear(c.load);
    if (N.on && c.slot >= 0) return storeNear(c.slot);
    if (c.where === 'arms') return putDown();
    if (c.where === 'worn') return void unwearIt(c.wear);
    if (c.slot >= HOTBAR && !c.s.inHands) toHand(c.slot, false); else toBag(c.slot);
  }
  const RUN = {
    drink: c => { game.gather.sip(c.slot); },
    boil: c => boilNear(c.slot).run?.(),
    fill_lamp: c => { if (pour(game, c.s)) inv().changed(); },
    reload: c => { if (c.slot < HOTBAR) { caught(() => inv().select(c.slot, true)); game.firearms?.reloadKey(); } },
    take: c => game.gather.eat(c.slot),
    eat: c => game.gather.eat(c.slot),
    drink_it: c => game.gather.eat(c.slot),
    open_phone: c => { onClose(); game.phone?.open(c.slot); },
    unfold: c => { caught(() => inv().select(c.slot, true)); onClose(); game.papermap?.toggle(); },
    draw_map: c => game.maps?.create(c.slot),
    bearing: () => game.gather.bearing(),
    wear: c => wearIt(c.slot),
    unwear: c => unwearIt(c.wear),
    drop_worn: c => dropWorn(c.wear),
    hold: c => toHand(c.slot),
    to_hand: c => toHand(c.slot),
    to_bag: c => toBag(c.slot),
    split: c => { const j = split(c.slot); if (j >= 0) choose({ i: j }); },
    drop1: c => dropFrom(c.slot, 1),
    drop: c => dropFrom(c.slot, 1),
    drop_all: c => askDrop(c.slot),
    put_down: () => putDown(),
    store: c => storeNear(c.slot),
    take_near: c => takeNear(c.n, qtyNow(c)),
    take_half: c => takeNear(c.n, Math.ceil(c.s.n / 2)),
    take_load: c => loadNear(c.load),
  };
  function run(aid, sure = false) {
    const c = current();
    if (!c || !RUN[aid]) return;
    if (!sure && phone() && (aid === 'unwear' || aid === 'drop_worn') && fullBag(c)) { askWorn(c, () => run(aid, true)); return; }
    const said = heard(() => RUN[aid](c));
    if (said && isOpen()) refusal = { text: said, offer: -1, note: true };
    refresh();
  }
  // What an action says over the player's head or in a toast (not hungry, no oil, the bearing...) is under the window:
  // it is caught and shown on the card instead
  function heard(fn) {
    const G = game.gather, fl = G && Object.prototype.hasOwnProperty.call(G, 'float') ? G.float : null, toast = hud.toast;
    let said = '';
    if (G) G.float = text => { said = String(text); };
    hud.toast = text => { said = String(text); };
    try { fn(); } finally {
      if (G) { if (fl) G.float = fl; else delete G.float; }
      hud.toast = toast;
    }
    return said;
  }
  function primary() {
    if (confirm) { if (confirm.go) confirm.go(); else dropFrom(confirm.i, Infinity); return; }
    const c = current();
    if (!c) return;
    const a = facts(c)?.actions.find(x => x.primary && x.enabled);
    if (a) run(a.id);
  }

  // ---------- dragging (a mouse at once; a finger after a long press) ----------
  let drag = null, press = null, lastPointer = 'mouse';
  // (what a thing let go over lands on: a tile with its slot, a body slot, or the section round it)
  const targetOf = el => {
    for (let e = el; e && e !== win; e = e.parentElement) {
      if (e.id === 'inv-all') return null;
      if (e.dataset?.part !== undefined) return e;   // (a compartment of the container: its tiles too)
      if (e.dataset?.wear || e.dataset?.sec || (e.dataset?.i !== undefined && +e.dataset.i >= 0 && e.classList.contains('iv-t'))) return e;
    }
    return null;
  };
  const TARGETS = '.iv-t[data-i], .iv-w, [data-sec], .iv-part';
  // The stack a drag carries: one of the slots, a worn piece, the big thing in the arms, the container's or its bay's
  function srcStack(src) {
    const I = inv();
    if (src.arms) { const id = game.carry?.held; return id ? { s: null, id } : { s: null, id: null }; }
    if (src.load >= 0) { const l = N.loadList()[src.load]; return { s: null, id: l?.[0] || null }; }
    const s = src.i >= 0 ? I.slots[src.i] : src.n >= 0 ? N.arr()?.[src.n] : src.wear ? I.equip[src.wear] : null;
    return { s: s || null, id: s && ITEMS[s.id] ? s.id : null };
  }
  function canDrop(src, el) {
    const I = inv(), { id } = srcStack(src);
    if (!el || !id) return false;
    const part = el.dataset.part !== undefined, sec = el.dataset.sec;
    if (src.load >= 0) return sec === 'hands' && !game.carry?.held;
    if (src.n >= 0) {   // (out of the container: to you, or into another of its compartments)
      if (!N.may()) return false;
      if (part) return +el.dataset.part !== N.partOf(src.n);
      return sec === 'bag' || sec === 'hands' || sec === 'pockets' || sec === 'body' || (el.dataset.i !== undefined && +el.dataset.i >= 0 && el.classList.contains('iv-t'));
    }
    if (part || sec === 'near') return src.i >= 0 && N.on && !N.storeWhy(I.slots[src.i]);
    if (sec === 'ground') return true;
    if (src.arms) return false;
    if (el.dataset.wear) return !!src.wear ? el.dataset.wear === src.wear : ITEMS[id].wear === el.dataset.wear;
    if (src.wear) return true;
    const j = el.dataset.i !== undefined ? +el.dataset.i : -1;
    if (j >= 0) return j !== src.i && (j < HOTBAR || !I.weight || bagOK(id)) && (j < HOTBAR || j < I.cap);
    if (sec === 'bag') return (src.i < HOTBAR || !!I.slots[src.i]?.inHands) && I.cap > HOTBAR && (!I.weight || bagOK(id));
    // (from the bag: to a free hotbar place; a thing already on you shows in Body or Pockets by what it is, so only the hands take it)
    if (sec === 'hands' || sec === 'body' || sec === 'pockets') return src.i >= HOTBAR ? freeHot() >= 0 : sec === 'hands';
    return false;
  }
  function startDrag(p, x, y) {
    const src = p.src, { s, id } = srcStack(src);
    if (!id) return;
    const same = JSON.stringify(src) === JSON.stringify(sel);
    if (p.touch && !same) choose(src);   // (a finger: what it lifts is the chosen one, its card)
    drag = { src, half: !!p.shift && (src.i >= 0 || src.n >= 0) && s.n > 1, el: p.el, touch: !!p.touch, x0: p.x, y0: p.y, qty: p.touch && same ? qtyNow(current()) : Infinity };
    tap0 = null;
    win.classList.remove('placing');
    ghost.src = itemIconUrl(id, s?.color);
    ghost.hidden = false;
    moveGhost(x, y);
    p.el.classList.add('lift');
    win.classList.add('dragging');
    for (const el of win.querySelectorAll(TARGETS)) el.classList.toggle('drop-ok', (el.dataset.i === undefined || +el.dataset.i >= 0) && canDrop(src, el));
  }
  function moveGhost(x, y) {
    // (a finger: the thing above it, not under it; up at the tabs, where there is no room above, beside it, all on screen)
    let gx = x, gy = y;
    if (drag?.touch) {
      gy = y - 58;
      const top = (drag.top ??= parseFloat(getComputedStyle(win.querySelector('.inv-panel')).paddingTop) || 0) + 34;
      if (gy < top) { gy = Math.max(top, y); gx = x + (x + 100 > innerWidth ? -60 : 60); }
    }
    ghost.style.left = gx + 'px'; ghost.style.top = gy + 'px';
    const under = targetOf(document.elementFromPoint(x, y));
    for (const el of win.querySelectorAll('.drop-hot')) if (el !== under) el.classList.remove('drop-hot');
    if (under?.classList.contains('drop-ok')) under.classList.add('drop-hot');
    if (drag?.touch && (drag.moved ||= Math.hypot(x - drag.x0, y - drag.y0) > 8)) edge(x, y);   // (not before the finger moves)
  }
  // (a finger dragging near the top or the bottom of the list scrolls it: a loop that lives only while it is there)
  let autoV = 0, autoOn = false, lastXY = [0, 0];
  const scroller = () => (phone() && ptab === 'clothes' ? $('inv-wgrid') : carry);
  function edge(x, y) {
    lastXY = [x, y];
    const r = scroller().getBoundingClientRect(), E = 44;
    const v = y < r.top + E ? -(r.top + E - y) / 4 : y > r.bottom - E ? (y - r.bottom + E) / 4 : 0;
    autoV = Math.sign(v) * Math.min(14, Math.ceil(Math.abs(v)));
    if (autoV && !autoOn) { autoOn = true; requestAnimationFrame(autoStep); }
  }
  function autoStep() {
    if (!drag || !autoV) { autoOn = false; return; }
    const box = scroller(), top = box.scrollTop;
    box.scrollTop += autoV;
    if (box.scrollTop !== top) moveGhost(...lastXY);
    requestAnimationFrame(autoStep);
  }
  function endDrag(x, y) {
    const d = drag;
    drag = null; autoV = 0;
    ghost.hidden = true;
    win.classList.remove('dragging');
    for (const el of win.querySelectorAll('.lift, .drop-ok, .drop-hot')) el.classList.remove('lift', 'drop-ok', 'drop-hot');
    if (!d) { markPlacing(); return; }
    if (d.touch && Math.hypot(x - d.x0, y - d.y0) < 8) { markPlacing(); return; }   // (a long press let go where it began: only chosen)
    const hit = document.elementFromPoint(x, y), el = targetOf(hit);
    if (!el || !win.contains(el)) { markPlacing(); return; }   // (outside the window: nothing)
    if (d.touch && phone() && wornRisk(current(), el)) { askWorn(current(), () => done(() => dropOn(d, el), el)); return; }
    done(() => dropOn(d, el), el);
    markPlacing();
  }
  function dropOn(d, el) {
    const I = inv(), src = d.src, part = el.dataset.part !== undefined ? N.parts()[+el.dataset.part] : null;
    if (src.load >= 0) { if (el.dataset.sec === 'hands') loadNear(src.load); return; }
    if (src.n >= 0) {   // (from the container: Shift, half of it)
      const c = N.arr()?.[src.n];
      if (!c) return;
      if (part) { partNear(src.n, +el.dataset.part); return; }
      if (el.dataset.sec === 'ground' || el.dataset.sec === 'near' || el.dataset.wear) return;
      takeNear(src.n, d.qty < c.n ? d.qty : d.half ? Math.ceil(c.n / 2) : Infinity);
      return;
    }
    if ((part || el.dataset.sec === 'near') && src.i >= 0) { const s = I.slots[src.i]; if (s) storeNear(src.i, d.qty < s.n ? d.qty : d.half ? Math.ceil(s.n / 2) : Infinity, part); return; }
    if (part || el.dataset.sec === 'near') return;   // (a worn piece, the arms: not into it)
    if (src.arms) { if (el.dataset.sec === 'ground') putDown(); return; }
    if (src.wear) {
      if (el.dataset.sec === 'ground') return dropWorn(src.wear);
      if (el.dataset.wear) return;
      const j = unwearIt(src.wear), to = el.dataset.i !== undefined ? +el.dataset.i : -1;
      if (j >= 0 && to >= 0 && to !== j) moveTo(j, to);
      else if (j >= 0 && el.dataset.sec === 'bag' && j < HOTBAR) toBag(j);
      return;
    }
    let i = src.i;
    const s = I.slots[i];
    if (!s) return;
    if (el.dataset.sec === 'ground') { dropFrom(i, d.qty < s.n ? d.qty : d.half ? Math.floor(s.n / 2) : Infinity); return; }
    if (el.dataset.wear) { if (ITEMS[s.id].wear === el.dataset.wear) wearIt(i); else refuse(t('gui.inventory.not_wearable')); return; }
    const to = el.dataset.i !== undefined ? +el.dataset.i : -1, sec = el.dataset.sec;
    if (to === i) return;
    if (d.qty < s.n) {   // (the phone: as many as were chosen)
      const fn = to >= 0 ? j => moveTo(j, to) : sec === 'bag' ? j => toBag(j) : sec === 'hands' ? j => toHand(j, true) : (sec === 'body' || sec === 'pockets') && i >= HOTBAR ? j => toHand(j, false) : null;
      if (fn) some(i, d.qty, fn);
      refresh();
      return;
    }
    // (Shift: half of it; if it is refused, it goes back onto its stack)
    const from = i;
    if (d.half) { const j = split(i); if (j < 0) return; i = j; }
    const back = () => { if (d.half && I.slots[i] && I.slots[from]?.id === I.slots[i].id) { I.move(i, from); } };
    const before = refusal;
    if (to >= 0) moveTo(i, to);
    else if (sec === 'bag') toBag(i);
    else if (sec === 'hands') toHand(i, true);
    else if (sec === 'body' || sec === 'pockets') { if (i >= HOTBAR) toHand(i, false); }
    if (refusal && refusal !== before) back();
    refresh();
  }
  // A tile, a body slot or the arms' tile: chosen on a press (a finger: on a tap, onTap), dragged (a finger: after a long
  // press), its main action on a double click, the quick move on a right click. what(): what it is now ({ i } / { wear } /
  // { arms }), or null (an empty place)
  function bindDrag(el, what) {
    el._what = what;
    el.addEventListener('pointerdown', e => {
      lastPointer = e.pointerType;
      if (e.button > 0) return;
      const src = what(), touch = e.pointerType !== 'mouse';
      if (!src) { if (touch || el.dataset.i === undefined || +el.dataset.i < 0) return; choose(null); return; }
      if (!touch) choose(src);   // (a finger may be starting to scroll: nothing is chosen yet)
      press = { el, src, x: e.clientX, y: e.clientY, shift: e.shiftKey, touch, id: e.pointerId, timer: 0 };
      if (touch) press.timer = setTimeout(() => { if (press?.el === el) { try { el.setPointerCapture(press.id); } catch { /* gone */ } startDrag(press, press.x, press.y); navigator.vibrate?.(12); } }, LONG_PRESS);
      else { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* gone */ } }
    });
    el.addEventListener('pointermove', e => {
      if (!press || press.el !== el) return;
      if (drag) { moveGhost(e.clientX, e.clientY); return; }
      const far = Math.hypot(e.clientX - press.x, e.clientY - press.y);
      if (press.touch) { if (far > 8) { clearTimeout(press.timer); press = null; } return; }   // (a finger moving at once scrolls)
      if (far > 5) startDrag(press, e.clientX, e.clientY);
    });
    const up = e => {
      if (!press || press.el !== el) return;
      clearTimeout(press.timer);
      press = null;
      if (drag) endDrag(e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', e => { if (press?.el === el) clearTimeout(press.timer); press = null; if (drag) { drag = null; endDrag(-1, -1); } });
    el.addEventListener('dblclick', e => { e.preventDefault(); if (what()) primary(); });
    // (a mouse's right click only: a finger's long press also sends one, while it is starting a drag)
    el.addEventListener('contextmenu', e => { e.preventDefault(); if (drag || press?.touch || (e.pointerType || lastPointer) !== 'mouse') return; const src = what(); if (!src) return; choose(src); quick(); });
    el.addEventListener('click', e => { if (e.detail === 0) { const src = what(); if (!src) return; if (JSON.stringify(src) === JSON.stringify(sel)) primary(); else choose(src); } });   // (the controller's A, a click with no mouse: on the chosen one, its main action)
    el.addEventListener('focus', () => { const src = what(); if (src && JSON.stringify(src) !== JSON.stringify(sel) && !press) { sel = src; refusal = null; confirm = null; refresh(); } });
  }
  // (while a finger drags, the page does not scroll)
  document.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });
  for (const sec of win.querySelectorAll('[data-sec]')) sec.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; if (e.target === sec || e.target.classList.contains('iv-row') || e.target.classList.contains('iv-grid')) { if (!drag) choose(null); } });
  // A finger's tap: a touch let go within 8 px of where it began, before a long press (one that moves is a scroll, and the
  // browser cancels it). On a thing: it is chosen. With something chosen on a phone, on a glowing place: it goes there.
  // Anywhere else in the list: nothing chosen
  let tap0 = null;
  win.addEventListener('pointerdown', e => { tap0 = e.pointerType === 'mouse' || e.button > 0 ? null : { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  win.addEventListener('pointermove', e => { if (tap0 && e.pointerId === tap0.id && Math.hypot(e.clientX - tap0.x, e.clientY - tap0.y) > 8) tap0 = null; });
  win.addEventListener('pointercancel', () => { tap0 = null; });
  win.addEventListener('pointerup', e => { const t0 = tap0; tap0 = null; if (t0 && e.pointerId === t0.id && !drag && Math.hypot(e.clientX - t0.x, e.clientY - t0.y) <= 8) onTap(e.target); });
  function onTap(tg) {
    if (!(tg instanceof Element) || !tg.closest('#inv-carry, #inv-wear') || tg.closest('button, input, canvas')) return;
    const tile = tg.closest('.iv-t, .iv-w'), src = tile?._what?.() || null;
    const spot = sel && phone() ? spotOf(tg) : null;
    if (spot && (!src || (spot === tile && tile.classList.contains('iv-w')))) { place(spot); return; }
    if (src) { if (JSON.stringify(src) !== JSON.stringify(sel)) choose(src); return; }
    if (sel) choose(null);
  }
  // (what a tap puts the chosen thing in: a glowing section by its header, a glowing free place, a body slot, the ground
  // strip, an empty compartment. The rest of a glowing section, the gaps between its tiles, is blank: it only un-chooses)
  function spotOf(tg) {
    const head = tg.closest('.iv-sh, .iv-ph');
    if (head) return head.parentElement.classList.contains('place-ok') ? head.parentElement : null;
    const el = tg.closest('.iv-t.empty, .iv-t.ghost, .iv-w, #inv-ground');
    if (el) return el.classList.contains('place-ok') ? el : null;
    const pg = tg.closest('.iv-pg');
    return pg && !pg.querySelector('.iv-t') && pg.parentElement.classList.contains('place-ok') ? pg.parentElement : null;
  }
  // The places a tap can put the chosen thing in glow while it is chosen (the phone): the same rules as a drag (canDrop)
  const PLACE = '#inv-carry [data-sec], #inv-carry .iv-part, #inv-carry .iv-t.empty, #inv-carry .iv-t.ghost, #inv-wgrid .iv-w';
  function markPlacing() {
    const on = phone() && !!sel && !drag && !confirm && !!current();
    win.classList.toggle('placing', on);
    if (!on && !win.querySelector('.place-ok')) return;
    const say = t('inv.place_here'), own = on ? current().where : '';
    for (const el of win.querySelectorAll(PLACE)) {
      // (a free place of the section it is already in: not offered, the same place)
      const free = el.classList.contains('iv-t'), ok = on && (el.dataset.i === undefined || +el.dataset.i >= 0) && !(free && el.closest('[data-sec]')?.dataset.sec === own) && canDrop(sel, el);
      el.classList.toggle('place-ok', ok);
      const h = ok && el.querySelector(':scope > .iv-sh, :scope > .iv-ph');
      if (h && h.dataset.place !== say) h.dataset.place = say;
    }
  }

  // ---------- the keyboard (and the controller, which sends the same keys) ----------
  const consumed = new Set();
  let qTimer = 0, qHeld = false;
  const front = () => {
    let top = null, z = -1;
    for (const w of document.querySelectorAll('.win.show')) { const k = +getComputedStyle(w).zIndex || 0; if (k >= z) { z = k; top = w; } }
    return top === win;
  };
  const typing = e => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target?.isContentEditable;
  // (a talk or a question over it hides the window, index.html body.talking: its keys are theirs)
  const hiddenNow = () => game.busy || hud.dialogOpen || game.talk?.on || getComputedStyle(win).visibility === 'hidden';
  function onKey(e) {
    if (!isOpen() || !front() || typing(e) || e.ctrlKey || e.metaKey || e.altKey || game.mode !== 'play' || hiddenNow()) return;
    const code = e.code, k = e.key;
    let done = true;
    if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') ring(k);
    else if (code === 'KeyE' || k === 'Enter') { if (!e.repeat) { const b = document.activeElement; if (k === 'Enter' && b instanceof HTMLButtonElement && win.contains(b)) b.click(); else primary(); } }
    else if (code === 'KeyX') { if (!e.repeat) quick(); }
    else if (code === 'KeyR') { const c = current(); if (c && facts(c)?.actions.some(a => a.id === 'reload' && a.enabled)) { if (!e.repeat) run('reload'); } else done = false; }
    else if (code === 'KeyQ') {
      if (!e.repeat && !qHeld) {
        qHeld = true;
        clearTimeout(qTimer);
        qTimer = setTimeout(() => { qTimer = 0; const c = current(); if (c?.slot >= 0) askDrop(c.slot); }, HOLD_Q);
      }
    }
    else if (/^Digit[1-9]$/.test(code)) { const c = current(); if (c?.slot >= 0) { if (!e.repeat) bindKey(c.slot, +code.slice(5) - 1); } else done = false; }
    else if (k === 'Escape' && confirm) { confirm = null; refresh(); }
    else if (k === 'Escape' && N.on) { if (!e.repeat) closeNear(); }   // (the container's part first; Esc again, the window)
    else done = false;
    if (!done) return;
    e.preventDefault(); e.stopImmediatePropagation();
    consumed.add(code);
  }
  function onKeyUp(e) {
    if (e.code === 'KeyQ' && qHeld) {
      qHeld = false;
      if (qTimer) { clearTimeout(qTimer); qTimer = 0; const c = current(); if (c?.where === 'arms') putDown(); else if (c?.where === 'worn') dropWorn(c.wear); else if (c?.slot >= 0) dropFrom(c.slot, 1); }
    }
    if (consumed.delete(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }
  // (added the first time the window opens: after keymap.js's own listener, so the keys come as the player has them)
  let keysOn = false;
  const listenKeys = () => { if (keysOn) return; keysOn = true; addEventListener('keydown', onKey, true); addEventListener('keyup', onKeyUp, true); };
  // The ring: to the nearest tile, body slot or button that way
  function ring(k) {
    const all = [...win.querySelectorAll('.iv-t:not(.ghost):not(.empty), .iv-w, .iv-b:not(:disabled), .iv-chip, .iv-keys button')].filter(el => el.offsetParent !== null);
    const cur = document.activeElement && win.contains(document.activeElement) && all.includes(document.activeElement) ? document.activeElement : win.querySelector('.iv-t.sel, .iv-w.sel');
    if (!cur) { const first = all.find(el => el.classList.contains('iv-t')) || all[0]; first?.focus({ preventScroll: true }); mark(first); const src = first?._what?.(); if (src) choose(src); return; }
    const r = cur.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bestD = Infinity;
    for (const el of all) {
      if (el === cur) continue;
      const q = el.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
      const along = k === 'ArrowUp' ? -dy : k === 'ArrowDown' ? dy : k === 'ArrowLeft' ? -dx : dx, across = k === 'ArrowUp' || k === 'ArrowDown' ? Math.abs(dx) : Math.abs(dy);
      if (along <= 2) continue;
      const d = along + across * 2.5;
      if (d < bestD) { bestD = d; best = el; }
    }
    if (!best) return;
    best.focus({ preventScroll: true });
    best.scrollIntoView({ block: 'nearest' });
    mark(best);
    const src = best._what?.();   // (what the ring is on is the chosen one: its card)
    if (src && JSON.stringify(src) !== JSON.stringify(sel)) choose(src);
  }
  const mark = el => { for (const x of win.querySelectorAll('.kfocus')) x.classList.remove('kfocus'); el?.classList.add('kfocus'); };
  win.addEventListener('pointerdown', () => mark(null), true);

  // ---------- the card ----------
  let factsMemo = null;
  function facts(c) {
    const I = inv(), boil = ITEMS[c.s.id]?.canteen && c.s.foul > 0 && c.s.sips > 0 ? boilNear(c.slot) : null;
    const key = [c.where, c.slot, c.wear, c.s, I.v, game.firearms?.loaded?.rifle, game.firearms?.loaded?.shotgun, boil?.ok, (c.s.oil || 0) >> 16, c.s.bat, c.n, c.load, N.on, N.v, N.may(), c.s.n, game.carry?.held];
    if (factsMemo && factsMemo.key.every((v, k) => v === key[k])) return factsMemo.F;
    const near = c.where === 'near' || c.where === 'load';
    const F = itemFacts(c.s, game, { where: c.where === 'load' ? 'arms' : c.where, slot: c.slot, wear: c.wear, key: c.key, boil, weight: !!I.weight, bag: I.cap > HOTBAR });
    if (near) nearActs(c, F);
    else if (N.on && c.slot >= 0) {
      // (a container open: X stores it there, "Store in the boot", before the dropping)
      for (const a of F.actions) if (a.key === 'KeyX') a.key = '';
      const why = N.storeWhy(c.s), at = F.actions.findIndex(a => a.id === 'split' || a.id === 'drop1' || a.id === 'drop' || a.id === 'drop_all');
      const a = { id: 'store', label: t('near.a.store', { chest: N.noun() }), key: 'KeyX', enabled: !why, why, primary: false };
      if (at >= 0) F.actions.splice(at, 0, a); else F.actions.push(a);
      // (with no E action of its own, storing it is the main one: never the dropping, itemfacts.js NOT_MAIN)
      const p = F.actions.find(x => x.primary);
      if (a.enabled && p?.key !== 'KeyE') { if (p) p.primary = false; a.primary = true; }
    }
    factsMemo = { key, F };
    return F;
  }
  // The card of a thing in the container (or in its bay): where it is, and taking it
  function nearActs(c, F) {
    const why = N.lockText();
    F.sub = [t('item.cat.' + catOf(c.s.id)), t('near.where', { chest: N.noun() })].join(' · ');
    F.dye = false;   // (dyed once it is yours)
    if (c.where === 'load') {
      const L = N.loads(), wait = !!L?.wait(c.load), held = !!game.carry?.held;
      F.facts = F.facts.filter(([label]) => label !== t('inv.f.carry'));
      F.actions = [{ id: 'take_load', label: t('near.a.take_arms'), key: 'KeyE', enabled: !why && !wait && !held, why: why || (wait ? t('barrow.wait') : held ? t('carry.hands_full') : ''), primary: true }];
      return;
    }
    F.actions = [{ id: 'take_near', label: t('near.a.take'), key: 'KeyX', enabled: !why, why, primary: true }];
    if (c.s.n > 1) F.actions.push({ id: 'take_half', label: t('near.a.take_half', { n: Math.ceil(c.s.n / 2) }), key: '', enabled: !why, why: '', primary: false });
  }
  let cardSig = '';
  function card() {
    const c = current(), I = inv(), box = $('inv-info');
    const kept = (() => { const newer = I.kept.filter(e => !ITEMS[e.s.id]).length; return [newer + Object.keys(I.keptEquip).length, I.kept.length - newer]; })();
    const F = c ? facts(c) : null;
    const P = phone(), D = P && c ? dests(c) : null, sum = P && !c ? loadSummary() : null;
    if (P && c && qty !== null && qty >= c.s.n) qty = null;
    const sig = JSON.stringify([F, c?.s?.color, c?.slot, c?.wear, refusal, confirm, kept, P, game.admin, qty, D, sum]);
    if (sig === cardSig) return;
    cardSig = sig;
    // (the phone: a refusal by the moves and buttons below, not up in the facts that scroll)
    const rf = $('inv-refuse');
    if (P) { if (rf.parentElement !== box) box.insertBefore(rf, $('inv-acts')); }
    else if (rf.parentElement === box) box.querySelector('.iv-cbody').append(rf);
    $('inv-hint').hidden = true;
    box.classList.toggle('empty', !c);
    box.querySelector('.iv-ch').hidden = !c;
    $('inv-meters').innerHTML = ''; $('inv-tags').innerHTML = ''; $('inv-facts').innerHTML = ''; $('inv-keys').innerHTML = ''; $('inv-acts').innerHTML = ''; $('inv-moveto').innerHTML = '';
    $('inv-dyes').hidden = true;
    $('inv-wt').textContent = '';
    $('inv-del').hidden = !c || !game.admin || c.where === 'arms' || c.where === 'near' || c.where === 'load';
    $('inv-del').textContent = t('gui.inventory.delete');
    showRefusal();
    if (!c) {
      // (what was put aside from a newer version of the game is not seen: it is said it is there, so no one thinks it lost;
      // and what is known but did not fit at loading: it waits apart and goes back on saving, if there is room)
      $('inv-name').textContent = t('gui.inventory.pick_title');
      $('inv-desc').innerHTML = '';
      if (P) { phoneHint(kept, sum); return; }
      const help = document.createElement('div');
      help.className = 'iv-help';
      for (const line of [t(phone() ? 'inv.help.phone' : 'inv.help.pick'), phone() ? '' : t('inv.help.drag'), kept[0] && t('gui.inventory.kept_newer', { n: kept[0] }), kept[1] && t('gui.inventory.kept_waiting', { n: kept[1] })]) if (line) { const p = document.createElement('p'); p.textContent = line; help.append(p); }
      $('inv-desc').append(help);
      return;
    }
    const s = c.s;
    $('inv-icon').src = c.where === 'arms' ? itemIconUrl(s.id) : itemIconUrl(s.id, s.color);
    $('inv-name').textContent = F.name + (s.n > 1 ? ` ×${s.n}` : '');
    $('inv-sub').textContent = F.sub;
    for (const m of F.meters) {
      const row = document.createElement('div');
      row.className = 'iv-meter';
      row.innerHTML = '<span></span><i class="iv-bar"><i></i></i><b></b>';
      row.children[0].textContent = m.label;
      row.children[1].firstChild.style.cssText = `width: ${Math.max(2, m.k * 100)}%; background: ${m.colour}`;
      row.children[2].textContent = m.value;
      $('inv-meters').append(row);
    }
    for (const g of F.tags) { const el = document.createElement('span'); el.className = 'iv-tag t-' + g.tone; el.textContent = g.text; $('inv-tags').append(el); }
    for (const [label, text] of F.facts) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = label; dd.textContent = text; $('inv-facts').append(dt, dd); }
    $('inv-desc').textContent = F.desc;
    // Dyeing: a garment (worn or carried) changes colour with one touch
    if (F.dye && c.where !== 'arms') {
      const box = $('inv-dyes');
      if (!box.children.length) {
        box.innerHTML = '<span></span>';
        for (const col of DYES) { const b = document.createElement('button'); b.type = 'button'; b.style.background = col; b.dataset.c = col; b.onclick = () => dye(col); box.append(b); }
      }
      box.firstChild.textContent = t('gui.inventory.dye');   // (each time: the language may have changed)
      for (const b of box.querySelectorAll('button')) { b.classList.toggle('on', b.dataset.c === s.color); b.title = t('gui.inventory.dye_title'); }
      box.hidden = false;
    }
    // Its key of the hotbar (1-9): what goes in a pocket or hangs from the body
    if (c.slot >= 0 && (bagOK(s.id) || c.slot < HOTBAR)) {
      const keys = $('inv-keys'), lab = document.createElement('span');
      lab.textContent = t('inv.keys_label');
      keys.append(lab);
      for (let k = 0; k < HOTBAR; k++) {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = slotKey(k + 1); b.classList.toggle('on', k === c.slot);
        b.title = I.slots[k] && k !== c.slot ? t('inv.key_swap', { item: ITEMS[I.slots[k].id]?.name ?? '' }) : t('inv.key_set', { key: slotKey(k + 1) });
        b.onclick = () => bindKey(c.slot, k);
        keys.append(b);
      }
    }
    // The actions: the main one white; one that cannot be done now says why under it
    const acts = $('inv-acts');
    if (confirm?.wear && confirm.wear === c.wear) {
      const q = document.createElement('div');
      q.className = 'iv-why'; q.textContent = confirm.text;
      acts.append(q, button(t('inv.a.leave_yes'), () => confirm?.go(), 'p drop', 'Enter'), button(t('common.cancel'), () => { confirm = null; refresh(); }, '', 'Escape'));
    } else if (confirm && !confirm.wear && confirm.i === c.slot) {
      const q = document.createElement('div');
      q.className = 'iv-why'; q.textContent = t('inv.confirm_drop', { n: s.n, item: F.name });
      acts.append(q, button(t('inv.a.drop_yes', { n: s.n }), () => dropFrom(c.slot, Infinity), 'p', 'Enter'), button(t('common.cancel'), () => { confirm = null; refresh(); }, '', 'Escape'));
    } else for (const a of P ? phoneActs(F) : F.actions) {
      const label = P && a.id === 'take_near' && qtyNow(c) < c.s.n ? t('near.a.take_n', { n: qtyNow(c) }) : a.label;
      const b = button(label, () => run(a.id), a.primary ? 'p' : '', a.key);
      b.disabled = !a.enabled;
      if (a.id === 'drop_all' || a.id === 'drop_worn') b.classList.add('drop');
      acts.append(b);
      if (!a.enabled && a.why) { const w = document.createElement('div'); w.className = 'iv-why'; w.textContent = a.why; acts.append(w); }
    }
    if (P && !confirm) moveDock(c, D);
    if (I.weight && (F.kg || F.L)) $('inv-wt').innerHTML = `<span>${t('inv.wt_kg', { kg: r1(F.kg) })}</span><span>${t('inv.wt_l', { L: lit(F.L) })}</span>`;
  }
  // The phone's card with nothing chosen: what to do, and how loaded you are
  function phoneHint(kept, sum) {
    const box = $('inv-hint');
    box.hidden = false;
    box.textContent = '';
    const p = (text, cls) => { if (!text) return; const el = document.createElement('p'); el.textContent = text; if (cls) el.className = cls; box.append(el); };
    p(t('inv.help.tap'), 'big');
    p(t('inv.help.then'));
    p(kept[0] && t('gui.inventory.kept_newer', { n: kept[0] }));
    p(kept[1] && t('gui.inventory.kept_waiting', { n: kept[1] }));
    if (!sum.length) return;
    const dl = document.createElement('dl');
    for (const [label, text] of sum) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = label; dd.textContent = text; dl.append(dt, dd); }
    box.append(dl);
  }
  function loadSummary() {
    const I = inv();
    if (!I.weight) return [];
    const U = I.use(), held = game.carry?.held, r = I.load;
    const out = [[t('gui.inventory.load_label'), isFinite(I.capKg) ? `${t('gui.inventory.load', { kg: r1(I.kg), cap: I.capKg, arms: 0 })} · ${t(r > HEAVY ? 'inv.load.over' : r > 1 ? 'inv.load.heavy' : 'inv.load.ok')}` : t('gui.inventory.no_limit')]];
    if (held) out.push([t('inv.sec.hands'), ITEMS[held]?.name ?? held]);
    out.push([t('inv.sec.pockets'), t('inv.litres', { L: lit(U.pocketL), cap: U.pocketsL })]);
    out.push([t('inv.sec.bag'), I.bag ? `${t('inv.litres', { L: lit(U.bagL), cap: I.bag.L })} · ${t('inv.kg_of', { kg: r1(U.bagKg), cap: I.bag.kg })}` : t('inv.why.no_bag')]);
    return out;
  }
  // The phone's actions: the moves are the "Move to" row and "how many" (PHONE_MOVES), the main one first
  function phoneActs(F) {
    const list = F.actions.filter(a => !PHONE_MOVES.has(a.id));
    return [...list.filter(a => a.primary), ...list.filter(a => !a.primary)];
  }
  // The phone's moves, fixed below the card: how many (a stack), then where to: each place a big button, one that cannot
  // take it now greyed (a tap says why)
  function moveDock(c, D) {
    const box = $('inv-moveto'), stack = (c.slot >= 0 || c.where === 'near') && c.s.n > 1;
    if (stack) {
      const n = Math.min(qty ?? c.s.n, c.s.n), row = document.createElement('div'), lab = document.createElement('span'), val = document.createElement('b');
      row.className = 'iv-qty';
      lab.textContent = t(D.length ? 'inv.qty.move' : 'inv.qty.label');   // (with places below: "Move  − 2/3 +", their heading)
      val.textContent = `${n} / ${c.s.n}`;
      const less = button('−', () => setQty(n - 1, c)), more = button('+', () => setQty(n + 1, c)), all = button(t('inv.qty.all'), () => setQty(null, c), qty === null ? 'all on' : 'all');
      less.setAttribute('aria-label', t('inv.qty.less')); more.setAttribute('aria-label', t('inv.qty.more'));
      less.disabled = n <= 1; more.disabled = n >= c.s.n;
      row.append(lab, less, val, more, all);
      box.append(row);
    }
    if (!D.length) return;
    const h = document.createElement('div'), row = document.createElement('div');
    h.className = 'iv-mvh'; h.textContent = t('inv.move_label');
    h.hidden = stack;   // (the stepper's "Move" heads them: a line less on a short screen)
    row.className = 'iv-dests';
    for (const d of D) {
      const b = button(d.label, () => sendTo(c, d), d.wide ? 'wide' : '');
      b.dataset.dest = d.k === 'part' ? 'part' + d.part : d.k;
      if (d.why) { b.classList.add('off'); b.setAttribute('aria-disabled', 'true'); b.title = d.why; }
      row.append(b);
    }
    box.append(h, row);
  }
  function button(label, fn, cls = '', key = '') {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'iv-b' + (cls ? ' ' + cls : '');
    b.textContent = label;
    if (key && !phone()) { const k = document.createElement('span'); k.className = 'iv-k'; k.textContent = key === 'Enter' ? '↵' : key === 'Escape' ? 'Esc' : keyLabel(key); b.append(k); }
    b.onclick = fn;
    return b;
  }
  function showRefusal() {
    const box = $('inv-refuse');
    box.hidden = !refusal;
    box.classList.toggle('note', !!refusal?.note);   // (what an action said, not a refusal: plain)
    box.innerHTML = '';
    if (!refusal) return;
    const span = document.createElement('span');
    span.textContent = refusal.text;
    if (phone()) span.onclick = () => { refusal = null; refresh(); };   // (over the facts: a tap hides it)
    box.append(span);
    const I = inv(), i = refusal.offer;
    if (i >= 0 && I.slots[i] && (i < HOTBAR || I.handsFree?.())) box.append(button(t('inv.a.carry_hands'), () => { refusal = null; toHand(i, true); }, 'p'));
  }
  // Dyeing the chosen thing (in its slot or worn)
  function dye(c) {
    const I = inv(), it = sel?.wear ? I.equip[sel.wear] : sel?.i >= 0 ? I.slots[sel.i] : null;
    if (!it || !ITEMS[it.id].wear) return;
    it.color = c;
    I.changed();
    refresh();
  }
  // Delete (admin mode): the chosen thing is gone whole, not dropped (the worn backpack, only empty)
  $('inv-del').onclick = () => {
    const I = inv(), worn = sel?.wear, s = worn ? I.equip[worn] : sel?.i >= 0 ? I.slots[sel.i] : null;
    if (!game.admin || !s) return;
    if (worn === 'espalda' && I.slots.slice(HOTBAR).some(s => s && !s.inHands)) { refuse(t('gui.inventory.empty_bag_delete')); return; }
    if (worn) { delete I.equip[worn]; if (worn === 'espalda') I.unbag(); } else I.slots[sel.i] = null;
    I.changed();
    sel = null;
    refusal = { text: t('gui.inventory.deleted', { item: ITEMS[s.id].name + (s.n > 1 ? ` ×${s.n}` : '') }), offer: -1 };
    refresh();
  };
  $('inv-close').onclick = () => onClose();
  $('inv-craft').onclick = () => onCraft();

  // ---------- the sections ----------
  const tileBind = el => bindDrag(el, () => {
    if (el.classList.contains('ghost') || el.classList.contains('empty')) return null;
    if (el.dataset.arms) return { arms: true };
    const i = +el.dataset.i;
    return i >= 0 && inv().slots[i] ? { i } : null;
  });
  const isSel = i => sel?.i === i;
  function paintHands() {
    const I = inv(), h = heldIndex(), held = game.carry?.held, box = $('inv-hands');
    const items = [];
    if (held) items.push({ arms: held });
    if (h >= 0 && I.slots[h]) items.push({ i: h });
    else items.push({ ghost: t(h >= 0 ? 'inv.hands_free' : 'inv.hands_empty'), i: h >= 0 ? h : -1 });
    const els = pool(box, items.length, tileBind);
    items.forEach((it, k) => {
      const el = els[k];
      if (it.arms) { el.dataset.arms = '1'; paintTile(el, null, game, { arms: it.arms, kg: game.carry.armsKg?.() || BULKY[it.arms]?.kg || 0, wide: true, sel: !!sel?.arms, i: -1 }); }
      else { delete el.dataset.arms; paintTile(el, it.i >= 0 ? I.slots[it.i] : null, game, { i: it.i, key: it.i >= 0 && it.i < HOTBAR ? slotKey(it.i + 1) : '', sel: it.i >= 0 && isSel(it.i), wide: true, ghost: it.ghost || '' }); }
    });
    const hs = I.weight ? I.handsSlot() : -1;
    $('inv-hands-note').textContent = held ? t('inv.hands_note_arms', { key: keyLabel('KeyQ') }) : hs >= HOTBAR ? t('inv.hands_note_folded', { key: keyLabel('KeyQ') }) : hs >= 0 ? t('inv.hands_note_only') : '';
  }
  function paintHot(box, want) {
    const I = inv(), h = heldIndex(), list = [];
    for (let k = 0; k < HOTBAR; k++) {
      if (k === h) continue;
      const s = I.slots[k];
      if (s ? (onBody(s.id) ? 'body' : 'pockets') === want : want === 'pockets') list.push(k);
    }
    // (the free keys last, small and dashed: somewhere to drop a thing on that key)
    list.sort((a, b) => (!I.slots[a]) - (!I.slots[b]) || a - b);
    const els = pool(box, list.length, tileBind);
    list.forEach((k, n) => paintTile(els[n], I.slots[k], game, { i: k, key: slotKey(k + 1), sel: isSel(k), ghost: I.slots[k] ? '' : ' ' }));
    return list.filter(k => I.slots[k]).length;
  }
  function bagSlots() {
    const I = inv();
    if (!I.weight) { const out = []; for (let i = HOTBAR; i < Math.max(I.cap, HOTBAR + 27); i++) out.push(i); return out; }
    let out = I.listSlots();
    if (tab !== 'all') out = out.filter(i => tabOf(I.slots[i].id) === tab);
    const name = i => ITEMS[I.slots[i].id]?.name || '';
    out.sort(sort === 'kg' ? (a, b) => stackKg(I.slots[b]) - stackKg(I.slots[a]) || a - b : (a, b) => fmt.compare(name(a), name(b)) || a - b);
    return out;
  }
  function paintBag() {
    const I = inv(), list = bagSlots(), box = $('inv-grid');
    const locked = I.cap <= HOTBAR;
    box.parentElement.classList.toggle('locked', locked);
    if (list.length) box.querySelector('.iv-none')?.remove();   // (the "nothing here" line is not a tile: pool would paint it as one)
    const els = pool(box, list.length, tileBind);
    list.forEach((i, n) => { const s = I.slots[i]; paintTile(els[n], s, game, { i: !I.weight && i >= I.cap ? -1 : i, sel: isSel(i), ghost: s ? '' : ' ' }); if (!I.weight) els[n].classList.toggle('locked', i >= I.cap); });
    let none = box.querySelector('.iv-none');
    const empty = I.weight && !list.length && !locked;
    if (empty && !none) { none = document.createElement('div'); none.className = 'iv-none'; box.append(none); }
    if (none) { if (empty) { none.textContent = t(I.listSlots().length ? 'gui.inventory.none_here' : 'gui.inventory.pack_empty'); box.append(none); } else none.remove(); }
    // the tabs and the order (the weight inventory)
    const tabs = $('inv-tabs');
    tabs.hidden = !I.weight || locked;
    if (I.weight && !locked) {
      if (!tabs.children.length) {
        for (const k of TABS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'iv-chip'; b.dataset.k = k; b.onclick = () => { tab = k; refresh(); }; tabs.append(b); }
        const b = document.createElement('button'); b.type = 'button'; b.className = 'iv-chip sort'; b.onclick = () => { sort = sort === 'kg' ? 'name' : 'kg'; refresh(); }; tabs.append(b);
      }
      const n = {}; for (const i of I.listSlots()) { const k = tabOf(I.slots[i].id); n[k] = (n[k] || 0) + 1; }
      for (const b of tabs.children) {
        if (b.classList.contains('sort')) { b.textContent = t('inv.sort.' + sort); continue; }
        const k = b.dataset.k, c = k === 'all' ? I.listSlots().length : n[k] || 0;
        b.textContent = `${t('gui.inventory.tab.' + k)}${c ? ` ${c}` : ''}`;
        b.classList.toggle('on', k === tab);
      }
    }
  }
  // The container nearby: its name and how full, its compartments (a header each, but for a plain chest), its stacks and
  // its bay's big things; dimmed with why while another has it or its lock is on its way
  const nearBind = el => bindDrag(el, () => {
    if (el.dataset.load !== undefined) { const k = +el.dataset.load; return N.loadList()[k] ? { load: k } : null; }
    const j = +el.dataset.n, c = N.arr()?.[j];
    return c && ITEMS[c.id] ? { n: j } : null;
  });
  let nearKey = '';
  function paintNear() {
    const box = $('inv-nparts'), c = N.on ? N.arr() : null, on = !!c;
    $('inv-near').hidden = !on;
    carry.classList.toggle('near', on);
    if (!on) { if (nearKey) { box.textContent = ''; nearKey = ''; } return; }
    const parts = N.parts(c), L = N.loads(), loads = L ? L.list() : [], caps = N.caps();
    const key = `${N.kind}:${c.length}:${parts.map(p => p.id).join()}:${L ? 1 : 0}`;
    if (key !== nearKey) {   // (its shape: built once per opening, the tiles reused in between)
      nearKey = key; box.textContent = '';
      const mk = (k, cls) => { const el = document.createElement('div'); el.className = 'iv-part' + (cls ? ' ' + cls : ''); if (k !== null) el.dataset.part = k; el.innerHTML = '<div class="iv-ph"><span></span><em></em></div><div class="iv-pg"></div>'; box.append(el); return el; };
      parts.forEach((p, k) => mk(k, parts.length === 1 ? 'one' : ''));
      if (L) mk(null, 'loads');
    }
    const els = box.children;
    parts.forEach((p, k) => {
      const el = els[k], head = el.firstChild, g = el.lastChild, list = [];
      for (let j = p.a; j < p.b; j++) if (c[j]) list.push(j);
      head.firstChild.textContent = t('gui.chest.part.' + p.id);
      const most = caps?.[p.id], kg = most ? list.reduce((a, j) => a + stackKg(c[j]), 0) : 0;
      head.lastChild.textContent = t('gui.chest.part_count', { n: list.length, of: p.b - p.a }) + (most ? ` · ${t('inv.kg_of', { kg: r1(kg), cap: most })}` : '');
      head.lastChild.classList.toggle('full', list.length >= p.b - p.a);
      g.dataset.empty = t('chest.empty');
      const tiles = pool(g, list.length, nearBind);
      list.forEach((j, n) => { tiles[n].dataset.n = j; delete tiles[n].dataset.load; paintTile(tiles[n], c[j], game, { i: -1, sel: sel?.n === j }); });
    });
    if (L) {
      const el = els[parts.length], head = el.firstChild, g = el.lastChild;
      head.firstChild.textContent = t('near.bay');
      head.lastChild.textContent = L.most ? t('gui.chest.part_count', { n: loads.length, of: L.most }) : String(loads.length);
      g.dataset.empty = t('chest.empty');
      const tiles = pool(g, loads.length, nearBind);
      loads.forEach(([id], i) => { const T = tiles[i]; T.dataset.load = i; delete T.dataset.n; paintTile(T, null, game, { arms: id, kg: BULKY[id]?.kg || 0, wide: true, sel: sel?.load === i, i: -1 }); T.classList.toggle('wait', L.wait(i)); });
    }
    // the header: its name, and how full (its kg against its limit, or its places)
    $('inv-nname').textContent = N.label();
    const used = c.filter(Boolean).length;
    if (caps?.all) { const kg = c.reduce((a, s) => a + stackKg(s), 0); capBar($('inv-ncap'), [[t('inv.kg_of', { kg: r1(kg), cap: caps.all }), kg / caps.all]]); }
    else capBar($('inv-ncap'), [[t('gui.chest.part_count', { n: used, of: c.length }), used / Math.max(1, c.length)]]);
    const lock = $('inv-nlock'), why = N.lockText();
    lock.hidden = !why;
    if (why) lock.textContent = why;
    const ft = $('inv-nft'), k = x => `<span class="iv-k">${x}</span>`;
    const html = phone() ? '' : `<span>${k(keyLabel('KeyX'))}${t('near.ft.pass')}</span><span>${k(t('near.shift'))}${t('near.ft.half')}</span>`;
    if (ft.dataset.h !== html) { ft.dataset.h = html; ft.innerHTML = html; }
  }
  function capBar(el, parts) {
    // parts: [[value text, k (0..1+), over]]
    const html = parts.map(([txt, k]) => `<span>${txt}</span><i class="iv-bar${k > 1.0001 ? ' over' : k > 0.85 ? ' heavy' : ''}"><i style="width:${Math.min(1, k) * 100}%"></i></i>`).join('');
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  }
  function paintCaps() {
    const I = inv(), U = I.weight ? I.use() : null, bag = I.equip.espalda;
    if (U) capBar($('inv-pcap'), [[t('inv.litres', { L: lit(U.pocketL), cap: U.pocketsL }), U.pocketL / U.pocketsL]]);
    else $('inv-pcap').innerHTML = '';
    $('inv-bagname').textContent = bag ? ITEMS[bag.id]?.name ?? t('inv.sec.bag') : t('inv.sec.bag');
    if (U && I.bag) capBar($('inv-bcap'), [[t('inv.litres', { L: lit(U.bagL), cap: I.bag.L }), U.bagL / I.bag.L], [t('inv.kg_of', { kg: r1(U.bagKg), cap: I.bag.kg }), U.bagKg / I.bag.kg]]);
    else $('inv-bcap').innerHTML = '';
  }
  function paintLoad() {
    const I = inv(), el = $('inv-load'), word = $('inv-loadword');
    el.hidden = word.hidden = !I.weight;
    if (!I.weight) return;
    loadLine(el, I, game.carry?.armsKg?.() || 0);   // (riding or rowing: 0, the horse or the boat carries it)
    const r = I.load, inf = !isFinite(I.capKg);
    word.textContent = inf ? '' : t(r > HEAVY ? 'inv.load.over' : r > 1 ? 'inv.load.heavy' : 'inv.load.ok');
    word.className = r > HEAVY ? 'over' : r > 1 ? 'heavy' : '';
  }
  function paintWear() {
    const I = inv();
    for (const [slot, els] of Object.entries(wears)) {
      const it = I.equip[slot], label = wearSlotLabel(slot);
      LABEL[slot] = label;
      for (const el of els) {
        el.classList.toggle('on', !!it);
        el.classList.toggle('sel', sel?.wear === slot);
        const img = el.querySelector('img.it');
        if (it) { const url = itemIconUrl(it.id, it.color); if (img.getAttribute('src') !== url) img.src = url; }
        const tear = it && !ITEMS[it.id]?.dur ? it.tear || 0 : 0, tb = el.querySelector('.tb'), dot = el.querySelector('.dot');
        tb.hidden = !(tear >= 0.5);
        if (!tb.hidden) { tb.firstChild.style.width = `${Math.max(4, 100 - tear)}%`; tb.firstChild.style.background = tear >= TEAR.torn ? 'var(--inv-torn)' : 'var(--good)'; }
        dot.hidden = !(it && (it.soil || 0) >= 30);
        el.title = it ? `${label}: ${ITEMS[it.id]?.name ?? it.id}` : label;
        const wl = el.querySelector('.wl');
        if (wl && wl.textContent !== label) wl.textContent = label;
      }
    }
    const C = clothesOf(I.equip);
    $('inv-warm').innerHTML = `${t('inv.warmth')} <b>${C.warm > 0 ? '+' + r1(C.warm) : '0'}</b><br>${t('inv.rain')} <b>${Math.round(C.rain * 100)} %</b>`;
  }
  const ivBody = win.querySelector('.iv-body');
  function paintPhoneTabs() {
    const box = $('inv-ptabs');
    if (!box.children.length) for (const k of [...PTABS, 'near']) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'iv-chip'; b.dataset.k = k; b.setAttribute('role', 'tab');
      if (TAB_SEC[k]) b.dataset.sec = TAB_SEC[k];   // (a drag let go on a tab: into that part)
      b.onclick = () => showTab(k);
      box.append(b);
    }
    if (ptab === 'near' && !N.on) ptab = 'on';
    for (const b of box.children) {
      const k = b.dataset.k, text = k === 'near' ? (N.on ? N.short() : '') : t(k === 'on' ? 'inv.tab.on' : k === 'bag' ? 'inv.sec.bag' : 'inv.clothes');
      b.hidden = k === 'near' && !N.on;   // (the container open: its own tab)
      if (b.textContent !== text) b.textContent = text;
      b.classList.toggle('on', k === ptab);
      b.setAttribute('aria-selected', String(k === ptab));
    }
    const want = phone() ? ptab : '';
    if (ivBody.dataset.ptab !== want) ivBody.dataset.ptab = want;
  }
  function showTab(k) {
    if (k === ptab) return;
    ptab = k;
    carry.scrollTop = 0;
    refresh();
    if (k === 'clothes') requestAnimationFrame(() => { meSize = ''; sizeFigure(); lookNow(); wake(1500); });   // (the figure, drawn now it shows)
  }
  function paintFooter() {
    const k = c => `<span class="iv-k">${keyLabel(c)}</span>`;
    const chest = N.on ? N.noun() : null;
    const html = chest
      ? `<span>${k('KeyX')}${t('near.ft.quick', { chest })}</span><span><span class="iv-k">← ↑ → ↓</span>${t('inv.ft.move')}</span><span>${k('KeyE')}${t('inv.ft.use')}</span><span>${k('KeyQ')}${t('inv.ft.drop')}</span><span class="end"><span class="iv-k">Esc</span>${t('near.ft.close', { chest })}</span>`
      : `<span><span class="iv-k">← ↑ → ↓</span>${t('inv.ft.move')}</span><span>${k('KeyE')}${t('inv.ft.use')}</span><span>${k('KeyX')}${t('inv.ft.quick')}</span><span>${k('KeyQ')}${t('inv.ft.drop')}</span><span><span class="iv-k">${slotKey(1)}–${slotKey(9)}</span>${t('inv.ft.bind')}</span><span>${k('KeyI')}${t('inv.ft.close')}</span><span class="end">${t('inv.ft.mouse')}</span>`;
    const ft = $('inv-ft');
    if (ft.dataset.h !== html) { ft.dataset.h = html; ft.innerHTML = html; }
  }
  const forget = () => { for (const el of win.querySelectorAll('.iv-t')) delete el.dataset.sig; cardSig = ''; factsMemo = null; $('inv-ft').dataset.h = ''; };

  function refresh() {
    if (trying) { missed = true; return; }
    const I = inv();
    hb.forEach((el, i) => { paint(el, I.slots[i]); el.classList.toggle('sel', i === I.selected); });
    if (!isOpen()) return;
    // (what was chosen may be gone: used up, dropped, moved by the game)
    if (sel?.i >= 0 && !I.slots[sel.i]) sel = null;
    if (sel?.wear && !I.equip[sel.wear]) sel = null;
    if (sel?.arms && !game.carry?.held) sel = null;
    if (confirm && (confirm.wear ? !I.equip[confirm.wear] : !I.slots[confirm.i])) confirm = null;
    if (sel?.n >= 0 && !N.arr()?.[sel.n]) sel = null;
    if (sel?.load >= 0 && !N.loadList()[sel.load]) sel = null;
    paintLoad();
    paintWear();
    paintHands();
    paintHot($('inv-body'), 'body');
    paintHot($('inv-pockets'), 'pockets');
    paintCaps();
    paintBag();
    paintNear();
    paintPhoneTabs();
    paintFooter();
    const sk = JSON.stringify(sel);
    if (sk !== qtyFor) { qtyFor = sk; qty = null; if (phone()) $('inv-info').scrollTop = 0; }   // (another thing chosen: all of it again)
    card();
    markPlacing();
    lookNow();
  }

  // ---------- open and closed ----------
  let ticker = 0, wasOpen = false;
  // (only when it opens or closes: the classes it changes itself are mutations too)
  new MutationObserver(() => {
    const on = isOpen();
    document.body.classList.toggle('inv-open', on);   // (each time: opened and shut in one go, open() added it and nothing changed)
    if (on === wasOpen && (on || !ticker)) return;
    wasOpen = on;
    if (on) return;
    clearInterval(ticker); ticker = 0;
    drag = null; press = null; ghost.hidden = true;
    if (win.classList.contains('dragging')) win.classList.remove('dragging');
    clearTimeout(qTimer); qHeld = false;
    $('inv-all').classList.remove('open');
    if (N.on) { N.close(); if (ptab === 'near') ptab = 'on'; }   // (the window shut: the container too)
  }).observe(win, { attributes: true, attributeFilter: ['class'] });
  nameKeys();
  // (the controller's X: the quick move, called straight: gamepad.js)
  game.invPad = { quick: () => { if (isOpen() && front() && !hiddenNow()) quick(); } };

  let nearTick = 0, nearSig = '';
  return {
    refresh,
    // A container opened with E (game.onChest, ui/menus.js): its part of the window (the window itself is opened there)
    near(src, tile, onChange, opts) {
      N.open(src, tile, onChange, opts);
      if (sel?.n >= 0 || sel?.load >= 0) sel = null;
      refusal = null; confirm = null; nearKey = ''; nearSig = N.sig();
      if (phone()) { ptab = 'near'; carry.scrollTop = 0; }
      $('inv-nparts').scrollTop = 0;
      if (!N.arr()) { N.close(); return false; }
      refresh();
      return true;
    },
    nearOn: () => N.on,
    closeNear,
    nearby: N,
    // Each frame (ui/menus.js onFrame): gone or left behind, its part closes; changed by another, drawn again
    frame() {
      if (!N.on) return;
      if (!isOpen() || N.away()) { closeNear(); return; }
      if (++nearTick % 6) return;
      const s = N.sig();
      if (s !== nearSig) { nearSig = s; refresh(); }
    },
    open() {
      listenKeys();
      sel = null; refusal = null; confirm = null; tab = 'all'; ptab = 'on'; qty = null;
      $('inv-grid').scrollTop = 0; carry.scrollTop = 0;
      $('inv-wear').classList.remove('clothes');
      document.body.classList.add('inv-open');
      forget();
      refresh();
      requestAnimationFrame(() => { sizeFigure(); lookNow(); wake(1500); });
      clearInterval(ticker);
      ticker = setInterval(() => { if (isOpen()) { factsMemo = null; refresh(); } }, 2000);   // (the lamp's oil, the food's days, the battery)
    },
  };
}
