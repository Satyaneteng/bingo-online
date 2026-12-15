/* Bingo Online game server — Cloudflare Worker + one Durable Object per room.
 *
 * Every phone opens a WebSocket to /room/<CODE>. The room object runs the game:
 * players, turns, called numbers, the 20 s turn timer, win checking with tie-break,
 * chat relay and saving. It speaks the same messages the old host phone used, so the
 * website needs only a thin adapter. Voice calls still go directly between phones.
 *
 * Free-plan friendly:
 *  - "ping" is answered by Cloudflare's auto-response, which does not wake the room
 *    and does not count as a request.
 *  - The room sleeps (hibernates) between messages; one alarm drives the turn timer
 *    and the offline check.
 *  - An empty room is deleted after 3 hours.
 */
import { DurableObject } from "cloudflare:workers";

const TURN_MS = 20000, NEED = 5, STALE_MS = 16000, OFF_GRACE_MS = 15000, HOST_GRACE_MS = 30000, EMPTY_TTL_MS = 3 * 3600 * 1000;
const CODE_RE = /^[A-Z0-9]{5}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response(JSON.stringify({ ok: true, game: "bingo-online" }), {
        headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
      });
    }
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]{5})$/);
    if (!m) return new Response("Not found", { status: 404 });
    if (req.headers.get("Upgrade") !== "websocket") return new Response("Expected WebSocket", { status: 426 });
    const code = m[1].toUpperCase();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    return stub.fetch(new Request(url.origin + "/ws?code=" + code, req));
  }
};

