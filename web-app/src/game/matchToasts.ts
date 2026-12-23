/** Maç bildirimleri (toast): gerçek maç motoru olaylarından türeyen, ekranı/odağı/tıklamayı engellemeyen kompakt kapsül.
 *  Saf olay→bildirim eşlemesi + tek-seferde-bir-bildirim kuyruğu. Sahte olay üretmez; aynı olay anahtarı iki kez gösterilmez. */
export type MKind = 'goal' | 'conceded' | 'yellow' | 'red' | 'offside' | 'varReview' | 'varDecision' | 'penalty' | 'injury' | 'sub' | 'halftime' | 'fulltime' | 'start' | 'secondHalf' | 'phase';
export type MNMode = 'detailed' | 'compact' | 'important' | 'strip' | 'off';
export const MN_MODES: MNMode[] = ['detailed', 'compact', 'important', 'strip', 'off'];
export interface SubInfo { side: 'home' | 'away'; outName: string; inName: string; outPid: string; inPid: string; reasonKey: string; injuryType?: string; subNo?: number; max?: number }
const RR: Record<string, [string, string]> = { secondYellow: ['İkinci sarı kart', 'Second yellow card'], dogso: ['Net gol şansını faulle engelleme', 'Denying a clear goal-scoring chance'], handgoal: ['Eliyle gole engel olma', 'Handball denying a goal'], dangerous: ['Tehlikeli müdahale', 'Dangerous tackle'], serious: ['Ağır faul', 'Serious foul play'], violent: ['Şiddet içeren hareket', 'Violent conduct'], unsporting: ['Sportmenlik dışı davranış', 'Unsporting behaviour'], abuse: ['Hakeme itiraz / hakaret', 'Abusive language to the referee'], fight: ['Kavga / tartışma', 'Fighting'] };
export const redText = (r: string, m: number, tr: boolean) => { const x = RR[r]; if (!x) return undefined; return `${x[tr ? 0 : 1]}${m > 0 ? (tr ? ` · ${m} maç ceza` : ` · ${m}-match ban`) : ''}`; };
export interface RawEv { sub?: SubInfo; oid?: string; pid?: string; until?: number; key: string; type: string; side: 'home' | 'away'; minute: number; extra?: number; playerName?: string; otherName?: string; data?: Record<string, any>; score?: [number, number] }
export interface Ctx { mySide: 'home' | 'away'; home: string; away: string; tr: boolean; clan?: boolean }
import { varView, type VarView } from './varView';
import { VC } from './varCfg';
export interface MToast { clan?: boolean; snd?: string; sub?: SubInfo; pid?: string; until?: number; m: number; vv?: VarView;  id: number; key: string; kind: MKind; min: string; who: string; label: string; extra?: string; score?: [number, number]; home: string; away: string; dur: number; big: boolean; at: number; rid?: string }

const IMPORTANT = new Set<MKind>(['start', 'secondHalf', 'phase', 'halftime', 'goal', 'conceded', 'red', 'penalty', 'varDecision', 'injury', 'fulltime']);
const COMPACT = new Set<MKind>([...IMPORTANT, 'yellow', 'varReview', 'halftime', 'sub']);
export function modeAllows(mode: MNMode, k: MKind): boolean { return mode === 'detailed' ? true : mode === 'compact' ? COMPACT.has(k) : mode === 'important' ? IMPORTANT.has(k) : false; }
export const durOf = (k: MKind): number => { const P = VC.cfg.pause; switch (k) { case 'start': return P.start; case 'secondHalf': return 2000; case 'penalty': return 2000; case 'phase': return 3000; case 'halftime': return P.halftime; case 'fulltime': return P.end; case 'varReview': return VC.cfg.reviewMs; case 'varDecision': return VC.cfg.decisionMs; case 'sub': return 4000; case 'yellow': case 'offside': return 2000; default: return 4000; } };

