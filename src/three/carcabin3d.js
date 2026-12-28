// A vehicle's cabin drawn (docs/planes/PLAN-coche-interior.md T5; carcabin.js is its logic), each frame for every vehicle near
// (vehicles3d.js calls car() after posing it):
//   - its windows (the record's wn: vehicles.ctlOf, so the one who winds sees it at once) eased to where they are told over
//     CRANK_S, as wound by hand; a model just made shows them where they are, with no winding
//   - its wipers sweeping at WIPE_HZ while carcabin.js wipersOn says so (the rain, its engine, its driver's switch); stopped,
//     they finish their sweep and lie down
//   - raindrops on the windscreen, only seen from the seat (the cabin view) of the vehicle this player sits in, in the rain:
//     ONE plane just inside the glass, with ONE canvas of drops for every vehicle (made the first time someone sits in one in
//     the cabin view, its program compiled then), drops added as it rains and wiped where each wiper's blade sweeps; the
//     canvas written DROPS_HZ times a second, only while it shows and has drops on it
// Nothing past FAR_LOD (the merged far shape has no moving parts); nothing with no vehicle near.
import * as THREE from 'three';
import { setOpen, movesOf } from './vehicle3d.js';
import { WINDOW } from '../world/vehiclerec.js';
import { CRANK_S, WIPE_HZ } from '../carcabin.js';
import { CAM } from '../camera.js';

const PANES = [['window_fl', WINDOW.FL], ['window_fr', WINDOW.FR], ['window_rl', WINDOW.RL], ['window_rr', WINDOW.RR]];
// Each kind's windscreen in the model's frame (x left, y up, z forwards): its half width, its bottom and top edges [y, z], and its
// wipers: [pivot x, pivot y, blade length] (offroad.py, hatch.py; the blades lie towards -x and sweep up round the glass's normal)
const SCREEN = {
  offroad: { w: 0.7, b: [1.36, 0.947], t: [1.87, 0.873], wipers: [[0.44, 1.372, 0.4], [-0.12, 1.372, 0.4]] },
  hatch: { w: 0.6, b: [0.97, 0.86], t: [1.4, 0.24], wipers: [[0.4, 1.0, 0.56], [-0.2, 1.0, 0.46]] },
  coupe: { w: 0.62, b: [0.915, 0.58], t: [1.268, -0.12], wipers: [[0.44, 0.935, 0.6], [-0.16, 0.935, 0.5]] },
  supercar: { w: 0.62, b: [0.8, 1.06], t: [1.148, 0.2], wipers: [[0.44, 0.82, 0.6], [-0.16, 0.82, 0.5]] },
};
const INSET = 0.02;                     // m inside the glass
const CW = 384;                         // the canvas's width (px); its height by the windscreen's shape
const DROPS_HZ = 15;                    // the canvas written so many times a second while it shows
const DROP_RATE = [0, 30, 70];          // drops a second by the rain (none, rain, storm)
const DRY_S = 40;                       // s after the rain for the last drops to go (and the plane with them)

