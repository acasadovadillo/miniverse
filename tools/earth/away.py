"""Bakes src/world/awaydata.js: the land of the other piece of the world (region.py AWAY: Madrigal de la Vera), as every thread has it. Its height
every STEP m by the MDT25 where one can go and all round it, and every FSTEP m by the MDT200, as far as one can see, the hills beyond; and the line
of its municipality. All of the Instituto Geografico Nacional, CC BY 4.0 scne.es. Run: LAND=away python tools/earth/away.py <data folder>"""
import os, sys, math
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); from region import *; from mosaic import tif
D = sys.argv[1]; ALPH = ''.join(chr(v) for v in range(35, 126) if v != 92)
def pack(h):   # (90 signs: a step from the one before, -43 to 44; 88: so many zeros, two signs; 89: a height, two signs)
    out = []; p = 0
    for v in h.ravel().tolist():
        d = v - p; out.append(ALPH[d + 43] if -43 <= d <= 44 else ALPH[89] + ALPH[v // 90] + ALPH[v % 90]); p = v
    return ''.join(out).replace("'", "\\'")
def grid(x0, y0, x1, y1, st): i, j = math.floor((x0 - CITY[0]) / st), math.floor((y0 - CITY[1]) / st); w, h = math.ceil((x1 - x0) / st) + 2, math.ceil((y1 - y0) / st) + 2; return i * st + CITY[0], j * st + CITY[1], w, h
def table(f, n, e0, n0, cell, sig, box, st, most=8099):
    A = tif(D + '/relieve/' + f, n, n).astype(np.float32); A = blur(np.maximum(A, 0), sig); X, Y, w, h = grid(*box, st); x, y = np.meshgrid(np.arange(w) * st + X, np.arange(h) * st + Y); z = np.round(sample(A, e0, n0, cell, x, y)).astype(int); print(f, w, 'x', h, z.min(), z.max()); return '{ x: %d, y: %d, w: %d, h: %d, step: %d, z: \'%s\' }' % (X, Y, w, h, st, pack(z))
T = np.load(D + '/term.npy') + SHIFT; lo, hi = T.min(0), T.max(0); STEP, FSTEP, M = 128, 640, 2300
near = table('r25.tif', 1600, 280000, 4470000, 25, 1.6, (lo[0] - M, lo[1] - M, hi[0] + M, hi[1] + M), STEP); c = (lo + hi) / 2; far = table('r200.tif', 600, 240000, 4510000, 200, .8, (c[0] - 40000, c[1] - 40000, c[0] + 40000, c[1] + 40000), FSTEP)
def thin(P, tol):
    keep = {0, len(P) - 1}; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        v = P[b] - P[a]; l = np.hypot(*v); w = P[a + 1:b] - P[a]; d = abs(v[0] * w[:, 1] - v[1] * w[:, 0]) / l if l > 1 else np.hypot(w[:, 0], w[:, 1]); k = int(d.argmax())
        if d[k] > tol: k += a + 1; keep.add(k); st += [(a, k), (k, b)]
    return P[sorted(keep)]
L = thin(T, 12); print('line', len(T), '->', len(L))
open(os.path.join(HERE, '../../src/world/awaydata.js'), 'w').write("""// The land of the other piece of the world, Madrigal de la Vera (sheets.js AWAY): baked by tools/earth/away.py, do not edit by hand.
// From the MDT25 and the MDT200, and its line from the administrative units, of the Instituto Geografico Nacional (CC BY 4.0 scne.es).
// near: its height where one can go and round it, a point every step metres; far: the land beyond, to be seen; line: the edge of the municipality
// (x, y… tiles). The heights as in earthdata.js.
export const NEAR = %s;
export const BEYOND = %s;
export const LINE = [%s];
""" % (near, far, ','.join(str(int(round(v))) for p in L for v in p))); print(os.path.getsize(os.path.join(HERE, '../../src/world/awaydata.js')), 'bytes')
