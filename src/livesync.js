// Jugar juntos en directo: el mundo compartido. Lo lleva el juego del anfitrión (el primero que entra). Al
// entrar, los demás reciben sus trozos con todos sus cambios y lo que es de todos (la hora y el calendario, la
// casa, dónde está cada edificio del pueblo, los encargos y los animales). Lo de cada uno (su personaje, lo que lleva, su dinero, sus habilidades,
// la amistad con los vecinos, lo que ha descubierto…) sigue siendo suyo y se guarda en su partida.
//
// Mientras se juega, cada cambio en un trozo del mundo (talar, picar, construir, el huerto, las puertas, los
// cofres…) se manda como la diferencia entre cómo estaba la última vez que se mandó y cómo está, casilla a
// casilla. Los invitados se lo mandan al anfitrión, que lo aplica y se lo reparte a todos (también a quien lo
// hizo): así, si dos tocan lo mismo a la vez, todos acaban con lo que dice el anfitrión. Lo que pasa solo (la
// hora, que crezcan los cultivos, que los animales den su producto y por dónde pasean) lo lleva el anfitrión.

import { setFamilyHouse } from './world/village.js';

// Lo de la partida que es del mundo (y no de cada jugador)
// (dayBase, timeShift y seenDay: el calendario del mundo y el último día que amaneció en él)
// (rules, worldSpawn, weatherLock y difficulty: las reglas del mundo, dónde aparecen los nuevos, el tiempo que ha
// puesto un op y la dificultad)
// (groundDrops: what lies on the world's ground, saved with it and given to whoever comes in; it has no blob: the drops go by
// 'drop' and 'take', live.js. See groundsave.js)
export const SHARED = ['clock', 'house', 'projects', 'boardDone', 'animals', 'farm', 'family', 'dayBase', 'timeShift', 'seenDay', 'wear', 'rules', 'worldSpawn', 'weatherLock', 'difficulty', 'maps', 'defaultGamemode', 'frozenHour', 'places1', 'law', 'missions', 'village', 'deaths', 'npcBones', 'groundDrops', 'lots', 'glut', 'relief', 'tenants', 'oldLand'];

// Lo del mundo guardado que este juego no conoce: de una versión más nueva (una clave que se añadió después). Quien lleva
// el mundo lo vuelve a guardar tal cual (ver worldOf en live.js), para no perderlo. RETIRED: lo que se quitó del juego
// (el museo), que no se arrastra
const RETIRED_SHARED = new Set(['museum']);
export const unknownShared = shared => Object.fromEntries(Object.entries(shared || {}).filter(([k]) => !SHARED.includes(k) && !RETIRED_SHARED.has(k)));

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
export const copy = v => (v === undefined ? v : structuredClone(v));

// Lo que ha cambiado en un trozo: una lista de [capa] (quitarla), [capa, null, valor] (ponerla entera),
// [capa, casilla] (quitar lo de esa casilla) y [capa, casilla, valor]. Las capas son lo talado, lo labrado,
// lo construido, los cultivos, los cofres… (v, el contador de cambios de cada ordenador, no cuenta).
export function diffChunk(prev = {}, cur = {}) {
  const ops = [];
  for (const f of new Set([...Object.keys(prev), ...Object.keys(cur)])) {
    if (f === 'v') continue;
    const a = prev[f], b = cur[f];
    if (isMap(a) && isMap(b)) {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!(k in b)) ops.push([f, k]);
        else if (!(k in a) || !same(a[k], b[k])) ops.push([f, k, b[k]]);
      }
    } else if (a === undefined && isMap(b) && Object.keys(b).length) {
      // (un mapa nuevo va casilla a casilla: entero pisaría lo que otro haya hecho a la vez en él)
      for (const k of Object.keys(b)) ops.push([f, k, b[k]]);
    } else if (!same(a, b)) ops.push(b === undefined ? [f] : [f, null, b]);
  }
  return ops;
}
export function applyOps(d, ops) {
  for (const [f, k, v] of ops) {
    if (k === undefined) delete d[f];
    else if (k === null) d[f] = copy(v);
    else if (v === undefined) { if (isMap(d[f])) delete d[f][k]; }
    else { if (!isMap(d[f])) d[f] = {}; d[f][k] = copy(v); }
  }
}

