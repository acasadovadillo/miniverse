// Fences that break and knocking down (docs/planes/PLAN-construccion-realista.md §3.1; decision 3 = A: only a wooden fence is
// broken by a vehicle, mended with the hammer, and a house never falls by itself). The records and the numbers: wreckrules.js.
//   - A motor vehicle this game drives (vehicles.js driving → ram) going faster than ramSpeed(its mass) into a wooden fence breaks
//     each tile of it its front (or its back, reversing) is about to reach: the tile is marked broken in its chunk (world/scenes.js
//     setBroke: d.broke, synced as any change of a chunk; whose fence it is does not matter, it is physics), so the fence is drawn
//     snapped with its rails on the ground (three/build3d.js) and has no collider (scenes.js addBuilt, so physics3d.js rebuilds the
//     chunk without it before the vehicle gets there); the vehicle loses some of its speed (ramLoss), a few planks fly (debris,
//     local, only drawn: three/wreck3d.js) and it cracks. Its piece stays where it was: plans, wear and whose it is do not change.
//   - The hammer in hand, aimed at a broken fence: "Repair the fence · 1 plank", MEND_HITS swings, and it is whole again (free in
//     creative). Anybody may mend anybody's: it only puts back.
//   - The sledgehammer (items.js, made at the workbench) aimed at a wall, a door, a window, a post, a fence or a gate: knockHits
//     blows (stone takes more than wood), with dust, and it comes down as taking it down with B does (the same protections: the
//     plots of others, the places somebody lives in, the inn, the office with somebody in the cell, and a wall that holds a roof;
//     build.js takeDown), but what B would give back is left on the tile as rubble (d.rubble), which E picks up; meanwhile nothing
//     is built there. Up on an upper floor, what comes back goes straight into the backpack. Downstairs only what is downstairs:
//     never a roof (it is not of the placed layer).
// Nothing of it runs each frame but a check of the vehicle this game drives (a few tiles ahead of it, only over the speed), the
// swing on its way and the planks in the air.
import { PIECES, parsePlaced } from './pieces.js';
import { ITEMS } from './items.js';
import { CHUNK } from './world/gen.js';
import { wrapX, dxOf, nearX, wrapIndex } from './world/planet.js';
import { inTavern } from './world/village.js';
import { UP_H } from './world/storey.js';
import { aabb } from './world/fit.js';
import { HAMMER_REACH } from './plans.js';
import { matText } from './build.js';
import { gestureDur, HIT_K } from './gestures.js';
import { CAM } from './camera.js';
import { Audio } from './audio.js';
import { Profile } from './accounts.js';
import { t } from './i18n.js';
import { WRECK_ON, WOOD_FENCES, ramSpeed, ramLoss, RAM_LOSS_MAX, MEND_HITS, MEND_COST, SLEDGE, KNOCKS, knockHits, rubbleKind, rubbleMats, DEBRIS_EACH, DEBRIS_MAX, DEBRIS_S } from './wreckrules.js';

export { SLEDGE, DEBRIS_MAX } from './wreckrules.js';
const SLEDGE_REACH = 3;           // tiles from the player to what the sledgehammer hits
const SLEDGE_SWING = 0.95, SKILL = 0.03, TIRED = 1.5;   // s a blow takes, less with each level of building; with no stamina, slower
const AIM_MS = 100, WHY_MS = 250, PROG_S = 20;
const RUBBLE_R = 1.4;             // tiles: E without a mouse picks up the nearest rubble this near
const known = id => !!ITEMS[id];
const costOf = id => (Object.hasOwn(PIECES, id) ? PIECES[id]?.cost : null);   // (what a rubble record may give back at most: wreckrules.js rubbleMats)

