import { describe, it, expect } from 'vitest';
import * as Shop from '../web-app/src/game/shop';
import * as K from '../web-app/src/game/cards';
import * as P from '../web-app/src/game/packs';
import { mkSave } from './simlib';

describe('08/14/15 mağaza kutuları ve para birimleri', () => {
  it('benzersiz kimlik/isim; içerik sabit; altın düşer, kartlar gelir; yetersiz altında hiçbir şey değişmez', () => {
    expect(new Set(Shop.BUNDLES.map((b) => b.id)).size).toBe(Shop.BUNDLES.length); expect(new Set(Shop.BUNDLES.map((b) => b.name[0])).size).toBe(Shop.BUNDLES.length);
    const s = mkSave('M-TR-4'); expect(Shop.buy(s, 'shotBox')).toMatchObject({ ok: false, err: 'no_gold' }); expect(K.total(s)).toBe(0);
    (s as any).gold = 20; expect(Shop.buy(s, 'shotBox').ok).toBe(true); expect((s as any).gold).toBe(12); expect(K.count(s, 'shot', 'bronze')).toBe(3);
  });
  it('günlük sınır, fiyat değişimi, bilinmeyen ürün; elmas altına dönüşmez ve harcanmaz', () => {
    const s = mkSave('M-TR-4'); (s as any).gold = 500; const dia = s.diamonds; expect(Shop.buy(s, 'shotBox', 1)).toMatchObject({ err: 'price_changed' }); expect(Shop.buy(s, 'nope')).toMatchObject({ err: 'unknown' });
    for (let i = 0; i < 3; i++) expect(Shop.buy(s, 'shotBox').ok).toBe(true); expect(Shop.buy(s, 'shotBox')).toMatchObject({ ok: false, err: 'limit' }); expect(s.diamonds).toBe(dia);
    (s as any).cal = { season: s.season, day: 5, credit: 0 }; expect(Shop.buy(s, 'shotBox').ok).toBe(true);
  });
  it('test altıyla alınan kutu test havuzuna girer; test kapanınca kullanılamaz', () => {
    const s = mkSave('M-TR-4'); K.setTestMode(s, true); P.grantTestGold(s, 100); expect(Shop.buy(s, 'xpBox').ok).toBe(true); expect(K.count(s, 'xp', 'silver')).toBe(3); K.setTestMode(s, false); expect(K.count(s, 'xp', 'silver')).toBe(0);
  });
});
