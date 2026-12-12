// Survival, after S7: the player can catch a cold too. From a neighbour who has one (folkstate.js sickOf) standing close,
// or from a long chill (core under CHILL_C for CHILL_MIN minutes). It incubates INCUBATE_H real hours, then lasts
// SICK_H real hours of being up and about: lying in a bed it goes twice as fast, and with the warm buff of a hot dish
// (nutrition.js) half as fast again. Meanwhile: less stamina (capK), worse sleep (sleepK), the mind's 'sick' reason, a
// sneeze or a cough now and then, and the neighbours remark it (remarks 'coughing').
// Contract: Cold(game) on combat.cold; update(dt); state() '' | 'incubating' | 'sick'; capK(); sleepK(); save(); reset(s);
// clear(); infect(why)
import { t } from './i18n.js';
import { sickOf } from './folkstate.js';

const INCUBATE_H = 6, SICK_H = 36, NEAR_M = 2.5, CATCH_MIN = 0.04, CHILL_C = 35.5, CHILL_MIN = 20, CHILL_CATCH = 0.3;
const IMMUNE_H = 72;   // after one, none for this long

export class Cold {
  constructor(game) { this.game = game; this.clear(); }
  clear() { this.inc = 0; this.left = 0; this.immune = 0; this.chill = 0; this.t = 0; this.sneeze = 120; }
  save() { return (this.inc || this.left || this.immune) ? { i: Math.round(this.inc), l: Math.round(this.left), m: Math.round(this.immune) } : null; }
  reset(s) { this.clear(); if (s) { this.inc = s.i || 0; this.left = s.l || 0; this.immune = s.m || 0; } }
  state() { return this.left > 0 ? 'sick' : this.inc > 0 ? 'incubating' : ''; }
  capK() { return this.left > 0 ? 0.8 : 1; }
  sleepK() { return this.left > 0 ? 0.85 : 1; }
  infect() { if (!this.inc && !this.left && !this.immune) this.inc = INCUBATE_H * 3600; }
  update(dt) {
    const g = this.game, p = g.player;
    if (!g.combat?.survival || !p) return;
    if (this.immune > 0) this.immune = Math.max(0, this.immune - dt);
    if (this.inc > 0 && (this.inc -= dt) <= 0) { this.inc = 0; this.left = SICK_H * 3600; g.gather?.float(t('cold.start'), '#c8d8ff'); }
    if (this.left > 0) {
      const bed = p.pose?.kind === 'lie', warm = g.combat.nutri?.buff?.('warm');
      this.left -= dt * (bed ? 2 : 1) * (warm ? 1.5 : 1);
      if (this.left <= 0) { this.left = 0; this.immune = IMMUNE_H * 3600; g.gather?.float(t('cold.over'), '#a8f0ff'); }
      else if ((this.sneeze -= dt) <= 0) { this.sneeze = 90 + Math.random() * 240; g.gather?.float(t(Math.random() < 0.5 ? 'cold.sneeze' : 'cold.cough'), '#e0e0e0'); }
    }
    if ((this.t -= dt) > 0) return;
    this.t = 60;
    // once a minute: someone ill close by, or the chill
    const day = g.days?.realDay;
    if (Number.isFinite(day) && g.scene === g.world) for (const n of g.neighbors?.people || []) {
      if (n.hidden || Math.hypot(n.x - p.x, n.y - p.y) > NEAR_M || !sickOf(n.id, day)) continue;
      if (Math.random() < CATCH_MIN) this.infect();
      break;
    }
    const core = g.combat.wounds?.temp?.core ?? 37;
    this.chill = core < CHILL_C ? this.chill + 1 : 0;
    if (this.chill >= CHILL_MIN) { this.chill = 0; if (Math.random() < CHILL_CATCH) this.infect(); }
  }
}
