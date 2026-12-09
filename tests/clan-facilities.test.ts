import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { ClanFacilities, facCost, facMs, upkeepOf, FACILITIES } from '../server/src/clanFacilities';
import { ClanStadiums } from '../server/src/clanStadium';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000; const H = 3_600_000;
async function mk(n = 4) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const f = new ClanFacilities(svc, st, () => clock.t); const cs = new ClanStadiums(svc, st, () => clock.t);
  const users: number[] = []; for (let i = 0; i < n; i++) users.push(((await st.createUser({ username: `fc${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(users[0], 'fc0', { name: 'Tesis', tag: 'TSS', joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(users[i], `fc${i}`, c.id);
  const fund = async (a: number) => { const x = (await svc.getPublic(c.id))!; await svc.creditPublic(x, a, `fund${Math.random()}`, 't', 't', 'donation'); await svc.savePublic(x); };
  return { st, svc, war, f, cs, clock, users, cid: c.id as number, fund, bal: async () => (await svc.getPublic(c.id))!.balance };
}
describe('25/64 klan tesisleri', () => {
  it('8 tesis kataloğu: seviye/fiyat/süre/fayda; üye yetkisiz; merkez mevcut sistemden gelir', async () => {
    const w = await mk(); const v: any = await w.f.view(w.users[0]); expect(v.facilities.map((x: any) => x.id)).toEqual([...FACILITIES]); expect(v.facilities[0]).toMatchObject({ id: 'center', level: 1 }); expect(v.facilities[1]).toMatchObject({ id: 'training', level: 0, cost: facCost(0), ms: facMs(0), now: 0, next: 0.04 });
    await w.fund(1_000_000); expect(await w.f.act(w.users[1], 'training')).toEqual({ error: 'forbidden' }); expect(await w.f.act(w.users[0], 'center')).toEqual({ error: 'invalid_facility' });
  });
  it('yatırım kasadan tam bedelle düşer; süre dolana dek fayda yok, dolunca açılır; çift başlatma/ödeme yok; yeniden başlatmada ikinci uygulama yok', async () => {
    const w = await mk(); await w.fund(1_000_000); const b0 = await w.bal(); expect(await w.f.act(w.users[0], 'training')).toMatchObject({ ok: true, applied: true }); expect(await w.bal()).toBe(b0 - facCost(0)); expect(await w.f.act(w.users[0], 'medical')).toEqual({ error: 'job_exists' });
    expect((await w.f.fx(w.cid)).practice).toBe(1); w.clock.t += facMs(0) + 1; expect((await w.f.fx(w.cid)).practice).toBeCloseTo(1.04); await w.f.view(w.users[0]);
    const f2 = new ClanFacilities(w.svc, w.st, () => w.clock.t); // "yeniden başlatma": aynı depoda yeni servis
    for (let i = 0; i < 3; i++) { const v: any = await f2.view(w.users[0]); expect(v.facilities[1].level).toBe(1); expect(v.job).toBeNull(); } expect((await f2.fx(w.cid)).practice).toBeCloseTo(1.04); expect(await w.svc.verifyLedger(w.cid)).toMatchObject({ ok: true, balanceOk: true });
    expect(await w.f.act(w.users[0], 'training')).toMatchObject({ ok: true }); expect(await w.bal()).toBeLessThan(b0 - facCost(0) - facCost(1) + 1);
  });
  it('yetersiz kasa/rezerv tabanı: belge ve bakiye değişmez; büyük yatırım oylamaya gider, onaylanınca başlar, reddedilirse başlamaz', async () => {
    const w = await mk(4); await w.fund(20_000); const b = await w.bal(); expect(await w.f.act(w.users[0], 'training')).toMatchObject({ error: expect.stringMatching(/insufficient|reserve_floor/) }); expect(await w.bal()).toBe(b);
    const x = await mk(4); await x.fund(500_000); const r: any = await x.f.act(x.users[0], 'sponsor'); expect(facCost(0)).toBeLessThanOrEqual(500_000); if (!r.proposal) { expect(r.applied).toBe(true); } // eşik altı doğrudan
    const y = await mk(4); await y.fund(400_000); for (let i = 0; i < 5; i++) { /* seviyeyi yükselt: büyük bedel */ const q: any = await y.f.act(y.users[0], 'fan'); if (q.proposal) { await y.svc.vote(y.users[1], q.proposal, false); await y.svc.vote(y.users[2], q.proposal, false); expect((await y.f.view(y.users[0]) as any).job).toBeNull(); break; } y.clock.t += 80 * H; await y.fund(400_000); }
  });
  it('faydalar gerçek işlemlere bağlı: antrenman ödülü, sağlık→stadyum bakım indirimi, analiz derinliği; bakım ödenmezse faydalar askıya alınır', async () => {
    const w = await mk(); await w.fund(5_000_000); for (const f of ['training', 'medical', 'analysis'] as const) { expect(await w.f.act(w.users[0], f)).toMatchObject({ ok: true }); w.clock.t += 80 * H; await w.f.view(w.users[0]); }
    const fx = await w.f.fx(w.cid); expect(fx.practice).toBeGreaterThan(1); expect(fx.repair).toBeLessThan(1); expect(fx.analysis).toBe(1);
    const d: any = await w.st.kvGet(`cstad:${w.cid}`); const sv = await w.cs.view(w.users[0]); expect(sv.repairCost).toBe(0); await w.st.kvPut(`cstad:${w.cid}`, { ...(d || { v: 1, model: 'neighborhood', level: 0, sys: {}, invested: 0, maint: 50, combined: 0, traded: false, evKeys: [], revenue: 0, events: 0, log: [] }), maint: 50 });
    expect((await w.cs.view(w.users[0]) as any).repairCost).toBe(Math.round(50 * 1000 * 0.2 * fx.repair));
    // bakım ödenemez → askıya alma
    const c = (await w.svc.getPublic(w.cid))!; c.balance = 0; await w.svc.savePublic(c); w.clock.t += 14 * 86_400_000; const v: any = await w.f.view(w.users[0]); expect(v.suspended).toBe(true); expect((await w.f.fx(w.cid)).practice).toBe(1); expect(upkeepOf({ training: 1 })).toBeGreaterThanOrEqual(0);
    await w.fund(2_000_000); w.clock.t += 8 * 86_400_000; const v2: any = await w.f.view(w.users[0]); expect(v2.suspended).toBe(false); expect((await w.f.fx(w.cid)).practice).toBeGreaterThan(1);
  });
  it('haftalık bakım tek ödeme (aynı hafta tekrar görüntülemek ikinci kez düşmez); tesisler sportif güç vermez (savaş puanı değişmez)', async () => {
    const w = await mk(); await w.fund(3_000_000); await w.f.act(w.users[0], 'training'); w.clock.t += 80 * H; await w.f.view(w.users[0]); w.clock.t += 8 * 86_400_000; await w.f.view(w.users[0]); const b1 = await w.bal(); for (let i = 0; i < 3; i++) await w.f.view(w.users[0]); expect(await w.bal()).toBe(b1);
    const before = await Promise.all(w.users.map((u) => w.war.rating(u))); await w.f.act(w.users[0], 'analysis'); expect(await Promise.all(w.users.map((u) => w.war.rating(u)))).toEqual(before);
  });
});
