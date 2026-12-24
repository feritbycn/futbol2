import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
describe('V4.3.222 sohbetten klan detayı', () => {
  it('yapay zekâ klanı (negatif kimlik) açılır; olmayan klan JSON hata döner; klan sohbetindeki yapay zekâ üyesi kendi klan etiketini taşır', async () => {
    const store: any = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b && JSON.stringify(b) }); return { status: r.status, d: await r.json().catch(() => null) as any }; };
    const u = (await j('POST', '/api/register', { username: 'Bakan', password: 'secret12' })).d; const h = { authorization: `Bearer ${u.token}` }; await store.kvPut(`level:${u.user.id}`, 30);
    const g = await j('GET', '/api/chat/feed?channel=global', undefined, h); void g; const rk = (await store.kvList('')).filter((x: any) => /airiv|airv|rival/i.test(x.key)); expect(rk.length).toBeGreaterThan(0); const grp: any = rk.map((x: any) => x.value).find((v: any) => v?.rivals?.[0]?.sid?.startsWith('SIM-C')); expect(grp).toBeTruthy();
    const rv = grp.rivals[0]; const r = await j('GET', `/api/clans/${-rv.n - 1_000_000}`, undefined, h); expect(r.status, JSON.stringify(r.d)).toBe(200); expect(r.d).toMatchObject({ id: -rv.n - 1_000_000, name: rv.name, tag: rv.tag, sim: true, sid: rv.sid, joinMode: 'approval', viewer: { mine: false, inClan: false, status: null } }); expect(Array.isArray(r.d.members)).toBe(true); expect(r.d.stat).toBeTruthy();
    expect(await j('GET', '/api/clans/-9999999', undefined, h)).toEqual({ status: 404, d: { error: 'not_found' } }); expect((await j('GET', `/api/clans/${-rv.n - 1_000_000}`)).status).toBe(401);
    const c = await j('POST', '/api/clan', { name: 'Benim Klan', tag: 'BKZ', crest: '01', joinMode: 'open' }, h); expect(c.status, JSON.stringify(c.d)).toBe(200); const cid = c.d.id ?? c.d.clan?.id ?? (await j('GET', '/api/clan', undefined, h)).d?.clan?.id;
    await store.kvUpdate(`clanchat:${cid}`, (l: any[]) => [...(l || []), { id: 9999, ts: Date.now(), uid: -77, name: 'Rossa', body: 'Selam', sim: true, tag: 'YZ' }]);
    const f = await j('GET', '/api/chat/feed?channel=clan', undefined, h); expect(f.d.msgs.find((m: any) => m.uid === -77).clan).toEqual({ tag: 'BKZ', id: cid }); expect((await j('GET', `/api/clans/${cid}`, undefined, h)).d.name).toBe('Benim Klan'); server.close();
  });
});
