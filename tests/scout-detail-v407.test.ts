import { describe, it, expect } from 'vitest';
import * as G from '../web-app/src/game/state';
import * as V34 from '../web-app/src/game/v34';
import * as Cal from '../web-app/src/game/calendar';
import * as TW from '../web-app/src/game/transferWindow';
import * as WM from '../web-app/src/game/worldmkt';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)
const mk = () => G.newSave({ lang: 'tr', username: 'ScD', guest: true, club: { name: 'Test FK', short: 'TFK', country: 'TR', leagueId: 'M-TR-4', gender: 'M', colors: ['#123456', '#ffcc00'], emblem: { shape: 0, icon: 0, pattern: 0 }, stadiumName: 'A', slogan: '' } } as any);
const openWin = (s: G.Save) => { for (let d = 0; d < 400; d++) { Cal.calOf(s).day = d; if (TW.status(s).open) return; } };
const pick = (s: G.Save) => { const r = WM.search(s, {} as any); const x = r.find((y) => y.club !== null && V34.candidate(s, y.p.id)?.available); return x!.p.id; };
describe('Aşama 13.2/13.3: gözlemci adayı aynı ekranda satın alma', () => {
  it('transfer dönemi kapalıyken neden gösterilir ve satın alma reddedilir', () => { const s = mk(); s.money = 5e7; for (let d = 0; d < 400; d++) { Cal.calOf(s).day = d; if (!TW.status(s).open) break; } const id = pick(s); const q = V34.scoutQuote(s, id); expect(q.ok).toBe(false); expect(q.err).toBe('transfer.windowClosed'); expect(V34.scoutBuy(s, id, 1).ok).toBe(false); });
  it('fiyat teklifi gerçek kurala göre; yanlış fiyat reddedilir; onaylı satın alma tek sefer, bakiye düşer, kayıt "Gözlemci"', () => {
    const s = mk(); s.money = 5_000_000_000; openWin(s); const id = pick(s); const q = V34.scoutQuote(s, id); expect(q.ok).toBe(true); expect(q.total).toBe(q.price); expect(q.after).toBe(q.balance - q.price);
    const bad = V34.scoutBuy(s, id, q.price + 5); expect(bad.ok).toBe(false); expect(bad.err).toBe('price_changed'); expect(s.players.some((p) => p.id === id)).toBe(false);
    const m0 = s.money; const r = V34.scoutBuy(s, id, q.price); expect(r.ok).toBe(true); expect(s.money).toBe(m0 - q.price); expect(s.players.some((p) => p.id === id)).toBe(true);
    const again = V34.scoutBuy(s, id, q.price); expect(again.ok).toBe(false); expect(s.money).toBe(m0 - q.price); const rec = (V34.v34(s) as any).scoutBuys[0]; expect(rec.source).toBe('Gözlemci'); expect(rec.before - rec.after).toBe(q.price);
    expect(V34.scoutQuote(s, id).ok).toBe(false);
  });
  it('yetersiz bakiye reddedilir; düşük teklif karşı teklif döner; yeterli teklif kabul edilir', () => {
    const s = mk(); openWin(s); const id = pick(s); s.money = 10; const q = V34.scoutQuote(s, id); expect(V34.scoutBuy(s, id, q.price).ok).toBe(false); expect(s.players.some((p) => p.id === id)).toBe(false);
    s.money = 5_000_000_000; const lo = V34.scoutBuy(s, id, 0, 1); expect(lo.ok).toBe(false); expect(lo.err).toBe('counter'); expect(lo.counter).toBe(q.price); expect(V34.scoutBuy(s, id, 0, q.price + 1000).ok).toBe(true);
  });
});
