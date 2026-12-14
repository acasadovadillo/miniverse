// The health panel (plan S1, docs/planes/PLAN-supervivencia.md), key O, as Project Zomboid's: a body silhouette with its
// 17 zones coloured by their worst wound, the health, blood, pain and felt temperature, and each wound with what it has
// (bleeding, bandaged, infected…) and the treatments you can give it with what you carry (wounds.js treat). It does not
// stop the game. O or Esc close it. S2: the core temperature and, on a zone, its felt temperature (bodytemp.js).
import { t } from '../i18n.js';
import { ITEMS } from '../items.js';
import { Audio } from '../audio.js';
import { ZONES, KINDS, TREAT_ITEM } from '../wounds.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// The silhouette, seen from the front (the body's left on the viewer's right): [shape, x, y, w, h]
const SHAPES = {
  head: ['e', 60, 22, 15, 18], neck: ['r', 54, 40, 12, 8], torso: ['r', 38, 48, 44, 40], belly: ['r', 40, 88, 40, 30], groin: ['r', 44, 118, 32, 14],
  upper_arm_r: ['r', 24, 50, 12, 36], upper_arm_l: ['r', 84, 50, 12, 36], forearm_r: ['r', 22, 88, 12, 34], forearm_l: ['r', 86, 88, 12, 34],
  hand_r: ['r', 21, 124, 13, 14], hand_l: ['r', 86, 124, 13, 14], thigh_r: ['r', 42, 134, 16, 44], thigh_l: ['r', 62, 134, 16, 44],
  shin_r: ['r', 43, 180, 14, 46], shin_l: ['r', 63, 180, 14, 46], foot_r: ['r', 38, 228, 19, 10], foot_l: ['r', 63, 228, 19, 10],
};
const PANEL_CSS = 'position:fixed;right:24px;top:90px;width:460px;max-height:calc(100vh - 140px);overflow:auto;z-index:40;padding:14px 16px;' +
  'background:rgba(16,18,22,.86);color:#eef0f2;border:1px solid rgba(255,255,255,.12);border-radius:10px;font:14px var(--font-ui,sans-serif);backdrop-filter:blur(8px)';

