// V4.3.260 — Online Arena istemci katmanı. Dereceli / dostluk / senaryo maçları SUNUCUDA oynanır (warNet oynatıcısı yeniden kullanılır);
// taktik antrenmanı ve altyapı maçları aynı motorla cihazda oynanır (ödül yok, çevrimdışı da çalışır). Ana kadro/takvim/ceza kayıtlarına yazılmaz.
import { create } from 'zustand';
import * as S from '@fi/shared';
import { MatchEngine, buildSetup, simulateMatch, type Frame, type MatchConfig, type MatchEvent, type MatchResult, type Side, type TeamSetup } from '@fi/match-engine';
import { api, getSess } from './online';
import { useStore } from './store';
import { getLang, t as tx } from '../i18n';
import { RemoteMatch } from './warNet';
import { syncWarSquad } from './warSquad';
import * as G from './state';
import * as C from './club';
import { APP_VERSION } from './version';

export const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export type ArenaTab = 'attack' | 'battles' | 'friendly' | 'training' | 'youth' | 'talent' | 'rank' | 'history';
/** Logo dosyaları kullanıcının özgün PNG'leridir; değiştirilmez. Her mod yalnız kendi logosuna bağlıdır. */
export const LOGO: Record<'arena' | ArenaTab, string> = { arena: './assets/arena/01_online_arena.png', attack: './assets/arena/02_atak_arenasi.png', battles: './assets/arena/03_taktik_savaslari.png', friendly: './assets/arena/04_dostluk_maclari.png', training: './assets/arena/05_taktik_antrenmani.png', youth: './assets/arena/06_altyapi_ligi.png', talent: './assets/arena/07_yetenek_avi.png', rank: './assets/arena/08_arena_siralamasi.png', history: './assets/arena/09_arena_mac_gecmisi.png' };
export const TABS: ArenaTab[] = ['attack', 'battles', 'friendly', 'training', 'youth', 'talent', 'rank', 'history'];
/** Hesap gerektiren (sunucudaki) modlar. */
export const NEEDS_NET = new Set<ArenaTab>(['attack', 'battles', 'friendly', 'rank', 'history']);
/** 'arena/attack' gibi bildirim/tanıtım yolu → ekran + sekme. */
export const splitRoute = (r: string): { screen: string; params?: any } => { const [a, b] = String(r || '').split('/'); return a === 'arena' && TABS.includes(b as ArenaTab) ? { screen: 'arena', params: { tab: b } } : { screen: a }; };

const ERR: Record<string, [string, string]> = {
  no_squad: ['Kadron henüz sunucuya ulaşmadı. Takımım ekranında ilk 11’ini tamamlayıp tekrar dene.', 'Your squad is not on the server yet. Complete your XI and try again.'], cooldown: ['Üst üste maçtan ayrıldığın için dereceli arama kısa süre kapalı.', 'Ranked search is paused briefly after repeated leaving.'], closed: ['Online Arena şu anda kapalı.', 'The Online Arena is closed right now.'], not_today: ['Bu senaryo bugün listede değil.', 'This scenario is not available today.'],
  busy: ['Zaten devam eden bir maçın var.', 'You already have a match in progress.'], opp_busy: ['Rakibin şu an başka maçta.', 'Your opponent is in another match.'], opp_no_squad: ['Rakibinin kadrosu henüz hazır değil.', "Your opponent's squad is not ready."], chal_daily: ['Bugünkü davet sınırına ulaştın.', 'Daily invite limit reached.'], chal_peer: ['Bu kişiye bugün çok davet gönderdin.', 'Too many invites to this player today.'], chal_expired: ['Davetin süresi doldu.', 'Invite expired.'], pending: ['Bu kişiyle bekleyen bir davet var.', 'An invite is already pending.'], no_previous_match: ['Rövanş için önce bir maç oynanmalı.', 'Play a match first for a rematch.'], not_friends: ['Yalnız arkadaşlarına ve klan üyelerine davet gönderebilirsin.', 'You can invite only friends and clanmates.'], blocked: ['Engel nedeniyle yapılamaz.', 'Blocked.'],
  ended: ['Maç bitti.', 'The match is over.'], noUses: ['Bu maçta kullanım hakkın kalmadı.', 'No uses left.'], stale: ['Komut sırası eskidi; tekrar dene.', 'Command out of order; try again.'], bad_time: ['Bağlantı gecikti; tekrar dene.', 'Connection lag; try again.'], rate_limited: ['Çok hızlı; tekrar dene.', 'Too fast; try again.'], not_found: ['Maç artık aktif değil.', 'The match is no longer active.'], not_allowed: ['Bu işlem arenada kullanılamaz.', 'Not available in the arena.'], network: ['Sunucuya ulaşılamadı, tekrar dene.', 'Server unreachable, try again.'], few_youth: ['En az 7 genç futbolcu gerekli.', 'At least 7 youths are required.'],
};
export const errText = (e?: string) => { if (e && /^tmo_(active|none|half)$/.test(e)) return tx(`arena.m.e.${e}`); const x = ERR[e || '']; return x ? L(x[0], x[1]) : L('İşlem yapılamadı, tekrar dene.', 'Could not complete, try again.'); };

