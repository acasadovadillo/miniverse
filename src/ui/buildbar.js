// Build mode bar: categories (the house pieces and the furniture and stations), each thing with its cost, and the
// moving and removing tools.
import { STATIONS } from '../recipes.js';
import { PIECES } from '../pieces.js';
import { pieceSprite, BUILD_IDS, ALL_CATS, DEF, matText } from '../build.js';
import { BUILDABLE, PLANS } from '../buildables.js';
import { hitsOf, planned } from '../plans.js';
import { frameKind } from '../structure.js';
import { SHOPS } from '../economy.js';
import { WORKS_ON, footprintIcon, planCost, ROOM_ON, ROOM_MIN, ROOM_MAX } from '../houseplans.js';
import { t, has } from '../i18n.js';
import { pieceIcon } from '../art/build.js';
import { itemIcon } from '../art/items.js';
import { PAINT_ON, WALL_PAINTS, TRIMS, TRIM_IDS, PAINT_COST } from '../paint.js';

const $ = id => document.getElementById(id);

export function initBuildBar(game) {
  const b = game.build;
  let cat = ALL_CATS[0];
  let pinned = null;   // a tab opened to look at it without yet having anything of its own to choose (everything needs a plan): { cat, piece }
  const icons = {};
  const iconOf = id => (icons[id] ||= (BUILDABLE[id] ? itemIcon(id) : pieceIcon(pieceSprite(id))).toDataURL());
  const TOOLS = { ...(ROOM_ON ? { Room: 'room' } : {}), ...(PAINT_ON ? { Paint: 'paint' } : {}), Mover: 'mover', Quitar: 'quitar', ...(WORKS_ON ? { Copiar: 'copiar' } : {}) };
  const PLANS_TAB = 'Planos', catKey = c => 'build.cat.' + (c === 'Cocina y baño' ? 'Kitchen' : c);   // (a tab's name in the language files)
  const plansIcons = new Map();
  const plansIcon = q => { const k = q.ref + '|' + q.name + '|' + planCost(q.bp).n; if (!plansIcons.has(k)) plansIcons.set(k, footprintIcon(q.bp).toDataURL()); return plansIcons.get(k); };
  // Where the plan of what needs one is bought (the first shop that sells it)
  const planAt = id => Object.values(SHOPS).find(s => s.title && s.stock.some(e => e.plan === id))?.title.split(' de ').pop();   // (a shop with a name: the hamlets' and the pedlar's have none)

  function render() {
    const tool = b.erase ? 'Quitar' : b.move ? 'Mover' : b.tool === 'copy' ? 'Copiar' : b.tool === 'room' ? 'Room' : b.tool === 'paint' ? 'Paint' : null;
    if (b.tool === 'stamp') { pinned = null; cat = PLANS_TAB; }
    if (pinned && (tool || b.piece !== pinned.piece)) pinned = null;
    if (pinned) cat = pinned.cat;
    else if (!tool && !b.tool && DEF(b.piece).cat !== cat) cat = DEF(b.piece).cat;
    const shown = c => BUILD_IDS.filter(id => DEF(id).cat === c && b.available(id));
    const locked = c => BUILD_IDS.filter(id => DEF(id).cat === c && PLANS.has(id) && !b.available(id));
    $('bb-cats').textContent = '';
    for (const c of [...ALL_CATS, ...(WORKS_ON ? [PLANS_TAB] : []), ...(ROOM_ON ? ['Room'] : []), ...(PAINT_ON ? ['Paint'] : []), 'Mover', 'Quitar', ...(WORKS_ON ? ['Copiar'] : [])]) {
      if (c !== PLANS_TAB && !TOOLS[c] && !shown(c).length && !locked(c).length) continue;   // (a category of which nothing is known yet does not show, unless its things need a plan)
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = has(catKey(c)) ? t(catKey(c)) : c;
      btn.className = (TOOLS[c] ? tool === c : !tool && c === cat) ? 'on' : '';
      if (c === PLANS_TAB) btn.className = b.tool === 'stamp' || (!tool && cat === PLANS_TAB) ? 'on' : '';
      btn.onclick = () => { if (c === PLANS_TAB) { const first = game.houseplans.list()[0]; if (first) b.select(first.ref); else { if (tool) b.select(b.piece); pinned = { cat: c, piece: b.piece }; render(); } } else if (TOOLS[c]) b.select(TOOLS[c]); else if (shown(c).length) { pinned = null; cat = c; b.select(shown(c)[0]); } else { if (tool) b.select(b.piece); pinned = { cat: c, piece: b.piece }; render(); } };
      $('bb-cats').append(btn);
    }
    const box = $('bb-pieces');
    box.textContent = '';
    if (tool === 'Room') { roomTab(box, shown); return; }
    if (tool === 'Paint') { paintTab(box); return; }
    if (tool) {
      box.innerHTML = `<div class="bb-note">${tool === 'Copiar' ? t('build.bar.copy', { n: game.houseplans.mine.length, max: 6 }) : tool === 'Quitar' ? t('build.bar.remove') : b.carry ? t('build.bar.carrying', { item: DEF(b.carry.id) }) : t('build.bar.move')}</div>`;
      return;
    }
    if (cat === PLANS_TAB) { plansTab(box); return; }
    if (game.plans?.active && game.plans.slot() < 0 && shown(cat).some(planned)) box.innerHTML = `<div class="bb-note">${t('build.bar.no_hammer')}</div>`;
    for (const id of shown(cat)) {
      const p = DEF(id);
      const btn = document.createElement('button'), near = b.stationFor(id), draw = !!game.plans?.active && planned(id), ok = draw || (b.affordable(id) && near);   // (drawing costs nothing: what it takes is for the hammer)
      btn.type = 'button';
      btn.className = 'bb-piece' + (id === b.piece ? ' on' : '') + (ok ? '' : ' poor');
      btn.title = p.name;
      btn.innerHTML = `<img alt="" src="${iconOf(id)}"><span>${p.name}</span><small>${game.admin ? t('build.bar.free') : matText(p.cost) + (draw ? ` · ${t('build.cost.swings', { n: hitsOf(id) })}` : '') + (near ? '' : ` · ${t('build.bar.lacks', { station: STATIONS[p.needs] })}`)}</small>`;
      btn.onclick = () => b.select(id);
      box.append(btn);
    }
    // What on this tab still needs its plan: it is seen, in grey, with the shop where it is bought
    for (const id of locked(cat)) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'bb-piece poor'; btn.disabled = true; btn.title = DEF(id).name;
      btn.innerHTML = `<img alt="" src="${iconOf(id)}"><span>${DEF(id).name}</span><small>${t('build.bar.plan', { shop: planAt(id) || t('build.bar.a_shop') })}</small>`;
      box.append(btn);
    }
  }
  // The Room tool: what it does, and a row each for its floor, its walls and its roof (the pieces you have of that layer; a
  // click on one makes it the room's without leaving the tool)
  function roomTab(box, shown) {
    box.innerHTML = `<div class="bb-note" style="flex:none;white-space:nowrap">${t('build.bar.room', { min: ROOM_MIN, max: ROOM_MAX })}</div>`;
    const all = ALL_CATS.flatMap(shown).filter(id => PIECES[id] && planned(id) || (game.admin && PIECES[id]));
    const rows = [['floor', id => PIECES[id].layer === 'floor'], ['placed', id => PIECES[id].layer === 'placed' && PIECES[id].kind === 'wall' && !frameKind(id)], ['roof', id => PIECES[id].layer === 'roof' && id !== 'upper_floor']];
    for (const [L, ok] of rows) for (const id of all.filter(ok)) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'bb-piece' + (b.mats[L] === id ? ' on' : ''); btn.title = PIECES[id].name;
      btn.innerHTML = `<img alt="" src="${iconOf(id)}"><span>${PIECES[id].name}</span><small>${t('build.bar.room_' + L)}</small>`;
      btn.onclick = () => { b.mats[L] = id; game.houseplans.roomMemo.key = ''; render(); };
      box.append(btn);
    }
  }
  // The Paint tool (src/paint.js): what it does and costs, a row of wall colours and a row of trim colours (doors and
  // shutters) with the bare one at its end. Each a button with its colour in a square and its name; a click or a tap
  // chooses it (nothing on hover: mobile)
  function paintTab(box) {
    const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
    box.innerHTML = `<div class="bb-note" style="flex:none;white-space:nowrap">${game.admin ? t('build.bar.paint_free') : t('build.bar.paint', { cost: matText(PAINT_COST) })}</div>`;
    const rows = document.createElement('div');
    rows.style.cssText = 'flex:none;display:flex;flex-direction:column;gap:4px';
    const row = () => { const r = document.createElement('div'); r.style.cssText = 'display:flex;gap:5px'; rows.append(r); return r; };
    const swatch = (r, ref, bg, label) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'bb-piece' + (b.tool === 'paint' && b.brush?.ref === ref ? ' on' : ''); btn.title = label;
      btn.style.cssText = 'grid-template-columns:22px auto;padding:2px 8px 2px 2px';
      const sq = document.createElement('i');
      sq.style.cssText = `display:block;width:22px;height:22px;border-radius:3px;border:1px solid rgba(0,0,0,.45);background:${bg}`;
      const name = document.createElement('span');
      name.textContent = label;
      btn.append(sq, name);
      btn.onclick = () => b.select(ref);
      r.append(btn);
    };
    const walls = row(), trims = row();
    for (const [id, hex] of Object.entries(WALL_PAINTS)) swatch(walls, `paint:wall:${id}`, hex, cap(t('paint.wall.' + id)));
    TRIM_IDS.forEach((id, i) => swatch(trims, `paint:trim:${i}`, TRIMS[id], cap(t('paint.trim.' + id))));
    swatch(trims, 'paint:none', 'repeating-linear-gradient(45deg,#d4d1c8 0 4px,#9a968c 4px 8px)', t('build.bar.paint_none'));
    box.append(rows);
  }
  // The house plans you have: their footprint, name and pieces; yours, with a pencil and a cross
  function plansTab(box) {
    const list = game.houseplans.list();
    if (!list.length) { box.innerHTML = `<div class="bb-note">${t('build.bar.plans_none')}</div>`; return; }
    for (const q of list) {
      const btn = document.createElement('button'), c = planCost(q.bp);
      btn.type = 'button'; btn.className = 'bb-piece bb-plan' + (b.stampRef === q.ref ? ' on' : ''); btn.title = q.name;
      btn.innerHTML = `<img alt="" src="${plansIcon(q)}"><span>${escape(q.name)}</span><small>${t('build.bar.plan_size', { n: c.n, w: q.bp.w, h: q.bp.h })}</small>`;
      btn.onclick = () => b.select(q.ref);
      if (q.mine) {
        const edit = document.createElement('i'), del = document.createElement('i');
        edit.className = 'bb-plan-act'; edit.textContent = '\u270e'; edit.title = t('build.bar.rename');
        del.className = 'bb-plan-act del'; del.textContent = '\u00d7'; del.title = t('build.bar.delete');
        edit.onclick = e => { e.stopPropagation(); game.houseplans.rename(q.i); };
        del.onclick = e => { e.stopPropagation(); game.houseplans.remove(q.i); };
        btn.append(edit, del);
      }
      box.append(btn);
    }
    box.insertAdjacentHTML('beforeend', `<div class="bb-note">${t('build.bar.plans_turn')}</div>`);
  }
  const escape = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  b.onChange = render;
  const prev = game.onInventory;
  game.onInventory = () => { prev?.(); if (b.on) render(); };
  $('bb-close').onclick = () => b.toggle(false);
  render();
  return { render };
}
