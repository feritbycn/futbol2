import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as Cups from '../web-app/src/game/cups';
import { calRead, goToDay } from '../web-app/src/game/calendar';
import { mkSave, playRounds, type Policy } from './simlib';

const pol: Policy = { price: 1, invest: false, sponsors: false, leagueId: 'M-TR-1' };
const ents = (n: number): S.Seeded[] => Array.from({ length: n }, (_, i) => ({ id: i === 0 ? 'ME' : `B${i}`, strength: 90 - i, country: `C${i % 6}` }));
describe('28/64 takım kupaları (saf mantık)', () => {
  it('32 takım: 8×4 grup, çift devre 6 maç/takım; ilk iki son 16; son16→çeyrek→yarı→final; şampiyon yazılır', () => {
    const ed = S.buildEdition('champions', 1, ents(32), 'ME', 38); expect(ed.groups.length).toBe(8); expect(ed.groups.every((g) => g.length === 4)).toBe(true);
    expect(ed.fixtures.length).toBe(8 * 12); for (const id of ents(32).map((e) => e.id)) expect(ed.fixtures.filter((f) => f.home === id || f.away === id).length).toBe(6);
    let n = 0; while (!ed.done && n++ < 300) { const f = ed.fixtures.find((x) => !x.played)!; S.settle(ed, f, f.home === 'ME' ? 2 : (f.id.length % 3), f.away === 'ME' ? 0 : 1); }
    expect(ed.done).toBe(true); expect(ed.stages.slice(6)).toEqual(['R16', 'QF', 'SF', 'F']); expect(ed.fixtures.filter((f) => f.stage === 'R16').length).toBe(8); expect(ed.fixtures.filter((f) => f.stage === 'F').length).toBe(1);
    for (let g = 0; g < 8; g++) { const t = S.groupTable(ed, g); const r16 = ed.fixtures.filter((f) => f.stage === 'R16').flatMap((f) => [f.home, f.away]); expect(r16).toContain(t[0].id); expect(r16).toContain(t[1].id); expect(r16).not.toContain(t[3].id); }
    expect(ed.champion).toBeTruthy();
  });
  it('küçük format: 16 takım 4 grup (çeyrek final başlar), 8 takım 2 grup (yarı final); tohumlu kura aynı sonucu verir; kupa günü lig gününe denk gelmez', () => {
    expect(S.cupFormat(16).groups).toBe(4); expect(S.cupFormat(8).groups).toBe(2);
    const a = S.buildEdition('europe', 1, ents(16), 'ME', 30), b = S.buildEdition('europe', 1, ents(16), 'ME', 30); expect(a.groups).toEqual(b.groups); expect(a.stages.slice(6)).toEqual(['QF', 'SF', 'F']);
    for (const f of a.fixtures) { expect((f.day - 6) % 7).not.toBe(0); expect(f.round).toBeLessThan(30); } const days = a.stages.map((_, i) => S.cupDay(a.stageRounds[i])); expect(new Set(days).size).toBe(days.length);
  });
  it('ulusal kupa: 20 takım tek maçlı eleme, bay hakkı üst tohumlara; eşitlikte penaltı', () => {
    const ed = S.buildEdition('national', 1, ents(20), 'ME', 38); expect(ed.groups.length).toBe(0); expect(ed.stages[0]).toBe('R32'); expect(ed.fixtures.filter((f) => f.stage === 'R32').length).toBe(4); expect((ed as any).byes.length).toBe(12); expect((ed as any).byes).toContain('ME');
    let n = 0; while (!ed.done && n++ < 100) { const f = ed.fixtures.find((x) => !x.played)!; S.settle(ed, f, 1, 1); } expect(ed.done).toBe(true); expect(ed.fixtures.every((f) => f.stage.startsWith('G') || f.pens)).toBe(true); expect(ed.fixtures.filter((f) => f.stage === 'F').length).toBe(1);
  });
  it('katılım bölgeleri: 20 takımda 1–3 Şampiyonlar, 4–5 Avrupa, 6–7 Kıtalar; küçük ligde kota ölçeklenir', () => {
    expect([1, 3, 4, 5, 6, 7, 8].map((p) => S.qualificationZone(p, 20, 1))).toEqual(['champions', 'champions', 'europe', 'europe', 'continents', 'continents', null]); expect(S.qualificationZone(1, 8, 1)).toBe('champions'); expect(S.qualificationZone(4, 8, 1)).toBeNull();
  });
});
describe('28/64 kupa kariyere bağlı (gerçek motor)', () => {
  it('ulusal kupa sezon başında kurulur; kupa maçı gerçek motorla oynanır; oynanmayan bir sonraki lig maçında otomatik; çift sonuç yazılmaz; lig/kupa günleri çakışmaz', () => {
    const s = mkSave('M-TR-1'); const ed = Cups.cupsOf(s).eds.find((e) => e.cup === 'national')!; expect(ed).toBeTruthy(); for (let i = 0; i < 14 && !Cups.myNext(ed); i++) playRounds(s, 1, pol); const my1 = Cups.myNext(ed)!; expect(my1).toBeTruthy();
    for (const f of ed.fixtures) expect((f.day - 6) % 7).not.toBe(0);
    if (my1.day > calRead(s).day) expect(Cups.playMine(s, ed.id).reason).toBe('not_yet'); const before = s.players.reduce((a, p) => a + p.stats.apps, 0);
    playRounds(s, Math.max(1, my1.round + 1 - s.round + 1), pol); const after = Cups.cupsOf(s).eds.find((e) => e.cup === 'national')!; const played = after.fixtures.filter((f) => f.played && (f.home === 'ME' || f.away === 'ME'));
    expect(played.length).toBeGreaterThanOrEqual(1); expect(played[0].auto).toBe(true); expect(s.players.reduce((a, p) => a + p.stats.apps, 0)).toBeGreaterThan(before + 0);
    const cnt = after.fixtures.filter((f) => f.played).length; Cups.settleOverdue(s, S.matchDay(my1.round + 1)); expect(after.fixtures.filter((f) => f.played).length).toBe(cnt);
  });
  it('manuel oyna: gün gelince oynanır, sonuç tabloya yazılır; sezon sonunda kupa tamamlanır, kayıt arşive TEK kez yazılır, sonraki sezon hak ve kura', () => {
    const s = mkSave('M-TR-1'); const lg = G.leagueOf(s.leagueId); const edId = Cups.cupsOf(s).eds[0].id; for (let i = 0; i < 14 && !Cups.myNext(Cups.cupsOf(s).eds[0]); i++) playRounds(s, 1, pol); const first = Cups.myNext(Cups.cupsOf(s).eds[0]);
    expect(first).toBeTruthy(); while (s.round <= first.round && !G.seasonOver(s)) playRounds(s, 1, pol); expect(Cups.playMine(s, edId, {}).reason).toBe('not_yet'); goToDay(s, first.day); const r = Cups.playMine(s, edId, {}); expect(r.ok).toBe(true); expect(r.fix!.played).toBe(true); expect(r.fix!.auto).toBeFalsy(); expect(Cups.playMine(s, edId, {}).fix?.id).not.toBe(first.id);
    playRounds(s, lg.teams * 2 - 2 - s.round + 1, pol); const season = s.season; expect(G.seasonOver(s)).toBe(true); const sum = G.endSeason(s); const arch = Cups.cupsOf(s).archive.filter((a) => a.season === season); expect(arch.length).toBe(1); expect(Cups.cupsOf(s).eds[0].done).toBe(true);
    const n0 = Cups.cupsOf(s).archive.length; G.endSeason(s); expect(Cups.cupsOf(s).archive.length).toBe(n0 + 0 || n0); G.startNextSeason(s, sum);
    expect(Cups.cupsOf(s).eds.some((e) => e.season === season + 1 && e.cup === 'national')).toBe(true); expect(Cups.cupsOf(s).archive.filter((a) => a.season === season).length).toBe(1);
  });
});
describe('28/64 hak kazanma → sonraki sezon kupası', () => {
  it('lig sonu 1. → Şampiyonlar Arenası hakkı; sonraki sezon 32 takımlık kura (8×4), bizim grubumuz var; hak bir kez kullanılır', () => {
    const s = mkSave('M-TR-1'); const lg = G.leagueOf(s.leagueId); playRounds(s, lg.teams * 2 - 2, pol); expect(G.seasonOver(s)).toBe(true);
    for (const r of Object.values(s.table)) { r.points = r.id === 'ME' ? 999 : 1; r.gd = r.id === 'ME' ? 99 : 0; r.gf = r.id === 'ME' ? 99 : 0; } for (const f of s.fixtures) if (f.home === 'ME') { f.hg = 3; f.ag = 0; } else if (f.away === 'ME') { f.hg = 0; f.ag = 3; }
    const sum = G.endSeason(s); expect(sum.rank).toBe(1); expect(Cups.cupsOf(s).rights.some((r) => r.cup === 'champions' && r.season === s.season + 1)).toBe(true); G.startNextSeason(s, sum);
    const ed = Cups.cupsOf(s).eds.find((e) => e.cup === 'champions')!; expect(ed).toBeTruthy(); expect(ed.groups.length).toBe(8); expect(ed.groups.some((g) => g.includes('ME'))).toBe(true); expect(ed.fixtures.filter((f) => f.home === 'ME' || f.away === 'ME').length).toBe(6);
    expect(Cups.cupsOf(s).eds.filter((e) => e.cup === 'champions').length).toBe(1); expect(S.CUP_KINDS).toContain('world');
  });
});
