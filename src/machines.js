// What takes its time, as in Minecraft: the furnace smelts (each ore, an ingot) and makes charcoal, the still
// distils potions (one ingredient fills up to three flasks) and the waterwheel grinds the wheat into flour (without
// fuel: the river turns it). Each one has its slots (what is smelted or the ingredient, the flasks and the fuel) and
// what is done, which is collected (and gives experience). It goes on by itself even if you are not in front: what it
// has done is computed from the time that has passed; without fuel or with nothing to do, it stops.
// It is saved in the world's chunk, like the chests: playing together everyone sees and uses it.
import { ITEMS } from './items.js';
import { CHUNK } from './world/gen.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';

// time: seconds per thing; makes: what comes out of each thing and the experience it gives; fuels: the seconds each
// fuel burns (without fuels, it does not need any); the: how it is called; help: what is explained when it is empty
export const MACHINES = {
  horno: {
    get title() { return t('machine.horno.title'); }, get the() { return t('machine.horno.the'); }, time: 10, slots: { get in() { return t('machine.horno.in'); }, get fuel() { return t('machine.horno.fuel'); } },
    get help() { return t('machine.horno.help'); },
    makes: { cobre: ['lingote_cobre', 0.7], hierro: ['lingote_hierro', 0.7], oro: ['lingote_oro', 1], madera: ['carbon', 0.15] },
    fuels: { carbon: 80, madera: 15, tablas: 7.5, fibra: 2.5, heno: 4 },
  },
  alambique: {
    get title() { return t('machine.alambique.title'); }, get the() { return t('machine.alambique.the'); }, time: 20, bottles: 3, slots: { get in() { return t('machine.alambique.in'); }, get bottle() { return t('machine.alambique.bottle'); }, get fuel() { return t('machine.alambique.fuel'); } },
    get help() { return t('machine.alambique.help'); },
    makes: { miel: ['pocion', 0.5], bayas: ['pocion_regeneracion', 0.5], calavera: ['pocion_fuerza', 0.5], plumas: ['pocion_rapidez', 0.5], amatista: ['pocion_resistencia', 0.5] },
    fuels: { carbon: 80 },
  },
  noria: {
    get title() { return t('machine.noria.title'); }, get the() { return t('machine.noria.the'); }, time: 6, slots: { get in() { return t('machine.noria.in'); } },
    get help() { return t('machine.noria.help'); },
    makes: { trigo: ['harina', 0.1] },
  },
  // (the windmill: three times as fast as the waterwheel, and anywhere. Its texts from the language files)
  windmill: {
    get title() { return t('mill.title'); }, get the() { return t('mill.the'); }, time: 2, slots: { get in() { return t('mill.in'); } }, wind: true,
    get help() { return t('mill.help'); },
    makes: { trigo: ['harina', 0.1] },
  },
};
const MAX_STACK = id => ITEMS[id].stack || 99;

// What fits in each slot
export function fits(def, slot, id) {
  if (slot === 'in') return !!def.makes[id];
  if (slot === 'fuel') return !!def.fuels?.[id];
  if (slot === 'bottle') return id === 'frasco';
  return false;
}
// What would it make now? { out, xp, n } or null (with nothing to do, without flasks or without room for what is done)
function job(m, def) {
  const r = m.in && def.makes[m.in.id];
  if (!r) return null;
  const n = def.bottles ? Math.min(def.bottles, m.bottle?.n || 0) : 1;
  if (!n || (m.out && (m.out.id !== r[0] || m.out.n + n > MAX_STACK(r[0])))) return null;
  return { out: r[0], xp: r[1], n };
}
const take = (m, slot, n) => { m[slot].n -= n; if (m[slot].n <= 0) delete m[slot]; };

// What it has done since the last time it was looked at, until now (now, in ms). It changes m and returns it
export function settle(m, def, now = Date.now()) {
  let dt = Math.max(0, Math.min(now - (m.t || now), 7 * 864e5)) / 1000;
  m.t = now;
  while (dt > 1e-6) {
    const r = job(m, def);
    if (!r) { m.prog = 0; break; }
    if (def.fuels && !(m.burn > 1e-6)) {
      const f = m.fuel && def.fuels[m.fuel.id];
      if (!f) { m.prog = 0; break; }
      m.burn = m.max = f;
      take(m, 'fuel', 1);
    }
    const step = Math.min(dt, def.fuels ? m.burn : Infinity, def.time - (m.prog || 0));
    m.prog = (m.prog || 0) + step; dt -= step;
    if (def.fuels) m.burn -= step;
    if (m.prog >= def.time - 1e-6) {
      m.prog = 0;
      take(m, 'in', 1);
      if (def.bottles) take(m, 'bottle', r.n);
      m.out = { id: r.out, n: (m.out?.n || 0) + r.n };
      m.xp = (m.xp || 0) + r.xp * r.n;
    }
  }
  return m;
}

// The one of a placed station (tile: its tile), or null; with create, it creates it empty if there is none
export function machineAt(world, tile, create = false) {
  const d = world.delta(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK), create), k = `${tile[0]},${tile[1]}`;
  if (!d) return null;
  if (create) { d.machine ||= {}; d.machine[k] ||= { burn: 0, max: 0, prog: 0, t: Date.now() }; }
  return d.machine?.[k] || null;
}
export const machineEmpty = m => !m || !(m.in || m.fuel || m.out || m.bottle);

// What is done with it from the crafting screen (kind: furnace, still or waterwheel; tile: where it is)
export class Machines {
  constructor(game) { this.game = game; }
  get(tile, kind, create = false) {
    const m = machineAt(this.game.world, tile, create);
    if (m) settle(m, MACHINES[kind]);
    return m;
  }
  touched(tile) { this.game.world.chestTouched(tile[0], tile[1]); }   // (playing together, so the others see it)
  // Putting into a slot what is in a backpack slot (as much as fits)
  put(tile, kind, slot, i) {
    const g = this.game, def = MACHINES[kind], s = g.inv.slots[i];
    if (!s || !fits(def, slot, s.id)) return;
    const m = this.get(tile, kind, true), cur = m[slot];
    if (cur && cur.id !== s.id) return;
    const n = Math.min(s.n, MAX_STACK(s.id) - (cur?.n || 0));
    if (n <= 0) return;
    m[slot] = { id: s.id, n: (cur?.n || 0) + n };
    if (g.inv.infinite) g.inv.changed(); else g.inv.take(i, n);
    this.touched(tile);
    Audio.place();
  }
  // Returning to the backpack what is in a slot (or collecting what is done, with its experience)
  takeBack(tile, kind, slot) {
    const g = this.game, m = this.get(tile, kind);
    const cur = m?.[slot];
    if (!cur || !ITEMS[cur.id]) return;   // (what comes from a newer version stays: here it cannot be used, and it is not lost)
    const left = g.inv.add(cur.id, cur.n);
    const got = cur.n - left;
    if (!got) { g.gather.float(t('craft.no_room'), '#ffb0a0'); Audio.error(); return; }
    if (slot === 'out') {
      const xp = (m.xp || 0) * (got / cur.n);
      m.xp = Math.max(0, (m.xp || 0) - xp);
      g.xp?.add(xp);
      g.gather.float(`+${got} ${ITEMS[cur.id].name}`, '#fff3c0');
    }
    if (left) cur.n = left; else delete m[slot];
    this.touched(tile);
    Audio.blip();
  }
}
