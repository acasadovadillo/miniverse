"""clothes.py: the clothes, the costumes and the armour of the second lot (gear.py): each laid on the ground as it falls, a sleeve over its
front, a leg bent. Where it is dyed it is baked pale (materials d…) and takes its colour in the game; the rest has its own."""
import math

from mathutils import Matrix, Vector

import drops
import gear
from drops import T, TAU
from gear import ITEMS, Lay, box, coil, hexs, item, loft, mir, mix, nz, ring, smooth, smoothed, strip, turn

DARK = 0.5


# ---------- tops ----------
def top(B, hi, M=None, w=0.4, h=0.56, m='dcloth', th=0.011, sleeve='long', sw=0.066, neck=0.062, scoop=0.05, front='buttons', collar='shirt', wr=(0.008, 12, 1.25), tint=1.0, paint=None, cuff=None, belt=None, flare=1.0,
        pockets=(), lining=None, hemband=None, seed=1, btn='paintS', btint=0.8, open_=0.0, sl=1.0):
    """A shirt, a jumper, a coat... laid on its back: its inside seen at the neck, its front, its sleeves (one bent over the belly)."""
    L = Lay(B, hi, M, seed); s = w / 2; y1 = h / 2; y0 = -h / 2; sh = y1 - 0.03
    L.p([(-neck * 1.1, y1 - 0.075), (neck * 1.1, y1 - 0.075), (neck * 1.02, y1 + 0.012), (0, y1 + 0.02), (-neck * 1.02, y1 + 0.012)], lining or m, th * 0.6, DARK if not lining else 0.8, wr=None)
    body = mir([(0, y1 - scoop), (neck * 0.62, y1 - scoop * 0.72), (neck, y1, 0), (s * 0.93, sh, 0), (s * 0.94, sh - 0.12), (s * 0.9, 0), (s * flare, y0 + 0.004, 0), (s * flare * 0.5, y0 - 0.004)])
    if sleeve == 'none': body = mir([(0, y1 - scoop), (neck * 0.7, y1 - scoop * 0.6), (neck, y1 + 0.01, 0), (neck + 0.045, y1, 0), (s * 0.66, sh - 0.05), (s * 0.84, sh - 0.145), (s * 0.88, 0), (s * flare, y0 + 0.004, 0), (s * flare * 0.5, y0 - 0.004)])
    L.p(body, m, th * 1.7, tint, paint, wr, hem=0.011)
    if hemband: L.p(strip([(-s * flare + 0.006, y0 + 0.018), (0, y0 + 0.014), (s * flare - 0.006, y0 + 0.018)], 0.02), hemband[0], 0.005, hemband[1], wr=None, k=0)
    if open_:   # (open in front: its inside seen between the two sides)
        L.p([(-open_, y0 + 0.002, 0), (open_, y0 + 0.002, 0), (open_ * 0.62, 0), (0.02, y1 - scoop - 0.03, 0), (-0.02, y1 - scoop - 0.03, 0), (-open_ * 0.62, 0)], lining or m, 0.006, DARK if not lining else 0.75, wr=None)
    # its sleeves
    A = {'long': ([(s * 0.8, sh - 0.045), (s * 1.18, sh - 0.17), (s * 1.12, sh - 0.33), (s * 1.02, sh - 0.47)], [(-s * 0.8, sh - 0.045), (-s * 1.12, sh - 0.17), (-s * 0.72, sh - 0.27), (-s * 0.05, sh - 0.33)]),
         'elbow': ([(s * 0.8, sh - 0.045), (s * 1.2, sh - 0.14), (s * 1.3, sh - 0.26)], [(-s * 0.8, sh - 0.045), (-s * 1.16, sh - 0.15), (-s * 1.08, sh - 0.27)]),
         'short': ([(s * 0.8, sh - 0.045), (s * 1.12, sh - 0.1), (s * 1.3, sh - 0.165)], [(-s * 0.8, sh - 0.045), (-s * 1.1, sh - 0.11), (-s * 1.25, sh - 0.185)])}.get(sleeve, ())
    for i, P in enumerate(A):
        P = [(x, sh + (y - sh) * sl) for x, y in P]; Q = smooth(P, 4, False); n = len(Q); W = [sw * (1 - 0.38 * j / (n - 1)) if sleeve == 'long' else sw * (1 - 0.1 * j / (n - 1)) for j in range(n)]; W[0] *= 0.45; W[1] *= 0.8; O = strip(Q, W)
        L.p(O, m, th * 1.5, tint, paint, (wr[0], wr[1] * 1.15, 0.5 if i else 2.4) if wr else None, k=0)
        e, d = Vector(Q[-1]), (Vector(Q[-1]) - Vector(Q[-3])).normalized(); q = W[-1]
        if cuff: cm, ct, cl = cuff; L.p(strip([e - d * cl, e + d * 0.004], q * 1.1), cm, 0.006, ct, wr=None, k=0, edge=0.007)
        else: L.p(strip([e - d * 0.003, e + d * 0.003], q * 0.86), m, 0.002, 0.42, wr=None, k=0)
    # its front and its neck
    top_y = y1 - scoop
    if front in ('buttons', 'zip', 'double'):
        L.p(strip([(0.0, top_y - 0.004), (0.002, 0), (0.0, y0 + 0.008)], 0.013), m, 0.003, tint * 0.96, paint, wr=None, k=0, edge=0.005)
        if front == 'zip': L.line([(0, top_y - 0.004), (0.002, 0), (0, y0 + 0.01)], 0.0032, 'steel', 0.9); box(B, -0.005, -0.012, 0, 0.005, 0.012, 0.004, 'steel', 0.001, L.at(0, top_y - 0.03))
        else:
            for j in range(6): y = top_y - 0.03 - j * (top_y - y0 - 0.06) / 5.4; [L.button(x, y, btn, 0.0062 if front == 'buttons' else 0.0085, btint) for x in ((0.001,) if front == 'buttons' else (-0.042, 0.042)) if front == 'buttons' or j < 4]
    if collar == 'shirt':
        for q in (-1, 1): L.p([(q * neck * 1.0, y1 + 0.014), (q * neck * 1.08, y1 - 0.016), (q * 0.05, top_y - 0.022, 0), (q * 0.006, top_y + 0.002, 0), (q * neck * 0.62, y1 - scoop * 0.55)], m, 0.007, tint, paint, wr=None, k=3, edge=0.007)
        L.p(strip(smooth([(-neck, y1 + 0.004), (0, y1 + 0.016), (neck, y1 + 0.004)], 5, False), 0.013), m, 0.008, tint * 0.9, paint, wr=None, k=0, edge=0.007)
    if collar in ('lapel', 'fleece'):
        cm = 'fleece' if collar == 'fleece' else m; ct = 1.0 if collar == 'fleece' else tint * 0.9
        for q in (-1, 1): L.p([(q * neck * 0.95, y1 + 0.02), (q * (neck + 0.026), y1 - 0.02), (q * (neck + 0.03), y1 - 0.085, 0), (q * 0.062, y1 - 0.13), (q * 0.008, top_y - 0.11, 0), (q * 0.012, top_y - 0.03), (q * neck * 0.6, y1 - scoop * 0.5)], cm, 0.011 if collar == 'fleece' else 0.007, ct, wr=(0.003, 60, 0) if collar == 'fleece' else None, k=3, edge=0.01)
        L.p(strip(smooth([(-neck * 1.02, y1 + 0.004), (0, y1 + 0.02), (neck * 1.02, y1 + 0.004)], 5, False), 0.017), cm, 0.012, ct, wr=None, k=0, edge=0.01)
    if collar == 'crew': L.p(strip(smooth([(-neck * 1.0, y1 + 0.004), (-neck * 0.72, y1 - scoop * 0.7), (0, y1 - scoop * 1.02), (neck * 0.72, y1 - scoop * 0.7), (neck * 1.0, y1 + 0.004), (0, y1 + 0.02), (-neck * 1.0, y1 + 0.004)], 5, False), 0.0095), (cuff or hemband or (m,))[0], 0.006, tint * 0.86, wr=None, k=0, edge=0.006)
    for x, y, a, b, flap in pockets:
        L.p([(x - a, y - b, 0), (x + a, y - b, 0), (x + a, y + b, 0), (x - a, y + b, 0)], m, 0.004, tint * 0.95, paint, wr=None, edge=0.005, hem=0.006)
        if flap: L.p([(x - a * 1.06, y + b * 0.4, 0), (x, y + b * 0.12, 0), (x + a * 1.06, y + b * 0.4, 0), (x + a * 1.06, y + b * 1.1, 0), (x - a * 1.06, y + b * 1.1, 0)], m, 0.004, tint * 0.88, paint, wr=None, edge=0.005); L.button(x, y + b * 0.42, btn, 0.005, btint)
    if belt:
        by, bm, bt, bw = belt; L.p(strip([(-s * 0.95, by), (-s * 0.4, by - 0.006), (s * 0.4, by + 0.004), (s * 0.96, by - 0.003)], bw), bm, 0.007, bt, wr=None, edge=0.006); L.buckle(0.004, by, bw * 1.15, bw * 1.0)
    return L
S8 = T(s=0.86)
item('camisa')(lambda B, hi: top(B, hi, S8, cuff=('dcloth', 0.94, 0.03), pockets=((0.085, 0.13, 0.036, 0.04, False),)))
item('linen_shirt')(lambda B, hi: top(B, hi, S8, w=0.43, m='dlinen', collar='crew', front='none', scoop=0.055, wr=(0.011, 9, 1.0), sw=0.075, seed=4) and tie(B, hi, S8))
def tie(B, hi, M):   # (its neck, open and laced)
    for i in range(4): z = 0.03; y = 0.2 - i * 0.022; B.tube([(-0.016, y, z), (0.016, y - 0.02, z + 0.002)], 0.0022, 'gauze', 4, 0.95, M); B.tube([(0.016, y, z + 0.001), (-0.016, y - 0.02, z + 0.001)], 0.0022, 'gauze', 4, 0.95, M)
