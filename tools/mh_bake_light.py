"""mh_bake_light.py: the people's baked light (plan "personajes realistas", batch 1): per vertex of MakeHuman's base body, and
of the eyes and the teeth fitted on it, how much of the sky it does not see (ambient occlusion, 0 open) and the way it is
open to (the bent normal, as its offset from the vertex's own normal). Rays against the base body in its own A pose, with
the eyes and teeth in place: the eye sockets, the nostrils, the corners of the mouth, under the chin, the ears and the
armpits come out darker; the eyes under their lids; the teeth darker the further back.

Run with Blender's own Python, which has mathutils' BVHTree (no download, no numpy needed in the system's python), one at a
time and in the background:
  sh docs/planes/wf/blenderslot.sh nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup
     --python tools/mh_bake_light.py -- assets/mh/mh.bin.gz OUT.bin [rays]
Reads the pack (tools/mh_pack.py's mh.bin.gz), writes OUT.bin: 'MHL1', a JSON header {name: [offset, bytes]} and, per
vertex, 4 bytes: the occlusion (0..255) and the bent normal's offset x, y, z (int8, /127). Names: 'body' (the pack's
vertex order, D.nv: the helpers 0), 'p.high-poly' and 'p.teeth_base' (their proxy vertices). tools/mh_pack.py --light
OUT.bin puts them in the pack (blobs 'light.*').
"""
import gzip
import json
import math
import struct
import sys
import time

from mathutils import Vector
from mathutils.bvhtree import BVHTree

R_BODY = 2.0      # dm: what is further than this does not shade (20 cm: an armpit, under the chin; not a wall)
R_EYE = 0.6       # dm: the lids over an eye
EPS = 0.004       # dm: rays start this far out of the surface (0.4 mm)
TEETH_DEPTH = 0.45  # dm: from the front teeth to the back ones, dark (the mouth is shut in the base, so rays say nothing)


def read_pack(path):
    b = gzip.open(path).read()
    if b[:4] != b'MHP1':
        raise SystemExit('not a MakeHuman pack: ' + path)
    hl = struct.unpack('<I', b[4:8])[0]
    head = json.loads(b[8:8 + hl])
    start = 8 + hl

    def view(name, fmt):
        o, n = head['blobs'][name]
        size = struct.calcsize('<' + fmt)
        return struct.unpack('<%d%s' % (n // size, fmt), b[start + o:start + o + n])
    return head, view


def fit(head, view, pos, name):
    """A bound mesh's vertices on the base (as src/three/mh/shape.js fit): three base vertices by their weights, plus the
    offset scaled by the body's size along each axis."""
    P = next(p for p in head['proxies'] if p['name'] == name)
    k = 'p.%s.' % name
    refs, w16, o16 = view(k + 'refs', 'H'), view(k + 'w', 'h'), view(k + 'off', 'h')
    sc = []
    for ax, key in enumerate(('x_scale', 'y_scale', 'z_scale')):
        s = P['scale'].get(key)
        sc.append(abs(pos[s[0]][ax] - pos[s[1]][ax]) / s[2] if s else 1.0)
    out = []
    for i in range(P['nv']):
        p = [0.0, 0.0, 0.0]
        for j in range(3):
            r, w = refs[i * 3 + j], w16[i * 3 + j] / head['wq']
            for ax in range(3):
                p[ax] += w * pos[r][ax]
        out.append([p[ax] + o16[i * 3 + ax] * P['off'] * sc[ax] for ax in range(3)])
    rmap, idx = view(k + 'rmap', 'H'), view(k + 'idx', 'H')
    tris = [(rmap[idx[t]], rmap[idx[t + 1]], rmap[idx[t + 2]]) for t in range(0, len(idx), 3)]
    return out, tris


def normals(pts, tris):
    n = [[0.0, 0.0, 0.0] for _ in pts]
    for a, b, c in tris:
        u = [pts[b][k] - pts[a][k] for k in range(3)]
        v = [pts[c][k] - pts[a][k] for k in range(3)]
        x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        for i in (a, b, c):
            for k in range(3):
                n[i][k] += x[k]
    out = []
    for v in n:
        l = math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2)
        out.append([x / l for x in v] if l > 0 else None)
    return out


def outward(pts, nrm, used, centre):
    """Flip all the normals if most point in (a mesh wound the other way)."""
    s = 0.0
    for i in used:
        if nrm[i]:
            s += sum(nrm[i][k] * (pts[i][k] - centre[k]) for k in range(3))
    if s < 0:
        for i in used:
            if nrm[i]:
                nrm[i] = [-x for x in nrm[i]]


def directions(n):
    """n directions over the hemisphere round +z, cosine weighted (a spiral: even, no clumps)."""
    out, g = [], math.pi * (3 - math.sqrt(5))
    for i in range(n):
        r = math.sqrt((i + 0.5) / n)
        a = i * g
        out.append((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - r * r))))
    return out


def frame(nz, twist):
    a = Vector((1, 0, 0)) if abs(nz.x) < 0.9 else Vector((0, 1, 0))
    t = nz.cross(a).normalized()
    b = nz.cross(t)
    c, s = math.cos(twist), math.sin(twist)
    return t * c + b * s, b * c - t * s


