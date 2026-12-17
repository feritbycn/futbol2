import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';

const boot = async () => {
  const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined });
  const reg = async (n: string) => { const r: any = await (await j('POST', '/api/register', { username: n, password: 'secret1' })).json(); return { id: r.user.id as number, h: { authorization: `Bearer ${r.token}` } }; };
  return { st, j, reg, L: { 'x-admin-token': 'bootstrap-token' }, close: () => server.close() };
};
describe('admin ops HTTP', () => {
  it('istemci eşitleme + yedek → yönetici profili görür, yönerge verir, oyuncu çeker ve onaylar; yetkisiz erişim yok', async () => {
    const w = await boot(); const a = await w.reg('Oyuncu1'); const save = JSON.stringify({ money: 5000, managerLevel: 4, players: [1] });
    expect((await w.j('POST', '/api/me/ops/sync', { money: 1 })).status).toBe(401); expect((await w.j('GET', '/admin/ops/players')).status).toBe(401);
    const s: any = await (await w.j('POST', '/api/me/ops/sync', { deviceId: 'DEVICE-HTTP-01', username: 'Oyuncu1', money: 5000, level: 4 }, a.h)).json(); expect(s.ok).toBe(true);
    expect((await w.j('POST', '/api/me/ops/backup', { data: save }, a.h)).status).toBe(200);
    const pl: any = await (await w.j('GET', '/admin/ops/players?q=DEVICE-HTTP', undefined, w.L)).json(); expect(pl.players[0]).toMatchObject({ id: a.id, money: 5000 });
    const pr: any = await (await w.j('GET', `/admin/ops/profile/${a.id}`, undefined, w.L)).json(); expect(pr.snapshots).toHaveLength(1); expect(pr.user.passHash).toBeUndefined();
    const ts = pr.snapshots[0].ts; const d1: any = await (await w.j('POST', `/admin/ops/directive/${a.id}`, { type: 'patch', params: { set: { managerLevel: 2, money: 100 }, clear: ['cards'] }, reason: 'hile' }, w.L)).json(); expect(d1.ok).toBe(true);
    const d2: any = await (await w.j('POST', `/admin/ops/directive/${a.id}`, { type: 'restore', params: { ts, fromUid: 999 }, reason: 'geri yükle' }, w.L)).json(); expect(d2.ok).toBe(true);
    const pend: any = await (await w.j('GET', '/api/me/ops/directives', undefined, a.h)).json(); expect(pend.directives).toHaveLength(2);
    const pay: any = await (await w.j('GET', `/api/me/ops/directives/${d2.id}/payload`, undefined, a.h)).json(); expect(JSON.parse(pay.data).money).toBe(5000);
    expect((await w.j('POST', `/api/me/ops/directives/${d1.id}/ack`, { ok: true, result: 'uygulandı' }, a.h)).status).toBe(200); expect(((await (await w.j('GET', '/api/me/ops/directives', undefined, a.h)).json()) as any).directives).toHaveLength(1);
    expect((await w.j('POST', `/admin/ops/directive/${a.id}`, { type: 'patch', params: { set: { money: 1 } }, reason: '' }, w.L)).status).toBe(400); w.close();
  });
  it('başka oyuncunun yönergesi/yedeği okunamaz; ban ve ceza uçları; sebepsiz taşıma reddedilir', async () => {
    const w = await boot(); const a = await w.reg('A1x'); const b = await w.reg('B2y'); await w.j('POST', '/api/me/ops/backup', { data: JSON.stringify({ money: 1 }) }, a.h);
    const ts = (((await (await w.j('GET', `/admin/ops/profile/${a.id}`, undefined, w.L)).json()) as any).snapshots[0].ts); const d: any = await (await w.j('POST', `/admin/ops/directive/${a.id}`, { type: 'restore', params: { ts }, reason: 'deneme' }, w.L)).json();
    expect((await w.j('GET', `/api/me/ops/directives/${d.id}/payload`, undefined, b.h)).status).toBe(404);
    const pn: any = await (await w.j('POST', `/admin/ops/punish/${b.id}`, { level: 2, capMoney: 1000, clear: ['cards', 'packs'], reason: 'hile yaptı' }, w.L)).json(); expect(pn.ok).toBe(true);
    expect((await w.j('POST', '/admin/ops/transfer', { from: a.id, to: b.id, reason: 'x' }, w.L)).status).toBe(400); expect((await w.j('POST', '/admin/ops/transfer', { from: a.id, to: b.id, reason: 'telefon değişikliği' }, w.L)).status).toBe(200);
    expect((await w.j('POST', '/api/login', { username: 'A1x', password: 'secret1' })).status).toBe(200); expect(((await (await w.j('GET', '/admin/ops/transfers', undefined, w.L)).json()) as any).transfers).toHaveLength(1); w.close();
  });
  it('klan kapısı HTTP: seviye 3 ise 403 level_too_low; yönetici kilidi açınca klan kurulur', async () => {
    const w = await boot(); const a = await w.reg('Klancı1'); await w.j('POST', '/api/me/level', { level: 3, xp: 0 }, a.h);
    const body = { name: 'Deneme Klanı', tag: 'DNK', crest: '01' }; const r1 = await w.j('POST', '/api/clan', body, a.h); expect(r1.status).toBe(403); expect(((await r1.json()) as any).error).toBe('level_too_low');
    await w.j('POST', `/admin/ops/directive/${a.id}`, { type: 'patch', params: { clanUnlock: true }, reason: 'destek' }, w.L); const r2 = await w.j('POST', '/api/clan', body, a.h); expect(r2.status).toBe(200); w.close();
  });
  it('yasaklı kelime + klan adı değiştirme + satın alım/şüpheli uçları çalışır', async () => {
    const w = await boot(); const a = await w.reg('Sohbetci'); await w.st.kvPut(`level:${a.id}`, 10); await w.j('PUT', '/admin/ops/words', { words: ['yasakli'] }, w.L);
    const m = await w.j('POST', '/api/chat/global', { body: 'bu YASAKLI kelime' }, a.h); expect(m.status).toBeGreaterThanOrEqual(400); expect(JSON.stringify(await m.json())).toContain('banned_word'); await w.j('PUT', '/admin/ops/words', { words: [] }, w.L);
    await w.j('POST', `/admin/ops/directive/${a.id}`, { type: 'patch', params: { set: { managerLevel: 6 } }, reason: 'test' }, w.L); const c: any = await (await w.j('POST', '/api/clan', { name: 'Eski Ad', tag: 'ESK', crest: '01' }, a.h)).json(); expect(c.id).toBeTruthy();
    expect((await w.j('POST', `/admin/ops/clans/${c.id}/rename`, { name: 'Yeni Ad', reason: 'uygunsuz isim' }, w.L)).status).toBe(200); expect(((await (await w.j('GET', '/admin/ops/clans', undefined, w.L)).json()) as any).clans[0].name).toBe('Yeni Ad');
    expect((await w.j('GET', '/admin/ops/purchases', undefined, w.L)).status).toBe(200); expect((await w.j('GET', '/admin/ops/suspects', undefined, w.L)).status).toBe(200); expect((await w.j('GET', `/admin/ops/earnings/${a.id}`, undefined, w.L)).status).toBe(200); w.close();
  });
  it('klasik ayar paneli konsola gömülebilir (frame-ancestors self) ve konsol kendisi gömülemez', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const k = await fetch(base + '/yonetim/klasik'); expect(k.status).toBe(200); expect(k.headers.get('content-security-policy')).toContain("frame-ancestors 'self'"); expect(await k.text()).toContain("sessionStorage.getItem('adm.tok')");
    const c = await fetch(base + '/yonetim'); expect(c.headers.get('content-security-policy')).toContain("frame-ancestors 'none'"); expect(await c.text()).toContain('/yonetim/klasik'); server.close();
  });
});

