// Firearms (ROADMAP FASE 4 «Armas de fuego» and «Armería»; ?armas=0, opciones.js: no gun sold, no gun counter built, and a gun
// left in a save does nothing in the hand). Two long guns (items.js, the flag gun) and their ammunition (ammo):
//   hunting rifle  a bolt action: five cartridges, one shot each 1.1 s, far and exact (a slight drop with the distance)
//   shotgun        a double barrel: two shells, nine pellets each in a cone, short and spread; the pellets weaken with the distance
// Aimed as the bow is (archery.js aim: the crosshair in first person, the cursor in third, ahead with neither), but the shot is a
// ray, marched a metre at a time with its drop, against the same things an arrow meets: the animals' bodies by their parts (an
// arrow's damage and zone: hunt.js shot), the creatures (combat.js shot), a rabbit (fauna2.js shot), the walls, the roofs, the
// trunks and the ground (archery.js hit). Never a person nor a child: people are never in the list (brawl.js is the only
// way to hurt one). Recoil: each shot spreads the next a little, until it settles; moving spreads it, crouching steadies it,
// pain and a hurt arm shake it (wounds.js aimShake). A gun not full loads itself, a round after another at the gun's pace, after
// a few quiet seconds in the hand (TOP_UP_S), or at once when it is empty or the button is pressed with it empty; a press while
// loading fires what is already in. A guest's hit on an animal counts within 60 m only (hunt.js hitBy, as an arrow's).
// Loud: heard far by the wild animals (they flee from it: hunt.js scare; presence.js noise, also the horses' startles,
// horselife.js) and by the other players (net 'gunshot'). The neighbours notice: in or near the village, a shot heard by any of
// them is a crime (law.js 'gunfire'), and one that passes close to a person, anywhere, a grave one (wanted at once).
// Carrying one in the village needs the weapons licence (licences.js). The gun counter, built with B › Outside at a workbench
// (three/gunshop3d.js), is Bruno's gun shop (economy.js SHOPS.gunsmith): it sells only to who holds the weapons licence (once
// the law office issues them, law.js counts) and never to a child. Per player: what is loaded is kept in save.firearms
// ({ rifle: n, shotgun: n }); nothing of the world changes.
//   firearms.press() (gather.js use), firearms.reload(), firearms.reloadKey() (R: main.js rotate), firearms.craftWhy() (crafting.js), firearms.target(p, held, def), firearms.counterAction(o, pick) (game.js)
// What is seen of a shot (?armas=0: none of it): shots counts them (three/fx.js: the muzzle flash, a borrowed light and a puff
// of smoke at the gun's tip), camKick the camera's kick up (three/engine.js, easing back; off with the camera shake setting)
// and aimK the gun raised to the shoulder (three/actors.js hold) while the button is held and a moment after a shot
import { ITEMS } from './items.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { PREY, zoneOf } from './hunt.js';
import { distOf, nearX, wrapX, WATER_Y } from './world/planet.js';
import { aimCenter } from './camera.js';
import { keys } from './input.js';
import { apagada } from './opciones.js';
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { waterY } from './world/rivers.js';

export const ARMS_ON = !apagada('armas');
// mag: rounds in it; cycle: s between two shots; reload: s to load it all; range: m; pellets per shot; spread: rad (each
// pellet's cone, or the rifle's own error); dmg: per pellet, as an arrow's (hunt.js ARROW_MAX 6 at most, by the host); mob: per
// pellet against a creature; loud: presence.js noise (a bark is 1.5); scare: m within which the wild animals bolt; kick: rad of
// spread one shot adds to the next (it settles at KICK_BACK a second); cam: rad the camera kicks up
export const GUNS = {
  rifle: { k: 'rifle', item: 'hunting_rifle', ammo: 'rifle_cartridge', mag: 5, cycle: 1.1, reload: 3, range: 160, pellets: 1, spread: 0.003, dmg: 6, mob: 14, loud: 3, scare: 110, kick: 0.04, cam: 0.03 },
  shotgun: { k: 'shotgun', item: 'shotgun', ammo: 'shotgun_shell', mag: 2, cycle: 0.3, reload: 2, range: 40, pellets: 9, spread: 0.05, dmg: 1.2, mob: 2.5, loud: 2.6, scare: 80, kick: 0.07, cam: 0.045 },
};
const BV = 400, GRAV = 9.8, STEP = 1;            // the bullet's speed (m/s) for the aim, the drop, the march
const DROP = GRAV * STEP / (BV * BV);           // what the direction bends down each step
const MOVE_SPREAD = 0.025, CROUCH_K = 0.6, KICK_BACK = 0.12, KICK_MAX = 0.12, TOP_UP_S = 3, FALL_K = 0.25;
// (the camera's kick: at most CAM_MAX rad, easing back at CAM_BACK /s; the shoulder pose: AIM_HOLD s after a shot, eased in
// and out at AIM_EASE /s)
const CAM_MAX = 0.1, CAM_BACK = 9, AIM_HOLD = 1.6, AIM_EASE = 10;
const HEAR_PEOPLE = 45, AIMED_NEAR = 1.6, CRIME_GAP = 10, SAY_GAP = 20;
export const GUNFIRE = { village: 60, aimed: 300 };   // the fines (law.js crime 'gunfire': lawrules.js)
export const COUNTER_ID = 'gun_counter';
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const childP = p => !!(p && (p.kid || p.child || p.look?.child || p.look?.age === 'child'));
const P = [0, 0, 0], D = [0, 0, 0];             // (the march's point and direction: reused)

