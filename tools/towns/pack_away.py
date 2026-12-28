"""The blocks of the other land (tools/earth/region.py AWAY) put beside those there are, without touching these: its files in assets/towns, and its numbers
in src/world/townindex.js. What pack.py does for the land round the village. Run it again after pack.py: LAND=away python tools/towns/pack_away.py <data>"""
import os, sys, glob, pickle, struct, hashlib, collections, re, json
HERE = os.path.dirname(os.path.abspath(__file__)); D = sys.argv[1] + '/pueblos'; ROOT = os.path.join(HERE, '..', '..'); A = ROOT + '/assets/towns'; IX = ROOT + '/src/world/townindex.js'
B = [c for c in range(35, 126) if c != 92]; s = open(IX).read(); V0 = re.search(r"TOWNS_V = '([0-9a-f]+)", s)[1]; REG = json.loads(re.search(r'REGIONS = (\[[^\]]*\])', s)[1]); m = re.search(r"URBAN0 = (\d+), URBAN = '((?:[^'\\]|\\.)*)'", s); v = int(m[1]); q = [B.index(c) for c in m[2].replace("\\'", "'").encode()]; U = []; k = 0
while k < len(q):   # (as pack.py writes them)
    if q[k] < 89: v += q[k]; k += 1
    else: v += q[k + 1] * 8100 + q[k + 2] * 90 + q[k + 3]; k += 4
    U.append(v)
away = lambda i, j: i >= 32 and j >= 26
if len(sys.argv) > 2: print(len(U), U[:3], U[-3:]); sys.exit()
sys.path.insert(0, HERE + '/../earth'); from region import CITY; n = re.search(r"NEAR = \{ x: (-?\d+), y: (-?\d+), w: (\d+), h: (\d+), step: (\d+)", open(ROOT + '/src/world/awaydata.js').read()); x0, y0, w, h, st = map(int, n.groups()); x0 -= CITY[0]; y0 -= CITY[1]; x1, y1 = x0 + w * st, y0 + h * st
R = collections.defaultdict(dict); H = hashlib.sha1(); n = [0, 0, 0]; REG = {(r // 1024 - 512, r % 1024 - 512) for r in REG}; REG = {r for r in REG if not away(r[0] * 4, r[1] * 4)}
for f in glob.glob(A + '/*/*.bin'):
    i, j = map(int, os.path.basename(f)[:-4].split('_')); g = 4 if f.split('/')[-2] == 'land' else 1
    if away(i * g, j * g): os.remove(f)
for f in sorted(glob.glob(D + '/horno/*.bin')):
    i, j = map(int, os.path.basename(f)[:-4].split('_'))
    if i * 2048 < x0 or j * 2048 < y0 or (i + 1) * 2048 > x1 + 2048 or (j + 1) * 2048 > y1 + 2048: continue
    b = open(f, 'rb').read(); k = struct.unpack('<I', b[4:8])[0]; land, rest = b[8:8 + k], b[8 + k:]; H.update(b); has = len(rest) > 3
    if has: open(f'{A}/houses/{i}_{j}.bin', 'wb').write(rest); n[1] += len(rest); n[2] += 1
    R[i // 4, j // 4][(j % 4) * 4 + i % 4] = bytes([has]) + land
assert all(away(i * 4, j * 4) for i, j in R), sorted(R)
for (i, j), c in R.items():
    o = 68; head = []; body = b''
    for q in range(16): head.append(o); body += c.get(q, b''); o += len(c.get(q, b''))
    z = struct.pack('<17I', *head, o) + body; open(f'{A}/land/{i}_{j}.bin', 'wb').write(z); n[0] += len(z)
# (between the two lands, a few squares where nobody goes, far west: a step has room for no more)
ch = lambda v: chr(B[v]); X = [(u % 4096 - 2048, u // 4096 - 2048) for u in sorted(set(U))]; V = sorted({(y + 2048) * 4096 + x + 2048 for x, y in [c for c in X if c[0] > -2048 and not away(c[0] // 32, c[1] // 32)] + list(pickle.load(open(D + '/urban.pk', 'rb')))} | {(y + 2048) * 4096 for y in range(384, 1200, 96)}); p = V[0]; t = ''
for v in V: d = v - p; p = v; t += ch(d) if d < 89 else ch(89) + ch(d // 8100) + ch(d // 90 % 90) + ch(d % 90)
s = re.sub(r"TOWNS_V = '[^']*'", lambda _: f"TOWNS_V = '{V0}-{H.hexdigest()[:6]}'", s); s = re.sub(r'REGIONS = \[[^\]]*\]', lambda _: 'REGIONS = ' + json.dumps(sorted((i + 512) * 1024 + j + 512 for i, j in REG | set(R)), separators=(',', ':')), s)
s = s.replace(m[0], f"URBAN0 = {V[0]}, URBAN = '" + t.replace("'", "\\'") + "'"); open(IX, 'w').write(s); print(len(R), 'regions', n[0], 'bytes;', n[2], 'blocks with houses', n[1], 'bytes; urban', len(U), '->', len(V))
