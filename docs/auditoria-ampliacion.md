# Auditoría para el plan de ampliación (2026-12-03)

Qué hay hoy en el código frente al plan por fases del dueño.
Solo se ha leído el código. No se ha jugado ni se ha probado nada.
Cada dato viene de leer el código y lo ha revisado un segundo lector.
Donde el segundo lector corrigió al primero, aquí va la corrección.

Leyenda: ✅ existe · 🟡 a medias · ❌ no existe.
Todo lo que existe está encendido por defecto, salvo que se diga otra cosa.
Los interruptores `?algo=0` de la URL apagan partes (src/opciones.js, PARTES).

---

## a) Escala del mundo y tamaño del mapa

**La escala ya es 1 unidad = 1 metro.** No hay que cambiarla.

- 1 casilla = 1 unidad de Three.js = 1 m.
  La x de la casilla es la x de la escena. La y de la casilla es la z.
  Las alturas también van en metros.
  Pruebas: src/three/actors.js:555, src/world/ground.js:14-15, src/world/planet.js (WATER_Y = -0,12 m).
- Cómo se ha medido: leyendo constantes con unidades físicas que cuadran entre sí.
  - Muros de 2,8 m (src/three/build3d.js:29).
  - Personas de 134 a 195 cm y de 35 a 140 kg (src/ui/creatornew.js:22-23).
  - MakeHuman viene en decímetros y se pasa a metros con ×0,1 (src/three/mh/hair.js:14).
  - A pie: 1,4 / 3,4 / 5,8 m/s. Agachado 0,9. Nadando 1,5-2,2 (src/entities.js).
  - Caballo propio: paso 3,4, trote 5,6, medio galope 7,6, galope 10,2 m/s más el vínculo y la raza (src/horseride.js:24-27).
  - Salto de 5 m/s con gravedad 15: sube unos 83 cm. Radio del jugador 0,28 m.
  - Bloque vertical de construcción y de la pala: 0,5 m.
- Excepciones que no rompen la regla: los iconos isométricos 2D van en píxeles (solo interfaz).

**Trozos y carga**

- Trozo (chunk) de 16 × 16 m (src/world/gen.js:8).
- Suelo en bloques de 64 × 64 m, un vértice de altura por metro, 4 px de textura por metro.
- Detalle completo en 7 × 7 trozos alrededor (unos 112 m de lado, NEAR 3 en src/three/world3d.js).
- Terreno cargado: 5 × 5 bloques (320 m). Hierba hasta unos 38-47 m.
- Cámara: far 420 m. Siluetas lejanas hasta 330 m, luces hasta 400 m.

**Tamaño del mapa**

- Es un "planeta" que da la vuelta: 65.536 × 32.768 casillas (src/world/planet.js).
  - 65,5 km de este a oeste (con costura: al cruzar apareces al otro lado).
  - 32,8 km de polo a polo. Al cruzar un polo sales 180° más allá.
  - Unos 2.147 km² en total.
- El pueblo está a 40° N, en la casilla (21, 24).
  - Polo norte a unos 9,1 km al norte. Polo sur a unos 23,7 km al sur. Ecuador a unos 7,3 km al sur.
  - 182 m por grado de latitud (en la Tierra son 111 km). Es un planeta en miniatura.
  - La hora cambia 1 h cada 15° de longitud, es decir, cada 2,7 km.
- Todo es procedural con semilla fija (WORLD_SEED 20261030). El mundo es igual para todos.
- Lugares (src/world/sites.js): una aldea cada 640 m (65 % de las celdas), grandes (faro, templo, torre, mina) cada 384 m, cuevas cada 96 m, menores cada 128 m.
  Hay garantizada una aldea, torre, campamento y cueva a menos de 1.200 m del pueblo.
- Caminos procedurales por todo el planeta, con tramos de hasta 1.400 m y puentes de hasta 8 m (src/world/roads.js).
- Relieve (src/world/biomes.js reliefOf/deepOf):
  - Colinas de unos 3,3 m en bosque y 2,2 m fuera. Montañas de hasta 22 m más colina (unos 25 m).
  - Ríos hasta 2,2 m de hondo. Lagos grandes hasta unos 8 m. Mar hasta unos 12-13 m.
  - Junto al pueblo (45-100 m del centro) no hay agua ni relieve.
  - No hay cañones, ni desfiladeros, ni cuencas secas. Es un mapa de alturas: sin paredes verticales.

---

## b) Qué se sincroniza entre jugadores y qué no

Cómo funciona: multijugador.py es un relay ciego. Reenvía mensajes cifrados (AES-GCM) que no puede leer.
Decide "quien lleva el mundo": el mundo del servidor (un Chrome sin pantalla, src/server.js) o, si no está, el primer jugador.
Todo va en JSON + base64. No hay binario ni compresión.

