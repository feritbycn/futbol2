// V3.1/8-9: ana sayfa maç kartı verisi — tek kaynak ortak fikstür (fixtureHub.nextUserMatch). Lig haftası kupa maçına yazılmaz.
import type { Save } from './state';
import { MY_ID, clubDef } from './state';
import { nextUserMatch, kindName, isDue, type UMatch, type MatchKind } from './fixtureHub';
import * as Cal from './calendar';
import { activeOf, disc } from './discipline';
export interface NextCardVM { m: UMatch; org: string; kind: MatchKind; sub: string; dateText: string; homeId: string; awayId: string; due: boolean; trophy?: string; theme: string }
const THEME: Record<MatchKind, string> = { league: 'league', champions: 'champions', europe: 'europe', national: 'national', continents: 'continents', world: 'world' };
export function nextCardVM(s: Save, tr = true): NextCardVM | undefined {
  const m = nextUserMatch(s); if (!m) return undefined; const lg = tr ? 'tr' : 'en';
  const sub = m.comp === 'league' ? (tr ? `Sezon ${m.season} · Hafta ${m.round}` : `Season ${m.season} · Week ${m.round}`) : `${tr ? 'Sezon' : 'Season'} ${m.season} · ${m.stage}`;
  return { m, org: m.comp === 'league' ? (tr ? 'Lig' : 'League') : kindName(m.kind), kind: m.kind, sub, dateText: Cal.dateShort(s, m.day, lg as any), homeId: m.isHome ? MY_ID : m.opp, awayId: m.isHome ? m.opp : MY_ID, due: isDue(s, m), trophy: m.comp === 'cup' ? m.kind : undefined, theme: THEME[m.kind] || 'league' };
}
export interface PenalizedRow { id: string; name: string; pos: string; reason: string; left: number; org: 'league' | 'cup' | 'clan' | 'all'; total: number }
/** Sıradaki maçta gerçekten forma giyemeyecek (suspension>0) oyuncular. Ceza sayacı tüm resmi maçlarda (lig+kupa) düşer; kayıt kaynağı orgda gösterilir. Kiralık verilenler hariç. */
export function penalizedForNext(s: Save): PenalizedRow[] {
  return s.players.filter((p) => (p as any).suspension > 0 && !(p as any)._loanedOut).map((p: any) => { const a: any = activeOf(s, p.id); return { id: p.id, name: p.name, pos: p.position || p.pos || '', reason: a?.kind || 'redNormal', left: p.suspension, org: (a?.comp as any) || 'all', total: a?.total || p.suspension }; });
}
export const penKindTr: Record<string, string> = { yellowAcc: 'Sarı kart birikimi', secondYellow: 'İkinci sarıdan kırmızı', redNormal: 'Doğrudan kırmızı', redSevere: 'Ağır kırmızı' };
void disc;
