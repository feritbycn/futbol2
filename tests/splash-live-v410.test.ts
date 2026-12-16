import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
describe('Aşama 77: giriş ekranı canlı sıralama', () => {
  it('splash = haftalık board (bot dahil, etiketli, ilk 10, tekrarsız, sıfır puansız); admin kapatınca yalnız gerçek; sayı ayarı; geri sayım alanı; hafta dönünce güncellenir', async () => {
    let now = Date.UTC(2027, 0, 5, 12); const ms = new MemoryStore(); const { server } = createApp(ms, { jwtSecret: 'k'.repeat(32), adminToken: 'bt', now: () => now } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, d: await r.json().catch(() => ({})) as any }; }; const A = { 'x-admin-token': 'bt' };
    const fill = async () => { const l = (await j('GET', '/admin/airivals/list?scope=clan', undefined, A)).d; for (const [i, r] of l.rivals.entries()) await ms.kvPut(`simwarw:${r.n}:${l.wk}`, { pts: 3 + i, mw: 2, mt: 5 }); now += 16_000; }; expect((await j('GET', '/api/rank/splash')).d.clans.length).toBe(0); /* Aşama 96: savaş yapmamış klanın puanı yok (sahte puan üretilmez) */ await fill();
    const sp = (await j('GET', '/api/rank/splash')).d; expect(sp.showSim).toBe(true); expect(sp.users.length).toBe(10); expect(sp.clans.length).toBe(10); expect(sp.weekEndsAt).toBeGreaterThan(now);
    for (const rows of [sp.users, sp.clans]) { expect(rows.every((r: any) => r.sim === true && /^arma_\d{2}$/.test(r.logo))).toBe(true); expect(rows.every((r: any) => r.score > 0)).toBe(true); expect(new Set(rows.map((r: any) => r.name)).size).toBe(10); expect(rows.map((r: any) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); const sc = rows.map((r: any) => r.score); expect([...sc].sort((a: number, b: number) => b - a)).toEqual(sc); }
    expect(JSON.stringify(sp)).not.toMatch(/SIM-/);
    expect((await j('PUT', '/admin/airivals/cfg', { cfg: { splashCount: 4 }, reason: 'test sayı' }, A)).status).toBe(200); expect((await j('GET', '/api/rank/splash')).d.users.length).toBe(4);
    expect((await j('PUT', '/admin/airivals/cfg', { cfg: { splashCount: 11 }, reason: 'geçersiz' }, A)).status).toBe(400);
    await j('PUT', '/admin/airivals/cfg', { cfg: { showOnSplash: false, splashCount: 10 }, reason: 'giriş botsuz' }, A); const off = (await j('GET', '/api/rank/splash')).d; expect(off.showSim).toBe(false); expect(off.users.length + off.clans.length).toBe(0); // gerçek puanlı kimse yok → sıfır puanlılar listeyi doldurmaz
    const reg = await j('POST', '/api/register', { username: 'gercek1', password: 'secret12' }); expect(reg.status).toBeLessThan(300); expect((await j('GET', '/api/rank/splash')).d.users.some((r: any) => r.sim)).toBe(false);
    await j('PUT', '/admin/airivals/cfg', { cfg: { showOnSplash: true, showIndividual: false, showClan: false }, reason: 'bot kapalı' }, A); const none = (await j('GET', '/api/rank/splash')).d; expect(none.users.length + none.clans.length).toBe(0); // bot takım/klan kapalıysa giriş ekranında da yok
    await j('PUT', '/admin/airivals/cfg', { cfg: { showIndividual: true, showClan: true }, reason: 'tekrar aç' }, A); const e1 = (await j('GET', '/api/rank/splash')).d.weekEndsAt; now += 7 * 86_400_000; const e2 = (await j('GET', '/api/rank/splash')).d; expect(e2.weekEndsAt).toBeGreaterThan(e1); expect(e2.users.length).toBe(10);
    server.close();
  });
});
