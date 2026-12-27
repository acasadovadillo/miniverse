"""monsters.py: the night's creatures, modelled and baked: three zombies (made from the game's own MakeHuman people, CC0), a
skeleton (modelled here bone by bone) and a bat. Read by src/three/monsters3d.js.

  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 \\
      --python tools/blender/monsters.py -- SRCDIR OUTDIR [--only id,id]

SRCDIR holds the people as the game builds them (a JSON and its .bin and .png files per person: their parts, weights and bones).
It writes OUTDIR/monsters.bin and OUTDIR/monsters.webp. Everything is worked out in the game's axes (y up, z forward).
"""
import bpy
import json
import math
import os
import random
import struct
import sys
import time

import numpy as np
from mathutils import Vector, noise

TAU = math.tau
BONES = ['body', 'spine', 'torso', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'legL', 'shinL', 'footL', 'toeL',
         'clavR', 'armR', 'foreR', 'handR', 'legR', 'shinR', 'footR', 'toeR']
BI = {n: i for i, n in enumerate(BONES)}
PX = 768


def lin(h):
    h = h.lstrip('#'); return [((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))]


# ---------- the mesh being put together: its points, faces, weights, and what the materials read ----------
class Mesh:
    def __init__(s):
        s.v, s.f, s.m, s.uv, s.w = [], [], [], [], []   # points, faces, material of each, uv per point, weights per point (dict bone → w)
        s.tint, s.wound, s.blood, s.dirt = [], [], [], []
        s.piece, s.want = [], []   # which piece each face is of, and the faces each piece is to be left with (None: as it is)

    def add(s, V, F, m, W, tint=(1, 1, 1), uv=None, wound=None, blood=None, dirt=None, want=None):
        s.piece += [len(s.want)] * len(F); s.want.append(want); b = len(s.v); n = len(V); s.v += [tuple(p) for p in V]; s.f += [tuple(i + b for i in f) for f in F]; s.m += [m] * len(F)
        s.uv += [tuple(q) for q in uv] if uv is not None else [(0, 0)] * n
        s.w += [W] * n if isinstance(W, dict) else list(W)
        s.tint += list(tint) if hasattr(tint[0], '__len__') else [tuple(tint)] * n
        for a, x in ((s.wound, wound), (s.blood, blood), (s.dirt, dirt)): a += [0.0] * n if x is None else [float(q) for q in x]
        return b


# ---------- materials: emission only (baked), out of the attributes loc, tint, wound, blood and dirt ----------
MATS = {}


class Nodes:
    """A small helper to write a material's nodes as sums."""
    def __init__(s, name):
        s.mat = bpy.data.materials.new(name); s.mat.use_nodes = True; s.N, s.L = s.mat.node_tree.nodes, s.mat.node_tree.links; s.N.clear(); MATS[name] = s.mat
        s.loc = s.attr('loc').outputs['Vector']

    def attr(s, n): a = s.N.new('ShaderNodeAttribute'); a.attribute_name = n; return a
    def val(s, n): return s.attr(n).outputs['Fac']

    def noise(s, scale, detail=5, rough=0.6, stretch=(1, 1, 1), seed=0.0, distort=0.0):
        mp = s.N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; mp.inputs['Location'].default_value = (seed, seed * 1.7, seed * 0.6); s.L.new(s.loc, mp.inputs['Vector'])
        t = s.N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; t.inputs['Roughness'].default_value = rough; t.inputs['Distortion'].default_value = distort; s.L.new(mp.outputs[0], t.inputs['Vector'])
        return t.outputs[0]

    def vor(s, scale, feature='F1', warp=0.0):
        v = s.N.new('ShaderNodeTexVoronoi'); v.feature = feature; v.inputs['Scale'].default_value = scale; src = s.loc
        if warp:
            n = s.N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale * 0.8; s.L.new(s.loc, n.inputs['Vector'])
            k = s.N.new('ShaderNodeVectorMath'); k.operation = 'SCALE'; k.inputs['Scale'].default_value = warp; s.L.new(n.outputs['Color'], k.inputs[0])
            a = s.N.new('ShaderNodeVectorMath'); a.operation = 'ADD'; s.L.new(s.loc, a.inputs[0]); s.L.new(k.outputs[0], a.inputs[1]); src = a.outputs[0]
        s.L.new(src, v.inputs['Vector']); return v.outputs['Distance']

    def step(s, x, a, b):   # 0 under a, 1 over b (a > b: the other way)
        r = s.N.new('ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; inv = a > b
        r.inputs['From Min'].default_value = min(a, b); r.inputs['From Max'].default_value = max(a, b)
        if inv: r.inputs['To Min'].default_value = 1; r.inputs['To Max'].default_value = 0
        s.L.new(x, r.inputs[0]); return r.outputs[0]

    def math(s, op, a, b):
        m = s.N.new('ShaderNodeMath'); m.operation = op
        for i, q in enumerate((a, b)):
            if isinstance(q, (int, float)): m.inputs[i].default_value = q
            else: s.L.new(q, m.inputs[i])
        return m.outputs[0]

    def col(s, c): r = s.N.new('ShaderNodeRGB'); r.outputs[0].default_value = (*(lin(c) if isinstance(c, str) else c), 1); return r.outputs[0]

    def mix(s, a, b, k, mode='MIX'):
        m = s.N.new('ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = mode
        if isinstance(k, (int, float)): m.inputs[0].default_value = k
        else: s.L.new(k, m.inputs[0])
        s.L.new(s.col(a) if isinstance(a, (str, tuple)) else a, m.inputs[6]); s.L.new(s.col(b) if isinstance(b, (str, tuple)) else b, m.inputs[7]); return m.outputs[2]

    def tint(s, a): return s.mix(a, s.attr('tint').outputs['Color'], 1.0, 'MULTIPLY')

    def image(s, path, sat=1.0, val=1.0, flip=False):
        t = s.N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); t.extension = 'REPEAT'; u = s.N.new('ShaderNodeUVMap'); u.uv_map = 'src'; s.L.new(u.outputs[0], t.inputs[0])
        h = s.N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; h.inputs['Value'].default_value = val; s.L.new(t.outputs[0], h.inputs['Color']); return h.outputs[0]

    def gore(s, c, wounds=True):
        """Raw wounds, and dried blood that has run down, over a colour."""
        if wounds:
            w = s.math('ADD', s.val('wound'), s.math('MULTIPLY', s.math('SUBTRACT', s.noise(70, 6, 0.65, seed=3), 0.5), 0.9))
            fl = s.mix('#3c0a08', '#8c2a20', s.noise(160, 5, 0.6)); fl = s.mix(fl, '#c09a7c', s.math('MULTIPLY', s.step(s.noise(90, 4, 0.5, (1, 0.3, 1), 9), 0.6, 0.68), 0.6))
            c = s.mix(c, '#2a100e', s.math('MULTIPLY', s.step(w, 0.32, 0.5), 0.75)); c = s.mix(c, fl, s.step(w, 0.5, 0.58))
        b = s.math('ADD', s.val('blood'), s.math('MULTIPLY', s.math('SUBTRACT', s.noise(26, 6, 0.62, (1, 0.35, 1), 5), 0.5), 1.5))
        return s.mix(c, s.mix('#1c0504', '#4a0d09', s.noise(50, 4, 0.6, seed=2)), s.math('MULTIPLY', s.step(b, 0.44, 0.62), 0.9))

    def out(s, c): e = s.N.new('ShaderNodeEmission'); s.L.new(c, e.inputs[0]); o = s.N.new('ShaderNodeOutputMaterial'); s.L.new(e.outputs[0], o.inputs[0])


def skin_material(name, png, pal, seed):
    """Dead skin: the person's own, drained of colour, livid and rotten in patches, with its veins showing."""
    n = Nodes(name); base = n.image(png, 0.42, 1.0); c = n.mix(base, pal[0], 1.0, 'MULTIPLY')
    c = n.mix(c, pal[1], n.math('MULTIPLY', n.step(n.noise(13, 6, 0.62, seed=seed), 0.46, 0.68), 0.62))
    c = n.mix(c, pal[2], n.math('MULTIPLY', n.step(n.noise(24, 7, 0.68, seed=seed + 4), 0.54, 0.68), 0.72))
    ve = n.math('MULTIPLY', n.step(n.vor(24, 'DISTANCE_TO_EDGE', 0.045), 0.035, 0.0), n.step(n.noise(9, 3, 0.5, seed=seed + 8), 0.42, 0.62)); c = n.mix(c, '#2c3438', n.math('MULTIPLY', ve, 0.6))
    c = n.mix(c, '#efe4cc', n.math('MULTIPLY', n.step(n.noise(120, 4, 0.7, seed=seed + 1), 0.6, 0.74), 0.16))
    c = n.mix(c, '#17110d', n.math('MULTIPLY', n.val('dirt'), 0.86)); n.out(n.gore(c))


def common_materials():
    n = Nodes('cloth'); w = n.vor(330); c = n.tint(n.mix('#7c7c7c', '#ffffff', n.step(w, 0.0, 0.75))); c = n.mix(c, n.mix(c, '#4a4234', 0.55), n.step(n.noise(7, 6, 0.65, seed=2), 0.42, 0.66))
    d = n.math('ADD', n.val('dirt'), n.math('MULTIPLY', n.math('SUBTRACT', n.noise(18, 7, 0.68), 0.5), 1.3)); c = n.mix(c, '#241a11', n.math('MULTIPLY', n.step(d, 0.25, 0.85), 0.82))
    h = n.noise(17, 5, 0.6, (1, 0.6, 1), 11); c = n.mix(c, '#0f0b08', n.math('MULTIPLY', n.step(h, 0.675, 0.69), 0.75)); c = n.mix(c, '#5c5a48', n.step(h, 0.695, 0.705)); n.out(n.gore(c, False))
    n = Nodes('leather'); c = n.tint(n.mix('#5a5a5a', '#ffffff', n.noise(40, 8, 0.7))); d = n.math('ADD', n.val('dirt'), n.math('MULTIPLY', n.math('SUBTRACT', n.noise(22, 7, 0.7), 0.5), 1.4)); n.out(n.mix(c, '#4a3a28', n.math('MULTIPLY', n.step(d, 0.3, 0.8), 0.8)))
    n = Nodes('hair'); n.out(n.tint(n.mix('#3c3c3c', '#ffffff', n.noise(150, 6, 0.7, (1, 0.08, 1)))))
    n = Nodes('tooth'); c = n.tint(n.mix('#6a5a38', '#d8c89c', n.noise(120, 6, 0.6, (1, 0.4, 1)))); n.out(n.gore(c, False))
    # Old bone: yellowed, stained by the earth it lay in, with cracks and pits, and moss where it is damp
    n = Nodes('bone'); c = n.mix('#a8956c', '#e2d6b6', n.step(n.noise(16, 8, 0.68), 0.3, 0.62)); c = n.mix(c, '#6e5636', n.math('MULTIPLY', n.step(n.noise(11, 8, 0.7, seed=6), 0.5, 0.72), 0.8))
    cr = n.math('MULTIPLY', n.step(n.vor(38, 'DISTANCE_TO_EDGE', 0.05), 0.028, 0.0), n.step(n.noise(14, 3, 0.5, seed=8), 0.5, 0.62)); c = n.mix(c, '#33261a', n.math('MULTIPLY', cr, 0.8))
    c = n.mix(c, '#3a2c1c', n.math('MULTIPLY', n.step(n.noise(190, 4, 0.7, seed=1), 0.6, 0.7), 0.5)); c = n.mix(c, '#4a5228', n.math('MULTIPLY', n.step(n.noise(19, 7, 0.7, seed=15), 0.6, 0.72), 0.55))
    c = n.mix(c, '#241a10', n.math('MULTIPLY', n.val('dirt'), 0.85)); n.out(n.tint(c))
    n = Nodes('fur'); n.out(n.tint(n.mix('#4a4a4a', '#ffffff', n.noise(260, 6, 0.72, (1, 0.3, 1)))))
    n = Nodes('membrane'); c = n.mix('#2c2220', '#5a443c', n.noise(30, 7, 0.65)); ve = n.step(n.vor(34, 'DISTANCE_TO_EDGE', 0.04), 0.05, 0.0); n.out(n.tint(n.mix(c, '#7c564a', n.math('MULTIPLY', ve, 0.45))))
    n = Nodes('plain'); n.out(n.attr('tint').outputs['Color'])


# ---------- implicit shapes: distances, joined softly, turned into a surface (surface nets) ----------
def V3(*a): return np.array(a, np.float64)
def ell(P, c, r):   # (a fair guess of the distance to an ellipsoid)
    r = np.asarray(r, float); q = P - np.asarray(c, float); k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1); return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())
