import * as S from '@fi/shared';
import type { Save } from './state';
import * as C from './club';
import * as P from './packs';
import { liveMatchId } from './live';
import { TD_CHARS, type TdChar } from './coachCatalog';
import { ECO } from './ecoCfg';
import { tdSalary, tdValue } from './tdEco';

/** 30–31: Teknik direktör kartları, paketler, işe alma, gelişim. Yalnız serbest kariyer; resmî klan gücüne etkisi YOK (COACH_OFFICIAL_EFFECT=0). */
export const COACH_OFFICIAL_EFFECT = 0;
export const SPECS = ['attack', 'defense', 'tactic', 'youth', 'motivation', 'fitness', 'tournament', 'crisis'] as const; export type Spec = typeof SPECS[number];
export const ATTRS = ['attack', 'defense', 'tactic', 'people', 'fitness', 'youth', 'analysis', 'crisis'] as const; export type Attr = typeof ATTRS[number];
const SPEC_ATTR: Record<Spec, Attr> = { attack: 'attack', defense: 'defense', tactic: 'tactic', youth: 'youth', motivation: 'people', fitness: 'fitness', tournament: 'analysis', crisis: 'crisis' };
export type CoachPackType = 'bronze' | 'silver' | 'gold' | 'premium';
/** Teknik direktör paketi: oyuncu paketinden AYRI tablo. 90+ için futbolcudaki %3 kuralı geçerli DEĞİL; aralık içinde düz dağılım. */
export const COACH_PACKS: Record<CoachPackType, { cost: number; min: number; max: number }> = { bronze: { cost: 15, min: 50, max: 60 }, silver: { cost: 40, min: 60, max: 70 }, gold: { cost: 90, min: 65, max: 80 }, premium: { cost: 200, min: 70, max: 90 } };
export const COACH_PACK_VERSION = 'coach-v1';
export interface CoachRec { m: number; w: number; d: number; l: number; cups: number }
export interface Coach { id: string; name: string; age: number; gen: number; level: number; xp: number; stars: number; spec: Spec; attrs: Record<Attr, number>; potential: number; salary: number; seasonsLeft: number; portrait: number; fav: string; rec: CoachRec; clubs: { season: number; club: string; rec: CoachRec }[]; dev: { season: number; round: number; text: string }[]; src: string; hiredSeason?: number; hiredRound?: number; cid?: string; cc?: string; sp12?: string[] }
export interface CoachPack { id: string; type: CoachPackType; cost: number; version: string; opened?: string }
export interface CoachState { cur: Coach | null; owned: Coach[]; inv: CoachPack[]; seq: number; hist: Coach[]; awards: { season: number; round: number }[]; offerDone?: string }
export const coachSt = (s: Save): CoachState => ((s as any).coachSt ||= { cur: null, owned: [], inv: [], seq: 0, hist: [], awards: [] } as CoachState);
export const coachSalary = (gen: number, stars: number) => tdSalary(gen, stars);
export const FORMS = ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '5-3-2', '4-1-4-1'];
export function makeCoach(seed: string, gender: 'M' | 'F', min: number, max: number, src: string): Coach {
  const r = S.createRng(`coach:${seed}`); const p: any = S.generatePlayer(r.fork('n'), { gender, ovr: 60 }); const gen = Math.round(min + r.next() * (max - min));
  const stars = Math.max(1, Math.min(5, Math.round((gen - 40) / 10))); const spec = SPECS[Math.floor(r.next() * SPECS.length)]; const attrs = {} as Record<Attr, number>; for (const a of ATTRS) attrs[a] = Math.max(30, Math.min(99, Math.round(gen - 8 + r.next() * 16)));
  attrs[SPEC_ATTR[spec]] = Math.min(99, attrs[SPEC_ATTR[spec]] + 8); const age = 34 + Math.floor(r.next() * 30);
  return { id: `CO-${S.hashString(seed).toString(36)}`, name: p.name, age, gen, level: Math.max(1, Math.round(stars * 2 + r.next() * 3)), xp: 0, stars, spec, attrs, potential: Math.min(99, gen + 3 + Math.floor(r.next() * 9)), salary: coachSalary(gen, stars), seasonsLeft: 2, portrait: Math.floor(r.next() * 12), fav: FORMS[Math.floor(r.next() * FORMS.length)], rec: { m: 0, w: 0, d: 0, l: 0, cups: 0 }, clubs: [], dev: [], src };
}

