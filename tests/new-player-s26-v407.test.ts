import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as Pr from '../web-app/src/game/prep';
import { tipFor, dismissTip } from '../web-app/src/game/ctxTip';
import { NPC, NPS, applyNpCfg } from '../web-app/src/game/newPlayer';
import { NP_DEFAULTS } from '@fi/shared';
import { simulateMatch } from '@fi/match-engine';
const mk = () => G.newSave({ lang: 'tr', username: 'S26', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#fff', '#000'], logo: '05' } as any } as any);
const loss = (s: any) => s.history.unshift({ season: 1, round: s.history.length + 1, opp: 'X', home: true, gf: 0, ga: 1, xp: 10, money: 0, ev: [], sc: [0, 1], st: { shots: [5, 6], onT: [1, 2], poss: 50, corners: [1, 1], fouls: [1, 1] } });
describe('Aşama 26: erken destek, öneri, ödül oranı, ipucu', () => {
  it('ilk korumalı maçlarda 2 üst üste yenilgi mevcut destek sistemini açar; 11. maçtan sonra açmaz', () => {
    applyNpCfg({ ...NP_DEFAULTS }); NPS.done = null; const s: any = mk(); expect(Pr.slumpActive(s).active).toBe(false);
    loss(s); expect(Pr.slumpActive(s).active).toBe(false); loss(s); const a = Pr.slumpActive(s); expect(a.active).toBe(true); expect(a.why).toBe('early');
    s.np = { done: 10, ids: [] }; NPS.done = 10; expect(Pr.slumpActive(s).active).toBe(false);
  });
  it('önerilen kadro yalnız onayla uygulanır ve geçerli 11 kişi döner', () => {
    const s: any = mk(); const before = JSON.stringify(s.lineupIds); const rec = Pr.recommendLineup(s)!; expect(rec).toBeTruthy(); expect(rec.lineupIds.length).toBe(11); expect(new Set(rec.lineupIds).size).toBe(11); expect(JSON.stringify(s.lineupIds)).toBe(before);
    expect(rec.power).toBeGreaterThanOrEqual(rec.current - 0.5); expect(Pr.applyRecommended(s, rec).ok).toBe(true); expect(s.lineupIds).toEqual(rec.lineupIds);
  });
  it('ödül oranı yalnız açıkken uygulanır (galibiyet 100 / beraberlik 65 / mağlubiyet 35)', () => {
    const run = (en: boolean, gf: number, ga: number) => { applyNpCfg({ ...NP_DEFAULTS, rewardEnabled: en }); NPS.done = null; const s: any = mk(); const f = G.myFixture(s)!; const home = f.home === G.MY_ID; const r: any = simulateMatch(G.matchConfig(s, f)); r.score = home ? [gf, ga] : [ga, gf]; const x0 = s.xp + (s.managerLevel - 1) * 1e6; G.finishMyMatch(s, f, r); return s.history[0].xp + 0 * x0; };
    const off = [run(false, 2, 0), run(false, 1, 1), run(false, 0, 2)]; const on = [run(true, 2, 0), run(true, 1, 1), run(true, 0, 2)];
    expect(off[0]).toBeGreaterThan(off[2]); expect(on[0]).toBeGreaterThan(on[1]); expect(on[1]).toBeGreaterThan(on[2]); expect(on[2]).toBeGreaterThanOrEqual(1); applyNpCfg({ ...NP_DEFAULTS });
  });
  it('bağlamsal ipucu bir kez, rehber atlanınca hiç gösterilmez', () => {
    const s: any = mk(); expect(tipFor(s, 'tactics')).toBeTruthy(); dismissTip(s, 'tactics'); expect(tipFor(s, 'tactics')).toBeNull(); expect(tipFor(s, 'home')).toBeNull(); expect(tipFor(s, 'transfer')).toBeTruthy(); s.guide = { skipped: true, done: {}, rewarded: {}, completed: false }; expect(tipFor(s, 'transfer')).toBeNull();
  });
});