def cap(P, a, b, ra, rb=None, flat=None):
    a, b = np.asarray(a, float), np.asarray(b, float); rb = ra if rb is None else rb; d = b - a; t = np.clip(((P - a) @ d) / max(d @ d, 1e-12), 0, 1); q = P - a - t[:, None] * d
    if flat is not None: ax, k = flat; ax = np.asarray(ax, float); ax = ax / np.linalg.norm(ax); q = q + (q @ ax)[:, None] * ax * (k - 1)
    return np.linalg.norm(q, axis=1) - (ra + (rb - ra) * t)
def su(k, *D):
    d = D[0]
    for e in D[1:]: h = np.clip(0.5 + 0.5 * (e - d) / k, 0, 1); d = e * (1 - h) + d * h - k * h * (1 - h)
    return d
def cut(d, e, k): h = np.clip(0.5 - 0.5 * (d + e) / k, 0, 1); return d * (1 - h) - e * h + k * h * (1 - h)
def both(d, e, k): return -su(k, -d, -e)
def chain(P, pts, rs, k=None, flat=None):
    d = None
    for i in range(len(pts) - 1): e = cap(P, pts[i], pts[i + 1], rs[i], rs[i + 1], flat); d = e if d is None else (np.minimum(d, e) if k is None else su(k, d, e))
    return d


def nets(f, lo, hi, h):
    lo, hi = np.asarray(lo, float), np.asarray(hi, float); n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([f(G[i:i + 200000]) for i in range(0, len(G), 200000)]).reshape(n); S = D < 0
    C = sum(S[i:n[0] - 1 + i, j:n[1] - 1 + j, k:n[2] - 1 + k].astype(int) for i in (0, 1) for j in (0, 1) for k in (0, 1)); cells = (C > 0) & (C < 8)
    idx = -np.ones(cells.shape, int); idx[cells] = np.arange(cells.sum()); I = np.argwhere(cells); acc, cnt = np.zeros((len(I), 3)), np.zeros(len(I))
    for a in range(3):
        for u in (0, 1):
            for v in (0, 1):
                o = [0, 0, 0]; o[(a + 1) % 3], o[(a + 2) % 3] = u, v; p = I + o; q = p.copy(); q[:, a] += 1; d0, d1 = D[tuple(p.T)], D[tuple(q.T)]; m = (d0 < 0) != (d1 < 0); t = np.where(m, d0 / np.where(m, d0 - d1, 1), 0)
                x = p.astype(float); x[:, a] += t; acc[m] += x[m]; cnt[m] += 1
    V = lo + acc / cnt[:, None] * h; F = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3; s0 = np.moveaxis(S, (a, b, c), (0, 1, 2)); id2 = np.moveaxis(idx, (a, b, c), (0, 1, 2)); A, B = s0[:-1, 1:-1, 1:-1], s0[1:, 1:-1, 1:-1]; E = np.argwhere(A != B)
        if not len(E): continue
        i, j, k = E.T; q = np.stack([id2[i, j, k], id2[i, j + 1, k], id2[i, j + 1, k + 1], id2[i, j, k + 1]], 1); rev = ~A[tuple(E.T)]; q[rev] = q[rev][:, ::-1]; F.append(q)
    return V, np.concatenate(F)


def reduce(V, F, tris):
    """Fewer faces, as evenly as the shape lets."""
    me = bpy.data.meshes.new('r'); me.from_pydata([tuple(v) for v in V], [], [tuple(int(i) for i in f) for f in F]); o = bpy.data.objects.new('r', me); bpy.context.collection.objects.link(o); n = sum(len(f) - 2 for f in F)
    if n > tris: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg).to_mesh(); V = [tuple(v.co) for v in e.vertices]; F = [tuple(p.vertices) for p in e.polygons]; bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return V, F


