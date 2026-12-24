// Pantallas: inicio de sesión, menú principal, creador de personaje y pausa.
import { initWindows } from './windows.js';
import { Profile } from '../accounts.js';
import { LOOK_OPTIONS, DEFAULT_LOOK } from '../looks.js';
import { barberStyles, barberBill, payBarber, applyMirror, applyRetouch, MIRROR_HIDES, RETOUCH_HIDES } from '../barber.js';
import { surgeryBill, surgeryFactor, paySurgery, ownHead, SURGEON_HIDES, SURGEON_OLD_HIDES } from '../surgeon.js';
import { tattooPrice, removePrice, tattooFactor, secondsOf, inkUses, INK as TATTOO_INK } from '../tattooist.js';
import { tattooRows, tattooState, shownInk, viewOf } from './tattoorows.js';
import { inkOf, withInk, spotOf } from '../tattoos.js';
import { CharacterPreview } from '../three/preview.js';
import { DualPreview, NEW_PAGES, NEW_SHOTS, newRows, newStyles, ensureMh, packMh, randomNew } from './creatornew.js';
import { openSave, openShared, oursSave, oursShared } from '../worldversion.js';
import { WORLD } from '../world/planet.js';
import { opcion, CREADOR_NUEVO } from '../opciones.js';
import { SPAWN } from '../world/village.js';
import { hud } from './hud.js';
import { Audio } from '../audio.js';
import { aimLock } from '../input.js';
import { initInventoryUI } from './inventory.js';
import { initCraftingUI } from './crafting.js';
import { openChestList } from './chestlist.js';
import { initChestUI } from './chest.js';
import { initLoadMeter } from './loadmeter.js';
import { BodyChip } from './bodychip.js';
import { reportFault } from '../faults.js';
import { initShopUI } from './shop.js';
import { initBizUI } from './shopadmin.js';
import { initTableUI } from './tablewin.js';
import { initJournalUI } from './journal.js';
import { initSettingsUI } from './settings.js';
import { Settings } from '../settings.js';
import { SHARED } from '../livesync.js';
import { GAME_VERSION, checkPublished } from '../version.js';
import { showUpdateNotice, updateNoticeOpen } from './update.js';
import { setNotice, syncNoticeText, expiryNoticeText, brokenNoticeText, showKeyCode, saveSettings } from './savesafety.js';
import { FE, alertBox, initMenuSounds, tabStrip, list, optionRow, legend, paneNav } from './frontend.js';
import { initMainMenu, initCredits, dateText, versionText } from './mainmenu.js';
import { initSingleMenu } from './singlemenu.js';
import { KeyArt } from './keyart.js';
import { initLoading } from './loading.js';
import { initPauseHub } from './pausehub.js';
import { initMapScreen } from './mapscreen.js';
import { useAccent, accentOf, ACCENTS, ACCENT_IDS } from './skin.js';
import { t, fmt, LANGS, getLang, onLangChange, applyDom, setAccountLang, accountLangOf, savedLang } from '../i18n.js';

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SCREENS = ['s-login', 's-menu', 's-single', 's-saves', 's-account', 's-creator', 's-credits', 's-pause', 's-shop', 's-settings'];
const AUTOSAVE_MS = 15000;
const CHEST_REACH = 4;   // (lo que se puede alejar uno de un cofre abierto)
const ADMIN_NAME = 'Alberto';   // (el dueño del mundo, que abre el servidor)
const PUBLISHED_EVERY = 5 * 60000;   // cada cuánto se mira si hay una versión nueva publicada (jugando o en el menú)
const PUBLISHED_FRESH = 2 * 60000;   // al entrar en el mundo, lo mirado hace menos de esto vale
const EXPIRY_EVERY = 60 * 60000;     // cada cuánto se mira si el permiso de guardado va a caducar (si se sabe cuándo)
const KEY_CODE_SEEN = 'pueblo-brotes:llave-codigo';   // (el número de la llave del mundo cuyo código ya ha visto el admin)


