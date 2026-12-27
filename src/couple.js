// A kiss and a hug for the couple (the user, 2026-12-27: «a way to kiss and hug your partner, with a button, a pink heart, when
// you are close to them»). Your partner is another player with whom you have a child, are expecting one or are married (social.js
// isPartner): never a neighbour, never a child.
//
// The heart: close to them (NEAR), in front, both on foot with nothing in the arms, a round pink heart floats beside them, on a
// computer (its key, Y) and on a phone (tapped) alike. Pressed and let go, a kiss; held for HOLD, a hug (its ring fills). While
// it shows, Y does this and not the greeting (social.js press); a few steps away Y greets as ever.
//
// Two bodies: whoever presses asks the other's game ('hug' with q: the middle point between the two, the way between them), which
// says yes by itself if they are standing there with nothing to do, or no, and why (then they are told somebody wants a kiss, and
// can press their own heart). On the yes, each game takes its own player to its place, GAP apart and face to face, and plays the
// gesture (three/actors.js EMOTES kiss, hug), which goes to everyone with the state, as any other. Moving ends it at once for
// both ('hug' with x). In first person the camera goes behind meanwhile, and back.
//
// It is good company: the mind's moment 'loved' and less stress (mind.js), in survival.
// Contract: Couple(game).update(dt) (a system); target, the partner by you, or null; press(src), release(src), cancel() → true
// if the press is this one's; start(kind); on, the embrace going on, or null; heard(conn, peer, m).
import { t } from './i18n.js';
import { CAM } from './camera.js';
import { Profile } from './accounts.js';
import { nearX } from './world/planet.js';
import { keys } from './input.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { keyLabel } from './keymap.js';

export const KINDS = ['kiss', 'hug'];              // (by index in the message: append only)
export const LASTS = { kiss: 2.8, hug: 3.4 };      // s, as their rows in EMOTES
export const GAP = { kiss: 0.37, hug: 0.31 };      // tiles between the two, held
const NEAR = 1.9, FAR = 2.3;                       // tiles: the heart comes, and goes (a little farther, so it does not blink)
const FRONT = Math.cos(70 * Math.PI / 180), TOUCH_R = 0.9;   // (in front; closer than this, wherever they are)
const HOLD = 0.4, STEP_S = 0.45, WAIT_S = 2.5, ASK_R = 3;    // s held for a hug; s to get into place; s waiting for the answer; tiles
const TELL_GAP = 6;                                // s: «wants to kiss you», at most this often

const CSS = `
#couple-btn { position: fixed; left: 0; top: 0; z-index: 9; width: 54px; height: 54px; margin: -27px 0 0 -27px; padding: 0; border: 0; border-radius: 50%; background: rgba(20, 10, 16, .55); box-shadow: 0 0 0 1px rgba(255, 160, 195, .5), 0 3px 12px rgba(0, 0, 0, .4);
  color: #ff6fa3; cursor: pointer; touch-action: none; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; opacity: 0; visibility: hidden; transition: opacity .15s, visibility 0s linear .15s; }
#couple-btn.on { opacity: 1; visibility: visible; transition: opacity .15s, visibility 0s; }
#couple-btn .h { position: absolute; left: 13px; top: 14px; width: 28px; height: 28px; fill: #ff6fa3; filter: drop-shadow(0 1px 2px rgba(120, 10, 60, .8)); }
#couple-btn .r { position: absolute; left: 0; top: 0; width: 54px; height: 54px; transform: rotate(-90deg); fill: none; stroke: #ffb3cf; stroke-width: 4; stroke-linecap: round; }
#couple-btn .k { position: absolute; left: -6px; top: -4px; min-width: 20px; height: 20px; border-radius: 5px; background: #fff; color: #1a1216; font: 700 13px/20px var(--font-ui, sans-serif); }
#couple-btn .t { position: absolute; left: 62px; top: 50%; transform: translateY(-50%); display: grid; gap: 1px; text-align: left; white-space: nowrap; font: 600 14px/1.25 var(--font-ui, sans-serif); color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, .9), 0 0 8px rgba(0, 0, 0, .6); pointer-events: none; }
#couple-btn .t small { font-size: 12px; font-weight: 500; color: #ffd3e2; }
#couple-btn.wants .h { animation: couple-beat .8s ease-in-out infinite; }
@keyframes couple-beat { 0%, 100% { transform: scale(1); } 35% { transform: scale(1.22); } }
body.mobile #couple-btn .k { display: none; }
body.touch-idle #couple-btn { opacity: 0; pointer-events: none; }
body:not(.playing) #couple-btn { display: none; }`;

