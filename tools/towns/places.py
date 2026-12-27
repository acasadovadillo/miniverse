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
def seg_free(polys, a, b):   # (does the line from a to b cross no wall?)
    for A, Bv in polys:
        d1 = (b[0] - a[0]) * (A[:, 1] - a[1]) - (b[1] - a[1]) * (A[:, 0] - a[0]); d2 = (b[0] - a[0]) * (Bv[:, 1] - a[1]) - (b[1] - a[1]) * (Bv[:, 0] - a[0])
        e = Bv - A; d3 = e[:, 0] * (a[1] - A[:, 1]) - e[:, 1] * (a[0] - A[:, 0]); d4 = e[:, 0] * (b[1] - A[:, 1]) - e[:, 1] * (b[0] - A[:, 0])
        if ((d1 * d2 < 0) & (d3 * d4 < 0)).any(): return False
    return True
def inside(polys, x, y):
    n = 0
    for A, Bv in polys: k = (A[:, 1] > y) != (Bv[:, 1] > y); n += int((x < (Bv[k, 0] - A[k, 0]) * (y - A[k, 1]) / (Bv[k, 1] - A[k, 1]) + A[k, 0]).sum())
    return n % 2 == 1
def walls_dist(polys, x, y):
    d = 99.
    for A, Bv in polys: e = Bv - A; l = (e ** 2).sum(1) + 1e-9; t = np.clip(((x - A[:, 0]) * e[:, 0] + (y - A[:, 1]) * e[:, 1]) / l, 0, 1); d = min(d, float(np.hypot(x - A[:, 0] - t * e[:, 0], y - A[:, 1] - t * e[:, 1]).min()))
    return d
def lay(x, y):
    # the middle: a point of a street with houses round it, the nearest to that of the name; everything of it in sight from there
    ks = near(x, y, 330); best = []
    for k in links(x, y, 260):
        l = L[k]
        for a, b in zip(l, l[1:]):
            e = math.hypot(*(b - a)); 
            for s in np.linspace(0, 1, max(2, int(e // 12) + 1)):
                p = a + (b - a) * s; d = math.hypot(p[0] - x, p[1] - y)
                if d < 260: best.append((float(p[0]), float(p[1]), d, (float(b[0] - a[0]) / max(e, .01), float(b[1] - a[1]) / max(e, .01))))
    if not best or not ks: return None
    Q = P[ks]; sc = []
    for px, py, d, u in best: r = np.hypot(Q[:, 0] - px, Q[:, 1] - py); n = int((r < 45).sum()); sc.append((min(n, 10) * 14 - d * .5, px, py, u))
    sc.sort(key=lambda q: -q[0]); tried = []
    for v, px, py, u in sc:
        if any(math.hypot(px - a, py - b) < 9 for a, b in tried): continue
        tried.append((px, py))
        if len(tried) > 26: break
        hs = near(px, py, 95); one = []
        for k in hs:
            rs = [r / 10 for p in H[k][2][3] for r in p[1]]; one.append((k, [(r, np.roll(r, -1, 0)) for r in rs if len(r) > 2]))
        polys = [q for k, r in one for q in r]
        if not polys or any(inside(r, px, py) for k, r in one): continue
        gap = walls_dist(polys, px, py)
        if gap < 2.4: continue
        clear = lambda a, b, m: not any(inside(r, a, b) for k, r in one) and walls_dist(polys, a, b) >= m
        # the doors: the middle of the longest front in sight of the nearest houses
        doors = []
        for k, r in sorted(one, key=lambda q: (P[q[0], 0] - px) ** 2 + (P[q[0], 1] - py) ** 2)[:24]:
            w = []
            for A, Bv in r:
                e = Bv - A; l = np.hypot(e[:, 0], e[:, 1]); m = (A + Bv) / 2
                for i in np.argsort(-l)[:5]:
                    if l[i] < 2.4: continue
                    for s in (1, -1):
                        q = m[i] + np.array([e[i, 1], -e[i, 0]]) / l[i] * s * 1.1
                        if math.hypot(q[0] - px, q[1] - py) < 42 and clear(q[0], q[1], .7) and seg_free(polys, (px, py), q): w.append((math.hypot(q[0] - px, q[1] - py) - l[i], float(q[0]), float(q[1]), m[i], l[i]))
            if w and all(math.hypot(min(w, key=lambda z: z[0])[1] - d[0], min(w, key=lambda z: z[0])[2] - d[1]) > 4 for d in doors): z = min(w, key=lambda z: z[0]); doors.append((z[1], z[2], float(z[3][0]), float(z[3][1])))
            if len(doors) == 5: break
        if len(doors) < 2: continue
        n = (-u[1], u[0]); spots = []
        for side in (1, -1):
            for off in (3.2, 2.4, 4.4, 5.6):
                for al in (0, 4, -4, 8, -8, 12, -12, 16, -16, 20):
                    q = (px + n[0] * off * side + u[0] * al, py + n[1] * off * side + u[1] * al)
                    if clear(q[0], q[1], .9) and seg_free(polys, (px, py), q) and all(math.hypot(q[0] - a, q[1] - b) > 3 for a, b, _ in spots): spots.append((q[0], q[1], math.atan2(-n[0] * side, -n[1] * side)))
        if len(spots) < 6: continue
        return px, py, u, spots, doors
    return None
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