export class Firearms {
  constructor(game) { this.game = game; this.on = ARMS_ON; this.raw = undefined; this.hits = new Map(); this.start = [0, 0, 0]; this.shots = 0; this.clear(); }
  clear() { this.loaded = { rifle: 0, shotgun: 0 }; this.cool = 0; this.kick = 0; this.last = -Infinity; this.reloading = null; this.crimeAt = -Infinity; this.sayAt = -Infinity; this.camKick = 0; this.aimK = 0; }
  reset(save) {
    this.clear();
    const s = save?.firearms;
    this.raw = s;
    if (!this.on || !isMap(s)) return;
    for (const k in GUNS) if (Number.isFinite(s[k])) this.loaded[k] = Math.max(0, Math.min(GUNS[k].mag, Math.round(s[k])));
  }
  save(out) {
    if (!this.on) { if (this.raw !== undefined) out.firearms = this.raw; return; }
    if (this.loaded.rifle || this.loaded.shotgun) out.firearms = { ...this.loaded };
  }
  onEnd() { this.clear(); }
  // The gun in the hand (GUNS[k]), or null
  gun() {
    if (!this.on) return null;
    const k = ITEMS[this.game.inv?.held?.id]?.gun;
    return GUNS[k] || null;
  }
  ammo(G) { const inv = this.game.inv; return inv.infinite ? Infinity : inv.count(G.ammo); }
  isChild() { const g = this.game; return childP(g.player) || !!g.view3d?.actors?.player?.person?.kid; }

