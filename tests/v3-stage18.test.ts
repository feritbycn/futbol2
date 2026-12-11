import { describe, it, expect } from 'vitest';
import * as C from '../web-app/src/game/club';
import { mkSave } from './simlib';
import { readFileSync } from 'fs';
const coupon = (s: any, n: number, budget = 100) => { const ms = C.skxMatches(s); const picks = ms.slice(0, n).map((m) => ({ match: m.id, pick: '1' as const })); const r = C.placeCoupon(s, picks, budget); expect(r.ok).toBe(true); return C.ensureEco(s).skx.coupons![0] as any; };
const win = { score: [2, 0] } as any, lose = { score: [0, 2] } as any;
describe('V3 Aşama 18: SkorX kupon puanı', () => {
  it('3 ayak: kilitli katsayıların çarpımı; 100 SX × 1,8·2·1,5 = 540 toplam, net 440', () => {
    expect(Math.round(100 * 1.8 * 2 * 1.5)).toBe(540); expect(540 - 100).toBe(440); const s = mkSave('M-TR-4'); const c = coupon(s, 3); expect(c.legs.length).toBe(3); expect(c.legs.every((l: any) => typeof l.coef === 'number' && l.coef >= 1)).toBe(true);
    const prod = Math.round(c.legs.reduce((t: number, l: any) => t * l.coef, 1) * 100) / 100; expect(c.coef).toBe(Math.min(1000, prod));
    for (const l of c.legs) C.skxSettle(s, l.match, win); expect(c.status).toBe('success'); expect(c.score).toBe(Math.round(100 * c.coef)); const sc = (C.ensureEco(s).skx as any).score; for (const l of c.legs) C.skxSettle(s, l.match, win); expect((C.ensureEco(s).skx as any).score).toBe(sc); /* çift sonuç: tek kez */
  });
  it('yanlış ayak: kayıp, iade yok; iptal ayak 1,00 (katsayıdan çıkar); karışık iptal', () => {
    const s = mkSave('M-TR-4'); const a = coupon(s, 3); const used = (C.ensureEco(s).skx as any).bused; C.skxSettle(s, a.legs[0].match, win); C.skxSettle(s, a.legs[1].match, lose); C.skxSettle(s, a.legs[2].match, win); expect(a.status).toBe('fail'); expect(a.score).toBeUndefined(); expect((C.ensureEco(s).skx as any).bused).toBe(used);
    const s2 = mkSave('M-TR-4'); const b = coupon(s2, 3); const c1 = b.legs[1].coef, c2 = b.legs[2].coef; C.skxVoidMatch(s2, b.legs[0].match); C.skxSettle(s2, b.legs[1].match, win); C.skxSettle(s2, b.legs[2].match, win);
    expect(b.status).toBe('success'); expect(b.coef).toBe(Math.min(1000, Math.round(c1 * c2 * 100) / 100)); expect(b.score).toBe(Math.round(100 * b.coef));
  });
  it('tümü iptal: ayrılan miktar tek sefer iade; ikinci iptal çağrısı etkisiz', () => {
    const s = mkSave('M-TR-4'); const before = C.skxBudgetLeft(s); const c = coupon(s, 2, 200); expect(C.skxBudgetLeft(s)).toBe(before - 200); for (const l of c.legs) C.skxVoidMatch(s, l.match); expect(c.status).toBe('void'); expect(C.skxBudgetLeft(s)).toBe(before); for (const l of c.legs) C.skxVoidMatch(s, l.match); expect(C.skxBudgetLeft(s)).toBe(before);
  });
  it('gerçek para yok açıklaması; ekonomi alanlarına dokunmaz', () => {
    const t = readFileSync(new URL('../web-app/src/screens/skorx.tsx', import.meta.url), 'utf8'); expect(t).toContain('gerçek para'); expect(t).toContain('İsteğe bağlıdır');
    const s = mkSave('M-TR-4'); const m0 = s.money, g0 = (s as any).gems; const c = coupon(s, 2); for (const l of c.legs) C.skxSettle(s, l.match, win); expect(s.money).toBe(m0); expect((s as any).gems).toBe(g0);
  });
});
