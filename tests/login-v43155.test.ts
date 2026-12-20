import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const ob = rd('web-app/src/screens/onboarding.tsx');
const auth = ob.slice(ob.indexOf('export function Auth()'), ob.indexOf('const PALETTE'));
describe('V4.3.155 giriş ekranı', () => {
  it('yalnız üç seçenek + gerekli metinler; e-posta/parola/sekme/şifremi unuttum/demo notu yok', () => {
    for (const s of ['Google ile devam et', 'Facebook ile devam et', 'Misafir olarak oyna', 'Misafir hesabını daha sonra bağlayabilirsin.', 'Futbol İmparatorluğu’na hoş geldin!', 'Kulübünü kur veya kaldığın yerden devam et.', 'Gizlilik Politikası', 'Kullanım Koşulları', 'MENAJER', 'veya']) expect(auth).toContain(s);
    for (const s of ['type="password"', 'type="email"', 'auth.demoNote', 'auth.forgot', 'auth.register', 'Şifremi unuttum', 'onb-auth']) expect(auth).not.toContain(s);
  });
  it('çift tıklama kilidi, yükleme göstergesi ve Facebook yapılandırılmamışsa devre dışı (sahte giriş yok)', () => {
    expect(auth).toContain('lock.current'); expect(auth).toContain('fa-spin'); expect(auth).toContain("off('facebook')"); expect(auth).toContain('prov.known && !prov[k]');
  });
  it('bağlantı koparsa yeni kayıt oluşturulmaz; mevcut hesap/ilerleme korunur', () => {
    expect(auth).toContain('a.offline'); expect(rd('web-app/src/game/oauthClient.ts')).toContain("if (m === 'offline') return { offline: true }");
  });
  it('yeni oyuncu takım kurma (club) ekranına, kayıtlı kulüp ana ekrana; misafir sunucu hesabı açar', () => {
    expect(auth).toContain("root(sv?.pendingClub ? 'club' : 'home')"); expect(auth).toContain("setSave(sv); root('club')"); expect(auth).toContain('ensureAccount');
  });
  it('eski hesaplar silinmez: kurtarma kodu yolu /api/recover + /api/login, kod bir kez gösterilir', () => {
    expect(ob).toContain('/api/recover'); expect(ob).toContain('/api/login'); expect(ob).toContain('recoveryCode'); expect(ob).not.toMatch(/DELETE|delete from/i);
  });
  it('yeni CSS safe-area env() kullanmaz; eski onb-auth kuralları kalktı', () => {
    const css = rd('web-app/src/styles.css'); const i = css.indexOf('V4.3.155: Giriş ekranı'); expect(i).toBeGreaterThan(0); expect(css.slice(i)).not.toContain('env(safe-area'); expect(css).not.toContain('.onb-auth');
  });
  it('hesap çakışması karşılaştırma ekranı ve oturum/çıkış/bağ kaldırma korunur', () => {
    expect(rd('web-app/src/game/oauthClient.ts')).toContain('switchAccount'); expect(rd('web-app/src/ui/AccountCompare.tsx').length).toBeGreaterThan(500);
  });
});
