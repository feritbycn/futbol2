import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
const AT = { 'x-admin-token': 'boot-token' };
async function boot() {
  const st: any = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token', now: () => Date.UTC(2026, 11, 16, 12) } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: await r.json().catch(() => ({})) as any }; };
  const reg = async (n: string) => { const u = (await j('POST', '/api/register', { username: n, password: 'secret12' })).body; await st.kvPut(`level:${u.user?.id ?? u.id}`, 30); return { id: u.user?.id ?? u.id, h: { authorization: `Bearer ${u.token}` } }; };
  return { j, reg, st, close: () => server.close() };
}
describe('Aşama 17/18: admin klan yönetimi + yetkilendirme', () => {
  it('klan görünümü, lider devri, rol, kasa (negatif yok, tekrar yok), bilgi, çıkarma; hepsi gerekçeli ve denetimli', async () => {
    const x = await boot(); const { j, reg } = x; const s = Date.now() % 1e6; const A = await reg('cmA' + s), B = await reg('cmB' + s);
    expect((await j('GET', `/admin/ops/players/${A.id}/clan`)).status).toBe(401);
    expect((await j('GET', `/admin/ops/players/${A.id}/clan`, undefined, AT)).body.clan).toBeNull();
    const cr = await j('POST', '/api/clan', { name: 'Test Klan', tag: 'TSB', crest: '01', joinMode: 'open' }, A.h); expect(cr.status).toBe(200); const cid = (await j('GET', '/api/clan/me', undefined, A.h)).body.clan?.id ?? (await j('GET', '/api/clan/me', undefined, A.h)).body.id; expect(cid).toBeTruthy();
    expect((await j('POST', '/api/clan/join', { clanId: cid }, B.h)).status).toBe(200);
    const v = (await j('GET', `/admin/ops/players/${B.id}/clan`, undefined, AT)).body; expect(v.clan.members.length).toBe(2); expect(v.clan.capacity).toBeGreaterThanOrEqual(2); expect(v.clan.leaderId).toBe(A.id);
    const P = (p: string, b: any) => j('POST', `/admin/ops/clans/${cid}${p}`, b, AT);
    expect((await P('/leader', { target: B.id, reason: '' })).status).toBe(400);
    expect((await P('/leader', { target: 99999, reason: 'deneme' })).body.error).toBe('not_member');
    const l = await P('/leader', { target: B.id, reason: 'devir testi' }); expect(l.body).toMatchObject({ ok: true, before: A.id, after: B.id });
    const v2 = (await j('GET', `/admin/ops/players/${A.id}/clan`, undefined, AT)).body.clan; expect(v2.leaderId).toBe(B.id); expect(v2.members.filter((m: any) => m.role === 'leader').length).toBe(1); expect(v2.members.find((m: any) => m.userId === A.id).role).toBe('deputy');
    expect((await P('/role', { target: B.id, role: 'member', reason: 'deneme' })).body.error).toBe('leader_role_fixed');
    expect((await P('/role', { target: A.id, role: 'officer', reason: 'deneme' })).body).toMatchObject({ before: 'deputy', after: 'officer' });
    const bal0 = v2.balance; expect((await P('/balance', { delta: -(bal0 + 1), key: 'key-aaa-1', reason: 'deneme' })).body.error).toBe('would_go_negative');
    const k = 'key-' + s; const up = await P('/balance', { delta: 500, key: k, reason: 'telafi' }); expect(up.body).toMatchObject({ before: bal0, after: bal0 + 500 }); expect((await P('/balance', { delta: 500, key: k, reason: 'telafi' })).body.error).toBe('duplicate');
    expect((await P('/info', { desc: 'Yeni açıklama', reason: 'düzenleme' })).body.diff.desc[1]).toBe('Yeni açıklama');
    expect((await P('/kick', { target: B.id, reason: 'deneme' })).body.error).toBe('cannot_kick_leader'); expect((await P('/kick', { target: A.id, reason: 'kural ihlali' })).body.ok).toBe(true);
    const f = (await j('GET', `/admin/ops/players/${B.id}/clan`, undefined, AT)).body; expect(f.clan.members.length).toBe(1); const acts = f.audit.map((a: any) => a.action); expect(acts).toEqual(expect.arrayContaining(['admin_clan_leader', 'admin_clan_role', 'admin_clan_balance', 'admin_clan_info', 'admin_clan_kick']));
    x.close();
  }, 60000);
  it('Yetkilendirme: kurucu olmadan atama yok; ata/askıya al/kaldır, gerekçe zorunlu, kurucu korunur', async () => {
    const x = await boot(); const { j, reg, st } = x; const s = Date.now() % 1e6; const F = await reg('rf' + s), U = await reg('ru' + s);
    const P = (b: any, id = U.id) => j('POST', `/admin/ops/players/${id}/role`, b, AT);
    expect((await P({ action: 'assign', role: 'mod', reason: 'deneme' })).status).toBe(200); /* V4.0.10: kurucu tanımsızken konsol sahibi atayabilir */ expect((await P({ action: 'remove', reason: 'deneme geri al' })).status).toBe(200);
    await st.kvPut('role:founders', [F.id]);
    const lst = (await j('GET', '/admin/ops/players?sort=created', undefined, AT)).body.players; expect(lst.find((p: any) => p.id === F.id).gameRole).toBe('founder'); expect(lst.find((p: any) => p.id === U.id)).toMatchObject({ gameRole: null, testActive: false });
    expect((await P({ action: 'assign', role: 'mod', reason: '' })).status).toBe(400);
    expect((await P({ action: 'assign', role: 'founder', reason: 'deneme' } as any)).status).toBe(400);
    expect((await P({ action: 'assign', role: 'mod', reason: 'ekip alımı' })).body.ok).toBe(true);
    expect((await j('GET', `/admin/ops/players/${U.id}/role`, undefined, AT)).body.role).toBe('mod');
    expect((await P({ action: 'suspend', reason: 'inceleme' })).body.ok).toBe(true); expect((await P({ action: 'resume', reason: 'bitti' })).body.ok).toBe(true);
    expect((await P({ action: 'assign', role: 'mod', reason: 'x' }, F.id)).status).toBeGreaterThanOrEqual(400);
    expect((await P({ action: 'remove', reason: 'görev bitti' })).body.ok).toBe(true); const h = (await j('GET', `/admin/ops/players/${U.id}/role`, undefined, AT)).body; expect(h.role).toBeNull(); expect(h.history.length).toBeGreaterThanOrEqual(4);
    x.close();
  }, 60000);
});
