import * as IR from './injuryRt';
import * as S from '@fi/shared';
import type { Save } from './state';
import type { Player } from '@fi/shared';
import { careerOf } from './careerHist';
import { liveMatchId } from './live';

/** 24: Sakatlık dosyası — fikstüre bağlı dönüş, tedavi geçmişi, nüks riski, yoğun tedavi planı. Örnekler garanti değil; hesaplar gerçek fikstürden. */
export interface InjCase { type: string; severity: 'light' | 'medium' | 'serious'; origin: number; normalLeft: number; left: number; treated: number; startSeason: number; startRound: number; missed: { id: string; round: number; opp: string }[]; returnRound: number | null; returnDay: number | null; minSafe: number; relapse: number; planned: boolean; planEligible: boolean }
const MIN_SAFE: Record<string, number> = { fatigue: 0, contact: 1, muscle: 1, ankle: 1, knee: 2, long: 3 };
export const severityOf = (origin: number): InjCase['severity'] => (origin <= 2 ? 'light' : origin <= 5 ? 'medium' : 'serious');
/** Fiziksel gün karşılığı (kurgusal denge): hafif 1–3, kas 3–7, zorlanma 7–14, bağ 15–30, ağır 30–180 gün; maç başına ~7 gün. */
export const daysFor = (matches: number) => Math.max(1, Math.round(matches * 7));
export function caseOf(s: Save, p: Player): InjCase | null {
  if (!p.injury) return null; const rec = careerOf(s, p.id)?.injuries.slice(-1)[0]; const origin = rec && rec.season === s.season ? Math.max(rec.matches, p.injury.matchesLeft) : p.injury.matchesLeft;
  const elapsed = rec && rec.season === s.season ? Math.max(0, s.round - rec.round) : 0; const normalLeft = Math.max(p.injury.matchesLeft, origin - elapsed); const left = p.injury.matchesLeft; const treated = Math.max(0, normalLeft - left);
  const mine = s.fixtures.filter((f) => !f.played && (f.home === 'ME' || f.away === 'ME') && f.round >= s.round).sort((a, b) => a.round - b.round); const missed = mine.slice(0, left).map((f) => ({ id: f.id, round: f.round, opp: f.home === 'ME' ? f.away : f.home }));
  const ret = mine[left] || null; const planned = !!(p.injury as any)._planned; const sev = severityOf(origin);
  return { type: p.injury.type, severity: sev, origin, normalLeft, left, treated, startSeason: rec?.season ?? s.season, startRound: rec?.round ?? s.round, missed, returnRound: ret ? ret.round : null, returnDay: ret ? S.matchDay(ret.round) : null, minSafe: MIN_SAFE[p.injury.type] ?? 1, relapse: treated > 0 ? Math.min(35, 5 + 5 * treated) : 3, planned, planEligible: !planned && sev !== 'serious' && left >= 2 && p.injury.type !== 'long' && p.injury.type !== 'knee' };
}
/** Yoğun tedavi sonrası beklenen kalan maç (tıbbi alt sınıra göre). Örn. 3 maç → 1 maç. */
export const planAfter = (left: number, type: string) => S.reduceInjury(left, left - Math.ceil(left / 3), type);
/** Önceden tanımlı yoğun tedavi planı: iki DOĞRULANMIŞ sağlık reklamı karşılığı (çağıran iki reklamı izlettirmiştir). Günlük 2 sağlık reklamı ve toplam sınırı tüketir; aynı vakada bir kez. */
export function intensivePlan(s: Save, pid: string, rd: { day: (s: Save) => any; limitHealth: number; limitTotal: number }): { ok: boolean; err?: string; before?: number; after?: number } {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; const p = s.players.find((x) => x.id === pid); if (!p?.injury) return { ok: false, err: 'no_injury' }; const c = caseOf(s, p)!; if (!c.planEligible) return { ok: false, err: c.planned ? 'plan_used' : 'not_eligible' };
  const u = rd.day(s); u.cats ||= {}; if ((u.cats.health || 0) + 2 > rd.limitHealth) return { ok: false, err: 'category_limit' }; if (u.total + 2 > rd.limitTotal) return { ok: false, err: 'total_limit' };
  const before = p.injury.matchesLeft; const after = planAfter(before, p.injury.type); if (after >= before) return { ok: false, err: 'min_reached' };
  u.total += 2; u.cats.health = (u.cats.health || 0) + 2; IR.rescale(p, before, after, Date.now()); p.injury.matchesLeft = after; (p.injury as any)._planned = true; if (after <= 0) { markEarly(s, p, c); p.injury = null; } return { ok: true, before, after };
}
/** Erken dönen oyuncuya nüks riski işareti. */
export function markEarly(s: Save, p: Player, c: InjCase) { if (c.treated > 0 || c.left < c.normalLeft) (p as any)._early = { risk: Math.min(35, 5 + 5 * Math.max(1, c.treated)), type: c.type, matches: Math.max(1, Math.ceil(c.origin / 2)), season: s.season }; }
/** Maç sonrası: erken dönen ve oynayan oyuncu için deterministik (seed'li) nüks denemesi; risk, zorunlu minimum süreyi aşamaz (en çok orijinalin yarısı kadar maç). */
export function afterMatch(s: Save, playedIds: Set<string>, key: string): string[] {
  const out: string[] = [];
  for (const p of s.players) { const e = (p as any)._early; if (!e || !playedIds.has(p.id)) continue; delete (p as any)._early; let h = 2166136261; const k = `${key}:${p.id}`; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); } if (((h >>> 0) % 100) < e.risk && !p.injury) { p.injury = { type: e.type, matchesLeft: e.matches } as any; out.push(p.id); } }
  return out;
}
