"""Bakes src/world/riverdata.js, the rivers of the world: where the water of the real relief (MDT25, IGN: region.py) drains, by a priority
flood from the sea, each cell to the one it was reached from; from a catchment of MIN_KM2 up. Run: python tools/earth/rivers.py <data folder>
What comes from past the squares of the relief (the Mijares' upper course, the Millars) is added to its size by hand: FROM_OUT."""
import os, sys, math, heapq
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from region import *
DATA = sys.argv[1]; g = Ground(DATA); CELLM, SHOW, MIN_KM2 = 125, 66000, 9
# (on the grid of the data itself: a cell is 5 x 5 of its points; of each, the lowest but for a few: the bed of the valley)
# (the other land, LAND=away: by its MDT25, 40 km each way, all of it but the east edge, where the Tietar comes in with what it has gathered; its rivers
# have three times the water of those of the coast: MORE; only those near where one can go)
MORE = 1; G = g.H; SEA = g.sea; hold = lambda x, y: np.hypot(x, y) < SHOW; ground_at = g.at
if AWAY:
    from mosaic import tif
    E0, N0, CELL, MIN_KM2, MORE = 280000, 4470000, 25, 3, 1.7; G = blur(tif(DATA + '/relieve/r25.tif', 1600, 1600).astype(np.float32), .8); SEA = np.zeros(G.shape, bool); ground_at = lambda x, y: sample(G, E0, N0, CELL, x, y)
    T_ = np.load(DATA + '/term.npy') + SHIFT; lo_, hi_ = T_.min(0) - 2300, T_.max(0) + 2300; hold = lambda x, y: (x > lo_[0]) & (x < hi_[0]) & (y > lo_[1]) & (y < hi_[1])
h, w = G.shape[0] // 5, G.shape[1] // 5; B = G[:h * 5, :w * 5].reshape(h, 5, w, 5).transpose(0, 2, 1, 3).reshape(h, w, 25); H = np.partition(B, 5, 2)[:, :, 5].astype(float); sea = SEA[2::5, 2::5][:h, :w]
E_, N_ = E0 + (np.arange(w) * 5 + 2.5) * CELL, N0 - (np.arange(h) * 5 + 2.5) * CELL; ee, nn = np.meshgrid(E_, N_); XY = np.stack(fromUtm(ee, nn), -1)
n = h * w; z = H.ravel().tolist(); seen = bytearray(sea.ravel().astype(np.uint8).tobytes()); down = [-1] * n; order = []; heap = [(-1e4, int(i)) for i in np.flatnonzero(sea.ravel())]
for i in range(n):
    a, b = divmod(i, w)
    if (a in (0, h - 1) or b in ((0,) if AWAY else (0, w - 1))) and not seen[i]: seen[i] = 1; heap.append((z[i], i))
heapq.heapify(heap); push, pop = heapq.heappush, heapq.heappop; NB = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
while heap:
    v, i = pop(heap); order.append(i); a, b = divmod(i, w)
    for p, q in NB:
        u, c_ = a + p, b + q
        if 0 <= u < h and 0 <= c_ < w:
            k = u * w + c_
            if not seen[k]: seen[k] = 1; down[k] = i; push(heap, (max(v, z[k]) + .001 if v > -1e4 else z[k], k))
wet = sea.ravel().tolist(); A = [0. if s else CELLM ** 2 / 1e6 for s in wet]
if AWAY: A[(int(H[:, -1].argmin()) + 1) * w - 1] += 1500
for i in reversed(order):
    if down[i] >= 0 and not wet[i]: A[down[i]] += A[i]
P = XY.reshape(-1, 2); ok = hold(P[:, 0], P[:, 1]); up = {}
for i in order:
    if down[i] >= 0 and not wet[i] and A[i] >= MIN_KM2 and ok[i]: up.setdefault(down[i], []).append(i)
child = {c_ for v in up.values() for c_ in v}; stack = [(i, c_) for i in up if i not in child for c_ in up[i]]; streams = []
while stack:
    s = list(stack.pop()); streams.append(s)
    while s[-1] in up: K = sorted(up[s[-1]], key=lambda k: -A[k]); stack += [(s[-1], o) for o in K[1:]]; s.append(K[0])