// Lo de todos que no va en los trozos del mundo: cómo leerlo (sin lo que cambia a cada momento, como por
// dónde va cada animal) y cómo ponerlo. NORMA: uno nuevo se llama igual que su clave de SHARED, y su valor es el que se
// guarda en ella: así un juego más viejo que lo lleva, que no lo conoce, lo guarda tal cual (unknownBlob en live.js)
export const BLOBS = {
  house: {
    get: g => g.house,
    set: (g, v) => {   // (si ahora es la casa familiar, el jardín cambia: el pueblo se rehace)
      const was = !!g.house.family;
      Object.assign(g.house, v);
      if (!!v.family !== was) { setFamilyHouse(v.family); g.world.rebuildVillage(); }
    },
  },
  family: { get: g => g.family.v, set: (g, v) => g.family.share(v) },
  board: { get: g => ({ done: g.board.done }), set: (g, v) => g.board.share(v) },
  animals: { get: g => [...g.ranch.animals.map(a => { const { x, y, ...s } = a.toSave(); return s; }), ...g.ranch.unknown], set: (g, v) => g.ranch.share(v) },   // (unknown: los de una versión más nueva, tal cual)
  farm: { get: g => g.ranch.farm, set: (g, v) => g.ranch.shareFarm(v) },
  rules: { get: g => g.rules, set: (g, v) => { g.rules = { ...g.rules, ...v }; } },
  worldSpawn: { get: g => g.worldSpawn, set: (g, v) => { g.worldSpawn = v; } },
  weatherLock: { get: g => g.weatherLock, set: (g, v) => { g.weatherLock = v; } },
  difficulty: { get: g => g.difficulty, set: (g, v) => { g.difficulty = v; } },
  // (the places an old world keeps, explore.js: only whoever runs the world writes it, a guest's is never taken)
  places1: { get: g => g.places.places1, set: (g, v) => { if (g.live.role !== 'host') g.places.share(v); } },
  // (where the village's sited buildings stand, villagesites.js: only whoever runs the world chooses it, a guest's is never taken)
  village: { get: g => g.villageSites.v, set: (g, v) => { if (g.live.role !== 'host') g.villageSites.share(v); } },
  // (the plots for sale, lots.js: only whoever runs the world chooses them, a guest's is never taken. Whose each one is goes in
  // its sign's chunk, d.lot)
  lots: { get: g => g.lots?.rec ?? null, set: (g, v) => { if (g.live.role !== 'host') g.lots?.share(v); } },
  // (past which radii the dells, their ponds and the mesas begin, dells.js: only whoever runs the world works them out, a guest's are
  // never taken. The cells themselves come out the same in every game, from the seed, the roads and the places)
  relief: { get: g => g.dells?.rel ?? null, set: (g, v) => { if (g.live.role !== 'host') g.dells?.share(v); } },
  // (the clock of the wear of what is built, wear.js: only whoever runs the world writes it)
  wear: { get: g => ({ d: g.wear.v.d }), set: (g, v) => { if (g.live.role !== 'host') g.wear.share(v); } },
  // (who owes what to the law, law.js: only whoever runs the world writes it; as a list of elements, below)
  law: { get: g => g.law.v, set: (g, v) => { if (g.live.role !== 'host') g.law.share(v); } },
  // (who is dead of somebody's fists and until which day, deaths.js: only whoever runs the world writes it; a guest asks, 'dead')
  deaths: { get: g => g.deaths.v, set: (g, v) => { if (g.live.role !== 'host') g.deaths.share(v); } },
  // (the neighbours' broken limbs while they mend, brawl.js: only whoever runs the world writes it; the others say theirs, 'bw' lb)
  npcBones: { get: g => g.brawl.bones(), set: (g, v) => { if (g.live.role !== 'host') g.brawl.shareBones(v); } },
  // (the tenants living in the houses each player lets, rentout.js: only whoever runs the world writes it; a guest tells theirs, 'let')
  tenants: { get: g => g.rentout?.v ?? {}, set: (g, v) => { if (g.live.role !== 'host') g.rentout?.share(v); } },
  // (the jobs, missions.js: only whoever runs the world writes them; here whole, for a game from before)
  missions: { get: g => (g.missions ? [...g.missions.list.values()] : []), set: (g, v) => { if (g.live.role !== 'host') g.missions?.share(v); } },
  // (what each shop has bought of each thing lately, glut.js: whole only for a game from before; else element by element, below)
  glut: { get: g => g.glut?.v ?? {}, set: (g, v) => { if (g.live.role !== 'host') g.glut?.share(v); } },
  maps: { get: g => g.maps.data, set: (g, v) => { g.maps.data = v || {}; } },   // (lo dibujado en los mapas)
  defaultGamemode: { get: g => g.defaultGamemode, set: (g, v) => { g.defaultGamemode = v; } },
};

