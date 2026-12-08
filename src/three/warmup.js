// The list of program variants to compile on entering (plan "personajes realistas", batch 0.5). A new variant of a
// people's material (a close-up level, a clearcoat, the cornea, alpha-to-coverage, the skin's own tone curve) would
// compile the first time it is drawn: 70-780 ms on an Iris Plus, maybe as a neighbour walks into view. Each batch that
// adds one registers a maker here, and the engine's gate (engine.js prepare: behind the dark screen on entering, with the
// real scene, camera and lights, and the shadow pass's depth programs) asks for them with the rest, in parallel.
// make() → an Object3D drawn as the variant will be (a mesh or skinned mesh with that material, a geometry with the
// attributes it will carry, its shadow flags), or null while it cannot be made yet (the MakeHuman pack still on its way:
// asked again on the next frame of the same entry). Nothing is ever drawn with it.
const WARM = new Map();
export function warmVariant(key, make) { WARM.set(key, make); }
export const warmKeys = () => [...WARM.keys()];
// The objects of the variants not made yet in this entry (done: the keys already given, a Set the caller keeps)
export function warmObjects(done) {
  const out = [];
  for (const [k, make] of WARM) {
    if (done.has(k)) continue;
    let o = null;
    try { o = make(); } catch (e) { console.warn('Programs: variant ' + k + ' could not be made', e); done.add(k); continue; }
    if (o) { done.add(k); out.push(o); }
  }
  return out;
}
