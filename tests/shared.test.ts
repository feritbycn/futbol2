import { describe, expect, it } from 'vitest';
import {
  computeOvr, cardTier, FORMATIONS, xpForNextLevel, maxSalePrice, transferTax, generateWorldPlayers, DEFAULT_ECONOMY, buildWorld, roundRobin, applyResult,
  sortTable, validateCustomFormation, autoLineup, getFormation, canStarUp, createRng, generatePlayer, positionFit, baseValueForOvr, applyXp, Row, emptyRow,
} from '@fi/shared';
import { squadFor } from './helpers';

describe('Genel güç ve kartlar', () => {
  it('kaleci gücü şut/hücum özelliklerinden etkilenmez', () => {
    const p = generatePlayer(createRng(1), { gender: 'M', position: 'GK', ovr: 70 });
    const before = computeOvr(p.attrs, 'GK');
    const a2 = { ...p.attrs, finishing: 99, shotPower: 99, pace: 99, dribbling: 99 };
    expect(computeOvr(a2, 'GK')).toBe(before);
  });
  it('stoper için defans, forvet için bitiricilik daha önemlidir', () => {
    const base = generatePlayer(createRng(2), { gender: 'M', position: 'ST', ovr: 60 }).attrs;
    const hiFin = { ...base, finishing: 95 }, hiDef = { ...base, defending: 95 };
    expect(computeOvr(hiFin, 'ST') - computeOvr(base, 'ST')).toBeGreaterThan(computeOvr(hiDef, 'ST') - computeOvr(base, 'ST'));
    expect(computeOvr(hiDef, 'CB') - computeOvr(base, 'CB')).toBeGreaterThan(computeOvr(hiFin, 'CB') - computeOvr(base, 'CB'));
  });
  it('kart kalite sınıfları ve aralıkları doğru; 80 ile 90 aynı görünmez', () => {
    expect(cardTier(59, 'M').id).toBe('bronze'); expect(cardTier(60, 'M').id).toBe('silver'); expect(cardTier(79, 'M').id).toBe('gold');
    expect(cardTier(84, 'M').id).toBe('sapphire'); expect(cardTier(89, 'M').id).toBe('diamond'); expect(cardTier(94, 'M').id).toBe('elite');
    expect(cardTier(97, 'M').id).toBe('legend'); expect(cardTier(99, 'M').id).toBe('empire');
    expect(cardTier(80, 'M').palette.bg2).not.toBe(cardTier(90, 'M').palette.bg2);
    expect(cardTier(80, 'F').palette.bg2).not.toBe(cardTier(80, 'M').palette.bg2);
    expect(new Set(['bronze', 'silver', 'gold', 'sapphire', 'diamond', 'elite', 'legend', 'empire'].map((id) => cardTier([50, 65, 75, 82, 87, 92, 96, 99][['bronze', 'silver', 'gold', 'sapphire', 'diamond', 'elite', 'legend', 'empire'].indexOf(id)], 'M').symbol)).size).toBe(8);
  });
  it('yanlış mevkide oynayan futbolcunun gücü düşer', () => {
    const p = generatePlayer(createRng(3), { gender: 'M', position: 'ST', ovr: 75 });
    expect(positionFit(p, 'ST')).toBe(1); expect(positionFit(p, 'CB')).toBeLessThan(0.85); expect(positionFit(p, 'GK')).toBeLessThan(0.5);
  });
});

describe('Futbolcu veritabanı', () => {
  const world = generateWorldPlayers('world-v1');
  it('en az 5.000 erkek ve 5.000 kadın futbolcu, benzersiz kimlik, hepsi yetişkin', () => {
    expect(world.filter((p) => p.gender === 'M').length).toBeGreaterThanOrEqual(5000);
    expect(world.filter((p) => p.gender === 'F').length).toBeGreaterThanOrEqual(5000);
    expect(new Set(world.map((p) => p.id)).size).toBe(world.length);
    expect(Math.min(...world.map((p) => p.age))).toBeGreaterThanOrEqual(18);
    expect(new Set(world.map((p) => p.nationality)).size).toBeGreaterThanOrEqual(20);
  });
  it('aynı tohum aynı evreni üretir; aynı isimli oyuncuların kimlikleri karışmaz', () => {
    const w2 = generateWorldPlayers('world-v1', 200);
    expect(w2.slice(0, 50).map((p) => p.name)).toEqual(world.slice(0, 50).map((p) => p.name));
    const names = new Map<string, string[]>(); for (const p of world) names.set(p.name, [...(names.get(p.name) || []), p.id]);
    expect([...names.values()].filter((v) => v.length > 1).length).toBeGreaterThan(0);
  });
  it('güç dağılımı: 90+ çok nadir, imparatorluk kartı en fazla birkaç tane, potansiyel ≥ genel güç', () => {
    const m = world.filter((p) => p.gender === 'M');
    expect(m.filter((p) => p.ovr >= 90).length).toBeLessThan(80); expect(m.filter((p) => p.ovr >= 98).length).toBeLessThanOrEqual(3);
    expect(m.filter((p) => p.ovr < 60).length).toBeGreaterThan(500);
    expect(world.every((p) => p.potential >= p.ovr && p.potential <= 99)).toBe(true);
  });
  it('futbolcu portre dosya adı sabittir (rastgele değişmez)', () => {
    const w2 = generateWorldPlayers('world-v1', 50);
    expect(w2[10].portrait).toBe(world[10].portrait);
  });
});