export class Couple {
  constructor(game) {
    this.game = game;
    this.target = null;     // { conn, peer, e }: your partner, by you
    this.on = null;         // { k, t, conn, e, x, y, x0, y0, ux, uy, first }: the embrace going on
    this.asked = null;      // { k, conn, until }: waiting for the other's game
    this.hold = null;       // { src, t }: the heart pressed
    this.wants = 0;         // until when the heart beats: they wanted one and you were busy
    this.v = null;
    if (typeof document === 'undefined' || Profile.server) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const b = this.btn = document.createElement('button');
    b.id = 'couple-btn'; b.type = 'button'; b.tabIndex = -1;
    b.innerHTML = '<svg class="r" viewBox="0 0 54 54"><circle cx="27" cy="27" r="25" pathLength="100" stroke-dasharray="0 100"/></svg><svg class="h" viewBox="0 0 24 24"><path d="M12 21.2C5.2 15.7 2 12.3 2 8.4 2 5.4 4.3 3.2 7.1 3.2c1.9 0 3.8 1 4.9 2.8 1.1-1.8 3-2.8 4.9-2.8C19.7 3.2 22 5.4 22 8.4c0 3.9-3.2 7.3-10 12.8z"/></svg><i class="k" style="font-style:normal">Y</i><span class="t"><b></b><small></small></span>';
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch { /* (a pointer not live any more) */ } this.press('touch'); });
    b.addEventListener('pointerup', e => { e.preventDefault(); this.release('touch'); });
    b.addEventListener('pointercancel', () => this.cancel());
    b.addEventListener('contextmenu', e => e.preventDefault());
    document.body.append(b);
  }
  reset() { this.stop(false); this.target = this.asked = this.hold = null; this.wants = 0; this.paint(); }

  // ---------- who ----------
  // Standing with nothing to do: on foot, awake, nothing in the arms. e: you, or another player as drawn here
  free(e) { return !!e && !e.pose && !e.mount && !e.boat && !e.aboard && !e.swim && !e.down && !e.climb && !e.vseat && !e.armsBusy && !e.pushing && !e.carrying && !(e.pond > 0.5); }
  // Can you, now? Also not in a talk, a window, building, a fight or loaded in the arms
  can() {
    const g = this.game, p = g.player;
    return !!g.live?.joined && !!g.social?.can() && !g.windowsOpen && this.free(p) && !g.carry?.held && !g.barrow?.pushing && !g.cart?.rec && !g.vehicles?.seat && !g.brawl?.stance && !p.airborne && g.scene === g.world;
  }
  // How far your partner is, or Infinity: another floor or a wall between
  far(e) {
    const g = this.game, p = g.player, w = g.world, d = Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y);
    return d > ASK_R || Math.abs((e.z || 0) - (p.z || 0)) > 0.7 || (w.reaches && !w.reaches(p.x, p.y, nearX(e.x, p.x), e.y)) ? Infinity : d;
  }
  find() {
    const g = this.game, p = g.player, S = g.social;
    if (!this.can()) return null;
    let best = null, bd = this.target ? FAR : NEAR;
    for (const [conn, peer] of g.live.peers) {
      const e = peer.entity;
      if (!e || !peer.playing || peer.server || peer.sc !== 'world' || e.gm === 3 || !this.free(e) || Math.abs(nearX(e.x, p.x) - p.x) > FAR || Math.abs(e.y - p.y) > FAR) continue;
      const d = this.far(e);
      if (d >= bd || !S.isPartner(peer)) continue;
      const f = p.face || { x: 0, y: 1 }, l = Math.hypot(f.x, f.y) || 1;
      if (d > TOUCH_R && ((nearX(e.x, p.x) - p.x) * f.x + (e.y - p.y) * f.y) / (d * l) < FRONT) continue;
      bd = d; best = { conn, peer, e };
    }
    return best;
  }

  // ---------- the heart ----------
  press(src) {
    if (this.on) { this.stop(); return true; }
    if (!this.target || this.asked) return !!this.asked;
    this.hold = { src, t: 0 };
    return true;
  }
  release(src) {
    const h = this.hold;
    if (!h || h.src !== src) return false;
    this.hold = null;
    this.ask('kiss');
    return true;
  }
  cancel() { this.hold = null; }
  // Your heart pressed: the other's game is asked
  ask(k) {
    const g = this.game, T = this.target, p = g.player;
    if (!T || this.on || this.asked || !this.can()) return;
    const ex = nearX(T.e.x, p.x), dx = ex - p.x, dy = T.e.y - p.y, d = Math.hypot(dx, dy) || 1, r = v => Math.round(v * 1000) / 1000;
    this.asked = { k, conn: T.conn, until: g.time + WAIT_S, x: r((p.x + ex) / 2), y: r((p.y + T.e.y) / 2), ux: r(dx / d), uy: r(dy / d) };
    const { x, y, ux, uy } = this.asked;
    g.live.net?.send({ t: 'hug', q: 1, k: KINDS.indexOf(k), x, y, ux, uy }, T.conn);
    Audio.blip();
  }
  // A 'hug' from another player: q, they ask; a: their answer (1 yes, 0 not now); x: they moved away
  heard(conn, peer, m) {
    const g = this.game, e = peer?.entity, p = g.player;
    if (!p || !e || Profile.server || !g.live?.joined) return;
    if (m.x === 1 && !m.q && m.a === undefined) { if (this.on?.conn === conn) this.stop(false); return; }
    let k = KINDS[m.k];
    if (!k) return;
    if (m.q) {
      if (!g.social.isPartner(peer) || ![m.x, m.y, m.ux, m.uy].every(Number.isFinite)) return;
      const l = Math.hypot(m.ux, m.uy), ok = l > 0.9 && l < 1.1 && !this.on && this.can() && !p.moving && Math.hypot(p.vx || 0, p.vy || 0) < 0.6 && this.far(e) < ASK_R && Math.hypot(nearX(m.x, p.x) - p.x, m.y - p.y) < ASK_R / 2;
      g.live.net?.send({ t: 'hug', a: ok ? 1 : 0, k: m.k }, conn);
      // (both hearts pressed at once: each asks and each says yes, and the embrace starts only once)
      if (ok && this.asked?.k === 'hug') k = 'hug';   // (a hug and a kiss asked at once: a hug, for both)
      if (ok) this.start(k, conn, e, nearX(m.x, p.x), m.y, -m.ux, -m.uy);
      else if (!this.on) { this.wants = g.time + 8; if (g.time - (peer.hugToldAt ?? -Infinity) > TELL_GAP) { peer.hugToldAt = g.time; hud.toast(t(`couple.wants.${k}`, { name: peer.name }), 'social'); } }
      return;
    }
    const A = this.asked;
    if (m.a === undefined || !A || A.conn !== conn) return;
    this.asked = null;
    if (m.a === 1) { if (!this.on && this.can()) this.start(A.k, conn, e, nearX(A.x, p.x), A.y, A.ux, A.uy); else if (!this.on) g.live.net?.send({ t: 'hug', x: 1 }, conn); }
    else hud.toast(t('couple.busy', { name: peer.name }), 'social');
  }

  // ---------- the embrace ----------
  // (x, y): the middle point; (ux, uy): the way from you to them
  start(k, conn, e, x, y, ux, uy) {
    const g = this.game, p = g.player, h = GAP[k] / 2;
    this.asked = this.hold = null; this.wants = 0;
    g.archery?.cancel?.();
    p.crouch = false;
    this.on = { k, t: 0, conn, e, x: x - ux * h, y: y - uy * h, x0: p.x, y0: p.y, ux, uy, first: CAM.first, said: false };
    if (CAM.first) CAM.first = false;
  }
  stop(tell = true) {
    const o = this.on, g = this.game, p = g.player;
    if (!o) return;
    this.on = null;
    if (o.first) CAM.first = true;
    if (p?.emote && KINDS.includes(p.emote.k) && o.t < LASTS[o.k]) { g.social.emote(p, 'nod', { amp: 0.4 }); }   // (let go: the arms come down through another small gesture, for everybody)
    if (tell) g.live?.net?.send({ t: 'hug', x: 1 }, o.conn);
  }
  hugging(dt) {
    const g = this.game, p = g.player, o = this.on;
    o.t += dt;
    if (keys.up || keys.down || keys.left || keys.right || keys.space || !this.free(p) || g.scene !== g.world || !g.live?.joined || g.mode !== 'play' || Math.hypot(nearX(o.e.x, p.x) - p.x, o.e.y - p.y) > ASK_R) { this.stop(); return; }
    const u = Math.min(1, o.t / STEP_S), s = u * u * (3 - 2 * u);
    p.x = o.x0 + (o.x - o.x0) * s; p.y = o.y0 + (o.y - o.y0) * s; p.vx = p.vy = 0;
    p.face = { x: o.ux, y: o.uy }; p.dir = [o.ux, o.uy];
    if (!o.said && o.t >= STEP_S * 0.6) { o.said = true; o.t0 = o.t; g.social.emote(p, o.k); p.emote.to = o.e; if (o.k === 'kiss') Audio.love?.(); }
    if (o.said && o.t - o.t0 >= LASTS[o.k]) {
      this.on = null;
      if (o.first) CAM.first = true;
      const M = g.combat?.mind;
      if (M && g.combat.survival) { M.feel('loved'); M.stress = Math.max(0, M.stress - (o.k === 'hug' ? 20 : 12)); }
    }
  }

  update(dt) {
    const g = this.game;
    if (!g.player || Profile.server) return;
    if (this.on) this.hugging(dt);
    if (this.asked && g.time > this.asked.until) { this.asked = null; hud.toast(t('couple.no_answer'), 'social'); }
    if ((this.findT = (this.findT || 0) - dt) <= 0) {
      this.findT = 0.12;
      this.target = this.on ? null : this.find();
      // (another couple embracing: whom each holds, for the arms and the head to meet a tall one or a short one, actors.js)
      if (g.live?.joined) for (const { entity: e } of g.live.peers.values()) if (e?.emote && !e.emote.to && KINDS.includes(e.emote.k)) e.emote.to = this.beside(e);
    }
    const h = this.hold;
    if (h) {
      if (!this.target || !this.can()) this.hold = null;
      else if ((h.t += dt) >= HOLD) { this.hold = null; this.ask('hug'); }
    }
    this.paint();
  }
  // Who a player embracing holds: the nearest of the others, within an arm
  beside(e) {
    const g = this.game;
    let best = null, bd = 0.9;
    for (const o of [g.player, ...[...g.live.peers.values()].map(q => q.entity)]) { if (!o || o === e) continue; const d = Math.hypot(nearX(o.x, e.x) - e.x, o.y - e.y); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  get shown() { return !!this.target && !this.on && !this.asked; }
  paint() {
    const b = this.btn, g = this.game, T = this.target;
    if (!b) return;
    const on = this.shown, cam = g.view3d?.camera;
    if (on && cam) {
      const p = g.player, e = T.e, H = g.view3d.personHeight?.(e, 1.6) ?? 1.6, v = (this.v ||= cam.position.clone());
      v.set(nearX(e.x, p.x), (g.view3d.groundY?.(g.scene, e.x, e.y) || 0) + (e.z || 0) + H * 0.72, e.y).project(cam);
      // (beside their shoulder, and never off the screen nor under the column of a phone)
      const mob = document.body.classList.contains('mobile'), x = Math.round(Math.max(40, Math.min(innerWidth - (mob ? 260 : 200), (v.x + 1) / 2 * innerWidth + 58))), y = Math.round(Math.max(60, Math.min(innerHeight - 110, (1 - v.y) / 2 * innerHeight)));
      if (v.z < 1 && (Math.abs(x - this.bx) > 0 || y !== this.by || this.bx === undefined)) { this.bx = x; this.by = y; b.style.transform = `translate(${x}px, ${y}px)`; }
    }
    if (on !== this.wasOn) { this.wasOn = on; b.classList.toggle('on', on); }
    if (!on) return;
    const wants = this.wants > g.time;
    if (wants !== this.wasWants) { this.wasWants = wants; b.classList.toggle('wants', wants); }
    const txt = t('couple.kiss'), key = keyLabel('KeyY');
    if (key !== this.key) { this.key = key; b.querySelector('.k').textContent = key; }
    if (txt !== this.txt) { this.txt = txt; b.querySelector('b').textContent = txt; b.querySelector('small').textContent = t('couple.hug_hold'); b.setAttribute('aria-label', `${txt}, ${t('couple.hug_hold')}`); }
    const f = this.hold ? Math.round(Math.min(1, this.hold.t / HOLD) * 100) : 0;
    if (f !== this.fill) { this.fill = f; b.querySelector('circle').setAttribute('stroke-dasharray', `${f} 100`); b.querySelector('.r').style.opacity = f ? 1 : 0; }
  }
}
