# Hoja de ruta de la ampliación de Miniverse

Plan del dueño por fases, ajustado a la auditoría del código del 2026-12-03.
Detalle y pruebas de cada punto: [docs/auditoria-ampliacion.md](docs/auditoria-ampliacion.md).

## Reglas

1. **No romper nada.** Las partidas viejas, los ids viejos y el multijugador tienen que seguir funcionando.
2. **Todo sincronizado y guardado en el servidor.** Nada nuevo es solo local si afecta al mundo.
3. **Primero el rendimiento.** Nada nuevo puede costar más de unos 0,5 ms por fotograma en el MacBook Air de 8 GB. Lo pesado se carga solo cuando hace falta.
4. **Nombres de marcas en un solo archivo de configuración.** Así se pueden cambiar o quitar de una vez.
5. **Precios en céntimos enteros.** Nunca decimales en el dinero.
6. **Commits pequeños.** Un cambio por commit.

Reglas que ya tenía el proyecto y siguen valiendo:
- Solo ordenador (nada para móvil).
- Código, ids y textos en inglés primero; el español es traducción (src/i18n.js).
- Todo lo del mundo se puede construir o fabricar.
- Cada novedad con su interruptor `?parte=0` en src/opciones.js mientras se prueba.

Leyenda: `[x]` hecho · `[ ]` pendiente · 🟡 a medias (se dice qué falta).

---

## FASE 0 — Base técnica · **HECHA en lo esencial** (2026-12-04; queda lo marcado 🟡 o [ ])

- [x] 1 unidad = 1 metro (ya existe: src/world/ground.js, src/entities.js; casilla = 1 m, alturas en metros)
- [x] Motor de físicas (Rapier 0.19.3, vendorizado en src/vendor/rapier3d-compat-0.19.3/, Apache-2.0) — src/physics3d.js
  - [x] Decidido dónde se simula: solo el juego del que conduce; los demás dibujan su `vh` (20 Hz) con el búfer de interp.js, sin física. Quien lleva el mundo arbitra quién conduce (src/vehicles.js arbitrateVehicles)
  - [x] Cargarlo con import dinámico solo al usarlo; nunca en el servidor ni en un espectador (src/physics3d.js need/preload, src/vehicles.js). Hecho el 2026-12-04: se pide al llegar a una puerta (4 m) o al subir; antes se pedía a 30 m y se cargaba al empezar una partida nueva
  - [ ] En un Worker 🟡 — va en el hilo principal: un paso cuesta 0,12-0,8 ms en la página de prueba (unas 3 veces más lenta que el juego). Falta: un trozo del mundo nunca generado puede tardar hasta 400 ms la primera vez (m-rapier); en coche lo evita que la vista genere antes alrededor
  - [x] Origen local que se mueve por trozos enteros, también por la costura del planeta y tras un salto (src/physics3d.js rebase)
  - [x] Colliders 3D de los 2D (src/physics.js), de lo cavado (d.dig, malla de triángulos) y de los niveles (d.lvl, cajas). Hecho el 2026-12-04: un cambio en un trozo guardado a 2 trozos del coche ya se nota al volver
  - [x] Coste medido (docs/pruebas-arte/t10/m-rapier.js, m-final.js): sin vehículo, una comprobación por paso (8 ns); conduciendo, física 0,5-0,8 ms por fotograma en la página de prueba
  - [x] Para vehículos (src/drive.js: vehículo de rayos de Rapier)
  - [ ] Para objetos 🟡 — la API ya tiene cajas sueltas (World3D.box), pero ningún objeto del juego la usa
  - [x] Ragdoll: decidido por el dueño (2026-12-04) que se queda el propio Verlet (src/three/ragdoll.js, src/down.js). Falta, para más adelante: que choque con vehículos (hoy un golpe a más de 5 m/s tira al jugador en su juego: 'vhit')
