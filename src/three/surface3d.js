// The surface of what is built (ROADMAP «Materiales realistas»). OFF unless ?materiales=1 (2026-12-16: side by side the gain is small
// and, drawn by software, a frame full of walls takes 12 to 60 % longer even without relief; with it off, the photo of each material
// as it comes, as before): what one sees at 1 to 3 m in plaster, boards, stone, tiles, thatch, floors, cloth and metal, so that a wall no
// longer shows its picture repeating. All of it is in the shader the materials already had: the same programs, with a
// little more in them, and each material its own numbers in uniforms (no new variant: a level of quality, the rain and the
// kind of material are uniforms too). One small picture of noise (the wear's, wear3d.js) and no others. What it does:
//   - the rows of the photo (the boards of a floor, the courses of tiles, the bands of a stone wall, the strips between the
//     battens of a boarded wall) are moved sideways and swapped, each row its own way: the joints hide it
//   - broad and fine patches of tone by the place in the world, so a wall goes on into the next one
//   - dirt splashed at the foot of a wall and, on plaster, the runs of the rain from the eaves
//   - edges worn lighter in wood, stone and metal (where the normal turns fast: the bevels of geo.js roundBox)
//   - the gloss: uneven, never plastic; with rain, what is out in the open goes darker and shinier (SURF.wet)
//   - on High and Ultra, and only near: relief, from the photo's own light and shade
// Where a vertex is (out in the open or under a roof, and how high over its own floor) rides with the baked occlusion
// (ao3d.js, aBakeAO.y). What carries none (doors, things in the hand, vehicles) is drawn by its own shape, so that nothing
// slides over it as it moves. A material takes its kind from its picture (textures.js: userData.surf) or from mat({ surf }).
import * as THREE from 'three';
import { opcion } from '../opciones.js';
import { AO_ON } from './ao3d.js';
import { wearNoise } from './wear3d.js';

export const SURF_ON = opcion('materiales') === '1';
// Set by engine.js each frame: wet, how soaked the world is (0..1); q, the quality: 1 with relief, 0 without, -1 the least
export const SURF = { wet: { value: 0 }, q: { value: 0 } };

// [kind, how strong the patches are, what is left of the colour when soaked, the relief (m; below zero, what is light in the
// photo is sunk: the mortar of the rubble)], [rows in one repeat of the photo, where the first starts, rows to swap among
// or BOARDS (the strips of a boarded wall), columns a row moves by (0: any amount)]. Without rows, the first below zero: the
// photo is laid over itself at that many times its size, and the next is its mean light (linear)
const BOARDS = -1;
const KINDS = {
  off: [0, 0, 1, 0],
  wood: [1, 0.13, 0.62, 0.0022],
  plaster: [2, 0.085, 0.76, 0.0016],
  stone: [3, 0.17, 0.62, -0.012, 1, 0, 1, 0],
  flag: [3, 0.14, 0.62, 0.01, 1, 0, 1, 0],
  brick: [3, 0.15, 0.66, 0.004],
  rock: [3, 0.17, 0.62, 0.012, -0.59, 0.25],
  gravel: [3, 0.14, 0.62, 0.01, -0.67, 0.32],
  tile: [4, 0.2, 0.62, 0.012, 11, 0.46, 11, 19],
  slate: [4, 0.2, 0.6, 0.01],
  thatch: [5, 0.2, 0.6, 0.012, -0.61, 0.52],
  floor: [6, 0.11, 0.75, 0.004, 16, 0, 16, 0],
  boards: [7, 0.16, 0.6, 0.006, 8.8, -0.5, BOARDS, 0],   // (a strip of 25 cm of a photo of 2.2 m: build3d.js, its battens)
  plain: [8, 0.07, 0.72, 0], cloth: [9, 0.07, 0.62, 0], metal: [10, 0.1, 1, 0],
};

