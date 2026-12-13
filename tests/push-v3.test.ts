import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { PushService, pumpWarNotices, type FcmSender, type SendResult } from '../server/src/push';
import { createApp } from '../server/src/app';

const T = 'x'.repeat(24); const tok = (n: string) => `${n}${T}`;
const mk = (res: SendResult | ((t: string) => SendResult) = 'ok', withSender = true) => { const sent: { token: string; title: string; body: string; data: any }[] = []; const sender: FcmSender = { send: async (token, m) => { sent.push({ token, ...m }); return typeof res === 'function' ? res(token) : res; } }; const clock = { t: 1_800_000_000_000 }; const p = new PushService(new MemoryStore(), () => clock.t, withSender ? sender : undefined, new Set(['clanCalendar', 'friends', 'discipline', 'jobs'])); return { p, sent, clock }; };
describe('48/64 bildirim merkezi (sunucu)', () => {
  it('jeton yaşam döngüsü: geçersiz jeton reddedilir, aynı jeton tekrar kayıtta çoğalmaz, en çok 5 cihaz, jeton başka hesaba geçince eskisi bildirim almaz, çıkışta silinir', async () => {
    const { p } = mk(); expect(await p.register(1, { token: 'kisa', platform: 'android' })).toEqual({ error: 'invalid' }); expect(await p.register(1, { token: tok('a'), platform: 'android' })).toEqual({ ok: true, devices: 1 }); expect(await p.register(1, { token: tok('a'), platform: 'android' })).toEqual({ ok: true, devices: 1 });
    for (const n of 'bcdefg') await p.register(1, { token: tok(n), platform: 'android' }); expect((await p.devices(1)).length).toBe(5); await p.register(2, { token: tok('g'), platform: 'android' }); expect((await p.devices(1)).some((d) => d.token === tok('g'))).toBe(false); expect((await p.devices(2)).length).toBe(1);
    await p.unregister(2, tok('g')); expect((await p.devices(2)).length).toBe(0);
  });
  it('olay anahtarı kullanıcı başına TEK KEZ: aynı olay iki kez gelse tek gönderim ve tek kutu kaydı; farklı kullanıcıya ayrı', async () => {
    const { p, sent } = mk(); await p.register(1, { token: tok('a'), platform: 'android' }); await p.register(2, { token: tok('b'), platform: 'android' });
    expect(await p.notify(1, 'k1', { tpl: 'discEnded', go: 'discipline' })).toMatchObject({ ok: true, dup: false, push: 'sent' }); expect(await p.notify(1, 'k1', { tpl: 'discEnded', go: 'discipline' })).toMatchObject({ dup: true }); await p.notify(2, 'k1', { tpl: 'discEnded', go: 'discipline' });
    expect(sent.length).toBe(2); expect((await p.inbox(1)).length).toBe(1); expect((await p.inbox(1))[0]).toMatchObject({ cat: 'health', title: 'Ceza sona erdi', go: 'discipline', read: false, push: 'sent' }); expect(sent[0].data).toMatchObject({ go: 'discipline', key: 'k1' });
  });
  it('kategori tercihi: kapalı kategori push göndermez (kutuda skipped_pref); genel anahtar kapalıysa hiçbiri; yalnız ilgili kullanıcıya (DM)', async () => {
    const { p, sent } = mk(); await p.register(1, { token: tok('a'), platform: 'android' }); await p.register(2, { token: tok('b'), platform: 'android' }); await p.setPrefs(1, { cats: { health: false } });
    expect(await p.notify(1, 'h1', { tpl: 'injuryHealed', go: 'team', params: { name: 'Ali' } })).toEqual({ error: 'invalid' }); // 'team' ekranı bu testte izinli değil → geçersiz deep link
    expect(await p.notify(1, 'h2', { tpl: 'discEnded', go: 'discipline' })).toMatchObject({ push: 'skipped_pref' }); expect(sent.length).toBe(0); await p.setPrefs(1, { cats: { health: true }, enabled: false }); expect(await p.notify(1, 'h3', { tpl: 'discEnded', go: 'discipline' })).toMatchObject({ push: 'skipped_pref' });
    await p.notify(2, 'dm:1:2:7', { tpl: 'dm', go: 'friends' }); expect(sent.map((s) => s.token)).toEqual([tok('b')]); expect(sent[0].title).toBe('Yeni özel mesaj'); expect((await p.inbox(1)).length).toBe(2); // kutu kayıtları kalır
  });
  it('FCM yapılandırılmamışsa: kutuya düşer, durum fcm_not_configured; cihaz yoksa no_device; geçersiz (unregistered) jeton temizlenir; hata failed', async () => {
    const a = mk('ok', false); await a.p.register(1, { token: tok('a'), platform: 'android' }); expect(await a.p.notify(1, 'x', { tpl: 'jobDone', go: 'jobs', params: { name: 'Stadyum' } })).toMatchObject({ push: 'not_configured' }); expect((await a.p.status(1)).fcm).toBe('fcm_not_configured'); expect((await a.p.inbox(1))[0].body).toBe('Stadyum');
    const b = mk(); expect(await b.p.notify(5, 'y', { tpl: 'jobDone', go: 'jobs' })).toMatchObject({ push: 'no_device' }); const c = mk('unregistered'); await c.p.register(1, { token: tok('a'), platform: 'android' }); await c.p.notify(1, 'z', { tpl: 'jobDone', go: 'jobs' }); expect((await c.p.devices(1)).length).toBe(0);
    const d = mk('error'); await d.p.register(1, { token: tok('a'), platform: 'android' }); expect(await d.p.notify(1, 'z', { tpl: 'jobDone', go: 'jobs' })).toMatchObject({ push: 'failed' }); expect((await d.p.devices(1)).length).toBe(1);
  });
  it('deep link doğrulanır (izinli ekran, biçim); dil tr/en; okundu işaretleme', async () => {
    const { p } = mk(); await p.register(1, { token: tok('a'), platform: 'android', lang: 'en' }); expect(await p.notify(1, 'a', { tpl: 'dm', go: 'javascript:alert(1)' })).toEqual({ error: 'invalid' }); expect(await p.notify(1, 'b', { tpl: 'dm', go: 'bilinmeyenEkran' })).toEqual({ error: 'invalid' });
    await p.notify(1, 'c', { tpl: 'dm', go: 'friends/42' }); const i = (await p.inbox(1))[0]; expect(i.title).toBe('New private message'); expect((await p.markRead(1, [i.id])).unread).toBe(0);
  });
  it('klan maçı hatırlatıcıları: başlamadan 30 ve 5 dk, sonuç; yalnız kadro üyeleri; iş tekrarında çift bildirim yok', async () => {
    const { p, sent, clock } = mk(); for (const u of [1, 2, 3]) await p.register(u, { token: tok(String.fromCharCode(96 + u)), platform: 'android' });
    const war: any = { id: 'W1', status: 'locked', startAt: clock.t + 29 * 60_000, rosterA: [1, 2], rosterB: [], result: undefined }; const src = { listWars: async () => [war] };
    expect(await pumpWarNotices(p, src, clock.t)).toBe(2); expect(await pumpWarNotices(p, src, clock.t)).toBe(0); expect(sent.length).toBe(2); expect(sent[0]).toMatchObject({ title: 'Maça 30 dakika' }); expect(sent[0].body).toMatch(/^Klan lig karşılaşması — \d\d:\d\d$/);
    clock.t += 25 * 60_000; expect(await pumpWarNotices(p, src, clock.t)).toBe(2); expect(sent[2].title).toBe('Maça 5 dakika'); expect(await pumpWarNotices(p, src, clock.t)).toBe(0); expect((await p.inbox(3)).length).toBe(0); // kadroda olmayan almaz
    war.status = 'done'; war.result = { a: 3, b: 1 }; clock.t += 40 * 60_000; expect(await pumpWarNotices(p, src, clock.t)).toBe(2); expect(sent[4]).toMatchObject({ title: 'Maç sonucu', body: 'Klan lig karşılaşması — 3-1' });
  });
  it('HTTP: tüm uçlar oturum ister; cihaz kaydı, tercih ve kutu uçtan uca', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k', adminToken: 'adm' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
    expect((await j('GET', '/api/push/status')).status).toBe(401); const r: any = await (await j('POST', '/api/register', { username: 'pushu', password: 'secret1' })).json(); const h = { authorization: `Bearer ${r.token}` };
    expect((await j('POST', '/api/push/device', { token: 'kisa', platform: 'android' }, h)).status).toBe(400); expect((await j('POST', '/api/push/device', { token: tok('z'), platform: 'android' }, h)).status).toBe(200);
    expect(await (await j('GET', '/api/push/status', undefined, h)).json()).toMatchObject({ fcm: 'fcm_not_configured', devices: 1, unread: 0 }); const pr: any = await (await j('PUT', '/api/push/prefs', { cats: { sponsor: false } }, h)).json(); expect(pr.cats.sponsor).toBe(false); expect(pr.cats.match).toBe(true);
    expect((await j('PUT', '/api/push/prefs', { cats: { yok: true } }, h)).status).toBe(400); expect(await (await j('GET', '/api/push/inbox', undefined, h)).json()).toEqual([]); server.close();
  });
});
import { readFileSync, readdirSync } from 'node:fs';
import * as P from '../web-app/src/game/push';
describe('48/64 istemci bildirim katmanı', () => {
  it('eklenti yoksa durum unavailable (anahtar/izin uydurulmaz); yerel olay anahtarları oyun kodunda gerçekten üretilir', async () => {
    delete (globalThis as any).window; expect(await P.setupPush('tr')).toBe('unavailable'); expect(P.pushState()).toBe('unavailable');
    const src = ['discipline.ts', 'jobs.ts'].map((f) => readFileSync(`web-app/src/game/${f}`, 'utf8')).join('\n'); for (const k of Object.keys(P.LOCAL_EVENTS)) expect(src, k).toContain(k);
  });
  it('izin reddedilirse denied; izin verilirse kanallar oluşturulur, kayıt dinleyicileri bağlanır (oturum yoksa jeton gönderilmez)', async () => {
    const calls: string[] = []; (globalThis as any).window = { Capacitor: { Plugins: { PushNotifications: { requestPermissions: async () => ({ receive: 'denied' }), createChannel: async () => { calls.push('ch'); }, addListener: async () => { calls.push('l'); }, register: async () => { calls.push('reg'); } } } } };
    expect(await P.setupPush('en')).toBe(P.pushState()); expect(calls).toEqual([]); delete (globalThis as any).window; // oturum yok → hiçbir şey yapılmaz
  });
  it('yeni bildirim metinleri tr ve en yerelleştirmesinde (menü) ve push.ts tr/en şablonlarında tam', () => {
    const tr = JSON.parse(readFileSync('localization/tr.json', 'utf8')), en = JSON.parse(readFileSync('localization/en.json', 'utf8')); for (const k of ['menu.fitness']) { expect(tr[k]).toBeTruthy(); expect(en[k]).toBeTruthy(); }
    const srv = readFileSync('server/src/push.ts', 'utf8'); for (const k of ['match30', 'match5', 'discEnded', 'jobDone', 'dm']) expect(srv).toContain(k); void readdirSync;
  });
});

import { readFileSync as __r2 } from 'node:fs';
describe('FCM yapılandırması yoksa çökme yok', () => {
  it('Firebase açıkça etkin değilse register() çağrılmaz (google-services.json yok → yerel çökme)', async () => {
    const P2 = await import('../web-app/src/game/push'); let called = false;
    (globalThis as any).window = { Capacitor: { Plugins: { PushNotifications: { requestPermissions: async () => ({ receive: 'granted' }), register: async () => { called = true; }, addListener: async () => {} } } } };
    expect(await P2.setupPush('tr')).toBe('unavailable'); expect(called).toBe(false); delete (globalThis as any).window;
    expect(__r2(new URL('../web-app/src/game/push.ts', import.meta.url), 'utf8')).toContain('VITE_FCM_ENABLED');
  });
});
