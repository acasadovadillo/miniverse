"""The fronts of the real houses of Madrigal de la Vera: what was noted down of each (looking at its picture, by its reference) put by its number in
the game (src/city.js: 'cell x,cell y/which'), in src/madrigal.js. No picture is kept nor published, only what the front is like.
Run: LAND=away python tools/towns/fronts.py <madrigal-datos> <madrigal-fachadas>"""
import os, sys, glob, pickle, re, json, collections
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + '/../earth'); from region import fromUtm, CITY
D, F = sys.argv[1:3]; B, CELL = 2048, 64; NC = B // CELL
order = json.load(open(F + '/orden.json')); notes = {}
for l in open(F + '/notas.txt'):
    a = l.split()
    if a: notes[order[int(a[0])][0]] = a[1] + a[2] + a[3] + a[4] + re.sub('[A-Z]+$', lambda m: '/' + m[0], ''.join(a[5:]))
bu = open(D + '/BU/A.ES.SDGC.BU.10114.building.gml', encoding='latin1').read(); C = {}
for x in re.split(r'<gml:featureMember>', bu)[1:]:
    r = re.search(r'<base:localId>([0-9A-Z]{14})<', x)
    if not r or r[1] not in notes: continue
    p = max((np.array(q.split(), float).reshape(-1, 2) for q in re.findall(r'<gml:posList[^>]*>([^<]*)', x)), key=len); u, v = fromUtm(p[:, 0], p[:, 1], -3); C[r[1]] = np.stack([u - CITY[0], v - CITY[1]], 1)
inside = lambda P, x, y: sum((P[i][1] > y) != (P[i - 1][1] > y) and x < (P[i - 1][0] - P[i][0]) * (y - P[i][1]) / (P[i - 1][1] - P[i][1]) + P[i][0] for i in range(len(P))) % 2
out = {}; lost = set(C)
for f in glob.glob(D + '/pueblos/bloques/*.pk'):
    bi, bj = map(int, os.path.basename(f).split('.')[0].split('_')); mine = pickle.load(open(f, 'rb'))[1]; idx = collections.defaultdict(list)
    for h in mine: c = np.mean([p[1][0][0] for p in h[3]], 0) / 10; idx[bi * NC + min(NC - 1, int((c[0] - bi * B) // CELL)), bj * NC + min(NC - 1, int((c[1] - bj * B) // CELL))].append(h)
    for (ci, cj), L in idx.items():
        for n, h in enumerate(L):
            big = max(h[3], key=lambda p: len(p[1][0]))[1][0] / 10; best = None
            for r, P in C.items():
                if abs(P[:, 0].mean() - big[:, 0].mean()) > 60 or abs(P[:, 1].mean() - big[:, 1].mean()) > 60: continue
                k = sum(min(np.hypot(*(P - q).T)) < 0.5 for q in big) / len(big)
                if best is None or k > best[0]: best = (k, r)
            if best and best[0] > 0.6: out[f'{ci},{cj}/{n}'] = notes[best[1]]; lost.discard(best[1])
cells = collections.defaultdict(dict)
for k, v in out.items(): c, n = k.split('/'); cells[c][int(n)] = v
with open(HERE + '/../../src/madrigal.js', 'w') as o:
    o.write("""// What the fronts of the real houses of the main streets of Madrigal de la Vera are like, one by one (made by tools/towns/fronts.py; read by citylook.js).
// By cell and house (city.js: 'cell x,cell y': 'number code number code…'). A code: its wall (p plastered, t timber frame whitewashed, a timber frame
// and adobe, k brick, s stone), its colour, its foot, its door, what each floor from the first one up has (- nothing, i an iron balcony at each
// window, l a long one, w a gallery of wood, t a terrace set in), and after a / what else (A an arcade, G granite round the windows, O colour, S a shop)
export const FRONTS = {
""")
    for c in sorted(cells): o.write(f"  '{c}': '" + ' '.join(f'{n} {v}' for n, v in sorted(cells[c].items())) + "',\n")
    o.write('};\n')
print(len(notes), 'noted;', len(C), 'found in the map;', len(out), 'in the game; lost:', sorted(lost))
