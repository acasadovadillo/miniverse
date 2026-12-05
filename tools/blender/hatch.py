"""hatch.py: builds the second vehicle of the game, a modern five-door supermini (kind 'hatch'; its make and model only in
src/brands.js, invented, and the real ones in src/brands.local.js), and exports it as a light glTF binary with the same moving
parts, lamps and empties as the split 4x4 (tools/blender/offroad.py, PLAN-coche-interior T1), so every car feature works on it.

Run it with Blender in the background (never while a headless Chrome runs on this Mac):
  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
      --python tools/blender/hatch.py -- assets/vehicles/hatch.glb [--renders DIR] [--open]

The helpers are offroad.py's (Part, material, place, empty, add_to, G: imported, its main() does not run). The frame is the
game's while modelling (x to the vehicle's left, y up, z forward), real metres, the origin on the ground halfway between the
axles. Unlike the 4x4's boxes, the shell is a loft: a half profile of PROFILE points worked out at each station along z
(prof(z): the plan's width, the underside, the arches, the belt, the glasshouse, the windscreen, the bonnet and the tailgate's
line), joined from station to station; each band of it between two stations goes to its part (cls: body, a door, a window,
the bonnet, the tailgate) with its material, welded and smooth within a part and material, and lined inside (the cabin's
trim) where it can be seen from in it. The lamps are patches of that skin lifted off it (decal), so they follow its curves.

Objects (as offroad.py's, children of 'hatch'): body, wheel_fl/fr/rl/rr, steering_wheel, door_fl/fr/rl/rr (hinged at their
front edge), window_fl/fr/rl/rr (each a child of its door, its origin on its bottom edge: all four wind down, scaling their
height), tailgate (hinged at its TOP edge, at the roof's end: it lifts round x), bonnet (its origin on its rear edge),
glovebox_lid, wiper_l/r, needle_speed/needle_fuel, lights (one mesh, _FN per vertex). No spare wheel outside.
Empties: seat_driver, seat_passenger, seat_rear_l, seat_rear_r, seat_rear_m, eye_driver, handle_out_fl/fr/rl/rr/tg,
handle_in_fl/fr/rl/rr, grip_l/grip_r, gear_knob, glovebox, boot. Materials: offroad.py's names, plus 'plate' (the number plate).

With --renders DIR: hatch-front.png, -side.png, -rear.png, -cabin.png; with --open also hatch-open-front.png, -open-rear.png.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import offroad as O   # noqa: E402  (its helpers; its own main() runs only when Blender runs offroad.py itself)

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'hatch.glb')
RENDERS = argv[argv.index('--renders') + 1] if '--renders' in argv else None
OPEN = '--open' in argv
G, Part = O.G, O.Part

# ---- Sizes (metres; the game's frame: x left, y up, z forward) ----
WB = 2.54                    # wheelbase
FZ, RZ = WB / 2, -WB / 2
TRACK = 0.755                # half track (the wheel's middle)
R, TW, RIM = 0.31, 0.205, 0.216   # tyre radius (205/45 R17), width, rim radius
AR = 0.385                   # the arches' radius round the wheel's middle
NOSE, TAIL = 2.11, -1.95     # the bumpers' faces: 4.06 m long
COWL = 0.86                  # the windscreen's foot (and the front doors' hinge line)
BON0, BON1 = 0.885, 1.97     # the bonnet: its rear edge (hinge) and its front
SCR_TOP = 0.24               # the windscreen's top: the roof's front
ROOF_END = -1.22             # the roof's end: the tailgate's hinge
HGL, HLOW = -1.70, -1.86     # the tailgate's glass foot, and its own foot (over the bumper)
DF0, DR0, DR1 = -0.42, -1.00, -0.48   # the front doors' back edge; the rear doors' back edge and hinge
SEATS = {'seat_driver': (0.37, 0.48, -0.15), 'seat_passenger': (-0.37, 0.48, -0.15), 'seat_rear_l': (0.40, 0.50, -0.86),
         'seat_rear_r': (-0.40, 0.50, -0.86), 'seat_rear_m': (0.0, 0.50, -0.86)}
EYE = (0.37, 1.22, -0.13)
HUB, STEER_TILT, STEER_R = (0.37, 0.80, 0.31), math.radians(24), 0.165
DIALS, DIAL_Y, DIAL_Z = (0.44, 0.30), 0.965, 0.497   # the speedometer's and fuel gauge's x; their faces' height and z
FN = O.FN
COLORS = {
  'paint': ((0.05, 0.15, 0.40), 0.35, 0.0, 1.0),     # a bright mid blue
  'roof': ((0.02, 0.02, 0.022), 0.25, 0.0, 1.0),     # gloss black roof, pillars and mirror caps
  'plate': ((0.85, 0.84, 0.80), 0.5, 0.0, 1.0),
  'rim': ((0.62, 0.63, 0.64), 0.35, 0.7, 1.0),
}
O.COLORS.update(COLORS)

# ---- The shell: its half profile at any z ----
def ramp(z, pts):
  """Piecewise linear through [(z, v)] (any order)."""
  pts = sorted(pts)
  if z <= pts[0][0]: return pts[0][1]
  for (z0, v0), (z1, v1) in zip(pts, pts[1:]):
    if z <= z1: return v0 + (v1 - v0) * (z - z0) / (z1 - z0)
  return pts[-1][1]

W_OF = [(TAIL, 0.78), (-1.91, 0.82), (-1.86, 0.85), (-1.78, 0.866), (-1.6, 0.872), (1.70, 0.872), (1.80, 0.866), (1.90, 0.85), (1.97, 0.825), (2.04, 0.77), (2.085, 0.70), (NOSE, 0.60)]
YB_OF = [(TAIL, 0.36), (-1.86, 0.31), (-1.70, 0.21), (-1.60, 0.17), (-1.45, 0.145), (1.50, 0.145), (1.66, 0.17), (1.80, 0.21), (1.97, 0.27), (NOSE, 0.30)]
TOP_OF = [(TAIL, 0.60), (-1.91, 0.63), (HLOW, 0.67), (-1.78, 0.86), (HGL, 1.02), (-1.47, 1.20), (ROOF_END, 1.38), (-0.90, 1.41), (-0.30, 1.43),
          (0.10, 1.42), (SCR_TOP, 1.405), (COWL, 0.975), (BON0, 0.968), (1.30, 0.945), (1.70, 0.905), (BON1, 0.865), (2.04, 0.83), (2.085, 0.79), (NOSE, 0.74)]
BELT_OF = [(TAIL, 1.06), (ROOF_END, 1.05), (COWL, 0.97)]
MARGIN = {4: 0.24, 5: 0.17, 6: 0.11, 7: 0.07, 8: 0.04, 9: 0.015, 10: 0.0}   # (how far each point stays under the top where it falls)
PROFILE = 11   # points: 0 underside middle, 1-2 the wheel well's inner wall, 3 underside edge, 4 rocker, 5 widest, 6 shoulder, 7 belt,
               # 8 the side glass's top, 9 the roof's edge (the windscreen's, bonnet's or tailgate's side), 10 the top middle
               # (the bands between them: 0 underside, 1 well wall, 2 well roof, 3 sill, 4 lower side, 5 side, 6 shoulder, 7 side glass,
               # 8 rail or pillar, 9 roof, windscreen, bonnet or tailgate)


def arch_y(z):
  for a in (FZ, RZ):
    d = z - a
    if abs(d) < AR + 1e-6: return R + math.sqrt(max(0.0, AR * AR - d * d))
  return None


def prof(z):
  """The half profile at z: PROFILE (x, y) points, x >= 0."""
  w, yb, T, a = ramp(z, W_OF), ramp(z, YB_OF), ramp(z, TOP_OF), arch_y(z)
  lo = (lambda y: max(y, a)) if a is not None else (lambda y: y)
  xw = min(0.48, w - 0.15)
  P = [[0.0, yb], [xw, yb], [xw, lo(yb)], [w - 0.10, lo(yb)], [w - 0.025, lo(yb + 0.10)], [w, lo(0.50)], [w - 0.005, 0.80]]
  if z >= COWL:   # the bonnet: the wing's top edge, the shut line, the bonnet's crown
    P += [[w - 0.05, T - 0.045], [w - 0.13, T - 0.03], [0.40, T - 0.008], [0.0, T]]
  else:
    yB, xB = ramp(z, BELT_OF), w - 0.075
    yR = min(1.355, T - 0.03)
    xR = xB - 0.30 * max(0.0, yR - yB)
    P += [[xB, yB], [xR, yR], [0.60 if z < ROOF_END else xR - 0.08, T - (0.015 if z < ROOF_END else 0.012)], [0.0, T]]
  for k in range(10, 3, -1): P[k][1] = min(P[k][1], T - MARGIN[k])   # (where the top falls: the nose, the tail)
  for k in range(1, PROFILE): P[k][1] = max(P[k][1], P[k - 1][1] if k != 1 else P[k][1])
  return [tuple(p) for p in P]


STATIONS = [NOSE, 2.085, 2.04, BON1, 1.90, 1.80, FZ + AR, 1.57, 1.48, 1.38, FZ, 1.16, 1.06, 0.97, BON0, COWL, 0.72, 0.58, 0.44, 0.32, SCR_TOP,
            0.10, -0.06, -0.24, DF0, DR1, -0.62, -0.76, RZ + AR, DR0, -1.08, -1.17, ROOF_END, RZ, -1.37, -1.47, -1.57, RZ - AR, HGL, -1.78,
            HLOW, -1.91, TAIL]


def cls(k, z):
  """The part and material of band k between two stations round z (the middle): (part, material); part's 'f'/'r' get the side."""
  if k <= 3: return 'body', 'trim'                                           # underside, wheel wells, sills: black
  if DF0 < z < COWL:
    if 4 <= k <= 6: return 'door_f', 'paint'
    if k == 7: return 'window_f', 'glass'
  if DR0 < z < DR1:
    if (5 <= k <= 6) or (k == 4 and z > RZ + AR): return 'door_r', 'paint'
    if k == 7: return 'window_r', 'glass'
  if k == 7:
    if DR1 < z < DF0: return 'body', 'roof'                                   # the B pillar, black
    if ROOF_END < z < DR0: return 'body', 'glass'                             # the rear quarter's glass
  if k in (8, 9) and BON0 < z < BON1: return 'bonnet', 'paint'
  if k in (8, 9) and COWL < z < BON0: return 'body', 'trim'                   # the scuttle under the screen's foot
  if k == 9 and SCR_TOP < z < COWL: return 'body', 'glass'                    # windscreen
  if k in (8, 9) and ROOF_END < z < SCR_TOP: return 'body', 'roof'            # roof and its rails
  if k == 8 and SCR_TOP < z < COWL: return 'body', 'roof'                     # the A pillars
  if k == 9 and HLOW < z < ROOF_END: return 'tailgate', 'glass' if HGL < z < -1.27 else 'paint'
  return 'body', 'paint'


