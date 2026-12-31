import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as S from '@fi/shared';
import { simulateMatch } from '@fi/match-engine';
import * as G from '../web-app/src/game/state';
import * as AR from '../web-app/src/game/arena';
import { useStore } from '../web-app/src/game/store';
const mk = () => G.newSave({ lang: 'tr', username: 'AN', guest: true, club: { name: 'T FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any) as any;
const sv = () => useStore.getState().save as any;
describe('V4.3.263 taktik antrenmanı', () => {
  it('her oturum güncel ana takımın taze kopyası; deneme maçına gidip dönmek aynı oturum; ana takım değişmez', () => {
    useStore.setState({ save: mk() } as any); AR.openLab(); AR.setLab({ diff: 'hard', tactics: { ...sv().arenaLab.tactics, press: 'full' } }); expect(sv().tactics?.press).not.toBe('full'); AR.startLab(sv()); AR.closeMatch(); AR.openLab(); expect(sv().arenaLab.tactics.press).toBe('full'); /* yeni oturum */ useStore.getState().mutate((x: any) => { x.formationId = '4-3-3'; x.lineupIds = AR.autoXI(x, '4-3-3'); }); AR.openLab(); const l = sv().arenaLab; expect(l.formationId).toBe('4-3-3'); expect(l.lineupIds).toEqual(sv().lineupIds); expect(l.lineupIds).not.toBe(sv().lineupIds); expect(l.tactics.press).not.toBe('full'); expect(l.diff).toBe('hard');
  });
  it('kolay / orta / zor gerçek fark yaratır', () => { useStore.setState({ save: mk() } as any); const s = sv(); const l = AR.labOf(s); const h = AR.labSetup(s, l); const pt = (d: S.Diff) => { let p = 0; for (let i = 0; i < 80; i++) { const o = AR.aiTeam(`z${i}`, AR.setupPw(h) + S.DIFF_EDGE[d], 'M'); const r = simulateMatch({ id: `z${i}`, seed: `z${i}`, home: h, away: AR.aiSetup(o, 'M'), rules: { neutral: true, homeAdvantage: 0 } } as any).score; p += r[0] > r[1] ? 3 : r[0] === r[1] ? 1 : 0; } return p; }; const [e, m, z] = (['easy', 'medium', 'hard'] as S.Diff[]).map(pt); expect(e).toBeGreaterThan(m); expect(m).toBeGreaterThan(z); }, 60_000);
  it('eski kadroyla maç başlatılmaz: gönderim başarısızsa hata döner; süren gönderim beklenir', async () => { useStore.setState({ save: mk() } as any); const a = readFileSync('web-app/src/game/warSquad.ts', 'utf8'), u = readFileSync('web-app/src/screens/arenaUi.tsx', 'utf8'); expect(a).toContain('for (let i = 0; busy && i < 80; i++)'); expect(u).toContain('if (e) setErr(e); else start();'); expect(await AR.ready()).toBe('network'); expect(AR.errText('squad_sync')).toContain('eski kadroyla başlatılmadı'); });
});
