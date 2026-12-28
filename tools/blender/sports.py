"""sports.py: builds the two sports cars of the game (city phase 5), as light glTF binaries with the same moving parts, lamps and
empties as the supermini (tools/blender/hatch.py), so every car feature works on them:
  coupe      a front-engined two-seater: a long bonnet, the cabin far back, a big liftgate of glass, a ducktail.
  supercar   a mid-engined one: very low, the cabin ahead, the engine behind the seats under glass, intakes in its flanks, a wing.
Their make and model only in src/brands.js, invented; neither is the likeness of a real car.

Run it with Blender in the background (never while a headless Chrome runs on this Mac):
  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
      --python tools/blender/sports.py -- coupe assets/vehicles/coupe.glb [--renders DIR] [--open]

The shell is the supermini's loft (hatch.py build_shell, its STATIONS, prof and cls given here), the helpers offroad.py's. Same
frame: x to the left, y up, z forward, metres, the origin on the ground halfway between the axles.

Objects as the supermini's, but only two doors (door_fl, door_fr, window_fl, window_fr). In the supercar the luggage goes ahead and
the engine behind: there 'tailgate' (the lid of the luggage) is the front one and 'bonnet' (the engine's) the rear one, each hinged
where its own lid is (src/three/vehicle3d.js KIND_MOVES; src/drive.js SPEC mid).
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import offroad as O   # noqa: E402
import hatch as H     # noqa: E402  (its loft, its render set; its own main() does not run)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
KIND = argv[0] if argv else 'coupe'
OUT = os.path.abspath(argv[1] if len(argv) > 1 else KIND + '.glb')
RENDERS = argv[argv.index('--renders') + 1] if '--renders' in argv else None
OPEN = '--open' in argv
G, Part, FN, ramp = O.G, O.Part, O.FN, H.ramp

# ---- The two cars. Lines from the side and from above, as [(z, metres)] ----
# w: the widest of the lower body; ws: its shoulder; ym: the height of its waist, wm: how far in the waist is; yb: underside; top: the
# middle line; crest: how far the wings stand over the bonnet's middle line; belt
CARS = {
  'coupe': dict(
    nose=2.28, tail=-2.22, fz=1.31, track=0.795, r=0.345, tw=0.265, rim=0.246, ar=0.395,
    cowl=0.58, bon0=0.62, bon1=2.10, scr=-0.12, roof_end=-0.80, glass_end=-1.70, lid_end=-2.13, dh=0.56, df0=-0.74,
    w=[(-2.22, .79), (-2.19, .845), (-2.10, .895), (-1.92, .928), (-1.62, .942), (-1.31, .945), (-.95, .93), (-.62, .902), (.1, .893), (.6, .897), (.95, .915), (1.31, .925), (1.7, .915), (1.92, .892), (2.06, .855), (2.16, .80), (2.23, .72), (2.28, .60)],
    ws=[(-2.22, .77), (-2.19, .825), (-2.10, .88), (-1.92, .92), (-1.62, .94), (-1.31, .945), (-.95, .925), (-.62, .885), (.1, .872), (.6, .882), (.95, .905), (1.31, .915), (1.7, .90), (1.92, .872), (2.06, .83), (2.16, .77), (2.23, .69), (2.28, .57)],
    sh=[(-2.22, .64), (-2.12, .76), (-1.7, .82), (-1.31, .835), (-.8, .80), (.6, .775), (1.31, .80), (1.7, .765), (2.0, .68), (2.16, .60), (2.28, .50)],
    wm=[(-2.22, 0), (-1.0, .0), (-.6, .022), (.3, .03), (.8, .015), (1.0, 0), (2.28, 0)],
    yb=[(-2.22, .34), (-2.10, .27), (-1.92, .18), (-1.72, .13), (1.72, .13), (2.0, .15), (2.2, .19), (2.28, .23)],
    top=[(-2.22, .70), (-2.195, .84), (-2.16, .955), (-2.12, .955), (-2.02, .928), (-1.85, .925), (-1.70, .955), (-1.35, 1.09), (-1.05, 1.18), (-.80, 1.235), (-.50, 1.272), (-.25, 1.28), (-.12, 1.268), (.58, .915), (.62, .908), (1.0, .885), (1.45, .83), (1.8, .762), (2.0, .708), (2.10, .672), (2.18, .63), (2.24, .58), (2.28, .52)],
    crest=[(.58, .0), (.9, .012), (1.31, .025), (1.75, .022), (2.0, .0), (2.28, -.02)],
    belt=[(-2.22, .90), (-1.31, .925), (-.7, .895), (.58, .865)],
    seat=(.38, .31, -.46), hub=(.38, .705, .045), eye=(.38, 1.05, -.44), dash=(.21, .895, .50), dial=.875, boot=(0, .60, -1.55), engine=(1.02, .55, .80, 1.62)),
  'supercar': dict(
    nose=2.32, tail=-2.20, fz=1.33, track=0.825, r=0.345, tw=0.285, rim=0.250, ar=0.392,
    cowl=1.06, bon0=1.10, bon1=2.10, scr=.20, roof_end=-.46, glass_end=-1.12, lid_end=-1.95, dh=.84, df0=-.52,
    w=[(-2.20, .84), (-2.17, .885), (-2.08, .94), (-1.9, .975), (-1.6, .985), (-1.33, .985), (-.95, .975), (-.6, .935), (.0, .92), (.6, .925), (.95, .95), (1.33, .965), (1.72, .955), (1.94, .925), (2.08, .88), (2.19, .81), (2.27, .70), (2.32, .56)],
    ws=[(-2.20, .82), (-2.17, .865), (-2.08, .925), (-1.9, .965), (-1.6, .98), (-1.33, .98), (-.95, .955), (-.6, .885), (.0, .86), (.6, .875), (.95, .92), (1.33, .945), (1.72, .93), (1.94, .895), (2.08, .845), (2.19, .775), (2.27, .66), (2.32, .52)],
    sh=[(-2.20, .60), (-2.10, .74), (-1.7, .80), (-1.33, .815), (-.9, .79), (-.5, .74), (.6, .715), (1.0, .755), (1.33, .775), (1.7, .72), (2.0, .60), (2.18, .50), (2.32, .40)],
    wm=[(-2.20, 0), (-1.02, 0), (-.98, .075), (-.66, .09), (-.62, .035), (.3, .04), (.8, .02), (1.0, 0), (2.32, 0)],
    yb=[(-2.20, .36), (-2.05, .27), (-1.9, .18), (-1.72, .115), (1.72, .115), (2.0, .13), (2.2, .15), (2.32, .18)],
    top=[(-2.20, .68), (-2.17, .80), (-2.12, .865), (-1.95, .87), (-1.6, .905), (-1.12, .99), (-.80, 1.075), (-.46, 1.142), (-.2, 1.165), (.05, 1.163), (.20, 1.148), (1.06, .80), (1.10, .79), (1.4, .725), (1.75, .635), (2.0, .56), (2.10, .53), (2.2, .49), (2.27, .455), (2.32, .41)],
    crest=[(1.06, .0), (1.2, .04), (1.36, .062), (1.65, .06), (1.95, .02), (2.1, .0), (2.32, -.015)],
    belt=[(-2.20, .84), (-1.33, .87), (-.6, .825), (.4, .775), (1.06, .755)],
    seat=(.38, .255, -.13), hub=(.38, .64, .375), eye=(.38, .995, -.11), dash=(.50, .775, .84), dial=.80, boot=(0, .42, 1.55), engine=None),
}
C = CARS[KIND]
MID = KIND == 'supercar'
FZ, RZ, R, AR = C['fz'], -C['fz'], C['r'], C['ar']
NOSE, TAIL, COWL, BON0, BON1 = C['nose'], C['tail'], C['cowl'], C['bon0'], C['bon1']
SCR_TOP, ROOF_END, GLASS_END, LID_END, DH, DF0 = C['scr'], C['roof_end'], C['glass_end'], C['lid_end'], C['dh'], C['df0']
HUB, EYE = C['hub'], C['eye']
INTAKE = (-.98, -.66)       # (the supercar's flanks: where the air goes in, behind the doors)
YM = .47
O.COLORS.update({
  'paint': ((0.52, 0.02, 0.02) if not MID else (0.75, 0.24, 0.02), 0.3, 0.0, 1.0), 'roof': ((0.02, 0.02, 0.022), 0.25, 0.0, 1.0),
  'plate': ((0.85, 0.84, 0.80), 0.5, 0.0, 1.0), 'rim': ((0.20, 0.205, 0.215), 0.3, 0.7, 1.0), 'seat': ((0.09, 0.04, 0.03), 0.8, 0.0, 1.0),
})


# ---- The shell ----
def arch_y(z):
  for a in (FZ, RZ):
    d = z - a
    if abs(d) < AR + 1e-6: return R + math.sqrt(max(0.0, AR * AR - d * d))
  return None


def prof(z):
  """The half profile at z (hatch.py PROFILE): 11 (x, y) points, x >= 0."""
  w, ws, wm, sh, yb, T, a = (ramp(z, C[k]) for k in ('w', 'ws', 'wm', 'sh', 'yb', 'top', 'w'))
  a = arch_y(z)
  lo = (lambda y: max(y, a)) if a is not None else (lambda y: y)
  xw = min(0.50, w - 0.15)
  P = [[0.0, yb], [xw, yb], [xw, lo(yb)], [w - 0.09, lo(yb)], [w - 0.012, lo(yb + 0.085)], [w - wm, lo(YM)], [ws, lo(sh)]]
  if z >= COWL - 1e-6:   # the wing's crest, over the wheel; the shut line; the bonnet, lower in the middle
    cr = ramp(z, C['crest'])
    P += [[ws - 0.055, T + cr - 0.018], [ws - 0.17, T + cr], [0.36, T + cr * 0.15 - 0.004], [0.0, T]]
  else:
    yB = ramp(z, C['belt'])
    xB = ws - 0.085
    yR = T - 0.034
    xR = xB - (0.46 if MID else 0.42) * max(0.0, yR - yB)
    back = z < ROOF_END
    P += [[xB, yB], [xR, yR], [min(xR - 0.07, 0.56), T - (0.014 if back else 0.010)], [0.0, T]]
  M = {4: .30, 5: .20, 6: .10, 7: .045, 8: .026, 9: .008, 10: 0.0}
  if z < COWL - 1e-6:
    for k in range(10, 3, -1): P[k][1] = min(P[k][1], T - M[k])
  for k in range(1, 9): P[k][1] = max(P[k][1], P[k - 1][1])
  return [tuple(p) for p in P]


def stations():
  Z = {NOSE, TAIL, COWL, BON0, BON1, SCR_TOP, ROOF_END, GLASS_END, LID_END, DH, DF0}
  Z |= {z for z, _ in C['top']} | {z for z, _ in C['w']}
  for a in (FZ, RZ): Z |= {a + AR * k for k in (-1, -.93, -.75, -.5, -.25, 0, .25, .5, .75, .93, 1)}
  edge = {a + e * (AR + .014) for a in (FZ, RZ) for e in (-1, 1)}   # (the arches come down upright to the sill)
  Z |= edge
  if MID: Z |= {-.98, -1.02, -.66, -.62, -.60, .5}
  Z |= {DF0 - .10}
  out = []
  key = {NOSE, TAIL, COWL, BON0, BON1, SCR_TOP, ROOF_END, GLASS_END, LID_END, DH, DF0, FZ - AR, FZ + AR, RZ - AR, RZ + AR} | edge
  for z in sorted(Z, reverse=True):   # (no two nearer than 2.5 cm, unless both matter)
    if out and out[-1] - z < 0.025:
      if z in key and out[-1] not in key: out[-1] = z
      elif z in key and out[-1] - z > 1e-4: out.append(z)
      continue
    out.append(z)
  return out


LID, HOOD = ('bonnet', 'tailgate') if MID else ('tailgate', 'bonnet')   # (what the rear lid and the front one are: see the head)


def cls(k, z):
  """The part and material of band k (hatch.py cls) round z."""
  if k <= 3: return 'body', 'trim'
  if DF0 < z < DH:
    if 4 <= k <= 6: return 'door_f', 'paint'
    if k == 7: return 'window_f', 'glass'
  if MID and k in (4, 5) and INTAKE[0] < z < INTAKE[1] and k == 5: return 'body', 'trim'
  if k == 7:
    if DH <= z < COWL: return 'body', 'glass'                               # the little pane ahead of the door
    if DF0 - .10 < z < DF0: return 'body', 'roof'                            # the pillar behind it, black
    if (not MID) and -1.28 < z < DF0 - .10: return 'body', 'glass'           # the rear side window
  if k in (8, 9) and BON0 < z < BON1: return HOOD, 'paint'
  if k in (8, 9) and COWL < z < BON0: return 'body', 'trim'
  if k == 9 and SCR_TOP < z < COWL: return 'body', 'glass'
  if k == 8 and SCR_TOP < z < COWL: return 'body', 'roof'
  if k in (8, 9) and ROOF_END < z < SCR_TOP: return 'body', 'roof' if (MID or k == 9) else 'paint'
  if k == 9 and LID_END < z < ROOF_END:
    if z > GLASS_END: return LID, 'glass'
    return LID, 'paint'
  if MID and k == 8 and LID_END < z < GLASS_END: return LID, 'paint'
  return 'body', 'paint'


# (the middle its faces are turned away from: lower where the car is low, or the bonnet and the nose would be under it)
def core(z): return min(.60, ramp(z, C['top']) * .62)


def ref_out(k): return (lambda c: (0.0, 1.5, max(-.9, min(.9, c.z)))) if k <= 3 else (lambda c: (0.0, core(c.z), max(-1.2, min(1.2, c.z))))


def ref_in(c): return (2 * c.x, 2 * c.y - core(c.z), c.z)


def inward(p, d=0.035):
  x, y, z = p
  m = core(z)
  l = math.hypot(x, y - m) or 1
  return (x - d * x / l, y - d * (y - m) / l, z)


def decal(part, mat, zs, k, u0, u1, fn=0, s=1, off=0.008, k1=None):
  """hatch.py's, from this car's own middle."""
  k1 = k if k1 is None else k1
  A = lambda p: (0.0, core(p[2]), max(-1.2, min(1.2, p[2])))
  lift = lambda p: tuple(Vector(p) + (Vector(p) - Vector(A(p))).normalized() * off)
  for za, zb in zip(zs, zs[1:]):
    part.add([lift(H.surf(za, k, u0, s)), lift(H.surf(za, k1, u1, s)), lift(H.surf(zb, k1, u1, s)), lift(H.surf(zb, k, u0, s))], [(0, 1, 2, 3)], mat, ref=lambda c: A(tuple(c)), fn=fn)


for k, v in dict(ref_out=ref_out, ref_in=ref_in, inward=inward, prof=prof, cls=cls, STATIONS=stations(), NOSE=NOSE, TAIL=TAIL, COWL=COWL, RZ=RZ, FZ=FZ, AR=AR).items(): setattr(H, k, v)


def surf_x(z, k): return H.prof(z)[k][0]


# ---- What is inside, the bays, the details at both ends ----
def slab(B, x0, x1, y0, y1, z0, z1, mat, fn=0):
  """A box across, x0 half wide at its foot and x1 at its top."""
  B.hexa([(-x0, y0, z0), (x0, y0, z0), (x0, y0, z1), (-x0, y0, z1), (-x1, y1, z0), (x1, y1, z0), (x1, y1, z1), (-x1, y1, z1)], mat, fn)


def seat(B, x, y, z):
  """A bucket seat: cushion, back leaning with its head part of it, the side bolsters."""
  w = 0.23
  B.box(x - w, x + w, y - 0.16, y - 0.10, z - 0.20, z + 0.30, 'cabin')
  B.box(x - w + .05, x + w - .05, y - 0.10, y - 0.02, z - 0.18, z + 0.34, 'seat')
  for s in (-1, 1):
    B.hexa([(x + s * w, y - .10, z - .18), (x + s * (w - .05), y - .10, z - .18), (x + s * (w - .05), y - .10, z + .32), (x + s * w, y - .10, z + .32),
            (x + s * w, y + .05, z - .18), (x + s * (w - .04), y + .05, z - .18), (x + s * (w - .04), y + .015, z + .28), (x + s * w, y + .015, z + .28)], 'cabin')
    B.hexa([(x + s * w, y - .02, z - .27), (x + s * (w - .06), y - .02, z - .27), (x + s * (w - .06), y - .02, z - .10), (x + s * w, y - .02, z - .10),
            (x + s * (w - .02), y + .48, z - .40), (x + s * (w - .07), y + .48, z - .40), (x + s * (w - .07), y + .48, z - .27), (x + s * (w - .02), y + .48, z - .27)], 'cabin')
  B.hexa([(x - .17, y - .02, z - .27), (x + .17, y - .02, z - .27), (x + .17, y - .02, z - .15), (x - .17, y - .02, z - .15),
          (x - .16, y + .54, z - .41), (x + .16, y + .54, z - .41), (x + .16, y + .54, z - .31), (x - .16, y + .54, z - .31)], 'seat')
  B.hexa([(x - .15, y + .54, z - .41), (x + .15, y + .54, z - .41), (x + .15, y + .54, z - .31), (x - .15, y + .54, z - .31),
          (x - .10, y + .74, z - .45), (x + .10, y + .74, z - .45), (x + .10, y + .74, z - .37), (x - .10, y + .74, z - .37)], 'seat')


def build_inside(B):
  T, K = 'trim', 'cabin'
  zd, yd, zs = C['dash']                                                                  # the dash: its face's z, its top's height, the screen's foot
  zs = COWL - 0.03
  sx, sy, sz = C['seat']
  floor = 0.17
  zb = sz - 0.52                                                                           # behind the seats
  B.box(-0.74, 0.74, floor - .02, floor, zb, zd + .32, 'seat')                             # carpet
  B.box(-0.74, 0.74, floor, yd - .30, zd + .32, zd + .35, K)                               # the bulkhead at the feet
  yt = ramp(zs, C['top']) - 0.012
  B.hexa([(-0.78, yd - .30, zd + .02), (0.78, yd - .30, zd + .02), (0.78, yd - .30, zs), (-0.78, yd - .30, zs),
          (-0.78, yd, zd - .03), (0.78, yd, zd - .03), (0.78, min(yt, yd + .05), zs), (-0.78, min(yt, yd + .05), zs)], K)   # the dashboard
  B.box(-0.62, -0.22, yd - .255, yd - .135, zd - .004, zd + .001, T)                       # the glovebox's mouth
  B.box(0.20, 0.56, C['dial'] - .06, C['dial'] + .045, zd - .035, zd + .10, K)             # the binnacle
  for x in H.DIALS: B.cyl(0.042, zd - .042, zd - .036, 16, 'dial', at=(x, C['dial'], 0), axis='z')
  B.hexa([(-0.13, yd - .11, zd - .035), (0.13, yd - .11, zd - .035), (0.13, yd - .11, zd - .01), (-0.13, yd - .11, zd - .01),
          (-0.13, yd + .03, zd - .02), (0.13, yd + .03, zd - .02), (0.13, yd + .03, zd + .005), (-0.13, yd + .03, zd + .005)], T)   # the screen
  B.hexa([(-0.11, floor, zb), (0.11, floor, zb), (0.11, floor, zd + .05), (-0.11, floor, zd + .05),
          (-0.10, sy + .06, zb), (0.10, sy + .06, zb), (0.10, yd - .16, zd + .05), (-0.10, yd - .16, zd + .05)], K)     # the high tunnel
  gz = zd - .30
  gy = sy + .06 + (yd - .16 - sy - .06) * (gz - zb) / (zd + .05 - zb)
  B.box(-0.012, 0.012, gy, gy + .07, gz - .012, gz + .012, K); B.box(-0.026, 0.026, gy + .07, gy + .11, gz - .022, gz + .022, 'chrome')
  for s in (1, -1): seat(B, s * sx, sy, sz)
  B.box(-0.74, 0.74, floor, sy + .52, zb - .03, zb, K)                                     # the wall behind the seats
  # the steering column
  d = Vector((0, -math.sin(H.STEER_TILT), math.cos(H.STEER_TILT)))
  a = Vector(HUB) + d * 0.03
  col = Part('col'); col.cyl(0.032, 0, 0.27, 8, K, axis='z')
  rot = Matrix.Rotation(H.STEER_TILT, 4, 'X')
  o, kk = len(B.v), B.mi(K)
  B.v += [tuple(rot @ Vector(p) + a) for p in col.v]; B.fn += [0] * len(col.v)
  for f in col.f: B.f.append(tuple(o + i for i in f)); B.mat.append(kk); B.smooth.append(False)
  # the front bay (an engine in the coupe, the luggage's tub in the supercar) and the rear one
  z0, z1 = BON0 + .03, BON1 - .04
  wy = min(ramp(z1, C['top']), ramp(z0, C['top'])) - .05
  B.box(-0.70, 0.70, .24, .27, z0, z1, T); B.boxs(.70, .72, .24, wy, z0, FZ - .20, T); B.boxs(.46, .49, .24, wy, FZ - .45, z1, T)
  B.box(-0.70, 0.70, .24, ramp(z0, C['top']) - .04, z0 - .02, z0, T); B.box(-0.60, 0.60, .24, wy, z1, z1 + .02, T)
  if not MID:
    B.box(-0.24, 0.24, .30, .72, .86, 1.48, 'rim')                                         # a straight six, well back
    B.box(-0.20, 0.20, .72, .775, .90, 1.44, 'red'); B.box(-0.03, 0.03, .775, .785, .92, 1.42, 'chrome')
    B.box(0.27, 0.44, .50, .70, .74, .94, T); B.box(-0.44, -0.28, .50, .70, 1.0, 1.4, T); B.box(-0.42, 0.42, .27, .60, 1.80, 1.86, T)
    # the boot under the glass
    B.box(-0.66, 0.66, .50, .53, -2.06, zb - .03, 'seat'); B.boxs(.66, .69, .50, .88, -2.06, zb - .03, K); B.box(-0.66, 0.66, .50, .84, -2.09, -2.06, K)
  else:
    B.box(-0.44, 0.44, .27, .30, z0 + .02, z1, 'seat')                                     # the tub's floor
    # the engine, across the middle behind the seats, under the glass: a V of eight
    B.box(-0.70, 0.70, .24, .27, -2.0, zb - .05, T)
    B.box(-0.26, 0.26, .30, .66, -1.50, -.80, 'rim')
    for s in (-1, 1):
      B.hexa([(s * .06, .66, -1.46), (s * .30, .60, -1.46), (s * .30, .60, -.84), (s * .06, .66, -.84), (s * .10, .80, -1.46), (s * .33, .71, -1.46), (s * .33, .71, -.84), (s * .10, .80, -.84)], 'red')
      for i in range(4): B.cyl(.022, -.05, .05, 6, 'chrome', at=(s * .17, .80, -1.36 + i * .14), axis='x')
    B.box(-0.05, 0.05, .74, .84, -1.44, -.86, 'chrome')
    B.boxs(.62, .66, .27, .78, -1.9, zb - .05, T)
  # ---- the front ----
  if not MID:
    # one wide mouth low in the nose, its bars, an intake at each side, the splitter; its badge on the bonnet's lip
    slab(B, .40, .50, .235, .45, NOSE - .03, NOSE + .004, T)
    for i in range(5): slab(B, .40 + .10 * (i + .5) / 5 - .02, .40 + .10 * (i + .5) / 5 - .02, .255 + i * .04, .262 + i * .04, NOSE + .004, NOSE + .010, 'chrome')
    for s in (-1, 1): B.hexa([(s * .565, .25, 2.20), (s * .765, .27, 2.10), (s * .765, .27, 2.215), (s * .565, .25, 2.300), (s * .585, .40, 2.20), (s * .785, .42, 2.10), (s * .785, .42, 2.205), (s * .585, .40, 2.298)], T)
    slab(B, .62, .60, .185, .205, NOSE - .22, NOSE + .035, T)
    B.box(-.045, .045, .505, .55, NOSE - .02, NOSE + .003, 'chrome')
  else:
    # two mouths, wide and deep, and between them the plate's place; the splitter, long
    for s in (-1, 1): B.hexa([(s * .20, .20, 2.24), (s * .70, .21, 2.16), (s * .70, .21, 2.285), (s * .20, .20, 2.334), (s * .26, .345, 2.24), (s * .75, .37, 2.13), (s * .75, .37, 2.262), (s * .26, .345, 2.332)], T)
    for s in (-1, 1): B.hexa([(s * .44, .205, 2.27), (s * .47, .205, 2.27), (s * .47, .205, 2.325), (s * .44, .205, 2.328), (s * .49, .355, 2.25), (s * .52, .36, 2.25), (s * .52, .36, 2.316), (s * .49, .355, 2.319)], 'paint')
    slab(B, .74, .70, .135, .155, NOSE - .30, NOSE + .03, T)
    B.box(-.04, .04, .36, .40, NOSE - .02, NOSE + .003, 'chrome')
  # ---- the sills' blades ----
  for s in (-1, 1): B.box(s * .80, s * (.925 if MID else .905), .105, .125, RZ + AR + .05, FZ - AR - .05, T)
  # ---- the tail ----
  z = TAIL
  slab(B, .70, .74, .30, .47, z - .012, z + .02, T)                                        # the black lower part, and the diffuser's fins
  for x in (-.42, -.21, 0, .21, .42): B.box(x - .008, x + .008, .17, .36, z - .03, z + .34, T)
  slab(B, .56, .60, .17, .19, z - .02, z + .4, T)
  B.box(-.26, .26, .49, .60, z - .016, z - .006, 'plate'); B.box(-.27, .27, .48, .61, z - .008, z + .004, T)
  if not MID:
    for s in (-1, 1):
      for x in (.50, .61): B.cyl(.045, z - .035, z + .16, 12, 'chrome', at=(s * x, .36, 0), axis='z'); B.cyl(.034, z - .037, z - .03, 12, T, at=(s * x, .36, 0), axis='z')
  else:
    for x in (-.10, .10): B.cyl(.058, z - .035, z + .16, 14, 'chrome', at=(x, .39, 0), axis='z'); B.cyl(.045, z - .037, z - .03, 14, T, at=(x, .39, 0), axis='z')
    slab(B, .70, .74, .615, .72, z - .006, z + .02, T)                                     # the grille over the plate, where the heat goes out
    # the wing, on two blades
    B.boxs(.50, .52, .84, 1.04, -2.10, -1.94, T)
    B.hexa([(-.88, 1.03, -2.22), (.88, 1.03, -2.22), (.88, 1.015, -1.93), (-.88, 1.015, -1.93), (-.88, 1.05, -2.22), (.88, 1.05, -2.22), (.88, 1.04, -1.95), (-.88, 1.04, -1.95)], 'roof')
    B.boxs(.88, .892, 1.0, 1.07, -2.225, -1.93, 'roof')
    # its flanks: the blade across the mouth of each intake
    for s in (-1, 1): B.hexa([(s * .86, .52, -.97), (s * .90, .52, -.97), (s * .875, .52, -.66), (s * .84, .52, -.66), (s * .875, .545, -.97), (s * .915, .545, -.97), (s * .885, .545, -.66), (s * .85, .545, -.66)], 'paint')


def door_extras(D, s):
  T = 'trim'
  zh = DF0 + .17
  P = prof(zh)
  xs, yh = P[6][0], P[6][1] - .035
  D.box(s * (xs - .02), s * (xs + .012), yh - .012, yh + .012, zh - .08, zh + .08, T)       # the handle, almost flush
  D.box(s * (xs - .125), s * (xs - .10), yh - .13, yh - .07, DH - .40, DH - .16, T)          # the card's pull
  zm = DH - (.12 if MID else .10)
  Q = prof(zm)
  xb, yb = Q[7][0], Q[7][1]
  D.box(s * (xb - .02), s * (xb + .09), yb + .015, yb + .035, zm - .02, zm + .02, 'roof')
  D.hexa([(s * (xb + .06), yb + .02, zm - .045), (s * (xb + .20), yb + .03, zm - .02), (s * (xb + .20), yb + .03, zm + .02), (s * (xb + .06), yb + .02, zm + .045),
          (s * (xb + .06), yb + .115, zm - .045), (s * (xb + .20), yb + .105, zm - .02), (s * (xb + .20), yb + .105, zm + .02), (s * (xb + .06), yb + .115, zm + .045)], 'roof')
  D.box(s * (xb + .075), s * (xb + .19), yb + .035, yb + .10, zm - .049, zm - .044, 'glass')
  return (s * (xs - .11), yh - .10, DH - .28), (s * (xs + .03), yh, zh)


def build_glovebox():
  zd, yd, _ = C['dash']
  L = Part('glovebox_lid')
  L.box(-.625, -.215, yd - .26, yd - .13, zd - .014, zd - .004, 'cabin'); L.box(-.45, -.39, yd - .15, yd - .138, zd - .018, zd - .014, 'chrome')
  return L.build((-.42, yd - .26, zd - .009))


def build_wipers():
  out = []
  y0, y1 = ramp(COWL, C['top']), ramp(SCR_TOP, C['top'])
  for name, x, n in (('wiper_l', .44, .60), ('wiper_r', -.16, .50)):
    W = Part(name)
    y = y0 + .02
    z = COWL + (SCR_TOP - COWL) * (y - y0) / (y1 - y0) + .012
    W.box(x - n, x, y, y + .012, z - .006, z + .006, 'trim'); W.box(x - .025, x + .012, y - .008, y + .016, z - .012, z + .01, 'trim')
    out.append(W.build((x, y, z)))
  return out


def build_needles():
  out = []
  zd = C['dash'][0]
  for name, x, a in (('needle_speed', H.DIALS[0], math.radians(-45)), ('needle_fuel', H.DIALS[1], 0.0)):
    N = Part(name)
    c, d = Vector((x, C['dial'], zd - .044)), Vector((math.cos(a), math.sin(a), 0))
    N.bar(c - d * .006, c + d * .035, .004, .002, 'amber')
    out.append(N.build(tuple(c)))
  return out


def build_lights():
  L, F = Part('lights'), FN
  st = [z for z in H.STATIONS]
  span = lambda a, b: [z for z in st if a - 1e-6 <= z <= b + 1e-6]
  z = TAIL - .006
  zd = C['dash'][0]
  for s in (1, -1):
    ind = F['ind_l' if s > 0 else 'ind_r']
    if not MID:   # long eyes over the wings' ends, a line of light under them
      decal(L, 'trim', span(1.72, 2.24), 5, .78, 1, 0, s, off=.004); decal(L, 'trim', span(1.72, 2.24), 6, 0, .98, 0, s, off=.004); decal(L, 'lamp', span(1.88, 2.20), 6, .16, .90, F['head'], s, off=.009)
      decal(L, 'lamp', span(1.78, 2.24), 5, .84, .92, F['position'], s, off=.010); decal(L, 'amber', span(1.78, 1.88), 6, .25, .85, ind, s, off=.009)
      # the tail: a red line right across, each end round its corner; the amber under it
      L.hexa([(s * .0, .628, z - .004), (s * .765, .628, z - .004), (s * .765, .628, z + .02), (s * .0, .628, z + .02), (s * .0, .73, z - .003), (s * .765, .735, z + .012), (s * .765, .735, z + .03), (s * .0, .73, z + .02)], 'trim')
      L.hexa([(s * .0, .672, z - .011), (s * .75, .668, z - .011), (s * .75, .668, z + .02), (s * .0, .672, z + .02), (s * .0, .70, z - .009), (s * .75, .715, z - .006), (s * .75, .715, z + .02), (s * .0, .70, z + .02)], 'red', fn=F['tail'])
      decal(L, 'red', span(TAIL, -2.05), 5, .62, .95, F['tail'], s, off=.007)
      L.box(s * .50, s * .74, .638, .660, z - .010, z + .01, 'amber', fn=ind)
    else:   # sharp ones, low, in the wings; the line of light like a hook
      decal(L, 'trim', span(1.66, 2.20), 5, .84, 1, 0, s, off=.004); decal(L, 'trim', span(1.66, 2.20), 6, 0, .98, 0, s, off=.004); decal(L, 'lamp', span(1.84, 2.12), 6, .16, .90, F['head'], s, off=.009)
      decal(L, 'lamp', span(1.66, 2.20), 5, .90, .97, F['position'], s, off=.010); decal(L, 'amber', span(1.70, 1.84), 6, .35, .88, ind, s, off=.009)
      # behind, at each side two bars leaning in, one over the other
      for y in (.735, .675): L.hexa([(s * .38, y, z - .008), (s * .80, y - .012, z - .008), (s * .80, y - .012, z + .03), (s * .38, y, z + .03), (s * .40, y + .026, z - .006), (s * .80, y + .02, z - .006), (s * .80, y + .02, z + .03), (s * .40, y + .026, z + .03)], 'red', fn=F['tail'])
      L.box(s * .44, s * .72, .640, .656, z - .006, z + .02, 'amber', fn=ind)
    L.box(s * .30, s * .40, .43, .455, TAIL - .018, TAIL - .010, 'lamp' if s > 0 else 'red', fn=F['reverse' if s > 0 else 'fog_rear'])
    zm = DH - (.12 if MID else .10)
    Q = prof(zm)
    L.box(s * (Q[7][0] + .13), s * (Q[7][0] + .205), Q[7][1] + .06, Q[7][1] + .072, zm + .032, zm + .042, 'amber', fn=ind)
    L.cyl(.026, 0, .012, 10, 'lamp', at=(s * (.66 if not MID else .60), .335 if not MID else .28, 2.215 if not MID else 2.245), axis='z', fn=F['fog_front'])
  L.box(-.05, .05, .612, .620, TAIL - .022, TAIL - .008, 'lamp', fn=F['plate'])
  yr = ramp(SCR_TOP - .30, C['top']) - .062
  L.box(-.08, .08, yr, yr + .012, SCR_TOP - .34, SCR_TOP - .24, 'lamp', fn=F['dome'])
  for x, k in ((.355, 'tell_ind'), (.37, 'tell_high'), (.385, 'tell_warn')): L.box(x - .005, x + .005, C['dial'] + .022, C['dial'] + .032, zd - .040, zd - .0365, 'tell', fn=F[k])
  return L.build(attr=True)


def build_wheel(name, side):
  """Ten slim spokes in pairs, a deep dish, the brake's disc behind them."""
  W = Part(name)
  h, RIM = C['tw'] / 2, C['rim']
  W.lathe([(RIM + .006, -h + .02), (R - .035, -h), (R - .010, -h + .012), (R, -h + .035), (R, h - .035), (R - .010, h - .012), (R - .035, h), (RIM + .006, h - .02)], 26, 'tyre', sign=side)
  W.lathe([(RIM + .008, h - .018), (RIM - .004, h - .024), (RIM - .018, h - .060)], 24, 'rim', sign=side, smooth=False, inside=-1)
  W.lathe([(RIM - .018, h - .060), (RIM - .030, h - .13), (.0001, h - .13)], 20, 'trim', sign=side, smooth=False, inside=-1)
  W.lathe([(.185, h - .118), (.075, h - .118)], 20, 'chrome', sign=side, smooth=False, inside=-1)          # the disc
  W.lathe([(.062, h - .040), (.045, h - .022), (.0001, h - .022)], 10, 'rim', sign=side, smooth=False, inside=-1)
  W.lathe([(RIM + .008, -h + .02), (RIM, -h + .045), (.0001, -h + .045)], 14, 'trim', sign=side, smooth=False, inside=1)
  n = 5
  for i in range(n):
    a = 2 * math.pi * i / n
    for e in (-.20, .20) if not MID else (-.13, .13):
      c0, s0, c1, s1 = math.cos(a + e * .4), math.sin(a + e * .4), math.cos(a + e), math.sin(a + e)
      W.bar((side * (h - .044), .045 * c0, .045 * s0), (side * (h - .032), (RIM - .012) * c1, (RIM - .012) * s1), .020 if not MID else .028, .020, 'rim', up=(1, 0, 0))
  return W.build()


