/** V3.8: maç günü durum makinesi (kişisel MANUEL kariyer). Mevcut takvim/fikstür/V3.6 kadro açıklamasının ÜSTÜNE tek otorite:
 *  DRAFT → PUBLISHED_LOCKED (kickoff−60 dk) → READY_WAITING_USER (kickoff) → IN_PROGRESS (yalnız açık 'Maçı Başlat') → FINISHED.
 *  Beklemede zaman aşımı, hükmen, sessiz otomatik başlangıç YOK; kapalı geçen süre sonraki maçlara devredilmez.
 *  Açık otomatik mod (TD fastMode) bu bariyerin dışındadır (kendi kuralları). */
import type { Save } from './state';
import * as G from './state';
import * as Cal from './calendar';
import * as TD from './autoTd';
import * as NL from './notifLog';
import * as V36 from './v36';
import { LIVE } from './live';
import { nextUserMatch } from './fixtureHub';

export type MStatus = 'DRAFT' | 'PUBLISHED_LOCKED' | 'READY_WAITING_USER' | 'IN_PROGRESS' | 'FINISHED' | 'POSTPONED' | 'CANCELLED';
export interface MEntry { matchId: string; status: MStatus; comp: 'league' | 'cup'; prepStartAt: number; kickoffAt: number; publishAt: number; remindAt: number; lineupVersion: number; publishedAt?: number; lockedAt?: number; readyAt?: number; actualStartedAt?: number; actualFinishedAt?: number; src: 'new' | 'migrated' }
export interface MDState { md: Record<string, MEntry>; lastFinishAt?: number; order: string[] }
export const CFG = { enabled: true, prepMin: 60, publishMin: 5, remindMin: 10 };
const min = 60_000;
export const st = (s: Save): MDState => { const a = s as any; a.v38 ||= { md: {}, order: [] }; a.v38.md ||= {}; a.v38.order ||= []; return a.v38; };
export const keyOf = (s: Save, fid: string) => `s${s.season}:${fid}`;
/** Bariyer yalnız kişisel manuel kariyerde çalışır (açık otomatik mod ayrı). */
export const on = (s: Save) => CFG.enabled && s.seasonStarted !== false && !TD.fastMode(s);
export const entryOf = (s: Save, fid?: string): MEntry | undefined => { const m = fid ? { fixtureId: fid } : nextUserMatch(s); return m ? st(s).md[keyOf(s, m.fixtureId)] : undefined; };

