// 33/64 kalıcı dünya pazarı: generateWorldPlayers ile 5k erkek + 5k kadın KALICI kimlik (ID/ad/portre/potansiyel tohumdan sabit); kulüp/sözleşme/geçmiş kayıt deltası olarak saklanır.
// Tek futbolcu tek aktif kulüp; her transfer karşılaştır-ve-ayarla (CAS) ile yapılır → eşzamanlı iki alıcıdan yalnız biri kazanır. Pazar yenilemesi yeniden ÜRETMEZ, aynı kayıtlardan seçer.
import * as S from '@fi/shared';
import * as TW from './transferWindow';
import type { Player, ClubDef } from '@fi/shared';
import type { Save } from './state';
import { MY_ID, world, clubDef, leagueOf } from './state';

export const WORLD_SEED = 'world-v1';
export interface Hist { day?: number; season: number; round: number; from: string | null; to: string | null; fee: number; kind: 'buy' | 'sell' | 'free' | 'swap' | 'bot' | 'loan' | 'release' }
export interface Move { club: string | null; salary: number; seasonsLeft: number; v: number; hist: Hist[] }
export interface WState { seed: string; moves: Record<string, Move>; ver: number; extra?: Record<string, Player> }
export const wmOf = (s: Pick<Save, never> | any): WState => { const a = s as any; return (a.wm ||= { seed: WORLD_SEED, moves: {}, ver: 0 } as WState); };

