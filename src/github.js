// Files on GitHub through its API (it works from the browser). accounts.json goes in the game's public
// repository, next to the page; the encrypted saved games of each account go in a separate private
// repository. Writing needs a token: the admin's (Alberto) can write in both, and each account's
// saving token, only in the private one.
import { toB64 } from './vault.js';
import { t } from './i18n.js';

export const OWNER = 'acasadovadillo';
export const GAME_REPO = 'miniverse';
export const DATA_REPO = 'Miniverse-data';
const API = 'https://api.github.com';

// When each token expires (GitHub says it in the github-authentication-token-expiration header of each response), per
// token. Today the API does not let it be read from the browser (it is not among the headers it exposes): if it ever
// does, it is used; meanwhile, multijugador.py checks it, which is not a browser (see token_expiry)
const expiries = new Map();
export const tokenExpiry = token => expiries.get(token) || null;
// '2026-12-01 09:30:00 UTC' or '2026-12-01 09:30:00 +0100' → milliseconds (NaN if it is not understood)
export function expiryTime(text) {
  const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d(?::\d\d)?) ?(UTC|Z|[+-]\d\d:?\d\d)?$/.exec(String(text).trim());
  if (!m) return NaN;
  const tz = !m[3] || m[3] === 'UTC' || m[3] === 'Z' ? 'Z' : m[3].replace(/^([+-]\d\d)(\d\d)$/, '$1:$2');
  return Date.parse(`${m[1]}T${m[2]}${tz}`);
}

// Every request has a time limit (Phase 0 of the expansion): a hung one would hold the uploads' queue (accounts.js) and every
// upload after it. Two limits. Until the answer starts: TIMEOUT_MS plus 1 s for each TIMEOUT_RATE bytes sent (fetch cannot tell
// how an upload goes, so the rate is a slow line's, about 200 kbit/s: a big world on a slow uplink still gets there). Then, while
// the body comes (bodyOf): TIMEOUT_MS with nothing arriving, so a big download on a slow line is never cut while it moves.
// Past either, the request fails as with no connection ('offline'), and the next save tries again
export const TIMEOUT_MS = 30000, TIMEOUT_RATE = 25000;
export const timeoutFor = bytes => TIMEOUT_MS + Math.ceil((bytes || 0) / TIMEOUT_RATE) * 1000;
const timedOut = () => Object.assign(new Error(t('github.timeout')), { kind: 'offline', timeout: true });
export async function timedFetch(url, opts = {}, ms = TIMEOUT_MS) {
  const ctl = new AbortController();
  let timer = setTimeout(() => ctl.abort(), ms);
  const kick = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), TIMEOUT_MS); };   // (the idle limit, again from now)
  try { const res = await fetch(url, { ...opts, signal: ctl.signal }); kick(); res.kick = kick; res.done = () => clearTimeout(timer); return res; }
  catch (e) { clearTimeout(timer); throw ctl.signal.aborted ? timedOut() : e; }
}
// (the body of a response, read piece by piece: each piece that arrives starts the idle limit again; a stalled body is aborted
// with the request)
async function bodyOf(res, how) {
  try {
    if (!res.kick || !res.body?.getReader) return await res[how]();
    const rd = res.body.getReader(), parts = [];
    let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; res.kick(); }
    res.done();
    const all = new Uint8Array(n);
    for (let o = 0, i = 0; i < parts.length; o += parts[i++].length) all.set(parts[i], o);
    return how === 'json' ? JSON.parse(new TextDecoder().decode(all)) : all.buffer;
  } catch (e) { throw e?.name === 'AbortError' ? timedOut() : e; }
}

async function call(token, method, path, body) {
  const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const text = body && JSON.stringify(body);
  let res;
  try { res = await timedFetch(API + path, { method, headers, body: text, cache: 'no-store' }, timeoutFor(text?.length)); } catch (e) { throw e?.timeout ? e : Object.assign(new Error(t('github.offline')), { kind: 'offline' }); }
  const exp = token && res.headers.get('github-authentication-token-expiration');
  const at = exp ? expiryTime(exp) : NaN;
  if (Number.isFinite(at)) expiries.set(token, at);
  return res;
}
// A GitHub failure, with its reason (kind): 'expired' (it does not accept the token: has it expired?), 'denied' (it does
// not reach that repository), 'limit' (too many requests for now), 'offline' (no connection; see call) or 'other'
// (GitHub's «secondary» limit, for many requests in a row, is a 403 with retry-after even if requests remain)
const failure = res => {
  const limited = (res.status === 403 || res.status === 429) && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after'));
  const kind = res.status === 401 ? 'expired' : limited || res.status === 429 ? 'limit' : res.status === 403 || res.status === 404 ? 'denied' : 'other';
  return Object.assign(new Error(t(`github.error.${kind}`, { status: String(res.status) })), { kind, status: res.status });
};

