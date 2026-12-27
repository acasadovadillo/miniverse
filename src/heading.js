// Which way something lies as people say it: by the real north. The game's x runs along the street of the village, so its -y is not the
// north (world/sheets.js): every compass, sign and sentence asks here. (dx, dy): from here to there, in tiles.
import { bearingOf } from './world/sheets.js';

export const DIR8 = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
// Degrees clockwise from the north, 0 to 360
export const degreesOf = (dx, dy) => ((bearingOf(dx, dy) * 180 / Math.PI) % 360 + 360) % 360;
export const dir8 = (dx, dy) => DIR8[Math.round(degreesOf(dx, dy) / 45) % 8];
// How far the top of a map with -y up is from the north, clockwise (radians): what a map turns, and its rose
export const UP = bearingOf(0, -1);
// And the other way round: how far the north is from -y, clockwise: the turn (yaw) of a map with the north up. NC, NS: its cosine and sine
export const NORTH_YAW = Math.atan2(Math.sin(-UP), Math.cos(-UP)), NC = Math.cos(NORTH_YAW), NS = Math.sin(NORTH_YAW);
// A direction of the land on a map with the north up (px, y down)
export const onMap = (dx, dy) => [dx * NC + dy * NS, dy * NC - dx * NS];
export const offMap = (sx, sy) => [sx * NC - sy * NS, sx * NS + sy * NC];
