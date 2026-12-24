/** V4.3.226 — "Sen yokken neler oldu?" kulüp faaliyet raporu. YALNIZ OKUR: bildirim günlüğü, kasa defteri, maç arşivi, süreli işler, kupa müzesi ve sunucu klan olayları.
 *  Hiçbir para/ödül/ilerleme üretmez. Kayıtta tutulan tek şey "hangi aralık raporlandı" bilgisidir (save.awayRep). */
import * as S from '@fi/shared';
import type { Save } from './state';
import * as G from './state';
import * as Cups from './cups';
import * as RP from './replay';
import * as A from './away';
import type { NEntry, WarSum } from './notifLog';
import { jobsOf } from './jobs';
import { jobName } from './labels';
import { t } from '../i18n';

/** Bir yokluk aralığı. lf/lt: kasa defteri sıra aralığı; hk: ayrılırken en yeni lig maçı; ar: ayrılırken müzedeki kayıt sayısı. */
export interface Span { from: number; to: number; lf?: number; lt: number; hk?: string; ar?: number; wars?: WarSum }
export interface SrvEv { key: string; kind: string; type: string; ts: number; go: string; data?: any }
export interface Rep { spans: Span[]; read?: 1; jobs?: string[]; news?: string[]; srv?: SrvEv[]; /** Sunucunun savaş geçmişinden (kimlik, logolar, gerçek skor); yalnız gösterim. */ wars?: WarRow[] }
export interface ClanMini { n: string; tag?: string; c?: string }
export interface WarRow { id: string; at: number; res: Res; sc: [number, number]; g?: [number, number]; me: ClanMini; op: ClanMini }
export const repOf = (s: Save): Rep | undefined => (s as any).awayRep;
const top = (s: Save) => { const h = s.history?.[0]; return h ? `${h.season}:${h.round}` : '-'; };
const arch = (s: Save): Cups.CupRecord[] => ((s as any).cups?.archive || []) as Cups.CupRecord[];
/** Oyuncu oyundayken nabızla birlikte: bundan sonrası "yokken" sayılır. */
export const markSeen = (s: Save) => { (s as any).seenHist = top(s); (s as any).seenArc = arch(s).length; };
/** Görüntülenmiş rapor yeni yoklukta sıfırlanır; henüz görüntülenmemişse yeni aralık eklenir (hiçbir gelişme kaybolmaz). */
export function addSpan(s: Save, sp: Span, has: boolean) {
  if (!has && !(sp.ar != null && arch(s).length > sp.ar)) return; const r = repOf(s); const keep = r && !r.read ? r : undefined;
  (s as any).awayRep = { ...(keep || {}), spans: [...(keep?.spans || []), sp].slice(-20) } as Rep;
}
/** Ekran açılırken: okunmamış yerel/sunucu olaylar rapora alınır ve görüntülendi sayılır (bir daha "yeni" görünmez, rapor kapanana kadar yerinde kalır). */
export function openRep(s: Save, srv: SrvEv[] = []): Rep {
  const r: Rep = ((s as any).awayRep ||= { spans: [] }); for (const e of A.localDigest(s, (k) => k)) { if (e.kind === 'job') { const l = (r.jobs ||= []); if (!l.includes(e.ref!)) l.push(e.ref!); } else { const l = (r.news ||= []); if (!l.includes(e.key)) l.push(e.key); } }
  if (srv.length) { const have = new Set((r.srv || []).map((x) => x.key)); r.srv = [...(r.srv || []), ...srv.filter((x) => !have.has(x.key)).map(({ key, kind, type, ts, go, data }) => ({ key, kind, type, ts, go, data }))].slice(-80); }
  r.read = 1; A.markRead(s); return r;
}

