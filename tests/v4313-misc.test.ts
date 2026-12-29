import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { Promo } from '../server/src/promo';
import { FeedbackService } from '../server/src/feedback';
const rd = (f: string) => readFileSync(f, 'utf8');
describe('V4.3.13 genel', () => {
  it('yönetim hediyesi: kişiye hak yazılır, aynı hediye tek sefer alınır', async () => {
    const st = new MemoryStore(); const pr = new Promo(st, () => 1000 as any); const r: any = await pr.grantDirect([5, 6], 5000, 10, 'Test', 'adm'); expect(r).toMatchObject({ ok: true, n: 2 });
    const h = await pr.history(5); expect(h[0].rewards).toEqual([{ type: 'money', amount: 5000 }, { type: 'diamonds', amount: 10 }]); expect(h[0].claimed).toBe(false);
    expect(((await pr.grantDirect([5], 0, 0, 'x', 'a')) as any).error).toBe('invalid');
    const c1: any = await pr.claim(5, h[0].id); expect(c1.ok).toBe(true); const c2: any = await pr.claim(5, h[0].id); expect(c2.replay || c2.error).toBeTruthy();
  });
  it('hata/öneri metinlerinde bağlantı reddedilir (video alanı hariç)', async () => {
    const st = new MemoryStore(); const fb = new FeedbackService(st, () => Date.now(), {});
    const base = { cat: 'bug', text: 'Uygulama açılırken donuyor, ekran siyah kalıyor', ver: '1.0', platform: 'web', title: 'Donma sorunu' };
    expect(((await fb.submit(1, { ...base, text: 'bak https://evil.example.com/x çok kötü' })) as any).error).toBe('link_not_allowed');
    expect(((await fb.submit(1, { ...base, steps: 'www.site.com adresine git' })) as any).error).toBe('link_not_allowed');
    const ok: any = await fb.submit(2, { ...base, video: 'https://www.youtube.com/watch?v=abc' }); expect(ok.error).not.toBe('link_not_allowed');
  });
  it('arayüz: ek paket → Takviyeler, kart çevir yazısı yok, SVG ikonlar, hesap kartı, kariyer ekranı, klan kapat/başvur altta', () => {
    expect(rd('web-app/src/screens/discipline.tsx')).toContain("go('market', { tab: 'takviyeler' })");
    expect(rd('web-app/src/screens/clanApplyUi.tsx')).toContain('GIcon'); expect(rd('web-app/src/screens/clanApplyUi.tsx')).not.toContain('Kişisel Davet Bağlantın'); expect(rd('web-app/src/screens/clanApplyUi.tsx')).toContain('cl3-foot');
    const pf = rd('web-app/src/screens/profile.tsx'); expect(pf).toContain('Hesap ve Güvenlik'); expect(pf).toContain('SignOutDialog'); expect(rd('web-app/src/ui/SignOutDialog.tsx')).toContain('çıkış yapılsın mı?'); expect(pf).toContain("go('managerCareer')");
    expect((pf.match(/\{s\.club\.name\}<\/div>/g) || []).length).toBe(0);
    const mc = rd('web-app/src/screens/managerCareer.tsx'); expect(mc).toContain('Klan geçmişi'); expect(mc).not.toMatch(/p\.name|players\.map/);
    const fx = rd('web-app/src/ui/FeedbackUi.tsx'); expect(fx).toContain("kind: 'gem'"); expect(rd('web-app/src/screens/feedback.tsx')).toContain('fb-file');
    expect(rd('web-app/src/styles.css')).toContain('color-scheme:dark');
  });
  it('admin: önem Türkçe + altın, hediye ve moderasyon görünümleri, modern uyarı', () => {
    const a = rd('admin-panel/index.html'); expect(a).toContain("['small','Küçük','bug_small']"); expect(a).toContain('async gifts('); expect(a).toContain('async automod('); expect(a).toContain('window.alert=function');
    expect(rd('server/src/feedback.ts')).toContain('kilitleme/kapatma oyuncuya bildirim göndermez');
  });
});
