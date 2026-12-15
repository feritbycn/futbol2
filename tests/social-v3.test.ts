import { describe, it, expect, afterAll } from 'vitest';
import { AddressInfo } from 'node:net';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
import { SocialService } from '../server/src/social';

const T0 = Date.UTC(2026, 0, 5, 12);
async function world() {
  const st = new MemoryStore(); const clock = { t: T0 }; const clans = new ClanService(st, () => clock.t); const emitted: any[] = []; const soc = new SocialService(st, clans, () => clock.t, (u, ev, p) => emitted.push({ u, ev, p }), async (a, b) => ({ score: [2, 1] }));
  const mk = async (n: string) => (await st.createUser({ username: n, passHash: 'x', guest: false }) as any).id as number; const [A, B, C, D] = [await mk('Ali'), await mk('Burak'), await mk('Cem'), await mk('Deniz')];
  return { st, clock, clans, soc, emitted, A, B, C, D };
}
const befriend = async (w: Awaited<ReturnType<typeof world>>, a: number, b: number, bn: string) => { expect(await w.soc.request(a, bn)).toMatchObject({ ok: true, status: 'sent' }); expect(await w.soc.respond(b, a, true)).toEqual({ ok: true }); };
describe('38/64 arkadaşlar ve mesajlar (servis)', () => {
  it('istek: kendine/olmayan/engelli/tekrar reddedilir; karşılıklı istek otomatik arkadaş; kabul iki tarafı bağlar, red temizler', async () => {
    const w = await world(); expect(await w.soc.request(w.A, 'Ali')).toEqual({ error: 'self' }); expect(await w.soc.request(w.A, 'yok')).toEqual({ error: 'not_found' }); expect(await w.soc.request(w.A, 'burak')).toMatchObject({ status: 'sent' }); expect(await w.soc.request(w.A, 'Burak')).toEqual({ error: 'pending' });
    expect((await w.soc.list(w.B)).requests.map((r) => r.name)).toEqual(['Ali']); expect(await w.soc.respond(w.B, w.A, false)).toEqual({ ok: true }); expect((await w.soc.list(w.B)).requests.length).toBe(0); expect((await w.soc.list(w.A)).sent.length).toBe(0);
    await w.soc.request(w.A, 'Burak'); expect(await w.soc.request(w.B, 'Ali')).toMatchObject({ ok: true, status: 'friends' }); expect((await w.soc.list(w.A)).friends.map((f) => f.name)).toEqual(['Burak']); expect((await w.soc.list(w.B)).friends.map((f) => f.name)).toEqual(['Ali']); expect(await w.soc.request(w.A, 'Burak')).toEqual({ error: 'already_friends' });
    expect(await w.soc.respond(w.C, w.A, true)).toEqual({ error: 'no_request' });
  });
  it('engel: arkadaşlık ve istekler kalkar, iki yönde DM/istek kapanır; engeli kaldırınca yeniden istek mümkün', async () => {
    const w = await world(); await befriend(w, w.A, w.B, 'Burak'); expect(await w.soc.block(w.A, w.B)).toEqual({ ok: true }); expect((await w.soc.list(w.A)).friends.length).toBe(0); expect((await w.soc.list(w.B)).friends.length).toBe(0);
    expect(await w.soc.send(w.A, w.B, 'selam')).toMatchObject({ error: expect.stringMatching(/blocked|not_friends/) }); expect(await w.soc.request(w.B, 'Ali')).toEqual({ error: 'blocked' }); expect(await w.soc.request(w.A, 'Burak')).toEqual({ error: 'blocked' });
    await w.soc.unblock(w.A, w.B); expect(await w.soc.request(w.B, 'Ali')).toMatchObject({ ok: true, status: 'sent' });
  });
  it('DM yalnız iki alıcı: arkadaş olmayana gitmez; üçüncü kişi konuşmayı göremez; kapalı DM/susturma/oran sınırı; okundu işareti', async () => {
    const w = await world(); await befriend(w, w.A, w.B, 'Burak'); expect(await w.soc.send(w.A, w.C, 'merhaba')).toEqual({ error: 'not_friends' }); expect(await w.soc.send(w.A, w.B, '   ')).toEqual({ error: 'empty' });
    const r = await w.soc.send(w.A, w.B, 'selam Burak'); expect(r).toMatchObject({ ok: true }); const ev = w.emitted.filter((e) => e.ev === 'dm'); expect(ev.length).toBe(1); expect(ev[0].u.sort()).toEqual([w.A, w.B].sort()); expect(ev[0].u).not.toContain(w.C);
    expect(await w.soc.send(w.A, w.B, 'hızlı')).toEqual({ error: 'rate_limit' }); w.clock.t += 1000; expect(await w.soc.send(w.A, w.B, 'tekrar')).toMatchObject({ ok: true });
    expect((await w.soc.inbox(w.B))[0]).toMatchObject({ with: w.A, unread: 2 }); const th = await w.soc.thread(w.B, w.A) as any; expect(th.msgs.map((m: any) => m.body)).toEqual(['selam Burak', 'tekrar']); expect((await w.soc.inbox(w.B))[0].unread).toBe(0);
    const spy = await w.soc.thread(w.C, w.A) as any; expect(spy.msgs).toEqual([]); expect(spy.canSend).toBe(false); const spy2 = await w.soc.thread(w.C, w.B) as any; expect(spy2.msgs).toEqual([]);
    await w.soc.setPrivacy(w.B, { dm: 'nobody' }); w.clock.t += 1000; expect(await w.soc.send(w.A, w.B, 'x')).toEqual({ error: 'dm_closed' }); await w.soc.setPrivacy(w.B, { dm: 'friends' });
    await w.soc.unfriend(w.B, w.A); w.clock.t += 1000; expect(await w.soc.send(w.A, w.B, 'x')).toEqual({ error: 'not_friends' });
  });
  it('klan duyurusu yalnız güncel üyeye: yetkisiz yazamaz, sıradan üye "yalnız yetkili" duyuruyu görmez; klandan çıkınca/atılınca erişim iptal; davet yalnız arkadaşa', async () => {
    const w = await world(); const c: any = await w.clans.createClan(w.A, 'Ali', { name: 'Klan X', tag: 'KLX', joinMode: 'open' }); expect(c.id).toBeTruthy(); await w.clans.join(w.B, 'Burak', c.id); await w.clans.join(w.C, 'Cem', c.id);
    expect(await w.soc.announce(w.B, { title: 't', body: 'b' })).toEqual({ error: 'forbidden' }); expect(await w.soc.announce(w.D, { title: 't', body: 'b' })).toEqual({ error: 'no_clan' });
    expect(await w.soc.announce(w.A, { title: 'Maç', body: 'Cumartesi 20:00', audience: 'all' })).toMatchObject({ ok: true }); expect(await w.soc.announce(w.A, { title: 'Yönetim', body: 'gizli', audience: 'officers' })).toMatchObject({ ok: true });
    expect((await w.soc.announcements(w.A) as any[]).length).toBe(2); expect((await w.soc.announcements(w.B) as any[]).map((a) => a.title)).toEqual(['Maç']); expect(await w.soc.announcements(w.D)).toEqual({ error: 'no_clan' });
    expect(await w.soc.inviteFriend(w.A, w.D)).toEqual({ error: 'not_friends' }); await befriend(w, w.A, w.D, 'Deniz'); expect(await w.soc.inviteFriend(w.A, w.D)).toEqual({ ok: true });
    expect(await w.clans.leave(w.B)).toEqual({ ok: true }); expect(await w.soc.announcements(w.B)).toEqual({ error: 'no_clan' }); expect(await w.clans.kick(w.A, w.C)).toEqual({ ok: true }); expect(await w.soc.announcements(w.C)).toEqual({ error: 'no_clan' }); expect(await w.clans.chatList(w.C)).toEqual({ error: 'no_clan' });
  });
  it('şikayet + moderasyon: tekrar şikayet reddedilir, DM kanıtı yalnız raporlayanın konuşmasından; mute DM engeller; rapor tek kez sonuçlanır; ban', async () => {
    const w = await world(); await befriend(w, w.A, w.B, 'Burak'); await w.soc.send(w.B, w.A, 'kötü mesaj'); expect(await w.soc.report(w.A, { target: w.A, kind: 'user', reason: 'x' })).toEqual({ error: 'self' }); expect(await w.soc.report(w.A, { target: w.B, kind: 'dm', reason: '' })).toEqual({ error: 'empty' });
    const r = await w.soc.report(w.A, { target: w.B, kind: 'dm', reason: 'hakaret' }) as any; expect(r.ok).toBe(true); expect(await w.soc.report(w.A, { target: w.B, kind: 'dm', reason: 'tekrar' })).toEqual({ error: 'duplicate' }); const rep = (await w.soc.reports('open'))[0]; expect(rep.evidence.map((m: any) => m.body)).toEqual(['kötü mesaj']);
    const c = await w.soc.report(w.C, { target: w.B, kind: 'dm', reason: 'deneme' }) as any; expect((await w.soc.reports()).find((x) => x.id === c.id).evidence).toEqual([]);
    expect(await w.soc.resolve(r.id, 'mute', 'adm')).toEqual({ ok: true }); expect(await w.soc.resolve(r.id, 'ban', 'adm')).toEqual({ error: 'already_resolved' }); w.clock.t += 1000; expect(await w.soc.send(w.B, w.A, 'tekrar')).toEqual({ error: 'muted' }); w.clock.t += 25 * 3600_000; expect(await w.soc.send(w.B, w.A, 'tekrar')).toMatchObject({ ok: true });
    expect(await w.soc.resolve(c.id, 'ban', 'adm')).toEqual({ ok: true }); expect((await w.st.byId(w.B))!.banned).toBe(true);
  });
  it('son aktif gerçek oturumdan; gizlilik: arkadaşlara/hiç kimseye/herkese; çevrimiçi gizleme', async () => {
    const w = await world(); await befriend(w, w.A, w.B, 'Burak'); await w.soc.touch(w.B); const view = async () => (await w.soc.list(w.A)).friends[0].presence; expect(await view()).toEqual({ state: 'online' }); w.clock.t += 5 * 60_000; expect(await view()).toEqual({ state: 'recent', minutes: 5 });
    await w.soc.setPrivacy(w.B, { lastSeen: 'nobody' }); expect(await view()).toEqual({ state: 'hidden' }); await w.soc.setPrivacy(w.B, { lastSeen: 'friends', showOnline: false }); await w.soc.touch(w.B); w.clock.t += 61_000; await w.soc.touch(w.B); expect((await view()).state).toBe('recent');
    const w2 = await world(); expect((await (async () => { await befriend(w2, w2.A, w2.B, 'Burak'); return (await w2.soc.list(w2.A)).friends[0].presence; })()).state).toBe('offline');
  });
  it('ezeli rakip (en çok 3, yalnız arkadaş), dostluk maçı kabulle gerçek sonuç yazılır (tek kez), rövanş yalnız önceki maçtan sonra; haftalık rapor gerçek kayıtlardan', async () => {
    const w = await world(); await befriend(w, w.A, w.B, 'Burak'); expect(await w.soc.setRival(w.A, w.C, true)).toEqual({ error: 'not_friends' }); expect(await w.soc.setRival(w.A, w.B, true)).toEqual({ ok: true }); expect((await w.soc.list(w.A)).friends[0].rival).toBe(true);
    expect(await w.soc.challenge(w.A, w.B, 'rematch')).toEqual({ error: 'no_previous_match' }); const ch = await w.soc.challenge(w.A, w.B, 'friendly') as any; expect(ch.ok).toBe(true); expect(await w.soc.challenge(w.A, w.B, 'friendly')).toEqual({ error: 'pending' });
    expect(await w.soc.accept(w.A, w.B)).toEqual({ error: 'no_challenge' }); const r = await w.soc.accept(w.B, w.A) as any; expect(r).toMatchObject({ ok: true, score: [2, 1], winner: w.A }); expect(await w.soc.accept(w.B, w.A)).toEqual({ error: 'no_challenge' }); const h = await w.soc.h2h(w.A, w.B); expect(h.log.length).toBe(1); expect(h.aw + h.bw + h.d).toBe(1);
    expect(await w.soc.challenge(w.B, w.A, 'rematch')).toMatchObject({ ok: true }); expect(await w.soc.decline(w.A, w.B)).toEqual({ ok: true });
    const wk = await w.soc.weekly(w.A); expect(wk).toMatchObject({ newFriends: 1, friends: 1, friendly: { w: 1, d: 0, l: 0 } }); expect((await w.soc.weekly(w.B)).friendly).toEqual({ w: 0, d: 0, l: 1 });
  });
});
const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm', legacyDirectBan: true } as any);
await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; afterAll(() => server.close());
const call = (m: string, p: string, tk: string | null, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tk ? { authorization: `Bearer ${tk}` } : {}), ...h }, body: b ? JSON.stringify(b) : undefined });
describe('38/64 arkadaşlar ve mesajlar (HTTP + gerçek motor)', () => {
  it('yetkisiz alıcıya mesaj gitmez; üçüncü kişi konuşmayı okuyamaz; dostluk maçı gerçek motorla; admin şikayet sonuçlandırır', async () => {
    const club = (n: string) => ({ name: `${n} FK`, short: n.slice(0, 3).toUpperCase(), country: 'TR', gender: 'M', colors: ['#111111', '#eeeeee'], emblem: { shape: 0, icon: 0, pattern: 0 } });
    const reg = async (u: string, withClub = true) => { const r = await (await call('POST', '/api/register', null, { username: u, password: 'secret1' })).json(); if (withClub) await call('POST', '/api/club', r.token, club(u)); const me = await (await call('GET', '/api/me', r.token)).json(); return { tk: r.token as string, id: (me.user?.id ?? me.id) as number }; };
    const a = await reg('SocA'), b = await reg('SocB'), c = await reg('SocC', false);
    expect((await call('GET', '/api/social/friends', null)).status).toBe(401); expect((await call('POST', '/api/social/dm', a.tk, { to: b.id, body: 'selam' })).status).toBe(403);
    expect((await call('POST', '/api/social/request', a.tk, { name: 'SocB' })).status).toBe(200); expect((await call('POST', '/api/social/respond', b.tk, { userId: a.id, accept: true })).status).toBe(200);
    expect((await call('POST', '/api/social/dm', a.tk, { to: b.id, body: 'selam' })).status).toBe(200); expect((await call('POST', '/api/social/dm', c.tk, { to: b.id, body: 'sızma' })).status).toBe(403);
    const spy = await (await call('GET', `/api/social/dm/${b.id}`, c.tk)).json(); expect(spy.msgs).toEqual([]); const real = await (await call('GET', `/api/social/dm/${a.id}`, b.tk)).json(); expect(real.msgs.map((m: any) => m.body)).toEqual(['selam']);
    expect((await call('POST', '/api/social/challenge', a.tk, { userId: b.id, kind: 'friendly' })).status).toBe(200); const acc = await call('POST', '/api/social/challenge/accept', b.tk, { userId: a.id }); expect(acc.status).toBe(200); const res = await acc.json(); expect(res.score.length).toBe(2); expect((await (await call('GET', `/api/social/h2h/${b.id}`, a.tk)).json()).h2h.log.length).toBe(1);
    expect((await call('POST', '/api/social/challenge', a.tk, { userId: b.id, kind: 'rematch' })).status).toBe(200);
    const rp = await (await call('POST', '/api/social/report', a.tk, { target: b.id, kind: 'user', reason: 'test' })).json(); expect(rp.ok).toBe(true); expect((await call('GET', '/api/admin/social/reports', null)).status).toBe(401); expect((await call('POST', `/api/admin/social/reports/${rp.id}`, null, { action: 'warn', note: 'gerekçe' }, { 'x-admin-token': 'adm' })).status).toBe(200);
    expect((await (await call('GET', '/api/social/weekly', a.tk)).json()).dmSent).toBe(1);
  });
});

