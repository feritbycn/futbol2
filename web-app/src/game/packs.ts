// Futbolcu paketleri: satın alma (altın) → envanter → açma (sonuç ÖNCEDEN tohumla belirlenir; yeniden açma/kapatma sonucu değiştirmez).
// Açılış tek işlemde: paket tüketimi + futbolcu teslimi; başarısızlıkta hiçbiri. Gizli oran yok, garanti yok, harcamaya bağlı ayar yok.
import * as S from '@fi/shared';
import { CARD_STORE_MAX, PACKS, PACK_TYPES, PACK_PROB_VERSION, rarityOf, rollOvr, generatePlayer, createRng, type PackType, type Rarity, type Player } from '@fi/shared';
import type { Save } from './state';
import { isTest } from './cards';

export interface Pack { id: string; type: PackType; probVersion: number; source: string; boughtAt: number; cost: number; test?: boolean; opened?: boolean }
export interface OpenRec { txId: string; packId: string; type: PackType; at: number; cost: number; source: string; playerId: string; name: string; position: string; nation: string; ovr0: number; rarity: Rarity; probVersion: number; test?: boolean }
export interface PackRec { inv: Pack[]; hist: OpenRec[]; seq: number; results: Record<string, OpenRec>; goldTest: number }
export const pOf = (s: Save): PackRec => { const a = s as any; return (a.packs ||= { inv: [], hist: [], seq: 0, results: {}, goldTest: 0 } as PackRec); };
export const goldOf = (s: Save) => ((s as any).gold ?? 0) + (isTest(s) ? pOf(s).goldTest : 0);
/** Altın kaynağı: görev/sezon başarısı/koleksiyon. Gerçek para (Play Billing) bu sürümde bağlı DEĞİL. */
export function addGold(s: Save, n: number) { (s as any).gold = Math.max(0, ((s as any).gold ?? 0) + n); }
export function grantTestGold(s: Save, n = 1000) { if (!isTest(s)) return { ok: false, err: 'test_off' }; pOf(s).goldTest += n; return { ok: true }; }
export function spend(s: Save, n: number): boolean { const p = pOf(s); let rest = n; if (isTest(s) && p.goldTest > 0) { const t = Math.min(p.goldTest, rest); p.goldTest -= t; rest -= t; } const g = (s as any).gold ?? 0; if (g < rest) { p.goldTest += n - rest; return false; } (s as any).gold = g - rest; return true; }
export function info(type: PackType) { const d = PACKS[type]; return { ...d, count: 1, version: PACK_PROB_VERSION, tableTxt: d.table.map(([a, b, p]) => `${a === b ? a : `${a}–${b}`}: %${p}`) }; }
/** Satın alma: bakiye düşer, pakete olasılık sürümü bağlanır; envantere girer (hemen açmak zorunda değil). */
export function buy(s: Save, type: PackType, source = 'store', quotedCost?: number): { ok: boolean; err?: string; pack?: Pack } {
  const d = PACKS[type]; if (!d) return { ok: false, err: 'unknown' }; if (quotedCost != null && quotedCost !== d.cost) return { ok: false, err: 'price_changed' };
  const p = pOf(s); const test = isTest(s) && ((s as any).gold ?? 0) < d.cost; if (!spend(s, d.cost)) return { ok: false, err: 'no_gold' };
  const pk: Pack = { id: `PK-${s.username}-${++p.seq}`, type, probVersion: PACK_PROB_VERSION, source, boughtAt: Date.now(), cost: d.cost, test: test || undefined }; p.inv.push(pk); return { ok: true, pack: pk };
}
/** Ücretsiz kaynaktan paket (görev ödülü vb.). */
export function grantPack(s: Save, type: PackType, source: string) { const p = pOf(s); const pk: Pack = { id: `PK-${s.username}-${++p.seq}`, type, probVersion: PACK_PROB_VERSION, source, boughtAt: Date.now(), cost: 0 }; p.inv.push(pk); return pk; }
/** Sonuç yalnız paket kimliğine bağlı tohumdan: tekrar açma/uygulamayı kapatma aynı futbolcuyu verir. */
export function preview(s: Save, pk: Pack): { ovr: number; position: string; age: number } {
  const d = PACKS[pk.type]; const r = createRng(`pack:${s.username}:${pk.id}:${pk.probVersion}`); const ovr = rollOvr(d, r.next(), r.next());
  const position = d.positions ? d.positions[r.int(0, d.positions.length - 1)] : (r.weighted(['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'], [7, 14, 7, 7, 9, 14, 9, 8, 8, 17]) as string);
  const age = d.age ? r.int(d.age[0], d.age[1]) : r.int(20, 31); return { ovr, position, age };
}
export function open(s: Save, packId: string): { ok: boolean; err?: string; rec?: OpenRec; player?: Player; again?: boolean } {
  const p = pOf(s); const done = p.results[packId]; if (done) return { ok: true, rec: done, player: s.players.find((x) => x.id === done.playerId), again: true }; // çift açma/çoğaltma yok
  const pk = p.inv.find((x) => x.id === packId && !x.opened); if (!pk) return { ok: false, err: 'not_found' };
  if (s.players.length >= CARD_STORE_MAX) return { ok: false, err: 'squad_full' };
  const pv = preview(s, pk); const r = createRng(`packgen:${s.username}:${pk.id}`);
  const pl = generatePlayer(r, { gender: s.club.gender, ovr: pv.ovr, position: pv.position as any, age: pv.age, index: p.seq + 500, seedKey: pk.id }); pl.id = `PP-${pk.id}`; pl.form = Math.max(pl.form, 60); (pl as any)._src = pk.test ? 'paid_pack' : pk.source === 'store' ? 'paid_pack' : 'free_pack'; (pl as any)._ovr0 = pv.ovr;
  if (pk.type === 'youth') pl.potential = Math.max(pl.potential, Math.min(95, pv.ovr + 12));
  pl.contract = { ...pl.contract, seasonsLeft: Math.max(2, pl.contract.seasonsLeft) };
  s.players.push(pl); pk.opened = true; p.inv = p.inv.filter((x) => x.id !== packId);
  const rec: OpenRec = { txId: `open:${pk.id}`, packId: pk.id, type: pk.type, at: Date.now(), cost: pk.cost, source: pk.source, playerId: pl.id, name: pl.name, position: pl.position, nation: pl.nationality, ovr0: pl.ovr, rarity: rarityOf(pl.ovr), probVersion: pk.probVersion, test: pk.test };
  p.results[packId] = rec; p.hist.unshift(rec); if (p.hist.length > 200) p.hist.pop(); return { ok: true, rec, player: pl };
}
/** Sonuç ekranı eylemleri. */
export function addToXI(s: Save, pid: string): boolean {
  const p = s.players.find((x) => x.id === pid); if (!p) return false; const g = S.posGroup(p.position); let worst = -1, w = 999;
  s.lineupIds.forEach((id, i) => { const q = s.players.find((x) => x.id === id); if (q && S.posGroup(q.position) === g && q.ovr < w) { w = q.ovr; worst = i; } });
  if (worst < 0 || w >= p.ovr) return false; const out = s.lineupIds[worst]; s.lineupIds[worst] = pid; s.benchIds = s.benchIds.filter((x) => x !== pid); if (!s.benchIds.includes(out)) s.benchIds.unshift(out); return true;
}
export const compareTo = (s: Save, p: Player) => { const g = S.posGroup(p.position); const cur = s.players.filter((x) => x.id !== p.id && S.posGroup(x.position) === g).sort((a, b) => b.ovr - a.ovr)[0]; return cur ? { name: cur.name, ovr: cur.ovr, fitness: cur.fitness, age: cur.age } : null; };
/** Koleksiyon albümü: açılış geçmişinden (satılsa da kalır). */
export function album(s: Save) { const h = pOf(s).hist; const byR: Record<string, number> = {}; const byPos: Record<string, number> = {}; const nations = new Set<string>(); for (const r of h) { byR[r.rarity] = (byR[r.rarity] || 0) + 1; byPos[r.position] = (byPos[r.position] || 0) + 1; nations.add(r.nation); } return { total: h.length, byR, byPos, nations: nations.size }; }
export { PACK_TYPES };
