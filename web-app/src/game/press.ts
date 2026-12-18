// 31/64 basın ve yönetim kararları: gerçek duruma bağlı sorular (golcü/genç oyuncu/bilet/teknik ekip/istifa çağrısı), SÖZ + son tarih takibi, tek sonuç.
// Tekrarlı cevapla sınırsız moral/prestij YOK: tür bazlı bekleme, haftalık moral tavanı, applySat'ın çiftçilik azaltması. İstifa çağrısı dramatik olaydır: hesabı/kaydı SİLMEZ.
import * as S from '@fi/shared';
import type { Save } from './state';
import { MY_ID, crewOf, leagueOf } from './state';
import * as C from './club';
import { calRead } from './calendar';

export type PressKind = 'striker' | 'youth' | 'discount' | 'staff' | 'resign';
export interface PressOpt { id: string; promise?: 'signStriker' | 'startYouth' | 'hireStaff'; }
export interface PressQ { id: string; kind: PressKind; season: number; round: number; day: number; status: 'open' | 'answered' | 'expired'; pick?: string; target?: string; targetName?: string }
export interface PressPromise { id: string; kind: 'signStriker' | 'startYouth' | 'hireStaff'; qId: string; madeDay: number; madeRound: number; deadlineDay: number; status: 'open' | 'kept' | 'broken'; target?: string; need: number; progress: number; base?: number }
export interface PressState { qs: PressQ[]; promises: PressPromise[]; last: Partial<Record<PressKind, number>>; moraleLog: { r: number; d: number }[]; discount?: { left: number; restore: Record<string, number>; set: Record<string, number> }; nextId: number }
export const OPTIONS: Record<PressKind, PressOpt[]> = {
  striker: [{ id: 'promise', promise: 'signStriker' }, { id: 'deny' }, { id: 'deflect' }],
  youth: [{ id: 'promise', promise: 'startYouth' }, { id: 'refuse' }],
  discount: [{ id: 'd10' }, { id: 'd20' }, { id: 'no' }],
  staff: [{ id: 'promise', promise: 'hireStaff' }, { id: 'no' }],
  resign: [{ id: 'defend' }, { id: 'accept' }, { id: 'fight' }],
};
export const PROMISE_DAYS = 21, YOUTH_NEED = 3, YOUTH_DAYS = 28, COOLDOWN_ROUNDS = 8, EXPIRE_ROUNDS = 3, MORALE_CAP_4R = 6;
export const pressOf = (s: Save): PressState => { const a = s as any; return (a.press ||= { qs: [], promises: [], last: {}, moraleLog: [], nextId: 1 } as PressState); };
const e = (s: Save) => C.ensureEco(s);
const bump = (s: Save, k: 'coach' | 'board' | 'transfer' | 'ticket' | 'service' | 'loyalty', d: number) => { const t = e(s).trust; t[k] = S.clamp(t[k] + d, 0, 100); };
/** Moral: pozitif kazanç son 4 turda toplam MORALE_CAP_4R ile sınırlı (sınırsız moral yok). */
export function moraleBump(s: Save, d: number) { const st = pressOf(s); st.moraleLog = st.moraleLog.filter((x) => s.round - x.r < 4 && s.round - x.r >= 0); let g = d;
  if (d > 0) { const used = st.moraleLog.reduce((a, x) => a + Math.max(0, x.d), 0); g = Math.max(0, Math.min(d, MORALE_CAP_4R - used)); } if (g) { st.moraleLog.push({ r: s.round, d: g }); s.morale = S.clamp(s.morale + g, 0, 100); } return g; }
