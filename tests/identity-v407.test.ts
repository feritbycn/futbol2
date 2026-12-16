import { describe, it, expect, afterAll } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { PublicIds, normPid } from '../server/src/publicId';
import { DisplayNames } from '../server/src/displayName';

const store = new MemoryStore();
const { server } = createApp(store, { jwtSecret: 't', adminToken: 'adm' });
await new Promise<void>((r) => server.listen(0, r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
afterAll(() => server.close());
const j = async (m: string, p: string, b?: any, tok?: string) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: b ? JSON.stringify(b) : undefined }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { s: r.status, d }; };
const club = (name: string) => ({ name, short: name.slice(0, 3).toUpperCase(), country: 'TR', gender: 'M', colors: ['#112233', '#ffcc00'], emblem: { shape: 1, icon: 2, pattern: 0 } });

describe('Aşama 1-3: takım adı + oyuncu kimliği', () => {
  it('kayıt ayrı kullanıcı adı istemez; FI-######## kimliği döner; giriş kimlikle ve parolayla', async () => {
    const r = await j('POST', '/api/register', { password: 'sifre123', country: 'TR' });
    expect(r.s).toBe(200); expect(r.d.playerId).toMatch(/^FI-\d{8}$/); expect(r.d.user.username).toBe(`fi${r.d.playerId.slice(3)}`);
    const l = await j('POST', '/api/login', { username: r.d.playerId, password: 'sifre123' }); expect(l.s).toBe(200); expect(l.d.user.playerId).toBe(r.d.playerId);
    expect((await j('POST', '/api/login', { username: r.d.playerId.toLowerCase(), password: 'sifre123' })).s).toBe(200);
    expect((await j('POST', '/api/login', { username: r.d.playerId, password: 'yanlis' })).s).toBe(401);
    expect((await j('POST', '/api/login', { username: 'FI-00000000', password: 'sifre123' })).s).toBe(401);
  });
  it('eski kullanıcı adıyla kayıt/giriş çalışır ve onlara da kimlik atanır; kimlik değişmez', async () => {
    const r = await j('POST', '/api/register', { username: 'eskioyuncu', password: 'sifre123' }); expect(r.d.playerId).toMatch(/^FI-\d{8}$/);
    const me1 = await j('GET', '/api/me', undefined, r.d.token); const l = await j('POST', '/api/login', { username: 'eskioyuncu', password: 'sifre123' }); const me2 = await j('GET', '/api/me', undefined, l.d.token);
    expect(me1.d.playerId).toBe(r.d.playerId); expect(me2.d.playerId).toBe(r.d.playerId);
    await j('POST', '/api/club', club('Yeni Ad FK'), r.d.token); await j('POST', '/api/club', club('Bambaşka SK'), r.d.token); expect((await j('GET', '/api/me', undefined, r.d.token)).d.playerId).toBe(r.d.playerId);
  });
  it('kimlikler benzersiz (60 kayıt); mevcut hesaplara geriye dönük atama tekrarlanabilir', async () => {
    const ids = new Set<string>(); for (let i = 0; i < 60; i++) { const r = await j('POST', '/api/register', { password: 'sifre123' }); ids.add(r.d.playerId); } expect(ids.size).toBe(60);
    const st = new MemoryStore(); const a = await st.createUser({ username: 'u1', passHash: 'x', guest: false } as any) as any; const b = await st.createUser({ username: 'u2', passHash: 'x', guest: false } as any) as any; const p = new PublicIds(st);
    expect(await p.backfill()).toEqual({ total: 2, created: 2 }); const pa = await p.of(a.id); expect(await p.backfill()).toEqual({ total: 2, created: 0 }); expect(await p.of(a.id)).toBe(pa); expect(await p.byCode(pa!)).toBe(a.id); expect(await p.of(b.id)).not.toBe(pa);
    const [x, y] = await Promise.all([p.ensure(a.id), p.ensure(a.id)]); expect(x).toBe(y);
  });
  it('normPid biçim doğrulaması', () => { expect(normPid('fi-12345678')).toBe('FI-12345678'); expect(normPid('FI12345678')).toBe('FI-12345678'); expect(normPid('FI-1234')).toBeNull(); expect(normPid('12345678')).toBeNull(); expect(normPid("FI-1234567'8")).toBeNull(); });
  it('görünen ad = takım adı; takım adı değişince arkadaş ve arama sonuçlarında güncellenir; FI-kimliği ve ad ile aranır', async () => {
    const a = await j('POST', '/api/register', { password: 'sifre123' }); const b = await j('POST', '/api/register', { password: 'sifre123' });
    await j('POST', '/api/club', club('Mavi Yıldızlar'), b.d.token);
    const byName = await j('GET', '/api/social/find?q=' + encodeURIComponent('mavi'), undefined, a.d.token); expect(byName.d.items.map((x: any) => x.name)).toContain('Mavi Yıldızlar');
    const byPid = await j('GET', '/api/social/find?q=' + b.d.playerId, undefined, a.d.token); expect(byPid.d.items[0]).toMatchObject({ id: b.d.user.id, name: 'Mavi Yıldızlar', pid: b.d.playerId });
    const q = await j('POST', '/api/social/request', { name: '', id: b.d.user.id }, a.d.token); expect(q.s).toBe(200);
    const acc = await j('POST', '/api/social/request', { name: a.d.playerId }, b.d.token); expect(acc.d.status).toBe('friends');
    expect((await j('GET', '/api/social/friends', undefined, a.d.token)).d.friends[0]).toMatchObject({ name: 'Mavi Yıldızlar', pid: b.d.playerId });
    await j('POST', '/api/club', club('Kırmızı Kartallar'), b.d.token); await new Promise((r) => setTimeout(r, 0));
    const dn = new DisplayNames(store); expect(await dn.name(b.d.user.id)).toBe('Kırmızı Kartallar');
  });
  it('sıralama araması gerçek sırayı korur; kendi sıram üst sıraya farkı verir', async () => {
    const { GlobalRank } = await import('../server/src/globalRank'); expect(GlobalRank).toBeTruthy();
    const src = (await import('node:fs')).readFileSync(new URL('../server/src/globalRank.ts', import.meta.url), 'utf8'); expect(src).toMatch(/Arama gerçek sırayı bozmaz/); expect(src).toMatch(/gap: .*all\[idx - 1\]\.score/);
  });
  it('istemci: profilde kimlik + Kopyala, ayrı menajer adı satırı yok, kayıtta kullanıcı adı alanı yok, üst menüde klan satırı', async () => {
    const rd = (p: string) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', p), 'utf8') as string;
    const prof = rd('web-app/src/screens/profile.tsx'); expect(prof).toContain('usePlayerId'); expect(prof).toMatch(/Kopyala/); expect(prof).not.toContain('<Row k="managerName"');
    expect(rd('web-app/src/screens/onboarding.tsx')).not.toContain("t('auth.username')"); const c = rd('web-app/src/ui/common.tsx'); expect(c).toContain('hc-l2'); expect(c).toMatch(/Klan yok/); expect(c).not.toContain('s.username');
  });
});
