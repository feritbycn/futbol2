import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { WarService } from '../server/src/war';

const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3_600_000;
async function mk(n: number) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const war = new WarService(svc, st, () => clock.t);
  const mu = async (nm: string) => ((await st.createUser({ username: nm, passHash: 'x', guest: false })) as any).id as number; const us: number[] = []; for (let i = 0; i < n; i++) us.push(await mu(`cc${i}`));
  const c: any = await svc.createClan(us[0], 'cc0', { name: 'Merkez', tag: 'MRK', joinMode: 'open' }); for (let i = 1; i < n; i++) expect(await svc.join(us[i], `cc${i}`, c.id)).toMatchObject({ status: 'joined' });
  const fund = async (amt: number) => { await (svc as any).post(await st.kvGet(`clan:${c.id}`), { dir: 'in', source: 'admin', amount: amt, actor: null, ref: 'seed', key: `seed:${amt}:${Math.random()}` }); };
  return { st, svc, war, clock, us, cid: c.id as number, fund, mu };
}
const bal = async (st: MemoryStore, id: number) => (await st.kvGet(`clan:${id}`)).balance as number;
describe('15/64 klan merkezi ve kapasite', () => {
  it('kapasite artınca yeni üye alınır: 20 dolu → merkez 5. seviye (25) → 21. üye girer; maliyet kasadan, seviye başına 25.000 × seviye', async () => {
    const { st, svc, us, cid, fund, mu } = await mk(20); const extra = await mu('extra1'); expect(await svc.join(extra, 'extra1', cid)).toEqual({ error: 'clan_full' });
    await fund(260_000); const before = await bal(st, cid); let paid = 0; for (let lv = 1; lv < 5; lv++) { const r: any = await svc.upgradeCenter(us[0]); expect(r.ok).toBe(true); expect(r.level).toBe(lv + 1); paid += r.paid; expect(r.paid).toBe(25_000 * lv); }
    expect(paid).toBe(250_000); expect(await bal(st, cid)).toBe(before - 250_000); const info = await svc.centerInfo((await svc.getPublic(cid))!); expect(info).toMatchObject({ level: 5, cap: 25, nextCap: 30, nextCapAt: 10, cost: 125_000 });
    expect(await svc.join(extra, 'extra1', cid)).toMatchObject({ status: 'joined' }); expect(S.memberCap(1)).toBe(20); expect([5, 10, 15, 20].map((l) => S.memberCap(l))).toEqual([25, 30, 40, 50]);
  });
  it('yetersiz bakiye ve yetkisiz işlemler engellenir; en yüksek seviyede durur; kayıt ve bakiye değişmez', async () => {
    const { st, svc, us, cid, fund } = await mk(3); expect(await svc.upgradeCenter(us[0])).toEqual({ error: 'insufficient_funds' }); expect((await svc.getPublic(cid))!.centerLevel).toBe(1); await fund(30_000);
    expect(await svc.upgradeCenter(us[1])).toEqual({ error: 'forbidden' }); expect(await bal(st, cid)).toBe(30_000); expect((await svc.getPublic(cid))!.centerLevel).toBe(1);
    await svc.setRole(us[0], us[1], 'finance'); expect(await svc.upgradeCenter(us[1])).toMatchObject({ ok: true, level: 2 }); expect(await bal(st, cid)).toBe(5_000);
    const c = (await svc.getPublic(cid))!; c.centerLevel = 20; await (svc as any).putClan(c); await fund(10_000_000); expect(await svc.upgradeCenter(us[0])).toEqual({ error: 'max_level' });
  });
  it('klan XP merkez seviyesinden ayrı ve yalnız resmi sportif olaydan gelir; aynı olay iki kez sayılmaz; savaş sonucu XP verir', async () => {
    const { svc, cid, st } = await mk(2); expect((await svc.getPublic(cid))!.xp).toBe(0); expect(await svc.addClanXp(cid, 40, 'k1')).toBe(true); expect(await svc.addClanXp(cid, 40, 'k1')).toBe(false); expect((await svc.getPublic(cid))!.xp).toBe(40); expect((await svc.getPublic(cid))!.centerLevel).toBe(1); expect(await svc.addClanXp(cid, -5, 'k2')).toBe(false);
    const x = await mk(5); const mu2: number[] = []; for (let i = 0; i < 5; i++) mu2.push(await x.mu(`op${i}`)); const c2: any = await x.svc.createClan(mu2[0], 'op0', { name: 'Rakip', tag: 'RKP', joinMode: 'open' }); for (let i = 1; i < 5; i++) await x.svc.join(mu2[i], `op${i}`, c2.id);
    expect(await x.war.queueWar(x.us[0], 5)).toMatchObject({ ok: true }); expect(await x.war.queueWar(mu2[0], 5)).toMatchObject({ ok: true }); const [id] = await x.war.matchmake(); x.clock.t += 3_600_000 + 1; await x.war.advance(); x.clock.t += 300_000 + 1; await x.war.advance(); expect((await x.war.getWar(id))!.status).toBe('done');
    const xa = (await x.svc.getPublic(x.cid))!.xp, xb = (await x.svc.getPublic(c2.id))!.xp; expect([xa, xb].sort((p, q) => p - q)).toEqual(xa + xb === 48 ? [8, 40] : [15, 15]); expect((await x.svc.getPublic(x.cid))!.centerLevel).toBe(1); await x.war.advance(); expect((await x.svc.getPublic(x.cid))!.xp).toBe(xa);
  });
  it('menajer seviyesi sunucuda sınırlı kabul edilir: ilk gün yüksek seviye bildirimi 600 XP ile sınırlı, ertesi gün 5. seviyeye ulaşılır; geriye düşmez', async () => {
    const { svc, clock, us } = await mk(1); const r1 = await svc.syncLevel(us[0], 200, 0); expect(r1.gained).toBe(600); expect(r1.level).toBe(4); expect(await svc.levelOf(us[0])).toBe(4);
    const same = await svc.syncLevel(us[0], 200, 0); expect(same.gained).toBe(0); expect(same.level).toBe(4); clock.t += DAY; const r2 = await svc.syncLevel(us[0], 200, 0); expect(r2.gained).toBe(600); expect(r2.level).toBeGreaterThanOrEqual(5);
    const low = await svc.syncLevel(us[0], 1, 0); expect(low.level).toBe(r2.level); expect(low.gained).toBe(0);
    const honest = await mk(1); const rr = await honest.svc.syncLevel(honest.us[0], 2, 40); expect(rr.gained).toBe(S.totalXpToReach(2) + 40); // dürüst küçük ilerleme tam kabul
  });
});