const news = (s: Save, key: string, tone: 'pos' | 'neg' | 'neu', p: Record<string, string | number>, ev: string) => S.pushNews(e(s), { key, tone, icon: 'press', cat: 'club', go: 'press', p, ev }, s.season, s.round, true);
const lossStreak = (s: Save) => { let n = 0; for (const h of s.history.filter((x) => x.season === s.season)) { if (h.gf < h.ga) n++; else break; } return n; };
const goalsLast5 = (s: Save) => s.history.filter((x) => x.season === s.season).slice(0, 5).reduce((a, h) => a + h.gf, 0);
/** Gerçek duruma göre en fazla BİR açık soru üretir (tür başına bekleme süresi). */
export function generate(s: Save): PressQ | null {
  const st = pressOf(s); if (st.qs.some((q) => q.status === 'open')) return null; const day = calRead(s).day; const played = s.history.filter((h) => h.season === s.season).length; if (played < 3) return null;
  const ok = (k: PressKind) => s.round - (st.last[k] ?? -99) >= COOLDOWN_ROUNDS; let q: Omit<PressQ, 'id' | 'status' | 'season' | 'round' | 'day'> | null = null;
  if (lossStreak(s) >= 4 && ok('resign')) q = { kind: 'resign' };
  else if (played >= 5 && goalsLast5(s) <= 4 && ok('striker')) q = { kind: 'striker' };
  else { const y = s.players.filter((p) => p.age <= 21 && p.ovr >= 52 && p.stats.starts <= 2 && !p.injury).sort((a, b) => b.potential - a.potential)[0]; if (y && ok('youth')) q = { kind: 'youth', target: y.id, targetName: y.name };
    else { const rec = [...Object.values(e(s).tickets)].slice(-1)[0] as any; if (((rec && rec.cap && rec.att / rec.cap < 0.55) || e(s).sat < 45) && ok('discount') && !st.discount) q = { kind: 'discount' }; else if (crewOf(s).length < 3 && ok('staff')) q = { kind: 'staff' }; } }
  if (!q) return null; const out: PressQ = { ...q, id: `pq${st.nextId++}`, status: 'open', season: s.season, round: s.round, day }; st.qs.unshift(out); if (st.qs.length > 30) st.qs.length = 30; return out;
}
export function answer(s: Save, qid: string, optId: string): { ok: boolean; err?: string; promise?: PressPromise } {
  const st = pressOf(s), q = st.qs.find((x) => x.id === qid); if (!q) return { ok: false, err: 'no_question' }; if (q.status !== 'open') return { ok: false, err: 'already_answered' }; const opt = OPTIONS[q.kind].find((o) => o.id === optId); if (!opt) return { ok: false, err: 'bad_option' };
  const day = calRead(s).day, ec = e(s); q.status = 'answered'; q.pick = optId; st.last[q.kind] = s.round; let promise: PressPromise | undefined;
  const mk = (kind: PressPromise['kind'], days: number, need: number, target?: string, base?: number) => { promise = { id: `pp${st.nextId++}`, kind, qId: q.id, madeDay: day, madeRound: s.round, deadlineDay: day + days, status: 'open', target, need, progress: 0, base }; st.promises.push(promise); };
  switch (`${q.kind}:${optId}`) {
    case 'striker:promise': mk('signStriker', PROMISE_DAYS, 1); C.applySatPublic(s, 'goodDecision', 1); bump(s, 'transfer', 3); break;
    case 'striker:deny': moraleBump(s, 2); bump(s, 'transfer', -2); break;
    case 'striker:deflect': bump(s, 'transfer', -0.5); break;
    case 'youth:promise': { const p = s.players.find((x) => x.id === q.target); if (p) { p.morale = S.clamp(p.morale + 8, 0, 100); mk('startYouth', YOUTH_DAYS, YOUTH_NEED, p.id, p.stats.starts); } bump(s, 'coach', 2); break; }
    case 'youth:refuse': { const p = s.players.find((x) => x.id === q.target); if (p) p.morale = S.clamp(p.morale - 4, 0, 100); break; }
    case 'discount:d10': case 'discount:d20': { const pct = optId === 'd10' ? 0.1 : 0.2; const restore: Record<string, number> = {}, set: Record<string, number> = {}; for (const c of S.CATS) { const cur = S.curPrice(ec, c, leagueOf(s.leagueId).tier); restore[c.id] = cur; C.setTicketPrice(s, c.id, Math.round(cur * (1 - pct))); set[c.id] = S.curPrice(ec, c, leagueOf(s.leagueId).tier); } st.discount = { left: 3, restore, set }; C.applySatPublic(s, 'cheapTickets', 1); bump(s, 'ticket', 4); break; }
    case 'discount:no': if (ec.sat < 50) C.applySatPublic(s, 'highTickets', 0.5); bump(s, 'ticket', -1); break;
    case 'staff:promise': mk('hireStaff', PROMISE_DAYS, 1, undefined, crewOf(s).length); bump(s, 'board', 2); break;
    case 'staff:no': bump(s, 'board', -1); break;
    case 'resign:defend': moraleBump(s, 2); bump(s, 'board', -2); break;
    case 'resign:accept': bump(s, 'board', 3); moraleBump(s, -1); break;
    case 'resign:fight': bump(s, 'coach', 2); bump(s, 'board', -1); break;
  }
  news(s, `news.press.${q.kind}`, q.kind === 'resign' ? 'neg' : 'neu', { name: q.targetName || '' }, `pq:${q.id}`); return { ok: true, promise };
}
const attacker = (pos: string) => ['ST', 'CF', 'LW', 'RW'].includes(pos);
/** Satın alma sonrası: açık "golcü" sözlerine ilerleme. */
export function onBuy(s: Save, p: { position: string }) { if (!attacker(p.position)) return; for (const pr of pressOf(s).promises) if (pr.status === 'open' && pr.kind === 'signStriker') pr.progress = 1; }
/** Maç sonrası: genç oyuncunun ilk 11 başlangıcı. */
export function onMatch(s: Save, startedIds: string[]) { for (const pr of pressOf(s).promises) if (pr.status === 'open' && pr.kind === 'startYouth' && pr.target && startedIds.includes(pr.target)) pr.progress++; }
const progressOf = (s: Save, pr: PressPromise) => (pr.kind === 'hireStaff' ? Math.max(0, crewOf(s).length - (pr.base || 0)) : pr.progress);
/** Takvim/maç akışında çağrılır: söz tamamlandıysa veya süresi geçtiyse TEK sonuç uygulanır (kept/broken); açık sorular zamanla düşer; bilet indirimi biter. */
export function tick(s: Save) {
  const st = pressOf(s), day = calRead(s).day;
  for (const pr of st.promises) { if (pr.status !== 'open') continue; const got = progressOf(s, pr) >= pr.need; if (!got && day < pr.deadlineDay) continue;
    pr.status = got ? 'kept' : 'broken'; const ev = `pp:${pr.id}`;
    if (got) { C.applySatPublic(s, 'goodDecision', 1.5); bump(s, 'board', 3); bump(s, 'transfer', pr.kind === 'signStriker' ? 4 : 1); bump(s, 'coach', pr.kind === 'startYouth' ? 4 : 1); news(s, 'news.press.kept', 'pos', { kind: pr.kind }, ev); }
    else { C.applySatPublic(s, 'unmet', 1.5); bump(s, 'board', -5); bump(s, 'transfer', -4); moraleBump(s, -2); news(s, 'news.press.broken', 'neg', { kind: pr.kind }, ev); } }
  for (const q of st.qs) if (q.status === 'open' && s.round - q.round >= EXPIRE_ROUNDS) q.status = 'expired';
}
/** Ev maçı sonrası bilet indirimi sayacı; bitince (kullanıcı fiyatı elle değiştirmediyse) eski fiyatlar geri gelir. */
export function afterHomeMatch(s: Save) { const st = pressOf(s), d = st.discount; if (!d) return; d.left--; if (d.left > 0) return; const ec = e(s), tier = leagueOf(s.leagueId).tier; for (const c of S.CATS) if (S.curPrice(ec, c, tier) === d.set[c.id]) C.setTicketPrice(s, c.id, d.restore[c.id]); st.discount = undefined; }
export const openQuestion = (s: Save) => pressOf(s).qs.find((q) => q.status === 'open') || null;
void MY_ID;