// ---------- durum ----------
export interface ArenaSt { st: any | null; tags: string[]; intro: any | null; err: string }
export const useArena = create<ArenaSt>(() => ({ st: null, tags: [], intro: null, err: '' }));
let busyLoad = false;
export async function loadArena(): Promise<any | null> { if (busyLoad || !getSess()) return useArena.getState().st; busyLoad = true; try { const r = await api<any>('GET', '/api/arena/state', undefined, undefined, { timeoutMs: 8000 }); if (r.ok) { useArena.setState({ st: r.data, err: '' }); for (const x of r.data.rew || []) void claim(x.id); return r.data; } useArena.setState({ err: r.status === 0 ? 'network' : r.data?.error || 'network' }); return null; } finally { busyLoad = false; } }
export async function loadFeatures(): Promise<void> { if (!getSess()) return; const r = await api<any>('GET', `/api/features?v=${encodeURIComponent(APP_VERSION)}`, undefined, undefined, { timeoutMs: 8000 }); if (r.ok) useArena.setState({ tags: Array.isArray(r.data?.tags) ? r.data.tags : [], intro: r.data?.intro || null }); }
export const markFeature = (id: string) => { useArena.setState({ intro: null }); void api('POST', '/api/features/seen', { id, v: APP_VERSION }); };
export const isNew = (tags: string[], tab?: ArenaTab) => (tab ? tags.includes(`arena/${tab}`) : tags.some((t) => t === 'arena' || t.startsWith('arena/')));
const claiming = new Set<string>();
/** Sunucunun yazdığı ödül bir kez alınır; defterdeki anahtar aynı ödülün ikinci kez işlenmesini engeller. */
export async function claim(id: string): Promise<number> {
  if (claiming.has(id) || !useStore.getState().save) return 0; claiming.add(id);
  try { const r = await api<any>('POST', '/api/arena/claim', { id }); if (!r.ok || !(r.data?.gold > 0)) return 0; const ok = useStore.getState().mutate((s: G.Save) => C.book(s, { cat: 'other', amt: r.data.gold, key: `arena:${id}`, note: 'arena' } as any)); return ok ? r.data.gold : 0; } finally { claiming.delete(id); }
}
/** Sunucudaki maça girmeden önce güncel kadro gönderilir (güç ve doğrulama sunucuda). */
export async function ready(): Promise<boolean> { if (!getSess()) return false; await syncWarSquad(true).catch(() => null); return true; }

// ---------- sunucu maçı ----------
export interface ArenaInfo { id: string; mode: string; phase: S.Phase; sig: S.SignalId[]; oppForm: string; myForm: string; chg: number; oppAi: boolean; oppAway: boolean; back: boolean; seq: number; a?: any; b?: any; oppTac?: S.ShowTac; pw?: { me: S.Lines; opp: S.Lines }; /** yalnız yönetici hesabına gelir */ yz?: boolean; tmo?: { me: number; opp: number | null; max: number }; brk?: { kind: 'prep' | 'tmo'; until: number; mine: boolean; me: boolean; opp: boolean } | null; scn?: string; diff?: S.Diff; goal?: S.ScnGoal; startScore?: [number, number] }
export class ArenaMatch extends RemoteMatch {
  kind = 'net' as const; ar: ArenaInfo | null = null; end: any = null; /** maç sonu sıra ve lig */ rk: any = null; sides: any = null; private sq = 0;
  constructor(public id: string, onEv: (e: MatchEvent[]) => void, bump: () => void) { super({ warId: id, idx: 0 }, onEv, bump); }
  override get url() { return `/api/arena/m/${encodeURIComponent(this.id)}`; }
  override take(d: any) { if (d.arena) { this.ar = { ...(this.ar || {}), ...d.arena }; this.sq = Math.max(this.sq, d.arena.seq || 0); } if (d.end) this.end = d.end; if (d.rk) this.rk = d.rk; if (d.sides) this.sides = d.sides; super.take(d); this.side = d.side ?? this.side; if (d.live === false) { this.ready = true; if (d.end?.score) this.score = d.end.score; this.done = true; } }
  override async act(a: any) { this.sq++; return super.act({ ...a, seq: this.sq, n: this.n }); }
  get tactic(): S.Tactics | undefined { return this.side ? this.tactics[this.side] : undefined; }
}

