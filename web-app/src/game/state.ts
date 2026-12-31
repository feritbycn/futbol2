import * as GmS from './gmSync';
import { adxCount } from './adxCount';
import { VC } from './varCfg';
// Oyun durumu ve kurallar (saf fonksiyonlar). Arayüz bu dosyayı store üzerinden çağırır.
import { CT } from './careerTime';
import {
  Player, Tactics, DEFAULT_TACTICS, RoleId, Gender, buildWorld, ClubDef, LeagueDef, World, generateBotSquad, generatePlayer, createRng, hashString,
  roundRobin, Fixture, Row, applyResult, sortTable, emptyRow, DEFAULT_ECONOMY, applyXp, marketValue, weeklySalary, contractFee as S_contractFee, maxSalePrice, transferTax, loanFee,
  LoanTerm, LOAN_MATCHES, STADIUM_STAGES, stadiumUpgradeCost, attendance, getFormation, autoLineup, autoBench, teamStrength, enforceKeeper, xiPower, TRAININGS, TrainingId, TC,
  getTraining, applyTraining, canStarUp, ovrAt, isAvailable, posGroup, FORMATIONS, clamp, refreshOvr, emptyStats, COUNTRIES, SkillId, SKILL_FOR_GK, SKILL_FOR_FIELD,
} from '@fi/shared';
import { shiftPlayers, identityKey } from '@fi/shared';
import { activeRental, countPlayed, reportPlayed } from './rental';
import { pushNews } from '@fi/shared';
import { NPC, protIndex, solveShift, npGap, waitFor, reportNp } from './newPlayer';
import type { Eco } from '@fi/shared';
import { classify, CARD_STORE_MAX } from '@fi/shared';
import * as C from './club';
import { recordPenalty, onSuspensionsTick } from './discipline';
import * as Cal from './calendar';
import * as Board from './board';
import * as Career from './careerHist';
import * as Awards from './awards';
import * as Legends from './legends';
import * as Bank from './bank';
import * as TW from './transferWindow';
import * as Watch from './watch';
import * as Tpl from './templates';
import * as Goals from './goals';
import * as Loans from './loans';
import * as TD from './autoTd';
import * as CK from './clockAcct';
import * as IC from './injuryCase';
import * as TrainJobs from './train';
import * as IR from './injuryRt';
import * as Rp from './replay';
import * as V36B from './v36';
import * as FDK from './fdk';
import * as Cel from './celebrate';
import * as SP from './seasonPass';
import * as Coach from './coach';
import * as WR from './wageReq';
import * as Prep from './prep';
import * as Packs from './packs';
import * as National from './national';
import { nextUserMatch } from './fixtureHub';
import * as Cups from './cups';
import * as Prz from './prizes';
import * as WN from './worldNews';
import * as Press from './press';
import * as Away from './away';
import * as WM from './worldmkt';
import * as FinR from './finReport';
import * as Contracts from './contracts';
import * as CF from './contractFlow';
import * as Academy from './academy';
import * as Locker from './locker';
import { buildSetup, MatchConfig, MatchResult, simulateMatch, TeamSetup, SetPieceTakers, summarize } from '@fi/match-engine';

export const SAVE_KEY = 'fi-save-v1';
import * as SG from './saveguard';
import { LIVE } from './live';
export interface MyClan { id: string; name: string; tag: string; crest: string; members: number; leader: boolean; createdAt: number }
export interface ClubInfo {
  id: string; name: string; short: string; country: string; leagueId: string; gender: Gender; colors: [string, string];
  emblem: { shape: number; icon: number; pattern: number }; logo?: string; stadiumName: string; slogan: string; awayColors: [string, string];
}
export interface HistEv { m: number; ty: string; side: 'home' | 'away'; n: string; a?: string }
export interface HistoryItem { rk?: string; ev?: HistEv[]; sc?: [number, number]; st?: { shots: [number, number]; onT: [number, number]; poss: number; corners: [number, number]; fouls: [number, number] }; season: number; round: number; opp: string; home: boolean; gf: number; ga: number; xp: number; money: number; motm: string }
export interface Offer { id: string; playerId: string; club: string; price: number; expires?: number }
export interface Kit { c1: string; c2: string; pattern: number }
export interface Settings {
  crowd?: boolean; vol?: { master: number; crowd: number; fx: number; music: number }; sound: boolean; vibration: boolean; reduceMotion: boolean; quality: 'high' | 'medium' | 'low'; cardFx?: 'low' | 'normal' | 'high'; colorblind: boolean; serverUrl: string; theme: 'dark' | 'light' | 'system'; textScale?: 'small' | 'normal' | 'large'; matchNotif?: 'detailed' | 'compact' | 'important' | 'strip' | 'off';
}
export interface Save {
  v: 1; lang: string; username: string; clanCrest?: string; clan?: MyClan; logoChanges?: number; avatar?: string; avatarChanges?: number; guest: boolean; email?: string; createdAt: number; pendingClub?: boolean;
  managerLevel: number; xp: number; money: number; diamonds: number; adx?: { n: number; free?: 0 | 1 };
  club: ClubInfo; players: Player[]; market: Player[]; marketSeed: number;
  formationId: string; tactics: Tactics; lineupIds: string[]; benchIds: string[]; roles: Record<string, RoleId>;
  chemistry: number; morale: number; tactical: number;
  seasonStarted?: boolean; rt?: boolean; nextMatchAt?: number; season: number; round: number; fixtures: Fixture[]; table: Record<string, Row>; leagueId: string; clubsInLeague: string[];
  history: HistoryItem[]; trophies: number; titles: number;
  stadiumStage: number; stad?: { model: string; invested: number; sys: Record<string, number>; log: any[]; traded: boolean }; fans: number; ticketPrice: number; lastAttendance: number;
  purchases: Record<string, { cost: number; value: number }>; crew?: StaffMember[];
  staff: Record<string, number>; facilities: Record<string, number>;
  boosts: { shot: number; pass: number; fitness: number; morale: number; chemistry: number };
  stats: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number; cleanSheets: number; trained: number; bought: number };
  claimed: string[]; adsToday: number; adsDay: number; exemptionCards: number;
  mode: 'auto' | 'manual' | 'mixed'; watch: 'fast' | 'summary' | 'normal' | 'detailed';
  autoRules?: Partial<Record<string, boolean>>; settings: Settings; tutorialDone: boolean; watchlist?: string[]; offers?: Offer[]; setPieces?: Partial<SetPieceTakers>; kits?: { home: Kit; away: Kit; third: Kit }; pending?: { opp: string; home: boolean } | null; eco?: Eco;
}

let _world: World | null = null;
export const world = (): World => (_world ||= buildWorld());
export const leagueOf = (id: string): LeagueDef => world().leagues.find((l) => l.id === id) as LeagueDef;
export const MY_ID = 'ME';

export function clubDef(save: Save, id: string): ClubDef {
  if (id === MY_ID) {
    const c = save.club;
    return { id: MY_ID, name: c.name, short: c.short, country: c.country, leagueId: save.leagueId, tier: leagueOf(save.leagueId).tier, gender: c.gender, colors: c.colors, emblem: c.emblem, logo: c.logo,
      baseOvr: 60, fans: save.fans };
  }
  return world().clubs.find((c) => c.id === id) as ClubDef;
}

const botCache = new Map<string, Player[]>();
export function botSquad(club: ClubDef, season: number): Player[] {
  const k = `${club.id}:${season}`;
  let s = botCache.get(k);
  if (!s) {
    // Botlar sezonlar içinde hafifçe gelişir/geriler (deterministik)
    const drift = (hashString(`${club.id}:${season}`) % 7) - 3;
    s = generateBotSquad(club, season, drift * 0.5);
    botCache.set(k, s);
    if (botCache.size > 160) botCache.delete(botCache.keys().next().value as string);
  }
  return s;
}

const POS22 = ['GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'ST', 'ST', 'CF', 'CM', 'CB', 'GK'] as const;
function genMyPlayers(club: ClubInfo, baseOvr: number, seed: string): Player[] {
  const rng = createRng(`start:${seed}`);
  return POS22.map((pos, i) => {
    const starter = i < 14;
    const ovr = clamp(Math.round(baseOvr + rng.normal(starter ? 1 : -4, 2.5)), 35, 85);
    const nat = rng.chance(0.7) ? club.country : undefined;
    const p = generatePlayer(rng.fork(`p${i}`), { gender: club.gender, nationality: nat && ['TR', 'GB', 'ES', 'DE'].includes(nat) ? nat : undefined, position: pos, ovr, index: i + 1 });
    p.id = `U${seed}-${i}`; p.fitness = 100; p.stats = emptyStats();
    p.contract = { salary: weeklySalary(p.marketValue), seasonsLeft: 2 };
    return p;
  });
}

/** 33/64: pazar kalıcı dünya kaydından seçilir (aynı ID/portre; yeniden üretilmez). */
export function genMarket(save: Pick<Save, 'club' | 'leagueId' | 'managerLevel'>, seed: number, n = 48): Player[] { return WM.marketFor(save as any, seed, n); }

export interface NewGameOpts {
  lang: string; username: string; guest: boolean; email?: string; club: Omit<ClubInfo, 'id' | 'leagueId' | 'awayColors'> & { leagueId: string }; difficultyBase?: number;
}
export function newSave(o: NewGameOpts): Save {
  const lg = leagueOf(o.club.leagueId);
  const club: ClubInfo = { ...o.club, id: MY_ID, awayColors: [o.club.colors[1], o.club.colors[0]] };
  const seed = String(hashString(o.username + Date.now()) % 99999);
  const players = genMyPlayers(club, lg.baseOvr - 1, seed);
  const f = getFormation('4-4-2');
  const xi = autoLineup(players, f);
  const base: Save = {
    v: 1, lang: o.lang, username: o.username, guest: o.guest, email: o.email, createdAt: Date.now(), managerLevel: 1, xp: 0, money: DEFAULT_ECONOMY.startBudget, diamonds: DEFAULT_ECONOMY.startDiamonds,
    club, players, market: [], marketSeed: 1, formationId: '4-4-2', tactics: { ...DEFAULT_TACTICS }, lineupIds: xi.map((a) => a.player.id), benchIds: autoBench(players, xi).map((p) => p.id), roles: {},
    chemistry: 55, morale: 60, tactical: 50, season: 1, round: 1, fixtures: [], table: {}, leagueId: lg.id, clubsInLeague: [], history: [], trophies: 0, titles: 0,
    stadiumStage: 0, stad: { model: 'neighborhood', invested: 0, sys: {}, log: [], traded: false }, fans: Math.round(lg.teams * 120), ticketPrice: 20, lastAttendance: 0, purchases: {}, staff: {}, facilities: {}, boosts: { shot: 0, pass: 0, fitness: 0, morale: 0, chemistry: 0 },
    stats: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, cleanSheets: 0, trained: 0, bought: 0 }, claimed: [], adsToday: 0, adsDay: 0, exemptionCards: 0,
    mode: 'mixed', watch: 'summary', tutorialDone: false,
    settings: { sound: true, vibration: true, reduceMotion: false, quality: 'high', colorblind: false, serverUrl: '', theme: 'dark' },
  };
  base.market = genMarket(base, 1);
  startSeason(base); base.seasonStarted = false;
  C.ensureEco(base); C.ensureSales(base);
  return base;
}

