// The village doctor (ROADMAP FASE 3 Medicina, «Médico o farmacia»): Octavio, the surgeon, also sees the sick at his desk in the
// clinic (neighbors.js inConsult: his routine's '@surgery' hours). In the talk (talk.js): a check-up that names what you have
// (wounds and how they are, lost blood, food poisoning or the bad-water bug, the body's temperature), the stomach treated
// (much shorter, eased), a chill warmed, and the wounds treated as before (talk.js 'treat', wounds.js surgeon); and the
// pharmacy counter (economy.js SHOPS.pharmacy): bandages, disinfectant, stitches, splints, and the painkillers and
// antibiotics of medicine.js (combat.med; sold and working only with the switch medicinas on). The check-up names a medicine
// still working. Prices go by surgeon.js surgeryFactor (the reputation; free in creative).
// ?medico=0: none of it, as before: his talk has only surgery and wounds, no pharmacy.
// Local and per player: each player's body, money and bag (guests keep their own saves).
//
// Contract: MEDICO_ON; checkupPrice(g); checkupLines(g) → lines; curePrice(g) (0: nothing to cure); cure(g); warmPrice(g) (0: not cold); warm(g)
import { KINDS } from './wounds.js';
import { surgeryFactor } from './surgeon.js';
import { apagada } from './opciones.js';
import { t, has, fmt } from './i18n.js';

export const MEDICO_ON = !apagada('medico');
const CHECKUP = 5000, CURE = [4000, 2500], WARM = 3000;
const MAX_LISTED = 4;
const price = (g, n) => { const k = surgeryFactor(g); return k > 0 ? Math.max(1, Math.round(n * k)) : 0; };
const live = g => (g.combat?.survival ? g.combat : null);
const woundsOf = g => { const W = g.combat?.wounds; return W && !W.off ? W : null; };

// ---------- the check-up ----------
export const checkupPrice = g => price(g, CHECKUP);
// What he says, a line each: the wounds (the worst first), the blood, the stomach, the temperature; or that you are well
export function checkupLines(g) {
  const W = woundsOf(g), N = live(g)?.nutri, out = [];
  if (W && W.list.length) {
    const list = [...W.list].sort((a, b) => b.s * KINDS[b.k].load + (b.i || 0) - (a.s * KINDS[a.k].load + (a.i || 0)));
    const parts = list.slice(0, MAX_LISTED).map(w => {
      const notes = [];
      if (W.bleedOf(w) > 0.01) notes.push(t('wound.st.bleeding'));
      if (W.infected(w)) notes.push(t('wound.st.infected'));
      else if (w.g && !w.d && KINDS[w.k].treat.includes('disinfect')) notes.push(t('medic.st.dirty'));
      if (w.k === 'fracture') notes.push(t(w.sp ? 'wound.st.splinted' : 'medic.st.needs_splint'));
      else if (w.k === 'deep' && !w.st) notes.push(t('medic.st.needs_stitches'));
      else if (w.bn && W.dirtyBandage(w)) notes.push(t('wound.st.dirty'));
      const kind = has('wound.' + w.k) ? t('wound.' + w.k) : w.k;
      return notes.length ? t('medic.check.wound_notes', { kind, zone: t('zone.' + w.z), notes: notes.join(', ') }) : t('medic.check.wound', { kind, zone: t('zone.' + w.z) });
    });
    out.push(t('medic.check.wounds', { n: W.list.length, list: fmt.list(parts) }));
    if (W.list.length > MAX_LISTED) out.push(t('medic.check.more', { n: W.list.length - MAX_LISTED }));
    if (W.blood < 85) out.push(t(W.blood < 70 ? 'medic.check.blood_bad' : 'medic.check.blood'));
  }
  if (N?.poison) out.push(t(N.poison.src === 'water' ? 'medic.check.water' : 'medic.check.food', { sev: t(N.poison.sev > 0.7 ? 'medic.sev.bad' : N.poison.sev > 0.4 ? 'medic.sev.mid' : 'medic.sev.mild') }));
  const stage = W?.temp?.stage?.() || 'ok';
  if (stage !== 'ok') out.push(t('medic.check.temp', { what: t('health.core.' + stage) }));
  if (g.combat?.med?.status()) out.push(t('medic.check.on_meds'));   // (a painkiller or an antibiotic course working: medicine.js)
  if (!out.length) out.push(t('medic.check.fine'));
  else out.push(t('medic.check.advice'));
  return out;
}

// ---------- the stomach: food poisoning or the water's bug, treated at his desk (rest, salts, something for it) ----------
export function curePrice(g) { const P = live(g)?.nutri?.poison; return P ? price(g, CURE[0] + CURE[1] * P.sev) : 0; }
export function cure(g) {
  const C = live(g), N = C?.nutri, P = N?.poison;
  if (!P) return false;
  P.left *= 0.3; P.sev = Math.min(P.sev, 0.3);   // (no more harm: nutrition.js hurts only over 0.7)
  g.needs?.quench?.(4);   // (the rehydration salts)
  return true;
}
// (a sickness to treat: the option shows)
export const curable = g => !!live(g)?.nutri?.poison;

// ---------- a chill: blankets and a hot drink by his stove ----------
const chilled = g => { const T = woundsOf(g)?.temp; return !!T && !!live(g) && T.core < 35.5; };
export const warmPrice = g => (chilled(g) ? price(g, WARM) : 0);
export const warmable = chilled;
export function warm(g) {
  const T = woundsOf(g)?.temp;
  if (!T || !chilled(g)) return false;
  T.core = Math.max(T.core, 36.4);
  return true;
}