| Qué | ¿Se sincroniza? | Cómo | Quién decide |
|---|---|---|---|
| Posición y estado de cada jugador (st: postura, caballo, carro, barca, herramienta, gestos, ragdoll…) | Sí | 10 Hz si se mueve, 1 Hz quieto (live.js) | Cada uno lo suyo, sin árbitro |
| Aspecto del personaje | Sí | Mensaje 'look' cuando cambia | Cada uno |
| Construcciones, suelo, cultivos, cofres, barcas amarradas, carros y carretillas aparcados | Sí | Diferencias por casilla de cada trozo, 10 Hz (mensaje 'w', livesync.js diffChunk) | Quien lleva el mundo; solo acepta cambios a 3 trozos o menos de quien los hace |
| Reloj, animales, granja, familia, ley, misiones, pueblo, desgaste… (SHARED, 23 claves) | Sí | Blobs cada 0,25 s y colecciones por elemento con seq/ack; foto completa cada 30 s | Quien lleva el mundo (algunas solo él; otras solo un op) |
| Posición de animales de granja, caballos sueltos y niños | Sí | 'herd' a 5 Hz, siempre, aunque no cambie | Quien lleva el mundo |
| Mobs y fauna salvaje | Sí | 6,7 Hz si cambian (fauna al menos cada 2 s) | Quien lleva el mundo |
| Carretilla y carro en marcha | Sí | Registro d.pushed cada 4 s o 3 m; la pose va en st a 10 Hz | Quien lleva el mundo (barrow.arbitrate) |
| Caballo montado | En parte | Lo dibuja el st del jinete; el anfitrión no sabe dónde está si el jinete es invitado | El jinete; un solo jinete por candado |
| Barca en uso | En parte | Va en el st del remero; desamarrar es local | Nadie (hay carrera) |
| Cofres | Sí, pero sin candado | El array entero de la casilla; gana el último que escribe | Nadie (posible duplicar o perder) |
| Objetos tirados al suelo | Sí, pero optimista | 'drop' y 'take'; coger una parte no se manda | Nadie (posible duplicar) |
| Ragdoll | Solo el empujón inicial | st.dn; cada juego simula el cuerpo a su manera | Nadie |
| Puñetazos, ley, muertes | Sí | 'bw', 'crime', 'law', 'arrest', 'dead' | La víctima aplica el golpe; la ley la decide el anfitrión |
| Chat, saludos, gestos, chinchetas, flechas | Sí | Mensajes sueltos | Nadie |
| Vecinos (rutinas) y viajeros | No hace falta | Función pura del reloj: todos calculan lo mismo | — |
| Tiempo atmosférico y viento | No hace falta | Salen de la semilla y el día (salvo weatherLock de un op) | — |
| Cuevas y minas ('u:') | **No** | Cada jugador tiene las suyas en su partida | — |
| Encuentros del camino, partículas, música, sonido | **No** | Locales | — |
| Inventario, dinero, habilidades, reputación | **No** (son de cada uno) | Van en la partida de cada jugador | — |

Huecos vistos en el código (sin probar en el juego):
1. Cofres sin candado: dos jugadores a la vez pueden duplicar o perder objetos.
2. Coger del suelo es optimista y no lo decide nadie. Coger una parte no se avisa (gather.js:274).
3. Subirse a una barca amarrada es local (crew.js:121-136). Dos jugadores pueden llevarse la misma.
4. Un corte breve saca al invitado al menú al instante (live.js lost()). Ya estaba apuntado en docs/revision-2026-11-11.md.
5. Interpolación sin búfer ni marcas de tiempo. Salto a más de 4 m. Solo se extrapola a caballo (0,2 s).
6. Si un invitado se corta montado, el caballo vuelve a donde se montó.
7. El anfitrión no valida el contenido (lo que se mete en un cofre). Es un modelo de confianza entre amigos.
8. El relay no controla la cola de cada receptor: un cliente lento acumula mensajes en memoria.
9. 'herd' se manda siempre a 5 Hz: unos 12,8 KB/s con 60 animales. Un jugador moviéndose son unos 3,7 KB/s.

---

## c) Cómo y dónde se guarda

**El mundo compartido**

- No es un archivo ni una base de datos del relay. El relay no tiene la llave a propósito.
- Lo guarda el Chrome del servidor, como un único blob JSON cifrado (AES-GCM, sin comprimir):
  `{format, savedAt, by, planet, deltas (por trozo), shared}` (src/accounts.js sealWorld, src/live.js worldOf).
- Tres sitios:
  1. IndexedDB de ese Chrome, clave 'servidor-mundo': **cada 60 s** (src/server.js:26).
  2. GitHub, repositorio privado de datos, archivo mundo.enc: **como mucho cada 3 min** (en la práctica 3-4 min), aunque no haya cambios.
  3. Carpeta backups/ del relay: **como mucho cada 15 min**. Se quedan las 12 últimas, una por hora (24 h) y una por día (14 días). Las fijas a mano no se borran.
- Al cerrar: /stop, Ctrl+C, SIGTERM o cerrar el terminal (SIGHUP) llevan a guardar y subir antes de apagar. El relay espera 'saved' (máximo 15 s).
- Sin Chrome del servidor (--sin-mundo): lo guarda el jugador que lleva el mundo. mundo.enc solo se sube a GitHub cada 3 min.

**Qué entra en el guardado del mundo**

- Sí: construcciones, suelo, niveles y cavados; cultivos y estado del suelo; cofres y su contenido; todo lo colocado; barcas amarradas y su carga; carros y carretillas aparcados o en marcha (con posición); animales de granja, caballos y mascotas; pueblo, ley, misiones, hora y calendario.
- No: objetos sueltos en el suelo (gather.drops, solo en memoria); fauna salvaje y mobs (se regeneran); la barca mientras alguien rema (va en la partida del remero); la posición real de un caballo montado por un invitado; las cuevas (van en la partida de cada uno).

**Cada jugador**

- Su partida va cifrada (PBKDF2 310.000 vueltas + AES-GCM).
- IndexedDB del navegador cada 15 s. GitHub como mucho cada 3 min. También al salir, al cerrar la pestaña y al cerrar el servidor.
- Partidas de un jugador: un archivo por partida más un índice.
- localStorage solo guarda ajustes, nunca la partida.

**Qué se pierde si el servidor se cierra**

