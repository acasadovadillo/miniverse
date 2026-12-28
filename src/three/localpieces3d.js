// What the premises of a real town have that nobody made yet (the shops, the bank, the hairdressers' and the surgeries of Madrigal: ../cityrooms.js
// puts them where they go; anyone can build them, items.js LOCAL_ITEMS): the refrigerated counter of a butcher's, the shelves of a supermarket's
// aisles, the fridge of cold drinks, a hairdresser's mirror with its shelf, a couch and a dentist's chair, and a cash machine. Boxes and
// cylinders of the models' shared materials (models.js), joined with the rest of their chunk: nothing drawn each frame. The front at +z.
import * as THREE from 'three';

const G = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// A glass front that leans, trays of meat on ice under it, a steel top and a white foot
export function meatCounter(m) {
  const X = 0.49, z0 = -0.36, z1 = 0.36;
  m.box('dark', -X + 0.03, 0, z0 + 0.05, X - 0.03, 0.09, z1 - 0.05).box('white', -X, 0.09, z0, X, 0.72, z1 - 0.02).box('red', -X, 0.5, z1 - 0.022, X, 0.56, z1 - 0.012);
  m.box('iron', -X, 0.72, z0, X, 0.75, z1).box('porcelain', -X + 0.03, 0.75, z0 + 0.22, X - 0.03, 0.8, z1 - 0.04);   // (the bed of ice)
  const tray = (x, z, k, n) => { m.box('white', x - 0.14, 0.8, z - 0.085, x + 0.14, 0.815, z + 0.085); for (let i = 0; i < n; i++) m.box(k, x - 0.12 + i * 0.24 / n, 0.815, z - 0.065, x - 0.12 + (i + 0.82) * 0.24 / n, 0.845 + (i % 2) * 0.01, z + 0.065); };
  tray(-0.32, 0.2, 'red', 4); tray(0, 0.2, 'peltWL', 3); tray(0.32, 0.2, 'red', 3); tray(-0.32, 0, 'leather', 5); tray(0, 0, 'red', 2); tray(0.32, 0, 'quiltK2', 4);
  m.geo('glass', G(2 * X - 0.02, 0.44, 0.012), 0, 1.0, z1 - 0.1, [-0.3, 0, 0]).box('glass', -X + 0.01, 1.2, z0 + 0.16, X - 0.01, 1.212, z1 - 0.16);
  for (const s of [-1, 1]) m.box('iron', s * X - (s > 0 ? 0.02 : 0), 0.75, z0 + 0.14, s * X + (s > 0 ? 0 : 0.02), 1.2, z0 + 0.17);
  m.box('iron', -X, 1.2, z0 + 0.08, X, 1.225, z0 + 0.3).box('light', -X + 0.05, 0.75, z0 + 0.02, X - 0.05, 0.78, z0 + 0.18);   // (the top where one is served, and the chopping board behind)
}

// Four shelves on each side of a steel back, full of tins, packets and bottles
export function gondola(m) {
  const X = 0.49, Z = 0.36, H = 1.5, goods = ['books0', 'books1', 'books2', 'books3', 'books4', 'white', 'copper', 'quiltB', 'plateB', 'red'];
  m.box('dark', -X, 0, -Z, X, 0.1, Z).box('white', -X, 0.1, -0.02, X, H, 0.02);
  for (const x of [-X, X - 0.03]) m.box('iron', x, 0.1, -0.035, x + 0.03, H + 0.04, 0.035);
  for (const [j, y] of [0.1, 0.5, 0.86, 1.2].entries()) for (const s of [-1, 1]) {
    const d = j ? 0.29 : Z, z = q => s * q;
    m.box('white', -X, y, Math.min(z(0.02), z(d)), X, y + 0.025, Math.max(z(0.02), z(d))).box('red', -X, y - 0.005, Math.min(z(d), z(d + 0.012)), X, y + 0.035, Math.max(z(d), z(d + 0.012)));
    for (let i = 0; i < 7; i++) {
      const k = goods[(i * 3 + j * 4 + (s > 0 ? 0 : 5)) % goods.length], x = -X + 0.08 + i * 0.138, h = 0.17 + ((i * 7 + j * 5) % 4) * 0.03, y0 = y + 0.025;
      if ((i + j) % 3 === 0) m.cyl(k, x, y0, z(d - 0.1), 0.045, 0.045, h, 6); else m.box(k, x - 0.05, y0, z(d - 0.1) - 0.055, x + 0.05, y0 + h, z(d - 0.1) + 0.055);
    }
  }
}

