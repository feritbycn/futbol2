import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const main = readFileSync('web-app/src/screens/main.tsx', 'utf8'), card = readFileSync('web-app/src/ui/card.tsx', 'utf8');
describe('V4.3.76 Lig sekmesi başta, mevki uyarısı açıklaması', () => {
  it('Lig ilk sekme ve varsayılan; sıra belirgin', () => {
    expect(main).toContain("'asst'>('table')"); expect(main).toMatch(/const tabs: \[typeof tab, string, string\?\]\[\] = \[\['table'/); expect(main).toContain("Sıran: ${myRank}. / ${rows.length}");
  });
  it('uyarı simgesi tooltip ve sahanın altında neden notu', () => {
    expect(card).toContain('posWarnText'); expect(card).toContain('Mevki dışı: doğal mevkisi'); expect(main).toContain('PosWarnNote'); expect(main).toContain('Sarı uyarı işareti: oyuncu mevki dışında oynuyor');
  });
});
