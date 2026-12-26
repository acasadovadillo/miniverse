// The server's world. multijugador.py opens this same game in an invisible Chrome (?modo=servidor&pase=…) and,
// while the server is open, it runs the shared world even if no one plays, like a Minecraft
// server: it makes the time pass and the crops grow, moves the animals, receives the others' changes (and rejects
// those not theirs to make: see live.js), shares them out to everyone and saves the world, encrypted, in this browser
// every minute and on GitHub every few. It draws nothing and its character is not seen: it is a still spectator in the
// village.
//
// It makes itself known to the server with its pass (which only multijugador.py and this Chrome know) and the server
// gives it the world's key and the token to save it with. What happens (who comes in, the chat, if something fails)
// shows in the server's terminal. If someone was already running the world when it arrives, it asks them for it and
// takes over running it.
//
// The backups: each time it saves, it hands the server the encrypted world and the server keeps one every 15 minutes in
// backups/ (with retention by hours and by days) and the named fixed ones it is asked for (/backup, and automatically
// before /update and /restore). With /restore <backup> in the terminal it opens one: see restore.
import { Game } from './game.js';
import { Profile } from './accounts.js';
import { DATA_REPO, canWrite } from './github.js';
import { Settings } from './settings.js';
import { hud } from './ui/hud.js';
import { DEFAULT_LOOK } from './looks.js';
import { SPAWN } from './world/village.js';
import { runCommand } from './commands.js';
import { setFaultSink } from './faults.js';
import { unknownShared } from './livesync.js';
import { fromB64 } from './vault.js';
import { openShared, oursShared, emptyShared } from './worldversion.js';

