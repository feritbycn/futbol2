import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

describe('V4.0.4.1 HTTP', () => {
  it('yetkisiz admin reddedilir; kullanıcı kataloğu yalnız yayınlananları ve public alanları döner; tercih kaydı; özellik kapalıyken canlı veri yok', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); const A = { 'x-admin-token': 'bootstrap-token' };
    const u: any = await (await j('POST', '/api/register', { username: 'Lf1', password: 'secret1' })).json(); const h = { authorization: `Bearer ${u.token}` };
    await new Promise((r) => setTimeout(r, 100)); // seed
    expect((await j('GET', '/admin/lf/teams')).status).toBe(401); expect((await j('GET', '/api/lf/catalog')).status).toBe(401);
    const adm: any = await (await j('GET', '/admin/lf/teams?size=100', undefined, A)).json(); expect(adm.total).toBe(58); expect(adm.teams[0].realName).toBeTruthy(); expect(adm.teams.every((t: any) => t.status === 'taslak')).toBe(true);
    const cat: any = await (await j('GET', '/api/lf/catalog', undefined, h)).json(); expect(cat.teams).toEqual([]);
    const blocked: any = await (await j('POST', `/admin/lf/team/${adm.teams[0].id}/status`, { status: 'yayinda', reason: 'deneme' }, A)).json(); expect(blocked.err).toBe('publish_blocked');
    expect((await j('PUT', '/api/lf/pref', { teamId: adm.teams[0].id }, h)).status).toBe(400); // yayında değil → seçilemez
    const pr: any = await (await j('PUT', '/api/lf/pref', { anim: false, notif: { goal: true } }, h)).json(); expect(pr.pref).toMatchObject({ anim: false, pin: true, onlyLive: true, showResult: true, pre: false, sound: false }); expect(pr.pref.notif.goal).toBe(true);
    const lv: any = await (await j('GET', '/api/lf/live', undefined, h)).json(); expect(lv.visible).toBe(false); expect(lv.enabled).toBe(false);
    const ov: any = await (await j('GET', '/admin/lf/overview', undefined, A)).json(); expect(ov).toMatchObject({ teams: 58, published: 0, liveMatches: 0, flag: false });
    expect((await (await j('POST', '/admin/lf/source', { name: 'x', type: 'json', url: 'http://127.0.0.1/x' }, A)).json() as any).ok).toBe(false);
    server.close();
  });
});
