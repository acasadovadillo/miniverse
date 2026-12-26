// The video memory that the textures, the draw buffers and the geometry ask for, measured where it is asked for: the calls
// that reserve room on the graphics card (texStorage, texImage, renderbufferStorage) and those that release it (deleteTexture,
// deleteRenderbuffer) are noted. So what they really take up comes out, shared or not: renderer.info.memory.textures only counts
// objects, and a 2048² floating-point one weighs as much as a hundred of 64². For F3 and the bench; it changes nothing of what is
// painted.
// (the bytes per texel of each sized format; those not listed, 4)
const BPP = {
  0x8229: 1, 0x822B: 2, 0x8051: 4, 0x8058: 4, 0x8C41: 4, 0x8C43: 4, 0x8056: 2, 0x8057: 2, 0x8D62: 2,   // R8, RG8, RGB8, RGBA8, SRGB8, SRGB8_A8, RGBA4, RGB5_A1, RGB565
  0x822D: 2, 0x822E: 4, 0x822F: 4, 0x8230: 8, 0x881A: 8, 0x881B: 8, 0x8814: 16, 0x8815: 16, 0x8C3A: 4,   // R16F, R32F, RG16F, RG32F, RGBA16F, RGB16F, RGBA32F, RGB32F, R11G11B10F
  0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x8D48: 1, 0x84F9: 4, 0x1902: 4,   // depth and stencil
  0x1906: 1, 0x1909: 1, 0x190A: 2,   // ALPHA, LUMINANCE, LUMINANCE_ALPHA
};
const bpp = f => BPP[f] ?? 4;

