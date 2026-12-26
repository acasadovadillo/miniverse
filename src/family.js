// The family: having children and them living at home. Playing together live, a couple (a boy and a girl) lie down
// each on one side of the double bed: a heart appears for both and, if both press it, hearts come out
// floating and she becomes pregnant. Her belly grows each day and after 7 days the baby is born, if there is a free
// cradle, and it is given a name. It sleeps in its cradle and, 7 days later, it is a child: by day it wanders the house
// and the garden, at night it sleeps in its child's bed, and one can talk to it. At most, two. They look like both of
// them (see childLook). It is part of the world: the host's game runs it and the others see it the same (see
// livesync.js).
import { dirOf } from './world/fit.js';
import { childLook, clothesFor, dressed } from './looks.js';
import { collide } from './physics.js';
import { nearX, dxOf } from './world/planet.js';
import { validVehicleId, SEATS_MOST } from './world/vehiclerec.js';
import { Profile } from './accounts.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { nameColor, lineTime } from './talk.js';   // (a cycle, read only inside functions)
import { t, tList, formatMessage } from './i18n.js';
import { childMh } from './three/mh/folk.js';

const WAIT = 7, GROW = 7, MAX = 2;   // days until it is born, days as a baby and how many children at most
const NIGHT = [21, 7];               // from what hour to what hour the children sleep
const NAMES = { chico: ['Omar', 'Leo', 'Adam', 'Hugo', 'Yusuf', 'Mateo', 'Ilyas', 'Nico'], chica: ['Lina', 'Sara', 'Maryam', 'Alba', 'Noor', 'Inés', 'Amira', 'Vega'] };
const pick = list => list[Math.floor(Math.random() * list.length)];
const $ = id => document.getElementById(id);
const SCENE = 4.5;   // how long the hearts last (seconds)
// Riding in a vehicle (PLAN-coche-interior T2, the owner's decision 1 A): a child is called from within KID_CALL m of it, walks
// there at KID_HURRY m/s and sits in a free rear seat (at the latest after KID_WALK_MAX s, or KID_STUCK s stuck: they find the
// way in); the call is let go if it moves faster than KID_LEFT m/s meanwhile. Out of it farther than AWAY m from home, they walk
// after a parent within FOLLOW_R m (to FOLLOW_GAP m of them); with none, and nobody within UNSEEN m, they are home again
const KID_CALL = 20, KID_HURRY = 1.7, KID_WALK_MAX = 25, KID_STUCK = 2.5, KID_LEFT = 1.5, KID_STAY = 3, AWAY = 40, FOLLOW_R = 25, FOLLOW_GAP = 1.8, UNSEEN = 30;
const REAR = [2, 3, 4];   // (the seats a child takes: behind)
// A child's car field from outside (a save, the network): [vehicle id, seat, 0 walking to it | 1 seated], or null
export const cleanCar = v => (Array.isArray(v) && v.length === 3 && validVehicleId(v[0]) && Number.isInteger(v[1]) && v[1] >= 0 && v[1] < SEATS_MOST && (v[2] === 0 || v[2] === 1) ? v : null);

