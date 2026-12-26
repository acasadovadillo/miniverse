/* pelo.js: the hairstyles of Miniverse's creator. A cap that follows the skull, opaque locks and a strand texture, no alpha.

   USE: it is loaded with <script src="parts/pelo.js"> before or after persona.js. persona.build uses it by itself:
     P.build({ sex: 'f', skin: '#e8b07a', hair: '#7a4a2a', hairStyle: 'largo', ... }, { det: 1 | 2, res: 512 | 1024 })
   hairStyle: corto, largo, coleta, rizado, mono, tupe, pinchos, cresta.
   look.hairVersion: pinchos 'puntas' (8-11 cm, no single peak) | 'cepillo' (blunt, 3-4 cm); cresta 'alta' (8-11 cm) | 'baja' (4 cm, blunt edge).
   look.crece 0..3 (Plan E §5.3, hair that grows with real days): each step lengthens the edge about 1.5 cm (more at the
   nape), lets the fringe fall over the forehead and, on the long styles, lengthens the ends; tied styles (coleta, mono,
   and trenza through sueltos) only get loose strands round the face. calvo: no cap, the hair left on the sides and the
   back painted short; rapado: shaved to the skin (painted) and filling in, a brush cut (pinchos cepillo) at step 2 and a
   short cut (corto) at step 3.
   The rest (trenza, panuelo) stays in persona.js. Without this file, persona works with its usual hairstyles.

   WHAT IT EXPORTS: peinado(look) returns { cola, tapaOrejas, forma(C), malla(C), pinta(Q) } or null; ESTILOS, the ids; PRESUPUESTO, the triangles of section 4.2 at det 1.

   HOW IT IS MADE
     - Skull coordinates (th, h): th in degrees, 0 in front, 90 to the left, 180 behind; h in head heights, 0 chin, 1 crown.
     - casco(): the cap, with thickness and edge per style. It carries the canvas block R.casco2 (th horizontally, from the crown to the edge vertically).
     - ruta(): a path over the skull. It is interpolated in the world and set back onto it, so it crosses the crown without jumps.
     - cae(): what hangs: a strand that falls and collides with head, neck, trunk and shoulders, hence the fall over the chest or the back.
     - cinta(): a lock with a tent section (4 triangles per stretch) or closed (8). tubo(): an n-sided section, for tails, buns and curls.
     - The contact is baked into oscV (label 'H'): the lock's root and edges dark, and so they separate from each other without more triangles. */