export class Wreck {
  constructor(game) {
    this.game = game;
    this.on = WRECK_ON;
    this.world = null;
    this.debris = [];               // planks in the air: { x, y, h, vx, vy, vh, yaw, spin, tilt, tv, floor, t, life }
    this.strike = null;             // a blow on its way: { e, at, slot, item }
    this.prog = { key: '', n: 0, at: -1e9 };
    this.aimed = { t: -1e9, frame: -1, tool: '', e: null };
    this.whyMemo = { key: '', t: -1e9, v: '' };
    this.saidAt = -1e9; this.said = '';
    this.seen = new Set();
    this.tg = { use: () => this.use(), auto: true, still: true, label: '', e: null };
    this.R = { text: '', target: { kind: 'wreck', tile: null, box: null }, k: 0, dim: false };
  }
  reset() {
    this.world = this.game.world;
    this.debris.length = 0; this.strike = null; this.prog.key = ''; this.prog.n = 0; this.aimed.e = null; this.aimed.t = -1e9;
  }
  onDeath() { this.strike = null; }
  onEnd() { this.strike = null; this.debris.length = 0; }

  // ---------- the vehicle ----------
  // Each step of the vehicle this game simulates (vehicles.js driving; D: drive.js Drive). Over its speed, the wooden fences just
  // ahead of the side it goes to are broken, and it loses some speed
  ram(D) {
    const g = this.game, w = g.world;
    if (!this.on || !w || g.scene !== w || !D?.ok || !D.body) return;
    const m = D.m || D.S.mass, av = Math.abs(D.v);
    if (!(av > ramSpeed(m))) return;
    const f = D.forward(), sg = D.v < 0 ? -1 : 1, S = D.S, hx = S.half[0] + 0.2, front = S.half[2] + sg * (S.boxZ || 0);
    const fx = f.x * sg, fy = f.z * sg, ahead = 0.3 + av * 0.12, h = D.cur?.h, seen = this.seen;
    let n = 0;
    seen.clear();
    for (const d of [0.05, ahead / 2, ahead]) for (const l of [-hx, -hx / 2, 0, hx / 2, hx]) {
      const x = wrapX(D.x + fx * (front + d) - fy * l), y = D.y + fy * (front + d) + fx * l, tx = Math.floor(x), ty = Math.floor(y), k = `${tx},${ty}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const raw = w.at('placed', tx, ty);
      if (!raw || !WOOD_FENCES.has(parsePlaced(raw)[0]) || w.brokeAt(tx, ty)) continue;
      if (Number.isFinite(h) && Math.abs(h - w.surfaceAt(tx + 0.5, ty + 0.5)) > 1.2) continue;   // (a fence on a terrace above or below it)
      if (this.breakAt(tx, ty, D)) n++;
    }
    if (!n) return;
    const k = Math.min(RAM_LOSS_MAX, n * ramLoss(m)), lv = D.body.linvel();
    D.body.setLinvel({ x: lv.x * (1 - k), y: lv.y, z: lv.z * (1 - k) }, true);
  }
  breakAt(tx, ty, D) {
    const g = this.game, w = g.world;
    if (!w.setBroke(tx, ty, { t: Date.now(), by: Profile.id || 'me' })) return false;
    const lv = D.body.linvel(), x = tx + 0.5, y = ty + 0.5;
    this.burst(x, y, w.surfaceAt(x, y), lv.x, lv.z);
    g.gather?.chips(x, y, 'wood', 10);
    Audio.chop(); Audio.hammer('wood');
    return true;
  }
  // The planks of a fence flying off the way it was hit (the vehicle's velocity vx, vy, m/s)
  burst(x, y, floor, vx, vy) {
    const D = this.debris;
    for (let i = 0; i < DEBRIS_EACH; i++) {
      if (D.length >= DEBRIS_MAX) D.shift();
      const r = Math.random, k = 0.45 + r() * 0.35;
      D.push({ x: x + (r() - 0.5) * 0.5, y: y + (r() - 0.5) * 0.5, h: floor + 0.35 + r() * 0.5, vx: vx * k + (r() - 0.5) * 2.5, vy: vy * k + (r() - 0.5) * 2.5, vh: 2 + r() * 2.5,
        yaw: r() * 6.28, spin: (r() - 0.5) * 12, tilt: r() * 6.28, tv: (r() - 0.5) * 14, floor: floor + 0.02, t: 0, life: DEBRIS_S * (0.8 + r() * 0.4) });
    }
  }
  // Simple throws: they fall, bounce a little, slide to a stop and, at the end, shrink away
  fly(dt) {
    const D = this.debris;
    for (let i = D.length - 1; i >= 0; i--) {
      const b = D[i];
      b.t += dt;
      if (b.t >= b.life) { D.splice(i, 1); continue; }
      b.vh -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.h += b.vh * dt; b.yaw += b.spin * dt; b.tilt += b.tv * dt;
      if (b.h <= b.floor) {
        b.h = b.floor; b.vh = b.vh < -1.5 ? -b.vh * 0.25 : 0;
        const k = Math.max(0, 1 - 6 * dt); b.vx *= k; b.vy *= k; b.spin *= k; b.tv *= k;
        if (!b.vh) b.tilt = Math.round(b.tilt / Math.PI) * Math.PI;   // (lying flat)
      }
    }
  }

  update(dt) {
    const g = this.game;
    if (this.strike && g.time >= this.strike.at) { const S = this.strike; this.strike = null; this.land(S); }
    if (this.debris.length) this.fly(Math.min(dt, 0.05));
  }

  // ---------- the hammer and the sledgehammer ----------
  // What gather.js asks every system: the hammer at a broken fence (after plans.js, before wear.js), the sledgehammer at a piece
  target(p, held, def) {
    const g = this.game, tool = def?.tool;
    if (!this.on || (tool !== 'hammer' && tool !== SLEDGE) || !p || g.scene !== g.world || g.build.on) return null;
    const e = this.aim(tool);
    if (!e) return null;
    this.tg.e = e; this.tg.label = this.label(e);
    return this.tg;
  }
  aim(tool) {
    const g = this.game, A = this.aimed, now = performance.now();
    if (A.tool === tool && (A.frame === g.frameNo || now - A.t < AIM_MS)) return A.e && this.still(A.e) ? A.e : null;
    A.frame = g.frameNo; A.t = now; A.tool = tool;
    return (A.e = this.look(tool));
  }
  // What one sees under the cursor (build.js pick, as taking down with B), or without a mouse the tile in front
  look(tool) {
    const g = this.game, p = g.player, B = g.build;
    let hit = null;
    if (g.mouse?.in) { hit = B.pick(); if (!hit || hit.plan || hit.layer !== 'placed') return null; }
    else {
      const sc = B.scene, tx = Math.floor(p.x + p.face.x), ty = Math.floor(p.y + p.face.y);
      if (!sc?.at?.('placed', tx, ty)) return null;
      hit = { tile: [tx, ty], layer: 'placed', o: null, box: null };
    }
    return this.entry(tool, hit);
  }
  entry(tool, hit) {
    const g = this.game, B = g.build, sc = B.sceneOf(hit), [tx, ty] = hit.tile, raw = sc.at('placed', tx, ty), id = raw && parsePlaced(raw)[0], P = id && PIECES[id];
    if (!P || ITEMS[id]) return null;
    const mend = tool === 'hammer';
    if (mend ? !(sc === g.world && sc.brokeAt(tx, ty)) : !KNOCKS.has(P.kind)) return null;
    const key = `${mend ? 'mend' : 'knock'}:${sc === g.world ? '' : 'u'}${tx},${ty}`, old = this.aimed.e;
    const e = old?.key === key && old.id === id ? old : { key, mend, tile: [tx, ty], tx, ty, id, hits: mend ? MEND_HITS : knockHits(id, P) };
    const L = sc === g.world ? 0 : UP_H, tall = P.kind === 'wall' || P.kind === 'door' || P.kind === 'post' ? 2.8 : 1;
    e.sc = sc; e.hit = hit; e.box = hit.box || { ...aabb(tx, ty, tx + 1, ty + 1), y0: L, y1: L + tall };
    return e;
  }
  // Is it still there as it was aimed at?
  still(e) {
    const raw = e.sc.at('placed', e.tx, e.ty);
    return !!raw && parsePlaced(raw)[0] === e.id && (!e.mend || e.sc.brokeAt(e.tx, e.ty));
  }
  far(e) { const p = this.game.player; return Math.hypot(dxOf(e.tx + 0.5, p.x), e.ty + 0.5 - p.y) > (e.mend ? HAMMER_REACH : SLEDGE_REACH); }
  // Why not now ('': it can). The sledgehammer: as taking it down with B (build.js takeDown, lotNo, lived, holds), said quietly
  why(e) {
    const M = this.whyMemo, now = performance.now();
    if (M.key === e.key && now - M.t < WHY_MS && M.e === e) return M.v;
    M.key = e.key; M.t = now; M.e = e;
    return (M.v = this.whyNow(e));
  }
  whyNow(e) {
    const g = this.game, p = g.player;
    if (p.mount || p.boat || p.aboard) return t('build.why.riding');
    if (g.carry?.handsBusy()) return t('build.why.hands');
    if (this.far(e)) return t('build.why.far');
    if (e.mend) {
      if (g.admin) return '';
      const lack = g.plans.lacking(MEND_COST);
      return lack.length ? t('build.why.lack', { what: matText(lack) }) : '';
    }
    const deed = g.build.lotOf(e.tile);
    if (deed) return g.lots.whyOf(deed);   // (a house for sale too: lothouses.js)
    if (e.sc.ownAt && !e.sc.ownAt('placed', e.tx, e.ty)) { const w = this.livedWhy(e.tile); if (w) return w; }
    if (g.build.holds(e.hit)) return t('build.why.holds_roof');
    return '';
  }
  // (build.js lived, without saying it)
  livedWhy(tile) {
    const g = this.game;
    if (g.admin || g.scene !== g.world) return '';
    if (inTavern(tile[0] + 0.5, tile[1] + 0.5)) return t('inn.why.anselmo');
    if (g.law?.protects(tile)) return t('law.why.occupied');
    const who = g.places?.livedAt?.(...tile);
    return who ? t(`place.${who}_no`) : '';
  }
  label(e) {
    const why = this.why(e), item = PIECES[e.id], g = this.game;
    if (e.mend) return why ? t('wreck.hint.why', { why }) : g.admin ? t('wreck.hint.mend_free') : t('wreck.hint.mend', { cost: matText(MEND_COST) });
    return why ? t('wreck.hint.why_knock', { item, why }) : t('wreck.hint.knock', { item });
  }
  // The row at it, with its ring of blows (ui/prompts.js)
  row() {
    const g = this.game;
    if (!this.on || !g.player || g.mode !== 'play' || g.busy || g.build.on || g.gather.target !== this.tg) return null;
    const e = this.tg.e, R = this.R;
    if (!e) return null;
    const why = this.why(e);
    R.text = why || (e.mend ? (g.admin ? t('wreck.prompt.mend_free') : t('wreck.prompt.mend', { cost: matText(MEND_COST) })) : t('wreck.prompt.knock', { item: PIECES[e.id] }));
    R.dim = !!why;
    R.k = this.prog.key === e.key ? this.prog.n / e.hits : 0;
    R.target.kind = 'wreck:' + (e.mend ? 'mend' : 'knock'); R.target.tile = e.tile; R.target.box = e.box;
    return R;
  }
  // (its outline, when it is what one sees: game.js highlight)
  outline() { const g = this.game, e = g.gather.target === this.tg ? this.tg.e : null; return e?.hit?.o && !g.busy ? { kind: 'placed', o: e.hit.o, yaw: e.hit.o.yaw, box: e.hit.box } : null; }
  // In hand: a click, or each frame while it is held (gather.use; as wear.js use and swing)
  use() {
    const G = this.game.gather, e = this.tg.e;
    if (e && this.swing(e) && G.tired()) G.cooldown /= TIRED;
  }
  swing(e) {
    const g = this.game, G = g.gather, p = g.player, P = g.plans;
    if (this.strike || G.cooldown > 0 || !P.moved()) return false;
    const why = this.whyNow(e);
    if (why) {
      const now = performance.now();
      G.cooldown = 0.3;
      if (now - this.saidAt > 1500 || why !== this.said) { G.float(why, '#ffb0a0'); Audio.error(); this.said = why; }
      this.saidAt = now;
      return false;
    }
    this.said = '';
    const item = e.mend ? 'hammer' : SLEDGE, T = e.mend ? P.swingTime() : SLEDGE_SWING * (1 - SKILL * (g.skills?.level('construccion') || 0)) * (G.tired() ? TIRED : 1);
    G.cooldown = T; G.swing = 0.25; G.swingItem = item;
    const dx = dxOf(e.tx + 0.5, p.x), dy = e.ty + 0.5 - p.y, d = Math.hypot(dx, dy);
    if (d > 0.35 && !p.moving && !CAM.first) { p.face = { x: dx / d, y: dy / d }; p.dir = [dx, dy]; }
    // (the sledgehammer lands when its swing does: gestures.js, the pick's 'golpe'; the hammer as wear.js)
    this.strike = { e, item, at: g.time + (e.mend ? T * 0.55 : gestureDur('golpe', T) * HIT_K.golpe), slot: e.mend ? P.slot() : g.inv.selected };
    return true;
  }
  land(S) {
    const g = this.game, e = S.e, Q = this.prog;
    if (!this.still(e) || !g.player) { Audio.swish(); return; }
    g.gather.spend(S.item, S.slot);
    const b = e.box, x = b.x, y = b.y, stone = rubbleKind(PIECES[e.id].cost) !== 'wood';
    if (e.mend) { g.gather.chips(x, y, 'wood', 5); Audio.hammer('wood'); }
    else { g.gather.chips(x, y, stone ? 'mortar' : 'sawdust', 7); g.gather.chips(x, y, stone ? 'stone' : 'wood', 4); Audio.hammer(stone ? 'stone' : 'wood'); Audio.chop(); }
    if (Q.key !== e.key || g.time - Q.at > PROG_S) { Q.key = e.key; Q.n = 0; }
    Q.at = g.time; Q.n++;
    if (Q.n < e.hits) return;
    Q.key = ''; Q.n = 0;
    this.rest();
    if (e.mend) this.mend(e); else this.knock(e);
    this.aimed.e = null; this.aimed.t = -1e9; this.aimed.frame = -1;
  }
  // Still holding, the next one is not begun until the cursor (or the player) moves on (plans.js moved)
  rest() { const g = this.game, m = g.mouse, p = g.player; g.plans.rest = { x: m?.x || 0, y: m?.y || 0, px: p.x, py: p.y, yaw: CAM.yaw, look: CAM.look || 0 }; }
  // The last swing of the hammer: whole again, for its plank
  mend(e) {
    const g = this.game, pays = !g.admin;
    if (pays && !g.build.spend(MEND_COST)) { g.gather.float(t('build.why.materials'), '#ffb0a0'); Audio.error(); return; }
    if (!e.sc.setBroke(e.tx, e.ty, null)) { if (pays) g.build.giveBack(MEND_COST); return; }
    g.skills?.gain('construccion', 1);
    g.gather.chips(e.tx + 0.5, e.ty + 0.5, 'wood', 6);
    g.gather.float(t('wreck.mended'), '#c8f0b0');
    Audio.place();
  }
  // The last blow of the sledgehammer: down, as B takes it down (build.js takeDown), and what that gives back left as rubble
  knock(e) {
    const g = this.game, B = g.build, sc = e.sc, tile = e.tile, raw = sc.at('placed', tile[0], tile[1]), id = raw && parsePlaced(raw)[0];
    if (id !== e.id) return;
    const own = !sc.ownAt || !!sc.ownAt('placed', tile[0], tile[1]);   // (as build.js takeDown)
    if (B.unknown(id, own)) return;
    if (B.lotNo(tile) || (!own && B.lived(tile))) return;
    if (B.holds(e.hit)) { g.gather.float(t('build.why.holds_roof'), '#ffb0a0'); Audio.error(); return; }
    const back = B.backOf({ tile, layer: 'placed' }, id);
    if (sc.unplace({ tile, layer: 'placed', placed: id, ...(own ? {} : { fixed: true, build: true }) }) === false) { Audio.error(); return; }
    B.recent.delete(`placed:${tile}`); B.pickV++;
    if (sc === g.world) g.rep?.taken('placed', tile[0], tile[1], own, id);
    const x = tile[0] + 0.5, y = tile[1] + 0.5, kind = rubbleKind(PIECES[id].cost);
    if (!back.length) g.gather.float(t('build.salvage.nothing'), '#d8c3a0');
    else if (sc === g.world) { sc.setRubble(tile[0], tile[1], { m: back, k: kind, id }); g.gather.float(t('wreck.knocked'), '#fff3c0'); }
    else { const given = B.giveBack(back); if (given.length) g.gather.float(t('wreck.rubble.got', { what: matText(given) }), '#c8f0b0'); }
    g.gather.chips(x, y, kind === 'wood' ? 'sawdust' : 'mortar', 12);
    g.gather.chips(x, y, kind === 'wood' ? 'wood' : 'stone', 8);
    g.skills?.gain('construccion', 1);
    Audio.dump();
  }

  // ---------- the rubble ----------
  // What can be aimed at: the rubble round the player, each with its box (game.js aimTargets)
  aimables(p, sc, box) {
    const g = this.game, w = g.world;
    if (!this.on || sc !== w || !p) return null;
    let out = null;
    this.eachRubble(p, 4, (tx, ty) => { (out ||= []).push({ kind: 'sys', tile: [tx, ty], box: box(nearX(tx + 0.5, p.x), ty + 0.5, 0.45, 0.45, 0, 0.4), act: () => this.rubbleAction(tx, ty) }); });
    return out;
  }
  // Without a mouse (a touch screen): the nearest one by you
  interact(p, sc) {
    if (!this.on || sc !== this.game.world || !p) return null;
    let best = null, bd = RUBBLE_R;
    this.eachRubble(p, RUBBLE_R, (tx, ty, d) => { if (d < bd) { bd = d; best = [tx, ty]; } });
    return best ? this.rubbleAction(...best) : null;
  }
  eachRubble(p, r, fn) {
    const w = this.game.world, cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const M = w.deltas.get(`${wrapIndex(cx + i, CHUNK)},${cy + j}`)?.rubble;
      if (M) for (const k in M) {
        if (!M[k]) continue;
        const c = k.indexOf(','), tx = +k.slice(0, c), ty = +k.slice(c + 1), d = Math.hypot(dxOf(tx + 0.5, p.x), ty + 0.5 - p.y);
        if (d <= r) fn(tx, ty, d);
      }
    }
  }
  rubbleAction(tx, ty) {
    const m = rubbleMats(this.game.world.rubbleAt(tx, ty), known, costOf);
    if (!m) return null;
    return { text: m.length ? t('wreck.rubble.take', { what: matText(m) }) : t('wreck.rubble.clear'), run: () => this.takeRubble(tx, ty) };
  }
  // E: the rubble cleared, and what can be used of it into the backpack (what does not fit, on the ground)
  takeRubble(tx, ty) {
    const g = this.game, w = g.world, r = w.rubbleAt(tx, ty), m = rubbleMats(r, known, costOf);
    if (!m || g.build.lotNo([tx, ty])) return;
    if (!w.setRubble(tx, ty, null)) return;
    const given = m.length ? g.build.giveBack(m) : [];
    g.live?.tookPlaced?.('rubble', [tx, ty], given);   // (picked up twice at once, or not let go: whoever runs the world says so, live.js notYours)
    g.gather.chips(tx + 0.5, ty + 0.5, r.k === 'wood' ? 'wood' : 'stone', 6);
    if (given.length) g.gather.float(t('wreck.rubble.got', { what: matText(given) }), '#c8f0b0');
    Audio.dump();
  }
}
