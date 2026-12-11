import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Cal from '../web-app/src/game/calendar';
import * as S from '@fi/shared';
import { phaseOf } from '../web-app/src/game/matchPhase';
import { simulateMatch } from '@fi/match-engine';
const mk = () => G.newSave({ lang: 'tr', username: 'ph', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
describe('3/20: durum makinesi ve tek seferlik işlem anahtarları', () => {
  it('once(): aynı matchId+tür yalnız ilk çağrıda true; farklı tür/ID bağımsız', () => { const s = mk(); expect(G.once(s, 'm1', 'finish')).toBe(true); expect(G.once(s, 'm1', 'finish')).toBe(false); expect(G.once(s, 'm1', 'reward')).toBe(true); expect(G.once(s, 'm2', 'finish')).toBe(true); });
  it('anahtar sayısı sınırlı (600) ve kayıtla saklanır', () => { const s = mk(); for (let i = 0; i < 700; i++) G.once(s, 'x' + i, 'a'); expect(Object.keys((s as any).ops).length).toBe(600); expect(JSON.parse(JSON.stringify(s)).ops['x699:a']).toBe(1); });
  it('maç kesinleştirme iki kez çağrılsa da puan/para/tur/maç sayısı bir kez uygulanır', () => {
    const s = mk(); s.seasonStarted = true; const f = G.myFixture(s)!; const cfg = G.matchConfig(s, f); const res = simulateMatch(cfg);
    G.finishMyMatch(s, f, res); const snap = JSON.stringify({ m: s.money, r: s.round, t: s.table[G.MY_ID], h: s.history.length });
    f.played = false; G.finishMyMatch(s, f, res); /* ikinci çağrı (kopya) tamamen engellenir */
    expect(JSON.stringify({ m: s.money, r: s.round, t: s.table[G.MY_ID], h: s.history.length })).toBe(snap);
  });
  it('yaşam döngüsü: bekleme → hazır (manuel başlatma) → sezon sonu', () => {
    const s = mk(); s.seasonStarted = true; const f = G.myFixture(s)!; Cal.calOf(s).day = S.matchDay(f.round) - 3; expect(phaseOf(s).phase).toBe('waiting');
    Cal.calOf(s).day = S.matchDay(f.round); const p = phaseOf(s); expect(p.phase).toBe('ready'); expect(p.matchId).toBe(f.id);
    (s as any).liveReq = f.id; expect(phaseOf(s).phase).toBe('preparing'); delete (s as any).liveReq;
    s.round = 999; expect(phaseOf(s).phase).toBe('season_over');
  });
});
describe('4/20: geliştirici zaman günlüğü', () => {
  it('günlük halka tamponu sınırlı ve panel yalnız test modunda bağlı', async () => {
    const CK = await import('../web-app/src/game/clockAcct'); for (let i = 0; i < 100; i++) CK.dev({ at: i, src: 't', realMs: 1, fgMs: 1 }); expect(CK.devLog.length).toBeLessThanOrEqual(60);
    const fs = await import('node:fs'); const m = fs.readFileSync(new URL('../web-app/src/screens/more.tsx', import.meta.url), 'utf8'); expect(m).toMatch(/G_isTest\(s\) && <><DevTimePanel/);
  });
});
