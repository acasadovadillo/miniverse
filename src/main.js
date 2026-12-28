// Entry point: sets up the game, the controls and the menus.
import { t } from './i18n.js';   // (first: the language is chosen and the static HTML translated before anything is shown)
import { initHealthPanel } from './ui/healthpanel.js';
import { Game, GAMEMODES } from './game.js';
import { initInput } from './input.js';
import { initMenus } from './ui/menus.js';
import { hud } from './ui/hud.js';
import { initBuildBar } from './ui/buildbar.js';
import { initChat } from './ui/chat.js';
import { initDebug } from './ui/debug.js';
import { Settings } from './settings.js';
import { landFor } from './worldversion.js';
import { SPAWN } from './world/village.js';
import { freePlace } from './gather.js';
import { useSmartHud } from './ui/smarthud.js';
import { LawHud } from './ui/lawhud.js';
import { PoliceHud } from './ui/policehud.js';
import { NeedsBar } from './ui/needsbar.js';
import { ToolWheel } from './ui/wheel.js';
import { carKey, forgetCarKeys } from './carkeys.js';
import { VehicleWheel } from './ui/vehiclewheel.js';
import { mountCarSeats } from './carseats.js';
import { apagada } from './opciones.js';
import { FieldHud } from './ui/fieldhud.js';
import { FishCard } from './ui/fishcard.js';
import { Minimap } from './ui/minimap.js';
import { QuickPlaces } from './ui/quickplaces.js';
import { HuntOverlay } from './ui/huntoverlay.js';
import { FloorPlan } from './ui/floorplan.js';
import { reportFault } from './faults.js';
import { waitLandscape, initJoystick, touchContext } from './mobile.js';
import { initGamepad } from './gamepad.js';
import { GList } from './ui/glist.js';
import { Gestures } from './ui/gestures.js';
import { initKeyBinds } from './ui/keybinds.js';
import { FarEarth } from './three/earthfar.js';
import { initKeyTexts } from './ui/keytexts.js';

// With ?modo=servidor, this game is the server's world (multijugador.py opens it): without drawing or menus
// (server.js).
// With ?modo=pruebas, the usual game, but played by the automatic tests (pruebas.js; probar.py launches them)
// With ?banco=1, the drawing's measuring bench (banco.js; banco.py launches it): without signing in with any account
const MODE = new URLSearchParams(location.search).get('modo');
const DIVING = !apagada('buceo');   // (?buceo=0: Shift crouches while swimming, and so sinks a little, as before)
// (a phone held upright: the game waits until it is turned sideways, mobile.js)
if (MODE !== 'servidor') await waitLandscape();
await landFor(SPAWN);   // (the real towns' ground by home, before anything stands on it: world/city.js)
if (MODE === 'servidor') import('./server.js').then(m => m.runServer());
else if (new URLSearchParams(location.search).has('banco')) import('./banco.js').then(m => m.runBench(play(false)));
else if (MODE === 'pruebas' && ['127.0.0.1', 'localhost'].includes(location.hostname)) import('./pruebas.js').then(m => m.runTests(play()));   // (only on this computer)
else play();