// ---------- cihazdaki maç (antrenman / altyapı) ----------
export class LocalMatch {
  kind: 'training' | 'youth'; e: MatchEngine; n = 0; prev: Frame; cur: Frame; acc = 0; evs: MatchEvent[] = []; side: Side = 'home'; ready = true; lost = false; paused = false; sp: 1 | 2 | 4 = 1; tps = 6.5; hold: { kind: 'half' | 'fx'; until: number } | null = null; skew = 0; watchers = 0; end: any = null; private t = 0; private log: { minute: number; score: [number, number]; st: any }[] = [];
  constructor(kind: 'training' | 'youth', public cfg: MatchConfig, public opp: S.AiTeam, public diff: S.Diff, private onEv: (e: MatchEvent[]) => void, private bump: () => void, public onDone?: (r: MatchResult, m: LocalMatch) => any) { this.kind = kind; this.e = new MatchEngine(cfg); this.prev = this.cur = this.e.frame(); }
  start() { /* yerel maç çizim döngüsüyle ilerler */ } stop() { this.paused = true; }
  get done() { return this.e.done; } get score() { return this.e.score; } get displayMinute() { return this.e.displayMinute; } get min() { return this.e.minute; }
  get stats() { return this.e.snapshot().stats as any; } get subsLeft() { return this.e.snapshot().subsLeft; } get lineups() { return this.e.snapshot().lineups.filter((l) => l.side === 'home'); } get squad() { return [...this.cfg.home.lineup.map((l) => l.player), ...this.cfg.home.bench]; } get info() { return { home: this.cfg.home, away: this.cfg.away }; }
  get tactic() { return this.e.sides.home.tactics; }
  get ar(): ArenaInfo { return { id: String(this.cfg.id), mode: this.kind, phase: S.phaseOf(this.e.minute), sig: S.observe(this.e.sides.away.tactics).map((s) => s.id), oppForm: this.e.sides.away.formationId, myForm: this.e.sides.home.formationId, chg: this.e.sides.away.changes, oppAi: true, oppAway: false, back: false, seq: 0, a: { name: this.cfg.home.name, power: 0 }, b: { name: this.opp.name, power: this.opp.power, ai: true, logo: this.opp.logo }, diff: this.diff }; }
  private step(out: MatchEvent[]) { const st = this.e.step(); this.n++; this.prev = this.cur; this.cur = st.frame; for (const ev of st.events) out.push(ev); if (this.n % 5 === 0 && !this.e.done) { const sc = this.e.score; const d = S.brainDecide({ seed: String(this.cfg.id), char: this.opp.char, diff: this.diff }, { n: this.n, minute: this.e.minute, gf: sc[1], ga: sc[0], me: this.e.sides.away.tactics, opp: this.e.sides.home.tactics }); if (d) this.e.command('away', { type: 'tactics', patch: d }); } return st.events; }
  pump(now = Date.now()) {
    if (this.e.done) return this.fin(); const dt = this.t ? Math.min(0.5, Math.max(0, (now - this.t) / 1000)) : 0; this.t = now; if (this.paused || (typeof document !== 'undefined' && document.hidden)) return; if (this.hold) { if (now < this.hold.until) return; this.hold = null; }
    this.acc += dt * this.tps * this.sp; const out: MatchEvent[] = []; while (this.acc >= 1 && !this.e.done && !this.hold) { this.acc -= 1; for (const ev of this.step(out)) { const h = ev.type === 'halftime' ? 6000 : ev.type === 'goal' || ev.type === 'penaltyScored' ? 1500 : 0; if (h) { this.hold = { kind: ev.type === 'halftime' ? 'half' : 'fx', until: now + h / this.sp }; this.acc = 0; } } }
    if (out.length) { this.evs = [...out.slice().reverse(), ...this.evs].slice(0, 300); this.onEv(out); this.bump(); } if (this.e.done) this.fin();
  }
  private fin() { if (this.end) return; const r = this.e.result(); this.end = { st: 'done', score: r.score, pts: 0, dr: 0, gold: 0, res: r, extra: this.onDone?.(r, this) }; this.bump(); }
  async act(a: any): Promise<{ ok: boolean; error?: string }> { if (a.act === 'speed') { this.sp = a.sp; this.bump(); return { ok: true }; } if (a.act === 'pause') { this.paused = !!a.on; this.bump(); return { ok: true }; } if (a.act === 'cmd') { const r = this.e.command('home', a.cmd); this.bump(); return { ok: r.ok, error: r.error }; } return { ok: false, error: 'not_allowed' }; }
}
export type AnyMatch = ArenaMatch | LocalMatch;
/** Açık arena maçı (tek). */
let cur: AnyMatch | null = null; let ver = 0; const subs = new Set<() => void>(); const bump = () => { ver++; subs.forEach((f) => f()); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; }; export const version = () => ver; export const current = () => cur;
export const closeMatch = () => { cur?.stop(); cur = null; bump(); };
export function openNet(id: string): void { if (!(cur instanceof ArenaMatch && cur.id === id && !cur.done)) { cur?.stop(); cur = new ArenaMatch(id, () => undefined, bump); cur.start(); } useStore.getState().go('arenaMatch'); }
export function openLocal(kind: 'training' | 'youth', cfg: MatchConfig, opp: S.AiTeam, diff: S.Diff, onDone?: LocalMatch['onDone']): void { cur?.stop(); cur = new LocalMatch(kind, cfg, opp, diff, () => undefined, bump, onDone); useStore.getState().go('arenaMatch'); }

