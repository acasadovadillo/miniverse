// Your own names for the vehicles, on this computer only (see src/brands.js). To use them, copy this file in the same folder:
//   cp src/brands.local.example.js src/brands.local.js
// src/brands.local.js is in .gitignore: it is never committed nor published, and the game reads it only when it is
// served from this computer (jugar.command, servidor.py, multijugador.py's own page). Each entry replaces the invented
// names of the same id in src/brands.js, field by field: leave out what should stay invented. (On the published site,
// Settings > Account > Car names loads a file of names in that browser.)
// Import nothing here, least of all './brands.js': brands.js waits for this file at its top level, so importing it back
// would make each wait for the other and the game would never finish loading, with no error.
export default {
  offroad: { make: 'Your make', model: 'Your model' },
};
