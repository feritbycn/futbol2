import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';

const css = readFileSync(new URL('../web-app/src/styles.css', import.meta.url), 'utf8');
describe('14/64 şampiyonluk çerçeveleri', () => {
  it('ilk üç hareketli (altın/gümüş/bronz), 4–5 mor ve 6–10 mavi sabit; 11+ çerçevesiz', () => {
    expect([1, 2, 3, 4, 5, 6, 10, 11].map((r) => S.effectForRank(r))).toEqual(['gold', 'silver', 'bronze', 'purple', 'purple', 'blue', 'blue', 'none']);
    expect(S.ANIMATED).toMatchObject({ gold: true, silver: true, bronze: true, purple: false, blue: false, none: false });
  });
  it('CSS: hareket yalnız kenar halkasında; yazı/iç yüzeyde animasyon yok; üstten geçen parıltı ve yanıp sönen yıldız kaldırıldı; mor/mavi sabit; azaltılmış harekette durur', () => {
    expect(css).not.toMatch(/fxsweep|fxtw/); expect(css).not.toMatch(/\.fxin[^{]*\{[^}]*animation/); expect(css).not.toMatch(/\.fxf[^{]*::after/); expect(css).not.toMatch(/\.fxf[^{]*::before/);
    expect(css).toMatch(/\.fxf\.gold,\.fxf\.silver,\.fxf\.bronze,\.fxc\.gold,\.fxc\.silver,\.fxc\.bronze\{animation:fxflow 7s linear infinite\}/); expect(css).not.toMatch(/\.fxf\.(purple|blue)[^{]*\{[^}]*animation/);
    expect(css).toMatch(/\.reduce \.fxf,\.reduce \.fxp,\.reduce \.fxc,\.q-low \.fxf,\.q-low \.fxp,\.q-low \.fxc\{animation:none!important\}/); const dur = Number(/fxflow (\d+)s linear/.exec(css)![1]); expect(dur).toBeGreaterThanOrEqual(6); // yavaş akış
  });
  it('süre ve ayrılma kuralları: en yüksek aktif öncelik; haftalık efekt 8 gün sonra biter; turnuva efekti kalır; klandan ayrılınca efekt gider; düşük cihazda animasyon kapanır', () => {
    const now = 100 * 86_400_000; const list: S.Effect[] = [{ kind: 'blue', tournament: 'weekly-clan', rank: 7, from: now - 2 * 86_400_000 }, { kind: 'silver', tournament: 'europe', rank: 2, from: now - 40 * 86_400_000 }, { kind: 'gold', tournament: 'weekly-user', rank: 1, from: now - 9 * 86_400_000 }];
    expect(S.activeEffect(list, { inClan: true, now }).kind).toBe('silver'); expect(S.activeEffect(list.slice(0, 1), { inClan: true, now }).kind).toBe('blue'); expect(S.activeEffect([list[2]], { inClan: true, now })).toEqual({ kind: 'none', animated: false });
    expect(S.activeEffect(list, { inClan: false, now })).toEqual({ kind: 'none', animated: false }); expect(S.activeEffect(list, { inClan: true, now, lowDevice: true })).toEqual({ kind: 'silver', animated: false });
    const top = [...list, { kind: 'gold' as const, tournament: 'champions', rank: 1, from: now }]; expect(S.activeEffect(top, { inClan: true, now }).kind).toBe('gold');
  });
});
