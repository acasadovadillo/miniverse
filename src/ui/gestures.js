// The gestures' ring (the owner's controls, 2026-12-12): Alt held on foot opens a ring like the vehicle's menu (vehiclewheel.js,
// the same look and picking: the mouse as a stick, a click or the letting go of Alt picks, a right click or Esc closes it) with
// the body's gestures (social.js emote: seen by the others as any). Y and a right click still greet as ever.
import { VehicleWheel } from './vehiclewheel.js';
import { hud } from './hud.js';

export const GESTURES = ['wave', 'nod', 'shrug', 'point', 'hips', 'fist', 'dismiss', 'think', 'cross'];

export class Gestures extends VehicleWheel {
  get entries() {
    const g = this.game;
    return GESTURES.map(k => ({ id: k, label: `gestures.${k}`, run: () => { if (g.player && g.social?.canEmote?.(g.player)) g.social.emote(g.player, k); } }));
  }
  can() { const g = this.game, p = g.player; return g.mode === 'play' && !!p && !g.vehicles?.seat && !p.mount && !hud.asking && !hud.dialogOpen && !document.hidden; }
  ctx() { return null; }
  // Alt pressed: open; let go: the one marked, or nothing
  hold(on) {
    if (on) return this.show({ title: 'gestures.title', entries: this.entries });
    if (!this.isOpen) return false;
    if (this.sel >= 0) return this.pick(this.sel);
    this.cancel();
    return false;
  }
}
