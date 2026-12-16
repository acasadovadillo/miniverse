// The rows of the tattooist's window (ui/menus.js onMirror('tattoo')): a new one or which of yours to take off; and of a new one, the
// drawing, where, how big, how turned, mirrored and the ink. Each draws itself on the character at once. M is the window's own
// state: { draft, drop, self, list } (tattooist.js begin takes the same)
import { optionRow } from './frontend.js';
import { DESIGNS, BANDS, PLACES, PLACE_IDS, INK_IDS, INK_SWATCH, SIZE, spotOf, cleanInk } from '../tattoos.js';
import { fmt, t } from '../i18n.js';

export const placeText = (place, side) => (side === 'c' ? t(`tattoo.place.${place}`) : t(`tattoo.side.${side}`, { place: t(`tattoo.place.${place}`) }));
const spots = (M, band) => PLACE_IDS.flatMap(p => PLACES[p].sides.map(s => `${p}.${s}`)).filter(k => { const P = PLACES[k.split('.')[0]]; return !M.list.some(x => spotOf(x) === k) && (!M.self || P.self) && (!band || P.band); });
// The state as the window opens: the first drawing, on the first free place (null: no place left)
export function tattooState(list, self) {
  const M = { list, self, drop: null, draft: null }, at = spots(M, false);
  const first = at.find(k => k.startsWith('forearm.')) || at[0];
  if (first) { const [place, side] = first.split('.'); M.draft = { design: 'compass', place, side, size: 100, turn: 0, flip: 0, ink: 'k', stage: 1 }; }
  else if (list.length && !self) M.drop = spotOf(list[0]);   // (yours are only taken off by her)
  return M;
}
// What the body would wear with the window's choice
export const shownInk = M => (M.drop ? M.list.filter(x => spotOf(x) !== M.drop) : M.draft ? [...M.list, cleanInk(M.draft)].filter(Boolean) : M.list);
// How to look at a place: the shot (three/mh/preview.js) and the turn that brings it to the front
const FACE = { shoulder: -1.05, arm: -1.05, forearm: -1.15, forearm_in: 0.25, hand: -1.25, chest: -0.1, back: Math.PI, blade: Math.PI, nape: Math.PI, neck: -1.35, calf: -2.5 };
export function viewOf(M) {
  const [place, side] = M.drop ? M.drop.split('.') : [M.draft?.place || 'forearm', M.draft?.side || 'l'];
  return { shot: place === 'calf' ? 'legs' : place === 'neck' || place === 'nape' ? 'nape' : place === 'forearm' || place === 'forearm_in' || place === 'hand' ? 'hands' : 'torso', angle: side === 'r' ? -FACE[place] : FACE[place], bare: PLACES[place].bare };
}

export function tattooRows({ add, M, rebuild, look }) {
  const D = () => M.draft || {}, put = (id, opt, o = {}) => add('cuerpo', id, opt, { win: 'tattoo', ...o }), isNew = () => !M.drop && !!M.draft;
  const what = [...(M.draft ? [['', t('tattoo.new')]] : []), ...(M.self ? [] : M.list.map(x => [spotOf(x), t('tattoo.off', { what: t(`tattoo.design.${x.design}`), place: placeText(x.place, x.side) })]))];
  if (what.length > 1 || (what.length && !M.draft)) put('tat_what', optionRow({ label: t('tattoo.row.what'), values: what, get: () => M.drop || '', set: v => { M.drop = v || null; look(); rebuild(); } }), { desc: 'tattoo.desc.what' });
  const hide = () => !isNew(), set = (k, v) => { M.draft[k] = v; rebuild(); };
  put('tat_design', optionRow({ label: t('tattoo.row.design'), values: DESIGNS.filter(d => !BANDS.has(d) || spots(M, true).length).map(d => [d, t(`tattoo.design.${d}`)]), get: () => D().design, set: v => {
    M.draft.design = v;
    if (BANDS.has(v) && !PLACES[M.draft.place].band) { [M.draft.place, M.draft.side] = spots(M, true)[0].split('.'); look(); }   // (a band goes round a limb)
    rebuild();
  } }), { hide, desc: 'tattoo.desc.design' });
  const places = spots(M, false).map(k => [k, placeText(...k.split('.'))]);
  if (places.length) put('tat_place', optionRow({ label: t('tattoo.row.place'), values: places, get: () => `${D().place}.${D().side}`, set: v => {
    [M.draft.place, M.draft.side] = v.split('.');
    if (BANDS.has(M.draft.design) && !PLACES[M.draft.place].band) M.draft.design = DESIGNS[0];
    look(); rebuild();
  } }), { hide, desc: M.self ? 'tattoo.desc.place_self' : 'tattoo.desc.place' });
  put('tat_size', optionRow({ label: t('tattoo.row.size'), min: SIZE[0], max: SIZE[1], step: 5, def: 100, format: v => t('tattoo.cm', { n: fmt.num(Math.round((PLACES[D().place || 'arm'].half * 200 * v) / 100 * 10 * (BANDS.has(D().design) ? 0.5 : 1)) / 10) }), get: () => D().size ?? 100, set: v => set('size', v) }), { hide });
  put('tat_turn', optionRow({ label: t('tattoo.row.turn'), min: -180, max: 180, step: 5, def: 0, format: v => `${v}°`, get: () => D().turn ?? 0, set: v => set('turn', v) }), { hide: () => hide() || BANDS.has(D().design) });
  put('tat_flip', optionRow({ label: t('tattoo.row.flip'), get: () => !!D().flip, set: v => set('flip', v ? 1 : 0) }), { hide: () => hide() || BANDS.has(D().design) });
  const ink = optionRow({ label: t('tattoo.row.ink'), colours: INK_IDS.map(k => INK_SWATCH[k]), values: INK_IDS.map(k => [k, t(`tattoo.ink.${k}`)]), get: () => D().ink, set: v => set('ink', v) });
  ink.el.classList.add('sw');
  put('tat_ink', ink, { hide, desc: 'tattoo.desc.ink' });
}
