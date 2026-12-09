import { describe, it, expect } from 'vitest';
import { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { createApp } from '../server/src/app';

const MIN = 60_000, DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3_600_000;
async function mk(n: number) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push(((await st.createUser({ username: `tk${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(ids[0], 'tk0', { name: 'Gorev', tag: 'GRV', joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(ids[i], `tk${i}`, c.id); clock.t += DAY; return { st, svc, clock, ids, cid: c.id as number };
}
const bal = async (st: MemoryStore, id: number) => (await st.kvGet(`clan:${id}`)).balance as number;
describe('16/64 klan görevleri', () => {
  it('ortak antrenman gerçek tamamlanmadır: başlamadan bitmez, süre dolmadan bitmez (409 + kalan süre), süre dolunca sayılır; 15/20 → +300 bir kez', async () => {
    const { st, svc, clock, ids, cid } = await mk(20); for (const u of ids) await svc.checkin(u); const b0 = await bal(st, cid);
    expect(await svc.practiceFinish(ids[0])).toEqual({ error: 'not_started' }); const s: any = await svc.practiceStart(ids[0]); expect(s.remainingMs).toBe(3 * MIN); const early: any = await svc.practiceFinish(ids[0]); expect(early.error).toBe('not_finished'); expect(early.remainingMs).toBeGreaterThan(0);
    expect((await svc.tasksView(ids[0]) as any).practice.progress).toBe(0); clock.t += 3 * MIN + 1; expect(await svc.practiceFinish(ids[0])).toMatchObject({ progress: 1 });
    for (let i = 1; i < 15; i++) { await svc.practiceStart(ids[i]); } clock.t += 3 * MIN + 1; let last: any; for (let i = 1; i < 15; i++) last = await svc.practiceFinish(ids[i]); expect(last).toMatchObject({ progress: 15, need: 15, paid: true });
    const practicePay = (await bal(st, cid)) - b0; expect(practicePay).toBeGreaterThanOrEqual(300); const paidAfter = await bal(st, cid); await svc.practiceStart(ids[16]); clock.t += 3 * MIN + 1; await svc.practiceFinish(ids[16]); expect(await bal(st, cid)).toBe(paidAfter); // ikinci ödeme yok
    expect(await svc.practiceStart(ids[0])).toEqual({ error: 'already_done' });
  });
  it('tekrarlanan olay çoğaltmaz: aynı maç kimliği iki kez galibiyet sayılmaz; aynı oturum tekrar bitirilemez; uygun olmayan üye sayılmaz', async () => {
    const { svc, ids, cid, st, clock } = await mk(19); for (const u of ids) await svc.checkin(u); expect(await svc.recordWin(ids[0], 'mx1')).toMatchObject({ counted: true }); expect(await svc.recordWin(ids[0], 'mx1')).toMatchObject({ counted: false });
    const late: any = await st.createUser({ username: 'late1', passHash: 'x', guest: false }); await svc.join(late.id, 'late1', cid); expect(await svc.practiceStart(late.id)).toEqual({ error: 'not_eligible' });
    await svc.practiceStart(ids[1]); clock.t += 3 * MIN + 1; await svc.practiceFinish(ids[1]); expect(await svc.practiceFinish(ids[1])).toEqual({ error: 'not_started' });
  });
  it('görev geçmişi yalnız gerçek görev ödüllerini gösterir; günlük 1.500 / haftalık 8.000 tavanı ve gün reseti İstanbul 00:00', async () => {
    const { svc, ids, clock, st, cid } = await mk(20); for (const u of ids) await svc.checkin(u); const h1: any = await svc.taskHistory(ids[0]); expect(h1.rows.map((r: any) => r.amount)).toEqual([200]); expect(h1.dailyCap).toBe(1500); expect(h1.weeklyCap).toBe(8000); expect(h1.paidToday).toBe(200);
    const day = ((await st.kvGet(`clan:${cid}`)).day.key as number); clock.t = (day + 1) * DAY - S.TZ_OFFSET_MS - 1000; const tk1: any = await svc.tasksView(ids[0]); expect(tk1.day).toBe(S.istDayStr(clock.t)); clock.t += 2000; const tk2: any = await svc.tasksView(ids[0]); expect(tk2.day).not.toBe(tk1.day); expect(tk2.resetAt % DAY).toBe((DAY - S.TZ_OFFSET_MS % DAY) % DAY);
  });
  it('HTTP: istemci sahte ilerleme/ödül gönderemez; eski düz /practice ucu yok; oturumsuz 401', async () => {
    const st = new MemoryStore(); const app = createApp(st, { jwtSecret: 's', adminToken: 'a', now: () => T0 }); await new Promise<void>((r) => app.server.listen(0, r)); const b = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const reg = await (await fetch(b + '/api/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'Gorev1', password: 'secret1' }) })).json(); const h = { authorization: `Bearer ${reg.token}`, 'content-type': 'application/json' };
    await app.clans.createClan(reg.user.id, 'Gorev1', { name: 'Http Klan', tag: 'HTK', joinMode: 'open' });
    expect((await fetch(b + '/api/clan/practice', { method: 'POST', headers: h, body: JSON.stringify({ progress: 99 }) })).status).toBe(404); expect((await fetch(b + '/api/clan/practice/start', { method: 'POST' })).status).toBe(401);
    const fin = await fetch(b + '/api/clan/practice/finish', { method: 'POST', headers: h, body: JSON.stringify({ progress: 99, paid: true }) }); expect(fin.status).toBe(409); // başlamadan: not_started
    const hist = await (await fetch(b + '/api/clan/tasks/history', { headers: h })).json(); expect(hist.rows).toEqual([]); app.stop(); app.server.close();
  });
});