streams = [s for s in streams if len(s) > 8]; joins = {s[0] for s in streams}
# (each line thinned where it is straight, never more than six cells at once, its joins kept)
def thin(s):
    q = [P[i] for i in s]; keep = [0]; i = 0
    while i < len(s) - 1:
        j = i + 1
        while j < len(s) - 1 and j - i < 6 and s[j] not in joins:
            d = q[j + 1] - q[i]; l = np.hypot(*d); dev = max(abs(d[0] * (q[k][1] - q[i][1]) - d[1] * (q[k][0] - q[i][0])) / l for k in range(i + 1, j + 1))
            if dev > 45: break
            j += 1
        keep.append(j); i = j
    return [s[k] for k in keep]
streams = [thin(s) for s in streams]; pos = {i: P[i].copy() for s in streams for i in s}
new = {}
for s in streams:
    for a, i, b in zip(s, s[1:], s[2:]): new[i] = pos[i] * .6 + (pos[a] + pos[b]) * .2
pos.update(new); nodes = list(pos); q = np.array([pos[i] for i in nodes]); near = np.min([ground_at(q[:, 0] + a, q[:, 1] + b) for a in (-60, 0, 60) for b in (-60, 0, 60)], 0); ground = dict(zip(nodes, near)); lv = {}
ups = {}
for s in streams:
    for a, b in zip(s, s[1:]): ups.setdefault(a, []).append(b)
rank = {i: k for k, i in enumerate(order)}
for i in sorted(nodes, key=lambda i: -rank[i]):   # (from the springs down: never over its own ground, nor over what comes into it)
    v = ground[i] - (1 if ground[i] > 3 else .35 * ground[i]); lv[i] = 0 if wet[i] else max(0, min([v] + [lv[u] for u in ups.get(i, [])]))
cut = np.array([ground[i] - lv[i] for i in nodes]); print(len(streams), 'streams', len(nodes), 'nodes; cut, m: mean %.1f, 90%% %.1f, 99%% %.1f, most %.1f' % (cut.mean(), np.percentile(cut, 90), np.percentile(cut, 99), cut.max()))
streams.sort(key=lambda s: -A[s[1]]); L = lambda s: sum(np.hypot(*(pos[a] - pos[b])) for a, b in zip(s, s[1:])) / 1000; print('km', round(sum(map(L, streams))), 'nearest home', min(np.hypot(*pos[i]) for i in nodes))
for s in streams[:14]: lo, la = back(*pos[s[0]]); print('mouth %.4f %.4f' % (lo, la), 'km', round(L(s), 1), 'km2', round(A[s[1]]), 'top', round(ground[s[-1]]))
np.save(DATA + '/pueblos/rios.npy', np.array([[k, *pos[i], lv[i], A[i]] for k, s in enumerate(streams) for i in s[::-1]]))
out = []
for s in streams:   # (from the spring down: x, y in tens of metres, the level in tenths of a metre, the size: root of the km2 it drains)
    v = []; px = py = pl = 0
    for i in s[::-1]:
        x, y, l = round(pos[i][0] / 10), round(pos[i][1] / 10), round(lv[i] * 10); v += [x - px, y - py, l - pl, round(MORE * (math.sqrt(max(A[i], MIN_KM2)) if not wet[i] else math.sqrt(A[s[1]])))]; px, py, pl = x, y, l
    out.append(v)
txt = '''// The rivers of the world (rivers.js). Baked by tools/earth/rivers.py: do not edit by hand.
// Where the real relief (MDT25, CC BY 4.0 scne.es, Instituto Geografico Nacional) drains, from %d km2 of catchment up.
// Each from its spring down to the sea or to the one it joins: x, y (tens of tiles), level of the water over the sea (tenths of a metre), each
// as the step from the one before, and the size (the square root of the km2 that drain into it there).
export const %s = [
%s];
''' % (MIN_KM2, 'AWAY_STREAMS' if AWAY else 'STREAMS', ',\n'.join('[' + ','.join(map(str, v)) + ']' for v in out))
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/world/' + ('awayrivers.js' if AWAY else 'riverdata.js')), 'w').write(txt); print(len(txt), 'bytes')