class Loft:
  """Faces gathered per (part, material, tag), their vertices welded by place (a smooth surface within one), then added to the
  Parts at once. ref: the point each face is turned away from (a function of its middle)."""
  def __init__(self):
    self.g = {}

  def quad(self, key, pts, ref, smooth=True):
    G_ = self.g.setdefault(key, {'v': [], 'at': {}, 'f': [], 'ref': ref, 'smooth': smooth})
    idx = []
    for p in pts:
      q = (round(p[0], 5), round(p[1], 5), round(p[2], 5))
      if q not in G_['at']: G_['at'][q] = len(G_['v']); G_['v'].append(q)
      i = G_['at'][q]
      if i not in idx: idx.append(i)
    if len(idx) < 3: return
    # (no slivers: under 0.2 cm² it is a line)
    a, b, c = (Vector(G_['v'][i]) for i in idx[:3])
    area = (b - a).cross(c - a).length / 2 + ((Vector(G_['v'][idx[3]]) - a).cross(c - a).length / 2 if len(idx) > 3 else 0)
    if area < 2e-5: return
    G_['f'].append(tuple(idx))

  def to(self, parts):
    for (part, mat, tag), G_ in self.g.items():
      if G_['f']: parts[part].add(G_['v'], G_['f'], mat, smooth=G_['smooth'], ref=G_['ref'])


