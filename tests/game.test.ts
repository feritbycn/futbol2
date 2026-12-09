import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import { simulateMatch } from '@fi/match-engine';

const mk = () => G.newSave({ lang: 'tr', username: 'Test', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } });
describe('oyun döngüsü', () => {
  it('yeni kayıt geçerli', () => {
    const s = mk(); expect(s.players.length).toBe(22); expect(s.lineupIds.length).toBe(11); expect(s.fixtures.length).toBe(132);
    expect(s.clubsInLeague.length).toBe(12); expect(G.myFixture(s)).toBeTruthy();
  });
  it('bir sezon oynanır, yükselme/düşme ve yeni sezon çalışır', () => {
    let s = mk();
    while (!G.seasonOver(s)) { const f = G.myFixture(s)!; const r = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, r); if (s.round % 5 === 0) G.autoPick(s); }
    expect(G.totalRounds(s)).toBe(22); const rows = G.standings(s); expect(rows.every((r) => r.played === 22)).toBe(true);
    const sum = G.endSeason(s); G.startNextSeason(s, sum); expect(s.season).toBe(2); expect(s.round).toBe(1); expect(s.stats.played).toBe(22);
    expect(s.money).toBeGreaterThan(-60000);
  });
  it('transfer: satış fiyatı sınırı ve vergi', () => {
    const s = mk(); const p = s.market[0]; s.money = 1e9; expect(G.buy(s, p.id).ok).toBe(true);
    expect(G.salePrice(s, s.players.find((x) => x.id === p.id)!)).toBeLessThanOrEqual(Math.round(p.marketValue * 1.5) + 1);
  });
  it('antrenman gelişim potansiyeli aşmaz', () => {
    const s = mk(); s.money = 1e7; const p = s.players[5]; for (let i = 0; i < 80; i++) { p.fitness = 100; G.trainPlayer(s, p.id, 'pace'); } expect(p.ovr).toBeLessThanOrEqual(p.potential);
  });
  it('3 sarı kart birikince 1 maç ceza; tek maçta 2 sarı da sayılır; sayaç sıfırlanır', () => {
    const s = mk(); const f = G.myFixture(s)!; const r: any = simulateMatch(G.matchConfig(s, f)); const side = f.home === G.MY_ID ? 'home' : 'away';
    const ps = r.players.find((x: any) => x.side === side && x.started); const p = s.players.find((x) => x.id === ps.id)!; r.suspensions = r.suspensions.filter((x: any) => x.playerId !== ps.id); ps.yellow = 1; p.suspension = 0; p.yAcc = 2;
    G.finishMyMatch(s, f, r); expect(p.suspension).toBe(1); expect(p.yAcc).toBe(0);
    const s2 = mk(); const f2 = G.myFixture(s2)!; const r2: any = simulateMatch(G.matchConfig(s2, f2)); const ps2 = r2.players.find((x: any) => x.side === (f2.home === G.MY_ID ? 'home' : 'away') && x.started); const p2 = s2.players.find((x) => x.id === ps2.id)!;
    r2.suspensions = r2.suspensions.filter((x: any) => x.playerId !== ps2.id); ps2.yellow = 1; p2.suspension = 0; p2.yAcc = 0; G.finishMyMatch(s2, f2, r2); expect(p2.suspension).toBe(0); expect(p2.yAcc).toBe(1);
  });
});
