import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanFacilities } from '../server/src/clanFacilities';
import { ClanSponsors, offersOf, CSLOTS } from '../server/src/clanSponsors';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000; const WEEK = 7 * 86_400_000;
async function mk() {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const f = new ClanFacilities(svc, st, () => clock.t); const sp = new ClanSponsors(svc, st, () => clock.t);
  const u: number[] = []; for (let i = 0; i < 3; i++) u.push(((await st.createUser({ username: `sp${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(u[0], 'sp0', { name: 'Sponsor', tag: 'SPN', joinMode: 'open' }); for (let i = 1; i < 3; i++) await svc.join(u[i], `sp${i}`, c.id);
  return { st, svc, f, sp, clock, u, cid: c.id as number, bal: async () => (await svc.getPublic(c.id))!.balance };
}
describe('27/64 klan sponsorları', () => {
  it('6 slot, belirlenimli teklif; üye imzalayamaz; yönetici imzalar, aynı slot iki kez olmaz', async () => {
    const w = await mk(); const v: any = await w.sp.view(w.u[0]); expect(v.offers.map((o: any) => o.slot).sort()).toEqual([...CSLOTS].sort().filter((s) => v.offers.some((o: any) => o.slot === s)));
    expect(offersOf((await w.svc.getPublic(w.cid))!, 10)).toEqual(offersOf((await w.svc.getPublic(w.cid))!, 10));
    const o = v.offers.find((x: any) => x.eligible); expect(await w.sp.sign(w.u[1], o.id)).toEqual({ error: 'forbidden' }); expect(await w.sp.sign(w.u[0], o.id)).toEqual({ ok: true }); expect(await w.sp.sign(w.u[0], o.id)).toMatchObject({ error: expect.any(String) });
  });
  it('haftalık sabit ödeme hafta başına TEK kez; tekrar görüntüleme çift ödemez; defter zinciri sağlam', async () => {
    const w = await mk(); const v: any = await w.sp.view(w.u[0]); const o = v.offers.find((x: any) => x.eligible); await w.sp.sign(w.u[0], o.id);
    const b0 = await w.bal(); w.clock.t += WEEK; for (let i = 0; i < 4; i++) await w.sp.view(w.u[0]); expect(await w.bal()).toBe(b0 + o.weekly);
    w.clock.t += 2 * WEEK; for (let i = 0; i < 3; i++) await w.sp.view(w.u[0]); expect(await w.bal()).toBe(b0 + 3 * o.weekly); expect(await w.svc.verifyLedger(w.cid)).toMatchObject({ ok: true, balanceOk: true });
  });
  it('sözleşme sonunda şart sağlanırsa prim TEK kez; sağlanmazsa prim yok', async () => {
    for (const meet of [true, false]) {
      const w = await mk(); const v: any = await w.sp.view(w.u[0]); const o = v.offers.find((x: any) => x.eligible && x.slot !== 'champion' && x.cond); await w.sp.sign(w.u[0], o.id);
      const c = (await w.svc.getPublic(w.cid))!; if (meet) { if (o.cond.kind === 'wins') c.stats.wins += o.cond.target; else if (o.cond.kind === 'fans') c.fans = o.cond.target; else for (let i = 0; i < 5; i++) c.members[900 + i] = { ...c.members[w.u[1]] } as any; await w.svc.savePublic(c); }
      const b0 = await w.bal(); w.clock.t += (o.weeks + 1) * WEEK; for (let i = 0; i < 3; i++) await w.sp.view(w.u[0]);
      expect(await w.bal()).toBe(b0 + o.weekly * o.weeks + (meet ? o.bonus : 0)); expect(await w.svc.verifyLedger(w.cid)).toMatchObject({ ok: true });
    }
  });
  it('tesis ve sponsor personeli teklif değerini artırır; sponsor resmi savaş reytingini değiştirmez (alan yok)', async () => {
    const w = await mk(); const c = (await w.svc.getPublic(w.cid))!; const a = offersOf(c, 4, 1)[0].weekly, b = offersOf(c, 4, 1.2)[0].weekly; expect(b).toBeGreaterThan(a);
    const v: any = await w.sp.view(w.u[0]); expect(v.note).toMatch(/spor gücü/); expect(Object.keys(v)).not.toContain('rating');
  });
});
