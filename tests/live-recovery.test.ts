import { describe, it, expect } from 'vitest';
import { AddressInfo } from 'node:net';
import { io as ioc, Socket } from 'socket.io-client';
import { createApp } from '../server/src/app';
import { MemoryStore } from '../server/src/store';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const listen = async (app: ReturnType<typeof createApp>) => { await new Promise<void>((r) => app.server.listen(0, r)); return `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`; };
const post = (base: string, p: string, b: any, h: any = {}) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(b) });
const club = (n: string) => ({ name: n, short: n.slice(0, 3).toUpperCase(), country: 'TR', gender: 'M', colors: ['#aa0000', '#ffffff'], emblem: { shape: 0, icon: 0, pattern: 0 } });
const until = async (f: () => boolean, ms = 15000) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) throw new Error('zaman aşımı'); await wait(20); } };

describe('5/64 çevrimiçi maç kurtarma (sunucu)', () => {
  it('sunucu restart: maç snapshot + komut günlüğünden sürer, oyuncular yeniden bağlanınca resume alır, sonuç ve ödül TEK kez', async () => {
    const store = new MemoryStore(); let wins = 0;
    const a1 = createApp(store, { jwtSecret: 's', adminToken: 'a', botWaitMs: 600, workerId: 'w1', leaseMs: 150, tickMs: 4 }); (a1.clans as any).recordWin = async () => { wins++; };
    const b1 = await listen(a1); const mkUser = async (name: string) => { const r = await (await post(b1, '/api/register', { username: name, password: 'secret1' })).json(); await post(b1, '/api/club', club(name), { authorization: `Bearer ${r.token}` }); return r.token as string; };
    const [t1, t2] = [await mkUser('Kur1'), await mkUser('Kur2')]; const s1 = ioc(b1, { auth: { token: t1 }, reconnection: false }), s2 = ioc(b1, { auth: { token: t2 }, reconnection: false });
    let id = ''; let ticks = 0; s1.on('match:start', (m) => { id = m.id; }); s1.on('match:tick', () => { ticks++; }); await Promise.all([new Promise((r) => s1.on('connect', r)), new Promise((r) => s2.on('connect', r))]);
    s1.emit('queue'); s2.emit('queue'); await until(() => ticks >= 60);
    expect(id).not.toBe(''); const rec = await store.kvGet(`live:${id}`); expect(rec).toBeTruthy(); expect(rec.tick).toBeGreaterThanOrEqual(20); expect(rec.users.home && rec.users.away).toBeTruthy(); const savedTick = rec.tick;
    // --- sunucu çöktü ---
    a1.stop(); s1.close(); s2.close(); a1.server.close(); await wait(250); // lease süresi doldu
    const a2 = createApp(store, { jwtSecret: 's', adminToken: 'a', workerId: 'w2', leaseMs: 150, tickMs: 4 }); (a2.clans as any).recordWin = async () => { wins++; }; const b2 = await listen(a2);
    const rec2 = await a2.recoverLives(); expect(rec2).toEqual([id]); expect(a2.lives.get(id)!.engine.tick).toBeGreaterThanOrEqual(savedTick); expect(await a2.recoverLives()).toEqual([]); // ikinci kurtarma aynı maçı tekrar kurmaz
    const n1: Socket = ioc(b2, { auth: { token: t1 }, reconnection: false }); const n2: Socket = ioc(b2, { auth: { token: t2 }, reconnection: false }); let resume: any = null; const ends: any[] = []; n1.on('match:resume', (m) => { resume = m; }); n1.on('match:end', (m) => ends.push(m)); n2.on('match:end', (m) => ends.push(m));
    await until(() => resume !== null, 4000); expect(resume.id).toBe(id); expect(resume.snapshot).toBeTruthy();
    await until(() => ends.length >= 1, 25000); await wait(300); expect(ends.length).toBe(2); // iki oyuncuya 1'er (tek match:end yayını)
    const fin = await store.kvGet(`evt:match:${id}:final`); expect(fin).toBeTruthy(); expect(wins).toBe(fin.winner === 'draw' ? 0 : 1); expect(await store.kvGet(`live:${id}`)).toBeUndefined(); expect(a2.lives.size).toBe(0);
    // aynı olay anahtarı ikinci kez alınamaz → ikinci finalize ödül üretmez
    expect(await store.kvPutIfAbsent(`evt:match:${id}:final`, { again: true })).toBe(false);
    n1.close(); n2.close(); a2.stop(); a2.server.close();
  }, 60000);
  it('çökme finalize sonrası: sonuç olayı varsa kurtarma maçı yeniden oynatmaz ve ödül vermez; lease dolmamış kayıt başka worker tarafından alınmaz', async () => {
    const store = new MemoryStore(); const a = createApp(store, { jwtSecret: 's', adminToken: 'a', workerId: 'wX', leaseMs: 60_000, tickMs: 4 }); let wins = 0; (a.clans as any).recordWin = async () => { wins++; };
    const base = { home: { name: 'A' }, away: { name: 'B' }, users: { home: 1, away: 2 }, vsBot: false, tick: 10, commands: [], savedAt: Date.now() };
    await store.kvPut('live:m-done', { id: 'm-done', ...base, lease: { owner: 'dead', until: 0 } }); await store.kvPut('evt:match:m-done:final', { at: 1, winner: 'home' });
    expect(await a.recoverLives()).toEqual([]); expect(await store.kvGet('live:m-done')).toBeUndefined(); expect(wins).toBe(0);
    await store.kvPut('live:m-busy', { id: 'm-busy', ...base, lease: { owner: 'other-worker', until: Date.now() + 60_000 } }); expect(await a.recoverLives()).toEqual([]); expect(a.lives.has('m-busy')).toBe(false); // sağlıklı worker'ın maçı çalınmaz
    a.stop(); a.server.close();
  });
});
