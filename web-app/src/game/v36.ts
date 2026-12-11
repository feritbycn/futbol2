// V3.6: kadro açıklama (resmî ilk 11 kaydı, revizyon), yayın hakları anlaşması ve gelir dağıtımı. Tek zaman otoritesi: train.clock / nextMatchEta; yeni interval yok.
import * as S from '@fi/shared';
import type { Save } from './state';
import * as G from './state';
import * as C from './club';
import * as NL from './notifLog';
import * as KC from './coach';

// ---------- Ayarlar (yönetim paneli için sürümlü yapılandırma; kayıt başına sürüm saklanır) ----------
export interface V36Cfg { v: number; leadMin: number; yearsMin: number; yearsMax: number; bcAvg: number[]; split: { entry: number; perf: number; pop: number }; popMin: number; popMax: number; annOn: boolean; bcOn: boolean }
/** bcAvg: kulüp başına ORTALAMA sezonluk yayın payı (sanal TL), lig seviyesine göre (1…5). Mevcut maç başı TV geliri (tvIncome × tur) korunur; bu havuz ONUN ÜSTÜNE eklenir, bu yüzden mevcut sezonluk TV gelirinin (üst lig ≈95 bin TL) ~%70'i düzeyinde seçildi: başlangıç kulübünü (150.000 TL kasa; ücret yükü sezonda 35–370 bin TL) aşırı zenginleştirmez. */
export const CFG0: V36Cfg = { v: 1, leadMin: 60, yearsMin: 1, yearsMax: 3, bcAvg: [65_000, 36_000, 20_000, 11_000, 6_000], split: { entry: 0.4, perf: 0.4, pop: 0.2 }, popMin: 0.6, popMax: 1.6, annOn: true, bcOn: true };
export const V36: { cfg: V36Cfg } = { cfg: structuredClone(CFG0) };
export function mergeCfg(o: any): V36Cfg {
  const d = CFG0; if (!o || typeof o !== 'object') return structuredClone(d); const n = (v: any, lo: number, hi: number, df: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : df);
  const sp = { entry: n(o.split?.entry, 0, 1, d.split.entry), perf: n(o.split?.perf, 0, 1, d.split.perf), pop: n(o.split?.pop, 0, 1, d.split.pop) }; const t = sp.entry + sp.perf + sp.pop || 1; const split = { entry: sp.entry / t, perf: sp.perf / t, pop: sp.pop / t };
  const ymin = Math.round(n(o.yearsMin, 1, 5, d.yearsMin)); const ymax = Math.max(ymin, Math.round(n(o.yearsMax, 1, 5, d.yearsMax)));
  return { v: Math.round(n(o.v, 1, 1e6, d.v)), leadMin: n(o.leadMin, 0, 1440, d.leadMin), yearsMin: ymin, yearsMax: ymax, bcAvg: d.bcAvg.map((x, i) => n(o.bcAvg?.[i], 0, 1e9, x)), split, popMin: n(o.popMin, 0.1, 1, d.popMin), popMax: n(o.popMax, 1, 5, d.popMax), annOn: o.annOn !== false, bcOn: o.bcOn !== false };
}
export async function syncCfg() { try { const { api } = await import('./online'); const r = await api('GET', '/api/v36/config'); if (r.ok && r.data?.cfg) V36.cfg = mergeCfg(r.data.cfg); } catch { /* çevrimdışı: varsayılan */ } }

// ---------- Durum ----------
export interface Deal { id: string; leagueId: string; broadcaster: string; fromSeason: number; toSeason: number; poolPerSeason: number; clubs: number; cfgV: number }
export interface Ann { fixtureId: string; rev: number; at: number; startAt: number | null; comp: string; round: number; home: Side; away: Side; locked?: boolean; changed?: { rev: number; in: string[]; out: string[] }[] }
export interface Side { clubId: string; name: string; formation: string; xi: string[]; bench: string[]; captain: string | null; coach: string | null; names: Record<string, string> }
export interface St { deals: Deal[]; ann: Record<string, Ann> }
const ak = (s: Save, id: string) => `s${s.season}:${id}`; // fikstür kimliği sezonlar arasında tekrar eder
export const st = (s: Save): St => { const a = s as any; a.v36 ||= { deals: [], ann: {} }; a.v36.deals ||= []; a.v36.ann ||= {}; return a.v36; };

