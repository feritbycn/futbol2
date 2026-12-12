import { it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
it('toplu antrenmanda (çoğu oyuncu meşgul) maç kurulumu 11 kişi verir', () => {
  const s = G.newSave({ lang: 'tr', username: 'bz', guest: true, club: { name: 'Yeni FK', short: 'YFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffffff'] } } as any);
  s.players.forEach((p: any, i) => { if (i > 7) p.trainBusy = true; }); const m = G.mySetup(s); expect(m.lineup.length).toBe(11);
  s.players.forEach((p: any) => { p.trainBusy = true; }); expect(G.mySetup(s).lineup.length).toBe(11);
});
