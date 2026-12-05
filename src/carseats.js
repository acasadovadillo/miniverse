// The seats of a motor vehicle from inside (docs/planes/PLAN-coche-interior.md T2, as in Project Zomboid): what this batch adds
// to the seated keys (carkeys.js) and to the vehicle's menu (ui/vehiclewheel.js). The rules are vehicles.js's (switchSeat,
// nextSeat, getOut; the children's, family.js callKids):
//   - Shift's tap: the seat next to this one (over the console in front, along the bench behind). Front to back only from the menu.
//   - «Seats»: the seats as a ring laid out as the vehicle seen from above (its front up), each with who sits there; a free one
//     picked, this player moves over to it. «Back», at the top, to the menu again.
//   - «Get out, engine running» (the driver): out, and its engine left running once it stops (r.en).
//   - «Call the children» (this player's own, awake and near): they walk to it and sit in the free rear seats.
// mountCarSeats(game) registers them once (main.js; a test page may too) and returns a function that takes them away again.
import { register } from './carkeys.js';
import { registerVehicleMenu } from './ui/vehiclewheel.js';
import { specOf } from './drive.js';
import { t } from './i18n.js';

// The ring's places, clockwise from the top, for each seat: its front left (the driver) at the upper left, the rear middle at
// the bottom (n: the vehicle's seats). The top is «Back»
const RING = n => (n > 4 ? [1, 3, 4, 2, 0] : n > 2 ? [1, 3, 2, 0] : [1, 0]).filter(s => s < n);

export function mountCarSeats(game) {
  const offs = [];
  offs.push(register(['ShiftLeft', 'ShiftRight'], { alone: true, tap: () => game.vehicles?.nextSeat() }));
  // The seats' page of the menu: Back, then one entry per seat
  const seatsPage = ctx => {
    const V = ctx.vehicles, occ = V.occupants(ctx.id), n = specOf(ctx.rec?.k).seats.length;
    const entries = [{ id: 'seats.back', label: 'vehicle.back', run: () => game.carMenu?.show() }];
    for (const s of RING(n)) {
      entries.push({
        id: 'seat.' + s,
        label: () => { const who = occ[s], seat = t('vehicle.seat.' + s); return !who ? t('vehicle.seat_free', { seat }) : V.seat?.seat === s ? t('vehicle.seat_you', { seat }) : t('vehicle.seat_who', { seat, name: V.whoName(who) }); },
        run: () => { if (V.seat?.seat !== s) V.switchSeat(s); },
      });
    }
    return { title: 'vehicle.seats', entries };
  };
  offs.push(registerVehicleMenu({ id: 'seats', label: 'vehicle.seats', show: ctx => specOf(ctx.rec?.k).seats.length > 1, run: ctx => game.carMenu?.show(seatsPage(ctx)) }));
  offs.push(registerVehicleMenu({ id: 'out_engine', label: 'vehicle.out_engine', show: ctx => ctx.driver && !!ctx.vehicles.atWheel() && ctx.vehicles.drive?.ok && ctx.vehicles.drive.fuel > 0, run: ctx => ctx.vehicles.getOut(false, { engine: true }) }));
  offs.push(registerVehicleMenu({ id: 'call_kids', label: 'vehicle.call_kids', show: ctx => !!game.family?.callable(ctx.id).length, run: ctx => game.family?.callKids(ctx.id) }));
  return () => { for (const off of offs.splice(0)) off(); };
}
