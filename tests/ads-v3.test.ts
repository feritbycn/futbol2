import { describe, it, expect } from 'vitest';
import { generateKeyPairSync, createSign } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { StaticKeys } from '../server/src/ssv';
import { DiscService } from '../server/src/disc';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }); const pem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
const signed = (q: string) => { const sg = createSign('SHA256'); sg.update(q); return `${q}&signature=${sg.sign(privateKey).toString('base64').replace(/\+/g, '-').replace(/\//g, '_')}&key_id=42`; };
const UNIT = 'ca-app-pub-test/77';
const boot = async () => {
  const { server, disc } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm', ssvKeys: new StaticKeys({ '42': pem }), adUnit: UNIT }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = (p: string, b?: any, h: any = {}) => fetch(base + p, { method: b ? 'POST' : 'GET', headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (n: string) => { const r: any = await (await j('/api/register', { username: n, password: 'secret1' })).json(); return { id: r.user.id as number, h: { authorization: `Bearer ${r.token}` } }; };
  const ssv = (nonce: string, tx: string, uid: number, unit = UNIT) => `ad_network=1&ad_unit=${unit}&custom_data=${nonce}&reward_amount=1&reward_item=x&timestamp=1&transaction_id=${tx}&user_id=${uid}`;
  const start = async (u: any, o: any) => (await j('/api/disc/ad/start', o, u.h)).json() as Promise<any>;
  return { j, reg, ssv, start, disc, base, close: () => server.close() };
};
describe('47/64 reklam: sunucu SSV, rezervasyon, limitler', () => {
  it('kapalı bayrak: reklam başlamaz; üretimde istemci commit 403; bayrak açılınca imzalı SSV ödülü tek kez işler (replay, sahte imza, yanlış birim, yanlış kullanıcı)', async () => {
    const w = await boot(); const a = await w.reg('ada'), b = await w.reg('bob');
    expect(await w.start(a, { cat: 'health', pid: 'p1' })).toMatchObject({ error: 'ads_disabled' });
    await fetch(w.base + '/admin/disc-cfg', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-token': 'adm' }, body: JSON.stringify({ adsEnabled: true }) });
    const st = await w.start(a, { cat: 'health', pid: 'p1' }); expect(st.nonce).toMatch(/^d[0-9a-f]{32}$/); expect((await w.j('/api/disc/ad/commit', { nonce: st.nonce }, a.h)).status).toBe(403); // istemci tek başına ödül veremez
    const q = w.ssv(st.nonce, 'TX-1', a.id);
    expect((await w.j('/api/ads/ssv?' + q + '&signature=AAAA&key_id=42')).status).toBe(400); expect((await w.j('/api/ads/ssv?' + signed(q + 'x'))).status).toBe(400); // sahte imza / içerik
    expect((await w.j('/api/ads/ssv?' + signed(w.ssv(st.nonce, 'TX-2', a.id, 'baska-birim')))).status).toBe(400); // yanlış reklam birimi
    expect(((await (await w.j('/api/disc/ad/status?nonce=' + st.nonce, undefined, a.h)).json()) as any).state).toBe('pending'); // doğrulama bekleniyor
    const other = await w.j('/api/ads/ssv?' + signed(w.ssv(st.nonce, 'TX-3', b.id))); expect((await other.json() as any).ok).toBe(false); expect(((await (await w.j('/api/disc/ad/status?nonce=' + st.nonce, undefined, a.h)).json()) as any).state).toBe('pending'); // başkasının kullanıcısıyla ödül yok
    expect((await w.j('/api/ads/ssv?' + signed(q))).status).toBe(200); expect(((await (await w.j('/api/disc/ad/status?nonce=' + st.nonce, undefined, a.h)).json()) as any).state).toBe('done');
    const rep = await w.j('/api/ads/ssv?' + signed(q)); expect(rep.status).toBe(200); expect(((await rep.json()) as any).duplicate).toBe(true); const me: any = await (await w.j('/api/disc/me', undefined, a.h)).json(); expect(me.total).toBe(1); expect(me.cats.health).toBe(1); // replay ikinci hak yemez/ödül vermez
    w.close();
  });
  it('paralel reklam: bekleyen rezervasyonlar da kotayı tutar (sağlık 2); no-fill/iptal hakkı geri verir; tamamlanmış reklam iptal edilemez', async () => {
    const w = await boot(); const a = await w.reg('ada'); await fetch(w.base + '/admin/disc-cfg', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin-token': 'adm' }, body: JSON.stringify({ adsEnabled: true }) });
    const rs: any[] = await Promise.all(Array.from({ length: 6 }, (_, i) => w.start(a, { cat: 'health', pid: `p${i}` }))); expect(rs.filter((r) => r.nonce).length).toBe(2); expect(rs.filter((r) => r.error === 'category_limit').length).toBe(4);
    const [n1, n2] = rs.filter((r) => r.nonce).map((r) => r.nonce); expect((await (await w.j('/api/disc/ad/cancel', { nonce: n1 }, a.h)).json()) as any).toMatchObject({ ok: true, released: true }); // no-fill
    const again = await w.start(a, { cat: 'health', pid: 'p9' }); expect(again.nonce).toBeTruthy(); const me0: any = await (await w.j('/api/disc/me', undefined, a.h)).json(); expect(me0.total).toBe(0); // iptal hak tüketmedi
    await w.j('/api/ads/ssv?' + signed(w.ssv(n2, 'TX-9', a.id))); expect(((await (await w.j('/api/disc/ad/cancel', { nonce: n2 }, a.h)).json()) as any).error).toBe('already_done'); w.close();
  });
  it('genel 10 tavan hesap bazlı: kategoriler dağılsa da 11. reklam başlamaz; ceza reklamı kategori 5; kotalar 5/2/3/2/2/2/2/1', async () => {
    const st = new MemoryStore(); const d = new DiscService(st, () => 1_800_000_000_000); await d.setCfg({ adsEnabled: true }); const c = await d.cfg();
    expect([c.catAdsPerDay, c.limits.health, c.limits.fitness, c.limits.morale, c.limits.training, c.limits.stadium, c.limits.scout, c.limits.clan]).toEqual([5, 2, 3, 2, 2, 2, 2, 1]); expect(c.totalAdsPerDay).toBe(10);
    const cats = ['health', 'health', 'fitness', 'fitness', 'fitness', 'morale', 'morale', 'training', 'training', 'scout', 'scout'] as const; let ok = 0, last: any; let i = 0;
    for (const cat of cats) { const s: any = await d.start(1, { cat, pid: `x${i++}` }); if (s.nonce) { const r: any = await d.commit(1, s.nonce); if (r.ok) ok++; } else last = s; } expect(ok).toBe(10); expect(last).toEqual({ error: 'total_limit' });
  });
  it('gece yarısı (İstanbul): 23:59’da başlayan reklam 00:01’de tamamlanırsa yeni güne yazılır, yeni gün kotası 0’dan başlar ve kota aşılamaz', async () => {
    const T = Date.UTC(2026, 0, 5) - S.TZ_OFFSET_MS; const clock = { t: T + 24 * 3600_000 - 60_000 }; const d = new DiscService(new MemoryStore(), () => clock.t); await d.setCfg({ adsEnabled: true });
    const a: any = await d.start(1, { cat: 'health', pid: 'a' }), b: any = await d.start(1, { cat: 'health', pid: 'b' }); expect((await d.commit(1, a.nonce)) as any).toMatchObject({ ok: true }); expect((await d.me(1)).cats.health).toBe(1);
    clock.t += 120_000; expect((await d.me(1)).cats.health || 0).toBe(0); // yeni gün
    expect((await d.commit(1, b.nonce)) as any).toMatchObject({ ok: true }); expect((await d.me(1)).cats.health).toBe(1); expect((await d.me(1)).total).toBe(1); const c: any = await d.start(1, { cat: 'health', pid: 'c' }); expect(c.nonce).toBeTruthy(); expect(await d.start(1, { cat: 'health', pid: 'd' })).toMatchObject({ error: 'category_limit' }); // c bekliyor + b = 2
  });
  it('rezervasyon süresi dolunca hak tutmaz; süresi dolmuş nonce ödül vermez; bayrak kapatılırsa bekleyen ödül işlenmez', async () => {
    const clock = { t: 1_800_000_000_000 }; const d = new DiscService(new MemoryStore(), () => clock.t); await d.setCfg({ adsEnabled: true }); const a: any = await d.start(1, { cat: 'morale', pid: 'p' }); clock.t += 11 * 60_000;
    expect(await d.commit(1, a.nonce)).toMatchObject({ error: expect.any(String) }); expect((await d.me(1)).total).toBe(0); const b: any = await d.start(1, { cat: 'morale', pid: 'p' }); await d.setCfg({ adsEnabled: false }); expect(await d.commit(1, b.nonce)).toEqual({ error: 'ads_disabled' });
  });
  it('çok adımlı ceza reklamı ilerlemesi sunucuda, ceza ID’sine bağlı; aynı ceza için eşzamanlı ikinci reklam ad_in_progress', async () => {
    const d = new DiscService(new MemoryStore(), () => 1_800_000_000_000); await d.setCfg({ adsEnabled: true }); const o = { cat: 'penalty' as const, pid: 'a', pen: 'a:1', kind: 'redNormal' as const };
    const s1: any = await d.start(1, o); expect(await d.start(1, o)).toEqual({ error: 'ad_in_progress' }); expect(await d.commit(1, s1.nonce)).toMatchObject({ ok: true, reduced: false, progress: 1, need: 3 }); expect((await d.me(1)).progress['a:1']).toBe(1);
  });
});
import { afterEach } from 'vitest';
import * as A from '../web-app/src/game/ads';
describe('47/64 istemci reklam modu', () => {
  afterEach(() => { delete (globalThis as any).__fiEnv; delete (globalThis as any).window; });
  it('üretim derlemesi (DEV kapalı, native eklenti yok): reklam KAPALI, 5 sn test sayacı ve ödül yok', async () => {
    (globalThis as any).__fiEnv = { DEV: false, VITE_ADS_TEST: '' }; expect(A.adMode()).toBe('off'); expect(await A.playAd({ cat: 'health', pid: 'p' })).toEqual({ ok: false, err: 'ads_unavailable' }); expect(A.adUiStore.get()).toBeNull();
  });
  it('native eklenti varken misafir cihaz saatiyle gerçek ödül almaz (guest_no_reward); test modunda ödül açıkça doğrulanmamış işaretli', async () => {
    (globalThis as any).window = { Capacitor: { Plugins: { AdMob: {} } } }; (globalThis as any).__fiEnv = { DEV: false }; expect(A.adMode()).toBe('native'); expect(await A.playAd({ cat: 'fitness', pid: 'p' })).toEqual({ ok: false, err: 'guest_no_reward' });
    delete (globalThis as any).window; (globalThis as any).__fiEnv = { DEV: true }; expect(A.adMode()).toBe('test'); expect(await A.playAd({ cat: 'fitness', pid: 'p' }, { testMs: 0 })).toEqual({ ok: true, mode: 'test', verified: false });
  });
});
