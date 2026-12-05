// The expansion's prices (ROADMAP rule 5: "prices in integer cents, never decimals in money"), in ONE place. Only data.
// The game's money today is whole coins (game.money, every shop price in economy.js, bizrules.js, lawrules.js…: integers,
// with no cents anywhere), and saves and shops count in coins. So the new prices are written here in integer cents and
// turned into coins at the edge (coins(): where a shop or a sale reads them), never stored as fractions: the day the money
// moves to cents (docs/auditoria-ampliacion.md, «Moneda con céntimos»), these numbers stay and only coins() goes.
//   buy: what a shop asks; sell: what Rosa (who buys everything) gives back
export const PRICES = {
  fuel_can: { buy: 6000, sell: 1500, refill: 4500 },   // a 10-litre can of diesel (vehicles.js: refuelling), at the smithy, Bruno's; refill: an empty one filled there
  fuel_can_empty: { sell: 1000 },        // the can once poured (vehicles.js), for Rosa
};
// Cents → whole coins (rounded: a price never shows a fraction)
export const coins = cents => Math.max(0, Math.round((+cents || 0) / 100));
export const buyCoins = id => coins(PRICES[id]?.buy);
export const sellCoins = id => coins(PRICES[id]?.sell);
export const refillCoins = id => coins(PRICES[id]?.refill);
