import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanFacilities } from '../server/src/clanFacilities';
import { ClanStadiums } from '../server/src/clanStadium';
import { ClanStaff, marketOf, CLAN_ROLES, salaryOf } from '../server/src/clanStaff';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000; const WEEK = 7 * 86_400_000;
async function mk() {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const f = new ClanFacilities(svc, st, () => clock.t); const cs = new ClanStadiums(svc, st, () => clock.t); const sf = new ClanStaff(svc, st, () => clock.t);
  const u: number[] = []; for (let i = 0; i < 3; i++) u.push(((await st.createUser({ username: `cs${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(u[0], 'cs0', { name: 'Personel', tag: 'PRS', joinMode: 'open' }); for (let i = 1; i < 3; i++) await svc.join(u[i], `cs${i}`, c.id);
  const fund = async (a: number) => { const x = (await svc.getPublic(c.id))!; await svc.creditPublic(x, a, `f${Math.random()}`, 't', 't', 'donation'); await svc.savePublic(x); };
  return { st, svc, f, cs, sf, clock, u, cid: c.id as number, fund, bal: async () => (await svc.getPublic(c.id))!.balance };
}
describe('26/64 klan personeli', () => {
  it('8 rol, belirlenimli pazar; üye yetkisiz; işe alım kasadan tek ödeme, aynı aday ikinci kez alınmaz', async () => {
    const w = await mk(); await w.fund(1_000_000); const v: any = await w.sf.view(w.u[0]); expect(v.roles.map((r: any) => r.role)).toEqual([...CLAN_ROLES]); expect(v.roles[0].market.length).toBe(3); expect(marketOf(w.cid, 1, 'fan')).toEqual(marketOf(w.cid, 1, 'fan'));
    const cand = v.roles[0].market[0]; expect(await w.sf.hire(w.u[1], 'stadium', cand.id)).toEqual({ error: 'forbidden' }); const b0 = await w.bal(); expect(await w.sf.hire(w.u[0], 'stadium', cand.id)).toEqual({ ok: true }); expect(await w.bal()).toBe(b0 - cand.fee); expect(await w.sf.hire(w.u[0], 'stadium', v.roles[0].market[1].id)).toEqual({ error: 'role_filled' }); expect(await w.bal()).toBe(b0 - cand.fee);
    expect(await w.sf.hire(w.u[0], 'xx', 'a')).toEqual({ error: 'invalid_role' }); expect(await w.svc.verifyLedger(w.cid)).toMatchObject({ ok: true, balanceOk: true });
  });
  it('maaş günü tek ödeme: hafta başına bir kez, tekrar görüntüleme düşürmez; yetersiz kasada etkiler askıya alınır, ödenince geri gelir', async () => {
    const w = await mk(); await w.fund(5_000_000); const v: any = await w.sf.view(w.u[0]); const c1 = v.roles[0].market[0], c2 = v.roles[2].market[0]; await w.sf.hire(w.u[0], 'stadium', c1.id); await w.sf.hire(w.u[0], 'fan', c2.id); const pay = c1.salary + c2.salary;
    w.clock.t += WEEK; const b = await w.bal(); await w.sf.view(w.u[0]); expect(await w.bal()).toBe(b - pay); for (let i = 0; i < 3; i++) await w.sf.view(w.u[0]); expect(await w.bal()).toBe(b - pay);
    expect(await (w.svc as any).staffStars(w.cid)).toEqual({ stadium: c1.stars, fan: c2.stars });
    const c = (await w.svc.getPublic(w.cid))!; c.balance = 0; await w.svc.savePublic(c); w.clock.t += WEEK; const v2: any = await w.sf.view(w.u[0]); expect(v2.suspended).toBe(true); expect(await (w.svc as any).staffStars(w.cid)).toEqual({});
    await w.fund(5_000_000); w.clock.t += WEEK; const v3: any = await w.sf.view(w.u[0]); expect(v3.suspended).toBe(false); expect(Object.keys(await (w.svc as any).staffStars(w.cid)).length).toBe(2);
  });
  it('etki ölçülebilir: stadyum müdürü bakım gideri çarpanını, taraftar/sponsor personeli talep ve sponsor çarpanını artırır; ayrılışta tazminat düşer ve etki biter', async () => {
    const w = await mk(); await w.fund(5_000_000); const base = await w.f.fx(w.cid); expect(base.repair).toBe(1); const v: any = await w.sf.view(w.u[0]);
    for (const [role, i] of [['stadium', 0], ['fan', 2], ['sponsor', 4]] as const) await w.sf.hire(w.u[0], role, v.roles[i].market[0].id);
    const fx = await w.f.fx(w.cid); expect(fx.repair).toBeLessThan(1); expect(fx.demand).toBeGreaterThan(1); expect(fx.sponsor).toBeGreaterThan(1);
    const m = (await w.sf.view(w.u[0])).roles[0].member; const b = await w.bal(); expect(await w.sf.release(w.u[0], 'stadium')).toEqual({ ok: true, paid: m.salary * 4 }); expect(await w.bal()).toBe(b - m.salary * 4); expect((await w.f.fx(w.cid)).repair).toBe(1);
  });
  it('sözleşme biter (8 hafta): personel ayrılır, etki sona erer; maaş formülü deneyimle artar', async () => {
    const w = await mk(); await w.fund(20_000_000); const v: any = await w.sf.view(w.u[0]); await w.sf.hire(w.u[0], 'fan', v.roles[2].market[0].id); for (let i = 0; i < 9; i++) { w.clock.t += WEEK; await w.sf.view(w.u[0]); }
    expect((await w.sf.view(w.u[0])).roles[2].member).toBeNull(); expect(await (w.svc as any).staffStars(w.cid)).toEqual({}); expect(salaryOf(3, 10)).toBeGreaterThan(salaryOf(3, 0));
  });
});
