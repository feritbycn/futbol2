import { book } from './club';
import * as S from '@fi/shared';
import type { Save } from './state';
import { recordPenalty, discNews } from './discipline';

/** 25–27: FDK vaka yaşam döngüsü: sevk → savunma → karar → itiraz süresi → kesinleşme → infaz → arşiv. Günler kariyer takviminden. */
export type FdkStatus = 'referred' | 'decided' | 'final' | 'archived';
export interface FdkVersion { v: number; day: number; matches: number; mode: 'total' | 'additional'; reason: string; kind: 'decision' | 'appeal'; outcome?: 'accepted' | 'reduced' | 'rejected' }
export interface FdkCase { id: string; no: string; season: number; round: number; comp: 'league' | 'cup' | 'clan'; cls: S.FdkClass; playerId?: string; playerName?: string; matchId: string; incident: string; referredDay: number; defenseDue: number; decisionDay: number; appealDue: number; status: FdkStatus; existing: number; versions: FdkVersion[]; defense?: string; appealed?: boolean; executed?: boolean; viewed?: number }
export interface FdkState { seq: number; cases: FdkCase[]; coachBan: number }
export const fdkOf = (s: Save): FdkState => ((s as any).fdk ||= { seq: 0, cases: [], coachBan: 0 } as FdkState);
const day = (s: Save) => (s as any).cal?.day ?? 0;
const hash = (k: string) => { let h = 2166136261; for (let i = 0; i < k.length; i++) { h ^= k.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
export const lastVersion = (c: FdkCase) => c.versions[c.versions.length - 1];
/** Kural sürümü: karar numarası ve sürüm birlikte arşivlenir. */
export const RULE_VERSION = 'fdk-1';
/** Maç sonrası: gerçek maç kayıtlarından (kırmızı kart, gerginlik, derbi, sonuç) NADİR vaka sevki. Aynı olay iki kez cezalandırılmaz (maç içi kırmızı + kurul → toplam/ek açıkça belirlenir). */
export function onMatchDone(s: Save, o: { matchId: string; comp?: 'league' | 'cup' | 'clan'; round: number; home: boolean; gf: number; ga: number; reds: { id: string; name: string; minute?: number }[]; allReds: number; tension?: number }) {
  const st = fdkOf(s); const comp = o.comp || 'league'; if (st.cases.some((c) => c.matchId === o.matchId)) return null; const open = st.cases.filter((c) => c.status === 'referred' || c.status === 'decided').length; if (open >= 2) return null;
  const T = Math.min(1, Math.max(0, o.tension ?? 0.3)); const key = `${s.username}:${s.season}:${o.matchId}`; let cls: S.FdkClass | null = null; let pid: string | undefined, pname: string | undefined; let existing = 0; let incident = '';
  if (o.allReds >= 2 && hash(key + ':brawl') < 0.35 + T * 0.2) { cls = 'brawl'; const r = o.reds[0]; if (r) { pid = r.id; pname = r.name; } incident = 'mass_confrontation'; }
  else if (o.reds.length && hash(key + ':foul') < 0.25 + T * 0.25) { cls = 'severeFoul'; const r = o.reds[0]; pid = r.id; pname = r.name; incident = 'red_card_review'; }
  else if (hash(key + ':coach') < 0.03 + T * 0.06 && o.gf < o.ga) { cls = 'coachDissent'; incident = 'touchline_dissent'; }
  else if (hash(key + ':stands') < 0.01 + (o.home && o.ga - o.gf >= 3 ? 0.06 : 0) + T * 0.02) { cls = 'stands'; incident = 'stand_incident'; }
  else if (hash(key + ':dispute') < 0.03 + T * 0.05) { const xi = s.lineupIds.length ? s.lineupIds.map((id) => s.players.find((x) => x.id === id)).filter(Boolean) as Save['players'] : s.players.slice(0, 11); const p = xi[Math.floor(hash(key + ':who') * xi.length)] || s.players[0]; cls = (['refAbuse', 'unsportsmanlike', 'dispute'] as const)[Math.floor(hash(key + ':sub') * 3)]; pid = p?.id; pname = p?.name; incident = 'post_match_report'; }
  if (!cls) return null;
  if (pid) { const p = s.players.find((x) => x.id === pid); existing = p?.suspension ?? 0; }
  const d = day(s); st.seq++; const c: FdkCase = { id: `fdk:${s.season}:${st.seq}`, no: `FDK-${s.season}-${String(st.seq).padStart(4, '0')}`, season: s.season, round: o.round, comp, cls, playerId: pid, playerName: pname, matchId: o.matchId, incident, referredDay: d, defenseDue: d + S.FDK_DAYS.defense, decisionDay: d + S.FDK_DAYS.decision, appealDue: d + S.FDK_DAYS.decision + S.FDK_DAYS.appeal, status: 'referred', existing, versions: [] };
  st.cases.unshift(c); if (st.cases.length > 80) st.cases.length = 80; discNews(s, 'news.fdk.referred', { no: c.no, name: pname || '', cls }, 'neg'); return c;
}
/** Savunma yazısı (ücretsiz, kararı garanti etmez). */
export function submitDefense(s: Save, id: string, text: string): { ok: boolean; err?: string } { const c = fdkOf(s).cases.find((x) => x.id === id); if (!c) return { ok: false, err: 'not_found' }; if (c.status !== 'referred' || day(s) > c.defenseDue) return { ok: false, err: 'closed' }; c.defense = String(text).slice(0, 400); return { ok: true }; }
function decide(s: Save, c: FdkCase) {
  const key = `${s.username}:${c.id}`; const repeat = fdkOf(s).cases.filter((x) => x.playerId && x.playerId === c.playerId && x.id !== c.id && x.status !== 'referred').length; const m = S.decideMatches(c.cls, hash(key) * (c.defense ? 0.85 : 1), repeat);
  const mode: 'total' | 'additional' = c.incident === 'red_card_review' ? 'total' : 'additional'; c.versions.push({ v: 1, day: day(s), matches: m, mode, reason: `${c.cls}|${c.incident}|${RULE_VERSION}`, kind: 'decision' }); c.status = 'decided';
  discNews(s, 'news.fdk.decided', { no: c.no, name: c.playerName || '', n: m }, 'neg');
}
/** İtiraz: itiraz süresi içinde, vaka başına bir ücretsiz; yeni karar sürümü, eski sürüm arşivde kalır. İtiraz sırasında önceki karar geçerlidir. */
export function appeal(s: Save, id: string): { ok: boolean; err?: string; outcome?: string } {
  const c = fdkOf(s).cases.find((x) => x.id === id); if (!c) return { ok: false, err: 'not_found' }; if (c.status !== 'decided') return { ok: false, err: 'closed' }; if (c.appealed) return { ok: false, err: 'appeal_used' }; if (day(s) > c.appealDue) return { ok: false, err: 'late' };
  const severe = S.FDK_RANGE[c.cls].severe; const cur = lastVersion(c); const out = S.appealOutcome(severe, hash(`${s.username}:${c.id}:appeal`)); c.appealed = true;
  const m = out === 'accepted' ? 0 : out === 'reduced' ? Math.max(0, cur.matches - 1) : cur.matches; c.versions.push({ v: cur.v + 1, day: day(s), matches: m, mode: cur.mode, reason: `appeal:${out}`, kind: 'appeal', outcome: out });
  discNews(s, 'news.fdk.appeal', { no: c.no, out }, out === 'rejected' ? 'neg' : 'pos'); return { ok: true, outcome: out };
}
/** Günlük işlem: karar günü gelen sevk karara bağlanır; itiraz süresi biten karar kesinleşir ve BİR KEZ infaz edilir. Görüntüleme ceza/ödülü tetiklemez. */
export function tick(s: Save) {
  const st = fdkOf(s); const d = day(s);
  for (const c of [...st.cases].reverse()) {
    if (c.status === 'referred' && d >= c.decisionDay) decide(s, c);
    if (c.status === 'decided' && !c.executed && (d > c.appealDue || (c.appealed && d >= c.decisionDay))) { c.status = 'final'; execute(s, c); }
  }
}
function execute(s: Save, c: FdkCase) {
  if (c.executed) return; c.executed = true; const v = lastVersion(c); const cls = S.FDK_RANGE[c.cls];
  if (cls.target === 'player' && c.playerId) { const p = s.players.find((x) => x.id === c.playerId); if (p) { const cur = p.suspension > 0 ? p.suspension : 0; const extra = S.extraSuspension(v.matches, c.incident === 'red_card_review' ? c.existing : 0, v.mode); if (extra > 0) { p.suspension = cur + extra; recordPenalty(s, p.id, { kind: cls.severe ? 'board' : 'fdkLight', total: p.suspension, matchId: c.matchId, opponent: '', comp: c.comp, round: c.round, minute: 0, reason: `${c.no}:${c.cls}`, ctx: { fdk: c.no, mode: v.mode } }); } } }
  else if (cls.target === 'coach') fdkOf(s).coachBan += v.matches; else if (c.cls === 'stands') { book(s, { cat: 'maint', amt: -Math.min(Math.max(0, s.money), S.STANDS_FINE * Math.max(1, v.matches)), key: `fdk-fine:${c.id}`, note: 'incident' }); }
  discNews(s, 'news.fdk.final', { no: c.no, n: v.matches }, 'neu');
}
/** Resmi maç sonrası kulübeden men sayacı (yardımcı görev alır). */
export function afterOfficialMatch(s: Save) { const st = fdkOf(s); if (st.coachBan > 0) st.coachBan--; }
/** Vaka kaydını arşive al (süreli temizlik değil, yalnız etiket). */
export function archiveOld(s: Save) { for (const c of fdkOf(s).cases) if (c.status === 'final' && c.executed && c.season < s.season) c.status = 'archived'; }
