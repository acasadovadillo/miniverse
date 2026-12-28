// Playing together live. The admin opens their server (multijugador.py) and publishes its address on GitHub; the
// others find it on signing in. The shared world is run by the game of the first one who comes in (the
// host, whoever it is: also without the admin), which saves it for everyone in mundo.enc; those who come later
// go into it with their own character (see livesync.js: what is everyone's and how the changes are shared out). If the
// host leaves, whoever reached the server earliest of those left goes on running it, without a cut. Each player sends
// the others how they are doing (where they are, where they face, whether they jump, what they hold and when they use
// it, and their look with the clothes they wear) and sees the others as one more person, with their name above. The
// chat reaches everyone, and what is dropped on the ground can be picked up by anyone. For now, together only in the
// outside world: in caves, each one goes on their own.
//
// With the server's world (server.js: the game in an invisible Chrome that multijugador.py opens), the world is always
// run by it, like a Minecraft server: if it arrives when someone else was already running it, it asks them for the
// world and that game hands it over and stays in it as one more. Whoever runs the world does not let it be touched far
// from where the one asking is, nor the rules be changed by someone who is not op: it gives it back to them as it was.
import { cleanRr } from './rodrest.js';
import { herdTail, heardAct } from './horseacts.js';
import { Net } from './net.js';
import { Person, HEAD_UNDER } from './entities.js';
import { Profile } from './accounts.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { SHARED, BLOBS, COLLECTIONS, ItemSync, diffChunk, applyOps, copy, unknownShared } from './livesync.js';
import { toB64 } from './vault.js';
import { onFault, reportFault } from './faults.js';
import { GAME_VERSION, compareVersions } from './version.js';
import { CHUNK } from './world/gen.js';
import { wrapIndex, PLANET, WORLD, dxOf } from './world/planet.js';
import { kitKey } from './kit.js';
import { EMOTE_KINDS } from './social.js';
import { vaultNet, vaultFromNet, vaultCutNet } from './speedvault.js';
import { climbNet, climbFromNet } from './climb.js';
import { handLit } from './handlamp.js';
import { holdOf, BULKY, BARROW, cleanBarrowKey, cleanCartKey } from './carry-items.js';
import { unpackBd, BD_MAX } from './body.js';
import { LAUNDRY_ON } from './laundry.js';
import { accentOf } from './ui/skin.js';
import { DOWN_KINDS } from './down.js';
import { Track, INTERP } from './interp.js';
import { apagada } from './opciones.js';
import { DROP_PHYS_ON, launch, disturb, ownDrop, heardMoves } from './dropphysics.js';
import { boatsLost, BOATS_ON } from './crew.js';
import { boatKind, TANK } from './boats.js';
import { t } from './i18n.js';
import { RELIEF_ON, heardIce, iceNews } from './dells.js';
import { splitUp } from './world/storey.js';
import { validVehicleId, SEATS_MOST } from './world/vehiclerec.js';

const SEND_EVERY = 0.1, IDLE_EVERY = 1;   // seconds between messages of how one is doing: moving and still
const SYNC_EVERY = 0.1;                   // how often the world's changes are sent
const POSES = ['sit', 'floorSit', 'lie', 'floorLie'];   // the postures, by their number (in each player's state)
// (the bath pose of Plan E, rest.js, goes as a sit, index 0, plus st.ba: never append 'bath' to POSES, an old client would
// read index 4 as kind undefined; this way it sees someone sitting in the tub)
const poseIndex = kind => (kind === 'bath' ? 0 : POSES.indexOf(kind));
// (st.mw: how wet the mud still is, in thirds, on the horse ridden and on the legs; 1 + horse + 4 × legs, or nothing while neither
// has mud. body._surface: what body.js worked out at its last tick, mudWet with it)
const third = v => (v > 0 ? Math.min(3, Math.round(v * 3)) : 0);
function mudWire(p, B) {
  const horse = p.mount && p.horseDirt > 0, legs = !!B?.bd && B._surface?.mud > 0;
  return horse || legs ? 1 + (horse ? third(p.horseMudWet) : 0) + 4 * (legs ? third(B._surface.mudWet) : 0) : undefined;
}
const BLOB_EVERY = 0.25, TIME_EVERY = 1, HERD_EVERY = 0.2;   // what is everyone's, the time, and where the animals are going
const HERD_FULL = 5;                       // s: the whole herd again, changed or not (sendHerd)
const HERD_AGAIN = 1;                      // s: after a whole herd for somebody new or an animal come or gone, another one this soon
const FULL_EVERY = 30;                     // (whoever runs the world) how often it sends the whole snapshot of what is everyone's by items
const HERD_SNAP = 8;                      // m: an animal the host has put farther than this is put there too (a called horse's jump-in)
const SNAP = 4;                           // if someone appears more than this many tiles from where they were, they jump there
const INTERP_ON = !apagada('interp');     // (drawn from a timed buffer, interp.js; ?interp=0: the lerp towards the last message, as before)
// Taking from the ground, playing together: whoever runs the world says who gets it (grab and got), so two never take the
// same thing. ?pickup=0: optimistic, as before. ASK_WAIT: s before a guest asks again; LEFT_KEEP: s the host remembers
// what is left of a drop it did not see thrown (a guest's word on its count is taken once, then the host's)
const PICKUP_ON = !apagada('pickup'), ASK_WAIT = 3, LEFT_KEEP = 600, LEFT_MOST = 400;
// A guest whose connection is cut keeps playing GRACE ms while it comes back (Net tries every 3 s); back in time, it sends
// what it did meanwhile and takes the world as whoever runs it has it now (rejoin). ?reconnect=0: out to the menu at once
const GRACE_ON = !apagada('reconnect'), GRACE = 20000;
// Taking away something placed, playing together: whoever runs the world says when it was not there to take (tookFirst).
// TAKE_LAYERS: the layers of what is taken away; TOOK_WAIT: s a guest's take may still be undone. ?placeno=0: as before
const PLACENO_ON = !apagada('placeno'), TAKE_LAYERS = new Set(['placed', 'floor', 'roof', 'rug', 'hang', 'rubble']), TOOK_WAIT = 10;   // (rubble: picked up, wreck.js)
// (st.ht: what a rider's horse does, by its number. Append only: the index travels. Plan F §3.3, drawn by three/animals.js)
export const HORSE_ACTS = ['rear', 'toss', 'shake', 'shy', 'slide', 'stumble', 'drink', 'graze'];
const MINE_FIRST = 3;                     // seconds during which what something drops on breaking belongs only to whoever broke it
const GIVE_FIRST = 5;                     // and during which what one drops is only for the others (that is how things are given)
const WORLD_WAIT = 20000;                 // the longest it waits for the host's world to arrive
const CLAIM_WAIT = 900;                   // on entering with no host, how long it waits in case someone else was also going to run it
const HOST_WAIT = 6000;                   // and how long it waits for whoever runs it to say it is ready
const REACH = 3;                          // chunks of the world around where each one is that they can touch
const OP_BLOBS = new Set(['rules', 'worldSpawn', 'weatherLock', 'difficulty']);   // what is everyone's that only ops change
// Another's fishing line (st.fb, fishing.js net): [x, y, phase 0-4, bite 0-4, weight class 0-3], or null if it is not that
const cleanFb = f => (Array.isArray(f) && f.length === 5 && f.every(Number.isFinite) && f.slice(2).every(Number.isInteger) && f[2] >= 0 && f[2] <= 4 && f[3] >= 0 && f[3] <= 4 && f[4] >= 0 && f[4] <= 3 ? f : null);
const ROD_OUT = { arm: -0.35, lean: 0 }, FISH_POSE = [null, ROD_OUT, ROD_OUT, { arm: -0.95, lean: -0.12 }, { arm: 0, lean: -0.04, both: true }];
const r2 = v => Math.round(v * 100) / 100, r1 = v => Math.round(v * 10) / 10;
const RIDE_NET = 20, RIDE_LEAD = 0.2;     // m/s: the most of st.rv taken from another; s it goes on for with no new message (two sends)
const DIVE_NET = 30;                      // (m: the most of st.dv taken from another; the deepest sea is about 12 m)
// (st.ht, sent while mounted: [what, count]. With none now, [-1, the last count]: a remote notes the count and plays
// nothing, so getting on again never replays the last act, and the first real one after it is new)
let htLast = 0;
const horseAct = h => {
  const i = h ? HORSE_ACTS.indexOf(h.kind) : -1;
  if (i >= 0 && Number.isInteger(h.seq)) { htLast = h.seq; return [i, h.seq]; }
  return [-1, htLast];
};
// (a guest) Not where whoever runs the world had an animal before this game's own move of it reached it: a horse just got off
// here went back to where it was mounted for a moment (a host from before did not follow its rider), and with one that does,
// slid after its walking rider until 'at' got there. Near or far: its new place or rider not yet sent ('at' not as last
// shared; one flush, BLOB_EVERY), or sent and not yet applied there (pending until acknowledged)
const herdLate = (S, a) => !!S && (S.pending(a.id, 'at') || S.pending(a.id, 'rider') || (S.base.has(a.id) && ((a.at !== undefined && !S.synced(a.id, 'at', a.at)) || !S.synced(a.id, 'rider', a.rider ?? undefined))));
const herdTo = (a, p) => { a.netTo = p; a.inside = !!p[2]; a.grazing = !!p[3]; if (p[5] || a.dogK) a.dogNet(p[5] | 0); if (p[6]) heardAct(a, p[6]); };   // (where an animal is going, from whoever runs the world; p[6]: a horse's Bow or shy, horseacts.js)
const session = Math.random().toString(36).slice(2, 6);   // (so dropped objects have unique names)