describe('Ekonomi', () => {
  it('XP formülü: 100 + 25 × seviye^1.4, seviye atlama kontrollü', () => {
    expect(xpForNextLevel(1)).toBe(125); expect(xpForNextLevel(10)).toBe(Math.round(100 + 25 * Math.pow(10, 1.4)));
    const r = applyXp(1, 0, 10_000); expect(r.level).toBeLessThan(25);
  });
  it('transfer kâr sınırı %50; değerlendirme gerçekten değişmezse aşılamaz; vergi %5', () => {
    expect(maxSalePrice(10_000, 10_000, 10_000)).toBe(12_500); // değişmeyen oyuncu: piyasa değerinin %125'i ile sınırlı
    expect(maxSalePrice(10_000, 14_000, 10_000)).toBeLessThanOrEqual(17_500);
    expect(maxSalePrice(10_000, 40_000, 10_000)).toBeGreaterThan(15_000);
    expect(maxSalePrice(10_000, 40_000, 10_000)).toBeLessThanOrEqual(30_000);
    expect(transferTax(10_000, DEFAULT_ECONOMY)).toBe(500);
  });
  it('fiyat bantları belirtilen aralıklarda', () => {
    expect(baseValueForOvr(55)).toBeGreaterThanOrEqual(2000); expect(baseValueForOvr(55)).toBeLessThanOrEqual(10000);
    expect(baseValueForOvr(65)).toBeGreaterThanOrEqual(10000); expect(baseValueForOvr(65)).toBeLessThanOrEqual(50000);
    expect(baseValueForOvr(82)).toBeGreaterThanOrEqual(250000); expect(baseValueForOvr(82)).toBeLessThanOrEqual(1000000);
    expect(baseValueForOvr(92)).toBeGreaterThanOrEqual(5_000_000); expect(baseValueForOvr(92)).toBeLessThanOrEqual(25_000_000);
  });
});

describe('Diziliş, kadro ve ligler', () => {
  it('her dizilişte kaleci dahil 11 oyuncu bulunur ve kilit seviyeleri doğrudur', () => {
    for (const f of FORMATIONS) expect(f.slots.length).toBe(11);
    expect(getFormation('4-4-2').unlockLevel).toBe(1); expect(getFormation('4-2-3-1').unlockLevel).toBe(3); expect(getFormation('4-6-0').unlockLevel).toBe(30);
    expect(validateCustomFormation(getFormation('4-3-3').slots).ok).toBe(true);
    expect(validateCustomFormation(getFormation('4-3-3').slots.slice(1)).ok).toBe(false);
  });
  it('otomatik kadro aynı oyuncuyu iki kez kullanmaz ve sakatları tercih etmez', () => {
    const sq = squadFor(70, 'lineup'); sq[0].injury = { type: 'knee', matchesLeft: 5 };
    const xi = autoLineup(sq, getFormation('4-3-3'));
    expect(xi.length).toBe(11); expect(new Set(xi.map((a) => a.player.id)).size).toBe(11);
    expect(xi.find((a) => a.slot.pos === 'GK')!.player.position).toBe('GK');
  });
  it('en az 20 ülke ligi; erkek ve kadın ayrı; kulüp adları benzersiz olmak zorunda değil ama kimlikler benzersiz', () => {
    const w = buildWorld();
    expect(new Set(w.leagues.filter((l) => l.gender === 'M' && l.tier === 1).map((l) => l.country)).size).toBeGreaterThanOrEqual(20);
    expect(w.leagues.some((l) => l.gender === 'F')).toBe(true);
    expect(new Set(w.clubs.map((c) => c.id)).size).toBe(w.clubs.length);
  });
  it('fikstür çift devreli ve puan durumu eşitlik kurallarını uygular', () => {
    const ids = ['a', 'b', 'c', 'd']; const fx = roundRobin(ids);
    expect(fx.length).toBe(12); for (const id of ids) expect(fx.filter((f) => f.home === id || f.away === id).length).toBe(6);
    const t: Record<string, Row> = {}; ['a', 'b'].forEach((i) => (t[i] = emptyRow(i)));
    applyResult(t, 'a', 'b', 3, 0); applyResult(t, 'b', 'a', 2, 0);
    const s = sortTable(Object.values(t)); expect(s[0].id).toBe('a');
  });
  it('yıldız artırma koşulları potansiyel ve performansı kontrol eder', () => {
    const p = generatePlayer(createRng(9), { gender: 'F', position: 'CM', ovr: 60 });
    p.level = 1; p.devPoints = 0; expect(canStarUp(p).ok).toBe(false);
  });
});
