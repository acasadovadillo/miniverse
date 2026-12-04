"""offroad.py: builds the first vehicle of the game (ROADMAP Phase 1), a boxy classic 4x4 in the spirit of the long-wheelbase
British station wagons of the 1980s (its real make and model only in src/brands.local.js), and exports it as a light
glTF binary with separate wheels.

Run it with Blender in the background (never while a headless Chrome runs on this Mac: see docs/planes/GUIA.md):
  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
      --python tools/blender/offroad.py -- assets/vehicles/offroad.glb [--renders DIR]

Everything is made here from boxes, lathes and a torus: no downloaded model, no textures. Real metre scale. The game's frame is
used while modelling (x to the vehicle's left, y up, z forward; G() turns it into Blender's, where the front looks down -Y) so the
exported glTF comes out as the game expects a model: +Y up, facing +Z, its origin on the ground halfway between the axles.

Objects (glTF nodes, children of 'offroad'):
  body            everything that does not move: shell, glass, lamps, chassis and axles, cabin (dash, seats, column), spare wheel
  wheel_fl/fr/rl/rr   one wheel each (tyre + rim), its origin at the wheel's centre, rolling round its local X
  steering_wheel  its origin at the hub, turning round its local Z (the game keeps the node's tilt and spins on top of it)
  seat_driver, seat_passenger, eye_driver   empties: where a seated person's hips go and the driver's eye (left-hand drive: +x)
Materials by name (the game swaps them for its own by these names, src/three/vehicle3d.js): paint, roof, trim, glass, chrome,
lamp, amber, red, tyre, rim, seat, cabin.

With --renders DIR it also renders four small previews (Workbench, cheap): f01-offroad-front.png, -side.png, -rear.png and
-cabin.png (from the driver's eye).
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'offroad.glb')
RENDERS = argv[argv.index('--renders') + 1] if '--renders' in argv else None

# ---- Sizes (metres; the game's frame: x left, y up, z forward) ----
WB = 2.794                  # wheelbase
FZ, RZ = WB / 2, -WB / 2    # front and rear axle
TRACK = 0.745               # half track (wheel centre)
R = 0.40                    # tyre radius (235/85 R16)
TW = 0.235                  # tyre width
RIM = 0.205                 # rim radius
ARCH = 0.50                 # half length of a wheel arch
BW = 0.83                   # half width of the body tub
FL = 0.895                  # half width over the arch flares
GW = 0.785                  # half width of the glasshouse (above the belt)
SILL, ARCH_TOP, BELT = 0.52, 1.0, 1.30
FLOOR = 0.70
ROOF0, ROOF1 = 1.93, 1.985  # roof slab
WIN0, WIN1 = 1.36, 1.80     # side windows (above them, the strip of little alpine windows)
FRONT, GRILLE = 2.035, 1.955  # bumper front face, grille face
REAR = -2.30                # rear face of the body
SCREEN0, SCREEN1 = 0.97, 0.89  # windscreen: z at the belt and at the roof (raked back a little)
BONNET0, BONNET1 = 1.215, 1.17  # bonnet height at the screen and at the grille
WING = 1.18                 # flat top of the front wings

COLORS = {   # (base colour, roughness, metallic, alpha)
  'paint': ((0.20, 0.25, 0.17), 0.55, 0.0, 1.0),     # a muted olive green
  'roof': ((0.80, 0.79, 0.74), 0.5, 0.0, 1.0),       # alpine white roof
  'trim': ((0.035, 0.035, 0.035), 0.75, 0.0, 1.0),   # black plastic and steel
  'glass': ((0.10, 0.13, 0.14), 0.05, 0.0, 0.32),
  'chrome': ((0.55, 0.56, 0.56), 0.3, 1.0, 1.0),
  'lamp': ((0.90, 0.90, 0.85), 0.1, 0.0, 1.0),
  'amber': ((0.85, 0.42, 0.05), 0.3, 0.0, 1.0),
  'red': ((0.55, 0.03, 0.02), 0.3, 0.0, 1.0),
  'tyre': ((0.025, 0.025, 0.025), 0.9, 0.0, 1.0),
  'rim': ((0.48, 0.49, 0.47), 0.45, 0.6, 1.0),
  'seat': ((0.06, 0.055, 0.05), 0.85, 0.0, 1.0),
  'cabin': ((0.10, 0.10, 0.10), 0.8, 0.0, 1.0),
}


def G(x, y, z):
  """Game frame (x left, y up, z forward) to Blender's (Z up; the glTF exporter's +Y up turns Blender -Y into +Z)."""
  return (x, -z, y)


def material(name):
  m = bpy.data.materials.get(name)
  if m: return m
  col, rough, metal, alpha = COLORS[name]
  m = bpy.data.materials.new(name)
  m.use_nodes = True
  b = m.node_tree.nodes['Principled BSDF']
  b.inputs['Base Color'].default_value = (*col, 1.0)
  b.inputs['Roughness'].default_value = rough
  b.inputs['Metallic'].default_value = metal
  m.diffuse_color = (*col, alpha)   # (what Workbench shows)
  m.roughness, m.metallic = rough, metal
  if alpha < 1:
    b.inputs['Alpha'].default_value = alpha
    m.surface_render_method = 'BLENDED'
  m.use_backface_culling = True   # (exported as single-sided: the game draws front faces only)
  return m


class Part:
  """A mesh built from quads and triangles in the game's frame, with a material per face."""
  def __init__(self, name):
    self.name, self.v, self.f, self.mat, self.smooth, self.mats = name, [], [], [], [], []

  def mi(self, mat):
    if mat not in self.mats: self.mats.append(mat)
    return self.mats.index(mat)

  def add(self, pts, faces, mat, smooth=False, ref=None):
    """ref: a point inside the shape (or a function of a face's centre giving one): each face is turned to face away from it."""
    o, k = len(self.v), self.mi(mat)
    pts = [tuple(p) for p in pts]
    if ref is None: ref = tuple(sum(p[i] for p in pts) / len(pts) for i in range(3))
    for f in faces:
      c = Vector(tuple(sum(pts[i][a] for i in f) / len(f) for a in range(3)))
      n = Vector((0, 0, 0))
      for a, b in zip(f, f[1:] + f[:1]):   # (Newell's normal)
        p, q = Vector(pts[a]), Vector(pts[b])
        n += Vector(((p.y - q.y) * (p.z + q.z), (p.z - q.z) * (p.x + q.x), (p.x - q.x) * (p.y + q.y)))
      r = Vector(ref(c) if callable(ref) else ref)
      if n.dot(c - r) < 0: f = tuple(reversed(f))
      self.f.append(tuple(o + i for i in f)); self.mat.append(k); self.smooth.append(smooth)
    self.v += pts

  def hexa(self, c, mat):
    """Eight corners: the four at the bottom then the four above them, each ring in the same turn."""
    self.add(c, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)

  def box(self, x0, x1, y0, y1, z0, z1, mat):
    x0, x1 = min(x0, x1), max(x0, x1)
    self.hexa([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], mat)

  def boxs(self, x0, x1, *rest):
    """The same box on both sides (x and -x)."""
    self.box(x0, x1, *rest); self.box(-x0, -x1, *rest)

  def lathe(self, prof, n, mat, at=(0, 0, 0), axis='x', sign=1, smooth=True, inside=None):
    """Turns a profile of (radius, offset along the axis) round the axis: x (wheels), y or z. sign mirrors the offsets.
    A point of radius 0 is a pole (one vertex). Faces are turned away from the point on the axis at offset inside (by default
    the profile's middle offset: right for closed shapes and the tyre; a dish passes a point well behind it)."""
    pts, rings = [], []
    def put(r, w, a):
      c, s = math.cos(a), math.sin(a)
      p = (w, r * c, r * s) if axis == 'x' else (r * c, w, r * s) if axis == 'y' else (r * c, r * s, w)
      pts.append((p[0] + at[0], p[1] + at[1], p[2] + at[2]))
      return len(pts) - 1
    for r, w in prof:
      w *= sign
      rings.append([put(0, w, 0)] * n if r == 0 else [put(r, w, 2 * math.pi * i / n) for i in range(n)])
    faces = []
    for k in range(len(prof) - 1):
      A, B = rings[k], rings[k + 1]
      for i in range(n):
        j = (i + 1) % n
        f = [A[i], A[j], B[j], B[i]]
        f = [v for x, v in enumerate(f) if v not in f[:x]]
        if len(f) >= 3: faces.append(tuple(f))
    mid = (sum(w for r, w in prof) / len(prof) if inside is None else inside) * sign
    ax = {'x': 0, 'y': 1, 'z': 2}[axis]
    def ref(c):   # (the point on the axis level with the face, or the profile's middle when the face is a disc)
      p = list(at); p[ax] += mid
      return tuple(p)
    self.add(pts, faces, mat, smooth, ref)

  def cyl(self, r, w0, w1, n, mat, at=(0, 0, 0), axis='x', smooth=False):
    self.lathe([(0, w0), (r, w0), (r, w1), (0, w1)], n, mat, at, axis, smooth=smooth)

  def build(self, location=(0, 0, 0)):
    me = bpy.data.meshes.new(self.name)
    me.from_pydata([G(*p) for p in self.v], [], self.f)
    for m in self.mats: me.materials.append(material(m))
    for poly, k, s in zip(me.polygons, self.mat, self.smooth):
      poly.material_index = k; poly.use_smooth = s
    ob = bpy.data.objects.new(self.name, me)
    bpy.context.scene.collection.objects.link(ob)
    if location != (0, 0, 0):
      ob.location = Vector(G(*location))
    return ob


