// Drawn treasure maps (PENDIENTES.md #8). An old map (treasure_map) turns up in a bottle while fishing, on a skeleton or in an
// old chest. Held in the hand it is seen like the paper map (maps.js, the same #held-map), but yellowed and with no "you are
// here": the land round the treasure, a red X on it, and the first time it is looked at, a line of the old writing saying
// how far and which way from there. Dug with the shovel on the X (or the tile next to it), the treasure comes up and the map
// is spent. Where it points is chosen the first time it is held (from where you are then) and kept in the item:
//   { id: 'treasure_map', n: 1, at: [tx, ty], from: [x, y] }
import { dir8, NORTH_YAW } from './heading.js';
import { ITEMS } from './items.js';
import { CHUNK } from './world/gen.js';
import { wrapX, dxOf, wrapIndex } from './world/planet.js';
import { inBounds } from './world/village.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';

const NEAR = 40, FAR = 130, AREA = 3, DIG_R = 1.6;
const LOOT = [['moneda_antigua', 1, 3, 1], ['lingote_oro', 1, 2, 0.35], ['rubi', 1, 1, 0.15], ['esmeralda', 1, 1, 0.2], ['amatista', 1, 2, 0.3], ['pearl', 1, 1, 0.25]];
const nm = id => (t('item.' + id) !== 'item.' + id ? t('item.' + id) : ITEMS[id]?.name || id);

// Where a map points, chosen from (x, y): dry land that can be dug, out of the village, between NEAR and FAR metres away
export function pickSpot(g, x, y) {
  const w = g.world;
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * Math.PI * 2, d = NEAR + Math.random() * (FAR - NEAR);
    const tx = Math.floor(wrapX(x + Math.cos(a) * d)), ty = Math.floor(y + Math.sin(a) * d);
    if (inBounds(tx + 0.5, ty + 0.5) || w.water?.(tx + 0.5, ty + 0.5) || w.natWater?.(tx + 0.5, ty + 0.5)) continue;
    if (w.digWhy && w.digWhy(tx, ty, false)) continue;
    return [tx, ty];
  }
  return null;
}

// (maps.js, every half second) The map in the hand gets its spot the first time; the old writing is said then
export function holdMap(g, i) {
  const s = g.inv.slots[i], p = g.player;
  if (s?.id !== 'treasure_map' || !p || g.scene !== g.world) return null;
  if (!s.at) {
    const at = pickSpot(g, p.x, p.y);
    if (!at) return s;
    g.inv.slots[i] = { ...s, at, from: [Math.round(p.x), Math.round(p.y)] };
    g.inv.changed();
    g.gather?.float(hintOf(g.inv.slots[i]), '#e8d8b0');
    return g.inv.slots[i];
  }
  return s;
}
export function hintOf(s) {
  if (!s?.at || !s.from) return t('treasure.hint_none');
  const dx = dxOf(s.at[0] + 0.5, s.from[0]), dy = s.at[1] + 0.5 - s.from[1], m = Math.round(Math.hypot(dx, dy) / 10) * 10;
  const k = dir8(dx, dy);
  return t('treasure.hint', { m, dir: t(`treasure.dir.${k}`) });
}

// Drawn: the chunks round the X (the satellite thumbs of the map, ui/map.js), yellowed, with the X and a compass mark
export function drawTreasure(g, c, s) {
  const side = AREA * CHUNK;
  if (c.width !== side * 2) c.width = c.height = side * 2;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#d8c48e'; ctx.fillRect(0, 0, c.width, c.height);
  if (!s.at) return;
  const ci = Math.floor(s.at[0] / CHUNK) - 1, cj = Math.floor(s.at[1] / CHUNK) - 1;
  ctx.filter = 'sepia(0.85) contrast(0.85) brightness(1.05)';
  for (let j = 0; j < AREA; j++) for (let i = 0; i < AREA; i++) {
    const th = g.map?.thumb?.(g.world.gen, `${wrapIndex(ci + i, CHUNK)},${cj + j}`);
    if (th) ctx.drawImage(th, i * CHUNK * 2, j * CHUNK * 2, CHUNK * 2, CHUNK * 2);
  }
  ctx.filter = 'none';
  // (the edges burnt and the X in red ink)
  ctx.strokeStyle = 'rgba(90, 56, 24, .55)'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
  const u = (s.at[0] - ci * CHUNK + 0.5) * 2, v = (s.at[1] - cj * CHUNK + 0.5) * 2;
  ctx.strokeStyle = '#b8282a'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(u - 5, v - 5); ctx.lineTo(u + 5, v + 5); ctx.moveTo(u + 5, v - 5); ctx.lineTo(u - 5, v + 5); ctx.stroke();
  // (where the north is: a small arrow in a corner)
  ctx.save(); ctx.translate(c.width - 13, 13); ctx.rotate(NORTH_YAW); ctx.fillStyle = '#5a3818'; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(-4, 5); ctx.lineTo(4, 5); ctx.fill(); ctx.restore();
}

// (gather.js) A tile dug with the shovel: a map carried whose X is there gives its treasure
export function digTreasure(g, tx, ty) {
  const S = g.inv.slots, i = S.findIndex(s => s?.id === 'treasure_map' && s.at && Math.hypot(dxOf(s.at[0] + 0.5, tx + 0.5), s.at[1] - ty) <= DIG_R);
  if (i < 0) return false;
  S[i] = null; g.inv.changed();
  const coins = 20000 + Math.floor(Math.random() * 40001);
  g.addMoney(coins);
  const got = [];
  for (const [id, a, b, p] of LOOT) if (ITEMS[id] && Math.random() < p) {
    const n = a + Math.floor(Math.random() * (b - a + 1)), left = g.inv.add(id, n);
    for (let k = 0; k < left; k++) g.gather.drops.push({ id, x: tx + 0.5 + (Math.random() - 0.5) * 0.6, y: ty + 0.5, z: 6, vz: 60 + Math.random() * 20, t: 0.2, scene: g.scene });
    got.push(n > 1 ? `${n} × ${nm(id)}` : nm(id));
  }
  g.stats?.add('tesoros', 1);
  g.gather.chips?.(tx + 0.5, ty + 0.5, 'dirt', 18);
  g.gather.float(t('treasure.found', { coins, more: got.length ? ` · ${got.join(', ')}` : '' }), '#ffd77a');
  Audio.pickup();
  return true;
}