const VERT = `
#ifdef SURF
  {
    vec4 sfW = vec4(position, 1.0); vec3 sfNo = normal; float sfF = 0.0;
    ${AO_ON ? 'sfF = aBakeAO.y;' : ''}
    #ifdef USE_INSTANCING
      sfW = instanceMatrix * sfW; sfNo = mat3(instanceMatrix) * sfNo;
    #endif
    if (abs(sfF) > 0.5) { sfW = modelMatrix * sfW; sfNo = mat3(modelMatrix) * sfNo; }
    vSfP = sfW.xyz; vSfN = sfNo; vSfH = sfF;
  }
#endif`;
const PARS = `
#ifdef SURF
  varying vec3 vSfP; varying vec3 vSfN; varying float vSfH;
  uniform vec4 uSf; uniform vec4 uSfGrid; uniform float uSfWet; uniform float uSfQ; uniform sampler2D uSfNoise;
  float sfR = 1.0;   // (what the roughness is multiplied by)
  vec2 sfHash(float n) { vec3 p = fract(vec3(n * 0.1031, n * 0.1130 + 0.37, n * 0.0973 + 0.71)); p += dot(p, p.yzx + 33.33); return fract((p.xx + p.yz) * p.zy); }
  // the row of the photo this point falls in, moved and swapped for another
  vec2 sfShift(vec2 u) {
    if (uSfGrid.z < 0.0) { vec2 h = sfHash(floor(u.x * uSfGrid.x + uSfGrid.y)); return u + vec2(floor(h.y * 8.0) / uSfGrid.x, h.x); }
    vec2 h = sfHash(floor(u.y * uSfGrid.x + uSfGrid.y));
    if (uSfGrid.w > 0.0) h.x = floor(h.x * uSfGrid.w) / uSfGrid.w;
    return u + vec2(h.x, floor(h.y * uSfGrid.z) / uSfGrid.x);
  }
  vec3 sfColor(vec3 c) {
    float kind = uSf.x, side = 1.0 - smoothstep(0.35, 0.75, abs(vSfN.y)), h = abs(vSfH) - 1.0, known = step(0.5, abs(vSfH));
    // (a roof is always out in the open; the rest, if it says so)
    float open = kind > 3.5 && kind < 5.5 ? 1.0 : step(0.5, vSfH);
    vec2 q = abs(vSfN.y) > 0.6 ? vSfP.xz : abs(vSfN.x) > abs(vSfN.z) ? vSfP.zy : vSfP.xy;
    // B: patches of 3 m, 80, 20 and 40 cm; A: of 70, 18, 4.5 and 9 cm; on what has no photo, finer: down to the grain
    vec4 B = texture2D(uSfNoise, q * 0.041 + 0.13), A = uSfQ < -0.5 ? B.yxwz : texture2D(uSfNoise, q * (kind > 7.5 ? 0.83 : 0.173) + 0.37);
    float m = (B.r - 0.5) * 0.8 + (B.g - 0.5) * 0.55 + (A.g - 0.5) * 0.5 + (A.b - 0.5) * 0.3;
    c *= 1.0 + 2.0 * uSf.y * m;
    c *= mix(vec3(1.03, 1.0, 0.955), vec3(0.975, 1.0, 1.035), smoothstep(0.3, 0.7, B.g * 0.6 + A.r * 0.4));
    sfR *= 1.0 + (A.b - 0.5) * 0.3 + (A.g - 0.5) * 0.2;
    if (kind < 3.5 || (kind > 6.5 && kind < 7.5)) {
      // the foot: splashed by the rain outside, a little dull from the years inside
      float foot = side * known * (1.0 - smoothstep(0.0, 0.8, h + (A.r - 0.5) * 0.5 + (A.b - 0.5) * 0.3));
      c = mix(c, c * vec3(0.64, 0.56, 0.45), foot * mix(0.16, 0.5, open));
      if (kind > 1.5 && kind < 2.5 && open > 0.5 && uSfQ > -0.5) {
        // the runs under the eaves
        vec4 S = textureGrad(uSfNoise, q * vec2(0.42, 0.03), vec2(0.004), vec2(0.004));
        float run = side * smoothstep(1.1, 2.7, h) * smoothstep(0.5, 0.85, S.g * 0.75 + S.b * 0.35);
        c = mix(c, c * vec3(0.74, 0.71, 0.64), run * 0.55);
      }
    }
    #ifndef FLAT_SHADED
      if (kind < 1.5 || (kind > 2.5 && kind < 3.5) || kind > 9.5) {
        // an edge: the normal turns fast over very little
        float px = length(fwidth(vSfP)), e = smoothstep(42.0, 80.0, length(fwidth(vSfN)) / max(px, 1e-5)) * (1.0 - smoothstep(0.004, 0.012, px));
        c = mix(c, c * 1.5 + 0.012, e * (0.2 + 0.6 * A.a));
        sfR *= 1.0 - 0.12 * e;
      }
    #endif
    if (uSfWet > 0.0) {
      // (what looks up soaks through; a wall, in patches and more at its foot)
      float w = uSfWet * open * mix(1.0, clamp(0.25 + 0.9 * B.r + 0.35 * A.g - 0.12 * h, 0.0, 1.0), side);
      c *= mix(1.0, uSf.z, w);
      sfR *= mix(1.0, kind < 2.5 && kind > 1.5 ? 0.75 : 0.5, w);
    }
    return c;
  }
#endif`;

