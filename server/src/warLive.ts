// V4.3.206 — Canlı klan maçı (SUNUCU OTORİTER). Maç başlatılınca sonuç hesaplanmaz; motor sunucu saatine göre gerçek zamanlı ilerler,
// canlı taktik / oyuncu değişikliği aynı motora işlenir ve GERÇEK sonucu değiştirir. Sonuç yalnız maç bitince oluşur.
// Kalıcılık: yapılandırma + adım numaralı komutlar + saat. Sunucu yeniden başlarsa aynı maç aynı yerden sürer.
// İstemciye tohum (seed) ve rakip özellikleri GÖNDERİLMEZ; yalnız oynanmış kareler ve olaylar gider (gelecek önceden hesaplanamaz).
import * as S from '@fi/shared';
import { StepRunner, type Command, type MatchConfig, type MatchEvent, type Side, type StepCmd } from '@fi/match-engine';
import type { Store } from './store';

/** Elle başlatılan maç kariyer maçıyla aynı tempoda (900 adım ≈ 5 dk); sistemin başlattığı maç ≈ 2 dk. */
export const LIVE_TPS = 3, AUTO_TPS = 7.5;
export const HOLD_MS: Record<string, number> = { halftime: 15_000, goal: 2_000, penaltyScored: 2_000, varReview: 2_500 };
export const PAUSE_MAX_MS = 120_000; const RING = 700, MAX_CMDS = 80;
export interface LiveRef { idx: number; at: number; auto: boolean; by?: number }
export interface LiveDoc { v: 1; war: string; idx: number; ua: number; ub: number; na: string; nb: string; auto: boolean; at: number; tps: number; sp: 1 | 2 | 4; clk: { at: number; n: number }; hold?: 'half' | 'pause' | 'fx' | 'prep' | 'tmo'; paused?: boolean; pausedMs: number; cmds: StepCmd[]; ended?: boolean; /** V4.3.260 (arena): devre arası bekleme süresi */ halfMs?: number }
export interface Rt { doc: LiveDoc; cfg: MatchConfig; run: StepRunner; frames: number[][]; evs: (MatchEvent & { n: number })[]; /** V4.3.260: bu adıma kadar kararlar komut kaydından gelir */ from?: number; dirty?: boolean }
export type LiveAct = { act: 'cmd'; cmd: Command } | { act: 'speed'; sp: 1 | 2 | 4 } | { act: 'pause'; on: boolean } | { act: 'continue' } | { act: 'skip' };

const VALS: Record<string, readonly unknown[]> = { mentality: ['veryDefensive', 'defensive', 'balanced', 'attacking', 'veryAttacking'], passing: ['short', 'mixed', 'long', 'direct'], attackSide: ['left', 'right', 'center', 'both', 'free'], press: ['low', 'normal', 'high', 'full'], defLine: ['deep', 'balanced', 'high'], tempo: ['slow', 'normal', 'fast'], possession: ['low', 'normal', 'high'], marking: ['zonal', 'man'], tackling: ['aggressive', 'careful'] };
/** İstemciden gelen komutu doğrular: yalnız izinli tür ve değerler motora ulaşır. */
export function cleanCmd(c: any): Command | null {
  if (!c || typeof c !== 'object') return null;
  if (c.type === 'calm' || c.type === 'encourage') return { type: c.type };
  if (c.type === 'formation') return typeof c.id === 'string' && S.FORMATIONS.some((f) => f.id === c.id) ? { type: 'formation', id: c.id } : null;
  if (c.type === 'sub') return typeof c.outId === 'string' && typeof c.inId === 'string' && c.outId.length < 60 && c.inId.length < 60 ? { type: 'sub', outId: c.outId, inId: c.inId } : null;
  if (c.type === 'tactics') { if (!c.patch || typeof c.patch !== 'object') return null; const p: any = {}; for (const [k, v] of Object.entries(c.patch)) { if (!Object.prototype.hasOwnProperty.call(S.DEFAULT_TACTICS, k)) return null; if (VALS[k] ? !VALS[k].includes(v) : typeof v !== 'boolean') return null; p[k] = v; } return Object.keys(p).length ? { type: 'tactics', patch: p } : null; }
  return null;
}
const q3 = (x: number) => Math.round(x * 1000);