def tube(P, R, n=6, flat=1.0, up=(0, 1, 0), ends=True):
    P = [Vector(p) for p in P]; V, F = [], []; R = R if hasattr(R, '__len__') else [R] * len(P); u0 = Vector(up)
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); x = u0.cross(t); x = x.normalized() if x.length > 1e-4 else Vector((1, 0, 0)); u = t.cross(x).normalized()
        for j in range(n): a = TAU * j / n; V.append(tuple(p + x * math.cos(a) * R[i] * flat + u * math.sin(a) * R[i]))
    for i in range(len(P) - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
    if ends: F.append(tuple(range(n))[::-1]); F.append(tuple((len(P) - 1) * n + j for j in range(n)))
    return V, F
def curve(P, n):   # points along a smooth line through P
    P = [np.asarray(p, float) for p in P]; Q = [2 * P[0] - P[1]] + P + [2 * P[-1] - P[-2]]; out = []
    for i in range(n + 1):
        t = i / n * (len(P) - 1); k = min(int(t), len(P) - 2); t -= k; a, b, c, d = Q[k:k + 4]; out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out
flip = lambda V: [(-p[0], p[1], p[2]) for p in V]
back = lambda F: [tuple(f)[::-1] for f in F]


# ---------- the skeleton ----------
def skeleton(J):
    M = Mesh(); R = random.Random(4)
    def put(V, F, bone, tint=(1, 1, 1), dirt=None, m='bone'): M.add(V, F, m, {BI[bone]: 1.0}, tint, dirt=dirt)
    def pair(V, F, bone, **k):   # (the left one, x+, and its mirror)
        put(V, F, bone + 'L', **k); put(flip(V), back(F), bone + 'R', **k)
    def sdf(f, lo, hi, h, tris): return reduce(*nets(f, lo, hi, h), tris)

    # the skull
    def cranium(P):
        A = np.abs(P[:, 0]); Q = P.copy(); Q[:, 0] = A
        d = su(0.03, ell(P, (0, 1.684, 0.038), (0.0715, 0.07, 0.088)), ell(P, (0, 1.694, 0.082), (0.058, 0.052, 0.052)))
        d = su(0.02, d, ell(P, (0, 1.64, 0.02), (0.048, 0.03, 0.05)))
        d = su(0.010, d, chain(Q, [(0, 1.667, 0.133), (0.024, 1.6715, 0.131), (0.05, 1.664, 0.112)], [0.007, 0.0085, 0.008]))             # the brow
        d = su(0.012, d, cap(Q, (0.052, 1.664, 0.11), (0.052, 1.632, 0.104), 0.0075, 0.010))                                               # the outer edge of the socket
        d = su(0.012, d, chain(Q, [(0.054, 1.63, 0.104), (0.040, 1.622, 0.121), (0.024, 1.612, 0.124)], [0.0105, 0.0105, 0.011]))            # the cheekbone
        d = su(0.006, d, chain(Q, [(0.056, 1.631, 0.1), (0.0675, 1.632, 0.074), (0.066, 1.634, 0.044)], [0.0065, 0.0045, 0.0055]))           # its arch
        d = su(0.014, d, ell(P, (0, 1.605, 0.108), (0.030, 0.027, 0.031)))                                                                  # the upper jaw
        d = su(0.008, d, cap(P, (0, 1.665, 0.133), (0, 1.640, 0.1465), 0.0075, 0.0055))                                                     # the bones of the nose
        d = cut(d, ell(Q, (0.0325, 1.6465, 0.139), (0.0195, 0.0175, 0.034)), 0.006)                                                        # the sockets
        d = cut(d, ell(Q, (0.0055, 1.617, 0.145), (0.0075, 0.0135, 0.026)), 0.003); d = cut(d, ell(P, (0, 1.629, 0.147), (0.0065, 0.011, 0.022)), 0.003)
        d = cut(d, ell(Q, (0.079, 1.650, 0.088), (0.0165, 0.03, 0.032)), 0.012)                                                             # the temples
        d = cut(d, ell(Q, (0.045, 1.598, 0.085), (0.0125, 0.02, 0.03)), 0.008)                                                             # under the cheek
        return d
    V, F = sdf(cranium, (-0.082, 1.565, -0.06), (0.082, 1.765, 0.162), 0.0023, 2300)
    def hollow(p):   # (dark inside the sockets and the nose)
        x, y, z = abs(p[0]), p[1], p[2]; a = 1.15 - math.hypot((x - 0.0325) / 0.0195, (y - 1.6465) / 0.0175); b = 1.15 - math.hypot(x / 0.013, (y - 1.62) / 0.018); return max(0, min(1, max(a * 4 if z < 0.128 else 0, b * 4 if z < 0.137 else 0)))
    put(V, F, 'head', dirt=[hollow(p) for p in V])
    # (the jaw hangs a little: turned about its hinge)
    hinge, op = (1.634, 0.05), math.radians(11)
    def hang(p): y, z = p[1] - hinge[0], p[2] - hinge[1]; return (p[0], hinge[0] + y * math.cos(op) - z * math.sin(op), hinge[1] + y * math.sin(op) + z * math.cos(op))
    def jaw(P):
        Q = P.copy(); Q[:, 0] = np.abs(P[:, 0]); d = chain(Q, [(0.054, 1.632, 0.05), (0.052, 1.602, 0.052), (0.047, 1.571, 0.062)], [0.006, 0.0085, 0.009], 0.008, ((1, 0, 0), 1.7))
        d = su(0.010, d, chain(Q, [(0.047, 1.571, 0.062), (0.036, 1.560, 0.096), (0.018, 1.556, 0.124), (0, 1.555, 0.131)], [0.009, 0.0095, 0.0105, 0.011], 0.008))
        return su(0.008, d, cap(Q, (0.05, 1.6, 0.066), (0.049, 1.624, 0.074), 0.0065, 0.003), ell(P, (0, 1.549, 0.136), (0.016, 0.009, 0.009)))
    V, F = sdf(jaw, (-0.07, 1.53, 0.03), (0.07, 1.645, 0.155), 0.0023, 760); put([hang(p) for p in V], F, 'head')
    for up in (True, False):   # the teeth, along the arch of each jaw
        for i in range(-7, 7):
            if (up and i in (4, -6)) or (not up and i in (-3, 5)): continue   # (some lost)
            a = (i + 0.5) / 7 * 1.35; x, z = math.sin(a) * 0.0275, 0.104 + math.cos(a) * 0.0295; w = 0.0036 if abs(i + 0.5) < 3 else 0.0044; y0, y1 = (1.592, 1.5785) if up else (1.565, 1.577)
            nrm = Vector((math.sin(a), 0, math.cos(a))); tn = Vector((math.cos(a), 0, -math.sin(a))); d = 0.0028 if abs(i + 0.5) < 3 else 0.0042; k = R.uniform(0.8, 1.08); P = []
            for y, s in ((y0, 0.75), (y0 + (y1 - y0) * 0.5 * k, 1.0), (y0 + (y1 - y0) * k, 0.8)):
                for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1)): P.append(tuple(Vector((x, y, z)) + tn * w * s * u + nrm * d * s * v))
            FF = [(j + r * 4, j + r * 4 + 4, (j + 1) % 4 + r * 4 + 4, (j + 1) % 4 + r * 4) for r in range(2) for j in range(4)] + [(8, 11, 10, 9)]
            if not up: P = [hang(p) for p in P]; FF = back(FF)
            put(P, FF, 'head', tint=[(R.uniform(0.75, 1),) * 3] * len(P), m='tooth')

    # the spine: 5 lumbar, 12 thoracic and 7 cervical vertebrae along its curve
    line = curve([(0, 1.02, -0.03), (0, 1.11, -0.020), (0, 1.21, -0.038), (0, 1.34, -0.060), (0, 1.45, -0.045), (0, 1.54, -0.008), (0, 1.615, 0.022)], 200); ln = np.array(line); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ln, axis=0), axis=1))])
    sizes = [0.034 - 0.001 * i for i in range(5)] + [0.027 - 0.0006 * i for i in range(12)] + [0.0175] * 7; k = s[-1] / sum(sizes); at, cen = 0, []
    for i, h in enumerate(sizes):
        h *= k; m = at + h / 2; at += h; p = np.array([np.interp(m, s, ln[:, j]) for j in range(3)]); q = np.array([np.interp(m + 0.004, s, ln[:, j]) for j in range(3)]); t = Vector(q - p).normalized(); cen.append(p)
        r = (0.0235 if i < 5 else 0.0205 - 0.0005 * (i - 5) if i < 17 else 0.0125); fw = Vector((1, 0, 0)).cross(t).normalized(); X = Vector((1, 0, 0)); c = Vector(p); bone = 'body' if p[1] < 1.10 else 'spine' if p[1] < 1.17 else 'torso' if p[1] < 1.50 else 'neck' if p[1] < 1.59 else 'head'; V, F = [], []; n = 8
        for y, w in ((-0.42, 1.0), (-0.3, 1.04), (0, 0.82), (0.3, 1.04), (0.42, 1.0)):
            for j in range(n): a = TAU * j / n; V.append(tuple(c + t * h * y + X * math.cos(a) * r * w + fw * math.sin(a) * r * w * 0.78))
        for a in range(4):
            for j in range(n): F.append((a * n + j, a * n + (j + 1) % n, a * n + n + (j + 1) % n, a * n + n + j))
        F += [tuple(range(n))[::-1], tuple(4 * n + j for j in range(n))]
        fr = Vector((0, 0, 1)); sg = 1 if fw.z > 0 else -1; fw = fw * sg
        if sg * 1 > 0: pass
        put(V, [f[::-1] for f in F] if X.cross(fw * sg).dot(t) < 0 else F, bone)
        ln_, dn = (0.036, 0.35) if i < 5 else (0.040, 1.15 if 7 < i < 14 else 0.75) if i < 17 else (0.020 + 0.003 * (17 <= i < 19), 0.45)   # the spinous process, long and steep at the back of the chest
        a0 = c - fw * r * 0.6; V, F = tube([a0, a0 - fw * ln_ * 0.55 - t * ln_ * 0.4 * dn, a0 - fw * ln_ - t * ln_ * 0.85 * dn], [h * 0.30, h * 0.24, h * 0.17], 5, 0.42 if i < 17 else 0.6); put(V, F, bone)
        tl = 0.036 if i < 5 else 0.030 - 0.0008 * (i - 5) if i < 17 else 0.022
        for sd in (1, -1): b0 = c - fw * r * 0.55; V, F = tube([b0, b0 + X * sd * tl * 0.6 - fw * 0.007, b0 + X * sd * tl - fw * 0.011], [h * 0.24, h * 0.16, h * 0.18], 5, 0.8); put(V, F, bone)

    # the ribs: from each thoracic vertebra (the highest first), out, down and round to the breastbone
    st = lambda y: np.array([0, y, 0.098 + (1.44 - y) * 0.16])
    for i in range(12):
        c = cen[16 - i]; u = i / 11; Wd = 0.062 + 0.080 * math.sin(min(1, (i + 0.6) / 7.2) * math.pi / 2) - 0.010 * max(0, i - 8); drop = 0.045 + 0.062 * math.sin(min(1, i / 8) * math.pi / 2); zc = 0.024; Df = 0.052 + 0.046 * math.sin(min(1, (i + 1) / 6) * math.pi / 2)
        P = [c + (0.016, 0.004, -0.010), c + (0.036, 0.000, -0.026), (Wd * 0.72, c[1] - drop * 0.16, min(c[2] - 0.026, -0.058)), (Wd * 0.98, c[1] - drop * 0.42, -0.022), (Wd * 1.02, c[1] - drop * 0.68, zc + 0.004), (Wd * 0.86, c[1] - drop * 0.9, zc + Df * 0.66)]
        if i < 10: P += [(Wd * 0.60, c[1] - drop * 1.0, zc + Df * 0.92)]
        else: P = P[:6 - (i - 10) * 1 - 0][:5 - (i - 10)]
        n = 15 if i < 10 else 8; C = curve(P, n); r0 = 0.0062 if i else 0.0072; V, F = tube(C, [r0 * (0.95 if j else 1.15) for j in range(n + 1)], 5, 0.55, (0, 1, 0)); pair_t = 'torso'
        put(V, F, pair_t); put(flip(V), back(F), pair_t)
        if i < 10:   # its cartilage, to the breastbone, or up to the one above
            a = C[-1]
            if i < 7: y = 1.425 - i * 0.0225; e = st(y) + (0.013, 0, 0.0); mid = (a + e) / 2 + np.array([0.004, -0.010 - 0.004 * max(0, i - 3), 0.006])
            else: y = 1.283 - (i - 7) * 0.013; e = np.array([0.030 + 0.019 * (i - 7), y - 0.008 * (i - 7), 0.112 - 0.006 * (i - 7)]); mid = (a + e) / 2 + np.array([0.004, -0.012, 0.004])
            V, F = tube(curve([a, mid, e], 5), [0.0058, 0.006, 0.0056, 0.0052, 0.005, 0.005], 5, 0.6); T = [(0.86, 0.82, 0.72)] * len(V); put(V, F, pair_t, tint=T); put(flip(V), back(F), pair_t, tint=T)
    def sternum(P): return su(0.006, cap(P, st(1.438), st(1.405), 0.0215, 0.013, ((0, 0.16, 1), 2.6)), chain(P, [st(1.402), st(1.35), st(1.292)], [0.0115, 0.0145, 0.0125], None, ((0, 0.16, 1), 2.1)), cap(P, st(1.288), st(1.262), 0.006, 0.0035))
    put(*sdf(sternum, (-0.04, 1.24, 0.07), (0.04, 1.475, 0.15), 0.0027, 260), 'torso')

    # the shoulder: collarbone and shoulder blade
    V, F = tube(curve([(0.017, 1.441, 0.099), (0.06, 1.447, 0.102), (0.112, 1.452, 0.072), (0.162, 1.449, 0.026)], 9), [0.0108, 0.0085, 0.0070, 0.0064, 0.0062, 0.0062, 0.0064, 0.0070, 0.0082, 0.0088], 6, 0.85); pair(V, F, 'clav')
    def blade(P):
        T = [np.array(p) for p in ((0.150, 1.428, -0.010), (0.066, 1.436, -0.072), (0.092, 1.290, -0.088))]; n = np.cross(T[1] - T[0], T[2] - T[0]); n /= np.linalg.norm(n); q = P - T[0]; h = q @ n; pr = P - np.outer(h, n); d = None
        for i in range(3): a, b = T[i], T[(i + 1) % 3]; e = np.cross(n, b - a); e /= np.linalg.norm(e); s_ = (pr - a) @ e; e2 = s_ if (T[(i + 2) % 3] - a) @ e < 0 else -s_; d = e2 if d is None else np.maximum(d, e2)
        pl = both(d - 0.004, np.abs(h + 0.35 * np.clip(-d, 0, 0.03) * 0.5) - 0.0024, 0.003)
        pl = su(0.006, pl, chain(P, [T[1], (0.072, 1.36, -0.084), T[2]], [0.0042, 0.0045, 0.006]), cap(P, T[2], (0.148, 1.41, -0.012), 0.0058, 0.0085))
        pl = su(0.007, pl, chain(P, [(0.070, 1.408, -0.084), (0.120, 1.434, -0.064), (0.170, 1.452, -0.020), (0.180, 1.450, 0.012)], [0.0035, 0.0065, 0.0085, 0.0085], None))
        return su(0.006, pl, ell(P, (0.163, 1.412, 0.006), (0.010, 0.019, 0.014)), chain(P, [(0.150, 1.428, 0.004), (0.148, 1.440, 0.026), (0.160, 1.430, 0.042)], [0.007, 0.006, 0.0055]))
    V, F = sdf(blade, (0.045, 1.27, -0.11), (0.2, 1.475, 0.06), 0.003, 560); pair(V, F, 'clav')

    # the pelvis and the sacrum
    def pelvis(P):
        Q = P.copy(); Q[:, 0] = np.abs(P[:, 0])
        sh = np.abs(ell(Q, (0.058, 1.020, 0.005), (0.088, 0.075, 0.078))) - 0.0042; pl = Q @ V3(0.72, 0.55, -0.42) - (0.058 * 0.72 + 1.020 * 0.55 - 0.005 * 0.42) - 0.012   # the wing: a piece of a hollow egg
        d = both(sh, -pl, 0.006); d = both(d, 0.966 - Q[:, 1], 0.012)
        rim = chain(Q, [(0.042, 1.032, -0.063), (0.072, 1.074, -0.046), (0.112, 1.080, -0.008), (0.134, 1.054, 0.034), (0.130, 1.030, 0.050)], [0.010, 0.0088, 0.0092, 0.0088, 0.0092], 0.01)
        d = su(0.012, d, rim, cap(Q, (0.130, 1.028, 0.050), (0.110, 0.975, 0.026), 0.0080, 0.018)); d = su(0.014, d, ell(Q, (0.108, 0.955, 0.004), (0.028, 0.029, 0.029)))
        d = su(0.012, d, chain(Q, [(0.100, 0.960, 0.02), (0.055, 0.944, 0.052), (0.010, 0.930, 0.058)], [0.014, 0.0095, 0.0125], 0.01), chain(Q, [(0.010, 0.926, 0.056), (0.034, 0.895, 0.030), (0.062, 0.872, -0.008)], [0.0105, 0.0080, 0.0135], 0.01), chain(Q, [(0.062, 0.874, -0.010), (0.080, 0.915, -0.022), (0.100, 0.95, -0.010)], [0.0145, 0.013, 0.018], 0.01))
        d = su(0.012, d, cap(Q, (0.045, 1.022, -0.055), (0.090, 0.970, -0.018), 0.013, 0.015)); d = cut(d, ell(Q, (0.137, 0.951, 0.000), (0.024, 0.0235, 0.0235)), 0.004)
        sa = chain(P, [(0, 1.014, -0.044), (0, 0.975, -0.066), (0, 0.935, -0.070), (0, 0.905, -0.052)], [0.021, 0.018, 0.010, 0.005], 0.01, ((0, 0.3, 1), 1.7)); sa = su(0.012, sa, cap(Q, (0.012, 1.008, -0.050), (0.040, 1.008, -0.056), 0.015, 0.012))
        for y in (1.0, 0.98, 0.96): sa = cut(sa, ell(Q, (0.0145, y, -0.082 + (1 - y) * -0.25), (0.0038, 0.0038, 0.016)), 0.002)
        return su(0.005, d, sa)
    V, F = sdf(pelvis, (-0.16, 0.85, -0.105), (0.16, 1.10, 0.085), 0.0035, 1500); put(V, F, 'body')

    # the arm
    def humerus(P):
        d = chain(P, [(0.186, 1.396, 0.018), (0.197, 1.31, 0.021), (0.206, 1.21, 0.019), (0.209, 1.172, 0.019)], [0.0135, 0.0098, 0.0092, 0.0115], 0.01); d = su(0.010, d, ell(P, (0.177, 1.414, 0.012), (0.0215, 0.0215, 0.0215)), ell(P, (0.200, 1.409, 0.024), (0.0125, 0.016, 0.015)))
        return su(0.008, d, cap(P, (0.186, 1.163, 0.017), (0.228, 1.163, 0.021), 0.0105, 0.0100), ell(P, (0.180, 1.171, 0.013), (0.0085, 0.0085, 0.0085)))
    V, F = sdf(humerus, (0.145, 1.14, -0.02), (0.25, 1.445, 0.05), 0.0034, 380); pair(V, F, 'arm')
    def ulna(P): return su(0.008, chain(P, [(0.198, 1.166, 0.000), (0.200, 1.135, 0.006), (0.204, 1.04, 0.013), (0.209, 0.925, 0.022)], [0.0115, 0.0092, 0.0062, 0.0054], 0.006), ell(P, (0.209, 0.922, 0.022), (0.0078, 0.0085, 0.0078)))
    def radius(P): return su(0.007, chain(P, [(0.219, 1.146, 0.024), (0.217, 1.115, 0.026), (0.231, 1.03, 0.030), (0.230, 0.935, 0.036)], [0.0075, 0.0062, 0.0068, 0.0095], 0.006), ell(P, (0.219, 1.149, 0.024), (0.0105, 0.0062, 0.0105)), ell(P, (0.229, 0.922, 0.036), (0.0145, 0.0095, 0.0105)))
    V, F = sdf(ulna, (0.175, 0.9, -0.03), (0.23, 1.195, 0.05), 0.0028, 200); pair(V, F, 'fore'); V, F = sdf(radius, (0.195, 0.9, 0.0), (0.255, 1.17, 0.06), 0.0028, 220); pair(V, F, 'fore')
    # the hand: the wrist's pebbles and the fingers' bones, half closed
    def wrist(P):
        d = None
        for x, y, z, r in ((0.234, 0.906, 0.040, 0.0088), (0.222, 0.905, 0.034, 0.0084), (0.210, 0.906, 0.026, 0.0078), (0.238, 0.892, 0.048, 0.0080), (0.228, 0.890, 0.040, 0.0084), (0.217, 0.891, 0.031, 0.0086), (0.207, 0.892, 0.022, 0.0076)): e = np.linalg.norm(P - V3(x, y, z), axis=1) - r; d = e if d is None else su(0.0022, d, e)
        return d
    V, F = sdf(wrist, (0.19, 0.87, 0.0), (0.26, 0.925, 0.07), 0.0026, 230); pair(V, F, 'hand')
    def phal(a, b, r): a, b = np.asarray(a, float), np.asarray(b, float); V, F = tube([a, a + (b - a) * 0.12, a + (b - a) * 0.5, a + (b - a) * 0.88, b], [r * 0.8, r * 1.12, r * 0.68, r * 1.0, r * 0.7], 5, 1, (1, 0, 0)); pair(V, F, 'hand')
    for k_, (b, m, L) in enumerate((((0.232, 0.882, 0.047), (0.236, 0.822, 0.060), (0.041, 0.026, 0.019)), ((0.226, 0.880, 0.040), (0.229, 0.817, 0.046), (0.045, 0.030, 0.020)), ((0.217, 0.881, 0.031), (0.219, 0.822, 0.031), (0.041, 0.028, 0.019)), ((0.209, 0.883, 0.022), (0.209, 0.831, 0.017), (0.033, 0.021, 0.017)))):
        b, m = np.array(b), np.array(m); phal(b, m, 0.0055 - 0.0004 * k_); d = (m - b) / np.linalg.norm(m - b); p = m; bend_ = 0.30 + 0.06 * k_
        for j, l in enumerate(L):   # (they close towards the thigh, x-, and forward)
            a = bend_ + j * 0.42; ax = V3(-1, 0, 0.05); e = d * math.cos(a) + ax * math.sin(a); e /= np.linalg.norm(e); q = p + e * l; phal(p + e * 0.002, q, (0.0052, 0.0045, 0.0038)[j] - 0.0003 * (k_ == 3)); p = q
    for a, b, r in (((0.237, 0.892, 0.055), (0.232, 0.860, 0.082), 0.0060), ((0.232, 0.858, 0.083), (0.222, 0.832, 0.092), 0.0054), ((0.221, 0.830, 0.092), (0.210, 0.812, 0.093), 0.0044)): phal(a, b, r)

    # the leg
    def femur(P):
        d = chain(P, [(0.142, 0.925, -0.002), (0.139, 0.82, 0.010), (0.126, 0.68, 0.010), (0.112, 0.575, 0.002)], [0.0175, 0.0140, 0.0132, 0.0190], 0.012); d = su(0.012, d, cap(P, (0.140, 0.918, -0.004), (0.110, 0.950, 0.000), 0.0145, 0.0125)); d = su(0.004, d, np.linalg.norm(P - V3(0.104, 0.955, 0.001), axis=1) - 0.0235); d = su(0.012, d, ell(P, (0.151, 0.936, -0.010), (0.015, 0.021, 0.018)))
        return su(0.009, d, ell(P, (0.130, 0.548, -0.004), (0.0165, 0.021, 0.028)), ell(P, (0.084, 0.548, -0.004), (0.0165, 0.021, 0.028)), ell(P, (0.107, 0.560, 0.014), (0.022, 0.018, 0.014)))
    V, F = sdf(femur, (0.05, 0.515, -0.05), (0.18, 0.99, 0.05), 0.0045, 560); pair(V, F, 'leg')
    def tibia(P): return su(0.010, chain(P, [(0.106, 0.505, -0.002), (0.105, 0.44, 0.006), (0.104, 0.28, 0.006), (0.104, 0.115, 0.000)], [0.0200, 0.0145, 0.0112, 0.0150], 0.012), ell(P, (0.107, 0.514, -0.003), (0.0365, 0.013, 0.024)), ell(P, (0.105, 0.478, 0.018), (0.009, 0.013, 0.008)), ell(P, (0.088, 0.093, 0.000), (0.0080, 0.0150, 0.0110)), ell(P, (0.104, 0.103, 0.000), (0.0190, 0.0110, 0.0165)))
    V, F = sdf(tibia, (0.055, 0.07, -0.04), (0.155, 0.535, 0.045), 0.0042, 420); pair(V, F, 'shin')
    V, F = tube(curve([(0.138, 0.495, -0.016), (0.139, 0.46, -0.014), (0.136, 0.28, -0.012), (0.130, 0.12, -0.006), (0.129, 0.080, -0.004)], 10), [0.0095, 0.0085, 0.0062, 0.0054, 0.0052, 0.0052, 0.0052, 0.0054, 0.0062, 0.0092, 0.0070], 5); pair(V, F, 'shin')
    V, F = sdf(lambda P: ell(P, (0.107, 0.549, 0.040), (0.0190, 0.0215, 0.0092)), (0.08, 0.52, 0.02), (0.135, 0.58, 0.06), 0.0034, 90); pair(V, F, 'shin')
    def heel(P):
        d = su(0.010, cap(P, (0.107, 0.036, -0.052), (0.108, 0.048, 0.006), 0.0225, 0.0165), ell(P, (0.105, 0.072, 0.004), (0.0185, 0.0180, 0.0260)), cap(P, (0.104, 0.068, 0.018), (0.103, 0.062, 0.042), 0.0135, 0.0125))
        return su(0.006, d, ell(P, (0.093, 0.054, 0.058), (0.0130, 0.0140, 0.0140)), ell(P, (0.112, 0.050, 0.057), (0.0125, 0.0130, 0.0140)), ell(P, (0.126, 0.040, 0.044), (0.0125, 0.0130, 0.0190)))
    V, F = sdf(heel, (0.075, 0.005, -0.085), (0.15, 0.1, 0.085), 0.0034, 420); pair(V, F, 'foot')
    for i in range(5):
        x0, x1 = 0.088 + 0.0115 * i, 0.079 + 0.0165 * i; z1 = (0.128, 0.132, 0.127, 0.120, 0.110)[i]; r = 0.0092 if i == 0 else 0.0058; a, b = V3(x0, 0.050 - 0.004 * i, 0.066 - 0.004 * i), V3(x1, 0.017, z1)
        V, F = tube([a, a + (b - a) * 0.15, a + (b - a) * 0.5, a + (b - a) * 0.86, b], [r * 1.0, r * 1.1, r * 0.72, r * 1.12, r * 0.8], 5, 1, (0, 1, 0)); pair(V, F, 'foot'); p = b
        for l, rr in (((0.026, 0.0082), (0.020, 0.0074)) if i == 0 else ((0.021, 0.0048), (0.011, 0.0042), (0.008, 0.0040))): q = p + V3(0.0006 * i, -0.0025 if l > 0.015 else -0.001, l); V, F = tube([p + V3(0, 0, 0.0015), p + (q - p) * 0.5, q], [rr, rr * 0.72, rr * 0.95], 5, 1, (0, 1, 0)); pair(V, F, 'toe'); p = q
    # (each bone a little lighter or darker than the next)
    for i, p in enumerate(M.v): M.dirt[i] = max(M.dirt[i], 0.32 * max(0, 1 - p[1] / 0.16) + 0.18 * max(0, noise.noise(Vector(p) * 9)))
    return M