// The record as it must be, whatever came (a save from before, or broken): the children, a list
function tidy(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? structuredClone(v) : {};
  o.kids = (Array.isArray(o.kids) ? o.kids : []).filter(k => k && typeof k === 'object' && !Array.isArray(k));
  for (const k of o.kids) if (!k.look || typeof k.look !== 'object') k.look = { sex: k.sex === 'chica' ? 'chica' : 'chico' };
  o.expecting = o.expecting && typeof o.expecting === 'object' ? o.expecting : null;
  return o;
}
export class Family {
  constructor(game) {
    this.game = game;
    this.v = { kids: [], expecting: null };   // the children ({ id, name, sex, look, born }) and whether one is expected ({ since, looks, mother })
    this.ents = new Map();                    // child → how it looks (where it is, whether it is lying down…)
    this.naming = null;                       // (the baby that has just been born and is waiting for a name)
    this.pair = null;                         // who is on the other side of the bed: { conn, peer, mine: whether you have already pressed the heart }
    this.theirs = null;                       // (the connection of whoever has already pressed theirs)
    this.scene = null;                        // the hearts come out: { t, x, y, next }
    this.hearts = [];                         // the floating hearts: { x, y, z, t, life, s, ph } (fx.js draws them)
    $('love-heart')?.addEventListener('click', e => { e.stopPropagation(); this.vote(); });
  }
  get world() { return this.game.world; }
  get today() { return this.game.days.dayIndex; }
  reset(save) {
    this.v = tidy(save.family); this.ents.clear();
    this.naming = this.v.kids.find(k => k.named === false)?.id ?? null;   // (born and not named yet when the game was left: asked again)
    for (const k of this.v.kids) delete k.car;   // (loaded, every child at home: none in a vehicle)
    this.riding = 0;
    this.pair = this.theirs = this.scene = null; this.hearts = []; this.warned = null;
    this.paintHeart(); this.glow(false);
  }
  save(out) { out.family = this.v; }
  baby(k) { return this.today - k.born < GROW; }
  // Playing together with an older game (it sends it whole), as whoever runs the world has it (with a notice when
  // someone has been born and already has a name). With the current ones it goes child by child: see netApply
  share(v) {
    const had = new Set(this.v.kids.filter(k => k.named !== false).map(k => k.id));
    this.v = tidy(v);
    for (const k of this.v.kids) if (k.named !== false && !had.has(k.id) && this.game.player) hud.toast(t('family.born', { name: k.name }), 'good');
    for (const id of [...this.ents.keys()]) if (!this.v.kids.some(k => k.id === id)) this.ents.delete(id);
  }
  // Playing together, child by child (see COLLECTIONS in livesync.js): each child ('kid:' and its id), the expected
  // baby ('exp:' and its own: each pregnancy a different one, since a removed id does not come back and there may be
  // another later) and the rest ('@': what is from a newer version). v: the whole family that was sent to an older game
  netItems(v = this.v) {
    const { kids, expecting, ...rest } = v, out = new Map([['@', rest]]);
    if (expecting) out.set(expKey(expecting), expecting);
    for (const k of Array.isArray(kids) ? kids : []) out.set(`kid:${k?.id}`, k);
    return out;
  }
  netApply(ops) {
    const v = this.v;
    v.kids ||= [];
    for (const [kind, id, f, val] of ops) {
      if (id === '@') {
        if (kind === 'put') this.v = Object.assign({ ...f }, { kids: v.kids, expecting: v.expecting ?? null });
        else if (f !== 'kids' && f !== 'expecting') { if (kind === 'set') this.v[f] = val; else if (kind === 'del') delete this.v[f]; }
        continue;
      }
      if (id.startsWith('exp:')) {
        const e = this.v.expecting, here = !!e && expKey(e) === id;   // (what comes from another, earlier pregnancy does not touch this one)
        if (kind === 'put') this.v.expecting = f;
        else if (!here) continue;
        else if (kind === 'drop') this.v.expecting = null;
        else if (f !== 'since' && f !== 'mother' && f !== 'father' && f !== 'eid') { if (kind === 'set') e[f] = val; else delete e[f]; }
        continue;
      }
      if (!id.startsWith('kid:')) continue;
      const kid = id.slice(4), i = this.v.kids.findIndex(k => k.id === kid), k = this.v.kids[i];
      if (kind === 'put') {
        if (k) continue;
        const nk = { ...f, id: kid };
        if (nk.car !== undefined && !cleanCar(nk.car)) delete nk.car;
        this.v.kids.push(nk);
        if (nk.named === false) this.naming = nk.id;   // (perhaps it is you who names it: names)
        if (f.named !== false && this.game.player) hud.toast(t('family.born', { name: f.name }), 'good');
      } else if (!k) continue;
      else if (kind === 'drop') { this.v.kids.splice(i, 1); this.ents.delete(kid); }
      else if (kind === 'set') {
        if (f === 'id' || f === 'parents' || (f === 'car' && !cleanCar(val))) continue;
        if (f === 'named' && val !== false && k.named === false && this.game.player) hud.toast(t('family.born', { name: k.name }), 'good');   // (already with its name: it goes before named)
        k[f] = val;
      } else delete k[f];
    }
  }

  // ---------- the house ----------
  // Furniture of one type inside your house: [{ x, y, rot, tile }] (x, y: where it really is, against its wall)
  furniture(id) {
    const H = this.game.houseRect(), out = [];
    for (let cy = Math.floor(H.y0 / 16); cy <= Math.floor((H.y1 - 1) / 16); cy++) for (let cx = Math.floor(H.x0 / 16); cx <= Math.floor((H.x1 - 1) / 16); cx++) {
      for (const o of this.world.contentFor(cx, cy).objects) {
        if (o.placed !== id || !o.tile) continue;
        const [tx, ty] = o.tile;
        if (tx >= H.x0 && tx < H.x1 && ty >= H.y0 && ty < H.y1) out.push({ x: o.x, y: o.y, yaw: o.yaw || 0, tile: o.tile });
      }
    }
    return out.sort((a, b) => a.tile[1] - b.tile[1] || a.tile[0] - b.tile[0]);
  }
  // To each baby, a cradle; to each child, a child's bed (in order)
  beds() {
    const cribs = this.furniture('cuna'), beds = this.furniture('cama_nino'), out = new Map();
    for (const k of this.v.kids) out.set(k.id, (this.baby(k) ? cribs : beds).shift() || null);
    return out;
  }
  inHouse(x, y) { const H = this.game.houseRect(); return x > H.x0 && x < H.x1 && y > H.y0 && y < H.y1; }

