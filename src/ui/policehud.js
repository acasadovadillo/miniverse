// The stars of the police on the screen (police.js), for both interfaces: five, those they want you with lit; they blink while nobody
// sees you (they are looking for you). On a computer under the money and the place, at the right; on a phone at the top, left of the
// minimap. Written only when something changes
import { t, onLangChange } from '../i18n.js';

const STAR = '<svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>';
const CSS = `
#stars { position: fixed; top: 56px; right: 18px; z-index: 6; display: none; gap: 3px; pointer-events: none; }
#stars.on { display: flex; }
#stars svg { width: 25px; height: 25px; fill: rgba(10, 12, 16, .5); stroke: rgba(255, 255, 255, .55); stroke-width: 1.4; filter: drop-shadow(0 1px 3px rgba(0, 0, 0, .6)); }
#stars svg.lit { fill: #ffffff; stroke: rgba(0, 0, 0, .55); }
#stars.look svg.lit { animation: stars-look .7s steps(2, jump-none) infinite; }
#stars.up svg.lit { animation: stars-up .5s ease-out; }
@keyframes stars-look { 0% { fill: #fff; } 100% { fill: rgba(255, 255, 255, .18); } }
@keyframes stars-up { 0% { transform: scale(1.7); } 100% { transform: none; } }
body.mobile #stars { top: 9px; right: calc(var(--ph-r, 12px) + var(--mm, 110px) + 12px); margin: 0; }
body.mobile #stars svg { width: 21px; height: 21px; }
body.big-text #stars svg { width: 30px; height: 30px; }
body:not(.playing) #stars { display: none; }
@media (prefers-reduced-motion: reduce) { #stars.look svg.lit { animation: none; fill: #b9c4d6; } #stars.up svg.lit { animation: none; } }
`;
export class PoliceHud {
  constructor(game) {
    this.game = game; this.n = 0; this.sig = '';
    document.head.append(Object.assign(document.createElement('style'), { textContent: CSS }));
    this.el = Object.assign(document.createElement('div'), { id: 'stars', innerHTML: STAR.repeat(5) }); this.el.setAttribute('role', 'status');
    document.body.append(this.el);
    onLangChange(() => { this.sig = ''; });
  }
  frame() {
    const P = this.game.police, n = this.game.player && P ? P.stars : 0, look = n > 0 && !P.seen && !P.busted, sig = `${n}${look ? 'l' : ''}`;
    if (sig === this.sig) return;
    const up = n > this.n; this.sig = sig; this.n = n;
    this.el.className = `${n ? 'on' : ''}${look ? ' look' : ''}${up ? ' up' : ''}`;
    [...this.el.children].forEach((s, i) => s.classList.toggle('lit', i < n));
    if (n) this.el.setAttribute('aria-label', t('police.stars', { n }));
  }
}
