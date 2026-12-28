// The survival icons (the owner, 2026-12-28: small icons that empty, as in DayZ, instead of GTA's bars): a bottle (thirst),
// an apple (hunger), a thermometer (the body's warmth), a drop (blood) and a cross (health), drawn for this game. Each one empties from the
// top, takes a colour by how bad it is (the CSS classes mid, low, cold and hot of its cell, index.html) and says which way
// it is going with little arcs: under it, falling; over it, rising; one to three, by how fast. ui/needsbar.js makes them,
// places them and decides when each shows; here only the drawing and how fast each need moves.
import { apagada } from '../opciones.js';

export const ICON_IDS = ['water', 'food', 'temp', 'blood', 'hp'];   // (left to right)
// [the outline, a line more over it] on a 24 × 24 box; the inside goes from TOP to TOP + TALL
const SHAPE = {
  water: ['M10 2.2h4v3c0 1.1 2.9 2 2.9 4.9V20a2 2 0 0 1-2 2H9.1a2 2 0 0 1-2-2v-9.9c0-2.9 2.9-3.8 2.9-4.9z', 'M9.6 2.2h4.8'],
  food: ['M12 7.6c1.3-1.1 3-1.6 4.6-1.3 2.9.5 4.4 3 4.2 6.2-.3 4.5-3 9-5.9 9-1.1 0-1.9-.6-2.9-.6s-1.8.6-2.9.6c-2.9 0-5.6-4.5-5.9-9-.2-3.2 1.3-5.7 4.2-6.2 1.6-.3 3.3.2 4.6 1.3z', 'M12 7.3c0-2.3.9-4 2.7-4.9'],
  temp: ['M9.4 4.6a2.6 2.6 0 0 1 5.2 0v8.5a5 5 0 1 1-5.2 0z', ''],
  blood: ['M12 2.3c3.7 4.5 6.6 8.2 6.6 12a6.6 6.6 0 0 1-13.2 0c0-3.8 2.9-7.5 6.6-12z', ''],
  hp: ['M9 2.8h6V9h6.2v6H15v6.2H9V15H2.8V9H9z', ''],
};
const TOP = 2.2, TALL = 19.8;
const arc = (up, i) => { const w = 7 - i * 1.7, d = i * 3.3; return up ? `M${12 - w} ${-1.6 - d}q${w} -3.2 ${2 * w} 0` : `M${12 - w} ${25.6 + d}q${w} 3.2 ${2 * w} 0`; };

// The cell of an icon: the drawing (a dark edge under it, so it is seen over snow and sky) and its caption
export function iconCell(id) {
  const [d, line] = SHAPE[id], two = p => `<path class="vi-e" d="${p}"/><path class="vi-o" d="${p}"/>`;
  let arcs = '';
  for (const up of [false, true]) for (let i = 0; i < 3; i++) arcs += `<g class="vi-a" data-a="${up ? i + 1 : -i - 1}">${two(arc(up, i))}</g>`;
  return `<div class="nd-ic nd-gone" id="nd-${id}"><svg viewBox="0 0 24 24"><clipPath id="vi-c-${id}"><rect x="0" y="${TOP}" width="24" height="24"/></clipPath>`
    + `<path class="vi-e vi-b" d="${d}"/>${line ? two(line) : ''}<path class="vi-f" d="${d}" clip-path="url(#vi-c-${id})"/><path class="vi-o" d="${d}"/>${arcs}</svg><span class="nd-cap"><b></b><small></small></span></div>`;
}
// Fill an icon's cell to v (0..1); its arcs, t (−3..3)
export function fillIcon(cell, v) { cell.querySelector('rect').setAttribute('y', (TOP + TALL * (1 - v)).toFixed(2)); }
export function trendIcon(cell, t) { for (const g of cell.querySelectorAll('.vi-a')) { const a = +g.dataset.a; g.style.display = t && Math.sign(a) === Math.sign(t) && Math.abs(a) <= Math.abs(t) ? 'inline' : ''; } }

// ---------- how bad and which way ----------
// The shares under which an icon turns yellow (red: needsbar.js LOW, where it also stays in sight)
export const MID = { water: 0.5, food: 0.5, hp: 0.7, blood: 0.8 };
export const BLOOD_LOW = 0.5, BLOOD_DEAD = 45;   // (wounds.js: at 45 % of the blood one dies; the drop is empty there)
const CORE = 37, SAMPLE = 1, KEEP = 20;          // (s between samples of what is measured, and how many)
const step = (x, a, b, c) => (x >= c ? 3 : x >= b ? 2 : x >= a ? 1 : 0);

