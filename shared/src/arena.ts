/** V4.3.260 — Online Arena ortak çekirdeği (sunucu + istemci). Maç hesabı YOKTUR: maçı her zaman mevcut motor oynatır.
 *  Burada: ayarlar, ligler, yapay zekâ rakip karakterleri ve kararları, sahadan gözlem + karşı taktik önerisi, menajer senaryoları. */
import { createRng, hashString } from './rng';
import { generatePlayer } from './generator';
import { getFormation } from './formations';
import { ovrAt } from './ratings';
import { teamStrength } from './team';
import { PACKS, PACK_TYPES, type PackType } from './packs';
import { TZ_OFFSET_MS, weekKey } from './v2/clanRules';
import { DEFAULT_TACTICS, type Player, type Position, type Tactics } from './types';

// ---------- ayarlar ----------
export type ArenaLeagueId = 'bronze' | 'silver' | 'gold' | 'diamond' | 'elite' | 'empire';
export interface ArenaLeague { id: ArenaLeagueId; tr: string; en: string; min: number }
export type Diff = 'easy' | 'medium' | 'hard';
export const DIFFS: Diff[] = ['easy', 'medium', 'hard'];
export interface ArenaPack { type: PackType; n: number }
export interface ArenaPrize { gold: number; diamonds: number; packs: ArenaPack[] }
/** Oyundaki GERÇEK paketler, değere göre (fiyat, sonra en yüksek GEN) büyükten küçüğe. Yeni paket tanımlanmaz. */
export const packTiers = (): PackType[] => [...PACK_TYPES].sort((a, b) => PACKS[b].cost - PACKS[a].cost || PACKS[b].ovr[1] - PACKS[a].ovr[1]);
const [TOP1, TOP2, TOP3] = packTiers();
export interface ArenaCfg {
  version: number; enabled: boolean; /** gerçek maç süresi (sn) */ matchSec: number; /** gerçek rakip arama süresi (sn) */ searchSec: number; startDiff: number; maxDiff: number;
  /** Son 10 dereceli aramada en çok bu oranda yapay zekâ rakibi; aşılırsa gerçek rakip araması uzar (en çok 3 kat). */ aiPct: number;
  leagues: ArenaLeague[]; pts: { win: number; draw: number; loss: number }; /** V4.3.263: yapay zekâ rakipli dereceli maçlar da puan, istatistik ve dereceye sayılır */ aiCounts: boolean; /** günde en çok bu kadar dereceli maç puan kazandırır (gerçek + yapay zekâ ortak) */ rankDay: number; k: number;
  paidPerDay: number; gold: { win: number; draw: number; loss: number }; scnPaidPerDay: number; scnGold: Record<Diff, number>; week: ArenaPrize[]; /** Haftalık ödül için en az geçerli dereceli maç */ weekMin: number; /** haftalık ödül dağıtımı açık mı */ rewardOn: boolean; /** haftalık sıfırlama: gün (1 = pazartesi … 7 = pazar) ve saat, Türkiye saati */ resetDow: number; resetHour: number; /** ödül ayarı sürümü */ rv?: number;
  leaveMax: number; leaveCoolMin: number; /** Bağlantı koptuktan sonra asistanın devraldığı süre (sn) */ graceSec: number; /** Aynı iki oyuncu arasında günde en çok dereceli maç */ pairDay: number; /** Sıralamada gösterilen yapay zekâ takımı sayısı (0 = kapalı; ödül almazlar) */ rankBots: number;
}
export const ARENA_DEFAULTS: ArenaCfg = {
  version: 1, enabled: true, matchSec: 150, searchSec: 20, startDiff: 3, maxDiff: 10, aiPct: 100,
  leagues: [{ id: 'bronze', tr: 'Bronz', en: 'Bronze', min: 0 }, { id: 'silver', tr: 'Gümüş', en: 'Silver', min: 1080 }, { id: 'gold', tr: 'Altın', en: 'Gold', min: 1180 }, { id: 'diamond', tr: 'Elmas', en: 'Diamond', min: 1300 }, { id: 'elite', tr: 'Elit', en: 'Elite', min: 1450 }, { id: 'empire', tr: 'İmparatorluk', en: 'Empire', min: 1620 }],
  pts: { win: 3, draw: 1, loss: 0 }, aiCounts: true, rankDay: 15, k: 32, paidPerDay: 5, gold: { win: 150, draw: 75, loss: 40 }, scnPaidPerDay: 3, scnGold: { easy: 60, medium: 120, hard: 200 },
  week: [{ gold: 5000, diamonds: 0, packs: [{ type: TOP1, n: 2 }, { type: TOP2, n: 1 }, { type: TOP3, n: 1 }] }, { gold: 3000, diamonds: 0, packs: [{ type: TOP1, n: 1 }, { type: TOP2, n: 1 }, { type: TOP3, n: 1 }] }, { gold: 1500, diamonds: 0, packs: [{ type: TOP2, n: 1 }, { type: TOP3, n: 1 }] }], weekMin: 10, rewardOn: true, resetDow: 1, resetHour: 0, leaveMax: 3, leaveCoolMin: 15, graceSec: 10, pairDay: 3, rankBots: 130,
};
const I = (v: any, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
export function validateArena(c: ArenaCfg): string[] {
  const e: string[] = []; const ck = (k: keyof ArenaCfg, lo: number, hi: number) => { if (!I(c[k], lo, hi)) e.push(k); };
  if (typeof c.enabled !== 'boolean') e.push('enabled'); ck('matchSec', 120, 240); ck('searchSec', 5, 120); ck('startDiff', 1, 20); ck('maxDiff', 1, 30); if (c.maxDiff < c.startDiff) e.push('maxDiff'); ck('aiPct', 0, 100); ck('rankDay', 1, 100); if (typeof c.aiCounts !== 'boolean') e.push('aiCounts'); ck('k', 4, 80); ck('paidPerDay', 0, 50); ck('scnPaidPerDay', 0, 20); ck('weekMin', 1, 200); ck('resetDow', 1, 7); ck('resetHour', 0, 23); if (typeof c.rewardOn !== 'boolean') e.push('rewardOn'); ck('leaveMax', 1, 20); ck('leaveCoolMin', 0, 1440); ck('graceSec', 5, 60); ck('pairDay', 1, 20); ck('rankBots', 0, 200);
  const g3 = (o: any, ks: string[], hi: number) => !!o && ks.every((k) => I(o[k], 0, hi)); if (!g3(c.pts, ['win', 'draw', 'loss'], 20)) e.push('pts'); if (!g3(c.gold, ['win', 'draw', 'loss'], 20_000)) e.push('gold'); if (!g3(c.scnGold, DIFFS, 20_000)) e.push('scnGold');
  if (!Array.isArray(c.week) || c.week.length !== 3 || c.week.some((x) => !g3(x, ['gold'], 1_000_000) || !g3(x, ['diamonds'], 5000) || !Array.isArray(x.packs) || x.packs.length > 6 || x.packs.some((p) => !PACK_TYPES.includes(p?.type) || !I(p?.n, 1, 10)) || new Set(x.packs.map((p) => p.type)).size !== x.packs.length)) e.push('week');
  if (!Array.isArray(c.leagues) || c.leagues.length !== 6 || c.leagues.some((l, i) => l.id !== ARENA_DEFAULTS.leagues[i].id || !I(l.min, 0, 5000) || (i === 0 ? l.min !== 0 : l.min <= c.leagues[i - 1].min) || !String(l.tr || '').trim() || !String(l.en || '').trim())) e.push('leagues');
  return [...new Set(e)];
}
export const START_RATING = 1000;
export const leagueFor = (rating: number, l: ArenaLeague[] = ARENA_DEFAULTS.leagues): ArenaLeague => { let r = l[0]; for (const x of l) if (rating >= x.min) r = x; return r; };
/** Haftalık sıfırlama: tam BİR lig aşağı (ligin içindeki yeri korunur); en alt lig değişmez. */
export function demote(rating: number, l: ArenaLeague[]): number { const i = l.findIndex((x) => x.id === leagueFor(rating, l).id); if (i <= 0) return rating; return l[i - 1].min + Math.min(rating - l[i].min, l[i].min - l[i - 1].min - 1); }
/** Verilen andan sonraki ilk sıfırlama anı (Türkiye saati). */
export function nextReset(t: number, dow: number, hour: number): number { const c = (weekKey(t) * 7 - 3) * 86_400_000 - TZ_OFFSET_MS + ((dow - 1) * 24 + hour) * 3_600_000; return c > t ? c : c + 7 * 86_400_000; }
/** Beceri derecesi değişimi: rakibin derecesi + takım gücü farkı beklentiyi belirler (Elo). */
export function ratingDelta(k: number, me: { rating: number; power: number }, opp: { rating: number; power: number }, res: 1 | 0.5 | 0): number {
  const d = opp.rating - me.rating + (opp.power - me.power) * 12; const exp = 1 / (1 + Math.pow(10, d / 400)); const x = Math.round(k * (res - exp)); return res === 1 ? Math.max(1, x) : res === 0 ? Math.min(-1, x) : x;
}
/** Eşleştirme uzaklığı (küçük = daha adil). Güç farkı sınırı ayrıca uygulanır. */
export interface Seek { power: number; rating: number; level: number; /** son 5 arena maçı puan ortalaması 0..3 */ form: number }
export const seekDist = (a: Seek, b: Seek) => Math.abs(a.power - b.power) + Math.abs(a.rating - b.rating) / 60 + Math.abs(a.level - b.level) / 12 + Math.abs(a.form - b.form) * 0.6;
/** Bekleme süresine göre kabul edilen güç farkı (kontrollü genişler). */
export const seekRange = (c: Pick<ArenaCfg, 'startDiff' | 'maxDiff' | 'searchSec'>, waitedMs: number) => Math.min(c.maxDiff, c.startDiff + ((c.maxDiff - c.startDiff) * Math.max(0, waitedMs)) / (c.searchSec * 1000));

// ---------- maç aşamaları ----------
export type Phase = 1 | 2 | 3;
export const phaseOf = (minute: number): Phase => (minute <= 30 ? 1 : minute <= 65 ? 2 : 3);
export const PHASE_TR = ['', 'Başlangıç', 'Mücadele', 'Son Bölüm'], PHASE_EN = ['', 'Opening', 'Battle', 'Final stretch'];

// ---------- yapay zekâ rakip karakterleri ----------
export type CharId = 'presser' | 'possession' | 'counter' | 'wall' | 'wings' | 'direct' | 'tempo' | 'patient' | 'gambler' | 'balanced';
interface CharDef { tr: string; en: string; forms: string[]; base: Partial<Tactics>; /** skor durumuna göre davranış */ lead: Partial<Tactics>; trail: Partial<Tactics>; late: Partial<Tactics>; /** rakibe uyum eğilimi 0..1 */ adapt: number }
export const AI_CHARS: Record<CharId, CharDef> = {
  presser: { tr: 'Yüksek presçi', en: 'High presser', forms: ['4-3-3', '4-2-2-2', '3-4-3'], base: { press: 'high', defLine: 'high', tempo: 'fast' }, lead: { press: 'normal' }, trail: { press: 'full', mentality: 'attacking' }, late: { press: 'normal', tempo: 'normal' }, adapt: 0.3 },
  possession: { tr: 'Topa sahip olan', en: 'Possession side', forms: ['4-3-3', '4-2-3-1', '4-1-4-1'], base: { possession: 'high', passing: 'short', tempo: 'slow', midfieldSupport: true }, lead: { tempo: 'slow', mentality: 'balanced' }, trail: { tempo: 'normal', mentality: 'attacking' }, late: { tempo: 'normal' }, adapt: 0.4 },
  counter: { tr: 'Kontra atakçı', en: 'Counter-attacker', forms: ['4-4-2', '5-3-2', '4-5-1'], base: { counter: true, defLine: 'deep', passing: 'direct', tempo: 'fast' }, lead: { mentality: 'defensive' }, trail: { defLine: 'balanced', mentality: 'attacking' }, late: {}, adapt: 0.3 },
  wall: { tr: 'Savunma duvarı', en: 'Defensive wall', forms: ['5-4-1', '5-3-2', '4-5-1'], base: { mentality: 'defensive', defLine: 'deep', press: 'low', passing: 'long' }, lead: { mentality: 'veryDefensive', timeWasting: true }, trail: { mentality: 'balanced', defLine: 'balanced', press: 'normal' }, late: {}, adapt: 0.2 },
  wings: { tr: 'Kanat oyuncusu', en: 'Wing play', forms: ['3-4-3', '4-4-2', '3-5-2'], base: { attackSide: 'both', wingBacksForward: true, passing: 'mixed' }, lead: { wingBacksForward: false }, trail: { mentality: 'attacking', tempo: 'fast' }, late: { attackSide: 'free' }, adapt: 0.5 },
  direct: { tr: 'Direkt oyun', en: 'Direct play', forms: ['4-4-2', '3-5-2', '4-2-2-2'], base: { passing: 'long', tempo: 'fast', tackling: 'aggressive' }, lead: { tempo: 'normal' }, trail: { mentality: 'attacking' }, late: { passing: 'direct' }, adapt: 0.3 },
  tempo: { tr: 'Yüksek tempo', en: 'High tempo', forms: ['4-2-3-1', '4-3-3', '4-3-2-1'], base: { tempo: 'fast', mentality: 'attacking', passing: 'mixed' }, lead: { tempo: 'normal', mentality: 'balanced' }, trail: { mentality: 'veryAttacking' }, late: { tempo: 'normal' }, adapt: 0.4 },
  patient: { tr: 'Sabırlı', en: 'Patient', forms: ['4-1-4-1', '4-3-2-1', '3-4-2-1'], base: { tempo: 'slow', possession: 'high', press: 'low' }, lead: { possession: 'high', timeWasting: true }, trail: { press: 'normal', tempo: 'normal' }, late: { mentality: 'attacking', tempo: 'fast' }, adapt: 0.5 },
  gambler: { tr: 'Risk seven', en: 'Gambler', forms: ['3-4-3', '4-2-2-2', '3-5-2'], base: { mentality: 'attacking', offsideTrap: true, defLine: 'high' }, lead: { mentality: 'attacking' }, trail: { mentality: 'veryAttacking', press: 'high' }, late: { mentality: 'veryAttacking' }, adapt: 0.2 },
  balanced: { tr: 'Dengeli', en: 'Balanced', forms: ['4-4-2', '4-2-3-1', '4-1-4-1'], base: {}, lead: { mentality: 'defensive' }, trail: { mentality: 'attacking' }, late: {}, adapt: 0.6 },
};
export const CHAR_IDS = Object.keys(AI_CHARS) as CharId[];
const patchDiff = (me: Tactics, p: Partial<Tactics>): Partial<Tactics> => { const o: any = {}; for (const [k, v] of Object.entries(p)) if ((me as any)[k] !== v) o[k] = v; return o; };
export interface BrainCtx { n: number; minute: number; gf: number; ga: number; me: Tactics; opp: Tactics }
export interface BrainOpts { seed: string; char: CharId; /** asistan: rakip karakteri yok, yalnız skoru ve rakibi okur */ assistant?: boolean; /** kolay rakip maça uyum göstermez, zor rakip kullanıcının oyununa karşılık verir */ diff?: Diff }
/** Karar anları (dakika) tohumdan gelir: her rakip farklı zamanlarda, farklı şekilde değişiklik yapar. */
export function brainTimes(o: BrainOpts): number[] { if (o.assistant) return [10, 25, 40, 50, 60, 70, 78, 85]; const r = createRng(`brt:${o.seed}`); return [14 + r.int(0, 8), 33 + r.int(0, 8), 51 + r.int(0, 7), 66 + r.int(0, 5), 77 + r.int(0, 6)]; }
/** Kural bazlı karar: aynı durumda aynı karar (sunucu yeniden başlarsa maç birebir sürer). Değişiklik gerekmiyorsa null. */
export function brainDecide(o: BrainOpts, x: BrainCtx): Partial<Tactics> | null {
  if (x.n % 5) return null; const i = brainTimes(o).findIndex((m) => x.minute >= m && x.minute < m + 3); if (i < 0) return null; const ch = AI_CHARS[o.char] || AI_CHARS.balanced; const df = x.gf - x.ga; let p: Partial<Tactics> = {};
  const counterP = () => { const s = observe(x.opp)[0]; return s ? COUNTERS[s.id]?.[0]?.patch || {} : {}; };
  if (o.assistant) p = { ...counterP(), ...(df < 0 && x.minute >= 65 ? { mentality: 'attacking' as const } : df > 0 && x.minute >= 78 ? { mentality: 'defensive' as const } : {}) };
  else {
    p = { ...ch.base, ...(x.minute >= 70 ? ch.late : {}), ...(df > 0 ? ch.lead : df < 0 ? ch.trail : {}) };
    const want = o.diff === 'easy' ? 0 : o.diff === 'hard' ? Math.max(0.75, ch.adapt) : ch.adapt; if (i > 0 && createRng(`bra:${o.seed}:${i}`).next() < want) p = { ...p, ...counterP() };
  }
  const d = patchDiff(x.me, p); return Object.keys(d).length ? d : null;
}

// ---------- sahadan gözlem ve karşı taktik ----------
export type SignalId = 'press' | 'highLine' | 'attack' | 'deep' | 'wings' | 'possession' | 'counter' | 'even';
export interface Signal { id: SignalId; tr: string; en: string }
const SIG: Record<SignalId, [string, string]> = {
  press: ['Rakip yüksek pres uyguluyor.', 'The opponent is pressing high.'], highLine: ['Rakip savunma hattını öne kurdu.', 'The opponent holds a high line.'], attack: ['Rakip kalabalık hücum ediyor.', 'The opponent commits men forward.'], deep: ['Rakip kendi yarı sahasına çekildi.', 'The opponent sits deep.'],
  wings: ['Rakip kanatlardan yükleniyor.', 'The opponent attacks down the wings.'], possession: ['Rakip topa sahip olup oyunu yavaşlatıyor.', 'The opponent keeps the ball and slows the game.'], counter: ['Rakip kontra atak kolluyor.', 'The opponent waits to counter.'], even: ['Rakip dengeli oynuyor.', 'The opponent plays balanced football.'],
};
/** Yalnız sahada görülebilen davranış: pres yüksekliği, hat, hücum kalabalığı, oyun tarafı, tempo. Kesin ayarlar verilmez. */
export function observe(o: Partial<Tactics>): Signal[] {
  const l: SignalId[] = []; if (o.press === 'high' || o.press === 'full') l.push('press'); if (o.defLine === 'high' || o.offsideTrap) l.push('highLine'); if (o.mentality === 'attacking' || o.mentality === 'veryAttacking') l.push('attack'); if (o.defLine === 'deep' || o.mentality === 'defensive' || o.mentality === 'veryDefensive') l.push('deep');
  if (o.attackSide === 'left' || o.attackSide === 'right' || o.attackSide === 'both' || o.wingBacksForward) l.push('wings'); if (o.possession === 'high' || o.tempo === 'slow') l.push('possession'); if (o.counter) l.push('counter'); if (!l.length) l.push('even'); return l.map((id) => ({ id, tr: SIG[id][0], en: SIG[id][1] }));
}
export interface CounterOpt { id: string; tr: string; en: string; patch: Partial<Tactics>; risk: [string, string] }
export const COUNTERS: Record<SignalId, CounterOpt[]> = {
  press: [{ id: 'press-long', tr: 'Uzun pas ve hızlı hücum', en: 'Long passes and fast attacks', patch: { passing: 'long', tempo: 'fast' }, risk: ['Uzun paslar isabeti düşürür.', 'Long passes are less accurate.'] }, { id: 'press-calm', tr: 'Tempoyu düşür, topu sakla', en: 'Slow down and keep the ball', patch: { tempo: 'slow', possession: 'high', passing: 'short' }, risk: ['Kısa paslar pres altında kaptırılabilir.', 'Short passes can be lost under pressure.'] }],
  highLine: [{ id: 'line-behind', tr: 'Savunma arkasına direkt pas', en: 'Direct balls in behind', patch: { passing: 'direct', counter: true, tempo: 'fast' }, risk: ['Ofsayt sayın artabilir.', 'You may be caught offside more.'] }, { id: 'line-wings', tr: 'İki kanattan hızlı çıkış', en: 'Break quickly on both wings', patch: { attackSide: 'both', tempo: 'fast' }, risk: ['Hızlı tempo oyuncuları yorar.', 'A fast tempo tires players.'] }],
  attack: [{ id: 'att-counter', tr: 'Dengeli kal, kontra atakla vur', en: 'Stay balanced and counter', patch: { mentality: 'balanced', counter: true }, risk: ['Topa daha az sahip olursun.', 'You will see less of the ball.'] }, { id: 'att-close', tr: 'Hattı geri çek, alanı kapat', en: 'Drop the line and close spaces', patch: { defLine: 'deep', mentality: 'defensive' }, risk: ['Rakip daha çok şut çekebilir.', 'The opponent may shoot more.'] }],
  deep: [{ id: 'deep-wings', tr: 'Kanatlardan yüklen, presi yükselt', en: 'Load the wings, press higher', patch: { attackSide: 'both', mentality: 'attacking', press: 'high' }, risk: ['Arkanda kontra boşluğu kalır.', 'Leaves room for counters.'] }, { id: 'deep-patience', tr: 'Sabırlı pas oyunu, orta saha desteği', en: 'Patient passing with midfield support', patch: { passing: 'short', possession: 'high', midfieldSupport: true }, risk: ['Gol için zaman gerekir.', 'Needs time to pay off.'] }],
  wings: [{ id: 'wing-center', tr: 'Bekleri geride tut, ortadan hücum et', en: 'Hold the full-backs, attack centrally', patch: { wingBacksForward: false, attackSide: 'center' }, risk: ['Kendi kanat hücumun azalır.', 'Your own wing play drops.'] }, { id: 'wing-press', tr: 'Kanat toplarına erken bas', en: 'Press the wide balls early', patch: { press: 'high' }, risk: ['Yüksek pres daha çok yorar.', 'High pressing tires players.'] }],
  possession: [{ id: 'pos-press', tr: 'Presi yükselt, topu erken kazan', en: 'Press higher, win it back early', patch: { press: 'high' }, risk: ['Yüksek pres daha çok yorar.', 'High pressing tires players.'] }, { id: 'pos-direct', tr: 'Bekle ve direkt çık', en: 'Wait, then go direct', patch: { counter: true, passing: 'direct' }, risk: ['Topa daha az sahip olursun.', 'You will see less of the ball.'] }],
  counter: [{ id: 'cnt-safe', tr: 'Geride dengeli kal, topu dolaştır', en: 'Stay balanced and circulate', patch: { mentality: 'balanced', defLine: 'balanced', passing: 'short' }, risk: ['Hücum gücün biraz düşer.', 'Slightly less attacking power.'] }, { id: 'cnt-tempo', tr: 'Tempoyu düşür, rakibi çek', en: 'Slow the tempo and draw them out', patch: { tempo: 'slow', possession: 'high' }, risk: ['Pozisyon sayın azalabilir.', 'You may create fewer chances.'] }],
  even: [{ id: 'even-push', tr: 'Hücum ağırlığını artır', en: 'Push forward', patch: { mentality: 'attacking' }, risk: ['Hücum zihniyeti savunmada boşluk bırakır.', 'Attacking leaves gaps.'] }, { id: 'even-mid', tr: 'Orta sahayı kalabalıklaştır', en: 'Crowd the midfield', patch: { midfieldSupport: true, possession: 'high' }, risk: ['Kanatlar yalnız kalabilir.', 'The wings may be isolated.'] }],
};
/** Öneri kalitesi: teknik direktör yıldızı ve analist seviyesi arttıkça daha çok gözlem ve seçenek (oyuna güç eklemez, sonucu garanti etmez). */
export const adviceTier = (coachStars: number, analyst: number): 1 | 2 | 3 => { const v = Math.max(0, coachStars || 0) + Math.max(0, analyst || 0); return v >= 6 ? 3 : v >= 3 ? 2 : 1; };
export interface ArenaAdvice { key: string; signals: Signal[]; opts: (CounterOpt & { patch: Partial<Tactics> })[] }
/** Aşamaya, skora ve rakibin gözlenen oyununa göre fırsatlar. Zaten uygulanan öneri tekrar edilmez. */
export function arenaAdvice(me: Tactics, signals: Signal[], phase: Phase, diff: number, tier: 1 | 2 | 3): ArenaAdvice | null {
  const sg = signals.slice(0, tier); const all: CounterOpt[] = []; for (const s of sg) all.push(...COUNTERS[s.id]);
  if (phase === 3 && diff < 0) all.unshift({ id: 'late-push', tr: 'Son bölüm: tam hücum', en: 'Final stretch: all-out attack', patch: { mentality: 'veryAttacking', tempo: 'fast' }, risk: ['Savunma çok açık kalır.', 'The defence is very exposed.'] });
  if (phase === 3 && diff > 0) all.unshift({ id: 'late-hold', tr: 'Son bölüm: skoru koru', en: 'Final stretch: protect the lead', patch: { mentality: 'defensive', defLine: 'deep', timeWasting: true }, risk: ['Rakip baskısı artar.', 'Invites pressure.'] });
  const seen = new Set<string>(); const opts = all.map((o) => ({ ...o, patch: patchDiff(me, o.patch) })).filter((o) => Object.keys(o.patch).length && !seen.has(o.id) && !!seen.add(o.id)).slice(0, tier); if (!opts.length) return null;
  return { key: `${phase}:${diff > 0 ? 'w' : diff < 0 ? 'l' : 'd'}:${sg.map((s) => s.id).join(',')}`, signals: sg, opts };
}

// ---------- yapay zekâ takımı ----------
const BENCH: Position[] = ['GK', 'CB', 'LB', 'CM', 'CDM', 'RW', 'ST'];
export interface AiTeam { name: string; short: string; logo: string; char: CharId; formationId: string; players: Player[]; lineupIds: string[]; benchIds: string[]; tactics: Partial<Tactics>; power: number }
const xiAvg = (xi: Player[], f: string) => { const sl = getFormation(f).slots; return xi.reduce((a, p, i) => a + ovrAt(p, sl[i].pos), 0) / xi.length; };
/** Hedef güce göre özgün takım: ad, logo, diziliş, karakter ve futbolcular tohumdan gelir (gerçek kullanıcı DEĞİLDİR). */
export function makeAiTeam(o: { seed: string; power: number; gender: 'M' | 'F'; pre: string[]; suf: string[]; logos: string[]; char?: CharId; formationId?: string; ages?: [number, number]; name?: string }): AiTeam {
  const r = createRng(`arai:${o.seed}`); const h = hashString(`arn:${o.seed}`); const char = o.char || CHAR_IDS[h % CHAR_IDS.length]; const forms = AI_CHARS[char].forms; const formationId = o.formationId || forms[(h >>> 5) % forms.length];
  const name = o.name || `${o.pre[(h >>> 3) % o.pre.length]} ${o.suf[(h >>> 11) % o.suf.length]}`; const logo = o.logos[(h >>> 7) % o.logos.length]; const slots = getFormation(formationId).slots; const [a0, a1] = o.ages || [19, 33];
  const mk = (pos: Position, i: number, ovr: number) => { const p = generatePlayer(r.fork(`p${i}`), { gender: o.gender, position: pos, ovr: Math.max(38, Math.min(96, Math.round(ovr))), age: a0 + r.int(0, a1 - a0), index: 500 + i }); p.id = `AR${h.toString(36)}-${i}`; p.fitness = 100; return p; };
  let shift = 0; let xi: Player[] = []; const off = slots.map(() => r.int(-3, 3)); const best = { d: 99, xi };
  for (let k = 0; k < 4; k++) { xi = slots.map((s, i) => mk(s.pos, i, o.power + off[i] + shift)); const d = o.power - xiAvg(xi, formationId); if (Math.abs(d) < best.d) { best.d = Math.abs(d); best.xi = xi; } if (Math.abs(d) < 0.7) break; shift += d; } xi = best.xi;
  const bench = BENCH.map((p, i) => mk(p, 20 + i, o.power - 3 + r.int(-3, 2))); return { name, short: name.replace(/[^A-Za-zÇĞİÖŞÜçğıöşü]/g, '').slice(0, 3).toLocaleUpperCase('tr'), logo, char, formationId, players: [...xi, ...bench], lineupIds: xi.map((p) => p.id), benchIds: bench.map((p) => p.id), tactics: { ...AI_CHARS[char].base }, power: Math.round(xiAvg(xi, formationId) * 10) / 10 };
}

// ---------- menajer senaryoları ----------
export type ScnGoal = 'win' | 'draw' | 'score';
export interface Scenario { id: string; on: boolean; tr: string; en: string; dtr: string; den: string; /** başlangıç dakikası (0 = maç başı) */ minute: number; score: [number, number]; /** eksik oyuncu */ redMe: number; redOpp: number; squad: 'mine' | 'young'; char: CharId | ''; goal: ScnGoal; /** rakip gücü − benim gücüm (orta zorluk) */ edge: number; tut?: boolean }
export const SCENARIOS: Scenario[] = [
  { id: 'tut', on: true, tut: true, tr: 'İlk Ders: Üstünlüğü Kur', en: 'First Lesson: Take Control', dtr: '60. dakika, skor 0-0. Önerilen taktiği dene ve maçı kazan.', den: '60th minute, 0-0. Try the suggested tactic and win.', minute: 60, score: [0, 0], redMe: 0, redOpp: 0, squad: 'mine', char: 'balanced', goal: 'win', edge: -4 },
  { id: 'comeback', on: true, tr: '2-0’dan Dönüş', en: 'Comeback from 2-0', dtr: '70. dakikada 2-0 geridesin. En az beraberliği yakala.', den: 'You trail 2-0 in the 70th minute. Rescue at least a draw.', minute: 70, score: [0, 2], redMe: 0, redOpp: 0, squad: 'mine', char: 'counter', goal: 'draw', edge: -5 },
  { id: 'winner', on: true, tr: 'Galibiyet Golü', en: 'The Winning Goal', dtr: '80. dakika, skor 1-1. Galibiyet golünü bul.', den: '80th minute, 1-1. Find the winner.', minute: 80, score: [1, 1], redMe: 0, redOpp: 0, squad: 'mine', char: 'balanced', goal: 'win', edge: -3 },
  { id: 'tenmen', on: true, tr: '10 Kişilik Direniş', en: 'Down to Ten', dtr: '55. dakikada kırmızı kart gördün, 1-1. Yenilmeden maçı bitir.', den: 'You had a man sent off in the 55th minute at 1-1. Avoid defeat.', minute: 55, score: [1, 1], redMe: 1, redOpp: 0, squad: 'mine', char: 'tempo', goal: 'draw', edge: 0 },
  { id: 'protect', on: true, tr: 'Güçlü Rakibe Karşı Skoru Koru', en: 'Protect the Lead', dtr: '65. dakikada 1-0 öndesin ama rakibin daha güçlü. Galibiyeti koru.', den: 'You lead 1-0 after 65 minutes against a stronger side. Hold on to the win.', minute: 65, score: [1, 0], redMe: 0, redOpp: 0, squad: 'mine', char: 'tempo', goal: 'win', edge: 6 },
  { id: 'youngsters', on: true, tr: 'İkinci Yarı Sınavı', en: 'Second-Half Test', dtr: 'Devre 0-0 bitti. Kendi kadronla ikinci yarıda maçı kazan.', den: 'It is 0-0 at half-time. Win the second half with your own squad.', minute: 46, score: [0, 0], redMe: 0, redOpp: 0, squad: 'mine', char: '', goal: 'win', edge: -2 },
  { id: 'antipress', on: true, tr: 'Presi Kır', en: 'Break the Press', dtr: '50. dakika 0-0. Rakip boğucu pres yapıyor; çözüm üret ve kazan.', den: '50th minute, 0-0. The opponent presses hard; find the answer and win.', minute: 50, score: [0, 0], redMe: 0, redOpp: 0, squad: 'mine', char: 'presser', goal: 'win', edge: -2 },
  { id: 'unlock', on: true, tr: 'Duvarı Aş', en: 'Unlock the Wall', dtr: '55. dakika 0-0. Savunmaya gömülen rakibe gol at.', den: '55th minute, 0-0. Score against a side parking the bus.', minute: 55, score: [0, 0], redMe: 0, redOpp: 0, squad: 'mine', char: 'wall', goal: 'score', edge: -1 },
  { id: 'holdraw', on: true, tr: 'Beraberliği Koru', en: 'Hold the Draw', dtr: '78. dakika 2-2, rakip her şeyiyle yükleniyor. Beraberliği koru.', den: '78th minute, 2-2 and the opponent throws everything forward. Hold on.', minute: 78, score: [2, 2], redMe: 0, redOpp: 0, squad: 'mine', char: 'gambler', goal: 'draw', edge: 5 },
];
export const DIFF_EDGE: Record<Diff, number> = { easy: -5, medium: 0, hard: 5 };
export const scnGoalMet = (g: ScnGoal, start: [number, number], fin: [number, number]) => (g === 'win' ? fin[0] > fin[1] : g === 'draw' ? fin[0] >= fin[1] : fin[0] > start[0]);
export function validateScn(s: any): string[] {
  const e: string[] = []; if (!s || typeof s !== 'object') return ['scenario']; if (!/^[a-z0-9-]{2,24}$/.test(String(s.id || ''))) e.push('id'); for (const k of ['tr', 'en'] as const) if (typeof s[k] !== 'string' || s[k].trim().length < 3 || s[k].length > 60 || /[<>]/.test(s[k])) e.push(k); for (const k of ['dtr', 'den'] as const) if (typeof s[k] !== 'string' || s[k].trim().length < 5 || s[k].length > 240 || /[<>]/.test(s[k])) e.push(k);
  if (typeof s.on !== 'boolean') e.push('on'); if (!I(s.minute, 0, 85)) e.push('minute'); if (!Array.isArray(s.score) || s.score.length !== 2 || s.score.some((x: any) => !I(x, 0, 6))) e.push('score'); if (!I(s.redMe, 0, 2)) e.push('redMe'); if (!I(s.redOpp, 0, 2)) e.push('redOpp'); if (s.squad !== 'mine') e.push('squad'); if (s.char !== '' && !CHAR_IDS.includes(s.char)) e.push('char'); if (!['win', 'draw', 'score'].includes(s.goal)) e.push('goal'); if (!I(s.edge, -15, 15)) e.push('edge'); return e;
}
/** Günün senaryoları: gün numarasından belirlenir, herkese aynı; öğretici ayrıca gösterilir. */
export function dailyScenarios(all: Scenario[], day: number, n = 3): Scenario[] { const l = all.filter((x) => x.on && !x.tut).map((x) => x); const r = createRng(`scnday:${Math.floor(day / Math.max(1, Math.floor(l.length / n)))}`); for (let i = l.length - 1; i > 0; i--) { const j = r.int(0, i); [l[i], l[j]] = [l[j], l[i]]; } const g = Math.max(1, Math.floor(l.length / n)); const k = (day % g) * n; return l.slice(k, k + n); }
/** Öğretici → kolay → orta → zor: yapılan başarılı senaryolara göre öneri (kullanıcı yine istediğini seçer). */
export const suggestDiff = (won: Partial<Record<Diff, number>>): Diff => ((won.medium || 0) >= 3 ? 'hard' : (won.easy || 0) >= 2 ? 'medium' : 'easy');
export const T0: Tactics = { ...DEFAULT_TACTICS };

// ---------- V4.3.262: hazırlık, taktik molası, güç karşılaştırması, dinamik karşı plan ----------
export const PREP_MS = 15_000, TMO_MS = 30_000, TMO_MAX = 2;
export interface Lines { attack: number; midfield: number; defense: number; keeper: number }
/** Mevcut takım gücü hesabının (teamStrength) hat değerleri; yeni bir güç formülü yoktur. */
export const linesOf = (xi: { player: Player; pos: Position }[]): Lines => { const t = teamStrength(xi.map((a, i) => ({ player: a.player, slot: { pos: a.pos, x: 0, y: 0 }, slotIndex: i })) as any, []); return { attack: Math.round(t.attack), midfield: Math.round(t.midfield), defense: Math.round(t.defense), keeper: Math.round(t.keeper) }; };
/** Karşılaştırmada iki tarafa da gösterilen ayarlar. */
export const SHOW_TAC = ['mentality', 'passing', 'press', 'defLine', 'tempo', 'attackSide'] as const;
export type ShowTac = Pick<Tactics, (typeof SHOW_TAC)[number]> & { possession: Tactics['possession']; counter: boolean };
export const showTac = (t: Tactics): ShowTac => ({ mentality: t.mentality, passing: t.passing, press: t.press, defLine: t.defLine, tempo: t.tempo, attackSide: t.attackSide, possession: t.possession, counter: !!t.counter });
export type WhyId = 'press' | 'deep' | 'attack' | 'counter' | 'poss' | 'wings' | 'trail' | 'lead' | 'stronger' | 'weaker' | 'mid' | 'strikers' | 'even';
export interface PlanCtx { me: Tactics; opp: Partial<Tactics>; oppForm: string; myForm: string; /** gol farkı (ben − rakip) */ diff: number; minute: number; my?: Lines; op?: Lines; /** açık dizilişler */ forms: string[]; /** sahadaki 11'in bu dizilişteki ortalama gücü */ fit: (id: string) => number; last?: string[] }
export interface CounterPlan { id: string; formationId: string; patch: Partial<Tactics>; tac: ShowTac; why: WhyId[] }
const cnt = (f: string, ps: Position[]) => getFormation(f).slots.filter((s) => ps.includes(s.pos)).length;
const shape = (f: string) => ({ def: cnt(f, ['CB', 'LB', 'RB', 'LWB', 'RWB']), cb: cnt(f, ['CB']), mid: cnt(f, ['CM', 'CDM', 'CAM', 'LM', 'RM']), st: cnt(f, ['ST', 'CF']), wide: cnt(f, ['LW', 'RW', 'LM', 'RM', 'LWB', 'RWB']), att: cnt(f, ['ST', 'CF', 'LW', 'RW', 'CAM']) });
/** Rakibin yeni düzenine karşı tek bir plan: skor, dakika, hat güçleri ve iki diziliş birlikte değerlendirilir. Yalnız öneridir; kendiliğinden uygulanmaz ve sonucu garanti etmez. */
export function counterPlan(x: PlanCtx): CounterPlan {
  const o = x.opp; const late = x.minute >= 70, end = x.minute >= 80; const why: WhyId[] = []; const add = (w: WhyId) => { if (!why.includes(w)) why.push(w); };
  const oAtt = o.mentality === 'attacking' || o.mentality === 'veryAttacking', oDeep = o.defLine === 'deep' || o.mentality === 'defensive' || o.mentality === 'veryDefensive', oPress = o.press === 'high' || o.press === 'full', oPoss = o.possession === 'high' || o.passing === 'short', oWing = o.attackSide === 'both' || o.attackSide === 'left' || o.attackSide === 'right' || !!o.wingBacksForward;
  const gap = x.my && x.op ? (x.my.attack + x.my.midfield + x.my.defense - x.op.attack - x.op.midfield - x.op.defense) / 3 : 0; const midGap = x.my && x.op ? x.my.midfield - x.op.midfield : 0;
  const p: Partial<Tactics> = { counter: false, timeWasting: false, possession: 'normal', tempo: 'normal', passing: 'mixed', press: 'normal', defLine: 'balanced', attackSide: 'free', mentality: 'balanced' };
  if (oPress) { add('press'); p.passing = midGap >= 3 ? 'short' : 'long'; p.tempo = midGap >= 3 ? 'slow' : 'fast'; }
  if (oAtt) { add('attack'); p.counter = true; if (x.diff >= 0) p.defLine = gap < -3 ? 'deep' : 'balanced'; p.tempo = 'fast'; if (!oPress) p.passing = 'direct'; }
  if (oDeep) { add('deep'); p.attackSide = 'both'; p.press = x.minute < 75 ? 'high' : 'normal'; p.defLine = o.counter ? 'balanced' : 'high'; if (!oPress) p.passing = 'short'; p.counter = false; }
  if (o.counter && !oDeep) { add('counter'); p.defLine = 'balanced'; p.passing = 'short'; p.counter = false; }
  if (oPoss && !oPress && !oDeep) { add('poss'); p.press = x.minute < 75 && gap > -6 ? 'high' : 'normal'; }
  if (oWing && !oDeep) { add('wings'); p.attackSide = 'center'; }
  if (gap <= -4 && x.diff >= 0) { add('weaker'); p.mentality = 'defensive'; p.counter = true; } else if (gap >= 4 && x.diff <= 0) { add('stronger'); p.mentality = 'attacking'; }
  if (x.diff < 0) { add('trail'); p.mentality = end || x.diff <= -2 ? 'veryAttacking' : 'attacking'; if (late) { p.tempo = 'fast'; p.press = 'high'; } }
  else if (x.diff > 0 && late) { add('lead'); p.mentality = 'defensive'; p.tempo = 'slow'; p.press = 'normal'; p.defLine = 'deep'; p.counter = true; if (end) p.timeWasting = true; }
  else if (x.diff === 0 && end && gap > -4) p.mentality = 'attacking';
  const os = shape(x.oppForm), base = x.fit(x.myForm); let best = x.myForm, bs = -1e9; const last = x.last || [];
  for (const f of x.forms.length ? x.forms : [x.myForm]) { const s = shape(f); const fit = x.fit(f); if (f !== x.myForm && fit < base - 2.5) continue; let v = (fit - base) * 0.9 + (f === x.myForm ? 0.35 : 0); v += Math.max(-1, Math.min(2, s.mid - os.mid)) * (midGap < 0 ? 0.55 : 0.35); if (os.st >= 2) v += s.cb >= 3 ? 0.7 : 0; if (os.def <= 3) v += s.wide >= 2 ? 0.5 : 0; if (oDeep) v += Math.min(4, s.wide) * 0.2 + s.st * 0.25; if (x.diff < 0) v += s.att * (late ? 0.55 : 0.3); if (x.diff > 0 && late) v += s.def * 0.5; if (gap <= -4 && x.diff >= 0) v += s.def * 0.25; const li = last.indexOf(f); if (li >= 0 && f !== x.myForm) v -= 0.9 - li * 0.2; if (v > bs + 1e-9) { bs = v; best = f; } }
  if (best !== x.myForm) { if (os.st >= 2 && shape(best).cb >= 3) add('strikers'); else if (shape(best).mid > os.mid) add('mid'); } if (!why.length) add('even');
  const patch = patchDiff(x.me, p); return { id: `${best}|${Object.entries(patch).map(([k, v]) => `${k}:${v}`).join(',')}`, formationId: best, patch, tac: showTac({ ...x.me, ...p }), why: why.slice(-2) };
}

// ---------- V4.3.262: sıralamadaki yapay zekâ takımları ----------
/** Sıralama satırı. Kimliği eksi sayıdır; ödül, rozet, kupa ve ödül sırası hesabına GİRMEZ (sunucu ödülü yalnız gerçek oyunculardan hesaplar). */
export interface RankBot { uid: number; name: string; logo: string; pts: number; m: number; w: number; d: number; l: number; gd: number; gf: number; at: number; rating: number }
/** Haftanın maçları tohumdan gelir ve oynanma saatleri geldikçe görünür: puanlar hafta boyunca maç maç ilerler, geçen hafta tamamlanmış görünür. */
export function rankBots(o: { wk: number; startAt: number; endAt: number; now: number; n: number; pre: string[]; suf: string[]; logos: string[] }): RankBot[] {
  const out: RankBot[] = []; const used = new Set<string>(); const span = Math.max(1, o.endAt - o.startAt); if (!o.pre.length || !o.suf.length || !o.logos.length) return out;
  for (let i = 1; i <= o.n; i++) {
    let name = ''; for (let k = 0; k < 40; k++) { const h = hashString(`arbn:${i}:${k}`); name = `${o.pre[(h >>> 3) % o.pre.length]} ${o.suf[(h >>> 11) % o.suf.length]}`; if (!used.has(name)) break; } if (used.has(name)) continue; used.add(name);
    const id = createRng(`arb:${i}`); const sk = Math.pow(id.next(), 1.3); const r = createRng(`arbw:${o.wk}:${i}`); const total = 3 + Math.round(sk * 13) + r.int(0, 6); const b: RankBot = { uid: -i, name, logo: o.logos[hashString(`arbl:${i}`) % o.logos.length], pts: 0, m: 0, w: 0, d: 0, l: 0, gd: 0, gf: 0, at: 0, rating: Math.round(930 + sk * 620 + r.int(-40, 40)) };
    const ts: number[] = []; for (let k = 0; k < total; k++) { let t = 0; for (let q = 0; q < 6; q++) { t = o.startAt + Math.floor(r.next() * span); const hr = Math.floor(((t + TZ_OFFSET_MS) % 86_400_000) / 3_600_000); if (hr >= 9 || hr < 1) break; } ts.push(t); } ts.sort((a, c) => a - c);
    for (const t of ts) { const v = r.next(), g = r.int(1, 3); if (t > o.now) continue; const win = 0.3 + sk * 0.25; b.m++; b.at = t; if (v < win) { b.w++; b.pts += 3; b.gd += g; b.gf += g + (g % 2); b.rating += 9; } else if (v < win + 0.22) { b.d++; b.pts += 1; b.gf += g - 1; } else { b.l++; b.gd -= Math.max(1, g - 1); b.rating -= 9; } }
    if (b.m) out.push(b);
  }
  return out;
}
