// The land of before the Earth that a game brought here keeps (src/toearth.js makes it: save.oldLand): under its village and under what
// its player built. Here is only the hook the generator asks; the old generator (oldland.js) is loaded the first time a game needs
// it, so a game begun on the Earth never does.
//   oldLand = { v: 1, list: [[x0, y0, x1, y1, rim]] (tiles; whole inside, blended out over rim metres), sites (the old places that stay),
//     hitos (the landmarks: key → { id, site? }), pads: [[tx, ty, level]] (ground levelled to a floor), tag }
// One per thread: the game sets it before its world is made (game.js start), and tells the workers (genworker.js, routeworker.js).
let K = null, mod = null;
export const keptLand = () => K;
export const keptTag = () => (K ? K.tag : '');
export const keptRaw = () => (K ? K.raw : null);   // (as it was given: for the workers)
export const isKept = v => !!v && v.v === 1 && Array.isArray(v.list) && typeof v.tag === 'string';
// Loads the old generator if this land needs it (to be waited for before useKept)
export async function readyKept(v) { if (v && !isKept(v)) throw new Error('the old land of this game is not understood'); if (v) await loadKept(); return mod; }
export async function loadKept() { if (!mod) mod = await import('./oldland.js'); return mod; }
// Sets it (null: none). Throws if the old generator is not there: better not to open than to open on another ground. → did it change?
export function useKept(v) {
  const tag = isKept(v) ? v.tag : '';
  if (tag === keptTag()) return false;
  if (tag && !mod) throw new Error('the old land is not loaded');
  K = tag ? mod.makeKept(v) : null;
  return true;
}
