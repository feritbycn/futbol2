import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(p, 'utf8');
describe('V4.3.106 oyuncu maaşı haftalık düşülmez', () => {
  it('haftalık maaş kaydı yok; yenilemede imza primi hâlâ düşer; ekranlarda haftalık maaş satırı yok', () => {
    const c = rd('web-app/src/game/club.ts'); expect(c).not.toContain("amt: -wages, key: `wages:${s.season}:${R}`"); expect(c).toContain('HAFTALIK düşülmez');
    const k = rd('web-app/src/game/contracts.ts'); expect(k).toContain("C.book(s, { cat: 'contracts', amt: -bonus, key: `renew:"); // yenileme ödemesi korunur
    expect(rd('web-app/src/screens/more.tsx')).not.toContain("row('finance.wages', -wages)"); expect(rd('web-app/src/screens/club.tsx')).not.toContain("t('fin.up.wages')");
  });
});