/** Ligdeki kulüpler: bot kulüplerden biri çıkarılır, yerine oyuncunun kulübü girer. */
/** İlk 11 ortalama GEN (takım gücü göstergesi; yalnız istatistik için). */
/** İlk 11'in saha üzerindeki etkin GEN ortalaması (yanlış mevki cezası dahil; kiralık futbolcu asıl oyuncunun yerinde sayılır). */
export function lineupPower(s: Save, rent?: { origId: string; player: any } | null): number { const f = getFormation(s.formationId); return xiPower(s.lineupIds.map((id, i) => ({ player: rent && rent.origId === id ? rent.player : s.players.find((p) => p.id === id), pos: f.slots[i]?.pos })).filter((a) => a.player && a.pos) as any); }
export function startSeason(s: Save) {
  try { FinR.recordOpenIfMissing(s); } catch { /* */ }
  const lg = leagueOf(s.leagueId);
  let ids = world().clubs.filter((c) => c.leagueId === lg.id).map((c) => c.id);
  if (!s.clubsInLeague.length) ids = [...ids.slice(0, ids.length - 1), MY_ID]; // en zayıf bot yerine oyuncu
  else ids = world().clubs.filter((c) => c.leagueId === lg.id).slice(0, lg.teams - 1).map((c) => c.id).concat(MY_ID);
  s.clubsInLeague = ids;
  const rng = createRng(`fx:${s.season}:${lg.id}:${s.username}`);
  s.fixtures = roundRobin(ids, rng);
  s.table = Object.fromEntries(ids.map((id) => [id, emptyRow(id)]));
  (s as any).seasonStart = { season: s.season, lvl: s.managerLevel, fans: s.fans, power: lineupPower(s) };
  (s as any).ovrStart = { season: s.season, v: Object.fromEntries(s.players.map((p) => [p.id, p.ovr])) };
  s.round = 1; s.seasonStarted = true; Cups.onSeasonStart(s); s.nextMatchAt = Date.now() + firstWaitMs(s); // ilk maç 12 saat sonra: bilet satışı o süreye yayılır
}

export const myFixture = (s: Save): Fixture | undefined => s.fixtures.find((f) => f.round === s.round && (f.home === MY_ID || f.away === MY_ID));
export const totalRounds = (s: Save) => Math.max(...s.fixtures.map((f) => f.round));
export const seasonOver = (s: Save) => s.round > totalRounds(s);
export const standings = (s: Save) => sortTable(Object.values(s.table), s.fixtures.filter((f) => f.played));
export const myRank = (s: Save) => standings(s).findIndex((r) => r.id === MY_ID) + 1;

export function staffBonus(s: Save) { return clamp(Object.values(s.staff).reduce((a, b) => a + b * 0.004, 0), 0, 0.04); }

export function mySetup(s: Save, over: Partial<{ mode: Save['mode']; tactics: Tactics }> = {}): TeamSetup {
  const st = mySetupBase(s, over); if (s.autoRules) st.autoRules = s.autoRules as any; return st;
}
/** V3.5: antrenmandaki oyuncular kadroya giremez — motor kurulumunda da (yalnız arayüzde değil) zorlanır; kayıt değişmez, maça özel kadro üretilir. */
/** V4.3.47: Kimlik başına tek kart. Kadroda (ilk 11 + yedek) aynı futbolcunun ikinci kartı varsa, yedek havuzundan farklı kimlikli en uygun oyuncu geçer. Kayıt değişmez; maça özel kadro üretilir. */
export function identityGuard(s: Save, lineupIds: string[], benchIds: string[]): { lineupIds: string[]; benchIds: string[]; fixed: number } {
  const byId = new Map(s.players.map((p) => [p.id, p])); const keys = new Set<string>(); const xi = [...lineupIds]; let fixed = 0; const dupIdx: number[] = [];
  xi.forEach((id, i) => { const p = byId.get(id); if (!p) return; const k = identityKey(p); if (keys.has(k)) dupIdx.push(i); else keys.add(k); });
  let bench = benchIds.filter((id) => { const p = byId.get(id); if (!p) return false; const k = identityKey(p); if (keys.has(k)) return false; keys.add(k); return true; });
  for (const i of dupIdx) { const old = byId.get(xi[i])!; const g = posGroup(old.position);
    const cand = [...bench.map((id) => byId.get(id)!), ...s.players.filter((p) => !(p as any)._loanedOut)].filter((p) => p && isAvailable(p) && !xi.includes(p.id) && !keys.has(identityKey(p)) && (p.position === 'GK') === (old.position === 'GK')).sort((a, b) => (posGroup(b.position) === g ? 1000 : 0) + b.ovr - ((posGroup(a.position) === g ? 1000 : 0) + a.ovr))[0];
    if (!cand) continue; xi[i] = cand.id; keys.add(identityKey(cand)); bench = bench.filter((id) => id !== cand.id); fixed++; }
  return { lineupIds: xi, benchIds: bench, fixed };
}
export function squadGuard(s: Save): { lineupIds: string[]; benchIds: string[]; swaps: { out: string; in: string }[]; blocked: boolean } {
  const busy = new Set(s.players.filter((p) => (p as any).trainBusy).map((p) => p.id)); const swaps: { out: string; in: string }[] = [];
  if (!busy.size) { const ig = identityGuard(s, s.lineupIds, s.benchIds); return { lineupIds: ig.lineupIds, benchIds: ig.benchIds, swaps, blocked: false }; }
  const ok = (p: Player) => isAvailable(p) && !(p as any)._loanedOut; const xi = [...s.lineupIds]; let bench = s.benchIds.filter((id) => !busy.has(id)); const used = new Set(xi);
  const byId = new Map(s.players.map((p) => [p.id, p])); let blocked = false;
  for (let i = 0; i < xi.length; i++) { if (!busy.has(xi[i])) continue; const old = byId.get(xi[i])!; const g = posGroup(old.position);
    const cand = [...bench.map((id) => byId.get(id)!), ...s.players.filter((p) => !used.has(p.id) && !bench.includes(p.id))].filter((p) => p && ok(p) && !used.has(p.id)).sort((a, b) => (posGroup(b.position) === g ? 1000 : 0) + b.ovr - ((posGroup(a.position) === g ? 1000 : 0) + a.ovr))[0];
    if (!cand) { blocked = true; continue; } swaps.push({ out: xi[i], in: cand.id }); used.delete(xi[i]); xi[i] = cand.id; used.add(cand.id); bench = bench.filter((id) => id !== cand.id); }
  const ig = identityGuard(s, xi, bench); return { lineupIds: ig.lineupIds, benchIds: ig.benchIds, swaps, blocked };
}
function mySetupBase(s: Save, over: Partial<{ mode: Save['mode']; tactics: Tactics }> = {}): TeamSetup {
  let players = s.players.filter((p) => !(p as any)._loanedOut && !(p as any).trainBusy); const sg = squadGuard(s);
  /* V3.8: antrenmandaki oyuncular çıkarılınca 11 kişi kalmıyorsa (toplu antrenman) maç engellenmez: meşgul oyuncular da havuza girer */
  if (players.length < 14) players = s.players.filter((p) => !(p as any)._loanedOut);
  const b = s.boosts; let lineIds = sg.lineupIds.length === 11 ? sg.lineupIds : undefined;
  { const ar = activeRental(s, sg.lineupIds); if (ar) { players = [...players, ar.r.player]; lineIds = sg.lineupIds.slice(); lineIds[ar.idx] = ar.r.player.id; } } /* Aşama 28: kiralık oyuncu yalnız kurulumda asıl oyuncunun yerinde */
  return buildSetup({
    clubId: MY_ID, name: s.club.name, short: s.club.short, color: s.kits?.home.c1 || s.club.colors[0], gender: s.club.gender, players, formationId: s.formationId,
    tactics: over.tactics || s.tactics, lineupIds: lineIds, benchIds: sg.benchIds, roles: s.roles,
    chemistry: clamp(s.chemistry + (b.chemistry > 0 ? 4 : 0), 0, 100), morale: clamp(s.morale + (b.morale > 0 ? 5 : 0), 0, 100), tactical: s.tactical, staffBonus: staffBonus(s), mode: over.mode || s.mode, setPieces: validSetPieces(s),
  });
}
function validSetPieces(s: Save): Partial<SetPieceTakers> | undefined {
  const sp = s.setPieces; if (!sp) return undefined; const ids = new Set(s.lineupIds); const out: any = {};
  const ok = (id?: string) => { if (!id || !ids.has(id)) return false; const p = s.players.find((x) => x.id === id); return !!p && !p.injury && !(p.suspension > 0); };
  const prio = ((s as any).v34?.spPrio || {}) as Record<string, string[]>; // V3.4: 1–3 öncelik; ilk uygun olan görevi devralır, hiçbiri uygun değilse motor seçer
  for (const k of Object.keys(sp) as (keyof SetPieceTakers)[]) { const pick = [sp[k] as string, ...(prio[k as string] || [])].find(ok); if (pick) out[k] = pick; }
  return out;
}
/** V4.0.7 Aşama 25: korumalı ilk maçlarda SIRADAKİ lig rakibinin kurulumuna uygulanacak kaydırma (rakip gücü = benim etkin gücüm − hedef fark). Skor/zar değişmez; yalnız rakip kadro gücü. Ekranlar (rakip analizi, güç kartı) aynı değeri gösterir. */
const protCache = new Map<string, { at: number; v: number }>();
function protShift(s: Save, id: string): number {
  if (id === MY_ID) return 0; const i = protIndex(s as any); if (i == null) return 0; const f = myFixture(s); if (!f || (f.home !== id && f.away !== id) || !s.fixtures.some((x) => x.id === f.id)) return 0;
  const key = `${s.season}:${f.id}:${s.lineupIds.join(',')}:${s.formationId}:${s.morale}:${s.chemistry}:${i}`; const hit = protCache.get(key); const now = Date.now(); if (hit && now - hit.at < 5000) return hit.v;
  const my = setupPower(mySetup(s)).effective; const v = Math.min(0, solveShift((x) => setupPower(botSetup(s, id, x)).effective, my, npGap(i))); /* koruma yalnız rakibi zayıflatır; çok güçlü kadroya rakip güçlendirilmez */ protCache.set(key, { at: now, v }); if (protCache.size > 40) protCache.clear(); return v;
}
export function botSetup(s: Save, id: string, shift?: number): TeamSetup {
  const c = clubDef(s, id); const sh = shift === undefined ? protShift(s, id) : shift;
  const players = shiftPlayers(WM.overlayBotSquad(s, c, botSquad(c, s.season)), sh); // V4.0.7 Aşama 25: yalnız korumalı maçta rakip kurulumu
  const forms = ['4-4-2', '4-3-3', '4-2-3-1', '4-5-1', '3-5-2'];
  const f = forms[hashString(id + s.season) % forms.length];
  const rng = createRng(`bt:${id}:${s.season}`);
  return buildSetup({ clubId: id, name: c.name, short: c.short, color: c.colors[0], gender: c.gender, players, formationId: f, isBot: true, mode: 'auto',
    tactics: { mentality: rng.pick(['defensive', 'balanced', 'balanced', 'attacking'] as const), press: rng.pick(['low', 'normal', 'normal', 'high'] as const), passing: rng.pick(['short', 'mixed', 'long'] as const) }, chemistry: 60, morale: 60, tactical: 55 });
}
export function matchConfig(s: Save, f: Fixture, my?: Partial<{ mode: Save['mode'] }>): MatchConfig {
  const home = f.home === MY_ID ? mySetup(s, my) : botSetup(s, f.home);
  const away = f.away === MY_ID ? mySetup(s, my) : botSetup(s, f.away);
  return { id: f.id, seed: `${s.username}:${s.season}:${f.id}`, home, away, rules: { ...(C.homeRules(s, f) || {}), var: VC.cfg.enabled, varFreq: VC.cfg.freq } as any };
}
export const setupPower = (t: TeamSetup) => {
  const f = getFormation(t.formationId);
  const xi = t.lineup.map((l, i) => ({ player: l.player, slot: f.slots[i] || { pos: l.pos, x: l.x, y: l.y }, slotIndex: i }));
  return teamStrength(xi as any, t.bench, { chemistry: t.chemistry, morale: t.morale, tactical: t.tactical });
};

