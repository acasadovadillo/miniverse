// The keys named in written texts, as the player has them (keymap.js): the list of Ajustes › Controles (index.html
// #s-controls: its <kbd> and the letters in its sentences) and any other sentence given to keyProse (hud.js hint). Nothing
// moved: the texts as written. Ctrl and Shift said as a modifier (Shift+R, «with Ctrl») stay: the browser's own, never moved
import { t, onLangChange } from '../i18n.js';
import { keyWord, onKeysChange } from '../keymap.js';

// A key named in a sentence: a capital letter alone (not A, I nor O, which are words; A in «A and D»), WASD, Space, Shift, Tab
const WORD = /(^|[^\p{L}\d'’°])(WASD|Espacio|Space|Shift|Tab|[B-HJ-NP-Z]|A(?= (?:and|y) D(?![\p{L}\d'’])))(?![\p{L}\d'’+°])/gu;
const wasd = () => { const k = [...'WASD'].map(keyWord); return k.join(k.every(x => x.length === 1) ? '' : ' '); };
const nameOf = k => (k === 'WASD' ? wasd() : keyWord(k));
export const keyProse = s => (typeof s === 'string' ? s.replace(WORD, (m, before, k) => before + nameOf(k)) : s);

const MODIFIER = /^(Shift|Ctrl|Alt)$/;
function walk(el, held) {   // (held: Ctrl and Shift named as modifiers held with another key)
  for (const n of el.childNodes) {
    if (n.nodeType === 3) { const s = keyProse(n.data); if (s !== n.data) n.data = s; continue; }
    if (n.nodeName !== 'KBD') { walk(n, held); continue; }
    const k = n.textContent;
    if (MODIFIER.test(k) && (held || n.nextSibling?.data?.startsWith('+'))) continue;
    const s = nameOf(k);
    if (s !== k) n.textContent = s;
  }
}
// The list again, from the texts as written (the language's, or index.html's own for a row of bare keys)
export function paintKeyTexts(root = document.getElementById('s-controls')) {
  for (const el of root?.querySelectorAll('dt, dd') || []) {
    const { i18n, i18nHtml } = el.dataset;
    if (i18n) { const s = keyProse(t(i18n)); if (el.textContent !== s) el.textContent = s; continue; }
    const html = i18nHtml ? t(i18nHtml) : (el.asWritten ??= el.innerHTML);
    el.innerHTML = html;
    if (i18nHtml) el.i18nHtml = html;   // (i18n.js applyDom: what it was made from)
    walk(el, i18nHtml === 'controls.drop');
  }
}
export function initKeyTexts() {
  paintKeyTexts();
  onKeysChange(() => paintKeyTexts());
  onLangChange(() => paintKeyTexts());
}
