import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';

describe('V4.3.204 oylama kapalıyken ana sayfada oylama yeri yok', () => {
  it('gerçek API: aktif oylama yoksa sonuç/oylama duyurusu ana sayfada görünmez, bildirimde kalır; aktif olunca yönetici duyurusu görünür', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; const call = async (m: string, p: string, h: any = {}, b?: any) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: (await r.json().catch(() => null)) as any }; };
    const A = { 'x-admin-token': 'adm' }; const reg = await call('POST', '/api/register', {}, { username: 'oylamaci', password: 'sifre1234', country: 'TR' }); const U = { authorization: `Bearer ${reg.j.token}` };
    const home = async () => (await call('GET', '/api/announcements', U)).j.items.filter((a: any) => a.route === 'communityVote');
    expect((await call('PUT', '/admin/cvote/cfg', A, { enabled: true })).s).toBe(200);
    const ids: string[] = []; for (const t of ['Birinci öneri', 'İkinci öneri']) { const r = await call('POST', '/admin/cvote/sug', A, { title: t, desc: 'Yeterince uzun açıklama metni' }); expect(r.s, JSON.stringify(r.j)).toBe(200); ids.push(r.j.sug.id); }
    const mine = await call('POST', '/admin/announcements', A, { title: 'Oylama duyurusu', short: 'Oy ver', route: 'communityVote', home: true }); await call('POST', `/admin/announcements/${mine.j.ann.id}/publish`, A);
    expect((await home()).map((a: any) => a.home)).toEqual([false]);
    for (const id of ids) await call('PUT', `/admin/cvote/sug/${id}`, A, { action: 'approve', state: 'approved' });
    const p = await call('POST', '/admin/cvote/poll', A, { title: 'Deneme oylaması', desc: 'Açıklama metni burada', options: ids, days: 7, minLevel: 1 }); expect(p.s, JSON.stringify(p.j)).toBe(200);
    expect((await home()).map((a: any) => a.home)).toEqual([true]);
    const v = await call('POST', '/api/cvote/vote', U, { pollId: p.j.poll.id, optionId: ids[0] }); expect(v.s, JSON.stringify(v.j)).toBe(200);
    expect((await call('POST', `/admin/cvote/poll/${p.j.poll.id}/end`, A)).s).toBe(200);
    const after = await home(); expect(after.length).toBe(2); expect(after.every((a: any) => a.home === false && a.notif === true)).toBe(true);
    expect((await call('GET', '/api/cvote/me', U)).j.active).toBeNull(); server.close();
  });
  it('istemci: oylama sekmesi yalnız aktif oylamada', () => { const f = readFileSync('web-app/src/screens/feedback.tsx', 'utf8'); expect(f).toContain("k === 'vote' ? voteOn"); });
});
