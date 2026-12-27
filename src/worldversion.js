// Which world a saved game, or a shared world, is of (world/planet.js WORLD). Every save says it (save.world), and so do the shared world
// (planet.world, live.js worldOf) and each player in the greeting (w, live.js hi). What says nothing is of the world there was before the
// Earth: the same numbers are other places there. Such a game is brought to the Earth when it is opened (toearth.js), once: first it is
// kept whole, as it was, in a copy nothing ever writes again (accounts.js keepBefore), and only then a new one is made from it. If
// anything of it fails, it throws and the old one stays where it is.
import { WORLD, PLANET } from './world/planet.js';
import { readyKept, loadKept } from './world/keptland.js';
import { splitUp } from './world/storey.js';

export const BEFORE = 'miniverse-1';   // the world before the Earth (its generator, frozen: world/oldland.js)
export const worldOfSave = save => save?.world || BEFORE;
export const worldOfShared = world => world?.planet?.world || world?.shared?.world || BEFORE;
export const oursSave = save => worldOfSave(save) === WORLD;
export const oursShared = world => worldOfShared(world) === WORLD;
// A shared world with nothing in it yet is of no world: it can be begun
export const emptyShared = world => !world || (!world.planet && ![...(world.deltas || [])].length && !Object.keys(world.shared || {}).length);
// (what each text of the failure is: menus.js, server.js)
const failed = (step, e) => Object.assign(new Error(e?.message || String(e)), { toEarth: step, cause: e });

// The game as it has to be opened: { save, deltas, report? }. keep(): keeps the copy of the old one, and throws if it could not. land: the
// old land the shared world it enters keeps (save.oldLand of that world), for what its player knew of it
export async function openSave(save, deltas, { keep, land = null } = {}) {
  if (oursSave(save)) { await readyKept(save.oldLand); return { save, deltas }; }
  // (one of a world that is neither: of a newer game than this)
  if (worldOfSave(save) !== BEFORE) throw failed('newer', new Error(worldOfSave(save)));
  try { await keep(); } catch (e) { throw failed('copy', e); }
  let r;
  try { const { toEarth } = await import('./toearth.js'); await loadKept(); r = toEarth(save, deltas, { land }); check({ save, deltas }, r); await readyKept(r.save.oldLand); } catch (e) { throw failed('convert', e); }
  r.save.earthNews = r.report; r.save.fromBefore = { savedAt: save.savedAt || 0, at: Date.now() };
  return r;
}
// The same with a shared world: { deltas, shared, planet, … }
export async function openShared(world, { keep } = {}) {
  if (oursShared(world)) { await readyKept(world.shared?.oldLand); return world; }
  if (worldOfShared(world) !== BEFORE) throw failed('newer', new Error(worldOfShared(world)));
  try { await keep(); } catch (e) { throw failed('copy', e); }
  try {
    const { toEarth } = await import('./toearth.js');
    await loadKept();
    const old = { save: world.shared || {}, deltas: new Map(world.deltas || []) }, r = toEarth(old.save, old.deltas);
    check(old, r); await readyKept(r.save.oldLand);
    const { world: _, seed: __, explored: ___, ...shared } = r.save;
    return { ...world, planet: PLANET, shared, deltas: [...r.deltas], report: r.report };
  } catch (e) { throw failed('convert', e); }
}

// Nothing may be lost on the way: what is built, laid, sown, dug and stored, counted before and after, and what is carried and owned
const COUNT = ['placed', 'floor', 'roof', 'hang', 'rug', 'chest', 'tilled', 'crops', 'trees', 'dig', 'lvl', 'boats', 'vehicles', 'pushed', 'signs', 'shop', 'lot', 'site', 'traps', 'hive', 'incub', 'machine'];
const SAME = ['money', 'inventory', 'house', 'family', 'missions', 'jobs', 'tale', 'friends', 'hamletHouses', 'homes', 'xp', 'skills', 'farm', 'law', 'tenants', 'rentOut'];
export function countOf(deltas) {
  const n = {};
  // (what is up on an upper floor, up_…, together with the ground's: world/storey.js)
  for (const [, d] of deltas) for (const k in d || {}) { const f = splitUp(k)[1]; if (COUNT.includes(f) && typeof d[k] === 'object' && d[k]) n[f] = (n[f] || 0) + Object.keys(d[k]).length; }
  return n;
}
// (a treasure map that will point again is the one thing of the backpack that changes)
const said = v => JSON.stringify(v, (k, q) => (q && q.id === 'treasure_map' ? { id: q.id, n: q.n } : q));
function check(a, b) {
  const p = countOf(a.deltas), q = countOf(b.deltas);
  if (b.report?.rowed) p.boats = (p.boats || 0) + b.report.rowed;   // (the one its player was rowing, moored now)
  for (const f of COUNT) if ((p[f] || 0) !== (q[f] || 0)) throw new Error(`${f}: ${p[f] || 0} → ${q[f] || 0}`);
  const back = b.report?.houses ? { money: (a.save.money || 0) + b.report.refund, hamletHouses: b.save.hamletHouses } : {};   // (houses of hamlets that are no more, paid back)
  if (b.report?.houses && b.save.hamletHouses.list.length + b.report.houses !== a.save.hamletHouses.list.length) throw new Error('hamletHouses');
  for (const f of SAME) if (said(f in back ? back[f] : a.save[f]) !== said(b.save[f])) throw new Error(f);
  if ((a.save.animals || []).length !== (b.save.animals || []).length) throw new Error('animals');
  if ((a.save.groundDrops || []).length !== (b.save.groundDrops || []).length) throw new Error('groundDrops');
}