  // ---------- having a baby ----------
  // In the double bed: lying down or sleeping
  async bed(o) {
    const g = this.game;
    g.busy = true;
    const pickN = await hud.ask(g.player.name, t('bed.q'), [t('bed.lie'), t('bed.sleep'), t('bed.nothing')]);
    g.busy = false;
    if (pickN === 0 && o) return g.rest.lie(o);
    if (pickN === 1) return g.sleep(o);   // (needs.js: lies down in it, then sleeps)
  }
  // What prevents having a baby now (or null)
  why() {
    const v = this.v;
    if (v.expecting) return t('family.expecting', { n: Math.max(1, WAIT - (this.today - v.expecting.since)) });
    if (v.kids.length >= MAX) return t('family.full');
    const babies = v.kids.filter(k => this.baby(k)).length;
    if (this.furniture('cuna').length <= babies) return t('family.crib');
    return null;
  }
  // Whoever has lain down on the other side of your double bed, if they are of the other sex: { conn, peer } or null
  couple() {
    const g = this.game, p = g.player, twin = g.rest.twin;
    if (!twin || p?.pose?.kind !== 'lie') return null;
    const there = g.live.partner(e => e.pose?.kind === 'lie' && Math.hypot(nearX(e.x, twin[0]) - twin[0], e.y - twin[1]) < 0.4);
    return there && (there.peer.entity.look?.sex || 'chico') !== (p.look?.sex || 'chico') ? there : null;
  }
  // The heart appears while both stay lying down (getting up undoes it all)
  watchCouple() {
    const there = this.scene ? null : this.couple(), no = there && this.why();
    if (no && this.warned !== there.conn) { this.warned = there.conn; hud.toast(no); }
    if (!there) this.warned = null;
    const can = there && !no;
    if (can && this.pair?.conn !== there.conn) this.pair = { ...there, mine: false };
    if (!can && this.pair) { this.pair = null; this.theirs = null; }
    this.paintHeart();
  }
  paintHeart() {
    const el = $('love'), pair = this.pair;
    if (!el) return;
    const key = pair ? `${pair.peer.name}|${pair.mine}|${this.theirs === pair.conn}` : '';
    if (key === this.heartKey) return;
    this.heartKey = key;
    el.hidden = !pair;
    if (!pair) return;
    el.classList.toggle('waiting', pair.mine);
    $('love-text').textContent = pair.mine ? t('family.waiting', { name: pair.peer.name }) : this.theirs === pair.conn ? t('family.wants', { name: pair.peer.name }) : t('family.ask');
  }
  // You have pressed your heart
  vote() {
    const pair = this.pair;
    if (!pair || pair.mine) return;
    pair.mine = true;
    this.game.live.net?.send({ t: 'love' }, pair.conn);
    Audio.blip();
    this.paintHeart();
    this.settle();
  }
  // The other has pressed theirs
  heard(conn) { this.theirs = conn; this.paintHeart(); this.settle(); }
  settle() { if (this.pair?.mine && this.theirs === this.pair.conn) this.begin(); }
  // Both: the hearts come out, between the two. The one who becomes pregnant is the girl, and her game notes it
  begin() {
    const g = this.game, p = g.player, { peer } = this.pair, twin = g.rest.twin;
    if (!twin) return;
    const x = (p.x + nearX(twin[0], p.x)) / 2, y = (p.y + twin[1]) / 2;
    if ((p.look?.sex || 'chico') === 'chica') this.conceive([p.look, peer.look], peer.id);
    this.pair = null; this.theirs = null;
    this.scene = { t: 0, x, y, next: 0 };
    this.hearts.push({ x, y, z: 2.15, t: 0, life: SCENE, s: 0.36, big: true, ph: 0 });   // (a big one, above the two)
    Audio.love();
    this.glow(true);
    this.paintHeart();
  }
  // (father: the other player's id, so the couple is known: social.js isPartner. A pregnancy from before has none)
  conceive(looks, father = null) { this.v.expecting = { eid: Math.random().toString(36).slice(2, 10), since: this.today, mother: Profile.id, ...(typeof father === 'string' ? { father } : {}), looks: looks.map(l => { const { wear, ...rest } = l || {}; return rest; }) }; this.game.onSave?.(); }
  expectingNews() { Audio.unlock(); hud.toast(t('family.news', { n: WAIT }), 'good'); }
  glow(on) { $('love-glow')?.classList.toggle('on', on); }
  // The hearts rise swaying
  updateHearts(dt) {
    const sc = this.scene;
    if (sc) {
      sc.t += dt;
      if (sc.t < SCENE - 1.5 && (sc.next -= dt) <= 0) {
        sc.next = 0.11;
        const a = Math.random() * Math.PI * 2, r = Math.random() * 0.8;
        this.hearts.push({ x: sc.x + Math.cos(a) * r, y: sc.y + Math.sin(a) * r, z: 1.15, t: 0, life: 1.8 + Math.random() * 1.2, s: 0.06 + Math.random() * 0.08, ph: Math.random() * 6 });
      }
      if (sc.t >= SCENE) { this.scene = null; this.glow(false); this.expectingNews(); }
    }
    for (const h of this.hearts) { h.t += dt; if (!h.big) h.z += dt * 0.75; }
    if (this.hearts.some(h => h.t >= h.life)) this.hearts = this.hearts.filter(h => h.t < h.life);
  }
  // How much a player's pregnancy shows (from 0 to 1): it grows each day
  bellyOf(e) {
    const x = this.v.expecting;
    if (!x?.mother || x.mother !== (e.remote ? e.id : Profile.id)) return 0;
    return Math.max(0, Math.min(1, (this.today - x.since) / (WAIT - 1)));
  }
  // What is seen below, in the bed, when it is possible but someone is still missing
  hint() {
    const g = this.game, p = g.player;
    if (!g.rest.twin || p?.pose?.kind !== 'lie' || this.pair || this.scene || !g.live.joined || this.why()) return '';
    return g.live.others.some(q => q.sc === 'world' && q.entity && (q.entity.look?.sex || 'chico') !== (p.look?.sex || 'chico')) ? t('family.lie') : '';
  }

