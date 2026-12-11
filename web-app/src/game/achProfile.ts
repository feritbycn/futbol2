// V3/16: Takım başarı profili — salt okunur, gerçek arşivden hesaplanır; tahmin/uydurma yok.
// Sıfır payda → null ('Henüz yok'); eksik tarihi veri → 'missing' bayrakları ('kayıt eksik'). Gizli alanlar (bakiye, mesaj, cihaz, risk) profile GİRMEZ.
import type { Save } from './state';
import { leagueOf } from './state';
import { cupsOf, CUP_NAME_TR, type CupRecord } from './cups';
import { achievements, statsStore } from './seasonFlow';
export type CompKey = 'league' | 'national' | 'continents' | 'europe' | 'champions' | 'world';
export const COMP_KEYS: CompKey[] = ['league', 'national', 'continents', 'europe', 'champions', 'world'];
export interface TeamProfile {
  identity: { clubName: string; short: string; country: string; leagueName: string; tier: number; manager: string; level: number };
  source: 'real' | 'demo';
  trophies: Record<CompKey, number>; trophyTotal: number;
  leagueTitlesByTier: { tier: number | null; n: number }[];
  participations: Record<CompKey, number>;
  history: { season: number; comp: CompKey; place: string; opp?: string; score?: string; tier?: number | null; rank?: number; pts?: number }[];
  rates: { championship: number | null; matchWin: number | null; finalWin: number | null; matchWinMissing: boolean };
  records: { longestTitleStreak: number; unbeatenMissing: boolean; bestSeasonPoints: number | null; bestSeasonGoals: number | null; finalsPlayed: number; finalsWon: number; tourLegsNote: string };
  demo: boolean;
}
export const pct = (n: number, d: number): number | null => (d > 0 ? Math.round((n / d) * 1000) / 10 : null);
export const pctText = (v: number | null, tr = true) => (v === null ? (tr ? 'Henüz yok' : 'None yet') : `%${String(v).replace('.', ',')}`);
export function teamProfile(s: Save): TeamProfile {
  const cs = cupsOf(s), arch = [...cs.archive].sort((a, b) => a.season - b.season); const lg = leagueOf(s.leagueId); const ach = achievements(s); const stats = statsStore(s);
  const trophies = Object.fromEntries(COMP_KEYS.map((k) => [k, arch.filter((a) => a.cup === k && a.place === 'champion').length])) as Record<CompKey, number>;
  // lig sezonları: tamamlanmış sezon = başarı kaydı (achv) olan sezonlar
  const leagueSeasons = ach.filter((a) => a.kind !== undefined); const leagueSeasonCount = new Set(leagueSeasons.map((a) => a.season)).size;
  const titles = arch.filter((a) => a.cup === 'league' && a.place === 'champion'); const byTier = new Map<number | null, number>(); for (const t of titles) byTier.set(t.tier ?? null, (byTier.get(t.tier ?? null) || 0) + 1);
  const parts = Object.fromEntries(COMP_KEYS.map((k) => [k, k === 'league' ? leagueSeasonCount : arch.filter((a) => a.cup === k).length])) as Record<CompKey, number>;
  const history: TeamProfile['history'] = [];
  for (const a of ach) history.push({ season: a.season, comp: 'league', place: a.kind === 'champion' ? 'Şampiyon' : a.kind === 'second' ? '2.' : a.kind === 'third' ? '3.' : `${a.rank}.`, rank: a.rank, tier: titles.find((t) => t.season === a.season)?.tier ?? null });
  for (const a of arch) if (a.cup !== 'league') history.push({ season: a.season, comp: a.cup as CompKey, place: ({ champion: 'Şampiyon', final: 'Finalist', semi: 'Yarı final', quarter: 'Çeyrek final', knockout: 'Eleme', group: 'Grup' } as Record<string, string>)[a.place] || a.place, opp: a.opp, score: a.score, tier: a.tier ?? null, rank: a.league?.rank, pts: a.league?.pts });
  history.sort((x, y) => y.season - x.season);
  const seasonsWithStats = Object.values(stats); const played = seasonsWithStats.reduce((t, x) => t + x.played, 0), won = seasonsWithStats.reduce((t, x) => t + x.won, 0);
  const cupTotal = COMP_KEYS.filter((k) => k !== 'league').reduce((t, k) => t + parts[k], 0), cupWon = COMP_KEYS.filter((k) => k !== 'league').reduce((t, k) => t + trophies[k], 0);
  const finals = arch.filter((a) => a.cup !== 'league' && (a.place === 'champion' || a.place === 'final')); const finalsWon = finals.filter((a) => a.place === 'champion').length;
  let streak = 0, best = 0, prev = -99; for (const t of titles) { streak = t.season === prev + 1 ? streak + 1 : 1; prev = t.season; best = Math.max(best, streak); }
  const demo = !!(s as any).demo || !!s.guest;
  return {
    identity: { clubName: s.club.name, short: s.club.short, country: lg.country, leagueName: lg.names.tr, tier: lg.tier, manager: s.username, level: s.managerLevel },
    source: demo ? 'demo' : 'real', trophies, trophyTotal: COMP_KEYS.reduce((t, k) => t + trophies[k], 0), leagueTitlesByTier: [...byTier.entries()].map(([tier, n]) => ({ tier, n })).sort((a, b) => (a.tier ?? 99) - (b.tier ?? 99)),
    participations: parts, history,
    rates: { championship: pct(COMP_KEYS.reduce((t, k) => t + trophies[k], 0), leagueSeasonCount + cupTotal), matchWin: pct(won, played), finalWin: pct(finalsWon, finals.length), matchWinMissing: leagueSeasonCount > seasonsWithStats.length },
    records: { longestTitleStreak: best, unbeatenMissing: true, bestSeasonPoints: seasonsWithStats.length ? Math.max(...seasonsWithStats.map((x) => x.points)) : null, bestSeasonGoals: seasonsWithStats.length ? Math.max(...seasonsWithStats.map((x) => x.gf)) : null, finalsPlayed: finals.length, finalsWon, tourLegsNote: 'Tüm kupalar tek maçlıktır (çift ayak yok).' },
    demo,
  };
}
/** Karşılaştırma: yalnız iki tarafın da bildiği gerçek alanlar. */
export function compareProfiles(a: TeamProfile, b: TeamProfile) { return COMP_KEYS.map((k) => ({ comp: k, name: k === 'league' ? 'Lig şampiyonluğu' : CUP_NAME_TR[k], a: a.trophies[k], b: b.trophies[k] })); }
export type { CupRecord };
export const compRate = (p: TeamProfile, k: CompKey) => pct(p.trophies[k], p.participations[k]);
