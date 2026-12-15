// V4.0.8 Aşama 47–50: GERÇEK firma sponsorlukları (oyun içi sanal kulüp sponsorluğundan bağımsız; oyun parası/bakiye/sıralama ile ilgisiz).
export const SP_SLOTS = ['main', 'league', 'season', 'natCup', 'intCup', 'weekendTourney', 'clanWar', 'stadiumBoard', 'scoreboard', 'homeBanner', 'prematch', 'result', 'motm', 'managerOfWeek', 'weeklyRankUser', 'weeklyRankClan', 'transfer', 'scout', 'academy', 'market', 'packs', 'champAnim', 'seasonAwards', 'animIntro'] as const;
export type SpSlot = (typeof SP_SLOTS)[number];
export const SP_SLOT_TR: Record<SpSlot, string> = { main: 'Oyun ana sponsorluğu', league: 'Lig isim sponsorluğu', season: 'Sezon isim sponsorluğu', natCup: 'Ulusal kupa', intCup: 'Uluslararası kupa', weekendTourney: 'Hafta sonu turnuvası', clanWar: 'Klan savaşları', stadiumBoard: 'Stadyum reklam panoları', scoreboard: 'Canlı maç skor tabelası', homeBanner: 'Ana sayfa banner', prematch: 'Maç öncesi ekran', result: 'Maç sonuç ekranı', motm: 'Maçın futbolcusu', managerOfWeek: 'Haftanın menajeri', weeklyRankUser: 'Haftalık bireysel sıralama', weeklyRankClan: 'Haftalık klan sıralaması', transfer: 'Transfer merkezi', scout: 'Gözlemci merkezi', academy: 'Altyapı akademisi', market: 'Market', packs: 'Futbolcu paketleri', champAnim: 'Şampiyonluk animasyonu', seasonAwards: 'Sezon ödülleri', animIntro: 'Animasyon başlangıç sunumları' };
export const SP_STATUS = ['draft', 'planned', 'active', 'paused', 'ended', 'cancelled'] as const;
export type SpStatus = (typeof SP_STATUS)[number];
export const SP_PAY = ['none', 'partial', 'paid', 'overdue'] as const;
export const SP_CUR = ['TRY', 'USD', 'EUR'] as const;
export interface SpPayment { id: string; at: number; amount: number; note: string }
export interface SpDeal {
  id: string; company: string; logo?: string; adImg?: string; title: string; kind: string; slots: SpSlot[]; displayName: string; country?: string; league?: string; season?: string; gender?: 'M' | 'F' | ''; tournament?: string;
  startAt: number; endAt: number; /* gerçek dünya (epoch ms; varsayılan Europe/Istanbul girişi) */ currency: (typeof SP_CUR)[number]; amount: number; payments: SpPayment[]; payDue?: number; contact?: string; web?: string; secret?: string; /* gizli */
  enabled: boolean; paused: boolean; cancelled: boolean; weight: number; priority: number; rotateSec: number; imageApproved: boolean; presentText?: string; slogan?: string; presentSec?: number; dailyCap?: number; version: number; createdAt: number; updatedAt: number; by: string;
}
export const dealStatus = (d: Pick<SpDeal, 'startAt' | 'endAt' | 'enabled' | 'paused' | 'cancelled'>, now: number): SpStatus => d.cancelled ? 'cancelled' : !d.enabled ? 'draft' : now >= d.endAt ? 'ended' : now < d.startAt ? 'planned' : d.paused ? 'paused' : 'active';
export const paidOf = (d: Pick<SpDeal, 'payments'>) => d.payments.reduce((a, p) => a + p.amount, 0);
export const payState = (d: Pick<SpDeal, 'amount' | 'payments' | 'payDue'>, now: number): (typeof SP_PAY)[number] => { const p = paidOf(d); return d.amount > 0 && p >= d.amount ? 'paid' : p > 0 ? (d.payDue && now > d.payDue ? 'overdue' : 'partial') : d.payDue && now > d.payDue ? 'overdue' : 'none'; };
/** Dinamik isim şablonu: {sponsor} {league} {season}. Orijinal ad değişmez; sponsorluk bitince şablon uygulanmaz. */
export const applyTemplate = (tpl: string, v: { sponsor: string; league?: string; season?: string }) => tpl.replace(/\{sponsor\}/g, v.sponsor).replace(/\{league\}/g, v.league || '').replace(/\{season\}/g, v.season || '').replace(/\s+/g, ' ').trim();
/** Aynı alanda aynı anda aktif/planlı çakışan ÖZEL (rotasyonsuz) sponsorluklar. */
export function overlaps(ds: SpDeal[], x: Pick<SpDeal, 'id' | 'slots' | 'startAt' | 'endAt' | 'rotateSec'>): string[] { const out: string[] = []; if (x.rotateSec > 0) return out; for (const d of ds) { if (d.id === x.id || d.cancelled || d.rotateSec > 0) continue; if (!d.slots.some((s) => x.slots.includes(s))) continue; if (d.startAt < x.endAt && x.startAt < d.endAt) out.push(d.id); } return out; }
export interface PriceList { currency: string; period: string; vatPct: number; prices: Record<string, number>; note: string; version: number }
export const PRICE_DEFAULTS: PriceList = { currency: 'TRY', period: 'Aylık', vatPct: 20, note: 'Günlük 1.000 aktif oyuncu varsayımıyla hazırlanmış, düzenlenebilir ÖRNEK teklif fiyatlarıdır; garanti edilmiş gelir veya gerçekleşmiş satış değildir.', version: 1,
  prices: { main: 15000, league: 7500, season: 6000, cup: 4000, animIntro: 5000, stadiumBoard: 3000, scoreboard: 3500, homeBanner: 2500, transfer: 3000, packs: 3500, clanWar: 2500, weekendTourney: 3000, weeklyRank: 2000, motm: 1500, academy: 2000 } };
