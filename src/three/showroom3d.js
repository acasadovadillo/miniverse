// The cars on show at the car dealer's of Castello (citygrand.js 'dealer', cityrooms3d.js): the same models as those in the street,
// standing still on their platforms, painted in the colour each is shown in. Only while its hall is drawn, one put in at a time; on Low
// the two by the windows as they are and the two behind by their far shape until one is by them.
import { vehicleNear, detailVehicle, disposeVehicle, paintVehicle, setVehicleMud, poseVehicle } from './vehicle3d.js';
import { specOf } from '../drive.js';
import { COLOURS } from '../carshapes.js';
import { dxOf } from '../world/planet.js';

const UP = 0.13, FAR = 40;   // m: how high a platform is; as far as the far shape needs to be shown (vehicle3d.js FAR_LOD)
export class Showroom {
  constructor(cars, hall) { this.cars = cars; this.hall = hall; this.made = []; this.t = 0; }
  // Each frame: → true if one has been put in
  update(game) {
    const g = this.hall, p = game.player, low = !!game.view3d?.low;
    let put = false;
    if (this.made.length < this.cars.length && game.time > this.t) {
      const C = this.cars[this.made.length], m = vehicleNear(C.kind, 0);
      this.t = game.time + 0.05;
      if (m) {
        { const z = specOf(C.kind).foot[2]; m.position.set(C.s - Math.sin(C.a) * z, UP, -C.q - Math.cos(C.a) * z); } m.rotation.set(0, C.a, 0); paintVehicle(m, COLOURS[C.col]); setVehicleMud(m, 0); poseVehicle(m, 0, 0.35 * Math.sign(-C.a));
        g.add(m); m.updateMatrixWorld(true); this.made.push(m); put = true;
      }
    }
    const c = Math.cos(g.rotation.y), n = Math.sin(g.rotation.y);
    for (const [i, m] of this.made.entries()) {
      const { s, q } = this.cars[i], d = Math.hypot(dxOf(g.position.x + s * c - q * n, p.x), g.position.z - s * n - q * c - p.y), had = m.userData.lod;
      detailVehicle(m, low && i > 1 && d > 5 ? FAR : d); if (m.userData.lod !== had) m.updateMatrixWorld(true);
    }
    return put;
  }
  drop() { for (const m of this.made) { this.hall.remove(m); disposeVehicle(m); } this.made.length = 0; }
}