def ref_out(k):
  """Outer faces: away from a line inside (above the floor for the underside and wheel wells)."""
  y = 1.5 if k <= 3 else 0.62
  return lambda c: (0.0, y, max(-0.9, min(0.9, c.z)))


def ref_in(c):   # (the lining: faces turned in, towards the middle line)
  return (2 * c.x, 2 * c.y - 0.62, c.z)


def inward(p, d=0.04):
  x, y, z = p
  l = math.hypot(x, y - 0.62) or 1
  return (x - d * x / l, y - d * (y - 0.62) / l, z)


SIDES = {'door_f': ('door_fl', 'door_fr'), 'door_r': ('door_rl', 'door_rr'), 'window_f': ('window_fl', 'window_fr'), 'window_r': ('window_rl', 'window_rr')}
LINED = {'door_f': 'cabin', 'door_r': 'cabin', 'tailgate': 'cabin', 'bonnet': 'trim'}


def build_shell(parts):
  L = Loft()
  rows = [prof(z) for z in STATIONS]
  for j in range(len(STATIONS) - 1):
    za, zb = STATIONS[j], STATIONS[j + 1]
    zm = (za + zb) / 2
    for k in range(PROFILE - 1):
      part, mat = cls(k, zm)
      for s in (1, -1):
        name = SIDES[part][0 if s > 0 else 1] if part in SIDES else part
        q = [(s * rows[j][k][0], rows[j][k][1], za), (s * rows[j][k + 1][0], rows[j][k + 1][1], za),
             (s * rows[j + 1][k + 1][0], rows[j + 1][k + 1][1], zb), (s * rows[j + 1][k][0], rows[j + 1][k][1], zb)]
        L.quad((name, mat, 'out%d' % (0 if k <= 3 else 1)), q, ref_out(k))
        if mat == 'glass':
          L.quad((name, mat, 'back'), q, ref_in, smooth=False)               # (seen from inside too)
        elif k >= 4 and (part != 'body' or (TAIL < zm < COWL and not (k <= 5 and (abs(zm - RZ) < AR)))):
          lining = LINED.get(part, 'cabin')
          L.quad((name, lining, 'in'), [inward(p) for p in q], ref_in)
  # the caps: the nose's and the tail's faces (fans from the middle), each apart (their own normals)
  for z, out in ((NOSE, 1), (TAIL, -1)):
    P = prof(z)
    ring = [(x, y, z) for x, y in P] + [(-x, y, z) for x, y in reversed(P)]
    c = (0.0, sum(p[1] for p in ring) / len(ring), z)
    for a, b in zip(ring, ring[1:] + ring[:1]):
      if math.dist(a, b) < 1e-5: continue
      L.quad(('body', 'paint', 'cap%d' % out), [c, a, b], lambda m, o=out: (0.0, 0.6, m.z - o))
  L.to(parts)


def surf(z, k, u, s=1):
  """A point of the skin: station z (best one of STATIONS), band k, u of the way from its point k to k+1, side s."""
  P = prof(z)
  (x0, y0), (x1, y1) = P[k], P[k + 1]
  return (s * (x0 + (x1 - x0) * u), y0 + (y1 - y0) * u, z)


def decal(part, mat, zs, k, u0, u1, fn=0, s=1, off=0.008, k1=None):
  """A patch of the skin lifted off it by off (along the line from the middle): over the stations zs, from u0 of band k to u1
  of band k1 (k by default), on side s."""
  k1 = k if k1 is None else k1
  A = lambda p: (0.0, 0.62, max(-0.9, min(0.9, p[2])))
  def lift(p):
    a = A(p); d = Vector(p) - Vector(a); d.normalize()
    return tuple(Vector(p) + d * off)
  for za, zb in zip(zs, zs[1:]):
    q = [lift(surf(za, k, u0, s)), lift(surf(za, k1, u1, s)), lift(surf(zb, k1, u1, s)), lift(surf(zb, k, u0, s))]
    part.add(q, [(0, 1, 2, 3)], mat, ref=lambda c: A(tuple(c)), fn=fn)


