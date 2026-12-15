/** V3.4: Maç hazırlık kontrol listesi, gözlemci araştırması, takım antrenman kampı ve merkezi işlem listesi.
 *  Tek veri kaynağı: kayıttaki `v34` alanı (eski kayıtlarda yoksa güvenli varsayılan). Yeni zamanlayıcı yok: süreler gerçek duvar saatine (tClock ile geri alınmaya karşı korunmuş) bağlı; ekran yalnız gösterir. */
import type { Save } from './state';
import { ECO } from './ecoCfg';
import { MY_ID, myFixture } from './state';
import * as G from './state';
import * as C from './club';
import * as WM from './worldmkt';
import * as TW from './transferWindow';
import * as TR from './train';
import * as MS from './matchservice';
import * as Cups from './cups';
import { addEntry } from './notifLog';
import { posGroup } from '@fi/shared';
import type { Player } from '@fi/shared';

/** Başlangıç ayarları (tek yerde; kayıt içindeki `v34.cfg` ile geçersiz kılınabilir — sunucu/admin bağlantısı yok, bkz. rapor). */
export const CFG = {
  scout: { baseMin: 15, minMin: 10, fee: 1000, maxResults: 5, minResults: 3, cancelRefundPct: 0 },
  camp: { light: { min: 5, fee: 5000, boost: 1 }, pro: { min: 10, fee: 15000, boost: 2 }, elite: { min: 15, fee: 30000, boost: 3 } } as Record<CampLevel, { min: number; fee: number; boost: number }>,
};
export type CampLevel = 'light' | 'pro' | 'elite';
export interface Crit { pos: string; minAge: number; maxAge: number; minOvr: number; maxOvr: number; minPot: number; maxBudget: number; country: string }
export interface ScoutJob { id: string; startAt: number; endAt: number; crit: Crit; fee: number; state: 'active' | 'done' | 'cancelled'; found: string[]; notified?: boolean; note?: string; ad?: { used: number; at: number; before: number; after: number; pct: number; src: 'server' | 'local'; tx: string } }
export interface Camp { id: string; level: CampLevel; fid: string; startAt: number; endAt: number; fee: number; state: 'active' | 'done' | 'applied' | 'void'; notified?: boolean; reason?: string }
export interface V34 { oppSeen: Record<string, boolean>; scout?: ScoutJob; scoutHist: ScoutJob[]; camps: Camp[]; seq: number; cardView?: 'ovr' | 'age' | 'fit' | 'goals' | 'value' }
export const v34 = (s: Save): V34 => { const a = s as any; return (a.v34 ||= { oppSeen: {}, scoutHist: [], camps: [], seq: 0 }) as V34; };
export const now = (s: Save, t = Date.now()) => TR.clock(s, t);
const nid = (s: Save, p: string) => `${p}${++v34(s).seq}-${s.season}-${s.round}`;