export interface SpPackage { id: string; name: string; price: number; items: string[] }
export const PACKAGE_DEFAULTS: SpPackage[] = [
  { id: 'bronze', name: 'BRONZ', price: 2500, items: ['Stadyum reklam panosu', 'Dönüşümlü gösterim', 'Aylık rapor'] },
  { id: 'silver', name: 'GÜMÜŞ', price: 5000, items: ['Stadyum reklam panosu', 'Ana sayfa reklamı', 'Canlı skor sponsorluğu', 'Aylık rapor'] },
  { id: 'gold', name: 'ALTIN', price: 10000, items: ['Lig isim sponsorluğu', 'Animasyon sponsor sunumu', 'Stadyum reklam panosu', 'Skor tabelası'] },
  { id: 'premium', name: 'PREMİUM ANA SPONSOR', price: 15000, items: ['Oyun ana sponsorluğu', 'Lig ve sezon isim sponsorluğu', 'Animasyon sunumları', 'Öncelikli reklam alanları', 'Detaylı raporlar'] },
];
/** Tahmini teklif: gösterim/1000 × CPM + isim hakkı + özel kullanım. Veri yoksa tahmini işaretlenir. */
export function quote(i: { dailyActive?: number; monthlyActive?: number; impressions?: number; freq?: number; cpm: number; months: number; naming?: number; exclusive?: number; real?: boolean }): { impressions: number; media: number; total: number; estimated: boolean } {
  const imp = i.impressions ?? Math.round((i.dailyActive || 0) * (i.freq || 0) * 30 * Math.max(1, i.months)); const media = Math.round((imp / 1000) * i.cpm); return { impressions: imp, media, total: media + (i.naming || 0) + (i.exclusive || 0), estimated: !i.real };
}
export const OFFER_STATUS = ['draft', 'sent', 'negotiating', 'accepted', 'rejected', 'expired'] as const;
export const PRES_KINDS = ['leagueStart', 'derby', 'cup', 'cupFinal', 'replay', 'packOpen', 'legendPack', 'champion', 'seasonStart', 'seasonEnd', 'weekendTourney', 'clanWar', 'awards', 'motm'] as const;
