"""offroad.py: builds the first vehicle of the game (ROADMAP Phase 1), a boxy classic 4x4 in the spirit of the long-wheelbase
British station wagons of the 1980s (its real make and model only in src/brands.local.js), and exports it as a light
glTF binary with its moving parts apart (PLAN-coche-interior T1).

Run it with Blender in the background (never while a headless Chrome runs on this Mac: see docs/planes/GUIA.md):
  nice -n 10 /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
      --python tools/blender/offroad.py -- assets/vehicles/offroad.glb [--renders DIR] [--open]

Everything is made here from boxes, lathes and a torus: no downloaded model, no textures. Real metre scale. The game's frame is
used while modelling (x to the vehicle's left, y up, z forward; G() turns it into Blender's, where the front looks down -Y) so the
exported glTF comes out as the game expects a model: +Y up, facing +Z, its origin on the ground halfway between the axles.

Objects (glTF nodes, children of 'offroad'). Each moving part has its origin on its pivot and no turn of its own (the game turns
it round an axis of the model's frame: src/three/vehicle3d.js MOVES), except the steering wheel:
  body            everything that does not move: shell, fixed glass, chassis and axles, engine bay and engine, cabin
  wheel_fl/fr/rl/rr   one wheel each (tyre + rim), its origin at the wheel's centre, rolling round its local X
  spare_wheel     the spare on the tailgate (a child of it), the same mesh as the left wheels
  steering_wheel  its origin at the hub, turning round its local Z (the game keeps the node's tilt and spins on top of it)
  door_fl/fr/rl/rr    the doors, their origin on the hinge line (vertical, at the front edge); front windows and mirrors on them
  window_fl/fr    the front doors' glass (a child of its door), its origin on its bottom edge: wound down by scaling its height
  window_rl/rr    the rear doors' front pane (a child of its door), sliding back over the fixed one
  tailgate        the rear door, hinged on the right (-x), with its window, the spare wheel and its carrier
  bonnet          its origin on its rear edge (it lifts round x); the engine under it is part of the body
  glovebox_lid    on the passenger's side of the dashboard, its origin on its bottom edge
  wiper_l, wiper_r    lying at the foot of the windscreen, their origin on their pivot (they sweep in the screen's plane)
  needle_speed, needle_fuel   on the dials, their origin at the dial's middle (they turn round z)
  lights          every lamp in one mesh, with a per-vertex attribute _FN (the lamp's function: FN below) and the lens colours
                  as materials (lamp, amber, red, tell); the game draws it with one material and a mask of the lamps lit
Empties: seat_driver, seat_passenger, seat_rear_l, seat_rear_r, seat_rear_m (where a seated person's hips go), eye_driver,
  handle_out_fl/fr/rl/rr/tg and handle_in_fl/fr/rl/rr (on each door: they move with it), grip_l/grip_r (on the steering wheel's
  rim), gear_knob, glovebox, boot.
Materials by name (the game swaps them for its own by these names): paint, roof, trim, glass, chrome, lamp, amber, red, tell, tyre,
rim, seat, cabin, dial.

With --renders DIR it also renders small previews (Workbench, cheap): f01-offroad-front.png, -side.png, -rear.png and -cabin.png,
and with --open the T1 sheet's ones (car-t1-blender-*.png): doors, tailgate and bonnet open, windows down, the cabin from the
driver's eye with the glovebox open, the rear seats.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(argv[0] if argv else 'offroad.glb')
RENDERS = argv[argv.index('--renders') + 1] if '--renders' in argv else None
OPEN = '--open' in argv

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
# The doors (z of their back and front edges; the front edge is the hinge's line, just outside the skin at HX)
DF0, DF1 = 0.03, 0.90       # front doors (below NOTCH_Y the front door stops at DFN, behind the wheel arch's flare)
DFN, NOTCH_Y = 0.83, ARCH_TOP + 0.06
DR0, DR1 = -0.83, -0.04     # rear doors
DOOR_Y0 = FLOOR + 0.005     # their bottom (over the sill)
HX = BW + 0.008             # the hinges' line
# The tailgate: from TX0 (its hinge, on the right) to TX1, up to the side windows' top
TX0, TX1 = -0.70, 0.42
# The rear bench (0.10 m forwards of where it was: its ends no longer in the wheel boxes) and the seats' hips
BENCH_Z = -0.80
SEATS = {'seat_driver': (0.43, 1.0, 0.0), 'seat_passenger': (-0.43, 1.0, 0.0), 'seat_rear_l': (0.45, 0.96, -0.86),
         'seat_rear_r': (-0.45, 0.96, -0.86), 'seat_rear_m': (0.0, 0.96, -0.86)}
# The lamps' functions (the lights mesh's _FN; the same numbers as src/three/vehicle3d.js FN)
FN = {'head': 0, 'position': 1, 'ind_l': 2, 'ind_r': 3, 'tail': 4, 'reverse': 5, 'fog_front': 6, 'fog_rear': 7, 'plate': 8,
      'dome': 9, 'tell_ind': 10, 'tell_high': 11, 'tell_warn': 12}

COLORS = {   # (base colour, roughness, metallic, alpha)
  'paint': ((0.20, 0.25, 0.17), 0.55, 0.0, 1.0),     # a muted olive green
  'roof': ((0.80, 0.79, 0.74), 0.5, 0.0, 1.0),       # alpine white roof
  'trim': ((0.035, 0.035, 0.035), 0.75, 0.0, 1.0),   # black plastic and steel
  'glass': ((0.10, 0.13, 0.14), 0.05, 0.0, 0.32),
  'chrome': ((0.55, 0.56, 0.56), 0.3, 1.0, 1.0),
  'lamp': ((0.90, 0.90, 0.85), 0.1, 0.0, 1.0),
  'amber': ((0.85, 0.42, 0.05), 0.3, 0.0, 1.0),
  'red': ((0.55, 0.03, 0.02), 0.3, 0.0, 1.0),
  'tell': ((0.06, 0.07, 0.06), 0.3, 0.0, 1.0),       # a warning lamp, unlit
  'tyre': ((0.025, 0.025, 0.025), 0.9, 0.0, 1.0),
  'rim': ((0.48, 0.49, 0.47), 0.45, 0.6, 1.0),
  'seat': ((0.06, 0.055, 0.05), 0.85, 0.0, 1.0),
  'cabin': ((0.10, 0.10, 0.10), 0.8, 0.0, 1.0),
  'dial': ((0.82, 0.80, 0.72), 0.4, 0.0, 1.0),       # the dials' faces (no longer the headlamps' material)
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
  """A mesh built from quads and triangles in the game's frame, with a material per face (and, for the lamps, a function per
  vertex)."""
  def __init__(self, name):
    self.name, self.v, self.f, self.mat, self.smooth, self.mats, self.fn = name, [], [], [], [], [], []

  def mi(self, mat):
    if mat not in self.mats: self.mats.append(mat)
    return self.mats.index(mat)

  def add(self, pts, faces, mat, smooth=False, ref=None, fn=0):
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
    self.v += pts; self.fn += [fn] * len(pts)

  def hexa(self, c, mat, fn=0):
    """Eight corners: the four at the bottom then the four above them, each ring in the same turn."""
    self.add(c, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat, fn=fn)

  def box(self, x0, x1, y0, y1, z0, z1, mat, fn=0):
    x0, x1 = min(x0, x1), max(x0, x1)
    self.hexa([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], mat, fn)

  def boxs(self, x0, x1, *rest):
    """The same box on both sides (x and -x)."""
    self.box(x0, x1, *rest); self.box(-x0, -x1, *rest)

  def bar(self, a, b, w, d, mat, up=(0, 0, 1)):
    """A thin bar from a to b (w wide, d deep along up: the plane it lies in is across up)."""
    a, b, up = Vector(a), Vector(b), Vector(up).normalized()
    s = (b - a).cross(up).normalized() * (w / 2); u = up * (d / 2)
    c = [a - s - u, a + s - u, b + s - u, b - s - u, a - s + u, a + s + u, b + s + u, b - s + u]
    self.add([tuple(p) for p in c], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)

  def lathe(self, prof, n, mat, at=(0, 0, 0), axis='x', sign=1, smooth=True, inside=None, fn=0):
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
    self.add(pts, faces, mat, smooth, ref, fn)

  def cyl(self, r, w0, w1, n, mat, at=(0, 0, 0), axis='x', smooth=False, fn=0):
    self.lathe([(0, w0), (r, w0), (r, w1), (0, w1)], n, mat, at, axis, smooth=smooth, fn=fn)

  def build(self, pivot=(0, 0, 0), parent=None, attr=False):
    """The object, its origin at pivot (the game's frame, the model's: also under a parent, which has no turn of its own)."""
    px, py, pz = pivot
    me = bpy.data.meshes.new(self.name + '_m')   # (the mesh's own name: never a node's, so the game tells them apart)
    me.from_pydata([G(x - px, y - py, z - pz) for x, y, z in self.v], [], self.f)
    for m in self.mats: me.materials.append(material(m))
    for poly, k, s in zip(me.polygons, self.mat, self.smooth):
      poly.material_index = k; poly.use_smooth = s
    if attr:   # (the lamps' function, a float per vertex: exported as _FN, the game reads it as _fn)
      a = me.attributes.new(name='_FN', type='FLOAT', domain='POINT')
      a.data.foreach_set('value', [float(v) for v in self.fn])
    ob = bpy.data.objects.new(self.name, me)
    bpy.context.scene.collection.objects.link(ob)
    place(ob, pivot, parent)
    return ob


def place(ob, p, parent=None):
  """Puts an object at the game-frame point p of the model, under parent if any (parents here have no turn: an offset)."""
  if parent is not None:
    ob.parent = parent; ob.matrix_parent_inverse = Matrix.Identity(4)
    q = Vector(G(*p)) - parent.matrix_world.translation
    ob.location = q
  else:
    ob.location = Vector(G(*p))
  bpy.context.view_layer.update()


# ---- The body: what never moves ----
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
  # Tub: floor, sills, the sides where there are no doors, the rear panel round the tailgate
  B.box(-0.60, 0.60, SILL, FLOOR, REAR, SCREEN0, P)                          # floor slab, inside the tyres
  for z0, z1 in ((REAR, RZ - ARCH), (RZ + ARCH, FZ - ARCH)):
    B.boxs(0.60, BW, SILL, FLOOR, z0, z1, P)                                 # the sills, between the arches
  for z0, z1 in ((REAR, RZ - ARCH), (RZ + ARCH, DR0 - 0.005), (DR1 + 0.005, DF0 - 0.005)):
    B.boxs(BW - 0.04, BW, FLOOR, ARCH_TOP, z0, z1, P)                        # lower sides: behind the arch, before the rear door, the B post
  for z0, z1 in ((REAR, DR0 - 0.005), (DR1 + 0.005, DF0 - 0.005)):
    B.boxs(BW - 0.04, BW, ARCH_TOP, BELT, z0, z1, P)                         # upper sides
    B.boxs(BW - 0.05, BW + 0.012, BELT - 0.015, BELT + 0.02, z0, z1, P)      # the capping along the belt
    B.box(BW - 0.05, GW - 0.04, BELT, BELT + 0.02, z0, z1, P); B.box(-(BW - 0.05), -(GW - 0.04), BELT, BELT + 0.02, z0, z1, P)   # the ledge
  # between the front arch and the front door (the door's lower front edge is behind the arch's flare, DFN)
  B.boxs(BW - 0.04, BW, FLOOR - 0.10, ARCH_TOP, FZ - ARCH, SCREEN0, P)
  B.boxs(BW - 0.04, BW, FLOOR, NOTCH_Y, DFN + 0.005, FZ - ARCH, P)
  B.boxs(BW - 0.04, BW, ARCH_TOP, NOTCH_Y, FZ - ARCH, SCREEN0, P)
  B.boxs(BW - 0.04, BW, NOTCH_Y, BELT, DF1 + 0.005, SCREEN0, P)
  B.boxs(BW - 0.05, BW + 0.012, BELT - 0.015, BELT + 0.02, DF1 + 0.005, SCREEN0, P)
  # the rear panel round the tailgate: below it, left of it (with the left lamps), right of it (the right lamps), above it
  B.box(-BW, BW, SILL, FLOOR - 0.10, REAR, REAR + 0.04, P)
  B.box(TX1 + 0.005, BW, FLOOR - 0.10, BELT, REAR, REAR + 0.04, P)
  B.box(-BW, TX0 - 0.012, FLOOR - 0.10, BELT, REAR, REAR + 0.04, P)
  for x0, x1, y0, y1 in ((TX1 + 0.005, TX1 + 0.05, BELT, ROOF0), (GW - 0.04, GW, BELT, ROOF0), (TX1 + 0.05, GW - 0.04, BELT, WIN0 + 0.02), (TX1 + 0.05, GW - 0.04, WIN1 - 0.03, ROOF0)):
    B.box(x0, x1, y0, y1, REAR - 0.005, REAR + 0.04, P)
  B.box(-GW, TX0 - 0.012, BELT, ROOF0, REAR - 0.005, REAR + 0.04, P)
  B.box(TX0 - 0.012, TX1 + 0.005, WIN1 + 0.005, ROOF0, REAR - 0.005, REAR + 0.04, P)
  B.box(TX1 + 0.05, GW - 0.04, WIN0 + 0.02, WIN1 - 0.03, REAR + 0.010, REAR + 0.020, 'glass')   # a narrow fixed pane beside it
  # Rear wheel boxes inside, and the inner walls of the front wells
  B.boxs(0.50, BW - 0.04, 0.90, ARCH_TOP + 0.04, RZ - ARCH + 0.02, RZ + ARCH - 0.02, T)   # (above the tyre: dark, seen in the arch)
  B.boxs(0.50, 0.60, FLOOR, 0.90, RZ - ARCH + 0.02, RZ + ARCH - 0.02, T)                  # (inside it)
  B.boxs(0.48, 0.54, 0.50, WING, FZ - ARCH, GRILLE, T)
  # Arch flares, black, square: a top and the two sides
  for z in (FZ, RZ):
    B.boxs(BW, FL, ARCH_TOP - 0.03, ARCH_TOP + 0.05, z - ARCH - 0.06, z + ARCH + 0.06, T)
    for e in (-1, 1):
      B.boxs(BW, FL, 0.70 if z == FZ and e > 0 else SILL + 0.10, ARCH_TOP + 0.05, z + e * ARCH, z + e * (ARCH + 0.06), T)
  # Front: wings (flat tops), the engine bay under the bonnet, grille, the lamps' bezels
  B.boxs(0.54, BW + 0.01, ARCH_TOP, WING, SCREEN0, GRILLE, P)                # wing over the wheel
  B.boxs(0.54, BW + 0.01, 0.70, ARCH_TOP, FZ + ARCH, GRILLE, P)              # wing in front of the wheel
  B.boxs(0.54, BW + 0.01, 0.86, ARCH_TOP, FZ - ARCH, FZ - ARCH + 0.02, P)    # (the wing's edge round the arch, behind)
  B.box(-0.535, 0.535, 0.62, 0.70, SCREEN0, GRILLE - 0.02, T)                # the bay's floor
  B.box(-0.535, 0.535, 0.62, BONNET0 - 0.035, SCREEN0 - 0.03, SCREEN0, P)    # the bulkhead behind the engine
  B.boxs(0.50, 0.54, WING - 0.02, WING, SCREEN0, GRILLE - 0.02, P)           # the wings' inner lips the bonnet rests on
  B.box(-0.26, 0.26, 0.72, 1.06, 1.18, 1.74, 'rim')                          # the engine block
  B.box(-0.20, 0.20, 1.06, 1.11, 1.24, 1.68, 'red')                          # its rocker cover
  B.box(-0.30, -0.10, 1.00, 1.08, 1.02, 1.16, 'chrome')                      # the air filter
  B.box(0.30, 0.48, 0.90, 1.08, 1.05, 1.25, T)                               # the battery
  B.box(-0.46, 0.46, 0.70, 1.12, 1.80, 1.86, T)                              # the radiator
  B.box(-0.535, 0.535, 0.62, BONNET1 - 0.01, GRILLE - 0.02, GRILLE, T)       # grille (black)
  for y in (0.80, 0.92, 1.04):
    B.box(-0.50, 0.50, y, y + 0.03, GRILLE, GRILLE + 0.008, 'chrome')        # its slats
  for s in (-1, 1):
    x = s * 0.68
    B.box(s * 0.54, s * (BW + 0.01), 0.70, WING, GRILLE - 0.01, GRILLE + 0.005, P)  # wing front panel
    B.cyl(0.105, GRILLE + 0.004, GRILLE + 0.03, 14, T, at=(x, 0.98, 0), axis='z')   # headlamp bezel
  # Bumpers: front steel bar on the chassis ends (the fog lamps on it), rear one with the step and the number plate
  B.box(-0.86, 0.86, 0.36, 0.56, GRILLE + 0.005, FRONT, T)
  B.box(-0.80, 0.80, 0.40, 0.56, REAR - 0.08, REAR, T)
  B.boxs(0.30, 0.42, 0.40, 0.56, REAR - 0.11, REAR - 0.08, T)                # its corners
  B.box(-0.26, 0.26, 0.43, 0.53, REAR - 0.086, REAR - 0.08, 'roof')          # the number plate
  # Side steps
  B.boxs(BW - 0.02, BW + 0.08, 0.40, 0.46, RZ + ARCH + 0.06, FZ - ARCH - 0.06, T)
  # Glasshouse: pillars, fixed glass, roof (white, with the gutter)
  A0, A1 = SCREEN0, SCREEN1
  for s in (-1, 1):
    # A pillar along the screen's edge
    B.hexa([(s * GW, BELT, A0 + 0.01), (s * (GW - 0.07), BELT, A0 + 0.01), (s * (GW - 0.07), BELT, A0 - 0.06), (s * GW, BELT, A0 - 0.06),
            (s * GW, ROOF0, A1 + 0.01), (s * (GW - 0.07), ROOF0, A1 + 0.01), (s * (GW - 0.07), ROOF0, A1 - 0.06), (s * GW, ROOF0, A1 - 0.06)], P)
    for z0, z1 in ((DR1 + 0.005, DF0 - 0.005), (DR0 - 0.075, DR0 - 0.005), (REAR + 0.0, REAR + 0.08)):   # B, C and D pillars (up to the
      B.box(s * (GW - 0.04), s * GW, BELT, WIN1, z0, z1, P)                                        # white strip, not into it)
    B.box(s * (GW - 0.04), s * GW, BELT, WIN0, REAR, DR0 - 0.005, P)         # below the rear side window
    B.box(s * (GW - 0.04), s * (GW - 0.003), WIN1, ROOF0, REAR, A1, 'roof')  # above the windows (the alpine strip; 3 mm in from the
    #                                                                          # A pillar's and the rear corners' faces: no flicker)
    g0, g1 = s * (GW - 0.025), s * (GW - 0.015)
    B.box(g0, g1, WIN0, WIN1, REAR + 0.08, DR0 - 0.075, 'glass')             # the rear side window
    for z in (-1.25, -1.75):                                                  # little alpine windows in the roof's sides
      B.box(s * (GW - 0.002), s * (GW + 0.004), WIN1 + 0.025, ROOF0 - 0.02, z - 0.18, z + 0.18, 'glass')
  B.box(-GW - 0.02, GW + 0.02, ROOF0, ROOF1, REAR - 0.02, A1 - 0.03, 'roof')  # roof
  B.box(-GW + 0.06, GW - 0.06, ROOF1, ROOF1 + 0.012, REAR + 0.15, A1 - 0.15, 'roof')   # its raised middle
  B.box(-GW + 0.04, GW - 0.04, ROOF0 - 0.012, ROOF0, REAR + 0.05, A1 - 0.06, 'seat')   # the headlining, dark
  # Windscreen: frame top and bottom, glass
  B.hexa([(-GW, BELT, A0 + 0.04), (GW, BELT, A0 + 0.04), (GW, BELT, A0 - 0.02), (-GW, BELT, A0 - 0.02),
          (-GW, WIN0, A0 + 0.035), (GW, WIN0, A0 + 0.035), (GW, WIN0, A0 - 0.025), (-GW, WIN0, A0 - 0.025)], P)
  B.box(-GW, GW, ROOF0 - 0.06, ROOF0, A1 - 0.06, A1 + 0.01, P)
  y0, y1 = WIN0, ROOF0 - 0.06
  B.hexa([(-GW + 0.07, y0, zS(y0) + 0.005), (GW - 0.07, y0, zS(y0) + 0.005), (GW - 0.07, y0, zS(y0) - 0.005), (-GW + 0.07, y0, zS(y0) - 0.005),
          (-GW + 0.07, y1, zS(y1) + 0.005), (GW - 0.07, y1, zS(y1) + 0.005), (GW - 0.07, y1, zS(y1) - 0.005), (-GW + 0.07, y1, zS(y1) - 0.005)], 'glass')
  # ---- Cabin (left-hand drive: the driver at +x) ----
  C = 'cabin'
  B.box(-BW + 0.04, BW - 0.04, FLOOR, FLOOR + 0.02, REAR + 0.04, A0 - 0.02, 'seat')   # rubber mat
  B.box(-BW + 0.04, BW - 0.04, 0.95, 1.20, 0.72, A0 - 0.03, C)                         # dashboard
  B.hexa([(-BW + 0.04, 1.20, 0.68), (BW - 0.04, 1.20, 0.68), (BW - 0.04, 1.20, A0 - 0.03), (-BW + 0.04, 1.20, A0 - 0.03),
          (-BW + 0.04, 1.27, 0.74), (BW - 0.04, 1.27, 0.74), (BW - 0.04, 1.27, A0 - 0.03), (-BW + 0.04, 1.27, A0 - 0.03)], C)   # its top shelf
  B.box(-0.63, -0.27, 1.00, 1.14, 0.7185, 0.7195, T)                                    # the glovebox's dark mouth (behind its lid)
  B.box(0.22, 0.58, 1.27, 1.37, 0.72, 0.82, C)                                          # instrument binnacle
  for x in DIALS:
    B.cyl(0.045, 0.715, 0.72, 14, 'dial', at=(x, 1.32, 0), axis='z')                    # its two dials
  B.box(-0.13, 0.13, FLOOR, 1.00, 0.05, 0.72, C)                                         # centre tunnel and console
  B.box(-0.012, 0.012, 1.0, 1.22, 0.30, 0.33, C); B.box(-0.03, 0.03, 1.22, 1.26, 0.29, 0.34, 'chrome')   # gear lever
  B.box(-0.14, -0.110, FLOOR, 1.12, 0.34, 0.37, C)                                       # transfer lever (red knob)
  B.box(-0.15, -0.10, 1.12, 1.15, 0.33, 0.38, 'red')
  for x in (0.43, -0.43):
    seat(B, x, 0.0)
  # the rear bench, for three (its ends forward of the wheel boxes)
  bz = BENCH_Z
  B.box(-0.70, 0.70, FLOOR, 0.95, bz - 0.09, bz + 0.25, 'seat')
  B.box(-0.49, 0.49, FLOOR, 0.95, bz - 0.25, bz - 0.09, 'seat')
  B.hexa([(-0.68, 0.95, bz - 0.27), (0.68, 0.95, bz - 0.27), (0.68, 0.95, bz - 0.17), (-0.68, 0.95, bz - 0.17),
          (-0.68, 1.55, bz - 0.39), (0.68, 1.55, bz - 0.39), (0.68, 1.55, bz - 0.29), (-0.68, 1.55, bz - 0.29)], 'seat')
  for x in (-0.45, 0.0, 0.45):   # its three headrests
    B.hexa([(x - 0.12, 1.57, bz - 0.40), (x + 0.12, 1.57, bz - 0.40), (x + 0.12, 1.57, bz - 0.31), (x - 0.12, 1.57, bz - 0.31),
            (x - 0.12, 1.74, bz - 0.43), (x + 0.12, 1.74, bz - 0.43), (x + 0.12, 1.74, bz - 0.34), (x - 0.12, 1.74, bz - 0.34)], 'seat')
  # Steering column (the wheel itself is its own object)
  hub = steering_hub()
  d = Vector((0, -math.sin(STEER_TILT), math.cos(STEER_TILT)))   # from the hub along the column, into the dash (game frame)
  a = Vector(hub) + d * 0.03; b = Vector(hub) + d * 0.42
  col = Part('col'); col.cyl(0.035, 0, (b - a).length, 8, C, axis='z')
  # (the column: a cylinder along z, tilted like the wheel and put at the hub; turning keeps its faces' sides)
  rot = Matrix.Rotation(STEER_TILT, 4, 'X')
  o, k = len(B.v), B.mi(C)
  B.v += [tuple(rot @ Vector(p) + a) for p in col.v]; B.fn += [0] * len(col.v)
  for f in col.f:
    B.f.append(tuple(o + i for i in f)); B.mat.append(k); B.smooth.append(False)
  return B


STEER_TILT = math.radians(35)   # the wheel's axis below horizontal (into the dash): an upright wheel, plane ~35 degrees off vertical
DIALS = (0.48, 0.32)            # the speedometer's and the fuel gauge's x (the binnacle's face at z 0.715, y 1.32)
zS = lambda y: SCREEN0 + (SCREEN1 - SCREEN0) * (y - BELT) / (ROOF0 - BELT) - 0.02   # the windscreen's z at height y
zA = lambda y: SCREEN0 + (SCREEN1 - SCREEN0) * (y - BELT) / (ROOF0 - BELT) - 0.065  # the A pillar's back edge at height y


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


# ---- The doors ----
def build_door(name, s, front):
  """A side door (s: +1 left, -1 right), its origin on the hinge line; with its glass (a child) and, the front ones, the mirror.
  Returns (door, window, the handles' points)."""
  D, P, T = Part(name), 'paint', 'trim'
  z0, z1 = (DF0, DF1) if front else (DR0, DR1)
  xo, xi = s * BW, s * (BW - 0.04)
  # the skin below the belt (the front door's lower front edge behind the arch's flare)
  if front:
    D.box(xi, xo, DOOR_Y0, NOTCH_Y, z0, DFN, P)
    D.box(xi, xo, NOTCH_Y, BELT, z0, z1, P)
  else:
    D.box(xi, xo, DOOR_Y0, BELT, z0, z1, P)
  D.box(s * (BW - 0.05), s * (BW + 0.012), BELT - 0.015, BELT + 0.02, z0, z1, P)   # the capping
  D.box(s * (BW - 0.05), s * (GW - 0.04), BELT, BELT + 0.02, z0, z1, P)            # the ledge
  # the window's frame: below the glass, the back post, the top rail, the front post (the front doors' along the A pillar)
  zf = zA if front else (lambda y: z1)
  def slab(ya, yb, za, zb_of, mat, xa=s * (GW - 0.04), xb=s * GW):
    D.hexa([(xa, ya, za), (xb, ya, za), (xb, ya, zb_of(ya)), (xa, ya, zb_of(ya)), (xa, yb, za), (xb, yb, za), (xb, yb, zb_of(yb)), (xa, yb, zb_of(yb))], mat)
  slab(BELT, WIN0, z0, zf, P)
  D.box(s * (GW - 0.04), s * GW, WIN0, WIN1, z0, z0 + 0.04, P)
  slab(WIN1 - 0.03, WIN1, z0 + 0.04, zf, P)
  D.hexa([(s * (GW - 0.04), WIN0, zf(WIN0) - 0.04), (s * GW, WIN0, zf(WIN0) - 0.04), (s * GW, WIN0, zf(WIN0)), (s * (GW - 0.04), WIN0, zf(WIN0)),
          (s * (GW - 0.04), WIN1, zf(WIN1) - 0.04), (s * GW, WIN1, zf(WIN1) - 0.04), (s * GW, WIN1, zf(WIN1)), (s * (GW - 0.04), WIN1, zf(WIN1))], P)
  # inside: the door card and the pull handle; outside: the handle and the two hinges
  zc1 = DFN if front else z1
  D.box(s * (BW - 0.065), xi, FLOOR + 0.03, BELT - 0.02, z0 + 0.02, zc1 - 0.02, 'seat')
  D.box(s * (BW - 0.09), s * (BW - 0.065), 1.10, 1.14, zc1 - 0.30, zc1 - 0.12, T)
  D.box(xo, s * (BW + 0.025), 1.15, 1.19, z0 + 0.06, z0 + 0.17, T)
  for y in (0.85, 1.18):
    D.box(xo, s * (BW + 0.02), y, y + 0.08, z1 - 0.045, z1 - 0.005, T)
  if front:   # the mirror, on its arm by the A pillar
    D.box(xo, s * (BW + 0.12), 1.30, 1.33, SCREEN0 - 0.16, SCREEN0 - 0.12, T)
    D.box(s * (BW + 0.08), s * (BW + 0.22), 1.30, 1.50, SCREEN0 - 0.17, SCREEN0 - 0.12, T)
  pivot = (s * HX, 1.0, z1 + 0.005)
  door = D.build(pivot)
  # the glass: the front ones wound down (their origin on the bottom edge), the rear ones' front pane sliding back
  W = Part(name.replace('door', 'window'))
  g0, g1 = s * (GW - 0.025), s * (GW - 0.015)
  if front:
    za, zb = z0 + 0.04, lambda y: zA(y) - 0.04
    W.hexa([(g0, WIN0, za), (g1, WIN0, za), (g1, WIN0, zb(WIN0)), (g0, WIN0, zb(WIN0)),
            (g0, WIN1 - 0.03, za), (g1, WIN1 - 0.03, za), (g1, WIN1 - 0.03, zb(WIN1 - 0.03)), (g0, WIN1 - 0.03, zb(WIN1 - 0.03))], 'glass')
    win = W.build((s * (GW - 0.02), WIN0, (za + zb(WIN0)) / 2), parent=door)
  else:
    mid = (z0 + z1) / 2
    # the sliding front pane, a little inboard of the fixed one
    gi0, gi1 = s * (GW - 0.037), s * (GW - 0.027)
    W.box(gi0, gi1, WIN0, WIN1 - 0.03, mid - 0.01, z1 - 0.04, 'glass')
    win = W.build((s * (GW - 0.032), (WIN0 + WIN1) / 2, (mid + z1) / 2), parent=door)
    # the fixed back pane goes in the door's own mesh
    extra = Part('x'); extra.box(g0, g1, WIN0, WIN1 - 0.03, z0 + 0.04, mid + 0.01, 'glass')
    add_to(door, extra, pivot)
  hin = (s * (BW - 0.10), 1.12, zc1 - 0.21)
  hout = (s * (BW + 0.045), 1.17, z0 + 0.115)
  return door, win, hin, hout


def add_to(ob, part, pivot):
  """Adds a Part's faces to an object's mesh (its origin at pivot), its materials appended as needed."""
  me = ob.data
  px, py, pz = pivot
  bm = bmesh.new(); bm.from_mesh(me)
  vs = [bm.verts.new(G(x - px, y - py, z - pz)) for x, y, z in part.v]
  bm.verts.ensure_lookup_table()
  names = [m.name for m in me.materials]
  for f, k in zip(part.f, part.mat):
    mname = part.mats[k]
    if mname not in names: me.materials.append(material(mname)); names.append(mname)
    face = bm.faces.new([vs[i] for i in f]); face.material_index = names.index(mname)
  bm.to_mesh(me); bm.free()


def build_tailgate():
  """The rear door: hinged on the right (-x), with its window, the spare wheel on its carrier (the spare: the left wheels' mesh)."""
  D, P, T = Part('tailgate'), 'paint', 'trim'
  zo, zi = REAR - 0.004, REAR + 0.04
  D.box(TX0, TX1, FLOOR - 0.10, WIN0, zo, zi, P)
  D.box(TX0, TX0 + 0.05, WIN0, WIN1, zo, zi, P); D.box(TX1 - 0.05, TX1, WIN0, WIN1, zo, zi, P)
  D.box(TX0, TX1, WIN1 - 0.03, WIN1, zo, zi, P)
  D.box(TX0 + 0.05, TX1 - 0.05, WIN0 + 0.0, WIN1 - 0.03, REAR + 0.010, REAR + 0.020, 'glass')
  D.box(TX0 + 0.03, TX1 - 0.03, FLOOR - 0.05, WIN0 - 0.03, zi, zi + 0.012, 'seat')   # its inner card
  D.box(TX1 - 0.10, TX1 - 0.03, 1.05, 1.09, zo - 0.02, zo, T)                       # the handle (by the free edge)
  for y in (0.75, 1.20, 1.60):
    D.box(TX0 - 0.02, TX0 + 0.03, y, y + 0.08, zo - 0.025, zo, T)                   # the hinges
  sx = (TX0 + TX1) / 2
  SZ, SY = REAR - 0.012 - 0.06 - TW / 2, 0.98
  D.box(sx - 0.12, sx + 0.12, SY - 0.06, SY + 0.06, REAR - 0.07, zo, T)              # the spare's carrier
  pivot = (TX0 - 0.01, 1.0, zo - 0.01)
  tg = D.build(pivot)
  return tg, (sx, SY, SZ), (TX1 - 0.065, 1.07, zo - 0.04), pivot


def build_bonnet():
  B, P = Part('bonnet'), 'paint'
  z0, z1 = SCREEN0 + 0.01, GRILLE - 0.02
  B.hexa([(-0.535, BONNET0 - 0.035, z0), (0.535, BONNET0 - 0.035, z0), (0.535, BONNET1 - 0.035, z1), (-0.535, BONNET1 - 0.035, z1),
          (-0.535, BONNET0, z0), (0.535, BONNET0, z0), (0.535, BONNET1, z1), (-0.535, BONNET1, z1)], P)
  B.box(-0.50, 0.50, BONNET0 - 0.05, BONNET0 - 0.035, z0 + 0.05, z1 - 0.05, 'trim')   # (its underside's stiffener)
  return B.build((0, BONNET0, z0))


def build_glovebox():
  L = Part('glovebox_lid')
  L.box(-0.64, -0.26, 0.99, 1.15, 0.700, 0.718, 'cabin')
  L.box(-0.48, -0.42, 1.12, 1.135, 0.696, 0.700, 'chrome')   # its catch
  return L.build((-0.45, 0.99, 0.709))


def build_wipers():
  out = []   # (parked, each blade lies along -x from its pivot, at the foot of the screen)
  for name, x in (('wiper_l', 0.44), ('wiper_r', -0.12)):
    W = Part(name)
    y = WIN0 + 0.012
    z = zS(y) + 0.03
    W.box(x - 0.40, x, y, y + 0.016, z - 0.006, z + 0.006, 'trim')          # the blade
    W.box(x - 0.03, x + 0.015, y - 0.01, y + 0.02, z - 0.012, z + 0.01, 'trim')   # its spindle
    out.append(W.build((x, y, z)))
  return out


def build_needles():
  out = []
  # (at rest: the speedometer's at its 0, down to the driver's left; the fuel gauge's at empty, to the left. In the model's
  # frame the driver's left is +x, so the game's turn (+ round z) is clockwise to the driver)
  for name, x, a in (('needle_speed', DIALS[0], math.radians(-45)), ('needle_fuel', DIALS[1], 0.0)):
    N = Part(name)
    c, d = Vector((x, 1.32, 0.712)), Vector((math.cos(a), math.sin(a), 0))
    N.bar(c - d * 0.006, c + d * 0.038, 0.004, 0.002, 'amber')
    out.append(N.build(tuple(c)))
  return out


def build_lights():
  """Every lamp in one mesh, each with its function (FN) per vertex and its lens colour as the material."""
  L = Part('lights')
  F = FN
  for s in (-1, 1):
    x = s * 0.68
    L.cyl(0.085, GRILLE + 0.03, GRILLE + 0.04, 14, 'lamp', at=(x, 0.98, 0), axis='z', fn=F['head'])
    # below the headlamp: the indicator (outer half, amber) and the side light (inner half)
    L.box(x + s * 0.002, x + s * 0.06, 0.78, 0.84, GRILLE, GRILLE + 0.02, 'amber', fn=F['ind_l' if s > 0 else 'ind_r'])
    L.box(x - s * 0.06, x - s * 0.002, 0.78, 0.84, GRILLE, GRILLE + 0.02, 'lamp', fn=F['position'])
    # the side repeater on the wing
    L.box(s * (BW + 0.01), s * (BW + 0.018), 1.06, 1.09, 1.10, 1.17, 'amber', fn=F['ind_l' if s > 0 else 'ind_r'])
    # the fog lamp on the bumper
    L.cyl(0.045, FRONT, FRONT + 0.02, 12, 'lamp', at=(s * 0.56, 0.46, 0), axis='z', fn=F['fog_front'])
    # the rear cluster: tail and brake (red), indicator (amber); below them, the reversing lamp (left) or the rear fog (right)
    x0, x1 = s * 0.715, s * 0.805
    L.box(x0, x1, 0.72, 0.84, REAR - 0.02, REAR, 'red', fn=F['tail'])
    L.box(x0, x1, 0.84, 0.92, REAR - 0.02, REAR, 'amber', fn=F['ind_l' if s > 0 else 'ind_r'])
    L.box(x0, x1, 0.64, 0.71, REAR - 0.02, REAR, 'lamp' if s > 0 else 'red', fn=F['reverse' if s > 0 else 'fog_rear'])
  L.box(-0.05, 0.05, 0.555, 0.565, REAR - 0.095, REAR - 0.08, 'lamp', fn=F['plate'])
  L.box(-0.10, 0.10, ROOF0 - 0.027, ROOF0 - 0.012, -0.32, -0.20, 'lamp', fn=F['dome'])
  for x, k, m in ((0.385, 'tell_ind', 'tell'), (0.40, 'tell_high', 'tell'), (0.415, 'tell_warn', 'tell')):
    L.box(x - 0.006, x + 0.006, 1.352, 1.364, 0.714, 0.7195, m, fn=F[k])
  return L.build(attr=True)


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
  me = bpy.data.meshes.new('steering_wheel_m')
  me.from_pydata([G(*p) for p in S.v], [], S.f)
  me.materials.append(material('trim'))
  for poly, sm in zip(me.polygons, S.smooth): poly.use_smooth = sm
  ob = bpy.data.objects.new('steering_wheel', me); bpy.context.scene.collection.objects.link(ob)
  # its tilt: the wheel's axis (local z in the game's frame) leaning back towards the driver; then at the hub
  ob.rotation_mode = 'XYZ'
  ob.rotation_euler = (STEER_TILT, 0, 0)   # (in Blender local -Y is the game's z: turning round X by the tilt takes it to (0, -sin, cos))
  ob.location = Vector(G(*steering_hub()))
  bpy.context.view_layer.update()
  return ob


def empty(name, p, parent, local=None):
  """An empty at the model's point p (under a parent with no turn); or, local, at a point of the parent's own frame (the game's
  axes: the steering wheel's grips, on its tilted rim)."""
  e = bpy.data.objects.new(name, None)
  e.empty_display_size = 0.08
  bpy.context.scene.collection.objects.link(e)
  if local is not None:
    e.parent = parent; e.matrix_parent_inverse = Matrix.Identity(4); e.location = Vector(G(*local))
  else:
    place(e, p, parent)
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
  parts = [body, steer, *wheels]
  handles = {}
  for name, s, front in (('door_fl', 1, True), ('door_fr', -1, True), ('door_rl', 1, False), ('door_rr', -1, False)):
    door, win, hin, hout = build_door(name, s, front)
    parts.append(door)
    k = name[-2:]
    handles[k] = (door, hin, hout)
  tg, spare_at, tg_handle, tg_pivot = build_tailgate()
  parts.append(tg)
  spare = bpy.data.objects.new('spare_wheel', left.data); bpy.context.scene.collection.objects.link(spare)
  spare.rotation_mode = 'XYZ'; spare.rotation_euler = (0, 0, math.pi / 2)   # (its outer face backwards: the left wheel's +x to -z)
  place(spare, spare_at, tg)
  parts += [build_bonnet(), build_glovebox(), *build_wipers(), *build_needles(), build_lights()]
  for o in parts: o.parent = root   # (the root sits at the origin: nothing moves)
  for n, p in SEATS.items(): empty(n, p, root)
  empty('eye_driver', (0.43, 1.74, 0.02), root)
  for k, (door, hin, hout) in handles.items():
    empty('handle_in_' + k, hin, door); empty('handle_out_' + k, hout, door)
  empty('handle_out_tg', tg_handle, tg)
  for name, a in (('grip_l', math.radians(160)), ('grip_r', math.radians(20))):   # (ten to two on the rim, in its own frame)
    empty(name, None, steer, local=(0.19 * math.cos(a), 0.19 * math.sin(a), 0))
  empty('gear_knob', (0.0, 1.24, 0.315), root)
  empty('glovebox', (-0.45, 1.06, 0.74), root)
  empty('boot', (0.0, FLOOR + 0.25, -1.75), root)
  objs = [root] + list(root.children_recursive)
  tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == 'MESH'}
  print('TRIS', tris, 'total', sum(tris.values()))
  print('MATS', {o.name: [m.name for m in o.data.materials] for o in objs if o.type == 'MESH'})
  # size check (the body's bounds in the game's frame)
  vs = [Vector(v.co) for v in body.data.vertices]
  xs, ys, zs = [v.x for v in vs], [v.z for v in vs], [-v.y for v in vs]
  print('SIZE length %.3f width %.3f top %.3f over the ground' % (max(zs) - min(zs), max(xs) - min(xs), max(ys)))
  os.makedirs(os.path.dirname(OUT), exist_ok=True)
  bpy.ops.object.select_all(action='DESELECT')
  for o in objs: o.select_set(True)
  bpy.context.view_layer.objects.active = root
  bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
                            export_texcoords=False, export_normals=True, export_tangents=False, export_materials='EXPORT',
                            export_cameras=False, export_lights=False, export_extras=False, export_animations=False,
                            export_attributes=True)
  print('GLB', OUT, os.path.getsize(OUT), 'bytes')
  if RENDERS: render(RENDERS, root)