describe('yönetim konsolu sayfası', () => {
  it('/yonetim konsolu sunar (kendi CSP, önbellek yok); giriş olmadan hiçbir veri API\'si açık değil', async () => {
    const w = await boot(); const base = (await w.j('GET', '/yonetim')); expect(base.status).toBe(200); const html = await base.text(); expect(html).toContain('Yönetim Konsolu'); expect(base.headers.get('content-security-policy')).toContain("frame-ancestors 'none'"); expect(base.headers.get('cache-control')).toBe('no-store');
    for (const p of ['/admin/ops/players', '/admin/ops/profile/1', '/admin/ops/purchases', '/admin/ops/suspects', '/admin/ops/chat', '/admin/ops/cfg']) expect((await w.j('GET', p)).status).toBe(401);
    expect((await w.j('GET', '/admin/ops/players', undefined, { 'x-admin-token': 'yanlis' })).status).toBe(403); w.close();
  });
  it('RBAC: destek rolü oyuncuyu görür ama düzenleyemez; finans yalnız satın alımı görür', async () => {
    const w = await boot(); await w.j('POST', '/admin/accounts', { name: 'destek1', password: 'destekparola123', roles: ['support'] }, w.L); await w.j('POST', '/admin/accounts', { name: 'finans1', password: 'finansparola123', roles: ['finance'] }, w.L);
    const lg = async (n: string, p: string) => { const r: any = await (await w.j('POST', '/admin/login', { name: n, password: p })).json(); return { authorization: `Bearer ${r.token}` }; }; const sup = await lg('destek1', 'destekparola123'), fin = await lg('finans1', 'finansparola123');
    expect((await w.j('GET', '/admin/ops/players', undefined, sup)).status).toBe(200); expect((await w.j('POST', '/admin/ops/directive/1', { type: 'message', params: { text: 'x' }, reason: 'deneme' }, sup)).status).toBe(403); expect((await w.j('POST', '/admin/ops/transfer', { from: 1, to: 2, reason: 'deneme' }, sup)).status).toBe(403);
    expect((await w.j('GET', '/admin/ops/purchases', undefined, fin)).status).toBe(200); expect((await w.j('GET', '/admin/ops/players', undefined, fin)).status).toBe(403); expect((await w.j('PUT', '/admin/ops/cfg', {}, sup)).status).toBe(403); w.close();
  });
  it('klasik ayar paneli konsola gömülebilir (frame-ancestors self) ve konsol kendisi gömülemez', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const k = await fetch(base + '/yonetim/klasik'); expect(k.status).toBe(200); expect(k.headers.get('content-security-policy')).toContain("frame-ancestors 'self'"); expect(await k.text()).toContain("sessionStorage.getItem('adm.tok')");
    const c = await fetch(base + '/yonetim'); expect(c.headers.get('content-security-policy')).toContain("frame-ancestors 'none'"); expect(await c.text()).toContain('/yonetim/klasik'); server.close();
  });
});

