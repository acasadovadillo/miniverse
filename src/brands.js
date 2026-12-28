// Every brand, make and model name the game shows, in ONE file (ROADMAP rule 4: so they can all be changed or taken out
// at once): vehicles now; weapons, boats and cars later, each as one more entry. The published game shows only the
// names below: invented ones, parodies in the way of the open-world games, that never name nor misspell a real brand.
// The real names live in src/brands.local.js, which is NOT in git (.gitignore), so it is never published: on the
// owner's Mac, copy src/brands.local.example.js to src/brands.local.js. It is asked for only when the game is served
// from this computer (localhost, 127.0.0.1 or file:: jugar.command, servidor.py, multijugador.py's own page), so the
// published site never requests it nor logs a 404; never by the world server (?modo=servidor: it shows no names), nor
// with ?brands=0 (opciones.js: the invented names, as everybody else sees them). It replaces the names entry by entry
// and field by field; a missing file is the normal case and says nothing.
// Names are proper nouns: never translated (no i18n keys), never saved nor sent. Saves and the network carry ids (the
// vehicle's kind), and each game puts its own names on them when it shows them: so a game with the real names and one
// with the invented ones play together, and nothing changes in the world if the names change.
// Top-level await: whoever imports this gets the final names (the local file, when there is one, is read first;
// on the published site there is nothing to wait for).
import { opcion, apagada } from './opciones.js';

// id → { make, model }. offroad: the first vehicle (ROADMAP phase 1), a parody of a classic British 4x4; hatch: a modern
// five-door supermini, a parody of a small French hatchback
export const BRANDS = {
  offroad: { make: 'Fieldmark', model: 'Warden 120' },
  hatch: { make: 'Valmonde', model: 'Galet 5' },
  // the sports cars (tools/blender/sports.py): a front-engined two-seater and a mid-engined one, neither the likeness of a real car
  coupe: { make: 'Halberg', model: 'GT Six' },
  supercar: { make: 'Ventarro', model: 'Tormenta' },
  // the cars of the streets (carshapes.js)
  st_small: { make: 'Tresoro', model: 'Pico' },
  st_hatch: { make: 'Valmonde', model: 'Galet 4' },
  st_sedan: { make: 'Nordvik', model: 'Saga' },
  st_suv: { make: 'Nordvik', model: 'Fjell' },
  st_van: { make: 'Cargomar', model: 'Porteo 9' },
  st_taxi: { make: 'Nordvik', model: 'Saga Taxi' },
  st_police: { make: 'Nordvik', model: 'Saga Patrol' },
};

// Is this page served from this very computer? (loc: a Location, or anything with hostname and protocol)
export const servedHere = loc => !!loc && (loc.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]', '::1'].includes(loc.hostname));

// Lays an override ({ id: { make?, model? } }) over a table, field by field; only text counts. Returns the fields changed
export function overlay(table, over) {
  let n = 0;
  for (const [id, e] of Object.entries(over && typeof over === 'object' ? over : {})) {
    if (!e || typeof e !== 'object') continue;
    for (const [k, v] of Object.entries(e)) if (typeof v === 'string' && v.trim()) { (table[id] ||= {})[k] = v.trim(); n++; }
  }
  return n;
}

// How many names the local file replaced (0: the invented ones; F3 and the tests)
export let brandsLocal = 0;
if (servedHere(globalThis.location) && opcion('modo') !== 'servidor' && !apagada('brands')) {
  try { brandsLocal = overlay(BRANDS, (await import('./brands.local.js')).default); }
  // (no file: each browser says it its own way, all about fetching, loading or importing; anything else is a mistake in it)
  catch (e) { if (!/fetch|load|import/i.test(String(e?.message))) console.warn('[brands] src/brands.local.js has an error, the invented names stay:', e?.message); }
}

// The entry of an id (null if there is none) and its name to show: "make model"
export const brandOf = id => BRANDS[id] || null;
export const brandName = id => { const b = BRANDS[id]; return b ? [b.make, b.model].filter(Boolean).join(' ') : ''; };