/** Klan savaşı bildirimlerinin sunucu anahtarı → savaş kimliği. 30/5 dk, bitmek üzere, otomatik başlatma ve hazır ver bildirimleri "hatırlatma"dır; diğerleri savaşın bittiğini gösterir. */
const WKEY = /^(w30|w5|wrem|wauto|wmd|wready|wdone|wr):([^:]+)/;
export const warKey = (k?: string): { t: string; id: string } | null => { const m = WKEY.exec(k || ''); return m ? { t: m[1], id: m[2] } : null; };
/** Raporun geriye uzandığı an: savaş geçmişi buraya kadar okunur. */
export const repFrom = (s: Save): number => { const r = repOf(s); return Math.min(...(r?.spans || []).map((x) => x.from), ...(r?.srv || []).filter((e) => e.type === 'war_result').map((e) => e.ts - NEAR)); };
/** /api/war/history satırı → sade kayıt (klanımızın gözünden). */
export function warRow(h: any): WarRow | null {
  const r = h?.result; if (!r || !h.id) return null; const b = h.side === 'b'; const mini = (c: any): ClanMini => ({ n: String(c?.name || '—'), ...(c?.tag ? { tag: String(c.tag) } : {}), ...(c?.crest ? { c: String(c.crest) } : {}) });
  return { id: String(h.id), at: Number(h.at) || 0, res: r.winner === 'draw' ? 'D' : r.winner === (b ? 'b' : 'a') ? 'W' : 'L', sc: b ? [r.b, r.a] : [r.a, r.b], ...(h.goals ? { g: [h.goals.f, h.goals.a] as [number, number] } : {}), me: mini(b ? h.B : h.A), op: mini(b ? h.A : h.B) };
}
export function addWars(s: Save, rows: WarRow[]) { const r = repOf(s); if (!r || !rows.length) return; const m = new Map((r.wars || []).map((x) => [x.id, x])); for (const x of rows) m.set(x.id, x); r.wars = [...m.values()].sort((a, b) => b.at - a.at).slice(0, 200); }
const NEAR = 10 * 60_000;

// ---------------------------------------------------------------- maçlar
export type Res = 'W' | 'D' | 'L';
export interface MatchCard { key: string; rk?: string; comp: string; home: any; away: any; score: [number, number]; pens?: [number, number]; res: Res; date: string; at: number }
const resOf = (a: number, b: number): Res => (a > b ? 'W' : a < b ? 'L' : 'D');
const gd = (season: number, day: number, tr: boolean) => S.dateOf(season, day).toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** Aralıkta oynanan resmî maçlar: lig = maç geçmişi, kupa = tekrar arşivi. */
export function newMatches(s: Save, sp: Pick<Span, 'from' | 'to' | 'hk'>, tr = true): MatchCard[] {
  const out: MatchCard[] = []; const recs = RP.st(s); const lg = G.leagueOf(s.leagueId);
  if (sp.hk != null) for (const h of s.history || []) { if (`${h.season}:${h.round}` === sp.hk) break; const rec = h.rk ? recs.rec[h.rk] : undefined; if (rec && rec.playedAt > sp.to) continue; const o = G.clubDef(s, h.opp);
    out.push({ key: `l:${h.season}:${h.round}`, rk: h.rk, comp: rec?.comp.kind === 'league' && rec.comp.name ? String(rec.comp.name) : lg.names.tr || s.leagueId, home: h.home ? s.club : o, away: h.home ? o : s.club, score: h.home ? [h.gf, h.ga] : [h.ga, h.gf], res: resOf(h.gf, h.ga), date: gd(h.season, S.matchDay(h.round), tr), at: rec?.playedAt || 0 }); }
  for (const k of recs.order) { const r = recs.rec[k]; if (!r || !(r.playedAt > sp.from && r.playedAt <= sp.to) || (r.comp.kind !== 'cup' && !(r.comp.kind === 'league' && sp.hk == null))) continue; const me = r.mine === 'home' ? 0 : 1; const f = r.comp.kind === 'cup' ? Cups.findFix(s, r.fixtureId)?.f : undefined;
    const def = (c: typeof r.home, mine: boolean) => (mine ? s.club : { ...G.clubDef(s, c.id), name: c.name, short: c.short }); const pen = r.pens ? r.pens[me] - r.pens[1 - me] : 0;
    out.push({ key: `r:${k}`, rk: k, comp: r.comp.kind === 'cup' ? Cups.CUP_NAME_TR[r.comp.name as 'national'] || String(r.comp.name) : String(r.comp.name || lg.names.tr), home: def(r.home, me === 0), away: def(r.away, me === 1), score: r.score, pens: r.pens, res: r.score[0] === r.score[1] && pen ? (pen > 0 ? 'W' : 'L') : resOf(r.score[me], r.score[1 - me]), date: r.comp.kind === 'cup' ? (f && (f as any).day != null ? gd(r.season, (f as any).day, tr) : new Date(r.playedAt).toLocaleDateString(tr ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })) : gd(r.season, S.matchDay(r.round), tr), at: r.playedAt }); }
  return out.sort((a, b) => b.at - a.at);
}

