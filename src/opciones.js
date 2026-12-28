// The address switches, in a single place and with a single rule, to compare in the same code what is
// now with what was before (the bench, the hand tests, F3):
//   ?<part>=0       that part, as it was before improving it
//   ?<part>=<other> to look at it (only where it says: ?contacto=ver, ?contacto=rojo)
// The parts: hierba (all the blades at any distance), impostores (the simple trees far away), relieve (without
// saving it in the browser), contacto (without contact shadow), sombras (the whole map every two frames), personas
// (all at full, without sleeping ones nor far detail) and suelo (the one before 2026-11-10). The old names still
// work: ?hierba=sinlod, ?sombras=todas, ?personas=todas, ?suelo=v2. And inventario: ?inventario=casillas (or =0) is
// the slot inventory of before the weight one (carry.js weightMode), a temporary way back. Separately, ?q=low (less
// quality) and ?relieve-max=N (how many relief blocks are saved), which are not going back to what was before.
// Also in the threads: each one reads the address it was created with (terrain.js passes the ground's thread what concerns
// it)
const RAW = (() => { try { return new URLSearchParams(globalThis.location?.search || ''); } catch { return new URLSearchParams(); } })();
// The address as it came (before the options menu adds its own: below), to tell what the address forces from what was chosen
const URL_RAW = new URLSearchParams(RAW);
// optionsplus (Settings › Display, «needs a reload»): the graphics that are read once at start and only came by the address
// (?q=low, ?ao=0, ?contacto=0) are also chosen in the menu, saved with the settings (settings.js detail, bakedAo, contactShadow)
// and put here as if they came in the address, unless it already brings them. Only in a page (not in a thread or the server)
if (RAW.get('optionsplus') !== '0' && RAW.get('opcionesmenu') !== '0' && typeof document !== 'undefined') {
  try {
    const s = JSON.parse(globalThis.localStorage?.getItem('pueblo-brotes:ajustes') || '{}') || {};
    if (s.detail === 'low' && !RAW.has('q')) RAW.set('q', 'low');
    if (s.bakedAo === false && !RAW.has('ao')) RAW.set('ao', '0');
    if (s.contactShadow === false && !RAW.has('contacto')) RAW.set('contacto', '0');
  } catch { /* (the address alone, as before) */ }
}
// (each part, with the value it had before for the same thing)
// Plan D (status bars and diving, docs/planes/gta/PLAN-D-barras-buceo.md), each with ?x=0: sed (thirst stays full, its
// row hidden), cansancio (rest stays 100, no stamina cap), aguante (stamina: unlimited sprint, no row), buceo (no diving
// and no underwater camera; crouch and sink as before), fondo (no seabed decor and no deep bed paint: drawing only) and
// caustica (no caustics, a compile-time define). None of them changes gen or the relief, so peers stay in step
// Plan J (marked route and dynamic music, docs/planes/gta/PLAN-J-ruta-musica.md §7): ruta (?ruta=0: no routes at all, map
// clicks do nothing, no worker, no pin; ?ruta=ver: the big map tints the cells the last search expanded and F3 shows its
// ms and nodes), rutasuelo (?rutasuelo=0: no ground ribbon, the maps and the pin stay) and musica (?musica=0 or
// ?musica=chip: today's music exactly, music.js LegacyMusic chosen at load; ?musica=ver: F3 shows mood, intensity, live
// voices and the last cue). Local only: none changes gen, saves or the network
// Plan E (the body and how you look, docs/planes/gta/PLAN-E-cuerpo-aspecto.md §11), each with ?x=0: cuerpo (no surface
// at all: no dirt, mud, wet, snow or blood, neither gained nor drawn), frio (no temperature effects: body factors 1, no
// chip), crecer (hair and beard growth never applied to the look), desgaste (clothes never gain tear) and comentarios (no
// neighbour remarks). None of them changes gen or the world either
// Plan F (the horse, docs/planes/gta/PLAN-F-caballo.md §8), each with ?x=0: vinculo (no horse stamina: an unlimited
// gallop as before; no spooks, tricks, N key, dirt, horse bar or new bond gains: brushing or a carrot is +1 heart as
// before) and alforjas (no saddlebag lock or guard: last write wins as before; new bags get 9 stacks, B and C never pay
// from them, no kg in the title). Neither changes gen or the save shape (the fields just stay unused). Phase 2 (horseacts.js):
// vinculo=0 also takes away the Bow, the shy of a horse nobody rides, the hooves' dust and the horse's breath
// And ui (not a part: ui/skin.js reads it): ?ui=madera, the wooden interface of before, for one version; ?ui=cristal, the
// glass, whatever Settings › Look says
// And menuart (not a part either: ui/keyart.js): ?menuart=winter, night, rider, summer-night… the picture behind the menus
// And R4-2 (horsecare.js): cuidado (?cuidado=0: no hunger, thirst, shoe wear or soreness: shoes last for ever, horses eat nothing
// at night and the horse's card is not shown). On the host it also stops the overnight care; the fields stay unused
// And R4-3 (horsebreeds.js): razas (?razas=0: every horse is an average Spanish one, in how it goes and how it looks, and Rosa
// sells none; the fields stay as they are)
// And R4-4 (horselead.js): riendas (?riendas=0: no horse is led by the reins nor tied, here; one that was is loose; no bridle nor
// reins are drawn)
// And R4-5 (cart.js): carro (?carro=0: no cart is built nor driven here, nor sat in; a parked one is still a chest of 24 stacks
// and its horse can be unhitched. Local only: the others' carts are still drawn)
// Plan G (tracking and the nature book, docs/planes/gta/PLAN-G-caza.md §10), each with ?x=0: tracks (no prints, blood or
// bent grass, made or drawn; no crouch aid, track tag or E study: local only), wounds (the host runs hits as before:
// heal after 30 s, gone beyond 42 m, no bleed sent, no vital multiplier, and no G-2 drinking spots; a guest's switch does
// nothing) and naturebook
// (no study ray or ring, no Nature tab, no book hooks: Collections as before, a save's `nature` kept untouched). None of
// them changes gen, so peers stay in step
// Plan R5-1 (building that holds, docs/planes/realismo/PLAN-R5-construccion.md), each with ?x=0: soporte (a roof goes on any
// floor or wall, doors go anywhere, a wall under a roof can be taken away, and removing gives everything back with a click,
// as before; swapping stays) and refugio (no rooms: under any roof the same warmth, and the old names). Local only
// And R5-2 (plan and hammer): obra (?obra=0: in survival too, a piece is placed at once and paid then, with no hammer; the plans
// already drawn stay, and can be erased). Local only
// And R5-3 (wear and repair, src/wear.js): deterioro (?deterioro=0: nothing built ages, leaks or lets the air in here, nor is it
// drawn worn; in the game that runs the world, the clock of the wear stops too)
// Plan R3-1 (the wild animals' senses, docs/planes/realismo/PLAN-R3-caza.md): sentidos (?sentidos=0 on the host: they run from
// whoever comes within their fear radius, as before; no heel or point of the dog; nor the ring and the wind mark)
// Plan R3-2 (herds, src/herds.js): manadas (?manadas=0 on the host: single animals at random round each player, as before)
// Plan R3-3 (clean kills, src/quality.js): calidad (?calidad=0: no record is written or read: no stars, nothing to gut, the yields
// and the weights of before; the carcasses that have one keep it untouched)
// Plan R8-2 (the maps, docs/planes/realismo/PLAN-R8-hud-mapa.md): sat (?sat=0: the maps' ground as before, 1 px per tile made
// in the game's own thread; no satellite pictures, nothing built on them)
// Plan R8-5 (the big map in 3D, src/three/map3d.js): mapa3d (?mapa3d=0: the big map is always flat)
// Neighbours upstairs (the second storey's leftover, src/routines.js): vecinosarriba (?vecinosarriba=0: nobody sits in the inn's
// upstairs hall; every tavern-goer stays downstairs, at the six places of before, drawn at ground height as before)
// Plan H1 (the neighbours' routines, docs/planes/gta/PLAN-H-pueblo-vivo.md §2): routines (?routines=0: the hours of before,
// no weekdays, meals, bed, market or chapel gathering). Local: on one's own it only changes where they are drawn; the host's
// world is the same
// Plan R7-1 (sites and names, docs/planes/realismo/PLAN-R7-mundo.md): sitios (?sitios=1 or =0: the places where they were
// before, one roll per chunk, without the ruins; the world's list is neither made nor changed). To compare, playing alone
// Plan R7-3 (variety and hamlets): lugares (?lugares=1 or =0: the sites with the shapes they had before, to compare; the list of a
// world is not looked at with it, so nothing of it is saved)
// Plan R7-2 (looking from above): siluetas (?siluetas=0: no landmarks far off, three/landmarks3d.js). Drawing only
// Plan R2-F (weeds and pests in the garden, src/pests.js): pests (?pests=0: in the game that runs the world, no weeds come up and
// no animals eat; here, none are seen coming to the garden. What there was stays)
// Plan R6.3 (the village talks, docs/planes/realismo/PLAN-R6-gente.md): gossip (?gossip=0: nothing is written in the log of what
// you do, nor told, nor does it make anybody cold; what is saved stays) and chatter (?chatter=0: the neighbours do not talk among
// themselves). Local only. Plan R6.4: rumores (?rumores=0: nobody tells you of places; the circles are not drawn)
// Plan H2 (the players' own businesses, src/business.js): shops (?shops=0: in this game the counters do nothing and their goods and
// customers are not drawn. Whoever runs the world goes on making the sales, so everybody's world is the same)
// Plan R7-4 (roads, src/world/roads.js): caminos (?caminos=0: no roads at all, painted, walked or on the maps, nor their signposts
// and bridges, and nothing of them is saved). To compare: playing together, all must have the same
// Plan R3-4 (seasons, populations and the hunter's code, src/huntcode.js): codigo (?codigo=0: no breach, clean kill or respect is
// counted, Paco offers nothing new and the diary shows nothing of it; what is saved stays) and viento3d (?viento3d=0: the grass
// and the leaves sway as before, without leaning with the wind; drawing only)
// Plan H3 (the law, src/law.js): law (?law=0: this game says nothing of its own crimes and shows no chip of it; the host's record stays
// as it is). And shove (not a part: ?shove=1 tries the shove of the plan, off by default)
// Plan I (table games and jobs, docs/planes/gta/PLAN-I-juntos.md §7): juegos (?juegos=0: the tables do nothing here: no window, no
// games with the neighbours) and misiones (?misiones=0: no jobs offered or shown here). What there is in the world goes on, and whoever runs it
// goes on deciding, so everybody's world is the same
// And I-3 (the wedding, src/missions/wedding.js): boda (?boda=0: no wedding offered here, nor the ring's proposal; a wedding of the world
// goes on, and married players are still a couple)
// Plan R7-6 (the travellers of the roads, src/travellers.js): viajeros (?viajeros=0: nobody walks the roads here and no camp is lit
// for them; their schedule needs nothing of anybody, so the others' games are the same)
// Plan R7-5 (caves and mines, src/world/cavegen.js): cuevas (?cuevas=1 or =0: the caves of before, a blob with ladders down for
// ever, for caves and mines alike, with their old states; nothing is given back while it is on). Local only: caves are never shared
// Plan R3-5 (predators, src/predators.js): depredadores (?depredadores=0 on the host: no wolves or foxes, no howls, kill sites or
// scavengers at night, and the fox of the night news is a roll as before)
// Plan R5-4 (sites, crew and house plans, src/works.js): cuadrilla (?cuadrilla=0: Nilo's reforms are at once as before, he offers no crew,
// upkeep or house plans, and B has no Plans tab nor Copy tool. Whoever runs the world goes on with the sites there are)
// Plan CR (the character creator in depth, docs/planes/PLAN-creador-realista.md): creador (since P6 the new creator, src/ui/creatornew.js,
// and MakeHuman people in the game, src/three/mh/, are everyone's; ?creador=viejo or =0: the creator and the people of before. The
// world server keeps the people of before anyway: folk.js)
// Phase 0 of the expansion (ROADMAP.md, src/physics3d.js): rapier (?rapier=0: the physics engine is never loaded; what would
// drive with it goes without it). Local only: nothing of it is saved or sent
// And brands (src/brands.js): ?brands=0, the invented brand names even on the owner's Mac (src/brands.local.js is not read)
// And vehicles (ROADMAP Phase 1, src/three/vehicle3d.js): ?vehicles=0, no vehicle model is ever fetched or drawn
// And driving them (ROADMAP Phase 1, src/vehicles.js, drive.js): ?vehiculos=0, this game shows, seeds and drives none (the
// world's records stay as they are, and whoever runs the world still keeps them right)
// And enginesound (src/enginesound.js): ?enginesound=0, engine voices make no sound and no nodes; dashboard (src/ui/dashboard.js):
// ?dashboard=0, the driving dashboard is never shown. Local only
// And vault (src/speedvault.js): ?vault=0, a jump over a fence is the plain jump of before, never the speed vault (yours: the others
// see what each one's game plans)
// And climb (src/climb.js): ?climb=0, Space in front of a car, a table, a wall or a low roof is the plain jump of before, and nothing of it is stood on
// Realistic building, part 1 (docs/planes/PLAN-construccion-realista.md §1.1): fases (?fases=0: a piece half built is the
// finished one cut at the height it has got to, all redrawn on each blow, as before; with it, footing and frame first, then
// boards or courses, and a roof covered from the eave). Drawing only: what is sent and saved is the same. And §1.2: gestos
// (?gestos=0: every blow on a site is the hammer's, with its knock and chips, as before). And §1.3: monton (?monton=0: a site
// pile is a chest like any other, and a piece is paid from the backpack and the chests near you, as before). And §1.4: subir
// (?subir=0: a roof is hammered from the ground, as before; ladders and scaffolds are still there to climb). And §1.5:
// cuadrilla2 (?cuadrilla2=0: Nilo's hired hands only stand and hammer, as before; drawing only) and viga (?viga=0: two
// hammering one piece at once count their blows one by one, as before; the host's switch decides). And §2.1: arquitecto
// (?arquitecto=0: no Room tool and no architect's view in build mode, U does nothing)
// And §2.2: pintura (?pintura=0: no Paint tool in build mode, roofs cannot be swapped with B, and walls, doors and shutters are
// drawn with no paint of their own; the paint data in the world, src/paint.js, is kept as it is)
// And §2.3: lots (?lots=0: no plots for sale are chosen, no signs, no map marks, nothing protected: a plot bought is ordinary land
// again; its deed and the world's list, src/lots.js, are kept as they are)
// ROADMAP Phase 3, food that spoils (src/catch.js SPOIL, src/freshness.js): estropear (?estropear=0: only fish and fillets go off,
// as before; bread, milk, meat, fruit and dishes keep for ever, and no place keeps anything cool. Days already written stay)
// Licences (ROADMAP FASE 4 «Licencias», src/licences.js): licencias (?licencias=0: Ramiro sells none and hunting, fishing, a weapon in
// the village, driving and rowing are never an offence, as before; no documents on the character page. A save's licences are kept)
// Gamepad (src/gamepad.js): mando (?mando=0: a controller does nothing, prompts always show the keyboard's keys, as before)
// The mobile phone (src/phone.js, src/ui/phone.js): telefono (?telefono=0: Rosa sells none and the item does nothing; one already
// carried stays in the bag as a dead weight)
// Fast travel by the stagecoach's timetable (ROADMAP «Viaje rápido», src/coach.js): viajerapido (?viajerapido=0: the coach goes when asked, to the hamlets and back only, and no time passes, as before)
export const PARTES = { contorno: null, hierba: 'sinlod', impostores: null, relieve: null, contacto: null, sombras: 'todas', personas: 'todas', suelo: 'v2', inventario: 'casillas',
  sed: null, cansancio: null, aguante: null, buceo: null, fondo: null, caustica: null,
  ruta: null, rutasuelo: null, musica: 'chip',
  cuerpo: null, frio: null, crecer: null, desgaste: null, comentarios: null,
  vinculo: null, alforjas: null, cuidado: null, razas: null, riendas: null, carro: null,
  tracks: null, wounds: null, naturebook: null, heridas: null,
  sentidos: null, manadas: null, calidad: null, routines: null,
  soporte: null, refugio: null, obra: null, deterioro: null, sat: null, mapa3d: null, sitios: '1', siluetas: null, lugares: '1', gossip: null, chatter: null, rumores: null, pests: null, shops: null, caminos: null, viajeros: null, law: null, juegos: null, misiones: null, codigo: null, viento3d: null, cuevas: '1', boda: null, cuadrilla: null, depredadores: null, creador: 'viejo', rapier: null,
  interp: null, pickup: null, boatlock: null, chestlock: null, reconnect: null, drops: null, placeno: null, brands: null, vehicles: null, vehiculos: null, enginesound: null, dashboard: null,
  cloth: null, hair2: null, peoplelight: null, eyes: null, skin: null, idle: null, hero: null, vault: null, climb: null,
  fases: null, gestos: null, monton: null, subir: null, cuadrilla2: null, viga: null, arquitecto: null, pintura: null, lots: null,
  jumps: null, lazo: null, legendtrophy: null, harvestdeco: null, coachtrip: null, tala: null,
  // The cars and the people of the towns (city phase 3): trafico (?trafico=0: no cars driving nor parked; src/traffic.js), peatones
  // (?peatones=0: nobody on the pavements; src/passers.js)
  trafico: null, peatones: null,
  romper: null, tuberias: null, planta2: null,
  // ROADMAP Phase 2: arcoiris (?arcoiris=0: no rainbow after the rain; three/rainbow3d.js). Drawing only
  arcoiris: null,
  // Saving by changed chunks: chunksave (?chunksave=0: each save on this computer seals and writes the whole game, as before; a game
  // saved last with it on opens the same; src/chunksave.js)
  chunksave: null,
  casas: null, sonidosanimales: null, reaccionvehiculos: null, sonidosmonstruos: null,
  // ROADMAP FASE 3 Medicina: medicinas (?medicinas=0: no painkillers nor antibiotics at Rosa's; the pain, the limp and infections as before; src/medicine.js)
  small3: null, pasosajenos: null, fasesluna: null, charcos: null, faros: null, duraciondia: null, masclima: null, reventa: null, vecinosarriba: null, estropear: null, recompra: null, comprasentido: null, saturar: null, enfermar: null, ropasucia: null, cuchillos: null, licencias: null, recompensaregion: null, cuero: null, forcejeo: null, jornal: null, medicinas: null, remedios: null, medico: null, zonas: null, fauna2: null, gasolinera: null, desgaste: null, guardarsuelo: null, caballovivo: null, averias: null, aves2: null, reptiles: null, armas: null, cazarrecompensas: null, marina: null, oficios: null, radio: null, opcionesmenu: null, tiendaropa: null, masbarcos: null, aldeasvivas: null, puertas: null, mando: null, telefono: null, bloom: null, casasaldea: null, herramientagastada: null, mapapapel: null, soltarfisica: null, rutinas: null, garaje: null, historia: null, reflejos: null, ao: null, gradacion: null, alquiler: null, tale4: null, panaderia: null, viajerapido: null, alquilarnpc: null, comercioaldeas: null, optionsplus: null, prestamos: null };
