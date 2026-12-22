import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { AiHire, isHireUid } from '../server/src/aiHire';
import { AutoWar } from '../server/src/autoWar';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 12 * 3600_000; const MIN = 60_000;
const op = () => 'op' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
async function world(n: number, opt: { buy?: string } = {}) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const hire = new AiHire(st, svc, () => clock.t); war.hire = hire; svc.seats = (id) => hire.seats(id); hire.busy = (c) => war.busyOf(c); war.sims = { list: async () => [{ sid: 'SIM-C-001', name: 'Yapay', tag: 'YPY', logo: 'arma_01', level: 2, members: 20 }, { sid: 'SIM-C-002', name: 'Yapay2', tag: 'YP2', logo: 'arma_01', level: 2, members: 20 }] };
  const us: number[] = []; for (let i = 0; i < n; i++) us.push(((await st.createUser({ username: `uy${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(us[0], 'uy0', { name: 'Uygun Klan', tag: 'UYG', joinMode: 'open' }); { const d = await st.kvGet(`clan:${c.id}`); d.balance = 10_000_000; d.centerLevel = 20; await st.kvPut(`clan:${c.id}`, d); }
  for (let i = 1; i < n; i++) await svc.join(us[i], `uy${i}`, c.id);
  const aw = new AutoWar(st, svc as any, () => clock.t); war.paidHook = { active: () => aw.activeClans(), consume: (x, w) => aw.consume(x, w), rights: (x) => aw.rights(x), status: (x, k, e) => aw.setWhy(x, k, e) };
  await st.kvPut(`prof:${us[0]}`, { uid: us[0], at: clock.t, diamonds: 1000 }); const buy = () => aw.buy(us[0], { packId: opt.buy || 'p50', opId: op() });
  const q = async () => ((await st.kvGet(`warclan:${c.id}`)) as any)?.queues?.map((x: any) => x.roster as number[]) ?? [];
  const hireAi = async (k: number) => { await st.kvPut('aihire:cfg', { ...(await hire.cfg()), maxRatioPct: 100, maxCount: 20, tierMax: { start: 10, mid: 10, strong: 10 } }); const out: number[] = []; for (const t of await hire.catalog()) { if (out.length >= k) break; const r: any = await hire.hire(us[0], t.n, true); if (r.ok) out.push(r.hire.uid); } expect(out.length).toBe(k); return out; };
  const minReal = async (v: number) => { const cur = ((await st.kvGet('aihire:cfg')) as any) || {}; await st.kvPut('aihire:cfg', { ...(await hire.cfg()), ...cur, minReal: v }); };
  return { st, clock, svc, war, hire, aw, us, cid: c.id as number, buy, q, hireAi, minReal };
}
const uniq = (t: number[][]) => new Set(t.flat()).size === t.flat().length;

describe('V4.3.201 uygun üye bekleme hatası', () => {
  it('5/8/10/13/23 üye: ekip ve bekleyen sayısı; ekran sayısı = Savaş Ara = Otomatik Savaş', async () => {
    for (const [n, teams, wait] of [[5, 1, 0], [8, 1, 3], [10, 2, 0], [13, 2, 3], [23, 4, 3]] as const) {
      const a = await world(n); const me: any = await a.war.me(a.us[0]); expect(me.find, `n=${n}`).toMatchObject({ eligible: n, teams, waiting: wait });
      await a.buy(); await a.war.paidTick(); const t = await a.q(); expect(t.length, `oto n=${n}`).toBe(teams); expect(uniq(t)).toBe(true);
      const b = await world(n); const r: any = await b.war.findWars(b.us[0]); expect(r.teams.length).toBe(teams); expect(r.waiting).toBe(wait);
    }
  }, 120_000);
  it('2 atanmış üye: ikisi + 3 diğer (5 atama beklenmez)', async () => {
    const w = await world(8); await w.war.setPriority(w.us[0], w.us[6], true); await w.war.setPriority(w.us[0], w.us[7], true); await w.buy(); await w.war.paidTick(); const [t] = await w.q(); expect(t.length).toBe(5); expect(t).toContain(w.us[6]); expect(t).toContain(w.us[7]);
  });
  it('yapay zekâ ağırlıklı klan: gerçek üyeler ekiplere dağıtılır; kurulabilen ekip aramaya girer', async () => {
    const w = await world(3); await w.hireAi(7); await w.minReal(1); await w.buy(); await w.war.paidTick(); const t = await w.q(); expect(t.length).toBe(2); expect(uniq(t)).toBe(true); for (const r of t) { expect(r.filter((u) => !isHireUid(u)).length).toBeGreaterThanOrEqual(1); expect(await w.hire.rosterCheck(w.cid, r)).toBe('ok'); }
    const x = await world(3); await x.hireAi(7); await x.minReal(2); await x.buy(); await x.war.paidTick(); const t2 = await x.q(); expect(t2.length).toBe(1); expect(t2[0].filter((u) => !isHireUid(u)).length).toBeGreaterThanOrEqual(2);
    expect(((await x.war.me(x.us[0])) as any).find.teams).toBe(0); // kalan üyelerle ikinci ekip yok
  });
  it('gerçek neden: yapay zekâ kuralı, üyeler savaşta, gerçekten üye az', async () => {
    const a = await world(1); await a.hireAi(6); await a.minReal(2); await a.buy(); await a.war.paidTick(); expect((await a.aw.whyOf(a.cid))!.code).toBe('need_real'); expect((await a.aw.logOf(a.cid)).some((l: any) => String(l.detail).includes('gerçek üye'))).toBe(true);
    const b = await world(4); await b.buy(); await b.war.paidTick(); expect((await b.aw.whyOf(b.cid))!.code).toBe('waiting_members');
    const c = await world(8, { buy: 'p1' }); await c.war.findWars(c.us[0]); for (let i = 0; i < 40 && !(await c.war.log.active(c.cid)).length; i++) { c.clock.t += MIN; await c.war.matchmake(); } expect((await c.war.log.active(c.cid)).length).toBe(1);
    await c.buy(); await c.war.paidTick(); expect((await c.aw.whyOf(c.cid))!.code).toBe('members_busy'); expect((await c.q()).length).toBe(0);
  }, 60_000);
  it('savaş süresi dolana kadar o kadro meşgul (mevcut kural), süre dolunca yeniden aranır; maç kendiliğinden başlamaz', async () => {
    const w = await world(5); await w.buy(); await w.war.paidTick(); let id = ''; for (let i = 0; i < 40 && !id; i++) { w.clock.t += MIN; await w.war.matchmake(); const a = await w.war.log.active(w.cid); if (a.length) id = a[0].id; }
    const war = (await w.war.getWar(id))!; expect(war.matches.length).toBe(0); expect((await w.war.busyOf(w.cid)).length).toBe(5); expect((await w.aw.state(w.cid))!.left).toBe(49);
    war.status = 'done'; war.doneAt = w.clock.t; war.endAt = w.clock.t + 3600_000; await w.war.log.put(war); await w.war.paidTick(); expect((await w.q()).length).toBe(0); expect((await w.aw.whyOf(w.cid))!.code).toBe('members_busy');
    w.clock.t += 3600_001; await w.war.paidTick(); expect((await w.q()).length).toBe(1);
    await w.war.paidTick(); expect((await w.q()).length).toBe(1); expect((await w.aw.state(w.cid))!.left).toBe(49);
  }, 60_000);
  it('V4.3.204: gerçek üyeler savaştayken boşta kalan 6 yapay zekâ üyesi beklemez, hemen ikinci ekip aranır', async () => {
    const w = await world(2); const ai = await w.hireAi(9); for (const u of w.us) await w.war.setPriority(w.us[0], u, true);
    const r: any = await w.war.queueWar(w.us[0], 5, [...w.us, ...ai.slice(0, 3)]); expect(r.ok, JSON.stringify(r)).toBe(true); const me: any = await w.war.me(w.us[0]); expect(me.find).toMatchObject({ eligible: 6, teams: 1, waiting: 1 });
    await w.buy(); await w.war.paidTick(); const t = await w.q(); expect(t.length).toBe(2); expect(uniq(t)).toBe(true); expect(t[1].every((u) => isHireUid(u))).toBe(true);
    for (let i = 0; i < 60 && (await w.q()).length; i++) { w.clock.t += MIN; await w.war.matchmake(); } expect((await w.q()).length).toBe(0); expect((await w.war.log.active(w.cid)).length).toBe(2);
  }, 60_000);
});
