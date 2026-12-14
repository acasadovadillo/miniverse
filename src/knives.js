// Knives (ROADMAP FASE 4 «Combate y ley: Cuchillos»; ?cuchillos=0: none is made at the anvil nor sold by Bruno, and nothing here
// changes a thing: a knife left in a save is then one more weapon, as the sword). Two of them (items.js, the flag knife): the
// hunting knife and the kitchen knife. In the hand, a quick, short stab in the melee (combat.js, hunt.js): faster than the
// sword's cut, weaker and of shorter reach, each blow tiring as any (needs.js RATES.blow). Carried anywhere in the bag, the
// tool of the field's work: a carcass gutted in half the time of the bare hands (carry.js gut) and, in the hand, a bush's
// fibre cut at one go (gather.js). They wear as the tools do (gather.js wearOut) and are mended at the anvil with iron.
// Who may be hit is what it always was: animals that are not somebody else's and the creatures; never a person or a child
// (the fists are for people: brawl.js, which never takes what is in the hand)
import { ITEMS } from './items.js';
import { apagada } from './opciones.js';

export const KNIVES_ON = !apagada('cuchillos');
// cool: s between two stabs (the sword's cut: 0.38); reach: m to what it can hit in front (the sword: 1.6 at a creature,
// 1.8 at an animal); gut: s to gut a carcass with it (the bare hands: carry.js GUT_S, 6)
export const KNIFE = {
  hunting_knife: { cool: 0.26, reach: 1.25, gut: 3 },
  kitchen_knife: { cool: 0.24, reach: 1.1, gut: 4 },
};
// The knife's numbers of what is in the hand (an id), or null: no knife, or the switch off
export const knifeOf = id => (KNIVES_ON && id && ITEMS[id]?.knife && KNIFE[id]) || null;
// The best knife carried, for the field's work (the quickest to gut with): { slot, k }, or null. Only the slots in use (the
// backpack's when it is on), as everything that counts what you carry
export function bestKnife(inv) {
  if (!KNIVES_ON || !inv?.slots) return null;
  let best = null;
  for (let i = 0, n = Math.min(inv.cap ?? inv.slots.length, inv.slots.length); i < n; i++) {
    const s = inv.slots[i], k = s && knifeOf(s.id);
    if (k && (!best || k.gut < best.k.gut)) best = { slot: i, k };
  }
  return best;
}