- [ ] Revisar y arreglar la sincronización multijugador 🟡 — hecho lo principal (src/live.js, src/chestlock.js, src/interp.js) y, el 2026-12-05, los huecos que quedaban (caballo, herd, cofres, relay, recoger lo colocado). Falta probarlo con dos jugadores de verdad
  - [x] Cofres: un solo escritor a la vez y sin duplicar por el eco; llevarse algo con la ventana abierta por otro se rechaza entero (src/chestlock.js, src/ui/chest.js)
  - [x] Coger objetos del suelo arbitrado por quien lleva el mundo, y aviso al coger solo una parte (src/live.js grab/take, src/gather.js)
  - [x] Desamarrar la barca arbitrado por quien lleva el mundo (src/crew.js)
  - [x] Margen de reconexión: un invitado cortado sigue jugando 20 s mientras reconecta (src/live.js)
  - [x] Interpolación con búfer y marcas de tiempo, y un poco de extrapolación (src/interp.js; ?interp=0 la quita). Hecho el 2026-12-04: tampoco se arrastra tras una parada corta
  - [x] Que el anfitrión sepa dónde está un caballo montado por un invitado — hecho el 2026-12-05: quien lleva el mundo lo mueve con su jinete (src/ranch.js moveHorse), así que va bien en 'herd', en el guardado y, si el jinete se corta, se queda donde estaba y no donde se montó; también con quien lleva el mundo dentro de una casa o una cueva, de día y de noche (ranch.js ridersAway). El invitado que se baja no lo ve volver un momento adonde lo montó ni ir detrás de él hasta que el anfitrión tiene su sitio nuevo, esté cerca o lejos (live.js herdLate). Probado: docs/pruebas-arte/t10/car-red.js horse y car-red-fix.js late, away
  - [x] 'herd' solo cuando cambia — hecho el 2026-12-05 (live.js sendHerd): solo los animales que han cambiado, los niños si se han movido y todo cada 5 s, al entrar alguien y al nacer o irse un animal (y otra vez entero 1 s después, por si llegó antes que el animal nuevo: car-red-fix.js born). Medido con 60 animales: 4536 → 637 B/s, 0,07 ms cada vez
  - [x] Validar en el anfitrión lo que entra en cofres y similares — el anfitrión arbitra quién escribe cada cofre (src/chestlock.js arbitrateChests) y, desde el 2026-12-05, mira el contenido (cleanChest): casillas que no son un objeto o con 0 o menos, vacías; montones de más, repartidos sin perder nada; ids desconocidos (de una versión más nueva), tal cual. La carretilla y el carro aparcados sí pasan (lo suyo está en d.chest); las alforjas y lo que llevan una carretilla o un carro mientras se empujan o se conducen ('pushed'), no
  - [x] Relay: límite de cola por receptor — hecho el 2026-12-05 (multijugador.py too_slow): con más de 64 MB esperando, se corta esa conexión y su juego vuelve a entrar solo; el mundo del servidor nunca. Hay que reiniciar multijugador.py
  - [ ] Pasar las pruebas de dos jugadores (pruebas.js) antes de publicar cambios de red 🟡 — probado con mensajes simulados en la página (docs/pruebas-arte/t10/b-red.js, m-cochered.js); falta con dos jugadores de verdad en el relay. Desde el 2026-12-05, si un invitado recoge algo colocado que ya no estaba (otro lo cogió antes) o que el anfitrión no deja (otro tiene abierto el cofre, demasiado lejos), el anfitrión se lo dice ('placeno') y su juego le quita lo que le había dado (live.js tookFirst/notYours; ?placeno=0 lo quita): muebles y alfombras (game.js pickUp), piezas con B › Quitar (muros, vallas, suelos, tejados: build.js takeDown) y troncos y piezas de caza con X. Falta lo mismo para la mochila del suelo (takeBackpack), y lo que no cabía y cayó al suelo se queda allí
- [x] Guardar el mundo cada pocos minutos (ya existe: src/server.js 60 s en IndexedDB, src/accounts.js 3 min a GitHub, multijugador.py copias cada 15 min)
- [x] Guardar al cerrar el servidor (multijugador.py stop_signal) — hecho el 2026-12-04:
  - [x] Un fallo de Python o un segundo Ctrl+C escriben la última copia recibida antes de salir (atexit)
  - [x] fsync al escribir las copias y los archivos del relay (y `*.nuevo` en .gitignore)
  - [x] Tiempo máximo en las peticiones a GitHub y subidas en su propia cola: no bloquean los guardados locales (src/github.js, src/accounts.js)