/* ------------------------------ Maç hazırlığı ------------------------------ */
export interface PrepItem { id: string; tr: string; en: string; done: boolean; applicable: boolean; go: string; params?: any; detail: string; mandatory?: boolean }
export function targetMatch(s: Save, fid?: string): { id: string; home: string; away: string } | undefined {
  if (fid) { const f = s.fixtures.find((x) => x.id === fid); if (f) return f as any; }
  return myFixture(s) as any;
}
export function prepList(s: Save, fid?: string, fx?: { id: string; home: string; away: string }): { fid: string; items: PrepItem[]; pct: number; applicable: number; done: number; canStart: boolean; block: string[] } {
  const f = fx || targetMatch(s, fid); const id = f?.id || ''; const xi = s.lineupIds.map((x) => s.players.find((p) => p.id === x)).filter(Boolean) as Player[]; const bench = s.benchIds.map((x) => s.players.find((p) => p.id === x)).filter(Boolean) as Player[];
  const bad = xi.filter((p) => p.injury || p.suspension > 0); const gk = xi.filter((p) => p.position === 'GK').length;
  const validXI = xi.length === 11 && gk === 1; const benchOk = bench.filter((p) => !p.injury && !(p.suspension > 0)).length >= 5; const avgFit = xi.length ? Math.round(xi.reduce((a, p) => a + p.fitness, 0) / xi.length) : 0;
  const sp = s.setPieces || {}; const spIds = Object.values(sp).filter(Boolean) as string[]; const spOk = spIds.length > 0 && spIds.every((x) => s.lineupIds.includes(x));
  const items: PrepItem[] = [
    { id: 'xi', tr: 'Geçerli ilk 11', en: 'Valid starting XI', done: validXI, applicable: true, go: 'team', detail: validXI ? '11 oyuncu, 1 kaleci' : `${xi.length} oyuncu, ${gk} kaleci`, mandatory: true },
    { id: 'avail', tr: 'Sakat / cezalı yok', en: 'No injured / suspended', done: bad.length === 0, applicable: true, go: 'team', detail: bad.length ? bad.map((p) => p.name).slice(0, 3).join(', ') : 'İlk 11 uygun', mandatory: true },
    { id: 'tactic', tr: 'Diziliş ve taktik', en: 'Formation & tactics', done: !!s.formationId && xi.length === 11, applicable: true, go: 'tactics', detail: s.formationId || '—' },
    { id: 'bench', tr: 'Uygun yedekler (5+)', en: 'Fit bench (5+)', done: benchOk, applicable: true, go: 'team', detail: `${bench.filter((p) => !p.injury && !(p.suspension > 0)).length} uygun yedek` },
    { id: 'fit', tr: 'Kondisyon (ort. %70+)', en: 'Fitness (avg 70%+)', done: avgFit >= 70, applicable: xi.length > 0, go: 'fitness', detail: `Ortalama %${avgFit}` },
    { id: 'opp', tr: 'Rakip analizi', en: 'Opponent analysis', done: !!v34(s).oppSeen[id], applicable: !!f, go: 'oppAnalysis', params: f ? { opp: f.home === MY_ID ? f.away : f.home, fid: id } : undefined, detail: v34(s).oppSeen[id] ? 'İncelendi' : 'Henüz incelenmedi' },
    { id: 'sp', tr: 'Duran top uzmanları', en: 'Set-piece takers', done: spOk, applicable: true, go: 'specialists', detail: spOk ? `${spIds.length} görev atanmış` : 'Atama yok / sahada olmayan var' },
  ];
  const ap = items.filter((i) => i.applicable); const dn = ap.filter((i) => i.done); const block = items.filter((i) => i.mandatory && !i.done).map((i) => i.id);
  return { fid: id, items, pct: ap.length ? Math.round((dn.length / ap.length) * 100) : 0, applicable: ap.length, done: dn.length, canStart: block.length === 0, block };
}
export function markOppSeen(s: Save, fid: string) { v34(s).oppSeen[fid] = true; }
export function pruneOpp(s: Save) { const ids = new Set(s.fixtures.filter((f) => !f.played).map((f) => f.id)); const o = v34(s).oppSeen; for (const k of Object.keys(o)) if (!ids.has(k)) delete o[k]; }

