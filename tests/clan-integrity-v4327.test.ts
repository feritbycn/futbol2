import { describe, it, expect } from 'vitest';
import { weekKey } from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { ClanContrib } from '../server/src/clanContrib';
import { GlobalRank } from '../server/src/globalRank';

const T0 = Date.UTC(2026, 0, 7, 12);
async function world() {
  const st = new MemoryStore(); const clock = { t: T0 }; const clans = new ClanService(st, () => clock.t); const contrib = new ClanContrib(st, clans, () => clock.t); contrib.attach();
  const seats: Record<number, number> = {}; clans.seats = async (id) => seats[id] || 0;
  const g = new GlobalRank(st, clans, contrib, { seats: async (id) => seats[id] || 0 }, () => clock.t, 0);
  const mk = async (n: string) => ((await st.createUser({ username: n, passHash: 'x', guest: false })) as any).id as number;
  const wk = weekKey(T0);
  const rankOf = async (id: number) => (await g.clanWeek()).get(id);
  return { st, clock, clans, g, seats, mk, wk, rankOf };
}
async function topAi(w: Awaited<ReturnType<typeof world>>) { // 1. sıradaki dönüşmüş (AI kökenli) klan
  const a = await w.mk('ai-lead'); const c: any = await w.clans.createClan(a, 'ai-lead', { name: 'Demir Kartallar', tag: 'DKR', joinMode: 'open' });
  await w.st.kvPut(`simclan:real:${c.id}`, { sid: 'sim-7', logo: 'x', at: w.clock.t }); w.seats[c.id] = 6;
  await w.st.kvPut(`simwarw:${7}:${w.wk}`, { pts: 30, played: 5 }); await w.st.kvPut('simwar:7', { pts: 30, played: 5 });
  await w.st.kvPut(`warwk:${c.id}:${w.wk}`, { pts: 10, played: 2 }); await w.st.kvPut(`warall:${c.id}`, { pts: 10, played: 2 });
  return c;
}
describe('V4.3.27 klan bütünlüğü: yeni klan başka klanın verisini devralamaz', () => {
  it('1. sıradaki klan varken yeni klan: sıfır puan, sıralama dışı, bütün kimlikler benzersiz', async () => {
    const w = await world(); const top = await topAi(w); expect((await w.rankOf(top.id))?.rank).toBe(1);
    const u = await w.mk('yeni'); const n: any = await w.clans.createClan(u, 'yeni', { name: 'Yeni Klan A', tag: 'YNA', joinMode: 'open' });
    expect(n.id).not.toBe(top.id); expect(await w.clans.origin(n.id)).toBeNull(); expect(Object.keys(n.members)).toHaveLength(1); expect(n.centerLevel).toBe(1);
    expect(await w.rankOf(n.id)).toBeUndefined(); expect((await w.rankOf(top.id))?.rank).toBe(1);
    const d: any = await w.clans.discover(u, {} as any).catch(() => null); if (d?.list) { const r = d.list.find((x: any) => x.id === n.id); if (r) { expect(r.rank).toBe(0); expect(r.points).toBe(0); expect(r.rankStatus).toBe('Yeni Klan'); } }
  });
  it('sayaç geride kalsa / bayat eşleme olsa bile mevcut kimlik yeniden kullanılmaz ve eşleme devralınmaz', async () => {
    const w = await world(); const top = await topAi(w); await w.st.kvPut('clannext', 1); // bozuk sayaç
    await w.st.kvPut(`simclan:real:${top.id + 1}`, { sid: 'sim-7', logo: 'x', at: T0 - 5 * 86_400_000 }); // bayat eşleme
    const u = await w.mk('y'); const n: any = await w.clans.createClan(u, 'y', { name: 'Yeni Klan B', tag: 'YNB', joinMode: 'open' });
    expect(n.id).toBeGreaterThan(top.id + 1); expect((await w.clans.getPublic(top.id))?.name).toBe('Demir Kartallar');
    // bayat eşleme sonradan aynı kimliğe kurulsa bile geçersizdir
    const fake = (await w.clans.getPublic(n.id))!; await w.st.kvPut(`simclan:real:${n.id}`, { sid: 'sim-7', logo: 'x', at: fake.createdAt - 1000 });
    expect(await w.clans.origin(n.id)).toBeNull(); const rep = await w.clans.repairOrigins(); expect(rep.separated.some((s) => s.clanId === n.id)).toBe(true); expect(await w.st.kvGet(`simclan:real:${n.id}`)).toBeUndefined(); expect(await w.st.kvGet(`simclan:stale:${n.id}`)).toBeTruthy();
    expect((await w.clans.repairOrigins()).separated).toHaveLength(0); // idempotent
    expect(await w.clans.origin(top.id)).toBeTruthy(); // geçerli dönüşüm bozulmaz
  });
  it('eşzamanlı çoklu kurulum: kimlikler benzersiz, hiçbiri sıralamaya girmez', async () => {
    const w = await world(); const top = await topAi(w); const us = await Promise.all(Array.from({ length: 8 }, (_, i) => w.mk('p' + i)));
    const rs: any[] = await Promise.all(us.map((u, i) => w.clans.createClan(u, 'p' + i, { name: 'Es Zamanli ' + i, tag: 'E' + 'ABCDEFGH'[i] + 'X', joinMode: 'open' })));
    const ids = rs.filter((r) => !r.error).map((r) => r.id); expect(ids.length).toBeGreaterThan(0); expect(new Set(ids).size).toBe(ids.length); expect(ids).not.toContain(top.id);
    const wm = await w.g.clanWeek(); for (const id of ids) expect(wm.has(id)).toBe(false); expect(wm.get(top.id)?.rank).toBe(1);
  });
  it('klandan ayrılıp yeni klan kurmak puan taşımaz; YZ takımı kiralamak tek başına sıralamaya sokmaz', async () => {
    const w = await world(); await topAi(w); const u = await w.mk('z'); const a: any = await w.clans.createClan(u, 'z', { name: 'Eski Z', tag: 'ESZ', joinMode: 'open' });
    w.clock.t += 3 * 86_400_000; await w.clans.leave(u); const b: any = await w.clans.createClan(u, 'z', { name: 'Yeni Z', tag: 'YNZ', joinMode: 'open' });
    expect(b.id).not.toBe(a.id); expect(await w.rankOf(b.id)).toBeUndefined();
    w.seats[b.id] = 4; expect(await w.rankOf(b.id)).toBeUndefined(); // 5 üye var ama savaş yok
  });
  it('sıralama koşulu: ≥5 üye (YZ dâhil) VE ≥1 tamamlanmış savaş; puan yalnız kendi savaşlarından', async () => {
    const w = await world(); await topAi(w); const u = await w.mk('k'); const n: any = await w.clans.createClan(u, 'k', { name: 'Kosul', tag: 'KSL', joinMode: 'open' });
    await w.st.kvPut(`warwk:${n.id}:${w.wk}`, { pts: 3, played: 1 }); await w.st.kvPut(`warall:${n.id}`, { pts: 3, played: 1 });
    expect(await w.rankOf(n.id)).toBeUndefined(); // üye sayısı yetersiz
    w.seats[n.id] = 4; const r = await w.rankOf(n.id); expect(r).toBeTruthy(); expect(r!.rank).toBeGreaterThan(1); expect(await w.clans.origin(n.id)).toBeNull();
    // tekrar yükleme / yeniden giriş: kalıcı sonuç aynı
    expect((await w.rankOf(n.id))?.score).toBe(r!.score);
  });
  it('savaş tamamlanmadan puan alanı olsa da (played=0) sıralanmaz', async () => {
    const w = await world(); const u = await w.mk('q'); const n: any = await w.clans.createClan(u, 'q', { name: 'Savassiz', tag: 'SVS', joinMode: 'open' }); w.seats[n.id] = 6;
    await w.st.kvPut(`warwk:${n.id}:${w.wk}`, { pts: 9 }); expect(await w.rankOf(n.id)).toBeUndefined();
  });
});
