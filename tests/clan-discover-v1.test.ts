import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';

async function world() {
  const st = new MemoryStore(); let t = Date.UTC(2026, 0, 5); const svc = new ClanService(st, () => t); const mk = async (n: string) => ((await st.createUser({ username: n, passHash: 'x', guest: false })) as any).id as number;
  const a = await mk('lider1'), b = await mk('lider2'), c = await mk('lider3'), z = await mk('aday');
  const c1: any = await svc.createClan(a, 'lider1', { name: 'İmparatorlar', tag: 'IMP', joinMode: 'approval' }); const c2: any = await svc.createClan(b, 'lider2', { name: 'Kara Kartallar', tag: 'KRT', joinMode: 'open' }); const c3: any = await svc.createClan(c, 'lider3', { name: 'Şahinler', tag: 'SHN', joinMode: 'approval' });
  return { st, svc, c1, c2, c3, z, a, b, c, tick: (ms: number) => { t += ms; } };
}
describe('klan keşfet / başvurularım', () => {
  it('Türkçe karakter uyumlu arama, filtre, sıralama, sayfalama; sıra filtreden bağımsız', async () => {
    const w = await world(); const all = await w.svc.discover(w.z, {}); expect(all.total).toBe(3); expect(all.items.map((x) => x.rank).sort()).toEqual([1, 2, 3]);
    expect((await w.svc.discover(w.z, { q: 'imparator' })).items.map((x) => x.tag)).toEqual(['IMP']); expect((await w.svc.discover(w.z, { q: 'sahin' })).items.map((x) => x.tag)).toEqual(['SHN']); expect((await w.svc.discover(w.z, { q: 'krt' })).items.length).toBe(1);
    expect((await w.svc.discover(w.z, { filter: 'open' })).items.map((x) => x.tag)).toEqual(['KRT']); const r = (await w.svc.discover(w.z, { filter: 'open' })).items[0]; expect(r.rank).toBe((await w.svc.discover(w.z, {})).items.find((x) => x.tag === 'KRT')!.rank);
    const pg = await w.svc.discover(w.z, { limit: 2, page: 2 }); expect(pg.items.length).toBe(1); expect(pg.pages).toBe(2); expect((await w.svc.discover(w.z, { sort: 'name' })).items[0].name).toBe('İmparatorlar');
    expect((await w.svc.discover(w.z, { q: 'yok yok' })).total).toBe(0);
  });
  it('başvuru geçmişi: bekleyen → geri çekildi / reddedildi / onaylandı; çift klan yok', async () => {
    const w = await world(); expect(await w.svc.join(w.z, 'aday', w.c1.id)).toEqual({ status: 'applied' }); let l = await w.svc.myApplications(w.z); expect(l[0]).toMatchObject({ clanId: w.c1.id, status: 'pending', tag: 'IMP' });
    expect((await w.svc.discover(w.z, {})).items.find((x) => x.id === w.c1.id)!.applied).toBe(true);
    expect(await w.svc.withdraw(w.z, w.c1.id)).toEqual({ ok: true }); expect((await w.svc.myApplications(w.z))[0].status).toBe('withdrawn'); expect(await w.svc.withdraw(w.z, w.c1.id)).toEqual({ error: 'no_application' });
    await w.svc.join(w.z, 'aday', w.c3.id); expect(await w.svc.approve(w.c, w.z, false)).toEqual({ ok: true }); expect((await w.svc.myApplications(w.z)).find((x) => x.clanId === w.c3.id)!.status).toBe('rejected');
    await w.svc.join(w.z, 'aday', w.c1.id); expect(await w.svc.approve(w.a, w.z, true)).toEqual({ ok: true }); expect((await w.svc.myApplications(w.z)).find((x) => x.clanId === w.c1.id)!.status).toBe('approved');
    expect(await w.svc.join(w.z, 'aday', w.c2.id)).toEqual({ error: 'already_in_clan' }); expect((await w.svc.discover(w.z, {})).items.find((x) => x.id === w.c1.id)!.mine).toBe(true);
  });
  it('galibiyet sıralaması ve alan', async () => {
    const w = await world(); await w.svc.recordWin(w.b, 'w1'); await w.svc.recordWin(w.b, 'w2'); const r = await w.svc.discover(w.z, { sort: 'wins' }); expect(r.items[0].tag).toBe('KRT'); expect(r.items[0].wins).toBe(2);
  });
});