// Another player, as the others see them: they go where their messages say, smoothed
class RemotePlayer extends Person {
  constructor(peer) {
    super({ x: 0, y: 0, look: peer.look });
    Object.assign(this, { remote: true, id: peer.id, name: peer.name, z: 0, yaw: null, held: null, swing: 0, swingItem: null, cooldown: 0, to: null, fresh: true, kitKey: '' });
    this.track = INTERP_ON ? new Track() : null; this.at3 = [0, 0, 0];   // (where it is drawn: a timed buffer, interp.js)
  }
  // now: this game's clock (g.time), the start of a horse's new act (as the rider's own p.horseAct.t). at: when it arrived
  // (ms, performance.now: the tests pass their own)
  apply(st, now = 0, at = performance.now()) {
    this.to = [st.x, st.y, st.z || 0]; this.floor = st.fl || 0;   // (fl: the rock they stand on)
    // (with the buffer, a jump is measured from its last message, not from where it is drawn, ~0.1 s behind: a galloping
    // rider is not put ahead at every late message)
    if (this.fresh || (!this.track && Math.hypot(st.x - this.x, st.y - this.y) > SNAP)) { [this.x, this.y, this.z] = this.to; this.fresh = false; this.feet = null; this.track?.clear(); }
    // (ts: the sender's clock, ms. A game from before sends none: the lerp of before, the buffer stays empty; by arrival
    // times alone, messages that come in pairs made it jerkier than the lerp)
    if (!Number.isFinite(st.ts)) this.track?.clear();
    else if (this.track?.push(st.x, st.y, st.z || 0, at, st.ts)) this.feet = null;
    // (ba: bathing in a tub, Plan E: the pose goes as a sit and is read back as 'bath'. A game from before sends no ba)
    this.bathing = !!st.ba && Array.isArray(st.po) && st.po[0] === 0;
    this.pose = st.po ? { kind: this.bathing ? 'bath' : POSES[st.po[0]], yaw: st.po[1], h: st.po[2] } : null;   // (sitting or lying)
    // (bd: what is on their body, packed, body.js packBd: dirt, mud, wet, snow, blood, shivering, sweat. Only sent when
    // nonzero; without it, clean. grime is null when clean and only changes when bd does, so the drawing (actors.js,
    // RealPerson.setGrime) rewrites its uniforms only then: compare bd)
    const bd = Number.isInteger(st.bd) && st.bd > 0 && st.bd < BD_MAX ? st.bd : 0;   // (a value out of range from a broken peer: clean)
    // (cs: their worn clothes' dirt, 1..15, laundry.js; sent only when nonzero, by games with it. With ?ropasucia=0 it is
    // not read: their clothes drawn clean, as before. It rides on the grime object as cloth, and in the key bdk (bd and cs) for actors.js)
    const cs = LAUNDRY_ON && Number.isInteger(st.cs) && st.cs > 0 && st.cs < 16 ? st.cs : 0;
    // (cz: each garment's own, the feet, the legs, the upper body and the head, 4 bits each; a game from before sends none: cs for all)
    const cz = cs && Number.isInteger(st.cz) && st.cz > 0 && st.cz < 65536 ? st.cz : 0;
    // (mw: how wet their mud still is, mud.js, in thirds: 1 + the horse's + 4 × their legs'; sent only while either has mud.
    // A game from before sends none: their legs' mud dry, their horse's half dry, actors.js horseWet)
    const mw = Number.isInteger(st.mw) && st.mw > 0 && st.mw <= 16 ? st.mw - 1 : -1, bw = mw > 0 ? mw >> 2 : 0;
    this.horseMudWet = st.m && mw >= 0 ? (mw & 3) / 3 : undefined;
    if (bd !== (this.bd || 0) || cs !== (this.cs || 0) || cz !== (this.cz || 0) || bw !== (this.bw || 0)) {
      this.bd = bd; this.cs = cs; this.cz = cz; this.bw = bw; this.bdk = bd + (cs + cz * 16 + bw * 1048576) * BD_MAX;   // (cs + cz × 16 < 2^20)
      this.grime = bd || cs ? unpackBd(bd, this.grime || {}) : null;
      if (this.grime) {
        this.grime.mudWet = bw / 3;
        this.grime.cloth = cs / 15;
        if (cz) { const Q = (this.clothZ ||= new Float32Array(8)); for (let i = 0; i < 4; i++) Q[i] = ((cz >> (4 * i)) & 15) / 15; Q.fill(Q[2], 4); this.grime.cloths = Q; }
        else this.grime.cloths = null;
      }
    }
    Object.assign(this, { yaw: st.yaw ?? null, inside: !!st.in, mount: !!st.m, horseCoat: st.hc || null, horseBags: !!st.hb, boat: !!st.b, boatKind: st.b ? boatKind(st.bk) : this.boatKind, boatFuel: st.b ? Math.min(TANK, Math.max(0, +st.bf || 0)) : this.boatFuel || 0, aboard: st.pa || null, crouch: !!st.cr, gm: st.gm || 0, held: st.h || null, swing: st.sw || 0, swingItem: st.si || null, swingKind: typeof st.sk === 'string' ? st.sk : null, cooldown: st.cd || 0, bowPull: st.dr || 0 });   // (sk: a blow playing another gesture than its item's, gather.js strikeAt; actors.js checks it is one)
    // (their horse, Plan F §3.3, only sent while mounted: hb = 1 + how full the bags look (0 flat, 1 half, 2 bulging; a game
    // from before sends 1, flat); hd its dirt 0..3; hw winded; ht [what it does, its count]: a new count is played once, the
    // first one only noted, as em)
    const hb = Number.isInteger(st.hb) ? st.hb : st.hb ? 1 : 0;
    this.horseFill = st.m && hb > 1 ? Math.min(2, hb - 1) : 0;
    this.horseDirt = st.m && Number.isInteger(st.hd) ? Math.max(0, Math.min(3, st.hd)) / 3 : 0;
    this.horseWinded = !!st.m && !!st.hw;
    if (!st.m) this.horseAct = null;
    else if (Array.isArray(st.ht) && Number.isInteger(st.ht[0]) && Number.isInteger(st.ht[1])) {
      if (this.htSeq !== undefined && st.ht[1] !== this.htSeq && HORSE_ACTS[st.ht[0]]) this.horseAct = { kind: HORSE_ACTS[st.ht[0]], t: now, seq: st.ht[1] };
      this.htSeq = st.ht[1];
    }
    this.swim = !!st.na; this.sinkTo = st.na ? st.hu || 0 : 0;   // (swimming, and how much they sink or peek out)
    // (dv: diving, the depth below sink, smoothed like it in update; zz: asleep in a bed, entities.js. A game from before
    // sends neither: a swimmer at the surface, and awake)
    // (fr: a soap bath lately, body.js fresh: a fainter scent for the wild animals, presence.js. A game from before sends none)
    this.freshBath = !!st.fr;
    // (vs: seated in a motor vehicle, [its id, its seat: 0 driving, 1 beside, 2-4 behind], vehicles.js; drawn in its seat. A
    // game from before sends none; one from before T1 took only 0 and 1, and draws someone behind as merely sitting there)
    this.vseat = Array.isArray(st.vs) && validVehicleId(st.vs[0]) && Number.isInteger(st.vs[1]) && st.vs[1] >= 0 && st.vs[1] < SEATS_MOST && st.po ? [st.vs[0], st.vs[1]] : null;
    this.diveTo = st.na && Number.isFinite(st.dv) ? Math.max(0, Math.min(DIVE_NET, st.dv)) : 0;
    this.sleeping = !!st.zz;
    this.handLit = st.hl === 1;   // (the torch or the lamp in their hand gives light: handlamp.js, drawn by three/actors.js. A game from before sends none)
    this.fight = !!st.fi;   // (in a fist fight: the guard, brawl.js)
    // (on the ground, the body loose: down.js; [seq, kind, vx, vup, vy, hit]. three/ragdoll.js runs it here too)
    this.down = Array.isArray(st.dn) && Number.isFinite(st.dn[0]) ? (this.down?.seq === st.dn[0] ? this.down : { seq: st.dn[0], kind: DOWN_KINDS[st.dn[1]] || 'ko', v: [+st.dn[2] || 0, +st.dn[3] || 0, +st.dn[4] || 0].map(v => Math.max(-12, Math.min(12, v))), hit: typeof st.dn[5] === 'string' ? st.dn[5].slice(0, 8) : null }) : null;
    this.fb = cleanFb(st.fb);   // (their fishing line, fishing.js net: an older game sends none)
    this.fg = this.fb && (st.fg === 1 || st.fg === 2 || st.fg === 3) ? st.fg : 0;   // (their rig, fishing.js netRig: 0 the float)
    this.fk = this.fb?.[2] === 3 && st.fk >= 0 && st.fk <= 1 ? +st.fk : -1;   // (their line's tension, fishing.js netTug; -1: not sent)
    this.rr = cleanRr(st.rr);   // (their rod on its rest, rodrest.js net: an older game sends none)
    this.fishPose = this.fb && this.fb[2] > 0 ? FISH_POSE[this.fb[2]] : null;
    // (kt: the tools they carry, seen on their body: see kit.js. A game from before does not send it: none)
    this.kitKey = typeof st.kt === 'string' ? st.kt.slice(0, 160) : '';
    // (ac: their colour, 0-7, ui/skin.js ACCENTS. A game from before sends none, or a wrong one: the one of their name)
    this.accent = accentOf(this.name, st.ac);
    // (gt: the gait they move with, 0 walk, 1 jog or trot, 2 sprint or gallop: entities.js GAIT. A game from before does
    // not send it: undefined, and the drawing picks the gait by the speed alone, as it did)
    // (3: the canter, only riding: horseride.js GT)
    this.gait = st.gt === 0 || st.gt === 1 || st.gt === 2 || (st.gt === 3 && st.m) ? st.gt : undefined;
    // (rv: how fast their horse goes, m/s, only sent riding and moving: between two messages it goes on along its heading,
    // so it does not pulse ten times a second. A game from before sends none: as it was)
    this.rideV = st.m && Number.isFinite(st.rv) ? Math.max(0, Math.min(RIDE_NET, st.rv)) : 0;
    this.leads = typeof st.lh === 'string' ? st.lh.slice(0, 80) : null;   // (the horse they lead by the reins, horselead.js: a game from before sends none)
    // (ck: the cart they drive, its model key, and cv: where its axle is, [x, y, yaw]; only riding. cart.js draws it from where
    // their horse goes, put right by cv. A game from before sends neither: no cart)
    this.driving = st.m && typeof st.ck === 'string' ? cleanCartKey(st.ck) : null;
    this.cv = this.driving && Array.isArray(st.cv) && st.cv.length === 3 && st.cv.every(Number.isFinite) ? st.cv : null;
    this.toAge = 0;
    // (ca: what their arms carry, a log or a carcass: carry.js; or the wheelbarrow they push, its model key: barrow.js. Only
    // sent while carrying; an older game sends nothing. Riding or rowing, the big thing goes on the horse or in the bow: the
    // arms are free)
    const ca = typeof st.ca === 'string' ? st.ca.slice(0, 120) : null;
    this.pushing = ca && ca.startsWith(BARROW.ID) ? cleanBarrowKey(ca) : null;
    this.carrying = !this.pushing && ca && holdOf(ca) ? ca : null;   // (a big thing, or a thing in the hands: carry-items.js)
    this.armsBusy = this.pushing ? 'push' : this.carrying && !this.mount && !this.boat ? holdOf(this.carrying) : null;
    // (em, ek, ei, el: their gestures, social.js. A new count is a new gesture; the first one that arrives is only noted, so
    // coming in does not replay an old gesture. It is always sent, 0 before the first one, so the first gesture of a
    // session is seen too. A game from before sends neither)
    // (wp: a hurt arm held and a limp, wounds.js posture; a game from before sends none: nothing shown)
    this.woundPose = Array.isArray(st.wp) && st.wp.length === 4 && st.wp.every(Number.isFinite) ? { arm: st.wp[0], fore: !!st.wp[1], leg: st.wp[2], lk: Math.max(0, Math.min(1, st.wp[3] / 10)) } : null;
    if (Number.isInteger(st.em) && st.em !== this.emSeq) {
      // (ei: what they eat or drink, to show in their hand; a game from before sends none: the hand as it is. el: a push or a
      // pull at a gate's top rail, doorwalk.js; a game from before sends none: at chest height, as it was. ea: a blow on the
      // ground thrown with the left fist, brawl.js; none: the right)
      if (this.emSeq !== undefined && st.em > 0) this.emote = { k: EMOTE_KINDS[st.ek] || 'wave', t: 0, item: typeof st.ei === 'string' && /^[a-z0-9_]{1,40}$/.test(st.ei) ? st.ei : undefined, low: st.el === 1 || undefined, arm: st.ea === 1 ? 1 : undefined };
      this.emSeq = st.em;
    }
    // (vt: their speed vault over a fence, speedvault.js: [seq, ...] while it lasts, then seq alone; 0 before the first one, which
    // is seen too. As em: a new count is a new vault, the first one that arrives only noted. A game from before sends none.
    // The same count again, while it lasts: cut short in their game, so here too)
    const vs = Array.isArray(st.vt) ? st.vt[0] : Number.isInteger(st.vt) ? st.vt : undefined;
    if (Number.isInteger(vs) && vs !== this.vtSeq) {
      // (its clock from how far it had gone when sent; drawn from the timed buffer, the jump shows INTERP.DELAY ms after its
      // message: the vault's clock as much behind)
      if (this.vtSeq !== undefined && vs > 0 && Array.isArray(st.vt) && !st.m && !st.na) { this.vault = vaultFromNet(st.vt, this.track ? INTERP.DELAY / 1000 : 0); if (this.vault) this.vault.seq = vs; }
      this.vtSeq = vs;
    } else if (vs > 0 && this.vault?.seq === vs) vaultCutNet(this.vault, st.vt);
    // (cl: their climb onto something, climb.js: as vt, [seq, ...] while it lasts, then seq alone. A game from before sends none)
    const cn = Array.isArray(st.cl) ? st.cl[0] : Number.isInteger(st.cl) ? st.cl : undefined;
    if (Number.isInteger(cn) && cn !== this.clSeq) {
      if (this.clSeq !== undefined && cn > 0 && Array.isArray(st.cl) && !st.m && !st.na) { this.climb = climbFromNet(st.cl, this.track ? INTERP.DELAY / 1000 : 0); if (this.climb) this.climb.seq = cn; }
      this.clSeq = cn;
    }
  }
  // (as the player's, entities.js: three/fx.js puts bubbles over a diver's head)
  get headUnder() { return this.swim && (this.sink || 0) + (this.dive || 0) > HEAD_UNDER; }
  // w: the world, if they are in it. z goes over the ground where they step (surfaceAt); next to dug ground that ground
  // changes at once from one tile to the next, and smoothing z apart from x and y one saw them rise before falling into the
  // hole, or sunk in the bottom on climbing out. There the feet's height is smoothed, and z comes from it and from the
  // ground where they go now at: this game's clock in ms, as in apply. The buffer gives where it is now; a passenger (a
  // boat's or a cart's bench) is put each frame by crew.js or cart.js in to, and goes there as before
  update(dt, w, at = performance.now()) {
    if (!this.to) return;
    const k = 1 - Math.exp(-dt * 12), T = this.track && !this.aboard ? this.track.sample(at, this.at3) : null;
    let [x, y, z] = T || this.to;
    if (T) { this.toAge = 0; this.depthAt(w); this.x = x; this.y = y; return this.lift(dt, w, k, x, y, z, true); }
    if (this.rideV > 0 && this.yaw !== null) {
      this.toAge = Math.min(RIDE_LEAD, (this.toAge || 0) + dt);
      x += Math.sin(this.yaw) * this.rideV * this.toAge; y += Math.cos(this.yaw) * this.rideV * this.toAge;
    }
    this.depthAt(w);
    return this.lift(dt, w, k, x, y, z, false);
  }
  // (the water where they go, to draw them: with the feet on the bottom wading, or swimming; see actors.js)
  depthAt(w) { this.depth = w?.waterDepth && !this.boat && !this.aboard && this.gm !== 3 ? w.waterDepth(this.x, this.y) : 0; }   // (the spectator flies: as in their game, no water)
  // The height, sinking and diving towards (x, y, z); placed: x and y are already there (the buffer), and z too away from digs
  lift(dt, w, k, x, y, z, placed) {
    this.sink = (this.sink || 0) + ((this.sinkTo || 0) - (this.sink || 0)) * k;
    this.dive = (this.dive || 0) + ((this.diveTo || 0) - (this.dive || 0)) * k;
    if (this.dive < 1e-3 && !this.diveTo) this.dive = 0;
    const dug = !!w && !this.boat && (w.digNear?.(x, y) || w.digNear?.(this.x, this.y));
    if (dug) this.feet ??= w.surfaceAt(this.x, this.y) + this.z;
    if (!placed) { this.x += (x - this.x) * k; this.y += (y - this.y) * k; }
    if (!dug) { this.z = placed ? z : this.z + (z - this.z) * k; this.feet = null; return; }
    this.feet += (w.surfaceAt(x, y) + z - this.feet) * k;
    this.z = this.feet - w.surfaceAt(this.x, this.y);
  }
}