# ---- The body ----
def build_body():
  B = Part('body')
  P, T = 'paint', 'trim'
  # Chassis, under-tray, axles and differentials (dark: the underside of the car)
  B.boxs(0.36, 0.46, 0.30, 0.48, REAR + 0.02, GRILLE, T)                   # the two rails
  B.box(-0.58, 0.58, 0.44, SILL, REAR + 0.05, 0.92, T)                       # floor pan under the cabin (inside the tyres)
  for z in (FZ, RZ):
    B.cyl(0.055, -TRACK + 0.10, TRACK - 0.10, 8, T, at=(0, R - 0.02, z))     # axle tube
    B.box(-0.16, 0.04, R - 0.16, R + 0.12, z - 0.14, z + 0.14, T)            # differential
  B.cyl(0.05, RZ + 0.2, FZ - 0.2, 8, T, at=(-0.06, R + 0.02, 0), axis='z')  # propshaft
  # Tub: floor, sides with the wheel arches cut out, rear panel
  B.box(-0.60, 0.60, SILL, FLOOR, REAR, SCREEN0, P)                          # floor slab, inside the tyres
  for z0, z1 in ((REAR, RZ - ARCH), (RZ + ARCH, FZ - ARCH)):
    B.boxs(0.60, BW, SILL, FLOOR, z0, z1, P)                                 # the sills, between the arches
    B.boxs(BW - 0.04, BW, FLOOR, ARCH_TOP, z0, z1, P)                        # lower sides between the arches
  B.boxs(BW - 0.04, BW, ARCH_TOP, BELT, REAR, SCREEN0, P)                    # upper sides, the whole length
  B.boxs(BW - 0.04, BW, FLOOR - 0.10, ARCH_TOP, FZ - ARCH, SCREEN0, P)      # the bit between the front arch and the door
  B.box(-BW, BW, SILL, BELT, REAR, REAR + 0.04, P)                           # rear panel
  B.boxs(BW - 0.05, BW + 0.012, BELT - 0.015, BELT + 0.02, REAR, SCREEN0, P)  # the capping along the belt
  # Rear wheel boxes inside, and the inner walls of the front wells
  B.boxs(0.50, BW - 0.04, 0.90, ARCH_TOP + 0.04, RZ - ARCH + 0.02, RZ + ARCH - 0.02, T)   # (above the tyre: dark, seen in the arch)
  B.boxs(0.50, 0.60, FLOOR, 0.90, RZ - ARCH + 0.02, RZ + ARCH - 0.02, T)                  # (inside it)
  B.boxs(0.48, 0.54, 0.50, WING, FZ - ARCH, GRILLE, T)
  # Arch flares, black, square: a top and the two sides
  for z in (FZ, RZ):
    B.boxs(BW, FL, ARCH_TOP - 0.03, ARCH_TOP + 0.05, z - ARCH - 0.06, z + ARCH + 0.06, T)
    for e in (-1, 1):
      B.boxs(BW, FL, 0.70 if z == FZ and e > 0 else SILL + 0.10, ARCH_TOP + 0.05, z + e * ARCH, z + e * (ARCH + 0.06), T)
  # Front: wings (flat tops), bonnet, grille, lamps
  B.boxs(0.54, BW + 0.01, ARCH_TOP, WING, SCREEN0, GRILLE, P)                # wing over the wheel
  B.boxs(0.54, BW + 0.01, 0.70, ARCH_TOP, FZ + ARCH, GRILLE, P)              # wing in front of the wheel
  B.boxs(0.54, BW + 0.01, 0.86, ARCH_TOP, FZ - ARCH, FZ - ARCH + 0.02, P)    # (the wing's edge round the arch, behind)
  B.hexa([(-0.535, 0.62, SCREEN0), (0.535, 0.62, SCREEN0), (0.535, 0.62, GRILLE - 0.02), (-0.535, 0.62, GRILLE - 0.02),
          (-0.535, BONNET0, SCREEN0), (0.535, BONNET0, SCREEN0), (0.535, BONNET1, GRILLE - 0.02), (-0.535, BONNET1, GRILLE - 0.02)], P)  # bonnet and engine bay
  B.box(-0.535, 0.535, 0.62, BONNET1 - 0.01, GRILLE - 0.02, GRILLE, T)       # grille (black)
  for y in (0.80, 0.92, 1.04):
    B.box(-0.50, 0.50, y, y + 0.03, GRILLE, GRILLE + 0.008, 'chrome')        # its slats
  for s in (-1, 1):
    x = s * 0.68
    B.box(s * 0.54, s * (BW + 0.01), 0.70, WING, GRILLE - 0.01, GRILLE + 0.005, P)  # wing front panel
    B.cyl(0.105, GRILLE + 0.004, GRILLE + 0.03, 14, T, at=(x, 0.98, 0), axis='z')   # headlamp bezel
    B.cyl(0.085, GRILLE + 0.03, GRILLE + 0.04, 14, 'lamp', at=(x, 0.98, 0), axis='z')
    B.box(x - 0.06, x + 0.06, 0.78, 0.84, GRILLE, GRILLE + 0.02, 'amber')     # indicator below it
  # Bumpers: front steel bar on the chassis ends, rear one with the step
  B.box(-0.86, 0.86, 0.36, 0.56, GRILLE + 0.005, FRONT, T)
  B.box(-0.80, 0.80, 0.40, 0.56, REAR - 0.08, REAR, T)
  B.boxs(0.30, 0.42, 0.40, 0.56, REAR - 0.11, REAR - 0.08, T)                # its corners
  # Side steps and door handles, hinges, seams
  B.boxs(BW - 0.02, BW + 0.08, 0.40, 0.46, RZ + ARCH + 0.06, FZ - ARCH - 0.06, T)
  for z0, z1 in ((SCREEN0 - 0.005, 0.03), (0.0, RZ + ARCH + 0.02)):         # front and rear doors
    B.boxs(BW, BW + 0.012, FLOOR - 0.04, BELT - 0.02, z1 - 0.008, z1 + 0.004, T)   # their back seam
    B.boxs(BW, BW + 0.025, 1.15, 1.19, z1 + 0.06, z1 + 0.17, T)               # handle
    for y in (0.85, 1.18):
      B.boxs(BW, BW + 0.02, y, y + 0.08, z0 - 0.06, z0 - 0.02, T)             # hinges
  # Glasshouse: pillars, glass, roof (white, with the gutter)
  A0, A1 = SCREEN0, SCREEN1
  for s in (-1, 1):
    # A pillar along the screen's edge
    B.hexa([(s * GW, BELT, A0 + 0.01), (s * (GW - 0.07), BELT, A0 + 0.01), (s * (GW - 0.07), BELT, A0 - 0.06), (s * GW, BELT, A0 - 0.06),
            (s * GW, ROOF0, A1 + 0.01), (s * (GW - 0.07), ROOF0, A1 + 0.01), (s * (GW - 0.07), ROOF0, A1 - 0.06), (s * GW, ROOF0, A1 - 0.06)], P)
    for zc, w in ((0.015, 0.07), (RZ + ARCH - 0.03, 0.09), (REAR + 0.04, 0.08)):   # B, C and D pillars
      B.box(s * (GW - 0.04), s * GW, BELT, ROOF0, zc - w / 2, zc + w / 2, P)
    B.box(s * (GW - 0.04), s * GW, BELT, WIN0, REAR, A0, P)                  # below the windows
    B.box(s * (GW - 0.04), s * GW, WIN1, ROOF0, REAR, A1, 'roof')            # above them (the alpine strip)
    zA = lambda y: A0 + (A1 - A0) * (y - BELT) / (ROOF0 - BELT) - 0.065   # (the A pillar's back edge at height y)
    g0, g1 = s * (GW - 0.025), s * (GW - 0.015)
    B.hexa([(g0, WIN0, 0.05), (g1, WIN0, 0.05), (g1, WIN0, zA(WIN0)), (g0, WIN0, zA(WIN0)),
            (g0, WIN1, 0.05), (g1, WIN1, 0.05), (g1, WIN1, zA(WIN1)), (g0, WIN1, zA(WIN1))], 'glass')   # front door
    for z0, z1 in ((RZ + ARCH + 0.015, -0.02), (REAR + 0.08, RZ + ARCH - 0.075)):    # rear door, rear side
      B.box(g0, g1, WIN0, WIN1, z0, z1, 'glass')
    for z in (-1.25, -1.75):                                                  # little alpine windows in the roof's sides
      B.box(s * (GW - 0.002), s * (GW + 0.004), WIN1 + 0.025, ROOF0 - 0.02, z - 0.18, z + 0.18, 'glass')
    B.box(s * (BW - 0.05), s * (GW - 0.04), BELT, BELT + 0.02, REAR, A0, P)  # the ledge at the belt
  B.box(-GW - 0.02, GW + 0.02, ROOF0, ROOF1, REAR - 0.02, A1 - 0.03, 'roof')  # roof
  B.box(-GW + 0.06, GW - 0.06, ROOF1, ROOF1 + 0.012, REAR + 0.15, A1 - 0.15, 'roof')   # its raised middle
  # Windscreen: frame top and bottom, glass, wipers
  B.hexa([(-GW, BELT, A0 + 0.04), (GW, BELT, A0 + 0.04), (GW, BELT, A0 - 0.02), (-GW, BELT, A0 - 0.02),
          (-GW, WIN0, A0 + 0.035), (GW, WIN0, A0 + 0.035), (GW, WIN0, A0 - 0.025), (-GW, WIN0, A0 - 0.025)], P)
  B.box(-GW, GW, ROOF0 - 0.06, ROOF0, A1 - 0.06, A1 + 0.01, P)
  zS = lambda y: A0 + (A1 - A0) * (y - BELT) / (ROOF0 - BELT) - 0.02
  y0, y1 = WIN0, ROOF0 - 0.06
  B.hexa([(-GW + 0.07, y0, zS(y0) + 0.005), (GW - 0.07, y0, zS(y0) + 0.005), (GW - 0.07, y0, zS(y0) - 0.005), (-GW + 0.07, y0, zS(y0) - 0.005),
          (-GW + 0.07, y1, zS(y1) + 0.005), (GW - 0.07, y1, zS(y1) + 0.005), (GW - 0.07, y1, zS(y1) - 0.005), (-GW + 0.07, y1, zS(y1) - 0.005)], 'glass')
  for x in (0.44, -0.12):   # (parked, lying along the bottom of the screen)
    y, z = WIN0 + 0.012, zS(WIN0 + 0.012) + 0.03
    B.box(x - 0.40, x, y, y + 0.016, z - 0.006, z + 0.006, T)
  # Rear: two windows over the door, the door's frame, tail lamps, the spare wheel on its carrier
  B.box(-GW, GW, BELT, WIN0 + 0.02, REAR - 0.005, REAR + 0.04, P)
  B.box(-GW, GW, WIN1 - 0.02, ROOF0, REAR - 0.005, REAR + 0.04, P)
  B.box(-0.06, 0.06, WIN0, WIN1, REAR - 0.005, REAR + 0.04, P)               # bar between the windows
  for x0, x1 in ((0.06, GW - 0.04), (-GW + 0.04, -0.06)):
    B.box(x0, x1, WIN0 + 0.02, WIN1 - 0.02, REAR + 0.005, REAR + 0.015, 'glass')
  B.box(-0.70, 0.40, FLOOR - 0.10, BELT - 0.02, REAR - 0.012, REAR - 0.004, P)   # the rear door's skin, standing proud
  for s in (-1, 1):
    B.box(s * 0.70, s * 0.80, 0.72, 0.84, REAR - 0.02, REAR, 'red')
    B.box(s * 0.70, s * 0.80, 0.84, 0.92, REAR - 0.02, REAR, 'amber')
  SZ, SX, SY = REAR - 0.012 - 0.06 - TW / 2, 0.0, 0.98
  B.box(-0.12, 0.12, SY - 0.06, SY + 0.06, REAR - 0.07, REAR - 0.012, T)    # carrier
  tyre_and_rim(B, at=(SX, SY, SZ), axis='z', sign=-1)
  # Mirrors on the doors, by the A pillars
  for s in (-1, 1):
    B.box(s * BW, s * (BW + 0.12), 1.30, 1.33, A0 - 0.16, A0 - 0.12, T)
    B.box(s * (BW + 0.08), s * (BW + 0.22), 1.30, 1.50, A0 - 0.17, A0 - 0.12, T)
  # ---- Cabin (left-hand drive: the driver at +x) ----
  C = 'cabin'
  B.box(-BW + 0.04, BW - 0.04, FLOOR, FLOOR + 0.02, REAR + 0.04, A0 - 0.02, 'seat')   # rubber mat
  B.box(-BW + 0.04, BW - 0.04, 0.95, 1.20, 0.72, A0 - 0.03, C)                         # dashboard
  B.hexa([(-BW + 0.04, 1.20, 0.68), (BW - 0.04, 1.20, 0.68), (BW - 0.04, 1.20, A0 - 0.03), (-BW + 0.04, 1.20, A0 - 0.03),
          (-BW + 0.04, 1.27, 0.74), (BW - 0.04, 1.27, 0.74), (BW - 0.04, 1.27, A0 - 0.03), (-BW + 0.04, 1.27, A0 - 0.03)], C)   # its top shelf
  B.box(0.22, 0.58, 1.27, 1.37, 0.72, 0.82, C)                                          # instrument binnacle
  for x in (0.32, 0.48):
    B.cyl(0.045, 0.715, 0.72, 10, 'lamp', at=(x, 1.32, 0), axis='z')                    # its two dials (pale)
  B.box(-0.13, 0.13, FLOOR, 1.00, 0.05, 0.72, C)                                         # centre tunnel and console
  B.box(-0.012, 0.012, 1.0, 1.22, 0.30, 0.33, C); B.box(-0.03, 0.03, 1.22, 1.26, 0.29, 0.34, 'chrome')   # gear lever
  B.box(-0.14, -0.110, FLOOR, 1.12, 0.34, 0.37, C)                                       # transfer lever (red knob)
  B.box(-0.15, -0.10, 1.12, 1.15, 0.33, 0.38, 'red')
  for x in (0.43, -0.43):
    seat(B, x, 0.0)
  B.box(-0.70, 0.70, FLOOR, 0.95, -1.15, -0.65, 'seat')                                   # rear bench: base
  B.hexa([(-0.70, 0.95, -1.18), (0.70, 0.95, -1.18), (0.70, 0.95, -1.08), (-0.70, 0.95, -1.08),
          (-0.70, 1.55, -1.30), (0.70, 1.55, -1.30), (0.70, 1.55, -1.20), (-0.70, 1.55, -1.20)], 'seat')   # and back
  # Steering column (the wheel itself is its own object)
  hub = steering_hub()
  d = Vector((0, -math.sin(STEER_TILT), math.cos(STEER_TILT)))   # from the hub along the column, into the dash (game frame)
  a = Vector(hub) + d * 0.03; b = Vector(hub) + d * 0.42
  col = Part('col'); col.cyl(0.035, 0, (b - a).length, 8, C, axis='z')
  # (the column: a cylinder along z, tilted like the wheel and put at the hub; turning keeps its faces' sides)
  rot = Matrix.Rotation(STEER_TILT, 4, 'X')
  o, k = len(B.v), B.mi(C)
  B.v += [tuple(rot @ Vector(p) + a) for p in col.v]
  for f in col.f:
    B.f.append(tuple(o + i for i in f)); B.mat.append(k); B.smooth.append(False)
  return B


