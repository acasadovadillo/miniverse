"""gear.py: the second lot of what lies on the ground: made things, clothes, costumes, armour, rugs and caught insects. Built and
baked with drops.py's tools into its own pair of files, asked for only when one of them is dropped (src/three/drops3d.js).

  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 \\
      --python tools/blender/gear.py -- OUTDIR [--only id,id]

It writes OUTDIR/gear.bin and OUTDIR/gear.webp. What takes a dye is baked in pale greys (classes 4 and 5) and coloured in the game.
"""
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector, geometry, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import drops
from drops import MATS, TAU, T, Build, bend, boxy, bundle, folded, lin, mat, parchment, sack

ITEMS = {}
def item(*ids):
    def d(f):
        for i in ids: ITEMS[i] = f
        return f
    return d


# ---------- materials (d…: dyed) ----------
P3 = ['#c4c4c4', '#e2e2e2', '#ffffff']
mat('dcloth', P3, 'cells', scale=420, cls=4)
mat('dlinen', ['#b4b4b4', '#dcdcdc', '#ffffff'], 'cells', scale=260, cls=4)
mat('dwool', ['#a8a8a8', '#d4d4d4', '#ffffff'], scale=170, detail=12, rough=0.8, cls=4)
mat('dknit', ['#8c8c8c', '#e0e0e0', '#ffffff'], 'bands', scale=42, distort=0.5, detail=1, cls=4)
mat('ddenim', ['#a0a0a0', '#cfcfcf', '#f4f4f4', '#ffffff'], scale=130, stretch=(1, 0.3, 1), detail=12, rough=0.8, over=(7, 0.6, 0.18, ['#f0f0f0', '#ffffff']), cls=4)
mat('dleather', ['#9a9a9a', '#c8c8c8', '#e4e4e4', '#ffffff'], scale=46, detail=12, rough=0.74, cls=4)
mat('dfelt', ['#c0c0c0', '#dadada', '#f4f4f4'], scale=220, detail=12, rough=0.82, cls=4)
mat('dstraw', ['#a4a4a4', '#e0e0e0', '#ffffff'], 'bands', scale=44, distort=1.6, detail=5, cls=4)
mat('dinside', ['#4c4c4c', '#626262'], scale=60, cls=4)
mat('dmetal', ['#b8b8b8', '#dadada', '#f2f2f2', '#ffffff'], scale=16, detail=11, rough=0.7, over=(30, 0.66, 0.05, ['#a8a8a8', '#bcbcbc'], (1, 0.25, 1)), cls=5)
mat('dmetalD', ['#6c6c6c', '#8a8a8a', '#a4a4a4'], scale=20, detail=9, cls=5)
mat('paint', ['#e4e4e4', '#f4f4f4', '#ffffff'], 'cells', scale=300)           # (whatever its tint says)
mat('paintS', ['#f0f0f0', '#ffffff'], scale=12, detail=4, cls=1)
mat('weave', ['#a8a8a8', '#dcdcdc', '#ffffff'], 'cells', scale=330)
mat('fleece', ['#fffaf0', '#f2ecdf', '#d6ccb6', '#a2967c'], 'voronoi', scale=90)
mat('steel', ['#7c8086', '#9aa0a6', '#b4bac0', '#d4dade'], scale=22, detail=9, rough=0.7, cls=7)
mat('steelD', ['#34363a', '#4c4f54', '#686c72'], scale=26, detail=9, cls=7)
mat('brass', ['#8a5c1c', '#b8842c', '#d8a848', '#f0cc78'], scale=18, detail=8, cls=7)
mat('rubber', ['#101112', '#1a1b1d', '#28292c', '#38393c'], scale=50, detail=9)
mat('black', ['#0c0d0f', '#141518', '#1e2024'], scale=20, cls=1)
mat('glassy', ['#ffffff', '#ffffff'], cls=6)
mat('crust', ['#7c4214', '#a8641e', '#c98a34', '#e0b060'], scale=16, detail=9, rough=0.7)
mat('crumb', ['#d8b468', '#ecd08c', '#f8e6b4'], 'voronoi', scale=120)
mat('honey', ['#a85c08', '#d88c14', '#f4b83c'], scale=10, cls=1)
mat('gauze', ['#c4beb0', '#e8e4d8', '#fffdf6'], 'cells', scale=240)
mat('hair', ['#2c1c10', '#4c3420', '#7a5838'], scale=160, stretch=(1, 1, 0.1), detail=9)
mat('pump', ['#a84408', '#d4660e', '#ee8420', '#f8a040'], scale=16, detail=9, rough=0.7, cls=1)
mat('horn', ['#2c2018', '#5c442c', '#a08458', '#d8c498'], scale=9, stretch=(1, 1, 0.4), detail=9, cls=1)
mat('chitin', ['#b4b4b4', '#e4e4e4', '#ffffff'], scale=60, detail=6, cls=1)
mat('leafg', ['#2c5a20', '#4a8030', '#74a848'], scale=40, cls=2)
mat('cork', ['#8a6236', '#b48a54', '#cca670'], scale=90, detail=9, rough=0.76)

L3 = lin
def hexs(h, k=1.0): return tuple(c * k for c in L3(h))
def nz(x, y, z=0.0): return noise.noise(Vector((x, y, z)))
def mix(a, b, t): return tuple(p + (q - p) * t for p, q in zip(a, b))
def ring(r, n=16, z=0.0, x=0.0, y=0.0, sq=1.0): return [(x + math.cos(TAU * j / n) * r, y + math.sin(TAU * j / n) * r * sq, z) for j in range(n + 1)]


