import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Cal from '../web-app/src/game/calendar';
import { nextCardVM, penalizedForNext } from '../web-app/src/game/nextMatchCard';
const mk = () => G.newSave({ lang: 'tr', username: 'u81', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#112233', '#ffffff'], emblem: { shape: 0, pattern: 0, icon: 0 } as any, stadiumName: 'S', slogan: 'x' } as any });
describe('V3.1/8 maç kartı organizasyon verisi', () => {
  it('lig maçı: org Lig, Sezon/Hafta gerçek, tema league', () => { const s = mk(); const v = nextCardVM(s, true)!; expect(v.org).toBe('Lig'); expect(v.sub).toMatch(/^Sezon \d+ · Hafta \d+$/); expect(v.theme).toBe('league'); expect(v.trophy).toBeUndefined(); });
  it('kupa maçı sıradaysa: kupa adı, tur adı, kupa simgesi ve tema; lig haftası YAZILMAZ', () => {
    const s = mk(); const rival = s.fixtures.find((f) => f.home !== G.MY_ID && f.away !== G.MY_ID)!.home; (Cal.calOf(s) as any).day = 0;
    (s as any).cups = { rights: [], archive: [], eds: [{ id: 'e1', cup: 'champions', season: s.season, entrants: [], groups: [], stages: ['QF'], stageRounds: [1], done: false, mine: true, fixtures: [{ id: 'c1', stage: 'QF', md: 1, day: 2, round: 1, home: G.MY_ID, away: rival, played: false }] }] };
    const v = nextCardVM(s, true)!; expect(v.m.comp).toBe('cup'); expect(v.org).toBe('Şampiyonlar Arenası'); expect(v.theme).toBe('champions'); expect(v.trophy).toBe('champions'); expect(v.sub).not.toMatch(/Hafta/); expect(v.homeId).toBe(G.MY_ID); expect(v.awayId).toBe(rival);
  });
  it('sezon bitince kart yok', () => { const s = mk(); s.fixtures.forEach((f) => { f.played = true; }); (s as any).cups = { rights: [], archive: [], eds: [] }; expect(nextCardVM(s)).toBeUndefined(); });
});
describe('V3.1/9 cezalı futbolcular', () => {
  it('yalnız suspension>0 olanlar; sıfırsa boş; kalan ceza ve neden', () => {
    const s = mk(); expect(penalizedForNext(s)).toEqual([]); const p = s.players[3] as any; p.suspension = 2; const l = penalizedForNext(s); expect(l.length).toBe(1); expect(l[0]).toMatchObject({ id: p.id, left: 2 }); expect(typeof l[0].reason).toBe('string');
  });
  it('geçmiş kırmızılar (stats.red) ceza sayılmaz', () => { const s = mk(); (s.players[0] as any).stats.red = 3; expect(penalizedForNext(s)).toEqual([]); });
});
