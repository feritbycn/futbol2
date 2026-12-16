import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { permFor, can } from '../server/src/adminAuth';

const boot = async (o: any = {}) => {
  const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'bootstrap-token', legacyDirectBan: true, ...o }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
  const L = { 'x-admin-token': 'bootstrap-token' }; const login = async (name: string, password: string) => { const r: any = await (await j('POST', '/admin/login', { name, password })).json(); return r.token ? { authorization: `Bearer ${r.token}` } : null; };
  return { j, L, login, close: () => server.close() };
};
const PW = 'correct-horse-9';
describe('49/64 yönetim paneli RBAC', () => {
  it('izin eşlemesi: ödeme/ekonomi yolları doğru izne bağlı; bilinmeyen yol yalnız owner', () => {
    expect(permFor('POST', '/admin/shop-refund')).toBe('payments.write'); expect(permFor('GET', '/admin/shop-skus')).toBe('payments.read'); expect(permFor('PUT', '/admin/disc-cfg')).toBe('config.write'); expect(permFor('POST', '/admin/wallet/3/adjust')).toBe('payments.write'); expect(permFor('POST', '/admin/yeni-bilinmeyen')).toBe('*owner');
    expect(can(['support'], 'payments.write')).toBe(false); expect(can(['finance'], 'payments.write')).toBe(true); expect(can(['finance'], '*owner')).toBe(false); expect(can(['owner'], '*owner')).toBe(true); expect(can(['auditor'], 'config.write')).toBe(false);
  });
  it('hesap oluşturma: zayıf parola/geçersiz rol/ad reddedilir; rolü olmayan hesap ÖDEME DEĞİŞTİREMEZ (403), okuyabilir; yetkisiz kimlik 401/403', async () => {
    const w = await boot(); expect((await w.j('POST', '/admin/accounts', { name: 'ali', password: 'kisa', roles: ['support'] }, w.L)).status).toBe(400); expect((await w.j('POST', '/admin/accounts', { name: 'ali', password: PW, roles: ['yok'] }, w.L)).status).toBe(400);
    expect((await w.j('POST', '/admin/accounts', { name: 'ali', password: PW, roles: ['support'] }, w.L)).status).toBe(200); expect((await w.j('POST', '/admin/accounts', { name: 'ali', password: PW, roles: ['support'] }, w.L)).status).toBe(409);
    const ali = (await w.login('ali', PW))!; expect(ali).toBeTruthy(); expect((await w.j('GET', '/admin/users', undefined, ali)).status).toBe(200);
    for (const [m, p, b] of [['POST', '/admin/shop-refund', { token: 'abcdefgh' }], ['PUT', '/admin/shop-skus', { dia_100: 100 }], ['POST', '/admin/wallet/1/adjust', { amount: 5, key: 'abcd' }], ['PUT', '/admin/disc-cfg', { adsEnabled: true }], ['POST', '/admin/ban/1', { banned: true }], ['GET', '/admin/accounts', undefined]] as any[]) expect((await w.j(m, p, b, ali)).status, p).toBe(403);
    expect((await w.j('GET', '/admin/users')).status).toBe(401); expect((await w.j('GET', '/admin/users', undefined, { 'x-admin-token': 'yanlis' })).status).toBe(403); expect((await w.j('GET', '/admin/users', undefined, { authorization: 'Bearer sahte.jwt.x' })).status).toBe(403);
    w.close();
  });
  it('finans rolü ödeme yapar ama ekonomi/konfig yazamaz; kullanıcı jetonu admin yetkisi vermez; rol değişikliği ANINDA etkili; devre dışı hesap kullanılamaz', async () => {
    const w = await boot(); await w.j('POST', '/admin/accounts', { name: 'fin', password: PW, roles: ['finance'] }, w.L); const fin = (await w.login('fin', PW))!;
    expect((await w.j('PUT', '/admin/shop-skus', { dia_100: 100 }, fin)).status).toBe(200); expect((await w.j('PUT', '/admin/disc-cfg', { adsEnabled: true }, fin)).status).toBe(403);
    const u: any = await (await w.j('POST', '/api/register', { username: 'oyuncu1', password: 'secret1' })).json(); expect((await w.j('GET', '/admin/users', undefined, { authorization: `Bearer ${u.token}` })).status).toBe(403); // oyuncu jetonu admin değil
    await w.j('PUT', '/admin/accounts/fin', { roles: ['support'] }, w.L); expect((await w.j('PUT', '/admin/shop-skus', { dia_100: 1 }, fin)).status).toBe(403); await w.j('PUT', '/admin/accounts/fin', { disabled: true }, w.L); expect((await w.j('GET', '/admin/users', undefined, fin)).status).toBe(403); expect(await w.login('fin', PW)).toBeNull();
    w.close();
  });
  it('kilitlenme: 5 hatalı giriş → 429; doğru parola da kilit süresince reddedilir', async () => {
    const w = await boot(); await w.j('POST', '/admin/accounts', { name: 'lock', password: PW, roles: ['ops'] }, w.L); for (let i = 0; i < 5; i++) expect((await w.j('POST', '/admin/login', { name: 'lock', password: 'yanlis-parola-1' })).status).toBe(401); expect((await w.j('POST', '/admin/login', { name: 'lock', password: PW })).status).toBe(429); w.close();
  });
  it('denetim: değiştiren işlemler ve REDDEDİLEN denemeler kayda geçer; gizli alanlar maskelenir; zincir doğrulanır; kayıt silme yolu yok; audit.read gerekir', async () => {
    const w = await boot(); await w.j('POST', '/admin/accounts', { name: 'sup', password: PW, roles: ['support'] }, w.L); await w.j('POST', '/admin/accounts', { name: 'aud', password: PW, roles: ['auditor'] }, w.L); const sup = (await w.login('sup', PW))!, aud = (await w.login('aud', PW))!;
    await w.j('POST', '/admin/shop-refund', { token: 'abcdefgh-gizli' }, sup); await w.j('POST', '/admin/ban/9', { banned: true }, w.L);
    expect((await w.j('GET', '/admin/admin-audit', undefined, sup)).status).toBe(403); const a: any = await (await w.j('GET', '/admin/admin-audit', undefined, aud)).json(); const denied = a.items.find((x: any) => x.path === '/admin/shop-refund'); expect(denied).toMatchObject({ admin: 'sup', status: 403, perm: 'payments.write' }); expect(JSON.stringify(denied.body)).not.toContain('abcdefgh'); expect(denied.body.token).toBe('[gizli]');
    expect(a.items.find((x: any) => x.path === '/admin/ban/9')).toMatchObject({ admin: 'legacy-token', legacy: true, status: 200 }); expect(a.items.some((x: any) => x.path === '/admin/login' && x.admin === 'sup')).toBe(true);
    expect(await (await w.j('GET', '/admin/admin-audit/verify', undefined, aud)).json()).toMatchObject({ ok: true }); expect((await w.j('DELETE', '/admin/admin-audit', undefined, w.L)).status).toBe(404); w.close();
  });
  it('ADMIN_TOKEN kapatılabilir (adminLegacy=false): yalnız hesaplar girer; me/overview/release-status sır içermez', async () => {
    const w = await boot({ adminLegacy: false }); expect((await w.j('GET', '/admin/users', undefined, w.L)).status).toBe(403);
    const x = await boot(); await x.j('POST', '/admin/accounts', { name: 'own', password: PW, roles: ['owner'] }, x.L); const own = (await x.login('own', PW))!; const rs: any = await (await x.j('GET', '/admin/release-status', undefined, own)).json(); expect(rs).toMatchObject({ fcm: false, billing: false, adsEnabled: false, legacyAdminToken: true }); expect(JSON.stringify(rs)).not.toContain('bootstrap'); const ov: any = await (await x.j('GET', '/admin/overview', undefined, own)).json(); expect(ov.users).toBe(0); expect((await (await x.j('GET', '/admin/me', undefined, own)).json() as any).roles).toEqual(['owner']); w.close(); x.close();
  });
  it('panel arayüzü: tr/en sözlükleri eşit, ekranda kullanılan her çeviri anahtarı tanımlı (anahtar ekrana düşmez), betik sözdizimi geçerli, ham JSON kutusu yok', async () => {
    const { readFileSync } = await import('node:fs'); const h = readFileSync('admin-panel/index.html', 'utf8'); const m = h.match(/const I=\{tr:\{([\s\S]*?)\},\nen:\{([\s\S]*?)\}\};/)!; const keys = (s: string) => new Set([...s.matchAll(/(\w+):'/g)].map((x) => x[1]));
    const tr = keys(m[1]), en = keys(m[2]); expect([...tr].filter((k) => !en.has(k))).toEqual([]); expect([...en].filter((k) => !tr.has(k))).toEqual([]);
    const used = new Set([...h.matchAll(/T\('(\w+)'\)/g)].map((x) => x[1]).concat([...h.matchAll(/data-i="(\w+)"/g)].map((x) => x[1]))); expect([...used].filter((k) => !tr.has(k))).toEqual([]);
    for (const c of ['penalty', 'health', 'fitness', 'morale', 'training', 'stadium', 'scout', 'clan']) expect(tr.has('cat_' + c)).toBe(true); for (const r of Object.keys((await import('../server/src/adminAuth')).ROLES)) expect(tr.has('role_' + r)).toBe(true);
    const js = h.match(/<script>([\s\S]*?)<\/script>/)![1]; expect(() => new Function(js)).not.toThrow(); expect(h).not.toMatch(/<textarea/); expect(h).toMatch(/aria-live/); expect(h).toMatch(/<label>/);
  });
});
