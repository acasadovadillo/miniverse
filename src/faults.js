// Errors in sight. A failure in one part of the game (the garden, the animals, the weather…) must not stop the others
// nor stay hidden in the console: game.js isolates each system and reports here what fails, and the same for the loose
// errors of the page (a click, a network message, a promise). Here it is noted: the first time whole, with its stack;
// if it repeats, a summary per minute (a system that fails at every step keeps being tried, but does not flood the
// console). And it is seen: a discreet red dot at the bottom right (hovering, the last error; with a click, it is
// copied and hidden until something else fails) and a few lines in F3. In the server's world there is no screen: it
// goes to its terminal (server.js tells it where with setFaultSink); and the players' too (live.js sends them).
const REPEAT_MS = 60000;   // (how often it says how many times what was kept quiet has repeated)
const MAX_KINDS = 100;     // (the distinct ones remembered: so they do not grow without end)
const PER_PLACE = 3;       // (the distinct ones told whole from one same part per minute: the rest are counted)
const IGNORE = /^ResizeObserver loop|^Script error\.?$/;   // (browser warnings that are not game failures)

// `where|message without numbers` → { where, message, n: the times, quiet: those kept quiet since said, said, at, place,
// stack } (without numbers: «reading '17'» and «reading '18'» when reading the tile of a moving animal are the same
// failure)
const kinds = new Map();
const places = new Map();   // where → { at: since when it counts, told: the distinct ones told, quiet: those kept quiet }
const listeners = new Set();
let sink = null, el = null, shownAt = 0, dismissed = false, seq = 0;
// total: the failures since it was opened (or since resetFaults); kinds: how many distinct ones are remembered; last:
// the last one
export const faults = { total: 0, kinds: 0, last: null };

// The parts of the game, as whoever plays understands them (the code's name stays for F3, the report and the terminal)
const NAMES = {
  Stats: 'las estadísticas', Skills: 'las habilidades', TimeSystem: 'el paso de los días', Archery: 'el arco', Board: 'el tablón',
  Farm: 'el huerto', Ranch: 'la granja', Family: 'la familia', Fishing: 'la pesca', Wildlife: 'los animales del campo',
  Rest: 'el descanso', Crew: 'las barcas', Neighbors: 'los vecinos', Hunt: 'la caza', Combat: 'el combate', Mobs: 'las criaturas',
  Experience: 'la experiencia', Maps: 'los mapas', Explore: 'explorar', Collection: 'las colecciones', Achievements: 'los logros',
  Story: 'la historia', Steps: 'los primeros pasos', Live: 'jugar juntos', Gather: 'recoger', Music: 'la música',
  página: 'la página', promesa: 'una tarea en segundo plano', paso: 'el avance del juego', dibujo: 'el dibujo',
  apuntar: 'lo que se apunta', juego: 'el juego',
};
export function faultLabel(where) { return NAMES[String(where).split('.')[0]] || where; }

// Where else it is reported (the server's terminal): a function that receives the text
export function setFaultSink(fn) { sink = fn; }
// Who else wants to know about each distinct failure (live.js, for the server's terminal; the tests): fn(record)
export function onFault(fn) { listeners.add(fn); return () => listeners.delete(fn); }
// Starting to count again (the tests, in each one: a failure that already came up in another is told whole again)
export function resetFaults() { kinds.clear(); places.clear(); clearTimeout(flushT); flushT = null; faults.total = 0; faults.kinds = 0; faults.last = null; dismissed = false; if (el) el.hidden = true; }

// A failure. where: which part (e.g. 'Ranch.update'). logged: whether it has already come up in the console (the
// browser already shows the page's loose errors)
export function reportFault(e, where = 'juego', logged = false) {
  const err = e instanceof Error ? e : null;
  const message = String((err ? err.message : e?.message ?? e) || 'error sin mensaje').slice(0, 300);
  if (IGNORE.test(message) || err?.name === 'AbortError') return;
  const id = `${where}|${message.replace(/\d+(\.\d+)?/g, '#')}`, now = Date.now();
  let k = kinds.get(id);
  faults.total++;
  if (!k) {
    if (kinds.size >= MAX_KINDS) kinds.delete(kinds.keys().next().value);
    kinds.set(id, (k = { where, message, n: 0, quiet: 0, said: now, at: now, seq: 0, place: placeOf(err), stack: err?.stack || '' }));
    faults.kinds = kinds.size;
    dismissed = false;   // (something new: the dot comes back even if it had been hidden)
    // (a part that gives many distinct failures in a row: the first ones whole, and of the rest, how many, per minute)
    let pl = places.get(where);
    if (!pl || now - pl.at >= REPEAT_MS) places.set(where, (pl = { at: now, told: 0, quiet: 0 }));
    if (pl.told < PER_PLACE) {
      pl.told++;
      if (!logged) console.error(`[${where}]`, e);
      tell(`Fallo en ${where}: ${message.slice(0, 220)}${k.place}`);   // (the terminal cuts at 300)
    } else { pl.quiet++; later(); }
  } else { k.quiet++; later(); }
  k.n++; k.at = now; k.seq = ++seq; k.message = message;
  faults.last = { where, message, n: k.n, at: now, place: k.place, stack: err?.stack || k.stack };
  if (k.n === 1) for (const fn of listeners) try { fn(faults.last); } catch { /* (a listener that fails does not count: one must not enter a loop) */ }
  show(now, k.n === 1);
}

