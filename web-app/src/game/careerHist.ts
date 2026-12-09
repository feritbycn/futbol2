import * as S from '@fi/shared';
import type { Player } from '@fi/shared';
import type { Save } from './state';
import { MY_ID, clubDef } from './state';
import * as WM from './worldmkt';

/**
 * 51/64 Futbolcu kariyer geçmişi (oyuncu ID bazlı).
 * - Sezon × kulüp × organizasyon (lig / kupa türü) satırları gerçek maç sonuçlarından yazılır: maç, ilk 11, dakika, gol, asist, kart.
 * - Transfer geçmişi dünya pazarı kaydındandır (aynı ID ile kulüp, sezon, ücret). Başarılar arşivden türetilir. Sakatlık ve emeklilik ayrıca tutulur.
 * - Bu özellikten ÖNCEKİ istatistikler uydurulmaz: tek bir "önceki toplam" satırı olarak (sezon/kulüp/dakika bilinmiyor) taşınır.
 */
export type Comp = 'league' | S.CupKind;
export interface CRow { season: number | null; club: string | null; clubName: string | null; comp: Comp | 'prior'; apps: number; starts: number; minutes: number | null; goals: number; assists: number; yellow: number; red: number; ratingSum: number; cleanSheets: number }
export interface CInjury { season: number; round: number; type: string; matches: number }
export interface PCareer { v: 1; id: string; name: string; pos: string; portrait?: string; rows: CRow[]; injuries: CInjury[]; end?: { season: number; age: number; kind: 'retired' | 'expired' } }
export const RETIRE_AGE = 34;

const store = (s: Save): Record<string, PCareer> => { const a = s as any; return (a.pcareer ||= {}); };
const blank = (season: number | null, club: string | null, clubName: string | null, comp: CRow['comp']): CRow => ({ season, club, clubName, comp, apps: 0, starts: 0, minutes: comp === 'prior' ? null : 0, goals: 0, assists: 0, yellow: 0, red: 0, ratingSum: 0, cleanSheets: 0 });
/** Kayıt yoksa oluşturur; mevcut istatistik varsa "önceki toplam" olarak (bilinmeyen sezon/kulüp) taşır. Maç istatistiği EKLENMEDEN önce çağrılmalı. */
export function ensure(s: Save, p: Pick<Player, 'id' | 'name' | 'position' | 'stats'> & { portrait?: string }): PCareer {
  const st = store(s); let c = st[p.id]; if (c) { c.name = p.name; c.pos = p.position; if (p.portrait) c.portrait = p.portrait; return c; }
  c = st[p.id] = { v: 1, id: p.id, name: p.name, pos: p.position, portrait: p.portrait, rows: [], injuries: [] };
  if (p.stats && p.stats.apps > 0) { const r = blank(null, null, null, 'prior'); Object.assign(r, { apps: p.stats.apps, starts: p.stats.starts, goals: p.stats.goals, assists: p.stats.assists, yellow: p.stats.yellow, red: p.stats.red, ratingSum: p.stats.ratingSum, cleanSheets: p.stats.cleanSheets }); c.rows.push(r); }
  return c;
}
export const careerOf = (s: Save, id: string): PCareer | undefined => store(s)[id];
/** Gerçek maç sonucundan satır yazar (lig: 'league', kupa: kupa türü). */
export function recordMatch(s: Save, comp: Comp, p: Player, ps: { started: boolean; minutes: number; goals: number; assists: number; yellow: number; red: number; rating: number }, cleanSheet: boolean) {
  const c = ensure(s, p); delete c.end; const name = s.club.name; let r = c.rows.find((x) => x.season === s.season && x.club === MY_ID && x.comp === comp);
  if (!r) { r = blank(s.season, MY_ID, name, comp); c.rows.push(r); } r.clubName = name;
  r.apps++; if (ps.started) r.starts++; r.minutes = (r.minutes || 0) + Math.round(ps.minutes); r.goals += ps.goals; r.assists += ps.assists; r.yellow += ps.yellow; r.red += ps.red; r.ratingSum += ps.rating; if (cleanSheet) r.cleanSheets++;
}
export function recordInjury(s: Save, p: Player, type: string, matches: number) { const c = ensure(s, p); c.injuries.push({ season: s.season, round: s.round, type, matches }); if (c.injuries.length > 60) c.injuries.shift(); }
export function onLeave(s: Save, p: Player) { const c = ensure(s, p); if (!c.end) c.end = { season: s.season, age: p.age, kind: p.age >= RETIRE_AGE ? 'retired' : 'expired' }; }
/** Bir oyuncu kulübe geri dönerse bitiş kaydı kalkar (aynı kimlik). */
export function onReturn(s: Save, p: Player) { const c = careerOf(s, p.id); if (c) delete c.end; }