describe('yönetim: şüpheli zenginleştirme + yasaklılar', () => {
  it('şüpheli kaydı oyuncu adı/cihaz/yasak taşır; banned filtresi ve geri açma çalışır', async () => {
    const w = await boot(); const a = await w.reg('Hileci1');
    await w.j('POST', '/api/me/ops/sync', { deviceId: 'dev-xyz-1', money: 1, diamonds: 999999999999, level: 3, platform: 'android', appVersion: '1.2' }, a.h);
    const s: any = await (await w.j('GET', '/admin/ops/suspects?status=open', undefined, w.L)).json(); const row = s.suspects.find((x: any) => x.uid === a.id);
    expect(row.player.username).toBe('Hileci1'); expect(row.player.deviceId).toBe('dev-xyz-1');
    await w.j('POST', `/admin/ops/ban/${a.id}`, { banned: true, minutes: 60, reason: 'hile' }, w.L);
    expect((await w.j('POST', `/admin/ops/ban/${a.id}`, { banned: true }, w.L)).status).toBe(400);
    const b: any = await (await w.j('GET', '/admin/ops/players?banned=1', undefined, w.L)).json(); expect(b.players.map((x: any) => x.id)).toContain(a.id); expect(b.players.find((x: any) => x.id === a.id).ban).toMatchObject({ reason: 'hile' }); expect(b.players.find((x: any) => x.id === a.id).ban.until).toBeGreaterThan(Date.now());
    await w.j('POST', `/admin/ops/ban/${a.id}`, { banned: false }, w.L);
    const b2: any = await (await w.j('GET', '/admin/ops/players?banned=1', undefined, w.L)).json(); expect(b2.players.map((x: any) => x.id)).not.toContain(a.id); w.close();
  });
  it('klasik ayar paneli konsola gömülebilir (frame-ancestors self) ve konsol kendisi gömülemez', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const k = await fetch(base + '/yonetim/klasik'); expect(k.status).toBe(200); expect(k.headers.get('content-security-policy')).toContain("frame-ancestors 'self'"); expect(await k.text()).toContain("sessionStorage.getItem('adm.tok')");
    const c = await fetch(base + '/yonetim'); expect(c.headers.get('content-security-policy')).toContain("frame-ancestors 'none'"); expect(await c.text()).toContain('/yonetim/klasik'); server.close();
  });
});

