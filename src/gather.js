// Gathering: choosing what is in front of the player, hitting it with the tool,
// dropping what it gives and picking it up. Also the effects: splinters, floating texts and the tool's blow.
import { CAM, aimCenter, closeView } from './camera.js';
import { digTreasure } from './treasure.js';
import { ITEMS, HARVEST, GRASS_DROPS, TOOL_COST, CROPS, hitsFor, hungerOf, thirstOf, pctOf, itemNoun } from './items.js';
import { seedOf } from './cropdata.js';
import { foodDef } from './catch.js';
import { itemIconUrl } from './art/items.js';
import { HUNGER_MAX, HP_MAX } from './combat.js';
import { THIRST_MAX } from './needs.js';
import { PIECES, layerOf } from './pieces.js';
import { watchtower } from './world/tower.js';
import { RECIPES } from './recipes.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { RUG_SIZES, TABLE_SIZES } from './art/stations.js';
import { XP_ORE, roll } from './xp.js';
import { dxOf, WATER_Y } from './world/planet.js';
import { B } from './world/biomes.js';
import { CHUNK } from './world/gen.js';
import { inBounds, pondDist } from './world/village.js';
import { reportFault } from './faults.js';
const VERB = { Talar: 'fell', Cortar: 'cut', Segar: 'mow', Coger: 'pick', Picar: 'mine', Sacar: 'stump' };   // (items.js HARVEST's verb → its text, gather.verb.*)
import { t as tr } from './i18n.js';   // (as tr: t is the target in many places here)
import { BULKY_PARTS, weightOf } from './carry-items.js';   // (the big things carried in the arms: never a drop, their parts)
import { gestureOf, gestureDur, HIT_K, GESTURE_DUR } from './gestures.js';
import { dropsFromSave, dated } from './groundsave.js';
import { DROP_PHYS_ON, adopt, step as dropStep, wake as dropWake, launch, groundAt, beginDrops, shove, driven, carHit, disturb, sendMoves } from './dropphysics.js';
import { knifeOf } from './knives.js';
import { herbalOf } from './nutrition.js';
import { apagada } from './opciones.js';
import { blowsFor } from './felling.js';
import { stumpKey } from './world/scenes.js';
import { LAMP, lampPut } from './lampoil.js';
import { isHandLight } from './handlamp.js';
import { TWO_HANDS } from './bodyzones.js';
import { uses as wearUses, harvestMat } from './toolwear.js';
import { slowOf, slips, poorYield, wearStage } from './worntool.js';   // (a worn tool: slower, a blow that glances off, less yield)
import { waterY } from './world/rivers.js';

// What each effect says when taken (food or potion)
const BUFF_KINDS = new Set(['rapido', 'incansable', 'fuerza', 'resistencia', 'regeneracion']);   // (their names: buff.name.<kind> in src/lang)

// What is placed freely (wherever one aims, at any turn): furniture, stations, what goes flat and the
// rugs. The pictures and the hearth, against a wall, still go by tiles
export const freePlace = id => !!id && !PIECES[id] && ['furniture', 'station', 'flat', 'rug'].includes(ITEMS[id]?.place);   // (the pieces, like the hearth and the fence, go by tiles)
// The sizes chosen with V (indices of TABLE_SIZES: turning it is already done by R). The rugs already come in their
// size from the loom: rugK, its index in RUG_SIZES
const sizesOf = id => (id === 'mesa_grande' ? [0, 2, 3, 5] : null);
const rugK = id => Math.max(0, RUG_SIZES.findIndex(([w, h]) => w === ITEMS[id].size?.[0] && h === ITEMS[id].size?.[1]));

const REACH = 1.7;          // reach in tiles
const HAND_SIDE = { hacha: 0.3, pico: 0.2, azada: 0.18, pala: 0.15 };   // m: where each long tool goes down, right of the body's middle (faceUse)
const CLAY_ON = !apagada('panaderia'), CLAY_R = 3, CLAYEY = new Set([B.MEADOW, B.FOREST, B.PINES, B.SWAMP, B.LAKE]);   // (clay: where the soil has it, and how near the water, in tiles)
const WORMY = new Set([B.MEADOW, B.FOREST, B.PINES, B.SWAMP]), WORM_P = 0.2;   // (the soils with worms, and how often one is found)
// The swamp's grass, mown: wild water mint now and then (remedios, nutrition.js herbal)
const SWAMP_GRASS = [...GRASS_DROPS, ['mint', 1, 2, 0.15]];
const COOLDOWN = 0.32;      // seconds between blows
const HAND_H = 1, TOSS_V = 1.7, TOSS_MOST = 4;   // (soltarfisica, toss) m over the feet a thing leaves the hand; m/s it goes; drops at most
const HURL_H = 1.45, HURL_V = 17, HURL_KG = 0.6, HURL_UP = 0.62;   // (hurl) m over the feet; m/s of something that weighs nothing, slower by its kg; rad up at full power
// Which system offered each target of pickTarget (a WeakMap: the targets are theirs, not to be written on)
const OFFERED = new WeakMap();
const TIRED_SLOW = 1.5;     // with no stamina left (needs.exhausted) tools still work, this much more slowly
const SIP = 5;              // what a sip from a canteen or a jug quenches (half-units of THIRST_MAX: 25 %)
// The floats of what eating or drinking gave, in the colour of its bar (ui/needsbar.js: --nd-food, --nd-water, --nd-hp)
const FLOAT_HUNGER = '#d98c45', FLOAT_THIRST = '#4a9fd8', FLOAT_HEALTH = '#66b562';
const CHIPS = {
  wood: ['#8a5a30', '#b07a44', '#e0b878'], stone: ['#7e7a72', '#a8a49a', '#5e5a55'], leaf: ['#5d7d36', '#8aa350', '#45642a'],
  cactus: ['#4f9a52', '#7cc07a', '#f4f0d0'], twig: ['#8a6a44', '#a8865a', '#c8a878'], dirt: ['#6a4428', '#8a5a34', '#4a2e1a'],
  water: ['#9ad0ff', '#7ab8e0', '#d8f0ff'], heart: ['#ff7aa8', '#ff9ac8', '#ffffff'], feather: ['#ffffff', '#e8e4dc', '#c8c8d0'],
  sawdust: ['#e8d3a8', '#d6b98a', '#f2e4c4'], mortar: ['#c9c4b8', '#a9a397', '#e2ded4'], straw: ['#d8c070', '#c4a858', '#e8d890'],
};

const TURN_WAIT = 0.22, TURN_SPEED = 1.7;   // R: how long a tap lasts (s) and how fast it turns when held (rad/s)
const TURN_STEP = Math.PI / 12;             // R's taps go in 15° steps (snapped: 90° is 6 taps)
const PLACE_REACH = 4;   // tiles away at which something can be placed with the mouse
const DIG_REACH = 3.2;   // metres (from the feet to the tile's centre) the shovel reaches

export class Gathering {
  constructor(game) {
    this.game = game;
    this.drops = [];        // objects on the ground waiting to be picked up
    this.parts = [];        // astillas
    this.floaters = [];     // texts that rise ("+3 Wood")
    this.pending = new Map();
    this.turned = new Set();   // (the tiles whose earth has been turned this session: worms)
    this.clayed = new Set();   // (and those that have given their clay)
    this.target = null;
    this.rot = 0;           // turn of what goes against a wall (pictures and hearth: four, with R)
    this.angle = 0;         // turn of what is placed freely (radians: R turns it little by little)
    this.size = 0;          // size of the rug or the big table (V)
    this.turn = null;       // R pulsada: { dir, at }
    this.cursor = null;     // tile under the mouse (to place where it points), [x, y]
    this.cursorAt = 0;
    this.cooldown = 0;
    this.swing = 0;
    this.swingItem = null;
    this.strike = null;     // the blow on its way: what it does lands when the tool does (flushStrike, plan U1)
  }

