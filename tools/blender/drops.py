"""drops.py: models what falls to the ground in the game (wood, ores, gems, hides, seeds...), each its own small mesh, and bakes
them all into one picture, so the whole lot is one texture and four materials (src/three/drops3d.js reads it).

  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 \\
      --python tools/blender/drops.py -- OUTDIR [--only id,id] [--px 204]

Never while a headless Chrome runs on this Mac. It writes OUTDIR/drops.bin and OUTDIR/drops.webp.
Real metres, z up while modelling, exported y up. A builder is a function of (B, hi): it adds parts to B; hi asks for
the fine version its colour and its shade are baked from (the same seed: the same thing with more detail).
drops.bin: u32 length of the JSON, the JSON ({grid, items: {id: {s, v: [first, count], g: [[class, first index, count]...]}}}),
padding to 4, then positions (int16 x3 + pad, normalised, times s), normals (int8 x3 + pad), uvs (uint16 x2), indices (uint16, from the item's first vertex).
Classes: 0 dull, 1 shiny, 2 thin (seen from both sides), 3 clear (gems, ice, slime); gear.py's too: 4 dyed cloth and 5 dyed metal (baked
pale, coloured in the game), 6 glass (no picture: it is left out of the bake, so what is inside it is seen), 7 metal.
"""
import json
import math
import os
import random
import struct
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
TAU = math.tau
MATS = {}


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def mat(name, stops, kind='noise', scale=10, stretch=(1, 1, 1), detail=6, distort=0.0, rough=0.6, over=None, cls=0):
    """An emission material: a pattern of the part's own coordinates through a ramp of colours, times the part's tint.
    over: (scale, threshold, width, colours, stretch): a second pattern laid over it where a noise passes the threshold."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links; N.clear()
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'loc'

    def pattern(kind, scale, stretch, detail, distort, rough):
        mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; L.new(at.outputs['Vector'], mp.inputs['Vector'])
        if kind == 'voronoi':
            t = N.new('ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value = scale; out = t.outputs['Distance']
        elif kind == 'cells':
            t = N.new('ShaderNodeTexVoronoi'); t.inputs['Scale'].default_value = scale; s = N.new('ShaderNodeSeparateColor'); L.new(t.outputs['Color'], s.inputs[0]); out = s.outputs[0]
        elif kind in ('rings', 'bands'):
            t = N.new('ShaderNodeTexWave'); t.wave_type = 'RINGS' if kind == 'rings' else 'BANDS'
            if kind == 'rings': t.rings_direction = 'Z'
            t.inputs['Scale'].default_value = scale; t.inputs['Distortion'].default_value = distort; t.inputs['Detail'].default_value = detail; t.inputs['Detail Scale'].default_value = 1.5; out = t.outputs['Fac']
        else:
            t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; t.inputs['Roughness'].default_value = rough; t.inputs['Distortion'].default_value = distort; out = t.outputs['Fac']
        L.new(mp.outputs[0], t.inputs['Vector'])
        return out

    def ramp(src, stops, lo=0.3, hi=0.7):
        r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
        for i, c in enumerate(stops):
            p = lo + (hi - lo) * i / max(1, len(stops) - 1)
            k = e[i] if i < 2 else e.new(p)
            k.position = p; k.color = (*lin(c), 1)
        L.new(src, r.inputs[0]); return r.outputs[0]
    full = kind in ('voronoi', 'rings', 'bands', 'cells')
    col = ramp(pattern(kind, scale, stretch, detail, distort, rough), stops, *((0.02, 0.95) if full else (0.3, 0.7)))
    if over:
        s2, th, wd, c2, st2 = (*over, (1, 1, 1))[:5]
        n = pattern('noise', s2, st2, 4, 0.0, 0.55); r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = th; r.inputs['From Max'].default_value = th + wd; L.new(n, r.inputs[0])
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(r.outputs[0], mx.inputs[0]); L.new(col, mx.inputs[6]); L.new(ramp(pattern('noise', s2 * 5, (1, 1, 1), 3, 0, 0.6), c2), mx.inputs[7]); col = mx.outputs[2]
    ti = N.new('ShaderNodeAttribute'); ti.attribute_name = 'tint'
    mu = N.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs[0].default_value = 1; L.new(col, mu.inputs[6]); L.new(ti.outputs['Color'], mu.inputs[7])
    em = N.new('ShaderNodeEmission'); L.new(mu.outputs[2], em.inputs[0]); o = N.new('ShaderNodeOutputMaterial'); L.new(em.outputs[0], o.inputs[0])
    MATS[name] = (m, cls)
    return name


class Build:
    """The parts of one thing: vertices, faces, each with its material, its own coordinates and its tint."""
    def __init__(s, seed):
        s.v, s.loc, s.tint, s.f, s.fm, s.flat, s.part = [], [], [], [], [], [], []; s.R = random.Random(seed); s.k = 0

    def add(s, V, F, m, tint=1.0, M=None, loc=None, flat=False):
        b = len(s.v); s.k += 1; off = Vector((s.k * 3.17 % 7, s.k * 1.73 % 5, 0)); t = (tint, tint, tint) if isinstance(tint, (int, float)) else tint
        for i, p in enumerate(V):
            p = Vector(p); s.part.append(s.k); s.loc.append((Vector(loc[i]) if loc else p) + off); s.v.append(M @ p if M else p); s.tint.append(t)
        mm = m if callable(m) else (lambda i: m)
        for i, f in enumerate(F): s.f.append([b + j for j in f]); s.fm.append(mm(i)); s.flat.append(flat)

    # A tube along points, with its radius at each; loc runs along it (z), so a grain does too
    def tube(s, P, r, m, n=8, tint=1.0, M=None, cap=None, squash=1.0, wob=None):
        P = [Vector(p) for p in P]; V, F, Lc = [], [], []; r = r if isinstance(r, (list, tuple)) else [r] * len(P); d = 0; up = None
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if up is None: up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            x = up.cross(t).normalized(); up = t.cross(x).normalized()
            if i: d += (p - P[i - 1]).length
            for j in range(n):
                a = TAU * j / n; k = r[i] * (wob(a, d) if wob else 1); c, z = math.cos(a) * k, math.sin(a) * k
                V.append(p + x * c + up * z * squash); Lc.append((c, z, d))
        for i in range(len(P) - 1):
            for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
        side = len(F); V.append(P[0]); Lc.append((0, 0, 0)); V.append(P[-1]); Lc.append((0, 0, d)); a0, a1 = len(V) - 2, len(V) - 1; b = (len(P) - 1) * n
        for j in range(n): F.append((a0, (j + 1) % n, j)); F.append((a1, b + j, b + (j + 1) % n))
        s.add(V, F, (lambda i: m if i < side else (cap or m)), tint, M, Lc)

    # A leaf or a blade: a strip along points, its half width at each, folded a little along the middle
    def blade(s, P, w, m, side=None, fold=0.25, tint=1.0, M=None):
        P = [Vector(p) for p in P]; V, F, Lc = [], [], []; w = w if isinstance(w, (list, tuple)) else [w] * len(P); d = 0
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); x = (Vector(side) if side else t.cross(Vector((0, 0, 1)))); x = (x - t * x.dot(t)).normalized(); u = x.cross(t)
            if i: d += (p - P[i - 1]).length
            for k in (-1, 0, 1): V.append(p + x * w[i] * k + u * (w[i] * fold * abs(k))); Lc.append((k * w[i], 0, d))
        for i in range(len(P) - 1):
            for k in (0, 1): a = i * 3 + k; F.append((a, a + 1, a + 4, a + 3))
        s.add(V, F, m, tint, M, Lc)

    # A lump: a ball pushed in and out by noise. facet: broken planes (a stone, coal); f(p): anything else
    def lump(s, size, m, hi, sub=2, amp=0.25, freq=1.6, seed=0, tint=1.0, M=None, facet=0, fine=0.03, ffreq=9, f=None, flat=False, base=None):
        import bmesh
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub + (3 if hi else 0), radius=1); V = []; o = Vector((seed * 7.3, seed * 3.1, seed * 5.7)); R = random.Random(seed * 13 + 5)
        cuts = [(Vector((R.gauss(0, 1), R.gauss(0, 1), R.gauss(0, 1))).normalized(), R.uniform(0.62, 0.9)) for _ in range(facet)]
        for v in bm.verts:
            p = v.co.copy(); k = 1 + amp * noise.noise(p * freq + o)
            q = p * k
            for n, d in cuts:
                e = q.dot(n) - d
                if e > 0: q -= n * e * 0.93
            if hi and fine: q += p * fine * noise.fractal(p * ffreq + o, 1, 2, 4)
            if f: q = f(q, p)
            q = Vector((q.x * size[0], q.y * size[1], q.z * size[2]))
            if base is not None and q.z < base: q.z = base
            V.append(q)
        F = [[l.vert.index for l in f_.loops] for f_ in bm.faces]; bm.free()
        s.add(V, F, m, tint, M, flat=flat)

    # A sheet: f(u, v) (0..1) gives the point; two skins th apart, joined at the edge
    def sheet(s, f, nx, ny, m, th=0.0, m2=None, tint=1.0, M=None, sc=(1, 1)):
        V, F, Lc = [], [], []; W = nx + 1; f0 = f; c01 = lambda x: 0.0 if x < 0 else 1.0 if x > 1 else x; f = lambda u, v: f0(c01(u), c01(v))   # (never asked for beyond its edges)
        for k in ((0, 1) if th else (0,)):
            for j in range(ny + 1):
                for i in range(nx + 1):
                    u, v = i / nx, j / ny; p = Vector(f(u, v))
                    if k: e = 1e-3; n = (Vector(f(u + e, v)) - Vector(f(u - e, v))).cross(Vector(f(u, v + e)) - Vector(f(u, v - e))); p -= n.normalized() * th
                    V.append(p); Lc.append((u * sc[0], v * sc[1], k * 0.3))
        for j in range(ny):
            for i in range(nx): a = j * W + i; F.append((a, a + 1, a + W + 1, a + W))
        top = len(F)
        if th:
            b = W * (ny + 1)
            for j in range(ny):
                for i in range(nx): a = j * W + i + b; F.append((a, a + W, a + W + 1, a + 1))
            E = [i for i in range(W)] + [j * W + nx for j in range(1, ny + 1)] + [ny * W + i for i in range(nx - 1, -1, -1)] + [j * W for j in range(ny - 1, 0, -1)]
            for i, a in enumerate(E): c = E[(i + 1) % len(E)]; F.append((c, a, a + b, c + b))
        s.add(V, F, (lambda i: m if i < top else (m2 or m)), tint, M, Lc)

    # A thing turned round z from a profile of (radius, height)
    def lathe(s, prof, n, m, tint=1.0, M=None, wob=None):
        V, F = [], []
        for r, z in prof:
            for j in range(n): a = TAU * j / n; k = r * (wob(a, z) if wob else 1); V.append((math.cos(a) * k, math.sin(a) * k, z))
        for i in range(len(prof) - 1):
            for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
        F.append(list(range(n))[::-1]); F.append([(len(prof) - 1) * n + j for j in range(n)]); s.add(V, F, m, tint, M)

    # A crystal: a prism of n sides with a point
    def crystal(s, n, r, h, tip, m, M=None, tint=1.0, R=None):
        V = []; ks = [1 + (R.uniform(-0.18, 0.18) if R else 0) for _ in range(n)]
        for z, k in ((0, 0.9), (h, 1)):
            for j in range(n): a = TAU * j / n; V.append((math.cos(a) * r * k * ks[j], math.sin(a) * r * k * ks[j], z))
        V.append(((R.uniform(-0.3, 0.3) * r if R else 0), (R.uniform(-0.3, 0.3) * r if R else 0), h + tip)); F = []
        for j in range(n): b = (j + 1) % n; F.append((j, b, b + n, j + n)); F.append((j + n, b + n, 2 * n))
        F.append(list(range(n))[::-1]); s.add(V, F, m, tint, M, flat=True)


def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1): return Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Scale(s, 4)


def bend(L, n, sag=0, side=0, x0=None): x0 = -L / 2 if x0 is None else x0; return [(x0 + L * i / n, side * math.sin(math.pi * i / n), sag * math.sin(math.pi * i / n)) for i in range(n + 1)]


def bundle(B, n, L, r0, m, rad=0.003, flare=1.5, tie=None, thin=False, tr=0.005, flat=0.7, dl=0.12, dt=0.25):
    """Stalks lying along x, held by a tie at the middle and opening out at both ends."""
    for i in range(n):
        a, k = i * 2.39996, math.sqrt((i + 0.5) / n); y, z = math.cos(a) * r0 * k, math.sin(a) * r0 * k * flat; l = L * (1 + B.R.uniform(-dl, dl)); sh = B.R.uniform(-0.04, 0.04) * L; P = []
        w = [B.R.uniform(0.7, 1.35) for _ in range(2)]; tw = B.R.uniform(-1, 1) * r0 * 0.8
        for j in range(5):
            u = j / 4 * 2 - 1; g = 1 + (flare - 1) * abs(u) ** 1.6 * w[u > 0]; P.append((u * l / 2 + sh, y * g + tw * u, max(z * g, -r0 * flat * 1.05) + r0 * flat))
        t = B.R.uniform(1 - dt, 1 + dt * 0.4)
        if thin: B.blade(P, [rad * 0.7, rad, rad, rad * 0.8, rad * 0.15], m, side=(0, math.cos(a * 1.7), math.sin(a * 1.7)), tint=t)
        else: B.tube(P[::2], rad, m, 4, t)
    if tie:
        for o in (-0.5, 0.5):
            B.tube([(o * tr * 2.2 + 0.002 * math.sin(3 * TAU * j / 16), math.cos(TAU * j / 16) * r0 * 1.12, math.sin(TAU * j / 16) * r0 * flat * 1.12 + r0 * flat) for j in range(17)], tr, tie, 5)


# ---------- materials ----------
mat('bark', ['#2e2118', '#5e4836', '#86705a', '#a8937a'], scale=75, stretch=(1, 1, 0.2), detail=9, rough=0.72)
mat('split', ['#a9793f', '#cd9f63', '#ddb57c', '#e8c896'], scale=34, stretch=(1, 1, 0.05), detail=8, rough=0.65)
mat('rings', ['#d9b076', '#c79556', '#a87238'], 'rings', scale=38, detail=3, distort=1.4)
mat('grass', ['#4a6a24', '#6f8f36', '#93ab4e', '#b6bd6a'], scale=22, stretch=(1, 1, 0.12))
mat('grassT', ['#3f5a1f', '#6f8f36', '#8fae4a', '#b9c072'], scale=22, stretch=(1, 1, 0.12), cls=2)
mat('straw', ['#a37a2c', '#cfa348', '#e4c069', '#f0d890'], scale=30, stretch=(1, 1, 0.1), cls=0)
mat('strawT', ['#9a7a34', '#c9a752', '#dcc276', '#efdc9c'], scale=30, stretch=(1, 1, 0.1), cls=2)
mat('hayT', ['#6e6a2c', '#9c9142', '#bda95a', '#d8c47c'], scale=26, stretch=(1, 1, 0.12), cls=2)
mat('ear', ['#8f6420', '#c4923a', '#e2b75c', '#f0d38a'], scale=90, detail=3)
mat('coal', ['#060607', '#101013', '#1c1c21', '#3a3a44'], 'cells', scale=62, cls=1)
mat('stone', ['#4a4640', '#6f6a62', '#8f8980', '#b4aea4'], scale=34, detail=12, rough=0.74, over=(95, 0.61, 0.03, ['#3f3b36', '#c4beb2']))
mat('stoneD', ['#33302c', '#55504a', '#726c64', '#968f86'], scale=40, detail=12, rough=0.74)
mat('copperore', ['#3f3a34', '#625c53', '#857d72', '#a69e90'], scale=38, detail=11, rough=0.72, over=(30, 0.56, 0.03, ['#1d5a4a', '#3c9478', '#9a5228', '#c87c44']))
mat('ironore', ['#34201a', '#573528', '#774832', '#94684e'], scale=40, detail=12, rough=0.75, over=(26, 0.55, 0.06, ['#7a3218', '#a34c26', '#bd6c3a', '#4a3430']))
mat('goldore', ['#8f8a80', '#bbb6ab', '#dad6cb', '#f0ede4'], scale=30, detail=11, rough=0.68, over=(34, 0.6, 0.02, ['#a8740e', '#dca21c', '#f8c840', '#5e564a']))
mat('goldbit', ['#a8740e', '#dca21c', '#ffd24a', '#fff0a8'], scale=20, cls=1)
mat('copperbit', ['#7a3a18', '#b5622c', '#e09455', '#2f9478'], scale=18, cls=1)
mat('ironbit', ['#3c3c40', '#5c5a5c', '#8b8784', '#7a4a34'], scale=22, cls=1)
mat('amethyst', ['#4a1f7a', '#7a3fb8', '#a878dc', '#dcc4f4'], scale=14, stretch=(1, 1, 0.5), cls=3)
mat('emerald', ['#04502c', '#0c8a4a', '#2cb86c', '#9ae8bc'], scale=14, stretch=(1, 1, 0.5), cls=3)
mat('ruby', ['#5a0414', '#a00c28', '#d42844', '#f48a98'], scale=14, cls=3)
mat('diamond', ['#9cc4d4', '#cfe6ee', '#eef8fb', '#ffffff'], scale=10, cls=3)
mat('amber', ['#7a3404', '#c4680c', '#ee9a24', '#ffd070'], scale=12, detail=4, cls=3)
mat('ice', ['#8cbcd4', '#b8dcea', '#dcf0f6', '#ffffff'], scale=12, detail=9, cls=3)
mat('slime', ['#2c7a34', '#4cae4c', '#7cd468', '#b8f09c'], scale=8, detail=3, cls=3)
mat('fossil', ['#8a7450', '#b89c70', '#d4bc90', '#e8d8b4'], scale=30, detail=8)
mat('sandstone', ['#84693f', '#a88c5a', '#c4a874', '#dcc698'], scale=60, detail=11, stretch=(1, 1, 2.5), rough=0.7)
mat('claym', ['#713f2a', '#8f553b', '#a5674a', '#b87a5a'], scale=30, detail=9, over=(24, 0.6, 0.12, ['#64382a', '#7c4a34']), cls=1)
mat('acorn', ['#6a3c10', '#99611e', '#bb8230', '#d4a352'], scale=20, stretch=(1, 1, 0.08), cls=1)
mat('cup', ['#aa8d60', '#8d6f46', '#5a4226', '#352412'], 'voronoi', scale=330)
mat('cone', ['#3a2212', '#64401f', '#8a5e32', '#b08a58'], scale=60, stretch=(1, 1, 0.3))
mat('willow', ['#4a4434', '#6f6750', '#948a6c', '#b4aa8a'], scale=40, stretch=(1, 1, 0.1), detail=9)
mat('willowin', ['#b07a44', '#cc9a62', '#e0b984', '#ecd0a4'], scale=40, stretch=(1, 1, 0.08))
mat('leaf', ['#23511c', '#357028', '#4f8f38', '#77ad54'], scale=40, stretch=(1, 1, 0.4), cls=2)
mat('stem', ['#3e6424', '#5c8434', '#7fa04c'], scale=20)
mat('petal', ['#d8d4c4', '#f4f2ea', '#ffffff'], scale=30, cls=2)
mat('yolk', ['#c08a08', '#eab41c', '#ffd84a'], 'voronoi', scale=300)
mat('soil', ['#1c120b', '#38261a', '#553d2a', '#785a42'], scale=70, detail=12, rough=0.78)
mat('seed', ['#b0b0b0', '#dcdcdc', '#ffffff'], scale=60, detail=5, cls=1)
mat('seedD', ['#8a8a8a', '#cacaca', '#ffffff'], scale=90, stretch=(1, 1, 0.15), detail=4)
mat('wool', ['#fffaf0', '#f2ecdf', '#d6ccb6', '#a2967c'], 'voronoi', scale=78, cls=0)
mat('woolf', ['#ffffff', '#faf5ea', '#e8dec8', '#c4b698'], 'voronoi', scale=120, cls=0)
mat('angora', ['#d8ccc4', '#efe8e2', '#fbf8f5', '#ffffff'], scale=110, stretch=(1, 0.3, 1), detail=12, rough=0.8)
mat('fur', ['#54371f', '#7c5633', '#946a42', '#b48c5e'], scale=150, stretch=(1, 0.16, 1), detail=8, rough=0.7)
mat('furw', ['#45423e', '#6c6761', '#8c867c', '#b8b1a4'], scale=150, stretch=(1, 0.16, 1), detail=8, rough=0.7)
mat('furs', ['#6e3c1a', '#9a5a2a', '#b06c38', '#cc9058'], scale=150, stretch=(1, 0.16, 1), detail=8, rough=0.7, over=(42, 0.68, 0.03, ['#e0d0b0', '#f4ecd8']))
mat('furb', ['#1c1815', '#322a24', '#4a3f35', '#6c6053'], scale=150, stretch=(1, 0.16, 1), detail=8, rough=0.7)
mat('skin', ['#b08c68', '#cbab88', '#dcc2a2', '#ead6bc'], scale=10, detail=8)
mat('leather', ['#6a3a1c', '#844c26', '#9a5e32', '#ae7244'], scale=60, detail=12, rough=0.74)
mat('bone', ['#a08c68', '#cfc0a0', '#e8dcc4', '#f4ecdc'], scale=14, stretch=(1, 1, 0.3), detail=9)
mat('boneE', ['#8a7450', '#b8a27c', '#d4c4a4', '#e4d8bc'], scale=24, detail=9)
mat('antler', ['#4c3420', '#7c5c3c', '#a88860', '#d8c4a0'], scale=30, stretch=(1, 1, 0.12), detail=8)
mat('tusk', ['#c4ac7c', '#e4d4ac', '#f4ead0', '#fffaec'], scale=12, stretch=(1, 1, 0.3), cls=1)
mat('lard', ['#d8c8a8', '#ece0c8', '#f8f0e0', '#fffcf4'], scale=8, detail=6, cls=1)
mat('blubber', ['#c89c8c', '#e4c4b4', '#f0dcd0', '#d8a090'], scale=9, detail=5, cls=1)
mat('sealskin', ['#22262a', '#3c4248', '#5c646c', '#7c848a'], scale=12, detail=6, cls=1)
mat('vane', ['#a8a49c', '#dcd8d0', '#f4f2ec', '#ffffff'], 'bands', scale=46, stretch=(1, 1, 1), distort=1.5, cls=2)
mat('quill', ['#cfc4a4', '#ece4cc', '#f8f4e8'], scale=20, cls=1)
mat('kelp', ['#22300f', '#3f4c18', '#5f6a24', '#86883a'], scale=14, stretch=(1, 1, 0.3), cls=2)
mat('oldcoin', ['#4a3a14', '#8a6c24', '#c0983c', '#e8cc78'], scale=30, detail=8, over=(12, 0.6, 0.06, ['#2f5a48', '#437a60']), cls=1)
mat('wood', ['#7a5228', '#a4743e', '#bd8c52', '#d0a56c'], scale=30, stretch=(1, 1, 0.06), detail=7)
mat('iron', ['#2c2c30', '#4c4c52', '#74747a', '#9c9ca2'], scale=18, detail=8, cls=1)
mat('paper', ['#b08c50', '#d0b07a', '#e4cb9c', '#efdcb8'], scale=7, detail=10, rough=0.7, over=(5, 0.63, 0.1, ['#8a6430', '#a47c44']))
mat('ink', ['#3a2410', '#4c3018'], scale=10)
mat('wax', ['#6a0c10', '#9c1a1c', '#c43430'], scale=14, cls=1)
mat('ribbon', ['#6a1414', '#94221e', '#b03a30'], scale=30)
mat('dung', ['#2a1c0e', '#443017', '#604822', '#80663a'], scale=60, detail=12, rough=0.78, over=(130, 0.62, 0.03, ['#a08440', '#c4a862'], (1, 1, 0.12)))
mat('hole', ['#0a0806', '#161008'], scale=10)
mat('plank', ['#96683a', '#b8874e', '#caa067', '#dab984'], scale=30, stretch=(1, 1, 0.05), detail=7, distort=0.4)
mat('ropem', ['#7c5c2c', '#a88444', '#c8a666', '#dcc088'], 'bands', scale=60, stretch=(1, 1, 1.0), distort=1.0, detail=3)
mat('linen', ['#c8baa0', '#d8ccb2', '#e4dac4', '#eee6d4'], 'cells', scale=560)
mat('feltm', ['#8a8478', '#9c968a', '#aca69a', '#bab4a8'], scale=200, detail=12, rough=0.82)
mat('ingotCu', ['#a85c34', '#bd6e40', '#cc7e4e', '#dc9668'], scale=70, detail=11, rough=0.75, cls=1)
mat('ingotFe', ['#6e7278', '#83878e', '#959aa1', '#b0b5bc'], scale=70, detail=11, rough=0.75, cls=1)
mat('ingotAu', ['#cc9620', '#e2ae30', '#f0c044', '#ffd870'], scale=70, detail=11, rough=0.75, cls=1)
mat('brickm', ['#7c3a26', '#9c4f38', '#b26248', '#c67e62'], scale=60, detail=12, rough=0.76, over=(120, 0.64, 0.03, ['#5c2a1c', '#d8a890']))
mat('glassm', ['#9cc4b8', '#c4e0d8', '#e0f0ec'], scale=5, cls=3)
mat('sack', ['#94744a', '#ab8a5a', '#bd9c6c', '#cfb082'], 'cells', scale=520)
mat('white', ['#dcd8cc', '#f4f2ea', '#ffffff'], scale=20, detail=8)
mat('soapm', ['#c8b88c', '#e0d2a8', '#f0e6c8'], scale=10, detail=5, cls=1)

ITEMS = {}
def item(*ids):
    def d(f):
        for i in ids: ITEMS[i] = f
        return f
    return d


# ---------- the woods and the fields ----------
@item('madera')
def _(B, hi):
    L, r, na, nf, ns = 0.42, 0.095, *((44, 14, 50) if hi else (13, 3, 7)); V, F, Lc = [], [], []; n = na + nf
    for i in range(ns + 1):
        x = L * (i / ns - 0.5); y0 = 0.012 * math.sin(i / ns * 2.6)
        for j in range(n):
            if j <= na: a = math.pi * j / na; k = r * (1 + 0.05 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, x * 5))) + (0.07 * noise.ridged_multi_fractal(Vector((math.cos(a) * 9, math.sin(a) * 9, x * 11)), 1, 2, 4, 1, 2) * 0.35 if hi else 0.02)); y, z = math.cos(a) * k, math.sin(a) * k * 1.05
            else: u = (j - na) / nf; y = -r + 2 * r * u; z = 0.008 * math.sin(u * 7 + x * 9) + (0.006 * noise.fractal(Vector((u * 14, x * 5, 3)), 1, 2, 4) if hi else 0)
            V.append((x, y + y0, z)); Lc.append((y, z, x))
    for i in range(ns):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
    side = len(F)
    for i, s in ((0, 1), (ns, -1)):
        V.append((L * (i / ns - 0.5) - s * 0.004, 0.012 * math.sin(i / ns * 2.6), r * 0.42)); Lc.append((0, r * 0.42, 0)); c = len(V) - 1
        for j in range(n): F.append((c, i * n + (j + 1) % n, i * n + j)[::s])
    B.add(V, F, (lambda f: ('bark' if f % n < na else 'split') if f < side else 'rings'), 1, T(rx=2.55, z=0.05), Lc)
    B.tube([(0.07, -0.03, 0.03), (0.075, -0.075, 0.02), (0.085, -0.1, 0.022)], [0.02, 0.016, 0.014], 'bark', 7, cap='rings')

@item('fibra')
def _(B, hi): bundle(B, 46, 0.36, 0.034, 'grassT', 0.0052, 2.3, 'grass', True, 0.0045, dl=0.2)

@item('straw')
def _(B, hi): bundle(B, 46, 0.38, 0.042, 'straw', 0.0031, 1.7, 'straw', False, 0.0045)

@item('heno')
def _(B, hi):
    B.lump((0.135, 0.115, 0.065), 'hayT', hi, 2, 0.35, 2.2, 4, 0.55, T(z=0.05), base=-0.05)
    for i in range(130):
        a, b = B.R.uniform(0, TAU), B.R.uniform(0.05, 1.45); d = Vector((math.cos(a) * math.cos(b) * 0.145, math.sin(a) * math.cos(b) * 0.125, math.sin(b) * 0.075 + 0.05)); t = B.R.uniform(0, TAU); l = B.R.uniform(0.05, 0.11); e = Vector((math.cos(t), math.sin(t), B.R.uniform(-0.5, 0.35))) * l
        B.blade([d - e * 0.5, d + Vector((0, 0, 0.012)), d + e * 0.5], [0.0026, 0.0034, 0.001], 'hayT', tint=B.R.uniform(0.75, 1.1))

def wheat(B, cx=0):
    for i in range(20):
        a, k = i * 2.39996, math.sqrt((i + 0.5) / 20); y, z = math.cos(a) * 0.03 * k, math.sin(a) * 0.022 * k + 0.025; g = 1 + 1.3 * B.R.uniform(0.7, 1.2)
        P = [(-0.21 + B.R.uniform(-0.02, 0.02), y * 1.7, max(0.004, z * 1.3)), (-0.05, y, z), (0.05, y * 1.2, z), (0.17 + B.R.uniform(-0.03, 0.03), y * g, 0.012 + z * g * 0.9)]
        B.tube(P, [0.0026, 0.0024, 0.0022, 0.0018], 'straw', 4, B.R.uniform(0.8, 1.05)); e = Vector(P[-1]); d = (e - Vector(P[-2])).normalized()
        B.tube([e, e + d * 0.018, e + d * 0.045 + Vector((0, 0, -0.002)), e + d * 0.066 + Vector((0, 0, -0.006))], [0.004, 0.0085, 0.0075, 0.002], 'ear', 6, B.R.uniform(0.85, 1.1), wob=lambda a, s: 1 + 0.22 * math.sin(s * 900) * math.cos(a * 2))
        for q in range(2): B.blade([e + d * 0.04, e + d * 0.08 + Vector((0, B.R.uniform(-0.012, 0.012), B.R.uniform(-0.004, 0.012)))], [0.001, 0.0004], 'strawT')
    for o in (-0.006, 0.006): B.tube([(o, math.cos(TAU * j / 14) * 0.036, math.sin(TAU * j / 14) * 0.028 + 0.028) for j in range(15)], 0.0045, 'straw', 5)
item('trigo')(lambda B, hi: wheat(B))

@item('bellota')
def _(B, hi):
    for M, s in ((T(0, 0, 0.019, 0, 1.35, 0.4), 1.0), (T(0.045, 0.045, 0.017, 0, 1.75, 2.3), 0.88)):
        S = M @ Matrix.Scale(s * 1.35, 4); n = 24 if hi else 12
        B.lathe([(0.001, 0.034), (0.003, 0.031), (0.0085, 0.026), (0.0118, 0.016), (0.0122, 0.006), (0.0115, -0.002)][::-1], n, 'acorn', M=S)
        B.lathe([(0.002, -0.0125), (0.008, -0.011), (0.0132, -0.006), (0.0145, 0.0005), (0.0138, 0.0035), (0.0118, 0.0035)], n, 'cup', M=S)
        B.tube([(0, 0, -0.011), (0.001, 0, -0.018), (0.004, 0, -0.024)], [0.0022, 0.0016, 0.0018], 'cup', 5, M=S)

@item('pina')
def _(B, hi):
    B.tube([(-0.05, 0, 0), (-0.02, 0, 0), (0.03, 0, 0), (0.058, 0, 0)], [0.012, 0.026, 0.02, 0.004], 'cone', 8, 0.5)
    N = 62
    for i in range(N):
        u = i / N; a = i * 2.39996; x = -0.052 + 0.112 * u; r = 0.036 * math.sin(math.pi * min(1, (u * 0.86 + 0.16))) ** 0.75; d = Vector((0, math.cos(a), math.sin(a))); o = Vector((x, 0, 0)); f = 0.75 - u * 0.2; w = 0.0115 * (1 - 0.55 * u); s = Vector((0, -math.sin(a), math.cos(a)))
        b, t = o + d * r * 0.55, o + d * r + Vector((0.013 * f + 0.004, 0, 0)); n = (t - b).normalized().cross(s)
        V = [b - s * w * 0.6, b + s * w * 0.6, t + s * w, t - s * w, t + d * 0.006 + n * 0.001, b * 0.4 + t * 0.6 + n * 0.006]
        B.add(V, [(0, 1, 5), (1, 2, 5), (2, 4, 5), (4, 3, 5), (3, 0, 5), (0, 3, 4, 2, 1)], 'cone', B.R.uniform(0.8, 1.15), Matrix.Translation((0, 0, 0.04)))

@item('willow_bark')
def _(B, hi):
    for k, (y, rz, L, R) in enumerate(((-0.03, 0.12, 0.25, 0.019), (0.022, -0.1, 0.22, 0.016), (0.0, 0.45, 0.19, 0.014))):
        z = 0.022 + (0.03 if k == 2 else 0)
        def f(u, v, L=L, R=R, k=k): a = -0.7 + (u * 4.3) + 0.25 * math.sin(v * 5 + k); r = R * (0.75 + 0.35 * u) + 0.002 * math.sin(v * 13 + k); return ((v - 0.5) * L + 0.008 * math.sin(u * 9), math.cos(a) * r, math.sin(a) * r)
        B.sheet(f, 24 if hi else 9, 24 if hi else 6, 'willow', 0.0032, 'willowin', M=T(0, y, z, rz=rz), sc=(0.08, L))

def leafy(B, M, L, w, tint=1.0, m='leaf', curl=0.2): B.blade([(0, 0, 0), (L * 0.3, 0, L * curl * 0.5), (L * 0.65, 0, L * curl * 0.4), (L, 0, -L * curl * 0.3)], [w * 0.25, w, w * 0.8, w * 0.05], m, side=(0, 1, 0), M=M, tint=tint)

@item('mint')
def _(B, hi):
    for k, (rz, y) in enumerate(((0.25, 0.012), (-0.2, -0.012), (0.0, 0.0))):
        M0 = T(-0.09, y, 0.008 + k * 0.008, 0, -0.06, rz); B.tube([(0, 0, 0), (0.09, 0, 0.008), (0.2, 0, 0.004)], [0.0028, 0.0024, 0.0014], 'stem', 5, (1, 0.8, 0.9), M=M0)
        for i in range(7):
            u = 0.055 + i * 0.023; s = 0.038 * (1 - i * 0.085)
            for q in (0, 1): leafy(B, M0 @ T(u, 0, 0.007, (0.5 if i % 2 else -0.4) * (1 - 2 * q), -0.45, (1.15 - i * 0.06) * (1 - 2 * q)), s, s * 0.36, B.R.uniform(0.85, 1.25))

@item('chamomile')
def _(B, hi):
    for k in range(7):
        rz = (k - 3) * 0.16; L = 0.15 + B.R.uniform(-0.03, 0.04); M0 = T(-0.1, (k - 3) * 0.004, 0.006 + (k % 3) * 0.009, 0, 0, rz); B.tube([(0, 0, 0), (L * 0.5, 0, 0.006), (L, 0, 0.016)], [0.0018, 0.0015, 0.0013], 'stem', 4, M=M0)
        H = M0 @ T(L, 0, 0.018, B.R.uniform(-0.5, 0.5), 0.75 + B.R.uniform(-0.3, 0.3), 0); B.lathe([(0.006, 0), (0.0066, 0.003), (0.004, 0.0068), (0.001, 0.008)], 8, 'yolk', M=H)
        for i in range(12): a = TAU * i / 12; B.blade([(0.005, 0, 0.001), (0.013, 0, 0.001), (0.0185, 0, -0.003)], [0.002, 0.0036, 0.0022], 'petal', side=(0, 1, 0), fold=0.1, M=H @ Matrix.Rotation(a, 4, 'Z'), tint=B.R.uniform(0.93, 1))
        for i in range(3): leafy(B, M0 @ T(L * (0.2 + i * 0.22), 0, 0.005, 0, -0.3, (0.7 if i % 2 else -0.7)), 0.03, 0.0035, 1.1)
    B.tube([(0.0, math.cos(TAU * j / 10) * 0.017, math.sin(TAU * j / 10) * 0.012 + 0.014) for j in range(11)], 0.0025, 'straw', 4)

def sapling(B, fruit):
    B.lump((0.062, 0.062, 0.05), 'soil', False, 2, 0.25, 2.4, 6, M=T(z=0.045), base=-0.045); B.tube([(math.cos(TAU * j / 14) * 0.05, math.sin(TAU * j / 14) * 0.05, 0.085) for j in range(15)], 0.004, 'straw', 5)
    B.tube([(0, 0, 0.08), (0.006, 0.002, 0.17), (-0.004, 0, 0.27), (0.004, 0.003, 0.36)], [0.0085, 0.007, 0.0055, 0.003], 'bark', 6, fruit)
    for i in range(6):
        a = i * 2.4; z = 0.17 + i * 0.033; L = 0.1 - i * 0.008; d = Vector((math.cos(a), math.sin(a), 0.75)).normalized(); o = Vector((0, 0, z)); B.tube([o, o + d * L * 0.55, o + d * L + Vector((0, 0, 0.01))], [0.004, 0.0028, 0.0016], 'bark', 5, fruit)
        for j in range(6): p = o + d * L * (0.35 + j * 0.13); leafy(B, Matrix.Translation(p) @ T(0, 0, 0, B.R.uniform(-0.6, 0.6), -0.3, a + (1 if j % 2 else -1) * 1.0 + B.R.uniform(-0.3, 0.3)), 0.045, 0.0125, B.R.uniform(0.85, 1.2))
item('pear_sapling')(lambda B, hi: sapling(B, 1.0))
item('cherry_sapling')(lambda B, hi: sapling(B, (0.95, 0.6, 0.55)))

# Seeds: a pinch of them, each of its kind (real shapes, two to three times their size: at their own they would not be seen)
def seeds(size, m, cols, n=34, spread=0.045, shape=None):
    def f(B, hi):
        for i in range(n):
            a, k = i * 2.39996, math.sqrt((i + 0.4) / n); lay = max(0, 1 - k * 1.25); h = size[2] * (0.9 + lay * 3.2 * B.R.uniform(0.4, 1)); c = lin(B.R.choice(cols)); t = B.R.uniform(0.88, 1.08); c = [min(1, x * t) for x in c]
            M = T(math.cos(a) * spread * k * B.R.uniform(0.9, 1.2), math.sin(a) * spread * k * B.R.uniform(0.9, 1.2), h, B.R.uniform(-0.5, 0.5) * (1 + lay), B.R.uniform(-0.4, 0.4) * (1 + lay), B.R.uniform(0, TAU))
            B.lump(size, m, False, 1, 0.08, 1.5, i, c, M, f=shape)
    return f
drop = lambda q, p: Vector((q.x * (1 + 0.1 * p.x), q.y * (1 - 0.55 * max(0, p.x)), q.z * (1 - 0.4 * max(0, p.x))))
crease = lambda q, p: Vector((q.x, q.y, q.z - 0.45 * math.exp(-(p.y * 4) ** 2) * max(0, p.z)))
item('semilla_nabo')(seeds((0.0045, 0.0043, 0.0042), 'seed', ['#5c2c20', '#7a3c28', '#43221c'], 48, 0.036))
item('seed_cabbage')(seeds((0.0046, 0.0044, 0.0043), 'seed', ['#3a2a22', '#57402e', '#2c2422'], 48, 0.036))
item('semilla_fresa')(seeds((0.0042, 0.0028, 0.0022), 'seed', ['#c8942c', '#d8ac4a', '#a87420'], 54, 0.036, drop))
item('semilla_zanahoria')(seeds((0.0066, 0.0026, 0.0018), 'seedD', ['#a88a54', '#8c6e3c', '#c4a870'], 54, 0.04))
item('semilla_tomate')(seeds((0.0072, 0.0058, 0.0019), 'seedD', ['#e0c890', '#d0b478', '#ecd8a8'], 44, 0.042, drop))
item('semilla_maiz')(seeds((0.0115, 0.0092, 0.0052), 'seed', ['#e8a81c', '#f4c038', '#d89414'], 30, 0.044, drop))
item('semilla_trigo')(seeds((0.0105, 0.0048, 0.0044), 'seed', ['#c89448', '#d8a85c', '#b47e34'], 42, 0.042, crease))
item('semilla_calabaza')(seeds((0.0155, 0.0095, 0.0028), 'seedD', ['#ece0bc', '#f4ecd0', '#dccca0'], 24, 0.05, drop))
item('semilla_manzano')(seeds((0.0088, 0.005, 0.0034), 'seed', ['#4a2410', '#6a3818', '#38180c'], 28, 0.036, drop))
item('abono')(lambda B, hi: (B.lump((0.13, 0.12, 0.075), 'soil', hi, 2, 0.3, 2.6, 9, 1.0, T(z=0.045), fine=0.1, ffreq=5, base=-0.045), [B.lump((s, s, s * 0.8), 'soil', False, 1, 0.4, 2, i, B.R.uniform(0.7, 1.3), T(math.cos(i * 2.4) * 0.12 * B.R.uniform(0.8, 1.15), math.sin(i * 2.4) * 0.11 * B.R.uniform(0.8, 1.15), s * 0.6)) for i in range(12) for s in [B.R.uniform(0.008, 0.017)]], [B.blade([(x, y, 0.1 - r * 0.45), (x + 0.02 * math.cos(i), y + 0.02 * math.sin(i), 0.104 - r * 0.45)], 0.003, 'strawT') for i in range(12) for r in [B.R.uniform(0, 0.09)] for x, y in [(math.cos(i * 2) * r, math.sin(i * 2) * r)]]))
item('manure')(lambda B, hi: [B.lump((0.052 * s, 0.046 * s, 0.034 * s), 'dung', hi, 2, 0.3, 2, 20 + i, 1, T(x, y, z, rz=i), fine=0.09, ffreq=5) for i, (x, y, z, s) in enumerate(((0, 0, 0.03, 1.25), (0.075, 0.02, 0.026, 1), (-0.065, 0.035, 0.026, 1.05), (0.02, -0.07, 0.024, 0.95), (0.012, 0.012, 0.075, 0.95), (-0.03, -0.055, 0.02, 0.7)))])
item('clay')(lambda B, hi: (B.lump((0.105, 0.085, 0.062), 'claym', hi, 3, 0.24, 1.5, 3, 1, T(z=0.05), fine=0.02, f=lambda q, p: q * (1 - 0.13 * sum(math.exp(-((p - d).length / 0.24) ** 2) for d in (Vector((0.3, -0.5, 0.8)).normalized(), Vector((-0.05, -0.45, 0.9)).normalized(), Vector((-0.4, -0.35, 0.85)).normalized()))), base=-0.05), B.lump((0.036, 0.03, 0.024), 'claym', hi, 2, 0.3, 1.8, 8, 1, T(0.12, 0.05, 0.02), base=-0.02)))

# ---------- stone and ore ----------
def rocks(m, S, facet=9, fine=0.09, bits=None, amp=0.3):
    def f(B, hi):
        for i, (x, y, r) in enumerate(S):
            B.lump((r, r * 0.86, r * 0.74), m, hi, 2, amp, 1.4, 30 + i * 3 + len(m), 1, T(x, y, r * 0.55, rz=i * 1.9), facet, fine, 6, base=-r * 0.55)
            if bits:
                for j in range(bits[1]): a = j * 2.4 + i; d = Vector((math.cos(a) * 0.8, math.sin(a) * 0.72, 0.15 + 0.62 * ((j * 0.37) % 1))) * r * 0.86; B.lump((r * 0.17,) * 3, bits[0], False, 1, 0.5, 2, j + 3, 1, Matrix.Translation((x, y, r * 0.55)) @ Matrix.Translation(d), 4, flat=True)
    return f
item('piedra')(rocks('stone', ((0, 0, 0.085),)))
item('carbon')(rocks('coal', ((0, 0, 0.062), (0.085, 0.03, 0.043), (0.01, -0.082, 0.036), (-0.07, 0.045, 0.031)), 16, 0.035))
item('cobre')(rocks('copperore', ((0, 0, 0.088), (0.1, -0.045, 0.036)), 9, 0.09, ('copperbit', 7)))
item('hierro')(rocks('ironore', ((0, 0, 0.088), (-0.095, -0.05, 0.036)), 8, 0.1, ('ironbit', 5)))
item('oro')(rocks('goldore', ((0, 0, 0.084), (0.092, 0.045, 0.034)), 11, 0.08, ('goldbit', 9)))

@item('amatista')
def _(B, hi):
    B.lump((0.075, 0.062, 0.034), 'stoneD', hi, 2, 0.3, 1.6, 41, 1, T(z=0.022), 5, base=-0.022)
    for i in range(17): a, k = i * 2.39996, math.sqrt(i / 17); h = 0.062 * (1.25 - k) * B.R.uniform(0.75, 1.25) + 0.012; r = 0.0125 * (1.15 - 0.45 * k); B.crystal(6, r, h, r * 1.7, 'amethyst', T(math.cos(a) * 0.05 * k, math.sin(a) * 0.04 * k, 0.026) @ Matrix.Rotation(0.75 * k, 4, Vector((-math.sin(a), math.cos(a), 0))), B.R.uniform(0.85, 1.1), B.R)

def gem(m, n, r, h, tip, extra):
    def f(B, hi):
        B.lump((0.058, 0.05, 0.03), 'stoneD', hi, 2, 0.3, 1.6, 47 + n, 1, T(z=0.02), 6, base=-0.02)
        for i in range(extra + 1): k = 0 if i == 0 else 1; a = i * 2.2 + 0.4; s = 1 if i == 0 else B.R.uniform(0.45, 0.65); B.crystal(n, r * s, h * s, tip * s, m, T(math.cos(a) * 0.024 * k, math.sin(a) * 0.02 * k, 0.03 - 0.008 * k) @ Matrix.Rotation(0.25 + 0.5 * k, 4, Vector((-math.sin(a), math.cos(a), 0))), 1, B.R)
    return f
item('esmeralda')(gem('emerald', 6, 0.0185, 0.062, 0.006, 3))
item('rubi')(gem('ruby', 6, 0.0235, 0.034, 0.013, 3))

@item('diamante')
def _(B, hi):
    B.lump((0.056, 0.05, 0.028), 'stoneD', hi, 2, 0.3, 1.6, 59, (0.75, 0.8, 0.95), T(z=0.018), 6, base=-0.018)
    def octa(r, M): V = [(r, 0, 0), (0, r, 0), (-r, 0, 0), (0, -r, 0), (0, 0, r * 1.08), (0, 0, -r * 1.08)]; B.add(V, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)], 'diamond', 1, M, flat=True)
    octa(0.032, T(0, 0, 0.057, 0.25, 0.2, 0.4)); octa(0.014, T(0.034, 0.014, 0.036, 0.5, 0.1, 1)); octa(0.011, T(-0.028, -0.022, 0.034, 0.2, 0.6, 2))

@item('fosil_concha')
def _(B, hi):
    B.lump((0.1, 0.085, 0.034), 'sandstone', hi, 2, 0.22, 1.5, 61, 1, T(z=0.024), 5, base=-0.024); P, r = [], []; n = 120 if hi else 44
    for i in range(n): u = i / (n - 1); a = u * TAU * 2.6; R = 0.007 * math.exp(a * 0.135) + 0.002; P.append((math.cos(a) * R * 0.95, math.sin(a) * R * 0.95, 0.052 - 0.004 * u)); r.append((0.0036 * math.exp(a * 0.125)) * (1 + 0.13 * math.sin(a * 11)))
    B.tube(P, r, 'fossil', 12 if hi else 8, squash=0.75)

@item('fosil_hueso')
def _(B, hi): B.lump((0.115, 0.07, 0.036), 'sandstone', hi, 2, 0.24, 1.5, 63, 1, T(z=0.026), 6, base=-0.026); longbone(B, hi, 0.15, 0.0105, T(0, 0, 0.056, rz=0.25), 'fossil')

@item('fosil_ambar')
def _(B, hi):
    B.lump((0.05, 0.04, 0.032), 'amber', hi, 2, 0.25, 1.5, 65, 1, T(z=0.03), fine=0.01); c = Vector((0.004, 0, 0.0615))
    B.tube([c + Vector((-0.008, 0, 0)), c, c + Vector((0.006, 0, 0)), c + Vector((0.01, 0, 0))], [0.0016, 0.0028, 0.0022, 0.001], 'hole', 6)
    for i in range(6): s = 1 if i % 2 else -1; x = -0.004 + (i // 2) * 0.004; B.tube([c + Vector((x, 0, 0)), c + Vector((x * 1.4, s * 0.007, 0.0005)), c + Vector((x * 1.9, s * 0.011, -0.003))], 0.0005, 'hole', 3)

@item('ice_block')
def _(B, hi): B.lump((0.13, 0.1, 0.09), 'ice', hi, 3, 0.05, 1.5, 67, 1, T(z=0.085), fine=0.015, f=lambda q, p: Vector([math.copysign(abs(c) ** 0.28, c) * 0.92 for c in p]) * (1 + 0.04 * noise.noise(p * 2.5)))

# ---------- the hunt ----------
def longbone(B, hi, L, r, M, m='bone'):
    n = 20 if hi else 9; P = [(L * (u - 0.5), 0.006 * math.sin(u * 3.1), 0) for u in [0.06, 0.13, 0.3, 0.5, 0.7, 0.87, 0.94]]; B.tube(P, [r * 1.5, r * 1.12, r * 0.9, r * 0.85, r * 0.9, r * 1.15, r * 1.5], m, n, M=M)
    for s in (-1, 1):
        for q in (-1, 1): B.lump((r * 1.35, r * 1.2, r * 1.3), m, hi, 2 if hi else 1, 0.12, 2, 3 + q, 0.97, M @ T(s * L * 0.455, q * r * 0.95 + (0.0012 if s > 0 else 0), 0), fine=0.02)
item('hueso')(lambda B, hi: longbone(B, hi, 0.24, 0.0155, T(z=0.022, rz=0.3)))

def hide(m, w, l, legs=True, tail=0.0):
    """A hide laid on the ground, hair up, its edges and legs a little curled over what is under it."""
    def f(B, hi):
        def edge(v): a = math.sin(math.pi * v); b = 0.62 + 0.38 * a ** 0.6; return b + (0.42 * math.exp(-((v - 0.17) / 0.065) ** 2) + 0.42 * math.exp(-((v - 0.82) / 0.065) ** 2) if legs else 0) - 0.42 * math.exp(-((v - 1.0) / 0.07) ** 2) - 0.25 * math.exp(-(v / 0.06) ** 2)
        def g(u, v): x = u * 2 - 1; e = edge(max(0, min(1, v))); X = x * e * w; Y = (v - 0.5) * 2 * l; z = 0.01 + 0.012 * noise.noise(Vector((X * 9, Y * 7, len(m)))) + 0.02 * abs(x) ** 5 * (0.4 + noise.noise(Vector((v * 5, x, 7)))) + 0.012 * math.exp(-(x * 3) ** 2); return (X + 0.004 * noise.noise(Vector((v * 14, x, 2))) * abs(x) ** 3, Y, max(0.006, z + 0.006))
        B.sheet(g, 40 if hi else 12, 60 if hi else 28, m, 0.006, 'skin', sc=(w * 2, l * 2))
        if tail: B.tube([(0, -l * 0.98, 0.02), (0.02, -l - tail * 0.5, 0.022), (0.05, -l - tail, 0.016)], [0.012, 0.024, 0.006], m, 8, squash=0.7)
    return f
item('piel')(hide('fur', 0.115, 0.165))
item('wolf_hide')(hide('furw', 0.14, 0.2, tail=0.13))
item('legend_stag_hide')(hide('furs', 0.17, 0.24, tail=0.05))
item('legend_boar_hide')(hide('furb', 0.17, 0.22, tail=0.05))

@item('cuero')
def _(B, hi):
    def g(u, v): a = u * TAU * 2.3; r = 0.018 + 0.0062 * a / TAU * 2.1; return (((v - 0.5) * 0.27) + 0.006 * math.sin(a), math.cos(a) * r, math.sin(a) * r)
    B.sheet(g, 70 if hi else 34, 10 if hi else 4, 'leather', 0.0035, 'skin', M=T(z=0.05), sc=(0.5, 0.27))
    for x in (-0.06, 0.06): B.tube([(x, math.cos(TAU * j / 16) * 0.05, math.sin(TAU * j / 16) * 0.05 + 0.05) for j in range(17)], 0.003, 'straw', 5)

def fleece(m, S, amp=0.35, fr=3.2, fine=0.12):
    return lambda B, hi: [B.lump((r, r * 0.86, r * 0.66), m, hi, 3 if i == 0 else 2, amp * 0.55, fr * 0.8, 70 + i + len(m) * 3, B.R.uniform(0.94, 1.03), T(x, y, z, rz=i * 1.3), fine=fine, ffreq=4, base=-z) for i, (x, y, z, r) in enumerate(S)]
item('lana')(fleece('wool', ((0, 0, 0.05, 0.095), (0.075, 0.03, 0.036, 0.056), (-0.07, 0.035, 0.036, 0.058), (0.02, -0.062, 0.034, 0.052), (0.01, 0.02, 0.095, 0.056))))
item('lana_fina')(fleece('woolf', ((0, 0, 0.046, 0.092), (0.06, -0.035, 0.034, 0.055), (-0.055, 0.04, 0.034, 0.052), (0.0, 0.01, 0.082, 0.05)), 0.24, 4.4, 0.08))
item('angora')(fleece('angora', ((0, 0, 0.045, 0.078), (0.045, 0.03, 0.034, 0.046), (-0.045, 0.02, 0.034, 0.045)), 0.16, 5.5, 0.16))

@item('manteca')
def _(B, hi): B.lump((0.078, 0.06, 0.046), 'lard', hi, 2, 0.18, 1.5, 81, 1, T(z=0.04), 5, 0.015, base=-0.04); B.lump((0.04, 0.034, 0.026), 'lard', hi, 2, 0.2, 1.7, 83, 0.98, T(0.082, 0.028, 0.022), 4, 0.015, base=-0.022)

def rack(B, M, s=1.0, side=1, m='antler', tips=5):
    P = [Vector((0, 0, 0)), Vector((0.03, 0.03 * side, 0.05)), Vector((0.035, 0.08 * side, 0.12)), Vector((0.0, 0.12 * side, 0.2)), Vector((-0.06, 0.125 * side, 0.28)), Vector((-0.12, 0.1 * side, 0.33))]; P = [p * s for p in P]; B.tube(P, [0.017 * s, 0.0145 * s, 0.013 * s, 0.0115 * s, 0.009 * s, 0.0022 * s], m, 8, M=M)
    B.lump((0.0225 * s, 0.0225 * s, 0.009 * s), m, False, 1, 0.3, 5, 4, 0.8, M)
    for i, (k, d, l) in enumerate(((0.45, (0.9, 0.15, 0.55), 0.09), (1.7, (0.95, 0.2, 0.5), 0.075), (3.0, (0.85, 0.3, 0.75), 0.09), (3.9, (0.35, 0.75, 0.9), 0.085), (4.4, (-0.1, -0.75, 1), 0.06))[:tips]):
        j = int(k); o = P[j].lerp(P[j + 1], k - j); d = Vector((d[0], d[1] * side, d[2])).normalized(); B.tube([o, o + d * l * s * 0.5 + Vector((0, 0, -0.004)), o + d * l * s + Vector((0, 0, 0.012 * s))], [0.0105 * s, 0.0075 * s, 0.0015 * s], m, 7, M=M)
item('asta')(lambda B, hi: rack(B, T(-0.15, 0.03, 0.02, rx=1.35, ry=1.05, rz=0.2)))
item('colmillo')(lambda B, hi: B.tube([(0.07 * math.cos(a) - 0.01, 0.07 * math.sin(a) - 0.045, 0.0125) for a in [0.15 + 2.5 * i / 9 for i in range(10)]], [0.0125, 0.0125, 0.012, 0.0112, 0.0102, 0.009, 0.0076, 0.006, 0.0038, 0.0006], 'tusk', 16 if hi else 9, cap='boneE', squash=0.78))

@item('plumas')
def _(B, hi):
    for k, (rz, y, L, t) in enumerate(((0.1, 0, 0.21, (1, 1, 1)), (-0.45, -0.03, 0.17, (0.62, 0.52, 0.42)), (0.6, 0.035, 0.16, (0.86, 0.82, 0.76)))):
        M = T(-0.02, y, 0.006 + k * 0.006, rz=rz); z = lambda u: 0.022 * math.sin(math.pi * u); P = [(L * (u - 0.5), 0.012 * math.sin(2.4 * u), z(u)) for u in [i / 8 for i in range(9)]]; B.tube(P, [0.0021, 0.002, 0.0018, 0.0015, 0.0013, 0.001, 0.0008, 0.0006, 0.0003], 'quill', 5, M=M)
        w = [0, 0, 0.011, 0.0165, 0.018, 0.0175, 0.0155, 0.011, 0.001]
        for s in (-1, 1):
            V, F, Lc = [], [], []
            for i in range(1, 9): p = Vector(P[i]); ww = w[i] * (0.75 if s < 0 else 1); V += [p, p + Vector((-ww * 0.55, s * ww * 0.6, 0.003)), p + Vector((-ww * 1.2, s * ww, 0.0005 + 0.002 * (i % 2)))]; Lc += [(i * 0.02, 0, 0), (i * 0.02 + ww * 0.9, 0, 0), (i * 0.02 + ww * 1.8, 0, 0)]
            for i in range(7):
                for q in (0, 1): a = i * 3 + q; F.append((a, a + 1, a + 4, a + 3))
            B.add(V, F, 'vane', t, M, Lc)

def skull(B, hi, M, s=1.0):
    B.lump((0.082 * s, 0.066 * s, 0.07 * s), 'bone', hi, 3, 0.06, 1.8, 91, 1, M @ T(-0.012 * s, 0, 0.088 * s), fine=0.02)
    B.lump((0.046 * s, 0.05 * s, 0.045 * s), 'bone', hi, 2, 0.06, 2, 93, 0.97, M @ T(0.042 * s, 0, 0.052 * s), fine=0.02, f=lambda q, p: Vector((q.x, q.y * (0.86 if p.z < -0.2 else 1), q.z)))
    for q in (-1, 1): B.lump((0.012 * s, 0.0165 * s, 0.0155 * s), 'hole', False, 2, 0.05, 2, 1, 1, M @ T(0.07 * s, q * 0.0255 * s, 0.077 * s, rz=q * 0.35)); B.tube([(0.074 * s, q * 0.03 * s, 0.05 * s), (0.05 * s, q * 0.058 * s, 0.054 * s), (0.005 * s, q * 0.064 * s, 0.062 * s)], [0.009 * s, 0.0075 * s, 0.005 * s], 'bone', 6, M=M)
    B.lump((0.006 * s, 0.0065 * s, 0.0105 * s), 'hole', False, 1, 0, 1, 1, 1, M @ T(0.086 * s, 0, 0.052 * s))
    for i in range(8): a = (i - 3.5) * 0.24; B.lump((0.0042 * s, 0.0048 * s, 0.0085 * s), 'tusk', False, 1, 0, 1, i, 1, M @ T((0.036 + 0.048 * math.cos(a)) * s, 0.045 * math.sin(a) * s, 0.014 * s, rz=a))
item('calavera')(lambda B, hi: skull(B, hi, T(ry=0.0)))

def head(m, w, snout, B, hi, horns):
    B.lump((0.1, 0.07 * w, 0.075 * w), m, hi, 2, 0.06, 1.6, 95, 1, T(-0.02, 0, 0.085), fine=0.02); B.lump((0.09, 0.036 * w, 0.04 * w), m, hi, 2, 0.05, 1.6, 96, 0.9, T(0.085, 0, 0.062, ry=0.12), fine=0.02); B.lump((0.018, 0.028 * w * snout, 0.026 * w), 'leather', hi, 2, 0.05, 2, 97, 0.35, T(0.168, 0, 0.05))
    B.tube([(-0.05, 0, 0.075), (-0.105, 0, 0.055), (-0.13, 0, 0.052)], [0.058 * w, 0.066 * w, 0.07 * w], m, 14 if hi else 10, cap='skin')
    for q in (-1, 1): B.lump((0.0085, 0.006, 0.0095), 'hole', False, 1, 0, 1, 1, 1, T(0.045, q * 0.053 * w, 0.105)); B.blade([(0, 0, 0), (0.0, q * 0.035, 0.018), (-0.01, q * 0.075, 0.024)], [0.014, 0.021, 0.002], m, side=(1, 0, 0.35), fold=0.5, M=T(-0.045, q * 0.05 * w, 0.125)); B.lump((0.0045, 0.0035, 0.005), 'hole', False, 1, 0, 1, 1, 1, T(0.183, q * 0.012 * snout, 0.054))
    horns(B)
item('legend_stag_head')(lambda B, hi: head('furs', 1.0, 1.0, B, hi, lambda B: [rack(B, T(-0.02, q * 0.028, 0.145, rz=0), 1.0, q) for q in (-1, 1)]))
item('legend_boar_head')(lambda B, hi: head('furb', 1.2, 1.35, B, hi, lambda B: [B.tube([(0.125, q * 0.036, 0.045), (0.138, q * 0.058, 0.055), (0.135, q * 0.066, 0.08), (0.118, q * 0.06, 0.1)], [0.0085, 0.0085, 0.006, 0.0008], 'tusk', 7) for q in (-1, 1)] + [B.blade([(-0.1 + i * 0.02, 0, 0.15 - abs(i - 3) * 0.003), (-0.115 + i * 0.02, B.R.uniform(-0.01, 0.01), 0.185)], [0.009, 0.001], 'furb', side=(1, 0, 0)) for i in range(8)]))
item('baba')(lambda B, hi: (B.lump((0.085, 0.078, 0.05), 'slime', hi, 2, 0.16, 1.4, 99, 1, T(z=0.03), fine=0, base=-0.03), B.lump((0.03, 0.027, 0.018), 'slime', hi, 2, 0.1, 1.4, 98, 1.1, T(0.095, 0.03, 0.012), fine=0, base=-0.012), [B.lump((s, s, s), 'slime', False, 1, 0, 1, 1, 1.5, T(x, y, z)) for x, y, z, s in ((0.02, 0.01, 0.079, 0.007), (-0.03, -0.02, 0.072, 0.005), (0.035, -0.03, 0.063, 0.004))]))

@item('seaweed')
def _(B, hi):
    for k in range(11):
        a = (k - 5) * 0.23; L = 0.22 * B.R.uniform(0.75, 1.15); w = 0.0125; M = T(-0.09, (k - 5) * 0.004, 0.004 + (k % 4) * 0.006, rz=a); B.blade([(L * u, 0.012 * math.sin(u * 9 + k * 2), 0.01 * abs(math.sin(u * 6 + k))) for u in [i / 7 for i in range(8)]], [w * 0.3, w * 0.8, w, w * 0.95, w, w * 0.8, w * 0.6, w * 0.1], 'kelp', fold=0.3, tint=B.R.uniform(0.8, 1.25), M=M)
        if k % 3 == 0: B.lump((0.009, 0.007, 0.007), 'kelp', False, 1, 0, 1, 1, 1.3, M @ T(L * 0.4, 0.004, 0.012))

@item('moneda_antigua')
def _(B, hi):
    for M, sd in ((T(0, 0, 0.004), 1), (T(0.03, 0.012, 0.0085, 0.16, -0.2, 1), 2)):
        n = 40 if hi else 20; R = 0.026; w = lambda a, z, sd=sd: 1 + 0.03 * math.sin(a * 3 + sd) + 0.015 * math.sin(a * 7); B.lathe([(R * 0.96, -0.003), (R, -0.002), (R, 0.002), (R * 0.95, 0.0032), (R * 0.86, 0.0032), (R * 0.83, 0.0022), (0.0005, 0.0022)], n, 'oldcoin', M=M, wob=w)
        B.lump((0.0095, 0.0115, 0.0018), 'oldcoin', False, 2, 0.15, 2, sd, 1.15, M @ T(-0.001, 0.001, 0.0022)); B.lump((0.0045, 0.0045, 0.0014), 'oldcoin', False, 1, 0, 2, sd, 1.15, M @ T(0.0085, 0.002, 0.0022))

@item('flecha')
def _(B, hi):
    B.tube([(-0.33, 0, 0.014), (0.3, 0, 0.014)], 0.0042, 'wood', 7); V = [(0.29, 0.004, 0.014), (0.3, 0.0145, 0.014), (0.362, 0, 0.014), (0.3, -0.0145, 0.014), (0.29, -0.004, 0.014), (0.312, 0, 0.0185), (0.312, 0, 0.0095)]
    B.add(V, [(0, 1, 5), (1, 2, 5), (2, 3, 5), (3, 4, 5), (4, 0, 5), (1, 0, 6), (2, 1, 6), (3, 2, 6), (4, 3, 6), (0, 4, 6)], 'iron', 1.2, flat=True); B.tube([(0.268, 0, 0.014), (0.296, 0, 0.014)], 0.0056, 'straw', 7); B.tube([(-0.332, 0, 0.014), (-0.318, 0, 0.014)], 0.0052, 'tusk', 7)
    for a in (math.pi / 2, math.pi / 2 + TAU / 3, math.pi / 2 - TAU / 3): d = Vector((0, math.cos(a), math.sin(a))); o = Vector((0, 0, 0.014)); V = [o + Vector((-0.2, 0, 0)) + d * 0.004, o + Vector((-0.235, 0, 0)) + d * 0.02, o + Vector((-0.312, 0, 0)) + d * 0.022, o + Vector((-0.3, 0, 0)) + d * 0.004]; B.add(V, [(0, 1, 2, 3)], 'vane', (0.9, 0.42, 0.34) if a == math.pi / 2 else 1.0, loc=[(p.x, 0, 0) for p in V])

# ---------- found things ----------
def parchment(B, hi, w, h, torn=0):
    def g(u, v): x = (u - 0.5) * w; y = (v - 0.5) * h; e = 0; s = max(0, abs(u - 0.5) * 2 - 0.62) / 0.38; q = (0.008 * noise.noise(Vector((v * 9, 3, torn))) + 0.006 * noise.noise(Vector((v * 25, 1, torn)))) if torn and (u > 0.98 if torn > 0 else u < 0.02) else 0; return (x + q * 2.4 - math.copysign(s * s * 0.012, x), y + 0.004 * math.sin(u * 9), 0.006 + 0.028 * s * s + 0.004 * noise.noise(Vector((u * 4, v * 4, 2))) + 0.003)
    B.sheet(g, 30 if hi else 14, 20 if hi else 8, 'paper', 0.0014, sc=(w, h)); z = lambda x, y: g(x / w + 0.5, y / h + 0.5)[2] + 0.0012
    if 1:
        for k, L in enumerate((((-0.3, -0.3), (-0.16, -0.12), (-0.02, -0.2), (0.12, -0.02), (0.2, 0.18)), ((-0.32, 0.22), (-0.2, 0.3), (-0.08, 0.2), (-0.02, 0.32)), ((0.1, -0.34), (0.22, -0.26), (0.3, -0.34)))):
            if torn < 0 and k == 1 or torn > 0 and k == 2: continue
            B.tube([(x * w, y * h, z(x * w, y * h)) for x, y in L], 0.0014 if k else 0.0018, 'ink' if k else 'ribbon', 3)
        for a in (0.8, -0.8) if torn >= 0 else (): B.tube([(0.22 * w + math.cos(a) * t, 0.25 * h + math.sin(a) * t, z(0.22 * w, 0.25 * h) + 0.0006) for t in (-0.011, 0.011)], 0.0022, 'wax', 4)
item('treasure_map')(lambda B, hi: parchment(B, hi, 0.25, 0.18))
item('map_half_a')(lambda B, hi: parchment(B, hi, 0.135, 0.18, 1))
item('map_half_b')(lambda B, hi: parchment(B, hi, 0.135, 0.18, -1))

# ---------- worked materials ----------
@item('tablas')
def _(B, hi):
    for i, (y, z, rz, L) in enumerate(((-0.047, 0.011, 0.02, 0.42), (0.05, 0.011, -0.03, 0.4), (0.0, 0.034, 0.1, 0.43))):
        n = 6; prof = [(-0.044, -0.0095), (0.044, -0.0095), (0.046, -0.007), (0.046, 0.007), (0.044, 0.0095), (-0.044, 0.0095), (-0.046, 0.007), (-0.046, -0.007)]; V, F, Lc = [], [], []
        for j in range(n + 1):
            x = L * (j / n - 0.5)
            for a, b in prof: V.append((x, a, b + 0.0015 * math.sin(x * 9 + i))); Lc.append((a, b, x))
        for j in range(n):
            for k in range(8): a, b = j * 8 + k, j * 8 + (k + 1) % 8; F.append((a, b, b + 8, a + 8))
        s = len(F); F += [list(range(8))[::-1], [n * 8 + k for k in range(8)]]; B.add(V, F, (lambda f, s=s: 'plank' if f < s else 'rings'), B.R.uniform(0.88, 1.08), T(0, y, z, rz=rz), Lc)

@item('cuerda')
def _(B, hi):
    P = []; n = 150
    for i in range(n): a = i / n * TAU * 4.6; R = 0.066 + 0.013 * math.sin(a * 0.43 + 1); P.append((math.cos(a) * R, math.sin(a) * R, 0.0085 + (i / n) * 0.034 + 0.004 * math.sin(a * 1.3)))
    P += [(0.09, -0.06, 0.02), (0.115, -0.085, 0.0085)]; B.tube(P[:: 1 if hi else 2], 0.0078, 'ropem', 8 if hi else 5, wob=lambda a, s: 1 + 0.13 * math.cos(3 * a - s * 330))
    for a in (0.6, 3.6): B.tube([(math.cos(a) * (0.066 + math.cos(t) * 0.028), math.sin(a) * (0.066 + math.cos(t) * 0.028), 0.027 + math.sin(t) * 0.03) for t in [TAU * j / 10 for j in range(11)]], 0.0055, 'ropem', 5)

def folded(m, w, d, n, th, tint=1.0):
    def f(B, hi):
        for i in range(n):
            k = B.R.uniform(-0.004, 0.004)
            def g(u, v, i=i, k=k): a = (u - 0.5) * 2; b = abs(a) ** 6; return (a * w / 2 + k, (v - 0.5) * d + 0.003 * math.sin(u * 5 + i), th * (i + 0.95) - b * th * 0.3 + 0.0025 * noise.noise(Vector((u * 5, v * 5, i))))
            B.sheet(g, 24 if hi else 10, 16 if hi else 5, m, th * 0.86, tint=tint, sc=(w, d))
            B.tube([(-w / 2 + k, (v - 0.5) * d, th * (i + 0.48)) for v in (0, 0.3, 0.7, 1)], th * 0.47, m, 7, tint)
    return f
@item('tela')
def _(B, hi):
    def g(u, v): a = u * TAU * 3.4; r = 0.016 + 0.0062 * a / TAU * 1.55; q = max(0, u - 0.93) / 0.07; y, z = math.cos(a) * r, math.sin(a) * r + 0.05; return ((v - 0.5) * 0.27 + 0.003 * math.sin(a * 1.3), y + q * 0.06, z * (1 - q) + q * (0.004 + 0.004 * math.sin(v * 9)))
    B.sheet(g, 110 if hi else 46, 12 if hi else 4, 'linen', 0.0036, sc=(0.6, 0.27))
item('fieltro')(folded('feltm', 0.19, 0.15, 2, 0.03))

def ingot(m):
    def f(B, hi): V = [(-0.085, -0.036, 0), (0.085, -0.036, 0), (0.085, 0.036, 0), (-0.085, 0.036, 0), (-0.073, -0.025, 0.034), (0.073, -0.025, 0.034), (0.073, 0.025, 0.034), (-0.073, 0.025, 0.034), (-0.062, -0.015, 0.031), (0.062, -0.015, 0.031), (0.062, 0.015, 0.031), (-0.062, 0.015, 0.031)]; B.add(V, [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 9, 8), (5, 6, 10, 9), (6, 7, 11, 10), (7, 4, 8, 11), (8, 9, 10, 11)], m, flat=True)
    return f
item('lingote_cobre')(ingot('ingotCu')); item('lingote_hierro')(ingot('ingotFe')); item('lingote_oro')(ingot('ingotAu'))
def boxy(sz, m, c=0.005):
    """A block with its edges taken off by c."""
    def f(B, hi):
        V, at, F = [], {}, []
        for a in (-1, 1):
            for b in (-1, 1):
                for d in (-1, 1):
                    for k in range(3): at[a, b, d, k] = len(V); w = [c * B.R.uniform(0.6, 1.7) if q != k else 0 for q in range(3)]; V.append([g * (z - w[q]) for q, (g, z) in enumerate(zip((a, b, d), sz))])
        for k in range(3):
            o = [q for q in range(3) if q != k]
            for g in (-1, 1):
                def key(x, y): t = [0, 0, 0]; t[k] = g; t[o[0]] = x; t[o[1]] = y; return (*t, k)
                F.append([at[key(x, y)] for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            for x in (-1, 1):
                for y in (-1, 1):
                    def e(z, u): t = [0, 0, 0]; t[k] = z; t[o[0]] = x; t[o[1]] = y; return at[(*t, u)]
                    F.append([e(-1, o[0]), e(1, o[0]), e(1, o[1]), e(-1, o[1])])
        for a in (-1, 1):
            for b in (-1, 1):
                for d in (-1, 1): F.append([at[a, b, d, q] for q in range(3)])
        for q, f_ in enumerate(F):   # (each face turned outwards: a block is convex about its middle)
            p = [Vector(V[i]) for i in f_]; n = (p[1] - p[0]).cross(p[2] - p[0])
            if n.dot(sum(p, Vector())) < 0: F[q] = f_[::-1]
        B.add(V, F, m, 1, T(z=sz[2]), flat=True)
    return f
item('brick')(boxy((0.105, 0.05, 0.034), 'brickm', 0.0045)); item('soap')(boxy((0.045, 0.03, 0.017), 'soapm', 0.006))
def sack(m, s, full):
    def f(B, hi):
        n = 28 if hi else 14; B.lathe([(0.04 * s, 0), (0.078 * s, 0.006 * s), (0.09 * s, 0.045 * s), (0.082 * s, 0.095 * s), (0.052 * s, 0.13 * s), (0.026 * s, 0.146 * s), (0.036 * s, 0.168 * s), (0.044 * s, 0.186 * s), (0.034 * s, 0.182 * s), (0.02 * s, 0.16 * s)], n, m, wob=lambda a, z: 1 + 0.05 * math.sin(a * 3 + z * 20) + (0.1 * math.sin(a * 9) if z > 0.12 * s else 0.0)); B.tube([(math.cos(TAU * j / 12) * 0.029 * s, math.sin(TAU * j / 12) * 0.029 * s, 0.147 * s) for j in range(13)], 0.0042 * s, 'straw', 5)
        if full: B.lump((0.03, 0.026, 0.004), full, False, 2, 0.3, 2, 3, 1, T(0.085 * s, 0.03, 0.003))
    return f
item('harina')(sack('white', 0.9, 'white')); item('grain_sack')(sack('sack', 1.25, None))


# ---------- baking ----------
GLASS = 6
def apart(B, glass):
    """The same thing with only its glass, or without it."""
    C = Build(0); C.v, C.loc, C.tint, C.part = B.v, B.loc, B.tint, B.part
    for f, m, fl in zip(B.f, B.fm, B.flat):
        if (MATS[m][1] == GLASS) == glass: C.f.append(f); C.fm.append(m); C.flat.append(fl)
    return C
def mesh_of(name, B):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in B.v], [], B.f); names = sorted(set(B.fm)); idx = {n: i for i, n in enumerate(names)}
    for n in names: me.materials.append(MATS[n][0])
    me.polygons.foreach_set('material_index', [idx[n] for n in B.fm])
    a = me.attributes.new('loc', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', [c for p in B.loc for c in p])
    a = me.attributes.new('tint', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', [c for t in B.tint for c in (*t, 1)])
    me.polygons.foreach_set('use_smooth', [not f for f in B.flat]); me.update(); me.validate(); me.set_sharp_from_angle(angle=math.radians(48))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o, names


def bake(name, fn, px):
    seed = sum(ord(c) * (i + 3) for i, c in enumerate(name)); sc = bpy.context.scene
    B = Build(seed); fn(B, False); H = Build(seed); fn(H, True); same = len(H.v) == len(B.v); clear = any(MATS[m][1] == GLASS for m in B.fm); G = apart(B, True) if clear else None
    if clear: B, H = apart(B, False), apart(H, False)
    lo, names = mesh_of(name, B); hi = None if same else mesh_of(name + '_hi', H)[0]
    bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    lo.data.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.006, area_weight=0.3, scale_to_bounds=False); bpy.ops.uv.pack_islands(margin=0.02, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    im = bpy.data.images.new(name, px * 2, px * 2, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; own = []
    size = max(lo.dimensions); r = sc.render.bake; r.margin = 10; r.use_selected_to_active = bool(hi); r.cage_extrusion = size * 0.02; r.max_ray_distance = size * 0.06
    # (the image to bake into: a node in each of the low one's materials)
    for m in lo.data.materials: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; own.append((m, t))
    if hi: hi.select_set(True)
    sc.world.light_settings.distance = size * 0.22   # (how far its shade is looked for)
    out = []
    def shot(kind, n):
        sc.cycles.samples = n; bpy.ops.object.bake(type=kind); a = np.empty(px * px * 16, np.float32); im.pixels.foreach_get(a); return a.reshape(px * 2, px * 2, 4).copy()
    out = [shot('EMIT', 4), shot('AO', 24)]
    if hi:   # (where the fine one was missed, or what it found is another part of the thing, a layer under this one: the coarse one's own colour)
        r.use_selected_to_active = False; hi.select_set(False); own_c = shot('EMIT', 4); marks(lo, B, im); a = shot('EMIT', 1)
        r.use_selected_to_active = True; hi.select_set(True); marks(hi, H, im); b = shot('EMIT', 1); bad = np.abs(a - b)[..., :3].max(-1) > 0.012; out[0][bad] = own_c[bad]; out[1][bad] = np.maximum(out[1][bad], 0.7)
    for m, t in own: m.node_tree.nodes.remove(t)
    col, ao = out[0][..., :3], out[1][..., :1]; c = col * (0.3 + 0.7 * np.clip(ao, 0, 1) ** 0.9); c = c.reshape(px, 2, px, 2, 3).mean((1, 3))
    # the low mesh, a corner at a time
    P, N, U, mi = corners(lo); cls = np.array([MATS[names[i]][1] for i in mi])
    for o in (lo, hi): drop(o)
    if G:
        g = mesh_of(name + '_g', G)[0]; p, n, u, mi = corners(g); drop(g); P, N, U, cls = np.concatenate([P, p]), np.concatenate([N, n]), np.concatenate([U, u]), np.concatenate([cls, np.full(len(mi), GLASS)])
    bpy.data.images.remove(im)
    return c, P[:, [0, 2, 1]] * [1, 1, -1], N[:, [0, 2, 1]] * [1, 1, -1], U, cls


def marks(o, B, im):
    """Every part of it in a flat colour of its own (the same in the coarse one and in the fine one), to tell which is seen where."""
    m = bpy.data.materials.get('marks')
    if not m:
        m = bpy.data.materials.new('marks'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); at = N.new('ShaderNodeAttribute'); at.attribute_name = 'tint'
        em = N.new('ShaderNodeEmission'); L.new(at.outputs['Color'], em.inputs[0]); u = N.new('ShaderNodeOutputMaterial'); L.new(em.outputs[0], u.inputs[0]); N.new('ShaderNodeTexImage').name = 'to'
    t = m.node_tree.nodes['to']; t.image = im; m.node_tree.nodes.active = t
    p = np.array(B.part); o.data.attributes['tint'].data.foreach_set('color', np.stack([(p * 7 % 19 + 1) / 20, (p * 5 % 17 + 1) / 18, (p * 3 % 23 + 1) / 24, np.ones(len(p))], 1).astype(np.float32).reshape(-1))
    for i in range(len(o.data.materials)): o.data.materials[i] = m


def drop(o):
    if o: d = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(d)


def corners(o):
    me = o.data; me.calc_loop_triangles(); nt = len(me.loop_triangles); li = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', li); mi = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', mi)
    vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3); uv = np.zeros(len(me.loops) * 2, np.float32)
    if me.uv_layers: me.uv_layers[0].data.foreach_get('uv', uv)
    return co[vi[li]], no[li], uv.reshape(-1, 2)[li], mi


def main(ITEMS=ITEMS, name='drops', px0=204):
    a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; only = a[a.index('--only') + 1].split(',') if '--only' in a else None; px = int(a[a.index('--px') + 1]) if '--px' in a else px0; os.makedirs(out, exist_ok=True)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = 0.08; kept = os.path.join(out, 'kept'); os.makedirs(kept, exist_ok=True); at = lambda i: os.path.join(kept, i + '.npz')
    # (each one baked is kept in out/kept: with --only, the rest are taken from there)
    ids = [i for i in ITEMS if not only or i in only or os.path.exists(at(i))]; grid = math.ceil(math.sqrt(len(ids))); atlas = np.zeros((grid * px, grid * px, 3), np.float32); head, pos, nor, uvs, idx, nv, ni = {}, [], [], [], [], 0, 0; t0 = time.time()
    for q, i in enumerate(ids):
        if only and i not in only: z = np.load(at(i)); c, P, N, U, cls = (z[k] for k in 'cPNUk')
        else: c, P, N, U, cls = bake(i, ITEMS[i], px); np.savez(at(i), c=c.astype(np.float16), P=P, N=N, U=U, k=cls)
        gx, gy = q % grid, q // grid; atlas[gy * px:(gy + 1) * px, gx * px:(gx + 1) * px] = c
        mid = (P.min(0) + P.max(0)) / 2; P = P - mid; s = float(np.abs(P).max()); pi = np.round(P / s * 32767).astype(np.int16); n8 = np.round(N * 127).astype(np.int8); pad = 2 / px; u = (np.array([gx, gy]) + pad + U * (1 - 2 * pad)) / grid; u16 = np.round(np.clip(u, 0, 1) * 65535).astype(np.uint16)
        key = np.concatenate([pi.astype(np.int32), n8.astype(np.int32), u16.astype(np.int32)], 1); g, order, base = [], [], 0; uq, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1, 3)
        for k in sorted(set(cls.tolist())): t = inv[cls == k]; g.append([int(k), base, int(t.size)]); base += t.size; order.append(t.reshape(-1))
        pos.append(np.pad(pi[first], ((0, 0), (0, 1)))); nor.append(np.pad(n8[first], ((0, 0), (0, 1)))); uvs.append(u16[first]); idx.append(np.concatenate(order).astype(np.uint16)); assert len(first) < 65536
        head[i] = {'s': round(s, 5), 'v': [nv, len(first)], 'i': ni, 'g': g}; nv += len(first); ni += base; print('DROP %-18s %5d tris %5d verts  %.0f s' % (i, base // 3, len(first), time.time() - t0), flush=True)
    j = json.dumps({'grid': grid, 'nv': nv, 'ni': ni, 'items': head}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(os.path.join(out, name + '.bin'), 'wb') as f: f.write(struct.pack('<I', len(j)) + j); [f.write(np.concatenate(x).tobytes()) for x in (pos, nor, uvs, idx)]
    srgb = np.where(atlas <= 0.0031308, atlas * 12.92, 1.055 * np.clip(atlas, 0, 1) ** (1 / 2.4) - 0.055); rgba = np.ones((*atlas.shape[:2], 4), np.float32); rgba[..., :3] = np.clip(srgb, 0, 1)
    im = bpy.data.images.new('atlas', grid * px, grid * px); im.pixels.foreach_set(rgba.reshape(-1)); im.file_format = 'WEBP'; im.filepath_raw = os.path.join(out, name + '.webp'); im.save(quality=86); print('DONE', len(ids), 'items', nv, 'verts', ni // 3, 'tris', '%.0f s' % (time.time() - t0))


if __name__ == '__main__': main()