/* ------------------------------ Gözlemci ------------------------------ */
export const scoutLevel = (s: Save) => Math.max(0, Math.min(5, Number((s.staff as any)?.scout || 0) + Number((s.facilities as any)?.scout || 0) * 0)); 
export const scoutMinutes = (s: Save) => Math.max(CFG.scout.minMin, CFG.scout.baseMin - Math.floor(scoutLevel(s) * 1)); // yüksek seviye süreyi kısaltır
export const DEFAULT_CRIT: Crit = { pos: '', minAge: 16, maxAge: 40, minOvr: 0, maxOvr: 99, minPot: 0, maxBudget: 1e12, country: '' };
export function scoutStart(s: Save, crit: Crit, t = Date.now()): { ok: boolean; err?: string } {
  const v = v34(s); if (v.scout && v.scout.state === 'active') return { ok: false, err: 'scout.busy' };
  if (s.money < CFG.scout.fee) return { ok: false, err: 'transfer.noMoney' };
  const at = now(s, t); const id = nid(s, 'sc'); if (!C.book(s, { cat: 'other', amt: -CFG.scout.fee, key: `scout:${id}`, note: 'scout' })) return { ok: false, err: 'common.error' };
  const job: ScoutJob = { id, startAt: at, endAt: at + scoutMinutes(s) * 60_000, crit, fee: CFG.scout.fee, state: 'active', found: [] }; v.scout = job; return { ok: true };
}
/** Gözlemci reklam hızlandırma: reklam DOĞRULANDIKTAN sonra çağrılır. Kalan sürenin %X'i kısalır; araştırma başına hak sayısı ve günlük sınır uygulanır. */
export function scoutAdCheck(s: Save, t = Date.now()): { ok: boolean; err?: string; left?: number; after?: number; pct?: number } {
  const j = v34(s).scout; if (!j || j.state !== 'active') return { ok: false, err: 'no_job' }; if (!ECO.obs.adEnabled) return { ok: false, err: 'ad_disabled' };
  if ((j.ad?.used || 0) >= ECO.obs.adsPerResearch) return { ok: false, err: 'ad_used' }; const at = now(s, t); const left = Math.max(0, j.endAt - at); if (left < ECO.obs.minRemainingSec * 1000) return { ok: false, err: 'too_short', left };
  const d: any = v34(s); const key = new Date(at).toISOString().slice(0, 10); if (d.adDay?.key === key && d.adDay.n >= ECO.obs.dailyAdLimit) return { ok: false, err: 'daily_limit' };
  const pct = ECO.obs.adReducePct; return { ok: true, left, pct, after: Math.round(left * (1 - pct / 100)) };
}
export function scoutAdApply(s: Save, tx: string, t = Date.now(), serverLeftMs?: number): { ok: boolean; err?: string; before?: number; after?: number; replay?: boolean } {
  const j = v34(s).scout; if (j?.ad?.tx === tx) return { ok: true, replay: true, before: j.ad.before, after: j.ad.after }; // aynı reklam olayı ikinci kez uygulanmaz
  const c = scoutAdCheck(s, t); if (!c.ok || !j) return { ok: false, err: c.err }; const at = now(s, t); const after = serverLeftMs != null ? Math.min(serverLeftMs, c.after!) : c.after!;
  j.endAt = at + after; j.ad = { used: (j.ad?.used || 0) + 1, at, before: c.left!, after, pct: c.pct!, src: serverLeftMs != null ? 'server' : 'local', tx };
  const d: any = v34(s); const key = new Date(at).toISOString().slice(0, 10); d.adDay = { key, n: (d.adDay?.key === key ? d.adDay.n : 0) + 1 }; return { ok: true, before: c.left, after };
}
export function scoutCancel(s: Save): { ok: boolean } { const v = v34(s); const j = v.scout; if (!j || j.state !== 'active') return { ok: false }; j.state = 'cancelled'; j.note = 'Ücret iade edilmez'; v.scoutHist.unshift(j); v.scoutHist = v.scoutHist.slice(0, 10); v.scout = undefined; return { ok: true }; }
function rng(seed: string) { let h = 2166136261 >>> 0; for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return (h >>> 0) / 4294967296; }; }
/** Süre dolunca sonucu BİR kez üretir (iş kimliğinden tohumlu → yeniden girişte değişmez). Aday yoksa boş liste. */
function scoutFinish(s: Save, j: ScoutJob) {
  const c = j.crit; const pool = WM.search(s, { limit: 4000 }).filter((r) => r.club !== MY_ID && r.p && (!c.pos || posGroup(r.p.position) === c.pos || r.p.position === c.pos) && r.p.age >= c.minAge && r.p.age <= c.maxAge && r.p.ovr >= c.minOvr && r.p.ovr <= c.maxOvr && r.p.potential >= c.minPot && r.p.marketValue <= c.maxBudget && (!c.country || r.p.nationality === c.country));
  const r = rng(`${j.id}:${s.season}:${s.username}`); const arr = pool.slice(); for (let i = arr.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [arr[i], arr[k]] = [arr[k], arr[i]]; }
  const n = Math.min(CFG.scout.maxResults, Math.max(CFG.scout.minResults, CFG.scout.minResults + Math.floor(scoutLevel(s) / 2)));
  j.found = arr.slice(0, n).map((x) => x.p.id); j.state = 'done'; if (!j.found.length) j.note = 'Kriterlere uygun aday bulunamadı';
}
/** Bir bakışta güncel uygunluk: hâlâ başka kulüpte/serbest ve benim değil. */
export const candidate = (s: Save, id: string) => { const p = WM.playerOf(s, id); const own = WM.ownerOf(s, id); if (!p) return null; return { p, own, available: own !== MY_ID && own !== undefined, price: Math.round(p.marketValue) }; };

