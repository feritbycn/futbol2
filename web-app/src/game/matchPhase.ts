/** Maç yaşam döngüsü (tek tanım). Ana sayfa, üst bilgi ve geliştirici günlüğü AYNI durumu okur. */
import * as G from './state';
import * as MS from './matchservice';
import * as Cal from './calendar';
import * as S from '@fi/shared';
export type Phase = 'season_over' | 'waiting' | 'ready' | 'preparing' | 'first_half' | 'event_pause' | 'var' | 'halftime' | 'second_half' | 'extra_time' | 'penalty_shootout' | 'finalizing';
export interface PhaseInfo { phase: Phase; matchId?: string; minute?: number; auto?: boolean }
export function phaseOf(s: G.Save, now = Date.now()): PhaseInfo {
  const v = MS.get();
  if (v) {
    if (v.finished) return { phase: 'finalizing', matchId: v.id };
    const hk = MS.holdNow(now); const e: any = v.engine; const base = { matchId: v.id, minute: e.minute as number, auto: v.handedOff };
    if (hk === 'ht') return { phase: 'halftime', ...base };
    if (hk === 'var') return { phase: 'var', ...base };
    if (hk) return { phase: 'event_pause', ...base };
    if (e.half >= 3) return { phase: e.shootoutActive ? 'penalty_shootout' : 'extra_time', ...base };
    return { phase: e.half === 2 ? 'second_half' : 'first_half', ...base };
  }
  if (G.seasonOver(s)) return { phase: 'season_over' };
  const f = G.myFixture(s); if (!f) return { phase: 'waiting' };
  if ((s as any).liveReq === f.id) return { phase: 'preparing', matchId: f.id };
  return S.matchDay(f.round) <= Cal.calRead(s).day ? { phase: 'ready', matchId: f.id } : { phase: 'waiting', matchId: f.id };
}
/** Geliştirici durum özeti (günlük/ayar ekranı). */
export function devSnapshot(s: G.Save, now = Date.now()) { const p = phaseOf(s, now); return { ...p, activeTimers: 'n/a', lastSeen: (s as any).calTick?.seen, ops: Object.keys((s as any).ops || {}).length }; }