describe('yönetim: aktif sayaçları, loglar, saat', () => {
  it('/api/time sunucu saatini verir; stats/aktif/kayıtlı-misafir filtreleri; log arama (elmas eklendi, kullanıcı adı); saat oynama şüphesi', async () => {
    const w = await boot(); const a = await w.reg('Logcu1'); const b: any = await (await w.j('POST', '/api/register', { username: 'Misafir5555', password: 'secret1', guest: true })).json();
    const t: any = await (await w.j('GET', '/api/time')).json(); expect(Math.abs(t.now - Date.now())).toBeLessThan(5000);
    await w.j('POST', '/api/me/ops/sync', { deviceId: 'DEV-LOG-0001', money: 1000, diamonds: 10, level: 2 }, a.h);
    await w.j('POST', '/api/me/ops/sync', { deviceId: 'DEV-LOG-0001', money: 1500, diamonds: 60, level: 2, earn: { ad: 50 }, skewMs: 3_600_000, clockJumps: 2 }, a.h);
    await w.j('POST', '/api/me/ops/sync', { deviceId: 'DEV-LOG-0002', money: 5 }, { authorization: `Bearer ${b.token}` });
    const st: any = await (await w.j('GET', '/admin/ops/stats', undefined, w.L)).json(); expect(st).toMatchObject({ total: 2, guests: 1, registered: 1 }); expect(st.online5).toBe(2);
    const act: any = await (await w.j('GET', '/admin/ops/players?activeMin=5', undefined, w.L)).json(); expect(act.players).toHaveLength(2);
    const g: any = await (await w.j('GET', '/admin/ops/players?kind=guest', undefined, w.L)).json(); expect(g.players.map((x: any) => x.username)).toEqual(['Misafir5555']);
    const lg: any = await (await w.j('GET', `/admin/ops/logs?uid=${a.id}&cat=elmas&dir=in`, undefined, w.L)).json(); expect(lg.rows).toHaveLength(1); expect(lg.rows[0].title).toContain('Elmas eklendi +50'); expect(lg.rows[0].detail).toContain('ad:50');
    const q: any = await (await w.j('GET', '/admin/ops/logs?q=logcu1&cat=giris', undefined, w.L)).json(); expect(q.rows.length).toBeGreaterThan(0);
    const sus: any = await (await w.j('GET', '/admin/ops/suspects?status=open', undefined, w.L)).json(); const kinds = sus.suspects.map((x: any) => x.kind); expect(kinds).toContain('clock_skew'); expect(kinds).toContain('clock_jump'); w.close();
  });
  it('klasik ayar paneli konsola gömülebilir (frame-ancestors self) ve konsol kendisi gömülemez', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token', legacyDirectBan: true }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const k = await fetch(base + '/yonetim/klasik'); expect(k.status).toBe(200); expect(k.headers.get('content-security-policy')).toContain("frame-ancestors 'self'"); expect(await k.text()).toContain("sessionStorage.getItem('adm.tok')");
    const c = await fetch(base + '/yonetim'); expect(c.headers.get('content-security-policy')).toContain("frame-ancestors 'none'"); expect(await c.text()).toContain('/yonetim/klasik'); server.close();
  });
});
