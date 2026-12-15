// The clothes shop (ROADMAP FASE 6 «Tiendas de ropa»; ?tiendaropa=0, opciones.js: no clothes counter built, none open, no
// fitting, as before). A counter the player builds with B › Outside at a workbench (three/clothesshop3d.js: folded clothes
// on an oak counter, a rail of hanging coats and shirts, a dress form), kept by a shop assistant during shop hours
// (OPEN_HOURS): E on it opens the clothier's window (economy.js SHOPS.clothier), the garments the game has by the village
// season (coats, gloves and lined boots in the cold months, linen and straw hats in the warm ones, the everyday clothes all
// year). Every garment there (and at Marta's) can be tried on first: the fitting (ui/shop.js) shows you in 3D wearing it,
// nothing changes until you pay. Its customers stand at +z, as the gun counter's.
// The assistant (ClothesShop, a system): one woman for each counter near you, always the same one for the same counter (name, looks:
// hamletfolk.js lookOf, dressed in what there is), at its end in shop hours, folding (three/trades3d.js). E on her: a word and her
// window; Y greets her (social.js, as a hamlet's resident). Knocked down or gone, nobody serves (deaths.js: until the next day).
// Nothing of her is saved or sent: every game works her out alike. Where no spot by the counter is free, or up on an upper
// floor, there is nobody and the counter serves itself. She comes and goes while nobody is looking.
// Local and per player: each player's money and bag (guests keep their own saves); the counter is a piece of the world (the
// host's, as any other). A counter already built stays drawn and is taken down as usual with the switch off.
//   CLOTHES_ON, CLOTHES_COUNTER, OPEN_HOURS, clothesAction(g, o, pick) (game.js), openClothier(g, key), ClothesShop (game.clothes)
import { Audio } from './audio.js';
import { t, tList } from './i18n.js';
import { hud } from './ui/hud.js';
import { apagada } from './opciones.js';
import { Person } from './entities.js';
import { collide } from './physics.js';
import { parsePlaced } from './pieces.js';
import { Profile } from './accounts.js';
import { reportFault } from './faults.js';
import { lookOf } from './hamletfolk.js';
import { CHUNK } from './world/gen.js';
import { dxOf, nearX, wrapIndex } from './world/planet.js';

export const CLOTHES_ON = !apagada('tiendaropa');
export const CLOTHES_COUNTER = 'clothes_counter';
export const OPEN_HOURS = [9, 20];   // (a village shop's day: the assistant opens at nine and closes at eight)

export const clothierOpen = g => { const h = g.days?.hour ?? 12; return h >= OPEN_HOURS[0] && h < OPEN_HOURS[1]; };

// game.js action on a built clothes counter (null: as any other piece, with the switch off or away from the world)
export function clothesAction(g, o, pick) {
  if (!CLOTHES_ON || g.scene !== g.world) return null;
  return { text: t('clothier.counter'), run: () => openClothier(g, o.tile ? `${o.tile[0]},${o.tile[1]}` : null), alt: pick };
}
// key: the counter's tile, "tx,ty" (its assistant has to be up to serve)
export function openClothier(g, key = null) {
  if (g.law?.jailed) return false;
  if (!clothierOpen(g) && g.gamemode !== 'creative') { hud.toast(t('clothier.closed', { from: OPEN_HOURS[0], to: OPEN_HOURS[1] })); Audio.error(); return false; }
  if (key && g.clothes?.down(key) && g.gamemode !== 'creative') { hud.toast(t('clothier.nobody')); Audio.error(); return false; }
  g.onShop?.('clothier');
  return true;
}

// ---------- the assistant ----------
const NEAR = 26, SCAN = 1, SHOWN = 14;   // m: counters looked at; s between looks; m within which she is not seen to appear or vanish
const TALK_R = 1.3, WALK = 1.15;
// Where she may stand, in the counter's own axes (x its width, z its front): at its free end, by the dress form, behind the rail
const SPOTS = [[-0.84, -0.2], [1.2, -0.2], [0, -0.92]];
const fidOf = key => `hf:shop:${key}`;   // (her key in a fist fight and among the dead, as a hamlet's resident's: brawl.js, deaths.js)
const BODY = 0.24, AT = { x: 0, y: 0 };
const CLOTHS = ['#2e8a8a', '#6a4ab8', '#b84a8a', '#3a5ab8', '#4a4a5a', '#6a4a2e'];

// Always the same one for the same counter: the first woman of the draws (the lines speak of her as one)
function assistantOf(tx, ty) {
  const id = (Math.imul(tx, 7919) ^ Math.imul(ty, 104729)) & 0xffffff;
  let q = null;
  for (let i = 0; i < 12; i++) { q = lookOf(id, i, 'farmers'); if (q.look.sex === 'chica') break; }
  return { name: q.name, look: { ...q.look, outfit: 'chaleco', cloth: CLOTHS[id % CLOTHS.length] } };
}

