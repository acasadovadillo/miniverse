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

## FASE 0 — Base técnica · **EN CURSO**

- [x] 1 unidad = 1 metro (ya existe: src/world/ground.js, src/entities.js; casilla = 1 m, alturas en metros)
- [ ] Motor de físicas (Rapier)
  - [ ] Decidir dónde se simula en multijugador (conductor o quien lleva el mundo) y qué estado viaja
  - [ ] Cargarlo con import dinámico y en un Worker, solo al usarlo; nunca en el servidor si no hace falta
  - [ ] Origen local que se mueva con el jugador (coordenadas de ±32.768 m y costura del planeta)
  - [ ] Colliders 3D sacados de los actuales 2D (src/physics.js), de los cavados (d.dig) y de los niveles (d.lvl)
  - [ ] Medir el coste con una prueba ligera (ms por fotograma) antes de seguir
  - [ ] Para vehículos
  - [ ] Para objetos
  - [ ] Ragdoll 🟡 — ya hay uno propio Verlet que funciona (src/three/ragdoll.js). Falta: decidir si se pasa a Rapier, que choque con vehículos y que su estado final coincida en todos los juegos
- [ ] Revisar y arreglar la sincronización multijugador 🟡 — el sistema existe y es amplio (src/live.js, src/livesync.js). Falta:
  - [ ] Cofres con candado o arbitraje: hoy gana el último que escribe (src/ui/chest.js)
  - [ ] Coger objetos del suelo arbitrado, y avisar cuando se coge solo una parte (src/gather.js:274)
  - [ ] Desamarrar la barca arbitrado por quien lleva el mundo (src/crew.js:121-136)
  - [ ] Margen de reconexión: hoy un corte breve saca al invitado al menú (src/live.js lost())
  - [ ] Interpolación con búfer y marcas de tiempo; extrapolación para lo rápido
  - [ ] Que el anfitrión sepa dónde está un caballo montado por un invitado
  - [ ] 'herd' solo cuando cambia (hoy 5 Hz siempre)
  - [ ] Validar en el anfitrión lo que entra en cofres y similares
  - [ ] Relay: límite de cola por receptor
  - [ ] Pasar las pruebas de dos jugadores (pruebas.js) antes de publicar cambios de red
- [x] Guardar el mundo cada pocos minutos (ya existe: src/server.js 60 s en IndexedDB, src/accounts.js 3 min a GitHub, multijugador.py copias cada 15 min)
- [ ] Guardar al cerrar el servidor 🟡 — ya guarda con /stop, Ctrl+C, SIGTERM y SIGHUP (multijugador.py stop_signal). Falta:
  - [ ] Que un fallo de Python o un segundo Ctrl+C intenten guardar antes de salir (o guardar más a menudo)
  - [ ] fsync al escribir las copias
  - [ ] Timeout en las subidas a GitHub (src/github.js) para que no bloqueen los guardados locales
- [ ] Qué se guarda
  - [x] Construcciones (ya existe: src/world/scenes.js, capas por trozo)
  - [x] Cultivos (ya existe: src/farm.js y 'farm' en SHARED)
  - [ ] Objetos 🟡 — cofres y lo colocado sí. Falta guardar los objetos sueltos del suelo (src/gather.js drops)
  - [x] Vehículos y dónde están aparcados (ya existe: d.boats, d.pushed, d.barrow; src/barrow.js, src/cart.js)
    - [ ] Falta: la barca mientras alguien rema y el caballo montado por un invitado
  - [ ] Estado físico de vehículos y objetos cuando haya Rapier
- [ ] "En archivo o base de datos" 🟡 — hoy es un blob cifrado entero (IndexedDB + GitHub + copias). Estudiar guardado por trozos cambiados y compresión, sin dar la llave al relay

## FASE 1 — Primer vehículo · **EN CURSO**

- [ ] Pick-up o todoterreno conducible
  - [ ] Copiar el patrón del carro: tipo en VEHICLES (src/carry-items.js), aparcado como mueble libre, en marcha como registro d.pushed arbitrado (src/barrow.js)
  - [ ] No copiar el patrón de subir a la barca (tiene carrera)
