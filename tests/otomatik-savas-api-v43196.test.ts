import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
const realFetch = fetch; let TAG = 0; const tagN = (n: number) => 'BCDFGHJKLMNPRSTVYZ'[Math.floor(n / 26) % 18] + 'BCDFGHJKLMNPRSTVYZ'[n % 18] + 'KZ';
async function boot() {
  const store: any = new MemoryStore(); const { server } = createApp(store, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token' } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await realFetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b === undefined ? undefined : JSON.stringify(b) }); let d: any = null; try { d = await r.json(); } catch { /* */ } return { status: r.status, d }; };
  return { store, j, close: () => server.close() };
}
async function leader(x: any, name: string, diamonds: number) {
  const u = (await x.j('POST', '/api/register', { username: name, password: 'secret12' })).d; const h = { authorization: `Bearer ${u.token}` }; await x.store.kvPut(`level:${u.user.id}`, 30); await x.store.kvPut(`prof:${u.user.id}`, { uid: u.user.id, at: Date.now(), diamonds });
  const c = await x.j('POST', '/api/clan', { name: 'Klan ' + name, tag: tagN(++TAG), crest: '01', joinMode: 'open' }, h); expect(c.status, JSON.stringify(c.d)).toBe(200); return { id: u.user.id as number, h };
}
const op = () => 'op' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
const PACKS: [string, number, number][] = [['p1', 1, 3], ['p5', 5, 13], ['p10', 10, 25], ['p20', 20, 45], ['p50', 50, 100]];

describe('V4.3.196 Otomatik Savaş satın alma: gerçek API', () => {
  it('tüm paketler × yenileme açık/kapalı (maxRenew sayısal 0 ve sınırlı) başarıyla satın alınır, fiyat/hak doğru', async () => {
    const x = await boot(); let n = 0;
    for (const [id, wars, dia] of PACKS) for (const renew of [false, true]) for (const maxRenew of renew ? [0, 3] : [0]) {
      const L = await leader(x, `Ld${n++}`, 100000); const g = await x.j('GET', '/api/autowar', undefined, L.h); expect(g.d.build).toBe('V4.3.212');
      const r = await x.j('POST', '/api/autowar/buy', { packId: id, opId: op(), renew, maxRenew }, L.h);
      expect(r.status, JSON.stringify(r.d)).toBe(200); expect(r.d.ok).toBe(true); expect(r.d.state.left).toBe(wars); expect(r.d.state.spent).toBe(dia); expect(r.d.balance).toBe(100000 - dia);
      expect(!!r.d.state.renew?.on).toBe(renew); if (renew) expect(r.d.state.renew.max).toBe(maxRenew);
      const deb = await x.j('GET', '/api/autowar/debits', undefined, L.h); expect(deb.d.items.length).toBe(1); expect(deb.d.items[0].amount).toBe(dia);
    }
    x.close();
  });
  it('bağlantı hatası sonrası aynı opId ile tekrar: elmas yalnız bir kez düşer, hak bir kez eklenir', async () => {
    const x = await boot(); const L = await leader(x, 'Tekrar', 1000); const id = op();
    const a = await x.j('POST', '/api/autowar/buy', { packId: 'p10', opId: id, renew: true, maxRenew: 0 }, L.h);
    const b = await x.j('POST', '/api/autowar/buy', { packId: 'p10', opId: id, renew: true, maxRenew: 0 }, L.h);
    const [c, d] = await Promise.all([x.j('POST', '/api/autowar/buy', { packId: 'p10', opId: id, renew: true, maxRenew: 0 }, L.h), x.j('POST', '/api/autowar/buy', { packId: 'p10', opId: id, renew: true, maxRenew: 0 }, L.h)]);
    expect(a.d.ok && b.d.ok && c.d.ok && d.d.ok).toBe(true); expect(b.d.replay).toBe(true);
    const deb = await x.j('GET', '/api/autowar/debits', undefined, L.h); expect(deb.d.items.length).toBe(1); expect(deb.d.items[0].amount).toBe(25);
    const g = await x.j('GET', '/api/autowar', undefined, L.h); expect(g.d.state.left).toBe(10); expect(g.d.balance).toBe(975);
    x.close();
  });
  it('geçersiz parametre: hangi alan ve neden reddedildiği döner, yönetim loguna yazılır, elmas düşmez', async () => {
    const x = await boot(); const L = await leader(x, 'Gecersiz', 1000);
    const cases: [any, string][] = [[{ packId: 'p10', opId: op(), renew: true, maxRenew: null }, 'maxRenew'], [{ packId: 'p10', opId: op(), renew: 'true' }, 'renew'], [{ packId: 'p10', opId: 'kisa' }, 'opId'], [{ packId: 5, opId: op() }, 'packId'], [{ packId: 'p10', opId: op(), maxRenew: 2.5 }, 'maxRenew'], [{ opId: op() }, 'packId']];
    for (const [body, field] of cases) { const r = await x.j('POST', '/api/autowar/buy', body, L.h); expect(r.status).toBe(400); expect(r.d.error).toBe('invalid'); expect(r.d.field).toBe(field); expect(String(r.d.reason).length).toBeGreaterThan(10); }
    const logs = ((await x.store.kvGet('autowar:log:all')) || []) as any[]; const bad = logs.filter((l) => l.kind === 'buy_invalid'); expect(bad.length).toBe(cases.length); expect(bad.some((l) => String(l.detail).startsWith('maxRenew:'))).toBe(true);
    const deb = await x.j('GET', '/api/autowar/debits', undefined, L.h); expect(deb.d.items.length).toBe(0); expect((await x.j('GET', '/api/autowar', undefined, L.h)).d.balance).toBe(1000);
    x.close();
  });
  it('yetki ve fiyat kontrolleri aynı: yetersiz bakiye ve yetkisiz üye reddedilir', async () => {
    const x = await boot(); const L = await leader(x, 'Yetki', 50); const r = await x.j('POST', '/api/autowar/buy', { packId: 'p50', opId: op(), renew: false, maxRenew: 0 }, L.h); expect(r.d.error).toBe('insufficient');
    const o = await leader(x, 'Yabanci', 500); const noClan = (await x.j('POST', '/api/register', { username: 'Klansiz', password: 'secret12' })).d; const r2 = await x.j('POST', '/api/autowar/buy', { packId: 'p1', opId: op() }, { authorization: `Bearer ${noClan.token}` }); expect(r2.d.error).toBe('no_clan'); void o; x.close();
  });
  it('istemci: sayısal 0, kalıcı opId, ayrıntılı hata metni', () => {
    const b = readFileSync('web-app/src/ui/AutoWarBtn.tsx', 'utf8'); const a = readFileSync('web-app/src/game/autoWar.ts', 'utf8');
    expect(b).toContain('opIdFor('); expect(b).toContain('clearOpId'); expect(b).toContain('Number.isInteger(max)'); expect(b).toContain('r.data.field'); expect(a).toContain('randomUUID'); expect(a).toContain('isRetryable');
  });
});