  // Every morning (in someone else's world, their game does it): the baby is born or stops being one
  onDay(day) {
    if (this.game.live.guest) return;
    const e = this.v.expecting;
    if (e && day - e.since >= WAIT) {
      const sex = Math.random() < 0.5 ? 'chico' : 'chica', used = new Set(this.v.kids.map(k => k.name));
      const name = NAMES[sex].find(n => !used.has(n)) || NAMES[sex][0];
      const kid = { id: `h${day}${Math.random().toString(36).slice(2, 6)}`, name, sex, look: childLook(e.looks[0] || {}, e.looks[1] || e.looks[0] || {}, sex), born: day, named: false };
      // (its MakeHuman face, between its parents', kept in its look: the same child always; three/mh/folk.js)
      kid.look.mh = childMh(e.looks[0] || {}, e.looks[1] || e.looks[0] || {});
      if (e.mother && e.father) kid.parents = [e.mother, e.father];   // (whose child it is: see isPartner in social.js)
      this.v.kids.push(kid);
      this.v.expecting = null;
      this.naming = kid.id;
      hud.toast(t('family.born_sex', { name, sex }), 'good');
    }
    for (const k of this.v.kids) if (day - k.born === GROW) hud.toast(t('family.grown', { name: k.name }));
  }
  // Is it this game that names that baby? Whoever runs the world; if that is the world server, nobody is there to answer: its
  // mother does, or its father while she is not playing
  names(k) {
    const L = this.game.live;
    if (Profile.server) return false;
    if (!L.guest) return true;
    const [a, b] = this.parentsOf(k), me = Profile.id;
    return !!L.host?.server && !!me && (a === me || (b === me && !L.others.some(p => p.id === a && p.playing)));
  }
  // Naming the one just born (as soon as possible, without interrupting anything)
  async name(kid) {
    const g = this.game;
    g.busy = true;
    const name = await hud.askText(g.player.name, t('family.name', { sex: kid.sex === 'chica' ? 'chica' : 'chico' }), kid.name);
    kid.name = name.slice(0, 16);
    kid.named = true;
    g.busy = false;
    hud.toast(t('family.welcome', { name: kid.name }), 'good');
    g.onSave?.();
  }

