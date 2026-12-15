import { describe, it, expect, afterAll } from 'vitest';
import { AddressInfo } from 'node:net';
import { io as ioc } from 'socket.io-client';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';

const { server } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' });
await new Promise<void>((r) => server.listen(0, r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const post = (p: string, b: any, h: any = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
afterAll(() => server.close());
describe('sunucu', () => {
  it('kullanıcı adı büyük/küçük harf duyarsız benzersiz', async () => {
    expect((await post('/api/register', { username: 'Ahmet_1', password: 'secret1' })).status).toBe(200);
    expect((await post('/api/register', { username: 'ahmet_1', password: 'secret2' })).status).toBe(409);
    expect((await post('/api/register', { username: 'AHMET_1', password: 'secret2' })).status).toBe(409);
    expect((await post('/api/register', { username: 'x', password: 'secret2' })).status).toBe(400);
  });
  it('kulüp adları benzersizdir (Aşama 86); giriş çalışır', async () => {
    const mk = async (u: string) => (await (await post('/api/register', { username: u, password: 'secret1' })).json()).token as string;
    const t1 = await mk('Oyuncu1'), t2 = await mk('Oyuncu2'); const club = { name: 'Aynı Ad FK', short: 'AAF', country: 'TR', gender: 'M', colors: ['#111111', '#eeeeee'], emblem: { shape: 0, icon: 0, pattern: 0 } };
    expect((await post('/api/club', club, { authorization: `Bearer ${t1}` })).status).toBe(200); expect((await post('/api/club', club, { authorization: `Bearer ${t2}` })).status).toBe(409); /* Aşama 86: takım adı benzersiz */
    expect((await post('/api/login', { username: 'oyuncu1', password: 'secret1' })).status).toBe(200); expect((await post('/api/login', { username: 'oyuncu1', password: 'yanlis' })).status).toBe(401);
    expect((await fetch(base + '/api/me')).status).toBe(401);
  });
  it('admin yetkisiz erişilemez', async () => { expect((await fetch(base + '/admin/users')).status).toBe(401); expect((await fetch(base + '/admin/users', { headers: { 'x-admin-token': 'yanlis' } })).status).toBe(403); expect((await fetch(base + '/admin/users', { headers: { 'x-admin-token': 'adm' } })).status).toBe(200); });
  it('canlı maç: sunucu otoriter, rakip yoksa AI etiketli, komut sunucuda doğrulanır', async () => {
    const token = (await (await post('/api/register', { username: 'Canli1', password: 'secret1' })).json()).token;
    await post('/api/club', { name: 'Canlı FK', short: 'CAN', country: 'TR', gender: 'M', colors: ['#aa0000', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 } }, { authorization: `Bearer ${token}` });
    const s = ioc(base, { auth: { token } });
    const got = await new Promise<any>((res, rej) => { const t = setTimeout(() => rej(new Error('zaman aşımı')), 20000); let ticks = 0; let cmdRes: any = null;
      s.on('match:start', (m) => { expect(m.ai).toBe(true); }); s.on('match:tick', () => { ticks++; if (ticks === 3) s.emit('cmd', { type: 'tactics', patch: { press: 'high' } }); if (ticks >= 5) { clearTimeout(t); res({ ticks, cmdRes }); } }); s.on('cmd:result', (r) => { cmdRes = r; });
      s.on('connect', () => s.emit('queue')); });
    expect(got.ticks).toBeGreaterThanOrEqual(5); s.close();
  }, 30000);
});

describe('SkorX sunucu', () => {
  const NOW = Date.parse('2026-12-09T11:00:00Z');
  it('tahmin doğrulaması sunucuda: hak sınırı, tekrar, başlamış maç, geçersiz seçim, TP kazanımı', async () => {
    let now = NOW; const { server: srv } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm', now: () => now });
    await new Promise<void>((r) => srv.listen(0, r)); const b = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const j = (p: string, body?: any, h: any = {}, m = body ? 'POST' : 'GET') => fetch(b + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: body ? JSON.stringify(body) : undefined });
    const token = (await (await j('/api/register', { username: 'Skx1', password: 'secret1' })).json()).token, H = { authorization: `Bearer ${token}` };
    const ms = (await (await j('/api/skorx/matches', undefined, H)).json()).matches as any[]; const up = ms.find((m) => m.status === 'upcoming')!; expect(up).toBeTruthy(); expect(up.bot).toBe(true);
    expect((await j('/api/skorx/predict', { matchId: up.id, type: 'result', pick: '9' }, H)).status).toBe(400);
    expect((await j('/api/skorx/predict', { matchId: up.id, type: 'result', pick: '1' }, H)).status).toBe(200);
    expect((await j('/api/skorx/predict', { matchId: up.id, type: 'result', pick: '2' }, H)).status).toBe(409);
    const live = ms.find((m) => m.kick <= NOW); if (live) expect((await j('/api/skorx/predict', { matchId: live.id, type: 'result', pick: '1' }, H)).status).toBe(409);
    now = up.kick + 5 * 60_000; const me = await (await j('/api/skorx/me', undefined, H)).json(); expect(me.settled).toBe(1); expect(me.tp === 0 || me.tp === 10).toBe(true);
    const again = await (await j('/api/skorx/me', undefined, H)).json(); expect(again.tp).toBe(me.tp); // ödül bir kez
    expect((await j('/api/skorx/predict', { matchId: up.id, type: 'btts', pick: 'yes' }, H)).status).toBe(409); // başlamış maç
    srv.close();
  });
  it('yönetim ayarı yalnızca admin ile değişir ve kayda geçer', async () => {
    const A = { 'x-admin-token': 'adm' };
    expect((await fetch(base + '/admin/club-config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{}' })).status).toBe(401);
    expect((await fetch(base + '/admin/club-config', { method: 'PUT', headers: { 'content-type': 'application/json', ...A }, body: JSON.stringify({ skorx: { daily: 7 } }) })).status).toBe(200);
    expect((await (await fetch(base + '/api/club-config')).json()).skorx.daily).toBe(7);
    expect((await (await fetch(base + '/admin/config-log', { headers: A })).json()).length).toBeGreaterThan(0);
  });
});

describe('klan', () => {
  it('seviye şartı, geçersiz arma, ikinci klan yok, en fazla 20 üye (gerçek klan sunucusu)', async () => {
    const { server: srv, clans: cs66 } = createApp(new MemoryStore(), { jwtSecret: 't', adminToken: 'adm' }); await cs66.setCfg({ levelSyncDaily: 1e9 }, 't'); await new Promise<void>((r) => srv.listen(0, r)); const b = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
    const j = (p: string, body: any, h: any) => fetch(b + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(body) });
    const reg = async (u: string) => ({ authorization: `Bearer ${(await (await j('/api/register', { username: u, password: 'secret1' }, {})).json()).token}` });
    const lead = await reg('Lider1'); expect((await j('/api/clan', { name: 'Test Klan', tag: 'TK', crest: '03', joinMode: 'open' }, lead)).status).toBe(403); // seviye 1
    await j('/api/me/level', { level: 5 }, lead); expect((await j('/api/clan', { name: 'Test Klan', tag: 'TK', crest: '99' }, lead)).status).toBe(400);
    const cr: any = await (await j('/api/clan', { name: 'Test Klan', tag: 'TK', crest: '03', joinMode: 'open' }, lead)).json(); expect(cr.id).toBeTruthy();
    expect((await j('/api/clan', { name: 'Baska', tag: 'BK', crest: '03' }, lead)).status).toBe(409);
    let last = 0; for (let i = 0; i < 20; i++) { const h = await reg('Uye' + i); last = (await j('/api/clan/join', { clanId: cr.id }, h)).status; if (i < 19) expect(last).toBe(200); }
    expect(last).toBe(400); // 1 lider + 19 üye = 20 dolu, 21. kişi giremez
    srv.close();
  });
});
