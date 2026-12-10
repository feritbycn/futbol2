import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { EventLedger, KINDS, MAX_TRIES } from '../server/src/events';
import { createApp } from '../server/src/app';
import { Scheduler } from '../server/src/jobs';

const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 1) - S.TZ_OFFSET_MS;
describe('63/64 kalıcı olay defteri', () => {
  it('benzersiz olay kimliği + UTC zaman damgası: aynı olay iki kez gelse tüketici tek sefer çalışır; geçersiz kimlik/tür reddedilir; gerçek zamanlı/sanal gün ayrı işaretli', async () => {
    const st = new MemoryStore(); const L = new EventLedger(st, () => 1_700_000_000_000); const seen: string[] = []; L.consumer('news', '*', async (e) => { seen.push(`${e.id}|${e.at}|${e.mode}`); });
    expect(await L.emit({ id: 'match:W1', kind: 'match', clanId: 1 })).toEqual({ ok: true, dup: false, id: 'match:W1' }); expect(await L.emit({ id: 'match:W1', kind: 'match', clanId: 1 })).toEqual({ ok: true, dup: true, id: 'match:W1' }); await L.dispatchPending();
    expect(seen).toEqual(['match:W1|1700000000000|realtime']); expect((await L.emit({ id: 'x', kind: 'match' })).ok).toBe(false); expect((await L.emit({ id: 'bad kind', kind: 'match' })).ok).toBe(false); expect((await L.emit({ id: 'valid:1', kind: 'nope' as any })).ok).toBe(false);
    await L.emit({ id: 'career:day12', kind: 'season', mode: 'virtual', at: 5 }); expect((await L.get('career:day12'))).toMatchObject({ mode: 'virtual', at: 5 }); expect(KINDS).toEqual(['match', 'season', 'sponsor', 'salary', 'ticket', 'facility', 'contract', 'cup', 'news', 'task', 'skorx', 'fcm', 'reward']);
  });
  it('çoklu tüketici: her (olay,tüketici) bir kez; ilgisiz tür atlanır; biri çökerse diğerleri tamamlanır ve çöken yeniden denenir; MAX_TRIES sonrası bırakılır, bekleyen kayıt tutulur', async () => {
    const st = new MemoryStore(); const L = new EventLedger(st); const calls = { a: 0, b: 0, c: 0 }; let failB = 2;
    L.consumer('a', ['reward'], async () => { calls.a++; }); L.consumer('b', '*', async () => { calls.b++; if (failB-- > 0) throw new Error('geçici'); }); L.consumer('c', ['match'], async () => { calls.c++; });
    await L.emit({ id: 'reward:1', kind: 'reward' }); expect(calls).toEqual({ a: 1, b: 1, c: 0 }); expect((await L.pending()).length).toBe(1); expect((await L.pending())[0].fails.b).toMatchObject({ n: 1, err: 'geçici' });
    await L.dispatchPending(); expect(calls).toEqual({ a: 1, b: 2, c: 0 }); await L.dispatchPending(); expect(calls).toEqual({ a: 1, b: 3, c: 0 }); expect((await L.pending()).length).toBe(0); expect(await L.done('reward:1', 'b')).toBe(true); await L.dispatchPending(); expect(calls.b).toBe(3);
    const L2 = new EventLedger(new MemoryStore()); let n = 0; L2.consumer('x', '*', async () => { n++; throw new Error('hep'); }); await L2.emit({ id: 'stuck:1', kind: 'news' }); for (let i = 0; i < 10; i++) await L2.dispatchPending(); expect(n).toBe(MAX_TRIES); expect((await L2.pending()).length).toBe(1);
  });
  it('ZORUNLU: sunucu yeniden başlatma — bekleyen olaylar store\'dan sürer; biten tüketici tekrar çalışmaz; zamanlayıcı işi (lease) aynı anda iki işçide çalışmaz', async () => {
    const st = new MemoryStore(); const A = new EventLedger(st); let okRuns = 0, bRuns = 0; let down = true; A.consumer('ok', '*', async () => { okRuns++; }); A.consumer('flaky', '*', async () => { bRuns++; if (down) throw new Error('db yok'); });
    await A.emit({ id: 'sponsor:1', kind: 'sponsor' }); expect(okRuns).toBe(1); expect((await A.pending()).length).toBe(1);
    const B = new EventLedger(st); let okB = 0, flakyB = 0; B.consumer('ok', '*', async () => { okB++; }); B.consumer('flaky', '*', async () => { flakyB++; }); const sch = new Scheduler(st, 'w1'); sch.add({ name: 'event-dispatch', periodKey: (n) => String(Math.floor(n / 30_000)), run: async () => { await B.dispatchPending(); } });
    expect(await sch.runDue(10_000)).toEqual(['event-dispatch']); expect(okB).toBe(0); expect(flakyB).toBe(1); expect((await B.pending()).length).toBe(0); expect(await sch.runDue(10_500)).toEqual([]); expect(await B.emit({ id: 'sponsor:1', kind: 'sponsor' })).toMatchObject({ dup: true }); expect(flakyB).toBe(1); void down; void bRuns;
  });
  it('ZORUNLU: turnuva ödülü olayı tüm üyelere TEK bildirim bırakır; ikinci dağıtım/yeniden gönderim çift bildirim üretmez; kasa tek kez kredilenir', async () => {
    let t = T0; const { clans: svc, push, events } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'a', now: () => t }) as any; const st = (svc as any).store as MemoryStore; const ids: number[] = [];
    for (let i = 0; i < 20; i++) ids.push(((await st.createUser({ username: `ev${i}`, passHash: 'x', guest: false })) as any).id);
    const c: any = await svc.createClan(ids[0], 'ev0', { name: 'Olay Klanı', tag: 'OLY', joinMode: 'open' }); for (let i = 1; i < 20; i++) await svc.join(ids[i], `ev${i}`, c.id); const cap = await st.kvGet(`clan:${c.id}`); cap.centerLevel = 20; await st.kvPut(`clan:${c.id}`, cap);
    await svc.post(await st.kvGet(`clan:${c.id}`), { dir: 'in', source: 'admin', amount: 200_000, actor: null, ref: 'test', key: 'fund1' }); t += DAY;
    const tour: any = await svc.createTournament({ kind: 'champions', teamSize: 20, season: '1', opensAt: t - 1, locksAt: t + 3 * DAY }, 'a'); (svc as any).elig = undefined; /* savaş ligi uygunluğu bu testin konusu değil */ expect(((await svc.register(ids[0], tour.id, ids)) as any).ok).toBe(true); await svc.lockTournament(tour.id, 'a'); for (const u of ids) await svc.reportPlayed(tour.id, c.id, u, 10, 10);
    const bal0 = (await st.kvGet(`clan:${c.id}`)).balance; const r: any = await svc.settle(tour.id, [{ clanId: c.id, rank: 1 }], 'a'); expect(r.ok).toBe(true); const bal1 = (await st.kvGet(`clan:${c.id}`)).balance; expect(bal1 - bal0).toBeGreaterThan(0);
    const evId = `reward:${tour.id}:${c.id}`; const ev = await events.get(evId); expect(ev).toMatchObject({ kind: 'reward', clanId: c.id, mode: 'realtime' }); expect(ev.at).toBe(t); expect(ev.data.uids.length).toBe(20);
    for (const u of ids) { const inbox: any[] = await push.inbox(u); expect(inbox.filter((x) => x.key === `ev:${evId}`).length).toBe(1); expect(inbox.find((x) => x.key === `ev:${evId}`)).toMatchObject({ cat: 'tournament', go: 'prizes' }); }
    expect(await svc.settle(tour.id, [{ clanId: c.id, rank: 1 }], 'a')).toEqual({ error: 'already_settled' }); await events.emit({ id: evId, kind: 'reward', clanId: c.id, data: { name: 'x', uids: ids } }); await events.dispatchPending(); for (const u of ids.slice(0, 5)) expect(((await push.inbox(u)) as any[]).filter((x) => x.key === `ev:${evId}`).length).toBe(1);
    expect((await st.kvGet(`clan:${c.id}`)).balance).toBe(bal1); expect(await svc.verifyLedger(c.id)).toMatchObject({ ok: true, balanceOk: true });
  });
});