# ---------- the zombies ----------
def person(src, name):
    d = json.load(open(os.path.join(src, name + '.json'))); parts = {}
    for p in d['parts']:
        b = open(os.path.join(src, p['file']), 'rb').read(); g = lambda k, w: np.frombuffer(b, np.uint32 if p[k][2][0] == 'U' else np.float32, p[k][1], p[k][0]).reshape(-1, w).astype(float if p[k][2][0] != 'U' else int)
        parts[p['name'].replace(':', '_')] = q = dict(v=g('pos', 3).copy(), uv=g('uv', 2), si=g('si', 4).astype(int), sw=g('sw', 4), f=g('idx', 3), png=p['mats'][0]['map'], key=p['name'])
        q['jaw'] = g(p['morphs']['1'], 3) if '1' in p['morphs'] else None; q['fist'] = g(p['morphs']['3'], 3) if '3' in p['morphs'] else None
    J = {b['name']: -np.array(b['inv'][12:15]) for b in d['bones']}
    return parts, J


def weights(q, keep=None):
    out = []
    for i in (range(len(q['v'])) if keep is None else keep):
        w = {}
        for b, x in zip(q['si'][i], q['sw'][i]):
            if x > 0.01: b = b if b < len(BONES) else 0; w[b] = w.get(b, 0) + x
        out.append(w or {0: 1.0})
    return out