export class ClothesShop {
  constructor(game) { this.game = game; this.all = new Map(); this.people = []; this.scanT = 0; this.sig = ''; this.fresh = true; }
  reset() { this.all.clear(); this.people = []; this.scanT = 0; this.sig = ''; this.fresh = true; }
  get on() { return CLOTHES_ON && !Profile.server && !!this.game.world && this.game.scene === this.game.world; }
  byId(fid) { for (const C of this.all.values()) if (C.who?.fid === fid) return C.who; return null; }
  // Is the assistant of that counter in no state to serve: knocked out, in a fight, or dead until tomorrow?
  down(key) { const w = this.all.get(key)?.who, g = this.game, fid = fidOf(key); return !!g.deaths?.gone?.(fid) || (!!w && (!!w.down || !!w.dead || !!g.brawl?.holds?.(fid))); }

  // The counters in the chunks round the player: kept by their tile
  scan(p) {
    const w = this.game.world, cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK), sig = `${cx},${cy},${w.touches}`;
    if (sig === this.sig) return;
    this.sig = sig;
    const seen = new Set();
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const d = w.deltas.get(`${wrapIndex(cx + i, CHUNK)},${cy + j}`);
      if (!d?.placed) continue;
      for (const key in d.placed) {
        const raw = d.placed[key];
        if (typeof raw !== 'string' || !raw.startsWith(CLOTHES_COUNTER)) continue;
        const [id, rot] = parsePlaced(raw), [tx, ty] = key.split(',').map(Number);
        if (id !== CLOTHES_COUNTER) continue;
        const [x, y, yaw] = d.pos?.[`placed:${key}`] || [tx + 0.5, ty + 0.5, (rot || 0) % 4 * Math.PI / 2];
        seen.add(key);
        let C = this.all.get(key);
        if (!C) this.all.set(key, (C = { key, tx, ty, x, y, yaw, post: null, who: null }));
        Object.assign(C, { x, y, yaw });
        C.post = undefined;   // (looked for again once you are near: staff)
      }
    }
    for (const key of this.all.keys()) if (!seen.has(key)) this.all.delete(key);   // (taken down, or far: she goes with it)
  }
  // The first free spot by the counter: nothing solid there, dry, and no wall or fence between. null: none
  spotOf(C, w) {
    const ux = Math.cos(C.yaw), uy = -Math.sin(C.yaw), fx = Math.sin(C.yaw), fy = Math.cos(C.yaw), list = w.collidersNear(C.x, C.y).filter(c => !c.npc && !c.dig && !c.pond && !c.up && !c.stair && !c.mattress && c.deck === undefined && c.top === undefined);
    for (const [a, b] of SPOTS) {
      const x = C.x + ux * a + fx * b, y = C.y + uy * a + fy * b;
      AT.x = x; AT.y = y;
      collide(AT, list, BODY);
      if (Math.hypot(AT.x - x, AT.y - y) > 0.02 || (w.waterDepth?.(x, y) || 0) > 0.05 || !w.reaches(C.x, C.y, x, y, true)) continue;
      return [x, y];
    }
    return null;
  }
  // Would the player see her come or go? (near, in sight and in front of them)
  watched(p, at) {
    const dx = dxOf(at[0], p.x), dy = at[1] - p.y, d = Math.hypot(dx, dy);
    if (d > SHOWN) return false;
    if (d < 1) return true;   // (one is standing there)
    return dx * (p.face?.x ?? 0) + dy * (p.face?.y ?? 1) > -0.2 * d && this.game.world.reaches(p.x, p.y, nearX(at[0], p.x), at[1]);
  }

  update(dt) {
    const g = this.game, p = g.player;
    if (!this.on || !p) return;
    if ((this.scanT -= dt) <= 0) {
      this.scanT = SCAN;
      this.scan(p);
      if (this.all.size || this.people.length) this.staff(p);
      this.fresh = false;
    }
    if (this.people.length) this.tend(Math.min(0.1, dt || 0));
  }
  // Who is at the counters now: in shop hours, one each where there is a spot
  staff(p) {
    const open = clothierOpen(this.game), list = this.people;
    list.length = 0;
    for (const C of this.all.values()) {
      const near = Math.hypot(dxOf(C.x, p.x), C.y - p.y) < NEAR;
      if (near && C.post === undefined) C.post = this.spotOf(C, this.game.world);
      const want = open && near && !!C.post;
      if (want && !C.who) {
        if (this.game.deaths?.gone?.(fidOf(C.key))) continue;
        if (this.fresh ? Math.hypot(dxOf(C.post[0], p.x), C.post[1] - p.y) < 0.6 : this.watched(p, C.post)) continue;   // (just loaded: already there)
        const q = assistantOf(C.tx, C.ty);
        C.who = Object.assign(new Person({ x: C.post[0], y: C.post[1], look: q.look }), { name: q.name, trade: 'clothier', temper: 'kind', resident: true, here: true, at: 'work', path: [], hold: 0, fid: fidOf(C.key), shop: C.key, said: 0 });
        this.face(C, C.who);
      } else if (!want && C.who && !C.who.talking && !this.game.brawl?.holds?.(C.who.fid) && !this.watched(p, [C.who.x, C.who.y])) C.who = null;
      if (C.who) list.push(C.who);
    }
  }
  face(C, who) { who.faceTo(Math.sin(C.yaw), Math.cos(C.yaw)); }
  // Each frame: in a fight brawl.js moves her; after it she walks back to her place; else she stands at it, turned to whoever
  // greets her for a moment (social.js reply)
  tend(dt) {
    const g = this.game, B = g.brawl, D = g.deaths?.any() ? g.deaths : null;
    for (const who of this.people) {
      const C = this.all.get(who.shop);
      if (!C || B?.drive(who, dt)) continue;
      if (D?.gone(who.fid)) { who.hidden = who.dead = true; who.down = null; who.fight = false; who.vx = who.vy = 0; continue; }
      if (who.dead || who.hidden) { who.dead = who.hidden = false; who.here = true; if (C.post) { who.x = C.post[0]; who.y = C.post[1]; } this.face(C, who); }
      if (who.path?.length) who.path.length = 0;   // (brawl.js leaves its own)
      if (who.talking || !C.post) { who.vx = who.vy = 0; continue; }
      if (who.hold > 0) { who.hold -= dt; who.vx = who.vy = 0; if (who.hold <= 0) { this.face(C, who); who.faceOld = null; } continue; }
      const dx = C.post[0] - who.x, dy = C.post[1] - who.y, d = Math.hypot(dx, dy), step = WALK * dt;
      if (d < 1e-3) continue;
      if (d <= step || d > 30) { who.x = C.post[0]; who.y = C.post[1]; who.vx = who.vy = 0; who.at = 'work'; this.face(C, who); continue; }
      who.at = 'way'; who.vx = dx / d * WALK; who.vy = dy / d * WALK; who.x += who.vx * dt; who.y += who.vy * dt; who.step += step * 3.2; who.faceTo(dx, dy);
    }
  }
  entities(scene) { return this.people.length && this.on && scene === this.game.world ? (this.people.some(w => w.hidden) ? this.people.filter(w => !w.hidden) : this.people) : null; }
  ready(who) { return !who.hidden && !who.down && !who.dead && !this.game.brawl?.holds?.(who.fid); }
  aimables(p, sc, box) {
    if (!this.people.length || !this.on || sc !== this.game.world) return null;
    let out = null;
    for (const e of this.people) if (this.ready(e) && Math.hypot(dxOf(e.x, p.x), e.y - p.y) < 4) (out ||= []).push({ kind: 'sys', e, box: box(nearX(e.x, p.x), e.y, 0.35, 0.35, 0, this.game.view3d?.personHeight?.(e, 1.6) ?? 1.6), act: () => this.action(e) });
    return out;
  }
  interact(p, sc) {
    if (!this.people.length || !this.on || sc !== this.game.world || p.z > 1.5) return null;
    for (const e of this.people) if (this.ready(e) && Math.hypot(dxOf(e.x, p.x), e.y - p.y) < TALK_R) return this.action(e);
    return null;
  }
  action(e) { return { text: t('place.resident.talk', { name: e.name }), run: () => { this.talk(e); } }; }
  // A word with her: her greeting, then the clothes, advice for the season, or goodbye
  async talk(who) {
    const g = this.game, p = g.player;
    if (g.busy || who.talking || !p) return;
    const n = who.said++, line = key => { const l = tList(key); return l[n % (l.length || 1)] || ''; };
    let k = 2;
    g.busy = true; who.talking = true;
    who.faceTo(dxOf(p.x, who.x), p.y - who.y);
    g.social?.emote(who, 'nod');
    try {
      if (!clothierOpen(g)) await hud.say(who.name, [t('clothier.say.closing', { from: OPEN_HOURS[0] })], { e: who });
      else {
        await hud.say(who.name, [line(g.days?.info?.rain ? 'clothier.say.rain' : 'clothier.say.hello')], { e: who });
        k = await hud.ask(who.name, t('clothier.say.what'), [t('clothier.opt.shop'), t('clothier.opt.advice'), t('clothier.opt.bye')]);
        if (k === 1) await hud.say(who.name, [line(`clothier.say.season_${g.days?.season ?? 0}`), t('clothier.say.cut')], { e: who });
      }
    } catch (e) { reportFault(e, 'ClothesShop.talk'); } finally {
      g.busy = false; who.talking = false;
      const C = this.all.get(who.shop);
      if (C) this.face(C, who);
    }
    if (k === 0) openClothier(g, who.shop);
  }
}
