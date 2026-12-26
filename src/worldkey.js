// The shared world's key. The live game's messages are encrypted with it, so the server
// (and whoever found its address) only sees meaningless data. The admin, who is the world's owner, creates it and
// gives it to each account without anyone else being able to read it:
// - each account has an ECDH key pair (P-256) in <user>-claves.json, in the private repository: the
//   public one as it is and the private one encrypted with its password;
// - the admin encrypts the world key with the secret they share with that account (their private one and the public one
//   of the other: only the two of them can derive it) and leaves it in that account's file;
// - their own they keep encrypted with their own password. If their file got damaged, another is not made (the world
//   would be lost): it is put back with their recovery code, which the admin keeps in their password manager.
import { DATA_REPO, getFile, putFile } from './github.js';
import { toB64, fromB64, encryptText, decryptText } from './vault.js';
import { t } from './i18n.js';

export const keysFile = id => `${id}-claves.json`;
export const WORLD_FILE = 'mundo.enc';   // (the shared world, encrypted with the world key: see accounts.js)
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const read = f => JSON.parse(new TextDecoder().decode(f.bytes));
const bytesOf = obj => new TextEncoder().encode(JSON.stringify(obj, null, 2) + '\n');
const newWid = () => toB64(crypto.getRandomValues(new Uint8Array(6)));

// The AES-GCM key shared by one's private key and the other's public key
async function shared(priv, pubJwk) {
  const pub = await crypto.subtle.importKey('jwk', pubJwk, ECDH, false, []);
  return crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const aesKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
const openPriv = async (key, box) => crypto.subtle.importKey('jwk', JSON.parse(await decryptText(key, box)), ECDH, false, ['deriveKey']);
async function newPair(me) {
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveKey']);
  return { priv: pair.privateKey, info: { pub: await crypto.subtle.exportKey('jwk', pair.publicKey), priv: await encryptText(me.key, JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey))), updated: Date.now() } };
}
// Does this key (32 bytes) open the saved world? (12 random bytes and the ciphertext, as accounts.js saves it)
async function opensWorld(raw, bytes) {
  try { await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, await aesKey(raw), bytes.subarray(12)); return true; } catch { return false; }
}
// The world key already existed and cannot be opened: another is not made (it would leave unreadable the saved world, the
// server's copy and all those in backups/). keyLost: the menu says so and Settings offers to recover it with the recovery
// code (if they did not keep the code, the server has the key: python3 multijugador.py --codigo-llave copies it to the
// clipboard)
const lost = why => Object.assign(new Error(`${t(why)} ${t('save.key.lost')}`), { keyLost: true });

// ---------- The recovery code ----------
// The world key (32 bytes) and 2 check bytes (from the key's SHA-256, to notice a typo), in Crockford
// base 32 (without I, L, O or U, which get confused): «MV1-» and 11 groups of 5. The admin keeps it in their password
// manager; the game never stores it nor writes it in any log: it is only shown in its window (see savesafety.js)
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const check = async raw => new Uint8Array(await crypto.subtle.digest('SHA-256', raw)).subarray(0, 2);
export async function recoveryCode(raw) {
  const bytes = new Uint8Array(34);
  bytes.set(raw); bytes.set(await check(raw), 32);
  let v = 0, bits = 0, out = '';
  for (const b of bytes) { v = (v << 8) | b; bits += 8; while (bits >= 5) { out += B32[(v >>> (bits - 5)) & 31]; bits -= 5; } v &= (1 << bits) - 1; }
  if (bits) out += B32[(v << (5 - bits)) & 31];
  return 'MV1-' + out.match(/.{1,5}/g).join('-');
}
// The code, typed or pasted (with or without hyphens, in lower case…) → the key (32 bytes), or null if it is not valid
export async function parseRecoveryCode(text) {
  let s = String(text || '').toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0').replace(/[^0-9A-Z]/g, '');
  if (s.length === 58 && s.startsWith('MV1')) s = s.slice(3);
  if (s.length !== 55) return null;
  const out = [];
  let v = 0, bits = 0;
  for (const ch of s) {
    const i = B32.indexOf(ch);
    if (i < 0) return null;
    v = (v << 5) | i; bits += 5;
    if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; v &= (1 << bits) - 1; }
  }
  const bytes = new Uint8Array(out.slice(0, 34)), raw = bytes.slice(0, 32), sum = await check(raw);
  return sum[0] === bytes[32] && sum[1] === bytes[33] ? raw : null;
}

let mine = null;   // the keys of the signed-in account: { id, priv, raw and wid (the world's and its number, only the admin) }

