"""critters.py: the small wild animals (src/fauna2.js and the garden's birds, src/visitors.js), modelled as smooth solids and feathers.
Read by src/three/critters3d.js. No picture: their colour and their shade go in the vertices, so all share the game's own paint.

  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 \\
      --python tools/blender/critters.py -- OUTDIR [--only id,id] [--sheet]

Real metres, the game's axes (y up, z forward, x to its left). It writes OUTDIR/critters.bin: u32 length of the JSON, the JSON
({nv, ni, items: {id: [scale, first vertex, vertices, first index, indices]}}), then positions (int16 x3 + pad, times scale), normals
(int8 x3 + pad), colours (uint8 x3 + pad, sRGB) and indices (uint16, from the item's first vertex). --sheet: a picture of them all.
"""
import json
import math
import os
import struct
import sys
import time

import bpy
import numpy as np
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from monsters import cap, chain, curve, ell, lin, nets, reduce, su, tube

TAU = math.tau
ITEMS = {}
def item(name):
    def d(f): ITEMS[name] = f; return f
    return d
A = np.array
def rgb(c): return A(lin(c)) if isinstance(c, str) else A(c, float)
def st(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)   # 0 at a, 1 at b
def nz(P, s, seed=0.0): return A([noise.noise(Vector((p[0] * s + seed, p[1] * s, p[2] * s))) for p in P])
def mir(p): return (-p[0], *p[1:])
def ax(P): Q = P.copy(); Q[:, 0] = np.abs(Q[:, 0]); return Q     # (both sides at once)
def rel(P, c, rx=0.0, ry=0.0, rz=0.0):   # the points as seen from c, turned back by rz, ry and rx
    Q = P - A(c, float)
    for a, i, j in ((rz, 0, 1), (ry, 2, 0), (rx, 1, 2)):
        if a: c_, s_ = math.cos(a), math.sin(a); u, v = Q[:, i].copy(), Q[:, j].copy(); Q[:, i] = c_ * u + s_ * v; Q[:, j] = -s_ * u + c_ * v
    return Q


class Model:
    def __init__(s): s.v, s.n, s.c, s.f, s.sdf, s.k = [], [], [], [], [], 0
    def put(s, V, N, C, F): s.v.append(A(V, float)); s.n.append(A(N, float)); s.c.append(np.broadcast_to(C, (len(V), 3)).astype(float)); s.f += [tuple(i + s.k for i in f) for f in F]; s.k += len(V)
    # A solid from its distance f, seen every h between lo and hi, thinned to so many triangles; col: a colour, or f(points)
    def solid(s, f, lo, hi, h, tris, col, shade=True):
        V, F = nets(f, lo, hi, h); V, F = reduce(V, F, tris); V = A(V); e = h * 0.6
        N = np.stack([f(V + d) - f(V - d) for d in np.eye(3) * e], 1); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
        s.put(V, N, col(V) if callable(col) else rgb(col), [(p[0], p[i], p[i + 1]) for p in F for i in range(1, len(p) - 1)])
        if shade: s.sdf.append(f)
    def ball(s, c, r, col, n=6):   # (an eye)
        V, F = [(0, 1, 0)], []
        for i in range(1, 3):
            for j in range(n): a, b = math.pi * i / 3, TAU * j / n; V.append((math.sin(a) * math.cos(b), math.cos(a), math.sin(a) * math.sin(b)))
        V.append((0, -1, 0))
        for j in range(n): k = (j + 1) % n; F += [(0, 1 + k, 1 + j), (1 + j, 1 + k, 1 + n + k), (1 + j, 1 + n + k, 1 + n + j), (1 + n + j, 1 + n + k, 1 + 2 * n)]
        V = A(V); s.put(V * r + A(c), V, rgb(col), F)
    def eyes(s, c, r, col='#0a0807'): s.ball(c, r, col); s.ball(mir(c), r, col)
    def rod(s, P, R, col, n=5, flat=1.0, both=False):
        for Q in ([P, [mir(p) for p in P]] if both else [P]):
            e = A(Q[-1], float) - A(Q[0], float); V, F = tube(Q, R, n, flat, (0, 0, 1) if abs(e[1]) > 0.7 * np.linalg.norm(e) else (0, 1, 0)); V = A([tuple(v) for v in V]); C = A([A(q, float) for q in Q]); N = V - np.repeat(C, n, 0); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-9)[:, None]
            s.put(V, N, col(V) if callable(col) else rgb(col), [(p[0], p[i], p[i + 1]) for p in F for i in range(1, len(p) - 1)])
    # A flat piece seen from both sides (side: 1 only from above, -1 only from below): rows of points across it, a colour per row (or one)
    def leaf(s, rows, col, up=(0, 1, 0), side=0):
        m = len(rows[0]); V = A([p for r in rows for p in r], float); C = np.repeat(A([rgb(c) for c in col]), m, 0) if isinstance(col, list) else rgb(col); F = []
        for i in range(len(rows) - 1):
            for j in range(m - 1): a = i * m + j; F += [(a, a + 1, a + m + 1), (a, a + m + 1, a + m)]
        q = np.cross(V[1] - V[0], V[m] - V[0]); q /= max(np.linalg.norm(q), 1e-12); q = q if q @ A(up, float) > 0 else -q; w = np.cross(V[F[0][1]] - V[F[0][0]], V[F[0][2]] - V[F[0][0]]) @ q > 0
        if side >= 0: s.put(V, np.tile(q, (len(V), 1)), C, F if w else [f[::-1] for f in F])
        if side <= 0: s.put(V - q * 0.0003, np.tile(-q, (len(V), 1)), C * (1 if side else 0.8), [f[::-1] for f in F] if w else F)
    # A feather from p along d, l long and w wide, its colours from the root to the tip; up: the side it shows
    def feather(s, p, d, l, w, col, up=(0, 1, 0), tip=0.45, drop=0.0, side=0):
        p, d, up = A(p, float), A(d, float), A(up, float); d = d / np.linalg.norm(d); x = np.cross(up, d); x /= np.linalg.norm(x); u = np.cross(d, x); rows = []
        for t, k in ((0, 0.55), (0.55, 1.0), (0.9, 0.85), (1.0, tip)): c = p + d * l * t - u * drop * l * t * t; rows.append([c - x * w / 2 * k, c + x * w / 2 * k])
        c = col if isinstance(col, (list, tuple)) else [col, col]; a, b = rgb(c[0]), rgb(c[-1]); s.leaf(rows, [a, a + (b - a) * 0.5, b, b], up, side)
    def done(s):
        V, N, C = (np.concatenate(x) for x in (s.v, s.n, s.c)); size = np.ptp(V, 0).max()
        if s.sdf:   # (the shade: how soon it meets itself on the way out)
            f = lambda P: np.min([g(P) for g in s.sdf], 0); ao = np.mean([np.clip(f(V + N * h) / h, 0, 1) for h in (size * 0.025, size * 0.06)], 0); C = C * (0.42 + 0.58 * ao)[:, None]
        F = A(s.f); w = np.einsum('ij,ij->i', np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), N[F].sum(1)) < 0; F[w] = F[w][:, ::-1]   # (all of them facing out)
        return V, N, np.clip(C, 0, 1), F


def coat(P, base, *lays, grain=0.12, scale=60):
    """A coat: base, then each (how much, colour) over it, and a grain."""
    C = np.tile(rgb(base), (len(P), 1))
    for k, c in lays: C = C + (rgb(c) - C) * np.clip(k, 0, 1)[:, None]
    return C * (1 + grain * 1.6 * nz(P, scale) + grain * 0.8 * nz(P, scale * 2.7, 9))[:, None]


