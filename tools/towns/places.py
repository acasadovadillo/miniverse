"""The towns as places of the game, and the net of roads between them: src/world/localities.js and src/world/roadnet.js. Their names and points are
those of the Nomenclator Geografico Basico de Espana (IGN), their houses the Catastro's, the roads those of links.py; all worked out here.
And the names of the land round them, with the towers, castles, lighthouses, mines and hermitages where they are: src/world/toponyms.js.
Run: python tools/towns/places.py <data folder>"""
import os, sys, glob, pickle, math, time, collections, heapq, random, json
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'earth')); from region import Ground, to, CITY, AWAY, SHIFT
D = sys.argv[1] + '/pueblos'; OUT = os.path.join(HERE, '..', '..', 'src', 'world'); B = 2048; CX, CY = CITY; t0 = time.time(); LIM = 64200
# (LAND=away: of the other land, region.py; only what is in its municipality, and all in one file, src/world/awayplaces.js; no net of roads: there is one town)
if AWAY: T_ = np.load(sys.argv[1] + '/term.npy') + SHIFT
def out_of(x, y):
    if not AWAY: return math.hypot(x, y) > LIM
    a, b = T_, np.roll(T_, 1, 0); return int((((a[:, 1] > y) != (b[:, 1] > y)) & (x < a[:, 0] + (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / np.where(b[:, 1] == a[:, 1], 1e-9, b[:, 1] - a[:, 1]))).sum()) % 2 == 0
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
    if out_of(x + CX, y + CY): continue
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
txt = lambda s: s.replace('\\', '').replace("'", '’').replace('|', ' ').replace(';', ',')
def named(nm):   # (the article that the register puts behind, in its place: «Barraques, les»)
    if ', ' in nm: a, b = nm.rsplit(', ', 1); nm = b[0].upper() + b[1:] + ('' if b.endswith(("'", '’')) else ' ') + a if len(b) < 5 else nm
    if '.' in nm and max(map(len, nm.split('.'))) < 2: nm = nm.upper()   # (initials)
    return txt(nm[0].upper() + nm[1:])
SRC = "Made by tools/towns/places.py: do not edit. Derived work of data of the Instituto Geografico Nacional (Nomenclator\n// Geografico Basico de Espana, Redes de Transporte) and of the Direccion General del Catastro, CC BY 4.0 scne.es: assets/LICENCIAS.md.\n"
# (arcen.json: a digit for each spot of each town, how far off the roadway it is, as the game has it: 2 * (4 + metres), 0 to 9 (city.js wayAt).
# Off it, or in a square (7), go first; what is well on it is left for who trades there, the sign and who passes: no bench nor trough stands on the asphalt)
OFF = json.load(open(D + '/arcen.json')) if os.path.exists(D + '/arcen.json') else None
def spots8(i, S):
    if not OFF or len(OFF[i]) != len(S): return S[:8]
    g = [int(c) for c in OFF[i]]; k = sorted(range(len(S)), key=lambda j: (-min(g[j], 7), j)); return [S[j] for n, j in enumerate(k[:8]) if n < 6 or g[j] >= 7]
rows = []
for i, o in enumerate(out):
    S = spots8(i, o['spots']); rows.append(f"'{o['cx']},{o['cy']}|{o['tx'] - o['cx'] * 16:g},{o['ty'] - o['cy'] * 16:g}|{o['kind']}|{o['n']}|{named(o['name'])}|{round(math.degrees(math.atan2(o['u'][0], o['u'][1])))}|" + ';'.join(f"{q(a - o['x'])},{q(b - o['y'])},{round(c * 10)}" for a, b, c in S) + '|' + ';'.join(','.join(str(q(v)) for v in (a - o['x'], b - o['y'], c - o['x'], d - o['y'])) for a, b, c, d in o['doors']) + "'")
if AWAY: ROWS = rows
else: open(OUT + '/localities.js', 'w').write("// The towns of the land one can go to, as places (placed.js). " + SRC + "// Each: its chunk | where in it | 0 a municipality's main town, 1 a town, 2 a hamlet, 3 a quarter | how many houses | its name | which way its\n// street goes (degrees, as a yaw) | open spots of the street (half metres from its middle, and where they look, tenths of a radian) | doors of its\n// houses (and the middle of their wall)\nexport const LOCALITIES = [\n" + ',\n'.join(rows) + '\n];\n')
if not AWAY: print('localities.js', os.path.getsize(OUT + '/localities.js'), 'bytes')
# --- the names of the land, by what they are of
import re
URB = pickle.load(open(D + '/urban.pk', 'rb')); GRP = {k: [] for k in ('high', 'water', 'coast', 'cave', 'tower', 'land')}; GREAT = {}; free = []
for typ, lon, lat, nms in pickle.load(open(D + '/nombres.pickle', 'rb')):
    if not nms: continue
    x, y = to(np.array([lon]), np.array([lat])); x, y = float(x[0]), float(y[0]); nm = nms[0][1].strip()
    if out_of(x, y) or len(nm) > 34 or not nm: continue
    g = None; ed = typ.startswith(('Edific', 'Constr'))
    if re.match(r"(la |el |les |las )?(cov(a|es|eta)|cuevas?|avenc|sima)\b", nm, re.I) and not typ.startswith(('Camino', 'Curso', 'Núc', 'Bar', 'Ent')): g = 'cave'
    elif ed and re.match(r"(la )?(torre|torreta|castell?|castillo)\b", nm, re.I): g = 'tower'
    elif typ.startswith(('Mont', 'Paso', 'Aline')): g = 'high'
    elif typ.startswith(('Hidr', 'Masa', 'Curso natural')): g = 'water'
    elif typ.startswith(('Playa', 'Saliente', 'Entrante')): g = 'coast'
    elif typ.startswith(('Paraje', 'Llan', 'Depre', 'Vert')) and not typ.startswith('Vértice'): g = 'land'
    if g: GRP[g].append((x, y, named(nm)))
    k = 'faro' if typ.startswith('Edif') and re.match(r'(faro|far)\b', nm, re.I) else 'torre' if g == 'tower' else 'mina' if ed and re.match(r'mina\b', nm, re.I) else 'templo' if ed and re.match(r'(la )?ermita\b', nm, re.I) else None
    if k: free.append((('faro', 'mina', 'torre', 'templo').index(k), k, x, y, named(nm)))
LINKW = lambda x, y: any(np.hypot(*(L[k] - (x - CX, y - CY)).T).min() < 9 for k in links(x - CX, y - CY, 30))
nt = 0
for _, k, x, y, nm in sorted(free, key=lambda f: (f[0], f[2])):
    c = (int(x // 1024), int(y // 1024))
    if c in GREAT or math.hypot(x, y) < 140 or any(math.hypot(x - CX - o['x'], y - CY - o['y']) < 90 for o in out): continue
    if k == 'templo':   # (one of every four hermitages: those that are ruins of something older in the game)
        nt += 1
        if nt % 4: continue
    # (beside the real building, on the nearest open ground: off the houses and the roads)
    best = None
    for r in range(0, 90, 4):
        for a in range(0, 360, 30):
            px, py = x + math.cos(math.radians(a)) * r, y + math.sin(math.radians(a)) * r; hs = near(px - CX, py - CY, 45)
            if (int((px - CX) // 64), int((py - CY) // 64)) in URB or int(px // 1024) != c[0] or int(py // 1024) != c[1]: continue
            if hs and min(float(walls_dist(*edges(h), np.array([[px - CX, py - CY]]))[0]) if len(edges(h)[0]) else 99 for h in hs) < 9: continue
            if LINKW(px, py): continue
            best = (px, py); break
        if best: break
    if best: GREAT[c] = (k, *best, nm)
print('great', collections.Counter(g[0] for g in GREAT.values()))
CH = [chr(c) for c in range(35, 126) if c not in (92,)]; b90 = lambda v: CH[v // 90] + CH[v % 90]; lines = []
for g, l in GRP.items():
    keep = []; cell = {}; step = {'land': 900, 'water': 700, 'high': 500}.get(g, 1)
    for x, y, nm in sorted(l, key=lambda n: (len(n[2]), n[2])):
        c = (int(x // step), int(y // step))
        if c in cell: continue
        cell[c] = 1; keep.append((x, y, nm))
    lines.append(f'  {g}: "' + '~'.join(b90(int((x + 66000) // 17)) + b90(int((y + 66000) // 17)) + nm for x, y, nm in sorted(keep)) + '",'); print(g, len(keep))
m = lambda v: f'{math.floor(v) + .5:g}'
if AWAY:
    open(OUT + '/awayplaces.js', 'w').write("// The town, the names and the great places of the other land (away.js), as in localities.js, toponyms.js and greatplaces.js. " + SRC + "export const AWAY_LOCALITIES = [\n" + '\n'.join(rows) + '\n];\nexport const AWAY_TOPONYMS = {\n' + '\n'.join(lines) + '\n};\nexport const AWAY_GREAT = {\n' + '\n'.join(f"  '{a},{b}': ['{k}', {m(x)}, {m(y)}, '{nm}']," for (a, b), (k, x, y, nm) in sorted(GREAT.items())) + '\n};\n'); sys.exit()
open(OUT + '/toponyms.js', 'w').write("// The names of the land, by what they are of, each with where it is (two letters a number, base 90, squares of 17 m from -66000): names.js.\n// " + SRC + "export const TOPONYMS = {\n" + '\n'.join(lines) + '\n};\n')
open(OUT + '/greatplaces.js', 'w').write("// The lighthouses, towers, castles, mines and hermitages of the land, one a square of 1024 m: what it is in the game, where, its name. " + SRC + "export const GREAT = {\n" + '\n'.join(f"  '{a},{b}': ['{k}', {m(x)}, {m(y)}, '{nm}']," for (a, b), (k, x, y, nm) in sorted(GREAT.items())) + '\n};\n')
print('toponyms.js', os.path.getsize(OUT + '/toponyms.js'), 'bytes', round(time.time() - t0, 1), 's')
# --- the net: the real roads from each town to those round it, joined where they meet
T = [('home', -CX + 15, -CY + 4.6), ('city', 0, 0)] + [(f"{o['cx']},{o['cy']}", o['x'], o['y']) for o in out]; MID = {}
for t, x, y in T:   # (a street is cut in two at the middle of its town, so that the roads meet there)
    best = None
    for r in (30, 150, 420):
        for k in links(x, y, r):
            l = L[k].astype(float); e = l[1:] - l[:-1]; u = np.clip((((x, y) - l[:-1]) * e).sum(1) / np.maximum((e ** 2).sum(1), 1e-9), 0, 1); q_ = l[:-1] + e * u[:, None]; d = np.hypot(q_[:, 0] - x, q_[:, 1] - y); i = int(d.argmin())
            if best is None or d[i] < best[0]: best = (float(d[i]), k, i, q_[i])
        if best: break
    d, k, i, m_ = best; l = L[k].astype(float); MID[t] = m_
    if np.hypot(*(l[0] - m_)) < 1.5: MID[t] = l[0]; continue
    if np.hypot(*(l[-1] - m_)) < 1.5: MID[t] = l[-1]; continue
    L[k] = np.vstack([l[:i + 1], m_[None]]); L.append(np.vstack([m_[None], l[i + 1:]]))
    for g in GL.values():
        if k in g: g.add(len(L) - 1)
ends = {}; nd = lambda p: ends.setdefault((round(float(p[0])), round(float(p[1]))), len(ends)); E = []; ADJ = collections.defaultdict(list)
for k, l in enumerate(L): a, b = nd(l[0]), nd(l[-1]); w = float(np.hypot(*(l[1:] - l[:-1]).T).sum()); E.append((a, b, w)); ADJ[a].append((b, w, k)); ADJ[b].append((a, w, k))
XY = np.array(list(ends)); comp = [-1] * len(ends); size = []
for s in range(len(ends)):
    if comp[s] >= 0: continue
    st = [s]; comp[s] = len(size); n = 0
    while st:
        u = st.pop(); n += 1
        for v, w, k in ADJ[u]:
            if comp[v] < 0: comp[v] = comp[s]; st.append(v)
    size.append(n)
comp = np.array(comp); main = comp == int(np.argmax(size)); print('graph', len(ends), 'nodes; the main part', int(main.sum()))
at = {}; idx = np.where(main)[0]
for t, (x, y) in MID.items():
    d = np.hypot(XY[idx, 0] - x, XY[idx, 1] - y); i = int(d.argmin())
    if d[i] < 400: at[t] = int(idx[i])
P2 = {t: (x, y) for t, x, y in T}; used = set(); K = 5; pairs = set(); who = collections.defaultdict(list)
for t, n in at.items(): who[n].append(t)
for t, s in at.items():
    dist = {s: 0}; back = {}; h = [(0, s)]; done = set(); got = 0
    while h and got < K + 1:
        d, u = heapq.heappop(h)
        if u in done: continue
        done.add(u)
        if d > 26000: break
        if u in who and u != s:
            got += 1; v = u
            while v != s: v, k = back[v]; used.add(k)
        for v, w, k in ADJ[u]:
            if v not in dist or d + w < dist[v]: dist[v] = d + w; back[v] = (u, k); heapq.heappush(h, (d + w, v))
deg = collections.Counter(); UA = collections.defaultdict(list)
for k in used: a, b, w = E[k]; deg[a] += 1; deg[b] += 1; UA[a].append(k); UA[b].append(k)
hubs = set(who) | {n for n, c in deg.items() if c != 2}; seen = set(); NETS = []; name = {n: who[n][0] for n in who}; jn = 0
for h in sorted(hubs):
    if h not in name: name[h] = f'j{jn}'; jn += 1
def thin(l, tol=2.2):
    keep = [0, len(l) - 1]; st = [(0, len(l) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        v = l[b] - l[a]; d = np.hypot(*v); w = l[a + 1:b] - l[a]; e = np.abs(v[0] * w[:, 1] - v[1] * w[:, 0]) / d if d > .1 else np.hypot(w[:, 0], w[:, 1]); k = int(e.argmax())
        if e[k] > tol: keep.append(a + 1 + k); st += [(a, a + 1 + k), (a + 1 + k, b)]
    keep = sorted(set(keep)); r = [l[keep[0]]]
    for a, b in zip(keep, keep[1:]):   # (no step over what the packing holds)
        n = int(np.abs(l[b] - l[a]).max() // 1900) + 1; r += [l[a] + (l[b] - l[a]) * i / n for i in range(1, n + 1)]
    return np.array(r)
for h in sorted(hubs):
    for k0 in UA[h]:
        if k0 in seen: continue
        pts = []; u = h; k = k0
        while True:
            seen.add(k); a, b, w = E[k]; l = L[k].astype(float); fw = a == u and (a != b or True)
            if not (abs(l[0][0] - XY[u][0]) < 1.5 and abs(l[0][1] - XY[u][1]) < 1.5): l = l[::-1]
            pts.append(l if not pts else l[1:]); u = b if a == u else a
            if u in hubs: break
            n = [q for q in UA[u] if q != k]
            if not n or n[0] in seen: break
            k = n[0]
        NETS.append((name[h], name.get(u, f'j{jn}'), thin(np.concatenate(pts))))
for n in who:   # (two towns on one node of the streets: the same place on the net)
    for t in who[n][1:]: NETS.append((who[n][0], t, np.array([XY[n], [XY[n][0] + 1, XY[n][1]]], float)))
def pack(p):
    s = ''; a, b = round(p[0][0] * 2), round(p[0][1] * 2)
    for x, y in p: u, v = round(x * 2), round(y * 2); s += b90(u - a + 4050) + b90(v - b + 4050); a, b = u, v
    return s
rows = [f"  ['{a}', '{b}', {round((p[0][0] + CX) * 2) / 2:g}, {round((p[0][1] + CY) * 2) / 2:g}, \"{pack(p + (CX, CY))}\"]," for a, b, p in NETS]; km = sum(float(np.hypot(*(p[1:] - p[:-1]).T).sum()) for a, b, p in NETS) / 1000
open(OUT + '/roadnet.js', 'w').write("// The net of the real roads between the towns: each stretch from a town (its key; 'home' the village, 'city' Castello) or a crossing ('j…')\n// to the next: [from, to, x, y, its points: placed.js unpackPoints]. " + SRC + "export const NET = [\n" + '\n'.join(rows) + '\n];\n')
print('net:', len(T) - len(at), 'towns without a road;', len(NETS), 'stretches', round(km), 'km', sum(len(p) for a, b, p in NETS), 'points', os.path.getsize(OUT + '/roadnet.js'), 'bytes', round(time.time() - t0, 1), 's')