export function addXp(s: Save, gain: number) {
  const r = applyXp(s.managerLevel, s.xp, gain);
  s.managerLevel = r.level; s.xp = r.xp;
  return r.levelsGained;
}

/** Oynanan maçtan sonra tüm durumu günceller ve ligin diğer maçlarını simüle eder. */
/** Aşama 26: sonraki maça kadar bekleme. İlk maç (sezon başı) ve her maç sonrası; korumalı dönemde ayarlı (ör. 0/0/1/3/5/10 dk), sonrası mevcut normal süre. */
export const nextWaitMs = (s: Save) => waitFor(protIndex(s as any), C.MATCH_INTERVAL_MS);
export const firstWaitMs = (s: Save) => waitFor(protIndex(s as any), 4 * C.MATCH_INTERVAL_MS);
export const YELLOW_LIMIT = 3;
/** İşlem anahtarı: matchId + tür için yalnız İLK çağrıda true (kalıcı, kayıtla saklanır; son 600 anahtar). */
export function once(s: Save, id: string, kind: string): boolean { const m = ((s as any).ops ||= {}) as Record<string, 1>; const k = `${id}:${kind}`; if (m[k]) return false; m[k] = 1; const ks = Object.keys(m); if (ks.length > 600) for (const x of ks.slice(0, ks.length - 600)) delete m[x]; return true; }
export function finishMyMatch(s: Save, f: Fixture, res: MatchResult) {
  /* maç kesinleştirme (puan, ödül, gelir, XP, ceza, sakatlık, istatistik, bildirim) matchId + 'finish' ile yalnız bir kez */
  /* fikstür kimliği (r13_A_B) sezonlar arasında tekrar edebilir: anahtar sezonlu olmalı; yoksa eski sezonla çakışan maç hiç uygulanmaz ve canlı maç döngüye girer */
  if (!once(s, `s${s.season}:${f.id}`, 'finish')) { CK.dev({ at: Date.now(), src: 'dup-blocked', realMs: 0, fgMs: 0, note: f.id }); return; }
  const wnSnap = WN.snapshot(s);
  const protI = s.fixtures.some((x) => x.id === f.id) ? protIndex(s as any) : null; // Aşama 25: bu maç korumalı mıydı (sayaç artmadan önce)
  const myHome = f.home === MY_ID, mySide = myHome ? 'home' : 'away';
  const gf = res.score[myHome ? 0 : 1], ga = res.score[myHome ? 1 : 0];
  f.played = true; f.hg = res.score[0]; f.ag = res.score[1];
  applyResult(s.table, f.home, f.away, f.hg, f.ag, { home: res.stats.home.yellow + res.stats.home.red * 2, away: res.stats.away.yellow + res.stats.away.red * 2 });
  const won = gf > ga, drew = gf === ga;
  { const a = s as any; (a.evRes ||= []).push({ at: Date.now(), won }); if (a.evRes.length > 30) a.evRes.splice(0, a.evRes.length - 30); } // Aşama 35: hedef olayı ilerlemesi (yalnız gerçek maç sonucu)
  // Oyuncu istatistikleri / sakatlık / ceza
  const byId = new Map(s.players.map((p) => [p.id, p]));
  for (const ps of res.players.filter((x) => x.side === mySide)) {
    const p = byId.get(ps.id); if (!p) continue;
    Career.recordMatch(s, 'league', p, ps, ga === 0 && (ps.pos === 'GK' || ps.pos === 'CB') && ps.minutes >= 60); // 51/64: sezon × kulüp × lig satırı (istatistik artmadan önce)
    const st = p.stats; st.apps++; if (ps.started) st.starts++;
    st.goals += ps.goals; st.assists += ps.assists; st.shots += ps.shots; st.shotsOnTarget += ps.onTarget; st.passes += ps.passes; st.passesOk += ps.passesOk;
    st.tackles += ps.tackles; st.saves += ps.saves; st.yellow += ps.yellow; st.red += ps.red; st.ratingSum += ps.rating;
    if (ps.yellow > 0 && !res.suspensions.some((x) => x.playerId === ps.id)) { p.yAcc = (p.yAcc || 0) + ps.yellow; if (p.yAcc >= YELLOW_LIMIT) { p.yAcc -= YELLOW_LIMIT; p.suspension = Math.max(p.suspension, 1); recordPenalty(s, p.id, { kind: 'yellowAcc', total: 1, matchId: `${s.season}-${f.round ?? s.round}-${f.id ?? ''}`, opponent: f.home === MY_ID ? f.away : f.home, comp: 'league', round: s.round, minute: res.events.filter((e) => e.type === 'yellow' && e.playerId === ps.id).slice(-1)[0]?.minute ?? 0, reason: 'yellow_acc', ctx: res.events.filter((e) => e.type === 'yellow' && e.playerId === ps.id).slice(-1)[0]?.data }); } } // sarı kart birikimi: 3 sarı → 1 maç ceza
    if (ga === 0 && (ps.pos === 'GK' || ps.pos === 'CB') && ps.minutes >= 60) st.cleanSheets++;
    p.fitness = clamp(ps.fitnessEnd, 0, 100); p.fatigue = clamp((p.fatigue || 0) + ps.minutes * 0.18, 0, 100); // birikmiş yorgunluk: oynanan dakikayla artar
    p.xp += Math.round(ps.minutes / 9) + ps.goals * 3 + ps.assists * 2;
    p.form = clamp(p.form + (ps.rating - 6.5) * 4, 10, 95);
    p.morale = clamp(p.morale + (won ? 4 : drew ? 0 : -4), 10, 100);
    while (p.xp >= 60 + p.level * 14 && p.level < 100) { p.xp -= 60 + p.level * 14; p.level++; p.devPoints++; }
  }
  for (const inj of res.injuries.filter((x) => x.side === mySide)) { const p = byId.get(inj.playerId); if (p) { Career.recordInjury(s, p, String(inj.type), inj.matches); IR.apply(s, p, inj as any, TrainJobs.clock(s)); } }
  for (const sp of res.suspensions.filter((x) => x.side === mySide)) { const p = byId.get(sp.playerId); if (p) { p.suspension = Math.max(p.suspension, sp.matches); const sec = res.events.some((e) => e.type === 'secondYellow' && e.playerId === sp.playerId); const ev = res.events.filter((e) => (e.type === 'red' || e.type === 'secondYellow') && e.playerId === sp.playerId)[0]; recordPenalty(s, p.id, { kind: classify({ secondYellow: sec, red: true, matches: sp.matches }), total: sp.matches, matchId: `${s.season}-${f.round ?? s.round}-${f.id ?? ''}`, opponent: f.home === MY_ID ? f.away : f.home, comp: 'league', round: s.round, minute: ev?.minute ?? 0, reason: sec ? 'second_yellow' : 'red', ctx: ev?.data }); } }
  // Dinlenen oyuncular toparlanır; sakat/cezalı sayaçları düşer
  const played = new Set(res.players.filter((x) => x.side === mySide).map((x) => x.id)); const susBefore = s.players.filter((p) => p.suspension > 0 && !res.suspensions.some((x) => x.playerId === p.id)).map((p) => p.id);
  for (const p of s.players) {
    if (!played.has(p.id)) { p.fitness = clamp(p.fitness + 45, 0, 100); p.fatigue = clamp((p.fatigue || 0) - TC.cfg.matchRecovery, 0, 100); }
    else { p.fitness = clamp(p.fitness + 28, 0, 100); p.fatigue = clamp((p.fatigue || 0) - 4, 0, 100); }
    if (p.injury && !p.injury.endAt && !res.injuries.some((i) => i.playerId === p.id)) { p.injury.matchesLeft--; if (p.injury.matchesLeft <= 0) { const c0 = { ...(IC.caseOf(s, p) as IC.InjCase), left: 0 }; if (c0.treated > 0 || (p.injury as any)._planned) IC.markEarly(s, p, c0); p.injury = null; } }
    if (p.suspension > 0 && !res.suspensions.some((x) => x.playerId === p.id) && !played.has(p.id)) p.suspension--;
    else if (p.suspension > 0 && played.has(p.id) === false) p.suspension--;
  }
  TrainJobs.onMatchPlayed(s, played);
  Locker.onMatch(s, { won, drew, started: res.players.filter((x) => x.side === mySide && x.started).map((x) => x.id), played: [...played] });
  onSuspensionsTick(s, susBefore); Cal.onMatchDone(s, f); Cups.settleOverdue(s, S_matchDay(f.round)); National.settleDue(s, S_matchDay(f.round)); // süreli işler + kariyer tarihi (gün bazlı kredi: tur başına toplam 168 saat)
  // temporary boosts decay
  for (const k of Object.keys(s.boosts) as (keyof Save['boosts'])[]) if (s.boosts[k] > 0) s.boosts[k]--;
  // Ekonomi (taraftar, bilet, işletme, mağaza, sponsor, giderler: club.ts)
  const oppId = myHome ? f.away : f.home;
  const eco = C.settleRound(s, f, { gf, ga, won, drew });
  const money = eco.net;
  if (s.money < 0) s.money = Math.max(s.money, -50_000); // Çevrimdışı koruma: borç sınırlı, kulüp asla silinmez
  // Takım durumu
  s.morale = clamp(s.morale + (won ? 3 : drew ? 0 : -3), 15, 100);
  s.stats.played++; adxCount(s); /* V4.3.154: geçiş reklamı maç sayacı */ s.stats.gf += gf; s.stats.ga += ga; if (won) s.stats.won++; else if (drew) s.stats.drawn++; else s.stats.lost++; if (ga === 0) s.stats.cleanSheets++;
  let xp = DEFAULT_ECONOMY.xpMatch + (won ? DEFAULT_ECONOMY.xpWin : drew ? DEFAULT_ECONOMY.xpDraw : 0);
  if (protI != null && NPC.rewardEnabled) xp = Math.max(1, Math.round((DEFAULT_ECONOMY.xpMatch + DEFAULT_ECONOMY.xpWin) * (won ? NPC.rewardPct.win : drew ? NPC.rewardPct.draw : NPC.rewardPct.loss) / 100)); /* Aşama 26: ilk 10 maç ödül oranı (yönetici açarsa; katlama yok) */
  addXp(s, xp);
  const KEEP = new Set(['goal', 'penaltyScored', 'penaltyMissed', 'penaltySaved', 'yellow', 'secondYellow', 'red', 'injury', 'sub']);
  const ev: HistEv[] = res.events.filter((e) => KEEP.has(e.type)).slice(0, 60).map((e) => ({ m: e.minute, ty: e.type, side: e.side, n: e.playerName || '', a: e.assistName || e.otherName }));
  const H = res.stats.home, A = res.stats.away; const pt = Math.max(1, H.possessionTicks + A.possessionTicks);
  s.history.unshift({ season: s.season, round: f.round, opp: oppId, home: myHome, gf, ga, xp, money, motm: res.motm, ev, sc: [res.score[0], res.score[1]],
    st: { shots: [H.shots, A.shots], onT: [H.onTarget, A.onTarget], poss: Math.round((H.possessionTicks / pt) * 100), corners: [H.corners, A.corners], fouls: [H.fouls, A.fouls] } });
  try { s.history[0].rk = Rp.record(s, f, res, { kind: 'league', name: leagueOf(s.leagueId).names.tr || s.leagueId }); } catch { /* kayıt hatası maçı engellemez */ }
  s.history = s.history.slice(0, 60); Board.onRound(s); // 50/64: ara değerlendirme / toparlanma (maç kaydı yazıldıktan sonra)
  // Diğer maçlar
  for (const o of s.fixtures.filter((x) => x.round === f.round && !x.played)) {
    const r = simulateMatch(matchConfig(s, o));
    o.played = true; o.hg = r.score[0]; o.ag = r.score[1];
    applyResult(s.table, o.home, o.away, o.hg, o.ag, { home: r.stats.home.yellow, away: r.stats.away.yellow });
    C.skxSettle(s, o.id, summarize(r));
  }
  WN.afterMatch(s, f, res, wnSnap); Press.onMatch(s, res.players.filter((x) => x.side === mySide && x.started).map((x) => x.id)); if (myHome) Press.afterHomeMatch(s);
  if (protI != null) { const np = ((s as any).np ||= { done: 0, ids: [] as string[] }); np.done = Math.max(np.done, protI) + 1; (np.ids ||= []).push(`s${s.season}:${f.id}`); if (np.ids.length > 12) np.ids.shift(); void reportNp(`s${s.season}:${f.id}`, protI); }
  { /* Aşama 28: kiralık oyuncu yalnız fiilen oynadıysa 1 maç düşer; bitince eski oyuncu geri (kayıt silinir) ve oyun içi bildirim */
    const rp = countPlayed(s, res.players.filter((x) => x.side === mySide && x.minutes > 0).map((x) => x.id), f.id);
    if (rp.counted) { void reportPlayed(rp.id!, f.id); if (rp.ended) (s as any).rentEnd = { id: rp.id, at: Date.now() }; if (rp.ended) pushNews(C.ensureEco(s), { tone: 'neu', icon: 'trophy', key: 'news.rental.end', p: {} }, s.season, s.round, false); } }
  s.round++; s.nextMatchAt = Date.now() + nextWaitMs(s); WN.nextOpponentNews(s, (() => { const nf = myFixture(s); return nf ? (nf.home === MY_ID ? nf.away : nf.home) : undefined; })());
  // 56/70: NPC kiralama hakları (yalnız resmî maçta fiilen oynayan; fixture başına bir kez) + iade
  Loans.onMatchFinal(s, f.id, new Set(res.players.filter((x) => x.side === mySide && (x.started || x.minutes > 0)).map((x) => x.id)), !(f as any).friendly);
  IC.afterMatch(s, new Set(res.players.filter((x) => x.side === mySide && x.minutes > 0).map((x) => x.id)), `${s.username}:${s.season}:${f.id}`); // 24: erken dönenin nüksü
  { const reds = res.players.filter((x) => x.side === mySide && x.red > 0).map((x) => ({ id: x.id, name: x.name })); FDK.afterOfficialMatch(s); if (!(f as any).friendly) FDK.onMatchDone(s, { matchId: f.id, round: f.round, home: myHome, gf, ga, reds, allReds: res.players.filter((x) => x.red > 0).length, tension: 0.3 + (gf < ga ? 0.15 : 0) + (reds.length ? 0.2 : 0) }); } // 25: FDK sevki (nadir, deterministik)
  SP.addXp(s, won ? 'match_win' : drew ? 'match_draw' : 'match_loss', `match:${s.season}:${f.id}`); WR.tick(s); WR.scan(s); Prep.afterMatch(s, f, gf > ga); Coach.afterMatch(s, f, gf, ga);
  TD.after(s, f, f.round >= totalRounds(s)); // 03: otomatik teknik ekip sayacı/kapsam sonu
  // loans tick
  for (const p of [...s.players]) { const l = (p as any)._loanLeft; if (l != null && !(p as any)._loanId) { (p as any)._loanLeft = l - 1; if (l - 1 <= 0) { WM.claim(s, p.id, MY_ID, (p as any)._loanFrom ?? null, { kind: 'loan' }); s.players = s.players.filter((x) => x.id !== p.id); } } }
  if (s.round % 4 === 0) { WM.botTransfers(s, s.marketSeed + 1); s.market = genMarket(s, ++s.marketSeed); genOffers(s); } Watch.sync(s); // 59/64: gerçek değer değişimi (opt-in haber)
  repairLineup(s); Press.tick(s); Press.generate(s);
  return { gf, ga, xp, money, won, drew };
}

