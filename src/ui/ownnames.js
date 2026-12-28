// Settings › Account › Car names: a file with your own makes and models, instead of the game's invented ones (src/brands.js).
// It stays in this browser: the others keep seeing theirs, and nothing of it is sent or saved in the world.
import { ownNames, setOwnNames, OWN_FILE_MAX } from '../brands.js';
import { t } from '../i18n.js';

export function namesSettings(box, head) {
  head(t('names.title'));
  const p = () => { const e = document.createElement('p'); e.className = 'note'; box.append(e); return e; };
  const button = (id, text) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.id = id; b.textContent = text; return b; };
  p().textContent = t('names.text');
  const msg = p(), file = document.createElement('input'), load = button('st-names', t('names.load')), off = button('st-names-off', t('names.off'));
  msg.setAttribute('role', 'status');
  // (no «accept»: the iPhone greys out the files whose kind it does not know, as those that come from a chat)
  file.type = 'file'; file.hidden = true; file.id = 'st-names-file';
  const say = (text, err = false) => { msg.textContent = text; msg.classList.toggle('err', err); off.hidden = !ownNames; };
  load.onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    const n = f.size > OWN_FILE_MAX ? 0 : setOwnNames(await f.text().catch(() => ''));
    say(n > 0 ? t('names.done', { n }) : t(n ? 'names.not_kept' : 'names.bad'), n <= 0);
  };
  off.onclick = () => { setOwnNames(); say(t('names.none')); load.focus(); };
  box.append(load, off, file);
  say(ownNames ? t('names.now', { n: ownNames }) : t('names.none'));
}