- [ ] Marca real en el archivo de configuración de marcas; revisar licencia
- [ ] glTF ligero con ruedas separadas (añadir GLTFLoader al importmap; hoy no hay addons)
- [ ] Suspensión y comportamiento creíble en tierra, cuestas y arena 🟡 — ya hay tipos de suelo y pendientes para caballo y carro (src/horseride.js GROUND, cartStep). Falta la suspensión y la tracción del coche
- [ ] Vista 3ª persona 🟡 — ya hay cámara al hombro que se aleja montado (src/three/engine.js shoulder()). Falta cámara de persecución según velocidad
- [ ] Vista 1ª (cabina) 🟡 — ya hay primera persona desde la cabeza. Falta la cabina
- [ ] Giro y acelerador suavizados con teclado 🟡 — el estilo de src/horseride.js sirve de base. Falta el modelo del coche (marchas, freno, volante)
- [ ] Gasolina: depósito y consumo
- [ ] Daños sencillos (abolladuras)
- [ ] Sonido de motor según revoluciones (síntesis Web Audio, como el resto del audio)
- [ ] Sincronizado 🟡 — el patrón existe. Falta: mandar posición más a menudo que cada 4 s / 3 m y extrapolar a 20 m/s
- [ ] Guardado (posición, gasolina, daños, dónde está aparcado)
- [ ] Carga del mundo a velocidad de coche: medir y, si hace falta, bajar detalle o velocidad conduciendo

## FASE 2 — Mundo vivo

- [ ] Relieve más realista
  - [ ] Montañas 🟡 — hay montañas de hasta unos 25 m (src/world/biomes.js reliefOf). Falta altura y forma
  - [ ] Depresiones 🟡 — solo fondos de agua. Faltan cuencas secas y mesetas
  - [ ] Cañones y desfiladeros (la malla de alturas no permite paredes verticales: hace falta otra geometría)
  - [ ] Al cambiar el relieve: regenerar homeroads.js, invalidar la caché de relieve y comprobar que las partidas viejas no pierden sus construcciones
- [ ] Clima más realista
  - [ ] Más tipos de clima 🟡 — hay 7 (src/time.js WEATHER). Faltan clima por región o bioma, granizo, aguanieve, cambios durante el día; debe seguir siendo determinista o ir por red
  - [ ] Arco iris tras la lluvia
  - [ ] Barro y charcos que afecten a la conducción 🟡 — el suelo se moja y el caballo va lento en pantano o tierra labrada. Faltan charcos y que la lluvia cambie el agarre
  - [ ] Faros de noche (más luces dinámicas: cuidar el rendimiento; hoy hay 6 compartidas)
- [ ] Día y noche más realistas 🟡 — hay hora por longitud y estaciones. Falta que la duración del día cambie con estación y latitud, y fases de la luna. Revisar todos los usos de isNight y darkness
- [ ] Rutinas de NPC complejas
  - [x] Horarios por franjas (ya existe: src/routines.js, src/neighbors.js)
  - [ ] Trabajar 🟡 — van a su puesto y atienden. Falta la animación de oficio
  - [x] Comer (ya existe: src/routines.js, src/three/routine3d.js)
  - [x] Charlar entre ellos (ya existe: src/chatter.js)
  - [x] Reaccionar al jugador (ya existe: src/social.js, src/remarks.js, src/stealth.js)
  - [ ] Reaccionar a vehículos (sin romper que las rutinas son iguales en todos los juegos)
- [ ] Sonidos que faltan
  - [ ] Esqueletos
  - [ ] Slimes (y murciélagos)
  - [x] Caballos (ya existe: src/audio.js neigh, snort, hooves)
  - [ ] Otras entidades 🟡 — faltan vaca, oveja, cabra, cerdo, gallina, pato, cisne, zorro y conejo
  - [x] Pasos según el suelo (ya existe: src/audio.js STEPS) — falta que suenen los de otros jugadores y NPC
- [ ] Voces IA por personaje (hoy hay murmullo sintetizado: src/social.js voice). Decidir pregrabado o TTS, en dos idiomas
- [ ] Entrar en todos los edificios 🟡 — casas, taberna, capilla, cuartel, clínica y casas de aldea ya se recorren sin pantalla de carga, con muebles compartidos (src/world/blueprints.js). Falta: comprobar todas las puertas, interior del barco varado, y decidir si hace falta otro sistema de interiores (choca con la construcción libre y la red por trozos)

## FASE 3 — Supervivencia y economía

- [ ] Objetos con físicas reales
  - [ ] Soltar y coger en cualquier sitio 🟡 — Q suelta con rebote (src/gather.js throwOut). Falta: físicas y que lo soltado se guarde en el mundo
  - [ ] Que se rompan según material y fuerza