export function initHealthPanel(game) {
  let el = null, timer = 0, focus = null;
  const W = () => game.combat?.wounds;
  function zoneColor(z) {
    const ws = W()?.list.filter(w => w.z === z) || [];
    if (!ws.length) {   // (no wound: the zone's felt temperature, blue when cold, orange when hot; bodytemp.js)
      const c = W()?.temp?.zoneC(z);
      return !Number.isFinite(c) ? 'rgba(255,255,255,.14)' : c < 0 ? 'rgba(80,140,255,.65)' : c < 8 ? 'rgba(120,170,255,.38)' : c > 34 ? 'rgba(255,130,60,.45)' : 'rgba(255,255,255,.14)';
    }
    const worst = ws.reduce((a, w) => (w.s > a.s ? w : a));
    if (ws.some(w => W().bleedOf(w) > 0.01)) return '#d9302c';
    if (ws.some(w => W().infected(w))) return '#9b59b6';
    if (worst.k === 'fracture') return '#e0902a';
    return `rgba(231,195,90,${(0.35 + 0.65 * worst.s).toFixed(2)})`;
  }
  function svg() {
    return `<svg viewBox="0 0 120 244" width="130" height="264" style="flex:none">${ZONES.map(z => {
      const [k, x, y, w, h] = SHAPES[z], on = focus === z ? ' stroke="#fff" stroke-width="1.6"' : ' stroke="rgba(0,0,0,.35)" stroke-width="0.8"';
      const sh = k === 'e' ? `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}"` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3"`;
      return `${sh} fill="${zoneColor(z)}"${on} data-zone="${z}" style="cursor:pointer"><title>${esc(t('zone.' + z))}</title>${k === 'e' ? '</ellipse>' : '</rect>'}`;
    }).join('')}</svg>`;
  }
  function states(w) {
    const S = W(), out = [];
    if (S.bleedOf(w) > 0.01) out.push(['bleeding', '#ff6b5e']);
    if (w.bn) out.push(S.dirtyBandage(w) ? ['dirty', '#c9a86a'] : ['bandaged', '#cfd8dc']);
    if (w.st) out.push(['stitched', '#cfd8dc']);
    if (w.sp) out.push(['splinted', '#cfd8dc']);
    if (S.poulticed(w)) out.push(['poultice', '#e8c070']);   // (remedios: wounds.js)
    if (S.infected(w)) out.push(['infected', '#c38be0']);
    else if (w.d) out.push(['disinfected', '#9fd8b0']);
    return out.map(([k, c]) => `<span style="color:${c};margin-right:8px">${esc(t('wound.st.' + k))}</span>`).join('');
  }
  // (S3: weight, saturation, diet, the dishes' effects and a poisoning: nutrition.js)
  function nutriRows(stat) {
    const N = game.combat?.nutri;
    if (!N || !game.combat.survival) return '';
    const kg = N.kg(), on = ['warm', 'energy', 'tipsy'].filter(k => N.buff(k)).concat(['calm', 'settled', 'eased'].filter(k => N.herb(k))).map(k => t('health.buff.' + k));
    const Nd = game.needs, lying = /lie/i.test(game.player?.pose?.kind || '');
    const sleep = Nd ? stat('health.rest', Math.round(Nd.rest) + ' %' + (lying ? ' · ' + esc(t('health.sleep.' + (Nd.sleepQ > 0.85 ? 'good' : Nd.sleepQ > 0.55 ? 'fair' : 'bad'))) : '')) + stat('health.fit', Math.round((Nd.fit ?? 0.5) * 100) + ' %') : '';
    const H = game.combat.hyg, hy = H ? H.hygiene() : 100;
    const hyg = H ? stat('health.bladder', `<span style="color:${H.bladder >= 80 ? '#ff9a5e' : 'inherit'}">${Math.round(H.bladder)} %</span>`)
      + stat('health.hygiene', esc(t('health.hyg.' + (hy >= 75 ? 'clean' : hy >= 35 ? 'ok' : hy >= 15 ? 'smelly' : 'filthy'))))
      + (game.laundry?.counts ? stat('health.clothes', esc(t('laundry.state.' + game.laundry.state()))) : '')   // (the worn clothes' dirt: laundry.js)
      + (H.bladder >= 15 ? `<button data-relieve style="margin:4px 0 6px;padding:3px 10px;border-radius:6px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:inherit;cursor:pointer">${esc(t('health.relieve'))}</button>` : '') : '';
    const M = game.combat.mind;
    const mind = M ? stat('health.mood', esc(t('mind.word.' + M.word())) + (M.reasons(3).length ? ' <span style="opacity:.6">(' + M.reasons(3).map(([k, v]) => (v > 0 ? '+' : '') + esc(t('mind.why.' + k))).join(', ') + ')</span>' : ''))
      + stat('health.stress', `<span style="color:${M.panic ? '#ff7a5e' : M.stress > 60 ? '#ffb35e' : 'inherit'}">${Math.round(M.stress)} %${M.panic ? ' · ' + esc(t('mind.panic_word')) : ''}</span>`)
      + stat('health.focus', Math.round(M.focus) + ' %') + (M.boredom > 30 ? stat('health.boredom', Math.round(M.boredom) + ' %') : '') : '';
    const cs = game.combat.cold?.state();
    const cold = cs ? stat('health.cold', `<span style="color:#c8d8ff">${esc(t('health.cold.' + cs))}</span>`) : '';
    return mind + cold + sleep + hyg + (kg ? stat('health.weight', Math.round(kg) + ' kg') : '') + stat('health.sat', Math.round(N.sat / 20 * 100) + ' %')
      + stat('health.diet', `<span style="color:${N.diet() === 'ok' ? 'inherit' : '#e8c46a'}">${esc(t('health.diet.' + N.diet()))}</span>`)
      + (on.length ? stat('health.buffs', esc(on.join(', '))) : '')
      + (N.poison ? stat('health.poison', `<span style="color:#a8d86a">${esc(t((N.poison.src === 'water' ? 'health.water_sick.' : 'health.poison.') + (N.poison.sev > 0.7 ? 'strong' : 'mild')))}</span>`) : '');
  }
  // (medicines: what works now, and a button to take each one carried; medicine.js, the switch medicinas)
  function medRows(stat) {
    const Md = game.combat?.med, inv = game.inv;
    if (!Md || Md.off) return '';
    const st = Md.status(), on = [];
    if (st?.pk) on.push(t('health.med.pk', { n: st.pk }));
    if (st?.ab) on.push(t('health.med.ab', { n: st.ab, of: st.of }) + (st.next ? ' · ' + t('health.med.next', { n: st.next }) : ''));
    if (st?.upset) on.push(t('health.med.upset'));
    const btns = ['painkiller', 'antibiotic'].map(id => { const n = inv?.count?.(id) || 0; return n ? `<button data-med="${id}" style="margin:4px 6px 0 0;padding:3px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.12);color:inherit;cursor:pointer">${esc(t('health.med.take', { item: ITEMS[id]?.name || id }))} ×${n}</button>` : ''; }).join('');
    return (on.length ? stat('health.meds', `<span style="color:#c8f0c8">${esc(on.join(', '))}</span>`) : '') + (btns ? `<div>${btns}</div>` : '');
  }
  function painWord(p) { return t('health.pain.' + (p < 0.05 ? 'none' : p < 0.3 ? 'low' : p < 0.6 ? 'mid' : 'high')); }
  function render() {
    const S = W();
    if (!el || !S) return;
    const inv = game.inv, feel = game.body?.feelC;
    const rows = S.list.map((w, i) => ({ w, i })).filter(o => !focus || o.w.z === focus).sort((a, b) => b.w.s - a.w.s).map(({ w, i }) => {
      const acts = [...KINDS[w.k].treat, 'poultice'].filter(a => S.canTreat(w, a)).map(a => {
        const n = inv?.count?.(TREAT_ITEM[a]) || 0;
        return `<button data-i="${i}" data-act="${a}" ${n ? '' : 'disabled'} title="${esc(ITEMS[TREAT_ITEM[a]]?.name || '')}" style="margin:4px 6px 0 0;padding:3px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.25);background:${n ? 'rgba(255,255,255,.12)' : 'transparent'};color:inherit;opacity:${n ? 1 : 0.45};cursor:${n ? 'pointer' : 'default'}">${esc(t('wound.act.' + a))} ×${n}</button>`;
      }).join('');
      return `<div style="padding:7px 0;border-top:1px solid rgba(255,255,255,.08)"><b>${esc(t('wound.' + w.k))}</b> · ${esc(t('zone.' + w.z))}
        <span style="float:right;opacity:.7">${Math.round(w.s * 100)} %</span><div style="font-size:12.5px;margin-top:2px">${states(w)}</div><div>${acts}</div></div>`;
    }).join('');
    const stat = (k, v) => `<div style="display:flex;justify-content:space-between;gap:10px"><span style="opacity:.75">${esc(t(k))}</span><b>${v}</b></div>`;
    el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px"><b style="font:600 20px var(--font-title,sans-serif);letter-spacing:.04em">${esc(t('health.title'))}</b><small style="opacity:.6">${esc(t('health.hint'))}</small></div>
      <div style="display:flex;gap:16px">${svg()}<div style="flex:1;min-width:0">
        ${stat('health.life', Math.round(S.health() * 100) + ' %')}${stat('health.blood', Math.round(S.blood) + ' %')}${stat('health.pain', esc(painWord(S.pain())))}
        ${Number.isFinite(feel) ? stat('health.temp', Math.round(feel) + ' °C') : ''}
        ${S.temp ? stat('health.core', `<span style="color:${S.temp.stage() === 'ok' ? 'inherit' : S.temp.core < 37 ? '#8fb8ff' : '#ff9a5e'}">${S.temp.core.toFixed(1)} °C · ${esc(t('health.core.' + S.temp.stage()))}</span>`) : ''}
        ${S.temp && focus ? stat('health.skin', Math.round(S.temp.zoneC(focus)) + ' °C') : ''}
        ${nutriRows(stat)}
        ${medRows(stat)}
        <div style="margin-top:8px">${rows || `<div style="opacity:.7;padding-top:6px">${esc(t(focus ? 'health.zone_fine' : 'health.no_wounds'))}</div>`}</div>
      </div></div>`;
  }
  function onClick(e) {
    const z = e.target.closest?.('[data-zone]')?.dataset.zone;
    if (z) { focus = focus === z ? null : z; render(); return; }
    if (e.target.closest?.('[data-relieve]')) {   // (S5: hygiene.js; outdoors you crouch, so the panel closes)
      const H = game.combat?.hyg, why = H?.relieve();
      if (why) game.gather?.float(t('hyg.why.' + why), '#ffe0a0'); else if (H?.relief) close();
      return;
    }
    const m = e.target.closest?.('button[data-med]');
    if (m) { if (game.combat?.med?.take(m.dataset.med) === '') { Audio.pickup?.(); game.combat.sync(); } else Audio.error?.(); render(); return; }
    const b = e.target.closest?.('button[data-act]');
    if (!b || b.disabled) return;
    const why = W()?.treat(+b.dataset.i, b.dataset.act);
    if (why === '') { Audio.pickup?.(); game.combat.sync(); game.inv?.changed?.(); }
    else Audio.error?.();
    render();
  }
  function onKey(e) { if (el && e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
  function open() {
    if (el || typeof document === 'undefined') return;
    el = document.createElement('div'); el.id = 'health-panel'; el.className = 'panel'; el.style.cssText = PANEL_CSS;
    el.addEventListener('click', onClick);
    el.addEventListener('pointerdown', e => e.stopPropagation());
    document.body.append(el);
    addEventListener('keydown', onKey, true);
    focus = null; render();
    timer = setInterval(render, 500);
  }
  function close() {
    if (!el) return;
    clearInterval(timer); el.remove(); el = null;
    removeEventListener('keydown', onKey, true);
  }
  return { open, close, toggle() { if (el) close(); else open(); return true; }, get isOpen() { return !!el; } };
}