/* ------------------------------ Kamp ------------------------------ */
export const campOf = (s: Save, fid?: string) => v34(s).camps.find((c) => (c.state === 'active' || c.state === 'done') && (!fid || c.fid === fid));
export function campStart(s: Save, level: CampLevel, t = Date.now()): { ok: boolean; err?: string } {
  const f = myFixture(s); if (!f) return { ok: false, err: 'camp.noMatch' }; if (MS.isActive()) return { ok: false, err: 'camp.matchLive' };
  const v = v34(s); if (v.camps.some((c) => c.fid === f.id && (c.state === 'active' || c.state === 'done'))) return { ok: false, err: 'camp.exists' }; if (v.camps.some((c) => c.state === 'active')) return { ok: false, err: 'camp.busy' };
  const cf = CFG.camp[level]; if (s.money < cf.fee) return { ok: false, err: 'transfer.noMoney' };
  const at = now(s, t); const id = nid(s, 'cp'); if (!C.book(s, { cat: 'other', amt: -cf.fee, key: `camp:${id}`, note: 'camp' })) return { ok: false, err: 'common.error' };
  v.camps.unshift({ id, level, fid: f.id, startAt: at, endAt: at + cf.min * 60_000, fee: cf.fee, state: 'active' }); v.camps = v.camps.slice(0, 20); return { ok: true };
}
/** Maç başlarken çağrılır: bitmiş kamp etkisi BİR kez uygulanır; bitmemişse etkisiz kalır (maç gecikmez). */
export function applyCamp(s: Save, fid: string, t = Date.now()) {
  const v = v34(s); const c = v.camps.find((x) => x.fid === fid && (x.state === 'active' || x.state === 'done')); if (!c) return; tick(s, t);
  if (c.state === 'done') { const b = CFG.camp[c.level].boost; s.morale = Math.min(100, s.morale + b); s.chemistry = Math.min(100, s.chemistry + b); c.state = 'applied'; }
  else { c.state = 'void'; c.reason = 'Maç başladığında kamp tamamlanmamıştı; etki uygulanmadı'; }
}

/* ------------------------------ Tick ------------------------------ */
/** Süre dolan gözlemci/kamp işlerini bir kez tamamlar; değişiklik sayısını döndürür. Bildirim çağıran tarafta (tek sefer: notified). */
export function tick(s: Save, t = Date.now()): { scout: boolean; camp: boolean } {
  const out = { scout: false, camp: false }; const at = now(s, t); const v = v34(s);
  if (v.scout && v.scout.state === 'active' && at >= v.scout.endAt) { scoutFinish(s, v.scout); out.scout = true; addEntry(s, { id: `scout-done:${v.scout.id}`, cat: 'transfer', icon: 'search', tone: 'pos', title: 'Gözlemci raporu hazır', body: v.scout.found.length ? `${v.scout.found.length} aday bulundu` : 'Kriterlere uygun aday bulunamadı', go: 'scout' } as any, t); }
  for (const c of v.camps) if (c.state === 'active' && at >= c.endAt) { c.state = 'done'; out.camp = true; addEntry(s, { id: `camp-done:${c.id}`, cat: 'training', icon: 'dumbbell', tone: 'pos', title: 'Antrenman kampı tamamlandı', body: 'Etki hedef maçta uygulanacak', go: 'training' } as any, t); }
  for (const c of v.camps) if (c.state === 'active' || c.state === 'done') { const open = s.fixtures.some((f) => f.id === c.fid && !f.played) || (() => { const cf = Cups.findFix(s, c.fid); return !!cf && !cf.f.played; })(); if (!open) { c.state = 'void'; c.reason = 'Hedef maç oynandı veya kalktı'; } }
  return out;
}

