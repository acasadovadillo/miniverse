// The driving dashboard (ROADMAP Phase 1): a small glass plate at the bottom right, in the style of the minimal HUD
// (ui/smarthud.js; the tokens of <style id="ui-glass">, Oswald for the numbers, Barlow for the rest), for both interfaces.
// The vehicle's make and model in small capitals over it (brands.js: a proper noun, never translated), the speed in big figures
// with its unit, the gear in a box at its left (R on white), and two thin bars with their glyphs:
// fuel (white, with quarter marks; under 12 % it pulses red and says so) and the vehicle's condition (green, amber under
// 60 %, red under 30 %; under 25 % it says so). It stands alone: the vehicle step calls
//   show()                                   on getting in (the area's name, bottom right, moves up over it)
//   update({ kmh, fuel, cond, gear, tells, name, radio })
//                                            each frame: km/h (its sign does not matter), fuel and cond 0..1, gear a number
//                                            (-1 reverse, 0 neutral, 1…) or a letter ('R', 'N', 'P', 'D'…); tells: the warning
//                                            lamps lit (TELL's bits), a row over the speed (PLAN-coche-interior T4); name the
//                                            vehicle's make and model, a line on top (brands.js brandName; left out: the line as
//                                            it was, '': empty); radio: the station playing ('' or none: off), a tab over the
//                                            plate's top edge (carradio.js)
//   hide()                                   on getting out
// Nothing is made before the first show() or update(); update() writes the page only when a shown value changes (the speed
// in whole km/h, the bars in 1/200ths), so it costs nothing per frame. ?dashboard=0: never shown.
import { t, onLangChange } from '../i18n.js';
import { apagada } from '../opciones.js';
import { GLYPHS } from './glyphs.js';

const OFF = apagada('dashboard');
const FUEL_LOW = 0.12, COND_WARN = 0.6, COND_BAD = 0.3, COND_LOW = 0.25;
// (its own glyphs, on the 24-unit grid of ui/glyphs.js, filled: a fuel pump with its hose, and a wrench)
const GLYPH = {
  fuel: 'M4 3h9v18H4zM6 5v5h5V5zM13 9h3v8.5a1.5 1.5 0 0 0 3 0V8l-2-2 1.4-1.4L21 7.2v10.3a3.5 3.5 0 0 1-7 0V11h-1z',
  cond: 'M14.5 2.5a5 5 0 0 0-4.6 7L3 16.4 6.6 20l6.9-6.9a5 5 0 0 0 7-4.6l-3 3-3.2-.8-.8-3.2z',
  radio: 'M17.6 2.2 18.7 4 7.4 8H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 1.4-1.9zM7.5 11a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM14 12v2h6v-2zm0 4v2h6v-2z',
};
const svg = name => `<svg class="gl" viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPH[name]}"/></svg>`;
// The warning lamps' bits (update's tells: carlights.js lights them) and, left to right: [its bit, glyph (glyphs.js), colour class]
export const TELL = { IND_L: 1, IND_R: 2, HIGH: 4, HAZARD: 8, FOG: 16, HAND: 32, ENGINE: 64, DOOR: 128, RADIO: 256, LOW: 512 };
const TELLS = [['IND_L', 'car_ind_l', 'g'], ['LOW', 'car_low', 'g'], ['HIGH', 'car_high', 'b'], ['FOG', 'car_fog', 'g'], ['HAZARD', 'car_hazard', 'r'],
  ['HAND', 'car_hand', 'r'], ['ENGINE', 'car_engine', 'a'], ['DOOR', 'car_door', 'r'], ['RADIO', 'car_radio', 'w'], ['IND_R', 'car_ind_r', 'g']];
