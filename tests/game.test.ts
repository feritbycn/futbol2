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
});