const SUBJ: Record<string, [string, string]> = { goal: ['Gol kontrolü', 'Goal check'], penalty: ['Penaltı kontrolü', 'Penalty check'], red: ['Kırmızı kart kontrolü', 'Red card check'], wrongPlayer: ['Yanlış oyuncu kontrolü', 'Mistaken identity'] };
const WHY: Record<string, [string, string]> = { offside: ['ofsayt', 'offside'], foul: ['faul', 'foul'], handball: ['el', 'handball'], clean: ['pozisyon temiz', 'clean'], not_serious_enough: ['kart sertliği yetersiz', 'not serious enough'], wrong_player: ['yanlış oyuncu', 'wrong player'] };
/** Motor olayı → bildirim (mod izin vermiyorsa veya bildirimlik değilse null). VAR iptalinde skor ASLA gösterilmez. */
export function toastFromEvent(e: RawEv, c: Ctx, mode: MNMode): Omit<MToast, 'id' | 'at'> | null {
  if (mode === 'off' || mode === 'strip') return null; const tr = c.tr, T = (a: string, b: string) => (tr ? a : b); const d = e.data || {};
  if ((e.type === 'varReview' || e.type === 'varDecision') && (!VC.cfg.enabled || VC.cfg.types[String(d.subject) as 'goal'] === false)) return null;
  const min = e.type === 'halftime' ? `45'` : e.type === 'fulltime' ? `90'` : `${e.minute}${e.extra ? '+' + e.extra : ''}'`; const who = e.playerName || '';
  let kind: MKind | null = null, label = '', extra: string | undefined, score: [number, number] | undefined, rid: string | undefined;
  switch (e.type) {
    case 'goal': case 'penaltyScored': kind = e.side === c.mySide ? 'goal' : 'conceded'; label = e.type === 'penaltyScored' ? T('PENALTIDAN GOL!', 'PENALTY GOAL!') : kind === 'goal' ? T('GOL', 'GOAL') : T('YENİLEN GOL', 'GOAL CONCEDED'); score = e.score; if (e.otherName || e.data?.assist) extra = T('Asist: ', 'Assist: ') + (e.otherName || ''); break;
    case 'penaltyAwarded': kind = 'penalty'; label = T('PENALTI!', 'PENALTY!'); extra = e.otherName ? T('Penaltıyı kullanacak oyuncu: ', 'Taker: ') + e.otherName : undefined; break; /* skor DEĞİŞMEZ: sonuç ayrı olay */
    case 'penaltyMissed': kind = 'penalty'; if (d.annulled) return null; label = d.outcome === 'post' ? T('PENALTI DİREKTEN DÖNDÜ!', 'PENALTY HIT THE POST!') : T('PENALTI KAÇTI!', 'PENALTY MISSED!'); extra = d.outcome === 'post' ? undefined : T('Top auta gitti.', 'The ball went wide.'); break;
    case 'penaltySaved': kind = 'penalty'; label = T('PENALTI KURTARILDI!', 'PENALTY SAVED!'); extra = T('Kaleci harika bir kurtarış yaptı.', 'What a save by the keeper.'); break;
    case 'yellow': kind = 'yellow'; label = T('SARI KART', 'YELLOW CARD'); break;
    case 'secondYellow': kind = 'red'; label = T('İKİNCİ SARI · KIRMIZI', 'SECOND YELLOW · RED'); extra = redText('secondYellow', 1, tr); break;
    case 'red': kind = 'red'; label = T('KIRMIZI KART', 'RED CARD'); extra = redText(String(d.redReason || ''), Number(d.matches) || 0, tr); break;
    case 'offside': kind = 'offside'; label = T('OFSAYT', 'OFFSIDE'); break;
    case 'varReview': kind = 'varReview'; label = T('VAR İNCELEMESİ', 'VAR REVIEW'); extra = (SUBJ[String(d.subject)] || ['', ''])[tr ? 0 : 1] || undefined; rid = String(d.reviewId || ''); break;
    case 'varDecision': { kind = 'varDecision'; rid = String(d.reviewId || ''); const over = d.status === 'overturned';
      label = over ? T('VAR KARARI · DEĞİŞTİ', 'VAR DECISION · OVERTURNED') : T('VAR KARARI · ONAYLANDI', 'VAR DECISION · CONFIRMED');
      extra = d.subject === 'goal' ? (over ? T('Gol iptal', 'Goal disallowed') : T('Gol geçerli', 'Goal stands')) : d.subject === 'penalty' ? (over ? T('Penaltı iptal', 'Penalty cancelled') : T('Penaltı geçerli', 'Penalty stands')) : d.subject === 'red' ? (over ? T('Kırmızı → sarı', 'Red → yellow') : T('Kırmızı geçerli', 'Red stands')) : undefined; if (mode === 'detailed' && d.reason && WHY[String(d.reason)]) extra = (extra ? extra + ' · ' : '') + WHY[String(d.reason)][tr ? 0 : 1]; break; } // skor yok: iptal edilen golde yanlış skor gösterilmez
    case 'goalDisallowed': if (d.var) return null; /* VAR varsa karar bildirimi zaten gösterir */ kind = 'offside'; label = T('GOL İPTAL', 'GOAL DISALLOWED'); extra = (WHY[String(d.reason)] || ['', ''])[tr ? 0 : 1] || undefined; break;
    case 'penaltyCancelled': return null;
    case 'injury': kind = 'injury'; label = T('SAKATLIK', 'INJURY'); break;
    case 'sub': kind = 'sub'; label = T('OYUNCU DEĞİŞİKLİĞİ', 'SUBSTITUTION'); extra = e.otherName ? `↔ ${e.otherName}` : undefined; if (!e.sub) return null; break; /* gerçekleşmiş değişiklik: motor olayı */
    case 'kickoff': if (e.minute === 0) { kind = 'start'; label = T('MAÇ BAŞLADI', 'KICK-OFF'); extra = T('İlk düdük çaldı!', 'The first whistle has gone!'); } else if (e.minute >= 45 && e.minute <= 46) { kind = 'secondHalf'; label = T('İKİNCİ YARI BAŞLADI', 'SECOND HALF STARTED'); extra = T('Karşılaşma yeniden başladı.', 'The match has restarted.'); } else return null; break;
    case 'halftime': kind = 'halftime'; label = T('DEVRE ARASI', 'HALF-TIME'); extra = T('İkinci yarıya', 'Second half in'); break;
    case 'fulltime': kind = 'fulltime'; label = T('MAÇ SONA ERDİ', 'FULL-TIME'); extra = e.score ? `${c.home} ${e.score[0]} – ${e.score[1]} ${c.away}` : undefined; break;
    case 'extraTime': kind = 'phase'; label = T('UZATMALAR BAŞLADI', 'EXTRA TIME STARTED'); break;
    case 'shootoutKick': if (!(d.round === 1 && d.attemptNo === 1)) return null; kind = 'phase'; label = T('PENALTI ATIŞLARI BAŞLADI', 'PENALTY SHOOTOUT'); break;
    default: return null;
  }
  if (!kind || !modeAllows(mode, kind)) return null; if (mode !== 'detailed') extra = ['varDecision', 'varReview', 'start', 'halftime', 'secondHalf', 'fulltime'].includes(kind) || (kind === 'penalty' && e.type !== 'penaltyAwarded') || e.type === 'penaltyAwarded' ? extra : undefined; // kompakt: tek satır; VAR kararının sonucu yine görünür
  const vv = (kind === 'varReview' || kind === 'varDecision') ? varView(e as any, tr) || undefined : undefined;
  if (vv && kind === 'varReview') { label = `VAR · ${min}`; extra = vv.title; } if (vv && kind === 'varDecision') { label = `VAR · ${vv.decision}`; extra = [vv.title, vv.reason].filter(Boolean).join(' · '); }
  const key2 = e.type === 'shootoutKick' ? `${e.key.split(':')[0]}:soStart` : e.key;
  const pid = ['yellow', 'secondYellow', 'red', 'injury', 'goal', 'penaltyScored', 'penaltyAwarded', 'penaltyMissed', 'penaltySaved'].includes(e.type) ? e.pid : undefined;
  return { snd: e.type, pid, until: e.until, m: e.minute, vv, key: key2, kind, min, who, label, extra, score, home: c.home, away: c.away, dur: durOf(kind), big: kind !== 'sub' && durOf(kind) >= 4000, rid, sub: kind === 'sub' ? e.sub : undefined };
}