def main():
  bpy.ops.wm.read_factory_settings(use_empty=True)
  root = bpy.data.objects.new(KIND, None)
  bpy.context.scene.collection.objects.link(root)
  names = ['body', 'bonnet', 'tailgate', 'door_fl', 'door_fr', 'window_fl', 'window_fr']
  parts = {n: Part(n) for n in names}
  H.SIDES = {'door_f': ('door_fl', 'door_fr'), 'window_f': ('window_fl', 'window_fr')}
  H.LINED = {'door_f': 'cabin', 'tailgate': 'trim' if MID else 'cabin', 'bonnet': 'trim'}
  H.build_shell(parts)
  build_inside(parts['body'])
  handles = {k: door_extras(parts['door_' + k], s) for k, s in (('fl', 1), ('fr', -1))}
  body = parts['body'].build()
  objs = {}
  zm = (DF0 + DH) / 2
  for k, s in (('fl', 1), ('fr', -1)):
    door = objs['door_' + k] = parts['door_' + k].build((s * (surf_x(DH, 5) + .005), .5, DH))
    objs['window_' + k] = parts['window_' + k].build((s * prof(zm)[7][0], ramp(zm, C['belt']), zm), parent=door)
  # the lids, each hinged on its edge by the glass (the coupe's rear one and the supercar's engine's: at the roof's end)
  rear = parts[LID].build((0.0, ramp(ROOF_END, C['top']), ROOF_END))
  front = parts[HOOD].build((0.0, ramp(BON0, C['top']), BON0))
  left, right = build_wheel('wheel_fl', 1), build_wheel('wheel_fr', -1)
  wheels = [left, right]
  for n, src in (('wheel_rl', left), ('wheel_rr', right)):
    o = bpy.data.objects.new(n, src.data); bpy.context.scene.collection.objects.link(o); wheels.append(o)
  tr = C['track']
  for o, (x, z) in zip(wheels, ((tr, FZ), (-tr, FZ), (tr, RZ), (-tr, RZ))): o.location = Vector(G(x, R, z))
  left.data.name, right.data.name = 'wheel_left', 'wheel_right'
  H.HUB = HUB
  steer = H.build_steering()
  partsL = [body, steer, *wheels, objs['door_fl'], objs['door_fr'], rear, front, build_glovebox(), *build_wipers(), *build_needles(), build_lights()]
  for o in partsL: o.parent = root
  sx, sy, sz = C['seat']
  O.empty('seat_driver', (sx, sy, sz), root); O.empty('seat_passenger', (-sx, sy, sz), root); O.empty('eye_driver', EYE, root)
  for k, (hin, hout) in handles.items(): O.empty('handle_in_' + k, hin, objs['door_' + k]); O.empty('handle_out_' + k, hout, objs['door_' + k])
  lid = front if MID else rear
  O.empty('handle_out_tg', (0, ramp(BON1, C['top']) + .01, BON1 + .03) if MID else (0, .90, LID_END - .06), lid)
  for name, a in (('grip_l', math.radians(160)), ('grip_r', math.radians(20))): O.empty(name, None, steer, local=(H.STEER_R * math.cos(a), H.STEER_R * math.sin(a), 0))
  zd, yd, _ = C['dash']
  O.empty('gear_knob', (0.0, sy + .06 + (yd - .16 - sy - .06) * .62 + .09, zd - .30), root)
  O.empty('glovebox', (-.42, yd - .19, zd + .05), root)
  O.empty('boot', C['boot'], root)
  allobjs = [root] + list(root.children_recursive)
  tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in allobjs if o.type == 'MESH'}
  print('TRIS', tris, 'total', sum(tris.values()))
  print('MATS', {o.name: [m.name for m in o.data.materials] for o in allobjs if o.type == 'MESH'})
  print('PIVOTS', {o.name: tuple(round(v, 3) for v in o.location) for o in (rear, front, objs['door_fl'])})
  os.makedirs(os.path.dirname(OUT), exist_ok=True)
  bpy.ops.object.select_all(action='DESELECT')
  for o in allobjs: o.select_set(True)
  bpy.context.view_layer.objects.active = root
  bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_texcoords=False, export_normals=True,
                            export_tangents=False, export_materials='EXPORT', export_cameras=False, export_lights=False, export_extras=False, export_animations=False, export_attributes=True)
  print('GLB', OUT, os.path.getsize(OUT), 'bytes')
  if RENDERS: render(RENDERS, root)