// ---------- Yayın hakları ----------
export const BROADCASTERS = [{ id: 'arena', name: 'Arena Sports', icon: 'tv' }, { id: 'tribun', name: 'Tribün TV', icon: 'tv' }, { id: 'plus', name: 'Futbol Plus', icon: 'tv' }, { id: 'lig', name: 'Lig Yayın', icon: 'tv' }];
const h = (k: string) => S.hashString(k);
/** Lig/sezon için geçerli sözleşmeyi bulur; yoksa belirlenmiş (deterministik) olarak yaratır. Geçmiş sezonun sözleşmesi geriye dönük değişmez. */
export function dealFor(s: Save, season = s.season, leagueId = s.leagueId): Deal {
  const D = st(s).deals; const hit = D.find((d) => d.leagueId === leagueId && season >= d.fromSeason && season <= d.toSeason); if (hit) return hit;
  const c = V36.cfg; const lg = G.leagueOf(leagueId); const span = c.yearsMax - c.yearsMin + 1; const years = c.yearsMin + (h(`bc:y:${s.username}:${leagueId}:${season}`) % span);
  const bc = BROADCASTERS[h(`bc:b:${s.username}:${leagueId}:${season}`) % BROADCASTERS.length]; const avg = c.bcAvg[Math.min(c.bcAvg.length - 1, Math.max(0, lg.tier - 1))];
  const jitter = 0.9 + (h(`bc:j:${s.username}:${leagueId}:${season}`) % 21) / 100; // ±%10, deterministik
  const d: Deal = { id: `bc:${leagueId}:${season}`, leagueId, broadcaster: bc.name, fromSeason: season, toSeason: season + years - 1, poolPerSeason: Math.round(avg * lg.teams * jitter), clubs: lg.teams, cfgV: c.v }; D.push(d); return d;
}
export const poolParts = (d: Deal, c = V36.cfg) => { const entry = Math.floor(d.poolPerSeason * c.split.entry), perf = Math.floor(d.poolPerSeason * c.split.perf); return { entry, perf, pop: d.poolPerSeason - entry - perf }; };
/** Eşit katılım payı: havuz / kulüp sayısı; küsurat sıra numarasına göre (1. sıradan başlayarak 1'er TL) dağıtılır → toplam havuzu aşmaz. */
export function splitEqual(total: number, n: number): number[] { const base = Math.floor(total / n), rem = total - base * n; return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0)); }
/** Ağırlıklara göre dağıtım; kalan TL en büyük küsuratlı (eşitlikte düşük indeks) paylara verilir → toplam tam olarak havuza eşit. */
export function splitWeighted(total: number, w: number[]): number[] { const sum = w.reduce((a, b) => a + b, 0) || 1; const raw = w.map((x) => (total * x) / sum); const fl = raw.map(Math.floor); let rem = total - fl.reduce((a, b) => a + b, 0); const ord = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i); for (let k = 0; rem > 0; k++, rem--) fl[ord[k % ord.length].i]++; return fl; }
/** Performans ağırlığı: sezon sonu resmî sıralama (1 = en iyi), normalize. */
export const perfWeights = (n: number) => Array.from({ length: n }, (_, i) => Math.pow(n - i, 1.5));
/** Popülerlik: kendi kulübün için kayıtlı taraftar sayısı; botlar için kulübün oyun içi gücünden türetilmiş TAHMİNİ ilgi. Gerçek izleyici verisi değildir. */
export function popScore(s: Save, id: string): number { if (id === G.MY_ID) return Math.max(1, (C.ensureEco(s) as any).fans || 1); const c = G.clubDef(s, id) as any; return Math.max(1, (c.baseOvr || 50) * 100 + (h(`pop:${id}`) % 800)); }
export function popWeights(s: Save, ids: string[], c = V36.cfg): number[] { const sc = ids.map((i) => popScore(s, i)); const mean = sc.reduce((a, b) => a + b, 0) / sc.length; return sc.map((x) => Math.min(c.popMax, Math.max(c.popMin, x / mean))); }
export interface Shares { entry: number[]; perf: number[]; pop: number[]; ids: string[] }
/** Tüm kulüplerin payları (kullanıcının kulübü dahil). ids sırası: sezon sonu resmî sıralama (perf için). */
export function sharesFor(s: Save, d: Deal, idsByRank: string[]): Shares { const p = poolParts(d); const n = idsByRank.length; return { ids: idsByRank, entry: splitEqual(p.entry, n), perf: splitWeighted(p.perf, perfWeights(n)), pop: splitWeighted(p.pop, popWeights(s, idsByRank)) }; }
const leagueIds = (s: Save) => s.clubsInLeague.length ? s.clubsInLeague : [G.MY_ID];
/** Sezon başı sabit katılım payı: kulüp/sezon/organizasyon/tür başına BİR kez (ledger anahtarı). */
export function payEntry(s: Save): number {
  if (!V36.cfg.bcOn || s.seasonStarted === false && false) return 0; const d = dealFor(s); const ids = leagueIds(s); const i = ids.indexOf(G.MY_ID); const sh = splitEqual(poolParts(d).entry, ids.length); const amt = sh[Math.max(0, i)] || 0;
  return C.book(s, { cat: 'broadcast', amt, key: `bc:${s.leagueId}:${s.season}:entry`, note: `${d.broadcaster} · katılım payı` }) ? amt : 0;
}
/** Sezon sonu performans + popülerlik payı (resmî sıralama kesinleşince). endSeason çağırır; anahtarlı → tekrar çağrı ödeme yaratmaz. */
export function payFinal(s: Save, idsByRank: string[]): { perf: number; pop: number } {
  if (!V36.cfg.bcOn) return { perf: 0, pop: 0 }; const d = dealFor(s); const sh = sharesFor(s, d, idsByRank); const i = idsByRank.indexOf(G.MY_ID); if (i < 0) return { perf: 0, pop: 0 };
  const a = sh.perf[i], b = sh.pop[i]; const ok1 = C.book(s, { cat: 'broadcast', amt: a, key: `bc:${s.leagueId}:${s.season}:perf`, note: `${d.broadcaster} · performans payı` }); const ok2 = C.book(s, { cat: 'broadcast', amt: b, key: `bc:${s.leagueId}:${s.season}:pop`, note: `${d.broadcaster} · tahmini yayın ilgisi payı` });
  return { perf: ok1 ? a : 0, pop: ok2 ? b : 0 };
}
/** Finans ekranı özeti: alınan (ledger), beklenen (sezon sonu bekleyen), toplam, geçmiş. Tahmini tutarlar kullanılabilir bakiye DEĞİLDİR. */
export function summary(s: Save) {
  const d = dealFor(s); const e: any = C.ensureEco(s); const rows = (e.ledger as { season: number; round: number; cat: string; amt: number; note?: string }[]).filter((x) => x.cat === 'broadcast'); const p = poolParts(d);
  const ids = leagueIds(s); const n = ids.length; const myEntry = splitEqual(p.entry, n)[Math.max(0, ids.indexOf(G.MY_ID))] || 0;
  const received = rows.filter((x) => x.season === s.season).reduce((a, b) => a + b.amt, 0); const paidFinal = !!e.keys?.[`bc:${s.leagueId}:${s.season}:perf`];
  const est = (() => { const rk = G.standings(s).map((r) => r.id); const sh = sharesFor(s, d, rk.length ? rk : ids); const i = (rk.length ? rk : ids).indexOf(G.MY_ID); return { perf: sh.perf[Math.max(0, i)] || 0, pop: sh.pop[Math.max(0, i)] || 0 }; })();
  return { deal: d, parts: p, entry: myEntry, received, expected: paidFinal ? 0 : est.perf + est.pop, expectedPerf: est.perf, expectedPop: est.pop, total: received + (paidFinal ? 0 : est.perf + est.pop), history: rows.slice(-20).reverse(), yearsLeft: d.toSeason - s.season + 1 };
}
/** Idempotent senkron: sezon başı katılım payını (henüz ödenmediyse) öder. Her mutate'te çalışır; zaman bağımsızdır. */
export function sync(s: Save, now = Date.now()): void { try { if (V36.cfg.bcOn) payEntry(s); announce(s, now, false); } catch { /* */ } }