# ---- What is inside, the engine bay, the bumpers' details ----
def seat(B, x, hip, z, w=0.23):
  y = hip
  B.box(x - w, x + w, 0.27, y - 0.10, z - 0.20, z + 0.28, 'cabin')                     # its frame
  B.box(x - w, x + w, y - 0.10, y - 0.02, z - 0.18, z + 0.32, 'seat')                 # cushion
  B.hexa([(x - w, y - 0.02, z - 0.24), (x + w, y - 0.02, z - 0.24), (x + w, y - 0.02, z - 0.12), (x - w, y - 0.02, z - 0.12),
          (x - w, y + 0.60, z - 0.36), (x + w, y + 0.60, z - 0.36), (x + w, y + 0.60, z - 0.24), (x - w, y + 0.60, z - 0.24)], 'seat')
  B.hexa([(x - 0.12, y + 0.62, z - 0.37), (x + 0.12, y + 0.62, z - 0.37), (x + 0.12, y + 0.62, z - 0.28), (x - 0.12, y + 0.62, z - 0.28),
          (x - 0.12, y + 0.80, z - 0.40), (x + 0.12, y + 0.80, z - 0.40), (x + 0.12, y + 0.80, z - 0.31), (x - 0.12, y + 0.80, z - 0.31)], 'seat')


def build_inside(B):
  C, T = 'cabin', 'trim'
  B.box(-0.70, 0.70, 0.24, 0.27, -1.12, 0.80, 'seat')                                  # carpet
  B.box(-0.70, 0.70, 0.27, 0.62, 0.80, 0.84, C)                                        # the bulkhead at the footwells
  # the dashboard: its face to the cabin at z ~0.5, its top up under the windscreen
  B.hexa([(-0.76, 0.58, 0.52), (0.76, 0.58, 0.52), (0.76, 0.58, 0.84), (-0.76, 0.58, 0.84),
          (-0.76, 0.92, 0.47), (0.76, 0.92, 0.47), (0.76, 0.975, 0.85), (-0.76, 0.975, 0.85)], C)
  B.box(-0.62, -0.22, 0.635, 0.755, 0.505, 0.51, T)                                     # the glovebox's dark mouth (behind its lid)
  B.box(0.21, 0.55, 0.90, 1.005, 0.50, 0.62, C)                                        # the binnacle, high, over the small wheel
  for x in DIALS:
    B.cyl(0.042, DIAL_Z - 0.002, DIAL_Z + 0.004, 16, 'dial', at=(x, DIAL_Y, 0), axis='z')
  B.hexa([(-0.13, 0.85, 0.53), (0.13, 0.85, 0.53), (0.13, 0.85, 0.56), (-0.13, 0.85, 0.56),
          (-0.13, 1.01, 0.56), (0.13, 1.01, 0.56), (0.13, 1.01, 0.59), (-0.13, 1.01, 0.59)], T)   # the touch screen
  B.box(-0.10, 0.10, 0.27, 0.52, -0.40, 0.52, C)                                       # centre console
  B.box(-0.012, 0.012, 0.52, 0.62, 0.22, 0.25, C); B.box(-0.03, 0.03, 0.62, 0.66, 0.21, 0.26, 'chrome')   # gear lever
  for x in (0.37, -0.37): seat(B, x, SEATS['seat_driver'][1], SEATS['seat_driver'][2])
  # the rear bench, for three, its back against the boot
  bz, y = -0.86, SEATS['seat_rear_m'][1]
  B.box(-0.68, 0.68, 0.27, y - 0.02, bz - 0.20, bz + 0.30, 'seat')
  B.hexa([(-0.66, y - 0.02, bz - 0.26), (0.66, y - 0.02, bz - 0.26), (0.66, y - 0.02, bz - 0.14), (-0.66, y - 0.02, bz - 0.14),
          (-0.62, y + 0.56, bz - 0.38), (0.62, y + 0.56, bz - 0.38), (0.62, y + 0.56, bz - 0.26), (-0.62, y + 0.56, bz - 0.26)], 'seat')
  for x in (-0.40, 0.0, 0.40):
    B.hexa([(x - 0.11, y + 0.58, bz - 0.39), (x + 0.11, y + 0.58, bz - 0.39), (x + 0.11, y + 0.58, bz - 0.30), (x - 0.11, y + 0.58, bz - 0.30),
            (x - 0.11, y + 0.74, bz - 0.42), (x + 0.11, y + 0.74, bz - 0.42), (x + 0.11, y + 0.74, bz - 0.33), (x - 0.11, y + 0.74, bz - 0.33)], 'seat')
  B.box(-0.64, 0.64, 0.40, 0.43, -1.84, -1.13, 'seat')                                # the boot's floor
  B.box(-0.66, 0.66, 0.27, 0.40, -1.84, -1.13, C)                                     # under it (the spare's well)
  B.boxs(0.64, 0.67, 0.43, 1.0, -1.82, -1.13, C)                                      # its sides, over the wheels' wells
  # the steering column, from the hub into the dash
  d = Vector((0, -math.sin(STEER_TILT), math.cos(STEER_TILT)))
  a, b = Vector(HUB) + d * 0.03, Vector(HUB) + d * 0.30
  col = Part('col'); col.cyl(0.032, 0, (b - a).length, 8, C, axis='z')
  rot = Matrix.Rotation(STEER_TILT, 4, 'X')
  o, kk = len(B.v), B.mi(C)
  B.v += [tuple(rot @ Vector(p) + a) for p in col.v]; B.fn += [0] * len(col.v)
  for f in col.f:
    B.f.append(tuple(o + i for i in f)); B.mat.append(kk); B.smooth.append(False)
  # the engine bay under the bonnet: its floor and walls dark, the engine and its cover
  B.box(-0.72, 0.72, 0.30, 0.34, BON0 + 0.02, 1.92, T)
  B.box(-0.72, -0.68, 0.34, 0.84, BON0 + 0.02, 1.92, T); B.box(0.68, 0.72, 0.34, 0.84, BON0 + 0.02, 1.92, T)
  B.box(-0.72, 0.72, 0.34, 0.86, BON0, BON0 + 0.03, T)
  B.box(-0.68, 0.68, 0.34, 0.80, 1.88, 1.92, T)
  B.box(-0.34, 0.26, 0.42, 0.84, 1.02, 1.50, 'rim')                                   # the engine (a three in line, across)
  B.box(-0.30, 0.22, 0.84, 0.88, 1.08, 1.44, T)                                       # its plastic cover
  B.box(0.36, 0.60, 0.60, 0.80, 1.10, 1.32, T)                                        # the battery
  # the front: one wide grille, wider at its foot (dark, a few grey bars across), the badge over it, the splitter under it;
  # the rear: the diffuser and the number plate
  slab = lambda x0, x1, y0, y1, z, d, mat: B.hexa([(-x0, y0, z), (x0, y0, z), (x0, y0, z + d), (-x0, y0, z + d), (-x1, y1, z), (x1, y1, z), (x1, y1, z + d), (-x1, y1, z + d)], mat)
  slab(0.53, 0.45, 0.33, 0.63, NOSE - 0.005, 0.013, T)
  for y in (0.40, 0.47, 0.54):
    x = 0.53 - (y - 0.33) / 0.30 * 0.08 - 0.03
    B.box(-x, x, y, y + 0.01, NOSE + 0.008, NOSE + 0.013, 'rim')
  B.box(-0.07, 0.07, 0.645, 0.685, NOSE - 0.01, NOSE + 0.009, 'chrome')                # the badge
  B.box(-0.50, 0.50, 0.29, 0.31, NOSE - 0.04, NOSE + 0.02, T)                          # the splitter
  B.box(-0.62, 0.62, 0.37, 0.45, TAIL - 0.008, TAIL + 0.005, T)
  B.box(-0.26, 0.26, 0.465, 0.575, TAIL - 0.012, TAIL - 0.004, 'plate')
  B.box(-0.27, 0.27, 0.455, 0.585, TAIL - 0.006, TAIL + 0.002, T)
  # the exhaust, under the left of the bumper
  B.cyl(0.032, TAIL - 0.03, TAIL + 0.25, 10, 'chrome', at=(0.42, 0.25, 0), axis='z')