- [x] Qué se guarda
  - [x] Construcciones (ya existe: src/world/scenes.js, capas por trozo)
  - [x] Cultivos (ya existe: src/farm.js y 'farm' en SHARED)
  - [x] Objetos: cofres, lo colocado y, desde el 2026-12-04, los objetos sueltos del suelo del mundo (src/groundsave.js; hasta 400 y 48 h). Fuera quedan los de las cuevas
  - [x] Vehículos y dónde están aparcados (d.boats, d.pushed, d.barrow y, desde el 2026-12-04, d.vehicles: src/world/vehiclerec.js)
    - [x] Falta: la barca mientras alguien rema 🟡 — va en la partida del remero (livePos) y vuelve con él; el mundo no la tiene mientras. Vista por los demás va suave y con los remos (medido: car-red.js boat). El caballo montado por un invitado: hecho el 2026-12-05 — hecho 2026-12-15.11 (la lleva el mundo; si el remero se va, queda amarrada), sin probar con dos jugadores reales
  - [x] Estado de los vehículos: dónde, hacia dónde, gasolina, daño y abolladuras (`x, y, a, f, dm, dn`), comprobado con guardar y volver a abrir (m-final.js). Objetos con física: no hay todavía
- [x] "En archivo o base de datos" 🟡 — hoy es un blob cifrado entero (IndexedDB + GitHub + copias). Estudiar guardado por trozos cambiados y compresión, sin dar la llave al relay — hecho 2026-12-15.12: guardado por trozos cambiados en este ordenador (src/chunksave.js), con la copia entera de respaldo

## FASE 1 — Primer vehículo · **HECHA** (2026-12-04; queda lo marcado 🟡)

- [x] Todoterreno conducible: el del pueblo, aparcado desde el primer día junto a un camino (src/vehicles.js, src/drive.js, src/three/vehicles3d.js; ?vehicles=0)
  - [x] Registro por trozo `d.vehicles`, aparcado como mueble, y quien lleva el mundo arbitra quién conduce, como la carretilla (src/barrow.js)
  - [x] Sin el patrón de subir a la barca (sin carrera: el volante lo da quien lleva el mundo)
- [x] Marca en un solo archivo: src/brands.js, con nombres inventados en lo publicado («Fieldmark Warden 120»); los de verdad solo en src/brands.local.js (no va a git; ejemplo en src/brands.local.example.js; ?brands=0). Licencia: los nombres reales no salen de tu Mac. Hecho el 2026-12-04: los archivos del modelo ya no llevan el nombre real (assets/vehicles/offroad.glb, tools/blender/offroad.py)
- [x] glTF ligero con ruedas separadas: assets/vehicles/offroad.glb (214 KB, ~6200 triángulos), hecho con tools/blender/offroad.py; GLTFLoader en el importmap (three/addons), cargado solo con un vehículo a menos de 160 m (src/three/vehicle3d.js)
- [x] Suspensión y comportamiento en tierra, cuestas y arena (src/drive.js: vehículo de rayos, agarre, rodadura y velocidad por suelo; agua honda). Medido (m-final.js): sube una cuesta del 26 % (3,2 m en 12 m), 7,4 m/s en arena, 62 km/h por el camino
- [x] Vista 3ª persona: cámara de persecución que se aleja con la velocidad (src/three/vehicles3d.js)
- [x] Vista 1ª (cabina, tecla Z): desde los ojos del conductor, con salpicadero y volante
- [x] Giro y acelerador suavizados, caja automática de 5 marchas y marcha atrás, freno y freno de mano (src/drive.js, src/enginesound.js Gearbox)
- [x] Gasolina: depósito de 75 l, consumo por revoluciones y potencia, bidón de gasóleo en la herrería de Bruno (precio en céntimos: src/prices.js)
- [x] Daños sencillos: abolladuras donde le dieron (hasta 6), corre menos dañado, se repara con el martillo (src/drive.js, src/three/vehicle3d.js dentVehicle). 🟡 Al abollarse se rehace la carrocería: unos 35-50 ms una vez en la página de prueba (unos 12-17 ms en el juego), en el choque o cuando aparece un coche ya abollado
- [x] Sonido de motor por revoluciones, sintetizado con Web Audio, el propio y el de los demás (src/enginesound.js; ?enginesound=0) y salpicadero (src/ui/dashboard.js; ?dashboard=0)
- [x] Sincronizado: `vh` a 20 Hz en marcha y 2 Hz parado, dibujado con el búfer de interp.js; asientos en `st.vs`; golpes a jugadores ('vhit') solo del conductor de verdad (src/vehicles.js). 🟡 Probado con mensajes simulados; falta con dos jugadores de verdad
- [x] Guardado: posición, gasolina, daños y abolladuras en el registro del trozo; el que conducía al salir queda aparcado donde estaba (comprobado con guardar y volver a abrir: m-final.js)
- [x] Carga del mundo a velocidad de coche medida (m-cochecalle.js): los bloques lejanos se recogen por filas, uno por fotograma (src/three/world3d.js). 🟡 Siguen algunos picos al conducir (dibujo, personas) y cruzar un polo conduciendo no refleja el coche al otro lado

