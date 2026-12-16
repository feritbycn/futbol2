import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { ClanService } from '../server/src/clan';
const BIG_DON = { donate: { min: 100, max: 100_000_000, daily: 100_000_000, weekly: 100_000_000 } }; // eski testler büyük bağış kullanır; üretim sınırı ayrıca clanpow-v437.test.ts'de sınanır

const DAY = 86_400_000; const T0 = Date.UTC(2026, 0, 5, 9);
async function mk() {
  const st = new MemoryStore(); const clock = { t: T0 }; const svc = new ClanService(st, () => clock.t); const ids: number[] = [];
  for (let i = 0; i < 3; i++) ids.push(((await st.createUser({ username: `fn${i}`, passHash: 'x', guest: false })) as any).id);
  const c: any = await svc.createClan(ids[0], 'fn0', { name: 'Finans', tag: 'FNS', joinMode: 'open' }); await svc.join(ids[1], 'fn1', c.id); await svc.join(ids[2], 'fn2', c.id);
  for (const u of ids) await svc.creditWallet(u, 100_000, 'earned', `seed${u}`); return { st, svc, clock, ids, cid: c.id as number };
}
describe('18/64 klan finans merkezi', () => {
  it('eşzamanlı bağışlar: bakiye = toplam, defter zinciri doğrulanır, cüzdan eksiye düşmez; aynı istek anahtarı tek bağış', async () => {
    const { svc, ids, cid } = await mk(); await svc.setCfg(BIG_DON, 't'); const rs = await Promise.all([...ids.map((u) => svc.donate(u, 40_000)), ...ids.map((u) => svc.donate(u, 40_000)), ...ids.map((u) => svc.donate(u, 40_000))]);
    const ok = rs.filter((r: any) => r.ok).length; expect(ok).toBe(6); expect(rs.filter((r: any) => r.error === 'insufficient_earned').length).toBe(3); // her hesap 100k → 2×40k
    for (const u of ids) { const w = await svc.wallet(u); expect(w.balance).toBe(20_000); expect(w.earned).toBe(20_000); }
    const f0: any = await svc.financeSummary(ids[0]); expect(f0.categories.find((x: any) => x.source === 'donation')).toMatchObject({ in: 240_000, n: 6 }); expect((await svc.getPublic(cid))!.balance).toBe(f0.totalIn - f0.totalOut); expect(await svc.verifyLedger(cid)).toMatchObject({ ok: true, balanceOk: true });
    const a = await svc.donate(ids[0], 5_000, 'idem-key-0001'); const b = await svc.donate(ids[0], 5_000, 'idem-key-0001'); expect(a).toMatchObject({ ok: true }); expect(b).toMatchObject({ ok: true, replay: true, entry: (a as any).entry });
    expect((await svc.wallet(ids[0])).balance).toBe(15_000); expect((await svc.financeSummary(ids[0])).categories.find((x: any) => x.source === 'donation').in).toBe(245_000);
  });
  it('kazanılmamış (yönetici düzeltmesi) TL bağışlanamaz; cüzdan değişmez', async () => {
    const { svc, st } = await mk(); const u = ((await st.createUser({ username: 'adm', passHash: 'x', guest: false })) as any).id; const c: any = await svc.createClan(u, 'adm', { name: 'Adm', tag: 'ADM', joinMode: 'open' }); void c;
    await svc.creditWallet(u, 50_000, 'admin', 'a1'); expect(await svc.donate(u, 1_000)).toMatchObject({ error: 'insufficient_earned' }); expect((await svc.wallet(u)).balance).toBe(50_000);
  });
  it('finans özeti: kategori ve gün/ay serileri defterle birebir, 500+ kayıt kesilmez; CSV tüm kayıtları verir', async () => {
    const { svc, ids, cid, clock } = await mk(); await svc.setCfg(BIG_DON, 't'); for (let i = 0; i < 6; i++) { await svc.creditWallet(ids[0], 1_000_000, 'earned', `big${i}`); } let n = 0;
    for (let i = 0; i < 520; i++) { clock.t += 60_000; const r: any = await svc.donate(ids[0], 100); if (r.ok) n++; }
    expect(n).toBe(520); const f: any = await svc.financeSummary(ids[0]); const don = f.categories.find((x: any) => x.source === 'donation'); expect(f.entries).toBe(520 + f.categories.filter((x: any) => x.source !== 'donation').reduce((s: number, x: any) => s + x.n, 0)); expect(don.n).toBe(520); expect(f.categories.find((x: any) => x.source === 'donation')).toMatchObject({ in: 52_000, n: 520 });
    expect(f.daily.reduce((x: number, r: any) => x + r.in, 0)).toBe(f.totalIn); expect(f.monthly.reduce((x: number, r: any) => x + r.in, 0)).toBe(f.totalIn); expect(f.chain).toMatchObject({ ok: true, balanceOk: true });
    const csv = (await svc.ledgerCsv(ids[0])) as string; expect(csv.split('\n').length).toBe(f.entries + 1); expect(await svc.ledgerCsv(ids[1])).toMatchObject({ error: 'forbidden' }); void cid;
  });
});
