// 61/64 Taraftar dernekleri ve etkinlikler: buluşma, koreografi, hazırlık kampı, geri bildirim.
// Kurallar: her etkinliğin maliyeti, süresi, bekleme süresi (cooldown) ve sınırlı etkisi vardır. Sezon başına toplam memnuniyet kazancı üst sınırlıdır (sonsuz prestij döngüsü yok).
// Resmi maç avantajı kuralları korunur: etkinlikler maç gücünü/simülasyonu doğrudan değiştirmez; yalnız memnuniyet/sadakat (ve kampta kondisyon/kimya, sınırlı) etkilenir.
// Gider maç gününde değil etkinlik günü deftere (anahtarlı, tek sefer) yazılır; sonuç raporu kalıcıdır.
import * as S from '@fi/shared';
import type { Save } from './state';
import { MY_ID, leagueOf } from './state';
import * as C from './club';
import { calRead } from './calendar';

export type EvKindF = 'meetup' | 'choreo' | 'camp';
export interface Def { kind: EvKindF; cost: number; days: number; cooldown: number; sat: number; loyalty: number; fitness?: number; chem?: number }
export const SEASON_DAYS = 400; export const SAT_CAP = 10; export const MAX_PLANNED = 2;
export const DEFS: Record<EvKindF, Omit<Def, 'cost'> & { mult: number }> = {
  meetup: { kind: 'meetup', mult: 1, days: 1, cooldown: 28, sat: 3, loyalty: 2 },
  choreo: { kind: 'choreo', mult: 2, days: 1, cooldown: 42, sat: 2, loyalty: 1 },
  camp: { kind: 'camp', mult: 6, days: 2, cooldown: SEASON_DAYS, sat: 0, loyalty: 0, fitness: 8, chem: 3 },
};
export interface Planned { id: string; kind: EvKindF; season: number; day: number; cost: number; state: 'planned' | 'done' | 'cancelled' | 'failed'; result?: { sat: number; loyalty: number; fitness: number; chem: number; paid: number; why?: string } }
export interface FRec { season: number; list: Planned[]; seq: number; satGain: number; heard: Record<string, 1>; reps: { id: string; key: string; season: number; sat: number }[] }
export const fOf = (s: Save): FRec => { const a = s as any; if (!a.fanClub || a.fanClub.season !== s.season) { const old = a.fanClub as FRec | undefined; a.fanClub = { season: s.season, list: old ? old.list.filter((x) => x.state === 'done').map((x) => x) : [], seq: old?.seq ?? 0, satGain: 0, heard: {}, reps: old?.reps ?? [] } as FRec; } return a.fanClub as FRec; };
const unit = (s: Save) => Math.max(1000, Math.round(leagueOf(s.leagueId).prizeFirst * 0.003 / 100) * 100);
export const costOf = (s: Save, k: EvKindF) => unit(s) * DEFS[k].mult;
const abs = (season: number, day: number) => (season - 1) * SEASON_DAYS + day;
const matchDays = (s: Save) => s.fixtures.filter((f) => !f.played && (f.home === MY_ID || f.away === MY_ID)).map((f) => S.matchDay(f.round));
const homeDays = (s: Save) => s.fixtures.filter((f) => !f.played && f.home === MY_ID).map((f) => S.matchDay(f.round));
/** En son yapılan/planlanan aynı tür etkinliğin bitiş gününe göre bekleme süresi kalan gün (0 = hazır). */
export function cooldownLeft(s: Save, k: EvKindF, day = calRead(s).day): number {
  const f = fOf(s); const last = f.list.filter((x) => x.kind === k && (x.state === 'done' || x.state === 'planned')).map((x) => abs(x.season, x.day)).sort((a, b) => b - a)[0]; if (last == null) return 0;
  return Math.max(0, last + DEFS[k].cooldown - abs(s.season, day));
}
export function plan(s: Save, kind: EvKindF, day: number): { ok: boolean; err?: string; ev?: Planned } {
  const d = DEFS[kind]; const now = calRead(s).day; const f = fOf(s); const cost = costOf(s, kind); if (!d) return { ok: false, err: 'unknown' };
  if (!Number.isInteger(day) || day < now) return { ok: false, err: 'past' };
  const open = f.list.filter((x) => x.state === 'planned'); if (open.length >= MAX_PLANNED) return { ok: false, err: 'max_planned' };
  if (cooldownLeft(s, kind, day) > 0 || open.some((x) => x.kind === kind)) return { ok: false, err: 'cooldown' };
  const span = Array.from({ length: d.days }, (_, i) => day + i); const mine = f.list.filter((x) => x.state === 'planned' || x.state === 'done').filter((x) => x.season === s.season);
  if (span.some((x) => mine.some((o) => { const dd = DEFS[o.kind].days; return x >= o.day && x < o.day + dd; }))) return { ok: false, err: 'busy' };
  const md = matchDays(s); const cup = md.map((x) => x + 3);
  if (kind === 'choreo') { if (!homeDays(s).includes(day)) return { ok: false, err: 'need_home_match' }; }
  else if (span.some((x) => md.includes(x) || cup.includes(x))) return { ok: false, err: 'match_day' };
  if (kind === 'camp' && (day + d.days > S.matchDay(1) || s.fixtures.some((x) => x.played && (x.home === MY_ID || x.away === MY_ID)))) return { ok: false, err: 'preseason_only' };
  if (s.money < cost) return { ok: false, err: 'no_money' };
  const ev: Planned = { id: `FE${s.season}-${++f.seq}`, kind, season: s.season, day, cost, state: 'planned' }; f.list.push(ev); return { ok: true, ev };
}
export function cancel(s: Save, id: string): boolean { const ev = fOf(s).list.find((x) => x.id === id && x.state === 'planned'); if (!ev) return false; ev.state = 'cancelled'; return true; }
function run(s: Save, ev: Planned) {
  const e = C.ensureEco(s); const d = DEFS[ev.kind]; const f = fOf(s);
  if (s.money < ev.cost) { ev.state = 'failed'; ev.result = { sat: 0, loyalty: 0, fitness: 0, chem: 0, paid: 0, why: 'no_money' }; return; }
  C.book(s, { cat: 'other', amt: -ev.cost, key: `fanev:${ev.id}`, note: 'fanclub' });
  const room = Math.max(0, SAT_CAP - f.satGain); const sat = Math.min(d.sat, room, 100 - e.sat); e.sat = Math.min(100, e.sat + sat); f.satGain += sat; const lo = Math.min(d.loyalty, 100 - e.trust.loyalty); e.trust.loyalty += lo;
  let fit = 0, ch = 0; if (d.fitness) for (const p of s.players) { const b = p.fitness; p.fitness = Math.min(100, p.fitness + d.fitness); fit += p.fitness - b; } if (d.chem) { const b = s.chemistry; s.chemistry = Math.min(100, s.chemistry + d.chem); ch = s.chemistry - b; }
  ev.state = 'done'; ev.result = { sat, loyalty: lo, fitness: s.players.length ? Math.round(fit / s.players.length * 10) / 10 : 0, chem: ch, paid: ev.cost };
}
/** Takvim ilerledikçe çağrılır: günü gelen planlı etkinlikler sırayla, bir kez işlenir (anahtarlı gider). Dönen: işlenen sayısı. */
export function settleDue(s: Save): number { const now = calRead(s).day; let n = 0; for (const ev of fOf(s).list.filter((x) => x.state === 'planned' && x.season === s.season && x.day <= now).sort((a, b) => a.day - b.day)) { run(s, ev); n++; } return n; }
export const reports = (s: Save) => fOf(s).list.filter((x) => x.state === 'done' || x.state === 'failed').sort((a, b) => b.season - a.season || b.day - a.day);