// ---- kuyruk: aynı anda tek bildirim; kritik işlem (modal/onay) sırasında bekler; eski küçük olaylar atılır
let q: MToast[] = [], cur: MToast | null = null, leaving = false, seq = 0, ver = 0, timers: ReturnType<typeof setTimeout>[] = []; const seen = new Set<string>(), subs = new Set<() => void>();
const bump = () => { ver++; subs.forEach((f) => f()); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const current = () => cur; export const isLeaving = () => leaving; export const version = () => ver; export const queued = () => q.length;
export const EXIT_MS = 260, STALE_MS = 12_000, MAX_Q = 6;
/** Kritik işlem açık mı (satın alma/onay penceresi, .modal veya data-critical). Testte değiştirilebilir. */
export let isHeld = (): boolean => typeof document !== 'undefined' && !!document.querySelector('.modal,[data-critical="1"]');
export const setHeldProbe = (f: () => boolean) => { isHeld = f; };
export function reset() { ended = false; timers.forEach(clearTimeout); timers = []; q = []; cur = null; leaving = false; seen.clear(); bump(); }
/** Maç saati kaynakları (canlı motor / otomatik şerit): bildirim bu saatten 2 oyun dakikasından eskiyse canlı kuyruğa girmez (maç geçmişinde zaten saklıdır). */
const clocks: (() => number | undefined)[] = []; export const STALE_MIN = 2;
export const addClock = (f: () => number | undefined) => { if (!clocks.includes(f)) clocks.push(f); };
export const gameMinute = (): number | undefined => { for (const f of clocks) { const v = f(); if (typeof v === 'number') return v; } return undefined; };
const staleByClock = (t: { m: number; kind?: MKind }) => { const g = gameMinute(); return g !== undefined && t.m < g - STALE_MIN; };
/** Maç bitti bayrağı: düdükten sonra geç kalan küçük bildirimler (değişiklik, sarı kart vb.) gösterilmez; yeni maç başlayınca sıfırlanır. */
let ended = false; export const matchEnded = () => ended;
export function push(t: Omit<MToast, 'id' | 'at'>, now = Date.now()): boolean {
  if (t.kind === 'start') ended = false;
  if (ended && t.kind !== 'fulltime' && !t.big) return false;
  if (t.kind === 'fulltime') { ended = true; q = q.filter((x) => x.big && x.kind !== 'fulltime'); if (cur && !cur.big && cur.kind !== 'fulltime' && !leaving) { const cid = cur.id; leaving = true; bump(); timers.push(setTimeout(() => { if (cur?.id !== cid) return; cur = null; leaving = false; bump(); pump(); }, EXIT_MS)); } }
  if (seen.has(t.key)) return false; seen.add(t.key); if (staleByClock(t)) return false; if (seen.size > 600) { const it = seen.values().next().value as string; seen.delete(it); }
  if (q.length >= MAX_Q) { const i = q.findIndex((x) => !x.big); if (i >= 0) q.splice(i, 1); else if (!t.big) return false; else q.shift(); }
  const nt = { ...t, id: ++seq, at: now };
  if (t.big) { const i = q.findIndex((x) => !x.big); if (i >= 0) q.splice(i, 0, nt); else q.push(nt); /* önemli olay düşük öncelikliyi geçer */
    if (cur && !cur.big && !leaving) { const id = cur.id; leaving = true; bump(); timers.push(setTimeout(() => { if (cur?.id !== id) return; cur = null; leaving = false; bump(); pump(); }, EXIT_MS)); } }
  else q.push(nt);
  pump(); return true;
}
function pump() {
  if (cur) return; if (isHeld()) { timers.push(setTimeout(pump, 500)); return; }
  const now = Date.now(); let n: MToast | undefined; while ((n = q.shift())) { if ((ended && !n.big && n.kind !== 'fulltime') || staleByClock(n) || (!n.big && now - n.at > STALE_MS)) continue; break; } if (!n) return;
  cur = n; leaving = false; bump(); const id = n.id;
  timers.push(setTimeout(() => { if (cur?.id !== id) return; leaving = true; bump(); timers.push(setTimeout(() => { if (cur?.id !== id) return; cur = null; leaving = false; bump(); pump(); }, EXIT_MS)); }, n.dur));
}
/** Motor olay grubunu işler. mode 'off'/'strip' ise hiçbir şey gösterilmez (maç motoru etkilenmez). */
export function ingest(evs: RawEv[], c: Ctx, mode: MNMode) { for (const e of evs) { if (e.type !== 'halftime' && (e.minute > 45 || (e.type === 'kickoff' && e.minute === 45))) endHalftime(); const t = toastFromEvent(e, c, mode); if (t) push(c.clan ? { ...t, clan: true } : t); } }

/** V4.3.215: ikinci yarı başladıysa "DEVRE ARASI" ekranda da kuyrukta da kalmaz (x2/x4 hızda sabit süreli bildirim oyunun gerisinde kalıyordu). */
export function endHalftime() { q = q.filter((x) => x.kind !== 'halftime'); if (cur?.kind === 'halftime' && !leaving) dismissCurrent(); }
/** Geçerli bildirimi hemen kapat (kullanıcı dokundu). */
export function dismissCurrent() { if (!cur) return; const id = cur.id; leaving = true; bump(); timers.push(setTimeout(() => { if (cur?.id !== id) return; cur = null; leaving = false; bump(); pump(); }, EXIT_MS)); }
