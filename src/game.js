// The game's core: state, the fixed-step loop and interactions. The drawing is in 3D (src/three/engine.js).
import { cityStreet } from './world/city.js';
import { City } from './city.js';
import { TownShare } from './townshare.js';
import { Traffic } from './traffic.js';
import { Passers } from './passers.js';
import { Police } from './police.js';
import { StreetTheft } from './streettheft.js';
import { CarDealer } from './cardealer.js';
import './townblips.js';   // (a real town's shops on the maps)
import { innUp, inInn, INN } from './world/inn.js';
import { UP_H, splitUp } from './world/storey.js';
import { Inn, INN_FOOT, LODGE } from './inn.js';
import { Rent, RentKeeper } from './rent.js';
import { Player } from './entities.js';
import { View3D } from './three/engine.js';
import { prewarmIcons } from './three/icons.js';
import { itemIcon } from './art/items.js';
import { FolkSpace } from './folkspace.js';
import { camToSave, camFromSave, CAM, aimCenter, closeView } from './camera.js';
import { dxOf, wrapIndex, LIMIT } from './world/planet.js';
import { Boundary } from './boundary.js';
import { isAway, awayEdge, holdAway, AWAY_EDGE } from './world/away.js';
import { WORLD } from './world/planet.js';
import { HOME as EARTH_HOME } from './world/sheets.js';
import { Overworld, NILO_LOOK, wellSpec, vehicleSolids, pruneFires } from './world/scenes.js';
import { houseBlueprint, familyBlueprint, byChunk, doorTile, houseSize } from './world/blueprints.js';
import { HOUSE, HOUSE_BIG, HOUSE_FAMILY, HOUSES, CENTER, SPAWN, inBounds, inOwnHouse, inTavern, inChapel, inLawOffice, inClinic, inBakery, inPharmacy, inNotary, houseStands, setFamilyHouse, houseWho } from './world/village.js';
import { PIECES, parsePlaced } from './pieces.js';
import { BUILDABLE } from './buildables.js';
import { Caves } from './caves.js';
import { Profile } from './accounts.js';
import { MH_ON, mhOfLook, packMh } from './three/mh/folk.js';
import { BIOMES } from './world/biomes.js';
import { riverKey } from './world/rivers.js';
import { CHUNK, WORLD_SEED } from './world/gen.js';
import { MapView } from './ui/map.js';
import { Inventory } from './inventory.js';
import { Gathering } from './gather.js';
import { dropsToSave } from './groundsave.js';
import { RoomWatch, shelterOn } from './structure.js';
import { Crafting } from './crafting.js';
import { STATIONS } from './recipes.js';
import { START_KIT, ITEMS, RUG_MADE, rugId, CHESTS, UNKNOWN_NAME, knownItem, FIRE_MS, FIRE_FUEL, itemNoun } from './items.js';
import { clothesFor, dressed, wearStage } from './looks.js';
import { WorldStore } from './worldstore.js';
import { BuildMode } from './build.js';
import { Plans } from './plans.js';
import { Wear } from './wear.js';
import { Wreck } from './wreck.js';
import { Works } from './works.js';
import { Refit, cleanLook, applyLook, rectOf } from './refit.js';
import { HousePlans } from './houseplans.js';
import { watchtower } from './world/tower.js';
import { TimeSystem } from './time.js';
import { Farm } from './farm.js';
import { Ranch } from './ranch.js';
import { tubAction } from './washtub.js';
import { Horse } from './horse.js';
import { HorseCare } from './horsecare.js';
import { HorseLead } from './horselead.js';
import { HorseActs } from './horseacts.js';
import { HorseLife } from './horselife.js';
import { Saddlebags } from './saddlebags.js';
import { ChestLock } from './chestlock.js';
import { Freshness } from './freshness.js';
import { Guide } from './guide.js';
import { Steps } from './steps.js';
import { PlayTime } from './playtime.js';
import { Recap } from './recap.js';
import { Fishing } from './fishing.js';
import { Traps } from './traps.js';
import { RodRest } from './rodrest.js';
import { Wildlife } from './wildlife.js';
import { Wind } from './wind.js';
import { EVENT } from './senses.js';
import { Rest } from './rest.js';
import { LIFT, liftAction } from './lift.js';
import { Crew } from './crew.js';
import { Boats } from './boats.js';
import { DoorWalk } from './doorwalk.js';
import { Down } from './down.js';
import { Brawl } from './brawl.js';
import { LooseBig } from './loosebig.js';
import { DROP_PHYS_ON } from './dropphysics.js';
import { Encounters } from './encounters.js';
import { Bounty } from './bounty.js';
import { Ambience } from './ambience.js';
import { AnimalCalls } from './animalcalls.js';
import { MonsterSounds } from './monstersounds.js';
import { OtherSteps } from './othersteps.js';
import { Puddles } from './puddles.js';
import { Stealth } from './stealth.js';
import { Hats } from './hats.js';
import { Races } from './races.js';
import { Shows } from './shows.js';
import { StrangerJob } from './strangerjob.js';
import { Tattooist, openOwnChair, canTattoo, hasKit } from './tattooist.js';
import { Groups } from './groups.js';
import { Legends } from './legends.js';
import { Coach } from './coach.js';
import { Felling } from './felling.js';
import { SHELTER } from './coachstop.js';
import { WildHorses } from './wildhorses.js';
import { Fair } from './fair.js';
import { keyLabel } from './keymap.js';
import { footTile, front, extraTiles, yawOf } from './art/stations.js';
import { solidsOf, hull, placeBoxes, aabb, distTo, rayHits } from './world/fit.js';
import { HOTBAR, extraOf } from './inventory.js';
import { Visitors } from './visitors.js';
import { Fauna2 } from './fauna2.js';
import { Travellers } from './travellers.js';
import { Neighbors } from './neighbors.js';
import { Reputation } from './reputation.js';
import { Social } from './social.js';
import { Couple } from './couple.js';
import { Talk } from './talk.js';
import { Board } from './board.js';
import { VillageSites } from './villagesites.js';
import { Combat, DIFFICULTIES, MONSTERS, EFFECT_NAMES } from './combat.js';
import { Hunt, bodyBox, kindName } from './hunt.js';
import { Code } from './huntcode.js';
import './lessons.js';   // (lessons with the neighbours: their talk options)
import './pranks.js';   // (jokes, with a reaction by character)
import { Predators } from './predators.js';
import { Archery } from './archery.js';
import { Firearms, COUNTER_ID } from './firearms.js';
import { CLOTHES_COUNTER, clothesAction, ClothesShop } from './clothesshop.js';
import { BAKERY_ON, bakeryAction, ovenCold } from './bakery.js';
import { reportFault } from './faults.js';
import { ANIMALS } from './art/farm.js';
import { syncLook, aimLock } from './input.js';
import { xpTo } from './xp.js';
import { Mobs } from './mobs.js';
import { Experience } from './xp.js';
import { Machines, MACHINES, machineAt, machineEmpty } from './machines.js';
import { Trades } from './trades.js';
import { Maps } from './maps.js';
import { Route } from './route.js';
import { MapMarks } from './mapmarks.js';
import { Explore } from './explore.js';
import { Stats, Skills, Collection, Achievements, Story } from './progress.js';
import { MainStory } from './mainstory.js';
import { Music } from './music.js';
import { Live } from './live.js';
import { Family } from './family.js';
import { Settings, GFX } from './settings.js';
import { apagada } from './opciones.js';
import { savedLang, t, tList, formatMessage, noun } from './i18n.js';
import { keys, clearKeys, dropSprint } from './input.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { Prompts } from './ui/prompts.js';
import { kitOf, kitKey } from './kit.js';
import { Carry, WeightInventory, weightMode } from './carry.js';
import { BULKY, BARROW, SACK, bagOK } from './carry-items.js';
import { Barrow } from './barrow.js';
import { Vehicles } from './vehicles.js';
import { FuelPump, isPump } from './fuelpump.js';
import { Workshop, BENCH_ID, LIFT_ID } from './workshop.js';
import { Garage } from './garage.js';
import { SPEC } from './drive.js';
import { Cart } from './cart.js';
import { Needs, RATES } from './needs.js';
import { Body } from './body.js';
import { Pipes } from './pipes.js';
import { Laundry } from './laundry.js';
import { Remarks } from './remarks.js';
import { Costumes } from './costumes.js';
import { Gossip } from './gossip.js';
import { Chatter } from './chatter.js';
import { CarReact } from './carreact.js';
import { Business, BIZ_THINGS } from './business.js';
import { Lots } from './lots.js';
import { Dells, pondLevel } from './dells.js';
import { WorldNews, landFor } from './worldversion.js';
import { Mesas } from './mesas.js';
import { Homes } from './lothouses.js';
import { pharmacyAction, pharmacyOpen } from './pharmacy.js';
import { notaryAction, notaryOpen } from './notary.js';
import { HamletHouses } from './hamlethouses.js';
import { RentOut, RENT_OUT_ON, SIGN } from './rentout.js';
import { LampOil, oilLamp, lampAction, lampSwitch, lampTake } from './lampoil.js';
import { HandLamp } from './handlamp.js';
import { Law } from './law.js';
import { Licences } from './licences.js';
import { Deaths } from './deaths.js';
import { Glut } from './glut.js';
import { TableGames } from './tablegames.js';
import { Missions } from './missions.js';
import { Rumours } from './rumours.js';
import { Dive } from './dive.js';
import { Tracks } from './tracks.js';
import { NatureBook } from './nature.js';
import { Physics3D } from './physics3d.js';
import { Phone } from './phone.js';
import { PaperMap } from './papermap.js';
import { WholeMap, ALL } from './ui/mapall.js';
import { checkSave } from './savecheck.js';
import { toEuro } from './eurosave.js';
import { Loans } from './loans.js';
import { CityShops } from './cityshops.js';   // (the city's shops, inside)
import { groundName } from './world/names.js';
import { VILLAGE_NAME } from './world/village.js';
import { landAt, WILD as WILD0 } from './world/city.js';
import { townNear } from './world/towns.js';
import { touchNeeds } from './touchneeds.js';
const INN_OWN = new Set(['cama', 'cofre', 'lavabo']);   // (the inn's, upstairs: inn.js has them, by the room that is yours)

// What no longer exists in the game and what it cost. On loading a game it is removed from wherever it is (the backpack, the
// chests, the saddlebags, the mail or placed in the world); otherwise an object with no data would be left that breaks the
// backpack. Returns what must be given back: [[id, n]]
// The tools are all iron: the old ones become iron, with the share of use they had left (dur: what they lasted)
const OLD_TOOLS = {};
for (const tool of ['hacha', 'pico', 'guadana', 'azada']) for (const [suffix, dur] of [['', 60], ['_piedra', 130], ['_cobre', 190], ['_oro', 500]]) OLD_TOOLS[tool + suffix] = { id: `${tool}_hierro`, dur };
// (RULE: every id taken out of the game goes here or in LEGACY_ITEMS; what is not known is kept as from a newer
// version: see knownItem in items.js)
const RETIRED = { mesa_encantar: [['amatista', 4], ['tablas', 6], ['lingote_hierro', 2]] };
// What is now another thing, the same in kind, wherever it is kept: the home compass (its needle to your bed or home) is the pocket
// compass, which points north (items.js LEGACY_ITEMS changes it too, in the backpack and in a chest opened later)
const RENAMED = { brujula: 'compass_north' };
// (a thing { id, n… } anywhere in v, a few levels deep: the ground's drops, a vehicle's glovebox and boot, a wheelbarrow's load…)
function renameIn(v, depth = 0) {
  if (!v || typeof v !== 'object' || depth > 5) return;
  if (typeof v.id === 'string' && RENAMED[v.id]) { v.id = RENAMED[v.id]; return; }
  for (const q of Array.isArray(v) ? v : Object.values(v)) if (q && typeof q === 'object') renameIn(q, depth + 1);
}
export function retireItems(save, deltas) {
  const owed = [], back = (id, n = 1) => { for (const [m, k] of RETIRED[id]) owed.push([m, k * n]); };
  // (enchantments are gone too: what was enchanted stays like any other; owed.spell: if there was one)
  const unspell = s => { if (s?.ench) { delete s.ench; owed.spell = true; } };
  const reforge = (s, data = s) => {
    const old = s && OLD_TOOLS[s.id];
    if (!old) return;
    s.id = old.id; owed.iron = true;
    if (data.dur !== undefined) data.dur = Math.max(1, Math.ceil(ITEMS[old.id].dur * data.dur / old.dur));
  };
  const clean = list => { if (Array.isArray(list)) list.forEach((s, i) => { if (s && RETIRED[s.id]) { back(s.id, s.n || 1); list[i] = null; } else { unspell(s); reforge(s); } }); };
  clean(save.inventory?.slots);
  for (const v of [save.inventory, save.groundDrops, save.animals, save.farm?.mail, save.inn, save.rent]) renameIn(v);   // (inn: the room's chest; rent: the flat's chest and what was held for you)
  for (const it of Object.values(save.inventory?.equip || {})) unspell(it);
  for (const a of save.animals || []) clean(a.bags);
  if (save.farm?.mail) save.farm.mail = save.farm.mail.filter(m => { if (!RETIRED[m.id]) { unspell(m.extra); reforge(m, m.extra || {}); return true; } back(m.id, m.n || 1); return false; });
  for (const [k, d] of deltas) {
    if (k.startsWith('u:')) continue;
    for (const list of Object.values(d.chest || {})) clean(list);
    for (const f of Object.keys(d)) if (['chest', 'pushed', 'vehicleBox', 'barrow'].includes(splitUp(f)[1])) renameIn(d[f]);
    for (const [t, raw] of Object.entries(d.placed || {})) {
      const id = parsePlaced(raw)[0];
      if (!RETIRED[id]) continue;
      delete d.placed[t]; if (d.pos) delete d.pos[`placed:${t}`];
      back(id);
    }
  }
  return owed;
}
const STEP = 1 / 60;   // the simulation always advances at 60 steps per second
// The tool wheel's slow motion (src/ui/wheel.js): how fast the game goes while it is open, playing alone, and how fast it
// gets there and back (per second of real time: about 0.12 s)
const SLOW_MOTION = 0.3, SLOW_RATE = 25;
const KO_SLOW = 0.3;   // the time's pace for a moment when your fists knock somebody out, playing alone (brawl.js slowUntil)

// Deltas with your house just made: for the menu's background, which has no game
function defaultHouseDeltas() {
  const out = new Map();
  for (const [k, c] of Object.entries(byChunk(houseBlueprint({ x0: HOUSE.x0, y0: HOUSE.y0 }), CHUNK))) out.set(k, { removed: {}, tilled: {}, chest: {}, v: 0, ...c });
  return out;
}

// The game modes (/gamemode) and the world's rules (/gamerule) with their values at the start
export const GAMEMODES = { get survival() { return t('gamemode.survival'); }, get creative() { return t('gamemode.creative'); }, get spectator() { return t('gamemode.spectator'); } };
export const RULES = { keepInventory: false, doMobSpawning: true, doWeatherCycle: true, doDaylightCycle: true, naturalRegeneration: true, announceAdvancements: true, doThirst: true, doFatigue: true, doBodyWeather: true, doGardenPests: true, doLaw: true };   // (doGardenPests: pests.js; doLaw: law.js; doThirst, doFatigue: needs.js; doBodyWeather: body.js, cold and heat on the needs; old saves get true, and they are read as !== false)
const TAVERN_SEATS = new Set(['silla', 'taburete', 'barber_chair']);   // (in the tavern, whoever wants to sits down)
// (no key held: what a rearing horse's rider moves with, horse.js held; frozen, never written)
const NO_KEYS = Object.freeze({ up: false, down: false, left: false, right: false, run: false, sprint: false, use: false, space: false, dive: false, mapFast: false });
// The beds and the seats of anybody's house, a neighbour's or a hamlet's, are used as one's own (the user's list, 2026-11-29: «any
// bed can be used»), and their wells (wellSpec, in aimTargets); the rest of what is fixed there is not touched
const REST_ANY = new Set(['cama', 'cama_nino', 'cama_doble', 'silla', 'taburete', 'sofa', 'sillon', 'pew', 'stone_bench', 'iron_bench', 'theatre_seat']);
const AIM_REACH = 2;   // what the mouse points at is used if it is this close at most (tiles)
const LIGHTS = new Set(['lampara', 'antorcha', 'vela', 'candelabro', 'post_lantern', 'street_lamp']);
const BEDS = new Set(['cama', 'cama_nino', 'cama_doble']);   // what is placed that is turned off and on with E
const JUMP_COVER = 24;   // tiles: a longer jump (/tp) is done in the dark (see coverJump); a short one, at once
const BLUR_MS = 50;      // without focus, a drawing every so often (about 20 fps; see run)
// Without drawing (the server's world, server.js): what the game asks the 3D view, with no view
const NO_VIEW = { world: null, actors: { player: null }, snap() {}, resize() {}, render() {}, tileAt: () => null, pointAt: () => null, rayAt: () => null, groundY: () => 0 };