STEER_TILT = math.radians(35)   # the wheel's axis below horizontal (into the dash): an upright wheel, plane ~35 degrees off vertical


def steering_hub():
  return (0.43, 1.36, 0.50)


def seat(B, x, z):
  """A front seat: cushion, back and headrest, its hips at (x, 1.0, z)."""
  w = 0.23
  B.box(x - w, x + w, FLOOR, 0.86, z - 0.22, z + 0.30, 'cabin')                 # box under it
  B.box(x - w, x + w, 0.86, 0.99, z - 0.20, z + 0.34, 'seat')                   # cushion
  B.hexa([(x - w, 0.99, z - 0.24), (x + w, 0.99, z - 0.24), (x + w, 0.99, z - 0.12), (x - w, 0.99, z - 0.12),
          (x - w, 1.62, z - 0.36), (x + w, 1.62, z - 0.36), (x + w, 1.62, z - 0.24), (x - w, 1.62, z - 0.24)], 'seat')
  B.hexa([(x - 0.13, 1.64, z - 0.37), (x + 0.13, 1.64, z - 0.37), (x + 0.13, 1.64, z - 0.27), (x - 0.13, 1.64, z - 0.27),
          (x - 0.13, 1.84, z - 0.40), (x + 0.13, 1.84, z - 0.40), (x + 0.13, 1.84, z - 0.30), (x - 0.13, 1.84, z - 0.30)], 'seat')