// The main story, chapters 1 «The empty house», 2 «The lantern on the cliff» and 3 «The race to Benassal» (ROADMAP «Historia principal seria», src/mainstory.js): historia (?historia=0: no chapter starts, is offered in a talk, marked or shown in the journal, as before; one in a save is kept)
// Renting (ROADMAP «Mercado inmobiliario › Pisos», src/rent.js, src/world/flat.js): alquiler (?alquiler=0: the inn's room only for a night, Bruno's house with no flat upstairs and no rent on the phone's clock, as before; a save's rents stay in it, untouched, while it is off)
// Letting a house to an NPC (ROADMAP «Alquilar a NPC», src/rentout.js): alquilarnpc (?alquilarnpc=0: your hamlet house's board only sells it back, nobody asks to rent it, no tenant, no rent and nothing locked, as before; a save's leases are kept)
// The main story, chapter 4 «Home» and Tomás seen (src/mainstory.js): tale4 (?tale4=0: no chapter 4 starts and Tomás is never drawn nor talked to, as before; a step4 in a save is kept)
// The main story, chapter 1 «The empty house» (ROADMAP «Historia principal seria», src/mainstory.js): historia (?historia=0: no chapter starts, is offered in a talk, marked or shown in the journal, as before; one in a save is kept)
// A paper map as an item (ROADMAP «Mapa de papel como objeto», src/papermap.js): mapapapel (?mapapapel=0: none made at the bench nor sold by Nilo, and the item does nothing; one already carried stays in the bag)
// Dropped things with physics (ROADMAP «Objetos con físicas reales», src/dropphysics.js): soltarfisica (?soltarfisica=0: what is dropped bounces on the spot and floats spinning over the ground, as before)
// Folk remedies from plants (ROADMAP FASE 3 Medicina, src/nutrition.js herbal, src/wounds.js poultice): remedios (?remedios=0: no chamomile, mint or willow bark
// gathered, no infusions or honey poultice made, sold or taken to any effect, and no neighbour talks of them, as before). Local, per player
// Knives (ROADMAP FASE 4 «Combate y ley», src/knives.js): cuchillos (?cuchillos=0: no knife at the anvil nor at Bruno's; a knife from a save is a weapon as the sword, no faster stab, shorter reach, quicker gutting or one-cut fibre). Local only
// A shop pays less for a lot of the same (ROADMAP FASE 3 «Economía realista», src/glut.js): saturar (?saturar=0: every shop pays its full
// price for any amount, as before; nothing sold is written down)
// Illness from raw food and dirty water (ROADMAP FASE 3 «Supervivencia realista», src/nutrition.js rawRisk, src/needs.js foulAt): enfermar (?enfermar=0: raw meat a flat 35 % and eggs safe, as before; still water from a swamp, pond or lake never makes you ill, canteens carry no foul water and nothing is boiled at a fire; soups and potions do not ease a sickness). Local, per player
// Clothes get dirty and are washed (ROADMAP FASE 3 Durabilidad, src/laundry.js, three/grime.js uCloth): ropasucia (?ropasucia=0: worn clothes never get dirty, none drawn, sent, smelt or washed, as before; a soil already on a piece is kept as it is)
// Each shop buys what makes sense (ROADMAP FASE 3 «Economía realista», src/bizrules.js shopBuys): comprasentido (?comprasentido=0: every neighbour's shop buys everything from you, as before). Local only
// More weather (ROADMAP FASE 2 «Más tipos de clima», src/moreweather.js, time.js): masclima (?masclima=0: no hail or sleet, no weather by region or biome and no afternoon change: one weather a day for everybody, as before)
// No resale for profit (ROADMAP FASE 3 «Economía realista», src/economy.js resaleCap): reventa (?reventa=0: what Rosa, the shops, your
// business's customers and the trades give for a thing is as before, even above what a stall sells it for, and the old stall prices)
// Mud and puddles (ROADMAP FASE 2, src/puddles.js, three/puddles3d.js): charcos (?charcos=0: no soil wetness lasting after the rain, no puddles drawn or felt, no splashes; vehicles lose grip only while it rains and horses are not slowed by wet ground, as before)
// Night headlamps (ROADMAP FASE 2 «Faros de noche», src/carlights.js and src/three/carlights3d.js): faros (?faros=0: the headlamps only by hand with L, as before; one borrowed light at most and no stagecoach lamps lit)
// The others' footsteps (ROADMAP FASE 2, src/othersteps.js): pasosajenos (?pasosajenos=0: the neighbours, children, travellers and other players walking near you are not heard, as before). Sound only, local
// Day length by season and latitude (ROADMAP FASE 2, src/time.js sunTimes): duraciondia (?duraciondia=0: the old fixed day, sunrise at 6:00 and nightfall at 20:00 everywhere and all year, and no sunrise/sunset in the pause)
// The moon's phases (ROADMAP FASE 2, src/time.js moonPhase): fasesluna (?fasesluna=0: a full moon every night with the same moonlight, as before, and no phase on the clock). Drawing only
// The farm's and the wild's voices (ROADMAP FASE 2, src/animalcalls.js): sonidosanimales (?sonidosanimales=0: no cow, sheep, goat, pig, hen, duck, swan, fox or rabbit is heard, as before). Sound only, local
// The night's creatures heard (ROADMAP FASE 2, src/monstersounds.js): sonidosmonstruos (?sonidosmonstruos=0: no skeleton's bones, zombie's moan or bat's wings and squeaks are heard, walking, struck or killed, as before). Sound only, local
// NPC routines, react to vehicles (ROADMAP Phase 2, src/carreact.js): reaccionvehiculos (?reaccionvehiculos=0: neighbours and children
// neither step aside from a moving vehicle (a drawn offset only, their routine untouched) nor look at it, nor call out at fast ones). Local only
// Houses for sale as a second home (PENDIENTES.md #19, src/lothouses.js): casas (?casas=0: no cottage is laid on the plots for
// sale here, nor where you wake chosen; a house already laid is sold as a plot is, and stays protected as the village's until it
// is. Its record, l.h, and save.homes are kept as they are)
// And recompra (src/lothouses.js offerSell, lots.js askSell): ?recompra=0: a guest is never offered Nilo's buying a house back, and
// whoever decides refuses a guest's request for it (save.lotsSell is kept as it is)
// Realistic building, part 3 (docs/planes/PLAN-construccion-realista.md §3.1): romper (?romper=0: no vehicle breaks a wooden
// fence, no sledgehammer in the workbench's list and none knocks anything down; a fence already broken is drawn and walked as whole
// again, and rubble left lies unseen with its materials in the chunk; src/wreck.js)
// Realistic building, part 3, §3.2: tuberias (?tuberias=0: no pipe in the palette and no running water: every sink, basin and tub
// as before, with no tap hint; the pipes already laid stay drawn and are taken down as ever; src/pipes.js). Local only
// The second storey, done (PLAN-construccion-realista §3.3): planta2 (?planta2=0: no blueprints upstairs, what is built up there
// is placed at once as before; it does not wear; no floor plan on the minimap; doorways upstairs have no railing on their open
// side). What is saved (up_plan, up_aged) is kept as it is
// And jumps (PENDIENTES.md #7, src/jumps.js): ?jumps=0, no stunt jumps here: none searched, marked, launched or listed on the board
// (the records in the save's races stay as they are). Local only
// The lasso (PENDIENTES.md #11, src/lasso.js): lazo (?lazo=0: thrown at wild horses only and rolled at once, nothing seen
// flying, as before; no cow, sheep, goat or pig is caught, led or tied with it)
// legendtrophy: the legends' own coat and their trophies, legendtrophy.js; =0, as before
// ?harvestdeco=0: no harvest dressing round the plaza on the festival nor its pumpkin contest; harvestdeco.js, three/harvest3d.js
// The trees that fall when felled, their notch and their stump (src/felling.js): tala (?tala=0: they vanish at the last blow, as before)
// The stagecoach seen (PENDIENTES.md #20, src/coach.js): coachtrip (?coachtrip=0: no coach at its stops, none to take with E, and a
// ticket is the jump in the dark of before; prices and destinations the same). Local only: nothing of it is saved or sent