const CSS = `
:root { --dash-h: calc(144 * var(--ui-s)); }
#dash { position: fixed; right: max(22px, var(--safe)); bottom: 32px; z-index: 5; box-sizing: border-box; width: calc(214 * var(--ui-s)); height: var(--dash-h);
  padding: calc(9 * var(--ui-s)) calc(13 * var(--ui-s)) 0; color: var(--ink); font-family: var(--font-ui); background: var(--glass); border-radius: var(--r-m);
  box-shadow: inset 0 0 0 1px var(--hair), 0 2px 8px rgba(0, 0, 0, .25); text-shadow: var(--shadow-text); pointer-events: none;
  opacity: 0; visibility: hidden; transform: translateY(10px); transition: opacity .5s ease, transform .5s ease, visibility 0s linear .5s; }
#dash.on { opacity: 1; visibility: visible; transform: none; transition: opacity .15s ease, transform var(--t-slide), visibility 0s; }
body:not(.playing) #dash { display: none; }
body.dash-on #hud-place { bottom: calc(44px + var(--dash-h)); }
#dash .dh-name { height: calc(14 * var(--ui-s)); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font: 600 calc(11 * var(--ui-s))/calc(14 * var(--ui-s)) var(--font-ui);
  letter-spacing: .09em; text-transform: uppercase; color: var(--ink-2); }
#dash .dh-tells { display: flex; justify-content: space-between; height: calc(16 * var(--ui-s)); margin-bottom: calc(2 * var(--ui-s)); }
#dash .dh-tells svg { width: calc(15 * var(--ui-s)); height: calc(15 * var(--ui-s)); fill: currentColor; color: rgba(255, 255, 255, .13); }
#dash .dh-tells svg.on { filter: drop-shadow(0 0 3px currentColor); }
#dash .dh-tells svg.on.g { color: #46d86a; } #dash .dh-tells svg.on.b { color: #5c9cff; } #dash .dh-tells svg.on.r { color: #ff5a48; }
#dash .dh-tells svg.on.a { color: #ffb02e; } #dash .dh-tells svg.on.w { color: #f2f2f2; }
#dash .dh-top { display: flex; align-items: center; height: calc(48 * var(--ui-s)); }
#dash .dh-gear { flex: none; box-sizing: border-box; width: calc(34 * var(--ui-s)); height: calc(34 * var(--ui-s)); border: 2px solid rgba(255, 255, 255, .88); border-radius: var(--r-s);
  font: 600 calc(21 * var(--ui-s))/calc(30 * var(--ui-s)) var(--font-title); text-align: center; text-shadow: none; box-shadow: 0 1px 3px rgba(0, 0, 0, .35); }
#dash .dh-gear.rev { color: #0c0e12; background: #fff; border-color: #fff; }
#dash .dh-speed { margin-left: auto; display: flex; align-items: baseline; gap: calc(5 * var(--ui-s)); }
#dash .dh-speed b { font: 700 calc(46 * var(--ui-s))/1 var(--font-title); letter-spacing: .01em; font-variant-numeric: tabular-nums; }
#dash .dh-speed small { font: 600 calc(13 * var(--ui-s))/1 var(--font-ui); letter-spacing: .08em; text-transform: uppercase; color: var(--ink-2); }
#dash .dh-row { display: flex; align-items: center; gap: calc(8 * var(--ui-s)); height: calc(17 * var(--ui-s)); margin-top: calc(6 * var(--ui-s)); }
#dash .dh-row .gl { flex: none; width: calc(16 * var(--ui-s)); height: calc(16 * var(--ui-s)); color: #fff; filter: drop-shadow(0 1px 1px rgba(0, 0, 0, .75)); }
#dash .dh-bar { position: relative; flex: 1 1 0; height: calc(7 * var(--ui-s)); background: var(--nd-track, rgba(8, 8, 10, .72)); box-shadow: 0 0 0 1px rgba(0, 0, 0, .55), 0 1px 3px rgba(0, 0, 0, .35); overflow: hidden; }
#dash .dh-bar i { position: absolute; inset: 0; transform-origin: 0 50%; background: var(--c); box-shadow: inset 0 1px 0 rgba(255, 255, 255, .28); will-change: transform; }
#dash .dh-fuel .dh-bar::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent calc(25% - 1px), rgba(0, 0, 0, .55) 0 25%, transparent 0 calc(50% - 1px), rgba(0, 0, 0, .55) 0 50%, transparent 0 calc(75% - 1px), rgba(0, 0, 0, .55) 0 75%, transparent 0); }
#dash .dh-fuel { --c: rgba(255, 255, 255, .86); }
#dash .dh-cond { --c: var(--good); } #dash .dh-cond.warn { --c: var(--accent-2); } #dash .dh-cond.bad { --c: var(--bad); }
#dash .dh-row.low { --c: var(--bad); }
#dash .dh-row.low i, #dash .dh-row.low .gl { animation: dh-pulse 1s ease-in-out infinite; }
#dash .dh-row.low .gl { color: var(--bad); }
@keyframes dh-pulse { 50% { opacity: .35; } }
#dash .dh-row em { display: none; flex: none; font: 600 calc(11 * var(--ui-s))/1 var(--font-ui); font-style: normal; letter-spacing: .07em; text-transform: uppercase; color: #ff8577; }
#dash .dh-row.low em { display: block; }
#dash .dh-radio { position: absolute; left: calc(12 * var(--ui-s)); top: calc(-9 * var(--ui-s)); max-width: 80%; display: none; align-items: center; gap: calc(4 * var(--ui-s)); padding: 0 calc(7 * var(--ui-s));
  height: calc(16 * var(--ui-s)); box-sizing: border-box; border-radius: var(--r-s); background: var(--glass-hi, rgba(30, 34, 40, .85)); box-shadow: inset 0 0 0 1px var(--hair);
  font: 600 calc(11 * var(--ui-s))/1 var(--font-ui); letter-spacing: .05em; text-transform: uppercase; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#dash .dh-radio.on { display: flex; }
#dash .dh-radio .gl { flex: none; width: calc(11 * var(--ui-s)); height: calc(11 * var(--ui-s)); color: #fff; }
`;

