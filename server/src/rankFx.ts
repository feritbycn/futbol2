// Global sıralama isim efektleri (altın/gümüş/bronz). Kaynak: bu haftanın canlı haftalık sıralaması (bireysel ve klan birbirinden bağımsız).
// Alt kategorilerde (güç, seviye, kupa…) ilk üçte olmak kalıcı efekt vermez. Efekt satın alınamaz, istemci/kullanıcı tarafından açılamaz: bu sınıfta yazma yolu yalnız yönetici ayarıdır.
import type { Store } from './store';
import type { GlobalRank } from './globalRank';
export type Intensity = 'low' | 'normal' | 'high';
export interface FxCfg { enabled: boolean; intensity: Intensity; updatedAt?: number; by?: string }
export interface FxView { enabled: boolean; intensity: Intensity; user: Record<number, 1 | 2 | 3>; clan: Record<number, 1 | 2 | 3>; at: number; week?: number; startsAt?: number; endsAt?: number }
const DEF: FxCfg = { enabled: true, intensity: 'normal' };
export class RankFx {
  private cache: { at: number; v: Pick<FxView, 'user' | 'clan' | 'week' | 'startsAt' | 'endsAt'> } | null = null;
  constructor(private store: Store, private gr: GlobalRank, private now: () => number = Date.now, private audit: (e: any) => void = () => undefined, private ttlMs = 10_000) {}
  async cfg(): Promise<FxCfg> { return { ...DEF, ...(((await this.store.kvGet('rankfx:cfg')) as Partial<FxCfg> | undefined) || {}) }; }
  async setCfg(p: { enabled?: boolean; intensity?: string; reason?: string }, actor: string): Promise<{ ok: true; cfg: FxCfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; if (p.intensity != null && !['low', 'normal', 'high'].includes(p.intensity)) return { ok: false, err: 'bad_intensity' }; if (p.enabled != null && typeof p.enabled !== 'boolean') return { ok: false, err: 'bad_enabled' };
    const before = await this.cfg(); const after: FxCfg = { ...before, enabled: p.enabled ?? before.enabled, intensity: (p.intensity as Intensity) ?? before.intensity, updatedAt: this.now(), by: actor };
    await this.store.kvPut('rankfx:cfg', after); this.audit({ method: 'GAME', path: 'rankfx.cfg', admin: actor, before: { enabled: before.enabled, intensity: before.intensity }, after: { enabled: after.enabled, intensity: after.intensity }, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: after };
  }
  /** Aşama 96: efekt, o anda ekranda görünen haftalık sıralamanın ilk üçüne verilir (GlobalRank.podium = sıralama ekranı ve giriş ekranıyla aynı tablo). Sıra değişince ya da hafta yenilenince kendiliğinden güncellenir. */
  private async top() {
    if (this.cache && this.now() - this.cache.at < this.ttlMs) return this.cache.v;
    /* V4.3.164: "Geçen Haftanın Şampiyonları" — efekt, TAMAMLANAN haftanın sunucuda arşivlenmiş kesin ilk üçüne verilir (bireysel ve klan ayrı).
       Yeni haftanın canlı sırası efekt vermez; yeni hafta kapanana kadar eski şampiyonlar korunur. Saat/tarih sunucudan gelir (cihaz saati etkisiz). */
    const w = this.gr.weekInfo(); const arch = await ((this.gr as any).shownWeek ? this.gr.shownWeek() : this.gr.lastWeek()); const o = { user: {} as Record<number, 1 | 2 | 3>, clan: {} as Record<number, 1 | 2 | 3> };
    let week = 0, startsAt = 0;
        /* hesaplama penceresinde yeni arşiv henüz kesinleşmemiştir: önceki şampiyonlar efektlerini korur */ if (arch && (arch.week === Number(w.key) - 1 || ((this.gr as any).calculating?.().on && arch.week === Number(w.key) - 2))) {
      week = arch.week; startsAt = arch.closedAt;
      const t = (rows: any[], clan: boolean) => { const r: Record<number, 1 | 2 | 3> = {}; for (const x of rows || []) if (x.rank >= 1 && x.rank <= 3 && x.score > 0) { r[x.id] = x.rank; if (clan && x.id <= -1_000_000) r[x.id + 1_000_000] = x.rank; } return r; };
      o.user = t(arch.users, false); o.clan = t(arch.clans, true);
    }
    const v = { ...o, week, startsAt, endsAt: w.endsAt }; this.cache = { at: this.now(), v }; return v;
  }
  async view(): Promise<FxView> { const c = await this.cfg(); if (!c.enabled) return { enabled: false, intensity: c.intensity, user: {}, clan: {}, at: this.now() }; return { enabled: true, intensity: c.intensity, ...(await this.top()), at: this.now() }; }
  invalidate() { this.cache = null; }
}
