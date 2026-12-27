// Farm: animals that live in their house (henhouse, barn, hutch, stable), go out by day to graze if the
// door is open, come back to sleep at night (and with rain or in winter they stay in, eating from the
// feeder or the silo's hay) and every morning they have their product; the very happy ones, sometimes, a special one.
// The grazers really graze: they look for a tile with grass nearby, stop, lower their head to eat and the tile
// is left eaten (as if mown, for everyone; it grows back after 7 days). With 5 a day they are fed; if they fall short,
// they draw on the feeder or the silo's hay.
// They have young: two happy adults in the same house (the birds, with the incubator) or, as in Minecraft, two adults
// hand-fed what they like best (wheat, seeds or carrots), who seek each other out and have it at once. The horse is ridden and
// runs faster the more it loves you; the dog follows you, digs, warns and fetches the ball; the cat sleeps on its
// cushion, scares the mice from the silo and leaves you gifts. And the dovecote, to send things to another person.
// Playing together all this belongs to the host's world: their game runs it and the others see it and touch it the same.
import { CHUNK } from './world/gen.js';
import { ITEMS, UNKNOWN_NAME, itemNoun } from './items.js';
import { ANIMALS, animalSprite } from './art/farm.js';
import { SPAWN, inBounds, inYard } from './world/village.js';
import { collide } from './physics.js';
import { sideOf, dirOf } from './world/fit.js';
import { toView, fromView } from './iso.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { Profile } from './accounts.js';
import { SWIM_IN } from './entities.js';
import { t as tr, has, noun } from './i18n.js';
import { HALF, distOf, dxOf, nearX, wrapX } from './world/planet.js';
import { dropSprint } from './input.js';
import { levelOf, settle, BX_AFTER_LOSS, TREATS } from './horse.js';
import { padBags } from './saddlebags.js';
import { TIE } from './horselead.js';
import { statsOf, foalOf, freshOf, raceOf, racesOff, sizeOf } from './horsebreeds.js';
import { horseCard, statBars } from './ui/horsecard.js';
import { sensesOn } from './wildlife.js';
import { stalkingAs } from './presence.js';
import { downwind, EVENT } from './senses.js';
import { DUNG, PILE_MAX, DIRTY_EVERY, HEAP_AT, heapSize, COMPOST, organic, compostAt, compostModel, FEED, FEED_BAG, FEED_MOST, feedModel } from './soil.js';
import { parsePlaced } from './pieces.js';
import { SHIRTS, PEST } from './pests.js';
import { extraOf } from './inventory.js';
import { tubAction } from './washtub.js';
import { FIXED_SUN } from './time.js';

const PER_HOME = { gallinero: 4, establo: 4, conejera: 4, cuadra: 2, caseta: 1, cojin: 1 };
const FRONT = { gallinero: 2.15, establo: 2.25 };   // the big houses: from the centre to where one goes in (in front of the door)
const STALLS = [[-1.5, -0.45], [1.5, -0.45], [-0.5, -0.55], [0.5, -0.55]];   // where they are put inside the barn
const DOORS = new Set(['gallinero', 'establo', 'conejera']), MENU_PAGE = 5;   // (the houses with a door and how many animals the menu shows at once)
const ROAM = 4.5, HONEY_EVERY = 3, GROW = 5, WAIT_BIRTH = 3, HATCH = 4, SILO_CAP = 240, STRAY_EVERY = 7;
const TAKE_EVERY = 5;   // days between two animals lost to foxes or wolves on a farm
// The grazers (the other farm animals peck or root: going out is enough for them) and what that takes: GRAZE_NEED
// tiles a day; they look for them within GRAZE_R of their house, checking GRAZE_TRY random tiles each time (not all: it
// goes by intervals, and the cost does not depend on how much field there is). Eating a tile takes them EAT seconds and
// then they rest GRAZE_REST (about 5 tiles in 6 minutes outside); those far from everyone, without moving, every
// FAR_EVERY.
// MOUTH: from the body's centre to the muzzle, to stop with the muzzle over the tile
export const GRAZERS = new Set(['vaca', 'oveja', 'cabra', 'conejo', 'caballo']);
export const GRAZE_NEED = 5;
// STAY_R: those with no house (and the horse left loose) do not stray further than that from where they were left
const TIE_GRAZE = 1.3;   // (tied: horselead.js TIE)
const STAY_GRAZE = 1, STAY_ROAM = 0.6;   // (the horse's Stay trick: it grazes within 1 m of where it was left, Plan F §1.6)
const GRAZE_R = 8, STAY_R = 2.5, GRAZE_TRY = 14, EAT = [6, 10], GRAZE_REST = [40, 80], FAR_EVERY = [50, 90];
const MOUTH = { vaca: 0.8, caballo: 0.85, oveja: 0.55, cabra: 0.6, conejo: 0.2 };
const within = ([a, b]) => a + Math.random() * (b - a);
// What is hand-fed to them so they look for a mate (the birds, any seed), how long it lasts and how long they rest
// after (the seeds birds eat too: not a tuber or a clove)
const PECKS = /^(semilla_|seed_(cabbage|broad_bean)$)/;
const LOVE_FOOD = { gallina: ['trigo'], pato: ['trigo'], vaca: ['trigo'], oveja: ['trigo'], cabra: ['trigo'], cerdo: ['zanahoria'], conejo: ['zanahoria'] };
const HEAT_MS = 30000, REST_MS = 5 * 60000, MATE_NEAR = 8;
const SPEED = { gallina: 1.1, pato: 0.9, conejo: 1.3, cerdo: 0.8, cabra: 1, caballo: 1.3, perro: 1.6, gato: 1.2 };
// The dog out hunting (stalk): where it heels, and its point (m and seconds)
const HEEL = { BACK: 1.5, NEAR: 0.6, SLOW: 0.6 }, POINT = { R: 40, EVERY: 2, FOR: 4, REST: 6, LEASH: 12 };
// Searching a trail (Plan R3-4 §3.10, huntcode.js): its speed, and it waits when its owner falls this far behind
const SEARCH = { SPEED: 1.9, WAIT: 15 };
// Running after a rabbit or a gull (chase): how near its owner it starts (m) and how far it goes from them, how long, and s until the next
const CHASE = { NEAR: 8, LEASH: 13, FOR: 4, REST: 25 };
const AIR = { x: 1, y: 0, th: false };
const RUN = { perro: 4.2, gato: 2.6, caballo: 5 };   // running (following their owner or when called)
// A called horse (Plan F §1.3): its speed by level (always faster than a player who walks, 3.2, so it catches up), slower for
// the last COME_SLOW m. Cut off by something (a rock, a wall) for STUCK s, it goes around it (goAround): up to COME_TRIES
// tries without getting any closer; then, farther than COME_NEAR m, it starts again once from out of sight, and nearer (a
// fence, the water) it waits where it got to. Never a jump in plain view
const COME = [3.8, 4.6, 6.2, 6.2], COME_SLOW = 5, COME_END = 3.4, STUCK = 0.3, COME_TRIES = 8, COME_NEAR = 12;
const AROUND = [0.9, 1.25, 1.6, 2, 2.5];   // (rad off the straight line, tried to either side)
const BACK = [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75];   // (and off straight back)
const DRAWN = 30, DRAWN_HORSE = 60;        // m (Manhattan): how far animals are drawn (a horse, farther: you watch it come)
const DIGS = [['bellota', 0.25], ['fibra', 0.2], ['pina', 0.15], ['semillas', 0.15], ['fosil_hueso', 0.08], ['moneda_antigua', 0.07], ['amatista', 0.05], ['fosil_concha', 0.05]];
const GIFTS = ['sardina', 'plumas', 'bellota', 'fibra', 'bayas', 'carpa'];
// What is saved of each animal (the rest is transient: where it is going, whether it is inside, whether it sleeps…)
const KEEP = ['id', 'type', 'name', 'home', 'love', 'ready', 'days', 'petDay', 'fedDay', 'born', 'breed', 'owner', 'expecting', 'bredDay', 'outDay', 'named', 'brushDay', 'carrotDay', 'shod', 'bags', 'rider', 'at', 'call', 'stray', 'sit', 'heat', 'bredAt', 'grazeDay', 'grazeN',
  // (the horse, Plan F §2.1: bond progress, today's care, dirt, the Stay trick, who called it and from where, who has its
  // saddlebags open. callBy, callAt and bagsBy never survive a reload: see reset)
  // halt: until when (world clock) it stands still because its menu is open or it is being looked after
  // (Plan R4-2, horsecare.js: what it has eaten and drunk, its shoes, sore, the last day somebody of its family played)
  // (mudAt: when its mud was last wet, mud.js)
  'bx', 'care', 'dirt', 'mudAt', 'stay', 'callBy', 'callAt', 'bagsBy', 'halt', 'fed', 'water', 'shoe', 'sore', 'ownDay',
  // (its breed and what it is like, Plan R4-3: horsebreeds.js; breed is its coat)
  'race', 'gene', 'mix',
  // (Plan R4-4, horselead.js: who has its reins, never kept; and the knot it is tied with, kept)
  'lead', 'tie',
  // (Plan R4-5, cart.js: the id of the cart it is put to, kept: parked, it stands in its shafts)
  'cart',
  // (the job a cow is of, missions/drive.js: it has no home nor owner, and the drive moves it)
  'drove',
  // (Plan F phase 2, horseacts.js: a trick asked of a horse nobody rides, [kind, n]: a guest's ask for the Bow)
  'trick'];
// What comes from a newer version of the game: an animal of a kind this one does not know does not move nor is it
// drawn, but it is saved and shared out as it is (unknown); and of the others, what is saved that this one does not
// know (unknownFields) is kept
const KNOWN_FIELDS = new Set([...KEEP, 'x', 'y']);
const knownAnimal = s => !!s && !!ANIMALS[s.type];
const unknownFields = s => { const o = {}; for (const k in s) if (!KNOWN_FIELDS.has(k)) o[k] = s[k]; return o; };
const pick = list => list[Math.floor(Math.random() * list.length)];
const me = () => Profile.id || 'yo';
const hearts = n => '♥'.repeat(Math.ceil(n / 2)) || '·';
const horseHearts = n => `${'♥'.repeat(Math.ceil((n || 0) / 2))} ${Math.round(n || 0)}/10`.trim();   // (a horse's: the number too, as its level goes by single hearts)
const mineNow = m => m.to === me() && !!ITEMS[m.id];   // (what was sent to you that this game knows: what is from a newer version waits)

export class Animal {
  constructor(data) {
    Object.assign(this, { love: 0, ready: false, days: 0, petDay: -1, fedDay: -1, flip: false, step: 0, vx: 0, vy: 0, wait: Math.random() * 3, named: true }, data);
    this.more = unknownFields(data);   // (what is from a newer version: it is saved again as it is)
    this.id ||= `${this.type}-${this.name}-${Math.random().toString(36).slice(2, 7)}`;
    this.breed ||= ANIMALS[this.type].breeds?.[0];
    const at = this.home2;   // (with no saved spot: in front of its house)
    this.x ??= at ? at[0] : SPAWN.x; this.y ??= at ? at[1] : SPAWN.y;
    this.tx = this.x; this.ty = this.y;
  }
  get def() { return ANIMALS[this.type]; }
  // In front of its house (the cat, on its cushion). If the house was placed freely, in front of where it really is and
  // facing where it faces (Animal.spot knows)
  get home2() {
    if (!this.home) return null;
    const cushion = this.def.home === 'cojin';
    return Animal.spot?.(this.home, cushion) || [this.home[0] + 0.5, this.home[1] + (cushion ? 0.5 : 1.5)];
  }
  toSave() {
    const o = { ...this.more, x: +this.x.toFixed(2), y: +this.y.toFixed(2) };
    for (const k of KEEP) if (this[k] !== undefined && this[k] !== null) o[k] = this[k];
    return o;
  }
  // (the dog, from whoever runs the world: dogK in the herd's message, optional: -1 it heels, 1.. it points, at 64 steps of
  // the circle. A game from before sends none)
  dogNet(k) {
    const on = k > 0;
    if (on) { const a = (k - 1) * Math.PI / 32; (this.dir ||= [0, 1])[0] = Math.sin(a); this.dir[1] = Math.cos(a); }
    else if (this.pointing) delete this.dir;   // (again the way it walks)
    this.pointing = on; this.dogK = k;
  }
  // Walk toward (tx, ty) at a speed; on arriving, it stops for a while. Returns whether it arrived
  walk(dt, world, sp) {
    const dx = this.tx - this.x, dy = this.ty - this.y, d = Math.hypot(dx, dy);
    if (d < 0.15) { this.vx = this.vy = 0; return true; }
    const s = Math.min(d, sp * dt), p = { x: this.x + (dx / d) * s, y: this.y + (dy / d) * s };
    collide(p, world.collidersNear(p.x, p.y), 0.22);
    if (this.deep(world, p.x, p.y) || Math.hypot(p.x - this.x, p.y - this.y) < s * 0.3) { this.stuck = (this.stuck || 0) + dt; this.vx = this.vy = 0; return this.stuck > 1.5; }
    this.stuck = 0;
    this.faceTo(dx, dy);
    this.vx = (p.x - this.x) / dt; this.vy = (p.y - this.y) / dt;
    this.x = p.x; this.y = p.y;
    this.step += dt * 6;
    return false;
  }
  // Whether it cannot pass through (x, y): the water that covers it (blocked). If it is already in it (the horse that
  // wades deeper, on dismounting it in a river, or one from an earlier game, when the rivers were shallower), it may go
  // toward the shallower part, so it gets out and does not stay still forever
  deep(world, x, y) {
    if (!world.blocked(x, y)) return false;
    return !world.waterDepth || !world.blocked(this.x, this.y) || world.waterDepth(x, y) > world.waterDepth(this.x, this.y);
  }
  // Wander near a spot
  roam(dt, world, cx, cy, r = ROAM) {
    this.wait -= dt;
    if (this.wait > 0) { this.vx = this.vy = 0; return; }
    if (this.walk(dt, world, SPEED[this.type] || 1)) {
      const a = Math.random() * Math.PI * 2, d = 0.6 + Math.random() * r;
      this.tx = cx + Math.cos(a) * d; this.ty = cy + Math.sin(a) * d;
      this.wait = 2 + Math.random() * 5;
      this.stuck = 0;
    }
  }
  go(x, y) { this.tx = x; this.ty = y; this.wait = 0; }
  // Which way it faces in the world (sideways: to the right or the left of the screen); when the camera turns, the same
  worldDir() { return this.dir || fromView(this.flip ? -0.5 : 0.5, this.flip ? 0.5 : -0.5); }
  faceTo(dx, dy) {
    const [vx, vy] = toView(dx, dy);   // which way, seen from the camera
    if (Math.abs(vx - vy) > 0.05) { this.flip = vx - vy < 0; this.dir = [dx, dy]; }
  }
}