if (SURF_ON) {
  const C = THREE.ShaderChunk, read = 'vec4 sampledDiffuseColor = texture2D( map, vMapUv );';
  C.color_pars_vertex += '\n#ifdef SURF\n  varying vec3 vSfP; varying vec3 vSfN; varying float vSfH;\n#endif';
  C.project_vertex = VERT + '\n' + C.project_vertex;
  C.color_pars_fragment += PARS;
  if (C.map_fragment.includes(read)) C.map_fragment = C.map_fragment.replace(read, `
  #ifdef SURF
    vec2 sfDx = dFdx(vMapUv), sfDy = dFdy(vMapUv), sfUv = vMapUv;
    vec4 sampledDiffuseColor;
    if (uSfGrid.x > 0.0) { sfUv = sfShift(vMapUv); sampledDiffuseColor = textureGrad( map, sfUv, sfDx, sfDy ); }
    else sampledDiffuseColor = texture2D( map, vMapUv );
    float sfL = dot(sampledDiffuseColor.rgb, vec3(0.333));
    // (what has no rows: the photo over itself at another size, with the contrast that takes away put back)
    if (uSfGrid.x < 0.0) sampledDiffuseColor.rgb = max(vec3(0.0), (mix(sampledDiffuseColor.rgb, texture2D( map, vMapUv * -uSfGrid.x + vec2(0.37, 0.61) ).rgb, 0.5) - uSfGrid.y) * 1.35 + uSfGrid.y);
  #else
    ${read}
  #endif`);
  else console.warn('[surface] map_fragment has changed: the photos are not broken up');
  C.color_fragment += '\n#ifdef SURF\n  if (uSf.x > 0.5) diffuseColor.rgb = sfColor(diffuseColor.rgb);\n#endif';
  C.roughnessmap_fragment += '\n#ifdef SURF\n  if (uSf.x > 0.5) roughnessFactor = clamp(roughnessFactor * sfR, 0.12, 1.0);\n#endif';
  // The relief (High and Ultra, near): two more readings of the photo, a pixel to the side and one up; with `sfL` of the first
  if (C.map_fragment.includes('sfL')) C.normal_fragment_maps += `
#if defined( SURF ) && defined( USE_MAP )
  if (uSfQ > 0.5 && uSf.w != 0.0) {
    vec3 sfSx = dFdx(-vViewPosition), sfSy = dFdy(-vViewPosition);
    float sfNear = 1.0 - smoothstep(0.0025, 0.008, max(length(sfSx), length(sfSy)));
    if (sfNear > 0.0) {
      vec2 sfD = vec2(dot(textureGrad(map, sfUv + sfDx, sfDx, sfDy).rgb, vec3(0.333)), dot(textureGrad(map, sfUv + sfDy, sfDx, sfDy).rgb, vec3(0.333))) - sfL;
      vec3 sfR1 = cross(sfSy, normal), sfR2 = cross(normal, sfSx);
      float sfDet = dot(sfSx, sfR1) * faceDirection;
      vec3 sfG = sign(sfDet) * (sfD.x * sfR1 + sfD.y * sfR2) * uSf.w * sfNear;
      normal = normalize(abs(sfDet) * normal - sfG);
    }
  }
#endif`;
  // clone() keeps neither the defines nor what is ours; the uniforms go in as the program is asked for (geo.js, PHOTO_CLAMP)
  const P = THREE.MeshStandardMaterial.prototype, copy = P.copy, build = P.onBuild;
  P.copy = function (src) {
    copy.call(this, src);
    if (src.surf) surfaceOf(this, src.surf);
    return this;
  };
  P.onBuild = function (object, sh, r) {
    build.call(this, object, sh, r);
    if (!this.surf) return;
    const K = KINDS[this.surf], u = sh.uniforms;
    u.uSf = { value: new THREE.Vector4(K[0], K[1], K[2], K[3]) }; u.uSfGrid = { value: new THREE.Vector4(K[4] || 0, K[5] || 0, K[6] || 0, K[7] || 0) };
    u.uSfWet = SURF.wet; u.uSfQ = SURF.q; u.uSfNoise = { value: wearNoise() };
  };
}
// Gives a material the surface of a kind (KINDS; 'off': the same program, and nothing drawn)
export function surfaceOf(m, kind) {
  if (!SURF_ON) return m;
  m.surf = KINDS[kind] ? kind : 'off';
  m.defines = { ...m.defines, SURF: '' };
  return m;
}