// A tall fridge with a glass door: bottles and cans in rows, its light and its sign over them
export function drinksFridge(m) {
  const X = 0.34, z0 = -0.32, z1 = 0.3, H = 1.96;
  m.box('dark', -X + 0.02, 0, z0, X - 0.02, 0.08, z1 - 0.03).box('white', -X, 0.08, z0, -X + 0.04, H, z1 - 0.03).box('white', X - 0.04, 0.08, z0, X, H, z1 - 0.03).box('white', -X, 0.08, z0, X, H, z0 + 0.04);
  m.box('white', -X, 0.08, z0, X, 0.26, z1 - 0.03).box('red', -X, 1.72, z0, X, H, z1 - 0.02).box('lamp', -X + 0.06, 1.78, z1 - 0.022, X - 0.06, 1.9, z1 - 0.012);
  for (const [j, y] of [0.27, 0.62, 0.98, 1.34].entries()) {
    m.box('iron', -X + 0.04, y, z0 + 0.05, X - 0.04, y + 0.015, z1 - 0.07);
    for (let i = 0; i < 5; i++) { const x = -X + 0.12 + i * 0.115, k = ['copper', 'leaf', 'red', 'plateB', 'quiltB', 'books4'][(i + j * 2) % 6], tall = j < 2; m.cyl(k, x, y + 0.015, 0.08, 0.038, 0.038, tall ? 0.19 : 0.13, 6); if (tall) m.cyl('dark', x, y + 0.205, 0.08, 0.014, 0.018, 0.07, 4); }
  }
  m.box('glass', -X + 0.04, 0.28, z1 - 0.03, X - 0.04, 1.7, z1 - 0.018);
  for (const [a, b, c, d] of [[-X, 0.26, -X + 0.04, 1.72], [X - 0.04, 0.26, X, 1.72], [-X, 0.26, X, 0.3], [-X, 1.68, X, 1.72]]) m.box('iron', a, b, z1 - 0.034, c, d, z1 - 0.01);
  m.box('iron', X - 0.09, 0.85, z1 - 0.012, X - 0.07, 1.2, z1 + 0.02);
}

// The hairdresser's place: a tall mirror in a frame with its light, a shelf with the brushes, the bottles and the dryer
export function mirrorStation(m) {
  const X = 0.42, z = -0.14;
  m.box('dark', -X, 0.62, z - 0.05, X, 2.05, z - 0.02).box('mirror', -X + 0.05, 0.92, z - 0.02, X - 0.05, 1.98, z - 0.012);
  for (const x of [-X, X - 0.045]) m.box('wood', x, 0.88, z - 0.03, x + 0.045, 2.05, z);
  m.box('wood', -X, 2.0, z - 0.03, X, 2.05, z).box('lamp', -X + 0.1, 2.06, z - 0.03, X - 0.1, 2.1, z + 0.03);
  m.box('wood', -X, 0.8, z - 0.05, X, 0.85, z + 0.27).box('wood', -X + 0.04, 0.62, z - 0.02, X - 0.04, 0.8, z + 0.22).box('brass', -0.08, 0.7, z + 0.22, 0.08, 0.72, z + 0.235);
  m.cyl('plateB', -0.3, 0.85, z + 0.08, 0.03, 0.03, 0.17, 8).cyl('copper', -0.21, 0.85, z + 0.06, 0.028, 0.028, 0.13, 8).cyl('white', -0.13, 0.85, z + 0.09, 0.035, 0.03, 0.1, 10);
  m.box('dark', -0.135, 0.94, z + 0.085, -0.125, 1.03, z + 0.095).box('wood', -0.15, 0.94, z + 0.075, -0.14, 1.01, z + 0.085);
  m.geo('dark', new THREE.CylinderGeometry(0.035, 0.045, 0.17, 12), 0.2, 0.9, z + 0.13, [0, 0, Math.PI / 2]).box('dark', 0.2, 0.85, z + 0.1, 0.235, 0.9, z + 0.16);
  for (const s of [-1, 1]) m.box('iron', s * 0.36 - 0.015, 0, z - 0.03, s * 0.36 + 0.015, 0.8, z);
}

