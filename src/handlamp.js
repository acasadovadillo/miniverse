// A light carried in the hand (2026-12-15): the torch (antorcha), the old copper lamp (lampara) and the clay oil lamp
// (oil_lamp) give a small warm light at the hand while it is dark (three/actors.js: one light source, reused, lent one of
// the engine's six PointLights; none by day). The other players see it: live.js sends hl (handLit) with what is in the hand.
// (the owner's play test, 2026-12-24) Nothing of it happens by itself any more: it is lit and put out on purpose, and seen.
//   · A click (the touch use button) lights it or puts it out; so does L. To light it there must be a flame: a fire, a hearth,
//     an oven or another light burning within FLAME_R, or a tinderbox in the pack (it wears a use each time; creative, always).
//   · Held, the click sets it down where the ghost shows (gather.js pickTarget only shows it then); a short click never does.
//   · The lamps burn oil while they are lit, day or night: what is left lives on the stack as s.oil, ms of burning
//     (inventory.js extraOf keeps it in chests and on the ground). The card (ui/itemfacts.js) and the hint say how much; at
//     LOW_MS it says it is running low, and empty it goes out and says so. It is filled on purpose: the click (or L) on an
//     empty lamp with a bottle in the pack pours it and lights it; the card's Fill does it from half empty down. A torch just burns.
//   · It goes out when it leaves the hand (another slot, put away, dropped) or in the water.
// Saves keep no flame: a lamp or torch comes back out. Old saves: a lamp without s.oil is an empty one.
import { ITEMS, FIRE_MS, itemNoun } from './items.js';
import { t, fmt } from './i18n.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { keys } from './input.js';
import { CHUNK } from './world/gen.js';

export const HAND_LIGHT = {
  antorcha: { intensity: 3, range: 8, color: '#ffa850' },
  lampara: { intensity: 2.2, range: 6.5, color: '#ffc070' },
  oil_lamp: { intensity: 1.6, range: 5, color: '#ffb860' },
};
export const isHandLight = id => !!id && Object.hasOwn(HAND_LIGHT, id);
export const LAMPS = new Set(['oil_lamp', 'lampara']);   // (those that burn oil)
const OIL = 'lamp_oil', TINDER = 'tinderbox';
export const TANK = FIRE_MS.oil_lamp, LOW_MS = 30 * 60e3;   // (a bottle's worth fills it; under half an hour left, it says so)
export const REFILL_BELOW = TANK / 2;   // (the card's Fill: from half empty down, a bottle tops it up)
const HOLD_S = 0.45, FLAME_R = 2.2;    // (s the click is held to set it down; m to a flame to light it at)
// (placed lights with a real flame one can light a torch or a lamp at, while they burn: not the electric street lamp, nor
// the lantern up on its post. An oil lamp set down is off once its oil is spent: scenes.js litFire)
const FLAMES = new Set(['lampara', 'antorcha', 'vela', 'candelabro', 'oil_lamp']);
// (on the phone there is no click and no L, only the use button: the words for it, as fishing.js cue)
export const phone = () => typeof document !== 'undefined' && !!document.body?.classList.contains('mobile');
let litStack = null;   // (the stack in the hand that burns)
let warned = null;     // (the stack told it has no oil: once, not every frame)

// Is the light in the hand burning now (day or night)?
export const handLit = () => !!litStack;
// The light of what is in the hand now (HAND_LIGHT's), or null: not burning, or daylight. dark: it is dark enough to give it
export function handLight(game, dark) { return dark && litStack && game.inv?.held === litStack ? HAND_LIGHT[litStack.id] : null; }

// Pour a bottle into the lamp s (the one in hand, or one in the inventory window: ui/inventory.js); false if there is none
export function pour(game, s) {
  const inv = game.inv;
  if (!(inv.count(OIL) > 0) && game.gamemode !== 'creative') {
    if (warned !== s) { warned = s; game.gather?.float(t('handlamp.no_oil', { item: ITEMS[s.id].name }), '#ffb0a0'); }
    Audio.error();
    return false;
  }
  if (game.gamemode !== 'creative') inv.remove(OIL, 1);
  s.oil = TANK; warned = null;
  inv.changed?.();
  game.gather?.float(t('handlamp.filled', { item: ITEMS[s.id].name, h: Math.round(TANK / 36e5) }), '#ffe0a0');
  return true;
}
// Hours and minutes of oil, as the card says them (ui/itemfacts.js, the same words): «5,5 h», «40 min»
const num = (v, d) => fmt.num(Math.round(v * 10 ** d) / 10 ** d, { maximumFractionDigits: d });
export const oilText = ms => (ms >= 36e5 ? t('inv.h', { n: num(ms / 36e5, ms < 36e5 * 10 ? 1 : 0) }) : t('inv.min', { n: Math.max(1, Math.round(ms / 6e4)) }));

