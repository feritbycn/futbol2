import { describe, it, expect } from 'vitest';
import * as S from '@fi/shared';
import { transferMode as __tm } from '@fi/shared'; __tm.alwaysOpen = false; // V4.3.47: bu dosya ESKİ dönem mantığını test eder (varsayılan artık 7/24 açık)

const ist = (y: number, m: number, d: number, h = 0, mi = 0) => S.localToUtc(y, m - 1, d, h) + mi * 60_000; // İstanbul yerel zamanı → UTC ms

describe('V4.0.3 kariyer transfer dönemleri', () => {
  it('yaz: 1 Temmuz 00:00 → 15 Eylül dahil; kış: 1 Ocak → 31 Ocak dahil (tarihler takvimden hesaplanır)', () => {
    const [su, wi] = S.TRANSFER_WINDOWS; expect(su.kind).toBe('summer'); expect(wi.kind).toBe('winter');
    for (const season of [1, 2, 3, 4, 7]) {
      const d = (day: number) => S.dateOf(season, day).toISOString().slice(0, 10); const y = S.seasonYear(season);
      expect(d(su.from)).toBe(`${y}-07-01`); expect(d(su.to)).toBe(`${y}-09-15`); expect(d(su.to + 1)).toBe(`${y}-09-16`);
      expect(d(wi.from)).toBe(`${y + 1}-01-01`); expect(d(wi.to)).toBe(`${y + 1}-01-31`); expect(d(wi.to + 1)).toBe(`${y + 1}-02-01`);
    }
  });
  it('sezon Eylül 1\'de başlar: gün 0–14 açık (15 Eylül dahil), gün 15 kapalı; kış 122–152; aradaki günler kapalı', () => {
    expect(S.careerStatus(1, 0).open).toBe(true); expect(S.careerStatus(1, 14).open).toBe(true); expect(S.careerStatus(1, 14).lastDay).toBe(true); expect(S.careerStatus(1, 14).daysLeft).toBe(0);
    expect(S.careerStatus(1, 15).open).toBe(false); expect(S.careerStatus(1, 15).nextOpenIn).toBe(122 - 15); expect(S.careerStatus(1, 121).open).toBe(false);
    expect(S.careerStatus(1, 122).open).toBe(true); expect(S.careerStatus(1, 152).open).toBe(true); expect(S.careerStatus(1, 152).lastDay).toBe(true); expect(S.careerStatus(1, 153).open).toBe(false);
    expect(S.careerStatus(1, 153).nextOpenIn).toBeNull();
  });
  it('yıl değişiminde dönem kimliği sezonla ilerler; yeni sezon başında yaz yine açık (sezon hazırlığı en az 15 gün)', () => {
    expect(S.careerStatus(1, 0).periodId).toBe('career:S1-summer'); expect(S.careerStatus(2, 0).periodId).toBe('career:S2-summer'); expect(S.careerStatus(1, 130).periodId).toBe('career:S1-winter');
    const open = Array.from({ length: 40 }, (_, d) => S.careerStatus(2, d)).filter((x) => x.open).length; expect(open).toBe(15);
  });
  it('durum yalnız oyun günü ve sezondan gelir (aynı girdi aynı çıktı; cihaz saati karışmaz)', () => {
    const a = S.careerStatus(3, 10); const b = S.careerStatus(3, 10); expect(a).toEqual(b);
  });
});