const S_matchDay = (r: number) => 6 + (r - 1) * 7;
export interface SeasonSummary { awards?: import('./awards').AwardSet; rank: number; champion: boolean; promoted: boolean; relegated: boolean; prize: number; newLeagueId: string }
export function endSeason(s: Save): SeasonSummary {
  Cups.completeAll(s); // 28/64: açık kupalar tamamlanır (şampiyon/kayıt/ödül bir kez)
  National.complete(s); // 56/64: milli takım sezonu (varsa) tamamlanır
  const st = standings(s); const rank = st.findIndex((r) => r.id === MY_ID) + 1;
  const lg = leagueOf(s.leagueId); try { V36B.payFinal(s, st.map((r) => r.id)); } catch { /* */ }
  const champion = rank === 1; try { WN.seasonMovers(s, st.map((r) => r.id), lg.upSpots, lg.downSpots, lg.tier > 1); } catch { /* haber yazılamazsa sezon sonu etkilenmez */ }
  const promoted = lg.tier > 1 && rank <= lg.upSpots;
  const relegated = lg.downSpots > 0 && rank > lg.teams - lg.downSpots;
  const prize = Prz.leaguePrize(s, rank, lg.teams);
  C.book(s, { cat: 'prizes', amt: prize, key: `prize:${s.season}`, note: 'league' }); if (champion) { s.titles++; s.trophies++; addXp(s, 120); Cel.noteLeagueTitle(s); Prep.payChampPrime(s); Packs.grantPack(s, 'gold', `title:${s.season}`); } addXp(s, 40); Coach.onSeasonEnd(s, !!champion); WR.onSeasonEnd(s);
  let newLeagueId = s.leagueId;
  if (promoted) newLeagueId = `${lg.gender}-${lg.country}-${lg.tier - 1}`;
  else if (relegated) newLeagueId = `${lg.gender}-${lg.country}-${lg.tier + 1}`;
  if (!world().leagues.some((l) => l.id === newLeagueId)) newLeagueId = s.leagueId;
  Board.settleSeason(s, rank); const awards = Awards.settle(s, rank); Legends.refresh(s); C.onSeasonEnd(s, { rank, champion, promoted, relegated }); Cups.grantRights(s); Cups.recordLeague(s, champion);
  try { const r = s.table[MY_ID]; FinR.sealSeason(s, { rank, teams: lg.teams, champion, played: r?.played || 0, won: r?.won || 0, drawn: r?.drawn || 0, lost: r?.lost || 0 }); } catch { /* rapor üretilemezse sezon sonu etkilenmez */ }
  return { awards, rank, champion, promoted, relegated, prize, newLeagueId };
}
export function startNextSeason(s: Save, sum: SeasonSummary) {
  s.leagueId = sum.newLeagueId; s.season++; s.clubsInLeague = []; try { FinR.carryOpen(s); } catch { /* */ }
  const expired = s.players.filter((p) => (p as any)._loanLeft == null && p.contract.seasonsLeft <= 1); // 34/64: süresi biten gerçekten ayrılır (1'de kilitlenmez)
  for (const p of expired) Career.onLeave(s, p); s.players = s.players.filter((p) => !expired.includes(p)); s.lineupIds = s.lineupIds.filter((id) => !expired.some((e) => e.id === id)); s.benchIds = s.benchIds.filter((id) => !expired.some((e) => e.id === id));
  for (const p of s.players) { p.age += 1; if ((p as any)._loanLeft == null) p.contract.seasonsLeft = p.contract.seasonsLeft - 1;
    if (p.age <= 24 && p.ovr < p.potential) { const k = (['pace', 'shortPass', 'finishing', 'defending', 'stamina'] as const)[p.age % 5]; p.attrs[k] = clamp(p.attrs[k] + 1, 1, 99); }
    if (p.age >= 31) { p.attrs.pace = clamp(p.attrs.pace - 1, 1, 99); p.attrs.stamina = clamp(p.attrs.stamina - 1, 1, 99); }
    refreshOvr(p); p.marketValue = marketValue(p.ovr, p.age, p.potential, p.contract.seasonsLeft, p.form); p.fitness = 100; }
  Contracts.rollover(s, expired); Academy.develop(s); Academy.intake(s); repairLineup(s);
  s.market = genMarket(s, ++s.marketSeed);
  startSeason(s);
  C.onSeasonStart(s); Board.onSeasonStart(s); National.onSeasonStart(s);
}