# ---------- shapes ----------
def turn(B, prof, n, m, tint=1.0, M=None, dz=None, wob=None):
    """As lathe, and dz(a, r) lifts or drops what is there (a brim that waves)."""
    V, F, Lc = [], [], []; d, row = 0, m in ('dstraw', 'strawh')   # (straw: its plait goes round, so along the outline is the first of its coordinates)
    for i, (r, z) in enumerate(prof):
        if i: d += math.dist(prof[i - 1], (r, z))
        for j in range(n): a = TAU * j / n; k = r * (wob(a, z) if wob else 1); V.append((math.cos(a) * k, math.sin(a) * k, z + (dz(a, r) if dz else 0))); Lc.append((d, a * 0.1, 0) if row else (a * 0.06, r, z))
    for i in range(len(prof) - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
    F.append(list(range(n))[::-1]); F.append([(len(prof) - 1) * n + j for j in range(n)]); B.add(V, F, m, tint, M, Lc)

def loft(B, secs, n, m, tint=1.0, M=None, floor=None, wob=None):
    """Sections along a path in the xz plane: (x, z, angle of the path in degrees, half height, half width, squareness). m: one, or f(section)."""
    V, F, Lc = [], [], []; d = 0
    for i, q in enumerate(secs):
        x, z, t, a, b = q[:5]; e = q[5] if len(q) > 5 else 1.0; t = math.radians(t); ux, uz = -math.sin(t), math.cos(t)
        if i: d += math.hypot(x - secs[i - 1][0], z - secs[i - 1][1])
        for j in range(n):
            f = TAU * j / n; c, s = math.cos(f), math.sin(f); c, s = math.copysign(abs(c) ** e, c), math.copysign(abs(s) ** e, s); k = wob(f, i) if wob else 1
            zz = z + uz * a * c * k; V.append((x + ux * a * c * k, b * s * k, zz if floor is None else max(zz, floor))); Lc.append((b * s, a * c, d))
    for i in range(len(secs) - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, a + n, b + n, b))
    k = len(F); F.append(list(range(n))); F.append([(len(secs) - 1) * n + j for j in range(n)][::-1])
    B.add(V, F, (lambda i: m(min(i // n, len(secs) - 2) if i < k else (0 if i == k else len(secs) - 2))) if callable(m) else m, tint, M, Lc)

def box(B, x0, y0, z0, x1, y1, z1, m, c=0.003, M=None, tint=1.0):
    """A block from corner to corner, its edges off by c."""
    C = Build(3); C.R = B.R; boxy(((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2), m, c)(C, False); N = T((x0 + x1) / 2, (y0 + y1) / 2, z0)
    B.add(C.v, C.f, m, tint, (M @ N) if M else N, flat=True)

def smooth(P, k=5, closed=True):
    """A rounded outline through the points (Catmull-Rom); a point with a third value stays a corner."""
    out = []; n = len(P)
    for i in range(n if closed else n - 1):
        p0, p1, p2, p3 = (P[(i + q) % n] if closed else P[max(0, min(n - 1, i + q))] for q in (-1, 0, 1, 2))
        a = (0, 0) if len(p1) > 2 else ((p2[0] - p0[0]) / 2, (p2[1] - p0[1]) / 2); b = (0, 0) if len(p2) > 2 else ((p3[0] - p1[0]) / 2, (p3[1] - p1[1]) / 2)
        for j in range(k):
            t = j / k; h = (2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, -2 * t ** 3 + 3 * t * t, t ** 3 - t * t); out.append(tuple(h[0] * p1[q] + h[1] * a[q] + h[2] * p2[q] + h[3] * b[q] for q in (0, 1)))
    if not closed: out.append(tuple(P[-1][:2]))
    return out

def strip(P, w):
    """The outline of a band along the points, w its half width at each."""
    P = [Vector(p[:2]) for p in P]; w = w if isinstance(w, (list, tuple)) else [w] * len(P); l, r = [], []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); n = Vector((-t.y, t.x)); l.append(tuple(p + n * w[i])); r.append(tuple(p - n * w[i]))
    return l + r[::-1]

def mir(P): return P + [(-p[0], *p[1:]) for p in P[::-1] if abs(p[0]) > 1e-6]


class Lay:
    """Cloth laid on the ground, a piece over another: each a flat outline that takes the height of what is under it, with its thickness,
    a round edge and its creases. Its numbers are at the garment's own size; M puts it down."""
    def __init__(s, B, hi, M=None, seed=1): s.B, s.hi, s.M, s.ps, s.seed = B, hi, M, [], seed

    def under(s, P, k=None):
        z = np.zeros(len(P))
        for q in s.ps[:k]: ins, d = s.dist(q['poly'], P); z = np.where(ins, s.height(q, P, d, z), z)
        return z

    def z(s, x, y): return float(s.under(np.array([[x, y]]))[0])

    @staticmethod
    def dist(poly, P):
        A = np.array(poly); C = np.roll(A, -1, 0); ins = np.zeros(len(P), bool); d = np.full(len(P), 9.0)
        for a, b in zip(A, C):
            e = b - a; w = P - a; t = np.clip((w @ e) / max(1e-12, e @ e), 0, 1); d = np.minimum(d, np.hypot(*(w - t[:, None] * e).T))
            c = (a[1] > P[:, 1]) != (b[1] > P[:, 1]); ins ^= c & (P[:, 0] < (b[0] - a[0]) * (P[:, 1] - a[1]) / (b[1] - a[1] if b[1] != a[1] else 1e-12) + a[0])
        return ins, d

    def height(s, q, P, d, und):
        k = 1 - np.clip(d / q['edge'], 0, 1); prof = 0.3 + 0.7 * np.sqrt(np.clip(1 - k * k, 0, 1)); w = np.zeros(len(P))
        if q['wr']:
            amp, f, ang = q['wr'][:3]; asp = q['wr'][3] if len(q['wr']) > 3 else 0.3; ca, sa = math.cos(ang), math.sin(ang); o = q['seed'] * 3.7
            for i, (x, y) in enumerate(P):
                u, v = x * ca + y * sa, -x * sa + y * ca; e = 0.6 * nz(u * 5, v * 5, o + 9); a = 1 - min(1, abs(nz(u * f * asp + e, v * f, o)) * 3.2); b = 1 - min(1, abs(nz(u * f * 0.6 + 4, v * f * 0.8 + e, o + 5)) * 4)
                w[i] = amp * (a * a + 0.5 * b * b - 0.25)
        return und + q.get('lift', 0) + np.maximum((q['th'] + w) * prof, 0.0015)   # (lift: a piece over another stays clear of it where the coarse mesh cuts its creases short)

    def p(s, poly, m, th=0.012, tint=1.0, paint=None, wr=(0.007, 13, 1.2), edge=0.014, k=4, hem=0.0):
        """A piece. paint(x, y) → its colour there (over the tint); hem: how far from the edge its seam goes; k: rounded corners (0: none)."""
        B = s.B; poly = smooth(poly, k) if k else [tuple(q[:2]) for q in poly]; step = 0.0042 if s.hi else 0.024
        E = []   # (the edge, a point each step)
        for a, b in zip(poly, poly[1:] + poly[:1]):
            n = max(1, int(math.dist(a, b) / (step * 0.95))); E += [(a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n) for j in range(n)]
        out = [E[0]]
        for e in E[1:]:
            if math.dist(e, out[-1]) > step * 0.4: out.append(e)
        E = out; q = dict(poly=E, m=m, th=th, wr=wr, edge=edge, seed=s.seed + len(s.ps), lift=0.0045 if s.ps else 0); A = np.array(E); lo, up = A.min(0), A.max(0)
        G = np.array([(x + (step / 2 if j % 2 else 0), y) for j, y in enumerate(np.arange(lo[1], up[1], step * 0.87)) for x in np.arange(lo[0], up[0] + step, step)]).reshape(-1, 2)
        ins, d = s.dist(E, G); G = G[ins & (d > step * 0.45)]; n = len(E); allp = [Vector(e) for e in E] + [Vector(g) for g in G]
        V2, _, F, orig, _, _ = geometry.delaunay_2d_cdt(allp, [], [list(range(n))], 1, 1e-7); V2 = np.array([tuple(v) for v in V2]); _, d = s.dist(E, V2); und = s.under(V2); z = s.height(q, V2, d, und); s.ps.append(q)
        V = [(x, y, h) for (x, y), h in zip(V2, z)]; tint = tint if isinstance(tint, tuple) else (tint,) * 3
        def col(x, y, dd): c = paint(x, y) if paint else (1, 1, 1); c = c if isinstance(c, tuple) else (c,) * 3; c = tuple(a * b for a, b in zip(c, tint)); return tuple(a * 0.72 for a in c) if hem and abs(dd - hem) < 0.0024 else c
        cols = [col(x, y, dd) for (x, y), dd in zip(V2, d)]; F = [list(f) for f in F]; F = [f if (V2[f[1]][0] - V2[f[0]][0]) * (V2[f[2]][1] - V2[f[0]][1]) - (V2[f[1]][1] - V2[f[0]][1]) * (V2[f[2]][0] - V2[f[0]][0]) > 0 else f[::-1] for f in F]
        # (its rim, down to what is under it)
        idx = {i: j for j, o in enumerate(orig) for i in o if i < n}; rim = [idx[i] for i in range(n) if i in idx]; b0 = len(V); ccw = sum(E[i][0] * E[(i + 1) % n][1] - E[(i + 1) % n][0] * E[i][1] for i in range(n)) > 0
        for i in rim: V.append((*V2[i], und[i] - 0.001)); cols.append(tuple(c * 0.8 for c in cols[i]))
        for i in range(len(rim)): j = (i + 1) % len(rim); f = [rim[j], rim[i], b0 + i, b0 + j]; F.append(f if ccw else f[::-1])
        b = len(B.tint); B.add(V, F, m, 1.0, s.M, [(x, y, 0.2 * len(s.ps)) for x, y, _ in V]); B.tint[b:] = cols
        return s

    def at(s, x, y, M=None): N = T(x, y, s.z(x, y)); N = (s.M @ N) if s.M else N; return N @ M if M else N
    def line(s, P, r, m, tint=1.0, n=5, up=0.0): s.B.tube([(x, y, s.z(x, y) + up) for x, y in P], r, m, n, tint, s.M)
    def button(s, x, y, m='paintS', r=0.0065, tint=0.75): s.B.lathe([(r * 0.9, -0.001), (r, 0.001), (r, 0.0028), (r * 0.7, 0.0032), (r * 0.6, 0.002)], 8, m, tint, s.at(x, y))
    def buckle(s, x, y, w=0.022, h=0.017, m='brass', rz=0.0):
        s.B.tube([(a * w, b * h, 0.003) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.0028, m, 5, 1, s.at(x, y, T(rz=rz))); s.B.tube([(-w, 0, 0.004), (w * 0.9, 0, 0.005)], 0.002, m, 4, 1, s.at(x, y, T(rz=rz)))


# ---------- tools and gear ----------
def coil(B, hi, R, r, turns, m, h=0.03, n=30):
    P = [(math.cos(i / n * TAU) * (R + R * 0.16 * math.sin(i / n * 2.7 + 1)), math.sin(i / n * TAU) * (R + R * 0.16 * math.sin(i / n * 2.7 + 1)), r + h * i / (n * turns) + r * 0.6 * math.sin(i * 0.37)) for i in range(int(n * turns))]; return P

@item('lasso')
def _(B, hi):
    r = 0.0068; P = coil(B, hi, 0.105, r, 5.2, 'ropem', 0.032, 26); e = Vector(P[-1]); P += [(e.x + 0.05, e.y + 0.03, 0.03), (e.x + 0.1, e.y + 0.02, r)]
    B.tube(P[:: 1 if hi else 2], r, 'ropem', 8 if hi else 5, wob=lambda a, s: 1 + 0.13 * math.cos(3 * a - s * 330)); c = Vector((e.x + 0.12, e.y + 0.02, r))
    B.tube([(c.x + 0.055 + math.cos(math.pi + TAU * j / 18) * 0.055, c.y + math.sin(TAU * j / 18) * 0.04, r) for j in range(19)], r, 'ropem', 6, wob=lambda a, s: 1 + 0.13 * math.cos(3 * a - s * 330)); B.tube([(c.x - 0.014, c.y, r), (c.x + 0.012, c.y, r)], 0.011, 'leather', 8)
    for a in (0.8, 3.9): B.tube([(math.cos(a) * (0.105 + math.cos(t) * 0.036), math.sin(a) * (0.105 + math.cos(t) * 0.036), 0.024 + math.sin(t) * 0.03) for t in [TAU * j / 10 for j in range(11)]], 0.006, 'leather', 5)

@item('cepillo')
def _(B, hi):
    n = 24; prof = [(0.94, 0.028), (1, 0.032), (1, 0.044), (0.9, 0.053), (0.6, 0.058), (0.05, 0.059)]; V = []; F = []
    for k, z in prof:
        for j in range(n): a = TAU * j / n; V.append((math.cos(a) * 0.088 * k * (1 - 0.1 * abs(math.sin(a))), math.sin(a) * 0.036 * k, z))
    for i in range(len(prof) - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
    F += [list(range(n))[::-1], [(len(prof) - 1) * n + j for j in range(n)]]; B.add(V, F, 'wood', 0.8, None, [(y, z, x) for x, y, z in V])
    for i in range(9 if not hi else 13):
        for j in range(4 if not hi else 6):
            x = (i / (8 if not hi else 12) - 0.5) * 0.148; y = (j / (3 if not hi else 5) - 0.5) * 0.054 * math.sqrt(max(0.05, 1 - (x / 0.086) ** 2)); B.tube([(x, y, 0.03), (x * 1.06 + B.R.uniform(-0.003, 0.003), y * 1.12, 0.0)], [0.0062, 0.0075] if not hi else [0.0045, 0.006], 'hair', 5, B.R.uniform(0.8, 1.2))
    B.tube([(-0.05, 0.034, 0.05), (-0.03, 0.02, 0.064), (0, 0, 0.07), (0.03, -0.02, 0.064), (0.05, -0.034, 0.05)], 0.008, 'leather', 6, squash=0.4)

def horseshoe(B, M, s=1.0):
    def P(k, z): return [(math.cos(a) * 0.052 * k * (1 if abs(math.sin(a)) < 0.9 else 1), math.sin(a) * 0.062 * k + (0), z) for a in [math.radians(-62 + 304 * j / 20) for j in range(21)]]
    A, C, D, E = P(1.18, 0), P(0.8, 0), P(1.16, 0.0085), P(0.82, 0.0085); n = 21; V = A + C + E + D; F = []
    for i in range(n - 1):
        for k in range(4): a, b = k * n + i, ((k + 1) % 4) * n + i; F.append((a, a + 1, b + 1, b))
    F += [(0, n, 2 * n, 3 * n), (4 * n - 1, 3 * n - 1, 2 * n - 1, n - 1)]; B.add(V, F, 'steel', 0.72, M @ T(s=s), [(p[0], p[1], p[2]) for p in V])
    for a in (-30, 0, 30, 150, 180, 210): a = math.radians(a); B.lathe([(0.0042, 0.0082), (0.0042, 0.0092), (0.003, 0.0093)], 6, 'hole', 1, M @ T(math.cos(a) * 0.052 * 0.99, math.sin(a) * 0.062 * 0.99))
@item('herraduras')
def _(B, hi): horseshoe(B, T(-0.03, 0.01, 0, rz=0.4), 1.15); horseshoe(B, T(0.055, -0.01, 0.009, ry=0.1, rz=-1.5), 1.15); [B.tube([(-0.1 + i * 0.025, -0.1 + 0.012 * (i % 2), 0.002), (-0.075 + i * 0.025, -0.112 + 0.014 * (i % 2), 0.002)], [0.0034, 0.001], 'steelD', 5) for i in range(4)]

def pouch(B, hi, M, w, h, d, m='leather', strap=True, tint=1.0):
    """A bag of leather lying on its back: a full body, its flap over, a strap and a buckle."""
    B.lump((w, h, d), m, hi, 3, 0.05, 1.5, 21, tint, M @ T(z=d * 0.92), fine=0.012, f=lambda q, p: Vector([math.copysign(abs(c) ** e, c) for c, e in zip(q, (0.42, 0.5, 0.75))]), base=-d * 0.92)
    B.sheet(lambda u, v: ((u - 0.5) * 2 * w * 1.02 * (1 - 0.18 * max(0, v - 0.45)), h * (0.98 - 1.25 * v) + (0.05 * h * math.sin(math.pi * u) * -(v > 0.5) * (v - 0.5) * 6), d * (1.98 - 0.5 * abs(u * 2 - 1) ** 5 - 0.55 * max(0, 0.2 - v) * 5 * (1 if v < 0.2 else 0)) + 0.004), 14 if hi else 8, 14 if hi else 7, m, 0.005, tint=tint * 0.86, M=M, sc=(w * 2, h * 2))
    if strap: B.tube([(0, h * 0.5, d * 2.06 + 0.004), (0, -h * 0.25, d * 2.1 + 0.004), (0, -h * 0.62, d * 1.9 + 0.004), (0, -h * 0.8, d * 1.55)], 0.012 * w / 0.09, m, 6, tint * 0.62, M, squash=0.32); B.tube([(a * 0.017 * w / 0.09, -h * 0.34 + b * 0.014, d * 2.13 + 0.007) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.003, 'brass', 5, 1, M)
@item('alforjas')
def _(B, hi):
    for s in (-1, 1): pouch(B, hi, T(s * 0.135, 0, 0, rz=s * 0.08), 0.095, 0.115, 0.045)
    B.sheet(lambda u, v: ((u - 0.5) * 0.2, 0.02 + (v - 0.5) * (0.13 + 0.05 * abs(u * 2 - 1)), 0.05 + 0.035 * abs(u * 2 - 1) ** 1.5 + 0.006 * math.sin(v * 7)), 14, 8, 'leather', 0.007, tint=0.75, sc=(0.2, 0.13))
@item('belt_pouch')
def _(B, hi): pouch(B, hi, T(), 0.082, 0.075, 0.032); [B.tube([(s * 0.04, 0.066, 0.01), (s * 0.04, 0.09, 0.02), (s * 0.04, 0.09, 0.045), (s * 0.04, 0.06, 0.058)], 0.012, 'leather', 6, 0.7, squash=0.35) for s in (-1, 1)]

@item('sealed_letter')
def _(B, hi):
    w, h = 0.105, 0.07; f = lambda u, v: ((u - 0.5) * 2 * w, (v - 0.5) * 2 * h, 0.006 + 0.004 * nz(u * 3, v * 3, 2) + 0.004 * abs(u - 0.5)); B.sheet(f, 14, 10, 'paper', 0.005, sc=(0.21, 0.14), tint=1.05); z = 0.0095
    B.add([(-w, h, z), (w, h, z), (0, -h * 0.12, z + 0.002), (-w * 0.98, h * 0.98, z + 0.0022), (w * 0.98, h * 0.98, z + 0.0022), (0, -h * 0.08, z + 0.0042)], [(0, 2, 5, 3), (2, 1, 4, 5), (3, 5, 4), (1, 0, 3, 4)], 'paper', 0.9)
    for s in (-1, 1): B.tube([(s * w * 0.98, -h * 0.97, 0.0085), (s * 0.012, -h * 0.1, 0.0098)], 0.0008, 'ink', 3)
    B.lump((0.017, 0.016, 0.0045), 'wax', hi, 2, 0.35, 2.2, 5, 1, T(0, -h * 0.1, z + 0.004), fine=0.02); B.tube(ring(0.0085, 12, z + 0.0085, 0, -h * 0.1), 0.0013, 'wax', 4, 0.7)

@item('small_parcel')
def _(B, hi):
    a, b, c = 0.085, 0.06, 0.036; B.lump((a, b, c), 'paper', hi, 3, 0.03, 2.4, 8, 0.72, T(z=c), fine=0.012, ffreq=6, f=lambda q, p: Vector([math.copysign(abs(x) ** 0.16, x) for x in q]), base=-c)
    for P in ([(0.01, y, z) for y, z in ((-b, 0), (-b * 1.02, c * 2), (0, c * 2.02), (b * 1.02, c * 2), (b, 0))], [(x, -0.004, z) for x, z in ((-a, 0), (-a * 1.02, c * 2), (0, c * 2.02), (a * 1.02, c * 2), (a, 0))]): B.tube(P, 0.0026, 'ropem', 5)
    for s in (-1, 1): B.tube([(0.01, -0.004, c * 2 + 0.004)] + [(0.01 + s * 0.02 * math.sin(t) * 1.4, -0.004 + s * 0.012 * (1 - math.cos(t)), c * 2 + 0.005 + 0.006 * math.sin(t)) for t in (0.8, 1.6, 2.4, 3.0)], 0.0022, 'ropem', 5); B.tube([(0.01, -0.004, c * 2 + 0.004), (0.01 + s * 0.03, -0.03, c * 2 + 0.003)], 0.0022, 'ropem', 4)
    box(B, -0.07, 0.012, c * 2 + 0.0005, -0.025, 0.044, c * 2 + 0.002, 'paint', 0.0004)

@item('rattle')
def _(B, hi):
    B.tube([(-0.12, 0.02, 0.004), (-0.08, -0.01, 0.01), (-0.02, 0.012, 0.022), (0.05, 0.0, 0.02), (0.1, 0.03, 0.006), (0.14, 0.01, 0.003)], 0.0036, 'ropem', 6)
    for i in range(7): x = -0.055 + i * 0.022; drops.longbone(B, hi, 0.06 + 0.01 * (i % 3), 0.0068, T(x, 0.004 + 0.008 * (i % 2), 0.013 + 0.007 * (i % 2), rx=0.12 * (-1) ** i, rz=1.3 + 0.35 * (i % 3)), 'bone')

@item('deer_call')
def _(B, hi):
    P = [(-0.1, 0.02, 0.011), (-0.05, -0.012, 0.014), (0.0, -0.022, 0.018), (0.05, -0.01, 0.022), (0.09, 0.025, 0.027)]; B.tube(smoothed(P), [0.0075, 0.008, 0.009, 0.0105, 0.012, 0.0135, 0.0155, 0.0175, 0.02, 0.0225, 0.025, 0.027, 0.0275][:len(smoothed(P))], 'horn', 12, cap='hole')
    B.tube([(-0.125, 0.036, 0.011), (-0.1, 0.02, 0.011), (-0.088, 0.012, 0.011)], [0.0055, 0.0095, 0.0098], 'brass', 10); B.tube(smoothed([(-0.085, 0.01, 0.014), (-0.05, 0.05, 0.004), (0.0, 0.055, 0.004), (0.05, 0.05, 0.004), (0.075, 0.012, 0.03)]), 0.003, 'leather', 5)
def smoothed(P, k=3):
    Q = [Vector(p) for p in P]; out = []
    for i in range(len(Q) - 1):
        a, b, c, d = Q[max(0, i - 1)], Q[i], Q[i + 1], Q[min(len(Q) - 1, i + 2)]
        for j in range(k): t = j / k; out.append(b * (2 * t ** 3 - 3 * t * t + 1) + (c - a) / 2 * (t ** 3 - 2 * t * t + t) + c * (-2 * t ** 3 + 3 * t * t) + (d - b) / 2 * (t ** 3 - t * t))
    return out + [Q[-1]]

@item('caballo')
def _(B, hi):
    M = T(0.04, -0.01, 0.0); B.lathe([(0.017, 0.0), (0.0185, 0.002), (0.0185, 0.02), (0.017, 0.022)], 20, 'brass', 1, M); box(B, -0.042, 0.0045, 0.002, 0.004, 0.0185, 0.02, 'brass', 0.002, M); box(B, -0.017, 0.012, 0.0195, -0.008, 0.0188, 0.0212, 'hole', 0.0002, M); B.tube(ring(0.007, 12, 0.011, 0.025, 0), 0.0017, 'brass', 5, 1, M)
    B.tube(smoothed([(0.066, -0.01, 0.01), (0.09, 0.02, 0.003), (0.06, 0.06, 0.003), (0.0, 0.062, 0.003), (-0.05, 0.05, 0.003), (-0.075, 0.01, 0.003), (-0.05, -0.04, 0.003), (0.01, -0.05, 0.003), (0.06, -0.045, 0.003), (0.082, -0.02, 0.004), (0.066, -0.01, 0.01)]), 0.0028, 'leather', 6)

def flask(B, r, h, neck, M=None, m='glassy', n=18):
    B.lathe([(r * 0.86, 0), (r, 0.004), (r, h * 0.62), (r * 0.85, h * 0.72), (neck, h * 0.8), (neck, h * 0.95), (neck * 1.25, h * 0.96), (neck * 1.25, h)], n, m, 1, M)
def fill(B, r, h, m, M=None, tint=1.0): B.lathe([(r * 0.8, 0.003), (r * 0.93, 0.006), (r * 0.93, h), (r * 0.5, h + 0.0004)], 16, m, tint, M)
def stopper(B, r, z, M=None, m='cork'): B.lathe([(r * 0.86, z - 0.012), (r * 0.95, z), (r * 1.12, z + 0.012), (r, z + 0.014)], 12, m, 1, M)
def label(B, r, z0, z1, paint, M=None, a0=-1.1, a1=1.1):
    def f(u, v): a = a0 + (a1 - a0) * u - math.pi / 2; return (math.cos(a) * (r + 0.0008), math.sin(a) * (r + 0.0008), z0 + (z1 - z0) * v)
    n = len(B.v); k = 26 if B.fine else 12; B.sheet(f, k, k // 2, 'paint', sc=(0.05, 0.03)); W = k + 1
    for i in range(n, len(B.v)): j = i - n; B.tint[i] = paint((j % W) / k, (j // W) / (k // 2))

@item('lamp_oil')
def _(B, hi): B.fine = hi; flask(B, 0.034, 0.12, 0.012); fill(B, 0.034, 0.062, 'honey'); stopper(B, 0.012, 0.12); label(B, 0.034, 0.02, 0.056, lambda u, v: hexs('#e8dcb8') if not (0.4 < u < 0.6 and 0.25 < v < 0.8) else hexs('#b05a1c'))
@item('frasco')
def _(B, hi): B.lathe([(0.03, 0), (0.05, 0.006), (0.058, 0.03), (0.052, 0.056), (0.03, 0.076), (0.014, 0.088), (0.0135, 0.118), (0.018, 0.12), (0.018, 0.125)], 22, 'glassy'); stopper(B, 0.0135, 0.124); B.tube(ring(0.0165, 14, 0.108), 0.0026, 'ropem', 5)
@item('disinfectant')
def _(B, hi): B.fine = hi; flask(B, 0.032, 0.13, 0.012); fill(B, 0.032, 0.07, 'paintS', tint=hexs('#cfe4ea')); B.lathe([(0.016, 0.116), (0.0165, 0.135), (0.014, 0.138)], 14, 'paintS', hexs('#e4e4e0')); label(B, 0.032, 0.018, 0.068, lambda u, v: hexs('#b81c1c') if (abs(u - 0.5) < 0.05 and abs(v - 0.5) < 0.32) or (abs(v - 0.5) < 0.12 and abs(u - 0.5) < 0.14) else hexs('#f4f2ec'))
@item('antibiotic')
def _(B, hi):
    B.fine = hi; B.lathe([(0.024, 0), (0.026, 0.003), (0.026, 0.062), (0.022, 0.066)], 18, 'paintS', hexs('#b4560c')); B.lathe([(0.026, 0.064), (0.0275, 0.066), (0.0275, 0.084), (0.025, 0.086)], 18, 'paintS', hexs('#f0f0ee'), wob=lambda a, z: 1 + 0.025 * math.cos(a * 18)); label(B, 0.026, 0.012, 0.054, lambda u, v: hexs('#2c6ea8') if v > 0.74 else hexs('#5a5a5a') if 0.15 < u < 0.8 and int(v * 14) in (3, 5, 7) else hexs('#f6f6f2'))
    for x, y, r in ((0.045, -0.02, 0.4), (0.058, 0.004, 1.7), (0.04, 0.02, 2.6)): M = T(x, y, 0.005, rz=r); B.tube([(-0.0105, 0, 0), (-0.008, 0, 0), (0, 0, 0)], [0.002, 0.0048, 0.0048], 'paintS', 8, hexs('#c43a30'), M); B.tube([(0, 0, 0), (0.008, 0, 0), (0.0105, 0, 0)], [0.0046, 0.0046, 0.002], 'paintS', 8, hexs('#f0e4c0'), M)
@item('tattoo_ink')
def _(B, hi): B.lathe([(0.026, 0), (0.03, 0.004), (0.03, 0.03), (0.022, 0.038), (0.015, 0.041), (0.015, 0.05), (0.018, 0.052)], 18, 'glassy'); fill(B, 0.03, 0.028, 'black'); stopper(B, 0.015, 0.052); B.lump((0.02, 0.014, 0.0016), 'black', hi, 2, 0.4, 2, 7, 1, T(0.045, -0.012, 0.0012), base=-0.001)

@item('tinderbox')
def _(B, hi):
    B.lathe([(0.044, 0), (0.046, 0.003), (0.046, 0.022), (0.044, 0.022), (0.044, 0.006), (0.01, 0.005)], 26, 'steel', 0.8); B.lathe([(0.047, 0), (0.048, 0.003), (0.048, 0.01), (0.03, 0.012), (0.028, 0.0132), (0.005, 0.0135)], 26, 'steel', 0.8, T(0.062, 0.03, 0.026, ry=0.62, rz=0.5))
    B.lump((0.03, 0.028, 0.011), 'rubber', hi, 2, 0.4, 2.4, 6, 1, T(-0.006, 0.004, 0.014), base=-0.01); B.lump((0.015, 0.011, 0.008), 'coal', hi, 2, 0.2, 1.6, 9, 1.4, T(0.014, -0.012, 0.024), 7); B.tube([(-0.032, -0.056, 0.004), (-0.034, -0.07, 0.004), (-0.02, -0.078, 0.004), (0.014, -0.078, 0.004), (0.028, -0.07, 0.004), (0.026, -0.056, 0.004)], [0.0025, 0.004, 0.005, 0.005, 0.004, 0.0025], 'steelD', 6)

def scroll(B, hi, m, L=0.2, r=0.017, tint=1.0, flap=0.0, paint=None, tie='ribbon'):
    def g(u, v): a = u * TAU * 3.2; k = r * (0.55 + 0.45 * u); return (L * (v - 0.5), math.cos(a) * k, math.sin(a) * k + r)
    B.sheet(g, 70 if hi else 36, 6 if hi else 3, m, 0.0012, tint=tint, sc=(0.3, L)); B.tube([(0.004 * math.sin(j * 2), math.cos(TAU * j / 14) * r * 1.09, r + math.sin(TAU * j / 14) * r * 1.09) for j in range(15)], 0.0032, tie, 5)
    for s in (-1, 1): B.tube(smoothed([(0, -0.002, 2.1 * r), (s * 0.018, -0.012, 2.3 * r), (s * 0.026, -0.004, 2.1 * r), (0.002 * s, 0, 2.12 * r)]), 0.0026, tie, 5); B.tube([(0, 0, 2.1 * r), (s * 0.014, -0.02, 1.6 * r), (s * 0.02, -0.03, 0.5 * r)], 0.0026, tie, 4)
item('mapa_vacio')(lambda B, hi: scroll(B, hi, 'paper'))
@item('mapa')
def _(B, hi):
    w, h = 0.24, 0.19
    def f(u, v): s = max(0, abs(u - 0.5) * 2 - 0.7) / 0.3; return ((u - 0.5) * w - math.copysign(s * s * 0.014, u - 0.5), (v - 0.5) * h, 0.004 + 0.03 * s * s + 0.004 * nz(u * 4, v * 4, 1) + 0.002)
    b = len(B.v); nx, ny = (110, 88) if hi else (20, 12); B.sheet(f, nx, ny, 'paint', 0.0014, 'paper', sc=(w, h)); W = nx + 1
    for i in range(W * (ny + 1)):
        u, v = (i % W) / nx, (i // W) / ny; e = min(u, 1 - u, v, 1 - v); q = nz(u * 4 + 2, v * 4, 7) + 0.5 * nz(u * 9, v * 9, 3); riv = abs(v - 0.45 - 0.18 * math.sin(u * 5)) < 0.018
        c = '#e2cc98' if e < 0.05 else '#7a5c34' if e < 0.062 else '#4a86a8' if riv or q < -0.32 else '#8ca45a' if q < 0.05 else '#5c7c3c' if q < 0.3 else '#9a8a70'
        if e > 0.07 and abs(u - v * 0.6 - 0.25) < 0.011 and int(v * 30) % 2: c = '#7a3a1c'
        if (u - 0.72) ** 2 + ((v - 0.7) * 0.8) ** 2 < 0.0006: c = '#b02018'
        B.tint[b + i] = hexs(c)
@item('paper_map')
def _(B, hi):   # (folded in four along one way, half open, as a map comes out of a pocket)
    w, h, n = 0.24, 0.17, 4
    def f(u, v): k = u * n; i = min(n - 1, int(k)); t = k - i; z = t if i % 2 == 0 else 1 - t; return ((u - 0.5) * w, (v - 0.5) * h, 0.003 + 0.028 * z + 0.002 * nz(u * 5, v * 5))
    b = len(B.v); nx, ny = (112, 80) if hi else (16, 5); B.sheet(f, nx, ny, 'paint', 0.0016, 'leather', sc=(w, h)); W = nx + 1
    for i in range(W * (ny + 1)):
        u, v = (i % W) / nx, (i // W) / ny; q = nz(u * 3 + 5, v * 3, 4) + 0.5 * nz(u * 8, v * 8, 6); c = '#c9a877'
        if q < -0.18: c = '#a98a62'
        if abs(q + 0.18) < 0.025: c = '#4c3018'
        if q > 0.0 and abs((u * 22) % 1 - 0.5) < 0.12 and abs((v * 15) % 1 - 0.5) < 0.16 and nz(u * 5, v * 5, 1) > 0.05: c = '#6a4a28'
        if (abs(u - 0.8) < 0.007 and abs(v - 0.3) < 0.1) or (abs(v - 0.3) < 0.009 and abs(u - 0.8) < 0.07): c = '#7a2418'
        B.tint[b + i] = hexs(c)
@item('phone')
def _(B, hi):
    box(B, -0.037, -0.076, 0, 0.037, 0.076, 0.0095, 'black', 0.004); box(B, -0.0335, -0.066, 0.0092, 0.0335, 0.068, 0.0102, 'paintS', 0.0004, tint=hexs('#1c2630')); box(B, -0.008, 0.0705, 0.0094, 0.008, 0.0722, 0.0101, 'hole', 0.0002); B.lathe([(0.0055, 0.0095), (0.0055, 0.0102), (0.004, 0.0098)], 12, 'steelD', 1, T(0, -0.071))
    box(B, 0.0365, 0.02, 0.003, 0.0385, 0.045, 0.0068, 'steelD', 0.0005)
    for i in range(3): B.sheet(lambda u, v, i=i: (-0.03 + i * 0.012 + u * 0.004 + v * 0.02, -0.055 + v * 0.11, 0.0104), 1, 1, 'paintS', tint=hexs('#31424f'))
@item('compass_north')
def _(B, hi):
    B.lathe([(0.034, 0), (0.038, 0.003), (0.038, 0.013), (0.034, 0.015), (0.033, 0.0105), (0.004, 0.01)], 28, 'brass'); B.lathe([(0.0325, 0.0102), (0.0325, 0.0108), (0.002, 0.0109)], 28, 'paint', hexs('#efe8d6')); B.lathe([(0.033, 0.0135), (0.02, 0.0152), (0.004, 0.0158)], 24, 'glassy')
    for i in range(12): a = TAU * i / 12; B.tube([(math.cos(a) * 0.026, math.sin(a) * 0.026, 0.0112), (math.cos(a) * (0.0305), math.sin(a) * 0.0305, 0.0112)], 0.0012 if i % 3 == 0 else 0.0006, 'paintS', 3, hexs('#201c18'))
    for s, c in ((1, '#c8281e'), (-1, '#30363c')): a = 1.1; d = Vector((math.cos(a), math.sin(a), 0)) * s; e = Vector((-d.y, d.x, 0)); B.add([d * 0.025 + Vector((0, 0, 0.0125)), e * 0.0042 + Vector((0, 0, 0.0122)), -e * 0.0042 + Vector((0, 0, 0.0122)), Vector((0, 0, 0.0136))], [(0, 1, 3), (0, 3, 2), (0, 2, 1)], 'paintS', hexs(c), flat=True)
    B.tube([(0.037, 0, 0.007), (0.046, 0, 0.007)], 0.004, 'brass', 8); B.tube(ring(0.011, 14, 0.006, 0.055, 0), 0.0021, 'brass', 6)

@item('rifle_cartridge')
def _(B, hi):
    for M in (T(0, 0.018, 0.0105, ry=math.pi / 2, rz=0.15), T(0.006, -0.008, 0.0105, ry=math.pi / 2, rz=-0.1), T(-0.004, 0.004, 0.0285, ry=math.pi / 2, rz=0.5)):
        B.lathe([(0.0105, -0.055), (0.0105, -0.051), (0.0088, -0.05), (0.0088, -0.048), (0.0102, -0.047), (0.0098, 0.012), (0.0068, 0.022), (0.0068, 0.032)], 14, 'brass', 1, M); B.lathe([(0.0062, 0.03), (0.0062, 0.042), (0.0045, 0.054), (0.0012, 0.064)], 12, 'copperbit', 1.1, M)
@item('shotgun_shell')
def _(B, hi):
    for M, c in ((T(0, 0.024, 0.0145, ry=math.pi / 2, rz=0.12), '#b01c18'), (T(0.004, -0.012, 0.0145, ry=math.pi / 2, rz=-0.14), '#b01c18'), (T(0, 0.006, 0.0385, ry=math.pi / 2, rz=0.6), '#a01814')):
        B.lathe([(0.0145, -0.042), (0.0145, -0.039), (0.0128, -0.038), (0.0128, -0.018), (0.013, -0.016)], 16, 'brass', 1, M); B.lathe([(0.0124, -0.018), (0.0124, 0.034), (0.0112, 0.038), (0.007, 0.0375), (0.002, 0.034)], 16, 'paintS', hexs(c), M, wob=lambda a, z: 1 - (0.06 * math.cos(a * 6) if z > 0.034 else 0))

@item('bread_roll')
def _(B, hi):
    for M, s in ((T(-0.03, 0.01, 0, rz=0.3), 1), (T(0.055, -0.015, 0, rz=2.0), 0.92)): B.lump((0.056 * s, 0.047 * s, 0.036 * s), 'crust', hi, 3, 0.09, 1.7, 12 + s, 1, M @ T(z=0.03 * s), fine=0.012, base=-0.03 * s, f=lambda q, p: q * (1 - 0.16 * math.exp(-(p.y * 9) ** 2) * max(0, p.z) * (abs(p.x) < 0.75))); B.sheet(lambda u, v: ((u - 0.5) * 0.066 * s, (v - 0.5) * 0.011 * s * math.sin(math.pi * u) , 0.0592 * s - 0.009 * s * ((u - 0.5) * 2) ** 2 - 0.003), 8, 2, 'crumb', M=M)
@item('sponge_cake')
def _(B, hi):
    n = 30; full = TAU * 0.86; prof = [(0.076, 0.0), (0.082, 0.004), (0.084, 0.03), (0.08, 0.043), (0.066, 0.05), (0.02, 0.054), (0.0, 0.0545)]; V, F = [], []
    for r, z in prof:
        for j in range(n + 1): a = 0.35 + full * j / n; V.append((math.cos(a) * r, math.sin(a) * r, z + 0.0016 * nz(math.cos(a) * r * 60, math.sin(a) * r * 60, z * 40)))
    W = n + 1
    for i in range(len(prof) - 1):
        for j in range(n): a = i * W + j; F.append((a, a + 1, a + W + 1, a + W))
    k = len(F); F.append([i * W for i in range(len(prof))] + [len(V)]); F.append(([i * W + n for i in range(len(prof))] + [len(V)])[::-1]); V.append((0, 0, 0)); B.add(V, F, lambda i: 'crumb' if i >= k or i < n * 2 else 'crust')
    M = T(0.052, -0.02, 0, rz=-0.35); q = 0.84; A = [(0, 0), (0.082, -0.035), (0.086, 0), (0.082, 0.035)]; B.add([(x + 0.018, y, 0) for x, y in A] + [(x + 0.018, y * 0.97, 0.05) for x, y in A], [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], lambda i: 'crust' if i in (2, 3, 5) else 'crumb', 1, M, flat=True)
    for i in range(60): a, r = B.R.uniform(0.5, 6), 0.062 * math.sqrt(B.R.random()); B.lump((0.0028, 0.0028, 0.0012), 'white', False, 1, 0.3, 2, i, 1, T(math.cos(a) * r, math.sin(a) * r, 0.0542 if r < 0.03 else 0.0515))

@item('tattoo_kit')
def _(B, hi):
    B.sheet(lambda u, v: (-0.11 + 0.2 * u, (v - 0.5) * 0.14, 0.004 + 0.003 * nz(u * 5, v * 5) + 0.002), 16, 10, 'leather', 0.004, sc=(0.2, 0.14)); B.sheet(lambda u, v: (0.1 + math.cos(-math.pi / 2 + u * TAU * 1.6) * (0.012 + 0.006 * u) , (v - 0.5) * 0.14, 0.018 + math.sin(-math.pi / 2 + u * TAU * 1.6) * (0.012 + 0.006 * u)), 30, 4, 'leather', 0.003, tint=0.85, sc=(0.15, 0.14))
    B.tube([(x, -0.018, 0.0095) for x in (-0.1, -0.06, 0, 0.05, 0.08)], 0.011, 'leather', 6, 0.65, squash=0.3)
    for i in range(6): x = -0.09 + i * 0.028; B.tube([(x, -0.058, 0.0115), (x, 0.0, 0.0125), (x, 0.022, 0.012)], [0.0036, 0.004, 0.0032], ('wood', 'bone', 'black')[i % 3], 7); B.tube([(x, 0.022, 0.012), (x, 0.052 + 0.006 * (i % 2), 0.0105)], [0.0016, 0.0006], 'steel', 5)
@item('bandage')
def _(B, hi):
    def g(u, v): a = u * TAU * 5; k = 0.008 + 0.02 * u; q = max(0, u - 0.955) / 0.045; return ((v - 0.5) * 0.068, math.sin(a) * k * (1 - q) + q * (0.01 + 0.045 * q), (0.029 - math.cos(a) * k) * (1 - q) + 0.0018)
    B.sheet(g, 150 if hi else 74, 6 if hi else 3, 'gauze', 0.0022, sc=(0.5, 0.068)); M = T(0.07, 0.01, 0, rz=0.7); B.lathe([(0.012, 0), (0.024, 0.001), (0.0245, 0.04), (0.02, 0.043), (0.007, 0.0415), (0.005, 0.036)], 20, 'gauze', 0.97, M)
@item('suture_kit')
def _(B, hi):
    w, h = 0.075, 0.05; box(B, -w, -h, 0, w, h, 0.004, 'steel', 0.002)
    for a in ((-w, -h, w, -h + 0.003), (-w, h - 0.003, w, h), (-w, -h, -w + 0.003, h), (w - 0.003, -h, w, h)): box(B, a[0], a[1], 0.002, a[2], a[3], 0.02, 'steel', 0.0008)
    box(B, -w + 0.004, -h + 0.004, 0.004, w - 0.004, h - 0.004, 0.0065, 'gauze', 0.001); M = T(-0.045, 0.018, 0.0065); B.lathe([(0.015, 0), (0.015, 0.003), (0.0095, 0.004), (0.0105, 0.012), (0.0095, 0.02), (0.015, 0.021), (0.015, 0.024), (0.004, 0.0245)], 16, 'wood', 1, M); B.lathe([(0.0125, 0.004), (0.0135, 0.012), (0.0125, 0.0205)], 16, 'paint', hexs('#22242c'), M)
    for i, (x, y) in enumerate(((-0.012, 0.022), (0.002, 0.026))): B.tube([(x + math.cos(a) * 0.017, y + math.sin(a) * 0.017 - 0.01, 0.009) for a in [0.3 + 0.32 * j for j in range(9)]], [0.0005] + [0.0014] * 8, 'steelD', 5)
    for s in (-1, 1): B.tube([(0.045 - s * 0.003, 0.036, 0.009), (0.042, 0.002, 0.0105), (0.042 + s * 0.006, -0.016, 0.01)], [0.0012, 0.0035, 0.0028], 'steel', 6); B.tube(ring(0.0085, 12, 0.0095, 0.042 + s * 0.011, -0.027, 1.2), 0.002, 'steel', 6)
    B.tube(smoothed([(-0.036, 0.01, 0.018), (-0.03, -0.02, 0.0085), (-0.05, -0.036, 0.0085), (-0.015, -0.034, 0.0085), (0.0, -0.008, 0.009), (0.005, 0.016, 0.01)]), 0.0009, 'paint', 4, hexs('#22242c'))
@item('splint')
def _(B, hi):
    for y, z, r in ((-0.036, 0.007, 0.03), (0.036, 0.007, -0.04)): M = T(0, y, 0, rz=r); box(B, -0.18, -0.021, 0, 0.18, 0.021, 0.012, 'plank', 0.003, M)
    for x in (-0.11, 0.0, 0.11):
        for k in (-0.008, 0.0, 0.008): B.tube([(x + k + 0.002 * j % 0.004, y, z) for j, (y, z) in enumerate(((-0.06, 0.001), (-0.061, 0.015), (-0.03, 0.017), (0.03, 0.017), (0.061, 0.015), (0.06, 0.001)))], 0.0042, 'ropem', 6)
        B.tube([(x, 0.03, 0.02), (x + 0.018, 0.012, 0.023), (x + 0.03, 0.0, 0.004)], 0.0036, 'ropem', 5); B.lump((0.008, 0.008, 0.006), 'ropem', False, 2, 0.2, 2, 3, 1, T(x, 0.03, 0.021))
@item('painkiller')
def _(B, hi):
    f = lambda u, v: ((u - 0.5) * 0.12, (v - 0.5) * 0.062, 0.003 + 0.004 * (u - 0.4) ** 2 * 4); B.sheet(f, 12, 6, 'steel', 0.0012, 'steel', tint=1.05, sc=(0.12, 0.062))
    for i in range(5):
        for j in range(2):
            x, y = -0.046 + i * 0.023, -0.014 + j * 0.028; z = f(x / 0.12 + 0.5, 0.5)[2]
            if (i, j) == (4, 1): B.lump((0.008, 0.007, 0.0008), 'hole', False, 2, 0.35, 2, 4, 1, T(x, y, z + 0.0006)); continue
            B.lathe([(0.0092, 0), (0.0088, 0.004), (0.006, 0.0056), (0.001, 0.006)], 12, 'paintS', hexs('#f2ecec'), T(x, y, z))
    B.lathe([(0.0072, 0), (0.0078, 0.001), (0.0078, 0.003), (0.0066, 0.0042), (0.001, 0.0044)], 14, 'white', 1, T(0.05, 0.045, 0)); box(B, -0.008, -0.0006, 0.0041, 0.008, 0.0006, 0.0046, 'feltm', 0.0002, T(0.05, 0.045, 0, rz=0.6))
@item('poultice')
def _(B, hi):
    folded('gauze', 0.13, 0.1, 2, 0.007)(B, hi); B.lump((0.042, 0.034, 0.007), 'honey', hi, 2, 0.3, 1.8, 6, 1, T(z=0.015), base=-0.004)
    for i in range(9): a, r = i * 2.4, 0.007 + 0.0032 * i; M = T(math.cos(a) * r, math.sin(a) * r, 0.0215 - r * 0.08); B.lathe([(0.003, 0), (0.0036, 0.001), (0.0015, 0.003)], 8, 'yolk', 1, M); [B.blade([(0.002 * math.cos(k), 0.002 * math.sin(k), 0.001), (0.007 * math.cos(k), 0.007 * math.sin(k), 0.0012), (0.0095 * math.cos(k), 0.0095 * math.sin(k), 0.0002)], [0.001, 0.002, 0.0008], 'petal', side=(-math.sin(k), math.cos(k), 0), M=M) for k in [TAU * q / 7 for q in range(7)]]

def jerry(B, hi, M, empty=False):
    C = hexs('#4a5a38'); w, d, h = 0.115, 0.055, 0.3; B.lump((w, d, h / 2), 'paint', hi, 3, 0.02, 2, 5, C, M @ T(z=h / 2), fine=0.006, f=lambda q, p: Vector([math.copysign(abs(c) ** 0.17, c) for c in q]))
    for s in (-1, 1):
        for a in ((-0.075, 0.06, 0.075, 0.23), (-0.075, 0.23, 0.075, 0.06)): B.tube([(a[0], s * d * 0.985, a[1]), (0, s * d * 1.02, 0.145), (a[2], s * d * 0.985, a[3])], 0.0085, 'paint', 6, tuple(c * 0.85 for c in C), M)
        B.tube([(x, s * d * 0.98, z) for x, z in ((-0.09, 0.04), (0.09, 0.04), (0.09, 0.255), (-0.09, 0.255), (-0.09, 0.04))], 0.005, 'paint', 5, tuple(c * 0.9 for c in C), M)
    for y in (-0.03, 0, 0.03): B.tube([(-0.075, y, 0.292), (-0.065, y, 0.33), (0.02, y, 0.33), (0.03, y, 0.292)], 0.0075, 'paint', 6, C, M)
    if not empty: B.tube([(0.07, 0, 0.29), (0.09, 0, 0.325)], 0.022, 'paint', 12, C, M); B.tube([(0.089, 0, 0.323), (0.097, 0, 0.338)], 0.026, 'steelD', 12, 1, M)
    else: B.tube([(0.07, 0, 0.29), (0.09, 0, 0.325)], 0.02, 'paint', 12, C, M, cap='hole')
    return M
@item('fuel_can')
def _(B, hi): jerry(B, hi, T()); B.fine = hi; box(B, -0.034, -0.0605, 0.11, 0.034, -0.057, 0.18, 'paint', 0.001, tint=hexs('#d8a018')); box(B, -0.02, -0.0618, 0.13, 0.02, -0.0603, 0.16, 'paint', 0.0005, tint=hexs('#201c14'))
@item('fuel_can_empty')
def _(B, hi): jerry(B, hi, T(-0.14, 0, 0.0555, rx=math.pi / 2, rz=0.0) @ T(rz=0.0), True); B.tube([(0.13, -0.06, 0.007), (0.13, -0.06, 0.02)], 0.026, 'steelD', 14)

@item('spare_tyre')
def _(B, hi):
    R, r = 0.22, 0.062; n = 60 if hi else 34; prof = [(R - 0.085, 0.022), (R - 0.045, 0.004), (R - 0.012, 0.006), (R, 0.022), (R + 0.003, 0.062), (R, 0.102), (R - 0.012, 0.118), (R - 0.045, 0.12), (R - 0.085, 0.102)]
    B.lathe(prof, n, 'rubber', 1, None, wob=lambda a, z: 1 + (0.018 * (1 if math.sin(a * 30 + (z > 0.062) * 3) > 0 else -1) if 0.02 < z < 0.104 and hi else 0))
    B.lathe([(R - 0.083, 0.018), (R - 0.08, 0.106), (R - 0.092, 0.108), (R - 0.1, 0.085), (0.07, 0.07), (0.05, 0.088), (0.03, 0.09), (0.028, 0.06)], n // 2, 'steel', 0.85)
    for i in range(5): a = TAU * i / 5; B.lathe([(0.0075, 0.07), (0.0075, 0.088), (0.004, 0.09)], 6, 'steelD', 1, T(math.cos(a) * 0.058, math.sin(a) * 0.058, 0.002))
    for i in range(8): a = TAU * i / 8 + 0.2; B.lathe([(0.011, 0.0), (0.011, 0.002)], 10, 'hole', 1, T(math.cos(a) * 0.096, math.sin(a) * 0.096, 0.0785, 0, 0))
@item('engine_parts')
def _(B, hi):
    box(B, -0.13, -0.09, 0, 0.13, 0.09, 0.006, 'plank', 0.002); [box(B, *q, 'plank', 0.002) for q in ((-0.13, -0.09, 0, 0.13, -0.082, 0.045), (-0.13, 0.082, 0, 0.13, 0.09, 0.045), (-0.13, -0.09, 0, -0.122, 0.09, 0.045), (0.122, -0.09, 0, 0.13, 0.09, 0.045))]
    M = T(-0.072, 0.03, 0.006); B.lathe([(0.036, 0), (0.038, 0.004), (0.038, 0.07), (0.036, 0.074), (0.02, 0.074), (0.018, 0.06)], 22, 'paintS', hexs('#c46a14'), M, wob=lambda a, z: 1 + (0.03 * math.cos(a * 20) if z > 0.062 else 0)); B.lathe([(0.0385, 0.02), (0.0385, 0.045)], 22, 'paintS', hexs('#ece8dc'), M)
    B.tube([(0.03 + math.cos(a) * (0.055 + 0.008 * math.sin(3 * a)), 0.018 + math.sin(a) * 0.044, 0.022 + 0.012 * math.sin(2 * a)) for a in [TAU * j / 28 for j in range(29)]], 0.0085, 'rubber', 6, squash=1.4)
    for i in range(4):
        N = T(-0.1 + i * 0.03, -0.045, 0.018, ry=math.pi / 2, rz=1.35 + 0.1 * (i % 2)); B.lathe([(0.0045, -0.028), (0.006, -0.027), (0.006, -0.008), (0.0105, -0.007), (0.0105, 0.001), (0.0075, 0.002), (0.0068, 0.018), (0.003, 0.019), (0.003, 0.026)], 6, 'steel', 1, N); B.lathe([(0.0078, 0.0015), (0.0072, 0.017), (0.0045, 0.02)], 12, 'white', 1, N)
    B.sheet(lambda u, v: (0.035 + 0.075 * u, -0.07 + 0.055 * v, 0.012 + 0.003 * math.sin(u * 5)), 6, 4, 'steelD', 0.0015, sc=(0.07, 0.05)); [B.lathe([(0.0095, 0), (0.0095, 0.0012)], 14, 'hole', 1, T(0.052 + i * 0.022, -0.042, 0.0148)) for i in range(3)]
@item('lamp_unit')
def _(B, hi):
    M = T(z=0.0); B.lathe([(0.02, 0.0), (0.03, 0.006), (0.055, 0.028), (0.074, 0.05), (0.08, 0.058), (0.086, 0.06), (0.086, 0.07), (0.078, 0.072), (0.074, 0.062), (0.055, 0.036), (0.02, 0.018), (0.004, 0.016)], 30, 'steel', 1.1, M); B.lathe([(0.008, 0.016), (0.008, 0.026), (0.012, 0.034), (0.01, 0.044), (0.002, 0.047)], 12, 'paintS', hexs('#fff2c0'), M); B.lathe([(0.079, 0.07), (0.07, 0.079), (0.045, 0.087), (0.004, 0.09)], 28, 'glassy', 1, M)
    B.tube(smoothed([(-0.03, 0, 0.008), (-0.075, 0.02, 0.004), (-0.1, -0.02, 0.004), (-0.07, -0.06, 0.004), (-0.03, -0.09, 0.004)]), 0.0032, 'paintS', 5, hexs('#a81c18')); box(B, -0.036, -0.105, 0, -0.018, -0.086, 0.011, 'black', 0.001)
@item('wrench')
def _(B, hi):
    B.sheet(lambda u, v: ((u - 0.5) * 0.24, (v - 0.5) * 0.17, 0.004 + 0.004 * nz(u * 4, v * 4) + 0.002), 16, 10, 'sack', 0.003, sc=(0.24, 0.17)); B.sheet(lambda u, v: (0.12 + math.cos(-1.57 + u * 9) * (0.01 + 0.006 * u), (v - 0.5) * 0.17, 0.017 + math.sin(-1.57 + u * 9) * (0.01 + 0.006 * u)), 26, 3, 'sack', 0.0025, tint=0.85, sc=(0.13, 0.17)); B.tube([(x, -0.03, 0.0125) for x in (-0.115, -0.05, 0.03, 0.1)], 0.013, 'sack', 6, 0.7, squash=0.28)
    for i in range(5):
        s = 1 - i * 0.11; x = -0.095 + i * 0.044; M = T(x, 0, 0.013, rz=0.04 * (-1) ** i); L = 0.066 * s; B.tube([(0, -L, 0), (0, L, 0)], 0.0062 * s, 'steel', 6, 1, M, squash=0.55); c = 0.0125 * s
        B.tube([(math.sin(a) * c, L + c + math.cos(a) * c * -1, 0) for a in [-2.35 + 4.7 * j / 10 for j in range(11)]], 0.0052 * s, 'steel', 6, 1, M, squash=0.75); B.tube([(math.cos(TAU * j / 12) * c * 0.8, -L - c * 0.7 + math.sin(TAU * j / 12) * c * 0.8, 0) for j in range(13)], 0.0044 * s, 'steel', 6, 1, M, squash=0.85)
@item('oar')
def _(B, hi):
    B.tube([(-0.4, 0, 0.017), (-0.29, 0, 0.018), (-0.27, 0, 0.02), (0.1, 0, 0.017), (0.18, 0, 0.0155)], [0.0125, 0.0125, 0.0185, 0.017, 0.014], 'wood', 10, 1.12); B.lathe([(0.0215, 0), (0.0215, 0.05)], 12, 'leather', 0.8, T(-0.12, 0, 0.018, ry=math.pi / 2))
    def f(u, v): w = 0.05 * min(1, 0.28 + 1.5 * u) * (1 - 0.55 * max(0, u - 0.93) / 0.07 * 0.5); y = (v - 0.5) * 2 * w; return (0.16 + 0.26 * u, y, 0.0155 + 0.006 * math.exp(-(y / 0.012) ** 2) * (1 - 0.8 * u) + 0.02 * (abs(v - 0.5) * 2) ** 2 * u * 0.3)
    B.sheet(lambda u, v: f(u, v), 16 if hi else 10, 8, 'wood', 0.009, tint=1.12, sc=(0.06, 0.1))
@item('glass')
def _(B, hi):
    for M in (T(0, 0, 0, rz=0.05), T(0.012, 0.008, 0.007, rz=-0.16)): B.add([(x, y, z) for z in (0, 0.0055) for x, y in ((-0.14, -0.11), (0.14, -0.11), (0.14, 0.11), (-0.14, 0.11))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], 'glassy', 1, M, flat=True)
    for x, y in ((-0.13, -0.1), (0.13, -0.1), (0.13, 0.1), (-0.13, 0.1)): B.lump((0.016, 0.016, 0.0065), 'cork', False, 2, 0.1, 2, 3, 1, T(x, y, 0.006), f=lambda q, p: Vector([math.copysign(abs(c) ** 0.4, c) for c in q]))
@item('leather_quiver')
def _(B, hi):
    M = T(-0.18, 0, 0.044, ry=math.pi / 2, rz=0.08); B.lathe([(0.034, 0.0), (0.04, 0.004), (0.041, 0.02), (0.038, 0.024), (0.043, 0.2), (0.046, 0.3), (0.05, 0.302), (0.05, 0.325), (0.044, 0.327), (0.042, 0.29), (0.004, 0.288)], 20, 'leather', 1, M, wob=lambda a, z: 1 + 0.02 * math.sin(a * 2 + z * 12))
    for z in (0.03, 0.29): B.tube(ring(0.0445 if z > 0.1 else 0.0405, 20, z), 0.003, 'leather', 5, 0.55, M)
    for i in range(5): a, r = i * 2.4, 0.007 + 0.0045 * i; x, y = math.cos(a) * r, math.sin(a) * r; e = 0.39 + 0.012 * (i % 3); B.tube([(x, y, 0.2), (x * 1.1, y * 1.1, e)], 0.0034, 'wood', 6, 1.05, M); [B.sheet(lambda u, v, k=k: (x * 1.1 + math.cos(a + k) * 0.0145 * v * (1 if u > 0.25 else u * 4), y * 1.1 + math.sin(a + k) * 0.0145 * v * (1 if u > 0.25 else u * 4), e - 0.055 + 0.05 * u), 4, 1, 'vane', M=M, tint=1 if i % 2 else (0.75, 0.25, 0.18)) for k in (0, 2.1, 4.2)]
    B.tube(smoothed([(-0.14, 0.04, 0.03), (-0.08, 0.1, 0.007), (0.02, 0.105, 0.007), (0.1, 0.08, 0.007), (0.12, 0.05, 0.03)]), 0.013, 'leather', 6, 0.7, squash=0.3)


# ---------- rugs, rolled up with their end open, their pattern as it is laid (textures.js) ----------
def rug_col(kind):
    def dia(u, v, x, y, rx, ry): return abs(u - x) / rx + abs(v - y) / ry < 1
    def f(u, v):   # u across 0..128, v along 0..128
        if kind == 'alfombra':
            if min(u, 128 - u, v, 128 - v) < 10: return '#7e3030'
            if 17 < min(u, 128 - u, v, 128 - v) < 21: return '#e8c070'
            return '#7e3030' if dia(u, v, 64, 64, 15, 15) else '#e8c070' if dia(u, v, 64, 64, 31, 31) else '#b8503e'
        if kind == 'persa':
            for x, y in ((11, 16), (117, 16), (11, 112), (117, 112)):
                if dia(u, v, x, y, 10, 12): return '#c84a3a'
            for q, c in (((7, 9), '#e8b040'), ((16, 20), '#2a3a6a'), ((24, 30), '#f0e0b0'), ((34, 42), '#c84a3a')):
                if dia(u, v, 64, 64, *q): return c
            e = min(u, 128 - u, v - 5, 123 - v); return '#8a2a2a' if e < 8 else '#f0e0b0' if e < 11 else '#5a6aa0' if nz(u * 0.45, v * 0.45) > 0.33 else '#2a3a6a'
        if kind == 'rayas':
            C = ['#c8643a', '#e8c060', '#3a6a8a', '#f0e8d8', '#6a8a4a', '#a8442a', '#e8c060', '#3a6a8a']; y, i = 5, 0
            while True:
                h = [14, 6, 10, 4, 12, 6][i % 6]
                if v < y + h: return C[(i + 3) % 8] if h >= 10 and dia((u - 4) % 12, v, 6, y + h / 2, 4, h / 2 - 1) else C[i % 8]
                y += h; i += 1
        if kind == 'rombos':
            if min(u, 128 - u, v - 5, 123 - v) < 7: return '#3a2a24'
            i, j = round((u - 22) / 28), round((v - 24) / 20); x, y = 22 + i * 28, 24 + j * 20; c = '#a8442a' if (i + j) % 2 else '#3a6a3a'
            return c if dia(u, v, x, y, 3, 2) or (dia(u, v, x, y, 12, 9) and not dia(u, v, x, y, 7, 5)) else '#e8dcc0'
        return ['#8a6a4a', '#c8a070', '#6a8a9a', '#a85a4a', '#e8d0a0', '#6a8a4a', '#c8a070', '#8a6a4a'][min(7, int((62 - min(61.9, math.hypot(u - 64, v - 64))) / 7.6))]
    return f
def rug(kind):
    f = rug_col(kind)
    def g(B, hi):
        W, R, turns = 0.4, 0.05, 2.6; lay = 0.15   # (its last stretch lying open)
        def at(u, v):
            x = (v - 0.5) * W; q = u / 0.72
            if q < 1: a = (q - 1) * TAU * turns; r = 0.013 + (R - 0.013) * q; return (x, math.sin(a) * r, R + 0.004 - math.cos(a) * r)
            t = (q - 1) / (1 / 0.72 - 1); return (x, t * lay, 0.004 + 0.006 * math.sin(t * 5) * t + 0.0025 * nz(v * 5, t * 4))
        nx, ny = (330, 110) if hi else (64, 6); b = len(B.v); B.sheet(at, nx, ny, 'weave', 0.007, sc=(1.0, W)); N = (nx + 1) * (ny + 1)
        for i in range(2 * N):
            j = i % N; u, v = (j % (nx + 1)) / nx, (j // (nx + 1)) / ny; c = hexs(f(v * 128, 128 * min(0.999, u * 1.0))); B.tint[b + i] = c if i < N else tuple(q * 0.45 + 0.08 for q in c)
        if kind != 'trenzada':
            for i in range(30 if not hi else 60): x = ((i + 0.5) / (30 if not hi else 60) - 0.5) * W; B.tube([(x, lay, 0.0035), (x + B.R.uniform(-0.004, 0.004), lay + 0.02, 0.002)], [0.0022, 0.0014], 'gauze', 4, 0.95)
        for x in (-0.11, 0.11): B.tube([(x, math.cos(TAU * j / 18) * (R + 0.0075), R + 0.004 + math.sin(TAU * j / 18) * (R + 0.0075)) for j in range(19)], 0.004, 'ropem', 5)
    return g
for k in ('alfombra', 'persa', 'rayas', 'rombos', 'trenzada'): item(k if k == 'alfombra' else 'alfombra_' + k)(rug(k))


# ---------- the caught insects: each in a jar with a cloth over its mouth ----------
def jar(B, hi, sprig=True):
    B.lathe([(0.036, 0), (0.041, 0.004), (0.042, 0.075), (0.036, 0.086), (0.033, 0.09), (0.035, 0.096)], 24, 'glassy'); turn(B, [(0.0375, 0.09), (0.0385, 0.0915), (0.0385, 0.1005), (0.0365, 0.102), (0.031, 0.102), (0.0305, 0.1005)], 26, 'brass', 0.95); B.lathe([(0.031, 0.1), (0.031, 0.1015), (0.002, 0.1015)], 20, 'glassy'); B.tube(ring(0.0385, 20, 0.0925), 0.0024, 'ropem', 5)
    B.lathe([(0.036, 0.0035), (0.0375, 0.008), (0.02, 0.0105), (0.002, 0.011)], 16, 'soil')
    if sprig:
        B.tube([(0.012, 0.012, 0.008), (0.016, 0.014, 0.035), (0.008, 0.018, 0.062)], [0.0018, 0.0014, 0.0008], 'stem', 5)
        for z, a, l in ((0.024, 2.6, 0.022), (0.036, 0.4, 0.018), (0.05, 3.2, 0.018), (0.06, 1.4, 0.014)): d = Vector((math.cos(a), math.sin(a), 0.45)); o = Vector((0.014 - z * 0.05, 0.015, z)); B.blade([o, o + d * l * 0.5, o + d * l + Vector((0, 0, -0.004))], [0.001, 0.005, 0.0008], 'leafg', side=(-math.sin(a), math.cos(a), 0))
def bug(name):
    def d(f): ITEMS[name] = lambda B, hi: (jar(B, hi, True), f(B, hi, T(-0.006, -0.008, 0.013, s=1.0))); return f
    return d
def legs(B, M, L, y, z, c, xs=(-0.006, 0, 0.007), r=0.0006):
    for x in xs:
        for s in (-1, 1): B.tube([(x, s * y, z), (x * 1.5, s * (y + L * 0.55), z + L * 0.35), (x * 2.1, s * (y + L), -0.001)], r, 'chitin', 4, c, M)
def wing(B, M, P, col, side=1):
    """A painted wing: P its outline from the root, laid out to a side; col(u, v)."""
    b = len(B.v); k = 26 if B.fine else 8; O = smooth(P, 6); n = len(O)
    def f(u, v): i = v * (n / 2 - 1); a, c = O[int(i)], O[(n - 1 - int(i)) % n]; return ((a[0] + (c[0] - a[0]) * u), side * (a[1] + (c[1] - a[1]) * u), 0.0)
    B.sheet(f, k, k, 'petal', M=M, sc=(0.03, 0.03)); W = k + 1
    for i in range(b, len(B.v)): j = i - b; B.tint[i] = col((j % W) / k, (j // W) / k)
def flyer(name, body, col, up=0.55, s=1.0, feather=False):
    @bug(name)
    def _(B, hi, M):
        B.fine = hi; M = T(-0.004, -0.006, 0.036, rx=0.15, ry=-0.35, rz=0.5, s=s); bc = hexs(body)
        B.tube([(-0.013, 0, 0), (-0.006, 0, 0.001), (0.0, 0, 0.001), (0.005, 0, 0.002), (0.008, 0, 0.002), (0.0105, 0, 0.001)], [0.0008, 0.0024, 0.0022, 0.0028, 0.002, 0.0012], 'chitin' if not feather else 'feltm', 7, bc, M)
        for q in (-1, 1): N = M @ T(0.002, 0, 0.002, rx=q * up); wing(B, N, [(0.004, 0.001), (0.014, 0.012), (0.015, 0.023), (0.007, 0.022), (0.0, 0.012), (-0.001, 0.002)], lambda u, v: col(u, v, 0), q); wing(B, N @ T(z=-0.0006), [(0.0, 0.001), (0.0, 0.013), (-0.006, 0.019), (-0.013, 0.014), (-0.011, 0.006), (-0.004, 0.001)], lambda u, v: col(u, v, 1), q); B.tube([(0.0105, 0, 0.002), (0.017, q * 0.004, 0.006), (0.02, q * 0.007, 0.0075)], [0.0004, 0.0004, 0.0008], 'chitin', 4, bc, M)
flyer('mariposa', '#3a2c14', lambda u, v, w: hexs('#241a10') if min(u, 1 - u, v * 1.4, (1 - v) * 0.9) < 0.1 or (abs((v * 5) % 1 - 0.5) < 0.05) else hexs('#e8902c') if w and v > 0.6 else hexs('#ffd63a'), s=1.25)
flyer('polilla', '#a8967a', lambda u, v, w: hexs('#7a6a50') if abs(math.sin(v * 14 + 2 * u)) < 0.22 else hexs('#3c3024') if (u - 0.5) ** 2 + (v - 0.55) ** 2 < 0.012 else hexs('#cdbd9c'), 0.12, 1.2, True)
@bug('mariquita')
def _(B, hi, M):
    M = M @ T(s=1.25); r = hexs('#c81c18'); k = hexs('#121012'); B.lump((0.0105, 0.0088, 0.0072), 'chitin', hi, 3, 0, 1, 1, r, M @ T(z=0.0025), fine=0, base=-0.001); B.lump((0.0046, 0.0062, 0.0045), 'chitin', hi, 2, 0, 1, 1, k, M @ T(0.0088, 0, 0.0032), fine=0); B.lump((0.0025, 0.0032, 0.0025), 'chitin', False, 2, 0, 1, 1, k, M @ T(0.0128, 0, 0.0028), fine=0); B.tube([(0.007, 0, 0.0083), (0.0, 0, 0.0099), (-0.0095, 0, 0.0052)], 0.0004, 'chitin', 4, k, M)
    for x, y in ((0.0045, 0.0045), (-0.002, 0.0055), (-0.006, 0.0028), (0.0008, 0.0024)):
        for s in (-1, 1): z = 0.0072 * math.sqrt(max(0, 1 - (x / 0.0105) ** 2 - (y / 0.0088) ** 2)) + 0.0025; B.lump((0.0017, 0.0017, 0.0007), 'chitin', False, 2, 0, 1, 1, k, M @ T(x, s * y, z - 0.0002), fine=0)
    legs(B, M, 0.006, 0.006, 0.002, k)
@bug('escarabajo')
def _(B, hi, M):
    M = M @ T(s=1.3); c = hexs('#2c4c82'); k = hexs('#10182a')
    for s in (-1, 1): B.lump((0.0125, 0.0052, 0.0062), 'chitin', hi, 3, 0, 1, 1, c, M @ T(-0.003, s * 0.0042, 0.004), fine=0, base=-0.002, f=lambda q, p: q * (1 + 0.02 * math.sin(p.y * 22)))
    B.lump((0.0055, 0.0075, 0.0052), 'chitin', hi, 2, 0, 1, 1, tuple(q * 0.7 for q in c), M @ T(0.0105, 0, 0.004), fine=0); B.lump((0.0036, 0.0045, 0.0032), 'chitin', False, 2, 0, 1, 1, k, M @ T(0.0165, 0, 0.003), fine=0); legs(B, M, 0.009, 0.006, 0.003, k, (-0.009, 0, 0.01), 0.0009)
    for s in (-1, 1): B.tube([(0.019, s * 0.002, 0.003), (0.0235, s * 0.0045, 0.004), (0.026, s * 0.0022, 0.0042)], [0.0012, 0.001, 0.0003], 'chitin', 5, k, M)
def hopper(name, c, s, ant):
    @bug(name)
    def _(B, hi, M):
        M = M @ T(-0.004, 0, 0.0035, ry=-0.16, s=s); k = hexs(c); d = tuple(q * 0.6 for q in k)
        B.tube([(-0.019, 0, 0.0005), (-0.012, 0, 0.002), (0.0, 0, 0.0032), (0.007, 0, 0.0038), (0.0125, 0, 0.0035), (0.016, 0, 0.002)], [0.001, 0.003, 0.0038, 0.0044, 0.0042, 0.0022], 'chitin', 9, k, M, squash=1.2)
        for q in (-1, 1): B.blade([(0.006, q * 0.0032, 0.0062), (-0.008, q * 0.0036, 0.0058), (-0.022, q * 0.0018, 0.0042)], [0.0024, 0.0034, 0.001], 'petal', side=(0, q, -0.8), tint=d, M=M); B.tube([(-0.002, q * 0.004, 0.002), (-0.013, q * 0.0085, 0.0145)], [0.0024, 0.0009], 'chitin', 6, k, M); B.tube([(-0.013, q * 0.0085, 0.0145), (-0.021, q * 0.0095, -0.002), (-0.025, q * 0.01, -0.0025)], 0.0007, 'chitin', 4, d, M); B.lump((0.0013, 0.0009, 0.0015), 'chitin', False, 2, 0, 1, 1, hexs('#141210'), M @ T(0.0135, q * 0.0036, 0.0052), fine=0); B.tube([(0.0145, q * 0.0014, 0.005), (0.014 + ant * 0.6, q * 0.004, 0.011), (0.014 + ant, q * 0.007, 0.0105)], 0.0003, 'chitin', 3, d, M)
        legs(B, M, 0.006, 0.0035, 0.002, d, (0.002, 0.009), 0.0006)
hopper('saltamontes', '#6ab03c', 1.35, 0.009); hopper('grillo', '#3c2818', 1.15, 0.018)
@bug('libelula')
def _(B, hi, M):
    B.fine = hi; M = T(-0.002, -0.004, 0.04, ry=-0.5, rz=0.6, s=1.35); c = hexs('#2c9ccc'); k = hexs('#16303c')
    B.tube([(-0.031, 0, 0), (-0.028, 0, 0), (-0.016, 0, 0.0005), (-0.004, 0, 0.001), (0.0, 0, 0.0015), (0.005, 0, 0.002), (0.008, 0, 0.0018)], [0.0012, 0.0016, 0.0011, 0.0016, 0.0032, 0.0034, 0.0015], 'chitin', 8, c, M); [B.tube([(x, 0, 0.0002), (x - 0.0009, 0, 0.0002)], 0.00165, 'chitin', 7, k, M) for x in (-0.025, -0.02, -0.015, -0.01)]
    for s in (-1, 1): B.lump((0.0024, 0.0023, 0.0025), 'chitin', False, 2, 0, 1, 1, hexs('#1c6a5a'), M @ T(0.0098, s * 0.0019, 0.0024), fine=0); [wing(B, M @ T(x, 0, 0.0035, rx=s * 0.12, rz=s * a), [(0.002, 0.001), (0.0032, 0.012), (0.0026, 0.026), (-0.001, 0.0275), (-0.0036, 0.016), (-0.002, 0.002)], lambda u, v: hexs('#6a8a90') if abs((v * 7) % 1 - 0.5) < 0.06 or min(u, 1 - u) < 0.08 else hexs('#d4eaf0'), s) for x, a in ((0.003, -0.18), (-0.001, 0.2))]
@bug('luciernaga')
def _(B, hi, M):
    M = M @ T(s=1.35); k = hexs('#2c1c12')
    for s in (-1, 1): B.lump((0.0115, 0.0034, 0.0032), 'chitin', hi, 2, 0, 1, 1, k, M @ T(-0.001, s * 0.0026, 0.0042, ry=-0.1), fine=0)
    B.lump((0.0062, 0.0042, 0.003), 'paintS', hi, 2, 0, 1, 1, hexs('#e8f860'), M @ T(-0.0105, 0, 0.0022), fine=0); B.lump((0.0042, 0.0052, 0.0028), 'chitin', False, 2, 0, 1, 1, hexs('#b8442c'), M @ T(0.0105, 0, 0.004), fine=0); B.lump((0.0022, 0.0026, 0.0022), 'chitin', False, 2, 0, 1, 1, k, M @ T(0.0142, 0, 0.0034), fine=0); legs(B, M, 0.006, 0.003, 0.002, k)


if __name__ == '__main__':
    import clothes   # (it puts the clothes in this file's list, read again as a module)
    drops.main(clothes.ITEMS, 'gear', 186)
