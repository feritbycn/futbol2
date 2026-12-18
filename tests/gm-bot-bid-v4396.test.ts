import { describe, it, expect } from 'vitest';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
async function setup() { let t = 1_700_000_040_000; const st = new MemoryStore() as any; const g = new GlobalMarket(st, () => t, () => 0.5); g.strictCards = true; g.systemListings = true; t += 310_000; await g.browse('u1', { tab: 'auction', size: 5 } as any);
  const rows: any[] = []; for (let p = 0; p < 12; p++) { const r: any = await g.browse('u1', { tab: 'auction', size: 50, page: p } as any); if (!r.items?.length) break; rows.push(...r.items); }
  const it = rows.filter((x) => x.sale === 'auction' && x.ref >= 100_000 && x.ref <= 400_000)[0]; await g.earn('u1', 1_000_000_000, 'k1'); return { g, st, adv: (ms: number) => { t += ms; }, id: it.id as string }; }
describe('V4.3.96 bot karşı teklifi', () => {
  it('oyuncu teklif verince bot 20-90 sn sonra karşılık verir; sınıra gelince vazgeçer; oyuncu piyasa değerinin altında kazanır', async () => {
    const { g, st, adv, id } = await setup(); let l: any = await st.kvGet(`gm:l:${id}`); expect(l.system).toBe(true); const cap = GlobalMarket.botCap(l); expect(cap).toBeGreaterThanOrEqual(Math.round(l.ref * 0.9)); expect(cap).toBeLessThanOrEqual(Math.round(l.ref * 0.97));
    const inc = (await (g as any).cfg()).minBidInc; const start = l.startPrice ?? l.price; const r: any = await g.bid('u1', id, start); expect(r, JSON.stringify(r) + ' start=' + start).toMatchObject({ ok: true });
    adv(5_000); await g.sweep(); l = await st.kvGet(`gm:l:${id}`); expect(l.top.uid).toBe('u1'); // 5 sn: bot henüz cevap vermedi
    adv(100_000); await g.sweep(); l = await st.kvGet(`gm:l:${id}`); if (start + 1000 <= cap) { expect(l.top.uid).toBe('SYSTEM-BOT'); expect(l.top.amount).toBeLessThanOrEqual(cap); }
    // oyuncu bot her geçtiğinde yeniden teklif verir; bot sınırda vazgeçer
    for (let i = 0; i < 200; i++) { l = await st.kvGet(`gm:l:${id}`); if (l.top.uid === 'SYSTEM-BOT') { const rr: any = await g.bid('u1', id, l.top.amount + inc); expect(rr.ok).toBe(true); } adv(100_000); await g.sweep(); l = await st.kvGet(`gm:l:${id}`); if (l.top.uid === 'u1') break; }
    l = await st.kvGet(`gm:l:${id}`); expect(l.top.uid).toBe('u1'); expect(l.top.amount).toBeGreaterThan(cap - 4 * inc); expect(l.top.amount).toBeLessThan(l.ref); // piyasa değerinin altında
  });
  it('bot önde biterse kart satılmaz: süre dolunca expired, alıcı yok', async () => {
    const { g, st, adv, id } = await setup(); let l: any = await st.kvGet(`gm:l:${id}`); const start = l.startPrice ?? l.price; expect(((await g.bid('u1', id, start)) as any).ok).toBe(true); adv(100_000); await g.sweep(); l = await st.kvGet(`gm:l:${id}`);
    if (l.top.uid !== 'SYSTEM-BOT') return; adv(l.expiresAt - 1_700_000_040_000 + 10_000_000); await g.sweep(); l = await st.kvGet(`gm:l:${id}`); expect(l.status).toBe('expired'); expect(l.buyerId).toBeUndefined();
  });
});
