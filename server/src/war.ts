import { createHash, randomBytes } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
// Klan ligleri ve klan savaşları (şartname 8, 13, 14): sunucu otoriter, gerçek maç motoru, çevrimdışı üyeler dahil.
import * as S from '@fi/shared';
import { buildSetup, simulateMatch } from '@fi/match-engine';
import { Store } from './store';
import { ClanService, Clan } from './clan';
import { OfficialSquads } from './officialSquad';
import { WarSnaps } from './warSnap';
import { WarLog, simNo, type PtsDoc, type WarSum } from './warLog';
import { type AiHire, isHireUid } from './aiHire';
import { WarLives, type LiveAct, type LiveRef } from './warLive';

type Err = { error: string };
export interface WarClan {
  tier: number; div: number; weekKey: number; pts: number; played: number; w: number; d: number; l: number; repGf: number; repGa: number; repMatches: number;
  form: ('W' | 'D' | 'L')[]; unbeaten: number; winStreak: number; lossStreak: number; wars: string[]; dayKey: number; dayCount: number;
  queue?: { size: S.WarSize; roster: number[]; at: number };
  /** Çoklu savaş: her ekip kendi kimliği, kadrosu ve kuyruğuyla ayrı bekler (kadrolar kesişmez). */
  queues?: { id: string; size: S.WarSize; roster: number[]; at: number; auto?: boolean; paid?: boolean; tid?: string; name?: string }[];
  /** Yapay zekâ yönetimi: bir sonraki otomatik ekip zamanı ve son rakip (arka arkaya aynı rakip azaltılır). */
  autoNext?: number; lastOpp?: number; /** V4.3.240: son rakipler (en yeni sonda) — çeşitlilik için */ opps?: number[]; /** V4.3.193: ücretli otomatik savaş için sonraki ekip zamanı */ awNext?: number;
}
export interface ClanCard { id: string; comp: 'war' | 'tourney'; kind: 'red' | 'secondYellow'; matches: number; at: number; appeal?: S.AppealResult; /** V4.3.207: cezayı alan futbolcu (eski kayıtlarda yok) */ playerId?: string; name?: string }
/** V4.3.181: gerçek oyuncunun maç etkileri (sunucu hesaplar; istemci her maç için bir kez uygular). */
export interface WarFx { power: number; out: string[]; players: { id: string; name: string; pos: string; minutes: number; goals: number; assists: number; yellow: number; red: number; rating: number; fitnessEnd: number; started: boolean }[]; injuries: { playerId: string; type: string; matches: number; minutes?: number; kind?: string }[]; bans: { playerId: string; matches: number }[]; yAcc: Record<string, number>; motm: { id: string; name: string } | null; ev: { m: number; t: string; s: 'home' | 'away'; n?: string; a?: string; d?: Record<string, string | number | boolean> }[]; side: 'home' | 'away'; moraleDelta: number }
export interface WarMatch { fa?: WarFx; fb?: WarFx; idx?: number; at?: number; auto?: boolean; a: number; b: number; ga: number; gb: number; pa: number; pb: number; seed: string; la?: string[]; lb?: string[]; sa?: { sh: number; pos: number }; sb?: { sh: number; pos: number }; /** V4.3.206: canlı oynandı; kayıt oluştuğunda maç gerçekten bitmiştir */ lv?: boolean }
export interface War {
  id: string; size: S.WarSize; a: number; b: number; rosterA: number[]; rosterB: number[]; strengthA: number; strengthB: number;
  status: 'scheduled' | 'locked' | 'done'; createdAt: number; lockAt: number; startAt: number; locked?: boolean; matches: WarMatch[];
  /** V4.3.206: şu an sunucuda canlı süren maçlar (sonuç henüz YOK). */ lives?: LiveRef[];
  endAt?: number; pairs?: [number, number][]; ready?: number[]; reminded?: boolean; sim?: boolean;
  /** doneAt: gerçek bitiş; paid: her klanın kazandığı puan/altın; settled: sonuç işlemleri tamam; auto: iki ekip de otomatik; cl: kuruluş anındaki klan kimlikleri (klan sonradan kapansa da geçmişte ad/logo kalır). */
  doneAt?: number; paid?: Record<'a' | 'b', { p: number; g: number }>; settled?: boolean; auto?: boolean; src?: 'seed'; cl?: Record<'a' | 'b', ClanLite>; /** V4.3.193: tarafın ücretli otomatik savaş hakkıyla kurulduğu */ aw?: { a?: boolean; b?: boolean };
  result?: { a: number; b: number; winner: 'a' | 'b' | 'draw'; tablePointsA: number; tablePointsB: number; goalsA?: number; goalsB?: number };
}
export interface SeedCfg { strong: [number, number]; mid: [number, number]; low: [number, number]; days: number }
export const SEED_DEFAULT: SeedCfg = { strong: [20, 40], mid: [10, 25], low: [5, 15], days: 28 };
export interface ClanLite { id: number; name: string; tag: string; crest: string }
export interface SimInfo { sid: string; name: string; tag: string; logo: string; level: number; members?: number }
/** Klan lideri ayarları: otomatik savaş (varsayılan KAPALI = manuel). Sınırlar yönetim panelindeki genel sınırları aşamaz. */
export interface ClanAuto { on: boolean; size: 0 | 5 | 10; maxTeams: number; perDay: number; waitMin: number; from: number; to: number }
export interface Draft { id: string; name: string; size: 5 | 10; roster: number[] }
export interface AutoCfg { enabled: boolean; minMin: number; maxMin: number; size: 0 | 5 | 10; perDay: number; selectReal: boolean }
interface Managed { n: number; logo: string; at: number }
const h32 = (x: string) => createHash('sha256').update(x).digest().readUInt32BE(0);
const lite = (c: Clan | null | undefined): ClanLite | null => (c ? { id: c.id, name: c.name, tag: c.tag, crest: c.crest || '' } : null);
const emptyWC = (wk: number, day: number): WarClan => ({ tier: 0, div: 2, weekKey: wk, pts: 0, played: 0, w: 0, d: 0, l: 0, repGf: 0, repGa: 0, repMatches: 0, form: [], unbeaten: 0, winStreak: 0, lossStreak: 0, wars: [], dayKey: day, dayCount: 0 });

const RECENT_ADMIN = 300;
type ClanCache = Map<number, Clan>;
/** V4.3.197: ücretli Otomatik Savaş ekibi, normal "Rakip Ara" gibi önce görünür bir arama aşamasından geçer; bu süre dolmadan eşleşmez. */
export const PAID_SEARCH_MIN_MS = 0;
/** Kaç son rakip hatırlanır. */
export const OPP_MEMORY = 12;
/** 0 = yakında karşılaşılmadı … 1 = son rakip. */
const seenRate = (v: WarClan, id: number): number => { const l = v.opps || (v.lastOpp ? [v.lastOpp] : []); const i = l.lastIndexOf(id); return i < 0 ? 0 : 1 - (l.length - 1 - i) / OPP_MEMORY; };
/** V4.3.249: son kaç rakip "yeni karşılaşıldı" sayılır; başka uygun rakip varken bunlar seçilmez. */
export const OPP_FRESH = 8;
const recentOpp = (v: WarClan, id: number): boolean => (v.opps || (v.lastOpp ? [v.lastOpp] : [])).slice(-OPP_FRESH).includes(id);
type Q = NonNullable<WarClan['queues']>[number];
export type MemberState = 'eligible' | 'war' | 'queue' | 'leaving' | 'optout' | 'inactive' | 'aiOff';
export class WarService {
  /** Eşleşme olduğunda (her iki klanın kadrosu için) çağrılır; push/uygulama içi kutu bağlanır. Hata eşleşmeyi bozmaz. */
  onPair?: (w: { id: string; a: number; b: number; rosterA: number[]; rosterB: number[] }, names: { a: string; b: string }) => void | Promise<void>;
  official: OfficialSquads; log: WarLog; snaps: WarSnaps; lives: WarLives;
  /** Canlı maç: açıkken savaş maçları sunucu saatinde gerçek zamanlı oynanır; kapalıysa (birim kullanımı) anında sonuçlanır. */
  liveOn = false; salt: () => string = () => randomBytes(8).toString('hex');
  /** V4.3.15: klana alınan yapay zekâ oyuncuları (ek üye olarak görülür; klan üye kaydı değişmez). */
  hire?: AiHire;
  /** Otomatik ekibe seçilen GERÇEK üyeler (bildirim). */
  onTeam?: (t: { id: string; clan: ClanLite; size: number }, uids: number[]) => void | Promise<void>;
  /** Takım logosu ve oynamaya uygunluk (yasaklı/uzun süredir girmeyen üye otomatik seçilmez) dışarıdan bağlanır. */
  crOf?: (uid: number) => Promise<any>; realOk?: (uid: number) => Promise<boolean>; onSettled?: () => void;
  constructor(private clans: ClanService, private store: Store, private now: () => number = Date.now) { this.log = new WarLog(store); this.official = new OfficialSquads(store, now, (u) => this.xp(u)); this.snaps = new WarSnaps(store, now); this.lives = new WarLives(store, now); }
  run<T>(fn: () => Promise<T>) { return this.clans.run(fn); }

  // ------------------------------------------------------------ yardımcılar
  /** Çevrimiçi takım gücü yalnızca sunucuda kazanılmış XP'den gelir (istemci beyanı kabul edilmez). */
  async xp(uid: number): Promise<number> { return ((await this.store.kvGet(`warxp:${uid}`)) as number | undefined) ?? 0; }
  ratingFromXp = (xp: number) => 55 + Math.min(20, Math.floor(xp / 100));
  /** Resmi takım derecesi: kalıcı, sunucu otoriter resmi kadronun en iyi 11 ortalaması (XP yalnız ilk üretimde başlangıç değeridir). */
  private async clubName(u: number, fb: string): Promise<string> { if (u < 0) return fb; try { return String((await this.clans.names?.name(u, fb)) || fb); } catch { return fb; } }
  async rating(uid: number) {
    if (uid > 0) { const sn = await this.snaps.get(uid); if (sn) return sn.power; /* V4.3.181: Takımım kadrosu (sunucuya gönderilmiş) */ return this.official.rating(await this.official.get(uid)); }
    const hit = this.simR.get(uid); if (hit !== undefined) return hit; const v = this.official.rating(await this.official.seedSim(uid, await this.simBase(uid))); this.simR.set(uid, v); return v;
  }
  private simR = new Map<number, number>();
  private async wc(clanId: number): Promise<WarClan> { const v = (await this.store.kvGet(`warclan:${clanId}`)) as WarClan | undefined; const t = this.now(); return v ?? emptyWC(S.weekKey(t), S.istDay(t)); }
  private async putWc(clanId: number, v: WarClan) { await this.store.kvPut(`warclan:${clanId}`, v); }
  private rollWc(v: WarClan) { const t = this.now(); const wk = S.weekKey(t), dk = S.istDay(t); void wk; if (v.dayKey !== dk) { v.dayKey = dk; v.dayCount = 0; } return v; }
  async strength(c: Clan, size: number): Promise<number> {
    const rs = await Promise.all(Object.keys(c.members).map((u) => this.rating(Number(u)))); rs.sort((a, b) => b - a); const top = rs.slice(0, size); return top.length ? Math.round((top.reduce((x, y) => x + y, 0) / top.length) * 10) / 10 : 0;
  }
  /** V4.3.167: savaş kadrosu simgesi için SUNUCU doğrulamalı liste: yalnız aktif/yaklaşan (tamamlanmamış) savaşın veya aramadaki ekibin kadrosuna gerçekten seçilmiş üyeler. Üye klanın herhangi bir üyesi görebilir. */
  async squadOf(uid: number): Promise<any | Err> {
    const c = await this.warClanOf(uid); if (!c) return { error: 'no_clan' }; const v = await this.wc(c.id); const ids = new Set<number>(); for (const q of this.qs(v)) q.roster.forEach((u) => ids.add(u));
    for (const w of await this.recentWars(c.id)) if (w.status !== 'done') (w.a === c.id ? w.rosterA : w.rosterB).forEach((u) => ids.add(u));
    return { ids: [...ids].filter((u) => u > 0 && !!c.members[u]), now: this.now() };
  }
  /** V4.3.206: YALNIZ gerçekten bitmemiş savaş ve arama kuyruğu meşgul eder. Savaş, son canlı maçı da bitince 'done' olur; o anda üyeler serbesttir (eski `endAt` beklenmez). */
  async whereOf(clanId: number, exceptWar?: string): Promise<{ war: Set<number>; queue: Set<number> }> {
    const v = await this.wc(clanId); const war = new Set<number>(), queue = new Set<number>();
    for (const w of await this.log.active(clanId)) if (w.status !== 'done' && w.id !== exceptWar) (w.a === clanId ? w.rosterA : w.rosterB).forEach((u) => war.add(u));
    for (const q of this.qs(v)) q.roster.forEach((u) => { if (!war.has(u)) queue.add(u); }); return { war, queue };
  }
  async busyOf(clanId: number, exceptWar?: string): Promise<number[]> { const x = await this.whereOf(clanId, exceptWar); return [...x.war, ...x.queue]; }
  /** Üyelerin savaş durumu — ekran sayaçları, "Savaş Ara" ve Otomatik Savaş'ın ORTAK kaynağı. Her üye tam olarak BİR durumdadır (çift sayım yok). */
  async memberStates(c: Clan): Promise<Map<number, MemberState>> {
    const { war, queue } = await this.whereOf(c.id); const out = new Map<number, MemberState>(); const hc = this.hire ? await this.hire.cfg() : null;
    for (const u of Object.keys(c.members).map(Number)) {
      let st: MemberState = 'eligible';
      if (war.has(u)) st = 'war'; else if (queue.has(u)) st = 'queue'; else if ((c.members[u] as any).ending) st = 'leaving';
      else if (u > 0) { if (!(await this.autoPick(u))) st = 'optout'; else if (this.realOk && !(await this.realOk(u))) st = 'inactive'; }
      else if (isHireUid(u) && (!hc || !hc.enabled || !hc.war || !(await this.hire!.eligible(c.id, u)))) st = 'aiOff';
      out.set(u, st);
    }
    return out;
  }
  /** Eski sürümlerden kalan hatalı kuyruk kayıtlarını temizler: ayrılmış üyeli, savaştaki üyeli veya aynı üyeyi iki kez içeren ekipler dağıtılır. Hak düşülmez. */
  async healQueues(c: Clan): Promise<number> {
    const v = await this.wc(c.id); const l = this.qs(v); if (!l.length) return 0; const { war } = await this.whereOf(c.id); const seen = new Set<number>();
    const keep = l.filter((q) => { const bad = !Array.isArray(q.roster) || new Set(q.roster).size !== q.size || q.roster.some((u) => !c.members[u] || war.has(u) || seen.has(u)); if (!bad) q.roster.forEach((u) => seen.add(u)); return !bad; });
    if (keep.length !== l.length) { v.queues = keep; delete v.queue; await this.putWc(c.id, v); } return l.length - keep.length;
  }
  qs(v: WarClan) { const l = v.queues ? [...v.queues] : []; if (v.queue && !l.length) l.push({ id: 'Q0', ...v.queue }); return l; }
  async rosterStrength(roster: number[]): Promise<number> { const rs = await Promise.all(roster.map((u) => this.rating(u))); return rs.length ? Math.round((rs.reduce((x, y) => x + y, 0) / rs.length) * 10) / 10 : 0; }
  private async bestMembers(c: Clan, n: number, exclude: number[] = []): Promise<number[]> {
    const l = await Promise.all(Object.values(c.members).filter((m) => !exclude.includes(m.userId) && !(m as any).ending).map(async (m) => ({ id: m.userId, r: await this.rating(m.userId) }))); return l.sort((a, b) => b.r - a.r || a.id - b.id).slice(0, n).map((x) => x.id);
  }
  /** Temsilcinin kadrosu: kullanıcıya ait kalıcı resmi kadro (aynı oyuncu ID/portre). */
  async squadFor(uid: number, name: string, warId?: string) {
    if (uid > 0) { const sn = (warId ? await this.snaps.frozen(warId, uid) : null) ?? (await this.snaps.get(uid)); if (sn) { const bans = await this.pbanOf(uid); const e = this.snaps.eligible(sn, bans);
      return buildSetup({ clubId: `M${uid}`, name, short: name.slice(0, 3).toUpperCase(), color: '#16a34a', gender: 'M', players: sn.players, formationId: sn.formationId, lineupIds: e.xi.map((p) => p.id), benchIds: e.bench.map((p) => p.id).slice(0, 7), tactics: sn.tactics, chemistry: sn.chemistry, morale: sn.morale, tactical: sn.tactical, staffBonus: sn.staffBonus, isBot: true, mode: 'auto' } as any); } }
    if (uid < 0) await this.rating(uid); const sq = await this.official.get(uid); const pb = uid > 0 ? await this.pbanOf(uid) : {}; const fit = sq.players.filter((p) => !(pb[p.id] > 0)); const pool = fit.length >= 11 && fit.some((p) => p.position === 'GK') ? fit : sq.players; return buildSetup({ clubId: `M${uid}`, name, short: name.slice(0, 3).toUpperCase(), color: '#16a34a', gender: 'M', players: pool, isBot: true, mode: 'auto' });
  }
  /** V4.3.181: oyuncunun "Takımım" kadro anlık görüntüsü (sunucu doğrular, genel gücü yeniden hesaplar). */
  async submitSquad(uid: number, body: any): Promise<any> {
    if (!(await this.store.kvPutIfAbsent(`wsnaprl:${uid}:${Math.floor(this.now() / 4000)}`, 1))) return { error: 'rate_limited' };
    const r = await this.snaps.submit(uid, body); if ('error' in r) return r; return { ...r, locked: false };
  }
  /** Oyuncunun kendi klan maçı etkileri (yalnız kendi tarafı; rakip verisi dönmez). */
  async fxOf(uid: number, warId: string): Promise<any> {
    const w = await this.getWar(warId); if (!w) return { error: 'not_found' }; const items: { key: string; idx: number; fx: WarFx; ga: number; gb: number; mine: 'a' | 'b' }[] = [];
    for (const m of w.matches) { const mine: 'a' | 'b' | null = m.a === uid ? 'a' : m.b === uid ? 'b' : null; if (!mine) continue; const fx = mine === 'a' ? m.fa : m.fb; if (fx) items.push({ key: `${w.id}:${m.idx ?? 0}`, idx: m.idx ?? 0, fx, ga: m.ga, gb: m.gb, mine }); }
    return { items, paid: w.paid ?? null, result: w.result ?? null, status: w.status };
  }
  /** Klana özel OYUNCU cezaları: oyuncuNo → kalan klan maçı (normal lig/kupa cezasından ayrı tutulur). */
  async pbanOf(uid: number): Promise<Record<string, number>> { return ((await this.store.kvGet(`pban:${uid}`)) as Record<string, number> | undefined) ?? {}; }
  /** Savaş başlatma/ekip yönetimi: lider, yetkilendirilmiş yardımcı veya 'war' yetkisi verilmiş üye (sunucuda denetlenir). */
  private isManager(c: Clan, uid: number) { return this.clans.can(c, uid, 'war'); }

