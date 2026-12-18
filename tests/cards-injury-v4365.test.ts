import { describe, it, expect } from 'vitest';
import { simulateMatch } from '@fi/match-engine';
import { injuryStrengthK, recoveryAgeK, DEFAULT_TACTICS } from '@fi/shared';
import { team } from './helpers';

const run = (tk: 'aggressive' | 'careful', n = 40) => { let y = 0, inj = 0; for (let i = 0; i < n; i++) { const h = team(70, `h${i}`), a = team(70, `a${i}`); (h as any).tactics = { ...DEFAULT_TACTICS, tackling: tk }; (a as any).tactics = { ...DEFAULT_TACTICS, tackling: tk }; const r = simulateMatch({ id: `c${i}`, seed: `c${i}`, home: h, away: a }); y += r.stats.home.yellow + r.stats.away.yellow + r.stats.home.red + r.stats.away.red; inj += r.injuries.length; } return { cards: y / n, inj: inj / n }; };
describe('V4.3.65 kart ve sakatlık dengesi', () => {
  it('güçlü oyuncunun sakatlık riski düşer; yaşlıda iyileşme uzar', () => {
    expect(injuryStrengthK(90)).toBeLessThan(injuryStrengthK(70)); expect(injuryStrengthK(70)).toBeLessThan(injuryStrengthK(50)); expect(injuryStrengthK(99)).toBeGreaterThanOrEqual(0.7);
    expect(recoveryAgeK(34)).toBeGreaterThan(recoveryAgeK(27)); expect(recoveryAgeK(22)).toBeLessThan(recoveryAgeK(27)); expect(recoveryAgeK(45)).toBeLessThanOrEqual(1.8);
  });
  it('agresif müdahale dikkatliden belirgin çok kart getirir', () => {
    const a = run('aggressive'), c = run('careful'); expect(a.cards).toBeGreaterThan(c.cards * 1.3); expect(a.cards).toBeLessThan(9); expect(c.cards).toBeGreaterThan(0);
  });
});