- [ ] Economía realista
  - [ ] Arreglar ya la reventa con ganancia (pan, cerveza, hidromiel, sardina y trucha de la aldea, lana fina): lo que paga un NPC nunca más de lo que cobra
  - [ ] Moneda parodia con céntimos (nombre en el archivo de configuración; dinero en céntimos enteros; migrar game.money de las partidas)
  - [ ] Precios reales
  - [ ] Cada NPC compra lo que tiene sentido 🟡 — ya pasa en los negocios del jugador (src/bizrules.js). Falta en las tiendas de vecinos (src/ui/shop.js)
  - [ ] Pagan menos si les vendes mucho de lo mismo (guardar lo vendido por NPC y día, sincronizado)
  - [ ] Trabajos fijos 🟡 — hay 3 trabajos con guion y el tablón (src/missions.js, src/board.js). Faltan trabajos con jornal: ayudar al pescador, repartos
- [ ] Supervivencia realista
  - [x] Hambre (ya existe: src/combat.js)
  - [x] Sed (ya existe: src/needs.js)
  - [x] Sueño (ya existe: src/needs.js, src/rest.js)
  - [x] Temperatura por bioma y hora, ropa que abriga o refresca (ya existe: src/clothing.js). Hoy no hace daño por decisión del dueño
  - [ ] Enfermedades por comida cruda o agua sucia (hace falta agua sucia y un estado de salud guardado y sincronizado)
  - [ ] Heridas que sangran o hacen cojear (hoy solo en animales)
  - [ ] Comida que se estropea 🟡 — solo pescado, filetes y canales (src/freshness.js). Falta el resto, vigilando el coste del repaso de cofres
- [ ] Medicina
  - [ ] Quitar la poción de vida (sigue en src/items.js:305, recetas y aldea minera). Decidir qué pasa con las que ya tienen los jugadores
  - [ ] Vendas, analgésicos, antibióticos, férulas
  - [ ] Médico o farmacia 🟡 — existe Octavio, pero solo hace cirugía estética (src/surgeon.js)
  - [ ] Remedios con plantas
- [ ] Durabilidad
  - [ ] Herramientas 🟡 — se gastan y se reparan en el yunque (src/gather.js, src/crafting.js). Falta que se vea en el modelo y que rindan peor. Decidir si las de nivel 1 siguen siendo infinitas
  - [x] Ropa que se desgasta, abriga menos y se repara (ya existe: src/clothing.js, src/body.js)
  - [ ] La ropa se lava (hoy solo el cuerpo)
- [ ] Mapa de papel como objeto
  - [ ] Sin mapa no hay mapa ni minimapa (choca con ruta, blips, HUD mínimo y pistas: decidir qué se queda)
  - [ ] El mapa no marca tu posición
  - [x] Brújula (ya existe: src/ui/compass.js tira de rumbo). El objeto brújula apunta a casa: falta una que apunte al norte

## FASE 4 — Combate y ley

- [x] Ragdoll (ya existe: src/down.js, src/three/ragdoll.js)
- [ ] Daño por zonas del cuerpo 🟡 — existe solo para animales (src/anatomy.js). Falta en personas
- [ ] Extremidades rotas
- [ ] Cuchillos
- [ ] Armas de fuego
- [ ] Armería (hoy Bruno vende espada, arco y flechas)
- [ ] Licencias: caza, armas, pesca, conducir, navegación
- [ ] Delito por no tener licencia
- [ ] Búsqueda mixta
  - [x] Rural: alguacil, multas, calabozo (ya existe: src/law.js, src/lawrules.js)
  - [ ] Recompensa por región 🟡 — hay una recompensa por jugador para todo el mundo. Falta separarla por regiones y ley en las aldeas
  - [ ] Cazarrecompensas
  - [ ] Ciudad con estrellas (depende de la ciudad de la Fase 7)

## FASE 5 — Fauna, caza, pesca, caballos

- [ ] Más fauna por bioma 🟡 — hay ciervo, jabalí, cisne, lobo y zorro (src/wildlife.js). Playa, desierto, pantano, roca, mar y hielo están vacíos
  - [ ] Conejos salvajes (hoy solo de granja o plaga)
  - [ ] Águilas
  - [ ] Gaviotas
  - [ ] Cangrejos vivos (hoy solo como captura)
  - [ ] Peces visibles nadando (hoy solo como captura)
  - [ ] Delfines
  - [ ] Serpientes
  - [ ] Escorpiones
  - [ ] Monos
  - [ ] Loros
  - [ ] Base para animales que vuelan y que nadan a la vista, con instancias o LOD
- [ ] Caza realista
  - [x] Calidad según cómo cazas (ya existe: src/quality.js)
  - [x] Rastreo de huellas (ya existe: src/tracks.js)
  - [ ] Mejoras con pieles 🟡 — las pieles dan cuero, ropa y alforjas. Faltan bolsas o carcaj mayores y calidad de piel
  - [x] Cargar presas en el vehículo (ya existe: src/carry-items.js; carretilla, carro, caballo, barca). Falta en el coche