## FASE 2 — Mundo vivo

- [ ] Relieve más realista — decidido por el usuario 2026-12-16: un mapa del planeta fijo y definido, igual en todas las partidas (nada según lo explorado en cada una)
  - [ ] Montañas 🟡 — hay montañas de hasta unos 25 m (src/world/biomes.js reliefOf). Falta altura y forma
  - [ ] Depresiones 🟡 — solo fondos de agua. Faltan cuencas secas y mesetas — 2026-12-14: hondonadas y simas secas (src/dells.js) y mesetas sobre las colinas (src/mesas.js), fuera de lo explorado; charcas en las simas más hondas (beber y llenar; sin nadar ni pescar aún)
  - [ ] Cañones y desfiladeros (la malla de alturas no permite paredes verticales: hace falta otra geometría)
  - [ ] Al cambiar el relieve: regenerar homeroads.js, invalidar la caché de relieve y comprobar que las partidas viejas no pierden sus construcciones
- [x] Clima más realista
  - [x] Más tipos de clima (hecho 2026-12-14: granizo, aguanieve, clima por región y bioma, cambio por la tarde; src/moreweather.js. El granizo no daña cultivos)
  - [x] Arco iris tras la lluvia (hecho 2026-12-14: src/three/rainbow3d.js)
  - [x] Barro y charcos que afecten a la conducción (hecho 2026-12-14: src/puddles.js, src/three/puddles3d.js; falta que salgan en el suelo de las parcelas del pueblo)
  - [x] Faros de noche (hecho 2026-12-14: faros automáticos al oscurecer, segunda luz prestada, faroles de la diligencia; src/carlights.js, src/three/carlights3d.js)
- [x] Día y noche más realistas (hecho 2026-12-14: fases de la luna, y amanecer y anochecer según estación y latitud, src/time.js sunTimes; en el hemisferio sur el sol sigue pasando por el sur)
- [x] Rutinas de NPC complejas (hecho 2026-12-14: ritmo semanal, aficiones, visitas y trabajo de temporada, src/rhythms.js)
  - [x] Horarios por franjas (ya existe: src/routines.js, src/neighbors.js)
  - [x] Trabajar (hecho 2026-12-14: animaciones de oficio, src/three/trades3d.js) 🟡 — van a su puesto y atienden. Falta la animación de oficio
  - [x] Comer (ya existe: src/routines.js, src/three/routine3d.js)
  - [x] Charlar entre ellos (ya existe: src/chatter.js)
  - [x] Reaccionar al jugador (ya existe: src/social.js, src/remarks.js, src/stealth.js)
  - [x] Reaccionar a vehículos (hecho 2026-12-14: src/carreact.js)
- [x] Sonidos que faltan (todos hechos 2026-12-14)
  - [x] Esqueletos (hecho 2026-12-14: src/monstersounds.js)
  - [x] Slimes (y murciélagos) (hecho 2026-12-14: src/monstersounds.js)
  - [x] Caballos (ya existe: src/audio.js neigh, snort, hooves)
  - [x] Otras entidades (hecho 2026-12-14: src/animalcalls.js)
  - [x] Pasos según el suelo (ya existe: src/audio.js STEPS); los de otros jugadores y NPC hechos 2026-12-14: src/othersteps.js