export class Live {
  constructor(game) {
    this.game = game;
    this.net = null;
    this.url = null;
    this.status = 'off';      // off | connecting | nokey | on | error
    this.error = '';
    this.joined = false;      // whether one is playing with the others
    this.role = null;         // playing together: 'host' (your game runs the shared world) or 'guest' (someone else runs it)
    this.claimAt = null;      // entering with no host: when one asked to run the world (whoever asked first wins)
    this.ops = null;          // the op users (admin mode), as the server gives them; null if it does not
    this.serverConns = new Set();   // the server world's connections (the server itself says so, not they)
    this.idleMinutes = 0;     // (/setidletimeout in the terminal: after so many minutes without moving, it kicks you)
    this.peers = new Map();   // connection → { id, name, host, playing, look, entity, sc }
    this.onChange = null;     // (for the menu: the state or who is here changes)
    this.onHostLeft = null;   // (for the menu: one must leave the shared world, and why: 'lost' or 'conflict')
    this.onHost = null;       // (for the menu: your game now runs the world)
    this.onServerSave = null; // (for the menu: the server asks to save now, /save-all)
    this.say = null;          // (for the chat: say(text, kind))
    this.sent = 0; this.lastSent = ''; this.swings = 0; this.lastSwing = 0; this.lastLook = null;
    this.pending = new Set();     // chunks of the world that changed since they were last sent
    this.synced = new Map();      // chunk → how it was the last time it was sent (or came from the host)
    this.blobs = {};              // what is everyone's that does not go in the chunks, as it was last sent
    // (the animals, the family and the farm, item by item: see COLLECTIONS in livesync.js. seq: the number of your
    // last sending of those changes; syncMode: how they were shared out last round; wholeSent: what was sent whole to the
    // older games; ackHost: (guest) whom you send yours to; fullDue: (whoever runs it) it is time to send the whole
    // snapshot)
    this.items = Object.fromEntries(Object.keys(COLLECTIONS).map(k => [k, new ItemSync(k)]));
    this.seq = 0; this.lastMode = null; this.wholeSent = {}; this.ackHost = null; this.fullDue = false;
    this.timers = { sync: 0, blob: 0, time: 0, herd: 0, full: 0, herdFull: Infinity };   // (herdFull: Infinity, the next herd goes whole)
    this.clockBase = null;        // (guest) the host's time: { c, at, run, sh, db } (sh: how much the clock was moved; db: its day 0)
    this.solo = null;             // (guest) their usual game, with their world: what is saved
    this.wanted = null;           // (guest) waiting for the host's world
    this.dropN = 0;
    this.extraShared = {};        // (the world's things from a newer version: saved again as they are; see unknownShared)
    this.faultSent = -Infinity;   // (when this game's last fault was sent to the server's terminal)
    this.newer = null;            // the version newer than yours that another connected game has (see checkVersion)
    this.onOutdated = null;       // (for the menu: there is a new version, one must reload)
    this.onServerRestart = null;  // (the server's world: /update in the terminal; save before it is closed)
    onFault(f => this.sendFault(f));
  }
  get host() { return [...this.peers.values()].find(p => p.host) || null; }
  get hostConn() { for (const [conn, p] of this.peers) if (p.host) return conn; return null; }
  get others() { return [...this.peers.values()]; }
  get guest() { return this.role === 'guest'; }
  // Someone else is playing with you (the server world does not count)
  get othersPlaying() { return this.joined && this.others.some(p => p.playing && !p.server); }
  // Your game runs the world and nobody else is in it: only then can it slow down (the tool wheel's slow motion). As a
  // guest the world is someone else's, even with nobody else in it
  get aloneInWorld() { return !this.guest && !this.othersPlaying; }
  changed() { this.onChange?.(); }
  setStatus(s, error = '') { this.status = s; this.error = error; this.changed(); }