const THROW_WAIT = 0.22, THROW_FULL = 0.9;   // s (tossPress)
// In third person, on a computer or a phone, there is no cursor: one uses what the character has near and in front, as in GTA
// (the user, 2026-12-26: «the menus only appear when I am near the thing, at a natural distance to use it, and facing it»).
// FRONT_REACH: how near, m from the middle of the body to the thing's box, by kind (sys: the systems' own; who: a person of
// theirs; far: a boat, a buoy, a find on the bed); RIDE_REACH more on a horse or a cart. FRONT_COS: how far off the way the
// body faces. The rest is how they are weighed, in m: facing it square, being under the middle of the screen (so the camera
// picks between the lamp and the table it stands on), the rug and the picture last, and what was picked a moment ago
const FRONT_REACH = { door: 1.3, window: 1.2, hearth: 1.2, placed: 1.2, npc: 2, kid: 1.7, animal: 1.4, crop: 1, sys: 1.5, who: 2, far: 2 };
const FRONT_PLACE = [0.8, 2.4];   // m from the body, the nearest and the farthest what is put down goes (frontPoint)
const RIDE_REACH = 0.7, FRONT_COS = Math.cos(55 * Math.PI / 180), FRONT_W = { turn: 1.5, look: 0.45, top: 0.2, rug: 1.5, hang: 0.35, same: 0.15, inside: 0.8 };
const AHEAD = Math.cos(50 * Math.PI / 180);   // (a phone: how far off the camera's line a thing can be and still be offered)
export class Game {
  constructor(canvas, { headless = false } = {}) {
    this.canvas = canvas;
    this.view3d = headless ? NO_VIEW : new View3D(canvas);
    this.mode = 'menu';          // menu | play | pause | map | inventory | craft | chest | …
    this.busy = false;           // a scene is running (a dialogue, a door…)
    this.player = null;
    this.world = null;
    this.menuWorld = new Overworld(WORLD_SEED, defaultHouseDeltas());
    this.underRoof = false;      // the player is under a roof of the world (in a house)
    this.underGlass = false;     // … and it is of glass (greenhouse.js)
    this.scene = null;
    this.onSave = null;
    this.time = 0;
    this.frameNo = 0;
    this.prompts = new Prompts(this);   // (what the keys do, at what is aimed at: ui/prompts.js)
    this.map = new MapView();
    this.wholeMap = new WholeMap(this);   // (/map show: the maps with all the planet on them; ui/mapall.js)
    this.inv = new Inventory();
    this.gather = new Gathering(this);
    this.craft = new Crafting(this);
    this.explored = new Set();   // chunks discovered (keys "cx,cy")
    this.lastChunk = null;
    this.placeName = '';
    this.build = new BuildMode(this);
    this.house = { big: false };
    this.admin = false;          // the creative mode's: endless objects and building for free anywhere
    this.gamemode = 'survival';  // game mode (/gamemode): survival, creative or spectator
    this.rules = { ...RULES };   // the world's rules (/gamerule): everyone's, like the world
    this.worldSpawn = null;      // where new characters appear (/setworldspawn); without it, in the village
    this.weatherLock = null;     // the weather an op set (/weather): { w, until } (until null: endless)
    this.difficulty = 'normal';  // the world's difficulty (/difficulty): peaceful, easy, normal or hard
    this.defaultGamemode = 'survival';   // the mode new characters start in (/defaultgamemode)
    this.worldSaving = true;     // whether the world is saved (/save-off in the terminal stops it)
    this.spectating = null;      // whom the spectator follows (/spectate)
    this.systems = [];           // game layers that plug in: weather, garden, neighbours… (see hook)
    this.stats = this.addSystem(new Stats());
    this.skills = this.addSystem(new Skills(this));
    this.days = this.addSystem(new TimeSystem(this));
    this.puddles = this.addSystem(new Puddles(this));   // (the soil's wetness and the puddles, after the rain: src/puddles.js; after days)
    this.barrow = this.addSystem(new Barrow(this));   // the wheelbarrow, pushed with both hands (before carry: its hint wins)
    this.vehicles = this.addSystem(new Vehicles(this));   // motor vehicles: the world's records, getting in, driving (src/vehicles.js, drive.js)
    this.garage = new Garage(this);   // the home garage: its door, the vehicle kept in it (src/garage.js; ?garaje=0 off)
    this.workshop = this.addSystem(new Workshop(this));   // the vehicles' parts mended: spare parts, the lift and the mechanic (src/workshop.js; ?averias=0 off)
    this.fuelPump = this.addSystem(new FuelPump(this));   // the fuel pumps: filling a vehicle or cans, paid by the litre (src/fuelpump.js)
    this.plans = this.addSystem(new Plans(this));   // what is drawn with B, and the hammer that builds it (src/plans.js; before whatever else offers a target)
    this.wreck = this.addSystem(new Wreck(this));   // fences a vehicle breaks and the hammer mends; the sledgehammer and its rubble (src/wreck.js; before wear: a broken fence first)
    this.wear = this.addSystem(new Wear(this));   // what is built ages, and the hammer repairs it (src/wear.js)
    this.works = this.addSystem(new Works(this));   // the crew's sites, hiring it and the upkeep (src/works.js; after plans and wear: its hammer target is the last)
    this.refit = this.addSystem(new Refit(this));   // Nilo's refit catalogue: your house's look, with a preview (src/refit.js)
    this.houseplans = this.addSystem(new HousePlans(this));   // house plans to lay out with B, and the Copy tool (src/houseplans.js)
    this.carry = this.addSystem(new Carry(this));   // weight and things in the arms (the default; ?inventario=casillas: the slots. Before the bow, so its hint wins)
    this.archery = this.addSystem(new Archery(this));   // the bow (before what is done with E or with the tool)
    this.firearms = this.addSystem(new Firearms(this));   // the hunting rifle, the shotgun and the gun counter (src/firearms.js; after the bow, whose aim and targets it uses)
    this.villageSites = this.addSystem(new VillageSites(this));   // where the village's buildings stand in this world, chosen once (src/villagesites.js)
    this.board = this.addSystem(new Board(this));
    this.farm = this.addSystem(new Farm(this));
    this.ranch = this.addSystem(new Ranch(this));
    this.horse = this.addSystem(new Horse(this));   // the horse from the saddle: bond, whistle (N), gallop stamina, spooks (Plan F, src/horse.js)
    this.saddlebags = this.addSystem(new Saddlebags(this));   // the horse's saddlebags: shared with the couple, one writer at a time (Plan F, src/saddlebags.js)
    this.chestlock = this.addSystem(new ChestLock(this));   // a chest of the world: one writer at a time, playing together (src/chestlock.js)
    this.freshness = this.addSystem(new Freshness(this));   // the catch going off, and cleaning and salting it (src/freshness.js)
    this.horsecare = this.addSystem(new HorseCare(this));   // what the horse eats and drinks, its shoes, being sore (Plan R4-2, src/horsecare.js)
    this.horselead = this.addSystem(new HorseLead(this));   // led by the reins, and tied (Plan R4-4, src/horselead.js)
    this.horseacts = this.addSystem(new HorseActs(this));   // the Bow and the shy of a horse nobody rides, for everybody (Plan F phase 2, src/horseacts.js)
    this.horselife = this.addSystem(new HorseLife(this));   // breathing, ears and startles at loud noises and fast cars (ROADMAP FASE 5, src/horselife.js)
    this.cart = this.addSystem(new Cart(this));   // the horse cart: hitched, driven, parked; its passenger (Plan R4-5, src/cart.js)
    this.family = this.addSystem(new Family(this));
    this.fishing = this.addSystem(new Fishing(this));
    this.traps = this.addSystem(new Traps(this));   // the fish traps and their buoys (src/traps.js)
    this.rodrest = this.addSystem(new RodRest(this));   // the rod laid on its rest, with its bell (src/rodrest.js)
    this.wind = this.addSystem(new Wind(this));   // the wind, the same for everyone (src/wind.js, Plan R3: it carries the scent; before wildlife, which reads it)
    this.wildlife = this.addSystem(new Wildlife(this));
    this.predators = this.addSystem(new Predators(this));   // wolves and foxes: packs, howls, kill sites, scavengers (src/predators.js, Plan R3-5; after wildlife, whose list holds them)
    this.fauna2 = apagada('fauna2') ? null : this.addSystem(new Fauna2(this));   // the wild rabbits and the gulls, each game's own (src/fauna2.js)
    this.visitors = this.addSystem(new Visitors(this));   // the birds and the rabbits seen coming to the garden (src/visitors.js; after wildlife: they count together)
    this.rest = this.addSystem(new Rest(this));
    this.down = this.addSystem(new Down(this));   // (on the ground, the body loose: src/down.js, three/ragdoll.js)
    this.deaths = this.addSystem(new Deaths(this));   // who is dead of somebody's fists, and until which day (src/deaths.js; before brawl and the neighbours, who ask it)
    this.glut = this.addSystem(new Glut(this));   // what each shop has bought of each thing lately: it pays less for a lot of the same (src/glut.js)
    this.brawl = this.addSystem(new Brawl(this));
    this.loosebig = this.addSystem(new LooseBig(this));   // (a log or a sack let go on a slope, kicked or run into: src/loosebig.js)
    this.hats = this.addSystem(new Hats(this));   // (the hat comes off: src/hats.js)
    this.races = this.addSystem(new Races(this));   // (time trials from the board: src/races.js)
    this.shows = this.addSystem(new Shows(this));   // (shows in the plaza some nights: src/shows.js)
    this.tattoo = this.addSystem(new Tattooist(this));       // (tattoos: the session, how they heal and the small trade: src/tattooist.js)
    this.stranger = this.addSystem(new StrangerJob(this));   // (a stranger's errand in parts: src/strangerjob.js)
    this.groups = this.addSystem(new Groups(this));   // (the village's groups and their liking: src/groups.js)
    this.legends = this.addSystem(new Legends(this));   // (Paco's word on the legendary animals: src/legends.js)
    this.felling = this.addSystem(new Felling(this));   // (the trees that fall: src/felling.js)
    this.coach = this.addSystem(new Coach(this));   // (the stagecoach to the hamlets: src/coach.js)
    this.wildhorses = this.addSystem(new WildHorses(this));   // (wild horses and taming them: src/wildhorses.js)
    this.fair = this.addSystem(new Fair(this));
    this.inn = this.addSystem(new Inn(this));   // (lodged at Anselmo's inn: src/inn.js)   // (the travelling fair by the plaza: src/fair.js)
    this.rent = apagada('alquiler') ? (this.addSystem(new RentKeeper()), null) : this.addSystem(new Rent(this));   // (the inn's room by the week, the flat over Bruno's: src/rent.js)
    this.stealth = this.addSystem(new Stealth(this));   // (who has noticed you: src/stealth.js)   // (fist fights: src/brawl.js)
    this.doorWalk = this.addSystem(new DoorWalk(this));   // walking up to a door and pushing it (src/doorwalk.js)
    this.crew = this.addSystem(new Crew(this));   // riding as a passenger in someone else's boat
    this.boats = this.addSystem(new Boats(this));   // the sailing dinghy and the motorboat: their gait, fuel and sound (src/boats.js, ?masbarcos)
    this.neighbors = this.addSystem(new Neighbors(this));
    this.clothes = this.addSystem(new ClothesShop(this));   // the shop assistant at each clothes counter (src/clothesshop.js)
    this.rep = this.addSystem(new Reputation(this));   // the village's reputation (after stats and neighbors: an old game is born from them)
    this.gossip = this.addSystem(new Gossip(this));   // what the village knows about you, and who has heard it (src/gossip.js)
    this.huntcode = this.addSystem(new Code(this));   // the hunter's code, Paco's respect, the deer call and the cast antlers (src/huntcode.js, Plan R3-4; before hunt: the call in the hand)
    this.hunt = this.addSystem(new Hunt(this));   // hitting animals (before creatures: it goes for what is aimed at)
    this.tracks = this.addSystem(new Tracks(this));   // prints, blood and the locked trail (src/tracks.js, Plan G; drawn by three/tracks3d.js)
    this.combat = this.addSystem(new Combat(this));
    this.needs = this.addSystem(new Needs(this));   // thirst, stamina, rest, air and sleep (health and hunger stay in combat)
    this.body = this.addSystem(new Body(this));   // the body: dirt, mud, wet, snow, blood, felt temperature, growth clocks (feeds needs through body.factors: right after needs)
    this.pipes = this.addSystem(new Pipes(this));   // running water through the pipes laid with B, from a well to a sink, a basin or a tub (src/pipes.js)
    this.laundry = this.addSystem(new Laundry(this));   // the worn clothes' dirt and their wash (src/laundry.js, ?ropasucia=0: none)
    this.dive = this.addSystem(new Dive(this));   // the finds on the sea and lake beds, while swimming
    this.mobs =this.addSystem(new Mobs(this));   // the light and the creatures outside, at night
    this.xp = this.addSystem(new Experience(this));   // experience and levels
    this.machines = new Machines(this);   // the oven and the still, which take their time
    this.trades = new Trades(this);       // the deals with the neighbours
    this.maps = this.addSystem(new Maps(this));   // maps (objects) and the compass
    this.route = this.addSystem(new Route(this));   // the marked route: a pin on the big map and the way to it (Plan J)
    this.marks = this.addSystem(new MapMarks(this));   // your own marks on the map, and your couple's
    this.phone = apagada('telefono') ? null : this.addSystem(new Phone(this));   // the mobile phone: its battery and its screen (src/phone.js)
    this.papermap = apagada('mapapapel') ? null : this.addSystem(new PaperMap(this));   // a paper map unfolded, without you on it (src/papermap.js)
    this.places = this.addSystem(new Explore(this));
    this.caves = this.addSystem(new Caves(this));   // the caves and mines of now: the cave map, ropes, slopes, their ends, the refund of the old ones (src/caves.js)
    this.collection = this.addSystem(new Collection(this));
    this.nature = this.addSystem(new NatureBook(this));   // the nature book (src/nature.js, Plan G; after collection: its backfill reads it)
    this.achievements = this.addSystem(new Achievements(this));
    this.story = this.addSystem(new Story(this));
    this.tale = this.addSystem(new MainStory(this));   // the main story, chapter by chapter (src/mainstory.js; ?historia=0: none)
    this.steps = this.addSystem(new Steps(this));   // the first steps
    this.guide = this.addSystem(new Guide(this));   // the missions that teach everything else
    this.playTime = this.addSystem(new PlayTime());   // how long this character has been played (src/playtime.js)
    this.recap = this.addSystem(new Recap(this));   // what was done this session, for the loading screen (after the statistics and the time played)
    this.live = this.addSystem(new Live(this));   // playing together live
    this.social = this.addSystem(new Social(this));   // greeting and provoking people (Y or right click on someone)
    this.couple = this.addSystem(new Couple(this));   // a kiss and a hug for your partner, the pink heart (src/couple.js; after social and live)
    this.talk = this.addSystem(new Talk(this));   // talking to a neighbour: subtitles and a list of options (talk.js)
    this.costumes = this.addSystem(new Costumes(this));   // the neighbours dressed up on a feast's day (src/costumes.js)
    this.remarks = this.addSystem(new Remarks(this));   // what the neighbours say about how you look (src/remarks.js; after social: it speaks through social.say)
    this.law = this.addSystem(new Law(this));   // the law: crimes, bounties, the constable and the cell (src/law.js; after neighbors and barrow)
    this.licences = this.addSystem(new Licences(this));   // hunting, fishing, weapons, driving and boating licences, and lacking one (src/licences.js; after law)
    this.business = this.addSystem(new Business(this));   // the players' own shops and taverns (src/business.js; after neighbors, barrow and social)
    this.lots = this.addSystem(new Lots(this));   // the plots for sale and whose each one is (src/lots.js; after places, villageSites, barrow and business)
    this.worldNews = this.addSystem(new WorldNews());   // what a game of an older world is told once (src/worldversion.js)
    this.dells = this.addSystem(new Dells(this));   // dry hollows and sinkholes in the hills, past the land already seen (src/dells.js; after places and lots)
    this.mesas = this.addSystem(new Mesas(this));   // small table hills with steep rocky sides and a ramp, past the land already seen (src/mesas.js; after dells)
    this.hamletHouses = this.addSystem(new HamletHouses(this));   // a house bought in a hamlet, and waking there (src/hamlethouses.js)
    this.lampOil = this.addSystem(new LampOil(this));   // the oil of the old lamps one puts in a house (src/lampoil.js)
    this.handLamp = this.addSystem(new HandLamp(this));   // the torch or the lamp in the hand: lit, put out, set down and its oil (src/handlamp.js)
    this.rentout = this.addSystem(new RentOut(this));   // a house of yours let to a tenant (src/rentout.js)
    this.homes = this.addSystem(new Homes(this));   // your houses bought on the plots, and where you wake (src/lothouses.js; after lots)
    this.tables = this.addSystem(new TableGames(this));   // dice and tiles, with bets (src/tablegames.js; after neighbors, barrow and social)
    this.missions = this.addSystem(new Missions(this));   // the jobs, alone or in company (src/missions.js; after ranch, talk and live)
    this.rumours = this.addSystem(new Rumours(this));   // the places the neighbours tell you of (src/rumours.js; after places and talk)
    this.chatter = this.addSystem(new Chatter(this));   // the neighbours talking among themselves (src/chatter.js)
    this.carReact = this.addSystem(new CarReact(this));   // the neighbours and children stepping aside from vehicles, and calling out at fast ones (src/carreact.js; after neighbors, vehicles and social)
    this.travellers = this.addSystem(new Travellers(this));
    this.encounters = this.addSystem(new Encounters(this));
    this.bounty = apagada('cazarrecompensas') ? null : this.addSystem(new Bounty(this));   // (bounty hunters after you, and outlaws to bring in: src/bounty.js)
    this.folkSpace = this.addSystem(new FolkSpace(this));   // (nobody stands inside anybody else: src/folkspace.js; after all who walk)
    this.city = this.addSystem(new City(this, CityShops));   // (Castelló, 26 km from the village: src/city.js)
    this.townshare = this.addSystem(new TownShare(this));   // (the same cars and people for all who play: src/townshare.js; before both)
    this.traffic = this.addSystem(new Traffic(this));   // (the cars of the towns, driving and parked: src/traffic.js)
    this.police = this.addSystem(new Police(this));   // (the police of the towns and how much they want you: src/police.js)
    this.loans = this.addSystem(new Loans(this));   // (homes and vehicles by instalments: src/loans.js)
    this.dealer = this.addSystem(new CarDealer(this));   // (new cars for coins, in Castelló: src/cardealer.js)
    this.streetTheft = this.addSystem(new StreetTheft(this));   // (taking a car of the street: src/streettheft.js)
    this.boundary = this.addSystem(new Boundary(this));   // (the wall round Madrigal, for now: src/boundary.js)
    this.passers = this.addSystem(new Passers(this));   // (the people on their pavements: src/passers.js; after the traffic, whose cars they look at)
    this.ambience = this.addSystem(new Ambience(this));   // (the sound of where you are: src/ambience.js)   // (what happens on the roads now and then: src/encounters.js)   // the travellers of the roads (src/travellers.js; after places, talk and rumours)
    this.animalCalls = this.addSystem(new AnimalCalls(this));   // (the farm's and the wild's voices near you: src/animalcalls.js)
    this.monsterSounds = this.addSystem(new MonsterSounds(this));   // (skeletons, zombies and bats heard near you: src/monstersounds.js)
    this.otherSteps = this.addSystem(new OtherSteps(this));   // (the footsteps of the neighbours and the other players near you: src/othersteps.js; after neighbors, family, travellers, encounters and live)
    this.money = 0;
    this.buffs = {};             // food effects: { rapido: until when, incansable: … }
    // Slow motion (see slowScale): timeScale, where it is now; timeScaleTarget, where it goes; simScale, what the last
    // steps really used (1 unless alone with the tab in sight: what the drawing uses for the bodies and the particles)
    this.timeScale = 1; this.timeScaleTarget = 1; this.simScale = 1;
    this.wheel = null;           // the tool wheel (main.js makes it: not on the server)
    this.needsBar = null;        // the status bars (main.js makes it: not on the server; src/ui/needsbar.js)
    this.minimap = null;         // the minimap and the compass strip (main.js makes it; src/ui/minimap.js)
    this.quick = null;           // the places near, M held (main.js makes it; src/ui/quickplaces.js)
  }

  resize() { this.view3d.resize(); }

  // ---------- systems ----------
  // Each system may have: reset(save), save(out), update(dt), interact(player, scene), objects(scene),
  // entities(scene), hint(), onDay(day)…
  // Each one is isolated: if one fails, those after it go on (on the server, so everyone's crops and
  // animals do not stop because of a fault in something else) and it is reported (see faults.js). Except on loading and
  // saving: a system that does not load or save whole must stop, rather than half-save over the good data
  addSystem(sys) { this.systems.push(sys); return sys; }
  hook(name, ...args) {
    const strict = name === 'reset' || name === 'save';
    for (const s of this.systems) {
      const f = s[name];
      if (!f) continue;
      if (strict) f.apply(s, args);
      else try { f.apply(s, args); } catch (e) { reportFault(e, faultName(s, name)); }
    }
  }

