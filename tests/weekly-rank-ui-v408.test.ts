import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { countdownText } from '../web-app/src/screens/globalRank';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('Aşama 53: haftalık sıralama ekranı', () => {
  it('başlık, sekmeler, arama yok, Benim Sıram yeni kart, sunucu zamanı', () => {
    const g = rd('web-app/src/screens/globalRank.tsx'); expect(g).toContain("'Haftalık Sıralama'"); expect(g).toContain("'Bireysel'"); expect(g).toContain("'Klanlar'"); expect(g).not.toContain('placeholder'); expect(g).toContain('BU HAFTAKİ SIRAN'); expect(g).toContain('Henüz bir klana katılmadın.'); expect(g).toContain('Sıralamaya henüz girmedin.'); expect(g).toContain('serverNow'); expect(g).toContain('Sıralamanın yenilenmesine kalan süre');
    expect(rd('web-app/src/screens/main.tsx')).not.toContain('<RankCard />'); expect(rd('web-app/src/screens/rankCard.tsx')).toContain("go('globalRank')");
  });
  it('geri sayım biçimleri: gün, saat, saniye', () => {
    expect(countdownText(5 * 86400e3 + 8 * 3600e3 + 32 * 60e3)).toBe('05 Gün : 08 Saat : 32 Dakika'); expect(countdownText(8 * 3600e3 + 32 * 60e3)).toBe('08 Saat : 32 Dakika'); expect(countdownText(32 * 60e3 + 18e3)).toBe('32 Dakika : 18 Saniye'); expect(countdownText(-5)).toBe('00 Dakika : 00 Saniye');
  });
});