export function repairLineup(s: Save) {
  const f = getFormation(s.formationId);
  const avail = s.players.filter((p) => !(p as any)._loanedOut);
  const ids = new Set(avail.map((p) => p.id));
  const bad = s.lineupIds.length !== 11 || s.lineupIds.some((id) => !ids.has(id)) || new Set(s.lineupIds.map((id) => identityKey(avail.find((p) => p.id === id)))).size < 11;
  if (bad) { const pool = avail.filter(isAvailable); const xi = autoLineup(pool.length >= 11 ? pool : avail, f); s.lineupIds = xi.map((a) => a.player.id); s.benchIds = autoBench(pool, xi).map((p) => p.id); } /* yeterli uygun oyuncu yoksa sakat/cezalılarla 11 tamamlanır (kadro asla 11'in altına düşmez) */
  if (!bad) { const ids = enforceKeeper(avail, s.lineupIds, f.slots); if (ids !== s.lineupIds) { const out = s.lineupIds.filter((x) => !ids.includes(x)); s.lineupIds = ids; s.benchIds = [...out, ...s.benchIds].slice(0, 9); } /* V4.3.254: kalede kaleci, sahada saha oyuncusu */ }
  if (!bad) s.benchIds = identityGuard(s, s.lineupIds, s.benchIds.filter((id) => ids.has(id) && !s.lineupIds.includes(id))).benchIds;
}
export function autoPick(s: Save) {
  const f = getFormation(s.formationId);
  const pool = s.players.filter(isAvailable);
  const xi = autoLineup(pool.length >= 11 ? pool : s.players, f);
  s.lineupIds = xi.map((a) => a.player.id); s.benchIds = autoBench(pool, xi).map((p) => p.id);
}
export const unlockedFormations = (s: Save) => FORMATIONS.filter((f) => f.unlockLevel <= s.managerLevel);

// ---- Antrenman ----
export function trainPlayer(s: Save, playerId: string, tid: TrainingId, opt: { free?: boolean; qMul?: number; cost?: number } = {}): { ok: boolean; err?: string; gained?: string[]; injured?: boolean } {
  const t = getTraining(tid); const p = s.players.find((x) => x.id === playerId);
  if (!p) return { ok: false, err: 'none' };
  const price = opt.cost ?? t.cost; if (!opt.free && s.money < price) return { ok: false, err: 'common.insufficient' };
  const q = (2 + (s.staff.fitness || 0) * 0.08 + (s.facilities.training || 0) * 0.1) * (opt.qMul || 1);
  const rng = createRng(`tr:${s.stats.trained}:${p.id}:${s.round}`);
  if (!opt.free) C.book(s, { cat: 'training', amt: -price }); s.stats.trained++;
  if (t.team) { s.chemistry = clamp(s.chemistry + (t.chemistry || 0), 0, 100); s.tactical = clamp(s.tactical + (t.tactical || 0), 0, 100); for (const x of s.players) x.fitness = clamp(x.fitness - t.fitnessCost / 2, 0, 100); addXp(s, 6); return { ok: true, gained: [] }; }
  const r = applyTraining(p, t, q, () => rng.next());
  if (t.recovery) p.fitness = clamp(p.fitness + 30, 0, 100);
  if (t.temp) s.boosts[t.temp.kind] = Math.max(s.boosts[t.temp.kind], t.temp.matches);
  addXp(s, 3);
  p.marketValue = marketValue(p.ovr, p.age, p.potential, p.contract.seasonsLeft, p.form);
  return { ok: true, gained: Object.keys(r.gained), injured: r.injured };
}
/** Toplu antrenman: seçilen antrenman uygun oyunculara uygulanır; toplam ücret önceden hesaplanır ve oyuncu başına düşülür. */
export function squadTrainTargets(s: Save, tid: TrainingId) { const t = getTraining(tid); if (t.team) return []; return s.players.filter((p) => !p.injury && (tid !== 'gkReflex' || p.position === 'GK')); }
/** Toplu antrenman indirimi: 11+ oyuncuda %10, 18+ oyuncuda %20 (oyuncu başına birim fiyat düşer). */
export const bulkDiscount = (n: number) => (n >= 18 ? 0.2 : n >= 11 ? 0.1 : 0);
export const squadUnitCost = (s: Save, tid: TrainingId) => Math.round(getTraining(tid).cost * (1 - bulkDiscount(squadTrainTargets(s, tid).length)));
export const squadTrainCost = (s: Save, tid: TrainingId) => (getTraining(tid).team ? getTraining(tid).cost : squadUnitCost(s, tid) * squadTrainTargets(s, tid).length);
export function trainSquad(s: Save, tid: TrainingId): { ok: boolean; err?: string; n?: number; paid?: number; gained?: number; injured?: number } {
  const t = getTraining(tid); const targets = t.team ? [s.players[0]] : squadTrainTargets(s, tid); if (!targets.length || !targets[0]) return { ok: false, err: 'none' };
  const total = squadTrainCost(s, tid); if (s.money < total) return { ok: false, err: 'common.insufficient' };
  const m0 = s.money; let gained = 0, injured = 0, n = 0;
  const unit = t.team ? undefined : squadUnitCost(s, tid); for (const p of targets) { const r = trainPlayer(s, p.id, tid, { cost: unit }); if (!r.ok) break; n++; gained += r.gained?.length || 0; if (r.injured) injured++; }
  return { ok: n > 0, n, paid: m0 - s.money, gained, injured };
}
/** Otomatik maç: sezon başladıysa her MATCH_INTERVAL_MS'de bir sıradaki maç mevcut diziliş/taktikle otomatik oynanır.
 *  Uygulama kapalı/arka plandayken geçen süre, uygulama açılınca (en çok 8 maç) telafi edilir. Gerçek arka plan servisi (FCM/WorkManager) cihaz testi gerektirir. */