function linesOn(nums, n, set) {
  let c = 0; const at = (r, k) => set.has(nums[r * n + k]);
  for (let r = 0; r < n; r++) { let ok = true; for (let k = 0; k < n; k++) if (!at(r, k)) { ok = false; break } if (ok) c++ }
  for (let k = 0; k < n; k++) { let ok = true; for (let r = 0; r < n; r++) if (!at(r, k)) { ok = false; break } if (ok) c++ }
  let d1 = true, d2 = true; for (let i = 0; i < n; i++) { if (!at(i, i)) d1 = false; if (!at(i, n - 1 - i)) d2 = false }
  return c + (d1 ? 1 : 0) + (d2 ? 1 : 0);
}
const clip = (s, n) => String(s == null ? "" : s).slice(0, n);

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.S = null; this.loaded = false;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'));
  }
  async load() { if (!this.loaded) { this.S = (await this.ctx.storage.get("S")) || null; this.loaded = true } }

  async fetch(req) {
    const code = new URL(req.url).searchParams.get("code");
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ tok: null, code, at: Date.now() });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /* ---------- helpers ---------- */
  socks() { return this.ctx.getWebSockets() }
  att(ws) { try { return ws.deserializeAttachment() || {} } catch (e) { return {} } }
  sockOf(tok) { return this.socks().filter(w => this.att(w).tok === tok) }
  online(tok) { return this.sockOf(tok).length > 0 }
  send(ws, m) { try { ws.send(JSON.stringify(m)) } catch (e) {} }
  sendAll(m, exceptTok) { const s = JSON.stringify(m); for (const w of this.socks()) { const a = this.att(w); if (a.tok && a.tok !== exceptTok) try { w.send(s) } catch (e) {} } }
  sys(text, exceptTok) { this.sendAll({ t: "sys", text }, exceptTok) }
  turnLeft() { const S = this.S; return S && S.status === "playing" ? Math.max(0, TURN_MS - (Date.now() - (S.turnAt || Date.now()))) : 0 }
  current() { const S = this.S; return S.order.length ? S.order[S.turn % S.order.length] : null }
  view() {
    const S = this.S;
    return {
      seq: S.seq || 0, tl: this.turnLeft(), tie: S.tie || null, code: S.code, size: S.size, status: S.status, order: S.order,
      turn: S.turn, calls: S.calls, last: S.last, winners: S.winners, round: S.round, voice: S.voice, host: S.host, srv: 1,
      players: Object.values(S.players).filter(p => !p.left).sort((a, b) => a.joined - b.joined).map(p => ({
        tok: p.tok, name: p.name, lines: p.lines || 0, pid: p.pid || "", online: this.online(p.tok), joined: p.joined,
        hb: !!(p.board && p.board.r === S.round)
      }))
    };
  }
  async broadcast() {
    const S = this.S;
    const tk = S.round + "|" + S.turn + "|" + S.calls.length + "|" + S.status;
    if (tk !== S.turnKey) { S.turnKey = tk; S.turnAt = Date.now() }
    S.seq = Math.max((S.seq || 0) + 1, Date.now()); S.active = Date.now();
    await this.ctx.storage.put("S", S);
    this.sendAll({ t: "state", s: this.view() });
    await this.plan();
  }
  /* a normal call while the game goes on: send only what changed (about 10x smaller than the full state) */
  async callDone(prevSeq, before) {
    const S = this.S;
    if (S.status !== "playing") return this.broadcast();
    const tk = S.round + "|" + S.turn + "|" + S.calls.length + "|" + S.status;
    if (tk !== S.turnKey) { S.turnKey = tk; S.turnAt = Date.now() }
    S.seq = Math.max((S.seq || 0) + 1, Date.now()); S.active = Date.now();
    await this.ctx.storage.put("S", S);
    const ln = {}; let any = false;
    for (const t in S.players) { const v = S.players[t].lines || 0; if (v !== before[t]) { ln[t] = v; any = true } }
    const last = S.last, d = { t: "d", q: prevSeq, seq: S.seq, n: last.n, by: last.by, turn: S.turn, tl: this.turnLeft() };
    if (last.auto) d.a = 1; if (any) d.ln = ln;
    this.sendAll(d);
    await this.plan();
  }
  linesNow() { const o = {}; for (const t in this.S.players) o[t] = this.S.players[t].lines || 0; return o }
  async plan() {
    const S = this.S, now = Date.now();
    let at;
    if (!this.socks().length) at = now + EMPTY_TTL_MS;
    else if (S && S.status === "playing") at = Math.min((S.turnAt || now) + TURN_MS, now + 8000);
    else at = now + 10000;
    if (S) for (const t in S.players) { const p = S.players[t]; if (p.off > 1 && !p.left && !this.online(t) && now - p.off <= OFF_GRACE_MS) at = Math.min(at, p.off + OFF_GRACE_MS + 300) }
    const cur = await this.ctx.storage.getAlarm();
    if (cur == null || Math.abs(cur - at) > 500) await this.ctx.storage.setAlarm(Math.max(at, now + 200));
  }
  advance() {
    const S = this.S, n = S.order.length; if (!n) return; S.turn++;
    for (let i = 0; i < n; i++) { if (!this.gone(S.order[S.turn % n])) return; S.turn++ }
  }
  checkWins() {
    const S = this.S; if (S.status !== "playing") return;
    const set = new Set(S.calls), W = [];
    S.order.forEach(t => { const p = S.players[t]; if (p && !p.left && p.board && p.board.r === S.round) { p.lines = linesOn(p.board.nums, S.size, set); if (p.lines >= NEED) W.push(t) } });
    if (!W.length) return;
    /* tie-break: the caller of the winning number wins; otherwise the next winner in turn order after the caller */
    const by = S.last && S.last.by; let w = W[0], why = "only";
    if (W.length > 1) {
      if (W.includes(by)) { w = by; why = "caller" }
      else { const n = S.order.length, i0 = Math.max(0, S.order.indexOf(by)); for (let k = 1; k <= n; k++) { const t = S.order[(i0 + k) % n]; if (W.includes(t)) { w = t; break } } why = "next" }
    }
    S.status = "done"; S.winners = { [w]: S.calls.length }; S.tie = W.length > 1 ? { also: W.filter(t => t !== w), why } : null;
  }
  pickHost() {
    const S = this.S;
    const c = Object.values(S.players).filter(p => !p.left && this.online(p.tok)).sort((a, b) => a.joined - b.joined)[0];
    if (c && c.tok !== S.host) { S.host = c.tok; S.hostOff = 0; this.sys(c.name + " is now the host") ; return true }
    return false;
  }
  /* a player's last connection went away */
  /* a player's connection went away. A short network blip (phone switching towers, Wi-Fi hiccup) must not
     cost them their turn or their place in the call: they keep both for OFF_GRACE_MS. "hard" = they really left. */
  dropTok(tok, hard, at) {
    const S = this.S; if (!S || !tok || this.online(tok)) return false;
    const p = S.players[tok]; if (p && !p.off) p.off = at || Date.now();
    if (hard) { S.voice = S.voice.filter(t => t !== tok); if (S.status === "playing" && this.current() === tok) this.advance() }
    if (tok === S.host && !S.hostOff) S.hostOff = Date.now();
    return true;
  }
  /* offline for longer than the grace period (or left) */
  gone(tok) { const p = this.S.players[tok]; return !p || p.left || (!this.online(tok) && Date.now() - (p.off || 0) > OFF_GRACE_MS) }

  /* ---------- events ---------- */
  async webSocketMessage(ws, raw) {
    await this.load();
    if (typeof raw !== "string" || raw.length > 8000) return;
    let m; try { m = JSON.parse(raw) } catch (e) { return }
    if (!m || typeof m.t !== "string") return;
    const a = this.att(ws);
    if (m.t === "join") return this.onJoin(ws, a, m);
    const S = this.S; if (!S || !a.tok) return;
    const tok = a.tok, p = S.players[tok]; if (!p) return;
    if (m.t !== "sync" && m.t !== "chk") { a.seen = Date.now(); ws.serializeAttachment(a) }
    const isHost = S.host === tok;
    switch (m.t) {
      case "sync": this.send(ws, { t: "state", s: this.view() }); return;
      case "chk": if (+m.q !== S.seq) this.send(ws, { t: "state", s: this.view() }); return;
      case "ping": this.send(ws, { t: "pong" }); return;
      case "pid": p.pid = clip(m.pid, 80); return this.broadcast();
      case "call": {
        const n = +m.n;
        if (S.status !== "playing" || this.current() !== tok || !(n >= 1 && n <= S.size * S.size) || S.calls.includes(n)) return;
        const q = S.seq, before = this.linesNow();
        S.calls.push(n); S.last = { n, by: tok }; this.advance(); this.checkWins(); return this.callDone(q, before);
      }
      case "lines": { const v = Math.max(0, Math.min(99, +m.n || 0)); if (!(p.board && p.board.r === S.round) && v !== p.lines) { p.lines = v; return this.broadcast() } return }
      case "bingo": {
        const cc = +m.cc; if (cc !== S.calls.length || !S.order.includes(tok)) return;
        if (p.board && p.board.r === S.round) return; /* the server checks this board itself */
        if (S.status === "playing") { S.status = "done"; S.winners = { [tok]: cc }; S.tie = null; return this.broadcast() }
        return;
      }
      case "board": {
        const nums = Array.isArray(m.nums) ? m.nums.map(Number) : [], sz = S.size * S.size;
        if (m.r === S.round && nums.length === sz && new Set(nums).size === sz && nums.every(x => x >= 1 && x <= sz)) {
          p.board = { r: S.round, nums }; this.checkWins(); return this.broadcast();
        }
        return;
      }
      case "chat": { const text = clip(m.text, 200).trim(); if (text) this.sendAll({ t: "chat", from: tok, name: p.name, text }); return }
      case "voice": S.voice = S.voice.filter(t => t !== tok); if (m.on) S.voice.push(tok); return this.broadcast();
      case "bye": try { ws.serializeAttachment({ tok: null }); ws.close(1000, "bye") } catch (e) {} this.dropTok(tok); return this.broadcast();
      case "leave": {
        p.left = true; for (const w of this.sockOf(tok)) try { w.close(1000, "left") } catch (e) {}
        this.dropTok(tok, true); this.sys(p.name + " left");
        if (tok === S.host) this.pickHost();
        return this.broadcast();
      }
      case "size": { const n = +m.n; if (isHost && S.status !== "playing" && n >= 5 && n <= 10) { S.size = n; return this.broadcast() } return }
      case "start": {
        if (!isHost) return;
        if (+m.size >= 5 && +m.size <= 10 && S.status !== "playing") S.size = +m.size;
        const live = Object.values(S.players).filter(q => !q.left && this.online(q.tok)).sort((x, y) => x.joined - y.joined);
        if (live.length < 2) return;
        Object.values(S.players).forEach(q => { q.lines = 0 });
        S.order = live.map(q => q.tok); S.turn = Math.floor(Math.random() * S.order.length); S.calls = []; S.tie = null; S.winners = null; S.last = null;
        S.status = "playing"; S.round++;
        return this.broadcast();
      }
      case "skip": if (isHost && S.status === "playing") { this.advance(); return this.broadcast() } return;
      case "kick": {
        const t = clip(m.tok, 40), q = S.players[t];
        if (!isHost || !q || t === tok || this.online(t)) return;
        const n = S.order.length, idx = S.order.indexOf(t), cu = this.current();
        q.left = true; S.voice = S.voice.filter(x => x !== t);
        if (idx >= 0) {
          S.order = S.order.filter(x => x !== t);
          if (S.order.length) { if (cu === t) { S.turn = idx - 1 + S.order.length; this.advance() } else S.turn = Math.max(0, S.order.indexOf(cu)) } else S.turn = 0;
        }
        this.sys(q.name + " was removed");
        return this.broadcast();
      }
    }
  }

  async onJoin(ws, a, m) {
    const tok = clip(m.tok, 40); if (!tok) return;
    const name = clip(m.name || "Player", 20) || "Player";
    if (!this.S) {
      if (!m.create) { this.send(ws, { t: "nf" }); try { ws.close(4004, "no room") } catch (e) {} return }
      const size = +m.size >= 5 && +m.size <= 10 ? +m.size : 5;
      this.S = { code: a.code, size, status: "lobby", order: [], turn: 0, calls: [], last: null, winners: null, round: 0, voice: [], seq: 0, tie: null, host: tok, players: {}, created: Date.now() };
    } else if (m.create && this.S.host !== tok && !this.S.players[tok]) {
      this.send(ws, { t: "taken" }); try { ws.close(4009, "taken") } catch (e) {} return;
    }
    const S = this.S;
    /* one live connection per player: close an older one */
    for (const w of this.sockOf(tok)) if (w !== ws) { try { w.serializeAttachment({ tok: null }); w.close(4000, "replaced") } catch (e) {} }
    const isNew = !S.players[tok] || S.players[tok].left;
    const p = S.players[tok] || { tok, joined: Date.now(), lines: 0 };
    p.name = name; p.pid = clip(m.pid, 80) || p.pid || ""; p.left = false; p.off = 0; S.players[tok] = p;
    a.tok = tok; a.seen = Date.now(); ws.serializeAttachment(a);
    if (tok === S.host) S.hostOff = 0;
    else if (S.hostOff && !this.online(S.host) && Date.now() - S.hostOff > HOST_GRACE_MS) this.pickHost();
    if (isNew) this.sys(name + " joined", tok);
    await this.broadcast();
  }

  async webSocketClose(ws, code, reason) { const a = this.att(ws); if (a.tok) console.log(JSON.stringify({ ev: "close", room: a.code, tok: String(a.tok).slice(0, 6), code, reason: String(reason || "").slice(0, 30), mins: Math.round((Date.now() - (a.at || 0)) / 60000) })); await this.closed(ws) }
  async webSocketError(ws) { const a = this.att(ws); if (a.tok) console.log(JSON.stringify({ ev: "error", room: a.code, tok: String(a.tok).slice(0, 6) })); await this.closed(ws) }
  async closed(ws) {
    await this.load();
    const a = this.att(ws); if (!this.S || !a.tok) return;
    try { ws.serializeAttachment({ tok: null }) } catch (e) {}
    if (this.dropTok(a.tok)) await this.broadcast(); else await this.plan();
  }

  async alarm() {
    await this.load();
    const S = this.S, now = Date.now();
    if (!S) return;
    if (!this.socks().length) {
      if (now - (S.active || 0) >= EMPTY_TTL_MS - 1000) { await this.ctx.storage.deleteAll(); this.S = null; return }
      return this.plan();
    }
    let changed = false;
    /* phones that stopped answering (screen off, lost signal) */
    for (const w of this.socks()) {
      const a = this.att(w); if (!a.tok) continue;
      let ts = 0; try { const d = this.ctx.getWebSocketAutoResponseTimestamp(w); ts = d ? d.getTime() : 0 } catch (e) {}
      const last = Math.max(ts, a.seen || 0, a.at || 0);
      if (now - last > STALE_MS) { console.log(JSON.stringify({ ev: "timeout", room: a.code, tok: String(a.tok).slice(0, 6), silentSec: Math.round((now - last) / 1000) })); try { w.serializeAttachment({ tok: null }); w.close(4008, "timeout") } catch (e) {} if (this.dropTok(a.tok, false, last)) changed = true }
    }
    /* offline longer than the grace period: leave the call, and lose the turn if it is theirs */
    for (const t of [...S.voice]) if (this.gone(t)) { S.voice = S.voice.filter(x => x !== t); changed = true }
    if (S.status === "playing" && S.order.length && this.gone(this.current())) { this.advance(); changed = true }
    /* host offline for a while: hand the host role to the next player */
    if (S.host && !this.online(S.host)) {
      if (!S.hostOff) { S.hostOff = now; if (!changed) await this.ctx.storage.put("S", S) }
      if (now - S.hostOff > HOST_GRACE_MS && this.pickHost()) changed = true;
    }
    /* turn timer: call a random number for a player who ran out of time */
    if (S.status === "playing" && S.order.length && now - (S.turnAt || now) >= TURN_MS) {
      const cu = this.current(), left = [];
      for (let n = 1; n <= S.size * S.size; n++) if (!S.calls.includes(n)) left.push(n);
      if (left.length) {
        const n = left[Math.floor(Math.random() * left.length)], q = S.seq, before = this.linesNow();
        S.calls.push(n); S.last = { n, by: cu, auto: 1 }; this.advance(); this.checkWins();
        if (!changed) return this.callDone(q, before);
        changed = true;
      }
    }
    if (changed) await this.broadcast(); else await this.plan();
  }
}
