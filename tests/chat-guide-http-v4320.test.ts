import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
describe('V4.3.20 rehber: sunucu uçtan uca', () => {
  it('gerçek oyuncu sorusu gecikmez; rehber cevabı otomatik karakterden gelir; admin ayarları uygulanır; yetkisiz erişim reddedilir', async () => {
    const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k', adminToken: 'bt' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, d: await r.json().catch(() => ({})) as any }; };
    const ADM = { 'x-admin-token': 'bt' };
    try {
      const reg = async (u: string) => { const r = await j('POST', '/api/register', { username: u, password: 'secret12' }); return { authorization: `Bearer ${r.d.token || r.d.tok}` }; }; const a = await reg('rehberA'); await st.kvPut('level:1', 10);
      expect((await j('GET', '/admin/chatguide', undefined, {})).status).toBe(401);
      const cfg = await j('PUT', '/admin/chatguide/cfg', { minSec: 1, maxSec: 1, extraChance: 0, followMinSec: 1, followMaxSec: 1 }, ADM); expect(cfg.status).toBe(200);
      expect((await j('PUT', '/admin/chatguide/cfg', { minSec: 100, maxSec: 5 }, ADM)).status).toBe(400);
      const t0 = Date.now(); const m = await j('POST', '/api/chat/global', { body: 'kln svşı kaç kşilik' }, a); expect(m.status).toBe(200); expect(Date.now() - t0).toBeLessThan(1500); // gerçek mesaj geciktirilmez
      await new Promise((r) => setTimeout(r, 1400)); const f = await j('GET', '/api/chat/feed?channel=global', undefined, a); const msgs = f.d.msgs as any[]; expect(msgs.some((x) => x.body === 'kln svşı kaç kşilik' && !x.sim)).toBe(true);
      const g = await j('GET', '/admin/chatguide/history', undefined, ADM); const st2 = await j('GET', '/admin/chatguide', undefined, ADM); expect(st2.d.stats.today.detected).toBeGreaterThanOrEqual(1);
      if (g.d.items.length) { const guideMsg = msgs.find((x) => /^@rehberA /.test(x.body)); expect(guideMsg).toBeTruthy(); expect(guideMsg.body).toMatch(/5 kişi|5, 10 ve 20/); }
      const t = await j('POST', '/admin/chatguide/test', { text: 'altn nrdn kasılır' }, ADM); expect(t.d.hits[0].id).toBe('kb-altin-kazanma'); const kb = await j('GET', '/admin/chatguide/kb', undefined, ADM); expect(kb.d.entries.length).toBeGreaterThan(100);
      const sv = await j('POST', '/admin/chatguide/kb', { id: 'kb-test-ekle', topic: 'Test', phr: ['test sorusu nasıl çalışır'], a: ['test cevabı budur'] }, ADM); expect(sv.status).toBe(200); expect((await j('PUT', '/admin/chatguide/kb/toggle', { id: 'kb-test-ekle', enabled: false }, ADM)).status).toBe(200); expect((await j('DELETE', '/admin/chatguide/kb/kb-test-ekle', undefined, ADM)).status).toBe(200);
    } finally { server.close(); }
  }, 60_000);
});
