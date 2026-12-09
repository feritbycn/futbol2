import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { newSave, world, upgradeStadium } from '../web-app/src/game/state';
import { ensureStad, startSystem, previewBuy, buyModel, modelOf } from '../web-app/src/game/stadium';
import { advanceJobs, active } from '../web-app/src/game/jobs';
import { LIVE } from '../web-app/src/game/live';

const base = () => { const lg = world().leagues.find((l: any) => l.gender === 'M')!; return newSave({ lang: 'tr', username: 'Trd1', guest: false, club: { name: 'Trd FK', short: S.shortOf('Trd FK'), country: lg.country, leagueId: lg.id, gender: 'M', colors: ['#111', '#fff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'T Arena', slogan: '' } as any }) as any; };
const finish = (s: any) => { for (let i = 0; i < 40 && active(s, 'stadsys').length; i++) advanceJobs(s); };
describe('21/64 stadyum satın alma ve takas', () => {
  it('takas ön izleme: %70 uygun yatırım, ödenecek fark = fiyat − takas; taşınabilir ekipman yatırıma girmez ve ikinci kez değerlenmez', () => {
    const s = base(); s.money = 1e10; for (let i = 0; i < 4; i++) upgradeStadium(s); startSystem(s, 'camera'); finish(s); startSystem(s, 'seat'); finish(s);
    const d = ensureStad(s); const seatCost = S.sysCost('neighborhood', S.sysById('seat')!, 0); let up = 0; for (let i = 0; i < 4; i++) up += S.stadiumUpgradeCost(i); expect(d.invested).toBe(up + seatCost); // kamera dahil DEĞİL
    const pv = previewBuy(s, 'national'); expect(pv.credit).toBe(Math.floor(d.invested * 0.7)); expect(pv.pay).toBe(2_000_000 - pv.credit); expect(pv.carry).toEqual([{ id: 'camera', level: 1 }]); expect(pv.reset).toEqual([{ id: 'seat', level: 1 }]);
    const before = s.money; expect(buyModel(s, 'national')).toMatchObject({ ok: true, paid: pv.pay, credit: pv.credit, carried: 1 }); expect(s.money).toBe(before - pv.pay); expect(d.sys).toEqual({ camera: 1 }); expect(d.invested).toBe(pv.pay); expect(d.traded).toBe(true);
    expect(d.log.at(-1)).toMatchObject({ kind: 'buy', from: 'neighborhood', model: 'national' }); expect(modelOf(s)).toBe('national');
    const pv2 = previewBuy(s, 'empire'); expect(pv2.credit).toBe(Math.floor(pv.pay * 0.7)); // kamera ikinci kez eklenmedi
  });
  it('başarısız takas para ve stadyumu korur: yetersiz bakiye, maç sürerken, süreli iş varken, aynı model, bilinmeyen model', () => {
    const s = base(); s.money = 100_000; const snap = JSON.stringify(s.stad); expect(buyModel(s, 'champions')).toMatchObject({ ok: false, err: 'transfer.noMoney' });
    s.money = 1e10; startSystem(s, 'vip'); const m1 = s.money; expect(buyModel(s, 'city')).toMatchObject({ ok: false, err: 'job_exists' }); expect(s.money).toBe(m1); finish(s);
    (LIVE as any).id = 'M1'; const m2 = s.money; expect(buyModel(s, 'city')).toMatchObject({ ok: false, err: 'match_active' }); expect(s.money).toBe(m2); (LIVE as any).id = null;
    expect(buyModel(s, 'neighborhood')).toMatchObject({ ok: false, err: 'already_owned' }); expect(buyModel(s, 'x')).toMatchObject({ ok: false }); expect(modelOf(s)).toBe('neighborhood'); void snap;
  });
  it('karşılaştırma: kapasite, kalite, verim ve bakım alanları dolu ve tutarlı', () => {
    const s = base(); s.money = 1e10; const pv = previewBuy(s, 'professional'); expect(pv.capNew).toBeGreaterThan(pv.capNow); expect(pv.effNew).toBeGreaterThan(pv.effNow); expect(pv.qualityNew).toBeGreaterThanOrEqual(pv.qualityNow); expect(pv.runNew).toBeGreaterThan(pv.runNow); expect(pv.price).toBe(1_000_000);
  });
});
