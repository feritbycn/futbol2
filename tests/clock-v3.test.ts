import { describe, it, expect } from 'vitest';
import { CLOCK_DEFAULTS as C, careerDay, nextDayIn, newMatchClock, heartbeat, advanceMatch, clockCfg, trDayKey } from '@fi/shared';

describe('05/06 sunucu zamanı', () => {
  it('2 gerçek saat = 1 oyun günü: 24 saatte 12, 30 günde 360; geri sayım doğru; negatif zaman 0', () => {
    const t0 = 1_000_000_000_000; expect(careerDay(t0, t0 + 24 * 3600_000)).toBe(12); expect(careerDay(t0, t0 + 30 * 24 * 3600_000)).toBe(360); expect(careerDay(t0, t0 - 5)).toBe(0); expect(nextDayIn(t0, t0 + 30 * 60_000)).toBe(90 * 60_000);
  });
  it('ön plan 5 dk, arka plan 10 dk; parça parça ilerletme tek seferle AYNI (kayıp/yinelenen ilerleme yok)', () => {
    const t0 = 5_000_000; const a = newMatchClock(t0); heartbeat(a, t0 + 1000); advanceMatch(a, t0 + 1000 + 5 * 60_000 + 1000 * 0, { ...C, hbTimeoutMs: 5 * 60_000 });
    expect(a.minute).toBeGreaterThan(80); const cfg = { ...C, hbTimeoutMs: 60_000 };
    const x = newMatchClock(t0); heartbeat(x, t0, cfg); advanceMatch(x, t0 + 60_000 + 600_000, cfg); const y = newMatchClock(t0); heartbeat(y, t0, cfg); for (let t = t0 + 1; t <= t0 + 660_000; t += 7919) advanceMatch(y, t, cfg); advanceMatch(y, t0 + 660_000, cfg);
    expect(y.minute).toBeCloseTo(x.minute, 6); expect(x.minute).toBeCloseTo((60_000 / 300_000) * 90 + (600_000 / 600_000) * 90 > 90 ? 90 : 0, 0);
  });
  it('heartbeat yoksa sadece arka plan hızı (10 dk/maç); maç 90 dk üstüne çıkmaz ve done olur; tekrar ilerletme sonucu değiştirmez', () => {
    const t0 = 9_000; const m = newMatchClock(t0); advanceMatch(m, t0 + 5 * 60_000); expect(m.minute).toBeCloseTo(45, 5); advanceMatch(m, t0 + 99 * 60_000); expect(m.minute).toBe(90); expect(m.done).toBe(true); const snap = JSON.stringify(m); advanceMatch(m, t0 + 200 * 60_000); advanceMatch(m, t0); expect(JSON.stringify(m)).toBe(snap);
  });
  it('resmi maçta herkes için sabit hız (heartbeat hız kazandırmaz)', () => {
    const t0 = 1000; const a = newMatchClock(t0), b = newMatchClock(t0); heartbeat(a, t0); advanceMatch(a, t0 + 40_000, C, true); advanceMatch(b, t0 + 40_000, C, true); expect(a.minute).toBeCloseTo(b.minute, 9);
  });
  it('sahte/çok sık heartbeat ve geri giden saat reddedilir', () => {
    const m = newMatchClock(0); let ok = 0; for (let i = 0; i < 100; i++) if (heartbeat(m, 10_000 + i * 100).ok) ok++; expect(ok).toBeLessThanOrEqual(C.hbMaxPerMin); expect(heartbeat(m, 5)).toMatchObject({ ok: false, err: 'time_back' });
  });
  it('yönetim ayarı sınırlanır; TR 00:00 günlük anahtarı kariyer günlerinden bağımsız', () => {
    expect(clockCfg({ dayMs: 1 }).dayMs).toBe(60_000); expect(clockCfg({ matchFgMs: NaN as any }).matchFgMs).toBe(C.matchFgMs); expect(clockCfg({ matchFgMs: 120_000 }).matchFgMs).toBe(120_000);
    expect(trDayKey(Date.UTC(2026, 11, 9, 20, 59, 59))).toBe('2026-12-09'); expect(trDayKey(Date.UTC(2026, 11, 9, 21, 0, 0))).toBe('2026-12-10');
  });
});
