// V3/14: lig / kupa / tur ödülleri. Her başarı bir kez (benzersiz anahtar: hesap + organizasyon + olay). Sanal TL; gerçek para değil.
import * as S from '@fi/shared';
import type { Save } from './state';
import { leagueOf } from './state';
import * as C from './club';
export type Comp = 'league' | S.CupKind;
export interface PrizeCfg { version: number; table: Record<Comp, [number, number, number]>; champExtra: { entry: number; win: number; draw: number; R16: number; QF: number; SF: number; F: number } }
export const DEFAULT_PRIZE_CFG: PrizeCfg = {
  version: 1,
  table: { league: [60000, 40000, 25000], national: [100000, 65000, 35000], continents: [150000, 90000, 50000], europe: [200000, 125000, 70000], champions: [300000, 180000, 90000], world: [500000, 300000, 150000] },
  champExtra: { entry: 15000, win: 5000, draw: 2000, R16: 15000, QF: 25000, SF: 40000, F: 60000 },
};
export const PRIZE = { cfg: structuredClone(DEFAULT_PRIZE_CFG) as PrizeCfg };
/** Yönetim ayarı: yalnız sayısal, makul sınırlı değerler kabul edilir; sürüm yükselir. */
export function setPrizeCfg(o: Partial<PrizeCfg> | undefined | null) {
  if (!o) return PRIZE.cfg; const n = structuredClone(DEFAULT_PRIZE_CFG) as PrizeCfg; const ok = (v: any) => (typeof v === 'number' && isFinite(v) && v >= 0 && v <= 5_000_000 ? Math.round(v) : undefined);
  for (const k of Object.keys(n.table) as Comp[]) { const t = (o.table as any)?.[k]; if (Array.isArray(t) && t.length === 3) { const v = t.map(ok); if (v.every((x) => x !== undefined)) n.table[k] = v as [number, number, number]; } }
  for (const k of Object.keys(n.champExtra) as (keyof PrizeCfg['champExtra'])[]) { const v = ok((o.champExtra as any)?.[k]); if (v !== undefined) n.champExtra[k] = v; }
  n.version = typeof o.version === 'number' ? Math.max(1, Math.round(o.version)) : PRIZE.cfg.version + 1; PRIZE.cfg = n; return n;
}
/** Lig seviyesi katsayısı: mevcut ekonomiyle aynı ölçek (prizeFirst = 60000·0.5^tier) → 60k tüm liglere sabit uygulanmaz. */
export const tierCoef = (s: Save) => leagueOf(s.leagueId).prizeFirst / 60000;
/** V4.3.96: lig ödülü. 1. sıra 100.000–200.000 Altın (üst lig 200.000, alt liglerde 100.000'e yaklaşır); son sıra bile en az 50.000; aradaki sıralar doğrusal azalır. */
/** V4.3.116: lig ödülü merkezi dengeden (ecoBalance.prize): lig seviyesi × sıralama eğrisi; şampiyon belirgin fazla, son sıra oynanabilir taban alır. */
export const LEAGUE_PRIZE_MIN = 0;
export const leagueFirstPrize = (s: Save) => S.leaguePrizeBy(leagueOf(s.leagueId).tier, 1, leagueOf(s.leagueId).teams);
export const leagueRankPrize = (s: Save, rank: number, teams: number) => S.leaguePrizeBy(leagueOf(s.leagueId).tier, rank, teams);
export const placementAmount = (s: Save, comp: Comp, place: 1 | 2 | 3) => comp === 'league' ? leagueRankPrize(s, place, leagueOf(s.leagueId).teams) : Math.round(PRIZE.cfg.table[comp][place - 1] * tierCoef(s));
/** Sıralama ödülü: (hesap, organizasyon-sürüm, olay) başına tek. Eski kayıtlarla anahtar çakışmaz. */
export function payPlacement(s: Save, comp: Comp, place: 1 | 2 | 3, ref: string, note: string): number {
  const amt = placementAmount(s, comp, place); return C.book(s, { cat: 'prizes', amt, key: `prz:${comp}:${ref}:p${place}`, note }) ? amt : 0;
}
/** Şampiyonlar Arenası ek ödülleri: katılım, grup galibiyet/beraberlik, tur başarıları. Turnuvada o tur yoksa ödül yok; her olay tek sefer. */
export function payChampEvent(s: Save, edId: string, ev: 'entry' | 'win' | 'draw' | 'R16' | 'QF' | 'SF' | 'F', fixtureId?: string, hasStage = true): number {
  if (!hasStage) return 0; const x = PRIZE.cfg.champExtra; const amt = Math.round(x[ev] * tierCoef(s)); const key = ev === 'win' || ev === 'draw' ? `prz:champions:${edId}:${ev}:${fixtureId}` : `prz:champions:${edId}:${ev}`;
  return C.book(s, { cat: 'prizes', amt, key, note: `UCL ${ev}` }) ? amt : 0;
}
/** Lig sezon sonu: 1/2/3 tablodan, diğer sıralar 3.'den aşağı doğru azalır (3.'yi geçmez). */
export function leaguePrize(s: Save, rank: number, teams: number): number { return leagueRankPrize(s, rank, teams); }