export class Ranch {
  constructor(game) {
    this.game = game;
    this.animals = [];
    this.unknown = [];   // (those of a kind this game does not know: see knownAnimal)
    this.farm = { hay: 0, mail: [] };   // what of the farm is not an animal's: the silo's hay and the mail
    this.crowed = -1;
    Animal.spot = (home, on) => {
      const [tx, ty] = home, d = this.world?.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), [kind, rot] = (d?.placed?.[`${tx},${ty}`] || '').split('@'), front = FRONT[kind];
      // (where it really is; the big houses from before they grew, placed by tiles, at the centre of theirs)
      const p = d?.pos?.[`placed:${tx},${ty}`] || (front && [tx + 0.5, ty + 0.5, ((+rot || 0) % 4) * Math.PI / 2]);
      return p && (on ? [p[0], p[1]] : [p[0] + Math.sin(p[2]) * (front || 1), p[1] + Math.cos(p[2]) * (front || 1)]);
    };
  }
  get world() { return this.game.world; }
  get days() { return this.game.days; }
  get today() { return this.game.days.dayIndex; }
  reset(save) {
    this.animals = (save.animals || []).filter(knownAnimal).map(a => new Animal(a));
    this.unknown = (save.animals || []).filter(a => a && !knownAnimal(a));
    // (the horses: a lock, a call or its jump-in spot never survive a reload; bags of 9 stacks from before Plan F, to 12)
    // (entering a world somebody else runs, the lock stays: it is theirs, and true)
    const guest = this.game.live?.entering === 'guest';
    for (const a of this.animals) if (a.def.ride) { if (!guest) { delete a.bagsBy; delete a.callBy; delete a.callAt; delete a.halt; if (a.lead) { delete a.lead; a.at = [+a.x.toFixed(2), +a.y.toFixed(2)]; } } if (Array.isArray(a.bags)) a.bags = padBags(a.bags); }
    else if (a.lead && !guest) { delete a.lead; a.at = [+a.x.toFixed(2), +a.y.toFixed(2)]; }   // (a farm animal on the lasso's rope: lasso.js)
    this.farm = { hay: 0, mail: [], ...save.farm };
    this.mailSeen = 0;
    this.ball = null;
    this.gone = new Set();
    this.notifyMail();
  }
  save(out) { out.animals = [...this.animals.map(a => a.toSave()), ...this.unknown]; out.farm = this.farm; }
  // (missions/drive.js, whoever decides the world) A cow of a job, and one of them that stays with somebody
  addDrove(job, type, x, y) {
    const a = new Animal({ type, name: this.freeName(type), x, y, at: [+x.toFixed(2), +y.toFixed(2)], born: this.today - 20, outDay: this.today, breed: this.randomBreed(type), drove: job, named: true });
    this.animals.push(a);
    return a;
  }
  keepDrove(a, owner) {
    const home = this.homes(a.def.home).find(h => h.free > 0);
    if (!home) return false;
    delete a.drove;
    Object.assign(a, { owner, grazing: false, grazeHome: null });
    this.assign(a, home.tile);
    return true;
  }
  // One that has died (gone: so a list from before knowing it does not bring it back, playing together)
  remove(a) {
    const i = this.animals.indexOf(a);
    if (i >= 0) this.animals.splice(i, 1);
    this.gone.add(a.id);
  }
  // Playing together with an older game, which sends them whole (see syncMode in live.js): as whoever runs the
  // world has them (without where they are: that comes apart). If someone got off a horse (at) it is put there; if someone
  // called it (call), whoever runs the world makes it come. With the current ones they go one by one: see netApply
  share(list) {
    const old = new Map(this.animals.map(a => [a.id, a]));
    this.unknown = list.filter(s => s && !knownAnimal(s) && !this.gone.has(s.id));
    this.animals = list.filter(s => knownAnimal(s) && !this.gone.has(s.id)).map(s => {
      const a = old.get(s.id);
      if (!a) {
        const n = new Animal({ ...s, x: s.at?.[0], y: s.at?.[1] });
        this.bornNews(n);
        return n;
      }
      if (s.at && String(s.at) !== String(a.at)) { a.x = a.tx = s.at[0]; a.y = a.ty = s.at[1]; }
      if ((s.call || 0) > (a.call || 0) && !this.game.live.guest) this.called(a);
      for (const k of KEEP) if (!(k in s)) delete a[k];
      a.more = unknownFields(s);
      return Object.assign(a, s);
    });
  }
  shareFarm(v) { this.farm = { hay: 0, mail: [], ...v }; this.notifyMail(); }

  // ---------- playing together, animal by animal (see COLLECTIONS in livesync.js) ----------
  // Each animal by its id, with what is saved and without where it is (that goes apart and often: herd in live.js).
  // Those of a kind this game does not know, as they are
  netItems() {
    const out = new Map();
    for (const a of this.animals) { const { x, y, ...s } = a.toSave(); out.set(a.id, s); }
    for (const s of this.unknown) if (typeof s?.id === 'string') out.set(s.id, s);
    return out;
  }
  // What arrives of each one: a new one (born or bought in the other game), a field that changes or one that is gone
  netApply(ops) {
    for (const [kind, id, f, v] of ops) {
      const a = this.animals.find(x => x.id === id), u = a ? null : this.unknown.find(x => x?.id === id);
      if (kind === 'drop') { if (a) this.remove(a); else if (u) { this.unknown.splice(this.unknown.indexOf(u), 1); this.gone.add(id); } continue; }
      if (kind === 'put') {
        this.gone.delete(id);
        if (!knownAnimal(f)) { if (!u) this.unknown.push({ ...f, id }); continue; }
        const n = new Animal({ ...f, id, x: f.at?.[0], y: f.at?.[1] });
        this.animals.push(n);
        if (!this.game.live.guest) this.roomFor(n);
        this.bornNews(n);
        continue;
      }
      if (u) { if (kind === 'set') u[f] = v; else delete u[f]; continue; }
      if (a) this.netField(a, f, kind === 'set' ? v : undefined);
    }
  }
  // (a notice when a young one born in another game arrives: not for a stray, which is not born, nor for one with no
  // young)
  bornNews(n) { if (!n.named && !n.stray && n.def.baby && this.game.player) hud.toast(tr('ranch.born', { baby: an(n.def.baby) }), 'good'); }
  // (whoever runs the world) A guest's new one in a house that is already full (both bought at once for the
  // last place): to another of the same type with room, or with no house. The change is shared out on the next round
  roomFor(n) {
    const kind = n.def.home, list = kind && n.home ? this.homes(kind) : [], h = list.find(x => x.tile[0] === n.home[0] && x.tile[1] === n.home[1]);
    if (!h || h.free >= 0) return;
    n.home = list.find(x => x.free > 0)?.tile || null;
  }
  // A field of an animal: if someone got off a horse or put it in a house (at), it is put there; if someone called it
  // (call), whoever runs the world makes it come. What this version does not know goes with what is from a newer one
  // (more)
  netField(a, f, v) {
    if (f === 'id' || f === 'type' || f === 'x' || f === 'y') return;   // (that does not change, and where it is comes apart)
    if (!KNOWN_FIELDS.has(f)) { if (v === undefined) delete a.more[f]; else a.more[f] = v; return; }
    if (f === 'at' && Array.isArray(v) && String(v) !== String(a.at)) { a.x = a.tx = v[0]; a.y = a.ty = v[1]; }
    if (f === 'call' && (v || 0) > (a.call || 0) && !this.game.live.guest) this.called(a);
    if (f === 'trick' && !this.game.live.guest) this.game.horseacts?.asked(a, v);   // (before it is written: the ask is one more than the last)
    if (v === undefined) delete a[f]; else a[f] = v;
  }
  // The farm: what is no animal's ('@': the silo's hay, when the last stray came…) and each dovecote
  // sending by its id (those from before they carried one, by what they are: two alike, the first and the second)
  farmItems(farm = this.farm) {   // (farm: the whole farm that was sent to an older game)
    const { mail, ...rest } = farm, out = new Map([['@', rest]]), seen = new Map();
    for (const m of Array.isArray(mail) ? mail : []) out.set(mailKey(m, seen), m);
    return out;
  }
  farmApply(ops) {
    for (const [kind, id, f, v] of ops) {
      if (id === '@') {
        if (kind === 'put') this.farm = { hay: 0, ...f, mail: this.farm.mail };
        else if (f !== 'mail') { if (kind === 'set') this.farm[f] = v; else if (kind === 'del') delete this.farm[f]; }
        continue;
      }
      const seen = new Map(), i = (this.farm.mail || []).findIndex(m => mailKey(m, seen) === id);
      if (kind === 'put') { if (i < 0) this.farm.mail = [...(this.farm.mail || []), f]; }
      else if (i < 0) continue;
      else if (kind === 'drop') this.farm.mail = this.farm.mail.filter((_, j) => j !== i);
      else if (kind === 'set') this.farm.mail[i] = { ...this.farm.mail[i], [f]: v };
      else { const { [f]: _, ...m } = this.farm.mail[i]; this.farm.mail[i] = m; }
    }
    this.notifyMail();
  }

  // ---------- houses, doors and silos ----------
  // What is placed in the world of one type: [{ tile, d (its chunk), k }]
  placed(kind, layer = 'placed') {   // (layer 'up_placed': those up on an upper floor)
    const out = [];
    for (const [ck, d] of this.world.deltas) {
      if (ck.startsWith('u:')) continue;
      for (const [k, raw] of Object.entries(d[layer] || {})) if (raw.split('@')[0] === kind) out.push({ tile: k.split(',').map(Number), d, k });
    }
    return out;
  }
  homes(kind) {
    return this.placed(kind).map(h => ({ ...h, free: (PER_HOME[kind] || 4) - this.animals.filter(a => a.home && a.home[0] === h.tile[0] && a.home[1] === h.tile[1]).length }));
  }
  homeOf(a) { return a.home && this.placed(a.def.home).find(h => h.tile[0] === a.home[0] && h.tile[1] === a.home[1]); }
  // (looking only at its chunk: it is asked every step for each animal)
  doorOpen(a) {
    const k = `${a.home?.[0]},${a.home?.[1]}`, d = a.home && this.world.delta(Math.floor(a.home[0] / CHUNK), Math.floor(a.home[1] / CHUNK));
    return !d?.placed?.[k] || d.door?.[k] !== 0;
  }
  get siloCap() { return this.placed('silo').length * SILO_CAP; }
  // When mowing with a silo placed, the hay is stored by itself
  mowed() {
    const cap = this.siloCap;
    if (!cap || this.farm.hay >= cap) return;
    this.farm.hay++;
    this.game.gather.float(tr('ranch.hay_in', { n: String(this.farm.hay) }), '#e8d890');
  }

  // Bring a new animal (from the shop). Returns the reason if it cannot.
  add(type, name) {
    const def = ANIMALS[type], home = this.homes(def.home).find(h => h.free > 0);
    if (!home) return tr('ranch.need_home', { item: itemNoun(def.home) });
    this.animals.push(new Animal({ type, name: name || this.freeName(type), owner: me(), home: home.tile, born: this.today - GROW, outDay: this.today, breed: this.randomBreed(type) }));
    return null;
  }
  // /summon: a farm one, with no house (it wanders where it appears), adult and with a name
  summon(type, x, y) {
    if (!ANIMALS[type] || ANIMALS[type].wild || ANIMALS[type].pet || ANIMALS[type].ride) return null;
    const a = new Animal({ type, name: this.freeName(type), x, y, born: this.today - GROW - 1, outDay: this.today, breed: this.randomBreed(type) });
    this.animals.push(a);
    this.game.onSave?.();
    return a;
  }
  freeName(type) {
    const def = ANIMALS[type], used = new Set(this.animals.map(a => a.name));
    return def.names.find(n => !used.has(n)) || `${def.name} ${this.animals.length + 1}`;
  }
  // The breed of a bought or born animal (the rooster and the golden hen, only from the incubator)
  randomBreed(type, hatched = false) {
    const b = ANIMALS[type].breeds;
    if (!b) return undefined;
    if (type === 'gallina') return hatched && Math.random() < 0.3 ? 'gallo' : hatched && Math.random() < 0.04 ? 'dorada' : pick(['blanca', 'parda', 'negra']);
    return pick(b);
  }
  young(a) { const age = this.today - a.born; return a.born !== undefined && age >= 0 && age < (a.def.grow || GROW); }
  mine(type) { return this.animals.filter(a => a.type === type && a.owner === me()); }

  // ---------- every step ----------
  update(dt) {
    const g = this.game, p = g.player;
    if (g.live.guest) return;   // (in someone else's world, they wander where their game says)
    if ((this.booksT = (this.booksT || 0) + dt) >= 1) { this.booksT = 0; this.horseBooks(); }   // (once a second, wherever you are)
    // (out from half an hour after sunrise to half an hour before sunset, the village's: time.js villageSun, 6:00 and 20:00
    // with ?duraciondia=0)
    const T = this.days, h = T.hour, S = T.villageSun?.() || FIXED_SUN, night = h >= S.set - 0.5 || h < S.rise + 0.5, bad = !!T.info.rain || T.season === 3, day = !night && !bad;
    if (g.scene !== this.world) { this.ridersAway(); if (day) this.awayDay(dt); return; }   // (inside a house or in a cave: see awayDay)
    this.looked = false;   // (one grass search per frame for the whole herd: see graze)
    // The rooster crows at dawn
    if (h >= S.rise && h < S.rise + 0.5 && this.crowed !== this.today && this.animals.some(a => a.breed === 'gallo' && Math.hypot(a.x - p.x, a.y - p.y) < 30)) { this.crowed = this.today; Audio.crow(); }
    this.mate(Date.now());
    // (far: from everyone playing, also the others' animals; the server without a screen has nobody of its own)
    const players = g.mobs.players();
    for (const a of this.animals) {
      if (a.drove) continue;   // (a job's: missions/drive.js moves it)
      const def = a.def, far = !players.some(q => Math.abs(a.x - q.x) + Math.abs(a.y - q.y) <= 60), grazer = GRAZERS.has(a.type);
      a.young = this.young(a);
      if (def.pet) { this.updatePet(a, dt, night); continue; }
      if (def.ride) { this.updateHorse(a, dt, day); continue; }
      if ((a.lead || a.tie) && this.roped(a, dt, day)) continue;   // (caught with the lasso: led or tied, lasso.js and horselead.js)
      // Farm animals: out by day with the door open; in at night, with rain, in winter or with the door closed
      const out = day && this.doorOpen(a) && !!a.home;
      if (out) a.outDay = this.today;
      if (far) {   // (far: if it must be inside, it already is; if it is outside, it grazes without moving)
        if (!out && a.home) { a.inside = true; this.stopGrazing(a); } else if (out && grazer) this.grazeFar(a, dt);
        continue;
      }
      if (!out && a.inside) continue;                               // (inside it does nothing and is not drawn: it costs nothing)
      if (a.panic > g.time) { this.stopGrazing(a); a.walk(dt, this.world, (SPEED[a.type] || 1) * 3); continue; }   // (it has been hit: it runs off)
      if (!a.home) {   // (with no house: it grazes little by little near where it is, without going far)
        a.inside = false;
        if (!day) this.stopGrazing(a);
        if (!(grazer && day && this.graze(a, dt, ...(a.grazeHome ??= [a.x, a.y]), STAY_R))) a.roam(dt, this.world, a.x, a.y, 1);
        continue;
      }
      a.grazeHome = null;
      const [hx, hy] = a.home2;
      if (out) {
        if (a.inside) { a.inside = false; a.x = a.tx = hx; a.y = a.ty = hy; }
        if (!(grazer && this.graze(a, dt, hx, hy, GRAZE_R, inYard(hx, hy)))) a.roam(dt, this.world, hx, hy);
        a.digging = def.truffle && !a.vx && !a.vy && Math.sin(g.time * 0.7 + a.x) > 0.6;
      } else if (!a.inside) {
        // It goes back home and goes in
        this.stopGrazing(a);
        if (Math.hypot(a.tx - hx, a.ty - hy) > 0.1) a.go(hx, hy);
        if (a.walk(dt, this.world, (SPEED[a.type] || 1) * 1.4) || Math.hypot(a.x - hx, a.y - hy) < 0.4) { a.inside = true; a.x = hx; a.y = hy; }
      }
    }
    this.updateBall();
  }

  // ---------- grazing ----------
  // The tiles it has grazed today (or on the day given: the morning's count looks at yesterday's)
  grazedOn(a, day = this.today) { return a.grazeDay === day ? a.grazeN || 0 : 0; }
  // The grass it needs a day: a horse's, its breed's
  needOf(a) { return a.def.ride ? statsOf(a).graze : GRAZE_NEED; }
  // One that grazes, near whoever plays: if it is eating, it goes on (and when done, the tile is left eaten); if it is going
  // toward a tile, it walks; if it needs to eat and it is time to look, it looks for one within R of (cx, cy) (yard: it lives
  // in your garden, and there it does eat). Returns whether it took care of it (if not, it wanders as usual). Checking
  // whether a tile has grass costs (grassAt): it is checked on choosing it, on arriving and on finishing, never on the way,
  // and only one of the herd searches each frame
  graze(a, dt, cx, cy, R = GRAZE_R, yard = false) {
    const g = this.game, w = this.world, today = this.today;
    if (a.heat > Date.now() || a.sit) { this.stopGrazing(a); return false; }   // (looking for a mate, it goes about its own business)
    if (a.eating > 0) {
      a.vx = a.vy = 0;
      if ((a.eating -= dt) > 0) return true;
      const [tx, ty] = a.grazeAt;
      if (w.pasture(tx, ty, today, yard)) this.ate(a, tx, ty);   // (if nobody has mown it meanwhile)
      this.stopGrazing(a);
      a.grazeNext = g.time + within(GRAZE_REST);
      a.wait = 2 + Math.random() * 4;   // (it stays still a while, chewing the cud)
      return true;
    }
    if (a.grazeAt) {
      const [tx, ty] = a.grazeAt, [mx, my] = a.grazeSpot;
      a.tx = mx; a.ty = my;
      if (!a.walk(dt, w, (SPEED[a.type] || 1) * 0.8)) return true;
      if (Math.hypot(a.x - mx, a.y - my) > 0.45) { this.stopGrazing(a); a.grazeNext = g.time + 4; return false; }   // (no ha podido llegar)
      if (!w.pasture(tx, ty, today, yard)) { this.stopGrazing(a); a.grazeNext = g.time + 2; return false; }   // (someone ate it or mowed it first)
      a.faceTo(tx + 0.5 - a.x, ty + 0.5 - a.y);
      a.eating = within(EAT); a.grazing = true;
      return true;
    }
    // (it searches when it is time to set off: if it is standing still a while, it stays still)
    if (a.wait > 0 || g.time < (a.grazeNext || 0) || this.grazedOn(a) >= this.needOf(a) || this.looked) return false;
    this.looked = true;
    a.grazeNext = g.time + 3 + Math.random() * 3;   // (if it finds nothing, it looks again after a while)
    const t = this.findGrass(a, a.x, a.y, cx, cy, R, yard);
    if (!t) return false;
    // (it stops with the muzzle over it: a little before the tile's centre, coming from where it is)
    const ex = t[0] + 0.5, ey = t[1] + 0.5, d = Math.hypot(ex - a.x, ey - a.y), reach = (MOUTH[a.type] || 0.5) * (a.young ? 0.55 : 1) * (a.def.ride ? sizeOf(a) : 1);
    const [fx, fy] = d > 0.05 ? [ex - a.x, ey - a.y] : a.worldDir(), fl = Math.hypot(fx, fy) || 1, ux = fx / fl, uy = fy / fl;
    a.grazeAt = t; a.grazeSpot = [ex - ux * reach, ey - uy * reach];
    if (w.blocked(...a.grazeSpot)) { a.grazeAt = null; return false; }
    a.wait = 0;
    return true;
  }
  // A tile with grass to graze, searching from (x, y) (first near, then further) and, if not, around
  // (cx, cy); within R of that spot, with no walls or fences in between (in a pen, the inside one) and that no other is
  // going to eat. Or null
  findGrass(a, x, y, cx, cy, R = GRAZE_R, yard = false) {
    const w = this.world, today = this.today, taken = new Set();
    for (const b of this.animals) if (b !== a && b.grazeAt) taken.add(`${b.grazeAt[0]},${b.grazeAt[1]}`);
    for (let i = 0; i < GRAZE_TRY; i++) {
      const near = i < GRAZE_TRY * 0.65, r = near ? 0.7 + (i / GRAZE_TRY) * R * 0.8 : Math.random() * R, ang = Math.random() * Math.PI * 2;
      const px = (near ? x : cx) + Math.cos(ang) * r, py = (near ? y : cy) + Math.sin(ang) * r, tx = Math.floor(px), ty = Math.floor(py);
      if (Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy) > R || taken.has(`${tx},${ty}`)) continue;
      if (w.pasture(tx, ty, today, yard) && w.reaches(x, y, tx + 0.5, ty + 0.5, true)) return [tx, ty];
    }
    return null;
  }
  // Far from everyone (it is not seen): every so often it grazes a tile near its house, without moving
  grazeFar(a, dt) {
    if (this.grazedOn(a) >= this.needOf(a)) return;
    a.farT ??= Math.random() * FAR_EVERY[0];
    if ((a.farT += dt) < FAR_EVERY[0] || this.looked) return;
    this.looked = true;
    a.farT = FAR_EVERY[0] - within(FAR_EVERY);
    // (a tied one, only what it reaches)
    const tie = a.tie && !this.game.horselead?.off ? [nearX(a.tie[0], a.x), a.tie[1]] : null, [hx, hy] = tie || a.home2 || [a.x, a.y], yard = !!a.home2 && inYard(a.home2[0], a.home2[1]);
    const t = this.findGrass(a, hx, hy, hx, hy, tie ? TIE_GRAZE : GRAZE_R, yard);
    if (t) this.ate(a, ...t);
  }
  // (whoever runs the world is indoors: a horse a guest rides still goes where its rider is drawn here, by day and by night,
  // as in moveHorse, so the herd, the save and a rider cut off leave it there; one whose rider left the world stays there)
  ridersAway() {
    const mine = me();
    for (const a of this.animals) {
      if (!a.rider || a.rider === mine || !a.def.ride) continue;
      const r = this.player(a.rider);
      if (!r) { a.rider = null; continue; }
      a.x = a.tx = wrapX(r.x); a.y = a.ty = r.y; a.vx = a.vy = 0;
    }
  }
  // Whoever runs the world is inside a house, in a cave or in an interior: those outside go on with their day the same
  // (they have gone out and graze without moving, like the far ones), since the day goes by the real time
  awayDay(dt) {
    this.looked = false;
    for (const a of this.animals) {
      if (a.def.pet || a.rider || a.lead || a.calling) continue;
      if (a.def.ride) { if (GRAZERS.has(a.type)) this.grazeFar(a, dt); continue; }
      if (!a.home || !this.doorOpen(a)) continue;
      a.outDay = this.today;
      if (GRAZERS.has(a.type)) this.grazeFar(a, dt);
    }
  }
  // It has eaten it: the tile is left as mown (in the chunk: everyone sees it) and it counts for today
  ate(a, tx, ty) {
    const today = this.today;
    this.world.mow(tx, ty, today);
    if (a.grazeDay !== today) { a.grazeDay = today; a.grazeN = 0; }
    a.grazeN++;
    this.game.horsecare?.grazedTile(a);
    if (a.grazeN === this.needOf(a) && this.game.player && !Profile.server && Math.hypot(a.x - this.game.player.x, a.y - this.game.player.y) < 10) this.game.gather.float(tr('ranch.grazed_all', { name: a.name }), '#c8f0a0');
  }
  stopGrazing(a) { a.eating = 0; a.grazing = false; a.grazeAt = null; }
  // A farm animal caught with the lasso (lasso.js), as a horse in moveHorse: led, every game moves it behind its leader
  // (horselead.js trail) while they are here with it in the hand; tied, it stays by its knot. Was it seen to?
  roped(a, dt, day) {
    const LD = this.game.horselead;
    if (!LD || LD.off) { delete a.lead; return false; }
    if (a.lead) {
      if (!LD.leaderHere(a, dt)) { LD.release(a); return false; }
      a.inside = false; a.grazeHome = null; a.panic = 0;
      if (a.grazing || a.grazeAt) this.stopGrazing(a);
      return true;
    }
    if (!LD.tied(a, dt, day)) return false;
    a.inside = false; a.grazeHome = null;
    return true;
  }

  // The horse (whoever runs the world moves it), in this order (Plan F §6.4): ridden, it is not drawn and its rider moves it; led
  // by the reins, every game moves it behind its leader, and tied, it stays by its knot (R4-4, horselead.js);
  // thrown, it trots off a few metres and stops; called, it goes to whoever whistled (callBy; before Plan F, its owner) at
  // the gait of its level, from the jump-in spot the caller picked (callAt, once: never a blind pop-in where it could be
  // seen); told to stay, it grazes where it was left (a.at) instead of walking home; else it grazes as always
  updateHorse(a, dt, day) {
    this.moveHorse(a, dt, day);
    if (a.x >= HALF || a.x < -HALF) { const x = wrapX(a.x); a.tx += x - a.x; a.x = x; }   // (across the planet's seam)
  }
  moveHorse(a, dt, day) {
    a.inside = false;
    const LD = this.game.horselead;
    if (a.rider || a.calling) { this.stopGrazing(a); a.grazeHome = null; }   // (then it grazes where it stays)
    if (a.rider) {
      if (a.rider !== me() && !this.player(a.rider)) a.rider = null;   // (if its rider left, it stays there)
      else {   // (whoever rides it, a call or a bolt under way is over: it must not go on when they get off)
        // (it goes where its rider is, a guest's too, as drawn here: the herd, the save and a rider cut off leave it there,
        // not back where they got on. Phase 0, docs/auditoria-ampliacion.md b.6)
        const r = this.player(a.rider);
        if (r) { a.x = a.tx = r.x; a.y = a.ty = r.y; a.vx = a.vy = 0; }
        if (a.calling) { a.calling = false; delete a.callBy; delete a.callAt; }
        a.bolt = null;
        if (a.tie || a.lead) LD?.freed(a);   // (a game from before mounts a tied one)
        return;
      }
    }
    if (a.lead) {
      if (!LD || LD.off || !LD.leaderHere(a, dt)) { if (LD) LD.release(a); else delete a.lead; }
      else { a.calling = false; delete a.callBy; delete a.callAt; a.bolt = null; a.grazeHome = null; if (a.grazing || a.grazeAt) this.stopGrazing(a); return; }
    }
    if (a.tie && LD?.tied(a, dt, day)) { a.calling = false; a.bolt = null; return; }
    // (in a parked cart's shafts: it stands there, as if tied; cart.js holds it, and undoes a link whose cart is gone)
    if (a.cart && this.game.cart?.holdHorse(a)) { a.calling = false; delete a.callBy; delete a.callAt; a.bolt = null; a.grazeHome = null; if (a.grazing || a.grazeAt) this.stopGrazing(a); return; }
    if (a.actHold > this.game.time) { this.stopGrazing(a); a.vx = a.vy = 0; a.tx = a.x; a.ty = a.y; return; }   // (bowing, or the start of a shy: horseacts.js)
    if (a.bolt) {
      a.go(nearX(a.bolt[0], a.x), a.bolt[1]);
      if (a.walk(dt, this.world, SPEED.caballo * 2)) { a.bolt = null; a.vx = a.vy = 0; a.wait = 8; }
      return;
    }
    if (a.calling) {
      const o = this.player(a.callBy || a.owner);
      if (!o) { a.calling = false; delete a.callBy; delete a.callAt; return; }
      const at = a.callAt;
      if (at) {
        delete a.callAt;
        if (Array.isArray(at) && Number.isFinite(at[0]) && Number.isFinite(at[1]) && !this.world.blocked(at[0], at[1])) { a.x = a.tx = at[0]; a.y = a.ty = at[1]; a.vx = a.vy = 0; }
      }
      this.comeTo(a, dt, o);
      return;
    }
    if (a.halt !== undefined) {   // (its menu is open, or it is being brushed, fed or patted: it stands still)
      const left = a.halt - (this.world.clock || 0);
      if (left > 0 && left < 60) { this.stopGrazing(a); a.vx = a.vy = 0; a.tx = a.x; a.ty = a.y; return; }
      delete a.halt;
    }
    if (!day) this.stopGrazing(a);   // (if night falls or it rains while eating, it stops)
    if (a.stay && a.at) {   // (Stay: around where it was left, not at home)
      const cx = nearX(a.at[0], a.x), cy = a.at[1];
      if (!(day && this.graze(a, dt, cx, cy, STAY_GRAZE))) a.roam(dt, this.world, cx, cy, STAY_ROAM);
      return;
    }
    const spot = a.home2 || a.at || (a.grazeHome ??= [a.x, a.y]), cx = nearX(spot[0], a.x), cy = spot[1];
    if (!(day && this.graze(a, dt, cx, cy, a.home2 ? GRAZE_R : STAY_R, !!a.home2 && inYard(cx, cy)))) a.roam(dt, this.world, cx, cy, a.home ? ROAM : 2);
  }
  // Called (whoever runs the world): its way starts now, with nothing left of the one before
  // (not a tied one, nor one somebody leads: a game from before may call them)
  called(a) { const LD = this.game.horselead; if (LD && !LD.off && (a.tie || LD.heldBy(a))) { delete a.callBy; delete a.callAt; return; } a.calling = true; a.stuck = 0; a.around = null; a.swing = undefined; a.tries = 0; a.best = undefined; a.replaced = false; }
  // On its way to whoever whistled (o), at the gait of its level (level 1 trots, level 2 canters, from level 3 it gallops;
  // ?vinculo=0, the gallop of before)
  comeTo(a, dt, o) {
    const g = this.game, off = g.horse?.off, ox = nearX(o.x, a.x), d = Math.hypot(ox - a.x, o.y - a.y), R = a.around;
    let sp = off ? RUN.caballo : COME[levelOf(a.love) - 1];
    if (!off && d < COME_SLOW) sp = Math.max(COME_END, sp * 0.7);
    if (R) a.go(R[0], R[1]); else a.go(ox + 1, o.y + 0.5);
    const there = a.walk(dt, this.world, sp);
    if (distOf(a.x, a.y, o.x, o.y) < 1.8) { this.callDone(a); return; }
    if (R && (there || g.time > R[2])) {
      a.around = null; a.stuck = 0;
      if (a.swing !== undefined) { const s = a.swing; a.swing = undefined; this.sideRun(a, s, 5 + a.tries, sp); }   // (out of a pocket: now to the side of it)
      return;
    }
    if (a.stuck > STUCK) this.goAround(a, o, ox, d, sp);
  }
  callDone(a) { a.calling = false; a.vx = a.vy = 0; a.around = null; a.swing = undefined; a.stuck = 0; a.wait = 6; delete a.callBy; }
  // Something cuts its way: to one side of the straight line, the first direction with room to run (the same side as the
  // last time first, and farther each time, so it follows a long wall), and then straight again. Every third try it backs out
  // and goes wide of it (a pocket open towards it)
  goAround(a, o, ox, d, sp) {
    const g = this.game;
    a.stuck = 0; a.swing = undefined;
    if (!(a.best - d < 1.5)) { a.best = d; a.tries = 0; }   // (getting closer: it starts counting again)
    if (++a.tries > COME_TRIES) {
      if (d <= COME_NEAR || a.replaced) { this.callDone(a); return; }
      // (the last resort: from behind the camera of whoever called, as the jump-in; of another player only their facing is known)
      const at = g.horse?.jumpSpot?.(o, o === g.player ? undefined : Math.atan2(-Math.cos(o.yaw || 0), -Math.sin(o.yaw || 0)));
      if (!at) { this.callDone(a); return; }
      a.x = a.tx = at[0]; a.y = a.ty = at[1]; a.vx = a.vy = 0;
      a.replaced = true; a.around = null; a.tries = 0; a.best = undefined;
      return;
    }
    const base = Math.atan2(o.y + 0.5 - a.y, ox + 1 - a.x), reach = Math.min(10, 2.5 + a.tries * 1.2);
    a.side ||= Math.random() < 0.5 ? 1 : -1;
    if (a.tries % 3 === 0) {
      let back = 0, far = 0;
      for (const off of BACK) { const n = this.clearRun(a, base + Math.PI + off, 3 + a.tries); if (n > far) { far = n; back = off; } }
      if (this.sideRun(a, base + Math.PI + back, far, sp)) { a.swing = base + a.side * Math.PI / 2; a.side = -a.side; return; }
    }
    for (const s of [a.side, -a.side]) for (const off of AROUND) if (this.sideRun(a, base + off * s, reach, sp)) { a.side = s; return; }
  }
  // A run that way, if there is room for one: its next stretch, instead of straight to whoever called
  sideRun(a, ang, reach, sp) {
    const n = this.clearRun(a, ang, reach);
    if (n < 1.5) return false;
    a.around = [a.x + Math.cos(ang) * n, a.y + Math.sin(ang) * n, this.game.time + n / sp + 0.5];
    return true;
  }
  // How far it could run that way (m, up to reach) with nothing in between
  clearRun(a, ang, reach) {
    const w = this.world, dx = Math.cos(ang), dy = Math.sin(ang), q = { x: 0, y: 0 };
    for (let r = 0.5; r <= reach; r += 0.5) {
      const x = q.x = a.x + dx * r, y = q.y = a.y + dy * r;
      if (a.deep(w, x, y)) return r - 0.5;
      collide(q, w.collidersNear(x, y), 0.26);
      if (Math.abs(q.x - x) + Math.abs(q.y - y) > 0.03) return r - 0.5;
    }
    return reach;
  }
  // (whoever runs the world, once a second) The horses' books (Plan F §3.1): progress (bx, a counter every partner adds to)
  // turned into hearts here only, so none is counted twice. (The saddlebags' stale locks: Saddlebags.sweep)
  horseBooks() {
    this.game.horsecare?.books();
    for (const a of this.animals) {
      if (!a.def.ride) continue;
      if (a.bx !== undefined) {
        const s = settle(a.love, a.bx);
        if (s.love !== a.love) { a.love = s.love; this.game.gather?.chips?.(a.x, a.y, 'heart', 10); }
        if (s.bx !== a.bx) a.bx = s.bx;
      }
    }
  }

  // Dog and cat: the dog follows its owner while they are playing (and digs, barks and fetches the ball); the cat,
  // at home, near its cushion. At night, both sleep in their place. The strays wander the square.
  updatePet(a, dt, night) {
    const g = this.game, owner = a.owner && this.player(a.owner), home = a.home2 || (a.stray ? [SPAWN.x + (a.type === 'gato' ? 3 : -3), SPAWN.y + 1.5] : null);
    a.inside = false;
    if (a.dogK) { a.dogK = 0; a.pointing = false; }   // (heeling or pointing: said again each frame, stalk)
    // Sitting (with right click or with X): it stays there, also at night, until it is told to get up
    if (a.sit) { a.vx = a.vy = 0; a.tx = a.x; a.ty = a.y; a.fetch = null; a.sleep = false; return; }
    if (a.type === 'perro' && a.fetch) return this.fetch(a, dt, owner);
    if (a.type === 'perro' && owner && g.missions?.dogWork(a, owner, dt)) { a.sleep = false; return; }   // (a drive: it brings the strays back)
    const follow = owner && a.type === 'perro' && !night;
    if (follow) {
      a.sleep = false;
      const d = Math.hypot(owner.x - a.x, owner.y - a.y);
      if (a.search && this.searchTrail(a, owner, d, dt)) return;
      if (this.stalk(a, owner, d, dt)) return;
      if (this.chase(a, owner, d, dt)) return;
      // (it had been left behind: it appears running; if its owner is swimming, no: dogs do not swim, it waits on the
      // shore)
      if (d > 16) { if (!owner.swim && !this.world.blocked(owner.x - 1, owner.y - 1)) { a.x = a.tx = owner.x - 1; a.y = a.ty = owner.y - 1; } else a.vx = a.vy = 0; return; }
      if (d > 2.2) { a.go(owner.x - 0.8, owner.y - 0.8); a.walk(dt, this.world, d > 5 ? RUN.perro * (owner.mount ? 1.4 : 1) : SPEED.perro * 1.8); }
      else { a.vx = a.vy = 0; if (Math.random() < dt * 0.3) a.faceTo(owner.x - a.x, owner.y - a.y); }
      this.dogChores(a, owner, dt);
      return;
    }
    if (!home) { a.sleep = night; if (!night) a.roam(dt, this.world, a.x, a.y, 1.5); return; }
    // The cat comes up to its owner if they are near
    if (a.type === 'gato' && owner && !night && Math.hypot(owner.x - a.x, owner.y - a.y) < 4) { a.sleep = false; a.go(owner.x - 0.5, owner.y - 0.5); a.walk(dt, this.world, SPEED.gato); return; }
    if (night) {
      const d = Math.hypot(a.x - home[0], a.y - home[1]), seen = Math.hypot(a.x - g.player.x, a.y - g.player.y) < 10;
      if (d < 1 || (d > 10 && !seen)) { a.x = a.tx = home[0]; a.y = a.ty = home[1]; a.vx = a.vy = 0; a.sleep = true; }   // (to its place, and to sleep)
      else { a.go(home[0], home[1]); if (a.walk(dt, this.world, SPEED[a.type] * 1.5)) { a.x = home[0]; a.y = home[1]; } a.sleep = false; }
      return;
    }
    a.sleep = false;
    a.roam(dt, this.world, home[0], home[1], a.type === 'gato' ? 2 : 3);
  }
  // Out hunting with its owner (Plan R3 §3.10: the bow in their hand, or crouched, out of the village), the dog heels: behind
  // them, as fast as they go, without barking or digging; and when it winds a wild animal (upwind of it, within POINT.R), it
  // stops and points at it for a few seconds. true: that is what it does now (d: how far it is from them)
  stalk(a, owner, d, dt) {
    const g = this.game, W = g.wildlife;
    if (!W || !sensesOn() || d > 16 || owner.gm === 3 || (owner === g.player && g.gamemode === 'spectator') || !stalkingAs(owner, owner === g.player ? g.inv?.held?.id : owner.held)) { a.pointAt = null; return false; }
    const now = g.time, P = a.pointAt;
    a.dogK = -1;
    if (P) {   // (stiff, nose towards it, until it is over, it is gone or its owner walks away)
      if (now < a.pointTill && d < POINT.LEASH && W.list.includes(P)) { this.face(a, P); return true; }
      a.pointAt = null; a.pointNext = now + POINT.REST;
    }
    // (behind its owner, by the way they last went: turning on the spot to look around, it does not circle them)
    const o = a.heelAt ||= [owner.x, owner.y, 0, 1], mx = owner.x - o[0], my = owner.y - o[1], m = Math.hypot(mx, my);
    if (m > 3) { o[0] = owner.x; o[1] = owner.y; }
    else if (m > 0.4) { o[0] = owner.x; o[1] = owner.y; o[2] = mx / m; o[3] = my / m; }
    const hx = owner.x - o[2] * HEEL.BACK, hy = owner.y - o[3] * HEEL.BACK, h = Math.hypot(hx - a.x, hy - a.y);
    if (h > HEEL.NEAR || (a.heeling && h > 0.2)) { a.heeling = true; a.go(hx, hy); a.walk(dt, this.world, d > 6 ? RUN.perro : Math.min(RUN.perro, Math.max(HEEL.SLOW, h * 1.5))); }
    else { a.heeling = false; a.vx = a.vy = 0; }
    if ((a.pointT = (a.pointT || 0) - dt) <= 0) {
      a.pointT = POINT.EVERY;
      if (now >= (a.pointNext || 0) && d < 6) {
        const w = this.winded(a);
        if (w) { a.pointAt = w; a.pointTill = now + POINT.FOR; a.heeling = false; this.face(a, w); }
      }
    }
    return true;
  }
  // Searching the trail its owner follows (a.search: the next mark, from huntcode.js; held there for a few seconds): nose
  // down along it, at a walk, waiting when they fall SEARCH.WAIT behind. true: that is what it does now
  searchTrail(a, owner, d, dt) {
    const S = a.search, g = this.game;
    if (!S || g.time > S.till || d > 40) { a.search = null; return false; }
    a.sleep = false; a.dogK = -1; a.pointing = false; a.heeling = false;
    const dt2 = Math.hypot(S.x - a.x, S.y - a.y);
    if (d > SEARCH.WAIT || dt2 < 0.6) { a.vx = a.vy = 0; if (dt2 >= 0.6) a.faceTo(S.x - a.x, S.y - a.y); return true; }
    // (held up by a trunk or a rock: round it, to one side for a moment, the other the next time)
    if (a.detour && g.time < a.detour[2]) a.go(a.detour[0], a.detour[1]); else { a.detour = null; a.go(S.x, S.y); }
    a.walk(dt, this.world, SEARCH.SPEED);
    if (a.stuck > 0.5 && !a.detour) { const dx = S.x - a.x, dy = S.y - a.y, l = Math.hypot(dx, dy) || 1, side = (a.side = -(a.side || 1)) * 2.2; a.detour = [a.x - dy / l * side + dx / l, a.y + dx / l * side + dy / l, g.time + 1.2]; a.stuck = 0; }
    a.sniff = true;
    return true;
  }
  // (whoever moves the dogs) A guest's dog searching: the mark it goes to now (none: it stops)
  searchBy(peer, m) {
    const a = this.animals.find(o => o.id === m.id && o.type === 'perro' && o.owner === peer.id);
    if (!a) return;
    a.search = Number.isFinite(m.x) && Number.isFinite(m.y) && distOf(m.x, m.y, a.x, a.y) < 60 ? { x: m.x, y: m.y, till: this.game.time + 3 } : null;
  }
  face(a, w) {
    const dx = dxOf(w.x, a.x), dy = w.y - a.y;
    a.vx = a.vy = 0; a.tx = a.x; a.ty = a.y; a.pointing = true;
    a.faceTo(dx, dy);
    a.dogK = 1 + (Math.round(Math.atan2(dx, dy) * 32 / Math.PI) & 63);
  }
  // The closest wild land animal the dog can smell: the wind brings it (the same test as theirs: senses.js downwind)
  winded(a) {
    const g = this.game, V = g.wind;
    let best = null, bd = POINT.R;
    if (V) for (const w of g.wildlife.list) {
      if (w.type === 'cisne' || ANIMALS[w.type]?.predator) continue;   // (a wolf: it growls instead, predators.js)
      const dx = dxOf(a.x, w.x), dy = a.y - w.y, d = Math.hypot(dx, dy), A = g.wildlife.airAt ? g.wildlife.airAt(w.x, w.y, V.s, AIR) : V;   // (with hardly any wind, the thermals: wildlife.js)
      if (d < bd && d > 2 && downwind(A.x, A.y, dx, dy, d)) { bd = d; best = w; }
    }
    return best;
  }
  // Out for a walk, a rabbit or a gull on the sand near it (fauna2.js): it barks and runs after it a few seconds, never far from
  // its owner, and comes back (they are faster: it never gets one). true: that is what it does now
  chase(a, owner, d, dt) {
    const g = this.game, F = g.fauna2, now = g.time, C = a.quarry;
    if (!F) return false;
    if (C) {
      if (now < a.quarryTill && d < CHASE.LEASH && !owner.mount && !(a.stuck > 0.5) && F.chased(C)) { a.go(a.x + dxOf(C.x, a.x), C.y); a.walk(dt, this.world, RUN.perro); return true; }
      a.quarry = null; a.stuck = 0; a.quarryNext = now + CHASE.REST * (1 + Math.random());
      return false;
    }
    if ((a.quarryT = (a.quarryT || 0) - dt) > 0) return false;
    a.quarryT = 0.5;
    if (now < (a.quarryNext || 0) || d > CHASE.NEAR || owner.mount || owner.swim || owner.boat) return false;
    const q = F.quarry(a.x, a.y);
    if (!q) return false;
    a.quarry = q; a.quarryTill = now + CHASE.FOR; a.stuck = 0;
    if ((this.barked || 0) < now) { this.barked = now + 6; g.wildlife?.noise(a.x, a.y, EVENT.bark); if (g.player && Math.hypot(g.player.x - a.x, g.player.y - a.y) < 20) Audio.bark(); }
    return true;
  }
  // What the dog does on a walk: dig once a day (something turns up), and bark at wild animals
  dogChores(a, owner, dt) {
    const g = this.game;
    if (a.digDay !== this.today && Math.random() < dt / 90 && !inBounds(a.x, a.y)) {
      a.digDay = this.today;
      g.gather.chips(a.x, a.y, 'dirt', 12);
      Audio.till();
      let r = Math.random(), id = DIGS[0][0];
      for (const [k, c] of DIGS) { if ((r -= c) <= 0) { id = k; break; } }
      if (id === 'semillas') id = 'semilla_nabo';
      g.gather.addDrop({ id, x: a.x, y: a.y, z: 4, vz: 50, t: -1, scene: this.world });
      if (owner === g.player) g.gather.float(tr('ranch.found', { name: a.name }), '#fff3c0');
    }
    const wild = g.wildlife?.near(a.x, a.y, 6);
    if (wild && (this.barked || 0) < g.time) { this.barked = g.time + 6; wild.scared = g.time + 5; wild.scareAt = [a.x, a.y]; g.wildlife.noise(a.x, a.y, EVENT.bark); if (Math.hypot(g.player.x - a.x, g.player.y - a.y) < 20) Audio.bark(); }
  }
  // Fetch the ball and bring it to its owner (it drops it at their feet)
  fetch(a, dt, owner) {
    const g = this.game, ball = g.gather.drops.find(d => d.id === 'pelota' && !d.back && d.scene === this.world);
    a.sleep = false;
    if (a.fetch === 'go') {
      if (!ball) { a.fetch = owner ? 'back' : null; return; }
      if (ball.z > 0) return;
      a.go(ball.x, ball.y);
      if (a.walk(dt, this.world, RUN.perro) || Math.hypot(a.x - ball.x, a.y - ball.y) < 0.5) { g.gather.drops.splice(g.gather.drops.indexOf(ball), 1); g.live.taken(ball); a.fetch = 'back'; }
      return;
    }
    if (!owner) { a.fetch = null; return; }
    a.go(owner.x, owner.y);
    if (a.walk(dt, this.world, RUN.perro) || Math.hypot(a.x - owner.x, a.y - owner.y) < 1.1) {
      a.fetch = null;
      const d = Math.hypot(a.x - owner.x, a.y - owner.y) || 1, k = Math.min(1, 0.7 / d);   // (at its owner's feet, even if it got stuck)
      g.gather.addDrop({ id: 'pelota', back: true, x: owner.x + (a.x - owner.x) * k, y: owner.y + (a.y - owner.y) * k, z: 2, vz: 20, t: -1, scene: this.world });
      if (a.petDay !== this.today) { a.petDay = this.today; a.love = Math.min(10, a.love + 1); }
      Audio.bark();
    }
  }
  // If someone threw a ball, their dog goes for it
  updateBall() {
    const ball = this.game.gather.drops.find(d => d.id === 'pelota' && !d.back && d.scene === this.world);
    if (!ball) return;
    const dog = this.animals.find(a => a.type === 'perro' && a.owner === (ball.owner || me()) && !a.fetch && !a.sit);
    if (dog && Math.hypot(dog.x - ball.x, dog.y - ball.y) < 20) dog.fetch = 'go';
  }
  // A player (me or someone playing with me in the world) by their account: { x, y, mount }
  player(id) {
    const g = this.game;
    if (id === me()) return g.player && g.scene === this.world ? g.player : null;
    for (const peer of g.live.peers?.values() || []) if (peer.id === id && peer.entity && peer.sc === 'world') return peer.entity;
    return null;
  }

  entities(scene) {
    if (scene !== this.world) return null;
    const p = this.game.player;
    return this.animals.filter(a => {
      a.young = this.young(a);
      if (a.rider) return false;
      if (a.inside) { const s = this.stall(a); if (!s) return false; a.x = s[0]; a.y = s[1]; a.dir = s[2]; a.vx = a.vy = 0; }
      return Math.abs(dxOf(a.x, p.x)) + Math.abs(a.y - p.y) < (a.def.ride ? DRAWN_HORSE : DRAWN);   // (a called horse is seen coming from afar)
    });
  }

  // ---------- every morning ----------
  // They eat (grazing, from the feeder or the silo's hay) and give their product; if nobody pays them attention, they
  // get sad. The young are born, the chicks hatch from the incubator; the fox prowls round the open houses, the
  // mice gnaw the hay if there is no cat, and now and then a stray dog or cat appears in the square.
  onDay(day) {
    if (this.game.live.guest) return;   // (in someone else's world, their game takes care of the animals)
    const winter = this.days.season === 3, news = [], care = this.game.horsecare;
    care?.dawn(day);
    for (const a of this.animals) {
      if (a.drove) continue;
      const def = a.def;
      a.young = this.young(a);
      if (def.pet || def.ride) {
        // (a horse's heart is never lost for days its family did not play)
        if (a.petDay < day - 3 && a.brushDay !== day - 1 && a.carrotDay !== day - 1 && a.love > 0 && (!care || care.kept(a, day))) {
          a.love--;
          if (def.ride && !this.game.horse?.off) a.bx = BX_AFTER_LOSS;   // (one bad week does not wipe out a level: Plan F §1.2)
        }
        if (def.ride) { if (care) care.overnight(a, day); else if (this.grazedOn(a, day - 1) >= this.needOf(a)) a.fedDay = day; }   // (its night: what it eats and drinks, horsecare.js)
        continue;
      }
      // (the grazers, with their tiles from yesterday; the others, by having gone out. Those from a game from before
      // grazing, the first morning, still by having gone out: yesterday they did not keep the count)
      const old = a.grazeDay === undefined, grazed = GRAZERS.has(a.type) && !old ? this.grazedOn(a, day - 1) >= GRAZE_NEED : !winter && a.outDay >= day - 1;
      if (old && GRAZERS.has(a.type)) a.grazeDay = -1;
      const fed = grazed || this.eatFromFeeder(a) || this.eatHay();
      if (a.petDay < day - 2) a.love = Math.max(0, a.love - 1);
      if (!fed) continue;
      a.fedDay = day;
      a.days++;
      if (!a.young && a.breed !== 'gallo' && a.days % def.every === 0 && (!def.truffle || grazed)) a.ready = true;
    }
    this.muck(day, news);
    this.rot(day);
    this.breed(day, news);
    this.hatch(day, news);
    this.nightVisits(day, news);
    this.strays(day);
    for (const n of news) hud.toast(n, 'good');
  }
  // What the animals that sleep in a house leave in it (soil.js DUNG: those that have eaten; the horse always has). Full of
  // it, they love you a little less every other morning: never after a day nobody played here, as with the garden
  muck(day, news) {
    const piles = new Map(), played = this.game.farm?.playedOn(day - 1) !== false;
    for (const a of this.animals) {
      const n = DUNG[a.type], k = a.home && `${a.home[0]},${a.home[1]}`;
      if (!n || !k || a.stray || (!a.def.ride && a.fedDay !== day)) continue;
      const d = this.world.delta(Math.floor(a.home[0] / CHUNK), Math.floor(a.home[1] / CHUNK));
      if (!d?.placed?.[k] || !HEAP_AT[parsePlaced(d.placed[k])[0]]) continue;
      let p = piles.get(k);
      if (!p) piles.set(k, p = { d, k, n: 0, who: [] });
      p.n += this.young(a) ? n / 2 : n; p.who.push(a);
    }
    for (const { d, k, n, who } of piles.values()) {
      const was = d.manure?.[k] || 0, now = Math.min(PILE_MAX, Math.round((was + n) * 8) / 8), [tx, ty] = k.split(',').map(Number);
      (d.manure ||= {})[k] = now;
      if (now >= PILE_MAX && was < PILE_MAX) news.push(tr('farm.stable_full', { home: itemNoun(parsePlaced(d.placed[k])[0]) }));
      else if (was >= PILE_MAX && played && day % DIRTY_EVERY === 0) for (const a of who) if (a.love > 0 && (!this.game.horsecare || this.game.horsecare.kept(a, day))) { a.love--; if (a.def.ride && !this.game.horse?.off) a.bx = BX_AFTER_LOSS; }
      if (heapSize(now) !== heapSize(was)) this.world.touch(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)); else this.world.chestTouched(tx, ty);
    }
  }
  // The compost bins: the ones that have been rotting long enough are ready, for everybody at once
  rot(day) {
    for (const [ck, d] of this.world.deltas) {
      if (ck.startsWith('u:') || !d.compost) continue;
      for (const [k, v] of Object.entries(d.compost)) {
        if (!Array.isArray(v) || v[2] || !compostAt(v, day).ready) continue;
        d.compost[k] = [v[0], v[1], 1];
        const [tx, ty] = k.split(',').map(Number);
        this.world.touch(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
      }
    }
  }
  breed(day, news) {
    for (const a of [...this.animals]) {
      const def = a.def;
      if (a.expecting !== undefined && a.expecting !== null && day - a.expecting >= WAIT_BIRTH) {
        a.expecting = null; a.bredDay = day;
        const h = this.homeOf(a), room = h && this.homes(def.home).find(x => x.k === h.k)?.free > 0;
        if (!room) continue;
        const mate = this.animals.find(b => b !== a && b.type === a.type && String(b.home) === String(a.home) && !this.young(b));
        this.animals.push(new Animal({ type: a.type, name: def.baby, named: false, home: a.home, owner: a.owner, x: a.x, y: a.y, born: day, outDay: day, breed: pick([a.breed, mate?.breed || a.breed]), ...(def.ride && !racesOff() ? foalOf(a, mate) : null) }));
        news.push(tr('ranch.news.born', { name: a.name, baby: an(def.baby) }));
      }
    }
    // Couples: two happy adults of the same species in the same house, with room for a young one
    const groups = new Map();
    for (const a of this.animals) {
      if (a.def.bird || a.def.pet || !a.home || this.young(a) || a.love < 6) continue;
      const k = `${a.type}@${a.home}`;
      groups.set(k, [...(groups.get(k) || []), a]);
    }
    for (const list of groups.values()) {
      if (list.length < 2 || list.some(a => a.expecting !== undefined && a.expecting !== null) || list.some(a => a.bredDay > day - 6)) continue;
      const h = this.homeOf(list[0]);
      if (!h || this.homes(list[0].def.home).find(x => x.k === h.k)?.free <= 0 || Math.random() > 0.25) continue;
      const mom = pick(list);
      mom.expecting = day;
      news.push(tr('ranch.news.expecting', { name: mom.name, baby: an(mom.def.baby), n: WAIT_BIRTH }));
    }
  }
  hatch(day, news) {
    for (const inc of this.placed('incubadora')) {
      const e = inc.d.incub?.[inc.k];
      if (!e || day - e.day < HATCH || !ITEMS[e.id]) continue;   // (an egg from a newer version: it waits, as it is)
      const type = e.id === 'huevo_pato' ? 'pato' : 'gallina', home = this.homes('gallinero').find(h => h.free > 0);
      if (!home) { news.push(tr('ranch.news.no_coop')); continue; }
      delete inc.d.incub[inc.k];
      this.world.chestTouched(...inc.tile);
      this.animals.push(new Animal({ type, name: ANIMALS[type].baby, named: false, home: home.tile, born: day, outDay: day, breed: this.randomBreed(type, true) }));
      news.push(tr('ranch.news.hatched', { baby: an(ANIMALS[type].baby) }));
    }
  }
  // One of these carried off by a fox or a wolf, or null: never on easy, nor the first time on this farm (that one is the
  // warning: farm.warned), nor the last of its kind, nor within TAKE_EVERY days of another. One without a name of its own first
  loses(list, day) {
    const f = this.farm, d = this.game.difficulty;
    if (d === 'peaceful' || d === 'easy') return null;
    if (!f.warned) { f.warned = day; return null; }
    if (day - f.warned < 1 || day - (f.took ?? -99) < TAKE_EVERY) return null;
    const can = list.filter(a => !a.stray && !a.lead && !a.rider && this.animals.some(b => b !== a && b.type === a.type && !b.stray));
    if (!can.length) return null;
    const free = can.filter(a => !a.named), a = pick(free.length ? free : can);
    f.took = day;
    this.remove(a);
    return a;
  }
  // (predators.js, whoever runs the world) The fox at this open coop has not been driven off: with one of them it goes, feathers
  // at the door, or it only frightens them
  foxTakes(tile, day) {
    const list = this.animals.filter(a => a.home && a.home[0] === tile[0] && a.home[1] === tile[1]);
    if (!list.length) return;
    const g = this.game, x = tile[0] + 0.5, y = tile[1] + 1.4, lost = this.loses(list, day), p = g.player, home = list[0].def.home;
    if (lost?.def.bird) for (let i = 0; i < 2; i++) g.gather.addDrop({ id: 'plumas', x: x + (Math.random() - 0.5) * 1.2, y: y + (Math.random() - 0.5) * 0.8, z: 0, vz: 0, t: -1, scene: this.world });
    const d = p ? distOf(p.x, p.y, x, y) : 99;
    if (d < 45) Audio.animal?.(list[0].type, 0, 0.6 * (1 - d / 50), true);
    hud.toast(lost ? tr('ranch.news.fox_took', { name: lost.name, home }) : tr('ranch.news.fox', { home }), 'bad');
  }
  nightVisits(day, news) {
    const dog = this.animals.some(a => a.type === 'perro' && !a.stray), cat = this.animals.some(a => a.type === 'gato' && !a.stray);
    if (!dog) for (const kind of ['gallinero', 'conejera', 'establo']) for (const h of this.placed(kind)) {
      const list = this.animals.filter(a => a.home && a.home[0] === h.tile[0] && a.home[1] === h.tile[1]);
      // (Plan R3-5: with the predators, a fox that really came, or with nobody about one by the seed; its prints at the door)
      const P = this.game.predators;
      if (!list.length || h.d.door?.[h.k] === 0 || (P?.on ? !P.foxCame(h.tile, day) : Math.random() > 0.1)) continue;
      for (const a of list) a.love = Math.max(0, a.love - 1);
      const end = P?.on ? P.foxEnd(h.tile) : null;
      if (end === 'took') continue;   // (already told, when it happened)
      const lost = end || kind === 'establo' ? null : this.loses(list, day);
      news.push(lost ? tr('ranch.news.fox_took', { name: lost.name, home: kind }) : tr('ranch.news.fox', { home: kind }));
    }
    // (and in winter, wolves at an open stable)
    if (!dog && this.game.predators?.on) for (const h of this.placed('establo')) {
      if (h.d.door?.[h.k] === 0) continue;
      const list = this.animals.filter(a => (a.type === 'oveja' || a.type === 'cabra') && a.home && a.home[0] === h.tile[0] && a.home[1] === h.tile[1]);
      if (!list.length || !this.game.predators.wolfCame(h.tile, day)) continue;
      const lost = this.loses(list, day);
      news.push(lost ? tr('ranch.news.wolf_took', { name: lost.name }) : tr('ranch.news.wolf'));
    }
    if (!cat && this.farm.hay > 0 && Math.random() < 0.3) {
      const n = Math.min(this.farm.hay, 1 + Math.floor(Math.random() * 3));
      this.farm.hay -= n;
      news.push(tr('ranch.news.mice', { n }));
    }
    // The cat's gifts, next to its cushion
    for (const a of this.animals) if (a.type === 'gato' && a.owner && a.love >= 3 && Math.random() < 0.25) {
      const [x, y] = a.home2 || [a.x, a.y];
      this.game.gather.addDrop({ id: pick(GIFTS), x, y: y - 0.6, z: 0, vz: 0, t: -1, scene: this.world });
      if (a.owner === me()) news.push(tr('ranch.news.gift', { name: a.name }));
    }
  }
  // A stray dog or cat in the square, to adopt (if there is not one already, and every few days)
  strays(day) {
    for (const type of ['perro', 'gato']) {
      const k = type === 'perro' ? 'strayDog' : 'strayCat';
      if (this.animals.some(a => a.type === type && a.stray) || (this.farm[k] ?? -STRAY_EVERY) > day - STRAY_EVERY) continue;
      this.farm[k] = day;
      this.animals.push(new Animal({ type, stray: true, name: tr(type === 'perro' ? 'ranch.stray.perro' : 'ranch.stray.gato'), named: false, x: SPAWN.x + (type === 'perro' ? -3 : 3), y: SPAWN.y + 1.5, born: day - 30, breed: this.randomBreed(type) }));
    }
  }
  eatFromFeeder(a) {
    for (const [, d] of this.world.deltas) {
      for (const [k, n] of Object.entries(d.feed || {})) {
        const [tx, ty] = k.split(',').map(Number);
        if (n > 0 && a.home && Math.hypot(tx - a.home[0], ty - a.home[1]) < 12) { const was = feedModel(n, d.fodder?.[k]); d.feed[k]--; if (feedModel(n - 1, d.fodder?.[k]) !== was) this.world.touch(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)); else this.world.chestTouched(tx, ty); return true; }
      }
    }
    return false;
  }
  eatHay() { if (this.farm.hay > 0) { this.farm.hay--; return true; } return false; }

  // ---------- with E ----------
  interact(p, scene) {
    if (scene !== this.world) return null;
    let best = null, bd = 1.4;
    for (const a of this.animals) { if (a.inside || a.rider) continue; const d = distOf(a.x, a.y, p.x, p.y); if (d < bd && scene.reaches(p.x, p.y, nearX(a.x, p.x), a.y)) { bd = d; best = a; } }
    if (best) return this.talk(best);
    const o = this.world.placedNear(p.x, p.y, 1.3).find(o => !o.fixed && scene.reaches(p.x, p.y, o.x, o.y));
    return o ? this.objectAction(o) : null;
  }
  // The open barn someone is in (or null)
  houseAround(p) {
    for (const o of this.world.placedNear?.(p.x, p.y, 3) || []) {
      if (o.placed !== 'establo' || o.model === 'establo:shut' || o.yaw === undefined) continue;
      const [ux, uy] = sideOf(o.yaw), [vx, vy] = dirOf(o.yaw), dx = p.x - o.x, dy = p.y - o.y;
      if (Math.abs(dx * ux + dy * uy) < 2 && Math.abs(dx * vx + dy * vy) < 1.5) return o;
    }
    return null;
  }
  // Where it is inside the barn, if it can be seen (with the door open one goes in to see them): [x, y, which way it
  // faces]
  stall(a) {
    if (!a.inside || a.def.home !== 'establo' || !a.home || !this.doorOpen(a)) return null;
    const [tx, ty] = a.home, k = `${tx},${ty}`, d = this.world.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), raw = d?.placed?.[k];
    if (!raw) return null;
    const pos = d.pos?.[`placed:${k}`] || [tx + 0.5, ty + 0.5, ((+raw.split('@')[1] || 0) % 4) * Math.PI / 2];
    const [lx, lz] = STALLS[Math.max(0, this.livingIn(a.home).indexOf(a)) % STALLS.length], [ux, uy] = sideOf(pos[2]), [vx, vy] = dirOf(pos[2]);
    return [pos[0] + ux * lx + vx * lz, pos[1] + uy * lx + vy * lz, [vx, vy]];
  }
  // The animals that live in a house
  livingIn(tile) { return this.animals.filter(a => a.home && a.home[0] === tile[0] && a.home[1] === tile[1]); }
  // Your animals that could live in this house and do not, first those with no house. Yours: those that
  // carry your name and those that belong to nobody (the ones bought before they had an owner, which are the farm's)
  assignable(kind, tile) {
    const here = a => a.home && a.home[0] === tile[0] && a.home[1] === tile[1];
    return this.animals.filter(a => a.def.home === kind && !a.stray && !a.rider && !a.drove && !here(a) && (!a.owner || a.owner === me())).sort((a, b) => !!this.homeOf(a) - !!this.homeOf(b));
  }
  // Make an animal live in a house: it appears in front of it (they cannot find the way from afar). at: so
  // that, playing together, the host puts it there too
  assign(a, tile) {
    this.game.horselead?.freed(a);
    a.home = [tile[0], tile[1]];
    a.inside = false; a.sleep = false; a.sit = false;
    const [x, y] = a.home2;
    a.x = a.tx = x; a.y = a.ty = y; a.vx = a.vy = 0; a.wait = 1;
    a.at = [+x.toFixed(2), +y.toFixed(2)];
    this.game.onSave?.();
  }
  // Why they do not go out even though the door is open (or nothing)
  stayIn() {
    const T = this.days, h = T.hour, S = T.villageSun?.() || FIXED_SUN;
    if (T.season === 3) return tr('ranch.door.winter');
    if (T.info.rain) return tr('ranch.door.rain');
    return h >= S.set - 0.5 || h < S.rise + 0.5 ? tr('ranch.door.morning') : '';
  }
  // A house's menu: who lives in it, opening or closing the door (those that have one) and assigning one of your
  // animals to it
  async houseMenu(o) {
    const g = this.game, kind = o.placed, house = ITEMS[kind].name, list = this.livingIn(o.tile), cap = PER_HOME[kind] || 4, who = this.assignable(kind, o.tile), opts = [];
    const d = this.world.delta(Math.floor(o.tile[0] / 16), Math.floor(o.tile[1] / 16), true), k = `${o.tile[0]},${o.tile[1]}`, open = d.door?.[k] !== 0;
    if (DOORS.has(kind)) opts.push([tr(open ? 'act.door.close' : 'act.door.open'), () => { d.door ||= {}; if (open) d.door[k] = 0; else delete d.door[k]; this.world.touch(Math.floor(o.tile[0] / 16), Math.floor(o.tile[1] / 16)); Audio.door(); g.gather.float(open ? tr('ranch.door.closed') : this.stayIn() || tr('ranch.door.out'), '#fff3c0'); }]);
    if (who.length && list.length < cap) opts.push([tr('ranch.house.assign'), () => this.assignMenu(o, who)]);
    opts.push([tr('ranch.house.nothing'), null]);
    const note = list.length >= cap ? tr('ranch.house.full') : who.length ? '' : tr('ranch.house.no_more');
    g.busy = true;
    const i = await hud.ask(house, tr('ranch.house.who', { names: list.length ? list.map(a => a.name).join(', ') : tr('ranch.house.nobody'), n: String(list.length), cap: String(cap), note }), opts.map(x => x[0]));
    g.busy = false;
    opts[i]?.[1]?.();
  }
  // Choosing whom: MENU_PAGE at a time, so the list fits on the screen
  async assignMenu(o, who) {
    const g = this.game, house = itemNoun(o.placed);
    for (let page = 0; ;) {
      const some = who.slice(page, page + MENU_PAGE), more = who.length > MENU_PAGE;
      const labels = some.map(a => { const h = this.homeOf(a); return tr('ranch.house.row', { name: a.name, kind: a.def.name.toLowerCase(), young: this.young(a) ? 'yes' : 'no', home: h ? 'yes' : 'no' }); });
      g.busy = true;
      const i = await hud.ask(tr('ranch.house.assign_to', { item: house }), tr('ranch.house.ask'), [...labels, ...(more ? [tr('ranch.house.more')] : []), tr('ranch.house.nothing')]);
      g.busy = false;
      if (i < some.length) { const a = some[i]; this.assign(a, o.tile); Audio.place(); hud.toast(tr('ranch.house.lives', { name: a.name }), 'good'); return; }
      if (!more || i > some.length) return;
      page = page + MENU_PAGE >= who.length ? 0 : page + MENU_PAGE;
    }
  }
  // What is done with a farm thing placed in the world (beehive, feeder, pens, silo…), or null
  objectAction(o) {
    if (o.placed === 'hitching_post') return this.game.horselead?.postAction(o, () => this.game.placedAction(o)) || null;
    const d = this.world.delta(Math.floor(o.tile[0] / 16), Math.floor(o.tile[1] / 16), true), k = `${o.tile[0]},${o.tile[1]}`, inv = this.game.inv;
    const touched = () => this.world.chestTouched(...o.tile);
    switch (o.placed) {
      case 'colmena': {
        d.hive ||= {};
        d.hive[k] ??= this.today;
        if (this.today - d.hive[k] >= HONEY_EVERY && this.days.season !== 3) return { text: tr('ranch.honey'), run: () => { d.hive[k] = this.today; touched(); this.game.gather.spawnDrops(o, { drops: [['miel', 1, 2]] }); Audio.pickup(); } };
        return null;
      }
      case 'comedero': {
        d.feed ||= {};
        // (what is in the hand, if it is fodder; with something else in it, hay, fiber or wheat from the bag: never what is
        // also your food without having it in the hand)
        const held = inv.held?.id, food = FEED[held] ? held : FEED_BAG.find(id => inv.count(id) > 0), n = d.feed[k] || 0;
        if (!food) return { text: tr('ranch.feeder.empty_hand', { n }), run: () => Audio.error() };
        return { text: tr('ranch.feeder.fill', { item: itemNoun(food), n, more: FEED[food] * Math.min(FEED_MOST, inv.count(food)) }), run: () => {
          const some = Math.min(FEED_MOST, inv.count(food)), now = d.feed[k] || 0;
          if (some < 1) return;
          inv.remove(food, some);
          d.feed[k] = now + some * FEED[food]; (d.fodder ||= {})[k] = food;
          this.world.touch(Math.floor(o.tile[0] / CHUNK), Math.floor(o.tile[1] / CHUNK));
          Audio.place();
        } };
      }
      case 'gallinero': case 'establo': case 'conejera': case 'cuadra': {
        const list = this.livingIn(o.tile), pile = d.manure?.[k] || 0;
        if (pile >= 1 && this.emptyShovel()) return this.muckAction(o.tile);
        const says = `${ITEMS[o.placed].name}: ${list.length ? list.map(a => a.name).join(', ') : tr('ranch.house.empty')}`;
        return { text: pile >= PILE_MAX ? tr('farm.stable_dirty', { text: says }) : says, run: () => this.houseMenu(o) };
      }
      case 'caseta': case 'cojin': {   // (used with E; picked up with X)
        const list = this.livingIn(o.tile);
        return { text: `${ITEMS[o.placed].name}: ${list.length ? list[0].name : tr('ranch.house.empty')}`, run: () => this.houseMenu(o), alt: this.game.xTakes(o) ? { text: tr('act.pick_up', { item: itemNoun(o.placed) }), run: () => this.game.pickUp(o) } : null };   // (built: only in build mode, game.js xTakes)
      }
      case 'silo': {
        const cap = this.siloCap, hay = this.farm.hay, have = inv.count('heno');
        if (have && hay < cap) return { text: tr('ranch.silo.put', { n: String(Math.min(have, cap - hay)), hay: String(hay), cap: String(cap) }), run: () => { const n = Math.min(have, cap - hay); inv.remove('heno', n); this.farm.hay += n; Audio.place(); } };
        if (hay) return { text: tr('ranch.silo.take', { hay: String(hay), cap: String(cap) }), run: () => { const n = Math.min(hay, 20); const left = inv.add('heno', n); this.farm.hay -= n - left; Audio.pickup(); } };
        return { text: tr('ranch.silo.empty', { cap: String(cap) }), run: () => Audio.blip() };
      }
      case 'incubadora': {
        d.incub ||= {};
        const e = d.incub[k];
        if (e && !ITEMS[e.id]) return { text: tr('ranch.incub.unknown', { item: UNKNOWN_NAME.toLowerCase() }), run: () => Audio.error() };
        if (e) { const left = Math.max(0, HATCH - (this.today - e.day)); return { text: tr('ranch.incub.left', { item: itemNoun(e.id), n: left }), run: () => Audio.blip() }; }
        const egg = ['huevo', 'huevo_pato'].find(id => inv.count(id) > 0);
        if (!egg) return { text: tr('ranch.incub.bring'), run: () => Audio.error() };
        return { text: tr('ranch.incub.put', { item: itemNoun(egg) }), run: () => { inv.remove(egg, 1); d.incub[k] = { id: egg, day: this.today }; touched(); Audio.place(); } };
      }
      case 'compost_bin': return this.compostAction(o, d, k);
      case 'scarecrow': return this.scarecrowAction(o, d, k);
      case 'trough': return this.game.horsecare.troughAction(o);
      case 'wash_tub': return tubAction(this.game, o);
      case 'palomar': return this.dovecote();
    }
    return null;
  }
  // ---------- manure and compost (Plan R2 §3.8) ----------
  // The shovel in the hand, with nothing on it
  emptyShovel() { const def = ITEMS[this.game.inv.held?.id]; return def?.tool === 'pala' && !def.empty; }
  // The pile of an animal house: its place in the world, [x, y, yaw], from where the house is
  heapSpot(tile, d, k) {
    const at = HEAP_AT[parsePlaced(d?.placed?.[k] || '')[0]];
    if (!at) return null;
    const rot = parsePlaced(d.placed[k])[1], pos = d.pos?.[`placed:${k}`] || [tile[0] + 0.5, tile[1] + 0.5, ((rot || 0) % 4) * Math.PI / 2], [ux, uy] = sideOf(pos[2]), [vx, vy] = dirOf(pos[2]);
    return [pos[0] + ux * at[0] + vx * at[1], pos[1] + uy * at[0] + vy * at[1], pos[2]];
  }
  // The piles of a chunk, to draw (farm.js addContent)
  addHeaps(d, out) {
    for (const k in d?.manure) {
      const size = heapSize(d.manure[k]), at = size && this.heapSpot(k.split(',').map(Number), d, k);
      if (at) out.objects.push({ x: at[0], y: at[1], yaw: at[2], key: 'heap:' + k, heap: k, model: `manure_heap:${size}` });
    }
  }
  aimables(p, scene, box) {
    if (scene !== this.world) return null;
    const out = [], cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const d = this.world.delta(cx + i, cy + j);
      for (const k in d?.manure) {
        const size = heapSize(d.manure[k]), tile = size && k.split(',').map(Number), at = tile && this.heapSpot(tile, d, k);
        if (!at || Math.abs(dxOf(at[0], p.x)) > 4 || Math.abs(at[1] - p.y) > 4) continue;
        out.push({ kind: 'sys', heap: tile, exact: true, box: box(at[0], at[1], 0.45, 0.45, 0, 0.4), model: { name: `manure_heap:${size}`, x: at[0], y: at[1], yaw: at[2], lift: this.world.levelAt?.(at[0], at[1], true) || 0 }, act: () => this.muckAction(tile) });
      }
    }
    return out;
  }
  // What falls out of a house, a bin or a scarecrow that is taken down: [item, how many, what it says of itself], or null
  spillOf(o) {
    const d = this.world.delta(Math.floor(o.tile[0] / CHUNK), Math.floor(o.tile[1] / CHUNK)), k = `${o.tile[0]},${o.tile[1]}`, pile = Math.floor(d?.manure?.[k] || 0);
    if (o.placed === 'compost_bin' && d?.compost?.[k]) { const c = compostAt(d.compost[k], this.today); return c.ready ? ['abono', COMPOST.gives] : c.units ? ['fibra', c.units] : null; }
    if (o.placed === 'incubadora' && ITEMS[d?.incub?.[k]?.id]) return [d.incub[k].id, 1];   // (the egg in it: it starts again in another one)
    if (o.placed === 'scarecrow' && ITEMS[d?.garb?.[k]?.id]) { const { id, ...extra } = d.garb[k]; return [id, 1, extra]; }
    return HEAP_AT[o.placed] && pile >= 1 ? ['manure', pile] : null;
  }
  // All the manure waiting in the stables
  manureAll() {
    let n = 0;
    for (const [ck, d] of this.world.deltas) if (d.manure && !ck.startsWith('u:')) for (const k in d.manure) n += Math.floor(d.manure[k]) || 0;
    return n;
  }
  // Muck out: with the shovel in the hand (E or click), the whole pile at once
  muckAction(tile) {
    const d = this.world.delta(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK)), k = `${tile[0]},${tile[1]}`, n = Math.floor(d?.manure?.[k] || 0);
    if (n < 1) return null;
    if (!this.emptyShovel()) { const text = tr(ITEMS[this.game.inv.held?.id]?.tool === 'pala' ? 'farm.muck_out.full_shovel' : 'farm.muck_out.need_shovel', { n }); return { text, run: () => { this.game.gather.float(text, '#ffb0a0'); Audio.error(); } }; }
    return { text: tr('farm.muck_out', { n }), run: () => this.muckOut(tile) };
  }
  // (the shovel's gesture on the click, facing the pile; the pile taken when the blade gets there: gather.js strikeAt, plan U1)
  muckOut(tile) {
    const g = this.game, d = this.world.delta(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK)), k = `${tile[0]},${tile[1]}`;
    if (Math.floor(d?.manure?.[k] || 0) < 1 || !this.emptyShovel() || g.gather.cooldown > 0) return;
    const at = this.heapSpot(tile, d, k) || [tile[0] + 0.5, tile[1] + 0.5], slot = g.inv.selected;
    g.gather.cooldown = 0.5;
    g.gather.faceUse(at[0], at[1]);
    g.gather.strikeAt(g.inv.held.id, () => this.mucked(tile, at, slot));
  }
  // (what is left of the pile then: mucked out meanwhile by someone else, nothing)
  mucked(tile, at, slot) {
    const g = this.game, d = this.world.delta(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK)), k = `${tile[0]},${tile[1]}`, n = Math.floor(d?.manure?.[k] || 0);
    if (n < 1 || !this.emptyShovel() || !g.gather.spend('pala', slot)) return;
    const left = d.manure[k] - n;
    if (left > 0) d.manure[k] = left; else delete d.manure[k];
    const over = g.inv.add('manure', n);
    if (over) g.gather.throwOut('manure', over);
    this.world.touch(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK));
    g.gather.chips(at[0], at[1], 'dirt', 14);
    g.gather.float(tr('farm.muck_out.done', { n }), '#d8c3a0');
    Audio.dig();
    g.skills?.gain('granja', 1);
    g.onSave?.();
  }
  // The scarecrow (pests.js): a garment in the hand goes on it (what it had on comes back); with none, what it wears is taken
  // off. Dressed, it scares far more
  scarecrowAction(o, d, k) {
    const g = this.game, inv = g.inv, on = ITEMS[d.garb?.[k]?.id] ? d.garb[k] : null, pick = g.xTakes(o) ? { text: tr('farm.scarecrow.dismantle'), run: () => g.pickUp(o) } : null;
    const held = inv.held, dress = held && SHIRTS.has(ITEMS[held.id]?.wear) ? held : null;
    const changed = () => { this.world.touch(Math.floor(o.tile[0] / CHUNK), Math.floor(o.tile[1] / CHUNK)); Audio.swish(); g.onSave?.(); };
    const takeOff = () => {
      const was = d.garb?.[k];
      if (!ITEMS[was?.id]) return;
      delete d.garb[k];
      const { id, ...extra } = was;
      if (inv.add(id, 1, extra)) g.gather.throwOut(id, 1, extra);
    };
    if (dress) return { text: tr(on ? 'farm.scarecrow.swap' : 'farm.scarecrow.dress', { item: itemNoun(dress.id) }), alt: pick, run: () => {
      if (inv.held !== dress) return;
      const it = inv.take(inv.selected, 1);
      if (!it) return;
      takeOff();
      (d.garb ||= {})[k] = { id: it.id, ...extraOf(it) };
      g.gather.float(tr('farm.scarecrow.dressed', { r: PEST.b.R }), '#a8f0a0');
      changed();
    } };
    if (on) return { text: tr('farm.scarecrow.undress', { item: itemNoun(on.id) }), alt: pick, run: () => { takeOff(); changed(); } };
    return { text: tr('farm.scarecrow.bare'), alt: pick, run: () => { g.gather.float(tr('farm.scarecrow.bare'), '#ffe9a8'); Audio.blip(); } };
  }
  // The compost bin: what is in the hand goes in, if it rots; full, it takes its days; ready, the compost comes out
  compostAction(o, d, k) {
    const g = this.game, inv = g.inv, pick = g.xTakes(o) ? { text: tr('farm.compost.dismantle'), run: () => g.pickUp(o) } : null;
    const c = compostAt(d.compost?.[k], this.today), changed = () => { this.world.touch(Math.floor(o.tile[0] / CHUNK), Math.floor(o.tile[1] / CHUNK)); g.onSave?.(); };
    if (c.ready) return { text: tr('farm.compost.take', { n: COMPOST.gives }), alt: pick, run: () => {
      if (!compostAt(d.compost?.[k], this.today).ready) return;
      delete d.compost[k];
      const over = inv.add('abono', COMPOST.gives);
      if (over) g.gather.throwOut('abono', over);
      changed(); Audio.dump(); g.gather.chips(o.x, o.y, 'dirt', 10); g.skills?.gain('agricultura', 2);
    } };
    if (c.full) return { text: tr('farm.compost.ready_in', { d: Math.max(1, c.left) }), alt: pick, run: () => Audio.blip() };
    const id = inv.held?.id, each = organic(id);
    if (!each) return { text: tr('farm.compost.state', { n: c.units, max: COMPOST.need }), alt: pick, run: () => Audio.error() };
    return { text: tr('farm.compost.add', { item: itemNoun(id), n: c.units, max: COMPOST.need }), alt: pick, run: () => {
      const s = inv.held, now = compostAt(d.compost?.[k], this.today), some = s?.id === id ? Math.min(s.n, Math.ceil((COMPOST.need - now.units) / each)) : 0;
      if (some < 1 || now.full) return;
      inv.take(inv.selected, some);
      const units = Math.min(COMPOST.need, now.units + some * each);
      (d.compost ||= {})[k] = [units, this.today];
      changed(); Audio.swish(); g.gather.chips(o.x, o.y, 'leaf', 8);
      if (units >= COMPOST.need) g.gather.float(tr('farm.compost.started', { d: COMPOST.days }), '#a8f0a0');
    } };
  }
  // Those in heat look for another alike in heat nearby and go toward it; on meeting (or in the same house), a
  // young one is born, which goes to the house of one of the two if it fits
  mate(now) {
    const hot = this.animals.filter(a => a.heat > now && !this.young(a));
    for (const a of hot) {
      const b = hot.find(b => b !== a && b.type === a.type && b.heat > now && Math.hypot(b.x - a.x, b.y - a.y) < MATE_NEAR);
      if (!b) continue;
      if (Math.hypot(b.x - a.x, b.y - a.y) > 1 && !(a.inside && b.inside)) { a.go(b.x, b.y); b.go(a.x, a.y); continue; }
      const room = h => h && this.homes(a.def.home).some(x => x.tile[0] === h[0] && x.tile[1] === h[1] && x.free > 0);
      const baby = new Animal({ type: a.type, name: a.def.baby, named: false, home: room(a.home) ? a.home : room(b.home) ? b.home : null, owner: a.owner || b.owner, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, born: this.today, outDay: this.today, breed: pick([a.breed, b.breed].filter(Boolean)) });
      if (a.inside) baby.inside = true;
      this.animals.push(baby);
      for (const x of [a, b]) { delete x.heat; x.bredAt = now; }
      this.game.gather.chips(baby.x, baby.y, 'heart', 10);
      if (this.game.player) hud.toast(tr('ranch.born_name', { baby: an(a.def.baby) }), 'good');
      this.game.onSave?.();
    }
  }
  // What you hold that this animal loves (so it looks for a mate), or null
  loveFood(a) {
    const held = this.game.inv.held?.id, foods = LOVE_FOOD[a.type];
    if (!held || !foods || a.drove || this.young(a)) return null;
    return foods.includes(held) || (a.def.bird && PECKS.test(held)) ? held : null;
  }
  // Giving it: it goes into heat for a while (unless it already is or has just had a young one)
  court(a, food) {
    const g = this.game, now = Date.now();
    if (a.heat > now) { g.gather.float(tr('ranch.heat', { name: a.name }), '#ffb0c8'); return; }
    if (a.bredAt && now - a.bredAt < REST_MS) { g.gather.float(tr('ranch.rest', { name: a.name }), '#fff3c0'); return; }
    g.inv.remove(food, 1);
    a.heat = now + HEAT_MS;
    g.xp?.add(1 + Math.random() * 2);
    g.gather.chips(a.x, a.y, 'heart', 8);
    g.skills?.gain('granja', 1);
    Audio.blip();
    g.onSave?.();
  }
  // Talking to an animal: naming it, collecting its produce, petting it; for your own horse, its menu
  talk(a) {
    const def = a.def, mine = a.owner === me(), g = this.game;
    if (a.drove) return this.game.missions.animalAct(a);   // (a job's: missions.js)
    if (a.stray) return { text: tr(a.type === 'perro' ? 'ranch.act.adopt_dog' : 'ranch.act.adopt_cat'), run: () => this.adopt(a) };
    if (!a.named && (!a.owner || mine)) return { text: tr(a.def.baby ? 'ranch.act.name_baby' : 'ranch.act.name'), run: () => this.name(a) };
    const grass = GRAZERS.has(a.type) ? tr('ranch.act.grazed', { n: String(Math.min(this.needOf(a), this.grazedOn(a))), of: String(this.needOf(a)) }) : '';   // (what it has had today)
    if (def.ride) { const h = this.horseTalk(a); if (h) return h; }
    const LD = g.horselead, cut = LD?.cutAct(a) || null;   // (tied with the lasso's rope: untied here, lasso.js; with the knife in the hand, cut)
    if (a.ready) return { text: `${def.verb} (${a.name})`, run: () => this.collect(a), alt: cut };
    if (!def.ride && a.tie && LD && !LD.off && LD.mayHold(a)) return { text: tr('horse.menu.untie_name', { name: a.name }), run: () => LD.untie(a), alt: cut };
    const food = this.loveFood(a);
    if (food) return { text: tr('ranch.act.feed', { item: itemNoun(food), name: a.name }), run: () => this.court(a, food), alt: cut };
    const whose = a.owner && !mine ? tr('ranch.act.whose', { who: g.live.nameOf?.(a.owner) || tr('ranch.act.someone') }) : '';
    const sit = def.pet && mine ? { text: tr(a.sit ? 'ranch.act.up' : 'ranch.act.sit'), run: () => this.toggleSit(a) } : cut;   // (your own dog and cat)
    if (mine && g.huntcode?.canSearch(a)) return { text: tr('dog.search_opt', { name: a.name }), run: () => g.huntcode.startSearch(a), alt: sit };   // (a trail locked: «Search!», huntcode.js)
    if (a.petDay !== this.today) return { text: `${tr('ranch.act.pet', { name: a.name })}${whose}${grass ? ` (${grass})` : ''}`, run: () => this.pet(a), alt: sit };
    // (if they ate this morning and, the grazers, what they have had today, which is what counts for tomorrow)
    const fed = tr(a.fedDay === this.today ? 'ranch.act.fed' : 'ranch.act.hungry') + (grass ? ` · ${grass}` : '');
    const state = def.pet ? (a.sit ? tr('ranch.act.sitting') : '') : def.ride ? ` (${grass})` : ` (${a.young ? tr('ranch.act.young') : ''}${fed}${a.expecting !== undefined && a.expecting !== null ? tr('ranch.act.expecting') : ''})`;
    return { text: `${a.name} ${hearts(a.love)}${state}`, run: () => this.pet(a), alt: sit };
  }
  // Sit and stay there, or get up (and the dog, follow you again), as in Minecraft
  toggleSit(a) {
    a.sit = !a.sit;
    if (a.sit) { a.fetch = null; a.vx = a.vy = 0; a.tx = a.x; a.ty = a.y; }
    this.game.gather.float(tr(a.sit ? 'ranch.sits' : a.type === 'perro' ? 'ranch.follows' : 'ranch.gets_up', { name: a.name }), '#fff3c0');
    if (a.type === 'perro') Audio.bark(); else Audio.meow();
    this.game.onSave?.();
  }
  // Right click: your dog or your cat under the mouse (if not, the nearest, a couple of steps away) sits or gets up
  sitAt(tile) {
    const p = this.game.player;
    if (!p || this.game.scene !== this.world) return false;
    const pets = this.animals.filter(a => a.def.pet && a.owner === me() && !a.stray && Math.hypot(a.x - p.x, a.y - p.y) < 10), dist = (a, x, y) => Math.hypot(a.x - x, a.y - y);
    const at = tile && pets.filter(a => dist(a, tile[0] + 0.5, tile[1] + 0.5) < 1.2).sort((a, b) => dist(a, tile[0] + 0.5, tile[1] + 0.5) - dist(b, tile[0] + 0.5, tile[1] + 0.5))[0];
    const a = at || pets.filter(a => dist(a, p.x, p.y) < 2.5).sort((a, b) => dist(a, p.x, p.y) - dist(b, p.x, p.y))[0];
    if (!a) return false;
    this.toggleSit(a);
    return true;
  }
  pet(a) {
    if (a.def.ride && this.game.horse && !this.game.horse.off) { this.game.horse.care(a, 'pat'); return; }   // (the horse's bond: horse.js)
    this.petAsBefore(a);
  }
  petAsBefore(a) {
    if (a.petDay !== this.today) { a.petDay = this.today; a.love = Math.min(10, a.love + 1); this.game.skills?.gain('granja', 1); this.game.nature?.petted(a.type); }   // (the nature book: petted on 5 days, Known)
    this.game.gather.chips(a.x, a.y, 'heart', 6);
    a.wait = 1.5;
    if (a.type === 'perro') Audio.bark(); else if (a.type === 'gato') Audio.meow(); else if (a.type === 'caballo') Audio.neigh(); else Audio.blip();
  }
  async name(a) {
    const g = this.game;
    g.busy = true;
    const n = await hud.askText(a.def.name, a.stray ? tr('ranch.name.friend') : tr('ranch.name.ask', { what: `${a.young ? ` ${an(a.def.baby)}` : ''}${a.breed && has(`ranch.breed.${a.breed}`) ? ` (${tr(`ranch.breed.${a.breed}`)})` : a.breed === 'gallo' ? ` (${tr('ranch.rooster').toLowerCase()})` : ''}` }), this.freeName(a.type));
    g.busy = false;
    a.name = (n || '').trim().slice(0, 18) || this.freeName(a.type);
    a.named = true;
    Audio.unlock();
    hud.toast(tr('ranch.named', { name: a.name }), 'good');
  }
  // Adopting a stray dog or cat: it is yours, it sleeps in your kennel or on your cushion (if you have one)
  async adopt(a) {
    const kind = a.def.home, home = this.homes(kind).find(h => h.free > 0);
    a.stray = false; a.owner = me(); a.home = home?.tile || null;
    await this.name(a);
    this.game.stats?.add('mascotas', 1);
    hud.toast(tr(home ? 'ranch.lives' : kind === 'caseta' ? 'ranch.yours_dog' : 'ranch.yours_cat', { name: a.name }), 'good');
  }
  collect(a) {
    const def = a.def, g = this.game, drops = [[def.product, 1, 1]];
    a.ready = false;
    if (a.love >= 5 && Math.random() < 0.5) drops[0] = [def.product, 2, 2];   // the happy ones give more
    if (def.special && a.love >= 8 && Math.random() < (a.breed === 'dorada' ? 0.3 : 0.12)) { drops.push([def.special, 1, 1]); g.gather.float(`¡${ITEMS[def.special].name}!`, '#ffd77a'); }
    if (def.also && Math.random() < def.also[1]) drops.push([def.also[0], 1, 1]);
    g.gather.spawnDrops(a, { drops });
    Audio.pickup();
    g.skills?.gain('granja', 2);
    g.stats?.add('productos', 1);
    g.nature?.harvested(a.type);   // (its product collected: Known in the nature book)
  }

  // ---------- el caballo ----------
  // E on a horse (Plan F): yours or your partner's opens its menu (X: its saddlebags); anyone else's, only a pat. null:
  // ?vinculo=0 and not yours (as before: the farm animals' prompt)
  horseTalk(a) {
    const H = this.game.horse, g = this.game;
    if (H?.ours(a)) {
      const bits = [a.young && tr('horse.foal'), GRAZERS.has(a.type) && tr('horse.grazed', { g: Math.min(this.needOf(a), this.grazedOn(a)), max: this.needOf(a) }), a.tie && !this.game.horselead?.off && tr('horse.tied_short')].filter(Boolean).join(' · ');
      const alt = g.horselead?.cutAct(a) || (a.bags ? { text: tr('horse.alt_bags'), run: () => g.saddlebags?.open(a) } : null);   // (the knife in the hand: its rope cut, horselead.js)
      return { text: `${tr('horse.prompt', { name: a.name, hearts: horseHearts(a.love) })}${bits ? ` (${bits})` : ''}`, run: () => this.horseMenu(a), alt, rideRun: this.young(a) ? null : () => this.mount(a), rideText: tr('horse.ride') };
    }
    if (!H || H.off) return null;
    return { text: tr('horse.prompt_other', { name: a.name, who: g.live.nameOf?.(a.owner) || tr('horse.someone') }), run: () => H.care(a, 'pat') };
  }
  // The whistle in hand: if you have no horse yet, you choose one; if it is near, you mount; if not, it comes; mounted,
  // you get off
  whistle(p) {
    const horse = this.myHorse(), own = this.animals.some(a => a.def.ride && a.owner === me() && !this.young(a));
    if (p.mount) return { tile: null, ok: true, label: tr('horse.item.get_off'), use: () => this.dismount() };
    // (a whistle of your own and no horse of your own yet: it is yours now, even if your partner has one)
    if (!horse || !own) return { tile: null, ok: true, label: tr('horse.item.blow'), use: () => this.newHorse() };
    if (distOf(horse.x, horse.y, p.x, p.y) < 2.6 && !horse.rider) return { tile: null, ok: true, label: tr('horse.item.mount', { name: horse.name }), use: () => this.mount(horse) };
    return { tile: null, ok: true, label: tr('horse.item.call', { name: horse.name }), use: () => this.callHorse(horse) };
  }
  // The horse the whistle is for: the last ridden, else your own, else your partner's (never a foal: horse.js pick)
  myHorse() { return this.game.horse?.pick() || null; }
  // Dani's whistle, blown for the first time: an Español, as always
  async newHorse() {
    const c = await this.horseAsk(tr('horse.new.title'), tr('horse.new.coat_q'));
    if (c) this.bringHorse('espanol', c.coat, c.name);
  }
  // One of Rosa's (shop.js): its coat, its name, and then it is paid for. With it comes the whistle, if you have none
  async buyHorse(race, price) {
    const g = this.game, title = tr('horse.race.' + race);
    const c = await this.horseAsk(title, tr('horse.buy.coat_q', { race: title, price }), true);
    if (!c) return false;
    if (g.money < price) { g.gather.float(tr('horse.buy.poor', { n: price }), '#ffb0a0'); Audio.error(); return false; }
    g.addMoney(-price);
    this.bringHorse(race, c.coat, c.name);
    if (!g.inv.count('caballo')) { const left = g.inv.add('caballo', 1); if (left) g.gather.throwOut('caballo', left); }
    g.onSave?.();
    return true;
  }
  // Its coat and its name: { coat, name }, or null (only with a way out: may)
  async horseAsk(title, text, may = false) {
    const g = this.game, B = ANIMALS.caballo.breeds, coat = b => { const s = tr('horse.coat.' + b); return s[0].toUpperCase() + s.slice(1); };
    g.busy = true;
    try {
      const i = await hud.ask(title, text, [...B.map(coat), ...(may ? [tr('horse.buy.no')] : [])]);
      if (may && !B[i]) return null;
      const name = (await hud.askText(title, tr('horse.new.name_q'), this.freeName('caballo')) || '').trim().slice(0, 18) || this.freeName('caballo');
      return { coat: B[i] || B[0], name };
    } finally { g.busy = false; }
  }
  bringHorse(race, coat, name) {
    const p = this.game.player, home = this.homes('cuadra').find(h => h.free > 0), at = this.besides(p);
    const a = new Animal({ type: 'caballo', name, owner: me(), breed: coat, home: home?.tile || null, x: at[0], y: at[1], born: this.today - 7, at, ...(racesOff() ? null : freshOf(race)) });
    this.animals.push(a);
    this.game.gossip?.news('new_horse', '*', name);   // (the village sees it: gossip.js)
    Audio.neigh();
    hud.toast(tr(home ? 'horse.new.home' : 'horse.new.no_home', { name }), 'good');
    return a;
  }
  // A free place for it beside the player: on their right as always, or round them (a wall, a stall, the water)
  besides(p) {
    const w = this.world, q = { x: 0, y: 0 };
    for (const r of [1.27, 2, 3]) for (let i = 0; i < 12; i++) {
      const ang = 0.32 + (i + 1 >> 1) * (i & 1 ? 1 : -1) * Math.PI / 6, x = p.x + Math.cos(ang) * r, y = p.y + Math.sin(ang) * r;
      if (w.blocked(x, y) || (w.waterDepth?.(x, y) || 0) > 0.3) continue;
      q.x = x; q.y = y;
      collide(q, w.collidersNear(x, y), 0.4);
      if (Math.abs(q.x - x) + Math.abs(q.y - y) < 0.02) return [+x.toFixed(2), +y.toFixed(2)];
    }
    return [+(p.x + 1.2).toFixed(2), +(p.y + 0.4).toFixed(2)];
  }
  mount(a) {
    const g = this.game, p = g.player, H = g.horse;
    if (g.carry?.refuse('mount')) return;   // (pushing the wheelbarrow, no; with a big thing in the arms, yes: it rides behind the saddle, carry.js)
    if (a.rider && a.rider !== me()) { g.gather.float(tr('horse.whistle.ridden', { who: g.live.nameOf?.(a.rider) || tr('horse.someone'), name: a.name }), '#fff3c0'); Audio.error(); return; }
    const LD = g.horselead, by = LD?.heldBy(a);
    if (by && by !== me()) { g.gather.float(tr('horse.lead.other', { who: g.live.nameOf?.(by) || tr('horse.someone'), name: a.name }), '#fff3c0'); Audio.error(); return; }
    // (one writer for the saddlebags, the rider too: not while someone else has them open, Plan F §1.8)
    const holder = g.saddlebags?.holder?.(a);
    if (holder && holder !== me()) { g.gather.float(tr('horse.bags.busy', { who: g.live.nameOf?.(holder) || tr('horse.someone') }), '#fff3c0'); Audio.error(); return; }
    if (p.pose) g.rest?.stand();   // (sitting where it threw you)
    if (LD?.mine && LD.mine !== a) LD.letGo();
    if (a.tie && !LD?.off) g.gather.float(tr('horse.untied', { name: a.name }), '#fff3c0');
    LD?.freed(a);
    a.rider = me(); a.calling = false;
    delete a.stay; delete a.callBy; delete a.callAt; delete a.halt; a.bolt = null;   // (riding it ends Stay and a call)
    Object.assign(p, { mount: true, horseId: a.id, horseCoat: a.breed, horseBags: !!a.bags, horseFill: 0, horseDirt: +a.dirt || 0, horseAct: null, horseWinded: false, x: a.x, y: a.y });
    g.carry?.syncArms();   // (the hands on the reins: the tool works)
    g.gather.cooldown = 0.4;
    H?.update?.(0);   // (the horse under you now: its stamina, dirt and bags, before the first step)
    Audio.neigh();
  }
  // stay: it stays where it is (getting down from a cart's bench: in its shafts, cart.js)
  dismount({ stay = false } = {}) {
    const g = this.game, p = g.player, a = this.animals.find(x => x.id === p.horseId);   // (no horse of that id: never another one)
    // (with a big thing behind the saddle, not into deep water: it comes back to the arms, and nobody swims with it)
    if (g.carry?.held && g.scene === this.world && this.world.waterDepth(p.x, p.y) >= SWIM_IN) { g.carry.say(tr('carry.no_dismount_water', { item: noun('item', g.carry.held) })); Audio.error(); return; }
    g.horse?.onDismount?.(a);   // (its dirt, written now)
    p.mount = false;
    p.riseUntil = performance.now() + 450;   // (down from the saddle: a moment, as three/actors.js draws it)
    p.horseAct = null; p.horseWinded = false;
    dropSprint();   // (never off a gallop straight into a sprint on foot)
    g.carry?.syncArms();
    this.game.gather.cooldown = 0.4;
    Audio.door();
    this.leave(a, stay);
  }
  // Dying in the saddle (combat.die, before going home): the horse stays where you fell. (Without it, it kept you as its
  // rider for good: seen by nobody, and its saddlebags with it)
  onDeath() {
    const g = this.game, p = g.player;
    if (!p?.mount) return;
    const a = this.animals.find(x => x.id === p.horseId);
    g.horse?.onDismount?.(a);
    p.mount = false;
    p.horseAct = null; p.horseWinded = false;
    g.carry?.syncArms();
    this.leave(a);
  }
  // The horse under this player is left: nobody's to ride now, beside the player (or at the mouth of the cave they are in)
  leave(a, stay = false) {
    const g = this.game, p = g.player;
    if (!a) return;
    g.saddlebags?.release?.(a);   // (the saddlebags' lock goes with the saddle)
    if (a.rider && a.rider !== me()) return;   // (someone else rides it now: nothing is written)
    a.rider = null;
    if (stay) { a.x = a.tx = p.x; a.y = a.ty = p.y; a.vx = a.vy = 0; a.at = [+p.x.toFixed(2), +p.y.toFixed(2)]; a.wait = 4; return; }
    if (g.scene !== this.world) {
      const e = g.scene?.exitTo;
      if (e) { const x = e.x + (this.world.blocked(e.x + 1.2, e.y) ? 0 : 1.2); a.x = a.tx = x; a.y = a.ty = e.y; }
      a.at = [+a.x.toFixed(2), +a.y.toFixed(2)]; a.wait = 4;
      return;
    }
    // (to one side, the one that is not deep water; if both are, in a river, where it was, and it goes by itself to the
    // nearest dry ground: it gets out from there, see deep, and then grazes there and not in the water)
    const w = this.world, sides = [1, -1].map(s => [p.x + p.face.y * 0.9 * s, p.y - p.face.x * 0.9 * s]), side = sides.find(([x, y]) => !w.blocked(x, y));
    a.x = a.tx = side ? side[0] : p.x; a.y = a.ty = side ? side[1] : p.y;
    const dry = side ? null : this.dryNear(p.x, p.y);
    a.at = (dry || [a.x, a.y]).map(v => +v.toFixed(2));
    a.wait = dry ? 0 : 4;
    if (dry) a.go(dry[0], dry[1]);
  }
  // The dry ground (where the animals walk) nearest (x, y), 12 m at most
  dryNear(x, y) {
    for (let r = 1; r <= 12; r++) for (let i = 0; i < 16; i++) { const ax = x + Math.cos(i * 0.3927) * r, ay = y + Math.sin(i * 0.3927) * r; if (!this.world.blocked(ax, ay)) return [ax, ay]; }
    return null;
  }
  // Call it with the held whistle: as N (horse.js whistle) but from any distance, as it always did; ?vinculo=0, as before
  callHorse(a) {
    const H = this.game.horse;
    if (H && !H.off) { H.whistle(a, true); return; }
    const LD = this.game.horselead;
    if (LD && !LD.off && (a.tie || LD.heldBy(a))) { this.game.gather.float(a.tie ? tr('horse.tied', { name: a.name }) : tr('horse.lead.other', { who: LD.nameOf(a.lead), name: a.name }), '#fff3c0'); Audio.whistle(); return; }
    const p = this.game.player, spot = H && p && distOf(a.x, a.y, p.x, p.y) > 30 ? H.jumpSpot(p) : null;   // (far: it comes in from out of sight)
    a.call = (a.call || 0) + 1;
    a.callBy = me();
    if (spot) a.callAt = spot; else delete a.callAt;
    if (!this.game.live.guest) this.called(a);
    this.game.gather.float(tr('horse.whistle.come', { name: a.name }), '#fff3c0');
    Audio.whistle();
  }
  // The horse's menu (Plan F §4.3): what you have and what it knows. Yours or your partner's (horseTalk)
  async horseMenu(a) {
    const g = this.game, inv = g.inv, H = g.horse, opts = [], off = !H || H.off, L = levelOf(a.love);
    const treat = TREATS.find(id => inv.count(id) && (!off || id === 'zanahoria'));
    if (!this.young(a)) opts.push([tr('horse.ride'), () => this.mount(a)]);
    // (the reins and the knot: horselead.js)
    const LD = g.horselead, knot = LD && !LD.off && !a.tie ? LD.knotNear(a.x, a.y, TIE.MENU, true) : null;
    if (LD?.canLead(a)) opts.push(LD.mine === a ? [tr('horse.menu.letgo', { name: a.name }), () => LD.letGo()] : [tr('horse.menu.lead'), () => LD.take(a)]);
    if (knot) opts.push([tr('horse.menu.tie', { name: a.name }), () => LD.tie(a, knot)]);
    if (a.tie && !LD?.off) opts.push([tr('horse.menu.untie'), () => LD.untie(a)]);
    if (inv.count('cepillo') && (!off || a.brushDay !== this.today)) opts.push([tr('horse.brush'), () => H.care(a, 'brush')]);
    if (treat && (!off || a.carrotDay !== this.today)) opts.push([tr('horse.feed', { item: itemNoun(treat) }), () => H.care(a, 'feed', treat)]);
    if (!off) opts.push([tr('horse.pat'), () => H.care(a, 'pat')]);
    if (!off && (a.tie || a.lead) && !LD?.off) { /* tied or led: it stays as it is */ }
    else if (!off && a.stay) opts.push([tr('horse.graze'), () => H.trick('graze', a)]);
    else if (!off && L >= 2) opts.push([tr('horse.stay'), () => H.trick('stay', a)]);
    if (!off && g.horseacts?.canBow(a)) opts.push([tr('horse.bow'), () => g.horseacts.bow(a)]);   // (level 4: horseacts.js)
    // (putting them on and taking them off: saddlebags.js when it has them, the one place that knows the lock)
    if (inv.count('alforjas') && !a.bags) opts.push([tr('horse.bags.on'), () => { if (g.saddlebags?.putOn) g.saddlebags.putOn(a); else { inv.remove('alforjas', 1); a.bags = padBags([]); Audio.place(); } g.onSave?.(); }]);
    if (a.bags) opts.push([tr('horse.bags.open'), () => g.saddlebags?.open(a)]);
    if (a.bags) opts.push([tr('horse.bags.off'), () => { if (g.saddlebags?.takeOff) g.saddlebags.takeOff(a); else this.bagsOff(a); g.onSave?.(); }]);
    const C = g.horsecare;
    if (C?.canDrink(a)) opts.push([tr('horse.menu.drink'), () => C.letDrink(a)]);
    if (inv.count('herraduras') && (C ? C.wantsShoes(a) : !a.shod)) opts.push([tr('horse.shoes'), () => { inv.remove('herraduras', 1); if (C) C.shoe(a); else a.shod = true; Audio.clink(); g.gather.float(tr('horse.shoes_on'), '#a8f07a'); }]);
    opts.push([tr('horse.nothing'), () => { if (off) this.petAsBefore(a); }]);
    g.busy = true;
    H?.halt(a, 25);   // (it stands still while you choose)
    const pct = a.love >= 10 ? 100 : Math.max(0, Math.min(99, Math.floor(+a.bx || 0)));
    const head = tr('horse.menu.head', { name: a.name, coat: tr('horse.coat.' + (ANIMALS.caballo.breeds.includes(a.breed) ? a.breed : 'castano')), n: L, level: tr('horse.level.' + L), hearts: horseHearts(a.love), pct, g: Math.min(this.needOf(a), this.grazedOn(a)), max: this.needOf(a) });
    const tail = [tr(a.shod ? 'horse.menu.shod' : 'horse.menu.unshod'), tr(a.bags ? 'horse.menu.bags' : 'horse.menu.no_bags')].join(' · ');
    horseCard.show(g, a);   // (what it needs, beside the menu: ui/horsecard.js)
    let i;
    try { i = await hud.ask(a.name, `${head} · ${tail}. ${tr('horse.menu.q')}`, opts.map(o => o[0])); } finally { horseCard.hide(); }
    g.busy = false;
    delete a.halt;
    opts[i]?.[1]();
  }
  // Take the saddlebags off (when saddlebags.js has no takeOff): only empty, and only when nobody else has them open; the item comes back
  bagsOff(a) {
    const g = this.game, holder = g.saddlebags?.holder?.(a);
    if (holder && holder !== me()) { g.gather.float(tr('horse.bags.busy', { who: g.live.nameOf?.(holder) || tr('horse.someone') }), '#fff3c0'); Audio.error(); return; }
    if (!Array.isArray(a.bags) || a.bags.some(Boolean)) { g.gather.float(tr('horse.bags.not_empty'), '#ffb0a0'); Audio.error(); return; }
    delete a.bags;
    const left = g.inv.add('alforjas', 1);
    if (left) g.gather.throwOut('alforjas', left);
    Audio.pickup();
    g.onSave?.();
  }
  bond(a, text) {
    a.love = Math.min(10, a.love + 1);
    this.game.gather.chips(a.x, a.y, 'heart', 8);
    this.game.gather.float(text, '#ff9ac8');
    this.game.skills?.gain('granja', 1);
    Audio.neigh();
  }
  bagsChanged(a) { a.bags.forEach((s, i) => { a.bags[i] = s || null; }); }   // (in place: the window keeps reading it; the others get it when comparing the list)

  // ---------- the ball ----------
  target(p, held, def) {
    if (def?.tool === 'pala' && !def.empty && this.game.scene === this.world && this.game.mouse) {   // (the pile or its house aimed at with the shovel: the click mucks out, as E)
      const aim = this.game.aimed(), tile = aim?.heap || (aim?.kind === 'placed' && HEAP_AT[aim.o.placed] ? aim.o.tile : null), act = tile && this.muckAction(tile);
      if (act) return { tile: null, ok: true, label: act.text, use: act.run };
    }
    if (held?.id !== 'pelota' || this.game.scene !== this.world) return null;
    const dog = this.mine('perro').find(a => Math.hypot(a.x - p.x, a.y - p.y) < 10);
    if (!dog) return { tile: null, ok: false, label: tr('ranch.ball.near') };
    return { tile: null, ok: true, label: tr('ranch.ball.throw', { name: dog.name }), use: () => this.throwBall() };
  }
  throwBall() {
    const g = this.game, p = g.player;
    if (!g.inv.count('pelota')) return;
    g.inv.remove('pelota', 1);
    g.gather.cooldown = 0.5; g.gather.swing = 0.3; g.gather.swingItem = null;
    const d = 3.5 + Math.random() * 2.5;
    g.gather.addDrop({ id: 'pelota', x: p.x + p.face.x * d, y: p.y + p.face.y * d, z: 16, vz: 55, t: 0, scene: this.world });
    Audio.swish();
  }

  // ---------- the dovecote ----------
  dovecote() {
    const g = this.game, mail = this.farm.mail.filter(mineNow), held = g.inv.held;
    if (mail.length) return { text: tr('ranch.dove.take', { n: mail.length }), run: () => this.takeMail() };
    if (!held) return { text: tr('ranch.dove.idle'), run: () => Audio.blip() };
    return { text: tr('ranch.dove.send', { what: (held.n > 1 ? held.n + ' × ' : '') + ITEMS[held.id].name.toLowerCase() }), run: () => this.send() };
  }
  async send() {
    const g = this.game, held = g.inv.held, list = (Profile.players?.() || []).filter(x => x.id !== me());
    if (!held) return;
    if (!list.length) { hud.toast(tr('ranch.dove.nobody'), 'warn'); return; }
    g.busy = true;
    const i = await hud.ask(tr('ranch.dove.title'), tr('ranch.dove.who', { what: (held.n > 1 ? held.n + ' × ' : '') + ITEMS[held.id].name.toLowerCase() }), [...list.map(x => x.name), tr('ranch.dove.no_one')]);
    g.busy = false;
    const to = list[i];
    if (!to || g.inv.held !== held) return;
    const { id, n, ...extra } = held;
    g.inv.take(g.inv.selected, n, true);
    // (mid: the sending's id, to share it out playing together: see farmItems)
    this.farm.mail = [...this.farm.mail, { mid: `${me()}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, to: to.id, from: g.player.name, id, n, extra: Object.keys(extra).length ? extra : undefined, day: this.today }];
    g.gather.chips(g.player.x, g.player.y, 'feather', 10);
    Audio.swish();
    hud.toast(tr('ranch.dove.gone', { name: to.name }), 'good');
  }
  takeMail() {
    const g = this.game, mine = this.farm.mail.filter(mineNow);
    this.farm.mail = this.farm.mail.filter(m => !mineNow(m));   // (what is from a newer version stays in the dovecote)
    for (const m of mine) { const left = g.inv.add(m.id, m.n, m.extra); if (left) g.gather.throwOut(m.id, left, m.extra); }
    Audio.unlock();
    hud.toast(mine.map(m => `${m.from}: ${m.n > 1 ? m.n + ' × ' : ''}${ITEMS[m.id].name.toLowerCase()}`).join(' · '), 'good');
    this.mailSeen = 0;
  }
  // If something has arrived for you, you are told (once per new sending)
  notifyMail() {
    const n = this.farm.mail.filter(mineNow).length;
    if (n > (this.mailSeen || 0) && this.game.player) hud.toast(tr('ranch.dove.arrived', { n }), 'good');
    this.mailSeen = n;
  }

  // ---------- the journal ----------
  journal() {
    const list = this.animals.filter(a => !a.stray), icon = a => (a.def.w ? animalSprite(a.type, 0).toDataURL() : null);
    const rows = list.map(a => {
      // ("Hen, white · a chick 2 days old · yours · has grazed 3/5 · expecting": its kind and breed, and what there is to say)
      const breed = a.breed && a.breed !== 'gallo' && has(`ranch.breed.${a.breed}`) ? tr(`ranch.breed.${a.breed}`) : '', kind = a.def.ride && !racesOff() ? tr('horse.race.' + raceOf(a)) : kindName(a);
      const said = [breed ? tr('ranch.kind_breed', { kind, breed }) : kind];
      if (this.young(a)) said.push(tr('ranch.young', { baby: a.def.baby && has(`ranch.baby.${a.type}`) ? tr(`ranch.baby.${a.type}`) : tr('ranch.baby'), n: this.today - a.born }));
      if (a.owner) said.push(a.owner === me() ? tr('ranch.yours') : tr('ranch.owner', { name: this.game.live.nameOf?.(a.owner) || tr('ranch.somebody') }));
      if (GRAZERS.has(a.type)) said.push(tr('ranch.grazed', { n: Math.min(this.needOf(a), this.grazedOn(a)), need: this.needOf(a) }));
      if (a.expecting !== undefined && a.expecting !== null) said.push(tr('ranch.expecting'));
      const img = icon(a);
      // (a horse: its bond level and a thin line of the progress to the next heart, under the hearts; Plan F §4.3, the look
      // is index.html .j-hlv / .j-bx)
      const bond = a.def.ride && this.game.horse && !this.game.horse.off ? `<small class="j-hlv">${tr('journal.horse.level', { n: levelOf(a.love) })}</small><i class="j-bx" style="--p:${a.love >= 10 ? 100 : Math.max(0, Math.min(99, Math.floor(+a.bx || 0)))}%"></i>` : '';
      const bars = a.def.ride && !racesOff() ? statBars(statsOf(a), 'small') : '';   // (and its four, in small: Plan R4 §4.2)
      return `<div class="j-fish"><span class="j-cell done">${img ? `<img alt="" src="${img}">` : `<img alt="" data-icon="${a.def.home}">`}</span><span><b>${esc(a.name)}</b><small>${said.map(esc).join(' · ')}</small>${bars}</span><span class="lvl">${hearts(a.love)}${bond}</span></div>`;
    }).join('');
    const mail = this.farm.mail.filter(m => m.to === me()).length;
    const head = [this.siloCap ? tr('ranch.hay', { n: this.farm.hay, cap: this.siloCap }) : tr('ranch.hay_no_silo', { n: this.farm.hay })];
    if (mail) head.push(tr('ranch.mail', { n: mail }));
    const manure = this.manureAll();
    if (manure) head.push(tr('ranch.manure', { n: manure }));
    return `<h3>${tr('ranch.title')}</h3><p class="j-note">${head.join(' · ')}. ${tr('ranch.help', { n: GRAZE_NEED })} ${tr('ranch.manure_help')}</p>` + (rows || `<p class="j-note">${tr('ranch.none')}</p>`);
  }
}

// An animal's kind as its row says it (a rooster is a hen of that breed)
const kindName = a => (a.breed === 'gallo' ? tr('ranch.rooster') : has(`nature.name.${a.type}`) ? tr(`nature.name.${a.type}`) : a.def.name);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// The id of a dovecote sending to share it out: its own (mid) or, in those from before they carried one, what it is and
// how many alike go before it (so it is the same in every game)
function mailKey(m, seen) {
  if (typeof m?.mid === 'string') return `mail:${m.mid}`;
  const c = JSON.stringify(m), n = seen.get(c) || 0;
  seen.set(c, n + 1);
  return `mail:${c}#${n}`;
}

// "a lamb", "a young one"…
function an(word) { return tr('ranch.a_baby', { baby: word }); }
