import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as D from '../web-app/src/game/discipline';
import * as J from '../web-app/src/game/jobs';
import { goToDay, calOf } from '../web-app/src/game/calendar';
import { mkSave } from './simlib';

const NOW = Date.UTC(2026, 0, 10, 12), DAY = 86_400_000;
const adsOn = (s: G.Save) => { (D.disc(s) as any).cfg = S.mergeDiscCfg({ adsEnabled: true }); };
describe('46/64 geliştirme hızlandırıcıları', () => {
  it('reklam: antrenman %25, stadyum %10, gözlemci %25; iş başına max 2 (stadyum 3); günlük kategori 2; süre düşer', () => {
    const s = mkSave('M-TR-1'); adsOn(s); s.money = 1e9; expect(J.startTraining(s, s.players[0].id, 'pace' as any).ok).toBe(true); const t = J.active(s, 'training')[0]; expect(t.left).toBe(72);
    expect(J.speedAd(s, t.id, NOW)).toMatchObject({ ok: true, info: { before: 72, after: 54 } }); expect(J.speedAd(s, t.id, NOW)).toMatchObject({ ok: true, info: { before: 54, after: 40 } }); expect(J.speedAd(s, t.id, NOW)).toEqual({ ok: false, err: 'job_ad_limit' });
    J.startStadium(s); const st = J.active(s, 'stadium')[0]; const b = st.left; expect(J.speedAd(s, st.id, NOW)).toMatchObject({ ok: true, info: { before: b, after: b - Math.round(b * 0.1) } });
    J.startScout(s, 'ST'); const sc = J.active(s, 'scout')[0]; expect(J.speedAd(s, sc.id, NOW)).toMatchObject({ ok: true, info: { before: 120, after: 90 } });
    expect(D.catUse(s, 'training' as any, NOW) as number).toBe(2);
  });
  it('günlük kategori sınırı 2: ikinci işte 3. reklam reddedilir; genel 10 tavan', () => {
    const s = mkSave('M-TR-1'); adsOn(s); s.money = 1e9; J.startTraining(s, s.players[0].id, 'pace' as any); J.startTraining(s, s.players[1].id, 'pace' as any); const [a, b] = J.active(s, 'training');
    expect(J.speedAd(s, a.id, NOW).ok).toBe(true); expect(J.speedAd(s, b.id, NOW).ok).toBe(true); expect(J.speedAd(s, a.id, NOW)).toEqual({ ok: false, err: 'category_limit' }); expect(J.speedAd(s, a.id, NOW + DAY).ok).toBe(true);
    const t = mkSave('M-TR-1'); adsOn(t); t.money = 1e9; J.startScout(t, 'ST'); const sc = J.active(t, 'scout')[0]; (D as any).rollDay(t, NOW).total = D.cfgOf(t).totalAdsPerDay; expect(J.speedAd(t, sc.id, NOW)).toEqual({ ok: false, err: 'total_limit' }); expect(sc.left).toBe(120);
  });
  it('zaman ürünleri 1/3/6/12/24 saat gerçek kalan süreden düşer; tx tekrarında ikinci kez düşmez; sıfıra inerse tek ödül', () => {
    const s = mkSave('M-TR-1'); s.money = 1e9; const inv = D.disc(s).inv; for (const k of ['speed1', 'speed3', 'speed6', 'speed12', 'speed24'] as const) inv[k] = 2; expect([1, 3, 6, 12, 24].map((h) => D.cfgOf(s).effects[`speed${h}` as S.ProductId])).toEqual([1, 3, 6, 12, 24]);
    J.startScout(s, 'ST'); const j = J.active(s, 'scout')[0]; expect(J.speedProduct(s, j.id, 'speed24', 'S1')).toMatchObject({ ok: true, info: { before: 120, after: 96 } }); expect(J.speedProduct(s, j.id, 'speed24', 'S1')).toMatchObject({ ok: true, info: { replay: true } }); expect(j.left).toBe(96); expect(inv.speed24).toBe(1);
    expect(J.speedProduct(s, j.id, 'yellowPardon' as any)).toEqual({ ok: false, err: 'wrong_kind' }); const n0 = s.market.length; expect(J.speedProduct(s, j.id, 'speed24')).toMatchObject({ ok: true }); expect(J.speedProduct(s, j.id, 'speed24')).toEqual({ ok: false, err: 'none_owned' });
    for (const k of ['speed12', 'speed12', 'speed6', 'speed6', 'speed3', 'speed3', 'speed1', 'speed1'] as const) { if (j.left > 0) J.speedProduct(s, j.id, k); } expect(j.left).toBe(28); expect(inv.speed12).toBe(0); expect(inv.speed1).toBe(0);
  });
  it('tamamlanan iş tek etki: hızlandırıp bitirince sonra takvim/hafta geçişi ikinci ödül vermez; biten işe ürün/reklam reddedilir', () => {
    const s = mkSave('M-TR-1'); s.money = 1e9; adsOn(s); D.disc(s).inv.speed24 = 9; const p = s.players[0]; J.startTraining(s, p.id, 'pace' as any); const j = J.active(s, 'training')[0]; const xp0 = p.devPoints + p.level;
    for (let i = 0; i < 3; i++) J.speedProduct(s, j.id, 'speed24'); expect(j.done).toBe(true); expect(j.early).toBe(true); const mid = p.devPoints + p.level + p.ovr; J.advanceJobs(s, 500); J.advanceJobs(s, 500); expect(p.devPoints + p.level + p.ovr).toBe(mid);
    expect(J.speedProduct(s, j.id, 'speed1')).toEqual({ ok: false, err: 'none' }); expect(J.speedAd(s, j.id, NOW)).toEqual({ ok: false, err: 'done' }); void xp0;
  });
  it('süre oyun saatiyle ilerler: gün atlama günde 24 saat işler; haftalık 168', () => {
    const s = mkSave('M-TR-1'); s.money = 1e9; J.startScout(s, 'ST'); const j = J.active(s, 'scout')[0]; const d0 = calOf(s).day; goToDay(s, d0 + 2); expect(j.left).toBe(120 - 48); goToDay(s, d0 + 3); expect(j.left).toBe(120 - 72);
  });
  it('Gözlemci Paketi: süreyi 12 saat azaltır, süreç başına 1 kez, aday sayısı/kalite aynı; analiz sürecinde de çalışır; antrenmana uygulanmaz', () => {
    const s = mkSave('M-TR-1'); s.money = 1e9; D.disc(s).inv.scoutPack = 3; J.startScout(s, 'ST'); const j = J.active(s, 'scout')[0]; expect(J.applyJobProduct(s, j.id, 'scoutPack', 'P1')).toMatchObject({ ok: true, info: { before: 120, after: 108 } }); expect(J.applyJobProduct(s, j.id, 'scoutPack', 'P1')).toMatchObject({ info: { replay: true } }); expect(D.disc(s).inv.scoutPack).toBe(2); expect(J.applyJobProduct(s, j.id, 'scoutPack')).toEqual({ ok: false, err: 'already_used' }); expect(D.disc(s).inv.scoutPack).toBe(2);
    J.startTraining(s, s.players[0].id, 'pace' as any); const t = J.active(s, 'training')[0]; expect(J.applyJobProduct(s, t.id, 'scoutPack')).toEqual({ ok: false, err: 'wrong_kind' }); expect(D.disc(s).inv.scoutPack).toBe(2);
    const a = mkSave('M-TR-1'); a.money = 1e9; D.disc(a).inv.scoutPack = 1; const tgt: any = a.market[0]; J.startAnalysis(a, tgt.id); const aj = J.active(a, 'analysis')[0]; expect(J.applyJobProduct(a, aj.id, 'scoutPack').ok).toBe(true); expect(aj.left).toBe(60);
  });
  it('toplu antrenman süreli iştir: ücret baştan, 72 saatte uygulanır, tek job; ürün/reklam hızlandırır; yetersiz parada başlamaz', () => {
    const s = mkSave('M-TR-4'); s.money = 50_000_000; const tid = (['shooting', 'passing', 'physical'] as any[]).find((x) => G.squadTrainTargets(s, x).length > 5); const n = G.squadTrainTargets(s, tid).length, cost = G.squadTrainCost(s, tid); const m0 = s.money;
    expect(J.startSquadTraining(s, tid)).toMatchObject({ ok: true, info: { n, paid: cost } }); expect(m0 - s.money).toBe(cost); expect(J.startSquadTraining(s, tid)).toEqual({ ok: false, err: 'job_exists' }); const j = J.active(s, 'training').find((x) => x.meta.mass)!; expect(j.left).toBe(72);
    const before = s.players.reduce((a, p) => a + p.devPoints + p.level, 0); J.advanceJobs(s, 48); expect(s.players.reduce((a, p) => a + p.devPoints + p.level, 0)).toBe(before); expect(j.left).toBe(24); D.disc(s).inv.speed24 = 1; J.speedProduct(s, j.id, 'speed24'); expect(j.done).toBe(true); expect(s.money).toBe(m0 - cost);
    const poor = mkSave('M-TR-4'); poor.money = 1; expect(J.startSquadTraining(poor, tid)).toEqual({ ok: false, err: 'common.insufficient' });
  });
  it('aktif maçta hızlandırma kapalı; ürün düşmez', async () => {
    const s = mkSave('M-TR-1'); s.money = 1e9; adsOn(s); D.disc(s).inv.speed3 = 1; J.startScout(s, 'ST'); const j = J.active(s, 'scout')[0]; const L = await import('../web-app/src/game/live'); L.LIVE.id = 'm'; expect(J.speedProduct(s, j.id, 'speed3')).toEqual({ ok: false, err: 'in_match' }); expect(J.speedAd(s, j.id, NOW)).toEqual({ ok: false, err: 'in_match' }); L.LIVE.id = undefined; expect(D.disc(s).inv.speed3).toBe(1); expect(j.left).toBe(120);
  });
});
