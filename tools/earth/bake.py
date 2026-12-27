"""Bakes src/world/earthdata.js, the land of the world that every thread has. Run: python tools/earth/bake.py <data folder> <ETOPO reader folder>
Heights: MDT25, Instituto Geografico Nacional (CC BY 4.0), as region.py leaves them, one every STEP m; past 66 km from home and under the sea,
ETOPO 2022, 60 arc seconds (NOAA NCEI, CC0). Coast: where that land meets the sea; past it, Natural Earth 10 m (public domain)."""
import os, sys, math, struct, importlib.util
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from region import *
DATA, ES = sys.argv[1], sys.argv[2]; S = importlib.util.spec_from_file_location('etopo', ES + '/etopo.py'); et = importlib.util.module_from_spec(S); S.loader.exec_module(et)
REACH, STEP, ROUND_ = 107000, 128, 66500; g = Ground(DATA)
# --- the far land: the squares of ETOPO, as a cubic B-spline through every one
q = np.linspace(-1, 1, 81) * REACH; gx, gy = np.meshgrid(q, q); lon, lat = back(gx, gy); c0, c1, r0, r1 = et.column(lon.min()) - 3, et.column(lon.max()) + 3, et.line(lat.max()) - 3, et.line(lat.min()) + 3
A = et.square(c0, r0, c1 - c0 + 1, r1 - r0 + 1).astype(float)
def solve(a): n = len(a); T = np.zeros((n, n)); np.fill_diagonal(T, 4); T[range(n - 1), range(1, n)] = 1; T[range(1, n), range(n - 1)] = 1; T[0, 0] = 5; T[-1, -1] = 5; return np.linalg.solve(T / 6, a)
G = np.round(solve(solve(A).T).T).astype(int); T = [(i, j) for i in range(5) for j in range(5 - i)]; M = np.stack([(gx / 1e5) ** i * (gy / 1e5) ** j for i, j in T], -1).reshape(-1, len(T)); fit = []
for v in ((lon + 180) * 60 - .5 - c0, (90 - lat) * 60 - .5 - r0): k, *_ = np.linalg.lstsq(M, v.ravel(), rcond=None); fit.append(k); print('worst error of the squares, m:', abs(M @ k - v.ravel()).max() * 1853)
# --- the land's heights every STEP m, in the frame of the city's blocks (their corners are multiples of it)
i0, j0 = math.floor((-ROUND_ - CITY[0]) / STEP), math.floor((-ROUND_ - CITY[1]) / STEP); W = 2 * ROUND_ // STEP + 3; xs, ys = np.meshgrid((np.arange(W) + i0) * STEP + CITY[0], (np.arange(W) + j0) * STEP + CITY[1])
B = blur(g.H, 1.6); h = np.zeros((W, W)); ok = np.hypot(xs, ys) < ROUND_; ins = np.zeros_like(ok)
for a in range(0, W, 64): ins[a:a + 64] = g.inside(xs[a:a + 64], ys[a:a + 64]); h[a:a + 64] = g.at(xs[a:a + 64], ys[a:a + 64], B)
ok &= ins; h = np.where(ok, np.maximum(0, np.round(h)), 0).astype(int); ALPH = ''.join(chr(v) for v in range(35, 126) if v != 92)
out = []; z = h.ravel().tolist(); p = 0; i = 0
while i < len(z):   # (90 signs: a step from the one before, -43 to 44; 88: so many zeros, two signs; 89: a height, two signs)
    v = z[i]
    if v == 0:
        n = 1
        while i + n < len(z) and z[i + n] == 0 and n < 8099: n += 1
        if n > 2 or p > 43: out.append(ALPH[88] + ALPH[n // 90] + ALPH[n % 90]); i += n; p = 0; continue
    d = v - p; out.append(ALPH[d + 43] if -43 <= d <= 44 else ALPH[89] + ALPH[v // 90] + ALPH[v % 90]); p = v; i += 1
LAND = ''.join(out); print('land', W, 'x', W, 'highest', h.max(), 'signs', len(LAND), 'not zero', (h > 0).sum())
# --- the coast: the line between land and sea (half of a cell that is both), as one line from north to south
s = blur((~g.sea).astype(np.float32), .8) - .5; segs = {}
def cut(a, b): return a / (a - b)
R_, C_ = np.nonzero(((s[:-1, :-1] > 0).astype(int) + (s[:-1, 1:] > 0) + (s[1:, :-1] > 0) + (s[1:, 1:] > 0)) % 4)
for r, k in zip(R_.tolist(), C_.tolist()):   # (marching squares: the land on the right hand of each stretch)
    a, b, d, e = s[r, k], s[r, k + 1], s[r + 1, k + 1], s[r + 1, k]; pts = {}
    if (a > 0) != (b > 0): pts['n'] = ('h', r, k, k + cut(a, b), r)
    if (b > 0) != (d > 0): pts['e'] = ('v', r, k + 1, k + 1, r + cut(b, d))
    if (e > 0) != (d > 0): pts['s'] = ('h', r + 1, k, k + cut(e, d), r + 1)
    if (a > 0) != (e > 0): pts['w'] = ('v', r, k, k, r + cut(a, e))
    order = [('n', a > 0), ('e', b > 0), ('s', d > 0), ('w', e > 0)]; ks = [q for q, _ in order if q in pts]   # going round: each crossing goes out where the land ends
    st = {'n': a > 0, 'e': b > 0, 's': d > 0, 'w': e > 0}   # (the corner before each side, clockwise)
    outs = [q for q in ks if st[q]]; ins_ = [q for q in ks if not st[q]]
    for o in outs:   # from where the land ends (clockwise) to where it begins again: land on the right
        n = ks[(ks.index(o) + 1) % len(ks)]; segs[pts[o][:3]] = (pts[o], pts[n])
starts = set(segs) - {v[1][:3] for v in segs.values()}; best = None
for t in list(starts):
    L = [segs[t][0][3:]]; k = t
    while k in segs: L.append(segs[k][1][3:]); k = segs[k][1][:3]
    if best is None or len(L) > len(best): best = L
L = np.array(best); print('coast points', len(L), 'of', len(segs)); x, y = to(*lonlat(E0 + (L[:, 0] + .5) * CELL, N0 - (L[:, 1] + .5) * CELL)); P = np.stack([x, y], -1); la = back(P[:, 0], P[:, 1])[1]
if la[0] < la[-1]: P = P[::-1]; print('turned round')
def thin(P, tol):
    keep = np.zeros(len(P), bool); keep[[0, -1]] = True; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        v = P[b] - P[a]; l = np.hypot(*v); w = P[a + 1:b] - P[a]; d = abs(v[0] * w[:, 1] - v[1] * w[:, 0]) / l if l > 1 else np.hypot(w[:, 0], w[:, 1]); k = int(d.argmax())
        if d[k] > tol: k += a + 1; keep[k] = True; st += [(a, k), (k, b)]
    return P[keep]
P = thin(P, 5.0); f = open(ES + '/../../tierra-datos/ne-fisico/abierto/ne_10m_coastline.shp', 'rb').read(); p = 100; found = []
while p < len(f):
    n = struct.unpack('>i', f[p + 4:p + 8])[0] * 2; r = f[p + 8:p + 8 + n]; p += 8 + n
    if struct.unpack('<i', r[:4])[0] != 3: continue
    b = struct.unpack('<4d', r[4:36])
    if b[0] > 1.6 or b[2] < -1.3 or b[1] > 41.4 or b[3] < 38.9: continue
    k, m = struct.unpack('<2i', r[36:44]); parts = struct.unpack('<%di' % k, r[44:44 + 4 * k]) + (m,); w = np.frombuffer(r[44 + 4 * k:44 + 4 * k + 16 * m], '<f8').reshape(-1, 2)
    for i in range(k):
        a = w[parts[i]:parts[i + 1]]; near = (abs(a[:, 0] - .18) < 1.7) & (abs(a[:, 1] - 40.13) < 1.3); j = np.flatnonzero(near)
        if len(j): x, y = to(a[:, 0], a[:, 1]); found.append((a[max(0, j[0] - 1):j[-1] + 2], np.stack([x, y], -1)[max(0, j[0] - 1):j[-1] + 2]))
found = [a for a in found if np.hypot(a[1][:, 0], a[1][:, 1]).min() < 60000 and len(a[0]) > 20]; found.sort(key=lambda a: -len(a[0])); a, N = found[0]
if a[0, 1] < a[-1, 1]: a, N = a[::-1], N[::-1]
top, low = back(P[:1, 0], P[:1, 1])[1][0], back(P[-1:, 0], P[-1:, 1])[1][0]; P = np.concatenate([N[a[:, 1] > top + .03], P, N[a[:, 1] < low - .03]]); P = np.round(P * 2).astype(int); P = P[np.concatenate(([True], (np.diff(P, axis=0) != 0).any(1)))]
D = np.diff(P, axis=0, prepend=[[0, 0]]); print('coast', len(P), 'km', np.hypot(*np.diff(P / 2, axis=0).T).sum() / 1000, 'ends', back(P[0, 0] / 2, P[0, 1] / 2), back(P[-1, 0] / 2, P[-1, 1] / 2)); np.save(DATA + '/pueblos/costa.npy', P / 2)
js = lambda v: ','.join('%g' % q for q in v); e = lambda k: ', '.join('%.12g' % q for q in k)
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/world/earthdata.js'), 'w').write(f'''// The land of the world (earth.js), as every thread has it. Baked by tools/earth/bake.py: do not edit by hand.
// Heights up to 66 km from home: MDT25, CC BY 4.0 scne.es (Instituto Geografico Nacional), worked out again every {STEP} m. Past it, and the
// sea bed: ETOPO 2022 v1, 60 arc seconds, ice surface (NOAA NCEI 2022, https://doi.org/10.25921/fd45-gt74), CC0 1.0.
// Coast line: worked out from the same MDT25; past it, Natural Earth 10 m, ne_10m_coastline (naturalearthdata.com), public domain.
// GRID: the squares of 1 arc minute (1.4 x 1.85 km) up to {REACH // 1000} km from home: w x h, the first one at the north-west. c: metres, the
// coefficients of the cubic B-spline through the height of every square. col, row: in which square a tile (x, y) of sheets.js is, with
// decimals (a polynomial of x / 1e5 and y / 1e5: the terms {', '.join('x^%d y^%d' % q for q in T)})
export const GRID = {{ w: {G.shape[1]}, h: {G.shape[0]}, col: [{e(fit[0])}], row: [{e(fit[1])}], c: [
{(","+chr(10)).join(js(r) for r in G)}] }};
// The real heights, metres: n x n of them, one every step m, the first at the tile (x, y), row by row; how they are written: earth.js openLand
export const LAND = {{ x: {i0 * STEP + CITY[0]}, y: {j0 * STEP + CITY[1]}, n: {W}, step: {STEP}, z: '{LAND.replace("'", chr(92) + "'")}' }};
// The coast from north to south (the land on the right hand), half metres, each point from the one before: x, y, x, y...
export const COAST = [{js(D.ravel())}];
''')
print('bytes', os.path.getsize(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/world/earthdata.js')))