/** Sıradaki fikstür için kayıt oluşturur (bir kez). Bitişten sonra: hazırlık = bitişten en az 60 dk; eski kayıt (migration): zamanı geçmişse doğrudan READY. */
export function ensure(s: Save, now = Date.now()): MEntry | null {
  if (!on(s)) return null; const m = nextUserMatch(s); if (!m || m.played) return null; const S = st(s); const k = keyOf(s, m.fixtureId); if (S.md[k]) return S.md[k];
  const eta = G.nextMatchEta(s, now); const fin = S.lastFinishAt; const prepMs = CFG.prepMin * min; let prep: number, kick: number; let src: MEntry['src'] = 'new';
  if (fin != null && now - fin < 7 * 24 * 60 * min && fin <= now) { prep = fin; kick = Math.max(fin + Math.max(prepMs, eta?.realMs ?? 0), Number(s.nextMatchAt) || 0); } else { prep = now; kick = Math.max(now + (eta?.realMs ?? 0), Number(s.nextMatchAt) || now); src = Number(s.nextMatchAt) > now ? 'new' : 'migrated'; }
  const e: MEntry = { matchId: k, status: 'DRAFT', comp: m.comp, prepStartAt: prep, kickoffAt: kick, publishAt: Math.max(prep, kick - CFG.publishMin * min), remindAt: kick - CFG.remindMin * min, lineupVersion: 0, src };
  if (LIVE.id === m.fixtureId) { e.status = 'IN_PROGRESS'; e.actualStartedAt = now; e.kickoffAt = Math.min(kick, now); }
  S.md[k] = e; S.order.push(k); if (S.order.length > 80) { for (const o of S.order.splice(0, S.order.length - 80)) delete S.md[o]; } return e;
}
const oppName = (s: Save, m: { opp: string }) => G.clubDef(s, m.opp)?.name || m.opp;
function publish(s: Save, e: MEntry, now: number) {
  try { if (s.lineupIds.length < 11 || new Set(s.lineupIds).size < 11 || s.lineupIds.some((id) => !s.players.find((p) => p.id === id))) G.repairLineup(s); } catch { /* */ }
  const m = nextUserMatch(s); let ver = 1;
  if (m && m.comp === 'league') { try { V36.announce(s, now, true); const a = V36.annOf(s, m.fixtureId); if (a) { a.locked = true; a.startAt = e.kickoffAt; ver = a.rev; } } catch { /* */ } }
  e.status = 'PUBLISHED_LOCKED'; e.publishedAt = now; e.lockedAt = now; e.lineupVersion = ver;
}
function catchUp(s: Save) { let i = 0; while (i++ < 14 && G.pendingUserDay(s) !== undefined && (G.pendingUserDay(s) as number) > Cal.calRead(s).day) { const r = Cal.advanceDay(s); if (!r.ok) break; } }
/** Saf olmayan tek ilerletme: yalnız KICKOFF sınırına kadar; bekleme süresi kariyere aktarılmaz. */
export function tick(s: Save, now = Date.now()): MEntry | null {
  const e = ensure(s, now); if (!e || e.status === 'IN_PROGRESS' || e.status === 'FINISHED' || e.status === 'READY_WAITING_USER') return e; const m = nextUserMatch(s); if (!m) return e;
  if (e.status === 'DRAFT' && now >= e.publishAt) publish(s, e, now);
  if ((e.status === 'PUBLISHED_LOCKED' || e.status === 'DRAFT') && now >= e.remindAt && now < e.kickoffAt && now - e.remindAt < 4 * min) { const club = s.club.name, o = oppName(s, m); NL.addEntry(s, { id: `mt10:${e.matchId}`, cat: 'match', icon: 'clock', tone: 'neu', key: 'match.t10', title: 'Maça 10 dakika kaldı!', body: `${m.isHome ? club : o} – ${m.isHome ? o : club} karşılaşması birazdan başlayacak. Takımını son kez kontrol et.`, go: 'prematch' }, now); }
  if (now >= e.kickoffAt && (e.status as MStatus) !== 'READY_WAITING_USER') { if (e.status === 'DRAFT') publish(s, e, now); catchUp(s); e.status = 'READY_WAITING_USER'; e.readyAt = now; }
  return e;
}
export interface MView { status: MStatus | 'NONE'; kickoffAt?: number; publishAt?: number; waitMs: number; locked: boolean; ready: boolean; canStart: boolean; published: boolean }
/** Salt okunur görünüm (UI sayacı yalnız bunu gösterir; saat motoru değildir). */
export function view(s: Save, now = Date.now()): MView {
  if (!on(s)) return { status: 'NONE', waitMs: 0, locked: false, ready: false, canStart: true, published: false };
  const m = nextUserMatch(s); const e = m ? st(s).md[keyOf(s, m.fixtureId)] : undefined; if (!e) return { status: 'NONE', waitMs: 0, locked: false, ready: false, canStart: true, published: false };
  const ready = e.status === 'READY_WAITING_USER' || ((e.status === 'DRAFT' || e.status === 'PUBLISHED_LOCKED') && now >= e.kickoffAt); const published = e.status !== 'DRAFT' || now >= e.publishAt;
  return { status: ready && e.status !== 'IN_PROGRESS' ? 'READY_WAITING_USER' : e.status, kickoffAt: e.kickoffAt, publishAt: e.publishAt, waitMs: Math.max(0, e.kickoffAt - now), locked: published && e.status !== 'FINISHED', ready, canStart: e.status === 'IN_PROGRESS' || ready, published };
}
/** Başlatma kapısı (MS.start tek giriş): erken başlatma reddedilir; ekran açma/bildirim/giriş başlatma sayılmaz. */
export function gate(s: Save, now = Date.now()): { ok: boolean; reason?: 'not_ready'; waitMs?: number; published?: boolean } {
  if (!on(s)) return { ok: true }; const e = tick(s, now); if (!e) return { ok: true }; if (e.status === 'IN_PROGRESS' || e.status === 'READY_WAITING_USER') return { ok: true }; return { ok: false, reason: 'not_ready', waitMs: Math.max(0, e.kickoffAt - now), published: e.status !== 'DRAFT' };
}
/** "Maç Tarihine Git" hakkı kullanıldığında: hazırlık/kickoff beklemesi atlanır (hak boşa gitmesin). Kadro bu anda açıklanıp kilitlenir; maç hemen başlatılabilir. Yalnız kişisel manuel kariyer; oynanmış/başlamış maça dokunmaz. */
export function skipWait(s: Save, now = Date.now()): boolean {
  if (!on(s)) return false; const e = ensure(s, now); if (!e || e.status === 'IN_PROGRESS' || e.status === 'FINISHED' || e.status === 'READY_WAITING_USER') return false;
  if (e.status === 'DRAFT') publish(s, e, now); catchUp(s); e.kickoffAt = Math.min(e.kickoffAt, now); e.publishAt = Math.min(e.publishAt, now); e.status = 'READY_WAITING_USER'; e.readyAt = now;
  NL.addEntry(s, { id: `mskip:${e.matchId}`, cat: 'match', icon: 'clock', tone: 'neu', key: 'match.skip', title: 'Maç Tarihine Git hakkı kullanıldı', body: 'Maç saati beklemesi atlandı; maç başlatılabilir. Kadro açıklandı ve kilitlendi.', go: 'prematch' }, now); return true;
}
/** Erken başlatma denemesi günlüğe yazılır (dakika başına bir kez). */
export function logBlocked(s: Save, waitMs: number, now = Date.now()) { NL.addEntry(s, { id: `mblk:${Math.floor(now / 60000)}`, cat: 'match', icon: 'clock', tone: 'neu', key: 'match.blocked', title: 'Maç henüz başlatılamıyor', body: `Maç saatine ${Math.ceil(waitMs / 60000)} dk var. Kadro açıklandı ve kilitli; maç saatinde “Maçı Başlat” açılır. İstersen “Beklemeyi atla” ile günlük hakkını kullanabilirsin.`, go: 'prematch' }, now); }
export function markStarted(s: Save, fid: string, now = Date.now()) { const e = st(s).md[keyOf(s, fid)]; if (e && e.status !== 'IN_PROGRESS' && e.status !== 'FINISHED') { e.status = 'IN_PROGRESS'; e.actualStartedAt = now; } }
export function markFinished(s: Save, fid: string, now = Date.now()) { const S = st(s); const e = S.md[keyOf(s, fid)]; if (e && e.status !== 'FINISHED') { e.status = 'FINISHED'; e.actualFinishedAt = now; } if (on(s) || e) S.lastFinishAt = now; }
export const isLocked = (s: Save) => { const v = view(s); return v.locked && (v.status === 'PUBLISHED_LOCKED' || v.status === 'READY_WAITING_USER'); };

