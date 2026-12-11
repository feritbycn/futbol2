// 19/20: Yeni Sezon Hazırlık Merkezi — gerçek durumlu kontrol listesi ve gelecek sezon bilgisi (uydurma başarı/hedef yok).
import * as G from './state';
import * as CF from './contractFlow';
import * as SF from './seasonFlow';
import * as Cups from './cups';
import * as Board from './board';

export type PStatus = 'done' | 'review' | 'pending' | 'mandatory';
export interface PItem { id: string; tr: string; en: string; status: PStatus; go: string; note?: { tr: string; en: string } }
export const PSTATUS_TXT: Record<PStatus, [string, string]> = { done: ['Tamamlandı', 'Done'], review: ['İncelenmeli', 'Review'], pending: ['İşlem Bekliyor', 'Action pending'], mandatory: ['Zorunlu İşlem', 'Required'] };
/** Kontrol listesi: yalnız Kadro 'mandatory' olabilir (kaleci/oyuncu sayısı); diğer işler isteğe bağlıdır ve başlatmayı engellemez. */
export function checklist(s: G.Save): PItem[] {
  const res = SF.seasonRes(s); const g = CF.gate(s); const td = CF.coachContract(s); const e = (s as any).eco as { sponsors?: { active: { seasonsLeft: number }[] } } | undefined;
  const sp = (e?.sponsors?.active || []).filter((a) => a.seasonsLeft === 1).length; const lv = g.leavers.length;
  const rights = (Cups.cupsOf(s).rights || []).filter((r: any) => r.season === s.season + 1).length;
  return [
    { id: 'awards', tr: 'Ödüller', en: 'Rewards', status: res && res.celebSeen ? 'done' : 'review', go: 'awards' },
    { id: 'players', tr: 'Futbolcu sözleşmeleri', en: 'Player contracts', status: lv ? 'pending' : 'done', go: 'contracts', note: lv ? { tr: `${lv} oyuncu ayrılacak`, en: `${lv} leaving` } : undefined },
    { id: 'td', tr: 'TD sözleşmesi', en: 'Head coach contract', status: td ? (td.ending ? 'pending' : 'done') : 'review', go: 'contracts', note: !td ? { tr: 'TD yok', en: 'No coach' } : undefined },
    { id: 'squad', tr: 'Kadro', en: 'Squad', status: g.block ? 'mandatory' : g.xi ? 'review' : 'done', go: 'team', note: g.block ? { tr: g.block === 'noGK' ? 'Kaleci gerekli' : 'En az 11 oyuncu', en: g.block === 'noGK' ? 'Goalkeeper needed' : 'At least 11 players' } : g.xi ? { tr: `İlk 11'den ${g.xi} ayrılıyor`, en: `${g.xi} from the XI leaving` } : undefined },
    { id: 'sponsor', tr: 'Sponsor', en: 'Sponsors', status: sp ? 'pending' : 'done', go: 'sponsors', note: sp ? { tr: `${sp} sözleşme bitiyor`, en: `${sp} ending` } : undefined },
    { id: 'finance', tr: 'Finans', en: 'Finance', status: s.money < 0 ? 'review' : 'done', go: 'finance' },
    { id: 'goals', tr: 'Hedefler', en: 'Goals', status: 'review', go: 'board' },
    { id: 'cups', tr: 'Turnuvalar', en: 'Tournaments', status: rights ? 'review' : 'done', go: 'cups', note: rights ? { tr: `${rights} yeni katılım hakkı`, en: `${rights} new entry right(s)` } : undefined },
  ];
}
export interface NextInfo { leagueId: string; changed: 'promoted' | 'relegated' | 'same'; names: { tr: string; en: string }; teams: number; rights: string[]; expectedRank: number }
/** Gelecek sezon: lig (gerçek yükselme/düşme kuralı), uluslararası katılım hakları (gerçek), tahmini beklenti. */
export function nextInfo(s: G.Save): NextInfo | null {
  const r = SF.seasonRes(s); if (!r) return null; const lg = G.leagueOf(r.newLeagueId);
  return { leagueId: r.newLeagueId, changed: r.promoted ? 'promoted' : r.relegated ? 'relegated' : 'same', names: lg.names, teams: lg.teams, rights: (Cups.cupsOf(s).rights || []).filter((x: any) => x.season === s.season + 1).map((x: any) => x.cup as string), expectedRank: Board.expectedRank(s) };
}
