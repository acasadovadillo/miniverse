// Two more small kinds for the shared base of src/fauna2.js (ROADMAP phase 5 «10 animals»): golden eagles and parrots.
// - Eagles, over mountains and high pine woods: one soars in wide slow circles far up, banking into the turn, its wings
//   held out and only now and then a few deep beats; it climbs and sinks with the thermals and gives a thin yelping call.
//   Now and then it stoops on a rabbit in the open (fauna2's own, never near people) or, over water, on a fish: wings
//   swept back, down at speed, a grab, and up again; with a rabbit it carries it off and goes. Never hunted, never a target.
// - Parrots, in warm woods, swamps and palm shores (the world has no jungle: these are its warm places): a small loud
//   flock, macaws or amazons, perched in one tree's crown, chattering; every while it moves on to another tree, and if
//   someone comes near it bursts out screeching and flies off to a tree farther away. They never touch anybody.
// Like the rest of fauna2 they are each game's own: not world state, not saved nor sent. ?aves2=0 (opciones.js): none.
// Movement modes 'soar' (eagles) and 'perch' (parrots): fauna2.js calls MOVES2[mode].spawn / .step.
import { B, climate, WATER_Y } from './world/biomes.js';
import { wrapX, dxOf, distOf } from './world/planet.js';
import { broadDims, pineDims, palmDims, canopyOf } from './world/treedims.js';
import { Audio } from './audio.js';

// As fauna2's SMALL (mode, biomes, hours, max, group, near, gone, fear, creep, r, cry, cryR), and: soar, its speed round
// the circle (m/s); alt, how high above the ground (m); ring, the circle's radius; reach, how far it sees a rabbit from;
// warm, the least warmth (climate T) a parrot lives in; fly, a parrot's flying speed; hop, how far it moves on to a tree
export const AVES2 = {
  eagle: { mode: 'soar', biomes: [B.ROCKY, B.PINES, B.SNOW], hours: [7, 19], max: 1, group: [1, 1], near: [40, 90], gone: 240,
    soar: 10, alt: [30, 55], ring: [22, 42], reach: 60, r: 0.5, cry: [30, 75], cryR: 150 },
  parrot: { mode: 'perch', biomes: [B.FOREST, B.SWAMP, B.BEACH], warm: 0.58, hours: [6, 19], max: 9, group: [4, 8], near: [14, 34], gone: 90,
    fear: 9, creep: 4.5, fly: 9, alt: [5, 9], hop: [15, 35], r: 0.12, cry: [5, 16], cryR: 42 },
};
const EAGLE = { hunt: [25, 70], dive: 21, climb: 3.2, carry: 25, abort: 9, people: 9, newAlt: [20, 40] };
const PARROT = { stay: [25, 70], seek: 12, delay: 0.7 };
const TREES = { oak: 1, fruit: 1, pear: 1, cherry: 1, swampTree: 1, palm: 1, pine: 1 };   // (what a parrot perches in)
const within = ([a, b]) => a + Math.random() * (b - a);
const C = {};   // (climate, reused)

// Its call, heard near enough (as fauna2's gulls'); k: how loud it is at its source
function call(F, a, p, K, kind, scared, k0 = 0.5) {
  if (!p) return;
  const d = distOf(p.x, p.y, a.x, a.y);
  if (d > K.cryR) return;
  const g = F.game, inside = !!(g.indoors || p.inside || g.underRoof);
  const k = k0 * Math.pow(1 - d / K.cryR, 1.3) * (inside ? 0.35 : 1), pan = g.wildlife?.panOf ? g.wildlife.panOf(p, a.x, a.y) : 0;
  Audio.animal?.(kind, pan, k, scared);
}
// The ground (or the water's top) under a point, for an eagle's height (it flies far above what is built)
const groundOf = (F, x, y) => Math.max(F.world.gen?.groundAt?.(x, y) || 0, WATER_Y);