# ---- The doors, the tailgate, the bonnet: their extras (the skin is the shell's) ----
def door_extras(D, s, front):
  """Handles, the mirror (front ones), the door card's pull. Returns the handles' points (inside, outside)."""
  T = 'trim'
  z0, z1 = (DF0, COWL) if front else (DR0, DR1)
  zh = z0 + 0.16
  xs = prof(zh)[6][0]
  D.box(s * (xs - 0.01), s * (xs + 0.022), 0.835, 0.865, zh - 0.07, zh + 0.07, T)            # the outer handle
  D.box(s * (xs - 0.115), s * (xs - 0.09), 0.70, 0.76, z1 - 0.36 if front else z1 - 0.30, z1 - 0.12, T)   # the card's pull
  if front:   # the mirror: its arm on the door by the A pillar, the black cap and the repeater (in the lights)
    zm = COWL - 0.10
    xb = prof(zm)[7][0]
    D.box(s * (xb - 0.02), s * (xb + 0.06), 1.0, 1.03, zm - 0.04, zm, 'roof')
    D.hexa([(s * (xb + 0.04), 0.99, zm - 0.05), (s * (xb + 0.18), 1.00, zm - 0.025), (s * (xb + 0.18), 1.00, zm + 0.025), (s * (xb + 0.04), 0.99, zm + 0.035),
            (s * (xb + 0.04), 1.09, zm - 0.05), (s * (xb + 0.18), 1.085, zm - 0.025), (s * (xb + 0.18), 1.085, zm + 0.025), (s * (xb + 0.04), 1.09, zm + 0.035)], 'roof')
    D.box(s * (xb + 0.055), s * (xb + 0.17), 1.00, 1.08, zm - 0.055, zm - 0.05, 'glass')
  return (s * (xs - 0.11), 0.73, z1 - 0.24), (s * (xs + 0.04), 0.85, zh)


def tail_extras(T_):
  zh = -1.80
  T_.box(-0.10, 0.10, 0.70, 0.74, zh - 0.02, zh + 0.04, 'chrome')   # the handle, over the plate's place
  T_.hexa([(-0.57, 1.37, -1.21), (0.57, 1.37, -1.21), (0.57, 1.33, -1.33), (-0.57, 1.33, -1.33),
           (-0.57, 1.395, -1.21), (0.57, 1.395, -1.21), (0.57, 1.355, -1.33), (-0.57, 1.355, -1.33)], 'roof')   # the little spoiler
  T_.box(-0.05, 0.05, 1.00, 1.04, -1.745, -1.70, 'trim')           # the rear wiper's spindle
  return (0.0, 0.70, zh - 0.03)


