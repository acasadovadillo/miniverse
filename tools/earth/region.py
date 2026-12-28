"""The plane of the game in numpy, and the real ground on it. For the other scripts of this folder.
Heights: Modelo Digital del Terreno MDT25, Instituto Geografico Nacional (CC BY 4.0 scne.es), whole metres every 25 m, smoothed back:
  on the plain, where a step of a metre would show as a terrace, over some 60 m; on the slopes, hardly at all.
The land outside it (over 66 km from home) and the sea bed: earthdata.js (ETOPO 2022), as before."""
import os, sys, math
import numpy as np
RAD = math.pi / 180; R = 6371008.8; SS = R * .9945; un = lambda p: p / np.sqrt((p * p).sum(-1, keepdims=True))
HLON, HLAT = 0.165365, 40.134417
ball = lambda lon, lat: (lambda a, b: np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], -1))(np.asarray(lon) * RAD, np.asarray(lat) * RAD)
C = un(np.array([0.763873103, -0.040032893, 0.64412363])); _l = math.hypot(C[0], C[1]); E = np.array([-C[1] / _l, C[0] / _l, 0]); Dn = np.array([C[2] * E[1], -C[2] * E[0], C[1] * E[0] - C[0] * E[1]])
V = ball(HLON, HLAT); ts = lambda p: np.stack([(p @ E) / (p @ C) * SS, (p @ Dn) / (p @ C) * SS], -1)
_q = un(np.array([-V[2] * V[0], -V[2] * V[1], 1 - V[2] ** 2])); _w, _t = V @ C, _q @ C; _n = un(np.array([_q @ E * _w - V @ E * _t, _q @ Dn * _w - V @ Dn * _t])); NA = un(np.array([.8729, -.4879]))
c, s = _n @ NA, _n[0] * NA[1] - _n[1] * NA[0]; hu, hv = ts(V); X, Y = -(c * hu - s * hv), -(s * hu + c * hv)
def to(lon, lat): u = ts(ball(lon, lat)); return c * u[..., 0] - s * u[..., 1] + X, s * u[..., 0] + c * u[..., 1] + Y
def back(x, y):
    x, y = np.asarray(x, float), np.asarray(y, float); a, b = (c * (x - X) + s * (y - Y)) / SS, (c * (y - Y) - s * (x - X)) / SS; p = un(C + E * a[..., None] + Dn * b[..., None])
    return np.arctan2(p[..., 1], p[..., 0]) / RAD, np.arctan2(p[..., 2], np.hypot(p[..., 0], p[..., 1])) / RAD
def lonlat(e, n, l0=-3):   # (from UTM; l0: the zone's middle)
    e, n = np.asarray(e, float), np.asarray(n, float); a = 6378137.0; f = 1 / 298.257222101; k = .9996; e2 = f * (2 - f); ep = e2 / (1 - e2); M = n / k; mu = M / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256)); e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    p = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * np.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * np.sin(4 * mu) + 151 * e1 ** 3 / 96 * np.sin(6 * mu) + 1097 * e1 ** 4 / 512 * np.sin(8 * mu)
    C1 = ep * np.cos(p) ** 2; T = np.tan(p) ** 2; q = 1 - e2 * np.sin(p) ** 2; N = a / np.sqrt(q); r = a * (1 - e2) / q ** 1.5; d = (e - 5e5) / (N * k)
    lat = p - N * np.tan(p) / r * (d * d / 2 - (5 + 3 * T + 10 * C1 - 4 * C1 * C1 - 9 * ep) * d ** 4 / 24 + (61 + 90 * T + 298 * C1 + 45 * T * T - 252 * ep - 3 * C1 * C1) * d ** 6 / 720)
    return l0 + (d - (1 + 2 * T + C1) * d ** 3 / 6 + (5 - 2 * C1 + 28 * T - 3 * C1 * C1 + 8 * ep + 24 * T * T) * d ** 5 / 120) / np.cos(p) / RAD, lat / RAD
def utm(lon, lat, l0=-3):
    a = 6378137.0; f = 1 / 298.257222101; k = .9996; e2 = f * (2 - f); ep = e2 / (1 - e2); p = np.asarray(lat) * RAD; A = (np.asarray(lon) - l0) * RAD * np.cos(p); N = a / np.sqrt(1 - e2 * np.sin(p) ** 2); T = np.tan(p) ** 2; K = ep * np.cos(p) ** 2
    M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * np.sin(2 * p) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * np.sin(4 * p) - 35 * e2 ** 3 / 3072 * np.sin(6 * p))
    return 5e5 + k * N * (A + (1 - T + K) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * K - 58 * ep) * A ** 5 / 120), k * (M + N * np.tan(p) * (A * A / 2 + (5 - T + 9 * K + 4 * K * K) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * K - 330 * ep) * A ** 6 / 720))