// ---- geri bildirim: gerçek durumdan türetilen taraftar talepleri ----
export interface Req { key: string; go: string; tone: 'neg' | 'neu' | 'pos'; heard: boolean }
export function requests(s: Save): Req[] {
  const e = C.ensureEco(s); const out: Req[] = []; const f = fOf(s); const cap = S.stadiumCapacity(s.stadiumStage); const add = (key: string, go: string, tone: Req['tone']) => out.push({ key, go, tone, heard: !!f.heard[key] });
  if (s.stats.played >= 2 && s.lastAttendance > 0 && s.lastAttendance / cap < 0.6) add('price', 'tickets', 'neg');
  if (s.lastAttendance > 0 && s.lastAttendance / cap >= 0.97) add('stadium', 'stadiumCatalog', 'neu');
  if (s.stats.played >= 3 && s.players.filter((p) => s.lineupIds.includes(p.id) && p.age <= 21).length < 1) add('youth', 'academy', 'neu');
  if (s.history.length >= 3 && s.history.slice(0, 3).every((h) => h.gf < h.ga)) add('results', 'tactics', 'neg');
  if (e.sat < 40) add('sat', 'fanClub', 'neg'); if (e.sat >= 80) add('thanks', 'fanClub', 'pos');
  return out;
}
/** Talebi dinle: sezon başına her anahtar için bir kez, küçük (+1) ve toplam üst sınıra bağlı kazanç. */
export function listen(s: Save, key: string): { ok: boolean; err?: string; sat?: number } {
  const f = fOf(s); if (!requests(s).some((r) => r.key === key)) return { ok: false, err: 'unknown' }; if (f.heard[key]) return { ok: false, err: 'heard' };
  const e = C.ensureEco(s); const sat = Math.min(1, Math.max(0, SAT_CAP - f.satGain), 100 - e.sat); e.sat += sat; f.satGain += sat; f.heard[key] = 1; f.reps.unshift({ id: `FB${s.season}-${key}`, key, season: s.season, sat }); if (f.reps.length > 30) f.reps.length = 30; return { ok: true, sat };
}