| Cómo se cierra | Qué se pierde |
|---|---|
| /stop, Ctrl+C una vez, SIGTERM, cerrar el terminal | Nada (se guarda y se sube antes) |
| El Mac se duerme | Nada; al despertar, si se cortó, guarda y recarga |
| Segundo Ctrl+C, SIGKILL, fallo de Python, cuelgue, apagón | Hasta 60 s (IndexedDB), 3-4 min (GitHub) o 15 min (backups/). Siempre los objetos sueltos del suelo |
| Cualquier reinicio | Objetos sueltos del suelo, fauna y mobs (estos se regeneran) |

Riesgos del guardado:
- No hay atexit ni fsync.
- github.js hace fetch sin timeout. Una subida colgada bloquea la cola (worldQueue) y con ella los guardados locales siguientes.
- Cada 60 s se serializa el mundo entero. Crece con el mundo. Límite del relay: 32 MB por mensaje (unos 24 MB de mundo).

---

## d) Estado de cada punto del plan

### FASE 0 — Base técnica

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| 1 unidad = 1 metro | ✅ | Ya es así en todo el juego | src/world/ground.js, src/entities.js |
| Rapier para vehículos | ❌ | Ningún motor. Caballo, carro y barca son cinemáticos | src/horseride.js |
| Rapier para objetos | ❌ | Lo colocado es estático; las flechas usan su trayectoria propia | src/physics.js (22 líneas, colisión 2D) |
| Ragdoll con físicas | 🟡 | Ragdoll Verlet propio que va por defecto (KO, muerte, caídas). No es Rapier, no comparte estado por red ni choca con vehículos | src/three/ragdoll.js, src/down.js |
| Revisar y arreglar la sincronización | 🟡 | Sistema amplio y funcionando. Quedan los 9 huecos de la sección b | src/live.js, src/livesync.js |
| Guardar el mundo cada pocos minutos | ✅ | 60 s local, 3 min GitHub, 15 min copias | src/server.js, src/accounts.js, multijugador.py |
| Guardar al cerrar el servidor | 🟡 | Sí con /stop y señales. No con SIGKILL, fallo o segundo Ctrl+C. Sin atexit ni fsync | multijugador.py stop_signal |
| …construcciones | ✅ | En los trozos | src/world/scenes.js |
| …cultivos | ✅ | En los trozos y en 'farm' | src/farm.js |
| …objetos | 🟡 | Cofres y lo colocado sí. Los objetos sueltos del suelo no | src/gather.js |
| …vehículos y dónde están aparcados | ✅ | Barcas, carros y carretillas con posición. Falta la barca en uso y el caballo montado por un invitado | src/barrow.js, src/cart.js |
| "En archivo o base de datos" | 🟡 | Es un blob cifrado en IndexedDB + GitHub + copias. No hay base de datos ni guardado por trozo | src/accounts.js |

### FASE 1 — Primer vehículo

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| Pick-up o todoterreno conducible | ❌ | No hay nada con motor. Patrón útil: el carro de caballo | src/cart.js, src/carry-items.js VEHICLES |
| Marca real, glTF ligero, ruedas separadas | ❌ | No hay cargador glTF ni three/addons en el importmap. Sí hay ruedas separadas que giran en el carro procedural | src/three/cart3d.js rollCart |
| Suspensión y comportamiento en tierra, cuestas y arena | 🟡 | Caballo y carro tienen tipos de suelo, pendientes y cabeceo visual. Sin suspensión, masas ni tracción | src/horseride.js GROUND, cartStep |
| Vista 3ª persona y 1ª (cabina) | 🟡 | Cámara al hombro (4,6 m a caballo o en carro) y primera persona desde la cabeza. Sin cabina ni cámara de persecución | src/three/engine.js shoulder() |
| Giro y acelerador suavizados con teclado | 🟡 | Existe para caballo y carro (aceleración, giro según velocidad, marcha atrás) | src/horseride.js |
| Gasolina | ❌ | Solo el combustible de hornos | src/machines.js |
| Daños sencillos (abolladuras) | ❌ | El choque del carro solo lo para | src/entities.js cartHit |
| Sonido de motor según revoluciones | ❌ | Todo el audio es sintetizado; un motor por síntesis es viable | src/audio.js |
| Sincronizado y guardado | 🟡 | El patrón del carro y la carretilla vale (d.pushed + arbitraje). A 20 m/s habría que mandar más a menudo y extrapolar | src/barrow.js |

