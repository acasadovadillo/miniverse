// The real towns of the land that is open (planet.js LIMIT), for their names on the maps and to keep their ground free: they are to be
// built as they are in a release to come, and till then no hamlet, place or road's end is put on them. By hand, from their known
// places in round figures (hundredths of a degree or better; no list or map copied). Their names are proper names: the same in every
// language. [name, longitude, latitude, radius kept free (m), how much it matters: 1 shown from farther away … 3]
import { fromLonLat } from './sheets.js';

const LIST = [
  ['Castelló de la Plana', -0.037, 39.986, 2600, 1], ['Vinaròs', 0.475, 40.470, 1300, 1], ['Benicarló', 0.427, 40.416, 1300, 1], ['Peníscola', 0.406, 40.358, 900, 1],
  ['Orpesa', 0.140, 40.092, 900, 1], ['Benicàssim', 0.064, 40.054, 1200, 1], ['Morella', -0.101, 40.620, 700, 1], ['Vila-real', -0.101, 39.938, 1600, 1],
  ['Borriana', -0.084, 39.889, 1300, 1], ['Almassora', -0.062, 39.945, 1000, 2], ['Nules', -0.156, 39.853, 900, 2], ["La Vall d'Uixó", -0.232, 39.823, 1200, 1],
  ['Onda', -0.264, 39.963, 1100, 1], ["L'Alcora", -0.212, 40.075, 900, 2], ['Torreblanca', 0.196, 40.220, 700, 2], ['Alcalà de Xivert', 0.225, 40.304, 700, 2],
  ['Alcossebre', 0.277, 40.244, 700, 2], ['Cabanes', 0.043, 40.156, 600, 2], ['Sant Mateu', 0.178, 40.466, 600, 2], ['Albocàsser', 0.025, 40.357, 500, 3],
  ['Vilafranca', -0.257, 40.429, 500, 2], ['Llucena', -0.286, 40.138, 500, 3], ['Segorbe', -0.489, 39.852, 900, 1], ['Sagunt', -0.278, 39.680, 1500, 1],
  ['Sant Carles de la Ràpita', 0.590, 40.617, 900, 2], ['Ulldecona', 0.447, 40.597, 700, 2], ['Alcanar', 0.481, 40.543, 700, 3], ['La Sénia', 0.283, 40.634, 700, 2],
  ['Vistabella del Maestrat', -0.293, 40.296, 400, 3], ['Benassal', -0.140, 40.378, 400, 3], ['Ares del Maestrat', -0.132, 40.456, 350, 3], ['Les Coves de Vinromà', 0.121, 40.309, 500, 3],
  ["Vall d'Alba", -0.038, 40.176, 500, 3], ['Borriol', -0.071, 40.042, 500, 3], ['Moncofa', -0.147, 39.808, 700, 2], ['Almenara', -0.224, 39.752, 600, 3],
];
export const TOWNS = LIST.map(([name, lon, lat, r, rank]) => { const [x, y] = fromLonLat(lon, lat); return { name, x, y, r, rank }; });
// Is (x, y), and m metres round it, off every real town?
export const offTowns = (x, y, m = 0) => TOWNS.every(t => { const dx = x - t.x, dy = y - t.y, r = t.r + m; return dx * dx + dy * dy >= r * r; });
