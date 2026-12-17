import { describe, it, expect, vi, afterEach } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as TW from '../web-app/src/game/transferWindow';
import * as WM from '../web-app/src/game/worldmkt';
import * as Cal from '../web-app/src/game/calendar';
import * as Ct from '../web-app/src/game/contracts';
import { mkSave } from './simlib';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)

const setDay = (s: G.Save, d: number) => { Cal.calOf(s).day = d; };
const club = (s: G.Save) => s.market.find((p) => ((p as any)._seller ?? WM.ownerOf(s, p.id)) !== null)!;
const freeP = (s: G.Save) => s.market.find((p) => ((p as any)._seller ?? WM.ownerOf(s, p.id)) === null);
afterEach(() => vi.useRealTimers());
describe('57/64 transfer dönemi son günü', () => {
  it('durum yalnız oyun gününden gelir: cihaz/sunucu saati karışmaz; son gün ve geri sayım', () => {
    const s = mkSave('M-TR-1'); const W = S.TRANSFER_WINDOWS; setDay(s, 10); const a = TW.status(s);
    vi.useFakeTimers(); vi.setSystemTime(new Date('2031-01-01T23:59:59Z')); expect(TW.status(s)).toEqual(a); vi.setSystemTime(new Date('1999-06-01T00:00:00Z')); expect(TW.status(s)).toEqual(a);
    expect(a.open).toBe(true); expect(a.daysLeft).toBe(W[0].to - 10); expect(a.lastDay).toBe(false); expect(a.deadlineLabel).toBe('23:59');
    setDay(s, W[0].to); const l = TW.status(s); expect(l.lastDay).toBe(true); expect(l.daysLeft).toBe(0); expect(l.open).toBe(true);
    setDay(s, W[0].to + 1); const c = TW.status(s); expect(c.open).toBe(false); expect(c.nextOpenIn).toBe(W[1].from - (W[0].to + 1)); setDay(s, W[1].to + 1); expect(TW.status(s).nextOpenIn).toBeNull();
  });
  it('ZORUNLU: kapanıştan sonra yeni kulüp transferi yapılamaz (alım, kiralama, satış, takas, teklif kabulü); istisnalar açık', () => {
    const s = mkSave('M-TR-1'); s.money = 5e7; setDay(s, 10); G.genOffers(s); const cp = club(s)!; const money = s.money, n = s.players.length;
    setDay(s, S.TRANSFER_WINDOWS[0].to + 1); const closed = { ok: false, err: 'transfer.windowClosed' };
    expect(G.buy(s, cp.id)).toEqual(closed); expect(G.loanIn(s, cp.id, 5 as any)).toEqual(closed); expect(G.sell(s, s.players[20].id)).toEqual(closed);
    expect(WM.signFrom(s, cp.id, 1000, 'buy')).toEqual(closed); expect(WM.swap(s, s.players[20].id, cp.id, 0).ok).toBe(false); expect(G.acceptOffer(s, 'O1-x')).toMatchObject({ ok: false });
    expect(s.money).toBe(money); expect(s.players.length).toBe(n); expect(WM.ownerOf(s, cp.id)).not.toBe(G.MY_ID);
    const fa = WM.search(s, { free: true, limit: 5 })[0]; expect(fa).toBeTruthy(); expect(WM.signFrom(s, fa.p.id, 1000, 'free')).toEqual({ ok: true }); expect(WM.ownerOf(s, fa.p.id)).toBe(G.MY_ID);
    const pre = Ct.preCandidates(s, 5)[0]; if (pre) expect(Ct.signPre(s, pre.p.id, { salary: pre.demand * 1.1, seasons: 2 })).toEqual({ ok: true });
    setDay(s, S.TRANSFER_WINDOWS[1].from); expect(TW.gate(s, 'buy').ok).toBe(true); const b = G.buy(s, cp.id); expect(b.err).not.toBe('transfer.windowClosed');
  });
  it('ZORUNLU: bekleyen gelen teklif ve karşı teklifler kapanışta kurala göre çözülür (bir kez, haber + kayıt)', () => {
    const s = mkSave('M-TR-1'); s.money = 5e7; setDay(s, 10); TW.process(s); G.genOffers(s); const n = (s.offers || []).length; expect(n).toBeGreaterThan(0); const to = S.TRANSFER_WINDOWS[0].to; for (const o of s.offers!) expect(o.expires).toBe(to);
    const cp = club(s); const c = TW.registerCounter(s, cp.id, 1, 9999)!; expect(c.expires).toBe(to); expect(TW.countersOf(s).length).toBe(1); expect(TW.registerCounter(s, cp.id, 2, 9999)!.id).toBe(c.id); expect(TW.twOf(s).counters.length).toBe(1);
    setDay(s, to); TW.process(s); expect(s.offers!.length).toBe(n); expect((s as any).eco.news.some((x: any) => x.key === 'news.tw.deadline')).toBe(true);
    setDay(s, to + 1); TW.process(s); expect(s.offers!.length).toBe(0); expect(TW.twOf(s).counters.length).toBe(0); const log = TW.twOf(s).log.filter((x) => x.key === 'closed'); expect(log.length).toBe(1); expect(log[0].n).toBe(n + 1);
    expect((s as any).eco.news.filter((x: any) => x.key === 'news.tw.closed').length).toBe(1); TW.process(s); setDay(s, to + 5); TW.process(s); expect(TW.twOf(s).log.filter((x) => x.key === 'closed').length).toBe(1); expect((s as any).eco.news.filter((x: any) => x.key === 'news.tw.deadline').length).toBe(1);
    expect(TW.acceptCounter(s, c.id)).toEqual({ ok: false, err: 'common.error' }); expect(TW.registerCounter(s, cp.id, 1, 2)).toBeNull();
  });
  it('süresi geçen teklif kabul edilemez; kapalıyken yeni teklif üretilmez; atlanan günler sırayla işlenir', () => {
    const s = mkSave('M-TR-1'); setDay(s, 10); G.genOffers(s); expect(s.offers!.length).toBeGreaterThan(0); const o = s.offers![0]; o.expires = 12; setDay(s, 13); const r = G.acceptOffer(s, o.id); expect(r.ok).toBe(false);
    setDay(s, 80); G.genOffers(s); expect(s.offers).toEqual([]); setDay(s, 5); const t = TW.twOf(s); t.last = 0; setDay(s, 200); TW.process(s); expect(t.last).toBe(200); expect(TW.twOf(s).log.filter((x) => x.key === 'deadline').length).toBe(2); expect(TW.twOf(s).log.filter((x) => x.key === 'closed').length).toBe(2);
  });
  it('son gün: rakip transferleri gerçek kayıttan gelir, tek sefer; sezon değişince kayıt sıfırlanır', () => {
    const s = mkSave('M-TR-1'); const to = S.TRANSFER_WINDOWS[0].to; setDay(s, to - 1); TW.process(s); const before = WM.botTransfers(s, 1, 0); expect(before).toBe(0); setDay(s, to); TW.process(s); const dl = TW.twOf(s).log.find((x) => x.key === 'deadline')!; expect(dl.n).toBeGreaterThan(0);
    const rv = TW.rivalMoves(s); expect(rv.length).toBeGreaterThan(0); for (const m of rv) { expect(m.to).not.toBe(G.MY_ID); expect(WM.ownerOf(s, m.id)).toBe(m.to); } TW.process(s); expect(TW.twOf(s).log.filter((x) => x.key === 'deadline').length).toBe(1);
    s.season++; setDay(s, 0); expect(TW.twOf(s).log.length).toBe(0); expect(TW.twOf(s).season).toBe(s.season);
  });
});
