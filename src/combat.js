// Vida y combate. La vida y el hambre cuentan siempre en supervivencia (las barras de estado: ui/needsbar.js; la sed, el
// aguante, el descanso y el aire, en needs.js): con el hambre casi llena y sin sed se cura sola, y sin hambre o sin agua
// duele. El hambre baja con el tiempo y con lo que se hace (usar herramientas, correr, saltar, pegar). La armadura quita
// daño. Al morir se suelta lo que se lleva (salvo con keepInventory) y se reaparece en la cama o en casa. En cuevas y mazmorras, criaturas que persiguen y
// muerden, y golpes con la espada (o con cualquier herramienta, que pega menos); las de fuera, de noche, las lleva
// mobs.js. La dificultad (/difficulty) cambia cuánto muerden y el hambre: en pacífico no hay criaturas ni baja el
// hambre; en fácil el hambre no baja la vida de 5 corazones, en normal, de medio, y en difícil mata.
import { ITEMS, isArmor, itemNoun } from './items.js';
import { Wounds } from './wounds.js';
import { extraOf } from './inventory.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { XP_MOB, roll } from './xp.js';
import { CAM, aimCenter, closeView } from './camera.js';
import { reportFault } from './faults.js';
import { t } from './i18n.js';
import { DRY_EXERT, RATES } from './needs.js';
import { Nutrition } from './nutrition.js';
import { Hygiene } from './hygiene.js';
import { Mind } from './mind.js';
import { Medicine } from './medicine.js';
import { Cold } from './cold.js';
import { knifeOf } from './knives.js';
import { distOf } from './world/planet.js';
import { bodyMat } from './toolwear.js';
import { GROUND_KEEPS } from './groundsave.js';
import { ZONAS } from './bodyzones.js';

export const HP_MAX = 20;       // health, in 20 units (the save keeps this scale; the bar shows it as a share)
export const HUNGER_MAX = 20;   // hunger, in 20 units (idem)
const EXHAUST = 4;               // lo que hay que cansarse para perder medio muslo (usar una herramienta: TOOL_COST, de 0,5 a 1;
                                 // pegar: 0,1; correr, 0,05 por metro; saltar, 0,05; curarse medio corazón, 1,5; y, sin hacer nada, esto cada IDLE s)
const IDLE = 150, TICK = 4;      // y cada TICK s se cura (con el hambre a 18 o más y la sed a la mitad o más) o duelen el hambre o la sed (a 0)
const REGEN_FOOD = 18, REGEN_WATER = 10;   // what natural regeneration needs: hunger 18 (as before) and thirst 10 (50 %)
const DROP_TTL = 300;            // segundos que dura en el suelo lo que se suelta al morir

export const DIFFICULTIES = Object.defineProperties({}, Object.fromEntries(['peaceful', 'easy', 'normal', 'hard'].map(k => [k, { enumerable: true, get: () => t('difficulty.name.' + k) }])));
// Los efectos (de las pociones, de la comida o de /effect), por su nombre
export const EFFECT_NAMES = Object.defineProperties({}, Object.fromEntries(['rapido', 'fuerza', 'resistencia', 'regeneracion', 'incansable', 'curacion'].map(k => [k, { enumerable: true, get: () => t('effect.name.' + k) }])));
// Por dificultad: cuántas criaturas de fuera como mucho alrededor de cada uno, cuánto muerden y hasta dónde quita
// vida el hambre (en medios corazones)
export const DIFF = { peaceful: { cap: 0, dmg: 0, starve: HP_MAX }, easy: { cap: 3, dmg: 0.5, starve: 10 }, normal: { cap: 6, dmg: 1, starve: 1 }, hard: { cap: 10, dmg: 1.5, starve: 0 } };