export { MATCH_INTERVAL_MS } from './club';
/** Oyun içi TARİH oyundayken gerçek zamanla ilerler (5/10 dk ≈ bir maç haftası; kapalıyken 3 saat ≈ bir hafta). Elle oynayanda maç gününde durur, maçı kullanıcı oynar. Otomatik modda ilerler (gerçek zamanla: maç aralığı/7 = bir oyun günü); maç günü gelince lig maçı oynanır, aradaki günler takvim kurallarıyla (iş, basın, transfer dönemi, sözleşme) işlenir. */
/** Uygulama kabuğu canlı maç servisini bağladığında true olur (testlerde/Node'da kapalı: anlık hesap). */
export const LIVE_HOOK = { enabled: false };
/** V3/17: kullanıcının bekleyen en yakın maç günü. Lig bittiyse yalnız ileri tarihli (bayat olmayan) kupa maçları sayılır. */
export const pendingUserDay = (s: Save): number | undefined => (seasonOver(s) ? Cal.nextCupDay(s, Cal.calRead(s).day) : Cal.nextUserDay(s));
export function autoCalendarTick(s: Save, now = Date.now(), maxMatches = 8, play = true): number {
  if ((play && !TD.fastMode(s)) || s.seasonStarted === false || pendingUserDay(s) === undefined) return 0;
  const a = s as any; const st = (a.calTick ||= { at: now }); const last: number = st.seen ?? st.at; const prevProg: number = st.prog ?? 0;
  if (now < last) { st.seen = now; return 0; } /* geriye alınmış saat: kredi yok, ileri alınırsa yalnız yeni süre sayılır */
  st.seen = now; if (LIVE.id) return 0; /* canlı maç sürerken tarih beklemez; o süre kredilenmez */
  const f = CT.dayOpenMin / CT.dayClosedMin; const dayFg = TD.fgDayMs(s);
  const fg = CK.fgCredit(last, now, f, CK.takeCold()); CK.dev({ at: now, src: 'cal', realMs: now - last, fgMs: fg, note: `vis=${TD.isVisible()}` });
  st.prog = prevProg + fg; let days = Math.floor(st.prog / dayFg); if (days > 0) st.prog -= days * dayFg; st.at = now - st.prog; /* kalan süre kaybolmaz */
  if (days > 7 * maxMatches + 7) { st.prog += (days - (7 * maxMatches + 7)) * dayFg; days = 7 * maxMatches + 7; } /* işlem paketi sınırlı; fazlası sonraki turda */ if (days <= 0) { /* maç gününe gelinmişse (gün uzunluğu artık dakikalar) maç bir sonraki gün sınırını beklemeden oynanır */ if (!play) return 0; const nf = myFixture(s); if (!nf || S_matchDay(nf.round) > Cal.calRead(s).day) return 0; days = 1; } let n = 0;
  while (days > 0 && pendingUserDay(s) !== undefined && !LIVE.id) {
    const r = Cal.advanceDay(s);
    if (r.ok) { days--; continue; }
    if (r.reason !== 'match_due' || !play) break;
    const nu = nextUserMatch(s); if (nu && nu.comp === 'cup') { /* V3/11: en yakın maç kupa maçı; lig maçı sırayı atlayamaz */ const cf = Cups.findFix(s, nu.fixtureId)!.f; C.ensureSales(s, now); C.tickCombine(s, now); C.beginMatch(s, cf); Tpl.beforeMatch(s, cf.home === MY_ID ? 'home' : 'away'); repairLineup(s); TD.prepare(s, cf as any); if (days <= 1 && play && LIVE_HOOK.enabled) { (s as any).liveReq = cf.id; break; } /* V3/12: uygulama açıkken kupa maçı da canlı akışta */ if (Cups.playMine(s, nu.editionId!, { auto: true, force: true }).ok) { n++; days--; if (!TD.fastMode(s) || n >= maxMatches) break; continue; } break; }
    const f = myFixture(s); if (!f) break; C.ensureSales(s, now); C.tickCombine(s, now); C.beginMatch(s, f); Tpl.beforeMatch(s, f.home === MY_ID ? 'home' : 'away'); repairLineup(s); TD.prepare(s, f);
    /* Uygulama açıkken/yeni gelen maç GERÇEK akışta (5/10 dk) oynanır; yalnız zamanı çoktan geçmiş (çevrimdışı telafi) maçlar anında hesaplanır. Her turda en çok bir canlı maç; birden fazla gün birikmişse önceki maçlar kronolojik telafi edilir. */
    if (days <= 1 && play && LIVE_HOOK.enabled) { (s as any).liveReq = f.id; break; }
    finishMyMatch(s, f, simulateMatch(matchConfig(s, f))); n++; days--; if (!TD.fastMode(s) || n >= maxMatches) break;
  }
  return n;
}
/** Sonraki maça kalan OYUN süresi (gün/saat) ve tahmini gerçek süre. Tarih gerçek zamanla aktığı için gün içi kesir calTick'ten hesaplanır. */
export function etaTxt(s: Save, now = Date.now()): string { const e = nextMatchEta(s, now); const tr = s.lang !== 'en'; if (!e) return '—'; if (e.days === 0 && e.hours === 0 && e.md <= e.today) return tr ? 'bugün maç günü' : 'match day'; return tr ? `${e.days} gün ${e.hours} sa` : `${e.days}d ${e.hours}h`; }
export function nextMatchEta(s: Save, now = Date.now()): { days: number; hours: number; realMs: number; day: number; md: number; today: number; frac: number } | null {
  const nd = pendingUserDay(s); if (nd === undefined) return null; const c = Cal.calRead(s); const md = nd; const left0 = md - c.day; if (left0 <= 0) return { days: 0, hours: 0, realMs: 0, day: c.day, md, today: c.day, frac: 1 };
  const dayMs = TD.fgDayMs(s); const st = (s as any).calTick; const flowing = s.seasonStarted !== false && (TD.fastMode(s) || TD.isVisible()); const base = st ? (st.prog ?? 0) + (now - (st.seen ?? st.at)) * (st.prog === undefined && st.seen === undefined ? 1 : 1) : 0; const frac = flowing && st ? Math.max(0, Math.min(0.999, base / dayMs)) : 0; const exact = Math.max(0, left0 - frac);
  return { days: Math.floor(exact), hours: Math.floor((exact - Math.floor(exact)) * 24), realMs: exact * TD.intervalMs(s) / 7, day: c.day, md, today: c.day, frac };
}
/** Ödüllü reklam sonrası: maça kalan GERÇEK süre %pct azalır (takvim kesri + otomatik maç zamanı birlikte). Teknik ekip bunu ÇAĞIRMAZ. */
export function speedUpMatch(s: Save, now = Date.now(), pct = CT.adReducePct): { before: number; after: number } {
  const e = nextMatchEta(s, now); if (!e || e.realMs <= 0 || s.seasonStarted === false) return { before: 0, after: 0 }; const st = ((s as any).calTick ||= { at: now }); const cut = Math.round(e.realMs * pct / 100); st.prog = (st.prog ?? 0) + cut; st.seen = now; if (s.nextMatchAt) s.nextMatchAt = now + Math.round(Math.max(0, (s.nextMatchAt as number) - now) * (1 - pct / 100)); autoCalendarTick(s, now, 8, false); return { before: e.realMs, after: e.realMs - cut };
}
/** Test yardımcısı: görünür bir maç haftası (ms). */
export const TD_intervalProbe = (s: Save) => TD.intervalMs(s);
export function autoPlayDue(s: Save, now = Date.now(), max = 8): number {
  if (TD.fastMode(s)) return autoCalendarTick(s, now, max);
  if (s.seasonStarted === false || seasonOver(s)) return 0;
  if (LIVE.id) return 0; // canlı maç sürerken otomatik ikinci maç oynanmaz
  if (!s.nextMatchAt) { s.nextMatchAt = now + C.MATCH_INTERVAL_MS; return 0; }
  let n = 0;
  while (n < max && now >= (s.nextMatchAt as number) && !seasonOver(s)) {
    const f = myFixture(s); if (!f) break;
    const due: number = s.nextMatchAt!; C.ensureSales(s, due); C.tickCombine(s, due); C.beginMatch(s, f); Tpl.beforeMatch(s, f.home === MY_ID ? 'home' : 'away'); repairLineup(s); TD.prepare(s, f); finishMyMatch(s, f, simulateMatch(matchConfig(s, f))); s.nextMatchAt = due + C.MATCH_INTERVAL_MS; n++;
  }
  if (n === max && now >= (s.nextMatchAt as number)) s.nextMatchAt = now + C.MATCH_INTERVAL_MS;
  return n;
}
/** Yıldız yükseltme GERÇEKTEN maç gücünü artırır: her yıldız tüm özelliklere +2 (en çok 99). */
export const STAR_ATTR_GAIN = 2;
TD.hooks.coach = (s) => { if (Coach.autoStage(s) >= 3) autoSetup(s); };
TD.hooks.prime = (s, cap) => { const t = Prep.PRIME_TIERS.filter((x) => x.amt > 0 && x.amt <= cap && x.amt <= s.money * 0.2).pop(); if (t) Prep.setPrime(s, Prep.PRIME_TIERS.indexOf(t), true); };
TD.hooks.autoPick = (s) => autoPick(s); TD.hooks.repair = (s) => repairLineup(s); TD.hooks.rank = (s) => myRank(s);
Loans.hooks.autoPick = (s) => autoPick(s); Loans.hooks.live = () => !!LIVE.id;
export function starUp(s: Save, id: string) {
  const p = s.players.find((x) => x.id === id); if (!p || (p as any)._loanId) return false;
  const c = canStarUp(p); if (!c.ok) return false;
  p.stars++; p.devPoints = Math.max(0, p.devPoints - p.stars + 1); for (const k of Object.keys(p.attrs) as (keyof Player['attrs'])[]) (p.attrs as any)[k] = Math.min(99, (p.attrs as any)[k] + STAR_ATTR_GAIN); refreshOvr(p); Goals.bump(s, 'stat'); return true;
}

