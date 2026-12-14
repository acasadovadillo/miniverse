// The sound of where you are (the user, 2026-12-01: «sound that lives»), worked out four times a second from what is round the
// player, and played by audio.js: beds that come and go slowly (Audio.beds: the wind, stronger in the open, in the snow and with
// bad weather; the leaves in a wood; a river or a lake near, the sea; the murmur of the village by day, as many people as are
// near, and of the tavern by night) and little things now and then: crickets on warm nights, an owl in a wood at night, the
// forge's anvil while Bruno works, a dog far off in the village, laughs and glasses in the tavern. Birds (audio.js) only by
// day, dry and outdoors. Indoors all of it as through the walls (in a vehicle with its windows up too). Never on the world server.
import { Audio } from './audio.js';
import { inBounds, inTavern } from './world/village.js';
import { B } from './world/biomes.js';
import { nearX } from './world/planet.js';
import { Profile } from './accounts.js';
import { WIND_S } from './wind.js';

const EVERY = 0.25;
const WATER_R = [4, 8, 14];                         // m round the player looked at for water
const PEOPLE_R = 25, FORGE_R = 35;
const rnd = (a, b) => a + Math.random() * (b - a);

export class Ambience {
  constructor(game) { this.game = game; this.t = 0; this.next = {}; }
  reset() { this.t = 0; this.next = {}; Audio.beds({}); }
  // Is there water near, and how much: 0..1, and whether it is deep (a lake or the sea)
  water(w, x, y) {
    for (let i = 0; i < WATER_R.length; i++) {
      const r = WATER_R[i];
      for (let a = 0; a < 8; a++) {
        const qx = x + Math.cos(a * Math.PI / 4) * r, qy = y + Math.sin(a * Math.PI / 4) * r;
        if (w.water?.(qx, qy)) return { k: 1 - i * 0.3, deep: (w.waterDepth?.(qx, qy) || 0) > 2.5 };
      }
    }
    return { k: 0, deep: false };
  }
  // When each little thing comes again (s): due now?
  due(name, a, b) {
    const t = this.game.time || 0;
    if (this.next[name] === undefined) { this.next[name] = t + rnd(a, b) * Math.random(); return false; }
    if (t < this.next[name]) return false;
    this.next[name] = t + rnd(a, b);
    return true;
  }
  update(dt) {
    const g = this.game, p = g.player;
    if (Profile.server) return;
    if ((this.t -= dt) > 0) return;
    this.t = EVERY;
    if (!p || g.mode !== 'play' || !g.scene) { Audio.beds({}); return; }
    const w = g.world, inside = !!(g.indoors || p.inside || g.underRoof || p.pose?.shelter?.shut), cave = g.scene !== w;   // (in a vehicle with its windows up: carcabin.js)
    const D = g.days, night = !!D?.isNight?.(), wx = D?.weatherHere || 'sol', rain = /lluvia|tormenta|ventisca|nieve|granizo|aguanieve/.test(wx);
    const season = w?.gen?.season ?? 0, wind = WIND_S[wx] ?? 0.4;
    Audio.quietBirds = night || rain || inside || cave || season === 3;
    if (cave) { Audio.beds({ wind: 0.12 }, true); return; }
    const biome = w.gen.biomeAt?.(p.x, p.y), wood = biome === B.FOREST || biome === B.PINES || biome === B.SWAMP, snow = biome === B.SNOW || biome === B.ICE;
    const village = inBounds(p.x, p.y), tavern = inTavern(p.x, p.y), h = D?.localHour ?? 12;
    const W = this.water(w, p.x, p.y);
    let people = 0;
    if (village) for (const n of g.neighbors?.people || []) if (!n.hidden && Math.hypot(nearX(n.x, p.x) - p.x, n.y - p.y) < PEOPLE_R) people++;
    const busy = village && !night ? Math.min(1, 0.25 + people * 0.12) : 0, inn = tavern && h >= 18 ? 1 : tavern ? 0.4 : 0;
    Audio.beds({
      wind: Math.min(1, (village ? 0.25 : 0.45) + wind * 0.6 + (snow ? 0.35 : 0)),
      leaves: wood ? Math.min(1, 0.45 + wind * 0.7) : biome === B.MEADOW ? 0.15 : 0,
      water: W.k && !W.deep ? W.k : 0,
      sea: W.k && W.deep ? W.k : 0,
      murmur: Math.max(busy, inn),
    }, inside);
    // (the little things)
    if (night && !rain && !inside && season < 2 && !snow && this.due('cricket', 0.25, 1.4)) Audio.cricket(rnd(0.4, 1));
    if (night && wood && !inside && this.due('owl', 25, 60)) Audio.owl(rnd(0.5, 1));
    const bruno = g.neighbors?.people.find(n => n.id === 'bruno' && !n.hidden && n.spot?.work);
    if (bruno && !night) {
      const d = Math.hypot(nearX(bruno.x, p.x) - p.x, bruno.y - p.y);
      if (d < FORGE_R && this.due('anvil', 0.9, 2.4)) { const v = (1 - d / FORGE_R) * (inside ? 0.4 : 1); Audio.anvil(v); if (Math.random() < 0.5) setTimeout(() => Audio.anvil(v * 0.8), 280); }
    }
    if (village && !night && !inside && this.due('dog', 25, 70)) Audio.barkFar(rnd(0.2, 0.45));
    if (inn > 0.5) {
      if (this.due('laugh', 5, 14)) Audio.laugh(rnd(0.4, 0.9), rnd(120, 230));
      if (this.due('glass', 3, 9)) Audio.clink();
    }
  }
}
