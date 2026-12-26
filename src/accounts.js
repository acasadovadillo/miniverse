// Accounts. The admin (Alberto) creates them with /account create <user>, and they stay in accounts.json, in the
// game's public repository. Each account has its save token, which can only write to the
// private repository of the saved games (Miniverse-data); Alberto's, also to the game's.
//
// In accounts.json, per account: { name, admin?, salt, token } (the token, encrypted with the key from their
// password) or, while they have not set a password, { name, invite: { salt, token, issued } } (encrypted with the
// invitation code the admin gave them). The first time they come in, the player types that code and
// chooses their password; <user>-key.json (their token, encrypted with their password) and their saved game,
// <user>-miniverse-data.enc, are created in the private repository. When Alberto signs in, the token encrypted with the
// password moves to accounts.json and the invitation is deleted.
//
// The saved game goes encrypted on this computer (IndexedDB) and on GitHub, and on signing in the most recent is used.
// It is decrypted only in memory, while the session lasts. If the GitHub one exists but cannot be opened (damaged?), one
// does not sign in nor upload anything over it: it warns and offers this computer's copy or an earlier one from GitHub
// (damaged).
// If uploading to GitHub fails twice in a row, it warns with the reason (onSync: see savesafety.js).
//
// To play together live, each account also has the shared world's key (see worldkey.js) and the
// admin publishes in servidor.json, in the private repository, the address of their server when they open it. The
// shared world goes in mundo.enc, encrypted with that key: the game that runs it saves it (the first one who
// comes in, whoever it is), so one can play in it even if the admin is not there.
import { oursSave } from './worldversion.js';
import { db } from './db.js';
import { gameData } from './share.js';
import { GAME_REPO, DATA_REPO, readAccounts, getFile, putFile, deleteFile, canWrite, fileHistory, tokenExpiry } from './github.js';
import { dataFile, keyFile, toB64, fromB64, newSalt, deriveKey, encryptText, decryptText, seal, unseal, inviteCode, normalizeCode } from './vault.js';
import { WorldKey, keysFile, WORLD_FILE } from './worldkey.js';
import { makeSlots, indexFile } from './slots.js';
import { makeLocal } from './chunksave.js';
import { t } from './i18n.js';

export const ADMIN_ID = 'alberto';
const UPLOAD_EVERY = 3 * 60 * 1000;   // at most, one automatic upload to GitHub every 3 minutes
const CHORES_EVERY = 3 * 60 * 1000;   // the admin brings the accounts up to date every so many minutes while playing
const LIVE_FILE = 'servidor.json';
const RETRY_AFTER = 60 * 1000;          // after a failed upload, how long it waits to try again by itself
const KEY_RETRY = 60 * 1000;            // if the world's key could not be opened because of a passing fault, it tries again
const SERVER_COPY = 'servidor-mundo';   // (the server's world keeps its copy of the world here, in this browser)
const NAME_RE = /^[\p{L}\p{N}_-]{3,16}$/u;
const idOf = name => name.trim().toLowerCase();
const text = bytes => new TextDecoder().decode(bytes);
const bytesOf = obj => new TextEncoder().encode(JSON.stringify(obj, null, 2) + '\n');
const today = () => new Date().toISOString().slice(0, 10);
const timeOf = d => d?.save?.savedAt || 0;
const emptyData = () => ({ format: 'pueblo-brotes', version: 1, exportedAt: new Date().toISOString(), save: null, deltas: [] });