- [ ] Pesca
  - [x] Cebos por especie (ya existe: src/fishing.js BAITS)
  - [x] Guía de especies (ya existe: src/nature.js)
  - [ ] Forcejeo 🟡 — se ve y se oye, pero el jugador no controla nada (src/fishing.js). Falta tensión y recogida manual, sincronizado
  - [x] El pescado se come y se vende (ya existe: src/catch.js, src/economy.js)
- [ ] Caballos
  - [x] Sonidos (ya existe: src/audio.js)
  - [ ] Mejor modelo 🟡 — procedural con razas y pelajes (src/three/animals.js)
  - [ ] Respiración 🟡 — solo agotado. Falta en reposo y vaho con frío
  - [ ] Cabeza y orejas 🟡 — la cabeza se mueve; las orejas son fijas
  - [ ] Se asustan con ruidos y vehículos 🟡 — con monstruos, jabalí, lobo y rayos (src/horse.js spookCheck). Faltan otros ruidos y vehículos
  - [x] Hambre y vínculo (ya existe: src/horsecare.js, src/horse.js)

## FASE 6 — Contenido y progresión

- [ ] Taller mecánico: reparar y tunear
- [ ] Daños por partes y averías de vehículos
- [ ] Gasolineras
- [ ] Más ropa 🟡 — hay 22 prendas (src/clothing.js)
- [ ] Tiendas de ropa 🟡 — solo Marta y el telar
- [x] Peinados y barbero (ya existe: src/barber.js, Eusebio)
- [ ] Tatuajes 🟡 — uno facial en el creador o el cirujano (src/three/mh/skin.js). Faltan tatuador y tatuajes en el cuerpo
- [ ] Mercado inmobiliario
  - [ ] Terrenos (decidir qué pasa con construir gratis fuera del pueblo)
  - [ ] Casas en otros pueblos
  - [ ] Pisos
  - [ ] Garaje
  - [ ] Viaje rápido (hoy solo /tp de op)
  - [ ] Alquilar a NPC (lo más cercano: negocio propio, src/business.js)
- [ ] Dar vida a otros pueblos y majadas 🟡 — 1-3 residentes por aldea, sin guardar (src/hamletfolk.js)
  - [x] Identidad por bioma (ya existe: src/world/hamlets.js; oficio, estilo y nombre)
  - [ ] Comercio entre ellos 🟡 — solo un factor fijo de precio y viajeros (src/explore.js, src/travellers.js). Falta oferta y demanda, decidida por quien lleva el mundo
- [ ] Historia principal seria (hoy 6 páginas de lore y trabajos sueltos)
- [ ] Radio en vehículos: emisoras, locutores, anuncios, noticias del mundo, música libre (con bus de audio propio)
- [ ] Más barcos 🟡 — solo la barca de remos (src/crew.js)
- [ ] Menú de opciones
  - [ ] Calidad gráfica 🟡 — solo escala de resolución (src/ui/settings.js). Pasar al menú lo que hoy va por URL
  - [ ] Límite de FPS
  - [ ] Distancia de dibujado
  - [ ] Sensibilidad (src/camera.js SENS es constante)
  - [ ] Controles reasignables (hace falta una capa de acciones sobre src/input.js KEYMAP)
  - [ ] Volúmenes por separado 🟡 — hay general, música y efectos. Faltan voces, ambiente e interfaz

## FASE 7 — Gran salto

- [ ] Renderizador WebGPU (subir three a r167 o más; reescribir los parches GLSL)
- [ ] Materiales realistas 🟡 — PBR con texturas foto
- [x] Sombras (ya existe: src/three/sunshadow.js, src/three/contact3d.js). Falta ajuste de calidad
- [ ] Reflejos 🟡 — el agua refleja el cielo
- [ ] AO 🟡 — solo oclusión horneada en el suelo
- [ ] Bloom
- [ ] Corrección de color 🟡 — curva AgX retocada (src/three/look.js)
- [ ] Niveles de calidad 🟡 — solo escala y ?q=low
- [ ] Ciudad
  - [ ] Deportivos
  - [ ] Policía con estrellas 🟡 — existe la ley de pueblo con nivel de búsqueda (src/law.js)
  - [ ] Tiendas
  - [ ] Tatuador
  - [ ] Pisos
- [ ] Móvil del personaje con mapa y GPS (reutilizar src/route.js y los mapas)
- [ ] Aviones
- [ ] Helicópteros
- [ ] Avionetas
- [ ] Aeródromo

## PARA MÁS ADELANTE

- [ ] Soporte para mando (Gamepad API)
- [ ] Versión móvil táctil — choca con la regla «solo ordenador»; confirmar con el dueño antes de empezar
