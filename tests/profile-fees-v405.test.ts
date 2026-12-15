import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { ProfileCfg, DEFAULT_PRICES } from '../server/src/profileCfg';

describe('V4.0.5 profil ücretleri (sunucu)', () => {
  it('varsayılan ücretler; admin güncellemesi doğrulanır, gerekçe ister, sürümü artırır, denetim kaydı yazar; negatif/aşırı/kesirli reddedilir; sıfır ücretsiz', async () => {
    const pc = new ProfileCfg(new MemoryStore() as any, () => 1_800_000_000_000); expect(await pc.prices()).toMatchObject({ managerName: 50000, avatar: 25000, clubName: 100000, teamLogo: 25000, version: 1, firstAvatarFree: true });
    expect((await pc.setPrices({ managerName: 1 }, 'a', '')).ok).toBe(false); expect((await pc.setPrices({ managerName: -1 }, 'a', 'neden')).ok).toBe(false); expect((await pc.setPrices({ clubName: 1.5 }, 'a', 'neden')).ok).toBe(false); expect((await pc.setPrices({ avatar: 1e12 }, 'a', 'neden')).ok).toBe(false);
    const r: any = await pc.setPrices({ managerName: 0, clubName: 120000 }, 'admin1', 'kampanya'); expect(r.ok).toBe(true); expect(r.prices).toMatchObject({ managerName: 0, clubName: 120000, avatar: 25000, version: 2 }); expect((await pc.audit())[0]).toMatchObject({ actor: 'admin1', reason: 'kampanya' });
    const same: any = await pc.setPrices({ managerName: 0 }, 'admin1', 'aynı'); expect(same.prices.version).toBe(2); // değişiklik yok → sürüm artmaz
  });
  it('ad değişimi: ücreti sunucu belirler; eski fiyat sürümü reddedilir; aynı opId iki kez işlenmez; aynı değer değişiklik değil; çakışma/biçim/yasak kelime reddedilir; başarısızlık bir şey değiştirmez', async () => {
    const st: any = new MemoryStore(); const pc = new ProfileCfg(st, () => 1_800_000_000_000); const a = (await st.createUser({ username: 'Ahmet', passHash: 'x', guest: false })) as any; const b = (await st.createUser({ username: 'Mehmet', passHash: 'x', guest: false })) as any;
    const v = (await pc.prices()).version; const base = { kind: 'managerName' as const, from: 'Ahmet', priceVersion: v };
    expect(await pc.change(a.id, { ...base, to: 'mehmet', opId: 'o1' })).toMatchObject({ ok: false, err: 'username_taken' }); expect((await st.byId(a.id)).username).toBe('Ahmet');
    expect(await pc.change(a.id, { ...base, to: 'a!', opId: 'o2' })).toMatchObject({ ok: false, err: 'bad_format' }); expect(await pc.change(a.id, { ...base, to: 'Ahmet', opId: 'o3' })).toMatchObject({ ok: false, err: 'same_value' });
    expect(await pc.change(a.id, { ...base, priceVersion: v - 1 || 99, to: 'Yeniad', opId: 'o4' })).toMatchObject({ ok: false, err: 'price_changed', prices: { managerName: 50000 } });
    const ok: any = await pc.change(a.id, { ...base, to: 'Yeni_Ad', opId: 'o5', balBefore: 200000 }); expect(ok).toMatchObject({ ok: true, price: 50000, free: false }); expect((await st.byId(a.id)).username).toBe('Yeni_Ad'); expect((await st.byId(a.id)).id).toBe(a.id);
    const again: any = await pc.change(a.id, { ...base, from: 'Yeni_Ad', to: 'Yeni_Ad2', opId: 'o5' }); expect(again).toMatchObject({ ok: true, replay: true, id: ok.id }); expect((await st.byId(a.id)).username).toBe('Yeni_Ad'); // aynı opId: ikinci uygulama yok
    const log = await pc.log(); expect(log.length).toBe(1); expect(log[0]).toMatchObject({ uid: a.id, kind: 'managerName', from: 'Ahmet', to: 'Yeni_Ad', price: 50000, balBefore: 200000, balAfter: 150000 }); expect((await pc.history(a.id)).length).toBe(1); expect((await pc.history(b.id)).length).toBe(0);
    await pc.setPrices({ managerName: 0 }, 'x', 'ücretsiz'); const v2 = (await pc.prices()).version; expect(await pc.change(a.id, { kind: 'managerName', from: 'Yeni_Ad', to: 'Ucretsiz1', opId: 'o6', priceVersion: v2 })).toMatchObject({ ok: true, price: 0 });
  });
  it('ilk avatar/logo seçimi yalnız first=true ve ayar açıkken ücretsiz; sonraki ücretli; ayar kapalıysa ilk seçim de ücretli', async () => {
    const st: any = new MemoryStore(); const pc = new ProfileCfg(st); const u = (await st.createUser({ username: 'Ali', passHash: 'x', guest: false })) as any; let v = (await pc.prices()).version;
    expect(await pc.change(u.id, { kind: 'avatar', to: 'lion', opId: 'a', priceVersion: v, first: true })).toMatchObject({ ok: true, price: 0, free: true }); expect(await pc.change(u.id, { kind: 'avatar', to: 'wolf', opId: 'b', priceVersion: v })).toMatchObject({ ok: true, price: 25000, free: false });
    await pc.setPrices({ firstLogoFree: false }, 'a', 'kapat'); v = (await pc.prices()).version; expect(await pc.change(u.id, { kind: 'teamLogo', to: '05', opId: 'c', priceVersion: v, first: true })).toMatchObject({ price: 25000, free: false }); expect(await pc.change(u.id, { kind: 'teamLogo', to: '../x', opId: 'd', priceVersion: v })).toMatchObject({ ok: false });
  });
  it('HTTP: fiyatlar herkese açık; admin yetkisiz reddedilir; değişim kimlik ister; fiyat değişince 409 ve yeni fiyat; ad değişince eski giriş kapanır yeni ad açılır', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); const A = { 'x-admin-token': 'bootstrap-token' };
    const pr: any = await (await j('GET', '/api/profile/prices')).json(); expect(pr.prices.managerName).toBe(DEFAULT_PRICES.managerName); expect((await j('PUT', '/admin/profile/prices', { managerName: 1, reason: 'x1x' })).status).toBe(401); expect((await j('POST', '/api/profile/change', {})).status).toBe(401);
    const u: any = await (await j('POST', '/api/register', { username: 'Pf1', password: 'secret1' })).json(); const h = { authorization: `Bearer ${u.token}` };
    const up: any = await (await j('PUT', '/admin/profile/prices', { managerName: 70000, reason: 'ayar' }, A)).json(); expect(up.prices.version).toBe(2);
    const old = await j('POST', '/api/profile/change', { kind: 'managerName', to: 'Pf1Yeni', opId: 'x1', priceVersion: 1 }, h); expect(old.status).toBe(409); expect(((await old.json()) as any).prices.managerName).toBe(70000);
    const ok: any = await (await j('POST', '/api/profile/change', { kind: 'managerName', to: 'Pf1Yeni', from: 'Pf1', opId: 'x2', priceVersion: 2, balBefore: 500000 }, h)).json(); expect(ok).toMatchObject({ ok: true, price: 70000 });
    expect((await j('POST', '/api/login', { username: 'Pf1', password: 'secret1' })).status).toBeGreaterThanOrEqual(400); expect((await j('POST', '/api/login', { username: 'Pf1Yeni', password: 'secret1' })).status).toBe(200);
    const lg: any = await (await j('GET', '/admin/profile/log', undefined, A)).json(); expect(lg.items[0]).toMatchObject({ kind: 'managerName', price: 70000, from: 'Pf1', to: 'Pf1Yeni' }); const hs: any = await (await j('GET', '/api/profile/history', undefined, h)).json(); expect(hs.items.length).toBe(1);
    server.close();
  });
});
