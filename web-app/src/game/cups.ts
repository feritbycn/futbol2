// 28/64 takım kupaları: kariyere bağlı gerçek kupa sezonu. Katılım hakkı lig sonu sırasından; fikstür lig günleriyle çakışmaz (kupa günü = lig günü + 3);
// maçlar GERÇEK maç motoruyla oynanır; manuel kariyer korunur (oynanmayan kupa maçı bir sonraki lig maçına kadar otomatik oynanır, 'auto' işaretli).
import * as S from '@fi/shared';
import { simulateMatch, summarize } from '@fi/match-engine';
import type { MatchResult } from '@fi/match-engine';
import type { Save } from './state';
import { MY_ID, once, world, leagueOf, matchConfig, botSetup, clubDef, standings, YELLOW_LIMIT } from './state';
import { recordPenalty, onSuspensionsTick } from './discipline';
import * as C from './club';
import * as Prz from './prizes';
import * as Career from './careerHist';
import { calRead } from './calendar';
import * as IR from './injuryRt';
import * as Rp from './replay';
import * as TRJ from './train';

export interface CupRecord { id: string; cup: S.CupKind | 'league'; season: number; place: 'champion' | 'final' | 'semi' | 'quarter' | 'knockout' | 'group'; opp?: string; score?: string; day: number; rank?: number; squad?: { id: string; name: string; pos: string }[]; scorers?: { name: string; goals: number; assists: number }[]; league?: { rank: number; pts: number }; tier?: number; leagueId?: string; td?: string }
export interface CupsState { statBase?: Record<string, [number, number]>; rights: { cup: S.CupKind; season: number }[]; eds: S.CupEdition[]; archive: CupRecord[] }
export const cupsOf = (s: Save): CupsState => { const a = s as any; return (a.cups ||= { rights: [], eds: [], archive: [] } as CupsState); };
export const CUP_NAME_TR: Record<S.CupKind | 'league', string> = { league: 'Lig şampiyonluğu', national: 'Ulusal Kupa', champions: 'Şampiyonlar Arenası', europe: 'Avrupa Elit', continents: 'Kıtalar Kupası', world: 'Dünya Kulüpler Kupası' };
const SIZE: Record<string, number> = { champions: 32, europe: 16, continents: 16, world: 8 };
const FAN_EV: Record<S.CupKind, S.FanEvent> = { national: 'leagueCup', europe: 'europe', continents: 'europe', champions: 'champions', world: 'world' };
/** Sezon gol/asist tablosu: sezon başındaki kariyer toplamlarıyla farktan (kariyer toplamı değil). */
export function seasonScorers(s: Save) { const base = cupsOf(s).statBase || {}; return s.players.map((p) => ({ name: p.name, goals: p.stats.goals - (base[p.id]?.[0] || 0), assists: p.stats.assists - (base[p.id]?.[1] || 0) })).filter((x) => x.goals + x.assists > 0).sort((a, b) => b.goals - a.goals || b.assists - a.assists).slice(0, 5); }
const news = (s: Save, key: string, cup: S.CupKind, tone: 'pos' | 'neu') => S.pushNews(C.ensureEco(s), { tone, icon: 'trophy', key, cat: 'cups', go: 'cups', p: { cup: CUP_NAME_TR[cup] } }, s.season, s.round, true);
const strengthOfMine = (s: Save) => { const xi = [...s.players].sort((a, b) => b.ovr - a.ovr).slice(0, 11); return Math.round(xi.reduce((a, p) => a + p.ovr, 0) / Math.max(1, xi.length)); };
/** Lig sonu: sıralamaya göre sonraki sezon kupa hakkı (1–3 / 4–5 / 6–7 örnek kota; küçük ligde ölçeklenir) + Şampiyonlar Arenası şampiyonuna Dünya Kulüpler hakkı. */
export function grantRights(s: Save) {
  const cs = cupsOf(s), lg = leagueOf(s.leagueId), rank = standings(s).findIndex((r) => r.id === MY_ID) + 1; const z = S.qualificationZone(rank, lg.teams, lg.tier);
  const add = (cup: S.CupKind) => { if (!cs.rights.some((r) => r.cup === cup && r.season === s.season + 1)) cs.rights.push({ cup, season: s.season + 1 }); };
  if (z) add(z); const won = cs.eds.find((e) => e.cup === 'champions' && e.season === s.season && e.champion === MY_ID); if (won) add('world'); return z;
}
function entrantsFor(s: Save, cup: S.CupKind): S.Seeded[] {
  const lg = leagueOf(s.leagueId), me: S.Seeded = { id: MY_ID, strength: strengthOfMine(s), country: lg.country };
  if (cup === 'national') return [me, ...s.clubsInLeague.filter((id) => id !== MY_ID).map((id) => { const c = clubDef(s, id); return { id, strength: c.baseOvr, country: c.country }; })];
  const pool = world().clubs.filter((c) => c.gender === lg.gender && c.tier === 1 && c.country !== lg.country).sort((a, b) => b.baseOvr - a.baseOvr || a.id.localeCompare(b.id));
  const want = SIZE[cup], skip = cup === 'continents' ? 8 : cup === 'europe' ? 4 : 0; const take = pool.slice(skip, skip + want - 1);
  return [me, ...take.map((c) => ({ id: c.id, strength: c.baseOvr, country: c.country }))].slice(0, want);
}
/** Sezon başı: hak kazanılan kupalar + ulusal kupa için kura. Çift kurulmaz (aynı id). */
export function onSeasonStart(s: Save) {
  const cs = cupsOf(s), lg = leagueOf(s.leagueId); const rounds = Math.max(...s.fixtures.map((f) => f.round)); cs.eds = cs.eds.filter((e) => e.season === s.season); cs.statBase = Object.fromEntries(s.players.map((p) => [p.id, [p.stats.goals, p.stats.assists] as [number, number]]));
  const kinds: S.CupKind[] = ['national', ...cs.rights.filter((r) => r.season === s.season).map((r) => r.cup)];
  for (const k of kinds) { if (cs.eds.some((e) => e.cup === k)) continue; const ent = entrantsFor(s, k); if (ent.length < 4) continue; cs.eds.push(S.buildEdition(k, s.season, ent, MY_ID, rounds)); news(s, 'news.cupDraw', k, 'neu'); }
  cs.rights = cs.rights.filter((r) => r.season >= s.season); void lg;
}
export const myNext = (ed: S.CupEdition) => ed.fixtures.filter((f) => !f.played && (f.home === MY_ID || f.away === MY_ID)).sort((a, b) => a.day - b.day)[0];
export const mineAlive = (ed: S.CupEdition) => !ed.done && !!myNext(ed);
export function dueCupFixtures(s: Save) { const day = calRead(s).day; return cupsOf(s).eds.map((ed) => ({ ed, f: myNext(ed) })).filter((x) => x.f && x.f.day <= day) as { ed: S.CupEdition; f: S.CupFix }[]; }
const fixLike = (f: S.CupFix) => ({ round: f.round, home: f.home, away: f.away, played: false, id: f.id });
function simBots(s: Save, ed: S.CupEdition, f: S.CupFix) { const r = simulateMatch({ id: f.id, seed: `${s.username}:${s.season}:${f.id}`, home: botSetup(s, f.home), away: botSetup(s, f.away) }); S.settle(ed, f, r.score[0], r.score[1]); C.skxSettle(s, f.id, summarize(r)); }
/** Bu günkü botlar arası maçları ve (oyuncu elenmişse) kalan akışı yürütür. */
function runOthers(s: Save, ed: S.CupEdition, uptoDay: number) {
  for (let guard = 0; guard < 400; guard++) { const f = ed.fixtures.filter((x) => !x.played && x.day <= uptoDay && x.home !== MY_ID && x.away !== MY_ID).sort((a, b) => a.day - b.day)[0]; if (!f) return; if (ed.fixtures.some((x) => !x.played && x.day < f.day && (x.home === MY_ID || x.away === MY_ID))) return; simBots(s, ed, f); }
}
function applyMine(s: Save, f: S.CupFix, res: MatchResult, cup: S.CupKind = 'national') {
  try { Rp.record(s, { id: f.id, home: f.home, away: f.away, round: f.round }, res, { kind: 'cup', name: String(cup) }); } catch { /* kayıt hatası maçı engellemez */ }
  const side = f.home === MY_ID ? 'home' : 'away'; const byId = new Map(s.players.map((p) => [p.id, p])); const gf = res.score[side === 'home' ? 0 : 1], ga = res.score[side === 'home' ? 1 : 0]; const won = gf > ga;
  for (const ps of res.players.filter((x) => x.side === side)) { const p = byId.get(ps.id); if (!p) continue; Career.recordMatch(s, cup, p, ps, ga === 0 && (ps.pos === 'GK' || ps.pos === 'CB') && ps.minutes >= 60); const st = p.stats; st.apps++; if (ps.started) st.starts++; st.goals += ps.goals; st.assists += ps.assists; st.shots += ps.shots; st.shotsOnTarget += ps.onTarget; st.passes += ps.passes; st.passesOk += ps.passesOk; st.tackles += ps.tackles; st.saves += ps.saves; st.yellow += ps.yellow; st.red += ps.red; st.ratingSum += ps.rating; p.fitness = S.clamp(ps.fitnessEnd, 0, 100); p.form = S.clamp(p.form + (ps.rating - 6.5) * 4, 10, 95); p.morale = S.clamp(p.morale + (won ? 4 : gf === ga ? 0 : -4), 10, 100); }
  for (const inj of res.injuries.filter((x) => x.side === side)) { const p = byId.get(inj.playerId); if (p) { Career.recordInjury(s, p, String(inj.type), inj.matches); IR.apply(s, p, inj as any, TRJ.clock(s)); } }
  // 41/64 disiplin: kupa da RESMİ maçtır → bekleyen ceza oynanmayan her kupa maçıyla düşer; yeni kartlar sebep/organizasyon (kupa) ile kayda geçer.
  const matchId = `${s.season}-cup-${f.id}`, opp = f.home === MY_ID ? f.away : f.home, played = new Set(res.players.filter((x) => x.side === side).map((x) => x.id)); const susBefore = s.players.filter((p) => p.suspension > 0 && !res.suspensions.some((x) => x.playerId === p.id)).map((p) => p.id);
  for (const p of s.players) if (p.suspension > 0 && !res.suspensions.some((x) => x.playerId === p.id) && !played.has(p.id)) p.suspension--;
  for (const p of s.players) if (p.injury && !p.injury.endAt && !res.injuries.some((i) => i.playerId === p.id)) { p.injury.matchesLeft--; if (p.injury.matchesLeft <= 0) p.injury = null; } // 44/64: sakatlık resmi (kupa dahil) her maçta bir azalır
  for (const ps of res.players.filter((x) => x.side === side)) { const p = byId.get(ps.id); if (p && ps.yellow > 0 && !res.suspensions.some((x) => x.playerId === ps.id)) { p.yAcc = (p.yAcc || 0) + ps.yellow; if (p.yAcc >= YELLOW_LIMIT) { p.yAcc -= YELLOW_LIMIT; p.suspension = Math.max(p.suspension, 1); recordPenalty(s, p.id, { kind: 'yellowAcc', total: 1, matchId, opponent: opp, comp: 'cup', round: f.round, minute: 0, reason: 'yellow_acc' }); } } }
  for (const sp of res.suspensions.filter((x) => x.side === side)) { const p = byId.get(sp.playerId); if (p) { p.suspension = Math.max(p.suspension, sp.matches); const sec = res.events.some((e) => e.type === 'secondYellow' && e.playerId === sp.playerId); const ev = res.events.filter((e) => (e.type === 'red' || e.type === 'secondYellow') && e.playerId === sp.playerId)[0]; recordPenalty(s, p.id, { kind: S.classify({ secondYellow: sec, red: true, matches: sp.matches }), total: sp.matches, matchId, opponent: opp, comp: 'cup', round: f.round, minute: ev?.minute ?? 0, reason: sec ? 'second_yellow' : 'red', ctx: ev?.data }); } }
  onSuspensionsTick(s, susBefore);
  return { gf, ga, won };
}
/** V3/14: tur/olay ödülleri (Şampiyonlar Arenası). Eski maç başı ödeme kaldırıldı; geçmiş kayıtlar defterde korunur. */
function roundPrizes(s: Save, ed: S.CupEdition, f: S.CupFix, r: { won: boolean; gf: number; ga: number }) {
  if (ed.cup !== 'champions') return; const hasStage = (st: string) => ed.fixtures.some((x) => x.stage === st);
  Prz.payChampEvent(s, ed.id, 'entry');
  if (f.stage.startsWith('G')) { if (r.won) Prz.payChampEvent(s, ed.id, 'win', f.id); else if (r.gf === r.ga) Prz.payChampEvent(s, ed.id, 'draw', f.id); }
  else if (f.stage === 'R16' || f.stage === 'QF' || f.stage === 'SF' || f.stage === 'F') Prz.payChampEvent(s, ed.id, f.stage, undefined, hasStage(f.stage));
}
/** Oyuncunun kupa maçı: GERÇEK maç motoru; sonuç kayda ve tabloya yazılır, diğer maçlar oynanır, kupa bittiyse kayıt/haber/taraftar/ödül işlenir. */
/** V3/12: eleme maçlarında uzatma + seri penaltı kuralları (grup maçında beraberlik geçerli). */
export const cupRules = (f: S.CupFix) => (f.stage.startsWith('G') ? {} : { extraTime: true, penalties: true });
export const findFix = (s: Save, id: string): { ed: S.CupEdition; f: S.CupFix } | undefined => { for (const ed of cupsOf(s).eds) { const f = ed.fixtures.find((x) => x.id === id); if (f) return { ed, f }; } return undefined; };
/** Canlı ve otomatik kupa maçı için ortak yapılandırma (aynı motor, aynı kurallar). */
export function liveConfig(s: Save, f: S.CupFix, o?: Partial<{ mode: Save['mode'] }>) { const cfg = matchConfig(s, fixLike(f) as any, o); return { ...cfg, rules: { ...(cfg.rules || {}), ...cupRules(f) } } as typeof cfg; }
/** Ortak sonuç yerleştirme: sonuç, tablo, ödül, haber, diğer maçlar, kupa kapanışı. Canlı ve otomatik yol aynı fonksiyonu kullanır. */
export function completeMine(s: Save, ed: S.CupEdition, f: S.CupFix, res: MatchResult, auto = false) {
  const r = applyMine(s, f, res, ed.cup); C.settleCupGate(s, f);
  S.settle(ed, f, res.score[0], res.score[1], auto, res.penalties as [number, number] | undefined); roundPrizes(s, ed, f, r);
  if (auto) S.pushNews(C.ensureEco(s), { tone: r.won ? 'pos' : r.gf === r.ga ? 'neu' : 'neg', icon: 'trophy', key: 'news.cupAuto', cat: 'cups', go: 'cups', p: { cup: CUP_NAME_TR[ed.cup], opp: clubDef(s, f.home === MY_ID ? f.away : f.home).name, score: `${r.gf}–${r.ga}` }, ev: `cupauto:${f.id}` }, s.season, s.round, true);
  runOthers(s, ed, f.day); finalize(s, ed); return { ok: true as const, ...r, fix: f };
}
/** Canlı maç bitince (matchservice.finalize): aynı fixtureId ikinci kez uygulanmaz. */
export function finishLive(s: Save, fixtureId: string, res: MatchResult) { const x = findFix(s, fixtureId); if (!x || x.f.played) return; if (!once(s, fixtureId, 'cupfinish')) return; completeMine(s, x.ed, x.f, res, false); }
/** Oyuncunun kupa maçı: GERÇEK maç motoru; sonuç kayda ve tabloya yazılır. (Otomatik yol; elle oynanan maç canlı akıştan gelir.) */
export function playMine(s: Save, edId: string, o: { auto?: boolean; force?: boolean } = {}): { ok: boolean; reason?: string; gf?: number; ga?: number; won?: boolean; fix?: S.CupFix } {
  const cs = cupsOf(s), ed = cs.eds.find((e) => e.id === edId); if (!ed) return { ok: false, reason: 'no_cup' }; const f = myNext(ed); if (!f) return { ok: false, reason: 'no_fixture' };
  if (!o.force && f.day > calRead(s).day) return { ok: false, reason: 'not_yet' };
  if (!once(s, f.id, 'cupfinish')) return { ok: false, reason: 'already' };
  const res = simulateMatch(liveConfig(s, f, o.auto ? { mode: 'auto' } : undefined)); return completeMine(s, ed, f, res, !!o.auto);
}
/** Sezon/maç akışı: tarihi geçen oynanmamış kupa maçları (oyuncununkiler 'auto'), botlar arası maçlar. */
export function settleOverdue(s: Save, uptoDay: number) {
  for (const ed of cupsOf(s).eds) { for (let guard = 0; guard < 60; guard++) { const f = myNext(ed); if (!f || f.day > uptoDay) break; if (!playMine(s, ed.id, { auto: true, force: true }).ok) break; } runOthers(s, ed, uptoDay); finalize(s, ed); }
}
/** Sezon sonu: tüm kupalar tamamlanır (oyuncu elenmişse kalan maçlar tohumlu simülasyonla), arşiv yazılır. */
export function completeAll(s: Save) {
  for (const ed of cupsOf(s).eds) { for (let guard = 0; guard < 400 && !ed.done; guard++) { const f = myNext(ed); if (f) { if (!playMine(s, ed.id, { auto: true, force: true }).ok) break; continue; } const o = ed.fixtures.filter((x) => !x.played).sort((a, b) => a.day - b.day)[0]; if (!o) break; simBots(s, ed, o); } finalize(s, ed); }
}
function placeOf(ed: S.CupEdition): CupRecord['place'] {
  if (ed.champion === MY_ID) return 'champion'; const mine = ed.fixtures.filter((f) => f.home === MY_ID || f.away === MY_ID); const last = mine[mine.length - 1]; if (!last) return 'group';
  return last.stage === 'F' ? 'final' : last.stage === 'SF' ? 'semi' : last.stage === 'QF' ? 'quarter' : last.stage.startsWith('G') ? 'group' : 'knockout';
}
/** Kupa bittiğinde bir kez: kayıt (kişisel), haber, taraftar, ödül, rozet/yıldız. Aynı kupa ikinci kez yazılmaz. */
function finalize(s: Save, ed: S.CupEdition) {
  if (!ed.done || !ed.mine) return; const cs = cupsOf(s); if (cs.archive.some((a) => a.id === ed.id)) return;
  const place = placeOf(ed); const fin = ed.fixtures.find((f) => f.stage === 'F' && (f.home === MY_ID || f.away === MY_ID)) || [...ed.fixtures].reverse().find((f) => f.home === MY_ID || f.away === MY_ID);
  const opp = fin ? (fin.home === MY_ID ? fin.away : fin.home) : undefined; const sc = fin ? `${fin.hg}–${fin.ag}${fin.pens ? ` (pen ${fin.pens[0]}–${fin.pens[1]})` : ''}` : undefined;
  const squad = s.players.filter((p) => s.lineupIds.includes(p.id)).map((p) => ({ id: p.id, name: p.name, pos: p.position })); const scorers = seasonScorers(s);
  const row = standings(s).find((r) => r.id === MY_ID); const rank = standings(s).findIndex((r) => r.id === MY_ID) + 1;
  cs.archive.push({ id: ed.id, cup: ed.cup, season: ed.season, place, tier: leagueOf(s.leagueId).tier, leagueId: s.leagueId, opp, score: sc, day: fin?.day || 0, rank, squad, scorers, league: row ? { rank, pts: row.points } : undefined });
  if (place === 'champion') { s.trophies++; C.fanSeason(s, FAN_EV[ed.cup], `cup:${ed.id}`); news(s, 'news.cupChampion', ed.cup, 'pos'); const lg = leagueOf(s.leagueId); void lg; }
  { const hasSF = ed.fixtures.some((x) => x.stage === 'SF'); const pl = place === 'champion' ? 1 : place === 'final' ? 2 : place === 'semi' && hasSF ? 3 : 0; if (pl) Prz.payPlacement(s, ed.cup, pl as 1 | 2 | 3, ed.id, CUP_NAME_TR[ed.cup]); }
}
export function groupRows(ed: S.CupEdition) { return ed.groups.map((_, gi) => S.groupTable(ed, gi)); }
/** Lig şampiyonluğu müze kaydı (sezon sonu, gerçek sıralamadan, bir kez). */
export function recordLeague(s: Save, champion: boolean) {
  if (!champion) return; const cs = cupsOf(s), id = `league:${s.season}`; if (cs.archive.some((a) => a.id === id)) return; const st = standings(s), row = st.find((r) => r.id === MY_ID);
  const squad = s.players.filter((p) => s.lineupIds.includes(p.id)).map((p) => ({ id: p.id, name: p.name, pos: p.position })); const scorers = seasonScorers(s);
  cs.archive.push({ id, cup: 'league', season: s.season, place: 'champion', day: 0, rank: 1, squad, scorers, league: { rank: 1, pts: row?.points || 0 }, tier: leagueOf(s.leagueId).tier, leagueId: s.leagueId });
}
