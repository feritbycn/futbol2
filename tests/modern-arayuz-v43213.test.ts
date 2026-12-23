import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../server/src/store';
import { createApp } from '../server/src/app';
import { catOf } from '../web-app/src/game/toastMgr';
const rd = (p: string) => readFileSync(p, 'utf8');
describe('V4.3.213 modern arayüz', () => {
  it('gelen teklif: sahibi teklif veren takımın adını görür, teklif veren karşı tarafı görmez', async () => {
    const st = new MemoryStore(); const { server } = createApp(st, { jwtSecret: 'k'.repeat(32), adminToken: 'adm' }); await new Promise<void>((r) => server.listen(0, r)); const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const j = async (m: string, p: string, h: any = {}, b?: any) => (await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...h }, body: b ? JSON.stringify(b) : undefined })).json() as any;
    await j('PUT', '/admin/flags/globalMarket', { 'x-admin-token': 'adm' }, { on: true, reason: 'test' });
    const reg = async (u: string) => { const r = await j('POST', '/api/register', {}, { username: u, password: 'sifre1234', country: 'TR' }); const h = { authorization: `Bearer ${r.token}` }; return { h, id: (await j('GET', '/api/me', h)).id as number }; };
    const a = await reg('satici1'), b = await reg('alici1'); const now = Date.now();
    await st.kvPut('td:d:X1', { id: 'X1', kind: 'offer', scope: 'online', status: 'open', listingId: 'L1', assetId: 'p1', owner: `u:${a.id}`, counter: `u:${b.id}`, initiator: `u:${b.id}`, price: 5000, periodId: 'x', createdAt: now, updatedAt: now, expiresAt: now + 3600_000 });
    const mine = (await j('GET', '/api/td/mine', a.h)).deals.find((d: any) => d.id === 'X1'); expect(mine.status + JSON.stringify(mine.from || null)).toMatch(/^open\{/); expect(mine.price).toBe(5000);
    const theirs = (await j('GET', '/api/td/mine', b.h)).deals.find((d: any) => d.id === 'X1'); expect(theirs).toBeTruthy(); expect(theirs.from).toBeUndefined(); server.close();
  });
  it('bildirim: başarılı işlem hata görünmez, gerçek hata kırmızı kalır', () => {
    for (const m of ['Çıkış yapıldı. Kulübün ve bağlantın korundu.', 'Harcama limiti kaydedildi.', 'Sözleşme yenilendi', 'Anlaşma sağlandı', 'Teklif kabul edildi', 'Antrenman tamamlandı']) expect(catOf(m), m).toBe('success');
    for (const m of ['Davet iptal edildi', 'Reddedildi', 'Arama iptal edildi.']) expect(catOf(m), m).toBe('info');
    for (const m of ['Yetersiz bakiye', 'Bağlantı hatası', 'Yedek geçersiz', 'İşlem başarısız', 'Bakiye yetersiz; teklif reddedildi']) expect(catOf(m), m).toBe('error');
  });
  it('teklif kabulü her yerde onay ister; kart gerçek kayıttan; test düğmesi yetkiye bağlı', () => {
    const o = rd('web-app/src/screens/offerDetail.tsx'); expect(o).toMatch(/if \(!\(await sellAsk\([^\n]*G\.acceptOffer/); expect(o).toContain('s.players.find((x) => x.id === o.playerId)'); expect(o).toContain('<PlayerDetail p={p}');
    const t = rd('web-app/src/ui/TransferDeals.tsx'); expect(t).toContain('squad.find((p) => p.id === x.assetId)'); expect(t.match(/action: 'accept'/g)!.length).toBe(1); expect(t).toMatch(/if \(await sellAsk\([^\n]*action: 'accept'/);
    for (const f of ['main', 'transferWindow']) expect(rd(`web-app/src/screens/${f}.tsx`)).not.toContain('G.acceptOffer'); expect(rd('web-app/src/screens/matchTimeCard.tsx')).toContain('ta.active && <button');
  });
});
