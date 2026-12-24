// Who is drawn how well among the near people (plan "personajes realistas", batch 6; ?hero=0: as before, the 6 nearest
// under 8 m, all the same). By their size on the screen, not by metres (so the high camera and the shoulder one, with
// their different zooms, look alike), as if everybody were PERSON_M tall (a child, half the pixels of a grown-up, would
// go to the middle level at 4 m). Settings › Display › «Character quality» (Settings.v.people) says how many:
//   the close-up (hero): whom you talk with; you, only if your face looks at the camera; with nobody to talk to, the
//     biggest on the screen. All of it, with their own shadow, and big enough (CLOSE_PX) the skin's relief deeper
//     (skinlook.js sk5.w, a number of the look's material: no program of its own)
//   the near (light): the next biggest, and you from behind. The same body, but its sun shadow is cast by its low body (a
//     stand-in on a layer only the shadow pass sees: some 25 thousand triangles and 5 draws less a person) and its
//     hair's fur in fewer copies
// Whoever is out of the camera's view takes no place (they stay at the middle level: they only cast a shadow), but it is
// known who of them would be near (backPeople): turning round, they are from the first frame they come into view.
// Not done, and why: the teeth are already left out while a mouth is shut and the game's eyes already have their glint
// (batch 4, eyes.js), so no cornea; a close-up's own skin program (the pores' map and a second, sharp shine on the T) hung
// the graphics card 4 times out of 4 as the camera swung round to a face on the owner's Iris Plus, and 0 of 6 without it, and
// showed little; no fade between levels (a discard turns the early depth test off in every frame).
// The hair's soft pass the plan took from the lighter ones is already gone for everybody in the game (batch 3, ingame.js
// WORLD_DROP). Measured 2026-12-12 (headless, 1000x553, noon, best of 4 rounds): 5 near 15.7 ms before, balanced 14.4,
// performance 13.4, quality 15.4; 20 people 18.8, 16.3, 15.4, 19.0; no hang in 7 runs. From your own eyes (fov 70) people
// count bigger (FIRST_K): the near level reaches as far as on the shoulder camera, not 5 m; no more people for it.
import * as THREE from 'three';
import { apagada } from '../../opciones.js';

export const HERO = !apagada('hero');
// (the tests switch it at run time, A/B in one page: who is near, the levels, and the materials compiled after)
let ON = HERO;
export const heroOn = () => ON;
export function setHero(on) { ON = !!on && HERO; }
// hero: close-ups at most; talk: only whom you talk with; near: how many more (a close-up nobody takes is one more near);
// light: those lighter; stand: the close-ups' shadow by the stand-in too; fur: the copies of the fur left to the light ones
export const QUALITY = {
  performance: { hero: 1, talk: true, near: 2, light: true, stand: true, fur: 3 },
  balanced: { hero: 2, talk: false, near: 3, light: true, stand: false, fur: 0.6 },
  quality: { hero: 2, talk: false, near: 4, light: false, stand: false, fur: 1 },
};
export const qualityOf = v => QUALITY[v] || QUALITY.balanced;
// (CSS pixels of a PERSON_M tall person, [to come in, to stay]; in a small window counted as in one LOD_H tall. At 900 with the shoulder
// camera, fov 55: near under 7 m and until 9, far from 28 to 32; from their own eyes, fov 70, FIRST_K: the same)
const PERSON_M = 1.7, LOD_H = 900, NEAR_PX = [210, 163], FAR_PX = [52, 46], CLOSE_PX = [270, 240];
const KEEP = 1.15;            // a near one counts this much bigger: two of a size do not swap places
const FACE = [0.3, 0.15];     // the player's face to the camera: the cosine [to come in, to stay]
export const levelScale = (pxK, h) => pxK * Math.max(1, LOD_H / Math.max(1, h)) * PERSON_M;   // (px of a person a metre away)
export const FIRST_K = 1.35;
export const CLOSE_RELIEF = 0.5;
export const isNear = (px, now) => px > NEAR_PX[now === 0 ? 1 : 0];
export const isMiddle = (px, now) => px > FAR_PX[now <= 1 && now >= 0 ? 1 : 0];
export const isClose = (px, now) => px > CLOSE_PX[now ? 1 : 0];
export const faces = (cos, now) => cos > FACE[now ? 1 : 0];

