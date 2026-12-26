// Account encryption. Each account has a salt; from its password (or, before setting it, from its invitation
// code) and that salt comes a 256-bit AES-GCM key (PBKDF2 with SHA-256 and 310 000 rounds). With that
// key its saved game is encrypted, in the file <user>-miniverse-data.enc, and its saving token. The
// passwords and the tokens are never stored as they are.
// File format: "MVENC1" + salt (16 bytes) + iv (12 bytes) + the encrypted JSON of the saved game.
import { t } from './i18n.js';

const MAGIC = new TextEncoder().encode('MVENC1');
const ITERATIONS = 310000;

export const dataFile = id => `${id}-miniverse-data.enc`;
export const keyFile = id => `${id}-key.json`;

export const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
export const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const newSalt = () => crypto.getRandomValues(new Uint8Array(16));

export async function deriveKey(secret, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// A text encrypted as { iv, data } in base64 (for the saving token)
export async function encryptText(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: toB64(iv), data: toB64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)))) };
}
export async function decryptText(key, box, wrong = t('vault.wrong_password')) {
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.data))); } catch { throw new Error(wrong); }
}

// The encrypted saved game, as a file
export const seal = async (key, salt, data) => sealText(key, salt, JSON.stringify(data));
// (the same, its JSON already as text: chunksave.js)
export async function sealText(key, salt, json) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json)));
  const out = new Uint8Array(MAGIC.length + 28 + body.length);
  out.set(MAGIC); out.set(salt, MAGIC.length); out.set(iv, MAGIC.length + 16); out.set(body, MAGIC.length + 28);
  return out;
}
export const isVault = bytes => bytes.length > MAGIC.length + 28 && MAGIC.every((v, i) => bytes[i] === v);
const sameSalt = (bytes, salt) => salt.every((v, i) => v === bytes[MAGIC.length + i]);
const cannotOpen = () => Object.assign(new Error(t('vault.cannot_open')), { code: 'password' });
// (code says why, whatever the language: accounts.js tells the player with it)
export async function unsealText(bytes, key, salt) {
  if (!isVault(bytes)) throw Object.assign(new Error(t('vault.no_data')), { code: 'no_data' });
  if (salt && !sameSalt(bytes, salt)) throw Object.assign(new Error(t('vault.other_account')), { code: 'other_account' });
  const iv = bytes.slice(MAGIC.length + 16, MAGIC.length + 28);
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, bytes.slice(MAGIC.length + 28))); } catch { throw cannotOpen(); }
}
export async function unseal(bytes, key, salt) {
  const json = await unsealText(bytes, key, salt);
  try { return JSON.parse(json); } catch { throw cannotOpen(); }
}

// Invitation code: 12 letters and digits easy to dictate (without 0/O nor 1/I/L), in three groups
const CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function inviteCode() {
  const r = crypto.getRandomValues(new Uint8Array(12)), s = Array.from(r, b => CODE[b % CODE.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}
export const normalizeCode = c => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
