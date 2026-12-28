"""The real towns, block by block (docs/planes/PLAN-localidades.md): from prep.py's houses, links.py's streets and the ground of the MDT25 to
assets/towns/<i>_<j>.bin, one for each square of 2,048 m with something in it, that the game asks for on coming near (src/world/towns.js says
how it is read). Only shapes worked out for the game: no references and no addresses of the source files go out.
Run: python tools/towns/bake.py <data folder> [workers] [i_j i_j ...]"""
import os, sys, glob, pickle, time, math, collections, struct, re, html, random, json
import numpy as np
from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'earth')); from region import Ground, CITY, AWAY   # (LAND=away: the other land, region.py)
D = sys.argv[1] + '/pueblos'; ROOT = os.path.join(HERE, '..', '..'); OUT = D + '/horno'   # (pack.py makes the game's files of them)
B, MG = 2048, 48; N = B + 2 * MG; CELL = 64; NC = B // CELL
FOOT, STREET, ROAD, TRACK = 0, 1, 2, 3
SPOT = json.load(open(HERE + '/home.json')) if os.path.exists(HERE + '/home.json') else []   # (what the village's own buildings stand on: tiles)
SQUARE = [(1, -16, 31, 1)]
# --- the game's coarse land (earth.js landHeight), to say how far the ground of a town is from it
def coarse():
    if AWAY: m = re.search(r"NEAR = \{ x: (-?\d+), y: (-?\d+), w: (\d+), h: (\d+), step: (\d+), z: '(.*)' \};", open(ROOT + '/src/world/awaydata.js').read()); x, y, n, nh, st = map(int, m.groups()[:5]); m = [0] * 5 + [m[6]]
    else: m = re.search(r"LAND = \{ x: (-?\d+), y: (-?\d+), n: (\d+), step: (\d+), z: '(.*)' \};", open(ROOT + '/src/world/earthdata.js').read()); x, y, n, st = map(int, m.groups()[:4]); nh = n
    z = [c - 36 if c > 92 else c - 35 for c in m[5].replace("\\'", "'").encode()]; H = np.zeros(nh * n); k = o = p = 0
    while k < len(z):
        v = z[k]; k += 1
        if v < 88: p += v - 43; H[o] = p; o += 1
        else:
            q = z[k] * 90 + z[k + 1]; k += 2
            if v == 88: o += q; p = 0
            else: H[o] = p = q; o += 1
    return H.reshape(nh, n), x, y, st
def land_height(x, y):   # (tiles)
    H, X, Y, st = LANDH; a, b = (x - X) / st, (y - Y) / st; i, j = np.floor(a).astype(int), np.floor(b).astype(int); nh, n = H.shape; out = (i < 1) | (j < 1) | (i > n - 3) | (j > nh - 3); a, b, i, j = np.where(out, 1, a), np.where(out, 1, b), np.where(out, 1, i), np.where(out, 1, j); c = lambda t: ((2 * t * t - t - t ** 3) / 2, (3 * t ** 3 - 5 * t * t + 2) / 2, (4 * t * t + t - 3 * t ** 3) / 2, (t ** 3 - t * t) / 2); u, v = c(a - i), c(b - j)
    return np.where(out, 0, np.maximum(0, sum(v[r] * u[k] * H[j + r - 1, i + k - 1] for r in range(4) for k in range(4))))   # (off the table: 0, as in the game)
