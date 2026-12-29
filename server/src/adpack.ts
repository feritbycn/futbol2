// V4.3.121 — Reklamlı Futbolcu Paketi sunucu servisi.
// Kurallar (belgelenmiş): 1 DOĞRULANMIŞ ödüllü reklam = 1 paket = 1 futbolcu. Hak, gerçek takvim gününe (İstanbul 00:00, SUNUCU saati) göre sayılır.
// GÜN KURALI: hak, reklam BAŞLATILDIĞI andaki İstanbul gününe ayrılır (rezervasyon). Reklam gece yarısından sonra tamamlansa bile talep o güne yazılır; iki güne sayılmaz.
// Kabul edilen teklif (yapılandırma sürümü + bantlar) rezervasyonda dondurulur; yönetici değişikliği o talebi etkilemez.
// Ödül YALNIZ sunucu-sunucu doğrulamasıyla (AdMob SSV: imza + tek kullanımlık transaction_id + nonce sahibi) verilir. İptal/yarım/doğrulanmamış reklam hak tüketmez.
import { randomBytes } from 'crypto';
import * as S from '@fi/shared';
import type { Store } from './store';

type Err = { error: string };
export interface Claim { nonce: string; day: number; cfgv: number; cfg: S.AdPackCfg; gender: 'M' | 'F'; exp: number }
export interface Grant { id: string; nonce: string; day: number; cfgv: number; band: number; gen: number; gender: 'M' | 'F'; seed: string; claimed: boolean; t: number }
interface UState { pend: Record<string, Claim>; done: Record<string, number>; txs: string[]; grants: Grant[]; sus: number }
const RESERVE_MS = 15 * 60_000; export const AR_PREFIX = 'AR-';
export const isBoundId = (id: unknown) => typeof id === 'string' && id.startsWith(AR_PREFIX);

