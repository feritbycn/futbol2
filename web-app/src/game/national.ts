import * as S from '@fi/shared';
import type { Player } from '@fi/shared';
import { createRng, hashString, posGroup } from '@fi/shared';
import { simulateMatch, buildSetup } from '@fi/match-engine';
import type { Save } from './state';
import { leagueOf } from './state';
import * as C from './club';
import * as WM from './worldmkt';
import { LIVE } from './live';
import { calRead } from './calendar';

/**
 * 56/64 Milli takım teknik direktörlüğü (kurgusal, özgün tasarım; gerçek federasyon/arma/lisanslı marka yok — ülke adı + kod rozeti).
 * - Teklif yalnızca başarı eşiğini geçen menajere gelir; kabul etmek kulüp kaydına, kadrosuna, fikstürüne, parasına DOKUNMAZ (ayrı durum).
 * - Kadro yalnızca o ülkenin vatandaşlarından seçilir (milliyet kontrolü); oyuncunun kulüp mülkiyeti değişmez, sadece çağrılır.
 * - Milli maçlar kulüp maç günü (+0) ve kupa gününden (+3) ayrı günde (+5) oynanır; istatistik/başarı ayrı tutulur (kulüp oyuncu istatistiği değişmez).
 */
export const SQUAD_MIN = 18, SQUAD_MAX = 23, MIN_POOL = 40, WINDOWS = 6, OFFER_COUNTRIES = 3;
export type Stage = 'Q' | 'SF' | 'F';
export interface NFix { bot?: boolean; id: string; stage: Stage; day: number; home: string; away: string; played: boolean; hg?: number; ag?: number; pens?: [number, number]; winner?: string }
export interface NSeason { season: number; group: string[]; fixtures: NFix[]; done: boolean; qualified?: boolean; title?: boolean; finalsName: 'continental' | 'world'; paid?: boolean }
export interface NStat { apps: number; goals: number; assists: number }
export interface NJob { country: string; since: number; squad: string[]; seasons: NSeason[]; stats: Record<string, NStat>; rec: { p: number; w: number; d: number; l: number; gf: number; ga: number }; honours: { season: number; kind: 'qualified' | 'continental' | 'world' }[] }
export interface Offer { id: string; country: string; season: number }
export interface NState { v: 1; active: NJob | null; offers: Offer[]; offerSeason: number; cooldown: number; past: { country: string; since: number; until: number; rec: NJob['rec']; honours: NJob['honours'] }[] }
export const nof = (s: Save): NState => { const a = s as any; return (a.nt ||= { v: 1, active: null, offers: [], offerSeason: 0, cooldown: 0, past: [] } as NState); };
const gender = (s: Save) => s.club.gender as 'M' | 'F';
const rounds = (s: Save) => Math.max(1, ...s.fixtures.map((f) => f.round));
const regPool = (s: Save, cc: string) => WM.byNationality(s, cc, gender(s));