let book = null, bookSha;   // accounts.json and its sha (to rewrite it)
let me = null;              // the account with the session open: { id, name, admin, key, salt, token }
let data = null;            // its decrypted saved game
let remoteSha, lastUpload = 0, changed = false, queue = Promise.resolve();
let worldKey = Promise.resolve(null), chores = null;   // the shared world's key (being opened) and the admin's chores
let worldSha, worldUploaded = 0, worldQueue = Promise.resolve();   // the shared world: its sha and when it was uploaded
// The uploads go in queues of their own (Phase 0 of the expansion): a slow or hung upload to GitHub no longer holds the saves
// on this computer that come after it (each request has a time limit too: github.js timedFetch). Busy: uploads queued or
// on their way, so that an automatic save does not queue another meanwhile. storeN: the game's changes, counted, so that an
// upload of older bytes does not mark newer ones as uploaded
let upQueue = Promise.resolve(), upBusy = 0, storeN = 0;
let worldUpQueue = Promise.resolve(), worldUpBusy = 0;
let damaged = null;         // the GitHub saved game that could not be opened on signing in: what can be done (see begin)
let worldKeyError = '';     // (the admin) why the world's key could not be opened
let renewing = null;        // (the admin, on signing in) their account, if GitHub no longer accepts their token: they paste a new one (renewToken)
// How the uploads to GitHub are going, the saved game (game) and the shared world (world): how many failures in a row,
// since when and the last error (with its reason, kind: see github.js)
const uploads = { game: { fails: 0, since: 0, at: 0, error: null, okAt: 0 }, world: { fails: 0, since: 0, at: 0, error: null, okAt: 0 } };
function uploaded(which, error = null) {
  const u = uploads[which], before = u.fails;
  if (error) { if (!u.fails) u.since = Date.now(); u.fails++; u.at = Date.now(); u.error = error; }
  else { u.fails = 0; u.error = null; u.okAt = Date.now(); }
  if (before !== u.fails) Profile.onSync?.(Profile.syncState());
}
const resetUploads = () => { for (const u of Object.values(uploads)) Object.assign(u, { fails: 0, since: 0, at: 0, error: null, okAt: 0 }); };
// The copy of this computer: the sealed blob and, beside it, its parts by chunks (chunksave.js)
const Local = makeLocal(db);
// (what was saved last here could not be opened, and an older copy was: it is said once)
const tellBroken = (broken, d) => { if (broken) Profile.onLocalBroken?.(timeOf(d)); };
// The single-player games of the account (slots.js): each one its own sealed file, apart from the account's. Their uploads count
// as the game's (the notice when GitHub fails twice)
const Slots = makeSlots({
  db,
  getFile: (a, path) => getFile(a.token, DATA_REPO, path),
  putFile: (a, path, bytes, message, sha) => putFile(a.token, DATA_REPO, path, bytes, message, sha),
  deleteFile: (a, path) => deleteFile(a.token, DATA_REPO, path),
  onUpload: e => uploaded('game', e),
  onBroken: at => Profile.onLocalBroken?.(at),
});

// The shared world goes encrypted with the world's key (AES-GCM): 12 random bytes and then the ciphertext
async function sealWorld(key, world) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(world))));
  const bytes = new Uint8Array(12 + body.length);
  bytes.set(iv); bytes.set(body, 12);
  return bytes;
}
const openWorld = async (key, b) => JSON.parse(text(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)))));

async function loadBook(token) {
  const r = await readAccounts(token);
  book = r.data || { version: 1, accounts: {} };
  bookSha = r.sha;
  return !!r.data;
}
async function writeBook(message) { bookSha = await putFile(me.token, GAME_REPO, 'accounts.json', bytesOf(book), message, bookSha); }

// The most recent saved game this browser had from earlier versions (unencrypted), if any
async function legacyData() {
  try {
    const saves = (await db.entries('saves', '')).map(([, s]) => s).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    return saves[0] ? await gameData(saves[0].accountId) : null;
  } catch { return null; }
}

// Opens the session: brings its saved game from GitHub and the one on this computer, keeps the most recent and updates
// the other. seed: the saved game it starts with if it has none. If the GitHub one exists but cannot be
// opened, it does not sign in (and never uploads anything over it): what can be done is left in damaged and it throws
// the error (damaged)
async function begin(account, seed = null) {
  me = account; damaged = null;
  const remote = await getFile(me.token, DATA_REPO, dataFile(me.id));
  remoteSha = remote?.sha;
  let rData = null, rError = null;
  if (remote) { try { rData = await unseal(remote.bytes, me.key, me.salt); } catch (e) { rError = e; } }
  const { data: lData, broken, at: brokenAt } = await Local.read(me, me.id);
  if (rError) {
    damaged = { account, local: lData, broken, seed, sha: remote.sha, found: undefined };
    me = null;
    throw Object.assign(new Error(t('account.game_damaged', { why: rError.code || 'password' })), { damaged: true });
  }
  // (one already on the Earth wins over one of before that an older version of the game went on with elsewhere: a copy of that one is kept)
  const all = [rData, lData, seed].filter(Boolean).sort((a, b) => (b.save ? oursSave(b.save) : 0) - (a.save ? oursSave(a.save) : 0) || timeOf(b) - timeOf(a));
  data = all[0] || emptyData();
  if (data.save && oursSave(data.save)) for (const d of all) if (d.save && !oursSave(d.save) && timeOf(d) > (data.save.fromBefore?.savedAt || 0)) await Profile.keepBefore('account', d.save, d.deltas || []);
  if (broken && brokenAt >= timeOf(data)) tellBroken(broken, data);   // (GitHub's may be newer than what was damaged: then nothing is lost)
  await opened(!rData || timeOf(data) > timeOf(rData));
}
// What follows opening the saved game (upload: upload it now, because the GitHub one is older or there was none)
async function opened(upload) {
  changed = false; renewing = null; worldKeyError = '';
  resetUploads();
  await Profile.persist({ upload });
  // The single-player games: their index, and the local world of before as one of them (it stays in data.local too, for an old
  // version). If it cannot be done now, the next login tries again; the login goes on
  try { await Slots.open(me); if (data?.local) await Slots.migrate(data.local); } catch (e) { console.warn('Partidas individuales:', e); }
  // The shared world's key. The admin, besides, brings the accounts up to date (moves to accounts.json those that
  // already have a password and gives the world's key to whoever lacks it) on signing in and every few minutes
  worldKey = openWorldKey();
  sendBefore(me);
  clearInterval(chores);
  if (me.admin) { const run = () => Profile.chores().catch(() => {}); run(); chores = setInterval(run, CHORES_EVERY); }
}
// (if it cannot be opened, null. If it has been lost (keyLost), the admin is told why in the menu and in Settings: see
// worldKeyError. If it is a passing fault (no connection, GitHub with an error…), it is not that: it tries again after a
// while. On opening, onWorldKeyError('') removes the warning)
let keyRetry = null;
const openWorldKey = () => {
  clearTimeout(keyRetry);
  const who = me;
  return WorldKey.open(me).then(k => { worldKeyError = ''; Profile.onWorldKeyError?.(''); return k; }, e => {
    console.warn('Clave del mundo:', e);
    if (me !== who) return null;
    if (e.keyLost) worldKeyError = me?.admin ? e.message : '';
    else keyRetry = setTimeout(() => { if (me === who && !worldKeyError) Profile.reopenWorldKey(); }, KEY_RETRY);
    Profile.onWorldKeyError?.(worldKeyError);
    return null;
  });
};

