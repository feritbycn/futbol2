import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';

describe('prestij / camia (16–17)', () => {
  it('prestij kademeleri sınırları', () => {
    const c: [number, string][] = [[0, 'Yerel'], [19, 'Yerel'], [20, 'Yükselen'], [39, 'Yükselen'], [40, 'Tanınmış'], [59, 'Tanınmış'], [60, 'Saygın'], [74, 'Saygın'], [75, 'Elit'], [89, 'Elit'], [90, 'Efsanevi'], [99, 'Efsanevi'], [100, 'Dünya Markası']];
    for (const [p, n] of c) expect(S.prestigeTier(p).name).toBe(n);
    expect(S.prestigeTier(-5).name).toBe('Yerel'); expect(S.prestigeTier(150).name).toBe('Dünya Markası'); expect(S.prestigeTier(NaN).name).toBe('Yerel');
  });
  it('camia unvanları sınırları', () => {
    const c: [number, string][] = [[0, 'Yerel Topluluk'], [999, 'Yerel Topluluk'], [1000, 'Yükselen Tribün'], [4999, 'Yükselen Tribün'], [5000, 'Şehrin Takımı'], [24999, 'Şehrin Takımı'], [25000, 'Bölgesel Güç'], [99999, 'Bölgesel Güç'], [100000, 'Ulusal Güç'], [249999, 'Ulusal Güç'], [250000, 'Büyük Camia'], [499999, 'Büyük Camia'], [500000, 'Dev Camia'], [999999, 'Dev Camia'], [1e6, 'Dünya Devi'], [4999999, 'Dünya Devi'], [5e6, 'Küresel İmparatorluk'], [9999999, 'Küresel İmparatorluk'], [1e7, 'Efsanevi Camia'], [1e12, 'Efsanevi Camia']];
    for (const [f, n] of c) expect(S.fanTitle(f).name).toBe(n);
  });
});
describe('taraftar büyümesi (15)', () => {
  it('prestij çarpanı 1–2,25', () => { expect(S.prestigeMult(0)).toBe(1); expect(S.prestigeMult(100)).toBe(2.25); expect(S.prestigeMult(500)).toBe(2.25); });
  it('galibiyet pozitif, mağlubiyet negatif, beraberlik nötr; asla negatif sayı yok', () => {
    const c = { fans: 10000, prestige: 30 };
    expect(S.fanDelta('win', c)).toBeGreaterThan(0); expect(S.fanDelta('draw', c)).toBe(0); expect(S.fanDelta('loss', c)).toBeLessThan(0);
    expect(S.applyFans(5, S.fanDelta('loss5', { fans: 5, prestige: 0 }))).toBeGreaterThanOrEqual(0);
    expect(S.applyFans(0, -100)).toBe(0);
  });
  it('olay sırası: güçlü rakibi yenmek > galibiyet; kupa olayları büyük; azalan getiri', () => {
    const c = { fans: 100000, prestige: 50 };
    expect(S.fanDelta('beatStrong', c)).toBeGreaterThan(S.fanDelta('win', c)); expect(S.fanDelta('world', c)).toBeGreaterThan(S.fanDelta('champions', c)); expect(S.fanDelta('champions', c)).toBeGreaterThan(S.fanDelta('europe', c)); expect(S.fanDelta('europe', c)).toBeGreaterThan(S.fanDelta('leagueCup', c));
    const smallPct = S.fanDelta('win', { fans: 2000, prestige: 20 }) / 2000, bigPct = S.fanDelta('win', { fans: 20_000_000, prestige: 20 }) / 20_000_000;
    expect(bigPct).toBeLessThan(smallPct);
  });
  it('küçük kulübe minimum gelişim; prestij çarpanı büyümeyi artırır ama 2,25x sınırını aşmaz', () => {
    expect(S.fanDelta('win', { fans: 10, prestige: 0 })).toBeGreaterThanOrEqual(3);
    const lo = S.fanDelta('win5', { fans: 1e6, prestige: 0 }), hi = S.fanDelta('win5', { fans: 1e6, prestige: 100 }); expect(hi / lo).toBeLessThanOrEqual(2.25 + 0.01); expect(hi).toBeGreaterThan(lo);
  });
  it('sadık taraftar kötü sonuçta daha az ayrılır', () => { expect(Math.abs(S.fanDelta('loss', { fans: 100000, prestige: 20, loyalty: 95 }))).toBeLessThan(Math.abs(S.fanDelta('loss', { fans: 100000, prestige: 20, loyalty: 5 }))); });
  it('aynı olay iki kez uygulanmaz; sabit üst sınır yok (10 milyar güvenli)', () => {
    const st = { fans: 10_000_000_000, seen: [] as string[] }; const a = S.applyFanEvent(st, 'm1', 'win', { prestige: 90 }); const b = S.applyFanEvent(st, 'm1', 'win', { prestige: 90 });
    expect(a).toBeGreaterThan(0); expect(b).toBe(0); expect(Number.isSafeInteger(st.fans)).toBe(true);
  });
});
describe('stadyum (34–38)', () => {
  it('10 model şartname değerleri', () => {
    expect(S.STADIUM_MODELS.length).toBe(10);
    expect(S.STADIUM_MODELS.map((m) => [m.capacity, m.stars, m.price])).toEqual([[1000, 1, 0], [5000, 1, 100000], [10000, 2, 250000], [18000, 2, 500000], [28000, 3, 1000000], [40000, 3, 2000000], [55000, 4, 4000000], [70000, 4, 7500000], [95000, 5, 15000000], [120000, 5, 30000000]]);
    expect(S.STADIUM_MODELS.map((m) => m.levelGain)).toEqual([100, 200, 350, 500, 750, 1000, 1250, 1500, 2000, 2500]);
  });
  it('seviye sınırsız: maliyet sonlu, artan, taşmaz; kapasite doygunluğa yaklaşır', () => {
    const m = S.modelById('city')!; let prev = 0;
    for (const L of [0, 1, 10, 50, 51, 100, 1000, 100000, 1e9]) { const c = S.upgradeCost(m, L); expect(Number.isSafeInteger(c)).toBe(true); expect(c).toBeGreaterThanOrEqual(prev); prev = c; }
    expect(S.upgradeCost(m, 1) / S.upgradeCost(m, 0)).toBeCloseTo(1.06, 1);
    const caps = [0, 1, 5, 50, 500].map((L) => S.capacityAt(m, L)); for (let i = 1; i < caps.length; i++) expect(caps[i]).toBeGreaterThanOrEqual(caps[i - 1]);
    expect(S.capacityAt(m, 1e6)).toBeLessThanOrEqual(S.physicalCap(m));
    const g1 = S.capacityAt(m, 1) - S.capacityAt(m, 0), g2 = S.capacityAt(m, 61) - S.capacityAt(m, 60); expect(g2).toBeLessThan(g1);
    expect(S.efficiencyAt(m, 1000)).toBeGreaterThan(S.efficiencyAt(m, 10));
  });
  it('üst model aynı seviyede daha verimli', () => { expect(S.efficiencyAt(S.modelById('elite')!, 20)).toBeGreaterThan(S.efficiencyAt(S.modelById('city')!, 20)); });
  it('kalite yıldızı eşikleri ve bakımsızlık/onarım', () => {
    for (const [q, s] of [[0, 1], [29, 1], [30, 2], [49, 2], [50, 3], [69, 3], [70, 4], [89, 4], [90, 5], [100, 5]] as [number, number][]) expect(S.qualityStars(q)).toBe(s);
    const full = { capacity: 100, tech: 100, comfort: 100, security: 100, pitch: 100, broadcast: 100, facilities: 100, maintenance: 100 }; expect(S.stadiumQuality(full)).toBe(100);
    expect(S.stadiumQuality({ ...full, maintenance: 0 })).toBe(85); expect(S.decayQuality(80, 10)).toBeLessThan(80); expect(S.repairQuality(40, 90, 1)).toBe(90);
  });
  it('takas: %70 indirim, önizleme, aktif maçta engel, çift takas engeli', () => {
    const p = S.tradePreview(1_000_000, 'national'); expect(p.ok).toBe(true); expect(p.credit).toBe(700_000); expect(p.pay).toBe(1_300_000);
    expect(S.tradePreview(1_000_000, 'national', { matchActive: true }).ok).toBe(false); expect(S.tradePreview(1_000_000, 'national', { alreadyTraded: true }).ok).toBe(false);
    expect(S.tradePreview(99_000_000, 'district').pay).toBe(0);
  });
});
describe('klan kuralları (21–32, 56)', () => {
  it('günlük giriş eşiği: 20→15, %75 yukarı yuvarla', () => { expect(S.loginThreshold(20)).toBe(15); expect(S.loginThreshold(25)).toBe(19); expect(S.loginThreshold(30)).toBe(23); expect(S.loginThreshold(40)).toBe(30); expect(S.loginThreshold(50)).toBe(38); expect(S.loginThreshold(1)).toBe(1); expect(S.loginThreshold(0)).toBe(0); });
  it('üye kapasitesi: 20, merkez 5/10/15/20 → 25/30/40/50', () => { expect([0, 4, 5, 10, 15, 20, 99].map((l) => S.memberCap(l))).toEqual([20, 20, 25, 30, 40, 50, 50]); });
  it('reklam varsayılan KAPALI, 150/gün-1/100.000', () => { const c = S.DEFAULT_CLAN_CFG.ad; expect(c.enabled).toBe(false); expect([c.perAccountPerDay, c.perView, c.monthlyCap]).toEqual([1, 150, 100000]); });
  it('aylık limit: kalan miktardan fazla ödenmez', () => { expect(S.adPayout(S.adRemaining(99_900, 0))).toBe(100); expect(S.adPayout(S.adRemaining(100_000, 0))).toBe(0); expect(S.adRemaining(99_000, 600)).toBe(400); });
  it('rol izinleri: üye harcayamaz, başkan her şeyi yapar', () => { expect(S.can('member', 'spend')).toBe(false); expect(S.can('leader', 'spend')).toBe(true); expect(S.can('officer', 'kick')).toBe(false); expect(S.can('deputy', 'setRoles')).toBe(false); });
  it('puanlama G3/B1/M0 ve toplam üstünlük', () => { expect(S.matchPoints(2, 1)).toBe(3); expect(S.matchPoints(1, 1)).toBe(1); expect(S.matchPoints(0, 1)).toBe(0); const r = S.clanMatchResult([3, 1, 0], [1, 1, 1]); expect(r.winner).toBe('a'); expect(r.tablePointsA).toBe(3); expect(r.tablePointsB).toBe(0); expect(S.clanMatchResult([1], [1]).tablePointsA).toBe(1); });
  it('klan prestij/motivasyon olayları bir kez, sınırlı', () => {
    const st = { prestige: 50, motivation: 50, seen: [] as string[] }; expect(S.applyClanEvents(st, 'a', ['win'])).toBe(true); expect([st.prestige, st.motivation]).toEqual([51, 53]);
    expect(S.applyClanEvents(st, 'a', ['win'])).toBe(false); expect([st.prestige, st.motivation]).toEqual([51, 53]);
    S.applyClanEvents(st, 'b', ['world', 'champions', 'europe']); expect(st.prestige).toBe(71); // 51+20 (limit)
    S.applyClanEvents(st, 'c', ['loss5', 'loss', 'loss', 'loss', 'loss', 'loss']); expect(st.motivation).toBeGreaterThanOrEqual(0);
  });
  it('efekt: sıra→tür, en prestijli seçilir, ayrılınca gider, düşük donanımda animasyonsuz', () => {
    expect([1, 2, 3, 4, 5, 6, 10, 11].map(S.effectForRank)).toEqual(['gold', 'silver', 'bronze', 'purple', 'purple', 'blue', 'blue', 'none']);
    const list: S.Effect[] = [{ kind: 'blue', tournament: 'x', rank: 7, from: 1 }, { kind: 'gold', tournament: 'y', rank: 1, from: 2 }];
    expect(S.activeEffect(list, { inClan: true }).kind).toBe('gold'); expect(S.activeEffect(list, { inClan: true, lowDevice: true }).animated).toBe(false); expect(S.activeEffect(list, { inClan: false }).kind).toBe('none');
    expect(S.activeEffect([{ kind: 'purple', tournament: 'x', rank: 4, from: 1 }], { inClan: true }).animated).toBe(false);
    expect(S.supersedeEffects(list, 'y', { kind: 'silver', tournament: 'y', rank: 2, from: 3 }).map((e) => e.kind).sort()).toEqual(['blue', 'silver']);
  });
});
describe('turnuva ücret/ödül (26–28)', () => {
  it('ücretler', () => { expect([S.tournamentFee('amateur'), S.tournamentFee('rising'), S.tournamentFee('continents'), S.tournamentFee('europe'), S.tournamentFee('champions'), S.tournamentFee('world')]).toEqual([5000, 10000, 15000, 30000, 50000, 75000]); });
  it('20 kişilik şampiyon: 450.000/20=22.500 kişi başı, kasaya 50.000', () => {
    const lock = Array.from({ length: 20 }, (_, i) => ({ userId: i + 1, played: 10, assigned: 10 })); const s = S.settlePrize('champions', 1, lock);
    expect(s.total).toBe(500_000); expect(s.perPerson).toBe(22_500); expect(s.clanShare).toBe(50_000); expect(s.payouts.length).toBe(20); expect(s.payouts[0].diamonds).toBe(100);
  });
  it('10 kişilik: toplam ölçeklenir, kişi başı aynı (22.500), 250.000 toplam', () => {
    const lock = Array.from({ length: 10 }, (_, i) => ({ userId: i + 1, played: 5, assigned: 5 })); const s = S.settlePrize('champions', 1, lock); expect(s.total).toBe(250_000); expect(s.perPerson).toBe(22_500);
  });
  it('%80 altı hak kazanamaz; payı başkasına eklenmez', () => {
    const lock = Array.from({ length: 20 }, (_, i) => ({ userId: i + 1, played: i < 3 ? 7 : 8, assigned: 10 })); const s = S.settlePrize('champions', 1, lock);
    expect(s.ineligible.length).toBe(3); expect(s.payouts.length).toBe(17); expect(s.payouts.every((p) => p.amount === 22_500)).toBe(true); expect(s.forfeited).toBe(3 * 22_500);
  });
  it('Şampiyonlar 1–10 toplam ödül ve elmas tablosu; Avrupa %60, Kıtalar %35, Dünya %150', () => {
    expect(S.CL_PRIZES).toEqual([500000, 400000, 300000, 250000, 200000, 175000, 150000, 125000, 100000, 75000]); expect(S.DIAMONDS).toEqual([100, 75, 50, 30, 30, 15, 15, 15, 15, 15]);
    expect(S.totalPrize('europe', 1, 20)).toBe(300_000); expect(S.totalPrize('continents', 1, 20)).toBe(175_000); expect(S.totalPrize('world', 1, 20)).toBe(750_000); expect(S.totalPrize('champions', 11, 20)).toBe(0);
  });
});
describe('kupa formatı ve kura (18–19)', () => {
  it('32 takım → 8 grup×4, çift devre 6 maç; ilk 2 üst tur', () => {
    const teams = Array.from({ length: 32 }, (_, i) => ({ id: 'T' + i, strength: 100 - i, country: ['TR', 'DE', 'FR', 'ES'][i % 4] })); const g = S.drawGroups(teams, 'seed1');
    expect(g.length).toBe(8); expect(g.every((x) => x.length === 4)).toBe(true); expect(new Set(g.flat()).size).toBe(32); expect(S.drawGroups(teams, 'seed1')).toEqual(g); expect(S.drawGroups(teams, 'seed2')).not.toEqual(g);
    const fx = S.groupFixtures(g[0]); expect(fx.length).toBe(6); const flat = fx.flat(); for (const id of g[0]) expect(flat.filter(([a, b]) => a === id || b === id).length).toBe(6);
    expect(S.cupFormat(32).rounds).toEqual(['R16', 'QF', 'SF', 'F']);
  });
  it('torbalar sportif: her grupta her torbadan bir takım', () => {
    const teams = Array.from({ length: 32 }, (_, i) => ({ id: 'T' + i, strength: 100 - i })); const g = S.drawGroups(teams, 's');
    for (const grp of g) { const pots = grp.map((id) => Math.floor(Number(id.slice(1)) / 8)).sort(); expect(pots).toEqual([0, 1, 2, 3]); }
  });
  it('katılım bölgeleri: üst lig 1–3 Şampiyonlar, 4–5 Avrupa, 6–7 Kıtalar', () => { const z = (p: number) => S.qualificationZone(p, 20, 1); expect([1, 3, 4, 5, 6, 7, 8].map(z)).toEqual(['champions', 'champions', 'europe', 'europe', 'continents', 'continents', null]); });
});