  // ---------- game ----------
  // deltas: the player's changes to the world, loaded from IndexedDB
  start(save, deltas = new Map()) {
    save = toEuro(checkSave(save), deltas);   // (what is of the wrong type counts as missing: savecheck.js; one from before the euro: eurosave.js)
    const owed = retireItems(save, deltas);
    this.build.carry = null;   // (what was being moved in the game before this one is not this one's)
    // There is only one world. A game from before, from another world, moves to this one: what was built stays where
    // it was, but what depended on that world's nature is forgotten (what was felled, gathered and looted),
    // the explored map and the places discovered
    const moved = save.seed !== undefined && save.seed !== WORLD_SEED;
    if (moved) {
      for (const [k, d] of deltas) if (!k.startsWith('u:')) Object.assign(d, { removed: {}, picked: {}, opened: {}, dived: {}, fished: {}, frostYear: {} });   // (dived: what was taken from the sea bed, dive.js)
      save = { ...save, explored: [], found: [], spotted: [], lookouts: {} };
    }
    setFamilyHouse(save.house?.family);   // (before making the village: with the family house, its garden changes)
    this.world?.stopWakes?.();   // (the world played before: its fires' timers, world/scenes.js fireWake)
    this.world = new Overworld(WORLD_SEED, deltas);
    this.world.onTouch = k => this.live.touched(k);
    if (BAKERY_ON) this.world.ovenCold = (tx, ty) => ovenCold(this, tx, ty);   // (the bread ovens' fire only while they are hot: bakery.js)
    if (moved) for (const k of deltas.keys()) this.world.dirty.add(k);   // so it is saved that way at once
    this.world.clock = save.clock || 0;
    this.inv = new (weightMode() ? WeightInventory : Inventory)(save.inventory);   // (the weight one, unless ?inventario=casillas or on the world server: carry.js)
    if (!save.inventory) for (const [id, n, extra] of START_KIT) this.inv.add(id, n, extra);   // new game: starting kit (extra: a full canteen's sips)
    this.invSpill = this.inv.spill;   // (materials of old furniture that did not fit: left at one's feet at the start)
    // (games from before the shovel get it once: the pala mark goes in the save; if it does not fit, at one's feet)
    const shovel = !!save.inventory && !save.pala;
    if (shovel && this.inv.add('pala_hierro', 1)) this.invSpill.push(['pala_hierro', 1]);
    // (and the hammer, the same way: the mark is hammer, 2 once Nilo has told what it is for)
    const hammer = !!save.inventory && !save.hammer && !Profile.server;
    if (hammer && this.inv.add('hammer', 1)) this.invSpill.push(['hammer', 1]);
    this.hammerTold = !save.inventory || save.hammer === 2;
    // (the inn grew, 2026-12-13: once, what one had built where it stands now goes, and comes back to one. world/scenes.js
    // reopenInn. Only one's own world: a shared one is everybody's, and its mark stays as it was in one's own save)
    const ownWorld = !save.sharedWorld && !Profile.server;
    // (2: its upper storey, 2026-12-13.40, the upper floor over the tavern and its stairs)
    this.innFix = ownWorld ? 2 : save.innFix || 0;
    const innBack = ownWorld && save.inventory && (save.innFix || 0) < 2 ? this.world.reopenInn() : [];
    // Clothes: a new game starts with those chosen when making the character, with no backpack; those from before
    // there were clothes, with their own and a backpack (so they lose nothing they carried)
    if (!save.inventory?.equip) this.inv.equip = clothesFor(save.player.look, !!save.inventory);
    else if ((save.inventory.wardrobe || 1) < 2) this.inv.equip.calcetines ??= clothesFor(save.player.look).calcetines;   // socks came later
    this.inv.onChange = () => { this.craft.check(); this.onInventory?.(); };
    this.craft.reset(save);
    this.onInventory?.();
    this.rules = { ...RULES, ...(save.rules || {}) };
    this.worldSpawn = save.worldSpawn || null;
    this.weatherLock = save.weatherLock || null;
    this.difficulty = DIFFICULTIES[save.difficulty] ? save.difficulty : 'normal';
    this.defaultGamemode = GAMEMODES[save.defaultGamemode] ? save.defaultGamemode : 'survival';
    this.spectating = null;
    this.lastInput = this.time;
    this.setGamemode(save.gamemode || (save.admin ? 'creative' : save.inventory ? 'survival' : this.defaultGamemode));   // (old ones: admin mode was creative; new ones, the world's)
    camFromSave(save.cam3d);
    this.money = Math.max(0, Math.round(save.money));   // (cents: realprices.js)
    this.addMoney(0);
    this.gather.reset(save);   // (with what lay on the world's ground: groundsave.js)
    const p = { ...save.player };
    // Plan CR P6: a character of before the new creator gets its MakeHuman head and body once, from its look (folk.js), kept in
    // look.mh so that a haircut does not change its face; the creator is offered once to retouch it (menus.js offerRetouch;
    // the mark retouch: 0 offered yet, 1 done or not needed)
    this.retouchOffer = save.retouch === 0;
    if (MH_ON && !Profile.server && p.look && typeof p.look === 'object' && !p.look.mh) {
      const mh = mhOfLook(p.look, true);
      if (mh) { p.look = { ...p.look, mh: packMh(mh) }; this.retouchOffer = !save.retouch; }
    }
    this.ui = save.ui && typeof save.ui === 'object' ? save.ui : null;   // (the character's own of the interface: accent, its colour: ui/skin.js)
    this.house = { big: !!save.house?.big, family: !!save.house?.family, built: !!save.house?.built, v: save.house?.v ?? 1, lodger: !!save.house?.lodger };
    { const style = cleanLook(save.house?.style); if (style) this.house.style = style; }   // (its look from Nilo's catalogue, src/refit.js: layHouse puts it back)
    // (a new game: no house, a room at Anselmo's inn; the house waits for sale: inn.js, game.buyHouse)
    const fresh = !save.inventory && !save.house;
    if (fresh) this.house.lodger = true;
    // Your house is part of the world. If the game does not have it yet (it is new, or from when the house was a
    // separate room), it goes up now; the furniture of that room moves inside.
    if (p.inside) { const [hx, hy] = this.homeSpot(); Object.assign(p, { inside: false, x: hx, y: hy, view: 'front', dir: null }); }
    const [sx, sy] = this.worldSpawn || [SPAWN.x, SPAWN.y];   // (a new character, wherever the world says)
    this.player = new Player({ ...p, x: save.inventory ? p.x ?? sx : sx, y: save.inventory ? p.y ?? sy : sy });
    if ((fresh && !this.worldSpawn) || save.wakeInn) Object.assign(this.player, { x: INN.x0 + 2, y: INN.y0 + 4.7, z: INN.H, floor: INN.H });   // (waking up in your room upstairs)
    this.player.ghost = this.gamemode === 'spectator';
    this.player.onExert = n => this.combat.exert(n);   // (running and jumping make you hungry)
    // (a jump costs stamina and delays its refill: needs.js; riding, the horse pays it, and a winded horse does not jump: horse.js)
    this.player.onJump = () => (this.player.mount ? this.horse.jumpSpend() : this.needs.spend(RATES.jump, true));
    this.player.canJump = () => !this.player.mount || this.horse.canJump();
    this.player.onRide = ev => this.horse.onRide(ev);   // (riding: a sliding stop, a refusal, a crash: horse.js)
    this.player.onFall = v => this.down.fell(v);
    this.player.stepKind = () => this.stepKind();   // (what the feet are on, for the sound of the steps)   // (a landing from high up: src/down.js)
    this.player.onLand = () => this.farm.trample(this.player);   // (landing from a jump on tilled earth undoes it)
    this.player.onSplash = (x, y, n, lv) => { this.gather.splash(x, y, n, 1, lv); Audio.splash(); };   // (on falling into the water or jumping out of it)
    this.player.pondAt = (x, y) => (this.scene === this.world && this.dells ? this.dells.pondDepth(x, y) : 0);   // (wading a dell's pond, and swimming in it, at its own level: entities.js inWater)
    this.player.pondLv = (x, y) => pondLevel(this.dells, x, y);
    hud.faces = { ...hud.faces, Nilo: NILO_LOOK, [this.player.name]: this.player.look };
    this.scene = this.world;
    this.underRoof = this.underGlass = false;
    if (owed.length && !Profile.server) { for (const [id, n] of owed) this.giveBack(id, n); hud.toast(t('toast.old.no_enchant'), 'good'); }
    if (owed.iron && !Profile.server) hud.toast(t('toast.old.all_iron'), 'good');
    if (owed.spell && !Profile.server) hud.toast(t('toast.old.no_spells'));
    if (hammer) hud.toast(t('toast.hammer'), 'good');
    if (innBack.length) { for (const { id, n, from } of innBack) this.giveBack(id, n, from); hud.toast(t('toast.inn_reopened'), 'good'); }
    if (shovel && !Profile.server) hud.toast(t('toast.old.shovel'), 'good');
    // What the player had in their room goes first (inside the house); then the house goes up with
    // its default furniture, which only takes the tiles left free. It comes after making the player,
    // because what does not fit goes back to the backpack through them.
    if (!this.house.built && !this.house.lodger) { this.migrateRoom(save.house); this.layHouse(this.houseSize, true); this.house.built = true; this.house.v = 4; }
    // Games from when houses were half the size: the house grows backward and to the sides (the door stays)
    if (this.house.v < 2) { this.layHouse(this.houseSize, false); this.makeRoomForBeds(); this.house.v = 2; }
    // On growing, the bed and the hearth were left in the middle of the room: back to their place, against the wall
    if (this.house.v < 3) { this.tidyHouse(); this.house.v = 3; }
    // Houses had a candelabrum of their own, which also came out when roofs were put: no longer. In yours a real one is
    // hung (it is put out, removed and moved like any other), where it goes in new houses
    if (this.house.v < 4) { this.hangHouseLamp(); this.house.v = 4; }
    // (without the 'NaN,NaN' that the caves' stairs noted when they went up to the lighthouse by mistake, until
    // 2026-11-11)
    this.explored = new Set((save.explored || []).filter(k => typeof k !== 'string' || !k.includes('NaN')));
    // (the icons of what is carried and of the food, in spare moments: see icons.js)
    // (still: the player at the same spot, within half a metre, for 2 s, looked at only when a step is due: the icons' own
    // graphics context is not made while moving)
    if (this.view3d !== NO_VIEW) {
      const calm = { x: NaN, y: NaN, t: 0 };
      prewarmIcons(() => this.inv.slots.filter(Boolean).map(s => s.id), itemIcon, () => {
        const p = this.player, now = performance.now();
        if (!p) return true;
        // (written as !(d <= 0.5) so the first look, with no anchor yet (NaN), counts as moving and sets it)
        if (!(Math.hypot(p.x - calm.x, p.y - calm.y) <= 0.5)) { calm.x = p.x; calm.y = p.y; calm.t = now; }
        return now - calm.t > 2000;
      });
    }
    this.wholeMap.forget(); this.wholeMap.wanted = !!save.mapAll;   // (its own of each player: /map show; on at the first sync, with who is op known)
    this.lastChunk = null;
    this.placeName = this.placeSub = '';
    this.room = null;
    Audio.indoors = this.indoors;
    clearKeys();
    this.mode = 'play';
    // (saved while moving a thing, B › Move: its materials, as on letting go of it. build.js dropCarry)
    for (const [id, n] of (typeof save.moving === 'string' && BUILDABLE[save.moving]?.cost) || []) { const left = this.inv.add(id, n); if (left) (this.invSpill ||= []).push([id, left]); }
    for (const [id, n] of this.invSpill || []) this.gather.throwOut(id, n);
    this.invSpill = null;
    this.build.toggle(false);
    this.hook('reset', save);
    this.updatePlace();
    this.view3d.snap();
  }
  snapshot() {
    if (!this.player) return null;
    this.felling?.flush();   // (a tree on its way down: what it leaves is saved)
    const player = this.player.toSave();
    if (this.scene?.kind === 'grid') Object.assign(player, { inside: false, x: this.scene.exitTo.x, y: this.scene.exitTo.y });   // in a cave, the entrance is saved
    const out = {
      world: WORLD, eur: 1, eurW: 1, seed: this.world.seed, player, explored: [...this.explored],
      inventory: this.inv.toSave(), clock: Math.round(this.world.clock),
      ...this.craft.toSave(), house: { big: this.house.big, family: this.house.family, built: !this.house.lodger || !!this.house.built, v: this.house.v, ...(this.house.lodger && !this.house.built ? { lodger: true } : {}), ...(this.house.style ? { style: { ...this.house.style } } : {}) }, money: this.money,
      groundDrops: dropsToSave(this), pala: 1, innFix: this.innFix, hammer: this.hammerTold ? 2 : 1, retouch: this.retouchOffer ? 0 : 1, gamemode: this.gamemode, rules: this.rules, worldSpawn: this.worldSpawn, weatherLock: this.weatherLock, difficulty: this.difficulty, defaultGamemode: this.defaultGamemode, cam3d: camToSave(), volumes: Settings.volumes(), lang: savedLang(),
    };
    if (this.ui) out.ui = this.ui;
    if (this.wholeMap.wanted) out.mapAll = 1;
    if (this.build.carry) out.moving = this.build.carry.id;   // (it is neither in the world nor in the backpack: start)
    this.hook('save', out);
    return out;
  }
  // Game mode, as in Minecraft: in survival what is used is spent and things hurt; in creative, what is
  // used is not spent, the backpack has every object, building is free and nothing hurts; the spectator
  // goes through everything, touches nothing and the others do not see them (only other spectators)
  setGamemode(gm) {
    this.gamemode = GAMEMODES[gm] ? gm : 'survival';
    this.setAdmin(this.gamemode === 'creative');
    if (this.player) this.player.ghost = this.gamemode === 'spectator';
    document.body.classList.toggle('spectator', this.gamemode === 'spectator');
    document.body.classList.toggle('survival', this.gamemode === 'survival');   // (with health and hunger in view)
    this.combat?.paint();
    document.getElementById('admin-tag').textContent = t(this.gamemode === 'spectator' ? 'hud.tag.spectator' : 'hud.tag.creative');
    if (this.gamemode === 'spectator') { this.build.toggle(false); if (this.player?.pose) this.rest.stand(); }
    this.barrow?.onMode(this.gamemode);   // (the spectator pushes nothing: parked where you are)
    this.cart?.onMode(this.gamemode);   // (nor drives a cart)
    this.vehicles?.onMode(this.gamemode);   // (nor sits in a vehicle)
    this.carry?.onMode(this.gamemode);   // (creative and the spectator carry nothing in the arms)
  }
  // Playing, one mode for another. A spectator rides, rows and sits in nothing: the horse and the boat stay where you were
  // (nobody sees a spectator, and E, which gets you down, does nothing). Back from it inside the rock of a cave: to its nearest floor
  modeChanged(was) {
    const p = this.player, sc = this.scene;
    if (!p || was === this.gamemode) return;
    if (this.gamemode === 'spectator') {
      if (p.mount) this.ranch.onDeath();
      if (p.aboard) { p.aboard = null; p.cartSeat = false; } else if (p.boat) this.crew.onDeath(true);
      if (p.down && p.down.kind !== 'dead') this.down.getUp();
    } else if (was === 'spectator') {
      this.spectating = null;
      if (sc !== this.world && sc?.blocked?.(p.x, p.y)) {
        const tx = Math.floor(p.x), ty = Math.floor(p.y);
        let best = null, d = Infinity;
        for (let j = -60; j <= 60; j++) for (let i = -60; i <= 60; i++) { const q = i * i + j * j; if (q < d && !sc.blocked(tx + i + 0.5, ty + j + 0.5)) { d = q; best = [tx + i + 0.5, ty + j + 0.5]; } }
        if (best) { [p.x, p.y] = best; this.view3d.snap(); }
      }
    }
  }
  // What an op asks of this player with a command (from their game or another's): taking you somewhere, giving you
  // something, killing you, setting where you respawn or changing your game mode. by: who asks (null: you)
  fromOp(m, by = null) {
    const said = text => { if (by) hud.toast(`${by} ${text}`, 'net'); };
    if (m.t === 'tp') { if (m.home ? this.teleportHome(true) : this.teleport(m.x, m.y, true)) said(t('op.tp', { to: m.home ? 'home' : 'there' })); }
    else if (m.t === 'give' && ITEMS[m.id]) {
      const n = Math.max(1, Math.min(9999, m.n | 0)), left = this.inv.add(m.id, n);
      if (left) this.gather.throwOut(m.id, left);
      said(t('op.give', { n: String(n), item: itemNoun(m.id) }));
    } else if (m.t === 'kill') this.combat.die(by ? t('op.killed', { name: by }) : t('op.died'));
    else if (m.t === 'spawn' && Number.isFinite(m.x) && Number.isFinite(m.y)) { this.player.spawn = [m.x, m.y]; said(t('op.spawn')); }
    else if (m.t === 'gamemode' && GAMEMODES[m.gm]) { const was = this.gamemode; this.setGamemode(m.gm); this.modeChanged(was); said(t('op.mode', { mode: GAMEMODES[m.gm] })); }
    else return this.fromOp2(m, said);
    this.onSave?.();
  }
  // (the orders of the commands phase: /clear, /effect, /xp, /recipe, /achievement and
  // /title). They return what happened, for whoever asks from their game
  fromOp2(m, said) {
    const inv = this.inv, p = this.player;
    let out = '';
    if (m.t === 'clear') {
      let n = 0;
      inv.slots.forEach((s, i) => {
        if (!s || (m.id && s.id !== m.id)) return;
        const k = m.n ? Math.min(s.n, m.n - n) : s.n;
        if (k <= 0) return;
        inv.take(i, k, true); n += k;
      });
      if (!m.id) for (const [slot, it] of Object.entries(inv.equip)) if (ITEMS[it.id]?.armor) { delete inv.equip[slot]; n++; }
      inv.changed();
      out = m.id ? t('op.out.items', { n: String(n), item: itemNoun(m.id) }) : t('op.out.things', { n });
      said(t('op.cleared', { n }));
    } else if (m.t === 'effect') {
      if (m.give === 'curacion') { this.combat.heal(8); out = t('effect.healed'); }
      else if (m.give && EFFECT_NAMES[m.give]) { this.buffs[m.give] = this.time + Math.max(1, Math.min(3600, m.secs || 30)); out = t('op.effect', { name: EFFECT_NAMES[m.give], n: String(m.secs || 30) }); }
      else if (m.clear) { if (m.clear === 'all') this.buffs = {}; else delete this.buffs[m.clear]; out = t('op.no_effects'); }
      if (out) said(t('op.gave', { what: out.toLowerCase() }));
    } else if (m.t === 'xp' && Number.isFinite(m.n)) {
      const x = this.xp;
      if (m.levels) x.set(xpTo(Math.max(0, (m.set ? 0 : x.level) + m.n)) + (m.set ? 0 : x.into));
      else if (m.set) x.set(m.n); else if (m.n > 0) x.add(m.n); else x.set(x.points + m.n);
      out = t('op.xp', { n: String(x.level), p: String(x.points) });
      said(t('op.xp_told', { n: String(x.level) }));
    } else if (m.t === 'recipe') {
      const n = m.give ? this.craft.grant(m.id) : this.craft.revoke(m.id);
      out = t(m.give ? 'op.recipes.give' : 'op.recipes.take', { n });
      said(t('op.recipes_told', { how: m.give ? 'give' : 'take', n }));
    } else if (m.t === 'achievement') {
      const n = m.grant ? this.achievements.grant(m.id) : this.achievements.revoke(m.id);
      out = t(m.grant ? 'op.adv.give' : 'op.adv.take', { n });
      said(t('op.adv_told', { how: m.grant ? 'give' : 'take', n }));
    } else if (m.t === 'title' && m.text) { hud.title(String(m.text).slice(0, 80)); return null; }
    else return null;
    this.onSave?.();
    return out;
  }
  // What is asked of whoever runs the world (/summon of creatures and farm animals, /kill @e). Returns what
  // happened
  fromHost(m) {
    if (m.t === 'summon' && Number.isFinite(m.x) && Number.isFinite(m.y)) {
      if (m.kind === 'mob' && MONSTERS[m.type]) { this.mobs.summon(m.type, m.x, m.y); return t('op.appeared', { name: MONSTERS[m.type].name.toLowerCase() }); }
      if (m.kind === 'wild') { this.wildlife.summon(m.type, m.x, m.y); return t('op.appeared', { name: ANIMALS[m.type]?.name.toLowerCase() || m.type }); }
      if (m.kind === 'farm') { const a = this.ranch.summon(m.type, m.x, m.y); return a ? t('op.appeared', { name: a.name }) : null; }
      if (m.kind === 'vehicle' && SPEC[m.type]) { const id = this.vehicles.spawn(m.type, m.x, m.y, Number.isFinite(m.a) ? m.a : 0); return id ? t('vehicle.summoned', { name: this.vehicles.name(m.type) }) : null; }   // (a motor vehicle, its fuel full: vehicles.js)
    }
    if (m.t === 'killmobs' && Number.isFinite(m.x)) return t('op.cleared_mobs', { n: this.mobs.clearNear(m.x, m.y, 48) });
    return null;
  }
  // Where one respawns on dying: in your bed (if it is still there), at your point (/spawnpoint) or, if you have none,
  // at home
  respawnSpot() {
    const s = this.player?.spawn;
    if (s?.length === 4) {
      const v = this.world.ownAt('placed', s[2], s[3]), id = v && parsePlaced(v)[0];
      if (!BEDS.has(id)) { this.player.spawn = null; hud.toast(t('bed.gone'), 'warn'); return this.wakeSpot(); }
      // (a bed on a plot no longer yours nor your couple's: a house sold back to Nilo, for sale again or somebody else's. lots.js)
      const h = this.lots?.holderAt?.(s[2], s[3]);
      if (h && !this.lots.mayBuildBy(h, Profile.id || 'me')) { this.player.spawn = null; hud.toast(t('homes.bed_not_yours'), 'warn'); return this.wakeSpot(); }
    }
    return s ? [s[0], s[1]] : this.wakeSpot();
  }
  // Where you wake with no bed of your own to come round in: the home you chose (a house bought on a plot: src/lothouses.js),
  // or the main house (or your room at the inn) as always
  wakeSpot() { return this.hamletHouses?.spot() || this.homes?.spot() || this.homeSpot(); }   // (a house of yours in a hamlet: hamlethouses.js)
  bedSpawn(o) {
    const p = this.player, [tx, ty] = o.tile, s = p.spawn;
    if (s?.length === 4 && s[2] === tx && s[3] === ty) return;
    if (this.homes?.keepsSpawn(tx, ty)) return;   // (a second home's bed, while you chose to wake at your main house)
    p.spawn = [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, tx, ty];
    hud.toast(t('bed.set'), 'good');
  }
  // A fixed name for each scene (the world, or such a level of such a cave), which does not change even if it is
  // rebuilt
  sceneKey(sc) { return !sc || sc === this.world ? 'world' : `g:${sc.id ?? `${sc.caveId}:${sc.depth}`}`; }
  // What is used is not spent, the backpack has every object and building is free (and one can build
  // on village land too): creative mode
  setAdmin(on) {
    this.admin = on;
    this.inv.infinite = on;
    if (this.world) this.world.buildAnywhere = on;
    document.body.classList.toggle('admin', on);
    this.build.onChange?.();
    this.onInventory?.();
  }
  // Saves the world's chunks that changed since last time
  async flush(accountId) {
    const w = this.world;
    if (!w || !w.dirty.size) return;
    const keys = [...w.dirty], now = Date.now();
    w.dirty.clear();
    for (const k of keys) pruneFires(w.deltas.get(k), now);   // (the fires long out go before it is written: world/scenes.js)
    await WorldStore.write(accountId, w.deltas, keys);
  }
  addMoney(n) {
    this.money = Math.max(0, this.money + n);
    hud.money(this.money);
    if (n > 0) this.stats?.add('ganado', n);
    const kept = n > 0 && this.loans?.owed ? this.loans.withhold(n) : 0;   // (an instalment owed: the bank keeps a part, loans.js)
    if (kept) { this.money -= kept; hud.money(this.money); }
  }

