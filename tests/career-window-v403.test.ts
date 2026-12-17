import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import * as G from '../web-app/src/game/state';
import * as TW from '../web-app/src/game/transferWindow';
import * as WM from '../web-app/src/game/worldmkt';
import * as Cal from '../web-app/src/game/calendar';
import { mkSave } from './simlib';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)

const setDay = (s: G.Save, d: number) => { Cal.calOf(s).day = d; };
describe('V4.0.3 kariyer: kapalı dönemde serbest oyuncu istisnası', () => {
  it('kapanıştan ÖNCE serbest kalmış oyuncu kontenjan dahilinde kaydedilebilir; kapanış SONRASI serbest bırakılan kaydedilemez (fesih suistimali); kontenjan dolunca durur', () => {
    const s = mkSave('M-TR-1'); s.money = 5e8; setDay(s, 30); expect(TW.status(s).open).toBe(false);
    const fas = WM.search(s, { free: true, limit: 8 }).map((x) => x.p.id); expect(fas.length).toBeGreaterThanOrEqual(5);
    // fesih suistimali: gün 20'de (kapanış 14'ten sonra) serbest bırakılmış
    const bad = fas[0]; const w = WM.wmOf(s); w.moves[bad] = { club: null, salary: 1000, seasonsLeft: 1, v: 1, hist: [{ day: 20, season: s.season, round: 1, from: 'X', to: null, fee: 0, kind: 'release' }] };
    expect(WM.signFrom(s, bad, 1000, 'free')).toEqual({ ok: false, err: 'transfer.freeAfterClose' }); expect(WM.ownerOf(s, bad)).toBeNull();
    // gün 5'te serbest kalmış (kapanıştan önce)
    const good = fas[1]; w.moves[good] = { club: null, salary: 1000, seasonsLeft: 1, v: 1, hist: [{ day: 5, season: s.season, round: 1, from: 'X', to: null, fee: 0, kind: 'release' }] };
    expect(WM.signFrom(s, good, 1000, 'free')).toEqual({ ok: true }); expect(WM.ownerOf(s, good)).toBe(G.MY_ID);
    // kontenjan (3): 2 daha, dördüncü reddedilir
    expect(WM.signFrom(s, fas[2], 1000, 'free').ok).toBe(true); expect(WM.signFrom(s, fas[3], 1000, 'free').ok).toBe(true); expect(WM.signFrom(s, fas[4], 1000, 'free')).toEqual({ ok: false, err: 'transfer.freeQuota' });
    // yeni dönem açılınca (kış) normal kayıt serbest; kontenjan sayacı yalnız kapalı kayıtları sayar
    setDay(s, 122); expect(WM.signFrom(s, fas[4], 1000, 'free').ok).toBe(true);
  });
  it('kapalı dönemde kulüpten alım, kiralama ve satış reddedilir; ön anlaşma (pre) ve akademi açık kalır', () => {
    const s = mkSave('M-TR-1'); setDay(s, 60); expect(TW.gate(s, 'buy')).toEqual({ ok: false, err: 'transfer.windowClosed' }); expect(TW.gate(s, 'sell').ok).toBe(false); expect(TW.gate(s, 'loan').ok).toBe(false); expect(TW.gate(s, 'swap').ok).toBe(false);
    expect(TW.gate(s, 'pre').ok).toBe(true); expect(TW.gate(s, 'academy').ok).toBe(true); expect(TW.gate(s, 'free')).toEqual({ ok: false, err: 'transfer.windowClosed' }); // id verilmeden istisna işlemez
  });
  it('durum alanları: dönem kimliği, tür, ilerleme; sezon başı (gün 0) açık, 15 Eylül (gün 14) son gün', () => {
    const s = mkSave('M-TR-1'); setDay(s, 0); const a = TW.status(s); expect(a).toMatchObject({ open: true, kind: 'summer', periodId: `career:S${s.season}-summer`, daysLeft: 14 });
    setDay(s, 14); expect(TW.status(s)).toMatchObject({ open: true, lastDay: true }); setDay(s, 15); expect(TW.status(s).open).toBe(false); setDay(s, 130); expect(TW.status(s)).toMatchObject({ open: true, kind: 'winter' });
  });
});
