// The legends' trophies (PENDIENTES #14, after herds.js LEGEND and legends.js): a legend has its own coat (three/animals.js:
// the King of the Wood a pale, cream-white stag; the Old One of the Hill a dark boar gone silver along his back and muzzle),
// and its carcass gives what no other does: its hide and its head (in place of the ordinary hide, antlers or tusks).
// The head is mounted at the bench on an oak shield (legend_*_mount: it hangs on a wall indoors, like a picture) and the hide
// is made a rug at the loom (legend_*_rug); both are worth far more at the shop (economy.js), and their name says whose they
// are when one aims at them. With one of them up near you (any you can see from a few metres), you are a little prouder (the
// mind's reason «trophy», mind.js), and the first time you show each legend's trophy the village hears of it (reputation,
// once per legend).
// A carcass is a legend's by its record (quality.js): the size it says, past any ordinary one (herds.js sizeOf: 1.2 at
// most; a legend is LEGEND.big times that). Without the record (?calidad=0) a legend gives what any other does.
// ?legendtrophy=0: as before (the ordinary coat and the ordinary drops; the items, if a game has them, still load and show).
import { apagada } from './opciones.js';
import { onOwnLot, inPlot } from './world/village.js';

export const trophiesOn = () => !apagada('legendtrophy');
export const LEGEND_MIN = 1.3;                 // a record's size from which it is a legend's (herds.js: an ordinary one, 1.2 at most)
const KIND = { ciervo: 'stag', jabali: 'boar' };
// What each legend leaves, and what is made of it
export const TROPHY = {
  stag: { hide: 'legend_stag_hide', head: 'legend_stag_head', mount: 'legend_stag_mount', rug: 'legend_stag_rug' },
  boar: { hide: 'legend_boar_hide', head: 'legend_boar_head', mount: 'legend_boar_mount', rug: 'legend_boar_rug' },
};
// The things one puts up (to be looked for near you), and whose each is
const SHOWN = new Map(Object.entries(TROPHY).flatMap(([k, T]) => [[T.mount, k], [T.rug, k]]));
export const trophyKind = id => SHOWN.get(id) || null;
export const LEGEND_PRICE_K = 2.5;             // a legend's whole carcass, at Anselmo's, by an ordinary one's
const MOOD = 6, NEAR = 6, REP = 30;
const ownLand = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); return onOwnLot(tx, ty) || inPlot(tx, ty); };

// Whose legend a carcass is ('stag', 'boar' or null): prey, its species (carry-items.js BULKY prey); q, its record (a grown
// male only: the legends are)
export const legendOf = (prey, q) => (trophiesOn() && Array.isArray(q) && !q[2] && q[5] >= LEGEND_MIN ? KIND[prey] || null : null);
// A list of what a carcass gives, as a legend's: the ordinary hide becomes the legend's (one), the antlers and the tusks go
// with its head. Works on both shapes: [id, min, max, chance] (the drops) and [id, n] (quality.js kitchenList)
export function legendize(list, kind) {
  const T = TROPHY[kind];
  if (!T) return list;
  const one = (e, id) => (e.length === 2 ? [id, 1] : [id, 1, 1]);
  let shape = null, hide = false;
  const out = [];
  for (const e of list) {
    shape ||= e;
    if (e[0] === 'asta' || e[0] === 'colmillo') continue;
    if (e[0] === 'piel') { if (!hide) out.push(one(e, T.hide)); hide = true; continue; }
    out.push(e);
  }
  if (!hide && shape) out.push(one(shape, T.hide));
  if (shape) out.push(one(shape, T.head));
  return out;
}

// (once a second, mind.js) The legend whose trophy is up near you, seen from where you are: its kind, or ''. The first time
// you show each one, the village hears of it
export function trophyNear(g) {
  if (!trophiesOn()) return '';
  const sc = g.scene, p = g.player;
  if (!sc?.placedNear || !p) return '';
  for (const o of sc.placedNear(p.x, p.y, NEAR)) {
    const kind = !o.unknown && trophyKind(o.placed);
    if (!kind) continue;
    // (the reputation only for one up on your own land, your house's lot or your plot, in your own world: a guest's
    // trophy hung elsewhere in it is theirs to show, not yours; the mood counts any)
    if (!o.fixed && !g.live?.guest && g.rep?.counts && sc === g.world && ownLand(o.x, o.y)) {
      const v = g.rep.v, seen = (v.legend && typeof v.legend === 'object') ? v.legend : (v.legend = {});
      if (!seen[kind]) { seen[kind] = 1; g.rep.change(REP, 'legend'); }
    }
    return kind;
  }
  return '';
}
export const TROPHY_MOOD = MOOD;
