// The debug panel (F3, as in Minecraft): how much each frame costs (simulation and drawing), what the graphics card
// draws, how much memory is in use, which chunks and ground blocks are done, where the player is (tile,
// chunk, biome, light, latitude and longitude), the hour and the weather, and how many creatures, animals and
// neighbours there are. To measure without guessing: when something is slow, here one sees which part it is.
import { CENTER } from '../world/village.js';
import { CHUNK } from '../world/gen.js';
import { BIOMES } from '../world/biomes.js';
import { latOf, lonOf, dxOf } from '../world/planet.js';
import { SEASONS } from '../art/seasons.js';
import { GAMEMODES } from '../game.js';
import { vramOf } from '../three/vram.js';
import { mhMemory } from '../three/mh/ingame.js';
import { apagadas } from '../opciones.js';
import { faults, recentFaults, faultLabel } from '../faults.js';
import { Music, MUSIC_DEBUG } from '../music.js';
import { Settings } from '../settings.js';

const $ = id => document.getElementById(id);
const n1 = v => v.toFixed(1).replace('.', ',');
const clock = h => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const MB = b => `${Math.round(b / 1048576)} MB`;
const esc = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);   // (the panel is HTML; an error message, no)

export function initDebug(game) {
  const el = $('debug');
  const version = document.querySelector('meta[name="miniverse-version"]')?.content || '';
  let timer = 0;
  // The loop's figures since the last time it was looked at (means and the longest frame)
  function frameStats() {
    const p = game.perf;
    if (!p || !p.frames) return 'sin fotogramas';
    const out = `<b>${(p.frames / 0.5).toFixed(0)} fps</b> · fotograma ${n1((p.update + p.draw) / p.frames)} ms (máx ${n1(p.max)}) · simulación ${n1(p.update / p.frames)} ms · dibujo ${n1(p.draw / p.frames)} ms · ${(p.steps / 0.5).toFixed(0)} pasos/s`;
    p.frames = p.steps = 0; p.update = p.draw = p.max = 0;
    return out;
  }
  // The figures of each part of the drawing, together in a block: the relief, the grass, the far trees, the shadows, the
  // contact shadow, the people and the shader programs. Each line, the part and its figures; on top, those the
  // address leaves as before (see opciones.js), so as not to read some figures believing they are the current ones
  function parts(v) {
    const out = [], row = (k, t) => out.push(`  <b>${k}</b> ${t}`), off = apagadas();
    out.push(`<b>por partes</b>${off.length ? ` · como antes por la dirección: ${off.map(p => `?${p}=0`).join(' ')}` : ''}`);
    const rs = v.terrain?.stats;
    if (rs && (rs.calc || rs.hits)) row('relieve', `${rs.hits} bloques guardados (${n1(rs.msHit / Math.max(1, rs.hits))} ms cada uno) · ${rs.calc} calculados (${n1(rs.msCalc / Math.max(1, rs.calc))} ms) · mallas ${n1(rs.msBuild / Math.max(1, rs.built))} ms` + (rs.padded ? ` (allanar ${n1(rs.msPad / rs.padded)} ms en ${rs.padded})` : ''));
    if (v.world) {
      // (the grass tufts per chunk: how many meshes, at what level of detail, and how many tufts are sent to be drawn)
      let n = 0, hid = 0, matas = 0; const lod = [0, 0, 0];
      for (const b of v.world.nature.values()) for (const pc of b.tufts?.values() || []) for (const q of pc.parts || []) { n++; if (!q.im.visible) { hid++; continue; } lod[q.lod ?? 0]++; matas += q.im.count; }
      if (n) row('hierba', `${n} trozos (cerca ${lod[0]} · media ${lod[1]} · lejos ${lod[2]} · fuera ${hid}) · ${matas} matas`);
    }
    // (the far trees: whether the atlas is ready or how much it has left, and the near blocks that are blending)
    const imp = v.world?.impostorStats?.();
    if (imp) row('lejos', imp.replace(/^impostores: /, 'impostores '));
    // (the shadow map: how many times a second the fixed things are repainted and how much what moves costs each frame)
    if (v.shadows) row('sombras', v.shadows.text().replace(/^sombras: /, ''));
    // (the contact shadow: what is left to paint and upload, and what it costs in this thread)
    if (v.terrain?.contact?.on) row('contacto', v.terrain.contact.text().replace(/^[^:]*: /, ''));
    const a = v.actors?.stats;
    if (a) row('personas', `${a.modelos} · ${a.vistas} vistas · ${a.dormidas} dormidas · a todo ${a.t0} / 30 Hz ${a.t1} / 15 Hz ${a.t2} · de lejos ${a.lod1} · ${(a.tris / 1000).toFixed(0)}k triángulos${a.protos !== undefined ? ` · ${a.protos} mallas en caché (${a.protosLibres} sin usar), ${a.lienzos} lienzos` : ''}${Number.isFinite(v.actorsMs) ? ` · actores ${n1(v.actorsMs)} ms` : ''}`);
    // (the shader programs: how many there are, those compiled before painting on entering and the new things that waited
    // for theirs hidden instead of stopping the game (and the near things, which do not wait); see engine.js, prepare, gate
    // and gateNear)
    const g = v.gateStats, r = v.renderer;
    if (g && r) row('programas', `${r.info.programs?.length ?? '?'} · al entrar, ${g.prep} pedidos antes de pintar (${n1(g.prepMs)} ms de este hilo) · después, ${g.held} cosas esperaron a los suyos (la que más, ${n1(g.ms / 1000)} s), ${g.near} cerca sin esperar, ${g.known} ya vistos listos, ${g.asked} preguntados (${n1(g.askMs)} ms)${v.gated?.length ? ` · ${v.gated.length} esperando` : ''}${g.top ? ` · al tope: ${g.top}` : ''}`);
    return out;
  }
  function text() {
    const v = game.view3d, r = v.renderer, info = v.lastInfo || { calls: 0, triangles: 0 }, mem = r?.info.memory, sc = game.scene, w = game.world, p = game.player, lines = [];
    lines.push(`<b>Miniverse ${version}</b> · F3 cierra`);
    lines.push(frameStats());
    if (r) lines.push(`dibujo: ${info.calls} llamadas · ${(info.triangles / 1000).toFixed(0)}k triángulos · ×${v.pixelRatio.toFixed(2)} (${Math.round(innerWidth * v.pixelRatio)}×${Math.round(innerHeight * v.pixelRatio)}) · sombras ${r.shadowMap.enabled ? 'sí' : 'no'}${Settings.autoLevel ? ` · quality: auto, ${Settings.autoLevel}${Settings.autoFps ? ` (${Settings.autoFps} fps avg)` : ''}` : ''}`);
    // (what the textures take up on the graphics card, shared ones once, and the draw buffers: shadow maps, atlases…)
    const vr = r && vramOf(r.getContext());
    if (mem) lines.push(`memoria: ${mem.geometries} geometrías · ${mem.textures} texturas${vr ? ` (${Math.round(vr.texMB)} MB en la gráfica, más ${Math.round(vr.rbMB)} MB de búferes)` : ''} · ${r.info.programs?.length ?? '?'} programas${performance.memory ? ` · JS ${MB(performance.memory.usedJSHeapSize)}` : ''}`);
    // (the geometry on the graphics card, every vertex and index buffer; of it, the MakeHuman people's shapes, and their
    // morphs, which go in textures: ingame.js mhMemory)
    const mm = vr && mhMemory();
    if (vr) lines.push(`geometry: ${vr.nBuf} buffers, ${Math.round(vr.bufMB)} MB${mm?.shapes ? ` · people ${n1(mm.geoMB)} MB in ${mm.shapes} shapes (${n1(mm.freeMB)} MB unworn) + ${n1(mm.morphMB)} MB of morphs` : ''}`);
    if (v.world && v.terrain) {
      const T = v.terrain;
      lines.push(`trozos: ${v.world.chunks.size} cerca · ${v.world.nature.size} bloques de naturaleza · ${v.world.far.size} lejanos · ${v.world.regions.size} tejados · suelo ${T.blocks.size} bloques (${T.pending.size} pedidos, ${T.jobs.size} trabajos, ${T.workers.length} hilos) · caché ${w?.merged.size ?? 0} trozos, ${w?.gen.cache.size ?? 0} naturaleza, ${w?.gen.biomes.size ?? 0} biomas`);
    }
    if (p && sc) {
      const inWorld = sc === w, tx = Math.floor(p.x), ty = Math.floor(p.y);
      let where = `posición <b>${Math.round(dxOf(p.x, CENTER.x))}, ${Math.round(p.y - CENTER.y)}</b> (x ${n1(p.x)} y ${n1(p.y)} z ${n1(p.z || 0)}) · casilla ${tx},${ty} · trozo ${Math.floor(tx / CHUNK)},${Math.floor(ty / CHUNK)}`;
      if (inWorld) where += ` · bioma ${BIOMES[w.gen.biomeAt(tx + 0.5, ty + 0.5)].name} · luz ${game.mobs?.lightAt(tx, ty) ?? '?'} · lat ${n1(latOf(p.x, p.y))}° lon ${n1(lonOf(p.x, p.y))}°${p.inside ? ' · dentro' : game.underRoof ? ' · bajo techo' : ''}`;
      else where += ` · ${sc.kind === 'grid' ? `${sc.name || 'cueva o mazmorra'}${/nivel/.test(sc.name || '') ? '' : ` (nivel ${sc.depth ?? '?'})`}` : sc.kind}`;
      lines.push(where);
    }
    const d = game.days;
    if (d) lines.push(`hora ${clock(d.hour)} (aquí ${clock(d.localHour)}) · ${SEASONS[d.localSeason].toLowerCase()} · tiempo ${d.weatherHere} · día ${d.dayIndex} · modo ${GAMEMODES[game.gamemode] || game.gamemode} · dificultad ${game.difficulty} · t ${Math.round(game.time)} s`);
    // (Plan J: with ?ruta=ver the marked route's state and its last search; with ?musica=ver the conductor's line)
    const R = game.route;
    if (R?.dbg && R.active) lines.push(`route: ${R.state} · ${Math.round(R.left())} tiles left${R.debugText ? ` · last search ${esc(R.debugText)}` : ''}${R.worker ? ' · worker on' : ''}`);
    if (MUSIC_DEBUG) { let m = ''; try { m = Music.debugLine?.() || ''; } catch (e) { m = String(e?.message || e); } if (m) lines.push(esc(m)); }
    lines.push(...parts(v));
    const l = game.live;
    // (the latest distinct failures, if there have been any: the red dot at the bottom right says the last one; see
    // faults.js)
    if (faults.last) {
      lines.push(`<span class="bad">errores: ${faults.total}${faults.kinds > 1 ? ` (${faults.kinds} distintos)` : ''}</span>`);
      for (const k of recentFaults(4)) lines.push(`<span class="bad">· hace ${Math.round((Date.now() - k.at) / 1000)} s, en ${esc(faultLabel(k.where))}${faultLabel(k.where) !== k.where ? ` (${esc(k.where)})` : ''}${k.n > 1 ? `, ${k.n} veces` : ''}: ${esc(k.message)}${k.place}</span>`);
    }
    lines.push(`entidades: ${game.mobs?.list.length ?? 0} criaturas · ${game.wildlife?.list.length ?? 0} salvajes · ${game.ranch?.animals.length ?? 0} animales · ${game.neighbors?.people.length ?? 0} vecinos · ${game.gather.drops.length} en el suelo · juntos: ${l?.joined ? `${l.role === 'host' ? 'anfitrión' : 'invitado'}, ${l.others.filter(o => o.playing).length} más` : l?.status || 'no'}`);
    return lines.join('\n');
  }
  function paint() { if (!el.hidden) el.innerHTML = text(); }
  return {
    get on() { return !el.hidden; },
    toggle(on = el.hidden) {
      el.hidden = !on;
      clearInterval(timer);
      if (on) { if (game.perf) { game.perf.frames = game.perf.steps = 0; game.perf.update = game.perf.draw = game.perf.max = 0; } timer = setInterval(paint, 500); paint(); }
      return on;
    },
  };
}