// ---------- Kadro açıklama ----------
const compOf = (s: Save, f: S.Fixture) => ((f as any).cup ? String((f as any).cup.name || 'Kupa') : G.leagueOf(s.leagueId).names.tr || s.leagueId);
function mySide(s: Save, f: S.Fixture): Side { const g = G.squadGuard(s); const xi = g.lineupIds.slice(); const sp: any = (G.mySetup(s).setPieces) || {}; const cap = sp.captain && xi.includes(sp.captain) ? sp.captain : null; const co: any = KC.coachSt(s).cur; const names: Record<string, string> = {}; for (const id of [...xi, ...g.benchIds]) names[id] = s.players.find((p) => p.id === id)?.name || id;
  return { clubId: G.MY_ID, name: s.club.name, formation: s.formationId, xi, bench: g.benchIds.slice(), captain: cap, coach: co?.name || null, names }; }
function oppSide(s: Save, id: string): Side { const b = G.botSetup(s, id); const xi = b.lineup.map((l) => l.player.id); const names: Record<string, string> = {}; for (const p of [...b.lineup.map((l) => l.player), ...b.bench]) names[p.id] = p.name; return { clubId: id, name: G.clubDef(s, id).name, formation: b.formationId, xi, bench: b.bench.map((p) => p.id), captain: null, coach: null, names }; }
const startOf = (s: Save, now: number): number | null => { const e = G.nextMatchEta(s, now); return e && s.seasonStarted !== false && e.realMs > 0 ? now + e.realMs : e && e.realMs <= 0 ? now : null; };
/** Kadro açıklama: hedef = planlanan başlangıçtan leadMin dk önce; hazırlık ekranı açıksa ya da kalan süre hedeften azsa HEMEN. Kullanıcı kadrosu değişirse revizyon (rakip kadro yeniden üretilmez). */
export function announce(s: Save, now = Date.now(), prepOpen = false): { done: boolean; rev?: number; fixtureId?: string } {
  if (!V36.cfg.annOn) return { done: false }; const f = G.myFixture(s); if (!f || f.played) return { done: false }; const A = st(s).ann; const cur = A[ak(s, f.id)]; if (cur?.locked) return { done: false, fixtureId: f.id };
  const start = startOf(s, now); const due = prepOpen || (start != null && start - now <= V36.cfg.leadMin * 60_000); if (!cur && !due) return { done: false };
  const me = mySide(s, f); const home = f.home === G.MY_ID; const opp = oppSide(s, home ? f.away : f.home);
  if (!cur) { const a: Ann = { fixtureId: f.id, rev: 1, at: now, startAt: start, comp: compOf(s, f), round: f.round, home: home ? me : opp, away: home ? opp : me, changed: [] }; A[ak(s, f.id)] = a; news(s, a, 1, [], []); return { done: true, rev: 1, fixtureId: f.id }; }
  const old = home ? cur.home : cur.away; const sameXi = old.xi.join() === me.xi.join() && old.bench.join() === me.bench.join() && old.formation === me.formation && old.captain === me.captain;
  if (sameXi) return { done: false, rev: cur.rev, fixtureId: f.id };
  const inn = me.xi.filter((x) => !old.xi.includes(x)), out = old.xi.filter((x) => !me.xi.includes(x)); cur.rev++; cur.at = now; if (home) cur.home = me; else cur.away = me; (cur.changed ||= []).push({ rev: cur.rev, in: inn, out }); news(s, cur, cur.rev, inn.map((x) => me.names[x]), out.map((x) => old.names[x])); return { done: true, rev: cur.rev, fixtureId: f.id };
}
function news(s: Save, a: Ann, rev: number, inn: string[], out: string[]) {
  const tr = s.lang !== 'en'; const p = { home: a.home.name, away: a.away.name, comp: a.comp, round: a.round, rev, ins: inn.join(', '), outs: out.join(', ') };
  S.pushNews(C.ensureEco(s), { key: rev === 1 ? 'news.lineups' : 'news.lineupsRev', tone: 'neu', icon: 'shield', p, cat: 'league', go: 'prematch', ev: `ln:s${s.season}:${a.fixtureId}:${rev}` }, s.season, s.round);
  NL.addEntry(s, { id: `ln:s${s.season}:${a.fixtureId}:${rev}`, cat: 'match', icon: 'shield', tone: 'neu', title: rev === 1 ? (tr ? 'İlk 11’ler açıklandı!' : 'Starting XIs announced!') : (tr ? 'Kadro güncellendi' : 'Lineup updated'),
    body: rev === 1 ? (tr ? `${a.home.name} – ${a.away.name} karşılaşmasının kadroları belli oldu.` : `Lineups for ${a.home.name} – ${a.away.name} are confirmed.`) : (tr ? `${a.home.name} – ${a.away.name}: ${inn.join(', ')} ilk 11'e girdi.` : `${a.home.name} – ${a.away.name}: ${inn.join(', ')} now start.`), go: 'prematch', params: { fixtureId: a.fixtureId } });
}
/** Maç başında kadro kesinleşir (atomik): mevcut açıklama güncellenir ve kilitlenir; kilitten sonra geriye dönük değişmez. */
export function lock(s: Save, f: S.Fixture, now = Date.now()) {
  const A = st(s).ann; announce(s, now, true); const a = A[ak(s, f.id)]; if (a && !a.locked) { a.locked = true; a.startAt = now; }
}
export const annOf = (s: Save, fixtureId: string) => st(s).ann[ak(s, fixtureId)];
