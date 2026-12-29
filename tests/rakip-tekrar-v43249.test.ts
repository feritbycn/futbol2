import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000; const H = 3600_000;
const P = 86; /* güçlü klan: yakın güçte yalnız 2 yapay zekâ klanı vardır */
async function world(real: number, sims: number) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); war.sims = { list: async () => Array.from({ length: sims }, (_, i) => ({ sid: `SIM-C-${String(i + 1).padStart(3, '0')}`, name: `Yapay ${i + 1}`, tag: `Y${i + 1}`, logo: 'arma_01', level: i < 2 ? 12 : i < 12 ? 10 : 2, members: 20 })) };
  const base = war.rating.bind(war); war.rating = async (u: number) => (u > 0 ? P : base(u)); const clans: { id: number; l: number }[] = [];
  for (let k = 0; k < real; k++) { const us: number[] = []; for (let i = 0; i < 5; i++) us.push(((await st.createUser({ username: `c${k}u${i}`, passHash: 'x', guest: false })) as any).id); const c: any = await svc.createClan(us[0], `c${k}u0`, { name: `Gerçek ${k}`, tag: `G${k}K`, joinMode: 'open' }); for (let i = 1; i < 5; i++) await svc.join(us[i], `c${k}u${i}`, c.id); clans.push({ id: c.id, l: us[0] }); }
  const find = async (k: number) => expect(((await war.findWars(clans[k].l)) as any).ok).toBe(true); const opp = async (k: number) => { const w = (await war.log.active(clans[k].id)).find((x) => x.status !== 'done'); return w ? (w.a === clans[k].id ? w.b : w.a) : null; };
  const end = async () => { clock.t += H + 1; await war.advance(); clock.t += 1000; await war.advance(); }; return { st, clock, svc, war, clans, find, opp, end };
}
describe('V4.3.249 güçlü klanda hep aynı iki rakip gelmez', () => {
  it('yakın güçte yalnız 2 aday varken bile son 4 rakip tekrar etmez, en az 8 farklı klan gelir; güç oranı sınırı aşılmaz', async () => {
    const w = await world(1, 16); const max = (await w.svc.cfg()).war.maxRatio; const l: number[] = [];
    for (let i = 0; i < 14; i++) { await w.find(0); for (let k = 0; k < 60 && (await w.opp(0)) == null; k++) { w.clock.t += 20_000; await w.war.autoTick({ enabled: true, minMin: 1, maxMin: 10, size: 5, perDay: 50, selectReal: false } as any); await w.war.matchmake(); }
      const x = (await w.war.log.active(w.clans[0].id)).find((q) => q.status !== 'done')!; expect(Math.max(x.strengthA, x.strengthB) / Math.min(x.strengthA, x.strengthB)).toBeLessThanOrEqual(max); l.push((await w.opp(0))!); await w.end(); }
    expect(new Set(l).size).toBeGreaterThanOrEqual(8); for (let i = 1; i < l.length; i++) expect(l.slice(Math.max(0, i - 4), i)).not.toContain(l[i]);
  }, 200_000);
  it('iki gerçek klan yine önce birbirleriyle eşleşir', async () => { const w = await world(2, 16); await w.find(0); await w.find(1); await w.war.matchmake(); expect(await w.opp(0)).toBe(w.clans[1].id); });
});
