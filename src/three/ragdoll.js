// A body that falls by itself (the user, 2026-11-29: GTA's «cuerpo con física», with loose joints): knocked out in a fight,
// dying, a fall from high up or thrown off a horse (src/down.js says when; three/actors.js draws it). A point at each joint
// of the game's skeleton (mh/rig.js BONES), moved by gravity and by what hit it (Verlet), held together by the bones'
// lengths, with the trunk and the pelvis rigid, the knees and the elbows bending only their own way, the neck and the waist
// within reach, and the ground under them. Each frame the bones are turned to point where their points are (swing from
// how they were, carried by their parent: the twist stays) and the hips put where theirs is. Getting up afterwards: rise,
// from how it lay to how the game poses it, over a moment.
import * as THREE from 'three';

const G = 9.8, STEP = 1 / 90, ITER = 10, DAMP = 0.995, FRICTION = 0.55, MAX_STEPS = 6;
const SETTLE_V = 0.06, SETTLE_S = 0.6;   // m/s, s: still for that long, it lies there (no more steps)
// The points: the bones' origins, and the top of the head
const NODES = ['body', 'spine', 'torso', 'neck', 'head', 'top', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'toeL', 'legR', 'shinR', 'footR', 'toeR'];
// How far each one is from the skin, roughly (m): what touches the ground first
const RAD = { body: 0.11, spine: 0.11, torso: 0.12, neck: 0.06, head: 0.09, top: 0.08, armL: 0.06, foreL: 0.045, handL: 0.04, armR: 0.06, foreR: 0.045, handR: 0.04, legL: 0.08, shinL: 0.055, footL: 0.045, toeL: 0.025, legR: 0.08, shinR: 0.055, footR: 0.045, toeR: 0.025 };
// How the bones follow: a frame from points (x from right to left, y up), carried with the parent and swung to a point, or
// only carried
const FRAMES = { body: ['legR', 'legL', 'body', 'spine'], torso: ['armR', 'armL', 'torso', 'neck'] };
const AIM = { spine: 'torso', neck: 'head', head: 'top', armL: 'foreL', foreL: 'handL', armR: 'foreR', foreR: 'handR', legL: 'shinL', shinL: 'footL', footL: 'toeL', legR: 'shinR', shinR: 'footR', footR: 'toeR' };
const ORDER = ['body', 'spine', 'torso', 'clavL', 'clavR', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'legL', 'shinL', 'footL', 'toeL', 'legR', 'shinR', 'footR', 'toeR'];
const PARENT = { spine: 'body', torso: 'spine', clavL: 'torso', clavR: 'torso', neck: 'torso', head: 'neck', armL: 'clavL', foreL: 'armL', handL: 'foreL', armR: 'clavR', foreR: 'armR', handR: 'foreR', legL: 'body', shinL: 'legL', footL: 'shinL', toeL: 'footL', legR: 'body', shinR: 'legR', footR: 'shinR', toeR: 'footR' };
// Lengths kept exactly (the bones, and the rigid pelvis and chest), and ranges (a share of the length as it was): the waist,
// the twist of the trunk, the neck, how far an elbow or a knee folds, the ankle
const RIGID = [['body', 'spine'], ['spine', 'torso'], ['torso', 'neck'], ['neck', 'head'], ['head', 'top'],
  ['armL', 'foreL'], ['foreL', 'handL'], ['armR', 'foreR'], ['foreR', 'handR'], ['legL', 'shinL'], ['shinL', 'footL'], ['footL', 'toeL'], ['legR', 'shinR'], ['shinR', 'footR'], ['footR', 'toeR'],
  ['body', 'legL'], ['body', 'legR'], ['legL', 'legR'], ['spine', 'legL'], ['spine', 'legR'],
  ['torso', 'armL'], ['torso', 'armR'], ['armL', 'armR'], ['neck', 'armL'], ['neck', 'armR']];