def fromUtm(e, n, l0=-3): return to(*lonlat(e, n, l0))
CITY = tuple(int(round(float(v))) for v in to(-0.0376, 39.9860))   # the frame of the houses: local metres are tiles from here (src/world/city.js CITY)
E0, N0, CELL, NE, NN = 700000, 4535000, 25, 139800, 159800
# The other land of the world: Madrigal de la Vera, 468 km off, which the game keeps in a corner of its plane (src/world/sheets.js AWAY, the same
# numbers). With LAND=away in the environment all of these scripts work on it: the same plane, shifted, and its own relief (mosaic.py)
AWAY = os.environ.get('LAND') == 'away'; SHIFT = (267264, 477184)
if AWAY:
    _to, _back = to, back; E0, N0, CELL, NE, NN = 288000, 4466000, 5, 19800, 27800
    def to(lon, lat): x, y = _to(lon, lat); return x + SHIFT[0], y + SHIFT[1]
    def back(x, y): return _back(np.asarray(x, float) - SHIFT[0], np.asarray(y, float) - SHIFT[1])
def blur(A, sig):
    r = int(sig * 3 + .5); k = np.exp(-.5 * (np.arange(-r, r + 1) / sig) ** 2); k = (k / k.sum()).astype(np.float32); P = np.pad(A, r, mode='edge'); T = sum(k[i] * P[i:i + A.shape[0], :] for i in range(2 * r + 1)); return sum(k[i] * T[:, i:i + A.shape[1]] for i in range(2 * r + 1))
# (a table of heights A by UTM, its corner (e0, n0) and its cell, asked at tiles x, y: bilinear)
def sample(A, e0, n0, cell, x, y):
    e, n = utm(*back(x, y)); a, b = (e - e0) / cell - .5, (n0 - n) / cell - .5; i, j = np.clip(np.floor(a).astype(int), 0, A.shape[1] - 2), np.clip(np.floor(b).astype(int), 0, A.shape[0] - 2); u, v = np.clip(a - i, 0, 1), np.clip(b - j, 0, 1)
    if (a < -1).any() or (b < -1).any() or (a > A.shape[1]).any() or (b > A.shape[0]).any(): print('!! past the data')
    return (A[j, i] * (1 - u) + A[j, i + 1] * u) * (1 - v) + (A[j + 1, i] * (1 - u) + A[j + 1, i + 1] * u) * v
class Ground:
    def __init__(g, data):
        g.raw = np.load(data + '/pueblos/relief.npy'); f = data + '/pueblos/suave.npy'
        if os.path.exists(f): g.H, g.sea = np.load(f), np.load(data + '/pueblos/mar.npy'); return
        A = g.raw.astype(np.float32); A[A < -9] = 0
        # the sea: the zeros joined to the open sea (the pools and marshes behind the beach are 1, or zeros of their own)
        z = g.raw <= 0; runs = []; owner = {}
        for row in range(len(z)): d = np.flatnonzero(np.diff(np.concatenate(([0], z[row].view(np.int8), [0])))); runs.append(d.reshape(-1, 2))
        lab = np.zeros(z.shape, bool); done = [np.zeros(len(r), bool) for r in runs]; st = [(row, len(r) - 1) for row, r in enumerate(runs) if len(r) and r[-1, 1] == z.shape[1]]
        while st:
            row, k = st.pop()
            if done[row][k]: continue
            done[row][k] = True; a, b = runs[row][k]; lab[row, a:b] = True
            for o in (row - 1, row + 1):
                if 0 <= o < len(runs): st += [(o, q) for q in np.flatnonzero((runs[o][:, 0] < b) & (runs[o][:, 1] > a) & ~done[o])]
        g.sea = lab
        land = (~lab).astype(np.float32); K = 25 / CELL; s1, w1 = blur(A * land, 2.4 * K), blur(land, 2.4 * K); far = s1 / np.maximum(w1, .02); s0, w0 = blur(A * land, .7 * K), blur(land, .7 * K); near = s0 / np.maximum(w0, .02)
        gy, gx = np.gradient(far, CELL); t = np.clip((np.hypot(gx, gy) - .02) / .06, 0, 1); g.H = np.where(lab, 0, far * (1 - t) + near * t).astype(np.float32); np.save(f, g.H); np.save(data + '/pueblos/mar.npy', g.sea)
    def at(g, x, y, A=None):   # (bilinear, of the smoothed land)
        A = g.H if A is None else A; e, n = utm(*back(x, y)); a, b = (e - E0) / CELL - .5, (N0 - n) / CELL - .5; i, j = np.clip(np.floor(a).astype(int), 0, A.shape[1] - 2), np.clip(np.floor(b).astype(int), 0, A.shape[0] - 2); u, v = np.clip(a - i, 0, 1), np.clip(b - j, 0, 1)
        return (A[j, i] * (1 - u) + A[j, i + 1] * u) * (1 - v) + (A[j + 1, i] * (1 - u) + A[j + 1, i + 1] * u) * v
    def inside(g, x, y): e, n = utm(*back(x, y)); return (e > E0 + 100) & (e < E0 + NE) & (n < N0 - 100) & (n > N0 - NN)
if __name__ == '__main__':
    g = Ground(sys.argv[1]); print('CITY', CITY, 'sea km2', g.sea.sum() * 625 / 1e6)
    for nm, lo, la in (('Penyagolosa', -.3506, 40.2233), ('Morella', -.1014, 40.6186), ('Castello', -.0376, 39.9864), ('Torre', .165365, 40.134417)): x, y = to(lo, la); print(nm, x, y, g.at(x, y))
    x, y = np.random.uniform(-6e4, 6e4, (2, 1000)); e, n = utm(*back(x, y)); a, b = fromUtm(e, n); print('there and back, m', np.hypot(a - x, b - y).max())
