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
export interface TransferWindow { from: number; to: number }
/** Transfer dönemleri (sezon günü): Eylül–Ekim ortası ve Ocak (kurgusal). */
export const TRANSFER_WINDOWS: TransferWindow[] = [{ from: 0, to: 44 }, { from: 122, to: 152 }];
export const windowOpen = (day: number) => TRANSFER_WINDOWS.some((w) => day >= w.from && day <= w.to);
export interface MonthCell { day: number | null; y: number; m: number; d: number; inMonth: boolean }
/** Pazartesi başlangıçlı 6x7 ay ızgarası. */
export function monthGrid(season: number, y: number, m: number): MonthCell[] {
  const first = new Date(Date.UTC(y, m, 1)); const lead = (first.getUTCDay() + 6) % 7; const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) { const dt = new Date(Date.UTC(y, m, 1 - lead + i)); cells.push({ day: dayOf(season, dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()), y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate(), inMonth: dt.getUTCMonth() === m }); }
  return cells;
}
