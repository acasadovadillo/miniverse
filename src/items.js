// Items (tools, materials, food and things that are placed) and what each thing in the world gives when gathered.
import { defineNames, has, noun, t, fmt, getLang } from './i18n.js';
import { GARMENTS, TEAR, tearMul } from './clothing.js';
import { apagada } from './opciones.js';
import { seedOf } from './cropdata.js';

// The tools are all iron (axe, pick, scythe, hoe and shovel). tier: the level, which the rod and the net also use
export const TIERS = {
  4: { name: 'de hierro', head: '#b8c2ce', power: 3, dur: 250 },   // (dur: the uses it lasts before breaking)
};
const TOOLS = {
  hacha: { name: 'Hacha', desc: 'Tala árboles y corta cactus.' },
  pico: { name: 'Pico', desc: 'Pica rocas, peñascos y vetas.' },
  guadana: { name: 'Guadaña', desc: 'Siega arbustos y matojos de un tajo.' },
  azada: { name: 'Azada', desc: 'Labra la tierra para sembrar.' },
  pala: { name: 'Pala', desc: 'Cava un bloque de tierra donde apuntes y se lo queda; el siguiente clic lo suelta donde quieras (rellena un hoyo o hace un montón).' },
};

export const ITEMS = {
  madera: { name: 'Madera', desc: 'Troncos para construir y fabricar.' },
  piedra: { name: 'Piedra', desc: 'Para construir, y para hacer hornos.' },
  fibra: { name: 'Fibra', desc: 'Hebras vegetales para cuerdas y telas.' },
  carbon: { name: 'Carbón', desc: 'Combustible para el horno. También se hace quemando madera en el horno.' },
  cobre: { name: 'Mineral de cobre', desc: 'Sale de rocas y peñascos. En el horno se funde.' },
  hierro: { name: 'Mineral de hierro', desc: 'Sale de los peñascos. En el horno se funde.' },
  oro: { name: 'Mineral de oro', desc: 'Sale de algunos peñascos. En el horno se funde.' },
  bellota: { name: 'Bellota', desc: 'Semilla de roble: plántala en la hierba y en unos días tendrás un árbol.', sapling: 'oak' },
  pina: { name: 'Piña', desc: 'Semilla de pino: se planta en la hierba. Tostada, sus piñones están ricos.', sapling: 'pine' },
  tablas: { name: 'Tablas', desc: 'Madera cortada, lista para fabricar.' },
  cuerda: { name: 'Cuerda', desc: 'Fibra trenzada. Sujeta las cabezas de las herramientas.' },
  tela: { name: 'Tela', desc: 'Tejida en el telar con fibra.' },
  lingote_cobre: { name: 'Lingote de cobre', desc: 'Para el yunque, la cocina y la armadura de cobre.' },
  lingote_hierro: { name: 'Lingote de hierro', desc: 'Para las herramientas y la armadura de hierro, en el yunque.' },
  lingote_oro: { name: 'Lingote de oro', desc: 'Para la espada y la armadura de oro.' },
  // Food (food: how much it nourishes; hungerOf turns it into half drumsticks of hunger)
  coco: { name: 'Coco', desc: 'Se cogen de las palmeras con E (vuelven a salir a los 3 días) o talándolas. Cuesta abrirlo, pero merece la pena.', food: 12, thirst: 8 },   // (thirst: on a beach or an island all the water is salt, and palms keep you alive)
  manzana: { name: 'Manzana', desc: 'Crujiente y dulce.', food: 15 },
  bayas: { name: 'Bayas', desc: 'Un puñado de bayas silvestres.', food: 8 },
  pulpa: { name: 'Pulpa de cactus', desc: 'Jugosa, aunque pincha un poco.', food: 10, thirst: 4 },
  manzana_asada: { name: 'Manzana asada', desc: 'Caliente y con canela imaginaria.', food: 30 },
  mermelada: { name: 'Mermelada de bayas', desc: 'Un tarro entero. No preguntes de dónde ha salido el tarro.', food: 35 },
  coco_tostado: { name: 'Coco tostado', desc: 'Huele a playa.', food: 28 },
  pinones: { name: 'Piñones tostados', desc: 'Pequeños pero llenan.', food: 18 },
  pan_bellota: { name: 'Pan de bellota', desc: 'Denso, rústico y muy de pueblo.', food: 25 },
  estofado: { name: 'Estofado de cactus', desc: 'La especialidad del desierto. Quita el hambre para rato.', food: 50, thirst: 2 },
  // Things that are placed in the world (place: workstation, furniture or something flat on the ground)
  banco: { name: 'Banco de carpintero', desc: 'Estación: muebles y otras estaciones.', place: 'station' },
  cantero: { name: 'Mesa de cantero', desc: 'Estación: con ella cerca se construye lo de piedra (suelos, muros, muretes, caminos, el hogar y el horno).', place: 'station' },
  horno: { name: 'Horno', desc: 'Estación: funde minerales en lingotes y hace carbón.', place: 'station' },
  yunque: { name: 'Yunque', desc: 'Estación: herramientas de hierro, armaduras y espadas.', place: 'station' },
  telar: { name: 'Telar', desc: 'Estación: teje fibra en tela.', place: 'station' },
  cocina: { name: 'Cocina', desc: 'Estación: platos que quitan mucha más hambre.', place: 'station' },
  silla: { name: 'Silla', desc: 'Para sentarse a admirar lo talado. Mirando a una mesa, se mete debajo.', place: 'furniture' },
  mesa: { name: 'Mesa', desc: 'Una mesa robusta de tablas. Las sillas que la miran se meten debajo.', place: 'furniture' },
  mesa_grande: { name: 'Mesa grande', desc: 'De comedor, para toda la familia. Al ponerla, V cambia el tamaño: 2×1, 2×2, 3×1 o 3×2 (y R la gira). Las sillas que la miran se meten debajo.', place: 'furniture' },
  alfombra: { name: 'Alfombra', desc: 'Da un toque hogareño a cualquier rincón. En el telar se teje de cinco tamaños (de 1×1 a 3×4; cuanto más grande, más cuesta); los muebles van encima.', place: 'rug' },
  alfombra_persa: { name: 'Alfombra persa', desc: 'Azul, con un medallón rojo en el centro y cenefa. En el telar se teje de cinco tamaños (de 1×1 a 3×4).', place: 'rug' },
  alfombra_rayas: { name: 'Alfombra de rayas', desc: 'Tejida a franjas de colores, con flecos. En el telar se teje de cinco tamaños (de 1×1 a 3×4).', place: 'rug' },
  alfombra_rombos: { name: 'Alfombra de rombos', desc: 'Lana cruda con rombos verdes y rojos. En el telar se teje de cinco tamaños (de 1×1 a 3×4).', place: 'rug' },
  alfombra_trenzada: { name: 'Alfombra trenzada', desc: 'Ovalada, de trenzas de tela en espiral. En el telar se teje de cinco tamaños (de 1×1 a 3×4).', place: 'rug' },
  cama: { name: 'Cama', desc: 'Para dormir en tu propia casa, donde la construyas.', place: 'furniture' },
  estanteria: { name: 'Estantería', desc: 'Llena de libros que nadie ha leído.', place: 'furniture' },
  maceta: { name: 'Maceta', desc: 'Flores que no hay que regar. Bueno, un poco.', place: 'furniture' },
  lampara: { name: 'Lámpara', desc: 'Da luz de noche.', place: 'furniture' },
  candelabro: { name: 'Candelabro de techo', desc: 'Seis velas en un aro de hierro: se cuelga del techo (solo bajo techo) y se apaga y enciende con E.', place: 'flat' },
  vela: { name: 'Vela', desc: 'Una luz pequeña para la mesa o la mesilla. Se apaga y se enciende con E.', place: 'furniture' },
  antorcha: { name: 'Antorcha', desc: 'Luz barata para la noche, las cuevas y los sustos.', place: 'furniture' },
  cofre: { name: 'Cofre', desc: 'Guarda 18 montones de cosas. Ábrelo con E.', place: 'furniture' },
};
// ---------- Huerto, animales y pesca (fase 6) ----------
// Crops. seasons: when they do well in the village (0 spring … 3 winter): what Rosa sells and the seeds say; whether they
// grow or die is the weather's (cropdata.js, fieldclimate.js). days: days of good weather to ripen; regrow: to give again
export const CROPS = {
  nabo: { name: 'Nabo', seasons: [0, 2], days: 4, color: '#f0e8f0', leaf: '#5aa842', food: 12, price: 35 },
  fresa: { name: 'Fresa', seasons: [0], glass: [3], days: 6, regrow: 3, color: '#e83a4a', leaf: '#4a9a3a', food: 10, price: 40 },
  zanahoria: { name: 'Zanahoria', seasons: [0, 2], days: 5, color: '#f08a2a', leaf: '#6ab84a', food: 14, price: 40 },
  tomate: { name: 'Tomate', seasons: [1], days: 7, regrow: 3, color: '#e04a2a', leaf: '#3f8a32', food: 14, price: 45 },
  maiz: { name: 'Maíz', seasons: [1], days: 8, color: '#f0d040', leaf: '#5a9a3a', food: 12, price: 50 },
  trigo: { name: 'Trigo', seasons: [0, 1, 2], glass: [3], days: 4, color: '#e0b850', leaf: '#a8a040', price: 25 },
  calabaza: { name: 'Calabaza', seasons: [1], days: 9, color: '#e8822a', leaf: '#4a8a3a', food: 20, price: 120 },
  // (their names and texts, in the language files; the ids are English from here on: cropdata.js seedOf. seed: what Rosa asks
  // for one, if not half the price of what it gives: a cabbage is one head from a seed as small as a pinhead)
  potato: { seasons: [0, 1], days: 6, color: '#c4a060', leaf: '#4c7a38', food: 5, price: 25 },
  broad_bean: { seasons: [2, 3, 0], days: 6, color: '#86ac48', leaf: '#6a8f62', food: 8, price: 30 },
  cabbage: { seasons: [0, 2, 3], days: 7, color: '#a8c47c', leaf: '#5e8a66', food: 14, price: 45, seed: 15 },
  garlic: { seasons: [2, 3], days: 8, color: '#ebe4d8', leaf: '#86a45a', food: 3, price: 35 },
};
for (const [id, c] of Object.entries(CROPS)) {
  if (!c.name) {
    const seed = { seed: id }, crop = { food: c.food };
    Object.assign(ITEMS, defineNames({ [seedOf(id)]: seed }, 'item', ['name']), defineNames({ [id]: crop }, 'item'));
    Object.defineProperty(seed, 'desc', { get: () => t('item.seed.desc', { seasons: fmt.list(c.seasons.map(s => t('nature.season.' + s))), days: c.days }), enumerable: true });
    continue;
  }
  ITEMS[seedOf(id)] = { name: `Semillas de ${c.name.toLowerCase()}`, seed: id };
  Object.defineProperty(ITEMS[seedOf(id)], 'desc', { get: () => { const said = l => fmt.list(l.map(s => t('nature.season.' + s))); return t('item.seed.sow', { seasons: said(c.seasons), days: c.days }) + (c.glass ? ` ${t('item.seed.glass', { seasons: said(c.glass) })}` : ''); }, enumerable: true });
  ITEMS[id] = { name: c.name, desc: c.food ? 'Recién cogido del huerto.' : 'Para hacer harina y pan.', food: c.food };
}
Object.assign(ITEMS, {
  semilla_manzano: { name: 'Semilla de manzano', desc: 'Plántala en la hierba: en unos días tendrás un manzano que da manzanas.', sapling: 'fruit' },
  regadera: { name: 'Regadera', desc: 'Riega la tierra labrada. Se llena en cualquier agua.', tool: 'regadera', tier: 1, stack: 1 },
  cana: { name: 'Caña de pescar', desc: 'Apunta al agua y haz clic para lanzar. Mira el corcho: cuando el pez se lo lleve, clic otra vez.', tool: 'cana', tier: 1, stack: 1, dur: 80 },
  cana_fibra: { name: 'Caña de fibra', desc: 'Más ligera y sensible: los peces pican antes y da algo más de tiempo.', tool: 'cana', tier: 2, stack: 1, dur: 160 },
  abono: {},   // (its name and text: GARDEN_ITEMS, below)
  aspersor: { name: 'Aspersor', desc: 'Riega solo cada mañana las 8 casillas de alrededor.', place: 'furniture' },
  gallinero: { name: 'Gallinero', desc: 'Casa grande para hasta 4 gallinas o patos. Con E: la puerta y asignarle animales. Con la puerta cerrada, se quedan dentro.', place: 'furniture' },
  establo: { name: 'Establo', desc: 'Casa grande para hasta 4 vacas, ovejas, cabras o cerdos. Con E: la puerta y asignarle animales. Con la puerta cerrada, se quedan dentro.', place: 'furniture' },
  colmena: { name: 'Colmena', desc: 'Las abejas hacen miel cada pocos días (menos en invierno).', place: 'furniture' },
  comedero: { name: 'Comedero', desc: '', place: 'furniture' },   // (its text: below, from the language files)
  huevo: { name: 'Huevo', desc: 'Fresco del gallinero.', food: 8 },
  leche: { name: 'Leche', desc: 'De vaca contenta.', food: 10, drink: true, thirst: 6 },
  lana: { name: 'Lana', desc: 'Suave. En el telar se convierte en tela.' },
  miel: { name: 'Miel', desc: 'Dulce y pegajosa.', food: 15 },
  tortilla: { name: 'Tortilla', desc: 'Con o sin cebolla: el eterno debate.', food: 40 },
  queso: { name: 'Queso', desc: 'Curado en tu propia cocina.', food: 35 },
  pan: { name: 'Pan', desc: 'Recién hecho.', food: 30 },
  tarta_calabaza: { name: 'Tarta de calabaza', desc: 'Quita el hambre y te hace ir más rápido un rato.', food: 60, buff: ['rapido', 120] },
  sopa_verduras: { name: 'Sopa de verduras', desc: 'Durante un rato, trabajar no cansa.', food: 55, thirst: 6, buff: ['incansable', 120] },
  pescado_asado: { name: 'Pescado asado', desc: 'Con un chorrito de limón imaginario.', food: 30 },
  mermelada_fresa: { name: 'Mermelada de fresa', desc: 'Para untar en pan.', food: 40 },
  palomitas: { name: 'Palomitas', desc: 'Pop.', food: 20 },
  tostada_miel: { name: 'Tostada con miel', desc: 'Desayuno de campeones: quita el hambre y da velocidad.', food: 45, buff: ['rapido', 90] },
});
// (the dishes of the winter crops: their names and texts, in the language files)
const WINTER_DISHES = { baked_potato: { food: 25 }, potato_omelette: { food: 60 }, garlic_soup: { food: 45, thirst: 6 }, bean_stew: { food: 75, thirst: 4, buff: ['incansable', 180] } };
Object.assign(ITEMS, WINTER_DISHES);
defineNames(WINTER_DISHES, 'item');
// ---------- The bow (archery.js) ----------
Object.assign(ITEMS, {
  arco: { name: 'Arco', desc: 'Mantén pulsado para tensar y suelta para disparar: cuanto más tenso, más lejos llega y más daña.', bow: true, stack: 1, dur: 200 },
  flecha: { name: 'Flecha', desc: 'Vuela en parábola y se clava. Se recoge del suelo con solo pasar por encima.' },
});
// ---------- The tavern ----------
Object.assign(ITEMS, {
  barra: { name: 'Barra de taberna', desc: 'Madera recia y una jarra siempre a mano. Se une a la de al lado.', place: 'furniture' },
  barril: { name: 'Barril', desc: 'De roble, con su espita.', place: 'furniture' },
  taburete: { name: 'Taburete', desc: 'Alto, para la barra. Siéntate con E.', place: 'furniture' },
  sidra: { name: 'Vaso de sidra', desc: 'De las manzanas del pueblo: fresca y ácida.', food: 10, drink: true, thirst: 6 },
  cerveza: { name: 'Jarra de cerveza', desc: 'Con su espuma. Anselmo dice que la receta es de su abuela.', food: 12, drink: true, thirst: 6 },
  hidromiel: { name: 'Hidromiel', desc: 'Miel fermentada: dulce y traicionera. Un rato de alegría en las piernas.', food: 14, drink: true, thirst: 4, buff: ['rapido', 60] },
});
// ---------- What the animals give when killed (hunt.js) ----------
Object.assign(ITEMS, {
  carne_ave: { name: 'Carne de ave', desc: 'De gallina, de pato o de cisne. Cruda alimenta poco: ásala en la cocina.', food: 8 },
  carne_conejo: { name: 'Carne de conejo', desc: 'Magra y tierna. Cruda alimenta poco: ásala en la cocina.', food: 8 },
  carne_vaca: { name: 'Carne de vaca', desc: 'Un buen trozo. Cruda alimenta poco: ásala en la cocina.', food: 10 },
  carne_cordero: { name: 'Carne de cordero', desc: 'De oveja. Cruda alimenta poco: ásala en la cocina.', food: 10 },
  carne_cabra: { name: 'Carne de cabra', desc: 'Sabor fuerte. Cruda alimenta poco: ásala en la cocina.', food: 10 },
  carne_cerdo: { name: 'Carne de cerdo', desc: 'Con su veta de grasa. Cruda alimenta poco: ásala en la cocina.', food: 10 },
  carne_venado: { name: 'Carne de venado', desc: 'Caza del bosque y del prado. Cruda alimenta poco: ásala en la cocina.', food: 10 },
  carne_jabali: { name: 'Carne de jabalí', desc: 'Caza del bosque. Cruda alimenta poco: ásala en la cocina.', food: 10 },
  pollo_asado: { name: 'Muslo asado', desc: 'Dorado por fuera y jugoso por dentro.', food: 30 },
  conejo_asado: { name: 'Conejo asado', desc: 'Con hierbas del monte imaginarias.', food: 28 },
  filete: { name: 'Filete', desc: 'A la brasa, en su punto.', food: 40 },
  cordero_asado: { name: 'Cordero asado', desc: 'Se deshace solo.', food: 36 },
  cabra_asada: { name: 'Cabra asada', desc: 'Curtida, pero con mucho sabor.', food: 34 },
  chuleta: { name: 'Chuleta de cerdo', desc: 'Con la grasita crujiente.', food: 36 },
  venado_asado: { name: 'Venado asado', desc: 'Plato de cazador: llena para rato.', food: 40 },
  jabali_asado: { name: 'Jabalí asado', desc: 'Plato de cazador: llena para rato.', food: 40 },
  piel: { name: 'Piel', desc: 'De un animal. En el telar, dos pieles se curten en cuero.' },
  cuero: { name: 'Cuero', desc: 'Piel curtida: para botas, alforjas y sillones.' },
  hueso: { name: 'Hueso', desc: 'En el banco se muele en abono.' },
  // Wild flowers (picked in the meadow; see gen.js): to give away, sell or for the journal's collection
  margarita: { name: 'Margarita', desc: 'Blanca, de botón amarillo. Sale en manchas por la pradera, de la primavera al otoño.', flower: true },
  diente_leon: { name: 'Diente de león', desc: 'Amarillo; al madurar se vuelve una bola de vilanos que se lleva el viento.', flower: true },
  manteca: { name: 'Manteca', desc: 'Grasa de cerdo. En el banco se hacen velas con ella.' },
  asta: { name: 'Asta de ciervo', desc: 'Un trofeo: se vende bien.' },
  colmillo: { name: 'Colmillo de jabalí', desc: 'Un trofeo: se vende bien.' },
});
// ---------- Farm, second part: more animals, young, hay, cheese dairy, horses and pets ----------
Object.assign(ITEMS, {
  huevo_pato: { name: 'Huevo de pato', desc: 'Más grande que el de gallina, y con más sabor.', food: 10 },
  huevo_oro: { name: 'Huevo de oro', desc: 'Solo lo pone un ave muy, muy feliz. Vale una fortuna.' },
  plumas: { name: 'Plumas', desc: 'De pato: suaves y calentitas.' },
  leche_cabra: { name: 'Leche de cabra', desc: 'Para hacer queso de cabra en la quesera.', food: 10, drink: true, thirst: 6 },
  nata: { name: 'Nata', desc: 'La da una vaca o una cabra muy contenta. En la quesera se bate en mantequilla.', food: 12 },
  mantequilla: { name: 'Mantequilla', desc: 'Para untar, o para cocinar platos más ricos.', food: 20 },
  queso_cabra: { name: 'Queso de cabra', desc: 'Curado en la quesera: fuerte y cremoso.', food: 40 },
  lana_fina: { name: 'Lana fina', desc: 'De una oveja o un conejo muy cuidados: se vende muy bien.' },
  angora: { name: 'Pelo de angora', desc: 'Del conejo. En el telar se hace fieltro.' },
  fieltro: { name: 'Fieltro', desc: 'Tela gruesa de angora: abriga mucho.' },
  trufa: { name: 'Trufa', desc: 'La encuentran los cerdos hozando al aire libre. Muy cara.', food: 15 },
  heno: { name: 'Heno', desc: 'Hierba seca. Con un silo, al segar se guarda sola; los animales lo comen cuando no pueden pastar.' },
  cepillo: { name: 'Cepillo', desc: 'Para cepillar a tu caballo cada día: le gusta mucho.' },
  herraduras: { name: 'Herraduras', desc: 'Pónselas a tu caballo: corre más.' },
  alforjas: { name: 'Alforjas', desc: 'Bolsas para el caballo: llevan 9 montones de cosas.' },
  pelota: { name: 'Pelota', desc: 'Lánzala y tu perro te la traerá.', stack: 1 },
  silo: { name: 'Silo', desc: 'Guarda el heno que siegas (hasta 240). Los animales comen de él cuando no pueden pastar.', place: 'furniture' },
  cuadra: { name: 'Cuadra', desc: 'Casa para hasta 2 caballos.', place: 'furniture' },
  conejera: { name: 'Conejera', desc: 'Casa para hasta 4 conejos.', place: 'furniture' },
  caseta: { name: 'Caseta del perro', desc: 'Donde duerme tu perro.', place: 'furniture' },
  cojin: { name: 'Cojín del gato', desc: 'Donde duerme tu gato (cuando no duerme en tu cama).', place: 'furniture' },
  palomar: { name: 'Palomar', desc: 'Envía con una paloma lo que llevas en la mano a otra persona, aunque no esté jugando.', place: 'furniture' },
  incubadora: { name: 'Incubadora', desc: 'Pon un huevo de gallina o de pato: en 4 días sale un polluelo.', place: 'furniture' },
  quesera: { name: 'Quesera', desc: 'Estación: quesos, queso de cabra y mantequilla.', place: 'station' },
  alambique: { name: 'Alambique', desc: 'Estación: destila pociones con carbón, frascos y un ingrediente (miel, bayas, calavera, plumas o amatista).', place: 'station' },
  noria: { name: 'Noria', desc: 'Se pone en un río, cerca de la orilla, y gira con el agua: muele el trigo en harina y cada mañana riega sola la tierra labrada de alrededor (hasta 4 casillas a cada lado).', place: 'station' },
  pozo: { name: 'Pozo', desc: 'Agua para siempre: con la regadera, E o clic en él la llena. Se construye en un hoyo de 5 bloques cavado con la pala, con la mesa de cantero cerca; al desmontarlo, el hoyo queda como estaba.', place: 'furniture' },
  harina: { name: 'Harina', desc: 'Trigo molido en la noria. En la cocina, con dos se hace un pan.' },
  // (the big well: 2 × 2 tiles dug 5 blocks deep; its name and description come from the language files)
  big_well: { place: 'furniture' },
  // (the wheelbarrow: built with B, pushed with E, a chest of 12 stacks and up to 3 big things on it; see barrow.js. Its name
  // and description come from the language files)
  wheelbarrow: { place: 'furniture' },
  // (the horse cart: built with B, a horse put to it with E; 24 stacks and up to 4 big things on its bed; see cart.js)
  cart: { place: 'furniture' },
  // (the stagecoach, as the one that drives between the village and the hamlets (coach.js): built with B and parked, unhitched;
  // its model, three/models.js BUILD.stagecoach)
  stagecoach: { place: 'furniture' },
  // (the barber's chair: tavern furniture, a seat like any other; Eusebio cuts hair in the tavern's, neighbors.js)
  barber_chair: { place: 'furniture' },
  // (the tattooist's: a seat too; with a kit and ink, E on it tattoos yourself, tattooist.js)
  tattoo_chair: { place: 'furniture' },
  // (the chapel's pew, for two: three/chapel3d.js)
  pew: { place: 'furniture' },
  // (a player's business, business.js: the counter, two tiles; the shelf, against a wall; the crate)
  shop_counter: { place: 'furniture' }, display_shelf: { place: 'furniture' }, goods_crate: { place: 'furniture' },
  // (a writing desk, two tiles: the constable's; three/law3d.js)
  desk: { place: 'furniture' },
  // (table games, tablegames.js: the table with its baize; the dice and the box go on a table. tableKit: what one plays with it)
  game_table: { place: 'furniture' }, dice: { tableKit: 'crows' }, tile_box: { tableKit: 'tiles' },
  // (the smugglers' strongbox, missions/strongbox.js: the two halves of Inés's map, tokens of the job (job: its id); the rattle, a
  // lure thrown with the left button; the box once open, a trophy. The strongbox itself is a big thing: carry-items.js)
  map_half_a: { stack: 1, hide: true }, map_half_b: { stack: 1, hide: true },
  // (a drawn treasure map: where it points goes in the item, treasure.js)
  treasure_map: { stack: 1 },
  // (a stranger's errand, strangerjob.js: the letter and the parcel)
  sealed_letter: { stack: 1 }, small_parcel: { stack: 1 },
  // (thrown over a wild horse's neck, wildhorses.js)
  lasso: { stack: 1 }, rattle: { stack: 1, lure: true }, strongbox_open: { place: 'furniture' },
  // (the watchtowers one builds, 9 and 12 m: world/tower.js)
  watchtower: { place: 'furniture' },
  watchtower_tall: { place: 'furniture' },
  bell_tower: { place: 'furniture' },
});
defineNames({ cana: ITEMS.cana, cana_fibra: ITEMS.cana_fibra }, 'item', ['desc']);
defineNames({ treasure_map: ITEMS.treasure_map, sealed_letter: ITEMS.sealed_letter, small_parcel: ITEMS.small_parcel, lasso: ITEMS.lasso }, 'item');
defineNames({ treasure_map: ITEMS.treasure_map, sealed_letter: ITEMS.sealed_letter, small_parcel: ITEMS.small_parcel, lasso: ITEMS.lasso }, 'item', ['desc']);
defineNames({ big_well: ITEMS.big_well, wheelbarrow: ITEMS.wheelbarrow, cart: ITEMS.cart, stagecoach: ITEMS.stagecoach,barber_chair: ITEMS.barber_chair, tattoo_chair: ITEMS.tattoo_chair, pew: ITEMS.pew, watchtower: ITEMS.watchtower, watchtower_tall: ITEMS.watchtower_tall, bell_tower: ITEMS.bell_tower, shop_counter: ITEMS.shop_counter, display_shelf: ITEMS.display_shelf, goods_crate: ITEMS.goods_crate, desk: ITEMS.desk, game_table: ITEMS.game_table, dice: ITEMS.dice, tile_box: ITEMS.tile_box, map_half_a: ITEMS.map_half_a, map_half_b: ITEMS.map_half_b, rattle: ITEMS.rattle, strongbox_open: ITEMS.strongbox_open }, 'item');
// (the saddlebags hold 12 stacks since Plan F, saddlebags.js: their description comes from the language files; with
// ?alforjas=0 they keep 9, and the old text)
if (!apagada('alforjas')) defineNames({ alforjas: ITEMS.alforjas }, 'item', ['desc']);
// ---------- Thirst and diving (docs/planes/gta/PLAN-D-barras-buceo.md §3.2): names and descriptions from the language files ----------
// canteen: the sips it holds when full. The sips left live on the stack as `s.sips` (inventory.js extraOf): a stack
// without them is empty (one just made, bought or from an old save). Never `dur`: the anvil and wearOut treat that as wear.
// thirst: what one quenches, in half-units of 20 (like hunger: thirstOf)
const THIRST_ITEMS = {
  canteen: { stack: 1, canteen: 4 },
  water_jug: { stack: 1, canteen: 10 },
  apple_juice: { food: 4, drink: true, thirst: 10 },
  // (found on the sea bed and at the bottom of lakes: dive.js)
  seashell: { relic: true },
  pearl: { gem: true },
  seaweed: { food: 4, thirst: 1 },
  mussel: { food: 3 },
};
Object.assign(ITEMS, THIRST_ITEMS);
defineNames(THIRST_ITEMS, 'item');
// Fish. What the nature book (nature.js), the neighbours (talktopics.js) and older games read: water (where), seasons (its
// best ones), hours (when it bites most), weather ('lluvia': it likes rain), dif (0..1, how hard: the price and the xp),
// mov (the fight of before), cm (length, smallest to largest of the common ones; a trophy passes it). What the fishing
// model reads (fishwater.js; nothing here is a yes or no but the water and the depth: a pike at noon is rare, not
// impossible): depth [m, m] of the bed under the bobber, temp [°C, °C] of the water it prefers, night (feeds by night),
// base (how common), run (× in its seasons, the salmon's run), bite (how the float tells it: fishing.js BITES), k (kg =
// k × (cm/100)³), pull (how hard it fights for its weight) and bait (what it likes on the hook: an item's id, or 'insect';
// only those with a lure there, spoon or jig, are predators: fishwater.js baitK)
export const FISH = {
  carpa: { name: 'Carpa', water: ['lago', 'estanque', 'pantano'], color: '#b8904a', size: 5, dif: 0.15, mov: 'calmo', cm: [30, 85], depth: [0.4, 5], temp: [14, 26], bite: 'run', k: 14, pull: 1, base: 0.3, bait: { maiz: 2, pan: 1.8, worm: 1.2 } },
  perca: { name: 'Perca', water: ['lago', 'estanque', 'rio'], color: '#7a9a4a', size: 4, dif: 0.25, mov: 'mixto', cm: [15, 45], depth: [0.4, 5], temp: [8, 24], bite: 'dip', k: 13, pull: 1, base: 0.3, bait: { worm: 1.6, insect: 1.5, spoon: 1.4 } },
  trucha: { name: 'Trucha', water: ['rio', 'lago'], seasons: [0, 2, 3], color: '#a88aa0', size: 5, dif: 0.4, mov: 'nervioso', cm: [25, 65], depth: [0.3, 4], temp: [4, 18], bite: 'dip', k: 11, pull: 1.2, base: 0.3, bait: { insect: 2, worm: 1.5, spoon: 1.5 } },
  salmon: { name: 'Salmón', water: ['rio'], seasons: [2], color: '#e0806a', size: 6, dif: 0.5, mov: 'flota', cm: [50, 100], depth: [0.8, 4], temp: [4, 15], bite: 'slam', k: 10, pull: 1.4, base: 0.08, run: 3, bait: { spoon: 2, worm: 1 } },
  lucio: { name: 'Lucio', water: ['lago'], hours: [15, 22], color: '#5a7a4a', size: 7, dif: 0.6, mov: 'nervioso', cm: [50, 120], depth: [1, 5], temp: [6, 22], bite: 'slam', k: 6, pull: 1.2, base: 0.16, bait: { spoon: 2.5, cut_bait: 1.5 } },
  anguila: { name: 'Anguila', water: ['pantano', 'rio'], hours: [19, 5], color: '#4a5a4a', size: 7, thin: true, dif: 0.6, mov: 'mixto', cm: [40, 110], depth: [0.3, 4], temp: [10, 26], night: true, bite: 'taps', k: 1.8, pull: 1.1, base: 0.24, bait: { worm: 1.6, cut_bait: 1.6, rotten_fish: 2 } },
  sardina: { name: 'Sardina', water: ['mar'], color: '#a8c0d8', size: 3, dif: 0.1, mov: 'flota', cm: [10, 22], depth: [1.5, 12], temp: [12, 22], bite: 'dip', k: 8, pull: 0.7, base: 0.34, bait: { pan: 1.5, jig: 1.5, worm: 1.2 } },
  lubina: { name: 'Lubina', water: ['mar'], color: '#8aa0b0', size: 6, dif: 0.4, mov: 'mixto', cm: [30, 80], depth: [1, 8], temp: [10, 22], bite: 'slam', k: 11, pull: 1.2, base: 0.2, bait: { cut_bait: 1.8, spoon: 1.8, jig: 1.5 } },
  pez_globo: { name: 'Pez globo', water: ['mar'], seasons: [1], color: '#e8d080', size: 4, round: true, dif: 0.5, mov: 'flota', cm: [12, 35], depth: [1.5, 12], temp: [18, 28], bite: 'dip', k: 25, pull: 0.8, base: 0.15, bait: { cut_bait: 1.2, worm: 1.2 } },
  cangrejo: { name: 'Cangrejo', water: ['mar'], color: '#d8502a', size: 4, crab: true, dif: 0.3, mov: 'fondo', cm: [8, 25], depth: [0.5, 12], bite: 'taps', k: 150, pull: 0.8, base: 0.2, bait: { cut_bait: 1.8, rotten_fish: 2.2 } },
  pez_hielo: { name: 'Pez de hielo', water: ['hielo'], color: '#c8e8f8', size: 4, dif: 0.45, mov: 'nervioso', cm: [15, 35], depth: [0.3, 10], temp: [0, 8], bite: 'dip', k: 9, pull: 0.9, base: 0.5, bait: { worm: 1.5, cut_bait: 1.3 } },
  siluro: { name: 'Siluro', water: ['rio', 'lago'], weather: 'lluvia', color: '#6a6250', size: 7, whiskers: true, dif: 0.6, mov: 'fondo', cm: [60, 160], depth: [0.9, 5], temp: [14, 28], night: true, bite: 'run', k: 7, pull: 1.3, base: 0.22, bait: { rotten_fish: 2.5, cut_bait: 2, worm: 0.8 } },
  pulpo: { name: 'Pulpo', water: ['mar'], hours: [20, 5], color: '#c86a78', size: 5, octo: true, dif: 0.7, mov: 'fondo', cm: [30, 90], depth: [1.5, 12], temp: [12, 24], night: true, bite: 'taps', k: 4, pull: 1, base: 0.18, bait: { cangrejo: 2, cut_bait: 1.5 } },
  atun: { name: 'Atún', water: ['mar'], seasons: [1], color: '#3a5a8a', size: 7, dif: 0.75, mov: 'nervioso', cm: [50, 130], depth: [6, 13], temp: [17, 26], bite: 'slam', k: 13, pull: 1.5, base: 0.22, bait: { jig: 2.5, cut_bait: 1 } },
  esturion: { name: 'Esturión', water: ['lago'], seasons: [3], color: '#7a8088', size: 7, dif: 0.8, mov: 'mixto', cm: [80, 200], depth: [3, 8], temp: [2, 14], bite: 'run', k: 6, pull: 1.3, base: 0.16, bait: { cut_bait: 1.5, worm: 1.2 } },
  // (Plan R1-2: their names come from the language files)
  tench: { water: ['estanque', 'lago', 'pantano'], color: '#6f7436', size: 5, dif: 0.35, mov: 'calmo', cm: [20, 55], depth: [0.4, 3], temp: [16, 26], bite: 'lift', k: 15, pull: 1.1, base: 0.18, bait: { worm: 1.8, maiz: 1.5, pan: 1.3 } },
  barbel: { water: ['rio'], color: '#a58a52', size: 5, dif: 0.35, mov: 'fondo', cm: [25, 80], depth: [0.5, 3], temp: [10, 24], bite: 'run', k: 10, pull: 1.2, base: 0.2, bait: { worm: 1.6, maiz: 1.4, cut_bait: 1.2 } },
  crayfish: { water: ['rio', 'lago', 'estanque'], color: '#7a4a32', size: 3, crab: true, dif: 0.2, mov: 'fondo', cm: [7, 14], depth: [0.3, 3], temp: [8, 24], night: true, bite: 'taps', k: 120, pull: 0.7, base: 0.14, bait: { rotten_fish: 2.5, cut_bait: 2 } },
  mackerel: { water: ['mar'], seasons: [0, 1], color: '#3f7286', size: 4, dif: 0.25, mov: 'flota', cm: [20, 40], depth: [2, 12], temp: [11, 20], bite: 'dip', k: 9, pull: 1.1, base: 0.22, bait: { jig: 2.5, cut_bait: 1.5 } },
  sea_bream: { water: ['mar'], color: '#b4bcc2', size: 5, dif: 0.4, mov: 'mixto', cm: [20, 55], depth: [1, 8], temp: [14, 24], bite: 'taps', k: 16, pull: 1.2, base: 0.18, bait: { cangrejo: 2, worm: 1.5, cut_bait: 1.2 } },
  squid: { water: ['mar'], hours: [20, 5], color: '#d0a8a0', size: 5, octo: true, dif: 0.45, mov: 'mixto', cm: [15, 45], depth: [3, 12], temp: [12, 20], night: true, bite: 'taps', k: 5, pull: 0.8, base: 0.16, bait: { jig: 2, cut_bait: 0.8 } },
  pez_dorado: { name: 'Pez dorado', water: ['lago', 'rio', 'mar', 'estanque'], rare: true, color: '#f8c030', size: 5, dif: 0.9, mov: 'nervioso', cm: [20, 45], bite: 'dip', k: 12, pull: 1, base: 0 },
};
const NEW_FISH = Object.fromEntries(['tench', 'barbel', 'crayfish', 'mackerel', 'sea_bream', 'squid'].map(id => [id, FISH[id]]));
defineNames(NEW_FISH, 'item', ['name']);
// ---------- Tackle and bait (Plan R1-2, fishing.js): names and descriptions from the language files ----------
// lure: casts a spoon or a jig lasts (counted by fishing.js, log.wear: they stack). landing_net only has to be carried
// (Plan R1-4: the fish trap is dropped in the water, traps.js; the rod rest is placed on the bank, rodrest.js)
const TACKLE_ITEMS = { worm: {}, cut_bait: {}, spoon: { stack: 8, lure: 60 }, jig: { stack: 8, lure: 60 }, landing_net: { stack: 1 }, fish_trap: { stack: 4 }, rod_rest: { place: 'furniture', stack: 4 } };
Object.assign(ITEMS, TACKLE_ITEMS);
defineNames(TACKLE_ITEMS, 'item');
// ---------- The hunt (Plan R3-4, huntcode.js): Paco's deer call, and his old hunting horn to hang on a wall ----------
const HUNT_ITEMS = { deer_call: { stack: 1, call: true }, hunting_horn: { place: 'wall', stack: 4 },
  // (Plan R3-5, predators.js: a wolf's hide, and the pelt rug woven from it at the loom)
  wolf_hide: {}, wolf_rug: { place: 'rug' } };
