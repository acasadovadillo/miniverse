// The oil of the old lamps one puts in a house ('lampara'), as the clay oil lamp's (game.js fireAction): a bottle of lamp oil
// is FIRE_MS.oil_lamp of light, two at most in it. Only the lamps players put (the world and its upper floor): the village's
// and the neighbours' are tended by their owners and never run out.
// Kept in d.fire of the chunk (up_fire upstairs), by the lamp's tile: more than 0, when it burns out (Date.now ms); less than 0,
// switched off with that much left in it (ms); 0, put down empty; nothing there: a lamp from before this, or one that came with
// its house, full. Whoever runs the world starts those burning (adopt), once. world/scenes.js lampDark draws it out; what is left
// in it goes with it when it is picked up, on the stack as s.oil (handlamp.js), and back into it when it is put down.
// A game from before knows nothing of it: there it is lit, and switched on and off, as always.
import { FIRE_MS, FIRE_FUEL, ITEMS } from './items.js';
import { parsePlaced } from './pieces.js';
import { CHUNK } from './world/gen.js';
import { splitUp, upField } from './world/storey.js';
import { t } from './i18n.js';

export const LAMP = 'lampara', BOTTLE = FIRE_MS.oil_lamp, TANK = 2 * BOTTLE;
const [OIL, OIL_N] = FIRE_FUEL.oil_lamp;
const deltaOf = (sc, tx, ty, make) => sc.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), make);
const rawOf = (sc, tx, ty) => deltaOf(sc, tx, ty)?.fire?.[`${tx},${ty}`];
const write = (sc, tx, ty, v) => { (deltaOf(sc, tx, ty, true).fire ||= {})[`${tx},${ty}`] = v; };
const holds = (game, sc) => !!sc && (sc === game.world || !!sc.isUp);
// Is this object one of them (one a player put)?
export const oilLamp = (game, o, sc) => !!o && o.placed === LAMP && !o.fixed && !!o.tile && holds(game, sc) && !!sc.ownAt?.('placed', ...o.tile);

// The light left in it, ms
export function lampLeft(sc, tx, ty, now = Date.now()) {
  const v = rawOf(sc, tx, ty);
  return typeof v !== 'number' ? TANK : v < 0 ? Math.min(TANK, -v) : Math.max(0, v - now);
}
// (game.js placedAction) Empty, or a bottle of oil in hand and room for it: E pours one, and it is lit. Else null: the switch
export function lampAction(game, o, pick, sc) {
  const [tx, ty] = o.tile, left = lampLeft(sc, tx, ty), name = () => ITEMS[OIL].name.toLowerCase();
  if (left > 0 && (game.inv?.held?.id !== OIL || left > BOTTLE)) return null;
  const pour = () => game.lightFire(() => {
    const now = Date.now(), end = now + Math.min(TANK, lampLeft(sc, tx, ty, now) + BOTTLE), off = deltaOf(sc, tx, ty, true).off;
    write(sc, tx, ty, end);
    if (off) delete off[`${tx},${ty}`];
    sc.touchAround(tx, ty);
    game.gather.float(t('oil_lamp.left', { h: Math.round((end - now) / 36e5) }), '#ffe0a0');
  }, OIL, OIL_N);
  return { text: left > 0 ? t('oil_lamp.top_up', { n: OIL_N, item: name() }) : t('fire.light_with', { n: OIL_N, item: name() }), run: pour, alt: pick };
}
// (game.js, before toggleLight) Switched off, what is left waits; on again, it burns from there
export function lampSwitch(sc, tx, ty) {
  const now = Date.now(), v = rawOf(sc, tx, ty), left = lampLeft(sc, tx, ty, now);
  if (sc.lightOff(tx, ty)) { if (typeof v !== 'number' || v < 0) write(sc, tx, ty, now + left); }
  else if (left > 0) write(sc, tx, ty, -left);
}
// (gather.js place) Put down from the hand: with the oil its stack had (s, with more of them, loses it to this one)
export function lampPut(game, sc, tx, ty, s) {
  if (!holds(game, sc) || parsePlaced(sc.ownAt('placed', tx, ty) || '')[0] !== LAMP) return;
  const oil = s?.id === LAMP && s.oil > 0 ? Math.min(TANK, s.oil) : 0;
  if (oil) delete s.oil;
  write(sc, tx, ty, oil ? Date.now() + oil : 0);
  sc.touchAround(tx, ty);
  if (!oil) game.gather?.float(t('lampoil.empty', { item: ITEMS[OIL].name.toLowerCase() }), '#ffe0a0');
}
// (game.js pickUp, before it goes) What the one taken keeps: its extra, or undefined
export function lampTake(game, o, sc) {
  if (!oilLamp(game, o, sc)) return undefined;
  const left = Math.round(lampLeft(sc, ...o.tile));
  return left > 0 ? { oil: left } : undefined;
}

// Whoever runs the world, on loading it and each morning: the lamps with nothing noted start burning now, full (those switched
// off keep it). Not the ones in a house for sale: nobody lives there yet (lots.js)
export class LampOil {
  constructor(game) { this.game = game; this.due = true; }
  reset() { this.due = true; }
  onDay() { this.due = true; }
  update() {
    if (!this.due) return;
    const g = this.game, b = g.barrow;
    if (!g.world?.deltas || (b && !b.decides())) return;
    this.due = false;
    this.adopt();
  }
  adopt(now = Date.now()) {
    const w = this.game.world;
    let n = 0;
    for (const [ck, d] of w.deltas) {
      if (!d || ck.startsWith('u:')) continue;
      let any = false;
      for (const P of Object.keys(d)) {
        const [up, base] = splitUp(P), F = upField(up, 'fire'), O = upField(up, 'off');
        if (base !== 'placed') continue;
        const L = d[P];
        if (!L || typeof L !== 'object') continue;
        for (const k in L) {
          if (typeof L[k] !== 'string' || !L[k].startsWith(LAMP) || parsePlaced(L[k])[0] !== LAMP || typeof d[F]?.[k] === 'number') continue;
          const [tx, ty] = k.split(',').map(Number);
          if (this.game.lots?.holderAt?.(tx, ty)?.village) continue;
          (d[F] ||= {})[k] = d[O]?.[k] ? -TANK : now + TANK;
          any = true; n++;
        }
      }
      if (any) { const [cx, cy] = ck.split(',').map(Number); w.touch(cx, cy); }
    }
    return n;
  }
}