export class Trends {
  constructor() { this.reset(); }
  reset() { this.s = []; this.at = 0; this.burnt = undefined; this.dried = undefined; this.t = { water: 0, food: 0, temp: 0, blood: 0, hp: 0 }; }
  // Once a second: g the game, val the shares now. this.t: id → −3..3
  update(g, val, T) {
    if (T < this.at) return;
    this.at = T + SAMPLE;
    const c = g.combat, n = g.needs || {}, b = g.body, w = c.wounds, now = { T, water: val.water, food: val.food, hp: val.hp, burn: c.burnt || 0, dry: n.dried || 0 };
    // (the game stood still, a pause or a load: what was measured before says nothing)
    if (this.s.length && T - this.s[this.s.length - 1].T > SAMPLE * 4) this.s.length = 0;
    this.s.push(now); if (this.s.length > KEEP) this.s.shift();
    const old = this.s[Math.max(0, this.s.length - 9)], far = this.s[0], dt = T - old.T, dl = T - far.T, t = this.t;
    if (dt < SAMPLE) return;
    // Hunger and thirst: rising, by what came in over the last seconds; falling, by the effort against that of standing still
    // (combat.burnt and needs.dried count it: the bars themselves fall in steps, one every couple of minutes)
    const rise = (id) => step(now[id] - old[id], 0.004, 0.07, 0.2);
    t.food = rise('food') || (c.survival && g.difficulty !== 'peaceful' && !(c.nutri?.sat > 0) && val.food > 0 ? -step((now.burn - old.burn) / dt / IDLE_BURN, 0.3, 1.7, 5) : 0);
    t.water = rise('water') || (val.water > 0 ? -step((now.dry - old.dry) / dt / IDLE_DRY, 0.3, 1.5, 3) : 0);
    // Health: over some twenty seconds, a share a minute
    const hp = dl > 3 ? (now.hp - far.hp) / dl * 60 : 0;
    t.hp = hp < 0 ? -step(-hp, 0.004, 0.04, 0.15) : step(hp, 0.004, 0.04, 0.15);
    // Blood: what the wounds lose a minute, or it comes back
    const bleed = w?.bleeding?.() || 0;
    t.blood = bleed > 0.02 ? -step(bleed, 0.02, 2, 5) : (w?.blood ?? 100) < 99.5 ? 1 : 0;
    // Warmth: the cold or the heat that weighs, or the way back to normal
    const cold = b?.weatherOn ? b.cold || 0 : 0, heat = b?.weatherOn ? b.heat || 0 : 0, core = w?.temp?.core ?? CORE;
    t.temp = cold > 0.35 ? -step(cold, 0.35, 0.6, 0.85) : heat > 0.35 ? step(heat, 0.35, 0.6, 0.85) : Math.abs(core - CORE) > 0.05 ? Math.sign(CORE - core) : 0;
  }
}
const IDLE_BURN = 4 / 150, IDLE_DRY = 4 / 120;   // (combat.js EXHAUST / IDLE, needs.js DRY / DRY_IDLE)

// The thermometer: { v 0..1 (0.55: normal), cls ('' | 'cold' | 'hot' | 'low'), core }; the worse of the weather on the body
// and its own temperature
export function warmth(g) {
  const b = g.body, core = g.combat?.wounds?.temp?.core ?? CORE;
  const stress = b?.weatherOn ? (b.heat || 0) - (b.cold || 0) : 0, dev = core < CORE ? (core - CORE) / 4 : (core - CORE) / 3;
  const x = Math.max(-1, Math.min(1, Math.abs(dev) > Math.abs(stress) ? dev : stress));
  return { v: 0.55 + x * (x < 0 ? 0.5 : 0.45), cls: Math.abs(x) >= 0.7 ? 'low' : x <= -0.35 ? 'cold' : x >= 0.35 ? 'hot' : '', core };
}
export const bloodOf = g => Math.max(0, Math.min(1, ((g.combat?.wounds?.blood ?? 100) - BLOOD_DEAD) / (100 - BLOOD_DEAD)));
// Which icons this game has not (the switches of src/opciones.js)
export const iconsOff = () => ({ water: apagada('sed'), temp: apagada('frio'), blood: apagada('heridas') });