  // ------------------------------------------------------------ görünümler
  async leagueOf(clanId: number) { const v = await this.wc(clanId); return { ...v, tierName: S.CLAN_TIERS[v.tier], slot: S.slotIndex(v) }; }
  async me(uid: number): Promise<any | Err> {
    const c = await this.warClanOf(uid); if (!c) return { error: 'no_clan' }; const v = this.rollWc(await this.wc(c.id)); const cache: ClanCache = new Map();
    const live = await this.log.active(c.id); const open = live.filter((w) => w.status !== 'done'); const actives = await Promise.all(open.map((w) => this.enrich(w, c.id, cache, true)));
    const queues = this.qs(v); const busy = await this.busyOf(c.id); const ids = Object.keys(c.members).map(Number); const free = ids.filter((u) => !busy.includes(u)); const cf = (await this.clans.cfg()).war;
    const ratings: Record<number, number> = {}; for (const m of ids) ratings[m] = await this.rating(m); const man = await this.managed(c.id);
    /* V4.3.238: kiralanan yapay zekâ takımının logosu ve seviyesi katalogdaki gerçek kayıttan (Üyeler listesiyle aynı); yalnız gösterim */
    const hireCat = new Map((ids.some((u) => isHireUid(u)) ? ((await this.store.kvGet('aihire:cat')) as { uid: number; level: number; logo: string }[] | undefined) || [] : []).map((t) => [t.uid, t]));
    const members = await Promise.all(ids.map(async (u) => ({ userId: u, name: await this.clubName(u, c.members[u].name), ai: u < 0, rating: ratings[u], level: u > 0 ? (await this.clans.memberMeta(u)).level : hireCat.get(u)?.level ?? null, cr: hireCat.get(u)?.logo ? { aiLogo: hireCat.get(u)!.logo } : await this.logoOf(u) }))); const hist = await this.history(c.id, 20);
    const perms = this.clans.permsOf(c, uid); const canWar = perms.includes('war'); const ac = await this.autoOf(c); const dr = canWar ? await this.drafts(c.id) : []; const qd = new Set(queues.map((q) => q.tid).filter(Boolean)); const wkk = S.weekKey(this.now()); const extra: Record<number, any> = {}; if (canWar) for (const m of ids) { const p = m > 0 ? (((await this.store.kvGet(`warpart:${m}:${wkk}`)) as { ids?: string[] } | undefined)?.ids?.length || 0) : 0; extra[m] = { part: p, level: m > 0 ? (await (this.clans as any).memberMeta?.(m))?.level ?? 1 : 1, avail: busy.includes(m) ? 'busy' : m > 0 && !(await this.autoPick(m)) ? 'off' : 'free' }; }
    const aiView = this.clans.seesAi(c, uid); const mask = <T extends { ai?: boolean }>(l: T[]): T[] => (aiView ? l : l.map(({ ai, ...x }) => { void ai; return x as T; })); /* V4.3.253: yetkisiz üyeye yapay zekâ bilgisi gönderilmez */
    return { me: uid, aiView, now: this.now(), canWar, perms, auto: { ...ac, global: { maxTeams: cf.maxActive ?? 2, perDay: cf.perDay, minWait: cf.autoMinWait ?? 5 } }, drafts: dr.map((d) => ({ ...d, queued: qd.has(d.id) })), extra, ratings, members: mask(members), managed: !!man, autoPick: await this.autoPick(uid), priority: [...(await this.prioritySet(c))], autoOn: !!this.autoCfg?.enabled, selectReal: !!this.autoCfg?.selectReal, autoWait: this.autoCfg ? [this.autoCfg.minMin, this.autoCfg.maxMin] : null, myClan: lite(c), queues, actives, busy, freeMembers: free, maxActive: Math.max(1, Math.floor(ids.length / 5)), teamSize: 5, counts: await (async () => { const st = await this.memberStates(c); const n = (x: MemberState) => [...st.values()].filter((y) => y === x).length; const pool = await this.eligibleSorted(c); const plan = (await this.planTeams(c.id, pool, 5, Math.min(Math.floor(pool.length / 5), Math.max(0, S.warDayCap(cf.perDay) - v.dayCount - queues.length)))).teams; const teams = plan.length; const inPlan = new Set(plan.flat()); return { total: st.size, inWar: n('war'), searching: n('queue'), eligible: n('eligible'), teams, waiting: n('eligible') - teams * 5, teamIds: plan, waitIds: pool.filter((u) => !inPlan.has(u)), /* V4.3.238: Ekip Durumu logoları için; ekip kurma kararını ETKİLEMEZ */ out: { optout: n('optout'), inactive: n('inactive') + (aiView ? 0 : n('aiOff')), aiOff: aiView ? n('aiOff') : 0, leaving: n('leaving') }, list: mask(await Promise.all([...st].map(async ([u, x]) => ({ id: u, name: await this.clubName(u, c.members[u].name), ai: u < 0, st: !aiView && x === 'aiOff' ? ('inactive' as MemberState) : x })))) }; })(), find: canWar ? await (async () => { const ok = await this.eligibleSorted(c); const n = (await this.planTeams(c.id, ok, 5, Math.min(Math.floor(ok.length / 5), Math.max(0, S.warDayCap(cf.perDay) - v.dayCount - queues.length)))).teams.length; return { eligible: ok.length, teams: n, waiting: ok.length - n * 5 }; })() : null, day: { used: v.dayCount, max: cf.perDay }, league: { tier: v.tier, div: v.div, tierName: S.CLAN_TIERS[v.tier], pts: v.pts, played: v.played, w: v.w, d: v.d, l: v.l, form: v.form.slice(-10), unbeaten: v.unbeaten }, queue: queues[0] || null, active: actives[0] || null, history: hist.items, more: hist.more, canManage: this.isManager(c, uid), cfg: cf };
  }
  /** Savaş geçmişi: kalıcı özetlerden sayfalı. Yapay zekâ klanından devralınan klanlarda, kullanıcı katılmadan önceki savaşlar da görünür. */
  async history(clanId: number, n = 20, before = Number.MAX_SAFE_INTEGER): Promise<{ items: any[]; more: boolean }> {
    const l = (await this.allSums(clanId)).filter((x) => x.e < before).reverse(); const pick = l.slice(0, n); const cache: ClanCache = new Map(); const items: any[] = [];
    for (const x of pick) { const w = await this.log.get(x.i); if (w && w.result) items.push({ ...(await this.enrich(w, clanId, cache, false)), goals: { f: x.gf, a: x.ga }, earned: { points: x.p, gold: x.g }, at: x.e }); }
    return { items, more: l.length > pick.length };
  }
  async historyOf(uid: number, n: number, before?: number): Promise<any | Err> { const id = await this.clans.clanIdOf(uid); return id ? this.history(id, Math.max(1, Math.min(50, n || 20)), before || undefined) : { error: 'no_clan' }; }
  private async allSums(clanId: number): Promise<WarSum[]> { const own = await this.log.sums(clanId); const m = await this.managed(clanId); const old = m ? (await this.log.sums(-m.n)).filter((x) => x.e <= m.at) : []; return [...old, ...own].sort((a, b) => a.e - b.e); }
  private async cached(id: number, w: War, side: 'a' | 'b', cache?: ClanCache) { if (!cache) return this.warSide(w, side); let c = cache.get(id); if (!c) { c = await this.warSide(w, side); cache.set(id, c); } return c; }
  /** Arayüz için zenginleştirilmiş savaş: iki klanın adı/etiketi/logosu, oyuncu adları (ve istenirse takım logoları), klan puanı ve ödül (hepsi gerçek kayıttan). */
  async enrich(w: War, forClan?: number, cache?: ClanCache, full = true) {
    const A = await this.cached(w.a, w, 'a', cache), B = await this.cached(w.b, w, 'b', cache); const names: Record<number, string> = {}; const crs: Record<number, any> = {}; const pw: Record<number, number> = {};
    /* V4.3.165: savaşta oyuncunun KULÜP (takım) adı ve takım gücü gösterilir; "Misafir1892" gibi hesap adı değil. */
    for (const [c, ros] of [[A, w.rosterA], [B, w.rosterB]] as [Clan, number[]][]) for (const u of new Set([...ros, ...(w.pairs || []).flat()])) { const m = (c.members as any)[u]; const fb = m ? m.name : `#${Math.abs(u)}`; if (m || ros.includes(u)) { names[u] = await this.clubName(u, fb); try { pw[u] = Math.round((await this.rating(u)) * 10) / 10; } catch { /* güç bilinmiyor */ } } if (m && full) crs[u] = await this.logoOf(u); }
    const man = forClan !== undefined && forClan > 0 ? await this.managed(forClan) : null; const side: 'a' | 'b' = forClan !== undefined && (w.b === forClan || (man && w.b === -man.n && w.a !== forClan)) ? 'b' : 'a';
    const cfg = (await this.clans.cfg()).war; const r = w.result; const paid = w.paid?.[side] ?? (r && !(w.sim && !cfg.simRewards) ? { p: side === 'a' ? r.tablePointsA : r.tablePointsB, g: r.winner === side ? cfg.winReward : 0 } : { p: 0, g: 0 });
    const lives = full && w.lives?.length ? await Promise.all(w.lives.map(async (l) => { const b = await this.lives.brief(w.id, l.idx).catch(() => null); return { idx: l.idx, at: l.at, auto: l.auto, min: b?.min ?? '', sc: b?.sc ?? null }; })) : undefined;
    return { ...this.pub(w), ...(lives ? { lives } : {}), side, sim: !!w.sim, auto: !!w.auto, A: { ...lite(A), power: w.strengthA }, B: { ...lite(B), power: w.strengthB }, names, pw, ...(full ? { crs } : {}), earned: { points: paid.p, gold: paid.g } };
  }
  async view(uid: number, warId: string): Promise<any | Err> { const w = await this.getWar(warId); if (!w) return { error: 'not_found' }; const id = await this.clans.clanIdOf(uid); return this.enrich(w, id, undefined, true); }
  /** Klan savaş istatistikleri: yalnız tamamlanmış gerçek savaş kayıtlarından hesaplanır (rastgele/örnek değer yok). */
  async stats(uid: number, period: 'wk' | 'all'): Promise<any | Err> {
    const cid = await this.clans.clanIdOf(uid); if (!cid) return { error: 'no_clan' }; const wk = S.weekKey(this.now()); const all = await this.allSums(cid); const sel = period === 'wk' ? all.filter((x) => x.wk === wk) : all;
    let wn = 0, dr = 0, ls = 0, gf = 0, ga = 0, pts = 0, best = 0, cur = 0;
    for (const x of sel) { if (x.r === 'W') { wn++; cur++; best = Math.max(best, cur); } else { cur = 0; if (x.r === 'D') dr++; else ls++; } gf += x.gf; ga += x.ga; pts += x.p; }
    const total = sel.length; return { period, total, w: wn, d: dr, l: ls, winRate: total ? Math.round((wn / total) * 1000) / 10 : 0, gf, ga, diff: gf - ga, weekPoints: await this.weekPoints(cid, wk), points: pts, bestStreak: best };
  }
  async weekPoints(clanId: number, wk: number): Promise<number> { const m = await this.managed(clanId); const g = async (k: string) => (((await this.store.kvGet(k)) as PtsDoc | undefined)?.pts) || 0; return (await g(`warwk:${clanId}:${wk}`)) + (m ? await g(`simwarw:${m.n}:${wk}`) : 0); }
  pub(w: War) { return { lives: (w.lives || []).map((l) => ({ idx: l.idx, at: l.at, auto: l.auto })), endAt: w.endAt, pairs: w.pairs, ready: w.ready, id: w.id, size: w.size, a: w.a, b: w.b, status: w.status, lockAt: w.lockAt, startAt: w.startAt, rosterA: w.rosterA, rosterB: w.rosterB, strengthA: w.strengthA, strengthB: w.strengthB, matches: w.matches.map(({ la, lb, seed, fa, fb, ...m }) => { void la; void lb; void seed; void fa; void fb; return m; }), result: w.result }; }
  /** Aktif savaşlar + son tamamlananlar (tüm geçmiş için history/özet kullanılır). */
  async listWars(clanId?: number): Promise<War[]> {
    const act = await this.log.active(clanId); const done = clanId === undefined ? await this.log.recent() : await this.log.load((await this.allSums(clanId)).slice(-60).map((x) => x.i)); const seen = new Set(act.map((w) => w.id));
    return [...done.filter((w) => !seen.has(w.id)), ...act].sort((x, y) => x.createdAt - y.createdAt);
  }
  private async recentWars(clanId: number) { const act = await this.log.active(clanId); const last = (await this.log.sums(clanId)).filter((x) => x.e > this.now() - 4 * 3600_000).map((x) => x.i); return [...act, ...(await this.log.load(last.filter((i) => !act.some((w) => w.id === i))))]; }
  async getWar(id: string) { return this.log.get(id); }
  async table(uid: number): Promise<any | Err> {
    const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; const mine = await this.wc(c.id); const all = await this.clans.listClans(); const rows = [];
    for (const k of all) { const v = await this.wc(k.id); if (v.tier === mine.tier && v.div === mine.div) rows.push({ clanId: k.id, name: k.name, tag: k.tag, crest: k.crest, pts: v.pts, played: v.played, w: v.w, d: v.d, l: v.l, diff: v.repGf - v.repGa }); }
    rows.sort((a, b) => b.pts - a.pts || b.w - a.w || b.diff - a.diff || a.clanId - b.clanId); return { tier: mine.tier, div: mine.div, tierName: S.CLAN_TIERS[mine.tier], rows };
  }
  /** Rakip analizi: yalnızca kamuya açık gerçek klan verisi (taktik yok). */
  async analysis(uid: number, warId: string): Promise<any | Err> {
    const me = await this.clans.clanOf(uid); const w = await this.getWar(warId); if (!me || !w || (w.a !== me.id && w.b !== me.id)) return { error: 'not_found' };
    const oid = w.a === me.id ? w.b : w.a; const o = await this.clanOrSim(oid); if (!o) return { error: 'not_found' }; const v = await this.wc(oid);
    const strength = await this.strength(o, w.size); const sums = oid < 0 ? await this.log.sums(oid) : []; if (oid < 0) { v.played = sums.length; v.w = sums.filter((x) => x.r === 'W').length; v.form = sums.slice(-10).map((x) => x.r); } const roster = await Promise.all(Object.values(o.members).map(async (m) => ({ name: m.name, rating: await this.rating(m.userId) })));
    const prev = (await this.listWars(oid)).filter((x) => x.status === 'done' && x.id !== warId).slice(-10).reverse().map((x) => ({ id: x.id, vs: x.a === oid ? x.b : x.a, won: x.result?.winner === (x.a === oid ? 'a' : 'b'), score: x.result ? `${x.result.a}-${x.result.b}` : '' }));
    const head = prev.filter((x) => x.vs === me.id);
    const depth = ((await (this.clans as any).facilityFx?.(me.id))?.analysis ?? 0) as number; // analiz tesisi: yalnız bilgi derinliği, güç değil
    return { depth, clan: { id: o.id, name: o.name, tag: o.tag, crest: o.crest, level: o.centerLevel, league: S.CLAN_TIERS[v.tier], fx: S.activeEffect(o.effects || [], { inClan: true, now: this.now() }).kind, prestige: o.prestige, motivation: o.motivation, fans: o.fans }, avgStrength: strength, form: v.form.slice(-10), winRate: v.played ? Math.round((v.w / v.played) * 100) : 0, unbeaten: v.unbeaten, attack: v.repMatches ? Math.round((v.repGf / v.repMatches) * 100) / 100 : 0, defense: v.repMatches ? Math.round((v.repGa / v.repMatches) * 100) / 100 : 0, titles: o.effects.length, roster: roster.sort((a, b) => b.rating - a.rating), recent: prev, headToHead: head };
  }

