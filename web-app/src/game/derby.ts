import type { Save } from './state';
import * as C from './club';
import { MY_ID, standings } from './state';

/** 28: Derbi gerilimi, taraftar tepkisi, geçmiş. Hakem eğilimi nötr: para/reklam/kulüp ayarı bu hesaba GİRMEZ. Şahsi takım ≠ klan. */
export interface DerbyInfo { oppId: string; derby: boolean; tension: number; level: 'low' | 'mid' | 'high'; h2h: { w: number; d: number; l: number; gf: number; ga: number }; headline: string; fans: 'support' | 'protest' | 'calm'; tifo: boolean }
export function h2h(s: Save, oppId: string) {
  const r = { w: 0, d: 0, l: 0, gf: 0, ga: 0 }; for (const h of s.history) if (h.opp === oppId) { r.gf += h.gf; r.ga += h.ga; if (h.gf > h.ga) r.w++; else if (h.gf === h.ga) r.d++; else r.l++; } return r;
}
export function info(s: Save, oppId: string): DerbyInfo {
  const derby = C.isDerby(s, oppId), x = h2h(s, oppId), n = x.w + x.d + x.l, tab = standings(s);
  const gap = Math.abs(tab.findIndex((r) => r.id === MY_ID) - tab.findIndex((r) => r.id === oppId));
  const sat = C.ecoOf(s).sat;
  let tension = (derby ? 45 : 8) + Math.min(25, n * 4) + Math.max(0, 20 - gap * 4) + (x.l > x.w ? 5 : 0); tension = Math.max(0, Math.min(100, Math.round(tension)));
  const level = tension >= 65 ? 'high' : tension >= 35 ? 'mid' : 'low';
  const fans = sat < 35 ? 'protest' : sat >= 60 ? 'support' : 'calm';
  const headline = derby ? (x.l > x.w ? 'derby.revenge' : x.w > x.l ? 'derby.favorite' : 'derby.even') : level === 'high' ? 'derby.heated' : 'derby.normal';
  return { oppId, derby, tension, level, h2h: x, headline, fans, tifo: derby && sat >= 45 };
}
/** Maç sonrası tepki: derbi sonucu kayıt altına alınır; memnuniyet etkisi club.ts'deki derbyWin/derbyLoss ile zaten uygulanır (çift uygulanmaz). */
export function history(s: Save, oppId: string) { return s.history.filter((h) => h.opp === oppId).map((h) => ({ season: h.season, round: h.round, gf: h.gf, ga: h.ga, home: h.home })); }
