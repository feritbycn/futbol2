// Futbolcu paketleri: satın alma (altın) → envanter → açma (sonuç ÖNCEDEN tohumla belirlenir; yeniden açma/kapatma sonucu değiştirmez).
// Açılış tek işlemde: paket tüketimi + futbolcu teslimi; başarısızlıkta hiçbiri. Gizli oran yok, garanti yok, harcamaya bağlı ayar yok.
import { noteSpend } from './earnLog';
import * as S from '@fi/shared';
import { CARD_STORE_MAX, PACK_MONEY, PACKS, PACK_TYPES, PACK_PROB_VERSION, rarityOf, rollOvr, generatePlayer, createRng, type PackType, type Rarity, type Player } from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import { ECO } from './ecoCfg';

export type Cur = 'money' | 'gold' | 'diamond';
export interface Pack { id: string; type: PackType; probVersion: number; source: string; boughtAt: number; cost: number; cur?: Cur; bal0?: number; bal1?: number; opened?: boolean; ad?: { id: string; gen: number; seed: string; gender: 'M' | 'F' }; /** V4.3.244: yönetim hediyesi paketi; tohum sunucudan gelir → sonuç tektir */ gc?: { gift: string; n: number; seed: string; /** 7. gün hediyesi: özel ışıklı açılış */ vip?: boolean } }
export interface OpenRec { txId: string; packId: string; type: PackType; at: number; cost: number; source: string; cur?: Cur; playerId: string; name: string; position: string; nation: string; ovr0: number; rarity: Rarity; probVersion: number }
export interface PackRec { inv: Pack[]; hist: OpenRec[]; seq: number; results: Record<string, OpenRec> }
export const pOf = (s: Save): PackRec => { const a = s as any; return (a.packs ||= { inv: [], hist: [], seq: 0, results: {} } as PackRec); };
import { priceToDiamond, diamondsFromGold, ECO2_DEFAULTS } from '@fi/shared';
/** Aşama 70: premium para artık ELMAS. Eski "premium altın" fiyatları (eski birim) dCost ile elmasa çevrilir (aşağı yuvarla, ücretli ≥1). */
let RATE = ECO2_DEFAULTS.rate; export const setEcoRate = (r: number) => { if (Number.isInteger(r) && r >= 1) RATE = r; }; export const ecoRate = () => RATE;
export const dCost = (oldGold: number) => priceToDiamond(oldGold, RATE);
/** Premium bakiye = elmas (eski `gold` alanı geçişle elmasa eklenir). */
export const goldOf = (s: Save) => Math.max(0, Math.trunc(s.diamonds ?? 0));
/** Altın kaynağı: görev/sezon başarısı/koleksiyon. Gerçek para (Play Billing) bu sürümde bağlı DEĞİL. */
/** Eski birimle (premium altın) tanımlı ödül → elmas (yukarı yuvarla). */
export function addGold(s: Save, n: number) { s.diamonds = Math.max(0, (s.diamonds ?? 0) + diamondsFromGold(n, RATE)); }
export function spend(s: Save, n: number, why: string): boolean { const c = dCost(n), g = s.diamonds ?? 0; if (g < c) return false; s.diamonds = g - c; noteSpend(why, c); return true; }
export function info(type: PackType) { const d = PACKS[type]; return { ...d, count: 1, version: PACK_PROB_VERSION, tableTxt: d.table.map(([a, b, p]) => `${a === b ? a : `${a}–${b}`}: %${p}`) }; }
/** Para birimi ve fiyat: yönetim ayarından (ECO.packs); fiyat ve düşülen bakiye AYNI birimdedir. $ fiyatları ayrı tablodadır (altın karşılığı ≠ dolar çevirisi yok). */
const PRICE_MONEY = PACK_MONEY; /* fiyat tablosu ortak: sunucu da aynı tabloyla denetler */
export const packCur = (t: PackType): Cur => { const c = (ECO.packs[t] ?? ECO.packs.special ?? 'diamond') as Cur; return c === 'gold' ? 'diamond' : c; };
export const packPrice = (t: PackType, cur: Cur = packCur(t)) => (cur === 'money' ? PRICE_MONEY[t] : cur === 'diamond' ? dCost(PACKS[t].cost) : PACKS[t].cost);
export const balanceOf = (s: Save, cur: Cur) => (cur === 'money' ? s.money : cur === 'diamond' ? s.diamonds : goldOf(s));
/** Satın alma: tek işlemde bakiye düşer + envantere girer; aynı paket kimliği ikinci kez ödeme yapmaz. Eksikse hiçbir şey değişmez. */
export function buy(s: Save, type: PackType, source = 'store', quotedCost?: number, quotedCur?: Cur): { ok: boolean; err?: string; pack?: Pack; missing?: number } {
  const d = PACKS[type]; if (!d) return { ok: false, err: 'unknown' }; const cur = packCur(type), cost = packPrice(type, cur);
  if ((quotedCost != null && quotedCost !== cost) || (quotedCur != null && quotedCur !== cur)) return { ok: false, err: 'price_changed' };
  const have = balanceOf(s, cur); if (have < cost) return { ok: false, err: cur === 'money' ? 'no_money' : cur === 'diamond' ? 'no_diamond' : 'no_gold', missing: cost - have };
  const p = pOf(s); const id = `PK-${s.username}-${p.seq + 1}`;
  if (cur === 'money') { if (!C.book(s, { cat: 'shop', amt: -cost, key: `packbuy:${id}`, note: `pack:${type}` } as any)) return { ok: false, err: 'duplicate' }; } else if (cur === 'gold') spend(s, cost, 'd_pack'); else { s.diamonds -= cost; noteSpend('d_pack', cost); }
  p.seq++; const pk: Pack = { id, type, probVersion: PACK_PROB_VERSION, source, boughtAt: Date.now(), cost, cur, bal0: have, bal1: balanceOf(s, cur) }; p.inv.push(pk); return { ok: true, pack: pk };
}
/** Ücretsiz kaynaktan paket (görev ödülü vb.). */
/** V4.3.121 — Reklamlı Futbolcu Paketi: SUNUCUNUN seçtiği bant/GEN ile paket envantere girer (kimlik grant.id: tekrar eklenmez). Kart hesaba bağlıdır (AR-). */
export function grantAdPack(s: Save, g: { id: string; gen: number; seed: string; gender: 'M' | 'F' }): Pack { const p = pOf(s); const ex = p.inv.find((x) => x.ad?.id === g.id) || Object.values(p.results).find((r) => r.packId === `ADP-${g.id}`); if (ex && 'type' in ex && (ex as Pack).ad) return ex as Pack; const pk: Pack = { id: `ADP-${g.id}`, type: 'silver', probVersion: PACK_PROB_VERSION, source: 'adreward', boughtAt: Date.now(), cost: 0, ad: { id: g.id, gen: g.gen, seed: g.seed, gender: g.gender } }; if (!p.results[pk.id]) p.inv.push(pk); return pk; }
export const isBound = (p: { id?: string } | undefined | null) => !!p && typeof p.id === 'string' && p.id.startsWith('AR-');
export function grantPack(s: Save, type: PackType, source: string) { const p = pOf(s); const pk: Pack = { id: `PK-${s.username}-${++p.seq}`, type, probVersion: PACK_PROB_VERSION, source, boughtAt: Date.now(), cost: 0 }; p.inv.push(pk); return pk; }
export function grantGiftPack(s: Save, type: PackType, gc: { gift: string; n: number; seed: string; vip?: boolean }, source = 'Yönetim hediyesi'): Pack { const p = pOf(s); const id = `GF-${gc.gift}-${gc.n}`; const ex = p.inv.find((x) => x.id === id); if (ex) return ex; const pk: Pack = { id, type, probVersion: PACK_PROB_VERSION, source, boughtAt: Date.now(), cost: 0, gc }; if (!p.results[id]) p.inv.push(pk); return pk; }
const who = (s: Save, pk: Pack) => (pk.gc ? `gift:${pk.gc.seed}` : s.username);
/** Sonuç yalnız paket kimliğine bağlı tohumdan: tekrar açma/uygulamayı kapatma aynı futbolcuyu verir. */
export function preview(s: Save, pk: Pack): { ovr: number; position: string; age: number } {
  const d = PACKS[pk.type]; const r = createRng(`pack:${who(s, pk)}:${pk.id}:${pk.probVersion}`); const ovr0 = rollOvr(d, r.next(), r.next()); const ovr = pk.ad ? pk.ad.gen : ovr0;
  const position = d.positions ? d.positions[r.int(0, d.positions.length - 1)] : (r.weighted(['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'], [7, 14, 7, 7, 9, 14, 9, 8, 8, 17]) as string);
  const age = d.age ? r.int(d.age[0], d.age[1]) : r.int(20, 31); return { ovr, position, age };
}
export function open(s: Save, packId: string): { ok: boolean; err?: string; rec?: OpenRec; player?: Player; again?: boolean } {
  const p = pOf(s); const done = p.results[packId]; if (done) return { ok: true, rec: done, player: s.players.find((x) => x.id === done.playerId), again: true }; // çift açma/çoğaltma yok
  const pk = p.inv.find((x) => x.id === packId && !x.opened); if (!pk) return { ok: false, err: 'not_found' };
  if (s.players.length >= CARD_STORE_MAX) return { ok: false, err: 'squad_full' };
  const pv = preview(s, pk); const r = createRng(pk.ad ? `adgen:${pk.ad.seed}:${pk.ad.id}` : `packgen:${who(s, pk)}:${pk.id}`);
  const pl = generatePlayer(r, { gender: pk.ad ? pk.ad.gender : s.club.gender, ovr: pv.ovr, position: pv.position as any, age: pv.age, index: p.seq + 500, seedKey: pk.id }); pl.id = pk.ad ? `AR-${pk.ad.id}` : `PP-${pk.id}`; pl.form = Math.max(pl.form, 60); (pl as any)._src = pk.ad ? 'adreward' : pk.source === 'store' ? 'paid_pack' : 'free_pack'; if (pk.ad) (pl as any)._bound = true; (pl as any)._ovr0 = pv.ovr;
  if (pk.type === 'youth') pl.potential = Math.max(pl.potential, Math.min(95, pv.ovr + 12));
  pl.contract = { ...pl.contract, seasonsLeft: Math.max(2, pl.contract.seasonsLeft) };
  s.players.push(pl); pk.opened = true; p.inv = p.inv.filter((x) => x.id !== packId);
  const rec: OpenRec = { txId: `open:${pk.id}`, packId: pk.id, type: pk.type, at: Date.now(), cost: pk.cost, source: pk.source, cur: pk.cur, playerId: pl.id, name: pl.name, position: pl.position, nation: pl.nationality, ovr0: pl.ovr, rarity: rarityOf(pl.ovr), probVersion: pk.probVersion };
  p.results[packId] = rec; p.hist.unshift(rec); if (p.hist.length > 200) p.hist.pop(); return { ok: true, rec, player: pl };
}
/** Sonuç ekranı eylemleri. */
export function addToXI(s: Save, pid: string): boolean {
  const p = s.players.find((x) => x.id === pid); if (!p) return false; const g = S.posGroup(p.position); let worst = -1, w = 999;
  s.lineupIds.forEach((id, i) => { const q = s.players.find((x) => x.id === id); if (q && S.posGroup(q.position) === g && q.ovr < w) { w = q.ovr; worst = i; } });
  if (worst < 0 || w >= p.ovr) return false; const out = s.lineupIds[worst]; s.lineupIds[worst] = pid; s.benchIds = s.benchIds.filter((x) => x !== pid); if (!s.benchIds.includes(out)) s.benchIds.unshift(out); return true;
}
export const compareTo = (s: Save, p: Player) => { const g = S.posGroup(p.position); const cur = s.players.filter((x) => x.id !== p.id && S.posGroup(x.position) === g).sort((a, b) => b.ovr - a.ovr)[0]; return cur ? { name: cur.name, ovr: cur.ovr, fitness: cur.fitness, age: cur.age } : null; };
/** Sonuç ekranı karşılaştırması: önce ilk 11'deki AYNI mevki, sonra kadrodaki aynı mevki; hiç yoksa aynı bölge (exact=false). */
export function samePos(s: Save, p: Player): { name: string; ovr: number; xi: boolean; exact: boolean; position: string } | null {
  const L = s.players.filter((x) => x.id !== p.id); const xi = new Set(s.lineupIds); const best = (l: Player[]) => [...l].sort((a, b) => b.ovr - a.ovr)[0]; const same = L.filter((x) => x.position === p.position); const g = S.posGroup(p.position); const grp = L.filter((x) => S.posGroup(x.position) === g);
  const q = best(same.filter((x) => xi.has(x.id))) || best(same) || best(grp.filter((x) => xi.has(x.id))) || best(grp); return q ? { name: q.name, ovr: q.ovr, xi: xi.has(q.id), exact: q.position === p.position, position: q.position } : null;
}
/** Koleksiyon albümü: açılış geçmişinden (satılsa da kalır). */
export function album(s: Save) { const h = pOf(s).hist; const byR: Record<string, number> = {}; const byPos: Record<string, number> = {}; const nations = new Set<string>(); for (const r of h) { byR[r.rarity] = (byR[r.rarity] || 0) + 1; byPos[r.position] = (byPos[r.position] || 0) + 1; nations.add(r.nation); } return { total: h.length, byR, byPos, nations: nations.size }; }
export { PACK_TYPES };
