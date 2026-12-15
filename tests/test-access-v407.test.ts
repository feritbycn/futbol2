import { describe, it, expect, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { TestAccess } from '../server/src/testAccess';

const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const store = new MemoryStore(); const clock = { t: Date.UTC(2026, 11, 15, 12) };
const { server } = createApp(store, { jwtSecret: 't', adminToken: 'adm', now: () => clock.t } as any);
await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
const j = async (m: string, p: string, b?: any, h: Record<string, string> = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { s: r.status, d }; };
const adm = { 'x-admin-token': 'adm' }; const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const mk = async () => (await j('POST', '/api/register', { password: 'sifre123' })).d;

describe('Aşama 4: test kullanıcısı / maç bekleme atlama', () => {
  it('yetkisiz oyuncu reddedilir (403); yetki yokken durum aktif değil', async () => {
    const a = await mk(); expect((await j('GET', '/api/me/test-access', undefined, bearer(a.token))).d.active).toBe(false);
    expect((await j('POST', '/api/me/test-access/use', { key: '1:1:a-b' }, bearer(a.token))).s).toBe(403); expect((await j('POST', '/api/me/test-access/use', { key: '' }, bearer(a.token))).s).toBe(400);
    expect((await j('PUT', `/admin/test-access/${a.user.id}`, { reason: 'x' }, bearer(a.token))).s).toBeGreaterThanOrEqual(401); // oyuncu yönetici ucunu kullanamaz
  });
  it('yönetici verir (gerekçe zorunlu) → oyuncu kullanır, aynı maç tekrar sayılmaz; süre dolunca reddedilir; kaldırınca reddedilir', async () => {
    const a = await mk(); const id = a.user.id;
    expect((await j('PUT', `/admin/test-access/${id}`, { to: clock.t + 3600_000 }, adm)).d.err).toBe('reason_required');
    expect((await j('PUT', `/admin/test-access/${id}`, { to: clock.t - 1, reason: 'deneme' }, adm)).d.err).toBe('already_expired');
    const g = await j('PUT', `/admin/test-access/${id}`, { to: clock.t + 3600_000, note: 'QA hesabı', reason: 'sürüm testi' }, adm); expect(g.s).toBe(200); expect(g.d.access).toMatchObject({ enabled: true, skipWait: true, note: 'QA hesabı' });
    expect((await j('GET', '/api/me/test-access', undefined, bearer(a.token))).d).toMatchObject({ active: true, skipWait: true });
    const u1 = await j('POST', '/api/me/test-access/use', { key: '2026:5:1-9' }, bearer(a.token)); expect(u1.d).toEqual({ ok: true, dup: false });
    expect((await j('POST', '/api/me/test-access/use', { key: '2026:5:1-9' }, bearer(a.token))).d).toEqual({ ok: true, dup: true });
    expect((await j('GET', `/admin/test-access/${id}`, undefined, adm)).d.access.uses).toBe(1);
    clock.t += 2 * 3600_000; expect((await j('POST', '/api/me/test-access/use', { key: '2026:6:1-9' }, bearer(a.token))).s).toBe(403); // süre doldu
    clock.t -= 2 * 3600_000;
    expect((await j('DELETE', `/admin/test-access/${id}`, { reason: 'x' }, adm)).d.err).toBe('reason_required');
    expect((await j('DELETE', `/admin/test-access/${id}`, { reason: 'test bitti' }, adm)).s).toBe(200);
    expect((await j('GET', '/api/me/test-access', undefined, bearer(a.token))).d.active).toBe(false); expect((await j('POST', '/api/me/test-access/use', { key: '2026:7:1-9' }, bearer(a.token))).s).toBe(403);
  });
  it('başlangıç tarihi gelmeden aktif değil; yetki hakları hesaba özel', async () => {
    const a = await mk(), b = await mk(); await j('PUT', `/admin/test-access/${a.user.id}`, { from: clock.t + 600_000, reason: 'ileri tarihli' }, adm);
    expect((await j('GET', '/api/me/test-access', undefined, bearer(a.token))).d.active).toBe(false); clock.t += 700_000; expect((await j('GET', '/api/me/test-access', undefined, bearer(a.token))).d.active).toBe(true); expect((await j('GET', '/api/me/test-access', undefined, bearer(b.token))).d.active).toBe(false);
  });
  it('verme/kullanma/reddetme/kaldırma denetim kaydına yazılır; test kariyeri normal sıralamadan ayrılır', async () => {
    const audits: any[] = []; const st = new MemoryStore(); const u = await st.createUser({ username: 'x1', passHash: 'h', guest: false } as any) as any; const t = new TestAccess(st, () => clock.t, (e) => audits.push(e));
    expect((await t.use(u.id, 'm1')).ok).toBe(false); await t.grant(u.id, { reason: 'deneme' }, 'adminA'); expect(await t.isolated(u.id)).toBe(true); await t.use(u.id, 'm1'); await t.revoke(u.id, 'bitti', 'adminA');
    expect(audits.map((a) => a.path)).toEqual(['testaccess.reject', 'testaccess.grant', 'testaccess.use', 'testaccess.revoke']); expect(await t.isolated(u.id)).toBe(true); // kullanıldığı için kalıcı ayrı
    const u2 = await st.createUser({ username: 'x2', passHash: 'h', guest: false } as any) as any; await t.grant(u2.id, { reason: 'deneme' }, 'adminA'); await t.revoke(u2.id, 'hiç kullanılmadı', 'adminA'); expect(await t.isolated(u2.id)).toBe(false);
    expect(rd('server/src/globalRank.ts')).toContain('this.isolate');
  });
  it('istemci: düğme yalnızca yetkiliyken, devam eden maçta devre dışı ve nedeni yazılı; yönetim sekmesi var', () => {
    const c = rd('web-app/src/screens/matchTimeCard.tsx'); expect(c).toContain('ta.active &&'); expect(c).toContain("IN_PROGRESS"); expect(c).toContain('/api/me/test-access/use'); expect(c).toMatch(/Sonraki Maça Geç/); expect(rd('admin-panel/console.html')).toContain("P.test=");
  });
});