export class HandLamp {
  constructor(game) { this.game = game; this.press = null; this.setting = false; this.low = null; }
  reset() { litStack = null; warned = null; this.press = null; this.setting = false; this.low = null; }
  get held() { const s = this.game.inv?.held; return s && isHandLight(s.id) ? s : null; }

  // ---------- the click (gather.js use) ----------
  // Pressed with a light in the hand: what it does waits for the button (update): let go soon, it lights or puts it out;
  // held, it is set down
  down() { const s = this.held; if (!s) return false; this.press = { s, t: 0 }; this.setting = false; return true; }
  // The ghost, and where gather.place puts it, only while the click is held long enough (gather.js pickTarget)
  get placing() { return this.setting; }

  // ---------- L, or a short click: light it, or put it out ----------
  toggle() {
    const g = this.game, s = this.held;
    if (!s || g.mode !== 'play' || g.busy) return false;
    if (litStack === s) { this.out(s, 'handlamp.out'); return true; }
    if (g.player?.swim) { g.gather.float(t('handlamp.wet', { item: itemNoun(s.id) }), '#ffb0a0'); Audio.error(); return true; }
    // (no flame to light it at: say so before anything is poured, so an empty lamp keeps its bottle in the pack)
    if (!this.flame(true)) { g.gather.float(t('handlamp.no_flame', { item: itemNoun(s.id) }), '#ffb0a0'); Audio.error(); return true; }
    if (LAMPS.has(s.id) && !(s.oil > 0) && !pour(g, s)) return true;   // (empty: a bottle from the pack, or nothing)
    const how = this.flame();
    litStack = s; this.low = null;
    Audio.noiseHit(900, 0.25, 0.25);
    const left = LAMPS.has(s.id) ? t('handlamp.left', { left: oilText(s.oil) }) : '';
    g.gather.float(t(how === 'tinder' ? 'handlamp.lit_tinder' : 'handlamp.lit', { item: itemNoun(s.id), left }), '#ffe0a0');
    return true;
  }
  out(s, said) {
    const g = this.game;
    litStack = null; this.low = null;
    if (said) { g.gather?.float(t(said, { item: itemNoun(s.id) }), '#ffe0a0'); Audio.noiseHit(300, 0.2, 0.25); }
  }
  // Where the flame comes from: a fire near ('fire'), the tinderbox ('tinder', a use of it), always in creative; or null.
  // ask: only whether there is one (the tinderbox is not worn; the hint and toggle, before pouring)
  flame(ask) {
    const g = this.game, p = g.player;
    if (g.gamemode === 'creative') return 'fire';
    if (p && this.fireNear(p, g.scene)) return 'fire';
    const i = g.inv.slots.findIndex(q => q?.id === TINDER);
    if (i < 0) return null;
    if (!ask) g.gather.wearOut(i);   // (a use; the last one, and it is gone: gather.js)
    return 'tinder';
  }
  // (the hint, each frame: flame(true) looked up twice a second at most, not every frame)
  flameSoon() {
    const now = this.game.time || 0;
    if (!(now - (this.askAt ?? -9) < 0.5)) { this.askAt = now; this.asked = !!this.flame(true); }
    return this.asked;
  }
  // A fire, a hearth, an oven or another light burning within FLAME_R of the player (as body.js fireNear: what glows and is
  // on), a placed light with a flame that burns (FLAMES), or another player's torch or lamp alight in their hand
  fireNear(p, sc) {
    for (const r of this.game.wildlife?.presence?.list || []) {
      const e = r.e;
      if (!r.me && e?.handLit && isHandLight(e.held) && Math.hypot(r.x - p.x, r.y - p.y) <= FLAME_R) return true;
    }
    if (!sc?.contentFor) return false;
    const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x0 = (cx + dx) * CHUNK, y0 = (cy + dy) * CHUNK;
      if (p.x < x0 - FLAME_R || p.x > x0 + CHUNK + FLAME_R || p.y < y0 - FLAME_R || p.y > y0 + CHUNK + FLAME_R) continue;
      const c = sc.contentFor(cx + dx, cy + dy);
      for (const list of [c.objects, c.flats]) if (list) for (const o of list) {
        if (o.off || !(o.glow || FLAMES.has(o.placed)) || o.placed === 'street_lamp') continue;   // (an electric street lamp lights nothing)
        if (Math.hypot(o.x - p.x, o.y - p.y) <= FLAME_R) return true;
      }
    }
    return false;
  }

  // (gather.js place, before it leaves the hand) A clay lamp set down alight goes on burning there with the oil it had, as one
  // lit with E (game.js fireAction: d.fire, its end); set down out, it is an empty one, as always
  setDown(sc, tx, ty, s) {
    if (!sc || s?.id !== 'oil_lamp' || litStack !== s || !(s.oil > 0)) return;
    const grid = sc.kind === 'grid', d = grid ? sc.state : sc.delta?.(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true);
    if (!d) return;
    (d.fire ||= {})[`${tx},${ty}`] = Date.now() + Math.min(2 * TANK, s.oil);
    delete s.oil;
    if (grid) sc.touched?.(); else sc.touchAround?.(tx, ty);
  }

  // ---------- each frame ----------
  update(dt) {
    const g = this.game, s = g.inv?.held;
    // (the click: let go soon, light or put out; held, the ghost shows and letting go sets it down)
    const P = this.press;
    if (P) {
      if (s !== P.s || g.mode !== 'play' || g.build?.on) { this.press = null; this.setting = false; }
      else if (keys.use) { P.t += dt; if (!this.setting && P.t >= HOLD_S) { this.setting = true; Audio.blip?.(); } }
      else {
        this.press = null;
        if (this.setting) {
          const n = P.s.n;
          g.gather.place(P.s.id); this.setting = false;
          if (litStack === P.s && (P.s.n !== n || !g.inv.slots.includes(P.s))) this.out(P.s, null);   // (the one set down was the one alight: the rest in the hand are out)
        }
        else this.toggle();
      }
    }
    const L = litStack;
    if (!L) return;
    // (out of the hand, it goes out: put away or swapped, a word; set down, dropped or used up, none)
    if (s !== L) { this.out(L, g.inv.slots.includes(L) ? 'handlamp.stowed' : null); return; }
    if (g.player?.swim) { this.out(L, 'handlamp.wet_out'); return; }
    if (!LAMPS.has(L.id) || g.gamemode === 'creative') return;
    L.oil = Math.max(0, (L.oil || 0) - dt * 1000);
    if (L.oil <= 0) {
      this.out(L, null);
      hud.toast(t(g.inv.count(OIL) > 0 ? (phone() ? 'handlamp.dry_refill_tap' : 'handlamp.dry_refill') : 'handlamp.dry', { item: itemNoun(L.id) }), 'warn');
      Audio.noiseHit(300, 0.2, 0.25);
    } else if (L.oil < LOW_MS && this.low !== L) { this.low = L; hud.toast(t('handlamp.low', { item: itemNoun(L.id), left: oilText(L.oil) }), 'warn'); }
  }

  // ---------- the hint with a light in the hand: what the click does, and the oil ----------
  hint() {
    const g = this.game, s = this.held;
    if (!s || g.mode !== 'play' || g.busy || g.build?.on || !g.player || g.player.swim) return '';
    if (this.setting) return '';   // (setting it down: gather's own words, where it goes)
    const it = itemNoun(s.id), lamp = LAMPS.has(s.id), oil = Math.max(0, s.oil || 0);
    const act = litStack === s ? (lamp ? t('handlamp.do.out_oil', { item: it, left: oilText(oil) }) : t('handlamp.do.out', { item: it }))
      : !lamp ? t('handlamp.do.light', { item: it })
      : oil > 0 ? t('handlamp.do.light_oil', { item: it, left: oilText(oil) })
      : g.inv.count(OIL) > 0 ? t(this.flameSoon() ? 'handlamp.do.fill' : 'handlamp.do.fill_noflame', { item: it }) : t('handlamp.do.empty', { item: it });
    return t('handlamp.do.hold', { act });
  }
}
