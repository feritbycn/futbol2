// V4.3.243 — Reklam arası: belirtilen tarihe kadar reklamla verilen ödüller ve geçiş reklamı kapalıdır; tarih gelince kendiliğinden açılır (sunucu saati, güncelleme gerekmez).
// Yeni reklam BAŞLATMAYI durdurur. Önceden izlenmiş reklamların doğrulaması (SSV), bekleyen ödüller ve günlük haklar değişmez.
import express from 'express';
import type { Store } from './store';

export interface AdPauseRec { until: number; by?: string; at?: number; reason?: string }
const MAX_MS = 366 * 86_400_000;
export class AdPause {
  constructor(private store: Store, private now: () => number = Date.now, private def = 0) {}
  /** Yönetici kaydı yoksa sunucunun varsayılan tarihi geçerlidir. */
  async rec(): Promise<AdPauseRec> { const r = (await this.store.kvGet('ads:pause').catch(() => undefined)) as AdPauseRec | undefined; return r && Number.isFinite(r.until) ? r : { until: this.def }; }
  async state() { const r = await this.rec(); const t = this.now(); return { paused: r.until > t, until: r.until > t ? r.until : 0, serverNow: t }; }
  async on() { return (await this.state()).paused; }
  /** until: ms (0 = hemen aç). En fazla 1 yıl; süresiz kapatma yoktur. */
  async set(until: unknown, by: string, reason: unknown): Promise<{ ok: true; until: number } | { error: string }> {
    const rs = String(reason ?? '').trim().slice(0, 200); if (rs.length < 3) return { error: 'reason_required' }; if (typeof until !== 'number' || !Number.isFinite(until) || until < 0) return { error: 'invalid' };
    const t = this.now(); if (until !== 0 && (until <= t || until > t + MAX_MS)) return { error: 'invalid_date' }; await this.store.kvPut('ads:pause', { until, by, at: t, reason: rs }); return { ok: true, until };
  }
}
/** Reklam başlatan uçlar ve eski istemcilerin tanıdığı "kapalı" kodları. */
const STARTS: [string, string][] = [['/api/disc/ad/start', 'ads_disabled'], ['/api/adpack/start', 'disabled'], ['/api/clan/don/ad/start', 'ads_disabled'], ['/api/ads/start', 'ads_disabled'], ['/api/vd/deal/:id/ad/start', 'ads_off']];
/** Reklam uçlarından ÖNCE kaydedilmelidir. */
export function registerAdPause(app: express.Express, svc: AdPause, admin: express.RequestHandler) {
  app.get('/api/ads/pause', async (_q, r) => { r.setHeader('Cache-Control', 'no-store'); r.json(await svc.state()); });
  for (const [p, code] of STARTS) app.post(p, async (_q, r, next) => { const s = await svc.state(); if (!s.paused) return next(); r.status(409).json({ ok: false, error: code, err: code, paused: true, until: s.until }); });
  app.get('/admin/ads-pause', admin, async (_q, r) => r.json({ ...(await svc.state()), rec: await svc.rec() }));
  app.put('/admin/ads-pause', admin, async (q, r) => { const o = await svc.set(q.body?.until, String((q as any).admin?.name || 'admin'), q.body?.reason); r.status('error' in o ? 400 : 200).json(o); });
}
