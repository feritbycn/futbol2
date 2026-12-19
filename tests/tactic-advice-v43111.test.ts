import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { adviseTactic } from '../web-app/src/game/tacticAdvice';
import { DEFAULT_TACTICS } from '@fi/shared';
const base = () => ({ ...DEFAULT_TACTICS } as any);
describe('V4.3.111 önerilen taktik', () => {
  it('ilk dakikalarda, önde iken ve 88. dakikadan sonra öneri yok', () => {
    expect(adviseTactic(base(), base(), 20, 0, 1)).toBeNull();
    expect(adviseTactic(base(), base(), 70, 2, 1)).toBeNull();
    expect(adviseTactic(base(), base(), 89, 0, 1)).toBeNull();
  });
  it('rakip taktiğine göre farklı öneri', () => {
    const hi = adviseTactic(base(), { ...base(), defLine: 'high' }, 62, 0, 1)!; expect(hi.id).toBe('behind'); expect(hi.patch.passing).toBe('direct'); expect(hi.patch.counter).toBe(true);
    const dp = adviseTactic(base(), { ...base(), defLine: 'deep', mentality: 'defensive' }, 62, 0, 1)!; expect(dp.id).toBe('wings'); expect(dp.patch.attackSide).toBe('both'); expect(dp.warn.length).toBeGreaterThan(0);
    const at = adviseTactic(base(), { ...base(), mentality: 'veryAttacking' }, 62, 1, 1)!; expect(at.id).toBe('counter');
    expect(dp.sig).not.toBe(hi.sig);
  });
  it('zaten önerilen taktikteyse öneri çıkmaz; rakip değişince imza değişir', () => {
    const o = { ...base(), defLine: 'high' }; const a = adviseTactic(base(), o, 62, 0, 0)!; expect(adviseTactic({ ...base(), ...a.patch }, o, 62, 0, 0)).toBeNull();
    const b = adviseTactic(base(), { ...o, defLine: 'deep', mentality: 'defensive' }, 62, 0, 0)!; expect(b.sig).not.toBe(a.sig);
  });
  it('arayüz: buton, panel, uygula ve kapat var', () => {
    const m = readFileSync('web-app/src/screens/match.tsx', 'utf8');
    expect(m).toContain("setPanel('advice')"); expect(m).toContain('Önerilen Taktiği Uygula'); expect(m).toContain('Taktik önerisi'); expect(m).toContain("cmd({ type: 'tactics', patch: advice.patch })"); expect(readFileSync('web-app/src/game/toastSpecs.ts', 'utf8')).toContain('Rakip taktiğini değiştirdi'); expect(m).toContain('tacticSpec(');
  });
});
