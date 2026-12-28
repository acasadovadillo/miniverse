// The surgeon (Octavio, the user's list 2026-12-03): the character creator once more on your own character, priced by what
// changes. The window is the creator's in its surgeon mode (ui/menus.js onMirror('surgeon')): the new creator's body, head,
// skin and face pages and the sex; never the name, nor the clothes (the backpack's), nor the hair and the beard (Eusebio's,
// barber.js). Cancelling changes nothing and costs nothing; in creative it is free.
//
//   SURGERY_PRICES        coins per group that changes, before the reputation's factor (economy.js scale: an iron tool is 400,
//                         a cow 1500, a horse 2600; the barber asks 25 to 120)
//   surgeryFactor(game)   what the prices are multiplied by: the reputation's buy factor, a fifth off at six hearts with him
//                         (his friendship event, flag surgeon_discount), 0 in creative
//   surgeryBill(from, to, factor)   { lines: [{ id, n }], total }: from, the look as the window opened; to, as it is now
//   paySurgery(game, to, from)      takes the money once and puts the new look on (null), or 'poor' (nothing changes)
//   ownHead(look, base)   the sex changed and changed back: the head you came in with, not the first of the sex
//   openSurgeon(game)     the talk's option: sits you in the patient's chair, if it is free, and opens the window
import { packMh } from './three/mh/folk.js';
import { presetOf } from './three/mh/presets.js';
import { inClinic } from './world/village.js';
import { nearX } from './world/planet.js';
import { hud } from './ui/hud.js';

export const SURGERY_PRICES = { face: 750000, eyes: 320000, tone: 250000, marks: 90000, build: 650000, height: 4800000, age: 890000, sex: 1400000 };
export const SURGERY_GROUPS = Object.keys(SURGERY_PRICES);
export const FRIEND_OFF = 0.8;
// The creator's rows his window leaves out (by row id; the pages of hair stay hidden: menus.js)
export const SURGEON_HIDES = ['name', 'outfit', 'cloth', 'outer', 'accent', 'brows'];
// (the old creator, ?creador=viejo: the look's keys its rows go by)
export const SURGEON_OLD_HIDES = ['outfit', 'cloth', 'hairAcc', 'accColor', 'hairStyle', 'hair', 'beard', 'brows'];

export function surgeryFactor(game) {
  if (game.gamemode === 'creative') return 0;
  return (game.rep?.buyFactor() ?? 1) * (game.neighbors?.flags?.surgeon_discount ? FRIEND_OFF : 1);
}

