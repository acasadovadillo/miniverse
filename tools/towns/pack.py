"""The game's files from bake.py's: assets/towns/land/<I>_<J>.bin, the ground, the land and the ways of 4 x 4 blocks (17 offsets, and the blocks: one byte,
has it houses?, and what bake.py wrote), assets/towns/houses/<i>_<j>.bin, a block's lamps, trees and houses, and src/world/townindex.js.
Run: python tools/towns/pack.py <data folder>"""
import os, sys, glob, pickle, struct, hashlib, shutil, collections
D = sys.argv[1] + '/pueblos'; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); A = ROOT + '/assets/towns'
for d in ('land', 'houses'): shutil.rmtree(f'{A}/{d}', ignore_errors=True); os.makedirs(f'{A}/{d}')
R = collections.defaultdict(dict); H = hashlib.sha1(); n = [0, 0, 0]
for f in sorted(glob.glob(D + '/horno/*.bin')):
    i, j = map(int, os.path.basename(f)[:-4].split('_')); b = open(f, 'rb').read(); k = struct.unpack('<I', b[4:8])[0]; land, rest = b[8:8 + k], b[8 + k:]; H.update(b); has = len(rest) > 3
    if has: open(f'{A}/houses/{i}_{j}.bin', 'wb').write(rest); n[1] += len(rest); n[2] += 1
    R[i // 4, j // 4][(j % 4) * 4 + i % 4] = bytes([has]) + land
for (i, j), c in R.items():
    o = 68; head = []; body = b''
    for q in range(16): head.append(o); body += c.get(q, b''); o += len(c.get(q, b''))
    s = struct.pack('<17I', *head, o) + body; open(f'{A}/land/{i}_{j}.bin', 'wb').write(s); n[0] += len(s)
B = [c for c in range(35, 126) if c != 92]; ch = lambda v: chr(B[v]); s = ''; V = sorted((y + 2048) * 4096 + x + 2048 for x, y in pickle.load(open(D + '/urban.pk', 'rb'))); p = V[0]
for v in V: d = v - p; p = v; s += ch(d) if d < 89 else ch(89) + ch(d // 8100) + ch(d // 90 % 90) + ch(d % 90)
open(ROOT + '/src/world/townindex.js', 'w').write("// Which files of the towns there are (city.js), made by tools/towns/pack.py: the numbers of the regions, their version, and where on all the\n// land there is a town. Derived work of data of the Direccion General del Catastro and of the Instituto Geografico Nacional (CC BY 4.0 scne.es).\n" + f"export const TOWNS_V = '{H.hexdigest()[:8]}';\nexport const REGIONS = [{','.join(str((i + 512) * 1024 + j + 512) for i, j in sorted(R))}];\nexport const URBAN0 = {V[0]}, URBAN = '{s.replace(chr(39), chr(92) + chr(39))}';\n")
print(len(R), 'regions', n[0], 'bytes;', n[2], 'blocks with houses', n[1], 'bytes; index', os.path.getsize(ROOT + '/src/world/townindex.js'))