export const SPEECHES = ['motivate', 'calm', 'fight', 'praise'] as const; export const SPEECH_COOLDOWN = 4;
/** Soyunma odası konuşması: her seçenek küçük etkili, 4 turda bir kez; moral kazancı haftalık tavana tabi. */
export function speech(s: Save, id: (typeof SPEECHES)[number]): { ok: boolean; err?: string; gained?: number } {
  const st = pressOf(s); if (s.round - ((st.last as any).speech ?? -99) < SPEECH_COOLDOWN) return { ok: false, err: 'cooldown' }; (st.last as any).speech = s.round;
  const g = moraleBump(s, id === 'motivate' ? 3 : id === 'praise' ? 2 : id === 'calm' ? 2 : 1); if (id === 'praise') bump(s, 'coach', 1); if (id === 'fight') s.tactical = S.clamp(s.tactical + 1, 0, 100); return { ok: true, gained: g };
}

/** V4.3.126: seçeneklerin OYUNDAKİ gerçek etkileri (answer() ile birebir; takım morali haftalık tavana tabidir: 4 turda en fazla +6). [tr, en] */
export const EFFECT_TEXT: Record<string, [string, string]> = {
  'striker:promise': ['Söz (21 gün): Transfer güveni +3, halk memnuniyeti +1. Tutulmazsa: yönetim -5, transfer güveni -4, takım morali -2', 'Promise (21d): transfer trust +3, public satisfaction +1. If broken: board -5, transfer -4, team morale -2'],
  'striker:deny': ['Takım morali +2, transfer güveni -2', 'Team morale +2, transfer trust -2'],
  'striker:deflect': ['Transfer güveni -0,5', 'Transfer trust -0.5'],
  'youth:promise': ['Genç oyuncu morali +8, teknik adam güveni +2. Söz (28 gün, 3 maç) tutulmazsa ceza', 'Youngster morale +8, coach trust +2. Penalty if the promise is broken'],
  'youth:refuse': ['Genç oyuncu morali -4', 'Youngster morale -4'],
  'discount:d10': ['Bilet %10 indirim (3 ev maçı); halk memnuniyeti artar, gelir düşer', 'Tickets -10% for 3 home games'], 'discount:d20': ['Bilet %20 indirim (3 ev maçı); halk memnuniyeti daha çok artar, gelir daha çok düşer', 'Tickets -20% for 3 home games'],
  'discount:no': ['Bilet güveni -1; memnuniyet düşükse halk memnuniyeti -0,5', 'Ticket trust -1; low satisfaction drops further'],
  'staff:promise': ['Yönetim güveni +2. Söz (21 gün) tutulmazsa yönetim -5, transfer -4, takım morali -2', 'Board trust +2. If broken: board -5, transfer -4, team morale -2'], 'staff:no': ['Yönetim güveni -1', 'Board trust -1'],
  'resign:defend': ['Takım morali +2, yönetim güveni -2', 'Team morale +2, board trust -2'], 'resign:accept': ['Yönetim güveni +3, takım morali -1', 'Board trust +3, team morale -1'], 'resign:fight': ['Teknik adam güveni +2, yönetim güveni -1', 'Coach trust +2, board trust -1'],
};
