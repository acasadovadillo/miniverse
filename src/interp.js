// Where something another game moves is drawn: a small buffer of its last positions, each with its time, drawn DELAY ms in
// the past, so between two messages it goes on a straight line from one to the next and never pulses as messages
// arrive unevenly (the relay, the encryption queue, a busy frame). Past the newest one it goes on at its last speed, at
// most EXTRA ms; farther from the last one than SNAP plus what VMAX covers in the time between them (at most RUN ms), it is
// put there at once (a teleport, a respawn; a gallop with a late message is not one). The roadmap's phase
// 0 (docs/auditoria-ampliacion.md b.5); the remote players (live.js RemotePlayer) and, later, the vehicles use it.
//   - Times: the sender stamps each message with its own clock (ts, ms); here they become this game's clock with the
//     smallest delay seen (off), which follows a slow drift. Without ts the arrival time is used, spread MINDT apart (a
//     game from before sends none: live.js then draws that player with the lerp of before, smoother than arrival times).
//   - A pause in the messages (someone standing still sends one a second): the last place is held until one message
//     interval before the new one, so the first step after standing does not crawl over the whole pause. Only after
//     standing: the last two within STILL m, or the new one much slower from the last than the last came (under SLOWER of
//     that speed: it stopped short there and sent once, then moved on). A moving sender whose messages paused goes on along
//     the line (held, it stood still and then rushed, after going back from where it had been drawn ahead).
//   - Pure: no game, no three. ?interp=0 (opciones.js): the remote players as before (the lerp towards the last message).
export const INTERP = { DELAY: 100, EXTRA: 250, SNAP: 4, VMAX: 15, RUN: 1000, GAP: 300, STILL: 0.05, SLOWER: 0.5, STEP: 100, MINDT: 50, KEEP: 12, DRIFT: 0.002, JUMP: 5000 };

export class Track {
  constructor(o = {}) { this.o = { ...INTERP, ...o }; this.s = []; this.off = undefined; }
  clear() { this.s.length = 0; }
  get last() { return this.s[this.s.length - 1] || null; }
  // A new position (x, y, z), arrived at `at` (this game's ms), stamped ts by its sender (or undefined). true: it was put there at once
  push(x, y, z = 0, at = performance.now(), ts) {
    const o = this.o, s = this.s;
    let t = at;
    if (Number.isFinite(ts)) {
      const d = at - ts;
      if (this.off === undefined || d < this.off || Math.abs(d - this.off) > o.JUMP) this.off = d;   // (the quickest message seen; a sender that reloaded starts again)
      else this.off += (d - this.off) * o.DRIFT;
      t = ts + this.off;
    }
    const L = this.last;
    if (L && Number.isFinite(ts) && Number.isFinite(L.ts) && ts <= L.ts) return false;   // (older than the newest, overtaken on the way: dropped)
    // (a teleport: farther than anybody goes in the time since the last one, m/s VMAX; before, a fixed SNAP cleared the buffer
    // at a gallop with a message 0.4 s late, and the rider jumped and stood still DELAY ms)
    if (L && Math.hypot(x - L.x, y - L.y) > o.SNAP + o.VMAX * Math.min(Math.max(t - L.t, 0), o.RUN) / 1000) { s.length = 0; s.push({ t, x, y, z, ts }); return true; }
    if (L && t <= L.t) t = L.t + 1;   // (a quicker message than any before moves the clock: always after)
    // (without ts, two that arrive together were sent a message apart: spread, or the step between them would be a leap)
    if (L && !Number.isFinite(ts) && t - L.t < o.MINDT) t = L.t + o.MINDT;
    const P = s[s.length - 2];
    if (L && t - L.t > o.GAP) {
      const came = P ? Math.hypot(L.x - P.x, L.y - P.y) : 0;
      if (!P || came < o.STILL || (L.t > P.t && Math.hypot(x - L.x, y - L.y) / (t - L.t) < o.SLOWER * came / (L.t - P.t))) s.push({ t: t - o.STEP, x: L.x, y: L.y, z: L.z, ts: L.ts });
    }
    s.push({ t, x, y, z, ts });
    if (s.length > o.KEEP) s.splice(0, s.length - o.KEEP);
    return !L;
  }
  // Where it is drawn at `now` (this game's ms): [x, y, z], into out; null with nothing yet
  sample(now = performance.now(), out = [0, 0, 0]) {
    const s = this.s, n = s.length, o = this.o;
    if (!n) return null;
    const rt = now - o.DELAY;
    if (n === 1 || rt <= s[0].t) { const a = rt <= s[0].t ? s[0] : s[n - 1]; out[0] = a.x; out[1] = a.y; out[2] = a.z; return out; }
    const L = s[n - 1];
    if (rt >= L.t) {
      // (past the newest: on at its last speed, a little; a pair far apart in time is a stop, not a speed)
      let j = n - 2;
      while (j > 0 && L.t - s[j].t < o.MINDT) j--;   // (the speed over at least MINDT ms: two close ones would make a leap of it)
      const P = s[j], dt = L.t - P.t, e = Math.min(rt - L.t, o.EXTRA), k = dt >= o.MINDT && dt <= o.GAP ? e / dt : 0;
      out[0] = L.x + (L.x - P.x) * k; out[1] = L.y + (L.y - P.y) * k; out[2] = L.z + (L.z - P.z) * k;
      return out;
    }
    let i = n - 2;
    while (i > 0 && s[i].t > rt) i--;
    const a = s[i], b = s[i + 1], f = (rt - a.t) / (b.t - a.t);
    out[0] = a.x + (b.x - a.x) * f; out[1] = a.y + (b.y - a.y) * f; out[2] = a.z + (b.z - a.z) * f;
    return out;
  }
}