export interface Tot { apps: number; starts: number; minutes: number | null; goals: number; assists: number; yellow: number; red: number; cleanSheets: number; rating: number | null }
const sum = (rs: CRow[]): Tot => { const t: Tot = { apps: 0, starts: 0, minutes: 0, goals: 0, assists: 0, yellow: 0, red: 0, cleanSheets: 0, rating: null }; let rs2 = 0, ra = 0; for (const r of rs) { t.apps += r.apps; t.starts += r.starts; if (r.minutes == null) t.minutes = null; else if (t.minutes != null) t.minutes += r.minutes; t.goals += r.goals; t.assists += r.assists; t.yellow += r.yellow; t.red += r.red; t.cleanSheets += r.cleanSheets; rs2 += r.ratingSum; ra += r.apps; } t.rating = ra ? rs2 / ra : null; return t; };
export interface SeasonLine { season: number | null; club: string | null; clubName: string | null; league: Tot; cup: Tot; all: Tot }
/** Sezon × kulüp satırları (lig/kupa ayrı). "Önceki toplam" satırı sezonu bilinmeyen tek satırdır (season null). */
export function seasons(s: Save, id: string): SeasonLine[] {
  const c = careerOf(s, id); if (!c) return []; const keys = new Map<string, CRow[]>();
  for (const r of c.rows) { const k = `${r.season ?? 'x'}|${r.club ?? 'x'}`; (keys.get(k) || keys.set(k, []).get(k)!).push(r); }
  return [...keys.values()].map((rs) => ({ season: rs[0].season, club: rs[0].club, clubName: rs[0].clubName, league: sum(rs.filter((r) => r.comp === 'league')), cup: sum(rs.filter((r) => r.comp !== 'league' && r.comp !== 'prior')), all: sum(rs) })).sort((a, b) => (a.season ?? -1) - (b.season ?? -1));
}
export const totals = (s: Save, id: string) => { const c = careerOf(s, id); const rs = c?.rows || []; return { league: sum(rs.filter((r) => r.comp === 'league')), cup: sum(rs.filter((r) => r.comp !== 'league' && r.comp !== 'prior')), prior: sum(rs.filter((r) => r.comp === 'prior')), all: sum(rs) }; };
export interface TransferLine { season: number; round: number; from: string; to: string; fee: number; kind: WM.Hist['kind'] }
const nm = (s: Save, id: string | null) => (id == null ? '—' : clubDef(s, id)?.name ?? id);
/** Transfer geçmişi dünya pazarı kaydından (aynı oyuncu ID). Kayıt yoksa boş: "bilinmiyor" gösterilir, uydurulmaz. */
export function transfers(s: Save, id: string): TransferLine[] { return WM.historyOf(s, id).map((h) => ({ season: h.season, round: h.round, from: nm(s, h.from), to: nm(s, h.to), fee: h.fee, kind: h.kind })); }
export interface Honour { season: number; kind: string; cup: string }
/** Başarılar: kupa/lig arşivinden; oyuncu o sezon o organizasyonda oynadıysa veya şampiyon kadrosundaysa. */
export function honours(s: Save, id: string): Honour[] {
  const arch = ((s as any).cups?.archive || []) as { cup: string; season: number; place: string; squad?: { id: string }[] }[]; const c = careerOf(s, id); const out: Honour[] = [];
  for (const a of arch) { if (a.place !== 'champion') continue; const inSquad = !!a.squad?.some((x) => x.id === id); const played = !!c?.rows.some((r) => r.season === a.season && r.club === MY_ID && r.apps > 0 && (a.cup === 'league' ? r.comp === 'league' : r.comp === a.cup)); if (inSquad || played) out.push({ season: a.season, kind: a.cup === 'league' ? 'league' : 'cup', cup: a.cup }); }
  const aw = ((s as any).awards || {}) as Record<number, { season: number; awards: { id: string; winner: { id: string } | null }[] }>;
  for (const set of Object.values(aw)) for (const x of set.awards) if (x.id !== 'manager' && x.winner?.id === id) out.push({ season: set.season, kind: 'award', cup: x.id }); // 53/64 sezon ödülleri
  return out.sort((x, y) => x.season - y.season);
}
export interface Listed { id: string; name: string; pos: string; active: boolean; apps: number }
/** Takip edilen tüm oyuncular: mevcut kadro + ayrılanlar. */
export function roster(s: Save): Listed[] {
  const mine = new Set(s.players.map((p) => p.id)); const out: Listed[] = s.players.map((p) => ({ id: p.id, name: p.name, pos: p.position, active: true, apps: totals(s, p.id).all.apps || p.stats.apps }));
  for (const c of Object.values(store(s))) if (!mine.has(c.id)) out.push({ id: c.id, name: c.name, pos: c.pos, active: false, apps: sum(c.rows).apps });
  return out.sort((a, b) => Number(b.active) - Number(a.active) || b.apps - a.apps || a.name.localeCompare(b.name));
}
