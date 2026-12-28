// The fuel's prices, in ONE place, in cents. Only data (what everything else costs: realprices.js).
// A litre of each fuel at a pump (fuelpump.js; drive.js SPEC fuel: the 4x4 burns diesel, the supermini petrol): the average in Spain in
// December 2026
export const FUEL_LITRE = { diesel: 160, petrol: 143 };
// What cl centilitres of a fuel cost, in cents (whole: rounded once, on the total)
export const fuelCents = (fuel, cl) => Math.round(Math.max(0, +cl || 0) * (FUEL_LITRE[fuel] ?? FUEL_LITRE.diesel) / 100);
// An empty can filled at the smithy, Bruno's: ten litres, a little dearer than at a pump (the pump is the station, the can the stopgap)
export const REFILL = { fuel_can: 1750 };
