"""The premises of Madrigal de la Vera: what trade there is at each number of its streets (a private list, one a line: 'kind | street | number or reference'; from
the town hall's own guide of shops and other public facts; no name of anybody's), put at the real house by the Catastro's reference of that
address, in src/premises.js. Only the trade and where its door is are kept.
Run: LAND=away python tools/towns/locals.py <madrigal-datos> <madrigal-locales>"""
import os, sys, glob, pickle, re, collections
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + '/../earth'); from region import fromUtm, CITY
D, F = sys.argv[1:3]; B, CELL = 2048, 64; NC = B // CELL
# the addresses: street → [(number, reference, x, y)]
s = open(glob.glob(D + '/AD/*AD.10114.gml')[0], encoding='latin1').read(); names = {}; A = collections.defaultdict(list)
for x in s.split('<AD:ThoroughfareName ')[1:]:
    k = re.search(r'gml:id="ES\.SDGC\.TN\.10\.114\.(\d+)"', x); n = re.search(r'<GN:text>([^<]*)', x)
    if k and n: names[k[1]] = n[1].strip()
for x in s.split('<AD:Address ')[1:]:
    r = re.search(r'localId>10\.114\.(\d+)\.([^.<]*)\.([0-9A-Z]{14})<', x); p = re.search(r'<gml:pos>([\d.]+) ([\d.]+)', x)
    if r:
        u, v = fromUtm(np.array([float(p[1])]), np.array([float(p[2])]), -3); A[names.get(r[1], '?').split(' ', 1)[-1]].append((r[2], r[3], u[0] - CITY[0], v[0] - CITY[1]))
num = lambda q: int(re.match(r'\d*', q)[0] or 0)
want = []; bad = []
for l in open(F + '/locales.txt'):
    if l.startswith('#') or not l.strip(): continue
    kind, street, n = [a.strip() for a in l.split('|')[:3]]; L = A.get(street, []); hit = [a for a in L if a[0] == n] or [a for a in L if num(a[0]) == num(n) and num(n)] 
    if len(n) == 7: hit = [a for S in A.values() for a in S if a[1].startswith(n)]   # (by the Catastro's reference)
    if not hit and num(n): hit = sorted((a for a in L if num(a[0]) and num(a[0]) % 2 == num(n) % 2), key=lambda a: abs(num(a[0]) - num(n)))[:1]; print('near:', kind, street, n, '→', hit and hit[0][0])
    if hit: want.append((kind, hit[0][1], hit[0][2], hit[0][3], street, n))
    else: bad.append(l.strip())
bu = open(D + '/BU/A.ES.SDGC.BU.10114.building.gml', encoding='latin1').read(); C = {}; refs = {w[1] for w in want}
for x in re.split(r'<gml:featureMember>', bu)[1:]:
    r = re.search(r'<base:localId>([0-9A-Z]{14})<', x)
    if not r or r[1] not in refs: continue
    p = max((np.array(q.split(), float).reshape(-1, 2) for q in re.findall(r'<gml:posList[^>]*>([^<]*)', x)), key=len); u, v = fromUtm(p[:, 0], p[:, 1], -3); C[r[1]] = np.stack([u - CITY[0], v - CITY[1]], 1)
houses = collections.defaultdict(list)   # reference → [(game's number, its walls)]
every = []
for f in glob.glob(D + '/pueblos/bloques/*.pk'):
    bi, bj = map(int, os.path.basename(f).split('.')[0].split('_')); mine = pickle.load(open(f, 'rb'))[1]; idx = collections.defaultdict(list)
    for h in mine: c = np.mean([p[1][0][0] for p in h[3]], 0) / 10; idx[bi * NC + min(NC - 1, int((c[0] - bi * B) // CELL)), bj * NC + min(NC - 1, int((c[1] - bj * B) // CELL))].append(h)
    for (ci, cj), L in idx.items():
        for n, h in enumerate(L): every.append((f'{ci},{cj}/{n}', max(h[3], key=lambda p: len(p[1][0]))[1][0] / 10))
for i, big in every:
    best = None
    for r, P in C.items():
        if abs(P[:, 0].mean() - big[:, 0].mean()) > 80 or abs(P[:, 1].mean() - big[:, 1].mean()) > 80: continue
        k = sum(min(np.hypot(*(P - q).T)) < 0.5 for q in big) / len(big)
        if best is None or k > best[0]: best = (k, r)
    if best and best[0] > 0.6: houses[best[1]].append((i, big))
out = collections.defaultdict(list)
for kind, r, x, y, street, n in want:
    L = houses.get(r)
    if not L: L = [(i, b) for i, b in every if min(np.hypot(b[:, 0] - x, b[:, 1] - y)) < 35]; print('no house of its own:', kind, street, n, r, '→', len(L), 'near')
    if not L: bad.append(f'{kind} {street} {n}'); continue
    i = min(L, key=lambda h: min(np.hypot(h[1][:, 0] - x, h[1][:, 1] - y)))[0]; out[i] += [f'{kind} {x:.1f} {y:.1f}']
with open(HERE + '/../../src/premises.js', 'w') as o:
    o.write("""// The premises of the real houses of Madrigal de la Vera (made by tools/towns/locals.py; read by citylook.js): by its house (city.js: 'cell x,cell
// y/which'), what trade there is in it and where its door is, in metres from the city's middle ('kind x y', one after another)
export const PREMISES = {
""")
    for i in sorted(out): o.write(f"  '{i}': '{' '.join(out[i])}',\n")
    o.write('};\n')
print(len(want), 'listed;', sum(map(len, out.values())), 'in', len(out), 'houses; lost:', bad)
