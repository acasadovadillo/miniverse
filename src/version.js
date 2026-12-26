// The game's version. Each publish bumps miniverse-version in index.html (2026-11-11.3: the day and the time of that
// day). The games tell it to each other on connecting (live.js's hi greeting, and to the server, in ident and pase):
// the one with the old one does not get in to touch the world with old code and is asked to reload the page. And a tab
// open for a long time checks the published version now and then (checkPublished), to warn even if there is nobody
// else.
export const GAME_VERSION = (typeof document !== 'undefined' && document.querySelector('meta[name="miniverse-version"]')?.content) || '';

// The numbers of a version, to compare them: '2026-11-11.3' → [2026, 11, 11, 3]
const parts = v => (typeof v === 'string' ? v.match(/\d+/g) || [] : []).map(Number);
// <0 if a is older than b, 0 if they are the same and >0 if it is newer. Without a version (a game from before it
// was sent, or what is not known): older than any (multijugador.py compares the same way: see version_key)
export function compareVersions(a, b) {
  const x = parts(a), y = parts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? -1) - (y[i] ?? -1);
    if (d) return d;
  }
  return 0;
}

// The version published now: that of the index.html this page comes from, requested without cache (GitHub Pages keeps
// copies 10 minutes: with a new address each time, it really requests it). null if it is not known (no connection, a
// failure)
export async function publishedVersion(timeout = 6000) {
  if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return null;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), timeout);
  try {
    const res = await fetch(new URL(`index.html?version=${Date.now()}`, document.baseURI), { cache: 'no-store', signal: stop.signal });
    if (!res.ok) return null;
    return (await res.text()).match(/<meta name="miniverse-version" content="([^"]+)"/)?.[1] || null;
  } catch { return null; } finally { clearTimeout(timer); }
}
// Is there a newer one published than this? Returns its version, or null
export async function checkPublished() {
  const v = await publishedVersion();
  return v && compareVersions(v, GAME_VERSION) > 0 ? v : null;
}