- [ ] Voces IA por personaje (hoy hay murmullo sintetizado: src/social.js voice). Decidir pregrabado o TTS, en dos idiomas
- [x] Entrar en todos los edificios 🟡 — casas, taberna, capilla, cuartel, clínica y casas de aldea ya se recorren sin pantalla de carga, con muebles compartidos (src/world/blueprints.js). Falta: comprobar todas las puertas, interior del barco varado, y decidir si hace falta otro sistema de interiores (choca con la construcción libre y la red por trozos) (2026-12-14: puertas revisadas y barca varada con interior, src/three/places3d.js) — 2026-12-16.1: casas de vecinos, aldeas, farero y majada amuebladas del todo y su gente duerme y come dentro (src/world/rooms.js, src/roomsettle.js); molino y faro quedan sin planta baja pisable

## FASE 3 — Supervivencia y economía

- [x] Objetos con físicas reales — hecho 2026-12-15.11 (src/loosebig.js, src/three/loosebig3d.js)
  - [x] Soltar y coger en cualquier sitio 🟡 — Q suelta con rebote (src/gather.js throwOut). Falta: físicas y que lo soltado se guarde en el mundo (2026-12-14: lo soltado ya se guarda en el mundo 30 días, src/groundsave.js; faltan las físicas) (hecho 2026-12-14: caen, ruedan, flotan o se hunden y se paran, src/dropphysics.js)
  - [x] Que se rompan según material y fuerza (hecho 2026-12-14: src/toolwear.js, y frágiles que se rompen al caer)
- [ ] Economía realista
  - [x] Arreglar ya la reventa con ganancia (hecho 2026-12-14: src/economy.js lowestBuyPrice y resaleCap; ningún NPC paga lo que cuesta comprarlo)
  - [ ] Moneda parodia con céntimos (nombre en el archivo de configuración; dinero en céntimos enteros; migrar game.money de las partidas)
  - [ ] Precios reales
  - [x] Cada NPC compra lo que tiene sentido (hecho 2026-12-14: src/bizrules.js shopBuys; Rosa compra de todo)
  - [x] Pagan menos si les vendes mucho de lo mismo (hecho 2026-12-14: src/glut.js, compartido en la partida)
  - [x] Trabajos fijos (hecho 2026-12-14: repartos de Rosa y día de pesca de Lía, src/missions/parcel.js y fishday.js) 🟡 — hay 3 trabajos con guion y el tablón (src/missions.js, src/board.js). Faltan trabajos con jornal: ayudar al pescador, repartos
- [ ] Supervivencia realista
  - [x] Hambre (ya existe: src/combat.js)
  - [x] Sed (ya existe: src/needs.js)
  - [x] Sueño (ya existe: src/needs.js, src/rest.js)
  - [x] Temperatura por bioma y hora, ropa que abriga o refresca (ya existe: src/clothing.js). Hoy no hace daño por decisión del dueño
  - [x] Enfermedades por comida cruda o agua sucia (hecho 2026-12-14: src/nutrition.js rawRisk, src/needs.js foulAt; hervir en hoguera)
  - [x] Heridas que sangran o hacen cojear (hoy solo en animales) (ya hecho: src/wounds.js, plan de supervivencia S1)
  - [x] Comida que se estropea (hecho 2026-12-14: pan, leche, carne, fruta, huevos, queso y guisos, src/catch.js SPOIL y src/freshness.js; las cuevas hacen de bodega, no hay hielo)
- [ ] Medicina
  - [ ] Quitar la poción de vida (sigue en src/items.js:305, recetas y aldea minera). Decidir qué pasa con las que ya tienen los jugadores
  - [x] Vendas, analgésicos, antibióticos, férulas (hecho 2026-12-14: src/medicine.js)
  - [x] Médico o farmacia (hecho 2026-12-14: Octavio pasa consulta y tiene farmacia, src/medic.js) 🟡 — existe Octavio, pero solo hace cirugía estética (src/surgeon.js)
  - [x] Remedios con plantas (hecho 2026-12-14: manzanilla, menta, corteza de sauce y cataplasma de miel)