// ---------- lo de todos, elemento a elemento ----------
// Los animales, la familia y la granja (el heno del silo y el correo del palomar) no van enteros: enteros, lo de uno
// borraba lo del otro (un ternero que nacía en el juego de quien lleva el mundo justo cuando el otro mandaba su lista,
// sin él, desaparecía). Cada uno es una lista de elementos con un id que no cambia (cada animal, cada hijo, cada envío
// del palomar; lo que no es de ninguno, en '@') y se manda solo lo que ha cambiado de cada elemento, campo a campo:
//   ['put', id, todo]          uno nuevo
//   ['set', id, campo, valor]  ['del', id, campo]  (un campo que ya no está)
//   ['add', id, campo, n]      lo que se suma (el heno, el cariño): si dos cogen heno a la vez, cuentan los dos
//   ['drop', id]               ya no está (y no vuelve: un cambio que llegue tarde no lo resucita)
// Como con las casillas de los trozos, los invitados se lo mandan a quien lleva el mundo, que lo aplica en el orden en
// que llega y se lo reparte a todos (también a quien lo hizo): gana lo que dice él. Para que algo que acabas de hacer no
// se deshaga un momento con lo que él mandó antes de recibirlo, cada envío del invitado lleva un número (seq) y quien
// lleva el mundo dice hasta cuál ha aplicado de cada uno (ack): lo suyo que aún no lo incluye no pisa tus campos.
// Los juegos de antes (sin perItem en el saludo) siguen con las listas enteras de BLOBS: ver syncMode en live.js.
// Por si algo se ha perdido por el camino (quien lo llevaba se fue sin aplicarlo o sin repartirlo), quien lleva el mundo
// manda de vez en cuando (y al empezar a llevarlo) la foto entera ('el' con full): quien la recibe pone lo que le falta,
// quita lo que sobra (salvo lo suyo aún sin aplicar allí) y queda igual. Y el invitado, si lo pasa a llevar otro, le
// vuelve a mandar lo suyo que el de antes no llegó a aplicar (unsend).
// counters: los campos que se suman, y entre qué valores quedan. guestDrops: si un invitado puede quitar elementos (los
// animales y los hijos solo los quita quien lleva el mundo: si a un invitado le falta uno, se le devuelve). whole: los
// elementos de la lista entera de BLOBS (la de los juegos de antes), para partir de lo último que se mandó entero.
// Los ids no se repiten: uno quitado no vuelve (por eso cada embarazo tiene el suyo: ver Family.netItems)
export const COLLECTIONS = {
  // (bx: a horse's progress to its next heart, Plan F §3.1: added like love, so two partners brushing at once both count;
  // whoever decides the world turns it into hearts)
  animals: { items: g => g.ranch.netItems(), whole: (g, v) => new Map((Array.isArray(v) ? v : []).filter(s => typeof s?.id === 'string').map(s => [s.id, s])), apply: (g, ops) => g.ranch.netApply(ops), counters: { love: [0, 10], bx: [0, 299] }, guestDrops: false,
    // guard(g, id, field, value, peerId, el) → may this guest's change of one field stand? el: the element as the guest's
    // batch leaves it so far. Plan F §3.2: the horses' rider, bagsBy, bags, bond and whistle fields (saddlebags.js
    // horseGuard); every other field and animal passes
    // (and a job's animal, missions/drive.js: nobody makes it theirs but by the job)
    guard: (g, id, f, v, pid, el) => (el?.drove && (f === 'drove' || f === 'owner' || f === 'home' || f === 'at' || f === 'ready' || f === 'expecting') ? false : g.saddlebags?.guard ? g.saddlebags.guard(id, f, v, pid, el) : true) },
  family: { items: g => g.family.netItems(), whole: (g, v) => g.family.netItems(v || {}), apply: (g, ops) => g.family.netApply(ops), guestDrops: false },
  // (hostOnly: a guest's change of it is never taken, whatever it is; it goes back as it is here)
  law: { items: g => g.law.netItems(), whole: (g, v) => new Map(Object.entries(isMap(v) ? v : {})), apply: (g, ops) => g.law.netApply(ops), guestDrops: false, hostOnly: true },
  // (guestWrites: false: a guest never writes it, whatever they send goes back as it is here; they ask with claims.js)
  missions: { items: g => (g.missions ? g.missions.netItems() : new Map()), whole: (g, v) => new Map((Array.isArray(v) ? v : []).filter(j => typeof j?.id === 'string').map(({ id, ...o }) => [id, o])), apply: (g, ops) => g.missions?.netApply(ops), guestDrops: false, guestWrites: false },
  // (what each shop has bought lately, glut.js: each player writes only their own keys, so nothing is summed; only whoever runs
  // the world drops the old days. guardNew: a guest's new key is checked as well, not only its changes)
  glut: { items: g => g.glut?.netItems() ?? new Map(), whole: (g, v) => g.glut?.wholeItems(v) ?? new Map(), apply: (g, ops) => g.glut?.netApply(ops), guestDrops: false, guardNew: true, guard: (g, id, f, v, pid, el) => !!g.glut?.guestMay(id, f, v, pid, el) },
  farm: { items: g => g.ranch.farmItems(), whole: (g, v) => g.ranch.farmItems(v || {}), apply: (g, ops) => g.ranch.farmApply(ops), counters: { hay: [0, Infinity] }, guestDrops: true },
};
const OPS = new Set(['put', 'set', 'del', 'add', 'drop']);
const BAD_FIELDS = new Set(['__proto__', 'constructor', 'prototype']);
const valid = op => Array.isArray(op) && OPS.has(op[0]) && typeof op[1] === 'string' && op[1].length <= 400 && !BAD_FIELDS.has(op[1])
  && (op[0] === 'drop' || (op[0] === 'put' ? isMap(op[2]) : typeof op[2] === 'string' && !BAD_FIELDS.has(op[2]) && (op[0] !== 'add' || Number.isFinite(op[3]))));
