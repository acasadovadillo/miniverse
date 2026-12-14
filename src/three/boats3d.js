// The other boats' rigging (boats.js, ROADMAP FASE 6 «Más barcos»), on the rowing boat's own hull (actors.js boatModel: its
// bow to +z, the gunwale at ~0.5, the floor at 0.335, 1.15 m to each end): the sailing dinghy's mast, boom, sail, rudder and
// tiller, and the motorboat's outboard on the transom with its tiller and a fuel tank on the floor. Both stow the oars.
// boatRig(root, kind) adds what that kind needs to a boat model once (geometries and materials shared, userData.shared:
// actors.js never disposes them) and shows only it; with no kind, the rowing boat as ever. Cheap to call every frame.
import * as THREE from 'three';
import { mat } from './geo.js';

let PARTS = null;
function parts() {
  if (PARTS) return PARTS;
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (r0, r1, h, n = 8) => new THREE.CylinderGeometry(r0, r1, h, n);
  // (the sail: a triangle in the x = 0 plane, its luff along the mast from 1.5 to 4.1 m, its foot along the boom 1.55 m aft)
  const sail = new THREE.BufferGeometry();
  sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.5, 0, 0, 4.1, 0, 0, 1.5, -1.55], 3));
  sail.computeVertexNormals();
  PARTS = {
    mat: {
      spar: mat({ color: '#b08a58', roughness: 0.7 }), canvas: mat({ color: '#ece6d6', roughness: 0.95, side: THREE.DoubleSide }),
      metal: mat({ color: '#9aa0a4', roughness: 0.45, metalness: 0.6 }), cowl: mat({ color: '#2f4256', roughness: 0.5 }),
      dark: mat({ color: '#25282a', roughness: 0.6 }), tank: mat({ color: '#a8322a', roughness: 0.55 }), wood: mat({ color: '#6a5136', roughness: 0.85 }),
    },
    geo: {
      mast: cyl(0.04, 0.05, 3.9), boom: cyl(0.03, 0.03, 1.6), sail, rudder: box(0.03, 0.62, 0.26), tiller: cyl(0.018, 0.018, 0.62),
      cowl: box(0.26, 0.32, 0.34), cap: box(0.24, 0.06, 0.3), shaft: cyl(0.04, 0.04, 0.72), foot: box(0.07, 0.12, 0.3), prop: box(0.3, 0.05, 0.03),
      bracket: box(0.2, 0.16, 0.06), arm: cyl(0.016, 0.016, 0.45), tank: box(0.24, 0.2, 0.34), tankCap: cyl(0.03, 0.03, 0.04),
    },
  };
  return PARTS;
}
function part(g, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; o.userData.shared = true;
  g.add(o);
  return o;
}
function sailRig() {
  const { geo: G, mat: M } = parts(), g = new THREE.Group();
  part(g, G.mast, M.spar, 0, 0.35 + 1.95, 0.6);
  // (the boom and the sail swing together about the mast, eased out a little to one side)
  const swing = new THREE.Group(); swing.position.set(0, 0, 0.6); swing.rotation.y = 0.32; g.add(swing);
  part(swing, G.boom, M.spar, 0, 1.47, -0.8, Math.PI / 2);
  const sail = part(swing, G.sail, M.canvas, 0, 0, 0);
  part(g, G.rudder, M.wood, 0, 0.12, -1.2);
  part(g, G.tiller, M.spar, 0, 0.5, -0.92, Math.PI / 2 - 0.25);
  Object.assign(g.userData, { swing, sail, side: 1, flap: 0 });   // (trimmed to the wind: sailTrim)
  return g;
}
// The boom and the sail out to the side the wind blows to, by how far off the wind the boat points: close in close-hauled,
// square out running before it; pointing into it (in irons, boats.js SAIL.irons) the sail luffs, shaking on the centreline.
// wx, wy: the way the wind blows TO, unit (wind.js, tile axes: x, and y along the world's z); the boat's bow is its local +z
// turned by rotation.y. Only numbers change
const IRONS = 0.6;
export function sailTrim(root, wx, wy, dt, t) {
  const U = root.userData, R = U.rigKind === 'sail' ? U.rigs?.sail?.userData : null;
  if (!R?.swing) return;
  const yaw = root.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
  const lx = wx * c - wy * s, lz = wx * s + wy * c, off = Math.acos(Math.max(-1, Math.min(1, -lz)));
  if (lx > 0.08) R.side = 1; else if (lx < -0.08) R.side = -1;   // (dead downwind it keeps its side: no jibing back and forth)
  const luff = off < IRONS;
  // (the boom's aft end goes to -x as swing.rotation.y grows: to leeward, the side it is blown to)
  const want = luff ? -R.side * 0.05 + Math.sin(t * 9) * 0.1 : -R.side * Math.min(1.35, 0.15 + (off - IRONS) * 0.5);
  R.swing.rotation.y += (want - R.swing.rotation.y) * Math.min(1, dt * (luff ? 8 : 2.5));
  R.flap += ((luff ? 1 : 0) - R.flap) * Math.min(1, dt * 4);
  R.sail.rotation.y = R.flap * Math.sin(t * 14) * 0.2;
}
function motorRig() {
  const { geo: G, mat: M } = parts(), g = new THREE.Group();
  part(g, G.bracket, M.metal, 0, 0.5, -1.17);
  part(g, G.cowl, M.cowl, 0, 0.74, -1.3);
  part(g, G.cap, M.dark, 0, 0.92, -1.3);
  part(g, G.shaft, M.dark, 0, 0.24, -1.33);
  part(g, G.foot, M.dark, 0, -0.14, -1.34);
  part(g, G.prop, M.metal, 0, -0.14, -1.5);
  part(g, G.arm, M.dark, 0, 0.7, -1.0, Math.PI / 2 - 0.12);
  part(g, G.tank, M.tank, 0.26, 0.44, 0.6);   // (in the bow, clear of both benches)
  part(g, G.tankCap, M.dark, 0.26, 0.56, 0.68);
  return g;
}
const RIGS = { sail: sailRig, motor: motorRig };
export function boatRig(root, kind) {
  const U = root.userData, k = RIGS[kind] ? kind : '';
  if ((U.rigKind || '') === k) return root;
  U.rigKind = k;
  const rigs = (U.rigs ||= {});
  if (k && !rigs[k]) { rigs[k] = RIGS[k](); root.add(rigs[k]); }
  for (const r in rigs) rigs[r].visible = r === k;
  for (const o of U.oars || []) o.visible = !k;   // (stowed: neither kind is rowed)
  return root;
}
