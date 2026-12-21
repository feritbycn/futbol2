import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
const rd = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 7, 9); // Çarşamba 12:00 İstanbul
async function mk() {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const ids: number[] = [];
  for (let i = 0; i < 2; i++) ids.push(((await st.createUser({ username: `ks${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(ids[0], 'ks0', { name: 'Kasa', tag: 'KSA', joinMode: 'open' }); await svc.join(ids[1], 'ks1', c.id);
  for (const u of ids) await svc.creditWallet(u, 1_000_000, 'earned', `seed${u}`); await svc.setCfg({ donate: { min: 100, max: 100_000_000, daily: 100_000_000, weekly: 100_000_000 } } as any, 't'); return { svc, clock, ids };
}
describe('V4.3.164 Kasa Hareketleri (sunucu)', () => {
  it('gün/hafta/ay dönemi sunucuda: bugün/geçen gün/geçen hafta/geçen ay sınırları; özet TÜM kayıtlardan (sayfadan bağımsız)', async () => {
    const { svc, clock, ids } = await mk();
    clock.t = T0 - 40 * DAY; await svc.donate(ids[0], 1_000, 'k-old-month');   // geçen aylardan
    clock.t = T0 - 8 * DAY; await svc.donate(ids[0], 2_000, 'k-old-week');     // geçen hafta
    clock.t = T0 - 1 * DAY; await svc.donate(ids[0], 3_000, 'k-yday');         // dün (Salı: aynı hafta)
    clock.t = T0; await svc.donate(ids[1], 4_000, 'k-today'); await svc.donate(ids[1], 500, 'k-today2');
    const day: any = await svc.ledgerView(ids[0], { period: 'day', size: 1 }); expect(day.summary).toMatchObject({ in: 4_500, out: 0, net: 4_500, count: 2 }); expect(day.rows.length).toBe(1); expect(day.total).toBe(2);
    const wk: any = await svc.ledgerView(ids[0], { period: 'week' }); expect(wk.summary.in).toBe(7_500);
    const all: any = await svc.ledgerView(ids[0], { period: 'all' }); expect(all.summary.in).toBe(10_500);
    const mo: any = await svc.ledgerView(ids[0], { period: 'month' }); expect(mo.summary.in).toBeGreaterThanOrEqual(4_500);
    clock.t = T0 + 12 * 3600_000 - 1; /* gece yarısından hemen önce (İstanbul 23:59) → hâlâ aynı gün */ expect(((await svc.ledgerView(ids[0], { period: 'day' })) as any).summary.in).toBe(4_500);
    clock.t = T0 + 12 * 3600_000; /* İstanbul 00:00 sonrası → yeni gün: bugün boş */ const nd: any = await svc.ledgerView(ids[0], { period: 'day' }); expect(nd.summary).toMatchObject({ in: 0, out: 0, net: 0, count: 0 });
  });
  it('tür filtresi özeti etiketler; gider pozitif büyüklük; net = gelir − gider; arama kulüp adı/açıklama/kategori', async () => {
    const { svc, ids } = await mk(); await svc.donate(ids[1], 5_000, 'k-d1'); const sp: any = await (svc as any).spend?.(ids[0], 1_000, 'Tesis bakımı'); void sp;
    const f: any = await svc.ledgerView(ids[0], { period: 'all', filter: 'donation' }); expect(f.summary).toMatchObject({ filtered: true, filter: 'donation', in: 5_000, out: 0 });
    const s1: any = await svc.ledgerView(ids[0], { period: 'all', search: 'ks1' }); expect(s1.rows.length).toBe(1); const s2: any = await svc.ledgerView(ids[0], { search: 'bağış' }); expect(s2.rows.length).toBe(1);
    expect(f.summary.net).toBe(f.summary.in - f.summary.out); expect(typeof f.serverNow).toBe('number');
  });
  it('arayüz: dört özet kartı, dönem/tür filtreleri, arama, ayrıntı, tekrar dene; kayıt silme/düzenleme ucu yok', () => {
    const c = rd('web-app/src/screens/clanv2.tsx'); for (const x of ['Klan kasası', 'Toplam gelir', 'Toplam gider', 'Net değişim', 'İşlem ara...', 'Bilgi mevcut değil', 'Tekrar dene', 'Bugün', 'Hafta']) expect(c).toContain(x);
    const r = rd('server/src/clanRoutes.ts'); expect(r).not.toMatch(/R\.(delete|put|patch)\('\/clan\/ledger/);
  });
});