def zombie(src, who, name, o):
    parts, J = person(src, who); M = Mesh(); R = random.Random(o['seed']); s3 = o['seed'] * 7.7
    eye = parts['eyes']['v']; ey = eye[:, 1].mean(); ez = eye[:, 2].max(); ex = np.abs(eye[:, 0]).mean(); tooth = [q for k, q in parts.items() if k.startswith('teeth')][0]['v']; my, mz = tooth[:, 1].mean(), tooth[:, 2].max()
    H = J['head'][1]
    def near(V, c, r): return np.clip(1 - np.linalg.norm((V - np.asarray(c)) / np.asarray(r), axis=1), 0, 1)
    def sm(x): return x * x * (3 - 2 * x)
    def shape(V):
        """Starved and rotten: the cheeks and the temples sunk, the eyes deep, the neck thin."""
        A = V.copy(); A[:, 0] = np.abs(A[:, 0]); D = np.zeros_like(V); sg = np.sign(V[:, 0])
        k = sm(near(A, (0.050, (ey + my) / 2 - 0.010, mz - 0.030), (0.030, 0.036, 0.040))); D[:, 0] -= sg * k * 0.013 * o['thin']; D[:, 2] -= k * 0.006
        k = sm(near(A, (0.066, ey + 0.025, ez - 0.035), (0.022, 0.032, 0.034))); D[:, 0] -= sg * k * 0.008 * o['thin']
        k = sm(near(A, (ex, ey, ez + 0.004), (0.026, 0.020, 0.024))); D[:, 2] -= k * 0.006 * o['thin']
        return V + D
    def paint(V):
        A = V.copy(); A[:, 0] = np.abs(A[:, 0]); w = np.zeros(len(V)); b = np.zeros(len(V)); d = np.zeros(len(V))
        for c, r, k in o['wounds']: w = np.maximum(w, k * sm(near(V, c, r)) * 1.3)
        b = np.maximum(b, 0.95 * sm(near(V, (0, my - 0.018, mz), (0.045, 0.040, 0.05))) + 0.62 * sm(near(V, (0, my - 0.13, 0.10), (0.11, 0.22, 0.12)))); b = np.maximum(b, w * 0.75)
        for c, r, k in o.get('blood', ()): b = np.maximum(b, k * sm(near(V, c, r)))
        d = np.maximum(d, 0.92 * sm(near(A, (ex, ey - 0.003, ez), (0.030, 0.026, 0.04)))); return w, b, d
    jaw = o['jaw']
    for key, q in parts.items():
        V = q['v'] + (q['jaw'] * jaw if q['jaw'] is not None else 0) + (q['fist'] * o['claw'] if q['fist'] is not None else 0); V = shape(V); F = q['f']; w, b, d = paint(V)
        if key == 'body': d = np.maximum(d, 0.45 * np.clip((0.95 - V[:, 1]) / 0.2, 0, 1) * (np.abs(V[:, 0]) > 0.16)); M.add(V, F, name + '_skin', weights(q), uv=q['uv'], wound=w, blood=b, dirt=d, want=2700)
        elif key == 'eyes': M.add(V, F, name + '_eye', weights(q), uv=q['uv'], want=220)
        elif key.startswith('teeth'): v, f = reduce(V, F, 520); M.add(v, f, 'tooth', {BI['head']: 1.0}, (0.72, 0.62, 0.42), blood=[0.45] * len(v))
        elif key.startswith('garment'):
            g = key[8:]; tint, m, dk = o['cloth'].get(g, ('#6a6258', 'cloth', 0.3)); lo = V[:, 1].min(); hi = V[:, 1].max(); dt = dk + 0.65 * np.clip(1 - (V[:, 1] - lo) / 0.28, 0, 1)
            for c, r, k in o.get('mud', ()): dt = np.maximum(dt, k * sm(near(V, c, r)))
            W = weights(q); base = M.add(V, F, m, W, tuple(lin(tint)), wound=None, blood=b * o.get('soak', 1.0) if m == 'cloth' else b * 0.4, dirt=dt, want=int(len(F) * o.get('fine', 0.62)))
            if g in o['ragged']: rags(M, V, F, W, tuple(lin(tint)), dt, R, o['ragged'][g])
        elif key.startswith('ownshell_hair') and o['hair']:
            keep = [f for f in F if noise.noise(Vector(V[f].mean(0)) * 26 + Vector((s3, 0, 0))) > o['bald'] or V[f].mean(0)[1] < H - 0.01 and False]; use = sorted({int(i) for f in keep for i in f}); re = {i: j for j, i in enumerate(use)}
            M.add(V[use] - 0.0, [tuple(re[int(i)] for i in f) for f in keep], 'hair', [{BI['head']: 1.0}] * len(use), tuple(lin(o['hair'])), want=620)
        elif key.startswith('ownshell_beard') and o.get('beard'):
            v, f = reduce(V, F, 700); M.add(v, f, 'hair', {BI['head']: 1.0}, tuple(lin(o['beard'])))
    # lank locks of what hair is left
    if o['locks']:
        sk = [q for k, q in parts.items() if k.startswith('ownshell_hair')][0]['v']; top = sk[sk[:, 1] > ey - 0.02]; hc = np.array([0, ey + 0.02, J['head'][2] + 0.0])
        for _ in range(o['locks']):
            p = top[R.randrange(len(top))]
            if p[2] > ez - 0.045 and p[1] < ey + 0.075: continue
            out = p - hc; out[1] = 0; out /= max(1e-6, np.linalg.norm(out)); L = o['lock'] * R.uniform(0.5, 1.1); sd = V3(out[2], 0, -out[0]); w = R.uniform(0.004, 0.009); P = []; sw = R.uniform(-0.012, 0.012); n = 4
            for i in range(n + 1): t = i / n; c = p + out * (0.004 + 0.016 * math.sin(min(1, t * 1.6) * 1.57)) + V3(0, -L * t ** 1.15, 0) + sd * sw * t; k = w * (1 - 0.85 * t); P += [tuple(c - sd * k), tuple(c + sd * k)]
            W = [{BI['head']: 1.0} if q[1] > H - 0.03 else {BI['head']: 0.5, BI['neck']: 0.5} if q[1] > H - 0.1 else {BI['neck']: 0.4, BI['torso']: 0.6} for q in P]
            M.add(P, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], 'hair', W, tuple(lin(o['hair'] or o.get('lockc', '#2a241e'))))
    return M