export class CarCabin3D {
  constructor(view) { this.view = view; this.drops = null; this.dt = 0; this.t = NaN; }
  // (by the game's clock, not the drawing's (capped at 0.05 s a frame): a slow drawing still winds and sweeps at the real pace)
  begin(dt, t) { const d = Number.isFinite(this.t) && Number.isFinite(t) ? t - this.t : dt; this.t = t; this.dt = Math.max(0, Math.min(0.5, d || 0)); this.seen = null; }
  // One vehicle, posed this frame (m its model, own: this player sits in it)
  car(game, m, id, own) {
    const u = m.userData, V = game.vehicles, C = V.cabin, dt = this.dt;
    if (!C || u.lod === 'far') { if (own) this.seen = null; return; }
    // (the windows: towards their bits, CRANK_S for the whole way; the first time, where they are)
    const wn = V.ctlOf(id, 'wn');
    if (u.wn !== wn || u.winGo) {
      const first = u.wn === undefined;
      u.wn = wn; u.winGo = false;
      for (const [name, bit] of PANES) {
        const P = u.pieces?.[name];
        if (!P) continue;
        const to = wn & bit ? 1 : 0, k = first ? to : P.k + Math.sign(to - P.k) * Math.min(Math.abs(to - P.k), dt / CRANK_S);
        setOpen(m, name, k);
        if (k !== to) u.winGo = true;
      }
    }
    // (the wipers: a sweep up and back each 1 / WIPE_HZ s; stopped, the one going on ends at rest)
    const W = u.wipe ||= { ph: 0, k: 0, k0: 0 };
    W.k0 = W.k;
    const run = C.wipersOn(id);
    if (run || W.ph > 0) {
      const ph = W.ph + dt * WIPE_HZ;
      W.ph = run ? ph % 1 : ph >= 1 ? 0 : ph;
      W.k = (1 - Math.cos(2 * Math.PI * W.ph)) / 2;
      setOpen(m, 'wiper_l', W.k); setOpen(m, 'wiper_r', W.k);
    }
    if (own) this.seen = { m, id, W };
  }
  // After every vehicle: the drops on the windscreen of the one this player sits in, from its seat
  end(game) {
    const S = this.seen, rain = game.days?.info?.rain || 0, k = S?.m.userData.id, seated = !!S && game.vehicles.seat?.id === S.id;
    // (made the first time seated in one with a windscreen: its program compiled then, long before drops first show)
    if (seated && !this.drops && SCREEN[k]) this.make();
    const D = this.drops, want = seated && CAM.first && !!SCREEN[k];
    if (!want || !D) { if (D?.mesh.visible) D.mesh.visible = false; return; }
    if (D.kind !== k) this.shape(k);
    if (D.mesh.parent !== S.m) S.m.add(D.mesh);
    if (rain && !game.underRoof) D.wetT = 0; else D.wetT += this.dt;
    const on = D.wetT < DRY_S;
    if (on !== D.mesh.visible) { D.mesh.visible = on; if (!on) { D.ctx.clearRect(0, 0, D.cw, D.ch); D.tex.needsUpdate = true; } }
    if (!on) return;
    D.add += this.dt * (game.underRoof ? 0 : DROP_RATE[Math.min(2, rain)] || 0);
    D.sweep.push(S.W.k0, S.W.k);
    if ((D.t += this.dt) < 1 / DROPS_HZ) return;
    this.paint(D, D.t);
    D.t = 0;
    D.mat.color.setScalar(1 - 0.75 * (this.view.night || 0));
  }
  // The plane and its canvas, once (its program compiled now, not when it first shows)
  make() {
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.name = 'raindrops'; mesh.userData.noDent = true; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false;
    this.drops = { cv, ctx, tex, mat, mesh, kind: null, add: 0, t: 0, wetT: DRY_S, sweep: [], cw: CW, ch: 1 };
    // (compiling walks only what is visible, as glow.js prewarm: shown for the call, hidden again)
    const r = this.view.renderer, cam = this.view.camera;
    mesh.visible = true;
    try { r?.compileAsync?.(mesh, cam, this.view.scene)?.catch?.(() => {}); } catch (e) { console.warn(e); }
    mesh.visible = false;
  }
  // Its shape for a kind of vehicle: the plane just inside its windscreen, the canvas as wide as it is long
  shape(kind) {
    const D = this.drops, Q = SCREEN[kind], dy = Q.t[0] - Q.b[0], dz = Q.t[1] - Q.b[1], L = Math.hypot(dy, dz), ay = dy / L, az = dz / L;
    // (inwards: against the glass's outward normal (-az, ay) in y, z)
    const iy = az * INSET, iz = -ay * INSET, at = (x, s) => [x, Q.b[0] + ay * s + iy, Q.b[1] + az * s + iz];
    const pos = [...at(Q.w, 0), ...at(-Q.w, 0), ...at(Q.w, L), ...at(-Q.w, L)];
    const G = D.mesh.geometry;
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    G.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    G.setIndex([0, 1, 2, 2, 1, 3]);
    G.computeBoundingSphere();
    D.kind = kind; D.L = L; D.ppm = CW / (2 * Q.w);
    D.cw = D.cv.width = CW; D.ch = D.cv.height = Math.max(16, Math.round(L * D.ppm));
    D.wipers = Q.wipers.map(([px, py, len]) => ({ x: (Q.w - px) * D.ppm, y: D.ch - ((py - Q.b[0]) / ay) * D.ppm, r: len * D.ppm + 3 }));
    D.a = Math.abs(movesOf(kind).wiper_l?.a || Math.PI / 2);
    D.ctx.clearRect(0, 0, D.cw, D.ch);
    D.tex.dispose(); D.tex.needsUpdate = true;
  }
  // The canvas: fading a little, the new drops, and wiped where the blades went since the last time
  paint(D, dt) {
    const c = D.ctx;
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = `rgba(0,0,0,${Math.min(1, dt * 0.08).toFixed(3)})`;
    c.fillRect(0, 0, D.cw, D.ch);
    // (the sweeps: from the lowest to the highest a blade was since then, about its pivot; canvas angles go clockwise, up is -)
    let lo = 1, hi = 0;
    for (const k of D.sweep) { if (k < lo) lo = k; if (k > hi) hi = k; }
    D.sweep.length = 0;
    if (hi > lo + 1e-3) {
      c.fillStyle = '#000';
      for (const w of D.wipers) { c.beginPath(); c.moveTo(w.x, w.y); c.arc(w.x, w.y, w.r, -hi * D.a - 0.04, -lo * D.a + 0.04); c.closePath(); c.fill(); }
    }
    c.globalCompositeOperation = 'source-over';
    let n = Math.floor(D.add);
    D.add -= n;
    for (n = Math.min(n, 60); n > 0; n--) {
      const x = Math.random() * D.cw, y = Math.random() * D.ch, r = 1 + Math.random() * 1.8;
      c.fillStyle = 'rgba(185,200,215,0.32)'; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill();
      c.fillStyle = 'rgba(40,50,60,0.25)'; c.beginPath(); c.arc(x + r * 0.2, y + r * 0.35, r * 0.55, 0, 2 * Math.PI); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.32, 0, 2 * Math.PI); c.fill();
    }
    D.tex.needsUpdate = true;
  }
}