describe('Aşama 29: dostluk maçı daveti — süre, spam, iptal', () => {
  it('davet 30 dk sonra süresi dolar (kabul edilemez, yeni davet açılabilir); gönderen iptal edebilir; günlük/kişi sınırı', async () => {
    const w = await world(); await befriend(w, w.A, w.B, 'Burak'); const c1 = await w.soc.challenge(w.A, w.B, 'friendly') as any; expect(c1.ok).toBe(true); expect(await w.soc.challenge(w.A, w.B, 'friendly')).toEqual({ error: 'pending' });
    expect((await w.soc.challengeOf(w.B, w.A))!.expiresAt).toBeGreaterThan(w.clock.t); w.clock.t += 31 * 60_000; expect(await w.soc.challengeOf(w.B, w.A)).toBeNull(); expect(await w.soc.accept(w.B, w.A)).toEqual({ error: 'chal_expired' });
    expect(await w.soc.challenge(w.A, w.B, 'friendly')).toMatchObject({ ok: true }); expect(await w.soc.cancelChallenge(w.B, w.A)).toEqual({ error: 'no_challenge' }); expect(await w.soc.cancelChallenge(w.A, w.B)).toEqual({ ok: true }); expect(await w.soc.accept(w.B, w.A)).toEqual({ error: 'no_challenge' });
    expect(await w.soc.challenge(w.A, w.B, 'friendly')).toMatchObject({ ok: true }); await w.soc.decline(w.B, w.A); expect(await w.soc.challenge(w.A, w.B, 'friendly')).toEqual({ error: 'chal_peer' });
  });
});