def rags(M, V, F, W, tint, dirt, R, L):
    """Tatters hanging from a garment's lower edges: cuffs, hems and trouser legs."""
    E = {}
    for f in F:
        for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): k = (min(a, b), max(a, b)); E[k] = None if k in E else (int(a), int(b), int(f[0] + f[1] + f[2] - a - b))
    for e in E.values():
        if not e: continue
        a, b, c = e; m = (V[a] + V[b]) / 2; dn = m - V[c]; u = V[b] - V[a]; l = np.linalg.norm(u)
        if l < 1e-4: continue
        dn = dn - u * (dn @ u) / l ** 2; dn /= max(1e-6, np.linalg.norm(dn))
        if dn[1] > -0.55 or R.random() < 0.18: continue
        for j in range(max(1, round(l / 0.016))):
            n = max(1, round(l / 0.016)); p0, p1 = V[a] + u * j / n, V[a] + u * (j + 1) / n; h = L * R.uniform(0.15, 1.0) * (1.7 if R.random() < 0.14 else 1); sk = u / l * R.uniform(-0.3, 0.3) * h; t = R.uniform(0.25, 0.75); w0, w1 = R.uniform(0.0, 0.35), R.uniform(0.65, 1.0); q = dn * h + sk; ot = np.cross(u, dn); ot /= max(1e-6, np.linalg.norm(ot))
            P = [p0, p1, p0 + (p1 - p0) * w0 + q * 0.6 + ot * R.uniform(-0.004, 0.004), p0 + (p1 - p0) * w1 + q * 0.55, p0 + (p1 - p0) * t + q + ot * R.uniform(-0.008, 0.008)]
            M.add([tuple(x) for x in P], [(0, 1, 3, 2), (2, 3, 4)], 'cloth', [W[a], W[b], W[a], W[b], W[a]], tint, dirt=[dirt[a]] * 2 + [min(1, dirt[a] + 0.3)] * 3)