### FASE 2 — Mundo vivo

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| Relieve más realista: montañas | 🟡 | Colinas de 2-3 m y montañas de hasta 25 m. Nada más alto | src/world/biomes.js reliefOf |
| Depresiones | 🟡 | Solo el fondo de ríos, lagos y mar. No hay cuencas secas ni mesetas | src/world/biomes.js deepOf |
| Cañones y desfiladeros | ❌ | Nada. La malla de alturas no permite paredes verticales | src/world/biomes.js |
| Más tipos de clima | 🟡 | 7 tiempos, uno al día para todo el mundo. Sin clima por región ni bioma (en el desierto llueve igual), sin granizo ni aguanieve | src/time.js WEATHER |
| Día y noche más realistas | 🟡 | Hora real por longitud y estaciones invertidas en el sur. El sol sale a las 6 y se pone a las 20 todo el año; la luna no tiene fases | src/time.js, src/three/engine.js updateSky |
| Arco iris tras la lluvia | ❌ | Nada | — |
| Barro y charcos que afecten a la conducción | 🟡 | El suelo se ve mojado y el jugador se mancha. El caballo va lento en pantano o tierra labrada, no por la lluvia. No hay charcos | src/three/terrain.js uWet, src/horse.js |
| Faros de noche | ❌ | Ningún vehículo lleva luz. La luz en la mano solo existe en cuevas. Hay 6 luces de punto para todo | src/three/engine.js |
| Rutinas por franjas horarias | ✅ | 12 vecinos con días laborable, sábado y festivo | src/routines.js, src/neighbors.js |
| NPC trabajan | 🟡 | Van a su puesto y atienden. No hay animación de oficio (Bruno no martillea) | src/routines.js |
| NPC comen | ✅ | En casa o en la taberna, con platos en la mesa | src/three/routine3d.js |
| NPC charlan entre ellos | ✅ | Conversaciones por turnos, saludos, cotilleos | src/chatter.js |
| NPC reaccionan al jugador | ✅ | Saludos, comentarios, sigilo, miedo al arco, peleas | src/social.js, src/remarks.js, src/stealth.js |
| NPC reaccionan a vehículos | ❌ | No se apartan. Solo son obstáculos | src/neighbors.js |
| Sonidos de esqueletos y slimes | ❌ | Los mobs no tienen ningún sonido propio | src/mobs.js |
| Sonidos de caballos | ✅ | Relincho, resoplido, cascos según el suelo, derrape | src/audio.js |
| Sonidos de otras entidades | 🟡 | Suenan ciervo, jabalí, lobo, perro, gato, gallo. Faltan vaca, oveja, cabra, cerdo, gallina, pato, cisne, zorro, conejo y mobs | src/ranch.js, src/wildlife.js |
| Pasos según el suelo | ✅ | 7 superficies. Solo los del jugador propio; los demás no hacen pasos | src/audio.js STEPS, src/game.js stepKind |
| Voces IA por personaje | ❌ | Murmullo sintetizado con tono por persona. Ningún TTS | src/social.js voice |
| Entrar en todos los edificios, interiores por cercanía, muebles reutilizados | 🟡 | Casas del pueblo, aldeas y jugadores se recorren sin pantalla de carga y los muebles son modelos compartidos. No hay carga de interiores aparte (es la carga de trozos). Templo y cuevas son escenas aparte; el barco varado no tiene interior | src/world/blueprints.js, src/world/hamlets.js |

### FASE 3 — Supervivencia y economía

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| Soltar y coger en cualquier sitio | 🟡 | Q suelta con rebote al estilo Minecraft. Lo pequeño no se guarda; lo grande (troncos, canales) sí. Sin físicas | src/gather.js throwOut, src/carry.js |
| Objetos que se rompen por material y fuerza | ❌ | Nada es frágil | — |
| Moneda parodia con céntimos | ❌ | Una moneda genérica, siempre en enteros | src/economy.js |
| Precios reales | ❌ | Escala inventada (pan 70, vaca 1.500) | src/economy.js BASE |
| Cada NPC compra lo que tiene sentido | 🟡 | Solo en los negocios propios del jugador. En las tiendas de vecinos todos compran de todo | src/bizrules.js, src/ui/shop.js |
| Pagan menos si vendes mucho de lo mismo | ❌ | Precio fijo por unidad | src/ui/shop.js |
| Trabajos fijos (pescador, repartos) | 🟡 | Hay 3 trabajos con guion (ganado, caja fuerte, boda) y encargos del tablón. Sin jornales ni rutas de reparto | src/missions.js, src/board.js |
| Hambre | ✅ | Al estilo Minecraft | src/combat.js |
| Sed | ✅ | 40 min sin beber; más rápido en el desierto | src/needs.js |
| Sueño | ✅ | Descanso que limita la resistencia | src/needs.js, src/rest.js |
| Temperatura por bioma y hora, ropa que abriga o refresca | ✅ | Calcula aire y sensación. No hace daño (decisión del dueño) | src/clothing.js feelOf |
| Enfermedades por comida cruda o agua sucia | ❌ | No hay agua sucia ni enfermedades | src/needs.js |
| Heridas que sangran o hacen cojear | ❌ | Solo en ciervos y jabalíes | src/wildlife.js |
| Comida que se estropea | 🟡 | Solo pescado, filetes y canales | src/freshness.js, src/catch.js |
| Quitar la poción de vida | ❌ | Sigue: se fabrica y se vende (120 en la aldea minera) | src/items.js:305 |
| Vendas, analgésicos, antibióticos, férulas | ❌ | No existen | — |
| Médico o farmacia | 🟡 | Octavio solo hace cirugía estética | src/surgeon.js |
| Remedios con plantas | ❌ | No existen | — |
| Herramientas: desgaste visible, rinden peor, se reparan | 🟡 | Usos con barra en la rueda y reparación en el yunque. El modelo no cambia y rinde igual. Las de nivel 1 no se gastan | src/gather.js, src/crafting.js |
| Ropa: desgaste visible, abriga menos, se repara | ✅ | Rotos en 3D, menos abrigo, telar y Marta | src/clothing.js, src/body.js |
| La ropa se lava | ❌ | Solo se lava el cuerpo | src/body.js |
| Mapa de papel: sin mapa no hay mapa ni minimapa | ❌ | Mapa grande y minimapa siempre disponibles. Hay un objeto mapa aparte que no condiciona nada | src/ui/minimap.js, src/maps.js |
| El mapa no marca tu posición | ❌ | Todos los mapas te marcan | src/ui/map.js |
| Brújula | ✅ | Tira de rumbo en el HUD sin objeto. El objeto brújula apunta a la cama, no al norte | src/ui/compass.js, src/items.js:316 |

