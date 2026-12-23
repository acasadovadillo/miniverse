// Barra rápida (las 9 primeras casillas: manos y bolsillos) y la pantalla del inventario: el personaje en 3D
// con lo que lleva puesto, rodeado de los huecos del cuerpo (ropa y mochila), y las casillas, con arrastrar y
// soltar. Sin mochila, sus 27 casillas están cerradas.
import { ITEMS, WEAR_SLOTS, wearSlotLabel, restoreText, clothesText, LEGACY_ITEMS } from '../items.js';
import { DYES } from '../looks.js';
import { tearStage } from '../clothing.js';
import { SLOTS, HOTBAR, extraOf } from '../inventory.js';
import { itemIconUrl } from '../art/items.js';
import { CharacterPreview } from '../three/preview.js';
import { initPackList, toList, foulTag } from './packlist.js';
import { stackKg, stackL, catOf, bagOK, onBody } from '../carry-items.js';
import { foodDef } from '../catch.js';
import { catchMark, catchText } from './catchmark.js';
import { t, noun } from '../i18n.js';
import { slotKey, onKeysChange } from '../keymap.js';
import { wearWord } from '../worntool.js';
import { batBar } from './phone.js';   // (the phone's battery on its slot)

const $ = id => document.getElementById(id);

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
// Lo gastada que está una herramienta o una armadura: una barrita abajo, de verde a rojo (solo si ya se ha usado)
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