// ---------- what changed ----------
const ORIGINS = { ca: 100, af: 0, as: 0 };
const num = (m, k, def = 0) => (Number.isFinite(m?.[k]) ? Math.round(m[k]) : def);
const sameKeys = (a = {}, b = {}) => { for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) if ((a?.[k] ?? 0) !== (b?.[k] ?? 0)) return false; return true; };
const years = m => Math.round(Number.isFinite(m?.years) ? m.years : 25 + num(m, 'age') * 0.65);
// (height and weight are chosen in cm and kg, turned into sliders: a step there and back may land one off. Not a change)
const near = (a, b, k) => Math.abs(num(a, k) - num(b, k)) <= 1;
// The skin's layers (creatornew.js skinRows): [amount or kind, its default, its colour]; a colour counts only while it shows
const LAYERS = [['freckles', 0], ['moles', 0], ['vitiligo', 0], ['blush', 0, 'blushC'], ['kohl', 0, 'kohlC'], ['scar', 'none', null, 'scarK', 70], ['tattoo', 'none', 'tattooC', 'tattooK', 80]];
const off = v => v === undefined || v === null || v === '' || v === 'none' || v === 0;
function sameSkin(a = {}, b = {}) {
  for (const [k, def, colour, strength, sdef] of LAYERS) {
    const va = a?.[k] ?? def, vb = b?.[k] ?? def;
    if (off(va) && off(vb)) continue;
    if (va !== vb || (colour && (a?.[colour] || '') !== (b?.[colour] || '')) || (strength && (a?.[strength] ?? sdef) !== (b?.[strength] ?? sdef))) return false;
  }
  return true;
}
// Which groups differ between two looks (a sex change brings the other sex's head with it: its face is not charged again)
export function surgeryChanges(from, to) {
  const a = from || {}, b = to || {}, A = a.mh || {}, B = b.mh || {}, ma = A.macro || {}, mb = B.macro || {}, out = new Set();
  if ((a.sex || 'chica') !== (b.sex || 'chica')) out.add('sex');
  else if ((A.preset || '') !== (B.preset || '') || !sameKeys(A.face, B.face) || a.eyeStyle !== b.eyeStyle || a.nose !== b.nose) out.add('face');
  if (a.eyes !== b.eyes || (A.eye2 || '') !== (B.eye2 || '')) out.add('eyes');
  if (a.skin !== b.skin) out.add('tone');
  if (!sameSkin(A.skin, B.skin)) out.add('marks');
  if (Object.entries(ORIGINS).some(([k, d]) => num(ma, k, d) !== num(mb, k, d)) || ['muscle', 'chest', 'prop'].some(k => num(ma, k) !== num(mb, k)) || !near(ma, mb, 'weight')) out.add('build');
  if (!near(ma, mb, 'height')) out.add('height');
  if (years(ma) !== years(mb)) out.add('age');
  return out;
}
// The sex changed and back in his window: your own head again (its sliders too), not the first of that sex's (ui/menus.js,
// before creatornew.js ensureMh; that alone would bring the other's head back and charge for a face never asked for)
export function ownHead(look, base) {
  const mh = look?.mh, sex = look?.sex === 'chico' ? 'chico' : 'chica';
  if (!mh || !base?.mh || look.sex !== base.sex || presetOf(mh.preset)?.sex === sex) return;
  look.mh = { ...mh, preset: base.mh.preset, face: { ...(base.mh.face || {}) } };
}
// The bill, in the groups' order. factor 0 (creative): every line free
export function surgeryBill(from, to, factor = 1) {
  const changed = surgeryChanges(from, to), lines = SURGERY_GROUPS.filter(id => changed.has(id)).map(id => ({ id, n: factor > 0 ? Math.max(1, Math.round(SURGERY_PRICES[id] * factor)) : 0 }));
  return { lines, total: lines.reduce((s, l) => s + l.n, 0) };
}

// ---------- the operation ----------
// Pay (once) and apply: the sex, the skin's tone, the eyes and the MakeHuman part (head, face, body, skin layers); the hair,
// the beard's style and the clothes stay. Turned into a woman, no beard. Saved and sent like any change of look (game.js
// appearance: live.js sends it when it changes)
export function paySurgery(game, to, from, factor = surgeryFactor(game)) {
  const p = game.player, bill = surgeryBill(from, to, factor);
  if (!p || !bill.lines.length) return null;
  if (game.money < bill.total) return 'poor';
  if (bill.total) game.addMoney(-bill.total);
  p.look = { ...p.look, sex: to.sex, skin: to.skin, eyes: to.eyes, ...(to.eyeStyle && { eyeStyle: to.eyeStyle }), ...(to.nose && { nose: to.nose }), ...(to.mh && { mh: packMh(to.mh) }) };
  if (p.look.sex === 'chica') p.look.beard = 'no';
  game.body?.applyGrowth();
  if (hud.faces[p.name]) hud.faces = { ...hud.faces, [p.name]: p.look };
  game.inv.changed();
  return null;
}

// The patient's chair of the clinic, free, or null (then you stand)
export function patientChair(game) {
  const p = game.player, w = game.world;
  if (!p || game.scene !== w) return null;
  for (const o of w.placedNear?.(p.x, p.y, 5) || []) {
    if (o.placed !== 'silla' || !inClinic(o.x, o.y) || Math.cos(o.yaw || 0) > -0.9) continue;   // (the one facing his desk, north)
    if (game.live?.others?.some(q => q.sc === 'world' && q.entity?.pose && Math.hypot(nearX(q.entity.x, o.x) - o.x, q.entity.y - o.y) < 0.5)) continue;
    return o;
  }
  return null;
}
// The talk's option (talk.js): sits you down before his desk when you can and opens the window; the window gets you up
export function openSurgeon(game) {
  const p = game.player;
  if (!p || typeof game.onMirror !== 'function') return false;
  const o = !game.carry?.held && !p.mount && !p.boat && !p.aboard ? patientChair(game) : null;
  let sat = false;
  if (o) { if (p.pose) game.rest.stand(); game.rest.sit(o); sat = p.pose?.kind === 'sit'; }
  if (game.onMirror('surgeon') === false) { if (sat) game.rest.stand(); return false; }
  return true;
}