# ---------- mammals ----------
@item('rabbit')
def _(M):
    def body(P):
        Q = ax(P); d = su(0.05, ell(P, (0, 0.118, -0.095), (0.078, 0.088, 0.098)), ell(P, (0, 0.108, 0.02), (0.066, 0.07, 0.10)), ell(P, (0, 0.118, 0.095), (0.05, 0.062, 0.052)))
        d = su(0.03, d, cap(P, (0, 0.15, 0.105), (0, 0.19, 0.135), 0.042, 0.036)); H = rel(P, (0, 0.212, 0.152), 0.38); d = su(0.018, d, ell(H, (0, 0, 0), (0.034, 0.037, 0.055)), ell(H, (0, -0.010, 0.042), (0.022, 0.022, 0.028)))
        d = su(0.012, d, ell(Q, (0.056, 0.082, -0.085), (0.034, 0.066, 0.074)), cap(Q, (0.058, 0.02, -0.12), (0.056, 0.015, 0.0), 0.017, 0.013), cap(Q, (0.03, 0.085, 0.095), (0.028, 0.018, 0.108), 0.018, 0.011), cap(Q, (0.028, 0.013, 0.105), (0.028, 0.011, 0.13), 0.012, 0.01))
        E = rel(Q, (0.017, 0.236, 0.128), -0.42, 0, -0.16); d = su(0.007, d, ell(E, (0, 0.058, 0), (0.0165, 0.062, 0.0075)))
        return su(0.012, d, ell(P, (0, 0.135, -0.192), (0.024, 0.028, 0.02)))
    def col(P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; ear = st(y, 0.236, 0.255) * (z < 0.16)
        return coat(P, '#7f6b51', (st(y, 0.10, 0.045) * (x < 0.05), '#cfc6b6'), (st(z, 0.06, 0.09) * st(z, 0.135, 0.11) * st(y, 0.13, 0.17) * 0.6, '#9a6a3e'), (st(z, -0.15, -0.19), '#efece4'), (st(z, 0.185, 0.205), '#a99a86'),
                    (st(np.hypot(x - 0.031, np.hypot(y - 0.222, z - 0.164)), 0.022, 0.012) * 0.7, '#c9bba4'), (ear * 0.35, '#6a5844'), (st(y, 0.322, 0.345), '#241c16'), (st(y, 0.03, 0.012) * 0.6, '#b39f84'), grain=0.2, scale=70)
    M.solid(body, (-0.12, -0.01, -0.24), (0.12, 0.37, 0.24), 0.0062, 1150, col)
    for s in (1, -1): M.leaf([[(s * 0.019, 0.252, 0.137), (s * 0.026, 0.252, 0.134)], [(s * 0.020, 0.290, 0.1235), (s * 0.038, 0.290, 0.1215)], [(s * 0.031, 0.335, 0.1025), (s * 0.038, 0.335, 0.102)]], '#c79a86', (0, 0.4, 1))
    M.eyes((0.0315, 0.2225, 0.166), 0.0085); M.ball((0, 0.200, 0.2185), 0.0065, '#8a5c50')

@item('squirrel')
def _(M):   # (on the move, its tail straight out behind)
    def body(P):
        Q = ax(P); d = su(0.03, ell(P, (0, 0.062, -0.045), (0.034, 0.036, 0.05)), ell(P, (0, 0.060, 0.025), (0.026, 0.028, 0.045))); H = rel(P, (0, 0.083, 0.082), 0.25)
        d = su(0.014, d, ell(H, (0, 0, 0), (0.0205, 0.021, 0.029)), ell(H, (0, -0.006, 0.024), (0.011, 0.011, 0.014))); d = su(0.008, d, ell(Q, (0.027, 0.046, -0.05), (0.015, 0.03, 0.032)), cap(Q, (0.03, 0.022, -0.065), (0.032, 0.007, -0.03), 0.009, 0.007), cap(Q, (0.02, 0.05, 0.04), (0.024, 0.008, 0.065), 0.011, 0.0065))
        d = su(0.004, d, cap(Q, (0.012, 0.098, 0.074), (0.0165, 0.130, 0.064), 0.0075, 0.0028)); return su(0.012, d, chain(P, [(0, 0.075, -0.085), (0, 0.085, -0.13), (0, 0.088, -0.19), (0, 0.082, -0.26)], [0.012, 0.027, 0.032, 0.012], 0.02))
    M.solid(body, (-0.06, -0.01, -0.29), (0.06, 0.15, 0.14), 0.0042, 1000, sq_col(0.085)); M.eyes((0.0185, 0.088, 0.094), 0.0052); M.ball((0, 0.072, 0.119), 0.0035, '#2a1a14')
def sq_col(top):
    def col(P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; return coat(P, '#9c4a1e', (st(y, 0.052, 0.036) * (x < 0.021) * (z > -0.08), '#e9ddc8'), (st(y, 0.022, 0.01) * 0.5, '#6a3216'), (st(z, -0.10, -0.16) * 0.45, '#7a3414'), grain=0.26, scale=90)
    return col
@item('squirrel_sit')
def _(M):   # (up on its haunches, the paws at its mouth, the tail up its back)
    def body(P):
        Q = ax(P); d = su(0.03, ell(P, (0, 0.050, -0.012), (0.038, 0.045, 0.044)), ell(P, (0, 0.104, 0.008), (0.027, 0.045, 0.028))); H = rel(P, (0, 0.158, 0.028), 0.1)
        d = su(0.014, d, ell(H, (0, 0, 0), (0.0205, 0.021, 0.028)), ell(H, (0, -0.006, 0.024), (0.011, 0.011, 0.014))); d = su(0.008, d, ell(Q, (0.032, 0.036, 0.012), (0.015, 0.032, 0.034)), cap(Q, (0.031, 0.009, 0.01), (0.031, 0.007, 0.05), 0.009, 0.007), cap(Q, (0.022, 0.118, 0.022), (0.02, 0.098, 0.05), 0.0095, 0.007), cap(Q, (0.02, 0.098, 0.05), (0.006, 0.124, 0.06), 0.007, 0.0055))
        d = su(0.004, d, cap(Q, (0.012, 0.173, 0.020), (0.0165, 0.206, 0.012), 0.0075, 0.0028)); return su(0.01, d, chain(P, [(0, 0.022, -0.05), (0, 0.045, -0.088), (0, 0.11, -0.088), (0, 0.17, -0.078), (0, 0.212, -0.098), (0, 0.205, -0.132)], [0.012, 0.024, 0.029, 0.031, 0.024, 0.010], 0.02))
    def col(P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; return coat(P, '#9c4a1e', (st(z, 0.022, 0.034) * (x < 0.022) * (y < 0.14) * (y > 0.02), '#e9ddc8'), (st(z, -0.05, -0.09) * 0.35, '#7a3414'), (st(y, 0.022, 0.01) * 0.5, '#6a3216'), grain=0.26, scale=90)
    M.solid(body, (-0.06, -0.01, -0.17), (0.06, 0.262, 0.09), 0.0042, 1050, col); M.eyes((0.0185, 0.163, 0.040), 0.0052); M.ball((0, 0.150, 0.0665), 0.0035, '#2a1a14'); M.ball((0, 0.122, 0.067), 0.009, '#7a4a20')

def spines(M, pts, l, r, seed=1):
    R = np.random.RandomState(seed)
    for p, n in pts:
        p, n = A(p), A(n); n = n + R.normal(0, 0.22, 3); n /= np.linalg.norm(n); x = np.cross(n, (0.3, 0.2, 0.9)); x /= np.linalg.norm(x); y = np.cross(n, x); k = l * R.uniform(0.8, 1.15); V = [p + (x * math.cos(a) + y * math.sin(a)) * r for a in (0, 2.1, 4.2)] + [p + n * k]
        c = R.uniform(0.75, 1.2); M.put(V, [n * 0.6 + x * 0.5, n * 0.6 + y * 0.5, n * 0.6 - x * 0.5, n], A([rgb('#2e2016')] * 3 + [rgb('#d8c49c')]) * c, [(0, 1, 3), (1, 2, 3), (2, 0, 3)])
@item('hedgehog')
def _(M):
    def body(P):
        Q = ax(P); d = su(0.03, ell(P, (0, 0.062, -0.02), (0.060, 0.052, 0.085)), ell(P, (0, 0.05, 0.055), (0.042, 0.036, 0.045))); d = su(0.014, d, cap(P, (0, 0.046, 0.085), (0, 0.036, 0.128), 0.024, 0.008)); d = su(0.004, d, ell(Q, (0.027, 0.066, 0.083), (0.010, 0.012, 0.005)))
        return su(0.008, d, cap(Q, (0.034, 0.03, 0.045), (0.036, 0.008, 0.055), 0.011, 0.008), cap(Q, (0.038, 0.03, -0.055), (0.04, 0.008, -0.05), 0.012, 0.009))
    M.solid(body, (-0.08, -0.01, -0.13), (0.08, 0.13, 0.15), 0.0052, 520, lambda P: coat(P, '#8a7053', (st(P[:, 1], 0.03, 0.055) * st(P[:, 2], 0.09, 0.07), '#3a2a1c'), (st(P[:, 2], 0.10, 0.13), '#5a4432'), grain=0.2))
    pts = []
    for i in range(210):   # (a spiral over its back)
        y = 1 - i / 209 * 1.12; r = math.sqrt(max(0, 1 - y * y)); a = i * 2.39996; n = A((math.cos(a) * r, y, math.sin(a) * r)); p = n * (0.060, 0.052, 0.088) + (0, 0.062, -0.018)
        if p[1] > 0.032 and p[2] < 0.064: pts.append((p, n * (1, 1, 0.8) + (0, 0.25, -0.55)))
    spines(M, pts, 0.03, 0.0042); M.eyes((0.0185, 0.056, 0.105), 0.0048); M.ball((0, 0.036, 0.137), 0.007, '#120c0a')
@item('hedgehog_ball')
def _(M):
    M.solid(lambda P: ell(P, (0, 0.066, 0), (0.066, 0.066, 0.072)), (-0.08, -0.01, -0.09), (0.08, 0.15, 0.09), 0.009, 160, '#3a2a1c'); pts = []
    for i in range(300): y = 1 - i / 299 * 1.85; r = math.sqrt(max(0, 1 - y * y)); a = i * 2.39996; n = A((math.cos(a) * r, y, math.sin(a) * r)); pts.append((n * (0.066, 0.066, 0.072) + (0, 0.066, 0), n))
    spines(M, pts, 0.03, 0.0042, 2)

@item('arctic_fox')
def _(M):   # (its hips, for the legs drawn apart: 0.055, 0.18, 0.15 either way)
    def body(P):
        Q = ax(P); d = su(0.06, ell(P, (0, 0.245, -0.12), (0.082, 0.088, 0.12)), ell(P, (0, 0.25, 0.05), (0.082, 0.092, 0.14)), ell(P, (0, 0.265, 0.155), (0.07, 0.085, 0.07))); d = su(0.04, d, cap(P, (0, 0.29, 0.18), (0, 0.345, 0.225), 0.062, 0.052))
        H = rel(P, (0, 0.365, 0.25), 0.18); d = su(0.022, d, ell(H, (0, 0, 0), (0.058, 0.050, 0.056)), cap(H, (0, -0.012, 0.035), (0, -0.018, 0.092), 0.026, 0.0125)); E = rel(Q, (0.036, 0.395, 0.24), 0.05, 0, -0.32); d = su(0.012, d, ell(E, (0, 0.022, 0), (0.021, 0.034, 0.011)))
        d = su(0.03, d, ell(Q, (0.052, 0.185, -0.14), (0.036, 0.07, 0.055)), ell(Q, (0.05, 0.185, 0.15), (0.030, 0.06, 0.042))); return su(0.03, d, chain(P, [(0, 0.27, -0.22), (0, 0.25, -0.30), (0, 0.19, -0.40), (0, 0.15, -0.50), (0, 0.155, -0.57)], [0.030, 0.055, 0.066, 0.052, 0.014], 0.03))
    M.solid(body, (-0.12, 0.08, -0.60), (0.12, 0.47, 0.37), 0.0095, 1300, lambda P: coat(P, '#f0efea', (st(P[:, 1], 0.24, 0.16) * 0.35, '#c9c5ba'), (st(P[:, 2], 0.30, 0.33) * 0.5, '#d8d2c6'), grain=0.10, scale=45)); M.eyes((0.0315, 0.376, 0.302), 0.0085); M.ball((0, 0.3365, 0.345), 0.0115, '#141011')
    for s in (1, -1): M.leaf([[(s * 0.034, 0.402, 0.254), (s * 0.05, 0.402, 0.252)], [(s * 0.036, 0.418, 0.255), (s * 0.053, 0.418, 0.253)], [(s * 0.047, 0.440, 0.251), (s * 0.051, 0.440, 0.251)]], '#b7a9a0', (0, 0, 1))
def leg(M, h, r, knee, paw, col, tris=130):
    f = lambda P: su(r[1] * 0.8, chain(P, [(0, 0.02, 0), (0, -h * 0.48, knee), (0, -h + r[2], 0)], [r[0], r[1], r[1] * 0.9], r[1]), cap(P, (0, -h + r[2], 0), (0, -h + r[2] * 0.95, paw), r[2], r[2] * 0.85))
    M.solid(f, (-r[0] - 0.01, -h - 0.01, -r[0] - 0.03), (r[0] + 0.01, r[0] + 0.03, r[0] + paw + 0.03), r[1] * 0.42, tris, col)
item('arctic_fox_leg')(lambda M: leg(M, 0.18, (0.030, 0.0175, 0.018), 0.008, 0.022, '#e6e3db'))
@item('ibex')
def _(M):   # (its hips: 0.10, 0.48, 0.27 either way)
    def body(P):
        Q = ax(P); d = su(0.12, ell(P, (0, 0.625, -0.24), (0.15, 0.165, 0.22)), ell(P, (0, 0.60, 0.02), (0.165, 0.175, 0.28)), ell(P, (0, 0.62, 0.25), (0.135, 0.185, 0.17))); d = su(0.07, d, cap(P, (0, 0.70, 0.30), (0, 0.90, 0.46), 0.108, 0.066, ((1, 0, 0), 1.35)))
        H = rel(P, (0, 0.965, 0.52), 0.62); d = su(0.04, d, ell(H, (0, 0, 0), (0.056, 0.064, 0.09)), cap(H, (0, -0.008, 0.05), (0, -0.018, 0.145), 0.042, 0.027)); E = rel(Q, (0.048, 0.985, 0.47), 0.0, 0.5, -1.15); d = su(0.014, d, ell(E, (0, 0.045, 0), (0.024, 0.055, 0.0115)))
        d = su(0.05, d, ell(Q, (0.088, 0.53, -0.27), (0.062, 0.145, 0.105)), ell(Q, (0.088, 0.53, 0.27), (0.052, 0.13, 0.08))); return su(0.025, d, cap(P, (0, 0.72, -0.44), (0, 0.66, -0.52), 0.026, 0.010), cap(P, (0, 0.865, 0.60), (0, 0.80, 0.585), 0.020, 0.006))
    def col(P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]
        return coat(P, '#8d7452', (st(y, 0.52, 0.45), '#d3c6aa'), (st(x, 0.12, 0.16) * st(y, 0.60, 0.55) * st(y, 0.44, 0.50) * (np.abs(z) < 0.24), '#3a2b1e'), (st(y, 0.74, 0.79) * st(x, 0.05, 0.02) * (z < 0.25), '#4a3726'), (st(z, 0.36, 0.40) * st(y, 0.70, 0.62) * 0.5, '#4a3726'), (st(z, 0.60, 0.66) * 0.6, '#5c4632'), (st(z, -0.43, -0.47) * st(x, 0.05, 0.03) * (y < 0.66), '#e6dfd0'), (st(y, 0.86, 0.82) * (z > 0.55), '#2c2018'), grain=0.14, scale=26)
    M.solid(body, (-0.24, 0.36, -0.55), (0.24, 1.10, 0.70), 0.0165, 1500, col); M.eyes((0.0535, 0.985, 0.555), 0.012)
    for s in (1, -1):   # (the horns, ringed, up, back and out)
        P = curve([(s * 0.026, 1.015, 0.505), (s * 0.055, 1.17, 0.485), (s * 0.10, 1.29, 0.39), (s * 0.145, 1.33, 0.25), (s * 0.165, 1.29, 0.12)], 15); R = [(0.031 * (1 - i / 15) + 0.005) * (1.14 if i % 2 else 0.94) for i in range(16)]; M.rod([tuple(p) for p in P], R, lambda V: coat(V, '#5e5142', grain=0.25, scale=30), 6, 0.75)
item('ibex_leg')(lambda M: leg(M, 0.48, (0.062, 0.029, 0.029), 0.018, 0.018, lambda P: coat(P, '#6e573e', (st(P[:, 1], -0.14, -0.26), '#2e231a'), (st(P[:, 1], -0.445, -0.46), '#15100c'), scale=26), 190))
@item('seal')
def _(M):   # (hauled out, lying on its belly; its fore flippers apart)
    def body(P):
        Q = ax(P); d = chain(P, [(0, 0.10, -0.62), (0, 0.145, -0.42), (0, 0.19, -0.12), (0, 0.20, 0.18), (0, 0.205, 0.42)], [0.055, 0.125, 0.205, 0.205, 0.150], 0.10); d = su(0.09, d, cap(P, (0, 0.22, 0.45), (0, 0.30, 0.60), 0.125, 0.10)); d = su(0.05, d, ell(P, (0, 0.315, 0.635), (0.098, 0.092, 0.105)), ell(P, (0, 0.285, 0.715), (0.056, 0.045, 0.045)))
        d = su(0.02, d, cap(Q, (0.035, 0.09, -0.66), (0.085, 0.045, -0.86), 0.038, 0.030, ((0.25, 1, 0), 2.4))); return np.maximum(d, -(P[:, 1] - 0.004))
    def col(P):
        k = nz(P * A((1, 1, 0.8)), 11); r = st(np.abs(k), 0.10, 0.03) * st(P[:, 1], 0.14, 0.24); return coat(P, '#77756e', (st(P[:, 1], 0.20, 0.32) * 0.75, '#3d3c3a'), (st(P[:, 1], 0.14, 0.05), '#a8a59b'), (r * 0.55 * (P[:, 2] < 0.5), '#b3b0a6'), (st(P[:, 2], 0.72, 0.75) * 0.6, '#9a958b'), (st(P[:, 2], -0.66, -0.74), '#33312f'), grain=0.08, scale=20)
    M.solid(body, (-0.27, -0.02, -0.93), (0.27, 0.45, 0.80), 0.02, 1400, col); M.eyes((0.062, 0.340, 0.705), 0.019)
    for s in (1, -1):
        M.ball((s * 0.015, 0.302, 0.756), 0.0075, '#0c0a0a', 5)
        for i in range(4): a = -0.25 + i * 0.16; M.leaf([[(s * 0.036, 0.276, 0.745), (s * 0.036, 0.2785, 0.745)], [(s * 0.105, 0.276 + a * 0.07, 0.765 - abs(a) * 0.06), (s * 0.105, 0.2765 + a * 0.07, 0.765 - abs(a) * 0.06)]], '#d8d4c8', (0, 0.3, 1))
item('seal_flipper')(lambda M: M.solid(lambda P: su(0.012, *[cap(P, (0, 0, 0.03), (0, -0.055 - 0.004 * i, 0.075 - i * 0.052), 0.030, 0.016, ((1, 0, 0), 2.3)) for i in range(4)]), (-0.05, -0.12, -0.13), (0.05, 0.05, 0.13), 0.0085, 200, lambda P: coat(P, '#4a4845', (st(P[:, 1], -0.05, -0.075), '#24211f'))))
@item('monkey')
def _(M):   # (a capuchin on all fours; pitched up it sits and climbs)
    def body(P):
        Q = ax(P); d = su(0.05, ell(P, (0, 0.250, -0.10), (0.066, 0.072, 0.085)), ell(P, (0, 0.255, 0.0), (0.066, 0.070, 0.10)), ell(P, (0, 0.268, 0.09), (0.072, 0.074, 0.062))); d = su(0.025, d, cap(P, (0, 0.29, 0.12), (0, 0.335, 0.155), 0.044, 0.038)); d = su(0.018, d, ell(P, (0, 0.368, 0.185), (0.052, 0.054, 0.056)), ell(P, (0, 0.345, 0.228), (0.028, 0.026, 0.022)))
        d = su(0.006, d, ell(Q, (0.054, 0.366, 0.178), (0.008, 0.017, 0.013))); d = su(0.012, d, cap(Q, (0.060, 0.255, 0.105), (0.072, 0.145, 0.085), 0.026, 0.018), cap(Q, (0.072, 0.145, 0.085), (0.066, 0.02, 0.11), 0.018, 0.0125), cap(Q, (0.066, 0.014, 0.108), (0.066, 0.012, 0.142), 0.0125, 0.009))
        d = su(0.012, d, cap(Q, (0.050, 0.225, -0.11), (0.078, 0.135, -0.055), 0.036, 0.022), cap(Q, (0.078, 0.135, -0.055), (0.068, 0.022, -0.115), 0.021, 0.013), cap(Q, (0.068, 0.015, -0.115), (0.068, 0.012, -0.065), 0.0135, 0.010)); return su(0.012, d, chain(P, [tuple(p) for p in curve([(0, 0.27, -0.17), (0, 0.25, -0.27), (0, 0.29, -0.37), (0, 0.40, -0.41), (0, 0.475, -0.36), (0, 0.455, -0.30), (0, 0.415, -0.315)], 14)], [0.019, 0.018, 0.017, 0.016, 0.0155, 0.015, 0.0145, 0.014, 0.0135, 0.013, 0.0125, 0.012, 0.0115, 0.011, 0.009]))
    def col(P):
        x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; front = st(z, 0.05, 0.12) * (y > 0.2)
        return coat(P, '#4a3322', (front, '#d9c49a'), (st(z, 0.205, 0.222) * st(y, 0.40, 0.385) * st(x, 0.042, 0.032), '#c99a80'), (st(y, 0.392, 0.408) * (z > 0.12), '#241710'), (st(y, 0.17, 0.12) * 0.7, '#2a1b12'), (st(z, 0.236, 0.247) * 0.5, '#7a5444'), grain=0.2, scale=50)
    M.solid(body, (-0.12, -0.01, -0.45), (0.12, 0.51, 0.27), 0.0088, 1500, col); M.eyes((0.0195, 0.372, 0.2335), 0.0072)
@item('dolphin')
def _(M):
    def body(P):
        d = chain(P, [(0, 0.0, 0.78), (0, 0.0, 0.52), (0, 0.0, 0.15), (0, 0.005, -0.25), (0, 0.015, -0.65), (0, 0.02, -1.0), (0, 0.02, -1.16)], [0.165, 0.225, 0.265, 0.235, 0.145, 0.062, 0.038], 0.12); d = su(0.05, d, ell(P, (0, 0.045, 0.86), (0.125, 0.115, 0.11)), cap(P, (0, -0.045, 0.92), (0, -0.055, 1.13), 0.055, 0.032, ((0, 1, 0), 1.25)))
        fin = both3(P[:, 0], 0.016, ell(P, (0, 0.27, -0.13), (0.05, 0.25, 0.17)), ell(P, (0, 0.46, -0.35), (0.3, 0.24, 0.17))); d = su(0.03, d, fin); Q = ax(P); d = su(0.03, d, cap(Q, (0.17, -0.13, 0.48), (0.37, -0.235, 0.27), 0.060, 0.022, ((0.45, 1, 0), 3.2)))
        F = rel(Q, (0, 0.02, -1.14)); fl = np.maximum(ell(F, (0.12, 0, -0.03), (0.25, 0.022, 0.13)), -ell(F, (0.07, 0, -0.21), (0.22, 0.2, 0.105))); return su(0.02, d, fl)
    M.solid(body, (-0.42, -0.31, -1.34), (0.42, 0.56, 1.19), 0.021, 1500, lambda P: coat(P, '#67747d', (st(P[:, 1] - 0.10 * np.cos(P[:, 2] * 2), 0.02, 0.12) * (P[:, 2] < 0.75), '#3c474f'), (st(P[:, 1], -0.09, -0.17) * st(P[:, 2], -0.9, -0.6) * (np.abs(P[:, 0]) < 0.2), '#d3d6d2'), (st(P[:, 2], -1.02, -1.1), '#3c474f'), grain=0.03, scale=6)); M.eyes((0.150, 0.005, 0.80), 0.015)
def both3(x, t, a, b): return np.maximum(np.maximum(a, -b), np.abs(x) - t)
@item('fish')
def _(M):   # (a trout, about 0.2 m)
    def body(P):
        d = ell(P, (0, 0, 0.012), (0.0215, 0.031, 0.088)); d = su(0.012, d, cap(P, (0, 0.001, -0.05), (0, 0.001, -0.088), 0.0125, 0.0085, ((1, 0, 0), 1.7))); return d
    M.solid(body, (-0.03, -0.04, -0.105), (0.03, 0.04, 0.11), 0.0052, 210, lambda P: coat(P, '#b3a878', (st(P[:, 1], 0.004, 0.018), '#4c5236'), (st(P[:, 1], -0.012, -0.022), '#e4dfcc'), (st(np.abs(P[:, 1] + 0.001), 0.007, 0.002) * 0.45, '#c0705c'), (st(nz(P, 120), 0.22, 0.34) * (P[:, 1] > -0.008), '#26261a'), grain=0.1, scale=70))
    c = ['#6a6a44', '#8a8458']; M.leaf([[(0, -0.009, -0.082), (0, 0.011, -0.082)], [(0, -0.026, -0.112), (0, 0.028, -0.112)], [(0, -0.034, -0.128), (0, 0.036, -0.128)]], c + ['#a09a70'], (1, 0, 0)); M.leaf([[(0, 0.027, 0.03), (0, 0.027, -0.012)], [(0, 0.050, 0.008), (0, 0.044, -0.024)]], c, (1, 0, 0)); M.leaf([[(0, -0.024, -0.03), (0, -0.018, -0.055)], [(0, -0.041, -0.048), (0, -0.033, -0.064)]], c, (1, 0, 0))
    for s in (1, -1): M.leaf([[(s * 0.019, -0.012, 0.045), (s * 0.018, -0.018, 0.038)], [(s * 0.036, -0.024, 0.014), (s * 0.028, -0.032, 0.012)]], c, (s, 1, 0))
    M.eyes((0.0145, 0.007, 0.076), 0.0048)

# ---------- what creeps ----------
@item('frog')
def _(M):   # (its hind legs apart)
    def body(P):
        Q = ax(P); d = su(0.012, ell(rel(P, (0, 0.031, -0.004), -0.32), (0, 0, 0), (0.031, 0.021, 0.042)), ell(P, (0, 0.040, 0.036), (0.025, 0.016, 0.024))); d = su(0.004, d, ell(Q, (0.0165, 0.053, 0.036), (0.0088, 0.0088, 0.0095))); return su(0.005, d, cap(Q, (0.022, 0.028, 0.024), (0.034, 0.016, 0.018), 0.0075, 0.0055), cap(Q, (0.034, 0.016, 0.018), (0.031, 0.005, 0.036), 0.0055, 0.0042), cap(Q, (0.031, 0.004, 0.036), (0.033, 0.0035, 0.048), 0.005, 0.0035))
    M.solid(body, (-0.05, -0.002, -0.06), (0.05, 0.07, 0.07), 0.0034, 620, lambda P: coat(P, '#77703a', (st(P[:, 1], 0.028, 0.016), '#cfc596'), (st(nz(P, 75, 3), 0.12, 0.26) * (P[:, 1] > 0.03), '#3a3318'), (st(np.abs(np.abs(P[:, 0]) - 0.018), 0.0035, 0.0015) * (P[:, 1] > 0.036) * (P[:, 2] < 0.02) * 0.6, '#a89850'), (st(np.abs(P[:, 0]), 0.018, 0.023) * st(P[:, 2], 0.012, 0.03) * (P[:, 1] > 0.036) * (P[:, 1] < 0.05), '#2c2212'), grain=0.12, scale=120)); M.eyes((0.0215, 0.0555, 0.040), 0.0060, '#0e0b06')
def frog_leg(M):   # (from the hip back: folded thigh, shank and long foot)
    f = lambda P: su(0.005, cap(P, (0, 0.008, 0.004), (0.004, 0.010, -0.042), 0.0125, 0.0085), cap(P, (0.004, 0.007, -0.040), (0.006, 0.0, -0.006), 0.0078, 0.0052), cap(P, (0.006, -0.010, -0.012), (0.010, -0.012, -0.058), 0.0055, 0.0042), cap(P, (0.010, -0.0125, -0.055), (0.018, -0.0135, -0.078), 0.0048, 0.003), cap(P, (0.010, -0.0125, -0.055), (0.004, -0.0135, -0.080), 0.0048, 0.003))
    M.solid(f, (-0.02, -0.022, -0.09), (0.03, 0.03, 0.025), 0.0031, 260, lambda P: coat(P, '#77703a', (st(np.sin(P[:, 2] * 260), 0.5, 0.8), '#3a3318'), (st(P[:, 1], -0.004, -0.012) * 0.6, '#a59a62'), grain=0.1, scale=120))
item('frog_leg')(frog_leg)
@item('crab')
def _(M):
    shell = lambda P: su(0.006, ell(P, (0, 0.044, 0.0), (0.056, 0.022, 0.041)), ell(P, (0, 0.040, 0.026), (0.040, 0.014, 0.022)))
    M.solid(shell, (-0.07, 0.015, -0.055), (0.07, 0.075, 0.06), 0.0055, 300, lambda P: coat(P, '#5a5c30', (st(P[:, 1], 0.044, 0.030), '#c9b27c'), (st(nz(P, 85), 0.08, 0.3), '#33371c'), (st(nz(P, 60, 7), 0.15, 0.35) * 0.6, '#96783c'), grain=0.15, scale=110)); c = lambda P: coat(P, '#7c6a36', (st(P[:, 1], 0.012, 0.0), '#a8562c'), grain=0.2, scale=90)
    for s in (1, -1):
        for i in range(4): z = 0.018 - i * 0.017; k = 1 - abs(i - 1.3) * 0.08; M.rod([(s * 0.046, 0.040, z), (s * 0.074 * k, 0.052, z * 1.7), (s * 0.098 * k, 0.026, z * 2.3 - 0.002), (s * 0.110 * k, 0.001, z * 2.7 - 0.004)], [0.0055, 0.0058, 0.0042, 0.001], c, 4)
        claw = lambda P, s=s: (lambda Q: su(0.003, cap(Q, (0.040, 0.038, 0.030), (0.060, 0.040, 0.050), 0.0075, 0.0085), ell(rel(Q, (0.050, 0.037, 0.070), 0, -0.55), (0, 0, 0), (0.0125, 0.0105, 0.021)), cap(Q, (0.047, 0.040, 0.082), (0.030, 0.038, 0.101), 0.0062, 0.0018), cap(Q, (0.040, 0.033, 0.082), (0.026, 0.031, 0.093), 0.0042, 0.0014)))(P * A((s, 1, 1)))
        M.solid(claw, *([(0.02, 0.02, 0.015), (0.08, 0.06, 0.11)] if s > 0 else [(-0.08, 0.02, 0.015), (-0.02, 0.06, 0.11)]), 0.0036, 150, lambda P: coat(P, '#8c6432', (st(P[:, 2], 0.082, 0.098), '#e2cfa6'), (st(P[:, 1], 0.036, 0.029) * 0.6, '#d2b684'), grain=0.2, scale=90))
        M.rod([(s * 0.016, 0.052, 0.040), (s * 0.018, 0.064, 0.046)], [0.0032, 0.0028], '#8a7440', 4); M.ball((s * 0.018, 0.066, 0.047), 0.0052, '#0c0a08', 5)
@item('scorpion')
def _(M):   # (its tail curled up over its back)
    c = lambda P: coat(P, '#c09c4a', (st(np.sin(P[:, 2] * 520), 0.55, 0.9) * (P[:, 1] > 0.018) * 0.5, '#7c5c28'), grain=0.14, scale=140)
    M.solid(lambda P: su(0.006, ell(P, (0, 0.021, 0.005), (0.021, 0.0105, 0.036)), ell(P, (0, 0.021, 0.038), (0.0185, 0.0098, 0.018))), (-0.03, 0.005, -0.04), (0.03, 0.04, 0.065), 0.0042, 200, c); Q = curve([(0, 0.022, -0.030), (0, 0.028, -0.060), (0, 0.056, -0.076), (0, 0.082, -0.058), (0, 0.090, -0.030)], 10); M.rod([tuple(p) for p in Q], [0.0085 if i % 2 else 0.0062 for i in range(11)], c, 5); M.ball((0, 0.090, -0.022), 0.0088, '#a07c38'); M.rod([(0, 0.092, -0.016), (0, 0.086, -0.004), (0, 0.075, -0.001)], [0.005, 0.0028, 0.0004], '#2a1a0e', 4)
    for s in (1, -1):
        for i in range(4): z = 0.026 - i * 0.014; M.rod([(s * 0.016, 0.018, z), (s * 0.036, 0.029, z - 0.004 * i + 0.003), (s * 0.052, 0.012, z - 0.009 * i + 0.006), (s * 0.058, 0.0, z - 0.012 * i + 0.007)], [0.0034, 0.0034, 0.0024, 0.0006], c, 4)
        M.rod([(s * 0.014, 0.020, 0.048), (s * 0.034, 0.024, 0.062), (s * 0.032, 0.022, 0.086)], [0.0042, 0.0048, 0.0042], c, 4); M.rod([(s * 0.032, 0.022, 0.084), (s * 0.034, 0.022, 0.098), (s * 0.028, 0.022, 0.112), (s * 0.020, 0.022, 0.126)], [0.0045, 0.0092, 0.0068, 0.0006], c, 5); M.rod([(s * 0.026, 0.021, 0.104), (s * 0.015, 0.021, 0.122)], [0.0036, 0.0005], '#8a5c28', 4); M.ball((s * 0.0045, 0.0315, 0.042), 0.0022, '#0a0806', 4)
def snake(M, base, dark, pale, r, head, viper):
    if not head:   # (one length of its body, along z)
        f = lambda P: cap(P, (0, 0.021, -0.034), (0, 0.021, 0.034), r, r, ((0, 1, 0), 1.12)); zig = lambda P: st(np.abs(P[:, 0] - 0.008 * np.sin(P[:, 2] * 92)), 0.0075, 0.0045) * (P[:, 1] > 0.026)
        side = lambda P: st(np.abs(P[:, 2]), 0.013, 0.008) * st(np.abs(P[:, 0]), 0.010, 0.014) * 0.8
        M.solid(f, (-0.03, 0, -0.06), (0.03, 0.045, 0.06), 0.0046, 330, lambda P: coat(P, base, (st(P[:, 1], 0.016, 0.008), pale), (zig(P) if viper else side(P), dark), grain=0.12, scale=220), False)
        return
    k = 1.28 if viper else 1.0
    M.solid(lambda P: su(0.01, ell(P, (0, 0.024, 0.006), (0.0175 * k, 0.0125, 0.024)), ell(P, (0, 0.023, 0.032), (0.0115 * k, 0.0095, 0.018)), cap(P, (0, 0.022, -0.02), (0, 0.022, -0.045), 0.0135, r)), (-0.03, 0, -0.07), (0.03, 0.045, 0.06), 0.0038, 230,
            lambda P: coat(P, base, (st(P[:, 1], 0.020, 0.014), pale), ((st(np.abs(P[:, 2] + 0.018), 0.009, 0.005) * (np.abs(P[:, 0]) > 0.005), '#e2cc4c') if not viper else (st(np.abs(np.abs(P[:, 0]) - 0.012 - P[:, 2] * -0.2), 0.004, 0.002) * (P[:, 1] > 0.024), dark)), ((st(np.abs(P[:, 2] + 0.032), 0.007, 0.004) * (P[:, 1] > 0.016), '#141210') if not viper else (st(np.abs(P[:, 0]), 0.004, 0.002) * (P[:, 2] < 0), dark)), grain=0.1, scale=200)); M.eyes((0.0118 * k, 0.0285, 0.030), 0.0036, '#8a2a10' if viper else '#0a0806')
    M.leaf([[(-0.0012, 0.0185, 0.048), (0.0012, 0.0185, 0.048)], [(-0.0010, 0.018, 0.064), (0.0010, 0.018, 0.064)]], '#1a0c0c')
item('snake_seg')(lambda M: snake(M, '#6a7446', '#23271a', '#c9caa0', 0.0175, False, False)); item('snake_head')(lambda M: snake(M, '#5e683e', '#23271a', '#d6d2aa', 0.0165, True, False))
item('viper_seg')(lambda M: snake(M, '#948466', '#2c211a', '#8e8068', 0.0195, False, True)); item('viper_head')(lambda M: snake(M, '#8a7a5e', '#2c211a', '#a8987c', 0.0175, True, True))

# ---------- birds ----------
def bird(M, o):
    """Body and neck: (y, z, r) along them; head (y, z, rx, ry, rz); bill: points and radii; tail: (y, z, length, spread, feathers, width, pitch); the wings folded, or held apart."""
    c = o['c']; bd = [(0, y, z) for y, z, r in o['body']]; br = [q[2] for q in o['body']]; hd = o['head']; k = o.get('k', 0.6); s = o.get('wide', 1.0); size = max(br)
    def body(P):
        d = chain(P * A((1 / s, 1, 1)), bd, br, size * k)
        if o.get('neck'): d = su(size * 0.35, d, chain(P, [(0, y, z) for y, z, r in o['neck']], [q[2] for q in o['neck']], size * 0.3))
        d = su(size * 0.3, d, ell(P, (0, hd[0], hd[1]), hd[2:5]))
        if o.get('fold'):   # (the wings folded along its flanks: the shoulder, the wrist, the tips crossed over the tail)
            Q = ax(P); a, b, t, w = o['fold']; d = su(size * 0.12, d, chain(Q, [a, b, t], [w * 0.9, w, w * 0.25], w * 0.6, ((1, 0.25, 0), 2.6)))
        return d
    pts = A(bd + [(0, q[0], q[1]) for q in o.get('neck', [])] + [(0, hd[0], hd[1])] + ([o['fold'][0], o['fold'][1], o['fold'][2]] if o.get('fold') else [])); m = max(size, max(hd[2:5])) * 1.25; lo, hi = pts.min(0) - m, pts.max(0) + m; lo[0] = -max(size * s, (abs(o['fold'][1][0]) + o['fold'][3]) if o.get('fold') else 0) * 1.3; hi[0] = -lo[0]
    M.solid(body, lo, hi, o.get('h', size / 9), o.get('tris', 700), c['body'])
    bp, bw = o['bill']; P = [tuple(q) for q in (curve([A((0, *q), float) for q in bp], 5) if len(bp) > 2 else [A((0, *q), float) for q in bp])]; R = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(bw)), bw); M.rod(P, list(R), c['bill'], 6, o.get('billw', 0.7))
    ty, tz, tl, sp, n, tw, tp = o['tail']
    for i in range(n): a = (i / (n - 1) * 2 - 1) * sp if n > 1 else 0; e = 1 - 0.14 * abs(a) / max(sp, 0.01) * (1 if o.get('round', True) else -1); M.feather((0.004 * a, ty - abs(a) * tw * 0.08 - 0.0008 * i, tz), (math.sin(a), math.sin(tp), -math.cos(a)), tl * e, tw, c['tail'])
    for q in o.get('fold_f', []):   # (the long flight feathers, showing past the folded wing: from, direction, length, width, colours)
        for s_ in (1, -1): p, d, l, w, col = q; M.feather((s_ * p[0], *p[1:]), (s_ * d[0], *d[1:]), l, w, col, (s_ * 1, 0.55, 0))
    ey, ez, ex, er = o['eye']; M.eyes((ex, ey, ez), er, c.get('eye', '#0a0807'))
    for L in o.get('legs', []): M.rod([tuple(p) for p in L[0]], L[1], c['leg'], 4, 1.0, True)

def toes(x, z, l, r, y=0.004, back=True): return [([(x, y + r, z), (x + math.sin(a) * l, y * 0.4, z + math.cos(a) * l)], [r, r * 0.4]) for a in ((-0.5, 0, 0.5, math.pi) if back else (-0.5, 0, 0.5))]

def wing(M, o):
    """One wing out to +x from the shoulder (0), its front edge to +z: the arm, the coverts in rows and the flight feathers."""
    b, ch, c = o['span'], o['chord'], o['c']; el, wr, tip = A((b * 0.20, 0, -ch * 0.10)), A((b * 0.44, 0, ch * 0.16)), A((b * 0.60, 0, ch * 0.10)); r = o.get('r', ch * 0.10); sh = A((-r * 0.4, 0, 0)); fr = o.get('fingers', 0)
    line = lambda t: sh + (el - sh) * t / 0.45 if t < 0.45 else el + (wr - el) * (t - 0.45) / 0.55; n2, n1 = o.get('sec', 11), o.get('pri', 10); w2 = b * 0.46 / n2 * 1.75
    for i in range(n2): t = (i + 0.3) / n2; p = line(t); M.feather(p + (0, -0.0012 * i * ch, ch * 0.02), (0.05 + 0.10 * t, -0.03, -1), ch * (0.86 - 0.08 * t) + p[2], w2, c['sec'], drop=0.06)
    for i in range(n1):   # (the primaries, fanned from the hand)
        t = i / (n1 - 1); p = wr + (tip - wr) * t + (0, -0.004 * ch - 0.0015 * i * ch, 0); a = 0.16 + (o.get('fan', 1.32) - 0.16) * t ** 0.9; l = ch * 0.72 + (b - tip[0] - ch * 0.10 - ch * 0.62) * t ** (0.75 if not fr else 0.6); l = l * (1 - 0.10 * max(0, t - 0.8) / 0.2) if fr else l; M.feather(p, (math.sin(a), 0, -math.cos(a)), l, o.get('pw', w2 * 1.05) * (0.8 if fr else 1 - 0.2 * t), c['pri'], tip=0.4 if fr else 0.3, drop=-0.05 if fr else 0.03)
    for row, (z0, l, col) in enumerate(((0.10, 0.52, c['cov']), (0.12, 0.30, c['cov2']))):   # (two rows of coverts over their roots, above and below)
        for i in range(9):
            t = (i + 0.2) / 9 * 1.28; p = line(t) if t <= 1 else wr + (tip - wr) * (t - 1) / 0.32; a = 0.1 + 0.9 * max(0, t - 0.85)
            for y in (0.05 + 0.03 * row, -0.04 - 0.02 * row): M.feather(p + (0, y * ch, ch * 0.05), (math.sin(a), 0, -math.cos(a)), ch * l, b * 0.60 / 9 * 1.7, c.get('under', col) if y < 0 else col, (0, 1, 0), 0.7, 0.05, 1 if y > 0 else -1)
    M.solid(lambda P: chain(P, [sh, el, wr, tip], [r * 1.25, r, r * 0.85, r * 0.45], r * 0.5, ((0, 1, 0), 1.25)), (-r * 2, -r * 1.6, -ch * 0.10 - r * 2), (tip[0] + r, r * 1.6, ch * 0.16 + r * 2), r / 2.6, 160, c['arm'])

def two(name, stand, fly, w):
    item(name)(lambda M: bird(M, stand)); item(name + '_fly')(lambda M: bird(M, fly)); item(name + '_wing')(lambda M: wing(M, w))
# A herring gull: white, a grey mantle, black tips with white spots, a yellow bill with its red one, pink legs
def g_body(P): return coat(P, '#f2f1ec', grain=0.03)
def g_fold(P): x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; return coat(P, '#f2f1ec', (np.maximum(st(x, 0.055, 0.068) * st(y, 0.165, 0.18), st(y, 0.245, 0.262)) * st(z, 0.12, 0.09), '#9aa5ad'), (st(z, -0.19, -0.23) * (x > 0.02), '#17181a'), grain=0.03)
gull = dict(body=[(0.185, 0.10, 0.058), (0.20, 0.03, 0.078), (0.205, -0.08, 0.066), (0.215, -0.18, 0.03)], neck=[(0.23, 0.12, 0.052), (0.285, 0.165, 0.040)], head=(0.312, 0.182, 0.036, 0.036, 0.045), bill=([(0.306, 0.215), (0.305, 0.255), (0.294, 0.276)], [0.013, 0.0105, 0.002]), tail=(0.215, -0.19, 0.12, 0.30, 5, 0.035, 0.0), eye=(0.320, 0.200, 0.0315, 0.0062),
            c=dict(body=g_body, bill=lambda V: coat(V, '#e6b52a', (st(V[:, 2], 0.248, 0.262) * st(V[:, 1], 0.30, 0.294), '#c8281c')), tail='#f4f3ee', leg='#d99f92'))
two('gull', dict(gull, fold=((0.058, 0.215, 0.08), (0.068, 0.222, -0.03), (0.030, 0.222, -0.25), 0.040), fold_f=[((0.030, 0.226, -0.17), (-0.10, 0.03, -1), 0.17, 0.030, ['#17181a', '#17181a']), ((0.045, 0.228, -0.12), (-0.10, 0.02, -1), 0.13, 0.034, ['#9aa5ad', '#e8e8e4'])], legs=[([(0.03, 0.14, 0.0), (0.032, 0.075, -0.008), (0.032, 0.006, 0.005)], [0.013, 0.0062, 0.0055])] + toes(0.032, 0.005, 0.045, 0.005), c=dict(gull['c'], body=g_fold)), dict(gull, body=[(y - 0.0, z, r) for y, z, r in gull['body']]),
    dict(span=0.70, chord=0.165, c=dict(sec=['#9aa5ad', '#f0f0ec'], pri=['#7c878e', '#131416'], cov='#9aa5ad', cov2='#a4aeb5', under='#eceae4', arm='#a4aeb5')))
# A golden eagle: dark brown, its nape golden, the wing's tips spread like fingers
two('eagle', *[dict(body=[(0.0, 0.20, 0.075), (-0.005, 0.08, 0.108), (0.0, -0.08, 0.10), (0.01, -0.24, 0.045)], neck=[(0.02, 0.22, 0.066), (0.035, 0.29, 0.052)], head=(0.045, 0.335, 0.042, 0.042, 0.055), bill=([(0.046, 0.375), (0.045, 0.415), (0.015, 0.432)], [0.021, 0.017, 0.002]), billw=0.62, tail=(0.012, -0.24, 0.30, 0.34, 7, 0.075, 0.0), eye=(0.056, 0.362, 0.035, 0.0075), tris=800,
    legs=[([(0.045, -0.06, -0.06), (0.05, -0.09, -0.13)], [0.034, 0.020]), ([(0.05, -0.095, -0.13), (0.05, -0.105, -0.20)], [0.014, 0.004]), ([(0.05, -0.095, -0.13), (0.075, -0.105, -0.19)], [0.012, 0.003])],
    c=dict(body=lambda P: coat(P, '#4a3322', (st(P[:, 2], 0.21, 0.28) * st(P[:, 1], 0.0, 0.05), '#a8773a'), (st(nz(P, 34), 0.05, 0.3) * 0.5, '#2c1d12'), grain=0.2, scale=40), bill=lambda V: coat(V, '#d6a52a', (st(V[:, 2], 0.392, 0.405), '#22201e')), tail=['#8a7458', '#2a1c12'], leg='#c99a2c', eye='#3a2008'))] * 2,
    dict(span=1.05, chord=0.42, fingers=1, fan=1.30, c=dict(sec=['#5c442c', '#2e2014'], pri=['#6a5236', '#17100a'], cov='#4a3422', cov2='#7a5a34', under='#4a3626', arm='#6a4c2c')))
del ITEMS['eagle_fly']
# A griffon vulture: buff, its ruff and its long bare neck pale, the flight feathers dark
def v_col(P): return coat(P, '#a98258', (st(P[:, 2], 0.22, 0.28), '#eee6d6'), (st(P[:, 2], 0.30, 0.34) * 1.0, '#cfc0aa'), (st(P[:, 2], -0.22, -0.3), '#4a3826'), grain=0.14, scale=26)
def v_sit(P): return coat(P, '#a98258', (st(P[:, 1], 0.40, 0.45) * (P[:, 2] > 0.16), '#eee6d6'), (st(P[:, 1], 0.47, 0.51) * (P[:, 2] > 0.16), '#cfc0aa'), (st(P[:, 2], -0.14, -0.24), '#33261a'), grain=0.14, scale=26)
two('vulture', dict(body=[(0.32, 0.12, 0.105), (0.28, 0.02, 0.145), (0.23, -0.14, 0.13), (0.19, -0.30, 0.055)], neck=[(0.40, 0.17, 0.088), (0.47, 0.245, 0.036), (0.55, 0.26, 0.030)], head=(0.585, 0.285, 0.034, 0.036, 0.052), bill=([(0.582, 0.325), (0.578, 0.362), (0.550, 0.374)], [0.019, 0.016, 0.002]), tail=(0.18, -0.28, 0.24, 0.22, 7, 0.07, -0.35), eye=(0.594, 0.310, 0.0285, 0.0065), tris=1000,
        fold=((0.115, 0.36, 0.10), (0.135, 0.33, -0.06), (0.055, 0.20, -0.36), 0.085), fold_f=[((0.10, 0.27, -0.10), (-0.10, -0.42, -1), 0.40, 0.085, ['#33261a', '#17100a']), ((0.12, 0.22, -0.02), (-0.05, -0.34, -1), 0.36, 0.09, ['#4a3826', '#221810'])], legs=[([(0.07, 0.19, 0.0), (0.075, 0.10, -0.02), (0.075, 0.015, 0.01)], [0.055, 0.024, 0.016])] + toes(0.075, 0.01, 0.085, 0.012), c=dict(body=v_sit, bill=lambda V: coat(V, '#8a8272', (st(V[:, 2], 0.335, 0.35), '#3a3630')), tail=['#33261a', '#17100a'], leg='#7d766c')),
    dict(body=[(0.0, 0.18, 0.095), (0.0, 0.04, 0.140), (0.0, -0.12, 0.12), (0.01, -0.28, 0.05)], neck=[(0.01, 0.25, 0.088), (0.02, 0.33, 0.034), (0.04, 0.39, 0.030)], head=(0.05, 0.435, 0.034, 0.036, 0.052), bill=([(0.047, 0.475), (0.043, 0.512), (0.015, 0.524)], [0.019, 0.016, 0.002]), tail=(0.012, -0.27, 0.24, 0.42, 7, 0.08, 0.0), eye=(0.059, 0.460, 0.0285, 0.0065), tris=800, legs=[([(0.06, -0.09, -0.08), (0.055, -0.115, -0.24), (0.055, -0.10, -0.33)], [0.045, 0.018, 0.006])], c=dict(body=v_col, bill=lambda V: coat(V, '#8a8272', (st(V[:, 2], 0.485, 0.50), '#3a3630')), tail=['#33261a', '#17100a'], leg='#7d766c')),
    dict(span=1.30, chord=0.52, fingers=1, fan=1.34, sec=13, c=dict(sec=['#4a3826', '#1c140e'], pri=['#33261a', '#120c08'], cov='#a07a50', cov2='#b99166', under='#b89a74', arm='#b38a5e')))
# A grey heron and a white stork: long legs, a long neck held in an S (the heron's, drawn back in flight), a dagger of a bill
def long_legs(x, hip, knee, r, toe): return [([(x, hip, -0.02), (x, knee, -0.045), (x, 0.008, 0.0)], [r * 1.5, r * 1.25, r])] + toes(x, 0.0, toe, r * 0.75)
def h_col(P): x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; up = st(y, 0.68, 0.72) * (z > 0.02); return coat(P, '#8d979d', (up, '#ecebe5'), (up * (y < 0.88) * st(x, 0.011, 0.005) * (z > 0.12) * (nz(P, 60) > -0.1), '#2a2c30'), (st(y, 0.945, 0.957) * st(x, 0.004, 0.011), '#17181c'), (st(z, -0.16, -0.24), '#4a5258'), (st(y, 0.60, 0.54) * (z > 0) * 0.6, '#d3d4d0'), (st(np.abs(x - 0.06) + np.abs(y - 0.60), 0.035, 0.012) * (z > 0.03), '#1e2024'), grain=0.06)
two('heron', dict(body=[(0.60, 0.07, 0.062), (0.575, 0.0, 0.082), (0.545, -0.10, 0.068), (0.52, -0.20, 0.03)], neck=[tuple((*p[1:], r)) for p, r in zip(curve([(0, 0.62, 0.09), (0, 0.70, 0.145), (0, 0.78, 0.125), (0, 0.86, 0.095), (0, 0.925, 0.125)], 8), np.linspace(0.043, 0.020, 9))], head=(0.94, 0.150, 0.021, 0.022, 0.042), bill=([(0.936, 0.185), (0.922, 0.315)], [0.0125, 0.0015]), tail=(0.51, -0.18, 0.10, 0.16, 4, 0.04, -0.4), eye=(0.946, 0.166, 0.0185, 0.0055), tris=900, h=0.0075,
        fold=((0.062, 0.60, 0.06), (0.070, 0.575, -0.05), (0.028, 0.505, -0.27), 0.052), fold_f=[((0.035, 0.53, -0.15), (-0.10, -0.40, -1), 0.17, 0.045, ['#3a4046', '#1c1f23']), ((0.0, 0.955, 0.125), (0.02, -0.12, -1), 0.13, 0.008, ['#17181c', '#17181c'])], legs=long_legs(0.032, 0.52, 0.27, 0.0068, 0.075), c=dict(body=h_col, bill='#d2a83a', tail='#6a747a', leg='#8f8256', eye='#c9a020')),
    dict(body=[(0.0, 0.10, 0.060), (0.0, 0.02, 0.078), (0.0, -0.10, 0.062), (0.005, -0.19, 0.026)], neck=[(0.0, 0.13, 0.05), (-0.035, 0.20, 0.036), (0.01, 0.245, 0.030), (0.04, 0.20, 0.024)], head=(0.045, 0.245, 0.021, 0.022, 0.042), bill=([(0.043, 0.28), (0.036, 0.41)], [0.0125, 0.0015]), tail=(0.0, -0.18, 0.11, 0.30, 5, 0.045, 0.0), eye=(0.051, 0.261, 0.0185, 0.0055), tris=700, legs=[([(0.025, -0.02, -0.14), (0.022, -0.02, -0.35), (0.022, -0.028, -0.56), (0.022, -0.028, -0.63)], [0.010, 0.0075, 0.0065, 0.003])], c=dict(body=lambda P: coat(P, '#8d979d', (st(P[:, 2], 0.11, 0.16), '#e6e5df'), (st(P[:, 1], 0.05, 0.06) * (P[:, 2] > 0.2), '#17181c'), grain=0.06), bill='#d2a83a', tail='#6a747a', leg='#8f8256', eye='#c9a020')),
    dict(span=0.88, chord=0.36, r=0.026, fan=1.15, c=dict(sec=['#5a646a', '#2a2e33'], pri=['#4a5258', '#17191c'], cov='#8d979d', cov2='#9ba5ab', under='#8a9399', arm='#a3acb1')))
def s_col(P): return coat(P, '#f3f1ea', (st(P[:, 2], -0.10, -0.17) * (np.abs(P[:, 0]) > 0.012) * (P[:, 1] < 0.72), '#15161a'), grain=0.04)
two('stork', dict(body=[(0.67, 0.08, 0.078), (0.635, 0.0, 0.102), (0.60, -0.11, 0.085), (0.565, -0.22, 0.035)], neck=[tuple((*p[1:], r)) for p, r in zip(curve([(0, 0.70, 0.10), (0, 0.80, 0.155), (0, 0.89, 0.135), (0, 0.965, 0.145)], 7), np.linspace(0.056, 0.028, 8))], head=(0.985, 0.165, 0.029, 0.030, 0.045), bill=([(0.982, 0.20), (0.955, 0.375)], [0.0165, 0.002]), tail=(0.56, -0.20, 0.11, 0.16, 4, 0.05, -0.4), eye=(0.991, 0.183, 0.0265, 0.0058), tris=900, h=0.0085,
        fold=((0.078, 0.665, 0.07), (0.088, 0.635, -0.05), (0.034, 0.555, -0.29), 0.062), fold_f=[((0.05, 0.60, -0.13), (-0.12, -0.35, -1), 0.23, 0.06, ['#15161a', '#15161a']), ((0.07, 0.575, -0.06), (-0.10, -0.30, -1), 0.22, 0.06, ['#15161a', '#1e1f24'])], legs=long_legs(0.04, 0.56, 0.30, 0.0085, 0.085), c=dict(body=s_col, bill='#c8341c', tail='#f3f1ea', leg='#c23a20')),
    dict(body=[(0.0, 0.12, 0.076), (0.0, 0.02, 0.098), (0.0, -0.11, 0.076), (0.005, -0.21, 0.032)], neck=[(0.0, 0.16, 0.055), (0.0, 0.26, 0.036), (0.0, 0.37, 0.028)], head=(0.0, 0.41, 0.029, 0.030, 0.045), bill=([(-0.002, 0.445), (-0.012, 0.62)], [0.0165, 0.002]), tail=(0.0, -0.20, 0.12, 0.32, 5, 0.055, 0.0), eye=(0.006, 0.428, 0.0265, 0.0058), tris=700, legs=[([(0.03, -0.02, -0.15), (0.026, -0.025, -0.38), (0.026, -0.03, -0.62), (0.026, -0.03, -0.70)], [0.012, 0.009, 0.0075, 0.003])], c=dict(body=lambda P: coat(P, '#f3f1ea', grain=0.04), bill='#c8341c', tail='#f3f1ea', leg='#c23a20')),
    dict(span=1.02, chord=0.40, r=0.03, fingers=1, fan=1.28, c=dict(sec=['#1c1d22', '#101115'], pri=['#1c1d22', '#0e0f12'], cov='#eeece5', cov2='#f6f4ee', under='#eeece5', arm='#f6f4ee')))
# (and picking something off the grass: leaning forward, the neck down)
item('stork_feed')(lambda M: bird(M, dict(body=[(0.60, 0.10, 0.078), (0.63, 0.0, 0.102), (0.655, -0.11, 0.085), (0.67, -0.22, 0.035)], neck=[tuple((*p[1:], r)) for p, r in zip(curve([(0, 0.60, 0.13), (0, 0.56, 0.24), (0, 0.42, 0.31), (0, 0.27, 0.33)], 7), np.linspace(0.056, 0.028, 8))], head=(0.235, 0.345, 0.029, 0.040, 0.034), bill=([(0.205, 0.36), (0.045, 0.425)], [0.0165, 0.002]), tail=(0.67, -0.20, 0.11, 0.16, 4, 0.05, 0.1), eye=(0.232, 0.364, 0.0265, 0.0058), tris=900, h=0.0085,
    fold=((0.078, 0.63, 0.08), (0.088, 0.64, -0.05), (0.034, 0.665, -0.29), 0.062), fold_f=[((0.05, 0.67, -0.13), (-0.12, -0.02, -1), 0.23, 0.06, ['#15161a', '#15161a']), ((0.07, 0.62, -0.06), (-0.10, 0.05, -1), 0.22, 0.06, ['#15161a', '#1e1f24'])], legs=long_legs(0.04, 0.56, 0.30, 0.0085, 0.085),
    c=dict(body=lambda P: coat(P, '#f3f1ea', (st(P[:, 2], -0.10, -0.17) * (np.abs(P[:, 0]) > 0.012) * (P[:, 1] < 0.74), '#15161a'), grain=0.04), bill='#c8341c', tail='#f3f1ea', leg='#c23a20'))))
# The mallard, he and she: afloat (0: the water's top) and flying (0: its middle)
def drake(up): return lambda P: coat(P, '#a9a59c', (st(P[:, 2], 0.075, 0.095) * st(P[:, 1] - P[:, 2] * 0.4, up - 0.005, up + 0.01), '#0f4a32'), (st(np.abs(P[:, 1] - P[:, 2] * 0.4 - up), 0.009, 0.004) * (P[:, 2] > 0.06), '#f2f0e8'), (st(P[:, 2], 0.05, 0.085) * st(P[:, 1] - P[:, 2] * 0.4, up - 0.004, up - 0.016), '#5c3018'), (st(P[:, 2], -0.13, -0.16), '#121314'), (st(P[:, 1], 0.075, 0.10) * (P[:, 2] < 0.05) * (P[:, 2] > -0.14) * 0.6 * (up > 0), '#7a6a58'), grain=0.08, scale=90)
def hen(P): return coat(P, '#8a6c48', (st(nz(P, 62), -0.02, 0.22) * 0.75, '#4a3420'), (st(nz(P, 85, 4), 0.1, 0.3) * 0.5, '#c9a878'), (st(P[:, 1], 0.02, -0.02) * 0.4, '#b89a70'), grain=0.14, scale=110)
for nm, c, bl in (('duck', drake(0.052), '#c9b52c'), ('duck_hen', hen, '#a8702c')):
    item(nm)(lambda M, c=c, bl=bl: bird(M, dict(body=[(0.035, 0.09, 0.055), (0.035, 0.0, 0.074), (0.04, -0.10, 0.062), (0.060, -0.18, 0.026)], wide=1.12, neck=[(0.075, 0.115, 0.042), (0.125, 0.135, 0.031)], head=(0.158, 0.148, 0.031, 0.031, 0.041), bill=([(0.152, 0.180), (0.143, 0.208), (0.139, 0.234)], [0.0135, 0.012, 0.0085]), billw=1.45, tail=(0.066, -0.18, 0.075, 0.30, 5, 0.032, 0.22), eye=(0.167, 0.163, 0.0265, 0.0052), tris=800, h=0.0072, fold=((0.070, 0.062, 0.055), (0.079, 0.066, -0.03), (0.028, 0.082, -0.21), 0.042),
        fold_f=[((0.050, 0.075, -0.10), (-0.12, 0.05, -1), 0.13, 0.032, ['#5a4a3a', '#3a2e24']), ((0.084, 0.055, -0.045), (-0.10, 0.06, -1), 0.05, 0.022, ['#e8e8e4', '#2a4a9a'])], c=dict(body=c, bill=bl, tail=['#8a8478', '#e4e0d6'] if nm == 'duck' else ['#6a5236', '#b89a70'], leg='#d8782a'))))
    item(nm + '_fly')(lambda M, c=c, bl=bl: bird(M, dict(body=[(0.0, 0.09, 0.050), (0.0, 0.0, 0.070), (0.0, -0.10, 0.058), (0.004, -0.18, 0.024)], neck=[(0.005, 0.13, 0.036), (0.008, 0.20, 0.027)], head=(0.012, 0.245, 0.029, 0.029, 0.040), bill=([(0.008, 0.277), (0.0, 0.305), (-0.004, 0.33)], [0.0135, 0.012, 0.0085]), billw=1.45, tail=(0.004, -0.18, 0.085, 0.36, 5, 0.034, 0.0), eye=(0.021, 0.26, 0.0245, 0.0052), tris=560,
        c=dict(body=(lambda P: coat(P, '#a9a59c', (st(P[:, 2], 0.05, 0.075), '#5c3018'), (st(P[:, 2], 0.145, 0.150), '#f2f0e8'), (st(P[:, 2], 0.162, 0.168), '#0f4a32'), (st(P[:, 2], -0.13, -0.16), '#121314'), grain=0.08, scale=90)) if c is not hen else hen, bill=bl, tail=['#8a8478', '#e4e0d6'], leg='#d8782a'))))
item('duck_wing')(lambda M: wing(M, dict(span=0.43, chord=0.135, r=0.013, c=dict(sec=['#26479c', '#f0eee6'], pri=['#6a5c4c', '#463a2e'], cov='#8a7e70', cov2='#7d7264', under='#e2ded4', arm='#7d7264'))))
# Parrots: a scarlet macaw and an amazon, perched (feet at 0) and flying (the same height)
def mac(P): x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; return coat(P, '#c01c1c', (st(x, 0.038, 0.046) * st(z, 0.03, 0.0) * (y < 0.17), '#e0b018'), (st(x, 0.034, 0.040) * st(z, -0.03, -0.06) * (y < 0.17), '#1f4fae'), (st(np.hypot(y - 0.222, z - 0.150), 0.026, 0.018) * (x > 0.014), '#f1ece2'), grain=0.1, scale=90)
two('macaw', *[dict(body=[(0.135, 0.075, 0.042), (0.115, 0.025, 0.054), (0.09, -0.04, 0.044), (0.075, -0.10, 0.02)], neck=[(0.175, 0.095, 0.042), (0.20, 0.115, 0.038)], head=(0.215, 0.135, 0.034, 0.037, 0.040), bill=([(0.224, 0.165), (0.222, 0.196), (0.178, 0.205)], [0.020, 0.018, 0.002]), billw=0.75, tail=(0.075, -0.10, 0.42, 0.075, 5, 0.034, -0.12), eye=(0.228, 0.152, 0.0305, 0.0052), h=0.0058, c=dict(body=mac if f else (lambda P: coat(P, '#c01c1c', (st(np.hypot(P[:, 1] - 0.222, P[:, 2] - 0.150), 0.026, 0.018) * (np.abs(P[:, 0]) > 0.014), '#f1ece2'), grain=0.1, scale=90)), bill=lambda V: coat(V, '#ece2c8', (st(V[:, 1], 0.200, 0.188), '#1c1a18')), tail=['#c01c1c', '#a81824'], leg='#4a4644'),
    **(dict(fold=((0.042, 0.145, 0.06), (0.047, 0.125, 0.0), (0.016, 0.075, -0.15), 0.030), fold_f=[((0.022, 0.09, -0.08), (-0.10, -0.14, -1), 0.17, 0.026, ['#1f4fae', '#1a3f94'])], legs=[([(0.022, 0.075, 0.02), (0.024, 0.012, 0.012)], [0.018, 0.008])] + toes(0.024, 0.012, 0.026, 0.006)) if f else dict(legs=[([(0.02, 0.085, -0.01), (0.022, 0.065, -0.05)], [0.014, 0.007])]))) for f in (1, 0)], dict(span=0.46, chord=0.15, r=0.013, c=dict(sec=['#1f4fae', '#173c8c'], pri=['#1f4fae', '#142f70'], cov='#e0b018', cov2='#c01c1c', under='#b8241c', arm='#c01c1c')))
def amz(P): x, y, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; return coat(P, '#3f8f34', (st(z, 0.075, 0.095) * st(y, 0.125, 0.135), '#dcc232'), (st(nz(P, 130), 0.1, 0.3) * 0.35, '#2a6424'), (st(np.hypot(y - 0.075, z + 0.005), 0.016, 0.01) * (x > 0.028), '#c02a22'), grain=0.1, scale=120)
two('amazon', *[dict(body=[(0.088, 0.05, 0.031), (0.074, 0.015, 0.038), (0.058, -0.03, 0.030), (0.048, -0.07, 0.014)], neck=[(0.112, 0.062, 0.031), (0.128, 0.074, 0.028)], head=(0.137, 0.085, 0.0245, 0.026, 0.028), bill=([(0.139, 0.106), (0.137, 0.124), (0.113, 0.129)], [0.0125, 0.0115, 0.0015]), billw=0.75, tail=(0.05, -0.07, 0.095, 0.16, 5, 0.026, -0.1), eye=(0.145, 0.097, 0.0215, 0.0042), h=0.0042, tris=600, c=dict(body=amz, bill='#3a3630', tail=['#3f8f34', '#8aa838'], leg='#6a665e', eye='#b04a10'),
    **(dict(fold=((0.030, 0.095, 0.04), (0.034, 0.080, -0.005), (0.012, 0.050, -0.10), 0.022), legs=[([(0.016, 0.048, 0.01), (0.017, 0.009, 0.007)], [0.012, 0.006])] + toes(0.017, 0.007, 0.018, 0.0045)) if f else {})) for f in (1, 0)], dict(span=0.27, chord=0.105, r=0.009, c=dict(sec=['#3f8f34', '#1f3f7a'], pri=['#2a6a3a', '#1a2f5c'], cov='#3f8f34', cov2='#4a9c3c', under='#5a9a44', arm='#4a9c3c')))

# The garden's birds (three/visitors3d.js): each in pieces about its own joints, 0.78 from bill to tail (scaled there to its size)
GARDEN = {
    'sparrow': dict(skull=0.92, stout=1.12, tail=0.26, bill=(0.10, 0.036, '#3c342c'), leg='#a87a5c', eye='#0a0807', wing=['#6e4c30', '#2e2218'], bar='#d8ccb4', cov='#7a4e2c',
        body=lambda P: coat(P, '#b3a894', (st(P[:, 1], 0.05, 0.12), '#7a5638'), (st(np.sin(P[:, 0] * 95), 0.3, 0.8) * st(P[:, 1], 0.10, 0.14), '#2c2018'), grain=0.1, scale=30), head=lambda P: coat(P, '#cfc6b4', (st(P[:, 1], 0.045, 0.065), '#7d766c'), (st(np.abs(P[:, 1] - 0.045), 0.03, 0.015) * st(np.abs(P[:, 0]), 0.05, 0.075) * (P[:, 2] < 0.05), '#6e3a1c'), (st(P[:, 1], -0.03, -0.05) * st(P[:, 2], 0.0, 0.04), '#17130f'), grain=0.08, scale=30)),
    'blackbird': dict(skull=0.86, stout=0.98, tail=0.36, bill=(0.135, 0.032, '#e08a1c'), leg='#4a3a2c', eye='#d8901c', wing=['#1c1a1b', '#121112'], bar=None, cov='#201e1f', body=lambda P: coat(P, '#1b191a', grain=0.2, scale=30), head=lambda P: coat(P, '#1b191a', grain=0.2, scale=30)),
    'crow': dict(skull=0.78, stout=0.90, tail=0.30, bill=(0.165, 0.040, '#131315'), leg='#131214', eye='#050505', wing=['#17181d', '#0d0d11'], bar=None, cov='#1b1c22', body=lambda P: coat(P, '#16161b', grain=0.25, scale=26), head=lambda P: coat(P, '#16161b', grain=0.25, scale=26)),
}
def garden(name, K):
    k = K['stout']
    def body(M):
        def f(P): return su(0.08, ell(rel(P, (0, 0, 0.03), -0.18), (0, 0, 0), (0.150 * k, 0.150 * k, 0.225)), ell(P, (0, 0.075, 0.165), (0.105, 0.105, 0.10)), cap(P, (0, 0.0, -0.12), (0, 0.025, -0.27), 0.095 * k, 0.040))
        M.solid(f, (-0.22, -0.2, -0.34), (0.22, 0.22, 0.3), 0.019, 420, K['body'])
        for i in range(5): a = (i / 2 - 1) * 0.13; M.feather((0.02 * a, 0.022 - abs(a) * 0.03 - 0.002 * i, -0.24), (math.sin(a), 0.03, -1), K['tail'], 0.072, K['wing'])
    def folded(M):
        for s in (1, -1):
            f = lambda P, s=s: (lambda Q: chain(Q, [(0.125 * k, 0.045, 0.14), (0.150 * k, 0.030, 0.0), (0.075 * k, 0.045, -0.24)], [0.062, 0.078, 0.020], 0.05, ((1, 0.2, 0), 2.4)))(P * A((s, 1, 1)))
            M.solid(f, (0.02 if s > 0 else -0.25, -0.09, -0.3), (0.25 if s > 0 else -0.02, 0.16, 0.24), 0.014, 170, lambda P: coat(P, K['wing'][0], (st(P[:, 2], 0.0, 0.08), K['cov']), grain=0.15, scale=30))
            for i in range(4): M.feather((s * (0.155 * k - i * 0.006), 0.012 + i * 0.022, -0.03 - i * 0.015), (-s * 0.22, 0.05, -1), 0.30 + 0.03 * i, 0.062, K['wing'], (s, 0.35, 0))
            if K['bar']: M.leaf([[(s * 0.186 * k, 0.075, 0.045), (s * 0.186 * k, 0.072, 0.02)], [(s * 0.190 * k, -0.02, 0.02), (s * 0.190 * k, -0.02, -0.005)]], K['bar'], (s, 0, 0))
    def head(M):
        q = K['skull']; M.solid(lambda P: su(0.05, ell(P, (0, 0.012, 0.012), (0.094 * q, 0.093 * q, 0.108 * q)), ell(P, (0, -0.065, -0.05), (0.098 * k * 0.97, 0.085, 0.085))), (-0.13, -0.17, -0.16), (0.13, 0.13, 0.15), 0.014, 300, K['head']); l, r, c = K['bill']; M.rod([(0, 0.0, 0.095 * q), (0, -0.002, 0.095 * q + l * 0.6), (0, -0.018, 0.10 * q + l)], [r, r * 0.72, 0.003], c, 6, 0.8); M.eyes((0.080 * q, 0.012 + 0.016 * q, 0.012 + 0.054 * q), 0.0155 * q, K['eye'])
        if name == 'blackbird': M.eyes((0.0835 * q, 0.012 + 0.016 * q, 0.013 + 0.0545 * q), 0.0118, '#050505')
    def legs(M):
        for s in (1, -1):
            M.rod([(s * 0.065, -0.10, -0.01), (s * 0.068, -0.20, -0.025), (s * 0.068, -0.345, 0.012)], [0.034, 0.013, 0.011], K['leg'], 5)
            for a in (-0.45, 0, 0.45, math.pi): M.rod([(s * 0.068, -0.343, 0.012), (s * 0.068 + math.sin(a) * 0.085, -0.356, 0.012 + math.cos(a) * 0.085)], [0.0105, 0.004], K['leg'], 4)
    for p, f in (('body', body), ('folded', folded), ('head', head), ('legs', legs)): item(name + '_' + p)(f)
    item(name + '_wing')(lambda M: wing(M, dict(span=0.56, chord=0.25, r=0.022, sec=8, pri=8, fingers=1 if name == 'crow' else 0, c=dict(sec=K['wing'], pri=K['wing'], cov=K['cov'], cov2=K['cov'], arm=K['cov']))))
for n_, K_ in GARDEN.items(): garden(n_, K_)


def main():
    a = sys.argv[sys.argv.index('--') + 1:]; out = a[0]; only = a[a.index('--only') + 1].split(',') if '--only' in a else None; kept = os.path.join(out, 'kept'); os.makedirs(kept, exist_ok=True); t0 = time.time(); arr, head, nv, ni, got = [[] for _ in range(4)], {}, 0, 0, {}
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    for n, f in ITEMS.items():
        at = os.path.join(kept, n + '.npz')
        if only and n not in only and os.path.exists(at): z = np.load(at); V, N, C, F = (z[k] for k in 'VNCF')
        else: M = Model(); f(M); V, N, C, F = M.done(); F = A(F); np.savez(at, V=V, N=N, C=C, F=F); print('CRITTER %-16s %5d tris %5d verts %s %.0f s' % (n, len(F), len(V), np.round(np.ptp(V, 0), 2), time.time() - t0), flush=True)
        got[n] = (V, C, F); s = float(np.abs(V).max()); L = np.clip(C, 0, 1); L = np.where(L <= 0.0031308, L * 12.92, 1.055 * L ** (1 / 2.4) - 0.055)
        for q, d in zip(arr, (np.pad(np.round(V / s * 32767).astype(np.int16), ((0, 0), (0, 1))), np.pad(np.round(np.clip(N, -1, 1) * 127).astype(np.int8), ((0, 0), (0, 1))), np.pad(np.round(L * 255).astype(np.uint8), ((0, 0), (0, 1))), F.reshape(-1).astype(np.uint16))): q.append(d)
        head[n] = [round(s, 6), nv, len(V), ni, F.size]; nv += len(V); ni += F.size
    j = json.dumps({'nv': nv, 'ni': ni, 'items': head}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    with open(os.path.join(out, 'critters.bin'), 'wb') as f: f.write(struct.pack('<I', len(j)) + j); [f.write(np.concatenate(x).tobytes()) for x in arr]
    print('DONE', len(head), 'pieces', nv, 'verts', ni // 3, 'tris %.0f s' % (time.time() - t0), flush=True)
    if '--sheet' in a: sheet(os.path.join(out, 'sheet.jpg'), {n: g for n, g in got.items() if not only or n in only})


def sheet(path, got):
    """All of them side by side, each at the same size in the picture."""
    m = bpy.data.materials.new('m'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; at = N.new('ShaderNodeAttribute'); at.attribute_name = 'col'; b = N['Principled BSDF']; b.inputs['Roughness'].default_value = 0.8; L.new(at.outputs['Color'], b.inputs['Base Color']); cols = math.ceil(math.sqrt(len(got) * 1.6)); c, s = math.cos(-0.95), math.sin(-0.95)
    for i, (n, (V, C, F)) in enumerate(got.items()):
        k = 0.86 / max(np.ptp(V, 0).max(), 1e-6); W = (V - (V.max(0) + V.min(0)) / 2) * k; x, y, z = W[:, 0] * c - W[:, 2] * s, W[:, 1], W[:, 0] * s + W[:, 2] * c; me = bpy.data.meshes.new(n); me.from_pydata([(p + i % cols, -r, q - i // cols) for p, q, r in zip(x, y, z)], [], [tuple(int(j) for j in f) for f in F]); q = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); q.data.foreach_set('color', np.pad(C, ((0, 0), (0, 1)), constant_values=1).astype(np.float32).reshape(-1)); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(m); o = bpy.data.objects.new(n, me); bpy.context.collection.objects.link(o)
    rows = math.ceil(len(got) / cols); sc = bpy.context.scene; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(cols, rows * 1.0) * 1.0; cam.location = ((cols - 1) / 2, -8, -(rows - 1) / 2 + 2.2); cam.rotation_euler = (math.radians(90 - 15.4), 0, 0); bpy.context.collection.objects.link(cam); sc.camera = cam
    su_ = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); su_.data.energy = 3.2; su_.rotation_euler = (0.7, 0.35, 0.3); bpy.context.collection.objects.link(su_); sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.62, 0.68, 1); sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = 3; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = 1800, int(1800 * rows / cols); sc.render.image_settings.file_format = 'JPEG'; sc.render.filepath = path; bpy.ops.render.render(write_still=True)


if __name__ == '__main__': main()
