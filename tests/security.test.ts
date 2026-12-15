import { describe, it, expect, afterAll } from 'vitest';
import { AddressInfo } from 'node:net';
import { io as ioc, Socket } from 'socket.io-client';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';
import { bootPlan, Bucket } from '../server/src/boot';

const store = new MemoryStore(); const { server, clans } = createApp(store, { jwtSecret: 'sec', adminToken: 'adm', legacyDirectBan: true } as any);
await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const post = (p: string, b: any, h: any = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
afterAll(() => server.close());
const reg = async (name: string) => { const r = await (await post('/api/register', { username: name, password: 'secret1' })).json(); const me = await (await fetch(base + '/api/me', { headers: { authorization: `Bearer ${r.token}` } })).json(); return { token: r.token as string, id: me.id as number }; };
const connect = (token: string) => new Promise<Socket>((res, rej) => { const s = ioc(base, { auth: { token }, reconnection: false }); s.on('connect', () => res(s)); s.on('connect_error', (e) => { s.close(); rej(e); }); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const collect = (s: Socket) => { const got: any[] = []; s.on('chat', (m) => got.push(m)); return got; };

describe('3/64 sunucu güvenliği', () => {
  it('iptal edilen token ile socket açılmaz; açık socket oturum iptalinde hemen kapanır; yeni token çalışır', async () => {
    const a = await reg('Sec1'); const live = await connect(a.token); let closed = false; live.on('disconnect', () => { closed = true; });
    const r = await (await post('/api/logout-all', {}, { authorization: `Bearer ${a.token}` })).json(); expect(r.ok).toBe(true);
    await wait(150); expect(closed).toBe(true); await expect(connect(a.token)).rejects.toThrow(/unauthorized/);
    const again = await connect(r.token); expect(again.connected).toBe(true); again.close();
  });
  it('banlanan kullanıcının socketi kapanır ve yeniden bağlanamaz', async () => {
    const a = await reg('Sec2'); const live = await connect(a.token); let closed = false; live.on('disconnect', () => { closed = true; });
    await fetch(base + `/admin/ban/${a.id}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-token': 'adm' }, body: JSON.stringify({ banned: true }) }); await wait(150);
    expect(closed).toBe(true); await expect(connect(a.token)).rejects.toThrow();
  });
  it('klan A mesajı klan B ve klansız kullanıcıya gitmez; kick sonrası alıcı olmaz; yalnız aynı klandaki DM geçer', async () => {
    const [a1, a2, b1, lone] = [await reg('ClA1'), await reg('ClA2'), await reg('ClB1'), await reg('Lone')];
    const ca: any = await clans.createClan(a1.id, 'ClA1', { name: 'Alfa Klan', tag: 'AAA', joinMode: 'open' }); const cb: any = await clans.createClan(b1.id, 'ClB1', { name: 'Beta Klan', tag: 'BBB', joinMode: 'open' });
    expect(await clans.join(a2.id, 'ClA2', ca.id)).toEqual({ status: 'joined' }); expect(cb.id).not.toBe(ca.id);
    const [sa1, sa2, sb1, sl] = await Promise.all([connect(a1.token), connect(a2.token), connect(b1.token), connect(lone.token)]); const [ga1, ga2, gb1, gl] = [sa1, sa2, sb1, sl].map(collect);
    sa1.emit('chat', { body: 'Sadece Alfa' }); await wait(250);
    expect(ga1.length).toBe(1); expect(ga2.length).toBe(1); expect(ga2[0].body).toBe('Sadece Alfa'); expect(gb1.length).toBe(0); expect(gl.length).toBe(0);
    sl.emit('chat', { body: 'klansız' }); await wait(150); expect(ga1.length + ga2.length + gb1.length).toBe(2); // klansız gönderen hiçbir yere iletemez
    sa1.emit('chat', { scope: 'dm', to: b1.id, body: 'çapraz DM' }); await wait(150); expect(gb1.length).toBe(0); // başka klana DM yok
    sa1.emit('chat', { scope: 'dm', to: a2.id, body: 'özel' }); await wait(150); expect(ga2.some((m) => m.body === 'özel' && m.scope === 'dm')).toBe(true); expect(ga1.some((m) => m.body === 'özel')).toBe(true); expect(gb1.length).toBe(0);
    await clans.kick(a1.id, a2.id); const n = ga2.length; sa1.emit('chat', { body: 'kick sonrası' }); await wait(200); expect(ga2.length).toBe(n); // atılan üye yeni mesaj almaz
    [sa1, sa2, sb1, sl].forEach((s) => s.close());
  });
  it('socket sohbet hızı sınırlı (5 mesaj / 5 sn)', async () => {
    const x = await reg('Spam1'); await clans.createClan(x.id, 'Spam1', { name: 'Spam Klan', tag: 'SPM', joinMode: 'open' }); const s = await connect(x.token); const g = collect(s);
    for (let i = 0; i < 12; i++) s.emit('chat', { body: 'm' + i }); await wait(400); expect(g.length).toBe(5); s.close();
  });
  it('üretimde veritabanı yoksa başlamaz (fail-closed); DB varsa pg; geliştirmede açık bellek modu', () => {
    expect(bootPlan({ NODE_ENV: 'production', JWT_SECRET: 'x', ADMIN_TOKEN: 'y' })).toMatchObject({ mode: 'fail' });
    expect(bootPlan({ NODE_ENV: 'production', JWT_SECRET: 'x', ADMIN_TOKEN: 'y', ALLOW_MEMORY_STORE: '1' })).toMatchObject({ mode: 'fail' }); // üretimde bellek izni geçersiz
    expect(bootPlan({ NODE_ENV: 'production', JWT_SECRET: 'x', ADMIN_TOKEN: 'y', DATABASE_URL: 'postgres://h/db' })).toEqual({ mode: 'pg' });
    expect(bootPlan({ NODE_ENV: 'production', DATABASE_URL: 'postgres://h/db' })).toMatchObject({ mode: 'fail' }); // JWT yok
    const dev = bootPlan({ NODE_ENV: 'development' }); expect(dev.mode).toBe('memory'); expect((dev as any).warn).toMatch(/BELLEK MODU/);
    expect(bootPlan({ NODE_ENV: 'staging' }).mode).toBe('fail');
  });
  it('eşzamanlı işlem tek kazanan: kvPutIfAbsent ve kvUpdate (kayıp güncelleme yok)', async () => {
    const st = new MemoryStore(); const wins = await Promise.all(Array.from({ length: 20 }, () => st.kvPutIfAbsent('evt:match:1:reward', { n: 1 }))); expect(wins.filter(Boolean).length).toBe(1);
    await Promise.all(Array.from({ length: 50 }, () => st.kvUpdate<number>('bal', (c) => (c ?? 0) + 10))); expect(await st.kvGet('bal')).toBe(500);
    await Promise.all(Array.from({ length: 10 }, () => st.kvUpdate<number>('bal', (c) => ((c ?? 0) >= 500 ? undefined : (c ?? 0) + 1)))); expect(await st.kvGet('bal')).toBe(500); // undefined → değişmez
  });
  it('API hız sınırı: aşan istek 429 alır', async () => {
    const st = new MemoryStore(); const { server: s2 } = createApp(st, { jwtSecret: 'x', adminToken: 'a', apiLimit: 5 }); await new Promise<void>((r) => s2.listen(0, r)); const b2 = `http://127.0.0.1:${(s2.address() as AddressInfo).port}`;
    const codes: number[] = []; for (let i = 0; i < 8; i++) codes.push((await fetch(b2 + '/api/me')).status); s2.close(); expect(codes.filter((c) => c === 429).length).toBe(3); expect(codes.slice(0, 5).every((c) => c === 401)).toBe(true);
  });
  it('Bucket kayan pencere', () => { const b = new Bucket(2, 1000); expect(b.allow(0)).toBe(true); expect(b.allow(10)).toBe(true); expect(b.allow(20)).toBe(false); expect(b.allow(1100)).toBe(true); });
});
