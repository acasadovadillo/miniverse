// La barca ya no es un objeto que se lleva en la mano: se construye (B, pestaña Exterior) en el agua, junto a la
// orilla, y queda amarrada (world.moorBoat). Con E se sube uno a la que tenga cerca, y rema; con E otra vez, junto a
// tierra, se baja y la barca se queda amarrada allí. Apuntándola, X la desmonta y devuelve sus materiales.
// La barca es para dos: quien está cerca de la barca de otro jugador puede subirse (E). El pasajero va sentado en el
// banco de atrás, sin remar: su sitio lo da la barca (cada juego lo calcula con lo que ve, para que no se quede
// atrás con el retraso de la red) y baja con E si hay tierra cerca. Si quien rema baja a tierra, baja con él; si se
// va del mundo en mitad del agua, la barca se queda para el pasajero. Lejos de tierra, uno se puede tirar al agua (la
// barca se queda amarrada allí) y, nadando, subirse a una barca.
import { nearX } from './world/planet.js';
import { Profile } from './accounts.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { BUILDABLE } from './buildables.js';
import { randomId } from './carry-items.js';
import { HOLD_X } from './input.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';
import { boatKind, boatItem } from './boats.js';

const REACH = 2.6, BEHIND = 0.7;   // desde dónde se sube y a qué distancia del que rema se va sentado
const DEEP_BOARD = 0.3;   // (m of dive, entities.js: deeper than this, no boat is offered)
// Untying a moored boat, playing together: whoever runs the world says who got it (boatsLost, live.js 'boatno'), so two
// never row the same boat. ?boatlock=0: as before. LOST_WAIT: s after untying in which a «no» still counts
export const BOATS_ON = !apagada('boatlock');
const LOST_WAIT = 10;
// Pure: the moored boats a guest's changes of a chunk (ops) untie that are not there to untie in d, that chunk as whoever
// runs the world has it: another took them first, or the guest may not touch that chunk (edit false). Their ids
export function boatsLost(d, ops, edit = true) {
  const out = [], have = d?.boats || {};
  for (const [f, c, v] of Array.isArray(ops) ? ops : []) if (f === 'boats' && typeof c === 'string' && v === undefined && (!edit || !have[c])) out.push(c);
  return out;
}