// ---------------------------------------------------------------- finans (yalnız kasa defteri)
export type FinId = 'match' | 'sponsor' | 'sales' | 'prizes' | 'otherIn' | 'wages' | 'fac' | 'buy' | 'otherOut';
export const FIN_TXT: Record<FinId, [string, string]> = { match: ['Maç ve bilet gelirleri', 'Match & ticket income'], sponsor: ['Sponsorluk gelirleri', 'Sponsorship'], sales: ['Transfer gelirleri', 'Transfer income'], prizes: ['Kazanılan ödüller', 'Prizes'], otherIn: ['Diğer gelirler', 'Other income'], wages: ['Futbolcu maaşları', 'Player wages'], fac: ['Tesis giderleri', 'Facility costs'], buy: ['Transfer harcamaları', 'Transfer spending'], otherOut: ['Diğer giderler', 'Other expenses'] };
const IN: Record<string, FinId> = { tickets: 'match', combine: 'match', food: 'match', parking: 'match', vip: 'match', sponsor: 'sponsor', sales: 'sales', loanIn: 'sales', prizes: 'prizes' };
const OUT: Record<string, FinId> = { wages: 'wages', maint: 'fac', stadiumStaff: 'fac', upgrades: 'fac', biz: 'fac', transfers: 'buy' };
export interface Fin { rows: { id: FinId; amt: number; subs: { label: string; amt: number }[] }[]; inc: number; exp: number; net: number }
export function finance(s: Save, spans: Span[]): Fin {
  const g = new Map<FinId, Map<string, number>>(); let inc = 0, exp = 0;
  for (const l of ((s as any).eco?.ledger || []) as { id: number; cat: string; amt: number }[]) { if (!l.amt || !spans.some((x) => x.lf != null && l.id >= x.lf && l.id < x.lt)) continue; if (l.amt > 0) inc += l.amt; else exp -= l.amt; const id = l.amt > 0 ? IN[l.cat] || 'otherIn' : OUT[l.cat] || 'otherOut'; const m = g.get(id) || new Map(); m.set(l.cat, (m.get(l.cat) || 0) + l.amt); g.set(id, m); }
  const lb = (c: string) => { const k = `ledger.${c}`, v = t(k); return v === k ? t('ledger.other') : v; };
  return { rows: (Object.keys(FIN_TXT) as FinId[]).filter((k) => g.has(k)).map((id) => { const subs = [...g.get(id)!].map(([c, amt]) => ({ label: lb(c), amt })); return { id, amt: subs.reduce((a, x) => a + x.amt, 0), subs }; }), inc, exp, net: inc - exp };
}

// ---------------------------------------------------------------- kategoriler
export type CatId = 'matches' | 'training' | 'squad' | 'transfer' | 'finance' | 'stadium' | 'clan' | 'honors' | 'alerts';
export const CATS: Record<CatId, { tr: string; en: string; icon: string; color: string }> = {
  matches: { tr: 'Maç Sonuçları', en: 'Match results', icon: 'ball', color: '#4aa3ff' }, training: { tr: 'Antrenman', en: 'Training', icon: 'dumbbell', color: '#37d67a' }, squad: { tr: 'Takım ve Futbolcular', en: 'Squad', icon: 'team', color: '#5fd4e6' }, transfer: { tr: 'Transfer', en: 'Transfers', icon: 'swap', color: '#b48bff' }, finance: { tr: 'Finans', en: 'Finance', icon: 'coin', color: '#f6c647' },
  stadium: { tr: 'Stadyum ve Tesisler', en: 'Stadium & facilities', icon: 'stadium', color: '#ff9f4a' }, clan: { tr: 'Klan Savaşları', en: 'Clan wars', icon: 'shield', color: '#7c9cff' }, honors: { tr: 'Başarılar ve Ödüller', en: 'Honours & rewards', icon: 'trophy', color: '#ffd76a' }, alerts: { tr: 'Önemli Uyarılar', en: 'Important alerts', icon: 'warn', color: '#ff6b6b' },
};
export interface Item { key: string; title: string; at?: number; go?: string; params?: any; tone?: 'pos' | 'neg' | 'neu'; amt?: number; /** Aynı metinli kayıt sayısı */ rep?: number; /** Aynı savaşın önceki bildirimleri */ notes?: Item[] }
export interface WarCard { key: string; at: number; res?: Res; sc?: [number, number]; g?: [number, number]; me?: ClanMini; op: ClanMini; notes: Item[] }
export interface Cat { id: CatId; n: number; lines: string[]; items: Item[]; wars?: WarCard[]; wdl?: { w: number; d: number; l: number }; /** Bitmiş savaşların, listedeki bir savaşa bağlanamayan eski bildirimleri */ old?: Item[] }
export interface Imp { key: string; pid?: string; icon: string; title: string; sub: string; go: string; params?: any }
export interface Champ { id: string; cup: string; season: number; sub: string; prize: number }
export interface Report { mins: number; total: number; matches: MatchCard[]; trainings: number; fin: Fin; cats: Cat[]; imp: Imp[]; champs: Champ[]; other: number }