// A file: { bytes, sha } or null if it does not exist. ref: the commit it is wanted from (by default, the current one)
export async function getFile(token, repo, path, ref = null) {
  const res = await call(token, 'GET', `/repos/${OWNER}/${repo}/contents/${encodeURIComponent(path)}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`);
  if (res.status === 404) return null;
  if (!res.ok) throw failure(res);
  const info = await bodyOf(res, 'json');
  // (those over 1 MB do not bring the content: it is requested separately, raw)
  if (!info.content && info.size) {
    const raw = await timedFetch(`${API}/repos/${OWNER}/${repo}/git/blobs/${info.sha}`, { headers: { Accept: 'application/vnd.github.raw+json', ...(token && { Authorization: `Bearer ${token}` }) }, cache: 'no-store' }, timeoutFor(info.size)).catch(e => { throw e?.timeout ? e : Object.assign(new Error(t('github.offline')), { kind: 'offline' }); });
    if (!raw.ok) throw failure(raw);
    return { bytes: new Uint8Array(await bodyOf(raw, 'arrayBuffer')), sha: info.sha };
  }
  const bin = atob((info.content || '').replace(/\n/g, ''));
  return { bytes: Uint8Array.from(bin, c => c.charCodeAt(0)), sha: info.sha };
}

// The latest versions of a file, from newest to oldest: [{ commit, at }] (at: when it was uploaded). Each
// upload is a commit, so git's history keeps the earlier ones even if it is overwritten
export async function fileHistory(token, repo, path, count = 30) {
  const res = await call(token, 'GET', `/repos/${OWNER}/${repo}/commits?path=${encodeURIComponent(path)}&per_page=${count}`);
  if (!res.ok) throw failure(res);
  return (await bodyOf(res, 'json')).map(c => ({ commit: c.sha, at: Date.parse(c.commit?.committer?.date || c.commit?.author?.date || '') || 0 }));
}

// Writes a file (creates or replaces it). sha: that of the version being replaced; if it is not known (or has
// changed), it is asked. Returns the new sha.
export async function putFile(token, repo, path, bytes, message, sha) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (sha === undefined || attempt) sha = (await getFile(token, repo, path))?.sha;
    const res = await call(token, 'PUT', `/repos/${OWNER}/${repo}/contents/${encodeURIComponent(path)}`, { message, content: toB64(bytes), ...(sha && { sha }) });
    if (res.ok) return (await bodyOf(res, 'json')).content.sha;
    if (res.status !== 409 && res.status !== 422) throw failure(res);
  }
  throw Object.assign(new Error(t('github.changed')), { kind: 'other' });
}

export async function deleteFile(token, repo, path) {
  const sha = (await getFile(token, repo, path))?.sha;
  if (!sha) return;
  const res = await call(token, 'DELETE', `/repos/${OWNER}/${repo}/contents/${encodeURIComponent(path)}`, { message: `Borra ${path}`, sha });
  if (!res.ok && res.status !== 404) throw failure(res);
}

// Can this token write to the repository?
export async function canWrite(token, repo) {
  const res = await call(token, 'GET', `/repos/${OWNER}/${repo}`);
  if (!res.ok) return false;
  const info = await bodyOf(res, 'json');
  return !!(info.permissions?.push || info.permissions?.admin);
}

// accounts.json, the most recent: through the API (without a token or with the admin's) and, if GitHub does not answer,
// the one published next to the page. Returns { data, sha } (data null if it does not exist yet); throws an error if it
// cannot be known.
export async function readAccounts(token = null) {
  try {
    const f = await getFile(token, GAME_REPO, 'accounts.json');
    return f ? { data: JSON.parse(new TextDecoder().decode(f.bytes)), sha: f.sha } : { data: null, sha: null };
  } catch {
    const res = await timedFetch(`accounts.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
    if (res?.ok) return { data: await bodyOf(res, 'json'), sha: undefined };
    throw new Error(t('github.no_accounts'));
  }
}