const RANGE = [['body', 'torso', 0.9, 1.01], ['body', 'neck', 0.82, 1.01], ['spine', 'neck', 0.9, 1.01],
  ['legL', 'armL', 0.78, 1.04], ['legR', 'armR', 0.78, 1.04], ['legL', 'armR', 0.82, 1.04], ['legR', 'armL', 0.82, 1.04],
  ['torso', 'top', 0.86, 1.01], ['armL', 'top', 0.85, 1.08], ['armR', 'top', 0.85, 1.08], ['armL', 'head', 0.85, 1.08], ['armR', 'head', 0.85, 1.08],
  ['armL', 'handL', 0.32, 1], ['armR', 'handR', 0.32, 1], ['legL', 'footL', 0.4, 1], ['legR', 'footR', 0.4, 1],
  ['shinL', 'toeL', 0.92, 1.1], ['shinR', 'toeR', 0.92, 1.1]];
// Never closer than this (m): the limbs through each other or through the trunk
const APART = [['shinL', 'shinR', 0.12], ['footL', 'footR', 0.1], ['toeL', 'toeR', 0.1], ['shinL', 'footR', 0.1], ['shinR', 'footL', 0.1],
  ['handL', 'torso', 0.15], ['handL', 'spine', 0.15], ['handL', 'body', 0.14], ['foreL', 'spine', 0.13], ['foreL', 'body', 0.13],
  ['handR', 'torso', 0.15], ['handR', 'spine', 0.15], ['handR', 'body', 0.14], ['foreR', 'spine', 0.13], ['foreR', 'body', 0.13],
  ['handL', 'head', 0.12], ['handR', 'head', 0.12], ['handL', 'handR', 0.08]];

const V = () => new THREE.Vector3();
const T1 = V(), T2 = V(), T3 = V(), T4 = V(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), S1 = V();
const ease = k => k * k * (3 - 2 * k);