- [ ] Durabilidad
  - [ ] Herramientas 🟡 — se gastan y se reparan en el yunque (src/gather.js, src/crafting.js). Falta que se vea en el modelo y que rindan peor. Decidir si las de nivel 1 siguen siendo infinitas (2026-12-14: gastadas rinden peor y se ven melladas, src/worntool.js)
  - [x] Ropa que se desgasta, abriga menos y se repara (ya existe: src/clothing.js, src/body.js)
  - [x] La ropa se lava (hecho 2026-12-14: src/laundry.js; en lavabo, río o lago)
- [ ] Mapa de papel como objeto
  - [ ] Sin mapa no hay mapa ni minimapa (choca con ruta, blips, HUD mínimo y pistas: decidir qué se queda)
  - [x] El mapa no marca tu posición (hecho 2026-12-14: mapa de papel, src/papermap.js)
  - [x] Brújula (ya existe: src/ui/compass.js tira de rumbo). El objeto brújula apunta a casa: falta una que apunte al norte

## FASE 4 — Combate y ley

- [x] Ragdoll (ya existe: src/down.js, src/three/ragdoll.js)
- [x] Daño por zonas del cuerpo 🟡 — existe solo para animales (src/anatomy.js). Falta en personas (hecho 2026-12-14: src/bodyzones.js)
- [x] Extremidades rotas (hecho 2026-12-14: por golpes fuertes y caídas)
- [x] Cuchillos (hecho 2026-12-14: src/knives.js, cuchillo de caza y de cocina)
- [x] Armas de fuego (hecho 2026-12-14: rifle de caza y escopeta, src/firearms.js)
- [x] Armería (hoy Bruno vende espada, arco y flechas) (hecho 2026-12-14: mostrador de armería construible, pide licencia)
- [x] Licencias: caza, armas, pesca, conducir, navegación (hecho 2026-12-14: src/licences.js, se compran a Ramiro)
- [x] Delito por no tener licencia (hecho 2026-12-14: aviso y luego multa si te ven)
- [ ] Búsqueda mixta
  - [x] Rural: alguacil, multas, calabozo (ya existe: src/law.js, src/lawrules.js)
  - [x] Recompensa por región (hecho 2026-12-14: el pueblo y cada aldea con la suya, src/law.js y src/lawrules.js)
  - [x] Cazarrecompensas (hecho 2026-12-14: src/bounty.js, te persiguen y puedes cobrar forajidos)
  - [ ] Ciudad con estrellas (depende de la ciudad de la Fase 7)

## FASE 5 — Fauna, caza, pesca, caballos

- [x] Más fauna por bioma 🟡 — hay ciervo, jabalí, cisne, lobo y zorro (src/wildlife.js). Playa, desierto, pantano, roca, mar y hielo están vacíos (hecho 2026-12-14: todos los biomas con animales; ranas, focas, zorro ártico e íbices en src/reptiles.js)
  - [x] Conejos salvajes (hoy solo de granja o plaga) (hecho 2026-12-14: src/fauna2.js)
  - [x] Águilas (hecho 2026-12-14: src/aves2.js)
  - [x] Gaviotas (hecho 2026-12-14: src/fauna2.js)
  - [x] Cangrejos vivos (hoy solo como captura) (hecho 2026-12-14: src/reptiles.js)
  - [x] Peces visibles nadando (hoy solo como captura) (hecho 2026-12-14: src/sealife.js)
  - [x] Delfines (hecho 2026-12-14: src/sealife.js)
  - [x] Serpientes (hecho 2026-12-14: src/reptiles.js)
  - [x] Escorpiones (hecho 2026-12-14: src/reptiles.js)
  - [x] Monos (hecho 2026-12-14: src/sealife.js)
  - [x] Loros (hecho 2026-12-14: src/aves2.js, en zonas cálidas)
  - [x] Base para animales que vuelan y que nadan a la vista, con instancias o LOD (hecho 2026-12-14: src/fauna2.js y three/fauna3d.js)
- [ ] Caza realista
  - [x] Calidad según cómo cazas (ya existe: src/quality.js)
  - [x] Rastreo de huellas (ya existe: src/tracks.js)
  - [x] Mejoras con pieles (hecho 2026-12-14: carcaj, riñonera y bolsa de cuero; falta la calidad de piel) 🟡 — las pieles dan cuero, ropa y alforjas. Faltan bolsas o carcaj mayores y calidad de piel
  - [x] Cargar presas en el vehículo (ya existe: src/carry-items.js; carretilla, carro, caballo, barca). Falta en el coche