export function initInventoryUI(game, { onClose, onCraft }) {
  // ---------- Barra rápida ----------
  const bar = $('hotbar-slots'), hb = [];
  for (let i = 0; i < HOTBAR; i++) {
    const el = slotEl(i, 'slot');
    el.insertAdjacentHTML('beforeend', '<i></i>');
    el.addEventListener('pointerdown', e => { e.preventDefault(); game.inv.select(i); });
    bar.append(el);
    hb.push(el);
  }
  const nameKeys = () => hb.forEach((el, i) => { el.querySelector(':scope > i').textContent = slotKey(i + 1); });   // (its key, as the player has it)
  nameKeys();
  onKeysChange(nameKeys);

  // ---------- Casillas ----------
  const grid = $('inv-grid'), quick = $('inv-quick'), cells = [];
  for (let i = 0; i < SLOTS; i++) {
    const el = slotEl(i, 'slot');
    (i < HOTBAR ? quick : grid).append(el);
    cells[i] = el;
  }
  // ---------- Lo que se lleva puesto ----------
  // Los huecos a los dos lados del personaje, más o menos a la altura de lo que visten: a la izquierda la
  // ropa de fuera, de la cabeza a los pies; a la derecha la mochila y lo de debajo (ropa interior y calcetines).
  // Vacíos, muestran en gris una prenda de ejemplo y su nombre.
  // (the coats' slot, outer, goes after encima: Plan E §3.1. The labels are read again on each refresh: wearSlotLabel)
  const wears = {}, LABEL = Object.fromEntries(WEAR_SLOTS.map(([k]) => [k, wearSlotLabel(k)]));
  const SIDES = { 'inv-wear-l': ['cabeza', 'cuello', 'torso', 'encima', 'outer', 'piernas', 'pies', 'manos'], 'inv-wear-r': ['pelo', 'espalda', 'quiver', 'pouch', 'interiorArriba', 'interiorAbajo', 'calcetines', 'costume'] };
  const SAMPLE = { costume: 'costume_ghost', manos: 'gloves', cabeza: 'sombrero', cuello: 'scarf', torso: 'camisa', encima: 'chaleco', outer: 'wool_coat', piernas: 'pantalon', pies: 'botas', interiorArriba: 'camiseta_interior', interiorAbajo: 'calzoncillos', calcetines: 'calcetines', espalda: 'mochila', quiver: 'leather_quiver', pouch: 'belt_pouch', pelo: 'lazo' };
  for (const [col, slots] of Object.entries(SIDES)) for (const slot of slots) {
    if (ITEMS[SAMPLE[slot]]?.hung && ITEMS[SAMPLE[slot]].hide) continue;   // (with ?cuero=0 they do nothing: no slot)
    const el = slotEl(-1, 'slot wear');
    el.dataset.wear = slot;
    el.insertAdjacentHTML('beforeend', `<img class="ph" alt="" draggable="false" src="${itemIconUrl(SAMPLE[slot])}"><i>${LABEL[slot]}</i>`);
    el.addEventListener('pointerdown', e => { e.preventDefault(); picked = game.inv.equip[slot] ? { wear: slot } : null; refresh(); });
    $(col).append(el);
    wears[slot] = el;
  }
  // El personaje en 3D, girando despacio (o arrastrándolo)
  const me = new CharacterPreview($('inv-me'));
  // (as tall as the six slots of the left column: 6 × 48 px with 4 px gaps)
  if (matchMedia('(max-width: 520px)').matches) me.resize(176, 264); else me.resize(168, 308);
  me.walk = false;
  me.lateBody = true;   // (put the MakeHuman body on here if the world has not made this look's shape yet: the stage stayed empty, as in the shop's fitting)
  game.invPreview = me;   // (for the tests)
  let meLook = null, meKit = null, meAngle = 0.3, meDrag = null;
  $('inv-me').addEventListener('pointerdown', e => { meDrag = e.clientX; $('inv-me').setPointerCapture(e.pointerId); });
  $('inv-me').addEventListener('pointermove', e => { if (meDrag === null) return; meAngle += (e.clientX - meDrag) * 0.012; meDrag = e.clientX; });
  for (const ev of ['pointerup', 'pointercancel']) $('inv-me').addEventListener(ev, () => { meDrag = null; });
  let last = 0;
  (function spin(t) {
    if ($('s-inv').classList.contains('show')) {
      const look = game.appearance(), kit = game.kitIds();
      if (look && look !== meLook) { meLook = look; me.setLook(look); }
      if (kit !== meKit) { meKit = kit; me.setKit(kit); }   // (the tools carried, on the body: see kit.js)
      if (meDrag === null) meAngle += Math.min(0.05, (t - last) / 1000 || 0) * 0.35;
      me.setAngle(meAngle);
      me.render(t);
    }
    last = t;
    requestAnimationFrame(spin);
  })(0);

  let picked = null;   // casilla elegida (número) o hueco del cuerpo ({ wear }) para ver sus detalles

  // ---------- Todos los objetos (modo admin) ----------
  // Tocar uno da un montón entero; si no cabe, va a la casilla de la mano. El buscador filtra por el nombre
  // (sin tildes ni mayúsculas) y Enter coge el primero que quede
  const all = $('inv-all-grid'), found = [];
  const plain = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const give = id => {
    const inv = game.inv, n = ITEMS[id].stack;
    // (the weight inventory: only what fits, by litres and kg, or the hands; nothing fits, it says why. The slots: in hand)
    if (inv.add(id, n) === n) {
      if (inv.weight) { say(t(!bagOK(id) ? 'carry.hands_full' : inv.equip.espalda ? 'carry.no_room_bag' : 'carry.no_room_pockets', { item: noun('item', id) })); return; }
      inv.slots[inv.selected] = { id, n, ...(ITEMS[id].wear && { color: ITEMS[id].dye }) }; inv.changed();
    }
    picked = inv.slots.findIndex(s => s?.id === id);
    refresh();
  };
  // (cada icono se dibuja cuando asoma en la lista: hacerlos todos al arrancar, con los de modelo 3D esperando a la
  // gráfica uno a uno, retrasaba la entrada al juego decenas de segundos)
  const lazy = new IntersectionObserver(seen => {
    for (const e of seen) if (e.isIntersecting) { lazy.unobserve(e.target); paint(e.target, { id: e.target.dataset.id, n: 1 }); }
  }, { root: all, rootMargin: '96px 0px' });
  for (const id of Object.keys(ITEMS)) {
    if (LEGACY_ITEMS[id] || ITEMS[id].hide) continue;   // (lo que se construye con B no es un objeto de la mochila; ni la pala con tierra)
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

  const say = text => { $('inv-desc').textContent = text; };
  // (the weight inventory: the backpack is a list, packlist.js, made the first time a game has the weight inventory; its
  // slots past the hotbar are not drawn here)
  let pack = null;
  const packUI = { pick: i => { picked = i; refresh(); }, picked: () => picked, wear: i => { picked = i; wearPicked(); }, drop: (i, n) => drop(i, n), say };
  function refresh() {
    const inv = game.inv;
    hb.forEach((el, i) => { paint(el, inv.slots[i]); el.classList.toggle('sel', i === inv.selected); });
    if (!$('s-inv').classList.contains('show')) return;
    if (inv.weight && !pack) pack = initPackList(game, packUI);
    pack?.show(!!inv.weight);
    if (pack && inv.weight) { cells.forEach((el, i) => { if (i < HOTBAR) { paint(el, inv.slots[i]); el.classList.toggle('sel', i === picked); } }); pack.refresh(); }
    else cells.forEach((el, i) => { paint(el, inv.slots[i]); el.classList.toggle('sel', i === picked); el.classList.toggle('locked', !inv.usable(i)); });
    for (const [slot, el] of Object.entries(wears)) {
      const it = inv.equip[slot], label = wearSlotLabel(slot), tag = el.querySelector('i');
      if (label !== LABEL[slot]) { LABEL[slot] = label; tag.textContent = label; }   // (the language may have changed)
      paint(el, it && { ...it, n: 1 });
      if (!it) el.title = label;
      el.classList.toggle('on', !!it);
      el.classList.toggle('sel', picked?.wear === slot);
    }
    $('inv-grid').parentElement.classList.toggle('locked', inv.cap <= HOTBAR);
    const worn = picked?.wear, s = worn ? inv.equip[worn] && { ...inv.equip[worn], n: 1 } : picked !== null && inv.slots[picked], def = s && ITEMS[s.id];
    $('inv-info').classList.toggle('empty', !s);
    // (lo apartado de una versión más nueva del juego no se ve: se dice que está, para que nadie crea que lo ha perdido)
    // (y lo que sí se conoce pero no cupo al cargar: espera aparte y vuelve a la mochila al guardar, si hay sitio)
    const newer = inv.kept.filter(e => !ITEMS[e.s.id]).length, kept = newer + Object.keys(inv.keptEquip).length, wait = inv.kept.length - newer;
    if (!s) { $('inv-name').textContent = t('gui.inventory.pick_title'); say([t(inv.weight ? 'gui.inventory.pick_help_list' : 'gui.inventory.pick_help'), kept && t('gui.inventory.kept_newer', { n: kept }), wait && t('gui.inventory.kept_waiting', { n: wait })].filter(Boolean).join(' ')); return; }
    $('inv-icon').src = itemIconUrl(s.id, s.color);
    $('inv-name').textContent = worn ? t('gui.inventory.item_worn', { item: def.name }) : def.name + (s.n > 1 ? ` ×${s.n}` : '');
    const restores = restoreText(foodDef(s)), clothes = clothesText(def, s) || catchText(s), all = stackKg(s);
    // (the weight inventory: its category, what one weighs and takes, and where it goes)
    const L = stackL(s), each = s.n || 1, r1 = v => (v >= 1 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
    const spec = inv.weight ? ` ${t('gui.inventory.spec', { cat: t('item.cat.' + catOf(s.id)), kg: r1(all / each), L: r1(L / each), totalKg: Math.round(all * 10) / 10, totalL: r1(L), n: each })} ${t(!bagOK(s.id) ? 'gui.inventory.goes_hands' : onBody(s.id) ? 'gui.inventory.goes_body' : 'gui.inventory.goes_bag')}` : '';
    const dirty = foulTag(s);   // (a canteen of unboiled water: said, needs.js)
    say(def.desc + (dirty ? ` ${t('needs.canteen.dirty').replace(/^./, c => c.toUpperCase())}.` : '') + (wearWord(s) ? ` ${t('toolworn.state', { word: wearWord(s) })}` : '') + (restores ? ` ${restores}` : '') + (clothes ? ` ${clothes}.` : '') + spec);
    $('inv-wearbtn').hidden = !def.wear;
    // Teñir: las prendas (puestas o en la mochila) se cambian de color tocando uno
    $('inv-dyes').hidden = !def.wear || !!def.noDye;   // (la armadura no se tiñe)
    if (def.wear) {
      const box = $('inv-dyes');
      if (!box.children.length) {
        box.innerHTML = '<span></span>';
        for (const c of DYES) { const b = document.createElement('button'); b.type = 'button'; b.style.background = c; b.dataset.c = c; b.onclick = () => dye(c); box.append(b); }
      }
      box.firstChild.textContent = t('gui.inventory.dye');   // (each time: the language may have changed)
      for (const b of box.querySelectorAll('button')) { b.classList.toggle('on', b.dataset.c === s.color); b.title = t('gui.inventory.dye_title'); }
    }
    $('inv-wearbtn').textContent = t(worn ? 'gui.inventory.take_off' : 'gui.inventory.put_on');
    $('inv-eat').hidden = !(def.food || def.med) || !!worn;
    $('inv-eat').textContent = t(def.med ? 'gui.inventory.take' : 'gui.inventory.eat');   // (a medicine is taken: medicine.js)
    $('inv-drop1').hidden = s.n < 2 || !!worn;
    $('inv-drop').hidden = !!worn;
  }

  // Teñir lo elegido (en su casilla o puesto)
  function dye(c) {
    const inv = game.inv, it = picked?.wear ? inv.equip[picked.wear] : typeof picked === 'number' ? inv.slots[picked] : null;
    if (!it || !ITEMS[it.id].wear) return;
    it.color = c;
    inv.changed();
    refresh();
  }

  // Ponerse o quitarse lo elegido
  function wearPicked() {
    const inv = game.inv;
    if (picked?.wear) {
      let why = inv.unwear(picked.wear);
      // (la mochila llena no se guarda: se deja en el suelo, delante, con todo dentro)
      if (why && picked.wear === 'espalda') { why = game.dropBackpack(); if (!why) { picked = null; say(t('gui.inventory.bag_left')); refresh(); return; } }
      if (why) { say(why); return; }
      picked = null;
    } else if (picked !== null && inv.wear(picked)) picked = null;
    refresh();
  }
  $('inv-wearbtn').onclick = wearPicked;
  $('inv-eat').onclick = () => { if (typeof picked === 'number') game.gather.eat(picked); };
  const drop = (i, n) => {
    const s = game.inv.slots[i];
    if (s && game.gather.throwOut(s.id, Math.min(n, s.n), extraOf(s))) game.inv.take(i, n, true);
    else if (s) say(t('gui.inventory.no_drop_inside'));
  };
  $('inv-drop1').onclick = () => { if (typeof picked === 'number') drop(picked, 1); };
  $('inv-drop').onclick = () => { if (typeof picked === 'number') drop(picked, Infinity); };
  // Eliminar (modo admin): lo elegido desaparece entero, sin tirarlo al suelo (la mochila puesta, solo vacía)
  $('inv-del').onclick = () => {
    const inv = game.inv, worn = picked?.wear, s = worn ? inv.equip[worn] : typeof picked === 'number' ? inv.slots[picked] : null;
    if (!game.admin || !s) return;
    if (worn === 'espalda' && inv.slots.slice(HOTBAR).some(Boolean)) { say(t('gui.inventory.empty_bag_delete')); return; }
    if (worn) { delete inv.equip[worn]; if (worn === 'espalda') inv.unbag(); } else inv.slots[picked] = null;
    inv.changed();
    picked = null;
    refresh();
    $('inv-name').textContent = t('gui.inventory.deleted', { item: ITEMS[s.id].name + (s.n > 1 ? ` ×${s.n}` : '') });
  };
  $('inv-close').onclick = () => onClose();
  $('inv-craft').onclick = () => onCraft();

  // Arrastrar y soltar (ratón y dedo): entre casillas, al cuerpo (ponérselo) o fuera (tirarlo)
  let drag = null;
  const ghost = $('inv-ghost');
  for (const el of cells) {
    el.addEventListener('pointerdown', e => {
      const i = +el.dataset.i;
      if (!game.inv.slots[i]) { picked = null; refresh(); return; }
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      drag = { i, x: e.clientX, y: e.clientY, moving: false };
    });
    el.addEventListener('pointermove', e => {
      if (!drag) return;
      if (!drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
        drag.moving = true;
        const s = game.inv.slots[drag.i];
        ghost.src = itemIconUrl(s.id, s.color);
        ghost.hidden = false;
        cells[drag.i].classList.add('lift');
        const w = ITEMS[s.id].wear;
        if (w) wears[w]?.classList.add('drop-ok');
      }
      if (drag.moving) { ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; }
    });
    el.addEventListener('pointerup', e => {
      if (!drag) return;
      const d = drag;
      drag = null;
      ghost.hidden = true;
      cells[d.i].classList.remove('lift');
      for (const w of Object.values(wears)) w.classList.remove('drop-ok');
      if (!d.moving) { picked = d.i; refresh(); return; }
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const to = under?.closest('#inv-grid .slot, #inv-quick .slot'), onBody = under?.closest('#inv-wear, #inv-me');
      if (pack && game.inv.weight && under?.closest('#pk-box') && toList(game.inv, d.i)) { picked = null; refresh(); }   // (a slot of the hotbar to the list)
      else if (to) { game.inv.move(d.i, +to.dataset.i); picked = +to.dataset.i; refresh(); }
      else if (onBody) { picked = d.i; if (ITEMS[game.inv.slots[d.i].id].wear) wearPicked(); else { refresh(); say(t('gui.inventory.not_wearable')); } }
      else if (!under?.closest('.inv-panel, .win, #hotbar')) drop(d.i, Infinity);   // (sobre otra ventana o la barra no se tira)
    });
    el.addEventListener('pointercancel', () => { drag = null; ghost.hidden = true; cells.forEach(c => c.classList.remove('lift')); });
  }

  return {
    refresh,
    open() { picked = null; pack?.toTop(); refresh(); },
  };
}
