// Iconos de los objetos y sprites de recolección: tocón y tierra labrada. Los de los materiales, la comida, las
// semillas, los peces, los bichos, la ropa, las alfombras y los cuadros son de píxel (16×16 con contorno); los de lo
// que se coloca y las herramientas se hacen desde su modelo 3D (three/icons.js).
import { mk, ramp, poly, line, ellipse, blob, outlined } from '../util.js';
import { ITEMS, CROPS, FISH, BUGS } from '../items.js';
import { modelIcon } from '../three/icons.js';

const cache = new Map();

const DRAW = {
  // (an empty sack, folded: burlap, its neck tied with string)
  grain_sack(R) {
    const b = '#b89a6a', d = '#8a7048', l = '#d4bc8c';
    R(3, 6, 10, 8, b); R(4, 5, 8, 1, b); R(3, 13, 10, 1, d); R(12, 6, 1, 8, d);
    for (let y = 7; y < 13; y += 2) R(4, y, 8, 1, l);
    R(6, 2, 4, 3, b); R(5, 4, 6, 1, '#5a4630'); R(7, 1, 2, 1, d);
  },
  madera(R) {
    for (const [y, col] of [[9, '#8a5a30'], [4, '#9a6a3a']]) {
      R(2, y, 11, 5, col); R(2, y, 11, 1, '#b07a44'); R(2, y + 4, 11, 1, '#6a4422');
      R(12, y, 3, 5, '#e0b878'); R(13, y + 1, 1, 3, '#a87a44');
    }
  },
  piedra(R, g) { ellipse(g, 8, 10, 6, 4, '#7e7a72'); ellipse(g, 7, 9, 5, 3, '#9a968d'); R(5, 7, 3, 1, '#c0bcb2'); },
  fibra(R) { for (let i = 0; i < 5; i++) { R(4 + i * 2, 3 + (i % 2), 1, 11, i % 2 ? '#a8b860' : '#7a9a40'); } R(3, 8, 11, 2, '#c8a860'); },
  carbon(R, g) { blob(g, 6, 10, 3, '#2a2a30'); blob(g, 10, 8, 3, '#34343c'); blob(g, 9, 12, 2, '#222228'); R(5, 8, 2, 1, '#6a6a74'); R(9, 6, 2, 1, '#6a6a74'); },
  cobre(R, g) { ellipse(g, 8, 10, 6, 4, '#7e7a72'); ellipse(g, 7, 9, 5, 3, '#9a968d'); for (const [x, y] of [[5, 8], [9, 10], [11, 8], [7, 11]]) R(x, y, 2, 2, '#e08a4a'); },
  hierro(R, g) { ellipse(g, 8, 10, 6, 4, '#7e7a72'); ellipse(g, 7, 9, 5, 3, '#9a968d'); for (const [x, y] of [[5, 8], [9, 10], [11, 8], [7, 11]]) R(x, y, 2, 2, '#e0c4b0'); },
  bellota(R, g) { ellipse(g, 8, 10, 4, 4, '#c8964a'); R(6, 9, 2, 3, '#e0b46a'); ellipse(g, 8, 6, 5, 2, '#6a4a2a'); R(8, 2, 1, 3, '#4a3020'); },
  pina(R) { for (let y = 3; y < 14; y += 2) { const w = 8 - Math.abs(y - 8); R(8 - w / 2, y, w, 2, y % 4 === 1 ? '#8a5a30' : '#6a4422'); } R(8, 1, 1, 2, '#4a7a30'); },
  coco(R, g) { blob(g, 8, 9, 5, '#6a4428'); blob(g, 7, 8, 3, '#8a5a34'); R(6, 6, 1, 1, '#2a1a10'); R(9, 6, 1, 1, '#2a1a10'); R(8, 8, 1, 1, '#2a1a10'); },
  manzana(R, g) { blob(g, 8, 10, 5, '#d8382a'); blob(g, 6, 8, 2, '#ff7a5a'); R(8, 3, 1, 3, '#5a3a20'); R(9, 3, 3, 2, '#4a9a3a'); },
  bayas(R, g) { for (const [x, y] of [[6, 9], [10, 9], [8, 12], [8, 7], [11, 12], [5, 12]]) { blob(g, x, y, 2, '#4a4ab8'); R(x - 1, y - 1, 1, 1, '#9a9aff'); } R(7, 3, 4, 2, '#4a9a3a'); },
  pulpa(R, g) { ellipse(g, 8, 9, 5, 5, '#4f9a52'); ellipse(g, 8, 9, 3, 3, '#ff9ab8'); R(7, 8, 2, 1, '#ffd8e4'); R(4, 6, 1, 1, '#f4f0d0'); R(12, 11, 1, 1, '#f4f0d0'); },
  oro(R, g) { ellipse(g, 8, 10, 6, 4, '#7e7a72'); ellipse(g, 7, 9, 5, 3, '#9a968d'); for (const [x, y] of [[5, 8], [9, 10], [11, 8], [7, 11]]) R(x, y, 2, 2, '#f8d040'); R(9, 10, 1, 1, '#fff6c0'); },
  tablas(R) { for (const [y, col] of [[10, '#c8925a'], [6, '#d8a46a'], [2, '#c8925a']]) { R(1, y, 14, 3, col); R(1, y, 14, 1, '#e8c088'); R(1, y + 3, 14, 1, '#8a5a30'); R(5, y + 1, 1, 1, '#9a6a3a'); R(11, y + 2, 1, 1, '#9a6a3a'); } },
  cuerda(R, g) { ellipse(g, 8, 9, 6, 5, '#c8a860'); ellipse(g, 8, 9, 4, 3, '#a8884a'); ellipse(g, 8, 9, 2, 1, '#c8a860'); for (let x = 3; x < 13; x += 3) R(x, 6, 1, 1, '#e8d090'); R(13, 11, 3, 1, '#c8a860'); },
  tela(R) { R(2, 4, 12, 9, '#e8e0d0'); R(2, 4, 12, 1, '#fffaf0'); for (let x = 3; x < 14; x += 2) R(x, 5, 1, 8, '#d0c8b8'); R(2, 7, 12, 2, '#c0644a'); R(12, 10, 3, 4, '#e8e0d0'); },
  lingote_cobre: (R, g) => ingot(R, g, '#d8844a'),
  lingote_hierro: (R, g) => ingot(R, g, '#b8c2ce'),
  lingote_oro: (R, g) => ingot(R, g, '#f0c840'),
  manzana_asada(R, g) { blob(g, 8, 10, 5, '#a8442a'); blob(g, 6, 8, 2, '#d8744a'); R(8, 3, 1, 3, '#3a2a18'); R(4, 13, 9, 2, '#e8d8b0'); R(5, 6, 1, 1, '#ffd890'); },
  mermelada(R) { R(4, 4, 8, 11, '#8a2a5a'); R(4, 4, 8, 11, '#a83a6a'); R(5, 6, 2, 6, '#d8709a'); R(3, 2, 10, 3, '#e8e0d0'); R(3, 2, 10, 1, '#fffaf0'); R(5, 9, 6, 3, '#f4ecd8'); },
  coco_tostado(R, g) { ellipse(g, 8, 10, 6, 4, '#6a4428'); ellipse(g, 8, 9, 5, 3, '#f4ecd8'); ellipse(g, 8, 9, 3, 2, '#d8b07a'); R(6, 8, 2, 1, '#fff'); },
  pinones(R) { for (const [x, y] of [[4, 9], [7, 7], [10, 9], [6, 11], [9, 12], [12, 12], [3, 12]]) { R(x, y, 2, 3, '#e0c088'); R(x, y, 1, 1, '#fff0c8'); R(x + 1, y + 2, 1, 1, '#a8844a'); } },
  pan_bellota(R, g) { ellipse(g, 8, 10, 7, 4, '#8a5a30'); ellipse(g, 8, 9, 6, 3, '#b07a44'); for (const x of [4, 7, 10]) R(x, 8, 2, 1, '#e0b878'); },
  estofado(R, g) { ellipse(g, 8, 10, 7, 4, '#6a6a76'); ellipse(g, 8, 9, 6, 3, '#c87a3a'); R(5, 8, 2, 2, '#4f9a52'); R(9, 9, 2, 1, '#4a4ab8'); R(10, 7, 1, 1, '#fff0c8'); R(1, 9, 2, 1, '#4a4a54'); R(13, 9, 2, 1, '#4a4a54'); R(7, 2, 1, 3, 'rgba(255,255,255,.5)'); R(10, 1, 1, 3, 'rgba(255,255,255,.4)'); },
  // Lo que se coloca: dibujos de frente, pensados para leerse a 16 píxeles
  harina(R, g) { ellipse(g, 8, 11, 6, 4, '#e8dcc4'); R(4, 4, 8, 8, '#d8c8a0'); R(4, 4, 8, 1, '#b8a878'); R(6, 2, 4, 2, '#c8b890'); R(7, 1, 2, 1, '#8a6a40'); R(5, 7, 6, 3, '#f4ecd8'); R(7, 8, 2, 1, '#e0b850'); },
  alfombra_persa(R) { for (let x = 1; x < 15; x += 2) { R(x, 2, 1, 1, '#f0e0b0'); R(x, 13, 1, 1, '#f0e0b0'); } R(1, 3, 14, 10, '#8a2a2a'); R(2, 4, 12, 8, '#2a3a6a'); R(6, 5, 4, 6, '#c84a3a'); R(5, 6, 6, 4, '#c84a3a'); R(7, 7, 2, 2, '#f0e0b0'); R(3, 5, 1, 1, '#f0e0b0'); R(12, 5, 1, 1, '#f0e0b0'); R(3, 10, 1, 1, '#f0e0b0'); R(12, 10, 1, 1, '#f0e0b0'); },
  alfombra_rayas(R) { for (let x = 1; x < 15; x += 2) { R(x, 2, 1, 1, '#f0e8d8'); R(x, 13, 1, 1, '#f0e8d8'); } R(1, 3, 14, 2, '#c8643a'); R(1, 5, 14, 2, '#e8c060'); R(1, 7, 14, 2, '#3a6a8a'); R(1, 9, 14, 2, '#f0e8d8'); R(1, 11, 14, 2, '#6a8a4a'); },
  alfombra_rombos(R) { R(1, 3, 14, 10, '#3a2a24'); R(2, 4, 12, 8, '#e8dcc0'); for (const [x, c] of [[5, '#3a6a3a'], [10, '#a8442a']]) { R(x, 5, 1, 1, c); R(x - 1, 6, 3, 1, c); R(x - 2, 7, 5, 2, c); R(x - 1, 9, 3, 1, c); R(x, 10, 1, 1, c); } },
  alfombra_trenzada(R) { R(3, 3, 10, 10, '#8a6a4a'); R(2, 4, 12, 8, '#8a6a4a'); R(4, 4, 8, 8, '#c8a070'); R(3, 5, 10, 6, '#c8a070'); R(5, 5, 6, 6, '#6a8a9a'); R(4, 6, 8, 4, '#6a8a9a'); R(6, 6, 4, 4, '#a85a4a'); R(7, 7, 2, 2, '#e8d0a0'); },
  cuadro_valle(R) { R(1, 3, 14, 11, '#5e3b22'); R(2, 4, 12, 9, '#8ac4e8'); R(4, 7, 4, 3, '#8fb0c8'); R(8, 6, 5, 4, '#8fb0c8'); R(2, 9, 12, 2, '#5aa842'); R(2, 11, 12, 2, '#3f8030'); R(11, 5, 2, 1, '#ffe08a'); },
  cuadro_mar(R) { R(1, 3, 14, 11, '#b88454'); R(2, 4, 12, 4, '#f4b07a'); R(2, 6, 12, 2, '#f8d49a'); R(6, 7, 4, 1, '#ffe08a'); R(2, 8, 12, 5, '#2a6aa8'); R(2, 10, 12, 1, '#4a8ac8'); R(8, 5, 2, 3, '#f4f0e8'); R(7, 8, 4, 1, '#6a4a30'); },
  cuadro_flores(R) { R(1, 3, 14, 11, '#c89a48'); R(2, 4, 12, 9, '#4a3428'); R(2, 11, 12, 2, '#8a5a34'); R(6, 8, 4, 3, '#4a7ab8'); R(7, 6, 1, 2, '#3f8030'); R(5, 5, 2, 2, '#e83a4a'); R(8, 4, 2, 2, '#f0d040'); R(10, 6, 2, 2, '#f4f0e8'); R(4, 7, 2, 1, '#e88aa8'); },
  cuadro_noche(R) { R(1, 3, 14, 11, '#3a2a1e'); R(2, 4, 12, 9, '#1a2a5a'); R(11, 5, 2, 2, '#f8f0c0'); R(4, 5, 1, 1, '#f8f0c0'); R(7, 6, 1, 1, '#f8f0c0'); R(2, 10, 12, 3, '#14202e'); R(4, 9, 3, 3, '#2a2a3a'); R(9, 9, 3, 3, '#2a2a3a'); R(5, 10, 1, 1, '#ffd070'); R(10, 10, 1, 1, '#ffd070'); },
  alfombra(R) { R(1, 4, 14, 9, '#8a3a3a'); R(2, 5, 12, 7, '#c0644a'); R(5, 7, 6, 3, '#e8c070'); R(7, 8, 2, 1, '#8a3a3a'); for (let x = 1; x < 15; x += 2) { R(x, 3, 1, 1, '#e8c070'); R(x, 13, 1, 1, '#e8c070'); } },
};
// La carne: un muslo, un filete y una chuleta (a: el color; b: su brillo; c: el borde; marks: las marcas de la parrilla)
const drumstick = (R, g, a, b, c) => { ellipse(g, 6, 6, 5, 5, c); ellipse(g, 6, 6, 4, 4, a); ellipse(g, 5, 5, 2, 2, b); line(g, 9, 9, 13, 13, c); line(g, 9, 10, 12, 13, '#f0e8d8'); R(12, 12, 3, 2, '#f0e8d8'); R(13, 11, 2, 2, '#f0e8d8'); };
const steak = (R, g, a, b, c, marks) => { ellipse(g, 8, 9, 7, 5, c); ellipse(g, 8, 9, 6, 4, a); ellipse(g, 6, 8, 3, 2, b); if (marks) for (const x of [5, 8, 11]) R(x, 6, 1, 6, marks); else { R(9, 10, 3, 1, c); R(5, 11, 2, 1, c); } };
const chop = (R, g, a, b, c, marks) => { R(10, 7, 4, 2, '#f0e8d8'); R(13, 6, 2, 2, '#f0e8d8'); R(13, 8, 2, 2, '#f0e8d8'); ellipse(g, 6, 8, 5, 5, c); ellipse(g, 6, 8, 4, 4, a); ellipse(g, 5, 7, 2, 2, b); if (marks) for (const x of [4, 7]) R(x, 6, 1, 5, marks); };
Object.assign(DRAW, {
  carne_ave: (R, g) => drumstick(R, g, '#f0b0a0', '#fad0c4', '#c87a70'),
  carne_conejo: (R, g) => drumstick(R, g, '#e89088', '#f4b4a8', '#b05a58'),
  carne_vaca: (R, g) => steak(R, g, '#c8383a', '#e86060', '#f0d8c8'),
  carne_cerdo: (R, g) => steak(R, g, '#f09a98', '#fac0b8', '#fff0e4'),
  carne_venado: (R, g) => steak(R, g, '#8a2428', '#b04040', '#d8b8a8'),
  carne_jabali: (R, g) => steak(R, g, '#a03038', '#c85058', '#4a3028'),
  seal_meat: (R, g) => steak(R, g, '#5a1a22', '#7a2a34', '#e8dcc8'),   // (a seal's: near black red, a rind of blubber)
  carne_cordero: (R, g) => chop(R, g, '#d84a50', '#f07a78', '#f4e4d4'),
  carne_cabra: (R, g) => chop(R, g, '#a83a3a', '#c85a58', '#e8d4c0'),
  pollo_asado: (R, g) => drumstick(R, g, '#d89038', '#f0b85a', '#8a5420'),
  conejo_asado: (R, g) => drumstick(R, g, '#b87030', '#d89850', '#6a4018'),
  filete: (R, g) => steak(R, g, '#8a5028', '#a86a38', '#5a3418', '#3a2010'),
  chuleta: (R, g) => chop(R, g, '#c08040', '#dca060', '#7a4c20', '#5a3418'),
  venado_asado: (R, g) => steak(R, g, '#6a3820', '#885030', '#442412', '#2a160a'),
  jabali_asado: (R, g) => steak(R, g, '#7a4424', '#985c34', '#2a1a10', '#2a160a'),
  seal_roast: (R, g) => steak(R, g, '#4a2a1a', '#6a3c24', '#c8a878', '#221208'),
  cordero_asado: (R, g) => chop(R, g, '#a86030', '#c88048', '#6a3c18', '#4a2a10'),
  cabra_asada: (R, g) => chop(R, g, '#8a4c28', '#a86838', '#583018', '#3a2010'),
  flecha(R, g) { line(g, 3, 13, 12, 4, '#b08a58'); line(g, 3, 12, 11, 4, '#c8a878'); poly(g, [[14, 2], [10, 3], [13, 6]], '#8a9098'); R(13, 3, 1, 1, '#c8d0d8'); R(1, 11, 3, 2, '#f4f0e8'); R(3, 13, 2, 2, '#e0dcd0'); R(2, 13, 1, 1, '#c8c0b0'); },
  sidra(R, g) { R(5, 3, 6, 11, '#e8e0a8'); R(6, 6, 4, 7, '#d8b040'); R(6, 6, 4, 1, '#f4e080'); R(5, 14, 6, 1, '#b8ae80'); R(9, 7, 1, 5, '#f0d060'); },
  cerveza(R, g) { R(4, 5, 7, 10, '#a86a30'); R(5, 6, 5, 8, '#d89a30'); R(11, 7, 3, 1, '#7a4a20'); R(13, 7, 1, 5, '#7a4a20'); R(11, 11, 3, 1, '#7a4a20'); ellipse(g, 7, 4, 4, 2, '#fff8ea'); R(5, 6, 1, 2, '#fff8ea'); R(9, 6, 1, 3, '#fff8ea'); },
  hidromiel(R, g) { R(6, 2, 4, 3, '#a87840'); R(5, 5, 6, 10, '#c88a20'); R(6, 6, 4, 8, '#e8b030'); R(6, 7, 1, 5, '#f8d870'); R(5, 8, 6, 3, '#f4ecd8'); R(7, 9, 2, 1, '#c88a20'); },
  piel(R, g) { poly(g, [[3, 3], [6, 4], [10, 4], [13, 3], [12, 7], [14, 13], [10, 12], [6, 12], [2, 13], [4, 7]], '#a87848'); poly(g, [[5, 5], [11, 5], [10, 8], [11, 11], [5, 11], [6, 8]], '#c89868'); R(7, 7, 2, 1, '#dcb488'); },
  cuero(R, g) { ellipse(g, 11, 8, 4, 5, '#6a3e1e'); ellipse(g, 11, 8, 2, 3, '#a06c38'); R(2, 3, 9, 10, '#8a5428'); R(2, 3, 9, 1, '#a87040'); R(2, 12, 9, 1, '#5e3616'); for (let x = 3; x < 10; x += 3) R(x, 7, 2, 1, '#6a3e1e'); },
  hueso(R, g) { line(g, 4, 12, 12, 4, '#e8e0cc'); line(g, 4, 11, 11, 4, '#fff8e8'); for (const [x, y] of [[3, 11], [5, 13], [11, 3], [13, 5]]) blob(g, x, y, 2, '#f4ecd8'); },
  // (the health kit, plan S1: a rolled bandage, a bottle of spirit, needle and thread on a card, two slats with a strap)
  bandage(R) { R(3, 5, 10, 7, '#e8e2d2'); R(3, 5, 10, 1, '#f6f2e8'); R(5, 5, 1, 7, '#cfc6b0'); R(9, 5, 1, 7, '#cfc6b0'); R(11, 9, 3, 4, '#e8e2d2'); R(3, 11, 10, 1, '#bfb49a'); },
  // (a block of ice cut from a pond: a pale slab, its lit top, a crack and a bubble or two)
  ice_block(R, g) { R(3, 5, 10, 9, '#a9cfe2'); poly(g, [[3, 5], [5, 2], [15, 2], [13, 5]], '#e6f5fb'); poly(g, [[13, 5], [15, 2], [15, 11], [13, 14]], '#86b3cc'); R(4, 6, 1, 7, '#d4ecf5'); line(g, 6, 8, 10, 12, '#c8e4ef'); R(9, 7, 1, 1, '#eaf7fc'); R(11, 10, 1, 1, '#eaf7fc'); },
  // (the folk remedies, remedios: a sprig of chamomile heads, a sprig of mint, a curl of willow bark, a poultice folded in cloth)
  chamomile(R) { R(7, 7, 1, 8, '#5a8a3a'); R(4, 9, 3, 1, '#5a8a3a'); R(9, 8, 3, 1, '#5a8a3a'); for (const [x, y] of [[6, 3], [10, 5], [3, 7], [12, 6]]) { R(x - 1, y, 3, 1, '#f4f0e4'); R(x, y - 1, 1, 3, '#f4f0e4'); R(x, y, 1, 1, '#e8b828'); } },
  mint(R) { R(7, 3, 2, 12, '#4a7a34'); for (const [y, w] of [[4, 3], [7, 4], [10, 5]]) { R(7 - w, y, w, 2, '#5aa048'); R(9, y, w, 2, '#5aa048'); R(7 - w, y, w, 1, '#7cc060'); R(9, y, w, 1, '#7cc060'); } },
  willow_bark(R) { R(3, 4, 10, 8, '#7a5a3c'); R(3, 4, 10, 1, '#9a7a56'); R(3, 11, 10, 1, '#4e3826'); for (const x of [5, 8, 11]) R(x, 5, 1, 6, '#5e4430'); R(4, 6, 8, 1, '#c8a878'); },
  poultice(R) { R(3, 5, 10, 8, '#e8e2d2'); R(3, 5, 10, 1, '#f6f2e8'); R(5, 7, 6, 4, '#e0a830'); R(6, 8, 2, 1, '#f4d070'); R(9, 9, 1, 1, '#6a9a44'); R(3, 12, 10, 1, '#bfb49a'); },
  disinfectant(R) { R(6, 2, 4, 2, '#7a5230'); R(7, 4, 2, 2, '#a7c4c8'); R(4, 6, 8, 8, '#8fb6bc'); R(4, 6, 8, 1, '#c4dde0'); R(5, 9, 6, 3, '#f0ead8'); R(7, 10, 2, 1, '#b03a2e'); },
  tattoo_kit(R) { R(2, 4, 12, 9, '#6a452a'); R(2, 4, 12, 1, '#8a5f3c'); R(2, 12, 12, 1, '#4c301c'); R(4, 3, 1, 8, '#aeb6bc'); R(6, 3, 1, 8, '#aeb6bc'); R(8, 2, 2, 5, '#3a2a1e'); R(8, 7, 1, 4, '#d6dde2'); R(11, 4, 2, 7, '#7c8890'); R(3, 9, 10, 1, '#3f2817'); },
  tattoo_ink(R) { R(6, 2, 4, 2, '#7a5230'); R(7, 4, 2, 2, '#8d9aa0'); R(4, 6, 8, 8, '#20262a'); R(4, 6, 8, 1, '#4a555b'); R(5, 8, 1, 4, '#59666d'); R(6, 10, 4, 2, '#e4dcc8'); },
  suture_kit(R) { R(3, 3, 10, 10, '#d9cfb8'); R(3, 3, 10, 1, '#eee6d2'); R(5, 5, 1, 6, '#9aa3ab'); R(5, 4, 1, 1, '#d6dde2'); R(7, 6, 4, 1, '#2e2a26'); R(7, 8, 4, 1, '#2e2a26'); R(7, 10, 3, 1, '#2e2a26'); },
  splint(R) { R(4, 2, 3, 12, '#b08a5a'); R(9, 2, 3, 12, '#b08a5a'); R(4, 2, 3, 1, '#cfa874'); R(9, 2, 3, 1, '#cfa874'); R(3, 6, 10, 2, '#6a4a2c'); R(3, 10, 10, 2, '#6a4a2c'); },
  // (medicine.js: a blister of white tablets on its foil; a brown bottle of capsules with a white label)
  // (phone.js: a dark handset, its lit screen and a button)
  phone(R) { R(5, 1, 6, 14, '#1c1f24'); R(5, 1, 6, 1, '#3a3f48'); R(6, 3, 4, 9, '#5a8cc8'); R(6, 3, 4, 2, '#8fb8e8'); R(7, 13, 2, 1, '#6a707a'); },
  painkiller(R) { R(2, 4, 12, 8, '#c9ced4'); R(2, 4, 12, 1, '#e6eaee'); R(2, 11, 12, 1, '#9aa2aa'); for (const x of [4, 7, 10]) for (const y of [6, 9]) { R(x, y, 2, 2, '#fbfbf8'); R(x, y + 1, 2, 1, '#dcdcd6'); } },
  antibiotic(R) { R(5, 2, 6, 3, '#e8e4dc'); R(5, 2, 6, 1, '#ffffff'); R(4, 5, 8, 10, '#7a4a22'); R(4, 5, 8, 1, '#a06a3a'); R(5, 8, 6, 4, '#f2eee4'); R(6, 9, 4, 1, '#3a6aa8'); R(6, 11, 3, 1, '#b03a2e'); R(11, 6, 1, 8, '#5a3416'); },
  // (a bar of soap, Plan E: cream with a pressed edge and two bubbles)
  soap(R, g) { R(3, 7, 10, 7, '#cfc2a2'); R(3, 7, 10, 1, '#ece4cc'); R(3, 13, 10, 1, '#a89a78'); R(4, 8, 8, 4, '#e2d8bc'); R(5, 9, 6, 1, '#f4eedc'); blob(g, 11, 4, 2, '#eaf4f8'); blob(g, 6, 4, 1, '#ffffff'); R(11, 3, 1, 1, '#ffffff'); },
  // (a can of diesel, Phase 1: a green jerrycan, its three handles on top, the X pressed in its side and a spout)
  fuel_can(R, g) { R(3, 4, 10, 11, '#3e5a34'); R(3, 4, 10, 1, '#5c7c4a'); R(3, 14, 10, 1, '#26381f'); R(12, 5, 1, 9, '#2e4428'); line(g, 4, 6, 11, 13, '#557548'); line(g, 11, 6, 4, 13, '#557548'); R(4, 2, 6, 2, '#2e4428'); R(5, 2, 1, 1, '#1e2a1a'); R(8, 2, 1, 1, '#1e2a1a'); R(11, 1, 2, 3, '#8a8c86'); R(11, 1, 2, 1, '#b4b6b0'); },
  // (the same can, poured: paler and scuffed, its spout left open)
  fuel_can_empty(R, g) { R(3, 4, 10, 11, '#6a7a5e'); R(3, 4, 10, 1, '#8a9a7a'); R(3, 14, 10, 1, '#4a5642'); R(12, 5, 1, 9, '#56644a'); line(g, 4, 6, 11, 13, '#7c8c6c'); line(g, 11, 6, 4, 13, '#7c8c6c'); R(4, 2, 6, 2, '#56644a'); R(5, 2, 1, 1, '#2e3428'); R(8, 2, 1, 1, '#2e3428'); R(11, 2, 2, 2, '#8a8c86'); R(11, 2, 2, 1, '#1a1a18'); R(6, 9, 2, 1, '#9aa88a'); R(9, 12, 1, 1, '#9aa88a'); },
  seal_blubber(R, g) { R(3, 6, 10, 8, '#f0e6cc'); R(3, 6, 10, 1, '#fff8e8'); R(3, 13, 10, 1, '#c8b890'); R(3, 5, 10, 1, '#3a3a40'); R(4, 9, 3, 2, '#e4d4ac'); R(9, 8, 2, 3, '#fffaf0'); },   // (a slab of blubber, its dark skin on top)
  manteca(R, g) { R(3, 9, 10, 6, '#b8784a'); R(3, 9, 10, 1, '#d89a68'); R(3, 14, 10, 1, '#8a5430'); ellipse(g, 8, 8, 5, 3, '#fff8ea'); blob(g, 7, 6, 2, '#ffffff'); R(10, 7, 1, 1, '#e8dcc8'); },
  asta(R, g) { line(g, 5, 15, 8, 3, '#8a6a44'); line(g, 6, 15, 9, 3, '#c8a878'); line(g, 7, 9, 12, 6, '#c8a878'); line(g, 7, 12, 3, 9, '#a8865a'); line(g, 8, 6, 12, 2, '#c8a878'); R(3, 8, 1, 1, '#f0e0c0'); R(12, 5, 1, 1, '#f0e0c0'); R(12, 1, 1, 1, '#f0e0c0'); },
  // (ROADMAP F5: the leather quiver, a tube of hide with its strap and three fletchings; the belt pouch, a small flapped bag on its loop)
  leather_quiver(R, g) { line(g, 3, 3, 13, 14, '#4a2e1c'); poly(g, [[6, 3], [9, 3], [12, 14], [9, 15]], '#7a5030'); poly(g, [[6, 3], [9, 3], [9, 5], [6, 5]], '#4a2e1c'); R(9, 11, 2, 1, '#a8843a'); R(5, 1, 1, 3, '#e8e0d0'); R(7, 0, 1, 3, '#c83a3a'); R(9, 1, 1, 3, '#e8e0d0'); },
  belt_pouch(R, g) { R(3, 2, 10, 2, '#4a2e1c'); R(4, 5, 8, 9, '#7a5030'); R(4, 5, 8, 4, '#5a3a22'); R(7, 8, 2, 2, '#a8843a'); R(4, 13, 8, 1, '#4a2e1c'); R(5, 3, 1, 3, '#4a2e1c'); R(10, 3, 1, 3, '#4a2e1c'); },
  // (Plan R3-4: Paco's deer call, a short horn tube with its leather cord; and his hunting horn on its oak plate)
  deer_call(R, g) { poly(g, [[2, 11], [4, 9], [9, 7], [13, 4], [14, 6], [10, 10], [5, 12], [3, 13]], '#c8b088'); poly(g, [[9, 7], [13, 4], [14, 6], [10, 9]], '#e8dcc0'); R(2, 11, 2, 2, '#5a3a22'); R(6, 9, 1, 3, '#8a5a34'); R(11, 5, 1, 3, '#8a5a34'); line(g, 3, 13, 6, 15, '#6a4a2a'); line(g, 6, 15, 12, 13, '#6a4a2a'); },
  hunting_horn(R, g) { R(1, 2, 14, 12, '#5e3b22'); R(2, 3, 12, 10, '#6e4a2c'); poly(g, [[3, 7], [6, 10], [10, 10], [13, 6], [13, 9], [10, 12], [6, 12], [3, 9]], '#d9c7a2'); R(3, 7, 2, 2, '#3e3026'); R(8, 10, 1, 2, '#c89a48'); R(11, 8, 1, 3, '#c89a48'); line(g, 5, 7, 5, 4, '#8a5a34'); line(g, 11, 7, 11, 4, '#8a5a34'); R(5, 4, 7, 1, '#8a5a34'); },
  // (Plan R3-5: a wolf's hide, grey-buff with a dark saddle; and its rug, the pelt laid flat with a cloth edge)
  wolf_hide(R, g) { poly(g, [[3, 3], [6, 4], [10, 4], [13, 3], [12, 7], [14, 13], [10, 12], [8, 15], [6, 12], [2, 13], [4, 7]], '#8a7e6a'); poly(g, [[6, 4], [10, 4], [9, 9], [8, 13], [7, 9]], '#4e463c'); R(5, 10, 1, 2, '#c8bca4'); R(10, 10, 1, 2, '#c8bca4'); },
  wolf_rug(R, g) { R(1, 4, 14, 9, '#6a4a30'); poly(g, [[2, 5], [5, 6], [11, 6], [14, 5], [13, 8], [14, 12], [11, 11], [5, 11], [2, 12], [3, 8]], '#8a7e6a'); poly(g, [[5, 6], [11, 6], [10, 9], [8, 11], [6, 9]], '#4e463c'); },
  colmillo(R, g) { poly(g, [[3, 13], [6, 14], [11, 11], [14, 3], [9, 8], [4, 10]], '#f0e8d0'); poly(g, [[5, 11], [9, 9], [12, 6], [10, 10], [6, 13]], '#d8ccae'); R(3, 11, 3, 3, '#a8845a'); },
  // (the legends' trophies, legendtrophy.js: the King of the Wood's cream-white hide and his antlered head; the Old One of
  // the Hill's dark hide, silver along its back, and his grizzled head with its long tusks. Mounts and rugs: their 3D model)
  legend_stag_hide(R, g) { poly(g, [[3, 3], [6, 4], [10, 4], [13, 3], [12, 7], [14, 13], [10, 12], [8, 15], [6, 12], [2, 13], [4, 7]], '#d8d0be'); poly(g, [[6, 4], [10, 4], [9, 9], [8, 13], [7, 9]], '#c2b8a4'); R(5, 10, 1, 2, '#ece6d8'); R(10, 10, 1, 2, '#ece6d8'); R(12, 1, 1, 1, '#ffe08a'); },
  legend_boar_hide(R, g) { poly(g, [[3, 3], [6, 4], [10, 4], [13, 3], [12, 7], [14, 13], [10, 12], [8, 15], [6, 12], [2, 13], [4, 7]], '#463c34'); poly(g, [[6, 4], [10, 4], [9, 9], [8, 13], [7, 9]], '#9e988c'); R(7, 5, 2, 3, '#b8b2a6'); R(12, 1, 1, 1, '#ffe08a'); },
  legend_stag_head(R, g) {
    const A = '#c8a878';
    line(g, 6, 7, 3, 1, A); line(g, 4, 4, 1, 3, A); line(g, 3, 2, 5, 0, A);
    line(g, 9, 7, 12, 1, A); line(g, 11, 4, 14, 3, A); line(g, 12, 2, 10, 0, A);
    R(3, 7, 2, 2, '#c2b8a4'); R(11, 7, 2, 2, '#c2b8a4');
    ellipse(g, 8, 9, 3, 3, '#d8d0be'); poly(g, [[6, 10], [10, 10], [9, 15], [7, 15]], '#d8d0be');
    R(6, 9, 1, 1, '#1a1414'); R(9, 9, 1, 1, '#1a1414'); R(7, 14, 2, 1, '#2a2020'); R(7, 8, 1, 1, '#ece6d8');
  },
  legend_boar_head(R, g) {
    poly(g, [[3, 4], [13, 4], [12, 9], [10, 14], [6, 14], [4, 9]], '#463c34');
    R(3, 2, 2, 3, '#2e2620'); R(11, 2, 2, 3, '#2e2620'); R(5, 3, 6, 2, '#9e988c'); R(6, 5, 4, 2, '#8e887c');
    R(6, 12, 4, 3, '#2e2620'); R(6, 13, 1, 1, '#120e0c'); R(9, 13, 1, 1, '#120e0c');
    line(g, 5, 13, 3, 9, '#e6dcc4'); line(g, 10, 13, 12, 9, '#e6dcc4');
    R(5, 8, 1, 1, '#120e0c'); R(10, 8, 1, 1, '#120e0c');
  },
});
Object.assign(DRAW, {
  semilla_manzano(R) { seedPacket(R, '#d8382a', '#4a9a3a'); },
  // (the orchard: a pear, a pair of cherries on their stalks, and the saplings, their roots in sacking)
  pear(R, g) { ellipse(g, 8, 11, 5, 4, '#b4a640'); ellipse(g, 8, 7, 3, 3, '#b4a640'); ellipse(g, 7, 10, 3, 3, '#cabd58'); R(7, 5, 2, 3, '#cabd58'); R(8, 1, 1, 4, '#5a3a20'); R(9, 2, 3, 1, '#4a8a3a'); R(11, 10, 2, 3, '#b0843c'); },
  cherry(R, g) { line(g, 5, 10, 9, 2, '#5a7a34'); line(g, 11, 9, 9, 2, '#5a7a34'); R(9, 1, 4, 2, '#4a8a3a'); R(10, 1, 2, 1, '#6aa850'); blob(g, 5, 12, 3, '#a01a26'); blob(g, 11, 11, 3, '#b0222e'); R(4, 10, 1, 1, '#e87878'); R(10, 9, 1, 1, '#f09090'); },
  pear_sapling(R, g) { sapling(R, g, '#4e7a34', '#648f42', '#b4a640'); },
  cherry_sapling(R, g) { sapling(R, g, '#5a8238', '#74984a', '#a01a26'); },
  cana(R, g) { line(g, 2, 15, 13, 1, '#8a5a30'); line(g, 3, 15, 14, 1, '#6a4422'); line(g, 14, 1, 15, 10, '#e8e0d0'); R(14, 10, 2, 2, '#e83a3a'); R(4, 12, 3, 2, '#4a4a54'); },
  huevo_pato(R, g) { ellipse(g, 8, 9, 5, 6, '#e8eadc'); ellipse(g, 6, 7, 2, 2, '#ffffff'); R(10, 12, 2, 1, '#c8cab8'); },
  huevo_oro(R, g) { ellipse(g, 8, 9, 5, 6, '#e8b830'); ellipse(g, 6, 7, 2, 2, '#fff0a0'); R(10, 12, 2, 1, '#a87810'); R(12, 3, 1, 1, '#ffffff'); R(3, 12, 1, 1, '#ffffff'); },
  plumas(R, g) { for (const [x, c] of [[4, '#f4f0e8'], [8, '#e0dcd0'], [11, '#f4f0e8']]) { line(g, x, 15, x + 3, 2, '#c8c0b0'); ellipse(g, x + 2, 7, 2, 5, c); } },
  leche_cabra(R) { R(5, 3, 6, 2, '#b0563a'); R(4, 5, 8, 10, '#f4f2ec'); R(4, 5, 8, 1, '#ffffff'); R(5, 8, 6, 4, '#8a7a6a'); R(6, 9, 4, 2, '#e8e2d8'); R(4, 14, 8, 1, '#c8c4bc'); },
  nata(R, g) { R(3, 9, 10, 6, '#c8925a'); R(3, 9, 10, 1, '#e0b070'); ellipse(g, 8, 8, 5, 3, '#fffaf0'); blob(g, 8, 5, 2, '#fffaf0'); R(7, 3, 2, 1, '#fffaf0'); },
  mantequilla(R) { R(2, 10, 12, 4, '#d8d0c0'); R(3, 6, 10, 5, '#f8e080'); R(3, 6, 10, 1, '#fff4b0'); R(11, 6, 2, 5, '#e8c860'); R(5, 8, 4, 1, '#fff4b0'); },
  queso_cabra(R, g) { ellipse(g, 8, 10, 6, 4, '#f4f0e4'); R(2, 8, 12, 3, '#f4f0e4'); ellipse(g, 8, 8, 6, 2, '#fffaf2'); R(5, 10, 1, 1, '#d8d0c0'); R(10, 11, 1, 1, '#d8d0c0'); R(4, 6, 3, 1, '#7a9a4a'); },
  lana_fina(R, g) { for (const [x, y] of [[5, 7], [10, 7], [7, 11], [11, 11], [4, 11]]) blob(g, x, y, 3, '#fbf8f0'); R(6, 5, 1, 1, '#ffffff'); R(12, 3, 1, 1, '#ffe08a'); R(13, 2, 1, 1, '#ffe08a'); },
  angora(R, g) { for (const [x, y] of [[5, 8], [10, 8], [8, 11]]) blob(g, x, y, 3, '#ece4ec'); R(4, 6, 2, 1, '#ffffff'); R(10, 12, 2, 1, '#d8ccd8'); },
  fieltro(R) { R(2, 4, 12, 9, '#a86a7a'); R(2, 4, 12, 1, '#c88a9a'); R(2, 12, 12, 1, '#7a4a5a'); R(12, 10, 3, 4, '#a86a7a'); for (let x = 4; x < 13; x += 3) R(x, 7, 1, 1, '#7a4a5a'); },
  trufa(R, g) { blob(g, 8, 10, 5, '#3a2a22'); blob(g, 7, 9, 3, '#4a382c'); for (const [x, y] of [[6, 8], [9, 11], [10, 8], [5, 11]]) R(x, y, 1, 1, '#24180f'); R(3, 14, 10, 1, '#6a4428'); },
  straw(R) { for (let i = 0; i < 6; i++) R(3 + i * 2 - (i % 2), 3 + (i % 3), 1, 11 - (i % 2), i % 2 ? '#e0c078' : '#c8a458'); R(2, 8, 12, 2, '#9a7438'); R(2, 8, 12, 1, '#b48c4a'); },
  heno(R) { R(2, 6, 12, 8, '#d8b860'); R(2, 6, 12, 1, '#f0d890'); for (let x = 3; x < 14; x += 2) R(x, 7, 1, 7, '#b8983a'); R(2, 9, 12, 1, '#8a5a30'); R(2, 12, 12, 1, '#8a5a30'); R(1, 5, 2, 1, '#f0d890'); R(13, 4, 2, 1, '#f0d890'); },
  cepillo(R) { R(2, 7, 12, 4, '#8a5a30'); R(2, 7, 12, 1, '#b07a44'); for (let x = 3; x < 14; x += 2) R(x, 11, 1, 3, '#3a2a1e'); R(5, 5, 6, 2, '#6a4422'); },
  herraduras(R, g) { for (const [ox, oy] of [[0, 0], [6, 5]]) { R(1 + ox, 2 + oy, 2, 7, '#8a929a'); R(7 + ox, 2 + oy, 2, 7, '#8a929a'); R(3 + ox, 8 + oy, 4, 2, '#8a929a'); R(1 + ox, 2 + oy, 1, 7, '#c8d0d8'); } },
  alforjas(R) { R(1, 5, 6, 9, '#8a5a34'); R(9, 5, 6, 9, '#8a5a34'); R(6, 3, 4, 3, '#6a4422'); R(1, 5, 6, 3, '#6a4422'); R(9, 5, 6, 3, '#6a4422'); R(3, 7, 2, 2, '#e8c050'); R(11, 7, 2, 2, '#e8c050'); },
  pelota(R, g) { blob(g, 8, 9, 5, '#e84a3a'); R(3, 8, 11, 2, '#f8e8d8'); blob(g, 6, 6, 1, '#ff9a8a'); },
  cana_fibra(R, g) { line(g, 2, 15, 13, 1, '#2a4a6a'); line(g, 3, 15, 14, 1, '#1a3048'); for (const [x, y] of [[6, 10], [9, 6]]) R(x, y, 2, 1, '#e8c050'); line(g, 14, 1, 15, 10, '#e8e0d0'); R(14, 10, 2, 2, '#e83a3a'); R(4, 12, 3, 2, '#c8a048'); },
  // (two panes, leaning; and a bell of glass over a sprout)
  glass(R) { R(3, 2, 8, 10, '#7fa69a'); R(4, 3, 6, 8, '#c4dcd8'); R(5, 4, 1, 5, '#eef8f6'); R(6, 4, 1, 3, '#e0f0ee'); R(6, 5, 8, 10, '#6f978a'); R(7, 6, 6, 8, '#b4d2cc'); R(8, 7, 1, 5, '#f2fbf9'); R(9, 7, 1, 3, '#dcefec'); R(12, 13, 1, 1, '#8fb8ac'); },
  cloche(R) { R(7, 1, 2, 2, '#b4d0cc'); R(6, 3, 4, 1, '#a8c8c4'); R(4, 4, 8, 1, '#a8c8c4'); R(3, 5, 10, 9, '#a4c4c0'); R(4, 5, 8, 9, '#cfe4e0'); R(7, 10, 2, 4, '#5a8a3c'); R(5, 9, 3, 2, '#6fa048'); R(8, 8, 3, 2, '#7cb052'); R(5, 6, 1, 6, '#f4fcfa'); R(6, 5, 1, 2, '#f4fcfa'); R(2, 14, 12, 1, '#8fb0aa'); },
  // (a lump of manure with its straw)
  manure(R) { R(3, 9, 10, 5, '#3f3123'); R(4, 7, 8, 2, '#4a3a2a'); R(6, 5, 4, 2, '#54432f'); R(2, 12, 12, 2, '#2c2118'); R(5, 8, 2, 1, '#665038'); R(9, 10, 2, 1, '#5a4631'); R(7, 6, 2, 1, '#6b5540'); R(4, 11, 1, 1, '#1f1711'); R(11, 11, 1, 1, '#1f1711'); R(8, 12, 2, 1, '#1f1711'); R(3, 8, 3, 1, '#c8a458'); R(10, 6, 3, 1, '#b08c48'); R(8, 9, 1, 2, '#c8a458'); R(12, 9, 2, 1, '#e0c078'); R(5, 13, 3, 1, '#9a7438'); },
  abono(R) { R(3, 4, 10, 11, '#8a6a44'); R(3, 4, 10, 2, '#a8865a'); R(5, 8, 6, 3, '#4a3020'); R(6, 1, 4, 3, '#6aa84a'); },
  huevo(R, g) { ellipse(g, 8, 9, 4, 5, '#f4ecd8'); R(6, 6, 2, 2, '#ffffff'); R(10, 12, 1, 1, '#d8c8a8'); },
  leche(R) { R(5, 3, 6, 11, '#f4f4f0'); R(5, 3, 6, 2, '#5a8ab8'); R(6, 1, 4, 2, '#e8e0d0'); R(6, 8, 4, 3, '#5a8ab8'); R(10, 4, 1, 10, '#c8c8c0'); },
  lana(R, g) { for (const [x, y] of [[6, 7], [10, 7], [8, 10], [5, 11], [11, 11], [8, 5]]) blob(g, x, y, 3, '#f4f0e8'); R(6, 6, 2, 1, '#ffffff'); },
  miel(R) { R(4, 5, 8, 10, '#e8a020'); R(4, 5, 8, 10, '#f0b030'); R(5, 7, 2, 6, '#f8d070'); R(3, 2, 10, 3, '#a8764a'); R(6, 9, 4, 3, '#f4ecd8'); },
  tortilla(R, g) { ellipse(g, 8, 10, 7, 4, '#f0d070'); ellipse(g, 8, 9, 6, 3, '#f8e090'); R(5, 8, 2, 1, '#c8a040'); R(10, 10, 2, 1, '#c8a040'); },
  queso(R, g) { poly(g, [[2, 12], [14, 12], [14, 6], [2, 9]], '#f0c840'); poly(g, [[2, 9], [14, 6], [11, 4], [2, 8]], '#f8e070'); R(6, 10, 2, 1, '#c8a020'); R(11, 8, 2, 2, '#c8a020'); },
  pan(R, g) { ellipse(g, 8, 10, 7, 4, '#b07a3a'); ellipse(g, 8, 9, 6, 3, '#d0a060'); for (const x of [4, 7, 10]) R(x, 8, 2, 1, '#f0d090'); },
  baked_potato(R, g) { ellipse(g, 8, 10, 6, 4, '#8a5c30'); R(4, 8, 8, 2, '#f0e2b4'); R(7, 7, 2, 2, '#f4d860'); },
  potato_omelette(R, g) { ellipse(g, 8, 10, 7, 4, '#b8822e'); ellipse(g, 8, 9, 6, 3, '#e2b84c'); poly(g, [[8, 9], [15, 8], [14, 12]], '#f2dc8c'); },
  garlic_soup(R, g) { ellipse(g, 8, 10, 7, 4, '#e8e0d0'); ellipse(g, 8, 9, 6, 3, '#a2522c'); R(5, 8, 3, 2, '#d8b070'); R(9, 8, 2, 2, '#eeb030'); },
  bean_stew(R, g) { ellipse(g, 8, 10, 7, 4, '#a87a50'); ellipse(g, 8, 9, 6, 3, '#8e7238'); R(5, 8, 2, 1, '#9aa85a'); R(9, 9, 2, 1, '#b4c468'); R(7, 10, 2, 1, '#d8b870'); },
  tarta_calabaza(R, g) { ellipse(g, 8, 10, 7, 4, '#c8925a'); ellipse(g, 8, 9, 6, 3, '#e8822a'); R(7, 7, 2, 2, '#ffffff'); },
  sopa_verduras(R, g) { ellipse(g, 8, 10, 7, 4, '#e8e0d0'); ellipse(g, 8, 9, 6, 3, '#c87a3a'); R(5, 8, 2, 1, '#f08a2a'); R(9, 9, 2, 1, '#5aa842'); R(7, 2, 1, 3, 'rgba(255,255,255,.6)'); },
  pescado_asado(R, g) { ellipse(g, 8, 11, 7, 3, '#e8e0d0'); ellipse(g, 8, 9, 5, 2, '#c87a3a'); poly(g, [[12, 9], [15, 7], [15, 11]], '#a85a2a'); R(5, 8, 1, 1, '#2a1c22'); },
  mermelada_fresa(R) { R(4, 4, 8, 11, '#c83a4a'); R(5, 6, 2, 6, '#e87a8a'); R(3, 2, 10, 3, '#e8e0d0'); R(6, 9, 4, 3, '#f4ecd8'); },
  palomitas(R, g) { R(4, 8, 8, 7, '#e83a3a'); R(6, 8, 2, 7, '#ffffff'); R(10, 8, 1, 7, '#ffffff'); for (const [x, y] of [[5, 6], [8, 5], [11, 6], [7, 3], [10, 3]]) blob(g, x, y, 2, '#f8f0c8'); },
  tostada_miel(R) { R(3, 4, 10, 10, '#c8925a'); R(4, 5, 8, 8, '#e8c088'); R(5, 6, 6, 4, '#f0b030'); R(6, 10, 3, 2, '#f0b030'); },
});
Object.assign(DRAW, {
  amatista: (R, g) => gem(R, g, '#9a5ae0'), esmeralda: (R, g) => gem(R, g, '#3ac870'), rubi: (R, g) => gem(R, g, '#e83a4a'), diamante: (R, g) => gem(R, g, '#c8f0ff'),
  fosil_concha(R, g) { ellipse(g, 8, 9, 6, 5, '#c8b898'); for (let r = 4; r > 0; r -= 1.5) ellipse(g, 8 + (4 - r) / 2, 9, r, r * 0.8, r % 3 < 1.5 ? '#a89878' : '#d8c8a8'); },
  fosil_hueso(R) { R(3, 7, 10, 3, '#e8e0c8'); R(2, 5, 3, 3, '#e8e0c8'); R(2, 9, 3, 3, '#e8e0c8'); R(11, 5, 3, 3, '#e8e0c8'); R(11, 9, 3, 3, '#e8e0c8'); R(4, 8, 8, 1, '#c8c0a8'); },
  fosil_ambar(R, g) { blob(g, 8, 9, 5, '#e89a20'); blob(g, 7, 8, 3, '#f8c050'); R(7, 9, 2, 1, '#2a1c22'); R(6, 8, 1, 1, '#2a1c22'); R(9, 8, 1, 1, '#2a1c22'); },
  moneda_antigua(R, g) { blob(g, 8, 8, 6, '#c8a030'); blob(g, 8, 8, 4, '#e8c050'); R(7, 5, 2, 6, '#a88020'); R(5, 7, 6, 2, '#a88020'); },
  calavera(R) { R(4, 3, 8, 7, '#f0ece0'); R(5, 10, 6, 3, '#f0ece0'); R(5, 5, 2, 2, '#2a1c22'); R(9, 5, 2, 2, '#2a1c22'); R(7, 8, 2, 1, '#2a1c22'); for (const x of [6, 8, 10]) R(x, 11, 1, 2, '#c8c4b8'); },
  baba(R, g) { ellipse(g, 8, 11, 6, 3, '#6ad84a'); ellipse(g, 8, 9, 4, 3, '#8ae86a'); R(6, 8, 2, 1, '#ffffff'); },
  // Mapas: el pergamino en blanco y el dibujado (tierra, agua y una cruz)
  mapa_vacio(R) { R(3, 3, 10, 10, '#e8d8b0'); R(3, 3, 10, 1, '#c8b088'); R(3, 12, 10, 1, '#b89868'); R(2, 3, 1, 10, '#a8764a'); R(13, 3, 1, 10, '#a8764a'); },
  // (the halves of Inés's map, missions/strongbox.js: old yellowed paper torn down a jagged line; a dotted way and half of the
  // cross on each one)
  map_half_a(R) { R(2, 3, 7, 10, '#d8c48e'); R(2, 3, 1, 10, '#8a6a3e'); for (const [y, w] of [[3, 7], [5, 8], [7, 6], [9, 8], [11, 7]]) R(2 + w, y, 1, 2, '#c8b07a'); R(3, 4, 4, 3, '#8aa060'); for (const x of [4, 6, 8]) R(x, 9, 1, 1, '#7a3a24'); R(8, 7, 1, 1, '#b8282a'); R(7, 6, 1, 1, '#b8282a'); R(3, 12, 5, 1, '#b89c66'); },
  // (a whole old map, treasure.js: yellowed, rolled at the sides, a dotted way to a red X)
  treasure_map(R) { R(2, 3, 12, 10, '#d8c48e'); R(2, 3, 1, 10, '#8a6a3e'); R(13, 3, 1, 10, '#8a6a3e'); R(3, 4, 4, 3, '#8aa060'); R(9, 9, 4, 3, '#5a86a8'); for (const [x, y] of [[4, 9], [6, 10], [8, 9], [9, 7]]) R(x, y, 1, 1, '#7a3a24'); R(10, 5, 1, 1, '#b8282a'); R(11, 6, 1, 1, '#b8282a'); R(11, 4, 1, 1, '#b8282a'); R(10, 7, 1, 1, '#b8282a'); },
  // (strangerjob.js: a folded letter with a red seal, and a parcel tied with string)
  sealed_letter(R) { R(3, 5, 10, 7, '#efe6cf'); R(3, 5, 10, 1, '#d8ccb0'); R(4, 6, 1, 1, '#c8bca0'); R(11, 6, 1, 1, '#c8bca0'); R(7, 8, 2, 2, '#b8282a'); R(7, 8, 1, 1, '#d84a3a'); },
  lasso(R) { const c = '#c8a870', d = '#8a6a3e'; R(4, 3, 8, 1, c); R(3, 4, 1, 6, c); R(12, 4, 1, 6, c); R(4, 10, 8, 1, c); R(5, 5, 6, 1, d); R(5, 5, 1, 4, d); R(10, 5, 1, 4, d); R(5, 9, 6, 1, d); R(11, 10, 1, 3, c); R(12, 12, 2, 1, c); },
  small_parcel(R) { R(3, 5, 10, 8, '#b8895a'); R(3, 5, 10, 1, '#c89a6a'); R(3, 12, 10, 1, '#8a6038'); R(7, 5, 1, 8, '#e8dcb8'); R(3, 8, 10, 1, '#e8dcb8'); R(6, 4, 3, 1, '#e8dcb8'); },
  map_half_b(R) { R(7, 3, 7, 10, '#d8c48e'); R(13, 3, 1, 10, '#8a6a3e'); for (const [y, w] of [[3, 0], [5, -1], [7, 1], [9, -1], [11, 0]]) R(7 + w, y, 1, 2, '#c8b07a'); R(9, 8, 4, 4, '#5a86a8'); for (const x of [8, 10]) R(x, 6, 1, 1, '#7a3a24'); R(9, 5, 1, 1, '#b8282a'); R(10, 4, 1, 1, '#b8282a'); R(8, 12, 5, 1, '#b89c66'); },
  // (the rattle: three knuckle bones tied on a cord, with a loop to throw it by)
  rattle(R, g) { line(g, 3, 3, 8, 8, '#b89a62'); line(g, 4, 3, 9, 8, '#8a6e40'); blob(g, 3, 3, 2, '#b89a62'); for (const [x, y] of [[8, 9], [11, 8], [10, 12]]) { blob(g, x, y, 2, '#ece2c8'); R(x - 1, y - 1, 1, 1, '#fffaf0'); R(x, y + 1, 1, 1, '#b8ac90'); } R(8, 10, 3, 1, '#8a6e40'); },
  // (papermap.js: a sheet folded in three, sepia, a coast and a path in ink and a pencil cross; no red dot of yours)
  paper_map(R) { R(2, 3, 12, 10, '#e2cc98'); R(6, 3, 1, 10, '#b89868'); R(10, 3, 1, 10, '#b89868'); R(2, 12, 12, 1, '#a8854c'); R(3, 5, 3, 1, '#6a4a2a'); R(3, 6, 1, 3, '#6a4a2a'); R(7, 8, 3, 1, '#8a6a42'); R(11, 6, 2, 1, '#8a6a42'); R(12, 9, 1, 1, '#46423c'); R(11, 10, 1, 1, '#46423c'); R(13, 10, 1, 1, '#46423c'); R(11, 8, 1, 1, '#46423c'); R(13, 8, 1, 1, '#46423c'); },
  mapa(R) { R(3, 3, 10, 10, '#e8d8b0'); R(4, 4, 5, 4, '#7ab85a'); R(8, 7, 4, 4, '#5a9ad8'); R(4, 9, 3, 3, '#c8b070'); R(2, 3, 1, 10, '#a8764a'); R(13, 3, 1, 10, '#a8764a'); R(9, 5, 1, 1, '#e83a3a'); R(10, 4, 1, 1, '#e83a3a'); R(10, 6, 1, 1, '#e83a3a'); R(11, 5, 1, 1, '#e83a3a'); },
  frasco(R) { R(6, 1, 4, 2, '#a8764a'); R(7, 3, 2, 3, '#d8eef8'); R(4, 6, 8, 8, '#d8eef8'); R(5, 7, 6, 6, '#a8cce0'); R(5, 7, 2, 3, '#f4fbff'); },
  clay(R, g) { ellipse(g, 8, 10, 6, 4, '#8a5f45'); ellipse(g, 7, 9, 5, 3, '#a87558'); R(5, 7, 3, 1, '#c29274'); R(9, 10, 2, 1, '#8a5f45'); },   // (a wet lump)
  brick(R) { R(2, 8, 10, 5, '#9a5a44'); R(2, 8, 10, 1, '#b87058'); R(3, 7, 10, 1, '#b87058'); R(4, 6, 10, 1, '#c07c64'); R(12, 7, 2, 5, '#7a4434'); R(4, 10, 1, 1, '#7a4434'); R(8, 11, 1, 1, '#b87058'); },
  tinderbox(R, g) { R(2, 9, 12, 5, '#8a8f94'); R(2, 9, 12, 1, '#b4bac0'); R(2, 13, 12, 1, '#5e6368'); R(4, 10, 5, 2, '#2a2420'); R(3, 3, 8, 2, '#3a3e44'); R(3, 5, 2, 2, '#3a3e44'); R(9, 5, 2, 2, '#3a3e44'); R(4, 3, 6, 1, '#6a7078'); blob(g, 12, 5, 2, '#d8d2c4'); R(11, 4, 1, 1, '#f4f0e8'); },   // (a tin box of char cloth, the steel striker over it and a flint)
  lamp_oil(R) { R(7, 1, 2, 2, '#8a5a32'); R(7, 3, 2, 2, '#cfe4ec'); R(5, 5, 6, 9, '#cfe4ec'); R(6, 8, 4, 5, '#d8a838'); R(6, 7, 4, 1, '#f0cc60'); R(6, 6, 1, 3, '#f4fbff'); },   // (a small glass bottle of yellow oil, corked)
  oil_lamp(R) { R(3, 9, 9, 4, '#a85a36'); R(4, 13, 7, 1, '#7a3c22'); R(11, 9, 3, 2, '#a85a36'); R(4, 9, 7, 1, '#c87848'); R(1, 9, 3, 2, '#7a3c22'); R(1, 7, 2, 2, '#3a2a1a'); R(1, 4, 2, 3, '#ffb040'); R(1, 5, 1, 1, '#fff0b0'); },   // (a clay oil lamp, its wick alight at the spout)
  // Alambique: base de piedra, el soporte con el quemador y tres frascos
  // The rowing boat, side on: its strakes one over the other, the high stem and the two oars
  barca(R) { R(1, 6, 1, 2, '#6f5138'); R(14, 6, 1, 2, '#6f5138'); R(1, 8, 14, 1, '#b99468'); R(1, 9, 14, 1, '#9a7650'); R(2, 10, 12, 1, '#84623f'); R(2, 11, 12, 1, '#9a7650'); R(3, 12, 10, 1, '#6f5138'); R(4, 13, 8, 1, '#584029'); for (let i = 0; i < 6; i++) { R(4 + i, 7 - i, 1, 1, '#c9b48e'); R(11 - i, 7 - i, 1, 1, '#d8c5a0'); } R(10, 1, 2, 2, '#c9b48e'); R(3, 1, 2, 2, '#d8c5a0'); },
  // (the other boats, boats.js: the hull low, with a mast and its sail, or an outboard on the stern)
  sailboat(R) { R(1, 11, 14, 1, '#b99468'); R(2, 12, 12, 1, '#9a7650'); R(3, 13, 10, 1, '#6f5138'); R(4, 14, 8, 1, '#584029'); R(7, 1, 1, 10, '#7a5a38'); for (let i = 0; i < 8; i++) R(8, 2 + i, 1 + Math.floor(i * 0.7), 1, '#ece6d6'); R(8, 9, 6, 1, '#8a6a44'); R(3, 3, 4, 1, '#d8d0bc'); for (let i = 0; i < 5; i++) R(6 - i, 4 + i, 1 + i, 1, '#d8d0bc'); },
  motorboat(R) { R(1, 9, 12, 1, '#c8ccd0'); R(1, 10, 12, 1, '#9fa6ad'); R(2, 11, 11, 1, '#7d868f'); R(3, 12, 9, 1, '#5c656e'); R(4, 13, 7, 1, '#454c54'); R(12, 4, 3, 4, '#2f4256'); R(12, 4, 3, 1, '#4a6078'); R(13, 8, 1, 5, '#25282a'); R(12, 13, 3, 1, '#25282a'); R(4, 7, 2, 2, '#a8322a'); R(8, 6, 1, 3, '#6a5136'); },
  caballo(R) { R(6, 2, 4, 12, '#c8a030'); R(6, 2, 4, 2, '#e8c050'); R(4, 12, 8, 2, '#a88020'); R(7, 5, 2, 1, '#6a4a10'); R(10, 3, 3, 1, '#e83a3a'); },
  compass_north(R, g) { blob(g, 8, 8, 6, '#9aa2aa'); blob(g, 8, 8, 5, '#eef0ec'); R(7, 3, 2, 5, '#d83a32'); R(7, 8, 2, 5, '#3a3e46'); R(7, 1, 2, 1, '#2a2c30'); R(7, 7, 2, 2, '#c8a030'); },   // (silver; red half to the north)
  oar(R, g) { line(g, 2, 14, 10, 6, '#9a6a3a'); line(g, 3, 14, 11, 6, '#6a4422'); R(10, 3, 3, 3, '#b07a44'); R(11, 2, 3, 3, '#c89058'); R(12, 1, 3, 2, '#c89058'); R(1, 14, 2, 2, '#5a3a20'); },   // (a spare oar: mainstory.js)
});
// What the sea bed and the bottom of lakes give (dive.js): a scallop shell, a pearl in its open oyster, a frond of
// seaweed and a mussel. Pale against the dark slot, the way they are found against the sand
Object.assign(DRAW, {
  seashell(R, g) {
    poly(g, [[8, 14], [1.5, 7], [2, 4], [4.5, 2], [8, 1.5], [11.5, 2], [14, 4], [14.5, 7]], '#e8c8b4');
    poly(g, [[8, 13], [3, 7], [3.5, 4.5], [5.5, 3], [8, 2.5], [10.5, 3], [12.5, 4.5], [13, 7]], '#f4dccb');
    for (const x of [2, 5, 8, 11, 14]) line(g, 8, 13, x, x === 8 ? 2 : x === 2 || x === 14 ? 6 : 3, '#cfa48e');   // (the ribs, from the hinge)
    R(5, 12, 6, 2, '#d8b29c'); R(6, 12, 4, 1, '#ecd0bc');   // (the hinge and its ears)
    R(5, 4, 2, 1, '#fff6ee'); R(10, 4, 1, 2, '#fff6ee');
  },
  pearl(R, g) {
    ellipse(g, 8, 11, 7, 3, '#7a7268'); ellipse(g, 8, 11, 6, 2, '#cfc8d6'); R(4, 11, 3, 1, '#e4dfea');   // (the open oyster, its mother-of-pearl)
    blob(g, 8, 8, 4, '#d8d0c8'); blob(g, 8, 8, 3, '#f2ede6'); R(6, 6, 2, 2, '#ffffff'); R(9, 10, 2, 1, '#cdbfc4');
  },
  seaweed(R) {
    // (three fronds swaying, a holdfast at the foot)
    for (const [x0, h, a, b] of [[4, 11, '#3e6a34', '#5a8a44'], [8, 13, '#4a7a3a', '#6a9a4a'], [12, 10, '#3a6232', '#58843f']]) {
      for (let y = 0; y < h; y++) { const x = Math.round(x0 + Math.sin((y + x0) * 0.7) * 1.2); R(x, 14 - y, 2, 1, y % 3 ? a : b); }
    }
    R(3, 14, 11, 2, '#6a5a3a'); R(4, 14, 9, 1, '#8a7a52');
  },
  mussel(R, g) {
    poly(g, [[2.5, 13.5], [3.5, 9], [7, 4.5], [11.5, 2], [14, 2.5], [13, 6], [9, 11], [5, 14]], '#232a38');
    poly(g, [[4, 12], [5, 9], [8, 5.5], [11.5, 3.5], [12.5, 4], [11, 6.5], [8, 10], [5.5, 12.5]], '#2f3a50');
    line(g, 4, 12, 12, 4, '#46587a');   // (the gape between the two halves)
    R(6, 9, 1, 1, '#7a8cb0'); R(9, 5, 2, 1, '#7a8cb0'); R(12, 3, 1, 1, '#9aaac8');
    R(2, 13, 2, 1, '#5a4a3a');   // (the hinge, brown)
  },
});
// The guns (firearms.js), laid like the tools: the butt down at the left, the muzzle up at the right. The hunting rifle, long
// and slim, its bolt knob behind the action; the shotgun, shorter, its two barrels one over the other. And their rounds,
// two of each standing: brass cases with a copper point; red paper hulls on a brass head, their crimped mouths
const GUN_PAL = { h: '#8a9098', s: '#565b62', S: '#383b41', B: '#26282c', k: '#141518', l: '#b07a44', w: '#8a5630', d: '#5e3a1e', p: '#2e2018' };
Object.assign(DRAW, {
  hunting_rifle(R) {
    px(R, 0, 0, [
      '................',
      '..............h.',
      '.............hB.',
      '............hB..',
      '...........hB...',
      '..........hBl...',
      '.........hBlw...',
      '........hBlwd...',
      '.......hBwd.....',
      '......hsSd......',
      '.....hsSS.......',
      '....lwkSk.......',
      '...lwwdk........',
      '..lwwwd.........',
      '.plwwdd.........',
      '..ppdd..........'], GUN_PAL);
  },
  shotgun(R) {
    px(R, 0, 0, [
      '................',
      '................',
      '...........hk...',
      '..........hskk..',
      '.........hskSB..',
      '........hskSB...',
      '.......hskSBl...',
      '......hskSBlw...',
      '.....hskSBwd....',
      '....hsSSSd......',
      '...lhsSk........',
      '..lwwSk.........',
      '.lwwwd..........',
      '.pwwdd..........',
      '..ppd...........',
      '................'], GUN_PAL);
  },
  rifle_cartridge(R) {
    const one = (x, y) => px(R, x, y, ['.c..', '.cC.', '.cC.', '.cD.', 'ybbB', 'ybbB', 'ybbB', 'ybbB', 'ybbB', 'ybbB', 'ybbB', 'dddd'], { c: '#d8925a', C: '#a8622e', D: '#9a7a28', y: '#f0d888', b: '#c8a040', B: '#94741f', d: '#7a5e1a' });
    one(9, 1); one(3, 3);
  },
  shotgun_shell(R) {
    const one = (x, y) => px(R, x, y, ['.rRr.', 'lrkrR', 'lrrrR', 'lrrrR', 'lrrrR', 'lrrrR', 'lrrrR', 'lrrrR', 'yyyyB', 'ybbbB', 'ybbbB', 'ddddd'], { l: '#e2604e', r: '#b8342a', R: '#7e201a', k: '#5a1612', y: '#f0d888', b: '#c8a040', B: '#94741f', d: '#7a5e1a' });
    one(8, 1); one(2, 4);
  },
  // (carparts.js: a spare wheel, a box of engine parts and a headlamp; and the spanner to fit them)
  spare_tyre(R, g) {
    blob(g, 8, 8, 7, '#3c3d42'); blob(g, 8, 8, 6, '#2c2d31');
    for (let a = 0; a < 16; a++) { const k = a / 16 * Math.PI * 2; R(8 + Math.round(Math.cos(k) * 6.6), 8 + Math.round(Math.sin(k) * 6.6), 1, 1, a % 2 ? '#4c4d53' : '#1e1f22'); }   // (the tread)
    R(3, 4, 2, 1, '#55565c'); R(4, 3, 1, 1, '#55565c');
    blob(g, 8, 8, 4, '#8a9098'); blob(g, 8, 8, 3, '#b0b6be'); R(6, 6, 2, 1, '#dde2e6');   // (the steel rim)
    blob(g, 8, 8, 1, '#5a6068'); for (const [x, y] of [[8, 5], [11, 8], [8, 11], [5, 8]]) R(x, y, 1, 1, '#4a5058');   // (the hub and the four nuts)
  },
  engine_parts(R, g) {
    px(R, 2, 1, ['.yaaaay.', 'yaaaaaaB', 'kkkkkkkk', 'yaaaaaaB', 'kkkkkkkk', 'yaaaaaaB', 'yaaaaaaB', '.yaaaaB.'], { y: '#e0e4e8', a: '#b4bac2', B: '#7e848c', k: '#4a4e55' });   // (a piston, its ring grooves)
    px(R, 4, 9, ['.rrr.', '..r..', '..r..', '.rrr.', 'r...r', '.rrr.'], { r: '#6a7078' });   // (its rod)
    R(6, 10, 1, 2, '#9aa0a8');
    px(R, 11, 4, ['.ww.', '.ww.', 'cccc', 'wccw', '.ww.', '.ww.', '.ss.', '.hh.', 'hHHh', '.hh.', '.tt.', '.t..'], { w: '#f2eee4', c: '#c8ccd2', s: '#d8d2c4', h: '#9aa0a8', H: '#6a7078', t: '#7a8088' });   // (a spark plug)
  },
  lamp_unit(R, g) {
    ellipse(g, 9, 8, 6, 6, '#2c2e33'); ellipse(g, 10, 8, 5, 5, '#3a3d42');   // (the housing behind)
    blob(g, 7, 8, 6, '#9aa2aa'); blob(g, 7, 8, 5, '#c8d0d6');   // (the chrome bezel)
    blob(g, 7, 8, 4, '#a8c8d8'); for (const x of [5, 7, 9]) R(x, 5, 1, 7, '#bcd8e6');   // (the fluted glass)
    blob(g, 7, 8, 1, '#fff0b0'); R(4, 5, 2, 1, '#f4fbff'); R(4, 6, 1, 1, '#f4fbff'); R(10, 3, 2, 1, '#e8eef2');
  },
  wrench(R) {
    // (a combination spanner, laid like the tools: its ring end below at the left, its open jaw up at the right)
    const S = { l: '#d4dae0', b: '#a8b0b8', d: '#6a727a' };
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const t = x - y, u = x + y, ring = Math.hypot(x - 3.5, y - 12.5), jaw = Math.hypot(x - 12, y - 4);
      let c = null;
      if (ring <= 3.2) c = ring < 1.6 ? null : u < 15 ? S.l : S.d;   // (the ring, its hole)
      else if (jaw <= 3.4) c = t >= 7 && u >= 15 && u <= 16 ? null : u < 15 ? S.l : S.d;   // (the jaw, open to the upper right)
      else if (t >= -7 && t <= 6 && u >= 15 && u <= 16) c = u === 15 ? S.l : S.b;   // (the shank)
      if (c) R(x, y, 1, 1, c);
    }
  },
  // (bakery.js: two crusty rolls, one behind the other; a round sponge cake on its plate, dusted with sugar)
  bread_roll(R, g) {
    for (const [x, y] of [[10, 6], [6, 10]]) {
      if (x === 6) ellipse(g, x, y, 5, 4, '#5e3c1c');   // (the front one's edge, against the one behind)
      ellipse(g, x, y, 4, 3, '#a06a30'); ellipse(g, x, y - 1, 4, 2, '#c8904a'); ellipse(g, x - 1, y - 2, 2, 1, '#e0b070');
      R(x - 2, y - 1, 1, 1, '#f0d8a0'); R(x - 1, y - 2, 2, 1, '#f0d8a0'); R(x + 1, y - 3, 1, 1, '#f0d8a0');   // (the slash)
    }
  },
  sponge_cake(R, g) {
    ellipse(g, 8, 13, 7, 2, '#d8d4ca'); ellipse(g, 8, 12, 7, 1, '#f0ece4');   // (the plate)
    R(2, 7, 13, 5, '#c08038'); ellipse(g, 8, 11, 6, 2, '#a86a2a'); R(2, 7, 13, 4, '#c88a40'); R(2, 8, 2, 3, '#d89a50');
    ellipse(g, 8, 7, 6, 3, '#d89a4c'); ellipse(g, 8, 6, 5, 2, '#e8b064');   // (its domed top)
    for (const [x, y] of [[5, 6], [8, 5], [11, 6], [7, 7], [10, 8], [6, 8], [9, 6]]) R(x, y, 1, 1, '#fff6e4');   // (the sugar)
  },
});
// A little picture from rows of letters (pal: each letter's colour; '.' is left clear)
function px(R, x0, y0, rows, pal) { rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (pal[row[x]]) R(x0 + x, y0 + y, 1, 1, pal[row[x]]); }); }
DRAW.red = (R, g) => { line(g, 2, 15, 10, 7, '#8a5a30'); line(g, 3, 15, 11, 7, '#6a4422'); ellipse(g, 11, 5, 4, 4, '#e8e0d0'); ellipse(g, 11, 5, 3, 3, 'rgba(232,224,208,.35)'); for (let i = 8; i < 15; i += 2) R(i, 3, 1, 5, '#c8c0b0'); };
function bugIcon(R, g, b, id) {
  if (id === 'mariposa' || id === 'polilla' || id === 'libelula') { const c = ramp(b.col); poly(g, [[8, 8], [2, 3], [3, 11]], c.b); poly(g, [[8, 8], [14, 3], [13, 11]], c.b); R(7, 4, 2, 10, '#2a1c22'); R(4, 6, 2, 1, c.l); R(10, 6, 2, 1, c.l); return; }
  if (id === 'saltamontes' || id === 'grillo') { R(3, 8, 10, 3, b.col); R(11, 6, 3, 3, b.col); line(g, 5, 11, 2, 14, b.col); line(g, 8, 11, 6, 14, b.col); line(g, 13, 6, 15, 2, '#2a1c22'); R(12, 7, 1, 1, '#2a1c22'); return; }
  blob(g, 8, 9, 5, b.col); R(7, 4, 2, 10, '#2a1c22'); R(6, 3, 4, 2, '#2a1c22');
  if (id === 'mariquita') for (const [x, y] of [[5, 8], [10, 7], [6, 11], [11, 11]]) R(x, y, 2, 2, '#2a1c22');
  if (id === 'luciernaga') { R(6, 11, 4, 3, '#f8ff9a'); R(5, 12, 6, 1, '#fffff0'); }
}
function gem(R, g, col) { const r = ramp(col); poly(g, [[8, 2], [14, 7], [8, 14], [2, 7]], r.b); poly(g, [[8, 2], [14, 7], [8, 7]], r.l); poly(g, [[2, 7], [8, 7], [8, 14]], r.d); R(6, 4, 2, 1, '#ffffff'); }
function line2(R, x0, y0, x1, y1) { for (let i = 0; i <= 6; i++) R(Math.round(x0 + (x1 - x0) * i / 6), Math.round(y0 + (y1 - y0) * i / 6), 1, 1, '#e8e0d0'); }
// A sapling to plant: its whip with a few leaves, the roots in sacking, and a tag of the colour of its fruit
function sapling(R, g, leaf, light, tag) {
  line(g, 8, 11, 8, 2, '#6a4a2a'); line(g, 8, 7, 5, 4, '#6a4a2a'); line(g, 8, 8, 11, 5, '#6a4a2a');
  for (const [x, y] of [[8, 1], [4, 3], [11, 4], [6, 6], [10, 7], [7, 3]]) { ellipse(g, x, y, 2, 1, leaf); R(x - 1, y - 1, 1, 1, light); }
  ellipse(g, 8, 13, 4, 2, '#a88a5a'); ellipse(g, 8, 12, 3, 2, '#b89a68'); R(5, 11, 6, 1, '#7a5f38'); R(10, 9, 3, 2, tag); R(9, 10, 1, 1, '#e8e0d0');
}
function seedPacket(R, col, leaf) { R(3, 2, 10, 13, '#e8dcc0'); R(3, 2, 10, 2, '#c8b890'); R(5, 6, 6, 6, col); R(7, 4, 2, 3, leaf); R(5, 13, 6, 1, '#a89870'); }
function cropIcon(R, g, c, id) {
  if (id === 'trigo') { for (let i = 0; i < 4; i++) { R(4 + i * 2, 4, 1, 11, '#c8a040'); R(3 + i * 2, 2 + (i % 2), 3, 4, c.color); } return; }
  if (id === 'maiz') { R(5, 3, 6, 11, c.color); for (let y = 4; y < 13; y += 2) R(6, y, 4, 1, '#d8b030'); R(3, 6, 2, 8, c.leaf); R(11, 6, 2, 8, c.leaf); return; }
  if (id === 'zanahoria') { poly(g, [[5, 5], [11, 5], [8, 15]], c.color); R(6, 7, 3, 1, '#c86a1a'); R(5, 1, 2, 4, c.leaf); R(9, 1, 2, 4, c.leaf); return; }
  if (id === 'calabaza') { ellipse(g, 8, 10, 7, 5, c.color); ellipse(g, 6, 9, 2, 4, '#f0a04a'); R(7, 3, 2, 3, '#5a7a3a'); return; }
  if (id === 'potato') { ellipse(g, 8, 9, 6, 4, c.color); ellipse(g, 7, 8, 4, 2, '#d4b478'); for (const [x, y] of [[5, 8], [9, 7], [11, 10], [7, 11]]) R(x, y, 1, 1, '#7a5a34'); return; }
  if (id === 'cabbage') { ellipse(g, 8, 9, 7, 6, c.leaf); ellipse(g, 8, 9, 5, 5, c.color); R(8, 4, 1, 9, '#d4dcb0'); R(5, 7, 1, 4, '#d4dcb0'); R(11, 7, 1, 4, '#d4dcb0'); return; }
  if (id === 'garlic') { ellipse(g, 8, 10, 5, 4, c.color); R(7, 2, 2, 5, '#d8ccb0'); for (const x of [5, 8, 11]) R(x, 8, 1, 5, '#b79ab0'); return; }
  if (id === 'broad_bean') { line(g, 2, 12, 13, 3, c.leaf); line(g, 3, 13, 14, 4, c.color); line(g, 2, 13, 13, 4, c.color); for (const [x, y] of [[5, 10], [8, 8], [11, 6]]) R(x, y, 2, 2, '#b6cc82'); return; }
  blob(g, 8, 10, id === 'fresa' ? 4 : 5, c.color);
  if (id === 'nabo') { R(6, 10, 4, 3, '#b86ab8'); R(8, 15, 1, 1, '#e8e0d0'); }
  if (id === 'fresa') for (const [x, y] of [[6, 9], [9, 10], [7, 12]]) R(x, y, 1, 1, '#f8e070');
  R(6, 3, 2, 4, c.leaf); R(9, 3, 2, 4, c.leaf);
}
function fishIcon(R, g, f) {
  const r = ramp(f.color);
  if (f.crab) { ellipse(g, 8, 10, 5, 3, r.b); R(2, 6, 3, 3, r.b); R(11, 6, 3, 3, r.b); for (const x of [4, 6, 10, 12]) R(x, 13, 1, 2, r.d); R(6, 8, 1, 1, '#2a1c22'); R(9, 8, 1, 1, '#2a1c22'); return; }
  if (f.octo) { ellipse(g, 8, 6, 5, 4, r.b); ellipse(g, 7, 5, 3, 2, r.l); for (const x of [3, 6, 9, 12]) { R(x, 9, 2, 4, r.b); R(x + (x < 8 ? -1 : 1), 13, 2, 1, r.d); } R(6, 6, 1, 1, '#2a1c22'); R(10, 6, 1, 1, '#2a1c22'); return; }
  const ry = f.round ? 4 : f.thin ? 2 : 3;
  ellipse(g, 7, 9, Math.min(6, f.size + 1), ry, r.b);
  ellipse(g, 7, 8, Math.min(5, f.size), 1, r.l);
  poly(g, [[12, 9], [15, 6], [15, 12]], r.d);
  R(3, 8, 1, 1, '#2a1c22');
  if (f.round) for (const [x, y] of [[5, 5], [9, 5], [7, 13]]) R(x, y, 1, 1, r.d);
  if (f.whiskers) { R(0, 10, 2, 1, r.d); R(1, 11, 2, 1, r.d); R(0, 7, 2, 1, r.d); }
}
function ingot(R, g, col) {
  const r = ramp(col);
  poly(g, [[1, 11], [5, 7], [15, 7], [11, 11]], r.l);
  poly(g, [[1, 11], [11, 11], [11, 14], [1, 14]], r.b);
  poly(g, [[11, 11], [15, 7], [15, 10], [11, 14]], r.d);
  R(5, 8, 6, 1, '#ffffff');
}
// Ropa y mochila: dibujadas con el color de la prenda (c: rampa de ese color)
const WEAR_DRAW = {
  camisa(R, g, c) { poly(g, [[4, 3], [12, 3], [15, 7], [13, 9], [12, 7], [12, 15], [4, 15], [4, 7], [3, 9], [1, 7]], c.b); R(6, 3, 4, 2, c.d); R(7, 5, 2, 8, c.l); R(4, 14, 8, 1, c.d); },
  tunica(R, g, c) { poly(g, [[4, 2], [12, 2], [15, 6], [13, 8], [12, 6], [13, 15], [3, 15], [4, 6], [3, 8], [1, 6]], c.b); R(6, 2, 4, 2, c.d); R(4, 9, 8, 2, '#5a3a22'); R(7, 9, 2, 2, '#e8c050'); },
  tunica_larga(R, g, c) { poly(g, [[5, 1], [11, 1], [14, 5], [12, 6], [11, 5], [13, 15], [3, 15], [5, 5], [4, 6], [2, 5]], c.b); R(6, 1, 4, 2, c.d); R(5, 7, 6, 1, '#5a3a22'); R(3, 14, 10, 1, c.d); },
  chaleco(R, g, c) { poly(g, [[3, 3], [7, 3], [7, 15], [3, 15]], c.b); poly(g, [[9, 3], [13, 3], [13, 15], [9, 15]], c.b); R(7, 3, 2, 12, '#ece4d4'); R(5, 8, 1, 1, c.l); R(11, 8, 1, 1, c.l); R(3, 3, 1, 12, c.d); R(12, 3, 1, 12, c.d); },
  delantal(R, g, c) { R(5, 2, 6, 6, c.b); R(3, 8, 10, 7, c.b); R(2, 8, 12, 1, c.d); R(9, 10, 3, 3, c.d); R(5, 1, 1, 2, c.d); R(10, 1, 1, 2, c.d); },
  pantalon(R, g, c) { R(3, 2, 10, 3, c.b); R(3, 5, 4, 10, c.b); R(9, 5, 4, 10, c.b); R(3, 2, 10, 1, c.d); R(7, 5, 2, 3, c.b); R(4, 6, 1, 8, c.l); R(10, 6, 1, 8, c.l); },
  falda(R, g, c) { poly(g, [[5, 3], [11, 3], [14, 13], [2, 13]], c.b); R(5, 3, 6, 2, c.d); R(5, 6, 1, 6, c.l); R(10, 6, 1, 6, c.l); },
  botas(R, g, c) { R(3, 3, 4, 8, c.b); R(3, 10, 6, 4, c.b); R(9, 3, 4, 8, c.d); R(9, 10, 6, 4, c.d); R(3, 13, 6, 1, '#2a1c14'); R(9, 13, 6, 1, '#2a1c14'); },
  camiseta_interior(R, g, c) { poly(g, [[4, 2], [6, 2], [7, 5], [9, 5], [10, 2], [12, 2], [13, 15], [3, 15]], c.b); R(4, 14, 9, 1, c.d); R(6, 7, 1, 6, c.l); },
  calzoncillos(R, g, c) { R(2, 4, 12, 3, c.b); R(2, 7, 5, 6, c.b); R(9, 7, 5, 6, c.b); R(2, 4, 12, 1, c.d); R(7, 7, 2, 3, c.b); },
  calcetines(R, g, c) { R(4, 1, 6, 2, c.d); R(4, 3, 6, 7, c.b); R(4, 5, 6, 1, c.l); R(4, 10, 9, 4, c.b); R(4, 12, 2, 2, c.d); R(12, 10, 2, 4, c.d); R(13, 11, 1, 2, c.b); },
  bragas(R, g, c) { poly(g, [[2, 5], [14, 5], [10, 12], [6, 12]], c.b); R(2, 5, 12, 1, c.d); R(7, 9, 2, 2, c.l); },
  sombrero(R, g, c) { ellipse(g, 8, 11, 7, 3, c.d); R(5, 4, 6, 7, c.b); R(5, 8, 6, 2, '#8a5a30'); ellipse(g, 8, 10, 7, 2, c.b); R(6, 5, 2, 2, c.l); },
  hijab(R, g, c) { ellipse(g, 8, 7, 6, 6, c.b); poly(g, [[2, 9], [14, 9], [15, 15], [1, 15]], c.b); ellipse(g, 8, 8, 3, 4, '#e8b07a'); R(6, 7, 1, 1, '#2a1c22'); R(9, 7, 1, 1, '#2a1c22'); R(4, 3, 2, 2, c.l); R(2, 14, 12, 1, c.d); },
  lazo(R, g, c) { poly(g, [[8, 8], [2, 3], [1, 12]], c.b); poly(g, [[8, 8], [14, 3], [15, 12]], c.b); R(3, 6, 2, 3, c.l); R(12, 6, 2, 3, c.l); blob(g, 8, 8, 2, c.d); R(6, 10, 2, 5, c.d); R(9, 10, 2, 5, c.d); },
  diadema(R, g, c) { g.strokeStyle = c.b; g.lineWidth = 2.5; g.beginPath(); g.arc(8, 11, 6.5, Math.PI, 0); g.stroke(); g.strokeStyle = c.l; g.lineWidth = 0.8; g.beginPath(); g.arc(8, 11, 6.5, Math.PI * 1.15, Math.PI * 1.55); g.stroke(); },
  flor_pelo(R, g, c) { for (const [x, y] of [[8, 4], [12, 7], [11, 12], [5, 12], [4, 7]]) blob(g, x, y, 3, c.b); blob(g, 8, 8, 2, '#f0c030'); R(7, 7, 1, 1, '#fff6c0'); },
  horquillas(R, g, c) { for (const [x, y] of [[3, 5], [7, 9]]) { R(x, y, 8, 2, c.b); R(x, y, 8, 1, c.l); R(x + 7, y - 1, 2, 4, c.d); } },
  corona_flores(R, g, c) { g.strokeStyle = '#4a9a3a'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(8, 9, 6.5, 3.5, 0, 0, Math.PI * 2); g.stroke(); for (const [x, y] of [[2, 9], [5, 6], [8, 5.5], [11, 6], [14, 9], [11, 12], [5, 12]]) blob(g, x, y, 1.6, c.b); for (const [x, y] of [[5, 6], [11, 6], [8, 12.5]]) R(x, y, 1, 1, '#f0c030'); },
  gorro(R, g, c) { ellipse(g, 8, 9, 6, 6, c.b); R(2, 10, 12, 4, c.d); ellipse(g, 8, 3, 2, 2, '#f4f0e8'); R(5, 6, 2, 2, c.l); },
  // The garments of Plan E (§3.1): a long coat with lapels, a belt and buttons; a short sheepskin jacket with the fleece
  // at the collar, the front, the hem and the cuffs; a short-sleeved linen shirt laced at the neck; thick wool socks with
  // a ribbed top; boots lined with fleece; a leather apron with a stitched edge, rivets and a pocket
  wool_coat(R, g, c) {
    poly(g, [[4, 1], [12, 1], [14, 4], [15, 11], [13, 11], [12, 6], [13, 15], [3, 15], [4, 6], [3, 11], [1, 11], [2, 4]], c.b);
    R(5, 6, 1, 8, c.l); R(11, 6, 1, 8, c.d); R(8, 4, 1, 11, c.d2); R(3, 14, 10, 1, c.d);
    poly(g, [[5, 1], [8, 5], [11, 1], [11, 3], [8, 7], [5, 3]], c.d); R(7, 1, 2, 2, '#d8cfba');
    R(4, 9, 8, 1, c.d2); R(9, 9, 1, 1, '#c8a050');
    for (const y of [6, 11, 13]) R(9, y, 1, 1, '#e8d8b0');
    R(1, 10, 2, 1, c.d); R(13, 10, 2, 1, c.d);
  },
  wolf_lined_coat(R, g, c) { WEAR_DRAW.wool_coat(R, g, c); R(4, 1, 8, 2, '#8a7e6a'); R(5, 2, 6, 1, '#b8ac94'); R(3, 14, 10, 1, '#8a7e6a'); },
  sheepskin_jacket(R, g, c) {
    const f = '#e4d8c0', fd = '#c4b494';
    poly(g, [[4, 3], [12, 3], [14, 5], [15, 12], [13, 12], [12, 7], [12, 13], [4, 13], [4, 7], [3, 12], [1, 12], [2, 5]], c.b);
    R(4, 7, 1, 5, c.l); R(11, 7, 1, 5, c.d);
    R(4, 2, 8, 2, f); R(7, 4, 2, 9, f); R(4, 12, 8, 2, f); R(1, 11, 2, 2, f); R(13, 11, 2, 2, f);
    for (const [x, y] of [[5, 2], [9, 3], [11, 2], [7, 6], [8, 9], [7, 11], [5, 13], [10, 12], [1, 12], [14, 11]]) R(x, y, 1, 1, fd);
    R(6, 6, 1, 1, '#3a2a1a'); R(6, 9, 1, 1, '#3a2a1a');
  },
  // (more clothes: three/mh/wardrobe.js)
  rolled_shirt(R, g, c) { WEAR_DRAW.linen_shirt(R, g, c); R(6, 3, 4, 6, c.b); R(8, 5, 1, 9, c.d); for (const y of [6, 9, 12]) R(8, y, 1, 1, '#efe6d0'); poly(g, [[5, 2], [8, 5], [11, 2], [12, 5], [8, 6], [4, 5]], c.l); R(2, 6, 2, 2, c.l); R(12, 6, 2, 2, c.l); R(9, 7, 2, 2, c.d); },
  wool_jumper(R, g, c) { poly(g, [[4, 3], [12, 3], [15, 6], [15, 12], [13, 12], [12, 8], [12, 14], [4, 14], [4, 8], [3, 12], [1, 12], [1, 6]], c.b); R(5, 2, 6, 2, c.d); R(4, 13, 8, 2, c.d); R(1, 11, 2, 2, c.d); R(13, 11, 2, 2, c.d); for (let y = 5; y < 13; y += 2) for (let x = 5; x < 12; x += 2) R(x, y, 1, 1, c.l); },
  dress(R, g, c) { poly(g, [[5, 1], [11, 1], [14, 4], [12, 5], [11, 7], [14, 15], [2, 15], [5, 7], [4, 5], [2, 4]], c.b); R(6, 1, 4, 2, c.d2); R(5, 7, 6, 1, c.d2); R(5, 9, 1, 5, c.l); R(8, 9, 1, 6, c.d); R(11, 10, 1, 5, c.d); },
  jeans(R, g, c) { WEAR_DRAW.pantalon(R, g, c); R(3, 2, 10, 1, c.d2); R(7, 3, 1, 1, '#c8873c'); R(4, 4, 2, 1, '#c08a48'); R(10, 4, 2, 1, '#c08a48'); R(3, 14, 4, 1, c.l2 || c.l); R(9, 14, 4, 1, c.l2 || c.l); },
  cargo_trousers(R, g, c) { WEAR_DRAW.pantalon(R, g, c); R(2, 8, 3, 4, c.d); R(11, 8, 3, 4, c.d); R(2, 8, 3, 1, c.l); R(11, 8, 3, 1, c.l); R(3, 14, 4, 1, c.d2); R(9, 14, 4, 1, c.d2); },
  shorts(R, g, c) { R(3, 4, 10, 3, c.b); R(2, 7, 5, 5, c.b); R(9, 7, 5, 5, c.b); R(7, 7, 2, 1, c.b); R(3, 4, 10, 1, c.d); R(2, 11, 5, 1, c.d); R(9, 11, 5, 1, c.d); R(4, 6, 1, 4, c.l); },
  long_skirt(R, g, c) { poly(g, [[5, 1], [11, 1], [14, 15], [2, 15]], c.b); R(5, 1, 6, 2, c.d); R(5, 4, 1, 10, c.l); R(8, 4, 1, 11, c.d); R(11, 6, 1, 9, c.d); R(9, 4, 1, 1, '#b89a68'); R(9, 7, 1, 1, '#b89a68'); },
  dungarees(R, g, c) { R(5, 4, 6, 4, c.b); R(5, 1, 1, 3, c.d); R(10, 1, 1, 3, c.d); R(3, 7, 10, 3, c.b); R(3, 10, 4, 5, c.b); R(9, 10, 4, 5, c.b); R(6, 5, 4, 2, c.l); R(5, 4, 1, 1, '#d0a050'); R(10, 4, 1, 1, '#d0a050'); R(3, 7, 10, 1, c.d); R(3, 14, 4, 1, c.l); R(9, 14, 4, 1, c.l); },
  denim_jacket(R, g, c) { poly(g, [[4, 2], [12, 2], [14, 4], [15, 12], [13, 12], [12, 6], [12, 13], [4, 13], [4, 6], [3, 12], [1, 12], [2, 4]], c.b); poly(g, [[5, 1], [8, 4], [11, 1], [12, 4], [8, 6], [4, 4]], c.l); R(8, 5, 1, 8, c.d2); R(4, 12, 8, 1, c.d); R(5, 7, 2, 2, c.d); R(10, 7, 2, 2, c.d); for (const y of [6, 9, 12]) R(8, y, 1, 1, '#c8873c'); },
  leather_jacket(R, g, c) { poly(g, [[4, 2], [7, 2], [7, 13], [4, 13], [4, 6], [3, 12], [1, 12], [2, 4]], c.b); poly(g, [[9, 2], [12, 2], [14, 4], [15, 12], [13, 12], [12, 6], [12, 13], [9, 13]], c.b); R(7, 3, 2, 10, '#d8d0c0'); R(7, 5, 1, 8, '#a8a8a8'); poly(g, [[5, 1], [7, 2], [7, 6], [4, 4]], c.l); poly(g, [[11, 1], [9, 2], [9, 6], [12, 4]], c.l); R(4, 12, 3, 1, c.d2); R(9, 12, 3, 1, c.d2); R(10, 9, 2, 1, '#a8a8a8'); },
  raincoat(R, g, c) { poly(g, [[4, 2], [12, 2], [14, 4], [15, 11], [13, 11], [12, 6], [13, 15], [3, 15], [4, 6], [3, 11], [1, 11], [2, 4]], c.b); ellipse(g, 8, 2, 4, 2, c.d); R(7, 4, 2, 11, c.l); for (const y of [5, 8, 11]) R(8, y, 1, 1, '#4a4a48'); R(4, 11, 2, 2, c.d); R(10, 11, 2, 2, c.d); },
  long_coat(R, g, c) { poly(g, [[4, 1], [12, 1], [14, 4], [15, 10], [13, 10], [12, 6], [13, 16], [3, 16], [4, 6], [3, 10], [1, 10], [2, 4]], c.b); poly(g, [[5, 0], [8, 6], [11, 0], [13, 4], [8, 8], [3, 4]], c.l); R(4, 8, 8, 1, c.d2); R(8, 9, 1, 7, c.d2); for (const y of [7, 10, 12]) { R(6, y, 1, 1, '#1e1812'); R(9, y, 1, 1, '#1e1812'); } },
  trainers(R, g, c) { for (const [x, y] of [[1, 2], [5, 8]]) { R(x, y, 4, 4, c.b); R(x, y + 2, 9, 3, c.b); R(x + 7, y + 2, 2, 2, '#e6e2d8'); R(x, y + 5, 10, 1, '#f0ece2'); R(x + 4, y + 1, 1, 1, '#f0ece2'); R(x + 5, y + 2, 1, 1, '#f0ece2'); R(x, y, 4, 1, c.d); } },
  cap(R, g, c) { ellipse(g, 7, 8, 5, 5, c.b); R(2, 8, 10, 3, c.b); poly(g, [[8, 10], [15, 10], [15, 12], [8, 12]], c.d); R(7, 3, 1, 7, c.d); R(4, 5, 1, 4, c.l); R(6, 2, 3, 1, c.d2); R(2, 10, 10, 1, c.d); },
  scarf(R, g, c) { ellipse(g, 8, 5, 6, 3, c.b); ellipse(g, 8, 4, 3, 1, c.d2); R(6, 6, 4, 8, c.b); R(9, 6, 3, 6, c.d); R(6, 11, 4, 1, c.l); R(6, 14, 1, 2, c.l); R(8, 14, 1, 2, c.l); R(9, 10, 3, 1, c.l); R(3, 4, 2, 1, c.l); },
  linen_shirt(R, g, c) {
    poly(g, [[4, 3], [12, 3], [14, 5], [13, 7], [12, 6], [12, 15], [4, 15], [4, 6], [3, 7], [2, 5]], c.b);
    R(6, 3, 4, 1, c.d); R(8, 4, 1, 4, c.d2); R(4, 14, 8, 1, c.d); R(5, 8, 1, 5, c.l);
    for (const [x, y] of [[7, 4], [9, 4], [7, 6], [9, 6]]) R(x, y, 1, 1, '#8a6a44');
    for (const [x, y] of [[10, 9], [6, 11], [10, 12], [7, 13]]) R(x, y, 1, 1, c.l);
    R(13, 6, 1, 1, c.d); R(2, 6, 1, 1, c.d);
  },
  wool_socks(R, g, c) {
    R(4, 1, 7, 3, c.d); for (let x = 4; x < 11; x += 2) R(x, 1, 1, 3, c.l);
    R(4, 4, 7, 6, c.b); R(4, 10, 10, 4, c.b); R(4, 12, 3, 2, c.d); R(12, 10, 2, 4, c.d);
    for (const [x, y] of [[5, 5], [8, 6], [6, 8], [9, 8], [8, 11], [10, 12]]) R(x, y, 1, 1, c.l);
    for (const [x, y] of [[6, 6], [9, 7], [7, 9]]) R(x, y, 1, 1, c.d);
  },
  gloves(R, g, c) {
    R(3, 6, 5, 7, c.b); R(3, 3, 1, 4, c.b); R(4, 2, 1, 4, c.b); R(5, 2, 1, 4, c.b); R(6, 3, 1, 4, c.b); R(8, 7, 1, 3, c.b);
    R(9, 6, 5, 7, c.d); R(9, 3, 1, 4, c.d); R(10, 2, 1, 4, c.d); R(11, 2, 1, 4, c.d); R(12, 3, 1, 4, c.d); R(14, 7, 1, 3, c.d);
    R(3, 12, 5, 2, c.l); R(9, 12, 5, 2, c.l);
  },
  lined_boots(R, g, c) {
    const f = '#e4d8c0', fd = '#c4b494';
    R(3, 4, 4, 7, c.b); R(3, 10, 6, 4, c.b); R(9, 4, 4, 7, c.d); R(9, 10, 6, 4, c.d);
    R(4, 5, 1, 5, c.l); R(3, 13, 6, 1, '#2a1c14'); R(9, 13, 6, 1, '#2a1c14');
    R(2, 2, 6, 2, f); R(8, 2, 6, 2, fd);
    for (const [x, y] of [[3, 2], [6, 3], [9, 3], [12, 2]]) R(x, y, 1, 1, x < 8 ? fd : '#a89878');
  },
  leather_apron(R, g, c) {
    R(5, 2, 6, 6, c.b); R(3, 8, 10, 7, c.b); R(2, 8, 12, 1, c.d2); R(5, 0, 1, 2, c.d); R(10, 0, 1, 2, c.d);
    R(6, 3, 1, 4, c.l); R(4, 9, 1, 4, c.l);
    for (let x = 4; x < 12; x += 2) R(x, 13, 1, 1, c.l2);
    for (let y = 9; y < 13; y += 2) { R(3, y, 1, 1, c.l2); R(12, y, 1, 1, c.l2); }
    R(7, 10, 4, 3, c.d); R(7, 10, 4, 1, c.d2);
    R(5, 2, 1, 1, '#d8b878'); R(10, 2, 1, 1, '#d8b878'); R(7, 12, 1, 1, '#d8b878'); R(10, 12, 1, 1, '#d8b878');
  },
  mochila(R, g, c) { R(3, 3, 10, 12, c.b); R(3, 3, 10, 4, c.d); R(5, 9, 6, 4, c.d); R(7, 6, 2, 2, '#c8a048'); R(4, 2, 1, 2, c.d); R(11, 2, 1, 2, c.d); },
  leather_bag(R, g, c) { R(3, 3, 10, 12, c.b); R(3, 3, 10, 5, c.d); R(5, 10, 6, 3, c.d); R(7, 7, 2, 2, '#c8a048'); R(4, 1, 1, 3, c.d); R(11, 1, 1, 3, c.d); R(3, 14, 10, 1, c.d); },
  mochila_grande(R, g, c) { R(2, 1, 12, 3, '#d8cfbc'); R(2, 2, 12, 1, '#b8ad96'); R(3, 4, 10, 11, c.b); R(3, 4, 10, 4, c.d); R(5, 10, 6, 4, c.d); R(7, 7, 2, 2, '#c8a048'); R(2, 3, 1, 13, '#6a4a2a'); R(13, 3, 1, 13, '#6a4a2a'); },
};
// Armaduras: cada pieza con su forma, del color del metal (con brillo)
const ARMOR_DRAW = {
  casco(R, g, c) { ellipse(g, 8, 9, 6, 5, c.b); R(2, 9, 12, 4, c.b); R(4, 10, 8, 3, '#2a2420'); R(2, 12, 2, 2, c.d); R(12, 12, 2, 2, c.d); R(5, 5, 3, 1, c.l); },
  peto(R, g, c) { poly(g, [[3, 2], [6, 3], [10, 3], [13, 2], [15, 6], [13, 7], [13, 15], [3, 15], [3, 7], [1, 6]], c.b); R(7, 3, 2, 12, c.d); R(4, 5, 2, 6, c.l); R(3, 14, 10, 1, c.d); },
  grebas(R, g, c) { R(3, 2, 10, 3, c.b); R(3, 5, 4, 10, c.b); R(9, 5, 4, 10, c.b); R(3, 2, 10, 1, c.d); R(4, 6, 1, 7, c.l); R(10, 6, 1, 7, c.l); R(3, 9, 4, 1, c.d); R(9, 9, 4, 1, c.d); },
  botas(R, g, c) { R(3, 4, 4, 7, c.b); R(3, 10, 6, 4, c.b); R(9, 4, 4, 7, c.d); R(9, 10, 6, 4, c.d); R(4, 5, 1, 4, c.l); R(3, 13, 6, 1, '#2a2420'); R(9, 13, 6, 1, '#2a2420'); },
};
// The feasts' costumes (costumes.js): a sheet with two holes, a sacking face under a straw hat, a pointed hat, a cape with
// its collar up and its lining, a headscarf and a patch, a skull, a fox's mask and a carved pumpkin
Object.assign(WEAR_DRAW, {
  costume_ghost(R, g, c) { poly(g, [[8, 1], [11, 3], [12, 8], [15, 15], [11, 14], [8, 15], [5, 14], [1, 15], [4, 8], [5, 3]], c.b); R(6, 5, 1, 2, '#1c1816'); R(9, 5, 1, 2, '#1c1816'); R(5, 9, 1, 5, c.d); R(10, 9, 1, 5, c.d); },
  costume_scarecrow(R, g, c) { R(5, 5, 6, 6, '#a98a5a'); ellipse(g, 8, 5, 7, 2, '#c9a95c'); R(5, 1, 6, 4, '#c9a95c'); R(5, 3, 6, 1, '#5a3a24'); R(6, 7, 1, 1, '#1c1816'); R(9, 7, 1, 1, '#1c1816'); R(6, 9, 4, 1, '#2e2218'); poly(g, [[3, 11], [13, 11], [15, 15], [1, 15]], c.b); R(9, 12, 3, 2, '#5a6a72'); },
  costume_witch(R, g, c) { poly(g, [[8, 9], [5, 9], [8, 2], [12, 1], [10, 4], [11, 9]], '#221f27'); R(5, 8, 6, 1, '#574668'); ellipse(g, 8, 10, 7, 2, '#221f27'); poly(g, [[4, 12], [12, 12], [14, 15], [2, 15]], c.b); },
  costume_vampire(R, g, c) { poly(g, [[3, 1], [6, 4], [10, 4], [13, 1], [13, 5], [15, 15], [1, 15], [3, 5]], '#17151a'); poly(g, [[6, 5], [10, 5], [12, 14], [4, 14]], c.b); R(7, 5, 2, 9, '#e6e0d4'); R(6, 5, 1, 9, c.d); },
  costume_pirate(R, g, c) { ellipse(g, 8, 6, 6, 5, c.b); R(2, 6, 12, 2, c.d); R(4, 3, 1, 1, '#e8dcc4'); R(8, 2, 1, 1, '#e8dcc4'); R(11, 4, 1, 1, '#e8dcc4'); R(13, 7, 2, 5, c.b); R(3, 10, 9, 1, '#1c191a'); ellipse(g, 9, 11, 3, 2, '#1c191a'); },
  costume_skeleton(R, g, c) { ellipse(g, 8, 6, 6, 5, c.b); R(5, 10, 6, 4, c.b); ellipse(g, 6, 7, 1.6, 1.8, '#1a1512'); ellipse(g, 10, 7, 1.6, 1.8, '#1a1512'); R(7, 9, 2, 2, '#1a1512'); for (const x of [6, 8, 10]) R(x, 12, 1, 2, c.d); },
  costume_animal(R, g, c) { poly(g, [[2, 1], [6, 5], [10, 5], [14, 1], [13, 9], [8, 15], [3, 9]], c.b); poly(g, [[3, 9], [7, 11], [8, 14]], '#e6d8bc'); poly(g, [[13, 9], [9, 11], [8, 14]], '#e6d8bc'); R(5, 7, 2, 1, '#1c1614'); R(9, 7, 2, 1, '#1c1614'); R(7, 13, 2, 2, '#1c1614'); },
  // (the winter lights': a sheepskin over a tunic under a headcloth, a gold crown with beads on a cape, wings and a halo, a
  // snowman's padded belly with its buttons and top hat, antlers on a hairband; the harvest's: a straw hat over a checked shirt,
  // a basket of grapes)
  costume_shepherd(R, g, c) { poly(g, [[5, 1], [11, 1], [13, 7], [3, 7]], '#d6cbb2'); R(4, 3, 8, 1, '#4a3626'); R(6, 4, 4, 3, '#e8b07a'); poly(g, [[3, 8], [13, 8], [14, 15], [2, 15]], c.b); R(3, 8, 3, 7, '#6a4a30'); R(10, 8, 3, 7, '#6a4a30'); R(4, 8, 1, 7, '#d9cbae'); R(11, 8, 1, 7, '#d9cbae'); },
  costume_king(R, g, c) { poly(g, [[3, 7], [5, 2], [7, 5], [8, 1], [9, 5], [11, 2], [13, 7]], '#c9a23a'); R(3, 6, 10, 2, '#c9a23a'); R(5, 6, 1, 1, '#8a1e2a'); R(8, 6, 1, 1, '#2a4a8a'); R(11, 6, 1, 1, '#8a1e2a'); poly(g, [[2, 9], [14, 9], [15, 15], [1, 15]], c.b); R(6, 9, 4, 6, '#e4d8bc'); R(5, 9, 1, 6, '#c4a046'); R(10, 9, 1, 6, '#c4a046'); },
  costume_angel(R, g, c) { ellipse(g, 8, 2, 4, 1.4, '#d8b84a'); ellipse(g, 8, 2, 2.6, 0.6, '#f4ead0'); poly(g, [[7, 6], [1, 3], [0, 9], [3, 12], [7, 10]], '#efece6'); poly(g, [[9, 6], [15, 3], [16, 9], [13, 12], [9, 10]], '#efece6'); R(1, 9, 5, 1, '#d8d2c6'); R(10, 9, 5, 1, '#d8d2c6'); poly(g, [[6, 5], [10, 5], [12, 15], [4, 15]], c.b); R(5, 10, 6, 1, '#c9a23a'); },
  costume_snowman(R, g, c) { R(5, 0, 6, 4, '#1e1c1e'); R(3, 4, 10, 1, '#1e1c1e'); R(5, 3, 6, 1, '#6a1e22'); ellipse(g, 8, 11, 6, 5, c.b); R(3, 6, 10, 2, '#a8302a'); R(10, 7, 2, 4, '#a8302a'); for (const y of [9, 11, 13]) R(7, y, 2, 1, '#1c1a1a'); },
  costume_reindeer(R, g, c) { R(2, 7, 12, 1, '#6a4a2e'); for (const s of [-1, 1]) { const x = 8 + s * 3; R(x, 3, 1, 4, '#b8996a'); R(x + s, 1, 1, 3, '#b8996a'); R(x - s, 2, 1, 2, '#b8996a'); R(8 + s * 5, 7, 1, 2, '#6a4a2e'); } poly(g, [[3, 10], [13, 10], [14, 15], [2, 15]], c.b); R(5, 10, 6, 1, c.d); },
  costume_farmer(R, g, c) { ellipse(g, 8, 5, 7, 2, '#c9a95c'); R(5, 1, 6, 4, '#c9a95c'); R(5, 3, 6, 1, '#5a3a24'); poly(g, [[3, 8], [13, 8], [14, 15], [2, 15]], c.b); for (const x of [4, 7, 10, 13]) R(x, 8, 1, 7, c.d); for (const y of [10, 13]) R(2, y, 12, 1, c.d); R(5, 10, 6, 5, '#3a4a66'); R(5, 8, 1, 2, '#3a4a66'); R(10, 8, 1, 2, '#3a4a66'); poly(g, [[6, 8], [10, 8], [8, 11]], '#a8302a'); },
  costume_grape_picker(R, g, c) { poly(g, [[2, 6], [14, 6], [12, 15], [4, 15]], '#a8844c'); for (const y of [8, 11, 14]) R(3, y, 10, 1, '#7a5a30'); for (const [x, y] of [[5, 4], [7, 3], [9, 4], [11, 5], [6, 5], [8, 5], [10, 4]]) ellipse(g, x, y, 1.3, 1.3, '#3a1e36'); R(1, 2, 1, 6, '#7a5a30'); R(14, 2, 1, 6, '#7a5a30'); R(1, 1, 14, 1, '#7a5a30'); R(6, 9, 4, 1, c.b); },
  costume_pumpkin(R, g, c) { ellipse(g, 8, 9, 7, 6, c.b); R(7, 1, 2, 3, '#6f6b3c'); R(5, 4, 1, 11, c.d); R(10, 4, 1, 11, c.d); poly(g, [[4, 9], [7, 9], [6, 6]], '#2a1a0c'); poly(g, [[9, 9], [12, 9], [10, 6]], '#2a1a0c'); R(4, 11, 8, 2, '#2a1a0c'); R(6, 11, 1, 1, c.b); R(9, 12, 1, 1, c.b); },
});
for (const [id, def] of Object.entries(ITEMS)) if (def.armor) WEAR_DRAW[id] = ARMOR_DRAW[def.piece];


