import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
describe('V4.3.123 klan üye sayısı ve savaş başlatma sekmesi', () => {
  it('klan genel bakış üye sayısı yapay zekâ oyuncularını içerir (sunucu /clan/me)', () => { const r = rd('server/src/clanRoutes.ts'); expect(r).toContain('memberCount: Object.keys(c.members).length + aiN, aiCount: aiView ? aiN : 0'); });
  it('Savaş Başlat sekmesi yetkisiz üyeye de görünür; nedenini açıklar, buton kapalıdır (yetki sunucuda denetlenir)', () => {
    const w = rd('web-app/src/screens/clanWars.tsx'); expect(w).toContain("['start', L('Savaş Başlat', 'Start')]"); expect(w).toContain('Savaş Ara (yetkin yok)'); expect(w).toContain('disabled>{L(\'Savaş Ara (yetkin yok)\''); expect(rd('server/src/war.ts')).toContain("if (!this.isManager(c, uid)) return { error: 'forbidden' }");
  });
});
