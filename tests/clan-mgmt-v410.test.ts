import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs'; import { join } from 'node:path';
const rd = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');
describe('Aşama 65: klan yönetim paneli', () => {
  const c = rd('admin-panel/console.html');
  it('liste: Klanı Yönet, arama/filtre/sayfalama; 6 sekme; sebep zorunlu; kasa önizleme + tam sayı/negatif denetimi + çift tık engeli', () => {
    expect(c).toMatch(/Klanı Yönet/); for (const s of ['Genel', 'Üyeler', 'Kasa', 'Gelişim', 'Başvurular', 'Kayıtlar']) expect(c).toContain(`'${s}'`); expect(c).toMatch(/Önizleme: önceki/); expect(c).toMatch(/Number\.isSafeInteger\(amt\)/); expect(c).toMatch(/kg\.disabled=true/); expect(c).toMatch(/Sebep \(zorunlu\)/);
  });
  it('sunucu: tek klan detay uç noktası mevcut ve klan rolleri küresel rollerden ayrı', () => {
    const r = rd('server/src/adminOpsRoutes.ts'); expect(r).toMatch(/A\.get\('\/clans\/:id'/); expect(r).toMatch(/adminClanViewById/); expect(r).toMatch(/enum\(\['deputy', 'officer', 'member'\]\)/);
  });
});
