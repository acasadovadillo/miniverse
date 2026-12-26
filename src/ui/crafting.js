// Crafting screen: tabs per station, recipes (the locked ones show as "???") and detail with ingredients.
// Some stations also have their panel: at the anvil, repairing and joining; at the furnace, the still and the
// waterwheel, what they have inside (machines.js).
import { ITEMS, restoreText, clothesText, conditionText, itemNoun, UNKNOWN_NAME } from '../items.js';
import { RECIPES, STATIONS, lockedHint } from '../recipes.js';
import { itemIconUrl } from '../art/items.js';
import { t } from '../i18n.js';
import { canClean, canSalt, cleaned, saltFor, unitG } from '../catch.js';
import { catchMark, kgOf } from './catchmark.js';
import { MACHINES, machineAt, settle, fits } from '../machines.js';

const $ = id => document.getElementById(id);
const TAB_ICON = { mano: null, banco: 'banco', cantero: 'cantero', horno: 'horno', yunque: 'yunque', telar: 'telar', cocina: 'cocina', quesera: 'quesera', alambique: 'alambique', noria: 'noria', bread_oven: 'pan', windmill: 'windmill' };

export function initCraftingUI(game, { onClose, onBag }) {
  const cr = () => game.craft;
  let tab = 'mano', picked = null, notice = '', noticeTimer = 0;
  game.craft.onNotice = text => {
    notice = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice = ''; refresh(); }, 2500);
    refresh();
  };

  // Tabs
  const tabs = {};
  for (const st of Object.keys(STATIONS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'cf-tab';
    b.innerHTML = (TAB_ICON[st] ? `<img alt="" src="${itemIconUrl(TAB_ICON[st])}">` : '<span class="hand">✋</span>') + `<span>${STATIONS[st].name}</span>`;
    b.onclick = () => { tab = st; picked = null; picking = null; refresh(); };
    $('cf-tabs').append(b);
    tabs[st] = b;
  }

  // Of a group (grilled fish), the one of the list: the one picked, else one that can be made now, else a known one
  const faceOf = group => {
    const c = cr(), all = RECIPES.filter(r => r.group === group), known = all.filter(r => c.known.has(r.id));
    return picked?.group === group ? picked : known.find(r => c.times(r) > 0) || known[0] || all[0];
  };
  function refresh() {
    if (!$('s-craft').classList.contains('show')) return;
    const c = cr(), near = c.stationsNear();
    for (const [st, b] of Object.entries(tabs)) {
      b.classList.toggle('on', st === tab);
      b.classList.toggle('far', !near[st]);
      b.classList.toggle('new', RECIPES.some(r => r.station === st && !r.build && c.fresh.has(r.id)));
    }
    // List of the tab's recipes: first the known ones (of the rugs, the 1×1 one: the size is chosen later)
    const faces = {}, list = RECIPES.filter(r => r.station === tab && !r.variant && !r.build && (!r.group || r === (faces[r.group] ||= faceOf(r.group)))).sort((a, b) => c.known.has(b.id) - c.known.has(a.id));
    if (!picked || picked.station !== tab) picked = list.find(r => c.known.has(r.id)) || list[0];
    const box = $('cf-list');
    box.textContent = '';
    for (const r of list) {
      const el = document.createElement('button'), known = c.known.has(r.id);
      el.type = 'button';
      el.className = 'slot cf-r' + (known ? '' : ' locked') + (r === picked || picked?.variant === r.id ? ' sel' : '') + (known && !c.problem(r) ? ' ok' : '') + (c.fresh.has(r.id) ? ' new' : '');
      el.innerHTML = `<img alt="" src="${itemIconUrl(r.out)}">` + (r.n > 1 ? `<b>${r.n}</b>` : '') + (known ? '' : '<i class="q">?</i>');
      el.title = known ? ITEMS[r.out].plain || ITEMS[r.out].name : '???';
      el.onclick = () => { picked = r; c.fresh.delete(r.id); refresh(); };
      box.append(el);
    }
    showRecipe(picked, near);
    extraPanel(near);
    // If there is a station of this tab nearby, it can be picked up
    const st = near[tab];
    $('cf-pick').hidden = !st || st === true || !!st.fixed || !game.build?.on;   // (those of the village workshop are not picked up; the others, only in build mode: B › Remove)
    if (st && st !== true) $('cf-pick').textContent = t('gui.crafting.pick_station', { item: { name: ITEMS[tab].name } });
    $('cf-where').textContent = tab === 'mano' ? t('craft.anywhere') : near[tab] ? t('craft.near', { station: STATIONS[tab].name.toLowerCase() }) : t('craft.need_near', { station: STATIONS[tab].name.toLowerCase() });
  }

  // ---------- The station's panel ----------
  let picking = null;   // (furnace, still or waterwheel) the slot for which one is choosing what to put in
  function extraPanel(near) {
    const box = $('cf-repair'), c = cr(), st = near[tab];
    box.textContent = '';
    const head = text => { const e = document.createElement('h3'); e.textContent = text; box.append(e); };
    const note = text => { const e = document.createElement('p'); e.className = 'cf-hint'; e.textContent = text; box.append(e); };
    const row = (id, label, sub, run, off, color) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'cf-fix';
      b.innerHTML = `<img alt="" src="${itemIconUrl(id, color)}"><span></span><b></b>`;
      b.querySelector('span').textContent = label; b.querySelector('b').textContent = sub;
      b.disabled = !!off;
      b.onclick = () => { const why = run(); if (why) c.onNotice?.(why); refresh(); };
      box.append(b);
      return b;
    };
    if (tab === 'yunque') {
      // Repairing (one material at a time: it gives back a quarter of what it withstands) and joining two equal ones
      const worn = c.repairable(), pairs = c.combinable();
      if (worn.length) head(t('craft.repair', { n: game.xp.level }));
      for (const r of worn) row(r.it.id, `${ITEMS[r.it.id].name} (${r.it.dur}/${ITEMS[r.it.id].dur})`, t('craft.one_have', { item: itemNoun(r.mat), n: String(game.inv.count(r.mat)) }), () => c.repair(r), !near.yunque);
      if (pairs.length) head(t('craft.join'));
      for (const p of pairs) row(p.it.id, `2 × ${ITEMS[p.it.id].name} → ${p.it.dur}/${ITEMS[p.it.id].dur}`, t('craft.levels', { n: p.cost }), () => c.merge(p), !near.yunque);
    } else if (tab === 'telar') {
      // Mend the torn clothes (Plan E §3.2): one cloth, wool or leather each, back as new; no experience, unlike the anvil
      const torn = c.mendable();
      if (torn.length) head(t('craft.mend.title'));
      for (const r of torn) {
        const have = c.have(r.mat), pct = Math.round(100 - (r.it.tear || 0)), cond = conditionText(r.it);
        row(r.it.id, t('craft.mend', { item: itemNoun(r.it.id) }), `${cond ? `${cond} · ` : ''}${pct} % · ${t('craft.mend.cost', { mat: itemNoun(r.mat), n: have })}`, () => c.mend(r), !near.telar || (have < 1 && !game.inv.infinite), r.it.color);
      }
    } else if (tab === 'cocina') {
      // Clean the big fish into fillets and bait, or salt any of them (Plan R1-3: freshness.js), one at a time of each stack
      const F = game.freshness, all = F?.stacks() || [], salt = all.length ? c.have('salt') : 0, inf = game.inv.infinite;
      // (the canteens and jugs of still water: boiled on the range, as E there does; one of clean water, it says so. needs.js)
      const N = game.needs, wet = N?.toBoil?.() || [], clean = !wet.length && N?.cleanNote?.();
      if (wet.length || clean) head(t('kitchen.water'));
      for (const s of wet) row(s.id, t('needs.canteen.boil', { item: itemNoun(s.id) }), t('kitchen.water.sips', { n: s.sips }), () => N.boil(s), !near.cocina);
      if (clean) note(clean.text);
      if (all.length) head(t('kitchen.title'));
      for (const e of all) {
        const s = e.s, v = { item: itemNoun(s.id), kg: kgOf(unitG(s)) }, where = e.c ? ` · ${t('kitchen.in_chest')}` : s.n > 1 ? ` · ×${s.n}` : '';
        const add = (label, sub, kind, off) => catchMark(row(s.id, label, sub, () => F.work(kind, e), !near.cocina || off), s);
        if (canClean(s)) { const [f, b] = cleaned(s, 0); add(t('kitchen.clean', v), t('kitchen.clean.gives', { n: f[1], m: b[1] }) + where, 'clean', false); }
        if (canSalt(s)) { const need = saltFor(unitG(s)); add(t('kitchen.salt', v), t('kitchen.salt.cost', { n: need, have: salt }) + where, 'salt', !inf && salt < need); }
      }
    } else if (MACHINES[tab] && st && st !== true) machinePanel(box, st.tile, head, note);
    else if (tab === 'banco') {
      // The maps you carry: copying them (with a blank map) or enlarging them to double (with cloth)
      const maps = game.maps.carried();
      if (maps.length) head(t('craft.maps'));
      for (const { i, m } of maps) {
        row('mapa', t('craft.map_copy', { size: game.maps.label(m) }), t('craft.one_have', { item: itemNoun('mapa_vacio'), n: String(game.inv.count('mapa_vacio')) }), () => game.maps.copy(i), !near.banco);
        if (m.s < 2) row('mapa', t('craft.map_bigger', { size: game.maps.label({ s: m.s + 1 }) }), t('craft.four_have', { item: itemNoun('tela'), n: String(game.inv.count('tela')) }), () => game.maps.enlarge(i), !near.banco);
      }
    }
    box.hidden = !box.childElementCount;
  }
  // The furnace, the still or the waterwheel: their slots (what is inside; on pressing, it is taken out or what to put in is
  // chosen), the fire, what it has done so far and what is done
  function machinePanel(box, tile, head, note) {
    const def = MACHINES[tab], kind = tab, M = game.machines;
    const m = settle(structuredClone(machineAt(game.world, tile) || { burn: 0, max: 0, prog: 0, t: Date.now() }), def);   // (to see it: what it has done by now)
    head(def.title);
    const wrap = document.createElement('div');
    wrap.className = 'mc';
    const slotBtn = (slot, label, it) => {
      const cell = document.createElement('div'), b = document.createElement('button'), s = document.createElement('small');
      cell.className = 'mc-cell';
      b.type = 'button'; b.className = 'slot mc-slot' + (picking === slot ? ' sel' : '');
      b.innerHTML = it ? `<img alt="" src="${itemIconUrl(it.id)}"><b>${it.n > 1 ? it.n : ''}</b>` : '';
      b.title = it ? `${ITEMS[it.id]?.name || UNKNOWN_NAME} ×${it.n}` : label;   // (without ITEMS: from a newer version)
      b.onclick = () => { if (slot === 'out' || it) { picking = null; M.takeBack(tile, kind, slot); } else picking = picking === slot ? null : slot; refresh(); };
      s.textContent = label;
      cell.append(b, s);
      return cell;
    };
    const ins = document.createElement('div');
    ins.className = 'mc-ins';
    for (const [slot, label] of Object.entries(def.slots)) ins.append(slotBtn(slot, label, m[slot]));
    const bars = document.createElement('div');
    bars.className = 'mc-bars';
    bars.innerHTML = (def.fuels ? `<span class="mc-fire" title="${t('machine.horno.fuel')}"><i style="height:${m.max ? Math.round((m.burn / m.max) * 100) : 0}%"></i></span>` : `<span class="mc-fire mc-water" title="${def.wind ? t('mill.wind') : t('machine.river')}"><i style="height:100%"></i></span>`) + `<span class="mc-arrow" title="${t('machine.progress')}"><i style="width:${Math.round(((m.prog || 0) / def.time) * 100)}%"></i></span>`;
    wrap.append(ins, bars, slotBtn('out', t('machine.done'), m.out));
    box.append(wrap);
    if (picking) {
      const opts = game.inv.slots.map((s, i) => ({ s, i })).filter(({ s }) => s && fits(def, picking, s.id));
      note(t(opts.length ? 'gui.crafting.machine_pick' : 'gui.crafting.machine_none', { slot: { name: def.slots[picking] } }));
      for (const { s, i } of opts) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'cf-fix';
        b.innerHTML = `<img alt="" src="${itemIconUrl(s.id)}"><span></span><b></b>`;
        b.querySelector('span').textContent = ITEMS[s.id].name; b.querySelector('b').textContent = `×${s.n}`;
        b.onclick = () => { M.put(tile, kind, picking, i); picking = null; refresh(); };
        box.append(b);
      }
    } else if (!m.in && !m.out) note(def.help);
  }

  function showRecipe(r, near) {
    // (a station without recipes of its own, like the still: what it is, and its panel below)
    $('cf-make').hidden = $('cf-make5').hidden = !r;
    if (!r) {
      $('cf-icon').src = itemIconUrl(tab); $('cf-icon').classList.remove('locked');
      $('cf-name').textContent = STATIONS[tab].name; $('cf-desc').textContent = ITEMS[tab]?.desc || '';
      for (const id of ['cf-ins', 'cf-sizes']) $(id).textContent = '';
      $('cf-sizes').hidden = true;
      $('cf-msg').textContent = near[tab] ? '' : t('craft.need_near', { station: STATIONS[tab].name.toLowerCase() });
      $('cf-note').textContent = notice;
      return;
    }
    const c = cr(), known = c.known.has(r.id), def = ITEMS[r.out];
    c.fresh.delete(r.id);
    $('cf-icon').src = itemIconUrl(r.out);
    $('cf-icon').classList.toggle('locked', !known);
    $('cf-name').textContent = known ? def.name + (r.n > 1 ? ` ×${r.n}` : '') : '???';
    const restores = known ? restoreText(def) : '', clothes = known ? clothesText(def) : '';
    $('cf-desc').textContent = known ? def.desc + (restores ? ` ${restores}` : '') + (clothes ? ` ${clothes}.` : '') : lockedHint(r, c.seen);
    // The rugs: here the size is chosen (each one with its recipe, which costs according to what it takes up)
    const sizes = $('cf-sizes'), kind = r.variant || (ITEMS[r.out].rug && r.out), fish = r.group ? RECIPES.filter(q => q.group === r.group && c.known.has(q.id) && (q === r || c.times(q) > 0)) : [];
    sizes.textContent = '';
    sizes.hidden = !known || (!kind && fish.length < 2);
    // (grilled fish: which one)
    if (known) for (const v of fish.length > 1 ? fish : []) {
      const b = document.createElement('button'), id = v.ins[0][0];
      b.type = 'button';
      b.className = 'cf-size' + (v === r ? ' on' : '');
      b.innerHTML = `<img alt="" src="${itemIconUrl(id)}" style="width:26px;height:26px;vertical-align:middle">`;
      b.title = ITEMS[id].name;
      b.onclick = () => { picked = v; refresh(); };
      sizes.append(b);
    }
    if (known && kind) for (const v of RECIPES.filter(q => q.out === kind || q.variant === kind)) {
      const b = document.createElement('button'), [w, h] = ITEMS[v.out].size;
      b.type = 'button';
      b.className = 'cf-size' + (v === r ? ' on' : '');
      b.textContent = `${w}×${h}`;
      b.onclick = () => { picked = v; refresh(); };
      sizes.append(b);
    }
    const ins = $('cf-ins');
    ins.textContent = '';
    if (known) {
      for (const [id, n] of r.ins) {
        const have = game.craft.have(id, r), row = document.createElement('div'), chests = have - game.inv.count(id, r.ok || undefined);   // (with the weight inventory, the chests nearby count: carry.js)
        row.className = 'cf-in' + (have >= n ? ' have' : '');
        row.innerHTML = `<img alt="" src="${itemIconUrl(id)}"><span>${ITEMS[id].name}</span><b>${have}/${n}</b>`;
        if (chests > 0) { const c = document.createElement('small'), b = row.querySelector('b'); c.style.cssText = 'margin-left: auto; font-size: 14px; color: var(--dim)'; c.textContent = t('gui.crafting.in_chests', { n: chests }); b.style.marginLeft = '8px'; b.before(c); }
        ins.append(row);
      }
    }
    const problem = c.problem(r), times = known && !problem ? c.times(r) : 0;
    $('cf-make').disabled = !!problem;
    $('cf-make5').hidden = times < 2;
    $('cf-make5').textContent = `×${Math.min(5, times)}`;
    $('cf-msg').textContent = known ? problem || '' : '';
    $('cf-note').textContent = notice;
  }

  $('cf-make').onclick = () => { if (picked) { game.craft.craft(picked, 1); refresh(); } };
  $('cf-make5').onclick = () => { if (picked) { game.craft.craft(picked, Math.min(5, game.craft.times(picked))); refresh(); } };
  $('cf-pick').onclick = () => {
    const st = cr().stationsNear()[tab];
    if (!game.build?.on) return;   // (outside B nothing built is taken down)
    if (st && st !== true && game.pickUp(st)) { tab = 'mano'; picked = null; refresh(); }
  };
  $('cf-close').onclick = () => onClose();
  $('cf-bag').onclick = () => onBag();

  // (the furnace and the still keep working with the screen open)
  // (and, as one can walk with the window open, also when which stations are nearby changes)
  let nearKey = '';
  setInterval(() => {
    if (!$('s-craft').classList.contains('show') || !game.player) return;
    const key = Object.keys(cr().stationsNear()).sort().join();
    if (key !== nearKey || MACHINES[tab]) { nearKey = key; refresh(); }
  }, 400);

  return {
    refresh,
    // Opens on the tab of a station, or on that of the nearest station
    open(station) {
      const near = cr().stationsNear();
      tab = station || Object.keys(near).find(st => st !== 'mano') || 'mano';   // the nearest station
      picked = null;
      refresh();
    },
  };
}
