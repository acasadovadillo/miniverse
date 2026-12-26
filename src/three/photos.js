// The photo textures: CC0 photos from ambientCG (see assets/LICENCIAS.md) shrunk
// and without their own colour, in assets/tex/ with a name that changes with their content. Each one keeps the photo's drawing
// with the mean of each channel in `mean` (from 0 to 255); `m` is what it measures in the world, in metres (width, height);
// `k`, if it has it, lowers its contrast (the slate, from afar, was noisy); `detail`, that the ground also uses it as grey
// detail. textures.js gives a single graphics texture per photo and each material tints it with its colour (see photoTex): for
// that they must have arrived before the materials are made, and the view requests them as soon as it is created
// (preloadPhotos), while one signs in with the account. If any has not arrived, the canvas painted by code is seen and the
// photo on top when it arrives, as before. Without a view (the server's world) none is downloaded.

export const PHOTOS = {
  teja: { file: 'teja.eef90e8b.webp', mean: 162, m: [2.9, 2.9] },   // RoofingTiles014B, 512×512
  pizarra: { file: 'pizarra.bbe84806.webp', mean: 135, m: [1.4, 1.4], k: 0.65 },   // RoofingTiles001, 512×512
  piedra: { file: 'piedra.460f689e.webp', mean: 149, m: [2.2, 1.1] },   // Bricks089, 512×256
  tablas: { file: 'tablas.c1ff4ef3.webp', mean: 191, m: [2.2, 2.2] },   // Wood080, 512×512
  entarimado: { file: 'entarimado.699f296d.webp', mean: 167, m: [2.0, 2.0] },   // Planks037A, 512×512
  madera: { file: 'madera.218ae3f9.webp', mean: 191, m: [1.0, 1.0] },   // Wood094, 256×256
  paja: { file: 'paja.3a2d004e.webp', mean: 191, m: [1.5, 1.5] },   // ThatchedRoof001A, 512×512
  grava: { file: 'grava.7b798147.webp', mean: 154, m: [1.6, 1.6] },   // Gravel043, 512×512
  losa: { file: 'losa.a8b61e47.webp', mean: 183, m: [2.3, 1.15] },   // Tiles130, 512×256
  corteza: { file: 'corteza.ad5cdfd8.webp', mean: 145, m: [1.0, 1.0] },   // Bark012, 512×512
  roca: { file: 'roca.c0f05b83.webp', mean: 136, m: [2.0, 2.0], detail: true },   // Rock030, 512×512
  hierba: { file: 'hierba.72d24a93.webp', mean: 183, m: [1.4, 1.4], detail: true },   // Grass004, 512×512
  tierra: { file: 'tierra.a7d15c50.webp', mean: 183, m: [2.0, 2.0], detail: true },   // Ground103, 512×512
  arena: { file: 'arena.9221d77b.webp', mean: 191, m: [2.0, 2.0] },   // Ground080, 512×512 (the pitted surface of the fountain's limestone: fountain3d.js)
};
const LOADS = new Map(), READY = new Map();
// The photo of a key, when it arrives (or null if it fails); null at once if there is nowhere to put it (no document). It
// is decoded off the main thread (decode): when it is used it is ready, without the pause of decoding it on uploading it
// to the graphics card
export function photo(key) {
  const p = PHOTOS[key];
  if (!p || typeof document === 'undefined') return null;
  if (!LOADS.has(key)) LOADS.set(key, new Promise(res => {
    const img = new Image();
    img.decoding = 'async';
    img.src = new URL(`../../assets/tex/${p.file}`, import.meta.url).href;
    // (if it cannot be prepared, it is used as before: each variant, its tinted copy)
    const ok = () => { try { READY.set(key, prep(p, img)); } catch (e) { console.warn(`No se ha podido preparar la textura ${p.file}`, e); } res(img); };
    const bad = () => { console.warn(`No ha llegado la textura ${p.file}: se queda la pintada`); res(null); };
    // (decode() can fail without the image failing, for example with little memory: then, as always, on loading)
    img.decode().then(ok, () => { if (img.complete) (img.naturalWidth ? ok : bad)(); else { img.onload = ok; img.onerror = bad; } });
  }));
  return LOADS.get(key);
}
// What textures.js needs of each photo, prepared on arrival (on the sign-in screen, without hurry) and not when making
// the materials: the image that goes to the graphics card (the slate, with its contrast already lowered), the histogram
// of each channel (to get each variant's tint) and, in the ground detail ones, the red channel (to bake them in grey)
function prep(p, img) {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  c.width = img.width; c.height = img.height;
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height), d = data.data, hist = [new Float64Array(256), new Float64Array(256), new Float64Array(256)];
  let src = img, red = null;
  if (p.detail) { red = new Uint8Array(d.length / 4); for (let i = 0, j = 0; i < d.length; i += 4, j++) red[j] = d[i]; }
  if (p.k) { const soft = p.k, m = p.mean * (1 - soft); for (let i = 0; i < d.length; i += 4) { d[i] = m + d[i] * soft; d[i + 1] = m + d[i + 1] * soft; d[i + 2] = m + d[i + 2] * soft; } g.putImageData(data, 0, 0); src = c; }
  for (let i = 0; i < d.length; i += 4) { hist[0][d[i]]++; hist[1][d[i + 1]]++; hist[2][d[i + 2]]++; }
  return { img: src, w: img.width, h: img.height, hist, red };
}
// The photo already prepared (see prep), or null if it has not arrived yet (or does not arrive)
export const photoNow = key => READY.get(key) || null;

// Starts downloading all of them (those the game uses) and says when they have all arrived or failed. Only once
let ALL = null, settled = false;
export function preloadPhotos() {
  if (ALL) return ALL;
  const t0 = performance.now(), keys = Object.keys(PHOTOS);
  ALL = Promise.all(keys.map(k => photo(k))).then(list => {
    settled = true;
    console.info(`[texturas] fotos listas en ${Math.round(performance.now() - t0)} ms (${list.filter(Boolean).length} de ${keys.length})`);
  });
  return ALL;
}
// Have all those requested arrived (or failed) yet?
export const photosSettled = () => settled;
