// Ajustes › Controles, at the top: change the keys (keymap.js; the owner, 2026-12-12). One row per thing a key does, its key as
// a button: a click (or Enter on it) waits for the next key pressed (Esc: never mind); a key used by something else swaps
// with it. «Back to the usual keys» undoes them all. Made again when the keys or the language change.
import { t, onLangChange } from '../i18n.js';
import { BINDABLE, keyLabel, physOf, bind, resetKeys, keysMoved, onKeysChange, capture, canBind } from '../keymap.js';
import { Audio } from '../audio.js';

const CSS = `
#ct-bind { margin: 0 0 18px; }
#ct-bind .kb-grid { display: grid; grid-template-columns: 1fr auto; gap: 4px 14px; align-items: center; margin: 8px 0 10px; }
#ct-bind .kb-grid span { font: 500 14px/1.25 var(--font-ui); color: var(--ink-2); }
#ct-bind button.kb { min-width: 74px; padding: 4px 10px; font: 600 14px/1.2 var(--font-ui); color: var(--ink); background: var(--glass); border: 1px solid var(--hair); border-radius: 6px; cursor: pointer; }
#ct-bind button.kb.moved { border-color: var(--accent); }
#ct-bind button.kb.wait { background: var(--accent); color: #111; }
#ct-bind .kb-help { font: 500 13px/1.3 var(--font-ui); color: var(--ink-2); margin: 2px 0 0; }
#ct-bind .kb-reset { margin-top: 4px; padding: 5px 12px; font: 500 13px/1.2 var(--font-ui); color: var(--ink); background: var(--glass); border: 1px solid var(--hair); border-radius: 6px; cursor: pointer; }`;

export function initKeyBinds() {
  const box = document.getElementById('ct-bind');
  if (!box) return;
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  const paint = () => {
    box.textContent = '';
    const h = document.createElement('h3'); h.textContent = t('keys.title');
    const help = document.createElement('p'); help.className = 'kb-help'; help.textContent = t('keys.help');
    const grid = document.createElement('div'); grid.className = 'kb-grid';
    for (const [code, what, params] of BINDABLE) {
      const span = document.createElement('span'), b = document.createElement('button');
      span.textContent = t(what, params);
      b.className = 'kb' + (physOf(code) !== code ? ' moved' : ''); b.type = 'button'; b.textContent = keyLabel(code);
      b.addEventListener('click', e => {
        e.preventDefault();
        b.classList.add('wait'); b.textContent = t('keys.press');
        capture(phys => {
          if (phys && !canBind(phys)) { Audio.error?.(); b.title = t('keys.cant'); }
          if (phys && canBind(phys)) { bind(code, phys); Audio.ui?.('select'); }
          paint();
        });
      });
      grid.append(span, b);
    }
    box.append(h, help, grid);
    if (keysMoved()) {
      const r = document.createElement('button'); r.type = 'button'; r.className = 'kb-reset'; r.textContent = t('keys.reset');
      r.addEventListener('click', e => { e.preventDefault(); resetKeys(); });
      box.append(r);
    }
  };
  paint();
  onKeysChange(paint);
  onLangChange(paint);
}
