// 15/20: Sezon finali — kapanış (ödül/kupa/ödüller) ve yeni sezon başlangıcı AYRI, kalıcı anahtarlı işlemlerdir; çift tıklama/yeniden açma çift ödül/kupa vermez.
import * as G from './state';
import { leagueOf } from './state';

export type CelebKind = 'champion' | 'second' | 'third' | 'promoted' | 'mid' | 'relegated';
export interface Achievement { id: string; season: number; kind: CelebKind; rank: number; clubName: string; leagueName: { tr: string; en: string }; prize: number; prizeType: 'championPrize' | 'leaguePrize'; }
export interface SeasonRes { season: number; rank: number; champion: boolean; promoted: boolean; relegated: boolean; prize: number; newLeagueId: string; awards?: any; committed: true; ach: Achievement[]; celebSeen?: boolean }

/** Gerçek sonuçtan kutlama türleri. Gerçekleşmeyen başarı için kayıt üretilmez. Birden fazla başarı → ayrı kayıtlar (şampiyon + yükselme gibi). */
export function kindsOf(r: { rank: number; champion: boolean; promoted: boolean; relegated: boolean }): CelebKind[] {
  const k: CelebKind[] = [];
  if (r.champion) k.push('champion'); else if (r.rank === 2) k.push('second'); else if (r.rank === 3) k.push('third');
  if (r.promoted) k.push('promoted');
  if (r.relegated) k.push('relegated');
  if (!k.length) k.push('mid');
  return k;
}
export interface SeasonStats { season: number; rank: number; teams: number; points: number; played: number; won: number; drawn: number; lost: number; gf: number; ga: number; gd: number; winPct: number; net: number; netPartial: boolean; fans: number; power: number; lvl: number; dFans: number | null; dPower: number | null; dLvl: number | null }
export const statsStore = (s: G.Save) => ((s as any).seasonStats ||= {}) as Record<number, SeasonStats>;
/** Sezon istatistiği: gerçek tablo/finans defterinden; önceki sezon yoksa karşılaştırma boş kalır. */
export function snapshotStats(s: G.Save, rank: number): SeasonStats {
  const st = statsStore(s); if (st[s.season]) return st[s.season];
  const r = s.table[G.MY_ID]; const e = (s as any).eco as { ledger: { season: number; amt: number }[] } | undefined; const rows = (e?.ledger || []).filter((x) => x.season === s.season);
  const net = rows.reduce((a, x) => a + x.amt, 0); const partial = !!e && e.ledger.length >= 1500 && e.ledger[0]?.season === s.season; const b = (s as any).seasonStart as { season: number; lvl: number; fans: number; power: number } | undefined; const b0 = b && b.season === s.season ? b : null;
  const played = r?.played || 0; const out: SeasonStats = { season: s.season, rank, teams: G.leagueOf(s.leagueId).teams, points: r?.points || 0, played, won: r?.won || 0, drawn: r?.drawn || 0, lost: r?.lost || 0, gf: r?.gf || 0, ga: r?.ga || 0, gd: (r?.gf || 0) - (r?.ga || 0), winPct: played ? Math.round(((r?.won || 0) / played) * 100) : 0, net, netPartial: partial, fans: s.fans, power: G.lineupPower(s), lvl: s.managerLevel, dFans: b0 ? s.fans - b0.fans : null, dPower: b0 ? Math.round((G.lineupPower(s) - b0.power) * 10) / 10 : null, dLvl: b0 ? s.managerLevel - b0.lvl : null };
  st[s.season] = out; return out;
}
export const seasonRes = (s: G.Save): SeasonRes | null => { const r = (s as any).seasonRes as SeasonRes | undefined; return r && r.season === s.season ? r : null; };
export const achievements = (s: G.Save): Achievement[] => ((s as any).achv ||= []) as Achievement[];

/** Sezonu kapat: endSeason yalnız BİR kez çalışır. Dönüş: kayıtlı sonuç (zaten kapalıysa aynısı). */
export function closeSeason(s: G.Save): SeasonRes {
  const ex = seasonRes(s); if (ex) return ex;
  if (!G.once(s, `season${s.season}`, 'close')) { const old = (s as any).seasonRes; if (old) return old; }
  const lg = leagueOf(s.leagueId), clubName = s.club.name, season = s.season;
  const sum = G.endSeason(s);
  const ach: Achievement[] = kindsOf(sum).map((kind, i) => ({ id: `achv:${season}:${kind}`, season, kind, rank: sum.rank, clubName, leagueName: lg.names, prize: i === 0 ? sum.prize : 0, prizeType: kind === 'champion' ? 'championPrize' : 'leaguePrize' }));
  const book = achievements(s); for (const a of ach) if (!book.some((b) => b.id === a.id)) book.push(a); // kalıcı kariyer kaydı; tekrar eklenmez, transferde silinmez
  const res: SeasonRes = { season, rank: sum.rank, champion: sum.champion, promoted: sum.promoted, relegated: sum.relegated, prize: sum.prize, newLeagueId: sum.newLeagueId, awards: sum.awards, committed: true, ach };
  snapshotStats(s, sum.rank); (s as any).seasonRes = res; return res;
}
/** Yeni sezonu başlat (kapanış yapılmışsa; tek işlem anahtarı). */
export function beginNextSeason(s: G.Save): boolean {
  const r = seasonRes(s); if (!r) return false;
  if (!G.once(s, `season${s.season}`, 'begin')) return false;
  G.startNextSeason(s, r as any); (s as any).seasonRes = undefined; (s as any).calTick = { at: Date.now() }; /* yeni sezon: takvim ilerleme birikimi sıfırdan; ilk maç bekleme süresi startSeason'da */ return true;
}
export const celebSeen = (s: G.Save) => !!seasonRes(s)?.celebSeen;
export const markCelebSeen = (s: G.Save) => { const r = seasonRes(s); if (r) r.celebSeen = true; };