  // ---------- connection ----------
  async connect(url) {
    if (this.url === url && this.net) return;
    this.close();
    this.url = url;
    this.setStatus('connecting');
    const key = await Profile.worldKey();
    if (this.url !== url) return;
    const net = this.net = new Net(url, key, {
      up: () => this.up(),
      down: () => this.lost(),
      join: () => { if (this.status === 'nokey' && !Profile.server) this.net.sendPlain({ need: Profile.id }); },   // (in case it is the admin, who arrives)
      leave: conn => this.drop(conn, true),
      msg: (conn, m) => this.receive(conn, m),
      plain: (conn, p) => this.plain(conn, p),
      ops: list => this.setOps(list),
      welcome: m => this.welcome(m),
      server: m => this.fromServer(m),
    });
    // (if it does not answer at first, it keeps showing the error but goes on trying: a freshly
    // opened tunnel takes a little while to work)
    try { await net.open(); } catch (e) { if (this.net === net && !net.ready) this.setStatus('error', e.message); }
  }
  // It was cut (or never got in): it keeps trying. If it was already showing the error, it goes on showing it;
  // if it was connected, it warns after a while of not getting back.
  lost() {
    if (this.status === 'kicked') { this.dropAll(); return; }   // (you were kicked or it was closed: no new attempts)
    const out = this.joined && (this.guest || !Profile.admin);
    this.dropAll();
    // (a guest waits a moment for the connection to come back: cutOff; whoever ran the world goes out as before, the others
    // already run it without them)
    if (out && GRACE_ON && this.guest && !Profile.server && this.game.player && !this.leaving) this.cutOff();
    else if (out) this.leave('lost');   // (with no server only the admin plays: the others leave, the host saving the world)
    if (this.status === 'error') return;
    this.setStatus('connecting');
    clearTimeout(this.lostTimer);
    this.lostTimer = setTimeout(() => { if (this.net && !this.net.ready && this.status === 'connecting') this.setStatus('error', t('live.cut')); }, 10000);
  }
  // (a guest) Cut off: it goes on playing here; out to the menu if it is not back within GRACE ms
  cutOff() {
    if (this.cut) return;
    const c = this.cut = { at: Date.now(), timer: setTimeout(() => { if (this.cut === c) { this.cut = null; this.leave('lost'); } }, GRACE) };
    hud.toast(t('net.cut'), 'net');
  }
  // (a guest) Back within the grace: once whoever runs the world is there again, what was done meanwhile goes to it first
  // and then the world comes back as it has it (resync). No host in time, or no world: out, as before
  async rejoin() {
    const c = this.cut;
    if (!c || c.busy) return;
    c.busy = true;
    try {
      if (!(await this.waitHost(HOST_WAIT)) || this.cut !== c || !this.joined || !this.guest) throw new Error('no host');
      this.retarget(this.hostConn);   // (this game's conn is a new one: what it sent per item before the cut, never acked, goes again)
      this.flush();
      const world = await this.requestWorld(true);
      if (this.cut !== c || !this.joined) return;
      this.resync(world);
      clearTimeout(c.timer); this.cut = null;
      hud.toast(t('net.back'), 'net');
    } catch (e) {
      if (this.cut === c) { clearTimeout(c.timer); this.cut = null; this.leave('lost'); }
    }
  }
  // (a guest) The world as whoever runs it has it now, chunk by chunk, as its changes (applyChunk: the wheelbarrow, the
  // chests' locks… see what changed). Caves are yours ('u:')
  resync(world) {
    const w = this.game.world;
    for (const [k, d] of Array.isArray(world?.deltas) ? world.deltas : []) {
      if (typeof k !== 'string' || k.startsWith('u:') || !d || typeof d !== 'object') continue;
      const ops = diffChunk(w.deltas.get(k) || {}, d);
      this.synced.set(k, copy(d));
      if (ops.length) this.applyChunk(k, ops);
    }
    if (BOATS_ON) this.game.crew?.resynced(Array.isArray(world?.deltas) ? world.deltas : []);   // (the boat rowed or moored meanwhile: crew.js)
  }
  close() {
    clearTimeout(this.cut?.timer); this.cut = null;
    if (this.net && this.joined) this.net.send({ t: 'bye' });
    this.net?.close();
    this.net = null; this.url = null;
    this.dropAll();
    if (this.status !== 'off') this.setStatus('off');
  }
  // On entering (or coming back after a cut): greet or, without the world's key, ask the admin for it
  up() {
    // (to the server: whose account it is, for the ops, the bans and the whitelist; the server's world, its pass)
    const srv = Profile.server;
    this.net.sendServer(srv ? { t: 'pase', pase: srv.pase, v: GAME_VERSION } : { t: 'ident', user: Profile.id, v: GAME_VERSION });   // (v: see version.js)
    if (this.net.need) this.giveKeys();
    // (the admin playing alone in the world when the server appears: their game runs it, so the others can come in)
    if (this.net.key && Profile.admin && this.game.player && !this.joined && this.newer === null) this.join(null, 'host');   // (newer: not with an old version)
    if (this.net.key) { this.setStatus('on'); this.hi(null, true); if (this.cut) this.rejoin(); }   // (back after a cut: cutOff)
    else if (srv) this.setStatus('nokey');   // (the server's world: the server gives it the keys with its pass)
    else { this.setStatus('nokey'); this.net.sendPlain({ need: Profile.id }); }
  }
  // The admin, on the same computer as the server, gives it the keys for the server's world (it only asks for them
  // that way, never through the tunnel)
  giveKeys() {
    const s = Profile.serverSecrets();
    if (s) { this.net.sendServer({ t: 'secrets', ...s }); this.net.need = false; }
  }
  // The same with the game connected to the server through the tunnel: over a separate connection, inside the computer
  // (url)
  handOver(url) {
    const s = Profile.serverSecrets();
    if (!s || this.handing === url) return;
    this.handing = url;
    let ws;
    try { ws = new WebSocket(url); } catch { this.handing = null; return; }
    ws.onmessage = e => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t !== 'you') return;
      if (m.need) { ws.send(JSON.stringify({ t: 'ident', user: Profile.id, v: GAME_VERSION })); ws.send(JSON.stringify({ t: 'secrets', ...s })); }
      setTimeout(() => ws.close(), 500);
    };
    ws.onerror = () => { this.handing = null; };
  }
  // (host) The holes there are today in the ponds' ice, to who has just come in (dells.js iceNews)
  tellIce(conn, peer) {
    if (this.role !== 'host' || !this.joined || !peer.playing || peer.toldIce) return;
    peer.toldIce = true;
    const m = iceNews(this.game);
    if (m) this.net?.send(m, conn);
  }
  hi(to = null, ask = false) {
    const g = this.game;
    const look = g.player ? g.appearance() : null;
    this.net?.send({ t: 'hi', id: Profile.id, name: g.player?.name || Profile.name, host: this.joined && this.role === 'host' && !!g.player, admin: Profile.admin, server: !!Profile.server, playing: this.joined && !!g.player, look, ask, v: GAME_VERSION, w: WORLD, perItem: 1, wb: 1, law: 1, pk: PICKUP_ON ? 1 : undefined, vh: 1, ve: 1, vs: 1, rl: RELIEF_ON ? 1 : undefined, bo: BOATS_ON ? 1 : undefined }, to);   // (perItem: entiende lo de todos por elementos; wb: knows the wheelbarrow, barrow.js; pk: arbitrates taking from the ground; ve: a vehicle's engine at will, carengine.js; vs: knows the vehicles' seats, children riding included, vehicles.js)
    this.lastLook = look; this.lastLookJson = JSON.stringify(look);
  }
  plain(conn, p) {
    // The admin gives the world's key to whoever asks for it (their keys file says whether it really is that account:
    // only that account can open what is left for it there)
    if (p.need && Profile.admin) Profile.grant(p.need).then(() => this.net?.sendPlain({ granted: p.need }, conn)).catch(() => {});
    if (p.granted && p.granted === Profile.id && this.status === 'nokey') {
      Profile.reopenWorldKey().then(key => { if (key && this.net) { this.net.key = key; this.up(); } });
    }
  }

  // ---------- ops and the server ----------
  // The ops are given by the server's terminal (/op, /deop): they can use the commands (/gamemode, /tp, /give…)
  setOps(list) {
    const was = this.amOp;
    this.ops = Array.isArray(list) ? new Set(list.map(u => String(u).toLowerCase())) : null;
    if (this.game.player && this.amOp !== was) hud.toast(t(this.amOp ? 'live.op' : 'live.no_op'), 'net');
    this.changed();
  }
  // Is this account op? (null: the server does not say)
  isOp(id) { return this.ops ? this.ops.has(String(id || '').toLowerCase()) : null; }
  // Are you? (without a server that says so, only the admin, who owns the world)
  get amOp() { return Profile.server || this.local ? true : this.isOp(Profile.id) ?? Profile.admin; }   // (local: in your local world you rule, as in a one-player world)   // (the server's world, always: it runs the terminal's)
  // What the server says on entering: who the server's world is, whether the world is saved, and the idle limit
  welcome(m) {
    this.serverConns = new Set(m.servers || []);
    this.idleMinutes = m.idle || 0;
    if (m.autosave === false) this.game.worldSaving = false; else if (m.autosave === true) this.game.worldSaving = true;
  }
  // What the server itself sends from its terminal
  fromServer(m) {
    if (m.t === 'say') { const said = t('live.server_says', { text: String(m.text) }); this.say?.(said, 'say'); hud.toast(said, 'net'); }
    else if (m.t === 'save') { this.say?.(Profile.server ? 'Guardando el mundo…' : t('live.server_saving'), 'sys'); this.onServerSave?.(); }
    else if (m.t === 'need') { if (Profile.admin) this.giveKeys(); }
    else if (m.t === 'servers') { this.serverConns = new Set(m.ids || []); for (const [c, p] of this.peers) if (p.server && !this.serverConns.has(c)) p.server = false; }
    else if (m.t === 'autosave') { this.game.worldSaving = !!m.on; this.say?.(t(m.on ? 'live.autosave_on' : 'live.autosave_off'), 'sys'); }
    else if (m.t === 'idle') this.idleMinutes = m.minutes || 0;
    else if (m.t === 'cmd' || m.t === 'tps') this.onServerCmd?.(m);
    // /tp from the server's terminal: home, or to where another player is (your game knows it)
    else if (m.t === 'tp') this.serverTp(m);
    // (the server's world: its keys, the first time it shows its pass)
    else if (m.t === 'secretos') { if (Profile.server && !this.net?.key && m.key) this.onKeys?.(m); }
    // (/update in the terminal: the server's world saves and the server closes it to open it with the new code)
    else if (m.t === 'restart') this.onServerRestart?.(m);
    // (/restore and /backup in the terminal: the server's world opens that copy of the world, or makes one with a name)
    else if (m.t === 'restore' || m.t === 'keep') { if (Profile.server) (m.t === 'restore' ? this.onServerRestore : this.onServerKeep)?.(m); }
    // (a warning from the server for the admin: their token expires soon)
    else if (m.t === 'notice') this.onNotice?.(m);
    else if (m.t === 'kicked' || m.t === 'stop') {
      if (m.outdated) this.outdated(typeof m.v === 'string' ? m.v : '');   // (the server has a newer version)
      const why = m.t === 'stop' ? t('live.closed') : m.reason || t('live.kicked');
      this.setStatus('kicked', why);
      if (this.joined) this.leave(m.t === 'stop' ? 'stop' : 'kicked', why);
      else if (Profile.server) this.net?.sendServer({ t: 'saved' });   // (the server's world with no world open: nothing to save)
    }
  }
  serverTp(m) {
    const g = this.game;
    if (!this.joined || !g.player || Profile.server) return;
    if (m.home) { if (g.teleportHome(true)) hud.toast(t('live.home'), 'net'); return; }
    const to = String(m.to || '').toLowerCase(), peer = this.others.find(p => p.playing && p.id === to);
    if (peer?.entity && peer.sc === 'world' && g.teleport(peer.entity.x, peer.entity.y, true)) hud.toast(t('live.taken', { name: peer.name }), 'net');
  }
  // A copy of the world (already encrypted with the world's key: the server cannot open it) for it to keep
  // name: a fixed copy with that name (only the server's world: /backup, before /update and /restore), which the
  // server never deletes
  backup(bytes, name = null) { if ((this.joined && this.role === 'host') || (name && Profile.server)) this.net?.sendServer({ t: 'backup', d: toB64(bytes), ...(name && { name }) }); }
  // The players with that name (their account's or their character's, ignoring case; @a: everyone; @s: you),
  // among those playing: [{ me: true } or { conn, peer }]
  playersNamed(name) {
    const n = name.toLowerCase(), g = this.game, out = [];
    if (n === '@a' || n === '@s' || n === String(Profile.id).toLowerCase() || n === g.player?.name.toLowerCase()) out.push({ me: true });
    if (n !== '@s' && this.joined) for (const [conn, peer] of this.peers) if (peer.playing && !peer.server && (n === '@a' || peer.id === n || peer.name?.toLowerCase() === n)) out.push({ conn, peer });
    return out;
  }
  // Takes another player somewhere ({ x, y }) or home ({ home: true }): their game does it, if an op asks it
  sendTp(conn, where) { this.net?.send({ t: 'tp', ...where }, conn); }

  // ---------- mensajes ----------
  receive(conn, m) {
    let peer = this.peers.get(conn);
    if (m.t === 'hi') {
      const was = peer?.playing, wasHost = peer?.host;
      peer = { ...peer, id: m.id, name: m.name, host: !!m.host, admin: !!m.admin, server: !!m.server && this.serverConns.has(conn), playing: !!m.playing, look: m.look, v: typeof m.v === 'string' ? m.v : '', w: typeof m.w === 'string' ? m.w : '', perItem: !!m.perItem, barrows: !!m.wb, law: !!m.law, pk: !!m.pk, vehicles: !!m.vh, engine: !!m.ve, vseats: !!m.vs, rl: !!m.rl, bo: !!m.bo };   // (vh: arbitrates who drives a motor vehicle, vehicles.js; ve: writes its engine's en)
      if (was && !peer.playing) this.gone(peer);   // (out to the menu: what they pushed is parked where they were, barrow.js)
      if (!peer.playing) this.hide(peer);
      this.peers.set(conn, peer);
      if (!was) peer.toldIce = false;
      this.tellIce(conn, peer);
      if (peer.entity && m.look) peer.entity.look = m.look;
      if (m.ask) this.hi(conn);
      if (this.joined && this.game.player && !peer.server && peer.playing !== !!was) hud.toast(t(peer.playing ? (Profile.server ? 'live.entered' : 'live.playing') : 'live.left', { name: peer.name }), 'net');
      if (peer.host) { this.hostName = peer.name; clearTimeout(this.waitTimer); }
      // Two running the world (one was cut and came back, or they came in at once): the one who reached the server
      // first goes on. The server's world, always: if your game has just given it the world, it hands it over and stays
      // in it; if not, it leaves and comes back
      if (peer.host && this.joined && this.role === 'host') {
        if (Profile.server) this.hi(conn);
        else if (peer.server) { if (this.gaveTo === conn) this.yieldTo(conn); else this.leave('conflict'); }
        else if (conn < this.net.me) this.leave('conflict');
        else this.hi(conn);
      }
      if (wasHost && !peer.host) this.hostGone();
      this.checkVersion(peer, conn);
      this.changed();
      return;
    }
    // Someone comes in with no host and asks to run the world: if you already run it, you tell them; if you had asked
    // too, whoever asked first wins (and, at the same time, whoever reached the server first)
    if (m.t === 'claim') {
      if (this.joined && this.role === 'host') this.hi(conn);
      else if (this.claimAt !== null) {
        if (this.claimAt < m.at || (this.claimAt === m.at && this.net.me < conn)) this.net.send({ t: 'claim', at: this.claimAt }, conn);
        else this.lostClaim = true;
      }
      return;
    }
    if (!peer) return;
    const g = this.game, fromHost = peer.host && this.guest;
    switch (m.t) {
      case 'st':
        if (!peer.playing) { peer.playing = true; this.changed(); this.tellIce(conn, peer); }
        if (!m.sc) { if (peer.sc === 'world') this.gone(peer); this.hide(peer); return; }   // (out of the world: to the menu, or into a cave)
        if (m.sc === 'world') peer.at = [m.x, m.y];   // (to know what they can touch)
        if (!peer.entity && peer.look) peer.entity = new RemotePlayer(peer);
        peer.entity?.apply(m, g.time);
        // (a gesture of theirs goes in the same clean-up as the neighbors': drawn far away or never, it does not wait)
        if (peer.entity?.emote && peer.entity.emote.at === undefined) { peer.entity.emote.at = g.time; g.social?.emoting.add(peer.entity); }
        peer.sc = m.sc;
        break;
      case 'look':
        peer.look = m.look;
        if (peer.entity) peer.entity.look = m.look;
        break;
      case 'chat':
        if (m.say) this.say?.(`[${peer.name}] ${m.k === 'reload' ? t('live.reload') : m.text}`, 'say');   // (an op's /say)
        else if (m.me) this.say?.(`* ${peer.name} ${m.text}`, 'me');   // (/me)
        else if (m.adv) this.say?.(t('live.adv', { name: peer.name, what: m.text }), 'say');   // (with announceAdvancements)
        else if (m.dm) this.say?.(t('live.dm', { name: peer.name, what: m.text }), 'dm');   // (/msg)
        else this.say?.(`<${peer.name}> ${m.text}`);
        break;
      case 'bye':
        if (this.joined && peer.playing && g.player && !peer.server) hud.toast(t('live.left', { name: peer.name }), 'net');
        this.gone(peer);
        peer.playing = false;
        this.hide(peer);
        if (peer.host) { peer.host = false; this.hostGone(); }
        this.changed();
        break;
      // The shared world
      case 'want': if (this.role === 'host' && g.player) { if (peer.old) { this.tellOld(conn, peer); break; } this.sendWorld(conn); if (m.re) this.resend(conn); if (peer.server) this.gaveTo = conn; } break;   // (old: with an old version it does not come in; re: a guest back from a cut)
      case 'world': if (this.wanted && peer.host) { clearTimeout(this.wanted.timer); this.wanted.resolve(m); this.wanted = null; } break;
      case 'w':
        if (fromHost) this.applyChunk(m.c, m.ops);
        else if (this.takes(peer) && Array.isArray(m.ops)) {
          const TK = !peer.old && PLACENO_ON ? this.takesIn(m.c, m.ops) : null;   // (what they take away, as it is here before anything goes in)
          // (a chest another holds, and the locks: chestlock.js. First: a wheelbarrow or cart whose window another has open is
          // not taken, and its record is then refused below as a take without its tile)
          // (the motor vehicles' records first, also far from where the guest is: who drives, where it is; vehicles.js)
          const VA = !peer.old ? g.vehicles?.arbitrate(peer, m.c, m.ops) : null, edit = !peer.old && this.mayEdit(peer, m.c);
          // (the boats being rowed: who took one, who moored it; crew.js)
          const BO = BOATS_ON && !peer.old ? g.crew?.arbitrate(peer, m.c, VA ? VA.rest : m.ops, edit) : null, raw = BO ? BO.rest : VA ? VA.rest : m.ops;
          const CL = edit ? g.chestlock?.arbitrate(peer, m.c, raw) : null, held = CL ? CL.ok : raw;
          // (the wheelbarrow's fields are arbitrated apart, also far from where the guest is: barrow.js arbitrate)
          const B = !peer.old ? g.barrow : null, A = B ? B.arbitrate(peer, m.c, held, edit) : null;
          // (moored boats untied that were not here to untie: another took them first. The guest gets off: crew.js lost)
          const BL = BOATS_ON ? boatsLost(g.world.deltas.get(m.c), raw, edit) : [];
          if (BO) BL.push(...BO.lost);
          if (BL.length || BO?.lostR.length) this.net.send({ t: 'boatno', c: m.c, ids: BL, r: BO ? BO.lostR : undefined }, conn);   // (r: the records not given, crew.js)
          const base = A ? A.rest : held;
          const TR = g.traps?.arbitrate(m.c, base), free = TR ? TR.ok : base;   // (the fish traps are only whoever decides': traps.js)
          const BZ = g.business?.arbitrate(peer, m.c, free), open = BZ ? BZ.ok : free;   // (the businesses, and what stands in them: business.js)
          const LW = g.law?.arbitrate(m.c, open), lawful = LW ? LW.ok : open;   // (what was taken from the stalls, and the office while somebody is in the cell: law.js)
          const LT = g.lots?.arbitrate(peer, m.c, lawful), deeded = LT ? LT.ok : lawful;   // (the plots' deeds, and what is built on somebody else's plot: lots.js)
          const TG = g.tables?.arbitrate(m.c, deeded), tab = TG ? TG.ok : deeded;   // (the table games are only whoever decides': tablegames.js)
          const WK = g.works?.arbitrate(m.c, tab), built = WK ? WK.ok : tab;   // (the crew's sites are only whoever decides': works.js)
          const PA = g.plans?.arbitrate(peer, m.c, built), rest = PA ? PA.ok : built, mine = [...(A ? A.ok : []), ...(VA ? VA.ok : []), ...(BO ? BO.ok : [])];
          const W = edit ? g.wear?.arbitrate(m.c, rest) : null, ok = W ? W.ok : rest;   // (what they build is stamped here: wear.js)
          if (edit) { if (ok.length || mine.length) this.applyChunk(m.c, [...ok, ...mine]); if (W?.back.length) this.net.send({ t: 'w', c: m.c, ops: W.back }, conn); }
          else { if (mine.length) this.applyChunk(m.c, mine); if (rest.length) this.refuse(conn, peer, m.c, rest); }
          if (BO) { if (BO.back.length) this.net.send({ t: 'w', c: m.c, ops: BO.back }, conn); g.crew.arbitrated(peer, BO); }
          if (CL?.back.length) this.net.send({ t: 'w', c: m.c, ops: CL.back }, conn);
          if (TR) this.net.send({ t: 'w', c: m.c, ops: TR.back }, conn);
          if (BZ?.back.length) this.net.send({ t: 'w', c: m.c, ops: BZ.back }, conn);
          if (LW) this.net.send({ t: 'w', c: m.c, ops: LW.back }, conn);
          if (LT?.back.length) this.net.send({ t: 'w', c: m.c, ops: LT.back }, conn);
          if (TG) this.net.send({ t: 'w', c: m.c, ops: TG.back }, conn);
          if (PA?.back.length) this.net.send({ t: 'w', c: m.c, ops: PA.back }, conn);   // (plans of a building: plans.js)
          if (WK?.back.length) this.net.send({ t: 'w', c: m.c, ops: WK.back }, conn);
          if (A) { if (A.back.length) this.net.send({ t: 'w', c: m.c, ops: A.back }, conn); B.afterArbitrate(m.c, A, peer); }
          if (VA?.back.length) this.net.send({ t: 'w', c: m.c, ops: VA.back }, conn);
          if (TK) this.tookFirst(conn, m.c, TK);
        }
        break;
      case 's':
        if (!BLOBS[m.name]) { this.unknownBlob(peer, m, fromHost); break; }
        if (!(fromHost || this.takes(peer))) break;
        if (!fromHost && peer.old) { this.net.send({ t: 's', name: m.name, v: BLOBS[m.name].get(g) }, conn); this.tellOld(conn, peer); break; }   // (with an old version it is not allowed)
        if (!fromHost && OP_BLOBS.has(m.name) && this.isOp(peer.id) === false) { this.net.send({ t: 's', name: m.name, v: BLOBS[m.name].get(g) }, conn); this.warn(peer, `${peer.name} ha intentado cambiar ${m.name} sin ser op (no se deja)`); break; }
        BLOBS[m.name].set(g, m.v);
        if (fromHost) this.blobs[m.name] = JSON.stringify(BLOBS[m.name].get(g));   // (the host shares it out to everyone on its next round)
        if (fromHost && this.items[m.name]) this.items[m.name].reset(g);   // (whole, from an older game: what is shared out starts from here)
        break;
      // What is everyone's, item by item (see COLLECTIONS in livesync.js). The guest gets it from whoever runs the
      // world: first, their own unsent changes are sent (so they are not lost), and their own that were not applied
      // there yet are not overwritten (ack); with full, it is the whole snapshot. Whoever runs it gets it from a guest:
      // it applies it (what is not allowed is given back) and shares it out on its round. The server's world gets it
      // from whoever ran it while it is handed over: as its own
      case 'el': {
        const sync = this.items[m.name];
        if (!sync || !Array.isArray(m.ops) || !this.joined) break;
        if (fromHost) {
          if (this.ackHost !== conn) { this.retarget(conn); this.flushItems(); }   // (someone else runs it: your unapplied changes, to them)
          const mode = this.syncMode();
          if (mode !== this.lastMode) this.switchMode(mode);
          this.flushItems(m.name);
          const ack = m.ack?.[this.net.me];
          sync.apply(g, m.ops, true, Number.isFinite(ack) ? ack : null, { full: !!m.full });
        } else if (this.takes(peer) && !peer.old) {
          const back = sync.apply(g, m.ops, false, null, { trusted: peer.host && !!Profile.server, peer });   // (peer: the guard asks who sent it, Plan F §3.2)
          if (Number.isFinite(m.seq)) peer.seq = Math.max(peer.seq ?? -1, m.seq);
          if (back.length) this.net.send({ t: 'el', name: m.name, ops: back, ack: this.acks() }, conn);
        }
        break;
      }
      case 'time': if (fromHost) this.clockBase = { c: m.c, at: g.time, run: m.run, sh: m.sh, db: m.db }; break;
      case 'herd':
        if (!fromHost || !Array.isArray(m.p)) break;
        // (p[3]: whether it is grazing, head down; p[4]: which animal it is. The old ones do not send it: they go in the order
        // of the list and, if one was born or died and the new list has not arrived yet, it waits for it. By its id, one
        // that is not in the list of whoever runs it (of a kind their game does not know: see ranch.unknown) does not stop the
        // others)
        if (m.p[0]?.length > 4) { const by = new Map(g.ranch.animals.map(a => [a.id, a])), S = this.items.animals; for (const p of m.p) { const a = by.get(p[4]); if (a && !herdLate(S, a)) herdTo(a, p); } }
        else if (m.p.length === g.ranch.animals.length) m.p.forEach((p, i) => herdTo(g.ranch.animals[i], p));
        if (m.k) g.family.place(m.k);
        break;
      // Someone knocks at a door: it sounds if you are near (and, if it is yours, it tells you)
      case 'greet': if (!Profile.server && this.joined) g.social.heard(conn, peer, m); break;   // (someone greets: social.js)
      case 'hug': if (!Profile.server && this.joined) g.couple?.heard(conn, peer, m); break;   // (your partner asks for a kiss or a hug: couple.js)
      case 'tk': if (!Profile.server && this.joined) g.talk?.heard(conn, peer, m); break;
      case 'bw': if (this.joined) g.brawl?.heard(conn, peer, m); break;   // (a fist fight: brawl.js; the server takes only where the neighbours lie)   // (someone talks with a neighbour: talk.js)
      case 'wed': if (!Profile.server && this.joined) g.missions?.heardWed(conn, peer, m); break;   // (a proposal and its answer: missions/wedding.js)
      case 'nw': if (!Profile.server && this.joined) g.gossip?.heard(conn, peer, m); break;   // (your partner did something good: gossip.js)
      // The law (law.js): where Ramiro is and who is arrested (from whoever runs the world), what a guest says they did or asks for
      case 'law': if (fromHost) g.law?.netAt(m); break;
      case 'arrest': if (fromHost && !Profile.server && this.joined) g.law?.onArrest(m); break;
      case 'lawok': if (fromHost) g.law?.netOk(m); break;
      case 'crime': if (this.takes(peer) && !peer.old) g.law?.heardCrime(peer, m); break;
      case 'lawdo': if (this.takes(peer) && !peer.old) g.law?.heardDo(conn, peer, m); break;
      case 'dead': if (this.takes(peer) && !peer.old) g.deaths?.heard(peer, m); break;   // (somebody died of a guest's fists: deaths.js)
      case 'let': if (this.takes(peer) && !peer.old) g.rentout?.heard(peer, m); break;   // (the tenants of a guest's houses: rentout.js)
      case 'catch': if (!Profile.server && this.joined) g.fishing?.heard(peer, m); break;   // (a record or a trophy: fishing.js)
      case 'wp': g.route?.heard(conn, peer, m); break;   // (a map pin shared by someone: route.js)
      case 'mk': g.marks?.heard(conn, peer, m); break;   // (the marks your couple put on their map: mapmarks.js)
      // A neighbour's passing remark about another player (Plan E §4.5, §6: { t: 'rmk', npc, rc, li }): the same bubble here,
      // and that neighbour keeps quiet a while. Cosmetic, nothing arbitrated; remarks.js checks the indexes
      case 'rmk': if (!Profile.server && this.joined && g.player) g.remarks?.heard?.(m, peer, conn); break;
      case 'knock':
        if (this.joined && g.player && g.scene === g.world && Math.hypot(g.player.x - m.x, g.player.y - m.y) < 25) { Audio.knock(); if (Math.hypot(g.player.x - m.x, g.player.y - m.y) < 12) hud.toast(t('live.knock', { name: peer.name }), 'net'); }
        break;
      // Having a baby: the one on the other side of the bed pressed their heart
      case 'love':
        if (this.joined) g.family.heard(conn);
        break;
      // An op takes you somewhere else (/tp), gives you something (/give), kills you (/kill), sets where you respawn
      // (/spawnpoint) or changes your game mode (/gamemode). Your game does it, if an op asks
      case 'tp': case 'give': case 'kill': case 'spawn': case 'gamemode':
      case 'clear': case 'effect': case 'xp': case 'recipe': case 'achievement': case 'title':
        if (this.joined && g.player && !Profile.server && this.trusted(conn, peer)) g.fromOp(m, peer.server ? t('live.server') : peer.name);
        break;
      // What is asked of whoever runs the world (/summon, /kill @e), if an op asks
      case 'summon': case 'killmobs':
        if (this.role === 'host' && g.player && this.trusted(conn, peer)) g.fromHost(m);
        break;
      // An op who plays in the world your game runs changes the time (/time)
      case 'settime':
        if (this.role !== 'host' || !this.isOp(peer.id) || !(m.madrid || (Number.isFinite(m.h) && m.h >= 0 && m.h < 24))) break;
        if (m.madrid) g.days.realHour(); else g.days.setHour(m.h);
        this.timers.time = Infinity;
        g.onSave?.();
        if (Profile.server) this.say?.(`${peer.name} ha cambiado la hora (/time)`, 'sys');
        break;
      // The creatures outside (mobs.js): where they are (from whoever runs the world), which one is hit by whom (to
      // whoever runs it), whom they bite and who killed one (from whoever runs it)
      case 'noise': if (peer && this.joined && !this.guest) g.wildlife?.presence.heard(peer, m); break;   // (a loud thing where another player is, for the wild animals: presence.js)
      case 'ice': if (this.joined && peer.playing) heardIce(g, m); break;   // (holes broken in a pond's ice: dells.js)
      case 'fz': if (this.joined && peer.playing) g.fauna2?.share.heard(conn, peer, m); break;   // (another player's wild rabbits and gulls: faunashare.js)
      case 'tn': if (!Profile.server && this.joined && peer.playing) g.townshare?.heard(conn, peer, m); break;   // (the cars and the people of a town: townshare.js)
      case 'fzhit': if (this.joined && peer.playing) g.fauna2?.share.taken(m); break;   // (one of mine, shot by them)
      case 'mobs': if (fromHost && Array.isArray(m.m)) g.mobs.netList(m.m); break;
      case 'wild': if (fromHost && Array.isArray(m.w)) g.wildlife.netList(m.w); break;
      // Arrows: everyone sees them fly and the one that is gone stops being seen (if it hits someone, to: whom). One stuck
      // from the other player is asked of them in order to pick it up (arrowtake: see archery.js)
      case 'arrow': g.archery.ghost(m, conn); break;
      case 'fell': if (this.joined) g.felling?.heard(m); break;   // (a tree another player brings down: felling.js)
      case 'gunshot': if (this.joined) g.firearms?.heard(m, peer); break;   // (another player's shot, heard: firearms.js)
      // (a fault in someone else's game: the server's world prints it in its terminal, one per minute and player)
      case 'fault': if (Profile.server && typeof m.text === 'string' && g.time - (peer.faultAt ?? -99) >= 60) { peer.faultAt = g.time; this.say?.(`Fallo en el juego de ${peer.name}: ${m.text.slice(0, 240)}`, 'sys'); } break;
      case 'arrowgone': g.archery.gone(m.id, Number.isFinite(m.to) ? m.to : null); break;
      case 'arrowtake': g.archery.asked(m.id, conn); break;
      case 'hitm': if (this.takes(peer)) g.mobs.hitBy(conn, peer, m); break;
      case 'hita': if (this.takes(peer)) g.hunt.hitBy(conn, peer, m); break;
      // (a guest's places found before R7, for this world to keep them: explore.js)
      case 'places': if (this.role === 'host' && g.player && this.takes(peer) && !peer.old && !peer.toldPlaces) { peer.toldPlaces = true; g.places.keepFound(m.k); } break;   // (once per connection: looking them up costs)
      case 'preydead': if (fromHost) g.hunt.killed(m); break;
      case 'hurt': if (fromHost && this.joined && g.player && g.gamemode === 'survival' && g.combat.invuln <= 0 && Number.isFinite(m.dmg)) { const from = { x: m.x, y: m.y, type: typeof m.k === 'string' && /^[a-z0-9_]{1,24}$/.test(m.k) ? m.k : undefined }; if (m.fl) g.combat.hitAbove(Math.min(20, m.dmg), from); else g.combat.hit(Math.min(20, m.dmg), from); } break;   // (k: what hit you, for the armour's wear and the wound, combat.js; a game from before sends none. fl: never below the floor of the difficulty, a boar's charge: wildlife.js)
      // The hunt of Plan R3-4 (huntcode.js, wildlife.js): a deer call blown by a guest, a roar of a stag nobody sees, a dog searching a trail
      case 'call': if (this.takes(peer)) g.huntcode?.calledBy(peer, m); break;
      case 'roar': if (fromHost) g.wildlife.roarHeard(m.x, m.y); break;
      case 'dsearch': if (this.takes(peer)) g.ranch.searchBy?.(peer, m); break;
      case 'mobdead': if (fromHost) g.mobs.killed(m); break;
      // What is dropped on the ground
      case 'drop':
        if (this.joined && g.world) {
          const d = { id: m.id, extra: m.extra, count: m.k || 1, ttl: m.ttl, x: m.x, y: m.y, z: m.z, vz: m.vz, t: m.dt, scene: g.world, nid: m.n, owner: peer.id, free: !!m.free, back: !!m.back, born: g.time };
          // (soltarfisica: thrown, it flies here as there, from the same hand at the same speed; from a game without it, p is not sent)
          const P = m.p;
          if (DROP_PHYS_ON && Array.isArray(P) && P.length === 4 && P.every(Number.isFinite) && Math.abs(P[0]) < 40 && Math.abs(P[1]) < 40 && Math.abs(P[2]) < 40 && Math.abs(P[3]) < 500) launch(d, P[3], P[0], P[1], P[2]);
          d.by = peer.id; d.cl = 1;
          g.gather.drops.push(d);
        }
        break;
      case 'dm': if (this.joined && peer.playing) heardMoves(g, peer, m.l); break;   // (dropped things another player pushed, kicked or threw: where they go and stop, dropphysics.js)
      case 'bm': if (this.joined && peer.playing) g.loosebig?.heard(m); break;   // (a log or a sack rolling where another player let it go: loosebig.js)
      // (k: what is left of it, when only part was taken; without k, or from a game from before, all of it. To whoever
      // runs the world it is also the word that it is gone: a late ask for it gets nothing)
      case 'take': {
        if (typeof m.n !== 'string') break;
        const i = g.gather.drops.findIndex(d => d.nid === m.n), k = Number.isInteger(m.k) && m.k > 0 ? m.k : 0;
        if (i >= 0) { if (k) g.gather.drops[i].count = Math.min(g.gather.drops[i].count || 1, k); else { const [gone] = g.gather.drops.splice(i, 1); if (gone.ph) disturb(g, gone); } }
        if (this.role === 'host' && !fromHost) this.leftOf(m.n, k);
        break;
      }
      case 'grab': if (this.role === 'host' && this.joined && this.takes(peer)) this.grabbed(conn, m); break;   // (a guest asks to take a drop)
      case 'got': if (fromHost) this.gotten(m); break;   // (and the answer: how many are theirs)
      // A motor vehicle another drives here: where it goes ('vh'), and being hit hard by one ('vhit'): vehicles.js
      case 'vh': if (peer.playing && peer.sc === 'world') g.vehicles?.heard(conn, peer, m); break;
      case 'vhit': if (peer.playing && peer.sc === 'world') g.vehicles?.hitBy(conn, peer, m); break;
      case 'placeno': if (fromHost && Array.isArray(m.k)) this.notYours(m.k); break;   // (what this game took away here was gone already, or not let go)
      case 'boatno': if (fromHost && Array.isArray(m.ids)) g.crew?.lost(m.ids.filter(i => typeof i === 'string').slice(0, 8), Array.isArray(m.r) ? m.r.slice(0, 8) : null); break;   // (a boat untied here was taken first: crew.js)
    }
  }
  // Whether what someone asks counts as an op's: they are one, or it is the server's world (the server says so)
  trusted(conn, peer) { return !!this.isOp(peer.id) || this.serverConns.has(conn); }
  // (host) The world's changes that are accepted: the guests' (the server's world, also from whoever ran it
  // until it arrived). What is touched, near where whoever touches it is (ops, anywhere: /fill)
  takes(peer) { return this.role === 'host' && (!peer.host || !!Profile.server); }
  mayEdit(peer, k) {
    if (!peer.at || this.isOp(peer.id)) return true;
    const [cx, cy] = k.split(',').map(Number);
    return Math.abs(wrapIndex(cx - Math.floor(peer.at[0] / CHUNK), CHUNK)) <= REACH && Math.abs(cy - Math.floor(peer.at[1] / CHUNK)) <= REACH;
  }
  // Not allowed: what they tried to change is given back to them as it is here (a layer that is not here, empty if it
  // was one of tiles: their game creates it again that way, and taking it away altogether would never end)
  refuse(conn, peer, k, ops) {
    const cur = this.game.world.deltas.get(k) || {}, isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
    const back = ops.map(([f, c, v]) => (c === undefined || c === null ? (cur[f] !== undefined ? [f, null, cur[f]] : isMap(v) ? [f, null, {}] : [f]) : cur[f]?.[c] === undefined ? [f, c] : [f, c, cur[f][c]]));
    this.net.send({ t: 'w', c: k, ops: back }, conn);
    if (peer.old) this.tellOld(conn, peer);
    else this.warn(peer, `${peer.name} ha intentado cambiar el mundo lejos de donde está (no se deja)`);
  }
  // ---------- versions ----------
  // Each game says its version in the greeting (v; the older ones do not say it: older than any). The one with the
  // old version does not touch the world: if it is your game, you leave the shared world (saving) and are asked to reload
  // the page; if it is another, whoever runs the world does not give it the world nor let it change it (old) and tells it
  // so. The server's world, if it is the old one, goes on running it (what it does not know it keeps as it is: see
  // knownItem in items.js) and warns in its terminal that it must be brought up to date (/update)
  checkVersion(peer, conn) {
    const cmp = compareVersions(peer.v, GAME_VERSION), g = this.game;
    // (the old server's world is given the world: it will run it anyway. But to nobody of another world, worldversion.js)
    peer.old = (cmp < 0 && !peer.server) || peer.w !== WORLD;
    if (cmp > 0) {
      if (Profile.server) { if (this.toldNewer !== peer.v) { this.toldNewer = peer.v; this.say?.(`${peer.name} tiene una versión más nueva del juego (${peer.v}) que este mundo del servidor (${GAME_VERSION}): escribe /update en este terminal para ponerlo al día (si no lo conoce, cierra multijugador.py y vuelve a abrirlo).`, 'sys'); } }
      // (you run the world and the server's world arrives with the new version, after /update: before leaving you give it
      // the world, with what was done while it was opening, which would otherwise be lost. You leave on handing it over
      // (yieldTo) or, if it does not ask, after a while)
      else if (this.joined && this.role === 'host' && peer.server && this.serverConns.has(conn)) this.outdatedLater(peer.v);
      else this.outdated(peer.v);
    } else if (cmp < 0 && peer.server && !this.toldServerOld && (Profile.admin || this.amOp)) {
      this.toldServerOld = true;
      const text = t('live.server_old', { v: peer.v || t('live.no_version') });
      if (g.player) hud.toast(text, 'net'); else this.serverOld = text;
      this.changed();
    }
  }
  // There is a version newer than yours (another game or the server has it): you leave the shared world and the menu says
  // so (if it was already known, only the warning is not repeated: if you managed to get in, you leave all the same)
  outdated(v) {
    clearTimeout(this.outdatedTimer); this.pendingNewer = null;
    const fresh = this.newer === null || compareVersions(v, this.newer) > 0;
    if (fresh) this.newer = v;
    if (this.joined && this.game.player) {
      if (this.guest && this.hostConn !== null && this.pending.size) this.flush();   // (the last thing you did, to whoever runs it)
      this.leave('outdated');
    }
    if (fresh) this.onOutdated?.(v);
  }
  outdatedLater(v) {
    if (this.pendingNewer) return;
    this.pendingNewer = v;
    this.outdatedTimer = setTimeout(() => this.outdated(v), WORLD_WAIT + HOST_WAIT);
  }
  // (host, or a guest who may become one) What is everyone's that this game does not know, from a newer game (or from
  // whoever runs it): it is kept as it is with the world (extraShared, see worldOf) and whoever runs it shares it out
  // to the others, so it does not go backward. (That is why a new blob in livesync.js is named the same as its SHARED
  // key)
  unknownBlob(peer, m, fromHost) {
    if (typeof m.name !== 'string' || !m.name || m.name in BLOBS || !(m.name in unknownShared({ [m.name]: 1 }))) return;   // (neither what is known nor what was retired)
    if (fromHost) { this.extraShared[m.name] = m.v; return; }
    if (!this.takes(peer) || peer.old || compareVersions(peer.v, GAME_VERSION) <= 0) return;
    this.extraShared[m.name] = m.v;
    this.net.send({ t: 's', name: m.name, v: m.v });
  }
  // (host) A game with an old version is told through the chat, which the games from before the version was
  // sent also show; once per connection. And in the server's terminal, once
  tellOld(conn, peer) {
    if (peer.toldOld) return;
    peer.toldOld = true;
    this.net.send({ t: 'chat', say: true, text: t('live.reload'), k: 'reload' }, conn);   // (k: whoever knows it reads it in their own language)
    if (Profile.server) this.say?.(`${peer.name} tiene una versión anterior del juego (${peer.v || 'sin número'}): no puede tocar el mundo hasta que recargue la página.`, 'sys');
  }
  // (the server's world reports it in the terminal; at most once every half minute per player)
  warn(peer, text) {
    if (!Profile.server || this.game.time - (peer.warned ?? -99) < 30) return;
    peer.warned = this.game.time;
    this.say?.(text, 'sys');
  }
  hide(peer) { peer.entity = null; peer.sc = null; }
  // A player leaves the world (bye, cut off, the menu, a cave): the wheelbarrow they pushed is parked where they were
  // (cut: without a word, perhaps to come back; the boat they rowed waits a moment, crew.js)
  gone(peer, cut = false) { try { if (this.joined && peer?.id) { this.game.crew?.peerGone(peer, cut); this.game.barrow?.peerGone(peer.id, peer.at || null); this.game.vehicles?.peerGone(peer.id); } } catch (e) { console.warn(e); } }
  drop(conn, gone = false) {
    const peer = this.peers.get(conn);
    if (!peer) return;
    if (gone) {
      if (this.joined && peer.playing && this.game.player && !peer.server) hud.toast(t('live.gone', { name: peer.name }), 'net');
      this.gone(peer, true);
      this.peers.delete(conn);
      if (peer.host) this.hostGone();
      this.changed();
    } else this.hide(peer);
  }
  dropAll() { for (const p of this.peers.values()) this.hide(p); this.peers.clear(); this.changed(); }
  // The host has left: whoever reached the server first among those still playing goes on running it (if it is
  // you, from now; if it is someone else, it waits for them to say so and, if they do not, you run it)
  hostGone() {
    if (!this.joined || !this.guest || !this.game.player || this.leaving || this.hostConn !== null) return;   // (someone else already runs it: the server's world)
    const me = this.net?.me;
    if (me === null || me === undefined) return this.leave('lost');
    const first = [...this.peers].filter(([, p]) => p.playing && !p.host).every(([c]) => c > me);
    clearTimeout(this.waitTimer);
    if (first) this.becomeHost();
    else this.waitTimer = setTimeout(() => { if (this.joined && this.guest && this.hostConn === null) this.becomeHost(); }, HOST_WAIT);
  }
  becomeHost() {
    const g = this.game, was = this.hostName || t('live.host');
    this.role = 'host'; this.clockBase = null; this.hostName = g.player?.name || Profile.name;
    // (what is everyone's by items: what the one before did not manage to share out, or yours that was not applied, you
    // have and the others do not, or the other way round: the whole snapshot, now, leaves everyone as you are)
    for (const s of Object.values(this.items)) s.inflight.clear();
    Object.assign(this, { ackHost: null, fullDue: true });
    this.timers.herdFull = Infinity;   // (the whole herd first: sendHerd)
    for (const a of g.ranch.animals) { delete a.netTo; a.grazing = false; }   // (the animals and the children, now your game moves them)
    for (const e of g.family.ents.values()) delete e.netTo;
    this.hi();
    hud.toast(t('live.you_host', { name: was }), 'net');
    this.onHost?.();
  }
  // The server's world arrived while your game ran the world: from now on it runs it (it has the world as it is:
  // your game has just given it) and you go on playing in it as one more. Your own things are saved in your game (the
  // admin, who saves the world in theirs, with the world as it is now)
  yieldTo(conn) {
    const g = this.game;
    if (!this.solo) this.solo = { save: { ...g.snapshot(), worldAt: Date.now() }, deltas: new Map([...g.world.deltas].map(([k, d]) => [k, copy(d)])) };
    Object.assign(this, { role: 'guest', gaveTo: null, clockBase: { c: g.world.clock, at: g.time, run: true }, hostName: this.peers.get(conn)?.name || 'Servidor' });
    this.hi();
    hud.toast(t('live.server_hosts'), 'net');
    this.onYield?.();
    if (this.pendingNewer) this.outdated(this.pendingNewer);   // (it has a newer version: it already has the world, you leave)
  }
  // Leaving the shared world (the connection was cut, someone else already ran it, or the server kicked you or is
  // closing)
  leave(why, text = '') {
    if (!this.game.player || this.leaving) return;
    this.leaving = true;
    this.onHostLeft?.(why, text);
  }

  // ---------- entering with no host ----------
  // The others are told you are going to run the world, and it waits a moment in case someone else runs it or had
  // asked before. Returns true if it is your turn (and until join, you answer the others that you run it)
  async claim() {
    this.claimAt = Date.now(); this.lostClaim = false;
    this.net.send({ t: 'claim', at: this.claimAt });
    await new Promise(r => setTimeout(r, CLAIM_WAIT));
    if (this.lostClaim || this.host?.playing) { this.claimAt = null; return false; }
    return true;
  }
  unclaim() { this.claimAt = null; }
  // Waits for someone to say they run the world (true) or for a while to pass (false)
  waitHost(ms = HOST_WAIT) {
    return new Promise(resolve => {
      const t0 = Date.now(), check = () => (this.host?.playing ? resolve(true) : Date.now() - t0 > ms ? resolve(false) : setTimeout(check, 150));
      check();
    });
  }

  // ---------- entering the host's world (guest) ----------
  // It asks for it and waits for it to arrive: { deltas, shared }
  // re: back from a cut (rejoin): whoever runs the world also sends again what is everybody's (resend)
  requestWorld(re = false) {
    const conn = this.hostConn;
    if (conn === null || !this.host?.playing) return Promise.reject(new Error(t('live.not_playing')));
    if (this.wanted) { clearTimeout(this.wanted.timer); this.wanted.reject(new Error('superseded')); this.wanted = null; }   // (one left waiting, from the loading screen: menus.js enter)
    return new Promise((resolve, reject) => {
      this.wanted = { resolve, reject, timer: setTimeout(() => { this.wanted = null; reject(new Error(t('live.no_world'))); }, WORLD_WAIT) };
      this.net.send({ t: 'want', re: re ? 1 : undefined }, conn);
    });
  }
  // (whoever runs the world) To a guest back from a cut: what is everybody's that is not in the chunks, as it is now (it missed
  // the changes), and soon the whole picture of the per-item collections (fullDue, to everybody)
  resend(conn) {
    const g = this.game;
    for (const [name, b] of Object.entries(BLOBS)) if (!COLLECTIONS[name]) this.net.send({ t: 's', name, v: b.get(g) }, conn);
    this.fullDue = true;
  }
  // (host) Sends it: first, whatever was pending to those already in, so everyone starts from the same
  sendWorld(conn) {
    const g = this.game, snap = g.snapshot();
    this.flush();
    if (this.syncMode() === 'items') this.flushItems();
    for (const [k, d] of g.world.deltas) if (!k.startsWith('u:') && !this.synced.has(k)) this.synced.set(k, copy(d));
    this.net.send({ t: 'world', ...this.worldOf(snap, g.world.deltas) }, conn);
  }
  // The shared world as it stands (what is sent to whoever comes in and what the host saves for everyone), with
  // its planet's card (each planet, its file)
  // (shared.world: said twice, because a game of before the Earth that saves it again writes its own planet, but keeps what it does not know)
  worldOf(snap, deltas) { return { planet: PLANET, deltas: [...deltas].filter(([k]) => !k.startsWith('u:')), shared: { ...this.extraShared, ...Object.fromEntries(SHARED.map(k => [k, snap[k]])), world: WORLD } }; }
  // The game whoever enters the shared world starts with: their own, with that world (and their own caves)
  enter(solo, world) {
    const her = solo.save;
    this.extraShared = unknownShared(world.shared);
    const save = { ...her, places1: 0, village: 0, lots: 0, wear: null, law: null, missions: [], deaths: null, npcBones: null, groundDrops: null, glut: null, relief: null, tenants: null, projects: null, ...world.shared, sharedWorld: true, player: { ...her.player, inside: false, boat: false, br: undefined, bw: undefined, mount: false, ...(her.livePos || {}) } };
    const deltas = new Map(world.deltas);
    for (const [k, v] of solo.deltas) if (k.startsWith('u:')) deltas.set(k, v);
    return { save, deltas };
  }
  // What is saved in the guest's game: their own things as they are now, with their usual world (not the shared one)
  // and where they were left in the shared one, to go back there next time
  guestSave(snap, deltas) {
    const s = this.solo.save, { x, y, boat, mount, bk, bf, br, bw } = snap.player, out = { ...snap, livePos: { x, y, boat, mount, bk, bf, br, bw } };
    for (const k of SHARED) { if (k in s) out[k] = s[k]; else delete out[k]; }
    out.player = { ...snap.player, x: s.player.x, y: s.player.y, inside: s.player.inside, boat: s.player.boat, bk: s.player.bk, bf: s.player.bf, br: s.player.br, bw: s.player.bw, mount: s.player.mount };
    const d = new Map([...this.solo.deltas].filter(([k]) => !k.startsWith('u:')));
    for (const [k, v] of deltas) if (k.startsWith('u:')) d.set(k, v);
    return { save: out, deltas: d };
  }

  // ---------- in the game ----------
  // Starts playing with the others: running the shared world yourself ('host') or in the one someone else runs
  // ('guest'). solo: your usual game (what is saved in yours; the admin, who saves the world in theirs, without it
  // when they run it). Or stops doing so, on going back to the menu.
  join(solo = null, role = solo ? 'guest' : 'host') {
    const g = this.game;
    Object.assign(this, { joined: true, role, solo, leaving: false, clockBase: null, claimAt: null, gaveTo: null, hostName: role === 'host' ? g.player?.name || '' : this.host?.name || '' });
    this.pending.clear(); this.synced.clear();
    if (solo) {
      for (const [k, d] of g.world.deltas) if (!k.startsWith('u:')) this.synced.set(k, copy(d));
      this.clockBase = { c: g.world.clock, at: g.time, run: true };
    }
    for (const [name, b] of Object.entries(BLOBS)) this.blobs[name] = JSON.stringify(b.get(g));
    for (const s of Object.values(this.items)) { s.reset(g); s.gone.clear(); }
    // (ackHost: whoever gave you the world; fullDue: the server's world that gets it from whoever ran it, the whole snapshot)
    Object.assign(this, { lastMode: null, wholeSent: {}, ackHost: role === 'guest' ? this.hostConn : null, fullDue: role === 'host' });
    this.timers.herdFull = Infinity;
    this.hi();
  }
  left() {
    clearTimeout(this.waitTimer); clearTimeout(this.cut?.timer); this.cut = null;
    if (!this.joined) return;
    this.joined = false; this.role = null; this.solo = null;
    try { this.game.saddlebags?.left?.(); } catch (e) { console.warn(e); }   // (the saddlebags' lock stays there: the host clears it, its player gone)
    this.net?.send({ t: 'st', sc: null });
    this.hi();
    for (const p of this.peers.values()) this.hide(p);
    for (const a of this.game.ranch.animals) { delete a.netTo; a.grazing = false; }
  }
  // A player's name by their account (from whoever is playing, or from the list of accounts)
  nameOf(id) {
    for (const peer of this.peers.values()) if (peer.id === id) return peer.name;
    return Profile.players?.().find(x => x.id === id)?.name || null;
  }
  // A new fault of this game, to the server's terminal (if playing on it): whoever runs it learns of it even if you do
  // not look at the red dot. Only what goes encrypted to the server's world (not to the others), and at most one per
  // minute
  sendFault(f) {
    if (!this.joined || Profile.server || !this.net || !this.serverConns.size) return;
    const now = Date.now();
    if (now - this.faultSent < 60000) return;
    this.faultSent = now;
    for (const c of this.serverConns) this.net.send({ t: 'fault', text: `${f.where}: ${f.message.slice(0, 200)}${f.place}` }, c);
  }
  knock([x, y]) { if (this.joined) this.net?.send({ t: 'knock', x: x + 0.5, y: y + 0.5 }); }
  chat(text, extra = {}, to = null) { if (this.joined) this.net?.send({ t: 'chat', text, ...extra }, to); }
  // Sends something to another player (what an op asks with a command: see fromOp in the game)
  order(conn, m) { this.net?.send(m, conn); }
  // Another player who is with you and meets near(entity) (for instance, in your house): { conn, peer } or null
  partner(near) {
    if (!this.joined) return null;
    for (const [conn, peer] of this.peers) if (peer.playing && peer.sc === 'world' && peer.entity && near(peer.entity)) return { conn, peer };
    return null;
  }
  // A chunk of the world changed (the world reports it)
  touched(k) { if (this.joined && !k.startsWith('u:')) this.pending.add(k); }

  // Sends the changes of the pending chunks: the guest, to the host; the host, to everyone
  flush() {
    const w = this.game.world, to = this.guest ? this.hostConn : null;
    for (const k of this.pending) {
      const cur = w.deltas.get(k), ops = diffChunk(this.synced.get(k), cur);
      this.synced.set(k, copy(cur) || {});
      if (ops.length && (to !== null || !this.guest)) { this.net.send({ t: 'w', c: k, ops }, to); if (this.guest) this.game.chestlock?.noteSent(k, ops); }   // (what it sent of a chest: not undone by its echo, chestlock.js)
    }
    this.pending.clear();
  }
  // A chunk's changes arrive. The guest gets them from the host (and they stand as the latest known); the
  // host, from a guest: it applies them and, on its next round, shares them out to everyone.
  applyChunk(k, ops) {
    const w = this.game.world, [cx, cy] = k.split(',').map(Number);
    let mine = this.guest && this.game.chestlock ? this.game.chestlock.unecho(k, ops) : ops;   // (not what this game sent of a chest a moment ago, coming back: chestlock.js)
    if (this.guest && this.game.vehicles?.box) try { mine = this.game.vehicles.box.own(k, mine); } catch (e) { reportFault(e, 'CarBox.own'); }   // (nor its glovebox or boot rolled back while it holds its lock: carbox.js)
    applyOps(w.delta(cx, cy, true), mine);
    // (whoever decides: a piece a guest's older game put on a bed, or a bed it tilled under a rug, ends here, what grew in
    // it falls for everybody, as endBeds does, and that goes to everybody; scenes.js healBeds)
    if (!this.guest && ops.some(([f]) => f === 'placed' || f === 'floor' || f === 'rug' || f === 'tilled')) w.healBeds(w.delta(cx, cy), true);
    if (this.guest) { const s = this.synced.get(k) || {}; applyOps(s, ops); this.synced.set(k, s); }
    // (only a pushed wheelbarrow's record, a plan of a building, a fish trap, a business, the stock of a spot or a request: nothing new to draw, the chunks are not made again; barrow.js)
    // (and a vehicle's record, or what is kept in it: its model is its own, world/vehiclerec.js)
    if (ops.length && ops.every(([f]) => f === 'pushed' || f === 'rowed' || f === 'vehicles' || f === 'vehicleBox' || f === 'claim' || splitUp(f)[1] === 'plan' || f === 'traps' || f === 'fished' || f === 'shop' || f === 'pilfer' || f === 'tg' || f === 'tgkit' || f === 'game' || f === 'site' || f === 'chestBy' || f === 'lot')) w.note(cx, cy);
    else {
      w.touch(cx, cy);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) w.merged.delete(`${cx + dx},${cy + dy}`);   // (roofs and fences look at their neighbours)
    }
    try { this.game.business?.onOps(k, ops); } catch (e) { reportFault(e, 'Business.onOps'); }   // (a sale, a new business)
    try { this.game.lots?.onOps(k, ops); } catch (e) { reportFault(e, 'Lots.onOps'); }   // (a plot bought)
    try { this.game.tables?.onOps(k, ops); } catch (e) { reportFault(e, 'TableGames.onOps'); }   // (a table game)
    try { this.game.plans?.onOps(k, ops); } catch (e) { reportFault(e, 'Plans.onOps'); }   // (plans drawn or gone, or built over)
    try { this.game.works?.onOps(k, ops); } catch (e) { reportFault(e, 'Works.onOps'); }   // (a crew site, a reform, an upkeep contract)
    if (this.guest) try { this.game.barrow?.onHostOps(k, ops); this.game.cart?.onHostOps(k, ops); } catch (e) { console.warn(e); }   // (is the wheelbarrow still yours? a request answered)
    if (this.guest) try { this.game.chestlock?.onHostOps(k, ops); } catch (e) { reportFault(e, 'ChestLock.onHostOps'); }   // (the lock of the chest whose window is open)
    if (BOATS_ON && ops.some(o => o[0] === 'rowed' || o[0] === 'boats')) this.game.crew?.onOps(ops);   // (the boats being rowed)
    if (ops.some(o => o[0] === 'vehicles' || o[0] === 'vehicleBox')) try { if (this.guest) this.game.vehicles?.onHostOps(k, ops); else this.game.vehicles?.touched(); } catch (e) { reportFault(e, 'Vehicles.onHostOps'); }   // (is the wheel still yours? the glovebox's or the boot's lock: vehicles.js, carbox.js)
  }

  // ---------- what is everyone's, item by item ----------
  // How the animals, the family and the farm are shared out now: 'items' (by items), 'whole' (whole, as the older
  // games did: an older one runs it, like the server's world until it is brought up to date) or null (nobody runs it:
  // what changed waits until someone does)
  syncMode() {
    if (!this.guest) return 'items';
    const h = this.host;
    return h && this.hostConn !== null ? (h.perItem ? 'items' : 'whole') : null;
  }
  // (from whole to by items nothing is needed: what is shared out is already the last thing sent or received whole, see
  // tick, and what changed since then is sent; with nobody running it, the same)
  switchMode(mode) {
    const g = this.game, was = this.lastMode;
    this.lastMode = mode;
    // (from by items to whole: your own whole is not sent at once, as it would overwrite what has just happened there)
    if (mode === 'whole' && was === 'items') for (const name of Object.keys(COLLECTIONS)) this.blobs[name] = JSON.stringify(BLOBS[name].get(g));
  }
  // (guest) Someone else runs it (or it is the first you send it to): your own that the previous one did not manage to
  // apply is left to send again, now to this one, and its numbers of applied sendings are different
  retarget(conn) {
    this.ackHost = conn;
    for (const s of Object.values(this.items)) s.unsend();
  }
  // What changed in each item: the guest, to whoever runs the world (with its number); whoever runs it, to everyone (with
  // up to which number it applied from each one; when due, the whole snapshot, even if there is nothing). only: just that
  // collection
  flushItems(only = null) {
    const g = this.game, to = this.guest ? this.hostConn : null;
    if (!this.net || (this.guest && to === null)) return;
    if (this.guest && to !== this.ackHost) this.retarget(to);
    const full = !this.guest && this.fullDue && !only;
    if (full) this.fullDue = false;
    for (const [name, sync] of Object.entries(this.items)) {
      if (only && name !== only) continue;
      if (full) { this.net.send({ t: 'el', name, ops: sync.full(g), ack: this.acks(), full: 1 }); continue; }
      const seq = this.guest ? this.seq + 1 : null, ops = sync.diff(g, seq);
      if (!ops.length) continue;
      if (this.guest) { this.seq = seq; this.net.send({ t: 'el', name, ops, seq }, to); }
      else this.net.send({ t: 'el', name, ops, ack: this.acks() });
    }
  }
  // (whoever runs the world) Up to which sending of each one it applied: connection → seq
  acks() {
    const out = {};
    for (const [conn, p] of this.peers) if (p.seq !== undefined) out[conn] = p.seq;
    return out;
  }
  // (whoever runs the world) To the older games playing in it (the old server's world while it is given the world),
  // the animals, the family and the farm, whole, when they change: they do not understand items
  sendWhole() {
    const old = [...this.peers].filter(([, p]) => p.playing && !p.perItem).map(([c]) => c);
    if (!old.length) { this.wholeSent = {}; return; }
    for (const name of Object.keys(COLLECTIONS)) {
      const s = JSON.stringify(BLOBS[name].get(this.game));
      if (s === this.wholeSent[name]) continue;
      this.wholeSent[name] = s;
      for (const c of old) this.net.send({ t: 's', name, v: JSON.parse(s) }, c);
    }
  }

  // What is dropped on the ground (or something drops on breaking): everyone sees it and anyone can pick it up. What
  // something drops on breaking, for the first seconds only whoever broke it; what is dropped on purpose (it comes with
  // t < 0, because it takes a while before it can be picked up), for the first seconds only the others: that is how
  // things are given.
  dropped(d) {
    const g = this.game;
    if (!this.joined || d.scene !== g.world || !this.net?.ready) return;
    Object.assign(d, { nid: `${Profile.id}:${session}:${++this.dropN}`, owner: Profile.id, born: g.time, free: d.t < 0 });
    this.net.send({ t: 'drop', n: d.nid, id: d.id, extra: d.extra, k: d.count > 1 ? d.count : undefined, ttl: d.ttl, x: r2(d.x), y: r2(d.y), z: d.z, vz: r2(d.vz), dt: d.t, free: d.free, back: d.back ? 1 : undefined, p: d.ph && Number.isFinite(d.ph.h) ? [r2(d.ph.vx), r2(d.ph.vy), r2(d.ph.vz), r2(d.ph.h)] : undefined });
    ownDrop(d);   // (where it stops, told too)
  }
  mayTake(d) {
    if (!d.owner) return true;
    const age = this.game.time - d.born;
    return d.owner === Profile.id ? !d.free || age > GIVE_FIRST : d.free || age > MINE_FIRST;
  }
  // Taken here (left: how many stay on the ground; 0, all of it): the others are told, and whoever runs the world notes it
  taken(d, left = 0) {
    if (!d.nid || !this.joined) return;
    this.net?.send({ t: 'take', n: d.nid, k: left > 0 ? left : undefined });
    if (this.role === 'host') this.leftOf(d.nid, left);
  }
  // (a guest) Is taking d from the ground whoever runs the world's to say? Not alone, not with a game from before as host,
  // and not what only this game may take yet (what it broke, its first MINE_FIRST s: the others wait longer, see mayTake)
  asks(d) {
    if (!PICKUP_ON || !this.guest || !this.joined || !d.nid || this.hostConn === null || !this.host?.pk) return false;
    return !(d.owner === Profile.id && !d.free && this.game.time - d.born <= MINE_FIRST);
  }
  // (a guest) Ask for n of d (once every ASK_WAIT s while unanswered): it stays at your feet meanwhile
  grab(d, n) {
    const g = this.game;
    if (d.ask !== undefined && g.time - d.ask < ASK_WAIT) return;
    d.ask = g.time;
    const A = (this.asked ||= new Map());
    A.set(d.nid, { id: d.id, extra: d.extra, at: g.time });
    if (A.size > 64) for (const [k, v] of A) if (g.time - v.at > 60) A.delete(k);   // (never answered: the host went away)
    this.net.send({ t: 'grab', n: d.nid, k: n, c: d.count || 1 }, this.hostConn);
  }
  // (a guest) The answer: m.k of it are yours (0: somebody was first, and it is gone). The drop itself goes or shrinks with
  // the 'take' that comes right after it (until then it is not asked for again); what does not fit now (the backpack filled
  // meanwhile) goes back to the ground
  gotten(m) {
    const g = this.game, a = typeof m.n === 'string' ? this.asked?.get(m.n) : null;
    if (!a) return;
    this.asked.delete(m.n);
    const k = Number.isInteger(m.k) && m.k > 0 ? Math.min(m.k, LEFT_MOST) : 0, i = g.gather.drops.findIndex(d => d.nid === m.n);
    if (!k) { if (i >= 0) g.gather.drops.splice(i, 1); return; }
    if (!g.player) return;
    const left = g.inv.add(a.id, k, a.extra);
    for (let j = left; j < k; j++) g.gather.collected(a.id);
    if (left > 0 && g.scene === g.world) g.gather.addDrop({ id: a.id, extra: a.extra, count: left, x: g.player.x, y: g.player.y, z: 0, vz: 0, t: 0, scene: g.world });
  }
  // (whoever runs the world) A guest asks for m.k of the drop m.n: as many as are left go to them, the others are told
  // what is left. One this game never saw thrown (it came in later) is taken at the guest's count, once
  grabbed(conn, m) {
    const g = this.game, want = Number.isInteger(m.k) && m.k > 0 ? Math.min(m.k, LEFT_MOST) : 0;
    if (typeof m.n !== 'string' || m.n.length > 80 || !want) return;
    const i = g.gather.drops.findIndex(d => d.nid === m.n), d = i >= 0 ? g.gather.drops[i] : null, L = this.lefts?.get(m.n);
    const had = d ? d.count || 1 : L ? L.left : Number.isInteger(m.c) && m.c > 0 ? Math.min(m.c, LEFT_MOST) : want, give = Math.min(want, had), left = had - give;
    if (d) { if (left > 0) d.count = left; else g.gather.drops.splice(i, 1); }
    this.leftOf(m.n, left);
    this.net.send({ t: 'got', n: m.n, k: give }, conn);
    if (give) this.net.send({ t: 'take', n: m.n, k: left > 0 ? left : undefined });
  }
  // (whoever runs the world) What is left of a drop, remembered a while (and only a few hundred: the oldest go)
  leftOf(n, left) {
    const L = (this.lefts ||= new Map()), now = this.game.time;
    L.delete(n); L.set(n, { left: Math.max(0, left | 0), at: now });
    if (L.size > LEFT_MOST) for (const [k, v] of L) { if (L.size <= LEFT_MOST / 2 && now - v.at < LEFT_KEEP) break; L.delete(k); }
  }

  // Taking away something placed (furniture, a piece, a rug: game.js pickUp), playing together. A guest's game takes it at
  // once and gives what comes back; whoever runs the world then sees whether it was still there to take. Two who took the
  // same thing almost at once both had its things, and one who took what the host does not let go (another has its window
  // open, chestlock.js; too far, mayEdit) kept them while it came back. Now the host tells that guest ('placeno') and its
  // game takes back what that take gave (what it still has of it). Only within TOOK_WAIT s; ?placeno=0: as before
  // (whoever runs the world) The tiles a guest's changes of chunk k take away, and whether they were here then: [layer, tile, had]
  takesIn(k, ops) {
    const d = this.game.world.deltas.get(k), out = [];
    for (const [f, c, v] of ops) if (TAKE_LAYERS.has(f) && typeof c === 'string' && v === undefined && out.length < 32) out.push([f, c, d?.[f]?.[c] !== undefined]);
    return out.length ? out : null;
  }
  // (whoever runs the world) After the guest's changes went in: the takes of what was not here, or is here still (refused)
  tookFirst(conn, k, list) {
    const d = this.game.world.deltas.get(k), no = list.filter(([f, c, had]) => !had || d?.[f]?.[c] !== undefined).map(([f, c]) => [f, c]);
    if (no.length) this.net.send({ t: 'placeno', c: k, k: no }, conn);
  }
  // (a guest) What a take here gave ([[item id, n]…]), remembered TOOK_WAIT s in case whoever runs the world says no
  tookPlaced(layer, tile, given) {
    if (!PLACENO_ON || !this.guest || !this.joined || !Array.isArray(tile) || !given?.length) return;
    const T = (this.tookP ||= new Map()), now = this.game.time;
    T.set(`${layer}|${tile[0]},${tile[1]}`, { given: given.map(([id, n]) => [id, n]), at: now });
    if (T.size > 32) for (const [key, v] of T) if (now - v.at > TOOK_WAIT) T.delete(key);
  }
  // (a guest) Whoever runs the world says these takes were not theirs: what each gave goes back out of the backpack
  notYours(list) {
    const g = this.game, T = this.tookP, now = g.time;
    if (!T?.size || !g.player) return;
    let any = false;
    for (const e of list.slice(0, 32)) {
      if (!Array.isArray(e) || typeof e[0] !== 'string' || typeof e[1] !== 'string') continue;
      const key = `${e[0]}|${e[1]}`, r = T.get(key);
      if (!r) continue;
      T.delete(key);
      if (!(now - r.at <= TOOK_WAIT)) continue;
      for (const [id, n] of r.given) g.inv.remove(id, Math.min(n, g.inv.count(id)));
      any = true;
    }
    if (any) { g.inv.changed?.(); hud.toast(t('net.taken_first'), 'warn'); Audio.error?.(); }
  }

  // Every step, also with the game paused or the inventory open
  tick(dt) {
    const g = this.game, p = g.player;
    for (const peer of this.peers.values()) peer.entity?.update(dt, peer.sc === 'world' ? g.world : null);
    if (!this.joined || !p) return;
    try { g.crew?.tick(dt); } catch (e) { reportFault(e, 'Crew.tick'); }   // (the boats being rowed)
    // The guest: the time and the animals, as the host runs them
    if (this.guest) {
      const b = this.clockBase;
      if (b) g.world.clock = b.c + (b.run ? g.time - b.at : 0);
      const k = 1 - Math.exp(-dt * 8);
      for (const a of g.ranch.animals) {
        if (!a.netTo || a.inside || (a.lead && g.horselead?.follows(a))) continue;   // (inside, in its place in the stable; led by the reins, behind its leader: horselead.js)
        // (moved at once, a called horse's jump-in, or across the planet's seam: never a sweep over the screen)
        const ddx = dxOf(a.netTo[0], a.x), ddy = a.netTo[1] - a.y;
        if (Math.abs(ddx) > HERD_SNAP || Math.abs(ddy) > HERD_SNAP || Math.abs(a.netTo[0] - a.x) > HERD_SNAP) { a.x = a.netTo[0]; a.y = a.netTo[1]; a.vx = a.vy = 0; continue; }
        const dx = ddx * k, dy = ddy * k, moving = Math.abs(dx) + Math.abs(dy) > 1e-3;
        a.x += dx; a.y += dy; a.vx = moving ? dx / dt : 0; a.vy = moving ? dy / dt : 0;
      }
    }
    if (!this.net?.ready || !this.net.key) return;
    const T = this.timers;
    for (const k in T) T[k] += dt;
    // The world's changes and what is everyone's
    if (T.sync >= SYNC_EVERY) { T.sync = 0; if (this.pending.size && (!this.guest || this.hostConn !== null)) this.flush(); }   // (with no host, they are kept until there is one)
    if (T.blob >= BLOB_EVERY) {
      T.blob = 0;
      const mode = this.syncMode();
      if (mode !== this.lastMode) this.switchMode(mode);
      for (const [name, b] of Object.entries(BLOBS)) {
        if (COLLECTIONS[name] && mode !== 'whole') continue;   // (by items, below; with nobody running it, they wait)
        const s = JSON.stringify(b.get(g));
        if (s === this.blobs[name]) continue;
        this.blobs[name] = s;
        if (!this.guest || this.hostConn !== null) this.net.send({ t: 's', name, v: JSON.parse(s) }, this.guest ? this.hostConn : null);
        if (this.items[name]) this.items[name].reset(g, JSON.parse(s));   // (what is shared out by items, from what was sent whole)
      }
      if (mode === 'items') {
        if (this.role === 'host' && T.full >= FULL_EVERY) { T.full = 0; this.fullDue = true; }
        this.flushItems();
      }
      if (this.role === 'host') this.sendWhole();
    }
    if (this.role === 'host') {
      if (T.time >= TIME_EVERY) { T.time = 0; this.net.send({ t: 'time', c: r2(g.world.clock), run: g.mode === 'play', sh: g.days.shift, db: g.days.dayBase }); }
      if (T.herd >= HERD_EVERY && this.others.some(o => o.playing)) { T.herd = 0; this.sendHerd(); }
    }
    if (Profile.server) return;   // (the server's world has no character the others see)
    // (/setidletimeout: if you have been the given minutes without moving, you tell the server, which kicks you)
    if (this.idleMinutes > 0 && g.time - (g.lastInput ?? g.time) > this.idleMinutes * 60) { if (!this.idleSent) { this.idleSent = true; this.net.sendServer({ t: 'idle' }); } }
    else this.idleSent = false;
    // How one is doing. Each new blow with the tool (the timer goes up), so the others see the gesture.
    if (g.gather.swing > this.lastSwing + 1e-4) this.swings++;
    this.lastSwing = g.gather.swing;
    // (the look is rebuilt with each change of the inventory: it is only sent if the clothes really changed)
    const look = g.appearance();
    if (look !== this.lastLook) {
      this.lastLook = look;
      const json = JSON.stringify(look);
      if (json !== this.lastLookJson) { this.lastLookJson = json; this.net.send({ t: 'look', look }); }
    }
    this.sent += dt;
    const sc = g.scene === g.world ? 'world' : null;
    const st = { t: 'st', sc, x: r2(p.x), y: r2(p.y), z: r2(p.z || 0), fl: p.floor ? r2(p.floor) : undefined, yaw: r2(p.driving ? Math.atan2(p.face.x, p.face.y) : g.view3d.actors.player?.person.facing ?? 0), in: p.inside ? 1 : 0, po: p.pose ? [poseIndex(p.pose.kind), r2(p.pose.yaw), r2(p.pose.h)] : 0, ba: p.bathing && p.pose?.kind === 'bath' ? 1 : undefined, bd: g.body?.bd || undefined, cs: (g.laundry?.on && g.body?.counts && g.laundry.cs) || undefined, cz: (g.laundry?.on && g.body?.counts && g.laundry.cs && g.laundry.cz) || undefined, fr: g.body?.fresh ? 1 : undefined, m: p.mount ? 1 : 0, hc: p.mount ? p.horseCoat || null : null, hb: p.mount && p.horseBags ? 1 + (p.horseFill > 0 ? Math.min(2, p.horseFill | 0) : 0) : 0, hd: p.mount && p.horseDirt > 0 ? Math.min(3, Math.round(p.horseDirt * 3)) || undefined : undefined, mw: mudWire(p, g.body), hw: p.mount && p.horseWinded ? 1 : undefined, ht: p.mount ? horseAct(p.horseAct) : undefined, lh: p.leads || undefined, ck: p.mount && p.driving ? p.driving : undefined, cv: p.mount && p.driving && p.cartPose ? [r2(p.cartPose.x), r2(p.cartPose.y), r2(p.cartPose.yaw)] : undefined, b: p.boat ? 1 : 0, bk: p.boat && boatKind(p.boatKind) || undefined, bf: p.boat && boatKind(p.boatKind) === 'motor' ? r2(p.boatFuel || 0) : undefined, pa: p.aboard || 0, fg: g.fishing?.netRig(), cr: p.crouch ? 1 : 0, gm: g.gamemode === 'survival' ? 0 : g.gamemode === 'creative' ? 1 : 3, h: (g.plans?.handId() ?? g.inv.held?.id) || null, hl: sc && handLit() ? 1 : undefined, sw: this.swings, si: g.gather.swingItem || null, sk: g.gather.swingKind || undefined, cd: r2(g.gather.cooldown || 0), dr: r2(g.archery.k), na: p.swim ? 1 : 0, hu: p.swim ? r2(p.sink) : undefined, dv: p.swim && p.dive > 0.02 ? r2(p.dive) : undefined, zz: p.sleeping && (p.pose?.kind === 'lie' || p.pose?.vehicle) ? 1 : undefined, fi: g.brawl?.stance ? 1 : undefined, dn: p.down ? [p.down.seq, Math.max(0, DOWN_KINDS.indexOf(p.down.kind)), r2(p.down.v[0]), r2(p.down.v[1]), r2(p.down.v[2]), p.down.hit || undefined] : undefined, fb: sc ? g.fishing?.net() : undefined, fk: sc ? g.fishing?.netTug() : undefined, rr: sc ? g.rodrest?.net() : undefined, kt: kitKey(g.kitIds()) || undefined, gt: p.gait || 0, rv: p.mount && g.mode === 'play' && p.ride?.v > 0.5 ? r1(p.ride.v) : undefined, ca: g.carry?.state(), em: g.social.emSeq, ek: g.social.emKind, vt: vaultNet(p.vault, p.vaultSeq), cl: climbNet(p.climb, p.climbSeq), ei: p.emote?.item && (p.emote.k === 'bite' || p.emote.k === 'sip') ? p.emote.item : undefined, el: p.emote?.low && (p.emote.k === 'push' || p.emote.k === 'pull') ? 1 : undefined, ea: p.emote?.k === 'pound' && p.emote.arm === 1 ? 1 : undefined,
      wp: p.woundPose ? [p.woundPose.arm, p.woundPose.fore ? 1 : 0, p.woundPose.leg, Math.round(p.woundPose.lk * 10)] : undefined, ac: accentOf(p.name, g.ui?.accent), vs: g.vehicles?.netSeat?.() };
    const key = JSON.stringify(st);
    if (this.sent < SEND_EVERY || (key === this.lastSent && this.sent < IDLE_EVERY)) return;
    this.sent = 0; this.lastSent = key;
    st.ts = Math.round(performance.now());   // (this game's clock, ms, for the others' timed buffer: interp.js. After key: standing still stays still)
    this.net.send(st);
  }
  // (whoever runs the world) Where the animals and the children are: only those that changed since the last 'herd' (before,
  // all of them five times a second, ~13 KB/s with 60 animals). All of them every HERD_FULL s, and at once when somebody
  // comes in or an animal comes or goes, for whoever missed one. Each entry carries its id, so a game from before places
  // the ones that come by it and leaves the others where they are, as it does now. A new animal reaches the others by the
  // items ('put', every BLOB_EVERY, apart): a herd that gets there first is skipped for it, so after such a one another
  // whole herd goes HERD_AGAIN s later (not the next HERD_FULL: a calf born standing still was seen at home for 5 s)
  sendHerd() {
    const g = this.game, S = (this.herdSent ||= new Map()), T = this.timers, p = [];
    const who = `${g.ranch.animals.length}|${g.ranch.animals.at(-1)?.id}|${[...this.peers].filter(([, q]) => q.playing).map(([c]) => c).join()}`;
    const fresh = who !== this.herdWho, all = fresh || !(T.herdFull < HERD_FULL);
    if (all) { T.herdFull = fresh ? HERD_FULL - HERD_AGAIN : 0; this.herdWho = who; S.clear(); }
    for (const a of g.ranch.animals) {
      const e = [r2(a.x), r2(a.y), a.inside ? 1 : 0, a.grazing ? 1 : 0, a.id, ...herdTail(a, g.time)], key = e.join();
      if (S.get(a.id) !== key) { S.set(a.id, key); p.push(e); }
    }
    if (S.size > g.ranch.animals.length) for (const id of S.keys()) if (!g.ranch.animals.some(a => a.id === id)) S.delete(id);
    const k = g.family.positions(), kk = JSON.stringify(k), kNew = all || kk !== this.herdKids;
    this.herdKids = kk;
    if (p.length || kNew) this.net.send({ t: 'herd', p, ...(kNew && { k }) });
  }
  // The other players in this scene (to draw them)
  entities(scene) {
    if (!this.joined || scene !== this.game.world) return null;
    const ghosts = this.game.gamemode === 'spectator';   // (spectators are only seen by other spectators)
    return this.others.filter(p => p.sc === 'world' && p.entity && (p.entity.gm !== 3 || ghosts)).map(p => p.entity);
  }
}