export const MONSTERS = {
  limo: { get name() { return t('monster.limo'); }, hp: 3, dmg: 1, speed: 1.1, drops: [['baba', 1, 1, 0.7]] },
  murcielago: { get name() { return t('monster.murcielago'); }, hp: 2, dmg: 1, speed: 2.4, fly: true, drops: [['fibra', 1, 1, 0.3]] },
  esqueleto: { get name() { return t('monster.esqueleto'); }, hp: 6, dmg: 2, speed: 1.4, drops: [['calavera', 1, 1, 0.3], ['moneda_antigua', 1, 1, 0.15], ['flecha', 1, 2, 0.6], ['hueso', 1, 2, 0.5], ['treasure_map', 1, 1, 0.04]] },
};

// The uses a blow takes from each piece of armour worn (hit): by its strength (ARMOR_BLOW points, one use) and what gives it:
// blades, arrows, teeth and tusks bite into it, a slime hardly marks it. Fists and kicks: brawl.js ARMOR_FIST. ?zonas=0: one, as before
const ARMOR_BLOW = 2, SHARP = /esqueleto|skeleton|arrow|flecha|jabali|boar|lobo|wolf|zorro|fox|perro|dog|bear|oso/, SOFT = /limo|slime/;
export function armorWear(from, dmg) {
  if (!ZONAS) return 1;
  const ty = String(from?.type || from?.kind || from?.def?.id || ''), k = from?.arrow || SHARP.test(ty) ? 1.5 : SOFT.test(ty) ? 0.4 : 1;
  return Math.max(0.1, Math.min(5, dmg / ARMOR_BLOW * k));
}

class Monster {
  constructor(type, x, y) {
    Object.assign(this, { type, x, y, hp: MONSTERS[type].hp, cool: 0, hurt: 0, step: Math.random() * 4, wander: 0, dir: [0, 0] });
  }
  get def() { return MONSTERS[this.type]; }
}