item('rolled_shirt')(lambda B, hi: top(B, hi, S8, sleeve='elbow', cuff=('dcloth', 0.86, 0.034), pockets=((0.085, 0.13, 0.036, 0.04, True), (-0.085, 0.13, 0.036, 0.04, True)), wr=(0.009, 13, 0.9), seed=7))
item('camiseta_interior')(lambda B, hi: top(B, hi, S8, w=0.36, h=0.52, sleeve='none', front='none', collar='none', scoop=0.1, neck=0.07, th=0.008, wr=(0.007, 14, 1.4), seed=9))
item('tunica')(lambda B, hi: top(B, hi, T(s=0.78), w=0.42, h=0.7, m='dlinen', front='none', collar='crew', belt=(-0.03, 'leather', 0.7, 0.02), flare=1.15, wr=(0.011, 11, 1.4), sw=0.07, seed=11, hemband=('dlinen', 0.72)))
item('tunica_larga')(lambda B, hi: top(B, hi, T(s=0.62), w=0.44, h=1.0, m='dlinen', front='none', collar='crew', flare=1.3, wr=(0.015, 9, 1.5), sw=0.085, seed=13, hemband=('dlinen', 0.7), cuff=('dlinen', 0.7, 0.03), belt=(0.1, 'dlinen', 0.55, 0.016)))
item('wool_jumper')(lambda B, hi: top(B, hi, S8, w=0.42, m='dknit', th=0.017, front='none', collar='crew', cuff=('dknit', 0.8, 0.045), hemband=('dknit', 0.8), wr=(0.009, 8, 0.9), sw=0.074, seed=15))
item('chaleco')(lambda B, hi: top(B, hi, T(s=0.95), w=0.4, h=0.5, sleeve='none', collar='none', scoop=0.17, neck=0.075, m='dwool', th=0.013, wr=(0.006, 9, 1.3), pockets=((0.1, -0.09, 0.036, 0.012, False), (-0.1, -0.09, 0.036, 0.012, False)), lining='dinside', btn='brass', btint=1, seed=17))
def apron(B, hi, m, pk, strap, M=T(s=0.82), wr=(0.01, 10, 1.5), seed=19):
    L = Lay(B, hi, M, seed)
    for q in (-1, 1): L.p(strip(smooth([(q * 0.2, 0.02), (q * 0.27, 0.05), (q * 0.25, -0.1), (q * 0.29, -0.2)], 5, False), 0.013), strap, 0.004, 0.8, wr=None, k=0)
    L.p(strip(smooth([(-0.1, 0.27), (-0.09, 0.35), (0.0, 0.38), (0.09, 0.35), (0.1, 0.27)], 5, False), 0.012), strap, 0.005, 0.8, wr=None, k=0)
    L.p(mir([(0, 0.29), (0.115, 0.29, 0), (0.125, 0.16), (0.2, 0.04, 0), (0.215, -0.32, 0), (0, -0.33)]), m, 0.014, 1, None, wr, hem=0.012); L.p(strip([(-0.2, 0.035), (0.2, 0.035)], 0.013), m, 0.004, 0.85, wr=None, k=0, edge=0.005)
    for x, y, a, b in pk: L.p([(x - a, y - b, 0), (x + a, y - b, 0), (x + a, y + b, 0), (x - a, y + b, 0)], m, 0.005, 0.9, wr=(0.003, 12, 0), edge=0.006, hem=0.007)
    return L
item('delantal')(lambda B, hi: apron(B, hi, 'dcloth', ((0, -0.09, 0.09, 0.055),), 'dcloth'))
def _(B, hi): L = apron(B, hi, 'dleather', ((-0.09, -0.08, 0.055, 0.05), (0.09, -0.08, 0.055, 0.05), (0.03, 0.2, 0.03, 0.03)), 'dleather', wr=(0.006, 7, 1.5), seed=21); [L.button(x, y, 'brass', 0.006, 1) for x, y in ((-0.1, 0.27), (0.1, 0.27), (-0.185, 0.03), (0.185, 0.03))]
item('leather_apron')(_)
def _(B, hi):
    M = T(0, 0.1, 0, s=0.64); L = Lay(B, hi, M, 23); L.p([(-0.07, 0.2), (0.07, 0.2), (0.065, 0.3), (-0.065, 0.3)], 'dcloth', 0.006, DARK, wr=None)
    L.p(mir([(0, 0.0), (0.13, 0.02, 0), (0.24, -0.2), (0.33, -0.52, 0), (0.17, -0.55), (0, -0.55)]), 'dcloth', 0.018, 1, None, (0.02, 11, 1.57, 0.12), hem=0.014)
    L.p(mir([(0, 0.235), (0.045, 0.255), (0.07, 0.3, 0), (0.18, 0.265, 0), (0.17, 0.14), (0.14, 0.0, 0), (0, -0.01)]), 'dcloth', 0.016, 1, None, (0.007, 13, 1.3), hem=0.01)
    for q in (-1, 1): L.p(strip([(q * 0.15, 0.225), (q * 0.22, 0.17), (q * 0.25, 0.1)], [0.062, 0.06, 0.056]), 'dcloth', 0.014, 1, None, (0.007, 14, 1), hem=0.01)
    L.p(strip([(-0.14, 0.0), (0, -0.012), (0.14, 0.0)], 0.024), 'dcloth', 0.007, 0.7, wr=(0.003, 20, 0)); L.p(strip(smooth([(0.1, -0.01), (0.2, -0.1), (0.17, -0.25), (0.24, -0.36)], 5, False), 0.017), 'dcloth', 0.006, 0.7, wr=None, k=0); [L.button(0, 0.2 - i * 0.045, 'paintS', 0.007, 0.9) for i in range(4)]
item('dress')(_)


# ---------- coats ----------
item('wool_coat')(lambda B, hi: top(B, hi, T(s=0.74), w=0.46, h=0.74, m='dwool', th=0.02, collar='lapel', front='buttons', lining='dinside', flare=1.12, wr=(0.009, 7, 1.4), sw=0.082, pockets=((0.13, -0.13, 0.05, 0.05, True), (-0.13, -0.13, 0.05, 0.05, True)), btn='black', btint=1, seed=25))
item('sheepskin_jacket')(lambda B, hi: top(B, hi, S8, w=0.46, h=0.54, m='dleather', th=0.025, collar='fleece', front='buttons', lining='fleece', cuff=('fleece', 1, 0.034), hemband=('fleece', 1), wr=(0.008, 6, 1.3), sw=0.084, btn='wood', btint=0.8, seed=27))
item('wolf_lined_coat')(lambda B, hi: top(B, hi, T(s=0.72), w=0.48, h=0.76, m='dwool', th=0.023, collar='none', front='none', lining='furw', open_=0.09, flare=1.12, cuff=('furw', 1, 0.036), wr=(0.009, 7, 1.4), sw=0.086, seed=29) and fur_collar(B, hi, T(s=0.72)))
def fur_collar(B, hi, M):
    P = [(-0.055, 0.12, 0.06), (-0.085, 0.24, 0.062), (-0.075, 0.36, 0.05), (0, 0.405, 0.045), (0.075, 0.36, 0.05), (0.085, 0.24, 0.062), (0.055, 0.12, 0.06)]; Q = smoothed(P); B.tube(Q, [0.02 + 0.014 * math.sin(math.pi * i / (len(Q) - 1)) for i in range(len(Q))], 'furw', 9, 1, M, squash=0.75, wob=lambda a, s: 1 + 0.13 * nz(a * 2, s * 40))
item('denim_jacket')(lambda B, hi: top(B, hi, S8, w=0.45, h=0.5, m='ddenim', th=0.015, cuff=('ddenim', 0.85, 0.032), hemband=('ddenim', 0.84), wr=(0.008, 10, 1.2), sw=0.076, pockets=((0.095, 0.1, 0.045, 0.045, True), (-0.095, 0.1, 0.045, 0.045, True)), btn='brass', btint=1, seed=31))
item('leather_jacket')(lambda B, hi: top(B, hi, S8, w=0.45, h=0.52, m='dleather', th=0.017, collar='lapel', front='zip', lining='dinside', cuff=('dleather', 0.72, 0.026), hemband=('dleather', 0.75), wr=(0.007, 9, 0.9), sw=0.078, pockets=((-0.1, -0.06, 0.04, 0.008, False), (0.1, -0.06, 0.04, 0.008, False)), seed=33))
def _(B, hi):
    M = T(s=0.74); L = top(B, hi, M, w=0.48, h=0.72, m='dcloth', th=0.014, collar='none', front='zip', flare=1.12, wr=(0.009, 8, 1.4), sw=0.084, pockets=((0.13, -0.15, 0.05, 0.05, True), (-0.13, -0.15, 0.05, 0.05, True)), btn='steel', btint=1, seed=35)
    L.p([(-0.1, 0.3), (0.1, 0.3), (0.125, 0.4), (0.07, 0.49), (0, 0.515), (-0.07, 0.49), (-0.125, 0.4)], 'dcloth', 0.026, 1, None, (0.01, 9, 0.6)); L.p([(-0.06, 0.315), (0.06, 0.315), (0.08, 0.39), (0.04, 0.45), (-0.04, 0.45), (-0.08, 0.39)], 'dinside', 0.002, 1, wr=None); [L.line([(q * 0.03, 0.3), (q * 0.045, 0.22), (q * 0.03, 0.17)], 0.003, 'gauze') for q in (-1, 1)]
item('raincoat')(_)
item('long_coat')(lambda B, hi: top(B, hi, T(s=0.6), w=0.48, h=1.0, m='dwool', th=0.022, collar='lapel', front='double', lining='dinside', flare=1.22, wr=(0.013, 7, 1.5), sw=0.088, pockets=((0.15, -0.16, 0.055, 0.02, False), (-0.15, -0.16, 0.055, 0.02, False)), belt=(0.02, 'dwool', 0.72, 0.024), btn='black', btint=1, seed=37))


# ---------- trousers and skirts ----------
def legs(B, hi, M=None, w=0.36, h=0.8, m='dcloth', th=0.014, lw=0.088, taper=0.72, bend=0.09, wr=(0.009, 11, 0.4), fly=True, pockets=True, cuff=0.0, cargo=False, seed=41, belt=True, tint=1.0, over=True):
    """Trousers on their back, one leg crossing the other."""
    L = Lay(B, hi, M, seed); s = w / 2; t = h / 2; rise = 0.23; b = -h / 2; cr = t - rise; k = max(0.0, (h - 0.42) / 0.4)
    L.p([(-s * 0.9, t - 0.03, 0), (s * 0.9, t - 0.03, 0), (s * 0.92, t + 0.008, 0), (0, t + 0.014), (-s * 0.92, t + 0.008, 0)], m, 0.006, DARK, wr=None)
    for q in ((1, -1) if over else (1, -1)):
        P = [(q * s * 0.5, t - 0.02), (q * (s * 0.58), cr + 0.02), (q * (s * 0.62 + 0.012), cr - (cr - b) * 0.5)] + ([(q * s * 0.62, b)] if q > 0 else [(q * (s * 0.62) + bend * 1.0 * k, b + 0.012 + 0.05 * k)]); Q = smooth(P, 5, False); n = len(Q)
        W = [s * 0.5 if j < n * 0.3 else lw * (1 - (1 - taper) * (j / (n - 1) - 0.3) / 0.7) for j in range(n)]; L.p(strip(Q, W), m, th * 1.6, tint, None, (wr[0], wr[1], wr[2] * q), k=0, edge=0.02)
        e, d = Vector(Q[-1]), (Vector(Q[-1]) - Vector(Q[-3])).normalized(); r = W[-1]
        if cuff: L.p(strip([e - d * cuff, e + d * 0.005], r * 1.06), m, 0.006, tint * 0.88, wr=None, k=0, edge=0.007)
        else: L.p(strip([e - d * 0.0035, e + d * 0.002], r * 0.9), m, 0.002, 0.4, wr=None, k=0)
        if cargo: c = Vector(Q[int(n * 0.55)]) + Vector((q * lw * 0.35, 0)); L.p([(c.x - 0.04, c.y - 0.055, 0), (c.x + 0.04, c.y - 0.055, 0), (c.x + 0.04, c.y + 0.05, 0), (c.x - 0.04, c.y + 0.05, 0)], m, 0.009, tint * 0.95, wr=(0.003, 12, 0), edge=0.007, hem=0.006); L.p([(c.x - 0.043, c.y + 0.015, 0), (c.x + 0.043, c.y + 0.015, 0), (c.x + 0.043, c.y + 0.055, 0), (c.x - 0.043, c.y + 0.055, 0)], m, 0.005, tint * 0.85, wr=None, edge=0.005); L.button(c.x, c.y + 0.025, 'black', 0.005, 1)
    L.p([(-s, t - 0.028, 0), (s, t - 0.028, 0), (s * 1.0, cr + 0.06), (0.03, cr - 0.004), (-0.03, cr - 0.004), (-s, cr + 0.06)], m, 0.004, tint, None, (wr[0] * 0.7, wr[1], 1.3), edge=0.03)
    L.p(strip([(-s * 0.98, t - 0.012), (0, t - 0.03), (s * 0.98, t - 0.012)], 0.015), m, 0.006, tint * 0.88, wr=None, k=3, edge=0.006)
    if belt:
        for x in (-0.7, -0.25, 0.25, 0.7): L.p(strip([(x * s, t + 0.0 - 0.018 * (1 - abs(x))), (x * s, t - 0.034 - 0.018 * (1 - abs(x)))], 0.0045), m, 0.004, tint * 0.8, wr=None, k=0, edge=0.004)
    if fly: L.line([(0.022, t - 0.045), (0.022, cr + 0.07), (0.0, cr + 0.03)], 0.0013, m, 0.55); L.button(0.002, t - 0.027, 'brass', 0.0062, 1)
    if pockets: [L.line(smooth([(q * s * 0.42, t - 0.045), (q * s * 0.55, t - 0.085), (q * s * 0.95, t - 0.1)], 4, False), 0.0016, m, 0.5) for q in (-1, 1)]
    return L
