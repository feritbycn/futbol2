import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { pct1, parts } from '../web-app/src/ui/WarPerf';
import { groupSys, newsView } from '../web-app/src/screens/clanCenter';
import { teamRows } from '../web-app/src/screens/clanWars';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

describe('V4.3.236: hesaplama sürerken klan sırası gizli', () => {
  it('keşfet, AI klan ayrıntısı ve klan profili sıra/puan vermez; hesaplama bitince geri gelir', async () => {
    const H = 3600_000; const store: any = new MemoryStore(); let t = Date.UTC(2023, 10, 19, 21, 0) + 10 * 60_000; /* Pazartesi 00:10 İstanbul */ const { server } = createApp(store, { jwtSecret: 'k', adminToken: 'adm', now: () => t } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(url + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: (await r.json().catch(() => null)) as any }; };
    const u = (await j('POST', '/api/register', { username: 'hesap1', password: 'secret1' })).d; const h = { authorization: 'Bearer ' + u.token }; await store.kvPut(`level:${u.user.id}`, 30);
    const cl = await j('POST', '/api/clan', { name: 'Hesap Klanı', tag: 'HSP', crest: '01', joinMode: 'open' }, h); expect(cl.s, JSON.stringify(cl.d)).toBe(200);
    const q = '/api/clans/search?sort=points&limit=50'; const a = (await j('GET', q, undefined, h)).d; expect(a.calculating).toBe(true); expect(a.items.filter((c: any) => c.sim).length).toBeGreaterThan(3);
    for (const c of a.items) { expect(c.rank || 0).toBe(0); expect(c.points || 0).toBe(0); }
    const sid = a.items.find((c: any) => c.sim).sid; const s1 = (await j('GET', '/api/clan/sim/' + sid, undefined, h)).d; expect(s1).toMatchObject({ points: 0, calculating: true });
    const p1 = (await j('GET', '/api/clans/' + cl.d.id, undefined, h)).d; expect(p1).toMatchObject({ calculating: true, rankStatus: 'Puanlar hesaplanıyor' }); expect(p1.rank || 0).toBe(0);
    t += 4 * H; const b = (await j('GET', q, undefined, h)).d; expect(b.calculating).toBeUndefined(); expect(b.items.every((c: any) => !c.calculating)).toBe(true); expect((await j('GET', '/api/clan/sim/' + sid, undefined, h)).d.calculating).toBeUndefined(); expect((await j('GET', '/api/clans/' + cl.d.id, undefined, h)).d.calculating).toBeFalsy();
    server.close();
  });
});
describe('V4.3.236: klan ekranı görünüm mantığı', () => {
  it('oran tek ondalık, çubuk gerçek sayılara orantılı', () => { expect(pct1(187, 349)).toBe('%53,6'); expect(pct1(0, 0)).toBe('—'); const [w, d, l] = parts(187, 14, 148); expect(w + d + l).toBeCloseTo(100, 6); expect(w / d).toBeCloseTo(187 / 14, 6); expect(parts(0, 0, 0)).toEqual([0, 0, 0]); });
  it('ekip satırları yalnız gerçek kayıtlardan; kurulmamış ekip savaşta görünmez', () => {
    expect(teamRows({ actives: [], queues: [], counts: { teams: 0, waiting: 3 } })).toEqual([{ k: 'wait', n: 3, size: 5 }]);
    expect(teamRows({ actives: [{ side: 'b', size: 5, rosterA: [1], rosterB: [1, 2, 3, 4, 5] }], queues: [{ size: 5, roster: [6, 7, 8, 9, 10] }], counts: { teams: 1, waiting: 0 } }).map((x) => x.k)).toEqual(['war', 'queue', 'ready']); expect(teamRows({})).toEqual([]);
  });
  it('ardışık aynı sistem mesajları gruplanır, hiçbir kayıt kaybolmaz', () => {
    const s = (id: number, body: string) => ({ id, uid: 0, system: true, body }); const l = [s(1, 'A'), s(2, 'A'), { id: 3, uid: 5, body: 'A' }, s(4, 'A'), s(5, 'B')]; const g: any[] = groupSys(l);
    expect(g.map((x) => (x.sys ? x.sys.length : 'm'))).toEqual([2, 'm', 1, 1]); expect(g.flatMap((x) => x.sys || [x.m])).toEqual(l);
  });
  it('haber: sonuç etiketi ve skor yalnız kayıttan', () => {
    const ts = Date.now(); const r = newsView({ type: 'war_result', ts, data: { opponent: 'X', size: 5, result: 'L', mine: 7, theirs: 7 } }); expect(r.badge).toEqual({ t: 'Averajla mağlubiyet', c: 'r' }); expect(r.lines.join('|')).toContain('Skor: 7–7'); expect(r.lines.join('|')).not.toContain('Ödül');
    expect(newsView({ type: 'war_result', ts, data: { opponent: 'X' } }).badge).toBeUndefined();
  });
  it('11 sekme korunur, Yönetim dişli simgeli', () => { const c = rd('web-app/src/screens/clanCenter.tsx') + rd('web-app/src/screens/clanv2.tsx'); for (const k of ['overview', 'members', 'apps', 'invite', 'wars', 'tournaments', 'chat', 'news', 'finance', 'donate', 'manage']) expect(c).toContain(`'${k}'`); expect(c).toMatch(/k === 'manage' && <Icon name="gear"/); });
});
