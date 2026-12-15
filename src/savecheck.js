// A save as it must be before a game starts with it (game.js start). A save from an old version lacks keys, and every system has
// its default for a missing one; but one of the wrong type (a broken file, a hand-edited one, a game that went wrong) stopped the
// whole save from opening, or was saved again as NaN. Here such a key counts as missing, and the lists lose the entries that are
// nothing. Only what is listed is looked at: keys of a newer version go through as they are, and nothing sound is touched
const LISTS = ['explored', 'taught', 'forgot', 'animals', 'found', 'collected', 'achievements'];
const MAPS = ['flags', 'farm', 'friends', 'steps', 'wounds'];
const NUMBERS = ['clock', 'money', 'dayBase', 'timeShift', 'hunger', 'exhaust', 'xp', 'collectPaid'];
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isText = v => typeof v === 'string';

// The same save if it is sound; if not, a copy without what is wrong (the one given is never changed)
export function checkSave(save) {
  const out = { ...save };
  let bad = false;
  const drop = k => { delete out[k]; bad = true; };
  const keep = (o, k, ok) => { const l = o[k].filter(ok); if (l.length !== o[k].length) { o[k] = l; bad = true; } };
  for (const k of LISTS) if (out[k] !== undefined && !Array.isArray(out[k])) drop(k);
  for (const k of MAPS) if (out[k] !== undefined && out[k] !== null && !isMap(out[k])) drop(k);
  for (const k of NUMBERS) if (out[k] !== undefined && !Number.isFinite(out[k])) drop(k);
  if (out.worldSpawn && !(Array.isArray(out.worldSpawn) && Number.isFinite(out.worldSpawn[0]) && Number.isFinite(out.worldSpawn[1]))) drop('worldSpawn');
  if (out.steps && !Number.isFinite(out.steps.i)) drop('steps');   // (the first steps: which one you are at)
  if (out.wounds && out.wounds.at !== undefined && !Number.isFinite(out.wounds.at)) { out.wounds = { ...out.wounds }; delete out.wounds.at; bad = true; }
  const p = out.player;   // (out of where it was: where a new one starts)
  if (isMap(p) && ((p.x !== undefined && !Number.isFinite(p.x)) || (p.y !== undefined && !Number.isFinite(p.y)))) { out.player = { ...p }; delete out.player.x; delete out.player.y; bad = true; }
  if (out.animals) keep(out, 'animals', isMap);
  for (const k of ['explored', 'found']) if (out[k]) keep(out, k, isText);
  if (out.farm && out.farm.mail !== undefined) {
    const farm = { ...out.farm };
    if (Array.isArray(farm.mail)) keep(farm, 'mail', isMap); else { delete farm.mail; bad = true; }
    if (farm.mail !== out.farm.mail) out.farm = farm;
  }
  return bad ? out : save;
}
