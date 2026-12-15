// Süreli antrenman / dinlenme: iş kayıtları, tamamlanma (tek sefer), yorgunluk, bildirimler, otomatik teknik direktör yönetimi.
// Zaman kaynağı: tek yönlü saat (geri alınan telefon saati süreyi uzatmaz/dondurmaz). Sunucu otoritesi için ayrı not: oyun kaydı cihazdadır.
import { TC, mergeTrainCfg, T_AREAS, AREA_ATTRS, applySession, applyRest, effFatigue, fatLevel, genProgress, restEtaMin, type TArea, type Intensity, type AttrKey, type Player } from '@fi/shared';
import type { Save } from './state';
import * as KC from './coach';
import * as NL from './notifLog';
import * as IR from './injuryRt';
import * as V36 from './v36';
import { t } from '../i18n';

export interface TJob { id: string; pid: string; kind: 'train' | 'rest'; area?: TArea; attr?: AttrKey; intensity?: Intensity; startAt: number; endAt: number; auto?: 1; dur?: number; boost?: { at: number; skipMs: number; rewardId: string } }
export const jobs = (s: Save): TJob[] => ((s as any).tj ||= []) as TJob[];
const done = (s: Save): Record<string, 1> => ((s as any).tDone ||= {});
/** Tek yönlü saat: görülen en büyük zaman. */
export function clock(s: Save, now = Date.now()): number { const a = s as any; a.tClock = Math.max(a.tClock || 0, now); return a.tClock; }
/** V3.5: antrenmandaki oyuncu maça çıkamaz — tek uygunluk bayrağı (shared.isAvailable okur); her iş değişiminde işlerden yeniden türetilir. */
export function syncFlags(s: Save) { const busy = new Map(jobs(s).filter((j) => j.kind === 'train').map((j) => [j.pid, j.endAt] as const)); for (const p of s.players) { if (busy.has(p.id)) (p as any).trainBusy = busy.get(p.id); else if ((p as any).trainBusy) delete (p as any).trainBusy; } }
export const jobOf = (s: Save, pid: string) => jobs(s).find((j) => j.pid === pid);
export const leftMs = (j: TJob, now: number) => Math.max(0, j.endAt - now);
export const ctxOf = (s: Save) => ({ coachStars: ((KC.coachSt(s).cur as any)?.stars as number) || 0, facility: s.facilities.training || 0, staff: s.staff.fitness || 0 });
export type PStatus = { kind: 'training' | 'rest' | 'completed' | 'restAdvised' | 'injured' | 'idle'; left?: number };
export function statusOf(s: Save, p: Player, now = Date.now()): PStatus {
  const j = jobOf(s, p.id); if (p.injury) return { kind: 'injured' }; if (j) return { kind: j.kind === 'rest' ? 'rest' : 'training', left: leftMs(j, clock(s, now)) };
  const lt = (p as any).lastTrain; if (lt && now - lt.at < 3_600_000 && !lt.seen) return { kind: 'completed' };
  return effFatigue(p) >= 60 ? { kind: 'restAdvised' } : { kind: 'idle' };
}
export type StartErr = 'notfound' | 'injured' | 'busy' | 'suspended' | 'badArea' | 'full';
/** Eşzamanlı antrenman kapasitesi (0 = sınırsız; yönetim panelinden açılır). */
export const capacity = (s: Save) => (TC.cfg.capBase > 0 ? TC.cfg.capBase + TC.cfg.capPerLevel * (s.facilities.training || 0) : Infinity);
export const trainingCount = (s: Save) => jobs(s).filter((j) => j.kind === 'train').length;
export interface StartRes { started: string[]; rejected: { pid: string; err: StartErr }[]; risky: string[] }
let seq = 0;
const nid = (s: Save, now: number) => `T${now.toString(36)}${(seq++).toString(36)}${Math.floor(((s as any).tSeq = ((s as any).tSeq || 0) + 1))}`;
export function start(s: Save, pids: string[], area: TArea, attr: AttrKey | undefined, intensity: Intensity, now = Date.now(), auto = false): StartRes {
  const res: StartRes = { started: [], rejected: [], risky: [] }; const at = clock(s, now); if (!T_AREAS.includes(area)) { for (const pid of pids) res.rejected.push({ pid, err: 'badArea' }); return res; }
  for (const pid of pids) {
    const p = s.players.find((x) => x.id === pid); if (!p) { res.rejected.push({ pid, err: 'notfound' }); continue; }
    if (p.injury) { res.rejected.push({ pid, err: 'injured' }); continue; } if (jobOf(s, pid)) { res.rejected.push({ pid, err: 'busy' }); continue; }
    if ((area === 'keeper') !== (p.position === 'GK')) { res.rejected.push({ pid, err: 'badArea' }); continue; }
    if (trainingCount(s) >= capacity(s)) { res.rejected.push({ pid, err: 'full' }); continue; }
    const a = attr && AREA_ATTRS[area].includes(attr) ? attr : AREA_ATTRS[area][0]; if (fatLevel(effFatigue(p)) === 'exhausted') res.risky.push(pid);
    jobs(s).push({ id: nid(s, at), pid, kind: 'train', area, attr: a, intensity, startAt: at, endAt: at + TC.cfg.mins[intensity] * 60_000, dur: TC.cfg.mins[intensity] * 60_000, ...(auto ? { auto: 1 as const } : {}) }); res.started.push(pid);
  }
  syncFlags(s); return res;
}
export function startRest(s: Save, pids: string[], now = Date.now()): StartRes {
  const res: StartRes = { started: [], rejected: [], risky: [] }; const at = clock(s, now);
  for (const pid of pids) { const p = s.players.find((x) => x.id === pid); if (!p) { res.rejected.push({ pid, err: 'notfound' }); continue; } if (jobOf(s, pid)) { res.rejected.push({ pid, err: 'busy' }); continue; }
    jobs(s).push({ id: nid(s, at), pid, kind: 'rest', startAt: at, endAt: at + TC.cfg.restMin * 60_000 }); res.started.push(pid); }
  return res;
}
const relay = (k: any, key: string, params: Record<string, string | number>) => import('./push').then((m) => m.relayEvent(k, key, params)).catch(() => undefined);
const lang = (s: Save) => (s.lang === 'en' ? 'en' : 'tr');
/** Süresi dolan işleri BİR KEZ uygular (benzersiz iş kimliği); uygulama kapalıyken de bir sonraki açılışta tamamlanır. */
/** V3.8/7: antrenman sakatlığı ÇOK nadir (seans başına hafif %0.10 / normal %0.25 / yoğun %0.50); belirleyici (iş kimliğinden) olduğundan tekrar işlenince değişmez. Kaynak: TRAINING. */
export const TRAIN_INJ_RATE: Record<string, number> = { light: 0.0010, normal: 0.0025, intense: 0.0050 };
export const trainInjuryRoll = (jobId: string, pid: string, intensity: string): boolean => { let h = 2166136261; for (const c of `${jobId}|${pid}|${intensity}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296 < (TRAIN_INJ_RATE[intensity] ?? 0); };
export function tick(s: Save, now = Date.now()): number {
  const at = clock(s, now); const L = jobs(s); let n = 0; syncFlags(s); IR.sync(s, at); try { V36.sync(s); } catch { /* */ } const D = done(s); const tr = lang(s) === 'tr';
  for (const j of [...L]) {
    if (j.endAt > at) continue; L.splice(L.indexOf(j), 1); if (D[j.id]) continue; D[j.id] = 1; const p = s.players.find((x) => x.id === j.pid); if (!p) continue; n++;
    if (j.kind === 'rest') { const r = applyRest(p, ctxOf(s)); NL.addEntry(s, { id: `tr:${j.id}`, cat: 'training', icon: 'heart', tone: 'pos', title: tr ? 'DİNLENME TAMAMLANDI' : 'REST COMPLETE', body: `${p.name} · ${tr ? 'Kondisyon' : 'Fitness'} +${r.fitGain}`, go: 'training', params: { pid: p.id } }, at); continue; }
    const r = applySession(p, j.area!, j.attr, j.intensity!, ctxOf(s)); void relay('trainDone', `tr:${j.id}`, { name: p.name }); if (r.ovrTo > r.ovrFrom) void relay('genUp', `gen:${j.id}`, { name: `${p.name} · GEN ${r.ovrFrom} → ${r.ovrTo}` }); (p as any).lastTrain = { at, area: j.area, gains: r.gains, ovrFrom: r.ovrFrom, ovrTo: r.ovrTo, intensity: j.intensity, reason: r.reason, main: r.main, progress: r.progress };
    if (!p.injury && trainInjuryRoll(j.id, j.pid, String(j.intensity)) && IR.apply(s, p, { type: 'muscle', matches: 1, minutes: 120, kind: 'training' }, at)) { (p as any).injury.source = 'TRAINING'; NL.addEntry(s, { id: `trinj:${j.id}`, cat: 'training', icon: 'heart', tone: 'neg', title: tr ? 'ANTRENMAN SAKATLIĞI' : 'TRAINING INJURY', body: `${p.name} · ${tr ? 'hafif sakatlık' : 'minor injury'}`, go: 'training', params: { pid: p.id } }, at); }
    const g = r.gains.map((q) => `${t(`attr.${q.attr}`)} ${q.from} → ${q.to}`).join(', '); const first = r.gains[0];
    NL.addEntry(s, { id: `tr:${j.id}`, cat: 'training', icon: 'dumbbell', tone: 'neu', title: tr ? 'ANTRENMAN TAMAMLANDI' : 'TRAINING COMPLETE', body: `${p.name} · ${first ? `${t(`attr.${first.attr}`)} +1` : tr ? 'gelişim ilerledi' : 'progress made'}`, go: 'training', params: { pid: p.id } }, at);
    if (r.ovrTo > r.ovrFrom) { p.marketValue = Math.max(p.marketValue, Math.round(p.marketValue * (1 + 0.04 * (r.ovrTo - r.ovrFrom)))); NL.addEntry(s, { id: `gen:${j.id}`, cat: 'training', icon: 'star', tone: 'pos', title: tr ? 'GEN SEVİYESİ YÜKSELDİ' : 'OVR INCREASED', body: `${p.name} · GEN ${r.ovrFrom} → ${r.ovrTo}${g ? ` · ${g}` : ''}`, go: 'training', params: { pid: p.id } }, at); }
  }
  syncFlags(s); try { runPlans(s, now); } catch { /* */ } return n;
}
/** Maç oynayan oyuncuların devam eden işleri maç süresi kadar duraklatılır (ertelenir) ve maçtan sonra kaldığı yerden sürer. */
export function onMatchPlayed(s: Save, ids: Set<string>) { const ms = TC.cfg.matchPauseMin * 60_000; if (ms <= 0) return; for (const j of jobs(s)) if (ids.has(j.pid)) j.endAt += ms; }
export const resetSeen = (s: Save, pid: string) => { const p: any = s.players.find((x) => x.id === pid); if (p?.lastTrain) p.lastTrain.seen = 1; };
export const progressOf = (p: Player) => genProgress(p);
export const restEta = (p: Player) => restEtaMin(p);

// ---- otomatik teknik direktör antrenmanı (yetki verildiğinde) ----
export const AREA_BY_POS = (p: Player): TArea => { if (p.position === 'GK') return 'keeper'; if (['ST', 'CF', 'LW', 'RW', 'CAM'].includes(p.position)) return p.age <= 22 ? 'shoot' : 'shoot'; if (['CM', 'CDM', 'LM', 'RM'].includes(p.position)) return 'pass'; return 'defend'; };
/** Aşırı yormaz: yorgun → dinlendirir; sakat → dokunmaz; maçta oynama ihtimali yüksek (ilk 11) oyuncuya yalnız hafif; ücretli ürün/elmas HARCAMAZ. */
export function autoManage(s: Save, now = Date.now()): { trained: number; rested: number } {
  const out = { trained: 0, rested: 0 }; const at = clock(s, now); const day = Math.floor(at / 86_400_000); const a = s as any; a.tAuto ||= {}; const xi = new Set(s.lineupIds);
  for (const p of s.players) {
    if (p.injury || jobOf(s, p.id)) continue; const ent = (a.tAuto[p.id] ||= { day, n: 0 }); if (ent.day !== day) { ent.day = day; ent.n = 0; } if (ent.n >= TC.cfg.autoMaxPerDay) continue;
    const f = effFatigue(p);
    if (f >= 45 || p.fitness < 55) { startRest(s, [p.id], at); ent.n++; out.rested++; continue; }
    const intensity: Intensity = xi.has(p.id) ? 'light' : p.age <= 23 && f < 25 ? 'normal' : p.age >= 31 || f >= 30 ? 'light' : 'normal';
    const area = AREA_BY_POS(p); const keys = AREA_ATTRS[area]; const weakest = [...keys].sort((x, y) => p.attrs[x] - p.attrs[y])[0];
    const r = start(s, [p.id], area, weakest, intensity, at, true); if (r.started.length) { ent.n++; out.trained++; }
  }
  return out;
}

export async function syncTrainCfg() { try { const { api } = await import('./online'); const r = await api('GET', '/api/train/config'); if (r.ok && r.data?.cfg) TC.cfg = mergeTrainCfg(r.data.cfg); } catch { /* çevrimdışı: varsayılan */ } }

// ---- V3.5: reklamla yarılama, iptal (tam sıfırlama), maç çakışması ----
const adUsed = (s: Save): Record<string, string> => ((s as any).tAds ||= {});
export type BoostErr = 'nojob' | 'rest' | 'used' | 'reward' | 'done' | 'unverified';
/** Kalan süreyi %50 azaltır: yalnız doğrulanmış ödül, antrenman başına bir kez; aynı ödül kimliği iki kez işlenmez. */
export function halveWithAd(s: Save, pid: string, rewardId: string, verified: boolean, now = Date.now()): { ok: true; saved: number; endAt: number } | { ok: false; err: BoostErr } {
  const j = jobOf(s, pid); if (!j || j.kind !== 'train') return { ok: false, err: 'nojob' }; if (!verified) return { ok: false, err: 'unverified' }; const A = adUsed(s); if (A[rewardId]) return { ok: false, err: 'reward' };
  if (j.boost) return { ok: false, err: 'used' }; const at = clock(s, now); if (j.endAt <= at) return { ok: false, err: 'done' };
  const left = j.endAt - at; const skip = Math.floor(left / 2); j.endAt = at + (left - skip); j.boost = { at, skipMs: skip, rewardId }; A[rewardId] = j.id; return { ok: true, saved: skip, endAt: j.endAt };
}
/** Gerçekten çalışılan oran (reklamla atlanan süre sayılmaz). */
export function workedFraction(j: TJob, at: number): number { const dur = j.dur || Math.max(1, j.endAt - j.startAt + (j.boost?.skipMs || 0)); return Math.min(1, Math.max(0, (at - j.startAt) / dur)); }
/** İptal: GEN/özellik/XP YOK, gelişim ve reklam avantajı sıfır; yorgunluk yalnız gerçekten çalışılan oranla orantılı eklenir (tek sefer). */
export function cancel(s: Save, pid: string, now = Date.now()): { ok: boolean; err?: string; fatigueAdded?: number; frac?: number } {
  const j = jobOf(s, pid); if (!j || j.kind !== 'train') return { ok: false, err: 'nojob' }; const at = clock(s, now); const L = jobs(s);
  if (j.endAt <= at) { tick(s, now); return { ok: false, err: 'done' }; }
  const p = s.players.find((x) => x.id === pid); const frac = workedFraction(j, at); let add = 0;
  if (p) { const full = TC.cfg.fatigueUp[j.intensity!] || 0; add = Math.round(full * frac * 10) / 10; p.fatigue = Math.min(100, ((p as any).fatigue ?? 0) + add); p.fitness = Math.max(0, p.fitness - Math.round((TC.cfg.fitLoss[j.intensity!] || 0) * frac * 10) / 10); }
  L.splice(L.indexOf(j), 1); done(s)[j.id] = 1; ((s as any).tCancel ||= {})[j.id] = at; syncFlags(s); return { ok: true, fatigueAdded: add, frac };
}
/** Antrenmandaki oyuncunun maç başlangıcına göre durumu: bitiş > maç başlangıcı ise çakışır. */
export function conflicts(s: Save, nextStartMs: number | null, pids?: string[]): { pid: string; endAt: number }[] { if (nextStartMs == null) return []; return jobs(s).filter((j) => j.kind === 'train' && (!pids || pids.includes(j.pid)) && j.endAt > nextStartMs).map((j) => ({ pid: j.pid, endAt: j.endAt })); }
export const busyIds = (s: Save) => new Set(jobs(s).filter((j) => j.kind === 'train').map((j) => j.pid));

// ===== V4.0.2: Akıllı toplu antrenman (mevki ihtiyacına göre öneri, uygunluk, maç sonrası plan) =====
export const ATTR_AREA: Record<string, TArea> = (() => { const o: Record<string, TArea> = {}; for (const a of T_AREAS) for (const k of AREA_ATTRS[a]) o[k] = a; return o; })();
/** Mevkiye göre anahtar özellikler (yalnız motorda GERÇEKTEN var olanlar; orta açma/kafa vuruşu motorda yok → çıkarıldı, yakın karşılıklar düşük ağırlıkla). */
const POS_W: Record<string, [AttrKey, number][]> = {
  GK: [['reflexes', 1], ['handling', 1], ['diving', 0.95], ['gkPositioning', 0.95]],
  CB: [['marking', 1], ['tackling', 1], ['positioning', 0.9], ['strength', 0.8]],
  LB: [['pace', 1], ['stamina', 0.9], ['tackling', 0.9], ['longPass', 0.6]], RB: [['pace', 1], ['stamina', 0.9], ['tackling', 0.9], ['longPass', 0.6]],
  LWB: [['pace', 1], ['stamina', 0.95], ['tackling', 0.8], ['longPass', 0.6]], RWB: [['pace', 1], ['stamina', 0.95], ['tackling', 0.8], ['longPass', 0.6]],
  CDM: [['tackling', 1], ['shortPass', 0.95], ['positioning', 0.9], ['stamina', 0.85]],
  CM: [['shortPass', 1], ['vision', 0.95], ['ballControl', 0.9], ['stamina', 0.7]], CAM: [['vision', 1], ['shortPass', 0.95], ['ballControl', 0.9], ['finishing', 0.6]],
  LM: [['pace', 0.95], ['dribbling', 0.95], ['shortPass', 0.85], ['ballControl', 0.8]], RM: [['pace', 0.95], ['dribbling', 0.95], ['shortPass', 0.85], ['ballControl', 0.8]],
  LW: [['pace', 1], ['dribbling', 1], ['ballControl', 0.9], ['longPass', 0.6]], RW: [['pace', 1], ['dribbling', 1], ['ballControl', 0.9], ['longPass', 0.6]],
  CF: [['finishing', 1], ['shotPower', 0.9], ['ballControl', 0.8], ['acceleration', 0.7]], ST: [['finishing', 1], ['shotPower', 0.9], ['longShots', 0.55], ['acceleration', 0.7]],
};
export interface Rec { area: TArea; attr: AttrKey; why: string; capped: boolean }
/** Oyuncunun mevkisine uygun, motorda desteklenen özellikler (manuel seçimde sunulur). */
export const allowedAttrs = (p: Player): { area: TArea; attr: AttrKey }[] => (POS_W[p.position] || POS_W.CM).filter(([k]) => p.attrs[k] != null).map(([k]) => ({ area: ATTR_AREA[k], attr: k }));
/** Gerçek veriden öneri: ağırlıklı ihtiyaç = ağırlık × (hedef − değer); hedef = potansiyel (genç) ya da GEN. Rastgelelik yok, aynı veriye aynı sonuç. */
export function recommend(p: Player): Rec {
  const list = allowedAttrs(p); const cap = p.ovr >= p.potential; const target = Math.max(p.potential, p.ovr, 60);
  const scored = list.map((e) => ({ e, sc: (POS_W[p.position] || POS_W.CM).find(([k]) => k === e.attr)![1] * Math.max(1, target - p.attrs[e.attr]) + (p.age >= 31 && (e.attr === 'stamina' || e.attr === 'strength') ? 1.5 : 0) })).sort((a, b) => b.sc - a.sc || a.e.attr.localeCompare(b.e.attr));
  const top = scored[0]?.e || { area: TR_FALLBACK(p), attr: AREA_ATTRS[TR_FALLBACK(p)][0] }; const lowest = [...list].sort((a, b) => p.attrs[a.attr] - p.attrs[b.attr])[0]; const v = p.attrs[top.attr];
  const why = cap ? 'Potansiyel sınırında: yalnız özellik ilerlemesi sınırlı' : top.attr === lowest?.attr ? 'Mevkiye uygun en düşük özellik' : v < p.ovr - 8 ? `Mevki için kritik özellik, GEN'in ${p.ovr - v} puan altında` : p.age >= 31 ? 'Yaşa göre formu koruyan özellik' : 'Mevki ihtiyacına en uygun özellik';
  return { area: top.area, attr: top.attr, why, capped: cap };
}
const TR_FALLBACK = (p: Player): TArea => (p.position === 'GK' ? 'keeper' : 'pass');
export interface Elig { ok: boolean; why?: string; left?: number; blocked?: 'lock' | 'live' }
/** Tek oyuncu için antrenman uygunluğu. Kilitli maç kadrosu + bitiş maçtan sonra ise ENGEL (uyarı geçersiz kılamaz). */
export function eligibility(s: Save, p: Player, o: { now?: number; endAt?: number; kickoffAt?: number; locked?: boolean; live?: boolean; squad?: boolean } = {}): Elig {
  const now = o.now ?? Date.now(), tr = lang(s) === 'tr'; const j = jobOf(s, p.id);
  if (p.injury) return { ok: false, why: tr ? 'Sakat' : 'Injured' };
  if (j) return { ok: false, why: j.kind === 'rest' ? (tr ? 'Dinlenmede' : 'Resting') : (tr ? 'Zaten antrenmanda' : 'Already training'), left: Math.max(0, j.endAt - clock(s, now)) };
  if (o.live && o.squad) return { ok: false, why: tr ? 'Canlı maçta' : 'In live match', blocked: 'live' };
  if (fatLevel(effFatigue(p)) === 'exhausted') return { ok: false, why: tr ? 'Aşırı yorgun: önce dinlendir' : 'Exhausted: rest first' };
  if (o.locked && o.squad && o.kickoffAt && o.endAt && o.endAt > o.kickoffAt) return { ok: false, why: tr ? 'Kadro kilitli: antrenman maçtan sonra biter' : 'Lineup locked: ends after kickoff', blocked: 'lock' };
  return { ok: true };
}
// ---- Maç sonrasına planlama (yerel; plan yalnız taslaktır, maç oynandığında uygunluk yeniden doğrulanır) ----
export interface TPlan { id: string; fixtureId: string; pids: string[]; picks: Record<string, { area: TArea; attr: AttrKey }>; inten: Intensity; status: 'pending' | 'started' | 'partial' | 'cancelled' | 'invalid'; at: number; ran?: number; started?: number; skipped?: { pid: string; why: string }[] }
export const plans = (s: Save): TPlan[] => ((s as any).tplans ||= []) as TPlan[];
export function schedulePlan(s: Save, fixtureId: string, pids: string[], picks: TPlan['picks'], inten: Intensity, now = Date.now()): TPlan | null {
  if (!pids.length || plans(s).some((x) => x.status === 'pending' && x.fixtureId === fixtureId && x.inten === inten && x.pids.join() === pids.join())) return null;
  const pl: TPlan = { id: `pl_${fixtureId}_${now.toString(36)}`, fixtureId, pids: [...pids], picks, inten, status: 'pending', at: now }; plans(s).push(pl); return pl;
}
export function cancelPlan(s: Save, id: string): boolean { const x = plans(s).find((q) => q.id === id); if (!x || x.status !== 'pending') return false; x.status = 'cancelled'; return true; }
export function runPlans(s: Save, now = Date.now()) {
  for (const pl of plans(s)) { if (pl.status !== 'pending') continue; const f = (s.fixtures || []).find((q: any) => q.id === pl.fixtureId); if (!f) { pl.status = 'invalid'; continue; } if (!(f as any).played) continue;
    const skipped: { pid: string; why: string }[] = []; let ok = 0;
    for (const pid of pl.pids) { const p = s.players.find((x) => x.id === pid); if (!p) { skipped.push({ pid, why: 'Kulüpte değil' }); continue; } const e = eligibility(s, p, { now }); if (!e.ok) { skipped.push({ pid, why: e.why || '' }); continue; } const pk = pl.picks[pid] || { area: recommend(p).area, attr: recommend(p).attr }; const r = start(s, [pid], pk.area, pk.attr, pl.inten, now); if (r.started.length) ok++; else skipped.push({ pid, why: r.rejected[0]?.err || '' }); }
    pl.ran = now; pl.started = ok; pl.skipped = skipped; pl.status = ok === 0 ? 'invalid' : skipped.length ? 'partial' : 'started'; }
}
