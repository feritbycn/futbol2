// Global sıralama isim efektleri (altın/gümüş/bronz). Kaynak (V4.0.7): son tamamlanan haftanın haftalık sportif puan sıralaması (bireysel ve klan ayrı).
// Alt kategorilerde (güç, seviye, kupa…) ilk üçte olmak kalıcı efekt vermez. Efekt satın alınamaz, istemci/kullanıcı tarafından açılamaz: bu sınıfta yazma yolu yalnız yönetici ayarıdır.
import type { Store } from './store';
import type { GlobalRank, Row } from './globalRank';
export type Intensity = 'low' | 'normal' | 'high';
export interface FxCfg { enabled: boolean; intensity: Intensity; updatedAt?: number; by?: string }
export interface FxView { enabled: boolean; intensity: Intensity; user: Record<number, 1 | 2 | 3>; clan: Record<number, 1 | 2 | 3>; at: number }
const DEF: FxCfg = { enabled: true, intensity: 'normal' };
export class RankFx {
  private cache: { at: number; v: Pick<FxView, 'user' | 'clan'> } | null = null;
  constructor(private store: Store, private gr: GlobalRank, private now: () => number = Date.now, private audit: (e: any) => void = () => undefined, private ttlMs = 20_000) {}
  async cfg(): Promise<FxCfg> { return { ...DEF, ...(((await this.store.kvGet('rankfx:cfg')) as Partial<FxCfg> | undefined) || {}) }; }
  async setCfg(p: { enabled?: boolean; intensity?: string; reason?: string }, actor: string): Promise<{ ok: true; cfg: FxCfg } | { ok: false; err: string }> {
    if (!p.reason || String(p.reason).trim().length < 3) return { ok: false, err: 'reason_required' }; if (p.intensity != null && !['low', 'normal', 'high'].includes(p.intensity)) return { ok: false, err: 'bad_intensity' }; if (p.enabled != null && typeof p.enabled !== 'boolean') return { ok: false, err: 'bad_enabled' };
    const before = await this.cfg(); const after: FxCfg = { ...before, enabled: p.enabled ?? before.enabled, intensity: (p.intensity as Intensity) ?? before.intensity, updatedAt: this.now(), by: actor };
    await this.store.kvPut('rankfx:cfg', after); this.audit({ method: 'GAME', path: 'rankfx.cfg', admin: actor, before: { enabled: before.enabled, intensity: before.intensity }, after: { enabled: after.enabled, intensity: after.intensity }, reason: String(p.reason).slice(0, 200), status: 200 }); return { ok: true, cfg: after };
  }
  /** V4.0.7 Aşama 8: efekt SON TAMAMLANAN haftanın ilk üçüne bir hafta verilir; yeni kapanışta yenilenir (süre dolduysa kalkar). Alt kategoriler/tüm zamanlar efekt vermez. */
  private async top() {
    if (this.cache && this.now() - this.cache.at < this.ttlMs) return this.cache.v;
    const w = await this.gr.lastWeek(); const live = w && this.now() < w.closedAt + 7 * 86_400_000 + 3_600_000;
    const t = (rows: Array<{ rank: number; id: number }> | undefined) => { const o: Record<number, 1 | 2 | 3> = {}; if (live) for (const r of rows || []) if (r.rank >= 1 && r.rank <= 3) o[r.id] = r.rank as 1 | 2 | 3; return o; };
    const v = { user: t(w?.users), clan: t(w?.clans) }; this.cache = { at: this.now(), v }; return v;
  }
  async view(): Promise<FxView> { const c = await this.cfg(); if (!c.enabled) return { enabled: false, intensity: c.intensity, user: {}, clan: {}, at: this.now() }; return { enabled: true, intensity: c.intensity, ...(await this.top()), at: this.now() }; }
  invalidate() { this.cache = null; }
}