def bake(tree, pts, nrm, todo, dirs, reach):
    """Per vertex: the occlusion (hits weighed by nearness) and the bent normal (the mean of the open ways)."""
    res = {}
    for i in todo:
        n = nrm[i]
        if not n:
            continue
        N = Vector(n)
        T, B = frame(N, (i * 2.399963) % (2 * math.pi))
        o = Vector(pts[i]) + N * EPS
        occ, bent = 0.0, Vector((0, 0, 0))
        for dx, dy, dz in dirs:
            d = T * dx + B * dy + N * dz
            hit = tree.ray_cast(o, d, reach)
            w = 0.0
            if hit[0] is not None:
                t = hit[3] / reach
                w = 1 - t * t
            occ += w
            bent += d * (1 - w)
        occ /= len(dirs)
        if bent.length > 1e-6:
            bent.normalize()
        else:
            bent = N.copy()
        res[i] = (occ, bent - N)
    return res


def pack(res, count):
    out = bytearray(count * 4)
    q = lambda x: max(-127, min(127, int(round(x * 127)))) & 255
    for i, (occ, d) in res.items():
        out[i * 4] = max(0, min(255, int(round(occ * 255))))
        out[i * 4 + 1], out[i * 4 + 2], out[i * 4 + 3] = q(d.x), q(d.y), q(d.z)
    return bytes(out)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    src, dst = argv[0], argv[1]
    rays = int(argv[2]) if len(argv) > 2 else 96
    t0 = time.time()
    head, view = read_pack(src)
    q = view('pos', 'h')
    pos = [[q[i * 3 + k] / head['posq'] for k in range(3)] for i in range(head['nv'])]
    rm, ix = view('body.rmap', 'H'), view('body.idx', 'H')
    btris = [(rm[ix[t]], rm[ix[t + 1]], rm[ix[t + 2]]) for t in range(0, len(ix), 3)]
    eyes, etris = fit(head, view, pos, 'high-poly')
    teeth, ttris = fit(head, view, pos, 'teeth_base')
    # One tree of everything: the body, then the eyes, then the teeth
    allp = pos + eyes + teeth
    ne, nt = len(pos), len(pos) + len(eyes)
    polys = btris + [(a + ne, b + ne, c + ne) for a, b, c in etris] + [(a + nt, b + nt, c + nt) for a, b, c in ttris]
    tree = BVHTree.FromPolygons([Vector(p) for p in allp], polys, epsilon=0.0)
    used = sorted({i for t in btris for i in t})
    nb = normals(pos, btris)
    cb = [sum(pos[i][k] for i in used) / len(used) for k in range(3)]
    outward(pos, nb, used, cb)
    dirs = directions(rays)
    body = bake(tree, pos, nb, used, dirs, R_BODY)
    print('body: %d vertices, %.1f s' % (len(body), time.time() - t0), flush=True)
    # (the eyes: each ball's normals out from its own centre)
    ne_ = normals(eyes, etris)
    for side in (1, -1):
        ids = [i for i in range(len(eyes)) if (eyes[i][0] > 0) == (side > 0)]
        if ids:
            outward(eyes, ne_, ids, [sum(eyes[i][k] for i in ids) / len(ids) for k in range(3)])
    eye = bake(tree, eyes, ne_, range(len(eyes)), dirs, R_EYE)
    print('eyes: %d vertices, %.1f s' % (len(eye), time.time() - t0), flush=True)
    # (the teeth: the base's mouth is shut, so the rays would find the lips everywhere. Darker the further back from the
    # front teeth, and in the gaps between them (their own rays, the teeth only, near))
    nt_ = normals(teeth, ttris)
    outward(teeth, nt_, range(len(teeth)), [sum(p[k] for p in teeth) / len(teeth) for k in range(3)])
    tt = BVHTree.FromPolygons([Vector(p) for p in teeth], ttris, epsilon=0.0)
    own = bake(tt, teeth, nt_, range(len(teeth)), dirs, 0.15)
    zf = max(p[2] for p in teeth)
    tooth = {}
    for i, (occ, d) in own.items():
        back = min(1.0, max(0.0, (zf - teeth[i][2]) / TEETH_DEPTH))
        tooth[i] = (min(1.0, 1 - (1 - occ) * (1 - 0.85 * back)), d)
    print('teeth: %d vertices, %.1f s' % (len(tooth), time.time() - t0), flush=True)
    blobs = [('body', pack(body, head['nv'])), ('p.high-poly', pack(eye, len(eyes))), ('p.teeth_base', pack(tooth, len(teeth)))]
    index, parts, at = {}, [], 0
    for name, data in blobs:
        index[name] = [at, len(data)]
        parts.append(data)
        at += len(data)
    hj = json.dumps({'version': 1, 'rays': rays, 'reach': R_BODY, 'blobs': index}, sort_keys=True).encode('utf-8')
    hj += b' ' * ((-len(hj)) % 4)
    with open(dst, 'wb') as fh:
        fh.write(b'MHL1' + struct.pack('<I', len(hj)) + hj + b''.join(parts))
    mean = sum(o for o, _ in body.values()) / max(1, len(body))
    print('wrote %s: body mean occlusion %.3f, %.1f s' % (dst, mean, time.time() - t0), flush=True)


main()
