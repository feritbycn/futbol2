import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as C from '../web-app/src/game/club';
import { simulateMatch } from '@fi/match-engine';
const mk = (u: string) => G.newSave({ lang: 'tr', username: u, guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
describe('canlı/otomatik maç döngüsü hatası: fikstür kimliği sezonlar arasında tekrar eder', () => {
  it('önceki sezonda aynı kimlikle oynanmış maç, yeni sezondaki aynı kimlikli maçı engellemez (maç uygulanır, fikstür oynandı olur)', () => {
    const s = mk('loop1'); const f = G.myFixture(s)!; C.beginMatch(s, f); G.finishMyMatch(s, f, simulateMatch(G.matchConfig(s, f))); expect(s.fixtures.find((q) => q.id === f.id)!.played).toBe(true);
    s.season = 2; const again = s.fixtures.find((q) => q.id === f.id)!; again.played = false; s.round = f.round; const pts0 = s.history.length; C.beginMatch(s, again); G.finishMyMatch(s, again, simulateMatch(G.matchConfig(s, again)));
    expect(again.played).toBe(true); expect(s.history.length).toBe(pts0 + 1);
  });
  it('aynı sezonda aynı maç iki kez uygulanmaz (çift ödül/puan yok)', () => {
    const s = mk('loop2'); const f = G.myFixture(s)!; C.beginMatch(s, f); const r = simulateMatch(G.matchConfig(s, f)); G.finishMyMatch(s, f, r); const h = s.history.length, m = s.money; G.finishMyMatch(s, f, r); expect(s.history.length).toBe(h); expect(s.money).toBe(m);
  });
});
