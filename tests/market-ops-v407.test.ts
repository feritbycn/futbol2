import './gmcardpatch';
import { describe, it, expect } from 'vitest';
import { GlobalMarket } from '../server/src/gmarket';
import { MarketOps } from '../server/src/marketOps';
import { CentralLedger } from '../server/src/ledger';
import { MemoryStore } from '../server/src/store';
import { poolFor, GM } from '@fi/shared';
const snap = { name: 'X', ovr: 75, age: 24, potential: 80, seasonsLeft: 2, position: 'ST', nationality: 'TR', gender: 'M' as const };
const buyerIn = (pool: string, not: string[]) => { for (let i = 0; i < 500; i++) { const u = `b${i}`; if (poolFor(u) === pool && !not.includes(u)) return u; } throw new Error('x'); };
describe('Aşama 38: transfer güvenliği ve analitik', () => {
  it('çift tekrarı + aykırı fiyat sinyali; kanıt var; karar gerekçeli; otomatik ban yok; defter ve elde tutma "veri yok"', async () => {
    let t = 1_700_000_000_000; const st = new MemoryStore() as any; const g = new GlobalMarket(st, () => t, () => 0.5); const led = new CentralLedger(st, () => t); const audits: any[] = []; const mo = new MarketOps(st, () => t, led, (e) => audits.push(e));
    const sell = async (a: string, price: number) => { const r = await g.list('s1', { assetId: a, source: 'academy', snap, price }); t += GM.delayMaxMs + GM.refreshMs + 60_000; const by = buyerIn(r.listing!.pool, ['s1']); await g.earn(by, 50_000_000, 'e' + a); expect((await g.buy(by, r.listing!.id)).ok).toBe(true); };
    await sell('a1', 100_000); await sell('a2', 20_000_000);
    const sg = await mo.signals(); expect(sg.some((x) => x.rule === 'price_outlier' && x.evidence.price === 20_000_000)).toBe(true); expect(sg.every((x) => x.status === 'open' && x.why && x.evidence)).toBe(true);
    const id = sg[0].id; expect(await mo.review(id, 'escrow', '', 'adm')).toMatchObject({ err: 'reason_required' }); expect(await mo.review(id, 'escrow', 'kanıt inceleniyor', 'adm')).toMatchObject({ ok: true }); expect((await mo.signals()).find((x) => x.id === id)!.status).toBe('escrow'); expect(audits.length).toBe(1);
    expect(await mo.review('xx:1', 'cleared', 'abc', 'adm')).toMatchObject({ ok: false }); expect((await st.listUsers()).every((u: any) => !u.banned)).toBe(true);
    const cl = await mo.currencyLedger(); expect(cl.map((c) => c.currency)).toEqual(['TL', 'GOLD', 'DIAMOND', 'CLAN', 'ESCROW', 'SX']); expect(cl[0].label).toMatch(/Altın/);
    const rt = await mo.retention(); expect(rt.rows.every((r) => r.pct === null)).toBe(true);
  });
});
