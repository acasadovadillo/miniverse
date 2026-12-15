// The rooms of world/rooms.js in the worlds of before.
// Once in each world, by the game that runs it (explore.js): in a house where somebody put, dug or took anything, or left
// anything on the floor, nothing of this goes in: its tiles are noted as taken away (gone), as if the player had. The mark that
// it was done goes in the world itself (the chunk 0,0's "rooms"), so whoever runs it next knows.
import { CHUNK } from './world/gen.js';
import { ROOMS_ON } from './world/rooms.js';

const K = (x, y) => `${x},${y}`;
const MARK = 'rooms', LAYERS = ['placed', 'floor', 'roof', 'rug', 'hang', 'up_placed', 'up_roof', 'dig', 'tilled', 'pile', 'chest'];
export const roomsSettled = w => !ROOMS_ON || !!w.delta(0, 0)?.[MARK]?.v;
export function markRooms(w) { (w.delta(0, 0, true)[MARK] ||= {}).v = 1; w.touch(0, 0); }
// room: { x0, y0, x1, y1 (its house's tiles, inclusive), tiles: ['x,y'] }. true: kept out of there
export function keepOut(w, room, drops) {
  if (!touched(w, room, drops)) return false;
  for (const k of room.tiles) {
    const [x, y] = k.split(',').map(Number), cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), d = w.delta(cx, cy, true);
    if (d.gone?.[k]) continue;
    (d.gone ||= {})[k] = true;
    w.touch(cx, cy);
  }
  return true;
}
function touched(w, { x0, y0, x1, y1 }, drops) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d = w.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK)), k = K(x, y);
    if (!d) continue;
    for (const l of LAYERS) if (d[l]?.[k] !== undefined) return true;
    if (d.gone && (d.gone[k] || d.gone[`floor:${k}`] || d.gone[`roof:${k}`] || d.gone[`rug:${k}`] || d.gone[`hang:${k}`])) return true;
  }
  for (const o of drops || []) if ((!o.scene || o.scene === w) && o.x >= x0 && o.x < x1 + 1 && o.y >= y0 && o.y < y1 + 1) return true;
  return false;
}
// Has a chunk anything somebody did in it that the above looks at?
export const chunkTouched = d => LAYERS.some(l => d[l] && Object.keys(d[l]).length) || !!(d.gone && Object.keys(d.gone).length);
