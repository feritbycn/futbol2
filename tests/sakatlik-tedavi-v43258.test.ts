import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as G from '../web-app/src/game/state'; import * as NL from '../web-app/src/game/notifLog'; import * as D from '../web-app/src/game/discipline'; import * as IRT from '../web-app/src/game/injuryRt';
const rd = (f: string) => readFileSync(new URL(`../web-app/src/screens/${f}.tsx`, import.meta.url), 'utf8');
const mk = () => G.newSave({ lang: 'tr', username: 'sk', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 } } } as any);
const hurt = (s: G.Save, i: number, type: string, m: number) => { s.players[i].injury = null; IRT.apply(s, s.players[i], { type, matches: m }, Date.now()); return s.players[i]; };
describe('V4.3.258 sakat futbolcu → tedavi', () => {
  it('bildirim doğrudan Sağlık Merkezi’ne gider; önceden kaydedilmiş eski bildirim de düzelir', () => {
    const s = mk(); NL.sync(s); const p = hurt(s, 3, 'muscle', 4); NL.sync(s); const e = ((s as any).nlog as NL.NEntry[]).find((x) => x.key === 'notif.injured')!; expect(e).toMatchObject({ go: 'health', params: { pid: p.id }, pend: 1 });
    e.go = 'roster'; NL.sync(s); expect(e.go).toBe('health'); hurt(s, 4, 'knee', 5); expect(G.notifications(s).find((x) => x.key === 'notif.injured')!.go).toBe('health');
  });
  it('kısaltılamayan sakatlık: tedavi kuralıyla birebir aynı karar; bildirim "Bekliyor" demez', () => {
    for (const t of ['fatigue', 'contact', 'muscle', 'ankle', 'knee', 'long']) for (let m = 1; m <= 6; m++) { const s = mk(); const p = hurt(s, 2, t, m); const can = IRT.canTreat(p); const r = D.rewardAd(s, 'health', p.id); expect(r.ok, `${t}${m}`).toBe(can); if (!can) expect(r.err).toBe('min_reached'); }
    const s = mk(); NL.sync(s); hurt(s, 2, 'ankle', 1); NL.sync(s); const e = ((s as any).nlog as NL.NEntry[]).find((x) => x.key === 'notif.injured')!; expect(e.pend).toBeUndefined(); expect(e.go).toBe('health');
  });
  it('ekranlar: detayda tedavi düğmesi; işe yaramayacak reklam açılmaz', () => { const m = rd('main'), a = rd('adFlow'); expect(m).toContain("go('health', { pid: p.id })"); expect(m).toContain('Tedavi Et'); expect(a.indexOf('IRT.canTreat(q)')).toBeGreaterThan(0); expect(a.indexOf('IRT.canTreat(q)')).toBeLessThan(a.indexOf('A.playAd(req)')); for (const f of ['health', 'lineupFix']) expect(rd(f)).toContain('IRT.canTreat('); });
});
