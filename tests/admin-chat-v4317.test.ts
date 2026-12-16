import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
const R = (p: string) => readFileSync(p, 'utf8');
describe('V4.3.17 Sohbet Yönetimi (yönetim paneli)', () => {
  it('sunucu: ayarlar kaydedilir ve gerçekten uygulanır; mesaj geçmişi ve ceza listesi çalışır', async () => {
    let t = 1_800_000_000_000; const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k', adminToken: 'adm', now: () => t } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const A = { 'x-admin-token': 'adm' };
    const j = async (m: string, p: string, b?: any, h: any = A) => { const r = await fetch(url + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: (await r.json().catch(() => ({}))) as any }; };
    try {
      // genel + kanal sınırları
      const c0 = (await j('GET', '/admin/chat/cfg')).d.cfg; const o = JSON.parse(JSON.stringify(c0)); o.readOnly = true; o.channels.dm = false; o.minLevel.global = 4; o.maxLen.clan = 111; o.cooldownSec.dm = 9; o.filter = !c0.filter; o.spam = !c0.spam; o.ai.enabled = false; o.reason = 'test ayar';
      expect((await j('PUT', '/admin/chat/cfg', o)).s).toBe(200); const c1 = (await j('GET', '/admin/chat/cfg')).d.cfg; expect(c1).toMatchObject({ readOnly: true, channels: { dm: false }, minLevel: { global: 4 }, maxLen: { clan: 111 }, cooldownSec: { dm: 9 }, filter: !c0.filter, spam: !c0.spam }); expect(c1.ai.enabled).toBe(false);
      // yapay zekâ sohbeti (karşılıklı sohbet ayarları)
      expect((await j('PUT', '/admin/chatconv/cfg', { reason: 'test ayar', cfg: { indep: false, conv: false, r1: [20, 40], newMin: 4, newMax: 9 } })).s).toBe(200); const cv = (await j('GET', '/admin/chatconv')).d; expect(cv.cfg).toMatchObject({ indep: false, conv: false, r1: [20, 40], newMin: 4, newMax: 9 }); expect(cv.total).toBeGreaterThanOrEqual(2000);
      // moderasyon
      expect((await j('PUT', '/admin/automod/cfg', { reason: 'test ayar', link: false, phone: false, warnLimit: 5, muteMin: [10, 20, 30] })).s).toBe(200); const am = (await j('GET', '/admin/automod')).d.cfg; expect(am).toMatchObject({ link: false, phone: false, warnLimit: 5, muteMin: [10, 20, 30] });
      expect((await j('PUT', '/admin/chat/sys', { enabled: false, everySec: 1800, reason: 'test ayar' })).s).toBe(200); expect((await j('GET', '/admin/chat/sys')).d.cfg).toMatchObject({ enabled: false, everySec: 1800 });
      // mesaj geçmişi: kullanıcı + otomatik; filtre
      await st.kvPut('gchat:m:0000000001', { id: 1, ts: t - 5000, uid: 77, name: 'Takım A', body: 'merhaba herkese' }); await st.kvPut('gchat:m:0000000002', { id: 2, ts: t - 3000, uid: -9, name: 'Bot FK', body: 'selam', sim: true, logo: 'arma_01', conv: 'CV-0001' });
      await st.kvPut('soc:reports', [{ id: 1, snap: { channel: 'global', msg: { id: 1 } } }]);
      const h = (await j('GET', '/admin/chat/history')).d; expect(h.total).toBe(2); expect(h.items[0]).toMatchObject({ channel: 'global', status: 'auto', who: expect.stringContaining('Otomatik karakter') }); expect(h.items[1]).toMatchObject({ status: 'reported', reported: true });
      expect((await j('GET', '/admin/chat/history?kind=user')).d.total).toBe(1); expect((await j('GET', '/admin/chat/history?reported=1')).d.total).toBe(1); expect((await j('GET', '/admin/chat/history?q=selam')).d.total).toBe(1);
      expect((await j('GET', '/admin/chat/history', undefined, {})).s).toBe(401); // yetkisiz erişim
      // cezayı kaldır
      await st.kvPut('soc:mute:77', t + 600_000); expect((await j('POST', '/admin/automod/user/77', { action: 'clear_mute', reason: 'test kaldır' })).s).toBe(200); expect(await st.kvGet('soc:mute:77')).toBeUndefined();
    } finally { server.close(); }
  }, 60_000);
  it('arayüz: sekmeler, kartlar, sabit kaydetme çubuğu, uyarı ve duyarlı yerleşim; mevcut işlevler korunur', () => {
    const a = R('admin-panel/index.html'); const i = a.indexOf('async chatcfg(el){'), v = a.slice(i, a.indexOf(' async wkrew(el){'));
    for (const k of ['Genel Ayarlar', 'Yapay Zekâ Sohbeti', 'Moderasyon', 'Mesaj Geçmişi', 'Uyarılar ve Cezalar', 'Global sohbet', 'Klan sohbeti', 'Özel mesajlar', 'Minimum menajer seviyesi', 'Maksimum karakter', 'Mesaj bekleme süresi', 'Bağımsız mesajlar', 'Karşılıklı sohbetler', 'Toplam sohbet senaryosu', 'Tamamlanan konuşma', 'Senaryo düzenleme ve inceleme', 'Küfür filtresi', 'Telefon numarası engelleme', 'Link engelleme', 'Spam koruması', 'Engellenen kelime listesi', 'Otomatik sistem moderatörü', 'Uyarı sınırı', 'Kademeli susturma süreleri', 'Cezayı kaldır', 'İşlemi yapan', 'Kaydedilmemiş değişiklikler var', 'Ayarlar sunucuya kaydedildi', '/admin/chat/history', '/admin/chat/mute', '/admin/chatpool']) expect(v).toContain(k);
    expect(a).toContain('.cm-grid.g3'); expect(a).toMatch(/@media \(max-width:760px\)\{\.cm-grid\.g2/); expect(a).toContain('.cm-bar{position:fixed'); expect(a).not.toMatch(/<textarea/i); expect(a).toContain("api('/api/admin/social/reports/'+b.dataset.d+'/detail')");
    expect(R('server/src/adminAuth.ts')).toContain('admin\\/chat\\/history');
    expect(R('web-app/src/ui/SplashRank.tsx')).toContain('onError={() => setBad(true)}');
  });
});