### FASE 4 — Combate y ley

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| Ragdoll | ✅ | KO, muerte, caídas de más de 3,5 m y caer del caballo | src/down.js, src/three/ragdoll.js |
| Daño por zonas del cuerpo | 🟡 | Solo en animales cazados con flecha. En personas no | src/anatomy.js |
| Extremidades rotas | ❌ | Nadie se rompe nada | — |
| Cuchillos | ❌ | Solo puños, espada y arco | src/items.js |
| Armas de fuego | ❌ | No hay | — |
| Armería | ❌ | Bruno vende espada, arco y flechas | src/economy.js SHOPS.bruno |
| Licencias (caza, armas, pesca, conducir, navegación) | ❌ | El código del cazador solo resta reputación | src/huntcode.js |
| Delito sin licencia | ❌ | Ningún delito tiene que ver con licencias | src/lawrules.js |
| Alguacil, multas, calabozo | ✅ | Ramiro, testigos, multas, celda de 1-5 min | src/law.js, src/lawrules.js |
| Recompensa por región | 🟡 | Una recompensa por jugador para todo el mundo. En las aldeas no hay ley | src/lawrules.js |
| Cazarrecompensas | ❌ | Solo persigue Ramiro | — |
| Ciudad con estrellas | ❌ | No hay ciudad. El nivel se ve como un papel, no estrellas | src/ui/lawhud.js |

### FASE 5 — Fauna, caza, pesca, caballos

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| Más fauna por bioma | 🟡 | 5 especies salvajes (ciervo, jabalí, cisne, lobo, zorro). Playa, desierto, pantano, roca, mar y hielo están vacíos | src/wildlife.js KINDS |
| …conejos | 🟡 | Solo de granja o como plaga del huerto | src/visitors.js |
| …águilas, gaviotas, delfines, serpientes, escorpiones, monos, loros | ❌ | Ninguno. No hay base para animales que vuelan o nadan a la vista | — |
| …cangrejos y peces | 🟡 | Solo como capturas de pesca; no se ven vivos | src/items.js FISH |
| Caza: calidad según cómo cazas | ✅ | 1-3 estrellas (solo ciervo y jabalí) | src/quality.js |
| Caza: rastreo de huellas | ✅ | Huellas, sangre, hierba doblada | src/tracks.js |
| Caza: mejoras con pieles | 🟡 | Las pieles dan cuero, ropa y alforjas. Sin bolsas mayores ni calidad de piel | src/recipes.js |
| Caza: cargar presas en el vehículo | ✅ | Carretilla, carro, caballo y proa de la barca | src/carry-items.js |
| Pesca: cebos por especie | ✅ | 12 cebos y 4 aparejos | src/fishing.js BAITS |
| Pesca: guía de especies | ✅ | 22 peces en el libro de naturaleza | src/nature.js |
| Pesca: forcejeo | 🟡 | Se ve y se oye, pero el jugador no controla nada; la rotura se decide al enganchar | src/fishing.js |
| Pesca: el pescado se come y se vende | ✅ | Peso, frescura, filetes, salazón, precio por kilo | src/catch.js |
| Caballos: sonidos | ✅ | Ver Fase 2 | src/audio.js |
| Caballos: mejor modelo | 🟡 | Procedural con 4 razas y 6 pelajes. No es esculpido como las personas | src/three/animals.js |
| Caballos: respiración | 🟡 | Solo cuando está agotado. Sin respiración en reposo ni vaho | src/three/animals.js WINDED |
| Caballos: cabeza y orejas | 🟡 | La cabeza se mueve mucho. Las orejas son fijas | src/three/animals.js |
| Caballos: se asustan con ruidos y vehículos | 🟡 | Con monstruos, jabalí, lobo y rayos. No con otros ruidos ni vehículos | src/horse.js spookCheck |
| Caballos: hambre y vínculo | ✅ | Hambre, sed, herraduras, cojera, 4 niveles de vínculo | src/horsecare.js, src/horse.js |

### FASE 6 — Contenido y progresión

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| Taller mecánico (reparar y tunear) | ❌ | Solo se repara lo construido (martillo) y la ropa | src/wear.js |
| Daños por partes y averías | ❌ | Ningún vehículo tiene daño | — |
| Gasolineras | ❌ | — | — |
| Más ropa | 🟡 | 22 prendas | src/clothing.js GARMENTS |
| Tiendas de ropa | 🟡 | Solo Marta, sentada en la taberna, y el telar | src/economy.js SHOPS.marta |
| Peinados y barbero | ✅ | Eusebio; 15 estilos visibles, 12 colores; el pelo crece | src/barber.js |
| Tatuajes | 🟡 | Un tatuaje facial en 4 sitios y 5 colores, solo en el creador o el cirujano | src/three/mh/skin.js |
| Comprar terrenos | ❌ | Fuera del pueblo se construye gratis | src/world/village.js |
| Casas en otros pueblos | ❌ | Las casas vacías de aldea no se compran | src/world/hamlets.js |
| Pisos | ❌ | — | — |
| Garaje | ❌ | — | — |
| Viaje rápido | ❌ | Solo /tp para op y marcar ruta | src/commands.js, src/route.js |
| Alquilar a NPC | ❌ | Lo más cercano es el negocio propio | src/business.js |
| Dar vida a otros pueblos y majadas | 🟡 | 1-3 residentes por aldea con rutina sencilla, sin guardar, sin amistad ni misiones | src/hamletfolk.js |
| Identidad por bioma | ✅ | 5 oficios según el bioma, estilo de casas y nombres propios | src/world/hamlets.js |
| Comercio entre pueblos | 🟡 | Solo un factor fijo de precio por aldea y viajeros con horario. Sin oferta y demanda | src/explore.js, src/travellers.js |
| Historia principal seria | ❌ | 6 páginas de lore y trabajos sueltos | src/progress.js Story |
| Radio en vehículos | ❌ | Solo música dinámica procedural | src/music.js |
| Más barcos | 🟡 | Un solo tipo: barca de remos para dos | src/crew.js |
| Opciones: calidad gráfica | 🟡 | Solo escala de resolución. ?q=low y otros solo por URL | src/ui/settings.js |
| Opciones: límite de FPS | ❌ | — | src/game.js |
| Opciones: distancia de dibujado | ❌ | Fija (far 420 m, 5×5 bloques) | src/three/engine.js |
| Opciones: sensibilidad | ❌ | Constante | src/camera.js SENS |
| Opciones: controles reasignables | ❌ | Lista de solo lectura | src/input.js KEYMAP |
| Opciones: volúmenes por separado | 🟡 | General, música y efectos. Sin voces, ambiente ni interfaz | src/audio.js setVolumes |