export const WorldKey = {
  // Prepares the account's keys (the first time it creates them) and opens the world key, if it has already been given
  // (the admin creates it if there is none). me: { id, name, admin, key, token }. Returns the key (AES-GCM) or null.
  // The world's is NEVER created again if it already existed (in its file, or because there is a world saved with it):
  // if it cannot be opened, it fails with a clear error (keyLost) and is recovered with the code (recover)
  async open(me) {
    mine = null;
    const f = await getFile(me.token, DATA_REPO, keysFile(me.id));
    let info, sha = f?.sha ?? null, priv = null;
    try { info = f ? read(f) : null; } catch { if (me.admin) throw lost('save.key.lost.file'); info = null; }   // (the others: new ones are made and the admin gives it to them again)
    if (info?.priv) { try { priv = await openPriv(me.key, info.priv); } catch { priv = null; } }   // (from another password or damaged: new ones are made)
    let raw = null;
    if (me.admin) {
      if (info?.world?.self) {
        try { raw = fromB64(await decryptText(me.key, info.world.self)); } catch { raw = null; }
        if (raw?.length !== 32) throw lost('save.key.lost.key');
      } else if (info?.world || await getFile(me.token, DATA_REPO, WORLD_FILE)) throw lost('save.key.lost.none');
    }
    let dirty = false, made = false;
    if (!priv) {
      // (the admin who already had the world key keeps it; with another number, it is given again to everyone with the new keys)
      const pair = await newPair(me);
      priv = pair.priv;
      info = { ...pair.info, ...(raw && { world: { ...info.world, wid: newWid() } }) };
      dirty = true;
    }
    if (me.admin && !raw) {
      // (the first time: wid, this key's number; if it ever changes, it is given again to everyone)
      raw = crypto.getRandomValues(new Uint8Array(32));
      info.world = { self: await encryptText(me.key, toB64(raw)), wid: newWid() };
      dirty = made = true;
    }
    if (dirty) sha = await putFile(me.token, DATA_REPO, keysFile(me.id), bytesOf(info), made ? `Clave del mundo de ${me.name}` : `Claves de ${me.name}`, sha);
    mine = { id: me.id, priv };
    if (me.admin) {
      Object.assign(mine, { raw, wid: info.world.wid });
      return aesKey(raw);
    }
    if (!info.world?.from || info.world.keys !== info.updated) return null;   // they have not been given it yet (or it is from other keys)
    try {
      const from = await getFile(me.token, DATA_REPO, keysFile(info.world.from));
      return aesKey(fromB64(await decryptText(await shared(priv, read(from).pub), info.world.box)));
    } catch { return null; }
  },

  // Admin only: puts the world key back with its recovery code (when open fails with keyLost). First
  // it checks that it opens the saved world. If their account keys do not open either, new ones are made (that does not
  // touch the world) and the key is given again to everyone. Returns the key (AES-GCM)
  async recover(me, code) {
    if (!me?.admin) throw new Error(t('save.key.admin_only'));
    const raw = await parseRecoveryCode(code);
    if (!raw) throw new Error(t('save.key.bad_code'));
    const w = await getFile(me.token, DATA_REPO, WORLD_FILE);
    if (w && !(await opensWorld(raw, w.bytes))) throw new Error(t('save.key.wrong_code'));
    const f = await getFile(me.token, DATA_REPO, keysFile(me.id));
    let info = null, priv = null;
    try { info = f ? read(f) : null; } catch { info = null; }
    if (info?.priv) { try { priv = await openPriv(me.key, info.priv); } catch { priv = null; } }
    const keep = !!priv && !!info.world?.wid;   // (the same keys: what the others have stays valid)
    if (!priv) { const pair = await newPair(me); priv = pair.priv; info = pair.info; }
    info.world = { self: await encryptText(me.key, toB64(raw)), wid: keep ? info.world.wid : newWid() };
    await putFile(me.token, DATA_REPO, keysFile(me.id), bytesOf(info), `Llave del mundo recuperada (${me.name})`, f?.sha ?? null);
    mine = { id: me.id, priv, raw, wid: info.world.wid };
    return aesKey(raw);
  },
  // Admin only: the recovery code of the world key (or null if they do not have it open)
  code() { return mine?.raw ? recoveryCode(mine.raw) : Promise.resolve(null); },
  // (its number: to remember whether the admin has already kept this key's code)
  wid() { return mine?.wid || null; },

  // Admin only: gives the world key to an account that already has its keys (if it does not have it already, or it is
  // from earlier keys). Returns true if it has given it now.
  async grant(me, id) {
    if (!mine?.raw || id === me.id) return false;
    const f = await getFile(me.token, DATA_REPO, keysFile(id));
    if (!f) return false;
    const info = read(f);
    if (!info.pub || (info.world?.from === me.id && info.world.keys === info.updated && info.world.wid === mine.wid)) return false;
    info.world = { from: me.id, keys: info.updated, wid: mine.wid, box: await encryptText(await shared(mine.priv, info.pub), toB64(mine.raw)) };
    await putFile(me.token, DATA_REPO, keysFile(id), bytesOf(info), `Clave del mundo para ${id}`, f.sha);
    return true;
  },

  // Admin only: the world key as it is (for the server's world, which needs it to run it)
  raw() { return mine?.raw || null; },

  forget() { mine = null; },
};