S7 = T(s=0.7)
item('pantalon')(lambda B, hi: legs(B, hi, S7))
item('jeans')(lambda B, hi: legs(B, hi, S7, m='ddenim', th=0.016, lw=0.084, taper=0.74, bend=0.13, cuff=0.032, wr=(0.009, 13, 0.6), seed=43))
item('cargo_trousers')(lambda B, hi: legs(B, hi, S7, lw=0.098, taper=0.7, bend=0.06, cargo=True, th=0.015, wr=(0.011, 10, 0.5), seed=45))
item('shorts')(lambda B, hi: legs(B, hi, T(s=0.88), h=0.45, lw=0.098, taper=1.0, bend=0.0, wr=(0.008, 12, 0.5), cuff=0.022, seed=47))
item('calzoncillos')(lambda B, hi: legs(B, hi, T(s=0.78), w=0.33, h=0.36, lw=0.085, taper=1.0, bend=0, th=0.009, fly=False, pockets=False, belt=False, wr=(0.006, 13, 0.6), seed=49) and [B.lathe([(0.005, 0), (0.005, 0.002), (0.003, 0.0025)], 8, 'paintS', 0.9, T(0.0, 0.11 - i * 0.026, 0.0235)) for i in range(2)])
def _(B, hi):
    L = Lay(B, hi, T(s=0.9), 51); L.p([(-0.14, 0.055, 0), (0.14, 0.055, 0), (0.135, 0.09, 0), (0, 0.098), (-0.135, 0.09, 0)], 'dcloth', 0.005, DARK, wr=None); L.p(mir([(0, 0.075), (0.15, 0.09, 0), (0.155, 0.045, 0), (0.1, 0.0), (0.042, -0.09, 0), (0, -0.1)]), 'dcloth', 0.013, 1, None, (0.005, 14, 0.8), hem=0.006)
    L.p(strip([(-0.146, 0.077), (0, 0.062), (0.146, 0.077)], 0.009), 'dcloth', 0.004, 0.84, wr=(0.002, 60, 1.57)); [B.tube(smoothed([(0, 0.055, 0.0215), (q * 0.014, 0.062, 0.027), (q * 0.018, 0.05, 0.024), (0, 0.055, 0.022)]), 0.0024, 'dcloth', 5, 0.8, T(s=0.9)) for q in (-1, 1)]
item('bragas')(_)
def _(B, hi):
    L = legs(B, hi, T(0, -0.09, 0, s=0.62), m='ddenim', th=0.016, lw=0.096, taper=0.78, bend=0.1, fly=False, wr=(0.01, 11, 0.5), cuff=0.03, seed=53, belt=False)
    for q in (-1, 1): L.p(strip(smooth([(q * 0.085, 0.6), (q * 0.1, 0.72), (q * 0.02, 0.79), (q * -0.08, 0.72)], 5, False), 0.018), 'ddenim', 0.007, 0.92, wr=None, k=0, hem=0.005)
    L.p(mir([(0, 0.62), (0.115, 0.63, 0), (0.125, 0.5), (0.175, 0.375, 0), (0, 0.365)]), 'ddenim', 0.015, 1, None, (0.007, 9, 1.4), hem=0.01); L.p([(-0.07, 0.455, 0), (0.07, 0.455, 0), (0.07, 0.565, 0), (-0.07, 0.565, 0)], 'ddenim', 0.005, 0.94, wr=None, edge=0.005, hem=0.006); L.line([(0.012, 0.565), (0.012, 0.456)], 0.0013, 'ddenim', 0.5); [L.buckle(q * 0.09, 0.6, 0.016, 0.014) for q in (-1, 1)]; [L.button(q * 0.16, 0.385, 'brass', 0.007, 1) for q in (-1, 1)]
item('dungarees')(_)
def skirt(B, hi, M, h, w0, w1, m, wr, band=0.018, seed=55, hem=1.0):
    L = Lay(B, hi, M, seed); t = h / 2; L.p([(-w0 * 0.92, t - 0.03, 0), (w0 * 0.92, t - 0.03, 0), (w0 * 0.93, t + 0.004, 0), (0, t + 0.012), (-w0 * 0.93, t + 0.004, 0)], m, 0.006, DARK, wr=None)
    n = 9; H = [(w1 * math.sin(a), -t - 0.03 * math.cos(a) + 0.004 * (-1) ** i) for i, a in enumerate([1.5 - 3.0 * j / n for j in range(n + 1)])]; L.p([(-w0, t - 0.02, 0), (w0, t - 0.02, 0), (*H[0], 0), *H[1:-1], (*H[-1], 0)], m, 0.017, 1, None, wr, hem=0.013); L.p(strip([(-w0, t - 0.008), (0, t - 0.024), (w0, t - 0.008)], band), m, 0.006, 0.82, wr=None, edge=0.006); L.button(w0 * 0.72, t - 0.014, 'paintS', 0.007, 0.9)
    return L
item('falda')(lambda B, hi: skirt(B, hi, T(s=0.85), 0.44, 0.145, 0.27, 'dcloth', (0.02, 13, 1.57, 0.12)))
item('long_skirt')(lambda B, hi: skirt(B, hi, T(s=0.68), 0.78, 0.15, 0.3, 'dlinen', (0.022, 11, 1.57, 0.08), 0.022, 57) and None)


