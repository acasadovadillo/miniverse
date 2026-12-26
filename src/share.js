// The saved games of the earlier versions, kept unencrypted in this browser: their data, to encrypt them.
import { Saves } from './save.js';
import { WorldStore } from './worldstore.js';

const FORMAT = 'pueblo-brotes';

// An account's saved game as data for a file: { format, version, exportedAt, save, deltas } (save
// is null if there is no saved game yet)
export async function gameData(accountId) {
  const save = (await Saves.load(accountId)) || null;
  const deltas = save ? [...(await WorldStore.load(accountId))] : [];
  return { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), save, deltas };
}
