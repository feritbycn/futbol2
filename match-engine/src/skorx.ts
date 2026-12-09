// SkorX tahmin merkezi: tahmin türleri, doğrulama (maç motoru olaylarından), hak ve sıralama kuralları. Gerçek para/bahis yoktur.
import { MatchResult } from './types';

export const PRED_TYPES = ['result', 'score', 'halftime', 'btts', 'firstTeam', 'totalGoals', 'scorer', 'motm', 'corners', 'cards'] as const;
export type PredType = typeof PRED_TYPES[number];

export interface MatchSummary {
  score: [number, number]; ht: [number, number]; scorers: { id: string; side: 'home' | 'away' }[]; firstSide: 'home' | 'away' | 'none';
  corners: number; cards: number; motm: string; motmName: string;
}
/** Motorun gerçek olaylarından özet çıkarır (istemci sonuç bildiremez; her yerde aynı fonksiyon). */
export function summarize(r: MatchResult): MatchSummary {
  let ht: [number, number] = [0, 0], seenHt = false;
  const goals = r.events.filter((e) => (e.type === 'goal' || e.type === 'penaltyScored') && e.half <= 2);
  for (const e of r.events) if (e.type === 'halftime' && !seenHt) { ht = [e.score[0], e.score[1]]; seenHt = true; }
  if (!seenHt) { const g1 = goals.filter((g) => g.half === 1); ht = [g1.filter((g) => g.side === 'home').length, g1.filter((g) => g.side === 'away').length]; }
  const scorers = goals.filter((g) => g.playerId).map((g) => ({ id: g.playerId as string, side: g.side as 'home' | 'away' }));
  const mp = r.players.find((p) => p.id === r.motm);
  return {
    score: [r.score[0], r.score[1]], ht, scorers, firstSide: goals[0] ? (goals[0].side as 'home' | 'away') : 'none',
    corners: r.stats.home.corners + r.stats.away.corners, cards: r.stats.home.yellow + r.stats.away.yellow + r.stats.home.red + r.stats.away.red, motm: r.motm, motmName: mp?.name || '',
  };
}
export const sign1x2 = (a: number, b: number) => (a > b ? '1' : a < b ? '2' : 'X');
export const totalBucket = (n: number) => (n <= 1 ? '0-1' : n <= 3 ? '2-3' : '4+');
export const cornerBucket = (n: number) => (n <= 8 ? 'u9' : n <= 11 ? 'm' : 'o12');
export const cardBucket = (n: number) => (n <= 2 ? 'u3' : n <= 5 ? 'm' : 'o6');
export const PICKS: Record<string, string[] | null> = {
  result: ['1', 'X', '2'], halftime: ['1', 'X', '2'], btts: ['yes', 'no'], firstTeam: ['home', 'away', 'none'], totalGoals: ['0-1', '2-3', '4+'], corners: ['u9', 'm', 'o12'], cards: ['u3', 'm', 'o6'],
  score: null, scorer: null, motm: null,
};
export function validPick(type: string, pick: string, squadIds?: string[]): boolean {
  if (!(PRED_TYPES as readonly string[]).includes(type)) return false;
  if (type === 'score') return /^[0-9]-[0-9]$/.test(pick);
  if (type === 'scorer' || type === 'motm') return !!pick && (!squadIds || squadIds.includes(pick));
  return (PICKS[type] as string[]).includes(pick);
}
/** Seçimin gerçek sonuçla doğrulanması. */
export function judge(type: string, pick: string, m: MatchSummary): { correct: boolean; actual: string } {
  switch (type) {
    case 'result': { const a = sign1x2(m.score[0], m.score[1]); return { correct: a === pick, actual: a }; }
    case 'score': { const a = `${m.score[0]}-${m.score[1]}`; return { correct: a === pick, actual: a }; }
    case 'halftime': { const a = sign1x2(m.ht[0], m.ht[1]); return { correct: a === pick, actual: a }; }
    case 'btts': { const a = m.score[0] > 0 && m.score[1] > 0 ? 'yes' : 'no'; return { correct: a === pick, actual: a }; }
    case 'firstTeam': return { correct: m.firstSide === pick, actual: m.firstSide };
    case 'totalGoals': { const a = totalBucket(m.score[0] + m.score[1]); return { correct: a === pick, actual: a }; }
    case 'scorer': return { correct: m.scorers.some((s) => s.id === pick), actual: m.scorers.map((s) => s.id).join(',') || '-' };
    case 'motm': return { correct: m.motm === pick, actual: m.motmName || m.motm };
    case 'corners': { const a = cornerBucket(m.corners); return { correct: a === pick, actual: a }; }
    case 'cards': { const a = cardBucket(m.cards); return { correct: a === pick, actual: a }; }
  }
  return { correct: false, actual: '' };
}
export const SKX_LEVELS: [number, string][] = [[0, 'rookie'], [200, 'amateur'], [600, 'analyst'], [1500, 'expert'], [3500, 'master'], [8000, 'legend']];
export const skxLevel = (tp: number) => [...SKX_LEVELS].reverse().find(([min]) => tp >= min)?.[1] || 'rookie';
export const accuracy = (correct: number, settled: number) => (settled ? Math.round((correct / settled) * 1000) / 10 : 0);
/** Doğruluk sıralamasına girmek için en az tamamlanmış tahmin sayısı. */
export const rankedByAccuracy = (settled: number, min: number) => settled >= min;
export const SKX_COSMETICS: { id: string; kind: string; cost: number }[] = [
  { id: 'frame_gold', kind: 'frame', cost: 300 }, { id: 'title_master', kind: 'title', cost: 500 }, { id: 'badge_tactician', kind: 'badge', cost: 400 }, { id: 'kit_skin', kind: 'kit', cost: 700 }, { id: 'card_frame', kind: 'cardframe', cost: 900 },
  { id: 'stadium_deco', kind: 'stadium', cost: 800 }, { id: 'goal_anim', kind: 'goalanim', cost: 600 }, { id: 'sticker', kind: 'sticker', cost: 250 }, { id: 'bg_pro', kind: 'bg', cost: 450 }, { id: 'champ_badge', kind: 'badge', cost: 1500 },
];