Z = lambda **k: k
ZOMBIES = {
    'zombie_man': ('man', Z(seed=1, thin=1.0, jaw=0.85, claw=0.38, hair='#2a211a', bald=-2.0, locks=26, lock=0.055, pal=('#93a084', '#5c4a52', '#3f4a2c'),
        wounds=[((0.052, 1.585, 0.105), (0.030, 0.045, 0.05), 1.1), ((-0.075, 1.49, 0.05), (0.05, 0.05, 0.06), 1.0), ((-0.045, 1.70, 0.12), (0.028, 0.03, 0.05), 0.9), ((0.235, 1.02, 0.03), (0.05, 0.07, 0.06), 1.0), ((-0.235, 0.87, 0.04), (0.04, 0.05, 0.05), 0.8)],
        blood=[((0.10, 1.22, 0.13), (0.11, 0.16, 0.12), 0.85), ((-0.22, 0.98, 0.03), (0.06, 0.16, 0.08), 0.8)], cloth={'camisa': ('#9c9684', 'cloth', 0.35), 'chaleco': ('#4c3c2c', 'cloth', 0.35), 'pantalon': ('#3c3a3c', 'cloth', 0.4), 'botas': ('#3a2a1c', 'leather', 0.4)},
        ragged={'camisa': 0.05, 'chaleco': 0.045, 'pantalon': 0.05}, mud=[((0.11, 0.52, 0.1), (0.10, 0.12, 0.12), 0.95), ((-0.11, 0.52, 0.1), (0.10, 0.12, 0.12), 0.9)])),
    'zombie_woman': ('woman', Z(seed=2, thin=1.15, jaw=0.6, claw=0.42, hair='#2c2018', bald=-2.0, locks=120, lock=0.24, pal=('#a4a894', '#6a5060', '#4a4a34'),
        wounds=[((-0.045, 1.45, 0.10), (0.032, 0.04, 0.05), 1.1), ((0.05, 1.36, 0.02), (0.045, 0.04, 0.06), 1.0), ((0.20, 0.95, 0.03), (0.05, 0.06, 0.06), 0.95), ((0.036, 1.53, 0.12), (0.025, 0.02, 0.04), 0.8)],
        blood=[((0.05, 1.18, 0.13), (0.12, 0.20, 0.14), 0.9), ((-0.08, 0.72, 0.12), (0.12, 0.13, 0.14), 0.8)], cloth={'tunica': ('#7a6e6c', 'cloth', 0.35), 'calzas': ('#4a4038', 'cloth', 0.45), 'cinturon': ('#33241a', 'leather', 0.3), 'botas': ('#33261c', 'leather', 0.45)},
        ragged={'tunica': 0.09, 'calzas': 0.03}, mud=[((0, 0.45, 0.1), (0.3, 0.16, 0.25), 0.9)])),
    'zombie_old': ('old', Z(seed=3, thin=1.5, jaw=1.05, claw=0.3, hair=None, bald=0, locks=34, lock=0.10, lockc='#8a8478', pal=('#8c947e', '#4c4048', '#38401e'),
        wounds=[((0.0, 1.578, 0.165), (0.022, 0.026, 0.035), 1.25), ((-0.055, 1.545, 0.09), (0.034, 0.05, 0.05), 1.2), ((0.03, 1.69, 0.08), (0.045, 0.04, 0.07), 1.0), ((-0.215, 1.0, 0.03), (0.05, 0.09, 0.06), 1.1)],
        blood=[((0, 1.05, 0.14), (0.16, 0.22, 0.14), 0.95), ((0.2, 0.9, 0.03), (0.06, 0.14, 0.08), 0.8)], cloth={'camisa': ('#5c6250', 'cloth', 0.4), 'delantal': ('#a8a08c', 'cloth', 0.45), 'pantalon': ('#4a3e30', 'cloth', 0.45), 'botas': ('#2c2218', 'leather', 0.45)},
        ragged={'camisa': 0.06, 'pantalon': 0.06, 'delantal': 0.07}, mud=[((0.1, 0.5, 0.1), (0.12, 0.2, 0.14), 0.9)])),
}


# ---------- the bat (bones: 0 body, 1 left wing, 2 left hand, 3 right wing, 4 right hand) ----------
def bat():
    M = Mesh(); T = lambda h: tuple(lin(h)); n8 = lambda p, s: noise.noise(Vector(p) * s)
    def fur(P): d = su(0.02, ell(P, (0, 0, -0.012), (0.043, 0.046, 0.066)), ell(P, (0, 0.012, 0.030), (0.040, 0.042, 0.042))); d = su(0.014, d, ell(P, (0, 0.030, 0.076), (0.027, 0.025, 0.029))); return su(0.008, d, ell(P, (0, 0.022, 0.101), (0.0125, 0.0105, 0.013)))
    V, F = reduce(*nets(fur, (-0.07, -0.07, -0.1), (0.07, 0.08, 0.13), 0.0035), 900); V = [tuple(Vector(p) * (1 + 0.05 * n8(p, 90))) for p in V]; t = [(0.20, 0.115, 0.07) if p[2] < 0.094 else (0.10, 0.05, 0.045) for p in V]; t = [tuple(c * (1.7 if p[1] < -0.012 else 1) for c in q) for q, p in zip(t, V)]; M.add(V, F, 'fur', {0: 1.0}, t)
    for s in (1, -1):
        P = [(s * 0.010, 0.046, 0.072), (s * 0.031, 0.040, 0.066), (s * 0.044, 0.078, 0.068), (s * 0.034, 0.104, 0.066), (s * 0.018, 0.082, 0.070), (s * 0.026, 0.066, 0.076 - 0.018)]; f = [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5), (4, 0, 5)]; M.add(P, f if s > 0 else back(f), 'membrane', {0: 1.0}, (1.0, 0.8, 0.75))
        for c, r, h in (((s * 0.0135, 0.036, 0.098), 0.0042, '#050404'),):
            v, f = reduce(*nets(lambda P: np.linalg.norm(P - np.array(c), axis=1) - r, np.array(c) - 0.007, np.array(c) + 0.007, 0.0017), 40); M.add(v, f, 'plain', {0: 1.0}, T(h))
        v, f = tube([(s * 0.004, 0.0145, 0.110), (s * 0.0045, 0.0055, 0.110)], [0.0016, 0.0003], 4); M.add(v, f, 'plain', {0: 1.0}, T('#e8e0cc'))
        v, f = tube([(s * 0.018, -0.02, -0.064), (s * 0.022, -0.026, -0.086), (s * 0.022, -0.036, -0.096)], [0.005, 0.0035, 0.0015], 4); M.add(v, f, 'membrane', {0: 1.0})
        # the wing: arm, forearm and four fingers, and the skin between them down to the feet
        sh, el, wr = np.array([0.036, 0.016, 0.028]), np.array([0.105, 0.030, -0.010]), np.array([0.205, 0.026, 0.050]); tips = [np.array(p) for p in ((0.262, 0.022, 0.066), (0.430, 0.012, 0.030), (0.372, 0.008, -0.070), (0.262, 0.004, -0.118))]; ft = np.array([0.022, -0.022, -0.074]); X = np.array([s, 1, 1])
        W = lambda p: {1 if s > 0 else 3: 1.0} if abs(p[0]) < 0.16 else ({(1 if s > 0 else 3): 0.5, (2 if s > 0 else 4): 0.5} if abs(p[0]) < 0.21 else {(2 if s > 0 else 4): 1.0})
        W0 = lambda p: {0: 0.7, (1 if s > 0 else 3): 0.3} if abs(p[0]) < 0.045 else W(p)
        for P, r in (([sh, el], (0.0105, 0.0065)), ([el, wr], (0.0068, 0.0050)), ([wr, wr + V3(0.012, 0.010, 0.030)], (0.0035, 0.0010))) + tuple(([wr, (wr + t_) / 2 + V3(0.012, 0.004, -0.004), t_], (0.0038, 0.0028, 0.0010)) for t_ in tips): v, f = tube([p * X for p in P], r, 5); M.add(v, f, 'membrane', [W0(p) for p in v], (1.5, 1.15, 1.0))
        # (a fan of panels, their free edges bowed inwards)
        edge = []
        def bow(a, b, n, k): m = (a + b) / 2 * (1 - k) + np.array([0.12, 0.01, 0.0]) * k; return [a * (1 - t_) ** 2 + 2 * m * t_ * (1 - t_) + b * t_ ** 2 for t_ in np.linspace(0, 1, n + 1)]
        ring = [tips[0], tips[1]] + bow(tips[1], tips[2], 4, 0.32)[1:] + bow(tips[2], tips[3], 4, 0.30)[1:] + bow(tips[3], ft, 5, 0.22)[1:]
        def pan(c, r_):
            P = []; F = []; n = 3
            for i, e in enumerate(r_):
                for j in range(n + 1): q = c + (e - c) * j / n; q = q + V3(0, 0.010 * math.sin(math.pi * j / n) * (0.6 + 0.4 * (i % 2)), 0); P.append(tuple(q * X))
            for i in range(len(r_) - 1):
                for j in range(n): a = i * (n + 1) + j; F.append((a, a + 1, a + n + 2, a + n + 1))
            M.add(P, F if s < 0 else back(F), 'membrane', [W0(p) for p in P])
        k = [i for i, e in enumerate(ring) if e is tips[3] or np.allclose(e, tips[3])][0]; pan(wr, ring[:k + 1]); pan(el, [wr] + ring[k:]); pan(sh, [el] + [ft * 0.999]); pan(sh, [wr + V3(0, 0, 0.002), el])
    return M


# ---------- out of all that: fewer faces, one unwrapping, the bake, and the file ----------
def piece(name, M, ids, nb, mats, mi, want):
    """The faces of ids as an object of its own, thinned to want."""
    use = sorted({v for i in ids for v in M.f[i]}); re = {v: j for j, v in enumerate(use)}; me = bpy.data.meshes.new(name); me.from_pydata([(M.v[v][0], -M.v[v][2], M.v[v][1]) for v in use], [], [tuple(re[v] for v in M.f[i]) for i in ids])
    for m in mats: me.materials.append(MATS[m])
    me.polygons.foreach_set('material_index', [mi[M.m[i]] for i in ids]); me.polygons.foreach_set('use_smooth', [True] * len(ids))
    a = me.attributes.new('loc', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', [c for v in use for c in M.v[v]])
    a = me.attributes.new('tint', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', [c for v in use for c in (*M.tint[v], 1)])
    for k in ('wound', 'blood', 'dirt'): q = getattr(M, k); a = me.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', [q[v] for v in use])
    uv = me.uv_layers.new(name='src'); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); uv.data.foreach_set('uv', np.array([M.uv[v] for v in use], np.float32)[vi].reshape(-1))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); by = {}
    for b in range(nb): o.vertex_groups.new(name='b%02d' % b)
    for j, v in enumerate(use):
        for b, x in M.w[v].items(): by.setdefault((b, round(x, 2)), []).append(j)
    for (b, x), I in by.items(): o.vertex_groups[b].add(I, x, 'REPLACE')
    n = sum(len(M.f[i]) - 2 for i in ids)
    if want and n > want: bpy.context.view_layer.objects.active = o; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = want / n; bpy.ops.object.modifier_apply(modifier='d')
    return o


