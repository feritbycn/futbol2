// 63/64 Kişisel XP hedefleri: günlük / haftalık / sezon; transfer, antrenman, stat, akademi, sponsor, maç. İlerleme GERÇEK işlem sayaçlarından (period başlangıcına göre fark),
// ödül dönem başına bir kez (anahtarlı). XP hızı kasıtlı olarak düşüktür ve sunucunun günlük XP kabul sınırının (levelSyncDaily) çok altındadır; sunucu yine de her günlük artışı kendi sınırıyla doğrular.
import type { Save } from './state';
import { addXp } from './state';
import { calRead } from './calendar';
import * as Packs from './packs';

export type Metric = 'played' | 'won' | 'bought' | 'trained' | 'stat' | 'academy' | 'sponsor';
export type Period = 'daily' | 'weekly' | 'season';
export interface GoalDef { id: string; period: Period; metric: Metric; target: number; xp: number }
export const GOALS: GoalDef[] = [
  { id: 'd_train', period: 'daily', metric: 'trained', target: 2, xp: 4 }, { id: 'd_stat', period: 'daily', metric: 'stat', target: 1, xp: 4 },
  { id: 'w_play', period: 'weekly', metric: 'played', target: 1, xp: 8 }, { id: 'w_buy', period: 'weekly', metric: 'bought', target: 1, xp: 10 }, { id: 'w_academy', period: 'weekly', metric: 'academy', target: 1, xp: 10 }, { id: 'w_sponsor', period: 'weekly', metric: 'sponsor', target: 1, xp: 10 },
  { id: 's_win', period: 'season', metric: 'won', target: 8, xp: 40 }, { id: 's_train', period: 'season', metric: 'trained', target: 30, xp: 25 }, { id: 's_stat', period: 'season', metric: 'stat', target: 5, xp: 30 },
  { id: 's_buy', period: 'season', metric: 'bought', target: 3, xp: 20 }, { id: 's_academy', period: 'season', metric: 'academy', target: 2, xp: 20 }, { id: 's_sponsor', period: 'season', metric: 'sponsor', target: 2, xp: 20 },
];
export interface GRec { cnt: Partial<Record<Metric, number>>; keys: Record<Period, string>; base: Record<Period, Partial<Record<Metric, number>>>; claimed: Record<string, string> }
export const gOf = (s: Save): GRec => { const a = s as any; return (a.goalsRec ||= { cnt: {}, keys: { daily: '', weekly: '', season: '' }, base: { daily: {}, weekly: {}, season: {} }, claimed: {} } as GRec); };
/** Sayaç artır (stat/akademi/sponsor gibi yalnız bu modülün saydığı gerçek işlemler). */
export function bump(s: Save, m: Metric, n = 1) { const g = gOf(s); g.cnt[m] = (g.cnt[m] ?? 0) + n; }
export function total(s: Save, m: Metric): number { const g = gOf(s); switch (m) { case 'played': return s.stats.played; case 'won': return s.stats.won; case 'bought': return s.stats.bought; case 'trained': return s.stats.trained; default: return g.cnt[m] ?? 0; } }
const keyOf = (s: Save, p: Period) => { const d = calRead(s).day; return p === 'daily' ? `${s.season}:${d}` : p === 'weekly' ? `${s.season}:${Math.floor(d / 7)}` : String(s.season); };
const METRICS: Metric[] = ['played', 'won', 'bought', 'trained', 'stat', 'academy', 'sponsor'];
/** Dönem değiştiyse başlangıç değerlerini yeniden alır (ilerleme sıfırlanır). Her okuma/ödülden önce çağrılır. */
export function roll(s: Save) {
  const g = gOf(s); for (const p of ['daily', 'weekly', 'season'] as Period[]) { const k = keyOf(s, p); if (g.keys[p] !== k) {
    /* V3.4 politika: dönem biterken alınmamış ama tamamlanmış görev XP'si sessizce kaybolmaz → otomatik tahsil (tek sefer, kayıtlı) */
    if (g.keys[p]) for (const d of GOALS.filter((x) => x.period === p)) { const prog = total(s, d.metric) - ((g.base[p][d.metric] as number) ?? 0); if (prog >= d.target && g.claimed[d.id] !== g.keys[p]) { g.claimed[d.id] = g.keys[p]; addXp(s, d.xp); const a = s as any; (a.goalsAuto ||= []).unshift({ id: d.id, period: p, key: g.keys[p], xp: d.xp }); a.goalsAuto = a.goalsAuto.slice(0, 20); } }
    g.keys[p] = k; g.base[p] = Object.fromEntries(METRICS.map((m) => [m, total(s, m)])) as any; } }
}
export interface GoalView extends GoalDef { progress: number; done: boolean; claimed: boolean }
export function view(s: Save): GoalView[] { roll(s); const g = gOf(s); return GOALS.map((d) => { const progress = Math.max(0, total(s, d.metric) - ((g.base[d.period][d.metric] as number) ?? 0)); return { ...d, progress: Math.min(progress, d.target), done: progress >= d.target, claimed: g.claimed[d.id] === g.keys[d.period] }; }); }
export function claim(s: Save, id: string): { ok: boolean; err?: string; xp?: number } {
  const v = view(s).find((x) => x.id === id); if (!v) return { ok: false, err: 'unknown' }; if (!v.done) return { ok: false, err: 'not_done' }; const g = gOf(s); if (v.claimed) return { ok: false, err: 'claimed' };
  g.claimed[id] = g.keys[v.period]; addXp(s, v.xp); if (v.period === 'weekly') Packs.grantPack(s, 'bronze', `goal:${id}`); else if (v.period === 'season') Packs.grantPack(s, 'silver', `goal:${id}`); return { ok: true, xp: v.xp };
}
/** Bir dönemde kazanılabilecek en çok XP (denge doğrulaması). */
export const maxXp = (p: Period) => GOALS.filter((x) => x.period === p).reduce((a, x) => a + x.xp, 0);