// ---------- eagles ----------
const soar = {
  // One eagle, its circle centred at (x, y), over the mountains or the pines (in the rain they keep to their crags)
  spawn(F, kind, K, x, y, force) {
    if (!force && (F.game.days?.info?.rain || F.count(kind) >= K.max || !K.biomes.includes(F.world.gen.biomeAt(x, y)))) return;
    const R = within(K.ring), ang = Math.random() * 6.28, gnd = groundOf(F, x, y), alt = within(K.alt);
    F.list.push({ id: ++F.n, small: true, kind, mode: K.mode, x: wrapX(x + Math.cos(ang) * R), y: y + Math.sin(ang) * R, z: alt, base: gnd, gnd, gT: 0,
      lx: x, ly: y, ca: Math.random() * 6.28, ang, R, dir: Math.random() < 0.5 ? 1 : -1, alt, altT: within(EAGLE.newAlt),
      st: 'soar', yaw: 0, pitch: 0, roll: 0, wing: 0, flapT: within([4, 9]), flap: 0, sweep: 0,
      hunt: within(EAGLE.hunt), prey: null, tx: 0, ty: 0, dT: 0, carry: 0, cry: within([3, 12]) });
  },
  step(F, a, dt, who, p) {
    const K = AVES2[a.kind];
    if ((a.cry -= dt) <= 0) { a.cry = within(K.cry); call(F, a, p, K, 'eagle', false, 0.45); }
    if ((a.gT -= dt) <= 0) { a.gT = a.st === 'dive' ? 0.25 : 0.6; a.gnd = groundOf(F, a.st === 'dive' ? a.tx : a.x, a.st === 'dive' ? a.ty : a.y); }
    a.base += (a.gnd - a.base) * Math.min(1, dt * (a.st === 'dive' ? 2.5 : 0.35));
    a.wing += dt * 3.4;
    if (a.st === 'dive') { this.dive(F, a, dt, who, K); return; }
    // (wide circles round a centre that drifts slowly; on leaving, straight on and up, out of sight)
    let dx, dy;
    if (a.st === 'leave') { dx = Math.sin(a.yaw); dy = Math.cos(a.yaw); }
    else {
      a.ca += dt * 0.012; a.ang += a.dir * K.soar / a.R * dt;
      const cx = wrapX(a.lx + Math.cos(a.ca) * 25 + Math.cos(a.ang) * a.R), cy = a.ly + Math.sin(a.ca) * 25 + Math.sin(a.ang) * a.R;
      dx = dxOf(cx, a.x); dy = cy - a.y;
    }
    const l = Math.hypot(dx, dy) || 1e-6, sp = a.st === 'leave' ? K.soar * 1.3 : Math.min(K.soar * 1.6, K.soar + l * 0.3), k = Math.min(1, sp * dt / l);
    a.x = wrapX(a.x + dx * k); a.y += dy * k;
    if (a.st !== 'leave') a.yaw = Math.atan2(dx, dy);
    if ((a.altT -= dt) <= 0) { a.altT = within(EAGLE.newAlt); a.alt = within(K.alt); }   // (a thermal, or sinking out of one)
    const want = a.st === 'leave' ? K.alt[1] + 20 : a.alt, climb = Math.max(-1.2, Math.min(a.st === 'soar' ? 0.9 : EAGLE.climb, (want - a.z) * 0.4));
    a.z += climb * dt;
    a.pitch = climb * 0.08; a.roll = a.st === 'soar' ? a.dir * 0.32 : 0; a.sweep += (0 - a.sweep) * Math.min(1, dt * 2);
    // (it soars: its wings held still; a few slow beats now and then, and always while climbing hard after a stoop)
    if ((a.flapT -= dt) <= 0) { a.flap = a.flap ? 0 : 1; a.flapT = a.flap ? within([1.5, 3]) : within([6, 14]); }
    if (a.st === 'climb') { a.flap = 1; if (a.z > a.alt * 0.8) { a.st = 'soar'; a.flapT = 2; } }
    if (a.carry && (a.carry -= dt) <= 0 && a.st === 'soar') { a.carry = 0; a.st = 'leave'; }   // (off to eat it where it nests)
    if (a.st === 'soar' && !a.carry && (a.hunt -= dt) <= 0) { a.hunt = within(EAGLE.hunt); this.seek(F, a, who, K); }
  },
  // A rabbit in the open, far from anybody, below it; or, over water, a fish near the top
  seek(F, a, who, K) {
    let best = null, bd = K.reach;
    for (const r of F.list) {
      if (r.kind !== 'rabbit' || r.st === 'run') continue;
      const d = distOf(r.x, r.y, a.x, a.y);
      if (d < bd && F.far(r.x, r.y, EAGLE.people, who)) { bd = d; best = r; }
    }
    if (best) { a.prey = best; a.tx = best.x; a.ty = best.y; }
    else {
      const tx = wrapX(a.x + Math.sin(a.yaw) * 18), ty = a.y + Math.cos(a.yaw) * 18;
      if (!F.world.water(tx, ty) || !F.far(tx, ty, EAGLE.people, who)) return;
      a.prey = null; a.tx = tx; a.ty = ty;
    }
    a.st = 'dive'; a.dT = 0; a.gT = 0;
  },
  dive(F, a, dt, who, K) {
    const r = a.prey;
    if (r) { if (F.list.indexOf(r) < 0) { this.pullUp(a); return; } a.tx = r.x; a.ty = r.y; }
    a.dT += dt; a.flap = 0; a.roll = 0;
    if (a.dT > EAGLE.abort || !F.far(a.tx, a.ty, EAGLE.people, who)) { this.pullUp(a); return; }   // (people near: it lets it be)
    const dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy), sp = Math.min(EAGLE.dive, 4 + l * 1.5);
    if (l < 0.7 && a.z < 1.2) {   // (the grab)
      if (r) { const i = F.list.indexOf(r); if (i >= 0) { F.drop(i); a.carry = EAGLE.carry; } }
      else a.carry = Math.random() < 0.4 ? EAGLE.carry : 0;
      this.pullUp(a); return;
    }
    const k = Math.min(1, sp * dt / Math.max(l, 1e-6)), down = Math.max(2, Math.min(24, (a.z - 0.4) / Math.max(0.2, l / sp)));
    a.x = wrapX(a.x + dx * k); a.y += dy * k; a.z = Math.max(0.4, a.z - down * dt);
    a.yaw = Math.atan2(dx, dy); a.pitch = -Math.min(0.9, down * 0.05); a.sweep += (1 - a.sweep) * Math.min(1, dt * 3);
  },
  pullUp(a) { a.st = 'climb'; a.prey = null; a.alt = within(AVES2[a.kind].alt); a.gT = 0; a.hunt = within(EAGLE.hunt); },
};

