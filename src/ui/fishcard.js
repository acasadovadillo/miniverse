// The catch card (fishing.js card): the kind, its length and weight, a record or a trophy, and what to do with it: E keeps
// it, X held lets it go. Bottom centre, over the hotbar, for both interfaces; its CSS is here (the tokens of ui-glass).
// Per frame it compares two references; the text is written once per catch.
// And the fight by hand (fishing.js tug, ?forcejeo): a tension bar in the same place, with how much of the line is in under
// it; red near the top (it will snap), blue when slack (it will get off), amber edged while the fish runs. Written only when
// a value changes by a step; the words under it say what to do now (reel, ease off, let go).
import { t, onLangChange } from '../i18n.js';
import { chip, ring } from './frontend.js';
import { fishName, kgText, TUG } from '../fishing.js';
import { HOLD_X } from '../input.js';

const CSS = `
#fishcard { position: fixed; left: 50%; bottom: 150px; z-index: 6; transform: translate(-50%, 10px); min-width: 220px; padding: 12px 20px 10px; text-align: center; pointer-events: none;
  background: var(--glass, rgba(14, 16, 18, .72)); border: 1px solid var(--hair, rgba(255, 255, 255, .12)); border-radius: 10px; color: var(--ink, #f4f1ea); font-family: var(--font-ui, sans-serif); opacity: 0; transition: opacity .18s, transform .18s; }
#fishcard.on { opacity: 1; transform: translate(-50%, 0); }
#fishcard b { display: block; font: 500 24px/1.15 var(--font-title, sans-serif); letter-spacing: .02em; }
#fishcard i { display: block; font-style: normal; font-size: 17px; font-variant-numeric: tabular-nums; margin-top: 2px; }
#fishcard em { display: inline-block; font-style: normal; font-size: 13px; text-transform: uppercase; letter-spacing: .07em; color: var(--accent-2, #e8c67a); margin: 4px 6px 0; }
#fishcard p { margin: 9px 0 0; padding-top: 7px; border-top: 1px solid var(--hair, rgba(255, 255, 255, .12)); font-size: 14px; color: var(--dim, #b9b6ae); white-space: nowrap; }
#fishcard .chip { vertical-align: middle; margin: 0 6px 0 10px; }
#fishtug { position: fixed; left: 50%; bottom: 150px; z-index: 6; transform: translateX(-50%); width: min(260px, 60vw); padding: 9px 12px 7px; text-align: center; pointer-events: none;
  background: var(--glass, rgba(14, 16, 18, .72)); border: 1px solid var(--hair, rgba(255, 255, 255, .12)); border-radius: 10px; color: var(--dim, #b9b6ae); font: 13px/1.3 var(--font-ui, sans-serif); opacity: 0; transition: opacity .18s, border-color .12s; }
#fishtug.on { opacity: 1; }
#fishtug.run { border-color: var(--accent-2, #e8c67a); }
#fishtug .bar { position: relative; height: 10px; border-radius: 5px; overflow: hidden; background: linear-gradient(90deg, rgba(110, 160, 255, .3) 0 15%, rgba(255, 255, 255, .1) 15% 85%, rgba(255, 90, 70, .35) 85% 100%); }
#fishtug .fill { position: absolute; inset: 0; transform-origin: left; transform: scaleX(0); background: #e9e4d6; transition: background .12s; }
#fishtug.hot .fill { background: #ff6a55; }
#fishtug.hot { border-color: #ff6a55; color: #ffb0a0; }
#fishtug.slack .fill { background: #7fb0ff; }
#fishtug .got { height: 3px; margin-top: 5px; border-radius: 2px; transform-origin: left; transform: scaleX(0); background: #8fd18a; }
#fishtug small { display: block; margin-top: 5px; white-space: nowrap; }
`;
const STEPS = 60;   // (the bar moves in sixtieths: its style is written only when one is crossed)

export class FishCard {
  constructor(game) {
    this.game = game; this.card = null; this.holding = false;
    if (typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    const el = this.el = document.createElement('div');
    el.id = 'fishcard';
    el.innerHTML = '<b></b><i></i><span></span><p></p>';
    const words = () => Object.assign(document.createElement('s'), { style: 'text-decoration: none' });
    this.x = chip('X', true);   // (held: its ring)
    el.lastChild.append(chip('E'), words(), this.x, words());
    document.body.append(el);
    const tug = this.tug = document.createElement('div');
    tug.id = 'fishtug';
    tug.innerHTML = '<div class="bar"><div class="fill"></div></div><div class="got"></div><small></small>';
    this.fill = tug.querySelector('.fill'); this.got = tug.querySelector('.got'); this.tip = tug.querySelector('small');
    this.tugOn = false; this.tenQ = -1; this.gotQ = -1; this.look = ''; this.say = '';
    document.body.append(tug);
    onLangChange(() => { if (this.card) this.write(this.card); this.say = ''; });
  }
  frame() {
    const g = this.game, c = g.player && g.mode === 'play' ? g.fishing?.card || null : null, el = this.el;
    if (!el) return;
    if (c !== this.card) {
      this.card = c;
      if (c) this.write(c);
      el.classList.toggle('on', !!c);
    }
    const hold = !!c && c.x0 !== null;
    if (hold !== this.holding) { this.holding = hold; if (hold) this.run = ring(this.x, HOLD_X * 1000); else { if (c) this.run?.cancel(); this.run = null; } }
    this.tugFrame(g);
  }
  tugFrame(g) {
    const s = g.player && g.mode === 'play' ? g.fishing?.state : null, on = !!s && s.phase === 'fight' && !!s.tug, el = this.tug;
    if (on !== this.tugOn) {
      this.tugOn = on;
      el.classList.toggle('on', on);
      if (on) { this.say = ''; this.tenQ = this.gotQ = -1; }
    }
    if (!on) return;
    const tq = Math.round(s.ten * STEPS), gq = Math.round(s.got * STEPS);
    if (tq !== this.tenQ) { this.tenQ = tq; this.fill.style.transform = `scaleX(${tq / STEPS})`; }
    if (gq !== this.gotQ) { this.gotQ = gq; this.got.style.transform = `scaleX(${gq / STEPS})`; }
    const look = s.ten > TUG.red ? 'hot' : s.ten < TUG.low ? 'slack' : '';
    if (look !== this.look) { if (this.look) el.classList.remove(this.look); if (look) el.classList.add(look); this.look = look; }
    const run = s.run > 0.3;
    if (run !== el.classList.contains('run')) el.classList.toggle('run', run);
    // (what to do now, in words: written only when it changes)
    const say = look === 'hot' ? 'fish.tug.ease' : look === 'slack' ? 'fish.tug.reel' : run && s.str > 0.4 ? 'fish.tug.run' : 'fish.tug.tip';
    if (say !== this.say) { this.say = say; this.tip.textContent = t(say); }
  }
  write(c) {
    const el = this.el, [keep, free] = el.querySelectorAll('s'), tags = el.querySelector('span');
    el.querySelector('b').textContent = fishName(c.id);
    el.querySelector('i').textContent = t('fish.card', { cm: c.cm, kg: kgText(c.kg) });
    tags.textContent = '';
    for (const [on, key] of [[c.rec, 'fish.record'], [c.trophy, 'fish.trophy']]) if (on) { const e = document.createElement('em'); e.textContent = t(key); tags.append(e); }
    keep.textContent = t('fish.keep'); free.textContent = t('fish.release_hold');
  }
}