export class WarLives {
  private rt = new Map<string, Promise<Rt | null>>();
  /** V4.3.260: her adımdan sonra çalışan karar vericisi (arena yapay zekâsı / asistan). Klan savaşında tanımsızdır; kabul edilen komutlar maç kaydına girer. */
  brain?: (r: Rt) => void;
  constructor(private store: Store, private now: () => number, private pre = 'warlm') {}
  private k(war: string, idx: number) { return `${this.pre}:${war}:${idx}`; }
  async start(d0: Omit<LiveDoc, 'v' | 'clk' | 'sp' | 'pausedMs' | 'cmds' | 'tps' | 'at'> & { tps?: number; /** V4.3.262 (arena): başlamadan önce hazırlık süresi */ prepMs?: number }, cfg: MatchConfig): Promise<LiveDoc> {
    const at = this.now(); const { prepMs, ...d } = d0; const doc: LiveDoc = { v: 1, ...d, at, tps: d.tps ?? (d.auto ? AUTO_TPS : LIVE_TPS), sp: 1, clk: { at: at + (prepMs || 0), n: 0 }, pausedMs: 0, cmds: [], ...(prepMs ? { hold: 'prep' as const } : {}) };
    await this.store.kvPut(`${this.k(d.war, d.idx)}:cfg`, cfg); await this.store.kvPut(this.k(d.war, d.idx), doc); this.rt.delete(this.k(d.war, d.idx)); return doc;
  }
  /** Bellekte yoksa kayıttan kurar: komut kaydıyla saatin bulunduğu adıma kadar birebir yeniden oynatır. */
  get(war: string, idx: number): Promise<Rt | null> {
    const k = this.k(war, idx); let p = this.rt.get(k); if (p) return p;
    p = (async () => { const doc = (await this.store.kvGet(k)) as LiveDoc | undefined; const cfg = (await this.store.kvGet(`${k}:cfg`)) as MatchConfig | undefined; if (!doc || !cfg) return null; const rt: Rt = { doc, cfg, run: new StepRunner(cfg, doc.cmds), frames: [], evs: [], from: Math.max(doc.clk.n, ...doc.cmds.map((c) => c.n), 0) }; this.shot(rt, []); while (!rt.run.done && rt.run.n < doc.clk.n) this.one(rt); return rt; })();
    this.rt.set(k, p); p.then((r) => { if (!r) this.rt.delete(k); }, () => this.rt.delete(k)); return p;
  }
  private shot(r: Rt, evs: MatchEvent[]) {
    const f = r.run.e.frame(); const sc = r.run.e.score; const row = [r.run.n, r.run.e.minute, r.run.e.extra, sc[0], sc[1], q3(f.ball.x), q3(f.ball.y), f.players.findIndex((p) => p.hasBall)]; for (const p of f.players) row.push(p.side === 'home' ? 0 : 1, p.num, q3(p.x), q3(p.y));
    r.frames.push(row); if (r.frames.length > RING) r.frames.shift(); for (const e of evs) r.evs.push({ ...e, n: r.run.n });
  }
  private one(r: Rt) { const s = r.run.step(); this.shot(r, s.events); if (this.brain && r.run.n > (r.from || 0) && !r.run.done) { const k = r.doc.cmds.length; this.brain(r); if (r.doc.cmds.length !== k) r.dirty = true; } return s.events; }
  private save(r: Rt) { return this.store.kvPut(this.k(r.doc.war, r.doc.idx), r.doc); }
  /** Saati ilerletir. Devre arası / gol / VAR beklemeleri saate eklenir (elle oynanan maçta). */
  adv(r: Rt): boolean {
    const d = r.doc, t = this.now(); if (d.paused && t >= d.clk.at) d.paused = false;
    for (;;) {
      if (r.run.done) { d.ended = true; return true; } if (t < d.clk.at) return false; d.hold = undefined; const rate = (d.tps * d.sp) / 1000; const want = d.clk.n + Math.floor((t - d.clk.at) * rate); let held = false;
      while (r.run.n < want && !r.run.done) {
        const evs = this.one(r); if (d.auto) continue; let h = 0; let kind: 'half' | 'fx' = 'fx'; for (const e of evs) { const x = e.type === 'halftime' && d.halfMs ? d.halfMs : HOLD_MS[e.type] || 0; if (x > h) { h = x; kind = e.type === 'halftime' ? 'half' : 'fx'; } }
        if (h > 0 && !r.run.done) { const reach = d.clk.at + (r.run.n - d.clk.n) / rate; d.clk = { at: reach + h, n: r.run.n }; d.hold = kind; held = true; break; }
      }
      if (!held) { if (r.run.done) { d.ended = true; return true; } return false; }
    }
  }
  /** Saati bulunulan ana sabitler (hız/duraklatma değişiminden önce). */
  private rebase(r: Rt) { const t = this.now(); if (t >= r.doc.clk.at) r.doc.clk = { at: t, n: r.run.n }; }
  /** Oyuncunun canlı müdahalesi. `rival`: rakip gerçek oyuncu → hız, duraklatma ve sona atlama kapalı (iki taraf aynı maçı izler). */
  async act(war: string, idx: number, uid: number, a: LiveAct, warEndAt: number): Promise<{ ok: true } | { error: string }> {
    const r = await this.get(war, idx); if (!r) return { error: 'not_found' }; const d = r.doc; const side: Side | null = d.ua === uid ? 'home' : d.ub === uid ? 'away' : null; if (!side) return { error: 'not_in_roster' };
    if (this.adv(r)) return { error: 'ended' }; const rival = (side === 'home' ? d.ub : d.ua) > 0; const t = this.now();
    if (a.act === 'cmd') { const c = cleanCmd(a.cmd); if (!c) return { error: 'invalid' }; if (d.cmds.filter((x) => x.side === side).length >= MAX_CMDS) return { error: 'too_many' }; const x = r.run.command(side, c); if (!x.ok) return { error: x.error || 'invalid' }; await this.save(r); return { ok: true }; }
    if (rival || d.auto) return { error: 'rival_live' };
    if (a.act === 'speed') { if (![1, 2, 4].includes(a.sp)) return { error: 'invalid' }; this.rebase(r); d.sp = a.sp; }
    else if (a.act === 'pause') {
      if (a.on) { if (d.paused) return { ok: true }; const left = Math.min(PAUSE_MAX_MS - d.pausedMs, warEndAt - t); if (left <= 1000) return { error: 'pause_limit' }; this.rebase(r); d.clk = { at: Math.max(t, d.clk.at) + left, n: r.run.n }; d.pausedMs += left; d.paused = true; d.hold = 'pause'; }
      else if (d.paused) { d.pausedMs = Math.max(0, d.pausedMs - Math.max(0, d.clk.at - t)); d.clk = { at: t, n: r.run.n }; d.paused = false; d.hold = undefined; }
    } else if (a.act === 'continue') { if (d.hold === 'half' && t < d.clk.at) { d.clk = { at: t, n: r.run.n }; d.hold = undefined; } }
    else if (a.act === 'skip') { while (!r.run.done) this.one(r); d.ended = true; }
    await this.save(r); return { ok: true };
  }
  /** V4.3.262 (arena): sunucu saatli duruş. Saat kayıtlıdır: süre dolunca, sunucu yeniden başlasa veya bağlantı kopsa bile maç kendiliğinden sürer. */
  held(r: Rt): 'half' | 'pause' | 'fx' | 'prep' | 'tmo' | null { return r.doc.hold && this.now() < r.doc.clk.at ? r.doc.hold : null; }
  async stop(r: Rt, kind: 'tmo', ms: number) { r.doc.clk = { at: this.now() + ms, n: r.run.n }; r.doc.hold = kind; await this.save(r); }
  async go(r: Rt) { const h = this.held(r); if (h !== 'prep' && h !== 'tmo') return; r.doc.clk = { at: this.now(), n: r.run.n }; r.doc.hold = undefined; await this.save(r); }
  /** Diziliş + taktik tek komut; `free` yalnız maç saati dururken sunucu tarafından verilir. */
  async plan(r: Rt, side: Side, c: Extract<Command, { type: 'plan' }>): Promise<{ ok: true } | { error: string }> { if (r.doc.cmds.filter((x) => x.side === side).length >= MAX_CMDS) return { error: 'too_many' }; const x = r.run.command(side, c); if (!x.ok) return { error: x.error || 'invalid' }; await this.save(r); return { ok: true }; }
  /** V4.3.260: karar vericinin verdiği komutlar kalıcı kayda yazılır. */
  async flush(r: Rt) { if (r.dirty) { r.dirty = false; await this.save(r); } }
  async brief(war: string, idx: number) { const r = await this.get(war, idx); if (!r) return null; this.adv(r); return { min: r.run.e.displayMinute, sc: r.run.e.score, done: r.run.done }; }
  /** İzleyiciye giden canlı veri: `since` adımından sonraki kareler ve olaylar. */
  async view(war: string, idx: number, uid: number, since: number) {
    const r = await this.get(war, idx); if (!r) return null; const done = this.adv(r); const d = r.doc; const side: Side | null = d.ua === uid ? 'home' : d.ub === uid ? 'away' : null; const rival = side ? (side === 'home' ? d.ub : d.ua) > 0 : false; const first = !(since >= 0); const sn = r.run.e.snapshot(); const t = this.now(); const oppSide: Side = side === 'home' ? 'away' : 'home';
    const team = (k: Side) => { const x = r.cfg[k]; return { name: k === 'home' ? d.na : d.nb, short: x.short, color: k === 'home' ? '#2b6cb0' : '#c53030', formationId: x.formationId }; };
    return { ok: true as const, live: true, now: t, n: r.run.n, tps: d.tps, sp: d.sp, paused: !!d.paused, hold: d.hold && t < d.clk.at ? { kind: d.hold, until: d.clk.at } : null, done, auto: d.auto, startAt: d.at, side, rival, canCtl: !!side && !rival && !d.auto && !done, pauseLeft: Math.max(0, PAUSE_MAX_MS - d.pausedMs),
      ...(first ? { home: team('home'), away: team('away'), squad: side ? [...r.cfg[side].lineup.map((l) => l.player), ...r.cfg[side].bench] : [] } : {}),
      frames: r.frames.filter((f) => f[0] > (first ? r.run.n - 12 : since)), events: r.evs.filter((e) => first || e.n > since),
      snap: { stats: sn.stats, subsLeft: sn.subsLeft, lineups: side ? sn.lineups.filter((l) => l.side === side) : [], tactics: side ? { [side]: sn.tactics[side], [oppSide]: sn.tactics[oppSide] } : {} } };
  }
  async result(war: string, idx: number) { const r = await this.get(war, idx); if (!r) return null; if (!this.adv(r)) return null; return { doc: r.doc, cfg: r.cfg, res: r.run.e.result() }; }
  /** Sonuç kesinleşti: canlı kayıt silinir; bellek kopyası son kareleri alan izleyiciler için kısa süre kalır. */
  async close(war: string, idx: number) { const k = this.k(war, idx); await this.store.kvDel(k); await this.store.kvDel(`${k}:cfg`); const t = setTimeout(() => this.rt.delete(k), 120_000); (t as any).unref?.(); }
  /** Yalnız bellekte kalan (kapanmış) maç dahil: izleyicinin son karelerini tamamlaması için. */
  peek(war: string, idx: number) { return this.rt.has(this.k(war, idx)); }
}