// ---- Transfer ----
export function buyPrice(p: Player) { return p.marketValue; }
export function buy(s: Save, id: string): { ok: boolean; err?: string } {
  const p = s.market.find((x) => x.id === id); if (!p) return { ok: false, err: 'common.error' };
  const price = buyPrice(p);
  { const own0 = (p as any)._seller !== undefined ? (p as any)._seller : WM.ownerOf(s, id); const g = TW.gate(s, own0 === null ? 'free' : 'buy', id); if (!g.ok) return g; } // 57/64
  if (s.money < price) return { ok: false, err: 'transfer.noMoney' };
  { const g = Bank.transferGate(s, price); if (!g.ok) return g; } // 55/64: aşırı borçta transfer kısıtı
  if (s.players.length >= CARD_STORE_MAX) return { ok: false, err: 'transfer.squadFull' };
  { const own = (p as any)._seller !== undefined ? (p as any)._seller : WM.ownerOf(s, id); const cl = WM.claim(s, id, own === undefined ? null : own, MY_ID, { fee: price, kind: 'buy' }); if (!cl.ok) { s.market = s.market.filter((x) => x.id !== id); return { ok: false, err: cl.err === 'player_moved' ? 'transfer.moved' : 'transfer.unknown' }; } } // CAS: tek kazanan
  if ((p as any)._seller === null) TW.noteFree(s);
  s.money -= price; s.market = s.market.filter((x) => x.id !== id);
  C.onBuyPlayer(s, p, price);
  s.players.push({ ...p, fitness: 100, _src: 'normal_transfer', contract: { ...p.contract, salary: weeklySalary(p.marketValue) } } as Player);
  s.purchases[p.id] = { cost: price, value: p.marketValue }; s.stats.bought++; s.chemistry = clamp(s.chemistry - 1, 0, 100);
  addXp(s, 5); repairLineup(s); Press.onBuy(s, p); return { ok: true };
}
export function salePrice(s: Save, p: Player): number {
  if (p.id.startsWith('AR-')) return 0; // V4.3.121: hesaba bağlı reklam ödülü kartı satılamaz; yalnız serbest bırakılır (ödül yok)
  const rec = s.purchases[p.id];
  if (!rec) return p.marketValue; // akademi / başlangıç kadrosu: piyasa değeri
  return Math.min(p.marketValue, maxSalePrice(rec.cost, p.marketValue, rec.value));
}
export function sell(s: Save, id: string): { ok: boolean; err?: string; net?: number } {
  const p = s.players.find((x) => x.id === id); if (!p) return { ok: false, err: 'common.error' };
  { const g = TW.gate(s, 'sell'); if (!g.ok) return g; } // 57/64
  if (GmS.isListed(s, id)) return { ok: false, err: 'transfer.listedLocked' }; // V4.3.44: ilan aktifken sistemce satılamaz
  if ((p as any)._loanLeft != null) return { ok: false, err: 'transfer.cantSellLoaned' };
  if (s.players.length <= 16) return { ok: false, err: 'transfer.squadFull' };
  if (p.id.startsWith('AR-')) { s.players = s.players.filter((x) => x.id !== id); delete s.purchases[id]; repairLineup(s); return { ok: true, net: 0 }; } // serbest bırakma: Altın/devredilebilir ödül yok
  const price = salePrice(s, p), tax = transferTax(price);
  WM.sellTo(s, id, price); s.money += price - tax; s.players = s.players.filter((x) => x.id !== id); delete s.purchases[id]; repairLineup(s);
  C.onSellPlayer(s, p, price - tax, tax);
  return { ok: true, net: price - tax };
}
export function loanIn(s: Save, id: string, term: LoanTerm): { ok: boolean; err?: string } {
  const p = s.market.find((x) => x.id === id); if (!p) return { ok: false, err: 'common.error' };
  { const own0 = (p as any)._seller !== undefined ? (p as any)._seller : WM.ownerOf(s, id); const g = TW.gate(s, own0 === null ? 'free' : 'loan', id); if (!g.ok) return g; } // 57/64
  const fee = loanFee(p.marketValue, term); if (s.money < fee) return { ok: false, err: 'transfer.noMoney' };
  const own = (p as any)._seller !== undefined ? (p as any)._seller : (WM.ownerOf(s, id) ?? null); const cl = WM.claim(s, id, own, MY_ID, { fee, kind: 'loan' }); if (!cl.ok) { s.market = s.market.filter((x) => x.id !== id); return { ok: false, err: 'transfer.moved' }; }
  s.money -= fee; C.note(s, { cat: 'loans', amt: -fee }); s.market = s.market.filter((x) => x.id !== id);
  const lp: any = { ...p, fitness: 100 }; lp._loanFrom = own; lp._loanLeft = LOAN_MATCHES[String(term)]; s.players.push(lp); repairLineup(s); return { ok: true };
}

export const stadiumUpgradeCostOf = (s: Save) => stadiumUpgradeCost(s.stadiumStage);
export function upgradeStadium(s: Save): { ok: boolean; err?: string } {
  const c = stadiumUpgradeCost(s.stadiumStage); if (s.money < c) return { ok: false, err: 'transfer.noMoney' };
  C.book(s, { cat: 'upgrades', amt: -c, note: 'stadium' }); if (s.stad) s.stad.invested += c; s.stadiumStage++; /* stad yoksa ensureStad klasik geçmişten hesaplar */ if (s.stadiumStage <= STADIUM_STAGES.length - 1) addXp(s, 15); C.onStadiumUp(s); return { ok: true };
}
/** 26/64 personel: s.staff[rol] = o roldeki personelin yıldızı (mevcut etkiler bu değeri okur); maaş ve sözleşme crew listesindedir. */
export interface StaffMember { id: string; role: string; name: string; age: number; exp: number; stars: number; salary: number; seasonsLeft: number; portrait: number; hiredSeason: number }
export const staffSalary = (stars: number, exp: number) => Math.round(150 * stars * (1 + Math.min(10, Math.max(0, exp)) * 0.02));
export function crewOf(s: Save): StaffMember[] {
  if (!s.crew) { s.crew = []; for (const [role, lv] of Object.entries(s.staff || {})) if (lv > 0) s.crew.push({ id: `mig-${role}`, role, name: '', age: 40, exp: 0, stars: lv, salary: lv * 150, seasonsLeft: 2, portrait: 0, hiredSeason: s.season }); }
  return s.crew;
}
/** Sezon sonu: deneyim +1, sözleşme −1; biten personel ayrılır (rolün yıldızı 0'a düşer). Ayrılanları döner. */
export function expireCrew(s: Save): StaffMember[] {
  const crew = crewOf(s); const gone: StaffMember[] = []; for (const m of crew) { m.exp++; m.seasonsLeft--; m.salary = staffSalary(m.stars, m.exp); if (m.seasonsLeft <= 0) gone.push(m); }
  s.crew = crew.filter((m) => !gone.includes(m)); for (const m of gone) if (!s.crew.some((x) => x.role === m.role)) s.staff[m.role] = 0; return gone;
}
export const crewWages = (s: Save) => crewOf(s).reduce((a, m) => a + m.salary, 0);
export const STAFF_ROLES = ['assistant', 'attack', 'defense', 'keeper', 'fitness', 'youth', 'scout', 'doctor', 'physio', 'psych', 'analyst', 'director'] as const;
export const FACILITIES = ['training', 'academy', 'medical', 'rehab', 'gym', 'housing', 'analysis', 'scout', 'shop', 'hq', 'press', 'fan'] as const;
export const staffCost = (lvl: number) => 8000 * Math.pow(2.2, lvl);
export function hireStaff(s: Save, role: string) {
  const crew = crewOf(s); const l = s.staff[role] || 0; if (l >= 5) return false; const c = staffCost(l); if (s.money < c) return false; C.book(s, { cat: 'staff', amt: -c, note: role }); s.staff[role] = l + 1; const m = crew.find((x) => x.role === role); if (m) { m.stars = l + 1; m.salary = staffSalary(m.stars, m.exp); } else crew.push({ id: `mig-${role}-${s.season}`, role, name: '', age: 40, exp: 0, stars: l + 1, salary: (l + 1) * 150, seasonsLeft: 2, portrait: 0, hiredSeason: s.season }); return true;
}
export function upgradeFacility(s: Save, f: string) {
  const l = s.facilities[f] || 0; if (l >= 10) return false; const c = Math.round(20000 * Math.pow(1.9, l)); if (s.money < c) return false; C.book(s, { cat: 'upgrades', amt: -c, note: f }); s.facilities[f] = l + 1; return true;
}

/** Geriye dönük düzeltme: satın alma kaydı (`purchases`) olan ama kaynağı (`_src`) boş oyunculara 'normal_transfer' atanır.
 *  Yalnız boş alan doldurulur; mevcut `_src`, kiralık ve diğer veriler değişmez. Başlangıç/otomatik doldurma oyuncuları (satın alma kaydı yok) etkilenmez. */
export function backfillPurchaseSrc(s: Save): number { let n = 0; const pu = (s.purchases || {}) as Record<string, unknown>; for (const p of s.players || []) { const a = p as any; if (!a._src && pu[p.id] && !a._loanId && a._loanLeft == null) { a._src = 'normal_transfer'; n++; } } return n; }
export function load(): Save | null {
  try {
    SG.init(); const r = SG.read(); if (!r) return null; const sv = JSON.parse(r.json) as Save;
    try { backfillPurchaseSrc(sv); } catch { /* */ }
    try { C.ensureEco(sv); C.ensureSales(sv); } catch { /* göç başarısızsa eski kayıt aynen açılır */ }
    if (r.from === 'legacy') SG.write(r.json, { force: true }); // eski düz kayıt zarfa taşınır (migration), eski anahtar yedek olarak kalır
    return sv;
  } catch { return null; }
}
/** Atomik + sağlama toplamlı yazım. Hata sessiz değil: SG.status ve dönüş değeri. */
export function persist(s: Save, force = false): { ok: boolean; error?: string } { try { return SG.write(JSON.stringify(s), { force }); } catch (e: any) { return { ok: false, error: String(e?.message || e) }; } }
export function wipe() { try { SG.wipeAll(); } catch { /* */ } try { Rp.wipeAll(); } catch { /* */ } }
export { COUNTRIES };