def tyre_and_rim(P, at=(0, 0, 0), axis='x', sign=1, n=20):
  """A tyre (a smooth lathe of its section) and a steel rim with its dish and hub, the outer face towards +sign."""
  h = TW / 2
  tyre = [(RIM + 0.01, -h + 0.02), (R - 0.06, -h), (R - 0.015, -h + 0.015), (R, -h + 0.05), (R, h - 0.05), (R - 0.015, h - 0.015), (R - 0.06, h), (RIM + 0.01, h - 0.02)]
  P.lathe(tyre, n, 'tyre', at, axis, sign)
  rim = [(RIM + 0.012, h - 0.02), (RIM, h - 0.035), (RIM - 0.04, h - 0.05), (0.11, h - 0.045), (0.085, h - 0.025), (0.05, h - 0.02), (0.0001, h - 0.02)]
  P.lathe(rim, 14, 'rim', at, axis, sign, smooth=False, inside=-1)
  P.lathe([(RIM + 0.012, -h + 0.02), (RIM, -h + 0.05), (0, -h + 0.05)], 12, 'rim', at, axis, sign, smooth=False, inside=1)


def build_wheel(name, side):
  """A wheel's object at its own centre; side +1 for the left wheels (outer face to +x), -1 for the right ones."""
  W = Part(name)
  tyre_and_rim(W, sign=side)
  # the tread: blocks across the crown, so a rolling wheel is seen to turn
  n = 14
  for i in range(n):
    a = 2 * math.pi * (i + 0.5) / n
    for e in (-1, 1):
      w0, w1 = (0.005, TW / 2 - 0.035) if e > 0 else (-(TW / 2 - 0.035), -0.005)
      c, s = math.cos(a), math.sin(a)
      ca, sa = math.cos(a + 0.12 * e), math.sin(a + 0.12 * e)
      r0, r1 = R - 0.01, R + 0.008
      pts = []
      for r in (r0, r1):
        for (cc, ss) in ((c, s), (ca, sa)):
          pts += [(w0, r * cc, r * ss), (w1, r * cc, r * ss)]
      # order: bottom ring (r0) as a quad, top ring (r1) the same
      q = [pts[0], pts[1], pts[3], pts[2], pts[4], pts[5], pts[7], pts[6]]
      W.hexa(q, 'tyre')
  return W.build()


