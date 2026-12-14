// The village doctor (ROADMAP FASE 3 Medicina, «Médico o farmacia»): Octavio, the surgeon, also sees the sick at his desk in the
// clinic (neighbors.js inConsult: his routine's '@surgery' hours). In the talk (talk.js): a check-up that names what you have
// (wounds and how they are, lost blood, food poisoning or the bad-water bug, the body's temperature), the stomach treated
// (much shorter, eased), a chill warmed, and the wounds treated as before (talk.js 'treat', wounds.js surgeon); and the
// pharmacy counter (economy.js SHOPS.pharmacy): bandages, disinfectant, stitches, splints, painkillers and antibiotics.
// The medicines are taken from the hand like food (gather.js use): a painkiller dulls the pain for some hours (wounds.js
// pain), an antibiotic stops infections and cures them (wounds.js update) and shortens a sickness a little. Both are
// nutrition.js buffs (saved with it). Prices go by surgeon.js surgeryFactor (the reputation; free in creative).
// ?medico=0: none of it, as before: his talk has only surgery and wounds, no pharmacy, the medicines do nothing.
// Local and per player: each player's body, money and bag (guests keep their own saves).
//
// Contract: MEDICO_ON; MEDS; takeMed(game, slot) → true when the hand was a medicine's; checkupPrice(g); checkupLines(g) →
// lines; curePrice(g) (0: nothing to cure); cure(g); warmPrice(g) (0: not cold); warm(g)
import { ITEMS } from './items.js';
import { KINDS } from './wounds.js';
import { surgeryFactor } from './surgeon.js';
import { apagada } from './opciones.js';
import { Audio } from './audio.js';
import { t, has, fmt } from './i18n.js';

export const MEDICO_ON = !apagada('medico');
// secs: how long one dose works (the game's clock is the real one)
export const MEDS = { painkiller: { secs: 4 * 3600 }, antibiotic: { secs: 12 * 3600 } };
const CHECKUP = 15, CURE = [30, 60], WARM = 20;
const MAX_LISTED = 4;
const price = (g, n) => { const k = surgeryFactor(g); return k > 0 ? Math.max(1, Math.round(n * k)) : 0; };
const live = g => (g.combat?.survival ? g.combat : null);
const woundsOf = g => { const W = g.combat?.wounds; return W && !W.off ? W : null; };

// ---------- the medicines ----------
// From the hand (gather.js use). Refused, with why, when it would do nothing or one is still working
export function takeMed(game, slot) {
  const g = game, s = g.inv.slots[slot], kind = s && ITEMS[s.id]?.med;
  if (!MEDICO_ON || !MEDS[kind]) return false;
  const C = live(g), N = C?.nutri, W = woundsOf(g), say = (k, c = '#d8e8ff') => g.gather?.float(t(k), c);
  if (!N) { say('medic.no_need'); return true; }
  if (N.buff(kind)) { say('medic.still'); return true; }
  const need = kind === 'painkiller' ? (W && W.pain() > 0.05) || !!N.poison : (W && W.list.some(w => (w.i || 0) > 0.05 || (w.g && !w.d))) || !!N.poison;
  if (!need) { say(kind === 'painkiller' ? 'medic.no_pain' : 'medic.no_infection'); Audio.error(); return true; }
  g.gather?.gesture?.('bite', s.id);
  g.inv.take(slot, 1);
  N.buffs[kind] = (g.time || 0) + MEDS[kind].secs;
  if (kind === 'antibiotic' && N.poison) N.poison.left *= N.poison.src === 'water' ? 0.5 : 0.75;   // (a bacterial gut: it helps, more the water's)
  say('medic.took.' + kind, '#ffe08a');
  Audio.eat();
  return true;
}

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
  if (N?.buff('painkiller') || N?.buff('antibiotic')) out.push(t('medic.check.on_meds'));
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
