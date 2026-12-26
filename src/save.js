// Each account's saved game: the player's state (the world is a single one; seed says which one it was saved in).
// Format: { accountId, version: 2, seed, savedAt, player: { name, look, x, y, inside, view },
//           explored, inventory: { slots, selected }, hp, hunger, clock, house: { big, built } }
// (built: your house is already raised in the world with pieces; the games of before brought house.placed and
// house.chests with the room's furniture apart, which are migrated on loading)
// The world's changes (felled, tilled) go apart, by chunks: see worldstore.js
import { db } from './db.js';

export const Saves = {
  load: accountId => (accountId ? db.get('saves', accountId) : Promise.resolve(null)),
  async write(accountId, data) {
    if (!accountId || !data) return false;
    try {
      await db.put('saves', { ...data, accountId, version: 2, savedAt: Date.now() });
      return true;
    } catch {
      return false;
    }
  },
};