export class Combat {
  constructor(game) {
    this.game = game;
    this.hp = HP_MAX;
    this.wounds = new Wounds(game);   // (the body's condition: health is its summary, wounds.js, plan S1)
    this.nutri = new Nutrition(game);   // (saturation, diet, weight, food buffs and poisoning: nutrition.js, plan S3)
    this.nutri.init().catch(() => {});
    this.cold = new Cold(game);   // (a cold of your own: cold.js)
    this.mind = new Mind(game);   // (mood, stress, focus: mind.js, plan S6)
    this.hyg = new Hygiene(game);   // (bladder and hygiene: hygiene.js, plan S5)
    this.med = new Medicine(game);   // (painkillers and antibiotics: medicine.js, the switch medicinas)
    this.hunger = HUNGER_MAX;
    this.exhaust = 0;
    this.invuln = 0;
    this.regen = 0;
  }
  reset(save) { const ph = save.pharm; this.pharm = ph && Number.isFinite(ph.w) && ph.n && typeof ph.n === 'object' ? { w: ph.w, n: { ...ph.n } } : null;   // (what was bought at the pharmacy this week: pharmacystock.js)
    this.med.reset(save.med); this.cold.reset(save.cold); this.mind.reset(save.mind); this.hyg.reset(save.hyg); this.nutri.reset(save.nutri); this.wounds.reset(save.wounds, save.hp); this.hp = save.wounds ? HP_MAX * this.wounds.health() : save.hp ?? HP_MAX; this.hunger = save.hunger ?? HUNGER_MAX; this.exhaust = save.exhaust || 0; this.invuln = 0; this.regen = 0; this.paint(); }
  save(out) { if (this.pharm) out.pharm = { w: this.pharm.w, n: { ...this.pharm.n } }; out.cold = this.cold.save(); out.mind = this.mind.save(); out.hyg = this.hyg.save(); out.nutri = this.nutri.save(); out.wounds = this.wounds.save(); if (!this.med.off) out.med = this.med.save(); out.hp = Math.round(this.hp * 10) / 10; out.hunger = this.hunger; out.exhaust = Math.round(this.exhaust * 100) / 100; }
  get survival() { return this.game.gamemode === 'survival'; }
  get diff() { return DIFF[this.game.difficulty] || DIFF.normal; }
  // Cansarse: cada EXHAUST, medio muslo menos de hambre (solo en supervivencia, y no en pacífico). What is not idle also
  // dries a little (DRY_EXERT of it, needs.js); idle thirst comes only from the needs' own clock, so it is not counted twice
  exert(n, idle = false) {
    if (!this.survival || this.game.difficulty === 'peaceful') return;
    const was = this.hunger;
    this.exhaust += n * (this.nutri.buff('energy') ? 0.7 : 1);   // (honey or jam: less hunger from the effort, nutrition.js)
    // (the saturation goes first; starving, the body pays: nutrition.js spend)
    while (this.exhaust >= EXHAUST) { this.exhaust -= EXHAUST; if (this.nutri.spend(1, this.hunger) > 0 && this.hunger > 0) this.hunger--; }
    if (!idle) this.game.needs?.dryBy(n * DRY_EXERT);
    if (this.hunger !== was) this.paint();   // (it runs every frame: the bars only on a change)
  }
  feed(n) { this.hunger = Math.min(HUNGER_MAX, this.hunger + n); this.paint(); }
  // Los puntos de armadura que se llevan puestos (cada uno quita un 4 % del daño, hasta el 80 %)
  armor() { return Math.min(20, Object.values(this.game.inv?.equip || {}).reduce((t, it) => t + (ITEMS[it.id]?.armor || 0), 0)); }
  get scene() { return this.game.scene; }
  spawn(scene) { scene.monsters = this.game.rules.doMobSpawning && this.diff.cap ? (scene.spawns || []).map(([type, x, y]) => new Monster(type, x, y)) : []; }   // (/gamerule doMobSpawning; en pacífico, ninguna)
  // Las criaturas de esta escena (las de fuera, de mobs.js)
  get monsters() { const g = this.game; return this.scene === g.world ? g.mobs.list : this.scene?.monsters; }
  heal(n) {   // (a potion or a medicine: the non-wound damage first, then the worst wound a little)
    const W = this.wounds, k = n / HP_MAX, s0 = W.sys;
    W.sys = Math.max(0, W.sys - k);
    const left = k - (s0 - W.sys), w = W.list.slice().sort((a, b) => b.s - a.s)[0];
    if (left > 0 && w) w.s = Math.max(0, w.s - left);
    this.sync();
  }
  // health from the wounds (wounds.js): the bar's value
  sync() { this.hp = HP_MAX * this.wounds.health(); this.paint(); }
  // The bars are painted by ui/needsbar.js each frame (the only writer of their classes): this just asks it for a full
  // repaint next frame. (Kept as the public entry point: game.js, pruebas.js and the rest call it after a change)
  paint() { this.game.needsBar?.kick(); }
  // Damage from a need (hunger, thirst, air): no armour, no knockback, no wear. Down to floor at most (DIFF.starve by
  // default: peaceful none, easy to 10, normal to 1, hard kills). cause: 'starved' | 'dehydrated' | 'drowned' (needs.*)
  hurt(dmg, cause, floor = this.diff.starve) {
    const g = this.game;
    if (!this.survival || !(dmg > 0) || this.hp <= floor || g.dying) return false;   // (nothing hurts in creative nor as a spectator)
    this.wounds.hurtBy(cause, dmg, Math.max(0, floor) / HP_MAX);
    this.sync();
    Audio.noiseHit(200, 0.12, 0.3);
    g.flashHurt = g.time + 0.2;   // (the #hurt vignette, three/fx.js)
    if (this.hp <= 0) this.die(t('needs.' + cause));
    return true;
  }

