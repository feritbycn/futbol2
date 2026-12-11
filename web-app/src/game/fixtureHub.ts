// V3/11: lig + kupa tek maç kayıt/adaptör katmanı. Kullanıcının tüm maçları tek tarih sıralı kuyrukta.
// Bilinmeyen rakip (kura/sonraki tur belli değil) hiç eklenmez: kupa fikstürü yalnız ed.fixtures'ta kesinleşmişse görünür.
import type { Save } from './state';
import { MY_ID, clubDef } from './state';
import * as S from '@fi/shared';
import { calRead } from './calendar';
import { cupsOf, CUP_NAME_TR } from './cups';

export type MatchKind = 'league' | 'national' | 'champions' | 'continents' | 'europe' | 'world';
export interface UMatch {
  key: string; kind: MatchKind; comp: 'league' | 'cup'; season: number; editionId?: string; fixtureId: string;
  day: number; round: number; stage: string; home: string; away: string; played: boolean; hg?: number; ag?: number; pens?: [number, number]; opp: string; isHome: boolean;
}
const dayOfRound = (r: number) => 6 + (r - 1) * 7;
/** Kullanıcının tüm lig + kupa maçları (oynanmış/oynanmamış), gün sırasıyla; aynı günde lig önce. */
export function userMatches(s: Save): UMatch[] {
  const out: UMatch[] = [];
  for (const f of s.fixtures) if (f.home === MY_ID || f.away === MY_ID) out.push({ key: `L:${f.id ?? f.round}`, kind: 'league', comp: 'league', season: s.season, fixtureId: String((f as any).id ?? `r${f.round}`), day: dayOfRound(f.round), round: f.round, stage: `R${f.round}`, home: f.home, away: f.away, played: !!f.played, hg: (f as any).hg, ag: (f as any).ag, opp: f.home === MY_ID ? f.away : f.home, isHome: f.home === MY_ID });
  for (const ed of cupsOf(s).eds) for (const f of ed.fixtures) if (f.home === MY_ID || f.away === MY_ID) out.push({ key: `C:${f.id}`, kind: ed.cup as MatchKind, comp: 'cup', season: ed.season, editionId: ed.id, fixtureId: f.id, day: f.day, round: f.round, stage: f.stage, home: f.home, away: f.away, played: f.played, hg: f.hg, ag: f.ag, pens: f.pens, opp: f.home === MY_ID ? f.away : f.home, isHome: f.home === MY_ID });
  return out.sort((a, b) => a.day - b.day || (a.comp === b.comp ? 0 : a.comp === 'league' ? -1 : 1) || a.fixtureId.localeCompare(b.fixtureId));
}
/** En yakın oynanmamış kullanıcı maçı. Tarih sıralı: 12 lig, 15 Şampiyonlar, 19 lig, 22 ulusal → 15. */
export const nextUserMatch = (s: Save): UMatch | undefined => userMatches(s).find((m) => !m.played);
export const isDue = (s: Save, m: UMatch | undefined) => !!m && m.day <= calRead(s).day;
export type FixFilter = 'all' | 'league' | 'cups' | 'played';
export const filterMatches = (list: UMatch[], f: FixFilter) => list.filter((m) => f === 'all' || (f === 'played' ? m.played : f === 'league' ? m.comp === 'league' : m.comp === 'cup'));
export const kindName = (k: MatchKind) => (k === 'league' ? 'Lig' : CUP_NAME_TR[k]);
export const oppName = (s: Save, m: UMatch) => clubDef(s, m.opp).name;