/** Uygun ülkeler: oyuncu havuzu yeterli olanlar (kurgusal milli takım kurmaya yeter). */
export function countries(s: Save): string[] { const cs = new Set<string>(S.COUNTRIES.map((c) => c.cc)); return [...cs].filter((cc) => regPool(s, cc).length >= MIN_POOL).sort(); }
export function strength(s: Save, cc: string): number { const p = regPool(s, cc).slice(0, 14); return p.length ? Math.round((p.reduce((a, x) => a + x.ovr, 0) / p.length) * 10) / 10 : 0; }
/** Başarı eşiği: menajer seviyesi, lig şampiyonluğu veya yüksek yönetim güveni + yeterli maç. */
export const LEVEL_NEED = 10, TRUST_NEED = 70, PLAYED_NEED = 20;
export function eligible(s: Save): { ok: boolean; why: string[] } {
  const e = C.ensureEco(s); const why: string[] = []; const ok = s.managerLevel >= LEVEL_NEED || s.titles >= 1 || (e.trust.board >= TRUST_NEED && s.stats.played >= PLAYED_NEED);
  if (!ok) why.push(`level≥${LEVEL_NEED} | titles≥1 | board trust≥${TRUST_NEED} & played≥${PLAYED_NEED}`); return { ok, why };
}
/** Sezonluk teklifler (yoksa üretir): kulüp ülkesi + en fazla 2 ülke (tohumlu). Aktif görev/bekleme süresinde yok. */
export function refreshOffers(s: Save): Offer[] {
  const st = nof(s); if (st.active || !eligible(s).ok || st.cooldown >= s.season) { if (st.active) st.offers = []; return st.offers; } if (st.offerSeason === s.season) return st.offers;
  const own = leagueOf(s.leagueId).country; const list = countries(s); const others = list.filter((c) => c !== own); const pick = others.slice().sort((a, b) => hashString(`${a}:${s.username}:${s.season}`) - hashString(`${b}:${s.username}:${s.season}`));
  const cc = [...(list.includes(own) ? [own] : []), ...pick].slice(0, OFFER_COUNTRIES); st.offers = cc.map((c) => ({ id: `${s.season}:${c}`, country: c, season: s.season })); st.offerSeason = s.season; return st.offers;
}
export const POS_NEED: Record<string, number> = { GK: 3, DEF: 7, MID: 7, ATT: 6 };
export function autoSquad(s: Save, cc: string): string[] {
  const pool = regPool(s, cc).filter((p) => p.age <= 38); const out: Player[] = [];
  for (const g of ['GK', 'DEF', 'MID', 'ATT'] as const) out.push(...pool.filter((p) => posGroup(p.position) === g).slice(0, POS_NEED[g])); const rest = pool.filter((p) => !out.includes(p)); while (out.length < SQUAD_MAX && rest.length) out.push(rest.shift()!);
  return out.slice(0, SQUAD_MAX).map((p) => p.id);
}
export type SqErr = 'no_job' | 'size' | 'nationality' | 'duplicate' | 'goalkeepers' | 'unknown';
/** Kadro kontrolü: milliyet, tekillik, boyut, en az 2 kaleci. Oyuncunun kulübü/sahipliği değişmez. */
export function validateSquad(s: Save, cc: string, ids: string[]): { ok: true } | { ok: false; err: SqErr } {
  if (new Set(ids).size !== ids.length) return { ok: false, err: 'duplicate' }; if (ids.length < SQUAD_MIN || ids.length > SQUAD_MAX) return { ok: false, err: 'size' };
  const ps = ids.map((id) => WM.playerOf(s, id)); if (ps.some((p) => !p)) return { ok: false, err: 'unknown' }; if (ps.some((p) => p!.nationality !== cc || p!.gender !== gender(s))) return { ok: false, err: 'nationality' };
  if (ps.filter((p) => posGroup(p!.position) === 'GK').length < 2) return { ok: false, err: 'goalkeepers' }; return { ok: true };
}
export function setSquad(s: Save, ids: string[]): { ok: true } | { ok: false; err: SqErr } { const j = nof(s).active; if (!j) return { ok: false, err: 'no_job' }; const v = validateSquad(s, j.country, ids); if (!v.ok) return v; j.squad = ids.slice(); return { ok: true }; }