### FASE 7 — Gran salto

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| Renderizador WebGPU | ❌ | WebGL con three r160. WebGPU pide subir three y reescribir 57 parches GLSL | src/three/engine.js |
| Materiales realistas | 🟡 | PBR estándar con texturas foto | src/three/photos.js |
| Sombras | ✅ | PCF suave en caché (24-30 m) y sombra de contacto horneada | src/three/sunshadow.js, src/three/contact3d.js |
| Reflejos | 🟡 | El agua refleja el cielo con Fresnel. Sin reflejos de la escena | src/three/terrain.js |
| AO | 🟡 | Solo oclusión horneada en el suelo. Sin SSAO | src/three/contact3d.js |
| Bloom | ❌ | Sin posproceso. Los halos son mallas aditivas | src/three/glow.js |
| Corrección de color | 🟡 | Curva AgX retocada dentro del sombreador. Sin LUT | src/three/look.js |
| Niveles de calidad | 🟡 | Sin Bajo/Medio/Alto. Solo escala y ?q=low | src/three/engine.js |
| Ciudad | ❌ | Solo pueblo, aldeas y lugares sueltos | src/world/sites.js |
| …deportivos | ❌ | — | — |
| …policía con estrellas | 🟡 | Hay ley de pueblo con nivel de búsqueda. Sin policía ni estrellas | src/law.js |
| …tiendas, tatuador, pisos | ❌ | — | — |
| Móvil del personaje con mapa y GPS | ❌ | No hay móvil. Sí hay mapa 2D/3D y ruta tipo GPS que podría usar | src/route.js |
| Aviones, helicópteros, avionetas, aeródromo | ❌ | — | — |

### PARA MÁS ADELANTE

| Punto | Estado | Qué hay o qué falta | Archivo principal |
|---|---|---|---|
| Soporte para mando | ❌ | No se usa la Gamepad API. Los menús ya van con teclado | src/ui/frontend.js |
| Versión móvil táctil | ❌ | La entrada ignora el táctil a propósito | src/input.js |

---

## e) Riesgos para el plan

### Rendimiento (MacBook Air Intel de 8 GB, Iris Plus)

- El margen es casi nulo. Último banco guardado: 28-36 ms por fotograma (unos 30 fps). Ese banco es de 2026-11-23 y el juego ha crecido desde entonces.
- Regla del proyecto: nada nuevo puede costar más de unos 0,5 ms por fotograma (docs/planes/GUIA.md).
- Ya se ha perdido el contexto WebGL en la plaza (unos 205 MB de VRAM). 20 personas cuestan +8,8 ms.
- Rapier (WASM, 1-2 MB) en el cliente y en el Chrome del servidor, en la misma máquina, suma CPU y memoria. Debería cargarse solo al conducir (import dinámico) y simular solo cerca de los jugadores.
- Un coche a 17-25 m/s cruza un trozo en menos de 1 s. El detalle llega a unos 48 m y se monta con 3-7 ms por fotograma: se verían huecos o tirones.
- Cada luz extra (faros, linternas) encarece todos los materiales. Hoy hay 6 luces de punto compartidas.
- Posproceso (bloom, SSAO, SSR) cuesta varios ms en una gráfica integrada.
- WebGPU es casi rehacer el motor gráfico: subir three a r167 o más y reescribir 57 onBeforeCompile, 16 ShaderMaterial y 14 parches de ShaderChunk.
- Más fauna y bandadas necesitan instancias o LOD.
- Voces IA: miles de frases en dos idiomas o un TTS en red (coste, latencia, privacidad). Las muestras ocupan memoria.

### Sincronización

- La física hoy es local y solo viajan las órdenes. Con Rapier hay que decidir quién simula (el conductor o quien lleva el mundo) y mandar posición, giro y velocidad a más de 10 Hz, con interpolación con búfer. Eso no existe.
- El protocolo es JSON + base64 sin compresión, y el relay copia cada mensaje a cada jugador. Más estado a 20-30 Hz multiplica el tráfico por el túnel.
- Un vehículo nuevo debe copiar el patrón del carro (d.pushed + barrow.arbitrate), no el de la barca (desamarrar local, con carrera).
- Clima por regiones o que cambie durante el día debe seguir siendo determinista o ir por red. Afecta a cultivos, cuerpo, caza y música.
- Día y noche según estación y latitud cambia isNight y darkness, de los que dependen rutinas, ley, caza, música y luces.
- NPC que se apartan de vehículos: las rutinas son puras y todos las calculan igual. La reacción debe ser solo visual o arbitrada.
- Precios que bajan al vender mucho: hay que guardar lo vendido por NPC y por día, y sincronizarlo. Hoy vender es local.
- Licencias, recompensa por región y cazarrecompensas cambian el registro 'law' (uno por jugador, solo del anfitrión).
- Las pruebas de dos jugadores existen pero no se pasan antes de publicar, y el mundo del servidor se actualiza solo al publicar.