describe('V4.0.3 online/klan haftalık dönem (Europe/Istanbul)', () => {
  it('Pazartesi 00:00 açılır, Perşembe 00:00 kapanır; Pzt-Sal-Çar açık, Per-Paz kapalı', () => {
    // 2026-12-14 Pazartesi
    const open0 = ist(2026, 12, 14, 0, 0), before = open0 - 1, thu = ist(2026, 12, 17, 0, 0);
    expect(S.weeklyStatus('online', before).open).toBe(false); expect(S.weeklyStatus('online', open0).open).toBe(true);
    expect(S.weeklyStatus('online', ist(2026, 12, 15, 12)).open).toBe(true); expect(S.weeklyStatus('online', ist(2026, 12, 16, 23, 59)).open).toBe(true);
    expect(S.weeklyStatus('online', thu - 1).open).toBe(true); expect(S.weeklyStatus('online', thu).open).toBe(false);
    for (const d of [17, 18, 19, 20]) expect(S.weeklyStatus('online', ist(2026, 12, d, 12)).open).toBe(false);
    expect(S.weeklyStatus('online', ist(2026, 12, 21, 0)).open).toBe(true);
  });
  it('kapanış/açılış anları ve dönem kimliği: ISO hafta, online ve klan ayrı kimlikler', () => {
    const st = S.weeklyStatus('online', ist(2026, 12, 15, 10)); expect(st.openAt).toBe(ist(2026, 12, 14)); expect(st.closeAt).toBe(ist(2026, 12, 17)); expect(st.periodId).toBe('online:2026-W51');
    expect(S.weeklyStatus('clan', ist(2026, 12, 15, 10)).periodId).toBe('clan:2026-W51'); expect(st.tz).toBe('Europe/Istanbul');
    const closed = S.weeklyStatus('online', ist(2026, 12, 18, 9)); expect(closed.open).toBe(false); expect(closed.nextOpenAt).toBe(ist(2026, 12, 21)); expect(closed.closeAt).toBeNull();
  });
  it('yıl değişimi haftası (ISO 2026-W53 / 2027-W01) ve sınır doğru', () => {
    expect(S.isoWeekId(ist(2026, 12, 31, 12))).toBe('2026-W53'); expect(S.isoWeekId(ist(2027, 1, 4, 12))).toBe('2027-W01');
    const s = S.weeklyStatus('online', ist(2026, 12, 29, 12)); expect(s.open).toBe(true); expect(s.periodId).toBe('online:2026-W53'); expect(s.closeAt).toBe(ist(2026, 12, 31));
  });
  it('son gün (kapanışa 24 saat), 1 saat ve 10 dakika bayrakları; sunucu saatinden bağımsız saf hesap (yeniden başlatma kaydırmaz)', () => {
    const close = ist(2026, 12, 17); const a = S.weeklyStatus('online', close - 25 * 3600_000), b = S.weeklyStatus('online', close - 23 * 3600_000), c = S.weeklyStatus('online', close - 50 * 60_000), d = S.weeklyStatus('online', close - 5 * 60_000);
    expect(a.lastDay).toBe(false); expect(b.lastDay).toBe(true); expect(b.closingSoon).toBe(false); expect(c.closingSoon).toBe(true); expect(c.last10).toBe(false); expect(d.last10).toBe(true);
    expect(S.weeklyStatus('online', close - 23 * 3600_000)).toEqual(b); // aynı girdi → aynı çıktı
  });
  it('yapılandırma: ek dönem kapalı günü açar, engel açık günü kapatır; bozuk yapılandırma varsayılana düşer', () => {
    const fri = ist(2026, 12, 18, 12); const cfg = { ...S.defaultScopeCfg(), extra: [{ id: 'X1', from: ist(2026, 12, 18), to: ist(2026, 12, 19) }] };
    const s = S.weeklyStatus('online', fri, cfg); expect(s.open).toBe(true); expect(s.source).toBe('extra'); expect(s.periodId).toBe('online:X1'); expect(S.weeklyStatus('online', fri).open).toBe(false);
    const blk = { ...S.defaultScopeCfg(), blocks: [{ id: 'B1', from: ist(2026, 12, 15), to: ist(2026, 12, 16) }] }; expect(S.weeklyStatus('online', ist(2026, 12, 15, 5), blk).open).toBe(false); expect(S.weeklyStatus('online', ist(2026, 12, 15, 5), blk).source).toBe('blocked'); expect(S.weeklyStatus('online', ist(2026, 12, 16, 5), blk).open).toBe(true);
    const bad = S.cleanCfg({ weekly: { openDow: 9, closeDow: 9 }, extra: [{ id: 'x', from: 5, to: 3 }, 'z'] }); expect(bad.weekly).toEqual(S.DEFAULT_WEEKLY); expect(bad.extra).toEqual([]);
    expect(S.weeklyStatus('online', ist(2026, 12, 15, 5), bad as any).open).toBe(true);
  });
  it('açık artırma bitişi kapanıştan sonraya planlanamaz', () => {
    const now = ist(2026, 12, 15, 10), close = ist(2026, 12, 17); expect(S.endsBeforeClose('online', now, close)).toBe(true); expect(S.endsBeforeClose('online', now, close + 1)).toBe(false); expect(S.endsBeforeClose('online', ist(2026, 12, 18), ist(2026, 12, 18, 5))).toBe(false);
  });
});

describe('V4.0.3 işlem matrisi ve serbest oyuncu istisnası', () => {
  it('kapalı dönemde araştırma/takip/geçmiş/bütçe/sözleşme yenileme/ön anlaşma açık; alım/satış/kiralama/takas/tescil/açık artırma sonucu dönem ister', () => {
    for (const a of ['research', 'filter', 'watch', 'history', 'budget_view', 'renew', 'pre_agree'] as S.TransferAction[]) { expect(S.actionAlwaysOpen(a)).toBe(true); expect(S.actionNeedsWindow(a)).toBe(false); }
    for (const a of ['buy', 'sell', 'loan', 'swap', 'register', 'auction_settle'] as S.TransferAction[]) expect(S.actionNeedsWindow(a)).toBe(true);
  });
  it('serbest oyuncu istisnası: kapanıştan önce serbest kalmış + kontenjan varsa; fesihle kapanış sonrası serbest kalan olamaz', () => {
    expect(S.freeExceptionOk({ freedAt: 100, lastCloseAt: 200, used: 0 })).toEqual({ ok: true });
    expect(S.freeExceptionOk({ freedAt: 250, lastCloseAt: 200, used: 0 })).toEqual({ ok: false, err: 'freed_after_close' });
    expect(S.freeExceptionOk({ freedAt: 100, lastCloseAt: 200, used: 3 })).toEqual({ ok: false, err: 'quota_full' });
    expect(S.freeExceptionOk({ freedAt: null, lastCloseAt: 200, used: 0 })).toEqual({ ok: false, err: 'not_free' });
    expect(S.freeExceptionOk({ freedAt: 100, lastCloseAt: 200, used: 0 }, { enabled: false, maxPerPeriod: 3 })).toEqual({ ok: false, err: 'free_exception_off' });
  });
});