def build_steering():
  S = Part('steering_wheel')
  # rim: a torus in the local XY plane (axis local z), three spokes, the hub
  n, m, r0, r1 = 18, 6, 0.19, 0.017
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
    # a flat spoke from the hub to the rim
    w = 0.018
    S.hexa([(0.04 * c - w * s, 0.04 * s + w * c, -0.012), (0.04 * c + w * s, 0.04 * s - w * c, -0.012), (0.18 * c + w * s, 0.18 * s - w * c, -0.004), (0.18 * c - w * s, 0.18 * s + w * c, -0.004),
            (0.04 * c - w * s, 0.04 * s + w * c, 0.0), (0.04 * c + w * s, 0.04 * s - w * c, 0.0), (0.18 * c + w * s, 0.18 * s - w * c, 0.008), (0.18 * c - w * s, 0.18 * s + w * c, 0.008)], 'trim')
  S.cyl(0.055, -0.03, 0.015, 12, 'trim', axis='z')
  ob = S.build()
  # its tilt: the wheel's axis (local z in the game's frame) leaning back towards the driver; then at the hub
  ob.rotation_mode = 'XYZ'
  ob.rotation_euler = (STEER_TILT, 0, 0)   # (in Blender local -Y is the game's z: turning round X by the tilt takes it to (0, -sin, cos))
  ob.location = Vector(G(*steering_hub()))
  return ob