### Arquitectura

- Mundo 2.5D: los colliders son huellas 2D. Rapier necesitaría colliders 3D sacados de ellos, de los cavados y de los niveles, y mantenerlos al día por red.
- Coordenadas de hasta ±32.768 m con costura y polos. Un motor en float32 necesita un origen local que se mueva.
- Dos sistemas de colisión a la vez (collide 2D y Rapier) son fuente de errores.
- Cañones y depresiones obligan a tocar reliefOf, que comparten el hilo principal, los workers, sitios, caminos y el servidor. Mueve aldeas y caminos de partidas existentes, obliga a regenerar homeroads.js y a invalidar la caché de relieve. La malla de alturas no permite paredes verticales.
- "Interiores cargados por cercanía" choca con que los edificios son piezas dentro del mundo. Interiores aparte romperían la construcción libre, la red por trozos y las luces por habitación.
- El guardado es un blob entero. Más vehículos y objetos físicos lo hacen crecer. Pasar a guardado por trozo o base de datos toca accounts.js, server.js y multijugador.py, y el relay no tiene la llave a propósito.
- Moneda con céntimos: hay precios enteros repartidos en muchos archivos (economy, bizrules, lawrules, surgeon, houseplans, horsebreeds, board, missions, huntcode, barber) y game.money ya está guardado. Hace falta migrar partidas.
- Dependencia de CDN: three ya viene de jsDelivr. Rapier y GLTFLoader suman puntos de fallo.
- Marca real de vehículo: puede necesitar licencia, y el arte del juego es procedural.
- Controles reasignables: hay muchas teclas en duro repartidas. Hace falta una capa de acciones.

### Fallos que ya están activos (economía)

Calculado leyendo el código, sin probar en el juego:
- Pan: Rosa y Anselmo lo venden a 70 y lo compran a 121.
- Cerveza: se vende a 45 y se compra a 76. Hidromiel: 90 y 128.
- Aldea de pescadores: sardina a 60 que Rosa paga a 250; trucha a 110 que vale 460.
- Lana fina: 110 en la aldea de pastores y 140 al venderla.
- Causa: lo que pagan sale de una fórmula sobre la receta y no hay tope frente al precio de venta de la tienda.

### Choques entre el plan y lo que ya hay

Cosas que el plan pide **añadir** y ya existen:
- 1 unidad = 1 metro.
- Guardar el mundo cada pocos minutos y al cerrar (falta solo el cierre brusco).
- Ragdoll (existe uno propio; el plan pide Rapier).
- Rutinas por franjas, comer, charlar, reaccionar al jugador.
- Sonidos de caballos y pasos según el suelo.
- Hambre, sed, sueño, temperatura con ropa, ropa que se desgasta y se repara, brújula.
- Alguacil, multas y calabozo.
- Calidad de caza, huellas, cargar presas, cebos, guía de peces, comer y vender pescado.
- Hambre y vínculo del caballo, barbero, identidad de aldeas por bioma, sombras.

Cosas que el plan pide **quitar**:
- La poción de vida existe de verdad: quitarla es posible. Hay que decidir qué hacer con las que ya tienen los jugadores (los ids viejos deben seguir cargando) y retocar la aldea minera y la dificultad.

Cosas que **chocan** con decisiones o reglas ya tomadas:
- "Sin mapa no hay mapa ni minimapa" y "el mapa no marca tu posición": chocan con mucho ya publicado que cuelga del mapa (ruta marcada, blips, tira de brújula, HUD mínimo, pistas, rumores, mapa por satélite).
- "Versión móvil táctil": choca con la regla de que Miniverse es solo para ordenador.
- "Temperatura": hoy no hace daño por decisión del dueño. El plan no pide cambiarlo, pero enfermedades y heridas sí meten daño nuevo.
- "Comprar terrenos": hoy se construye gratis fuera del pueblo. Hay que decidir si se mantiene.
- "Herramientas que rinden peor": las de nivel 1 son infinitas a propósito.
- "Barro y charcos que afecten a la conducción", "faros", "taller", "gasolina": dependen de que exista un vehículo de motor (Fase 1).
- "Ciudad con estrellas" y "policía": no hay ciudad, y la ley actual es un registro único por jugador.
- "Interiores cargados por cercanía": ver arquitectura; hoy ya se entra sin pantalla de carga.
- "Rapier para el ragdoll": sustituiría un sistema que ya funciona y se sincroniza.

---

## Cambios de la Fase 0 (guardado, 2026-12-04)

Lo que se guarda ahora y cuándo, después de los cambios de esta fase.