export class Crew {
  constructor(game) { this.game = game; this.mate = null; this.took = null; }
  get p() { return this.game.player; }
  reset() { if (this.p) this.p.aboard = null; this.mate = null; }
  // El jugador que lleva la barca, por su id (null si ya no está en el mundo)
  driver(id) {
    const g = this.game;
    if (id === Profile.id) return g.player;
    for (const peer of g.live.others) if (peer.id === id && peer.sc === 'world' && peer.entity) return peer.entity;
    return null;
  }
  // Hacia dónde apunta la barca que se ve (gira poco a poco: se usa ese giro, y así el pasajero va siempre en su banco)
  turn(d) {
    const m = this.game.view3d?.actors.models.get(d);
    return m?.person ? m.person.root.rotation.y : d.remote ? d.yaw ?? 0 : Math.atan2(d.face.x, d.face.y);
  }
  seat(e, d) {
    const a = this.turn(d), sx = Math.sin(a), sy = Math.cos(a);
    e.x = nearX(d.x, e.x) - sx * BEHIND; e.y = d.y - sy * BEHIND;
    if (e.remote) { e.yaw = a; e.to = [e.x, e.y, 0]; }
    else { e.faceTo(sx, sy); e.face = { x: sx, y: sy }; }
  }
  update() {
    const g = this.game, p = this.p;
    if (!p || !g.live.joined) { if (p?.aboard) this.leave(); return; }
    let mate = null;
    for (const peer of g.live.others) {
      const e = peer.entity;
      if (!e?.aboard) continue;
      const d = this.driver(e.aboard);
      if (e.aboard === Profile.id && d?.boat) mate = peer.name;   // (beside you on a cart's bench: cart.js says so)
      if (d?.boat) { this.seat(e, d); e.cartSeat = false; }
      else if (d?.driving && g.cart?.seat(e, d)) { /* on the bench of a cart: cart.js */ }
    }
    if (mate !== this.mate) { if (mate) { hud.toast(`${mate} se sube a tu barca`); Audio.door(); } this.mate = mate; }
    if (!p.aboard) { p.cartSeat = false; return; }
    const d = this.driver(p.aboard);
    if (d?.boat) { this.seat(p, d); p.cartSeat = false; }
    else if (d?.driving && g.cart?.seat(p, d)) { /* beside the driver of a cart (Plan R4-5): the cart takes you */ }
    else this.leave(d);
  }
  // Un sitio en tierra, cerca de la barca (o null)
  land(cx = this.p.x, cy = this.p.y) {
    const w = this.game.world;
    for (const r of [1, 1.5, 2, 2.5, 3, 3.5]) for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, x = cx + Math.sin(a) * r, y = cy + Math.cos(a) * r;
      if (w.boatWater(x, y) || w.blocked(x, y)) continue;
      if (w.collidersNear(x, y).some(c => c.r !== undefined && Math.hypot(c.x - x, c.y - y) < c.r + 0.3)) continue;
      return [x, y];
    }
    return null;
  }
  // Bajar: a tierra si la hay cerca (d: el que remaba, si ha bajado: a su lado). Si no, la barca se queda para ti
  leave(d) {
    const g = this.game, p = this.p, spot = (d && this.land(nearX(d.x, p.x), d.y)) || this.land();
    p.aboard = null;
    // (from a cart's bench: down to the ground beside it, never into a boat, even fording a river)
    if (p.cartSeat) { p.cartSeat = false; if (spot) [p.x, p.y] = spot; Audio.door(); return; }
    // (quien remaba ha bajado a tierra y tú también: la barca se queda amarrada donde ibas; él no la amarró, yendo tú)
    // (which boat it was and its fuel, the driver's: boats.js, told in their state, live.js bk bf)
    if (spot && d && !d.boat && g.world.boatWater(p.x, p.y)) g.world.moorBoat(p.x, p.y, this.turn(d), undefined, undefined, d.boatKind, d.boatFuel ?? p.boatFuel);
    if (spot) [p.x, p.y] = spot;
    else if (g.world.boatWater(p.x, p.y)) { p.boat = true; p.boatKind = boatKind(d?.boatKind); p.boatFuel = d?.boatFuel ?? 0; hud.toast('Ahora remas tú'); }
    Audio.door();
  }
  // ---------- tu barca ----------
  hasMate() { const g = this.game; return g.live.joined && g.live.others.some(q => q.entity?.aboard === Profile.id); }
  // Remando: E baja a tierra (delante, o lo más cerca que haya) y deja la barca amarrada
  ownAction() {
    const p = this.p, w = this.game.world, ax = p.x + p.face.x * 1.1, ay = p.y + p.face.y * 1.1;
    const free = (x, y) => !w.boatWater(x, y) && !w.blocked(x, y) && !w.collidersNear(x, y).some(c => c.r !== undefined && Math.hypot(c.x - x, c.y - y) < c.r + 0.3);
    const spot = free(ax, ay) ? [ax, ay] : this.land();
    if (!spot) { const alt = this.game.boats?.refuelAlt(); return this.hasMate() ? { text: 'En la barca', run: () => hud.toast('Acércate a la orilla para bajar'), ...(alt ? { alt } : {}) } : { text: 'Tirarse al agua', run: () => this.dive(), ...(alt ? { alt } : {}) }; }
    const alt = this.game.boats?.refuelAlt();   // (a can of diesel into a motorboat's tank: boats.js)
    return { text: 'Bajar a tierra', run: () => this.disembark(spot), ride: true, ...(alt ? { alt } : {}) };
  }
  // Lejos de tierra: al agua, por la borda (a un lado), y la barca se queda amarrada donde está (se vuelve a ella nadando)
  // (rowing with a big thing in the bow: it stays in the moored boat, with its mark, d.boatLoad: carry.js toBoat)
  dive() {
    const g = this.game, p = this.p, yaw = this.turn(p), sx = Math.cos(yaw), sy = -Math.sin(yaw);
    if (p.aboard) p.aboard = null;
    else {
      const n = g.carry?.held ? randomId() : undefined, id = g.world.moorBoat(p.x, p.y, yaw, n, undefined, p.boatKind, p.boatFuel);
      p.boat = false;
      if (n) g.carry.toBoat(id, n, p.x, p.y);
      g.carry?.syncArms();
    }
    p.x += sx * 1.6; p.y += sy * 1.6; p.vx = p.vy = 0;   // (más allá de los remos)
    // (cae desde la borda: los pies, algo por encima del agua, y la altura va sobre el fondo; ver entities.js, inWater)
    p.depth = g.world.waterDepth(p.x, p.y); p.z = g.world.wetDepth(p.x, p.y) + 0.3; p.vz = 0.5;
    g.onSave?.();
  }
  disembark(spot) {
    const g = this.game, p = this.p, at = [p.x, p.y], yaw = this.turn(p);
    p.boat = false; [p.x, p.y] = spot; p.vx = p.vy = 0;
    if (!this.hasMate()) g.world.moorBoat(at[0], at[1], yaw, undefined, undefined, p.boatKind, p.boatFuel);   // (con pasajero, se la queda él: ver leave)
    g.carry?.syncArms();   // (a big thing in the bow: back to the arms)
    Audio.door();
    g.onSave?.();
  }
  // (with a big thing in the arms, yes: it goes in the bow; pushing the wheelbarrow, no. A boat with someone else's big thing
  // in it is boarded only by them or their partner: carry.js boatGuard, fromBoat)
  embark(b) {
    const g = this.game, p = this.p;
    if (g.carry?.refuse('boat') || g.carry?.boatGuard(b)) return;
    const load = g.carry?.loadOf(b), at = [p.x, p.y];
    if (!g.world.unmoorBoat(b)) return;   // (se la ha llevado otro)
    this.untied(b, 'row', at);
    Object.assign(p, { boat: true, boatKind: boatKind(b.kind), boatFuel: b.fuel || 0, x: b.x, y: b.y, vx: 0, vy: 0, z: 0, vz: 0, crouch: false, wading: false });
    if (load) g.carry.fromBoat(b, false, load);
    g.carry?.syncArms();
    Audio.door();
    g.onSave?.();
  }
  dismantle(b) {
    const g = this.game;
    if (g.carry?.boatGuard(b)) return;
    const load = g.carry?.loadOf(b);
    if (!g.world.unmoorBoat(b)) return;
    this.untied(b, 'parts');
    if (load) g.carry.fromBoat(b, true, load);   // (its big thing, on the shore: never lost)
    for (const [m, n] of BUILDABLE[boatItem(b.kind)]?.cost || BUILDABLE.barca?.cost || []) { const left = g.inv.add(m, n); if (left) g.gather.throwOut(m, left); }
    Audio.pickup();
    g.onSave?.();
  }
  // (a guest) A moored boat untied here, to row it or take it apart: remembered a moment, in case whoever runs the world says
  // another took it first (lost)
  untied(b, kind, at = null) { const L = this.game.live; this.took = BOATS_ON && L?.guest && L.joined ? { id: b.id, kind, at, t: this.game.time, bk: b.kind } : null; }
  // (a guest) Whoever runs the world says these boats were not there to untie (live.js 'boatno'): rowing one, back to where
  // you stood; taken apart, its materials go back (what is left of them)
  lost(ids) {
    const g = this.game, p = this.p, T = this.took;
    if (!T || !Array.isArray(ids) || !ids.includes(T.id) || !(g.time - T.t <= LOST_WAIT)) return false;
    this.took = null;
    if (T.kind === 'row' && p?.boat && !p.aboard) { p.boat = false; if (T.at) [p.x, p.y] = T.at; p.vx = p.vy = 0; g.carry?.syncArms(); }
    else if (T.kind === 'parts') for (const [m, n] of BUILDABLE[boatItem(T.bk)]?.cost || BUILDABLE.barca?.cost || []) g.inv.remove(m, Math.min(n, g.inv.count(m)));
    else return false;
    hud.toast(t('boat.taken_first'), 'warn'); Audio.error?.();
    return true;
  }
  mooredAction(b) { const C = this.game.carry, k = boatKind(b.kind); return { text: C?.dropFirst('boat') || C?.boatGuardText(b) || (k ? t(`boat.board.${k}`) : 'Subir a la barca'), run: () => this.embark(b), ride: true, alt: { text: k ? t(`boat.dismantle.${k}`) : 'Desmontar la barca', hold: HOLD_X, run: () => this.dismantle(b) } }; }
  // Dying while rowing (combat.js, before keepInventory is looked at): the boat stays moored where you are (it used to be
  // lost). Without keep, a big thing stays in it (not into the water); with keep, it stays in your arms
  onDeath(keep) {
    const g = this.game, p = this.p;
    if (!p?.boat || p.aboard || g.scene !== g.world) return;
    if (this.hasMate()) { p.boat = false; return; }   // (the passenger gets it: see leave)
    const n = !keep && g.carry?.held ? randomId() : undefined, id = g.world.moorBoat(p.x, p.y, this.turn(p), n, undefined, p.boatKind, p.boatFuel);
    p.boat = false;
    if (n) g.carry.toBoat(id, n, p.x, p.y, true);
    g.carry?.syncArms();
  }
  // (diving, no: a boat is boarded from the surface, not from 3 m under it; entities.js dive)
  canRow(p, scene) { return scene === this.game.world && !p.boat && !p.mount && !p.aboard && !p.inside && !((p.dive || 0) >= DEEP_BOARD); }
  // Lo que hace E en la barca de otro
  action() {
    const d = this.driver(this.p.aboard), name = d?.name || 'otro';
    if (this.p.cartSeat) return { text: t('cart.get_down'), run: () => this.leave(), ride: true };   // (beside a cart's driver)
    if (this.land()) return { text: 'Bajar a tierra', run: () => this.leave(), ride: true };
    return { text: `En la barca de ${name}`, run: () => hud.toast('Acercaos a la orilla para bajar'), alt: { text: 'Tirarse al agua', run: () => this.dive() } };
  }
  // Cerca de la barca de otro: subirse, si no va ya alguien
  canBoard(p, scene) { const g = this.game; return scene === g.world && g.live.joined && !p.boat && !p.mount && !p.aboard && !p.inside && !((p.dive || 0) >= DEEP_BOARD); }
  actionOn(peer) {
    if (this.game.live.others.some(q => q.entity?.aboard === peer.id)) return { text: `La barca de ${peer.name} ya va llena`, run: () => hud.toast('En la barca caben dos', 'warn') };
    return { text: this.game.carry?.dropFirst() || `Subir a la barca de ${peer.name}`, run: () => this.board(peer), ride: true };
  }
  interact(p, scene) {
    if (this.canRow(p, scene)) { const b = this.game.world.boatsNear(p.x, p.y, REACH)[0]; if (b) return this.mooredAction(b); }
    if (!this.canBoard(p, scene)) return null;
    for (const peer of this.game.live.others) {
      const e = peer.entity;
      if (e?.boat && peer.sc === 'world' && Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y) <= REACH) return this.actionOn(peer);
    }
    return null;
  }
  // (a boat on a dell's still pond, dells.js: its box from the pond's own level, not from the bed under it)
  onPond(b, B) { const lv = this.game.world.stillLv?.(b.x, b.y); return Number.isFinite(lv) ? { ...B, y0: lv - 0.3, y1: lv + 0.9, abs: true } : B; }
  aimables(p, scene, box) {
    const moored = this.canRow(p, scene) ? this.game.world.boatsNear(p.x, p.y, 5).map(b => ({ kind: 'sys', e: b, boat: b.key, exact: true, box: this.onPond(b, box(nearX(b.x, p.x), b.y, 0.9, 0.9, -0.3, 0.9)), act: () => this.mooredAction(b) })) : [];
    if (!this.canBoard(p, scene)) return moored.length ? moored : null;
    return moored.concat(this.game.live.others.filter(q => q.entity?.boat && q.sc === 'world').map(peer => ({ kind: 'sys', e: peer.entity, box: this.onPond(peer.entity, box(peer.entity.x, peer.entity.y, 0.9, 0.9, 0, 1.6)), act: () => this.actionOn(peer) })));
  }
  board(peer) {
    if (this.game.carry?.refuse()) return;
    const p = this.p;
    Object.assign(p, { aboard: peer.id, vx: 0, vy: 0, z: 0, vz: 0, crouch: false, wading: false });
    Audio.door();
  }
}