const SQUAD = /^news\.(injuryNew|redCard|returned|disc\.|press\.kept|captain|wage|debut|milestone)/;
function catFor(e: NEntry): CatId | 'skip' | null {
  const k = e.key || '', id = e.id;
  if (id.startsWith('d:') || id.startsWith('away:') || id.startsWith('m:') || id.startsWith('mt:') || k === 'news.cupAuto' || k === 'news.newsUnread') return 'skip'; // durum bildirimi / maç kartı olarak gösterilen kayıt
  if (id.startsWith('tr:') || id.startsWith('gen:')) return 'training'; if (id.startsWith('inj:') || id.startsWith('trinj:') || SQUAD.test(k)) return 'squad';
  if (/^news\.(champion|cupChampion|award|promoted)/.test(k) || id.startsWith('al:gift:') || /^(wkr:|modrew:|champ|prize)/.test(e.k || '')) return 'honors';
  if (/^news\.(press\.broken|contractExpired|staffLeft|boycott|crisis|relegated)/.test(k)) return 'alerts';
  if (/^news\.(job\.stadium|stadium|stt|maintDone|bizDone)/.test(k)) return 'stadium'; if (e.cat === 'transfer' || /^news\.job\.(scout|analysis)/.test(k)) return 'transfer';
  if (e.cat === 'finance') return 'finance'; if (e.cat === 'clan') return 'clan'; if (e.cat === 'training') return 'training'; if (e.cat === 'team') return 'squad'; if (e.tone === 'neg' && e.cat !== 'match') return 'alerts'; return null;
}
const whoOf = (e: NEntry) => String(e.p?.name || (e.body || '').split(' · ')[0].replace(/ (yeniden oynayabilir|is available again)\.?$/, '') || '');
/** Başlık + metin: metin başlığı zaten yineliyorsa başlık ikinci kez yazılmaz. */
export function joinTitle(title: string, body?: string): string {
  const a = title.trim(), b = (body || '').trim(); if (!b) return a; const q = (x: string) => x.toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); const x = q(a).split(' '), y = q(b).split(' '); /* metin başlığı içeriyor ya da aynı sözlerle başlıyor ("Klan savaşı… : Klan savaşının…") */ if (q(b).includes(q(a)) || (x.length > 1 && y.length > 1 && x[0] === y[0] && x[1].slice(0, 4) === y[1].slice(0, 4))) return b;
  return `${a}${/[.!?:…]$/.test(a) ? ' ' : ': '}${b}`;
}
/** Aynı metin + aynı hedef tek satırda toplanır (kayıtlar silinmez; sayısı yazılır). */
export function foldSame(l: Item[]): Item[] { const m = new Map<string, Item>(); for (const x of l) { const k = x.amt || x.notes ? x.key : `${x.title}|${x.go || ''}|${JSON.stringify(x.params || '')}`; const o = m.get(k); if (o) o.rep = (o.rep || 1) + 1; else m.set(k, { ...x }); } return [...m.values()]; }
export interface Ctx { tr?: boolean; news?: (n: { key: string; p?: any }) => string; srv?: (e: SrvEv) => string; now?: number }
export function buildReport(s: Save, c: Ctx = {}): Report {
  const tr = c.tr !== false, L = (a: string, b: string) => (tr ? a : b); const rep = repOf(s) || { spans: [] }; const sp = rep.spans; const inSp = (at: number) => sp.some((x) => at > x.from && at <= x.to); const log = ((s as any).nlog || []) as NEntry[]; const extra = new Set(rep.news || []);
  const B: Record<CatId, Item[]> = { matches: [], training: [], squad: [], transfer: [], finance: [], stadium: [], clan: [], honors: [], alerts: [] }; let other = 0; const cnt: Record<string, number> = {}; const inc = (k: string) => { cnt[k] = (cnt[k] || 0) + 1; }; const once = new Set<string>();
  const text = (e: NEntry) => (e.title ? (/^(tr|gen|inj|trinj):/.test(e.id) ? e.body || e.title : joinTitle(e.title, e.body)) : e.key ? (c.news ? c.news({ key: e.key, p: e.p }) : t(e.key, e.p)) : '');
  // maçlar
  const seenM = new Set<string>(); const matches: MatchCard[] = []; for (const x of [...sp].reverse()) for (const m of newMatches(s, x, tr)) { const k = m.rk || m.key; if (!seenM.has(k)) { seenM.add(k); matches.push(m); } }
  // süreli işler
  const jobs = (rep.jobs || []).map((id) => jobsOf(s).find((j) => j.id === id)).filter(Boolean) as S.TimedJob[]; const hasStad = jobs.some((j) => j.kind === 'stadium' || j.kind === 'stadsys');
  const rowsIn = log.filter((e) => !e.grp && (inSp(e.at) || extra.has(e.id))); const hasNews = (re: RegExp) => rowsIn.some((e) => re.test(e.key || ''));
  for (const j of jobs) { const it: Item = { key: `j:${j.id}`, title: L(`${jobName(j, true)} tamamlandı.`, `${jobName(j, false)} completed.`), tone: 'pos' };
    if (j.kind === 'stadium' || j.kind === 'stadsys') { inc('up'); B.stadium.push({ ...it, go: j.kind === 'stadium' ? 'stadium' : 'stadiumSystems' }); } else if (j.kind === 'training') { inc('tr'); B.training.push({ ...it, go: 'training' }); } else if (!hasNews(/^news\.job\.(scout|analysis)/)) { inc('scout'); B.transfer.push({ ...it, go: 'jobs' }); } }
  const wn = new Map<string, Item[]>(), over = new Set((rep.wars || []).map((x) => x.id)), ended = new Set<string>();
  // bildirim günlüğü
  for (const e of rowsIn) { const cat = catFor(e); if (cat === 'skip') continue; if (!cat) { other++; continue; } const wk = warKey(e.k); if (wk) { const l = wn.get(wk.id) || []; l.push({ key: e.id, title: text(e), at: e.at, go: 'clanWar', tone: 'neu' }); wn.set(wk.id, l); if (/^(wdone|wr|wready)$/.test(wk.t)) over.add(wk.id); if (/^(wdone|wr)$/.test(wk.t)) ended.add(wk.id); continue; }
    const k = e.key || ''; if (hasStad && /^news\.(job\.stadium|stadiumUp)/.test(k)) continue;
    const ty = e.id.startsWith('gen:') ? 'gen' : e.id.startsWith('tr:') ? (e.icon === 'heart' ? 'rest' : 'tr') : e.id.startsWith('inj:') || k === 'news.disc.healed' || k === 'news.returnedInj' ? 'heal' : e.id.startsWith('trinj:') || k === 'news.injuryNew' ? 'inj' : k === 'news.disc.ended' || k === 'news.returnedBan' ? 'ban' : k === 'news.redCard' ? 'red' : k === 'news.transferIn' ? 'in' : k === 'news.transferOut' ? 'out' : cat;
    if (ty === 'heal' || ty === 'inj' || ty === 'ban') { const q = `${ty}:${whoOf(e)}`; if (once.has(q)) continue; once.add(q); } /* aynı futbolcunun aynı gelişmesi iki kayıttan gelebilir */
    inc(ty); B[cat].push({ key: e.id, title: text(e), at: e.at, go: e.go, params: e.params, tone: e.tone }); }
  // klan (sunucu)
  const evW = (rep.srv || []).filter((e) => e.type === 'war_result'); const sum = sp.reduce((a, x) => ({ n: a.n + (x.wars?.n || 0), w: a.w + (x.wars?.w || 0), d: a.d + (x.wars?.d || 0), l: a.l + (x.wars?.l || 0) }), { n: 0, w: 0, d: 0, l: 0 });
  const byT = (a: Item, b: Item) => (b.at || 0) - (a.at || 0); const notesOf = (id: string) => (wn.get(id) || []).sort(byT); const wars: WarCard[] = []; const took = new Set<string>(); const card = (x: WarRow) => { took.add(x.id); wars.push({ key: `war:${x.id}`, at: x.at, res: x.res, sc: x.sc, g: x.g, me: x.me, op: x.op, notes: notesOf(x.id) }); };
  for (const x of rep.wars || []) if (inSp(x.at) || ended.has(x.id)) card(x);
  for (const e of evW) { const d = e.data || {}; const same = (x: WarRow) => Math.abs(x.at - e.ts) < NEAR && x.sc[0] === d.mine && x.sc[1] === d.theirs && (!d.opponent || x.op.n === d.opponent); const hit = (rep.wars || []).filter(same); const free = hit.find((x) => !took.has(x.id)); if (free) card(free); else if (!hit.length) { const q = String(d.result || '').toUpperCase()[0]; wars.push({ key: e.key, at: e.ts, res: q === 'W' || q === 'D' || q === 'L' ? q : undefined, sc: d.mine != null ? [d.mine, d.theirs] : undefined, op: { n: String(d.opponent || L('Rakip klan', 'Opponent')) }, notes: [] }); } }
  wars.sort((a, b) => b.at - a.at);
  for (const e of rep.srv || []) if (e.type !== 'war_result') { B.clan.push({ key: e.key, title: c.srv ? c.srv(e) : e.type, at: e.ts, go: e.go, tone: e.kind === 'finance' ? 'pos' : 'neu', amt: e.kind === 'finance' ? e.data?.amount : undefined }); inc('clanEv'); }
  if (!wars.length) sp.flatMap((x) => x.wars?.names || []).slice(0, 20).forEach((n, i) => B.clan.push({ key: `w:${i}`, title: `${L('Klan savaşı', 'Clan war')}: ${n}`, go: 'clanWar' }));
  /* süren savaş: tek satır (en yeni bildirim), öncekiler altında; bitmiş savaşın eski bildirimleri özete girmez, ayrıntıda durur */
  const old: Item[] = []; for (const id of wn.keys()) { if (took.has(id)) continue; const l = notesOf(id); if (over.has(id)) old.push(...l); else B.clan.push({ ...l[0], ...(l.length > 1 ? { notes: l.slice(1) } : {}) }); } old.sort(byT);
  const nWar = Math.max(sum.n, wars.length, ended.size); const cw = (q: Res) => wars.filter((x) => x.res === q).length; const wdlN = wars.length >= sum.n ? { w: cw('W'), d: cw('D'), l: cw('L') } : { w: sum.w, d: sum.d, l: sum.l };
  // şampiyonluklar (müze) + bağlı ödül (deftere ZATEN işlenmiş tutar)
  const led = ((s as any).eco?.ledger || []) as { key?: string; amt: number }[]; const champs: Champ[] = []; for (const x of sp) if (x.ar != null) for (const a of arch(s).slice(x.ar)) if (a.place === 'champion' && !champs.some((q) => q.id === a.id)) champs.push({ id: a.id, cup: a.cup, season: a.season, sub: a.opp ? `${L('Final', 'Final')}: ${G.clubDef(s, a.opp)?.name || a.opp} ${a.score || ''}` : a.league ? `${a.league.pts} ${L('puan', 'pts')}` : '', prize: led.filter((l) => l.key === (a.cup === 'league' ? `prize:${a.season}` : `prz:${a.cup}:${a.id}:p1`)).reduce((q, l) => q + l.amt, 0) });
  const packs = ((((s as any).packs?.inv || []) as { id: string; boughtAt: number; source: string }[]).filter((p) => inSp(p.boughtAt) && p.source !== 'store')); if (packs.length) { cnt.pack = packs.length; B.honors.push({ key: 'packs', title: L(`${packs.length} futbolcu paketi kazandın.`, `${packs.length} player pack(s) won.`), go: 'packs', tone: 'pos' }); }
  const fin = finance(s, sp);
  // özet cümleleri
  const n = (k: string) => cnt[k] || 0; const Ln = (o: [string, string, string][]) => o.filter(([k]) => n(k) > 0).map(([k, a, b]) => `${n(k)} ${L(a, b)}`); const w = matches.filter((m) => m.res === 'W').length, l = matches.filter((m) => m.res === 'L').length, d = matches.length - w - l;
  const wdl = (a: number, b: number, q: number) => [a && L(`${a} galibiyet`, `${a} W`), b && L(`${b} beraberlik`, `${b} D`), q && L(`${q} mağlubiyet`, `${q} L`)].filter(Boolean).join(', '); const money = (x: number) => Math.round(x).toLocaleString(tr ? 'tr-TR' : 'en-GB');
  const rest = (cat: CatId, ks: string[], a: string, b: string) => { const x = B[cat].length - ks.reduce((q, k) => q + n(k), 0); return x > 0 ? [`${x} ${L(a, b)}`] : []; };
  const lines: Record<CatId, string[]> = {
    matches: matches.length ? [L(`${matches.length} maç otomatik oynandı.`, `${matches.length} match(es) played automatically.`), wdl(w, d, l)] : [],
    training: Ln([['tr', 'antrenman tamamlandı.', 'training session(s) completed.'], ['gen', 'futbolcunun GEN seviyesi yükseldi.', 'player(s) gained OVR.'], ['rest', 'futbolcu dinlenerek toparlandı.', 'player(s) rested.']]),
    squad: [...Ln([['heal', 'futbolcu iyileşti.', 'player(s) recovered.'], ['inj', 'futbolcu sakatlandı.', 'player(s) injured.'], ['ban', 'futbolcunun cezası bitti.', 'suspension(s) served.'], ['red', 'kırmızı kart görüldü.', 'red card(s).']]), ...rest('squad', ['heal', 'inj', 'ban', 'red'], 'diğer kadro gelişmesi.', 'other squad update(s).')],
    transfer: [...Ln([['in', 'futbolcu kadroya katıldı.', 'player(s) joined.'], ['out', 'futbolcu ayrıldı.', 'player(s) left.']]), ...rest('transfer', ['in', 'out'], 'transfer gelişmesi.', 'transfer update(s).')],
    finance: fin.rows.length ? [`${L('Net değişim', 'Net change')}: ${fin.net >= 0 ? '+' : '−'}${money(Math.abs(fin.net))}`] : Ln([['finance', 'finansal gelişme.', 'financial update(s).']]),
    stadium: [...Ln([['up', 'tesis geliştirmesi tamamlandı.', 'facility upgrade(s) completed.']]), ...rest('stadium', ['up'], 'tesis gelişmesi.', 'facility update(s).')],
    clan: [...(nWar ? [L(`${nWar} klan savaşı sonuçlandı.`, `${nWar} clan war(s) finished.`)] : []), ...((x) => (x > 0 ? [`${x} ${L('klan gelişmesi.', 'clan update(s).')}`] : []))(B.clan.filter((i) => !i.key.startsWith('w:')).length)],
    honors: [...(champs.length ? [L(`${champs.length} şampiyonluk kazandın.`, `${champs.length} title(s) won.`)] : []), ...((x) => (x > 0 ? [`${x} ${L('ödül ve başarı.', 'reward(s).')}`] : []))(B.honors.length)], alerts: B.alerts.length ? [`${B.alerts.length} ${L('uyarı', 'alert(s)')}`] : [],
  };
  const num: Record<CatId, number> = { matches: matches.length, training: B.training.length, squad: B.squad.length, transfer: B.transfer.length, finance: fin.rows.length ? fin.rows.length : B.finance.length, stadium: B.stadium.length, clan: nWar + B.clan.filter((i) => !i.key.startsWith('w:')).length, honors: B.honors.length + champs.length, alerts: B.alerts.length };
  const order: CatId[] = ['matches', 'finance', 'training', 'squad', 'transfer', 'stadium', 'clan', 'honors', 'alerts'];
  const cats = order.filter((k) => num[k] > 0 || B[k].length > 0 || (k === 'clan' && old.length > 0)).map((id) => ({ id, n: num[id], lines: lines[id], items: foldSame(B[id].sort(byT)), ...(id === 'clan' ? { wars, old, ...(wdlN.w + wdlN.d + wdlN.l ? { wdl: wdlN } : {}) } : {}) }));
  return { mins: sp.reduce((a, x) => a + Math.max(0, Math.round((x.to - x.from) / 60000)), 0), total: cats.reduce((a, k) => a + (k.id === 'finance' ? B.finance.length : k.n), 0), matches, trainings: n('tr'), fin, cats, imp: important(s, B, tr), champs, other };
}