def empty(name, p, parent):
  e = bpy.data.objects.new(name, None)
  e.empty_display_size = 0.15
  bpy.context.scene.collection.objects.link(e)
  e.location = Vector(G(*p)); e.parent = parent
  return e


def main():
  bpy.ops.wm.read_factory_settings(use_empty=True)
  root = bpy.data.objects.new('offroad', None)
  bpy.context.scene.collection.objects.link(root)
  body = build_body().build()
  # the wheels: one mesh for the two of each side (the glTF keeps one copy of each; the game shares the geometry)
  left, right = build_wheel('wheel_fl', 1), build_wheel('wheel_fr', -1)
  wheels = [left, right]
  for n, src in (('wheel_rl', left), ('wheel_rr', right)):
    o = bpy.data.objects.new(n, src.data); bpy.context.scene.collection.objects.link(o); wheels.append(o)
  for o, (x, z) in zip(wheels, ((TRACK, FZ), (-TRACK, FZ), (TRACK, RZ), (-TRACK, RZ))):
    o.location = Vector(G(x, R, z))
  left.data.name, right.data.name = 'wheel_left', 'wheel_right'
  steer = build_steering()
  for o in [body, steer, *wheels]: o.parent = root
  empty('seat_driver', (0.43, 1.0, 0.0), root)
  empty('seat_passenger', (-0.43, 1.0, 0.0), root)
  empty('eye_driver', (0.43, 1.74, 0.02), root)
  objs = [root, body, steer, *wheels] + [o for o in root.children if o.type == 'EMPTY']
  tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == 'MESH'}
  print('TRIS', tris, 'total', sum(tris.values()))
  # size check (the body's bounds in the game's frame)
  vs = [Vector(v.co) for v in body.data.vertices]
  xs, ys, zs = [v.x for v in vs], [v.z for v in vs], [-v.y for v in vs]
  print('SIZE length %.3f width %.3f (mirrors) top %.3f over the ground' % (max(zs) - min(zs), max(xs) - min(xs), max(ys)))
  os.makedirs(os.path.dirname(OUT), exist_ok=True)
  bpy.ops.object.select_all(action='DESELECT')
  for o in objs: o.select_set(True)
  bpy.context.view_layer.objects.active = root
  bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                            export_texcoords=False, export_normals=True, export_tangents=False, export_materials='EXPORT',
                            export_cameras=False, export_lights=False, export_extras=False, export_animations=False)
  print('GLB', OUT, os.path.getsize(OUT), 'bytes')
  if RENDERS: render(RENDERS, root)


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
  # the ground: a big grey-green plane (not exported)
  bpy.ops.mesh.primitive_plane_add(size=40)
  g = bpy.context.active_object; gm = bpy.data.materials.new('ground'); gm.diffuse_color = (0.33, 0.36, 0.27, 1); g.data.materials.append(gm)
  cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam

  def shot(name, eye, target, lens=40):
    cam.location = Vector(G(*eye))
    d = Vector(G(*target)) - cam.location
    cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = d.to_track_quat('-Z', 'Y')
    cam.data.lens = lens
    sc.render.filepath = os.path.join(folder, 'f01-offroad-%s.png' % name)
    bpy.ops.render.render(write_still=True)
    print('RENDER', sc.render.filepath)

  shot('front', (5.2, 1.6, 5.4), (0, 0.95, 0.1))
  shot('side', (-8.5, 1.3, -0.15), (0, 1.0, -0.15), lens=45)
  shot('rear', (-4.6, 2.4, -6.0), (0, 1.0, -0.6))
  shot('cabin', (0.43, 1.74, 0.02), (0.30, 1.30, 2.5), lens=18)


main()
