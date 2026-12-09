import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';

const ON = S.mergeDiscCfg({ adsEnabled: true });
const use = (o: Partial<S.DayUse> = {}): S.DayUse => ({ day: 1, total: 0, cat: 0, players: [], ...o });
describe('disiplin kuralları', () => {
  it('reklam gereksinimleri: sarı 1, ikinci sarı 2, normal kırmızı 3; ağır ve kurul reklamla kaldırılamaz', () => {
    expect([S.adsNeeded('yellowAcc'), S.adsNeeded('secondYellow'), S.adsNeeded('redNormal'), S.adsNeeded('redSevere'), S.adsNeeded('board')]).toEqual([1, 2, 3, 0, 0]);
    expect(S.adAllowed(use(), 'p1', 'redSevere', ON)).toEqual({ ok: false, reason: 'not_removable_by_ad' }); expect(S.adAllowed(use(), 'p1', 'board', ON)).toEqual({ ok: false, reason: 'not_removable_by_ad' });
  });
  it('reklam sağlayıcı uygunluğu doğrulanana kadar varsayılan KAPALI', () => { expect(S.DEFAULT_DISC_CFG.adsEnabled).toBe(false); expect(S.adAllowed(use(), 'p', 'yellowAcc')).toEqual({ ok: false, reason: 'ads_disabled' }); });
  it('günlük sınırlar: kategori 5, toplam 10, günde en fazla 2 futbolcu; aynı oyuncuya devam serbest', () => {
    expect(S.adAllowed(use({ cat: 5 }), 'p', 'yellowAcc', ON)).toEqual({ ok: false, reason: 'category_limit' }); expect(S.adAllowed(use({ total: 10 }), 'p', 'yellowAcc', ON)).toEqual({ ok: false, reason: 'total_limit' });
    expect(S.adAllowed(use({ players: ['a', 'b'] }), 'c', 'yellowAcc', ON)).toEqual({ ok: false, reason: 'player_limit' }); expect(S.adAllowed(use({ players: ['a', 'b'] }), 'a', 'redNormal', ON).ok).toBe(true);
  });
  it('örnek: sarı için 1 + kırmızı için 3 = 4 reklam, ikinci oyuncuya kadar; üçüncü oyuncu reddedilir', () => {
    const u = use({ total: 4, cat: 4, players: ['a', 'b'] }); expect(S.canComplete(u, 'c', 'yellowAcc', 0, ON).reason).toBe('player_limit'); expect(S.canComplete(u, 'a', 'redNormal', 3, ON).ok).toBe(true);
  });
  it('yeterli hak yoksa işlem baştan tamamlanamaz görünür (kalan ilerleme hesaba katılır)', () => {
    expect(S.canComplete(use({ total: 8, cat: 3 }), 'a', 'redNormal', 0, ON)).toMatchObject({ ok: false, reason: 'not_enough_daily_ads', remainingAds: 3 }); expect(S.canComplete(use({ total: 8, cat: 3 }), 'a', 'redNormal', 1, ON).ok).toBe(true);
  });
  it('ürün kuralları: sarı affı yalnız sarı, kırmızı indirimi yalnız kırmızı; ağır ceza ve cezasız oyuncu reddedilir; klan maçında kullanılamaz', () => {
    expect(S.productUse('yellowPardon', { kind: 'yellowAcc', left: 1 })).toEqual({ ok: true, after: 0 }); expect(S.productUse('yellowPardon', { kind: 'redNormal', left: 2 }).reason).toBe('wrong_kind');
    expect(S.productUse('redReduce', { kind: 'redNormal', left: 2 })).toEqual({ ok: true, after: 1 }); expect(S.productUse('redReduce', { kind: 'redSevere', left: 4 }).reason).toBe('severe');
    expect(S.productUse('redReduce', { kind: 'redNormal', left: 0 }).reason).toBe('no_penalty'); expect(S.productUse('yellowPardon', { kind: 'yellowAcc', left: 1 }, true).reason).toBe('official_clan');
  });
  it('itiraz: aynı kayıt hep aynı sonuç; ağır ceza tam kaldırılamaz; para sonucu belirlemez; sonuç cezaya doğru uygulanır', () => {
    const p = { id: 'P1', kind: 'yellowAcc' as const, severity: 1 as const, minute: 10, total: 1 }; const a = S.evaluateAppeal(p, { yellow: 0, red: 0 }); for (let i = 0; i < 5; i++) expect(S.evaluateAppeal(p, { yellow: 0, red: 0 })).toBe(a);
    for (let i = 0; i < 200; i++) expect(S.evaluateAppeal({ id: `S${i}`, kind: 'redSevere', severity: 3, minute: 5, total: 4 }, { yellow: 0, red: 0 })).not.toBe('accepted');
    const res = new Set<string>(); for (let i = 0; i < 300; i++) res.add(S.evaluateAppeal({ id: `R${i}`, kind: 'redNormal', severity: 2, minute: 50, total: 2 }, { yellow: 1, red: 0 })); expect(res.size).toBeGreaterThanOrEqual(2);
    expect(S.appealLeft('accepted', 3)).toBe(0); expect(S.appealLeft('partial', 3)).toBe(2); expect(S.appealLeft('rejected', 3)).toBe(3); expect(S.appealLeft('partial', 1)).toBe(0);
  });
  it('sınıflandırma ve yapılandırma birleştirme güvenli', () => {
    expect(S.classify({ secondYellow: true, red: true, matches: 1 })).toBe('secondYellow'); expect(S.classify({ secondYellow: false, red: true, matches: 3 })).toBe('redSevere'); expect(S.classify({ secondYellow: false, red: true, matches: 2 })).toBe('redNormal');
    const c = S.mergeDiscCfg({ totalAdsPerDay: -4, prices: { yellowPardon: 12 }, adsRequired: { redNormal: 'x' } }); expect(c.totalAdsPerDay).toBe(10); expect(c.prices.yellowPardon).toBe(12); expect(c.adsRequired.redNormal).toBe(3);
  });
  it('günlük yenilenme İstanbul 00:00', () => { const t = Date.UTC(2026, 0, 5, 20, 0); expect(S.resetInMs(t)).toBe(60 * 60_000); expect(S.istDay(t + 61 * 60_000)).toBe(S.istDay(t) + 1); });
});
