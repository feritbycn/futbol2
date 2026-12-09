// Şartname 26–28: klan turnuva ücreti ve ödül dağıtımı.
import { DEFAULT_CLAN_CFG } from './clanRules';
export type TournamentKind = 'amateur' | 'rising' | 'continents' | 'europe' | 'champions' | 'world';
export const TOURNAMENT_NAMES: Record<TournamentKind, string> = { amateur: 'Amatör Klan Kupası', rising: 'Yükselen Klanlar Kupası', continents: 'Klanlar Kıtalar Kupası', europe: 'Klanlar Avrupa Ligi', champions: 'Klanlar Şampiyonlar Ligi', world: 'Klanlar Dünya Şampiyonası' };
export const tournamentFee = (k: TournamentKind, fees = DEFAULT_CLAN_CFG.fees) => fees[k] ?? 0;
export const CL_PRIZES = [500_000, 400_000, 300_000, 250_000, 200_000, 175_000, 150_000, 125_000, 100_000, 75_000];
export const PRIZE_SCALE: Record<TournamentKind, number> = { champions: 1, europe: 0.6, continents: 0.35, world: 1.5, amateur: 0.1, rising: 0.2 };
export const DIAMONDS = [100, 75, 50, 30, 30, 15, 15, 15, 15, 15];
export const DIAMOND_SCALE: Record<TournamentKind, number> = { champions: 1, europe: 0.6, continents: 0.35, world: 1.5, amateur: 0.1, rising: 0.2 };
export const PLAYER_SHARE = 0.9;
/** Toplam ödül, 20 kişilik referansa göre katılımcı sayısıyla ölçeklenir → kişi başı ödül eşit, eksik kadroyla daha çok kazanma yok. */
export function totalPrize(kind: TournamentKind, rank: number, participants: number): number { if (rank < 1 || rank > 10 || participants < 1) return 0; return Math.floor(CL_PRIZES[rank - 1] * PRIZE_SCALE[kind] * (participants / 20)); }
export const diamondsFor = (kind: TournamentKind, rank: number) => (rank < 1 || rank > 10 ? 0 : Math.floor(DIAMONDS[rank - 1] * DIAMOND_SCALE[kind]));
export interface Participant { userId: number; played: number; assigned: number }
export interface Payout { userId: number; amount: number; diamonds: number }
export interface Settlement { total: number; playersPool: number; clanShare: number; perPerson: number; payouts: Payout[]; forfeited: number; ineligible: number[] }
/** Katılım listesi kilitli; en az %80 maç tamamlayan hak kazanır; hak kazanamayanın payı DİĞERLERİNE EKLENMEZ (yakılır). Kasa payı %10. */
export function settlePrize(kind: TournamentKind, rank: number, locked: Participant[], minDone = 0.8): Settlement {
  const n = locked.length; const total = totalPrize(kind, rank, n); const pool = Math.floor(total * PLAYER_SHARE); const clanShare = total - pool;
  const per = n ? Math.floor(pool / n) : 0; const dia = diamondsFor(kind, rank); const payouts: Payout[] = []; const ineligible: number[] = [];
  for (const p of locked) { const ok = p.assigned > 0 && p.played / p.assigned >= minDone - 1e-9; if (ok) payouts.push({ userId: p.userId, amount: per, diamonds: dia }); else ineligible.push(p.userId); }
  return { total, playersPool: pool, clanShare, perPerson: per, payouts, forfeited: per * ineligible.length + (pool - per * n), ineligible };
}