def build_glovebox():
  L = Part('glovebox_lid')
  L.box(-0.625, -0.215, 0.63, 0.76, 0.495, 0.505, 'cabin')
  L.box(-0.45, -0.39, 0.74, 0.752, 0.491, 0.495, 'chrome')
  return L.build((-0.42, 0.63, 0.50))


def build_wipers():
  out = []
  for name, x, n in (('wiper_l', 0.40, 0.56), ('wiper_r', -0.20, 0.46)):
    W = Part(name)
    y = 1.0
    z = ramp(y, [(0.975, COWL), (1.405, SCR_TOP)]) + 0.012
    W.box(x - n, x, y, y + 0.014, z - 0.006, z + 0.006, 'trim')
    W.box(x - 0.025, x + 0.012, y - 0.008, y + 0.018, z - 0.012, z + 0.01, 'trim')
    out.append(W.build((x, y, z)))
  return out


def build_needles():
  out = []
  for name, x, a in (('needle_speed', DIALS[0], math.radians(-45)), ('needle_fuel', DIALS[1], 0.0)):
    N = Part(name)
    c, d = Vector((x, DIAL_Y, DIAL_Z - 0.004)), Vector((math.cos(a), math.sin(a), 0))
    N.bar(c - d * 0.006, c + d * 0.035, 0.004, 0.002, 'amber')
    out.append(N.build(tuple(c)))
  return out


def build_lights():
  L, F = Part('lights'), FN
  for s in (1, -1):
    ind = F['ind_l' if s > 0 else 'ind_r']
    # headlamps: slim, wrapping round the front corners; behind them, the indicator; below, the fang (the daytime lamp)
    decal(L, 'lamp', [NOSE, 2.085, 2.04, BON1, 1.90], 6, 0.05, 0.85, F['head'], s)
    decal(L, 'amber', [1.90, 1.80], 6, 0.15, 0.75, ind, s)
    z = NOSE + 0.012
    L.hexa([(s * 0.34, 0.655, z - 0.012), (s * 0.60, 0.70, z - 0.012), (s * 0.60, 0.70, z), (s * 0.34, 0.655, z),
            (s * 0.34, 0.705, z - 0.012), (s * 0.60, 0.765, z - 0.012), (s * 0.60, 0.765, z), (s * 0.34, 0.705, z)], 'lamp', fn=F['head'])
    # the fang, the daytime lamp: down from the headlamp's outer end into the bumper, leaning in
    L.hexa([(s * 0.535, 0.44, z - 0.012), (s * 0.565, 0.44, z - 0.012), (s * 0.565, 0.44, z), (s * 0.535, 0.44, z),
            (s * 0.575, 0.69, z - 0.012), (s * 0.60, 0.695, z - 0.012), (s * 0.60, 0.695, z), (s * 0.575, 0.69, z)], 'lamp', fn=F['position'])
    L.cyl(0.032, NOSE + 0.008, NOSE + 0.02, 12, 'lamp', at=(s * 0.45, 0.38, 0), axis='z', fn=F['fog_front'])
    # the rear lamps, round the corners beside the tailgate: tail and brake over, the indicator under; reversing (left) and
    # fog (right) in the bumper
    decal(L, 'red', [-1.57, RZ - AR, HGL, -1.78], 6, 0.45, 1.0, F['tail'], s, k1=8)
    decal(L, 'amber', [-1.78, HLOW], 7, 0.0, 1.0, ind, s, k1=8)
    L.box(s * 0.50, s * 0.62, 0.39, 0.43, TAIL - 0.012, TAIL - 0.004, 'lamp' if s > 0 else 'red', fn=F['reverse' if s > 0 else 'fog_rear'])
    # the side repeater, on the mirror's cap
    zm = COWL - 0.10
    xb = prof(zm)[7][0]
    L.box(s * (xb + 0.13), s * (xb + 0.205), 1.004, 1.016, zm - 0.07, zm - 0.062, 'amber', fn=ind)
  L.box(-0.05, 0.05, 0.586, 0.594, TAIL - 0.02, TAIL - 0.006, 'lamp', fn=F['plate'])
  L.box(-0.09, 0.09, 1.355, 1.37, -0.42, -0.30, 'lamp', fn=F['dome'])
  for x, k in ((0.355, 'tell_ind'), (0.37, 'tell_high'), (0.385, 'tell_warn')):
    L.box(x - 0.005, x + 0.005, 0.985, 0.995, 0.496, 0.4995, 'tell', fn=F[k])
  return L.build(attr=True)


