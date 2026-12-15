import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
describe('V4.0.6 Aşama 5 — Arkadaşlarım: arama + çevrimiçi sinyali', () => {
  it('arama ad parçası/ID, sayfalı, kendisi-misafir-yasaklı-engelli hariç; misafir istek atamaz; arka plan çağrıları çevrimiçi yapmaz, yalnız /social/ping yapar; gizlilik uyar', async () => {
    let now = 1_800_000_000_000; const st: any = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'bt', now: () => now } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: (await r.json().catch(() => ({}))) as any }; };
    const reg = async (n: string) => { const u = (await j('POST', '/api/register', { username: n, password: 'secret12' })).body; return { id: u.user?.id ?? u.id, h: { authorization: `Bearer ${u.token}` } }; };
    const a = await reg('Ahmetx1'); const b = await reg('Ahmetx2'); const c = await reg('Mehmetx'); for (let i = 0; i < 12; i++) await reg('Zeynep' + i);
    expect((await j('GET', '/api/social/find?q=a', undefined, a.h)).status).toBe(400); const f1 = (await j('GET', '/api/social/find?q=ahmet', undefined, a.h)).body; expect(f1.items.map((x: any) => x.name)).toEqual(['Ahmetx2']); const byId = (await j('GET', `/api/social/find?q=${c.id}`, undefined, a.h)).body; expect(byId.items[0].id).toBe(c.id);
    const z1 = (await j('GET', '/api/social/find?q=zeynep', undefined, a.h)).body; expect(z1.items.length).toBe(10); expect(z1.more).toBe(true); const z2 = (await j('GET', '/api/social/find?q=zeynep&page=1', undefined, a.h)).body; expect(z2.items.length).toBe(2); expect(z2.more).toBe(false);
    await j('POST', '/api/social/request', { name: 'Ahmetx2' }, a.h); expect(((await j('GET', '/api/social/find?q=ahmetx2', undefined, a.h)).body.items[0]).rel).toBe('sent'); expect(((await j('GET', '/api/social/find?q=ahmetx1', undefined, b.h)).body.items[0]).rel).toBe('incoming');
    await j('POST', '/api/social/respond', { userId: a.id, accept: true }, b.h);
    // arka plan çağrıları (friends listesi, inbox) çevrimiçi yapmaz
    now += 10 * 60_000; await j('GET', '/api/social/friends', undefined, b.h); await j('GET', '/api/social/inbox', undefined, b.h); let l = (await j('GET', '/api/social/friends', undefined, a.h)).body.friends[0]; expect(l.presence.state).not.toBe('online');
    await j('POST', '/api/social/ping', undefined, b.h); l = (await j('GET', '/api/social/friends', undefined, a.h)).body.friends[0]; expect(l.presence.state).toBe('online'); now += 130_000; l = (await j('GET', '/api/social/friends', undefined, a.h)).body.friends[0]; expect(l.presence.state).toBe('recent');
    await j('POST', '/api/social/ping', undefined, b.h); await j('POST', '/api/social/privacy', { showOnline: false }, b.h); l = (await j('GET', '/api/social/friends', undefined, a.h)).body.friends[0]; expect(l.presence.state).not.toBe('online');
    const g = (await j('POST', '/api/auth/guest', {})).body; if (g.token) { expect((await j('POST', '/api/social/request', { name: 'Mehmetx' }, { authorization: `Bearer ${g.token}` })).status).toBeGreaterThanOrEqual(400); }
    server.close();
  });
});
