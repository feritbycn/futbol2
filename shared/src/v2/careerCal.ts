/** Kariyer takvimi: her takımın KENDİ kurgusal günü (gerçek saat/İstanbul günüyle ilgisi yok). Saf fonksiyonlar. */
export const CAL_START_YEAR = 2026;
export const DAY_MS = 86_400_000;
/** Maç günü: sezon günü 6'dan başlayıp her tur 7 gün arayla (hafta sonu gibi). */
export const matchDay = (round: number) => 6 + (round - 1) * 7;
export const seasonYear = (season: number) => CAL_START_YEAR + (season - 1);
/** Sezon 1 Eylül'de başlar (kurgusal). */
export const dateOf = (season: number, day: number) => new Date(Date.UTC(seasonYear(season), 8, 1 + day));
export const dayOf = (season: number, y: number, m: number, d: number) => Math.round((Date.UTC(y, m, d) - Date.UTC(seasonYear(season), 8, 1)) / DAY_MS);
export const seasonEndDay = (rounds: number) => matchDay(rounds) + 1;
export interface TransferWindow { from: number; to: number; kind: 'summer' | 'winter' }
/** Kariyer transfer dönemleri (V4.0.3) — TEK merkezi kaynak; ekranlar tarih sabitlemez.
 *  Yaz: 1 Temmuz 00:00 → 16 Eylül 00:00 (15 Eylül dahil). Sezon 1 Eylül'de başladığı için Temmuz–Ağustos kısmı sezon öncesine düşer;
 *  sezon başında pencere 15 Eylül'e kadar (gün 0–14) açıktır. Kış: 1 Ocak 00:00 → 1 Şubat 00:00 (31 Ocak dahil).
 *  `from/to` sezon günüdür (to dahil); hesap takvimden (dayOf) yapılır, yıl değişiminde (artık yıl dahil) kaymaz. */
const WIN_Y = 2026;
export const TRANSFER_WINDOWS: TransferWindow[] = [
  { kind: 'summer', from: dayOf(1, WIN_Y, 6, 1), to: dayOf(1, WIN_Y, 8, 16) - 1 },
  { kind: 'winter', from: dayOf(1, WIN_Y + 1, 0, 1), to: dayOf(1, WIN_Y + 1, 1, 1) - 1 },
];
/** V4.3.47: transfer dönemi kısıtı yok (Global Pazar 7/24). */
/** Eski dönem mantığı korunur (veri/geri dönüş); yalnız eski dönem testleri alwaysOpen=false yapar. */
export const transferMode = { alwaysOpen: true };
export const windowOpen = (day: number) => transferMode.alwaysOpen || TRANSFER_WINDOWS.some((w) => day >= w.from && day <= w.to);
export interface MonthCell { day: number | null; y: number; m: number; d: number; inMonth: boolean }
/** Pazartesi başlangıçlı 6x7 ay ızgarası. */
export function monthGrid(season: number, y: number, m: number): MonthCell[] {
  const first = new Date(Date.UTC(y, m, 1)); const lead = (first.getUTCDay() + 6) % 7; const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) { const dt = new Date(Date.UTC(y, m, 1 - lead + i)); cells.push({ day: dayOf(season, dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()), y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate(), inMonth: dt.getUTCMonth() === m }); }
  return cells;
}