// A surgery's couch, padded, with its head up a little and a strip of clean paper over it. Along z, its head at -z
export function examCouch(m) {
  const X = 0.32, z0 = -0.92, z1 = 0.92, y = 0.62;
  for (const x of [-X + 0.03, X - 0.06]) for (const z of [z0 + 0.12, z1 - 0.15]) m.box('iron', x, 0, z, x + 0.03, y, z + 0.03);
  m.box('iron', -X + 0.03, 0.18, z0 + 0.13, -X + 0.055, 0.205, z1 - 0.13).box('iron', X - 0.055, 0.18, z0 + 0.13, X - 0.03, 0.205, z1 - 0.13).box('white', -X + 0.05, 0.2, -0.4, X - 0.05, 0.36, 0.4);
  m.box('iron', -X + 0.02, y, z0 + 0.03, X - 0.02, y + 0.03, z1 - 0.02).box('plateB', -X, y + 0.03, z0 + 0.6, X, y + 0.12, z1);
  m.geo('plateB', G(2 * X, 0.09, 0.62), 0, y + 0.18, z0 + 0.31, [0.38, 0, 0]);
  m.box('sheet', -0.2, y + 0.12, z0 + 0.62, 0.2, y + 0.126, z1 - 0.01).geo('sheet', G(0.4, 0.006, 0.6), 0, y + 0.229, z0 + 0.318, [0.38, 0, 0]);
  m.geo('white', new THREE.CylinderGeometry(0.045, 0.045, 0.42, 14), 0, y + 0.29, z0 + 0.02, [0, 0, Math.PI / 2]);
  m.box('light', -0.25, 0, z1 + 0.05, 0.25, 0.2, z1 + 0.3).box('dark', -0.23, 0.2, z1 + 0.07, 0.23, 0.215, z1 + 0.28);   // (the step up to it)
}

// A dentist's chair: laid back, on its foot, with its lamp on an arm, the tray of the instruments and the spittoon
export function dentistChair(m) {
  m.cyl('white', 0, 0, 0.05, 0.3, 0.27, 0.06, 16).box('white', -0.12, 0.06, -0.1, 0.12, 0.38, 0.2).box('iron', -0.2, 0.38, -0.25, 0.2, 0.42, 0.35);
  m.box('plateB', -0.24, 0.42, -0.24, 0.24, 0.53, 0.36, 0.6).geo('plateB', G(0.44, 0.1, 0.62), 0, 0.44, 0.62, [0.22, 0, 0]).geo('plateB', G(0.44, 0.1, 0.72), 0, 0.72, -0.5, [0.72, 0, 0]).geo('plateB', G(0.24, 0.09, 0.22), 0, 1.0, -0.8, [0.72, 0, 0]);
  for (const s of [-1, 1]) m.box('iron', s * 0.27 - 0.012, 0.45, -0.12, s * 0.27 + 0.012, 0.66, -0.09).box('white', s * 0.27 - 0.03, 0.66, -0.2, s * 0.27 + 0.03, 0.69, 0.18);
  m.box('iron', -0.55, 0, -0.27, -0.51, 1.75, -0.23).box('iron', -0.55, 1.72, -0.26, 0.02, 1.75, -0.24).cyl('white', 0, 1.6, -0.25, 0.1, 0.13, 0.08, 14).cyl('lamp', 0, 1.592, -0.25, 0.1, 0.1, 0.01, 14).box('iron', -0.012, 1.68, -0.262, 0.012, 1.74, -0.238);
  m.box('iron', -0.54, 0.95, -0.25, -0.5, 0.97, 0.16).box('white', -0.6, 0.97, 0.05, -0.26, 0.985, 0.33);
  for (let i = 0; i < 5; i++) m.box('iron', -0.55 + i * 0.055, 0.985, 0.1, -0.542 + i * 0.055, 0.995, 0.27);
  m.cyl('white', 0.48, 0, -0.1, 0.11, 0.09, 0.72, 12).cyl('porcelain', 0.48, 0.72, -0.1, 0.15, 0.09, 0.09, 16).cyl('glass', 0.55, 0.81, -0.18, 0.025, 0.022, 0.08, 8);
}

// A cash machine set in a steel cabinet: its screen, its keys, where the card goes in and the notes come out
export function cashMachine(m) {
  const X = 0.36, z = 0.26;
  m.box('dark', -X, 0, -0.26, X, 0.1, z - 0.02).box('iron', -X, 0.1, -0.26, X, 1.72, z).box('plateB', -X - 0.006, 1.42, -0.262, X + 0.006, 1.7, z + 0.012);
  m.box('dark', -0.29, 1.0, z, 0.29, 1.38, z + 0.012).box('mirror', -0.18, 1.06, z + 0.012, 0.18, 1.34, z + 0.018).box('lamp', -0.24, 1.52, z + 0.012, 0.24, 1.6, z + 0.018);
  m.geo('white', G(0.62, 0.03, 0.2), 0, 0.9, z + 0.07, [0.22, 0, 0]);
  for (let i = 0; i < 12; i++) m.geo('dark', G(0.035, 0.012, 0.025), -0.1 + (i % 3) * 0.05, 0.925 - Math.floor(i / 3) * 0.008, z + 0.02 + Math.floor(i / 3) * 0.035, [0.22, 0, 0]);
  m.box('leaf', 0.2, 1.12, z + 0.012, 0.27, 1.17, z + 0.03).box('dark', 0.21, 1.14, z + 0.03, 0.26, 1.146, z + 0.034).box('white', -0.2, 0.66, z, 0.2, 0.75, z + 0.014).box('dark', -0.16, 0.695, z + 0.014, 0.16, 0.715, z + 0.02);
}
