import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

describe('kullanıcı günlüğü + oyuncu/klan raporu', () => {
  it('giriş/kayıt/işlem günlüğü admin tarafından görülür (gövde/parola yok); klan raporu kaydedilir, kendi klanını raporlayamaz, klan için mute/ban reddedilir', async () => {
    const ms = new MemoryStore(); const { server } = createApp(ms, { jwtSecret: 'k', adminToken: 'bt', legacyDirectBan: true } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, d: await r.json().catch(() => ({})) as any }; }; const A = { 'x-admin-token': 'bt' };
    const reg = async (u: string) => { const r = await j('POST', '/api/register', { username: u, password: 'secret12' }); return { h: { authorization: `Bearer ${r.d.token}` }, id: r.d.user.id as number }; };
    const a = await reg('logcu1'), b = await reg('logcu2'); await j('POST', '/api/login', { username: 'logcu1', password: 'yanlis123' }); await j('POST', '/api/login', { username: 'logcu1', password: 'secret12' });
    await ms.kvPut(`level:${a.id}`, 10); const c = await j('POST', '/api/clan', { name: 'Rapor Klani', tag: 'RPR', crest: '01', joinMode: 'approval' }, a.h); expect(c.status).toBe(200); const cid = c.d.clan?.id ?? c.d.id;
    expect((await j('POST', '/api/social/report', { target: cid, kind: 'clan', reason: 'uygunsuz isim' }, b.h)).status).toBe(200); expect((await j('POST', '/api/social/report', { target: cid, kind: 'clan', reason: 'uygunsuz isim' }, b.h)).d.error).toBe('duplicate'); expect((await j('POST', '/api/social/report', { target: cid, kind: 'clan', reason: 'x' }, a.h)).d.error).toBe('self');
    expect((await j('POST', '/api/social/report', { target: a.id, kind: 'user', reason: 'hakaret' }, b.h)).status).toBe(200);
    const rs = await j('GET', '/api/admin/social/reports?status=open', undefined, A); const cr = (rs.d.reports || rs.d).find((x: any) => x.kind === 'clan'); expect(cr).toBeTruthy(); expect((await j('POST', `/api/admin/social/reports/${cr.id}`, { action: 'ban', note: 'gerekçe' }, A)).d.error).toBe('invalid_action_for_clan'); expect((await j('POST', `/api/admin/social/reports/${cr.id}`, { action: 'warn', note: 'gerekçe' }, A)).status).toBe(200);
    const lg = await j('GET', `/admin/user-log/${a.id}`, undefined, A); const evs = lg.d.log.map((x: any) => x.ev); expect(evs).toContain('register'); expect(evs).toContain('login'); expect(evs).toContain('login_failed'); expect(lg.d.log.some((x: any) => x.path === '/api/clan' && x.m === 'POST')).toBe(true);
    expect(JSON.stringify(lg.d)).not.toMatch(/secret12|yanlis123|password/); expect((await j('GET', `/admin/user-log/${a.id}`)).status).toBe(401); server.close();
  });
});

import { permFor } from '../server/src/adminAuth';
describe('RBAC: /api/admin/* yolları da izin tablosuna bağlanır', () => {
  it('rapor yolları social.moderate, günlük users.read, canlı skor/gerçek takım config', () => {
    expect(permFor('POST', '/api/admin/social/reports/3')).toBe('social.moderate'); expect(permFor('GET', '/admin/user-log/5')).toBe('users.read'); expect(permFor('PUT', '/admin/live-score')).toBe('config.write'); expect(permFor('PUT', '/admin/real-teams')).toBe('config.write'); expect(permFor('GET', '/admin/community')).toBe('config.read');
  });
});
