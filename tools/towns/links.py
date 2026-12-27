"""The streets, roads and tracks (IGN, Redes de Transporte, CC BY 4.0 scne.es), from the windows of bajar-vias.py to metres from CITY, once
each, thinned. Run: python tools/towns/links.py <data folder>. Writes pueblos/links.pickle: [(points, float32 n x 2)]"""
import os, sys, glob, pickle, time
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'earth')); from region import to, CITY
D = sys.argv[1] + '/pueblos'; t = time.time(); L = {}
for f in sorted(glob.glob(D + '/vias/*.pickle')): L.update(pickle.load(open(f, 'rb')))
K = sorted(L); a = np.array([p for k in K for p in L[k]]); n = [len(L[k]) for k in K]; x, y = to(a[:, 1], a[:, 0]); xy = np.stack([x - CITY[0], y - CITY[1]], -1); cut = np.concatenate(([0], np.cumsum(n)))
def thin(l, tol=.4):
    keep = [0, len(l) - 1]; st = [(0, len(l) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        v = l[b] - l[a]; d = np.hypot(*v); w = l[a + 1:b] - l[a]; e = np.abs(v[0] * w[:, 1] - v[1] * w[:, 0]) / d if d > .1 else np.hypot(w[:, 0], w[:, 1]); k = int(e.argmax())
        if e[k] > tol: keep.append(a + 1 + k); st += [(a, a + 1 + k), (a + 1 + k, b)]
    return l[sorted(set(keep))]
O = [np.round(thin(xy[i:j]), 1).astype(np.float32) for i, j in zip(cut, cut[1:]) if j - i > 1]; O = [l for l in O if np.hypot(*(l[1:] - l[:-1]).T).sum() > 2]
pickle.dump(O, open(D + '/links.pickle', 'wb'), 4); print(len(O), 'links', sum(map(len, O)), 'points', round(sum(float(np.hypot(*(l[1:] - l[:-1]).T).sum()) for l in O) / 1000), 'km', round(time.time() - t, 1), 's')
