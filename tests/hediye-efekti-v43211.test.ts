import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { isGainToast } from '../web-app/src/game/gainWatch';
describe('V4.3.211 altın/elmas hediyesi uyarı yerine kazanç efektiyle', () => {
  it('yalnız para içeren ödül metni bildirim açmaz', () => {
    for (const m of ['Gün 4 ödülü: 50,000 Altın', 'Gün 2 ödülü: 10 💎', 'Günlük hediye: 3,000 Altın', 'Eğitim ödülü: 25.000 Altın', 'Day 4 reward: 50,000 Altın', 'Daily gift: 3,000 Altın']) expect(isGainToast(m), m).toBe(true);
  });
  it('paket, oyuncu, hata ve satış mesajları bildirim olarak kalır', () => {
    for (const m of ['Gün 3 ödülü: Gümüş paket', 'Gün 3 ödülü: Altın paket', 'Gün 7 ödülü: Ali Kaya (78)', 'Bugünkü ödülü aldın; yarın devam.', 'Hediye zaten alındı.', 'Satıldı: +5.000 Altın', 'Yetersiz bakiye', 'Yeterli elmas yok.']) expect(isGainToast(m), m).toBe(false);
  });
  it('topluluk altın hediyesi de efektle', () => { expect(readFileSync('web-app/src/screens/community.tsx', 'utf8')).toContain("gift?.kind !== 'gold'"); });
});