let el = null, style = null, offLang = null, on = false;
const E = {}, last = {};
function build() {
  style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  el = document.createElement('div');
  el.id = 'dash';
  el.innerHTML = `<div class="dh-name"></div><div class="dh-tells">${TELLS.map(([, g, c]) => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${GLYPHS[g]}"/></svg>`).join('')}</div>`
    + `<div class="dh-top"><span class="dh-gear"></span><span class="dh-speed"><b>0</b><small></small></span></div>`
    + `<div class="dh-row dh-fuel">${svg('fuel')}<span class="dh-bar"><i></i></span><em></em></div>`
    + `<div class="dh-row dh-cond">${svg('cond')}<span class="dh-bar"><i></i></span><em></em></div>`
    + `<div class="dh-radio">${svg('radio')}<span></span></div>`;
  document.body.append(el);
  const q = s => el.querySelector(s);
  Object.assign(E, { name: q('.dh-name'), tells: [...el.querySelectorAll('.dh-tells svg')], gear: q('.dh-gear'), kmh: q('.dh-speed b'), unit: q('.dh-speed small'), fuelRow: q('.dh-fuel'), fuel: q('.dh-fuel i'), condRow: q('.dh-cond'), cond: q('.dh-cond i'), radio: q('.dh-radio'), radioName: q('.dh-radio span') });
  for (const k in last) delete last[k];
  words();
  offLang = onLangChange(() => { words(); if (last.gear !== undefined) { const g = last.gear; last.gear = undefined; gear(g); } });
  return true;
}
// The words: the unit, the tags of low fuel and damage, and the rows' names for screen readers
function words() {
  E.unit.textContent = t('hud.dash.kmh');
  E.fuelRow.lastChild.textContent = t('hud.dash.fuel_low'); E.condRow.lastChild.textContent = t('hud.dash.cond_low');
  E.fuelRow.setAttribute('aria-label', t('hud.dash.fuel')); E.condRow.setAttribute('aria-label', t('hud.dash.cond')); E.gear.setAttribute('aria-label', t('hud.dash.gear'));
}
const ready = () => !OFF && typeof document !== 'undefined' && (el || build());
function gear(g) {
  if (g === last.gear) return;
  last.gear = g;
  const rev = g === 'R' || (typeof g === 'number' && g < 0);
  E.gear.textContent = rev ? t('hud.dash.reverse') : g === 'N' || g === 0 ? t('hud.dash.neutral') : String(g ?? '').toUpperCase();
  E.gear.classList.toggle('rev', rev);
}
const share = v => { v = +v; return Math.round((v > 1 ? 1 : v > 0 ? v : 0) * 200) / 200; };

// Show the dashboard (making it the first time)
export function show() {
  if (on || !ready()) return;
  on = true;
  el.classList.add('on'); document.body.classList.add('dash-on');
}
export function hide() {
  if (!on) return;
  on = false;
  el.classList.remove('on'); document.body.classList.remove('dash-on');
}
export const shown = () => on;
// The numbers of this frame; each is written only when what shows of it changes
export function update(s = {}) {
  if (!ready()) return;
  const k = Math.round(Math.abs(+s.kmh || 0));
  if (k !== last.kmh) { last.kmh = k; E.kmh.textContent = String(k); }
  if (s.gear !== undefined) gear(s.gear);
  if (s.tells !== undefined && (s.tells | 0) !== last.tells) {
    const m = s.tells | 0, was = last.tells | 0;
    last.tells = m;
    TELLS.forEach(([b], i) => { const on = !!(m & TELL[b]); if (on !== !!(was & TELL[b])) E.tells[i].classList.toggle('on', on); });
  }
  if (s.name !== undefined && s.name !== last.name) { last.name = s.name; E.name.textContent = String(s.name || ''); }
  if (s.radio !== undefined && (s.radio || '') !== (last.radio ?? '')) { last.radio = s.radio || ''; E.radioName.textContent = last.radio; E.radio.classList.toggle('on', !!last.radio); }
  if (s.fuel !== undefined) {
    const f = share(s.fuel);
    if (f !== last.fuel) { last.fuel = f; E.fuel.style.transform = `scaleX(${f})`; E.fuelRow.classList.toggle('low', f < FUEL_LOW); }
  }
  if (s.cond !== undefined) {
    const c = share(s.cond);
    if (c !== last.cond) {
      last.cond = c; E.cond.style.transform = `scaleX(${c})`;
      E.condRow.classList.toggle('warn', c < COND_WARN && c >= COND_BAD); E.condRow.classList.toggle('bad', c < COND_BAD); E.condRow.classList.toggle('low', c < COND_LOW);
    }
  }
}
// Gone from the page (a test; or the HUD swapped): the next show() makes it again
export function destroy() {
  hide(); offLang?.(); el?.remove(); style?.remove();
  el = style = offLang = null;
}
export const Dashboard = { show, hide, update, destroy, get shown() { return on; } };
