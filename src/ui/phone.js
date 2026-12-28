// The phone's screen (src/phone.js): a small panel on the right, like the health panel, that does not stop the game, with a
// status bar (the time, the signal, the battery) and five apps: the map (the explored land round you from the big map's
// pictures, ui/map.js thumb, north up, your GPS dot with where you look, your marks and the route), the route (to one of your
// marks or a known place near, ui/quickplaces.js known, set with route.js: the HUD follows it), the compass (its needle to the
// north), the clock and the weather (today's here, tomorrow's forecast) and the contacts (phone.js call). Using the phone
// again, Esc or its button close it. On a narrow or touch screen it takes the middle of the screen.
//   The map zooms (ZOOMS px per tile) with its − and + buttons, the mouse wheel over it or a pinch. The tow app (only with
// ?garaje on: phone.js towList, tow) lists your vehicles kept in a garage and calls the truck for one left away.
//   batBar: the battery on the phone's slot (the hotbar and the inventory, ui/inventory.js paint), a small bar as a tool's wear.
import { t, fmt } from '../i18n.js';
import { CHUNK } from '../world/gen.js';
import { nearX, wrapIndex } from '../world/planet.js';
import { CAM } from '../camera.js';
import { WEATHER } from '../time.js';
import { accent } from './skin.js';
import { known } from './quickplaces.js';
import { distText } from './compass.js';
import { Audio } from '../audio.js';
import { apagada } from '../opciones.js';
import { NC, NS, onMap, UP } from '../heading.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const APPS = ['map', 'route', 'compass', 'clock', 'contacts', 'tow', 'bank'];
const ICONS = { map: '🗺', route: '📍', compass: '🧭', clock: '🕒', contacts: '📞', tow: '🚚', bank: '🏦' };
const MAP_PX = 260, FOG = '#0d1016';   // (the map's canvas; the land not explored)
const ZOOMS = [0.5, 1, 2, 4, 8], ZOOM0 = 2, PINCH = 1.3;   // (the map's px per tile; the first; how much a pinch spreads or closes for a step)
const PHONE_ON = !apagada('telefono');
// The battery left on the phone's slot: a little bar at its foot, always there (as a canteen's water), green to red. Its own
// class, never .dur (the anvil's repair and wearOut read that as wear); styled here, index.html has no rule for it
export function batBar(el, s) {
  const on = PHONE_ON && s?.id === 'phone';
  let bar = el.querySelector('.bat');
  if (!on) { bar?.remove(); return; }
  if (!bar) {
    bar = document.createElement('span'); bar.className = 'bat'; bar.innerHTML = '<span></span>';
    bar.style.cssText = 'position:absolute;left:4px;right:4px;bottom:3px;height:3px;background:rgba(0,0,0,.6);pointer-events:none';
    bar.firstChild.style.cssText = 'display:block;height:100%';
    el.append(bar);
  }
  const k = Math.max(0, Math.min(100, s.bat ?? 100)) / 100, w = `${Math.max(4, k * 100).toFixed(0)}%`;
  if (bar.firstChild.style.width !== w) { bar.firstChild.style.width = w; bar.firstChild.style.background = `hsl(${Math.round(k * 120)}, 75%, 50%)`; }
}
const DIAL = 200, FAST = 250, SLOW = 1000;         // (the compass's canvas; ms between two draws of the map and the compass, of the rest)
const CSS = `
#phone-panel { position: fixed; right: 24px; top: 90px; z-index: 40; width: 300px; max-width: 92vw; max-height: calc(100vh - 110px); overflow: auto;
  padding: 10px 12px 12px; background: #101317; color: #eef0f2; border: 2px solid #2c323b; border-radius: 26px; box-shadow: 0 8px 28px rgba(0,0,0,.45);
  font: 14px var(--font-ui, sans-serif); }
#phone-panel .ph-bar { display: flex; justify-content: space-between; align-items: center; font: 600 13px var(--font-ui, sans-serif); opacity: .85; padding: 0 6px 6px; font-variant-numeric: tabular-nums; }
#phone-panel .ph-apps { display: flex; gap: 4px; margin: 4px 0 8px; }
#phone-panel .ph-apps button { flex: 1; min-height: 40px; border: 0; border-radius: 10px; background: #1d2229; color: inherit; font-size: 18px; cursor: pointer; }
#phone-panel .ph-apps button.on { background: ${'var(--accent, #3a6aa8)'}; }
#phone-panel .ph-title { font: 600 17px var(--font-title, sans-serif); letter-spacing: .03em; margin: 2px 0 8px; }
#phone-panel canvas { display: block; margin: 0 auto; border-radius: 12px; background: ${FOG}; touch-action: none; }
#phone-panel .ph-zoom { display: flex; justify-content: center; gap: 8px; margin-top: 6px; }
#phone-panel .ph-zoom button { min-width: 44px; font-size: 18px; }
#phone-panel .ph-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 7px 4px; border-bottom: 1px solid rgba(255,255,255,.07); }
#phone-panel .ph-row button, #phone-panel .ph-btn { min-height: 34px; padding: 0 12px; border: 0; border-radius: 9px; background: #26303a; color: inherit; cursor: pointer; font: inherit; }
#phone-panel .ph-row button:hover, #phone-panel .ph-btn:hover { background: #33404d; }
#phone-panel .ph-dim { opacity: .6; }
#phone-panel .ph-say { margin-top: 8px; padding: 8px 10px; border-radius: 10px; background: #1d2229; font-style: italic; }
#phone-panel .ph-close { display: block; width: 46px; height: 6px; margin: 10px auto 0; border: 0; border-radius: 3px; background: #4a525c; cursor: pointer; }
@media (pointer: coarse), (max-width: 700px) { #phone-panel { right: auto; left: 50%; top: 8px; transform: translateX(-50%); max-height: calc(100vh - 16px); } }
`;
const compassWord = h => t(`minimap.heading.${['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'][Math.round(h / 45) % 8]}`);
const weatherName = w => { const k = `phone.weather.${w}`, s = t(k); return s === k ? WEATHER[w]?.name || w : s; };

