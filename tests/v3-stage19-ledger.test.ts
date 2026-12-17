import './gmcardpatch';
import { describe, it, expect } from 'vitest';
import { CentralLedger } from '../server/src/ledger';
import { GlobalMarket } from '../server/src/gmarket';
import { MemoryStore } from '../server/src/store';
const mk = () => { let t = 1_700_000_000_000; const st = new MemoryStore() as any; return { st, L: new CentralLedger(st, () => ++t) }; };
const P = (L: CentralLedger, op: string, acct: string, amount: number, extra: any = {}) => L.post({ opId: op, accountId: acct, currency: 'TL', amount, category: 'earn', sourceType: 't', sourceId: op, ...extra });
describe('V3/19 merkezi defter', () => {
  it('imzalı tutar, önce/sonra, benzersiz opId (duplicate tek kayıt)', async () => {
    const { L } = mk(); const a = await P(L, 'o1', 'u:1', 500); expect(a.entry).toMatchObject({ before: 0, after: 500, verification: 'verified', policy: 'v1' });
    const d = await P(L, 'o1', 'u:1', 500); expect(d.dup).toBe(true); expect(await L.balance('u:1', 'TL')).toBe(500); expect((await L.entriesOf('u:1')).length).toBe(1);
  });
  it('geçersiz miktar / taşma / eksi bakiye reddedilir ve iz bırakmaz; sonra tekrar denenebilir', async () => {
    const { L } = mk(); expect((await P(L, 'a', 'u:1', 1.5)).err).toBe('bad_input'); expect((await P(L, 'b', 'u:1', 0)).err).toBe('bad_input'); expect((await P(L, 'c', 'u:1', 2e12)).err).toBe('overflow');
    expect((await P(L, 'd', 'u:1', -10)).err).toBe('insufficient'); expect((await L.entriesOf('u:1')).length).toBe(0);
    await P(L, 'e', 'u:1', 50); expect((await P(L, 'd', 'u:1', -10)).ok).toBe(true); expect(await L.balance('u:1', 'TL')).toBe(40);
    expect((await L.post({ opId: 'x', accountId: 'u:1', currency: 'USD' as any, amount: 1, category: 'c', sourceType: 's', sourceId: 'x' })).err).toBe('bad_currency');
  });
  it('iki eşzamanlı harcama: bakiye eksiye düşmez', async () => {
    const { L } = mk(); await P(L, 'f', 'u:1', 100); const r = await Promise.all([P(L, 's1', 'u:1', -80), P(L, 's2', 'u:1', -80)]);
    expect(r.filter((x) => x.ok).length).toBe(1); expect(await L.balance('u:1', 'TL')).toBe(20);
  });
  it('transfer iki taraf atomik; yetersizse hiçbiri; aynı opId ikinci kez yok; escrow ayrı para birimi hesabı', async () => {
    const { L } = mk(); await P(L, 'f', 'u:1', 100);
    expect((await L.transfer({ opId: 't1', from: 'u:1', to: 'u:2', currency: 'TL', amount: 60, category: 'sale', sourceType: 'listing', sourceId: 'L9' })).ok).toBe(true);
    expect((await L.transfer({ opId: 't1', from: 'u:1', to: 'u:2', currency: 'TL', amount: 60, category: 'sale', sourceType: 'listing', sourceId: 'L9' })).dup).toBe(true);
    expect([await L.balance('u:1', 'TL'), await L.balance('u:2', 'TL')]).toEqual([40, 60]);
    expect((await L.transfer({ opId: 't2', from: 'u:1', to: 'u:2', currency: 'TL', amount: 999, category: 'sale', sourceType: 'l', sourceId: 'x' })).err).toBe('insufficient'); expect(await L.balance('u:2', 'TL')).toBe(60);
    expect((await L.transfer({ opId: 't3', from: 'u:2', to: 'esc:L9', currency: 'ESCROW' as any, amount: 10, category: 'escrow', sourceType: 'l', sourceId: 'x' })).ok).toBe(false); // TL bakiyesiyle ESCROW hesabı: farklı para birimi hesabı yok
  });
  it('transfer: alıcı opId önceden doluysa çökmez, kayıt çiftlenmez', async () => {
    const { L } = mk(); await L.post({ opId: 'o', accountId: 'u:1', currency: 'TL', amount: 100, category: 'earn', sourceType: 't', sourceId: 'o' });
    await L.post({ opId: 't9:in', accountId: 'u:2', currency: 'TL', amount: 1, category: 'x', sourceType: 'x', sourceId: 'x' }); // alıcı opId'si önceden dolu → 'in' dup olur
    const r = await L.transfer({ opId: 't9', from: 'u:1', to: 'u:2', currency: 'TL', amount: 30, category: 'sale', sourceType: 's', sourceId: 's' }); expect(r.ok).toBe(true);
  });
  it('düzeltme = ters kayıt: orijinal değişmez, bağlantı+gerekçe, tek sefer; mutabakat temiz', async () => {
    const { L } = mk(); const a = await P(L, 'g', 'u:1', 100); const orig = JSON.stringify(a.entry);
    const r = await L.reverse(a.entry!.ledgerId, 'admin1', 'hatalı ödül'); expect(r.entry).toMatchObject({ amount: -100, reverses: a.entry!.ledgerId, reason: 'hatalı ödül', status: 'reversal' });
    expect((await L.reverse(a.entry!.ledgerId, 'admin1', 'tekrar')).err).toBe('already_reversed'); expect((await L.reverse(a.entry!.ledgerId, '', '')).ok).toBe(false);
    const es = await L.entriesOf('u:1'); expect(JSON.stringify(es[0])).toBe(orig); expect(await L.balance('u:1', 'TL')).toBe(0); expect((await L.reconcile('u:1')).ok).toBe(true);
  });
  it('mutabakat: bakiye elle bozulursa vaka açılır', async () => {
    const { L, st } = mk(); await P(L, 'h', 'u:1', 100); expect((await L.reconcile('u:1')).ok).toBe(true);
    await st.kvPut('cl:bal:u:1:TL', { b: 999, v: 9 }); const r = await L.reconcile('u:1'); expect(r.ok).toBe(false); expect(r.mismatches[0]).toMatchObject({ expected: 100, actual: 999 }); expect((await st.kvList('cl:case:')).length).toBe(1);
  });
  it('eski bakiye migrasyonu: tek açılış kaydı (migrated), tekrar çalışınca çiftlenmez, geçmiş uydurulmaz', async () => {
    const { L } = mk(); await L.openAccount('u:7', 'TL', 12345); await L.openAccount('u:7', 'TL', 12345); const es = await L.entriesOf('u:7');
    expect(es.length).toBe(1); expect(es[0]).toMatchObject({ category: 'opening', verification: 'migrated', before: 0, after: 12345 }); expect((await L.reconcile('u:7')).ok).toBe(true);
  });
  it('sayfalama (300 sınırı yok), filtre, güvenli CSV', async () => {
    const { L } = mk(); for (let i = 0; i < 350; i++) await P(L, 'k' + i, 'u:1', 10, { category: i % 2 ? 'ad' : 'earn' });
    expect((await L.entriesOf('u:1')).length).toBe(350); const p1 = await L.query({ accountId: 'u:1', limit: 100 }); expect(p1.items.length).toBe(100); expect(p1.next).toBeTruthy();
    const p2 = await L.query({ accountId: 'u:1', limit: 100, before: p1.next }); expect(p2.items[0].ledgerId < p1.items[99].ledgerId).toBe(true);
    expect((await L.query({ accountId: 'u:1', category: 'ad', limit: 200 })).items.every((e) => e.category === 'ad')).toBe(true);
    const csv = CentralLedger.csv([{ ...(p1.items[0]), sourceId: '=HYPERLINK("x")', reason: 'a,b' } as any]); expect(csv).toContain("'=HYPERLINK"); expect(csv).toContain('"a,b"'); expect(csv).not.toMatch(/\bip\b|device|message/i);
  });
  it('global pazar bakiye hareketi merkezi deftere yansır (ayna)', async () => {
    let t = 1_700_000_000_000; const st = new MemoryStore() as any; const L = new CentralLedger(st, () => ++t); const g = new GlobalMarket(st, () => t, () => 0.5, async () => true, L);
    expect(await g.earn('u9', 777, 'k1')).toBe(true); await new Promise((r) => setTimeout(r, 5)); expect(await L.balance('u:u9', 'TL')).toBe(777); expect((await L.reconcile('u:u9')).ok).toBe(true);
  });
});
