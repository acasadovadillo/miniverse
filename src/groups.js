// The village's groups (PENDIENTES.md #16): the tavern (Anselmo, Marta), the trades (Bruno, Dani, Inés) and the land (Rosa,
// Paco, Eusebio). A group's liking of you is the mean of its members' hearts (neighbors.js); at 3 and at 6 hearts it gives you
// something once (a member hands it over in a talk: "The tavern has something for you") and the board shows each group with
// its liking and what comes next. What has been given goes in the save (groups: { id: level }).
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { ITEMS } from './items.js';
import { talkOptions } from './talk.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

export const GROUPS = {
  tavern: { who: ['anselmo', 'marta'], gifts: [[['cerveza', 3], ['estofado', 2]], [['miel', 3], ['queso', 3]]], coins: [4000, 12000] },
  trades: { who: ['bruno', 'dani', 'ines'], gifts: [[['lingote_hierro', 3], ['cuerda', 4]], [['tela', 6], ['pocion', 2]]], coins: [5000, 15000] },
  land: { who: ['rosa', 'paco', 'eusebio'], gifts: [[['pan', 4], ['semilla_manzano', 3]], [['queso', 2], ['soap', 2]]], coins: [3000, 12000] },
};
const STEPS = [3, 6];

export class Groups {
  constructor(game) { this.game = game; this.got = {}; }
  reset(save) { this.got = { ...(save.groups || {}) }; }
  save(out) { out.groups = this.got; }
  // The mean hearts of the members that live here
  liking(id) {
    const N = this.game.neighbors, W = GROUPS[id].who.filter(w => PEOPLE[w]);
    return W.length ? W.reduce((a, w) => a + N.hearts(w), 0) / W.length : 0;
  }
  // The level reached and not yet given, or -1
  due(id) { const L = this.liking(id), got = this.got[id] | 0; return got < STEPS.length && L >= STEPS[got] ? got : -1; }
  groupOf(person) { return Object.keys(GROUPS).find(k => GROUPS[k].who.includes(person)) || null; }
  give(c) {
    const g = this.game, id = this.groupOf(c.id), lv = id ? this.due(id) : -1;
    if (lv < 0) return null;
    const G = GROUPS[id], got = [];
    for (const [it, n] of G.gifts[lv]) if (ITEMS[it]) {
      const left = g.inv.add(it, n);
      for (let k = 0; k < left; k++) g.gather?.drops.push({ id: it, x: g.player.x, y: g.player.y + 0.4, z: 6, vz: 50, t: 0.2, scene: g.scene });
      got.push(`${n} × ${ITEMS[it].name}`);
    }
    g.addMoney(G.coins[lv]);
    this.got[id] = lv + 1;
    Audio.unlock?.();
    g.onSave?.();
    return c.talk.say(c.id, [t(`group.${id}.gift${lv}`), t('group.got', { list: got.join(', '), n: G.coins[lv] })]);
  }
  // (board.js) The page of the groups
  async board() {
    const lines = Object.keys(GROUPS).map(id => {
      const L = this.liking(id), got = this.got[id] | 0, next = STEPS[got];
      return t('group.row', { name: t(`group.${id}`), who: GROUPS[id].who.map(w => PEOPLE[w]?.name || w).join(', '), n: L.toFixed(1), next: next ? t('group.next', { n: next }) : t('group.all') });
    });
    await hud.say(t('group.title'), lines);
  }
}

talkOptions.add({
  id: 'group_gift', order: 30,
  when: c => !c.cold && !!c.game.groups && (() => { const id = c.game.groups.groupOf(c.id); return !!id && c.game.groups.due(id) >= 0; })(),
  label: c => t('group.opt', { name: t(`group.${c.game.groups.groupOf(c.id)}`) }),
  run: c => c.game.groups.give(c),
});
