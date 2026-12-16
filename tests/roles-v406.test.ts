import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

async function boot(founderIds: number[] = []) {
  const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token', founderIds } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: (await r.json().catch(() => ({}))) as any }; };
  const reg = async (name: string) => { const u = (await j('POST', '/api/register', { username: name, password: 'secret12' })).body; return { id: u.user?.id ?? u.id, h: { authorization: `Bearer ${u.token}` } }; };
  return { server, j, reg };
}
describe('V4.0.6 Aşama 1 — global roller', () => {
  it('kurucu yalnız sunucu kimliğiyle; MOD atar → etiket görünür; kaldırınca yetki anında gider; kurucu dışı atayamaz', async () => {
    const t = await boot(); const f = await t.reg('Kurucu1'); const m = await t.reg('Moduser'); const x = await t.reg('Normal1');
    expect((await t.j('POST', '/api/roles/assign', { userId: m.id, role: 'mod', reason: 'deneme', confirm: true }, f.h)).status).toBe(403); // henüz kurucu değil
    expect((await t.j('POST', '/admin/roles/founder', { userId: f.id, on: true, reason: 'ilk kurulum' })).status).toBe(401);
    expect((await t.j('POST', '/admin/roles/founder', { userId: f.id, on: true, reason: 'ilk kurulum' }, { 'x-admin-token': 'boot-token' })).status).toBe(200);
    expect((await t.j('GET', '/api/roles/me', undefined, f.h)).body).toMatchObject({ role: 'founder', founder: true });
    const bad = await t.j('POST', '/api/roles/assign', { userId: m.id, role: 'mod', reason: 'x', confirm: true }, f.h); expect(bad.status).toBe(400); // kısa gerekçe
    expect((await t.j('POST', '/api/roles/assign', { userId: m.id, role: 'mod', reason: 'deneme gerekçe', confirm: false }, f.h)).body.error).toBe('confirm_required');
    expect((await t.j('POST', '/api/roles/assign', { userId: m.id, role: 'founder', reason: 'deneme gerekçe', confirm: true }, f.h)).status).toBe(400);
    expect((await t.j('POST', '/api/roles/assign', { userId: m.id, role: 'mod', reason: 'deneme gerekçe', confirm: true }, f.h)).status).toBe(200);
    expect((await t.j('POST', '/api/roles/tags', { ids: [m.id, x.id] }, x.h)).body.tags[m.id]).toMatchObject({ role: 'mod', label: 'MODERATÖR' });
    expect((await t.j('GET', '/api/roles/me', undefined, m.h)).body).toMatchObject({ role: 'mod', founder: false }); expect((await t.j('GET', '/api/roles/me', undefined, m.h)).body.perms).not.toContain('case.decide');
    expect((await t.j('POST', '/api/roles/assign', { userId: x.id, role: 'admin', reason: 'deneme gerekçe', confirm: true }, m.h)).status).toBe(403); // MOD atayamaz
    expect((await t.j('GET', '/api/roles/team', undefined, x.h)).status).toBe(403); // V4.3.15: normal oyuncu ekip listesini göremez
    expect((await t.j('GET', '/api/roles/team', undefined, f.h)).body.team.map((a: any) => a.username)).toEqual(['Kurucu1', 'Moduser']);
    expect((await t.j('POST', '/api/roles/suspend', { userId: m.id, on: true, reason: 'inceleme', confirm: true }, f.h)).status).toBe(200); expect((await t.j('GET', '/api/roles/me', undefined, m.h)).body.role).toBeNull();
    expect((await t.j('POST', '/api/roles/suspend', { userId: m.id, on: false, reason: 'inceleme bitti', confirm: true }, f.h)).status).toBe(200);
    expect((await t.j('POST', '/api/roles/remove', { userId: m.id, reason: 'görev bitti', confirm: true }, f.h)).status).toBe(200); expect((await t.j('POST', '/api/roles/tags', { ids: [m.id] }, x.h)).body.tags[m.id]).toBeUndefined();
    const hs = (await t.j('GET', `/api/roles/history?uid=${m.id}`, undefined, f.h)).body.history; expect(hs.map((h: any) => h.action)).toEqual(['remove', 'resume', 'suspend', 'assign']); expect(hs[3].before).toBeNull(); expect(hs[3].after.role).toBe('mod'); expect(hs[0].before.role).toBe('mod');
    expect((await t.j('GET', '/api/roles/members', undefined, x.h)).status).toBe(403); t.server.close();
  });
  it('kurucu kendine/kurucuya dokunamaz; şablonda kurucu-özel izin verilemez; kişiye özel kısıt uygulanır; kurucu ortam değişkeninden gelir', async () => {
    const t = await boot([1]); const f = await t.reg('Founder'); expect(f.id).toBe(1); const m = await t.reg('Mod2');
    expect((await t.j('GET', '/api/roles/me', undefined, f.h)).body.role).toBe('founder');
    expect((await t.j('POST', '/api/roles/assign', { userId: f.id, role: 'mod', reason: 'kendine yetki', confirm: true }, f.h)).body.error).toBe('self');
    await t.j('POST', '/api/roles/assign', { userId: m.id, role: 'mod', reason: 'ilk görev', confirm: true }, f.h);
    expect((await t.j('POST', '/api/roles/template', { role: 'mod', perms: ['case.decide'], reason: 'devret', confirm: true }, f.h)).body.error).toBe('founder_only_perm');
    expect((await t.j('POST', '/api/roles/edit', { userId: m.id, deny: ['penalty.mute.request'], reason: 'kısıt koy', confirm: true }, f.h)).status).toBe(200);
    const me: any = (await t.j('GET', '/api/roles/me', undefined, m.h)).body; expect(me.perms).toContain('penalty.warn.request'); expect(me.perms).not.toContain('penalty.mute.request');
    expect((await t.j('POST', '/api/roles/template', { role: 'mod', perms: ['chat.reports'], reason: 'sadeleştir', confirm: true }, f.h)).status).toBe(200); expect(((await t.j('GET', '/api/roles/me', undefined, m.h)).body as any).perms).toEqual(['chat.reports']);
    expect((await t.j('POST', '/admin/roles/founder', { userId: f.id, on: false, reason: 'dene kaldır' }, { 'x-admin-token': 'boot-token' })).body.error).toBe('env_founder'); // ortam değişkeninden gelen konsoldan kaldırılamaz
    t.server.close();
  });
  it('kurucu hesap kaldırma: konsol son kurucuyu bırakmaz; ban uçları rol değişikliğiyle ilgisiz kalır', async () => {
    const t = await boot(); const a = await t.reg('Cafe1'); const b = await t.reg('Cbar1'); const AT = { 'x-admin-token': 'boot-token' };
    expect((await t.j('POST', '/admin/roles/founder', { userId: a.id, on: true, reason: 'kurulum a' }, AT)).status).toBe(200); expect((await t.j('POST', '/admin/roles/founder', { userId: a.id, on: false, reason: 'kaldır a' }, AT)).body.error).toBe('last_founder');
    expect((await t.j('POST', '/admin/roles/founder', { userId: b.id, on: true, reason: 'kurulum b' }, AT)).status).toBe(200); expect((await t.j('POST', '/admin/roles/founder', { userId: a.id, on: false, reason: 'kaldır a' }, AT)).status).toBe(200);
    expect((await t.j('GET', '/api/roles/me', undefined, a.h)).body.role).toBeNull(); t.server.close();
  });
});