// Phase 0 of the expansion (ROADMAP.md, the network): interp (?interp=0: the other players drawn as before, a lerp towards their
// last message, in place of the timed buffer of src/interp.js). Drawing only: what is sent is the same, plus a ts old games ignore.
// pickup (?pickup=0: taking from the ground is not asked of whoever runs the world, live.js grab: optimistic, as before; as the
// host, it then does not say it arbitrates, so its guests take as before too) and boatlock (?boatlock=0: two players may untie the
// same moored boat, crew.js boatsLost, as before) and chestlock (?chestlock=0: a chest of the world has no lock and its echo is
// applied: last write wins, as before; src/chestlock.js) and reconnect (?reconnect=0: a guest whose connection is cut goes out to the
// menu at once, as before, without the 20 s to come back: live.js cutOff). Phase 0, the saving: drops (?drops=0: what lies on the
// ground of the world is not saved nor brought back after a restart, as before; gather.js dropsToSave)
// and placeno (?placeno=0: a guest that took away something placed that was gone already, or not let go, keeps what it gave, as
// before; live.js tookFirst)
// Plan «personajes realistas» (docs/planes/PLAN-personajes-realistas.md), tanda 2: cloth (?cloth=0: the people's clothes as
// before: triangles turned over by the fitting lit from inside, no sheen, the dyes as chosen, unworn; src/three/mh/cloth.js).
// Drawing only
// And tanda 3: hair2 (?hair2=0: the people's hair as before: the cut cards cut, with grain at their edges, and the game's soft
// pass; each card lit its own way; no hair's shade on the skin; the fur's hairs dots with the skin's sheen; the middle level's
// hair a plain colour; src/three/mh/hair.js). Drawing only
// The people plan (docs/planes/PLAN-personajes-realistas.md), batch 4: eyes (?eyes=0: the eyes, the mouth and the gaze of
// the MakeHuman people as before: no glint, lid shadow or wet lid edge, the eyes never turn, the old blink, the teeth always
// drawn and with nothing behind them; three/mh/eyes.js). Drawing only
// The people plan, batch 8: idle (?idle=0: the people stand as before: the hands open, no rest poses or sway, no smile or
// brows on a greeting; three/idle.js). Drawing only
// And contorno (?contorno=0: the yellow outline round what is aimed at, three/outline.js, in place of the white dot, ui/aimdot.js)
// The people plan (docs/planes/PLAN-personajes-realistas.md), batch 1: peoplelight (?peoplelight=0: the people lit as before:
// no baked occlusion, no sky of their own, no shade under roofs and trees, nothing under the feet; three/peoplelight.js).
// Drawing only
// And batch 5: skin (?skin=0: the people's skin as before: one colour all over, the light through the ears shadowed, the
// shade gone ash by the world's curve, no relief in the game; three/skinlook.js). Drawing only
// And batch 6: hero (?hero=0: the 6 nearest people under 8 m drawn whole and alike, and the middle level's skin as before;
// three/mh/tiers.js, which Settings › Display › Character quality sets). Drawing only
// ROADMAP FASE 4: recompensaregion (?recompensaregion=0: one bounty a player for the whole world, as before; with it, each part by where
// the crime was, the village or a hamlet: Ramiro and the posters only by the village's, a hamlet's paid to its trader; law.js)
// ROADMAP FASE 3: jornal (?jornal=0: Rosa offers no deliveries and Lía no fishing day, as before; missions/parcel.js, missions/fishday.js)
// ROADMAP FASE 5: cuero (?cuero=0: no leather quiver, belt pouch or leather bag: not made nor sold, and those had do nothing; carry.js)
// ROADMAP FASE 5: forcejeo (?forcejeo=0: a hooked fish fights by itself and the line holds or breaks by its weight, as before;
// with it, the player reels (held click, Space or the touch use button) against its runs, with a tension bar: fishing.js)
// The village doctor (ROADMAP FASE 3 Medicina, src/medic.js): medico (?medico=0: Octavio only operates and treats wounds, as before:
// no check-up, stomach or chill treated, no pharmacy counter; the medicines themselves are medicinas', medicine.js)
// Blows by body zone (ROADMAP FASE 4, src/bodyzones.js): zonas (?zonas=0: a fist blow is just its points and a bruise on the head or
// torso, as before: no daze, limp, weaker arm, nor broken limbs from blows and falls)
// Small fauna that hops and flies (ROADMAP FASE 5, src/fauna2.js, three/fauna3d.js): fauna2 (?fauna2=0: no wild rabbits in the fields nor gulls on the coast, none drawn, heard or hunted, as before). Local only
// Crabs, snakes and scorpions (ROADMAP FASE 5, src/reptiles.js, three/reptiles3d.js, on fauna2): reptiles (?reptiles=0: no crabs on the shore, snakes or
// scorpions, none drawn, caught, heard, nor biting or stinging, as before). Local only
// Petrol stations (ROADMAP FASE 6 «Gasolineras», src/fuelpump.js, three/pump3d.js fuelStation): gasolinera (?gasolinera=0: no station
// with a canopy to build, the village's pump bare as before, and no daily sales to the neighbours at one's own pumps). Local, per player
// ROADMAP FASE 3: desgaste (?desgaste=0: a tool or weapon loses one use a blow whatever it hits, and nothing breaks in a fall, as before;
// with it, wear by material and gold soft, and eggs, jars and bottles may break in a hard fall: toolwear.js)
// ROADMAP FASE 3: guardarsuelo (?guardarsuelo=0: what is dropped is saved for 48 h, 400 in all, and what you drop on dying
// goes after 5 min, as before; with it, many days, piles per area, food still going off and rotting away: groundsave.js)
// ROADMAP FASE 5: caballovivo (?caballovivo=0: horses as before: no breathing at rest, fixed ears, no shying at loud noises or
// fast cars, and a child rider can be thrown like anybody; horselife.js)
// Firearms and the gun counter (ROADMAP FASE 4 «Armas de fuego», «Armería», src/firearms.js): armas (?armas=0: no hunting rifle, shotgun or
// ammunition sold, no gun counter built, a gun from a save does nothing in the hand, no 'gunfire' crime). Local, per player
// ROADMAP FASE 6: averias (?averias=0: a vehicle has only its one damage and dents, mended with the hammer, as before; with it, the
// engine, tyres and lamps break and wear apart, and a mechanic's workshop to mend them: carparts.js, workshop.js)
// ROADMAP FASE 5 «10 animals»: aves2 (?aves2=0: no golden eagles soaring over the mountains and pines nor parrot flocks in warm
// woods, no herons in the shallows nor vulture kettles over the rocks and the desert, none drawn or heard, as before;
// src/aves2.js, three/aves3d.js). Local only
// ROADMAP FASE 4: cazarrecompensas (?cazarrecompensas=0: no bounty hunters after a wanted player, no outlaws offered at Ramiro's; src/bounty.js)
// Red squirrels, mallards, white storks and hedgehogs (src/small3.js, on fauna2): small3 (?small3=0: none of them). Local only
// ROADMAP FASE 5 «10 animals»: marina (?marina=0: no fish schools under the water, dolphins at sea nor monkeys in warm woods,
// none drawn or heard, and no monkey snatching food from the hand, as before; src/sealife.js, three/sealife3d.js). Local only
// ROADMAP FASE 2 «Trabajar»: oficios (?oficios=0: neighbours and hamlet folk stand at their posts with empty hands, as before;
// with it, near the player they hammer at the anvil, arrange goods, cast or mend, paint, polish a mug, hoe: three/trades3d.js)
// ROADMAP FASE 6 «Radio en vehículos»: radio (?radio=0: the car radio's four music stations only and it stays on when you get out, as
// before; with it, a fifth talk station with chimes, time and weather, off when the last one gets out, and a touch button: radiotalk.js)
// ROADMAP FASE 6 «Menú de opciones»: opcionesmenu (?opcionesmenu=0: the settings as before: no graphics preset, view distance, frame cap,
// look sensitivity, invert Y nor voices & ambience volume; those rows hidden and their values unused: settings.js, ui/settings.js)
// ROADMAP FASE 6 «Tiendas de ropa»: tiendaropa (?tiendaropa=0: no clothes counter built nor opened, no fitting at any shop, as before;
// with it, a buildable clothes counter whose assistant sells the season's clothes from 9 to 20, tried on first: clothesshop.js)
// ROADMAP FASE 6 «Más barcos»: masbarcos (?masbarcos=0: only the rowing boat, as before; with it, a sailing dinghy that goes with the wind
// and a fishing motorboat with an outboard that burns fuel, both built at the workbench: boats.js, three/boats3d.js)
// ROADMAP FASE 6 «Dar vida a otros pueblos»: aldeasvivas (?aldeasvivas=0: hamlet prices, folk's day and talk as before; with it, each
// hamlet sells its own goods cheaper and pays more for what it lacks, a weekly market, meals at the door and news: hamletlife.js)
// ROADMAP FASE 2 «Revisar todas las puertas e interior del barco varado»: puertas (?puertas=0: the wrecks only rowing boats, as
// before; with it, the big wreck walked into through its breach, lit, with cargo and the chest inside: three/places3d.js wreckHull)
// Graphics: bloom (?bloom=0: no glow round lamps, lit windows, fire or the sun on the water, no Bloom row, the presets as before;
// with it, a small quarter-resolution glow pass after the frame, off on Low, soft on Medium, full on High: three/bloom.js)
// ROADMAP «Mercado inmobiliario › Casas en otros pueblos»: casasaldea (?casasaldea=0: no house for sale in the hamlets, no board, no
// offer from their folk, nothing of theirs protected or waking there, as before; with it, one each, bought and sold: hamlethouses.js)
// ROADMAP «Durabilidad › Herramientas»: herramientagastada (?herramientagastada=0: a tool works and looks the same to its last use, no wear word, as before; src/worntool.js)
// ROADMAP «Rutinas de NPC complejas»: rutinas (?rutinas=0: the neighbours' days as before; with it, hobbies, seasonal work, friends'
// visits and meets at the tavern, the square after Sunday's chapel, and what they did in their chatter: rhythms.js)
// ROADMAP «Mercado inmobiliario › Garaje»: garaje (?garaje=0: no home garage built, and one from a save stands with its door as it was; src/garage.js)
// ROADMAP «Reflejos»: reflejos (?reflejos=0, or ?q=low: only the fixed grey sky in glass and metal and the painted sky on the water, as before; with it, a small cube of what is near, three/reflect3d.js)
// Graphics: ao (?ao=0: no baked ambient occlusion, as before; with it, the feet of walls and furniture, eaves, undersides and what has
// something close over it are a little darker, worked out once per chunk into its vertices: three/ao3d.js)
// ROADMAP «Materiales realistas»: materiales, OFF by default until it costs less (as ?materiales=0: each material shows its photo as it comes, its rows
// repeating, and the grain of wood always level, as before; with ?materiales=1, rows moved about, patches, dirt at the foot, worn edges, wetness with rain and, on High, relief: three/surface3d.js)
// ROADMAP «Corrección de color», «Niveles de calidad»: gradacion (?gradacion=0: the tone curve alone and the presets as before; with it, a colour grade by hour and weather in three/look.js, and grass density and shadow reach per preset: settings.js)
// The village bakery (src/bakery.js): panaderia (?panaderia=0: no bakery, no baker, no bread oven to build, as before)
// ROADMAP FASE 6 «Comercio entre ellos»: comercioaldeas (?comercioaldeas=0: hamlet prices are hamletlife.js's fixed factors, as before; with it, each hamlet's stock moves with a daily trader to and from the village and its prices follow it: src/hamlettrade.js)
// Options menu leftovers (ROADMAP FASE 6 «Menú de opciones»): optionsplus (?optionsplus=0: as before: the voices & ambience volume
// still carries the ambience, no ambience nor interface volume, and detail, baked shading and contact shadows only by the address;
// with it, ambience and interface buses of their own in audio.js and those three in Settings › Display, applied on reload)
// Whether the address itself brings it (not the options menu: see URL_RAW)
export const enUrl = k => URL_RAW.has(k);
// The value as it is (or null)
export const opcion = k => RAW.get(k);
// Is this part as before?
export const apagada = parte => { const v = RAW.get(parte); return v !== null && (v === '0' || v === PARTES[parte]); };
// Plan CR P6: the new creator and its people (?creador=viejo: those of before)
export const CREADOR_NUEVO = !apagada('creador');
// The ones that are as before (for F3 and the bench)
export const apagadas = () => Object.keys(PARTES).filter(apagada);
// What must be passed to a thread so it sees the same: '&part=0' for each of those that concern it
export const paraHilo = partes => partes.filter(apagada).map(p => `&${p}=0`).join('');
