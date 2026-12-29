import { describe, it, expect, afterEach } from 'vitest';
import type { AddressInfo } from 'node:net';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import * as AP from '../web-app/src/game/adPause';
import * as A from '../web-app/src/game/ads';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8'); const END = Date.parse('2027-01-28T00:00:00+03:00');
describe('V4.3.243 reklam arası', () => {
  it('28 Ocak 00:00’a kadar bütün reklam başlatma uçları kapalı, sonra kendiliğinden açık; admin değiştirir; ayarlar/ödüller korunur', async () => {
    const st = new MemoryStore(); let t = END - 30 * 86_400_000; const app = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'adm', now: () => t, adPauseUntil: END } as any) as any; await new Promise<void>((r) => app.server.listen(0, r)); const base = `http://127.0.0.1:${(app.server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: (await r.json().catch(() => null)) as any }; };
    const u = (await j('POST', '/api/register', { username: 'Oyuncu', password: 'secret1' })).d; const h = { authorization: `Bearer ${u.token}` }, adm = { 'x-admin-token': 'adm' }; await st.kvPut(`level:${u.user.id}`, 30); await st.kvPut('adfree:cfg', { v: 1, enabled: true, startLevel: 6, every: 7, unitId: 'ca-app-pub-1/2', sale: {} });
    expect((await j('GET', '/api/ads/pause')).d).toMatchObject({ paused: true, until: END });
    const starts: [string, any, string][] = [['/api/disc/ad/start', { cat: 'health', pid: 'p1' }, 'ads_disabled'], ['/api/adpack/start', { gender: 'M' }, 'disabled'], ['/api/clan/don/ad/start', {}, 'ads_disabled'], ['/api/ads/start', {}, 'ads_disabled'], ['/api/vd/deal/x/ad/start', {}, 'ads_off']];
    for (const [p, b, e] of starts) { const r = await j('POST', p, b, h); expect([p, r.s, r.d.error, r.d.until]).toEqual([p, 409, e, END]); }
    const ps = (await j('GET', '/api/adpack/state', undefined, h)).d; expect(ps.enabled).toBe(false); expect(ps.used).toBe(0); expect(Array.isArray(ps.grants)).toBe(true); const pc = (await j('GET', '/api/adfree/cfg')).d; expect([pc.enabled, pc.unitId, pc.adsPaused]).toEqual([true, '', true]);
    t = END - 1; expect((await j('GET', '/api/ads/pause')).d.paused).toBe(true); t = END; expect((await j('GET', '/api/ads/pause')).d).toMatchObject({ paused: false, until: 0 });
    for (const [p, b] of starts) expect((await j('POST', p, b, h)).d?.paused, p).toBeUndefined(); expect((await j('POST', '/api/adpack/start', { gender: 'M' }, h)).d.nonce || (await j('GET', '/api/adpack/state', undefined, h)).d.pending).toBeTruthy(); expect((await j('GET', '/api/adfree/cfg')).d.adsPaused).toBeUndefined();
    t = END - 5 * 86_400_000; expect((await j('PUT', '/admin/ads-pause', { until: 0, reason: 'erken' })).s).toBeGreaterThanOrEqual(401); expect((await j('PUT', '/admin/ads-pause', { until: 0, reason: '' }, adm)).d.error).toBe('reason_required'); expect((await j('PUT', '/admin/ads-pause', { until: t - 1, reason: 'geçmiş' }, adm)).d.error).toBe('invalid_date');
    expect((await j('PUT', '/admin/ads-pause', { until: 0, reason: 'hesap açıldı' }, adm)).s).toBe(200); expect((await j('GET', '/api/ads/pause')).d.paused).toBe(false); expect((await j('PUT', '/admin/ads-pause', { until: END + 86_400_000, reason: 'uzatma' }, adm)).s).toBe(200); expect((await j('GET', '/api/ads/pause')).d.until).toBe(END + 86_400_000); app.server.close();
  }, 60_000);
  afterEach(() => { AP.setAdPause(0); delete (globalThis as any).__fiEnv; });
  it('istemci: ara sürerken reklam hiç istenmez; süre dolunca aynı oturumda açılır', async () => { (globalThis as any).__fiEnv = { DEV: true }; expect(A.adMode()).toBe('test'); AP.setAdPause(Date.now() + 40); expect(A.adMode()).toBe('off'); expect(await A.playAd({ cat: 'health', pid: 'x' })).toEqual({ ok: false, err: 'ads_paused' }); await new Promise((r) => setTimeout(r, 60)); expect(A.adMode()).toBe('test'); AP.setAdPause(END); expect(AP.adPauseText(true)).toContain('28 Ocak 2027'); });
  it('üretim varsayılanı 28 Ocak 2027; reklam arası uçları reklam uçlarından önce kayıtlı', () => { expect(rd('server/src/index.ts')).toContain('2027-01-28T00:00:00+03:00'); const a = rd('server/src/app.ts'); expect(a.indexOf('registerAdPause(app')).toBeLessThan(a.indexOf('registerDisc(app')); expect(a.indexOf('registerAdPause(app')).toBeLessThan(a.indexOf('registerClan(app')); expect(a.indexOf('registerAdPause(app')).toBeLessThan(a.indexOf("'/api/vd/deal/:id/ad/start'") < 0 ? 1e9 : a.indexOf("'/api/vd/deal/:id/ad/start'")); });
});