  // A new blow's gesture (three/actors.js hold): any system sets swing; its length then comes from the cooldown, as always.
  // Only the blows timed here (strike) say it too, swingDur, set right after: hold must play the very gesture the blow
  // was timed on (a click comes between frames, and by the next pose the cooldown has gone down a frame)
  get swing() { return this._swing; }
  set swing(v) { this._swing = v; this.swingDur = 0; this.swingKind = null; this.swingReach = 0; }
  // Set the blow's gesture going and time its effect by it (cooldown already set): run lands HIT_K of it in (gestures.js)
  // (one blow at a time: a pending one lands first. Other systems split their blows the same way: carry.js split, farm.js
  // pull, ranch.js muckOut, combat.js attack). kind: another gesture than the item's (the axe on a log: down to the ground;
  // it goes on the network, live.js sk); reach: how far ahead of the body what it hits is, m (the axe's blade meets a trunk
  // there: three/actors.js chopKeys)
  strikeAt(item, run, extra, kind = gestureOf(item), reach = 0) {
    const g = this.game;
    if (this.strike) this.flushStrike();
    if (TWO_HANDS.has(ITEMS[item]?.tool)) this.cooldown = Math.max(this.cooldown, GESTURE_DUR[kind]);   // (a big tool: no blow before the last one is over)
    this.swing = 0.25; this.swingItem = item; this.swingDur = gestureDur(kind, this.cooldown);
    this.swingKind = kind !== gestureOf(item) ? kind : null; this.swingReach = reach;
    this.strike = { at: g.time + this.swingDur * HIT_K[kind], scene: g.scene, slot: g.inv.selected, held: g.inv.held || null, run, ...extra };
  }
  // How far ahead of the body the hoe's blade goes down in a tile, m: a little into it from its near side, as far as it reaches
  // (three/actors.js hoeKeys)
  tileReach(tx, ty) { const p = this.game.player; return Math.max(0.55, Math.min(0.9, Math.hypot(dxOf(tx + 0.5, p.x), ty + 0.5 - p.y) - 0.35)); }
  // How far the face of a trunk (or of what has a collider round it) is from the player, m: from its centre, less its radius
  faceOf(o) {
    const p = this.game.player, c = this.game.scene.collidersNear?.(o.x, o.y)?.find(c => c.r > 0 && c.x !== undefined && Math.hypot(c.x - o.x, c.y - o.y) < 0.2);
    return Math.hypot(dxOf(o.x, p.x), o.y - p.y) - (c?.r || 0.25);
  }
  pointTo(tile) { this.cursor = tile; this.cursorAt = performance.now(); }
  reset(save) { this.drops = dropsFromSave(this.game, save?.groundDrops); this.parts = []; this.floaters = []; this.target = null; }   // (what lay on the world's ground, saved with it: groundsave.js)