// ---------- yapay zekâ takımı ----------
export const aiTeam = (seed: string, power: number, gender: 'M' | 'F', o: Partial<Parameters<typeof S.makeAiTeam>[0]> = {}) => S.makeAiTeam({ seed, power: Math.max(38, Math.min(96, power)), gender, pre: S.AI_DEFAULTS.pools.clubPre, suf: S.AI_DEFAULTS.pools.clubSuf, logos: S.AI_LOGOS, ...o });
export const aiSetup = (t: S.AiTeam, gender: 'M' | 'F'): TeamSetup => { const x = buildSetup({ clubId: `AI-${t.name}`, name: t.name, short: t.short || 'YZ', color: '#c53030', gender, players: t.players, formationId: t.formationId, lineupIds: t.lineupIds, benchIds: t.benchIds, tactics: t.tactics, chemistry: 60, morale: 60, tactical: 60, isBot: true, mode: 'auto' }); x.autoRules = { trailingAttack: false, leadingDefend: false }; return x; };

// ---------- taktik antrenmanı ----------
export interface LabRow { id: string; at: number; form: string; tac: S.Tactics; opp: string; oppPower: number; diff: S.Diff; score: [number, number]; xg: [number, number]; sh: [number, number]; poss: number; pass: number; tk: number; line: string[] }
export interface Lab { formationId: string; lineupIds: string[]; tactics: S.Tactics; diff: S.Diff; char: S.CharId | ''; hist: LabRow[] }
const poolOf = (s: G.Save) => s.players.filter((p) => !(p as any)._loanedOut);
/** Antrenman kadrosu AYRI kopyadır (save.arenaLab). İlk açılışta ana takımdan kopyalanır; ana takım yalnız "Ana Takıma Uygula" ile değişir. */
export function labOf(s: G.Save): Lab { const l = (s as any).arenaLab as Lab | undefined; const ids = new Set(poolOf(s).map((p) => p.id)); if (l && l.lineupIds.length === 11 && l.lineupIds.every((i) => ids.has(i))) return l; const b = baseLab(s); return l ? { ...b, formationId: l.formationId, lineupIds: autoXI(s, l.formationId), tactics: l.tactics, diff: l.diff, char: l.char, hist: l.hist || [] } : b; }
export function baseLab(s: G.Save): Lab { return { formationId: s.formationId, lineupIds: [...s.lineupIds], tactics: { ...S.DEFAULT_TACTICS, ...s.tactics }, diff: 'medium', char: '', hist: ((s as any).arenaLab?.hist || []) as LabRow[] }; }
/** Her slotu doldurur: otomatik dizilişin boş bıraktığı yere (ör. aynı kimlikli kart) sıradaki en uygun futbolcu geçer; kaleci kuralı korunur. */
export function fullXI(pool: S.Player[], form: string): string[] { const f = S.getFormation(form); const out: string[] = Array(11).fill(''); for (const a of S.autoLineup(pool, f)) out[a.slotIndex] = a.player.id; f.slots.forEach((sl, i) => { if (out[i]) return; const c = pool.filter((p) => !out.includes(p.id) && S.canPlayAt(p, sl.pos)).sort((a, b) => S.ovrAt(b, sl.pos) - S.ovrAt(a, sl.pos))[0]; if (c) out[i] = c.id; }); return out; }
export const autoXI = (s: G.Save, form: string) => fullXI(poolOf(s), form);
export const setLab = (p: Partial<Lab>) => useStore.getState().mutate((s: G.Save) => { (s as any).arenaLab = { ...labOf(s), ...p }; });
const fresh = <T extends S.Player>(p: T): T => ({ ...p, attrs: { ...p.attrs }, fitness: 100, fatigue: 0, injury: null, suspension: 0 });
export function labSetup(s: G.Save, l: Pick<Lab, 'formationId' | 'lineupIds' | 'tactics'>): TeamSetup { const m = G.mySetup(s); const pl = poolOf(s).map(fresh); const xi = new Set(l.lineupIds); const by = new Map(pl.map((p) => [p.id, p])); const bench = [...m.bench.map((p) => p.id), ...[...pl].sort((a, b) => b.ovr - a.ovr).map((p) => p.id)].filter((id, i, a) => by.has(id) && !xi.has(id) && a.indexOf(id) === i).slice(0, 7); const t = buildSetup({ clubId: 'LAB', name: s.club.name, short: s.club.short, color: '#2b6cb0', gender: s.club.gender, players: pl, formationId: l.formationId, lineupIds: l.lineupIds, benchIds: bench, tactics: l.tactics, chemistry: m.chemistry, morale: m.morale, tactical: m.tactical, staffBonus: m.staffBonus, mode: 'mixed' }); t.autoRules = { lowFitnessSub: false, trailingAttack: false, leadingDefend: false }; return t; }
export const setupPw = (t: TeamSetup) => Math.round((t.lineup.reduce((a, x) => a + S.ovrAt(x.player, x.pos), 0) / 11) * 10) / 10;
export function startLab(s: G.Save): void { const l = labOf(s); const h = labSetup(s, l); const id = `lab${Date.now().toString(36)}`; const g = s.club.gender; const o = aiTeam(id, setupPw(h) + S.DIFF_EDGE[l.diff], g, l.char ? { char: l.char } : {}); openLocal('training', { id, seed: id, home: h, away: aiSetup(o, g), rules: { neutral: true, homeAdvantage: 0 } }, o, l.diff, (r, m) => { const row = labRow(r, m); useStore.getState().mutate((x: G.Save) => { const b = labOf(x); (x as any).arenaLab = { ...b, hist: [row, ...b.hist].slice(0, 12) }; }); return row; }); }
const possOf = (r: MatchResult) => { const a = r.stats.home.possessionTicks, b = r.stats.away.possessionTicks; return Math.round((a / Math.max(1, a + b)) * 100); };
const r2 = (n: number) => Math.round(n * 100) / 100;
function labRow(r: MatchResult, m: LocalMatch): LabRow { const h = r.stats.home, a = r.stats.away; return { id: r.id, at: Date.now(), form: m.e.sides.home.formationId, tac: { ...m.e.sides.home.tactics }, opp: m.opp.name, oppPower: m.opp.power, diff: m.diff, score: r.score, xg: [r2(h.xg), r2(a.xg)], sh: [h.shots, a.shots], poss: possOf(r), pass: Math.round((h.passesOk / Math.max(1, h.passes)) * 100), tk: h.tackles, line: [] }; }

