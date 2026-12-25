// The keys named in written texts, as the player has them (keymap.js): the list of Ajustes › Controles (index.html
// #s-controls: its <kbd> and the letters in its sentences) and any other sentence given to keyProse (hud.js hint). Nothing
// moved: the texts as written. The notes, toasts and descriptions that name a key (KEYED) are made so in i18n.js itself
// (setKeyed). Ctrl and Shift said as a modifier (Shift+R, «with Ctrl») stay: the browser's own, never moved
import { t, onLangChange, setKeyed, applyDom } from '../i18n.js';
import { keyWord, keyLabel, slotKey, onKeysChange } from '../keymap.js';

// A key named in a sentence: a capital letter alone (not A, I nor O, which are words; A in «A and D»), WASD, Space, Shift, Tab
const WORD = /(^|[^\p{L}\d'’°])(WASD|Espacio|Space|Shift|Tab|[B-HJ-NP-Z]|A(?= (?:and|y) D(?![\p{L}\d'’])))(?![\p{L}\d'’+°\u2060])/gu;
// (a key said as the player has it is followed by a mark nobody sees: read again, it is not taken for another key)
const MARK = '\u2060', word = k => { const s = keyWord(k); return s === k ? k : s + MARK; };
const wasd = () => { const k = [...'WASD'].map(keyWord), one = k.every(x => x.length === 1); return k.join('') === 'WASD' ? 'WASD' : one ? k.join('') + MARK : [...'WASD'].map(word).join(' '); };
// (the arrows and the hot bar's numbers, only as keys of the list: in a sentence they are the menus' own, never moved)
const ARROW = { '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight' };
const nameOf = k => (k === 'WASD' ? wasd() : ARROW[k] ? keyLabel(ARROW[k]) : word(k));
// The key of a slot of the hot bar inside a sentence that goes through keyProse
export const slotWord = n => { const s = slotKey(n); return s === String(n) ? s : s + MARK; };
export const keyProse = s => (typeof s === 'string' ? s.replace(WORD, (m, before, k) => before + nameOf(k)) : s);

// The texts of the language files that name keys and are shown as they come (toasts, floating texts, notes, descriptions)
const KEYED = new Set(`gui.rail.craft_key gui.build.exit_key prompt.take_down_in_b gui.brief.no_chat collections.new hud.wheel.help social.prompt social.toast.greeted
  carry.hands_full carry.hands_busy barrow.hands_full toast.big_well.placed toast.wheelbarrow.placed toast.cart.placed toast.shop_counter.placed toast.hammer
  shop.plan.has shop.plan.offer shop.plan.offer_station shop.plan.learned shop.house.offer shop.house.learned build.bar.carrying build.bar.plans_turn plans.copy.saved crew.none
  trap.unbaited rest.bottom farm.almanac.pests_help farm.almanac.help farm.almanac.glass_help craft.new.build_one craft.new.build_many craft.new.recipes craft.new.recipes_build
  horse.learnt.3 horse.new.home horse.new.no_home nature.new nature.new_more nature.fact.opened job.join_toast job.strongbox.stage.join job.wed.need.arch job.wed.stage.vow job.mail.text job.mail.offer job.mail.stage.deliver
  gui.settings.desc.camera vehicle.keys.engine vehicle.autoLightsOn glist.hint glist.hint_back wheel.worn_key fair.how.shoot fair.how.shoes fair.how.hammer wreck.knocked phone.route.no_marks`.split(/\s+/));
// (the steps' and the things' too, but the X on the treasure map and the litres of the bags, which are no keys)
const DESC = /^(?:steps\..+|item\.(?!treasure_map|mochila|leather_bag).+\.desc)$/;
const isKeyed = key => KEYED.has(key) || DESC.test(key);
const PART = /(\{\w+(?:, *\w+)?\})/;   // ({L}, {item, lower}: what goes in later is left as it is)
const say = s => s.split(PART).map((p, i) => (i % 2 ? p : keyProse(p))).join('');

const MODIFIER = /^(Shift|Ctrl|Alt)$/;
function walk(el, held, rows) {   // (held: Ctrl and Shift named as modifiers held with another key; rows: its numbers are a list's rows)
  for (const n of el.childNodes) {
    if (n.nodeType === 3) { const s = keyProse(n.data); if (s !== n.data) n.data = s; continue; }
    if (n.nodeName !== 'KBD') { walk(n, held, rows); continue; }
    const k = n.textContent;
    if (MODIFIER.test(k) && (held || n.nextSibling?.data?.startsWith('+'))) continue;
    const s = /^[1-9]$/.test(k) ? (rows ? k : slotKey(k)) : nameOf(k);
    if (s !== k) n.textContent = s;
  }
}
// The list again, from the texts as written (the language's, or index.html's own for a row of bare keys)
export function paintKeyTexts(root = document.getElementById('s-controls')) {
  for (const el of root?.querySelectorAll('dt, dd') || []) {
    const { i18n, i18nHtml } = el.dataset;
    if (i18n) { const s = keyProse(t(i18n)); if (el.textContent !== s) el.textContent = s; continue; }
    const html = i18nHtml ? t(i18nHtml) : (el.asWritten ??= el.innerHTML);
    el.innerHTML = html;
    if (i18nHtml) el.i18nHtml = html;   // (i18n.js applyDom: what it was made from)
    walk(el, i18nHtml === 'controls.drop', i18nHtml === 'controls.talk.keys');
  }
}
export function initKeyTexts() {
  const again = () => { setKeyed(isKeyed, say); applyDom(); paintKeyTexts(); };
  again();
  onKeysChange(again);
  onLangChange(() => paintKeyTexts());
}
