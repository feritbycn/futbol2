// Bildirim ayarları (yönetim paneli): saklama süresi, telefon bildirimi saatlik sınırı ve yeni kullanıcı varsayılan telefon tercihleri.
import express from 'express';
import type { Store } from './store';
export const CATS_ALL = ['match', 'tournament', 'transfer', 'health', 'develop', 'sponsor', 'message', 'clan', 'system'] as const;
export interface NotifCfg { retentionDays: number; pushHourly: number; pushDefaults: Record<string, boolean> }
const n = (v: any, lo: number, hi: number, d: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.round(x))) : d; };
const b = (v: any, d: boolean) => (v === true || v === 1 || v === '1' ? true : v === false || v === 0 || v === '0' ? false : d);
export function mergeNotifCfg(o: any): NotifCfg { const x = o || {}; return { retentionDays: n(x.retentionDays, 1, 365, 30), pushHourly: n(x.pushHourly, 0, 60, 8), pushDefaults: Object.fromEntries(CATS_ALL.map((c) => [c, b(x.pushDefaults?.[c], true)])) }; }
export class NotifCfgService { constructor(private store: Store) {}
  async cfg() { return mergeNotifCfg(await this.store.kvGet('notifcfg')); }
  async setCfg(o: any) { const cur = await this.cfg(); const c = mergeNotifCfg({ ...cur, ...(o || {}), pushDefaults: { ...cur.pushDefaults, ...(o?.pushDefaults || {}) } }); await this.store.kvPut('notifcfg', c); return c; }
}
export function registerNotifCfg(app: express.Express, svc: NotifCfgService, admin: express.RequestHandler) {
  app.get('/api/notif/config', async (_q, r) => r.json({ cfg: await svc.cfg() }));
  app.get('/admin/notif-cfg', admin, async (_q, r) => r.json(await svc.cfg())); app.put('/admin/notif-cfg', admin, async (q, r) => r.json(await svc.setCfg(q.body)));
}