export interface Report { grades: { k: 'atk' | 'def' | 'press' | 'pass'; v: number; note: string }[]; good: string[]; bad: string[]; tips: string[]; players: { id: string; name: string; pos: string; fit: number; ovr: number; eff: number; rating: number; g: number; a: number }[]; flank: [number, number, number] }
/** Maç sonu ayrıntılı taktik raporu: yalnız motorun gerçek maç verileri. */
export function report(r: MatchResult, cfg: MatchConfig, mine: Side = 'home', tac?: S.Tactics): Report {
  const o: Side = mine === 'home' ? 'away' : 'home'; const h = r.stats[mine], a = r.stats[o]; const cl = (v: number) => Math.max(0, Math.min(100, Math.round(v))); const poss = Math.round((h.possessionTicks / Math.max(1, h.possessionTicks + a.possessionTicks)) * 100); const pa = Math.round((h.passesOk / Math.max(1, h.passes)) * 100), opa = Math.round((a.passesOk / Math.max(1, a.passes)) * 100);
  const grades: Report['grades'] = [{ k: 'atk', v: cl(28 + h.xg * 26 + h.onTarget), note: L(`${h.shots} şut, ${h.onTarget} isabet, ${h.xg.toFixed(2)} gol beklentisi`, `${h.shots} shots, ${h.onTarget} on target, ${h.xg.toFixed(2)} xG`) }, { k: 'def', v: cl(95 - a.xg * 26 - a.onTarget), note: L(`Rakibe ${a.shots} şut ve ${a.xg.toFixed(2)} gol beklentisi verdin`, `Allowed ${a.shots} shots and ${a.xg.toFixed(2)} xG`) }, { k: 'press', v: cl(50 + (h.tackles / Math.max(1, h.tackles + a.tackles) - 0.5) * 180 + (80 - opa) * 1.5), note: L(`${h.tackles} top kazanma, rakibin pas isabeti %${opa}`, `${h.tackles} tackles won, opponent pass accuracy ${opa}%`) }, { k: 'pass', v: cl(pa * 0.7 + poss * 0.5), note: L(`Pas isabeti %${pa}, topa sahip olma %${poss}`, `Pass accuracy ${pa}%, possession ${poss}%`) }];
  const ln = cfg[mine].lineup; const st = new Map(r.players.filter((p) => p.side === mine).map((p) => [p.id, p])); const players = ln.map((l) => { const x: any = st.get(l.player.id) || {}; return { id: l.player.id, name: l.player.name, pos: l.pos as string, fit: Math.round(S.positionFit(l.player, l.pos) * 100), ovr: l.player.ovr, eff: S.ovrAt(l.player, l.pos), rating: x.rating || 0, g: x.goals || 0, a: x.assists || 0 }; });
  const sh = r.shots.filter((x) => x.side === mine); const f: [number, number, number] = [0, 0, 0]; for (const x of sh) f[x.y < 0.42 ? 0 : x.y > 0.58 ? 2 : 1]++;
  const good: string[] = [], bad: string[] = [], tips: string[] = []; const d = h.xg - a.xg; if (d > 0.4) good.push(L(`Pozisyon üretiminde üstündün (${h.xg.toFixed(2)} – ${a.xg.toFixed(2)}).`, `You created better chances (${h.xg.toFixed(2)} – ${a.xg.toFixed(2)}).`)); if (d < -0.4) bad.push(L(`Rakip daha net pozisyonlara girdi (${a.xg.toFixed(2)} – ${h.xg.toFixed(2)}).`, `The opponent had better chances (${a.xg.toFixed(2)} – ${h.xg.toFixed(2)}).`)); if (poss >= 55) good.push(L(`Topa %${poss} sahip oldun.`, `You had ${poss}% possession.`)); if (poss <= 42) bad.push(L(`Topa yalnız %${poss} sahip oldun.`, `Only ${poss}% possession.`)); if (pa >= 80) good.push(L(`Pas isabetin yüksekti (%${pa}).`, `High pass accuracy (${pa}%).`)); if (pa < 68) bad.push(L(`Pas isabetin düşüktü (%${pa}).`, `Low pass accuracy (${pa}%).`)); if (h.goalsFromSetPieces) good.push(L(`Duran toptan ${h.goalsFromSetPieces} gol attın.`, `${h.goalsFromSetPieces} goal(s) from set pieces.`)); if (h.red) bad.push(L('Kırmızı kart planını bozdu.', 'A red card hurt your plan.')); if (h.offsides >= 4) bad.push(L(`${h.offsides} kez ofsayta düştün.`, `Caught offside ${h.offsides} times.`));
  const weak = players.filter((p) => p.fit < 85).sort((x, y) => x.fit - y.fit)[0]; if (weak) tips.push(L(`${weak.name} ${weak.pos} mevkisinde %${weak.fit} uyumla oynadı (GEN ${weak.ovr} → ${weak.eff}). Asıl mevkisinde bir futbolcu dene.`, `${weak.name} played ${weak.pos} at ${weak.fit}% fit (OVR ${weak.ovr} → ${weak.eff}). Try a natural player there.`)); const low = players.filter((p) => p.rating > 0).sort((x, y) => x.rating - y.rating)[0]; if (low && low.rating < 6.2) tips.push(L(`${low.name} en düşük notu aldı (${low.rating.toFixed(1)}).`, `${low.name} had the lowest rating (${low.rating.toFixed(1)}).`));
  const t = tac || cfg[mine].tactics; if (pa < 70 && t.passing === 'long') tips.push(L('Uzun pas isabeti düşürüyor; karışık veya kısa pasla karşılaştır.', 'Long passing lowers accuracy; compare with mixed or short.')); if (a.xg > 1.3 && (t.defLine === 'high' || t.mentality === 'veryAttacking')) tips.push(L('Öndeki savunma hattı arkanda boşluk bıraktı; dengeli hattı dene.', 'The high line left space behind; try a balanced line.')); if (h.xg < 0.8 && t.mentality !== 'attacking' && t.mentality !== 'veryAttacking') tips.push(L('Az pozisyon ürettin; hücum zihniyetini artırıp tekrar dene.', 'Few chances created; raise your mentality and retry.')); if (sh.length >= 5 && f[1] / sh.length > 0.75) tips.push(L('Şutların çoğu ortadan geldi; iki kanattan hücumu dene.', 'Most shots came centrally; try attacking both wings.'));
  if (!good.length) good.push(L('Maç dengeli geçti; belirgin üstünlük oluşmadı.', 'A balanced match without a clear edge.')); if (!tips.length) tips.push(L('Belirgin zayıflık görülmedi; aynı taktiği zor seviyede dene.', 'No clear weakness; try the same tactic on hard.')); return { grades, good: good.slice(0, 4), bad: bad.slice(0, 4), tips: tips.slice(0, 4), players, flank: f };
}
export interface CmpRow { w: number; d: number; l: number; gf: number; ga: number; xgf: number; xga: number; poss: number; pass: number }
/** İki taktiği aynı rakibe karşı gerçek motorla N'er kez oynatıp ortalamaları karşılaştırır. Sonuç bir eğilimdir, garanti değildir. */
export async function compare(s: G.Save, a: Pick<Lab, 'formationId' | 'lineupIds' | 'tactics'>, b: Pick<Lab, 'formationId' | 'lineupIds' | 'tactics'>, o: { diff: S.Diff; char: S.CharId | '' }, n: number, prog: (p: number) => void): Promise<[CmpRow, CmpRow]> {
  const sa = labSetup(s, a), sb = labSetup(s, b); const seed = `cmp${Date.now()}`; const g = s.club.gender; const opp = aiSetup(aiTeam(seed, setupPw(sa) + S.DIFF_EDGE[o.diff], g, o.char ? { char: o.char } : {}), g); const z = (): CmpRow => ({ w: 0, d: 0, l: 0, gf: 0, ga: 0, xgf: 0, xga: 0, poss: 0, pass: 0 }); const out: [CmpRow, CmpRow] = [z(), z()];
  for (let i = 0; i < n; i++) { for (const [k, h] of [sa, sb].entries()) { const r = simulateMatch({ id: `${seed}-${i}`, seed: `${seed}-${i}`, home: h, away: opp, rules: { neutral: true, homeAdvantage: 0 } }); const x = out[k]; if (r.score[0] > r.score[1]) x.w++; else if (r.score[0] === r.score[1]) x.d++; else x.l++; x.gf += r.score[0] / n; x.ga += r.score[1] / n; x.xgf += r.stats.home.xg / n; x.xga += r.stats.away.xg / n; x.poss += possOf(r) / n; x.pass += (r.stats.home.passesOk / Math.max(1, r.stats.home.passes)) * 100 / n; } prog((i + 1) / n); await new Promise((f) => setTimeout(f, 0)); } return out;
}
