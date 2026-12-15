import { describe, it, expect } from 'vitest';
import { MemoryStore } from '../server/src/store';
import { VerbalDeals, VD_DEFAULTS, mergeVd, offerScore, type Offer } from '../server/src/verbalDeals';
const O = (fee: number, sal = 1000, seasons = 3, sign = 0): Offer => ({ fee, salary: sal, seasons, signing: sign });
const mk = (rand?: () => number, pick?: (a: number, b: number) => number) => { let t = 1_700_000_000_000; const store = new MemoryStore(); const vd = new VerbalDeals(store, () => t, rand, pick); return { vd, store, adv: (ms: number) => { t += ms; }, now: () => t }; };
const open = async (x: ReturnType<typeof mk>, uid = 1, p = 'P1', per = 'w1') => { const r = await x.vd.open(uid, { playerId: p, fromClub: 'K', periodId: per, offer: O(1000), windowOpen: false }); if (!r.ok) throw new Error(r.err); return r.deal; };
describe('Aşama 21: yeni risk sistemi (sunucu)', () => {
  it('başlangıç riski 5..15 tüm tamsayı uçları dahil, yaklaşık eşit dağılım (gerçek kriptografik seçici)', async () => {
    const x = mk(); const cnt: Record<number, number> = {}; for (let i = 0; i < 2200; i++) { const r = await x.vd.open(i + 1, { playerId: 'P' + i, fromClub: 'K', periodId: 'w1', offer: O(1), windowOpen: false }); if (!r.ok) throw new Error(r.err); cnt[r.deal.initialRisk] = (cnt[r.deal.initialRisk] || 0) + 1; }
    expect(Object.keys(cnt).map(Number).sort((a, b) => a - b)).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]); for (const k of Object.keys(cnt)) { expect(cnt[+k]).toBeGreaterThan(110); expect(cnt[+k]).toBeLessThan(300); } // beklenen 200
  });
  it('başlangıç şansı bir kez çekilir: iptal + yeniden açma / yeniden giriş aynı riski korur, yeni şans yok', async () => {
    let calls = 0; const x = mk(() => 0.5, (lo) => { calls++; return lo + calls; }); const d = await open(x); expect(d.initialRisk).toBe(6); await x.vd.withdraw(1, d.id); const d2 = await open(x); expect(d2.initialRisk).toBe(6); expect(calls).toBe(1);
  });
  it('dönem açıkken sözlü anlaşma yok; kapalıyken var; aynı futbolcu/dönem için ikinci aktif anlaşma yok', async () => {
    const x = mk(); expect(await x.vd.open(1, { playerId: 'P', fromClub: 'K', periodId: 'w', offer: O(1), windowOpen: true })).toEqual({ ok: false, err: 'window_open' }); await open(x); expect(await x.vd.open(1, { playerId: 'P1', fromClub: 'K', periodId: 'w1', offer: O(1), windowOpen: false })).toEqual({ ok: false, err: 'exists' });
  });
  it('örnek senaryo: %7 → rakip %12 → reklam %7 → rakip %12 → reklam %7; hak saklanır; taban/tavan', async () => {
    const x = mk(() => 0.99, () => 7); const d = await open(x); expect(d.risk).toBe(7); expect(d.adRights).toBe(0);
    const r1 = await x.vd.rivalOffer(2, 'B', d.id, O(100000)); expect(r1.ok && r1.deal.risk).toBe(12); expect(r1.ok && r1.deal.adRights).toBe(1);
    const a1 = await x.vd.watchAd(1, d.id, 'rew-0001', true); expect(a1.ok && a1.after).toBe(7); const r2 = await x.vd.rivalOffer(3, 'C', d.id, O(1000000)); expect(r2.ok && r2.deal.risk).toBe(12); const a2 = await x.vd.watchAd(1, d.id, 'rew-0002', true); expect(a2.ok && a2.after).toBe(7);
  });
  it('%15 başlangıç: ilk rakip %20, reklam %15; reklam asla sıfırlamaz; tabanda reklam reddedilir ve hak harcanmaz; tavan %50', async () => {
    const x = mk(() => 0.99, () => 15); const d = await open(x); const r = await x.vd.rivalOffer(2, 'B', d.id, O(100000)); expect(r.ok && r.deal.risk).toBe(20); const a = await x.vd.watchAd(1, d.id, 'rew-aaaa1', true); expect(a.ok && a.after).toBe(15);
    const y = mk(() => 0.99, () => 5); const e = await open(y); await y.vd.rivalOffer(2, 'B', e.id, O(100000)); await y.vd.watchAd(1, e.id, 'rew-bbbb1', true); const f = await y.vd.deal(e.id); expect(f!.risk).toBe(5); expect(f!.adRights).toBe(0); // 5→10→5
    await y.vd.rivalOffer(3, 'C', e.id, O(400000)); await y.vd.watchAd(1, e.id, 'rew-bbbb2', true); await y.vd.rivalOffer(4, 'D', e.id, O(10000000)); const g = await y.vd.deal(e.id); expect(g!.risk).toBe(10); // her olay için +5/−5
    const z = mk(() => 0.99, () => 15); const h = await open(z); let v = 100000; for (let i = 0; i < 12; i++) { v *= 2; await z.vd.rivalOffer(10 + i, 'R' + i, h.id, O(v)); } expect((await z.vd.deal(h.id))!.risk).toBe(50);
    const k = mk(() => 0.99, () => 5); const m = await open(k); await k.vd.rivalOffer(2, 'B', m.id, O(100000)); await k.vd.watchAd(1, m.id, 'rew-cccc1', true); await k.vd.rivalOffer(3, 'C', m.id, O(1000000)); const st = await k.vd.watchAd(1, m.id, 'rew-cccc2', true); expect(st.ok).toBe(true);
    // tabanda: risk 5 iken hak varsa reddedilir ama hak korunur
    const q = mk(() => 0.99, () => 5); const w = await open(q); const dd = (await q.vd.deal(w.id))!; dd.adRights = 2; await q.store.kvPut(`vd:deal:${w.id}`, dd); expect(await q.vd.watchAd(1, w.id, 'rew-dddd1', true)).toEqual({ ok: false, err: 'at_floor' }); expect((await q.vd.deal(w.id))!.adRights).toBe(2);
  });
  it('reklam: doğrulanmamış/yarım/tekrar callback ödül vermez; hak yoksa reddedilir; günlük sınır', async () => {
    const x = mk(() => 0.99, () => 10); const d = await open(x); expect(await x.vd.watchAd(1, d.id, 'rew-x00001', true)).toEqual({ ok: false, err: 'no_rights' }); await x.vd.rivalOffer(2, 'B', d.id, O(100000));
    expect(await x.vd.watchAd(1, d.id, 'rew-x00002', false)).toEqual({ ok: false, err: 'unverified' }); expect(await x.vd.watchAd(1, d.id, '', true)).toEqual({ ok: false, err: 'unverified' }); expect((await x.vd.deal(d.id))!.risk).toBe(15);
    expect((await x.vd.watchAd(1, d.id, 'rew-x00003', true)).ok).toBe(true); await x.vd.rivalOffer(3, 'C', d.id, O(10000000)); expect(await x.vd.watchAd(1, d.id, 'rew-x00003', true)).toEqual({ ok: false, err: 'duplicate' }); expect((await x.vd.deal(d.id))!.adRights).toBe(1);
  });
  it('sahte/küçük/tekrar rakip teklif risk üretmez: kendi teklifi, yeterince iyi olmayan, aynı rakibin küçük değişikliği, çek-yeniden-ver', async () => {
    const x = mk(() => 0.99, () => 10); const d = await open(x); expect(await x.vd.rivalOffer(1, 'Z', d.id, O(99999))).toEqual({ ok: false, err: 'self_rival' }); expect(await x.vd.rivalOffer(2, 'B', d.id, O(500))).toEqual({ ok: false, err: 'not_better' });
    const a = await x.vd.rivalOffer(2, 'B', d.id, O(100000)); expect(a.ok && a.counted).toBe(true); const small = await x.vd.rivalOffer(2, 'B', d.id, O(101000)); expect(small.ok && small.counted).toBe(false); expect((await x.vd.deal(d.id))!.risk).toBe(15);
    await x.vd.rivalWithdraw(2, d.id); expect(await x.vd.rivalOffer(2, 'B', d.id, O(100500))).toEqual({ ok: false, err: 'not_better' }); expect((await x.vd.deal(d.id))!.risk).toBe(15); expect((await x.vd.deal(d.id))!.adRights).toBe(1);
  });
  it('değerlendirme penceresi: bildirimden önce sonuç yok; süre dolunca TEK rastgele karar; sweep tekrarı yeniden çekmez; pencere uzamaz', async () => {
    let rolls = 0; const x = mk(() => { rolls++; return 0.01; }, () => 10); const d = await open(x); const r = await x.vd.rivalOffer(2, 'B', d.id, O(100000)); const end = r.ok ? r.deal.evalEndsAt! : 0; expect(end).toBe(x.now() + 10 * 60_000);
    x.adv(5 * 60_000); await x.vd.rivalOffer(3, 'C', d.id, O(10000000)); expect((await x.vd.deal(d.id))!.evalEndsAt).toBe(end); expect(await x.vd.sweep()).toBe(0); expect(rolls).toBe(0);
    x.adv(6 * 60_000); expect(await x.vd.sweep()).toBe(1); const f = (await x.vd.deal(d.id))!; expect(rolls).toBe(1); expect(f.decisions).toHaveLength(1); expect(f.decisions[0]).toMatchObject({ risk: 20, stayProb: 80, outcome: 'other', rulesV: 1 }); expect(f.state).toBe('chosen_other');
    x.adv(60 * 60_000); expect(await x.vd.sweep()).toBe(0); expect(rolls).toBe(1);
  });
  it('karar olasılığı risk ile uyumlu (istatistik): risk %20 → ~%20 başka kulüp; bağlı kalırsa anlaşma sürer; rakip yoksa karar yok', async () => {
    let other = 0; const N = 600; for (let i = 0; i < N; i++) { const x = mk(undefined, () => 15); const d = await x.vd.open(1, { playerId: 'P', fromClub: 'K', periodId: 'w', offer: O(1000), windowOpen: false }); if (!d.ok) throw new Error(); await x.vd.rivalOffer(2, 'B', d.deal.id, O(1000000)); x.adv(11 * 60_000); await x.vd.sweep(); if ((await x.vd.deal(d.deal.id))!.state === 'chosen_other') other++; }
    expect(other / N).toBeGreaterThan(0.14); expect(other / N).toBeLessThan(0.26);
    const y = mk(() => 0.99, () => 10); const e = await open(y); await y.vd.rivalOffer(2, 'B', e.id, O(1000000)); y.adv(11 * 60_000); await y.vd.sweep(); expect((await y.vd.deal(e.id))!.state).toBe('verbal'); const z = mk(() => 0.0, () => 10); const f = await open(z); await z.vd.rivalOffer(2, 'B', f.id, O(1000000)); await z.vd.rivalWithdraw(2, f.id); z.adv(11 * 60_000); expect(await z.vd.sweep()).toBe(0); expect((await z.vd.deal(f.id))!.state).toBe('verbal'); expect((await z.vd.deal(f.id))!.decisions).toHaveLength(0);
  });
  it('bildirim: gerçek rakip teklifte anında olay (risk önce→sonra, deep link futbolcu+anlaşma+olay); tek olay; okunmamış sayısı güncellenir', async () => {
    const x = mk(() => 0.99, () => 7); const got: any[] = []; x.vd.onEvent = (e) => got.push(e); const d = await open(x); await x.vd.rivalOffer(2, 'B', d.id, O(100000)); expect(got).toHaveLength(1); expect(got[0].text).toContain('Risk %7 → %12'); expect(got[0].link).toContain(`/deal/${d.id}?p=P1&e=${got[0].id}`);
    expect(await x.vd.unread(1)).toBe(1); await x.vd.markRead(1, got[0].id); expect(await x.vd.unread(1)).toBe(0); x.vd.onEvent = () => { throw new Error('push patladı'); }; const r = await x.vd.rivalOffer(3, 'C', d.id, O(10000000)); expect(r.ok).toBe(true);
  });
  it('kesinleştirme: dönem kapalıyken olmaz; hazır değilken olmaz; yetersiz bakiye başarısız ve ücret yok; başarılıda tek sefer, diğer anlaşmalar kapanır, ikinci çağrı çift ücret yok', async () => {
    const x = mk(() => 0.99, () => 10); const d = await open(x); const e = await x.vd.open(5, { playerId: 'P1', fromClub: 'K', periodId: 'w1', offer: O(1), windowOpen: false }); if (!e.ok) throw new Error(); let paid = 0; const ok = async () => { paid++; return { ok: true as const }; };
    expect(await x.vd.finalize(1, d.id, true, ok)).toEqual({ ok: false, err: 'not_ready' }); expect(await x.vd.onWindowOpen('w2')).toBe(2); expect(await x.vd.finalize(1, d.id, false, ok)).toEqual({ ok: false, err: 'window_closed' });
    expect(await x.vd.finalize(1, d.id, true, async () => ({ ok: false, err: 'no_funds' }))).toEqual({ ok: false, err: 'no_funds' }); expect((await x.vd.deal(d.id))!.state).toBe('ready'); expect(paid).toBe(0);
    const [a, b] = await Promise.all([x.vd.finalize(1, d.id, true, ok), x.vd.finalize(1, d.id, true, ok)]); expect(a.ok && b.ok).toBe(true); expect(paid).toBe(1); expect((await x.vd.deal(e.deal.id))!.state).toBe('cancelled');
  });
  it('takip listesi: tek kaynak, filtreler; takibi bırakmak anlaşmayı iptal etmez', async () => {
    const x = mk(() => 0.99, () => 10); const d = await open(x); await x.vd.watch(1, 'P9', true); await x.vd.rivalOffer(2, 'B', d.id, O(1000000)); expect((await x.vd.list(1, 'all')).length).toBe(2); expect((await x.vd.list(1, 'watch')).map((r) => r.playerId)).toEqual(['P9']); expect((await x.vd.list(1, 'rival')).map((r) => r.playerId)).toEqual(['P1']);
    await x.vd.watch(1, 'P1', false); expect((await x.vd.deal(d.id))!.state).toBe('rival'); expect((await x.vd.list(1, 'verbal')).length).toBe(0);
  });
  it('yönetim ayarları: doğrulama, gerekçe, kural sürümü (aktif anlaşma eski kuralı korur), başlangıç aralığı 5–15 dışına taşınamaz taban/tavan', async () => {
    const x = mk(() => 0.99, () => 10); const d = await open(x); expect(mergeVd(VD_DEFAULTS, { startMin: 20, startMax: 10 })).toEqual({ ok: false, err: 'start_range' }); expect(mergeVd(VD_DEFAULTS, { startMin: 2 })).toEqual({ ok: false, err: 'start_outside_bounds' }); expect(await x.vd.setCfg({ rivalStep: 10 }, 'adm', '')).toEqual({ ok: false, err: 'reason_required' });
    const s = await x.vd.setCfg({ rivalStep: 10 }, 'adm', 'deneme'); expect(s.ok).toBe(true); const r = await x.vd.rivalOffer(2, 'B', d.id, O(1000000)); expect(r.ok && r.deal.risk).toBe(15); expect(r.ok && r.deal.rulesV).toBe(1); // eski kural sürümü
    const e = await x.vd.open(7, { playerId: 'P2', fromClub: 'K', periodId: 'w1', offer: O(1), windowOpen: false }); if (!e.ok) throw new Error(); const r2 = await x.vd.rivalOffer(2, 'B', e.deal.id, O(1000000)); expect(r2.ok && r2.deal.risk).toBe(20); expect(offerScore(O(1))).toBeGreaterThan(0);
  });
});
