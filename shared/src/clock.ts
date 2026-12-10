/** 05/06: Kalıcı sunucu zamanı. Tamamen saf fonksiyonlar: istemci saatine güvenilmez, `now` her zaman sunucudan gelir.
 *  Parça parça ilerletmek tek seferde ilerletmeyle AYNI sonucu verir (yeniden başlatma/gecikme/çift tick güvenli). */
export interface ClockCfg { dayMs: number; matchFgMs: number; matchBgMs: number; hbTimeoutMs: number; hbMinGapMs: number; hbMaxPerMin: number }
export const CLOCK_DEFAULTS: ClockCfg = { dayMs: 2 * 3600_000, matchFgMs: 5 * 60_000, matchBgMs: 10 * 60_000, hbTimeoutMs: 45_000, hbMinGapMs: 5_000, hbMaxPerMin: 12 };
export function clockCfg(o?: Partial<ClockCfg>): ClockCfg { const c = { ...CLOCK_DEFAULTS }; for (const k of Object.keys(CLOCK_DEFAULTS) as (keyof ClockCfg)[]) { const v = (o as any)?.[k]; if (typeof v === 'number' && isFinite(v) && v > 0) c[k] = Math.max(k === 'dayMs' ? 60_000 : 1000, Math.min(v, 7 * 86400_000)); } return c; }
/** Kariyer günü: başlangıçtan beri geçen tam gün (negatif zaman 0). 2 saat = 1 gün → 24 saatte 12 gün. */
export const careerDay = (startMs: number, nowMs: number, cfg: ClockCfg = CLOCK_DEFAULTS) => Math.max(0, Math.floor((nowMs - startMs) / cfg.dayMs));
/** Sonraki günün geri sayımı (ms). */
export const nextDayIn = (startMs: number, nowMs: number, cfg: ClockCfg = CLOCK_DEFAULTS) => { const e = Math.max(0, nowMs - startMs); return cfg.dayMs - (e % cfg.dayMs); };
export interface MatchClock { minute: number; lastTick: number; lastHb: number; hbWindowStart: number; hbCount: number; done: boolean }
export const newMatchClock = (now: number): MatchClock => ({ minute: 0, lastTick: now, lastHb: 0, hbWindowStart: now, hbCount: 0, done: false });
/** Heartbeat: yalnız sunucu zamanıyla; geri giden/çok sık/çok fazla heartbeat yok sayılır (rate limit). */
export function heartbeat(m: MatchClock, now: number, cfg: ClockCfg = CLOCK_DEFAULTS): { ok: boolean; err?: 'too_soon' | 'rate_limited' | 'time_back' } {
  if (now < m.lastHb) return { ok: false, err: 'time_back' };
  if (now - m.hbWindowStart >= 60_000) { m.hbWindowStart = now; m.hbCount = 0; }
  if (m.hbCount >= cfg.hbMaxPerMin) return { ok: false, err: 'rate_limited' };
  if (m.lastHb && now - m.lastHb < cfg.hbMinGapMs) return { ok: false, err: 'too_soon' };
  m.lastHb = now; m.hbCount++; return { ok: true };
}
/** Maç dakikasını ilerlet: son heartbeat + zaman aşımına kadar "ön plan" (5 dk/maç), sonrası "arka plan" (10 dk/maç). `official` ise herkes için sabit (hız avantajı yok). */
export function advanceMatch(m: MatchClock, now: number, cfg: ClockCfg = CLOCK_DEFAULTS, official = false, length = 90): MatchClock {
  if (m.done || now <= m.lastTick) return m; const a = m.lastTick, b = now; const fgEnd = official || !m.lastHb ? a : m.lastHb + cfg.hbTimeoutMs; const fgMs = official ? 0 : Math.max(0, Math.min(b, fgEnd) - a); const bgMs = (b - a) - fgMs;
  const bg = official ? cfg.matchBgMs : cfg.matchBgMs;
  m.minute = Math.min(length, m.minute + (fgMs / cfg.matchFgMs) * length + (bgMs / bg) * length); m.lastTick = b; if (m.minute >= length) m.done = true; return m;
}
/** Türkiye saati (UTC+3) 00:00 sınırı: günlük reklam/görev anahtarı; kariyer günleri bunu değiştirmez. */
export const trDayKey = (nowMs: number) => new Date(nowMs + 3 * 3600_000).toISOString().slice(0, 10);