// ---------- parrots ----------
// A tree for a perch near (x, y) within r (the nearest, its crown standing), or null. Rare: on arriving and moving on
function treeNear(F, x, y, r) {
  let best = null, bd = r;
  for (const o of F.world.harvestablesNear(x, y)) {
    if (!TREES[o.kind]) continue;
    const d = distOf(o.x, o.y, x, y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
// Where on that tree one perches (its slot: an angle round the crown): sets a.px, a.py, a.pz (above the ground)
function perchOn(a, o) {
  const k = o.kind, R = canopyOf(o) * 0.55;
  let z;
  if (k === 'pine') z = pineDims(o).H * 0.72;
  else if (k === 'palm') z = palmDims(o).H - 0.25;
  else { const d = broadDims(o, 0); z = d.cy + d.Ry * 0.55; }
  const rr = k === 'palm' ? 0.5 : R * (0.6 + Math.random() * 0.4);
  a.px = wrapX(o.x + Math.cos(a.slot) * rr); a.py = o.y + Math.sin(a.slot) * rr; a.pz = z + (Math.random() - 0.5) * 0.4;
}
const perch = {
  // A flock in a warm wood's tree near (x, y): macaws or amazons (one kind each flock)
  spawn(F, kind, K, x, y, force) {
    if (!force) {
      if (F.count(kind) >= K.max || !K.biomes.includes(F.world.gen.biomeAt(x, y))) return;
      if (climate(x, y, F.world.gen.seed, C).T < K.warm) return;
    }
    const o = treeNear(F, x, y, force ? 30 : 10);
    if (!o) return;
    const f = { n: 0, tree: o, gen: 1, t: within(PARROT.stay), sx: 0, sy: 0, scared: 0, leave: 0 }, sp = Math.random() < 0.5 ? 0 : 1, n = Math.round(within(K.group));
    for (let i = 0; i < n; i++) {
      const a = { id: ++F.n, small: true, kind, mode: K.mode, sp, flock: f, gen: 1, slot: Math.random() * 6.28, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0,
        st: 'sit', yaw: Math.random() * 6.28, pitch: 0.75, wing: Math.random() * 6, delay: 0, turn: within([2, 8]), alt: within(K.alt), cry: within(K.cry) };
      perchOn(a, o); a.x = a.px; a.y = a.py; a.z = a.pz;
      f.n++; F.list.push(a);
    }
  },
  step(F, a, dt, who, p) {
    const K = AVES2[a.kind], f = a.flock, q = F.nearest(a, who), d = F.nd;
    // (the flock's clock, shared out among its birds: n of them each take dt / n of it)
    if (f.scared > 0) f.scared -= dt / f.n;
    if (q && f.scared <= 0 && d < (q.crouch ? K.creep : K.fear)) { f.scared = 6; f.t = 0; f.sx = q.x; f.sy = q.y; }
    if ((f.t -= dt / f.n) <= 0) this.moveOn(F, f, K);
    if (a.gen !== f.gen) { a.gen = f.gen; a.delay = Math.random() * PARROT.delay; a.alt = within(K.alt); if (f.tree) perchOn(a, f.tree); else { a.px = f.hx; a.py = f.hy; a.pz = a.alt; } if (f.scared > 0) a.cry = Math.min(a.cry, Math.random() * 0.8); }
    if ((a.cry -= dt) <= 0) { a.cry = within(K.cry) * (a.st === 'sit' ? 1 : 0.4); call(F, a, p, K, 'parrot', f.scared > 0, a.st === 'sit' ? 0.3 : 0.5); }
    if (a.st === 'sit') {
      if (a.px !== a.x || a.py !== a.y) { if ((a.delay -= dt) <= 0) a.st = 'fly'; return; }
      if ((a.turn -= dt) <= 0) { a.turn = within([2, 8]); a.yaw += (Math.random() - 0.5) * 2; }   // (looking about, sidling)
      return;
    }
    a.wing += dt * 22;
    const dx = dxOf(a.px, a.x), dy = a.py - a.y, l = Math.hypot(dx, dy);
    if (l < 0.12 && Math.abs(a.z - a.pz) < 0.15) {
      if (!f.tree) { f.hx = wrapX(f.hx + Math.sin(a.yaw) * 40); f.hy += Math.cos(a.yaw) * 40; f.gen++; return; }   // (flying off: on and on)
      a.x = a.px; a.y = a.py; a.z = a.pz; a.st = 'sit'; a.pitch = 0.75; return;
    }
    const sp = Math.min(K.fly, 0.8 + l * 1.6), k = l > 1e-6 ? Math.min(1, sp * dt / l) : 1;
    a.x = wrapX(a.x + dx * k); a.y += dy * k;
    const want = l > 5 ? Math.max(a.pz, a.alt) : a.pz, vz = Math.max(-3, Math.min(4, (want - a.z) * 2));
    a.z += vz * dt;
    if (l > 0.05) a.yaw = Math.atan2(dx, dy);
    a.pitch = Math.max(-0.3, Math.min(0.4, vz * 0.1));
  },
  // The flock moves on to another tree (away from who scared it, farther then); with none near, it flies off for good
  moveOn(F, f, K) {
    const o0 = f.tree || { x: f.hx, y: f.hy };
    let ang = f.scared > 0 ? Math.atan2(o0.y - f.sy, dxOf(o0.x, f.sx)) : Math.random() * 6.28, o = null;
    const r = within(K.hop) * (f.scared > 0 ? 1.4 : 1);
    for (let i = 0; i < 3 && !o; i++, ang += (i % 2 ? 1 : -2) * 0.6) {
      o = treeNear(F, wrapX(o0.x + Math.cos(ang) * r), o0.y + Math.sin(ang) * r, PARROT.seek);
      if (o === f.tree) o = null;
    }
    f.tree = o; f.gen++; f.t = within(PARROT.stay);
    if (!o) { f.hx = wrapX(o0.x + Math.cos(ang) * r); f.hy = o0.y + Math.sin(ang) * r; f.t = 1e9; }
  },
};

export const MOVES2 = { soar, perch };