const SAVE_EVERY = 60000;   // how often the world is saved (in this browser; on GitHub, at most every 3 minutes)
const HOST_WAIT = 3000;     // on arriving, how long it waits to know whether someone was already running the world
const RETRY = 5000;
const SYNC_LOG_EVERY = 10;  // (uploading to GitHub fails: it is said in the terminal on the second failure in a row and then every so many)
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function runServer() {
  const q = new URLSearchParams(location.search), url = q.get('servidor');
  Settings.load();
  const game = window.pueblo = new Game(document.getElementById('c'), { headless: true });
  const live = game.live;
  const log = text => { console.log(text); live.net?.sendServer({ t: 'log', text: String(text) }); };
  live.say = log;   // (the chat and what the game reports, to the server's terminal)
  hud.toast = log;
  setFaultSink(log);   // (a failure in any part of the world shows in the terminal; if it repeats, once a minute: see faults.js)
  document.title = 'Miniverse · mundo del servidor';

  // The keys: the server gives them on seeing the pass
  Profile.serverStart(q.get('pase'));
  let tunnel = null;
  live.onKeys = m => { tunnel = m.tunnel || null; Profile.serverKeys(m).then(key => { if (key && live.net) { live.net.key = key; live.up(); } }); };
  await live.connect(url);
  while (live.status !== 'on') await sleep(250);
  log('Con las claves del mundo: abriendo el mundo…');
  // (the uploads to GitHub that fail, in the terminal: an expired token or no connection do not go by silently)
  // (onSync also arrives with the first failure, which is not warned about yet: «saving again» only if it was said
  // before that it was not)
  let syncWarned = false;
  Profile.onSync = st => {
    if (!st) { if (syncWarned) log('Vuelve a guardarse en GitHub.'); syncWarned = false; return; }
    syncWarned = true;
    if (st.fails === 2 || st.fails % SYNC_LOG_EVERY === 0) log(`✗ ${st.what === 'world' ? 'El mundo' : 'Lo guardado'} no se sube a GitHub desde las ${new Date(st.since).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} (${st.fails} fallos seguidos): ${st.message}${st.kind === 'expired' ? ' Cambia el token en tu juego (Ajustes › Cuenta) y escribe /link.' : ''} Mientras, se guarda en este ordenador y en backups/.`);
  };
  // /restore: from now on, even if the world does not get to open (if GitHub's does not open, it is just what is
  // needed)
  let running = false, restoring = false;
  live.onServerRestore = m => restore(m, { game, live, log, running: () => running, stop: () => { restoring = true; } });
  // (if the admin has not come in yet, the others find the server by the address published here)
  if (tunnel) Profile.announce(tunnel).catch(e => log(`No se ha podido publicar la dirección del servidor: ${e.message}`));

  // The world: that of whoever was already running it (it asks them for it) or the most recent of what was saved (here
  // and on GitHub)
  let world = null;
  if ((await live.waitHost(HOST_WAIT)) && !live.host.server) {
    try { world = await live.requestWorld(); log(`Mundo recibido de ${live.host.name}: ahora lo lleva el servidor.`); }
    catch (e) { log(`${live.host.name} no ha dado el mundo (${e.message}): se abre el guardado.`); }
  }
  if (!world) world = await stored(log, live);
  if (!world || restoring) return;
  // (wherever it came from: whoever ran it, GitHub, this computer or a restored copy. Nothing is opened, so nothing is saved over it)
  // (one of before the Earth: a copy of it is kept first, in this browser, in backups/ and on GitHub; what is opened is the new one)
  if (!emptyShared(world)) {
    const before = !oursShared(world);
    if (before) log('El mundo guardado es el de antes de la Tierra: se guarda una copia y se pasa a la Tierra…');
    try { world = await openShared(world, { keep: () => Profile.keepWorldBefore(world, bytes => live.backup(bytes, 'antes-de-la-tierra')) }); }
    catch (e) { log(`✗ El mundo de antes no se ha podido pasar a la Tierra (${e.message}). Sigue guardado como estaba: no se abre ni se guarda nada encima.`); return; }
    if (before) log(`El mundo ya es la Tierra: ${world.report.chunks} trozos con cambios, ${world.report.patches} zonas con su suelo de antes. El de antes queda en backups/fijas/ como antes-de-la-tierra.`);
  }
  if (restoring) return;
  live.extraShared = unknownShared(world.shared);   // (what is from a newer version: it is saved again as it is)
  game.start({ ...(world.shared || {}), player: { name: 'Servidor', look: { ...DEFAULT_LOOK }, x: SPAWN.x, y: SPAWN.y, inside: false, view: 'back' }, gamemode: 'spectator' }, new Map(world.deltas || []));
  live.join(null, 'host');
  game.runHeadless();
  running = true;
  log(`El mundo está en marcha (${(world.deltas || []).length} trozos con cambios).`);
  // (to the server: it now runs the world. Until now it does not kick out the games with an older version, so that whoever
  // was running it could hand it over: see reference_version in multijugador.py. A server from before does not know it and
  // does nothing)
  live.net?.sendServer({ t: 'ready' });

  // Saving: every minute and when the server asks (/save-all, /stop); and a backup for it each time it uploads
  // (while restoring a backup, no longer: the current state would land on top of the restored one)
  const save = upload => (restoring ? Promise.resolve(null) : Profile.storeWorld(live.worldOf(game.snapshot(), game.world.deltas), { upload }));
  Profile.onWorldBytes = bytes => { if (!restoring) live.backup(bytes); };
  // A named fixed backup of the current world (/backup <name> in the terminal, and before /update)
  const keep = async name => { const bytes = !restoring && await Profile.worldBytes(live.worldOf(game.snapshot(), game.world.deltas)); if (bytes) live.backup(bytes, name); };
  live.onServerKeep = m => keep(String(m.name || 'copia')).catch(e => log(`✗ No se ha podido hacer la copia: ${e.message}`));
  game.onSave = () => {};   // (what a player's saved game would save: here the world is saved every minute)
  setInterval(() => { if (game.worldSaving !== false) save(false); }, SAVE_EVERY);   // (/save-off in the terminal stops it)
  // What comes from the terminal: a command (this world runs it, being op) or how it is going (/tps)
  live.onServerCmd = m => {
    if (m.t === 'tps') { const t = game.tps || {}; log(`Pasos por segundo: ${t.steps ?? '?'} de 60 (cada paso, ${(t.ms || 0).toFixed(2)} ms) · ${game.mobs.list.length} criaturas · ${live.others.filter(p => p.playing).length} jugando`); return; }
    if (typeof m.text === 'string' && m.text.startsWith('/')) Promise.resolve(runCommand(game, m.text, (text, kind) => log(kind === 'err' ? `✗ ${text}` : text))).catch(e => log(`Fallo: ${e.message}`));
  };
  const said = r => log(r ? 'Mundo guardado (también en GitHub).' : `Mundo guardado en este ordenador${r === false ? `, pero no en GitHub: ${Profile.lastError}` : ''}.`);
  live.onServerSave = () => save(true).then(said);
  // /update in the terminal: it saves and warns; the server closes this Chrome and opens it with what is published now
  // (keep: before, a fixed backup of the current world, «antes-de-<version>», in case the new version broke it)
  // (going back to a backup, no: there is nothing to save and, if it said «saved», the server would close it halfway
  // through restoring)
  live.onServerRestart = async m => { if (restoring) return; if (typeof m?.keep === 'string') await keep(m.keep).catch(() => {}); said(await save(true)); live.net?.sendServer({ t: 'saved' }); };
  // If the server is cut off or closed: it saves and, unless it is closing, starts again after a while
  live.onHostLeft = async why => {
    said(await save(true));
    live.net?.sendServer({ t: 'saved' });
    if (why !== 'stop') { log('Se ha cortado la conexión: vuelvo a empezar en unos segundos.'); setTimeout(() => location.reload(), RETRY); }
  };
}

