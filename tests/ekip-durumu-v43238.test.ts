import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AiHire } from '../server/src/aiHire';
import { teamRows, teamMember } from '../web-app/src/screens/clanWars';

async function world(n: number) {
  const t = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000; const st = new MemoryStore(); const svc = new ClanService(st, () => t); const war = new WarService(svc, st, () => t); const hire = new AiHire(st, svc, () => t); war.hire = hire; svc.seats = (id) => hire.seats(id); hire.busy = (c) => war.busyOf(c); war.crOf = async (u: number) => ({ colors: ['#111111', '#222222'], logo: `L${u}` }) as any;
  const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `t${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(us[0], 't0', { name: 'Ekip', tag: 'EKP', joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(us[i], `t${i}`, c.id); return { st, svc, war, hire, us, cid: c.id as number };
}
describe('V4.3.238 Ekip Durumu: gerçek takım logoları', () => {
  it('bekleyen → hazırlanan → rakip aranan ekip üyeleri sunucu kaydından; sayaç ile logo sayısı eşit, üye iki yerde görünmez', async () => {
    const w = await world(3); await w.st.kvPut(`level:${w.us[1]}`, 17); let d: any = await w.war.me(w.us[0]); let r = teamRows(d); expect(r.map((x) => [x.k, x.n])).toEqual([['wait', 3]]); expect([...r[0].ids!].sort()).toEqual([...w.us].sort());
    expect(teamMember(d, w.us[1])).toMatchObject({ level: 17, ai: false, power: d.ratings[w.us[1]], cr: { logo: `L${w.us[1]}` } });
    const free = (await w.hire.catalog()).filter((t) => t.tier === 'start').slice(0, 4); for (const t of free) expect(((await w.hire.hire(w.us[0], t.n, true)) as any).ok).toBe(true);
    d = await w.war.me(w.us[0]); r = teamRows(d); expect(r.map((x) => [x.k, x.n, x.ids!.length])).toEqual([['ready', 5, 5], ['wait', 2, 2]]); const all = r.flatMap((x) => x.ids!); expect(new Set(all).size).toBe(7);
    for (const t of free) expect(teamMember(d, t.uid)).toMatchObject({ name: t.name, ai: true, level: t.level, cr: { aiLogo: t.logo } }); /* rastgele değil, katalogdaki gerçek logo */
    const plan = r[0].ids!; expect(((await w.war.findWars(w.us[0])) as any).ok).toBe(true); d = await w.war.me(w.us[0]); r = teamRows(d); expect(r[0].k).toBe('queue'); expect(r[0].ids).toEqual(plan); /* gösterilen kadro kurulan kadrodur */ expect(r[1]).toMatchObject({ k: 'wait', n: 2 });
  });
  it('10v10 ve b tarafı; eski sunucu yanıtında kimlik uydurulmaz', () => {
    const A = Array.from({ length: 10 }, (_, i) => i + 1), B = A.map((x) => x + 50); expect(teamRows({ actives: [{ side: 'b', size: 10, rosterA: A, rosterB: B }] })[0]).toMatchObject({ n: 10, size: 10, ids: B }); expect(teamRows({ counts: { teams: 1, waiting: 2 } }).every((x) => !x.ids)).toBe(true);
    expect(teamMember({ members: [], ratings: {} }, 9, { names: { 9: 'Ayrılan SK' }, pw: { 9: 71.2 }, crs: {} })).toEqual({ id: 9, name: 'Ayrılan SK', cr: null, power: 71.2, level: null, ai: false });
  });
});
