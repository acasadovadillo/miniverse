// Where people live and nothing wild or bad is born: the village's land and the city's
import { inBounds } from './village.js';
import { inCity, landAt, WILD } from './city.js';
export const settled = (x, y) => inBounds(x, y) || (inCity(x, y) && landAt(x, y) !== WILD);