// The most recent world of what is saved: this browser's copy or GitHub's. With neither, a new one. If GitHub's
// cannot be opened with this key, another one is not started on top: it warns (and, if this browser's copy does
// open, it is handed to the server as a fixed backup, so one can go back to it with /restore). Just back on a backup
// with /restore, this browser's is the good one even if GitHub does not let it save or its mundo.enc does not open
async function stored(log, live) {
  const local = await Profile.localWorld();
  const restored = local?.restored ? local : null;   // (it is removed with the first normal save: see worldOf in live.js)
  const useRestored = why => { log(`${why}: se abre la copia restaurada (${restored.restored.from}) de este ordenador; se subirá a GitHub en cuanto se pueda.`); return restored; };
  let warned = false;
  for (;;) {
    try {
      // (with a token that does not reach the repository, GitHub would say there is no world: it is checked first)
      if (!Profile.server.token || !(await canWrite(Profile.server.token, DATA_REPO))) {
        if (restored) return useRestored(`El token no puede guardar en ${DATA_REPO} (o GitHub no responde bien)`);
        if (!warned) log(`El token no puede guardar en ${DATA_REPO} (o GitHub no responde bien): lo intento cada poco. Si no se arregla, escribe /link en el terminal y entra con la cuenta del admin.`);
        warned = true;
        await sleep(RETRY * 3);
        continue;
      }
      const remote = await Profile.loadWorld();
      const w = [local, remote].filter(Boolean).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
      if (!w) log('Todavía no hay mundo guardado: empieza uno nuevo.');
      return w || { deltas: [], shared: {} };
    } catch (e) {
      if (e.wrongKey && restored) return useRestored(e.message.replace(/\.$/, ''));
      if (e.wrongKey) {
        const bytes = local && await Profile.serverCopyBytes();
        if (bytes) live.backup(bytes, 'copia-del-servidor');
        log(`${e.message}${bytes ? ` La copia de este ordenador sí se abre (guardada el ${dateOf(local.savedAt)}): queda en backups/fijas/ como copia-del-servidor; para seguir con ella, /restore copia-del-servidor ya.` : ''} Si el problema es la llave del servidor, escribe /link en el terminal y entra con la cuenta del admin.`);
        return null;
      }
      if (local) { log(`GitHub no responde (${e.message}): se abre la copia de este ordenador.`); return local; }
      log(`GitHub no responde (${e.message}): lo intento otra vez en unos segundos.`);
      await sleep(RETRY);
    }
  }
}

// /restore <backup> in the server's terminal: the server sends the backup (encrypted, as it saved it: it cannot open it)
// and this world makes it the good one. It has already sent those who were playing to the menu (and lets no one in until
// this is over): so no one runs the old world meanwhile nor hands it back to the server's world on returning. If the backup
// does not open, nothing is touched. If it opens: it stops saving, sends a fixed backup of the current world
// («antes-de-restaurar», so it can be undone), saves the backup as the current world (with today's date: so it beats all
// the others, this browser's, mundo.enc on GitHub and the admin's saved game) and starts again, now with it
const dateOf = t => (t ? new Date(t).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '?');
async function restore(m, { game, live, log, running, stop }) {
  const answer = (ok, text) => { log(text); live.net?.sendServer({ t: 'restored', ok }); };
  const name = String(m.name || 'copia');
  let w;
  try { w = await Profile.openWorldCopy(fromB64(String(m.d || ''))); }
  catch (e) { answer(false, `✗ No se puede restaurar ${name}: ${e.message}. El mundo sigue como estaba.`); return; }
  // (one of before the Earth is brought to it when the world starts again with it: runServer)
  stop();
  // (the current state, so it can be undone: the running world or, if it did not get to open, this browser's copy, which
  // may be newer than any in backups/ and is about to be replaced)
  const bytes = running() ? await Profile.worldBytes(live.worldOf(game.snapshot(), game.world.deltas)).catch(() => null) : await Profile.serverCopyBytes();
  if (bytes) live.backup(bytes, 'antes-de-restaurar');
  const { format, savedAt, by, restored, ...world } = w;
  const up = await Profile.storeWorld({ ...world, restored: { from: name, savedAt: savedAt || 0 } }, { upload: true });
  answer(true, `Copia ${name} (del ${dateOf(savedAt)}) guardada como el mundo de ahora`
    + (up ? ' (aquí y en GitHub)' : ` en este ordenador${up === false ? `; en GitHub no se ha podido (${Profile.lastError}): se sube en cuanto se pueda` : ''}`) + '. Vuelvo a abrir el mundo con ella…');
  setTimeout(() => location.reload(), 1500);
}
