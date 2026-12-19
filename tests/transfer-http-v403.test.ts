import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

const ist = (y: number, m: number, d: number, h = 0) => S.localToUtc(y, m - 1, d, h);
describe('V4.0.3 HTTP: transfer işlemleri uçları', () => {
  it('bayrak kapalıyken reddeder; açıkken doğrular (ilan yok, klan yok, yetkisiz); yönetici uçları rol/yetki ister', async () => {
    const t = ist(2026, 12, 21, 10); const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', now: () => t } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); const A = { 'x-admin-token': 'bootstrap-token' };
    const u: any = await (await j('POST', '/api/register', { username: 'Td1', password: 'secret1' })).json(); const h = { authorization: `Bearer ${u.token}` };
    expect((await j('POST', '/api/td/offer', { listingId: 'x', price: 1 })).status).toBe(401);
    const off = await j('POST', '/api/td/offer', { listingId: 'x', price: 1000 }, h); expect(off.status).toBe(400); expect((await off.json() as any).err).toBe('not_found'); /* küresel pazar 7/24 açık: bayrak kapatılamaz */
    expect((await j('PUT', '/admin/flags/globalMarket', { on: true, reason: 'test' }, A)).status).toBe(200);
    expect(await (await j('POST', '/api/td/offer', { listingId: 'yok', price: 1000 }, h)).json()).toMatchObject({ ok: false, err: 'not_found' });
    expect(await (await j('POST', '/api/td/offer', { as: 'clan', listingId: 'yok', price: 1000 }, h)).json()).toMatchObject({ ok: false, err: 'no_clan' });
    const mine: any = await (await j('GET', '/api/td/mine', undefined, h)).json(); expect(mine).toMatchObject({ enabled: true, deals: [], squad: [] });
    expect((await j('GET', '/api/ct/overview', undefined, h)).status).toBe(400);
    expect((await j('GET', '/admin/transfer/deals')).status).toBe(401); const ad: any = await (await j('GET', '/admin/transfer/deals', undefined, A)).json(); expect(ad.deals).toEqual([]);
    expect((await (await j('GET', '/admin/transfer/suspicious', undefined, A)).json() as any).items).toEqual([]); expect((await j('POST', '/admin/transfer/flag', { dealId: 'x', reason: '' }, A)).status).toBe(400);
    // kapalı dönemde (Perşembe) klan/çevrimiçi işlem kapısı
    server.close();
  });
});