function play(login = true) {   // (login: open the sign-in screen)
  Settings.load();
  const game = new Game(document.getElementById('c'));
  const menus = initMenus(game);
  game.farEarth = new FarEarth(game.view3d);   // (the land and the sea far off)
  initBuildBar(game);
  const chat = game.chat = initChat(game);
  chat.onLine = () => game.pauseHub?.onChat();   // (the pause's Brief tab, if it is in sight)
  const debug = initDebug(game);
  // The interface: the minimal one (src/ui/smarthud.js: each part shows when it matters, Tab shows everything) unless
  // the setting (Settings › Display › Interface) says full, or ?hud=completo. The tests and the bench keep the full one
  // (what they check and measure) unless &hud=minimo. Changing the setting swaps it at once, without reloading
  const q = new URLSearchParams(location.search), plain = MODE === 'pruebas' || q.has('banco');
  const pick = { minimo: true, completo: false }[q.get('hud')] ?? (plain ? false : null);
  game.minimap = new Minimap(game);   // (before the HUD and the hunting overlay, which use it)
  game.needsBar = new NeedsBar(game);   // (the status bars at the top left, for both interfaces; before the HUD, which resets it)
  game.policeHud = new PoliceHud(game);   // (the stars: police.js)
  game.lawHud = new LawHud(game);   // (the chip of what you owe and the time in the cell, for both interfaces)
  useSmartHud(game, pick ?? Settings.v.hud !== 'full');
  Settings.onHud = v => useSmartHud(game, v !== 'full');
  Settings.hudNow = () => (game.smartHud ? 'minimal' : 'full');   // (what the setting lights: the one in sight)
  game.live.say = (text, kind) => chat.say(text, kind);
  hud.feed.busy = () => hud.dialogOpen || !!game.loading?.on || !!game.wheel?.open || !!game.quick?.open || !!game.carMenu?.open || (!!game.pauseHub?.isOpen && document.body.classList.contains('mobile'));   // (meanwhile its lines wait: ui/feed.js; a phone's pause hides them, index.html)
  const wheel = game.wheel = new ToolWheel(game);   // (F held: the tool wheel, src/ui/wheel.js)
  const carMenu = game.carMenu = new VehicleWheel(game);   // (E held seated in a vehicle: its menu, src/ui/vehiclewheel.js)
  mountCarSeats(game);   // (seated: Shift's tap moves over, the menu's seats, out with the engine running, the children: src/carseats.js)
  const gestures = game.gestures = new Gestures(game);
  const glist = game.glist = new GList(game);   // (the GTA-style lists: ui/glist.js)
  wheel.onWorn = () => menus.toggleInventory();   // (I in the wheel, as without it: the inventory screen, your character in 3D with what is worn and carried: ui/inventory.js)   // (Alt held: the gestures, src/ui/gestures.js)
  const quick = game.quick = new QuickPlaces(game);   // (M held: the places near, src/ui/quickplaces.js)
  // The study ring and the track tag (src/ui/fieldhud.js, Plan G), for both interfaces: drawn after menus.js's frame hook
  game.huntOverlay = new HuntOverlay(game);   // (while hunting: your noise ring and the wind, on the minimap)
  game.floorPlan = new FloorPlan(game);   // (up on an upper floor: its floor plan, on the minimap)
  const fieldHud = game.fieldHud = new FieldHud(game), menusFrame = game.onFrame;
  const fishCard = new FishCard(game);   // (the catch card, src/ui/fishcard.js)
  game.onFrame = () => { menusFrame?.(); try { fieldHud.frame(); } catch (e) { reportFault(e, 'FieldHud.frame'); } try { fishCard.frame(); } catch (e) { reportFault(e, 'FishCard.frame'); } };
  const b = game.build;
  const down = () => !!game.player?.down;   // (on the ground: nothing is done, down.js)
  initInput({
    frontKey: e => menus.frontKey(e),   // (a menu screen of ui/frontend.js open: the keys are its own)
    chat: prefix => chat.open(prefix),
    use: () => (down() ? null : hud.dialogOpen ? hud.click() : game.vehicles?.seat ? null : b.on ? b.place() : game.talk.takesClick ? game.talk.click() : game.brawl.use() || game.gather.use()),   // (seated in a vehicle the click does nothing yet: input.js seatedKey)   // (on somebody in reach, a punch: brawl.js)   // (talking, the click is the talk's; with a bow in hand, it draws it: talk.js bow)
    kick: () => game.brawl.kick(),   // (K on foot: brawl.js)
    jump: () => (down() ? null : hud.dialogOpen ? game.action() : game.fishing.space() ? null : game.vehicles?.seat ? null : game.player?.pose ? game.rest.stand() : game.player?.jump()),
    drop: all => game.tossPress(all), dropEnd: () => game.tossRelease(), dropCancel: () => { game.throwing = null; },   // (Q: a tap drops; held, thrown on letting go)
    posture: hold => (down() || document.querySelector('#s-chest:hover, #s-inv.show:hover') ? false : game.rest.posture(hold)),   // (Shift alone: a tap or a hold; rest.js posture. With the cursor on the container's window or the inventory, Shift is its Shift+drag: half a stack, ui/chest.js, ui/inventory.js)
    crouch: on => { const p = game.player; if (p && !p.down && !p.mount && !p.boat && !p.aboard && !p.pose && !(p.swim && DIVING)) p.crouch = on ?? !p.crouch; },   // (the second tap of W stands up)
    swimming: () => DIVING && !!game.player?.swim,   // (swimming, Shift dives: neither its tap nor its hold is a posture, and a fast swim goes on)
    build: () => (game.mode === 'play' && !game.busy && game.gamemode !== 'spectator' ? b.toggle() : false),
    building: () => b.on && game.mode === 'play',
    point: (x, y) => b.pointTo(game.tileAtScreen(x, y)),
    hover: (x, y) => { const t = game.tileAtScreen(x, y); if (t) game.gather.pointTo(t); },
    mouse: (x, y, inside) => { game.cursorPos = { x, y, in: inside }; if (game.freeMouse) game.mouse = game.cursorPos; },   // (the cursor: build mode's only, game.js render)
    paint: (x, y, drag) => b.place(game.tileAtScreen(x, y), drag, [x, y]),
    unpaint: (x, y, drag) => b.removeAt(game.tileAtScreen(x, y), drag, [x, y]),
    release: () => b.release(),
    social: (press, src, x, y) => (press ? (down() ? null : game.social.press(src, x, y)) : game.social.release(src)),   // (Y or right click on someone: social.js)
    socialCancel: () => game.social.cancel(),
    aim: (on, src, force) => (on && (down() || game.mode !== 'play' || hud.dialogOpen) ? false : game.firearms.aimHold(src, on, force)),   // (the right button held with a gun: firearms.js)
    whistle: () => game.horse.whistle(),   // (N: Plan F, src/horse.js)
    lamp: () => game.handLamp?.toggle(),   // (L on foot: the torch or the lamp in the hand, src/handlamp.js)
    ride: k => (game.player?.mount && !game.busy && !hud.dialogOpen ? (k === 'pat' ? game.horse.pat() : game.horse.trick('rear')) : false),   // (G and H riding)
    secondary: (x, y) => { if (game.mode === 'play' && !game.busy) game.ranch.sitAt(game.tileAtScreen(x, y)); },
    // What is placed freely turns little by little while R is held; what goes against a wall (pictures, hearth), in
    // four turns from the one that is seen
    // (with the rod in the hand there is nothing to turn: R changes the bait, fishing.js)
    architect: () => b.on && b.archCam(),
    rotate: dir => { const g = game.gather; if (b.on && b.tool === 'room') game.houseplans.roomTurn(dir); else if (b.on && b.tool === 'stamp') game.houseplans.turn(dir); else if (game.fishing.ownsR()) game.fishing.cycleBait(dir); else if (game.traps.ownsR()) game.traps.cycle(dir); else if (!b.on && game.firearms.reloadKey()) return; else if (freePlace(b.on ? b.heldItem()?.id : game.inv?.held?.id)) g.turnStart(dir); else g.rot = ((g.target?.rot ?? g.rot ?? 0) + 1) % 4; },
    rotateEnd: () => game.gather.turnEnd(),
    size: () => game.gather.nextSize(),
    erase: () => { if (b.on) b.remove(); else game.altAction(); },
    eraseEnd: () => { game.altRelease(); if (b.held || game.plans.holding) b.release(); },   // (X let go of: what it was holding is off)
    interact: any => (down() ? null : game.action(any)),   // (any: the touch E, which gets on and off too)
    getOn: () => (down() ? null : game.ride()),   // (F: getting on and off, game.rideAction)
    carWindow: () => game.vehicles?.cabin?.windowKey(false),   // (J held, seated: your window)
    sizing: () => !!game.gather.sizable?.(),   // (V: a rug or a big table in the hand, its size; else the view)
    gestures: on => gestures.hold(on),   // (Alt held: ui/gestures.js)
    pause: () => menus.togglePause(),
    map: () => menus.toggleMap(),
    mapPress: () => quick.press(() => menus.toggleMap()),   // (M: a tap, the map; held, the places near. false: not now, the map at once)
    mapRelease: () => quick.release(),
    quickOpen: () => quick.open,
    quickCancel: () => quick.cancel(),
    quickPick: i => quick.pick(i),
    mapOpen: () => game.mode === 'map',
    mapZoom: d => menus.zoomMap(d),
    bag: () => menus.toggleInventory(),   // (I: the inventory screen again, your character in 3D with its clothes and what it carries: ui/inventory.js. The list, ui/baglist.js, stays for chests)
    craft: () => menus.toggleCraft(),
    journal: () => menus.toggleJournal(),
    health: () => !game.combat?.wounds?.off && (game.healthPanel ||= initHealthPanel(game)).toggle(),
    players: on => showPlayers(on),
    debug: () => debug.toggle(),
    select: i => (b.on || game.tableUI?.key(i) ? null : game.inv.select(i, true)),   // (at a table game the numbers are its window's; on purpose: what was in hand is "the one before" for a tap of F)
    wheelPress: () => wheel.press(),
    wheelRelease: () => wheel.release(),
    wheelCancel: hard => wheel.cancel(hard),
    wheelOpen: () => wheel.open,
    wheelPick: i => wheel.pick(i),
    cycle: d => (b.on ? b.cycle(d) : game.inv.select(game.inv.selected + d)),
    enabled: () => game.mode === 'play',
    // Seated in a vehicle (input.js seatedKey, vehicles.js): its keys first; C held looks back; + − the chase camera's distance
    seated: () => !!game.vehicles?.seat,
    talking: () => hud.dialogOpen || !!game.talk?.on,
    // (a list open over the game: the keyboard's own arrows choose in it and its own digits pick by number, whatever the player moved them to: keymap.js)
    listing: code => hud.dialogOpen || !!game.talk?.on || glist.open || !!document.querySelector('.fe-open') || (code.startsWith('Digit') && (quick.open || carMenu.open || !!game.tableUI?.listens)),
    lookBack: on => game.vehicles?.lookBack(on),
    chaseZoom: d => game.vehicles?.chaseStep(d),
    carKey: (c, down, now) => carKey(c, down, now),   // (the keys each batch registers: src/carkeys.js)
    carKeysForget: () => forgetCarKeys(),
    carMenu: () => carMenu.show(),
    // (on foot, E at a car's door, bonnet or tailgate: a tap acts on letting go, held its short menu: cardoors.js, input.js FOOT_E)
    interactHold: () => game.mode === 'play' && !game.busy && !hud.dialogOpen && !game.talk?.on && !game.vehicles?.seat && !!game.nearest()?.hold,
    interactHeld: () => (down() ? null : game.nearest()?.hold?.run()),
    carMenuOpen: () => carMenu.open,
    carMenuCancel: () => carMenu.cancel(),
    carMenuPick: i => carMenu.pick(i),
  });
  Settings.onApply = () => game.resize();
  // (Auto quality: its level, as a short notice when it steps, only the first few times a session: settings.js autoFrame)
  let autoSteps = 0;
  Settings.onAutoStep = level => { if (autoSteps++ < 3) hud.toast(t('gui.settings.auto_step', { level: t('gui.settings.row.preset.' + level) })); };
  initKeyBinds();   // (Ajustes › Controles: change the keys, ui/keybinds.js)
  initKeyTexts();   // (and the list of keys below, with the player's: ui/keytexts.js)

  // The list of players, while Tab is held (as in Minecraft): who plays, who runs the world, who is
  // op and in which mode they are
  const GM_OF = { 0: 'survival', 1: 'creative', 3: 'spectator' };
  function showPlayers(on) {
    const box = document.getElementById('players'), list = document.getElementById('players-list'), live = game.live;
    box.classList.toggle('show', !!on && game.mode === 'play' && !!game.player);
    if (!box.classList.contains('show')) return;
    const rows = [[t('players.you', { name: game.player.name }), live.role === 'host', live.amOp, game.gamemode]];
    if (live.joined) for (const p of live.others) if (p.playing && !p.server) rows.push([p.name, p.host, live.isOp(p.id), GM_OF[p.entity?.gm || 0]]);
    list.textContent = '';
    for (const [name, host, op, gm] of rows) {
      const li = document.createElement('li'), b = document.createElement('b'), tags = [host && t('players.host'), gm !== 'survival' && GAMEMODES[gm]].filter(Boolean);
      b.textContent = name;
      li.append(b);
      if (op) { const o = document.createElement('small'); o.className = 'op'; o.textContent = 'op'; li.append(o); }
      if (tags.length) { const t = document.createElement('small'); t.textContent = tags.join(' · '); li.append(t); }
      list.append(li);
    }
  }
  addEventListener('blur', () => showPlayers(false));
  game.run();
  initJoystick(() => document.body.classList.contains('playing'), () => !!game.vehicles?.seat, { gestures: () => gestures.show({ title: 'gestures.title', entries: gestures.entries }), carmenu: () => carMenu.show() });   // (touch screens only: #touch shows with pointer: coarse)
  if (document.body.classList.contains('mobile')) game.touchCtx = touchContext;   // (a phone: E, X and use as they apply, game.js render)
  initGamepad(game);   // (?mando: a controller, src/gamepad.js)
  if (login) menus.boot();

  // Access from the browser's console, for debugging
  window.pueblo = game;
  if (!apagada('bloom')) game.settings = Settings;   // (pueblo.settings.setPreset('low'): what the Settings preset row does)
  return game;
}
