import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000;
async function world(managed = false) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); war.sims = { list: async () => [{ sid: 'SIM-C-001', name: 'Yapay', tag: 'YPY', logo: 'arma_01', level: 2, members: 20 }, { sid: 'SIM-C-002', name: 'Yapay2', tag: 'YP2', logo: 'arma_01', level: 2, members: 20 }] };
  const us: number[] = []; for (let i = 0; i < 13; i++) us.push(((await st.createUser({ username: `ad${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], 'ad0', { name: 'Adil Klan', tag: 'ADL', joinMode: 'open' }); { const d = await st.kvGet(`clan:${c.id}`); d.centerLevel = 20; await st.kvPut(`clan:${c.id}`, d); }
  for (let i = 1; i < 13; i++) await svc.join(us[i], `ad${i}`, c.id);
  if (managed) await st.kvPut(`simclan:real:${c.id}`, { sid: 'SIM-C-001', logo: 'arma_01', at: clock.t });
  const queued = async () => ((await st.kvGet(`warclan:${c.id}`)) as any)?.queues?.map((x: any) => x.roster as number[]) ?? [];
  /** Bir tur: ara, eşleştir, savaşlar bitsin. */
  const round = async () => { const r: any = await war.findWars(us[0]); expect(r.ok).toBe(true); const t: number[][] = await queued(); for (let i = 0; i < 60 && (await queued()).length; i++) { clock.t += 60_000; await war.matchmake(); } expect((await queued()).length).toBe(0); clock.t += 3 * 3600_000; await war.advance(); await war.advance(); return t.flat(); };
  return { st, clock, war, svc, us, cid: c.id as number, round };
}
describe('V4.3.203 adil savaş sırası', () => {
  it('13 üye: 2 ekip, 3 bekler; bekleyenler sonraki savaşta oynar ve yük dengeli dağılır', async () => {
    const w = await world(); const games = new Map<number, number>(w.us.map((u) => [u, 0])); let waited: number[] = [];
    for (let i = 0; i < 6; i++) { const p = await w.round(); expect(p.length).toBe(10); expect(new Set(p).size).toBe(10); for (const u of waited) expect(p).toContain(u); waited = w.us.filter((u) => !p.includes(u)); expect(waited.length).toBe(3); for (const u of p) games.set(u, games.get(u)! + 1); }
    const n = [...games.values()]; expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1);
  }, 120_000);
  it('yapay zekâ klanından oluşan klanda da yalnız listedeki 13 üye savaşa girer (en fazla 2 ekip)', async () => {
    const w = await world(true); const me: any = await w.war.me(w.us[0]); expect(me.find).toMatchObject({ eligible: 13, teams: 2, waiting: 3 }); const p = await w.round(); expect(p.every((u) => w.us.includes(u))).toBe(true); expect(p.length).toBe(10);
  }, 60_000);
  it('önceki sürümde görünmeyen üyelerle başlamış savaş yarıda kalmaz, isimler korunur', async () => {
    const w = await world(true); await w.war.findWars(w.us[0]); let id = ''; for (let i = 0; i < 60 && !id; i++) { w.clock.t += 60_000; await w.war.matchmake(); const a = await w.war.log.active(w.cid); if (a.length) id = a[0].id; }
    const x = (await w.war.getWar(id))!; const old = [-101, -102, -103, -104, -105]; if (x.a === w.cid) x.rosterA = old; else x.rosterB = old; delete (x as any).pairs; x.status = 'scheduled'; await w.war.log.put(x);
    w.clock.t += 3 * 3600_000; await w.war.advance(); await w.war.advance(); const f = (await w.war.getWar(id))!; expect(f.status).toBe('done'); expect(f.matches.length).toBe(5);
  }, 60_000);
});