// ---- Takip listesi, teklifler, yetenek öğretme, bildirimler ----
export const isLoanListing = (p: Player) => hashString(p.id) % 4 === 0;
export function toggleWatch(s: Save, id: string) { Watch.toggle(s, id); } // 59/64: kimlik bazlı kalıcı takip + fiyat anlık görüntüsü
export function genOffers(s: Save) {
  const rng = createRng(`offers:${s.season}:${s.round}:${s.username}`);
  const cand = s.players.filter((p) => p.ovr >= 52 && (p as any)._loanLeft == null);
  const out: Offer[] = [];
  for (let i = 0; i < Math.min(2, cand.length); i++) {
    const p = rng.pick(cand); if (out.some((o) => o.playerId === p.id)) continue;
    const clubs = world().clubs.filter((c) => c.gender === s.club.gender); const c = rng.pick(clubs);
    out.push({ id: `O${s.round}-${p.id}`, playerId: p.id, club: c.name, price: Math.round(salePrice(s, p) * rng.float(0.85, 1)) }); // satış üst sınırını aşmaz
  }
  s.offers = out; TW.stampOffers(s); // 57/64: yalnız açık dönemde, son tarihli
}
export function acceptOffer(s: Save, id: string): { ok: boolean; err?: string; net?: number } {
  const o = (s.offers || []).find((x) => x.id === id); if (!o) return { ok: false, err: 'common.error' };
  const p = s.players.find((x) => x.id === o.playerId); if (!p) { s.offers = (s.offers || []).filter((x) => x.id !== id); return { ok: false, err: 'common.error' }; }
  if (GmS.isListed(s, p.id)) return { ok: false, err: 'transfer.listedLocked' };
  { const g = TW.gate(s, 'offer'); if (!g.ok) return g; if (TW.expired(s, o)) { s.offers = (s.offers || []).filter((x) => x.id !== id); return { ok: false, err: 'transfer.offerExpired' }; } } // 57/64
  if (s.players.length <= 16) return { ok: false, err: 'transfer.squadFull' };
  WM.sellTo(s, p.id, o.price); const tax = transferTax(o.price); s.money += o.price - tax; C.onSellPlayer(s, p, o.price - tax); s.players = s.players.filter((x) => x.id !== p.id); delete s.purchases[p.id]; s.offers = (s.offers || []).filter((x) => x.playerId !== p.id); repairLineup(s);
  return { ok: true, net: o.price - tax };
}
export const declineOffer = (s: Save, id: string) => { s.offers = (s.offers || []).filter((x) => x.id !== id); };
export const SKILL_MAX = 3;
export function skillCost(tier: number) { return 20000 * Math.pow(tier + 1, 2); }
export function teachSkill(s: Save, playerId: string, skillId: SkillId): { ok: boolean; err?: string; tier?: number } {
  const p = s.players.find((x) => x.id === playerId); if (!p) return { ok: false, err: 'common.error' };
  const allowed = p.position === 'GK' ? SKILL_FOR_GK : SKILL_FOR_FIELD; if (!allowed.includes(skillId)) return { ok: false, err: 'common.error' };
  const have = p.skills.find((k) => k.id === skillId);
  if (!have && p.skills.length >= SKILL_MAX) return { ok: false, err: 'skills.max' };
  if (have && have.tier >= 4) return { ok: false, err: 'skills.maxTier' };
  const tier = (have ? have.tier : 0) + 1; const cost = skillCost(tier);
  if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  s.money -= cost; if (have) have.tier = tier as any; else p.skills.push({ id: skillId, tier: 1 } as any);
  addXp(s, 8); return { ok: true, tier };
}
export interface Notif { icon: string; key: string; p?: Record<string, string | number>; go?: string; params?: Record<string, any>; sig?: string; seen?: boolean; /** Oyuncunun yapabileceği bir işlem yok: yalnız bilgi */ info?: boolean }
export function notifications(s: Save): Notif[] {
  const out: Notif[] = [];
  const injL = s.players.filter((p) => p.injury), inj = injL.length; if (inj) out.push({ icon: 'injury', key: 'notif.injured', p: { n: inj }, go: 'health', params: inj === 1 ? { pid: injL[0].id } : undefined /* V4.3.258: doğrudan tedavi ekranı */, info: !injL.some(IR.canTreat) });
  const susL = s.players.filter((p) => p.suspension > 0), sus = susL.length; if (sus) out.push({ icon: 'redcard', key: 'notif.suspended', p: { n: sus }, go: sus === 1 ? 'roster' : 'team', params: sus === 1 ? { pid: susL[0].id } : undefined });
  const ret = s.players.filter((p) => p.suspension === 1).length; if (ret) out.push({ icon: 'redcard', key: 'notif.discReturn', p: { n: ret }, go: 'discipline' });
  if (s.offers?.length) out.push({ icon: 'swap', key: 'notif.offers', p: { n: s.offers.length }, go: 'gmarket' });
  const dev = s.players.filter((p) => canStarUp(p).ok).length; if (dev) out.push({ icon: 'star', key: 'notif.starReady', p: { n: dev }, go: 'development' });
  const f = myFixture(s); if (f) { const oid = f.home === MY_ID ? f.away : f.home; out.push({ icon: 'ball', key: 'notif.match', p: { opp: clubDef(s, oid)?.name || oid, round: f.round, ha: f.home === MY_ID ? 'İç saha' : 'Deplasman', left: etaTxt(s) }, go: 'matches', sig: `match:${f.id}` }); }
  if (seasonOver(s)) out.push({ icon: 'trophy', key: 'notif.seasonEnd', go: 'seasonEnd' });
  { const un = C.ensureEco(s).news.filter((n) => !n.read).length; if (un) out.push({ icon: 'bell', key: 'notif.newsUnread', p: { n: un }, go: 'news', sig: `news:${un}` }); }
  { const nw = WR.wOf(s).reqs.filter((r) => r.status === 'open'); if (nw.length) out.push({ icon: 'handshake', key: 'notif.wageReq', p: { n: nw.length, name: s.players.find((x) => x.id === nw[0].pid)?.name || '' }, go: 'wageReq', sig: `wr:${nw.map((r) => r.id).join()}` }); }
  { const w = CF.warnInfo(s); if (w) out.push({ icon: 'handshake', key: 'notif.contractWarn', p: { n: w.list.length, names: w.list.slice(0, 3).map((p) => p.name).join(', '), days: w.m }, go: 'contracts', params: w.list.length === 1 ? { pid: w.list[0].id } : undefined, sig: `cw:${s.season}:${w.m}` }); }
  { const T = TD.tdRead(s); if (TD.fastMode(s)) { const nf = myFixture(s); if (nf) out.push({ icon: 'clock', key: 'notif.autoNext', p: { opp: clubDef(s, nf.home === MY_ID ? nf.away : nf.home)?.name || '', date: Cal.dateStr(s, S_matchDay(nf.round), s.lang === 'en' ? 'en' : 'tr'), round: nf.round, left: etaTxt(s) }, go: 'autotd', sig: `autoNext:${nf.id}` }); if (T.last) out.push({ icon: 'ball', key: 'notif.autoLast', p: { opp: T.last.opp, sc: T.last.home ? `${T.last.hg}-${T.last.ag}` : `${T.last.ag}-${T.last.hg}` }, go: 'matches', sig: `autoLast:${T.played}` }); } }
  if (Away.unreadCount(s) > 0) out.push({ icon: 'clock', key: 'notif.away', go: 'away' });
  if (Press.openQuestion(s)) out.push({ icon: 'press', key: 'notif.pressOpen', go: 'press' });
  if (Cups.dueCupFixtures(s).length) out.push({ icon: 'trophy', key: 'notif.cupDue', go: 'cups' });
  const off = C.ensureEco(s).notifOff || {}; for (const n of C.clubNotifs(s)) if (!off[n.type]) out.push({ icon: n.icon, key: n.key, p: n.p, go: n.go });
  const seen = ((s as any).notifSeen || {}) as Record<string, number>;
  for (const n of out) { n.sig ||= `${n.key}:${JSON.stringify(n.p || {})}`; n.seen = !!seen[n.sig]; }
  return out.sort((a, b) => Number(!!a.seen) - Number(!!b.seen));
}
/** Bildirim açılınca/okununca "görüldü" işaretlenir; içerik (sayı, maç) değişince yeniden yeni sayılır. */
export function markNotifSeen(s: Save, sig?: string) { const a = s as any; a.notifSeen ||= {}; if (sig) a.notifSeen[sig] = s.round; else for (const n of notifications(s)) a.notifSeen[n.sig!] = s.round; const ks = Object.keys(a.notifSeen); if (ks.length > 200) for (const k of ks.slice(0, 100)) delete a.notifSeen[k]; }
export const unseenNotifs = (s: Save) => notifications(s).filter((n) => !n.seen).length;

export const SQUAD_CAP = 40;
/** Otomatik Kur: açık dizilişler içinde en yüksek takım gücünü veren dizilişi ve ilk 11'i seçer. */
export function autoSetup(s: Save) {
  const pool = s.players.filter((p) => isAvailable(p) && !(p as any)._loanedOut);
  let best: { id: string; xi: ReturnType<typeof autoLineup>; v: number } | null = null;
  for (const f of unlockedFormations(s)) {
    const xi = autoLineup(pool.length >= 11 ? pool : s.players, f);
    const v = teamStrength(xi, autoBench(pool, xi), { chemistry: s.chemistry, morale: s.morale, tactical: s.tactical }).effective;
    if (!best || v > best.v) best = { id: f.id, xi, v };
  }
  if (best) { s.formationId = best.id; s.lineupIds = best.xi.map((a) => a.player.id); s.benchIds = autoBench(pool, best.xi).map((p) => p.id); }
}
/** V4.3.128: +1 sezon uzatma bedeli = 1 yıllık sözleşme fiyat tablosu (contractFee) × formül maaşı; eski şişkin maaşın 10 katı alınmaz, imzalı maaş değişmez. */
export const extendCost = (s: Save, p: { contract: { salary: number }; marketValue: number }) => S_contractFee(Math.min(p.contract.salary, weeklySalary(p.marketValue) * 1.3), 1);
export function extendContract(s: Save, id: string): { ok: boolean; err?: string } {
  const p = s.players.find((x) => x.id === id); if (!p) return { ok: false, err: 'common.error' };
  if (p.contract.seasonsLeft >= 5) return { ok: false, err: 'detail.contractMax' };
  const cost = extendCost(s, p); if (s.money < cost) return { ok: false, err: 'transfer.noMoney' };
  C.book(s, { cat: 'contracts', amt: -cost, key: `extend:${id}:${s.season}:${s.round}:${p.contract.seasonsLeft}`, note: 'extend' }); p.contract.seasonsLeft++; C.onExtend(s, p); return { ok: true };
}
/** Kadroya ekle: oyuncuyu, kendi mevkisine en uygun yuvadaki en zayıf oyuncunun yerine ilk 11'e koyar. */
export function addToXI(s: Save, id: string): boolean {
  const p = s.players.find((x) => x.id === id); if (!p || s.lineupIds.includes(id)) return false;
  if (s.lineupIds.some((x) => { const q = s.players.find((y) => y.id === x); return !!q && identityKey(q) === identityKey(p); })) return false; /* aynı futbolcunun ikinci kartı ilk 11'e giremez */
  const f = getFormation(s.formationId); let bi = -1, bv = 1e9;
  f.slots.forEach((sl, i) => { const cur = s.players.find((x) => x.id === s.lineupIds[i]); const gain = ovrAt(p, sl.pos) - (cur ? ovrAt(cur, sl.pos) : 0); const fit = sl.pos === p.position ? -50 : 0; if (gain + fit < bv && (p.position === 'GK') === (sl.pos === 'GK')) { bv = gain + fit; bi = i; } });
  if (bi < 0) return false;
  const out = s.lineupIds[bi]; s.lineupIds[bi] = id; s.benchIds = [out, ...s.benchIds.filter((x) => x !== id && x !== out)].slice(0, 9); return true;
}