  // What the hint says with a gun in the hand
  target(p, held, def) {
    if (!def?.gun) return null;
    const G = this.gun();
    if (!G) return { tile: null, ok: false, label: t('guns.off') };
    const n = this.loaded[G.k], a = this.ammo(G), have = a === Infinity ? '∞' : a;
    if (this.reloading) return { tile: null, ok: true, label: t('guns.reloading', { n, mag: G.mag }) };
    // (R as written: the hint says it as the player has it, ui/hud.js hint)
    if (!n) return { tile: null, ok: !!a, label: a ? t('guns.reload', { have }) : t('guns.no_ammo') };
    return { tile: null, ok: true, label: n < G.mag && a ? t('guns.fire_reload', { n, mag: G.mag, have, key: 'R' }) : t('guns.fire', { n, mag: G.mag, have }) };
  }
  // The button with a gun in the hand (gather.js use)
  press() {
    const g = this.game, p = g.player, G = this.gun();
    if (!G || !p || g.mode !== 'play' || g.busy || p.pose || p.swim || this.cool > 0) return;
    if (this.isChild()) { g.gather.float(t('guns.child'), '#ffb0a0'); Audio.error(); return; }
    if (!this.loaded[G.k]) { if (!this.reload()) { Audio.tick?.(); g.gather.float(t('guns.no_ammo'), '#ffb0a0'); } return; }
    this.reloading = null;
    this.fire(G);
  }
  // Load the gun in the hand, a round after another (update). Whether it began
  reload() {
    const G = this.gun();
    if (!G || this.reloading || this.loaded[G.k] >= G.mag || !this.ammo(G)) return false;
    this.reloading = { k: G.k, t: 0 };
    Audio.clink();
    return true;
  }
  // R with a gun in the hand (main.js rotate, not in build mode): load it now, also half empty. Whether the key was the gun's
  reloadKey() {
    const g = this.game, p = g.player, G = this.gun();
    if (!G || !p) return false;
    if (g.mode !== 'play' || g.busy || hud.dialogOpen || p.pose || p.swim || this.reloading || this.loaded[G.k] >= G.mag) return true;
    if (this.isChild()) { g.gather.float(t('guns.child'), '#ffb0a0'); Audio.error(); return true; }
    if (!this.reload()) { Audio.tick?.(); g.gather.float(t('guns.no_ammo'), '#ffb0a0'); }
    return true;
  }
  // Why a gun or its ammunition cannot be made at the anvil ('': it can; recipes.js licence): as at Bruno's counter
  craftWhy() {
    if (this.isChild()) return t('guns.child');
    const g = this.game, L = g.licences;
    return L?.counts && !L.has('weapons') && !g.admin && g.gamemode !== 'creative' ? t('guns.craft_licence') : '';
  }
  update(dt) {
    if (!this.on) return;
    const g = this.game, G = this.gun();
    if (this.cool > 0) this.cool -= dt;
    if (this.kick > 0) this.kick = Math.max(0, this.kick - KICK_BACK * dt);
    if (this.camKick > 0) this.camKick = this.camKick < 1e-4 ? 0 : this.camKick * Math.exp(-CAM_BACK * dt);
    const p = g.player, aim = !!(G && p && g.mode === 'play' && !this.reloading && !p.swim && !p.mount && !g.vehicles?.seat && (keys.use || g.time - this.last < AIM_HOLD));
    if (aim || this.aimK > 0) this.aimK = aim ? Math.min(1, this.aimK + AIM_EASE * dt) : Math.max(0, this.aimK - AIM_EASE * dt);
    if (!G || !p) { this.reloading = null; return; }
    const R = this.reloading;
    if (R) {
      if (R.k !== G.k || g.mode !== 'play' || g.player.swim) { this.reloading = null; return; }
      R.t += dt;
      const each = G.reload / G.mag;
      while (R.t >= each && this.loaded[G.k] < G.mag && this.ammo(G)) {
        R.t -= each;
        if (!g.inv.infinite) g.inv.remove(G.ammo, 1);
        this.loaded[G.k]++;
        Audio.clink();
      }
      if (this.loaded[G.k] >= G.mag || !this.ammo(G)) { this.reloading = null; g.onSave?.(); }
    } else if (this.loaded[G.k] < G.mag && g.time - this.last > TOP_UP_S && this.cool <= 0 && this.ammo(G)) this.reload();   // (a quiet moment: topped up)
  }