/* ------------------------------ Merkezi işlem listesi ------------------------------ */
export interface Proc { key: string; kind: 'match' | 'live' | 'train' | 'rest' | 'scout' | 'camp'; tr: string; en: string; target: string; endAt?: number; startAt?: number; state: 'active' | 'done' | 'waiting'; go: string; params?: any }
/** Mevcut servislerin otoriter durumundan okunur; hiçbir şey ikinci kez sayılmaz. */
export function processes(s: Save, t = Date.now()): Proc[] {
  const out: Proc[] = []; const at = now(s, t); const f = myFixture(s); const live = MS.get();
  if (live && !live.finished) out.push({ key: `live:${live.id}`, kind: 'live', tr: 'Aktif maç', en: 'Live match', target: (() => { const lf = MS.fixtureOf(s, live.fixtureId)?.fx; return lf ? `${G.clubDef(s, lf.home).short} – ${G.clubDef(s, lf.away).short}` : ''; })(), state: 'active', go: 'live', params: { fixtureId: live.fixtureId } });
  if (f && !(live && live.fixtureId === f.id) && s.nextMatchAt) out.push({ key: `match:${f.id}`, kind: 'match', tr: 'Sonraki maç', en: 'Next match', target: `${G.clubDef(s, f.home).short} – ${G.clubDef(s, f.away).short}`, endAt: s.nextMatchAt, state: s.nextMatchAt <= t ? 'waiting' : 'active', go: 'prematch' });
  for (const j of TR.jobs(s)) { const p = s.players.find((x) => x.id === j.pid); out.push({ key: `tj:${j.id}`, kind: j.kind === 'rest' ? 'rest' : 'train', tr: j.kind === 'rest' ? 'Dinlenme' : 'Antrenman', en: j.kind === 'rest' ? 'Rest' : 'Training', target: p?.name || j.pid, startAt: j.startAt, endAt: j.endAt, state: j.endAt <= at ? 'done' : 'active', go: 'training' }); }
  const v = v34(s); if (v.scout && v.scout.state !== 'cancelled') out.push({ key: `scout:${v.scout.id}`, kind: 'scout', tr: 'Gözlemci araştırması', en: 'Scout search', target: v.scout.state === 'done' ? `${v.scout.found.length} aday` : 'Aday aranıyor', startAt: v.scout.startAt, endAt: v.scout.endAt, state: v.scout.state === 'done' ? 'done' : 'active', go: 'scout' });
  for (const c of v.camps.filter((x) => x.state === 'active' || x.state === 'done')) out.push({ key: `camp:${c.id}`, kind: 'camp', tr: 'Antrenman kampı', en: 'Training camp', target: c.level, startAt: c.startAt, endAt: c.endAt, state: c.state === 'done' ? 'done' : 'active', go: 'training', params: { tab: 'camp' } });
  return out;
}
/** Gerçekten aktif (bitmemiş) işlem sayısı. */
export const activeCount = (s: Save, t = Date.now()) => processes(s, t).filter((p) => p.state === 'active').length;

/* ------------------------------ Dostluk maçları (yapay zekâ rakip) ------------------------------ */
import { simulateMatch, type MatchResult } from '@fi/match-engine';
export const FRIENDLY = { perOppMin: 30, perDay: 5 };
export interface FriendRec { id: string; at: number; opp: string; oppName: string; gf: number; ga: number; shots: [number, number]; onTarget: [number, number]; poss: [number, number]; xg: [number, number]; motm?: string }
export const friendly = (s: Save) => { const v: any = v34(s); return (v.friendly ||= { hist: [] as FriendRec[], last: {} as Record<string, number>, day: { key: '', n: 0 } }) as { hist: FriendRec[]; last: Record<string, number>; day: { key: string; n: number } }; };
const dayKey = (t: number) => new Date(t + 3 * 3600_000).toISOString().slice(0, 10); // Türkiye (UTC+3) günü
export function friendlyCheck(s: Save, oppId: string, t = Date.now()): { ok: boolean; err?: string; waitMs?: number } {
  if (MS.isActive()) return { ok: false, err: 'friendly.official' }; if (oppId === MY_ID) return { ok: false, err: 'friendly.self' };
  if (!G.world().clubs.some((c) => c.id === oppId && c.gender === s.club.gender)) return { ok: false, err: 'friendly.opp' };
  const f = friendly(s); const last = f.last[oppId] || 0; if (t - last < FRIENDLY.perOppMin * 60_000) return { ok: false, err: 'friendly.cool', waitMs: FRIENDLY.perOppMin * 60_000 - (t - last) };
  const d = f.day.key === dayKey(t) ? f.day.n : 0; if (d >= FRIENDLY.perDay) return { ok: false, err: 'friendly.daily' }; return { ok: true };
}
/** Yalıtılmış oynatım: yapılandırma derin kopyalanır, kayıtta yalnız dostluk geçmişi değişir (puan/ekonomi/GEN/XP/ceza/sakatlık/görev yok). */
export function friendlyPlay(s: Save, oppId: string, t = Date.now()): { ok: boolean; err?: string; rec?: FriendRec } {
  const c = friendlyCheck(s, oppId, t); if (!c.ok) return c;
  const fx = { id: `friendly-${oppId}-${t}`, home: MY_ID, away: oppId, round: s.round, played: false } as any; const cfg = JSON.parse(JSON.stringify(G.matchConfig(s, fx))); cfg.rules = { ...(cfg.rules || {}), var: false, neutral: true };
  const r: MatchResult = simulateMatch(cfg); const f = friendly(s); const k = dayKey(t); if (f.day.key !== k) f.day = { key: k, n: 0 }; f.day.n++; f.last[oppId] = t;
  const a = r.stats.home, b = r.stats.away; const pt = a.possessionTicks + b.possessionTicks || 1; const mp = r.players.find((p) => p.id === r.motm);
  const rec: FriendRec = { id: fx.id, at: t, opp: oppId, oppName: G.clubDef(s, oppId).name, gf: r.score[0], ga: r.score[1], shots: [a.shots, b.shots], onTarget: [a.onTarget, b.onTarget], poss: [Math.round((a.possessionTicks / pt) * 100), Math.round((b.possessionTicks / pt) * 100)], xg: [Math.round(a.xg * 100) / 100, Math.round(b.xg * 100) / 100], motm: (mp as any)?.name };
  f.hist.unshift(rec); f.hist = f.hist.slice(0, 20); return { ok: true, rec };
}

