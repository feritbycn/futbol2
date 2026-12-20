import { describe, it, expect } from 'vitest';
import { CLUB_RE, SHORT_RE } from '../web-app/src/game/profileFees';
import { readFileSync } from 'fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V4.3.157 karakter sınırları', () => {
  it('takım adı 3–20, kısaltma 2–3', () => {
    expect(CLUB_RE.test('ab')).toBe(false); expect(CLUB_RE.test('abc')).toBe(true); expect(CLUB_RE.test('a'.repeat(20))).toBe(true); expect(CLUB_RE.test('a'.repeat(21))).toBe(false);
    expect(SHORT_RE.test('A')).toBe(false); expect(SHORT_RE.test('AB')).toBe(true); expect(SHORT_RE.test('ABC')).toBe(true); expect(SHORT_RE.test('ABCD')).toBe(false);
  });
  it('sunucu: takım adı, klan adı 3–20, klan açıklaması 250, etiket 2–5', () => {
    expect(rd('server/src/profileCfg.ts')).toContain("{3,20}$/u"); const c = rd('server/src/clan.ts');
    expect(c.match(/\{3,20\}\$\/u/g)!.length).toBe(3); expect(c).not.toContain('{3,24}'); expect(c).toContain('slice(0, 250)'); expect(c).toContain('{2,5}');
    const r = rd('server/src/clanRoutes.ts'); expect(r).toContain('desc: z.string().max(250)'); expect(r).toContain('name: z.string().max(20)');
  });
  it('arayüz alanları aynı sınırlara sahip', () => {
    expect(rd('web-app/src/screens/clanCenter.tsx')).toContain('maxLength={250}'); expect(rd('web-app/src/screens/clanv2.tsx')).toContain('maxLength={250}'); expect(rd('web-app/src/screens/onboarding.tsx')).toContain('maxLength={20}');
  });
});
