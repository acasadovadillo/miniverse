// The home garage (ROADMAP «Mercado inmobiliario › Garaje»; ?garaje=0, opciones.js: none built, and one from a save keeps its
// door as it was, E on it doing nothing new). Built with B › Outside at an anvil (items.js carport, recipes.js, buildables.js),
// some 3.5 × 6 m (three/carport3d.js CARPORT): limewashed stone walls, a tiled roof and a wide steel up-and-over door in front.
//   - The door: E on the garage opens or closes it (its state in the chunk, d.gdoor["x,y"] = 1 while open; absent, shut: so a
//     garage from before is shut). Shut, it bumps as the walls do (world/scenes.js freeObject: what of the model is under 1 m),
//     for whoever walks, the neighbours and the vehicles (physics3d.js takes the same colliders); open, it lies under the roof
//     and a car drives in. It will not come down on somebody in the doorway nor on a vehicle half in. On somebody else's plot
//     it is theirs to open (lots.js why), as their chests are.
//   - A vehicle in a shut garage: nobody but its owner or their couple gets into it (vehicles.js cantEnter: no stealing it);
//     its engine starts as in a room, never colder than WARM_C (vehicles.js startEngine: no cold-start trouble on a frosty
//     morning, walls or door). The one shut in last is remembered as parked at home (d.gcar["x,y"] = its id): towHome(id)
//     brings it back there from wherever it was left (nobody at its wheel), for a later tow service; from the console for now.
//   - Standing in it, the roof and the walls' tops are not drawn (as in the open stable: three/world3d.js showInside, game.js),
//     and one is under a roof (no rain on you).
// Nothing of it runs each frame but the game's look for the garage one stands in (a few placed things round the player).
import { apagada } from './opciones.js';
import { t } from './i18n.js';
import { Audio } from './audio.js';
import { CHUNK } from './world/gen.js';
import { CARPORT_ID, GARAGE_DOOR } from './world/scenes.js';
import { CARPORT } from './three/carport3d.js';
import { sideOf, dirOf } from './world/fit.js';
import { dxOf } from './world/planet.js';
import { EVENT } from './senses.js';
import { blips } from './ui/blips.js';
import { parsePlaced } from './pieces.js';

export const GARAGE_ON = !apagada('garaje');
const HOME = 'gcar';        // (the chunk's field: the garage's tile → the id of the vehicle shut in it last)
const WARM_C = 8;           // °C: the least a shut-in engine feels starting (carengine.js: colder than 3 °C starts harder)
const CAR_HALF = 2.3;       // m: a vehicle's middle nearer the doorway than this has its nose or tail in it
const IN_DOOR = 0.6;        // m either side of the door's line: somebody standing in the doorway
const HERE_MS = 250, HERE_M = 0.3;   // (the player's garage, looked for again: after this long, or this far)

