"""First step of the real towns (docs/planes/PLAN-localidades.md): every house of the municipalities, from what was read of the Catastro
(a pickle each) to the metres of the game, simplified, and dealt out to the blocks of 2,048 m they stand in.
Run: python tools/towns/prep.py <data folder> [workers]. Writes pueblos/bloques/<i>_<j>.pk: one after the other, a list of houses of a
municipality: (its number, year, use, [(floors, [ring as int32 n x 2, tenths of a metre from CITY])]) and ('A', [(x, y, street)])."""
import os, sys, glob, pickle, time, math, collections, shutil
import numpy as np
from multiprocessing import Pool
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'earth')); from region import fromUtm, CITY
D = sys.argv[1] + '/pueblos'; OUT = D + '/bloques'; BLOCK = 2048
USE = {'1_r': 0, '3_i': 1, '2_a': 2, '4_2': 3, '4_3': 4, '4_1': 5}
def simp(p, tol=2.2):   # (tenths of a metre; the corners that change nothing go)
    p = [a for i, a in enumerate(p) if abs(a[0] - p[i - 1][0]) + abs(a[1] - p[i - 1][1]) > 1]; k = 0; still = 0
    while len(p) > 3 and still < len(p):
        k %= len(p); a, b, c = p[k - 1], p[k], p[(k + 1) % len(p)]; dx, dy = c[0] - a[0], c[1] - a[1]; d = math.sqrt(dx * dx + dy * dy)
        if d < .5 or abs(dx * (b[1] - a[1]) - dy * (b[0] - a[0])) / d < tol: del p[k]; still = 0; k -= 1
        else: k += 1; still += 1
    return p
area = lambda p: sum(p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1] for i in range(len(p))) / 2
def one(f):
    t = time.time(); q = pickle.load(open(f, 'rb')); l0 = -3 if q['zone'] == 30 else 3; rings = []; back = []
    for ref, up, P in q['parts']:
        for e, hs in P:
            for r in [e] + hs: rings.append(r[:-1])
            back.append((ref, up, len(hs)))
    if not rings: return f, 0
    n = np.array([len(r) for r in rings]); a = np.array([p for r in rings for p in r]); x, y = fromUtm(a[:, 0], a[:, 1], l0); x = np.round((x - CITY[0]) * 10).astype(int); y = np.round((y - CITY[1]) * 10).astype(int); xy = np.stack([x, y], -1).tolist(); cut = np.concatenate(([0], np.cumsum(n))).tolist()
    H = collections.OrderedDict(); k = 0; pts = 0
    for ref, up, nh in back:
        R = []
        for z in range(nh + 1):
            r = simp(xy[cut[k]:cut[k + 1]]); k += 1; s = area(r) if len(r) > 2 else 0
            if z == 0:
                if abs(s) < 250: R = None; k += nh; break
                R.append(r if s > 0 else r[::-1])
            elif abs(s) >= 500: R.append(r if s < 0 else r[::-1])
        if R: H.setdefault(ref, []).append((min(up, 30), [np.array(r, np.int32) for r in R])); pts += sum(map(len, R))
    B = collections.defaultdict(list); m = os.path.basename(f)[:-7]
    for i, (ref, ps) in enumerate(H.items()):
        b = q['B'].get(ref); yr = b[1] if b and 1700 < b[1] < 2030 else 1950; c = np.mean([p[1][0][0] for p in ps], 0) / 10
        B[int(c[0] // BLOCK), int(c[1] // BLOCK)].append((i, yr, USE.get(b[2] if b else '', 0), ps))
    A = collections.defaultdict(list)
    if q['A']:
        a = np.array([v[:2] for v in q['A']]); x, y = fromUtm(a[:, 0], a[:, 1], l0)
        for u, v, w in zip((x - CITY[0]).tolist(), (y - CITY[1]).tolist(), q['A']):
            nm = q['T'].get(w[3])
            if nm: A[int(u // BLOCK), int(v // BLOCK)].append((round(u, 1), round(v, 1), nm))
    for b in set(B) | set(A):
        with open(f'{OUT}/{b[0]}_{b[1]}.{m}.pk', 'wb') as o: pickle.dump((m, B.get(b, []), A.get(b, [])), o, 4)
    return m, len(H), pts, len(B), round(time.time() - t, 1)
if __name__ == '__main__':
    shutil.rmtree(OUT, ignore_errors=True); os.makedirs(OUT); L = sorted(glob.glob(D + '/leido/*.pickle'), key=lambda f: -os.path.getsize(f)); t = time.time(); T = np.zeros(2, int)
    with Pool(int(sys.argv[2]) if len(sys.argv) > 2 else 2) as p:
        for r in p.imap_unordered(one, L): T += r[1:3] if len(r) > 2 else (0, 0); print(*r, flush=True)
    print('DONE', *T.tolist(), 'houses, corners;', round(time.time() - t), 's')
