"""The towns as places of the game, and the net of roads between them: src/world/localities.js and src/world/roadnet.js. Their names and points are
those of the Nomenclator Geografico Basico de Espana (IGN), their houses the Catastro's, the roads those of links.py; all worked out here.
Run: python tools/towns/places.py <data folder> [--net]   (--net: the roads too, slower)"""
import os, sys, glob, pickle, math, time, collections, heapq, random
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'earth')); from region import Ground, to, CITY
D = sys.argv[1] + '/pueblos'; OUT = os.path.join(HERE, '..', '..', 'src', 'world'); B = 2048; CX, CY = CITY; t0 = time.time(); LIM = 64200
# --- the houses: middle, floors, front walls when wanted
H = []; 
for f in sorted(glob.glob(D + '/bloques/*.pk')):
    for h in pickle.load(open(f, 'rb'))[1]:
        big = max((p[1][0] for p in h[3]), key=len) / 10; H.append((*big.mean(0), h))
P = np.array([(a, b) for a, b, h in H]); G = collections.defaultdict(list)
for k, (x, y) in enumerate(P): G[int(x // 128), int(y // 128)].append(k)
def near(x, y, r): return [k for i in range(int((x - r) // 128), int((x + r) // 128) + 1) for j in range(int((y - r) // 128), int((y + r) // 128) + 1) for k in G.get((i, j), ()) if (P[k, 0] - x) ** 2 + (P[k, 1] - y) ** 2 < r * r]
def dwell(h): return h[2] in (0, 1, 2) or True
print(len(H), 'houses', round(time.time() - t0, 1), 's')
# --- the streets, by squares of 128 m
L = pickle.load(open(D + '/links.pickle', 'rb')); GL = collections.defaultdict(set)
for k, l in enumerate(L):
    n = np.hypot(*(l[1:] - l[:-1]).T)
    for a, b, e in zip(l, l[1:], n):
        for s in np.linspace(0, 1, int(e // 60) + 2): p = a + (b - a) * s; GL[int(p[0] // 128), int(p[1] // 128)].add(k)
def links(x, y, r): return {k for i in range(int((x - r) // 128), int((x + r) // 128) + 1) for j in range(int((y - r) // 128), int((y + r) // 128) + 1) for k in GL.get((i, j), ())}
# --- the names
KIND = {'Capital': 0, 'Núcleo': 1, 'Entidad singular': 2, 'Barrio': 3}
rows = []
for typ, lon, lat, names in pickle.load(open(D + '/nombres.pickle', 'rb')):
    k = next((v for q, v in KIND.items() if typ.startswith(q)), None)
    if k is None: continue
    x, y = to(np.array([lon]), np.array([lat])); x, y = float(x[0]) - CX, float(y[0]) - CY
    if math.hypot(x + CX, y + CY) > LIM: continue
    nm = names[0][1] if names else ''; ar = [q for q in names if q[0] in ('spa', 'es', 'cat', 'ca')]; rows.append((k, x, y, nm.strip(), names))
print(collections.Counter(r[0] for r in rows), len(rows))
if '--look' in sys.argv: [print(r) for r in random.Random(1).sample(rows, 25)]; sys.exit()
HOMEXY = (-CX, -CY); cand = []
for k, x, y, nm, names in rows:
    if not nm or math.hypot(x, y) < 2300 or math.hypot(x - HOMEXY[0], y - HOMEXY[1]) < 420: continue
    ks = near(x, y, 400); c = len(near(x, y, 160))
    if c < 6 and len(ks) < 12: continue
    if len(ks) < 8: continue
    cand.append(({0: 5000, 1: 1500, 2: 0, 3: -40}[k] + min(1200, len(near(x, y, 700))), k, x, y, nm, len(ks)))
cand.sort(reverse=True); taken = []; cells = set()
R = random.Random(7)
def edges(k, memo={}):   # (the walls of a house: from, to)
    if k not in memo:
        rs = [r / 10 for p in H[k][2][3] for r in p[1] if len(r) > 2]; memo[k] = (np.concatenate(rs), np.concatenate([np.roll(r, -1, 0) for r in rs])) if rs else (np.zeros((0, 2)), np.zeros((0, 2)))
    return memo[k]
def seg_free(A, Bv, a, b):   # (does the line from a to b cross no wall?)
    d1 = (b[0] - a[0]) * (A[:, 1] - a[1]) - (b[1] - a[1]) * (A[:, 0] - a[0]); d2 = (b[0] - a[0]) * (Bv[:, 1] - a[1]) - (b[1] - a[1]) * (Bv[:, 0] - a[0])
    e = Bv - A; d3 = e[:, 0] * (a[1] - A[:, 1]) - e[:, 1] * (a[0] - A[:, 0]); d4 = e[:, 0] * (b[1] - A[:, 1]) - e[:, 1] * (b[0] - A[:, 0])
    return not ((d1 * d2 < 0) & (d3 * d4 < 0)).any()
def walls_dist(A, Bv, q):   # (of many points: the nearest wall of each)
    e = Bv - A; l = (e ** 2).sum(1) + 1e-9; d = q[:, None] - A[None]; t = np.clip((d * e[None]).sum(2) / l, 0, 1); return np.sqrt(((d - t[..., None] * e[None]) ** 2).sum(2)).min(1)
def inside(A, Bv, own, q):   # (of many points: in any house? each house's walls by themselves)
    k = (A[None, :, 1] > q[:, None, 1]) != (Bv[None, :, 1] > q[:, None, 1]); dy = Bv[:, 1] - A[:, 1]; dy = np.where(dy == 0, 1e-9, dy); x = (Bv[:, 0] - A[:, 0])[None] * (q[:, None, 1] - A[None, :, 1]) / dy + A[None, :, 0]; c = k & (q[:, None, 0] < x)
    n = np.zeros((len(q), int(own.max()) + 1), int)
    for i in range(len(q)): n[i] = np.bincount(own[c[i]], minlength=n.shape[1])
    return (n % 2 == 1).any(1)
def lay(x, y):
    # the middle: a point of a street with houses round it, near that of the name; everything of it in sight from there
    pts = []
    for k in links(x, y, 260):
        l = L[k]
        for a, b in zip(l, l[1:]):
            e = math.hypot(*(b - a))
            for s in np.linspace(0, 1, max(2, int(e // 12) + 1)):
                p = a + (b - a) * s; d = math.hypot(p[0] - x, p[1] - y)
                if d < 260: pts.append((float(p[0]), float(p[1]), d, float(b[0] - a[0]) / max(e, .01), float(b[1] - a[1]) / max(e, .01)))
    ks = near(x, y, 330)
    if not pts or not ks: return None
    pts = np.array(pts); Q = P[ks]; n = (np.hypot(Q[:, 0][None] - pts[:, 0][:, None], Q[:, 1][None] - pts[:, 1][:, None]) < 45).sum(1)
    pts = pts[np.argsort(-(np.minimum(n, 10) * 14 - pts[:, 2] * .5))][:260]; n = (np.hypot(Q[:, 0][None] - pts[:, 0][:, None], Q[:, 1][None] - pts[:, 1][:, None]) < 45).sum(1)
    W = [edges(k) for k in ks]; A = np.concatenate([w[0] for w in W]); Bv = np.concatenate([w[1] for w in W]); own = np.concatenate([np.full(len(w[0]), i) for i, w in enumerate(W)])
    gap = np.concatenate([walls_dist(A, Bv, pts[i:i + 20, :2]) for i in range(0, len(pts), 20)]); ok = gap > 2.2
    v = np.where(ok, np.minimum(n, 10) * 14 - pts[:, 2] * .4 + np.minimum(gap, 10) * 12, -1e9); tried = []
    for i in np.argsort(-v):
        if v[i] < -1e8 or len(tried) > 40: break
        px, py, _, ux, uy = pts[i]
        if any(math.hypot(px - a, py - b) < 7 for a, b in tried): continue
        tried.append((px, py)); mid = (A + Bv) / 2; m = np.hypot(mid[:, 0] - px, mid[:, 1] - py) < 75; a_, b_, o_ = A[m], Bv[m], own[m]
        if not len(a_) or inside(A, Bv, own, np.array([[px, py]]))[0]: continue
        # the open spots beside the street, on both sides, and the doors: a front in sight of each of the nearest houses
        c = [(px + s * o * -uy + ux * al, py + s * o * ux + uy * al, math.atan2(uy * s, -ux * s)) for al in (0, 4, -4, 8, -8, 12, -12, 16, -16, 20, -20, 24) for s in (1, -1) for o in (3.2, 2.2, 4.4, 5.6, 1.4)]; q = np.array(c)
        g = (walls_dist(a_, b_, q[:, :2]) > .85) & ~inside(a_, b_, o_, q[:, :2]); spots = []
        for z, k in zip(c, g):
            if k and all(math.hypot(z[0] - s[0], z[1] - s[1]) > 2.7 for s in spots) and seg_free(a_, b_, (px, py), z): spots.append(z)
        if len(spots) < 6: continue
        doors = []
        for h in sorted(set(o_.tolist()), key=lambda h: (P[ks[h], 0] - px) ** 2 + (P[ks[h], 1] - py) ** 2)[:26]:
            w = []; k = np.where(o_ == h)[0]; e = b_[k] - a_[k]; l = np.hypot(e[:, 0], e[:, 1])
            for t in np.argsort(-l)[:6]:
                if l[t] < 2.2: continue
                md = (a_[k[t]] + b_[k[t]]) / 2
                for s in (1, -1):
                    z = md + np.array([e[t, 1], -e[t, 0]]) / l[t] * s
                    if math.hypot(z[0] - px, z[1] - py) < 45 and seg_free(a_, b_, (px, py), z) and not inside(a_, b_, o_, z[None])[0] and walls_dist(a_, b_, z[None])[0] > .6: w.append((math.hypot(z[0] - px, z[1] - py) - l[t], float(z[0]), float(z[1]), float(md[0]), float(md[1])))
            if w:
                z = min(w)
                if all(math.hypot(z[1] - d[0], z[2] - d[1]) > 4 for d in doors): doors.append(z[1:])
            if len(doors) == 5: break
        if len(doors) >= 2: return px, py, (ux, uy), spots, doors
    return None
if '--why' in sys.argv:
    for c in [c for c in cand if c[4] in ('Vinaròs', 'Nules', 'Onda', 'Benassal')][:5]:
        sc, k, x, y, nm, n = c; ks = near(x, y, 330); L_ = links(x, y, 260); print(nm, x, y, len(ks), 'links', len(L_), 'near 160', len(near(x, y, 160)))
        W = [edges(k) for k in ks]; A = np.concatenate([w[0] for w in W]); Bv = np.concatenate([w[1] for w in W]); own = np.concatenate([np.full(len(w[0]), i) for i, w in enumerate(W)])
        pts = np.array([p for k in L_ for p in L[k] if math.hypot(p[0] - x, p[1] - y) < 260]); print('points', len(pts)); g = np.concatenate([walls_dist(A, Bv, pts[i:i + 20]) for i in range(0, len(pts), 20)]) if len(pts) else np.zeros(1); print('gap', np.percentile(g, [0, 10, 50, 90, 100]).round(1), 'inside', inside(A, Bv, own, pts).mean() if len(pts) else 0)
    sys.exit()
out = []; miss = []
for sc, k, x, y, nm, c in cand:
    if any(math.hypot(x - o['x'], y - o['y']) < (560 if k < 2 else 640) for o in out): continue
    r = lay(x, y)
    if not r: miss.append(nm); continue
    px, py, u, spots, doors = r; wx, wy = px + CX, py + CY; tx, ty = math.floor(wx) + .5, math.floor(wy) + .5; cx, cy = int(tx // 16), int(ty // 16); cell = (cx // 40, cy // 40)
    if cell in cells: continue
    cells.add(cell); out.append(dict(x=px, y=py, tx=tx, ty=ty, cx=cx, cy=cy, name=nm, kind=k, n=len(near(x, y, 700)), spots=spots, doors=doors, u=u))
print(len(cand), 'candidates', len(out), 'towns; without room:', len(miss), miss[:12], round(time.time() - t0, 1), 's'); pickle.dump(out, open(D + '/lugares.pickle', 'wb'))
q = lambda v: round(v * 2)   # (half metres from its middle)
txt = lambda s: s.replace('\\', '').replace("'", '’')
def names(nm):   # (the article that the register puts behind, in its place: «Barraques, les»)
    if ', ' in nm: a, b = nm.rsplit(', ', 1); nm = b[0].upper() + b[1:] + ('' if b.endswith(("'", '’')) else ' ') + a if len(b) < 5 else nm
    return nm
rows = []
for o in out:
    S = o['spots'][:8]; rows.append(f"'{o['cx']},{o['cy']}|{o['tx'] - o['cx'] * 16:g},{o['ty'] - o['cy'] * 16:g}|{o['kind']}|{o['n']}|{txt(names(o['name']))}|" + ';'.join(f"{q(a - o['x'])},{q(b - o['y'])},{round(c * 10)}" for a, b, c in S) + '|' + ';'.join(','.join(str(q(v)) for v in (a - o['x'], b - o['y'], c - o['x'], d - o['y'])) for a, b, c, d in o['doors']) + "'")
open(OUT + '/localities.js', 'w').write("// The towns of the land one can go to, as places: made by tools/towns/places.py, do not edit. Derived work of data of the Nomenclator Geografico\n// Basico de Espana (Instituto Geografico Nacional) and of the Direccion General del Catastro (CC BY 4.0 scne.es): assets/LICENCIAS.md. Each: its\n// chunk | where in it | 0 a municipality's main town, 1 a town, 2 a hamlet, 3 a quarter | how many houses | its name | open spots of its street\n// (half metres from its middle, and where they look, tenths of a radian) | doors of its houses (and the middle of their wall)\nexport const LOCALITIES = [\n" + ',\n'.join(rows) + '\n];\n')
print(os.path.getsize(OUT + '/localities.js'), 'bytes')