export function initMenus(game) {
  let wins = null;   // (las ventanas de la partida: se hacen más abajo)
  let hub = null;    // (the pause: src/ui/pausehub.js; made below)
  let settingsUI = null;   // (the settings: src/ui/settings.js; made below)
  let menu = null, credits = null, single = null;   // (the main menu, its credits and SINGLE PLAYER: src/ui/mainmenu.js, singlemenu.js; made below)
  game.closeWindows = () => wins?.closeAll();   // (an arrest: law.js)
  const loading = game.loading = initLoading(game);   // (the loading screen: src/ui/loading.js)
  const opened = {};   // what each front screen does when it is put in sight: it takes the keys (frontend.js)
  function show(id) {
    if (id !== 's-pause') hub?.shut();
    if (id !== 's-settings') settingsUI?.shut();
    if (id !== 's-credits') credits?.shut();
    if (id !== 's-single' && id !== 's-saves') single?.shut();
    if (id === 's-login' || id === 's-menu') { wins?.closeAll(); loading.abort(); }
    SCREENS.forEach(s => $(s).classList.toggle('show', s === id));
    document.body.classList.toggle('playing', !id);
    if (id && !game.player) KeyArt.start(); else KeyArt.stop();
    opened[id]?.();
  }
  const paintVersion = () => { for (const el of document.querySelectorAll('.fe-ver')) el.textContent = versionText(); };
  paintVersion();
  onLangChange(paintVersion);

  // ---------- Contraseñas: un ojo para verlas u ocultarlas ----------
  const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>';
  for (const input of document.querySelectorAll('.field input[type="password"]')) {
    const wrap = document.createElement('span'), eye = document.createElement('button');
    wrap.className = 'pw';
    eye.type = 'button'; eye.className = 'pw-eye';
    const paint = () => { const shown = input.type === 'text'; eye.innerHTML = shown ? EYE_OFF : EYE; const what = t(shown ? 'gui.login.hide' : 'gui.login.show'); eye.setAttribute('aria-label', what); eye.title = what; eye.setAttribute('aria-pressed', String(shown)); };
    eye.addEventListener('mousedown', e => e.preventDefault());   // (sin quitarle el foco al campo)
    eye.addEventListener('click', () => { input.type = input.type === 'password' ? 'text' : 'password'; paint(); });
    input.replaceWith(wrap);
    wrap.append(input, eye);
    paint();
    onLangChange(paint);
  }

  // ---------- Language: EN | ES in a corner of the login screen ----------
  // (Settings only opens after logging in: the first screen needs its own way to change it. The main menu has Settings,
  // so no corner picker there. A click is an explicit choice, saved like the one in Settings)
  const pickers = [];
  for (const id of ['s-login']) {
    const box = document.createElement('div'), mark = text => { const s = document.createElement('span'); s.textContent = text; s.setAttribute('aria-hidden', 'true'); return s; };
    box.className = 'lang-pick panel';
    box.setAttribute('role', 'group');
    box.dataset.i18nAttr = 'aria-label:gui.lang_picker.label';
    box.setAttribute('aria-label', t('gui.lang_picker.label'));
    box.append(mark('🌐'));
    Object.keys(LANGS).forEach((l, i) => {
      if (i) box.append(mark('|'));
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = l.toUpperCase(); b.lang = l; b.dataset.lang = l;
      b.title = l === 'en' ? t('lang.en.in_progress') : LANGS[l];
      if (l === 'en') b.dataset.i18nAttr = 'title:lang.en.in_progress';   // (applyDom keeps it in the current language)
      // (the language already shown does nothing: on automatic, clicking it must not turn it into a fixed choice)
      b.onclick = () => { if (l !== getLang()) Settings.setLang(l).finally(paintPickers); };
      box.append(b);
    });
    $(id).append(box);
    pickers.push(box);
  }
  function paintPickers() { for (const box of pickers) for (const b of box.querySelectorAll('button')) b.classList.toggle('on', b.dataset.lang === getLang()); }
  paintPickers();
  onLangChange(paintPickers);

  // ---------- Inicio de sesión ----------
  // Según el usuario hace falta su contraseña; la primera vez, además, su código de invitación (y repetir la
  // contraseña nueva); y para crear la cuenta de admin, su token de GitHub.
  let step = null, stepUser = '';
  // (renew: el admin cuyo token ya no acepta GitHub pega uno nuevo)
  const ROWS = { login: [], invite: ['lg-code-row', 'lg-pass2-row'], setup: ['lg-pass2-row', 'lg-token-row'], renew: ['lg-token-row'] };
  function setStep(s) {
    step = s;
    for (const id of ['lg-code-row', 'lg-pass2-row', 'lg-token-row']) $(id).hidden = !ROWS[s || 'login'].includes(id);
    $('lg-submit').dataset.i18n = s === 'setup' ? 'gui.login.submit_setup' : s === 'renew' ? 'gui.login.submit_renew' : 'gui.login.submit';
    applyDom($('lg-submit'));
    $('lg-pass').autocomplete = s === 'login' || !s || s === 'renew' ? 'current-password' : 'new-password';
    damagedBox(false);
  }
  function openLogin() {
    setStep(null);
    useAccent(null);
    for (const id of ['lg-pass', 'lg-pass2', 'lg-code', 'lg-token']) $(id).value = '';
    $('lg-err').textContent = '';
    $('s-login').classList.remove('out');
    show('s-login');
  }
  // The keys: ↑ ↓ go through the fields and the buttons, Enter logs in (from a field, the form's own; with nothing focused, as
  // when the browser has filled them in by itself, here too)
  const loginNav = paneNav($('login-form'), { skip: '.pw-eye' });
  opened['s-login'] = () => {
    if (FE.active() !== 's-login') FE.open('s-login', { root: true, sound: null, parts: [{ key(e) {
      const a = document.activeElement;
      if (/^(Enter|NumpadEnter|Space)$/.test(e.code) && a instanceof HTMLButtonElement) { if (!e.repeat) a.click(); return true; }   // (the language's, the eye's)
      if (/^(Enter|NumpadEnter)$/.test(e.code)) { if (!e.repeat && !$('lg-submit').disabled) $('login-form').requestSubmit(); return true; }
      return loginNav.key(e);
    } }] });
  };
  // (no keys card in the login's corner: the owner's call, everybody knows the arrows and Enter)
  $('lg-user').addEventListener('input', () => { if (step) { setStep(null); $('lg-err').textContent = ''; } });
  $('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const user = $('lg-user').value.trim(), pass = $('lg-pass').value, say = m => { $('lg-err').textContent = m; };
    if (!user) return say(t('gui.login.need_user'));
    if (!pass) return say(t('gui.login.need_password'));
    $('lg-submit').disabled = true;
    try {
      if (!step || stepUser !== user) {
        say(t('gui.login.searching'));
        const s = await Profile.check(user);
        stepUser = user;
        if (s === 'unknown') { setStep(null); return say(t('gui.login.unknown')); }
        setStep(s);
        if (s === 'invite') return say(t('gui.login.first_time'));
        if (s === 'setup') return say(t('gui.login.first_admin'));
      }
      say(t('gui.login.opening'));
      damagedBox(false);
      const err = step === 'invite' ? await Profile.activate(user, $('lg-code').value, pass, $('lg-pass2').value)
        : step === 'setup' ? await Profile.setup(pass, $('lg-pass2').value, $('lg-token').value)
        : step === 'renew' ? await Profile.renewToken($('lg-token').value)
        : await Profile.login(user, pass);
      if (err) {
        if (Profile.damaged) damagedBox(true);   // (la partida de GitHub no se abre: qué hacer, abajo)
        else if (Profile.needsToken) { setStep('renew'); $('lg-token').value = ''; }
        return say(err);
      }
      if (step === 'renew') $('lg-token').value = '';
      await loggedIn();
    } catch (err) { say(err.message); } finally { $('lg-submit').disabled = false; }
  });
  async function loggedIn() {
    Settings.useVolumes(Profile.data?.save?.volumes);   // (los volúmenes de tu partida)
    // (on automatic, the language of the account: one from before this version stays in Spanish; see i18n.js)
    await setAccountLang(accountLangOf(Profile.data?.save));
    // (the card fades; a game left or started meanwhile, or the session closed, is not this one's any more)
    const who = Profile.id;
    $('s-login').classList.add('out');
    if (Settings.v.motion !== 'reduced') await sleep(200);
    $('s-login').classList.remove('out');
    if (Profile.id !== who || !$('s-login').classList.contains('show')) return;
    openMenu();
    expiryCheck();
    keyReminder();
  }
  // La partida de GitHub no se puede abrir (¿dañada?): no se entra con una vacía (se subiría encima). Se ofrece la copia de
  // este navegador, si la hay, o buscar una anterior en el historial de GitHub; si no hay ninguna, empezar sin partida
  // (con un aviso). Lo elegido se sube encima de la dañada, que sigue en el historial de GitHub
  function damagedBox(open) {
    let box = $('lg-damaged');
    if (!open) { box?.remove(); return; }
    const d = Profile.damaged;
    if (!d) return;
    if (!box) { box = document.createElement('div'); box.id = 'lg-damaged'; $('lg-err').after(box); }
    box.replaceChildren();
    const say = m => { $('lg-err').textContent = m; };
    const button = (text, run, primary = false) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = primary ? 'btn primary' : 'btn'; b.textContent = text;
      b.onclick = async () => {
        for (const x of box.querySelectorAll('button')) x.disabled = true;
        try { await run(b); } catch (e) { say(e.message); } finally { for (const x of box.querySelectorAll('button')) x.disabled = false; }
      };
      box.append(b);
      return b;
    };
    const use = async choice => {
      say(t('gui.login.opening'));
      const err = await Profile.resolveDamaged(choice);
      if (err) return say(err);
      damagedBox(false);
      await loggedIn();
    };
    if (d.localAt !== null) button(d.localAt > 0 ? t('gui.login.damaged.local_at', { when: dateText(d.localAt) }) : t('gui.login.damaged.local'), () => use('local'), true);
    if (d.found) button(t('gui.login.damaged.github', { when: dateText(d.found.at) }), () => use('older'), d.localAt === null);
    else if (d.found === undefined) button(t('gui.login.damaged.search'), async b => {
      b.textContent = t('gui.login.damaged.searching');
      // (si falla, sin conexión o con un error de GitHub, se dice arriba y los botones vuelven a estar como antes)
      try { if (!(await Profile.findOlder())) say(t('gui.login.damaged.none')); }
      finally { damagedBox(true); }
    });
    if (d.localAt === null && d.found === null) button(t('gui.login.damaged.empty'), async () => { if (await alertBox({ title: t('gui.alert.empty_title'), text: t('gui.alert.empty_text') })) await use('empty'); });
  }

  // ---------- Main menu ----------
  // SINGLE PLAYER: the account's own games, each a character with its own world, without the server (singlemenu.js, slots.js).
  // MULTIPLAYER: the one shared world, with your one character there (the others, with the server open, even without the admin);
  // without a character yet, the creator first. The shared world's character is never removed from the menu, nor is there
  // another shared world to make.
  let currentSave = null;
  let entering = 0;   // (which entering this is: one left half done, or that failed, does nothing more)
  function openMenu() {
    localMode = false; slotId = null; live.local = false;
    // (si se sale a medias de algo a oscuras, un /tp lejos o al reaparecer, que el menú no se quede tapado: al volver a
    // jugar, play lo vuelve a tapar, y el salto viejo ya no destapa nada: ver Game.coverJump)
    $('fade').classList.remove('on');
    entering++;   // (an entering half done is this menu's no more)
    currentSave = Profile.data?.save || null;
    useAccent(currentSave);
    $('menu-msg').textContent = '';
    menu.busy(false);   // (al volver de jugar; sin servidor, los demás no pueden: lo dice paintLive)
    menu.use(currentSave, Profile.singles()[0] || null);
    show('s-menu');
    if (loading.enabled) KeyArt.preload();
    paintLive();
    findLive();
    publishedNewer(PUBLISHED_FRESH).catch(() => {});   // (para no esperar luego al pulsar Continuar: ver enter)
  }
  menu = game.mainMenu = initMainMenu({ pick: id => MENU[id]?.() });
  credits = initCredits({ onClose: () => { if (!hub?.isOpen) backToMenu('m-credits'); } });   // (from the pause, over it: pausehub.js)
  opened['s-menu'] = () => menu.open();
  game.toMainMenu = () => openMenu();   // (the tests)
  function backToMenu(id) { show('s-menu'); menu.focus(id); paintLive(); }
  const MENU = {
    'm-single': () => openSingle(),
    // (with your character there, in; the first time, the creator. There is no other way to the creator for the shared world)
    'm-multi': () => { currentSave = Profile.data?.save || null; if (currentSave) enter(); else openCreator('multi'); },
    'm-settings': () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); show('s-settings'); settingsUI.openScreen(); },
    'm-credits': () => { show('s-credits'); credits.open(); },
    'm-session': () => logOut(),
  };
  // ---------- SINGLE PLAYER ----------
  // A single-player game: a world of your own, without the server or anybody else, saved with your account
  // (Profile.storeSingle: its own file, slots.js). Nothing passes between it and the shared world or the other games. In it you
  // are op: the commands are yours. slotId: the one being played
  let localMode = false, slotId = null;
  single = game.singleMenu = initSingleMenu({
    show, games: () => Profile.singles(),
    onNew: () => openCreator('single'),
    onLoad: id => playSingle(id),
    onRemove: id => Profile.removeSingle(id),
    onRename: (id, title) => Profile.renameSingle(id, title),
    onClose: () => backToMenu('m-single'),
    copies: () => Profile.beforeCopies(), onCopy: (key, title) => backFromCopy(key, title),
  });
  opened['s-single'] = () => single.open();
  function openSingle(at = null) { show('s-single'); single.open(at); }
  // Opens one (ready: { save, deltas } of a game just made, without reading it back)
  async function playSingle(id, ready = null) {
    const mine = ++entering;
    single.say(t('gui.single.opening'));
    let g = ready;
    try { g ||= await Profile.openSingle(id); } catch (e) {
      if (mine === entering) single.say(t('gui.single.open_failed', { why: e.message === 'damaged' ? t('gui.single.damaged') : /^(missing|no such game)$/.test(e.message) ? t('gui.single.missing') : e.message }));
      return;
    }
    if (mine !== entering) return;
    // (a game of the world before the Earth: a copy of it is kept, it is brought here and kept as it is now, once; if anything of it
    // fails, it stays as it was: worldversion.js)
    try {
      if (g.stray) await Profile.keepBefore(id, g.stray.save, g.stray.deltas);
      const old = oursSave(g.save) ? null : g;
      if (old) { single.say(t('world.bringing')); await sleep(40); }
      g = await openSave(g.save, g.deltas, { keep: () => Profile.keepBefore(id, old.save, old.deltas) });
      if (old && !(await Profile.storeSingle(id, g.save, g.deltas))?.local) throw Object.assign(new Error(t('save.done.failed')), { toEarth: 'convert' });
    } catch (e) { console.error(e); if (mine === entering) single.say(notBrought(e)); return; }
    if (mine !== entering) return;
    single.say('');
    live.close();   // (out of the server while playing alone; back in the menu it is looked for again)
    localMode = true; slotId = id; live.local = true;
    loading.show(g.save).then(() => { if (mine === entering) play(g.save, g.deltas, null, null); });
  }
  // Entrar en el mundo: si alguien lo lleva, en el suyo; si no, lo lleva tu juego (con el servidor abierto, los
  // demás entran contigo). Sin servidor solo puede jugar el admin. En tu partida se guarda lo tuyo; el mundo, quien
  // lo lleva lo guarda para todos.
  // (why a game of before the Earth could not be brought here, in plain words)
  const notBrought = e => (e.toEarth ? t(`world.failed.${e.toEarth}`, { why: e.message }) : e.message);
  // Your own game as it has to be opened (land: the old land the world you enter keeps). The copy of the old one first
  async function bringMine(solo, land) {
    if (!oursSave(solo.save)) { $('menu-msg').textContent = t('world.bringing'); loading.say(() => t('world.bringing')); await sleep(40); }
    const r = await openSave(solo.save, solo.deltas, { land, keep: () => Profile.keepBefore('account', solo.save, solo.deltas) });
    $('menu-msg').textContent = '';
    return { save: r.save, deltas: r.deltas };
  }
  // A copy of a game of before the Earth, brought back as another game of LOAD GAME: nothing is written over
  async function backFromCopy(key, title) {
    const c = await Profile.openBefore(key);
    try { const r = await openSave(c.save, c.deltas, { keep: async () => {} }); return await Profile.newSingle(r.save, { deltas: r.deltas, title }); }
    catch (e) { throw new Error(notBrought(e)); }
  }
  async function enter() {
    let solo = { save: currentSave, deltas: new Map(Profile.data.deltas) };
    // (con una versión vieja no se entra a tocar el mundo de todos: ver version.js. Se mira también tras cada espera: el
    // saludo de un juego más nuevo puede llegar mientras)
    // (and one that was left, with Esc from the loading screen, is not gone on with)
    const mine = ++entering, left = () => mine !== entering;
    const stale = () => { if (left()) return true; if (live.newer === null) return false; live.unclaim(); loading.abort(); $('menu-msg').textContent = ''; outdatedNotice(live.newer); return true; };
    // What it is doing now: in the loading screen and in the menu under it
    const doing = (k, o) => { $('menu-msg').textContent = t(`gui.menu.enter.${k}`, o); loading.say(() => t(`gui.menu.enter.${k}`, o)); };
    menu.busy(true);
    try {
      if (stale()) return;
      $('menu-msg').textContent = t('gui.menu.enter.checking');
      const pub = await publishedNewer(PUBLISHED_FRESH);
      if (left()) return;
      if (pub) { $('menu-msg').textContent = ''; outdatedNotice(pub, true); return; }
      if (live.status === 'kicked') {
        // (te echaron: se vuelve a intentar entrar, y se espera a saber si ahora te deja)
        live.close(); await findLive();
        for (let i = 0; i < 40 && live.status === 'connecting'; i++) await sleep(150);
        if (left()) return;
      }
      // El servidor está abierto pero no te deja entrar (p. ej. mientras vuelve a una copia del mundo con /restore): no se
      // juega sin él, tampoco el admin, que llevaría el mundo de antes y lo guardaría encima del bueno
      if (live.status === 'kicked') throw new Error(live.error || t('gui.menu.enter.refused'));
      const on = live.status === 'on';
      if (!on && !Profile.admin) throw new Error(t('gui.menu.live.closed', { admin: ADMIN_NAME }));
      doing(on ? 'entering' : 'opening');
      await loading.show(currentSave, { what: () => t(`gui.menu.enter.${on ? 'entering' : 'opening'}`), others: on ? live.others.filter(p => p.playing && !p.server).map(p => p.name) : [], onLeave: leaveEntering });
      if (left()) return;
      if (on && !live.host?.playing && !(await live.claim()) && !left()) await live.waitHost();
      if (stale()) return;
      if (on && live.status !== 'on') throw new Error(live.error || t('gui.menu.enter.lost'));   // (te han echado o vetado mientras)
      if (on && live.host?.playing) {
        if (live.host.server) doing('entering'); else doing('entering_with', { name: live.host.name });
        const world = await live.requestWorld();
        if (stale()) return;
        if (!oursShared(world)) throw new Error(t('world.before_shared'));
        await openShared(world);
        solo = await bringMine(solo, world.shared?.oldLand);
        if (stale()) return;
        const { save, deltas } = live.enter(solo, world);
        play(save, deltas, solo, 'guest');
        return;
      }
      doing('opening');
      const world = await sharedWorld(solo);
      if (left()) return;
      solo = await bringMine(solo, world?.shared?.oldLand);
      if (left()) return;
      if (on && live.status !== 'on') throw new Error(live.error || t('gui.menu.enter.lost'));
      if (stale()) return;
      if (world) { loading.since(world.by, world.savedAt); const { save, deltas } = live.enter(solo, world); play(save, deltas, Profile.admin ? null : solo, on ? 'host' : null); }
      else { live.extraShared = {}; play(solo.save, solo.deltas, null, on ? 'host' : null); }   // (el admin, con el mundo de su partida)
    } catch (e) { if (!left()) { live.unclaim(); loading.abort(); menu.busy(false); $('menu-msg').textContent = notBrought(e); } } finally { if (!game.player && !left()) { loading.abort(); menu.busy(false); paintLive(); } }
  }
  // Esc in the loading screen, when the network takes long: back in the menu, and what was being waited for is forgotten
  function leaveEntering() {
    entering++;
    live.unclaim();
    loading.abort();
    $('menu-msg').textContent = '';
    menu.busy(false); menu.focus('m-multi'); paintLive();
  }
  // El mundo compartido como lo guardó la última vez quien lo llevaba. El admin, si el de su partida es más
  // reciente (o aún no se ha guardado aparte), juega con ese: null
  async function sharedWorld(solo) {
    let w;
    try { w = await Profile.loadWorld(); } catch (e) { throw new Error(t('gui.menu.enter.world_failed', { why: e.message })); }
    if (Profile.admin && (!w || (w.savedAt || 0) <= (solo.save.worldAt || 0))) return null;
    if (!w) throw new Error(t('gui.menu.enter.world_missing', { admin: ADMIN_NAME }));
    // (one of before the Earth: whoever runs it brings it here, its copy first)
    if (!oursShared(w)) { loading.say(() => t('world.bringing')); await sleep(40); }
    return openShared(w, { keep: () => Profile.keepWorldBefore(w) });
  }
  function logOut() { live.close(); Profile.logout(); setAccountLang(null); for (const id of ['sync', 'token', 'server-token', 'key-code', 'key-lost', 'local-broken']) setNotice(id, null); openLogin(); }
  // Settings › Account › Log out: playing, it asks, saves first and, if it could not be saved anywhere, stays
  let leaving = false;
  async function logOutFromSettings() {
    if (leaving) return;
    const g = game.player, id = Profile.id;
    let r = null;
    leaving = true;
    try {
      if (g) {
        if (!await alertBox({ title: t('gui.account.logout_title'), text: t('gui.account.logout_text'), yes: t('gui.menu.log_out') }) || !hub.isOpen || game.player !== g) return;
        r = await save({ upload: true });
        if (game.player !== g) return;   // (it ended meanwhile: the connection was lost)
        if (!r?.local && r?.remote !== true) { hud.toast(savedMsg(r), 'mal'); return; }
        game.end();
      } else {
        await Promise.race([flushSave(), sleep(3000)]);   // (on this computer it takes nothing; GitHub is not waited for longer)
        if (game.player || Profile.id !== id || !$('s-settings').classList.contains('show')) return;   // (gone elsewhere meanwhile)
      }
      logOut();
      if (r?.remote === false) $('lg-err').textContent = savedMsg(r);
    } finally { leaving = false; }
  }

  // ---------- Guardado seguro ----------
  // Si subir a GitHub falla dos veces seguidas, un aviso arriba con el motivo (y qué hacer), hasta que vuelve a ir
  const who = () => ({ admin: Profile.admin, adminName: ADMIN_NAME, user: Profile.name || Profile.id || '' });
  Profile.onLocalBroken = at => setNotice('local-broken', brokenNoticeText(at));   // (what was saved last on this computer could not be opened: chunksave.js)
  game.saveInfo = () => Profile.localInfo();
  Profile.onSync = st => setNotice('sync', syncNoticeText(st, who()), 'err');
  // Una semana antes de que caduque el permiso de guardado, si se sabe la fecha (ver tokenExpiry en github.js); y lo que
  // diga el servidor del token del mundo del servidor, que es el del admin (multijugador.py sí puede saber la fecha)
  function expiryCheck() { setNotice('token', expiryNoticeText(Profile.tokenExpires, who()), 'err'); }
  setInterval(() => { if (Profile.id) expiryCheck(); }, EXPIRY_EVERY);
  // (con el texto vacío, que ya está bien: se quita)
  game.live.onNotice = m => { if (Profile.admin && typeof m.text === 'string') setNotice('server-token', m.text.slice(0, 400) || null, 'err'); };
  // La llave del mundo (el admin): si no se puede abrir, se dice (y en Ajustes se recupera con el código); si se abre y
  // todavía no ha visto su código de recuperación, se le recuerda guardarlo
  // (al abrirse, e vacío: se quita el aviso y, si ya estaba conectado sin ella, se le da a la conexión)
  Profile.onWorldKeyError = e => {
    setNotice('key-lost', e || null, 'err');
    const net = game.live.net;
    if (!e) Profile.worldKey().then(k => { if (k && net && game.live.net === net && !net.key) { net.key = k; if (net.ready) game.live.up(); } }).catch(() => {});
    if ($('s-menu').classList.contains('show')) paintLive();
  };
  const seenCode = () => { try { return localStorage.getItem(KEY_CODE_SEEN); } catch { return null; } };
  async function keyReminder() {
    if (!Profile.admin || !(await Profile.worldKey())) return;
    const wid = Profile.worldKeyId();
    setNotice('key-code', wid && seenCode() !== wid ? t('save.key.remind') : null);
  }
  function codeSeen() {
    try { localStorage.setItem(KEY_CODE_SEEN, Profile.worldKeyId() || ''); } catch { /* (sin almacenamiento: se le recordará otra vez) */ }
    setNotice('key-code', null);
  }

  // ---------- Jugar juntos en directo ----------
  // El admin abre su servidor con multijugador.py, que abre el juego con ?servidor=…: su juego se conecta a
  // él como anfitrión y publica la dirección en GitHub. Los demás la buscan ahí al llegar al menú (o la traen
  // en el enlace) y, si el admin está jugando, pueden entrar con él.
  const live = game.live;
  const wsParam = name => (u => (u && /^wss?:\/\//.test(u) ? u : null))(new URLSearchParams(location.search).get(name));
  const LIVE_URL = wsParam('servidor');
  // (local: el servidor, en este mismo ordenador, cuando la pestaña la abre multijugador.py para que el juego del
  // admin le dé las claves al mundo del servidor; ver live.handOver)
  const LOCAL_URL = wsParam('local');
  let announced = null;
  async function findLive() {
    const url = LIVE_URL || (await Profile.liveServer().catch(() => null))?.url;   // (también el admin: si alguien juega, entra con él)
    if (LOCAL_URL && LOCAL_URL !== url && Profile.admin && await Profile.worldKey()) live.handOver(LOCAL_URL);
    if (!url) { live.close(); paintLive(); return; }
    await live.connect(url);
  }
  // El admin publica la dirección en cuanto su juego se conecta a su servidor (por el túnel, no en local)
  function announce() {
    const url = live.url;
    if (Profile.admin && live.status === 'on' && url?.startsWith('wss://') && announced !== url) { announced = url; Profile.announce(url).catch(() => { announced = null; }); }
  }
  // Mientras se está en el menú sin conexión, se vuelve a mirar de vez en cuando si el admin ha abierto su
  // servidor (cada vez que lo abre, la dirección es otra)
  setInterval(() => { if (Profile.id && !LIVE_URL && $('s-menu').classList.contains('show') && !['on', 'nokey', 'kicked'].includes(live.status)) findLive(); }, 30000);
  function paintLive() {
    const host = live.host, s = live.status, playing = live.others.filter(p => p.playing && !p.server).map(p => p.name);
    const who = { names: fmt.list(playing), n: playing.length }, say = (k, p) => t(`gui.menu.live.${k}`, p);
    let msg = '';
    if (s === 'kicked') msg = live.error;
    else if (s === 'on' && host?.server) msg = playing.length ? say('world_playing', who) : say('world');
    else if (s === 'on') msg = host?.playing ? say('playing', who) : say(Profile.admin ? 'open_admin' : 'open');
    else if (Profile.admin) {
      if (s === 'connecting') msg = say('connecting_admin');
      else if (s === 'error' && LIVE_URL) msg = say('error_admin', { why: live.error });
    } else {
      // Los demás solo pueden jugar con el servidor abierto: el mundo, el de todos, solo está ahí
      if (s === 'connecting') msg = say('connecting');
      else if (s === 'nokey') msg = say('nokey', { admin: ADMIN_NAME });
      else msg = say('closed', { admin: ADMIN_NAME });
    }
    if (live.serverOld && s === 'on') msg += ` ${live.serverOld}`;   // (al admin y a los op: ver live.checkVersion)
    if (Profile.admin && Profile.worldKeyError) msg = `${Profile.worldKeyError} ${msg}`.trim();   // (sin ella no se juega con los demás)
    menu.live(s === 'on' ? playing : [], !Profile.admin && s !== 'on' && s !== 'kicked' ? msg : '');   // (echado: al pulsar, se vuelve a intentar)
    const open = s === 'on';
    $('m-live').hidden = !msg;
    $('m-live').className = s === 'kicked' || (s === 'error' && Profile.admin) || (Profile.admin && Profile.worldKeyError) ? 'err' : open ? '' : 'wait';
    $('m-live-msg').textContent = msg;
  }
  live.onChange = () => { announce(); if ($('s-menu').classList.contains('show')) paintLive(); };
  // Si hay que salir del mundo compartido (se ha cortado la conexión, u otro ya lo llevaba), se guarda lo tuyo
  // (y, si lo llevabas y no es que otro lo llevara ya, el mundo) y se vuelve al menú
  live.onHostLeft = async (why, text) => {
    const r = await save({ upload: true, world: why !== 'conflict' });
    game.end();
    openMenu();
    const kept = t(r.remote === false ? 'gui.menu.left.kept_here' : 'gui.menu.left.kept');
    $('menu-msg').textContent = why === 'kicked' || why === 'stop' ? `${text} ${kept}` : `${t(why === 'outdated' || why === 'conflict' ? `gui.menu.left.${why}` : 'gui.menu.left.lost')} ${kept}`;
    if (why === 'outdated') outdatedNotice(live.newer);
  };
  // El servidor pide guardar ya (/save-all en su terminal); y cada vez que se sube el mundo, una copia para él
  live.onServerSave = () => save({ upload: true });
  Profile.onWorldBytes = bytes => live.backup(bytes);
  // Tu juego pasa a llevar el mundo (se ha ido quien lo llevaba): se guarda ya para todos. Y deja de llevarlo
  // porque llega el mundo del servidor: se guarda lo tuyo
  live.onHost = () => save({ upload: true });
  live.onYield = () => save({ upload: true });

  // ---------- Versión nueva ----------
  // Otro juego conectado (o el servidor) tiene una versión más nueva: se sale del mundo compartido (live.outdated) y se
  // pide recargar. Y cada pocos minutos, y al entrar en el mundo, se mira la versión publicada (una pestaña abierta
  // desde antes de publicar no se enteraría nunca). El botón guarda antes de recargar
  const reloadSaved = () => (game.player ? save({ upload: true }) : Promise.resolve());
  function outdatedNotice(v, published = false) {
    const detail = t('gui.update.detail', { how: published ? 'published' : 'peer', v: v || t('gui.update.new_v'), mine: GAME_VERSION || t('gui.update.old_v') })
      + ` ${t(game.player ? 'gui.update.saves' : 'gui.update.locked')}`;
    showUpdateNotice({ detail, later: !!game.player, reload: reloadSaved });
  }
  live.onOutdated = v => { if (!game.player || !live.joined) outdatedNotice(v); };   // (jugando, sale antes del mundo: ver onHostLeft)
  let published = { at: -Infinity, v: null }, told = null;
  async function publishedNewer(fresh = 0) {
    if (Profile.server) return null;
    if (performance.now() - published.at > fresh) published = { at: performance.now(), v: await checkPublished() };
    return published.v;
  }
  setInterval(async () => {
    if (document.visibilityState !== 'visible' || !Profile.id || updateNoticeOpen()) return;
    const v = await publishedNewer();
    if (v && v !== told) { told = v; outdatedNotice(v, true); }   // (una vez por versión: luego, al ir a entrar)
  }, PUBLISHED_EVERY);
  initMenuSounds(['s-login', 's-account', 's-creator', 'st-account']);
  // (a button clicked with the mouse does not keep the focus: Enter is still the screen's)
  for (const id of ['s-login', 's-creator']) $(id).addEventListener('click', e => { const b = e.target instanceof Element && e.target.closest('button'); if (e.detail && b) b.blur(); });

  // ---------- Creador de personaje ----------
  // (la vista previa es el mismo modelo en 3D que en el juego)
  const look = { ...DEFAULT_LOOK };
  // (the new creator of plan CR, creatornew.js, everyone's since P6; ?creador=viejo: the one of before. The mirror and the barber
  // keep their rows; the one retouch of a character of before, game.retouchOffer, has the new creator's face and body pages)
  const NEW = CREADOR_NUEVO;
  if (NEW) newStyles();
  // (the MakeHuman pack, ~6 MB the first time, asked for from the menu: on coming in to play the people are there at once; the
  // world server draws nobody up close and does not ask)
  if (NEW) setTimeout(() => { if (!Profile.server) import('../three/mh/ingame.js').then(m => m.mhData()).catch(e => console.warn('Miniverse: MakeHuman pack', e)); }, 3000);
  const preview = NEW ? new DualPreview($('cr-canvas')) : new CharacterPreview($('cr-canvas'));
  const newMode = () => NEW && (!mirror || mirror.retouch || mirror.surgeon);
  // Pages (Q and E, or their tabs): body and clothes, face and hair (on the face and the hair, the camera comes closer to the head). Each has
  // its rows, «Label ‹ Value ›» (frontend.js optionRow). They are made again each time it opens (buildRows): the mirror and the
  // barber leave some out, and the language may be another
  const PAGES = NEW ? NEW_PAGES : ['cuerpo', 'cara', 'pelo'];   // (gui.creator.page.*)
  const tabOf = id => tabs.btns[PAGES.indexOf(id)];
  let rows = [], L = null, page = 'cuerpo', colour = null, extra = null;   // colour: the player's own (0-7), or null, the one of the name (skin.js)
  const nameIn = $('cr-name');
  const tabs = tabStrip($('cr-tabs'), PAGES.map(id => ({ id, text: t(`gui.creator.page.${id}`), i18n: `gui.creator.page.${id}` })), { current: page, onPick: showPage });
  const rowOf = id => rows.find(x => x.id === id);
  function buildRows() {
    rows = [];
    const add = (pg, id, opt, o = {}) => { opt.el.dataset.row = id; rows.push({ id, page: pg, opt, el: opt.el, ...o }); };
    const look0 = (key, o) => ({ label: t(`gui.creator.row.${key}`), get: () => look[key], set: v => { look[key] = v; rebuild(); }, ...o });
    // (a choice with a name, or a colour: its swatches, and which one it is of how many)
    const named = (pg, key) => { const all = (key === 'hairStyle' && mirror?.styles) || LOOK_OPTIONS[key], text = v => t(`look.${key}.${v}`); add(pg, key, optionRow(look0(key, { values: all.map(([v]) => [v, text(v)]), other: text(all[0][0]) })), { key }); };
    const colours = (pg, key) => { const all = LOOK_OPTIONS[key]; add(pg, key, optionRow(look0(key, { colours: all, values: all.map((c, i) => [c, `${i + 1} / ${all.length}`]), other: '—' })), { key }); rowOf(key).el.classList.add('sw'); };
    // The name, written in its row; and the player's own colour, with the character to see it at once
    const nameEl = document.createElement('div'), nameText = document.createElement('span');
    nameEl.className = 'fe-opt cr-name'; nameText.textContent = t('gui.creator.name');
    nameEl.append(nameText, nameIn);
    nameEl.addEventListener('click', () => nameIn.focus());
    add('cuerpo', 'name', { el: nameEl, refresh() {}, key: () => false }, { hide: () => !!mirror?.barber });
    named('cuerpo', 'sex');
    extra = newMode() ? newRows({ add, look, rebuild, preview }) : null;
    if (extra) { extra.origins(); extra.body(); }
    if (!extra) colours('cuerpo', 'skin');   // (the new creator's tones are on its Skin page)
    named('cuerpo', 'outfit');
    colours('cuerpo', 'cloth');
    extra?.outer();
    add('cuerpo', 'accent', optionRow({ label: t('gui.creator.colour'), colours: ACCENTS, values: ACCENTS.map((_, i) => [i, t(`gui.settings.row.accent.${ACCENT_IDS[i]}`)]),
      get: () => accentOf(nameIn.value || Profile.name, colour), set: n => { colour = n; paintColour(); } }), { hide: () => !!mirror, desc: 'gui.settings.desc.accent' });
    rowOf('accent').el.classList.add('sw');
    if (extra) { extra.head(); extra.fine(); extra.skin(); }
    if (!extra) named('cara', 'eyeStyle');
    colours('cara', 'eyes');
    extra?.eye2();
    named('cara', 'brows');
    if (!extra) named('cara', 'nose');
    // (orejas, mofletes, boca y accesorio del pelo eran de los muñecos de antes: la persona de ahora no los dibuja. Siguen en
    // el look, guardado y por red, pero ya no se ofrecen)
    named('pelo', 'hairStyle');
    colours('pelo', 'hair');
    named('pelo', 'beard');
    extra?.hair();
    // The barber's services and the mirror's beard options: yes or no, with the price when there is one (paintMirror says
    // which, what is on and how much)
    for (const [win, id, run] of MARKS) {
      const m = { on: false, gone: true, text: '', price: document.createElement('b') };
      const opt = optionRow({ label: '', get: () => m.on, set: () => { run(); rebuild(); } });
      m.price.className = 'price'; opt.el.firstChild.after(m.price);
      opt.el.classList.add('mark');
      add('pelo', id, opt, { win, mark: m, hide: () => m.gone });
    }
    if (mirror?.tattoo) tattooRows({ add, M: mirror.tattoo, rebuild, look: aimTattoo });
    L = list($('cr-rows'), rows.map(x => ({ id: x.id, el: x.el })), { hover: 'move', start: -1, onFocus: row => { if (row.id !== 'name' && document.activeElement === nameIn) nameIn.blur(); $('cr-desc').textContent = rowOf(row.id).desc ? t(rowOf(row.id).desc) : ''; } });
    extra?.place(id => rowOf(id)?.el);
  }
  // Which rows are in sight: those of the page (at the barber's, the hair and the face together, without tabs: what is left of
  // the two fits one page) that this window has
  function paintRows() {
    for (const x of rows) {
      const here = mirror?.barber ? x.page !== 'cuerpo' : x.page === page;
      x.el.hidden = !here || (x.win && x.win !== (mirror ? (mirror.barber ? 'barber' : mirror.retouch ? 'retouch' : mirror.surgeon ? 'surgeon' : mirror.tattoo ? 'tattoo' : 'mirror') : null)) || !!(x.key && mirror?.hides.includes(x.key))
        || !!(mirror?.tattoo && x.win !== 'tattoo') || !!(mirror?.retouch && RETOUCH_HIDES.includes(x.id)) || !!(mirror?.surgeon && SURGEON_HIDES.includes(x.id)) || !!x.hide?.();
    }
    extra?.paint();
    L.settle();
  }
  function showPage(id) {
    page = id;
    if (document.activeElement === nameIn) nameIn.blur();
    paintRows();
    L.focus(rows.findIndex(x => !x.el.hidden));
    const near = id === 'cara' || id === 'pelo' || !!mirror?.barber || (newMode() && id !== 'cuerpo');
    preview.focus(newMode() ? NEW_SHOTS[id] : near ? 'face' : 'body');
    $('cr-stage').classList.toggle('near', near);
    $('cr-stage').classList.toggle('part', !!mirror?.tattoo);   // (a part of the body, cut at every side: its edges fade, creatornew.js)
  }
  // Back to the first of its pages
  function firstPage(id) { tabs.pick(id, { silent: true }); showPage(id); }
  function paintColour() { useAccent({ player: { name: nameIn.value || Profile.name }, ui: colour === null ? null : { accent: colour } }); rowOf('accent')?.opt.refresh(); }
  nameIn.addEventListener('input', () => { if (!mirror && colour === null) paintColour(); });
  nameIn.addEventListener('focus', () => L?.focusId('name'));
  nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') nameIn.blur(); });

  function rebuild() {
    if (mirror?.surgeon) ownHead(look, mirror.base);   // (the sex there and back: your own face, not a preset's to pay for)
    if (newMode()) ensureMh(look);
    preview.setLook(mirror ? mirrorLook() : look);
    if (mirror) paintMirror();
    for (const x of rows) x.opt.refresh();
    extra?.paint();
  }

  const pickOf = arr => arr[Math.floor(Math.random() * arr.length)];
  $('cr-random').onclick = () => {
    if (newMode()) { randomNew(look); rebuild(); return; }
    for (const [key, list] of Object.entries(LOOK_OPTIONS)) { if (mirror?.hides.includes(key)) continue; const v = pickOf(list); look[key] = Array.isArray(v) ? v[0] : v; }
    // Barba solo a veces (y no a las chicas), y casi siempre con mofletes
    if (!mirror) look.beard = look.sex === 'chico' && Math.random() < 0.4 ? pickOf(LOOK_OPTIONS.beard.slice(1))[0] : 'no';
    look.cheeks = Math.random() < 0.75;
    rebuild();
  };

  // Girar al personaje: poco a poco mientras se mantiene pulsado un botón de giro o la Z o la C del teclado, o arrastrando
  // sobre él. El texto dice hacia dónde mira (la más cercana de ocho direcciones).
  const SPIN = 2.4;                     // radianes por segundo
  let angle = 0, spin = 0;              // giro y hacia dónde gira ahora (-1, 0 o 1)
  const turnTo = a => {
    angle = a;
    preview.setAngle(angle);
    $('rot-label').textContent = t(`gui.creator.facing.${((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8}`);
  };
  const creatorOpen = () => $('s-creator').classList.contains('show');
  for (const [id, d] of [['rot-l', -1], ['rot-r', 1]]) {
    const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); spin = d; b.setPointerCapture?.(e.pointerId); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => { if (spin === d) spin = 0; });
    b.addEventListener('contextmenu', e => e.preventDefault());   // mantener pulsado en el móvil
  }
  const TURN = { KeyZ: -1, KeyC: 1 };
  // The keys of the creator: ↑ ↓ and ← → its rows, Q and E its pages, R at random, Enter finishes (a new character, asking
  // first), Esc and right click go back
  const creatorKeys = { key(e) {
    const a = document.activeElement, row = rows[L.index], enter = /^(Enter|NumpadEnter)$/.test(e.code);
    if ((enter || e.code === 'Space') && a instanceof HTMLButtonElement && $('s-creator').contains(a)) { if (!e.repeat) a.click(); return true; }   // (one that Tab got to)
    if (TURN[e.code]) { spin = TURN[e.code]; return true; }
    if (e.code === 'KeyR') { if (!e.repeat && !$('cr-random').hidden) $('cr-random').click(); return true; }
    if (enter) { if (!e.repeat) { if (row?.id === 'name' && !nameIn.disabled && !nameIn.value.trim()) nameIn.focus(); else finish(); } return true; }
    if (!tabs.el.hidden && tabs.key(e)) return true;
    if (row?.id === 'name' && e.code === 'Space') { if (!nameIn.disabled) { nameIn.focus(); nameIn.select(); } return true; }
    return /^(Arrow(Up|Down)|Key[WS])$/.test(e.code) ? L.key(e) : row?.opt.key(e) || false;
  } };
  async function finish() {
    if (!mirror && nameIn.value.trim() && !(await alertBox({ title: t('gui.creator.start_title'), text: t('gui.creator.start_text', { name: nameIn.value.trim() }), yes: t('gui.creator.start') }))) return;
    if (creatorOpen()) $('cr-start').click();
  }
  function paintCreatorKeys() {
    const I = (k, keys, o) => ({ keys, text: t(`gui.legend.${k}`), ...o }), out = [I('move', ['↑', '↓']), I('change', ['←', '→'])];
    if (!tabs.el.hidden) out.push(I('category', ['Q', 'E'], { touch: false }));   // (tapped on a phone: frontend.js legend)
    out.push(I('turn', ['Z', 'C']));
    if (!$('cr-random').hidden) out.push(I('random', ['R'], { onClick: () => $('cr-random').click() }));
    out.push({ keys: ['Enter'], text: $('cr-start').textContent, onClick: () => $('cr-start').click() }, I('back', ['Esc'], { onClick: () => FE.back() }));
    legend($('cr-legend'), out);
  }
  let crScreen = null;
  opened['s-creator'] = () => {
    if (!crScreen || crScreen.closed) {
      crScreen = FE.open('s-creator', { root: true, parts: [creatorKeys], keyup: e => { if (!e || spin === TURN[e.code]) spin = 0; }, onClose: () => { spin = 0; },
        back() { if (document.activeElement === nameIn) nameIn.blur(); else leaveCreator(); return true; } });
    }
    paintCreatorKeys();
    fit();
  };
  // The size of the preview: what its side of the screen leaves
  function fit() {
    if (!creatorOpen()) return;
    const box = $('cr-stage').getBoundingClientRect(), h = Math.max(200, Math.min(760, box.height - 66, box.width * 1.25));
    preview.resize(Math.round(h * 0.8), Math.round(h));
  }
  addEventListener('resize', fit);
  addEventListener('blur', () => { spin = 0; });
  let dragX = null;
  for (const cv of preview.canvases || [$('cr-canvas')]) {
    cv.addEventListener('pointerdown', e => { dragX = e.clientX; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (dragX === null) return; turnTo(angle + (e.clientX - dragX) * 0.012); dragX = e.clientX; });
    for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { dragX = null; });
  }

  // The mirror (at a basin) and the barber's window (barber.js): the creator's pages without starting anew. The mirror, free,
  // keeps the face, and shaves, tidies the beard and lets it grow or not; the hair (cut, style and colour) and the beard's
  // shape are Eusebio's, priced (Plan E §4.3, Decision 1a). The clothes change in the backpack. Growth grown meanwhile is
  // applied as the window opens (a hidden moment: body.js §2.5)
  let mirror = null;
  const toggle = k => () => { mirror[k] = !mirror[k]; };
  const MARKS = [
    ['barber', 'cut', toggle('cut')], ['barber', 'trim', toggle('trim')],
    ['mirror', 'shave', () => { mirror.act = mirror.act === 'shave' ? null : 'shave'; }], ['mirror', 'tidy', () => { mirror.act = mirror.act === 'tidy' ? null : 'tidy'; }], ['mirror', 'grow', toggle('grow')],
  ];
  const billEl = $('cr-bill');
  const bill = () => barberBill(game.player.look, look, mirror, game.rep?.buyFactor() ?? 1);
  // What the window would leave: the look chosen, with the growth that stays
  function mirrorLook() {
    const now = game.body?.applied, b = mirror.barber ? bill() : null, out = { ...look, wear: mirror.wear };
    const hair = now && !(b && b.cut) ? now.hair : 0, beard = now && !(b ? b.shave : mirror.act || !mirror.grow) ? now.beard : 0;
    if (!b && mirror.act === 'shave') out.beard = 'no';
    if (mirror.surgeon && look.sex === 'chica') out.beard = 'no';   // (what the surgeon leaves: surgeon.js paySurgery)
    if (hair) out.hairGrow = hair;
    if (mirror.tattoo) { out.wear = tattooWear(); return NEW && out.mh ? withInk(out, shownInk(mirror.tattoo)) : out; }
    if (beard && look.sex === 'chico') out.beardGrow = beard;
    if (NEW) ensureMh(out);   // (the new person: a look of before gets its first head, only in the picture)
    return out;
  }
  // The marks (pressed, with their prices), the bill and the button
  function paintMirror() {
    const mark = (id, on, text, price = '') => { const x = rowOf(id); x.mark.on = !!on; x.mark.price.textContent = price; x.el.firstChild.textContent = text; }, gone = (id, v) => { rowOf(id).mark.gone = v; };
    const grown = game.body?.applied, male = look.sex === 'chico', bearded = (look.beard || 'no') !== 'no';
    if (mirror.tattoo) {
      const b = tattooBill(), T = mirror.tattoo;
      billEl.textContent = !b.x ? t('tattoo.no_place') : [T.self ? t('tattoo.bill.ink', { n: b.ink }) : b.price ? t('barber.total', { n: b.price }) : t('surgeon.free'), t('tattoo.bill.time', { n: b.secs }), t('tattoo.bill.sore')].join('  ·  ');
      billEl.classList.toggle('poor', !!b.why);
      $('cr-err').textContent = b.why ? t(b.why) : '';
      setStartLabel(T.drop ? 'tattoo.go.off' : 'tattoo.go');
    } else if (mirror.surgeon) {
      // (the surgeon's bill: what each changed group costs, the total before paying, and whether you can afford it)
      const b = surgeonBill(), poor = b.total > game.money, free = surgeryFactor(game) === 0;
      billEl.textContent = b.lines.length ? [...b.lines.map(l => `${t('surgeon.line.' + l.id)}: ${free ? t('surgeon.free') : t('barber.price', { n: l.n })}`), free ? t('surgeon.free') : t('barber.total', { n: b.total })].join('  ·  ') : t('surgeon.nothing');
      billEl.classList.toggle('poor', poor);
      $('cr-err').textContent = poor ? t('surgeon.poor', { n: b.total }) : '';
      setStartLabel(b.lines.length ? (b.total ? 'surgeon.pay' : 'surgeon.operate') : 'gui.creator.done');
    } else if (mirror.barber) {
      const b = bill(), f = game.rep?.buyFactor() ?? 1, price = ask => t('barber.price', { n: barberBill(game.player.look, game.player.look, ask, f).total }), has = id => b.lines.some(l => l.id === id);
      mark('cut', mirror.cut || has('style'), t('barber.cut'), has('style') ? '' : price({ cut: true }));
      const stubble = !bearded && male && (grown?.beard || 0) > 0;
      gone('cut', false); gone('trim', !bearded && !stubble);
      mark('trim', mirror.trim || has('beard'), t(bearded ? 'barber.trim' : 'mirror.shave'), has('beard') ? '' : price({ trim: true }));
      billEl.textContent = [...b.lines.map(l => `${t('barber.line.' + l.id)}: ${t('barber.price', { n: l.n })}`), t('barber.total', { n: b.total })].join('  ·  ');
      billEl.classList.toggle('poor', b.total > game.money);
      $('cr-err').textContent = b.total > game.money ? t('barber.poor') : '';
      setStartLabel(b.total ? 'barber.pay' : 'gui.creator.done');
    } else {
      const some = bearded || (male && (grown?.beard || 0) > 0);
      gone('shave', !some); gone('tidy', !bearded || !male || !(grown?.beard > 0)); gone('grow', !male);
      mark('shave', mirror.act === 'shave', t('mirror.shave'));
      mark('tidy', mirror.act === 'tidy', t('mirror.tidy'));
      mark('grow', mirror.grow, t('mirror.grow'));
      tabOf('pelo').hidden = mirror.retouch || mirror.surgeon || (!some && !male);   // (no beard to see to: no tab; the retouch leaves the hair to the barber)
      if (tabOf('pelo').hidden && page === 'pelo') firstPage('cara');
    }
    paintRows();
  }
  game.onMirror = (mode = 'mirror') => {
    if (game.mode !== 'play' || !game.player) return false;
    // (retouch: the one of a character of before, its new face and body; the hair stays the barber's)
    // (surgeon: the surgeon's, surgeon.js: the same pages as the retouch, and the sex, priced)
    const self = mode === 'tattoo-self', tattoo = self || mode === 'tattoo';
    if (tattoo && (!NEW || !game.player.look?.mh)) return false;
    const barber = mode === 'barber', retouch = mode === 'retouch' && NEW, surgeon = mode === 'surgeon', hides = retouch || (surgeon && NEW) ? [] : surgeon ? SURGEON_OLD_HIDES : MIRROR_HIDES[barber ? 'barber' : 'mirror'];
    game.body?.applyGrowth();
    game.mode = 'mirror';
    const wear = { ...game.appearance().wear };
    if (barber && wear.cabeza?.id !== 'hijab') delete wear.cabeza;   // (the hat off, to see the hair; a hijab stays on)
    mirror = { wear, hides, barber, retouch, surgeon, cut: false, trim: false, act: null, grow: game.body?.beardGrows !== false, styles: barber ? barberStyles(game.player.look.hairStyle, game.player.look) : null };
    if (tattoo) mirror.tattoo = tattooState(inkOf(game.player.look), self);   // (a new tattoo, or one taken off: tattooist.js)
    Object.assign(look, DEFAULT_LOOK, game.player.look);
    if (look.mh) look.mh = JSON.parse(JSON.stringify(look.mh));   // (its own copy: the player's changes only when it is done)
    // (what the surgeon's bill is measured from: the look as the window shows it at first)
    if (surgeon) { if (NEW) ensureMh(look); mirror.base = JSON.parse(JSON.stringify(look)); }
    if (NEW) { preview.use('new'); for (const id of ['cabeza', 'ajuste', 'piel']) tabOf(id).hidden = !(retouch || surgeon); }   // (P4: the new person, its hair and beard)
    tabOf('pelo').hidden = retouch || surgeon;
    tabOf('cuerpo').hidden = !barber && !retouch && !surgeon && !tattoo;   // (the mirror: nothing on the body page is its own, only the name)
    if (typeof look.beard !== 'string') look.beard = look.beard ? 'completa' : 'no';   // (an old look's true)
    nameIn.value = game.player.name; nameIn.disabled = true;
    $('cr-random').hidden = barber || retouch || surgeon || tattoo;
    setTitle(tattoo ? (self ? 'tattoo.title.self' : 'tattoo.title') : barber ? 'barber.title' : retouch ? 'retouch.title' : surgeon ? 'surgeon.title' : 'mirror.title');
    setStartLabel('gui.creator.done');
    billEl.hidden = !barber && !surgeon && !tattoo;
    tabs.el.hidden = barber || tattoo; tabLabel('mirror.beard');
    $('cr-err').textContent = '';
    spin = 0; turnTo(0); buildRows(); rebuild();
    firstPage(retouch || surgeon || tattoo ? 'cuerpo' : 'cara');
    if (tattoo) aimTattoo();
    show('s-creator');
    return true;
  };
  // The tattooist's window: what is taken off to see the skin there (the shirt, and the trousers for a calf; a woman keeps her
  // undershirt, let down to under the arms), the place brought to the front, and what it costs, or takes, and why not
  function tattooWear() {
    const { bare } = viewOf(mirror.tattoo), out = { ...mirror.wear }, girl = look.sex === 'chica';
    for (const k of ['torso', 'encima', 'outer', 'manos', 'espalda', 'cabeza']) if (out[k]?.id !== 'hijab') delete out[k];   // (a hijab stays on, as at the barber's)
    if (girl) out.interiorArriba = { id: 'camiseta_interior', color: '#d8cfbe', low: true };   // (let down to under the arms: looks.js)
    if (bare === 'legs' || girl) { for (const k of ['piernas', 'pies', 'calcetines']) delete out[k]; out.interiorAbajo = { id: 'calzoncillos', color: '#5a5248' }; }   // (and for her too: trousers would cut into its tail)
    else out.piernas ||= { id: 'pantalon', color: look.pants || '#4a3a2a' };
    return out;
  }
  function aimTattoo() { const v = viewOf(mirror.tattoo); preview.focus(v.shot); turnTo(v.angle); }
  function tattooBill() {
    const T = mirror.tattoo, x = T.drop ? T.list.find(q => spotOf(q) === T.drop) : T.draft, f = tattooFactor(game);
    if (!x) return { x: null, price: 0, secs: 0, ink: 0, why: '' };
    const price = T.self ? 0 : T.drop ? removePrice(x, f) : tattooPrice(x, f), ink = T.self && game.gamemode !== 'creative' ? inkUses(x) : 0;
    return { x, price, ink, secs: secondsOf(x), why: price > game.money ? 'tattoo.poor' : ink > (game.inv?.count(TATTOO_INK) || 0) ? 'tattoo.no_ink' : '' };
  }
  const surgeonBill = () => surgeryBill(mirror.base, look, surgeryFactor(game));
  function setTitle(key) { const h = document.querySelector('#s-creator h2'); h.dataset.i18n = key; applyDom(h); }
  function tabLabel(key) { tabOf('pelo').dataset.i18n = key; applyDom(tabOf('pelo')); }
  // Back to the creator as it is for a new character (also when the game ended with one of these windows open)
  function leaveMirror() {
    mirror = null;
    nameIn.disabled = false; $('cr-random').hidden = false;
    setTitle('gui.creator.title');
    setStartLabel('gui.creator.start');
    billEl.hidden = true;
    tabs.el.hidden = false; tabOf('pelo').hidden = false; tabOf('cuerpo').hidden = false; tabLabel('gui.creator.page.pelo');
    if (NEW) { preview.use('new'); for (const id of ['cabeza', 'ajuste', 'piel']) tabOf(id).hidden = false; }
  }
  // The basin (E on a lavabo, game.placedAction): wash your face and hands (body.washFace, src/body.js) or look in the
  // mirror, asked like the bed's menu. Without Body, or with ?cuerpo=0 (no dirt to wash), straight to the mirror as
  // before. With something in the arms the wash is refused (both hands are needed); the mirror is not
  // On tap (a pipe from a well, src/pipes.js): its water runs while washing, and thirsty, a drink from the tap is asked too
  game.onBasin = async o => {
    if (game.mode !== 'play' || !game.player || game.busy || hud.dialogOpen) return;
    const body = game.body;
    if (!body || body.off?.surface || typeof body.washFace !== 'function') { game.onMirror?.(); return; }
    const P = game.pipes, at = o && P?.onTap(o) ? P.tapAt(o) : null, drink = !!at && P.thirsty();
    // (dirty clothes: "Wash your clothes" too, laundry.js; it comes last before Nothing, so the others keep their place)
    const L = game.laundry, clothes = !!o && !!L?.canWash({ o });
    game.busy = true;
    let pick;
    try { pick = await hud.ask(game.player.name, t('body.basin.q'), [t('body.wash_face'), t('body.mirror'), ...(drink ? [t('pipes.drink')] : []), ...(clothes ? [t('laundry.wash')] : []), t('body.basin.nothing')]); }
    finally { game.busy = false; }
    if (!game.player || game.mode !== 'play') return;   // (the game ended or a window took over meanwhile)
    const wash = drink ? 3 : 2;
    if (pick === 0 && !game.carry?.refuse()) { P?.flow(o, 3); body.washFace(); }
    else if (pick === 1) game.onMirror?.();
    else if (pick === 2 && drink) { game.needs.drinkAt(at.x, at.y); if (game.needs.drinking) P.flow(o, 1, () => !!game.needs.drinking); }
    else if (pick === wash && clothes) L.start({ o });
  };
  // (the start button says "Done" at the mirror: through its data-i18n key, so a language switch keeps it right)
  function setStartLabel(key) { const b = $('cr-start'); b.dataset.i18n = key; applyDom(b); if (creatorOpen()) paintCreatorKeys(); }
  const closeMirror = async apply => {
    const p = game.player, barber = mirror.barber, surgeon = mirror.surgeon;
    if (apply && mirror.tattoo) {
      // (asked before she starts, since it stays; it begins as the window shuts, and you keep your seat)
      const m = mirror, T = m.tattoo, b = tattooBill();
      if (b.x) {
        if (b.why) { Audio.error(); $('cr-err').textContent = t(b.why); return; }
        if (!(await alertBox({ title: t(T.drop ? 'tattoo.ask_off' : 'tattoo.ask'), text: t(T.drop ? 'tattoo.ask_off_text' : 'tattoo.ask_text', { n: b.secs }), yes: t(T.drop ? 'tattoo.go.off' : 'tattoo.go') }))) return;
        if (mirror !== m || !game.player) return;   // (the window or the game went meanwhile)
        leaveMirror(); resume();
        const why = game.tattoo.begin(T.drop ? { drop: T.drop } : { add: T.draft, self: T.self });
        if (why) { Audio.error(); if (p.pose?.kind === 'sit') game.rest.stand(); }
        return;
      }
    }
    const tattoo = !!mirror.tattoo;
    if (tattoo) { /* nothing chosen, or left: nothing changes */ } else if (apply && surgeon) {
      // (the total, asked before anything is taken; not enough coins: said, and the window stays; nothing changed: it just closes)
      const m = mirror, b = surgeonBill();
      if (b.lines.length) {
        if (b.total > game.money) { Audio.error(); $('cr-err').textContent = t('surgeon.poor', { n: b.total }); return; }
        if (b.total && !(await alertBox({ title: t('surgeon.confirm_title'), text: t('surgeon.confirm_text', { n: b.total, list: fmt.list(b.lines.map(l => t('surgeon.line.' + l.id).toLocaleLowerCase())) }), yes: t('surgeon.pay') }))) return;
        if (mirror !== m || !game.player) return;   // (the window or the game went meanwhile)
        if (paySurgery(game, look, m.base)) { Audio.error(); $('cr-err').textContent = t('surgeon.poor', { n: b.total }); return; }
        Audio.craft(); save();
        game.neighbors?.surgeryDone?.();
      }
    } else if (apply && barber) {
      // (not enough coins: the window says so and stays, nothing changes)
      if (payBarber(game, look, mirror)) { Audio.error(); $('cr-err').textContent = t('barber.poor'); return; }
      Audio.craft(); save();
    } else if (apply && mirror.retouch) {
      applyRetouch(game, look); Audio.craft(); save();
    } else if (apply) {
      applyMirror(game, look, mirror); save();
    }
    leaveMirror();
    if ((barber || surgeon || tattoo) && p?.pose?.kind === 'sit') game.rest.stand();   // (up from the chair)
    resume();
  };
  const leaveCreator = () => { if (mirror) closeMirror(false); else if (creatorFor === 'single') openSingle('sg-new'); else { openMenu(); menu.focus('m-multi'); } };
  $('cr-back').onclick = leaveCreator;
  $('cr-start').onclick = async () => {
    if (mirror) { closeMirror(true); return; }
    const name = nameIn.value.trim();
    if (!name) { $('cr-err').textContent = t('gui.creator.need_name'); return; }
    // A new character starts from scratch
    const save = { world: WORLD, player: { name, look: { ...look, ...(NEW && look.mh && { mh: packMh(look.mh) }) }, x: SPAWN.x, y: SPAWN.y, inside: false, view: 'back' }, lang: savedLang(), ...(colour !== null && { ui: { accent: colour } }) };
    // SINGLE PLAYER: a new game, with its world from scratch (the same map: nothing of any other game), and into it
    if (creatorFor === 'single') {
      if (creating) return;
      creating = true;
      let id;
      try { id = await Profile.newSingle(save, { upload: false }); } catch (e) { $('cr-err').textContent = e.message; return; } finally { creating = false; }   // (it goes up to GitHub as the game starts: play)
      if (!creatorOpen()) return;
      playSingle(id, { save: { ...save }, deltas: new Map() });
      return;
    }
    // MULTIPLAYER, the first time: your character in the shared world (the world is the one there is)
    await Profile.store(save, new Map(), { upload: true });
    // Se entra en el mundo; sin servidor, los demás dejan el personaje listo para cuando esté abierto
    openMenu();
    if (Profile.admin || live.status === 'on') enter();
    else $('menu-msg').textContent = t('gui.menu.ready', { admin: ADMIN_NAME });
  };

  // for: 'single' (a new single-player game) or 'multi' (your character in the shared world, the first time)
  let creatorFor = null, creating = false;
  function openCreator(forWhat = 'multi') {
    if (mirror) leaveMirror();
    creatorFor = forWhat;
    nameIn.value = Profile.name || '';
    colour = Number.isInteger(currentSave?.ui?.accent) ? currentSave.ui.accent : null;   // (yours: a new character keeps it, unless another is chosen)
    $('cr-err').textContent = '';
    spin = 0;
    turnTo(0);
    if (NEW) preview.use('new');
    buildRows();
    rebuild();
    paintColour();
    firstPage('cuerpo');
    show('s-creator');
  }

  // Vista previa animada: camina en el sitio (y gira mientras se mantiene pulsado)
  let last = 0;
  (function animate(t) {
    const dt = Math.min(0.25, (t - last) / 1000 || 0);
    last = t;
    if (creatorOpen()) {
      if (spin) turnTo(angle + spin * SPIN * dt);
      preview.render(t);
    }
    requestAnimationFrame(animate);
  })(0);

  // ---------- Partida ----------
  // Guarda la partida (el jugador y los cambios del mundo), cifrada en este ordenador y, si se pide o hace
  // rato de la última vez, también en GitHub. Devuelve { local, remote } (remote: null si no tocaba subirla).
  // world: si tu juego lleva el mundo compartido, guardarlo también para todos (y, el admin, marcar en su partida
  // cuándo, para saber luego cuál es más reciente)
  const save = async (o = {}) => {
    const r = await saveNow(o);
    if (r?.local || r?.remote) hub?.saved();
    return r;
  };
  const saveNow = async ({ upload = false, world = true, whole = false } = {}) => {
    if (!game.player || !Profile.id) return { local: false, remote: null };
    if (localMode) return Profile.storeSingle(slotId, game.snapshot(), game.world.deltas, { upload, whole });   // (a single-player game: its own file, slots.js)
    const snap = game.snapshot(), deltas = game.world.deltas, hosting = world && !live.guest && (live.role === 'host' || Profile.admin);
    if (hosting && game.worldSaving !== false) Profile.storeWorld(live.worldOf(snap, deltas), { upload });   // (/save-off en el terminal lo para)
    // (si el mundo lo lleva otro o vienes de fuera, en tu partida se guarda lo tuyo, con tu mundo de siempre)
    if (live.solo) { const g = live.guestSave(snap, deltas); return Profile.store(g.save, g.deltas, { upload, whole }); }
    return Profile.store({ ...snap, worldAt: hosting ? Date.now() : Profile.data?.save?.worldAt }, deltas, { upload, whole });
  };
  game.onSave = () => save();
  // solo y role: jugando con los demás, tu partida de siempre (si no guardas el mundo en ella) y si lo llevas tú
  function play(data, deltas, solo = null, role = null) {
    show(null);
    // (si la partida no se puede abrir, se vuelve al menú diciendo por qué, en vez de quedarse parado)
    $('fade').classList.add('on');   // (a oscuras hasta que el suelo de alrededor esté hecho: se calcula en otro hilo)
    hub?.reset();
    live.entering = role;   // (ranch.reset: in a world somebody else runs, the horses' locks are true and stay)
    useAccent(data);
    const ticket = loading.starting();
    try { game.start(data, deltas); loading.started(); }
    catch (e) { console.error(e); $('fade').classList.remove('on'); live.unclaim(); game.end(); openMenu(); $('menu-msg').textContent = t('gui.menu.enter.open_failed', { why: e.message }); return; }
    finally { live.entering = null; }
    // (destapa esta entrada, salvo si mientras tanto otro ha tapado por su cuenta, un /tp lejos o morir, o se ha salido:
    // entonces destapa él; ver Game.coverJump)
    const mine = game.covers;
    // (what it waits for always ends; and if it went wrong, uncovered all the same)
    (async () => game.view3d.whenReady?.(2000))().catch(e => reportFault(e, 'menus.whenReady')).then(() => loading.ready(ticket, () => { if (game.covers === mine) hud.fade(false); offerRetouch(); tellEarth(); }));
    if (role && live.net) live.join(solo, role);
    if (role === 'host' || (!role && Profile.admin) || localMode) save({ upload: true });   // (que el mundo quede guardado para los demás cuanto antes)
  }

  setInterval(() => { if (game.mode === 'play' && game.player) save(); }, AUTOSAVE_MS);
  const savedMsg = r => (r.remote ? t('save.done.both') : r.local ? (r.remote === false ? t('save.done.not_github', { why: Profile.lastError }) : t('save.done.here')) : t('save.done.failed'));
  addEventListener('pagehide', () => { if (game.player) save({ upload: live.role === 'host', whole: true }); });   // (quien lleva el mundo, lo sube ya: los demás lo necesitan)
  glRescue();

  // The graphics card lost the picture (the browser reset it: the screen goes white, as the user saw, 2026-11-30). engine.js
  // restored() makes it all again when the browser gives it back; if it does not within LOST_WAIT s, or it is lost again soon
  // after, the game is saved and the page loaded again (once every RESCUE_GAP: if it keeps happening, a button instead)
  function glRescue() {
    const LOST_WAIT = 4000, AGAIN = 90000, RESCUE_GAP = 180000, KEY = 'miniverse-gl-rescue';
    const canvas = game.view3d?.renderer?.domElement;
    if (!canvas) return;
    let lostAt = 0, restoredAt = 0, timer = null, box = null;
    const note = (text, button) => {
      if (!box) { box = document.createElement('div'); box.id = 'gl-lost'; box.style.cssText = 'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#14161a;color:#eee;font:600 18px var(--font-ui,sans-serif);z-index:9999;text-align:center;padding:24px'; document.body.appendChild(box); }
      box.innerHTML = '';
      const p = document.createElement('div'); p.textContent = text; box.appendChild(p);
      if (button) { const b = document.createElement('button'); b.textContent = t('gl.reload'); b.style.cssText = 'font:600 16px var(--font-ui,sans-serif);padding:10px 22px;border-radius:8px;border:0;cursor:pointer'; b.onclick = () => rescue(true); box.appendChild(b); }
      box.style.display = 'flex';
    };
    const hide = () => { if (box) box.style.display = 'none'; };
    const recent = () => { try { return Date.now() - (+sessionStorage.getItem(KEY) || 0) < RESCUE_GAP; } catch { return false; } };
    async function rescue(byHand = false) {
      clearTimeout(timer); timer = null;
      if (!byHand && recent()) { note(t('gl.lost_again'), true); return; }
      note(t('gl.saving'));
      try { if (game.player && game.mode !== 'menu') await Promise.race([save({ upload: false, whole: true }), new Promise(r => setTimeout(r, 6000))]); } catch (e) { reportFault(e, 'glRescue.save'); }
      try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* a private window: no guard */ }
      location.reload();
    }
    canvas.addEventListener('webglcontextlost', () => {
      const now = Date.now(), soon = restoredAt && now - restoredAt < AGAIN;
      lostAt = now;
      console.warn('Gráfica: contexto perdido');
      if (!game.player) return;   // (in the menus nothing is drawn with it: it comes back by itself)
      note(t('gl.lost'));
      clearTimeout(timer);
      timer = setTimeout(() => rescue(), soon ? 600 : LOST_WAIT);
    });
    canvas.addEventListener('webglcontextrestored', () => {
      restoredAt = Date.now();
      clearTimeout(timer); timer = null;
      // (back: drawn again within a moment, or saved and loaded again)
      const drawn = game.view3d.drawn;
      setTimeout(() => { if (game.view3d.drawn > drawn + 2 && !game.view3d.renderer.getContext().isContextLost()) hide(); else rescue(); }, 3000);
    });
  }

  function resume() { game.mode = 'play'; show(null); wins?.placeAll(); }
  // Plan CR P6: a character of before has its new face and body (game.js); once, as it comes in, it may retouch them (not in the
  // automatic tests). Whatever the answer, it is not asked again
  // (the first time a game of before the Earth is played here: what has happened to its world. Once, and after any other question)
  function tellEarth(tries = 0) {
    const O = game.oldLandGame;
    if (!O?.news || Profile.server) return;
    setTimeout(async () => {
      if (O.news === null || game.mode !== 'play' || !game.player) return;
      if (game.busy || hud.dialogOpen) { if (tries < 60) tellEarth(tries + 1); return; }
      const v = O.news, n = ['boats', 'vehicles', 'animals', 'things'].reduce((q, k) => q + (Number(v[k]) || 0), 0);
      game.busy = true;
      try { await hud.ask(t('world.news.title'), [t('world.news.text'), v.player && t('world.news.player'), n && t('world.news.moved', { n }), v.houses && t('world.news.refund', { n: v.refund || 0 }), t('world.news.copy')].filter(Boolean).join(' '), [t('world.news.ok')]); }
      finally { game.busy = false; }
      O.news = null;
      save();
    }, tries ? 2000 : 2500);
  }
  function offerRetouch() {
    if (!game.retouchOffer || !NEW || opcion('modo') === 'pruebas') return;
    setTimeout(async () => {
      if (!game.retouchOffer || game.mode !== 'play' || !game.player || game.busy || hud.dialogOpen) return;
      game.retouchOffer = false;
      game.busy = true;
      let pick;
      try { pick = await hud.ask(game.player.name, t('retouch.q'), [t('retouch.yes'), t('retouch.no')]); }
      finally { game.busy = false; }
      save();
      if (pick === 0 && game.player && game.mode === 'play') game.onMirror?.('retouch');
    }, 1500);
  }
  function togglePause() {
    if (hub.isOpen) { hub.close(); return true; }
    if (game.mode === 'shop') { resume(); return true; }
    if (game.busy || hud.asking) return false;   // (hablando, las ventanas no se ven: Esc no las toca; over a subtitle the pause opens, and its line waits)
    if (game.mode === 'play' && $('fade').classList.contains('on')) return false;   // (a oscuras, al entrar o en un salto: la pausa no se vería)
    if (game.mode === 'play' && wins.closeTop()) return true;   // (Esc: primero, la ventana de encima)
    if (game.mode === 'play' && game.build.on) { game.build.toggle(false); return true; }
    return game.mode === 'play' ? hub.open() : false;
  }
  // On one of its tabs at once (M, J, a click on the minimap); with it open there, it closes
  function toggleTab(id) {
    if (hub.isOpen) { if (hub.tab === id) hub.close(); else hub.open(id); return true; }
    if (game.mode !== 'play' || game.busy || hud.asking) return false;
    if ($('fade').classList.contains('on')) return false;   // (a oscuras, al entrar o en un salto: no se vería)
    return hub.open(id);
  }

  // ---------- Mapa ----------
  // (the pause's Map tab: src/ui/pausehub.js)
  const toggleMap = () => toggleTab('map');
  // (what is round the map, its mouse and its keys: src/ui/mapscreen.js)
  const mapScreen = initMapScreen(game);
  $('minimap').onclick = toggleMap;
  // Pause › Game › Save and quit to menu: after asking
  async function quitToMenu() {
    const g = game.player;
    if (!await alertBox({ title: t('gui.game.quit_title'), text: t('gui.game.quit_text'), yes: t('gui.pause.save_quit') }) || !hub.isOpen || game.player !== g) return;
    const r = await save({ upload: true });
    if (game.player !== g) return;   // (it ended meanwhile: the connection was lost)
    game.end(); openMenu();
    if (r.remote === false) $('menu-msg').textContent = savedMsg(r);
  }

  // ---------- Mochila ----------
  wins = game.windows = initWindows(game);
  let invUI = null;   // (the inventory window, ui/inventory.js: made just below)
  {   // (a container's part of the inventory window, ui/nearby.js, is the chest window for whoever asks: carbox.js,
    // saddlebags.js, the tests; and a list, ui/chestlist.js, if one is open)
    const listOn = () => !!game.glist?.open && !!game.glist.spec?.chest;
    const nearOn = () => !!invUI?.nearOn();
    const { isOpen, close, closeAll } = wins;
    wins.windowOpen = isOpen;   // (the window itself, not the list: onFrame checks the window's chest only)
    wins.isOpen = id => (id === 's-chest' && (listOn() || nearOn())) || isOpen(id);
    wins.close = id => { if (id === 's-chest') { if (listOn()) game.glist.close(true); if (nearOn()) invUI.closeNear(); } return close(id); };
    wins.closeAll = () => { if (listOn()) game.glist.close(true); if (nearOn()) invUI.closeNear(); return closeAll(); };
  }
  invUI = initInventoryUI(game, { onClose: () => wins.close('s-inv'), onCraft: () => openCraft() });
  const craftUI = initCraftingUI(game, { onClose: () => wins.close('s-craft'), onBag: () => { wins.close('s-craft'); wins.open('s-inv'); } });   // (what you carry: the inventory screen, ui/inventory.js)
  const chestUI = initChestUI(game, { onClose: () => wins.close('s-chest') });
  let loadMeter = null;   // (the weight inventory, the default: carry.js; made the first time a game has it)
  const bodyChip = game.bodyChip = new BodyChip(game);   // (the chip under the bars, both HUDs: src/ui/bodychip.js)
  let chestAt = null, chestTick = 0;   // (dónde se abrió el cofre: si se aleja, se cierra)
  let chestOpts = null;   // (a window with its own rules: the saddlebags follow the horse, keep() says when it closes)
  const chestDone = () => { const o = chestOpts; chestOpts = null; try { o?.onClose?.(); } catch (e) { reportFault(e, 'chest.onClose'); } };
  wins.add('s-inv', { close: 'inv-close', spot: wins.defaults.left, onOpen: () => invUI.open(), onClose: () => invUI.closeNear() });
  wins.add('s-craft', { close: 'cf-close', spot: wins.defaults.right });
  wins.add('s-chest', { close: 'ch-close', spot: wins.defaults.right, onClose: () => { chestAt = null; chestUI.close(); chestDone(); } });
  game.onInventory = () => { invUI.refresh(); craftUI.refresh(); if (wins.windowOpen('s-chest')) chestUI.refresh(); };
  const bizUI = game.bizUI = initBizUI(game, wins);   // (a player's own business: business.js)
  const tableUI = game.tableUI = initTableUI(game, wins);   // (the table games: tablegames.js)
  game.onBiz = key => { if (key && game.mode === 'play' && !game.busy && !hud.dialogOpen) bizUI.open(key); };
  const shopUI = initShopUI(game, { onClose: resume });
  const journalUI = initJournalUI(game);
  const toggleJournal = () => toggleTab('journal');   // (the pause's Journal tab)
  // Ajustes: en la pausa, su pestaña (pausehub.js); en el menú principal, su pantalla. Los dos, con lo mismo (#st-body)
  // (your colour: the character's, in its save. Playing, the one who plays; in the main menu, the one of the shared world)
  const accent = {
    who: () => (game.player ? { player: game.player, ui: game.ui } : Profile.data?.save || null),
    set(n) {
      const w = accent.who();
      if (!w?.player || (w.ui?.accent ?? null) === n) return;
      const ui = { ...w.ui };
      if (n === null) delete ui.accent; else ui.accent = n;
      const next = Object.keys(ui).length ? ui : null;
      if (game.player) game.ui = next; else if (next) w.ui = next; else delete w.ui;
      useAccent(accent.who());
      saveSoon();
    },
  };
  settingsUI = initSettingsUI({
    onClose: () => { flushSave(); if (!game.player) menu.use(currentSave, Profile.singles()[0] || null, 'm-settings'); backToMenu('m-settings'); },
    accent,
    // (Guardado en GitHub: cómo va, el token del admin y la llave del mundo; al recuperarla, se vuelve a conectar con ella)
    extra: (box, head) => {
      const line = text => { const p = document.createElement('p'); p.className = 'note'; p.textContent = text; box.append(p); };
      head(t('gui.settings.account.session'));
      if (!Profile.id) { line(t('gui.settings.account.none')); return; }
      line(t(Profile.admin ? 'gui.settings.account.admin' : 'gui.settings.account.user', { name: Profile.name || Profile.id }));
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.id = 'st-logout'; b.textContent = t('gui.menu.log_out');
      b.onclick = logOutFromSettings;
      box.append(b);
      saveSettings(box, head, { onKey: () => { setNotice('key-lost', null); live.close(); findLive(); keyReminder(); settingsUI.refresh(); }, onCodeSeen: codeSeen });
    },
  });
  // Los volúmenes se guardan también en tu partida, poco después de dejar de moverlos: jugando, con lo demás;
  // en el menú, en tu partida tal como está (y se sube a GitHub)
  let volumeTimer = null;
  const saveSoon = () => { clearTimeout(volumeTimer); volumeTimer = setTimeout(saveVolumes, 1200); };
  Settings.onVolume = saveSoon;
  function saveVolumes() {
    clearTimeout(volumeTimer); volumeTimer = null;
    if (!Profile.id) return;
    if (game.player) return save();
    const s = Profile.data?.save;
    if (!s || !oursSave(s)) return;   // (one of before the Earth is written by nobody but toearth.js, and its copy first)
    const done = Profile.store({ ...s, volumes: Settings.volumes() }, new Map(Profile.data.deltas), { upload: true });
    currentSave = Profile.data?.save || null;   // (what Continue opens: with the colour just chosen)
    return done;
  }
  const flushSave = () => (volumeTimer ? saveVolumes() : null);   // (what was about to be saved, now: logging out)
  hub = game.pauseHub = initPauseHub(game, { show, resume, save, savedMsg, quit: quitToMenu, journal: journalUI, settings: settingsUI, credits: () => credits.open(true) });
  game.openJournal = (page, id) => hub.journal(page, id);
  game.onShop = id => { if (game.mode !== 'play') return; game.mode = 'shop'; show('s-shop'); shopUI.open(id); };
  // opts (optional): { title() its title, may() may the stacks move now, keep() may it stay open (instead of the distance to
  // where it was opened), onClose() } — the saddlebags (saddlebags.js)
  let chestWindow = false;   // (the list's last row: the old window, this once)
  game.onChest = (chest, tile, onChange, opts = null) => {
    if (!chest || game.mode !== 'play') return;
    // Every container is a list (ui/chestlist.js), not the window (plan part 6: no windows for what you carry)
    const plain = !opts || (Object.keys(opts).length === 1 && typeof opts.title === 'function');
    // The inventory window with the container as its Nearby part (ui/nearby.js; photo 2 of the mockup). The list of before
    // (ui/chestlist.js openChestList) only where there is no inventory window
    if (!chestWindow && invUI?.near) {
      if (chestOpts) chestDone();
      game.glist?.close(true);
      const was = wins.windowOpen('s-inv');
      if (!was) wins.open('s-inv');
      if (!invUI.near(chest, Array.isArray(tile) ? tile : null, onChange, opts || {})) { if (!was) wins.close('s-inv'); return; }
      if (plain && Array.isArray(tile) && game.player && !game.player.mount && game.social?.canEmote?.(game.player)) { game.social.emote(game.player, 'chest'); Audio.creak?.(0.8); }
      return;
    }
    if (game.glist && !chestWindow) {
      if (chestOpts) chestDone();
      game.glist.close(true);
      openChestList(game, game.glist, chest, Array.isArray(tile) ? tile : null, null, opts || {}, onChange);
      if (plain && Array.isArray(tile) && game.player && !game.player.mount && game.social?.canEmote?.(game.player)) { game.social.emote(game.player, 'chest'); Audio.creak?.(0.8); }
      return;
    }
    if (chestOpts && chestOpts !== opts) chestDone();   // (another one takes the window: the one before is closed)
    chestOpts = opts;
    chestUI.open(chest, tile, onChange, opts || {});
    wins.open('s-chest');
    // (a chest of the world: bending over it to lift its lid, and its creak; the saddlebags, opts, as before)
    if (!opts && game.player && !game.player.mount && game.social?.canEmote?.(game.player)) { game.social.emote(game.player, 'chest'); Audio.creak?.(0.8); }
    const p = game.player;
    chestAt = p && !opts?.keep ? [p.x, p.y] : null;
  };
  function toggleInventory() {
    if (game.mode !== 'play' || game.busy || hud.asking) return false;
    if (wins.isOpen('s-inv')) { wins.close('s-inv'); return true; }
    wins.open('s-inv');
    return true;
  }

  // ---------- Fabricar ----------
  function openCraft(station) {
    if (game.mode !== 'play' || game.busy || hud.asking) return false;
    wins.open('s-craft');
    craftUI.open(station);
    return true;
  }
  function toggleCraft() {
    if (game.mode === 'play' && !game.busy && !hud.asking && wins.isOpen('s-craft')) { wins.close('s-craft'); return true; }
    return openCraft();
  }
  game.onCraft = openCraft;

  // Cada fotograma: si te alejas del cofre se cierra
  game.onFrame = () => {
    const p = game.player;
    if (game.inv?.weight) loadMeter ||= initLoadMeter(game);
    loadMeter?.frame();
    try { invUI.frame(); } catch (e) { reportFault(e, 'inventory.near'); }   // (the container's part: walked away, gone, changed)
    bizUI.frame();
    tableUI.frame();
    try { bodyChip.frame(); } catch (e) { reportFault(e, 'BodyChip.frame'); }   // (isolated: render calls onFrame bare)
    if (chestAt && p && Math.hypot(p.x - chestAt[0], p.y - chestAt[1]) > CHEST_REACH) wins.close('s-chest');
    else if (chestOpts?.keep && wins.windowOpen('s-chest') && !chestOpts.keep()) wins.close('s-chest');
    // (lo ha quitado alguien, o lo ha cambiado otro jugador: se cierra o se repinta. Only the old window: a container's list,
    // ui/chestlist.js, has no chest in chestUI, and asking it shut the list a moment after it opened)
    if (wins.windowOpen('s-chest') && ++chestTick % 6 === 0 && !chestUI.check()) wins.close('s-chest');
  };

  // ---------- Inicio ----------
  // ---------- Cuentas (solo el admin, con /account en el chat) ----------
  // /account create y /account reset piden aquí el token de guardado de la cuenta y enseñan su código de invitación
  // (the name goes inside a translated paragraph: a language switch rebuilds it, so it is put back)
  let invitee = '';
  onLangChange(() => { const who = $('ac-who'); if (who) who.textContent = invitee; });   // (?lang=keys has no <b>)
  game.onAccount = (name, reset) => new Promise(resolve => {
    const back = game.mode;
    game.mode = 'account';
    $('ac-title').textContent = t(reset ? 'gui.acc.new_token' : 'gui.acc.new', { name });
    $('ac-token').value = ''; $('ac-err').textContent = ''; $('ac-result').hidden = true; $('ac-form').hidden = false;
    show('s-account');
    setTimeout(() => $('ac-token').focus(), 50);
    const close = res => { $('ac-form').onsubmit = $('ac-cancel').onclick = $('ac-close').onclick = null; game.mode = back; show(null); resolve(res); };
    $('ac-cancel').onclick = () => close(null);
    $('ac-form').onsubmit = async e => {
      e.preventDefault();
      if (!$('ac-token').value.trim()) { $('ac-err').textContent = t('gui.acc.paste'); return; }
      $('ac-err').textContent = t('gui.acc.saving');
      try {
        const r = await Profile.invite(name, $('ac-token').value, reset);
        $('ac-token').value = '';
        $('ac-form').hidden = true; $('ac-result').hidden = false;
        $('ac-who').textContent = invitee = r.name; $('ac-code').textContent = r.code;
        $('ac-close').onclick = () => close(r);
      } catch (err) { $('ac-err').textContent = err.message; }
    };
  });

  async function boot() {
    openLogin();
  }
  // (the Esc that let go of the captured pointer has already opened the pause: not the one that closes it)
  const frontKey = e => (e.code === 'Escape' && FE.active() && performance.now() - aimLock.exitAt < 400 ? true : FE.key(e));
  return { boot, frontKey, togglePause, toggleMap, zoomMap: mapScreen.zoom, toggleInventory, invOpen: () => wins.isOpen('s-inv'), toggleCraft, toggleJournal };
}
