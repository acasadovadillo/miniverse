// Nilo's refit catalogue on the screen (src/refit.js): a small panel on the left, the house in sight behind it. Three rows of
// swatches (the walls' paint, the doors' and shutters' trim, the roof: each a coloured square, or the roof's icon, with its name
// under it, and "as it is" first), the price and when it will be ready, and Order and Cancel. A click or a tap picks (nothing on
// hover: phones); Esc or Cancel close it. It is a .panel, so a finger on it does not turn the camera (mobile.js), and a click
// on it goes no further (no punch, no door)
import { t } from '../i18n.js';
import { pieceSprite } from '../build.js';
import { pieceIcon } from '../art/build.js';

const CSS = `
#refit-panel { position: fixed; left: var(--safe, 24px); top: 50%; transform: translateY(-50%); z-index: 40; width: min(430px, 44vw); max-height: calc(100vh - 24px); overflow: auto; box-sizing: border-box; padding: 12px 14px;
  background: rgba(16, 18, 22, .86); color: #eef0f2; border: 1px solid rgba(255, 255, 255, .12); border-radius: 10px; box-shadow: 0 6px 24px rgba(0, 0, 0, .35); font: 14px var(--font-ui, sans-serif); backdrop-filter: blur(8px); }
#refit-panel h4 { margin: 0 0 2px; font: 600 20px/1.15 var(--font-title, sans-serif); letter-spacing: .04em; }
#refit-panel > small { display: block; opacity: .72; margin-bottom: 8px; }
#refit-panel .rf-row { margin: 8px 0 0; }
#refit-panel .rf-row b { display: block; font-weight: 600; margin-bottom: 4px; }
#refit-panel .rf-sw { display: flex; flex-wrap: wrap; gap: 4px; }
#refit-panel .rf-sw button { display: flex; flex-direction: column; align-items: center; gap: 2px; width: 58px; padding: 3px 1px; border-radius: 6px; border: 1px solid transparent; background: transparent; color: inherit; font: 11px/1.1 var(--font-ui, sans-serif); cursor: pointer; }
#refit-panel .rf-sw button:hover { background: rgba(255, 255, 255, .08); }
#refit-panel .rf-sw button.on { border-color: var(--accent, #ffd479); background: rgba(255, 255, 255, .12); }
#refit-panel .rf-sw i { display: block; width: 30px; height: 30px; border-radius: 4px; border: 1px solid rgba(0, 0, 0, .5); background-size: cover; background-position: center; image-rendering: auto; }
#refit-panel .rf-sw span { max-width: 56px; font-size: 11px; line-height: 1.15; text-align: center; overflow-wrap: anywhere; }
#refit-panel .rf-quote { margin: 10px 0 8px; padding-top: 8px; border-top: 1px solid rgba(255, 255, 255, .1); }
#refit-panel .rf-btns { display: flex; gap: 8px; justify-content: flex-end; }
#refit-panel .rf-btns button { min-width: 96px; padding: 7px 14px; border-radius: 6px; border: 1px solid rgba(255, 255, 255, .25); background: rgba(255, 255, 255, .1); color: inherit; font: 600 14px var(--font-ui, sans-serif); cursor: pointer; }
#refit-panel .rf-btns button.go { background: var(--accent, #ffd479); color: #14171c; border-color: transparent; }
#refit-panel .rf-btns button:disabled { opacity: .4; cursor: default; }
body.big-text #refit-panel { font-size: 16px; }
@media (max-height: 480px) { #refit-panel { padding: 8px 10px; } #refit-panel h4 { font-size: 17px; } #refit-panel .rf-row { margin-top: 4px; } #refit-panel .rf-sw i { width: 24px; height: 24px; } }
`;
const AS_IS = 'repeating-linear-gradient(45deg, #d4d1c8 0 4px, #9a968c 4px 8px)';
const ROWS = [['wall', 'refit.walls'], ['trim', 'refit.trim'], ['roof', 'refit.roof']];
const icons = new Map();
const roofIcon = id => { if (!icons.has(id)) { let url = ''; try { url = pieceIcon(pieceSprite(id)).toDataURL(); } catch { /* (no canvas: the square stays plain) */ } icons.set(id, url); } return icons.get(id); };
let styled = null;

// R: the catalogue (src/refit.js Refit: choice, rows, pick, quote, quoteText, order, close). → { refresh(), remove() }
export function openRefitPanel(game, R) {
  if (!styled?.isConnected) { styled = document.createElement('style'); styled.textContent = CSS; document.head.append(styled); }
  const el = document.createElement('div');
  el.id = 'refit-panel'; el.className = 'panel';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', t('refit.title'));
  // (a click or a finger here is the panel's: not the game's, not the camera's)
  for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  const swatch = (cat, v, bg, label) => {
    const b = document.createElement('button'), sq = document.createElement('i'), name = document.createElement('span');
    b.type = 'button'; b.title = label; b.dataset.cat = cat; b.dataset.v = v === null ? '' : String(v);
    sq.style.background = bg;
    name.textContent = label;
    b.append(sq, name);
    b.onclick = () => R.pick(cat, v);
    return b;
  };
  const head = document.createElement('h4'), sub = document.createElement('small');
  head.textContent = t('refit.title'); sub.textContent = t('refit.sub');
  el.append(head, sub);
  const lists = {};
  for (const [cat, key] of ROWS) {
    const row = document.createElement('div'), title = document.createElement('b'), list = document.createElement('div');
    row.className = 'rf-row'; list.className = 'rf-sw';
    title.textContent = t(key);
    list.append(swatch(cat, null, AS_IS, t('refit.as_is')));
    for (const o of R.rows[cat]) { const icon = o.piece && roofIcon(o.piece); list.append(swatch(cat, o.v, icon ? `url("${icon}") center / cover no-repeat, ${o.hex || '#777'}` : o.hex, cap(o.label()))); }
    row.append(title, list);
    el.append(row);
    lists[cat] = list;
  }
  const quote = document.createElement('div'), btns = document.createElement('div'), go = document.createElement('button'), no = document.createElement('button');
  quote.className = 'rf-quote'; btns.className = 'rf-btns';
  go.type = no.type = 'button'; go.className = 'go';
  go.textContent = t('refit.order'); no.textContent = t('refit.cancel');
  go.onclick = () => R.order();
  no.onclick = () => R.close();
  btns.append(no, go);
  el.append(quote, btns);
  document.body.append(el);
  // Esc closes it (while playing: over the pause, the pause's)
  const onKey = e => {
    if (e.code !== 'Escape' || game.mode !== 'play') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) R.close();
  };
  addEventListener('keydown', onKey, true);
  const refresh = () => {
    for (const [cat] of ROWS) for (const b of lists[cat].children) { const on = b.dataset.v === (R.choice[cat] === null ? '' : String(R.choice[cat])); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    const Q = R.quote();
    quote.textContent = R.quoteText(Q);
    go.disabled = !Q.ok;
  };
  refresh();
  return { el, refresh, remove() { removeEventListener('keydown', onKey, true); el.remove(); } };
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