# --- where it is a town: squares of 64 m with ten houses or more in the nine round them
def urban():
    C = collections.Counter()
    for f in glob.glob(D + '/bloques/*.pk'):
        for i, yr, use, ps in pickle.load(open(f, 'rb'))[1]: c = ps[0][1][0][0] / 10; C[int(c[0] // CELL), int(c[1] // CELL)] += 1
    U = {k for k in C if sum(C.get((k[0] + i, k[1] + j), 0) for i in (-1, 0, 1) for j in (-1, 0, 1)) >= 10}
    return U
def houses(b, cache=collections.OrderedDict()):
    if b in cache: cache.move_to_end(b); return cache[b]
    o, a = [], []
    for f in sorted(glob.glob(D + f'/bloques/{b[0]}_{b[1]}.*.pk')):
        m, H, A = pickle.load(open(f, 'rb')); a += A
        for i, yr, use, ps in H: o.append(((m, i), yr, use, ps, ps[0][1][0][0] / 10))
    cache[b] = (o, a)
    while len(cache) > 14: cache.popitem(last=False)
    return cache[b]
def spans(rings, k, W):   # rows of a polygon with holes (metres from the raster's corner) on a grid of k cells a metre: (row, from, to)
    E = [];
    for r in rings:
        a = r[-1]
        for b in r:
            if a[1] != b[1]: E.append((a[0], a[1], b[0], b[1]) if a[1] < b[1] else (b[0], b[1], a[0], a[1]))
            a = b
    if not E: return
    lo = min(e[1] for e in E); hi = max(e[3] for e in E)
    for j in range(max(0, math.ceil(lo * k - .5)), min(W - 1, math.floor(hi * k - .5)) + 1):
        y = (j + .5) / k; X = sorted(e[0] + (y - e[1]) * (e[2] - e[0]) / (e[3] - e[1]) for e in E if e[1] <= y < e[3])
        for x0, x1 in zip(X[::2], X[1::2]):
            a, b = max(0, math.ceil(x0 * k - .5)), min(W, math.floor(x1 * k - .5) + 1)
            if b > a: yield j, a, b
def flood(O, seeds):   # the open air: what a street reaches without going through a house
    n = O.shape[0]; z = O == 0; runs = [np.flatnonzero(np.diff(np.concatenate(([0], z[r].view(np.int8), [0])))).reshape(-1, 2) for r in range(n)]; done = [np.zeros(len(r), bool) for r in runs]; free = np.zeros(O.shape, bool); st = []
    for x, y in seeds:
        r = runs[y]; k = int(np.searchsorted(r[:, 0], x, 'right')) - 1
        if k >= 0 and x < r[k, 1] and not done[y][k]: st.append((y, k))
    while st:
        y, k = st.pop()
        if done[y][k]: continue
        done[y][k] = True; a, b = runs[y][k]; free[y, a:b] = True
        for o in (y - 1, y + 1):
            if 0 <= o < n:
                r = runs[o]; i = int(np.searchsorted(r[:, 1], a, 'right'))
                while i < len(r) and r[i, 0] < b:
                    if not done[o][i]: st.append((o, i))
                    i += 1
    return free
def grow(m, r):   # (a square of r cells round each)
    for ax in (0, 1):
        c = np.cumsum(np.concatenate([np.zeros_like(np.take(m, [0], ax), int), m.astype(int)], ax), ax); n = m.shape[ax]; i = np.arange(n); m = np.take(c, np.minimum(n, i + r + 1), ax) - np.take(c, np.maximum(0, i - r), ax) > 0
    return m
def box(m, r):
    m = m.astype(float)
    for ax in (0, 1): c = np.cumsum(np.concatenate([np.zeros_like(np.take(m, [0], ax)), m], ax), ax); n = m.shape[ax]; i = np.arange(n); a, b = np.maximum(0, i - r), np.minimum(n, i + r + 1); m = (np.take(c, b, ax) - np.take(c, a, ax)) / ((b - a)[:, None] if ax == 0 else (b - a)[None])
    return m
T = {'CL': 'Calle', 'AV': 'Avenida', 'PZ': 'Plaza', 'PS': 'Paseo', 'RD': 'Ronda', 'CR': 'Carretera', 'CM': 'Camino', 'CJ': 'Callejón', 'PJ': 'Pasaje', 'TR': 'Travesía', 'GR': 'Grupo', 'UR': '', 'PQ': 'Parque', 'GL': 'Glorieta', 'CS': '', 'LG': '', 'PG': 'Polígono', 'PD': '', 'ED': '', 'AC': '', 'BO': 'Barrio', 'CH': '', 'SN': 'Senda', 'CÑ': 'Cañada'}
SMALL = {'de', 'del', 'la', 'las', 'los', 'el', 'y', 'i', 'en', 'les', 'els', 'dels', 'd', 'l', 'a', 'al'}
FIX = {k.lower(): v for k, v in (l.split('=') for l in 'Colon=Colón|San Felix=San Félix|Tetuan=Tetuán|Perez Galdos=Pérez Galdós|Doctor Clara=Doctor Clarà|Ramon=Ramón|Garcia=García|Martires=Mártires|Almazora=Almassora|Alcora=L’Alcora|Lidon=Lidón|Maria=María|Jose=José|Jesus=Jesús|Perez=Pérez|Martinez=Martínez|Gomez=Gómez|Lopez=López|Fernandez=Fernández|Sanchez=Sánchez|Gimenez=Giménez|Rodriguez=Rodríguez|Constitucion=Constitución|Union=Unión|Estacion=Estación|Jardin=Jardín|Angel=Ángel|Agustin=Agustín|Joaquin=Joaquín|Martin=Martín|Ramon y Cajal=Ramón y Cajal|Musico=Músico|Medico=Médico|Pescadors=Pescadors|Mediterrani=Mediterrani'.split('|'))}
def nice(s, memo={}):
    if s in memo: return memo[s]
    o = ''; q = html.unescape(s or '').strip().replace("'", '’'); p = q.split(' ', 1)
    if len(p) == 2 and p[0] in T and 'NUM' not in q and not re.fullmatch(r'[\d\s]+', p[1]) and not re.search(r'PROYECTO|SECTOR|DISEMI|POLIG|PARC\b|\bUE\b|\bPAI\b', q):
        n = re.sub(r'\([^)]*\)?', '', p[1]); art = re.match(r'^(.*\S)[, ]+(LES|LA|LAS|LOS|EL|ELS|L’)$', n); n = art[2] + ' ' + art[1] if art else n
        if ',' in n: a, b = [x.strip() for x in n.split(',', 1)]; n = b + ' ' + a
        w = [x.lower() if x.lower() in SMALL and i else x.capitalize() for i, x in enumerate(n.split())]; n = ' '.join(w); n = FIX.get(n.lower()) or ' '.join(FIX.get(x.lower(), x) for x in w); o = (T[p[0]] + ' ' + n.replace('L’ ', 'L’')).strip()
    memo[s] = o; return o
def init():
    global LANDH, GR, URB, LK, NEAR
    LANDH = coarse(); GR = Ground(sys.argv[1]); URB = pickle.load(open(D + '/urban.pk', 'rb'))
    f = D + '/links.pickle'; LK = pickle.load(open(f, 'rb')) if os.path.exists(f) else []; mf = D + '/main.npy'; MAIN = np.load(mf) if os.path.exists(mf) else np.zeros(len(LK), bool)
    NEAR = collections.defaultdict(list); LK = [(l, bool(m)) for l, m in zip(LK, MAIN)]
    for k, (l, m) in enumerate(LK):
        a, b = l.min(0) - 60, l.max(0) + 60
        for i in range(int(a[0] // B), int(b[0] // B) + 1):
            for j in range(int(a[1] // B), int(b[1] // B) + 1): NEAR[i, j].append(k)
def bake(b):
    t0 = time.time(); bi, bj = b; ox, oy = bi * B - MG, bj * B - MG; mine, addr = houses(b); near = list(mine)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            if (i or j): near += [h for h in houses((bi + i, bj + j))[0] if -90 < h[4][0] - ox < N + 90 and -90 < h[4][1] - oy < N + 90]
    skip = lambda h: any(r[0] < h[4][0] + CITY[0] < r[2] and r[1] < h[4][1] + CITY[1] < r[3] for r in SPOT)
    if SPOT: mine = [h for h in mine if not skip(h)]; near = [h for h in near if not skip(h)]
    links = [LK[k] for k in NEAR.get(b, ())]
    if not mine and not links: return b, 0
    cells = [(bi * NC + i, bj * NC + j) for i in range(-3, NC + 3) for j in range(-3, NC + 3)]; U = np.zeros((NC + 6, NC + 6), bool)
    for i, j in cells: U[j - bj * NC + 3, i - bi * NC + 3] = (i, j) in URB
    town = U.any(); rnd = random.Random(bi * 1009 + bj)
    F = np.zeros((2 * N, 2 * N), np.uint8); O = np.zeros((N, N), np.int32); off = np.array([ox, oy])
    for n, (hid, yr, use, ps, c) in enumerate(near):
        for up, rings in sorted(ps, key=lambda p: p[0]):
            r = [(q / 10 - off).tolist() for q in rings]
            for y, a, e in spans(r, 2, 2 * N): v = F[y, a:e]; np.maximum(v, up, out=v)
            for y, a, e in spans(r, 1, N): O[y, a:e] = n + 1
    def floors(x, y): i, j = ((x - ox) * 2).astype(int), ((y - oy) * 2).astype(int); k = (i >= 0) & (j >= 0) & (i < 2 * N) & (j < 2 * N); return np.where(k, F[np.clip(j, 0, 2 * N - 1), np.clip(i, 0, 2 * N - 1)], 0)
    seeds = []
    for l, m in links:
        d = np.hypot(*(l[1:] - l[:-1]).T)
        for p, q, e in zip(l, l[1:], d): k = np.linspace(0, 1, max(2, int(e // 3) + 1))[:, None]; s = p + (q - p) * k - off; s = s[((s >= 0) & (s < N)).all(1)].astype(int); seeds.append(s)
    free = flood(O, np.concatenate(seeds).tolist()) if seeds and town else O == 0
    if not free.any(): free = O == 0
    def opened(x, y): i, j = (x - ox).astype(int), (y - oy).astype(int); k = (i >= 0) & (j >= 0) & (i < N) & (j < N); return np.where(k, free[np.clip(j, 0, N - 1), np.clip(i, 0, N - 1)], True)
    def owner(x, y): i, j = (x - ox).astype(int), (y - oy).astype(int); return O[np.clip(j, 0, N - 1), np.clip(i, 0, N - 1)]
    # --- the streets
    grid = collections.defaultdict(list)
    for x, y, nm in addr + [a for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j for a in houses((bi + i, bj + j))[1] if -60 < a[0] - ox < N + 60 and -60 < a[1] - oy < N + 60]: grid[int(x // 30), int(y // 30)].append((x, y, nm))
    ends = collections.Counter(tuple(np.round(p).astype(int)) for l, m in links for p in (l[0], l[-1])); S = []
    med = lambda v: float(np.sort(v)[len(v) // 2]); zz = np.arange(.5, 26, .5)
    for l, m in links:
        d = np.hypot(*(l[1:] - l[:-1]).T); mid = l[len(l) // 2] / CELL; e0, e1 = (min(8, ends[tuple(np.round(p).astype(int))]) for p in (l[0], l[-1])); nm = ''
        i, j = int(mid[0] // 1) - bi * NC + 3, int(mid[1] // 1) - bj * NC + 3; inside = town and U[max(0, min(NC + 5, j)), max(0, min(NC + 5, i))]; ra = rb = 25.5
        if town and (inside or m):
            px, py, ux, uy = [], [], [], []
            for p, q, e in zip(l, l[1:], d): k = max(1, int(e // 4)); f = (np.arange(k) + .5) / k; px.append(p[0] + (q[0] - p[0]) * f); py.append(p[1] + (q[1] - p[1]) * f); ux.append(np.full(k, (q[0] - p[0]) / max(e, .01))); uy.append(np.full(k, (q[1] - p[1]) / max(e, .01)))
            px, py, ux, uy = map(np.concatenate, (px, py, ux, uy)); r = []
            for s in (1, -1): h = floors(px[:, None] - uy[:, None] * zz * s, py[:, None] + ux[:, None] * zz * s) > 0; r.append(med(np.where(h.any(1), zz[h.argmax(1)], 26)))
            ra, rb = r; v = collections.Counter()
            for x, y in zip(px[::3].tolist(), py[::3].tolist()):
                for a in (-1, 0, 1):
                    for c in (-1, 0, 1):
                        for u, w, t in grid.get((int(x // 30) + a, int(y // 30) + c), ()):
                            e = math.hypot(u - x, w - y)
                            if e < 26: v[t] += 1 / (4 + e)
            nm = nice(v.most_common(1)[0][0]) if v else ''
        W = ra + rb; core = np.hypot(*l[len(l) // 2]) < 330
        if m and min(ra, rb) >= 6: kind, c = ROAD, 3.2
        elif not inside: kind, c = TRACK, 1.5
        elif min(ra, rb) >= 25: kind, c = STREET, 2.6
        elif W < 6.6 or (core and W < 11.5): kind, c = FOOT, 0
        elif W < 9.5: kind, c = STREET, 1.7
        elif W < 13: kind, c = STREET, 2.6
        elif W < 19: kind, c = STREET, 3.3
        else: kind, c = STREET, 3.6
        if kind == STREET: c = min(c, max(1.4, min(ra, rb) - 1.1))
        S.append((l, kind, round(c, 1), nm, e0, e1, min(W, 40)))
    # --- the land, every 4 m (8 more on each side while it is made): 0 as it was, 1 paved, 2 a garden, 3 a house over it
    M = B // 4; p4 = MG // 4; Q = M + 2 * p4; o4 = O.reshape(Q, 4, Q, 4); has = (o4 > 0).any((1, 3)); built = (o4 > 0).mean((1, 3)) >= .5; land = np.zeros((Q, Q), np.uint8); near4 = np.zeros((Q, Q), bool)
    if town:
        u4 = np.repeat(np.repeat(U, 16, 0), 16, 1)[48 - p4:48 - p4 + Q, 48 - p4:48 - p4 + Q]; dense = box(has, 12) > .3; land[grow(has, 9) & u4] = 2; land[grow(has, 3) & u4 & dense] = 1
        if bi in (-1, 0) and bj in (-1, 0): yy, xx = np.mgrid[0:Q, 0:Q] * 4 + 2; land[np.hypot(xx + ox, yy + oy) < 330] = 1
    for l, kind, c, *_ in S:
        if kind in (ROAD, TRACK): continue
        for p, q in zip(l, l[1:]):
            k = max(1, int(np.hypot(*(q - p)) // 3)); r = int((c + 3) // 4) + 1; s = (p + (q - p) * (np.arange(k + 1) / k)[:, None] - off); ii, jj = np.meshgrid(np.arange(-r, r + 1), np.arange(-r, r + 1))
            u, v = (s[:, 0, None] // 4).astype(int) + ii.ravel(), (s[:, 1, None] // 4).astype(int) + jj.ravel(); w = (u >= 0) & (v >= 0) & (u < Q) & (v < Q) & (np.hypot(u * 4 + 2 - s[:, 0, None], v * 4 + 2 - s[:, 1, None]) < c + 4); land[v[w], u[w]] = 1
    for _ in range(2 if town else 0):   # (specks alone, as what is round them)
        c = land[1:-1, 1:-1]; w, e, n, s = land[1:-1, :-2], land[1:-1, 2:], land[:-2, 1:-1], land[2:, 1:-1]; lone = (c != w) & (c != e) & (c != n) & (c != s); land[1:-1, 1:-1] = np.where(lone, np.maximum(np.minimum(w, e), np.minimum(n, s)), c)
    if (bi, bj) in PARKB:
        yy, xx = np.mgrid[0:Q, 0:Q] * 4 + 2; land[inpoly(xx + ox, yy + oy, PARK) & (land != 3) & ~grow(has, 1)] = 2
    if (land == 2).any() and sea_near(bi, bj):   # (no gardens on the beach: sand)
        yy, xx = np.mgrid[0:Q, 0:Q] * 4 + 2; land[(land == 2) & (GR.at(xx + ox + CITY[0], yy + oy + CITY[1]) < 2.2)] = 0
    for x0, y0, x1, y1 in SQUARE:   # (the village's square)
        yy, xx = np.mgrid[0:Q, 0:Q] * 4 + 2; gx, gy = xx + ox + CITY[0], yy + oy + CITY[1]; land[(gx > x0) & (gx < x1) & (gy > y0) & (gy < y1)] = 1
    land[built] = 3; land = land[p4:p4 + M, p4:p4 + M]
    # --- the lamps and the trees of its streets
    lamps, trees = [], []; TB = collections.defaultdict(list); SB = collections.defaultdict(list)
    for k, s in enumerate(S):
        if s[1] == TRACK: continue
        for p, q in zip(s[0].tolist(), s[0][1:].tolist()):
            n = max(1, int(math.dist(p, q) // 8))
            for c in {(int((p[0] + (q[0] - p[0]) * i / n) // 32), int((p[1] + (q[1] - p[1]) * i / n) // 32)) for i in range(n + 1)}: SB[c].append((k, p, q))
    def seg(x, y, a, b): vx, vy = b[0] - a[0], b[1] - a[1]; t = max(0, min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy or 1))); return math.hypot(x - a[0] - vx * t, y - a[1] - vy * t)
    def kerb(x, y, no=None): return min([seg(x, y, p, q) - (S[k][2] if S[k][1] else 1.4) for i in (-1, 0, 1) for j in (-1, 0, 1) for k, p, q in SB.get((int(x // 32) + i, int(y // 32) + j), ()) if k != no] or [99])
    def far(L, x, y, r): return all(math.hypot(x - u, y - v) >= r for i in (-1, 0, 1) for j in (-1, 0, 1) for l, u, v in TB.get((int(x // 32) + i, int(y // 32) + j), ()) if l is L)
    def put(L, x, y, *r):
        if any(r[0] - 6 < x + CITY[0] < r[2] + 6 and r[1] - 2 < y + CITY[1] < r[3] + 4 for r in SPOT): return   # (the village has its own)
        if 0 <= x - bi * B < B and 0 <= y - bj * B < B: L.append((x, y) + r)
        TB[int(x // 32), int(y // 32)].append((L, x, y))
    def fl(x, y): i, j = int((x - ox) * 2), int((y - oy) * 2); return int(F[j, i]) if 0 <= i < 2 * N and 0 <= j < 2 * N else 0
    def clear(x, y, r): return all(fl(x + a * r, y + e * r) == 0 for a, e in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)))
    coast = town and not GR.sea[max(0, 0):0, :0].size and bool(sea_near(bi, bj))
    for k, (l, kind, c, nm, e0, e1, W) in enumerate(S):
        if kind in (ROAD, TRACK): continue
        l = l.tolist(); ds = [math.dist(p, q) for p, q in zip(l, l[1:])]; tot = sum(ds); palm = W > 30 or (coast and W > 22) or bool(re.search('Mar$|Rey Don|Puerta del Sol|Borrull|Marítim', nm or ''))
        for step, L in ((23, lamps), (8.5, trees)):
            if L is trees and W < 15: continue
            z = step * .45 + 4; side = 1; pos = 0; i = 0
            while z < tot - 5:
                while i < len(ds) and pos + ds[i] < z: pos += ds[i]; i += 1
                if i >= len(ds): break
                p, q, e = l[i], l[i + 1], ds[i]; f = (z - pos) / e; ux, uy = (q[0] - p[0]) / e, (q[1] - p[1]) / e; x, y = p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f
                if not (-20 < x - bi * B < B + 20 and -20 < y - bj * B < B + 20): z += step; side = -side; continue
                for sd in ((side,) if L is lamps else (1, -1)):
                    nx, ny = -uy * sd, ux * sd
                    if L is lamps and (kind == 0 or W < 9.5):
                        r = .5
                        while r < 9 and not fl(x + nx * r, y + ny * r): r += .25
                        if r < 9 and far(lamps, x + nx * r, y + ny * r, 12): put(lamps, x + nx * (r - .2), y + ny * (r - .2), math.atan2(-nx, -ny), 1)
                        continue
                    o = c + (.45 if L is lamps else .95); u, v = x + nx * o, y + ny * o
                    if clear(u, v, 1. if L is lamps else 2.3) and kerb(u, v, k) > .4 and far(lamps, u, v, 2.6 if L is trees else 12) and far(trees, u, v, 6.2 if L is trees else 2.6): put(L, u, v, *((math.atan2(-nx, -ny), 0) if L is lamps else (2 if palm and (int(z) // 9) % 2 else 0,)))
                side = -side; z += step
    if (bi, bj) in PARKB:
        x0, y0 = np.min(PARK, 0); x1, y1 = np.max(PARK, 0)
        for i in range(int(x0), int(x1), 7):
            for j in range(int(y0), int(y1), 7):
                x, y = i + rnd.uniform(-2, 2), j + rnd.uniform(-2, 2)
                if inpoly(np.array(x), np.array(y), PARK) and clear(x, y, 3) and kerb(x, y) > 3 and rnd.random() < .72 and far(trees, x, y, 5): put(trees, x, y, rnd.choice((0, 0, 1, 1, 2)))
    # --- the walls: only what is seen of them. A run of an edge: from which floor it shows, and what onto (0 street, 1 court, 2 over a neighbour, 3 over its own terrace)
    ref = {h[0]: n + 1 for n, h in enumerate(near)}; E = []; where = []
    for hi, h in enumerate(mine):
        for pi, (up, rings) in enumerate(h[3]):
            for r in rings: a = r / 10; b2 = np.roll(a, -1, 0); E.append(np.concatenate([a, b2, np.full((len(a), 1), up), np.full((len(a), 1), ref[h[0]])], 1)); where += [(hi, pi)] * len(a)
    walls = collections.defaultdict(list); runs = 0
    if E:
        E = np.concatenate(E); d = np.hypot(E[:, 2] - E[:, 0], E[:, 3] - E[:, 1]); k = np.flatnonzero(d >= .3); n = np.maximum(1, np.round(d[k] / 1.2)).astype(int); e = np.repeat(k, n); i = np.arange(len(e)) - np.repeat(np.cumsum(n) - n, n); nn = np.repeat(n, n); f = (i + .5) / nn
        ux, uy = (E[e, 2] - E[e, 0]) / d[e], (E[e, 3] - E[e, 1]) / d[e]; x, y = E[e, 0] + (E[e, 2] - E[e, 0]) * f, E[e, 1] + (E[e, 3] - E[e, 1]) * f; at = lambda r: (x + uy * r, y - ux * r)
        h = np.minimum(floors(*at(.8)), floors(*at(1.3))).astype(int); up = E[e, 4].astype(int); op = opened(*at(1.2)) | opened(*at(2.2)); code = np.where(h >= up, -1, np.where(h == 0, np.where(op, 0, 1), h * 4 + np.where(owner(*at(1.2)) == E[e, 5], 3, 2)))
        s = np.flatnonzero(np.concatenate(([True], (e[1:] != e[:-1]) | (code[1:] != code[:-1])))); z = np.concatenate((s[1:], [len(e)])) - 1; q = code[s] >= 0; s, z = s[q], z[q]; ee = e[s]; f0, f1 = i[s] / nn[s], (i[z] + 1) / nn[s]; A = E[ee, :2]; V = E[ee, 2:4] - A
        P0, P1 = np.round((A + V * f0[:, None]) * 10).astype(int).tolist(), np.round((A + V * f1[:, None]) * 10).astype(int).tolist(); runs = len(s)
        for g, c, a, b2 in zip(ee.tolist(), code[s].tolist(), P0, P1): walls[where[g]].append((c, a, b2))
    # --- written down
    buf = bytearray()
    def uv(v):
        while v > 127: buf.append(v & 127 | 128); v >>= 7
        buf.append(v)
    def vi(v): uv(v * 2 if v >= 0 else -v * 2 - 1)
    # (its ground: how much of it is the town's own, in eighths, at the corners of a grid of 16 m, and how far it is there from the coarse land, tenths of a metre)
    K = B // 16 + 1
    if town:
        w = np.zeros(U.shape); w[grow(U, 2)] = .5; w[grow(U, 1)] = 1; c = np.arange(K) * 16 / CELL + 3 - .5; i = np.floor(c).astype(int); f = c - i; wy = w[i] * (1 - f)[:, None] + w[i + 1] * f[:, None]; w = wy[:, i] * (1 - f) + wy[:, i + 1] * f; w = np.round(w * 8).astype(int); xx, yy = np.meshgrid(np.arange(K) * 16. + bi * B + CITY[0], np.arange(K) * 16. + bj * B + CITY[1])
        res = np.round((GR.at(xx, yy) - land_height(xx, yy)) * 10).astype(int).ravel(); w = w.ravel(); buf.append(1); s = np.flatnonzero(np.concatenate(([True], w[1:] != w[:-1]))); n = np.diff(np.concatenate((s, [len(w)])))
        for a, c in zip(s.tolist(), n.tolist()): uv(int(w[a]) + 9 * c)
        p = 0
        for v in res[w > 0].tolist(): vi(v - p); p = v
    else: buf.append(0)
    z = land.ravel(); s = np.flatnonzero(np.concatenate(([True], z[1:] != z[:-1]))); n = np.diff(np.concatenate((s, [len(z)]))); uv(len(s))
    for a, c in zip(s.tolist(), n.tolist()): uv(int(z[a]) + 4 * c)
    names = collections.OrderedDict({'': 0}); lines = []
    def clip(l):   # (what of a line is in the block, and whether its ends are cut)
        out = []; cur = []; lo, hi = np.array([bi * B, bj * B], float), np.array([bi * B + B, bj * B + B], float)
        for p, q in zip(l, l[1:]):
            v = q - p; t0, t1 = 0., 1.
            for x in (0, 1):
                if abs(v[x]) < 1e-9:
                    if not lo[x] <= p[x] < hi[x]: t0, t1 = 1., 0.
                else: a, c = sorted(((lo[x] - p[x]) / v[x], (hi[x] - p[x]) / v[x])); t0, t1 = max(t0, a), min(t1, c)
            if t1 - t0 < 1e-6:
                if cur: out.append(cur); cur = []
                continue
            if not cur: cur = [p + v * t0]
            cur.append(p + v * t1)
            if t1 < 1: out.append(cur); cur = []
        if cur: out.append(cur)
        return out
    for l, kind, c, nm, e0, e1, W in S:
        l = l.astype(float)
        for p in clip(l): lines.append((kind, round(c * 10), names.setdefault(nm, len(names)), e0 if np.allclose(p[0], l[0]) else 2, e1 if np.allclose(p[-1], l[-1]) else 2, min(89, round(W * 2)), (np.round((np.array(p) - (bi * B, bj * B)) * 10)).astype(int).tolist()))
    uv(len(names))
    for nm in names: q = nm.encode(); uv(len(q)); buf.extend(q)
    uv(len(lines))
    for kind, c, nm, e0, e1, W, p in lines:
        uv(kind); uv(c); uv(nm); uv(e0 * 9 + e1); uv(W); uv(len(p)); x = y = 0
        for a, c in p: vi(a - x); vi(c - y); x, y = a, c
    light = len(buf)
    uv(len(lamps)); x = y = 0
    for a, c, yaw, k in lamps: u, v = round((a - bi * B) * 10), round((c - bj * B) * 10); vi(u - x); vi(v - y); buf.append(round(yaw / math.tau * 256) % 256); buf.append(k); x, y = u, v
    uv(len(trees)); x = y = 0
    for a, c, k in trees: u, v = round((a - bi * B) * 10), round((c - bj * B) * 10); vi(u - x); vi(v - y); buf.append(k); x, y = u, v
    idx = collections.defaultdict(list)
    for n, h in enumerate(mine): c = np.mean([p[1][0][0] for p in h[3]], 0) / 10; idx[min(NC - 1, int((c[1] - bj * B) // CELL)) * NC + min(NC - 1, int((c[0] - bi * B) // CELL))].append(n)
    uv(len(idx))
    for cell in sorted(idx):
        uv(cell); uv(len(idx[cell])); 
        for n in idx[cell]:
            hid, yr, use, ps, _ = mine[n]; uv(max(0, (yr - 1700) // 5)); uv(use); uv(len(ps)); px, py = (bi * B + (cell % NC) * CELL) * 10, (bj * B + (cell // NC) * CELL) * 10
            for pi, (up, rings) in enumerate(ps):
                uv(up); uv(len(rings))
                for r in rings:
                    uv(len(r))
                    for x, y in r.tolist(): vi(x - px); vi(y - py); px, py = x, y
                w = walls.get((n, pi), ()); uv(len(w))
                for c, a, e in w:
                    uv(c)
                    for x, y in (a, e): vi(x - px); vi(y - py); px, py = x, y
    open(f'{OUT}/{bi}_{bj}.bin', 'wb').write(b'TWN1' + struct.pack('<I', light) + bytes(buf)); return b, len(buf) + 8, light, len(mine), runs, len(lines), len(lamps), len(trees), round(time.time() - t0, 1)
def turn(x, y): return x * .4879 - y * .8729, x * .8729 + y * .4879   # (what was measured with the north up)
PARK = [turn(*p) for p in [(-690, -320), (-430, -195), (-470, -70), (-590, 40), (-850, -90)]]
PARKB = {(int(x // B), int(y // B)) for x, y in PARK}
def inpoly(x, y, P):
    r = np.zeros(np.shape(x), bool)
    for a, b in zip(P, P[1:] + P[:1]):
        if a[1] != b[1]: r ^= ((a[1] > y) != (b[1] > y)) & (x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
    return r
def sea_near(bi, bj): x, y = np.meshgrid(np.linspace(0, B, 9) + bi * B + CITY[0], np.linspace(0, B, 9) + bj * B + CITY[1]); return (GR.at(x, y) < .2).any()
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); t = time.time(); W = int(sys.argv[2]) if len(sys.argv) > 2 else 2; pickle.dump(urban(), open(D + '/urban.pk', 'wb')); print('urban', round(time.time() - t, 1), flush=True); init()
    L = [tuple(map(int, a.split('_'))) for a in sys.argv[3:]] or sorted({tuple(map(int, os.path.basename(f).split('.')[0].split('_'))) for f in glob.glob(D + '/bloques/*.pk')} | set(NEAR))
    if os.environ.get('SINCE'):   # (going on with a run cut short: not those made after that file)
        s0 = os.path.getmtime(os.environ['SINCE']); L = [b for b in L if not (os.path.exists(f := f'{OUT}/{b[0]}_{b[1]}.bin') and os.path.getmtime(f) > s0)]; print(len(L), 'left', flush=True)
    tot = np.zeros(7); n = 0
    if W < 2: it = map(bake, L)
    else: pool = Pool(W, init); it = pool.imap_unordered(bake, L, 4)
    for r in it:
        if len(r) > 2:
            tot += r[1:8]; n += 1
            if len(sys.argv) > 3 or n % 50 == 0: print(*r, flush=True)
    print('DONE', n, 'blocks; bytes, light, houses, walls, lines, lamps, trees:', *map(int, tot), round(time.time() - t), 's')
