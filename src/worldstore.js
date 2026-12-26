// The player's changes in the world, saved by chunk in IndexedDB (key "account|cx,cy").
// Only what changes is saved; the rest of the world always comes from the seed.
import { db } from './db.js';

export const WorldStore = {
  async load(accountId) {
    const map = new Map();
    if (!accountId) return map;
    for (const [key, delta] of await db.entries('chunks', `${accountId}|`)) map.set(key.slice(key.indexOf('|') + 1), delta);
    return map;
  },
  async write(accountId, deltas, keys) {
    if (!accountId) return;
    for (const k of keys) {
      const d = deltas.get(k);
      if (d) await db.put('chunks', d, `${accountId}|${k}`);
    }
  },
  clear: accountId => (accountId ? db.delPrefix('chunks', `${accountId}|`) : Promise.resolve()),
};
