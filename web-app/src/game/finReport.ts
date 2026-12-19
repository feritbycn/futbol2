// V4.3.116: Sezon sonu finans raporu. YALNIZ gerçek defter (ledger) kayıtlarından üretilir; tahmini/ödenmemiş tutarlar gerçek giderlere KARIŞMAZ.
// Kapanış = Açılış + Toplam gelir − Toplam gider. Rapor bir kez mühürlenir (sealed); raporu açmak/incelemek hiçbir kesinti yapmaz.
import type { Save } from './state';
import * as C from './club';
import * as K from './contracts';
import * as S from '@fi/shared';
export interface Tx { round: number; amt: number; note: string; cat: string; /** defter numarası + işlem anahtarı (referans) */ id?: number; ref?: string }
export interface FinGroup { id: string; amt: number; tx: Tx[] }
export interface FinReport {
  v: 1; season: number; club: string; rank: number; teams: number; champion: boolean; played: number; won: number; drawn: number; lost: number;
  open: number; openEstimated: boolean; close: number; income: number; expense: number; net: number; unbooked: number;
  inc: FinGroup[]; exp: FinGroup[]; commission: number; upcoming: { n: number; total: number; /** V4.3.128: sonraki sezonlarda bitecek sözleşme sayısı (anlık yükümlülük DEĞİL) */ later?: number; /** sezon sonuna kalan gün (yenileme ödemesi en erken bu tarihte, kullanıcı onayıyla) */ dueDays?: number }; at: number;
}
/** Gelir/gider grupları: (id, Türkçe, İngilizce). Sıra ekran sırasıdır. */
export const INC_GROUPS: [string, string, string][] = [
  ['league', 'Lig sıralama ödülü', 'League placement reward'], ['cup', 'Kupa ve turnuva ödülleri', 'Cup and tournament rewards'], ['awards', 'Yönetim hedefi ve sezon ödülleri', 'Board and season awards'],
  ['tickets', 'Stadyum bilet geliri', 'Ticket revenue'], ['sponsor', 'Sponsorluk geliri', 'Sponsorship revenue'], ['tv', 'Yayın (TV) geliri', 'Broadcast revenue'], ['shop', 'Kombine, mağaza ve işletme geliri', 'Season tickets, shop and business income'],
  ['sales', 'Futbolcu satışları', 'Player sales'], ['task', 'Görev ve diğer ödüller', 'Task rewards and others'],
];
export const EXP_GROUPS: [string, string, string][] = [
  ['contracts', 'Futbolcu sözleşme yenilemeleri', 'Contract renewals'], ['maint', 'Stadyum bakımı ve işletme', 'Stadium maintenance and operations'], ['staff', 'Teknik ekip giderleri', 'Technical staff'],
  ['buy', 'Futbolcu alımları', 'Player purchases'], ['train', 'Antrenman ve gelişim', 'Training and development'], ['upgrades', 'Stadyum ve tesis yatırımları', 'Stadium and facility upgrades'],
  ['fines', 'Disiplin ve olay cezaları', 'Disciplinary fines and incidents'], ['loans', 'Kredi ve borç taksitleri', 'Loan and debt installments'], ['biz', 'İşletme ve mağaza giderleri', 'Business and shop costs'],
  ['events', 'Etkinlik, kutlama ve taraftar giderleri', 'Events, celebrations and fan costs'], ['prod', 'Forma ve ürün üretimi', 'Kit and product production'], ['bonus', 'Oyuncu prim ve bonusları', 'Player bonuses'],
  ['scout', 'Scout, analiz ve kamp', 'Scouting, analysis and camps'], ['profile', 'Profil, logo ve kulüp adı ücretleri', 'Profile, logo and club-name fees'], ['other', 'Diğer gerçek giderler', 'Other actual expenses'],
];
const num = (x: number) => (Number.isFinite(x) ? x : 0);
export function groupOf(x: { cat: string; amt: number; note?: string }): string {
  const n = String(x.note || '');
  if (x.amt >= 0) {
    if (x.cat === 'prizes') return n === 'league' ? 'league' : /^(award|board)/.test(n) || n === 'board' ? 'awards' : 'cup';
    if (x.cat === 'tickets') return 'tickets'; if (x.cat === 'sponsor') return 'sponsor'; if (x.cat === 'tv' || x.cat === 'broadcast') return 'tv';
    if (x.cat === 'sales') return 'sales'; if (['combine', 'jerseys', 'merch', 'food', 'parking', 'vip', 'museum', 'biz', 'drink', 'restaurant', 'cafe'].includes(x.cat)) return 'shop';
    return 'task';
  }
  if (x.cat === 'contracts' || n === 'renew' || n === 'extend') return 'contracts'; if (x.cat === 'loans' || x.cat === 'loanIn') return 'loans'; if (x.cat === 'biz') return 'biz'; if (x.cat === 'events' || n === 'fanclub') return 'events'; if (x.cat === 'production') return 'prod'; if (x.cat === 'wages') return 'bonus';
  if (n === 'scout' || n === 'camp' || n === 'analysis') return 'scout'; if (n === 'avatar' || n === 'logo' || ['teamLogo', 'clubName', 'managerName', 'clan'].includes(n)) return 'profile'; if (x.cat === 'transfers') return 'buy'; if (x.cat === 'training') return 'train';
  if (x.cat === 'upgrades') return 'upgrades'; if (x.cat === 'staff') return 'staff'; if (n === 'incident') return 'fines';
  if (x.cat === 'maint' || x.cat === 'stadiumStaff') return 'maint'; return 'other';
}
export const reports = (s: Save): FinReport[] => ((s as any).finHist ||= []) as FinReport[];
export const reportOf = (s: Save, season: number) => reports(s).find((r) => r.season === season);
/** Ödenmemiş (gelecek) sözleşme yenileme tahmini — GERÇEK gider değildir, ayrı gösterilir. */
export function upcomingRenewals(s: Save): { n: number; total: number; later: number; dueDays: number } { let total = 0, n = 0, d = 0; for (const r of K.renewalList(s)) { n++; total += K.fee(r.salary, 2); d = Math.max(d, K.daysLeft(s, r.p)); } const later = s.players.filter((p) => (p as any)._loanLeft == null && p.contract.seasonsLeft >= 2).length; return { n, total, later, dueDays: d }; } /* yalnız bu sezon biten sözleşmeler; gelecek sezonlar anlık yükümlülük sayılmaz ve ödeme kullanıcı onayına bağlıdır */
/** Sezon raporunu üretir ve MÜHÜRLER (bir kez). endSeason sonunda çağrılır. */
export function sealSeason(s: Save, o: { rank: number; teams: number; champion: boolean; played: number; won: number; drawn: number; lost: number }): FinReport {
  const ex = reportOf(s, s.season); if (ex) return ex;
  const e = C.ensureEco(s) as any; const rows = (e.ledger as { id: number; season: number; round: number; cat: string; amt: number; note?: string }[]).filter((x) => x.season === s.season);
  const mk = (defs: [string, string, string][]): FinGroup[] => defs.map(([id]) => ({ id, amt: 0, tx: [] }));
  const inc = mk(INC_GROUPS), exp = mk(EXP_GROUPS); let income = 0, expense = 0;
  for (const x of rows) { const g = groupOf(x); const list = x.amt >= 0 ? inc : exp; const grp = list.find((q) => q.id === g) || list[list.length - 1]; const a = Math.abs(num(x.amt)); grp.amt += a; if (grp.tx.length < 400) grp.tx.push({ round: x.round, amt: x.amt, note: String(x.note || ''), cat: x.cat, id: (x as any).id, ref: (x as any).key }); if (x.amt >= 0) income += a; else expense += a; }
  const close = s.money; const recOpen = e.opens?.[s.season] as number | undefined; const openEstimated = recOpen == null; const open = openEstimated ? close - income + expense : recOpen!;
  const unbooked = Math.round(close - (open + income - expense)); // deftere işlenmemiş doğrudan bakiye hareketi (varsa ayrıca gösterilir)
  const rep: FinReport = { v: 1, season: s.season, club: s.club.name, rank: o.rank, teams: o.teams, champion: o.champion, played: o.played, won: o.won, drawn: o.drawn, lost: o.lost, open, openEstimated, close, income, expense, net: income - expense + unbooked, unbooked, inc: inc.filter((g) => g.amt > 0 || g.tx.length), exp: exp.filter((g) => g.amt > 0 || g.tx.length), commission: Math.round((e.comm?.[s.season] as number) || 0), upcoming: upcomingRenewals(s), at: s.season };
  reports(s).push(rep); if (reports(s).length > 30) reports(s).splice(0, reports(s).length - 30);
  e.sealed = s.season; return rep;
}
/** Yeni sezon (season++ SONRASI): açılış = önceki raporun kapanışı; mühür kalkar. Mühür sonrası yapılan yenilemeler yeni sezonun gideri olarak defterde durur. */
export function carryOpen(s: Save) { const e = C.ensureEco(s) as any; e.sealed = undefined; (e.opens ||= {})[s.season] = reportOf(s, s.season - 1)?.close ?? s.money; }
export function recordOpenIfMissing(s: Save) { if (!(s as any).eco) return; const e = C.ensureEco(s) as any; e.opens ||= {}; if (e.opens[s.season] == null) e.opens[s.season] = s.money; }

/** Sürdürülebilirlik uyarısı: yinelenen kadro sözleşme maliyeti (yıllık) / referans gelir. Yalnız bilgi; hiçbir kesinti yapmaz. */
export function sustainability(s: Save): { annual: number; income: number; ratio: number; warn: boolean; basis: 'last' | 'season' | 'none' } {
  const annual = Math.round(s.players.map((p) => p.contract.salary).sort((a, b) => b - a).slice(0, 30).reduce((a, w) => a + w, 0) * (S.BALANCE.contract.feeWeeks[2] / 2));
  const last = reports(s).filter((r) => r.season < s.season).slice(-1)[0]; const e = C.ensureEco(s);
  const sea = (e.ledger as { season: number; amt: number }[]).filter((x) => x.season === s.season && x.amt > 0).reduce((a, x) => a + x.amt, 0);
  const income = last ? last.income : sea; const basis = last ? 'last' : sea > 0 ? 'season' : 'none';
  const ratio = income > 0 ? annual / income : 0; return { annual, income, ratio, warn: income > 0 && ratio > 0.7, basis };
}
