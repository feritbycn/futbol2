import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

const boot = async () => {
  const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (n: string) => { const r: any = await (await j('POST', '/api/register', { username: n, password: 'secret1' })).json(); return { id: r.user.id as number, token: r.token as string, h: { authorization: `Bearer ${r.token}` } }; };
  return { j, reg, L: { 'x-admin-token': 'bootstrap-token' }, close: () => server.close() };
};
describe('yasak ekranı + destek kimliği + destek talebi', () => {
  it('yasaklı oyuncu: API 403 banned (sebep/süre/kimlik), giriş 403 + jeton; destek uçları çalışır; yönetici yanıtlar; yasak kalkınca normal', async () => {
    const w = await boot(); const a = await w.reg('Yasakli1');
    const ok: any = await (await w.j('GET', '/api/support/me', undefined, a.h)).json(); expect(ok.banned).toBe(false); expect(ok.sid).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    await w.j('POST', `/admin/ops/ban/${a.id}`, { banned: true, minutes: 1440, reason: 'Hile / değer manipülasyonu' }, w.L);
    const r1 = await w.j('POST', '/api/me/ops/sync', { money: 1 }, a.h); expect(r1.status).toBe(403); const b1: any = await r1.json(); expect(b1.error).toBe('banned'); expect(b1.ban.reason).toContain('Hile'); expect(b1.sid).toBe(ok.sid); expect(b1.ban.until).toBeGreaterThan(Date.now());
    const lg = await w.j('POST', '/api/login', { username: 'Yasakli1', password: 'secret1' }); expect(lg.status).toBe(403); const lb: any = await lg.json(); expect(lb.error).toBe('banned'); expect(lb.token).toBeTruthy();
    expect((await w.j('POST', '/api/login', { username: 'Yasakli1', password: 'yanlis' })).status).toBe(401);
    const me: any = await (await w.j('GET', '/api/support/me', undefined, { authorization: `Bearer ${lb.token}` })).json(); expect(me.banned).toBe(true); expect(me.ban.reason).toContain('Hile');
    expect((await w.j('POST', '/api/support/ticket', { message: 'kısa' }, a.h)).status).toBe(400);
    const t: any = await (await w.j('POST', '/api/support/ticket', { message: 'Haksız yere yasaklandım, lütfen inceleyin.', contact: { email: 'a@b.co', telegram: '@yasakli_1' }, device: { model: 'Pixel 8', os: 'Android 14', deviceId: 'DEV-XYZ-0001', bad_key_x: 'ok', 'a b': 'x' } }, a.h)).json(); expect(t.ok).toBe(true); expect(t.sid).toBe(ok.sid);
    expect((await w.j('POST', '/api/support/ticket', { message: 'ikinci itiraz denemesi burada' }, a.h)).status).toBe(429);
    const l: any = await (await w.j('GET', '/admin/ops/support/tickets?status=open', undefined, w.L)).json(); expect(l.tickets).toHaveLength(1); expect(l.tickets[0]).toMatchObject({ cat: 'ban_appeal', username: 'Yasakli1', sid: ok.sid }); expect(l.tickets[0].contact).toEqual({ email: 'a@b.co', telegram: 'yasakli_1' }); expect(l.tickets[0].device.model).toBe('Pixel 8'); expect(l.tickets[0].device['a b']).toBeUndefined(); expect(l.tickets[0].ban.reason).toContain('Hile');
    const d: any = await (await w.j('GET', `/admin/ops/support/tickets/${t.id}`, undefined, w.L)).json(); expect(d.user.banned).toBe(true);
    const bySid: any = await (await w.j('GET', `/admin/ops/players?q=${ok.sid.toLowerCase()}`, undefined, w.L)).json(); expect(bySid.players.map((x: any) => x.id)).toEqual([a.id]);
    await w.j('POST', `/admin/ops/support/tickets/${t.id}`, { note: 'iç not: log temiz', reply: 'İncelendi, yasak kaldırıldı.', status: 'answered' }, w.L);
    const mine: any = await (await w.j('GET', '/api/support/me', undefined, { authorization: `Bearer ${lb.token}` })).json(); expect(mine.tickets[0].reply).toContain('yasak kaldırıldı'); expect(mine.tickets[0].notes).toBeUndefined();
    await w.j('POST', `/admin/ops/ban/${a.id}`, { banned: false }, w.L); expect((await w.j('POST', '/api/me/ops/sync', { money: 2 }, a.h)).status).toBe(200);
    expect((await w.j('GET', '/api/support/info')).status).toBe(200); await w.j('PUT', '/admin/ops/support/cfg', { email: 'destek@ornek.com', telegram: '@ornek_destek' }, w.L); const info: any = await (await w.j('GET', '/api/support/info')).json(); expect(info).toEqual({ email: 'destek@ornek.com', telegram: 'ornek_destek' });
    expect((await w.j('GET', '/admin/ops/support/tickets')).status).toBe(401); w.close();
  });
});