Object.assign(ITEMS, HUNT_ITEMS);
defineNames(HUNT_ITEMS, 'item');
// ---------- A seal's (reptiles.js): its meat, roasted at the kitchen; its blubber, rendered at the bench into candles, or
// eaten raw in a pinch (little use to the body: nutrition.js FAT) ----------
const SEAL_ITEMS = { seal_meat: { food: 10 }, seal_roast: { food: 38 }, seal_blubber: { food: 3 } };
Object.assign(ITEMS, SEAL_ITEMS);
defineNames(SEAL_ITEMS, 'item');
// ---------- Lamp oil, rendered at the kitchen from a seal's blubber (a good yield) or from lard (a poor one), in a small glass
// bottle; and the clay oil lamp it fills: lit with E it burns a bottle's worth (FIRE_MS / FIRE_FUEL below, kept in d.fire as a
// campfire's), and E on it while it burns tops it up with another ----------
const OIL_ITEMS = { lamp_oil: {}, oil_lamp: { place: 'furniture' }, tinderbox: { stack: 1, dur: 80 } };   // (the tinderbox: flint, steel and char cloth, to light a torch or a lamp in the hand with no fire near; handlamp.js)
Object.assign(ITEMS, OIL_ITEMS);
defineNames(OIL_ITEMS, 'item');
// ---------- The legends' trophies (legendtrophy.js): each legend's hide and head; the head mounted on an oak shield, to hang
// on a wall indoors, and the hide made a rug (2 × 3, its pelt drawn whole: three/models.js peltRug) ----------
const LEGEND_ITEMS = {};
for (const k of ['stag', 'boar']) Object.assign(LEGEND_ITEMS, { [`legend_${k}_hide`]: { stack: 4 }, [`legend_${k}_head`]: { stack: 2 }, [`legend_${k}_mount`]: { place: 'wall', stack: 2, icon3d: true }, [`legend_${k}_rug`]: { place: 'rug', size: [2, 3], stack: 2 } });
Object.assign(ITEMS, LEGEND_ITEMS);
defineNames(LEGEND_ITEMS, 'item');
// ---------- Exploration (phase 8) ----------
Object.assign(ITEMS, {
  amatista: { name: 'Amatista', desc: 'Gema morada de las cuevas (desde el nivel 3).', gem: true },
  esmeralda: { name: 'Esmeralda', desc: 'Gema verde de las cuevas profundas (nivel 5).', gem: true },
  rubi: { name: 'Rubí', desc: 'Gema roja, muy valiosa (nivel 7).', gem: true },
  diamante: { name: 'Diamante', desc: 'Lo más valioso de las cuevas (nivel 9 o más).', gem: true },
  fosil_concha: { name: 'Fósil de concha', desc: 'Un caracol de hace millones de años.', fossil: true },
  fosil_hueso: { name: 'Fósil de hueso', desc: 'Parte de algo muy grande y muy antiguo.', fossil: true },
  fosil_ambar: { name: 'Ámbar', desc: 'Con un mosquito dentro. No lo despiertes.', fossil: true },
  moneda_antigua: { name: 'Moneda antigua', desc: 'De un reino que ya nadie recuerda.', relic: true },
  calavera: { name: 'Calavera de esqueleto', desc: 'Sonríe todo el rato. Da un poco de mal rollo.' },
  baba: { name: 'Baba de limo', desc: 'Pegajosa. A alguien le servirá.' },
  pocion: { name: 'Poción de vida', desc: 'Te devuelve más de la mitad de la salud (un 60 %).', heal: 12, potion: '#e83a5a' },
  // Those from the still (potion: the colour of what is inside; buff: the effect and how many seconds it lasts)
  pocion_rapidez: { name: 'Poción de rapidez', desc: 'Corres más durante 3 minutos.', buff: ['rapido', 180], potion: '#5ac8f0' },
  pocion_fuerza: { name: 'Poción de fuerza', desc: 'Pegas 2 más fuerte durante 3 minutos.', buff: ['fuerza', 180], potion: '#b83a2a' },
  pocion_resistencia: { name: 'Poción de resistencia', desc: 'Te hacen un 30 % menos de daño durante 3 minutos.', buff: ['resistencia', 180], potion: '#8a8ab8' },
  pocion_regeneracion: { name: 'Poción de regeneración', desc: 'Te devuelve un poco de salud (un 5 %) cada 2 segundos y medio durante 45 segundos.', buff: ['regeneracion', 45], potion: '#e86ab8' },
  frasco: { name: 'Frasco de vidrio', desc: 'Para el alambique: al destilar se llena con la poción.' },
  espada: { name: 'Espada', desc: 'Para defenderte en cuevas y mazmorras. Úsala con el clic izquierdo.', weapon: 3, stack: 1, dur: 150 },
  espada_oro: { name: 'Espada de oro', desc: 'Pega el doble de fuerte.', weapon: 6, stack: 1, dur: 500 },
  barca: { name: 'Barca', desc: 'Úsala mirando al agua para navegar por ríos, lagos y el mar.', vehicle: 'barca', stack: 1 },
  caballo: { name: 'Silbato del caballo', desc: 'Con él tienes caballo: úsalo para llamarlo, montar y bajar. Cepíllalo y dale zanahorias: cuanto más te quiere, más corre.', vehicle: 'caballo', stack: 1 },
  mapa_vacio: { name: 'Mapa en blanco', desc: 'Úsalo y se convierte en el mapa de la zona donde estás (128 × 128 casillas), que se va dibujando mientras lo llevas encima.' },
  mapa: { name: 'Mapa', desc: 'Llévalo en la mano para verlo. Se dibuja mientras lo llevas encima en su zona. En el banco se copia y se amplía.', stack: 1 },
});
// ---------- Insects (phase 9): caught with the net ----------
export const BUGS = {
  mariposa: { name: 'Mariposa', seasons: [0, 1], hours: [7, 19], col: '#ffe04a' },
  mariquita: { name: 'Mariquita', seasons: [0, 1], hours: [8, 18], col: '#e83a3a' },
  saltamontes: { name: 'Saltamontes', seasons: [1, 2], hours: [8, 19], col: '#6ab84a' },
  libelula: { name: 'Libélula', seasons: [0, 1], hours: [9, 18], col: '#4ab8e8', water: true },
  luciernaga: { name: 'Luciérnaga', seasons: [0, 1], hours: [20, 4], col: '#e8f878' },
  escarabajo: { name: 'Escarabajo', seasons: [0, 1, 2], hours: [0, 24], col: '#3a5a8a', forest: true },
  grillo: { name: 'Grillo', seasons: [2], hours: [18, 2], col: '#6a4a2a' },
  polilla: { name: 'Polilla', seasons: [1, 2, 3], hours: [20, 5], col: '#c8b898' },
};
for (const [id, b] of Object.entries(BUGS)) ITEMS[id] = { name: b.name, get desc() { return t('item.insect.desc'); }, bug: true };
ITEMS.red = { name: 'Red de insectos', desc: 'Úsala en la hierba o junto al agua para cazar insectos.', tool: 'red', tier: 1, stack: 1, dur: 120 };
ITEMS.vitrina = { name: 'Vitrina', desc: 'Para lucir tus colecciones en casa.', place: 'furniture' };

