// Lessons with the neighbours (PENDIENTES.md #10): some neighbours teach what they know for a few coins. Rosa cooks, Anselmo
// brews and Bruno works the anvil; a lesson, once a day with each, teaches two recipes of theirs you do not know yet (you
// know them from then on, even before having their ingredients: crafting.js learnPlan) and gives some practice in the skill.
// When they have nothing left to teach you, the lesson is not offered any more. The day of the last lesson with each goes in the crafting save
// (craft.lessons).
import { RECIPES } from './recipes.js';
import { ITEMS } from './items.js';
import { talkOptions } from './talk.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';

export const TEACHERS = {
  rosa: { price: 30, skill: 'cocina', outs: ['tortilla', 'pan', 'sopa_verduras', 'potato_omelette', 'garlic_soup', 'bean_stew', 'estofado', 'tarta_calabaza', 'mermelada_fresa', 'tostada_miel'] },
  anselmo: { price: 35, skill: 'cocina', outs: ['apple_juice', 'sidra', 'cerveza', 'hidromiel', 'palomitas'] },
  bruno: { price: 45, skill: 'construccion', outs: ['spoon', 'horquillas', 'brujula', 'candelabro', 'post_lantern', 'brazier', 'aspersor', 'espada'] },
};
const PER = 2;
const nm = id => (t('item.' + id) !== 'item.' + id ? t('item.' + id) : ITEMS[id]?.name || id);
const knows = (g, out) => RECIPES.filter(r => r.out === out).some(r => g.craft.known.has(r.id));
export const left = (g, id) => TEACHERS[id].outs.filter(o => ITEMS[o] && RECIPES.some(r => r.out === o) && !knows(g, o));
const today = g => g.days?.dayIndex | 0;

async function lesson(c) {
  const g = c.game, T = TEACHERS[c.id], say = lines => c.talk.say(c.id, lines);
  const L = g.craft.lessons ||= {}, todo = left(g, c.id);
  if (!todo.length) return say([t('lesson.done')]);
  if (L[c.id] === today(g)) return say([t(`lesson.${c.id}.tomorrow`)]);
  if (g.money < T.price) { Audio.error?.(); return say([t('lesson.poor', { n: T.price })]); }
  const now = todo.slice(0, PER);
  g.addMoney(-T.price);
  L[c.id] = today(g);
  for (const o of now) g.craft.learnPlan(o);
  g.skills?.gain?.(T.skill, 6);
  Audio.unlock?.();
  g.onSave?.();
  return say([t(`lesson.${c.id}.teach`, { a: nm(now[0]).toLowerCase(), b: nm(now[1] || now[0]).toLowerCase() }), t('lesson.learnt', { list: now.map(nm).join(', ') })]);
}

for (const id of Object.keys(TEACHERS)) talkOptions.add({
  id: `lesson_${id}`, order: 47,
  when: c => c.id === id && !c.cold && !!c.game.craft && c.game.neighbors.introduced(id) && left(c.game, id).length > 0,
  label: () => t('lesson.ask', { n: TEACHERS[id].price, what: t(`lesson.${id}.what`) }),
  run: c => lesson(c),
});