  // ---------- at home ----------
  update(dt) {
    const g = this.game, p = g.player;
    this.updateHearts(dt);
    this.watchCouple();
    if (!p || g.scene !== this.world) return;
    if (this.naming && (this.nameT = (this.nameT || 0) - dt) <= 0 && !g.busy && !hud.dialogOpen && g.mode === 'play') { this.nameT = 1; const k = this.v.kids.find(k => k.id === this.naming), ok = k?.named === false; if (!ok || this.names(k)) this.naming = null; if (ok && !this.naming) this.name(k); }
    const beds = this.beds(), h = g.days.hour, night = h >= NIGHT[0] || h < NIGHT[1];
    this.riding = 0;
    for (const k of this.v.kids) {
      let e = this.ents.get(k.id);
      const baby = this.baby(k);
      if (!e || e.baby !== baby) {   // (on growing up, it is another: from a baby in the cradle to a child with its clothes)
        const [hx, hy] = g.homeSpot();
        e = { kid: true, baby, look: baby ? k.look : dressed(k.look, clothesFor(k.look)), name: k.name, x: hx, y: hy - 1, vx: 0, vy: 0, yaw: 0, h: 0, lying: false, walking: false, to: null, wait: 0, stuck: 0 };
        this.ents.set(k.id, e);
      }
      e.name = k.name;
      // (in a vehicle: whoever runs the world walks them to it, seats them and takes them out, ride; every game draws a seated
      // one in its seat)
      if (!g.live.guest && k.car && this.ride(k, e, dt)) continue;
      if (k.car?.[2] === 1 && cleanCar(k.car)) { this.seat(e, k.car); this.riding++; continue; }
      if (e.vseat) { e.vseat = null; e.pose = null; }
      this.curfew(k, e, h, baby);
      if (g.live.guest) { this.follow(e, dt); continue; }   // (in someone else's world, where their game says)
      const bed = beds.get(k.id);
      if (baby) this.lie(e, bed, 0.4, 0);
      else if (this.away(k, e, dt)) {}
      else if (night && bed) this.lie(e, bed, 0.55, 0.62);
      else this.wander(e, dt);
    }
  }
  // ---------- the curfew (queue K 7, as in Bully) ----------
  // A child of yours out of the village (farther than AWAY m from home) when bedtime comes (NIGHT[0]): half an hour before,
  // a reminder; at the hour, they say they want to go home; half an hour past it, if a neighbour sees them out, the parents
  // lose a little reputation. Home again, a word that they are. Only in a parent's game, only what is said: never a scolding
  // of the child, and they go to bed by themselves as ever once home
  curfew(k, e, h, baby) {
    const g = this.game;
    if (baby || !g.days || !this.parentsOf(k).includes(Profile.id || 'me')) return;
    const night = (g.days.dayIndex ?? 0) - (h < 12 ? 1 : 0), C = (this.cf ||= {});
    let s = C[k.id];
    if (!s || s.night !== night) s = C[k.id] = { night };
    const [hx, hy] = g.homeSpot(), out = Math.hypot(dxOf(e.x, hx), e.y - hy) >= AWAY;
    const late = h >= NIGHT[0] || h < 5, past = (h >= NIGHT[0] ? h - NIGHT[0] : h < 5 ? h + 24 - NIGHT[0] : 0);
    const say = (key, col) => g.gather?.float(t(key, { name: k.name }), col);
    if (out && !late && h >= NIGHT[0] - 0.5 && !s.warned) { s.warned = 1; say('curfew.soon', '#ffe0a0'); }
    if (out && late && !s.late) { s.late = 1; say('curfew.kid', '#e8e0ff'); }
    if (out && late && past >= 0.5 && !s.seen) {
      const seen = (g.stealth?.watchers?.() || []).some(([, n]) => Math.hypot(dxOf(n.x, e.x), n.y - e.y) < 15);
      if (seen) { s.seen = 1; g.rep?.change(-3, 'curfew'); say('curfew.seen', '#ffb08a'); }
    }
    if (!out && s.late && !s.home) { s.home = 1; say('curfew.home', '#c8f0c8'); }
  }
  // ---------- riding in a vehicle ----------
  // A child of this player's, called to a vehicle they sit in, walks to its door and sits in a free rear seat; they get out by it
  // when no parent of theirs sits in it any more. k.car = [vehicle id, seat, 0 walking to it | 1 seated]: a field of the child,
  // saved and shared as any (livesync.js COLLECTIONS family). The parent's game writes the call; whoever runs the world walks
  // them there, seats them and takes them out (ride); every game draws a seated one in its seat (seat, vehicles.js frame).
  // Never more than the seats: only free ones are taken (vehicles.js occupants counts the children too)
  // Whose child it is: their parents' ids (one from before the parents were saved: the world owner's, if this game is it)
  parentsOf(k) { return Array.isArray(k?.parents) ? k.parents : !this.game.live.guest && !Profile.server ? [Profile.id || 'me'] : []; }
  // Children ride only in a session where every game knows it (live.js hello, vs): an older host would never seat them, and an
  // older game would draw one standing in the car and, driving it, run into them
  kidsCanRide() { const L = this.game.live; return !L?.joined || [...L.peers.values()].every(q => !(q.host || q.playing) || q.vseats); }
  // The children of this player's that may be called to the vehicle vid now: awake, not riding, near it
  callable(vid) {
    const V = this.game.vehicles, P = V?.poseOf(vid);
    if (!P || !this.kidsCanRide()) return [];
    return this.v.kids.filter(k => {
      const e = this.ents.get(k.id);
      return e && !e.baby && !e.lying && !k.car && this.ours(k) && Math.hypot(dxOf(e.x, P.x), e.y - P.y) < KID_CALL;
    });
  }
  // The vehicle's menu, «Call the children»: each one callable to a free rear seat (true if any comes)
  callKids(vid) {
    const V = this.game.vehicles, rec = V?.find(vid)?.rec;
    if (!rec || !V.seat || V.seat.id !== vid) return false;
    const list = this.callable(vid), occ = V.occupants(vid), free = REAR.filter(s => s < occ.length && !occ[s]), come = [];
    for (const k of list) { const s = free.shift(); if (s === undefined) break; k.car = [vid, s, 0]; come.push(k.name); }
    if (!come.length) { hud.toast(t(list.length ? 'vehicle.kids_no_room' : 'vehicle.kids_none'), 'warn'); return false; }
    if (come.length < list.length) hud.toast(t('vehicle.kids_no_room'), 'warn');
    hud.toast(t('vehicle.kids_coming', { names: come.join(', '), n: come.length }), 'good');
    return true;
  }
  // (whoever runs the world) A child with a car, each step: walking to it, seated, or out of it. false: nothing more of it (out,
  // or the call let go: the rest of update goes on as ever)
  ride(k, e, dt) {
    const V = this.game.vehicles, car = cleanCar(k.car), rec = car && V?.find(car[0])?.rec, P = rec && V.poseOf(car[0]);
    if (!car || !P) { delete k.car; return false; }
    const [vid, , phase] = car, parents = this.parentsOf(k), players = V.occupants(vid, false);
    if (!this.kidsCanRide()) { if (phase === 1) this.alight(e, vid, P, car[1]); delete k.car; return false; }   // (an older game came in: out)
    // (no parent of theirs in it any more: out by it; still walking to it, the call let go. Seated in it rolling on faster
    // than one may get out (vehicles.js OUT_V: a parent jumped out, carcabin.js), they stay in their seat until it slows)
    if (!players.some(o => o && parents.includes(o))) {
      if (phase === 1 && Math.abs(V.speedOf(vid)) > KID_STAY) { this.seat(e, k.car); this.riding++; return true; }
      if (phase === 1) this.alight(e, vid, P, car[1]);
      delete k.car; return false;
    }
    // (a player in their seat, sat there at once from an older game: another free rear one, or the call let go)
    let seat = car[1];
    if (players[seat]) {
      const occ = V.occupants(vid), s = REAR.find(q => q < occ.length && !occ[q]);
      if (s === undefined) { if (phase === 1) this.alight(e, vid, P, seat); delete k.car; return false; }
      k.car = [vid, seat = s, phase];
    }
    if (phase === 1) { this.seat(e, k.car); this.riding++; return true; }
    // (driven off meanwhile: left behind; a moment's jolt, the physics settling as the driver gets in, is not driving off)
    if (Math.abs(V.speedOf(vid)) > KID_LEFT) { if ((e.leftT = (e.leftT || 0) + dt) > 1) { e.leftT = 0; delete k.car; return false; } } else e.leftT = 0;
    // (walking to the door of their seat's side: a rear one, the middle seat's by the nearer of the two)
    const doors = V.doors(P, rec.k), D = seat === 4 ? [doors[2], doors[3]].sort((a, b) => Math.hypot(dxOf(a.x, e.x), a.y - e.y) - Math.hypot(dxOf(b.x, e.x), b.y - e.y))[0] : doors[Math.min(seat, 3)];
    const dx = dxOf(D.x, e.x), dy = D.y - e.y, d = Math.hypot(dx, dy);
    e.carT = (e.carT || 0) + dt;
    if (d < 0.45 || e.carT > KID_WALK_MAX || (e.stuck || 0) > KID_STUCK) { e.carT = 0; e.stuck = 0; k.car = [vid, seat, 1]; this.seat(e, k.car); this.riding++; return true; }
    Object.assign(e, { lying: false, h: 0, walking: true, to: null, via: null });
    const step = Math.min(d, KID_HURRY * dt), q = { x: e.x + dx / d * step, y: e.y + dy / d * step };
    collide(q, this.world.collidersNear(q.x, q.y), 0.2);
    const moved = Math.hypot(q.x - e.x, q.y - e.y);
    e.stuck = moved < step * 0.3 ? (e.stuck || 0) + dt : 0;
    e.vx = (q.x - e.x) / dt; e.vy = (q.y - e.y) / dt; e.x = q.x; e.y = q.y; e.yaw = Math.atan2(dx, dy);
    return true;
  }
  // Seated in a vehicle (every game): their seat for the drawing (vseat, the chair pose; vehicles.js frame puts them in it each
  // frame) and their place for the logic
  seat(e, car) {
    const V = this.game.vehicles, [vid, seat] = car;
    e.vseat = e.vseat?.[0] === vid && e.vseat[1] === seat ? e.vseat : [vid, seat];
    if (!e.pose) e.pose = { kind: 'sit', yaw: 0, h: 0, vehicle: vid, seat };
    e.pose.vehicle = vid; e.pose.seat = seat;
    Object.assign(e, { lying: false, walking: false, vx: 0, vy: 0, to: null, via: null, carT: 0 });
    const P = V?.poseOf(vid);
    if (P) V.sitAt(e, e.pose, P, V.find(vid)?.rec.k, seat);
  }
  // Out by the vehicle, on their seat's side (or wherever there is room)
  alight(e, vid, P, seat) {
    const s = this.game.vehicles?.exitSpot(vid, P, seat, 0.2);
    if (s) { e.x = s.x; e.y = s.y; }
    Object.assign(e, { vseat: null, pose: null, lying: false, walking: false, vx: 0, vy: 0, wait: 1.5, to: null, via: null, stuck: 0, carT: 0 });
  }
  // (whoever runs the world) Out of the car far from home: after a parent within FOLLOW_R; with none, and nobody near to see it,
  // home again (false: then as ever)
  away(k, e, dt) {
    const g = this.game, [hx, hy] = g.homeSpot();
    if (Math.hypot(dxOf(e.x, hx), e.y - hy) < AWAY) return false;
    const pid = this.parentsOf(k), near = this.playersNear(e.x, e.y, Math.max(FOLLOW_R, UNSEEN)), par = near.filter(q => pid.includes(q.id) && q.d < FOLLOW_R).sort((a, b) => a.d - b.d)[0];
    if (!par) {
      if (near.some(q => q.d < UNSEEN)) { Object.assign(e, { walking: false, vx: 0, vy: 0 }); return true; }   // (somebody sees them: they wait there)
      Object.assign(e, { x: hx, y: hy - 1, walking: false, vx: 0, vy: 0, to: null, via: null, wait: 1 });
      return false;
    }
    e.lying = false; e.h = 0;
    const dx = dxOf(par.x, e.x), dy = par.y - e.y, d = Math.hypot(dx, dy);
    if (d < FOLLOW_GAP) { Object.assign(e, { walking: false, vx: 0, vy: 0 }); e.yaw = Math.atan2(dx, dy); return true; }
    const step = Math.min(d - FOLLOW_GAP, (d > 6 ? 3 : KID_HURRY) * dt), q = { x: e.x + dx / d * step, y: e.y + dy / d * step };
    collide(q, this.world.collidersNear(q.x, q.y), 0.2);
    e.vx = (q.x - e.x) / dt; e.vy = (q.y - e.y) / dt; e.x = q.x; e.y = q.y; e.yaw = Math.atan2(dx, dy); e.walking = true;
    return true;
  }
  // The players within r m of a point: [{ id, x, y, d }] (this one, unless only looking on, and the others in the world)
  playersNear(x, y, r) {
    const g = this.game, out = [], add = (id, ex, ey) => { const d = Math.hypot(dxOf(ex, x), ey - y); if (d < r) out.push({ id, x: ex, y: ey, d }); };
    if (g.player && g.scene === this.world && !Profile.server && g.gamemode !== 'spectator') add(Profile.id || 'me', g.player.x, g.player.y);   // (not the server's onlooker)
    if (g.live?.joined) for (const peer of g.live.peers.values()) if (peer.playing && peer.sc === 'world' && peer.entity && peer.id) add(peer.id, peer.entity.x, peer.entity.y);
    return out;
  }
  // Lying in its cradle or its bed (with the head on the pillow)
  lie(e, bed, y, along) {
    Object.assign(e, { vx: 0, vy: 0, lying: true, walking: false });
    if (!bed) { const [hx, hy] = this.game.homeSpot(); Object.assign(e, { x: hx, y: hy - 1, h: 0.05, yaw: 0 }); return; }   // (a baby without a cradle: on the floor, by the door)
    const [dx, dy] = dirOf(bed.yaw);
    Object.assign(e, { x: bed.x + dx * along, y: bed.y + dy * along, h: y, yaw: bed.yaw });
  }
  // The doors of your house (the centre of their tile)
  doors() {
    const H = this.game.houseRect(), out = [];
    for (let ty = H.y0; ty < H.y1; ty++) for (let tx = H.x0; tx < H.x1; tx++) if (this.world.pieceAt(tx, ty)?.kind === 'door') out.push([tx + 0.5, ty + 0.5]);
    return out;
  }
  // By day: wandering the house and the garden, stopping now and then. If a wall does not let it get there, it goes
  // first to the nearest door (so it passes from one room to another and goes out to the garden)
  wander(e, dt) {
    e.lying = false; e.h = 0;
    if (!e.walking) {
      e.vx = e.vy = 0;
      if ((e.wait -= dt) > 0) return;
      const H = this.game.houseRect(), r = (a, b) => a + Math.random() * (b - a);
      // (what is dug or piled in the garden: they neither go into a hole nor cross it, since they would stay pushing
      // against its wall; if no free spot comes up, they wait)
      const w = this.world, pick = () => Math.random() < 0.3 ? [r(H.x0 + 1, H.x1 - 1), r(H.y1 + 0.6, H.y1 + 1.8)] : [r(H.x0 + 1.5, H.x1 - 1.5), r(H.y0 + 1.5, H.y1 - 1.5)];
      const clear = to => { const n = Math.ceil(Math.hypot(to[0] - e.x, to[1] - e.y) / 0.3); for (let i = 1; i <= n; i++) { const t = i / n; if (w.digH(Math.floor(e.x + (to[0] - e.x) * t), Math.floor(e.y + (to[1] - e.y) * t)) !== null) return false; } return true; };
      e.to = pick();
      for (let i = 0; i < 6 && w.digChunks?.size && !clear(e.to); i++) e.to = i < 5 ? pick() : null;
      if (!e.to) { e.wait = 2; return; }
      e.walking = true; e.stuck = 0; e.via = null; e.tries = 0;
    }
    if (e.stuck > 1) {
      e.stuck = 0;
      if (++e.tries > 3) { e.walking = false; e.wait = 1 + Math.random() * 3; return; }
      const doors = this.doors().filter(d => !e.via || d[0] !== e.via[0] || d[1] !== e.via[1]);
      e.via = doors.sort((a, b) => Math.hypot(a[0] - e.x, a[1] - e.y) - Math.hypot(b[0] - e.x, b[1] - e.y))[0] || null;
    }
    const goal = e.via || e.to, dx = goal[0] - e.x, dy = goal[1] - e.y, d = Math.hypot(dx, dy), sp = 1.4;
    if (d < 0.2) {
      if (e.via) { e.via = null; return; }
      e.walking = false; e.wait = 1.5 + Math.random() * 4; e.vx = e.vy = 0; return;
    }
    const q = { x: e.x + (dx / d) * sp * dt, y: e.y + (dy / d) * sp * dt };
    collide(q, this.world.collidersNear(q.x, q.y), 0.2);
    const moved = Math.hypot(q.x - e.x, q.y - e.y);
    e.stuck = moved < sp * dt * 0.3 ? e.stuck + dt : 0;
    e.vx = (q.x - e.x) / dt; e.vy = (q.y - e.y) / dt;
    e.x = q.x; e.y = q.y;
    e.yaw = Math.atan2(e.vx, e.vy);
  }
  // (guest) toward where the host puts it
  follow(e, dt) {
    if (!e.netTo) return;
    const [x, y, lying, yaw, h] = e.netTo, k = 1 - Math.exp(-dt * 10);
    if (Math.hypot(x - e.x, y - e.y) > 3) { e.x = x; e.y = y; }
    const ox = e.x, oy = e.y;
    e.x += (x - e.x) * k; e.y += (y - e.y) * k;
    e.vx = (e.x - ox) / dt; e.vy = (e.y - oy) / dt;
    Object.assign(e, { lying: !!lying, yaw, h });
  }
  entities(scene) { return scene === this.world && this.game.player ? [...this.ents.values()] : null; }