  // What is right in front of the player (or which tile the hoe would till, or where what is being placed would go)
  pickTarget() {
    const g = this.game, p = g.player;
    if (!p || g.mode !== 'play' || g.gamemode === 'spectator' || p.swim) return null;   // (the spectator touches nothing; swimming, neither)
    // (in build mode, what is "held" is the furniture or the station chosen on the bar, or what is being moved)
    const virt = g.build.on ? g.build.heldItem() : null;
    if (g.build.on && !virt) return null;
    const held = virt || g.inv.held, def = held && ITEMS[held.id], tool = def?.tool;
    // (a torch or a lamp in the hand is a light carried, not furniture on its way: where it would go shows only while the click
    // is held to set it down, handlamp.js. The owner's play test, 2026-12-24)
    if (!virt && isHandLight(held?.id) && !g.handLamp?.placing) return null;
    // What is placed freely goes to the mouse's point (if it moved recently), or a step ahead, turned as
    // R says; it snaps to the wall it brushes and is not placed if it cuts through something
    const sc = g.placeScene, up = sc !== g.scene && sc.isUp;   // (up on an upper floor: there, world/storey.js)
    if (freePlace(held?.id) && sc.fitFree) {
      const mp = g.mousePoint();
      if (mp) { this.cursorPt = mp; this.cursorAt = performance.now(); }
      const pt = this.cursorPt && performance.now() - this.cursorAt < 4000 ? this.cursorPt : [p.x + p.face.x * 1.3, p.y + p.face.y * 1.3];
      const S = sizesOf(held.id), k = def.place === 'rug' ? rugK(held.id) : S ? S[this.size % S.length] : 0, f = sc.fitFree(held.id, pt[0], pt[1], this.angle, k, p);
      const far = Math.hypot(f.cx - p.x, f.cy - p.y) > (f.reach || PLACE_REACH + 0.5);   // (reach: a watchtower, as wide as it is)
      return { free: true, ok: f.ok && !far, far, why: f.why, fit: f, place: held.id, model: f.model, x: f.ox, y: f.oy, a: f.a, rot: k, up };
    }
    if (def?.place) {
      // What is placed goes to the mouse's tile, if it moved recently and is within PLACE_REACH tiles
      // at most; if not, to the one in front (also inside the house)
      let [tx, ty] = [Math.floor(p.x + p.face.x), Math.floor(p.y + p.face.y)], far = false;
      const mt = g.mouseTile();
      if (mt) this.pointTo(mt);
      if (this.cursor && performance.now() - this.cursorAt < 4000) {
        [tx, ty] = this.cursor;
        far = Math.max(Math.abs(tx - Math.floor(p.x)), Math.abs(ty - Math.floor(p.y))) > PLACE_REACH;
      }
      // What goes against a wall (the pictures and the hearth) turns by itself toward the one it has behind (with R, if
      // there are two, to the other)
      let rot = this.rot % (def.place === 'rug' ? RUG_SIZES.length : held.id === 'mesa_grande' ? TABLE_SIZES.length : 4);
      if (def.place === 'wall' || held.id === 'chimenea') rot = [0, 1, 2, 3].map(i => (rot + i) % 4).find(r => sc.canPlace?.(tx, ty, held.id, p, r)) ?? this.rot;
      const fence = ['fence', 'gate'].includes(PIECES[held.id]?.kind);   // (the fence and its gate do not turn: they join their neighbours; and they go outside, as in build mode)
      if (fence) rot = 0;
      return { tile: [tx, ty], ok: !far && (!fence || g.scene === g.world) && !!sc.canPlace?.(tx, ty, held.id, p, rot), far, place: held.id, rot, up };
    }
    for (const s of g.systems) { if (typeof s.target !== 'function') continue; let t; try { t = s.target(p, held, def); } catch (e) { reportFault(e, `${s.constructor.name}.target`); } if (t) { if (typeof t === 'object') OFFERED.set(t, s); return t; } }   // (isolated: see game.js, hook. OFFERED: who offers it)
    if (!g.scene.harvestablesNear) return null;
    if (tool === 'azada' && g.scene === g.world) {
      const [tx, ty] = g.aimTile();
      return { tile: [tx, ty], ok: g.world.canTill(tx, ty) };
    }
    if (tool === 'pala' && g.scene === g.world) return this.shovelTarget(def);
    // The scythe also mows the grass of the aimed tile, if there is no bush, flower or other plant there
    if (tool === 'guadana' && g.scene === g.world && g.world.grassAt) {
      const [tx, ty] = g.aimTile();
      const onTile = g.scene.harvestablesNear(p.x, p.y).some(o => Math.floor(o.x) === tx && Math.floor(o.y) === ty);
      if (!onTile && Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y) < 2.6 && g.world.grassAt(tx, ty, g.days.dayIndex)) return { tile: [tx, ty], grass: true, ok: true, label: tr('gather.mow') };
    }
    // (in first person, what is under the crosshair: a tall trunk, a low bush)
    const ray = CAM.first && g.mouse?.in ? g.view3d.rayAt(g.mouse.x, g.mouse.y) : null;
    if (ray) {
      let hit = null, near = Infinity;
      for (const o of g.scene.harvestablesNear(p.x, p.y)) {
        if (o.flower && tool && tool !== 'guadana') continue;   // (with the axe or the pick, the flowers do not hide what is behind)
        const ox = o.x - ray.o[0], oy = o.y - ray.o[2], l = Math.hypot(ray.d[0], ray.d[2]) || 1e-6, t = Math.max(0, (ox * ray.d[0] + oy * ray.d[2]) / (l * l)), gap = Math.hypot(ox - ray.d[0] * t, oy - ray.d[2] * t);
        const y = ray.o[1] + ray.d[1] * t - g.view3d.groundY(g.scene, o.x, o.y), top = HARVEST[o.kind]?.tool === 'hacha' ? 4 : 1.4;
        if (Math.hypot(o.x - p.x, o.y - p.y) <= REACH && gap < 0.6 && y > -0.2 && y < top && t < near) { near = t; hit = o; }
      }
      return hit && { obj: hit };
    }
    let best = null, score = Infinity;
    for (const o of g.scene.harvestablesNear(p.x, p.y)) {
      if (o.flower && tool && tool !== 'guadana') continue;
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
      if (d > REACH) continue;
      const dot = d > 0.01 ? (dx * p.face.x + dy * p.face.y) / d : 1;
      if (p.moving ? dot < 0.6 : dot < 0.25 && d > 0.9) continue;   // (walking, the body does not turn to it: only what is ahead, plan U2)
      const s = d - dot * 0.6;
      if (s < score) { score = s; best = o; }
    }
    return best && { obj: best };
  }

  // Grass a sweep of the scythe takes with the tile aimed at: standing, and no bush, flower or other plant on it
  mowable(tx, ty) { const g = this.game, x = tx + 0.5, y = ty + 0.5; return !!g.world.grassAt(tx, ty, g.days.dayIndex) && !g.scene.harvestablesNear(x, y).some(o => Math.floor(o.x) === tx && Math.floor(o.y) === ty); }

  // The shovel: the cursor's tile (in first person, the crosshair's), if it reaches; if not, the one in front. Empty, it
  // digs; with earth, it drops it. What digWhy says is remembered while neither the tile nor the world changes (it is
  // checked every frame) Aiming at a wall (a hole's or a heap's), as in Minecraft: the wall's block is dug and the earth is
  // dropped in front of it, on the lower tile (so a deep hole is filled by aiming at its wall)
  shovelTarget(def) {
    const g = this.game, p = g.player, w = g.world, up = !!def.empty, mp = g.groundPoint(DIG_REACH - 0.6);   // (in third person, looking down at the ground close by; else ahead)
    let mt = mp && [Math.floor(mp[0]), Math.floor(mp[1])];
    if (mt && up) {
      const fx = mp[0] - mt[0], fy = mp[1] - mt[1], hy = g.view3d.groundY(w, mp[0], mp[1]);
      for (const [edge, dx, dy] of [[fx < 0.03, -1, 0], [fx > 0.97, 1, 0], [fy < 0.03, 0, -1], [fy > 0.97, 0, 1]]) {
        if (!edge) continue;
        if (g.view3d.groundY(w, mt[0] + dx + 0.5, mt[1] + dy + 0.5) < hy - 0.1) mt = [mt[0] + dx, mt[1] + dy];
        break;
      }
    }
    // (with the cursor far, that tile, in red: as when placing. With no cursor, the one in front)
    const [tx, ty] = mt || g.aimTile();
    const far = Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y) > DIG_REACH, key = `${tx},${ty},${up},${w.touches},${far}`;
    if (this.digMemo?.key !== key) this.digMemo = { key, why: far ? tr('why.place.far') : w.digWhy(tx, ty, up) };
    // (an animal or a creature on the tile: it would stay inside the earth or in the hole, bumping into its walls. It
    // goes apart from what is remembered because they move)
    const why = this.digMemo.why || (this.someoneOn(tx, ty) ? tr('gather.someone') : '');
    return { tile: [tx, ty], ok: !why, why, mark: true, shovel: up ? 'soltar' : 'cavar', label: why || tr(up ? 'gather.drop_earth' : 'gather.dig') };
  }

  // Is there an animal (ranch or wild), a creature or someone from the village (a neighbour, Nilo, your children) on the
  // tile (or brushing it)?
  someoneOn(tx, ty) {
    const g = this.game, on = a => a && !a.inside && !a.dead && !a.hidden && Math.abs(dxOf(a.x, tx + 0.5)) < 0.75 && Math.abs(a.y - ty - 0.5) < 0.75;
    return g.ranch.animals.some(on) || g.wildlife.list.some(on) || g.mobs.list.some(on) || g.neighbors.people.some(on) || on(g.world.nilo) || [...(g.family.ents?.values() || [])].some(on);
  }

  // Help text according to what is held and what is in front
  hint() {
    const g = this.game, held = g.inv.held, def = held && ITEMS[held.id], t = this.target;
    if (!g.player || g.mode !== 'play' || g.busy) return '';
    const pow = g.throwPower?.() || 0;
    if (pow > 0) return { text: tr('gather.throw_power', { n: Math.round(pow * 10) * 10 }), key: 'Q' };
    if (g.player.swim) return '';   // (swimming nothing is used: see use)
    if (def?.food) return tr(def.drink ? 'act.drink' : 'act.eat', { item: itemNoun(held.id) });
    if (def?.heal) return tr('act.drink', { item: itemNoun(held.id) });
    // (a canteen or a jug: the fresh water aimed at fills it (needs.target); anything else, a sip, or that it is empty)
    if (def?.canteen) return this.fills(t) && t.label !== undefined ? t.label : tr(held.sips > 0 ? 'needs.canteen.sip' : 'needs.canteen.empty', { item: itemNoun(held.id) });
    if (t?.free) {
      const [w, h] = held.id === 'mesa_grande' ? TABLE_SIZES[t.rot] : [], keys = g.touchCtx ? '' : tr(w ? 'gather.keys_size' : 'gather.keys');   // (a phone: Turn and Size are buttons)
      const loose = g.player.crouch && held.id === 'encimera';
      return t.ok ? `${tr(w ? 'gather.place_size' : loose ? 'gather.place_loose' : 'gather.place', { item: itemNoun(held.id), w, h })}${keys && ` (${keys})`}` : t.far ? tr('why.place.far') : `${t.why || tr('why.place.no_room')}${keys && ` (${keys})`}`;
    }
    if (def?.place) return t?.ok ? tr('gather.place', { item: itemNoun(held.id) }) + (['fence', 'gate'].includes(PIECES[held.id]?.kind) ? '' : g.touchCtx ? '' : ` (${tr('gather.keys')})`) : t?.far ? tr('why.place.far') : '';
    if (t?.label !== undefined) return t.label;
    if (def?.tool === 'azada') return t?.ok ? tr('gather.till') : '';
    if (!t?.obj) return '';
    const rule = HARVEST[t.obj.kind];
    if (def?.tool === rule.tool) return tr(`gather.verb.${VERB[rule.verb] || 'pick'}`);
    if (!def?.tool && rule.hand) return tr(`gather.verb.${VERB[rule.verb] || 'pick'}`);
    return tr(`gather.need.${rule.tool === 'guadana' || rule.tool === 'hacha' ? rule.tool : 'pico'}`);
  }

  // Whether what is in front cannot be taken with what is in the hand: the hint then only says which tool it needs (ui/smarthud.js
  // fades it; on a phone it is no button)
  negative() {
    const tg = this.target, o = tg?.obj, rule = o && HARVEST[o.kind], def = ITEMS[this.game.inv.held?.id];
    if (!rule || tg.label !== undefined || tg.free || def?.food || def?.heal || def?.place || def?.tool === 'azada') return false;
    return !(def?.tool === rule.tool || (!def?.tool && rule.hand));
  }

  // Turning what is placed freely: holding R, it turns without stopping (with Shift, the other way); each tap takes it
  // to the next multiple of 15°, so after a free turn a few taps square it again with the tiles
  // (and with the wall). On releasing after holding, if it is almost straight (less than 5°), it is straightened
  turnStart(dir) { if (!this.turn) this.turn = { dir, at: performance.now(), from: this.angle }; }
  turning() { const t = this.turn, held = (performance.now() - t.at) / 1000 - TURN_WAIT; if (held > 0) this.angle = t.from + t.dir * TURN_SPEED * held; }
  turnEnd() {
    const t = this.turn;
    if (!t) return;
    this.turning();
    this.turn = null;
    const Q = Math.PI / 2;
    if (performance.now() - t.at < TURN_WAIT * 1000) {
      const s = t.from / TURN_STEP;   // (the margin, so as not to stay where it already is because of a rounding error)
      this.angle = (t.dir > 0 ? Math.floor(s + 1e-6) + 1 : Math.ceil(s - 1e-6) - 1) * TURN_STEP;
    } else { const n = Math.round(this.angle / Q) * Q; if (Math.abs(this.angle - n) < 5 * Math.PI / 180) this.angle = n; }
    this.angle = ((this.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  }
  nextSize() { this.size++; }
  // (V changes a size only with something of several sizes in the hand: the big table; else V is the view, input.js)
  sizable() { const g = this.game, held = (g.build.on ? g.build.heldItem() : null) || g.inv.held; return !!(held && sizesOf(held.id)); }
  update(dt) {
    const g = this.game, p = g.player;
    if (this.turn) this.turning();
    this.cooldown = Math.max(0, this.cooldown - dt);
    this._swing = Math.max(0, this._swing - dt);   // (not the setter: the length set with it stays)
    if (this.strike && g.time + dt * 0.5 >= this.strike.at) this.flushStrike();   // (on the frame nearest the moment)
    this.target = this.pickTarget();

    // Objects on the ground: they fall, bounce and then go toward the player
    const car = DROP_PHYS_ON ? driven(g) : null;
    if (DROP_PHYS_ON) beginDrops();
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.t += dt;
      if (DROP_PHYS_ON) { if (!d.ph) adopt(d); if (car && d.scene === g.scene) carHit(g, d, car); dropStep(g, d, dt); }   // (soltarfisica: falls, bounces, slides and rests where it can: dropphysics.js)
      else if (d.z > 0 || d.vz > 0) { d.vz -= 160 * dt; d.z = Math.max(0, d.z + d.vz * dt); if (d.z === 0) d.vz = d.vz < -25 ? -d.vz * 0.35 : 0; }
      if (d.ttl && d.t > d.ttl) { this.drops.splice(i, 1); if (d.ph) disturb(g, d); continue; }   // (what is dropped on dying lasts a while)
      if (!p || d.scene !== g.scene || g.gamemode === 'spectator') continue;   // (the spectator does not pick up)
      const dx = p.x - d.x, dy = p.y - d.y, dist = Math.hypot(dx, dy);
      let fit = true;
      if (d.t > 0.45 && dist < 1.8 && (d.id !== 'pelota' || d.back || (DROP_PHYS_ON && p.crouch)) && ITEMS[d.id] && g.live.mayTake(d) && (fit = this.fits(d, dist))) {   // (soltarfisica: the ball you kick about is picked up crouching; what does not fit stays where it lies)   // (the thrown ball is for the dog; what is from a newer version, without ITEMS, stays on the ground)
        if (dist < 0.35) {
          // (playing together, whoever runs the world says how many are yours: it stays at your feet until it answers, live.js grab)
          if (g.live.asks(d)) { const n = Math.min(d.count || 1, g.inv.room(d.id)); if (n > 0) { g.live.grab(d, n); d.x = p.x; d.y = p.y; } else d.full = g.inv.v; continue; }
          const n = d.count || 1, left = g.inv.add(d.id, n, d.extra);
          for (let k = left; k < n; k++) this.collected(d.id);
          if (left === 0) { this.drops.splice(i, 1); g.live.taken(d); if (d.ph) disturb(g, d); } else if (left < n) { d.count = left; g.live.taken(d, left); }   // (part of it: the others see what is left)
          if (left > 0) d.full = g.inv.v;
          continue;
        }
        const sp = Math.min(dist, 7 * dt);
        d.x += (dx / dist) * sp; d.y += (dy / dist) * sp;
        if (d.ph) dropWake(d);   // (pulled off a table: it falls)
      } else if (DROP_PHYS_ON && dist < 1 && fit) shove(g, d);   // (not for you, or not yet: it is pushed along; dropphysics.js. What does not fit is stepped over: it would go along with you)
    }
    if (DROP_PHYS_ON) sendMoves(g, dt);
    // Objects picked up in a row are gathered into a single text ("+4 Wood")
    for (const [id, e] of this.pending) {
      e.t += dt;
      if (e.t > 0.25) {
        this.pending.delete(id);
        // (the minimal interface says it in the feed, above the minimap; the full one, over the player, as always)
        if (!this.game.smartHud || !hud.feed.push({ kind: 'item', key: 'item:' + id, text: ITEMS[id].name, n: e.n, icon: itemIconUrl(id) })) this.float(`+${e.n} ${ITEMS[id].name}`, '#fff3c0');
      }
    }
    for (const f of this.floaters) f.t += dt;
    this.floaters = this.floaters.filter(f => f.t < 1.4);
    for (const q of this.parts) { q.t += dt; q.vz -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(q.floor ?? 0.02, q.z + q.vz * dt); }
    this.parts = this.parts.filter(q => q.t < q.life);
  }

  // Does it fit in what you carry? Asked of what is near only, a few times a second of each kind. Only as many as there is room
  // for come to you (coming: those on their way this frame); the rest stay where they fell. At your feet it is tried anyway (a
  // full stack of its own colour may take it), and what was tried and left (full: the inventory's v then) is not tried again
  // until something changes in what you carry: so nothing goes after you. Also with everything infinite, whose bag fills up too
  fits(d, dist) {
    const g = this.game, F = (this.fitN ||= new Map()), now = g.time, inv = g.inv;
    if (!inv.room) return true;
    if (d.full === inv.v) return false;
    let f = F.get(d.id);
    if (!f) F.set(d.id, f = { at: -1, v: -1, room: 0, tried: -9, frame: -1, coming: 0 });
    if (f.v !== inv.v || !(now - f.at < 0.25 && now >= f.at)) { f.at = now; f.v = inv.v; f.room = inv.room(d.id); }
    if (f.frame !== now) { f.frame = now; f.coming = 0; }
    if (f.coming < f.room) { f.coming += d.count || 1; return true; }
    if (f.room <= 0 && dist < 0.35 && !(now - f.tried < 1 && now >= f.tried)) { f.tried = now; return true; }
    return false;
  }
  collected(id) {
    Audio.pickup();
    this.game.collection?.found(id);
    const e = this.pending.get(id) || { n: 0, t: 0 };
    e.n++; e.t = 0;
    this.pending.set(id, e);
  }

  // The pocket compass read (compass_north): the way you face, as the HUD's compass says it, in words and degrees
  bearing() {
    const h = this.game.minimap?.heading ?? 0, d = Math.round(h) % 360;
    this.float(tr('compass_north.facing', { dir: tr(`minimap.heading.${['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'][Math.round(h / 45) % 8]}`), n: d }), '#e8eef4');
    this.cooldown = 0.5;
  }
  // Text that rises over the player's head (in the world: x, y of the grid and the row number)
  float(text, color = '#ffffff') {
    const p = this.game.player;
    if (!p) return;
    if (this.floaters.length >= 4) this.floaters.shift();   // at most four at once
    this.floaters.push({ text, color, x: p.x, y: p.y, row: this.floaters.length, t: 0 });
  }

  // Splinters that fly from what is hit (in the world: x, y of the grid and z of height, in tiles)
  chips(x, y, kind, n = 8, z = 0.4, zr = 0.6) {
    const cols = CHIPS[kind] || CHIPS.wood;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.6;
      this.parts.push({ x: x + (Math.random() - 0.5) * 0.3, y: y + (Math.random() - 0.5) * 0.3, z: z + Math.random() * zr, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1.5 + Math.random() * 2.5, t: 0, life: 0.5 + Math.random() * 0.3, col: cols[i % cols.length], k: kind });
    }
  }

  // Drops that splash from the water (when swimming, when falling into it): they come off the surface, few and close,
  // and sink as they fall
  splash(x, y, n = 6, k = 1, lv = waterY(x, y)) {   // (lv: the water's level there, a dell's pond's own)
    if (this.parts.length > 200) return;
    const cols = CHIPS.water;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.9) * k;
      this.parts.push({ x: x + (Math.random() - 0.5) * 0.4, y: y + (Math.random() - 0.5) * 0.4, z: lv + 0.02, floor: lv - 0.1, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (1.2 + Math.random() * 1.8) * k, t: 0, life: 0.35 + Math.random() * 0.25, col: cols[i % cols.length], k: 'water', s: 0.5 });
    }
  }

  // Using a tool tires (it makes you hungry, as in Minecraft; with felling or mining at 5, half) and uses it up by one
  // use. One can always work: with hunger at zero what goes down is health (according to the difficulty)
  // Also stamina (needs.work: TOOL_COST × toolK, halved by the skill; the buff turns it off there): the hunger cost stays
  // exactly as it was. And dirt on the body (body.work: a little per use, Plan E §2.3), whatever the buff
  // mat: what is worked (toolwear.js MAT_WEAR), for a wear by material; none, one use as before
  spend(kind, slot = this.game.inv.selected, mat = null) {   // (slot: the hammer of build mode is not in the hand: plans.js)
    const g = this.game;
    if (!(g.buffs?.incansable > g.time)) g.combat?.exert(TOOL_COST[kind] * (g.skills?.costCut(kind) ? 0.5 : 1));   // (the vegetable soup takes away tiredness for a while)
    g.needs?.work(kind);
    g.wildlife?.toolHit();   // (heard by the wild animals: presence.js)
    g.body?.work(kind);   // (and it dirties you and wears the clothes on a little: Plan E §2.3, §3.2, on the time worked)
    this.wearOut(slot, mat);
    return true;
  }
  // What is held (tool or weapon) uses up one use; if it runs out, it breaks (in creative, no)
  // (mat: what it hit; by it a blow may take none, one or more uses: toolwear.js)
  wearOut(slot = this.game.inv.selected, mat = null) {
    const g = this.game, s = g.inv.slots[slot], def = s && ITEMS[s.id];
    if (!def?.dur || g.inv.infinite) return;
    const n = mat ? wearUses(s.id, mat) : 1;
    if (!n) return;
    const was = wearStage(s);   // (-1 with ?herramientagastada=0 or a tool that does not wear this way: no warning, as before)
    s.dur = (s.dur ?? def.dur) - n;
    if (s.dur <= 0) { g.inv.slots[slot] = null; this.float(tr('toolworn.broke', { item: itemNoun(s.id) }), '#ffb0a0'); Audio.error(); }
    else if (was >= 0 && was < 3 && wearStage(s) === 3) hud.toast(tr('toolworn.warn', { item: itemNoun(s.id) }), 'warn');   // (once, as it crosses into about to break: worntool.js)
    g.inv.changed();
  }

  // Using what is held in the hand (a tool, food or the empty hand).
  // auto: the button is held down; it keeps striking, but does not eat by mistake nor strike the air.
  // A blow's effect (the sound, the chips, the hit counted, the earth turned) waits for the tool to land, HIT_K of its
  // gesture in (gestures.js, plan U1): this.strike, run by update or by the next use. What is wrong (the wrong tool, a
  // shovel that cannot dig there) is said on the click
  use(auto = false) {
    const g = this.game, p = g.player;
    if (!p || g.busy || hud.dialogOpen || g.talk?.takesClick || g.mode !== 'play' || this.cooldown > 0 || (p.pose && !g.fishing.canUse(p)) || p.swim || g.gamemode === 'spectator') return;   // (swimming, the hands are for swimming)
    this.flushStrike();   // (a new use goes through: the blow still on its way lands first)
    if (g.carry?.handsBusy()) return g.carry.handsFull(auto);   // (something in the arms, or the hands on the wheelbarrow: no punches, nothing picked by hand; carry.js. Riding or rowing with it, the tool works)
    const held = g.inv.held, def = held && ITEMS[held.id];
    // (a broken arm: no tool that needs both hands, bodyzones.js; wounds.js brokenArms is 0 with ?zonas=0)
    if (TWO_HANDS.has(def?.tool) && g.combat?.survival && g.combat.wounds?.brokenArms?.()) { if (!auto) hud.toast(tr('zones.no_two_hands'), 'warn'); this.cooldown = 0.6; return; }
    if (def?.food || def?.heal || def?.buff || def?.med) return auto ? undefined : this.eat(g.inv.selected);
    if (held?.id === 'mapa_vacio') return auto ? undefined : g.maps.create(g.inv.selected);
    if (held?.id === 'compass_north') return auto || apagada('mapapapel') ? undefined : void this.bearing();   // (your bearing, read off it: north is its red needle)
    if (held?.id === 'paper_map') return auto || !g.papermap ? undefined : void g.papermap.toggle();   // (unfolded: papermap.js; ?mapapapel=0, nothing)
    if (held?.id === 'phone') return auto || !g.phone ? undefined : void g.phone.open(g.inv.selected);   // (its screen: phone.js; ?telefono=0, nothing)
    if (isHandLight(held?.id) && g.handLamp) return auto ? undefined : void g.handLamp.down();   // (a click lights it or puts it out; held, it is set down: handlamp.js)
    if (def?.place) return this.place(held.id, auto);
    if (def?.bow) { if (!auto) g.archery.press(); return; }   // (hold it drawn; on releasing, it goes)
    if (def?.gun) { if (!auto) g.firearms?.press(); return; }   // (a shot each press: firearms.js; ?armas=0, nothing)
    // (a canteen or a jug: a sip, unless the fresh water aimed at fills it (needs.target). Like food, what other systems
    // offer (a crop to harvest…) waits until it is put away. Never with the button held, like eating)
    if (def?.canteen && !this.fills(this.target)) return auto ? undefined : this.sip(g.inv.selected);
    if (this.target?.use) {   // what another system offers (sowing, fishing…)
      const t = this.target, swing = def?.tool && !t.still;
      if (auto && !t.auto) return;
      if (swing) { this.swing = 0.25; this.swingItem = held.id; }   // (the gesture is seen too: watering, casting the rod…; still: with the line out, fishing.js does its own)
      if (t.tile && !t.still) this.faceUse(t.tile[0] + 0.5, t.tile[1] + 0.5);   // (watering, sowing, reaping: facing the tile, plan U2)
      // (a tool's blow that says so, blow: the cooldown its use sets (a number), or true if it sets none, and then none is set
      // here either (true > 0 in JS: hence typeof). It lands with the tool, and the cadence stays that one)
      if (swing && t.blow) {
        if (typeof t.blow === 'number') this.cooldown = t.blow * (this.tired() ? TIRED_SLOW : 1) * slowOf(held);
        this.strikeAt(held.id, () => { const left = this.cooldown; t.use(); this.cooldown = left; }, { still: true });
        return;
      }
      const r = t.use();
      if (def?.tool && this.tired()) this.cooldown *= TIRED_SLOW;
      if (def?.tool) this.cooldown *= slowOf(held);   // (a worn tool, slower: worntool.js)
      return r;
    }
    if (auto && !(this.target?.obj || this.target?.ok)) return;
    if (auto && def?.tool === 'pala') return;   // (the shovel, click by click: held, it would dig and drop without stopping)
    if (!g.scene.harvestablesNear) return;
    // (slot: what the blow wears. The wheel's empty hand (inv.bare) leaves selected on a slot that holds a tool: none)
    const tool = def?.tool || null, tier = def?.tier || 1, t = this.target, o = t?.obj, slot = held ? g.inv.selected : null;
    // (an empty hand with nothing to take: a punch at the air, brawl.js air; never at whoever stands in front)
    if (!auto && !held && !o && g.brawl?.air?.()) return;
    this.cooldown = (TWO_HANDS.has(tool) ? GESTURE_DUR[gestureOf(held.id)] : COOLDOWN * (1 - 0.07 * (tier - 1))) * (this.tired() ? TIRED_SLOW : 1) * (tool ? slowOf(held) : 1);   // (the iron ones go faster than the hand; with no stamina, slower; worn, slower: worntool.js)
    this.swing = 0.25;
    this.swingItem = tool ? held.id : null;
    // (said now, on the click: the shovel that cannot dig there, the wrong tool)
    if (tool === 'pala' && !(t?.shovel && t.ok)) return this.noDig(t);
    // (a knife in the hand cuts a bush's fibre at one go, where the bare hand pulls twice: knives.js)
    const rule = o && HARVEST[o.kind], hits = !o ? 0 : tool === rule.tool ? (g.felling?.takes(o) ? blowsFor(o) : hitsFor(rule)) : !tool && rule.hand ? (rule.hand > 1 && knifeOf(held?.id) && rule.drops?.some(([id]) => id === 'fibra') ? 1 : rule.hand) : 0;
    if (o && !hits) { this.float(this.hint(), '#ffb0a0'); Audio.error(); return; }
    // (facing what it hits: the tree, the rock, the tile. Plan U2)
    if (o) this.faceUse(o.x, o.y); else if (t?.tile && (tool === 'azada' || tool === 'pala' || t.grass)) this.faceUse(t.tile[0] + 0.5, t.tile[1] + 0.5);
    this.strikeAt(this.swingItem, () => this.blow(t, tool, held, slot, hits), { obj: o }, undefined, o && tool === 'hacha' ? this.faceOf(o) : !o && tool === 'azada' && t?.tile ? this.tileReach(...t.tile) : 0);
  }

  // The blow lands (or the one on its way, now): it is dropped if the world changed under it meanwhile. Another scene, what
  // was in its slot is not there any more (broken, moved, swapped: a delayed blow would bring it back or wear the new one),
  // what it hit gone (felled by someone else), the player knocked down or dead; with a blow of another system (still), also
  // another slot selected, as that system reads the hand. An empty-hand blow only needs the hand still empty: the wheel's
  // bare hand (inv.bare) leaves selected on a slot that holds something
  flushStrike() {
    const s = this.strike, g = this.game, p = g.player;
    if (!s) return;
    this.strike = null;
    if (!p || g.scene !== s.scene || p.down || g.dying || (s.held ? g.inv.slots[s.slot] !== s.held : g.inv.held) || (s.still && g.inv.selected !== s.slot)) return;
    if (s.obj && !g.scene.harvestablesNear?.(s.obj.x, s.obj.y).some(q => q === s.obj || (q.key === s.obj.key && q.x === s.obj.x && q.y === s.obj.y))) return;
    s.run();
  }
  // Turn the body to what it uses (plan U2): on foot and standing (walking, it does not turn: pickTarget looks only ahead
  // then), not in first person (the camera says where it looks), not riding, rowing or seated. The body gets there in about
  // 0.15 s (realperson.js turn), before the blow lands
  // A long tool goes down some way to the right of the body's middle, where the right hand holds it (HAND_SIDE m): the body
  // turns that much to its left of what it uses, so the blade, not the hand, lands on it (an axe facing a trunk square went
  // down past its side)
  faceUse(x, y) {
    const p = this.game.player;
    if (!p || CAM.first || p.moving || p.mount || p.boat || p.aboard || p.pose || p.pushing) return;
    let dx = dxOf(x, p.x), dy = y - p.y, d = Math.hypot(dx, dy);
    if (!(d > 0.35 && d < 4)) return;
    const a = Math.asin(Math.min(0.5, (HAND_SIDE[ITEMS[this.game.inv.held?.id]?.tool] || 0) / d)), c = Math.cos(a), s = Math.sin(a);
    [dx, dy] = [(dx * c + dy * s) / d, (dy * c - dx * s) / d];   // (turned a towards the body's left: (dy, -dx))
    p.face = { x: dx, y: dy }; p.dir = [dx, dy];
  }
  // What a blow does, when the tool lands (use: hits, how many it takes; slot, where the tool was on the click)
  blow(t, tool, held, slot, hits) {
    const g = this.game;
    // (a tool about to break: now and then the blow glances off, doing nothing and taking no use: worntool.js)
    if (tool && (t?.obj || t?.ok || t?.grass) && slips(held)) { this.float(tr('toolworn.slip'), '#ffb0a0'); Audio.swish(); return; }
    if (tool === 'pala') return this.shovel(t, held, slot);
    if (tool === 'azada') {
      if (!t?.ok || !this.spend('azada', slot, this.groundMat(...t.tile))) { if (!t?.ok) Audio.swish(); return; }
      g.world.till(...t.tile);
      this.worms(...t.tile);
      g.stats?.add('labrados', 1);
      this.chips(t.tile[0] + 0.5, t.tile[1] + 0.5, 'dirt', 10);
      Audio.till();
      return;
    }
    if (t?.grass && tool === 'guadana') {   // (a tile's grass: it gives fibre and grows back)
      if (!this.spend('guadana', slot, 'grass')) return;
      // (one sweep takes a swath: the tile aimed at and the grass at both its sides, as with ripe wheat, farm.js reap)
      const [ax, ay] = t.tile, f = g.player.face, [sx, sy] = Math.abs(f.x) > Math.abs(f.y) ? [0, 1] : [1, 0];
      for (const i of [0, -1, 1]) {
        const tx = ax + i * sx, ty = ay + i * sy;
        if (i && !this.mowable(tx, ty)) continue;
        g.world.mow(tx, ty, g.days.dayIndex);
        this.chips(tx + 0.5, ty + 0.5, 'leaf', i ? 6 : 10);
        const wet = g.scene === g.world && !apagada('remedios') && g.world.gen?.biomeAt(tx, ty) === B.SWAMP;
        this.spawnDrops({ x: tx + 0.5, y: ty + 0.5 }, { drops: wet ? SWAMP_GRASS : GRASS_DROPS }, false, poorYield(held));
        g.skills?.gain('agricultura', 0.5);
        g.ranch?.mowed();   // (with a silo, the hay is stored by itself)
        g.missions?.mowed?.(tx, ty);   // (Bruno's meadow: missions/lawn.js)
      }
      Audio.swish();
      return;
    }
    if (!t?.obj) { Audio.swish(); return; }
    const o = t.obj, rule = HARVEST[o.kind];
    const lot = o.planted && g.lots?.why?.(Math.floor(o.x), Math.floor(o.y));   // (a tree planted on somebody else's plot: lots.js)
    if (lot) { this.float(lot, '#ffb0a0'); Audio.error(); return; }
    if (!this.spend(tool || 'mano', slot, harvestMat(o.kind))) return;
    o.hits = (o.hits || 0) + 1;
    const skill = { hacha: 'tala', pico: 'mineria', guadana: 'agricultura' }[rule.tool];
    if (skill) g.skills?.gain(skill, 0.5);
    // (a tree: its notch, deeper at each blow, and it shivers: felling.js, three/felling3d.js)
    const P = g.player, tdx = dxOf(P.x, o.x), tdy = P.y - o.y, tl = Math.hypot(tdx, tdy) || 1, timber = tool === 'hacha' && g.felling?.takes(o);
    if (timber) { if (o.hits < hits) g.felling.cut(o, o.hits / hits, tdx / tl, tdy / tl); } else o.shakeUntil = g.time + 0.18;
    // (the axe's chips fly off the trunk's face where the blade bit, at the waist: three/actors.js chopKeys)
    if (tool === 'hacha') { const p = g.player, dx = dxOf(p.x, o.x), dy = p.y - o.y, d = Math.hypot(dx, dy) || 1, r = Math.max(0, Math.hypot(dx, dy) - this.faceOf(o)) * 0.9; this.chips(o.x + dx / d * r, o.y + dy / d * r, rule.chips, 8, 0.85, 0.3); }
    else this.chips(o.x, o.y, rule.chips);
    if (rule.chips === 'stone') Audio.clink(); else if (rule.chips === 'leaf' || rule.chips === 'twig') Audio.swish(); else Audio.chop();
    if (o.hits >= hits) {
      o.hits = 0;
      const sk = timber ? stumpKey(o) : null;
      g.scene.remove(o);
      if (timber) { const cx = Math.floor(o.x / CHUNK), cy = Math.floor(o.y / CHUNK), c = g.felling.cuts.get(o.key); (g.world.delta(cx, cy, true).stumps ||= {})[sk] = +Math.atan2(c?.dy ?? tdy, c?.dx ?? tdx).toFixed(2); g.world.touch(cx, cy); }
      if (g.scene === g.world) g.nature?.harvested(o.kind);   // (felled or picked: Known in the nature book)
      this.chips(o.x, o.y, rule.chips, 16);
      const fruit = o.bare && rule.fruit ? { ...rule, drops: rule.drops.filter(([id]) => id !== rule.fruit) } : rule;   // (the palm whose coconuts were just picked no longer has them)
      // (with the weight inventory, a tree leaves its log lying where it falls instead of the wood: carry.js)
      const leave = way => { if (!g.carry?.felled(o, fruit, way)) this.spawnDrops(way ? { ...o, x: o.x + way[0] * 1.9, y: o.y + way[1] * 1.9 } : o, fruit, skill && Math.random() < (g.skills?.bonus(skill) || 0), tool && poorYield(held)); };
      if (timber) g.felling.fell(o, tdx / tl, tdy / tl, leave).stump = sk; else leave();
      const ore = rule.drops.find(([id]) => XP_ORE[id]);   // (coal and gemstones give experience)
      if (ore) g.xp?.add(roll(...XP_ORE[ore[0]]));
      if (o.kind === 'bush' && tool === 'guadana') g.ranch?.mowed();   // (with a silo, the hay is stored by itself)
      if (skill && o.kind !== 'stump') { g.skills?.gain(skill, 3); g.stats?.add(skill === 'tala' ? 'talados' : skill === 'mineria' ? 'picados' : 'segados', 1); }
      if (!timber) Audio.fell();
    }
  }

  // The ground a hoe or a shovel works (toolwear.js): sand on beaches and deserts, soil elsewhere
  groundMat(tx, ty) { const g = this.game, b = g.scene === g.world ? g.world.gen?.biomeAt(tx, ty) : null; return b === B.BEACH || b === B.DESERT ? 'sand' : 'soil'; }
  // The shovel cannot dig there: said on the click (use), with no blow
  noDig(t) { this.float(t?.why || tr('gather.shovel.no_dig'), '#ffb0a0'); Audio.error(); this.cooldown = COOLDOWN; }
  // Digging with the empty shovel (it fills) or dropping the earth it carries (it empties): the tile's ground goes down or
  // up a block (see scenes.js, digTile). If it is the tile someone stands on, with it: they drop into the hole or rise onto
  // the heap, smoothly (z) (slot: where the shovel was on the click, held what was in it: use checked it can dig there,
  // flushStrike that it is still there)
  shovel(t, held, slot = this.game.inv.selected) {
    const g = this.game, p = g.player, up = !!ITEMS[held.id].empty;
    const [tx, ty] = t.tile, under = Math.floor(p.x) === tx && Math.floor(p.y) === ty && !p.boat, was = under ? g.world.surfaceAt(p.x, p.y) : 0;
    const wasWet = !!g.world.water(tx + 0.5, ty + 0.5), first = !up && !wasWet && g.world.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.dig?.[`${tx},${ty}`] === undefined;
    g.world.digTile(tx, ty, up ? 1 : -1, g.days.dayIndex);
    const wet = !!g.world.water(tx + 0.5, ty + 0.5);
    if (under) p.z = (p.z || 0) + was - g.world.surfaceAt(p.x, p.y);   // (the feet, where they were: they drop or rise smoothly)
    // (the same shovel, with its wear, full or empty; and then one use is spent)
    g.inv.slots[slot] = { ...held, id: up ? ITEMS[held.id].empty : ITEMS[held.id].full };
    g.inv.changed();
    this.spend('pala', slot, this.groundMat(tx, ty));
    // (in a channel's water, or on opening it and the water coming in: it splashes and sounds like water; the earth that
    // flies, only if it lands on dry ground, since under the water it would not be seen)
    if (wasWet || wet) { this.splash(tx + 0.5, ty + 0.5, 14, 1.3); g.view3d?.fx?.rippleAt?.(tx + 0.5, ty + 0.5, 1.4, 0.6); Audio.splash(); }
    if (!wet) this.chips(tx + 0.5, ty + 0.5, 'dirt', up ? 10 : 14);
    if (!wasWet && !wet) { if (up) Audio.dump(); else Audio.dig(); }
    if (first && !wet) this.worms(tx, ty);
    if (first) this.clay(tx, ty);
    if (!up && !wet) digTreasure(g, tx, ty);   // (a treasure map's X: treasure.js)
    g.stats?.add(up ? 'tierra_soltada' : 'cavados', 1);
  }

  // Worms in the earth just turned (dug with the shovel for the first time, or tilled): one or two, now and then; twice as
  // often after rain or in wet earth. Bait for the rod (fishing.js). None in sand, rock, snow or ice
  worms(tx, ty) {
    const g = this.game, w = g.world, x = tx + 0.5, y = ty + 0.5;
    if (g.scene !== w || !WORMY.has(w.gen.biomeAt(x, y)) || this.turned.has(`${tx},${ty}`)) return;
    this.turned.add(`${tx},${ty}`);   // (digging and filling the same tile again and again finds no more)
    if (this.turned.size > 400) this.turned.delete(this.turned.values().next().value);
    const damp = !!g.days?.info?.rain || [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dy]) => w.water(x + dx, y + dy));
    this.spawnDrops({ x, y }, { drops: [['worm', 1, 2, WORM_P * (damp ? 2 : 1)]] });
  }

  // Clay (items.js clay; ?panaderia=0: none, as nothing is made of it): the soil of a bank, within CLAY_R of a river, a lake, a
  // marsh or the village's pond, gives two or three lumps the first time a tile is dug. None in sand, rock or snow
  clay(tx, ty) {
    const g = this.game, w = g.world, x = tx + 0.5, y = ty + 0.5, k = `${tx},${ty}`;
    if (!CLAY_ON || g.scene !== w || !CLAYEY.has(w.gen.biomeAt(x, y)) || this.clayed.has(k)) return;
    const wet = (px, py) => w.natWater(px, py) || (inBounds(px, py) && pondDist(px, py) < 1);
    let near = !!wet(x, y);
    for (let i = 0; i < 12 && !near; i++) { const a = i * Math.PI / 6; near = !!(wet(x + Math.sin(a) * CLAY_R, y + Math.cos(a) * CLAY_R) || wet(x + Math.sin(a) * CLAY_R / 2, y + Math.cos(a) * CLAY_R / 2)); }
    if (!near) return;
    this.clayed.add(k);   // (digging and filling the same tile again finds no more)
    if (this.clayed.size > 400) this.clayed.delete(this.clayed.values().next().value);
    this.spawnDrops({ x, y }, { drops: [['clay', 2, 3]] });
  }

  // Lo que suelta al romperse (poor: a tool about to break, one less of each, never below one: worntool.js)
  spawnDrops(o, rule, extra = false, poor = false) {
    for (let [id, min, max, chance = 1] of rule.drops) {
      if (extra) { max++; extra = false; }   // the skill sometimes gives one more
      if (Math.random() > chance) continue;
      if (id === 'semillas') {   // seeds of something that grows in this season
        const season = this.game.days.season, ok = Object.keys(CROPS).filter(c => CROPS[c].seasons.includes(season));
        if (!ok.length) continue;
        id = seedOf(ok[Math.floor(Math.random() * ok.length)]);
      }
      let n = min + Math.floor(Math.random() * (max - min + 1));
      if (poor && n > 1) n--;
      for (let i = 0; i < n; i++) {
        this.addDrop({ id, x: o.x + (Math.random() - 0.5) * 0.9, y: o.y + (Math.random() - 0.5) * 0.9, z: 4, vz: 50 + Math.random() * 40, t: 0, scene: this.game.scene });
      }
    }
  }

  // Putting into the world the station or the furniture held in the hand
  place(id, auto) {
    const g = this.game, t = this.pickTarget();
    if (auto) return;
    this.cooldown = COOLDOWN;
    if (!t?.ok) { this.float(t?.far ? tr('gather.too_far', { n: PLACE_REACH }) : t?.why || tr('why.place.no_room'), '#ffb0a0'); Audio.error(); return; }
    if (g.build.on && !g.build.canPay(id)) { this.float(tr('build.why.materials'), '#ffb0a0'); Audio.error(); return; }   // (what the chests nearby had may be gone: carry.js)
    if (t.moor) g.world.moorBoat(...t.moor);   // (the boat: moored in the water)
    else if (t.free) (t.up ? g.placeScene : g.scene).placeFree(id, t.fit, !!g.player.crouch); else (t.up ? g.placeScene : g.scene).place(...t.tile, id, t.rot);
    if (id === 'oil_lamp' && !t.moor && !g.build.on) g.handLamp?.setDown(t.up ? g.placeScene : g.scene, ...(t.free ? t.fit.anchor : t.tile), g.inv.slots[g.inv.selected]);   // (a clay lamp set down alight goes on burning its oil: handlamp.js)
    if (id === LAMP && !t.moor) lampPut(g, t.up ? g.placeScene : g.scene, ...(t.free ? t.fit.anchor : t.tile), g.build.on ? null : g.inv.slots[g.inv.selected]);   // (with the oil it had: lampoil.js)
    if (!t.moor && !t.up && g.scene === g.world) { const at = t.free ? t.fit.anchor : t.tile; g.rep?.placed(layerOf(id), at[0], at[1]); }   // (put back where you took it from: reputation.js)
    if (id === 'signpost' && t.free && g.build.carry?.signs && g.scene === g.world) g.places.roadside.write({ tile: t.fit.anchor }, g.build.carry.signs);
    const owner = g.build.on ? g.build.carry?.owner : null;   // (a petrol station being moved, whose it is: fuelpump.js)
    if (g.build.on) g.build.paid(id); else g.inv.take(g.inv.selected, 1);   // (while building, its materials are paid)
    this.chips(t.free ? t.fit.cx : t.tile[0] + 0.5, t.free ? t.fit.cy : t.tile[1] + 0.5, 'dirt', 8);
    Audio.place();
    if (ITEMS[id].place === 'station') g.stats?.add('estaciones', 1);
    if (ITEMS[id].place === 'station') this.float(tr('gather.station', { item: ITEMS[id].name }), '#fff3c0');
    if (id === 'pozo') this.float(tr('gather.well'), '#9ad0ff');
    if (watchtower(id)) { g.build.justPut(id, t.fit.anchor); this.float(tr('toast.watchtower.placed'), '#fff3c0'); }
    if (id === 'big_well') this.float(tr('toast.big_well.placed'), '#9ad0ff');
    if (id === 'shop_counter') this.float(tr('toast.shop_counter.placed'), '#fff3c0');
    if (id === 'wheelbarrow') this.float(tr('toast.wheelbarrow.placed'), '#fff3c0');
    if ((id === 'fuel_pump' || id === 'fuel_station') && !t.up && g.scene === g.world) g.fuelPump?.placed(t.free ? t.fit.anchor : t.tile, owner);   // (one's own: sells to the neighbours, fuelpump.js)
    if (id === 'cart' && g.scene === g.world) { g.cart?.placed(t.free ? t.fit.anchor : t.tile); this.float(tr('toast.cart.placed'), '#fff3c0'); }   // (yours, and your partner's: cart.js)
  }

  // Eat or drink what is in a slot. Refused (with why) when it would do nothing: not hurt, not hungry, no effect, and
  // not thirsty or it does not quench. What it gave floats up in its bar's colour ("hunger +25 %", "thirst +30 %")
  eat(slot) {
    const g = this.game, it = g.inv.slots[slot], def = it && foodDef(it);   // (fish: what that one feeds)
    if (it && ITEMS[it.id]?.med) { g.combat?.med?.take(it.id, slot); return; }   // (a painkiller or an antibiotic: medicine.js)
    if (!def?.food && !def?.heal && !def?.buff) return;
    const quench = thirstOf(def), N = g.needs;
    const hurt = g.combat && g.combat.hp < HP_MAX, hungry = g.combat && g.combat.hunger < HUNGER_MAX, thirsty = !!N && quench > 0 && N.thirst < THIRST_MAX;
    const stuff = !!def.food && !!g.combat?.survival && g.combat.nutri?.canStuff();   // (a full stomach still takes some more: it fattens, nutrition.js)
    const eases = !!g.combat?.survival && !!g.combat.nutri?.eases?.(it.id);   // (ill: a potion or a broth still helps, nutrition.js remedy)
    const herbal = !!g.combat?.survival && !!herbalOf(it.id);   // (an infusion is drunk for what it does: remedios)
    if (!hurt && !hungry && !thirsty && !def.buff && !stuff && !eases && !herbal) { this.float(tr(def.drink ? 'needs.not_thirsty' : 'needs.not_hungry'), '#d8e8ff'); return; }
    // (to the mouth, in the hand: three/actors.js bite; it stays in the hand while the gesture lasts. Riding too, plan U3)
    this.gesture('bite', it.id);
    const ate = { ...it };   // (as it was: a fish's freshness, for the poisoning)
    g.inv.take(slot, 1);
    if (g.combat?.survival) { g.combat.nutri?.remedy(ate.id); g.combat.nutri?.herbal(ate.id); }   // (a broth or a potion eases a sickness: nutrition.js, enfermar; an infusion, remedios)
    // (the kitchen's dishes take away more hunger with each cooking level)
    const cooked = RECIPES.some(r => r.out === it.id && r.station === 'cocina'), fed = def.food ? Math.max(1, Math.round(hungerOf(def) * (cooked ? 1 + (g.skills?.level('cocina') || 0) * 0.05 : 1))) : 0;
    if (fed && g.combat) { const was = g.combat.hunger; g.combat.feed(fed); const got = g.combat.hunger - was; if (got > 0) this.float(tr('item.restores.hunger', { n: pctOf(got) }), FLOAT_HUNGER); if (g.combat.survival) { g.combat.nutri?.eat(ate, fed, got, cooked); if (cooked) g.combat.mind?.feel('ate_well'); } }
    if (quench && N) { const was = N.thirst; N.quench(quench); const got = N.thirst - was; if (got > 0) this.float(tr('item.restores.thirst', { n: pctOf(got) }), FLOAT_THIRST); }
    if (g.combat) { const hp = def.heal || (g.combat.wounds?.off && def.food ? Math.ceil(def.food / 12) : 0); /* (food no longer heals: wounds mend by days, wounds.js; ?heridas=0 as before) */ if (hurt && hp) { const was = g.combat.hp; g.combat.heal(hp); const got = g.combat.hp - was; if (got > 0) this.float(tr('item.restores.health', { n: pctOf(got) }), FLOAT_HEALTH); } }
    if (def.buff) {
      const [kind, secs] = def.buff;
      g.buffs[kind] = g.time + secs;
      const name = BUFF_KINDS.has(kind) ? tr(`buff.name.${kind}`) : kind;
      this.float(secs >= 60 ? tr('buff.for_min', { name, n: secs / 60 }) : tr('buff.for_s', { name, n: secs }), '#ffe08a');
    }
    Audio.eat();
    this.cooldown = COOLDOWN;
  }

  // ---------- the canteen and the jug (items.js: canteen = the sips when full; the stack's s.sips, what is left) ----------
  // A sip from the one in that slot: SIP of thirst (needs.gulp plays its sound and its drops). Empty or not thirsty: why
  sip(slot = this.game.inv.selected) {
    const g = this.game, s = g.inv.slots[slot], def = s && ITEMS[s.id];
    if (!def?.canteen) return false;
    this.cooldown = COOLDOWN;
    if (!(s.sips > 0)) { this.float(tr('needs.canteen.empty', { item: itemNoun(s.id) }), '#ffb0a0'); Audio.error(); return false; }
    if (!g.needs || g.needs.thirst >= THIRST_MAX) { this.float(tr('needs.not_thirsty'), '#d8e8ff'); return false; }
    const was = g.needs.thirst;
    this.gesture('sip', s.id);   // (to the mouth, tipped up: three/actors.js sip)
    const foul = s.foul || 0;   // (still water in it, not boiled: needs.js drankFoul)
    if (!g.inv.infinite) { s.sips--; if (!s.sips) { delete s.sips; delete s.foul; } }   // (empty: no sips at all, as one just made)
    g.needs.gulp(SIP);
    if (foul) g.needs.drankFoul?.(foul, SIP);
    const got = g.needs.thirst - was;
    if (got > 0) this.float(tr('item.restores.thirst', { n: pctOf(got) }), FLOAT_THIRST);
    g.inv.changed();
    return true;
  }
  // The gesture of eating or drinking, with what goes to the mouth (the others see it too: live.js st.ei)
  gesture(k, id) {
    const g = this.game, p = g.player;
    if (!p || !g.social?.canEmote?.(p)) return;
    g.social.emote(p, k);
    if (p.emote?.k === k) p.emote.item = id;
  }
  // Fill the canteen or the jug in that slot to the top (at a river, a lake or a well: whoever offers it checks the water).
  // false if it is not one, or it is already full
  fillCanteen(slot = this.game.inv.selected) {
    const g = this.game, s = g.inv.slots[slot], def = s && ITEMS[s.id];
    if (!def?.canteen || (s.sips || 0) >= def.canteen) return false;
    if (s.foul) { s.foul = Math.round(s.foul * (s.sips || 0) / def.canteen * 100) / 100; if (!(s.foul >= 0.01)) delete s.foul; }   // (clean water thins what still water was left in it)
    s.sips = def.canteen;
    g.inv.changed();
    this.cooldown = COOLDOWN;
    Audio.plop();   // (as filling it at a river: needs.fillHeld)
    this.float(tr('needs.canteen.filled', { item: itemNoun(s.id), n: s.sips, max: def.canteen }), FLOAT_THIRST);
    return true;
  }
  // Is this target the needs' (filling a canteen at fresh water: needs.target)?
  fills(t) { return !!t?.use && !!this.game.needs && OFFERED.get(t) === this.game.needs; }
  // No stamina left (needs.js): tools go slower, never stop
  tired() { return !!this.game.needs?.exhausted; }

  // Dropping objects from the backpack onto the ground, in front of the player
  throwOut(id, n, extra) {
    const p = this.game.player;
    if (!p) return false;
    if (BULKY_PARTS[id]) { for (const [m, k] of BULKY_PARTS[id]) this.throwOut(m, n * k); return true; }   // (a big thing is never a drop: its parts)
    if (DROP_PHYS_ON) { this.toss(p, id, n, extra); return true; }
    for (let i = 0; i < n; i++) this.addDrop({ id, extra, x: p.x + p.face.x * 1.2 + (Math.random() - 0.5) * 0.4, y: p.y + p.face.y * 1.2 + (Math.random() - 0.5) * 0.4, z: 6, vz: 40, t: -1.5, scene: this.game.scene });
    return true;
  }
  // (soltarfisica) Out of the hand, HAND_H over the feet, with the facing and the walk's speed: a few at most (TOSS_MOST), the
  // rest in them as their count, so that a pocketful is a few things falling and not fifty (dropphysics.js)
  toss(p, id, n, extra) {
    const sc = this.game.scene, k = Math.min(n, TOSS_MOST), wet = p.boat || p.aboard || p.swim;
    let h0 = groundAt(sc, p.x, p.y) + Math.max(p.z || 0, p.floor || 0) + HAND_H + (p.mount ? 0.9 : 0);   // (on horseback: from up there)
    if (wet) h0 = Math.max(h0, waterY(p.x, p.y) + HAND_H * 0.6);
    for (let i = 0; i < k; i++) {
      const a = (Math.random() - 0.5) * 0.5, c = Math.cos(a), s = Math.sin(a), fx = p.face.x * c - p.face.y * s, fy = p.face.x * s + p.face.y * c, v = TOSS_V + Math.random() * 0.6;
      const m = Math.floor(n / k) + (i < n % k ? 1 : 0), d = { id, extra, x: p.x + fx * 0.25, y: p.y + fy * 0.25, z: 0, vz: 0, t: -1.5, scene: sc };
      if (m > 1) d.count = m;
      this.addDrop(launch(d, h0, fx * v + (p.vx || 0), fy * v + (p.vy || 0), 1.2 + Math.random() * 0.6));
    }
  }
  // (soltarfisica) Thrown with the arm, power 0 to 1 (Q held: game.js tossRelease): in an arc ahead, the further the lighter it is
  hurl(p, id, n, extra, power) {
    const sc = this.game.scene, k = Math.min(n, TOSS_MOST), wet = p.boat || p.aboard || p.swim;
    let h0 = groundAt(sc, p.x, p.y) + Math.max(p.z || 0, p.floor || 0) + HURL_H + (p.mount ? 0.9 : 0);
    if (wet) h0 = Math.max(h0, waterY(p.x, p.y) + HAND_H * 0.6);
    for (let i = 0; i < k; i++) {
      const m = Math.floor(n / k) + (i < n % k ? 1 : 0), top = HURL_V / (1 + HURL_KG * weightOf(id) * m), v = TOSS_V + Math.max(0, top - TOSS_V) * power, vh = v * Math.cos(HURL_UP * power), a = k > 1 ? (i - (k - 1) / 2) * 0.1 : 0;
      const fx = p.face.x - p.face.y * a, fy = p.face.y + p.face.x * a, d = { id, extra, x: p.x + fx * 0.3, y: p.y + fy * 0.3, z: 0, vz: 0, t: -1.5, scene: sc };
      if (m > 1) d.count = m;
      this.addDrop(launch(d, h0, fx * vh + (p.vx || 0), fy * vh + (p.vy || 0), v * Math.sin(HURL_UP * power) + 0.8));
    }
  }
  // One more object on the ground (playing together, everyone sees it)
  addDrop(d) {
    if (BULKY_PARTS[d.id]) { for (const [m, k] of BULKY_PARTS[d.id]) for (let i = 0; i < k * (d.count || 1); i++) this.addDrop({ ...d, id: m, count: undefined }); return; }   // (its parts: a big thing would never be picked up)
    this.drops.push(dated(d)); this.game.live.dropped(d);   // (food with its day, to go on going off on the ground: groundsave.js)
  }




}