- [ ] Pesca
  - [x] Cebos por especie (ya existe: src/fishing.js BAITS)
  - [x] Guía de especies (ya existe: src/nature.js)
  - [x] Forcejeo 🟡 — se ve y se oye, pero el jugador no controla nada (src/fishing.js). Falta tensión y recogida manual, sincronizado (hecho 2026-12-14: barra de tensión, src/fishing.js)
  - [x] El pescado se come y se vende (ya existe: src/catch.js, src/economy.js)
- [ ] Caballos
  - [x] Sonidos (ya existe: src/audio.js)
  - [x] Mejor modelo 🟡 — procedural con razas y pelajes (src/three/animals.js) *(2026-12-16.4)*
  - [x] Respiración 🟡 — solo agotado. Falta en reposo y vaho con frío (hecho 2026-12-14: también en reposo, src/three/animals.js)
  - [x] Cabeza y orejas 🟡 — la cabeza se mueve; las orejas son fijas (hecho 2026-12-14: orejas que giran hacia los ruidos)
  - [x] Se asustan con ruidos y vehículos 🟡 — con monstruos, jabalí, lobo y rayos (src/horse.js spookCheck). Faltan otros ruidos y vehículos (hecho 2026-12-14: bocinas, ladridos y vehículos, src/horselife.js)
  - [x] Hambre y vínculo (ya existe: src/horsecare.js, src/horse.js)

## FASE 6 — Contenido y progresión

- [x] Taller mecánico: reparar y tunear (hecho 2026-12-14: elevador y banco construibles, Bruno repara, src/workshop.js; falta el tuneo)
- [x] Daños por partes y averías de vehículos (hecho 2026-12-14: motor, ruedas y luces, src/carparts.js)
- [x] Gasolineras (hecho 2026-12-14: con marquesina, construible, src/fuelpump.js)
- [ ] Más ropa 🟡 — hay 22 prendas (src/clothing.js)
- [x] Tiendas de ropa 🟡 — solo Marta y el telar (hecho 2026-12-14: mostrador de ropa construible con probador, src/clothesshop.js)
- [x] Peinados y barbero (ya existe: src/barber.js, Eusebio)
- [x] Tatuajes 🟡 — uno facial en el creador o el cirujano (src/three/mh/skin.js). Faltan tatuador y tatuajes en el cuerpo *(2026-12-16.5)*
- [ ] Mercado inmobiliario
  - [ ] Terrenos (decidir qué pasa con construir gratis fuera del pueblo)
  - [x] Casas en otros pueblos (hecho 2026-12-14: una casa en venta por aldea, src/hamlethouses.js)
  - [x] Pisos (hecho 2026-12-14: alquilar la habitación de la posada y el piso de arriba de Bruno, src/rent.js)
  - [x] Garaje (hecho 2026-12-14: garaje construible con puerta, src/garage.js)
  - [x] Viaje rápido (hoy solo /tp de op) (hecho 2026-12-14: diligencia con horario a las 8, 12 y 17, src/coach.js)
  - [x] Alquilar a NPC (lo más cercano: negocio propio, src/business.js) (hecho 2026-12-14: alquilar a un inquilino la casa comprada en una aldea, src/rentout.js)
- [x] Dar vida a otros pueblos y majadas 🟡 — 1-3 residentes por aldea, sin guardar (src/hamletfolk.js) (hecho 2026-12-14: especialidad, día de mercado, rutina y noticias, src/hamletlife.js)
  - [x] Identidad por bioma (ya existe: src/world/hamlets.js; oficio, estilo y nombre)
  - [x] Comercio entre ellos 🟡 — solo un factor fijo de precio y viajeros (src/explore.js, src/travellers.js). Falta oferta y demanda, decidida por quien lleva el mundo (hecho 2026-12-14: existencias por aldea, carros diarios y precios que las siguen, src/hamlettrade.js)