  interact(p, scene) {
    if (scene !== this.world) return null;
    for (const [id, e] of this.ents) {
      if (Math.hypot(e.x - p.x, e.y - p.y) > 1.3 || !scene.reaches(p.x, p.y, e.x, e.y)) continue;
      return this.actionFor(id, e);
    }
    return null;
  }
  actionFor(id, e) { return { text: t(e.baby ? 'family.action.look' : e.lying ? 'family.action.asleep' : 'family.action.talk', { name: e.name }), run: () => this.talk(id, e) }; }
  // Is that child yours? (one from before the parents were saved: the world owner's)
  ours(k) { return Array.isArray(k?.parents) ? k.parents.includes(Profile.id) : !this.game.live.guest; }
  // What a child says: a subtitle with their name, as the neighbours' (talk.js), and the world goes on. Of a baby, or of one
  // asleep, what they do. Another press, another line
  talk(id, e) {
    const g = this.game, p = g.player, k = this.v.kids.find(q => q.id === id), now = g.time;
    if (now - (this.saidAt ?? -1) < 0.4) return;
    this.saidAt = now;
    const awake = !e.baby && !e.lying, girl = q => (q === 'chica' ? 'girl' : 'boy');
    const list = e.baby ? tList('family.baby.lines') : e.lying ? tList('family.kid.asleep') : [...(this.ours(k) ? tList('family.kid.parent') : tList('family.kid.guest')), ...tList('family.kid.lines')];
    const left = list.length > 1 ? list.filter(l => l !== this.lastLine) : list, line = this.lastLine = pick(left) || '';
    const text = formatMessage(line, { name: awake ? p.name : e.name, sex: girl(k?.sex), parent: t('family.parent', { sex: girl(p.look?.sex) }) });
    if (!text) return;
    if (!awake) { g.social.subtitle(''); g.social.subtitle(text, lineTime(text)); hud.log.say(e.name, text); return; }
    if (!g.live.guest) { e.walking = false; e.via = null; e.wait = Math.max(e.wait || 0, 3); e.vx = e.vy = 0; e.yaw = Math.atan2(nearX(p.x, e.x) - e.x, p.y - e.y); }   // (they stop and turn to you)
    g.talk.show(e.name, nameColor(e.look?.cloth), text, lineTime(text));
    g.social.emote(e, 'talk', { amp: 1 });
  }
  // To send the others where each one is (the host runs it)
  positions() { return [...this.ents].map(([id, e]) => [id, Math.round(e.x * 100) / 100, Math.round(e.y * 100) / 100, e.lying ? 1 : 0, Math.round(e.yaw * 100) / 100, e.h || 0]); }
  place(list) { for (const [id, ...pos] of list) { const e = this.ents.get(id); if (e) e.netTo = pos; } }
}

// The id of a pregnancy to share it out when playing together: its own (eid) or, in those from before they carried one,
// the day it began and the mother
function expKey(e) { return typeof e.eid === 'string' ? `exp:${e.eid}` : `exp:${e.since ?? ''}:${e.mother ?? ''}`; }
