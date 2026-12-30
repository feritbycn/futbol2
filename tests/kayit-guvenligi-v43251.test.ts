import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as SG from '../web-app/src/game/saveguard';
const rd = (p: string) => readFileSync(p, 'utf8');
describe('V4.3.251 Kayıt Güvenliği ekranı', () => {
  it('kullanıcıya açık kayıt dışa/içe aktarma ve demo seçenekleri yok', () => {
    for (const f of ['screens/saveSafety.tsx', 'screens/more.tsx', 'screens/support.tsx', 'game/store.ts']) expect(rd(`web-app/src/${f}`)).not.toMatch(/dışa aktar|içe aktar|importText|createObjectURL|settings\.(export|reset|assets)/i);
    expect((SG as any).importText).toBeUndefined();
  });
  it('geri yükleme, buluttan yükleme ve tüm cihazlardan çıkış onay ister; hesap silme SİL yazdırır', () => {
    const s = rd('web-app/src/screens/saveSafety.tsx'); const part = (a: string) => s.slice(s.indexOf(a), s.indexOf(a) + 420); for (const a of ['const restore =', 'const askPull =', 'const outAll =']) expect(part(a)).toContain('askConfirm('); expect(s).toContain('onClick={() => void askPull()}'); expect(s).toContain("['SİL', 'SIL', 'DELETE']"); expect(s).not.toMatch(/window\.confirm|[^k]confirm\(/i);
  });
  it('Hesap ve Veri sekmesinde Google/Facebook giriş-çıkış var', () => { const m = rd('web-app/src/screens/more.tsx'); expect(m.slice(m.indexOf("{tab === 'acct'"))).toContain('<AccountBody />'); const a = rd('web-app/src/screens/account.tsx'); expect(a).toContain("['google', 'facebook']"); expect(a).toContain('SignOutDialog'); });
});
