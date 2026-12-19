// 34/64 sözleşme merkezi: sözleşme GERÇEKTEN 0'a düşer (en az 1'de kilitlenmez); takvime bağlı vade (gün), maaş talebi, kabul/karşı teklif, ön uyarı, serbest pazar,
// ön sözleşme (rakip oyuncular, sonraki sezon), geçmiş kulüp/maaş kaydı; aynı oyuncunun iki sözleşmesi oluşmaz (yenileme mevcut kaydı değiştirir).
import * as S from '@fi/shared';
import type { Player } from '@fi/shared';
import type { Save } from './state';
import { MY_ID, world, leagueOf } from './state';
import * as C from './club';
import * as Bank from './bank';
import * as WM from './worldmkt';
import { calRead } from './calendar';

export const SEASON_DAYS = 365, WARN_DAYS = 30, URGENT_DAYS = 7, MIN_SQUAD = 16, MAX_YEARS = 4, PRE_BONUS_WEEKS = 4;
export interface PreContract { id: string; season: number; salary: number; seasons: number; bonus: number; from: string | null }
export interface ContractLog { id: string; name: string; season: number; round: number; kind: 'renew' | 'expire' | 'pre' | 'autofill' | 'release'; salary: number; seasons: number; club?: string }
export interface CState { pre: PreContract[]; log: ContractLog[] }
export const cOf = (s: Save): CState => { const a = s as any; return (a.contracts ||= { pre: [], log: [] } as CState); };
const rounds = (s: Save) => Math.max(1, ...s.fixtures.map((f) => f.round));
/** Sözleşmenin bitiş gününe kalan gün: (kalan sezon − 1) × 365 + sezon sonuna kalan gün. */
export const daysLeft = (s: Save, p: { contract: { seasonsLeft: number } }) => Math.max(0, (p.contract.seasonsLeft - 1) * SEASON_DAYS + (S.seasonEndDay(rounds(s)) - calRead(s).day));
export type CStatus = 'ok' | 'warn' | 'urgent' | 'expired';
export const statusOf = (s: Save, p: { contract: { seasonsLeft: number } }): CStatus => { if (p.contract.seasonsLeft <= 0) return 'expired'; const d = daysLeft(s, p); return d <= URGENT_DAYS ? 'urgent' : d <= WARN_DAYS ? 'warn' : 'ok'; };
const mood = (p: Player) => (p.morale >= 70 ? 0.98 : p.morale >= 45 ? 1.04 : 1.14);
/** Maaş talebi: piyasa değerine göre haftalık maaş × moral çarpanı × (oyuncu iyi performans gösterdiyse) form çarpanı; asla mevcut maaşın %90'ının altında olmaz. */
/** Performans çarpanı (0.88–1.30): 5+ maçta sezon ortalama puanı ve gol+asist katkısı; az oynadıysa form. İyi oynayan pahalılaşır, kötü oynayan ucuzlar. */
export function perfFactor(p: Player) { const st = p.stats; if (st && st.apps >= 5) { const avg = st.ratingSum / st.apps; const inv = (st.goals + st.assists) / st.apps; return Math.max(0.88, Math.min(1.3, Math.round((1 + (avg - 6.5) * 0.12 + (inv >= 0.5 ? 0.05 : 0)) * 100) / 100)); } return p.form >= 70 ? 1.06 : p.form < 40 ? 0.95 : 1; }
export function demand(s: Save, p: Player, seasons = 2) { const dev = 1 + S.BALANCE.contract.devStep * Math.min(5, Math.max(0, (p as any).stars || 0)); const base = S.weeklySalary(p.marketValue) * mood(p) * perfFactor(p) * dev; const formula = Math.round(base / 10) * 10; /* V4.3.128: "mevcut maaşın %90'ı" tabanı eski (V4.3.115-) şişkin maaşları yenilemeye taşıyordu (99 GEN: ~24 mn). Taban yalnız formül fiyatının en çok %15 üstüne kadar uygulanır; imzalı mevcut sözleşme DEĞİŞMEZ. */ return Math.max(formula, Math.min(Math.round(p.contract.salary * 0.9), Math.round((formula * 1.15) / 10) * 10)); }
/** İmza bedeli (onaydan ÖNCE ekranda gösterilen tam tutar): haftalık maaş × süreye göre katsayı. 1/2/3/4 sezon farklı fiyatlıdır; maaş ayrıca haftalık düşülmez (çift tahsilat yok). */
export const fee = (salary: number, seasons: number) => S.contractFee(salary, seasons);
export function offer(s: Save, id: string, o: { salary: number; seasons: number }): { status: 'accepted' | 'counter' | 'refused'; salary?: number; err?: string } {
  const p = s.players.find((x) => x.id === id); if (!p || (p as any)._loanLeft != null) return { status: 'refused', err: 'common.error' }; const seasons = Math.min(MAX_YEARS, Math.max(1, Math.round(o.seasons))); if (p.contract.seasonsLeft + seasons > 5) return { status: 'refused', err: 'detail.contractMax' };
  const need = demand(s, p, seasons); if (o.salary < need * 0.97) return { status: 'counter', salary: need };
  const bonus = fee(Math.round(o.salary), seasons); if (s.money < bonus) return { status: 'refused', err: 'transfer.noMoney' };
  C.book(s, { cat: 'contracts', amt: -bonus, key: `renew:${id}:${s.season}:${s.round}:${p.contract.seasonsLeft}`, note: 'renew' }); // imza primi, tek ödeme
  p.contract = { salary: Math.round(o.salary), seasonsLeft: p.contract.seasonsLeft + seasons }; p.marketValue = S.marketValue(p.ovr, p.age, p.potential, p.contract.seasonsLeft, p.form); const w = WM.wmOf(s); const m = w.moves[id]; if (m) { m.salary = p.contract.salary; m.seasonsLeft = p.contract.seasonsLeft; }
  cOf(s).log.unshift({ id, name: p.name, season: s.season, round: s.round, kind: 'renew', salary: p.contract.salary, seasons: p.contract.seasonsLeft }); C.onExtend(s, p); return { status: 'accepted', salary: p.contract.salary };
}
/** Ön sözleşme adayları: diğer kulüplerde SON sözleşme sezonundaki oyuncular (sezon sonunda serbest kalacaklar). */
export function preCandidates(s: Save, limit = 30): { p: Player; club: string | null; demand: number }[] {
  const out: { p: Player; club: string | null; demand: number }[] = []; const taken = new Set(cOf(s).pre.map((x) => x.id)); const lg = leagueOf(s.leagueId);
  for (const r of WM.search(s, { minOvr: lg.baseOvr - 8, limit: 800 })) { const p = r.p; if (r.club === MY_ID || r.club === null || taken.has(p.id)) continue; if (WM.contractOf(s, p.id)!.seasonsLeft !== 1) continue; out.push({ p, club: r.club, demand: Math.round(S.weeklySalary(p.marketValue) * 1.1 / 10) * 10 }); if (out.length >= limit) break; }
  return out;
}
export function signPre(s: Save, id: string, o: { salary: number; seasons: number }): { ok: boolean; err?: string } {
  const c = preCandidates(s, 800).find((x) => x.p.id === id); if (!c) return { ok: false, err: 'transfer.unknown' }; if (cOf(s).pre.some((x) => x.id === id)) return { ok: false, err: 'transfer.already' }; if (o.salary < c.demand * 0.97) return { ok: false, err: 'contract.low' };
  const bonus = o.salary * PRE_BONUS_WEEKS; if (s.money < bonus) return { ok: false, err: 'transfer.noMoney' }; { const g = Bank.transferGate(s, bonus); if (!g.ok) return g; } C.book(s, { cat: 'transfers', amt: -bonus, key: `pre:${id}:${s.season}`, note: 'precontract' });
  cOf(s).pre.push({ id, season: s.season + 1, salary: Math.round(o.salary), seasons: Math.min(MAX_YEARS, Math.max(1, o.seasons)), bonus, from: c.club }); cOf(s).log.unshift({ id, name: c.p.name, season: s.season, round: s.round, kind: 'pre', salary: Math.round(o.salary), seasons: o.seasons, club: c.club || undefined }); return { ok: true };
}
const news = (s: Save, key: string, tone: 'pos' | 'neg' | 'neu', p: Record<string, string | number>, ev: string) => S.pushNews(C.ensureEco(s), { key, tone, icon: 'handshake', cat: 'club', go: 'contracts', p, ev }, s.season, s.round, true);
/** Sezon geçişi (season++ sonrası, yaş/sözleşme azaltmadan SONRA çağrılır): bitenler serbest kalır, ön sözleşmeler uygulanır, bot sözleşmeleri dönüşür, kadro dolgusu. */
export function rollover(s: Save, expiredBefore: Player[]) {
  const cs = cOf(s);
  for (const p of expiredBefore) { WM.adopt(s, p, MY_ID); WM.claim(s, p.id, MY_ID, null, { kind: 'release', fee: 0 }); cs.log.unshift({ id: p.id, name: p.name, season: s.season, round: 1, kind: 'expire', salary: p.contract.salary, seasons: 0 }); news(s, 'news.contractExpired', 'neg', { name: p.name }, `cexp:${s.season}:${p.id}`); }
  for (const pc of cs.pre.filter((x) => x.season === s.season)) { const own = WM.ownerOf(s, pc.id); const pl = WM.playerOf(s, pc.id);
    const ok = pl && own === pc.from && own !== MY_ID && s.players.length < 40 && // kulüp değiştirdiyse ön sözleşme geçersiz (prim iade)
       WM.claim(s, pc.id, own === undefined ? null : own, MY_ID, { kind: 'free', fee: pc.bonus, salary: pc.salary, seasonsLeft: pc.seasons }).ok;
    if (ok && pl) { s.players.push({ ...pl, contract: { salary: pc.salary, seasonsLeft: pc.seasons }, fitness: 100, ...({ _src: 'normal_transfer' } as object) }); (s.purchases ||= {} as any)[pc.id] = { cost: pc.bonus, value: pl.marketValue }; news(s, 'news.preSigned', 'pos', { name: pl.name }, `pre:${s.season}:${pc.id}`); }
    else { C.book(s, { cat: 'transfers', amt: pc.bonus, key: `prefund:${pc.id}:${s.season}`, note: 'precontract refund' }); news(s, 'news.preFailed', 'neu', { name: pl?.name || pc.id }, `prefail:${s.season}:${pc.id}`); } }
  cs.pre = cs.pre.filter((x) => x.season > s.season);
  // botlar: son sezonundaki oyuncuların ~%10'u yenilenmez → serbest pazar
  for (const r of WM.search(s, { limit: 4000 })) { const own = r.club; if (own === null || own === MY_ID) continue; const prev = WM.contractOf(s, r.p.id)!.seasonsLeft; const wasLast = ((WM.baseSeasonsLeft(r.p.id, s.season - 1)) === 1) && !WM.wmOf(s).moves[r.p.id]; if (wasLast && S.hashString(`lapse:${r.p.id}:${s.season}`) % 10 === 0 && cs.pre.every((x) => x.id !== r.p.id)) WM.claim(s, r.p.id, own, null, { kind: 'release' }); void prev; }
  // kadro kuralı: en az MIN_SQUAD; eksik kalırsa serbest pazardan en ucuz uygun oyuncular 1 sezonluk alınır
  let need = MIN_SQUAD - s.players.length; if (need > 0) { const free = WM.search(s, { free: true, limit: 400 }).sort((a, b) => a.p.marketValue - b.p.marketValue); const gk = s.players.filter((p) => p.position === 'GK').length; const picks: Player[] = []; if (gk < 2) { const g = free.find((x) => x.p.position === 'GK'); if (g) picks.push(g.p); } for (const f of free) { if (picks.length >= need) break; if (!picks.includes(f.p)) picks.push(f.p); }
    for (const p of picks) { const sal = Math.round(S.weeklySalary(p.marketValue) * 1.1 / 10) * 10; if (WM.claim(s, p.id, null, MY_ID, { kind: 'free', salary: sal, seasonsLeft: 1 }).ok) { s.players.push({ ...p, contract: { salary: sal, seasonsLeft: 1 }, fitness: 100 }); cs.log.unshift({ id: p.id, name: p.name, season: s.season, round: 1, kind: 'autofill', salary: sal, seasons: 1 }); news(s, 'news.autoFill', 'neu', { name: p.name }, `fill:${s.season}:${p.id}`); } } }
  if (cs.log.length > 80) cs.log.length = 80;
}
/** Bitişi yaklaşan oyuncular (ön uyarı): 30 gün ve altı. */
export const expiring = (s: Save) => s.players.filter((p) => (p as any)._loanLeft == null && statusOf(s, p) !== 'ok').sort((a, b) => daysLeft(s, a) - daysLeft(s, b));
export const squadRule = (s: Save) => { const leaving = s.players.filter((p) => (p as any)._loanLeft == null && p.contract.seasonsLeft <= 1).length; return { leaving, after: s.players.length - leaving, min: MIN_SQUAD, autoFill: s.players.length - leaving < MIN_SQUAD }; };
void world;

/** Sezon sonunda bitecek sözleşmeler: kullanıcıya uzatma sorulur (süre ve fiyat önceden görünür), uzatılmayan ayrılır. */
export const renewalList = (s: Save) => s.players.filter((p) => (p as any)._loanLeft == null && p.contract.seasonsLeft <= 1).map((p) => ({ p, salary: demand(s, p, 2), perf: perfFactor(p) })).sort((a, b) => b.p.ovr - a.p.ovr);
export function renewAtEnd(s: Save, id: string): { ok: boolean; err?: string; salary?: number } { const p = s.players.find((x) => x.id === id); if (!p) return { ok: false, err: 'unknown' }; const r = offer(s, id, { salary: demand(s, p, 2), seasons: 2 }); return r.status === 'accepted' ? { ok: true, salary: r.salary } : { ok: false, err: r.err || r.status }; }