// Icono de 18×18 (16×16 más el contorno). color: el de la prenda (la ropa)
// Una poción: el frasco con su color dentro (y un brillo más claro)
function potionIcon(R, color) {
  R(6, 1, 4, 3, '#a8764a'); R(7, 4, 2, 2, '#c8e8f8'); R(4, 6, 8, 8, '#c8e8f8'); R(5, 8, 6, 5, color);
  const n = parseInt(color.slice(1), 16), light = [16, 8, 0].map(s => Math.round(((n >> s) & 255) * 0.45 + 255 * 0.55)).reduce((t, v) => t * 256 + v, 0);
  R(6, 8, 2, 2, `#${light.toString(16).padStart(6, '0')}`);
}
// Lo que este juego no conoce (de una versión más nueva): un «?» dorado sobre una caja
function unknownIcon(R) {
  R(2, 2, 12, 12, '#6a4428'); R(3, 3, 10, 10, '#8a5a34');
  for (const [x, y, w, h] of [[6, 4, 4, 1], [5, 5, 1, 2], [10, 5, 1, 2], [9, 7, 1, 1], [8, 8, 1, 1], [7, 9, 1, 2], [7, 12, 1, 1]]) R(x, y, w, h, '#f0c840');
}
export function itemIcon(id, color) {
  const def = ITEMS[id], k = def?.wear ? `${id}|${color || def.dye}` : id;
  if (cache.has(k)) return cache.get(k);
  const r3d = !def?.wear && modelIcon(id);   // (lo que tiene modelo 3D, desde el modelo)
  if (r3d) { cache.set(k, r3d); cache.set(k + ':url', r3d.toDataURL()); return r3d; }
  const c = mk(18, 18), g = c.getContext('2d');
  g.translate(1, 1);
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };
  if (WEAR_DRAW[id]) WEAR_DRAW[id](R, g, ramp(color || def.dye));
  else if (def?.seed) seedPacket(R, CROPS[def.seed].color, CROPS[def.seed].leaf);
  else if (CROPS[id]) cropIcon(R, g, CROPS[id], id);
  else if (FISH[id]) fishIcon(R, g, FISH[id]);
  else if (BUGS[id]) bugIcon(R, g, BUGS[id], id);
  else if (def?.potion) potionIcon(R, def.potion);
  else if (DRAW[id] || DRAW[def?.rug]) (DRAW[id] || DRAW[def.rug])(R, g);   // (las alfombras, igual de cualquier tamaño)
  else if (!def) unknownIcon(R);   // (de una versión más nueva del juego: ver knownItem en items.js)
  else R(4, 4, 8, 8, '#ff00ff');
  const icon = outlined(c);
  cache.set(k, icon);
  cache.set(k + ':url', icon.toDataURL());
  return icon;
}
export const itemIconUrl = (id, color) => { itemIcon(id, color); const def = ITEMS[id]; return cache.get((def?.wear ? `${id}|${color || def.dye}` : id) + ':url'); };