**Objetos sueltos del suelo** (src/groundsave.js, src/gather.js reset, src/game.js snapshot)
- Antes vivían solo en memoria. Ahora van en la partida como `groundDrops`, y en el mundo compartido son una clave más de SHARED (src/livesync.js). Así entran en el blob del mundo (live.js worldOf) cada vez que se guarda: cada 60 s en el navegador del servidor, cada 3 min en GitHub, con /stop y en las copias de backups/.
- Al volver a abrir el mundo (reinicio del servidor, o la partida de un jugador solo) se ponen otra vez en el suelo, quietos y listos para coger, con el mismo identificador de red (nid). Quien entra después también los ve, porque van en el mundo que se le manda.
- Límites: como mucho 400 (los más nuevos) y cada uno 48 h reales desde que cayó. Quien lleva el mundo quita los caducados al guardar y avisa a los demás, como si alguien los hubiera cogido. Lo que se suelta al morir conserva el tiempo que le quedaba.
- Solo el suelo del mundo: lo de las cuevas sigue sin guardarse (cada cueva es de cada jugador). Un invitado nunca guarda el suelo del mundo compartido en su propia partida (guestSave pone el suyo). Un mundo o una partida de antes, sin la lista: suelo vacío, como antes. Un juego de antes lo ignora y lo vuelve a guardar tal cual.
- Coste medido (página de prueba, unas 3 veces más lenta que el juego): con 400 objetos, guardar 1-2 ms (una vez por guardado), cargar 0,4 ms (una vez), 0,2 ms por fotograma en gather.update y 0,24 ms en dibujarlos. Se dibujan solo los que están a menos de 96 m del jugador (src/three/fx.js updateDrops; antes se dibujaban todos los de la escena). El modelo 3D de cada clase de objeto se hace una vez y se guarda (fx.dropMesh): cada objeto del suelo es una copia que comparte su geometría, así que alejarse y volver no crea geometrías nuevas (medido: 36 objetos colocables, 6 idas y vueltas, 542 geometrías antes y después; volver cuesta 2,8-3,7 ms en un fotograma de la página de prueba, antes se volvían a construir). Sin objetos: 0,003-0,013 ms. La lista ocupa unos 33 KB con 400.
- `?drops=0`: ni se guardan ni se recuperan, como antes.

**GitHub no bloquea los guardados** (src/github.js timedFetch, src/accounts.js)
- Toda petición a GitHub tiene un tiempo máximo (AbortController), en dos partes. Hasta que empieza la respuesta: 30 s, más 1 s por cada 25 KB que se suben (unos 200 kbit/s, lo de una línea lenta: un mundo de 1 MB, 70 s; uno de 10 MB, unos 7 min). Mientras llega la respuesta: 30 s sin que llegue nada (una descarga grande por una línea lenta no se corta mientras avanza). Pasado cualquiera de los dos, falla como «sin conexión» y el siguiente guardado lo vuelve a intentar.
- Las subidas van en su propia cola. Un guardado local (IndexedDB del navegador del servidor, la copia para backups/ y la partida de cada jugador) ya no espera a que acabe una subida lenta o colgada. Medido con una subida colgada: el guardado local siguiente tardó 2-68 ms, y la subida falló sola a los 30,1 s.
- Mientras hay una subida en marcha, los guardados automáticos no ponen otra en cola. Las pedidas (/stop, /save-all, salir) sí, detrás de ella.

**Cierre brusco del servidor** (multijugador.py)
- Las copias de backups/ (y ops.json, la lista blanca, los vetos, los ajustes y los secretos) se escriben primero en un archivo aparte, se pasan al disco (fsync) y luego se cambia el nombre, y también se pasa al disco la carpeta. Un corte de luz no deja una copia a medias.
- El relay recibe el mundo cifrado cada vez que el servidor guarda (cada 60 s), pero solo escribe una copia cada 15 min. Ahora recuerda la última que no escribió. Con un segundo Ctrl+C, o si Python falla (atexit), la escribe en backups/ antes de salir. Lo que se pierde en ese caso baja de hasta 15 min a como mucho 60 s. Con SIGKILL o un apagón no se puede hacer nada; ahí siguen valiendo IndexedDB (60 s) y GitHub (3-4 min). Mientras se vuelve a una copia (/restore), no se escribe.

**Sitio para los vehículos** (src/world/vehiclerec.js)
- Decidido: los vehículos van en el trozo del mundo donde están, como las barcas (`d.boats`) y las carretillas y carros (`d.pushed`). Es `d.vehicles[id] = { k, x, y, a, f, dm, o, by }`: k es el tipo (el id de src/brands.js, 'offroad'; nunca el nombre de la marca), a el giro, f la gasolina en centilitros enteros, dm los daños de 0 a 1000, o el dueño y by quién conduce. Lo que añada una versión más nueva se guarda tal cual.
- Así se guarda con el mundo y viaja a los demás jugadores con los cambios de los trozos (una operación por vehículo, nunca la capa entera). Un cambio de esa capa no vuelve a construir el trozo (live.js applyChunk). Comprobado: un vehículo sobrevive al cifrado y al reinicio del mundo con todos sus campos, pasa de un trozo a otro y quien lleva el mundo acepta el de un invitado.
- Para la Fase 1 queda: la posición en marcha va con el estado del conductor (muchas veces por segundo), y el registro del trozo se escribe al parar o cada pocos segundos. El arbitraje de `by` es como el de `d.pushed` en src/barrow.js.

**Qué se guarda ahora, resumido**

| Qué | Dónde | Cuándo |
|---|---|---|
| Construcciones, suelo, cultivos, cofres, barcas, carros, carretillas, vehículos (sitio listo) | Trozos del mundo (deltas) | 60 s local, 3-4 min GitHub, 15 min backups/, al cerrar |
| Objetos sueltos del suelo del mundo (hasta 400, 48 h) | `groundDrops` en SHARED | Igual que el mundo |
| Lo de todos (animales, granja, ley, misiones…) | SHARED | Igual que el mundo |
| Última copia si el relay se cierra de golpe (segundo Ctrl+C, fallo de Python) | backups/ | Al salir (como mucho 60 s de antigüedad) |
| Sigue sin guardarse | — | Fauna salvaje y criaturas (se regeneran), objetos sueltos dentro de las cuevas, la barca mientras alguien rema, el caballo montado por un invitado |
