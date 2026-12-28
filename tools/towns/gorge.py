"""Bakes src/world/gorgedata.js: the ground of the Alardos gorge by the old bridge of Madrigal de la Vera, a point every 5 m, from the MDT05 of the Instituto Geografico Nacional (CC BY 4.0 scne.es); and
puts that stretch of its river (src/world/awayrivers.js) and of the edge of the municipality (awaydata.js LINE) where they are used by src/world/gorge.js.
Run once, after tools/earth/rivers.py and away.py: LAND=away python tools/towns/gorge.py <madrigal-datos>"""
import os, sys, json
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + '/../earth'); from region import *; from mosaic import tif
D = sys.argv[1]; W = HERE + '/../../src/world/'; C = np.array(CITY)
A = np.vstack([tif(D + '/relieve/b5.tif', 4000, 2800), tif(D + '/relieve/a5.tif', 4000, 2800)]).astype(np.float64)
K = np.array([1, 2, 1]) / 4; _e, _n = utm(*back(np.array([76650.]) + C[0], np.array([68780.]) + C[1])); I0, J0 = int((_e[0] - 288000) / 5) - 200, int((4466000 - _n[0]) / 5) - 200
A = np.apply_along_axis(lambda r: np.convolve(r, K, 'same'), 1, A[J0:J0 + 400, I0:I0 + 400]); A = np.apply_along_axis(lambda r: np.convolve(r, K, 'same'), 0, A)   # (whole metres: smoothed a little)
def H(x, y):
    e, n = utm(*back(np.asarray(x, float) + C[0], np.asarray(y, float) + C[1])); c = (e - 288000) / 5 - .5 - I0; r = (4466000 - n) / 5 - .5 - J0
    i, j = np.floor(c).astype(int), np.floor(r).astype(int); s, t = c - i, r - j; return A[j, i] * (1 - s) * (1 - t) + A[j, i + 1] * s * (1 - t) + A[j + 1, i] * (1 - s) * t + A[j + 1, i + 1] * s * t
X, Y, NX, NY, ST = 76480, 68560, 69, 91, 5
g, h = np.meshgrid(X + np.arange(NX) * ST, Y + np.arange(NY) * ST); Z = np.round((H(g, h) - 350) * 10).astype(int); assert Z.min() >= 0, Z.min()
ALPH = ''.join(chr(v) for v in range(35, 126) if v != 92); out = []; p = 0
for v in Z.ravel().tolist(): d = v - p; out.append(ALPH[d + 43] if -43 <= d <= 44 else ALPH[89] + ALPH[v // 90] + ALPH[v % 90]); p = v
open(W + 'gorgedata.js', 'w').write("""// The ground of the Alardos gorge by the old bridge of Madrigal de la Vera (gorge.js), a point every step metres: tenths of a metre over %d m, as awaydata.js. Baked by tools/towns/gorge.py from the MDT05 of the
// Instituto Geografico Nacional, CC BY 4.0 scne.es: do not edit by hand. x, y: from the city's middle (city.js CITY).
export const GORGE = { x: %d, y: %d, w: %d, h: %d, step: %d, from: %d, z: '%s' };
""" % (350, X, Y, NX, NY, ST, 350, ''.join(out).replace("'", "\\'")))
# the river: down its true course, that of the edge of the municipality, with its level by the ground
f = W + 'awayrivers.js'; s = open(f).read(); i, j = s.index('= [') + 3, s.rindex(']'); L = json.loads('[' + s[i:j].strip().rstrip(',') + ']'); q = np.array(L[1]).reshape(-1, 4); P = np.cumsum(q[:, :3], 0); xy = P[:, :2] * 10 - C
a, b = (int(np.hypot(*(xy - w).T).argmin()) for w in ((76975, 68222), (76315, 69062)))
if b - a < 6:
    way = [(76897, 68436), (76810, 68453), (76736, 68467), (76693, 68521), (76716, 68600), (76728, 68680), (76722, 68760), (76682, 68842), (76655, 68874), (76628, 68893), (76599, 68916), (76560, 68932), (76480, 68950), (76381, 68976)]
    lv = []; top = P[a, 2] / 10
    for x, y in way: k = np.arange(-15, 16, 5); u, v = np.meshgrid(x + k, y + k); top = min(top, H(u, v).min() + .3); lv.append(top)
    lv[7:11] = [363.1, 363, 363, 363]; lv[11:] = [min(v, 361.4 - n * .6) for n, v in enumerate(lv[11:])]; print([round(float(v), 1) for v in lv])
    R = np.vstack([np.c_[P[:a + 1], q[:a + 1, 3]], [[(x + C[0]) / 10, (y + C[1]) / 10, l * 10, 15] for (x, y), l in zip(way, lv)], np.c_[P[b:], q[b:, 3]]]); R = np.round(R, 1); d = np.vstack([R[:1, :3], np.diff(R[:, :3], axis=0)])
    L[1] = [float(v) if v % 1 else int(v) for r, k in zip(np.round(d, 1), R[:, 3]) for v in (*r, k)]
    open(f, 'w').write(s[:i] + '\n' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in L) + '\n' + s[j:])
# the edge: past the far bank, so that the bridge can be crossed and the pool swum
f = W + 'awaydata.js'; s = open(f).read(); i = s.index('LINE = ') + 7; j = s.index(';', i); l = np.array(json.loads(s[i:j])).reshape(-1, 2); m = l - C; a, b = (int(np.hypot(*(m - w).T).argmin()) for w in ((76727, 68737), (76569, 68928)))
if b - a < 4:
    l = np.vstack([l[:a + 1], np.array([(76752, 68800), (76740, 68862), (76690, 68912), (76668, 68950), (76640, 68978), (76596, 68974), (76572, 68944)]) + C, l[b + 1:]])
    open(f, 'w').write(s[:i] + '[' + ','.join(str(int(round(v))) for v in l.ravel()) + ']' + s[j:])
