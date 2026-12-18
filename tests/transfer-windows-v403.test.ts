import './gmcardpatch';
import { nearestValid } from '@fi/shared';
import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { TransferWindows } from '../server/src/transferWindows';
import { GlobalMarket } from '../server/src/gmarket';
import { createApp } from '../server/src/app';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)

const ist = (y: number, m: number, d: number, h = 0, mi = 0) => S.localToUtc(y, m - 1, d, h) + mi * 60_000;
const snap = { name: 'X', ovr: 75, age: 24, potential: 80, seasonsLeft: 2, position: 'ST', nationality: 'TR', gender: 'M' as const };
function mk(t0 = ist(2026, 12, 15, 10)) { let t = t0; const st = new MemoryStore() as any; const tw = new TransferWindows(st, () => t); return { st, tw, set: (x: number) => { t = x; }, adv: (ms: number) => { t += ms; }, now: () => t }; }

describe('V4.0.3 sunucu transfer dönemi yönetimi', () => {
  it('durum yalnız sunucu saatinden; yeni örnek (yeniden başlatma) aynı durumu verir; online ve klan ayrı yapılandırma/kimlik', async () => {
    const w = mk(); const a = await w.tw.status('online'); expect(a.open).toBe(true); expect(a.periodId).toBe('online:2026-W51');
    const again = await new TransferWindows(w.st, () => w.now()).status('online'); expect(again).toEqual(a);
    await w.tw.plan('clan', 'block', { from: w.now() + 1000, to: w.now() + 5 * 3600_000 }, 'admin', 'bakım'); w.adv(2000);
    expect((await w.tw.status('clan')).open).toBe(false); expect((await w.tw.status('online')).open).toBe(true); expect((await w.tw.status('clan')).periodId).not.toBe((await w.tw.status('online')).periodId);
  });
  it('kapı: kapalı dönemde reddedilir (window_closed), açık dönemde dönem kimliği döner', async () => {
    const w = mk(ist(2026, 12, 18, 12)); const g: any = await w.tw.gate('online'); expect(g).toMatchObject({ ok: false, err: 'window_closed' }); expect(g.status.nextOpenAt).toBe(ist(2026, 12, 21));
    w.set(ist(2026, 12, 21, 0)); expect(await w.tw.gate('online')).toMatchObject({ ok: true, periodId: 'online:2026-W52' });
  });
  it('yönetici değişiklikleri gerekçe ister, denetim kaydına önceki/sonraki ile yazılır; geçmiş/aktif dönem bozulmaz', async () => {
    const w = mk(); expect((await w.tw.plan('online', 'extra', { from: w.now() + 86400_000, to: w.now() + 2 * 86400_000 }, 'admin', '')).ok).toBe(false);
    const p = await w.tw.plan('online', 'extra', { id: 'Bayram', from: ist(2026, 12, 19), to: ist(2026, 12, 20) }, 'admin', 'özel hafta sonu'); expect(p).toEqual({ ok: true, id: 'Bayram' });
    expect(await w.tw.plan('online', 'extra', { from: w.now() - 1000, to: w.now() + 1000 }, 'admin', 'geçmiş')).toEqual({ ok: false, err: 'must_be_future' });
    expect((await w.tw.plan('online', 'extra', { id: 'Z', from: ist(2026, 12, 19, 5), to: ist(2026, 12, 19, 8) }, 'admin', 'çakışma')).err).toBe('overlap');
    w.set(ist(2026, 12, 19, 12)); const st = await w.tw.status('online'); expect(st.open).toBe(true); expect(st.source).toBe('extra'); expect(st.periodId).toBe('online:Bayram');
    expect((await w.tw.remove('online', 'Bayram', 'admin', 'sil')).err).toBe('already_started');
    const au = await w.tw.audit(); expect(au[0]).toMatchObject({ scope: 'online', action: 'plan_extra', actor: 'admin' }); expect(au[0].after).toMatchObject({ id: 'Bayram' });
  });
  it('haftalık düzen değişikliği yalnız sonraki haftadan geçerli; mevcut dönem ve teklifler aynen kalır', async () => {
    const w = mk(ist(2026, 12, 15, 10)); const r = await w.tw.setWeekly('online', { openDow: 0, closeDow: 4 }, 'admin', 'Cuma kapanış'); expect(r.ok).toBe(true);
    expect((await w.tw.status('online')).closeAt).toBe(ist(2026, 12, 17)); // bu hafta aynı
    w.set(ist(2026, 12, 17, 10)); expect((await w.tw.status('online')).open).toBe(false);
    w.set(ist(2026, 12, 22, 10)); const n = await w.tw.status('online'); expect(n.open).toBe(true); expect(n.closeAt).toBe(ist(2026, 12, 25));
    expect((await w.tw.setWeekly('online', { openDow: 2, closeDow: 2 }, 'admin', 'x1x')).ok).toBe(false);
  });
  it('aktif dönem yalnız uzatılabilir, kısaltılamaz; kapalıyken uzatılamaz', async () => {
    const w = mk(); expect((await w.tw.extend('online', ist(2026, 12, 16), 'admin', 'kısalt')).err).toBe('cannot_shorten'); expect((await w.tw.extend('online', ist(2026, 12, 18), 'admin', 'bir gün uzat')).ok).toBe(true);
    expect((await w.tw.status('online')).closeAt).toBe(ist(2026, 12, 18)); w.set(ist(2026, 12, 19, 10)); expect((await w.tw.extend('online', ist(2026, 12, 21), 'admin', 'kapalı')).err).toBe('not_open');
  });
});