/** Müdahale bekleyenler: kaydın ŞU ANKİ durumundan (çözülen iş listeden kendiliğinden düşer). */
export function important(s: Save, B: Record<CatId, Item[]>, tr = true): Imp[] {
  const L = (a: string, b: string) => (tr ? a : b); const m = (x: number) => Math.round(x).toLocaleString(tr ? 'tr-TR' : 'en-GB'); const o: Imp[] = []; const P = (id: string) => s.players.find((p) => p.id === id);
  if (G.seasonOver(s) && !(s as any).pendingClub) o.push({ key: 'season', icon: 'trophy', title: L('Sezon tamamlandı', 'Season finished'), sub: L('Sezon sonu ekranını aç', 'Open the season-end screen'), go: 'seasonEnd' });
  for (const x of s.offers || []) { const p = P(x.playerId); if (p) o.push({ key: `of:${x.id}`, pid: p.id, icon: 'swap', title: L('Yeni transfer teklifi', 'New transfer offer'), sub: `${x.club} · ${m(x.price)} ${L('Altın', 'Gold')}`, go: 'offers' }); }
  for (const e of ((s as any).nlog || []) as NEntry[]) if (e.pend && !e.arch && /^td:/.test(e.k || '')) o.push({ key: e.id, icon: 'swap', title: e.title || L('Transfer teklifi', 'Transfer offer'), sub: e.body || '', go: e.go || 'gmarket', params: e.params });
  for (const r of ((s as any).wage?.reqs || []) as { id: string; pid: string; status: string; cur: number; ask: number; counter?: number }[]) { const p = P(r.pid); if (r.status === 'open' && p) o.push({ key: `wr:${r.id}`, pid: p.id, icon: 'handshake', title: L('Maaş artışı talebi', 'Wage request'), sub: `${m(r.cur)} → ${m(r.counter ?? r.ask)} ${L('Altın', 'Gold')}`, go: 'wageReq' }); }
  const hurt = new Set(B.squad.filter((i) => /^trinj:/.test(i.key)).map((i) => i.params?.pid)); const txt = B.squad.map((i) => i.title).join('|');
  for (const p of s.players) if (p.injury && (hurt.has(p.id) || txt.includes(p.name))) o.push({ key: `in:${p.id}`, pid: p.id, icon: 'injury', title: L('Sakatlandı', 'Injured'), sub: L(`Yaklaşık ${p.injury.matchesLeft} maç oynayamaz`, `Out ~${p.injury.matchesLeft} match(es)`), go: 'health', params: { pid: p.id } });
  if (warnContracts(s)) for (const p of s.players) if ((p as any)._loanLeft == null && p.contract.seasonsLeft <= 1 && ((s as any).cstat?.[p.id]?.season !== s.season || !['renewed', 'leaving'].includes((s as any).cstat[p.id].st))) o.push({ key: `ct:${p.id}`, pid: p.id, icon: 'handshake', title: L('Sözleşmesi bitiyor', 'Contract ending'), sub: L('Sezon sonunda serbest kalır', 'Leaves at season end'), go: 'contracts', params: { pid: p.id } });
  if (B.alerts.some((i) => i.go === 'press')) o.push({ key: 'prom', icon: 'press', title: L('Verdiğin söz tutulmadı', 'A promise was broken'), sub: L('Basın ve söz takibini aç', 'Open press & promises'), go: 'press' });
  for (const x of ((s as any).eco?.sponsors?.active || []) as { id: string; brand: string; seasonsLeft: number }[]) if (x.seasonsLeft <= 1) o.push({ key: `sp:${x.id}`, icon: 'handshake', title: L('Sponsorluk bitiyor', 'Sponsorship ending'), sub: x.brand, go: 'sponsors' });
  return o;
}
/** Sözleşme uyarısı yalnız mevcut uyarı takvimi (10/5/1 gün) başladıysa gösterilir. */
const warnContracts = (s: Save) => G.notifications(s).some((n) => n.key === 'notif.contractWarn');
export const duration = (mins: number, tr = true): string => { const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60; const a = (n: number, x: string, y: string) => (n ? `${n} ${tr ? x : y}` : ''); return (d ? [a(d, 'gün', 'd'), a(h, 'sa', 'h')] : [a(h, 'sa', 'h'), a(m, 'dk', 'm')]).filter(Boolean).join(' ') || (tr ? '1 dk' : '1m'); };
