import { describe, it, expect, afterAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
const store = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 't', adminToken: 'adm' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
const j = async (m: string, p: string, b?: any, h: Record<string, string> = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: (await r.json().catch(() => null)) as any }; };
const club = (name: string) => ({ name, short: 'TST', country: 'TR', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 } });
const reg = async (n: string) => { const u = (await j('POST', '/api/register', { username: n, password: 'sifre123' })).d; return { id: u.user.id, h: { authorization: `Bearer ${u.token}` } }; };
describe('V4.3.259 takım adı çakışması', () => {
  it('oturum yokken de ad denetlenir; sahibi açıklanmaz', async () => {
    const a = await reg('AdSahibi'); expect((await j('POST', '/api/club', club('Kartal Yuvası'), a.h)).d).toEqual({ ok: true, name: 'Kartal Yuvası' });
    const r = await j('POST', '/api/clubname/precheck', { value: 'KARTAL  yuvası' }); expect(r.s).toBe(200); expect(r.d.state).toBe('taken'); expect(r.d.suggestions.length).toBeGreaterThan(0); expect(JSON.stringify(r.d)).not.toMatch(/uid|AdSahibi/); expect((await j('POST', '/api/clubname/precheck', { value: 'Bomboş Ad' })).d.state).toBe('ok'); expect((await j('POST', '/api/clubname/precheck', { value: 'ab' })).d.state).toBe('invalid');
  });
  it('çakışan oyuncu: kayıt açılmaz → yeni adla ücretsiz tamamlanır, başlangıç bakiyesi bir kez verilir, eski adın sahibi etkilenmez', async () => {
    const b = await reg('Cakisan1'); const r = await j('POST', '/api/club', club('Kartal Yuvası'), b.h); expect(r).toMatchObject({ s: 409, d: { error: 'club_name_taken' } }); expect(await store.clubOf(b.id)).toBeUndefined(); const t0 = JSON.stringify(await store.kvGet(`trust:${b.id}`));
    expect((await j('POST', '/api/club', club('Doğan Yuvası'), b.h)).d).toEqual({ ok: true, name: 'Doğan Yuvası' }); expect((await store.clubOf(b.id))!.name).toBe('Doğan Yuvası'); const { getTrust } = await import('../server/src/trust'); const g1 = JSON.stringify(await getTrust(store, b.id)); expect(g1).not.toBe(t0); await j('POST', '/api/club', club('Doğan Yuvası'), b.h); expect(JSON.stringify(await getTrust(store, b.id))).toBe(g1); expect((await j('POST', '/api/clubname/precheck', { value: 'Kartal Yuvası' })).d.state).toBe('taken');
    await new Promise((x) => setTimeout(x, 80)); const L = (await j('GET', `/admin/ops/logs?uid=${b.id}`, undefined, { 'x-admin-token': 'adm' })).d; const row = L.rows.find((x: any) => x.ex.tech?.status === 409); expect(row.ex.note).toBe('Takım adı başka bir oyuncuda ya da oyunun takımlarında var');
  });
  it('eski kayıt (neden kodu yok) da açıklanır; bilinmeyen kod uydurulmaz', async () => { const { explainPlayerApi: e } = await import('../server/src/logExplain'); const x = (o: any) => e({ at: 1, m: 'POST', ...o }, 1).note; expect(x({ path: '/api/club', status: 409 })).toContain('Takım adı başka'); expect(x({ path: '/api/gm/buy', status: 409 })).toBe('Çakışma (409); gerçek neden kaydedilmemiş'); expect(x({ path: '/api/gm/buy', status: 400, meta: { err: 'xyz_1' } })).toBe('Neden kodu: xyz_1'); });
  it('telefon: oturum yoksa sunucuya sorar, bağlantı yoksa takım kurmayı engellemez; boş ad kabul edilmez', async () => {
    const m: Record<string, string> = { }; vi.stubGlobal('localStorage', { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => { m[k] = v; }, removeItem: (k: string) => { delete m[k]; } }); const P = await import('../web-app/src/game/profileFees'); vi.stubGlobal('fetch', async () => { throw new Error('yok'); }); expect((await P.checkClubName('Kartal Yuvası')).state).toBe('idle'); vi.unstubAllGlobals();
    const o = readFileSync(new URL('../web-app/src/screens/onboarding.tsx', import.meta.url), 'utf8'); const c = o.slice(o.indexOf('export function ClubCreate')); expect(c).not.toContain("|| 'Yeni FK';"); expect(c).toContain('!cn.ok || !name.trim()}'); expect(P.checkClubName.toString()).toContain('precheck');
  });
});