/** Sezon planı: 4 takımlı grup (ev-deplasman 6 maç) ve ilk ikiye finaller (SF + F) — kulüp günlerinden bağımsız +5 gününde. */
export function windowDays(s: Save): number[] { const R = rounds(s); const days: number[] = []; for (let k = 1; k <= WINDOWS; k++) { let r = Math.max(1, Math.round((R * k) / (WINDOWS + 1))); while (days.includes(S.matchDay(r) + 5) && r < R) r++; days.push(S.matchDay(r) + 5); } return days; }
export function ensurePlan(s: Save): NSeason | null {
  const j = nof(s).active; if (!j) return null; let ns = j.seasons.find((x) => x.season === s.season); if (ns) return ns;
  const others = countries(s).filter((c) => c !== j.country); const order = others.slice().sort((a, b) => hashString(`${a}:${s.season}`) - hashString(`${b}:${s.season}`)); const group = [j.country, ...order.slice(0, 3)];
  const days = windowDays(s); const fx: NFix[] = []; const mine = [[0, 1], [0, 2], [3, 0], [0, 3], [2, 0], [1, 0]], rest = [[2, 3], [1, 3], [1, 2], [2, 1], [3, 1], [3, 2]]; // her rakiple ev-deplasman; diğer ikisi aynı gün kendi aralarında
  mine.forEach(([h, a], i) => { fx.push({ id: `NT${s.season}-Q${i + 1}`, stage: 'Q', day: days[i], home: group[h], away: group[a], played: false }); fx.push({ id: `NT${s.season}-B${i + 1}`, stage: 'Q', day: days[i], home: group[rest[i][0]], away: group[rest[i][1]], played: false, bot: true }); });
  ns = { season: s.season, group, fixtures: fx, done: false, finalsName: s.season % 2 ? 'continental' : 'world' }; j.seasons.push(ns); return ns;
}
export function table(ns: NSeason, s: Save) {
  const rows = new Map(ns.group.map((c) => [c, { cc: c, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }]));
  for (const f of ns.fixtures) { if (f.stage !== 'Q' || !f.played) continue; const A = rows.get(f.home), B = rows.get(f.away); if (!A || !B) continue; A.p++; B.p++; A.gf += f.hg!; A.ga += f.ag!; B.gf += f.ag!; B.ga += f.hg!; if (f.hg! > f.ag!) { A.w++; B.l++; A.pts += 3; } else if (f.hg! < f.ag!) { B.w++; A.l++; B.pts += 3; } else { A.d++; B.d++; A.pts++; B.pts++; } }
  return [...rows.values()].sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || strength(s, b.cc) - strength(s, a.cc) || (a.cc < b.cc ? -1 : 1));
}
const squadPlayers = (s: Save, ids: string[]) => ids.map((id) => WM.playerOf(s, id)).filter(Boolean) as Player[];
const avail = (p: Player) => !p.injury && !(p.suspension > 0);
const setupOf = (s: Save, cc: string, ids: string[] | null, mine: boolean) => {
  const all = ids ? squadPlayers(s, ids) : regPool(s, cc).slice(0, SQUAD_MAX); const use = all.filter(avail).length >= 14 ? all.filter(avail) : all; const forms = ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2']; const f = forms[hashString(`${cc}:${s.season}`) % forms.length];
  return buildSetup({ clubId: `NT:${cc}`, name: S.countryName(cc, 'en'), short: cc, color: `hsl(${hashString(cc) % 360},65%,45%)`, gender: gender(s), players: use, formationId: mine ? '4-4-2' : f, isBot: !mine, mode: 'auto', chemistry: 62, morale: 60, tactical: 60 });
};
function shootout(f: NFix, hs: number, as: number): [number, number] { const rng = createRng(`ntpen:${f.id}`); const bias = (hs - as) / 400; let h = 0, a = 0; for (let i = 0; i < 5; i++) { if (rng.next() < 0.75 + bias) h++; if (rng.next() < 0.75 - bias) a++; } while (h === a) { if (rng.next() < 0.75 + bias) h++; if (rng.next() < 0.75 - bias) a++; } return [h, a]; }
const poisson = (rng: ReturnType<typeof createRng>, lam: number) => { const L = Math.exp(-lam); let k = 0, p = 1; do { k++; p *= rng.next(); } while (p > L && k < 12); return k - 1; };
/** Diğer ülkelerin kendi aralarındaki maçları: güce göre tohumlu skor (motor yok; istatistik tutulmaz). */
function simBot(s: Save, f: NFix) { const rng = createRng(`ntbot:${f.id}`); const hs = strength(s, f.home), as = strength(s, f.away); f.hg = poisson(rng, S.clamp(1.35 + (hs - as) / 25, 0.4, 3)); f.ag = poisson(rng, S.clamp(1.2 - (hs - as) / 25, 0.4, 3)); f.played = true; }
/** Tek maç: gerçek maç motoru; yalnız milli istatistik/kayıt güncellenir (kulüp oyuncu istatistiği değişmez). */
export function playFix(s: Save, f: NFix): { ok: boolean; err?: string; gf?: number; ga?: number } {
  const j = nof(s).active; if (!j) return { ok: false, err: 'no_job' }; if (f.played) return { ok: false, err: 'played' }; if (f.bot) { simBot(s, f); return { ok: true }; } if (LIVE.id) return { ok: false, err: 'live' };
  const myHome = f.home === j.country; const home = setupOf(s, f.home, myHome ? j.squad : null, myHome), away = setupOf(s, f.away, !myHome ? j.squad : null, !myHome);
  const res = simulateMatch({ id: f.id, seed: `${s.username}:${f.id}`, home, away }); f.hg = res.score[0]; f.ag = res.score[1]; f.played = true; const gf = myHome ? f.hg : f.ag, ga = myHome ? f.ag : f.hg;
  if (f.stage !== 'Q') { if (f.hg === f.ag) { f.pens = shootout(f, strength(s, f.home), strength(s, f.away)); f.winner = f.pens[0] > f.pens[1] ? f.home : f.away; } else f.winner = f.hg > f.ag ? f.home : f.away; }
  const side = myHome ? 'home' : 'away'; for (const ps of res.players.filter((x) => x.side === side)) { const t = (j.stats[ps.id] ||= { apps: 0, goals: 0, assists: 0 }); t.apps++; t.goals += ps.goals; t.assists += ps.assists; }
  j.rec.p++; j.rec.gf += gf; j.rec.ga += ga; if (gf > ga) j.rec.w++; else if (gf === ga) j.rec.d++; else j.rec.l++; return { ok: true, gf, ga };
}
/** Grup bitince ilk ikiye yarı final ve final (yalnız bir kez üretilir). */
export function advance(s: Save, ns: NSeason) {
  const j = nof(s).active!; const q = ns.fixtures.filter((f) => f.stage === 'Q'); if (!q.every((f) => f.played)) return;
  if (ns.qualified === undefined) { const t = table(ns, s); ns.qualified = t.findIndex((r) => r.cc === j.country) < 2; if (ns.qualified) { j.honours.push({ season: s.season, kind: 'qualified' }); const R = rounds(s); const other = countries(s).filter((c) => !ns.group.includes(c)).sort((a, b) => hashString(`${a}:sf:${s.season}`) - hashString(`${b}:sf:${s.season}`));
    ns.fixtures.push({ id: `NT${s.season}-SF`, stage: 'SF', day: S.matchDay(Math.max(1, R - 2)) + 5, home: j.country, away: other[0], played: false }); } else ns.done = true; }
  const sf = ns.fixtures.find((f) => f.stage === 'SF'); if (sf?.played && !ns.fixtures.some((f) => f.stage === 'F')) { if (sf.winner === j.country) { const R = rounds(s); const other = countries(s).filter((c) => !ns.group.includes(c) && c !== sf.away).sort((a, b) => hashString(`${a}:f:${s.season}`) - hashString(`${b}:f:${s.season}`)); ns.fixtures.push({ id: `NT${s.season}-F`, stage: 'F', day: S.matchDay(Math.max(1, R - 1)) + 5, home: j.country, away: other[0], played: false }); } else ns.done = true; }
  const fin = ns.fixtures.find((f) => f.stage === 'F'); if (fin?.played) ns.done = true;
}
/** Günü gelmiş milli maçları (en fazla `upto` gününe kadar) otomatik oynar — kulüp turu bitince çağrılır. */
export function settleDue(s: Save, upto: number) {
  const j = nof(s).active; if (!j) return; const ns = ensurePlan(s); if (!ns) return;
  for (let guard = 0; guard < 12; guard++) { advance(s, ns); const f = ns.fixtures.filter((x) => !x.played && x.day <= upto).sort((a, b) => a.day - b.day)[0]; if (!f) break; if (!playFix(s, f).ok) break; }
  advance(s, ns);
}
/** Elle oynat: gün gelmişse bir sonraki maç. */
export function playNext(s: Save): { ok: boolean; err?: string } { const j = nof(s).active; if (!j) return { ok: false, err: 'no_job' }; const ns = ensurePlan(s)!; advance(s, ns); for (const b of ns.fixtures.filter((x) => x.bot && !x.played && x.day <= calRead(s).day)) simBot(s, b); advance(s, ns); const f = ns.fixtures.filter((x) => !x.played && !x.bot).sort((a, b) => a.day - b.day)[0]; if (!f) return { ok: false, err: 'none' }; if (f.day > calRead(s).day) return { ok: false, err: 'not_yet' }; const r = playFix(s, f); advance(s, ns); return r; }
/** Sezon sonu: kalan maçlar oynanır, başarılar yazılır, ödül bir kez. */
export function complete(s: Save) {
  const j = nof(s).active; if (!j) return; const ns = ensurePlan(s)!; settleDue(s, Number.MAX_SAFE_INTEGER); if (ns.paid) return;
  const fin = ns.fixtures.find((f) => f.stage === 'F'); if (fin?.played && fin.winner === j.country) { ns.title = true; j.honours.push({ season: s.season, kind: ns.finalsName }); }
  const base = Math.max(500, Math.round(leagueOf(s.leagueId).prizeFirst * 0.01 / 100) * 100); const amt = (ns.title ? 3 : ns.qualified ? 1 : 0) * base; if (amt > 0) C.book(s, { cat: 'prizes', amt, key: `nt:${s.season}`, note: 'national' }); ns.paid = true; ns.done = true;
  S.pushNews(C.ensureEco(s), { tone: ns.title ? 'pos' : 'neu', icon: 'trophy', key: ns.title ? 'news.nt.title' : ns.qualified ? 'news.nt.qualified' : 'news.nt.out', p: { country: S.countryName(j.country, 'en') } }, s.season, s.round, false);
}
export function accept(s: Save, offerId: string): { ok: true } | { ok: false; err: 'no_offer' | 'active' | 'not_eligible' } {
  const st = nof(s); if (st.active) return { ok: false, err: 'active' }; if (!eligible(s).ok) return { ok: false, err: 'not_eligible' }; const o = refreshOffers(s).find((x) => x.id === offerId); if (!o) return { ok: false, err: 'no_offer' };
  st.active = { country: o.country, since: s.season, squad: autoSquad(s, o.country), seasons: [], stats: {}, rec: { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }, honours: [] }; st.offers = []; ensurePlan(s);
  S.pushNews(C.ensureEco(s), { tone: 'pos', icon: 'star', key: 'news.nt.accepted', p: { country: S.countryName(o.country, 'en') } }, s.season, s.round, false); return { ok: true };
}
export function decline(s: Save) { const st = nof(s); st.offers = []; st.cooldown = s.season; }
export function resign(s: Save) { const st = nof(s), j = st.active; if (!j) return false; st.past.push({ country: j.country, since: j.since, until: s.season, rec: j.rec, honours: j.honours }); st.active = null; st.cooldown = s.season; return true; }
export function onSeasonStart(s: Save) { ensurePlan(s); refreshOffers(s); }
