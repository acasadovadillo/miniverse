// The wall at the end of the land that is open (boundary.js), as it is drawn: a sheet of red, clear as glass, that stands on the ground along the
// line and rises HIGH m, plainer the nearer one is and gone past SEEN m. One mesh, made again as one goes along it; nothing when far.
import * as THREE from 'three';
import { SEEN } from '../boundary.js';

const HIGH = 16, STEP = 4, MOVED = 1.5, RED = [0.95, 0.1, 0.08], ROWS = [[-1.5, 0.62], [0.6, 0.5], [3, 0.34], [HIGH, 0.03]];   // m; m between its posts; m gone before it is made again; [m over the ground, how plain]

export class BoundaryView {
  constructor(view) { this.view = view; this.mesh = null; this.at = null; }
  update(game) {
    const B = game.boundary, p = game.player, on = !!B?.near && game.scene === game.world && !!p;
    if (!on) { if (this.mesh) this.mesh.visible = false; this.at = null; return; }
    if (this.mesh) this.mesh.visible = true;
    if (this.at && Math.hypot(p.x - this.at[0], p.y - this.at[1]) < MOVED) return;
    this.at = [p.x, p.y];
    const pos = [], col = [], idx = [], gen = game.world.gen;
    B.stretches(p.x, p.y, SEEN, (ax, ay, bx, by, ox, oy, l) => {
      const ux = (bx - ax) / l, uy = (by - ay) / l, m = (p.x - ax) * ux + (p.y - ay) * uy, a = Math.max(0, m - SEEN), b = Math.min(l, m + SEEN), n = Math.max(1, Math.ceil((b - a) / STEP));
      if (b <= a) return;
      for (let i = 0; i <= n; i++) {
        const s = a + (b - a) * i / n, x = ax + ux * s, y = ay + uy * s, h = gen.groundAt(x, y), k = Math.max(0, 1 - Math.hypot(x - p.x, y - p.y) / SEEN), v = Math.sqrt(k), o = pos.length / 3;
        for (const [up, c] of ROWS) { pos.push(x, h + up, y); col.push(...RED, c * v); }
        if (i < n) for (let r = 0; r < ROWS.length - 1; r++) { const q = o + r, w = q + ROWS.length; idx.push(q, w, q + 1, q + 1, w, w + 1); }
      }
    });
    const G = new THREE.BufferGeometry();
    G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); G.setIndex(idx);
    if (!this.mesh) {
      this.mesh = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.view.scene.add(this.mesh);
    } else { this.mesh.geometry.dispose(); this.mesh.geometry = G; }
  }
}
