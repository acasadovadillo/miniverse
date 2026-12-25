// A mark over a point of the world, with its distance, held on the edge of the screen with an arrow while the point is
// off it: the gold diamond of the first steps (#hud-goal, ui/smarthud.js) and the cream pin of the marked route
// (#hud-wp, Plan J §4.1). Both HUDs show the route's pin: the minimal one from SmartHud.frame, the full one from
// route.js (Route.update), so this file has no other owner and its CSS is in index.html.
import * as THREE from 'three';
import { t } from '../i18n.js';
import { nearX } from '../world/planet.js';

const M = 40, TOP = 60, BOTTOM = 110;   // (px: how far from the sides, the top and the bottom the mark is held)
// (and from a phone's safe areas, the notch and the home bar: read with a probe once per resize, never in a frame)
const SAFE = { l: 0, r: 0, b: 0, phone: false, ok: false };
export function safeEdges() {
  if (SAFE.ok || typeof document === 'undefined') return SAFE;
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:0 env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
  document.body.append(d);
  const c = getComputedStyle(d);
  SAFE.l = parseFloat(c.paddingLeft) || 0; SAFE.r = parseFloat(c.paddingRight) || 0; SAFE.b = parseFloat(c.paddingBottom) || 0;
  d.remove();
  SAFE.phone = document.body.classList.contains('mobile'); SAFE.ok = true;
  return SAFE;
}
if (typeof addEventListener !== 'undefined') addEventListener('resize', () => { SAFE.ok = false; });

// Puts el over the world point (x, y) at height h above the ground, from the player p, and writes only what changed
// since the last call (cache: a plain object per mark). el holds three children: the mark, the edge arrow and the
// distance text. Returns the distance in tiles.
export function markAt(el, at, p, view, scene, cache, v3) {
  const dx = nearX(at.x, p.x) - p.x, dist = Math.hypot(dx, at.y - p.y);
  const W = innerWidth, H = innerHeight, E = safeEdges(), ML = M + E.l, MR = M + E.r, MB = BOTTOM + E.b;
  // (behind the camera is told from where the point is before the camera's depth range: a point ahead of you farther than the
  // camera sees, a far home or pin, also comes out past its far plane, and taken for behind it was held on the wrong edge of the
  // screen, at the bottom, and seemed to go as you turned to face it. Far off, its ground is not looked up: it is not loaded)
  const cam = view.camera, far = dist > (cam.far || 400) * 0.8;
  v3.set(p.x + dx, (far ? view.groundY?.(scene, p.x, p.y) || 0 : view.groundY?.(scene, at.x, at.y) || 0) + (at.h ?? 1.6), at.y).applyMatrix4(cam.matrixWorldInverse);
  const behind = v3.z > -(cam.near || 0.1);
  let x, y;
  if (behind) { const vx = v3.x, vy = v3.y, L = Math.hypot(vx, vy) || 1; x = W / 2 + vx / L * W; y = H / 2 + Math.max(0.35, -vy / L) * H; }   // (low on its side: turn round)
  else { v3.applyMatrix4(cam.projectionMatrix); x = (v3.x + 1) / 2 * W; y = (1 - v3.y) / 2 * H; }
  const edge = behind || x < ML || x > W - MR || y < TOP || y > H - MB;
  let angle = 0;
  if (edge) {   // (on the edge of the screen, toward it)
    const cx = (ML + W - MR) / 2, cy = (TOP + H - MB) / 2, ex = x - cx, ey = y - cy;
    const k = Math.min(Math.abs(ex) > 1e-3 ? (cx - ML) / Math.abs(ex) : Infinity, Math.abs(ey) > 1e-3 ? (cy - TOP) / Math.abs(ey) : Infinity);
    x = cx + ex * k; y = cy + ey * k; angle = Math.atan2(ey, ex);
    // (not over the minimap: on a computer it is at the bottom left, so above it; on a phone at the top right (index.html
    // body.mobile: 8 px from the top, 10 from the safe edge), so under it)
    // On a phone the buttons' arc fills the bottom right corner (mobile.js MAIN: its top, X, is 149 px over the safe bottom,
    // and the context slot, a gun's aim or the car's radio, 210), so on that side the mark stays between the two, and off
    // the button when there is no room for both)
    const map = view.game?.minimap;
    if (!E.phone) { if (map?.shown && x < map.S + 60) y = Math.min(y, H - map.S - 90); }
    else if (x > W - E.r - 220) {
      const cl = document.body.classList, low = H - E.b - (cl.contains('gun-held') || cl.contains('car-radio') ? 210 : 160);
      y = Math.min(low, Math.max(map?.shown ? 8 + map.S + 36 : TOP, y));
    }
  }
  const n = Math.round(dist);
  if (n !== cache.n) { cache.n = n; el.lastChild.textContent = t('hud.goal.dist', { n }); }
  if (edge !== cache.edge) { cache.edge = edge; el.classList.toggle('edge', edge); }
  if (Math.abs(x - cache.x) > 0.5 || Math.abs(y - cache.y) > 0.5 || !(cache.x >= 0)) {
    cache.x = x; cache.y = y;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }
  if (edge && Math.abs(angle - (cache.a ?? 9)) > 0.02) { cache.a = angle; el.children[1].style.transform = `rotate(${angle.toFixed(3)}rad) translateX(${(13 + Math.max(0, Math.sin(angle)) * 22).toFixed(1)}px)`; }   // (pointing down, past the distance under the mark)
  return dist;
}

// The route's pin in the world (#hud-wp): shown while a route is set, its target is more than near tiles away and can
// is true (outside, no dialogue, no window, not building). Made on the first show, so nothing is added to the page for
// players who never mark a route
export class RouteMark {
  constructor() { this.el = null; this.on = false; this.cache = {}; this.v3 = new THREE.Vector3(); this.at = { x: 0, y: 0, h: 1.7 }; }
  frame(game, can, near) {
    const r = game.route, p = game.player, tg = r?.target;
    let on = !!(tg && p && can && game.scene === game.world && game.view3d?.camera);
    if (on) {
      const d = Math.hypot(nearX(tg.x, p.x) - p.x, tg.y - p.y);
      on = d > near;
      if (on) {
        if (!this.el) {
          this.el = document.createElement('div');
          this.el.id = 'hud-wp';
          this.el.innerHTML = '<i></i><s></s><b></b>';
          document.body.append(this.el);
        }
        this.at.x = tg.x; this.at.y = tg.y;   // (one object, reused: this runs every frame)
        markAt(this.el, this.at, p, game.view3d, game.scene, this.cache, this.v3);
      }
    }
    if (on !== this.on) { this.on = on; this.el?.classList.toggle('on', on); }
    return on;
  }
  hide() { if (this.on) { this.on = false; this.el?.classList.remove('on'); } }
  destroy() { this.el?.remove(); this.el = null; this.on = false; this.cache = {}; }
}
