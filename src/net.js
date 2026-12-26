// Playing together live: the connection with the server (multijugador.py, on the admin's computer), which
// shares out the messages among those connected. The game's things go encrypted with the world key
// (AES-GCM), so the server only sees whom each message goes to. Only the notices needed before having
// the key go unencrypted (asking the admin for it and them saying it is done).
import { toB64, fromB64 } from './vault.js';
import { t } from './i18n.js';

const RETRY_MS = 3000;   // if it is cut off, it tries again every so often

async function sealMsg(key, msg) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(msg))));
  const out = new Uint8Array(12 + body.length);
  out.set(iv); out.set(body, 12);
  return toB64(out);
}
async function openMsg(key, d) {
  try {
    const b = fromB64(d);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12))));
  } catch { return null; }
}

// on: { up(), down(), join(conn), leave(conn), msg(conn, msg), plain(conn, p), bad(conn), ops(list), server(m) }.
// Each connection has a number (conn), which the server gives. ops: the op users, which are given in the server's
// terminal (/op); null if the server is older and does not carry them. server: what the server itself sends from its
// terminal (kicked: it has kicked you out, and it does not try again; say: a notice; save: save now; stop: it is
// closing; need: it lacks the keys for the server's world, and only asks for them from whoever is on its same
// computer). need: whether on entering it already lacked them.
export class Net {
  constructor(url, key, on) {
    Object.assign(this, { url, key, on, ws: null, me: null, peers: new Set(), wanted: false });
    this.out = this.in = Promise.resolve();   // (encrypting and decrypting go in order)
  }
  get ready() { return this.me !== null && this.ws?.readyState === 1; }
  // Connects and, if it is cut off, tries again until close(). It resolves on entering (or fails if it takes too long).
  open(timeout = 8000) {
    this.wanted = true;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.entered = null; reject(new Error(t('net.no_answer'))); }, timeout);
      this.entered = () => { clearTimeout(timer); resolve(); };
      this.dial();
    });
  }
  dial() {
    let ws;
    try { ws = new WebSocket(this.url); } catch { this.retry(); return; }
    this.ws = ws;
    ws.onmessage = e => this.receive(e.data);
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null; this.me = null; this.peers.clear();
      this.on.down?.();
      this.retry();
    };
  }
  retry() { if (this.wanted) setTimeout(() => { if (this.wanted && !this.ws) this.dial(); }, RETRY_MS); }
  close() {
    this.wanted = false;
    const ws = this.ws;
    this.ws = null; this.me = null; this.peers.clear();
    ws?.close();
  }

  receive(raw) {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'you') { this.me = m.id; this.peers = new Set(m.peers); this.need = !!m.need; this.on.ops?.(m.ops ?? null); this.on.welcome?.(m); this.on.up?.(); this.entered?.(); this.entered = null; }
    else if (m.t === 'need') { this.need = true; this.on.server?.(m); }
    else if (m.t === 'secretos') this.on.server?.(m);   // (to the server's world: its keys)
    // (which are the connections of the server's world; whether the world is saved; the time to kick out whoever does
    // not move; and, to the server's world, a terminal command, to say how it is going or to save so as to open it with
    // the new code: /update, or to open a backup of the world: /restore, or make a named one: /backup), and notices from
    // the server (notice: that the server's token is about to expire)
    else if (['servers', 'autosave', 'idle', 'cmd', 'tps', 'restart', 'restore', 'keep', 'notice'].includes(m.t)) this.on.server?.(m);
    else if (m.t === 'ops') this.on.ops?.(m.ops);
    else if (m.t === 'kicked' || m.t === 'say' || m.t === 'save' || m.t === 'stop' || m.t === 'tp') { if (m.t === 'kicked' || m.t === 'stop') this.wanted = false; this.on.server?.(m); }
    else if (m.t === 'join') { this.peers.add(m.id); this.on.join?.(m.id); }
    else if (m.t === 'leave') { this.peers.delete(m.id); this.on.leave?.(m.id); }
    else if (m.t === 'msg') {
      if (m.p) this.on.plain?.(m.from, m.p);
      if (m.d && this.key) {
        const key = this.key;
        this.in = this.in.then(async () => { const msg = await openMsg(key, m.d); if (msg) this.on.msg?.(m.from, msg); else this.on.bad?.(m.from); });
      }
    }
  }
  // A game message, encrypted: to one connection (to) or to all the others
  send(msg, to = null) {
    if (!this.ready || !this.key) return;
    const key = this.key, ws = this.ws;
    this.out = this.out.then(async () => { const d = await sealMsg(key, msg); if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'msg', to, d })); }).catch(() => {});
  }
  // An unencrypted notice
  sendPlain(p, to = null) { if (this.ready) this.ws.send(JSON.stringify({ t: 'msg', to, p })); }
  // To the server itself (not to the others): which account this game belongs to, a backup of the world (already
  // encrypted) or, from the admin on the same computer, the keys for the server's world
  sendServer(m) { if (this.ready) this.ws.send(JSON.stringify(m)); }
}
