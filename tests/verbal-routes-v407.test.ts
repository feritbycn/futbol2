import { describe, it, expect } from 'vitest';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)
const AT = { 'x-admin-token': 'boot-token' };
async function boot() {
  let t = Date.UTC(2026, 11, 16, 12, 0, 0); const st: any = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'boot-token', now: () => t } as any) as any; await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const j = async (m: string, p: string, b?: any, h: any = {}) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined }); return { status: r.status, body: (await r.json().catch(() => ({}))) as any }; };
  const reg = async (n: string) => { const u = (await j('POST', '/api/register', { username: n, password: 'secret12' })).body; return { id: u.user?.id ?? u.id, h: { authorization: `Bearer ${u.token}` } }; };
  return { j, reg, st, set: (v: number) => { t = v; }, get: () => t, close: () => server.close() };
}
describe('Aşama 20-22: sözlü anlaşma uçları (HTTP)', () => {
  it('yetkisiz reddedilir; ayarlar doğrulanır ve gerekçe ister; kapalı dönemde tam akış: aç → rakip +5 → reklam başlat → bildirim deep link → okunmamış', async () => {
    const x = await boot(); const { j, reg } = x;
    expect((await j('GET', '/api/vd/mine')).status).toBe(401); expect((await j('GET', '/admin/vd/cfg')).status).toBe(401);
    const c = await j('GET', '/admin/vd/cfg', undefined, AT); expect(c.body.cfg).toMatchObject({ startMin: 5, startMax: 15, rivalStep: 5, adStep: 5, floor: 5, cap: 50 });
    expect((await j('PUT', '/admin/vd/cfg', { cfg: { startMin: 20, startMax: 10 }, reason: 'deneme' }, AT)).status).toBe(400); expect((await j('PUT', '/admin/vd/cfg', { cfg: { evalWindowMin: 15 }, reason: '' }, AT)).status).toBe(400);
    expect((await j('PUT', '/admin/vd/cfg', { cfg: { evalWindowMin: 15 }, reason: 'deneme' }, AT)).body.cfg.evalWindowMin).toBe(15);
    const A = await reg('vdA' + Date.now() % 1e6), B = await reg('vdB' + Date.now() % 1e6);
    // kapalı bir an bul
    let found = false; for (let h = 0; h < 24 * 8 && !found; h++) { x.set(Date.UTC(2026, 11, 14, 0, 0, 0) + h * 3600_000); const w = (await j('GET', '/api/vd/cfg', undefined, A.h)).body.window; if (!w.open) found = true; } expect(found).toBe(true);
    const offer = { fee: 100000, salary: 2000, seasons: 3, signing: 0 }; const o = await j('POST', '/api/vd/open', { playerId: 'PL-1', playerName: 'Test Oyuncu', fromClub: 'Eski FK', offer }, A.h); expect(o.status).toBe(200); const id = o.body.deal.id; const r0 = o.body.deal.risk; expect(r0).toBeGreaterThanOrEqual(5); expect(r0).toBeLessThanOrEqual(15);
    expect((await j('POST', '/api/vd/open', { playerId: 'PL-1', fromClub: 'Eski FK', offer }, A.h)).body.error).toBe('exists');
    const self = await j('POST', `/api/vd/deal/${id}/rival`, { club: 'X', offer: { ...offer, fee: 9e6 } }, A.h); expect(self.body.error).toBe('self_rival');
    const small = await j('POST', `/api/vd/deal/${id}/rival`, { club: 'B FK', offer: { ...offer, fee: 100100 } }, B.h); expect(small.body.error).toBe('not_better');
    const rv = await j('POST', `/api/vd/deal/${id}/rival`, { club: 'B FK', offer: { ...offer, fee: 9e6 } }, B.h); expect(rv.body.counted).toBe(true);
    const mine = await j('GET', '/api/vd/mine', undefined, A.h); expect(mine.body.unread).toBe(1); const d = mine.body.rows[0].deal; expect(d.risk).toBe(r0 + 5); expect(d.adRights).toBe(1); expect(JSON.stringify(d.rivals)).not.toContain('9000000'); // rakip sözleşme değerleri gizli
    const ev = (await j('GET', '/api/vd/events', undefined, A.h)).body.events[0]; expect(ev.link).toContain(`/deal/${id}?p=PL-1&e=${ev.id}`); expect(ev.text).toContain(`Risk %${r0} → %${r0 + 5}`);
    expect((await j('GET', `/api/vd/deal/${id}`, undefined, B.h)).status).toBe(404); // başka oyuncu anlaşmayı göremez
    const inbox = (await j('GET', '/api/push/inbox', undefined, A.h)).body; const it = (Array.isArray(inbox) ? inbox : inbox.items || []).find((x: any) => String(x.go) === 'vdDeal'); expect(it).toBeTruthy(); expect(it.params?.deal).toBe(id); // bildirim merkezinde doğrudan anlaşma ekranına gider
    const ad = await j('POST', `/api/vd/deal/${id}/ad/start`, undefined, A.h); expect(ad.status).toBe(200); expect(ad.body.after).toBe(r0); expect(ad.body.nonce).toMatch(/^v[0-9a-f]{32}$/);
    const fake = await j('GET', `/api/ads/ssv?custom_data=${ad.body.nonce}&user_id=${A.id}&transaction_id=tx1&ad_unit=u`); expect(fake.status).toBe(400); expect((await j('GET', `/api/vd/deal/${id}`, undefined, A.h)).body.deal.risk).toBe(r0 + 5); // imzasız SSV ödül vermez
    expect((await j('POST', '/api/vd/watch', { playerId: 'PL-2', on: true }, A.h)).body.watch).toEqual(['PL-2']); expect((await j('POST', `/api/vd/deal/${id}/withdraw`, undefined, A.h)).body.ok).toBe(true);
    x.close();
  }, 60000);
  it('açık dönemde sözlü anlaşma açılamaz (mevcut satın al/teklif kuralları geçerli)', async () => {
    const x = await boot(); const { j, reg } = x; const A = await reg('vdC' + Date.now() % 1e6); let found = false; for (let h = 0; h < 24 * 8 && !found; h++) { x.set(Date.UTC(2026, 11, 14, 0, 0, 0) + h * 3600_000); const w = (await j('GET', '/api/vd/cfg', undefined, A.h)).body.window; if (w.open) found = true; }
    if (!found) { x.close(); return; } const r = await j('POST', '/api/vd/open', { playerId: 'PL-9', fromClub: 'K', offer: { fee: 1, salary: 1, seasons: 1, signing: 0 } }, A.h); expect(r.body.error).toBe('window_open'); x.close();
  }, 60000);
});