// ───────── V4.0.7 · Aşama 13.2/13.3: gözlemci adayı aynı ekranda satın alma / teklif ─────────
export interface ScoutQuote { ok: boolean; err?: string; id: string; price: number; salary: number; seasonsLeft: number; extra: number; total: number; balance: number; after: number; owner: string | null | undefined }
/** Gerçek fiyat: kulübün kabul edeceği asgari bedel (negotiate'in karşı teklifi). Ek maliyet yok (komisyon alınmaz). */
export function scoutQuote(s: Save, id: string): ScoutQuote {
  const c = candidate(s, id); const ct = WM.contractOf(s, id); const base = { id, price: 0, salary: ct?.salary || 0, seasonsLeft: ct?.seasonsLeft || 0, extra: 0, total: 0, balance: Math.round(s.money), after: Math.round(s.money), owner: c?.own };
  if (!c) return { ...base, ok: false, err: 'transfer.unknown' }; if (!c.available) return { ...base, ok: false, err: 'transfer.already' };
  { const g = TW.gate(s, c.own === null ? 'free' : 'buy', id); if (!g.ok) return { ...base, ok: false, err: g.err }; }
  const n = WM.negotiate(s, id, 0); if (n.status === 'unavailable' || !n.price) return { ...base, ok: false, err: 'transfer.unknown' };
  const total = n.price; return { ...base, ok: true, price: n.price, total, after: Math.round(s.money - total) };
}
export interface ScoutBuyRec { id: string; at: number; price: number; before: number; after: number; source: 'Gözlemci'; kind: 'buy' | 'offer' }
/** Satın alma: fiyat sunucu/istemci kuralıyla yeniden hesaplanır (gösterilen fiyatla eşleşmezse reddedilir), tekrar basma etkisiz (zaten kadroda). */
export function scoutBuy(s: Save, id: string, shownPrice: number, bid?: number): { ok: boolean; err?: string; price?: number; counter?: number } {
  if (s.players.some((p) => p.id === id)) return { ok: false, err: 'transfer.already' };
  const q = scoutQuote(s, id); if (!q.ok) return { ok: false, err: q.err };
  let price = q.price; if (bid === undefined) { if (Math.abs(shownPrice - q.price) > 0) return { ok: false, err: 'price_changed', counter: q.price }; } else { const n = WM.negotiate(s, id, bid); if (n.status !== 'accepted') return { ok: false, err: 'counter', counter: n.price }; price = bid; }
  const before = s.money; const own = WM.ownerOf(s, id); const r = WM.signFrom(s, id, price, own === null ? 'free' : 'buy'); if (!r.ok) return r;
  const v = v34(s) as any; (v.scoutBuys ||= [] as ScoutBuyRec[]).unshift({ id, at: Date.now(), price, before, after: s.money, source: 'Gözlemci', kind: bid === undefined ? 'buy' : 'offer' } as ScoutBuyRec); v.scoutBuys = v.scoutBuys.slice(0, 50);
  return { ok: true, price };
}