- [ ] Historia principal seria (hoy 6 páginas de lore y trabajos sueltos) (2026-12-14: capítulos 1 «La casa vacía», 2 «El farol del acantilado», 3 «Carrera a Vallescuro» y 4 «En casa», la historia de Tomás completa, src/mainstory.js)
- [x] Radio en vehículos: emisoras, locutores, anuncios, noticias del mundo, música libre (con bus de audio propio) (hecho 2026-12-14: emisora de charla Charlas del Valle, botón táctil, src/radiotalk.js)
- [x] Más barcos 🟡 — solo la barca de remos (src/crew.js) (hecho 2026-12-14: velero y lancha a motor, src/boats.js)
- [x] Menú de opciones (hecho 2026-12-14: calidad, FPS, distancia, sensibilidad, invertir Y y volumen de voces)
  - [x] Calidad gráfica 🟡 — solo escala de resolución (src/ui/settings.js). Pasar al menú lo que hoy va por URL (2026-12-14: detalle, sombreado suave y sombras de contacto en el menú) (comprobado 2026-12-15: Bajo/Medio/Alto/Ultra/Auto y filas sueltas)
  - [x] Límite de FPS (comprobado 2026-12-15: fila 30/60/sin límite (FPS_CAPS))
  - [x] Distancia de dibujado (comprobado 2026-12-15: fila cerca/normal/lejos (VIEW_K; solo escala la niebla))
  - [x] Sensibilidad (src/camera.js SENS es constante) (comprobado 2026-12-15: fila del 10 al 200 % e invertir Y)
  - [x] Controles reasignables (hace falta una capa de acciones sobre src/input.js KEYMAP) (comprobado 2026-12-15: Ajustes › Controles, 29 acciones (src/keymap.js); WASD y flechas fijos)
  - [x] Volúmenes por separado 🟡 — hay general, música y efectos. Faltan voces, ambiente e interfaz (hecho 2026-12-14: voces, ambiente e interfaz)

## FASE 7 — Gran salto

- [ ] Renderizador WebGPU (subir three a r167 o más; reescribir los parches GLSL)
- [ ] Materiales realistas 🟡 — PBR con texturas foto *(programado y apagado, ?materiales=1: aún cuesta demasiado y salen manchas en el yeso)*
- [x] Sombras (ya existe: src/three/sunshadow.js, src/three/contact3d.js). Falta ajuste de calidad
- [x] Reflejos 🟡 — el agua refleja el cielo (2026-12-14: cubo de reflejos cerca del jugador para agua, cristales y metal, src/three/reflect3d.js) — 2026-12-15.11: espejo plano de lagos y charcos en Alta y Ultra (src/three/mirror3d.js)
- [x] AO 🟡 — solo oclusión horneada en el suelo (2026-12-14: oclusión horneada en casas y muebles, src/three/ao3d.js) — 2026-12-14: SSAO de pantalla en Ultra (src/three/ssao.js), por ajustar a ojo — 2026-12-15.11: ajustada en Ultra
- [x] Bloom (hecho 2026-12-14: src/three/bloom.js, por calidad)
- [x] Corrección de color 🟡 — curva AgX retocada (src/three/look.js) (2026-12-14: gradación por hora y tiempo, src/three/look.js gradeAt) (hecho 2026-12-14: curva, tono por hora y tiempo, y fila de intensidad en Opciones)
- [x] Niveles de calidad 🟡 — solo escala y ?q=low (2026-12-14: hierba y distancia de sombras por nivel) (hecho 2026-12-14: Bajo, Medio, Alto, Ultra y Auto según los FPS medidos)
- [ ] Ciudad
  - [ ] Deportivos
  - [ ] Policía con estrellas 🟡 — existe la ley de pueblo con nivel de búsqueda (src/law.js)
  - [ ] Tiendas
  - [ ] Tatuador
  - [ ] Pisos
- [x] Móvil del personaje con mapa y GPS (reutilizar src/route.js y los mapas) (hecho 2026-12-14: src/phone.js, src/ui/phone.js)
- [ ] Aviones
- [ ] Helicópteros
- [ ] Avionetas
- [ ] Aeródromo

## PARA MÁS ADELANTE

- [x] Soporte para mando (Gamepad API) (hecho 2026-12-14: src/gamepad.js)
- [ ] Versión móvil táctil — choca con la regla «solo ordenador»; confirmar con el dueño antes de empezar