// The most recent distinct ones (for F3 and the report), the last one first
export function recentFaults(n = 4) { return [...kinds.values()].sort((a, b) => b.seq - a.seq).slice(0, n); }

// The text to copy: version, the last one with its stack and the other distinct ones (the first is usually the cause)
export function faultReport() {
  const l = faults.last;
  if (!l) return '';
  const version = typeof document !== 'undefined' && document.querySelector('meta[name="miniverse-version"]')?.content || '?';
  const others = recentFaults(MAX_KINDS).filter(k => !(k.where === l.where && k.message === l.message));
  return `Miniverse ${version} · ${new Date(l.at).toLocaleString()}\nFallo en ${l.where} (${l.n} ${l.n === 1 ? 'vez' : 'veces'}; ${faults.kinds} ${faults.kinds === 1 ? 'distinto' : 'distintos'}, ${faults.total} en total)\n${l.message}\n${l.stack}` +
    others.map(k => `\n\n— ${k.where} (${k.n} ${k.n === 1 ? 'vez' : 'veces'}, la última ${new Date(k.at).toLocaleTimeString()})\n${k.message}\n${k.stack}`).join('');
}

// What was kept quiet is told once a minute, also if it has already stopped failing (a short streak is not lost)
let flushT = null;
function later() { flushT ??= setTimeout(flush, REPEAT_MS); }
function flush() {
  flushT = null;
  const now = Date.now();
  for (const k of kinds.values()) if (k.quiet) {
    const text = `${k.where} sigue fallando: ${k.quiet} ${k.quiet === 1 ? 'vez más' : 'veces más'} en ${secs(now - k.said)} (${k.message.slice(0, 200)})`;
    console.warn(text);
    tell(text);
    k.quiet = 0; k.said = now;
  }
  for (const [where, pl] of places) if (pl.quiet) { tell(`${where}: ${pl.quiet} ${pl.quiet === 1 ? 'fallo distinto más' : 'fallos distintos más'} en el último minuto (sin contar aquí uno a uno)`); pl.quiet = 0; }
}

function secs(ms) { const s = Math.round(ms / 1000); return s < 120 ? `${s} s` : `${Math.round(s / 60)} min`; }
// The file and the line of src/ where it was thrown (the first entry of the stack that belongs to the game), to find it
// without the console
function placeOf(err) {
  const m = err?.stack && /\/src\/([\w/.-]+\.js):(\d+)/.exec(err.stack);
  return m ? ` (${m[1]}:${m[2]})` : '';
}
function tell(text) { try { sink?.(text); } catch { /* (if reporting it fails, it is not reported: one must not enter a loop) */ } }

// The red dot. With a failure per step it is called 60 times a second: the text is redone with each new failure, and
// with the repeated ones at most once a second (and on hovering, with the count up to date)
function show(now, fresh) {
  if (typeof document === 'undefined') return;
  if (!el) {
    el = document.getElementById('fault');
    el?.addEventListener('click', dismiss);
    el?.addEventListener('pointerenter', () => paint(Date.now()));
  }
  if (!el || dismissed) return;
  if (el.hidden) el.hidden = false;
  if (fresh || now - shownAt >= 1000) paint(now);
}
function paint(now) {
  const l = faults.last, more = faults.kinds - 1;
  if (!l || !el) return;
  shownAt = now;
  el.querySelector('span').textContent = `Algo ha fallado en ${faultLabel(l.where)}${l.n > 1 ? ` (${l.n} veces)` : ''}: ${l.message}${l.place}` +
    (more > 0 ? `\n(y ${more} ${more === 1 ? 'fallo distinto más' : 'fallos distintos más'}: en F3 y en lo que se copia)` : '') + '\nClic: copiar el error (para contarlo) y esconder el punto';
}
// Click: the report is copied and the dot is hidden until something different fails. It says whether it was copied or
// not
function dismiss() {
  dismissed = true;
  el.hidden = true;
  const text = faultReport();
  const say = msg => import('./ui/hud.js').then(m => m.hud.toast(msg)).catch(() => {});
  // (without permission, the clipboard may never answer: after 2 s it is taken as not copied)
  Promise.race([navigator.clipboard?.writeText(text) ?? Promise.reject(), new Promise((_, no) => setTimeout(no, 2000))])
    .then(() => say('Error copiado: pégalo en un mensaje para contarlo'))
    .catch(() => { console.log(text); say('No se ha podido copiar el error: está en F3 y en la consola'); });
}

// The page's loose errors (outside the loop) count too
if (typeof addEventListener === 'function') {
  addEventListener('error', e => reportFault(e.error || e.message, 'página', true));
  addEventListener('unhandledrejection', e => reportFault(e.reason, 'promesa', true));
}
