// V4.0.3: Online ve Klan transfer dönemleri (sunucu otoritesi). Kariyer dönemi oyun içi takvimdedir (shared/careerCal) ve buradan etkilenmez.
// Zaman yalnız `now()` (sunucu) ile hesaplanır; istemci saati/cihaz saati/demo/tarih atlama bu hesaba giremez. Her değişiklik denetim kaydına (önceki/sonraki + gerekçe + yönetici) yazılır.
// Aktif dönemi sessizce bozmaz: haftalık düzen değişikliği YALNIZ sonraki hafta sınırından itibaren geçerlidir; ek dönem/engel yalnız gelecekte başlayabilir;
// aktif dönem yalnız UZATILABİLİR (kapanış geri çekilemez). Test tarih atlama üretimde yoktur.
import * as S from '@fi/shared';
import type { Store } from './store';

export type Scope = 'online' | 'clan';
export const SCOPES2: Scope[] = ['online', 'clan'];
interface Raw extends S.ScopeCfg { weeklyNext?: { weekly: S.WeeklyCfg; from: number } }
export interface TwAudit { id: string; scope: Scope; action: string; actor: string; reason: string; before: unknown; after: unknown; at: number }
const MAX_AHEAD = 400 * S.DAY;

export class TransferWindows {
  private seq = 0;
  constructor(private store: Store, private now: () => number = Date.now) {}
  private key = (sc: Scope) => `tw:cfg:${sc}`;
  private async raw(sc: Scope): Promise<Raw> { const r = (await this.store.kvGet(this.key(sc))) as any; const c = S.cleanCfg(r) as Raw; if (r?.weeklyNext && Number.isFinite(r.weeklyNext.from)) c.weeklyNext = { weekly: S.cleanCfg({ weekly: r.weeklyNext.weekly }).weekly, from: r.weeklyNext.from }; return c; }
  /** Etkin yapılandırma: bekleyen haftalık düzen, geçerlilik anı geldiyse uygulanmış sayılır (bellek durumuna bağlı değildir → yeniden başlatma kaydırmaz). */
  async cfg(sc: Scope, at = this.now()): Promise<S.ScopeCfg> { const r = await this.raw(sc); const eff = { ...r, weekly: r.weeklyNext && at >= r.weeklyNext.from ? r.weeklyNext.weekly : r.weekly }; return S.cleanCfg(eff); }
  async status(sc: Scope, at = this.now()): Promise<S.WinStatus> { return S.weeklyStatus(sc, at, await this.cfg(sc, at)); }
  async statusAll(at = this.now()) { return { now: at, online: await this.status('online', at), clan: await this.status('clan', at) }; }
  /** İşlem kapısı: kapalı dönemde yeni alım/satış/tescil sunucuda reddedilir. */
  async gate(sc: Scope, at = this.now()): Promise<{ ok: true; periodId: string; status: S.WinStatus } | { ok: false; err: 'window_closed'; status: S.WinStatus }> { const st = await this.status(sc, at); return st.open ? { ok: true, periodId: st.periodId, status: st } : { ok: false, err: 'window_closed', status: st }; }
  private async log(sc: Scope, action: string, actor: string, reason: string, before: unknown, after: unknown) { const at = this.now(); const id = `${String(at).padStart(15, '0')}:${String(++this.seq).padStart(4, '0')}:${sc}`; await this.store.kvPut(`tw:audit:${id}`, { id, scope: sc, action, actor, reason, before, after, at } as TwAudit); }
  async audit(limit = 100): Promise<TwAudit[]> { return (await this.store.kvList('tw:audit:')).map((r) => r.value as TwAudit).sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, limit); }
  private bad(reason: string, actor: string) { return !actor || !reason || String(reason).trim().length < 3; }
  /** Haftalık düzen (açılış/kapanış günü). Geçerlilik: bir SONRAKİ haftanın açılışı; mevcut dönem ve aktif teklifler etkilenmez. */
  async setWeekly(sc: Scope, weekly: S.WeeklyCfg, actor: string, reason: string): Promise<{ ok: true; effectiveFrom: number } | { ok: false; err: string }> {
    if (this.bad(reason, actor)) return { ok: false, err: 'reason_required' }; const w = S.cleanCfg({ weekly }).weekly; if (w.openDow !== weekly.openDow || w.closeDow !== weekly.closeDow) return { ok: false, err: 'bad_input' };
    const now = this.now(); const cur = await this.status(sc, now); const next = S.weekBounds(now + 7 * S.DAY, (await this.cfg(sc, now)).weekly).openAt; const effectiveFrom = Math.max(next, cur.closeAt ?? 0);
    const r = await this.raw(sc); const before = { weekly: r.weekly, weeklyNext: r.weeklyNext || null }; const nv: Raw = { ...r, weeklyNext: { weekly: w, from: effectiveFrom }, v: r.v + 1 };
    await this.store.kvPut(this.key(sc), nv); await this.log(sc, 'weekly', actor, reason, before, { weeklyNext: nv.weeklyNext }); return { ok: true, effectiveFrom };
  }
  /** Gelecek dönem planı: ek dönem (açık) veya engel (kapalı). `from` şimdiden sonra olmalıdır; `to` en fazla ~400 gün ileride. */
  async plan(sc: Scope, kind: 'extra' | 'block', d: { id?: string; from: number; to: number }, actor: string, reason: string): Promise<{ ok: true; id: string } | { ok: false; err: string }> {
    if (this.bad(reason, actor)) return { ok: false, err: 'reason_required' }; const now = this.now();
    if (!Number.isFinite(d.from) || !Number.isFinite(d.to) || d.to <= d.from || d.from <= now) return { ok: false, err: 'must_be_future' }; if (d.to - now > MAX_AHEAD) return { ok: false, err: 'too_far' };
    const r = await this.raw(sc); const list = kind === 'extra' ? r.extra : r.blocks; const id = String(d.id || `${kind === 'extra' ? 'X' : 'B'}${d.from}`).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || `${kind}${d.from}`;
    if (list.some((p) => p.id === id)) return { ok: false, err: 'duplicate_id' }; if (list.some((p) => d.from < p.to && p.from < d.to)) return { ok: false, err: 'overlap' };
    const before = { extra: r.extra.length, blocks: r.blocks.length }; list.push({ id, from: Math.floor(d.from), to: Math.floor(d.to), reason: String(reason).slice(0, 200) }); r.v++; await this.store.kvPut(this.key(sc), r); await this.log(sc, `plan_${kind}`, actor, reason, before, { id, from: d.from, to: d.to }); return { ok: true, id };
  }
  /** Planlanmış (henüz başlamamış) dönemi sil. Başlamış olanlara dokunulmaz (geçmiş silinmez). */
  async remove(sc: Scope, id: string, actor: string, reason: string): Promise<{ ok: true } | { ok: false; err: string }> {
    if (this.bad(reason, actor)) return { ok: false, err: 'reason_required' }; const now = this.now(); const r = await this.raw(sc); const all = [...r.extra.map((p) => ({ p, k: 'extra' as const })), ...r.blocks.map((p) => ({ p, k: 'blocks' as const }))]; const hit = all.find((x) => x.p.id === id);
    if (!hit) return { ok: false, err: 'not_found' }; if (hit.p.from <= now) return { ok: false, err: 'already_started' };
    (r as any)[hit.k] = (r as any)[hit.k].filter((p: S.PeriodDef) => p.id !== id); r.v++; await this.store.kvPut(this.key(sc), r); await this.log(sc, 'remove', actor, reason, hit.p, null); return { ok: true };
  }
  /** Aktif dönemi UZAT (kapanışı geri çekmek yok): yeni kapanış mevcut kapanıştan sonra olmalı. Mevcut teklifler korunur. */
  async extend(sc: Scope, newCloseAt: number, actor: string, reason: string): Promise<{ ok: true; id: string } | { ok: false; err: string }> {
    if (this.bad(reason, actor)) return { ok: false, err: 'reason_required' }; const now = this.now(); const st = await this.status(sc, now); if (!st.open || st.closeAt === null) return { ok: false, err: 'not_open' };
    if (!Number.isFinite(newCloseAt) || newCloseAt <= st.closeAt) return { ok: false, err: 'cannot_shorten' }; if (newCloseAt - now > 14 * S.DAY) return { ok: false, err: 'too_far' };
    const r = await this.raw(sc); const id = `E${st.openAt}`; const before = { closeAt: st.closeAt }; const hit = r.extra.find((p) => p.id === id); if (hit) hit.to = Math.floor(newCloseAt); else r.extra.push({ id, from: st.openAt!, to: Math.floor(newCloseAt), reason: String(reason).slice(0, 200) }); r.v++;
    await this.store.kvPut(this.key(sc), r); await this.log(sc, 'extend', actor, reason, before, { closeAt: newCloseAt }); return { ok: true, id };
  }
  /** Yönetim ekranı: etkin yapılandırma + bekleyen değişiklik + durum. */
  async overview() { const out: Record<string, unknown> = {}; for (const sc of SCOPES2) { const raw = await this.raw(sc); out[sc] = { cfg: await this.cfg(sc), pending: raw.weeklyNext || null, extra: raw.extra, blocks: raw.blocks, status: await this.status(sc) }; } return { now: this.now(), scopes: out, audit: await this.audit(60) }; }
}
