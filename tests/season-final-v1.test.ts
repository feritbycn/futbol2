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
import * as A from '../web-app/src/game/awards';
describe('16/20 ek ödüller ve istatistik', () => {
  const c = (id: string, pos: string, o: Partial<A.Cand> = {}): A.Cand => ({ id, name: id, pos, age: 25, apps: 30, minutes: 2500, goals: 0, assists: 0, cleanSheets: 0, rating: 7, score: 7, ...o });
  it('asist kralı: en çok asist; asist yoksa verilmez', () => {
    expect(A.pick('assist', [c('a', 'CM', { assists: 5 }), c('b', 'ST', { assists: 9 })], 38).winner?.id).toBe('b');
    expect(A.pick('assist', [c('a', 'CM')], 38).winner).toBeNull();
  });
  it('mevki ödülleri yalnız kendi mevkisinden ve eşik üstünden', () => {
    const xs = [c('d1', 'CB', { score: 7.4 }), c('m1', 'CM', { score: 8.5 }), c('d2', 'LB', { score: 7.9, apps: 5 })];
    expect(A.pick('defender', xs, 38).winner?.id).toBe('d1'); expect(A.pick('midfielder', xs, 38).winner?.id).toBe('m1'); expect(A.pick('attacker', xs, 38).winner).toBeNull();
  });
  it('istikrarlı: en çok dakika, reyting eşiği; ek ödüller para vermez', () => {
    expect(A.pick('steady', [c('x', 'CM', { minutes: 3000, rating: 6.4 }), c('y', 'CB', { minutes: 2700 })], 38).winner?.id).toBe('y');
    expect(A.HONOR_ONLY).toContain('improved');
  });
  it('en çok gelişen: sezon başı kaydı yoksa verilmez; kayıt varsa gerçek GEN farkı', () => {
    const s = mk(); const p = s.players[0]; const cand = c(p.id, p.position);
    delete (s as any).ovrStart; expect(A.pickImproved(s, [cand], 10).winner).toBeNull();
    (s as any).ovrStart = { season: s.season, v: { [p.id]: p.ovr - 3 } }; expect(A.pickImproved(s, [cand], 10).winner?.value).toBe(3);
  });
  it('sezon istatistiği kapanışta bir kez yazılır, ilk sezonda karşılaştırma yok', () => {
    const s = mk(); SF.closeSeason(s); const st = SF.statsStore(s)[s.season]; expect(st).toBeTruthy(); expect(SF.statsStore(s)[s.season - 1]).toBeUndefined(); expect(st.dLvl).toBe(0);
    const before = JSON.stringify(st); SF.closeSeason(s); expect(JSON.stringify(SF.statsStore(s)[s.season])).toBe(before);
  });
});
import * as PF from '../web-app/src/game/prepFlow';
describe('19/20 hazırlık merkezi', () => {
  it('kontrol listesi: yalnız kadro zorunlu olabilir; kaleci yoksa zorunlu; kapanıştan önce nextInfo yok', () => {
    const s = mk(); expect(PF.nextInfo(s)).toBeNull(); SF.closeSeason(s);
    for (const p of s.players) p.contract.seasonsLeft = 3; expect(PF.checklist(s).find((i) => i.id === 'squad')!.status).not.toBe('mandatory');
    for (const p of s.players.filter((x) => x.position === 'GK')) p.contract.seasonsLeft = 1;
    const it = PF.checklist(s); expect(it.find((i) => i.id === 'squad')!.status).toBe('mandatory'); expect(it.filter((i) => i.status === 'mandatory').length).toBe(1);
    expect(PF.nextInfo(s)!.teams).toBeGreaterThan(1);
  });
  it('Yeni sezona başla: iki çağrı tek ilerleme; takvim birikimi sıfırlanır', () => {
    const s = mk(); SF.closeSeason(s); const n = s.season; (s as any).calTick = { at: 1, prog: 99999 };
    expect(SF.beginNextSeason(s)).toBe(true); expect(SF.beginNextSeason(s)).toBe(false); expect(s.season).toBe(n + 1); expect((s as any).calTick.prog).toBeUndefined();
  });
});
