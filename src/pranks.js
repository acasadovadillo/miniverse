// Jokes with a reaction by character (PENDIENTES.md #6). In a talk, "Tell a joke": one of a few, and the neighbour reacts as
// they are (neighbors.js temper): the cheerful laugh, the kind smile, the wry give one back, the shy blush (glad only once
// they know you), the gruff roll their eyes (and laugh, grudgingly, only with a friend). It moves their liking a little, up
// or down, once a day with each; a second joke the same day tires them. The day goes in their friend record (joke).
import { talkOptions } from './talk.js';
import { PEOPLE } from './neighbors.js';
import { t } from './i18n.js';

const JOKES = 6;
// temper → [gesture, points] when it lands and when it does not (the gruff and the shy: it lands only with friends)
const REACT = {
  cheerful: { ok: ['cheer', 25] },
  kind: { ok: ['nod', 15] },
  wry: { ok: ['shrug', 20] },
  shy: { ok: ['nod', 15], bad: ['flinch', -5], need: 3 },
  gruff: { ok: ['nod', 10], bad: ['roll', -20], need: 6 },
};
const today = g => g.days?.dayIndex | 0;

async function joke(c) {
  const g = c.game, N = g.neighbors, f = N.friend(c.id), R = REACT[PEOPLE[c.id]?.temper] || REACT.kind;
  const said = t('prank.tell', { joke: t(`prank.joke.${Math.floor(Math.random() * JOKES)}`) });
  if (f.joke === today(g)) {
    N.addPoints(c.id, -5);
    N.gesture(c.id, c.npc, 'roll');
    return c.talk.say(c.id, [said, t('prank.again')]);
  }
  f.joke = today(g);
  const lands = !R.bad || N.hearts(c.id) >= R.need, [kind, pts] = lands ? R.ok : R.bad;
  N.addPoints(c.id, pts);
  N.gesture(c.id, c.npc, kind);
  g.onSave?.();
  return c.talk.say(c.id, [said, t(`prank.react.${PEOPLE[c.id]?.temper in REACT ? PEOPLE[c.id].temper : 'kind'}.${lands ? 'ok' : 'bad'}`)]);
}

talkOptions.add({ id: 'prank', order: 35, when: c => !c.cold && !!PEOPLE[c.id] && c.game.neighbors.introduced(c.id), label: () => t('prank.opt'), run: c => joke(c) });