def build_wheel(name, side):
  """A road wheel: the tyre, a five-spoke alloy (its dish dark between the spokes); the outer face towards +side."""
  W = Part(name)
  h = TW / 2
  tyre = [(RIM + 0.008, -h + 0.02), (R - 0.045, -h), (R - 0.012, -h + 0.012), (R, -h + 0.035), (R, h - 0.035), (R - 0.012, h - 0.012), (R - 0.045, h), (RIM + 0.008, h - 0.02)]
  W.lathe(tyre, 22, 'tyre', sign=side)
  W.lathe([(RIM + 0.010, h - 0.02), (RIM, h - 0.028), (RIM - 0.022, h - 0.034)], 20, 'rim', sign=side, smooth=False, inside=-1)
  W.lathe([(RIM - 0.022, h - 0.040), (0.0001, h - 0.075)], 20, 'trim', sign=side, smooth=False, inside=-1)
  W.lathe([(0.06, h - 0.03), (0.045, h - 0.02), (0.0001, h - 0.02)], 10, 'rim', sign=side, smooth=False, inside=-1)
  W.lathe([(RIM + 0.010, -h + 0.02), (RIM, -h + 0.045), (0.0001, -h + 0.045)], 14, 'rim', sign=side, smooth=False, inside=1)
  xf = side * (h - 0.036)
  for i in range(5):
    a = 2 * math.pi * i / 5
    c, s_ = math.cos(a), math.sin(a)
    for e in (-0.11, 0.11):   # (each spoke a pair of thin bars, a split spoke)
      ca, sa = math.cos(a + e), math.sin(a + e)
      W.bar((xf, 0.05 * c, 0.05 * s_), (xf, (RIM - 0.018) * ca, (RIM - 0.018) * sa), 0.024, 0.016, 'rim', up=(1, 0, 0))
  return W.build()


def build_steering():
  S = Part('steering_wheel')
  n, m, r0, r1 = 18, 6, STEER_R, 0.016
  pts, faces = [], []
  for i in range(n):
    a = 2 * math.pi * i / n
    for j in range(m):
      b = 2 * math.pi * j / m
      rr = r0 + r1 * math.cos(b)
      pts.append((rr * math.cos(a), rr * math.sin(a), r1 * math.sin(b)))
  for i in range(n):
    for j in range(m):
      i2, j2 = (i + 1) % n, (j + 1) % m
      faces.append((i * m + j, i2 * m + j, i2 * m + j2, i * m + j2))
  S.add(pts, faces, 'trim', smooth=True, ref=lambda c: (r0 * c.x / math.hypot(c.x, c.y), r0 * c.y / math.hypot(c.x, c.y), 0))
  for a in (0, math.pi, -math.pi / 2):
    c, s = math.cos(a), math.sin(a)
    w = 0.02
    S.hexa([(0.05 * c - w * s, 0.05 * s + w * c, -0.012), (0.05 * c + w * s, 0.05 * s - w * c, -0.012), (0.155 * c + w * s, 0.155 * s - w * c, -0.004), (0.155 * c - w * s, 0.155 * s + w * c, -0.004),
            (0.05 * c - w * s, 0.05 * s + w * c, 0.0), (0.05 * c + w * s, 0.05 * s - w * c, 0.0), (0.155 * c + w * s, 0.155 * s - w * c, 0.008), (0.155 * c - w * s, 0.155 * s + w * c, 0.008)], 'trim')
  S.cyl(0.06, -0.03, 0.015, 12, 'trim', axis='z')
  S.box(-0.025, 0.025, -0.012, 0.012, 0.015, 0.02, 'chrome')   # the badge on the hub
  me = bpy.data.meshes.new('steering_wheel_m')
  me.from_pydata([G(*p) for p in S.v], [], S.f)
  for mname in S.mats: me.materials.append(O.material(mname))
  for poly, k, sm in zip(me.polygons, S.mat, S.smooth): poly.material_index = k; poly.use_smooth = sm
  ob = bpy.data.objects.new('steering_wheel', me); bpy.context.scene.collection.objects.link(ob)
  ob.rotation_mode = 'XYZ'
  ob.rotation_euler = (STEER_TILT, 0, 0)
  ob.location = Vector(G(*HUB))
  bpy.context.view_layer.update()
  return ob


