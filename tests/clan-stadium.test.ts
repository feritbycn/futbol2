import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';
import { ClanStadiums, clanPrice, clanSysCost, FINAL_REQ } from '../server/src/clanStadium';

const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3600_000;
async function world(sizes: number[]) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t); const cs = new ClanStadiums(svc, st, () => clock.t);
  const clans: { id: number; users: number[] }[] = [];
  for (const [k, n] of sizes.entries()) { const users: number[] = []; for (let i = 0; i < n; i++) users.push(((await st.createUser({ username: `s${k}u${i}`, passHash: 'x', guest: false })) as any).id);
    const c: any = await svc.createClan(users[0], `s${k}u0`, { name: `Stad${k}`, tag: `S${k}T`, joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(users[i], `s${k}u${i}`, c.id); clans.push({ id: c.id, users }); }
  return { st, svc, war, cs, clock, clans };
}
const fund = async (w: Awaited<ReturnType<typeof world>>, i: number, amt: number) => { const c = (await w.svc.getPublic(w.clans[i].id))!; await w.svc.creditPublic(c, amt, `fund${i}:${amt}:${Math.random()}`, 'test', 'test', 'donation'); await w.svc.savePublic(c); };
const bal = async (w: Awaited<ReturnType<typeof world>>, i: number) => (await w.svc.getPublic(w.clans[i].id))!.balance;

describe('22/64 klan stadyumu', () => {
  it('başlangıç 1.000 kapasite, her klanın stadyumu ayrı mülkiyet; üye yetkisiz', async () => {
    const w = await world([3, 3]); const v: any = await w.cs.view(w.clans[0].users[0]); expect(v).toMatchObject({ model: 'neighborhood', capacity: 1000, level: 0, maint: 100, canManage: true }); expect(v.catalog.length).toBe(10); expect(v.systems.length).toBe(22);
    await fund(w, 0, 1_000_000); expect(await w.cs.act(w.clans[0].users[1], 'level')).toEqual({ error: 'forbidden' }); expect(await w.cs.act(w.clans[0].users[0], 'level')).toMatchObject({ ok: true, applied: true }); expect((await w.cs.view(w.clans[1].users[0]) as any).level).toBe(0); expect((await w.cs.view(w.clans[0].users[0]) as any).level).toBe(1);
  });
  it('geliştirme klan kasasından tam bedelle düşer, deftere yazılır, zincir doğrulanır; yetersiz/rezerv tabanında belge ve bakiye değişmez', async () => {
    const w = await world([3]); const u = w.clans[0].users[0]; await fund(w, 0, 500_000); const v0: any = await w.cs.view(u); const b0 = await bal(w, 0);
    expect(await w.cs.act(u, 'system', 'seat')).toMatchObject({ ok: true, applied: true }); const cost = clanSysCost('neighborhood', S.sysById('seat')!, 0); expect(await bal(w, 0)).toBe(b0 - cost); expect(await w.svc.verifyLedger(w.clans[0].id)).toMatchObject({ ok: true, balanceOk: true });
    expect(await w.cs.act(u, 'system', 'vip')).toEqual({ error: 'job_exists' }); w.clock.t += 49 * 3600_000; const v1: any = await w.cs.view(u); expect(v1.systems.find((x: any) => x.id === 'seat').level).toBe(1); expect(v1.job).toBeNull(); expect(v0.invested).toBe(0); expect(v1.invested).toBe(cost);
    const w2 = await world([2]); await fund(w2, 0, 5_000); const b = await bal(w2, 0); expect(await w2.cs.act(w2.clans[0].users[0], 'level')).toMatchObject({ error: expect.stringMatching(/insufficient|reserve_floor/) }); expect(await bal(w2, 0)).toBe(b); expect((await w2.cs.view(w2.clans[0].users[0]) as any).level).toBe(0);
  });
  it('model satın alma oylamaya gider: onaylanınca takas+fiyat uygulanır; reddedilirse bakiye/model değişmez; tek açık teklif', async () => {
    const w = await world([4]); const [a, b, c, d] = w.clans[0].users; await fund(w, 0, 3_000_000); const r: any = await w.cs.act(a, 'buy', 'district'); expect(r.proposal).toBeTruthy(); expect(await w.cs.act(a, 'buy', 'city')).toEqual({ error: 'proposal_open' });
    expect((await w.cs.view(a) as any).model).toBe('neighborhood'); const bef = await bal(w, 0); await w.svc.vote(b, r.proposal, true); await w.svc.vote(c, r.proposal, true); const v: any = await w.cs.view(a); expect(v.model).toBe('district'); expect(await bal(w, 0)).toBe(bef - clanPrice(S.modelById('district')!)); expect(v.log[0]).toMatchObject({ op: 'buy', to: 'district' });
    const r2: any = await w.cs.act(a, 'buy', 'city'); await w.svc.vote(b, r2.proposal, false); await w.svc.vote(c, r2.proposal, false); await w.svc.vote(d, r2.proposal, false); expect((await w.cs.view(a) as any).model).toBe('district'); expect(await w.svc.verifyLedger(w.clans[0].id)).toMatchObject({ ok: true });
  });
  it('20 bireysel maçlı klan karşılaşması TEK etkinlik geliri; aynı anahtar ikinci kez gelir üretmez; kombine koltuk tekil satışla çakışmaz', async () => {
    const w = await world([20, 20]); let calls = 0; const orig = w.svc.stadiumEvent!; w.svc.stadiumEvent = async (id, key, ctx) => { calls++; return orig(id, key, ctx); };
    expect(await w.war.queueWar(w.clans[0].users[0], 20)).toMatchObject({ ok: true }); expect(await w.war.queueWar(w.clans[1].users[0], 20)).toMatchObject({ ok: true }); const made = await w.war.matchmake(); w.clock.t += 3_600_000 + 1; await w.war.advance(); w.clock.t += 300_000 + 1; await w.war.advance();
    const war = (await w.war.getWar(made[0]))!; expect(war.status).toBe('done'); expect(war.matches.length).toBe(20); expect(calls).toBe(1); const led = async (i: number) => ((await w.st.kvGet(`clanledger:${w.clans[i].id}`))?.entries ?? []).filter((e: any) => e.source === 'ticket');
    expect((await led(0)).length + (await led(1)).length).toBe(1); const home = (await led(0)).length ? 0 : 1; expect(await orig(w.clans[home].id, `war:${made[0]}`, { importance: 1 })).toBe(0); // tekrar yok
    const vv: any = await w.cs.view(w.clans[home].users[0]); expect(vv.events).toBe(1); expect(vv.maint).toBeLessThan(100);
    const x = await world([2]); await x.cs.act(x.clans[0].users[0], 'combined', 300); const t: any = (await x.cs.view(x.clans[0].users[0])).tickets; expect(t).toEqual({ capacity: 1000, combined: 300, single: 700 }); expect(await x.cs.act(x.clans[0].users[0], 'combined', 301)).toEqual({ error: 'invalid_amount' });
  });
  it('final ev sahibi: şartlar (kapasite≥45k, prestij≥75, memnuniyet≥70, bakım≥90, güvenlik, yayın) yoksa seçilmez; finalistler hariç, tarafsız ve belirlenimci; tek gelir', async () => {
    const w = await world([2, 2, 2]); const fin = [w.clans[0].id, w.clans[1].id]; expect(await (w.svc as any).stadiumPickHost('T1', fin)).toBeNull();
    const id = w.clans[2].id; const c = (await w.svc.getPublic(id))!; c.prestige = 80; c.motivation = 75; await w.svc.savePublic(c); await w.st.kvPut(`cstad:${id}`, { v: 1, model: 'europe', level: 40, sys: { security: 3, broadcast: 1, camera: 1 }, invested: 0, maint: 95, combined: 0, traded: false, evKeys: [], revenue: 0, events: 0, log: [] });
    const v: any = await w.cs.view(w.clans[2].users[0]); expect(v.capacity).toBeGreaterThanOrEqual(FINAL_REQ.capacity); expect(v.final.ok).toBe(true);
    expect(await (w.svc as any).stadiumPickHost('T1', fin)).toBe(id); expect(await (w.svc as any).stadiumPickHost('T1', [id, fin[0]])).toBeNull(); // adayın kendisi finalistse hariç
    const rev = await w.svc.stadiumEvent!(id, 'final:T1', { importance: 3, neutral: true }); expect(rev).toBeGreaterThan(0); expect(await w.svc.stadiumEvent!(id, 'final:T1', { importance: 3, neutral: true })).toBe(0);
    const lowMaint: any = await w.st.kvGet(`cstad:${id}`); lowMaint.maint = 80; await w.st.kvPut(`cstad:${id}`, lowMaint); expect(await (w.svc as any).stadiumPickHost('T2', fin)).toBeNull();
  });
  it('resmi sportif avantaj satılmaz: stadyum satın alma savaş gücünü/kadro puanını değiştirmez', async () => {
    const w = await world([5, 5]); await fund(w, 0, 20_000_000); const a = w.clans[0].users[0]; const before = await Promise.all(w.clans[0].users.map((u) => w.war.rating(u))); expect(before.every((x) => x > 0)).toBe(true); expect(await w.cs.act(a, 'level')).toMatchObject({ ok: true }); const after = await Promise.all(w.clans[0].users.map((u) => w.war.rating(u))); expect(after).toEqual(before);
  });
});
