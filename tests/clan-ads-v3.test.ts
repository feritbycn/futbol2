import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { DiscService } from '../server/src/disc';

const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS + 3_600_000; const UNIT = 'ca-app-pub-test/1';
async function mk(n: number, adOn: boolean) {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const disc = new DiscService(st, () => clock.t, async () => false, (f) => svc.run(f)); await disc.setCfg({ adsEnabled: true });
  const ids: number[] = []; for (let i = 0; i < n; i++) ids.push(((await st.createUser({ username: `ad${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(ids[0], 'ad0', { name: 'Reklam', tag: 'RKL', joinMode: 'open' }); for (let i = 1; i < n; i++) await svc.join(ids[i], `ad${i}`, c.id); if (adOn) await svc.setCfg({ ad: { enabled: true } }, 't'); clock.t += DAY;
  let k = 0; const watch = async (uid: number) => { const s: any = await svc.adStart(uid); if (s.error) return s; return svc.adCommit(`tx${++k}`, String(uid), s.nonce, UNIT, UNIT); };
  return { st, svc, disc, clock, ids, cid: c.id as number, watch };
}
describe('17/64 günlük klan desteği', () => {
  it('kapalı modda klan kasasına ödül yok (yalnız devredilemez kişisel kozmetik); geçmiş boş; açıklama için enabled=false döner', async () => {
    const { svc, st, ids, cid, watch } = await mk(5, false); for (const u of ids) expect(await watch(u)).toMatchObject({ ok: true, credited: 0, mode: 'personal' }); expect((await st.kvGet(`clan:${cid}`)).balance).toBe(0);
    const h: any = await svc.adHistory(ids[0]); expect(h.enabled).toBe(false); expect(h.lifetime).toEqual({ views: 0, amount: 0, contributors: 0 }); expect((await svc.wallet(ids[0])).cosmetic).toBe(1);
  });
  it('açık mod: 15 üye × 150 = 2.250 TL; günlük/haftalık/aylık seri ve ömür boyu toplam defterle birebir aynı; benzersiz doğrulanmış katkıcı sayısı; hesap başına günde 1 hak', async () => {
    const { svc, st, ids, cid, watch, clock } = await mk(20, true); for (const u of ids.slice(0, 15)) expect(await watch(u)).toMatchObject({ ok: true, credited: 150, mode: 'clan' });
    expect(await watch(ids[0])).toMatchObject({ error: 'daily_limit' }); const h: any = await svc.adHistory(ids[0]); const led = (await st.kvGet(`clanledger:${cid}`)).entries.filter((e: any) => e.source === 'ad');
    expect(h.daily.at(-1)).toMatchObject({ amount: 2250, views: 15 }); expect(h.lifetime).toEqual({ views: 15, amount: 2250, contributors: 15 }); expect(led.reduce((x: number, e: any) => x + e.amount, 0)).toBe(2250);
    for (const s of [h.daily, h.weekly, h.monthly]) expect(s.reduce((x: number, r: any) => x + r.amount, 0)).toBe(2250); expect(h.recent.length).toBe(15); expect(JSON.stringify(h.recent)).not.toMatch(/ad\d/); // anonim
    clock.t += DAY; for (const u of ids.slice(0, 15)) await watch(u); const h2: any = await svc.adHistory(ids[0]); expect(h2.lifetime).toEqual({ views: 30, amount: 4500, contributors: 15 }); expect(h2.daily.length).toBe(2); expect((await svc.tasksView(ids[0]) as any).ad.monthContributed).toBe(4500);
  });
  it('aylık 100.000 tavanı: 20 üyede 30 gün 90.000; kalan limit tavanı aşmaz (yarış: eşzamanlı son izlemeler)', async () => {
    const { svc, ids, cid, st, clock, watch } = await mk(20, true); const c = await svc.getPublic(cid); c!.ad.committed = 99_700; await (svc as any).putClan(c!); await Promise.all(ids.slice(0, 6).map((u) => watch(u)));
    const after = (await svc.getPublic(cid))!.ad.committed; expect(after).toBeLessThanOrEqual(100_000); expect(after).toBeGreaterThan(99_700); void st; void clock;
  });
  it('genel günlük reklam kotası ortak: klan reklamı genel toplama sayılır ve tersi; limit dolunca iki yol da kapanır (aynı kilit altında)', async () => {
    const { svc, disc, ids, st, watch } = await mk(3, true); const u = ids[0]; await st.kvPut(`disc:${u}`, { day: S.istDay(T0 + DAY), total: 9, cats: {}, players: [], byTarget: {}, pen: {}, penDay: {}, pend: {}, done: [], log: [] });
    expect(await watch(u)).toMatchObject({ ok: true }); expect((await disc.me(u)).total).toBe(10); expect(await disc.start(u, { cat: 'fitness', pid: 'x' })).toMatchObject({ error: 'total_limit' });
    const v = ids[1]; await st.kvPut(`disc:${v}`, { day: S.istDay(T0 + DAY), total: 10, cats: {}, players: [], byTarget: {}, pen: {}, penDay: {}, pend: {}, done: [], log: [] }); expect(await svc.adStart(v)).toMatchObject({ error: 'total_limit' });
  });
});
