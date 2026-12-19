import { seedMarketCard } from './verifiedMarketFixture';
import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore, PgStore } from '../server/src/store';
const rngp = (ovr: number, i = 0) => S.generatePlayer(S.createRng('t' + i), { gender: 'M', ovr, index: i } as any) as any;
const snapOf = (p: any) => ({ name: p.name, ovr: p.ovr, age: p.age, potential: p.potential, seasonsLeft: p.contract.seasonsLeft, position: p.position, nationality: p.nationality, gender: p.gender, stars: p.stars });
const others = (n = 2) => { const out: string[] = []; for (let i = 0; i < 800 && out.length < n; i++) { const u = `b${i}`; if (S.poolFor(u) !== S.poolFor('s1')) out.push(u); } return out; };
const mk = () => { let t = 1_700_000_040_000; const st = new MemoryStore() as any; const g = new GlobalMarket(st, () => t, () => 0.5); g.strictCards = true; return { g, st, adv: (ms: number) => { t += ms; } }; };
const L = async (g: GlobalMarket, p: any, o: any = {}) => { await seedMarketCard(g, 's1', p); return g.list('s1', { assetId: p.id, source: 'paid_pack', snap: snapOf(p), price: 100_000, card: p, kind: 'auction', hours: 24, ...o } as any); };
describe('V4.3.125 Aşama 4: işlem güvenliği', () => {
  it('aynı sabit fiyatlı karta 8 alıcı aynı anda: tam bir alıcı alır, bakiyeler tutarlı, kart bir kez el değiştirir', async () => {
    const { g, adv } = mk(); const bs = others(8); const p = rngp(70, 1); expect(((await L(g, p, { kind: 'fixed' })) as any).ok).toBe(true); adv(310_000); for (const [i, b] of bs.entries()) await g.earn(b, 1_000_000, 'f' + i);
    const it: any = ((await g.browse(bs[0], { tab: 'fixed' } as any)) as any).items[0]; const rs: any[] = await Promise.all(bs.map((b) => g.buy(b, it.id, it.price))); expect(rs.filter((r) => r.ok).length).toBe(1);
    const bal = await Promise.all(bs.map((b) => g.balance(b))); expect(bal.filter((x) => x === 1_000_000 - it.price).length).toBe(1); expect(bal.filter((x) => x === 1_000_000).length).toBe(7); expect((await g.cardRecord(p.id)).hist.filter((h: any) => h.ev === 'global').length).toBe(1);
  });
  it('kendi ilanına teklif/satın alma reddedilir; asgari artış zorunlu; üst teklif verilince önceki teklifçiye emanet tam iade (çift iade yok)', async () => {
    const { g, adv } = mk(); const [b1, b2] = others(); const p = rngp(72, 2); await L(g, p); adv(310_000); await g.earn('s1', 1_000_000, 'fs'); await g.earn(b1, 1_000_000, 'f1'); await g.earn(b2, 1_000_000, 'f2'); const id = (((await g.browse(b1, { tab: 'auction' } as any)) as any).items[0] as any).id;
    expect(((await g.bid('s1', id, 200_000)) as any).ok).toBe(false); expect((await g.bid(b1, id, 99_000)).ok).toBe(false); expect((await g.bid(b1, id, 120_000)).ok).toBe(true); expect(await g.balance(b1)).toBe(880_000);
    expect((await g.bid(b2, id, 150_000)).ok).toBe(true); expect(await g.balance(b1)).toBe(1_000_000); expect(await g.balance(b2)).toBe(850_000); expect((await g.bid(b2, id, 150_000)).ok).toBe(false); expect(await g.balance(b1)).toBe(1_000_000);
  });
  it('süresi dolan açık artırma bir kez kapanır: komisyonlu satıcı geliri, kart alıcıda, tekrar tarama bakiye/sahipliği değiştirmez', async () => {
    const { g, adv } = mk(); const [b1] = others(); const p = rngp(74, 3); await L(g, p, { hours: 24 }); adv(310_000); await g.earn(b1, 1_000_000, 'f1'); const id = (((await g.browse(b1, { tab: 'auction' } as any)) as any).items[0] as any).id; await g.bid(b1, id, 200_000);
    adv(25 * 3600_000); await g.browse(b1, {} as any); const s1 = await g.balance('s1'), b1b = await g.balance(b1), rec = await g.cardRecord(p.id); await g.browse(b1, {} as any); await g.browse('s1', {} as any); expect(await g.balance('s1')).toBe(s1); expect(await g.balance(b1)).toBe(b1b); expect((await g.cardRecord(p.id)).hist.length).toBe(rec.hist.length); expect(rec.owner).toBe(b1);
  });
  it('mutlak güvenlik: negatif/NaN/aşırı tutar teklifi reddedilir ve bakiye değişmez', async () => {
    const { g, adv } = mk(); const [b1] = others(); const p = rngp(72, 4); await L(g, p); adv(310_000); await g.earn(b1, 500_000, 'f1'); const id = (((await g.browse(b1, { tab: 'auction' } as any)) as any).items[0] as any).id;
    for (const a of [-1, NaN, Infinity, 1e30, 0.5]) expect((await g.bid(b1, id, a as number)).ok).toBe(false); expect(await g.balance(b1)).toBe(500_000);
  });
  it('depo kilidi: süreç içi sıralı çalışır; hata sonrası kilit açılır', async () => {
    const st = new MemoryStore(); const order: number[] = []; await Promise.all([1, 2, 3].map((n) => st.withLock('x', async () => { await new Promise((r) => setTimeout(r, 5 * (4 - n))); order.push(n); }))); expect(order).toEqual([1, 2, 3]);
    await expect(st.withLock('x', async () => { throw new Error('boom'); })).rejects.toThrow('boom'); expect(await st.withLock('x', async () => 'ok')).toBe('ok');
  });
  it('PostgreSQL kilidi (sahte havuz): her işlem transaction ve advisory_xact_lock ile sarılır; hatada rollback + release', async () => {
    const log: string[] = []; const client = { query: async (sql: string) => { log.push(/advisory_xact_lock/.test(sql) ? 'lock' : sql); return { rows: [],command:sql }; }, release: () => log.push('release') }; const st: any = new PgStore('postgres://fixture:fixture@localhost/fixture'); st.pool = { connect: async () => client }; st.lockChains = new Map();
    await st.withLock('gm', async () => { log.push('A'); }); await st.withLock('gm', async () => { throw new Error('x'); }).catch(() => log.push('err')); expect(log).toEqual(['BEGIN', 'lock', 'A', 'COMMIT', 'release', 'BEGIN', 'lock', 'ROLLBACK', 'release', 'err']);
  });
});