export function openPhone(game, phone) {
  let el = null, app = 'map', timer = 0, fast = 0, said = '', canvas = null, style = null, shown = [];   // (shown: the places the route app lists)
  let zoom = ZOOM0, pinch = 0;                 // (the map's step in ZOOMS; the fingers' spread a pinch is measured from)
  const touches = new Map();                   // (pointer id → [x, y] of the fingers down on the map)
  const apps = () => APPS.filter(a => (a !== 'tow' || (game.garage && !game.garage.off)) && (a !== 'bank' || game.loans));
  const last = { bar: '', body: '' };   // (what is shown, not to rebuild it the same)
  const heading = () => ((UP - CAM.yaw) * 180 / Math.PI % 360 + 360) % 360;
  function bar() {
    const T = game.days, hl = T?.localHour ?? 0, h = Math.floor(hl), m = Math.floor((hl % 1) * 60), s = phone.signal(), b = Math.round(phone.battery());
    const bars = s ? '▂▄▆█'.slice(0, s) + '<span class="ph-dim">' + '▂▄▆█'.slice(s) + '</span>' : esc(t('phone.no_signal'));
    return `<span>${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}</span><span>${bars}</span><span>${phone.charging ? '⚡' : ''}${b} %</span>`;
  }
  // ---- the apps ----
  function body() {
    const title = `<div class="ph-title">${esc(t('phone.app.' + app))}</div>`;
    if (app === 'map' || app === 'compass') {
      const off = app === 'map' && game.scene !== game.world;
      return title + (off ? `<div class="ph-dim">${esc(t('phone.map.off'))}</div>` : `<canvas width="${app === 'map' ? MAP_PX : DIAL}" height="${app === 'map' ? MAP_PX : DIAL}"></canvas>`) +
        (app === 'map' ? (off ? '' : `<div class="ph-zoom"><button class="ph-btn" data-zoom="-1" title="${esc(t('phone.map.zoom_out'))}" aria-label="${esc(t('phone.map.zoom_out'))}">−</button><button class="ph-btn" data-zoom="1" title="${esc(t('phone.map.zoom_in'))}" aria-label="${esc(t('phone.map.zoom_in'))}">+</button></div>`) +
          `<div class="ph-dim" style="margin-top:6px;font-size:12px">${esc(t('phone.map.hint'))}</div>` : `<div data-head style="text-align:center;margin-top:6px"></div>`);
    }
    if (app === 'tow') return title + towRows();
    if (app === 'bank') return title + bankRows();
    if (app === 'route') return title + routeRows();
    if (app === 'clock') return title + clockRows();
    return title + contactRows();
  }
  function row(left, right) { return `<div class="ph-row"><span>${left}</span>${right}</div>`; }
  function routeRows() {
    const g = game, R = g.route, p = g.player;
    if (!R || R.off || !p) return `<div class="ph-dim">${esc(t('phone.route.off'))}</div>`;
    if (g.scene !== g.world) return `<div class="ph-dim">${esc(t('phone.map.off'))}</div>`;
    let out = '';
    if (R.active) out += row(`<b>${esc(R.target?.name || t('phone.route.point'))}</b> · ${esc(distText(R.left()))}`, `<button data-clear>${esc(t('phone.route.clear'))}</button>`);
    const marks = g.marks?.list || [];
    out += `<div class="ph-dim" style="margin:8px 0 2px">${esc(t('phone.route.marks'))}</div>`;
    if (!marks.length) out += `<div class="ph-dim">${esc(t('phone.route.no_marks'))}</div>`;
    marks.forEach((m, i) => { const d = Math.hypot(nearX(m.x, p.x) - p.x, m.y - p.y); out += row(`${esc(m.n || t('map.marker.' + m.g))} · <span class="ph-dim">${esc(distText(d))}</span>`, `<button data-mark="${i}">${esc(t('phone.route.go'))}</button>`); });
    const places = known(g, 10).filter(q => q.kind !== 'mark');
    out += `<div class="ph-dim" style="margin:10px 0 2px">${esc(t('phone.route.places'))}</div>`;
    if (!places.length) out += `<div class="ph-dim">${esc(t('phone.route.no_places'))}</div>`;
    shown = places;
    places.forEach((q, i) => { out += row(`${esc(q.name)} · <span class="ph-dim">${esc(distText(q.d))}</span>`, `<button data-place="${i}">${esc(t('phone.route.go'))}</button>`); });
    return out;
  }
  // (loans.js: what one has, and what is owed to the bank, each to be paid off early)
  function bankRows() {
    const B = game.loans; B.seen = true;
    return row(esc(t('phone.bank.have')), `<b>${esc(fmt.money(game.money))}</b>`) + (B.list.length ? '' : `<div class="ph-dim" style="margin-top:8px">${esc(t('loan.none'))}</div>`) +
      B.list.map(L => row(`<b>${esc(L.nm)}</b><br><span class="ph-dim">${esc(t(L.o ? 'phone.bank.owed' : 'phone.bank.loan', { left: B.left(L), fee: L.fee, n: L.n, o: L.o, d: Math.max(0, L.due - B.today) }))}</span>`, `<button data-loan="${L.id}"${game.money < B.left(L) ? ' disabled' : ''}>${esc(t('phone.bank.pay'))}</button>`)).join('');
  }
  function clockRows() {
    const T = game.days;
    if (!T) return '';
    const here = T.here, w = T.weatherHere, tomorrow = T.dayIndex + 1;
    const am = T.more ? T.more.weatherAt(tomorrow, 9, here.x, here.y) : T.weatherFor(tomorrow), pm = T.more ? T.more.weatherAt(tomorrow, 17, here.x, here.y) : am;
    const wx = id => `${WEATHER[id]?.icon || ''} ${esc(weatherName(id))}`;
    const S = T.sunTimes?.(), hm = v => `${String(Math.floor(v)).padStart(2, '0')}:${String(Math.floor((v % 1) * 60)).padStart(2, '0')}`;
    return `<div style="font:600 15px var(--font-ui,sans-serif);margin-bottom:6px">${esc(T.label())}</div>` +
      row(esc(t('phone.clock.now')), `<b>${wx(w)}</b>`) +
      (S ? row(esc(t('phone.clock.sun')), `<b>${hm(S.rise)} · ${hm(S.set)}</b>`) : '') +
      row(esc(t('phone.clock.tomorrow')), `<b>${am === pm ? wx(am) : `${wx(am)} → ${wx(pm)}`}</b>`) + rentRows() +
      `<div class="ph-dim" style="margin-top:6px;font-size:12px">${esc(t('phone.clock.note'))}</div>`;
  }
  // (rent.js: when the inn's room by the week and the flat are due, and what is owed)
  function rentRows() {
    const R = game.rent;
    if (!R) return '';
    const due = (left, debt) => debt > 0 ? t('phone.clock.rent_owed', { n: debt }) : left > 1 ? t('phone.clock.rent_in', { n: left }) : left === 1 ? t('phone.clock.rent_tomorrow') : t('phone.clock.rent_due');
    let out = '';
    if (R.roomOn() || R.roomDebt > 0) out += row(esc(t('phone.clock.rent_room')), `<b>${esc(due(R.roomLeft(), R.roomDebt))}</b>`);
    if (R.flatOn() || R.flatDebt > 0) out += row(esc(t('phone.clock.rent_flat')), `<b>${esc(due(R.flatLeft(), R.flatDebt))}</b>`);
    return out;
  }
  function contactRows() {
    const list = phone.contacts();
    if (!list.length) return `<div class="ph-dim">${esc(t('phone.contacts.none'))}</div>`;
    return list.map(c => row(`${esc(c.name)} <span class="ph-dim">${'♥'.repeat(Math.min(5, Math.ceil(c.hearts / 2)))}</span>`, `<button data-call="${esc(c.id)}">${esc(t('phone.call'))}</button>`)).join('') +
      (said ? `<div class="ph-say">${esc(said)}</div>` : '');
  }
  function towRows() {
    const list = phone.towList(), T = phone.towing, fee = phone.towFee;
    let out = T ? `<div class="ph-say">${esc(t('phone.tow.coming', { name: T.name }))}</div>` : '';
    if (!list.length) out += `<div class="ph-dim">${esc(t('phone.tow.none'))}</div>`;
    for (const c of list) {
      const right = c.home ? `<span class="ph-dim">${esc(t('phone.tow.at_home'))}</span>` : T ? '' : `<button data-tow="${esc(c.id)}">${esc(fee ? t('phone.tow.call', { n: fee }) : t('phone.tow.call_free'))}</button>`;
      out += row(`${esc(c.name)}${c.home ? '' : ` · <span class="ph-dim">${esc(distText(c.d))}</span>`}`, right);
    }
    return out + `<div class="ph-dim" style="margin-top:6px;font-size:12px">${esc(t('phone.tow.note'))}</div>` + (said ? `<div class="ph-say">${esc(said)}</div>` : '');
  }
  // ---- the drawings ----
  function drawMap() {
    const g = game, p = g.player, W = g.world;
    if (!canvas || !p || g.scene !== W) return;
    const MAP_S = ZOOMS[zoom], c = canvas.getContext('2d'), half = MAP_PX / MAP_S * 0.71, x0 = p.x - half, y0 = p.y - half;
    c.imageSmoothingEnabled = false;
    c.fillStyle = FOG; c.fillRect(0, 0, MAP_PX, MAP_PX);
    // (the pictures of the land have -y up: laid turned, for the north to be up)
    c.save(); c.imageSmoothingEnabled = true; c.transform(NC, -NS, NS, NC, MAP_PX / 2, MAP_PX / 2); c.translate(-half * MAP_S, -half * MAP_S);
    const cx0 = Math.floor(x0 / CHUNK), cy0 = Math.floor(y0 / CHUNK), cx1 = Math.floor((x0 + half * 2) / CHUNK), cy1 = Math.floor((y0 + half * 2) / CHUNK);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      const key = `${wrapIndex(cx, CHUNK)},${cy}`;
      if (!g.mapSeen.has(key)) continue;
      const th = g.map.thumb(W.gen, key);
      if (th) c.drawImage(th, (cx * CHUNK - x0) * MAP_S, (cy * CHUNK - y0) * MAP_S, CHUNK * MAP_S, CHUNK * MAP_S);
    }
    c.restore();
    const at = (x, y) => { const q = onMap((nearX(x, p.x) - p.x) * MAP_S, (y - p.y) * MAP_S); return [q[0] + MAP_PX / 2, q[1] + MAP_PX / 2]; };
    // (the route: its line from where you are on it)
    const R = g.route;
    if (R?.active && R.pts?.length >= 4) {
      c.strokeStyle = accent.route || accent.color; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath();
      for (let i = Math.max(0, (R.seg | 0) * 2); i + 1 < R.pts.length; i += 2) { const [u, v] = at(R.pts[i], R.pts[i + 1]); if (i === Math.max(0, (R.seg | 0) * 2)) c.moveTo(u, v); else c.lineTo(u, v); }
      c.stroke();
    }
    const edge = v => Math.max(5, Math.min(MAP_PX - 5, v));
    for (const m of g.marks?.list || []) {
      const [u, v] = at(m.x, m.y);
      c.fillStyle = '#120a10'; c.beginPath(); c.arc(edge(u), edge(v), 5.5, 0, Math.PI * 2); c.fill();
      c.fillStyle = accent.color; c.beginPath(); c.arc(edge(u), edge(v), 4, 0, Math.PI * 2); c.fill();
    }
    if (R?.active && R.target) { const [u, v] = at(R.target.x, R.target.y); c.fillStyle = '#fff'; c.fillRect(edge(u) - 3, edge(v) - 3, 6, 6); }
    // (you: the GPS dot and where you look)
    const a = heading() * Math.PI / 180, mx = MAP_PX / 2, my = MAP_PX / 2;
    c.fillStyle = 'rgba(90,160,255,.25)'; c.beginPath(); c.moveTo(mx, my); c.arc(mx, my, 26, a - Math.PI / 2 - 0.45, a - Math.PI / 2 + 0.45); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(mx, my, 6.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#2f80ff'; c.beginPath(); c.arc(mx, my, 4.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,.8)'; c.font = '600 12px sans-serif'; c.textAlign = 'center'; c.fillText(t('minimap.heading.n'), MAP_PX / 2, 14);
  }
  function drawDial() {
    if (!canvas) return;
    const c = canvas.getContext('2d'), r = DIAL / 2, h = heading(), a = -h * Math.PI / 180;
    c.clearRect(0, 0, DIAL, DIAL);
    c.fillStyle = '#1a1f26'; c.beginPath(); c.arc(r, r, r - 2, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(r, r); c.rotate(a);
    c.fillStyle = '#cfd6de'; c.font = '600 15px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    ['n', 'e', 's', 'w'].forEach((k, i) => { c.save(); c.rotate(i * Math.PI / 2); c.fillStyle = k === 'n' ? '#ff5a4a' : '#cfd6de'; c.fillText(t('minimap.heading.' + k), 0, -r + 18); c.restore(); });
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5;
    for (let i = 0; i < 24; i++) { c.rotate(Math.PI / 12); c.beginPath(); c.moveTo(0, -r + 4); c.lineTo(0, -r + (i % 6 === 5 ? 4 : 9)); c.stroke(); }
    // (the needle: red to the north)
    c.fillStyle = '#e83a3a'; c.beginPath(); c.moveTo(0, -r + 32); c.lineTo(7, 0); c.lineTo(-7, 0); c.closePath(); c.fill();
    c.fillStyle = '#d8dce2'; c.beginPath(); c.moveTo(0, r - 32); c.lineTo(7, 0); c.lineTo(-7, 0); c.closePath(); c.fill();
    c.restore();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(r, 4); c.lineTo(r - 6, 14); c.lineTo(r + 6, 14); c.closePath(); c.fill();   // (where you look: up)
    const hd = el?.querySelector('[data-head]'), s = `${Math.round(h) % 360}° ${compassWord(h)}`;
    if (hd && hd.textContent !== s) hd.textContent = s;
  }
  // ---- the panel ----
  function render() {
    if (!el) return;
    const keepScroll = el.scrollTop;
    if (!apps().includes(app)) app = 'map';
    last.bar = bar(); last.body = body();
    el.innerHTML = `<div class="ph-bar">${last.bar}</div><div class="ph-apps">${apps().map(a => `<button data-app="${a}" class="${a === app ? 'on' : ''}" title="${esc(t('phone.app.' + a))}" aria-label="${esc(t('phone.app.' + a))}">${ICONS[a]}</button>`).join('')}</div><div class="ph-body">${last.body}</div><button class="ph-close" data-close title="${esc(t('phone.close'))}" aria-label="${esc(t('phone.close'))}"></button>`;
    el.scrollTop = keepScroll;
    canvas = el.querySelector('canvas');
    draw();
  }
  function draw() { if (app === 'map') drawMap(); else if (app === 'compass') drawDial(); }
  function tick() {
    if (!el) return;
    const b = el.querySelector('.ph-bar'), s = bar();
    if (b && last.bar !== s) { last.bar = s; b.innerHTML = s; }
    if (app === 'map' || app === 'compass') return;
    const y = el.querySelector('.ph-body'), h = body();   // (the lists only when they change: a button being pressed stays)
    if (y && last.body !== h) { last.body = h; y.innerHTML = h; }
  }
  function onClick(e) {
    const g = game, b = e.target.closest?.('button');
    if (!b) return;
    if (b.dataset.app) { app = b.dataset.app; said = ''; Audio.blip?.(); render(); return; }
    if (b.hasAttribute('data-close')) { close(); return; }
    const R = g.route;
    if (b.hasAttribute('data-clear')) { R?.clear('user'); render(); return; }
    if (b.dataset.mark != null) { const m = g.marks?.list[+b.dataset.mark]; if (m && R?.set({ x: m.x, y: m.y, kind: 'point', name: m.n || t('map.marker.' + m.g) })) { Audio.blip?.(); app = 'map'; } render(); return; }
    if (b.dataset.place != null) { const q = shown[+b.dataset.place]; if (q && R?.set({ ...q.to, name: q.name })) { Audio.blip?.(); app = 'map'; } render(); return; }
    if (b.dataset.zoom) { zoomBy(+b.dataset.zoom); return; }
    if (b.dataset.loan) { if (!game.loans.payOff(+b.dataset.loan)) Audio.error?.(); render(); return; }
    if (b.dataset.tow) { const r = phone.tow(b.dataset.tow); said = r.text; if (r.ok) Audio.blip?.(); else Audio.error?.(); render(); return; }
    if (b.dataset.call) { const r = phone.call(b.dataset.call); said = r.ok ? t('phone.call.says', { name: phone.contacts().find(c => c.id === b.dataset.call)?.name || '', line: r.text }) : r.text; if (!r.ok) Audio.error?.(); render(); }
  }
  function zoomBy(d) {
    const z = Math.max(0, Math.min(ZOOMS.length - 1, zoom + d));
    if (z === zoom) return;
    zoom = z; Audio.blip?.(); draw();
  }
  // (the wheel and the fingers over the map: the wheel a step at a time, a pinch a step each PINCH times wider or narrower)
  function onWheel(e) {
    if (app !== 'map' || e.target !== canvas) return;
    e.preventDefault(); e.stopPropagation();
    if (e.ctrlKey || Math.abs(e.deltaY) < 1) return;
    zoomBy(e.deltaY < 0 ? 1 : -1);
  }
  const spread = () => { let a = null, d = 0; for (const q of touches.values()) { if (a) d = Math.hypot(q[0] - a[0], q[1] - a[1]); else a = q; } return d; };
  function onDown(e) {
    e.stopPropagation();
    if (app !== 'map' || e.target !== canvas || e.pointerType === 'mouse') return;
    touches.set(e.pointerId, [e.clientX, e.clientY]);
    if (touches.size === 2) pinch = spread();
  }
  function onMove(e) {
    const q = touches.get(e.pointerId);
    if (!q) return;
    q[0] = e.clientX; q[1] = e.clientY;
    if (touches.size !== 2 || !(pinch > 0)) return;
    const d = spread();
    if (d > pinch * PINCH) { zoomBy(1); pinch = d; } else if (d < pinch / PINCH) { zoomBy(-1); pinch = d; }
  }
  function onUp(e) { if (touches.delete(e.pointerId)) pinch = touches.size === 2 ? spread() : 0; }
  function onKey(e) { if (el && e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); } }
  function open() {
    if (el || typeof document === 'undefined') return;
    if (!style) { style = document.createElement('style'); style.textContent = CSS; document.head.append(style); }
    el = document.createElement('div'); el.id = 'phone-panel'; el.className = 'panel';
    el.addEventListener('click', onClick);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    document.body.append(el);
    addEventListener('keydown', onKey, true);
    said = ''; render();
    timer = setInterval(tick, SLOW);
    fast = setInterval(draw, FAST);
  }
  function close() {
    if (!el) return;
    clearInterval(timer); clearInterval(fast); el.remove(); el = null; canvas = null; touches.clear(); pinch = 0;
    removeEventListener('keydown', onKey, true);
  }
  return { open, close, get isOpen() { return !!el; } };
}