const slot = (id, f) => `${id}\u0000${f}`;
// (en inflight, además de los campos: que el elemento es nuevo, PUT, o que lo has quitado, DROP)
const PUT = '\u0001put', DROP = '\u0001drop';

// Una colección como se repartió la última vez (base: id → su JSON), lo que se ha quitado (gone) y, en el invitado, lo
// suyo que ha mandado y aún no ha visto aplicado por quien lleva el mundo (inflight: id + campo → el seq con que se mandó)
export class ItemSync {
  constructor(name) {
    this.name = name; this.def = COLLECTIONS[name];
    this.base = new Map(); this.gone = new Set(); this.inflight = new Map(); this.redrop = new Set();
    this.resend = new Map();   // (whoever runs the world) id → fields its guard refused: the next diff sends them to all, as they are
  }
  // Desde lo que hay ahora, sin mandar nada (al entrar en el mundo), o desde la lista entera que se acaba de mandar o de
  // recibir (whole: jugando con un juego de antes; al volver a esto, lo cambiado desde entonces sí se manda)
  reset(g, whole) {
    this.base.clear(); this.inflight.clear(); this.redrop.clear(); this.resend.clear();
    for (const [id, o] of whole === undefined ? this.def.items(g) : this.def.whole(g, whole)) this.base.set(id, JSON.stringify(o));
  }
  // (invitado) Lo has mandado a quien llevaba el mundo y no sabes si lo aplicó (se ha ido, o lo lleva otro): vuelve a quedar
  // por mandar. Los campos van con lo que valen (no lo sumado: quien lo lleva ahora puede que ya lo tenga), lo nuevo
  // otra vez entero y lo quitado otra vez quitado
  unsend() {
    for (const k of this.inflight.keys()) {
      const [id, f] = k.split('\u0000'), was = this.base.get(id);
      if (f === DROP) this.redrop.add(id);
      else if (f === PUT) this.base.delete(id);
      else if (was !== undefined) { const o = JSON.parse(was); delete o[f]; this.base.set(id, JSON.stringify(o)); }
    }
    this.inflight.clear();
  }
  // (invitado) Si es tuyo y aún no lo han aplicado allí: lo nuevo, lo quitado o alguno de sus campos
  mine(id) { for (const k of this.inflight.keys()) if (k.startsWith(`${id}\u0000`)) return true; return false; }
  // (a guest) That one field of it is sent and not yet applied by whoever runs the world (saddlebags.js: the lock's answer)
  pending(id, f) { return this.inflight.has(slot(id, f)); }
  // (a guest) That field went out as v, or came from whoever runs the world as v: what was last shared has it
  synced(id, f, v) {
    const was = this.base.get(id);
    if (was === undefined) return false;
    try { return JSON.stringify(JSON.parse(was)[f]) === JSON.stringify(v); } catch { return false; }
  }
  // (quien lleva el mundo) La foto entera: lo cambiado queda como repartido (y lo quitado, en gone) y va todo como put
  full(g) {
    this.diff(g);
    return [...this.def.items(g)].map(([id, o]) => ['put', id, o]);
  }
  // Lo que ha cambiado desde la última vez, y queda como repartido. seq: el número del envío, si eres invitado (tus
  // contadores van como lo que has sumado; los de quien lleva el mundo, con lo que valen)
  diff(g, seq = null) {
    const ops = [], seen = new Set(), counters = this.def.counters || {};
    for (const [id, o] of this.def.items(g)) {
      seen.add(id);
      const s = JSON.stringify(o), was = this.base.get(id), fx = this.resend.size ? this.resend.get(id) : undefined;
      if (was === s && !fx) continue;
      this.base.set(id, s);
      if (was === undefined) {
        const all = JSON.parse(s); ops.push(['put', id, all]); this.gone.delete(id);
        if (seq !== null) { this.inflight.set(slot(id, PUT), seq); for (const f in all) this.inflight.set(slot(id, f), seq); }
        continue;
      }
      const a = JSON.parse(was), b = JSON.parse(s);
      // (a refused field goes again as it is, also when it did not change here: the guest that was refused may hold
      // something this game never shared, see apply)
      for (const f of new Set([...Object.keys(a), ...Object.keys(b), ...(fx || [])])) {
        if (!(f in b)) { if (f in a || fx?.has(f)) ops.push(['del', id, f]); else continue; }
        else if (!(f in a) || fx?.has(f) || JSON.stringify(a[f]) !== JSON.stringify(b[f])) ops.push(seq !== null && counters[f] && typeof a[f] === 'number' && typeof b[f] === 'number' && !fx?.has(f) ? ['add', id, f, b[f] - a[f]] : ['set', id, f, b[f]]);
        else continue;
        if (seq !== null) this.inflight.set(slot(id, f), seq);
      }
    }
    for (const id of [...this.base.keys()]) if (!seen.has(id)) {
      this.base.delete(id); this.gone.add(id); ops.push(['drop', id]);
      if (seq !== null) { for (const k of [...this.inflight.keys()]) if (k.startsWith(`${id}\u0000`)) this.inflight.delete(k); this.inflight.set(slot(id, DROP), seq); }
    }
    for (const id of this.redrop) if (!seen.has(id) && !ops.some(op => op[1] === id)) { ops.push(['drop', id]); if (seq !== null) this.inflight.set(slot(id, DROP), seq); }
    this.redrop.clear(); this.resend.clear();
    return ops;
  }
  // Llegan cambios. fromHost: de quien lleva el mundo (ack: hasta qué envío tuyo ha aplicado; full: es la foto entera);
  // si no, de un invitado y los aplicas tú, que lo llevas: devuelve lo que no se deja, para devolvérselo como está aquí.
  // trusted: de quien lo llevaba hasta que te lo pasó (el mundo del servidor, mientras se lo pasa): puede quitar
  // peer: the guest who sent them ({ id, old }). With it, the collection's guard is asked for every field change (set, del,
  // add, and each field a put changes on one that is already here); a refused one goes back as it is here. Without a peer
  // (a caller from before) or with an old one, nothing is asked, as before
  apply(g, ops, fromHost, ack = null, { full = false, trusted = false, peer = null } = {}) {
    const cur = this.def.items(g), out = [], back = [], counters = this.def.counters || {}, sums = new Map();
    const guard = !fromHost && !trusted && this.def.guard && typeof peer?.id === 'string' && peer.id && !peer.old ? this.def.guard : null;
    const staged = guard ? new Map() : null;   // (id → the element as this batch leaves it so far: what the guard reads)
    const view = id => { let o = staged.get(id); if (!o) staged.set(id, (o = { ...cur.get(id) })); return o; };
    // May this field change stand? If not, it goes back to the guest as it is here (as this batch leaves it)
    const allow = (id, f, v) => {
      if (!guard) return true;
      const el = view(id);
      let yes = true;
      try { yes = guard(g, id, f, v, peer.id, el) !== false; } catch (e) { console.warn('guard', this.name, f, e); }   // (a broken rule must not stop the world: as before)
      if (yes) { if (v === undefined) delete el[f]; else el[f] = v; }
      else {
        back.push(f in el ? ['set', id, f, copy(el[f])] : ['del', id, f]);
        // (what is sent back may be newer than what this game last shared, a lock taken here a moment ago: the next diff
        // sends that field to everybody again, so nobody keeps a value that is no longer here)
        let fs = this.resend.get(id); if (!fs) this.resend.set(id, (fs = new Set())); fs.add(f);
      }
      return yes;
    };
    if (fromHost) for (const [k, seq] of this.inflight) if (ack !== null && seq <= ack) this.inflight.delete(k);
    const held = (id, f) => fromHost && this.inflight.has(slot(id, f));   // (tuyo y aún sin aplicar allí: se queda lo tuyo)
    for (const op of ops) {
      if (!valid(op)) continue;
      const [kind, id, f, v] = op, have = cur.get(id);
      if (!fromHost && !trusted && (this.def.hostOnly || this.def.guestWrites === false)) { back.push(have ? ['put', id, copy(have)] : ['drop', id]); continue; }
      if (kind === 'drop') {
        if (!fromHost && !trusted && !this.def.guestDrops) { if (have) back.push(['put', id, JSON.parse(JSON.stringify(have))]); continue; }   // (que lo vuelva a tener)
        this.gone.add(id);
        if (fromHost) for (const k of this.inflight.keys()) if (k.startsWith(`${id}\u0000`)) this.inflight.delete(k);
        if (have) { out.push(op); cur.delete(id); }
        continue;
      }
      if (kind === 'put') {
        if (!fromHost && this.gone.has(id)) { back.push(['drop', id]); continue; }   // (ya no está: no se resucita)
        // (guardNew: a new element is asked of the guard too, field null: glut.js, a guest writes only keys of its own)
        if (!have && guard && this.def.guardNew) { let yes = true; try { yes = guard(g, id, null, f, peer.id, null) !== false; } catch (e) { console.warn('guard', this.name, e); } if (!yes) { back.push(['drop', id]); continue; } }
        if (!have) { if (held(id, DROP)) continue; out.push(['put', id, f]); cur.set(id, f); if (fromHost) this.gone.delete(id); continue; }   // (lo acabas de quitar tú: no vuelve)
        // (uno que ya está: campo a campo, como si fueran set y del; the guard sees each of them, so a put does not get past it)
        for (const k of new Set([...Object.keys(have), ...Object.keys(f)])) {
          if (held(id, k) || BAD_FIELDS.has(k)) continue;
          if (!(k in f)) { if (allow(id, k, undefined)) out.push(['del', id, k]); }
          else if (JSON.stringify(have[k]) !== JSON.stringify(f[k]) && allow(id, k, f[k])) out.push(['set', id, k, f[k]]);
        }
        continue;
      }
      if (!have) { if (!fromHost) back.push(['drop', id]); continue; }   // (de uno que ya no está)
      if (held(id, f)) continue;
      if (kind === 'add') {
        const range = counters[f] || [-Infinity, Infinity], k = slot(id, f), now = sums.has(k) ? sums.get(k) : Number(have[f]) || 0;
        const n = Math.min(range[1], Math.max(range[0], now + v));
        if (!allow(id, f, n)) continue;
        sums.set(k, n); out.push(['set', id, f, n]);
      } else if (allow(id, f, kind === 'set' ? v : undefined)) out.push(kind === 'set' ? ['set', id, f, v] : ['del', id, f]);
    }
    // (la foto entera: lo que aquí sobra se quita, salvo lo tuyo que allí aún no han aplicado)
    if (full) {
      const there = new Set(ops.filter(valid).map(op => op[1]));
      for (const id of cur.keys()) if (!there.has(id) && !this.mine(id)) { out.push(['drop', id]); this.gone.add(id); }
    }
    if (out.length) this.def.apply(g, out);
    // (el invitado: lo que acaba de llegar queda como repartido, para no volver a mandarlo)
    if (fromHost && out.length) {
      const now = this.def.items(g);
      for (const id of new Set(out.map(op => op[1]))) { const o = now.get(id); if (o) this.base.set(id, JSON.stringify(o)); else this.base.delete(id); }
    }
    return back;
  }
}
