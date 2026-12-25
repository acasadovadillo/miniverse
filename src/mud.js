// How wet the mud on something still is (the player's body, a horse, a vehicle, a neighbour's boots): fresh mud is dark and
// glossy, and as it dries it goes paler and matte, to a light dust that shows on a dark coat or a black car. One rule for all
// of them, by the wall clock (the game's hours are Madrid's, time.js), so it goes on drying while nobody looks and after a
// reload: whoever gets muddy keeps WHEN its mud was last wet (a ms timestamp: Date.now()), never a value to tick down.
//   mudWet(at, now)   0..1: 1 just wetted, 0 once MUD_DRY_MS have passed (eased: it stays wet a while, then dries)
//   MUD_DRY_MS        how long fresh mud takes to dry in the open
//   WET_SOIL          the soil's wetness (puddles.js W, 0..1) over which soft ground splashes wet mud, not dust
//   wetMinute(ms) / minuteMs(min)   the same instant as whole minutes, for the records that keep only whole numbers (vehicles)
export const MUD_DRY_MS = 12 * 60e3;
export const WET_SOIL = 0.3;
export function mudWet(at, now = Date.now()) {
  if (!(at > 0)) return 0;
  const k = 1 - (now - at) / MUD_DRY_MS;
  return k >= 1 ? 1 : k > 0 ? k * (2 - k) : 0;
}
export const wetMinute = ms => Math.floor(ms / 60e3);
export const minuteMs = min => (Number.isInteger(min) && min > 0 ? min * 60e3 : 0);
