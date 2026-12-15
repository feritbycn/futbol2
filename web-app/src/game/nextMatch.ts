// V4.0.9 Aşama 60: TEK ortak "sıradaki maç" servisi. Ana sayfa, üst bar, Maç Hazırlığı, Maçlar ekranı, widget ve geri sayım bildirimi
// aynı kaydı (fixtureHub.nextUserMatch: lig + ulusal/kıtasal/Avrupa/Şampiyonlar Arenası kupaları, eleme/grup; hazırlık maçı SAYILMAZ) ve aynı zaman kaynağını (MD.view) kullanır.
import type { Save } from './state';
import { MY_ID, clubDef } from './state';
import { nextUserMatch, kindName } from './fixtureHub';
import * as MD from './matchday';
import * as G from './state';
import * as Cal from './calendar';
export interface NextMatch { fixtureId: string; comp: 'league' | 'cup'; compName: string; stage: string; round: number; day: number; home: string; away: string; isHome: boolean; oppId: string; startAt: number | null; remainMs: number; ready: boolean; live: boolean }
export function nextMatchInfo(s: Save | null | undefined, now = Date.now()): NextMatch | null {
  if (!s || !(s as any).club) return null; const nu = nextUserMatch(s); if (!nu) return null; const v = MD.view(s, now); const e = G.nextMatchEta(s, now);
  const startAt = v.kickoffAt ?? (e && e.realMs > 0 ? now + Math.round(e.realMs) : null); const ready = v.status === 'READY_WAITING_USER' || v.ready || (!!e && e.realMs <= 0 && !v.kickoffAt);
  return { fixtureId: nu.fixtureId, comp: nu.comp, compName: nu.comp === 'league' ? (s.lang === 'en' ? 'League' : 'Lig') : kindName(nu.kind), stage: nu.stage, round: nu.round, day: nu.day, home: nu.home, away: nu.away, isHome: nu.isHome, oppId: nu.opp, startAt, remainMs: startAt ? Math.max(0, startAt - now) : 0, ready, live: v.status === 'IN_PROGRESS' };
}
export const nextMatchDate = (s: Save, m: NextMatch, lang: 'tr' | 'en') => Cal.dateStr(s, m.day, lang);
export { MY_ID, clubDef };
