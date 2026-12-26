// Chat, como en Minecraft: T lo abre (o / con la barra ya escrita), Intro envía y Esc cierra.
// Lo que empieza por / es un comando (ver commands.js). Los mensajes se van apagando a los pocos segundos; con el
// chat abierto se ven todos los últimos.
import { hud } from './hud.js';
import { clearKeys } from '../input.js';
import { runCommand } from '../commands.js';

const $ = id => document.getElementById(id);
const FADE = 10000;   // milisegundos que un mensaje se queda a la vista con el chat cerrado

export function initChat(game) {
  const box = $('chat'), log = $('chat-log'), input = $('chat-input');
  let open = false;
  // On a phone the open chat keeps to what the on-screen keyboard leaves in sight (index.html, --vv-top and --vv-h)
  const vv = window.visualViewport, fit = () => {
    if (!open || !vv) return;
    box.style.setProperty('--vv-top', `${vv.offsetTop}px`); box.style.setProperty('--vv-h', `${vv.height}px`);
    log.scrollTop = log.scrollHeight;
  };
  vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);

  function say(text, kind = '') {
    const line = document.createElement('div');
    line.className = `chat-line ${kind}`;
    line.textContent = text;
    line.dataset.t = Date.now();
    log.append(line);
    while (log.children.length > 60) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    api.onLine?.();
  }
  setInterval(() => { const now = Date.now(); for (const l of log.children) { const age = now - l.dataset.t; l.classList.toggle('old', age > FADE); l.classList.toggle('gone', age > FADE + 700); } }, 500);

  // (the room it has changes with what is over it: the last messages stay in sight)
  new ResizeObserver(() => { if (!open) log.scrollTop = log.scrollHeight; }).observe(log);
  function show(prefix = '') {
    if (open || game.mode !== 'play' || hud.dialogOpen) return false;
    open = true;
    clearKeys();
    box.classList.add('open');
    input.value = prefix;
    input.focus();
    fit();
    log.scrollTop = log.scrollHeight;
    return true;
  }
  function hide() {
    if (!open) return;
    open = false;
    box.classList.remove('open');
    input.blur();
    if (document.body.classList.contains('mobile')) scrollTo(0, 0);   // (iOS may leave the page moved up when its keyboard goes)
  }
  function send(text) {
    if (!text.startsWith('/')) { say(`<${game.player?.name || 'Tú'}> ${text}`); game.live.chat(text); return; }   // (en directo, también a los demás)
    runCommand(game, text, say);
  }

  // Enter: what is written goes, and the chat shuts
  const submit = (text = input.value.trim()) => { hide(); if (text) send(text); };

  // The phone's Enter button: it must not take the focus from the field (its blur shuts the chat before anything is sent), so
  // the press is kept from the page; what was written then goes when the finger lifts, even if the chat did shut meanwhile
  const btn = $('chat-send');
  let written = null;
  for (const type of ['pointerdown', 'mousedown', 'touchstart']) btn.addEventListener(type, e => { e.preventDefault(); e.stopPropagation(); }, { passive: false });
  btn.addEventListener('pointerdown', () => { written = open ? input.value.trim() : null; });
  btn.addEventListener('pointerup', e => { e.preventDefault(); if (written !== null) submit(written); written = null; });
  btn.addEventListener('pointercancel', () => { written = null; });

  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === 'Escape') { e.preventDefault(); hide(); }
  });
  input.addEventListener('blur', hide);

  // history: the lines kept, oldest first (the pause's Brief tab); onLine: a new one came
  const api = {
    open: show, close: hide, say, onLine: null,
    get isOpen() { return open; },
    get history() { return [...log.children].map(l => ({ text: l.textContent, kind: l.className.replace('chat-line', '').replace(/\bold\b/, '').trim(), at: +l.dataset.t })); },
  };
  return api;
}
