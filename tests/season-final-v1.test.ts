import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as SF from '../web-app/src/game/seasonFlow';
import { readFileSync } from 'fs';
const mk = () => G.newSave({ lang: 'tr', username: 'u', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#ff0000', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
describe('15/20 sezon finali', () => {
  it('kutlama türleri yalnız gerçek sonuçtan: şampiyon+yükselme ayrı kayıt, orta sıra sade, gerçekleşmeyen yok', () => {
    expect(SF.kindsOf({ rank: 1, champion: true, promoted: true, relegated: false })).toEqual(['champion', 'promoted']);
    expect(SF.kindsOf({ rank: 2, champion: false, promoted: false, relegated: false })).toEqual(['second']);
    expect(SF.kindsOf({ rank: 3, champion: false, promoted: false, relegated: false })).toEqual(['third']);
    expect(SF.kindsOf({ rank: 9, champion: false, promoted: false, relegated: false })).toEqual(['mid']);
    expect(SF.kindsOf({ rank: 18, champion: false, promoted: false, relegated: true })).toEqual(['relegated']);
  });
  it('closeSeason tek kez: ikinci çağrı ödül/kupa/kayıt eklemez; ödül gerçek tablodan', () => {
    const s = mk();
    const m0 = s.money; const a = SF.closeSeason(s); const m1 = s.money; const b = SF.closeSeason(s);
    expect(b).toBe(a); expect(s.money).toBe(m1); expect(SF.achievements(s).length).toBe(a.ach.length);
    expect(a.ach[0].prize).toBe(a.prize);
  });
  it('beginNextSeason tek kez: sezon yalnız +1 artar', () => {
    const s = mk(); const season = s.season; SF.closeSeason(s); expect(SF.beginNextSeason(s)).toBe(true); expect(s.season).toBe(season + 1); expect(SF.beginNextSeason(s)).toBe(false); expect(s.season).toBe(season + 1);
    expect(SF.achievements(s).length).toBeGreaterThan(0); // kariyer kaydı yeni sezonda korunur
  });
  it('UI: kutlama atlanabilir, 4–6 sn, azaltılmış harekette animasyonsuz, "Hesaba aktarıldı" yalnız credited', () => {
    const c = readFileSync(new URL('../web-app/src/ui/SeasonCelebration.tsx', import.meta.url), 'utf8');
    expect(c).toContain('Math.min(6000, Math.max(4000'); expect(c).toContain('scel-skip'); expect(c).toContain('reduceMotion'); expect(c).toContain('credited && !replay');
    const m = readFileSync(new URL('../web-app/src/screens/match.tsx', import.meta.url), 'utf8'); expect(m).toContain('SF.closeSeason'); expect(m).toContain('SF.beginNextSeason');
  });
});