export class Garage {
  constructor(game) { this.game = game; this.off = !GARAGE_ON; this.last = { w: null, x: NaN, y: NaN, t: -Infinity, o: null }; }
  // (x, y) in the garage o's own frame: [across, along (+ towards the door)]
  local(o, x, y) {
    const a = o.yaw ?? 0, [ux, uy] = sideOf(a), [vx, vy] = dirOf(a), dx = dxOf(x, o.x), dy = y - o.y;
    return [dx * ux + dy * uy, dx * vx + dy * vy];
  }
  within(o, x, y, m = 0) { const [u, v] = this.local(o, x, y); return Math.abs(u) < CARPORT.W - CARPORT.T - m && Math.abs(v) < CARPORT.D - CARPORT.T - m; }
  // The garage (x, y) is in, door open or shut (null)
  around(x, y) {
    const w = this.game.world;
    if (!w?.placedNear || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    for (const o of w.placedNear(x, y, 4)) if (o.placed === CARPORT_ID && o.free && !o.upper && this.within(o, x, y)) return o;
    return null;
  }
  // (game.js, each frame: the garage the player stands in. placedNear goes through nine chunks and sorts, so it is looked at
  // again only after a step or HERE_MS)
  here(x, y) {
    const c = this.last, now = performance.now(), w = this.game.world;
    if (c.w === w && now - c.t < HERE_MS && Math.abs(x - c.x) < HERE_M && Math.abs(y - c.y) < HERE_M) return c.o;
    c.w = w; c.x = x; c.y = y; c.t = now; c.o = this.around(x, y);
    return c.o;
  }
  key(o) { const [tx, ty] = o.tile; return [this.game.world.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), `${tx},${ty}`]; }
  isOpen(o) { const [d, k] = this.key(o); return d?.[GARAGE_DOOR]?.[k] === 1; }
  // The shut garage (x, y) is in (null): what keeps a vehicle there safe
  shutAt(x, y) { const o = this.around(x, y); return o && !this.isOpen(o) ? o : null; }
  // The air a vehicle's engine feels starting at (x, y): in a garage, never below WARM_C
  airFor(x, y, airC) { return !this.off && Number.isFinite(airC) && airC < WARM_C && this.around(x, y) ? WARM_C : airC; }
  // Why this player may not get into a vehicle with this record ('' if they may): shut in somebody else's garage
  lockedFor(rec) {
    if (this.off || !rec || this.game.vehicles?.ours?.(rec.o)) return '';
    return this.shutAt(rec.x, rec.y) ? t('garage.locked_in') : '';
  }
  // E on it: open or close the door (alt: take it down, in build mode)
  action(o, pick) {
    if (this.off || !o.tile || o.upper || this.game.scene !== this.game.world) return null;
    return { text: t(this.isOpen(o) ? 'garage.close' : 'garage.open'), run: () => this.toggle(o), alt: o.fixed ? null : pick };
  }
  // Somebody in the doorway, or a vehicle half through it
  doorwayBusy(o) {
    const g = this.game, p = g.player, D = CARPORT.D;
    if (p) { const [u, v] = this.local(o, p.x, p.y); if (Math.abs(u) < CARPORT.DW + 0.3 && Math.abs(v - D) < IN_DOOR) return true; }
    for (const { id } of this.cars()) {
      const P = g.vehicles.poseOf(id);
      if (!P) continue;
      const [u, v] = this.local(o, P.x, P.y);
      if (Math.abs(u) < CARPORT.W + 1 && Math.abs(v - D) < CAR_HALF) return true;
    }
    return false;
  }
  // Every vehicle of the world ([{ id, key, rec }]: vehicles.js scan, looked at again if it changed)
  cars() { const V = this.game.vehicles; return !V || V.off ? [] : V.dirty ? V.scan() : V.list || []; }
  // The vehicle standing in it with nobody at its wheel (its id, or null)
  carIn(o) {
    for (const { id, rec } of this.cars()) if (!rec.by && this.within(o, rec.x, rec.y)) return id;
    return null;
  }
  toggle(o) {
    const g = this.game, w = g.world, [tx, ty] = o.tile, open = this.isOpen(o);
    const why = g.lots?.why?.(tx, ty);
    if (why) { g.gather.float(why, '#ffb0a0'); Audio.error(); return; }
    if (open && this.doorwayBusy(o)) { g.gather.float(t('garage.blocked'), '#ffb0a0'); Audio.error(); return; }
    const d = w.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true), k = `${tx},${ty}`;
    let said = '';
    if (open) {
      if (d[GARAGE_DOOR]) { delete d[GARAGE_DOOR][k]; if (!Object.keys(d[GARAGE_DOOR]).length) delete d[GARAGE_DOOR]; }
      const car = this.carIn(o);
      if (car) { (d[HOME] ||= {})[k] = car; said = t('garage.home', { name: g.vehicles.name(g.vehicles.find(car)?.rec.k) }); }
    } else (d[GARAGE_DOOR] ||= {})[k] = 1;
    w.touchAround(tx, ty);
    Audio.door();
    g.wildlife?.noise?.(o.x, o.y, EVENT.door);
    if (said) g.gather.float(said, '#fff3c0');
    g.onSave?.();
  }
  // The garage a vehicle is remembered in ({ o, k } or null): the one whose d.gcar names it
  homeOf(id) {
    const w = this.game.world;
    if (!w) return null;
    for (const [key, d] of w.deltas) {
      const H = d?.[HOME];
      if (!H || key.startsWith('u:')) continue;
      for (const [k, v] of Object.entries(H)) {
        if (v !== id) continue;
        const [tx, ty] = k.split(',').map(Number), o = w.placedNear(tx + 0.5, ty + 0.5, 4).find(q => q.placed === CARPORT_ID && q.tile?.[0] === tx && q.tile?.[1] === ty);
        if (o) return { o, k };
      }
    }
    return null;
  }
  // Brings a vehicle remembered in a garage back into it, parked facing the door, the door left open (whoever decides; nobody at
  // its wheel, the garage standing, nothing else in it). true if it did
  towHome(id) {
    const g = this.game, V = g.vehicles, e = V?.find(id), H = this.homeOf(id);
    if (this.off || !e || !H || e.rec.by || !V.decides()) return false;
    const other = this.carIn(H.o);
    if (other && other !== id) return false;
    V.park(id, H.o.x, H.o.y, H.o.yaw ?? 0);
    g.onSave?.();
    return true;
  }
}

// ---------- on the maps: your garages and your couple's ----------
// (the world's garages, looked for again only when something in the world changed: as the boats, ui/blips.js; on somebody
// else's plot, theirs)
const MARKS = { world: null, touches: -1, list: [] };
blips.source('garages', (out, { game, ours }) => {
  const w = game.world;
  if (!GARAGE_ON || !w?.deltas) return;
  if (w !== MARKS.world || w.touches !== MARKS.touches) {
    MARKS.world = w; MARKS.touches = w.touches; MARKS.list.length = 0;
    for (const [key, d] of w.deltas) {
      if (!d?.placed || key.startsWith('u:')) continue;
      for (const k in d.placed) {
        const v = d.placed[k];
        if (typeof v !== 'string' || parsePlaced(v)[0] !== CARPORT_ID) continue;
        const [tx, ty] = k.split(',').map(Number), at = d.pos?.[`placed:${k}`], x = Array.isArray(at) ? at[0] : tx + 0.5, y = Array.isArray(at) ? at[1] : ty + 0.5;
        MARKS.list.push({ tx, ty, x, y, to: { x, y, kind: 'point' } });
      }
    }
  }
  const L = game.lots;
  for (const q of MARKS.list) {
    const D = L?.on ? L.holderAt(q.tx, q.ty) : null;
    if (D && !ours(D.by)) continue;
    const b = out.add('garage', q.x, q.y);
    b.name = t('map.garage'); b.to = q.to;
  }
});