/** Kilit zorlaması (UI dışı, tek nokta): kilitliyken ilk 11/yedek/diziliş değişikliği geri alınır. Oyuncu artık uygun değilse (sakat/satıldı/ceza) zorunlu düzeltmeye izin verilir. */
export function enforce(cur: Save, next: Save, now = Date.now()): boolean {
  if (!isLocked(cur)) return false; if (cur.lineupIds.length < 11 || new Set(cur.lineupIds).size < 11 || cur.lineupIds.some((id) => !cur.players.find((p) => p.id === id))) return false; /* eksik/geçersiz kadro kilitlenemez: tamamlanabilir */ const sig = (x: Save) => JSON.stringify([x.lineupIds, x.benchIds, x.formationId]); if (sig(cur) === sig(next)) return false;
  const ok = (id: string) => { const p = cur.players.find((q) => q.id === id); const n = next.players.find((q) => q.id === id); return !!p && !!n && !n.injury && n.suspension <= 0; }; if (![...cur.lineupIds, ...cur.benchIds].every(ok)) return false;
  next.lineupIds = cur.lineupIds.slice(); next.benchIds = cur.benchIds.slice(); next.formationId = cur.formationId; return true;
}
export const LOCK_MSG = 'Resmî kadro açıklandı. Artık oyuncu değişikliği yapılamaz.';