def main():
  bpy.ops.wm.read_factory_settings(use_empty=True)
  root = bpy.data.objects.new('hatch', None)
  bpy.context.scene.collection.objects.link(root)
  names = ['body', 'bonnet', 'tailgate', 'door_fl', 'door_fr', 'door_rl', 'door_rr', 'window_fl', 'window_fr', 'window_rl', 'window_rr']
  parts = {n: Part(n) for n in names}
  build_shell(parts)
  build_inside(parts['body'])
  handles = {}
  for k, s, front in (('fl', 1, True), ('fr', -1, True), ('rl', 1, False), ('rr', -1, False)):
    handles[k] = door_extras(parts['door_' + k], s, front)
  tg_handle = tail_extras(parts['tailgate'])
  body = parts['body'].build()
  objs = {}
  for k, s, front in (('fl', 1, True), ('fr', -1, True), ('rl', 1, False), ('rr', -1, False)):
    z1 = COWL if front else DR1
    door = parts['door_' + k].build((s * (ramp(z1, W_OF) + 0.01), 0.6, z1))
    z0 = DF0 if front else DR0
    zm = (z0 + z1) / 2
    yb = ramp(zm, BELT_OF)
    objs['door_' + k] = door
    objs['window_' + k] = parts['window_' + k].build((s * (ramp(zm, W_OF) - 0.075), yb, zm), parent=door)
  tg = parts['tailgate'].build((0.0, ramp(ROOF_END, TOP_OF), ROOF_END))
  bon = parts['bonnet'].build((0.0, ramp(BON0, TOP_OF), BON0))
  left, right = build_wheel('wheel_fl', 1), build_wheel('wheel_fr', -1)
  wheels = [left, right]
  for n, src in (('wheel_rl', left), ('wheel_rr', right)):
    o = bpy.data.objects.new(n, src.data); bpy.context.scene.collection.objects.link(o); wheels.append(o)
  for o, (x, z) in zip(wheels, ((TRACK, FZ), (-TRACK, FZ), (TRACK, RZ), (-TRACK, RZ))):
    o.location = Vector(G(x, R, z))
  left.data.name, right.data.name = 'wheel_left', 'wheel_right'
  steer = build_steering()
  partsL = [body, steer, *wheels, *(objs['door_' + k] for k in ('fl', 'fr', 'rl', 'rr')), tg, bon, build_glovebox(), *build_wipers(), *build_needles(), build_lights()]
  for o in partsL: o.parent = root
  for n, p in SEATS.items(): O.empty(n, p, root)
  O.empty('eye_driver', EYE, root)
  for k, (hin, hout) in handles.items():
    O.empty('handle_in_' + k, hin, objs['door_' + k]); O.empty('handle_out_' + k, hout, objs['door_' + k])
  O.empty('handle_out_tg', tg_handle, tg)
  for name, a in (('grip_l', math.radians(160)), ('grip_r', math.radians(20))):
    O.empty(name, None, steer, local=(STEER_R * math.cos(a), STEER_R * math.sin(a), 0))
  O.empty('gear_knob', (0.0, 0.64, 0.235), root)
  O.empty('glovebox', (-0.42, 0.69, 0.56), root)
  O.empty('boot', (0.0, 0.62, -1.50), root)
  allobjs = [root] + list(root.children_recursive)
  tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in allobjs if o.type == 'MESH'}
  print('TRIS', tris, 'total', sum(tris.values()))
  print('MATS', {o.name: [m.name for m in o.data.materials] for o in allobjs if o.type == 'MESH'})
  vs = [Vector(v.co) for v in body.data.vertices]
  xs, ys, zs = [v.x for v in vs], [v.z for v in vs], [-v.y for v in vs]
  print('SIZE length %.3f width %.3f top %.3f over the ground, lowest %.3f' % (max(zs) - min(zs), max(xs) - min(xs), max(ys), min(ys)))
  os.makedirs(os.path.dirname(OUT), exist_ok=True)
  bpy.ops.object.select_all(action='DESELECT')
  for o in allobjs: o.select_set(True)
  bpy.context.view_layer.objects.active = root
  bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                            export_texcoords=False, export_normals=True, export_tangents=False, export_materials='EXPORT',
                            export_cameras=False, export_lights=False, export_extras=False, export_animations=False,
                            export_attributes=True)
  print('GLB', OUT, os.path.getsize(OUT), 'bytes')
  if RENDERS: render(RENDERS, root)


def open_all(root, k=1.0):
  """As the game opens them (src/three/vehicle3d.js MOVES and its hatch's own)."""
  by = {o.name: o for o in root.children_recursive}
  def turn(name, axis, deg):
    o = by[name]; o.rotation_mode = 'XYZ'
    o.rotation_euler = (Matrix.Rotation(math.radians(deg * k), 4, Vector(G(*axis)).normalized())).to_euler()
  turn('door_fl', (0, 1, 0), -65); turn('door_fr', (0, 1, 0), 65); turn('door_rl', (0, 1, 0), -70); turn('door_rr', (0, 1, 0), 70)
  turn('tailgate', (1, 0, 0), 75); turn('bonnet', (1, 0, 0), -50); turn('glovebox_lid', (1, 0, 0), -70)
  for n in ('window_fl', 'window_fr', 'window_rl', 'window_rr'): by[n].scale = (1, 1, max(0.03, 1 - k))
  bpy.context.view_layer.update()


def render(folder, root):
  os.makedirs(folder, exist_ok=True)
  sc = bpy.context.scene
  sc.render.engine = 'BLENDER_WORKBENCH'
  sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 900, 560, 100
  sh = sc.display.shading
  sh.light, sh.color_type = 'STUDIO', 'MATERIAL'
  sh.show_shadows, sh.show_cavity, sh.show_backface_culling = True, True, True
  sc.display.shadow_focus = 0.6
  w = bpy.data.worlds.new('w'); w.color = (0.55, 0.62, 0.68); sc.world = w
  bpy.ops.mesh.primitive_plane_add(size=40)
  g = bpy.context.active_object; gm = bpy.data.materials.new('ground'); gm.diffuse_color = (0.33, 0.36, 0.27, 1); g.data.materials.append(gm)
  cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam

  def shot(name, eye, target, lens=40):
    cam.location = Vector(G(*eye))
    d = Vector(G(*target)) - cam.location
    cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = d.to_track_quat('-Z', 'Y')
    cam.data.lens = lens
    sc.render.filepath = os.path.join(folder, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDER', sc.render.filepath)

  shot('hatch-front', (4.6, 1.5, 5.0), (0, 0.7, 0.2))
  shot('hatch-side', (-8.0, 1.1, 0.05), (0, 0.72, 0.05), lens=45)
  shot('hatch-rear', (-4.2, 2.0, -5.6), (0, 0.75, -0.5))
  shot('hatch-cabin', EYE, (0.25, 0.85, 2.0), lens=18)
  if OPEN:
    open_all(root, 1.0)
    shot('hatch-open-front', (4.4, 2.1, 5.2), (0, 0.75, 0.2))
    shot('hatch-open-rear', (-3.6, 2.1, -5.6), (0, 0.8, -1.0))
    open_all(root, 0.0)


if __name__ == '__main__':
  main()
