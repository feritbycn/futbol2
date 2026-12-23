// V4.3.206 — SUNUCUDA gerçek zamanlı oynanan klan maçının istemci oynatıcısı. Maç burada hesaplanmaz: sunucudan gelen oynanmış kareler ve olaylar gösterilir.
// Canlı taktik / oyuncu değişikliği sunucuya gider ve gerçek maçı değiştirir. Ekrandan çıkılsa da maç sunucuda sürer; üst çubuk ve bildirimler buradan beslenir.
import type { Frame, MatchEvent, Side } from '@fi/match-engine';
import { api } from './online';

export interface NetRef { warId: string; idx: number }
export interface NetHold { kind: 'half' | 'pause' | 'fx'; until: number }
const EMPTY = () => ({ possessionTicks: 0, shots: 0, onTarget: 0, corners: 0, fouls: 0, offsides: 0, xg: 0, passes: 0, yellow: 0, red: 0 });
/** Kare satırı: [adım, dakika, uzatma, ev, dep, topX, topY, toplu oyuncu sırası, (taraf, numara, x, y)×n] */
export function rowFrame(r: number[]): Frame {
  const players: Frame['players'] = []; for (let i = 8, k = 0; i + 3 < r.length; i += 4, k++) players.push({ id: `${r[i]}:${r[i + 1]}`, side: r[i] ? 'away' : 'home', num: r[i + 1], x: r[i + 2] / 1000, y: r[i + 3] / 1000, fit: 100, hasBall: k === r[7] });
  return { ball: { x: r[5] / 1000, y: r[6] / 1000 }, players, possession: players[r[7]]?.side || 'home' };
}
export class RemoteMatch {
  n = -1; min = 0; ext = 0; score: [number, number] = [0, 0]; done = false; acc = 0; prev: Frame; cur: Frame; evs: MatchEvent[] = [];
  buf: number[][] = []; pend: (MatchEvent & { n: number })[] = []; info: any = null; stats: any = { home: EMPTY(), away: EMPTY() }; subsLeft: any = { home: 0, away: 0 }; lineups: any[] = []; tactics: any = {};
  side: Side | null = null; rival = false; canCtl = false; auto = false; sp: 1 | 2 | 4 = 1; tps = 3; paused = false; hold: NetHold | null = null; skew = 0; srvDone = false; lost = false; ready = false; squad: any[] = [];
  private t = 0; private timer: any = null; private busy = false; private stopped = false; watchers = 0;
  constructor(public ref: NetRef, private onEv: (e: MatchEvent[]) => void, private bump: () => void) { this.prev = this.cur = { ball: { x: 0.5, y: 0.5 }, players: [], possession: 'home' }; }
  get displayMinute() { return this.ext ? `${this.min}+${this.ext}` : `${this.min}`; }
  snapshot() { return { stats: this.stats, subsLeft: this.subsLeft, lineups: this.lineups, tactics: this.tactics, score: this.score }; }
  get url() { return `/api/war/${encodeURIComponent(this.ref.warId)}/live/${this.ref.idx}`; }
  start() { void this.poll(); }
  stop() { this.stopped = true; clearTimeout(this.timer); }
  private plan() { clearTimeout(this.timer); if (this.stopped || this.srvDone) return; this.timer = setTimeout(() => void this.poll(), typeof document !== 'undefined' && document.hidden ? 10_000 : this.watchers > 0 ? 1100 : 3000); }
  async poll(): Promise<void> {
    if (this.busy || this.stopped) return; this.busy = true;
    try { const last = this.buf.length ? this.buf[this.buf.length - 1][0] : this.n; const r = await api<any>('GET', this.url + (last >= 0 ? `?since=${last}` : ''), undefined, undefined, { timeoutMs: 8000 });
      if (r.ok) { this.lost = false; this.take(r.data); } else if (r.status === 404) { this.srvDone = true; if (this.n < 0) this.lost = true; } else this.lost = true;
    } finally { this.busy = false; this.plan(); this.bump(); }
  }
  /** Sunucu yanıtını işler (test edilebilir saf birleştirme). */
  take(d: any) {
    if (d.live === false) { this.srvDone = true; if (d.score && !this.buf.length) { this.score = d.score; this.min = Math.max(this.min, 90); this.done = true; } return; }
    if (d.home) { this.info = { home: d.home, away: d.away }; this.squad = d.squad || []; }
    this.side = d.side; this.rival = !!d.rival; this.canCtl = !!d.canCtl; this.auto = !!d.auto; this.sp = d.sp; this.tps = d.tps; this.paused = !!d.paused; this.hold = d.hold; this.skew = d.now - Date.now(); if (d.snap) { this.stats = d.snap.stats; this.subsLeft = d.snap.subsLeft; this.lineups = d.snap.lineups; this.tactics = d.snap.tactics; }
    const last = this.buf.length ? this.buf[this.buf.length - 1][0] : this.n; const firstLoad = this.n < 0; for (const f of d.frames as number[][]) if (f[0] > last) this.buf.push(f); const seen = this.pend.length ? this.pend[this.pend.length - 1].n : this.n;
    if (firstLoad) { const from = this.buf[0]?.[0] ?? 0; const old = (d.events as any[]).filter((e) => e.n <= from); this.evs = old.slice().reverse().slice(0, 300); this.pend = (d.events as any[]).filter((e) => e.n > from); if (this.buf.length) { this.apply(this.buf.shift()!); this.prev = this.cur; } }
    else for (const e of d.events as any[]) if (e.n > seen && e.n > this.n) this.pend.push(e);
    this.ready = true; if (d.done) this.srvDone = true; if (this.srvDone && !this.buf.length) this.done = true;
  }
  private apply(f: number[]) { this.prev = this.cur; this.cur = rowFrame(f); this.n = f[0]; this.min = f[1]; this.ext = f[2]; this.score = [f[3], f[4]]; }
  /** Oynatma: kareler sunucu temposunda gösterilir; geride kalınırsa hızla yakalanır. */
  pump(now = Date.now()) {
    if (this.done || this.n < 0) return; const dt = this.t ? Math.min(1, Math.max(0, (now - this.t) / 1000)) : 0; this.t = now; const rate = this.tps * this.sp; const out: MatchEvent[] = []; let quiet = false;
    if (this.buf.length > rate * 12) { quiet = true; while (this.buf.length > rate * 2) { this.apply(this.buf.shift()!); this.due(out); } }
    this.acc += dt * rate * (this.buf.length > rate * 4 || this.srvDone ? 1.6 : this.buf.length < rate ? 0.85 : 1);
    while (this.acc >= 1 && this.buf.length) { this.acc -= 1; this.apply(this.buf.shift()!); this.due(out); }
    if (!this.buf.length) this.acc = Math.min(this.acc, 1); if (this.srvDone && !this.buf.length) { this.due(out, true); this.done = true; }
    if (out.length) { this.evs = [...out.slice().reverse(), ...this.evs].slice(0, 300); if (!quiet) this.onEv(out); this.bump(); } else if (this.done) this.bump();
  }
  private due(out: MatchEvent[], all = false) { while (this.pend.length && (all || this.pend[0].n <= this.n)) out.push(this.pend.shift()!); }
  async act(a: any): Promise<{ ok: boolean; error?: string }> { const r = await api<any>('POST', this.url, a, undefined, { timeoutMs: 8000 }); clearTimeout(this.timer); if (r.ok) await this.poll(); else this.plan(); return { ok: r.ok, error: r.data?.error || (r.ok ? undefined : 'network') }; }
}