# How the T1 previews open things (Blender's own turn of each object, round the model's axes: the game does the same, MOVES)
def open_all(root, k=1.0):
  by = {o.name: o for o in root.children_recursive}
  base = open_all.base = getattr(open_all, 'base', None) or {n: by[n].location.copy() for n in ('window_rl', 'window_rr')}
  def turn(name, axis, deg):
    o = by[name]; o.rotation_mode = 'XYZ'
    a = Vector(G(*axis)).normalized()
    o.rotation_euler = (Matrix.Rotation(math.radians(deg * k), 4, a)).to_euler()
  turn('door_fl', (0, 1, 0), -65); turn('door_fr', (0, 1, 0), 65); turn('door_rl', (0, 1, 0), -70); turn('door_rr', (0, 1, 0), 70)
  turn('tailgate', (0, 1, 0), 100); turn('bonnet', (1, 0, 0), -55); turn('glovebox_lid', (1, 0, 0), -70)
  for n in ('window_fl', 'window_fr'): by[n].scale = (1, 1, max(0.03, 1 - k))   # (Blender's Z: the game's y)
  for n, s in (('window_rl', 1), ('window_rr', -1)):
    by[n].location = base[n] + Vector(G(0, 0, -0.36 * k))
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
  # the ground: a big grey-green plane (not exported)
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

  if not OPEN:
    shot('f01-offroad-front', (5.2, 1.6, 5.4), (0, 0.95, 0.1))
    shot('f01-offroad-side', (-8.5, 1.3, -0.15), (0, 1.0, -0.15), lens=45)
    shot('f01-offroad-rear', (-4.6, 2.4, -6.0), (0, 1.0, -0.6))
    shot('f01-offroad-cabin', (0.43, 1.74, 0.02), (0.30, 1.30, 2.5), lens=18)
    return
  open_all(root, 1.0)
  shot('car-t1-blender-front-open', (4.8, 2.3, 5.6), (0, 0.95, 0.2))
  shot('car-t1-blender-rear-open', (-3.8, 2.2, -6.2), (0, 1.0, -1.2))
  open_all(root, 0.0)
  by = {o.name: o for o in root.children_recursive}
  for n in ('window_fl', 'window_fr'): by[n].scale = (1, 1, 0.03)
  for n in ('window_rl', 'window_rr'): by[n].location = open_all.base[n] + Vector(G(0, 0, -0.36))
  shot('car-t1-blender-side-windows', (7.8, 1.5, -0.3), (0, 1.1, -0.3), lens=45)
  turn = by['glovebox_lid']; turn.rotation_mode = 'XYZ'; turn.rotation_euler = Matrix.Rotation(math.radians(-70), 4, Vector(G(1, 0, 0))).to_euler()
  shot('car-t1-blender-cabin', (0.43, 1.74, 0.02), (-0.10, 1.15, 1.6), lens=16)
  # the rear bench, from inside, over the front seats' backs (under the roof)
  shot('car-t1-blender-rear-seats', (0.0, 1.89, -0.30), (0.0, 0.90, -0.95), lens=13)


# (only when Blender runs this file itself: hatch.py imports it for its helpers)
if __name__ == '__main__':
  main()