def open_all(root, k=1.0):
  by = {o.name: o for o in root.children_recursive}
  def turn(name, axis, deg):
    o = by[name]; o.rotation_mode = 'XYZ'; o.rotation_euler = Matrix.Rotation(math.radians(deg * k), 4, Vector(G(*axis)).normalized()).to_euler()
  turn('door_fl', (0, 1, 0), -62); turn('door_fr', (0, 1, 0), 62)
  turn(LID, (1, 0, 0), 55); turn(HOOD, (1, 0, 0), -50)
  bpy.context.view_layer.update()


def render(folder, root):
  """The supermini's light and camera, on this one."""
  shots = [('front', (4.0, 1.25, 5.0), (0, .55, .3), 42), ('side', (-8.2, .95, .03), (0, .60, .03), 45), ('rear', (-3.9, 1.6, -5.4), (0, .6, -.4), 42), ('top', (3.2, 5.2, 3.4), (0, .4, 0), 36), ('cabin', EYE, (.2, .72, EYE[2] + 2.4), 18), ('open', (4.6, 2.5, -5.0), (0, .6, -.1), 38)]
  os.makedirs(folder, exist_ok=True)
  sc = bpy.context.scene
  sc.render.engine = 'BLENDER_WORKBENCH'
  sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 760, 440, 100
  sh = sc.display.shading
  sh.light, sh.color_type, sh.show_shadows, sh.show_cavity, sh.show_backface_culling = 'STUDIO', 'MATERIAL', True, True, True
  sh.show_specular_highlight = True
  w = bpy.data.worlds.new('w'); w.color = (.55, .62, .68); sc.view_settings.exposure = .9; sc.world = w
  bpy.ops.mesh.primitive_plane_add(size=40)
  g = bpy.context.active_object; gm = bpy.data.materials.new('ground'); gm.diffuse_color = (.36, .37, .38, 1); g.data.materials.append(gm)
  cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
  for name, eye, target, lens in shots:
    if name == 'open': open_all(root)
    cam.location = Vector(G(*eye)); d = Vector(G(*target)) - cam.location
    cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = d.to_track_quat('-Z', 'Y'); cam.data.lens = lens; cam.data.clip_start = .03
    sc.render.filepath = os.path.join(folder, KIND + '-' + name + '.png'); bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
  main()