// P: the person (realperson.js: r.bones, r.root). ground(x, z): the ground's height there; solids(x, z): what stands near
// (the scene's colliders: trunks, walls, rocks, as circles { x, y, r, top? } and boxes { x0, x1, y0, y1, top? }). v: [x, y, z] m/s of the whole
// body (three's axes: y up); hit: { node, v } a blow at one point (and less at those near it)
export class Ragdoll {
  constructor(P, ground, v = [0, 0, 0], hit = null, solids = null) {
    const B = P.r?.bones;
    this.ok = !!B && NODES.every(n => n === 'top' || B[n]);
    if (!this.ok) return;
    this.P = P; this.B = B; this.ground = ground; this.solids = solids; this.near = []; this.nearT = 0;
    this.r = P.r.root;
    this.r.updateWorldMatrix(true, true);
    this.x = {}; this.o = {};
    for (const n of NODES) {
      const p = (this.x[n] = V());
      if (n === 'top') B.head.localToWorld(p.set(0, 0.2, 0)); else B[n].getWorldPosition(p);
    }
    // (on the ground already, never under it)
    for (const n of NODES) { const g = ground(this.x[n].x, this.x[n].z) + RAD[n] * 0.5; if (this.x[n].y < g) this.x[n].y = g; }
    const dt = STEP;
    for (const n of NODES) this.o[n] = this.x[n].clone().addScaledVector(T1.fromArray(v), -dt);
    if (hit?.v) {
      const at = this.x[hit.node] || this.x.head;
      for (const n of NODES) { const k = Math.max(0, 1 - this.x[n].distanceTo(at) / 0.9); if (k > 0) this.o[n].addScaledVector(T1.fromArray(hit.v), -dt * k); }
    }
    this.len = RIGID.map(([a, b]) => this.x[a].distanceTo(this.x[b]));
    this.rng = RANGE.map(([a, b, lo, hi]) => { const d = this.x[a].distanceTo(this.x[b]); return [d * lo, d * hi]; });
    // A folded elbow or knee is never folded more than it is now, if it is more than the range allows (a seated rider)
    // (the ranges are of the straight limb: arm + forearm, thigh + shin)
    const straight = (a, b, c) => this.x[a].distanceTo(this.x[b]) + this.x[b].distanceTo(this.x[c]);
    RANGE.forEach(([a, b, lo, hi], i) => {
      const s = a === 'armL' && b === 'handL' ? straight('armL', 'foreL', 'handL') : a === 'armR' && b === 'handR' ? straight('armR', 'foreR', 'handR') : a === 'legL' && b === 'footL' ? straight('legL', 'shinL', 'footL') : a === 'legR' && b === 'footR' ? straight('legR', 'shinR', 'footR') : 0;
      if (s) this.rng[i] = [Math.min(s * lo, this.x[a].distanceTo(this.x[b])), s * hi];
    });
    // How each bone was, in the world, and where it pointed: what the swing starts from
    this.W0 = {}; this.d0 = {}; this.C = {};
    for (const b of ORDER) { this.W0[b] = B[b].getWorldQuaternion(new THREE.Quaternion()); if (AIM[b]) this.d0[b] = this.x[AIM[b]].clone().sub(this.x[b]).normalize(); }
    for (const [b, f] of Object.entries(FRAMES)) this.C[b] = this.frameQ(f, new THREE.Quaternion()).invert().multiply(this.W0[b]);
    // (the bones as the game had them: put back before each of its poses, so what it does not write itself is never left
    // turned by the fall)
    this.q0 = {}; for (const b of ORDER) this.q0[b] = B[b].quaternion.clone();
    this.p0 = B.body.position.clone();
    this.acc = 0; this.still = 0; this.settled = false; this.W = {};
    for (const b of ORDER) this.W[b] = new THREE.Quaternion();
  }
  // The frame of four points: x from the first to the second, y from the third to the fourth (made square to x)
  frameQ([r, l, lo, hi], out) {
    const X = T1.copy(this.x[l]).sub(this.x[r]).normalize(), Y = T2.copy(this.x[hi]).sub(this.x[lo]);
    Y.addScaledVector(X, -Y.dot(X)).normalize();
    const Z = T3.crossVectors(X, Y);
    return out.setFromRotationMatrix(M1.makeBasis(X, Y, Z));
  }
  // The pelvis's forward (z of its frame) and the chest's
  fwd(f, out) { const X = T1.copy(this.x[f[1]]).sub(this.x[f[0]]).normalize(), Y = T2.copy(this.x[f[3]]).sub(this.x[f[2]]); return out.crossVectors(X, Y).normalize(); }

