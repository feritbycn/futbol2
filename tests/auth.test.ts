import { describe, it, expect } from 'vitest';
import { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

async function boot() {
  const st = new MemoryStore(); const { server, clans } = createApp(st, { jwtSecret: 'k', adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const call = async (m: string, p: string, b?: any, tok?: string) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => null) }; };
  return { st, clans, call, close: () => server.close() };
}
describe('hesap güvenliği (50: 8, 9, 10)', () => {
  it('kayıtta tek seferlik kurtarma kodu; kod sunucuda düz metin saklanmaz', async () => {
    const a = await boot(); const r = await a.call('POST', '/api/register', { username: 'recuser', password: 'sifre1234' }); expect(r.s).toBe(200); expect(r.j.recoveryCode).toMatch(/^[0-9A-F]{5}(-[0-9A-F]{5}){3}$/);
    const stored = await a.st.kvGet(`rec:${r.j.user.id}`); expect(stored).not.toContain(r.j.recoveryCode); expect(stored.length).toBe(64); a.close();
  });
  it('oturum yenileme çalışır; tüm oturumları iptal eski jetonları geçersiz kılar', async () => {
    const a = await boot(); const r = await a.call('POST', '/api/register', { username: 'sessuser', password: 'sifre1234' }); const t1 = r.j.token;
    const rf = await a.call('POST', '/api/refresh', undefined, t1); expect(rf.s).toBe(200); const t2 = rf.j.token; expect((await a.call('GET', '/api/me', undefined, t2)).s).toBe(200);
    const lo = await a.call('POST', '/api/logout-all', undefined, t2); expect(lo.s).toBe(200); expect((await a.call('GET', '/api/me', undefined, t1)).s).toBe(401); expect((await a.call('GET', '/api/me', undefined, t2)).s).toBe(401); expect((await a.call('GET', '/api/me', undefined, lo.j.token)).s).toBe(200); a.close();
  });
  it('parola değişimi eski parolayı ister ve eski oturumları iptal eder', async () => {
    const a = await boot(); const r = await a.call('POST', '/api/register', { username: 'passuser', password: 'sifre1234' });
    expect((await a.call('POST', '/api/password', { oldPassword: 'yanlis', newPassword: 'yeniparola1' }, r.j.token)).s).toBe(401);
    const ok = await a.call('POST', '/api/password', { oldPassword: 'sifre1234', newPassword: 'yeniparola1' }, r.j.token); expect(ok.s).toBe(200); expect((await a.call('GET', '/api/me', undefined, r.j.token)).s).toBe(401);
    expect((await a.call('POST', '/api/login', { username: 'passuser', password: 'sifre1234' })).s).toBe(401); expect((await a.call('POST', '/api/login', { username: 'passuser', password: 'yeniparola1' })).s).toBe(200); a.close();
  });
  it('hesap kurtarma: doğru kodla parola sıfırlanır, kod tek kullanımlıktır, yanlış kod ve bilinmeyen kullanıcı reddedilir', async () => {
    const a = await boot(); const r = await a.call('POST', '/api/register', { username: 'lostuser', password: 'sifre1234' }); const code = r.j.recoveryCode;
    expect((await a.call('POST', '/api/recover', { username: 'lostuser', recoveryCode: 'AAAAA-BBBBB-CCCCC-DDDDD', newPassword: 'yeniparola1' })).s).toBe(401); expect((await a.call('POST', '/api/recover', { username: 'nouser', recoveryCode: code, newPassword: 'yeniparola1' })).s).toBe(401);
    const ok = await a.call('POST', '/api/recover', { username: 'lostuser', recoveryCode: code.toLowerCase(), newPassword: 'yeniparola1' }); expect(ok.s).toBe(200); expect(ok.j.recoveryCode).not.toBe(code);
    expect((await a.call('GET', '/api/me', undefined, r.j.token)).s).toBe(401); expect((await a.call('POST', '/api/login', { username: 'lostuser', password: 'yeniparola1' })).s).toBe(200);
    expect((await a.call('POST', '/api/recover', { username: 'lostuser', recoveryCode: code, newPassword: 'baska12345' })).s).toBe(401); a.close();
  });
  it('hesap silme parola ister; kullanıcı ve klan üyeliği silinir; kalabalık klanın lideri silinirse liderlik otomatik devredilir (V4.3.125); finans kayıtları korunur', async () => {
    const a = await boot(); const u1 = await a.call('POST', '/api/register', { username: 'delone', password: 'sifre1234' }); const u2 = await a.call('POST', '/api/register', { username: 'deltwo', password: 'sifre1234' });
    const c: any = await a.clans.createClan(u1.j.user.id, 'delone', { name: 'SilKlan', tag: 'SLK', joinMode: 'open' }); await a.clans.join(u2.j.user.id, 'deltwo', c.id);
    const cl = await a.st.kvGet(`clan:${c.id}`); await (a.clans as any).post(cl, { dir: 'in', source: 'admin', amount: 500, actor: null, ref: 'x', key: 'x1' });
    expect((await a.call('DELETE', '/api/account', { password: 'yanlis' }, u1.j.token)).s).toBe(401); expect((await a.call('DELETE', '/api/account', { password: 'sifre1234' }, u1.j.token)).s).toBe(200); // lider silmeyi artık engellemez
    expect((await a.st.kvGet(`clan:${c.id}`)).leaderId).toBe(u2.j.user.id); expect((await a.st.kvGet(`clan:${c.id}`)).members[u2.j.user.id].role).toBe('leader'); expect(await a.st.byId(u1.j.user.id)).toBeUndefined();
    const d = await a.call('DELETE', '/api/account', { password: 'sifre1234' }, u2.j.token); expect(d.s).toBe(200); expect(await a.st.byId(u2.j.user.id)).toBeUndefined(); expect((await a.call('POST', '/api/login', { username: 'deltwo', password: 'sifre1234' })).s).toBe(401);
    expect(await a.st.kvGet(`clan:${c.id}`)).toBeUndefined(); /* son üye de silindi → klan kaldırıldı */ expect(((await a.st.kvList(`clanledger:${c.id}`)) || []).length).toBeGreaterThan(0); /* finans/defter kayıtları KORUNUR */ a.close();
  });
});