interface Reg { players: Map<string, Player>; base: Map<string, string | null>; squads: Map<string, string[]> }
let _reg: Reg | null = null;
/** Tohumdan sabit kayıt: oyuncular ovr'a göre kulüplere yılan dağıtımıyla (güçlü kulüp güçlü oyuncu), ~%4 serbest. Aynı tohum → aynı kimlik ve aynı kulüp. */
export function buildRegistry(clubs: ClubDef[], seed = WORLD_SEED, perGender = 5000): Reg {
  const players = new Map<string, Player>(), base = new Map<string, string | null>(), squads = new Map<string, string[]>(); const all = S.generateWorldPlayers(seed, perGender);
  for (const g of ['M', 'F'] as const) {
    const ps = all.filter((p) => p.gender === g).sort((a, b) => b.ovr - a.ovr || a.id.localeCompare(b.id)); const cl = clubs.filter((c) => c.gender === g).sort((a, b) => b.baseOvr - a.baseOvr || a.id.localeCompare(b.id));
    for (const c of cl) squads.set(c.id, []); let i = 0, dir = 1, ci = 0;
    for (const p of ps) { players.set(p.id, p); if (S.hashString(`free:${p.id}`) % 100 < 4 || !cl.length) { base.set(p.id, null); continue; } const c = cl[ci]; base.set(p.id, c.id); squads.get(c.id)!.push(p.id); ci += dir; if (ci >= cl.length || ci < 0) { dir = -dir; ci += dir; } i++; }
    void i;
  }
  return { players, base, squads };
}
const reg = (): Reg => (_reg ||= buildRegistry(world().clubs));
export const resetRegistryCache = () => { _reg = null; };
export const registrySize = () => reg().players.size;
export const baseOwner = (id: string) => reg().base.get(id) ?? null;
export function ownerOf(s: Save, id: string): string | null | undefined { const m = wmOf(s).moves[id]; if (m) return m.club; if (!reg().players.has(id)) return undefined; return reg().base.get(id) ?? null; }
/** Kayıtlı bot sözleşmeleri sezonla döner: kalan süre 4 sezonluk döngüde azalır (1'e inince son sezon, sonra yenilenir). */
export const baseSeasonsLeft = (id: string, season: number): number => { const p = reg().players.get(id); if (!p) return 1; const sl0 = Math.min(4, Math.max(1, p.contract.seasonsLeft)); return 1 + ((((sl0 - 1 - (season - 1)) % 4) + 4) % 4); };
export function contractOf(s: Save, id: string) { const m = wmOf(s).moves[id], p = reg().players.get(id); return m ? { salary: m.salary, seasonsLeft: m.seasonsLeft } : p ? { salary: p.contract.salary, seasonsLeft: baseSeasonsLeft(id, s.season) } : undefined; }
/** Kayıt dışı (başlangıç kadrosu vb.) oyuncuyu dünya kaydına alır: serbest kalınca/transferde aynı kimlikle dolaşır. */
export function adopt(s: Save, p: Player, club: string | null = MY_ID) { const w = wmOf(s); if (reg().players.has(p.id) || w.moves[p.id]) return; (w.extra ||= {})[p.id] = { ...p }; w.moves[p.id] = { club, salary: p.contract.salary, seasonsLeft: p.contract.seasonsLeft, v: 0, hist: [] }; }
export function playerOf(s: Save, id: string): Player | undefined { const mine = s.players.find((x) => x.id === id); if (mine) return mine; const p = reg().players.get(id) || wmOf(s).extra?.[id]; if (!p) return undefined; const c = contractOf(s, id)!; return { ...p, contract: c, age: p.age + Math.max(0, s.season - 1) }; }
export const historyOf = (s: Save, id: string): Hist[] => wmOf(s).moves[id]?.hist || [];
/** Bir kulübün GERÇEK kadrosu (kayıt + hareketler). Benim kulübüm: s.players içinden dünya kimlikli olanlar. */
export function squadIds(s: Save, clubId: string): string[] {
  const w = wmOf(s); const out = new Set<string>((reg().squads.get(clubId) || []).filter((id) => !w.moves[id] || w.moves[id].club === clubId));
  for (const [id, m] of Object.entries(w.moves)) if (m.club === clubId) out.add(id); else out.delete(id); return [...out];
}
export const squadOf = (s: Save, clubId: string): Player[] => squadIds(s, clubId).map((id) => playerOf(s, id)!).filter(Boolean).sort((a, b) => b.ovr - a.ovr);
/** KARŞILAŞTIR-VE-AYARLA: oyuncu hâlâ `from` kulübündeyse `to`'ya geçer; aksi halde 'player_moved' (tek kazanan). */
export function claim(s: Save, id: string, from: string | null, to: string | null, o: { fee?: number; kind?: Hist['kind']; salary?: number; seasonsLeft?: number } = {}): { ok: true } | { ok: false; err: 'player_moved' | 'unknown_player' } {
  const cur = ownerOf(s, id); if (cur === undefined) return { ok: false, err: 'unknown_player' }; if (cur !== from) return { ok: false, err: 'player_moved' };
  const w = wmOf(s), c = contractOf(s, id)!; const m = w.moves[id] || { club: cur, salary: c.salary, seasonsLeft: c.seasonsLeft, v: 0, hist: [] };
  m.hist.push({ day: ((s as any).cal && (s as any).cal.season === s.season ? (s as any).cal.day : undefined), season: s.season, round: s.round, from: cur, to, fee: o.fee || 0, kind: o.kind || 'buy' }); if (m.hist.length > 20) m.hist.shift(); m.club = to; m.v++; if (o.salary != null) m.salary = o.salary; if (o.seasonsLeft != null) m.seasonsLeft = o.seasonsLeft; w.moves[id] = m; w.ver++; return { ok: true };
}
/** Pazar: ilgili kategorideki serbest + diğer kulüplerin listelenen oyuncuları (tohumlu seçim); YENİDEN ÜRETİLMEZ, aynı kayıttan aynı ID/portre. */
export function marketFor(s: Pick<Save, 'club' | 'leagueId'> & Partial<Save>, seed: number, n = 48): Player[] {
  const sv = s as Save, lg = leagueOf(s.leagueId), g = s.club.gender, mine = new Set((sv.players || []).map((p) => p.id)); const w = wmOf(sv);
  const cands: Player[] = []; for (const [id, p] of reg().players) { if (p.gender !== g || mine.has(id)) continue; const own = w.moves[id] ? w.moves[id].club : reg().base.get(id); if (own === MY_ID) continue; if (own !== null && S.hashString(`list:${id}:${Math.floor(seed / 4)}`) % 100 >= 3) continue; cands.push(p); }
  const target = lg.baseOvr; const rng = S.createRng(`wmkt:${seed}`); const scored = cands.map((p) => ({ p, k: Math.abs(p.ovr - target) + rng.next() * 6 })).sort((a, b) => a.k - b.k).slice(0, n).map((x) => x.p);
  return scored.map((p) => ({ ...p, _seller: w.moves[p.id] ? w.moves[p.id].club : reg().base.get(p.id) ?? null, contract: contractOf(sv, p.id)!, age: p.age + Math.max(0, (sv.season || 1) - 1), fitness: 100 }) as Player).sort((a, b) => b.ovr - a.ovr);
}
export interface SearchQ { q?: string; pos?: string; minOvr?: number; maxAge?: number; club?: string; free?: boolean; limit?: number }
export function search(s: Save, f: SearchQ): { p: Player; club: string | null }[] {
  const q = (f.q || '').trim().toLowerCase(), out: { p: Player; club: string | null }[] = []; const g = s.club.gender;
  const pool: [string, Player][] = [...reg().players, ...Object.entries(wmOf(s).extra || {})];
  for (const [id, p0] of pool) { if (p0.gender !== g) continue; const own = ownerOf(s, id)!; if (f.club && own !== f.club) continue; if (f.free && own !== null) continue; if (f.pos && S.posGroup(p0.position) !== f.pos && p0.position !== f.pos) continue; if (f.minOvr && p0.ovr < f.minOvr) continue; if (f.maxAge && p0.age > f.maxAge) continue; if (q && !p0.name.toLowerCase().includes(q) && id.toLowerCase() !== q) continue; out.push({ p: playerOf(s, id)!, club: own }); if (out.length >= 4000) break; }
  return out.sort((a, b) => b.p.ovr - a.p.ovr).slice(0, f.limit || 50);
}
const value = (_s: Save, p: Player) => p.marketValue;
/** Pazarlık: teklif ≥ değer×eşik ise kabul; aksi halde belirlenimli karşı teklif. Eşik oyuncu/sezon tohumuna bağlı (0.92–1.08). */
export function negotiate(s: Save, id: string, bid: number): { status: 'accepted' | 'counter' | 'unavailable'; price?: number } {
  const p = playerOf(s, id); if (!p || ownerOf(s, id) === MY_ID) return { status: 'unavailable' }; const need = Math.round(value(s, p) * (0.92 + (S.hashString(`neg:${id}:${s.season}`) % 17) / 100));
  return bid >= need ? { status: 'accepted', price: bid } : { status: 'counter', price: need };
}
/** Satın alma (teklif/serbest): oyuncu ID'si DEĞİŞMEZ, para düşer, kadroya aynı kimlikle girer, kayıt tek kulüpte. */
export function signFrom(s: Save, id: string, price: number, kind: 'buy' | 'free'): { ok: boolean; err?: string } {
  const p = playerOf(s, id); const own = ownerOf(s, id); if (!p || own === undefined) return { ok: false, err: 'transfer.unknown' }; if (own === MY_ID) return { ok: false, err: 'transfer.already' }; if (kind === 'free' && own !== null) return { ok: false, err: 'transfer.notFree' };
  { const g = TW.gate(s, own === null ? 'free' : 'buy', id); if (!g.ok) return g; } // 57/64 + V4.0.3: kulüpten alım dönem ister; serbest oyuncu yalnız istisna şartlarıyla
  if (s.money < price) return { ok: false, err: 'transfer.noMoney' }; if (s.players.length >= S.CARD_STORE_MAX) return { ok: false, err: 'transfer.squadFull' };
  const c = claim(s, id, own, MY_ID, { fee: price, kind }); if (!c.ok) return { ok: false, err: c.err === 'player_moved' ? 'transfer.moved' : 'transfer.unknown' }; if (own === null) TW.noteFree(s); const ct = contractOf(s, id)!;
  s.money -= price; s.players.push({ ...p, contract: { salary: kind === 'free' ? Math.round(S.weeklySalary(value(s, p)) * 1.1) : ct.salary, seasonsLeft: Math.max(2, ct.seasonsLeft) }, fitness: 100, ...({ _src: 'normal_transfer' } as object) }); (s.purchases ||= {} as any)[p.id] = { cost: price, value: p.marketValue }; return { ok: true };
}
/** Takas: kendi oyuncu(lar)ım + nakit ↔ hedef oyuncu. Kabul: değerler toplamı ≥ hedef×1.05; iki geçiş de CAS ile (biri başarısızsa hiçbiri uygulanmaz). */
export function swap(_s: Save, _myId: string, _targetId: string, _cash = 0): { ok: boolean; err?: string } { return { ok: false, err: 'transfer.swapRemoved' }; }
function _swapLegacy(s: Save, myId: string, targetId: string, cash = 0): { ok: boolean; err?: string } {
  const mine = s.players.find((x) => x.id === myId), t = playerOf(s, targetId), own = ownerOf(s, targetId); if (!mine || !t || own === undefined || own === null || own === MY_ID) return { ok: false, err: 'transfer.unknown' }; if (s.money < cash) return { ok: false, err: 'transfer.noMoney' };
  { const g = TW.gate(s, 'swap'); if (!g.ok) return g; } // 57/64
  if (value(s, mine) + cash < value(s, t) * 1.05) return { ok: false, err: 'transfer.swapRefused' }; if (!reg().players.has(myId) && !(wmOf(s).moves[myId])) { /* başlangıç kadrosu oyuncusu dünya kaydında yok: kayda alınır */ }
  const w = wmOf(s); if (!w.moves[myId] && !reg().players.has(myId)) w.moves[myId] = { club: MY_ID, salary: mine.contract.salary, seasonsLeft: mine.contract.seasonsLeft, v: 0, hist: [] };
  const a = claim(s, targetId, own, MY_ID, { fee: cash, kind: 'swap' }); if (!a.ok) return { ok: false, err: 'transfer.moved' }; const b = claim(s, myId, MY_ID, own, { fee: 0, kind: 'swap' }); if (!b.ok) { const m = w.moves[targetId]; m.club = own; m.hist.pop(); m.v--; return { ok: false, err: 'transfer.moved' }; }
  s.money -= cash; s.players = s.players.filter((x) => x.id !== myId); s.lineupIds = s.lineupIds.filter((x) => x !== myId); s.benchIds = s.benchIds.filter((x) => x !== myId); delete (s.purchases as any)?.[myId]; s.players.push({ ...t, contract: { ...contractOf(s, targetId)! }, fitness: 100, ...({ _src: 'normal_transfer' } as object) }); return { ok: true };
}
/** Satış/serbest bırakma: oyuncu bir bot kulübe (tohumlu) veya serbest pazara geçer; kayıt güncellenir. */
export function sellTo(s: Save, id: string, fee: number) { const own = ownerOf(s, id); const w = wmOf(s); const p = s.players.find((x) => x.id === id); if (!p) return; if (!reg().players.has(id) && !w.moves[id]) w.moves[id] = { club: MY_ID, salary: p.contract.salary, seasonsLeft: p.contract.seasonsLeft, v: 0, hist: [] };
  const cl = world().clubs.filter((c) => c.gender === s.club.gender && c.id !== MY_ID); const buyer = cl[S.hashString(`buyer:${id}:${s.season}:${s.round}`) % cl.length].id; if ((own ?? ownerOf(s, id)) === MY_ID) claim(s, id, MY_ID, buyer, { fee, kind: 'sell' }); }