LOOK.parts.pelo = (THREE, LOOK) => {
  const { sin, cos, abs, max, min, pow, hypot, atan2, floor, PI } = Math;
  const deg = r => r * 180 / PI;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const G = (x, s) => Math.exp(-x * x / (2 * s * s));
  const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const vmul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], vlen = a => hypot(a[0], a[1], a[2]);
  const vnorm = a => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vlerp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const signo = x => (x < 0 ? -1 : 1);
  const nor180 = th => { let t = th; while (t > 180) t -= 360; while (t < -180) t += 360; return t; };
  const ruidoP = (th, y) => LOOK.fbm2((th + 180) / 30, y, 2, 12, 0);   // periodic in th

  // Hairlines, by |th|: what is painted on the face (hl) and the cap's edge (hlC)
  const HL = {
    corto: [[0, 0.785], [22, 0.782], [38, 0.755], [50, 0.71], [62, 0.665], [72, 0.625], [79, 0.585], [84, 0.52], [87, 0.45], [90, 0.45], [94, 0.60], [100, 0.50], [108, 0.40], [118, 0.33], [132, 0.285], [150, 0.26], [180, 0.25]],
    cortoC: [[0, 0.80], [22, 0.797], [38, 0.77], [50, 0.732], [62, 0.69], [72, 0.655], [84, 0.635], [94, 0.625], [100, 0.53], [108, 0.43], [118, 0.365], [132, 0.32], [150, 0.30], [180, 0.295]],
    recogido: [[0, 0.775], [14, 0.77], [30, 0.745], [48, 0.69], [64, 0.63], [78, 0.585], [90, 0.565], [100, 0.545], [115, 0.44], [135, 0.34], [160, 0.28], [180, 0.255]],
    largo: [[0, 0.785], [14, 0.775], [30, 0.74], [48, 0.68], [64, 0.60], [78, 0.51], [90, 0.42], [120, 0.33], [180, 0.26]],
    rizado: [[0, 0.72], [20, 0.715], [40, 0.675], [60, 0.585], [80, 0.46], [100, 0.36], [130, 0.27], [180, 0.215]],
  };

  // ================================================================ the workshop: what the hairstyles share
  function Taller(C) {
    const { V, oscV, pv, idx, PH, PM, P, sec, padT, dirCraneo, yH, chin, H, zCab, d, det, R, rng, jx, jy } = C;
    const T = { C, grueso: null, borde: null, caida: 3.2 }, B = R.casco2, BM = R.mechon, Wh = { head: 1 }, cc = [0, yH(0.62), zCab - 0.01];

    const craneo = T.craneo = (th, h) => { const hh = min(h, 0.999), kq = sm(0.86, 0.95, hh); return kq < 1 ? vlerp(PM(th, hh), PH(th, hh), kq) : PH(th, hh); };
    const tCap = T.tCap = (th, h) => {
      if (!T.grueso) return 0;
      const ed = T.borde(th); if (h < ed) return 0;
      const s = pow(clamp((0.992 - h) / (0.992 - ed)), 1 / 1.6);
      return max(0, T.grueso(th, s, h) * (1 - pow(s, T.caida)));
    };
    // Skull coordinates of point p, by the ray from the centre: it also works near the crown
    const aCraneo = T.aCraneo = p => {
      const dx = p[0] - cc[0], dy = p[1] - cc[1], dz = p[2] - cc[2], th = deg(atan2(p[0] / (0.29 * H), (p[2] - zCab) / (0.40 * H))), el = atan2(dy, hypot(dx, dz));
      let a = 0.2, b = 0.999;
      for (let i = 0; i < 9; i++) { const m = (a + b) / 2, q = PH(th, m), e2 = atan2(q[1] - cc[1], hypot(q[0] - cc[0], q[2] - cc[2])); if (e2 < el) a = m; else b = m; }
      return [th, (a + b) / 2];
    };
    const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t, o = []; for (let i = 0; i < p1.length; i++) o.push(0.5 * (2 * p1[i] + (p2[i] - p0[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (3 * p1[i] - p0[i] - 3 * p2[i] + p3[i]) * t3)); return o; };
    const spline = T.spline = (ctrl, n) => {
      const o = [], m = ctrl.length - 1;
      for (let i = 0; i <= n; i++) { const u = i / n * m, j = min(floor(u), m - 1), t = u - j; o.push(cr(ctrl[max(j - 1, 0)], ctrl[j], ctrl[j + 1], ctrl[min(j + 2, m)], t)); }
      return o;
    };
    // A path over the cap. ctrl: [th, h, gap]; returns n + 1 world points
    T.ruta = (ctrl, n) => {
      const mundo = ctrl.map(c => vadd(craneo(c[0], c[1]), vmul(dirCraneo(c[0], min(c[1], 0.999)), tCap(c[0], c[1]) + (c[2] || 0))));
      const sep = spline(ctrl.map(c => [c[2] || 0]), n);
      return spline(mundo, n).map((p, i) => { const q = aCraneo(p); return vadd(craneo(q[0], q[1]), vmul(dirCraneo(q[0], q[1]), tCap(q[0], q[1]) + sep[i][0])); });
    };
    // Pushes p out of head, neck, trunk and shoulders, with cl of clearance
    const empuja = (p, cl, soloZ) => {
      let x = p[0], z = p[2]; const y = p[1], h = (y - chin) / H;
      if (h > -0.02 && h < 0.995) {
        const th = deg(atan2(x / (0.29 * H), (z - zCab) / (0.40 * H))), q = PH(th, h), rS = hypot(q[0], q[2] - zCab), r = hypot(x, z - zCab);
        if (r < rS + cl) { const k = (rS + cl) / (r || 1e-4); x *= k; z = zCab + (z - zCab) * k; }
      }
      if (h < 0.15 && soloZ) {   // soloZ -1 down the back, +1 in front: it moves only in z and does not open out over the shoulders
        const yy = max(y, d.yP), s = sec(yy), a = s[0] + cl, e = s[4], ux = min(1, abs(x) / a);
        if (ux < 1) { const kk = pow(1 - pow(ux, 2 / e), e / 2); if (soloZ < 0) { const zb = s[3] - (s[2] + padT(yy, 180) + cl) * kk; if (z > zb) z = zb; } else { const zb = s[3] + (s[1] + padT(yy, 0) + cl) * kk; if (z < zb) z = zb; } }
        return [x, y, z];
      }
      if (h < 0.15) {
        const yy = max(y, d.yP), s = sec(yy), bz = z >= s[3] ? s[1] : s[2], th = deg(atan2(x / s[0], (z - s[3]) / bz)), q = P(th, yy, padT(yy, th)), rS = hypot(q[0], q[2] - s[3]), r = hypot(x, z - s[3]);
        if (r < rS + cl) { const k = (rS + cl) / (r || 1e-4); x *= k; z = s[3] + (z - s[3]) * k; }
        const rr = 0.064 + cl; let yR = y;
        for (const sg of [1, -1]) { const dx = x - sg * jx, dy = yR - jy, dz = z, dl = hypot(dx, dy, dz); if (dl < rr) { const k = rr / (dl || 1e-4); x = sg * jx + dx * k; yR = jy + dy * k; z = dz * k; } }
        return [x, yR, z];
      }
      return [x, y, z];
    };
    // The falling strand. o: g gravity, cl clearance, yFin height at which it stops, guia(p) -> [x, z] it tends to and kg
    // its strength
    T.cae = (p0, d0, L, o = {}) => {
      const paso = 0.012, pts = [p0], g = o.g === undefined ? 0.2 : o.g, cl = o.cl === undefined ? 0.012 : o.cl; let p = p0, dr = vnorm(d0);
      for (let s = 0; s < L; s += paso) {
        let w = vadd(vmul(dr, 1 - g), [0, -g, 0]);
        if (o.guia) { const t = o.guia(p); w = vadd(w, [(t[0] - p[0]) * o.kg, 0, (t[1] - p[2]) * o.kg]); }
        dr = vnorm(w);
        const q = empuja(vadd(p, vmul(dr, paso)), cl, o.soloZ);
        dr = vnorm(vsub(q, p)); pts.push(q); p = q;
        if (o.yFin !== undefined && q[1] <= o.yFin) break;
      }
      return pts;
    };
    // Waves what hangs a little, more the lower it goes: a ruler is not hair
    T.ondula = (pts, amp, ciclos, fase) => pts.map((p, i) => { const k = i / (pts.length - 1), a = amp * sm(0.1, 0.7, k); return [p[0] + a * sin(k * ciclos * 2 * PI + fase), p[1], p[2] + a * 0.4 * cos(k * ciclos * 1.3 * 2 * PI + fase)]; });
    // Spreads n + 1 points at equal distance along the line
    T.muestra = (pts, n) => {
      const ac = [0]; for (let i = 1; i < pts.length; i++) ac.push(ac[i - 1] + vlen(vsub(pts[i], pts[i - 1])));
      const L = ac[ac.length - 1], o = []; let j = 0;
      for (let i = 0; i <= n; i++) { const t = L * i / n; while (j < pts.length - 2 && ac[j + 1] < t) j++; o.push(vlerp(pts[j], pts[j + 1], clamp((t - ac[j]) / ((ac[j + 1] - ac[j]) || 1e-6)))); }
      return o;
    };
    // Outward, at any point: a ray from the skull's centre at the top, from the body's axis at the bottom
    const afuera = T.afuera = p => {
      const k = sm(yH(-0.05), yH(0.18), p[1]), yb = clamp(p[1], d.yP, chin), cB = [0, p[1], sec(yb)[3]], c = vlerp(cB, [0, yH(0.58), zCab - 0.01], k);
      return vnorm(vsub(p, c));
    };
    // Weight of what hangs: from the head to the trunk, by height
    T.pesoCuelga = p => { const y = p[1], t = sm(yH(0.14), chin - 0.09, y), t2 = sm(chin - 0.02, chin - 0.14, y); return { head: 1 - t, neck: t * (1 - t2), torso: t * t2 }; };

    // Joins two rings with the faces outward from their centre
    const puente = T.puente = (a, b) => {
      let c = [0, 0, 0]; for (const i of a) c = vadd(c, pv(i)); for (const i of b) c = vadd(c, pv(i)); c = vmul(c, 1 / (a.length + b.length));
      for (let j = 0; j < a.length - 1; j++) {
        const p0 = pv(a[j]), p1 = pv(a[j + 1]), p2 = pv(b[j + 1]), p3 = pv(b[j]), n = vcross(vsub(p2, p0), vsub(p3, p1)), cen = vmul(vadd(vadd(p0, p1), vadd(p2, p3)), 0.25);
        if (vdot(n, vsub(cen, c)) > 0) idx.push(a[j], a[j + 1], b[j + 1], a[j], b[j + 1], b[j]); else idx.push(a[j], b[j + 1], a[j + 1], a[j], b[j], b[j + 1]);
      }
    };

    const puenteFuera = (a, b) => {
      for (let j = 0; j < a.length - 1; j++) {
        const p0 = pv(a[j]), p1 = pv(a[j + 1]), p2 = pv(b[j + 1]), p3 = pv(b[j]), n = vcross(vsub(p2, p0), vsub(p3, p1)), cen = vmul(vadd(vadd(p0, p1), vadd(p2, p3)), 0.25);
        if (vdot(n, vsub(cen, cc)) > 0) idx.push(a[j], a[j + 1], b[j + 1], a[j], b[j + 1], b[j]); else idx.push(a[j], b[j + 1], a[j + 1], a[j], b[j], b[j + 1]);
      }
    };
    // Cap. o: nT, nS, borde(th), grueso(th, s, h), osc(th, s, h), lump, caida, base
    T.casco = o => {
      T.borde = o.borde; T.grueso = o.grueso; T.caida = o.caida === undefined ? 3.2 : o.caida;
      const { nT, nS } = o, base = o.base === undefined ? 0.8 : o.base, lump = o.lump || 0, qA = vadd(PH(0, 0.9995), [0, o.grueso(0, 0, 1), 0]); let prev = null;
      for (let i = 1; i <= nS; i++) {
        const s = i / nS, ring = [];
        for (let j = 0; j <= nT; j++) {
          const th = -180 + 360 * j / nT, ed = o.borde(th), h = lerp(0.992, ed, pow(s, 1.6)), n = dirCraneo(th, h);
          const lu = (LOOK.fbm2((th + 180) / 36, s * 3.1 + 3.3, 2, 10, 0) - 0.5) * lump * sm(0.02, 0.25, s) * sm(0.95, 0.6, s);
          const t = i === nS ? 0.0012 : max(0.0015, o.grueso(th, s, h) * (1 - pow(s, T.caida)) + lu);
          const iv = V(vadd(craneo(th, h), vmul(n, t)), B.x + B.w * j / nT, B.y + B.h * s, Wh, 'pelo', 'H');
          oscV[iv] = (o.osc ? o.osc(th, s, h) : 1) * base; ring.push(iv);
        }
        if (prev) puenteFuera(prev, ring);
        else { const tapa = []; for (let j = 0; j <= nT; j++) { const iv = V(qA, B.x + B.w * j / nT, B.y + 0.6, Wh, 'pelo', 'H'); oscV[iv] = (o.osc ? o.osc(0, 0, 1) : 1) * base; tapa.push(iv); } puenteFuera(tapa, ring); }
        prev = ring;
      }
    };

    // Lock. o: w half width, alto crest, baja how far the edges sink, punta and raiz relative width at the ends, cerrada, peso(p), oscR and oscP darkness of root and tip, sale(p)
    T.cinta = (pts, o = {}) => {
      const N = pts.length - 1, w0 = o.w === undefined ? 0.012 : o.w, alto = o.alto === undefined ? 0.003 : o.alto, baja = o.baja === undefined ? 0.0035 : o.baja, cerrada = !!o.cerrada;
      const punta = o.punta === undefined ? 0.12 : o.punta, raiz = o.raiz === undefined ? 0.45 : o.raiz, oscR = o.oscR === undefined ? 0.8 : o.oscR, oscP = o.oscP === undefined ? 1 : o.oscP, borde = o.borde === undefined ? 0.8 : o.borde, peso = o.peso || (() => Wh), sale = o.sale || afuera, afina = o.afina === undefined ? 0.5 : o.afina;
      const ac = [0]; for (let i = 1; i <= N; i++) ac.push(ac[i - 1] + vlen(vsub(pts[i], pts[i - 1])));
      const L = ac[N] || 1e-4, u0 = rng() * 0.7, wu = 0.28, vk = min(1, L / 0.34), v0 = rng() * (1 - vk);
      let pr = null;
      for (let i = 0; i <= N; i++) {
        const k = ac[i] / L, c = pts[i], flow = vnorm(vsub(pts[min(i + 1, N)], pts[max(i - 1, 0)])), lado = vnorm(vcross(flow, sale(c))), dir = vnorm(vcross(lado, flow));
        const w = w0 * (k < 0.2 ? lerp(raiz, 1, k / 0.2) : k > afina ? (o.redonda ? lerp(punta, 1, Math.sqrt(max(0, 1 - pow((k - afina) / (1 - afina), 2)))) : lerp(1, punta, pow((k - afina) / (1 - afina), 1.5))) : 1), a = alto * (w / w0), pw = peso(c);
        const vy = BM.y + BM.h * (v0 + vk * k), x0 = BM.x + BM.w * u0, xw = BM.w * wu, ob = lerp(oscR, oscP, sm(0, 0.6, k));
        const ring = [
          V(vadd(c, vadd(vmul(lado, -w), vmul(dir, -baja))), x0, vy, pw, 'mech', 'H', vnorm(vadd(dir, vmul(lado, -0.5)))),
          V(vadd(c, vmul(dir, a)), x0 + xw * 0.5, vy, pw, 'mech', 'H', dir),
          V(vadd(c, vadd(vmul(lado, w), vmul(dir, -baja))), x0 + xw, vy, pw, 'mech', 'H', vnorm(vadd(dir, vmul(lado, 0.5)))),
        ];
        oscV[ring[0]] = oscV[ring[2]] = ob * borde; oscV[ring[1]] = ob;
        if (cerrada) {
          const fondo = V(vadd(c, vmul(dir, -a - baja)), x0 + xw * 0.5, vy, pw, 'mech', 'H', vmul(dir, -1)), cierre = V(ring[0] === undefined ? c : pv(ring[0]), x0, vy, pw, 'mech', 'H', vnorm(vadd(dir, vmul(lado, -0.5))));
          oscV[fondo] = ob * 0.6; oscV[cierre] = ob * borde; ring.push(fondo, cierre);
        }
        if (pr) puente(pr, ring);
        pr = ring;
      }
    };
    // Tube. rf(k) radius; o: n sides, peso(p, k), oscR, oscP, achata, tapa, u0 (strip of the canvas)
    T.tubo = (pts, rf, o = {}) => {
      const N = pts.length - 1, nL = o.n || 5, peso = o.peso || (() => Wh), oscR = o.oscR === undefined ? 0.78 : o.oscR, oscP = o.oscP === undefined ? 1 : o.oscP, u0 = o.u0 === undefined ? rng() * 0.7 : o.u0, ach = o.achata === undefined ? 1 : o.achata;
      let ac = 0; for (let i = 1; i <= N; i++) ac += vlen(vsub(pts[i], pts[i - 1]));
      const vk = min(1, ac / 0.34), v0 = rng() * (1 - vk), t0 = vnorm(vsub(pts[1], pts[0]));
      let Nn = vnorm(vcross(t0, abs(t0[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), pr = null;
      for (let i = 0; i <= N; i++) {
        const k = i / N, t = vnorm(vsub(pts[min(i + 1, N)], pts[max(i - 1, 0)]));
        Nn = vnorm(vsub(Nn, vmul(t, vdot(Nn, t))));
        const Bn = vcross(t, Nn), r = rf(k), ring = [], w = peso(pts[i], k), ob = lerp(oscR, oscP, sm(0, 0.7, k));
        for (let j = 0; j <= nL; j++) {
          const f = 2 * PI * j / nL, off = vadd(vmul(Nn, cos(f) * r), vmul(Bn, sin(f) * r * ach)), iv = V(vadd(pts[i], off), BM.x + BM.w * (u0 + 0.28 * j / nL), BM.y + BM.h * (v0 + vk * k), w, 'mech', 'H', vnorm(off));
          oscV[iv] = ob * (o.vetas ? lerp(0.82, 1, 0.5 + 0.5 * cos(f * 3)) : 1); ring.push(iv);
        }
        if (pr) puente(pr, ring);
        pr = ring;
      }
      if (o.tapa) { const iv = V(vadd(pts[N], vmul(vnorm(vsub(pts[N], pts[N - 1])), rf(1) * 0.5)), BM.x + BM.w * (u0 + 0.14), BM.y + BM.h * (v0 + vk), peso(pts[N], 1), 'mech', 'H'); oscV[iv] = oscP; C.fan(pr, iv); }
      return pr;
    };
    return T;
  }

  // ================================================================ shared painting
  function oscureceNacimiento(Q) {
    const { R, capa, oscu, suave, CX, CY, est } = Q, col = LOOK.mix(capa, oscu, 0.5), yy = t => CY(est.hl(abs(t)) + 0.004);
    suave(R.cara, 3, 'source-over', 0.8, k2 => { k2.fillStyle = col; k2.beginPath(); k2.moveTo(R.cara.x - 3, yy(180)); for (let t = -180; t <= 180; t += 2) k2.lineTo(CX(t), yy(t)); k2.lineTo(R.cara.x + R.cara.w + 3, yy(180)); k2.lineTo(R.cara.x + R.cara.w + 3, R.cara.y - 3); k2.lineTo(R.cara.x - 3, R.cara.y - 3); k2.closePath(); k2.fill(); });
  }
  // Strands along flow lines over R.casco2: flujo(th, s) returns the tangent [degrees, s] of each step
  function pintaCasco(Q, flujo, o = {}) {
    const { g, R, capa, claro, oscu, rn, res, suave, relleno } = Q, r = R.casco2, UU = t => r.x + r.w * (t + 180) / 360, VV = v => r.y + r.h * v;
    oscureceNacimiento(Q);
    relleno(r, capa, 2);
    const traza = (k2, th0, s0, pasos, largo, ancho, col, al) => {
      let th = th0, s = s0; k2.strokeStyle = col; k2.globalAlpha = al; k2.lineWidth = ancho; k2.beginPath(); k2.moveTo(UU(th), VV(s));
      for (let i = 0; i < pasos; i++) { const f = flujo(th, s), l = hypot(f[0] / 180, f[1]) || 1; th += f[0] / l * largo; s += f[1] / l * largo / 180; k2.lineTo(UU(clamp(th, -180, 180)), VV(clamp(s))); }
      k2.stroke();
    };
    // Masses: wide soft bands, what is seen at middle distance
    suave(r, 4, 'multiply', (o.masa === undefined ? 0.36 : o.masa) * 0.55, k2 => { k2.lineCap = 'round'; for (let i = 0; i < 30; i++) traza(k2, -180 + rn() * 360, rn() * 0.8, 7, 7, 3 + rn() * 4, oscu, 0.5 + rn() * 0.5); k2.globalAlpha = 1; });
    suave(r, 4, 'screen', (o.brillo === undefined ? 0.2 : o.brillo) * 0.7, k2 => { k2.lineCap = 'round'; for (let i = 0; i < 30; i++) traza(k2, -180 + rn() * 360, rn() * 0.7, 6, 7, 1.6 + rn() * 2.4, claro, 0.5 + rn() * 0.5); k2.globalAlpha = 1; });
    // Hebras
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); g.lineCap = 'round'; g.lineJoin = 'round';
    const n = res > 512 ? 2600 : 1200;
    for (let i = 0; i < n; i++) { const cl = rn() < 0.42; traza(g, -180 + rn() * 360, rn(), 4 + floor(rn() * 4), 3 + rn() * 5, 0.2 + rn() * 0.36, cl ? claro : oscu, (cl ? 0.13 : 0.19) * (0.4 + rn() * 0.6)); }
    g.restore(); g.globalAlpha = 1;
    // Darker at the edge and a high matt sheen
    const gg = g.createLinearGradient(0, r.y, 0, r.y + r.h); gg.addColorStop(0, 'rgba(0,0,0,0.05)'); gg.addColorStop(0.22, 'rgba(255,240,215,0.08)'); gg.addColorStop(0.5, 'rgba(255,240,215,0.02)'); gg.addColorStop(1, 'rgba(0,0,0,0.16)'); g.fillStyle = gg; g.fillRect(r.x, r.y, r.w, r.h);
  }
  // The locks' strands: more contrast than the cap, because each one shows little canvas
  function pintaMechon(Q) {
    const { g, R, capa, claro, oscu, rn, res, relleno } = Q, r = R.mechon;
    relleno(r, capa, 2);
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); g.lineCap = 'round';
    for (let i = 0; i < 26; i++) { const x = r.x + rn() * r.w; g.strokeStyle = rn() < 0.5 ? oscu : claro; g.globalAlpha = 0.06 + rn() * 0.08; g.lineWidth = 3 + rn() * 4; g.beginPath(); g.moveTo(x, r.y); g.bezierCurveTo(x + (rn() - 0.5) * 6, r.y + r.h * 0.33, x + (rn() - 0.5) * 6, r.y + r.h * 0.66, x + (rn() - 0.5) * 4, r.y + r.h); g.stroke(); }
    const n = res > 512 ? 1800 : 900;
    for (let i = 0; i < n; i++) { const x = r.x + rn() * r.w, y0 = r.y + rn() * r.h * 0.85, l = r.h * (0.1 + rn() * 0.3), cl = rn() < 0.42; g.strokeStyle = cl ? claro : oscu; g.globalAlpha = (cl ? 0.18 : 0.24) * (0.4 + rn() * 0.6); g.lineWidth = 0.2 + rn() * 0.4; g.beginPath(); g.moveTo(x, y0); g.quadraticCurveTo(x + (rn() - 0.5) * 2.4, y0 + l * 0.5, x + (rn() - 0.5) * 2.4, y0 + l); g.stroke(); }
    g.restore(); g.globalAlpha = 1;
  }

  // ================================================================ peinados
  const barrido = look => ((look.semilla || 1) % 2 ? 1 : -1);
  const ESTILOS = {};

  // ---------------------------------------------------------------- corto: arriba con volumen y flequillo roto; lados y nuca pegados, oreja a la vista
  // How much a grown cut drops its edge at |th| (in head heights: a little over the ear, about 0.7 cm a step at the nape,
  // the same all across the back so the nape stays straight, never a V; nothing at the forehead, where the fringe falls
  // instead), and the number of steps
  const crece = look => min(3, max(0, look.crece | 0));
  // (how far a fringe comes down, in first steps: the third one barely lower than the second, never a bowl cut)
  const FRENTE = [0, 1, 1.5, 1.75];
  const caeBorde = (a, k) => k * (0.014 * sm(30, 60, a) * sm(118, 84, a) + 0.03 * sm(96, 128, a));
  ESTILOS.corto = {
    forma: C => {
      const hl0 = C.curva1(HL.corto), hc0 = C.curva1(HL.cortoC), ent = a => (C.look.edad === 'mayor' ? 0.055 * G(a - 36, 15) + 0.02 * G(a, 22) : 0), k = crece(C.look);
      // (grown, the cap itself comes down a little over the forehead too, under the fringe, so no skin shows between its
      // strands; less and less each step: the hair on top gains body, the forehead stays open)
      const frente = a => 0.016 * FRENTE[k] * sm(72, 28, a);
      return k ? { hl: a => hl0(a) + ent(a) - 0.8 * caeBorde(a, k), hlC: a => max(0.14, hc0(a) + ent(a) - caeBorde(a, k) - frente(a)), raya: false } : { hl: a => hl0(a) + ent(a), hlC: a => hc0(a) + ent(a), raya: false };
    },
    malla(T, C) {
      const { det, est, look, rng } = C, d2 = det > 1, sg0 = barrido(look), hE = t => est.hlC(abs(t)), seg = d2 ? 5 : 2, k = crece(look), kf = FRENTE[k];
      // (the fringe's edge, swept: lower on the side it falls to, higher on the other, so it never draws a level line)
      const ladea = th => 0.012 * kf * sm(-50, 50, th * sg0) * sm(86, 60, abs(th)) - 0.008 * kf * sm(70, 45, abs(th));
      const borde = th => hE(th) - 0.014 * (1 + 0.5 * k) * ruidoP(th, 7.3) * sm(40, 110, abs(th)) - (k ? 0.012 * kf * (ruidoP(th * 3.2, 4.1) - 0.3) * sm(70, 20, abs(th)) + ladea(th) : 0);
      T.casco({
        nT: d2 ? 56 : 28, nS: d2 ? 9 : 4, borde, lump: (d2 ? 0.005 : 0.009) * (1 + 0.25 * k),
        grueso: (th, s) => { const a = abs(th); return (0.019 + 0.006 * G(a, 42) + 0.0022 * k * G(a, 90) * sm(0.9, 0.3, s)) * lerp(1, 0.28 + 0.1 * k, sm(48, 88, a) * sm(0.15, 0.6, s)) * lerp(1, 0.55 + 0.08 * k, sm(112, 170, a) * sm(0.25, 0.8, s)); },
        osc: (th, s) => lerp(1, 0.82, sm(0.55, 1, s)),
      });
      if (!look.sombrero) {
        // Flequillo: mechones que salen de atrás, barridos a un lado, con la punta a alturas distintas sobre la frente
        // (grown, the fringe falls a little lower, swept to its side and broken into strands of their own lengths; the
        // edges of every strand sink into the cap under it: no daylight between the two)
        const nF = d2 ? 20 : 5;
        for (let i = 0; i < nF; i++) {
          const t = lerp(-56, 56, (i + 0.5) / nF) + (rng() - 0.5) * (d2 ? 6 : 9), he = hE(t), corte0 = 0.004 + pow(rng(), 1.6) * (d2 ? 0.034 : 0.06), corte = k ? corte0 * (1 - 0.12 * k) + ladea(t) : corte0;
          T.cinta(T.ruta([[t - sg0 * 24, min(0.95, he + 0.19), 0.006], [t - sg0 * (9 + 2 * k), he + 0.07 - 0.006 * kf, (0.006 + 0.001 * k) * lerp(1, 0.25, sm(28, 52, abs(t)))], [t + sg0 * (3 + 2 * k), he - corte, 0.0028 * lerp(1, 0.2, sm(28, 52, abs(t)))]], d2 ? 9 : 3), { w: (d2 ? 0.0118 : 0.023) * (0.75 + rng() * 0.5) * (1 + 0.05 * k), alto: 0.0034, baja: d2 ? 0.0055 : 0.014, punta: d2 ? 0.16 : 0.3 + 0.03 * k, afina: 0.75, redonda: true, oscR: 0.86, borde: 0.86 });
        }
        // Whorl: the crown is not left smooth
        const nR = d2 ? 10 : 3;
        for (let i = 0; i < nR; i++) { const t = nor180(-180 + 360 * (i + 0.5) / nR + (rng() - 0.5) * 16); T.cinta(T.ruta([[nor180(t - sg0 * 50), 0.992, 0.002], [nor180(t - sg0 * 18), 0.95, 0.003], [t, 0.86, -0.006]], d2 ? 4 : 2), { w: (d2 ? 0.0135 : 0.026), alto: 0.003, baja: d2 ? 0.006 : 0.012, punta: 0.3, raiz: 0.8, oscR: 0.96 }); }
        // On top: from the whorl forward and to the sides
        const nA = d2 ? 18 : 4;
        for (let i = 0; i < nA; i++) {
          const t = lerp(-110, 110, (i + 0.5) / nA) + (rng() - 0.5) * 9, he = hE(t), e = (0.002 + rng() * (d2 ? 0.007 : 0.0045)) * lerp(1, 0.3, sm(45, 95, abs(t)));
          T.cinta(T.ruta([[t * 1.5 + sg0 * 20, 0.985, e * 0.5], [t * 1.15 + sg0 * 8, lerp(0.985, he, 0.42), e], [t + sg0 * 2, lerp(0.985, he, 0.82), e * 0.6 * lerp(1, 0.4, sm(45, 95, abs(t)))]], seg), { w: (d2 ? 0.0145 : 0.024) * (0.85 + rng() * 0.3), alto: 0.004, baja: d2 ? 0.006 : 0.014, punta: 0.3, oscR: 0.86 });
        }
      }
      // Sides and nape: short, downward and back, with an irregular tip
      for (const sg of [1, -1]) {
        const nL = d2 ? 7 : 2;
        for (let i = 0; i < nL; i++) { const a = lerp(68, 118, (i + 0.5) / nL) + rng() * 4, he = hE(a); T.cinta(T.ruta([[sg * (a - 8), min(0.86, he + 0.2), 0.001], [sg * (a - 1), he + 0.09, 0.0015], [sg * (a + 5), he - 0.006 - rng() * 0.018, 0.0012]], seg), { w: (d2 ? 0.0105 : 0.017), alto: 0.0022, baja: d2 ? 0.003 : 0.006, punta: 0.3, oscR: 0.88 }); }
        const nB = d2 ? 8 : 3;
        for (let i = 0; i < nB; i++) { const a = lerp(124, 180, (i + 0.5) / nB) + (rng() - 0.5) * 4, he = hE(a); T.cinta(T.ruta([[sg * a, 0.95, -0.004], [sg * a, lerp(0.9, he, 0.45), 0.0025], [sg * (a + 1), he - 0.008 - rng() * 0.03, 0.0012]], seg), { w: (d2 ? 0.0125 : 0.022), alto: 0.0028, baja: d2 ? 0.004 : 0.007, punta: 0.34, raiz: 0.8, oscR: 0.94 }); }
      }
    },
    pinta(Q) { const sg0 = barrido(Q.look); pintaCasco(Q, (th, s) => [sg0 * 26 * (1 - s) + (abs(th) > 100 ? 0 : 0), 1]); pintaMechon(Q); },
  };

  // ---------------------------------------------------------------- quiff: the forehead raised 4 cm in a wide wave; sides flat and combed back
  ESTILOS.tupe = {
    forma: C => {
      const hl0 = C.curva1(HL.corto), hc0 = C.curva1(HL.cortoC);
      return { hl: hl0, hlC: hc0, raya: false };
    },
    malla(T, C) {
      const { det, est, look, rng } = C, d2 = det > 1, sg0 = barrido(look), k = crece(look), hE = t => max(0.14, est.hlC(abs(t)) - caeBorde(abs(t), k)), seg = d2 ? 6 : 3;
      T.casco({
        nT: d2 ? 56 : 28, nS: d2 ? 11 : 5, caida: 7, lump: d2 ? 0.003 : 0.005, borde: th => hE(th) - 0.01 * (1 + 0.5 * k) * ruidoP(th, 3.1) * sm(50, 110, abs(th)),
        grueso: (th, s) => {
          const a = abs(th), ola = 0.042 * (1 + 0.16 * k) * G(th - sg0 * 7, 38) * G(s - 0.74, 0.26 + 0.02 * k);
          return (ola + 0.015 + 0.006 * G(a, 70) + 0.0015 * k) * lerp(1, 0.24 + 0.12 * k, sm(52, 90, a) * sm(0.1, 0.5, s)) * lerp(1, 0.5 + 0.1 * k, sm(112, 170, a) * sm(0.3, 0.8, s));
        },
        osc: (th, s) => lerp(1, 0.8, sm(0.8, 1, s) * sm(70, 30, abs(th)) + 0.75 * sm(0.55, 1, s) * sm(50, 90, abs(th))),
      });
      // The wave: wide locks that start at the forehead, rise and go back. No peak: the tips sink into the cap
      const nQ = d2 ? 15 : 6;
      for (let i = 0; i < nQ; i++) {
        const t = lerp(-56, 56, (i + 0.5) / nQ) + (rng() - 0.5) * 5, he = hE(t), off = sg0 * (6 + rng() * 5);
        T.cinta(T.ruta([[t, he + 0.004, 0.001], [t + off * 0.5, he + 0.05, 0.007 + 0.0018 * k], [t + off, he + 0.14, 0.007 + 0.0016 * k], [t * 0.8 + off * 1.3, min(0.97, he + 0.2), -0.006]], seg), { w: (d2 ? 0.0145 : 0.024) * (0.9 + rng() * 0.25), alto: 0.0045, raiz: 0.75, punta: 0.3, oscR: 0.74, oscP: 1 });
      }
      for (const sg of [1, -1]) {
        // Sides combed back, pulled tight
        const nL = d2 ? 3 : 2;
        for (let i = 0; i < nL; i++) { const k = (i + 0.5) / nL, h0 = lerp(0.60, 0.84, k) + (rng() - 0.5) * 0.03, a0 = 64 + rng() * 14; T.cinta(T.ruta([[sg * a0, h0, 0.0002], [sg * (a0 + 32), h0 + 0.012 + rng() * 0.015, 0.001], [sg * (a0 + 62 + rng() * 14), h0 - 0.05, 0.0002]], seg), { w: (d2 ? 0.019 : 0.021) * (0.8 + rng() * 0.4), alto: 0.0012, baja: 0.002, punta: 0.3, oscR: 0.97, borde: 0.95 }); }
        const nB = d2 ? 8 : 3;
        for (let i = 0; i < nB; i++) { const a = lerp(112, 180, (i + 0.5) / nB) + (rng() - 0.5) * 4, he = hE(a); T.cinta(T.ruta([[sg * (a - 14), 0.985, 0.001], [sg * a, lerp(0.985, he, 0.5), 0.002], [sg * a, he - 0.006 - rng() * 0.022, 0.001]], d2 ? 5 : 2), { w: d2 ? 0.0135 : 0.022, alto: 0.0026, baja: 0.0022, punta: 0.34, oscR: 0.88 }); }
      }
    },
    pinta(Q) { const sg0 = barrido(Q.look); pintaCasco(Q, (th, s) => { const a = abs(th); return [a < 70 ? sg0 * 18 : signo(th) * sm(70, 110, a) * 26 * (1 - s), 1]; }, { masa: 0.42 }); pintaMechon(Q); },
  };

  // ---------------------------------------------------------------- long: middle parting, curtains down to 1.18 m; they fall in front of the shoulder and
  // down the back
  ESTILOS.largo = {
    tapaOrejas: true,
    forma: C => { const hl = C.curva1(HL.largo); return { hl, hlC: a => hl(a) + 0.012 - 0.07 * G(a - 96, 16), raya: true }; },
    malla(T, C) {
      // (grown: the same hair, and below the chin its ends drawn out about 4.5 cm a step, each strand by its own amount
      // within 20 % so the hem is uneven, following the body's curve and no further from it; a touch more volume)
      const { det, est, rng, chin, H, d, sec, V, oscV, R, bridge, zCab } = C, d2 = det > 1, BM = R.mechon, off = 2.5 * barrido(C.look), hE = t => est.hlC(abs(t)), k = crece(C.look), yFin = 1.18;
      const raya = th => abs(nor180(th - off));
      T.casco({
        nT: d2 ? 56 : 28, nS: d2 ? 8 : 3, lump: d2 ? 0.003 : 0.006, borde: th => hE(th),
        grueso: (th, s) => { const a = abs(th); return (0.0125 + 0.0065 * sm(15, 85, a) + 0.0008 * k) * (1 - 0.6 * G(raya(th), 4.5) * sm(1, 0.35, s) * sm(120, 40, a)); },
        osc: (th, s) => lerp(1, 0.86, sm(0.6, 1, s)) * lerp(0.74, 1, sm(0, 6, raya(th)) + sm(110, 150, abs(th))),
      });
      const zPecho = y => { const s = sec(clamp(y, d.yP, chin)); return s[3] + s[1] + 0.012; }, zEspalda = y => { const s = sec(clamp(y, d.yP, chin)); return s[3] - s[2] - 0.016; };
      const yA = chin - 0.06, extra = (th, i) => k * 0.045 * (1 + 0.2 * sin(th * 0.37 + i * 1.7));
      const estira = (pts, ex, lado) => {
        if (!ex) return pts;
        let yE = Infinity; for (const p of pts) yE = min(yE, p[1]);
        const span = max(0.05, yA - yE), guia = lado > 0 ? zPecho : zEspalda;
        return pts.map(p => { if (p[1] >= yA) return p; const y = p[1] - ex * min(1, (yA - p[1]) / span); return [p[0], y, p[2] + guia(y) - guia(p[1])]; });
      };

      // Back wall: rows of strands that fall from the occiput. Two faces: the inner one, dark, covers the gap behind the neck
      const cols = d2 ? 28 : 10, filas = d2 ? 9 : 4, thA = 84, colsP = [], colsI = [];
      for (let j = 0; j <= cols; j++) {
        const th = nor180(lerp(thA, 360 - thA, j / cols)), a = abs(th), h0 = 0.64, n0 = C.dirCraneo(th, h0), p0 = vadd(T.craneo(th, h0), vmul(n0, T.tCap(th, h0) * 0.7));
        const fin = yFin + 0.014 * ruidoP(th, 11.5) + 0.08 * sm(150, 110, a), hilo = T.cae(p0, [n0[0] * 0.25, -1, n0[2] * 0.4], 1.1, { g: 0.32, cl: 0.011, yFin: fin, soloZ: -1, kg: 0.24, guia: p => [p[0] * 0.965, zEspalda(p[1]) - 0.006] }), pts = estira(T.ondula(T.muestra(hilo, filas), 0.004, 1.6, th * 0.09), extra(th, j), -1), col = [];
        pts.forEach((p, r) => { const iv = V(p, BM.x + BM.w * 0.9 * j / cols, BM.y + BM.h * 0.9 * r / filas, T.pesoCuelga(p), 'pelo', 'H'); oscV[iv] = lerp(0.74, 0.86, r / filas); col.push(iv); });
        colsP.push(col);
        const colI = []; pts.forEach((p, r) => { const iv = V(p, BM.x + BM.w * 0.9 * j / cols, BM.y + BM.h * 0.9 * r / filas, T.pesoCuelga(p), 'mono', 'H'); oscV[iv] = 0.62; colI.push(iv); });
        colsI.push(colI);
      }
      for (let j = 0; j < cols; j++) {
        const th = nor180(lerp(thA, 360 - thA, (j + 0.5) / cols)), n = C.dirCraneo(th, 0.6), out = [n[0], 0, n[2]];
        bridge(colsP[j], colsP[j + 1], out);
        bridge(colsI[j], colsI[j + 1], [-out[0], 0, -out[2]]);
      }
      // Locks of the back, from the parting down, over the wall. The tips overshoot: the end is not straight
      const nB = d2 ? 18 : 6, tramos = d2 ? 18 : 4;
      for (let i = 0; i < nB; i++) {
        const k = (i + 0.5) / nB, th = nor180(lerp(118, 242, k) + (rng() - 0.5) * 6), sg = signo(th), a = abs(th);
        const ruta = T.ruta([[off + sg * 5, 0.962, 0], [sg * lerp(52, 120, sm(110, 180, a)), 0.90, 0.002], [th, 0.76, 0.006], [th, 0.60, 0.007]], d2 ? 12 : 4), fin = T.ruta([[th, 0.62, 0.007], [th, 0.60, 0.007]], 1)[1];
        const hilo = T.cae(fin, [0, -1, 0], 1.1, { g: 0.3, cl: 0.018, soloZ: -1, yFin: yFin - 0.015 - rng() * 0.05 + 0.07 * sm(150, 118, a), kg: 0.24, guia: p => [p[0] * 0.965, zEspalda(p[1]) - 0.012] });
        T.cinta(estira(T.ondula(T.muestra(ruta.concat(hilo.slice(1)), tramos + 2), 0.0055, 1.4 + rng(), rng() * 6), extra(th, i), -1), { w: (d2 ? 0.017 : 0.028) * (0.85 + rng() * 0.3), alto: 0.0042, baja: 0.003, punta: 0.3, afina: 0.78, raiz: 0.25, oscR: 0.92, borde: 0.84, peso: T.pesoCuelga });
      }
      // Curtains: in front, they frame the face and fall over the chest; those behind pass by the ear and go behind the
      // shoulder
      const planes = d2
        ? [[0.07, 58, 72, 1, 0.0165], [0.088, 62, 80, 1, 0.018], [0.106, 70, 88, 1, 0.018], [0.12, 78, 94, 1, 0.017], [0.112, 88, 104, -1, 0.018], [0.09, 96, 112, -1, 0.019]]
        : [[0.078, 60, 76, 1, 0.027], [0.108, 74, 92, 1, 0.029], [0.098, 92, 110, -1, 0.03]];
      for (const sg of [1, -1]) for (const [xG, a1, a2, lado, w] of planes) {
        const ruta = T.ruta([[off + sg * 3.5, 0.93 + (a1 - 60) * 0.0012, 0.002], [sg * (a1 * 0.45), 0.875, 0.004], [sg * a1, 0.73, 0.0045], [sg * a2, 0.56, 0.0055], [sg * (a2 + 3), 0.44, 0.0068]], d2 ? 12 : 3), ult = ruta[ruta.length - 1];
        const hilo = T.cae(ult, [0, -1, lado * 0.15], 1.0, { g: 0.26, cl: 0.015, soloZ: lado, yFin: yFin + 0.012 - rng() * 0.05, kg: 0.42, guia: p => [sg * xG, lado > 0 ? zPecho(p[1]) : zEspalda(p[1])] });
        T.cinta(estira(T.ondula(T.muestra(ruta.concat(hilo.slice(1)), d2 ? 22 : 4), 0.005, 1.2 + rng(), rng() * 6), extra(a1 * sg, a2), lado), { w: w * (0.9 + rng() * 0.2), alto: 0.0055, baja: 0.0035, cerrada: true, punta: 0.3, afina: 0.74, raiz: 0.25, oscR: 0.92, borde: 0.84, peso: T.pesoCuelga });
      }
    },
    pinta(Q) {
      const off = 2.5 * barrido(Q.look), { g, R, piel, capa } = Q;
      pintaCasco(Q, (th, s) => { const a = abs(th), sg = signo(th - off); return [sg * lerp(70, 8, sm(0.15, 0.95, s)) * sm(125, 80, a), lerp(0.3, 1, s) + sm(90, 130, a)]; });
      const r = R.casco2, x = r.x + r.w * (off + 180) / 360; g.strokeStyle = LOOK.mix(piel, capa, 0.6); g.lineWidth = 0.5; g.globalAlpha = 0.8; g.beginPath(); g.moveTo(x, r.y + r.h * 0.35); g.lineTo(x, r.y + r.h); g.stroke(); g.globalAlpha = 1;
      pintaMechon(Q);
    },
  };

  // Tied styles: all the hair goes to a point on the occiput
  const recogeHacia = (T, C, thA, hA, nDet1, nDet2) => {
    const { det, est, rng } = C, d2 = det > 1, n = d2 ? nDet2 : nDet1, seg = d2 ? 9 : 3, hE = t => est.hlC(abs(t));
    for (let i = 0; i < n; i++) {
      const t = lerp(-172, 172, (i + 0.5) / n) + (rng() - 0.5) * 5, a = abs(t), sg = signo(t), he = hE(t) + 0.024;
      T.cinta(T.ruta([[t, he, 0.0008], [sg * 178, hA + 0.012 * sm(150, 100, a), 0.0005]], a < 90 ? seg + (d2 ? 3 : 1) : seg), { w: (d2 ? 0.0125 : 0.021) * (0.9 + rng() * 0.2), alto: 0.0022, baja: 0.0024, raiz: 0.2, punta: 0.42, oscR: 0.95, borde: 0.89 });
    }
  };
  const cascoRecogido = (T, C) => {
    const d2 = C.det > 1, hE = t => C.est.hlC(abs(t));
    T.casco({
      nT: d2 ? 56 : 28, nS: d2 ? 8 : 4, lump: d2 ? 0.002 : 0.005, borde: th => hE(th),
      grueso: (th, s) => { const a = abs(th); return (0.0105 + 0.004 * sm(60, 140, a)) * lerp(1, 0.75, sm(70, 100, a) * sm(0.3, 0.8, s)); },
      osc: (th, s) => lerp(1, 0.85, sm(0.65, 1, s)),
    });
  };
  const flujoRecogido = (sA) => (th, s) => { const a = abs(th), sg = signo(th); return a < 95 ? [-th * 0.1, -1] : [sg * (180 - a) * 0.9, (sA - s) * 60]; };
  const atadura = (T, C, c, ax, r) => {   // a cloth or leather tie: a short ring
    const { R, V, oscV, det } = C, nL = det > 1 ? 10 : 6, RM = R.mono, a = vnorm(ax), e1 = vnorm(vcross(a, [0, 1, 0])), e2 = vcross(a, e1); let pr = null;
    for (const [dz, k] of [[-0.006, 0.95], [0, 1.05], [0.006, 0.95]]) {
      const ring = [];
      for (let j = 0; j <= nL; j++) { const f = 2 * PI * j / nL, off = vadd(vmul(e1, cos(f) * r * k), vmul(e2, sin(f) * r * k)), iv = V(vadd(vadd(c, vmul(a, dz)), off), RM.x + 2 + (RM.w - 4) * j / nL, RM.y + RM.h - 6, { head: 1 }, 'mono', 'H', vnorm(off)); oscV[iv] = 0.9; ring.push(iv); }
      if (pr) T.puente(pr, ring); pr = ring;
    }
  };
  const pintaAtadura = (Q) => { const { g, R } = Q, r = R.mono; g.fillStyle = LOOK.sobrio('#6d5c4c'); g.fillRect(r.x, r.y + r.h - 12, r.w, 12); };

  // Loose strands round the face: a tied style that has grown (crece k) lets what does not reach the tie fall by the
  // temples and over a corner of the forehead. 2, 4 and 5 thin strands (2.5 mm wide at the root, 1 mm at the tip), two
  // segments each (8 triangles): the root 3-4 mm inside the cap's edge, on it, then down by the face 3 mm off the skin
  // with a slight wave. capT: the thickness of a cap the Taller does not know (the trenza's, in persona.js)
  const sueltos = (T, C, k, capT = null) => {
    if (!k) return;
    const { est, rng } = C, sg0 = barrido(C.look), hE = t => est.hlC(abs(t)), sitios = [[-48, 48], [-44, 44, -68, 68], [-44, 44, -68, 68, sg0 * 16]][k - 1];
    for (const t of sitios) {
      const sg = signo(t), a = abs(t), he = hE(t), sien = a > 55, cae = (sien ? 0.075 : 0.045) + 0.022 * k + 0.012 * rng(), sale = sien ? 1.5 : 3 + 3 * rng(), ola = (rng() - 0.5) * 3;
      const h0 = he + 0.016, c0 = capT ? capT(t - sg * 1.5, h0) * 0.85 : 0;
      T.cinta(T.ruta([[t - sg * 1.5, h0, c0 + 0.0008], [t + sg * sale * 0.45 + ola, he - cae * 0.42, sien ? 0.0016 : 0.003], [t + sg * sale, he - cae, sien ? 0.0014 : 0.0026]], 2),
        { w: 0.0015 * (0.9 + rng() * 0.2), alto: 0.0006, baja: 0.0005, raiz: 1, punta: 0.45, afina: 0.35, oscR: 1, oscP: 1.08, borde: 0.95 });
    }
  };

  // ---------------------------------------------------------------- ponytail: a 28 cm tail from the occiput
  ESTILOS.coleta = {
    cola: true,
    forma: C => { const hl = C.curva1(HL.recogido); return { hl, hlC: a => hl(a) + 0.012, raya: false }; },
    malla(T, C) {
      const { det, rng, H, chin } = C, d2 = det > 1, hTie = 0.47;
      cascoRecogido(T, C);
      recogeHacia(T, C, 180, hTie, 8, 26);
      sueltos(T, C, crece(C.look));
      // The tail: several hanks that come out of the tie, open a little and end at different lengths
      const c0 = vadd(T.craneo(180, hTie), [0, 0, -T.tCap(180, hTie) - 0.012]), nG = d2 ? 7 : 3, sgL = barrido(C.look), yn = chin + 0.1 * H;
      const peso = (p, k) => { const wN = sm(0.06, 0.3, k), w2 = sm(0.3, 0.65, k); return { neck: (1 - wN) * 0.3, head: (1 - wN) * 0.7, torso: wN * (1 - w2), braid: wN * w2 }; };
      const eje = T.cae(c0, [sgL * 0.06, -0.75, -0.6], 0.34, { g: 0.22, cl: 0.024 }), L0 = 0.28;
      for (let i = 0; i < nG; i++) {
        const f = 2 * PI * i / nG + rng() * 0.5, L = L0 * (i === 0 ? 1.0 : 0.8 + rng() * 0.2), pasos = d2 ? 11 : 4, abre = 0.0125 + rng() * 0.004, pts = T.muestra(eje, 40).filter((_, j) => j / 40 * 0.34 <= L);
        const lista = T.muestra(pts, pasos).map((p, j) => { const k = j / pasos, sal = abre * sm(0, 0.2, k) * lerp(1, 0.75, sm(0.6, 1, k)); return [p[0] + cos(f + k * 1.2) * sal * 1.05, p[1], p[2] + sin(f + k * 1.2) * sal]; });
        const r0 = (d2 ? 0.0125 : 0.0165) * (0.9 + rng() * 0.2);
        T.tubo(lista, k => r0 * lerp(0.62, 1, sm(0, 0.16, k)) * lerp(1, 0.2, pow(k, 3.4)), { n: d2 ? 7 : 5, peso, oscR: 0.74, oscP: 1.0, achata: 0.82 });
      }
      atadura(T, C, vadd(c0, [0, -0.002, -0.004]), [0, 0.15, -1], 0.0165);
      void yn;
    },
    pinta(Q) { pintaCasco(Q, flujoRecogido(0.72), { masa: 0.3, brillo: 0.16 }); pintaMechon(Q); pintaAtadura(Q); },
  };

  // ---------------------------------------------------------------- bun: at the back, not on the crown. A spiral of hair, not a smooth
  // ball
  ESTILOS.mono = {
    forma: C => { const hl = C.curva1(HL.recogido); return { hl, hlC: a => hl(a) + 0.012, raya: false }; },
    malla(T, C) {
      const { det, rng, m } = C, d2 = det > 1, hTie = 0.53;
      cascoRecogido(T, C);
      recogeHacia(T, C, 180, hTie, 8, 26);
      sueltos(T, C, crece(C.look));
      const k0 = m ? 1.06 : 1, c0 = vadd(T.craneo(180, hTie), [0, 0, -T.tCap(180, hTie) - 0.004]), a = vnorm([0, 0.16, -1]), e1 = [1, 0, 0], e2 = vcross(a, e1);
      // The spiral starts outside and ends at the centre, at the top of the bun
      const vueltas = d2 ? 2.7 : 1.45, n = d2 ? 58 : 12, pts = [];
      for (let i = 0; i <= n; i++) { const k = i / n, f = k * vueltas * 2 * PI + 0.7, rr = lerp(0.034, 0.004, pow(k, 0.85)) * k0, ax = lerp(0.008, 0.039, sm(0, 0.85, k)) * k0 - 0.008 * sm(0.8, 1, k), wob = 1 + 0.06 * sin(f * 2.3 + 1); pts.push(vadd(vadd(c0, vmul(a, ax)), vadd(vmul(e1, cos(f) * rr * wob), vmul(e2, sin(f) * rr * wob * 0.94)))); }
      const r0 = (d2 ? 0.0145 : 0.0185) * k0;
      T.tubo(pts, k => r0 * lerp(1, 0.62, k) * lerp(0.7, 1, sm(0, 0.1, k)), { n: d2 ? 7 : 5, oscR: 0.8, oscP: 1, tapa: true, u0: 0.1, vetas: d2 });
    },
    pinta(Q) { pintaCasco(Q, flujoRecogido(0.66), { masa: 0.3, brillo: 0.16 }); pintaMechon(Q); },
  };

  // ---------------------------------------------------------------- curly: a mass of lobes with dark valleys and S-shaped hanks on top; it covers the
  // ears
  ESTILOS.rizado = {
    tapaOrejas: true,
    forma: C => { const hl = C.curva1(HL.rizado); return { hl, hlC: a => hl(a) + 0.008, raya: false }; },
    malla(T, C) {
      // (grown: the edge lower, all round and most at the nape, bigger lobes and a thicker mass, longer ringlets)
      // (at most 8-10 % more a step, and the front not lowered: the curls at the forehead stay up, off the eyes)
      const { det, est, rng } = C, d2 = det > 1, kc = crece(C.look), hE = t => est.hlC(abs(t)) - kc * (0.004 * sm(30, 70, abs(t)) + 0.02 * sm(70, 150, abs(t))), lobos = [], nL = d2 ? 170 : 30, rL = (d2 ? 0.0175 : 0.037) * (1 + 0.04 * kc);
      const borde = th => { const b = hE(th) - 0.05 * (0.5 + 0.5 * sin(th * PI / 180 * (d2 ? 11 : 7) + 1.3)) - 0.02 * ruidoP(th, 5.5); return kc ? max(0.12, b) : b; };
      // Lobes: how much they overlap decides whether there is a valley or not. About 66 of 2.5 cm cover the cap almost
      // without overlapping
      for (let i = 0; i < nL; i++) {
        const k = (i + 0.5) / nL, th = nor180(i * 137.508 + (rng() - 0.5) * 14), s = pow(k, 0.5) * 1.02, h = lerp(0.985, borde(th) - 0.01, pow(min(s, 1), 1.6));
        lobos.push({ q: T.craneo(th, h), r: rL * (0.84 + rng() * 0.32) });
      }
      const campo = q => { let F = 0; for (const l of lobos) { const dd = hypot(q[0] - l.q[0], q[1] - l.q[1], q[2] - l.q[2]) / l.r; if (dd < 1) F = max(F, Math.sqrt(1 - dd * dd)); } return F; };
      T.casco({
        nT: d2 ? 132 : 36, nS: d2 ? 34 : 8, caida: 7, borde, base: 1,
        grueso: (th, s, h) => { const a = abs(th), b = 0.0165 + 0.006 * sm(50, 100, a) + 0.0016 * kc; return b + (d2 ? 0.026 : 0.025) * (1 + 0.05 * kc) * campo(T.craneo(th, h)); },
        osc: (th, s, h) => lerp(LOOK.hsv(LOOK.sobrio(C.look.hair || '#3a2a20'))[2] > 0.5 ? 0.52 : 0.66, 1.03, pow(campo(T.craneo(th, h)), 0.7)) * lerp(1, 0.9, sm(0.85, 1, s)),
      });
      // S-shaped hanks from the crown to the edge. Those at the edge overshoot and break the line
      const nS = d2 ? 0 : 13;
      for (let i = 0; i < nS; i++) {
        const k = (i + 0.5) / nS, th0 = nor180(i * 137.508 + 40 + (rng() - 0.5) * 16), ed = borde(th0), u0 = pow(k, 0.55), h0 = d2 ? lerp(0.86, ed + 0.07, u0) : lerp(0.985, ed + 0.09, u0), largo = ((d2 ? 0.1 : 0.26) + rng() * (d2 ? 0.06 : 0.12)) * (1 + 0.08 * kc * sm(50, 110, abs(th0))), sgS = rng() < 0.5 ? -1 : 1, am = (d2 ? 6 : 10) + rng() * 4, ctrl = [], nC = 6;
        for (let j = 0; j <= nC; j++) { const q = j / nC; ctrl.push([nor180(th0 + sgS * am * sin(q * 2 * PI * 1.25) * sm(0, 0.25, q)), max(ed - 0.07, h0 - largo * q), (d2 ? 0.0035 : 0.002) + (d2 ? 0.0035 : 0.005) * sin(q * PI)]); }
        if (d2) { const r0 = 0.0105 * (0.85 + rng() * 0.3); T.tubo(T.ruta(ctrl, 6), q => r0 * lerp(0.55, 1, sm(0, 0.25, q)) * lerp(1, 0.5, sm(0.6, 1, q)), { n: 6, oscR: 0.86, oscP: 1.04, achata: 0.78 }); }
        else T.cinta(T.ruta(ctrl, 3), { w: 0.017 * (0.85 + rng() * 0.3), alto: 0.0058, baja: 0.004, punta: 0.45, raiz: 0.6, afina: 0.6, oscR: 0.8, oscP: 1.06, borde: 0.66 });
      }
    },
    pinta(Q) {
      const { g, R, capa, claro, oscu, rn, res, suave, relleno } = Q, r = R.casco2;
      oscureceNacimiento(Q);
      relleno(r, capa, 2);
      const arcos = (k2, q, n, ra, rb, wa, wb, fn) => { k2.lineCap = 'round'; for (let i = 0; i < n; i++) { const cx = q.x + rn() * q.w, cy = q.y + rn() * q.h, rr = ra + rn() * (rb - ra), a0 = rn() * 6.28, sp = 2.2 + rn() * 3.2; fn(k2); k2.lineWidth = wa + rn() * (wb - wa); k2.beginPath(); k2.arc(cx, cy, rr, a0, a0 + sp); k2.stroke(); } k2.globalAlpha = 1; };
      suave(r, 3, 'multiply', 0.4, k2 => arcos(k2, r, 110, 2.2, 4.6, 1.4, 2.6, k => { k.strokeStyle = oscu; k.globalAlpha = 0.5 + rn() * 0.5; }));
      g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip();
      arcos(g, r, res > 512 ? 1400 : 620, 1.1, 3.2, 0.22, 0.5, k => { const cl = rn() < 0.46; k.strokeStyle = cl ? claro : oscu; k.globalAlpha = 0.22 * (0.4 + rn() * 0.6); });
      g.restore();
      pintaMechon(Q);
      const m = R.mechon; g.save(); g.beginPath(); g.rect(m.x, m.y, m.w, m.h); g.clip();
      arcos(g, m, res > 512 ? 700 : 360, 1, 2.8, 0.3, 0.7, k => { const cl = rn() < 0.46; k.strokeStyle = cl ? claro : oscu; k.globalAlpha = 0.32 * (0.4 + rn() * 0.6); });
      g.restore();
    },
  };

  // ---------------------------------------------------------------- pinchos: dos versiones
  ESTILOS.pinchos = {
    defecto: 'puntas',
    forma: C => { const hl = C.curva1(HL.corto), hc = C.curva1(HL.cortoC); return { hl, hlC: hc, raya: false }; },
    malla(T, C, v) {
      // (grown: only volume, thicker spikes and a deeper cap under them, barely higher; the nape as the short cut's)
      const { det, est, rng, H, chin, PH } = C, d2 = det > 1, kc = crece(C.look), hE = t => max(0.14, est.hlC(abs(t)) - caeBorde(abs(t), kc)), cepillo = v === 'cepillo', sg0 = barrido(C.look);
      const borde = th => hE(th) - 0.012 * ruidoP(th, 9.1) * sm(50, 110, abs(th));
      if (!cepillo) {
        T.casco({
          nT: d2 ? 56 : 28, nS: d2 ? 8 : 3, lump: d2 ? 0.003 : 0.004, borde, base: 0.74,
          grueso: (th, s) => { const a = abs(th); return (0.015 + 0.0025 * kc * sm(0.9, 0.5, s)) * lerp(1, 0.42, sm(50, 92, a) * sm(0.15, 0.6, s)) * lerp(1, 0.6, sm(115, 170, a) * sm(0.3, 0.8, s)); },
          osc: (th, s) => lerp(1, 0.86, sm(0.5, 1, s)),
        });
        // On top, locks thick at the root that rise like flames, 6-7 cm at the top and 3-4 at the edge. None in the
        // centre: there is no single peak. (All of them point up, at least 45° over the horizon, none under the crown:
        // behind, where the skull turns down, they would stick out flat like horns)
        const nP = d2 ? 56 : 18;
        for (let i = 0; i < nP; i++) {
          const k = (i + 0.9) / (nP + 0.9), th = nor180(i * 137.508 + (rng() - 0.5) * 22), a = abs(th), h = max(lerp(0.985, lerp(0.89, 0.87, sm(40, 110, a)), pow(k, 0.85)), borde(th) + 0.03), nrm = C.dirCraneo(th, h);
          const b = vadd(T.craneo(th, h), vmul(nrm, T.tCap(th, h) * 0.3)), L = lerp(0.074, 0.044, k) * lerp(1.05, 0.82, sm(50, 140, a)) * (0.8 + rng() * 0.28) * (1 + 0.05 * kc);
          let ax = vnorm(vadd(vmul(nrm, 0.8), [(rng() - 0.5) * 0.34 + sg0 * 0.06, 0.55 + (rng() - 0.5) * 0.12, (rng() - 0.5) * 0.22]));
          if (ax[1] < 0.71) { const r = hypot(ax[0], ax[2]) || 1, f = 0.704 / r; ax = [ax[0] * f, 0.71, ax[2] * f]; }
          const cae2 = vnorm(vadd(ax, [sg0 * 0.12, -0.35, -0.12])), N = d2 ? 6 : 2, pts = []; for (let j = 0; j <= N; j++) { const q = j / N; pts.push(vadd(b, vadd(vmul(ax, L * q), vmul(cae2, L * (d2 ? 0.24 : 0.18) * q * q)))); }
          const r0 = (d2 ? 0.0112 : 0.021) * (0.85 + rng() * 0.3) * (1 + 0.12 * kc);
          T.tubo(pts, q => r0 * pow(1 - q, d2 ? 0.8 : 0.55) * lerp(1, 1.1, G(q - 0.25, 0.15)) + 0.0006, { n: d2 ? 5 : 4, oscR: 0.84, oscP: 1.06, achata: d2 ? 0.5 : 0.75 });
        }
        // Sides and nape: flat, downward and back (sunk at the edges and at the tip: none is a sheet in the air)
        const nF = d2 ? 44 : 9;
        for (let i = 0; i < nF; i++) {
          const k = (i + 0.5) / nF, th = nor180(i * 137.508 + 70 + (rng() - 0.5) * 14), ed = borde(th), s = 0.5 + 0.36 * pow(k, 0.7), h = lerp(0.992, ed + 0.02, pow(s, 1.6)), a = abs(th), sg = signo(th), dth = a < 130 ? sg * 10 : sg * 2, largo = lerp(0.14, 0.08, s);
          if (a < 52) continue;   // the forehead stays clear
          T.cinta(T.ruta([[th - dth * 0.4, h + largo * 0.5, -0.002], [th + dth * 0.3, h, a < 105 ? 0 : 0.0015], [th + dth, max(ed + 0.004, h - largo * 0.5), -0.003]], d2 ? 4 : 2), { w: (d2 ? 0.0135 : 0.02) * (0.8 + rng() * 0.4) * (1 + 0.06 * kc), alto: 0.0032, baja: d2 ? 0.005 : 0.011, punta: 0.16, raiz: 0.75, oscR: 0.86, oscP: 1.02 });
        }
      } else {
        // Blunt brush cut: a cap that almost reaches a plane, 3-4 cm on top and 1 cm on the sides and nape. On top, small tufts that break the
        // edge
        const yTop = chin + H + 0.024 + 0.012 * kc, rugo = q => LOOK.noise2(q[0] * 95 + q[1] * 31 + 40, q[2] * 95 - q[1] * 27 + 40, 256, 256);
        T.casco({
          nT: d2 ? 128 : 28, nS: d2 ? 26 : 5, lump: d2 ? 0.003 : 0.004, caida: 8, borde, base: 0.92,
          grueso: (th, s, h) => { const a = abs(th), q = T.craneo(th, h), nr = C.dirCraneo(th, h), arriba = clamp((yTop - q[1]) / max(0.5, nr[1]), 0.012, 0.034) * sm(0.45, 0.86, nr[1]) * lerp(1, 0.86, sm(100, 170, a)), lado = lerp(0.011, 0.0065, sm(0.55, 0.95, s)) * lerp(1, 0.8, sm(50, 95, a) * sm(120, 95, a)); return max(arriba, lado) + (rugo(q) - 0.5) * (d2 ? 0.0055 : 0.004) * sm(0.8, 0.45, s); },
          osc: (th, s, h) => lerp(1, 0.88, sm(0.5, 1, s)) * (d2 ? lerp(0.86, 1.04, rugo(T.craneo(th, h))) : 1),
        });
        const n = d2 ? 0 : 16;
        for (let i = 0; i < n; i++) {
          const k = (i + 0.7) / (n + 0.7), s = (d2 ? 0.03 + 0.57 * pow(k, 0.56) : 0.05 + 0.5 * pow(k, 0.56)), th = nor180(i * 137.508 + (rng() - 0.5) * 16), ed = borde(th), h = lerp(0.992, ed + 0.015, pow(s, 1.6)), nrm = C.dirCraneo(th, h);
          const b = vadd(T.craneo(th, h), vmul(nrm, T.tCap(th, h) - 0.003));
          const ax = vnorm(vadd(nrm, [(rng() - 0.5) * 0.2, 0.4 * (1 - s) + (rng() - 0.5) * 0.1, (rng() - 0.5) * 0.2])), L = (d2 ? 0.006 : 0.014) * (0.6 + rng() * 0.8), pts = [b, vadd(b, vmul(ax, L))];
          const r0 = (d2 ? 0.0085 : 0.0135) * (0.85 + rng() * 0.3);
          T.tubo(pts, q => r0 * lerp(1, 0.62, q), { n: 4, oscR: 0.96, oscP: 1.02, achata: 0.8, tapa: true });
        }
        void PH;
      }
    },
    pinta(Q) { pintaCasco(Q, (th, s) => [(abs(th) > 90 ? 0 : -th * 0.05), 1], { masa: 0.25, brillo: 0.12 }); pintaMechon(Q); },
  };

  // ---------------------------------------------------------------- crest: two versions. Painted sides: clipped hair, not bald
  ESTILOS.cresta = {
    defecto: 'alta',
    forma: () => ({ hl: () => 1.2, hlC: () => 1.2, raya: false }),
    malla(T, C, v) {
      // (grown: a little taller and broader at the top and the front, falling a little to the sides, but not further down
      // the nape; the shaved sides fill in, in the paint)
      const { det, rng, V, oscV, R, dirCraneo, m } = C, d2 = det > 1, BM = R.mechon, baja = v === 'baja', N = d2 ? 72 : 19, nTuf = d2 ? 21 : 9, seccion = d2 ? 3 : 2, kC = crece(C.look);
      T.grueso = null;
      // Axis: from the forehead to the nape over the crown
      const mundo = [[0, 0.81], [0, 0.90], [0, 0.965], [180, 0.985], [180, 0.90], [180, 0.74], [180, 0.56], [180, 0.40], [180, 0.30]].map(c => T.craneo(c[0], c[1]));
      const eje = T.muestra(T.spline(mundo, 90).map(p => { const q = T.aCraneo(p); return T.craneo(q[0], q[1]); }), N);
      const anillos = [], uBase = 0.05, tufos = [];
      { let u = -0.02; while (u < 1.02) { const w = (d2 ? 0.028 : 0.05) + rng() * (d2 ? 0.05 : 0.07); tufos.push({ u: u + w * 0.6, w, h: 0.55 + rng() * 0.45 }); u += w * (0.75 + rng() * 0.5); } }
      eje.forEach((c, i) => {
        const u = i / N, q = T.aCraneo(c), dir = dirCraneo(q[0], q[1]), flow = vnorm(vsub(eje[min(i + 1, N)], eje[max(i - 1, 0)])), lado = vnorm(vcross(flow, dir)), up = vnorm(vcross(lado, flow));
        // Height: 8-11 cm the tall one, with locks; 4 cm and a blunt edge the low one
        const env = (baja ? lerp(0.042, 0.03, sm(0.75, 1, u)) * sm(0, 0.09, u) * lerp(1, 0.85, sm(0.85, 1, u)) + 0.006 : lerp(0.086, 0.046, sm(0.42, 1, u)) * sm(0, 0.12, u) + 0.012) * (1 + 0.13 * kC * sm(0.7, 0.3, u));
        let pk = 0; for (const t of tufos) { const dq = abs(u - t.u) / t.w; if (dq < 1) pk = max(pk, t.h * pow(1 - dq, 0.6)); }
        const ft = pk, pico = baja ? 0.96 + 0.05 * sin(u * 61) : lerp(0.62, 1.04, pk), alto = env * pico;
        const bw = (baja ? 0.021 : 0.019) * (m ? 1 : 0.92) * sm(0, 0.05, u + 0.012) * sm(1, 0.95, u - 0.012) * (1 + 0.14 * kC) + 0.002;
        const lean = baja ? 0.05 : 0.34 * sm(0.05, 0.7, u) - 0.02;
        const secc = [];   // from one side of the base, over the top, to the other side
        const perfil = d2 ? [[-1, -0.04], [-0.86, 0.34], [-0.52, 0.72], [0, 1], [0.52, 0.72], [0.86, 0.34], [1, -0.04]] : [[-1, -0.04], [-0.72, 0.5], [0, 1], [0.72, 0.5], [1, -0.04]];
        perfil.forEach(([x, y], j) => {
          const w2 = bw * x * lerp(1, 0.72, y), p = vadd(vadd(c, vmul(lado, w2)), vadd(vmul(up, alto * y), vmul(flow, lean * alto * y * y))), iv = V(p, BM.x + BM.w * ((uBase + u * 0.8 + j * 0.008) % 1), BM.y + BM.h * (0.98 - 0.7 * max(0, y)), { head: 1 }, 'mech', 'H');
          oscV[iv] = lerp(0.8, 1.05, max(0, y)) * (1 - 0.08 * abs(x)) * (baja ? 1 : lerp(0.9, 1.04, ft));
          secc.push(iv);
        });
        anillos.push(secc);
      });
      for (let i = 0; i < N; i++) {
        const q = T.aCraneo(eje[i]), dir = dirCraneo(q[0], q[1]);
        const a = anillos[i], b = anillos[i + 1], flow = vsub(eje[i + 1], eje[i]), lado = vnorm(vcross(flow, dir));
        // Each side of the section faces its side
        for (let j = 0; j < a.length - 1; j++) { const sg = j < (a.length - 1) / 2 ? -1 : 1, s1 = [a[j], a[j + 1]], s2 = [b[j], b[j + 1]]; C.bridge(s1, s2, vmul(lado, sg)); }
      }
      void seccion; void rng;
    },
    pinta(Q) {
      const { g, R, capa, claro, oscu, piel, rn, res, CX, CY, suave } = Q, hl = (() => { const t = HL.corto; return a => { let i = 0; while (i < t.length - 2 && t[i + 1][0] < a) i++; return lerp(t[i][1], t[i + 1][1], clamp((a - t[i][0]) / (t[i + 1][0] - t[i][0]))); }; })();
      // Clipped sides: a shadow of the hair's colour, with a soft edge and little dots. It reads as shaved hair, not as
      // baldness
      const zona = (k2, dh) => { k2.beginPath(); k2.moveTo(CX(-180), CY(hl(180) + dh)); for (let t = -180; t <= 180; t += 3) k2.lineTo(CX(t), CY(hl(abs(t)) + dh)); k2.lineTo(CX(180), CY(1.01)); k2.lineTo(CX(-180), CY(1.01)); k2.closePath(); k2.fill(); };
      const vC = LOOK.hsv(capa)[2], vP = LOOK.hsv(piel)[2], claroSobre = vC > vP + 0.08, tono = LOOK.mix(LOOK.mix(capa, oscu, claroSobre ? 0.4 : 0.25), piel, claroSobre ? 0.62 : 0.3);
      const kc = crece(Q.look), kS = 1 + 0.45 * kc;   // (grown, the sides fill in: denser, darker, more cut ends)
      suave(R.cara, 7, 'source-over', min(0.9, 0.2 * kS), k2 => { k2.fillStyle = tono; zona(k2, -0.025); });
      suave(R.cara, 5, 'source-over', min(0.9, 0.38 * kS), k2 => { k2.fillStyle = tono; zona(k2, -0.004); });
      suave(R.cara, 4, 'source-over', min(0.92, (claroSobre ? 0.42 : 0.6) * kS), k2 => { k2.fillStyle = tono; zona(k2, 0.02); });
      g.save(); g.beginPath(); g.rect(R.cara.x, R.cara.y, R.cara.w, R.cara.h); g.clip();
      const nD = (res > 512 ? 18000 : 5000) * (1 + 0.6 * kc), tam = res > 512 ? 0.3 : 0.5;
      for (let i = 0; i < nD; i++) { const t = -180 + rn() * 360, h = lerp(hl(abs(t)) - 0.02 * rn(), 1, rn()); g.fillStyle = rn() < 0.6 ? capa : oscu; g.globalAlpha = (0.14 + rn() * 0.28) * (claroSobre ? 0.7 : 1) * (1 + 0.15 * kc); g.fillRect(CX(t), CY(h), tam, tam); }
      g.restore(); g.globalAlpha = 1;
      if (kc) costuraNuca(Q);
      pintaMechon(Q);
      void claro;
    },
  };

  // ---------------------------------------------------------------- calvo: no cap at all; what is left on the sides and the
  // back (from the temples round the nape) painted short, like the cresta's sides. It never grows
  const HLc = HL.corto, hlCorto = a => { let i = 0; while (i < HLc.length - 2 && HLc[i + 1][0] < a) i++; return lerp(HLc[i][1], HLc[i + 1][1], clamp((a - HLc[i][0]) / (HLc[i + 1][0] - HLc[i][0]))); };
  // The back of the face block is a seam (th -180 and 180 meet at the nape): after painting hair there, the texels just
  // outside each edge copy the edge's own column, so the texture's filtering reads the same colour on both sides
  const costuraNuca = Q => {
    const { g, R, s } = Q, r = R.cara, c = g.canvas, X0 = Math.round(r.x * s), Y0 = Math.round(r.y * s), W0 = Math.round(r.w * s), H0 = Math.round(r.h * s), mg = Math.ceil(2 * s);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(c, X0 + 1, Y0, 1, H0, X0 - mg, Y0, mg + 1, H0);
    g.drawImage(c, X0 + W0 - 2, Y0, 1, H0, X0 + W0 - 1, Y0, mg + 1, H0);
    g.restore();
  };
  // Short hair painted on the skin between the hairline (lo) and hi (both by |th|): a soft tone of hair and skin, then the
  // dots of the cut ends, and above hi a few more that thin out over about 1.5 cm (no ribbon edge). k: how dense (1 shaved
  // to the skin, more as it fills in)
  const pintaCorto = (Q, lo, hi, k = 1) => {
    const { g, R, capa, oscu, piel, rn, res, CX, CY, suave } = Q;
    const bajo = (a, dh) => lo(a) + dh, sobre = (a, dh) => max(bajo(a, dh), hi(a) + dh * 0.4);   // (no width where hi is under lo)
    // (past both ends of the block by 3 texels: the back of the head is where they meet)
    const X = t => (t <= -180 ? R.cara.x - 3 : t >= 180 ? R.cara.x + R.cara.w + 3 : CX(t));
    const zona = (k2, dh) => { k2.beginPath(); for (let t = -180; t <= 180; t += 3) k2.lineTo(X(t), CY(sobre(abs(t), dh))); for (let t = 180; t >= -180; t -= 3) k2.lineTo(X(t), CY(bajo(abs(t), dh))); k2.closePath(); k2.fill(); };
    const vC = LOOK.hsv(capa)[2], vP = LOOK.hsv(piel)[2], claroSobre = vC > vP + 0.08, tono = LOOK.mix(LOOK.mix(capa, oscu, claroSobre ? 0.4 : 0.25), piel, claroSobre ? 0.62 : 0.3);
    suave(R.cara, 7, 'source-over', 0.2 * k, k2 => { k2.fillStyle = tono; zona(k2, -0.02); });
    suave(R.cara, 5, 'source-over', min(0.9, 0.36 * k), k2 => { k2.fillStyle = tono; zona(k2, -0.004); });
    suave(R.cara, 4, 'source-over', min(0.92, (claroSobre ? 0.4 : 0.56) * k), k2 => { k2.fillStyle = tono; zona(k2, 0.018); });
    g.save(); g.beginPath(); g.rect(R.cara.x, R.cara.y, R.cara.w, R.cara.h); g.clip();
    const nD = (res > 512 ? 16000 : 4600) * min(1.6, k), tam = res > 512 ? 0.3 : 0.5;
    for (let i = 0; i < nD; i++) {
      const t = -180 + rn() * 360, a = abs(t), h1 = hi(a); if (h1 <= lo(a)) continue;
      // (a fifth of them above hi, fewer the higher: the edge of what is left frays out)
      const l0 = lo(a) - 0.015 * rn(), arriba = rn() < 0.3, h = arriba ? h1 + 0.055 * pow(rn(), 1.6) : lerp(l0, h1, rn());
      g.fillStyle = rn() < 0.6 ? capa : oscu; g.globalAlpha = (0.14 + rn() * 0.28) * (claroSobre ? 0.7 : 1) * min(1.3, k) * (arriba ? 0.8 : 1); g.fillRect(CX(t), CY(h), tam, tam);
    }
    g.restore(); g.globalAlpha = 1;
    costuraNuca(Q);
  };
  ESTILOS.calvo = {
    forma: () => ({ hl: () => 1.2, hlC: () => 1.2, raya: false }),
    malla(T) { T.grueso = null; },
    pinta(Q) {
      // (a horseshoe: nothing at the temples, it starts over the ear and widens behind it to the nape, its top edge wavy)
      const ola = a => 0.007 * sin(a * 0.11 + 1.7) + 0.004 * sin(a * 0.27 + 0.4);
      const alto = a => (lerp(0.6, 0.66, sm(110, 150, a)) + 0.025 * sm(130, 180, a) + ola(a)) * (Q.look.edad === 'mayor' ? 0.97 : 1);
      const base = a => hlCorto(a) - 0.004 - 0.02 * sm(96, 118, a) * sm(150, 120, a);
      pintaCorto(Q, base, a => (a < 88 ? 0 : lerp(base(a), max(hlCorto(a), alto(a)), sm(88, 108, a))), 0.9);
    },
  };
  // ---------------------------------------------------------------- rapado: shaved to the skin and filling in (painted),
  // at step 2 a thin cap (5 mm) that follows the skull with the cut ends painted thick on it, and at step 3 the short cut
  const comoCorto = C => ({ ...C, look: { ...C.look, crece: 0 } });
  ESTILOS.rapado = {
    forma: C => { const k = crece(C.look); return k >= 2 ? ESTILOS.corto.forma(comoCorto(C)) : { hl: () => 1.2, hlC: C.curva1(HL.cortoC), raya: false }; },
    malla(T, C) {
      const k = crece(C.look);
      if (k >= 3) return ESTILOS.corto.malla(T, comoCorto(C));
      if (k === 2) {
        const d2 = C.det > 1, hE = t => C.est.hlC(abs(t));
        T.casco({
          nT: d2 ? 56 : 32, nS: d2 ? 8 : 6, lump: 0.0012, caida: 5, base: 0.92, borde: th => hE(th) + 0.006 - 0.006 * ruidoP(th, 5.3) * sm(50, 110, abs(th)),
          grueso: (th, s) => lerp(0.0062, 0.0042, sm(0.5, 1, s)) * lerp(1, 0.8, sm(60, 100, abs(th)) * sm(130, 100, abs(th))),
          osc: (th, s) => lerp(1, 0.9, sm(0.6, 1, s)),
        });
        return;
      }
      T.grueso = null;
    },
    pinta(Q) {
      const k = crece(Q.look), Q0 = { ...Q, look: { ...Q.look, crece: 0 } };
      if (k >= 3) return ESTILOS.corto.pinta(Q0);
      if (k === 2) {
        // (the cap's own block: the hair's colour with the cut ends dense on it, no long strokes; on the face, the hairline
        // under it filled in as at step 1, so the cap's edge has hair round it and not skin)
        const { g, R, capa, claro, oscu, rn, res, relleno } = Q, r = R.casco2;
        pintaCorto(Q, a => hlCorto(a) - 0.012, () => 1.02, 2.4);
        relleno(r, LOOK.mix(capa, oscu, 0.15), 2);
        g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); g.lineCap = 'round';
        const n = res > 512 ? 9000 : 4000;
        for (let i = 0; i < n; i++) { const x = r.x + rn() * r.w, y = r.y + rn() * r.h, l = 0.6 + rn() * 1.2, cl = rn() < 0.4; g.strokeStyle = cl ? claro : oscu; g.globalAlpha = (cl ? 0.22 : 0.3) * (0.5 + rn() * 0.5); g.lineWidth = 0.3 + rn() * 0.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rn() - 0.5) * 0.8, y + l); g.stroke(); }
        g.restore(); g.globalAlpha = 1;
        const gg = g.createLinearGradient(0, r.y, 0, r.y + r.h); gg.addColorStop(0, 'rgba(255,240,215,0.06)'); gg.addColorStop(1, 'rgba(0,0,0,0.12)'); g.fillStyle = gg; g.fillRect(r.x, r.y, r.w, r.h);
        return;
      }
      pintaCorto(Q, a => hlCorto(a) - 0.006 * k, () => 1.02, 1.25 + 0.55 * k);
    },
  };

  const PRESUPUESTO = { corto: 420, tupe: 460, largo: 700, mono: 460, coleta: 520, rizado: 760, pinchos: 520, cresta: 240, calvo: 0, rapado: 520 };
  function peinado(look) {
    const e = ESTILOS[look.hairStyle]; if (!e) return null;
    const v = look.hairVersion || e.defecto;
    return {
      cola: !!e.cola, tapaOrejas: !!e.tapaOrejas,
      forma: C => e.forma(C, v),
      malla: C => e.malla(Taller(C), C, v),
      pinta: Q => e.pinta(Q, v),
    };
  }
  // (for the trenza, which persona.js builds itself: its loose strands when grown, and the strand paint they use)
  const sueltosTrenza = C => sueltos(Taller(C), C, crece(C.look), C.capT);
  return { peinado, ESTILOS: Object.keys(ESTILOS), PRESUPUESTO, sueltosTrenza, pintaMechon };
};