  // ---------- the shot ----------
  fire(G) {
    const g = this.game, p = g.player, sc = g.scene, A = g.archery;
    if (!sc || !A) return;
    this.loaded[G.k]--; this.cool = G.cycle; this.last = g.time;
    g.pad?.rumble?.(G.k === 'shotgun' ? 0.5 : 0.4, 0.35, 90);   // (?mando: the kick, short and weak)
    const { d, from } = A.aim(p, BV), start = this.start;
    // (with no crosshair and no cursor the bow lobs a little upwards: a gun is held level)
    if (!aimCenter() && !g.mouse?.in) { const l = Math.hypot(d[0], d[2]) || 1; d[0] /= l; d[1] = 0; d[2] /= l; }
    // (from the point of the aiming ray beside the shooter: in first person, the eye; over the shoulder, past the camera, so
    // nothing between the camera and the shooter is hit)
    const ph = (g.view3d.groundY?.(sc, p.x, p.y) || 0) + (p.crouch ? 0.75 : 1.15) + (p.z || 0);
    const s0 = Math.max(0, (p.x - from[0]) * d[0] + (ph - from[1]) * d[1] + (p.y - from[2]) * d[2]);
    for (let i = 0; i < 3; i++) start[i] = from[i] + d[i] * s0;
    const sh = g.combat?.survival ? g.combat.wounds?.aimShake() || 0 : 0;
    const moving = Math.hypot(p.vx || 0, p.vy || 0) > 0.5;
    const err = (G.k === 'rifle' ? G.spread : 0) * (p.crouch ? CROUCH_K : 1) + (moving ? MOVE_SPREAD : 0) + this.kick + sh * 0.5;
    const targets = A.targets(), gy = (x, y) => A.ground(x, y), hits = this.hits;
    hits.clear();
    let reach = 0;
    for (let i = 0; i < G.pellets; i++) {
      // (the rifle: its error only; the shotgun: each pellet in its cone, and the error on top)
      const cone = G.pellets > 1 ? G.spread : 0, a = Math.random() * Math.PI * 2, r = (cone + err) * Math.sqrt(Math.random());
      const ex = Math.cos(a) * r, ey = Math.sin(a) * r, hl = Math.hypot(d[0], d[2]) || 1;
      D[0] = d[0] - d[2] / hl * ex - d[0] * d[1] / hl * ey; D[1] = d[1] + hl * ey; D[2] = d[2] + d[0] / hl * ex - d[2] * d[1] / hl * ey;
      const l = Math.hypot(D[0], D[1], D[2]) || 1; D[0] /= l; D[1] /= l; D[2] /= l;
      const h = this.trace(start, G.range, sc, targets, gy);
      if (!h) { reach = Math.max(reach, G.range); continue; }
      reach = Math.max(reach, h.t);
      if (!h.e) { g.gather.chips(h.at[0], h.at[2], h.kind, G.pellets > 1 ? 2 : 6); continue; }
      const k = Math.max(FALL_K, 1 - h.t / G.range * (G.pellets > 1 ? 1 : 0.2));
      const was = hits.get(h.e);
      if (was) { was.dmg += G.dmg * k; was.mob += G.mob * k; } else hits.set(h.e, { dmg: G.dmg * k, mob: G.mob * k, at: h.at, d: [D[0], D[1], D[2]] });
    }
    for (const [e, q] of hits) this.strike(e, q);
    hits.clear();
    if (!g.inv.infinite) g.gather.wearOut();
    g.combat?.exert?.(0.05);
    this.kick = Math.min(KICK_MAX, this.kick + G.kick);
    this.camKick = Math.min(CAM_MAX, this.camKick + G.cam); this.shots++;
    this.bang(1);
    this.loud(G, p.x, p.y);
    if (sc === g.world) {
      g.live?.net?.send({ t: 'gunshot', x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, k: G.k });
      this.noticed(d, Math.min(reach, G.range));
    }
    if (!this.loaded[G.k] && this.ammo(G)) this.reload();   // (empty: straight to loading it)
  }
  // Where the ray from o (D, the direction: bent down as it goes) first meets something, within range: { e, t, at } (an animal or
  // a creature), { kind, t, at } (a wall, a roof, a trunk, the ground, water) or null
  trace(o, range, sc, targets, gy) {
    const g = this.game, A = g.archery, world = sc === g.world;
    P[0] = o[0]; P[1] = o[1]; P[2] = o[2];
    for (let s = 0; s < range; s += STEP) {
      const L = Math.min(STEP, range - s);
      let best = null, near = L;
      for (const q of targets) {
        const tt = A.meets(null, q, P, D, near);
        if (tt !== null && tt <= near) { near = tt; best = q[0]; }
      }
      const solid = A.hit(sc, P, D, near, gy);
      if (solid !== null && solid < near) return { kind: 'stone', t: s + solid, at: [P[0] + D[0] * solid, P[1] + D[1] * solid, P[2] + D[2] * solid] };
      if (best) return { e: best, t: s + near, at: [P[0] + D[0] * near, P[1] + D[1] * near, P[2] + D[2] * near] };
      const x = P[0] + D[0] * L, h = P[1] + D[1] * L, y = P[2] + D[2] * L, ground = gy(x, y);
      if (world && h <= waterY(x, y) && sc.water?.(x, y)) return { kind: 'water', t: s + L, at: [x, h, y] };
      if (h <= ground) return { kind: 'dirt', t: s + L, at: [x, ground, y] };
      P[0] = world ? wrapX(x) : x; P[1] = h; P[2] = y;
      D[1] -= DROP;
      const l = Math.hypot(D[0], D[1], D[2]) || 1; D[0] /= l; D[1] /= l; D[2] /= l;
    }
    return null;
  }
  // What was hit, with all of its pellets: an animal by where (its zone, as an arrow's: hunt.js shot), a creature, a rabbit
  strike(e, q) {
    const g = this.game, dmg = Math.max(1, Math.round(q.dmg));
    if (e.small && g.fauna2?.huntable(e)) { g.fauna2.shot(e, dmg); return; }
    if (PREY[e.type]) {
      const gy = g.view3d.groundY?.(g.scene, e.x, e.y) || 0;
      g.hunt.shot(e, dmg, zoneOf(e, q.at, gy, dmg, q.d), false);
    } else { g.combat.shot(e, Math.max(1, Math.round(q.mob))); g.gather.chips(e.x, e.y, 'stone', 4); }
  }
  // The report: loud and close (k 1), or far off (another player's: k by the distance)
  bang(k, far = false) {
    if (!(k > 0.02)) return;
    Audio.noiseHit(far ? 260 : 700, far ? 0.6 : 0.3, Math.min(0.9, 0.9 * k), 'lowpass');
    if (!far) { Audio.noiseHit(2600, 0.06, 0.5 * k, 'highpass'); setTimeout(() => Audio.noiseHit(180, 0.5, 0.25 * k, 'lowpass'), 90); }
  }
  // Heard by the wild animals (and the horses: presence.js noise → horselife.js); those near bolt (whoever runs the world)
  loud(G, x, y) {
    const g = this.game;
    if (g.scene !== g.world) return;
    g.wildlife?.noise?.(x, y, G.loud, Infinity);
    if (g.live?.guest || !g.wildlife?.list) return;
    for (const w of g.wildlife.list) if (distOf(w.x, w.y, x, y) < G.scare) g.hunt.scare(w, [x, y]);
  }
  // (another player's shot, net 'gunshot') Heard here by the distance; whoever runs the world makes the animals near it bolt
  heard(m, peer) {
    const g = this.game, p = g.player, G = GUNS[m.k] || GUNS.rifle;
    if (!this.on || ![m.x, m.y].every(Number.isFinite)) return;
    if (p && g.scene === g.world) { const d = distOf(p.x, p.y, m.x, m.y); this.bang(Math.max(0, 1 - d / 400) * 0.8, d > 30); }
    if (g.live?.guest || !peer?.entity || peer.sc !== 'world' || distOf(peer.entity.x, peer.entity.y, m.x, m.y) > 24) return;
    for (const w of g.wildlife?.list || []) if (distOf(w.x, w.y, m.x, m.y) < G.scare) g.hunt.scare(w, [m.x, m.y]);
  }
  // The neighbours notice: one the shot passed close to (anywhere), else (in or near the village) whoever heard it
  noticed(d, reach) {
    const g = this.game, p = g.player, S = g.stealth, hl = Math.hypot(d[0], d[2]) || 1, ux = d[0] / hl, uy = d[2] / hl;
    let aimed = null, heard = null, hd = Infinity;
    for (const [id, n] of S?.watchers?.() || []) {
      const dx = nearX(n.x, p.x) - p.x, dy = n.y - p.y, dist = Math.hypot(dx, dy), along = dx * ux + dy * uy;
      if (along > 0 && along < reach + 1 && Math.abs(dx * uy - dy * ux) < AIMED_NEAR) aimed = aimed || [id, n];
      if (dist < HEAR_PEOPLE && dist < hd) { hd = dist; heard = [id, n]; }
    }
    const who = aimed || heard;
    if (!who) return;
    const near = !!aimed || !!g.licences?.near?.(p.x, p.y), name = PEOPLE[who[0]]?.name || '';
    g.talk?.gesture?.(who[1], 'flinch');
    if (g.time - this.sayAt > SAY_GAP || aimed) { this.sayAt = g.time; g.social?.say(who[1], t(aimed ? 'guns.npc_aimed' : near ? 'guns.npc_village' : 'guns.npc_heard'), { name }); }
    if (!near || g.gamemode !== 'survival' || g.time - this.crimeAt < CRIME_GAP) return;
    if (g.law?.crime('gunfire', { x: p.x, y: p.y, n: aimed ? GUNFIRE.aimed : GUNFIRE.village })) {
      this.crimeAt = g.time;
      hud.toast(t(aimed ? 'guns.crime_aimed' : 'guns.crime_village'), 'warn');
    }
  }

  // ---------- the gun counter (game.js action) ----------
  counterAction(o, pick) {
    if (!this.on || this.game.scene !== this.game.world) return null;
    return { text: t('guns.counter'), run: () => this.openCounter(), alt: pick };
  }
  // Bruno's guns: only with the weapons licence (while the law office issues them), never to a child
  openCounter() {
    const g = this.game, L = g.licences;
    if (this.isChild()) { hud.toast(t('guns.child')); Audio.error(); return false; }
    if (g.law?.jailed) return false;
    if (L?.counts && !L.has('weapons') && !g.admin && g.gamemode !== 'creative') { hud.toast(t('guns.need_licence')); Audio.error(); return false; }
    g.onShop?.('gunsmith');
    return true;
  }
}