/** Botların transfer yarışı: her pazar yenilemesinde birkaç serbest/listelenen oyuncuyu bot kulüpler alır (kayıtlı hareket). */
export function botTransfers(s: Save, seed: number, n = 6) {
  const g = s.club.gender, cl = world().clubs.filter((c) => c.gender === g && c.id !== MY_ID); const rng = S.createRng(`bots:${seed}:${s.season}`); const free: string[] = []; for (const [id, p] of reg().players) { if (p.gender === g && ownerOf(s, id) === null) free.push(id); }
  let done = 0; for (let i = 0; i < n && free.length; i++) { const id = free.splice(rng.int(0, free.length - 1), 1)[0]; const c = cl[rng.int(0, cl.length - 1)]; if (claim(s, id, null, c.id, { kind: 'bot', fee: 0 }).ok) done++; } return done;
}
/** Rakip kulübün gerçek kadrosu + eksik mevkiler için üretilmiş dolgu (kayıtlı oyuncular KİMLİĞİYLE oynar). */
export function overlayBotSquad(s: Save, club: ClubDef, filler: Player[]): Player[] {
  const real = squadOf(s, club.id).slice(0, 18); if (!real.length) return filler; const used = new Set<string>(); const out: Player[] = [];
  for (const slot of filler) { const pick = real.find((r) => !used.has(r.id) && r.position === slot.position) || real.find((r) => !used.has(r.id) && S.posGroup(r.position) === S.posGroup(slot.position) && r.position !== 'GK' && slot.position !== 'GK'); if (pick) { used.add(pick.id); out.push({ ...pick, fitness: 100 }); } else out.push(slot); }
  return out;
}
export const clubName = (s: Save, id: string | null) => (id === null ? 'Serbest' : clubDef(s, id)?.name || id);

/** 56/64: bir ülkenin (milliyet) oyuncu havuzu — dünya kaydı + bizim oyuncular; mülkiyet DEĞİŞMEZ, yalnızca okunur. */
export function byNationality(s: Save, cc: string, gender: 'M' | 'F'): Player[] {
  const seen = new Set<string>(), out: Player[] = [];
  for (const p of s.players) if (p.nationality === cc && p.gender === gender) { seen.add(p.id); out.push(p); }
  for (const p of reg().players.values()) if (p.nationality === cc && p.gender === gender && !seen.has(p.id)) { const cur = playerOf(s, p.id); if (cur && cur.nationality === cc) out.push(cur); }
  for (const p of Object.values(wmOf(s).extra || {})) if (p.nationality === cc && p.gender === gender && !seen.has(p.id) && !out.some((x) => x.id === p.id)) out.push(p);
  return out.sort((a, b) => b.ovr - a.ovr || (a.id < b.id ? -1 : 1));
}