// The copies of before the Earth (Profile.keepBefore): their key here, opening one, and sending to GitHub those not there yet
const beforeKey = (who, what, savedAt) => `${who?.id}#before-earth:${what}:${savedAt}`;
async function openBefore(who, key) {
  const row = await db.get('vaults', key);
  if (!row?.bytes) throw new Error(t('account.no_copy'));
  return unseal(new Uint8Array(row.bytes), who.key, who.salt);
}
let sending = Promise.resolve();
const sendBefore = who => (sending = sending.then(async () => {
  if (!who?.token) return;
  for (const [key, r] of await db.entries('vaults', `${who.id}#before-earth:`)) {
    if (r.up || me !== who) continue;
    const path = `${who.id}-before-earth-${r.what}-${r.savedAt || 0}.enc`;
    if (!(await getFile(who.token, DATA_REPO, path))) await putFile(who.token, DATA_REPO, path, new Uint8Array(r.bytes), `Copia de antes de la Tierra (${who.name || who.id})`);
    await db.put('vaults', { ...r, up: true }, key);
  }
}).catch(e => console.warn('Copias de antes de la Tierra:', e.message)));

export const Profile = {
  get id() { return me?.id; },
  // All the accounts: [{ id, name }] (for the dovecote)
  players() { return Object.entries(book?.accounts || {}).map(([id, a]) => ({ id, name: a.name || id })); },
  get name() { return me?.name; },
  get admin() { return !!me?.admin; },
  // The server's world (see server.js): { id: 'servidor', pase… } or null
  get server() { return me?.server ? me : null; },
  get data() { return data; },
  lastError: '',
  // (on signing in) the GitHub saved game could not be opened: { localAt (this browser's copy, or null), found (an
  // earlier one from GitHub: { at } after findOlder, or null if there is none) }, or null
  get damaged() { return damaged && { localAt: damaged.local ? timeOf(damaged.local) || -1 : null, found: damaged.found === undefined ? undefined : damaged.found && { at: damaged.found.at } }; },
  // (on signing in, the admin) GitHub no longer accepts their token: a new one must be pasted (renewToken)
  get needsToken() { return !!renewing; },
  // (the admin) why the world's key cannot be opened ('' if it can or it is not known yet)
  get worldKeyError() { return worldKeyError; },

  // What is needed to sign in with this user: 'login' (password), 'invite' (first time: invitation
  // code and new password), 'setup' (the admin account does not exist yet) or 'unknown'
  async check(user) {
    const id = idOf(user), exists = await loadBook();
    const acc = book.accounts[id];
    if (!acc) return id === ADMIN_ID && (!exists || !book.accounts[ADMIN_ID]) ? 'setup' : 'unknown';
    return acc.invite ? 'invite' : 'login';
  },

  async login(user, password) {
    const id = idOf(user), acc = book?.accounts[id];
    if (!acc || acc.invite) return t('account.unknown');
    const salt = fromB64(acc.salt), key = await deriveKey(password, salt);
    let token;
    try { token = await decryptText(key, acc.token); } catch (e) { return e.message; }
    renewing = null;
    try { await begin({ id, name: acc.name, admin: !!acc.admin, key, salt, token }); } catch (e) {
      me = null;
      // (an expired token: the admin pastes a new one right here; the others ask them for it)
      if (e.kind === 'expired' && acc.admin) { renewing = { id, name: acc.name, admin: true, key, salt }; return t('account.expired_admin'); }
      if (e.kind === 'expired') return t('account.expired_user', { admin: book.accounts[ADMIN_ID]?.name || t('save.the_admin'), user: acc.name });
      return e.message;
    }
    return null;
  },
  // (the admin) Replaces their GitHub token with a new one: on signing in, if theirs is no longer valid (needsToken),
  // or from Settings.
  // It must be able to write to both repositories; it stays encrypted with their password in accounts.json. The
  // server's world has the old one: with /link in its terminal it is given the new one
  async renewToken(token) {
    const acc = renewing || (me?.admin ? me : null), atLogin = !!renewing;
    if (!acc) return t('save.token.admin_only');
    token = String(token || '').trim();
    if (!token) return t('save.token.paste');
    try {
      if (!(await canWrite(token, GAME_REPO)) || !(await canWrite(token, DATA_REPO))) return t('save.token.no_write', { a: GAME_REPO, b: DATA_REPO });
      await loadBook(token);
      const entry = book.accounts[ADMIN_ID];
      if (!entry || entry.invite) return t('save.token.no_account');
      const was = me;
      me = { ...acc, token };
      try { entry.token = await encryptText(acc.key, token); await writeBook('Token nuevo de Alberto'); } catch (e) { me = was; throw e; }
      if (atLogin) { renewing = null; await begin(me); }
    } catch (e) { if (atLogin) me = null; return e.message; }
    return null;
  },

  // First time (or renewed account): the invitation code opens the save token. If the account already had a
  // password (it was activated on another device, or the admin gave it a new token), that one is checked and the
  // new token is saved with it; if not, the chosen password becomes theirs.
  async activate(user, code, password, password2) {
    const id = idOf(user), acc = book?.accounts[id];
    if (!acc?.invite) return t('account.unknown');
    let token;
    try { token = await decryptText(await deriveKey(normalizeCode(code), fromB64(acc.invite.salt)), acc.invite.token, t('account.bad_code')); } catch (e) { return e.message; }
    try {
      const kf = await getFile(token, DATA_REPO, keyFile(id));
      let salt, key;
      if (kf) {
        const info = JSON.parse(text(kf.bytes));
        salt = fromB64(info.salt); key = await deriveKey(password, salt);
        await decryptText(key, info.token);   // (if the password is not the usual one, it throws vault.wrong_password)
      } else {
        if (password.length < 8) return t('account.short_password');
        if (password !== password2) return t('account.passwords_differ');
        salt = newSalt(); key = await deriveKey(password, salt);
      }
      await putFile(token, DATA_REPO, keyFile(id), bytesOf({ salt: toB64(salt), token: await encryptText(key, token), updated: Date.now() }), `Contraseña de ${acc.name}`, kf?.sha ?? null);
      await begin({ id, name: acc.name, admin: !!acc.admin, key, salt, token });
    } catch (e) { me = null; return e.message; }
    return null;
  },

  // The admin account, the first time: their password and their token (which can write to both repositories).
  // Their saved game starts with whatever was in this browser.
  async setup(password, password2, token) {
    if (password.length < 8) return t('account.short_password');
    if (password !== password2) return t('account.passwords_differ');
    token = token.trim();
    try {
      if (!(await canWrite(token, GAME_REPO)) || !(await canWrite(token, DATA_REPO))) return t('save.token.no_write', { a: GAME_REPO, b: DATA_REPO });
      await loadBook(token);
      if (book.accounts[ADMIN_ID]) return t('account.admin_exists');
      const salt = newSalt(), key = await deriveKey(password, salt);
      me = { id: ADMIN_ID, name: 'Alberto', admin: true, key, salt, token };
      book.accounts[ADMIN_ID] = { name: 'Alberto', admin: true, salt: toB64(salt), token: await encryptText(key, token), created: today() };
      await writeBook('Cuenta de Alberto');
      await begin(me, await legacyData());
    } catch (e) { me = null; return e.message; }
    return null;
  },

  // The server's world does not sign in with an account: it makes itself known to the server with its pass and the
  // server gives it the world's key (as it is) and the token to save it on GitHub with, which the admin's game gave it.
  // It has no saved game of its own: it only runs the world
  serverStart(pase) { me = { id: 'servidor', name: 'Servidor', server: true, token: null, pase }; data = null; worldKey = Promise.resolve(null); },
  serverKeys({ key, token }) {
    if (!me?.server) return Promise.resolve(null);
    me.token = token || null;
    return (worldKey = crypto.subtle.importKey('raw', fromB64(key), 'AES-GCM', false, ['encrypt', 'decrypt']).catch(() => null));
  },
  // Only the admin: what the server's world needs (the world's key and its token), or null if they do not have it yet
  serverSecrets() { const raw = WorldKey.raw(); return me?.admin && raw ? { key: toB64(raw), token: me.token } : null; },

  logout() { clearTimeout(keyRetry); Slots.close(); Local.forget(); me = null; data = null; damaged = null; renewing = null; worldKeyError = ''; clearInterval(chores); WorldKey.forget(); worldKey = Promise.resolve(null); worldSha = undefined; worldUploaded = 0; resetUploads(); },

  // ---------- The GitHub saved game that does not open ----------
  // Looks in GitHub's history for the most recent version that does open (of the last 30 uploads). Returns { at } or
  // null if there is none (and keeps it for resolveDamaged('older'))
  async findOlder() {
    const d = damaged;
    if (!d) return null;
    if (d.found !== undefined) return d.found && { at: d.found.at };
    const a = d.account;
    let found = null;
    for (const { commit, at } of await fileHistory(a.token, DATA_REPO, dataFile(a.id))) {
      const f = await getFile(a.token, DATA_REPO, dataFile(a.id), commit).catch(() => null);
      if (!f || f.sha === d.sha) continue;   // (the damaged one)
      const v = await unseal(f.bytes, a.key, a.salt).catch(() => null);
      if (v) { found = { data: v, at: timeOf(v) || at }; break; }
    }
    if (damaged === d) d.found = found;
    return found && { at: found.at };
  },
  // What the player chooses: 'local' (this browser's copy), 'older' (the earlier GitHub one, after findOlder) or
  // 'empty' (start with no saved game). Only then is it uploaded to GitHub, over the damaged one (which stays in the
  // history)
  async resolveDamaged(choice) {
    const d = damaged;
    const picked = !d ? null : choice === 'local' ? d.local : choice === 'older' ? d.found?.data : choice === 'empty' ? d.seed || emptyData() : null;
    if (!picked) return t('account.no_copy');
    try {
      me = d.account; data = picked; remoteSha = d.sha; damaged = null;
      if (choice === 'local') tellBroken(d.broken, picked);
      await opened(true);
    } catch (e) { me = null; damaged = d; return e.message; }
    return null;
  },

  // ---------- How saving to GitHub is going ----------
  // If it fails: { what: 'game' | 'world', fails, since, message, kind } (the worse of the two, with two failures in a
  // row or more), or null if it goes well. Each change reaches onSync
  syncState() {
    const bad = Object.entries(uploads).filter(([, u]) => u.fails >= 2).sort((a, b) => a[1].since - b[1].since)[0];
    return bad ? { what: bad[0], fails: bad[1].fails, since: bad[1].since, message: bad[1].error?.message || '', kind: bad[1].error?.kind || 'other' } : null;
  },
  // When their token expires (ms), if GitHub says (see tokenExpiry in github.js), or null
  get tokenExpires() { return me?.token ? tokenExpiry(me.token) : null; },

  // ---------- The world's key (only the admin) ----------
  // Their recovery code (for their password manager), or null if they do not have the key open
  worldKeyCode() { return me?.admin ? WorldKey.code() : Promise.resolve(null); },
  worldKeyId() { return me?.admin ? WorldKey.wid() : null; },
  // Puts the world's key back with the code (if it could not be opened). Returns null or the error
  async recoverWorldKey(code) {
    if (!me?.admin) return t('save.key.admin_only');
    try { const key = await WorldKey.recover(me, code); worldKey = Promise.resolve(key); worldKeyError = ''; }
    catch (e) { return e.message; }
    return null;
  },

  // Saves the game: encrypted on this computer always and on GitHub if asked (or if it has been a while since the last)
  // (whole: on leaving, the whole sealed blob too, not only what changed: chunksave.js)
  store(save, deltas, { upload = false, whole = false } = {}) {
    // (the local world of before, if there is one, stays with it: an old version still plays it; this one has it as a single-player
    // game: slots.js)
    data = { format: 'pueblo-brotes', version: 1, exportedAt: new Date().toISOString(), save: save && { ...save, savedAt: Date.now() }, deltas: [...deltas], ...(data?.local ? { local: data.local } : {}) };
    changed = true; storeN++;
    return this.persist({ upload, whole });
  },
  // ---------- Single-player games (SINGLE PLAYER in the main menu: slots.js) ----------
  // Each one, a character with its own world, without the server: [{ id, title, card, savedAt }], the last played first
  singles() { return me && !me.server ? Slots.list() : []; },
  // A new one (a character just made, its world from scratch): its id
  newSingle(save, o) { return Slots.create(save, o); },   // (o: { upload, deltas, title }, slots.js create)
  // Opens one: { save, deltas } (throws if it cannot)
  openSingle(id) { return Slots.load(id); },
  // Saves the one being played: on this computer always, on GitHub if asked or if it has been a while. { local, remote }
  storeSingle(id, save, deltas, { upload = false, whole = false } = {}) { return Slots.store(id, save, deltas, { upload, whole }); },
  renameSingle(id, title) { return Slots.rename(id, title); },
  // Removes it here and on GitHub (it cannot be undone from the game)
  removeSingle(id) { return Slots.remove(id); },
  // ---------- The copies of the games of before the Earth (worldversion.js) ----------
  // Each game is kept whole, as it was, before it is brought to the Earth: sealed as any other, in this browser ('vaults',
  // '<account>#before-earth:<what>:<when it was saved>'; what: 'account' or a single-player game's id) and on GitHub
  // ('<account>-before-earth-<what>-<when>.enc'). Nothing writes over one nor deletes it; LOAD GAME lists them, and one is brought back
  // as another game (menus.js). Throws if it cannot be kept and read back here. On GitHub: now or at a later login
  async keepBefore(what, save, deltas) {
    const who = me;
    if (!who) throw new Error('no account');
    const rec = { format: 'miniverse-before-earth', version: 1, what, save, deltas: [...deltas] }, said = JSON.stringify([save, rec.deltas]);
    // (another game saved at the very same moment, or with no date, is not this one: the next number is its)
    let at = save.savedAt || 0, key = beforeKey(who, what, at);
    for (let row; (row = await db.get('vaults', key).catch(() => null))?.bytes; key = beforeKey(who, what, ++at)) {
      const had = await openBefore(who, key).catch(() => null);
      if (had && JSON.stringify([had.save, had.deltas]) === said) { sendBefore(who); return key; }
    }
    await db.put('vaults', { bytes: await seal(who.key, who.salt, rec), savedAt: at, what, at: Date.now() }, key);
    const back = await openBefore(who, key);
    if (JSON.stringify(back.save) !== JSON.stringify(save) || JSON.stringify(back.deltas) !== JSON.stringify(rec.deltas)) throw new Error('the copy does not read back');
    sendBefore(who);
    return key;
  },
  // [{ key, what, savedAt }], the newest first
  async beforeCopies() { return me ? (await db.entries('vaults', `${me.id}#before-earth:`)).filter(([, r]) => r?.what !== 'world').map(([key, r]) => ({ key, what: r.what, savedAt: r.savedAt || 0 })).sort((a, b) => b.savedAt - a.savedAt) : []; },
  async openBefore(key) { const r = await openBefore(me, key); return { save: r.save, deltas: new Map(r.deltas) }; },
  // The shared world, the same, sealed with the world's key (backup: the server's, that keeps it in backups/ too)
  async keepWorldBefore(world, backup = null) {
    const who = me, k = await worldKey, said = JSON.stringify(world);
    if (!who || !k) throw new Error('no world key');
    // (one received from whoever ran it has no date: another world already kept under this number is not this one, the next is its)
    let at = world.savedAt || 0, key = beforeKey(who, 'world', at), bytes = null;
    for (let row; !bytes && (row = await db.get('vaults', key).catch(() => null))?.bytes;) {
      const had = new Uint8Array(row.bytes), w = await openWorld(k, had).catch(() => null);
      if (w && JSON.stringify(w) === said) bytes = had; else key = beforeKey(who, 'world', ++at);
    }
    if (!bytes) {
      bytes = await sealWorld(k, world);
      await db.put('vaults', { bytes, savedAt: at, what: 'world', at: Date.now() }, key);
      const row = await db.get('vaults', key);
      if (JSON.stringify(await openWorld(k, new Uint8Array(row.bytes))) !== said) throw new Error('the copy does not read back');
    }
    backup?.(bytes);
    sendBefore(who);
  },
  // Returns { local, remote } (remote: true if it was uploaded, false if it failed and null if it was not due)
  // (the upload goes on in its own queue: the next save here does not wait for it, only whoever asked for this one does)
  persist({ upload = false, whole = false } = {}) {
    const run = async () => {
      if (!me) return { local: false, remote: null };
      const who = me, n = storeN, up = upload || (changed && !upBusy && Date.now() - lastUpload > UPLOAD_EVERY && Date.now() - uploads.game.at > RETRY_AFTER);
      const { local, bytes } = await Local.write(who, who.id, data, { whole: whole || up });   // (bytes: the whole blob, always made if it goes up)
      if (!up) return { local, remote: null };
      return { local, remote: this.uploadGame(who, bytes, n) };   // (a promise inside an object: the queue does not wait for it)
    };
    const p = (queue = queue.then(run, run));
    return p.then(async r => ({ local: r.local, remote: await r.remote }));
  },
  // Uploads a sealed game to GitHub, after the uploads before it: true if it went, false if it failed
  uploadGame(who, bytes, n) {
    upBusy++;
    const job = async () => {
      try {
        remoteSha = await putFile(who.token, DATA_REPO, dataFile(who.id), bytes, `Partida de ${who.name}`, remoteSha);
        lastUpload = Date.now(); if (storeN === n) changed = false; this.lastError = '';
        uploaded('game');
        return true;
      } catch (e) { this.lastError = e.message; uploaded('game', e); return false; } finally { upBusy--; }
    };
    return (upQueue = upQueue.then(job, job));
  },

  // ---------- Only the admin ----------
  // New account (or renewed, with reset): its save token stays encrypted with an invitation code,
  // which is returned to give to that person
  async invite(name, token, reset = false) {
    if (!me?.admin) throw new Error(t('account.admin_creates'));
    name = name.trim();
    if (!NAME_RE.test(name)) throw new Error(t('account.bad_name'));
    const id = idOf(name);
    if (id === ADMIN_ID) throw new Error(t('account.own'));
    if (!(await canWrite(token.trim(), DATA_REPO))) throw new Error(t('account.no_write', { repo: DATA_REPO }));
    await loadBook(me.token);
    const acc = book.accounts[id];
    if (acc && !reset) throw new Error(t('account.exists', { name: acc.name }));
    if (!acc && reset) throw new Error(t('account.none', { name }));
    const code = inviteCode(), salt = newSalt();
    book.accounts[id] = { ...(acc || { name, created: today() }), invite: { salt: toB64(salt), token: await encryptText(await deriveKey(normalizeCode(code), salt), token.trim()), issued: Date.now() } };
    await writeBook(reset ? `Token nuevo para ${book.accounts[id].name}` : `Cuenta nueva: ${name}`);
    return { name: book.accounts[id].name, code };
  },
  async remove(name) {
    if (!me?.admin) throw new Error(t('account.admin_deletes'));
    const id = idOf(name);
    if (id === ADMIN_ID) throw new Error(t('account.delete_own'));
    await loadBook(me.token);
    const acc = book.accounts[id];
    if (!acc) throw new Error(t('account.none', { name }));
    delete book.accounts[id];
    await writeBook(`Cuenta borrada: ${acc.name}`);
    await deleteFile(me.token, DATA_REPO, dataFile(id));
    await deleteFile(me.token, DATA_REPO, keyFile(id));
    await deleteFile(me.token, DATA_REPO, keysFile(id));
    await deleteFile(me.token, DATA_REPO, indexFile(id));   // (its single-player games' files cannot be listed from here: they stay, sealed)
    await Local.dropAccount(id).catch(e => console.warn('Saving by chunks:', e));   // (and the parts it had on this computer)
    return acc.name;
  },
  async list() {
    if (!me?.admin) throw new Error(t('account.admin_lists'));
    await this.syncAccounts();
    return Object.values(book.accounts).map(a => ({ name: a.name, admin: !!a.admin, pending: !!a.invite }));
  },
  // Moves to accounts.json the tokens of those who have already set their password (since they were invited)
  async syncAccounts() {
    if (!me?.admin) return;
    await loadBook(me.token);
    let n = 0;
    for (const [id, acc] of Object.entries(book.accounts)) {
      if (!acc.invite) continue;
      const kf = await getFile(me.token, DATA_REPO, keyFile(id)).catch(() => null);
      if (!kf) continue;
      const info = JSON.parse(text(kf.bytes));
      if ((info.updated || 0) < (acc.invite.issued || 0)) continue;
      acc.salt = info.salt; acc.token = info.token; delete acc.invite; n++;
    }
    if (n) await writeBook(n === 1 ? 'Una cuenta activada' : `${n} cuentas activadas`);
  },
  async chores() {
    await this.syncAccounts();
    await worldKey;
    for (const id of Object.keys(book.accounts)) await WorldKey.grant(me, id).catch(() => false);
  },

  // ---------- Playing together live ----------
  // The shared world's key (AES-GCM), or null if the admin has not given it to you yet
  worldKey() { return worldKey; },
  // Opens it again (when the admin has just given it to you)
  reopenWorldKey() { if (me) worldKey = openWorldKey(); return worldKey; },
  // The live server the admin has published: { url, host, since } or null
  async liveServer() {
    const f = me && await getFile(me.token, DATA_REPO, LIVE_FILE).catch(() => null);
    const v = f && JSON.parse(text(f.bytes));
    return v?.url ? v : null;
  },
  // The shared world, as whoever ran it last saved it: { savedAt, deltas, shared }, or null if
  // it has never been saved yet (or the world's key is not held). If it cannot be fetched, it throws the error
  async loadWorld() {
    const key = await worldKey;
    if (!key || !me) return null;
    const f = await getFile(me.token, DATA_REPO, WORLD_FILE);
    worldSha = f?.sha ?? null;
    if (!f) return null;
    try { return await openWorld(key, f.bytes); }
    catch { throw Object.assign(new Error(t('account.world_key')), { wrongKey: true }); }
  },
  // (the server's world) The copy of the world it saved in this browser, or null
  async localWorld() {
    const key = await worldKey, c = await db.get('vaults', SERVER_COPY).catch(() => null);
    if (!key || !c) return null;
    try { return await openWorld(key, c.bytes); } catch { return null; }
  },
  // (the server's world) The bytes of that copy, as they are (encrypted), or null: for a fixed copy before replacing it
  async serverCopyBytes() {
    const c = me?.server ? await db.get('vaults', SERVER_COPY).catch(() => null) : null;
    return c?.bytes instanceof Uint8Array ? c.bytes : c?.bytes ? new Uint8Array(c.bytes) : null;
  },
  // Whoever runs it saves it: { deltas, shared }. It is uploaded to GitHub if asked or if it has been a while since the
  // last time (and, on uploading it, onWorldBytes receives what was uploaded: the menu hands it to the server as a copy).
  // Returns true if it was uploaded, false if it failed and null if it was not due
  // (the server's world, besides, always saves its copy in this browser, and always hands it to the server for its
  // copies: so there are some even if GitHub fails)
  // (the upload goes on in its own queue: the next save here, and the copy for the server's backups/, do not wait for it)
  storeWorld(world, { upload = false } = {}) {
    const run = async () => {
      const key = await worldKey;
      if (!me || !key) return { up: false };
      const who = me, later = !upload && (worldUpBusy > 0 || Date.now() - worldUploaded < UPLOAD_EVERY || Date.now() - uploads.world.at < RETRY_AFTER);
      if (later && !who.server) return { up: null };
      const savedAt = Date.now(), bytes = await sealWorld(key, { format: 'miniverse-mundo', savedAt, by: who.id, ...world });
      if (who.server) { await db.put('vaults', { bytes, savedAt }, SERVER_COPY).catch(() => {}); this.onWorldBytes?.(bytes); }
      if (later || !who.token) return { up: null };
      return { up: this.uploadWorld(who, bytes) };   // (a promise inside an object: the queue does not wait for it)
    };
    const p = (worldQueue = worldQueue.then(run, run));
    return p.then(r => r.up);
  },
  // Uploads the sealed world to GitHub, after the uploads before it: true if it went, false if it failed
  uploadWorld(who, bytes) {
    worldUpBusy++;
    const job = async () => {
      try { worldSha = await putFile(who.token, DATA_REPO, WORLD_FILE, bytes, `Mundo compartido (${who.name})`, worldSha); worldUploaded = Date.now(); uploaded('world'); if (!who.server) this.onWorldBytes?.(bytes); return true; }
      catch (e) { this.lastError = e.message; worldSha = undefined; uploaded('world', e); return false; } finally { worldUpBusy--; }
    };
    return (worldUpQueue = worldUpQueue.then(job, job));
  },
  // (tests) How the copy of this computer goes (chunksave.js): { on, parts, last: { written, bytes, all, whole, ms } } of the account's
  // file and of the single-player game
  localInfo() { return { game: { ...Local.info }, single: { ...Slots.localInfo } }; },
  // (tests) Uploads still queued or on their way: { game, world }
  get uploadsBusy() { return { game: upBusy, world: worldUpBusy }; },
  // The encrypted world as it would be saved now (for a named copy: see /backup and /restore in server.js), or null
  async worldBytes(world) {
    const key = await worldKey;
    return key && me ? sealWorld(key, { format: 'miniverse-mundo', savedAt: Date.now(), by: me.id, ...world }) : null;
  },
  // Opens a copy of the world (the bytes of mundo.enc or of one in backups/): the world, or it throws why it cannot
  async openWorldCopy(bytes) {
    const key = await worldKey;
    if (!key) throw new Error('falta la llave del mundo');
    let w;
    try { w = await openWorld(key, bytes); } catch { throw new Error('no se abre con la llave del mundo (¿es de otra llave o está dañada?)'); }
    if (!w || w.format !== 'miniverse-mundo' || !Array.isArray(w.deltas)) throw new Error('no es una copia del mundo');
    return w;
  },
  // The admin (or the server's world): publishes the server's address (or, with null, that it is closed)
  async announce(url) {
    if (me?.admin || (me?.server && me.token)) await putFile(me.token, DATA_REPO, LIVE_FILE, bytesOf({ url, host: me.id, since: Date.now() }), url ? 'Servidor en directo abierto' : 'Servidor en directo cerrado');
  },
  // Only the admin: gives the world's key to an account (when it asks for it on connecting)
  async grant(id) {
    if (!me?.admin) return false;
    await worldKey;
    return WorldKey.grant(me, idOf(id));
  },
};
