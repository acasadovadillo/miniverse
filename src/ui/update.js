// The new-version notice: «Hay una versión nueva del juego: recarga la página» (there is a new version: reload the
// page), with a button that saves and reloads.
// It goes above everything (the menu and the game), like index.html's notice when the code does not arrive.
// later: whether it can be left for later (what is published, while playing alone); without it, one can only reload or
// close it and stay in the menu. reload: what the button does (save and reload)
import { t } from '../i18n.js';
const $ = id => document.getElementById(id);

export function showUpdateNotice({ detail = '', later = false, reload }) {
  let box = $('update-notice');
  if (!box) {
    box = document.createElement('div');
    box.id = 'update-notice';
    box.style.cssText = 'position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(10,8,6,.72)';
    box.innerHTML = '<div class="panel" style="max-width:460px;padding:18px 22px;text-align:center;color:var(--cream);font-size:18px">'
      + '<p style="margin:0;font-size:21px;color:var(--gold)">' + t('gui.update.new') + '</p>'
      + '<p id="update-detail" style="margin:10px 0 0;font-size:15px;line-height:1.35;color:var(--dim)"></p>'
      + '<div style="display:flex;gap:10px;justify-content:center;margin-top:14px;flex-wrap:wrap">'
      + '<button type="button" class="btn primary" id="update-reload" style="padding:8px 18px;font-size:18px;cursor:pointer">' + t('gui.update.reload') + '</button>'
      + '<button type="button" class="btn" id="update-later" style="padding:8px 18px;font-size:18px;cursor:pointer"></button></div></div>';
    document.body.append(box);
  }
  $('update-detail').textContent = detail;
  $('update-detail').hidden = !detail;
  $('update-later').textContent = t(later ? 'gui.update.later' : 'gui.update.close');
  const btn = $('update-reload');
  btn.disabled = false; btn.textContent = t('gui.update.reload');
  btn.onclick = async () => {
    btn.disabled = true; btn.textContent = t('gui.update.saving');
    try { await reload?.(); } catch (e) { console.error(e); }
    location.reload();
  };
  $('update-later').onclick = () => box.remove();
  document.exitPointerLock?.();   // (in first person, to be able to press the buttons)
  return box;
}
export const updateNoticeOpen = () => !!$('update-notice');
