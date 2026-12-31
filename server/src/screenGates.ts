// V4.3.160 — Sekme durumları: yönetici bir ekranı "Yakında", "Bakımda" veya "Pasif" yapabilir; isteğe bağlı bitiş zamanı geri sayım gösterir.
// Süre SUNUCU saatiyle değerlendirilir (telefon saati etkisiz). Yönetici dışında kimse değiştiremez; her değişiklik denetim kaydına yazılır.
// Korumalı ekranlar (giriş, ana sayfa, ayarlar, profil…) kapatılamaz: oyuncu kendi hesabına erişimini kaybetmesin.
import express from 'express';
import type { Store } from './store';

export type GateState = 'active' | 'soon' | 'maint' | 'off';
export interface Gate { state: Exclude<GateState, 'active'>; until?: number; note?: string; by?: string; at?: number }
/** id → Türkçe ad (yönetim paneli listesi). İstemcideki ekran kimlikleriyle aynıdır. */
export const GATEABLE: Record<string, string> = {
  team: 'Takım', tactics: 'Taktik', league: 'Lig', matches: 'Maçlar', transfer: 'Transfer', training: 'Antrenman', market: 'Market', store: 'Mağaza', worldMarket: 'Dünya Transfer Pazarı',
  friends: 'Arkadaşlar ve Mesajlar', clan: 'Klan', chat: 'Sohbet', globalRank: 'Genel Sıralama', ranking: 'Sıralama', skorx: 'SkorX', academy: 'Akademi', locker: 'Soyunma Odası', scout: 'Gözlemci',
  press: 'Basın', fans: 'Taraftar', tickets: 'Bilet', sponsors: 'Sponsorlar', shop: 'Kulüp Mağazası', stadiumCatalog: 'Stadyum', career: 'Kariyer', achievements: 'Başarımlar', news: 'Haber Merkezi',
  calendar: 'Takvim', contracts: 'Sözleşmeler', fixtures: 'Fikstür', friendly: 'Hazırlık Maçı', camp: 'Kamp', social: 'Topluluk', online: 'Çevrimiçi', gmarket: 'Global Market', packs: 'Paketler', cards: 'Kartlar', loans: 'Krediler', bank: 'Banka', arena: 'Online Arena',
};
export const PROTECTED = new Set(['splash', 'lang', 'auth', 'club', 'home', 'settings', 'profile', 'saveSafety', 'feedback', 'support', 'banScreen']);
type Audit = (e: any) => Promise<void> | void;
const KEY = 'screengates:cfg';
export class ScreenGates {
  constructor(private store: Store, private now: () => number = Date.now, private audit: Audit = async () => {}) {}
  private async all(): Promise<Record<string, Gate>> { return (((await this.store.kvGet(KEY)) as { gates?: Record<string, Gate> } | undefined)?.gates) || {}; }
  /** Oyunculara açık görünüm: süresi dolan "yakında/bakımda" kapıları otomatik açılmış sayılır. */
  async publicView() { const t = this.now(); const g = await this.all(); const out: Record<string, { state: string; label?: string; until?: number; note?: string }> = {}; for (const [id, x] of Object.entries(g)) { if (x.until && x.state !== 'off' && x.until <= t) continue; out[id] = { state: x.state, label: GATEABLE[id] || id, ...(x.until ? { until: x.until } : {}), ...(x.note ? { note: x.note } : {}) }; } return { now: t, gates: out }; }
  async adminView() { return { now: this.now(), screens: Object.entries(GATEABLE).map(([id, label]) => ({ id, label })), gates: await this.all() }; }
  async set(screen: string, state: GateState, until: number | undefined, note: string | undefined, admin: string, reason: string): Promise<{ ok: true } | { error: string }> {
    if (PROTECTED.has(screen) || !Object.prototype.hasOwnProperty.call(GATEABLE, screen)) return { error: 'invalid_screen' };
    if (!['active', 'soon', 'maint', 'off'].includes(state)) return { error: 'invalid' };
    const t = this.now(); if (until !== undefined && (!Number.isFinite(until) || until <= t || until > t + 366 * 86_400_000)) return { error: 'invalid_time' };
    const n = String(note || '').replace(/[<>]/g, '').trim().slice(0, 120);
    const cur = (((await this.store.kvGet(KEY)) as { gates?: Record<string, Gate> } | undefined)?.gates) || {}; const before = cur[screen] || null; const next = { ...cur };
    if (state === 'active') delete next[screen]; else next[screen] = { state, ...(until && state !== 'off' ? { until: Math.round(until) } : {}), ...(n ? { note: n } : {}), by: admin, at: t };
    await this.store.kvPut(KEY, { gates: next });
    await this.audit({ admin, method: 'PUT', path: '/admin/screen-gates', status: 200, target: screen, before, after: next[screen] || null, reason });
    return { ok: true };
  }
}
export function registerScreenGates(app: express.Express, svc: ScreenGates, admin: express.RequestHandler) {
  const who = (q: express.Request) => String((q as any).admin?.name || (q as any).adminName || 'admin');
  app.get('/api/screen-gates', async (_q, r) => { r.setHeader('Cache-Control', 'no-store'); r.json(await svc.publicView()); });
  app.get('/admin/screen-gates', admin, async (_q, r) => r.json(await svc.adminView()));
  app.put('/admin/screen-gates', admin, async (q, r) => {
    const b = q.body || {}; const reason = String(b.reason || '').trim(); if (reason.length < 3) return r.status(400).json({ error: 'reason_required' });
    const res = await svc.set(String(b.screen || ''), String(b.state || '') as GateState, b.until === undefined || b.until === null || b.until === '' ? undefined : Number(b.until), b.note === undefined ? undefined : String(b.note), who(q), reason.slice(0, 200));
    r.status('error' in res ? 400 : 200).json(res);
  });
}