// Starts noting in a context (once; those already uploaded before do not count). Returns the count.
// Only the calls that reserve or release are wrapped, which are few (on uploading something): the texture they go to is
// then asked of the context (getParameter, without going to the graphics card: the browser keeps track of what is
// bound). The binding ones (bindTexture, activeTexture), which Three makes hundreds of times per frame, stay as they are
export function trackVram(gl) {
  if (!gl || gl.__vram) return gl?.__vram || null;
  const V = (gl.__vram = { tex: new Map(), rb: new Map(), buf: new Map(), uploads: 0 });
  const CUBE = gl.TEXTURE_CUBE_MAP, faceOf = t => (t >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && t <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z ? CUBE : t);
  const BIND = new Map([[gl.TEXTURE_2D, gl.TEXTURE_BINDING_2D], [CUBE, gl.TEXTURE_BINDING_CUBE_MAP], [gl.TEXTURE_2D_ARRAY, gl.TEXTURE_BINDING_2D_ARRAY], [gl.TEXTURE_3D, gl.TEXTURE_BINDING_3D]].filter(([a, b]) => a !== undefined && b !== undefined));
  const wrap = (name, after) => { const f = gl[name]; if (typeof f !== 'function') return; gl[name] = function (...a) { const r = f.apply(this, a); try { after(a, r); } catch {} return r; }; };
  const cur = target => { const b = BIND.get(faceOf(target)); return b === undefined ? null : gl.getParameter(b); };
  wrap('deleteTexture', ([tex]) => { V.tex.delete(tex); });
  // (texStorage reserves all the levels at once)
  wrap('texStorage2D', ([t, levels, f, w, h]) => {
    const tex = cur(t); if (!tex) return;
    let b = 0; for (let l = 0; l < levels; l++) b += Math.max(1, w >> l) * Math.max(1, h >> l) * bpp(f);
    V.tex.set(tex, { bytes: b * (t === CUBE ? 6 : 1), w, h, f, levels }); V.uploads++;
  });
  wrap('texStorage3D', ([t, levels, f, w, h, d]) => {
    const tex = cur(t); if (!tex) return;
    let b = 0; for (let l = 0; l < levels; l++) b += Math.max(1, w >> l) * Math.max(1, h >> l) * d * bpp(f);
    V.tex.set(tex, { bytes: b, w, h, f, levels }); V.uploads++;
  });
  // (texImage, level by level; level 0 sets the size, and generateMipmap adds a third to it)
  wrap('texImage2D', a => {
    const [t, level, f] = a, tex = cur(t); if (!tex) return;
    let w, h;
    if (a.length >= 8) { w = a[3]; h = a[4]; } else { const s = a[5]; w = s?.videoWidth || s?.naturalWidth || s?.displayWidth || s?.width || 0; h = s?.videoHeight || s?.naturalHeight || s?.displayHeight || s?.height || 0; }
    const e = V.tex.get(tex) || { bytes: 0, lv: new Map(), w, h, f, levels: 0 };
    if (!e.lv) return;   // (an upload on top of a texStorage: it does not reserve)
    e.lv.set(t + ':' + level, w * h * bpp(f));
    if (level === 0) { e.w = w; e.h = h; e.f = f; e.mip = false; }
    e.bytes = [...e.lv.values()].reduce((s, x) => s + x, 0) * (e.mip ? 4 / 3 : 1);
    V.tex.set(tex, e); V.uploads++;
  });
  wrap('generateMipmap', ([t]) => { const e = V.tex.get(cur(t)); if (e?.lv && !e.mip) { e.mip = true; e.bytes *= 4 / 3; } });
  // (the geometry: bufferData reserves a buffer's room, the vertices and the indices; bufferSubData only fills it. The
  // buffer is the one bound to that target, asked as the textures', a few times per upload)
  const BUF = new Map([[gl.ARRAY_BUFFER, gl.ARRAY_BUFFER_BINDING], [gl.ELEMENT_ARRAY_BUFFER, gl.ELEMENT_ARRAY_BUFFER_BINDING], [gl.UNIFORM_BUFFER, gl.UNIFORM_BUFFER_BINDING], [gl.COPY_READ_BUFFER, gl.COPY_READ_BUFFER_BINDING], [gl.COPY_WRITE_BUFFER, gl.COPY_WRITE_BUFFER_BINDING]].filter(([a, b]) => a !== undefined && b !== undefined));
  wrap('deleteBuffer', ([b]) => { V.buf.delete(b); });
  wrap('bufferData', ([t, d, , off, len]) => {
    const b = BUF.has(t) && gl.getParameter(BUF.get(t)); if (!b) return;
    V.buf.set(b, typeof d === 'number' ? d : len ? len * (d.BYTES_PER_ELEMENT || 1) : d ? d.byteLength - (off || 0) * (d.BYTES_PER_ELEMENT || 1) : 0);
  });
  const rbNow = () => gl.getParameter(gl.RENDERBUFFER_BINDING);
  wrap('deleteRenderbuffer', ([rb]) => { V.rb.delete(rb); });
  wrap('renderbufferStorage', ([, f, w, h]) => { const rb = rbNow(); if (rb) V.rb.set(rb, w * h * bpp(f)); });
  wrap('renderbufferStorageMultisample', ([, s, f, w, h]) => { const rb = rbNow(); if (rb) V.rb.set(rb, w * h * bpp(f) * Math.max(1, s)); });
  return V;
}
// What there is now: textures (number and MB), draw buffers (MB) and the geometry (vertex and index buffers: number, MB)
export function vramOf(gl) {
  const V = gl?.__vram;
  if (!V) return null;
  let tex = 0, rb = 0, buf = 0;
  for (const e of V.tex.values()) tex += e.bytes;
  for (const b of V.rb.values()) rb += b;
  for (const b of V.buf.values()) buf += b;
  return { n: V.tex.size, texMB: tex / 1048576, rbMB: rb / 1048576, nBuf: V.buf.size, bufMB: buf / 1048576, uploads: V.uploads };
}
// The context has been lost: what was on the graphics card no longer exists (Three uploads it again and it is noted
// afresh)
export function vramLost(gl) { const V = gl?.__vram; if (V) { V.tex.clear(); V.rb.clear(); V.buf.clear(); } }
// The biggest ones, to find what weighs (width×height, format, MB)
export function vramTop(gl, n = 12) {
  const V = gl?.__vram;
  if (!V) return [];
  return [...V.tex.values()].sort((a, b) => b.bytes - a.bytes).slice(0, n).map(e => `${e.w}×${e.h}:${e.f.toString(16)}:${(e.bytes / 1048576).toFixed(2)}`);
}