  step(dt) {
    if (!this.ok || this.settled) return;
    this.acc = Math.min(this.acc + dt, STEP * MAX_STEPS);
    while (this.acc >= STEP) { this.acc -= STEP; this.tick(STEP); }
  }
  tick(h) {
    const X = this.x, O = this.o;
    // (what stands round it, looked for again every few steps: not what moves, as people, nor holes and ponds)
    if (this.solids && (this.nearT -= h) <= 0) {
      this.nearT = 0.15;
      const hx = X.body.x, hz = X.body.z;
      this.near = (this.solids(hx, hz) || []).filter(c => !c.npc && !c.dig && !c.pond && !c.player && (c.r !== undefined ? Math.hypot(c.x - hx, c.y - hz) < c.r + 2.5 : c.x0 !== undefined && hx > c.x0 - 2.5 && hx < c.x1 + 2.5 && hz > c.y0 - 2.5 && hz < c.y1 + 2.5));
    }
    let most = 0;
    for (const n of NODES) {
      const p = X[n], o = O[n], vx = (p.x - o.x) * DAMP, vy = (p.y - o.y) * DAMP, vz = (p.z - o.z) * DAMP;
      o.copy(p);
      p.x += vx; p.y += vy - G * h * h; p.z += vz;
      most = Math.max(most, Math.hypot(vx, vy, vz) / h);
    }
    for (let it = 0; it < ITER; it++) {
      RIGID.forEach(([a, b], i) => this.keep(X[a], X[b], this.len[i], this.len[i]));
      RANGE.forEach(([a, b], i) => this.keep(X[a], X[b], this.rng[i][0], this.rng[i][1]));
      for (const [a, b, d] of APART) this.keep(X[a], X[b], d, Infinity);
      this.hinges();
      this.floor(!it);
    }
    this.still = most < SETTLE_V ? this.still + h : 0;
    if (this.still > SETTLE_S) this.settled = true;
  }
  // Two points between lo and hi apart (each moves half)
  keep(a, b, lo, hi) {
    const d = T1.copy(b).sub(a), l = d.length();
    if (l < 1e-6) return;
    const want = l < lo ? lo : l > hi ? hi : l;
    if (want === l) return;
    d.multiplyScalar((l - want) / l * 0.5);
    a.add(d); b.sub(d);
  }
  // The knee bends forward, the elbow backward: a joint the wrong side of the line from its root to its end is put on it
  hinges() {
    const X = this.x, fp = this.fwd(FRAMES.body, T4);
    for (const [r, j, e, s] of [['legL', 'shinL', 'footL', 1], ['legR', 'shinR', 'footR', 1]]) this.hinge(X[r], X[j], X[e], fp, s);
    const fc = this.fwd(FRAMES.torso, T4);
    for (const [r, j, e, s] of [['armL', 'foreL', 'handL', -1], ['armR', 'foreR', 'handR', -1]]) this.hinge(X[r], X[j], X[e], fc, s);
  }
  hinge(r, j, e, f, side) {
    const line = T1.copy(e).sub(r), l2 = line.lengthSq();
    if (l2 < 1e-6) return;
    const off = T2.copy(j).sub(r), k = off.dot(line) / l2;
    off.addScaledVector(line, -k);   // (the joint's offset from the line)
    const along = off.dot(f) * side;
    if (along < 0) j.addScaledVector(f, -along * side);
  }
  // (read: the ground under each point is looked at once a step, not at every turn of it: they hardly move meanwhile)
  floor(read = true) {
    const X = this.x, O = this.o, H = (this.under ||= {});
    for (const n of NODES) {
      const p = X[n], g0 = read ? (H[n] = this.ground(p.x, p.z)) : H[n], rad = RAD[n];
      // (out of a trunk or a wall sideways; onto a rock or a low thing from above)
      for (const c of this.near) {
        const top = c.top !== undefined ? g0 + c.top : c.mattress ? g0 + c.mattress.h : Infinity;   // (a bed: onto its quilt, scenes.js MATTRESS)
        if (p.y - rad > top) continue;
        if (c.r !== undefined) {
          const dx = p.x - c.x, dz = p.z - c.y, d = Math.hypot(dx, dz), R = c.r + rad;
          if (d >= R) continue;
          if (top - p.y < 0.25) { p.y = top + rad; O[n].y = Math.max(O[n].y, p.y); continue; }
          const k = d > 1e-4 ? (R - d) / d : 0; p.x += dx * k; p.z += dz * k;
          O[n].x = p.x - (p.x - O[n].x) * FRICTION; O[n].z = p.z - (p.z - O[n].z) * FRICTION;
        } else if (c.x0 !== undefined) {
          const a = p.x - (c.x0 - rad), b = c.x1 + rad - p.x, e = p.z - (c.y0 - rad), f = c.y1 + rad - p.z;
          if (a <= 0 || b <= 0 || e <= 0 || f <= 0) continue;
          if (top - p.y < 0.25) { p.y = top + rad; O[n].y = Math.max(O[n].y, p.y); continue; }
          const m = Math.min(a, b, e, f);
          if (m === a) p.x -= a; else if (m === b) p.x += b; else if (m === e) p.z -= e; else p.z += f;
          O[n].x = p.x - (p.x - O[n].x) * FRICTION; O[n].z = p.z - (p.z - O[n].z) * FRICTION;
        }
      }
      const g = g0 + rad;
      if (p.y >= g) continue;
      p.y = g;
      // (touching it: it drags)
      O[n].x = p.x - (p.x - O[n].x) * FRICTION; O[n].z = p.z - (p.z - O[n].z) * FRICTION;
      if (O[n].y < p.y) O[n].y = p.y;   // (and it does not bounce)
    }
  }
  restore() { if (!this.ok) return; for (const b of ORDER) this.B[b].quaternion.copy(this.q0[b]); this.B.body.position.copy(this.p0); }
  // Where the hips are (the world: x, y, z)
  get hip() { return this.x.body; }