// The near people of a frame: list, [model, px, near now] of those in view; partner, the model talked with, or null; me,
// the player's model; face, whether their face is seen; apart, from their own eyes: the player is near (their body from the
// neck down) but takes none of the others' places. Returns model → 0 (close-up) or 1 (near)
export function rankPeople(list, q, { partner = null, me = null, face = false, apart = false } = {}) {
  const out = new Map(), L = list.filter(x => isNear(x[1], x[2] ? 0 : 1)).sort((a, b) => b[1] * (b[2] ? KEEP : 1) - a[1] * (a[2] ? KEEP : 1));
  const has = m => m && L.some(x => x[0] === m), talk = has(partner) ? partner : null;
  const heroes = [talk, !q.talk && face && has(me) ? me : null, !q.talk && !talk ? L.find(x => x[0] !== me)?.[0] : null].filter(Boolean);
  for (const m of heroes) if (out.size < q.hero) out.set(m, 0);
  const mine = has(me), all = q.hero + q.near + (apart && mine && !out.has(me) ? 1 : 0);
  if (mine && !out.has(me)) out.set(me, 1);   // (you are always whole)
  for (const [m] of L) { if (out.size >= all) break; if (!out.has(m)) out.set(m, 1); }
  return out;
}

// Those out of view this frame who would be near if it turned to them: list, [model, px]. Returns a set (the biggest, as
// many as may be near at once)
export function backPeople(list, q, out = new Set()) {
  out.clear();
  list.sort((a, b) => b[1] - a[1]);
  for (const [m, px] of list) { if (out.size >= q.hero + q.near || !isNear(px, 1)) break; out.add(m); }
  return out;
}

// ---- The stand-in for the sun's shadow: the low body, on SHADOW_LAYER, which the main camera never draws (engine.js draw
// leaves it out) and sunshadow.js turns on for the shadow pass alone. Its back faces, drawn a little in: the low surface
// lies a few mm off the real one, and its front would leave patches of shade on it
export const SHADOW_LAYER = 1;
const STAND_MAT = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });   // (never drawn; its shadow, by its back)
const STAND_DEPTH = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
STAND_DEPTH.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed -= normal * 0.008;'); };
STAND_DEPTH.customProgramCacheKey = () => 'mh-stand';
export function standIn(low, skel, bind) {
  const s = new THREE.SkinnedMesh(low, STAND_MAT);
  s.name = 'mh-stand'; s.userData.standIn = true; s.customDepthMaterial = STAND_DEPTH;
  s.castShadow = true; s.receiveShadow = false; s.visible = false;
  s.layers.set(SHADOW_LAYER);
  s.boundingSphere = low.boundingSphere.clone(); s.boundingSphere.radius += 0.25;
  s.bind(skel, bind);
  return s;
}

// ---- The fur in fewer copies: the same vertices (no more memory), another index with some of the layers (the outermost
// always: without it the hair would be shorter). hair.js writes them outermost first; fur.x of the first vertex, in the
// innermost, is 1 over how many. k: how many are left (over 1) or which share of them
export function thinFur(g, k) {
  const f = g.attributes.fur, n = f ? Math.round(1 / f.getX(0)) : 0, want = k > 1 ? k : Math.ceil(n * k);
  if (n < 2 || want >= n || g.index.count % n) return g;
  const ix = g.index.array, per = ix.length / n, out = new ix.constructor(per * want);
  for (let i = 0; i < want; i++) { const l = Math.round(i * (n - 1) / want); out.set(ix.subarray(l * per, (l + 1) * per), i * per); }
  const o = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) o.setAttribute(name, a);
  o.setIndex(new THREE.BufferAttribute(out, 1));
  o.boundingSphere = g.boundingSphere;
  return o;
}
