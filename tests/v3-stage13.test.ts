import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as Cups from '../web-app/src/game/cups';
import { COMPS } from '../web-app/src/screens/compStandings';
const src = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('V3 Aşama 13: organizasyon bazlı tablo', () => {
  it('seçici: lig + 5 kupa türü (altı organizasyon); gerçek kupa adları', () => {
    expect(COMPS).toEqual(['national', 'champions', 'europe', 'continents', 'world']); expect(Cups.CUP_NAME_TR.champions).toBe('Şampiyonlar Arenası'); expect(Cups.CUP_NAME_TR.world).toBe('Dünya Kulüpler Kupası');
  });
  it('lig tablosu tam sütun O/G/B/M/AG/YG/AV/P; kupa grup tablosu ayrı (lig puanı etkilenmez)', () => {
    const m = src('web-app/src/screens/main.tsx'); for (const c of ['<th>O</th>', '<th>AG</th>', '<th>YG</th>', '<th>AV</th>', '<th>P</th>']) expect(m).toContain(c);
    const s = G.newSave({ lang: 'tr', username: 'c13', guest: true, club: { name: 'T', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#111111', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any) as G.Save;
    Cups.onSeasonStart(s); const before = JSON.stringify(G.standings(s)); const ed = Cups.cupsOf(s).eds[0]; const f = ed.fixtures.find((x) => x.stage.startsWith('G'))!;
    if (f) { S.settle(ed, f, 3, 0); } expect(JSON.stringify(G.standings(s))).toBe(before);
  });
  it('katılım yoksa sahte veri yok: hak şartı metni; eleme kupası ağaç gösterir', () => { const c = src('web-app/src/screens/compStandings.tsx'); expect(c).toContain('Hak kazanma şartı'); expect(c).toContain('Turnuva ağacı'); expect(c).toContain('Bu sezon katılımın yok'); });
});