  // The bones as the points are (after the game's own pose of this frame: this one wins)
  apply() {
    if (!this.ok) return;
    const B = this.B, W = this.W;
    this.r.updateWorldMatrix(true, false);
    B.body.parent.updateWorldMatrix(true, false);
    const rootQ = B.body.parent.getWorldQuaternion(Q3);
    for (const b of ORDER) {
      const pb = PARENT[b], Wp = pb ? W[pb] : rootQ;
      if (FRAMES[b]) this.frameQ(FRAMES[b], W[b]).multiply(this.C[b]);
      else {
        // (carried with its parent as it was, then swung to its point)
        Q1.copy(this.W0[pb]).invert().premultiply(Wp);   // (how much the parent turned)
        W[b].copy(Q1).multiply(this.W0[b]);
        if (AIM[b]) {
          const from = T1.copy(this.d0[b]).applyQuaternion(Q1), to = T2.copy(this.x[AIM[b]]).sub(this.x[b]).normalize();
          W[b].premultiply(Q2.setFromUnitVectors(from, to));
        }
      }
      B[b].quaternion.copy(Wp).invert().multiply(W[b]);
    }
    // (the hips where theirs is: in the parent's frame)
    const body = B.body, par = body.parent;
    par.updateWorldMatrix(true, false);
    body.position.copy(par.worldToLocal(T1.copy(this.x.body)));
    if (this.P.mhb?.skel) this.P.mhb.skel.userData.dirty = true;
    // (as it was drawn last: what getting up starts from; the game's pose is put back over the bones before each of its own)
    const L = (this.last ||= { q: {}, hq: new THREE.Quaternion(), hp: V() });
    for (const b of ORDER) (L.q[b] ||= new THREE.Quaternion()).copy(B[b].quaternion);
    L.hq.copy(W.body); L.hp.copy(this.x.body);
  }

  // ---------- getting up ----------
  // From how the bones lie now to how the game poses them, over dur s: the hips (their place and turn) and every bone
  rise(dur = 1.4) {
    if (!this.ok) return;
    const L = this.last;
    if (!L) return;
    this.up = { k: 0, dur, q: L.q, hq: L.hq, hp: L.hp };
  }
  // After the game's pose of this frame; false when it is over
  rising(dt) {
    const U = this.up;
    if (!U) return false;
    U.k += dt / U.dur;
    if (U.k >= 1) { this.up = null; return false; }
    const B = this.B, k = U.k, cl = v => Math.min(1, Math.max(0, v));
    // (first it turns up onto the hips, then it stands on the feet: as getting up from lying, actors.js trFrame)
    const wr = ease(cl(k / 0.65)), wh = ease(cl((k - 0.3) / 0.7)), wb = ease(cl(k / 0.8)), bump = Math.sin(Math.PI * cl(k / 0.7));
    for (const b of ORDER) if (b !== 'body') B[b].quaternion.slerpQuaternions(U.q[b], B[b].quaternion, wb);
    // (the knees up, as one gets up)
    for (const s of ['L', 'R']) { B['leg' + s].rotateX(-0.9 * bump); B['shin' + s].rotateX(1.2 * bump); }
    const body = B.body, par = body.parent;
    par.updateWorldMatrix(true, false);
    const live = body.getWorldQuaternion(Q1), at = body.getWorldPosition(T1);
    const q = Q2.copy(U.hq).slerp(live, wr), p = T2.copy(U.hp).lerp(at, wh);
    body.position.copy(par.worldToLocal(p));
    body.quaternion.copy(par.getWorldQuaternion(Q3).invert().multiply(q));
    if (this.P.mhb?.skel) this.P.mhb.skel.userData.dirty = true;
    return true;
  }
}
