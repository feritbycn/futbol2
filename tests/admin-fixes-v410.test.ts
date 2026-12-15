import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
describe('V4.0.10 düzeltmeler: kurucusuz rol atama, test yetkisi anahtarı', () => {
  it('kurucu hesap tanımlı değilken konsol sahibi rol atar/kaldırır (no_founder yok); test yetkisi anahtarı boşluk/Türkçe harfle de çalışır', async () => {
    const ms = new MemoryStore(); const { server } = createApp(ms, { jwtSecret: 'k'.repeat(32), adminToken: 'bt' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, d: await r.json().catch(() => ({})) as any }; }; const A = { 'x-admin-token': 'bt' };
    const reg = await j('POST', '/api/register', { username: 'oyuncu1', password: 'secret12' }); const uid = reg.d.user.id; const H = { authorization: `Bearer ${reg.d.token}` };
    const a = await j('POST', `/admin/ops/players/${uid}/role`, { action: 'assign', role: 'mod', reason: 'deneme atama' }, A); expect(a.d.error).toBeUndefined(); expect(a.status).toBe(200);
    const v = await j('GET', `/admin/ops/players/${uid}/role`, undefined, A); expect(JSON.stringify(v.d.role)).toContain('mod'); expect(v.d.history[0].byName).toBe('Konsol sahibi');
    const rm = await j('POST', `/admin/ops/players/${uid}/role`, { action: 'remove', reason: 'deneme kaldır' }, A); expect(rm.status).toBe(200);
    expect((await j('POST', `/admin/ops/players/${uid}/role`, { action: 'assign', role: 'founder', reason: 'olmaz' }, A)).status).toBe(400); expect((await j('POST', `/admin/ops/players/${uid}/role`, { action: 'assign', role: 'mod', reason: 'x' }, H)).status).toBeGreaterThanOrEqual(401);
    const g = await j('PUT', `/admin/test-access/${uid}`, { skipWait: true, reason: 'test hesabı', to: Date.now() + 86_400_000 }, A); expect(g.status).toBe(200);
    const u1 = await j('POST', '/api/me/test-access/use', { key: '2:5:Yeni FK-Şahin Spor' }, H); expect(u1.status).toBe(200); expect((await j('POST', '/api/me/test-access/use', { key: '2:5:Yeni FK-Şahin Spor' }, H)).d.dup).toBe(true);
    server.close();
  });
});
