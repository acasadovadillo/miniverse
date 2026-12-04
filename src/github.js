// Archivos en GitHub a través de su API (funciona desde el navegador). accounts.json va en el repositorio
// público del juego, junto a la página; las partidas cifradas de cada cuenta van en un repositorio privado
// aparte. Para escribir hace falta un token: el de admin (Alberto) puede escribir en los dos, y el de
// guardado de cada cuenta, solo en el privado.
import { toB64 } from './vault.js';
import { t } from './i18n.js';

export const OWNER = 'acasadovadillo';
export const GAME_REPO = 'miniverse';
export const DATA_REPO = 'Miniverse-data';
const API = 'https://api.github.com';

// Cuándo caduca cada token (lo dice GitHub en la cabecera github-authentication-token-expiration de cada respuesta), por
// token. Hoy la API no deja leerla desde el navegador (no está entre las cabeceras que expone): si algún día lo hace, se
// usa; mientras, la mira multijugador.py, que no es un navegador (ver token_expiry)
const expiries = new Map();
export const tokenExpiry = token => expiries.get(token) || null;
// '2026-12-01 09:30:00 UTC' o '2026-12-01 09:30:00 +0100' → milisegundos (NaN si no se entiende)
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
  try { res = await timedFetch(API + path, { method, headers, body: text, cache: 'no-store' }, timeoutFor(text?.length)); } catch (e) { throw e?.timeout ? e : Object.assign(new Error('No hay conexión con GitHub.'), { kind: 'offline' }); }
  const exp = token && res.headers.get('github-authentication-token-expiration');
  const at = exp ? expiryTime(exp) : NaN;
  if (Number.isFinite(at)) expiries.set(token, at);
  return res;
}
// Un fallo de GitHub, con su motivo (kind): 'expired' (no acepta el token: ¿ha caducado?), 'denied' (no llega a ese
// repositorio), 'limit' (demasiadas peticiones por ahora), 'offline' (sin conexión; ver call) u 'other'
// (el límite «secundario» de GitHub, por muchas peticiones seguidas, es un 403 con retry-after aunque queden peticiones)
const failure = res => {
  const limited = (res.status === 403 || res.status === 429) && (res.headers.get('x-ratelimit-remaining') === '0' || res.headers.has('retry-after'));
  const kind = res.status === 401 ? 'expired' : limited || res.status === 429 ? 'limit' : res.status === 403 || res.status === 404 ? 'denied' : 'other';
  const text = { expired: 'GitHub no acepta el token (¿ha caducado?).', limit: 'GitHub ha limitado las peticiones por un rato.', denied: 'El token no tiene permiso para ese repositorio.' }[kind] || `GitHub ha respondido con un error (${res.status}).`;
  return Object.assign(new Error(text), { kind, status: res.status });
};

// Un archivo: { bytes, sha } o null si no existe. ref: el commit del que se quiere (por omisión, el de ahora)
export async function getFile(token, repo, path, ref = null) {
  const res = await call(token, 'GET', `/repos/${OWNER}/${repo}/contents/${encodeURIComponent(path)}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`);
  if (res.status === 404) return null;
  if (!res.ok) throw failure(res);
  const info = await bodyOf(res, 'json');
  // (los de más de 1 MB no traen el contenido: se pide aparte, tal cual)
  if (!info.content && info.size) {
    const raw = await timedFetch(`${API}/repos/${OWNER}/${repo}/git/blobs/${info.sha}`, { headers: { Accept: 'application/vnd.github.raw+json', ...(token && { Authorization: `Bearer ${token}` }) }, cache: 'no-store' }, timeoutFor(info.size)).catch(e => { throw e?.timeout ? e : Object.assign(new Error('No hay conexión con GitHub.'), { kind: 'offline' }); });
    if (!raw.ok) throw failure(raw);
    return { bytes: new Uint8Array(await bodyOf(raw, 'arrayBuffer')), sha: info.sha };
  }
  const bin = atob((info.content || '').replace(/\n/g, ''));
  return { bytes: Uint8Array.from(bin, c => c.charCodeAt(0)), sha: info.sha };
}

// Las últimas versiones de un archivo, de la más nueva a la más vieja: [{ commit, at }] (at: cuándo se subió). Cada
// subida es un commit, así que el historial de git guarda las de antes aunque se sobrescriba
export async function fileHistory(token, repo, path, count = 30) {
  const res = await call(token, 'GET', `/repos/${OWNER}/${repo}/commits?path=${encodeURIComponent(path)}&per_page=${count}`);
  if (!res.ok) throw failure(res);
  return (await bodyOf(res, 'json')).map(c => ({ commit: c.sha, at: Date.parse(c.commit?.committer?.date || c.commit?.author?.date || '') || 0 }));
}

// Escribe un archivo (lo crea o lo sustituye). sha: el de la versión que se sustituye; si no se sabe (o ha
// cambiado), se pregunta. Devuelve el sha nuevo.
export async function putFile(token, repo, path, bytes, message, sha) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (sha === undefined || attempt) sha = (await getFile(token, repo, path))?.sha;
    const res = await call(token, 'PUT', `/repos/${OWNER}/${repo}/contents/${encodeURIComponent(path)}`, { message, content: toB64(bytes), ...(sha && { sha }) });
    if (res.ok) return (await bodyOf(res, 'json')).content.sha;
    if (res.status !== 409 && res.status !== 422) throw failure(res);
  }
  throw Object.assign(new Error('No se ha podido guardar en GitHub (el archivo ha cambiado mientras tanto).'), { kind: 'other' });
}

export async function deleteFile(token, repo, path) {
  const sha = (await getFile(token, repo, path))?.sha;
  if (!sha) return;
  const res = await call(token, 'DELETE', `/repos/${OWNER}/${repo}/contents/${encodeURIComponent(path)}`, { message: `Borra ${path}`, sha });
  if (!res.ok && res.status !== 404) throw failure(res);
}

// ¿Puede este token escribir en el repositorio?
export async function canWrite(token, repo) {
  const res = await call(token, 'GET', `/repos/${OWNER}/${repo}`);
  if (!res.ok) return false;
  const info = await bodyOf(res, 'json');
  return !!(info.permissions?.push || info.permissions?.admin);
}

// accounts.json, el más reciente: por la API (sin token o con el de admin) y, si GitHub no responde, el
// publicado junto a la página. Devuelve { data, sha } (data null si todavía no existe); lanza un error si no
// se puede saber.
export async function readAccounts(token = null) {
  try {
    const f = await getFile(token, GAME_REPO, 'accounts.json');
    return f ? { data: JSON.parse(new TextDecoder().decode(f.bytes)), sha: f.sha } : { data: null, sha: null };
  } catch {
    const res = await timedFetch(`accounts.json?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
    if (res?.ok) return { data: await bodyOf(res, 'json'), sha: undefined };
    throw new Error('No se ha podido leer la lista de cuentas. Prueba dentro de un rato.');
  }
}