describe('V4.3.125 Global Pazar transfer dönemlerinden bağımsız 7/24 açık (eski V4.0.3 kapalı dönem reddi kaldırıldı; kişisel/kulüp takas dönemleri ayrı sınanır)', () => {
  it('eski kapalı dönemde de ilan ve satın alma çalışır', async () => {
    let t = ist(2026, 12, 16, 22); const st = new MemoryStore() as any; const tw = new TransferWindows(st, () => t); const g = new GlobalMarket(st, () => t, () => 0.5, async () => true, undefined);
    const ref = nearestValid(S.refValue(snap)).down; const r = await g.list('s1', { assetId: 'a1', source: 'academy', snap, price: ref }); expect(r.ok).toBe(true);
    t = ist(2026, 12, 17, 1); // Perşembe 00:00 sonrası: kapalı
    expect((await tw.gate('online')).ok).toBe(false); expect((await g.list('s1', { assetId: 'a2', source: 'academy', snap, price: ref })).err).not.toBe('window_closed'); expect((await g.buy('b1', r.listing!.id)).err).not.toBe('window_closed');
    expect((await g.browse('b1', {})).total).toBeGreaterThanOrEqual(0); expect((g as any).cancel).toBeUndefined();
    t = ist(2026, 12, 22, 12); expect((await g.list('s1', { assetId: 'a2', source: 'academy', snap, price: ref })).ok).toBe(true);
  });
});

describe('V4.0.3 HTTP: durum ve yönetici uçları', () => {
  it('oyuncu durumu görür; yönetici gerekçeli planlar; yetkisiz erişim reddedilir; denetim görünür', async () => {
    const { server } = createApp(new MemoryStore(), { jwtSecret: 'k'.repeat(32), adminToken: 'bootstrap-token' }) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = (m: string, p: string, b?: any, h: any = {}) => fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); const L = { 'x-admin-token': 'bootstrap-token' };
    const u: any = await (await j('POST', '/api/register', { username: 'Tw1', password: 'secret1' })).json(); const h = { authorization: `Bearer ${u.token}` };
    expect((await j('GET', '/api/transfer/status')).status).toBe(401); const st: any = await (await j('GET', '/api/transfer/status', undefined, h)).json(); expect(st.online.tz).toBe('Europe/Istanbul'); expect(typeof st.now).toBe('number'); expect(st.online.periodId).toMatch(/^online:\d{4}-W\d\d$/);
    expect((await j('PUT', '/admin/transfer/windows/online', { action: 'block', from: Date.now() + 1e6, to: Date.now() + 2e6, reason: 'x' })).status).toBe(401);
    const bad: any = await (await j('PUT', '/admin/transfer/windows/online', { action: 'block', from: Date.now() + 1e6, to: Date.now() + 2e6, reason: '' }, L)).json(); expect(bad.ok).toBe(false); expect(bad.err).toBe('reason_required');
    const ok: any = await (await j('PUT', '/admin/transfer/windows/online', { action: 'block', from: Date.now() + 1e8, to: Date.now() + 2e8, reason: 'planlı bakım' }, L)).json(); expect(ok.ok).toBe(true);
    const ov: any = await (await j('GET', '/admin/transfer/windows', undefined, L)).json(); expect(ov.scopes.online.blocks).toHaveLength(1); expect(ov.audit[0].action).toBe('plan_block'); expect((await j('PUT', '/admin/transfer/windows/xx', {}, L)).status).toBe(400);
    server.close();
  });
});