# ---------- the feet and the hands ----------
def boot(B, hi, M, h=0.21, m='dleather', sole='rubber', cuff=None, laces=True, s=1.0, tint=1.0, toe=None, low=False, strap=None, heel=0.024):
    n = 24 if hi else 14; M = M @ T(s=s)
    S = [(0, h - 0.06, 90, 0.036, 0.031), (0, h - 0.004, 90, 0.046, 0.041), (0, h, 90, 0.049, 0.044), (0, h - 0.004, 270, 0.053, 0.047)]
    # (from here down the shaft and out along the foot)
    D = [] if low else [(-0.002, h * 0.74, -90, 0.051, 0.046), (0.0, h * 0.52, -90, 0.049, 0.043)]
    D += [(0.002, 0.105, -86, 0.05, 0.041), (0.012, 0.078, -58, 0.06, 0.041), (0.036, 0.06, -32, 0.058, 0.042), (0.075, 0.05, -14, 0.045, 0.045), (0.12, 0.043, -6, 0.034, 0.05), (0.16, 0.038, -2, 0.027, 0.046), (0.188, 0.034, 0, 0.02, 0.034), (0.202, 0.031, 0, 0.009, 0.016)]
    S[3] = (0, h - 0.005, -90, 0.053, 0.047); mm = lambda i: ('dinside' if m[0] == 'd' else 'hole') if i < 1 else m
    if low: S = [(0, h - 0.05, 90, 0.04, 0.03), (-0.001, h, 90, 0.05, 0.037), (-0.001, h - 0.002, -90, 0.054, 0.041)]
    V0 = [(x, z, a, -r if a == 90 else r, b) for x, z, a, r, b in S]; loft(B, V0 + D, n, mm, tint, M, floor=0.016, wob=(lambda f, i: 1 + (0.022 * math.sin(f * 3 + i * 2.1) if 3 < i < 8 else 0)))
    O = [(-0.052, 0), (-0.045, 0.026), (-0.02, 0.036), (0.04, 0.036), (0.1, 0.049), (0.15, 0.05), (0.19, 0.036), (0.21, 0.0)]; O = smooth(O + [(x, -y) for x, y in O[-2:0:-1]], 3); k = len(O)
    V = [(x * 0.99, y * 0.97, 0 if x < 0.045 or heel < 0.01 else heel * 0.35 if x < 0.075 else 0.0) for x, y in O] + [(x * 1.02, y * 1.04, 0.012 + 0.0) for x, y in O] + [(x, y * 1.0, heel) for x, y in O]; F = [list(range(k))[::-1], [2 * k + i for i in range(k)]]
    for q in (0, k): F += [(q + i, q + (i + 1) % k, q + k + (i + 1) % k, q + k + i) for i in range(k)]
    area = sum(O[i][0] * O[(i + 1) % k][1] - O[(i + 1) % k][0] * O[i][1] for i in range(k)); B.add(V, F if area > 0 else [f[::-1] for f in F], sole, 1, M)
    if laces:
        for i in range(5 if low else 6):
            q = i / 5; x, z = (0.108 - 0.062 * q, 0.082 + 0.042 * q) if i < 4 else (0.05, 0.128 + (i - 4) * 0.03); y = 0.017
            B.tube([(x, -y, z - 0.004), (x - 0.008, 0, z + 0.004), (x - 0.012, y, z - 0.001)], 0.0024, 'gauze' if low else 'leather', 4, 0.95 if low else 0.45, M)
        for q in (-1, 1): z = 0.112 if low else 0.17; B.tube(smoothed([(0.046, 0, z), (0.062, q * 0.02, z + 0.006), (0.066, q * 0.034, z - 0.012), (0.05, q * 0.008, z - 0.004)]), 0.0022, 'gauze' if low else 'leather', 4, 0.95 if low else 0.45, M)
    if toe: loft(B, [(0.14, 0.036, -4, 0.029, 0.0495), (0.165, 0.0365, -2, 0.0275, 0.046), (0.191, 0.034, 0, 0.0205, 0.0345), (0.205, 0.031, 0, 0.0095, 0.017)], n, toe, 1, M, floor=0.018)
    if cuff: B.tube([(math.cos(TAU * j / 16) * 0.05, math.sin(TAU * j / 16) * 0.045, h - 0.004) for j in range(17)], 0.0125, cuff, 7, 1, M, squash=1.6, wob=lambda a, s: 1 + 0.16 * nz(a * 2, s * 55))
    if strap: [B.tube([(math.cos(TAU * j / 16) * 0.0525, math.sin(TAU * j / 16) * 0.047, z) for j in range(17)], 0.0065, strap, 5, 0.6, M, squash=2.2) for z in (h * 0.66,)]; B.tube([(0.006 + a * 0.009, -0.051, h * 0.66 + b * 0.011) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.0022, 'brass', 4, 1, M)
def pair(f, M1=T(-0.02, 0.062, 0, rz=0.2), M2=None):
    return lambda B, hi: (f(B, hi, M1), f(B, hi, M2 or T(0.02, -0.058, 0, rz=-0.12)))
item('botas')(pair(lambda B, hi, M: boot(B, hi, M, h=0.23, strap='leather', laces=False)))
item('lined_boots')(pair(lambda B, hi, M: boot(B, hi, M, h=0.2, cuff='fleece')))
item('trainers')(pair(lambda B, hi, M: boot(B, hi, M, h=0.122, m='ddenim', sole='paintS', low=True, toe='white', heel=0.026)))
def sock(m, th, ribs, seed):
    def f(B, hi):
        for i, M in enumerate((T(-0.05, 0.0, 0, rz=0.25, s=0.9), T(0.05, -0.02, 0, rz=-0.35, s=0.9))):
            L = Lay(B, hi, M, seed + i); L.p([(-0.042, 0.17, 0), (0.04, 0.17, 0), (0.038, 0.05), (0.046, -0.03), (0.09, -0.095), (0.105, -0.135), (0.075, -0.158), (0.03, -0.145), (-0.03, -0.085), (-0.046, -0.04), (-0.04, 0.06)], m, th * 2, 1, None, (0.006, 13, 0.3), edge=0.017); L.p(strip([(-0.043, 0.15), (0.041, 0.15)], 0.021), m, 0.004, 0.82, wr=(0.003, 70, 1.57, 0.02) if ribs else None, k=0, edge=0.005)
            L.p([(-0.046, -0.02), (-0.028, -0.01), (-0.008, -0.045), (-0.02, -0.088), (-0.046, -0.055)], m, 0.002, 0.82, wr=None); L.p([(0.07, -0.082), (0.106, -0.12), (0.095, -0.158), (0.064, -0.156), (0.06, -0.115)], m, 0.002, 0.82, wr=None); L.p([(-0.035, 0.164, 0), (0.033, 0.164, 0), (0.03, 0.172, 0), (-0.03, 0.172, 0)], m, 0.002, 0.4, wr=None)
    return f
item('calcetines')(sock('dcloth', 0.008, False, 61)); item('wool_socks')(sock('dknit', 0.012, True, 63))
def _(B, hi):
    for M, q in ((T(-0.055, 0.0, 0, rz=0.3, s=0.95), 1), (T(0.05, -0.015, 0.0, rz=-0.5, s=0.95), -1)):
        L = Lay(B, hi, M, 65 + q); L.p([(q * x, y, *c) for x, y, *c in ((-0.045, -0.13, 0), (0.045, -0.13, 0), (0.036, -0.055), (0.044, 0.0), (0.042, 0.02), (-0.04, 0.025), (-0.036, -0.055))], 'dleather', 0.02, 1, None, (0.004, 14, 0.2), edge=0.02)
        for x, y, l, a in ((-0.031, 0.02, 0.068, 0.12), (-0.0095, 0.024, 0.078, 0.03), (0.0115, 0.022, 0.072, -0.06), (0.031, 0.016, 0.056, -0.17)): d = Vector((-math.sin(a), math.cos(a))); P = [Vector((x, y - 0.03)) + d * (l + 0.03) * t for t in (0, 0.35, 0.7, 0.92, 1)]; L.p(strip([(q * p.x, p.y) for p in P], [0.0105, 0.0108, 0.0102, 0.0078, 0.003]), 'dleather', 0.013, 1, wr=None, k=0, edge=0.012)
        L.p(strip([(q * a, b) for a, b in ((-0.018, -0.05), (-0.05, -0.02), (-0.068, 0.012), (-0.072, 0.024))], [0.014, 0.014, 0.011, 0.004]), 'dleather', 0.012, 1, wr=None, k=0, edge=0.012); L.p(strip([(-0.044, -0.118), (0.044, -0.118)], 0.012), 'dknit', 0.006, 0.85, wr=None, k=0, edge=0.006); [L.line([(q * x, 0.0), (q * x * 1.1, -0.03)], 0.001, 'dleather', 0.5) for x in (-0.018, 0.001, 0.02)]
item('gloves')(_)


# ---------- the head ----------
def _(B, hi):
    n = 40 if hi else 22; turn(B, [(0.2, 0.008), (0.17, 0.007), (0.13, 0.006), (0.1, 0.008), (0.096, 0.03), (0.09, 0.075), (0.076, 0.094), (0.045, 0.102), (0.004, 0.1)], n, 'dstraw', 1, None, dz=lambda a, r: 0.0 if r < 0.1 else (r - 0.1) * (0.12 * math.sin(2 * a + 0.6) + 0.12)); turn(B, [(0.101, 0.012), (0.1, 0.014), (0.0965, 0.036), (0.0955, 0.036)], n, 'ribbon', 1.0); B.tube(ring(0.199, n, 0.0245), 0.0036, 'dstraw', 5, 0.85, wob=None) if False else None
item('sombrero')(_)
def _(B, hi):
    n = 48 if hi else 24; M = T(0, 0, 0.0, ry=0.12); turn(B, [(0.082, 0.02), (0.098, 0.004), (0.104, 0.012), (0.105, 0.045), (0.099, 0.052), (0.098, 0.052), (0.096, 0.09), (0.08, 0.122), (0.05, 0.142), (0.004, 0.148)], n, 'dknit', 1, M, wob=lambda a, z: 1 + (0.02 * math.cos(a * 24) if z < 0.053 else 0.012 * math.cos(a * 16) + 0.02 * math.sin(a * 2 + z * 30))); B.lump((0.036, 0.036, 0.034), 'dwool', hi, 3, 0.2, 5, 9, 1, M @ T(0, 0, 0.17), fine=0.16, ffreq=14)
item('gorro')(_)
def cap(B, hi, m='dcloth', M=T(ry=0.0)):
    n = 36 if hi else 20; turn(B, [(0.08, 0.012), (0.09, 0.0), (0.0945, 0.004), (0.094, 0.04), (0.084, 0.078), (0.058, 0.102), (0.025, 0.112), (0.004, 0.113)], n, m, 1, M, wob=lambda a, z: 1 + 0.012 * math.sin(a * 3 + 1)); B.lathe([(0.007, 0.111), (0.0085, 0.114), (0.004, 0.118)], 10, m, 0.8, M)
    B.sheet(lambda u, v: ((0.088 + 0.075 * v * math.sin(math.pi * (0.08 + 0.84 * u)) ** 0.7) * math.cos((u - 0.5) * 2.0), (0.088 + 0.03 * v) * math.sin((u - 0.5) * 2.0), 0.012 - 0.01 * v + 0.022 * v * (1 - abs(2 * u - 1) ** 2) * 0.3 + 0.006), 18, 6, m, 0.006, tint=0.92, M=M, sc=(0.16, 0.07))
    for i in range(6): a = TAU * i / 6; B.tube([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((0.0955, 0.02), (0.0935, 0.045), (0.0815, 0.082), (0.055, 0.1045), (0.012, 0.114))], 0.0012, m, 4, 0.6, M)
item('cap')(cap)
def bow(B, hi, M, m='dcloth', s=1.0):
    for q in (-1, 1): B.lump((0.052 * s, 0.032 * s, 0.022 * s), m, hi, 3, 0.05, 2, 3 + q, 1, M @ T(q * 0.046 * s, 0, 0.022 * s, rz=q * 0.12), fine=0.0, f=lambda g, p, q=q: Vector((g.x, g.y * (0.42 + 0.58 * min(1, max(0, (q * p.x + 1) / 1.1)) ** 0.7) * (1 + 0.05 * math.sin(p.x * 9)), g.z * (0.5 + 0.5 * max(0, (q * p.x + 1) / 2)) * (1 - 0.35 * math.exp(-(p.y * 4) ** 2)))), base=-0.02 * s); B.sheet(lambda u, v, q=q: (q * (0.01 + 0.075 * v) * s + (u - 0.5) * 0.034 * s, (-0.012 - 0.09 * v) * s + (u - 0.5) * q * 0.02 * s - (0.012 * s * abs(u - 0.5) * -2 if v > 0.99 else 0), (0.022 * (1 - v) ** 2 + 0.003 + 0.004 * math.sin(v * 9 + q)) * s), 5, 12, m, 0.003 * s, tint=0.92, M=M, sc=(0.04, 0.1))
    B.lump((0.016 * s, 0.019 * s, 0.017 * s), m, hi, 2, 0.12, 2, 5, 0.86, M @ T(0, 0, 0.024 * s))
item('lazo')(lambda B, hi: bow(B, hi, T()))
def _(B, hi):
    P = [(math.cos(a) * 0.075, math.sin(a) * 0.088, 0.013) for a in [math.radians(-38 + 256 * j / 24) for j in range(25)]]; B.tube(P, [0.0045 + 0.004 * math.sin(math.pi * j / 24) for j in range(25)], 'dcloth', 8, 1, squash=1.5); [B.tube([P[i], tuple(a + (b - a) * 0.5 for a, b in zip(P[i], P[i + 1]))], 0.0095, 'dcloth', 9, 0.78, squash=1.5) for i in (9, 14)]
item('diadema')(_)
def flower(B, hi, M, r, m, tint, n=5, mid='yolk', rows=2):
    for q in range(rows):
        k = 1 - 0.32 * q
        for i in range(n):
            a = TAU * (i + 0.5 * q) / n + B.R.uniform(-0.08, 0.08); B.sheet(lambda u, v: ((0.12 + 0.88 * u) * r * k * math.cos(a) - (v - 0.5) * r * k * 1.05 * math.sin(math.pi * min(1, 0.16 + 0.88 * u)) ** 0.8 * math.sin(a), (0.12 + 0.88 * u) * r * k * math.sin(a) + (v - 0.5) * r * k * 1.05 * math.sin(math.pi * min(1, 0.16 + 0.88 * u)) ** 0.8 * math.cos(a), 0.003 + 0.004 * q + r * (0.35 * u ** 1.3 * (1 + q * 0.7) + 0.35 * (v - 0.5) ** 2) - r * 0.25 * max(0, u - 0.7)), 7 if hi else 4, 6 if hi else 4, m, tint=tint * (1 - 0.06 * q) if not isinstance(tint, tuple) else tint, M=M, sc=(r, r))
    B.lump((r * 0.2, r * 0.2, r * 0.14), mid, False, 2, 0.05, 2, 3, 1, M @ T(0, 0, 0.006 + r * 0.12 + 0.004 * rows))
def leaves(B, M, r, n=3, a0=0.0): [B.blade([(r * 0.4 * math.cos(a), r * 0.4 * math.sin(a), 0.003), (r * 0.9 * math.cos(a), r * 0.9 * math.sin(a), 0.007), (r * 1.4 * math.cos(a), r * 1.4 * math.sin(a), 0.002)], [r * 0.12, r * 0.28, r * 0.02], 'leafg', side=(-math.sin(a), math.cos(a), 0), M=M) for a in [a0 + TAU * i / n for i in range(n)]]
item('flor_pelo')(lambda B, hi: (leaves(B, T(), 0.05, 3, 0.4), flower(B, hi, T(z=0.004), 0.052, 'dcloth', 1.0, 6), B.tube([(-0.055, -0.01, 0.003), (0.03, -0.018, 0.003), (0.034, -0.026, 0.003), (-0.05, -0.022, 0.003)], 0.0018, 'steelD', 5)))
def _(B, hi):
    for M, c in ((T(-0.012, 0.016, 0, rz=0.45), 1), (T(0.012, -0.016, 0, rz=-0.35), 1)):
        P = [(-0.05, 0.007, 0.003), (-0.02, 0.0062, 0.003), (-0.012, 0.0085, 0.003), (-0.004, 0.0055, 0.003), (0.004, 0.0085, 0.003), (0.012, 0.0055, 0.003), (0.04, 0.0065, 0.003), (0.0475, 0.0, 0.003), (0.04, -0.0055, 0.003), (-0.053, -0.0055, 0.003)]; B.tube(smoothed(P), 0.0022, 'steelD', 6, 1, M); flower(B, hi, M @ T(0.045, 0, 0.002), 0.019, 'dcloth', 1.0, 5, 'paintS', 1)
item('horquillas')(_)
def garland(B, hi, R, tint, M=T(), m='dcloth'):
    for q in range(2): B.tube([(math.cos(a) * (R + 0.005 * math.sin(a * 9 + q * 3)), math.sin(a) * (R + 0.005 * math.sin(a * 9 + q * 3)), 0.012 + 0.005 * math.cos(a * 9 + q * 3)) for a in [TAU * j / 40 for j in range(41)]], 0.0032, 'stem', 5, 0.8, M)
    for i in range(11): a = TAU * i / 11; leaves(B, M @ T(math.cos(a + 0.28) * R, math.sin(a + 0.28) * R, 0.014), 0.026, 3, a * 2); flower(B, hi, M @ T(math.cos(a) * R, math.sin(a) * R, 0.018, rx=0.25 * math.sin(a), ry=-0.25 * math.cos(a)), 0.026 if i % 2 else 0.021, m if i % 3 else 'petal', tint if i % 3 else 1.0, 5, 'yolk', 1)
item('corona_flores')(lambda B, hi: garland(B, hi, 0.082, 1.0))
def _(B, hi):   # (a square of fine cloth, folded loosely over itself)
    L = Lay(B, hi, T(s=0.72), 71); L.p([(-0.24, -0.12), (-0.08, -0.19), (0.13, -0.15), (0.25, -0.03), (0.2, 0.14), (0.02, 0.19), (-0.17, 0.14)], 'dcloth', 0.018, 1, None, (0.016, 7, 0.5)); L.p([(-0.2, -0.1), (0.06, -0.12), (0.19, 0.02), (0.08, 0.13), (-0.12, 0.1)], 'dcloth', 0.017, 1, None, (0.016, 8, 1.2)); L.p([(-0.1, -0.16), (0.1, -0.05), (0.13, 0.08), (-0.02, 0.07), (-0.15, -0.03)], 'dcloth', 0.015, 1, None, (0.013, 9, 0.2)); L.p([(0.12, -0.12), (0.3, -0.17, 0), (0.24, 0.0), (0.12, 0.03)], 'dcloth', 0.01, 0.97, None, (0.012, 9, -0.4), hem=0.007)
item('hijab')(_)
def scarf(B, hi, M, m='dknit', tint=1.0, paint=None, s=1.0):
    L = Lay(B, hi, M, 73); P = smooth([(-0.24, -0.13), (-0.12, -0.05), (0.03, -0.1), (0.14, -0.02), (0.07, 0.09), (-0.08, 0.07), (-0.11, -0.04), (0.02, -0.03)], 6, False); L.p(strip(P[:len(P) * 5 // 8], 0.045), m, 0.02, tint, paint, (0.006, 14, 0.7), k=0, edge=0.02); L.p(strip(smooth([(0.1, 0.05), (-0.02, 0.1), (-0.12, 0.03), (-0.06, -0.07), (0.08, -0.06), (0.2, -0.13), (0.28, -0.1)], 6, False), 0.045), m, 0.02, tint, paint, (0.006, 14, 0.2), k=0, edge=0.02)
    for (x, y), d in (((-0.24, -0.13), (-0.8, -0.55)), ((0.28, -0.1), (0.95, 0.3))):
        d = Vector(d).normalized(); n = Vector((-d.y, d.x))
        for i in range(9): p = Vector((x, y)) + n * (i - 4) * 0.0098; e = p + d * 0.045 + n * B.R.uniform(-0.006, 0.006); B.tube([(*p, 0.012), (*(p + d * 0.022), 0.008), (*e, 0.003)], [0.0034, 0.0036, 0.002], 'dwool' if m == 'dknit' else m, 5, tint, M)
item('scarf')(lambda B, hi: scarf(B, hi, T(s=0.85)))


# ---------- the armour: iron plates, their straps of leather, their edges rolled ----------
def rivet(B, x, y, z, r=0.0052, M=None): B.lump((r, r, r), 'dmetal', False, 1, 0, 1, 1, 1.1, M @ T(x, y, z) if M else T(x, y, z), fine=0)
def _(B, hi):
    n = 40 if hi else 24; M = T(0, 0, 0.002, ry=0.0); turn(B, [(0.09, 0.05), (0.106, 0.001), (0.112, 0.002), (0.1135, 0.016), (0.109, 0.02), (0.109, 0.06), (0.1, 0.105), (0.076, 0.143), (0.04, 0.164), (0.004, 0.17)], n, 'dmetal', 1, M)
    for z, r in ((0.026, 0.1135),): turn(B, [(r - 0.004, z - 0.012), (r, z - 0.011), (r + 0.001, z + 0.011), (r - 0.004, z + 0.012)], n, 'dmetalD', 1.25, M)
    B.tube([(math.sin(a) * 0.115 * (1 if a < 0 else 1), 0, 0.055 + math.cos(a) * 0.115) for a in [math.radians(-78 + 156 * j / 16) for j in range(17)]], 0.0085, 'dmetal', 7, 0.95, M); box(B, 0.104, -0.011, -0.03 + 0.032, 0.119, 0.011, 0.075, 'dmetal', 0.003, M)
    for q in (-1, 1): B.sheet(lambda u, v, q=q: (0.02 + (u - 0.5) * 0.075 * (1 - 0.35 * v) + 0.012 * v, q * (0.112 + 0.012 * v + 0.004 * math.sin(math.pi * u)), 0.03 - 0.03 * v), 8, 6, 'dmetal', 0.004, tint=0.9, M=M, sc=(0.07, 0.03)); [rivet(B, math.cos(a) * 0.1145, q * math.sin(a) * 0.1145, 0.026, 0.0045, M) for a in (0.4, 0.9, 1.4, 1.9, 2.4, 2.9)]
item('armour_helmet')(_)
def _(B, hi):
    n = 44 if hi else 26; M = T(0, 0, 0.115, ry=math.pi / 2 * 0 , rx=0) ; N = T(-0.02, 0, 0.0)   # (standing, a little back)
    S = [(0.0, 0.17, 0.105, 1), (0.035, 0.172, 0.106, 1), (0.1, 0.15, 0.1, 1), (0.17, 0.158, 0.112, 0.9), (0.25, 0.176, 0.128, 0.85), (0.31, 0.17, 0.12, 0.85), (0.35, 0.145, 0.1, 0.9), (0.375, 0.1, 0.082, 1.0), (0.372, 0.092, 0.074, 1), (0.33, 0.135, 0.09, 1), (0.2, 0.15, 0.1, 1)]; V, F, Lc = [], [], []
    for z, a, b, e in S:
        for j in range(n): f = TAU * j / n; c, s = math.cos(f), math.sin(f); c, s = math.copysign(abs(c) ** e, c), math.copysign(abs(s) ** e, s); arm = max(0, abs(c) - 0.82) / 0.18; zz = z - (0.085 * arm if 0.28 < z else 0) * min(1, arm * 3); y = -b * s * (1 + (0.09 * math.exp(-(c * 5) ** 2) if s > 0 else 0)); V.append((a * c, y, zz)); Lc.append((a * c, y, zz))
    for i in range(len(S) - 1):
        for j in range(n): a, b = i * n + j, i * n + (j + 1) % n; F.append((a, a + n, b + n, b))
    F.append([(len(S) - 1) * n + j for j in range(n)][::-1]); k = (len(S) - 4) * n; B.add(V, F, lambda i: 'dmetal' if i < k else 'dmetalD', 1, N, Lc)
    B.tube([(0.171 * math.cos(TAU * j / 28), 0.107 * math.sin(TAU * j / 28), 0.006) for j in range(29)], 0.008, 'dmetal', 6, 0.92, N); B.tube([(0.156 * math.cos(TAU * j / 28), 0.104 * math.sin(TAU * j / 28), 0.105) for j in range(29)], 0.013, 'leather', 6, 0.6, N, squash=0.5); B.tube([(a * 0.017, -0.12, 0.105 + b * 0.015) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1))], 0.0035, 'dmetal', 5, 1.1, N); B.tube([(0, -0.121, 0.14), (0, -0.142, 0.22), (0, -0.138, 0.29), (0, -0.112, 0.345)], 0.0045, 'dmetal', 6, 1, N)
    for q in (-1, 1): B.tube(smoothed([(q * 0.09, -0.085, 0.352), (q * 0.105, -0.02, 0.385), (q * 0.1, 0.06, 0.362)]), 0.016, 'leather', 6, 0.7, N, squash=0.4); [rivet(B, q * x, y, z, 0.0055, N) for x, y, z in ((0.09, -0.094, 0.348), (0.12, -0.098, 0.3), (0.145, -0.072, 0.04), (0.08, -0.106, 0.04))]
item('armour_cuirass')(_)
def _(B, hi):
    for q, M in ((1, T(-0.0, 0.075, 0.0, rz=0.12)), (-1, T(0.02, -0.075, 0.0, rz=-0.16))):
        def plate(x0, x1, r0, r1, bulge, lift, tint=1.0):
            def f(u, v): a = (u - 0.5) * 3.7; r = r0 + (r1 - r0) * v + bulge * math.sin(math.pi * v); return (x0 + (x1 - x0) * v, math.sin(a) * r * 1.02, max(0.002, math.cos(a) * r * 1.05 + 0.028 + lift + (0.006 * math.exp(-(a * 4) ** 2))))
            B.sheet(f, 20 if hi else 14, 10 if hi else 6, 'dmetal', 0.005, 'dmetalD', tint=tint, M=M, sc=(0.2, x1 - x0)); 
            for v in (0.01, 0.99): B.tube([tuple(Vector(f(j / 12, v)) + Vector((0, 0, 0.001))) for j in range(13)], 0.0048, 'dmetal', 5, 0.95, M)
        plate(-0.21, -0.04, 0.066, 0.056, 0.004, 0); plate(0.045, 0.22, 0.05, 0.04, 0.008, 0); plate(-0.05, 0.055, 0.058, 0.053, 0.012, 0.006, 1.06); B.lump((0.03, 0.026, 0.014), 'dmetal', hi, 2, 0, 1, 1, 1.05, M @ T(0.0, 0, 0.105), fine=0)
        for x, r in ((-0.15, 0.066), (0.13, 0.052)): B.tube([(x, math.cos(a) * r * 1.09, max(0.003, 0.028 + math.sin(a) * r * 1.12)) for a in [math.radians(-28 + 236 * j / 14) for j in range(15)]], 0.011, 'leather', 5, 0.65, M, squash=0.36)
        [rivet(B, x, y, 0.028 + 0.047, 0.005, M) for x in (-0.195, -0.06, 0.065, 0.2) for y in (-0.036, 0.036)]
item('armour_greaves')(_)
def _(B, hi, M):
    boot(B, hi, M, h=0.21, m='leather', laces=False, tint=0.7, heel=0.022); n = 16 if hi else 10
    loft(B, [(0.188, 0.0355, 0, 0.0232, 0.0385), (0.206, 0.032, 0, 0.012, 0.02)], n + 6, 'dmetal', 1, M, floor=0.017)
    for i, (x, z, t, a, b) in enumerate(((0.166, 0.041, -2, 0.0315, 0.051), (0.134, 0.046, -5, 0.0375, 0.0545), (0.102, 0.052, -9, 0.045, 0.0525), (0.072, 0.06, -16, 0.053, 0.0495))): loft(B, [(x - 0.019, z + 0.0035, t, a * 1.05, b * 1.0), (x + 0.017, z - 0.001, t, a, b), (x + 0.02, z - 0.001, t, a * 0.96, b * 0.97)], n + 6, 'dmetal', 1 - 0.03 * (i % 2), M, floor=0.019)
    def f(u, v): a = (u - 0.5) * 3.9; r = 0.058 - 0.004 * math.sin(math.pi * v); return (math.cos(a) * r - 0.002, math.sin(a) * r * 0.92, 0.1 + 0.125 * v + 0.012 * math.cos(a) * v)
    B.sheet(f, n, 6, 'dmetal', 0.004, 'dmetalD', M=M, sc=(0.2, 0.12)); [B.tube([tuple(f(j / 14, v)) for j in range(15)], 0.0045, 'dmetal', 5, 0.95, M) for v in (0.01, 0.99)]; [rivet(B, *f(u, v), 0.0045, M) for u in (0.12, 0.88) for v in (0.2, 0.8)]
item('armour_boots')(pair(_, T(-0.02, 0.066, 0, rz=0.2), T(0.02, -0.062, 0, rz=-0.12)))


# ---------- the costumes: their clothes in a pile, laid or folded, and on it what makes each what it is. All in their own colours ----------
def pile(B, hi, col, m='paint', w=0.3, d=0.21, n=3, th=0.02, M=T(), paint=None, seed=81, wr=(0.007, 9, 0.8)):
    """Clothes folded in a hurry: n thick layers, each a little turned."""
    L = Lay(B, hi, M, seed); C = col if isinstance(col, list) else [col] * n
    for i in range(n): a = 0.09 * (-1) ** i; k = 1 - 0.05 * i; L.p([(x * k * math.cos(a) - y * k * math.sin(a), x * k * math.sin(a) + y * k * math.cos(a)) for x, y in ((-w / 2, -d / 2 + 0.01), (-w / 6, -d / 2 - 0.006), (w / 2 - 0.004, -d / 2 + 0.004), (w / 2 + 0.006, 0), (w / 2 - 0.006, d / 2 - 0.006), (0, d / 2 + 0.006), (-w / 2 + 0.01, d / 2), (-w / 2 - 0.006, 0.01))], m if not isinstance(m, list) else m[i], th, hexs(C[i]), paint if i == n - 1 else None, wr, edge=0.016, hem=0.009)
    return L
def _(B, hi):   # (the sheet, thrown down: its two holes looking up)
    L = Lay(B, hi, T(s=0.8), 83); c = hexs('#e6e1d4'); n = 13; L.p([((0.27 + 0.05 * math.sin(i * 2.3)) * math.cos(TAU * i / n), (0.22 + 0.045 * math.sin(i * 3.1 + 1)) * math.sin(TAU * i / n)) for i in range(n)], 'gauze', 0.02, c, None, (0.026, 6, 0.6, 0.4), edge=0.03); L.p([(-0.14, -0.08), (-0.05, -0.15), (0.1, -0.12), (0.16, 0.02), (0.1, 0.13), (-0.06, 0.14), (-0.15, 0.05)], 'gauze', 0.028, c, None, (0.012, 6, 1.5, 0.4), edge=0.05)
    for x in (-0.042, 0.042): L.p([(x + 0.021 * math.cos(TAU * i / 9), 0.02 + 0.03 * math.sin(TAU * i / 9) * (1 + 0.1 * math.sin(i * 3))) for i in range(9)], 'black', 0.0015, 1, wr=None, edge=0.004)
item('costume_ghost')(_)
def patch(L, x, y, a, b, c, rz=0.0): P = [(x + p * a * math.cos(rz) - q * b * math.sin(rz), y + p * a * math.sin(rz) + q * b * math.cos(rz), 0) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; L.p(P, 'paint', 0.003, hexs(c), wr=None, edge=0.004); [L.line([(P[i][0] * (1 - t) + P[(i + 1) % 4][0] * t, P[i][1] * (1 - t) + P[(i + 1) % 4][1] * t) for t in (s, s + 0.09)], 0.0013, 'gauze', 1, 3, 0.001) for i in range(4) for s in (0.12, 0.42, 0.72)]
def straws(B, M, n=16, l=0.07, r=0.012): [B.tube([(B.R.uniform(-r, r), B.R.uniform(-r, r), 0), (math.cos(a) * l * 0.5, math.sin(a) * l * 0.5, B.R.uniform(0.002, 0.012)), (math.cos(a) * l, math.sin(a) * l, B.R.uniform(-0.006, 0.006))], 0.0014, 'straw', 3, B.R.uniform(0.8, 1.1), M) for a in [B.R.uniform(-0.75, 0.75) for _ in range(n)]]
def sackface(B, hi, M):
    B.lump((0.1, 0.085, 0.045), 'sack', hi, 3, 0.1, 2, 7, 1.08, M @ T(z=0.04), fine=0.02, base=-0.038); [B.lathe([(0.0155, 0), (0.0155, 0.004), (0.01, 0.0045)], 12, 'black', 1, M @ T(x, 0.02, 0.079, ry=x * 5)) for x in (-0.036, 0.036)]; B.add([(-0.011, -0.012, 0.084), (0.011, -0.012, 0.084), (0, 0.008, 0.087)], [(0, 1, 2)], 'paint', hexs('#b8522c'), M); P = [(x, -0.037 + 0.0 + 6 * x * x, 0.083 - 6 * x * x) for x in (-0.042, -0.021, 0, 0.021, 0.042)]; B.tube(P, 0.0017, 'black', 4, 1, M); [B.tube([(x, y - 0.007, z), (x, y + 0.007, z)], 0.0015, 'black', 4, 1, M) for x, y, z in P]
def _(B, hi):
    chk = lambda x, y: mix(hexs('#8a4a2c'), hexs('#d0b07c'), (0.5 if abs((x * 16) % 1 - 0.5) < 0.2 else 0) + (0.5 if abs((y * 16) % 1 - 0.5) < 0.2 else 0)); L = pile(B, hi, ['#5a4a38', '#6a5640', '#ffffff'], w=0.34, d=0.24, paint=chk); patch(L, 0.115, -0.07, 0.03, 0.028, '#3c5a74', 0.2); patch(L, -0.12, 0.075, 0.026, 0.024, '#a8862c', -0.3); [straws(B, T(q * 0.16, y, 0.03, rz=0 if q > 0 else math.pi)) for q, y in ((1, 0.05), (-1, -0.05))]; sackface(B, hi, T(-0.005, 0.005, 0.056, rz=0.1))
item('costume_scarecrow')(_)
def cone_hat(B, hi, M, c, band, R=0.15):
    n = 36 if hi else 20; C = hexs(c); turn(B, [(R, 0.006), (R * 0.8, 0.004), (0.08, 0.005), (0.075, 0.03), (0.055, 0.1), (0.036, 0.15)], n, 'paint', C, M, dz=lambda a, r: 0 if r < 0.1 else (r - 0.1) * 0.35 * math.sin(2 * a + 1) + 0.006, wob=lambda a, z: 1 + (0.05 * math.sin(a * 3 + z * 50) if z > 0.03 else 0)); B.tube([(0, 0, 0.14), (0.006, 0, 0.175), (0.024, 0.004, 0.2), (0.052, 0.008, 0.206), (0.075, 0.01, 0.193)], [0.0385, 0.027, 0.0175, 0.0105, 0.002], 'paint', 10, C, M); turn(B, [(0.078, 0.01), (0.0785, 0.012), (0.0725, 0.034), (0.07, 0.035)], n, 'paint', hexs(band), M); B.tube([(0.076 + (0.0 if a else 0), y, z) for a, y, z in ((0, -0.014, 0.012), (0, 0.014, 0.012), (0, 0.014, 0.034), (0, -0.014, 0.034), (0, -0.014, 0.012))], 0.0032, 'brass', 5, 1, M)
item('costume_witch')(lambda B, hi: (pile(B, hi, ['#2c2636', '#2c2636', '#3a3048'], w=0.36, d=0.26, wr=(0.012, 8, 0.7)), [B.tube([(x, -0.125 - 0.02 * (i % 2), 0.03), (x + 0.005, -0.15 - 0.02 * (i % 3), 0.005)], [0.009, 0.002], 'paint', 4, hexs('#3a3048')) for i, x in enumerate([-0.15 + 0.03 * j for j in range(11)])], cone_hat(B, hi, T(0, 0.01, 0.055, ry=-0.12, rz=0.5), '#1e1a26', '#6a3a7a')))
def _(B, hi):   # (the cape, its lining turned out, over a white shirt)
    L = Lay(B, hi, T(s=0.72), 87); L.p([(-0.29, -0.3), (-0.1, -0.35), (0.12, -0.35), (0.3, -0.29), (0.26, 0.02), (0.13, 0.28), (-0.13, 0.28), (-0.25, 0.02)], 'paint', 0.016, hexs('#1a1418'), None, (0.018, 9, 1.57, 0.12)); L.p([(0.02, -0.35), (0.3, -0.29), (0.26, 0.02), (0.13, 0.26), (0.03, 0.2), (0.09, -0.08)], 'paintS', 0.012, hexs('#8e1820'), None, (0.018, 10, 1.4, 0.12)); L.p([(-0.1, 0.02, 0), (0.1, 0.0, 0), (0.11, 0.22, 0), (-0.1, 0.23, 0)], 'paint', 0.015, hexs('#e8e4dc'), None, (0.006, 12, 1)); L.p([(-0.1, 0.02, 0), (-0.012, 0.03, 0), (0.0, 0.12), (-0.05, 0.225, 0), (-0.1, 0.22, 0)], 'paint', 0.006, hexs('#4a1218'), wr=None); L.p([(0.1, 0.0, 0), (0.008, 0.03, 0), (0.0, 0.12), (0.05, 0.22, 0), (0.11, 0.21, 0)], 'paint', 0.006, hexs('#4a1218'), wr=None); bow(B, hi, T(0, 0.15, 0.025, s=0.72), 'black', 0.42)
    for q in (-1, 1): B.sheet(lambda u, v: (q * (0.02 + 0.125 * u), 0.255 - 0.05 * u + 0.02 * v, 0.02 + 0.085 * v * math.sin(0.5 + 1.9 * u) + 0.0), 8, 5, 'paint', 0.004, 'paintS', tint=hexs('#241418'), M=T(s=0.72))
item('costume_vampire')(_)
def _(B, hi):
    L = pile(B, hi, ['#2c2a34', '#7a2420', '#ffffff'], w=0.33, d=0.23, paint=lambda x, y: hexs('#ece4d4') if (y * 26) % 1 > 0.42 else hexs('#26344e')); L.p(strip([(-0.17, -0.075), (0, -0.085), (0.17, -0.07)], 0.02), 'paint', 0.006, hexs('#a8281e'), wr=(0.004, 26, 0)); M = T(0.02, 0.03, 0.058, rz=0.3); B.lump((0.085, 0.09, 0.05), 'paint', hi, 3, 0.06, 1.6, 5, hexs('#a02820'), M @ T(z=0.02), fine=0.02, base=-0.018); [B.lump((0.0052, 0.0052, 0.002), 'white', False, 1, 0, 1, 1, 1, M @ T(math.cos(i * 2.4) * 0.011 * math.sqrt(i) * 1.9, math.sin(i * 2.4) * 0.011 * math.sqrt(i) * 1.9, 0.0705 - 0.0021 * i)) for i in range(1, 13)]; B.lump((0.02, 0.018, 0.015), 'paint', False, 2, 0.15, 2, 4, hexs('#8a201a'), M @ T(-0.095, 0.01, 0.018))
    for a in (2.8, 3.5): B.blade([(-0.1, 0.01, 0.02), (-0.13, 0.01 + 0.03 * math.cos(a * 3), 0.0), (-0.165, 0.05 * math.cos(a * 3), -0.03)], [0.01, 0.019, 0.004], 'paint', side=(0, 1, 0), tint=hexs('#a02820'), M=M)
    N = T(0.12, -0.05, 0.068, rz=-0.3); B.lathe([(0.026, 0), (0.026, 0.003), (0.015, 0.007), (0.002, 0.008)], 14, 'black', 1, N); B.tube([(-0.025, 0.004, 0.002), (-0.09, 0.03, 0.0), (-0.12, -0.02, -0.003)], 0.0022, 'black', 4, 1, N); B.tube([(0.025, 0.004, 0.002), (0.05, 0.03, -0.02), (0.07, 0.03, -0.055)], 0.0022, 'black', 4, 1, N)
item('costume_pirate')(_)
def skullmask(B, hi, M):
    c = hexs('#e8dfca'); B.lump((0.082, 0.098, 0.06), 'paint', hi, 3, 0.03, 2, 5, c, M @ T(z=0.03), fine=0.012, base=-0.028, f=lambda q, p: Vector((q.x * (1 if p.y > -0.2 else 1 - 0.36 * min(1, (-0.2 - p.y) * 2)), q.y, q.z)))
    for x in (-0.031, 0.031): B.lump((0.0195, 0.021, 0.008), 'hole', False, 2, 0.05, 2, 3, 1, M @ T(x, 0.006, 0.081, ry=x * 9))
    B.lump((0.008, 0.013, 0.006), 'hole', False, 2, 0, 1, 1, 1, M @ T(0, -0.03, 0.084)); [box(B, x - 0.0052, -0.068, 0.062, x + 0.0052, -0.05, 0.0785 - abs(x) * 0.25, 'white', 0.002, M) for x in (-0.03, -0.018, -0.006, 0.006, 0.018, 0.03)]; B.tube([(-0.036, -0.059, 0.066), (0, -0.059, 0.08), (0.036, -0.059, 0.066)], 0.0011, 'hole', 3, 1, M)
def _(B, hi):
    def bones(x, y): c = hexs('#1b1a1e'); w = hexs('#e6dfcc'); r = abs(x); return w if (r < 0.009 and abs((y * 40) % 1 - 0.5) < 0.38) or (0.012 < r < 0.085 - max(0, -0.02 - y) * 0.5 and abs(((y + r * r * 4) * 27) % 1 - 0.5) < 0.17 and y > -0.085) else c
    top(B, hi, T(-0.02, -0.02, 0, s=0.74), w=0.4, h=0.52, m='paint', front='none', collar='crew', tint=1.0, paint=bones, seed=89); skullmask(B, hi, T(0.11, 0.17, 0.0, rz=-0.35))
item('costume_skeleton')(_)
def ear(B, M, h, w, c, inner, tip=None): B.sheet(lambda u, v: ((u - 0.5) * 2 * w * (1 - v) ** 0.7, 0.012 * (1 - (2 * u - 1) ** 2), h * v), 6, 6, 'paint', 0.004, 'paint', tint=c, M=M); B.sheet(lambda u, v: ((u - 0.5) * 1.3 * w * (1 - v) ** 0.7, -0.0012 + 0.012 * (1 - (1.3 * u - 0.65) ** 2) - 0.0052, h * (0.08 + 0.72 * v)), 5, 5, 'paint', tint=inner, M=M)
def _(B, hi):   # (the fox: its mask on the wool collar, its tail round it)
    o, w, k = hexs('#b45a22'), hexs('#efe4d0'), hexs('#1c1614'); M = T(0.02, 0.02, 0.035, rz=0.2); B.tube([(math.cos(a) * 0.115 + 0.02, math.sin(a) * 0.1 + 0.02, 0.028) for a in [TAU * j / 26 for j in range(27)]], 0.03, 'furs', 9, 1, squash=0.85, wob=lambda a, s: 1 + 0.16 * nz(a * 2.5, s * 40)); b = len(B.v); B.lump((0.076, 0.082, 0.052), 'paint', hi, 3, 0.02, 2, 4, 1.0, M @ T(z=0.03), fine=0.01, base=-0.02, f=lambda q, p: Vector((q.x * (1 - 0.35 * max(0, -p.y)), q.y, q.z)))
    for i in range(b, len(B.v)): p = B.loc[i]; q = (M @ T(z=0.03)).inverted() @ B.v[i]; B.tint[i] = w if abs(q.x) > 0.02 - q.y * 0.55 and q.y < 0.012 else o
    B.tube([(0, -0.015, 0.075), (0, -0.05, 0.081), (0, -0.092, 0.07)], [0.028, 0.019, 0.009], 'paint', 10, o, M); B.tube([(0, -0.03, 0.062), (0, -0.088, 0.06)], [0.028, 0.012], 'paint', 10, w, M); B.lump((0.01, 0.009, 0.008), 'black', False, 2, 0, 1, 1, 1, M @ T(0, -0.098, 0.07)); [B.lump((0.012, 0.007, 0.004), 'black', False, 2, 0, 1, 1, 1, M @ T(q * 0.032, 0.012, 0.077, ry=q * 0.45, rz=q * 0.4)) for q in (-1, 1)]; [ear(B, M @ T(q * 0.046, 0.05, 0.055, rx=0.5, ry=q * 0.3), 0.066, 0.027, o, k) for q in (-1, 1)]
    P = smoothed([(-0.09, -0.06, 0.02), (-0.13, 0.02, 0.026), (-0.1, 0.12, 0.034), (0.0, 0.17, 0.034), (0.09, 0.165, 0.022)]); n = len(P); B.tube(P[:-3], [0.012 + 0.024 * math.sin(math.pi * 0.62 * j / (n - 1)) for j in range(n - 3)], 'furs', 9, 1, wob=lambda a, s: 1 + 0.12 * nz(a * 2, s * 45)); B.tube(P[-4:], [0.0345, 0.028, 0.018, 0.003], 'fleece', 9)
item('costume_animal')(_)
def _(B, hi):
    P0 = T(0, 0.02, 0.04, rx=-0.75); c = 9; W = lambda a, z: 1 + 0.055 * abs(math.cos(a * c / 2)) - 0.03; n = 54 if hi else 36; turn(B, [(0.03, 0.012), (0.09, 0.003), (0.13, 0.03), (0.143, 0.085), (0.13, 0.14), (0.09, 0.17), (0.04, 0.166), (0.012, 0.158)], n, 'pump', 1, P0, wob=W); B.tube([(0, 0, 0.16), (0.004, 0.0, 0.195), (0.022, 0.006, 0.222)], [0.021, 0.013, 0.015], 'stem', 7, 0.75, P0, wob=lambda a, s: 1 + 0.12 * math.cos(a * 5))
    def sur(a, z, k=1.0): r = {0: 0}.get(z, 0) or 0.143 * math.sqrt(max(0.05, 1 - ((z - 0.088) / 0.1) ** 2)); r *= W(a, z); return P0 @ Vector((math.cos(a) * (r * k), math.sin(a) * (r * k), z))
    def cut(P): Q = []; [Q.extend([tuple(P[i][q] * (1 - t / 4) + P[(i + 1) % len(P)][q] * t / 4 for q in (0, 1)) for t in range(4)]) for i in range(len(P))]; m = (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)); V = [sur(-math.pi / 2 + a, z, 1.012) for a, z in Q] + [sur(-math.pi / 2 + (a + m[0]) / 2, (z + m[1]) / 2, 1.012) for a, z in Q] + [sur(-math.pi / 2 + m[0], m[1], 1.012)]; k = len(Q); B.add(V, [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)] + [(k + i, k + (i + 1) % k, 2 * k) for i in range(k)], 'hole'); B.tube([Vector(v) for v in V[:k] + V[:1]], 0.0028, 'honey', 4, 0.9)
    for q in (-1, 1): cut([(q * 0.2, 0.093), (q * 0.55, 0.097), (q * 0.4, 0.132)][::q])
    cut([(-0.06, 0.077), (0.06, 0.077), (0, 0.095)]); cut([(-0.6, 0.066), (-0.42, 0.04), (-0.24, 0.036), (-0.2, 0.047), (-0.08, 0.047), (-0.05, 0.034), (0.08, 0.033), (0.12, 0.045), (0.24, 0.046), (0.27, 0.036), (0.42, 0.04), (0.6, 0.066), (0.3, 0.058), (0, 0.055), (-0.3, 0.058)])
    for i in range(11): a = TAU * i / 11; B.blade([(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((0.07, 0.012), (0.13, 0.009), (0.175, 0.012), (0.205, 0.002))], [0.02, 0.036, 0.024, 0.002], 'leafg', side=(-math.sin(a), math.cos(a), 0), tint=B.R.uniform(0.85, 1.1))
item('costume_pumpkin')(_)
def _(B, hi):
    L = pile(B, hi, ['#6c5640', '#7a6248', '#7a6248'], ['weave'] * 3, w=0.34, d=0.24, wr=(0.009, 8, 0.8)); L.p([(-0.155, -0.09), (-0.03, -0.1), (-0.02, 0.0), (-0.035, 0.1), (-0.15, 0.095), (-0.165, 0.0)], 'fleece', 0.02, 1, None, (0.004, 50, 0), edge=0.018); L.p([(0.0, -0.08, 0), (0.14, -0.09, 0), (0.15, 0.05), (0.09, 0.1), (0.0, 0.07, 0)], 'linen', 0.016, 1, None, (0.009, 10, 1.1)); P = coil(B, hi, 0.05, 0.006, 2.2, 'ropem', 0.012, 22); B.tube(P + [(0.075, -0.03, 0.02), (0.1, -0.075, 0.0)], 0.0056, 'ropem', 6, 1, T(0.065, 0.0, 0.078), wob=lambda a, s: 1 + 0.13 * math.cos(3 * a - s * 330))
item('costume_shepherd')(_)
def crown(B, hi, M):
    n = 40; V, F = [], []
    for k, (r, z0) in enumerate(((0.078, 0), (0.081, 0), (0.081, 1), (0.078, 1))):
        for j in range(n): a = TAU * j / n; z = 0.004 if not z0 else 0.042 + 0.04 * (1 - abs((j / 5) % 1 - 0.5) * 2) ** 1.0; V.append((math.cos(a) * r * (1 + z * 0.8), math.sin(a) * r * (1 + z * 0.8), z))
    F = [(k * n + j, k * n + (j + 1) % n, ((k + 1) % 4) * n + (j + 1) % n, ((k + 1) % 4) * n + j) for k in range(4) for j in range(n)]; B.add(V, F, 'goldbit', 0.95, M); [B.lump((0.0085, 0.0085, 0.0085), 'paintS', False, 2, 0, 1, 1, hexs(('#b01828', '#1c5a9a', '#1c8a4c')[i % 3]), M @ T(math.cos(a) * 0.084, math.sin(a) * 0.084, 0.026), fine=0) for i, a in enumerate([TAU * (j + 0.5) / 8 for j in range(8)])]; [B.lump((0.0055, 0.0055, 0.0055), 'white', False, 1, 0, 1, 1, 1, M @ T(math.cos(a) * 0.0855, math.sin(a) * 0.0855, 0.085), fine=0) for a in [TAU * (j + 0.5) / 8 for j in range(8)]]
def _(B, hi): L = pile(B, hi, ['#e4d8bc', '#7a2a3a', '#7a2a3a'], w=0.36, d=0.26, th=0.023, wr=(0.012, 7, 0.8)); L.p([(0.02, -0.13), (0.18, -0.12), (0.18, 0.11), (0.1, 0.12), (0.06, 0.0)], 'paintS', 0.008, hexs('#d4a440'), None, (0.012, 9, 1.4)); L.p(strip([(-0.17, -0.1), (-0.05, -0.125), (0.04, -0.125)], 0.017), 'fleece', 0.012, 1, wr=(0.003, 60, 0)); [L.p([(x - 0.004, -0.118), (x + 0.004, -0.118), (x, -0.106)], 'black', 0.002, 1, wr=None, k=0, edge=0.003) for x in (-0.13, -0.07, -0.01)]; crown(B, hi, T(-0.035, 0.03, 0.074, rz=0.3, ry=0.05))
item('costume_king')(_)
def _(B, hi):
    pile(B, hi, '#ece8e0', w=0.3, d=0.22, wr=(0.01, 9, 1)); B.tube(smoothed([(-0.14, -0.06, 0.063), (0, -0.075, 0.068), (0.14, -0.05, 0.063), (0.17, -0.1, 0.01), (0.12, -0.16, 0.004)]), 0.0045, 'goldbit', 6)
    for q in (-1, 1):
        M = T(q * 0.02, 0.03, 0.068, rz=q * 0.12, ry=q * 0.14)
        for r in range(3):
            for i in range(7 - r): a = (0.05 + 0.23 * i + 0.08 * r) ; l = (0.2 - 0.012 * i) * (1 - 0.24 * r); d = Vector((q * math.cos(a - 0.5), math.sin(a - 0.5), 0)); o = Vector((q * 0.012, 0.0, 0.004 + 0.005 * r)); B.blade([o + d * l * t + Vector((0, 0, 0.006 * math.sin(math.pi * t))) for t in (0.1, 0.4, 0.8, 1.0)], [0.008, 0.017, 0.018, 0.005], 'vane', side=(-d.y, d.x, 0), fold=0.18, M=M)
    B.tube([(math.cos(a) * 0.07, math.sin(a) * 0.07 - 0.02, 0.084 + 0.01 * math.sin(a)) for a in [TAU * j / 30 for j in range(31)]], 0.006, 'goldbit', 6, 1.1, wob=lambda a, s: 1 + 0.35 * abs(math.sin(s * 300)))
item('costume_angel')(_)
def _(B, hi):
    B.lump((0.15, 0.135, 0.085), 'gauze', hi, 3, 0.06, 1.5, 6, 1.02, T(0, -0.02, 0.075), fine=0.012, base=-0.073); [B.lump((0.013, 0.013, 0.01), 'coal', hi, 2, 0.15, 2, i, 1, T(0, -0.02 - 0.05 + i * 0.045, 0.158 - 0.014 * abs(i - 1)), 5) for i in range(3)]; P = smoothed([(-0.15, 0.03, 0.05), (-0.07, 0.075, 0.13), (0.04, 0.085, 0.14), (0.13, 0.05, 0.08), (0.17, -0.03, 0.02), (0.19, -0.1, 0.01)]); B.tube(P, 0.024, 'dredk', 8, 1, squash=0.55)
    M = T(-0.085, 0.13, 0.0, rx=-0.1, rz=0.3); n = 30; C = hexs('#22222a'); turn(B, [(0.1, 0.004), (0.098, 0.009), (0.064, 0.009), (0.062, 0.03), (0.066, 0.115), (0.064, 0.119), (0.004, 0.12)], n, 'paint', C, M, dz=lambda a, r: 0 if r < 0.09 else 0.01 * abs(math.cos(a))); turn(B, [(0.0625, 0.011), (0.0645, 0.012), (0.0645, 0.034), (0.063, 0.035)], n, 'ribbon', 1.2, M)
drops.mat('dredk', ['#7a1c1c', '#a82c28', '#c84038'], 'bands', scale=42, distort=0.5, detail=1)
item('costume_snowman')(_)
def _(B, hi):
    L = pile(B, hi, ['#5a3c24', '#7a5434', '#7a5434'], ['weave', 'weave', 'weave'], w=0.32, d=0.23, th=0.025); L.p([(-0.06, -0.1), (0.06, -0.1), (0.075, 0.0), (0.0, 0.05), (-0.075, 0.0)], 'gauze', 0.006, 1, None, (0.004, 14, 0)); M = T(0, 0.045, 0.082, rx=-0.55); B.tube([(math.cos(a) * 0.08, 0, math.sin(a) * 0.085 - 0.01) for a in [math.radians(-10 + 200 * j / 18) for j in range(19)]], 0.007, 'leather', 7, 0.5, M)
    for q in (-1, 1): B.tube(smoothed([(q * 0.035, 0, 0.066), (q * 0.055, 0.004, 0.11), (q * 0.05, 0.01, 0.155), (q * 0.07, 0.012, 0.19)]), 0.0115, 'feltm', 8, hexs('#8a6a48'), M); B.tube([(q * 0.054, 0.004, 0.112), (q * 0.09, 0.004, 0.135), (q * 0.1, 0.004, 0.158)], [0.011, 0.0105, 0.006], 'feltm', 7, hexs('#8a6a48'), M); B.tube([(q * 0.051, 0.01, 0.155), (q * 0.03, 0.01, 0.182)], [0.0105, 0.006], 'feltm', 7, hexs('#8a6a48'), M); B.sheet(lambda u, v: (q * (0.06 + 0.055 * v), (u - 0.5) * 0.034 * math.sin(math.pi * (0.2 + 0.78 * v)), 0.045 + 0.012 * v - 0.008 * (2 * u - 1) ** 2), 5, 6, 'weave', 0.005, tint=hexs('#6a4426'), M=M)
item('costume_reindeer')(_)
def strawhat(B, hi, M, s=1.0, band='ribbon'): n = 40 if hi else 22; M = M @ T(s=s); turn(B, [(0.2, 0.008), (0.17, 0.007), (0.13, 0.006), (0.1, 0.008), (0.096, 0.03), (0.09, 0.075), (0.076, 0.094), (0.045, 0.102), (0.004, 0.1)], n, 'strawh', 1, M, dz=lambda a, r: 0.0 if r < 0.1 else (r - 0.1) * (0.14 * math.sin(2 * a + 0.6) + 0.12)); turn(B, [(0.101, 0.012), (0.1, 0.014), (0.0965, 0.036), (0.0955, 0.036)], n, band, 1.0, M)
drops.mat('strawh', ['#a07c3a', '#cda75c', '#e4c880'], 'bands', scale=44, distort=1.6, detail=5)
def _(B, hi):
    chk = lambda x, y: mix(hexs('#a8302a'), hexs('#ecdcc4'), (0.5 if (x * 22) % 1 < 0.42 else 0) + (0.5 if (y * 22) % 1 < 0.42 else 0)); L = pile(B, hi, ['#46597a', '#46597a', '#ffffff'], w=0.35, d=0.25, paint=chk); L.p([(-0.16, -0.11), (-0.02, -0.115), (-0.03, 0.03), (-0.155, 0.04)], 'paint', 0.012, hexs('#4a6088'), None, (0.006, 10, 1), hem=0.01); L.p([(0.02, -0.12, 0), (0.17, -0.1, 0), (0.09, -0.02, 0)], 'paint', 0.01, hexs('#b02420'), lambda x, y: (1.6, 1.6, 1.6) if ((x * 60) % 1 - 0.5) ** 2 + ((y * 60) % 1 - 0.5) ** 2 < 0.05 else 1.0, (0.006, 12, 0.5)); strawhat(B, hi, T(0.02, 0.035, 0.066, rx=0.12, ry=0.06), 0.78)
item('costume_farmer')(_)
def _(B, hi):
    pile(B, hi, ['#8a7a5c', '#5a3a52', '#e4dcc8'], w=0.33, d=0.23); L = Lay(B, hi, T(-0.1, -0.06, 0.057, rz=0.3), 97); L.p([(-0.09, -0.05, 0), (0.09, -0.05, 0), (0.0, 0.06, 0)], 'paint', 0.012, hexs('#5a2a62'), lambda x, y: (4.5, 7, 4) if ((x * 50) % 1 - 0.5) ** 2 + ((y * 50) % 1 - 0.5) ** 2 < 0.06 else 1.0, (0.006, 12, 0.4))
    M = T(0.05, 0.03, 0.055); n = 40 if hi else 20; turn(B, [(0.058, 0.0), (0.066, 0.003), (0.082, 0.05), (0.088, 0.062), (0.082, 0.066), (0.074, 0.05), (0.004, 0.044)], n, 'willowin', 0.85, M, wob=lambda a, z: 1 + 0.035 * math.sin(a * 10 + (math.pi if (z * 90) % 2 > 1 else 0))); [B.tube([(math.cos(TAU * j / 20) * r, math.sin(TAU * j / 20) * r, z) for j in range(21)], 0.0042, 'willowin', 5, 0.95, M) for r, z in ((0.0745, 0.02), (0.0815, 0.04), (0.0885, 0.064))]; B.tube(smoothed([(-0.085, 0, 0.055), (-0.07, 0, 0.13), (0, 0, 0.165), (0.07, 0, 0.13), (0.085, 0, 0.055)]), 0.0055, 'willow', 6, 1.1, M)
    for i in range(46): a, r = i * 2.4, 0.0098 * math.sqrt(i + 0.5); B.lump((0.0098, 0.0098, 0.0098), 'paintS', False, 1, 0, 1, 1, hexs(('#4a1c50', '#5c2560', '#3a1440')[i % 3]), M @ T(math.cos(a) * r, math.sin(a) * r, 0.062 + 0.02 * (1 - r / 0.07) + 0.004 * (i % 2)), fine=0)
item('costume_grape_picker')(_)