for (const [id, f] of Object.entries(FISH)) ITEMS[id] = { name: f.name, desc: f.rare ? '¡Rarísimo! Dicen que da suerte.' : 'Un pez. Se puede asar en la cocina o vender.', food: 6, fish: true };
defineNames(Object.fromEntries(Object.keys(NEW_FISH).map(id => [id, ITEMS[id]])), 'item');

for (const [tool, def] of Object.entries(TOOLS)) ITEMS[`${tool}_hierro`] = { name: `${def.name} ${TIERS[4].name}`, desc: def.desc, tool, tier: 4, stack: 1, dur: TIERS[4].dur };
// The shovel with a block of earth on it: the same shovel (with its wear), which on dropping the earth becomes the empty one
// again. It does not show in the creative list (hide)
ITEMS.pala_hierro.full = 'pala_llena';
ITEMS.pala_llena = { ...ITEMS.pala_hierro, name: 'Pala de hierro con tierra', desc: 'Lleva un bloque de tierra: haz clic donde quieras soltarlo (en un hoyo, lo rellena; en el suelo, hace un montón).', full: undefined, empty: 'pala_hierro', hide: true };
// The hammer builds what is drawn with B (plans.js): some 500 swings a small house, so it lasts about two
ITEMS.hammer = { tool: 'hammer', tier: 4, stack: 1, dur: 1000 };
defineNames({ hammer: ITEMS.hammer }, 'item');
// The sledgehammer knocks down what you built, a blow at a time, and leaves its rubble (wreck.js); made at the workbench. Always
// known, so a save with one loads with ?romper=0 too
ITEMS.sledgehammer = { tool: 'sledgehammer', tier: 4, stack: 1, dur: 400 };
defineNames({ sledgehammer: ITEMS.sledgehammer }, 'item');
// Knives (ROADMAP FASE 4, knives.js): the hunting knife and the kitchen knife, forged at the anvil and sold by Bruno. Weapons
// (weapon: what a stab takes) that are tools too (knife: gutting, fibre). Always known, so a save with one loads with
// ?cuchillos=0 too. Names from the language files
const KNIFE_ITEMS = { hunting_knife: { weapon: 2, knife: 1, stack: 1, dur: 180 }, kitchen_knife: { weapon: 1.5, knife: 1, stack: 1, dur: 110 } };
Object.assign(ITEMS, KNIFE_ITEMS);
defineNames(KNIFE_ITEMS, 'item');
// Firearms (ROADMAP FASE 4 «Armas de fuego», «Armería»; firearms.js): the hunting rifle and the shotgun (gun: its kind), their
// ammunition (ammo: the gun it feeds) and the gun counter (firearms.js), built with B › Outside at a workbench. Always known, so a
// save with one loads with ?armas=0 too (then inert, as a stick). Names from the language files
const GUN_ITEMS = { hunting_rifle: { gun: 'rifle', stack: 1, dur: 600 }, shotgun: { gun: 'shotgun', stack: 1, dur: 500 }, rifle_cartridge: { ammo: 'rifle' }, shotgun_shell: { ammo: 'shotgun' }, gun_counter: { place: 'furniture' } };
Object.assign(ITEMS, GUN_ITEMS);
defineNames(GUN_ITEMS, 'item');
// The clothes counter (ROADMAP FASE 6 «Tiendas de ropa», clothesshop.js): always known, so a save with one built loads with
// ?tiendaropa=0 too (then only furniture). Names from the language files
const CLOTHIER_ITEMS = { clothes_counter: { place: 'furniture' } };
Object.assign(ITEMS, CLOTHIER_ITEMS);
defineNames(CLOTHIER_ITEMS, 'item');
// The village bakery (bakery.js): a soft roll and a sponge cake (Tomasa sells them, or baked in a bread oven from flour), the
// brick bread oven (a station: B › Stations) and a shelf of loaves (B › Business). Always known, so a save with them loads with
// ?panaderia=0 too. Names from the language files
const BAKERY_ITEMS = { bread_roll: { food: 12 }, sponge_cake: { food: 55 }, bread_oven: { place: 'station' }, bread_shelf: { place: 'furniture' } };
Object.assign(ITEMS, BAKERY_ITEMS);
defineNames(BAKERY_ITEMS, 'item');
// What a town's premises have (three/localpieces3d.js; B › Business): a butcher's counter, a supermarket's shelves, a fridge of drinks, a
// hairdresser's mirror, a surgery's couch, a dentist's chair and a cash machine. Names from the language files
const LOCAL_ITEMS = { meat_counter: { place: 'furniture' }, gondola: { place: 'furniture' }, drinks_fridge: { place: 'furniture' }, mirror_station: { place: 'furniture' }, exam_couch: { place: 'furniture' }, dentist_chair: { place: 'furniture' }, cash_machine: { place: 'furniture' } };
Object.assign(ITEMS, LOCAL_ITEMS);
defineNames(LOCAL_ITEMS, 'item');
// The pharmacy's shelf of jars (pharmacy.js; B › Business). Always known, so a save with one loads with ?medico=0 too
const PHARMACY_ITEMS = { jar_shelf: { place: 'furniture' } };
Object.assign(ITEMS, PHARMACY_ITEMS);
defineNames(PHARMACY_ITEMS, 'item');
// The windmill (a station that grinds: machines.js; the village's and the ones built), the coach stop's shelter (coachstop.js),
// and clay and bricks: clay dug with the shovel by the water (gather.js clay), fired into bricks in the furnace, which the
// bread oven is built of. Always known, so a save with them loads with their switches off too. Names from the language files
const MILL_ITEMS = { windmill: { place: 'station' }, coach_shelter: { place: 'furniture' }, clay: {}, brick: {} };
Object.assign(ITEMS, MILL_ITEMS);
defineNames(MILL_ITEMS, 'item');
// Clothes and backpack: they are worn in a body slot (wear). Each garment carries its colour (in the backpack's
// slot or in the body slot); dye is that of the crafted ones.
export const WEAR_SLOTS = [
  ['cabeza', 'Cabeza'], ['pelo', 'Pelo'], ['torso', 'Torso'], ['encima', 'Encima'], ['piernas', 'Piernas'], ['pies', 'Pies'], ['manos', 'Manos'],
  ['interiorArriba', 'Interior arriba'], ['interiorAbajo', 'Interior abajo'], ['calcetines', 'Calcetines'], ['espalda', 'Espalda'],
];
// The coats' slot (Plan E §3.1), over everything else, right after `encima`. Its label comes from the language files
// (read when it is shown: wearSlotLabel); an older game does not know it and keeps what is worn there (keptEquip)
WEAR_SLOTS.splice(WEAR_SLOTS.findIndex(([k]) => k === 'encima') + 1, 0, ['outer', 'Outer']);
// (a scarf's, round the neck: after the head's two)
WEAR_SLOTS.splice(WEAR_SLOTS.findIndex(([k]) => k === 'pelo') + 1, 0, ['cuello', 'Neck']);
// Hung from the body, not clothes: the leather quiver across the back and the pouch on the belt (carry-items.js LEATHER)
WEAR_SLOTS.push(['quiver', 'Quiver'], ['pouch', 'Belt pouch']);
// A feast's costume, over all the clothes (costumes.js): one piece, with its mask or its hat
WEAR_SLOTS.push(['costume', 'Costume']);
export const wearSlotLabel = slot => (has(`wear.slot.${slot}`) ? t(`wear.slot.${slot}`) : WEAR_SLOTS.find(([k]) => k === slot)?.[1] ?? slot);
Object.assign(ITEMS, {
  camisa: { name: 'Camisa', desc: 'De manga larga. Encima puede ir un chaleco o un delantal.', wear: 'torso', dye: '#3a5ab8' },
  tunica: { name: 'Túnica con cinturón', desc: 'Hasta las caderas, con cinturón y hebilla.', wear: 'torso', dye: '#4a9a4a' },
  tunica_larga: { name: 'Túnica larga', desc: 'Hasta los tobillos.', wear: 'torso', dye: '#6a4ab8' },
  chaleco: { name: 'Chaleco', desc: 'Va encima de la camisa.', wear: 'encima', dye: '#2a3a6a' },
  delantal: { name: 'Delantal', desc: 'Con peto, bolsillo y lazo detrás. Va encima de la camisa.', wear: 'encima', dye: '#efe6d4' },
  pantalon: { name: 'Pantalón', desc: 'Largo, con cintura.', wear: 'piernas', dye: '#4a3a2a' },
  falda: { name: 'Falda', desc: 'Acampanada, hasta las rodillas.', wear: 'piernas', dye: '#b84a8a' },
  botas: { name: 'Botas', desc: 'Para no ir descalzo.', wear: 'pies', dye: '#5a3a24' },
  camiseta_interior: { name: 'Camiseta interior', desc: 'Sin mangas, debajo de la ropa.', wear: 'interiorArriba', dye: '#f2efe8' },
  calzoncillos: { name: 'Calzoncillos', desc: 'Ropa interior.', wear: 'interiorAbajo', dye: '#f2efe8' },
  bragas: { name: 'Bragas', desc: 'Ropa interior.', wear: 'interiorAbajo', dye: '#f4d8e2' },
  calcetines: { name: 'Calcetines', desc: 'Hasta media pierna. Van debajo de las botas.', wear: 'calcetines', dye: '#ece6da' },
  sombrero: { name: 'Sombrero de paja', desc: 'De ala ancha, para el sol del campo.', wear: 'cabeza', dye: '#e0c070' },
  gorro: { name: 'Gorro de lana', desc: 'Calentito, con pompón.', wear: 'cabeza', dye: '#c83a3a' },
  // Hair accessories (not seen with something on the head)
  lazo: { name: 'Lazo', desc: 'Un lazo grande para el pelo.', wear: 'pelo', dye: '#e86aa0' },
  diadema: { name: 'Diadema', desc: 'Sujeta el pelo de oreja a oreja.', wear: 'pelo', dye: '#c83a3a' },
  flor_pelo: { name: 'Flor para el pelo', desc: 'Una flor prendida sobre la oreja.', wear: 'pelo', dye: '#f4f0e8' },
  horquillas: { name: 'Horquillas', desc: 'Un par de horquillas de colores.', wear: 'pelo', dye: '#e8c050' },
  corona_flores: { name: 'Corona de flores', desc: 'Flores trenzadas alrededor de la cabeza.', wear: 'pelo', dye: '#e86aa0' },
  hijab: { name: 'Hiyab', desc: 'Pañuelo que cubre el pelo y el cuello y deja la cara a la vista.', wear: 'cabeza', dye: '#1c1c22' },
  mochila: { name: 'Mochila', desc: 'Póntela a la espalda y podrás llevar 27 cosas más. Sin ella solo llevas lo que cabe en las manos y los bolsillos. También se deja en el suelo, llena, como un cofre que se lleva.', wear: 'espalda', bag: 27, dye: '#8a5a34', place: 'furniture' },
  // (the big one, of leather on a wooden frame: twice the litres; docs/planes/PLAN-mochila-volumen.md)
  mochila_grande: { name: 'Mochila grande', desc: 'De cuero sobre un armazón de madera: el doble de sitio que la pequeña.', wear: 'espalda', bag: 27, dye: '#6a4a2c', place: 'furniture' },
  // (what did not fit in the backpack of an older game, left at your feet: a chest that goes once it is emptied, carry.js)
  sack: { name: 'Saco', desc: 'Lo que no te cabía en la mochila. Vacíalo y desaparece.', place: 'furniture', stack: 1, hide: true },
});
// ---------- The new garments (Plan E §3.1, phase E2): English ids, names and descriptions from the language files ----------
// Woven at the loom with no plan (recipes.js) and sold by Marta, by season (economy.js). Drawn in
// their own shapes (three/real/persona.js). Like every garment they carry their colour and never stack
const GARMENT_ITEMS = {
  wool_coat: { wear: 'outer', dye: '#5e5648' },
  sheepskin_jacket: { wear: 'outer', dye: '#8a6440' },
  linen_shirt: { wear: 'torso', dye: '#e6dcc4' },
  wool_socks: { wear: 'calcetines', dye: '#b8a688' },
  lined_boots: { wear: 'pies', dye: '#6a4a30' },
  gloves: { wear: 'manos', dye: '#7a5434' },   // (S2: warm hands, bodytemp.js; drawn: mh/looks.js 'guantes')
  leather_apron: { wear: 'encima', dye: '#7a5232' },
  wolf_lined_coat: { wear: 'outer', dye: '#4e4a42' },   // (Plan R3-5: the wool coat lined with a wolf's hide)
  // (cut by code from the others: three/mh/wardrobe.js)
  rolled_shirt: { wear: 'torso', dye: '#7d93a6' },
  wool_jumper: { wear: 'torso', dye: '#7a3b34' },
  dress: { wear: 'torso', dye: '#5d7357' },
  jeans: { wear: 'piernas', dye: '#3d536f' },
  cargo_trousers: { wear: 'piernas', dye: '#6b6a4c' },
  shorts: { wear: 'piernas', dye: '#a39270' },
  long_skirt: { wear: 'piernas', dye: '#6a4236' },
  dungarees: { wear: 'piernas', dye: '#46597a' },
  denim_jacket: { wear: 'outer', dye: '#4a6488' },
  leather_jacket: { wear: 'outer', dye: '#3a2a20' },
  raincoat: { wear: 'outer', dye: '#b8922e' },
  long_coat: { wear: 'outer', dye: '#4a443e' },
  trainers: { wear: 'pies', dye: '#4f5d66' },
  cap: { wear: 'cabeza', dye: '#44505c' },
  scarf: { wear: 'cuello', dye: '#8c3f38' },
};
Object.assign(ITEMS, GARMENT_ITEMS);
// (phase 4 of the weight inventory: an empty sack; filled with 40 at the water mill or the silo it is a big thing, carry-items.js)
ITEMS.grain_sack = { stack: 16 };
defineNames({ grain_sack: ITEMS.grain_sack }, 'item');
defineNames(GARMENT_ITEMS, 'item');
// The costumes of the calendar's feasts (costumes.js; drawn: three/mh/costume.js). They neither warm nor tear
const COSTUME_ITEMS = {
  costume_ghost: { wear: 'costume', dye: '#e6e1d4' }, costume_scarecrow: { wear: 'costume', dye: '#8a5a3c' }, costume_witch: { wear: 'costume', dye: '#2c2636' }, costume_vampire: { wear: 'costume', dye: '#5e1c22' },
  costume_pirate: { wear: 'costume', dye: '#8c2c28' }, costume_skeleton: { wear: 'costume', dye: '#e4dcc6' }, costume_animal: { wear: 'costume', dye: '#a8592c' }, costume_pumpkin: { wear: 'costume', dye: '#c8691e' },
  // (the winter lights' and the harvest's: festivals.js)
  costume_shepherd: { wear: 'costume', dye: '#7a6248' }, costume_king: { wear: 'costume', dye: '#7a2a3a' }, costume_angel: { wear: 'costume', dye: '#ece8e0' }, costume_snowman: { wear: 'costume', dye: '#eeeeea' },
  costume_reindeer: { wear: 'costume', dye: '#7a5434' }, costume_farmer: { wear: 'costume', dye: '#a8402e' }, costume_grape_picker: { wear: 'costume', dye: '#5a3a52' },
};
Object.assign(ITEMS, COSTUME_ITEMS);
defineNames(COSTUME_ITEMS, 'item');
// What each garment does for the body (docs/planes/gta/PLAN-E-cuerpo-aspecto.md §3.1): warm (insulation points), rain
// (0..1 rainproof share), shade (sun shade) and work (the share of the torso's dirt it takes). One source of truth, the
// GARMENTS table of clothing.js (what body.js computes with); copied here only so the windows can say it (clothesText).
// (only items this game has: a garment of clothing.js that is not an item yet is skipped)
for (const [id, g] of Object.entries(GARMENTS)) {
  const def = ITEMS[id];
  if (!def?.wear) continue;
  def.warm = g.warm || 0;
  if (g.rain) def.rain = g.rain;
  if (g.shade) def.shade = g.shade;
  if (g.work) def.work = g.work;
}
// ---------- The body (Plan E §2.3): soap. A bath or a scrub at the water with soap in the bag uses one (body.js). Its name
// and description come from the language files ----------
const BODY_ITEMS = { soap: {} };
// The tattooist's kit, kept, and the pots of ink, one or two for each tattoo (tattooist.js)
Object.assign(BODY_ITEMS, { tattoo_kit: { stack: 1 }, tattoo_ink: { stack: 10 } });
// The health kit (plan S1, wounds.js): used from the health panel (key O) on a wound. Names from the language files
Object.assign(BODY_ITEMS, { bandage: { stack: 10 }, disinfectant: { stack: 5 }, suture_kit: { stack: 5 }, splint: { stack: 4 } });
Object.assign(ITEMS, BODY_ITEMS);
defineNames(BODY_ITEMS, 'item');
// Medicines (ROADMAP FASE 3 Medicina, medicine.js): taken like food (med: what it treats). Bought at Rosa's stall (economy.js;
// none with the switch medicinas off; and at Octavio's pharmacy counter, medic.js). Names from the language files
const MED_ITEMS = { painkiller: { stack: 20, med: 'pain' }, antibiotic: { stack: 12, med: 'germ' } };
Object.assign(ITEMS, MED_ITEMS);
defineNames(MED_ITEMS, 'item');
// Folk remedies from plants (ROADMAP FASE 3 Medicina, the switch remedios): chamomile (among the meadow daisies), mint (in the
// swamp's grass) and willow bark (from the swamp's willows), the infusions made of them at the kitchen (nutrition.js herbal) and a
// honey poultice laid under a bandage (wounds.js poultice). Always known, so a save with them loads with ?remedios=0 too. Names
// from the language files
const REMEDY_ITEMS = {
  chamomile: { flower: true }, mint: { flower: true }, willow_bark: {},
  chamomile_tea: { food: 2, drink: true, thirst: 6 }, mint_tea: { food: 2, drink: true, thirst: 6 }, willow_tea: { food: 1, drink: true, thirst: 5 },
  poultice: { stack: 10 },
};
Object.assign(ITEMS, REMEDY_ITEMS);
defineNames(REMEDY_ITEMS, 'item');
// ---------- Motor vehicles (ROADMAP Phase 1): a can of diesel, poured into a vehicle's tank with E at its filler, held
// (vehicles.js refuel). fuel: what it holds, in centilitres (the records' unit, world/vehiclerec.js). Bought at the smithy
// (economy.js SHOPS.bruno, its price in prices.js); poured, it is left empty (fuel_can_empty), which the smithy fills again
// for less (prices.js refill) ----------
export const FUEL_CAN_CL = 1000;
const VEHICLE_ITEMS = { fuel_can: { stack: 4, fuel: FUEL_CAN_CL }, fuel_can_empty: { stack: 4 } };
Object.assign(ITEMS, VEHICLE_ITEMS);
defineNames(VEHICLE_ITEMS, 'item');
// More boats (boats.js, ?masbarcos): a sailing dinghy and a fishing motorboat, built in the water as the rowing boat (vehicle
// 'barca': explore.js target; boat: its kind)
const BOAT_ITEMS = apagada('masbarcos') ? {} : { sailboat: { vehicle: 'barca', boat: 'sail', stack: 1 }, motorboat: { vehicle: 'barca', boat: 'motor', stack: 1 } };
Object.assign(ITEMS, BOAT_ITEMS);
defineNames(BOAT_ITEMS, 'item');
// The fuel pump (fuelpump.js): built with B › Outside at an anvil; the village has one by the road from day one
// and, with ?gasolinera on (opciones.js), the petrol station: that pump under a canopy (fuelpump.js STATION_ID, three/pump3d.js)
const PUMP_ITEMS = { fuel_pump: { place: 'furniture' }, ...(apagada('gasolinera') ? {} : { fuel_station: { place: 'furniture' } }) };
Object.assign(ITEMS, PUMP_ITEMS);
defineNames(PUMP_ITEMS, 'item');
// The mechanic's workshop and the spare parts (ROADMAP FASE 6, workshop.js, carparts.js): the lift and the tool bench built with
// B › Outside at an anvil; the parts fitted at a vehicle's bonnet with the spanners in the bag. Always known (a world with them
// loads with ?averias=0), only built, made and sold with it on
const GARAGE_ITEMS = { car_lift: { place: 'furniture' }, tool_bench: { place: 'furniture' }, spare_tyre: { stack: 2 }, engine_parts: { stack: 4 }, lamp_unit: { stack: 4 }, wrench: { stack: 1 } };
Object.assign(ITEMS, GARAGE_ITEMS);
defineNames(GARAGE_ITEMS, 'item');
// The home garage (ROADMAP «Mercado inmobiliario › Garaje», garage.js): built with B › Outside at an anvil. Always known (a world
// with one loads with ?garaje=0), only built with it on
const CARPORT_ITEMS = { carport: { place: 'furniture' } };
Object.assign(ITEMS, CARPORT_ITEMS);
defineNames(CARPORT_ITEMS, 'item');
// The mobile phone (src/phone.js): bought at Rosa's, carried in a pocket, used in the hand (its screen, src/ui/phone.js). Its
// battery is kept on its slot (bat, 0-100; none: full). Always known, sold only with ?telefono on
const PHONE_ITEMS = { phone: { stack: 1 } };
Object.assign(ITEMS, PHONE_ITEMS);
defineNames(PHONE_ITEMS, 'item');
// A paper map (src/papermap.js): made at the bench or bought from Nilo, used in the hand: the land you explored, without you on
// it. Always known (a save keeps it with ?mapapapel=0), made and sold only with the switch on
const PAPER_MAP_ITEMS = { paper_map: { stack: 1 } };
Object.assign(ITEMS, PAPER_MAP_ITEMS);
defineNames(PAPER_MAP_ITEMS, 'item');
// A pocket compass that points north (ui/compass.js: carried, its needle on the HUD compass; gather.js: used, your bearing). Made
// at the anvil with ?mapapapel on; known always, so one carried stays in the bag with the switch off
const COMPASS_N_ITEMS = { compass_north: { stack: 1 } };
Object.assign(ITEMS, COMPASS_N_ITEMS);
defineNames(COMPASS_N_ITEMS, 'item');
// ---------- What the places of the world have, that anyone can build (PLAN-R7 §3.6.1; B › Outside): their models, three/places3d.js; their
// names and descriptions come from the language files. The fires burn for a while after they are lit (FIRE_MS, real ms: the game's
// clock is the real one), with what FIRE_FUEL says (game.js fireAction; kept in d.fire of the chunk) ----------
export const FIRE_MS = { campfire: 2 * 36e5, brazier: 4 * 36e5, charcoal_clamp: 6 * 36e5, lighthouse: 7 * 864e5, oil_lamp: 8 * 36e5 };
export const FIRE_FUEL = { campfire: ['madera', 1], brazier: ['madera', 1], charcoal_clamp: ['madera', 2], lighthouse: ['carbon', 4], oil_lamp: ['lamp_oil', 1] };
export const PLACE_ITEMS = Object.fromEntries(['tent', 'campfire', 'brazier', 'signpost', 'stone_bench', 'stone_trough', 'jetty', 'stone_bridge', 'timber_bridge', 'bell_frame', 'lighthouse', 'lighthouse_stone', 'lighthouse_black', 'net_rack', 'fish_rack', 'hide_rack', 'log_pile', 'firewood', 'plank_stack', 'sawpit', 'chop_block', 'charcoal_clamp', 'charcoal_heap', 'hayrick', 'hay_pile', 'ore_cart', 'rail', 'spoil_heap', 'mine_front', 'crypt_hatch', 'beached_up', 'beached_trestle', 'beached_side', 'beached_keel', 'beached_buried', 'beached_hull', 'pennant', 'post_lantern', 'ivy', 'sand_drift', 'salt_lick'].map(id => [id, { place: 'furniture' }]));
Object.assign(ITEMS, PLACE_ITEMS);
defineNames(PLACE_ITEMS, 'item');
// (the main story's epilogue, mainstory.js: Tomás's work at the jetty. A spare oar, made at the workbench, and the rowing boat keel up
// on its trestles, B › Outside; built and crafted only with ?tale4 on, always known so a save with them loads)
const TALE4_ITEMS = { oar: { stack: 2 }, boat_trestles: { place: 'furniture' } };
Object.assign(ITEMS, TALE4_ITEMS);
defineNames(TALE4_ITEMS, 'item');
// ---------- The garden (docs/planes/realismo/PLAN-R2-huerto.md): straw, from wheat cut with the scythe; on tilled soil it keeps
// the water in (farm.js, mulch) ----------
// Compost (abono: its old id) feeds the soil, and so does the manure of the stables (soil.js); the bin makes it
const GARDEN_ITEMS = { pear: { food: 14 }, cherry: { food: 5 }, pear_sapling: { sapling: 'pear' }, cherry_sapling: { sapling: 'cherry' }, straw: {}, manure: {}, glass: {}, cloche: {}, compost_bin: { place: 'furniture' }, scarecrow: { place: 'furniture' }, trough: { place: 'furniture' }, hitching_post: { place: 'furniture' }, abono: ITEMS.abono };
Object.assign(ITEMS, GARDEN_ITEMS);
defineNames(GARDEN_ITEMS, 'item');
// (the icebox, a chest that keeps food cool: freshness.js; the wash tub, filled by hand: washtub.js. B › Kitchen and bath)
const HOME_ITEMS = { ice_box: { place: 'furniture' }, wash_tub: { place: 'furniture' } };
Object.assign(ITEMS, HOME_ITEMS);
defineNames(HOME_ITEMS, 'item');
// (the stairs up to an upper floor one builds, B › Furniture: world/storey.js)
const STOREY_ITEMS = { stairs: { place: 'furniture' } };
Object.assign(ITEMS, STOREY_ITEMS);
defineNames(STOREY_ITEMS, 'item');
// ---------- The wedding (docs/planes/gta/PLAN-I-juntos.md §1.6, missions/wedding.js): the ring (Bruno makes it), the cake (in the
// kitchen) and the arch of woven branches and flowers (B › Outside, two tiles wide; its plan at Dani's) ----------
const WEDDING_ITEMS = { ring: { stack: 4, icon3d: true }, wedding_cake: { food: 70, buff: ['rapido', 120] }, wedding_arch: { place: 'furniture' } };
Object.assign(ITEMS, WEDDING_ITEMS);
defineNames(WEDDING_ITEMS, 'item');
// ---------- The harvest festival's dressing (festivals.js, harvestdeco.js): what the village puts round the plaza while it lasts,
// that anyone can build too (B › Outside; their models, three/places3d.js; names from the language files) ----------
export const HARVEST_ITEMS = Object.fromEntries(['straw_bale', 'pumpkin_pile', 'corn_sheaf', 'harvest_garland', 'harvest_cart', 'apple_basket'].map(id => [id, { place: 'furniture' }]));
Object.assign(ITEMS, HARVEST_ITEMS);
defineNames(HARVEST_ITEMS, 'item');
// (what stands in the village's plaza and its market, that anyone can build too, with the village's own models: B › Outside)
export const PLAZA_ITEMS = Object.fromEntries(['notice_board', 'rural_mailbox', 'street_lamp', 'market_stall', 'plaza_fountain'].map(id => [id, { place: 'furniture' }]));
Object.assign(ITEMS, PLAZA_ITEMS);
defineNames(PLAZA_ITEMS, 'item');
// (what stands in a city's streets and houses, three/citypieces3d.js: B › City. The lift, lift.js)
export const CITY_ITEMS = Object.fromEntries(['awning', 'parasol', 'iron_bench', 'litter_bin', 'bollard', 'traffic_light', 'elevator', 'stone_column', 'altar', 'theatre_seat', 'stage_deck', 'stage_curtain', 'candle_stand', 'show_platform'].map(id => [id, { place: 'furniture' }]));
Object.assign(ITEMS, CITY_ITEMS);
defineNames(CITY_ITEMS, 'item');
// (the "To let" board one puts up by the door of a house one built, to let it to somebody: rentout.js; B › Outside with
// ?alquilarnpc on. Known always, so one standing in a save stays where it was)
const LET_ITEMS = { to_let_sign: { place: 'furniture' } };
Object.assign(ITEMS, LET_ITEMS);
defineNames(LET_ITEMS, 'item');
defineNames({ comedero: ITEMS.comedero, herraduras: ITEMS.herraduras }, 'item', ['desc']);
// Furniture of the family house: bedrooms, kitchen and bathroom
Object.assign(ITEMS, {
  sofa: { name: 'Sofá', desc: 'De dos plazas, con cojines. Arrímalo a la pared y siéntate en él con E.', place: 'furniture' },
  cama_doble: { name: 'Cama doble', desc: 'Cama de matrimonio, de dos casillas de ancho. Para dormir y, si os tumbáis cada uno a un lado, para tener un bebé.', place: 'furniture' },
  cama_nino: { name: 'Cama de niño', desc: 'Pequeña, con edredón azul. Cuando el bebé crezca, dormirá en ella.', place: 'furniture' },
  cuna: { name: 'Cuna', desc: 'De barrotes. Para tener un bebé hace falta una libre.', place: 'furniture' },
  alacena: { name: 'Alacena', desc: 'Armario de cocina, con platos y tarros en los estantes.', place: 'furniture' },
  mueble_bano: { name: 'Mueble de baño', desc: 'Bajo y blanco, con un cajón y dos puertas; encima, toallas dobladas y jabón.', place: 'furniture' },
  armario: { name: 'Armario', desc: 'Alto, de dos puertas, para el dormitorio: guarda 27 prendas (solo ropa). Ábrelo con E.', place: 'furniture' },
  chimenea: { name: 'Hogar con chimenea', desc: 'De piedra, con su chimenea: da luz y calor. Se arrima a un muro, dentro de casa (R: girar), y se recoge con X.', place: 'furniture' },
  cuadro_valle: { name: 'Cuadro del valle', desc: 'Colinas verdes y montañas al fondo. Se cuelga de un muro, dentro de casa (también encima de un mueble).', place: 'wall' },
  cuadro_mar: { name: 'Cuadro del mar', desc: 'Un velero al atardecer. Se cuelga de un muro, dentro de casa (también encima de un mueble).', place: 'wall' },
  cuadro_flores: { name: 'Cuadro de flores', desc: 'Un jarrón de flores sobre la mesa. Se cuelga de un muro, dentro de casa (también encima de un mueble).', place: 'wall' },
  cuadro_noche: { name: 'Cuadro de la noche', desc: 'El pueblo dormido bajo la luna. Se cuelga de un muro, dentro de casa (también encima de un mueble).', place: 'wall' },
  encimera: { name: 'Encimera con cajones', desc: 'Mueble bajo de cocina, como la alacena sin los estantes de arriba: dos cajones, dos puertas y la encimera para trabajar.', place: 'furniture' },
  fregadero: { name: 'Fregadero', desc: 'De piedra, sobre un mueble, con su grifo.', place: 'furniture' },
  banera: { name: 'Bañera', desc: 'De porcelana, con patas de latón. Ocupa dos casillas.', place: 'furniture' },
  inodoro: { name: 'Retrete', desc: 'De porcelana, con asiento de madera.', place: 'furniture' },
  lavabo: { name: 'Lavabo', desc: 'De porcelana, con un espejo encima.', place: 'furniture' },
  // For the living room and the bedroom
  mesa_baja: { name: 'Mesa baja', desc: 'Mesita de centro, con un estante abajo: para delante del sofá o del sillón.', place: 'furniture' },
  sillon: { name: 'Sillón', desc: 'De cuero, de una plaza, con orejas y un cojín. Siéntate en él con E.', place: 'furniture' },
  mesita: { name: 'Mesita de noche', desc: 'Con un cajón y un hueco para un libro: junto a la cama. Guarda 9 montones de cosas: ábrela con E.', place: 'furniture' },
  // (the site's pile of materials: a pallet, a chest of 36; PLAN-construccion-realista §1.3)
  site_pile: { place: 'furniture' },
  // (a builder's ladder and scaffold: up to do a roof, world/storey.js; §1.4)
  scaffold: { place: 'furniture' }, ladder: { place: 'furniture' },
  comoda: { name: 'Cómoda', desc: 'Tres cajones grandes con tiradores de latón. Guarda 18 montones de cosas: ábrela con E.', place: 'furniture' },
});
// (their names and descriptions come from the language files)
defineNames({ site_pile: ITEMS.site_pile, scaffold: ITEMS.scaffold, ladder: ITEMS.ladder }, 'item');
// What stores things inside (opened with E): how many stacks and what it is called
export const CHESTS = { cofre: [18, 'el cofre'], armario: [27, 'el armario'], mochila: [27, 'la mochila'], mochila_grande: [40, 'la mochila grande'], leather_bag: [32, 'la bolsa de cuero'], sack: [60, 'el saco'], mesita: [9, 'la mesita'], comoda: [18, 'la cómoda'], wheelbarrow: [12, 'la carretilla'], cart: [24, 'el carro'], site_pile: [36, 'el montón'], ice_box: [18, 'la nevera'] };   // (the wheelbarrow's texts go with t(): the second value only gives its gender)
// (what holds things and the machines, by their name in the player's language: "Empty the chest first")
defineNames({ cofre: ITEMS.cofre, armario: ITEMS.armario, mesita: ITEMS.mesita, comoda: ITEMS.comoda, horno: ITEMS.horno, alambique: ITEMS.alambique, noria: ITEMS.noria }, 'item', ['name']);
// Armour: helmet, breastplate, greaves and boots of copper, iron and gold, which are forged at the anvil and worn in
// the clothing slots (head, top, legs and feet). armor: how much it protects (each point takes away 4 % of the damage,
// as in Minecraft); dur: the blows it withstands
export const ARMOR_PIECES = [['casco', 'Casco', 'cabeza', 11], ['peto', 'Peto', 'encima', 16], ['grebas', 'Grebas', 'piernas', 15], ['botas', 'Botas', 'pies', 13]];
export const ARMOR_METALS = [['cobre', 'de cobre', '#d08a52', [2, 5, 4, 1], 12], ['hierro', 'de hierro', '#c4ccd6', [2, 6, 5, 2], 15], ['oro', 'de oro', '#f0c840', [3, 8, 6, 3], 33]];
for (const [metal, of, dye, points, base] of ARMOR_METALS) ARMOR_PIECES.forEach(([piece, name, wear, mult], i) => {
  ITEMS[`${piece}_${metal}`] = { name: `${name} ${of}`, get desc() { return t('armor.desc', { n: points[i] }); }, wear, dye, armor: points[i], dur: base * mult, metal, piece, stack: 1, noDye: true };
});
export const isArmor = id => !!ITEMS[id]?.armor;
// How much hunger each food takes away (in half drumsticks, out of 20): if it does not say, according to how much it
// nourishes (food)
export const hungerOf = def => def.hunger ?? Math.max(1, Math.min(10, Math.round((def.food || 0) / 4)));
// What each one quenches (half-units of THIRST_MAX = 20): its own `thirst`, or a little for any other drink
export const thirstOf = def => def?.thirst ?? (def?.drink ? 4 : 0);
// Units of 20 as the percentage the bars show (12 → 60)
export const pctOf = units => Math.round(100 * units / 20);
// "Restores hunger +25 % and thirst +30 %." for the descriptions (inventory, crafting); '' if it restores nothing
export function restoreText(def) {
  if (!def) return '';
  const list = [];
  if (def.food) list.push(t('item.restores.hunger', { n: pctOf(hungerOf(def)) }));
  if (thirstOf(def) > 0) list.push(t('item.restores.thirst', { n: pctOf(thirstOf(def)) }));
  return list.length ? t('item.restores', { list: fmt.list(list) }) : '';
}
// "Warmth +1 · Keeps off rain" for a garment's description (inventory, crafting); '' if it does nothing for the body
// (underwear, hair accessories, the backpack, armour). s: the stack or the worn piece, when there is one: the warmth is
// then what it gives with its tear (a torn piece keeps less warm) and its condition word goes last ("Torn")
export function clothesText(def, s) {
  if (!def?.wear) return '';
  const list = [], tear = s?.tear || 0;
  if (def.warm > 0) list.push(t('item.warmth', { n: Math.round(def.warm * tearMul(tear) * 10) / 10 }));
  if (def.rain > 0) list.push(t('item.rain'));
  if (def.shade > 0) list.push(t('item.shade'));
  if (def.work > 0) list.push(t('item.work'));
  if (s?.fit === 'close' || s?.fit === 'loose') list.push(t('clothes.fit.' + s.fit));   // (bought in another cut: clothing.js FITS)
  const cond = conditionText(s);
  if (cond) list.push(cond);
  return list.join(' · ');
}
// The condition of a garment by its tear (Plan E §3.2): '' while it looks new, then Worn (40), Torn (75), In rags (100)
export function conditionText(s) {
  const tear = s?.tear || 0;
  return tear >= TEAR.rags ? t('item.cond.rags') : tear >= TEAR.torn ? t('item.cond.torn') : tear >= TEAR.worn ? t('item.cond.worn') : '';
}
// A thing's name as a noun for the messages ({item, the}, {item, a}…): from the language files when it has a key
// (item.canteen, with its gender), else its Spanish name from ITEMS with a guessed gender (oldNoun)
// The same, for a list that shows nature too (fish, insects, flowers and crops have their name in the nature book)
export const thingNoun = id => (!has(`item.${id}`) && has(`nature.name.${id}`) ? noun('nature.name', id) : itemNoun(id));
export const itemNoun = id => (has(`item.${id}`) ? noun('item', id) : oldNoun(ITEMS[id]?.name ?? String(id)));
// An older id with no language key has only its Spanish name: its gender and number (for el/la/los/las, un/una) are
// guessed from the first word, with the usual exceptions, so "la fresa", "las botas", "el hacha" read right ("item.x.g"
// in the language files wins once the id gets a key). Made once per name
const ES_M = new Set(['mapa', 'día', 'problema', 'tema', 'sistema', 'clima', 'idioma', 'pijama', 'planeta', 'cometa', 'tranvía', 'sofá']);
const ES_F = new Set(['leche', 'carne', 'miel', 'sal', 'piel', 'red', 'nuez', 'llave', 'flor', 'col', 'coliflor', 'lombriz', 'raíz', 'perdiz', 'codorniz', 'liebre', 'nieve', 'torre', 'fuente', 'mano', 'nave', 'cruz', 'luz', 'pared', 'semilla', 'gente']);
const ES_EL = new Set(['hacha', 'agua', 'águila', 'arma', 'ala', 'alma', 'área', 'hambre', 'arca', 'asa', 'ancla', 'ave', 'hada', 'aula', 'haba']);   // (feminine, but "el": stressed a)
const oldNouns = new Map();
function oldNoun(name) {
  let n = oldNouns.get(name);
  if (n) return getLang() === 'es' || !n.the ? n : { name };
  const w = name.split(/[\s,(]/)[0].toLowerCase();
  const plural = w.length > 3 && /[^áéíóú]s$/.test(w) && !/(sis|tis|us)$/.test(w);
  const one = !plural ? w : /(ion|ión)es$/.test(w) ? w.replace(/es$/, '') : /[aeiouáéíóú]s$/.test(w) ? w.slice(0, -1) : w.replace(/es$/, '');
  const fem = !ES_M.has(one) && (ES_F.has(one) || ES_EL.has(one) || /a$/.test(one) || /(ión|ion|dad|tad|tud|umbre|ez)$/.test(one));
  n = { name, g: (fem ? 'f' : 'm') + (plural ? 'p' : '') };
  if (!plural && ES_EL.has(one)) Object.assign(n, { the: `el ${name.toLowerCase()}`, a: `un ${name.toLowerCase()}` });
  oldNouns.set(name, n);
  return getLang() === 'es' || !n.the ? n : { name };
}

// The rugs are woven in each size at the loom: the usual one is the 1×1 and 'alfombra_persa_2x3', the Persian
// 2×3 (rug: which rug it is; size: what it takes up, in tiles; plain: its name without the size)
export const RUG_KINDS = ['alfombra', 'alfombra_persa', 'alfombra_rayas', 'alfombra_rombos', 'alfombra_trenzada'];
export const RUG_MADE = [[1, 1], [1, 2], [2, 2], [2, 3], [3, 4]];
export const rugId = (kind, [w, h]) => (w === 1 && h === 1 ? kind : `${kind}_${w}x${h}`);
for (const kind of RUG_KINDS) {
  const base = ITEMS[kind];
  for (const size of RUG_MADE) {
    const it = ITEMS[rugId(kind, size)] = Object.assign(ITEMS[rugId(kind, size)] || { ...base }, { rug: kind, size }), put = (f, get) => Object.defineProperty(it, f, { get, enumerable: true, configurable: true });
    put('plain', () => t(`rug.name.${kind}`)); put('name', () => `${it.plain} ${size[0]}×${size[1]}`); put('desc', () => t(`rug.text.${kind}`));
  }
}
// Every older thing's name and description too, from the language files (what is said above stays only for a key that is
// missing; what already reads them its own way is left alone, and the backpacks' text is carry.js's)
const texts = (table, fields) => {
  for (const [id, it] of Object.entries(table)) for (const f of fields) if (typeof Object.getOwnPropertyDescriptor(it, f)?.value === 'string' && has(f === 'name' ? `item.${id}` : `item.${id}.${f}`) && !(f === 'desc' && /^(mochila|alforjas)/.test(id))) defineNames({ [id]: it }, 'item', [f]);
};
texts(ITEMS, ['name', 'desc']);
for (const table of [CROPS, FISH, BUGS]) texts(table, ['name']);
for (const it of Object.values(ITEMS)) if (it.wear) it.stack = 1;
for (const it of Object.values(ITEMS)) it.stack ??= it.place ? 10 : 99;

// Which tool is needed, how much it costs to work it (hits: see hitsFor), what drops ([id, minimum, maximum,
// probability]) and what splinters fly when hit. `hand`: blows by hand (if possible).
// None of this grows back: what is felled, mined or mown disappears forever.
const TREE = { tool: 'hacha', hits: 4, chips: 'wood', verb: 'Talar' };
export const HARVEST = {
  oak: { ...TREE, drops: [['madera', 3, 5], ['bellota', 1, 1, 0.3]] },
  // (fruit: what it does not drop if it was just picked or it is not its season: farm.js, dress)
  fruit: { ...TREE, fruit: 'manzana', drops: [['madera', 3, 4], ['manzana', 2, 3]] },
  pear: { ...TREE, fruit: 'pear', drops: [['madera', 3, 4], ['pear', 2, 3]] },
  cherry: { ...TREE, fruit: 'cherry', drops: [['madera', 3, 4], ['cherry', 4, 6]] },
  pine: { ...TREE, drops: [['madera', 3, 5], ['pina', 1, 1, 0.3]] },
  snowPine: { ...TREE, drops: [['madera', 3, 5], ['pina', 1, 1, 0.3]] },
  palm: { ...TREE, hits: 3, fruit: 'coco', drops: [['madera', 2, 3], ['coco', 2, 3]] },
  swampTree: { ...TREE, drops: [['madera', 3, 4], ['fibra', 1, 2, 0.4]] },
  // (what a felled tree leaves: felling.js)
  stump: { tool: 'hacha', hits: 9, chips: 'wood', verb: 'Sacar', drops: [['madera', 1, 1]] },
  cactus: { tool: 'hacha', hits: 2, chips: 'cactus', verb: 'Cortar', drops: [['pulpa', 1, 2], ['fibra', 1, 1, 0.5]] },
  bush: { tool: 'guadana', hand: 2, hits: 1, chips: 'leaf', verb: 'Segar', drops: [['fibra', 1, 2], ['bayas', 1, 2, 0.5], ['semillas', 1, 2, 0.3]] },
  // The wild flowers: picked by hand (or with the scythe)
  margarita: { tool: 'guadana', hand: 1, hits: 1, chips: 'leaf', verb: 'Coger', drops: [['margarita', 1, 1]] },
  diente_leon: { tool: 'guadana', hand: 1, hits: 1, chips: 'leaf', verb: 'Coger', drops: [['diente_leon', 1, 1]] },
  deadBush: { tool: 'guadana', hand: 1, hits: 1, chips: 'twig', verb: 'Segar', drops: [['madera', 1, 1], ['fibra', 1, 2]] },
  rock: { tool: 'pico', hits: 2, chips: 'stone', verb: 'Picar', drops: [['piedra', 2, 3], ['carbon', 1, 1, 0.2], ['cobre', 1, 1, 0.15]] },
  boulder: { tool: 'pico', hits: 6, chips: 'stone', verb: 'Picar', drops: [['piedra', 5, 7], ['carbon', 1, 2, 0.4], ['cobre', 1, 3, 0.6], ['hierro', 1, 2, 0.45], ['oro', 1, 2, 0.3]] },
  snowBoulder: { tool: 'pico', hits: 6, chips: 'stone', verb: 'Picar', drops: [['piedra', 4, 6], ['carbon', 1, 1, 0.3], ['hierro', 1, 3, 0.55], ['oro', 1, 2, 0.35]] },
};

// A tile's grass, mown with the scythe (see gen.js, grassAt): a fibre and, sometimes, seeds
export const GRASS_DROPS = [['fibra', 1, 1], ['semillas', 1, 1, 0.08]];

// Cave veins
const VEIN = (ore, hits, drops) => ({ tool: 'pico', hits, chips: 'stone', verb: 'Picar', drops });
Object.assign(HARVEST, {
  veta_piedra: VEIN('piedra', 2, [['piedra', 2, 4], ['carbon', 1, 1, 0.3]]),
  veta_cobre: VEIN('cobre', 3, [['cobre', 1, 3], ['piedra', 1, 2]]),
  veta_hierro: VEIN('hierro', 4, [['hierro', 1, 3], ['piedra', 1, 1]]),
  veta_oro: VEIN('oro', 5, [['oro', 1, 2]]),
  veta_amatista: VEIN('amatista', 4, [['amatista', 1, 1], ['piedra', 1, 1]]),
  veta_esmeralda: VEIN('esmeralda', 5, [['esmeralda', 1, 1]]),
  veta_rubi: VEIN('rubi', 6, [['rubi', 1, 1]]),
  veta_diamante: VEIN('diamante', 7, [['diamante', 1, 1]]),
  veta_fosil: VEIN('fosil', 3, [['fosil_concha', 1, 1, 0.5], ['fosil_hueso', 1, 1, 0.35], ['fosil_ambar', 1, 1, 0.2], ['piedra', 1, 2]]),
});
// (remedios: wild chamomile grows among the daisies, and a willow felled gives its bark)
if (!apagada('remedios')) { HARVEST.margarita.drops.push(['chamomile', 1, 2, 0.4]); HARVEST.swampTree.drops.push(['willow_bark', 1, 2, 0.8]); }

// How much each tool use tires (in combat.js's tiredness: at 4, half a drumstick less of hunger)
export const TOOL_COST = { hacha: 1, pico: 1, guadana: 0.5, azada: 1, pala: 1, mano: 0.5, regadera: 0.5, cana: 0.5, red: 0.5, hammer: 0.08, sledgehammer: 1.2 };
// [id, n, extra?]: the third element is the stack's own data (new players start with a full canteen: game.js passes it)
export const START_KIT = [['hacha_hierro', 1], ['pico_hierro', 1], ['guadana_hierro', 1], ['azada_hierro', 1], ['pala_hierro', 1], ['hammer', 1], ['manzana', 3], ['canteen', 1, { sips: 4 }]];

// Blows it needs with its tool
export const hitsFor = rule => Math.max(1, Math.ceil(rule.hits / TIERS[4].power));

// What is from a newer version of the game: an id this one does not know (a newer game saved it, or it comes from one
// over the network). It is not used, but it is not deleted either: in the backpack it is set aside and saved again
// (Inventory), in the chests it stays in its slot with a «?» and cannot be taken out, and in the world it is seen as a
// box with «?» (scenes.js, addBuilt) RULE: since what is not known is no longer deleted, an id removed from the game must
// go in LEGACY_ITEMS (if it is swapped for its materials) or in RETIRED (game.js); otherwise, it would stay set aside
// forever as «from a newer version»
export const knownItem = id => !!ITEMS[id] || !!LEGACY_ITEMS[id];
export const UNKNOWN_NAME = 'Algo de una versión más nueva del juego (recarga la página para verlo)';

// What was a backpack item and no longer is (it is now built with B: see pieces.js and buildables.js, which adds
// the furniture and the stations here): on loading a saved game or opening a chest, whatever is still stored is swapped for the
// materials it cost, so no one loses anything. id → [[material, n]…]
// (the home compass, whose needle pointed to your bed or home, is no more: the big map marks the way home instead, route.js home.
// One kept is the pocket compass, which points north; game.js retireItems renames it wherever else things are kept)
export const LEGACY_ITEMS = { valla: [['tablas', 1]], puerta_valla: [['tablas', 3]], brujula: [['compass_north', 1]] };
// Updates a list of slots ({ id, n } or null), in place: what is in LEGACY_ITEMS, by its materials (the first
// in its slot; the others, onto the stacks there are or in the empty slots). What this game does not know stays as it
// is (it is from a newer version: see knownItem). Returns what did not fit: [[material, n]…]
export function modernSlots(slots) {
  const extra = [], spill = [];
  if (!Array.isArray(slots)) return spill;
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i], L = s && LEGACY_ITEMS[s.id];
    if (L) { const n = s.n || 1; slots[i] = { id: L[0][0], n: L[0][1] * n }; for (const [m, k] of L.slice(1)) extra.push([m, k * n]); }
  }
  for (const [m, n] of extra) {
    const same = slots.find(s => s && s.id === m && !s.color);
    if (same) { same.n += n; continue; }
    const free = slots.findIndex(s => !s);
    if (free >= 0) slots[free] = { id: m, n }; else spill.push([m, n]);
  }
  return spill;
}
