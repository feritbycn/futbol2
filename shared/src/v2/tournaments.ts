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

// ---- 12/64 sportif yeterlilik, sezon ve formatlar
export const TOURNAMENT_ORDER: TournamentKind[] = ['amateur', 'rising', 'continents', 'europe', 'champions', 'world'];
/** Katılım için gereken klan savaş ligi kademesi (CLAN_TIERS indeksi). Alt turnuvada ilk 3 bitiren klan bir üst kademeye geçmiş sezon hakkı kazanır. */
export const REQUIRED_TIER: Record<TournamentKind, number> = { amateur: 0, rising: 1, continents: 2, europe: 3, champions: 4, world: 5 };
export const SEASON_DAYS = 30;
export const TEAM_SIZES = [5, 10, 20] as const;
export const QUALIFY_TOP = 3;
export const nextKind = (k: TournamentKind): TournamentKind | null => TOURNAMENT_ORDER[TOURNAMENT_ORDER.indexOf(k) + 1] ?? null;
export interface Qualification { ok: boolean; needTier: number; tier: number; viaSeason: boolean }
export function qualification(kind: TournamentKind, tier: number, unlocked: string[] = []): Qualification {
  const needTier = REQUIRED_TIER[kind]; const viaSeason = unlocked.includes(kind); return { ok: tier >= needTier || viaSeason, needTier, tier, viaSeason };
}

// ---- 13/64 kalıcı koleksiyon (kupa, yıldız, rozet, forma, tema): klan değişse de kişisel olarak kalır
export interface CollectionItem { id: string; kind: 'trophy' | 'star' | 'badge' | 'kit' | 'theme'; tournament: TournamentKind; rank: number; tid: string; at: number }
export function collectionFor(kind: TournamentKind, rank: number, tid: string, at: number): CollectionItem[] {
  if (rank < 1 || rank > 10) return []; const out: CollectionItem[] = [{ id: `badge:${tid}`, kind: 'badge', tournament: kind, rank, tid, at }];
  if (rank <= 3) out.push({ id: `trophy:${tid}`, kind: 'trophy', tournament: kind, rank, tid, at });
  if (rank === 1) out.push({ id: `star:${tid}`, kind: 'star', tournament: kind, rank, tid, at }, { id: `kit:${kind}`, kind: 'kit', tournament: kind, rank, tid, at }, { id: `theme:${kind}`, kind: 'theme', tournament: kind, rank, tid, at });
  return out;
}
export interface PrizeRecord { tid: string; name: string; kind: TournamentKind; rank: number; clanId: number; amount: number; diamonds: number; at: number }
