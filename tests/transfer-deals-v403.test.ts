import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { MemoryStore } from '../server/src/store';
import { TransferWindows } from '../server/src/transferWindows';
import { GlobalMarket } from '../server/src/gmarket';
import { TransferDeals, TD, uKey } from '../server/src/transferDeals';
import { UserWallet } from '../server/src/transferWallets';

const ist = (y: number, m: number, d: number, h = 0, mi = 0) => S.localToUtc(y, m - 1, d, h) + mi * 60_000;
const snap = (n = 'X', ovr = 75) => ({ name: n, ovr, age: 24, potential: 80, seasonsLeft: 2, position: 'ST', nationality: 'TR', gender: 'M' as const });
const ref = S.refValue(snap() as any);
async function mk(t0 = ist(2026, 12, 21, 10)) {
  let t = t0; const st = new MemoryStore() as any; const tw = new TransferWindows(st, () => t); const gm = new GlobalMarket(st, () => t); const td = new TransferDeals(st, () => t, tw, new UserWallet(gm));
  for (const u of ['a', 'b', 'c']) await gm.earn(u, 10_000_000, 'seed' + u);
  return { st, tw, gm, td, set: (x: number) => { t = x; }, adv: (ms: number) => { t += ms; }, now: () => t };
}
const A = uKey('a'), B = uKey('b'), C = uKey('c');

