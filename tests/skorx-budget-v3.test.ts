import { describe, it, expect } from 'vitest';
import * as C from '../web-app/src/game/club';
import * as SX from '../web-app/src/game/skorx';
import { mkSave } from './simlib';

describe('21–23 SkorX', () => {
  it('zorluk katsayısı: iki %40 ayak → 6.25; 100 bütçe × 6.25 = 625 örnek başarı skoru', () => { expect(C.couponCoef([40, 40])).toBe(6.25); expect(Math.round(100 * C.couponCoef([40, 40]))).toBe(625); expect(C.SKX_BUDGET_QUICK).toEqual([50, 100, 250, 500]); });
  it('bütçe: geçersiz/aşırı miktar reddedilir; günlük ücretsiz bütçe tükenince kupon açılmaz; harcama bütçeyi düşürür; skor başarıda yazılır', () => {
    const s = mkSave('M-TR-4'); const ms = C.skxMatches(s); expect(ms.length).toBeGreaterThan(2); const pk = (i: number) => [{ match: ms[i].id, pick: '1' as const }];
    expect(C.placeCoupon(s, pk(0), 5)).toMatchObject({ ok: false, err: 'cpn.budget' }); expect(C.placeCoupon(s, pk(0), 9999)).toMatchObject({ ok: false, err: 'cpn.budget' }); expect(C.placeCoupon(s, pk(0), 12.5)).toMatchObject({ ok: false });
    const left0 = C.skxBudgetLeft(s); expect(C.placeCoupon(s, pk(0), 250).ok).toBe(true); expect(C.skxBudgetLeft(s)).toBe(left0 - 250);
    const cp: any = C.ensureEco(s).skx.coupons![0]; expect(cp.budget).toBe(250); expect(cp.coef).toBeGreaterThan(1);
    (C.ensureEco(s).skx as any).bused = 900; expect(C.placeCoupon(s, pk(1), 250)).toMatchObject({ ok: false, err: 'cpn.noBudget' });
  });
  it('analiz: olasılık toplamı %100; belirsizlik ve veri kalitesi; seed/gelecek sonuç girmez (aynı kayıt aynı çıktı); son 5/10', () => {
    const s = mkSave('M-TR-4'); const m = C.skxMatches(s)[0]; const a = SX.analyze(s, m, 5), b = SX.analyze(s, m, 5); expect(a.probs['1'] + a.probs.X + a.probs['2']).toBe(100); expect(a).toEqual(b); expect(a.margin).toBeGreaterThanOrEqual(5); expect(['low', 'mid', 'high']).toContain(a.quality);
    expect(SX.analyze(s, m, 10).samples).toBeGreaterThanOrEqual(a.samples); expect(a.scenarios.length).toBe(4); expect(JSON.stringify(a)).not.toMatch(/seed|rng/i);
  });
  it('kullanıcının kendi takımı tahmine kapalı; gün filtresi', () => {
    const s = mkSave('M-TR-4'); for (const m of C.skxMatches(s)) { expect(m.home).not.toBe('ME'); expect(m.away).not.toBe('ME'); } const all = C.skxMatches(s); expect(SX.byDay(s, all, 'all').length).toBe(all.length); expect(SX.byDay(s, all, 'd0').every((m) => m.day === ((s as any).cal?.day ?? 0))).toBe(true);
  });
});