export class AdPackService {
  private chain: Promise<unknown> = Promise.resolve();
  constructor(private store: Store, private now: () => number = Date.now, private rnd: () => number = () => randomBytes(6).readUIntBE(0, 6) / 2 ** 48) {}
  private lock<T>(f: () => Promise<T>): Promise<T> { if (this.store.withLock) return this.store.withLock('adpack', f); const r = this.chain.then(f, f); this.chain = r.catch(() => undefined); return r; } /* V4.3.125: süreçler arası kilit */
  async cfg(): Promise<S.AdPackCfg> { const o = await this.store.kvGet('adpack:cfg'); const v = S.validateAdPack(o); return v.ok ? v.cfg : { ...S.ADPACK_DEFAULT }; }
  async history() { return ((await this.store.kvGet('adpack:hist')) as any[]) || []; }
  /** Yönetici kaydı: doğrulanmamış yapılandırma ASLA kaydedilmez (etkinleştirilemez). Gerekçe + önce/sonra denetim kaydı. */
  async setCfg(o: any, actor: string, reason: string): Promise<{ ok: true; cfg: S.AdPackCfg } | Err> {
    if (!reason || String(reason).trim().length < 3) return { error: 'reason_required' }; const cur = await this.cfg(); const v = S.validateAdPack({ ...o, v: cur.v + 1 }); if (!v.ok) return { error: v.err };
    const n: S.AdPackCfg = { ...v.cfg, updatedAt: this.now(), by: actor }; await this.store.kvPut('adpack:cfg', n); const h = await this.history(); h.unshift({ at: n.updatedAt, by: actor, reason: String(reason).slice(0, 200), before: cur, after: n }); await this.store.kvPut('adpack:hist', h.slice(0, 200)); return { ok: true, cfg: n };
  }
  private async bump(f: (d: any) => void) { const day = String(S.istDay(this.now())); const st = ((await this.store.kvGet('adpack:stats')) || { days: {} }) as { days: Record<string, any> }; const d = (st.days[day] ||= { starts: 0, cancels: 0, packs: 0, dup: 0, bad: 0, gen: {}, bands: {} }); f(d); const keys = Object.keys(st.days).sort(); while (keys.length > 120) delete st.days[keys.shift()!]; await this.store.kvPut('adpack:stats', st); }
  async stats() { const st = ((await this.store.kvGet('adpack:stats')) || { days: {} }) as { days: Record<string, any> }; const agg: any = { starts: 0, cancels: 0, packs: 0, dup: 0, bad: 0, gen: {}, bands: {} }; for (const d of Object.values(st.days)) { for (const k of ['starts', 'cancels', 'packs', 'dup', 'bad']) agg[k] += d[k] || 0; for (const [g, n] of Object.entries(d.gen || {})) agg.gen[g] = (agg.gen[g] || 0) + (n as number); for (const [g, n] of Object.entries(d.bands || {})) agg.bands[g] = (agg.bands[g] || 0) + (n as number); } const today = st.days[String(S.istDay(this.now()))] || { starts: 0, packs: 0 }; return { total: agg, today: { starts: today.starts, packs: today.packs } }; }
  private async load(uid: number): Promise<UState> { const u = ((await this.store.kvGet(`adpack:u:${uid}`)) as UState | undefined) || { pend: {}, done: {}, txs: [], grants: [], sus: 0 }; const t = this.now(); for (const [k, c] of Object.entries(u.pend)) if (c.exp <= t) delete u.pend[k]; return u; }
  private save(uid: number, u: UState) { u.txs = u.txs.slice(-200); u.grants = u.grants.slice(-300); const ds = Object.keys(u.done).sort(); while (ds.length > 30) delete u.done[ds.shift()!]; return this.store.kvPut(`adpack:u:${uid}`, u); }
  private nextReset(): number { const d = S.istDay(this.now()); return (d + 1) * 86_400_000 - 3 * 3600_000; }
  /** V4.3.243: reklam arası açık mı? (yeni reklam başlatılmaz; kazanılmış ödüller verilmeye devam eder) */
  paused?: () => Promise<boolean>; freeLimit?: () => Promise<number | undefined>;
  /** İstemci durumu: güncel yapılandırma (gösterilen oranlar), bugünün hakkı, sıfırlanma zamanı ve henüz alınmamış (kalıcı) ödüller. */
  async state(uid: number) {
    const c = await this.cfg(), u = await this.load(uid), day = S.istDay(this.now()); const used = u.done[String(day)] || 0; const pend = Object.values(u.pend).filter((p) => p.day === day).length; { const f = await this.freeLimit?.(); if (f !== undefined) c.daily = Math.min(c.daily, f); }
    return { enabled: c.enabled && c.daily > 0 && !(await this.paused?.()), daily: c.daily, used, left: Math.max(0, c.daily - used - pend), pending: pend, resetAt: this.nextReset(), odds: S.adPackOdds(c), cfgv: c.v, grants: u.grants.filter((g) => !g.claimed) };
  }
  /** V4.3.244 — Ücretsiz mod: aynı günlük hak ve aynı çekiliş; reklam kaydı/işlem kimliği yok (tx 'free:' ön ekli). */
  async free(uid: number, gender: unknown, limit: number) { const s = await this.start(uid, gender, { limit }); return 'error' in s ? s : this.commit(uid, s.nonce, `free:${s.nonce}`); }
  async start(uid: number, gender: unknown, free?: { limit: number }): Promise<{ nonce: string; expires: number; odds: { label: string; pct: number }[]; cfgv: number; left: number } | Err> {
    if (gender !== 'M' && gender !== 'F') return { error: 'invalid' };
    return this.lock(async () => {
      const c0 = await this.cfg(); const c = free ? { ...c0, daily: Math.min(c0.daily, free.limit) } : c0; if (!c.enabled || c.daily <= 0) return { error: 'disabled' }; const u = await this.load(uid), day = S.istDay(this.now()); const used = u.done[String(day)] || 0, pend = Object.values(u.pend).filter((p) => p.day === day).length;
      if (used + pend >= c.daily) { await this.save(uid, u); return { error: 'limit' }; }
      const nonce = 'f' + randomBytes(16).toString('hex'); u.pend[nonce] = { nonce, day, cfgv: c.v, cfg: c, gender, exp: this.now() + RESERVE_MS }; await this.save(uid, u); if (!free) await this.bump((d) => { d.starts++; });
      return { nonce, expires: u.pend[nonce].exp, odds: S.adPackOdds(c), cfgv: c.v, left: c.daily - used - pend - 1 };
    });
  }
  /** Reklam yüklenemedi / kapatıldı / yarım kaldı: rezervasyon bırakılır, hak tüketilmez. Tamamlanmış talep iptal edilemez. */
  async cancel(uid: number, nonce: string): Promise<{ ok: true; released: boolean } | Err> { return this.lock(async () => { const u = await this.load(uid); if (u.grants.some((g) => g.nonce === nonce)) return { error: 'already_done' }; const had = !!u.pend[nonce]; delete u.pend[nonce]; await this.save(uid, u); if (had) await this.bump((d) => { d.cancels++; }); return { ok: true as const, released: had }; }); }
  async status(uid: number, nonce: string): Promise<{ state: 'done' | 'pending' | 'unknown'; grant?: Grant }> { const u = await this.load(uid); const g = u.grants.find((x) => x.nonce === nonce); if (g) return { state: 'done', grant: g }; return { state: u.pend[nonce] ? 'pending' : 'unknown' }; }
  /** AdMob SSV geri çağrısı (imza /api/ads/ssv içinde doğrulanır): reklam birimi, nonce sahibi ve KÜRESEL tek kullanımlık transaction_id denetlenir. */
  async commitSsv(tx: string, uidStr: string, nonce: string, adUnit: string, expectedUnit: string): Promise<{ ok: true; grant: Grant } | Err> {
    if (!expectedUnit || adUnit !== expectedUnit) return { error: 'bad_ad_unit' }; const uid = Number(uidStr); if (!Number.isInteger(uid) || uid <= 0) return { error: 'user_mismatch' }; return this.commit(uid, nonce, tx);
  }
  /** Doğrulanmış tamamlanma. Atomik: tek kilit altında hak sayacı + kart (bant/GEN) + işlem kaydı birlikte yazılır. Aynı nonce/tx ikinci kez ödül vermez. */
  async commit(uid: number, nonce: string, tx: string): Promise<{ ok: true; grant: Grant } | Err> {
    return this.lock(async () => {
      const u = await this.load(uid); const ex = u.grants.find((g) => g.nonce === nonce); if (ex) { await this.bump((d) => { d.dup++; }); return { error: 'duplicate' }; }
      const used = await this.store.kvGet(`adpack:tx:${tx}`); if (used) { await this.bump((d) => { d.dup++; }); return { error: 'duplicate_tx' }; }
      const p = u.pend[nonce]; if (!p) { await this.bump((d) => { d.bad++; }); return { error: 'unknown_nonce' }; }
      const used0 = u.done[String(p.day)] || 0; if (used0 >= p.cfg.daily) { delete u.pend[nonce]; await this.save(uid, u); return { error: 'limit' }; }
      const r = S.drawAdPack(p.cfg, this.rnd(), this.rnd()); const g: Grant = { id: randomBytes(8).toString('hex'), nonce, day: p.day, cfgv: p.cfgv, band: r.band, gen: r.gen, gender: p.gender, seed: randomBytes(6).toString('hex'), claimed: false, t: this.now() };
      delete u.pend[nonce]; u.done[String(p.day)] = used0 + 1; u.txs.push(tx); u.grants.push(g);
      await this.store.kvPut(`adpack:tx:${tx}`, { uid, nonce, t: this.now() }); await this.save(uid, u);
      await this.bump((d) => { d.packs++; if (tx.startsWith('free:')) d.free = (d.free || 0) + 1; d.gen[g.gen] = (d.gen[g.gen] || 0) + 1; const bl = `${p.cfg.bands[g.band].min}-${p.cfg.bands[g.band].max}`; d.bands[bl] = (d.bands[bl] || 0) + 1; });
      return { ok: true, grant: g };
    });
  }
  /** İstemci kartı hesabına yazdıktan sonra çağırır (idempotent). Çağrılmazsa ödül kalıcı olarak beklemede kalır ve bir sonraki açılışta yeniden sunulur. */
  async claim(uid: number, grantId: string): Promise<{ ok: true; grant: Grant; replay?: boolean } | Err> {
    return this.lock(async () => { const u = await this.load(uid); const g = u.grants.find((x) => x.id === grantId); if (!g) return { error: 'unknown_grant' }; if (g.claimed) return { ok: true, grant: g, replay: true }; g.claimed = true; await this.save(uid, u); return { ok: true, grant: g }; });
  }
  /** Hesaba bağlı kimlik kontrolü: AR- ön ekli kart kimlikleri devredilemez. */
  isBound = isBoundId;
}