  update(dt) {
    const g = this.game, p = g.player, sc = this.scene;
    this.invuln = Math.max(0, this.invuln - dt);
    // En creativo y de espectador, ni hambre ni daño; en supervivencia, el hambre baja sola y cada poco se cura
    // (con el hambre a 18 o más) o duele el hambre (a 0: hasta medio corazón)
    if (!this.survival) {
      // (and what comes back is clean: no poisoning, cold, full bladder, stress nor pills left waiting. Weight and diet stay)
      if (!this.cleared) { this.cleared = true; this.wounds.clear(); this.nutri.poison = null; this.hyg.clear(); this.mind.clear(); this.cold.clear(); this.med.clear(); }
      if (this.hp < HP_MAX || this.hunger < HUNGER_MAX || this.wounds.list.length) { this.wounds.clear(); this.hp = HP_MAX; this.hunger = HUNGER_MAX; this.paint(); }
    } else if (p && !g.busy) {
      this.cleared = false;
      // (the cold makes you hungrier: body.factors.hunger, 1 unless it is cold, Plan E §2.4)
      this.exert(dt * EXHAUST / IDLE * (g.body?.factors.hunger ?? 1), true);
      // (con la poción de regeneración, medio corazón cada poco)
      if (g.buffs.regeneracion > g.time && (this.regenPot = (this.regenPot || 0) + dt) >= 2.5) { this.regenPot = 0; this.heal(1); }
      // (the wounds bleed, infect and mend by the real clock; mending needs food and water: wounds.js. Food no longer heals)
      const water = g.needs ? g.needs.thirst : REGEN_WATER, fedOK = (this.hunger >= REGEN_FOOD * 0.6 && water >= REGEN_WATER * 0.6 && g.rules.naturalRegeneration !== false) || g.difficulty === 'peaceful';
      this.wounds.update(dt, fedOK);
      this.nutri.update(dt);
      this.hyg.update(dt);
      this.mind.update(dt);
      this.med.update(dt);
      this.cold.update(dt);
      const hp = HP_MAX * this.wounds.health();
      if (Math.abs(hp - this.hp) > 0.02) { this.hp = hp; this.paint(); }
      if (this.hp <= 0 && !g.dying) { this.die(t('needs.bled')); return; }
      if ((this.regen += dt) >= TICK) {
        this.regen = 0;
        // (hunger and thirst share this clock; without the needs system, thirst counts as full)
        const starved = this.hunger <= 0, dry = water <= 0;
        if (starved || dry) this.hurt(starved && dry ? 2 : 1, starved ? 'starved' : 'dehydrated');
      }
    }
    if (!sc.monsters) return;
    if (!this.diff.cap) sc.monsters.length = 0;   // (en pacífico se van)
    for (const m of sc.monsters) {
      m.cool = Math.max(0, m.cool - dt); m.hurt = Math.max(0, m.hurt - dt);
      const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy), def = m.def;
      let vx = 0, vy = 0;
      if (d < 7 && !g.busy) { vx = dx / d; vy = dy / d; if (def.fly) { vx += Math.sin(g.time * 3 + m.x) * 0.7; vy += Math.cos(g.time * 2.6 + m.y) * 0.7; } }
      else if ((m.wander -= dt) <= 0) { m.wander = 1 + Math.random() * 2; const a = Math.random() * 6.28; m.dir = Math.random() < 0.4 ? [0, 0] : [Math.cos(a) * 0.4, Math.sin(a) * 0.4]; }
      if (!vx && !vy) [vx, vy] = m.dir;
      if (m.hurt > 0.25) { vx = -dx / (d || 1) * 2.5; vy = -dy / (d || 1) * 2.5; }   // empujón al recibir un golpe
      const sp = def.speed * dt, nx = m.x + vx * sp, ny = m.y + vy * sp;
      if (def.fly || !sc.blocked(nx, m.y)) m.x = nx;
      if (def.fly || !sc.blocked(m.x, ny)) m.y = ny;
      if (sc.blocked(m.x, m.y)) { m.x -= vx * sp; m.y -= vy * sp; }
      m.step += dt * (def.fly ? 10 : 5);
      if (d < 0.55 && m.cool <= 0 && this.invuln <= 0 && !g.busy && g.gamemode === 'survival') { m.cool = 1.5; this.hit(Math.max(0.5, def.dmg * this.diff.dmg), m); }   // (en creativo y de espectador no hacen daño)
    }
  }
  // A hit that never leaves you below the floor of the difficulty (DIFF.starve: on normal it never kills): a boar's charge
  // (wildlife.js, Plan R3-4)
  hitAbove(dmg, from) { const n = Math.min(dmg, Math.max(0, this.hp - this.diff.starve)); if (n > 0) this.hit(n, from); return n; }
  // The armour worn takes a blow: w uses of each piece (slot: only of that one), w's fraction by chance, so dur stays whole
  wearArmor(w, slot = null) {
    const g = this.game, E = g.inv.equip;
    for (const s in E) {
      const it = E[s];
      if (!it || (slot && s !== slot) || !isArmor(it.id)) continue;
      const n = Math.floor(w + Math.random());
      if (n < 1) continue;
      it.dur = (it.dur ?? ITEMS[it.id].dur) - n;
      if (it.dur <= 0) { delete E[s]; g.gather.float(t('combat.broke', { item: itemNoun(it.id) }), '#ffb0a0'); g.inv.changed(); }
    }
  }
  hit(dmg, from) {
    const g = this.game, p = g.player;
    // La armadura quita daño y cada pieza se gasta con cada golpe según lo fuerte que sea (armorWear; y se rompe al
    // acabarse); la poción de resistencia, un 30 % más
    const wear = armorWear(from, dmg);   // (by the blow as it comes, before the armour)
    dmg *= (1 - this.armor() * 0.04) * (g.buffs.resistencia > g.time ? 0.7 : 1);
    this.wearArmor(wear);
    g.inv.changed();
    this.exert(0.1);
    g.body?.hit();   // (a hit leaves a little dirt and tears one of the clothes on a little: Plan E §2.3, §3.2)
    this.wounds.hitBy(from, dmg);
    this.hp = HP_MAX * this.wounds.health();
    this.invuln = 0.8;
    g.talk?.hurt();   // (a talk stops there: talk.js)
    const dx = p.x - from.x, dy = p.y - from.y, d = Math.hypot(dx, dy) || 1;
    const nx = p.x + (dx / d) * 0.5, ny = p.y + (dy / d) * 0.5;
    if (!this.scene.blocked(nx, ny)) { p.x = nx; p.y = ny; }
    this.paint();
    Audio.noiseHit(260, 0.15, 0.4);
    g.pad?.rumble?.(0.4, 0.3, 140);   // (?mando: a short, weak rumble)
    g.flashHurt = g.time + 0.25;
    if (this.hp <= 0) this.faint();
  }
  // Caer en una cueva: Nilo te lleva adonde reapareces y por el camino se pierde algo de dinero (salvo con
  // /gamerule keepInventory true)
  async faint() {
    const p = this.game.player, lost = await this.die(null);
    if (this.game.player !== p) return;   // (put out of the game meanwhile)
    await hud.say('Nilo', [t('combat.found_you', { to: this.game.player.spawn ? 'bed' : 'home', n: lost || 0 })]);
    this.game.busy = false;
  }
  // Morir: se suelta lo que se lleva donde se cae (salvo con keepInventory) y se reaparece (en la cama, en tu punto
  // o en casa) con la vida y el hambre llenas. why: lo que se dice (null: lo dice quien llama, que sigue con el juego
  // parado). Devuelve las monedas perdidas
  async die(why) {
    const g = this.game, keep = g.rules.keepInventory || !this.survival, lost = keep ? 0 : Math.floor(g.money * 0.1);
    if (!g.player || g.dying) return 0;
    g.busy = g.dying = true;
    g.covers = (g.covers || 0) + 1;   // (si se estaba en un salto a oscuras, destapa esto: ver Game.coverJump)
    // (also with keepInventory, in creative and with /kill: the boat you row stays moored here, and the wheelbarrow you push
    // stays parked where you fell; it is the world's; and the horse you ride stays there too. goHome does none of it)
    try { g.crew?.onDeath?.(keep); g.barrow?.onDeath?.(); g.cart?.onDeath?.(); g.vehicles?.onDeath?.(); g.fuelPump?.onDeath?.(); g.ranch?.onDeath?.(); g.needs?.stopDrinking?.(); } catch (e) { reportFault(e, 'Combat.die'); }
    const dropped = keep ? 0 : this.dropAll();
    if (!keep && g.xp?.points) { g.xp.lose(); hud.toast(t('death.xp_lost'), 'warn'); }
    // (the body falls first, loose: down.js, three/ragdoll.js; then the dark)
    const p0 = g.player, down = p0?.down;
    if (g.down?.knock('dead', { v: down ? [0, 0, 0] : [(p0.vx || 0) * 0.5, 0, (p0.vy || 0) * 0.5] })) await new Promise(r => setTimeout(r, 1800));
    await hud.fade(true);
    if (g.player !== p0) { g.dying = false; await hud.fade(false); return 0; }   // (put out of the game meanwhile, a cut or a kick: none of the rest is theirs)
    g.body?.applyGrowth();   // (hair and beard grown, while it is dark)
    g.addMoney(-lost);
    this.hunger = HUNGER_MAX; this.exhaust = 0; this.nutri.clear(); this.hyg.clear(); this.mind.clear(); this.cold.clear(); this.med.clear();
    try { g.needs?.refill({ death: true }); } catch (e) { reportFault(e, 'Needs.refill'); }   // (thirst, stamina and air full, rest at least half, awake)
    // (out of the tub or the chair where you fell, without the step back to it, and no scrub: body.js onDeath)
    try { g.body?.onDeath?.(); } catch (e) { reportFault(e, 'Body.onDeath'); }
    g.goHome();
    g.down?.clear();
    this.wounds.clear(); this.hp = HP_MAX; this.paint();
    g.view3d.snap();
    // (lo de donde se reaparece, a oscuras y por tandas, como al entrar: si no, al destapar había un parón de más de un
    // segundo con la imagen parada mientras se hacía todo; ver engine.js, whenReady)
    await g.view3d.whenReady?.(1500);
    await hud.fade(false);
    g.dying = false;
    if (why) { g.busy = false; hud.toast(`${why}${lost ? ` · ${t('death.coins_lost', { n: lost })}` : ''}`, 'warn'); }
    if (dropped) hud.toast(t('death.drops_left', { n: DROP_TTL / 60 }), 'warn');
    g.onSave?.();
    return lost;
  }
  // Soltar lo que se lleva (las casillas y la armadura; la ropa y la mochila, vacía, no) alrededor de donde se
  // está, en esa escena (las cuevas se rehacen al entrar: se guarda cuál es). Devuelve cuántas cosas
  dropAll() {
    const g = this.game, p = g.player, inv = g.inv, out = [];
    g.carry?.onDeath(DROP_TTL);   // (what the arms carry stays where you fell: carry.js)
    inv.slots.forEach((s, i) => { if (s) { out.push(s); inv.slots[i] = null; } });
    for (const [slot, it] of Object.entries(inv.equip)) if (isArmor(it.id)) { out.push({ ...it, n: 1 }); delete inv.equip[slot]; }
    inv.changed();
    const scene = g.scene, sceneKey = g.sceneKey(scene);
    out.forEach((s, i) => {
      const a = (i / out.length) * Math.PI * 2, r = 0.3 + Math.random() * 0.6;
      g.gather.addDrop({ id: s.id, count: s.n, extra: extraOf(s), x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, z: 4, vz: 30, t: 0, scene, sceneKey, ttl: GROUND_KEEPS && scene === g.world ? undefined : DROP_TTL });   // (guardarsuelo: in the world it stays, saved with it)
    });
    return out.length;
  }

  // Atacar lo que haya delante
  target(p, held, def) {
    if (!this.monsters?.length || def?.lure) return null;   // (the rattle in the hand: the click throws it, missions/strongbox.js)
    // (en primera persona, a la que está en la cruceta)
    // (a knife reaches less: knives.js; one aimed at beyond it is a stab into the air)
    const g = this.game, k = knifeOf(def && held?.id), aim = aimCenter() && g.mouse ? g.aimed() : null;
    let m = aimCenter() && g.mouse ? (aim?.kind === 'monster' ? aim.e : null) : this.inFront(p, k?.reach);
    if (m && k && distOf(m.x, m.y, p.x, p.y) > k.reach + 0.3) m = null;   // (the world's creatures, across the seam too)
    if (!m && !def?.weapon) return null;
    return { tile: null, ok: true, auto: true, label: m ? t('combat.attack_who', { name: m.def.name.toLowerCase() }) : t('combat.attack'), use: () => this.attack(m, def) };
  }
  inFront(p, reach = 1.6) {
    let best = null, bd = reach;
    for (const m of this.monsters) {
      const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
      if (d < bd && (dx * p.face.x + dy * p.face.y) / (d || 1) > 0.2) { bd = d; best = m; }
    }
    return best;
  }
  // El gesto de pegar, acierte o no: on the click; the swish and what the blow does (run) when the weapon gets there, as a
  // tool's (gather.js strikeAt, plan U1)
  swing(run) {
    const g = this.game, h = g.inv.held?.id, def = h && ITEMS[h], k = knifeOf(h);
    g.gather.cooldown = k ? k.cool * (g.gather.tired?.() ? 1.5 : 1) : 0.38;   // (a knife's stab, quicker; with no stamina, slower: knives.js)
    g.gather.strikeAt(def && (def.weapon || def.tool) ? h : null, () => { Audio.swish(); run?.(); });
  }
  // Un golpe que acierta: lo que cuesta y cuánto pega (con filo, y con la poción de fuerza, más). slot: what was in the hand
  // on the click (null: the empty hand, the wheel's included, wears nothing)
  // mat: what the blow meets (toolwear.js bodyMat): bone wears an edge more than a slime
  blow(def, slot, mat = null) {
    const g = this.game, dmg = (def?.weapon || 1) + (g.skills?.level('combate') >= 5 ? 1 : 0) + (g.buffs.fuerza > g.time ? 2 : 0);
    g.gather.wearOut(slot, mat);   // (el arma, o la herramienta con que se pega, se gasta)
    this.exert(0.1);
    g.needs?.spend(RATES.blow);   // (a blow costs a little stamina, but does not delay its refill)
    Audio.chop();
    g.skills?.gain('combate', 1);
    return dmg;
  }
  attack(m, def) {
    const g = this.game, slot = g.inv.held ? g.inv.selected : null;
    this.swing(m && (() => this.land(m, def, slot)));
  }
  land(m, def, slot) {
    const g = this.game;
    if (!m.world && !this.monsters?.includes(m)) return;   // (killed meanwhile; the world's, its keeper judges)
    const dmg = this.blow(def, slot, bodyMat(m.type));
    // (las de fuera son del mundo: el golpe se lo da quien lo lleva)
    if (m.world) { g.mobs.strike(m, dmg); return; }
    m.hp -= dmg; m.hurt = 0.4;
    if (m.hp <= 0) { this.scene.monsters.splice(this.scene.monsters.indexOf(m), 1); this.reward(m); }
  }
  // Una flecha que le da (lo decide quien la dispara)
  shot(m, dmg) {
    const g = this.game;
    g.skills?.gain('combate', 1);
    if (m.world) { g.mobs.strike(m, dmg, true); return; }
    m.hp -= dmg; m.hurt = 0.4;
    if (m.hp <= 0) { const l = this.scene?.monsters, i = l ? l.indexOf(m) : -1; if (i >= 0) l.splice(i, 1); this.reward(m); }
  }
  flies(m) { return !!MONSTERS[m.type]?.fly; }
  // Una criatura muerta por ti: lo que suelta, y lo que aprendes
  reward(m) {
    const g = this.game;
    g.monsterSounds?.died(m);   // (its fall heard: monstersounds.js)
    g.gather.spawnDrops(m, { drops: m.def.drops });
    g.gather.chips(m.x, m.y, m.type === 'limo' ? 'leaf' : 'stone', 12);
    g.skills?.gain('combate', 4);
    g.stats?.add('criaturas', 1);
    if (XP_MOB[m.type]) g.xp?.add(roll(...XP_MOB[m.type]));
  }
  entities(scene) { return scene === this.game.world ? null : scene.monsters || null; }
}
