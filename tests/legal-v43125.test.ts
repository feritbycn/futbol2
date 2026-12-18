import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { privacyPage, termsPage } from '../server/src/legal';

describe('V4.3.125 Aşama 13: gizlilik / koşullar / UGC uyumu', () => {
  it('sayfalar herkese açık (giriş gerekmez), güvenli başlıklarla; silme yolu ve saklama istisnaları yazılı', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const b = `http://127.0.0.1:${(server.address() as any).port}`;
    try {
      const g = await fetch(b + '/gizlilik'); const gh = await g.text(); expect(g.status).toBe(200); expect(g.headers.get('content-security-policy')).toContain("default-src 'none'");
      for (const k of ['Hesabı sil', '/hesap-sil', 'anonim', 'Google Play', '13 yaş', 'silinir', 'Merkezi defter']) expect(gh, k).toContain(k);
      const t = await fetch(b + '/kosullar'); const th = await t.text(); expect(t.status).toBe(200); for (const k of ['nakit değeri yoktur', 'şikayet edebilir', 'engelleyebilirsiniz', 'itiraz', 'Kalıcı yasak otomatik verilmez']) expect(th, k).toContain(k);
    } finally { server.close(); }
  });
  it('iletişim: PRIVACY_EMAIL varsa gösterilir ve kaçışlanır; yoksa uygulama içi destek yolu yazılır (sahte adres yok)', () => {
    expect(privacyPage({ PRIVACY_EMAIL: 'gizlilik@ornek.com' })).toContain('mailto:gizlilik@ornek.com'); expect(privacyPage({ PRIVACY_EMAIL: '<x>"' })).not.toContain('<x>"');
    const none = privacyPage({}); expect(none).toContain('Şikayetlerim'); expect(none).not.toContain('mailto:'); expect(termsPage({})).toContain('Şikayetlerim');
  });
  it('kullanıcı içeriği korumaları gerçekten var: sohbet şikayeti, engelleme, itiraz, otomatik filtre; kalıcı yasak otomatik değil', () => {
    const app = readFileSync('server/src/app.ts', 'utf8'); expect(app).toContain("'/api/chat/report'"); expect(app).toContain("'/api/chat/appeal'"); expect(app).toContain('const amod = new AutoMod');
    const soc = readFileSync('server/src/socialRoutes.ts', 'utf8') + readFileSync('server/src/social.ts', 'utf8'); expect(soc).toMatch(/block/i);
    expect(readFileSync('web-app/src/screens/saveSafety.tsx', 'utf8')).toContain("'/gizlilik'");
  });
});
