// The real brand names, for the owner's Mac only (see src/brands.js). To use them, copy this file in the same folder:
//   cp src/brands.local.example.js src/brands.local.js
// src/brands.local.js is in .gitignore: it is never committed nor published, and the game reads it only when it is
// served from this computer (jugar.command, servidor.py, multijugador.py's own page). Each entry replaces the invented
// names of the same id in src/brands.js, field by field: leave out what should stay invented.
// Trademarks belong to their owners; check the licence before any of these is shown outside this computer.
export default {
  offroad: { make: 'Land Rover', model: 'Defender 110' },
};