  // ------------------------------------------------------------ kuyruk / eşleşme / kadro
  async queueWar(uid: number, size: number, roster?: number[], tid?: string): Promise<{ ok: true; id: string } | Err> {
    return this.run(async () => {
      if (!(S.WAR_SIZES as readonly number[]).includes(size)) return { error: 'bad_size' }; const c = await this.warClanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.isManager(c, uid)) return { error: 'forbidden' };
      const cfg = await this.clans.cfg(); const v = this.rollWc(await this.wc(c.id)); const maxActive = cfg.war.maxActive ?? 2;
      const busy = await this.busyOf(c.id); const free = Object.keys(c.members).map(Number).filter((u) => !busy.includes(u));
      if (Object.keys(c.members).length < size) return { error: 'not_enough_members' }; if (free.length < size) return { error: 'not_enough_free' };
      void maxActive; /* V4.3.45: aynı anda ekip sayısı sabit değil; üye sayısına bağlıdır (boşta üye kalmayınca yeni ekip kurulamaz) */
      if (v.dayCount + this.qs(v).length >= S.warDayCap(cfg.war.perDay)) return { error: 'daily_limit' };
      if (roster && roster.length && (roster.length !== size || new Set(roster).size !== size || roster.some((u) => !c.members[u]))) return { error: 'bad_roster' }; // eksik/fazla/yabancı oyuncu: savaş başlatılmaz
      const mine = await this.drafts(c.id); const dr = tid ? mine.find((d) => d.id === tid) : undefined; if (tid && (!dr || dr.size !== size)) return { error: 'not_found' }; if (dr && this.qs(v).some((q) => q.tid === tid)) return { error: 'locked' };
      let r = roster; if (!r || !r.length) { const prio = await this.prioritySet(c); if (prio.size) r = (await this.planTeams(c.id, await this.eligibleSorted(c), size, 1)).teams[0]; } if (!r || !r.length) r = [...(await this.bestMembers(c, size, [...busy, ...free.filter((u) => u < 0)])), ...(await this.bestMembers(c, size, busy))].filter((u, i, a) => a.indexOf(u) === i).slice(0, size); /* gerçek üyeler öncelikli, eksikler yapay zekâ üyeleriyle tamamlanır */ if (r.length !== size || new Set(r).size !== size || r.some((u) => !c.members[u])) return { error: 'bad_roster' };
      if (r.some((u) => busy.includes(u))) return { error: 'player_busy' };
      if (this.hire) { const hc = await this.hire.rosterCheck(c.id, r); if (hc !== 'ok') return { error: hc }; } // yapay zekâ oyuncusu kuralları (açık/etkin/gerçek oyuncu şartı)
      const id = await this.teamId();
      v.queues = [...this.qs(v).filter((q) => q.id !== 'Q0'), { id, size: size as S.WarSize, roster: r, at: this.now(), ...(dr ? { tid: dr.id, name: dr.name } : {}) }]; delete v.queue; await this.putWc(c.id, v); return { ok: true as const, id };
    });
  }
  /** Savaş ekibine alınabilecek üyeler: boşta, yasaksız, seçilmeye açık ve (gerçek üye için) oynamaya uygun. */
  async eligibleFree(c: Clan): Promise<number[]> { return [...(await this.memberStates(c))].filter(([, st]) => st === 'eligible').map(([u]) => u); }
  // ---------------------------------------------------------------- V4.3.200: öncelikli savaş kadrosu (elle atama; kalıcı)
  private prioKey(clanId: number) { return `warprio:${clanId}`; }
  /** Geçerli atamalar: yalnız hâlâ üye olan ve atandığı üyelik süren kişiler (ayrılıp dönen üye yeniden atanmalıdır). */
  async prioritySet(c: Clan): Promise<Set<number>> {
    const d = ((await this.store.kvGet(this.prioKey(c.id))) as Record<string, number> | undefined) || {}; const out = new Set<number>();
    for (const [u, j] of Object.entries(d)) { const m = c.members[Number(u)] as any; if (m && (m.joinedAt || 0) === j) out.add(Number(u)); } return out;
  }
  async priorityOf(uid: number): Promise<{ ids: number[]; canManage: boolean } | Err> {
    const c = await this.warClanOf(uid); if (!c) return { error: 'no_clan' }; return { ids: [...(await this.prioritySet(c))], canManage: this.isManager(c, uid) };
  }
  /** Ata / çıkar: yalnız başkan veya savaş yetkisi olan üye. Klan üyeliği ve kesinleşmiş savaş kadroları DEĞİŞMEZ; bir sonraki aramada geçerli olur. */
  async setPriority(actor: number, target: number, on: boolean): Promise<{ ok: true; ids: number[] } | Err> {
    return this.run(async () => {
      const c = await this.warClanOf(actor); if (!c) return { error: 'no_clan' }; if (!this.isManager(c, actor)) return { error: 'forbidden' };
      const m = c.members[target] as any; if (on && !m) return { error: 'not_member' };
      await this.store.kvUpdate<Record<string, number>>(this.prioKey(c.id), (cur) => { const d = { ...(cur || {}) }; if (on) d[String(target)] = m.joinedAt || 0; else delete d[String(target)]; return d; });
      return { ok: true as const, ids: [...(await this.prioritySet(c))] };
    }).then((r) => { if ((r as any).ok) this.paidKick(); return r; });
  }
  /** Atanmışlar öne (kendi aralarında sıra korunur), sonra diğerleri. Atama yoksa sıra aynen kalır. */
  private prioritize(list: number[], prio: Set<number>): number[] { return prio.size ? [...list.filter((u) => prio.has(u)), ...list.filter((u) => !prio.has(u))] : list; }
  /** V4.3.201 ORTAK ekip planlayıcı (Savaş Ara, ücretli/ücretsiz Otomatik Savaş ve ekrandaki ekip sayısı): sıralı havuzdan en çok `want` geçerli ekip.
   *  Kiralık yapay zekâ kuralı (açık, etkin, ekipte en az `minReal` kiralık olmayan üye) önceden hesaplanır; gerçek üyeler ekiplere dengeli dağıtılır, sıra (öncelik) korunur.
   *  Kural yüzünden kullanılamayan üye diğer ekipleri engellemez. Ekip kurulamazsa `block` gerçek nedeni söyler. */
  private async planTeams(clanId: number, pool: number[], size: number, want: number): Promise<{ teams: number[][]; block?: 'members' | 'need_real' | 'ai_off' }> {
    let usable = [...pool]; let minR = 0; let aiOff = false;
    if (this.hire && usable.some((u) => isHireUid(u))) {
      const cfg = await this.hire.cfg(); const ok = new Set<number>(); if (cfg.enabled && cfg.war) for (const u of usable) if (isHireUid(u) && (await this.hire.eligible(clanId, u))) ok.add(u);
      const n = usable.length; usable = usable.filter((u) => !isHireUid(u) || ok.has(u)); aiOff = usable.length < n; minR = Math.min(cfg.minReal, size);
    }
    const hires = usable.filter((u) => isHireUid(u)).length, others = usable.length - hires;
    let k = Math.min(Math.max(0, want), Math.floor(usable.length / size)); if (minR > 0) k = Math.min(k, Math.floor(others / minR)); while (k > 0 && others + Math.min(hires, k * (size - minR)) < k * size) k--;
    const teams: number[][] = []; let avail = usable;
    for (let t = 0; t < k; t++) {
      const after = k - t - 1; const roster: number[] = []; let ai = 0, real = 0, left = avail.filter((u) => !isHireUid(u)).length;
      for (const u of avail) {
        if (roster.length === size) break;
        if (isHireUid(u)) { if (ai < size - minR) { roster.push(u); ai++; } } else if (real < minR || left - 1 >= after * minR) { roster.push(u); real++; left--; }
      }
      if (roster.length < size) break; const taken = new Set(roster); avail = avail.filter((u) => !taken.has(u)); teams.push(roster);
    }
    if (teams.length || want <= 0) return { teams };
    return { teams, block: pool.length < size ? 'members' : usable.length < size && aiOff ? 'ai_off' : 'need_real' };
  }
  /** Manuel "Savaş Ara" ve ücretli Otomatik Savaş'ın ORTAK uygun üye sıralaması (boşta, yasaksız, seçilebilir; yapay zekâ üyeleri dâhil). */
  private async rotation(clanId: number): Promise<Record<string, any>> { return ((await this.store.kvGet(`warrot:${clanId}`)) as Record<string, any> | undefined) || {}; }
  /** Eşleşen kadronun oyuncuları sıranın sonuna geçer. */
  private async rotated(clanId: number, roster: number[]) { if (!(clanId > 0)) return; const r = await this.rotation(clanId); r.n = (r.n || 0) + 1; for (const u of roster) r[u] = [this.now(), (r[u]?.[1] ?? 0) + 1, r.n]; await this.store.kvPut(`warrot:${clanId}`, r); }
  private async eligibleSorted(c: Clan): Promise<number[]> {
    const ok = await this.eligibleFree(c); const rt = new Map<number, number>(); for (const u of ok) rt.set(u, await this.rating(u)); const rot = await this.rotation(c.id); const last = (u: number) => rot[u]?.[0] ?? 0, games = (u: number) => rot[u]?.[1] ?? 0;
    /* V4.3.203: adil sıra — en uzun süredir oynamayan (hiç oynamayan) önce; eşitlikte az oynayan, sonra gerçek oyuncu ve güç. Elle atanan öncelikli kadro yine en başta. */
    ok.sort((x, y) => last(x) - last(y) || games(x) - games(y) || Number(y > 0) - Number(x > 0) || (rt.get(y)! - rt.get(x)!) || x - y); const prio = await this.prioritySet(c); const l = this.prioritize(ok, prio); if (!prio.size) return l;
    /* V4.3.206: atanmamış üye hiç oynamadan kalmasın — klanın son 3 ekibine giremeyen uygun üye, ekip başına en çok BİR yer alır; yerine en son oynayan atanmış üye bir savaş dinlenir. */
    const k = Math.floor(l.length / 5), inside = l.slice(0, k * 5), outside = l.slice(k * 5); const starving = outside.filter((u) => !prio.has(u) && (rot.n || 0) - (rot[u]?.[2] ?? 0) >= 3).slice(0, Math.max(0, k - inside.filter((u) => !prio.has(u)).length));
    starving.forEach((u) => { const at = inside.reduce((b, x, i) => (prio.has(x) && (b < 0 || last(x) >= last(inside[b])) ? i : b), -1); if (at < 0 || inside.filter((x) => prio.has(x)).length <= 1) return; const [o] = inside.splice(at, 1, u); outside.splice(outside.indexOf(u), 1, o); });
    return [...inside, ...outside];
  }
  /** ORTAK ekip kurma: 5'erli ekipler, her biri bağımsız arama kuyruğu girdisi. Ücretli sistemde girdi `paid` işaretlenir (hak arama sırasında rezerve sayılır). */
  private async formTeams(c: Clan, v: WarClan, want: number, ok: number[], paid: boolean): Promise<{ q: Q[]; teams: string[]; block?: 'members' | 'need_real' | 'ai_off' }> {
    const teams: string[] = []; const q = this.qs(v).filter((x) => x.id !== 'Q0'); const plan = await this.planTeams(c.id, ok, 5, want);
    for (const roster of plan.teams) { const id = await this.teamId(); q.push({ id, size: 5, roster, at: this.now(), auto: true, ...(paid ? { paid: true } : {}) } as Q); teams.push(id); }
    return { q, teams, block: plan.block };
  }
  /** V4.3.45 "Savaş Ara": uygun (boşta, yasaksız, seçilmeye açık) üyeleri 5'erli ekiplere böler; her ekip bağımsız rakip arar. Eksik kalanlar bir sonraki ekip için bekler. */
  async findWars(uid: number): Promise<{ ok: true; teams: string[]; waiting: number; skipped: number } | Err> {
    return this.run(async () => {
      const c = await this.warClanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.isManager(c, uid)) return { error: 'forbidden' }; const cfg = await this.clans.cfg(); await this.healQueues(c); const v = this.rollWc(await this.wc(c.id));
      const ok = await this.eligibleSorted(c);
      const room = Math.max(0, S.warDayCap(cfg.war.perDay) - v.dayCount - this.qs(v).length); const want = Math.min(Math.floor(ok.length / 5), room); if (want <= 0) return { error: ok.length < 5 ? (ok.length + (await this.eligibleReport(c)).aiOff >= 5 ? 'ai_inactive' : 'not_enough_free') : 'daily_limit' };
      const { q, teams, block } = await this.formTeams(c, v, want, ok, false);
      if (!teams.length) return { error: block === 'need_real' ? 'ai_needs_real' : block === 'ai_off' ? 'ai_inactive' : 'not_enough_free' }; v.queues = q; delete v.queue; await this.putWc(c.id, v); const picked = q.filter((x) => teams.includes(x.id)).flatMap((x) => x.roster).filter((u) => u > 0); if (picked.length) try { void Promise.resolve(this.onTeam?.({ id: teams[0], clan: lite(c)!, size: 5 }, picked)).catch(() => undefined); } catch { /* sessiz */ }
      return { ok: true as const, teams, waiting: ok.length - teams.length * 5, skipped: Math.max(0, want - teams.length) };
    });
  }
  /** Oynanmış maçın canlı izleme kaydı (otomatik veya manuel); yalnız savaştaki iki klanın üyeleri. */
  async replayOf(uid: number, warId: string, idx: number): Promise<any | Err> {
    const w = await this.getWar(warId); if (!w) return { error: 'not_found' }; const id = await this.clans.clanIdOf(uid); const man = id ? await this.managed(id) : null; const mine = id !== undefined && id !== null && (w.a === id || w.b === id || (man && (w.a === -man.n || w.b === -man.n))); if (!mine) return { error: 'not_found' };
    const m = w.matches.find((x) => x.idx === idx); const rec0 = m ? await this.store.kvGet(`warrep:${warId}:${idx}`) : null; const rec = rec0 ? { ...(rec0 as any) } : null; if (!m || !rec) return { error: 'not_found' }; { const x = rec as any; if (x.cfgz) { try { x.cfg = JSON.parse(inflateRawSync(Buffer.from(x.cfgz, 'base64')).toString('utf8')); } catch { /* kadro kaydı okunamazsa olay listesi yeterli */ } } } const { cfgz: _z, ...rest } = rec as any; void _z; return { ok: true, warId, idx, auto: !!m.auto, res: rest, mine: m.a === uid ? 'home' : m.b === uid ? 'away' : 'home', home: (rec as any).home, away: (rec as any).away };
  }
  private async teamId() { const n = ((await this.store.kvGet('warteam:next')) as number | undefined) || 1; await this.store.kvPut('warteam:next', n + 1); return `T${n}`; }
  async cancelQueue(uid: number, id?: string): Promise<{ ok: true } | Err> {
    return this.run(async () => {
      const c = await this.clans.clanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.isManager(c, uid)) return { error: 'forbidden' }; const v = await this.wc(c.id); const l = this.qs(v); if (!l.length) return { error: 'not_queued' };
      const keep = id ? l.filter((q) => q.id !== id) : l.slice(1); if (id && keep.length === l.length) return { error: 'not_queued' }; v.queues = keep; delete v.queue; await this.putWc(c.id, v); return { ok: true as const };
    });
  }
  /** Eşleşme kesinleştikten sonra kadro DEĞİŞTİRİLEMEZ (zayıf kadroyla eşleşip güçlü oyuncu ekleme istismarı önlenir). Kadro yalnız eşleşmeden önce, aramayı iptal ederek düzenlenir. */
  async setRoster(uid: number, warId: string, _roster: number[]): Promise<{ ok: true } | Err> {
    return this.run(async () => {
      const c = await this.warClanOf(uid); const w = await this.getWar(warId); if (!c || !w || (w.a !== c.id && w.b !== c.id)) return { error: 'not_found' }; if (!this.isManager(c, uid)) return { error: 'forbidden' };
      return { error: 'locked' };
    });
  }
  /** Kuyruktaki klanları benzer güç ve komşu ligle eşleştirir; temsilci sayıları eşittir. */
  async matchmake(): Promise<string[]> {
    return this.run(async () => {
      const made: string[] = []; const wc = (await this.clans.cfg()).war; const now = this.now(); const clans = await this.warClans(); const wcs = new Map<number, WarClan>();
      for (const c of clans) wcs.set(c.id, await this.wc(c.id));
      type E = { key: string; qid: string; id: number; strength: number; v: WarClan; c: Clan; roster: number[]; at: number; auto: boolean; paid?: boolean };
      for (const size of S.WAR_SIZES) {
        const q: E[] = [];
        for (const c of clans) {
          const v = wcs.get(c.id)!; const l = this.qs(v); if (!l.some((x) => x.size === size)) continue;
          // klandan ayrılan üyesi olan otomatik ekip ve 1 saattir eşleşemeyen otomatik ekip dağıtılır (üyeler serbest kalır)
          const keep = l.filter((x) => x.size !== size || (Object.keys(c.members).length >= size && !(x.auto && (now - x.at > 3600_000 || x.roster.some((u) => !c.members[u])))));
          if (keep.length !== l.length) { v.queues = keep; delete v.queue; await this.putWc(c.id, v); }
          for (const x of keep) if (x.size === size) q.push({ key: `${c.id}:${x.id}`, qid: x.id, id: c.id, strength: await this.rosterStrength(x.roster), v, c, roster: x.roster, at: x.at, auto: !!x.auto, paid: !!x.paid });
        }
        if (!q.length) continue;
        // Seçilen kadronun gücü esas alınır: ilk pencerede en dar fark/seviye, sonra genişler; çok daha güçlü rakip hiçbir zaman eşleşmez. (Eski lig kademesi eşleştirmeyi etkilemez.)
        const win = (age: number) => (age < wc.win1Ms ? { pct: wc.pct1, lvl: wc.lvl1 } : age < 300_000 ? { pct: wc.pct2, lvl: wc.lvl2 } : { pct: wc.pct2 * 1.5, lvl: 99 });
        const hasSim = clans.some((c) => c.id < 0), early = new Set<string>(); q.sort((x, y) => Number(y.id > 0) - Number(x.id > 0) || Number(x.auto) - Number(y.auto) || x.at - y.at || x.id - y.id); const used = new Set<string>(); // gerçek kullanıcıların kurduğu ekipler önce
        const create = async (a: E, b: { c: Clan; roster: number[]; strength: number; auto: boolean }) => {
          const n = ((await this.store.kvGet('warnext')) as number | undefined) || 1; await this.store.kvPut('warnext', n + 1); const id = `W${n}`; const sim = a.id < 0 || b.c.id < 0;
          const w: War = { id, size, a: a.id, b: b.c.id, rosterA: a.roster, rosterB: b.roster, strengthA: a.strength, strengthB: b.strength, status: 'scheduled', createdAt: now, lockAt: now + wc.lockMs, startAt: now + wc.lockMs, endAt: now + wc.lockMs + wc.durationMs, matches: [], cl: { a: lite(a.c)!, b: lite(b.c)! }, ...(sim ? { sim: true } : {}), ...(a.auto && b.auto ? { auto: true } : {}), ...(a.paid || (b as any).paid ? { aw: { ...(a.paid ? { a: true } : {}), ...((b as any).paid ? { b: true } : {}) } } : {}) };
          await this.log.put(w); await this.rotated(a.id, a.roster); await this.rotated(b.c.id, b.roster); if (wc.lockMs <= 0) await this.lockWar(w);
          try { void Promise.resolve(this.onPair?.(w, { a: a.c.name, b: b.c.name })).catch(() => undefined); } catch { /* bildirim hatası eşleşmeyi bozmaz */ }
          return w;
        };
        const finish = async (id: number, qid: string | null, opp: Clan, w: War) => { const v = this.rollWc(await this.wc(id)); v.queues = this.qs(v).filter((z) => z.id !== qid); delete v.queue; v.dayCount++; v.opps = [...(v.opps || (v.lastOpp ? [v.lastOpp] : [])), opp.id].slice(-OPP_MEMORY); v.lastOpp = opp.id; await this.putWc(id, v); wcs.set(id, v); if (id > 0) await this.clans.news(id, 'war_scheduled', { warId: w.id, size, startAt: w.startAt, opponent: opp.name, opponentId: opp.id, ...(qid ? { teamId: qid } : {}) }); };
        for (const a of q) {
          if (used.has(a.key)) continue; const age = now - a.at; if (a.paid && age < PAID_SEARCH_MIN_MS) continue; let best: E | null = null, bd = Infinity, bestStale = false; let alt: Awaited<ReturnType<WarService['idleSim']>> = null;
          /* V4.3.240: gerçek klan – gerçek klan her zaman önce (son 2 rakipten biri değilse). Yapay zekâ klanı, gerçek klan simAfterMs kadar beklemeden rakip olamaz; bekleme süresi AYNIDIR. */
          for (const b of q) {
            if (b.key === a.key || used.has(b.key) || b.id === a.id || (b.paid && now - b.at < PAID_SEARCH_MIN_MS)) continue; const w1 = win(Math.max(age, now - b.at)); const rr = a.id > 0 && b.id > 0; const mixed = a.id > 0 !== b.id > 0;
            if (mixed && hasSim && now - (a.id > 0 ? a.at : b.at) < wc.simAfterMs) continue;
            const diff = Math.abs(a.strength - b.strength); const base = Math.max(a.strength, b.strength) || 1; if ((diff / base) * 100 > (rr ? Math.max(w1.pct, wc.pct2 * 1.5) : w1.pct)) continue; if (base / Math.max(1, Math.min(a.strength, b.strength)) > wc.maxRatio) continue;
            if (!rr && Math.abs((a.c.centerLevel || 1) - (b.c.centerLevel || 1)) > w1.lvl) continue; const stale = rr && ((a.v.opps || [a.v.lastOpp]).slice(-2).includes(b.id) || (b.v.opps || [b.v.lastOpp]).slice(-2).includes(a.id));
            const d = diff + (rr && !stale ? 0 : 1000) + (stale ? 200 : 0) + Math.max(seenRate(a.v, b.id), seenRate(b.v, a.id)) * 100; if (d < bd) { bd = d; best = b; bestStale = stale; }
          }
          /* aynı iki gerçek klan arka arkaya eşleşmesin: önce farklı rakip aranır, bulunamazsa yine eşleşirler */
          if (best && bestStale && hasSim && wc.simEnabled && Math.max(age, now - best.at) < wc.simAfterMs * 3) { if (Math.min(age, now - best.at) < wc.simAfterMs) continue; alt = await this.idleSim(a, size, clans, wcs, wc, now, false); if (alt) { early.add(best.key); best = null; } /* ayrılan diğer gerçek klan da aynı turda farklı rakip alır, beklemede kalmaz */ }
          /* V4.3.249: kuyruktaki yapay zekâ klanıyla yeni oynandıysa boştaki farklı bir yapay zekâ klanı tercih edilir (gerçek klan önceliği değişmez) */
          if (best && !alt && a.id > 0 && best.id < 0 && wc.simEnabled && recentOpp(a.v, best.id)) { const o = await this.idleSim(a, size, clans, wcs, wc, now, false, true); if (o && !recentOpp(a.v, o.c.id)) { alt = o; best = null; } }
          if (best) { const b = best; used.add(a.key); used.add(b.key); const w = await create(a, b); if (a.id > 0 && b.id > 0) await this.bumpStat('real'); await finish(a.id, a.qid, b.c, w); await finish(b.id, b.qid, a.c, w); if (a.paid) await this.paidStarted(a.id, w.id); if (b.paid) await this.paidStarted(b.id, w.id); made.push(w.id); continue; }
          // Gerçek rakip bulunamadı: yeterince beklediyse benzer güçte, o an boşta olan yapay zekâ klanı kullanılır (admin ayarına bağlı). Yapay zekâ klanı da aynı günlük ve eş zamanlı savaş sınırlarına uyar.
          const st = ((await this.store.kvGet('warsim:stat')) as { real: number; sim: number } | undefined) || { real: 0, sim: 0 }; const share = st.real + st.sim ? (st.sim / (st.real + st.sim)) * 100 : 0; const after = a.paid ? (share > wc.simShare ? wc.simAfterMs * 2 : wc.simAfterMs) : a.auto ? 600_000 : share > wc.simShare ? wc.simAfterMs * 2 : wc.simAfterMs;
          if (!alt && (!wc.simEnabled || (age < after && !early.has(a.key)))) continue; const opp = alt || (await this.idleSim(a, size, clans, wcs, wc, now, age >= after * 3)); if (!opp) continue;
          const w = await create(a, opp); await finish(a.id, a.qid, opp.c, w); await finish(opp.c.id, null, a.c, w); if (a.paid) await this.paidStarted(a.id, w.id); if (a.id > 0 && !a.auto) await this.bumpStat('sim'); made.push(w.id); used.add(a.key);
        }
      }
      return made;
    });
  }
  private async bumpStat(k: 'real' | 'sim') { const st = ((await this.store.kvGet('warsim:stat')) as { real: number; sim: number } | undefined) || { real: 0, sim: 0 }; st[k]++; await this.store.kvPut('warsim:stat', st); }
  /** Boşta, sınırları dolmamış ve gücü en yakın yapay zekâ klanı. Güç farkı önce pct2 içinde aranır; uzun beklemede en yüksek güç oranına kadar genişler. */
  private async idleSim(a: { id: number; strength: number; v: WarClan }, size: number, clans: Clan[], wcs: Map<number, WarClan>, wc: S.ClanCfg['war'], now: number, wide: boolean, /** kuyrukta uygun ama yeni oynanmış rakip var: beklemek yerine farklı klan aranır */ other = false) {
    type Cand = { c: Clan; roster: number[]; strength: number; auto: boolean; pct: number; d: number }; const cand: Cand[] = [];
    /* V4.3.249: "… Kurtları" gibi aynı sözcüklü adlar art arda gelip aynı klan sanılmasın */ const words = (x: string) => x.toLocaleLowerCase('tr').split(/\s+/).filter((k) => k.length > 2); const lastWords = new Set((a.v.opps || []).slice(-3).flatMap((id) => words(clans.find((c) => c.id === id)?.name || '')));
    for (const c of clans) {
      if (c.id >= 0 || c.id === a.id) continue; const v = this.rollWc(wcs.get(c.id) || (await this.wc(c.id))); if (v.dayCount + this.qs(v).length >= S.warDayCap(wc.perDay)) continue;
      const act = (await this.log.active(c.id)).filter((w) => w.status !== 'done').length; /* V4.3.45: ekip sayısı üye sayısına bağlı */
      const busy = await this.busyOf(c.id); const free = Object.keys(c.members).map(Number).filter((u) => !busy.includes(u)); if (free.length < size) continue;
      const rated = (await Promise.all(free.map(async (u) => ({ u, d: Math.abs((await this.rating(u)) - a.strength) })))).sort((x, y) => x.d - y.d || y.u - x.u); const roster = rated.slice(0, size).map((x) => x.u); const strength = await this.rosterStrength(roster);
      const hi = Math.max(strength, a.strength), lo = Math.max(1, Math.min(strength, a.strength)); if (hi / lo > wc.maxRatio) continue; const pct = ((hi - lo) / hi) * 100;
      /* V4.3.240: güç sınırları aynı; uygunlar arasından yakında karşılaşılmayan ve rastgele seçilir (hep aynı isimler gelmesin) */ const d = (hi - lo) * 0.5 + act * 3 + seenRate(a.v, c.id) * 100 + (words(c.name).some((k) => lastWords.has(k)) ? 15 : 0) + (h32(`${c.id}:${a.id}:${now}`) % 1000) / 100; cand.push({ c, roster, strength, auto: false, pct, d });
    }
    const pickIn = (lim: number, fresh: boolean) => cand.filter((x) => x.pct <= lim && (!fresh || !recentOpp(a.v, x.c.id))).sort((x, y) => x.d - y.d)[0] || null;
    const near = pickIn(wide ? 100 : wc.pct2, false); if (!near && !other) return null; /* bekleme kuralı aynı: yakın güçte rakip yoksa beklenir */
    /* V4.3.249: yakın güçteki klanların hepsiyle yeni oynandıysa (güçlü klanlarda yalnız 2–3 aday kalıyordu) aralık kademeli açılır; en yüksek güç oranı (maxRatio) hiç aşılmaz */
    if (!near || recentOpp(a.v, near.c.id)) for (const k of [1, 1.5, 2, 2.5]) { const f = pickIn(wc.pct2 * k, true); if (f) return f; }
    return near;
  }

  // ------------------------------------------------------------ kilitleme / oynama / sonuç
  async advance(): Promise<{ locked: string[]; played: string[] }> {
    return this.run(async () => {
      const out = { locked: [] as string[], played: [] as string[] }; const now = this.now(); const cfg = (await this.clans.cfg()).war; let budget = 8;
      for (const w of await this.log.active()) {
        try { // tek bir bozuk kayıt diğer savaşları durdurmaz
          if (w.status === 'done') { await this.settle(w); continue; } // sunucu tam sonuç işlenirken kapandıysa kaldığı yerden tamamlanır
          if (w.status === 'scheduled' && now >= w.lockAt) { await this.lockWar(w); out.locked.push(w.id); }
          if (w.status !== 'locked') continue; const end = w.endAt ?? w.startAt; for (const l of [...(w.lives || [])]) await this.closeLive(w, l.idx);
          if (!w.reminded && now >= end - (cfg.remindMs ?? 1_800_000)) { w.reminded = true; await this.log.put(w); await this.remind(w); }
          if (now >= end - (cfg.autoStartMs ?? 900_000)) { if (!(w as any).autoNoted) { (w as any).autoNoted = true; await this.log.put(w); await this.notifyAuto(w); } await this.autoPlay(w); }
          else for (const [i, p] of (w.pairs || []).entries()) { // yapay zekâ temsilcileri maçlarını savaş süresine yayarak başlatır
            if (p[0] > 0 || p[1] > 0 || budget <= 0 || w.matches.some((m) => m.idx === i) || w.lives?.some((l) => l.idx === i)) continue; if (now >= w.startAt + (0.05 + (h32(`t:${w.id}:${i}`) % 800) / 1000) * (end - w.startAt)) { if (this.liveOn) await this.beginLive(w, i, true, undefined, false); else await this.playPair(w, i, false); budget--; }
          }
          if (await this.maybeFinish(w, now >= end)) out.played.push(w.id);
        } catch (e) { console.error('war-advance', w.id, e); }
      }
      return out;
    });
  }
  /** Simülasyon klanları (gerçek insan hesabı değil, negatif kimlikli kalıcı kayıtlar). */
  sims?: { list(): Promise<SimInfo[]> }; autoCfg?: AutoCfg;
  private simCache: { at: number; l: SimInfo[] } | null = null;
  async simList(fresh = false): Promise<SimInfo[]> { if (!fresh && this.simCache && Math.abs(this.now() - this.simCache.at) < 20_000) return this.simCache.l; const l = (await this.sims?.list()) || []; this.simCache = { at: this.now(), l }; return l; }
  /** Klan kimliği kalıcı anlık görüntüsü: haftalık rakip yenilemesinde listeden çıksa bile süren savaş ve geçmiş bozulmaz. */
  private async simInfo(n: number): Promise<SimInfo | null> {
    const it = (await this.simList()).find((x) => simNo(x.sid) === n); const k = `warsim:snap:${n}`; const old = (await this.store.kvGet(k)) as SimInfo | undefined; if (!it) return old || null;
    if (!old || old.name !== it.name || old.level !== it.level || old.members !== it.members || old.logo !== it.logo) await this.store.kvPut(k, { sid: it.sid, name: it.name, tag: it.tag, logo: it.logo, level: it.level, members: it.members }); return it;
  }
  private async simBase(uid: number) { if (isHireUid(uid)) { const t = await this.hire?.team(-uid - 90_000_000); if (t) return t.power; } const n = Math.floor(-uid / 100); const lv = (await this.simInfo(n))?.level || 1; return 50 + Math.min(24, lv * 2) + (h32(`sb:${uid}`) % 5) - 2; }
  /** Gerçek kullanıcının katıldığı yapay zekâ klanı: gerçek klan kaydına dönüşür ama ekiplerini yapay zekâ üyeleriyle tamamlamayı sürdürür. */
  async managed(clanId: number): Promise<Managed | null> { if (!(clanId > 0)) return null; const m = await this.clans.origin(clanId); return m?.sid ? { n: simNo(m.sid), logo: m.logo, at: m.at || 0 } : null; }
  private simMembers(n: number, count: number): Record<number, any> {
    const pre = S.AI_DEFAULTS.pools.clubPre, suf = S.AI_DEFAULTS.pools.clubSuf; const base = h32(`sm:${n}`); const out: Record<number, any> = {};
    for (let k = 1; k <= count; k++) { const uid = -(n * 100 + k); out[uid] = { userId: uid, name: `${pre[(base + k * 7) % pre.length]} ${suf[(base + k * 5) % suf.length]}`, role: 'member', joinedAt: 0 }; } return out;
  }
  async logoOf(uid: number): Promise<any> { return uid < 0 ? { aiLogo: S.AI_LOGOS[h32(`sl:${uid}`) % S.AI_LOGOS.length] } : (await this.crOf?.(uid).catch(() => null)) ?? null; }
  async clanOrSim(id: number): Promise<Clan | null> {
    if (id >= 0) { /* V4.3.203: savaş ekipleri yalnız üye listesinde görünen üyelerden (gerçek + kiralık yapay zekâ) kurulur */
      const c = await this.clans.getPublic(id); if (!c) return null; const hm = this.hire ? await this.hire.warMembers(id) : {}; const seen = { ...c.members, ...hm }; const n = Object.keys(seen).length;
      /* yalnız 5'ten az üyeli eski yapay zekâ klanı tek ekibe tamamlanır (tek gerçek üyeli klan da savaşabilsin); 5 ve üzerinde görünmeyen üye YOKTUR */
      if (n < 5) { const m = await this.managed(id); if (m) return { ...c, members: { ...this.simMembers(m.n, 5 - n), ...seen } }; } return n > Object.keys(c.members).length ? { ...c, members: seen } : c;
    }
    const it = await this.simInfo(-id); if (!it) return null; const members = this.simMembers(-id, Math.max(10, Math.min(30, it.members ?? 20)));
    return { id, name: it.name, tag: it.tag, desc: '', crest: `ai:${it.logo}`, leaderId: 0, createdAt: 0, centerLevel: it.level, xp: 0, prestige: 0, motivation: 50, seen: [], fans: 0, fanSeen: [], balance: 0, members, joinMode: 'approval', minLevel: 1, applications: [], invites: [], effects: [], stats: { wins: 0, losses: 0, draws: 0, streak: 0 } } as any;
  }
  /** Savaşın bir tarafı: klan kapanmış olsa bile kayıtlı kimlik ve kadroyla savaş tamamlanır. */
  private async warSide(w: War, side: 'a' | 'b'): Promise<Clan> {
    const c = await this.clanOrSim(w[side]); if (c) { /* önceki sürümde başlamış savaşların görünmeyen üyeli kadrosu da tamamlanabilsin */
      const miss = (side === 'a' ? w.rosterA : w.rosterB).filter((u) => u < 0 && !isHireUid(u) && !c.members[u]); if (!miss.length || w[side] <= 0) return c; const m = await this.managed(w[side]); return m ? { ...c, members: { ...this.simMembers(m.n, 30), ...c.members } } : c; } const k = w.cl?.[side]; const members: Record<number, any> = {}; for (const u of side === 'a' ? w.rosterA : w.rosterB) members[u] = { userId: u, name: await this.clans.names?.name(u, `#${Math.abs(u)}`) ?? `#${Math.abs(u)}`, role: 'member', joinedAt: 0 };
    return { id: w[side], name: k?.name || 'Kapanmış klan', tag: k?.tag || '', crest: k?.crest || '', centerLevel: 1, members, effects: [], stats: { wins: 0, losses: 0, draws: 0, streak: 0 }, prestige: 0, motivation: 50, fans: 0, seen: [] } as any;
  }
  private async warClanOf(uid: number) { const id = await this.clans.clanIdOf(uid); return id ? this.clanOrSim(id) : null; }
  /** Savaşabilen tüm klanlar: gerçek klanlar + güncel yapay zekâ klanları. */
  private async warClans(): Promise<Clan[]> {
    const out: Clan[] = []; for (const c of await this.clans.listClans()) { const x = await this.clanOrSim(c.id); if (x) out.push(x); } const taken = new Set((await Promise.all(out.map((c) => this.managed(c.id)))).filter(Boolean).map((m) => m!.n));
    for (const s of await this.simList(true)) { const n = simNo(s.sid); if (taken.has(n)) continue; const x = await this.clanOrSim(-n); if (x) out.push(x); } return out;
  }
  // ------------------------------------------------------------ manuel ekipler ve klan otomatik savaş ayarı
  async drafts(clanId: number): Promise<Draft[]> { return (((await this.store.kvGet(`warteams:${clanId}`)) as { teams: Draft[] } | undefined)?.teams) || []; }
  /** Yetkili: kayıtlı ekip taslaklarını kaydeder (Ekip 1, Ekip 2…). Aramadaki (kilitli) ekibin kadrosu değiştirilemez. */
  async saveDrafts(uid: number, teams: { id?: string; name?: string; size: number; roster: number[] }[]): Promise<{ ok: true; teams: Draft[] } | Err> {
    return this.run(async () => {
      const c = await this.warClanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.isManager(c, uid)) return { error: 'forbidden' }; if (teams.length > 8) return { error: 'too_many' };
      const old = await this.drafts(c.id); const v = await this.wc(c.id); const locked = new Map(this.qs(v).filter((q) => q.tid).map((q) => [q.tid!, q])); const out: Draft[] = []; let n = ((await this.store.kvGet(`warteams:n:${c.id}`)) as number | undefined) || 0;
      for (const t of teams) {
        if (!(S.WAR_SIZES as readonly number[]).includes(t.size)) return { error: 'bad_size' }; if (new Set(t.roster).size !== t.roster.length || t.roster.length > t.size || t.roster.some((u) => !c.members[u])) return { error: 'bad_roster' };
        const prev = t.id ? old.find((d) => d.id === t.id) : undefined; if (t.id && !prev) return { error: 'not_found' };
        if (prev && locked.has(prev.id)) { if (prev.size !== t.size || prev.roster.join() !== t.roster.join()) return { error: 'locked' }; }
        const id = prev?.id ?? `D${++n}`; const name = String(t.name || '').trim().slice(0, 24) || `Ekip ${out.length + 1}`; out.push({ id, name, size: t.size as 5 | 10, roster: t.roster });
      }
      for (const d of old) if (locked.has(d.id) && !out.some((x) => x.id === d.id)) return { error: 'locked' }; // aramadaki ekip silinemez
      await this.store.kvPut(`warteams:n:${c.id}`, n); await this.store.kvPut(`warteams:${c.id}`, { teams: out }); return { ok: true as const, teams: out };
    });
  }
  async autoOf(c: Clan): Promise<ClanAuto & { adminOff: boolean; locked: boolean }> {
    const cf = (await this.clans.cfg()).war; const st = (await this.store.kvGet(`warauto:${c.id}`)) as Partial<ClanAuto> | undefined; const adm = (await this.store.kvGet(`waradm:${c.id}`)) as { off?: boolean } | undefined; const man = c.id < 0 || !!(await this.managed(c.id));
    return { on: st?.on ?? man, size: (st?.size ?? 0) as 0 | 5 | 10, maxTeams: Math.max(1, Math.min(cf.maxActive ?? 2, st?.maxTeams ?? cf.maxActive ?? 2)), perDay: cf.perDay > 0 ? Math.max(1, Math.min(cf.perDay, st?.perDay || cf.perDay)) : 0, waitMin: Math.max(cf.autoMinWait ?? 5, st?.waitMin ?? 15), from: st?.from ?? 0, to: st?.to ?? 0, adminOff: !!adm?.off, locked: false };
  }
  async setAuto(uid: number, p: Partial<ClanAuto>): Promise<{ ok: true; auto: ClanAuto } | Err> {
    return this.run(async () => {
      const c = await this.warClanOf(uid); if (!c) return { error: 'no_clan' }; if (!this.isManager(c, uid)) return { error: 'forbidden' };
      const cur = await this.autoOf(c); const n = (x: unknown, lo: number, hi: number, d: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x))) : d); const cf = (await this.clans.cfg()).war;
      const nx: ClanAuto = { on: typeof p.on === 'boolean' ? p.on : cur.on, size: ([0, 5, 10] as const).includes(p.size as any) ? (p.size as 0 | 5 | 10) : cur.size, maxTeams: n(p.maxTeams, 1, cf.maxActive ?? 2, cur.maxTeams), perDay: n(p.perDay, 1, S.warDayCap(cf.perDay), cur.perDay), waitMin: n(p.waitMin, cf.autoMinWait ?? 5, 720, cur.waitMin), from: n(p.from, 0, 23, cur.from), to: n(p.to, 0, 23, cur.to) };
      await this.store.kvPut(`warauto:${c.id}`, nx);
      if (!nx.on) { const v = await this.wc(c.id); const l = this.qs(v); const keep = l.filter((q) => !q.auto); if (keep.length !== l.length) { v.queues = keep; delete v.queue; await this.putWc(c.id, v); } } // otomatik kapanınca eşleşmemiş otomatik ekipler dağılır; BAŞLAMIŞ savaşlar normal sonuçlanır
      return { ok: true as const, auto: nx };
    });
  }
  /** Yönetim: tek klan için otomatik savaşı aç/kapat (yapay zekâ klanları dahil). */
  async adminSetClanAuto(clanId: number, off: boolean) { await this.store.kvPut(`waradm:${clanId}`, { off, at: this.now() }); if (off) { const v = await this.wc(clanId); const keep = this.qs(v).filter((q) => !q.auto); v.queues = keep; delete v.queue; await this.putWc(clanId, v); } return { ok: true as const }; }

  // ------------------------------------------------------------ yapay zekâ klanları: başlangıç savaş geçmişi (tek seferlik, kaynak etiketli)
  async seedCfg(): Promise<SeedCfg> { const c = (await this.store.kvGet('warseed:cfg')) as Partial<SeedCfg> | undefined; const r = (x: unknown, d: [number, number]): [number, number] => (Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n <= 200) && x[0] <= x[1] ? [x[0], x[1]] : d); return { strong: r(c?.strong, SEED_DEFAULT.strong), mid: r(c?.mid, SEED_DEFAULT.mid), low: r(c?.low, SEED_DEFAULT.low), days: Number.isInteger(c?.days) && c!.days! >= 1 && c!.days! <= 120 ? c!.days! : SEED_DEFAULT.days }; }
  async setSeedCfg(p: Partial<SeedCfg>) { const cur = await this.seedCfg(); const nx = { ...cur, ...p }; await this.store.kvPut('warseed:cfg', nx); return this.seedCfg(); }
  /** Plan: her yapay zekâ klanı için kalan başlangıç savaşı sayısı. Plan kalıcıdır: yeniden başlatma kaldığı yerden sürer, aynı savaşları ikinci kez üretmez. */
  async seedPlan(only?: number, count?: number): Promise<{ clans: number; wars: number }> {
    const cfg = await this.seedCfg(); const sims = (await this.simList(true)).map((x) => simNo(x.sid)); const plan = ((await this.store.kvGet('warseed:plan')) as { quota: Record<string, number> } | undefined) || { quota: {} };
    const str = new Map<number, number>(); for (const n of sims) { const c = await this.clanOrSim(-n); str.set(n, c ? await this.strength(c, 10) : 0); } const order = [...sims].sort((a, b) => str.get(b)! - str.get(a)! || a - b); let tot = 0, cl = 0;
    for (const [i, n] of order.entries()) {
      if (only !== undefined && n !== only) continue; const third = i < order.length / 3 ? 'strong' : i < (order.length * 2) / 3 ? 'mid' : 'low'; const [lo, hi] = cfg[third]; const target = count ?? lo + (h32(`sd:${n}`) % (hi - lo + 1));
      const have = count !== undefined ? 0 : (await this.log.sums(-n)).length + (plan.quota[n] || 0); const need = Math.max(0, target - have); if (need > 0) { plan.quota[n] = (plan.quota[n] || 0) + need; tot += need; cl++; }
    }
    await this.store.kvPut('warseed:plan', plan); return { clans: cl, wars: tot };
  }
  /** Zamanlayıcı adımı: planlanan savaşların birkaçını gerçek maç motoruyla oynatıp kayda geçirir. İlk açılışta bir kez otomatik plan kurulur. */
  async seedStep(batch = 6): Promise<{ made: number; left: number }> {
    if (!(await this.store.kvGet('warseed:auto:v1'))) { if (!(await this.simList(true)).length) return { made: 0, left: 0 }; await this.seedPlan(); await this.store.kvPut('warseed:auto:v1', { at: this.now() }); }
    const plan = (await this.store.kvGet('warseed:plan')) as { quota: Record<string, number> } | undefined; if (!plan) return { made: 0, left: 0 }; const left = () => Object.values(plan.quota).reduce((x, y) => x + y, 0); if (!left()) return { made: 0, left: 0 };
    return this.run(async () => {
      const cfg = await this.seedCfg(); const now = this.now(); const all = (await this.simList()).map((x) => simNo(x.sid)); let made = 0;
      while (made < batch && left() > 0) {
        const a = Object.keys(plan.quota).map(Number).filter((n) => plan.quota[n] > 0 && all.includes(n)).sort((x, y) => plan.quota[y] - plan.quota[x] || x - y)[0]; if (a === undefined) { plan.quota = {}; break; }
        const ca = await this.clanOrSim(-a); if (!ca) { plan.quota[a] = 0; continue; } const sa = await this.strength(ca, 10); const pick: { n: number; d: number; q: number }[] = [];
        for (const n of all) { if (n === a) continue; const c = await this.clanOrSim(-n); if (!c) continue; pick.push({ n, d: Math.abs((await this.strength(c, 10)) - sa), q: plan.quota[n] || 0 }); }
        pick.sort((x, y) => Number(y.q > 0) - Number(x.q > 0) || x.d - y.d || x.n - y.n); const b = pick[0]?.n; if (b === undefined) { plan.quota[a] = 0; continue; }
        const nx = (((await this.store.kvGet('warseed:next')) as number | undefined) || 0) + 1; await this.store.kvPut('warseed:next', nx); const id = `S${nx}`;
        await this.seedOne(id, a, b, cfg, now); plan.quota[a]--; if (plan.quota[b] > 0) plan.quota[b]--; made++;
      }
      await this.store.kvPut('warseed:plan', plan); return { made, left: left() };
    });
  }
  private async seedOne(id: string, a: number, b: number, cfg: SeedCfg, now: number) {
    const ca = (await this.clanOrSim(-a))!, cb = (await this.clanOrSim(-b))!; const size: S.WarSize = h32(`ss:${id}`) % 10 < 7 ? 5 : 10; const span = cfg.days * 1440; const at = Math.floor((now - 2 * 3600_000 - (h32(`st:${id}`) % span) * 60_000) / 60_000) * 60_000;
    const pick = async (c: Clan) => (await this.orderRoster(Object.keys(c.members).map(Number).sort((x, y) => h32(`sr:${id}:${x}`) - h32(`sr:${id}:${y}`)).slice(0, size)));
    const ra = await pick(ca), rb = await pick(cb); const w: War = { id, size, a: -a, b: -b, rosterA: ra, rosterB: rb, strengthA: await this.rosterStrength(ra), strengthB: await this.rosterStrength(rb), status: 'done', createdAt: at, lockAt: at, startAt: at, endAt: at + 3_600_000, locked: true, matches: [], pairs: ra.map((u, i) => [u, rb[i]] as [number, number]), ready: [], sim: true, auto: true, src: 'seed', cl: { a: lite(ca)!, b: lite(cb)! } };
    for (const [i, [ua, ub]] of w.pairs!.entries()) { const m = await this.playOne(ca, cb, ua, ub, `${id}:${i}`); m.idx = i; m.auto = true; w.matches.push(m); }
    const r = WarService.decide(w.matches); w.result = { a: r.a, b: r.b, winner: r.winner, tablePointsA: r.tablePointsA, tablePointsB: r.tablePointsB, goalsA: r.goalsA, goalsB: r.goalsB }; w.doneAt = at + 3_600_000; w.paid = { a: { p: r.tablePointsA, g: 0 }, b: { p: r.tablePointsB, g: 0 } }; // altın yok: başlangıç kayıtları ödül üretmez
    await this.log.put(w); await this.settle(w); w.settled = true; await this.log.put(w);
  }
  /** Kayıtlardan yeniden hesap: özetler (warsum) esastır; yapay zekâ klanlarının toplam ve haftalık puan belgeleri bunlardan ve savaş kayıtlarından baştan kurulur. */
  async seedRecalc(): Promise<{ clans: number; wars: number }> {
    return this.run(async () => {
      let nc = 0, nw = 0;
      for (const n of (await this.simList(true)).map((x) => simNo(x.sid))) {
        const sums = await this.log.sums(-n); if (!sums.length) continue; nc++; const st = { w: 0, d: 0, l: 0, pts: 0, gf: 0, ga: 0, played: 0, wars: [] as string[] }; const wk = new Map<number, { pts: number; played: number; mw: number; mt: number; ids: string[] }>();
        for (const x of sums) {
          st[x.r === 'W' ? 'w' : x.r === 'D' ? 'd' : 'l']++; st.played++; st.pts += x.p; st.gf += x.gf; st.ga += x.ga; st.wars.push(x.i); nw++; const w = await this.log.get(x.i); const side: 'a' | 'b' = w && w.b === -n && w.a !== -n ? 'b' : 'a'; const ai = (w?.matches || []).filter((m) => (side === 'a' ? m.a : m.b) < 0);
          const d = wk.get(x.wk) || { pts: 0, played: 0, mw: 0, mt: 0, ids: [] }; d.pts += x.p; d.played++; d.mt += ai.length; d.mw += ai.filter((m) => (side === 'a' ? m.ga > m.gb : m.gb > m.ga)).length; d.ids.push(x.i); wk.set(x.wk, d);
        }
        st.wars = st.wars.slice(-100); await this.store.kvPut(`simwar:${n}`, st); for (const [k, d] of wk) await this.store.kvPut(`simwarw:${n}:${k}`, { ...d, ids: d.ids.slice(-300) });
      }
      return { clans: nc, wars: nw };
    });
  }
  /** Yönetim: bir yapay zekâ klanının tüm savaş kayıtları (kaynak etiketiyle). */
  async seedHistory(n: number, max = 60) { const sums = (await this.log.sums(-n)).slice(-max).reverse(); const out: any[] = []; const cache: ClanCache = new Map(); for (const x of sums) { const w = await this.log.get(x.i); if (!w) continue; const e = await this.enrich(w, -n, cache, false); out.push({ id: w.id, src: w.src || (w.auto ? 'auto' : 'war'), size: w.size, at: x.e, A: e.A, B: e.B, result: w.result, goals: { f: x.gf, a: x.ga } }); } return out; }
  // ---- kullanıcı tercihi: otomatik ekiplere seçilme
  async autoPick(uid: number): Promise<boolean> { return !((await this.store.kvGet(`waropt:${uid}`)) as { off?: boolean } | undefined)?.off; }
  async setAutoPick(uid: number, on: boolean): Promise<{ ok: true; autoPick: boolean }> {
    return this.run(async () => {
      await this.store.kvPut(`waropt:${uid}`, { off: !on, at: this.now() }); const id = await this.clans.clanIdOf(uid);
      if (!on && id) { const v = await this.wc(id); const l = this.qs(v); const keep = l.filter((q) => !(q.auto && q.roster.includes(uid))); if (keep.length !== l.length) { v.queues = keep; delete v.queue; await this.putWc(id, v); } } // eşleşmemiş otomatik ekipten de çıkar; başlamış savaş etkilenmez
      return { ok: true as const, autoPick: on };
    }).then((r) => { if (on) void this.paidKick(); return r; });
  }
  /** Hazır ekip / boşalan üye olayında ücretli aramayı hemen yeniden dener (zamanlayıcı yalnız yedek). */
  paidKick(): void { if (this.paidHook) void this.paidTick().catch(() => undefined); }
  /** V4.3.224: rakip arayan ücretli ekip sayısı = rezerve savaş hakkı. */
  async paidReserved(clanId: number): Promise<number> { return this.qs(await this.wc(clanId)).filter((x) => x.paid).length; }
  /** Süren ücretli savaşlar ve hak sahibi klanlar. */
  async paidLive(): Promise<{ id: string; clans: number[] }[]> { return (await this.log.active()).filter((w) => w.aw && (w.aw.a || w.aw.b)).map((w) => ({ id: w.id, clans: [...(w.aw!.a ? [w.a] : []), ...(w.aw!.b ? [w.b] : [])] })); }
  /** Yönetim/kullanıcı durumu için: klan üyelerinin uygunluk dökümü (meşgul, seçilebilir değil, yasaklı, doğrulanmamış, yapay zekâ). */
  async eligibleReport(c: Clan): Promise<Record<string, number>> {
    const st = [...(await this.memberStates(c)).values()]; const n = (x: MemberState) => st.filter((y) => y === x).length;
    return { members: st.length, busy: n('war') + n('queue') + n('leaving'), inWar: n('war'), searching: n('queue'), leaving: n('leaving'), optout: n('optout'), unverified: n('inactive'), aiOff: n('aiOff'), ai: Object.keys(c.members).filter((u) => Number(u) < 0).length, eligible: n('eligible') };
  }
  /** Yapay zekâ yönetimindeki klanlar için otomatik ekip: sunucuda çalışır, kimsenin çevrimiçi olması gerekmez. Her klan kendi değişken bekleme süresiyle ilerler; bir turda en çok iki klan ekip kurar. */
  async autoTick(o: AutoCfg): Promise<string[]> {
    this.autoCfg = o;
    return this.run(async () => {
      const now = this.now(); const cf = (await this.clans.cfg()).war; const out: string[] = [];
      const hour = Math.floor((((now + S.TZ_OFFSET_MS) % 86_400_000) / 3_600_000)); const frac = ((now + S.TZ_OFFSET_MS) % 86_400_000) / 86_400_000;
      type Item = { c: Clan; ac: ClanAuto; ai: boolean }; const list: Item[] = [];
      for (const c of await this.warClans()) {
        const ac = await this.autoOf(c); if (!ac.on || ac.adminOff) continue; const ai = c.id < 0 || !!(await this.managed(c.id));
        if (ai && !o.enabled) continue; // yapay zekâ savaşları genel anahtarla kapatılabilir; gerçek klanların kendi ayarı bundan bağımsızdır
        if (!ai || ac.from !== ac.to) { if (ac.from !== ac.to && !(ac.from < ac.to ? hour >= ac.from && hour < ac.to : hour >= ac.from || hour < ac.to)) continue; } // çalışma saatleri (İstanbul)
        list.push({ c, ac, ai });
      }
      list.sort((a, b) => h32(`o:${a.c.id}:${now}`) - h32(`o:${b.c.id}:${now}`));
      for (const { c, ac, ai } of list) {
        if (out.length >= 2) break; const limit = Math.min(S.warDayCap(cf.perDay), ai ? o.perDay : S.warDayCap(ac.perDay)); const waitMs = ai ? (o.minMin + ((h32(`aw:${c.id}:${now}`) % 1000) / 999) * (o.maxMin - o.minMin)) * 60_000 : ac.waitMin * 60_000;
        const v = this.rollWc(await this.wc(c.id)); if (v.autoNext === undefined) { v.autoNext = now + (ai ? waitMs * ((h32(`f:${c.id}`) % 100) / 100) : 0); await this.putWc(c.id, v); if (ai) continue; } if (v.autoNext > now) continue;
        const q = this.qs(v); const act = (await this.log.active(c.id)).filter((w) => w.status !== 'done').length; const all = Object.keys(c.members).map(Number); const cap = ai ? Math.max(1, Math.floor(all.length / 5)) : Math.max(1, Math.floor(all.length / 5));
        if (q.some((x) => x.auto) || act + q.length >= cap) continue;
        const used = v.dayCount + q.length; if (used >= limit || (ai && used >= 1 + Math.floor(limit * frac))) continue; // yapay zekâ için günlük sınır güne yayılır
        const busy = await this.busyOf(c.id); const free = all.filter((u) => !busy.includes(u)); const wk = S.weekKey(now); const real: number[] = []; const part = new Map<number, number>();
        if (!ai || o.selectReal) for (const u of free.filter((x) => x > 0)) if ((await this.autoPick(u)) && (!this.realOk || (await this.realOk(u)))) { real.push(u); part.set(u, ((await this.store.kvGet(`warpart:${u}:${wk}`)) as { ids?: string[] } | undefined)?.ids?.length || 0); }
        // dengeli rotasyon: bu hafta en az savaşa girenler önce; eşitlikte güçlü oyuncu, sonra sabit olmayan karışık sıra
        const rt = new Map<number, number>(); for (const u of real) rt.set(u, await this.rating(u));
        real.sort((x, y) => (part.get(x)! - part.get(y)!) || (rt.get(y)! - rt.get(x)!) || h32(`p:${x}:${now}`) - h32(`p:${y}:${now}`));
        const aiP = ai ? free.filter((u) => u < 0).sort((x, y) => h32(`p:${x}:${now}`) - h32(`p:${y}:${now}`)) : []; const prio = await this.prioritySet(c); const aiPrio = ai ? [] : free.filter((u) => u < 0 && prio.has(u)); const pool = this.prioritize([...real, ...aiP, ...aiPrio], prio); const want = ai ? o.size : ac.size;
        const big = pool.length >= 10 && (want === 10 || (want === 0 && (ai ? h32(`z:${c.id}:${now}`) % 3 === 0 : true))); const size: S.WarSize = want === 10 ? 10 : want === 5 ? 5 : big ? 10 : 5; if (pool.length < size) continue; // eksik oyunculu savaş başlatılmaz
        const roster = (await this.planTeams(c.id, pool, size, 1)).teams[0]; if (!roster) continue; const id = await this.teamId(); v.queues = [...q.filter((x) => x.id !== 'Q0'), { id, size, roster, at: now, auto: true }]; delete v.queue; v.autoNext = now + waitMs; await this.putWc(c.id, v); out.push(id);
        const picked = roster.filter((u) => u > 0); if (picked.length) try { void Promise.resolve(this.onTeam?.({ id, clan: lite(c)!, size }, picked)).catch(() => undefined); } catch { /* bildirim hatası ekibi bozmaz */ }
      }
      return out;
    });
  }
  /** V4.3.193: ücretli otomatik savaş — savaş hakkı yalnız savaş başarıyla kurulduğunda düşer (idempotent). */
  paidHook?: { active(): Promise<number[]>; consume(clanId: number, warId: string): Promise<void>; rights(clanId: number): Promise<number>; status?(clanId: number, code: string, extra?: Record<string, number>): Promise<void>; onTeam?: (clanId: number, id: string) => void };
  private async paidStarted(clanId: number, warId: string) { try { await this.paidHook?.consume(clanId, warId); } catch { /* hak düşümü hatası savaşı bozmaz; sonraki bakımda tekrar denenmez, kullanıcı lehine */ } }
  /** Ücretli otomatik savaş: hakkı olan klanlar için (oyunda olmasalar da) mevcut ekip kuralları ve limitlerle otomatik ekip kurar; sıradaki savaş ancak öncekisi bitince aranır. */
  /** V4.3.198: ücretli Otomatik Savaş = YALNIZ rakip arama otomasyonu. Manuel "Savaş Ara" ile AYNI uygun üye / ekip kurma / eşleştirme kuralları; her ekip bağımsız; hak arama sırasında rezerve (kuyruktaki `paid` ekip sayısı), savaş kurulunca bir kez düşer.
   *  Aynı üye iki kuyruğa/savaşa giremez (busyOf). Maç simülasyonu BAŞLATILMAZ; maçlar kullanıcı tarafından veya mevcut otomatik oynatma süresiyle oynanır. */
  async paidTick(): Promise<string[]> {
    const hook = this.paidHook; if (!hook) return [];
    const ids = await hook.active(); if (!ids.length) return [];
    return this.run(async () => {
      const cf = (await this.clans.cfg()).war; const out: string[] = [];
      for (const cid of ids) {
        try {
          const c = await this.clanOrSim(cid); if (!c || c.id <= 0) continue; const ac = await this.autoOf(c); if (ac.adminOff) { await hook.status?.(cid, 'admin_off'); continue; } await this.healQueues(c);
          const v = this.rollWc(await this.wc(c.id)); const q = this.qs(v); const reserved = q.filter((x) => x.paid).length; const freeRights = (await hook.rights(cid)) - reserved; const searching = reserved > 0 ? 'searching' : null;
          if (freeRights <= 0) { await hook.status?.(cid, searching || 'no_rights', { teams: reserved }); continue; }
          const room = Math.max(0, S.warDayCap(cf.perDay) - v.dayCount - q.length); if (room <= 0) { await hook.status?.(cid, 'daily_limit', { teams: reserved }); continue; }
          const ok = await this.eligibleSorted(c); const want = Math.min(Math.floor(ok.length / 5), room, freeRights);
          const { q: nq, teams, block } = await this.formTeams(c, v, want, ok, true);
          if (!teams.length) {
            const rep = await this.eligibleReport(c); const why = searching || (block === 'need_real' ? 'need_real' : ok.length < 5 && ok.length + rep.aiOff >= 5 ? 'ai_off' : ok.length + rep.busy >= 5 && rep.busy > 0 ? 'members_busy' : 'waiting_members');
            await hook.status?.(cid, why, { ...rep, eligible: ok.length, teams: reserved }); continue;
          }
          v.queues = nq; delete v.queue; await this.putWc(c.id, v); out.push(...teams);
          const picked = nq.filter((x) => teams.includes(x.id)).flatMap((x) => x.roster).filter((u) => u > 0); if (picked.length) try { void Promise.resolve(this.onTeam?.({ id: teams[0], clan: lite(c)!, size: 5 }, picked)).catch(() => undefined); } catch { /* bildirim hatası ekibi bozmaz */ }
          await hook.status?.(cid, 'searching', { teams: reserved + teams.length, eligible: ok.length - teams.length * 5 });
        } catch (e) { console.error('[autowar] paidTick', cid, e); try { await hook.status?.(cid, 'server_error'); } catch { /* diğer klanlar etkilenmez */ } }
      }
      return out;
    });
  }
  /** Yönetim: aktif ve tamamlanan savaşlar (yalnız okuma). */
  /** V4.3.262 canlı takip: şu an sunucuda oynanan klan maçlarındaki gerçek oyuncular, süren savaşlar ve rakip arayan klan sayısı. */
  async liveNow() { const l = (await this.log.active()).filter((w) => w.status !== 'done'); const pl = new Set<number>(); const cl = new Set<number>(); let n = 0; for (const w of l) for (const v of w.lives || []) { if (w.matches.some((m) => m.idx === v.idx)) continue; n++; if (w.a > 0) cl.add(w.a); if (w.b > 0) cl.add(w.b); for (const u of w.pairs?.[v.idx] || []) if (u > 0) pl.add(u); } let s = 0; for (const x of await this.store.kvList('warclan:')) if (Number(String(x.key).split(':')[1]) > 0 && this.qs(x.value as WarClan).length) s++; return { players: [...pl], matches: n, wars: l.length, clans: cl.size, searching: s }; }
  async adminList(status: 'active' | 'done', autoOnly: boolean, n = 60) {
    const l = (status === 'active' ? (await this.log.active()).filter((w) => w.status !== 'done') : await this.log.recent(RECENT_ADMIN)).filter((w) => !autoOnly || w.auto || w.a < 0 || w.b < 0).reverse().slice(0, n); const cache: ClanCache = new Map(); const out: any[] = [];
    for (const w of l) { const e = await this.enrich(w, undefined, cache, false); out.push({ id: w.id, size: w.size, status: w.status, auto: !!w.auto, A: e.A, B: e.B, strengthA: w.strengthA, strengthB: w.strengthB, startAt: w.startAt, endAt: w.doneAt ?? w.endAt, played: w.matches.length, total: w.pairs?.length ?? w.size, real: [...w.rosterA, ...w.rosterB].filter((u) => u > 0).length, result: w.result || null, paid: w.paid || null, names: e.names, matches: e.matches }); } return out;
  }
  onRemind?: (w: War, uids: number[]) => void | Promise<void>;
  /** V4.3.45: son 15 dk (otomatik başlatma), maç tamamlandı, savaş tamamlandı bildirimleri. */
  onAuto?: (w: War, uids: number[]) => void | Promise<void>; onMatchDone?: (w: War, m: WarMatch) => void | Promise<void>; onWarDone?: (w: War) => void | Promise<void>;
  private async notifyAuto(w: War) { const done = new Set((w.matches || []).flatMap((m) => [m.a, m.b])); const todo = (w.pairs || []).flat().filter((u) => u > 0 && !done.has(u)); try { await this.onAuto?.(w, todo); } catch { /* bildirim hatası savaşı bozmaz */ } }
  private async remind(w: War) {
    const done = new Set((w.matches || []).flatMap((m) => [m.a, m.b])); const todo = (w.pairs || []).flat().filter((u) => !done.has(u) && !(w.ready || []).includes(u));
    try { await this.onRemind?.(w, todo); } catch { /* bildirim hatası savaşı bozmaz */ }
  }
  /** Beklemede kalan eşleşmeleri oynanmamışsa otomatik başlatır (son geçerli kadro/taktik; oynamayan mağlup sayılmaz). */
  private async autoPlay(w: War) {
    for (const [i, pr] of (w.pairs || []).entries()) if (!w.matches.some((m) => m.idx === i) && !w.lives?.some((l) => l.idx === i)) { if (this.liveOn) await this.beginLive(w, i, true); else await this.playPair(w, i, true); }
  }
  private async playPair(w: War, i: number, auto: boolean) {
    const ca = await this.warSide(w, 'a'), cb = await this.warSide(w, 'b'); const [ua, ub] = w.pairs![i]; const m = await this.playOne(ca, cb, ua, ub, `${w.id}:${i}`); m.idx = i; m.at = this.now(); if (auto) m.auto = true;
    return this.record(w, m, this.lastRes && this.lastRes.seed === m.seed ? this.lastRes.res : null, ca.members[ua]?.name || '', cb.members[ub]?.name || '');
  }
  /** Biten maçı kaydeder ve etkilerini BİR KEZ uygular (aynı sıra numarası ikinci kez yazılamaz). Canlı izleme verisi (kadro + komutlar) elle ve otomatik maçlarda sıkıştırılmış saklanır. */
  private async record(w: War, m: WarMatch, res: any, home: string, away: string): Promise<WarMatch> {
    const i = m.idx!; const ex = w.matches.find((x) => x.idx === i); if (ex) return ex;
    if (res) { const { cfg: cfg0, ...rest } = res; await this.store.kvPut(`warrep:${w.id}:${i}`, { ...rest, cfgz: deflateRawSync(Buffer.from(JSON.stringify(cfg0))).toString('base64'), home, away }); }
    if (w.lives) w.lives = w.lives.filter((l) => l.idx !== i); w.matches.push(m); w.matches.sort((x, y) => (x.idx ?? 0) - (y.idx ?? 0));
    await this.log.put(w); await this.settleMatch(w, m); try { void Promise.resolve(this.onMatchDone?.(w, m)).catch(() => undefined); } catch { /* bildirim hatası maçı bozmaz */ } return m;
  }
  /** V4.3.206: maçı CANLI başlatır; sonuç bu anda bilinmez, maç bitince oluşur. `auto`: sistem başlattı. */
  private async beginLive(w: War, i: number, auto: boolean, by?: number, mark = true) {
    const ca = await this.warSide(w, 'a'), cb = await this.warSide(w, 'b'); const [ua, ub] = w.pairs![i]; const na = ca.members[ua]?.name || `U${ua}`, nb = cb.members[ub]?.name || `U${ub}`;
    const home = await this.squadFor(ua, na, w.id), away = await this.squadFor(ub, nb, w.id); home.short = ca.tag || home.short; away.short = cb.tag || away.short; const id = `${w.id}:${i}`;
    const d = await this.lives.start({ war: w.id, idx: i, ua, ub, na: await this.clubName(ua, na), nb: await this.clubName(ub, nb), auto }, { id, seed: `${id}:${this.salt()}` /* tahmin edilemez */, home, away });
    w.lives = [...(w.lives || []).filter((l) => l.idx !== i), { idx: i, at: d.at, auto: auto && mark, ...(by ? { by } : {}) }]; await this.log.put(w);
  }
  /** Canlı maç bittiyse sonucu kesinleştirir. Canlı kayıt kaybolmuş/bozulmuşsa maç aynı kadrolarla sonuçlandırılır (savaş asılı kalmaz). */
  private async closeLive(w: War, i: number): Promise<boolean> {
    const l = w.lives?.find((x) => x.idx === i); if (!l) return false; let r: Awaited<ReturnType<WarLives['result']>> = null; let broken = false;
    try { r = await this.lives.result(w.id, i); if (!r && !(await this.lives.get(w.id, i))) broken = true; } catch (e) { console.error('war-live', w.id, i, e); broken = true; }
    if (broken) { w.lives = w.lives!.filter((x) => x.idx !== i); await this.playPair(w, i, l.auto); return true; } if (!r) return false;
    const m = await this.buildMatch(r.doc.ua, r.doc.ub, `${w.id}:${i}`, r.res, r.cfg.home, r.cfg.away, 'war'); m.idx = i; m.at = r.doc.at; m.lv = true; if (l.auto) m.auto = true; const { events, stats, players, score, penalties, extraTime, ticks } = r.res;
    await this.record(w, m, { events, stats, players, score, penalties, extraTime, ticks, cmds: r.doc.cmds, cfg: r.cfg }, r.doc.na, r.doc.nb); await this.lives.close(w.id, i); return true;
  }
  private actAt = new Map<number, number>();
  private async inWarClan(uid: number, w: War) { const id = await this.clans.clanIdOf(uid); if (!id) return false; const man = await this.managed(id); return w.a === id || w.b === id || (!!man && (w.a === -man.n || w.b === -man.n)); }
  /** Canlı maç görünümü (iki klanın üyeleri izleyebilir). Maç bittiyse sonucu beklemeden kesinleştirir. */
  async liveView(uid: number, warId: string, idx: number, since: number): Promise<any | Err> {
    const w = await this.getWar(warId); if (!w || !(await this.inWarClan(uid, w))) return { error: 'not_found' }; const on = !!w.lives?.some((l) => l.idx === idx); if (!on && !this.lives.peek(warId, idx)) { const m = w.matches.find((x) => x.idx === idx); return m ? { ok: true, live: false, score: [m.ga, m.gb] } : { error: 'not_found' }; }
    const v = await this.lives.view(warId, idx, uid, since); if (!v) return { error: 'not_found' };
    if (v.done && on) await this.run(async () => { const x = await this.getWar(warId); if (x && x.status === 'locked' && (await this.closeLive(x, idx))) await this.maybeFinish(x, this.now() >= (x.endAt ?? 0)); }); return v;
  }
  /** Canlı müdahale: taktik, oyuncu değişikliği, hız vb. Yalnız o maçın oyuncusu; motor kuralları sunucuda uygulanır. */
  async liveAct(uid: number, warId: string, idx: number, a: LiveAct): Promise<any | Err> {
    const w = await this.getWar(warId); if (!w || w.status !== 'locked' || !w.lives?.some((l) => l.idx === idx)) return { error: 'not_found' }; { const t = Date.now(); if (t - (this.actAt.get(uid) || 0) < 250) return { error: 'rate_limited' }; if (this.actAt.size > 5000) this.actAt.clear(); this.actAt.set(uid, t); }
    return this.lives.act(warId, idx, uid, a, w.endAt ?? 0);
  }
  /** Oyuncu kendi maçını manuel başlatır; rakip gerçek ise iki taraf hazır olduğunda maç başlar. */
  async startMatch(uid: number, warId: string): Promise<{ ok: true; waiting?: boolean; match?: WarMatch; replay?: any; live?: { warId: string; idx: number; mine: 'home' | 'away' } } | Err> {
    return this.run(async () => {
      const w = await this.getWar(warId); if (!w || w.status !== 'locked' || !w.pairs) return { error: 'not_found' }; const i = w.pairs.findIndex((p) => p.includes(uid)); if (i < 0) return { error: 'not_in_roster' };
      if (this.now() >= (w.endAt ?? 0)) return { error: 'locked' }; if (w.matches.some((m) => m.idx === i)) return { error: 'already_played' };
      if (this.liveOn) { if (!w.lives?.some((l) => l.idx === i)) { w.ready = [...new Set([...(w.ready || []), uid])]; await this.beginLive(w, i, false, uid); } /* rakip başlattıysa aynı canlı maça katılır */ return { ok: true as const, live: { warId: w.id, idx: i, mine: (uid === w.pairs[i][0] ? 'home' : 'away') as 'home' | 'away' } }; }
      { const lv = ((await this.store.kvGet(`warlive:${uid}`)) as { until: number; war: string } | undefined); if (lv && lv.until > this.now() && lv.war !== w.id) return { error: 'in_match' }; /* aynı oyuncu eşzamanlı iki maçta oynatılamaz */ await this.store.kvPut(`warlive:${uid}`, { until: this.now() + 125_000, war: w.id }); }
      w.ready = w.ready || []; const [ua, ub] = w.pairs[i]; const other = uid === ua ? ub : ua; if (!w.ready.includes(uid)) w.ready.push(uid);
      void other; /* V4.3.45: rakip üyeyi beklemeden oynanır (her iki taraf resmi kadrosuyla) */ this.lastRes = null; const m = await this.playPair(w, i, false); const lr = this.lastRes as { seed: string; res: any } | null; await this.maybeFinish(w, false); const ca = await this.warSide(w, 'a'), cb = await this.warSide(w, 'b'); const replay = lr && lr.seed === `${w.id}:${i}` ? { warId: w.id, idx: i, mine: uid === ua ? 'home' : 'away', home: ca.members[ua]?.name || `U${ua}`, away: cb.members[ub]?.name || `U${ub}`, res: lr.res } : undefined; return { ok: true as const, match: m, replay };
    });
  }
  /** Tüm maçlar bitince (veya süre dolunca) savaş sonucu kesinleşir: toplam puan, eşitlikte gol averajı, o da eşitse beraberlik. */
  private async maybeFinish(w: War, timeUp: boolean): Promise<boolean> {
    const total = w.pairs?.length ?? w.size; if (w.status === 'done') return false;
    if (w.matches.length < total) { if (!timeUp) return false; await this.autoPlay(w); }
    if (w.lives?.length || w.matches.length < total) return false; /* son canlı maç bitmeden savaş tamamlanmış sayılmaz */
    await this.finishWar(w); return true;
  }
  /** Kilit anında ayrılmış temsilciler en iyi yedekle değiştirilir; kadro sabitlenir. */
  private async lockWar(w: War) {
    for (const side of ['a', 'b'] as const) {
      const c = await this.warSide(w, side); const key = side === 'a' ? 'rosterA' : 'rosterB'; const keep = w[key].filter((u) => c.members[u]);
      if (keep.length < w.size) keep.push(...(await this.bestMembers(c, w.size - keep.length, [...keep, ...(await this.busyOf(c.id, w.id))]))); w[key] = keep.slice(0, w.size);
    }
    for (const u of [...w.rosterA, ...w.rosterB]) if (u > 0) await this.snaps.freeze(w.id, u); /* V4.3.181: kilitten sonraki kadro değişiklikleri bu savaşı etkilemez */
    w.strengthA = await this.rosterStrength(w.rosterA); w.strengthB = await this.rosterStrength(w.rosterB);
    const ra = await this.orderRoster(w.rosterA), rb = await this.orderRoster(w.rosterB); w.pairs = ra.map((u, i) => [u, rb[i]] as [number, number]).filter((x) => x[1] !== undefined); w.ready = [];
    w.status = 'locked'; w.locked = true; await this.log.put(w);
  }
  /** İki klanın temsilci maçları: kadrolar rating sırasıyla eşleşir, gerçek maç motoru; durum yazmaz (savaş ve turnuva ortak kullanır). */
  /** Tek bir bireysel maç: gerçek maç motoru, oyuncuların son geçerli kadro ve taktikleri (çevrimdışı olanlar dahil). */
  private lastRes: { seed: string; res: any } | null = null;
  async playOne(ca: Clan, cb: Clan, ua: number, ub: number, seed: string, comp: 'war' | 'tourney' = 'war'): Promise<WarMatch> {
    const warId = comp === 'war' ? seed.split(':')[0] : undefined; const homeSetup = await this.squadFor(ua, ca.members[ua]?.name || `U${ua}`, warId), awaySetup = await this.squadFor(ub, cb.members[ub]?.name || `U${ub}`, warId); const res = simulateMatch({ id: seed, seed, home: homeSetup, away: awaySetup }); this.lastRes = { seed, res: { events: res.events, stats: res.stats, players: res.players, score: res.score, penalties: res.penalties, extraTime: res.extraTime, ticks: res.ticks, cfg: { id: seed, seed, home: homeSetup, away: awaySetup } /* V4.3.105: istemci aynı motorla canlı ekranda oynatır; sonuç yine sunucununkidir */ } };
    return this.buildMatch(ua, ub, seed, res, homeSetup, awaySetup, comp);
  }
  /** Motor sonucundan maç kaydı + oyuncu etkileri (anında ve canlı maçlar ortak kullanır). */
  private async buildMatch(ua: number, ub: number, seed: string, res: ReturnType<typeof simulateMatch>, homeSetup: any, awaySetup: any, comp: 'war' | 'tourney'): Promise<WarMatch> {
    for (const side of ['home', 'away'] as const) { const u = side === 'home' ? ua : ub; if (u <= 0) continue; for (const x of res.suspensions) if (x.side === side && x.matches > 0) await this.recordCard(u, comp, seed, { playerId: x.playerId, name: res.players.find((q) => q.id === x.playerId)?.name || '' }, res.events.some((e) => e.type === 'secondYellow' && e.side === side && e.playerId === x.playerId) ? 'secondYellow' : 'red', x.matches); }
    const [ga, gb] = res.score; const lineup = (s: any) => ((s.lineup || s.starters || []) as any[]).map((x) => String(x.player?.id ?? x.playerId ?? x.id ?? x)).slice(0, 11);
    const st = (k: 'home' | 'away') => ({ sh: res.stats[k].shots, pos: Math.round((res.stats[k].possessionTicks / Math.max(1, res.stats.home.possessionTicks + res.stats.away.possessionTicks)) * 100) });
    const fa = await this.matchFx(ua, 'home', res, seed, homeSetup, ga, gb), fb = await this.matchFx(ub, 'away', res, seed, awaySetup, gb, ga);
    return { ...(fa ? { fa } : {}), ...(fb ? { fb } : {}), a: ua, b: ub, ga, gb, sa: st('home'), sb: st('away'), pa: S.matchPoints(ga, gb), pb: S.matchPoints(gb, ga), seed, la: lineup(homeSetup), lb: lineup(awaySetup) };
  }
  /** V4.3.181: klan maçı etkileri. Kartlar/sarı birikimi KLANA ÖZEL oyuncu kaydında tutulur (lig/kupa cezasıyla karışmaz); her maç için yalnız bir kez işlenir. */
  private async matchFx(uid: number, side: 'home' | 'away', res: any, seed: string, setup: any, gf: number, ga: number): Promise<WarFx | undefined> {
    if (uid <= 0) return undefined; const ps = (res.players as any[]).filter((x) => x.side === side && x.minutes > 0);
    const inj = (res.injuries as any[]).filter((x) => x.side === side).map((x) => ({ playerId: x.playerId, type: String(x.type), matches: x.matches, minutes: x.minutes, kind: x.kind })); const sus = (res.suspensions as any[]).filter((x) => x.side === side && x.matches > 0);
    const bans = await this.pbanOf(uid); const yacc = ((await this.store.kvGet(`pyacc:${uid}`)) as Record<string, number> | undefined) ?? {}; const newBans: { playerId: string; matches: number }[] = [];
    const first = await this.store.kvPutIfAbsent(`fxdone:${seed}:${uid}`, this.now());
    if (first) {
      for (const id of Object.keys(bans)) { bans[id] -= 1; if (bans[id] <= 0) delete bans[id]; } /* her tamamlanan klan maçı, önceden cezalı futbolcunun cezasını 1 azaltır; bu maçta doğan yeni ceza aşağıda eklenir */
      for (const x of sus) { bans[x.playerId] = Math.max(bans[x.playerId] || 0, x.matches); newBans.push({ playerId: x.playerId, matches: x.matches }); }
      for (const x of ps) if (x.yellow > 0 && !sus.some((q) => q.playerId === x.id)) { yacc[x.id] = (yacc[x.id] || 0) + x.yellow; if (yacc[x.id] >= 3) { yacc[x.id] -= 3; bans[x.id] = Math.max(bans[x.id] || 0, 1); newBans.push({ playerId: x.id, matches: 1 }); } }
      await this.store.kvPut(`pban:${uid}`, bans); await this.store.kvPut(`pyacc:${uid}`, yacc);
    }
    const KEEP = new Set(['goal', 'penaltyScored', 'penaltyMissed', 'penaltySaved', 'penaltyAwarded', 'yellow', 'secondYellow', 'red', 'injury', 'sub', 'offside', 'varReview', 'varDecision', 'goalDisallowed', 'halftime', 'fulltime']);
    const ev = (res.events as any[]).filter((e) => KEEP.has(e.type)).slice(0, 90).map((e) => { const d: Record<string, string | number | boolean> = {}; for (const [k, v] of Object.entries(e.data || {})) if (['string', 'number', 'boolean'].includes(typeof v) && Object.keys(d).length < 6) d[k] = v as any; return { m: e.minute, t: e.type, s: e.side, n: e.playerName, a: e.assistName || e.otherName, d }; });
    const mo = (res.players as any[]).find((x) => x.id === res.motm); const out = (setup.lineup as any[]).length ? [] : [];
    return { power: Math.round((setup.lineup.reduce((a: number, l: any) => a + l.player.ovr, 0) / Math.max(1, setup.lineup.length)) * 10) / 10, out, side, players: ps.map((x) => ({ id: x.id, name: x.name, pos: x.pos, minutes: x.minutes, goals: x.goals, assists: x.assists, yellow: x.yellow, red: x.red, rating: x.rating, fitnessEnd: x.fitnessEnd, started: !!x.started })), injuries: inj, bans: newBans, yAcc: yacc, motm: mo ? { id: mo.id, name: mo.name } : null, ev, moraleDelta: gf > ga ? 4 : gf === ga ? 0 : -4 };
  }
  async orderRoster(r: number[]) { return (await Promise.all(r.map(async (u) => ({ u, r: await this.rating(u) })))).sort((x, y) => y.r - x.r || x.u - y.u).map((x) => x.u); }
  async playFixture(ca: Clan, cb: Clan, rosterA: number[], rosterB: number[], seedPrefix: string, comp: 'war' | 'tourney' = 'war') {
    const ra = await this.orderRoster(rosterA), rb = await this.orderRoster(rosterB); const n = Math.min(ra.length, rb.length); const matches: WarMatch[] = [];
    for (let i = 0; i < n; i++) matches.push(await this.playOne(ca, cb, ra[i], rb[i], `${seedPrefix}:${i}`, comp));
    const result = S.clanMatchResult(matches.map((m) => m.pa), matches.map((m) => m.pb)); return { matches, result };
  }
  // ---- resmi klan disiplini: yalnız maç sonucundan doğar; reklam/ürünle azaltılamaz; itiraz ücretsiz, herkese eşit ve sunucuda değerlendirilir.
  // V4.3.207: ceza YALNIZ kartı gören futbolcuya verilir (`pban:{uid}`: futbolcu → kalan klan maçı). Kullanıcının takımı kart yüzünden savaştan/turnuvadan men edilmez.
  /** Kart geçmişi: futbolcu başına tek kayıt (aynı maç yeniden işlense de çoğalmaz). Ceza sayacı matchFx içinde tutulur. */
  private async recordCard(uid: number, comp: 'war' | 'tourney', seed: string, p: { playerId: string; name: string }, kind: 'red' | 'secondYellow', matches: number) {
    const id = `${seed}:${uid}:${p.playerId}`; await this.store.kvUpdate<ClanCard[]>(`clancard:${uid}`, (h) => (h?.some((x) => x.id === id) ? undefined : [{ id, comp, kind, matches, at: this.now(), playerId: p.playerId, name: p.name }, ...(h || [])].slice(0, 30)));
  }
  /** Eski sürümün futbolcu kartından ürettiği hatalı TAKIM cezalarını siler. Futbolcu cezaları (`pban`), sarı birikimi ve kart geçmişi korunur. */
  async clearTeamBans(): Promise<number> { const l = await this.store.kvList('clanban:'); for (const x of l) await this.store.kvDel(x.key); return l.length; }
  async discipline(uid: number) {
    const h = ((await this.store.kvGet(`clancard:${uid}`)) as ClanCard[] | undefined) ?? []; const left = await this.pbanOf(uid); const names = new Map<string, string>(); for (const x of h) if (x.playerId && !names.has(x.playerId)) names.set(x.playerId, x.name || '');
    const sn = await this.snaps.get(uid); for (const p of sn?.players ?? (await this.official.get(uid)).players) if (!names.get(p.id)) names.set(p.id, p.name); const active = new Set<string>();
    /* `ban`: V4.3.206 ve öncesi istemciler bu alanı okur (yoksa Disiplin Merkezi açılmıyordu). Takım cezası kalktığı için her zaman 0'dır; KALDIRMA. */
    return { ban: { war: 0, tourney: 0 }, bans: Object.entries(left).filter(([, n]) => n > 0).map(([playerId, n]) => ({ playerId, name: names.get(playerId) || '', left: n })), history: h.map((x) => { const can = !!x.playerId && !x.appeal && (left[x.playerId] || 0) > 0 && !active.has(x.playerId); if (x.playerId) active.add(x.playerId); return { ...x, canAppeal: can }; }) };
  }
  async disciplineAppeal(uid: number, id: string): Promise<{ result: S.AppealResult; before: number; after: number } | Err> {
    return this.run(async () => {
      const h = ((await this.store.kvGet(`clancard:${uid}`)) as ClanCard[] | undefined) ?? []; const rec = h.find((x) => x.id === id); if (!rec) return { error: 'not_found' }; if (rec.appeal) return { error: 'appeal_used' };
      const bans = await this.pbanOf(uid); const pid = rec.playerId; const before = pid ? bans[pid] || 0 : 0; if (!pid || h.find((x) => x.playerId === pid)?.id !== rec.id || before <= 0) return { error: 'not_active' };
      const reds = h.filter((x) => x.id !== rec.id && x.playerId === pid).length; const result = S.evaluateAppeal({ id: rec.id, kind: rec.kind === 'secondYellow' ? 'secondYellow' : rec.matches >= 3 ? 'redSevere' : 'redNormal', severity: rec.matches >= 3 ? 3 : 2, minute: 45, total: rec.matches, matchId: rec.id.split(':')[0] }, { yellow: 0, red: reds }); const after = S.appealLeft(result, before);
      rec.appeal = result; await this.store.kvPut(`clancard:${uid}`, h); if (after > 0) bans[pid] = after; else delete bans[pid]; await this.store.kvPut(`pban:${uid}`, bans); return { result, before, after };
    });
  }
  /** Klandan ayrılan temsilcinin yerine en iyi yedek üye; sayı korunur. */
  async effectiveRoster(c: Clan, roster: number[]): Promise<number[]> { const keep = roster.filter((u) => c.members[u]); if (keep.length < roster.length) keep.push(...(await this.bestMembers(c, roster.length - keep.length, keep))); return keep; }
  /** Her bireysel maçın etkileri (XP, resmi kadro RP, görev sayaçları) maç oynandığı anda ve yalnız bir kez uygulanır. */
  private async settleMatch(w: War, m: WarMatch) {
    const i = m.idx ?? 0;
    for (const [uid, won, drew] of [[m.a, m.ga > m.gb, m.ga === m.gb], [m.b, m.gb > m.ga, m.ga === m.gb]] as [number, boolean, boolean][]) {
      if (uid < 0) { if (this.hire && isHireUid(uid)) await this.hire.record(uid, won ? 'w' : drew ? 'd' : 'l', `${w.id}:${i}`, { war: w.id, opp: '' }); continue; }
      await this.store.kvPut(`warxp:${uid}`, (await this.xp(uid)) + (won ? 10 : drew ? 4 : 2)); await this.official.credit(uid, won ? 30 : drew ? 12 : 6, `${w.id}:${i}`); await this.clans.hooks.tour?.(uid, `${w.id}:${i}`); if (won) await this.clans.recordWinU(uid, `${w.id}:${i}:${uid}`, false);
      { const wk = S.weekKey(this.now()); await this.store.kvUpdate<{ ids: string[] }>(`warpart:${uid}:${wk}`, (c) => (c?.ids?.includes(w.id) ? undefined : { ids: [...(c?.ids || []), w.id] })); } // haftalık ödül şartı: katılınan savaş sayısı
    }
  }
  static decide(matches: WarMatch[]) {
    const pa = matches.reduce((x, m) => x + m.pa, 0), pb = matches.reduce((x, m) => x + m.pb, 0); const ga = matches.reduce((x, m) => x + m.ga, 0), gb = matches.reduce((x, m) => x + m.gb, 0);
    const winner: 'a' | 'b' | 'draw' = pa !== pb ? (pa > pb ? 'a' : 'b') : ga - gb !== 0 ? (ga > gb ? 'a' : 'b') : 'draw';
    return { a: pa, b: pb, winner, tablePointsA: winner === 'a' ? 3 : winner === 'draw' ? 1 : 0, tablePointsB: winner === 'b' ? 3 : winner === 'draw' ? 1 : 0, goalsA: ga, goalsB: gb };
  }
  /** Kadroda gerçek üyeler en az yarıysa "gerçek üye ağırlıklı" (galibiyet altını kuralıyla aynı: aiHire.payRule). Kaynak: savaşın sunucudaki kadro kaydı; yapay zekâ kimlikleri negatiftir. */
  static realMajority(roster: number[]): boolean { return roster.filter((u) => u > 0).length * 2 >= roster.length; }
  private async finishWar(w: War) {
    const r = WarService.decide(w.matches); w.result = { a: r.a, b: r.b, winner: r.winner, tablePointsA: r.tablePointsA, tablePointsB: r.tablePointsB, goalsA: r.goalsA, goalsB: r.goalsB }; w.status = 'done'; w.doneAt = this.now(); const cfg = (await this.clans.cfg()).war;
    const wkNow = S.weekKey(this.now());
    const pay = async (side: 'a' | 'b') => { const id = w[side], opp = side === 'a' ? w.b : w.a; const on = id < 0 || opp >= 0 || cfg.simRewards; const base = { p: on ? (side === 'a' ? r.tablePointsA : r.tablePointsB) : 0, g: on && id > 0 && r.winner === side ? cfg.winReward : 0 };
      if (this.hire && id > 0) { const rr = await this.hire.payRule(id, side === 'a' ? w.rosterA : w.rosterB, base.p, wkNow); return { p: rr.pts, g: rr.gold ? base.g : 0 }; } /* yapay zekâ destekli savaş: puan üst sınırı, altın için gerçek oyuncu çoğunluğu */ return base; };
    w.paid = { a: await pay('a'), b: await pay('b') }; await this.log.put(w); await this.settle(w); try { void Promise.resolve(this.onWarDone?.(w)).catch(() => undefined); } catch { /* bildirim hatası sonucu bozmaz */ }
  }
  /** Sonucun klanlara işlenmesi. Her adım savaş kimliğiyle tek seferliktir: yarıda kesilirse advance() yeniden çağırır, çift puan/çift ödül oluşmaz. */
  private async settle(w: War) {
    const r = w.result!; const cfg = await this.clans.cfg(); const at = w.doneAt ?? this.now(); const wk = S.weekKey(at); const paid = w.paid!;
    for (const side of ['a', 'b'] as const) {
      const id = w[side]; const oppId = side === 'a' ? w.b : w.a; const mine = side === 'a' ? r.a : r.b, theirs = side === 'a' ? r.b : r.a; const res: 'W' | 'D' | 'L' = r.winner === 'draw' ? 'D' : r.winner === side ? 'W' : 'L'; const sum = WarLog.sumOf(w, side, paid[side]); const on = id < 0 || oppId >= 0 || cfg.war.simRewards;
      const ai = w.matches.filter((m) => (side === 'a' ? m.a : m.b) < 0); const pts = { pts: paid[side].p, mw: on ? ai.filter((m) => (side === 'a' ? m.ga > m.gb : m.gb > m.ga)).length : 0, mt: on ? ai.length : 0 };
      const v = this.rollWc(await this.wc(id)); const fresh = !v.wars.includes(w.id); if (id < 0 || (await this.managed(id))) v.autoNext = Math.max(v.autoNext ?? 0, at + this.restMs(id, at));
      if (id < 0) {
        await this.log.addPts(`simwarw:${-id}:${wk}`, w.id, pts); const k = `simwar:${-id}`; await this.store.kvUpdate<any>(k, (c) => { const st = { w: 0, d: 0, l: 0, pts: 0, gf: 0, ga: 0, played: 0, wars: [], ...(c || {}) }; if (st.wars.includes(w.id)) return undefined; st[res.toLowerCase()]++; st.played++; st.pts += paid[side].p; st.gf += sum.gf; st.ga += sum.ga; st.wars = [...st.wars, w.id].slice(-100); return st; });
        if (fresh) { v.wars.push(w.id); if (v.wars.length > 100) v.wars.shift(); } await this.putWc(id, v); await this.log.addSum(id, sum); continue;
      }
      const c = await this.clans.getPublic(id); if (!c) { await this.log.addSum(id, sum); continue; } // klan savaş sürerken kapandı
      const other = await this.warSide(w, side === 'a' ? 'b' : 'a');
      if (on) {
        await this.log.addPts(`warwk:${id}:${wk}`, w.id, pts); await this.log.addPts(`warall:${id}`, w.id, pts);
        await this.clans.rollPublic(c); const oppStrength = side === 'a' ? w.strengthB : w.strengthA, own = side === 'a' ? w.strengthA : w.strengthB;
        if (fresh) {
          v.pts += paid[side].p; v.played++; v.repGf += mine; v.repGa += theirs; v.repMatches += w.size; v.form.push(res); if (v.form.length > 20) v.form.shift();
          if (res === 'W') { v.w++; v.winStreak++; v.lossStreak = 0; v.unbeaten++; } else if (res === 'D') { v.d++; v.winStreak = 0; v.lossStreak = 0; v.unbeaten++; } else { v.l++; v.lossStreak++; v.winStreak = 0; v.unbeaten = 0; }
        }
        const evs: S.ClanEv[] = res === 'W' ? ['win'] : res === 'D' ? ['draw'] : ['loss']; if (res === 'W' && oppStrength > own + 3) evs.push('winStrong'); if (res === 'W' && v.winStreak === 5) evs.push('win5'); if (res === 'L' && v.lossStreak === 5) evs.push('loss5');
        if (S.applyClanEvents(c, `war:${w.id}`, evs)) { if (res === 'W') { c.stats.wins++; c.stats.streak = Math.max(1, c.stats.streak + 1); } else if (res === 'L') { c.stats.losses++; c.stats.streak = 0; } else c.stats.draws++; }
        if (paid[side].g > 0) await this.clans.creditPublic(c, paid[side].g, `warwin:${w.id}:${id}`, `war:${w.id}`, `Klan savaşı galibiyeti (${w.size}v${w.size})`);
        await this.clans.savePublic(c); await this.clans.addClanXpU(id, res === 'W' ? cfg.xp.win : res === 'D' ? cfg.xp.draw : cfg.xp.loss, `war:${w.id}:${id}`);
      }
      if (fresh) { v.wars.push(w.id); if (v.wars.length > 100) v.wars.shift(); await this.clans.news(id, 'war_result', { warId: w.id, size: w.size, result: res, mine, theirs, gold: paid[side].g, pts: paid[side].p, endAt: w.doneAt || w.endAt || 0, opponent: other.name, opponentId: oppId, ...(oppId < 0 ? { sim: true } : {}) }); }
      await this.putWc(id, v); await this.log.addSum(id, sum);
    }
    { const home = createHash('sha256').update(`home:${w.id}`).digest()[0] % 2 ? w.a : w.b; if (home >= 0 && !(w.sim && !cfg.war.simRewards) && (await this.clans.getPublic(home))) await this.clans.stadiumEvent?.(home, `war:${w.id}`, { importance: 1, war: WarService.realMajority(home === w.a ? w.rosterA : w.rosterB) ? 'real' : 'ai' }); } // tek klan karşılaşması = tek stadyum geliri (bireysel maç sayısı çarpan değildir)
    w.settled = true; await this.log.put(w); this.onSettled?.();
  }
  /** Savaş bitince yeni ekip için değişken bekleme (yönetim ayarındaki en az–en çok dakika). */
  private restMs(id: number, at: number) { const o = this.autoCfg; const a = o?.minMin ?? 10, b = o?.maxMin ?? 30; return (a + ((h32(`rs:${id}:${at}`) % 1000) / 999) * (b - a)) * 60_000; }

  // ------------------------------------------------------------ haftalık yükselme/düşme
  async closeWeek(curWeek: number): Promise<{ moved: { clanId: number; dir: string }[] }> {
    return this.run(async () => {
      const groups = new Map<string, { c: Clan; v: WarClan }[]>(); const moved: { clanId: number; dir: string }[] = [];
      for (const c of await this.clans.listClans()) { const v = await this.wc(c.id); if (v.weekKey >= curWeek) continue; const prevWeek = v.weekKey; const k = `${v.tier}:${v.div}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push({ c, v }); }
      for (const [, g] of groups) {
        const act = g.filter((x) => x.v.played > 0); act.sort((a, b) => b.v.pts - a.v.pts || b.v.w - a.v.w || (b.v.repGf - b.v.repGa) - (a.v.repGf - a.v.repGa) || a.c.id - b.c.id);
        act.forEach((x, i) => {
          const mv = S.weeklyMovement(i + 1, act.length); const cur = S.slotIndex(x.v); const to = S.slotFromIndex(mv === 'up' ? cur + 1 : mv === 'down' ? cur - 1 : cur);
          if (to.tier !== x.v.tier || to.div !== x.v.div) { const promo = S.slotIndex(to) > cur; (x.v as any)._mv = { promo, tierUp: to.tier > x.v.tier, tierDown: to.tier < x.v.tier }; x.v.tier = to.tier; x.v.div = to.div; moved.push({ clanId: x.c.id, dir: promo ? 'up' : 'down' }); }
        });
        for (const x of g) {
          const mv = (x.v as any)._mv as { promo: boolean; tierUp: boolean; tierDown: boolean } | undefined; delete (x.v as any)._mv;
          if (mv?.tierUp) { S.applyClanEvents(x.c, `lg:${x.v.weekKey}:${x.c.id}`, ['promotion']); await this.clans.savePublic(x.c); await this.clans.news(x.c.id, 'league_promotion', { tier: S.CLAN_TIERS[x.v.tier] }); }
          else if (mv?.tierDown) { S.applyClanEvents(x.c, `lg:${x.v.weekKey}:${x.c.id}`, ['relegation']); await this.clans.savePublic(x.c); await this.clans.news(x.c.id, 'league_relegation', { tier: S.CLAN_TIERS[x.v.tier] }); }
          x.v.pts = 0; x.v.played = 0; x.v.w = 0; x.v.d = 0; x.v.l = 0; x.v.repGf = 0; x.v.repGa = 0; x.v.repMatches = 0; x.v.weekKey = curWeek; await this.putWc(x.c.id, x.v);
        }
      }
      return { moved };
    });
  }
}