  // Is the whole map shown (/map show)? And what the maps take for explored: what is, or all of it. Only to draw: what is explored,
  // for anything else (saving, places, achievements, routes), is this.explored
  get mapAll() { return this.wholeMap.on; }
  set mapAll(v) { this.wholeMap.set(v); }
  get mapSeen() { return this.wholeMap.on ? ALL : this.explored; }
  // Marks the chunks around the player as explored
  explore() {
    const p = this.player, cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK), key = `${cx},${cy}`;
    if (key === this.lastChunk) return;
    this.lastChunk = key;
    const R = this.places?.look?.radius(p.x, p.y) ?? 2;   // (further from the high ground: lookout.js)
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) this.explored.add(`${wrapIndex(cx + dx, CHUNK)},${cy + dy}`);
  }
  // As far as the world goes for now (planet.js LIMIT): there one stops, and can go on along the edge; a vehicle is left where it is
  aroundPlanet() {
    const p = this.player, dx = p.x - EARTH_HOME.x, dy = p.y - EARTH_HOME.y, d = Math.hypot(dx, dy), away = isAway(p.x, p.y);
    if (d < LIMIT - 1) return;
    if (away && awayEdge(p.x, p.y).d > 0.05 - AWAY_EDGE) return;   // (the other land: as far as its municipality)
    if (this.vehicles?.seat) this.vehicles.getOut(true);
    const k = (LIMIT - 1.01) / d;
    if (away) [p.x, p.y] = holdAway(p.x, p.y, AWAY_EDGE - 0.5); else { p.x = EARTH_HOME.x + dx * k; p.y = EARTH_HOME.y + dy * k; }
    p.vx = p.vy = 0;
    if (!(this.time - this.edgeTold < 8)) { this.edgeTold = this.time; hud.toast(t(away ? 'edge.wall' : 'earth.edge'), 'warn'); }
  }
  // The spectator following someone (/spectate) goes where they go (if they are gone, or stop being a spectator, it
  // ends)
  followSpectated() {
    const peer = this.live.others.find(x => x.id === this.spectating && x.playing), e = peer?.entity;
    if (this.gamemode !== 'spectator' || !peer) { this.spectating = null; return; }
    if (!e || peer.sc !== 'world') return;
    // (if the one followed jumps far, or one starts following someone far away, in the dark like a /tp: otherwise the
    // camera would run there, making everything in between on the way)
    const far = Math.hypot(dxOf(e.x, this.player.x), e.y - this.player.y) > JUMP_COVER;
    this.player.x = e.x; this.player.y = e.y;
    if (far) this.coverJump();
  }
  // The name of the place (village or biome) and coordinates, with the village at (0, 0)
  updatePlace() {
    const p = this.player;
    const sc = this.scene;
    const rooms = this.underRoof && sc === this.world; let name = sc?.kind === 'grid' ? sc.name : this.underRoof ? this.houseName() : inBounds(p.x, p.y) ? VILLAGE_NAME : (sc === this.world && landAt(p.x, p.y) !== WILD0 && townNear(p.x, p.y)) || t(riverKey(p.x, p.y) || 'biome.' + this.world.gen.biomeAt(p.x, p.y));
    const street = sc === this.world && !this.underRoof ? (cityStreet(p.x, p.y) !== null && this.city?.rooms.nameAt(p.x, p.y)) || cityStreet(p.x, p.y) : null;
    if (street !== null) name = townNear(p.x, p.y) || name;
    const land = sc === this.world && !this.underRoof && !p.inside && street === null && !inBounds(p.x, p.y) ? groundName(p.x, p.y, !!riverKey(p.x, p.y)) : '';
    const sub = street !== null ? street : rooms ? this.roomNote(name) : land !== name ? land : '';   // (under the name: your house, if it names the room, and whether it is draughty)
    if (name !== this.placeName || sub !== this.placeSub) { hud.place(sub ? `${name} · ${sub}` : name, !!this.placeName); this.placeName = name; this.placeSub = sub; }
    hud.coords(p.inside ? null : [Math.round(p.x - CENTER.x), Math.round(p.y - CENTER.y)]);
    document.body.classList.toggle('indoors', this.indoors);
    document.body.classList.toggle('underground', sc?.kind === 'grid');
  }
  end() {
    try { this.barrow?.onEnd(); } catch (e) { reportFault(e, 'Barrow.onEnd'); }   // (pushing it: parked where you are, before leaving the shared world)
    try { this.cart?.onEnd(); } catch (e) { reportFault(e, 'Cart.onEnd'); }   // (driving one: the same)
    try { this.vehicles?.onEnd(); } catch (e) { reportFault(e, 'Vehicles.onEnd'); }   // (in a motor vehicle: out, and it is left parked where it is)
    try { this.fuelPump?.onEnd(); } catch (e) { reportFault(e, 'FuelPump.onEnd'); }   // (pumping: dropped, nothing paid or written)
    this.live.left();
    this.world?.stopWakes?.();   // (its fires' timers: world/scenes.js fireWake)
    hud.log.clear();   // (what was said to this one)
    this.covers = (this.covers || 0) + 1;   // (a jump in the dark half done no longer uncovers: see coverJump)
    this.jumping = false; this.view3d.hold = false;
    this.talk.stop();
    this.player = null;
    this.scene = null;
    this.mode = 'menu';
    this.busy = false;
    hud.closeDialog();
    this.prompts.stop();
    hud.prompt(null);
  }

  // ---------- interaction ----------
  // What can be done with E here (text, run) and, sometimes, something more with X (alt: picking up a piece of furniture)
  // (a phone has no cursor: what E is about, found by nearness, says where it is, so its rows go over it, ui/prompts.js;
  // { x, y, h, on }, on false when it is not known)
  // (is x, y in front of the camera, within AHEAD of where it looks? Close by, within 0.45 m, always: one stands in it)
  ahead(x, y) {
    const p = this.player, c = this.view3d?.camera, dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
    if (d < 0.45 || !c) return true;
    const v = (this._fw ||= c.position.clone()); c.getWorldDirection(v);
    const L = Math.hypot(v.x, v.z);
    return L < 1e-3 || (v.x * dx + v.z * dy) / (L * d) > AHEAD;
  }
  pinNear(r, x, y, h = 1.6) {
    if (r) { const a = this.nearAt ||= { x: 0, y: 0, h: 0, on: false }; a.x = x; a.y = y; a.h = h; a.on = true; }
    return r;
  }
  // (the neighbour E is about, for where they stand: neighbors.js gives { npc } and Nilo's id)
  npcOf(r) { if (r?.who) return r.who; const id = r?.npc; return !id ? null : id === 'nilo' ? this.world?.nilo || null : this.neighbors?.people.find(q => q.id === id) || null; }
  nearest() {
    if (this.nearAt) this.nearAt.on = false;
    const p = this.player;
    if (this.busy || this.talk.on || this.mode !== 'play' || !p || this.gamemode === 'spectator') return null;   // (el espectador no toca nada; talking, E is the talk's)
    const sc = this.scene;
    if (this.vehicles?.seat) return this.vehicles.seatAction();   // (in a vehicle: E gets out, vehicles.js)
    if (p.pose) return { text: t('pose.stand_up'), run: () => this.rest.stand() };
    const cut = this.wildhorses?.tame && this.wildhorses.cutAct(); if (cut) return cut;   // (a wild horse on the rope: X held, cut it)
    if (this.fuelPump.run) return this.fuelPump.action(null, null);   // (pumping: E stops it, whatever is aimed at: fuelpump.js)
    if (this.barrow.pushing) return this.barrow.pushAction();   // (the hands on the wheelbarrow: barrow.js)
    if (this.cart.rec) return this.cart.driveAction();   // (on a cart's bench: a door, a neighbour, or getting down; cart.js)
    if (p.aboard) return this.traps.boatAction() || this.crew.action();   // (a buoy aimed at: traps.js)
    if (p.boat) return this.traps.boatAction() || this.crew.ownAction();   // (rowing: E goes ashore and moors the boat)
    // Swimming: a moored boat first (crew.js, only near the surface); then, with a mouse, only the systems' targets the
    // cursor aims at (a find on the bed, fresh water to drink, a boat: kind 'sys'; never a bed, a chair, a chest or a door
    // on the bank); without one, the find in reach (dive.js) or a drink of the water here (needs.js)
    if (p.swim) {
      const r = this.crew.interact(p, sc); if (r) return r;
      if (this.mouse) { const aim = this.aimed(); return aim && aim.kind === 'sys' ? this.actionFor(aim) : (this.mouse.front && this.dive?.action?.(p, sc)) || this.needs.swimAction(p, sc) || null; }
      return this.dive?.action?.(p, sc) || this.needs.swimAction(p, sc) || null;
    }
    // With a mouse, only what is aimed at with the cursor (AIM_REACH tiles away at most). Riding with nothing aimed: get off,
    // and X the saddlebags (horse.js action; anything aimed wins, as for every prompt)
    // (at the door of a job, aiming at that door or at nothing: what the job does there, the door kept on X; missions.js atSpot)
    if (this.mouse) {
      const aim = this.aimed();
      // (in third person, with a door by you that you do not face, not even its job)
      if (aim ? aim.kind === 'door' : !this.mouse.front || !sc.doorNear?.(p.x, p.y)) { const j = this.missions.atSpot(p, sc, aim && (() => this.actionFor(aim))); if (j) return j; }
      return aim ? this.actionFor(aim) : p.mount ? this.horse.action() : this.horselead.action();
    }
    // Without a mouse (on a touch screen, no cursor): whatever is nearest
    for (const s of this.systems) { let r; try { r = s.interact?.(p, sc); } catch (e) { reportFault(e, faultName(s, 'interact')); } if (r) { const n = this.npcOf(r); if (n && this.touchCtx && !this.ahead(n.x, n.y)) continue; return n ? this.pinNear(r, n.x, n.y, 1.9) : r; } }   // (a phone: a neighbour behind one is not offered, ahead)
    const upHere = sc === this.world && sc.upstairs?.(p.x, p.y, p.z);   // (up on an upper floor one built: what is under it is out of reach, world/storey.js)
    // (a phone: only what is in front of the camera, as GTA VI does, the user, 2026-12-26: «I look at the gate and it offers
    // my house's door, right behind me»; the tile one stands in counts)
    const ok = this.touchCtx ? (tx, ty) => this.ahead(tx + 0.5, ty + 0.5) : null;
    const S = upHere ? sc.storey(upHere) : sc;   // (up there: what is up there, through its storey)
    const door = S.doorNear?.(p.x, p.y, 1.5, ok), da = door && (upHere ? this.upperDoorAction(door, upHere) : this.doorAction(door));
    if (da) return this.pinNear(da, door[0] + 0.5, door[1] + 0.5, S.pieceAt?.(door[0], door[1])?.kind === 'gate' ? 1.15 : 2);   // (a field gate is as high as the fence)
    // What is placed, nearest first (the rug last: what is on it, doors and windows before).
    // (what is fixed in the neighbours' houses is not touched)
    const dist = o => (sc.placedDist ? sc.placedDist(o, p.x, p.y) : Math.hypot(o.x - p.x, o.y - p.y));
    const near = (S.placedNear?.(p.x, p.y, 1.3) || []).filter(o => (!ok || this.ahead(o.x, o.y)) && (!o.fixed || this.fixedUsable(o, sc)) && (!S.reaches || S.reaches(p.x, p.y, o.x, o.y)) && !o.upper).sort((a, b) => dist(a) - dist(b));
    const o = near.find(o => o.layer !== 'rug');
    if (o) return this.pinNear(this.inB(this.placedAction(o, true, S), o), o.x, o.y, 1.1);
    if (upHere) return null;
    const hearth = sc.hearthNear?.(p.x, p.y, 1.5, ok);
    if (hearth) return this.pinNear(this.inB(this.hearthAction(hearth), { tile: hearth, placed: 'chimenea' }), hearth[0] + 0.5, hearth[1] + 0.5, 1.2);
    const win = sc.windowNear?.(p.x, p.y, 1.3, ok);
    if (win) return this.pinNear(this.windowAction(win), win[0] + 0.5, win[1] + 0.5, 1.6);
    const rug = near.find(o => o.layer === 'rug');
    return rug ? this.placedAction(rug) : p.mount ? this.horse.action() : this.horselead.action();   // (placedAction: the rug, or something from a newer version)
  }
  // What the mouse points at (AIM_REACH tiles at most and, if the cursor is free, in sight): the first thing
  // the ray cuts, { kind, …, t }; or null (no mouse over the game, or not pointing at anything usable)
  aimed() {
    const p = this.player, sc = this.scene, m = this.mouse;
    if (!m?.in || !sc || !p) return null;
    // (once per frame, unless the scene has changed since: what was just taken must not stay aimed at until the next frame)
    if (m.aimFrame === this.frameNo && m.aimTouches === sc.touches) return m.aim;
    m.aimFrame = this.frameNo; m.aimTouches = sc.touches; m.aim = null;
    if (m.front) return (m.aim = this.inFront(p, sc));
    const ray = this.rayNow();
    if (!ray) return null;
    const O = this.view3d.outliner;
    for (const c of this.aimTargets(p, sc)) {
      if (distTo(c.box, p.x, p.y) > AIM_REACH) continue;
      const g = c.box.abs ? 0 : this.view3d.groundY(sc, c.box.x, c.box.y);
      let t = rayHits(ray.o, ray.d, { ...c.box, y0: c.box.y0 + g, y1: c.box.y1 + g });
      if (t === null || (m.aim && t >= m.aim.t)) continue;
      // (the box only says it may be there: what has a shape is aimed at by its real triangles, see outline.js hit)
      if (c.exact && O) { const e = O.hit(c, sc, p, ray.o, ray.d); if (e === null) continue; if (e !== undefined) t = e; }
      if (!m.aim || t < m.aim.t) m.aim = { ...c, t };
    }
    return m.aim;
  }
  // The mouse when it points at something: the crosshair in first person, the cursor of build mode. Null in third person, where
  // the middle of the screen (this.mouse, front) is only the way the camera looks
  get pointer() { const m = this.mouse; return m?.in && !m.front ? m : null; }
  // What the character has near and in front (FRONT_REACH), of what can be used (aimTargets): an entry of it with t, how far, or
  // null. Only what does something now, so a sign out of its reach does not hide the door beside it
  inFront(p, sc) {
    const fl = Math.hypot(p.face.x, p.face.y) || 1, fx = p.face.x / fl, fy = p.face.y / fl, ray = this.rayNow(), V = this.view3d, W = FRONT_W;
    const more = p.mount || p.driving ? RIDE_REACH : 0, feet = V.groundY(sc, p.x, p.y) + (p.z || 0), last = this.frontKey, L = [];
    const keyOf = c => c.e || c.o || (c.tile ? `${c.kind}${c.tile}` : `${c.kind}${c.box.x.toFixed(1)},${c.box.y.toFixed(1)}`);
    for (const c of this.aimTargets(p, sc)) {
      if (c.kind === 'wild' || c.kind === 'monster') continue;
      const b = c.box, d = distTo(b, p.x, p.y), reach = FRONT_REACH[c.kind === 'sys' ? (c.boat || c.trap || c.find ? 'far' : c.e ? 'who' : 'sys') : c.kind] + more;
      if (d > reach) continue;
      // (at the body's own height: not what is on a terrace overhead, nor down a hole)
      const g = b.abs ? 0 : V.groundY(sc, b.x, b.y), y0 = b.y0 + g, y1 = b.y1 + g;
      if (!p.swim && !b.abs && (y0 > feet + 2.1 || y1 < feet - 0.9)) continue;
      // (the way to its nearest point, or to its middle: whichever the body faces more; or straight ahead, a long thing)
      let cos = W.inside;
      if (d > 0.02) {
        const rx = p.x - b.x, ry = p.y - b.y, u = Math.max(-b.hx, Math.min(b.hx, rx * b.ux + ry * b.uy)), v = Math.max(-b.hy, Math.min(b.hy, rx * b.vx + ry * b.vy));
        const nx = u * b.ux + v * b.vx - rx, ny = u * b.uy + v * b.vy - ry;
        cos = Math.max((nx * fx + ny * fy) / (Math.hypot(nx, ny) || 1), -(rx * fx + ry * fy) / (Math.hypot(rx, ry) || 1));
        if (cos < 0.99) { const t = rayHits([p.x, 0, p.y], [fx, 0, fy], { ...b, y0: -1, y1: 1 }); if (t !== null && t <= reach) cos = 1; }
      } else if (c.kind === 'door') continue;   // (in the doorway: gone through, it is not offered from behind)
      if (cos < FRONT_COS) continue;
      const key = keyOf(c), layer = c.o?.layer;
      let s = d + (1 - cos) * W.turn;
      if (ray && rayHits(ray.o, ray.d, { ...b, y0, y1 }) !== null) s -= W.look;
      if (layer === 'rug') s += W.rug; else if (layer === 'hang') s += W.hang; else if (c.kind === 'placed' && y0 > feet + 0.35) s -= W.top;
      if (key === last) s -= W.same;
      L.push([s, c, d, key]);
    }
    L.sort((a, b) => a[0] - b[0]);
    // (the wheelbarrow and the cart choose by themselves what they do with it: barrow.js, cart.js)
    const any = !!this.barrow.pushing || !!this.cart.rec;
    for (let i = 0; i < L.length && i < 6; i++) if (any || this.actionFor(L[i][1])) { this.frontKey = L[i][3]; return { ...L[i][1], t: L[i][2] }; }
    this.frontKey = null;
    return null;
  }
  // What can be aimed at around the player, each thing with its box (turned, with heights)
  // The camera ray under the mouse, cast once per frame (aimed and needs.waterAim share it), or null
  rayNow() {
    const m = this.mouse;
    if (!m?.in || !this.view3d?.rayAt) return null;
    if (m.rayFrame === this.frameNo && m.rayX === m.x && m.rayY === m.y) return m.ray;
    m.rayFrame = this.frameNo; m.rayX = m.x; m.rayY = m.y;
    return (m.ray = this.view3d.rayAt(m.x, m.y));
  }
  // What of somebody else's (a neighbour's house, a hamlet's) is used all the same: the stations, the fires, the signposts, the beds
  // and the seats, the wells; and the lamps of the places (explore.js placeTile)
  fixedUsable(o, sc) {
    if (o.fixed && (o.upper || sc?.isUp) && INN_OWN.has(o.placed) && inInn(o.x, o.y)) return false;   // (the inn's beds, chests and basins upstairs: inn.js, by the room one has)
    return !!(STATIONS[o.placed] || FIRE_MS[o.placed] || (BAKERY_ON && o.placed === 'encimera' && inBakery(o.x, o.y)) || (o.placed === 'encimera' && inPharmacy(o.x, o.y)) || (o.placed === 'desk' && inNotary(o.x, o.y)) || o.placed === 'signpost' || o.placed === SHELTER || isPump(o.placed) || REST_ANY.has(o.placed) || wellSpec(o.placed) || ((o.placed === 'banera' || o.placed === 'lavabo') && this.inn?.inBath(o.x, o.y)) || (LIGHTS.has(o.placed) && sc === this.world && o.tile && this.places?.placeTile?.(...o.tile))); }
  aimTargets(p, sc) {
    const out = [], R = AIM_REACH + 1, box = (x, y, hx, hy, y0, y1) => ({ ...aabb(x - hx, y - hy, x + hx, y + hy), y0, y1 });
    const upHere = sc === this.world && sc.upstairs?.(p.x, p.y, p.z);   // (up on an upper floor one built: nothing under it, world/storey.js)
    const own = upHere ? sc.storey(upHere) : sc, below = upHere && own._below;   // (own: the storey one is on; below: the one whose upper floor one stands on)
    const sees = (x, y) => !(upHere && below.upperAt(Math.floor(x), Math.floor(y))) && (!sc.reaches || sc.reaches(p.x, p.y, x, y));
    // What is placed, at its size and height (rugs, flush with the floor; paintings hang on the wall: they are not checked
    // for sight)
    for (const o of sc.placedNear?.(p.x, p.y, R) || []) {
      if (o.upper && o.upper !== upHere) continue;   // (what is up on an upper floor: from up there only, world/storey.js)
      if ((o.fixed && !this.fixedUsable(o, sc) && !(TAVERN_SEATS.has(o.placed) && inTavern(o.x, o.y))) || (o.layer !== 'hang' && !(o.upper ? own.reaches(p.x, p.y, o.x, o.y) : sees(o.x, o.y)))) continue;
      // (the open stable can be entered: its walls, separately, and the roof from outside)
      if (o.placed === 'establo' && o.model !== 'establo:shut') {
        const yaw = o.yaw ?? yawOf(o.rot), walls = solidsOf('establo').filter(s => s[1] < 1), roof = this.ranch.houseAround(p) === o ? [] : [[-2, 1.95, -1.5, 2, 3, 1.5]];
        for (const s of placeBoxes([...walls, ...roof], o.x, o.y, yaw)) out.push({ kind: 'placed', o, yaw, box: s });
        continue;
      }
      // (the garage: its walls, its door and its roof one by one, so a vehicle in it is aimed at through the open door; inside,
      // no roof: garage.js)
      if (o.placed === 'carport' && o.free && !o.upper) {
        const yaw = o.yaw ?? yawOf(o.rot), inside = this.garage.here(p.x, p.y) === o;
        for (const s of placeBoxes((solidsOf(o.model || o.placed) || []).filter(s => !inside || s[1] < 1), o.x, o.y, yaw)) out.push({ kind: 'placed', o, yaw, box: s });
        continue;
      }
      if (o.layer === 'rug') { const L = (o.upper || 0) * UP_H; out.push({ kind: 'placed', o, box: { ...(o.obb || aabb(o.fx[0], o.fy[0], o.fx[1], o.fy[1])), y0: L, y1: L + 0.06 } }); continue; }
      let h = hull(vehicleSolids(o.placed) || solidsOf(o.model || o.placed));
      if (!isFinite(h[0])) h = [-0.45, 0, -0.45, 0.45, 0.1, 0.45];
      // (the box of what it draws, if it draws a model: then the ray goes against its real shape)
      const a = { kind: 'placed', o, yaw: o.yaw ?? yawOf(o.rot), box: placeBoxes([h], o.x, o.y, o.yaw ?? yawOf(o.rot))[0] }, mb = this.shapeBox(a, sc);
      if (mb) { a.box = mb; a.exact = true; } else if (o.upper) a.box = { ...a.box, y0: a.box.y0 + o.upper * UP_H, y1: a.box.y1 + o.upper * UP_H };
      if (o.placed === 'rod_rest') { a.exact = false; a.box = { ...a.box, hx: Math.max(0.26, a.box.hx) }; }   // (two thin sticks: its box, and wider)
      out.push(a);
    }
    // Doors, windows and the hearth (building pieces)
    const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    if (sc.contentFor) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of sc.contentFor(cx + dx, cy + dy).objects) {
      if (!o.tile || Math.abs(o.x - p.x) > R || Math.abs(o.y - p.y) > R) continue;
      const [tx, ty] = o.tile, alongX = o.door ? o.door === 'x' : (o.mask & 3) || !(o.mask & 12);
      // (up on an upper floor, only what is built up there, one floor higher; from below, nothing of it. world/storey.js)
      if (o.upper ? o.upper !== upHere : upHere && below.upperAt(tx, ty)) continue;
      if (o.upper) {
        const L = o.upper * UP_H, ub = (x, y, hx, hy, y0, y1) => box(x, y, hx, hy, y0 + L, y1 + L), sh = o.door ? null : o.window && own;
        if (o.door) out.push({ kind: 'door', up: o.upper, tile: o.tile, box: alongX ? ub(tx + 0.5, ty + 0.5, 0.46, 0.12, 0, 2.05) : ub(tx + 0.5, ty + 0.5, 0.12, 0.46, 0, 2.05) });
        else if (sh) { const w = o.placed === 'ventana_contraventanas' && !sh.doorClosed(tx, ty) ? 0.7 : 0.45; out.push({ kind: 'window', up: o.upper, tile: o.tile, box: alongX ? ub(tx + 0.5, ty + 0.5, w, 0.2, 0.88, 2.16) : ub(tx + 0.5, ty + 0.5, 0.2, w, 0.88, 2.16) }); }
        continue;
      }
      if (o.door) {
        // The doorway (open, it still offers to close) and the leaf as it is now: open, it stands inside, by the wall
        const y1 = o.gate ? 1 : 2.05, w = o.gate ? 0.5 : 0.46;
        out.push({ kind: 'door', tile: o.tile, box: alongX ? box(tx + 0.5, ty + 0.5, w, 0.12, 0, y1) : box(tx + 0.5, ty + 0.5, 0.12, w, 0, y1) });
        const leaf = this.view3d?.world?.doorLeaf?.(o.tile), lb = leaf && this.view3d.outliner?.liveBox(leaf);
        if (lb) out.push({ kind: 'door', tile: o.tile, box: lb, exact: true });
      }
      // (the window with its frame, sill and lintel; with open shutters, those too)
      else if (o.window) { const w = o.placed === 'ventana_contraventanas' && !sc.doorClosed?.(tx, ty) ? 0.7 : 0.45; out.push({ kind: 'window', tile: o.tile, box: alongX ? box(tx + 0.5, ty + 0.5, w, 0.2, 0.88, 2.16) : box(tx + 0.5, ty + 0.5, 0.2, w, 0.88, 2.16) }); }
      else if (o.hearth) { const a = { kind: 'hearth', tile: o.tile, o, yaw: o.yaw ?? yawOf(o.rot), box: box(o.x, o.y, 0.5, 0.5, 0, 1.4) }, mb = this.shapeBox(a, sc); if (mb) { a.box = mb; a.exact = true; } out.push(a); }
      // (fences are not aimed at: they are only removed with Remove in build mode, B)
    }
    // Each system's things: the board, caves and temples, trees with fruit, someone else's boat…
    for (const s of this.systems) {
      let more; try { more = s.aimables?.(p, sc, box); } catch (e) { reportFault(e, faultName(s, 'aimables')); }
      // (a model of its own, { name, x, y, yaw }: its box is the model's, and with exact the ray goes against it)
      if (more) for (const a of more) { a.sys = s; if (a.model) { const mb = this.shapeBox(a, sc); if (mb && !a.keepBox) a.box = mb; } out.push(a); }
    }
    // In first person, creatures too: one hits those in the crosshair
    if (!this.mouse?.front) for (const m of this.combat.monsters || []) if (sees(m.x, m.y)) { const fly = MONSTERS[m.type].fly, tall = m.type === 'esqueleto' ? 1.4 : 0.7; out.push({ kind: 'monster', e: m, box: box(m.x, m.y, 0.4, 0.4, fly ? 0.9 : 0, fly ? 1.7 : tall) }); }
    if (sc !== this.world) return out;
    // People, animals and what can be harvested
    // (a person's box is as tall as the person drawn: the head is aimed at too)
    const who = (kind, e, r, y1, more) => out.push({ kind, e, ...more, box: box(e.x, e.y, r, r, 0, y1) }), tall = (e, y1) => this.view3d?.personHeight?.(e, y1) ?? y1;
    if (!this.world.nilo.hidden && sees(this.world.nilo.x, this.world.nilo.y)) who('npc', this.world.nilo, 0.35, tall(this.world.nilo, 1.5), { n: null });
    for (const n of this.neighbors.people) {
      if (n.hidden) continue;
      // (a neighbour upstairs or on the stairs, routines.js UPSTAIRS: from that floor only, the box at their height)
      if (n.z > 0.05) { const up = this.world.upstairs(n.x, n.y, n.z); if (up ? !(up === upHere && own.reaches(p.x, p.y, n.x, n.y)) : upHere || !sees(n.x, n.y)) continue; const b = box(n.x, n.y, 0.35, 0.35, n.z, n.z + tall(n, 1.5)); out.push({ kind: 'npc', e: n, n, box: b }); continue; }
      if (sees(n.x, n.y)) { if (n.asleep) who('npc', n, 0.55, 1, { n }); else who('npc', n, 0.35, tall(n, 1.5), { n }); }
    }
    for (const [id, e] of this.family.ents) if (sees(e.x, e.y)) who('kid', e, e.lying ? 0.45 : 0.3, e.lying ? (e.h || 0) + 0.5 : tall(e, 1.1), { id });
    for (const a of this.ranch.animals) if ((!a.inside || this.ranch.stall(a)) && !a.rider && sees(a.x, a.y)) out.push({ kind: 'animal', e: a, box: bodyBox(a) });
    for (const w of this.wildlife.list) if (sees(w.x, w.y)) out.push({ kind: 'wild', e: w, box: bodyBox(w) });
    for (let ty = Math.floor(p.y) - 2; ty <= Math.floor(p.y) + 2; ty++) for (let tx = Math.floor(p.x) - 2; tx <= Math.floor(p.x) + 2; tx++) {
      const c = this.farm.cropAt(tx, ty);
      if (this.farm.takes(c)) out.push({ kind: 'crop', tile: [tx, ty], model: { name: this.farm.model(c), x: tx + 0.5, y: ty + 0.5, lift: sc.levelAt?.(tx + 0.5, ty + 0.5) || 0 }, box: box(tx + 0.5, ty + 0.5, 0.45, 0.45, 0, 0.7) });
    }
    return out;
  }
  // The box of what a draws, when it is a model (see outline.js modelBox), or null (no view: the server; or no model)
  shapeBox(a, sc) {
    const O = this.view3d?.outliner, m = O && O.modelOf(a, sc);
    return m ? O.modelBox(m) : null;
  }
  // What is done with what is aimed at (or null)
  actionFor(a) {
    switch (a.kind) {
      case 'placed': {
        const ra = a.o.layer === 'placed' && !a.o.unknown && !a.o.upper && this.ranch.objectAction(a.o);
        if (ra && a.o.placed === 'silo' && !ra.alt) { const s = this.carry.sackFill?.(a.o); if (s) ra.alt = s; }   // (sacks: carry.js)
        return this.inB(ra || this.placedAction(a.o, false, a.o.upper ? this.world.storey(a.o.upper) : this.scene), a.o);
      }
      case 'door': return a.up ? this.upperDoorAction(a.tile, a.up) : this.doorAction(a.tile);
      case 'window': return this.windowAction(a.tile, a.up ? this.world.storey(a.up) : this.scene);
      case 'hearth': return this.inB(this.hearthAction(a.tile), { tile: a.tile, placed: 'chimenea', own: !!this.scene.ownAt?.('placed', ...a.tile) });
      case 'npc': return this.neighbors.actionFor(a.n);
      case 'kid': return this.family.actionFor(a.id, a.e);
      case 'animal': return this.ranch.talk(a.e);
      case 'wild': return { text: kindName(a.e), run: () => Audio.blip() };
      case 'monster': return { text: MONSTERS[a.e.type].name, run: () => Audio.blip() };
      case 'crop': return this.farm.cropAction(...a.tile);
      // (each system's, isolated like its hooks: if it fails, that cannot be used, but the rest is still seen)
      case 'sys': try { return a.act(); } catch (e) { reportFault(e, a.sys ? faultName(a.sys, 'act') : 'apuntar'); return null; }
    }
    return null;
  }
  // A door: it opens or shuts (shutting it with the player in the doorway would trap them: null). Shut and someone
  // else's (a neighbour's, or with someone playing with you nearby), one knocks first
  // A door up on an upper floor (its storey's, world/scenes.js makeUpper): opened and closed by hand, there and then
  upperDoorAction(door, up = 1) {
    const sc = this.world.storey(up), closed = sc.doorClosed(...door), p = this.player;
    if (!closed && Math.hypot(door[0] + 0.5 - p.x, door[1] + 0.5 - p.y) < 0.55) return null;
    return { text: t(closed ? 'act.door.open' : 'act.door.close'), run: () => { sc.toggleDoor(...door); Audio.place(); this.onSave?.(); } };   // (saved as one downstairs is)
  }
  doorAction(door) {
    // (nor on a wheelbarrow in the doorway: yours or another player's, barrow.js)
    const sc = this.scene, p = this.player, closed = sc.doorClosed(...door), inGap = Math.hypot(door[0] + 0.5 - p.x, door[1] + 0.5 - p.y) < 0.55 || (sc === this.world && !closed && !!this.barrow?.onDoor(door)), k = String(door);
    const gate = sc.pieceAt?.(...door)?.kind === 'gate';
    if (sc === this.world && this.law.locked(door)) return { text: t('law.locked'), run: () => Audio.error() };   // (the cell's, with somebody in it)
    if (this.rentout?.lockedAt(door)) return this.rentout.knockAction(door) || { text: t('rentout.locked'), run: () => Audio.error() };   // (closed: knock, and the tenant answers if in)   // (a house of yours let to somebody: rentout.js)
    if (!gate && closed && !(this.knocked?.k === k && this.time < this.knocked.until) && this.knockable(door)) return { text: t('act.door.knock'), run: () => this.knock(door) };
    // (the fence gate, like the fences, is only removed with Remove in build mode, B)
    // (a little away, one walks up to it first and pushes or pulls it by hand: doorwalk.js; it swings when the hand gets there)
    if (closed || !inGap) return { text: t(`act.door.${closed ? 'open' : 'close'}${gate ? '_gate' : ''}`), run: () => this.doorWalk.use(door, () => { if (sc.doorClosed(...door) !== closed || (!closed && this.doorBlocked(door))) return; sc.toggleDoor(...door); Audio.place(); if (sc === this.world) this.wildlife.noise(door[0] + 0.5, door[1] + 0.5, EVENT.door); this.onSave?.(); }) };
    return null;
  }
  // (when the hand gets there: closing it, not on somebody in the gap now, nor on a wheelbarrow)
  doorBlocked(door) { const p = this.player; return (!!p && Math.hypot(this.scene === this.world ? dxOf(door[0] + 0.5, p.x) : door[0] + 0.5 - p.x, door[1] + 0.5 - p.y) < 0.55) || (this.scene === this.world && !!this.barrow?.onDoor(door)); }
  // What is placed: stations are used, in the bed you lie down or sleep, on the chair you sit, the lights are
  // put out and lit, the chest, the wardrobe and the backpack open; the rest is picked up (with X, what is used
  // with E). hungFirst: if a painting hangs over the furniture, the painting is picked up first (without aiming with
  // the mouse)
  placedAction(o, hungFirst = false, sc = this.scene) {   // (sc: up on an upper floor, its storey, world/scenes.js makeUpper)
    const save = () => this.onSave?.();
    if (o.unknown) return { text: UNKNOWN_NAME, run: () => Audio.error() };   // (from a newer version: not used or picked up)
    if (o.layer === 'rug') return this.rugAction(o);
    if (o.placed === BARROW.ID) return this.barrow.parkedAction(o);   // (E pushes it, X opens it: barrow.js)
    if (o.placed === 'cart') return this.cart.parkedAction(o);   // (E: hitch, drive, unhitch; X opens it: cart.js)
    if (BULKY[o.placed]) return this.carry.placedAction(o);   // (a log, a carcass: carry.js)
    if (this.carry.held) { const c = this.carry.stationAction(o); if (c) return c; }   // (with it in the arms: saw it at the bench, butcher it at the kitchen)
    const hung = hungFirst && o.layer !== 'hang' ? [o.tile, ...extraTiles(o.placed, ...o.tile, o.rot)].map(t => [t, sc.ownAt?.('hang', ...t)]).find(([, v]) => v && ITEMS[v.split('@')[0]]) : null;
    const top = hung ? { tile: hung[0], layer: 'hang', placed: hung[1].split('@')[0] } : o;
    // (what is built, taken apart, gives back its materials; and only in build mode, B › Remove: xTakes)
    const name = ITEMS[o.placed].name.toLowerCase(), pick = this.xTakes(top) ? { text: t(BUILDABLE[top.placed] ? 'act.dismantle' : 'act.pick_up', { item: itemNoun(top.placed) }), run: () => this.pickUp(top, false, sc) } : null;
    // (running water, pipes.js: a sink, a basin or a tub a pipe joins to a well; tap: the aim hint saying whether it has it)
    { const w = this.pipes?.fixtureAction(o, pick, sc); if (w) return w; }
    const tap = s => (this.pipes ? this.pipes.tag(o, s, sc) : s);
    if (o.placed === 'fregadero' && !pick && this.pipes?.on && !o.fixed && sc === this.world && !this.pipes.theirs(o)) { const n = ITEMS.fregadero.name; return { text: tap(n.charAt(0).toUpperCase() + n.slice(1)), run: () => Audio.blip() }; }   // (dry: only its name, as before)
    if (o.placed === 'rod_rest') return this.rodrest.action(o, pick);
    if (o.placed === 'wash_tub' && sc?.isUp) { const a = tubAction(this, o, sc); return { ...a, alt: pick || a.alt }; }   // (upstairs; on the ground, ranch.js objectAction)
    { const q = this.tables.tableAction(o); if (q) return q; }   // (what is on a table to play with: tablegames.js)
    if (o.placed === 'cocina' && this.needs?.unboiled?.(this.inv.held)) { const b = this.needs.boilAction(); if (b) return { ...b, alt: { text: t('act.use', { item: itemNoun(o.placed) }), run: () => this.onCraft?.(o.placed) } }; }   // (a canteen of still water in hand: E boils it on the range, needs.js, and X cooks. One in the pack leaves E to open the recipes, which offer Boil for it: ui/crafting.js)
    if (STATIONS[o.placed]) return { text: t('act.use', { item: itemNoun(o.placed) }), run: () => this.onCraft?.(o.placed), alt: this.carry.sackFill?.(o) || (o.fixed ? null : pick) };
    if (o.placed === 'cama' || o.placed === 'cama_nino' || o.placed === 'cama_doble') return { text: this.carry.dropFirst() || t('bed.use'), run: () => this.bed(o), alt: o.fixed ? null : pick };   // (with something in the arms: put it down first, carry.js)
    if (o.placed === 'tent') return { text: this.carry.dropFirst() || t('place.tent.use'), run: () => this.bed(o), alt: pick };   // (lie or sleep in it, as in a bed: rest.js tentLie)
    if (o.placed === 'tattoo_chair') return { text: this.carry.dropFirst() || t(canTattoo(this) && hasKit(this) ? 'tattoo.act.self' : 'act.sit'), run: () => openOwnChair(this, o), alt: o.fixed ? null : pick };   // (your own, with a kit and ink: tattooist.js)
    if (o.placed === 'silla' || o.placed === 'taburete' || o.placed === 'sofa' || o.placed === 'sillon' || o.placed === 'barber_chair' || o.placed === 'pew' || o.placed === 'stone_bench' || o.placed === 'iron_bench' || o.placed === 'theatre_seat') return { text: this.carry.dropFirst() || t('act.sit'), run: () => this.rest.sit(o), alt: o.fixed ? null : pick };
    // (the bathroom, Plan E §4.1: E on the tub takes a bath, body.js; E on the basin asks: wash, or the mirror as before,
    // ui/menus.js onBasin)
    if (o.placed === 'banera' && o.fixed && this.inn?.inBath(o.x, o.y)) return { text: this.carry.dropFirst() || (this.inn.lodger ? t('body.bath') : t('inn.bath', { n: 3 })), run: () => this.inn.bath(o), alt: pick };   // (the inn's bath house: inn.js)
    if (o.placed === 'banera') return { text: this.carry.dropFirst() || tap(t(this.body.hasSoap() && this.gamemode === 'survival' ? 'body.bath.soap' : 'body.bath')), run: () => { const ok = this.body.bathe(o); if (ok) this.pipes?.flow(o, 5); return ok; }, alt: pick };
    // (no dropFirst here: the mirror still works with full arms; the wash itself refuses them, menus.js)
    if (o.placed === 'lavabo') return { text: tap(this.onBasin && this.body && !this.body.off?.surface ? t('body.basin.use') : t('body.mirror')), run: () => (this.onBasin ? this.onBasin(o) : this.onMirror?.()), alt: pick };   // (onBasin: ui/menus.js asks wash or mirror)
    if (FIRE_MS[o.placed] && (o.placed !== 'oil_lamp' || sc === this.world || sc?.isUp || sc?.kind === 'grid')) return this.fireAction(o, o.fixed ? null : pick, sc?.isUp || sc?.kind === 'grid' ? sc : this.world);   // (up on an upper floor, its fire is kept apart: d.up_fire, world/scenes.js fireAt; in a cave or a temple, in its own state: world/underground.js)
    if (o.placed === 'signpost' && sc === this.world) return this.places.roadside.action(o, pick);
    if (o.placed === SIGN && RENT_OUT_ON && sc === this.world && o.tile && this.rentout) return this.rentout.signAction(o, pick);   // (a "To let" board by a house you built: rentout.js)
    if (o.placed === SHELTER && this.coach && sc === this.world) return this.coach.shelterAction(o, o.fixed ? null : pick);   // (the coach stop's board and bench: coach.js)
    if (o.placed === 'wedding_arch') return this.missions.archAction(o, pick);   // (the wedding: missions/wedding.js)
    if (isPump(o.placed)) return this.fuelPump.action(o, o.fixed ? null : pick);   // (the village's one and those built: fuelpump.js)
    if (o.placed === 'carport') { const a = this.garage.action(o, pick); if (a) return a; }   // (its door, E: garage.js)
    if (o.placed === BENCH_ID && !this.workshop.off && sc === this.world) return this.workshop.benchAction(o, pick);   // (the mechanic for the car on the lift: workshop.js)
    if (o.placed === LIFT_ID && !this.workshop.off && sc === this.world) return this.workshop.liftAction(o, pick);   // (its controls: E held up, X held down; workshop.js)
    if (o.placed === COUNTER_ID && this.firearms.on && sc === this.world) return this.firearms.counterAction(o, pick);   // (Bruno's guns, with the weapons licence: firearms.js)
    if (o.placed === CLOTHES_COUNTER) { const a = clothesAction(this, o, pick); if (a) return a; }   // (the clothes shop and its fitting: clothesshop.js)
    if (o.placed === 'encimera' && o.fixed) { const a = bakeryAction(this, o, pick); if (a) return a; }   // (Tomasa's counter: bakery.js)
    if (o.placed === 'encimera' && o.fixed) { const a = pharmacyAction(this, o, pick); if (a) return a; }   // (the pharmacy's: pharmacy.js)
    if (o.placed === 'desk' && o.fixed) { const a = notaryAction(this, o, pick); if (a) return a; }   // (the notary's: notary.js)
    if (o.placed === LIFT) return liftAction(this, o, pick, o.upper || sc?.isUp || 0);   // (lift.js)
    if (o.placed === 'bell_frame') return { text: t('bell.ring'), run: () => Audio.bell?.() ?? Audio.clink(), alt: pick };
    if (BIZ_THINGS.has(o.placed)) return this.business.action(o, o.fixed ? null : pick);   // (a counter, a shelf or a crate: business.js)
    if (wellSpec(o.placed)) return this.farm.wellAction(o, o.fixed ? null : pick);   // (E: fill the watering can; X: take it apart. The big well too)
    // (a chest or a backpack on somebody else's plot, or in a house for sale: not yours to open or take. lots.js; up on an
    // upper floor too, whose tiles are the plot's)
    const lot = (CHESTS[o.placed] || ITEMS[o.placed]?.bag) && o.tile &&(sc === this.world || sc?.isUp) ? (this.lots?.why?.(o.tile[0], o.tile[1]) || (this.rentout?.lockedAt(o.tile) ? this.rentout.why() : '')) : '';   // (or let to somebody: rentout.js)
    const refuse = () => { this.gather.float(lot, '#ffb0a0'); Audio.error(); };
    if (CHESTS[o.placed] && !ITEMS[o.placed]?.bag) return { text: t('gui.bag.open', { item: itemNoun(o.placed) }), run: () => (lot ? refuse() : this.onChest?.(sc.chestAt(...o.tile), o.tile)), alt: pick };   // (full, it is not picked up: it must be emptied first)
    if (ITEMS[o.placed]?.bag) return { text: t('gui.bag.open', { item: noun('item', o.placed) }), run: () => (lot ? refuse() : this.onChest?.(sc.chestAt(...o.tile) || [], o.tile)), alt: { text: t(this.inv.equip.espalda ? 'gui.bag.take' : 'gui.bag.put_on', { item: noun('item', o.placed) }), run: () => (lot ? refuse() : this.takeBackpack(o)) } };
    const oily = oilLamp(this, o, sc);   // (an old lamp one has put: it burns oil, lampoil.js)
    if (oily) { const a = lampAction(this, o, pick, sc); if (a) return a; }
    if (LIGHTS.has(o.placed)) return { text: t(o.off ? 'act.lamp.on' : 'act.lamp.off', { item: itemNoun(o.placed) }), run: () => { if (oily) lampSwitch(sc, ...o.tile); sc.toggleLight(...o.tile); Audio.blip(); save(); }, alt: pick };
    return pick;
  }
  // What is built (furniture, stations, the Rancho's, the outdoor things, the pieces: BUILDABLE, or a piece that is no item) is
  // taken down only in build mode, with B › Remove; X still picks up what is an item (a lamp, a candle, a picture, a rug…)
  builtThing(id) { return !!(BUILDABLE[id] || (PIECES[id] && !ITEMS[id])); }
  xTakes(o) { return !!this.build?.on || !this.builtThing(o?.placed); }
  // act, for something built of one's own aimed at outside build mode: where X took it down, a row saying how (ui/prompts.js,
  // act.inB); where nothing else is done with it, just its name
  inB(act, o) {
    if (this.build?.on || !o || o.fixed || o.unknown || !this.builtThing(o.placed) || act?.alt) return act;
    if (o.own === false || (this.scene === this.world && o.tile && !o.yard && !this.world.ownAt?.(o.layer || 'placed', ...o.tile) && this.build.lived?.(o.tile))) return act;
    if (!act) { const n = ITEMS[o.placed]?.name || ''; act = { text: n.charAt(0).toUpperCase() + n.slice(1), run: () => Audio.blip() }; }
    act.inB = true;
    return act;
  }
  // A fire one has built (a campfire, a brazier, a charcoal clamp): E lights it, with its fuel; X takes it down (in build mode)
  fireAction(o, pick, sc = this.world) {   // (sc: the world, or its storey one floor up, whose delta() keeps it in up_fire; or a cave, its state.fire)
    const lit = sc.fireAt(...o.tile), [m, n] = FIRE_FUEL[o.placed], MS = FIRE_MS[o.placed], lamp = o.placed === 'oil_lamp';
    // (an oil lamp alight: the bottle goes on what is left in it, up to two bottles' worth; any other fire, a full one again)
    const burn = () => this.lightFire(() => {
      const [tx, ty] = o.tile, grid = sc.kind === 'grid', d = grid ? sc.state : sc.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true), k = `${tx},${ty}`, now = Date.now();
      const end = (d.fire ||= {})[k] = lamp ? Math.min(Math.max(sc.fireEnd(tx, ty), now) + MS, now + 2 * MS) : now + MS;
      if (grid) sc.touched(); else sc.touchAround(tx, ty);
      if (lamp) this.gather.float(t('oil_lamp.left', { h: Math.round((end - now) / 36e5) }), '#ffe0a0');
    }, m, n);
    if (lit && lamp && sc.fireEnd(...o.tile) - Date.now() > MS) return { text: t('oil_lamp.full', { h: Math.round((sc.fireEnd(...o.tile) - Date.now()) / 36e5) }), run: () => Audio.error(), alt: pick };   // (more than a bottle left: another would not fit)
    if (lit && lamp) return { text: t('oil_lamp.top_up', { n, item: ITEMS[m].name.toLowerCase() }), run: burn, alt: pick };   // (another bottle in it: added to what is left)
    if (lit) return { ...(this.needs?.boilAction?.() || this.needs?.cleanNote?.() || { text: t('fire.burning'), run: () => {} }), alt: pick };   // (a canteen of still water, in hand or in the pack: boil it; one of clean water: it says so. needs.js)
    return { text: t('fire.light_with', { n, item: ITEMS[m].name.toLowerCase() }), run: burn, alt: pick };
  }
  // …whatever it is: what it takes, from the bag, and it burns (done: what notes it)
  lightFire(done, m = 'madera', n = 1) {
    if (this.gamemode !== 'creative' && this.inv.count(m) < n) { this.gather.float(t('fire.needs', { n, item: ITEMS[m].name.toLowerCase() }), '#ffb0a0'); Audio.error(); return; }
    if (this.gamemode !== 'creative') this.inv.remove(m, n);
    done();
    Audio.noiseHit(900, 0.25, 0.25);
    this.onSave?.();
  }
  // The hearth's fire (the neighbours' is not picked up)
  hearthAction(hearth) {
    const sc = this.scene, off = sc.lightOff(...hearth), mine = !!sc.ownAt?.('placed', ...hearth), save = () => this.onSave?.();
    // (lit, with a canteen of still water in hand: boil it over the fire, needs.js; X puts the fire out)
    const boil = !off && this.needs?.boilAction?.();
    if (boil) return { ...boil, alt: { text: t('act.fire.out'), run: () => { sc.toggleLight(...hearth); Audio.noiseHit(300, 0.25, 0.25); save(); } } };
    return { text: t(off ? 'act.fire.light' : 'act.fire.out'), run: () => { sc.toggleLight(...hearth); Audio.noiseHit(off ? 900 : 300, 0.25, 0.25); save(); }, alt: mine && this.xTakes({ placed: 'chimenea' }) ? { text: t('act.fire.take'), run: () => { if (this.pickUp({ tile: hearth, layer: 'placed', placed: 'chimenea' })) save(); } } : null };
  }
  // A window: it opens or shuts (with shutters, outside; without them, with inner shutters inside)
  windowAction(win, sc = this.scene) { const closed = sc.doorClosed(...win); return { text: t(closed ? 'act.window.open' : 'act.window.close'), run: () => { this.view3d.world?.windowSwing?.(win, sc.isUp || 0, sc.doorClosed(...win)); sc.toggleDoor(...win); Audio.door(); this.onSave?.(); } }; }   // (its leaves swing: world3d.js windowSwing)
  // The rug: X picks it up (not E, so as not to take it by mistake)
  rugAction(rug) { return { text: t('act.rug', { item: ITEMS[rug.placed].plain || ITEMS[rug.placed].name, w: rug.rug.w, h: rug.rug.h }), run: () => Audio.blip(), alt: { text: t('act.take'), run: () => { if (this.pickUp(rug)) this.onSave?.(); } } }; }
  // The bed: lie down (without sleeping), sleep or, in the double bed, the family things
  async bed(o) {
    if (this.carry.refuse()) return;
    // (a bed on somebody else's plot, or in a house for sale: not yours to lie in. lots.js, lothouses.js)
    const lot = this.scene === this.world && o.tile ? this.lots?.why?.(o.tile[0], o.tile[1]) : '';
    if (lot) { this.gather.float(lot, '#ffb0a0'); Audio.error(); return; }
    if (!o.fixed && !o.tent && o.placed !== 'tent') this.bedSpawn(o);   // (a tent, no: rest.js tentLie) (as in Minecraft: using the bed makes it your respawn point; not a bed of somebody else's house)
    else if (o.fixed && this.scene === this.world) this.hamletHouses?.bedHere(o);   // (the bed of a house of yours in a hamlet: where you come round, hamlethouses.js)
    if (o.placed === 'cama_doble' && !o.fixed) return this.family.bed(o);
    if ((o.tent || o.placed === 'tent') && !(await this.rest.toTent(o))) return;   // (to its mouth first, rest.js)
    const wake = o.fixed || o.tent || o.placed === 'tent' ? null : this.homes?.wakeOption(o);   // (a tent is no bed to come round in)   // (in a house of yours on a plot: where you wake, lothouses.js)
    this.busy = true;
    const pick = await hud.ask(this.player.name, t('bed.q'), [t('bed.lie'), t('bed.sleep'), ...(wake ? [wake.text] : []), t('bed.nothing')]);
    this.busy = false;
    if (pick === 0) this.rest.lie(o);
    if (pick === 1) this.sleep(o);
    if (wake && pick === 2) wake.run();
  }
  // Down to the ground and up, picking something up (three/actors.js pickup), if nothing else is going on with the body
  bend() { const p = this.player; if (p && !p.mount && !p.boat && !p.aboard && !p.pose && !p.swim && !p.emote && this.social?.canEmote?.(p)) this.social.emote(p, 'pickup'); }
  // What the player's feet are on, for the sound of the steps (Audio.step): wood under a roof or on a built floor; the village
  // paths, rock and stone foundations, stone; otherwise what the tracks read (tracks.js surfaceAt): snow, mud, sand, soil, grass
  stepKind() {
    const p = this.player, w = this.world;
    if (!p) return 'grass';
    if (p.inside || p.underRoof || this.scene !== w) return this.scene?.kind === 'grid' ? 'stone' : 'wood';
    if (w.at?.('floor', Math.floor(p.x), Math.floor(p.y))) return 'wood';
    const s = this.tracks?.surfaceAt?.(p.x, p.y);
    return s === 'none' || !s ? 'stone' : s;
  }
  // Knocking at a shut door: it sounds for everyone nearby; if it is a neighbour's and they are at home, they answer
  knockable(door) {
    if (this.vecinoAt(door)) return true;
    return [...(this.live.peers?.values() || [])].some(q => q.entity && q.sc === 'world' && Math.hypot(q.entity.x - door[0], q.entity.y - door[1]) < 10);
  }
  vecinoAt([tx, ty]) { return Object.entries(HOUSES).find(([, h]) => houseStands(h) && tx === h.x0 + 6 && ty === h.y1 - 1)?.[0] || null; }   // (the door: at x0+6, in the bottom row)
  knock(door) {
    const g = this, house = this.vecinoAt(door), h = this.days.hour;
    this.knocked = { k: String(door), until: this.time + 8 };
    Audio.knock();
    this.live.knock?.(door);
    if (!house) return;
    const home = this.neighbors.people.filter(n => n.def.home === house && n.atHome);
    setTimeout(() => {
      if (!home.length) { g.gather.float(t('knock.nobody'), '#d8c3a0'); return; }
      const who = home[0].def.name;
      if (h >= 22 || h < 7) { g.gather.float(t('knock.late', { name: who }), '#fff3c0'); g.rep.knockNight(door, h); return; }
      g.gather.float(t('knock.come_in', { name: who }), '#fff3c0');
      if (this.scene.doorClosed(...door)) { this.scene.toggleDoor(...door); Audio.door(); }
    }, 900);
  }
  // X: the second thing that can be done here (picking up what is used with E)
  // (X: at once, or, if it has to be held, from now on: ui/prompts.js; altRelease, letting go of it)
  altAction() {
    if (this.mode === 'play' && this.fishing.holdX()) return;
    const act = this.nearest()?.alt;
    if (act?.hold) this.prompts.start(act); else act?.run();
  }
  altRelease() { this.prompts.stop(); }
  // Q on the thing in the hand: a tap drops it (toss); held THROW_WAIT s or more, it is thrown on letting go, the further the
  // longer held, up to THROW_FULL s more (gather.js hurl). Whatever else Q does goes off on the press, as always
  tossPress(all = false) {
    const p = this.player, held = this.inv.held;
    this.throwing = null;
    if (!DROP_PHYS_ON || this.barrow.pushing || this.carry.held || !p || !held || this.busy || this.mode !== 'play' || p.pose || this.gamemode === 'spectator') return this.toss(all);
    this.throwing = { at: this.time, all, i: this.inv.selected, id: held.id };
  }
  tossRelease() {
    const T = this.throwing, p = this.player, held = this.inv.held, pow = this.throwPower();
    this.throwing = null;
    if (!T || !p || !held || this.busy || this.mode !== 'play' || p.pose || this.inv.selected !== T.i || held.id !== T.id) return;
    if (this.time - T.at < THROW_WAIT) return this.toss(T.all);
    const n = T.all ? held.n : 1, { id, n: _, inHands: _h, ...extra } = held;   // (folded in the hands: not on the ground, carry.js toHands)
    this.inv.take(T.i, n, true);
    this.gather.hurl(p, id, n, Object.keys(extra).length ? extra : undefined, pow);
    this.gather.swing = 0.3; this.gather.swingItem = null;
    Audio.swish();
  }
  // How far the throw being readied would go, 0 to 1 (0 too with none: gather.js hint)
  throwPower() {
    const T = this.throwing;
    if (!T) return 0;
    if (this.busy || this.mode !== 'play' || this.player?.pose || this.inv.selected !== T.i || this.inv.held?.id !== T.id) { this.throwing = null; return 0; }
    return Math.max(0, Math.min(1, (this.time - T.at - THROW_WAIT) / THROW_FULL));
  }
  // Dropping what is held in the hand (one, or the whole stack)
  toss(all = false) {
    if (this.barrow.pushing) { if (this.mode === 'play' && !this.busy) this.barrow.park(this.barrow.stuckFor() > 2 ? 'q' : false); return; }   // (Q parks the wheelbarrow; stuck in something for 2 s, further away: barrow.js park)
    if (this.carry.held) return this.carry.drop();   // (Q puts down what the arms carry: carry.js)
    const p = this.player, held = this.inv.held, i = this.inv.selected;
    if (!p || !held || this.busy || this.mode !== 'play' || p.pose || this.gamemode === 'spectator') return;
    const n = all ? held.n : 1, { id, n: _, inHands: _h, ...extra } = held;   // (folded in the hands: not on the ground, carry.js toHands)
    this.inv.take(i, n, true);
    for (let k = 0; k < n; k++) this.gather.addDrop({ id, extra: Object.keys(extra).length ? extra : undefined, x: p.x + p.face.x * (2 + Math.random() * 0.4), y: p.y + p.face.y * (2 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.3, z: 12, vz: 45, t: -1.2, scene: this.scene });
    this.gather.swing = 0.25; this.gather.swingItem = null;
    Audio.swish();
  }
  // Picking up a backpack from the ground: if you carry none, you put it on with what it holds; if you carry one, only an empty one
  // (only the one that is still there in this game's copy of the world: a second press on what was aimed a moment ago
  // gives nothing; before, a backpack taken twice was one more each time. unplace says whether it was there. Two players
  // taking the same one before the change reaches the other are not caught here: nobody arbitrates placed things yet)
  takeBackpack(o) {
    const sc = this.scene, inv = this.inv;
    if (!this.backpackAt(o)) return;
    const used = this.chestlock?.why(o.tile);   // (another player has its window open: chestlock.js; the host would refuse it)
    if (used) { this.gather.float(used, '#ffb0a0'); Audio.error(); return; }
    const inside = sc.chestAt(...o.tile) || [], full = inside.some(Boolean);
    if (!inv.equip.espalda) {
      if (sc.unplace(o) === false) return;
      const bag = parsePlaced(sc.ownAt?.(o.layer || 'placed', ...o.tile) || '')[0] || o.placed;
      inv.equip.espalda = { id: ITEMS[bag]?.bag ? bag : 'mochila', color: ITEMS[ITEMS[bag]?.bag ? bag : 'mochila'].dye };
      // (the weight inventory: to its list, whatever it already carried in its slots past the hotbar; what does not fit, at
      // your feet)
      if (inv.weight) inside.forEach(s => { if (s && ITEMS[s.id]) { const left = inv.add(s.id, s.n, extraOf(s)); if (left) this.gather.throwOut(s.id, left, extraOf(s)); } else if (s) inv.kept.push({ i: -1, s }); });
      else inside.forEach((s, j) => { if (s && ITEMS[s.id]) inv.slots[HOTBAR + j] = s; else if (s) inv.kept.push({ i: HOTBAR + j, s }); });   // (things from a newer version, set aside: see Inventory)
      inv.changed();
      Audio.pickup();
      this.onSave?.();
      return;
    }
    if (full) { this.gather.float(t('gui.inventory.bag_have_one'), '#ffb0a0'); Audio.error(); return; }
    this.pickUp(o);
  }
  // Is that backpack on the ground still there? (a scene without layers, the caves', has none: canPlace refuses it there)
  backpackAt(o) { const sc = this.scene; return !!o?.tile && (!sc.ownAt || !!ITEMS[parsePlaced(sc.ownAt(o.layer || 'placed', ...o.tile) || '')[0]]?.bag); }
  // Leaving on the ground, in front, the backpack you have on, with everything in it
  dropBackpack() {
    const p = this.player, sc = this.scene, inv = this.inv;
    if (!p || !inv.equip.espalda) return t('gui.inventory.no_bag');
    const tx = Math.floor(p.x + p.face.x * 1.1), ty = Math.floor(p.y + p.face.y * 1.1);
    const bag = ITEMS[inv.equip.espalda.id]?.bag ? inv.equip.espalda.id : 'mochila', size = CHESTS[bag]?.[0] || 27;
    if (!sc.canPlace?.(tx, ty, bag, p)) return t('gui.inventory.no_room_bag');
    const list = inv.weight ? inv.listSlots() : null;   // (the weight inventory: its list, if it fits in the stacks of the backpack)
    if (list && list.length > size) return t('gui.inventory.bag_too_full');
    sc.place(tx, ty, bag, 0);
    const chest = sc.chestAt(tx, ty);
    // (it is put down whole or not at all: never one on the ground while the same one stays on the back)
    if (!Array.isArray(chest)) { sc.unplace({ tile: [tx, ty], layer: 'placed', placed: bag }); return t('gui.inventory.no_room_bag'); }
    if (list) {
      const h = inv.handsSlot(), folded = h >= HOTBAR ? inv.slots[h] : null;   // (a garment folded in the hands stays in them: carry.js toHands)
      list.forEach((i, j) => { chest[j] = inv.slots[i]; }); inv.slots.length = HOTBAR;
      if (folded) { inv.slots.push(folded); inv.selected = HOTBAR; inv.bare = false; }
    }
    else for (let j = 0; j < 27; j++) { chest[j] = inv.slots[HOTBAR + j] || inv.takeKept(HOTBAR + j) || null; inv.slots[HOTBAR + j] = null; }   // (what was set aside in it, too)
    delete inv.equip.espalda;
    inv.changed();
    sc.chestTouched(tx, ty);
    Audio.place();
    this.onSave?.();
    return null;
  }
  // Sleep (in bed o, which you lie down in first; null: where you are). needs.js: refusals, the day nap, the fade, rest
  sleep(o = null) { return this.needs.sleep(o); }
  // Putting something placed back into the backpack
  // carry: build mode takes it to move it (it gives nothing back: it is put down elsewhere)
  // Where what is put down goes: up on an upper floor, the storey over it (world/scenes.js makeUpper); else the scene
  get placeScene() { const p = this.player, W = this.world; return this.scene === W && p && W.storeyAt ? W.storeyAt(p.x, p.y, p.z) : this.scene; }
  pickUp(o, carry = false, sc = this.scene) {   // (sc: up on an upper floor, its storey: world/scenes.js makeUpper)
    if (o.fixed && !o.yard && !o.build) return false;
    if (sc === this.world && o.tile && !this.world.ownAt(o.layer || 'placed', o.tile[0], o.tile[1]) && this.build.lived(o.tile)) return false;   // (of a place where somebody lives)
    if ((sc === this.world || sc?._ground === this.world) && o.tile && this.build.lotNo(o.tile)) return false;   // (on somebody else's plot: lots.js)
    const held = this.business?.protects(o) || this.tables?.protects(o);   // (what a business uses: business.js; a table with a game on it: tablegames.js)
    if (held) { this.gather.float(held, '#ffb0a0'); Audio.error(); return false; }
    const lifted = sc === this.world && o.placed === 'car_lift' ? this.workshop?.liftUpWhy(o) : '';   // (a car lift that is up: lowered first, workshop.js)
    if (lifted) { this.gather.float(lifted, '#ffb0a0'); Audio.error(); return false; }
    const used = CHESTS[o.placed] && o.tile ? this.chestlock?.why(o.tile) : '';   // (a chest, backpack or wheelbarrow whose window another player has open: chestlock.js)
    if (used) { this.gather.float(used, '#ffb0a0'); Audio.error(); return false; }
    // (a log or a carcass, taken with B › Remove or X: its parts, as with the slot inventory; it is never moved. carry.js)
    if (BULKY[o.placed]) { const wait = this.carry.notYours(o); if (wait) { this.carry.say(wait); Audio.error(); return false; } if (carry || sc.unplace(o) === false) return false; this.carry.forget(o.tile); const parts = this.carry.giveParts(o.placed); if (sc === this.world && !o.fixed) this.live?.tookPlaced?.(o.layer || 'placed', o.tile, parts); Audio.pickup(); return true; }   // (what came placed is not picked up by mistake: only your garden's fence and, in build mode, everything)
    // What is built (pieces, like the fence, and furniture and stations) does not go back to the backpack: it gives
    // back its materials
    const B = BUILDABLE[o.placed] || (PIECES[o.placed] && !ITEMS[o.placed] ? PIECES[o.placed] : null);
    // (a wheelbarrow with stacks or big things on it is not taken down nor moved: barrow.js)
    if (o.placed === BARROW.ID && this.barrow.loaded(o.tile)) { this.gather.float(t('barrow.empty_first'), '#ffb0a0'); Audio.error(); return false; }
    if (o.placed === 'cart' && (this.barrow.loaded(o.tile) || this.cart.hitched(o.tile))) { this.gather.float(t(this.cart.hitched(o.tile) ? 'cart.unhitch_first' : 'cart.empty_first'), '#ffb0a0'); Audio.error(); return false; }
    // (a rug comes back as the loom's of its size; old ones, of any size, were put with V)
    const r = o.layer === 'rug' && o.rug, id = r ? rugId(ITEMS[o.placed].rug || o.placed, RUG_MADE.find(([w, h]) => (w === r.w && h === r.h) || (w === r.h && h === r.w)) || [1, 1]) : o.placed;
    if (!B && o.placed !== SACK && this.inv.room(id) < 1) { this.gather.float(this.inv.weight && !bagOK(id) ? t('carry.hands_full') : t('craft.no_room'), '#ffb0a0'); Audio.error(); return false; }
    if (MACHINES[o.placed] && o.tile && (sc === this.world || sc?._ground === this.world) && !machineEmpty(machineAt(this.world, o.tile))) { this.gather.float(t('build.empty_first', { what: itemNoun(o.placed) }), '#ffb0a0'); Audio.error(); return false; }
    if (o.placed === SACK) { if (sc.chestAt(...o.tile)?.some(Boolean)) { this.gather.float(t('carry.sack_empty_first'), '#ffb0a0'); Audio.error(); return false; } if (sc.unplace(o) === false) return false; Audio.pickup(); return true; }   // (the sack of what did not fit: emptied, it goes)
    if (CHESTS[o.placed] && !ITEMS[o.placed]?.bag && sc.chestAt(...o.tile)?.some(Boolean)) { this.gather.float(t('build.empty_first', { what: itemNoun(o.placed) }), '#ffb0a0'); Audio.error(); return false; }
    // (a compost bin with something in it is not moved; taken down, what is in it falls out: the compost, or what had not
    // rotted yet. The manure of an animal house is left on the ground)
    const spill = sc === this.world && (o.layer || 'placed') === 'placed' && o.tile ? this.ranch.spillOf(o) : null;
    if (spill && carry && (o.placed === 'compost_bin' || o.placed === 'scarecrow')) { this.gather.float(t(o.placed === 'scarecrow' ? 'farm.scarecrow.undress_first' : 'farm.compost.empty_first'), '#ffb0a0'); Audio.error(); return false; }
    // (whose it was, before it goes: what came with a neighbor's house, or what you had put back there yourself)
    // (the hearth, whose chimney holds the roof: not while it does; structure.js)
    if (PIECES[o.placed] && o.tile && this.build.holds({ tile: o.tile, layer: o.layer || 'placed' })) { this.gather.float(t('build.why.holds_roof'), '#ffb0a0'); Audio.error(); return false; }
    const W = sc === this.world && o.tile && o.layer ? this.world : null, own = W && (!W.ownAt || !!W.ownAt(o.layer, o.tile[0], o.tile[1]));
    // (a watchtower: not while you are in it; of one that is not new, only a part comes back, as of the pieces: build.js)
    const tall = watchtower(o.placed), back = tall ? this.build.backOf({ layer: 'placed', tile: o.tile }, o.placed) : B?.cost;
    if (tall && this.player?.tower?.key === `w:${o.tile}`) { this.gather.float(t('why.watchtower.inside'), '#ffb0a0'); Audio.error(); return false; }
    const oil = lampTake(this, o, sc);   // (an old lamp's: it goes with it)
    // (nothing comes back from what is no longer there in this game's copy of the world: a second press on what was aimed
    // a moment ago would give one more each time. Another player's take that has not reached this game yet is not caught)
    if (sc.unplace(o) === false) return false;
    if (sc === this.world && o.placed === 'car_lift') this.workshop?.forget(o.tile);   // (what its chunk kept of it goes with it)
    if (spill) this.gather.throwOut(...spill);
    const given = [];   // (what this take gave, kept a moment: if whoever runs the world says it was not there to take, it goes back, live.js notYours)
    if (!B) { if (!this.inv.add(id, 1, oil)) given.push([id, 1]); }
    else if (!carry) for (const [m, n] of back) { const left = this.inv.add(m, n); if (left) this.gather.throwOut(m, left); if (n > left) given.push([m, n - left]); }
    if (!carry && sc === this.world && o.tile && !o.fixed) this.live?.tookPlaced?.(o.layer || 'placed', o.tile, given);
    // (from a neighbor's house the village notices; taking again what you had given back costs again: reputation.js.
    // Here and not only in B › Remove, so picking it up with X or moving it with B › Move counts the same)
    if (W) this.rep?.taken(o.layer, o.tile[0], o.tile[1], own, id);
    if (W && isPump(o.placed)) this.fuelPump?.lifted(o.tile);   // (its income goes with it when it is put down again: fuelpump.js)
    Audio.pickup();
    this.bend();
    return true;
  }
  // E. Getting on or off what carries you (a vehicle, a horse, a boat, a cart, the wheelbarrow: an action with ride) is F's
  // (rideAction; the owner's controls, 2026-12-12): with the keyboard E only says so. The touch E (any: true) still does it
  action(any = false) {
    if (hud.dialogOpen) return hud.next();
    if (this.talk.on) return this.talk.press();
    if (this.mode === 'play' && this.fishing.keep()) return;   // (a fish in the hands: it goes in the backpack)
    const n = this.nearest();
    if (n?.ride && !any) { this.gather?.float(t('keys.ride_with_f', { key: keyLabel('KeyF'), what: n.text }), '#e8e0c8'); return; }
    n?.run();   // (what the arms carry is only put down with Q: carry.js)
  }
  // F: getting on or off. Seated, riding, rowing, on a cart's bench or at the wheelbarrow: off, whatever is aimed at; else what
  // E would do there when it is a ride (a vehicle's door, a boat, a cart, the wheelbarrow) or a horse's mounting
  rideAction() {
    const p = this.player;
    if (!p || this.mode !== 'play' || this.busy || this.talk.on || hud.dialogOpen || this.gamemode === 'spectator') return null;
    if (this.vehicles?.seat) return this.vehicles.seatAction();
    if (this.barrow.pushing) return this.barrow.parkAction();
    if (p.mount && !this.cart.rec) return this.horse.action();
    const n = this.nearest();
    if (n?.ride) return n;
    if (n?.rideRun) return { text: n.text, run: n.rideRun, ride: true };
    return null;
  }
  ride() { const r = this.rideAction(); if (r) r.run(); return !!r; }
  // What Nilo has to tell before anything else (talk.js): how the game starts, or, in a game of before the hammer, what it is
  // for, once. { lines, first, after() }, or null
  niloTells() {
    const first = !this.craft.taught.has('banco');
    if (!first && (this.hammerTold || !this.plans.on)) return null;
    return { first, lines: first ? tList('npc.nilo.first').map(l => formatMessage(l, { name: this.player.name })) : tList('npc.nilo.hammer'),
      after: () => { if (first) this.craft.teach('banco'); this.hammerTold = true; } };
  }
  // Nilo enlarges the village house in exchange for materials
  // The house north of the square, for sale to who lodges at the inn (inn.js): bought, it is laid furnished, as in a new game
  async buyHouse() {
    if (this.house.built || !this.house.lodger) return;
    const price = LODGE.HOUSE, ok = this.money >= price;
    const T = this.loans?.offerOf('home', price), opts = [...(ok ? [['pay', t('inn.house_yes')]] : []), ...(T ? [['loan', this.loans.label(T)]] : []), ['', t(ok || T ? 'npc.nilo.not_now' : 'npc.nilo.later')]];
    const pick = opts[await hud.ask('Nilo', [t('inn.house_offer', { n: price }), ok || T ? '' : this.loans?.tell('home', price)].filter(Boolean).join(' '), opts.map(o => o[1]))]?.[0];
    if (!pick || this.house.built) return;
    const L = pick === 'loan' ? this.loans.take('home', 'house', t('loan.of.house'), price) : null;
    if (this.money < price) return;
    this.addMoney(-price);
    this.layHouse(this.houseSize, true);
    Object.assign(this.house, { built: true, v: 4, lodger: false });
    this.inn?.leave();
    if (this.player) this.player.spawn = null;
    this.loans?.done(L);
    await hud.say('Nilo', [t('inn.house_done')]);
    this.onSave?.();
  }
  async offerReform() {
    if (await this.reformBusy()) return;
    const cost = [['tablas', 40], ['piedra', 30]], ok = cost.every(([id, n]) => this.inv.count(id) >= n);
    const pick = await hud.ask('Nilo', t('npc.nilo.reform'), ok ? [t('npc.nilo.reform.yes'), t('npc.nilo.not_now')] : [t('npc.nilo.later')]);
    if (!ok || pick !== 0) return;
    for (const [id, n] of cost) this.inv.remove(id, n);
    if (this.reformSite('big')) return;
    this.applyReform('big');
    await hud.say('Nilo', [t('npc.nilo.reform.done')]);
    this.onSave?.();
  }
  // A reform already under way: when it will be done
  async reformBusy() {
    const e = this.works?.reformOf() || this.works?.refitOf();   // (or its new look: src/refit.js)
    if (!e) return false;
    await hud.say('Nilo', [t('npc.nilo.reform.busy', { when: this.works.whenOf(e.s) })]);
    return true;
  }
  // With the crew (works.js): a site of one working day round the house instead of at once. true: it has started
  reformSite(to) {
    if (!this.works?.on || this.live?.guest) return false;
    const id = this.works.startReform(to), e = this.works.reformOf();
    hud.say('Nilo', [t('npc.nilo.reform.site', { when: this.works.whenOf(e?.s) })]);
    this.onSave?.();
    return !!id;
  }
  // The house is bigger: 'big' or 'family' (at once, or when its site is done)
  applyReform(to) {
    if (to === 'family') {
      this.house.family = true;
      setFamilyHouse(true);
      this.world.rebuildVillage();   // (the trees and bushes where the house goes are gone)
      this.layHouse('family', false);
    } else { this.house.big = true; this.layHouse(true, false); }
    this.onSave?.();
  }
  // The house's new look from Nilo's catalogue (src/refit.js: at once, or when its site is done), on it for real and kept in
  // the save (house.style: what it does not change stays as it was chosen before). → how many tiles changed
  applyRefit(look) {
    const L = cleanLook(look);
    if (!L || !this.world) return 0;
    const S = this.house.style || {};
    this.house.style = cleanLook({ wall: L.wall ?? S.wall, trim: L.trim ?? S.trim, roof: L.roof ?? S.roof });
    const n = applyLook(this.world, rectOf(this.houseRect()), L);
    this.onSave?.();
    return n;
  }
  // Nilo turns the enlarged house into the family house: bigger, with a bedroom, a children's room, a bathroom,
  // a kitchen and a living room (the furniture, each one's own)
  async offerFamily() {
    if (await this.reformBusy()) return;
    const cost = [['tablas', 80], ['piedra', 60], ['lingote_hierro', 6]], ok = cost.every(([id, n]) => this.inv.count(id) >= n);
    const pick = await hud.ask('Nilo', t('npc.nilo.family'), ok ? [t('npc.nilo.family.yes'), t('npc.nilo.not_now')] : [t('npc.nilo.later')]);
    if (!ok || pick !== 0) return;
    for (const [id, n] of cost) this.inv.remove(id, n);
    if (this.reformSite('family')) return;
    this.applyReform('family');
    await hud.say('Nilo', [t('npc.nilo.family.done')]);
    this.onSave?.();
  }
  // Your house: its size (false, true or 'family') and its plot
  get houseSize() { return this.house.family ? 'family' : !!this.house.big; }
  houseRect() { return this.house.family ? HOUSE_FAMILY : this.house.big ? HOUSE_BIG : HOUSE; }
  // Is the player under cover? In a cave or under a roof of the world
  get indoors() { return !!(this.player?.inside || this.underRoof); }
  // Is the village's pharmacy or notary's office open now? (the maps: ui/blips.js)
  officeOpen(id) { return id === 'pharmacy' ? pharmacyOpen(this) : notaryOpen(this); }
  // The name of the house the player is in
  houseName() {
    const p = this.player, own = inOwnHouse(p.x, p.y), room = this.roomName(own);
    if (room) return room;
    if (own) return t('place.your_house');
    { const n = this.city?.rooms.nameAt(p.x, p.y); if (n) return n; }   // (in a shop of the city: cityshops.js)
    for (const h of Object.values(HOUSES)) if (houseStands(h) && p.x > h.x0 && p.x < h.x1 && p.y > h.y0 && p.y < h.y1) return t('place.house_of', { name: houseWho(h, t) });
    if (inTavern(p.x, p.y)) return t(innUp(p.x, p.y, p.z) ? 'place.inn_rooms' : 'place.inn');   // (Anselmo's inn: inn.js)
    if (this.inn?.inBath(p.x, p.y)) return t('place.inn_bath');
    if (inChapel(p.x, p.y)) return t('place.chapel');
    if (inLawOffice(p.x, p.y)) return t('place.law_office');
    if (inClinic(p.x, p.y)) return t('place.clinic');
    if (inBakery(p.x, p.y)) return t('place.bakery');
    if (inPharmacy(p.x, p.y)) return t('place.pharmacy');
    if (inNotary(p.x, p.y)) return t('place.notary');
    return t('place.under_roof');
  }
  // The room by what is in it (structure.js roomAt): only in your house or in one that was built (its roof came with neither
  // the village nor an aldea). With nothing that says what it is (a shed, a barn), null
  roomName(own) {
    const r = this.room, p = this.player;
    if (!r?.kind || !(own || this.world.ownAt('roof', Math.floor(p.x), Math.floor(p.y)))) return null;
    if (r.kind === 'porch') return t('room.porch');
    if (this.underGlass && !r.bed && !r.kitchen && !r.bath) return t('room.greenhouse');
    return r.bed ? t('room.bedroom') : r.kitchen ? t('room.kitchen') : r.bath ? t('room.bathroom') : r.living || own ? t('room.living') : null;
  }
  // (why there is a draught in a room that is shut: the roof leaks, or its walls have worn. wear.js)
  draught() { const r = this.room; return t(r.base === 'room' ? (r.leaky && this.wear.raining ? 'room.leaks' : 'room.worn') : 'room.draughty'); }
  roomNote(name) {
    const p = this.player, mine = inOwnHouse(p.x, p.y), own = mine ? t('place.your_house') : '';
    const air = this.room?.kind === 'draughty' && (mine || this.world.ownAt('roof', Math.floor(p.x), Math.floor(p.y))) ? this.draught() : '';
    return own && air ? `${own} · ${air}` : (own !== name && own) || air;
  }
  // The tile inside your house next to the door (where you wake if you are rescued)
  homeSpot() {
    if (this.house?.lodger && !this.house.built) return [...INN_FOOT];   // (no house yet: the inn, by the stairs)
    const H = this.houseRect(), [dx, dy] = doorTile(H.x0, H.y0, this.houseSize);
    return [dx + 0.5, dy - 0.5];
  }
  // Takes the player to a place in the outside world (/tp): they leave the cave if in one, stand up and, if there is
  // no water there, get out of the boat (on horseback, the horse goes with them). cover: if it is far, in the dark (see
  // coverJump); without it, at once (the tests and the bench, which look at the view right after)
  teleport(x, y, cover = false) {
    const p = this.player;
    if (!p || !this.world || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (isAway(x, y)) [x, y] = holdAway(x, y, AWAY_EDGE - 2); else { const dx = x - EARTH_HOME.x, dy = y - EARTH_HOME.y, k = (LIMIT - 2) / Math.hypot(dx, dy); if (k < 1) { x = EARTH_HOME.x + dx * k; y = EARTH_HOME.y + dy * k; } }   // (within the world)
    if (this.barrow?.pushing) this.barrow.park(true);   // (the wheelbarrow stays where you were)
    if (this.cart?.rec) this.cart.getDown(true);   // (and the cart, with its horse)
    if (cover) this.law?.freed();   // (an op takes you out of the cell)
    const far = this.scene !== this.world || Math.hypot(dxOf(x, p.x), y - p.y) > JUMP_COVER;
    if (p.pose) this.rest.stand();
    if (this.scene !== this.world) { this.scene = this.world; p.inside = false; }
    if (p.boat && !this.world.water(x, y) && !this.crew.hasMate()) this.crew.moor(p.x, p.y, 0);   // (they take you ashore rowing: the boat stays moored where you were)
    Object.assign(p, { x, y, vx: 0, vy: 0, z: 0, vz: 0, climb: null, perch: null, boat: (p.boat || (!!p.aboard && !this.crew.active())) && !!this.world.water(x, y), aboard: null });
    if (cover && far) this.coverJump(); else this.view3d.snap();
    this.updatePlace();
    return true;
  }
  teleportHome(cover = false) { const [x, y] = this.wakeSpot(); return this.teleport(x, y, cover); }   // (/tp home: the home you wake in)
  // A far jump (/tp, what the server orders, crossing a pole): in the dark, as on entering a cave. What is there (the
  // ground, the chunks, the trees, the shader programs) is made covered and in batches (see engine.js, whenReady), instead
  // of a frame of over a second with the picture frozen. While it fades to black, the view keeps the
  // last picture (hold): otherwise the camera would run there, making everything in between on the way. The player is
  // already there (for the game and the network): only the view waits. Another jump meanwhile only changes where to
  // (covers: how many times something else covered the screen on its own, on dying or leaving the game; if it happens
  // halfway, whoever covered later uncovers, not this jump). jumping: the number of the jump under way (on leaving the game
  // it is forgotten: an old game's does not get in the way of the new one's first). Meanwhile, blind, the player stays
  // still (see update) and the pause and the map do not open (they would not be seen: see menus.js)
  async coverJump() {
    const v = this.view3d;
    if (!v.whenReady || this.jumping) { v.snap(); return; }
    const mine = (this.covers = (this.covers || 0) + 1);
    this.jumping = mine;
    try {
      v.hold = true;
      await hud.fade(true);
      if (this.jumping !== mine) return;   // (the game was left while it faded)
      this.body?.applyGrowth();   // (hair and beard grown: only where it does not show, body.js §2.5)
      if (this.scene === this.world) await landFor(this.player);   // (the towns' ground there: world/city.js)
      if (this.jumping !== mine) return;
      v.hold = false;
      v.snap();
      await v.whenReady(1500);
    } finally { if (this.jumping === mine) { v.hold = false; this.jumping = false; } }
    if (this.covers === mine) await hud.fade(false);
  }
  // Takes the player to where they respawn (when they fall in combat): their point (/spawnpoint) or their house
  goHome() {
    const [x, y] = this.respawnSpot();
    Object.assign(this.player, { inside: false, x, y, view: 'front', dir: null, boat: false, aboard: null, mount: false });
    this.scene = this.world;
    this.updatePlace();
  }
  // Gives something back to the backpack; if it does not fit, to the ground
  giveBack(id, n = 1, from) {   // (from: the slot it comes from, so clothes keep their colour)
    if (!knownItem(id)) { this.inv.keepUnknown({ ...from, id, n }); return; }   // (from a newer version: on the ground it would be lost; it is kept apart, see Inventory)
    const left = this.inv.add(id, n, extraOf(from));
    if (left && this.player) this.gather.throwOut(id, left, extraOf(from));
  }
  // The first free tile inside a house (not counting the one in front of the door), or null
  freeTile(H, dx, dy) {
    const w = this.world;
    for (let ty = H.y0 + 1; ty < H.y1 - 1; ty++) for (let tx = H.x0 + 1; tx < H.x1 - 1; tx++) {
      if (tx === dx && ty === dy - 1) continue;
      if (!w.ownAt('placed', tx, ty) && !w.footAt(tx, ty)) return [tx, ty];
    }
    return null;
  }
  // Raises your house with building pieces (a new game, a game from before the change, or Nilo's
  // enlargement). Whatever the player has where a wall goes goes back to the backpack (pieces give back their
  // materials); a chest with things is moved inside the house. furnish: with furniture.
  layHouse(size, furnish) {
    const w = this.world, H = size === 'family' ? HOUSE_FAMILY : size ? HOUSE_BIG : HOUSE, [dx, dy] = doorTile(H.x0, H.y0, size);
    const style = cleanLook(this.house?.style), roof = style?.roof ? { roof: style.roof } : {};   // (its look from Nilo's catalogue: src/refit.js)
    const bp = size === 'family' ? familyBlueprint({ x0: H.x0, y0: H.y0, ...roof }) : houseBlueprint({ x0: H.x0, y0: H.y0, big: size, furnish: furnish ? 'full' : 'none', ...roof });
    const interior = (tx, ty) => tx > H.x0 && tx < H.x1 - 1 && ty > H.y0 && ty < H.y1 - 1;
    const clear = (tx, ty) => {
      const cur = w.ownAt('placed', tx, ty);
      if (!cur) return;
      const [cid, rot] = parsePlaced(cur), o = { tile: [tx, ty], layer: 'placed', placed: cid };
      // (from a newer version: one cannot tell whether it is a chest or a machine. It is moved as it is, with what it
      // keeps inside; with no room, to the backpack (set aside: see Inventory), and what is inside a chest, to the
      // backpack too)
      if (!knownItem(cid)) {
        const k0 = `${tx},${ty}`, d0 = w.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), spot = this.freeTile(H, dx, dy);
        const inside = Object.fromEntries(['chest', 'machine', 'incub'].filter(l => d0?.[l]?.[k0] !== undefined).map(l => [l, d0[l][k0]]));
        w.unplace(o);
        for (const l in inside) delete d0[l][k0];
        if (spot) { w.place(spot[0], spot[1], cid, rot); const d1 = w.delta(Math.floor(spot[0] / CHUNK), Math.floor(spot[1] / CHUNK), true); for (const l in inside) (d1[l] ||= {})[`${spot[0]},${spot[1]}`] = inside[l]; return; }
        for (const it of Array.isArray(inside.chest) ? inside.chest : []) if (it?.id) this.giveBack(it.id, it.n || 1, it);
        this.inv.keepUnknown({ id: cid, n: 1 });
        return;
      }
      const items = CHESTS[cid] ? w.chestAt(tx, ty) : null;
      // (a wheelbarrow: its id and big things too, read before unplace takes them away; with only big things it is not empty)
      const wb = cid === BARROW.ID || cid === 'cart' ? w.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.barrow?.[`${tx},${ty}`] : null, loads = (wb?.l || []).filter(e => BULKY[e?.[0]]);
      w.unplace(o);
      if (items?.some(Boolean) || loads.length) {
        const spot = this.freeTile(H, dx, dy);
        if (spot) {
          w.place(spot[0], spot[1], cid);
          const d1 = w.delta(Math.floor(spot[0] / CHUNK), Math.floor(spot[1] / CHUNK)), k1 = `${spot[0]},${spot[1]}`;
          d1.chest[k1] = items;
          if (wb) (d1.barrow ||= {})[k1] = { id: wb.id || 't' + k1, l: loads, ...(wb.o && { o: wb.o }) };   // (a cart keeps its owner; its horse is unhitched)
          return;
        }
        for (const it of items || []) if (it) this.giveBack(it.id, it.n, it);
        for (const [id, day, cq] of loads) this.carry.toShore([id, Profile.id || 'me', day ?? null, dx + 0.5, dy + 1.5, 0, cq], dx + 0.5, dy + 1.5);   // (on the ground in front of the door, out of where the walls go; with no room, its parts to the backpack)
      }
      // (what is built, as when taking it apart: its materials; see pickUp. A well in a hole in the garden, for
      // instance)
      const B = BUILDABLE[cid] || (PIECES[cid] && !ITEMS[cid] ? PIECES[cid] : null);
      if (B) { for (const [m, n] of B.cost) this.giveBack(m, n); } else this.giveBack(cid, 1);
    };
    // (what is dug or piled in the garden where the house goes, and in front of its door, is levelled: the house sits flush
    // with the village's ground. Whatever was put in a hole goes back to the backpack)
    // (a big well that takes the tile from its anchor in the next one goes too: see scenes.js, wellOf)
    for (let ty = H.y0; ty <= H.y1; ty++) for (let tx = H.x0; tx < H.x1; tx++) if ((ty < H.y1 || tx === dx) && w.digH(tx, ty) !== null) { const wa = w.wellOf(tx, ty); if (wa && (wa.tx !== tx || wa.ty !== ty)) clear(wa.tx, wa.ty); clear(tx, ty); w.digReset(tx, ty); }
    // (in the family house the hearth goes in the living room: the old one, which would be left in a bedroom, is moved
    // there; if there were more, the others go back to the backpack)
    if (size === 'family') {
      let n = 0;
      for (let ty = H.y0; ty < H.y1; ty++) for (let tx = H.x0; tx < H.x1; tx++) if (parsePlaced(w.ownAt('placed', tx, ty) || '')[0] === 'chimenea') { w.unplace({ tile: [tx, ty], layer: 'placed', placed: 'chimenea' }); n++; }
      if (n > 1) this.giveBack('chimenea', n - 1);
    }
    for (const [t, raw] of Object.entries(bp.placed)) {
      const [tx, ty] = t.split(',').map(Number), [id, rot] = parsePlaced(raw);
      if (PIECES[id]) {
        if (parsePlaced(w.ownAt('placed', tx, ty) || '')[0] === id) continue;
        const a = w.anchorOf(tx, ty);   // (multi-tile things a new wall stands on, for instance the foot of a bed)
        if (a) clear(...a);
        clear(tx, ty); w.place(tx, ty, id, rot);
      }
      else if (!w.ownAt('placed', tx, ty)) w.place(tx, ty, id, rot);   // furniture: only where the player has nothing
    }
    // Old walls that end up inside when enlarging: out (except those of the plan's rooms)
    for (let ty = H.y0; ty < H.y1; ty++) for (let tx = H.x0; tx < H.x1; tx++) {
      if (!interior(tx, ty) || PIECES[parsePlaced(bp.placed[`${tx},${ty}`] || '')[0]]) continue;
      const cur = w.ownAt('placed', tx, ty), kind = cur && PIECES[parsePlaced(cur)[0]]?.kind;
      if (kind === 'wall' || kind === 'door') clear(tx, ty);
    }
    for (const layer of ['floor', 'roof']) for (const [t, id] of Object.entries(bp[layer])) {
      const [tx, ty] = t.split(',').map(Number);
      if (!w.ownAt(layer, tx, ty)) w.place(tx, ty, id);
    }
    // (the look chosen in Nilo's catalogue, on the walls, doors, shutters and roof the house has now: a reform keeps it)
    if (style) applyLook(w, rectOf(H), style);
  }
  // Beds take two tiles: whatever is placed where the foot goes is moved inside the house
  makeRoomForBeds() {
    const w = this.world, H = this.houseRect(), [dx, dy] = doorTile(H.x0, H.y0, this.houseSize);
    for (let ty = H.y0; ty < H.y1; ty++) for (let tx = H.x0; tx < H.x1; tx++) {
      const [id, rot] = parsePlaced(w.ownAt('placed', tx, ty) || '');
      if (id !== 'cama') continue;
      const [fx, fy] = footTile(tx, ty, rot), cur = w.ownAt('placed', fx, fy);
      if (!cur || PIECES[parsePlaced(cur)[0]]) continue;   // nothing, or a wall (the bed stays as it is)
      const items = w.chestAt(fx, fy), [cid, crot] = parsePlaced(cur);
      w.unplace({ tile: [fx, fy], layer: 'placed', placed: cid });
      const spot = this.freeTile(H, dx, dy);
      if (!spot) { this.giveBack(cid, 1); for (const it of items || []) if (it) this.giveBack(it.id, it.n); continue; }
      w.place(spot[0], spot[1], cid, crot);
      if (items) w.delta(Math.floor(spot[0] / CHUNK), Math.floor(spot[1] / CHUNK)).chest[`${spot[0]},${spot[1]}`] = items;
    }
  }
  // Your house's candelabrum, in the middle, if there is nothing there and you do not already have another one hung
  // (the family house does not bring it: the player furnishes it)
  hangHouseLamp() {
    if (this.house.family) return;
    const w = this.world, big = this.house.big, H = big ? HOUSE_BIG : HOUSE, { w: W, h } = houseSize(big), tx = H.x0 + Math.floor(W / 2) - 1, ty = H.y0 + Math.floor(h / 2) - 1;
    for (let y = H.y0; y < H.y1; y++) for (let x = H.x0; x < H.x1; x++) if (parsePlaced(w.at('placed', x, y) || '')[0] === 'candelabro') return;
    if (!w.at('placed', tx, ty) && !w.footAt(tx, ty) && w.roofAt(tx, ty)) w.place(tx, ty, 'candelabro');
  }
  // The bed and the hearth of your house that are not against a wall move to their place in the plan (against the back
  // wall), if it is free
  tidyHouse() {
    if (this.house.family) return;
    const w = this.world, big = this.house.big, H = big ? HOUSE_BIG : HOUSE, bp = houseBlueprint({ x0: H.x0, y0: H.y0, big });
    const wallAt = (x, y) => w.pieceAt(x, y)?.kind === 'wall';
    const free = (x, y) => !w.ownAt('placed', x, y) && !w.footAt(x, y);
    for (const id of ['cama', 'chimenea']) {
      const spots = Object.entries(bp.placed).filter(([, v]) => parsePlaced(v)[0] === id).map(([t]) => t.split(',').map(Number));
      for (let ty = H.y0 + 1; ty < H.y1 - 1; ty++) for (let tx = H.x0 + 1; tx < H.x1 - 1; tx++) {
        const [cur, rot] = parsePlaced(w.ownAt('placed', tx, ty) || '');
        if (cur !== id || wallAt(tx - front(rot)[0], ty - front(rot)[1])) continue;
        const spot = spots.find(([x, y]) => free(x, y) && (id !== 'cama' || free(x, y + 1)));
        if (!spot) continue;
        w.unplace({ tile: [tx, ty], layer: 'placed', placed: id });
        w.place(spot[0], spot[1], id);
      }
    }
  }
  // Furniture and chests from the old room (room coordinates): inside the new house.
  // What does not fit goes to the backpack or the ground.
  migrateRoom(house) {
    const entries = Object.entries(house?.placed || {});
    if (!entries.length) return;
    const w = this.world, H = this.houseRect(), [dx, dy] = doorTile(H.x0, H.y0, this.houseSize);
    entries.sort(([a], [b]) => (house.chests?.[b] ? 1 : 0) - (house.chests?.[a] ? 1 : 0));   // chests first
    let lost = 0;
    for (const [k, raw] of entries) {
      const [id, rot] = parsePlaced(raw), spot = this.freeTile(H, dx, dy);
      if (spot) {
        w.place(spot[0], spot[1], id, rot);
        if (CHESTS[id] && house.chests?.[k]) w.delta(Math.floor(spot[0] / CHUNK), Math.floor(spot[1] / CHUNK)).chest[`${spot[0]},${spot[1]}`] = house.chests[k];
      } else {
        this.giveBack(id, 1);
        for (const it of house.chests?.[k] || []) if (it) this.giveBack(it.id, it.n);
        lost++;
      }
    }
    hud.toast(t('toast.old.house', { lost: lost ? 'yes' : 'no' }));
  }
  // Changes to another scene (caves, dungeons…) with a fade. `inside`: neither the map nor the sky is seen.
  async goTo(scene, x, y, { inside = true, sound = true } = {}) {
    if (this.barrow?.pushing) this.barrow.park(true);   // (into a cave or out of it: the wheelbarrow stays where you were)
    if (this.cart?.rec) this.cart.getDown(true);   // (and the cart)
    this.busy = true;
    this.player.stop();
    if (sound) Audio.door();
    await hud.fade(true);
    this.body?.applyGrowth();
    Object.assign(this.player, { x, y, inside, view: 'front', dir: null });
    this.scene = scene;
    // (what was dropped on dying in this cave or dungeon is still there: caves are rebuilt on entering)
    const key = this.sceneKey(scene);
    for (const d of this.gather.drops) if (d.sceneKey === key) d.scene = scene;
    Audio.indoors = inside;
    this.build.toggle(false);
    this.updatePlace();
    this.view3d.snap();
    await this.view3d.whenReady?.(1500);   // (the ground is made on another thread: it must be ready before uncovering)
    await hud.fade(false);
    this.busy = false;
  }
  // The tile under a point of the screen (mouse or finger): the ray from the camera to the ground
  // The player's look with the clothes they have on (it changes on putting something on or taking it off)
  appearance() {
    if (!this.player) return null;
    // (it only changes with the clothes worn and their colour, with the stage of their wear and with how grown the hair and
    // the beard are (body.applied); how worn the armour is does not rebuild the figure)
    const L = this.looked, grow = this.body.applied;
    if (L && L.v === this.inv.v && L.base === this.player.look && L.hair === grow.hair && L.beard === grow.beard) return L.look;
    const key = Object.entries(this.inv.equip).map(([k, it]) => `${k}:${it.id}:${it.color}:${wearStage(k, it)}${it.fit || ''}`).sort().join('|') + `|g${grow.hair}${grow.beard}`;
    if (L?.key !== key || L.base !== this.player.look) this.looked = { key, base: this.player.look, look: dressed(this.player.look, this.inv.equip, grow), hair: grow.hair, beard: grow.beard };
    this.looked.v = this.inv.v;
    return this.looked.look;
  }
  // The tools you carry, for showing them on your body (kit.js): the same array until they change (switching slots
  // changes inv.v but not this)
  kitIds() {
    const inv = this.inv;
    if (this.kitInv !== inv || this.kitV !== inv.v) {
      this.kitInv = inv; this.kitV = inv.v;
      const ids = kitOf(inv), key = kitKey(ids);
      if (key !== this.kitKeyNow) { this.kitKeyNow = key; this.kitList = ids; }
    }
    return this.kitList;
  }
  tileAtScreen(clientX, clientY) { return this.scene ? this.view3d.tileAt(clientX, clientY) : null; }
  // The tile the earth is worked on: a step ahead or, in first person, the one in the crosshair (if it reaches)
  aimTile() {
    const p = this.player, mt = CAM.first ? this.mouseTile() : null;
    return mt && Math.hypot(mt[0] + 0.5 - p.x, mt[1] + 0.5 - p.y) < 2.5 ? mt : [Math.floor(p.x + p.face.x * 0.9), Math.floor(p.y + p.face.y * 0.9)];
  }
  // The tile under the mouse while it is over the game (null if not), recalculated every frame: the
  // camera moves even if the mouse stays still
  mouseTile() {
    const p = this.mousePoint();
    return p && [Math.floor(p[0]), Math.floor(p[1])];
  }
  // The exact point (with decimals) under the mouse: for free placing
  mousePoint() {
    const m = this.mouse;
    if (!m?.in || !this.scene) return null;
    if (m.frame !== this.frameNo) { m.frame = this.frameNo; m.point = this.view3d.pointAt(m.x, m.y); if (m.front) { m.ground = m.point; m.point = this.frontPoint(m.ground); } }
    return m.point;
  }
  // In third person, what is put down goes the way the camera looks, at arm's length: the ground in the middle of the screen
  // when it is that near, else that way as far as FRONT_PLACE. Null on a phone: straight ahead of the body, as before
  frontPoint(q) {
    const p = this.player;
    if (!p || this.touchCtx) return null;
    let dx = q ? q[0] - p.x : -Math.sin(CAM.yaw), dy = q ? q[1] - p.y : -Math.cos(CAM.yaw);
    const d = Math.hypot(dx, dy) || 1, k = Math.max(FRONT_PLACE[0], Math.min(FRONT_PLACE[1], q ? d : FRONT_PLACE[1])) / d;
    return [p.x + dx * k, p.y + dy * k];
  }
  // The ground under the crosshair or the cursor, or in third person under the middle of the screen if it is within r of the
  // player (looking down at one's feet, to dig), or null
  groundPoint(r = 2.4) {
    const m = this.mouse, at = this.mousePoint(), p = this.player;
    if (!m?.front) return at;
    return m.ground && !this.touchCtx && Math.hypot(m.ground[0] - p.x, m.ground[1] - p.y) < r ? m.ground : null;
  }

  // ---------- loop ----------
  run() {
    let last = performance.now(), acc = 0, drawnAt = -1e9, ticks = 0, prevNow = 0;
    const perf = this.perf = { frames: 0, steps: 0, update: 0, draw: 0, max: 0 };   // (what each frame costs: for the F3 panel)
    // Advances the game (the simulation and the network) to now, in fixed steps; cap: the most that is caught up at once
    const advance = (now, cap) => {
      const real = Math.min(cap, Math.max(0, (now - last) / 1000));
      acc += real;
      last = Math.max(last, now);
      // (slow motion: the same 60 steps a second of real time, each one shorter. With fewer steps the drawing, which does
      // not interpolate between steps, would move everybody in jumps every 3 or 4 frames. The network, at its real pace)
      const ts = this.slowScale(real);
      // (a fault while advancing does not stop it either: it is reported and the game keeps responding; each system's do
      // not even reach here: see hook)
      try { while (acc >= STEP) { this.update(STEP * ts, STEP); acc -= STEP; perf.steps++; } } catch (e) { acc = 0; reportFault(e, 'paso'); this.updateError = e.message; }
    };
    this.advance = advance;   // (for the tests)
    const frame = now => {
      const t0 = performance.now();
      if (this.padPoll) try { this.padPoll(now); } catch (e) { reportFault(e, 'padPoll'); }   // (?mando: the gamepad, src/gamepad.js)
      advance(now, 0.25);
      const t1 = performance.now();
      // Without focus (another window in front, with this one still in sight), it draws at about 20 fps: less heat and
      // battery, and the graphics card for what is really being looked at. The game and the network go on at their pace,
      // every frame (Ajustes' frame cap, GFX.frameMs: 0 unlimited; drawnAt steps by the gap so a 144 Hz screen still
      // averages the cap)
      const cap = GFX.frameMs;
      if (cap && !this.unfocused ? now - drawnAt >= cap - 2 : !this.unfocused || now - drawnAt >= BLUR_MS - 4) {
        drawnAt = cap && !this.unfocused ? Math.max(drawnAt + cap, now - cap) : now;
        // (Settings' Auto quality: the gap between drawn frames in the world, focused and shown; elsewhere (the menu, the pause and the
        // map, where the world is not drawn and frames cost nothing) it starts measuring again)
        if (Settings.v.autoQ) { if (this.mode === 'play' && this.player && !this.unfocused && !document.hidden && prevNow) Settings.autoFrame(now - prevNow); else Settings.autoPause(); prevNow = now; }
        // (a fault while drawing does not stop the game: it is reported and it goes on)
        try { this.render(); } catch (e) { reportFault(e, 'dibujo'); this.renderError = e.message; }
      }
      const t2 = performance.now();
      perf.frames++; perf.update += t1 - t0; perf.draw += t2 - t1; perf.max = Math.max(perf.max, t2 - t0);
      // (the music, isolated too: it is the only thing left before asking for the next frame)
      if (++ticks % 30 === 0) try { Music.update(this); } catch (e) { reportFault(e, 'Music.update'); }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // With the tab hidden (or the window fully covered) the browser gives no more frames: without this the whole game
    // stopped, the network too (the others saw you standing still and, if you ran the world, everyone's world stopped). It
    // keeps advancing with a timer, without drawing. The timer runs on a separate thread (Worker): in the page, Chrome
    // slows the timers of a hidden tab to one per second and, after 5 minutes, to one per minute (with the 1 s cap per
    // call, the game would run 60 times slower); a Worker's it does not slow down. Without a Worker, the page's timer
    const tick = () => { if (document.hidden) advance(performance.now(), 1); };
    let clock = null;
    try {
      clock = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 250);'], { type: 'text/javascript' })));
      clock.onmessage = tick;
      clock.onerror = () => { clock.terminate(); setInterval(tick, 250); };
    } catch { setInterval(tick, 250); }
    // (the focus, by its events: in a Chrome with no screen none arrive, and it always draws at full speed)
    addEventListener('blur', () => { this.unfocused = true; this.view3d.capped = true; });
    addEventListener('focus', () => { this.unfocused = false; this.view3d.capped = false; });
  }

  // Without drawing (the server's world): it only advances, in fixed steps, about 20 times a second. A fault while
  // advancing is reported (in the server's terminal: see faults.js) and it goes on
  // (tps: the real steps per second over the last second, and how long they take; for /tps in the terminal)
  runHeadless() {
    let last = performance.now(), acc = 0, steps = 0, busy = 0, t0 = last;
    this.tps = { steps: 60, ms: 0 };
    setInterval(() => {
      const now = performance.now();
      acc += Math.min(1, (now - last) / 1000);
      last = now;
      try { while (acc >= STEP) { this.update(STEP); acc -= STEP; steps++; } } catch (e) { acc = 0; reportFault(e, 'paso del mundo'); this.updateError = e.message; }
      busy += performance.now() - now;
      if (now - t0 >= 1000) { this.tps = { steps: Math.round((steps * 1000) / (now - t0)), ms: steps ? busy / steps : 0 }; steps = 0; busy = 0; t0 = now; }
    }, 50);
  }

  // Where one is going to play, in the menu (still without a player): where the saved game was left, to bake the far
  // trees of the season there (in the other hemisphere, the opposite one). null: unknown
  savedAt() { const p = Profile.data?.save?.player; return p && !p.inside && Number.isFinite(p.x) && Number.isFinite(p.y) ? [p.x, p.y] : null; }

  // How fast the game goes now (1, or less while the tool wheel is open): only playing alone (live.aloneInWorld: the world
  // of everybody cannot be stopped) and with the tab in sight (the Worker's clock, with it hidden, always goes at 1). It
  // eases in and out in real time; with someone in or the tab hidden it is 1 at once, so it never stays slowed down
  slowScale(real) {
    const slow = this.wheel?.open || this.quick?.open, ko = this.brawl?.slowUntil > performance.now();
    if (!slow && !ko && this.timeScale === 1) { this.timeScaleTarget = 1; return (this.simScale = 1); }   // (nearly always: nothing to ask)
    const alone = !document.hidden && this.live.aloneInWorld;
    // (a knock-out by your fists, alone: a moment at KO_SLOW, at once; then back as the wheel's slow motion goes. brawl.js, plan C6)
    if (ko && alone) { this.timeScale = this.timeScaleTarget = KO_SLOW; return (this.simScale = KO_SLOW); }
    this.timeScaleTarget = alone && slow ? SLOW_MOTION : 1;
    if (!alone) this.timeScale = 1;
    else this.timeScale += (this.timeScaleTarget - this.timeScale) * (1 - Math.exp(-real * SLOW_RATE));
    if (Math.abs(this.timeScale - this.timeScaleTarget) < 0.003) this.timeScale = this.timeScaleTarget;
    return (this.simScale = this.timeScale);
  }

  // dt: the time of the game (shorter in slow motion); realDt: the real one, for the network
  update(dt, realDt = dt) {
    this.time += dt;
    // (the other players' things and gathering, isolated like the systems: see hook)
    try { this.live.tick(realDt); } catch (e) { reportFault(e, 'Live.tick'); }
    const p = this.player;
    if (p && this.mode === 'map') { this.map.update(keys, dt); return; }
    if (!p || this.mode !== 'play') return;
    if (!this.live.guest) this.world.clock += dt;   // (playing in someone else's world, they keep the time)
    try { this.gather.update(dt); } catch (e) { reportFault(e, 'Gather.update'); }
    this.hook('update', dt);
    // (Rapier, only while something holds it: a vehicle driven here. Isolated like the systems)
    if (Physics3D.live) try { Physics3D.tick(dt, this.scene); } catch (e) { reportFault(e, 'Physics3D.tick'); }
    if (keys.use && !this.busy && !this.jumping && !this.build.on && !this.vehicles?.seat && !(this.brawl.stance && this.time < this.brawl.gapT + 0.2)) this.gather.use(true);   // (not the button still held from a punch: brawl.js; seated in a vehicle, nothing)
    if (this.busy || this.jumping || hud.asking || p.pose) { p.stop(); if (p.pose?.vehicle) this.riding(p); return; }   // (a question keeps you still; a line of hud.say, a subtitle, does not)
    p.speedMul = (this.buffs.rapido > this.time ? 1.35 : 1) * this.archery.walk * (this.firearms?.walkMul ?? 1) * this.carry.speedMul() * (this.combat?.survival ? this.combat.wounds?.legSlow() ?? 1 : 1);   // (a hurt leg: wounds.js)
    // (the three speeds, entities.js GAIT: the load and the arms stop the sprint, carry.js; overloaded or pushing the wheelbarrow,
    // only walking; out of stamina, a sprint drops to a jog, and sprinting again needs three new taps: input.js dropSprint)
    // (riding, the sprint tier is the gallop and the horse's stamina gates it, never the rider's: a winded horse trots at most
    // until it is back at 40 %, horse.js; its speeds, its weight and the ground: horseride.js)
    const tired = p.mount ? this.horse.noGallop() : this.needs.noRun() || (this.combat?.survival && this.combat.wounds?.noRun());   // (a broken leg: wounds.js)
    if (tired && keys.sprint) dropSprint();
    p.noSprint = this.carry.noRun() || tired || this.law.cell; p.noJog = this.carry.noJog() || (this.combat?.survival && this.combat.wounds?.legSlow() < 0.6) || !!this.firearms?.aimed; p.jumpMul = this.carry.jumpMul();   // (with the slot inventory, false and 1)
    p.rightBusy = !!(this.plans?.handId() ?? this.inv.held?.id);
    if ((this.woundPoseT = (this.woundPoseT || 0) - dt) <= 0) { this.woundPoseT = 0.25; p.woundPose = this.combat?.survival ? this.combat.wounds?.posture() || null : null; }   // (a hand on a hurt arm, a limp: wounds.js posture, actors.js woundBones)   // (something in the right hand: a vault puts the left on the rail, speedvault.js)
    if (Object.values(keys).some(Boolean)) this.lastInput = this.time;   // (for /setidletimeout)
    if (p.mount) this.horse.prepRide(p, this.scene);
    if (p.aboard) p.stop();   // (a passenger in a boat: the boat carries them)
    else p.update(dt, p.mount && this.horse.held() ? NO_KEYS : keys, this.scene);   // (a rearing or staggering horse: no control for a moment, horse.js)
    if (this.firearms?.aimed && !p.aboard) this.firearms.face(p);   // (aiming a gun the body stays turned to the aim and the keys only carry it, sideways or back: firearms.js face; p.update turned it to the walk)
    if (this.spectating) this.followSpectated();
    if (this.scene === this.world) this.aroundPlanet();
    if (!p.inside) this.explore();
    // Under a roof: the ambience changes (sound, rain, the place's name) and it is saved, as on going indoors
    const house = this.scene === this.world && !p.aboard ? this.ranch.houseAround(p) || (this.garage.off ? null : this.garage.here(p.x, p.y)) : null;   // (or the garage one stands in: garage.js)
    this.view3d.world?.showInside?.(house && !closeView() ? house : null);   // (inside the stable, which has no roof: what is inside is seen)
    const under = this.scene === this.world && ((!p.onRoof && underRoof(this.world, p.x, p.y, p.z)) || !!house);
    // (the room, while under a roof of the world: what warms it and what it is called. In a big animal house, none)
    this.room = under && !house && shelterOn() ? (this.roomWatch ||= new RoomWatch()).get(this.world, p.x, p.y, performance.now(), this.wear.raining) : null;
    const glass = under && !house && this.world.glassRoofAt(Math.floor(p.x), Math.floor(p.y));
    if (glass !== this.underGlass) { this.underGlass = glass; this.updatePlace(); }
    if (under !== this.underRoof) { this.underRoof = under; p.underRoof = under; Audio.indoors = this.indoors; this.updatePlace(); this.onSave?.(); }
    // (by steps, not by drawings: without focus or with the tab hidden it draws less or nothing, and frameNo stands
    // still)
    if ((this.stepNo = (this.stepNo || 0) + 1) % 10 === 0) this.updatePlace();
  }

  // Seated in a vehicle (vehicles.js moves you, seam wrap included): every 10 steps, as walking does, the roof over you, the
  // place's name and the coordinates (explore() goes in vehicles.js, every 0.5 s)
  riding(p) {
    if (this.scene !== this.world || (this.stepNo = (this.stepNo || 0) + 1) % 10) return;
    const under = underRoof(this.world, p.x, p.y, p.z);
    if (under !== this.underRoof) { this.underRoof = under; p.underRoof = under; Audio.indoors = this.indoors; }
    this.updatePlace();
  }

  render() {
    this.frameNo++;
    // The mouse turns the camera, with no cursor on the screen (input.js); the crosshair, in first person and with the bow
    syncLook(this.mode === 'play' && !this.busy && !hud.asking && !this.build.on && !!this.player && !this.windowsOpen && !this.phone?.isOpen && !this.papermap?.isOpen && !this.glist?.open, CAM.first || (CAM.view === 'shoulder' && !!ITEMS[this.inv?.held?.id]?.bow));   // (with a window open, the cursor is the window's)
    document.body.classList.toggle('talking', this.busy || hud.asking);   // (talking, the windows move aside; a subtitle alone leaves them)
    this.onFrame?.();
    // What points: in first person the crosshair, in the middle of the screen; in third person nothing does (front: what the
    // character has in front, inFront; the middle of the screen is only the way the camera looks), on a computer and on a phone
    // alike; only build mode has the cursor, to lay the pieces. (freeMouse: the tests that drive a cursor of their own)
    if (!this.freeMouse) {
      if (this.build.on && !(this.touchCtx && CAM.first)) this.mouse = this.cursorPos || null;
      else { const c = this.mouse = this.eye ||= {}; c.x = innerWidth / 2; c.y = innerHeight / 2; c.in = !!this.player && this.mode === 'play'; c.front = !CAM.first; }
    }
    const p = this.player, m = this.mouse;
    // What the cursor points at gets a yellow outline, and the option shows beside it. (Isolated: if what an aimed
    // thing says fails, that thing is not used, but the world is still drawn)
    let near = null, near0 = null;
    try {
      near = near0 = this.nearest();
      this.highlight = this.build.on ? this.build.pickHighlight() : (near && m?.in && !p.pose && !p.aboard ? this.aimed() : null) || this.wreck.outline() || this.wear.outline();   // (swimming too: finds on the bed, water)
      if (p?.swim && this.highlight && this.highlight.kind !== 'sys' && !this.build.on) this.highlight = null;   // (a swimmer uses only those: nearest)
    } catch (e) { reportFault(e, 'apuntar'); near = null; this.highlight = null; }
    this.view3d.game = this;
    // (with no game, on entering and in the menu, the background is a still picture: body.still, in index.html; the
    // world is not drawn)
    const still = !this.player || !this.scene;
    if (still !== this.still) { this.still = still; document.body.classList.toggle('still', still); if (!still) this.view3d.snap?.(); else this.view3d.leaveUnder?.(); }
    // What is not seen is not drawn: with the big map in front (opaque), nothing; in the pause (the game is seen behind, still),
    // the last picture, which stays on the canvas, unless it must be repainted (redraw: the window's size changes or something
    // in the settings). What the view is waiting for (the ground arriving, the chunks) carries on on returning. While the view
    // gets ready in the dark (whenReady: on entering, in a jump), it does draw, even with a screen in front: without drawing it
    // does not advance, and it would stay dark until the cap (about 13 s). There it hardly paints (see prepare), and the frames
    // after are already the still picture
    const v = this.view3d, hidden = !v.prep && (this.mode === 'map' || (this.mode === 'pause' && !v.redraw));
    if (!still && !hidden) {
      const n = v.drawn;
      v.redraw = false; v.render(this);
      if (this.mode === 'map') this.map.relief?.touch();   // (a jump with the map open: its picture again)
      // (a copy of this very frame, for who asked: the pause, ui/pausehub.js. Right now: later the buffer may be gone)
      if (this.onShot) { if (v.drawn !== n) { const fn = this.onShot; this.onShot = null; fn(v.renderer.domElement); } else v.redraw = true; }
    }
    else if (still) v.idle?.(this);   // (without drawing, what can be got ahead is: the impostors of the far trees)
    const prey = this.gather.target?.prey;
    // (and greeting whoever is under the cursor, Y: social.js. Only added if E is about that same person; farther away, alone)
    const social = this.player ? this.social.promptFor(this.highlight?.e || (this.touchCtx ? this.npcOf(near) : null), !!near) : '';   // (a phone, no cursor: the neighbour E is about)
    if (this.fishing.card) near = null;   // (the catch card says what E and X do)
    if (near?.leading && !this.horselead.promptShown()) near = null;
    if (near?.riding && !this.horse.promptShown()) near = null;   // (riding: «Get off» does not stay on the screen the whole ride)
    this.build.tick();   // (what is being taken down, holding)
    let hint = '';
    if (this.player) {
      for (const s of this.systems) { try { hint = s.hint?.() || ''; } catch (e) { reportFault(e, faultName(s, 'hint')); } if (hint) break; }
      hint ||= this.build.on ? this.build.hint() : this.gather.hint();
    }
    // (a hint may say its own key, { text, key }: carry.js, "Q Put down the log"; the rest, the click)
    const hk = hint && typeof hint === 'object' ? hint : null;
    if (hk) hint = hk.text;
    // (a phone: what a tap does to the thing in front, a tree to fell, a bush to pick, goes over that thing as a row to tap, as
    // E's do, ui/prompts.js; not when the hint only says what you hold cannot take it)
    const objHint = this.touchCtx && !hk && hint && !this.build.on && this.gather.target?.obj && hint === this.gather.hint() && !this.gather.negative() ? hint : '';
    // (a phone at the wheel: getting out, the engine, the lights… are the column's buttons, so neither the row nor the hint says them again)
    const wheel = !!this.touchCtx && !!this.vehicles?.seat;
    this.prompts.frame(wheel ? null : near, this.highlight, !!prey && this.highlight?.e === prey, social, objHint);   // (at what is aimed at: ui/prompts.js)
    if (wheel && hk) hud.hint(hk.key === '' ? hint : '', '');
    else hud.hint(hint, hk ? hk.key : this.touchCtx && !this.build.on && this.gather.negative() ? '' : undefined, hk?.key2, hk?.text2, hk?.key3, hk?.text3);   // (and a second key with its own words: the bait, fishing.js; a third: a passenger's G)
    if (hk?.all) hint = hk.all;
    // (a phone: what E, X, Y… do at a thing or a person is a row over it to tap, ui/prompts.js; the user, 2026-12-26: «the buttons
    // of the context over the thing, as in GTA VI». In the column, E only where those rows leave it out: seated, riding or
    // rowing (getting off), a catch card, what is near but has no rows on the screen; X only for a catch card or such a thing;
    // use when the hint says what a tap does with what you hold and no row over a thing says it. mobile.js touchContext)
    if (this.touchCtx && p) {
      const R = this.prompts.rows, rowKey = k => R.some(r => r.key === k), hkKey = k => !!hk && (hk.key === k || hk.key2 === k || hk.key3 === k);
      const seated = !!(p.aboard || p.mount || this.vehicles?.seat), card = !!this.fishing.card, hidden = !!near0 && !near;
      const click = !rowKey('mouse:l') && !!hint && (!hk || !hk.key || hkKey('mouse:l')) && !(!this.build.on && this.gather.negative() && hint === this.gather.hint());
      const need = touchNeeds(this, hint, hk, click);
      this.touchCtx(seated || card || hidden || hkKey('E'), card || (hidden && !!near0.alt) || hkKey('X'), need.use, need);
    }
    try { this.wheel?.frame(); } catch (e) { reportFault(e, 'ToolWheel.frame'); }   // (the tool wheel: src/ui/wheel.js)
    try { this.quick?.frame(); } catch (e) { reportFault(e, 'QuickPlaces.frame'); }   // (the places near: src/ui/quickplaces.js)
    try { this.smartHud?.frame(hint); } catch (e) { reportFault(e, 'SmartHud.frame'); }   // (the minimal interface, unless the full one was chosen: src/ui/smarthud.js)
    try { this.policeHud?.frame(); } catch (e) { reportFault(e, 'PoliceHud.frame'); }
    try { this.lawHud?.frame(); } catch (e) { reportFault(e, 'LawHud.frame'); }
    try { this.needsBar?.frame(); } catch (e) { reportFault(e, 'NeedsBar.frame'); }   // (the status bars, both HUDs: src/ui/needsbar.js; after smartHud, which sets their timers)
    if (this.player && this.world) {
      // (places and horses, for smarthud.js, and the neighbours in sight, four times a second. What is on the maps
      // comes from ui/blips.js, which asks for the rest by itself)
      const due = !(Math.abs(this.time - (this.markersAt ?? -1)) < 0.25);
      if (due) { this.markersAt = this.time; this.wholeMap.sync(); this.map.markers = [...this.places.markers(), ...this.horse.marks()]; }
      this.map.world = this.world;   // (dug ground with water is painted as water)
      this.map.game = this;
      if (this.mode === 'map' && due) this.map.people = this.neighbors.people.filter(n => !n.hidden && !n.atHome).map(n => ({ x: n.x, y: n.y, name: n.def.name }));
      this.map.face = this.player.face;   // (their arrow on the big map points where they face)
      if (this.mode === 'map') { const at = this.scene?.kind === 'grid' && this.scene.exitTo || this.player; this.map.drawBig(this.world.gen, this.mapSeen, at.x, at.y, this.time); }   // (in a cave: where its mouth is)
      else if (this.map.relief?.on) this.map.relief.close();   // (left without closing it)
      else if (this.map.globe?.on) this.map.globe.dispose();
      try { this.minimap?.frame(); } catch (e) { reportFault(e, 'Minimap.frame'); }   // (the minimap and the compass strip: src/ui/minimap.js; hidden, it draws nothing)
    }
  }
}

// The name of a system and its hook, for fault reports (e.g. 'Ranch.update')
function faultName(s, hook) { return `${s.constructor?.name || 'sistema'}.${hook}`; }

// Is this point under a roof? On a wall's or a door's tile only the inside counts
// (the side with floor): in front of a shut door one is outside, even if the roof reaches there
function underRoof(scene, x, y, z = 0) {
  const tx = Math.floor(x), ty = Math.floor(y);
  if (scene.storeyAt) scene = scene.storeyAt(x, y, z);   // (up on an upper floor one built: under the roof built up there, if any. world/storey.js)
  if (!scene.roofAt(tx, ty)) return false;
  const c = scene.floorClip?.(tx, ty), u = x - tx - 0.5, v = y - ty - 0.5;
  return !c || (u >= c[0] && u <= c[1] && v >= c[2] && v <= c[3]);
}
