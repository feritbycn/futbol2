import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { newSave, world, upgradeStadium } from '../web-app/src/game/state';
import { ensureStad, modelOf, previewBuy, buyModel, syncCapacity, capacityOf } from '../web-app/src/game/stadium';
import { ensureTeams, createTeam } from '../web-app/src/game/teams';

const base = () => { const lg = world().leagues.find((l: any) => l.gender === 'M')!; return newSave({ lang: 'tr', username: 'Stad1', guest: false, club: { name: 'Stad FK', short: S.shortOf('Stad FK'), country: lg.country, leagueId: lg.id, gender: 'M', colors: ['#111', '#fff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'S Arena', slogan: '' } as any }) as any; };
describe('19/64 stadyum kataloğu', () => {
  it('yeni takım 1.000 kapasiteli Mahalle Stadyumu ile başlar; ekonomi çekirdeği aynı kapasiteyi görür', () => {
    const s = base(); expect(modelOf(s)).toBe('neighborhood'); expect(capacityOf(s)).toBe(1000); syncCapacity(s); expect(S.stadiumCapacityAt(s.stadiumStage)).toBe(1000); expect(S.stadiumCapacity(s.stadiumStage)).toBe(1000); S.setCapOverride(null);
  });
  it('eski kayıt göçü: stad alanı yoksa kapasite KAYBI olmaz (her aşamada ≥ eski kapasite), yatırım geçmiş yükseltmelerden gelir', () => {
    for (let st = 0; st <= 14; st++) { const s: any = base(); delete s.stad; s.stadiumStage = st; const old = S.classicCapacityAt(st); expect(capacityOf(s)).toBeGreaterThanOrEqual(old); const d = ensureStad(s); expect(S.modelById(d.model)).toBeTruthy(); let inv = 0; for (let i = 0; i < st; i++) inv += S.stadiumUpgradeCost(i); expect(d.invested).toBe(inv); expect(d.log[0].kind).toBe('migrate'); }
  });
  it('10 model satın alınabilir: her biri fiyat/takas hesabıyla; bakiye doğru düşer; başarısız işlemde para ve model değişmez; aynı modele tekrar satın alma reddedilir', () => {
    expect(S.STADIUM_MODELS.length).toBe(10); let bought = 0;
    for (const m of S.STADIUM_MODELS) { const s: any = base(); s.money = 1_000_000_000; const before = s.money; if (m.id === 'neighborhood') { expect(buyModel(s, m.id)).toMatchObject({ ok: false, err: 'already_owned' }); continue; }
      const pv = previewBuy(s, m.id); expect(pv.pay).toBe(m.price - pv.credit); const r = buyModel(s, m.id); expect(r.ok).toBe(true); expect(modelOf(s)).toBe(m.id); expect(s.money).toBe(before - pv.pay); expect(s.stad.log.at(-1)).toMatchObject({ kind: 'buy', model: m.id }); bought++; }
    expect(bought).toBe(9);
    const s: any = base(); s.money = 50_000; const r = buyModel(s, 'empire'); expect(r).toMatchObject({ ok: false, err: 'transfer.noMoney' }); expect(s.money).toBe(50_000); expect(modelOf(s)).toBe('neighborhood'); expect(s.stad.log.length).toBe(0); expect(buyModel(s, 'yok')).toMatchObject({ ok: false });
  });
  it('takas: eski yatırımın %70\'i düşülür ve takasla gelen değer ikinci kez takasa eklenmez', () => {
    const s: any = base(); s.money = 9e9; for (let i = 0; i < 3; i++) upgradeStadium(s); const inv = s.stad.invested; expect(inv).toBeGreaterThan(0);
    const pv = previewBuy(s, 'city'); expect(pv.credit).toBe(Math.min(250_000, Math.floor(inv * 0.7))); expect(buyModel(s, 'city').ok).toBe(true); expect(s.stad.invested).toBe(pv.pay); // yalnız gerçekten ödenen
    const pv2 = previewBuy(s, 'national'); expect(pv2.credit).toBe(Math.floor(pv.pay * 0.7));
  });
  it('seviye 100/500/1000: kapasite sonlu, tavana yaklaşır, aşmaz, monoton; maliyet taşmaz; tüm modellerde', () => {
    for (const m of S.STADIUM_MODELS) { let prev = 0; for (const L of [0, 1, 10, 100, 500, 1000, 100000]) { const c = S.capacityAt(m, L); expect(Number.isFinite(c)).toBe(true); expect(c).toBeGreaterThanOrEqual(prev); expect(c).toBeLessThanOrEqual(S.physicalCap(m)); prev = c; expect(Number.isSafeInteger(S.upgradeCost(m, L))).toBe(true); } expect(S.efficiencyAt(m, 1000)).toBeGreaterThan(S.efficiencyAt(m, 100)); }
  });
  it('ikinci takımın stadyumu ayrıdır (takım düzeyi)', () => {
    const s: any = base(); s.diamonds = 200; s.money = 1e9; buyModel(s, 'district'); ensureTeams(s); const r = createTeam(s, { name: 'Kadın FK', country: s.club.country, gender: 'F', colors: ['#a00', '#fff'], emblem: { shape: 1, icon: 1, pattern: 1 } } as any); expect(r.ok).toBe(true); expect(modelOf(s)).toBe('neighborhood');
  });
});