/** ---- 50 sabit karakterli koleksiyon: yıldız VERİ kaydıdır (görsel çerçeve rengi değil); seviye/XP yıldızdan bağımsız. ---- */
export const SP12 = ['attack', 'defense', 'counter', 'press', 'possession', 'youth', 'fitness', 'motivation', 'analysis', 'subs', 'tacticChange', 'bigMatch'] as const;
export const SP12_LABEL: Record<string, [string, string]> = { attack: ['Hücum futbolu', 'Attacking football'], defense: ['Savunma futbolu', 'Defensive football'], counter: ['Kontra atak', 'Counter-attack'], press: ['Yüksek pres', 'High press'], possession: ['Topa sahip olma', 'Possession'], youth: ['Genç futbolcu geliştirme', 'Youth development'], fitness: ['Kondisyon yönetimi', 'Fitness management'], motivation: ['Takım motivasyonu', 'Team motivation'], analysis: ['Rakip analizi', 'Opponent analysis'], subs: ['Oyuncu değişikliği yönetimi', 'Substitution management'], tacticChange: ['Taktik değiştirme', 'Tactical switching'], bigMatch: ['Büyük maç tecrübesi', 'Big-match experience'] };
/** Maç motorundaki 8 uzmanlık kanalına eşleme (autoStage/attrs bu kanallar üzerinden kullanılır). */
const SP12_TO_SPEC: Record<string, Spec> = { attack: 'attack', defense: 'defense', counter: 'tactic', press: 'tactic', possession: 'tactic', youth: 'youth', fitness: 'fitness', motivation: 'motivation', analysis: 'tournament', subs: 'tactic', tacticChange: 'crisis', bigMatch: 'tournament' };
export const GEN_RANGE: Record<number, [number, number]> = { 1: [46, 56], 2: [56, 64], 3: [64, 72], 4: [72, 82], 5: [82, 92] };
export const RARITY = ['', 'Yaygın', 'Gelişmiş', 'Nadir', 'Epik', 'Efsanevi']; export const RARITY_EN = ['', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
export const charOf = (cid?: string) => TD_CHARS.find((x) => x.id === cid);
export const poolOf = (g: 'M' | 'F') => TD_CHARS.filter((x) => x.g === g);
/** Kartı olmayan eski TD'ler için yalnız GÖRSEL eşleme (istatistik/ID değişmez): kimlik hash'iyle aynı cinsiyetin standart havuzundan. */
export function portraitChar(c: Coach, g: 'M' | 'F'): TdChar { const ch = charOf(c.cid); if (ch) return ch; const pool = poolOf(g).filter((x) => x.grp !== 'premium'); return pool[S.hashString(c.id) % pool.length]; }
/** Paket olasılıkları (yüzde, yıldıza göre). Erkek 5★ yalnız Premium pakette (premium grup); kadın 5★ Altın/Premium'da. Yönetim panelinden değiştirilebilir. */
export const COACH_ODDS: { cfg: Record<CoachPackType, Record<number, number>> } = { cfg: { bronze: { 1: 55, 2: 35, 3: 10 }, silver: { 1: 15, 2: 40, 3: 35, 4: 10 }, gold: { 2: 15, 3: 45, 4: 36, 5: 4 }, premium: { 3: 30, 4: 55, 5: 15 } } };
export function applyOdds(o: any) { if (!o || typeof o !== 'object') return; for (const t of Object.keys(COACH_ODDS.cfg) as CoachPackType[]) { const v = o[t]; if (!v || typeof v !== 'object') continue; const e = Object.entries(v).map(([k, x]) => [Number(k), Number(x)] as const).filter(([k, x]) => k >= 1 && k <= 5 && x >= 0 && Number.isFinite(x)); if (e.length && e.reduce((a, [, x]) => a + x, 0) > 0) COACH_ODDS.cfg[t] = Object.fromEntries(e); } }
/** Takım cinsiyetine göre gerçekten çıkabilecek oranlar (kullanılamayan yıldız payı ilgili havuzlara normalize edilir). Toplam her zaman 100. */
export function oddsFor(type: CoachPackType, g: 'M' | 'F'): { stars: number; pct: number; n: number }[] {
  const raw = COACH_ODDS.cfg[type]; const avail = (st: number) => poolOf(g).filter((x) => x.stars === st && (x.grp !== 'premium' || type === 'premium')).length;
  const e = Object.entries(raw).map(([k, v]) => ({ stars: Number(k), w: avail(Number(k)) ? Number(v) : 0, n: avail(Number(k)) })).filter((x) => x.w > 0); const tot = e.reduce((a, x) => a + x.w, 0) || 1;
  let out = e.map((x) => ({ stars: x.stars, pct: Math.round((x.w / tot) * 1000) / 10, n: x.n })); const sum = out.reduce((a, x) => a + x.pct, 0); if (out.length && Math.abs(sum - 100) > 1e-9) out[out.length - 1].pct = Math.round((out[out.length - 1].pct + (100 - sum)) * 10) / 10; return out;
}
export function makeCatalogCoach(seed: string, ch: TdChar, src: string): Coach {
  const [lo, hi] = GEN_RANGE[ch.stars]; const c = makeCoach(seed, ch.g, lo, hi, src); const r = S.createRng(`coachlv:${seed}`);
  c.name = ch.name; c.stars = ch.stars; c.cid = ch.id; c.cc = ch.cc; c.sp12 = ch.sp.slice(); c.spec = SP12_TO_SPEC[ch.sp[0]]; c.level = 1 + Math.floor(r.next() * 4); c.xp = 0; const a = SPEC_ATTR[c.spec]; c.attrs[a] = Math.min(99, Math.max(c.attrs[a], c.gen + 4)); c.salary = coachSalary(c.gen, ch.stars); c.seasonsLeft = Math.max(c.seasonsLeft, 1); return c;
}
const ownedCids = (s: Save) => { const st = coachSt(s); return new Set([st.cur, ...st.owned, ...st.hist].filter(Boolean).map((c) => (c as Coach).cid).filter(Boolean) as string[]); };
export function drawChar(s: Save, type: CoachPackType, seed: string): TdChar {
  const g = s.club.gender, r = S.createRng(`coachdraw:${seed}`), odds = oddsFor(type, g); let x = r.next() * 100, stars = odds[odds.length - 1].stars; for (const o of odds) { if (x < o.pct) { stars = o.stars; break; } x -= o.pct; }
  const have = ownedCids(s); const pool = poolOf(g).filter((c) => c.stars === stars && (c.grp !== 'premium' || type === 'premium')); const fresh = pool.filter((c) => !have.has(c.id)); const use = fresh.length ? fresh : pool; return use[Math.floor(r.next() * use.length)];
}
export const hireFee = (c: Coach) => tdValue(c);
/** Arama/işe alma pazarı: sahip olunmayan, 5★ olmayan, takım cinsiyetindeki sabit karakterler. 5★ yalnız paket/başarı ile. */
export function market(s: Save): Cand[] { const have = ownedCids(s); return poolOf(s.club.gender).filter((c) => c.stars < 5 && !have.has(c.id)).map((ch) => { const c = makeCatalogCoach(`mkt:${ch.id}`, ch, 'market'); return { ...c, fee: hireFee(c) }; }); }
/** Ücretsiz başarı ödülü: şampiyonlukta 3★/4★ standart karakter; 3. kupada premium havuzdan (erkek) / 5★ (kadın). Sezon başına bir kez. */
export function grantCupReward(s: Save): Coach | null {
  const st = coachSt(s) as CoachState & { rewarded?: number[] }; st.rewarded ||= []; if (st.rewarded.includes(s.season)) return null; st.rewarded.push(s.season);
  const total = st.rewarded.length, g = s.club.gender, have = ownedCids(s); const want = total % 3 === 0 ? 5 : 3 + (total % 2); let pool = poolOf(g).filter((c) => c.stars === want && !have.has(c.id)); if (!pool.length) pool = poolOf(g).filter((c) => c.stars === Math.min(4, want) && !have.has(c.id)); if (!pool.length) return null;
  const ch = pool[S.hashString(`reward:${s.season}:${s.club.name}`) % pool.length]; const c = makeCatalogCoach(`reward:${s.season}:${ch.id}`, ch, 'reward'); st.owned.push(c); return c;
}
export const winPct = (r: CoachRec) => (r.m ? Math.round((r.w / r.m) * 100) : 0);
export function packInfo(t: CoachPackType) { const d = COACH_PACKS[t]; return { ...d, version: COACH_PACK_VERSION, tableTxt: 'yıldız oranları paket açılmadan önce gösterilir' }; }
export function buyPack(s: Save, type: CoachPackType, quotedCost?: number): { ok: boolean; err?: string; pack?: CoachPack } {
  const d = COACH_PACKS[type]; if (!d) return { ok: false, err: 'unknown' }; if (quotedCost != null && quotedCost !== d.cost) return { ok: false, err: 'price_changed' }; if (!P.spend(s, d.cost, 'd_coachpack')) return { ok: false, err: 'no_gold' };
  const st = coachSt(s); const pk: CoachPack = { id: `CP-${s.username}-${++st.seq}`, type, cost: d.cost, version: COACH_PACK_VERSION }; st.inv.push(pk); return { ok: true, pack: pk };
}
/** Paket açma idempotent: aynı paket kimliği aynı kartı verir, ikinci açma reddedilir. */
export function openPack(s: Save, packId: string): { ok: boolean; err?: string; coach?: Coach } {
  const st = coachSt(s); const pk = st.inv.find((x) => x.id === packId); if (!pk) return { ok: false, err: 'unknown' }; if (pk.opened) return { ok: false, err: 'already_opened' };
  const ch = drawChar(s, pk.type, pk.id); const c = makeCatalogCoach(pk.id, ch, `pack:${pk.type}`); pk.opened = c.id; st.owned.push(c); return { ok: true, coach: c };
}
/** Doğrudan işe alma alternatifi: görünen özellikli 4 aday (sezon+kulüp tohumu). */
export interface Cand extends Coach { fee: number }
export function candidates(s: Save): Cand[] { const m = market(s).filter((c) => c.stars <= 4); const out: Cand[] = []; const r = S.createRng(`cand:${s.season}:${s.club.name}`); const pool = m.slice(); for (let i = 0; i < 4 && pool.length; i++) out.push(pool.splice(Math.floor(r.next() * pool.length), 1)[0]); return out; }
export function hireCandidate(s: Save, candId: string): { ok: boolean; err?: string } {
  const c = market(s).find((x) => x.id === candId); if (!c) return { ok: false, err: 'unknown' }; if (liveMatchId()) return { ok: false, err: 'in_match' }; const st = coachSt(s); if (st.owned.some((o) => o.id === c.id) || st.cur?.id === c.id) return { ok: false, err: 'owned' };
  if (s.money < c.fee) return { ok: false, err: 'no_money' }; if (!C.book(s, { cat: 'staff', amt: -c.fee, key: `coachhire:${c.id}:${s.season}`, note: 'coach' } as any)) return { ok: false, err: 'duplicate' }; const { fee, ...card } = c; st.owned.push(card as Coach); return assign(s, c.id, true);
}
export const severance = (c: Coach) => c.salary * ECO.td.severanceMatches;
/** Atama: aktif maçta yapılmaz, sonraki maçtan geçerli; mevcut TD'nin tazminatı gerçek finans kaydıyla ödenir (ücretsiz bırakmak için charge=false yalnız ilk atamada). */
export function assign(s: Save, coachId: string, skipPay = false): { ok: boolean; err?: string; paid?: number } {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; const st = coachSt(s); const i = st.owned.findIndex((x) => x.id === coachId); if (i < 0) return { ok: false, err: 'unknown' };
  let paid = 0; if (st.cur) { paid = severance(st.cur); if (s.money < paid) return { ok: false, err: 'no_money' }; C.book(s, { cat: 'staff', amt: -paid, key: `coachfire:${st.cur.id}:${s.season}:${s.round}`, note: 'coach' } as any); archive(s, st.cur); st.owned.push(st.cur); }
  const c = st.owned.splice(i, 1)[0]; c.hiredSeason = s.season; c.hiredRound = s.round; c.seasonsLeft = Math.max(c.seasonsLeft, 1); st.cur = c; return { ok: true, paid };
}
export function dismiss(s: Save): { ok: boolean; err?: string; paid?: number } {
  if (liveMatchId()) return { ok: false, err: 'in_match' }; const st = coachSt(s); if (!st.cur) return { ok: false, err: 'none' }; const paid = severance(st.cur); if (s.money < paid) return { ok: false, err: 'no_money' };
  C.book(s, { cat: 'staff', amt: -paid, key: `coachfire:${st.cur.id}:${s.season}:${s.round}`, note: 'coach' } as any); archive(s, st.cur); st.owned.push(st.cur); st.cur = null; return { ok: true, paid };
}
/** Geçmiş istatistik kovulma/sezon değişiminde korunur: kulüp geçmişine arşivlenir. */
function archive(s: Save, c: Coach) { if (c.rec.m || c.hiredSeason != null) c.clubs.push({ season: s.season, club: s.club.name, rec: { ...c.rec } }); }
export const stageTxt = (stars: number) => (['', 'Temel', 'Kondisyon', 'Dengeli', 'Rakip/rotasyon', 'Gelişmiş strateji'][Math.max(1, Math.min(5, stars))]);
/** Yıldız yalnız karar kalitesi: otomatik teknik ekip izinli işlerde 3+ yıldızla en iyi açık dizilişi seçer. Kazanma garantisi yok. */
export const autoStage = (s: Save) => coachSt(s).cur?.stars ?? 0;
/** Maç sonrası: XP (futbolcudan yavaş), kayıt, gelişim; maaş her maç bir kez. */
export function afterMatch(s: Save, f: { id: string; round: number }, gf: number, ga: number, cup = false) {
  const st = coachSt(s); const c = st.cur; if (!c) return; if (!C.book(s, { cat: 'staff', amt: -c.salary, key: `coachwage:${f.id}`, note: 'coach' } as any)) return;
  c.rec.m++; if (gf > ga) c.rec.w++; else if (gf === ga) c.rec.d++; else c.rec.l++; const gain = gf > ga ? 5 : gf === ga ? 3 : 2; c.xp += gain; const need = c.level * 40;
  if (c.xp >= need && c.level < 50) { c.xp -= need; c.level++; const a = SPEC_ATTR[c.spec]; const grow = c.gen < c.potential ? 1 : 0; if (c.attrs[a] < 99) c.attrs[a]++; const o = ATTRS[(c.level * 3) % ATTRS.length]; if (c.attrs[o] < c.potential + 8) c.attrs[o]++; c.gen = Math.min(c.potential, c.gen + grow); if (!c.cid) c.stars = Math.max(c.stars, Math.min(5, Math.round((c.gen - 40) / 10)));
    c.dev.unshift({ season: s.season, round: f.round, text: `L${c.level} GEN ${c.gen}` }); if (c.dev.length > 30) c.dev.length = 30; }
  if (c.rec.m >= 4) { const last5 = s.history.slice(0, 5); if (last5.length >= 5 && last5.filter((h) => h.gf > h.ga).length >= 4 && !st.awards.some((a) => a.season === s.season && Math.floor(a.round / 6) === Math.floor(f.round / 6))) st.awards.push({ season: s.season, round: f.round }); }
}
export function onSeasonEnd(s: Save, champion: boolean) { if (champion) grantCupReward(s); const c = coachSt(s).cur; if (!c) return; if (champion) c.rec.cups++; c.seasonsLeft--; c.age++; if (c.seasonsLeft <= 0) { archive(s, c); const st = coachSt(s); st.owned.push(c); st.cur = null; } }
/** Başka kulüplerden teklif: ≥10 maç ve %60+ galibiyetle sezon başına en çok bir kez. Kabul: TD ayrılır, tazminat gelir yazılır. */
export function offerFor(s: Save): { id: string; club: string; fee: number } | null { const c = coachSt(s).cur; if (!c || c.rec.m < 10 || winPct(c.rec) < 60) return null; const r = S.createRng(`coachoffer:${c.id}:${s.season}`); const others = s.clubsInLeague.filter((i) => i !== 'ME'); if (!others.length) return null; return { id: `${c.id}:${s.season}`, club: others[Math.floor(r.next() * others.length)], fee: c.salary * 6 }; }
export function acceptOffer(s: Save, id: string): { ok: boolean; err?: string } { if (liveMatchId()) return { ok: false, err: 'in_match' }; const o = offerFor(s); if (!o || o.id !== id) return { ok: false, err: 'none' }; const st = coachSt(s); if (st.offerDone === id) return { ok: false, err: 'duplicate' }; st.offerDone = id; C.book(s, { cat: 'staff', amt: o.fee, key: `coachoffer:${id}`, note: 'coach' } as any); archive(s, st.cur!); st.hist.push(st.cur!); st.cur = null; return { ok: true }; }
/** Emekli futbolcu antrenör adayı: 34+ yaş oyuncu kadrodan çıkar, mevkisine göre uzmanlıklı aday kartı olur. */
export function retiredCandidates(s: Save) { return s.players.filter((p) => p.age >= 34 && !(p as any)._loanId && !(p as any)._loanedOut).slice(0, 6); }
export function fromPlayer(s: Save, pid: string): { ok: boolean; err?: string; coach?: Coach } {
  const p = retiredCandidates(s).find((x) => x.id === pid); if (!p) return { ok: false, err: 'not_eligible' }; if (s.players.length <= 18) return { ok: false, err: 'min_squad' }; const c = makeCoach(`ret:${p.id}`, s.club.gender, Math.max(45, Math.min(75, p.ovr - 8)), Math.max(55, Math.min(80, p.ovr - 2)), 'retired'); c.name = p.name; c.age = p.age;
  c.spec = p.position === 'GK' || ['CB', 'LB', 'RB'].includes(p.position) ? 'defense' : ['ST', 'LW', 'RW', 'CAM'].includes(p.position) ? 'attack' : 'tactic'; s.players = s.players.filter((x) => x.id !== pid); s.lineupIds = s.lineupIds.filter((x) => x !== pid); s.benchIds = s.benchIds.filter((x) => x !== pid); coachSt(s).owned.push(c); return { ok: true, coach: c };
}