describe('V4.0.3 transfer işlem motoru', () => {
  it('teklif: rezerv, kabul tek atomik adım, çift kabul çift ödeme yapmaz, komisyon/net sunucuda', async () => {
    const w = await mk(); const price = Math.round(ref);
    const o = await w.td.placeOffer('online', B, 'b', { listingId: 'L1', assetId: 'p1', sellerParty: A, snap: snap(), listPrice: price, price }); expect(o.ok).toBe(true); const d = (o as any).deal;
    expect(await w.gm.balance('b')).toBe(10_000_000 - price); // rezerv
    const r1 = await w.td.respondOffer(A, 'a', d.id, 'accept'); expect(r1.ok).toBe(true); const r2 = await w.td.respondOffer(A, 'a', d.id, 'accept'); expect(r2.ok).toBe(false);
    expect((await w.td.asset('p1'))!.owner).toBe(B); expect(await w.gm.balance('a')).toBe(10_000_000 + S.netOf(price)); expect(await w.gm.balance('b')).toBe(10_000_000 - price);
    expect((await w.td.history({ party: A })).length).toBe(1);
  });
  it('teklif: yetersiz bakiye reddedilir, bant dışı fiyat reddedilir, kapalı dönemde reddedilir, kendi varlığına teklif yok', async () => {
    const w = await mk(); const base = { listingId: 'L', assetId: 'p2', sellerParty: A, snap: snap('Y'), listPrice: ref };
    expect(await w.td.placeOffer('online', B, 'b', { ...base, price: ref * 5 })).toMatchObject({ ok: false, err: 'price_out_of_band' });
    expect(await w.td.placeOffer('online', A, 'a', { ...base, price: ref })).toMatchObject({ ok: false });
    await w.gm.earn('poor', 10, 'sp'); expect(await w.td.placeOffer('online', uKey('poor'), 'poor', { ...base, price: ref })).toMatchObject({ ok: false, err: 'no_funds' });
    w.set(ist(2026, 12, 24, 12)); expect(await w.td.placeOffer('online', B, 'b', { ...base, price: ref })).toMatchObject({ ok: false, err: 'window_closed' });
  });
  it('teklif süresi kapanışı geçemez; süre dolunca rezerv iade, kabul edilemez', async () => {
    const w = await mk(ist(2026, 12, 23, 20)); const o: any = await w.td.placeOffer('online', B, 'b', { listingId: 'L', assetId: 'p3', sellerParty: A, snap: snap('Z'), listPrice: ref, price: ref });
    expect(o.deal.expiresAt).toBe(ist(2026, 12, 24)); w.set(ist(2026, 12, 24, 0, 1)); await w.td.sweep();
    expect((await w.td.deal(o.deal.id))!.status).toBe('expired'); expect(await w.gm.balance('b')).toBe(10_000_000);
  });
  it('karşı teklif: alıcı kabulünde fark rezerv edilir; red/yetersiz durumda ilk rezerv korunur', async () => {
    const w = await mk(); const o: any = await w.td.placeOffer('online', B, 'b', { listingId: 'L', assetId: 'p4', sellerParty: A, snap: snap('Q'), listPrice: ref, price: Math.round(ref * 0.9) });
    const c = await w.td.respondOffer(A, 'a', o.deal.id, 'counter', Math.round(ref * 1.0)); expect(c.ok).toBe(true);
    const f = await w.td.answerCounter(B, 'b', o.deal.id, true); expect(f.ok).toBe(true); expect((await w.td.asset('p4'))!.owner).toBe(B); expect(await w.gm.balance('b')).toBe(10_000_000 - Math.round(ref));
  });
  it('açık artırma: min artış, rezerv devri, son dakika uzatma kapanışı AŞAMAZ, bitişte atomik tamamlanır', async () => {
    const w = await mk(ist(2026, 12, 23, 23, 40)); const sp = Math.round(ref * 0.9); const au: any = await w.td.createAuction('online', A, 'a', { assetId: 'p5', snap: snap('R'), source: 'academy', startPrice: sp, endAt: ist(2026, 12, 23, 23, 58) }); expect(au.ok).toBe(true);
    expect(await w.td.createAuction('online', A, 'a', { assetId: 'p6', snap: snap('R2'), source: 'academy', startPrice: sp, endAt: ist(2026, 12, 24, 0, 5) })).toMatchObject({ err: 'ends_after_close' });
    const b1: any = await w.td.bid('online', B, 'b', au.deal.id, sp); expect(b1.ok).toBe(true); const low: any = await w.td.bid('online', C, 'c', au.deal.id, sp + 1); expect(low.ok).toBe(false); expect(low.minBid).toBeGreaterThan(sp + 1);
    w.set(ist(2026, 12, 23, 23, 57)); const b2: any = await w.td.bid('online', C, 'c', au.deal.id, low.minBid); expect(b2.ok && b2.extended).toBe(true); expect(b2.deal.endAt).toBe(ist(2026, 12, 24)); // 23:58+5dk = 00:03 → kapanışa kırpıldı
    expect(await w.gm.balance('b')).toBe(10_000_000); // önceki teklif iade
    w.set(ist(2026, 12, 23, 23, 59)); await w.td.sweep(); expect((await w.td.deal(au.deal.id))!.status).toBe('open');
    w.set(ist(2026, 12, 24, 0, 0)); await w.td.sweep(); // bitiş = kapanış ve dönem kapandı → tamamlanmaz, iade
    const e = await w.td.deal(au.deal.id); expect(e!.status).toBe('ended'); expect((await w.td.asset('p5'))!.owner).toBe(A); expect(await w.gm.balance('c')).toBe(10_000_000);
  });
  it('açık artırma: dönem açıkken biterse en yüksek teklif sahibine tamamlanır; son saniye teklifi geç ise reddedilir', async () => {
    const w = await mk(ist(2026, 12, 21, 10)); const sp = Math.round(ref * 0.9); const au: any = await w.td.createAuction('online', A, 'a', { assetId: 'p7', snap: snap('S'), source: 'academy', startPrice: sp, endAt: ist(2026, 12, 21, 11) });
    await w.td.bid('online', B, 'b', au.deal.id, sp); w.set(ist(2026, 12, 21, 11)); expect(await w.td.bid('online', C, 'c', au.deal.id, sp * 2)).toMatchObject({ ok: false, err: 'too_late' });
    await w.td.sweep(); await w.td.sweep(); expect((await w.td.asset('p7'))!.owner).toBe(B); expect(await w.gm.balance('a')).toBe(10_000_000 + S.netOf(sp));
  });
  it('aynı oyuncuya iki bağlayıcı işlem yok: açık artırmadaki oyuncu takas/kiralığa konamaz', async () => {
    const w = await mk(); const sp = Math.round(ref * 0.9); await w.td.createAuction('online', A, 'a', { assetId: 'p8', snap: snap('T'), source: 'academy', startPrice: sp, endAt: ist(2026, 12, 21, 12) });
    expect(await w.td.proposeLoan('online', A, 'a', { assetId: 'p8', snap: snap('T'), borrower: B, fee: 0, wagePct: 50, weeks: 2 })).toMatchObject({ ok: false, err: 'locked' });
    expect(await w.td.proposeSwap('online', A, 'a', { assetA: 'p8', snapA: snap('T'), b: B, assetB: 'q8', snapB: snap('U') })).toMatchObject({ ok: false, err: 'locked' });
  });
  it('ön anlaşma kapalıyken kurulur, rezerv ayrı; sonraki açık dönemde otomatik tamamlanır; ikinci bağlayıcı anlaşma çakışır', async () => {
    const w = await mk(ist(2026, 12, 25, 12)); const p: any = await w.td.preAgree('online', B, 'b', { assetId: 'p9', owner: A, snap: snap('V'), price: ref }); expect(p.ok).toBe(true); expect(await w.gm.balance('b')).toBe(10_000_000 - ref);
    expect((await w.td.confirmPre(A, 'a', p.deal.id, true)).ok).toBe(true); const p2: any = await w.td.preAgree('online', C, 'c', { assetId: 'p9', owner: A, snap: snap('V'), price: ref }); expect(p2).toMatchObject({ ok: false, err: 'conflict' });
    await w.td.sweep(); expect((await w.td.asset('p9'))!.owner).toBe(A); // kapalı
    w.set(ist(2026, 12, 28, 0, 1)); await w.td.sweep(); expect((await w.td.asset('p9'))!.owner).toBe(B); expect((await w.td.deal(p.deal.id))!.status).toBe('completed');
  });
  it('ön anlaşma: şart değişince onaylar sıfırlanır; satıcı oyuncuyu başka yere bağlarsa yeniden onay istenir', async () => {
    const w = await mk(ist(2026, 12, 25, 12)); const p: any = await w.td.preAgree('online', B, 'b', { assetId: 'p10', owner: A, snap: snap('W'), price: ref }); await w.td.confirmPre(A, 'a', p.deal.id, true);
    const am: any = await w.td.amendPre(B, 'b', p.deal.id, { price: Math.round(ref * 1.05) }); expect(am.deal.status).toBe('open'); expect(am.deal.confirmed).toEqual([B]); await w.td.confirmPre(A, 'a', p.deal.id, true);
    const a = (await w.td.asset('p10'))!; a.holder = C; await w.st.kvPut('td:a:p10', a); // sahibi başka yerde (ör. kiralandı)
    w.set(ist(2026, 12, 28, 1)); await w.td.sweep(); expect((await w.td.deal(p.deal.id))!.status).toBe('needs_reconfirm');
  });
  it('kiralık: ücret ödenir, süre bitince otomatik bir kez döner; opsiyon kapalı dönemde sonraki döneme planlanır, açılınca tamamlanır', async () => {
    const w = await mk(ist(2026, 12, 23, 12)); const opt = Math.round(ref * 1.1); const l: any = await w.td.proposeLoan('online', A, 'a', { assetId: 'p11', snap: snap('X1'), borrower: B, fee: 5000, wagePct: 50, weeks: 1, optionPrice: opt }); expect(l.ok).toBe(true);
    expect((await w.td.answerLoan(B, 'b', l.deal.id, true)).ok).toBe(true); expect((await w.td.asset('p11'))!.holder).toBe(B); expect(await w.gm.balance('a')).toBe(10_000_000 + 5000);
    w.set(ist(2026, 12, 24, 12)); const ex: any = await w.td.exerciseOption(B, 'b', l.deal.id); expect(ex).toMatchObject({ ok: true, planned: true }); expect((await w.td.asset('p11'))!.owner).toBe(A);
    w.set(ist(2026, 12, 28, 1)); await w.td.sweep(); const as = (await w.td.asset('p11'))!; expect(as.owner).toBe(B); expect(as.holder).toBe(B);
  });
  it('kiralık süre bitimi: otomatik iade tek sefer; planlanan opsiyon rezervi iade', async () => {
    const w = await mk(ist(2026, 12, 23, 12)); const l: any = await w.td.proposeLoan('online', A, 'a', { assetId: 'p12', snap: snap('X2'), borrower: B, fee: 0, wagePct: 50, weeks: 1, optionPrice: Math.round(ref) }); await w.td.answerLoan(B, 'b', l.deal.id, true);
    w.set(ist(2026, 12, 24, 12)); await w.td.exerciseOption(B, 'b', l.deal.id); w.set(ist(2026, 12, 23, 12) + 8 * 86400_000 - 3 * 86400_000); w.set(ist(2026, 12, 31, 13)); await w.td.sweep(); await w.td.sweep();
    const a = (await w.td.asset('p12'))!; expect(a.holder).toBe(A); expect(a.owner).toBe(A); expect((await w.td.deal(l.deal.id))!.status).toBe('returned'); expect(await w.gm.balance('b')).toBe(10_000_000);
  });
  it('takas: iki onay, iki mülkiyet birlikte değişir, nakit farkı doğru, geçmişte sahte satış bedeli yok; kapalıda yok', async () => {
    const w = await mk(); const s: any = await w.td.proposeSwap('online', A, 'a', { assetA: 'sa', snapA: snap('SA'), b: B, assetB: 'sb', snapB: snap('SB', 78), cash: 20_000 }); expect(s.ok).toBe(true);
    expect((await w.td.confirmSwap(C, 'c', s.deal.id, true)).ok).toBe(false); const f: any = await w.td.confirmSwap(B, 'b', s.deal.id, true); expect(f.ok).toBe(true);
    expect((await w.td.asset('sa'))!.owner).toBe(B); expect((await w.td.asset('sb'))!.owner).toBe(A); expect(await w.gm.balance('a')).toBe(10_000_000 - 20_000); expect(await w.gm.balance('b')).toBe(10_000_000 + 20_000);
    expect((await w.td.history({}))[0]).toMatchObject({ kind: 'swap', price: 0, cash: 20_000 }); expect((await w.td.confirmSwap(B, 'b', s.deal.id, true)).ok).toBe(false);
    w.set(ist(2026, 12, 25, 12)); expect(await w.td.proposeSwap('online', A, 'a', { assetA: 'sa2', snapA: snap('S2'), b: B, assetB: 'sb2', snapB: snap('S3') })).toMatchObject({ err: 'window_closed' });
  });
  it('takas: bir oyuncu arada satıldıysa hiçbir şey değişmez ve rezerv iade edilir', async () => {
    const w = await mk(); const s: any = await w.td.proposeSwap('online', A, 'a', { assetA: 'sc', snapA: snap('SC'), b: B, assetB: 'sd', snapB: snap('SD'), cash: 1000 });
    const x = (await w.td.asset('sd'))!; x.holder = C; await w.st.kvPut('td:a:sd', x); const r: any = await w.td.confirmSwap(B, 'b', s.deal.id, true); expect(r.ok).toBe(false);
    expect((await w.td.asset('sc'))!.owner).toBe(A); expect(await w.gm.balance('a')).toBe(10_000_000);
  });
  it('satış payı: sonraki satışta bir kez ödenir, pay üst sınırı uygulanır', async () => {
    const w = await mk(); const mkSale = async (id: string, seller: string, buyer: string, sellOn?: number) => { const sp = Math.round(ref * 0.9); const au: any = await w.td.createAuction('online', uKey(seller), seller, { assetId: id, snap: snap('SO'), source: 'academy', startPrice: sp, endAt: w.now() + 30 * 60_000, sellOnPct: sellOn }); await w.td.bid('online', uKey(buyer), buyer, au.deal.id, sp); w.adv(31 * 60_000); await w.td.sweep(); await w.td.sweep(); return au.deal.id; };
    const d1 = await mkSale('so1', 'a', 'b', 0.9); expect((await w.td.deal(d1))!.sellOnPct).toBe(TD.maxSellOn); expect((await w.td.asset('so1'))!.sellOn).toMatchObject({ pct: TD.maxSellOn });
    const balA = await w.gm.balance('a'); await mkSale2(); async function mkSale2() { const sp = Math.round(ref * 1.0); const au: any = await w.td.createAuction('online', B, 'b', { assetId: 'so1', snap: snap('SO'), source: 'academy', startPrice: sp, endAt: w.now() + 30 * 60_000 }); await w.td.bid('online', C, 'c', au.deal.id, sp); w.adv(31 * 60_000); await w.td.sweep(); await w.td.sweep(); }
    expect(await w.gm.balance('a')).toBeGreaterThan(balA); expect((await w.td.asset('so1'))!.sellOn).toBeUndefined();
  });
  it('geçmiş/sıralama yalnız tamamlanmış doğrulanmış işlemler; işaretlenen sıralamadan düşer; işlem günlüğünde zorunlu alanlar var', async () => {
    const w = await mk(); const price = Math.round(ref); const o: any = await w.td.placeOffer('online', B, 'b', { listingId: 'L', assetId: 'h1', sellerParty: A, snap: snap('H'), listPrice: price, price }); await w.td.respondOffer(A, 'a', o.deal.id, 'accept');
    expect((await w.td.topTransfers({})).length).toBe(1); const tx = (await w.td.txs({ party: A }))[0]; expect(tx).toMatchObject({ party: A, assetId: 'h1', source: 'offer', result: 'ok' }); expect(tx.periodId).toBeTruthy(); expect(tx.txId).toBeTruthy(); expect(typeof tx.before).toBe('number');
    expect(await w.td.flagHist(o.deal.id, 'admin', 'inceleme')).toBe(true); expect((await w.td.topTransfers({})).length).toBe(0);
  });
  it('eşzamanlı satış: aynı oyuncuya iki alıcı kabul ettirilse yalnız biri tamamlanır, diğerinin rezervi iade edilir', async () => {
    const w = await mk(); const o1: any = await w.td.placeOffer('online', B, 'b', { listingId: 'L', assetId: 'cc', sellerParty: A, snap: snap('CC'), listPrice: ref, price: ref }); const o2: any = await w.td.placeOffer('online', C, 'c', { listingId: 'L2', assetId: 'cc', sellerParty: A, snap: snap('CC'), listPrice: ref, price: ref });
    const [r1, r2] = await Promise.all([w.td.respondOffer(A, 'a', o1.deal.id, 'accept'), w.td.respondOffer(A, 'a', o2.deal.id, 'accept')]); expect([r1.ok, r2.ok].filter(Boolean).length).toBe(1);
    const lost = r1.ok ? C : B; expect(await w.gm.balance(lost === C ? 'c' : 'b')).toBe(10_000_000); expect((await w.td.asset('cc'))!.owner).toBe(r1.ok ? B : C);
  });
});

describe('V4.0.3 bildirim kancası', () => {
  it('yalnız gerçek durum değişiminde bir kez çağrılır (yeni kayıt, kabul/tamamlanma); tekrar işleme çağrı üretmez', async () => {
    const w = await mk(); const ev: string[] = []; w.td.onEvent = (d, prev) => ev.push(`${prev ?? '-'}>${d.status}`);
    const o: any = await w.td.placeOffer('online', B, 'b', { listingId: 'Ln', assetId: 'n1', sellerParty: A, snap: snap('N'), listPrice: ref, price: ref }); await w.td.respondOffer(A, 'a', o.deal.id, 'accept'); await w.td.respondOffer(A, 'a', o.deal.id, 'accept'); await w.td.sweep();
    expect(ev).toEqual(['->open', 'open>completed']);
  });
});
