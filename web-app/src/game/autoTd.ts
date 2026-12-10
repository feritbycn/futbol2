import type { Save } from './state';
import { CT } from './careerTime';

/** 03/04/06: Otomatik teknik ekip. Üç kapsam: yalnız bu maç / kontrolü geri alana kadar / sezon sonuna kadar.
 *  Yetkiler ayrı ayrı; harcama/satın alma/altın/kredi/paket/klan kasası ASLA yetki listesinde yoktur (guard() hepsini reddeder). */
export type TdMode = 'off' | 'match' | 'until_back' | 'season';
export const PERM_KEYS = ['lineup', 'tactics', 'subs', 'fitness', 'rotation', 'training', 'captain', 'penalty', 'youth', 'cupRotation', 'opponent'] as const;
export type PermKey = (typeof PERM_KEYS)[number];
/** Varsayılan: sportif yetkiler açık; bütün harcama yetkileri kapalı ve değiştirilemez. */
export const DEFAULT_PERMS: Record<PermKey, boolean> = { lineup: true, tactics: true, subs: true, fitness: true, rotation: true, training: true, captain: true, penalty: true, youth: false, cupRotation: true, opponent: true };
export interface TdLog { at: number; day: number; round: number; kind: string; text: string; critical?: boolean }
export interface TdState { mode: TdMode; season: number; since: number; fixtureId?: string; perms: Record<PermKey, boolean>; played: number; w: number; d: number; l: number; last?: { hg: number; ag: number; opp: string; home: boolean }; primeCap?: number; openMin?: 5 | 10; log: TdLog[]; awaitingNewSeason?: boolean; ended?: string; applied: string[] }
export const FORBIDDEN = ['buy', 'sell', 'loan', 'pack', 'gold', 'diamond', 'realMoney', 'bigInvestment', 'clanTreasury', 'ad', 'bonus', 'wageAccept', 'contractAccept'] as const;
export const hooks: { autoPick: (s: Save) => void; repair: (s: Save) => void; rank: (s: Save) => number; opp: (s: Save, id: string) => string; coach: (s: Save) => void; prime: (s: Save, cap: number) => void } = { autoPick: () => {}, repair: () => {}, rank: () => 0, opp: (_s, id) => id, coach: () => {}, prime: () => {} };
export const tdOf = (s: Save): TdState => { const a = s as any; if (!a.autoTd) a.autoTd = { mode: 'off', season: s.season, since: 0, perms: { ...DEFAULT_PERMS }, played: 0, w: 0, d: 0, l: 0, log: [], applied: [] } as TdState; return a.autoTd as TdState; };
export const tdRead = (s: Save): TdState => (s as any).autoTd || { mode: 'off', season: s.season, since: 0, perms: { ...DEFAULT_PERMS }, played: 0, w: 0, d: 0, l: 0, log: [], applied: [] };
export const isActive = (s: Save) => tdRead(s).mode !== 'off';
/** Teknik ekip bu eylemi yapabilir mi? Harcama türleri her zaman hayır. */
export function guard(s: Save, action: string): { ok: boolean; err?: 'forbidden' | 'no_permission' | 'inactive' } {
  if ((FORBIDDEN as readonly string[]).includes(action)) return { ok: false, err: 'forbidden' };
  const t = tdRead(s); if (t.mode === 'off') return { ok: false, err: 'inactive' };
  if (!(PERM_KEYS as readonly string[]).includes(action)) return { ok: false, err: 'forbidden' };
  return t.perms[action as PermKey] ? { ok: true } : { ok: false, err: 'no_permission' };
}
export function log(s: Save, kind: string, text: string, critical = false, now = Date.now()) { const t = tdOf(s); t.log.unshift({ at: now, day: (s as any).cal?.day ?? 0, round: s.round, kind, text, critical }); if (t.log.length > 120) t.log.length = 120; }
export function setPrimeCap(s: Save, cap: number) { tdOf(s).primeCap = Math.max(0, Math.min(25000, Math.round(cap) || 0)); }
export function setPerm(s: Save, k: PermKey, v: boolean) { if (!(PERM_KEYS as readonly string[]).includes(k)) return false; tdOf(s).perms[k] = !!v; return true; }
export function start(s: Save, mode: Exclude<TdMode, 'off'>, fixtureId?: string, now = Date.now()): { ok: boolean; err?: 'season_over' | 'live' | 'already' } {
  const t = tdOf(s); if (s.round > (s as any).fixtures.filter((f: any) => f.home === 'ME' || f.away === 'ME').length) return { ok: false, err: 'season_over' };
  if (t.mode === mode && t.season === s.season) return { ok: false, err: 'already' };
  t.mode = mode; t.season = s.season; t.since = now; t.fixtureId = mode === 'match' ? fixtureId : undefined; t.awaitingNewSeason = false; t.ended = undefined;
  t.played = 0; t.w = 0; t.d = 0; t.l = 0; t.applied = []; if (mode === 'until_back' || mode === 'season') (s as any).calTick = { at: now };
  log(s, 'start', mode, false, now); return { ok: true };
}
export function stop(s: Save, why = 'user', now = Date.now()) { const t = tdOf(s); if (t.mode === 'off') return false; t.ended = why; log(s, 'stop', why, false, now); t.mode = 'off'; t.fixtureId = undefined; return true; }
/** Maçtan önce: yetkili olunan işler (bir kez; rotasyon/diziliş/kaptan/penaltıcı). Harcama içermez. */
export function prepare(s: Save, f: { id: string; round: number; home: string; away: string }, cup = false) {
  const t = tdRead(s); if (t.mode === 'off') return; if (t.mode === 'match' && t.fixtureId && t.fixtureId !== f.id) return; const T = tdOf(s);
  if (T.applied.includes(f.id)) return; T.applied.push(f.id); if (T.applied.length > 60) T.applied.shift();
  if (T.perms.lineup || T.perms.rotation || (cup && T.perms.cupRotation)) {
    hooks.repair(s); const before = s.lineupIds.join(); hooks.autoPick(s);
    if (T.perms.rotation) { // yorgun ilk 11 oyuncusunu aynı mevkideki dinç yedekle değiştir
      const byId = new Map(s.players.map((p) => [p.id, p])); const xi = s.lineupIds.slice(); const bench = s.benchIds.slice();
      for (let i = 0; i < xi.length; i++) { const p = byId.get(xi[i]); if (!p || p.fitness >= 62) continue; const j = bench.findIndex((b) => { const q = byId.get(b); return !!q && q.position === p.position && !q.injury && q.suspension <= 0 && q.fitness >= p.fitness + 15; }); if (j >= 0) { const q = byId.get(bench[j])!; xi[i] = q.id; bench[j] = p.id; log(s, 'rotation', `${p.name} → ${q.name}`); } }
      s.lineupIds = xi; s.benchIds = bench;
    }
    if (s.lineupIds.join() !== before) log(s, 'lineup', 'XI');
  }
  if (T.perms.tactics) hooks.coach(s); if ((T.primeCap || 0) > 0) hooks.prime(s, T.primeCap!); // prim: yalnız kullanıcının önceden verdiği tavan, varsayılan kapalı
  const avail = s.players.filter((p) => !p.injury && p.suspension <= 0).length;
  if (avail < 11) log(s, 'critical', `avail:${avail}`, true);
}
/** Maç bitince (elle de, otomatik de): sayaç + kapsam sonu. Sezon bitince otomatik mod kapanır, yeni sezon onay bekler. */
export function after(s: Save, f: { id: string; home: string; away: string; hg?: number; ag?: number }, seasonOver: boolean) {
  const t = tdRead(s); if (t.mode === 'off') return; if (t.mode === 'match' && t.fixtureId && t.fixtureId !== f.id) return; const T = tdOf(s); const home = f.home === 'ME'; const gf = (home ? f.hg : f.ag) ?? 0, ga = (home ? f.ag : f.hg) ?? 0;
  T.played++; if (gf > ga) T.w++; else if (gf === ga) T.d++; else T.l++; T.last = { hg: f.hg ?? 0, ag: f.ag ?? 0, opp: hooks.opp(s, home ? f.away : f.home), home };
  log(s, 'result', `${f.hg}-${f.ag}`);
  if (T.mode === 'match') { T.mode = 'off'; T.ended = 'match_done'; T.fixtureId = undefined; }
  else if (seasonOver) { T.mode = 'off'; T.ended = 'season_end'; T.awaitingNewSeason = true; log(s, 'season_end', 'awaiting_new_season', true); }
}
/** Aktif ve süreli (maç başına bekleme istemeyen) mod: kontrolü geri alana / sezon sonuna kadar. */
/** Uygulama açıkken maç aralığı (5 ya da 10 dk, kullanıcı seçer); kapalı/arka planda 3 saat. Arka planda hızlandırma yok. */
export const isVisible = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';
export const TEST_DAY_MS = 1000; // TEST MODU: oyun günü 1 gerçek sn → maçlar arası dakika beklemesi yok
export const intervalMs = (s: Save) => (s.settings as any)?.testMode ? 7 * TEST_DAY_MS : 7 * (isVisible() ? CT.dayOpenMin : CT.dayClosedMin) * 60_000; // bir maç haftası = 7 oyun günü; gün süresi yönetim panelinden
/** Ön plandaki bir oyun günü (ms) = ön-plan-eşdeğeri birim. */
export const fgDayMs = (s: Save) => (s.settings as any)?.testMode ? TEST_DAY_MS : CT.dayOpenMin * 60_000;
export function setOpenMin(s: Save, m: 5 | 10) { tdOf(s).openMin = m === 10 ? 10 : 5; }
/** Uygulama tekrar görünür olunca bekleme 5/10 dk'ya indirilir (3 saatlik bekleme açık uygulamada sürmez). */
export function clampVisible(_s: Save, _now = Date.now()) { return false; } // tarih tabanlı çalışma: bekleme hesabı autoCalendarTick içinde
export const fastMode = (s: Save) => { const m = tdRead(s).mode; return m === 'until_back' || m === 'season'; };
export const rankOf = (s: Save) => hooks.rank(s);