def build(name, M, nb, face=None):
    mats = sorted(set(M.m)); mi = {m: i for i, m in enumerate(mats)}; free = [i for i, p in enumerate(M.piece) if not M.want[p]]; O = [piece(name, M, free, nb, mats, mi, None)] if free else []
    for p, w in enumerate(M.want):
        if w: O.append(piece('%s_%d' % (name, p), M, [i for i, q in enumerate(M.piece) if q == p], nb, mats, mi, w))
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in O]; o = O[0]; bpy.context.view_layer.objects.active = o
    if len(O) > 1: bpy.ops.object.join()
    me = o.data; me.validate(); me.uv_layers.new(name='uv'); me.uv_layers.active = me.uv_layers['uv']; me.uv_layers['uv'].active_render = True
    # the head's islands larger than the rest's
    co = [v.co for v in me.vertices]; hd = [face is not None and all(co[i].z > face.y0 for i in p.vertices) for p in me.polygons]
    for want, k in ((True, 2.0), (False, 1.0)):
        if not any(h == want for h in hd): continue
        me.polygons.foreach_set('select', [h == want for h in hd]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.2, scale_to_bounds=False, correct_aspect=False); bpy.ops.object.mode_set(mode='OBJECT')
        ar = sum(p.area for p, h in zip(me.polygons, hd) if h == want); L = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['uv'].data.foreach_get('uv', L); L = L.reshape(-1, 2); sel = np.zeros(len(L), bool)
        for p, h in zip(me.polygons, hd):
            if h == want: sel[p.loop_start:p.loop_start + p.loop_total] = True
        ua = 0.0
        for p, h in zip(me.polygons, hd):
            if h == want: q = L[p.loop_start:p.loop_start + p.loop_total]; x, y = q[:, 0], q[:, 1]; ua += abs(float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))) / 2
        L[sel] *= k * math.sqrt(ar / max(ua, 1e-9)); me.uv_layers['uv'].data.foreach_set('uv', L.reshape(-1))
    me.polygons.foreach_set('select', [True] * len(me.polygons)); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin=0.004); bpy.ops.object.mode_set(mode='OBJECT')
    me.set_sharp_from_angle(angle=math.radians(70)); return o


def bake(o, px, ao):
    sc = bpy.context.scene; im = bpy.data.images.new('b', px * 2, px * 2, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; own = []
    for m in o.data.materials: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; own.append((m, t))
    sc.render.bake.margin = 8; sc.world.light_settings.distance = ao
    def shot(kind, n): sc.cycles.samples = n; bpy.ops.object.bake(type=kind); a = np.empty(px * px * 16, np.float32); im.pixels.foreach_get(a); return a.reshape(px * 2, px * 2, 4)[..., :3].copy()
    c, a = shot('EMIT', 3), shot('AO', 20)[..., :1]
    for m, t in own: m.node_tree.nodes.remove(t)
    bpy.data.images.remove(im); c = c * (0.22 + 0.78 * np.clip(a, 0, 1)); return c.reshape(px, 2, px, 2, 3).mean((1, 3))


def corners(o, nb):
    me = o.data; me.calc_loop_triangles(); nt = len(me.loop_triangles); li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', li); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); no = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', no); uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['uv'].data.foreach_get('uv', uv)
    bi, bw = np.zeros((len(me.vertices), 4), np.uint8), np.zeros((len(me.vertices), 4), np.uint8)
    for v in me.vertices:
        w = sorted(((g.weight, g.group) for g in v.groups if g.group < nb and g.weight > 0.01), reverse=True)[:4] or [(1.0, 0)]; t = sum(x for x, _ in w); q = [round(x / t * 255) for x, _ in w]; q[0] += 255 - sum(q)
        for j, (x, (_, g)) in enumerate(zip(q, w)): bi[v.index, j], bw[v.index, j] = g, x
    P, N = co.reshape(-1, 3)[vi[li]], no.reshape(-1, 3)[li]; return P[:, [0, 2, 1]] * [1, 1, -1], N[:, [0, 2, 1]] * [1, 1, -1], uv.reshape(-1, 2)[li], bi[vi[li]], bw[vi[li]]


class Face:   # what is the head, from y0 up: more of the picture
    def __init__(s, y0): s.y0 = y0


def main():
    a = sys.argv[sys.argv.index('--') + 1:]; src, out = a[:2]; only = a[a.index('--only') + 1].split(',') if '--only' in a else None; kept = os.path.join(out, 'kept'); os.makedirs(kept, exist_ok=True); t0 = time.time()
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    common_materials(); names = list(ZOMBIES) + ['skeleton', 'bat']; _, JM = person(src, 'man'); cell = {n: ((i % 2) * PX, (i // 2) * PX, PX) for i, n in enumerate(names[:4])}; cell['bat'] = (0, 2 * PX, PX // 3); W, H = 2 * PX, 2 * PX + PX // 3
    atlas = np.zeros((H, W, 3), np.float32); head, arr, nv, ni = {}, [[] for _ in range(6)], 0, 0
    for name in names:
        f = os.path.join(kept, name + '.npz')
        if only and name not in only and os.path.exists(f): z = np.load(f, allow_pickle=True); c, lods, J = z['c'], list(z['lods']), json.loads(str(z['J']))
        else:
            if name in ZOMBIES:
                who, o = ZOMBIES[name]; n = Nodes(name + '_skin'); png = os.path.join(src, json.load(open(os.path.join(src, who + '.json')))['parts'][0]['mats'][0]['map']); del MATS[name + '_skin']; skin_material(name + '_skin', png, o['pal'], o['seed'] * 5.0)
                e = [p for p in json.load(open(os.path.join(src, who + '.json')))['parts'] if p['name'] == 'eyes'][0]['mats'][0]['map']; n = Nodes(name + '_eye'); n.out(n.mix(n.mix(n.image(os.path.join(src, e), 0.3, 1.0), '#c8c4ac', 0.62), '#6e2c22', n.math('MULTIPLY', n.step(n.noise(140, 5, 0.6), 0.5, 0.7), 0.35)))
                _, J = person(src, who); M = zombie(src, who, name, o); y0 = J['neck'][1] + 0.02; lo, nb, fc, ao = 1700, 21, Face(y0), 0.16
            elif name == 'skeleton': J = JM; M = skeleton(J); lo, nb, fc, ao = 1900, 21, Face(1.53), 0.10
            else: J = {}; M = bat(); lo, nb, fc, ao = 420, 5, None, 0.05
            print('MADE', name, len(M.f), 'faces', '%.0f s' % (time.time() - t0), flush=True)
            o = build(name, M, nb, fc); c = bake(o, PX if name != 'bat' else PX // 3, ao); lods = [corners(o, nb)]; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = lo / max(1, len(lods[0][0]) / 3); bpy.ops.object.modifier_apply(modifier='d'); lods.append(corners(o, nb)); J = {k: [round(float(x), 5) for x in v] for k, v in J.items()}
            L = np.empty(2, object); L[0], L[1] = lods; np.savez(f, c=c.astype(np.float16), lods=L, J=json.dumps(J)); me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
        x, y, px = cell[name]; atlas[y:y + px, x:x + px] = c; it = {'J': J, 'l': []}
        for P, N, U, bi, bw in lods:
            pi = np.round(P / 2.0 * 32767).astype(np.int16); n8 = np.round(N * 127).astype(np.int8); u = (np.array([x, y]) + np.clip(U, 0, 1) * px) / [W, H]; u16 = np.round(u * 65535).astype(np.uint16); key = np.concatenate([pi.astype(np.int32), n8.astype(np.int32), u16.astype(np.int32), bi.astype(np.int32), bw.astype(np.int32)], 1)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
            for q, d in zip(arr, (np.pad(pi[first], ((0, 0), (0, 1))), np.pad(n8[first], ((0, 0), (0, 1))), u16[first], bi[first], bw[first], inv.astype(np.uint16))): q.append(d)
            it['l'].append([nv, len(first), ni, len(inv)]); nv += len(first); ni += len(inv)
        head[name] = it; print('MONSTER %-14s %s tris  %.0f s' % (name, ' / '.join(str(l[3] // 3) for l in it['l']), time.time() - t0), flush=True)
    j = json.dumps({'nv': nv, 'ni': ni, 'bones': BONES, 'items': head}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(os.path.join(out, 'monsters.bin'), 'wb') as f: f.write(struct.pack('<I', len(j)) + j); [f.write(np.concatenate(x).tobytes()) for x in arr]
    s = np.where(atlas <= 0.0031308, atlas * 12.92, 1.055 * np.clip(atlas, 0, 1) ** (1 / 2.4) - 0.055); rgba = np.ones((H, W, 4), np.float32); rgba[..., :3] = np.clip(s, 0, 1); im = bpy.data.images.new('atlas', W, H); im.pixels.foreach_set(rgba.reshape(-1)); im.file_format = 'WEBP'; im.filepath_raw = os.path.join(out, 'monsters.webp'); im.save(quality=88)
    print('DONE', nv, 'verts', ni // 3, 'tris %.0f s' % (time.time() - t0))


if __name__ == '__main__': main()
