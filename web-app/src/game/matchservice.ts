import * as MD from './matchday';
import * as V34 from './v34';
import * as SFd from './subFeed';
import * as Cups from './cups';
import { VC } from './varCfg';
import * as V36 from './v36';
import { holdFor, type HoldKind } from './matchHold';
/** Merkezi canlı maç servisi: simülasyon tick'i EKRANDAN bağımsızdır. Live ekranı yalnız çizim/komut arayüzüdür; ekran kapansa da
 *  maç gerçek (duvar) saatine göre ilerler, sonuç tek kez uygulanır. Aynı anda tek maç. */
import { MatchEngine, MatchConfig, MatchEvent, MatchResult, Side, Frame } from '@fi/match-engine';
import { getLang } from '../i18n';
import * as Tpl from './templates';
import { useStore } from './store';
import * as G from './state';
import * as MT from './matchToasts';
import { CT } from './careerTime';
import { fastMode } from './autoTd';
import { LIVE } from './live';
import * as SG from './saveguard';
import * as CK from './clockAcct';

export const SPEED: Record<string, number> = { summary: 14, normal: 4, detailed: 2 }; // tick/sn → ~75 sn / 4 dk / 8 dk
export interface Svc {
  id: string; fixtureId: string; cfg: MatchConfig; engine: MatchEngine; side: Side; events: MatchEvent[]; speed: number; paused: boolean; panelPause: boolean; tps: number; acc: number; lastWall: number; startedAt: number;
  prev: Frame; cur: Frame; finished: boolean; applied: boolean; result?: MatchResult; handedOff: boolean; handoffAt?: number; lastEventAt: number; holdUntil?: number; holdKind?: HoldKind; anomaly?: { kind: 'clock_back' | 'clock_forward'; deltaMs: number }; recovered?: boolean; /** Maçın ait olduğu kariyer + sezon */ own?: string;
}
/** Geliştirici teşhisi (hassas veri yok): sınırlı, hız sınırlı hata sayacı. Motor hatası/abone hatası maçı durdurmaz. */
export const DIAG = { errors: 0, lastErr: '', lastErrAt: 0, lastStepAt: 0, advances: 0 };
function diagErr(kind: string, e: unknown) { DIAG.errors++; const now = Date.now(); DIAG.lastErr = `${kind}:${String((e as any)?.message || e).slice(0, 120)}`; if (now - DIAG.lastErrAt > 5000) { DIAG.lastErrAt = now; try { console.warn('[match]', DIAG.lastErr); } catch { /* */ } } }
let svc: Svc | null = null; let timer: ReturnType<typeof setInterval> | null = null; let ver = 0;
const subs = new Set<() => void>(); const evSubs = new Set<(evs: MatchEvent[]) => void>();
/** Şu an aktif duraklama (ikon için). */
export const holdNow = (now = Date.now()): HoldKind | undefined => (svc && svc.holdUntil !== undefined && now < svc.holdUntil ? svc.holdKind : undefined);
/** Devre arası vb. beklemeyi atla (kişisel maç: 'İkinci Yarıya Başla'). Yalnız devre arası atlanır; olay duraklamaları atlanmaz. */
export function skipHalftime(now = Date.now()): boolean { if (svc && svc.holdKind === 'ht' && svc.holdUntil !== undefined && now < svc.holdUntil) { svc.holdUntil = now; { const c = MT.current(); if (c && c.kind === 'halftime') MT.dismissCurrent(); } /* V4.3.93: ikinci yarıya başlanınca devre arası geri sayımı kalkar */ bump(); return true; } return false; }
/** Kişisel maçta devre arasında taktik/diziliş/değişiklik yapılırken kontrollü ek süre (toplam en çok 20 sn). */
export function extendHalftime(ms: number, now = Date.now()): boolean { const x = svc as any; if (!x || x.holdKind !== 'ht' || x.holdUntil === undefined || now >= x.holdUntil) return false; const used = x.htExt || 0, add = Math.min(ms, 20000 - used); if (add <= 0) return false; x.htExt = used + add; x.holdUntil += add; x.htTotal = (x.htTotal || 0) + add; bump(); return true; }
export const holdLeftMs = (now = Date.now()) => (svc && svc.holdUntil !== undefined ? Math.max(0, svc.holdUntil - now) : 0);
export const get = () => svc; export const version = () => ver; export const isActive = () => !!svc && !svc.finished;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const onEvents = (f: (evs: MatchEvent[]) => void) => { evSubs.add(f); return () => { evSubs.delete(f); }; };
const bump = () => { ver++; subs.forEach((f) => f()); };
export const touch = () => { persist(true); bump(); }
const tr = () => getLang() === 'tr';
MT.addClock(() => (svc && !svc.finished ? svc.engine.minute : undefined));


// ---------------- Kalıcılık ve kurtarma ----------------
// Kaydedilen: maç kimliği, TAM yapılandırma (kadro snapshot + seed/PRNG), komut geçmişi, son tick, hız, duraklatma, devir tick'i, duvar saati.
// Uygulama kapanırsa Android/tarayıcı JS çalıştırmaz varsayılır: açılışta geçen süre AYNI deterministik simülasyondan telafi edilir.
export const LIVE_KEY = 'fi-live-v1'; export const MAX_CATCHUP_MS = 30 * 60_000; export const FORWARD_ANOMALY_MS = 6 * 3600_000;
interface Persist { v: 1; id: string; fixtureId: string; cfg: MatchConfig; cmds: { tick: number; side: Side; cmd: any }[]; tick: number; speed: number; tps: number; paused: boolean; handoffAt?: number; wallAt: number; side: Side; /** kariyer + sezon: fikstür kimliği (r13_A_B) sezonlar/kariyerler arasında tekrar eder */ own?: string }
const store = (): Storage | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
export const ownOf = (s: G.Save) => `${(s as any).createdAt || 0}:${s.season}`;
let lastPersist = 0; export const persistStatus = { ok: true, error: '' as string };
export function persist(force = false, now = Date.now()) {
  const s = svc; const ls = store(); if (!s || !ls) return; if (s.finished) return; if (!force && now - lastPersist < 1500) return; lastPersist = now;
  const rec: Persist = { v: 1, id: s.id, fixtureId: s.fixtureId, cfg: s.cfg, cmds: s.engine.commandLog.map((c: any) => ({ tick: c.tick, side: c.side, cmd: c.cmd })), tick: s.engine.tick, speed: s.speed, tps: s.tps, paused: s.paused || s.panelPause, handoffAt: s.handoffAt, wallAt: now, side: s.side, own: s.own };
  try { const json = JSON.stringify(rec); ls.setItem(LIVE_KEY, JSON.stringify(SG.seal(json, s.engine.tick, now))); persistStatus.ok = true; persistStatus.error = ''; } catch (e: any) { persistStatus.ok = false; persistStatus.error = String(e?.name || e?.message || 'persist_failed'); }
}
export const wipePersist = () => { try { store()?.removeItem(LIVE_KEY); } catch { /* */ } };
export const hasPersisted = () => { const ls = store(); return !!ls?.getItem(LIVE_KEY); };
/** Aynı maçı komut günlüğü + devir noktasıyla birebir yeniden üretir. */
export function rebuild(cfg: MatchConfig, cmds: Persist['cmds'], tick: number, side: Side, handoffAt?: number): MatchEngine {
  const e = new MatchEngine(cfg); let i = 0; let handed = false;
  const hand = () => { if (handoffAt !== undefined && !handed && e.tick >= handoffAt) { (e.sides[side].setup as any).mode = 'auto'; handed = true; } };
  while (!e.done && e.tick < tick) { hand(); while (i < cmds.length && cmds[i].tick <= e.tick) { e.command(cmds[i].side, cmds[i].cmd); i++; } e.step(); }
  hand(); while (i < cmds.length && cmds[i].tick <= e.tick) { e.command(cmds[i].side, cmds[i].cmd); i++; }
  return e;
}
export type RecoverResult = { ok: boolean; reason?: 'none' | 'corrupt' | 'no_save' | 'fixture_missing' | 'other_career' | 'already_played' | 'already_running'; anomaly?: Svc['anomaly']; caughtUp?: number; finished?: boolean };
/** Açılışta çağrılır: yarım kalan maç varsa kurar, geçen süreyi telafi eder (üst sınırlı), saat anomalisini görünür kılar. */
/** V3/12: lig ya da kupa fikstürü (aynı canlı motor). Kupa için ortak yapılandırma Cups.liveConfig. */
type AnyFx = { id: string; home: string; away: string; played: boolean; round: number };
function fxOf(save: G.Save, id: string): { fx: AnyFx; cup: boolean } | undefined {
  const lf = save.fixtures.find((f) => f.id === id); if (lf) return { fx: lf as AnyFx, cup: false };
  const c = Cups.findFix(save, id); return c ? { fx: { id: c.f.id, home: c.f.home, away: c.f.away, played: c.f.played, round: c.f.round }, cup: true } : undefined;
}
export const fixtureOf = fxOf;
export function recover(now = Date.now()): RecoverResult {
  if (svc) return { ok: false, reason: 'already_running' }; const ls = store(); const raw = ls?.getItem(LIVE_KEY); if (!raw) return { ok: false, reason: 'none' };
  const o = SG.open(raw); if (!o.ok) { wipePersist(); return { ok: false, reason: 'corrupt' }; } let p: Persist; try { p = JSON.parse(o.json); } catch { wipePersist(); return { ok: false, reason: 'corrupt' }; }
  const save = useStore.getState().save as G.Save | null; if (!save) return { ok: false, reason: 'no_save' };
  if (p.own && p.own !== ownOf(save)) { wipePersist(); return { ok: false, reason: 'other_career' }; } // eski sezonun/başka kariyerin aynı kimlikli maçı karışmaz
  const fxr = fxOf(save, p.fixtureId); const fx = fxr?.fx; if (!fx) { wipePersist(); return { ok: false, reason: 'fixture_missing' }; } if (fx.played) { wipePersist(); return { ok: false, reason: 'already_played' }; } // sonuç zaten uygulanmış (çökme finalize sonrası)
  const engine = rebuild(p.cfg, p.cmds, p.tick, p.side, p.handoffAt); const frame = engine.frame(); const delta = now - p.wallAt; let anomaly: Svc['anomaly'];
  let lastWall = p.wallAt;
  if (delta < 0) { anomaly = { kind: 'clock_back', deltaMs: delta }; lastWall = now; }
  else if (delta > FORWARD_ANOMALY_MS) { anomaly = { kind: 'clock_forward', deltaMs: delta }; lastWall = now - Math.min(delta, MAX_CATCHUP_MS); }
  else lastWall = now - Math.min(delta, MAX_CATCHUP_MS) * (CT.matchOpenMin / CT.matchClosedMin); /* uygulama kapalıyken akış 10 dk hızında */
  if (p.paused) lastWall = now; // duraklatılmış maç telafi edilmez
  svc = { id: p.id, fixtureId: p.fixtureId, cfg: p.cfg, engine, side: p.side, events: engine.events.slice(-300).reverse(), own: p.own || ownOf(save), speed: p.speed || 1, paused: p.paused, panelPause: false, tps: p.tps, acc: 0, lastWall, startedAt: p.wallAt, prev: frame, cur: frame, finished: false, applied: false, handedOff: p.handoffAt !== undefined, handoffAt: p.handoffAt, lastEventAt: now, anomaly, recovered: true };
  LIVE.id = p.fixtureId; LIVE.engine = engine; LIVE.cfg = p.cfg; LIVE.events = svc.events; LIVE.speed = svc.speed; const t0 = engine.tick;
  if (typeof setInterval !== 'undefined' && !timer) timer = setInterval(() => advance(), 250);
  if (anomaly) useStore.getState().notify(tr() ? (anomaly.kind === 'clock_back' ? 'Cihaz saati geri alınmış görünüyor; maç ilerlemesi sınırlandı.' : 'Cihaz saati ileri alınmış görünüyor; maç ilerlemesi sınırlandı.') : (anomaly.kind === 'clock_back' ? 'Device clock moved back; match progress limited.' : 'Device clock jumped forward; match progress limited.'));
  /* Otomatik yönetimdeki maç: yalnız GERÇEKTEN geçen süre (üst sınırlı) kadar ilerler; yapay zaman eklenmez. Telafi sessiz yürür (olay yağmuru bildirimi yok); süre yetmezse maç kaldığı yerden sürer. */
  const autoManaged = !p.paused && (p.handoffAt !== undefined || (engine.sides[p.side].setup as any).mode === 'auto' || fastMode(save));
  if (autoManaged && delta > 0) { quiet = true; try { advance(now); } finally { quiet = false; } }
  else advance(now); bump(); return { ok: true, anomaly, caughtUp: (svc?.engine.tick ?? 0) - t0, finished: !!svc?.finished };
}

/** Maçı başlatır ya da (aynı maç) kaldığı yerden döndürür. Başka maç sürerken ikinci maç engellenir. */
export function start(fixtureId: string, now = Date.now()): { ok: boolean; error?: 'other_active' | 'no_fixture' | 'no_save' | 'played' | 'not_ready'; waitMs?: number; svc?: Svc } {
  const save = useStore.getState().save as G.Save | null; if (!save) return { ok: false, error: 'no_save' };
  if (svc && !svc.finished) return svc.fixtureId === fixtureId ? { ok: true, svc } : { ok: false, error: 'other_active' };
  const fxr = fxOf(save, fixtureId); const fx = fxr?.fx; if (!fx) return { ok: false, error: 'no_fixture' }; if (fx.played) return { ok: false, error: 'played' };
  const gt = MD.gate(save, now); if (!gt.ok) return { ok: false, error: 'not_ready', waitMs: gt.waitMs };
  MD.markStarted(save, fx.id, now); // V3.8: tek açık başlatma noktası (idempotent)
  V34.applyCamp(save, fx.id, now); // V3.4: bitmiş kamp etkisi bir kez
  Tpl.beforeMatch(save, fx.home === G.MY_ID ? 'home' : 'away'); // 60/64: sonraki maç için şablon/rotasyon, canlı snapshot'a dokunmaz
  try { V36.lock(save, fx as any, now); } catch { /* */ }
  const cfg = fxr!.cup ? Cups.liveConfig(save, Cups.findFix(save, fixtureId)!.f) : G.matchConfig(save, fx as any); const engine = new MatchEngine(cfg); const frame = engine.frame();
  svc = { id: fx.id, fixtureId: fx.id, cfg, engine, side: fx.home === G.MY_ID ? 'home' : 'away', own: ownOf(save), events: [], speed: 1, paused: false, panelPause: false, tps: (save.watch === 'normal' ? 900 / (CT.matchOpenMin * 60) : SPEED[save.watch]) || 4, acc: 0, lastWall: now, startedAt: now, prev: frame, cur: frame, finished: false, applied: false, handedOff: false, lastEventAt: now };
  LIVE.id = fx.id; LIVE.engine = engine; LIVE.cfg = cfg; LIVE.events = svc.events; LIVE.speed = 1;
  if (save.watch === 'fast') { quick(now); return { ok: true, svc: svc! }; }
  if (typeof setInterval !== 'undefined' && !timer) timer = setInterval(() => advance(), 250);
  persist(true, now); bump(); return { ok: true, svc };
}

/** Duvar saatine göre ilerlet. Ekran açık olmasa da timer çağırır; tarayıcı kısıtlamasından dönüşte (visibilitychange) çağrılır. */
const PEN_RESULT = new Set(['penaltyScored', 'penaltySaved', 'penaltyMissed']);
/** Penaltı: motor kararı+vuruşu aynı adımda hesaplar; sonuç olayları (gol/kurtarış/kaçan) ve skor, "karar → hazırlık → vuruş" süresi dolana kadar gösterilmez. Sonuç motorda yalnız BİR kez hesaplanır; bu yalnızca gösterim gecikmesidir. */
export const penLagMs = () => Math.max(0, VC.cfg.pause.penalty - 2000);
/** Ekranda görünen skor: bekleyen penaltı golü henüz açıklanmadıysa düşülür. */
export function visibleScore(s: Svc = svc as Svc): [number, number] { const sc = s.engine.score as [number, number]; const late = (s as any).late as { evs: MatchEvent[] } | undefined; if (!late) return [sc[0], sc[1]]; const d: [number, number] = [0, 0]; for (const e of late.evs) if (e.type === 'penaltyScored' || e.type === 'goal') d[e.side === 'home' ? 0 : 1]++; return [sc[0] - d[0], sc[1] - d[1]]; }
function deliver(s: Svc, evs: MatchEvent[], now: number) {
  if (!evs.length) return; s.events = [...evs.slice().reverse(), ...s.events].slice(0, 300); LIVE.events = s.events; s.lastEventAt = now; evSubs.forEach((f) => { try { f(evs); } catch (e) { diagErr('subscriber', e); } }); try { notifyBackground(s, evs); } catch (e) { diagErr('notify', e); } // abonelik/bildirim hatası motoru durdurmaz
  for (const e of evs) if (e.side === s.side && (e.type === 'injury' || e.type === 'red' || e.type === 'secondYellow')) void import('./push').then((m) => m.relayEvent(e.type === 'injury' ? 'injury' : 'suspension', `${s.id}:${e.tick}:${e.type}`, { name: e.playerName || '' }));
}
function flushLate(s: Svc, now: number, force = false) { const l = (s as any).late as { at: number; evs: MatchEvent[] } | undefined; if (l && (force || now >= l.at)) { (s as any).late = undefined; deliver(s, l.evs, now); bump(); } }
/** Duvar saatine göre ilerlet. Ekran açık olmasa da timer çağırır; tarayıcı kısıtlamasından dönüşte (visibilitychange) çağrılır. */
export function advance(now = Date.now()) { try { advance0(now); } catch (e) { diagErr('advance', e); } DIAG.advances++; }
function advance0(now: number) {
  const s = svc; if (!s || s.finished) return; flushLate(s, now);
  if (s.holdUntil !== undefined) { if (now < s.holdUntil) return; /* duraklama: motor adımı ve yeni pozisyon üretimi yok; bitince kaldığı yerden */ s.lastWall = Math.max(s.lastWall, s.holdUntil); s.holdUntil = undefined; s.holdKind = undefined; bump(); }
  const wall = Math.max(0, now - s.lastWall); const fgMs = (s.cfg as any) && quiet ? wall : CK.fgCredit(s.lastWall, now, CT.matchOpenMin / CT.matchClosedMin); const dt = fgMs / 1000; CK.dev({ at: now, src: 'match', realMs: wall, fgMs, note: s.id }); s.lastWall = now;
  if (s.speed !== 1 && useStore.getState().screen !== 'live') { s.speed = 1; LIVE.speed = 1; } /* V4.3.91: arka planda 2x/4x hız olmaz */
  if (s.paused || s.panelPause) return;
  const rate = s.tps * s.speed; s.acc += Math.min(dt, 3600) * rate; let n = 0; const evs: MatchEvent[] = [];
  while (s.acc >= 1 && !s.engine.done && n < 4000) { s.acc -= 1; const r = s.engine.step(); s.prev = s.cur; s.cur = r.frame; n++;
    const live = !quiet && dt <= 5 && penLagMs() > 0 && r.events.some((e) => e.type === 'penaltyAwarded') && r.events.some((e) => PEN_RESULT.has(e.type));
    const vi = !quiet && dt <= 5 && VC.cfg.enabled ? r.events.findIndex((e) => e.type === 'varReview') : -1;
    if (vi >= 0) { /* V3.5: VAR sonucu kararı açıklanana kadar gizlenir: inceleme olayına kadarkiler hemen, karar + sonuç olayları (gol/iptal/penaltı/kart) inceleme süresi bitince tek paket */
      for (const e of r.events.slice(0, vi + 1)) evs.push(e); const cur = (s as any).late; const hold = r.events.slice(vi + 1); (s as any).late = { at: Math.max(cur?.at || 0, now + VC.cfg.reviewMs), evs: [...(cur?.evs || []), ...hold] }; }
    else if (live) { const late = r.events.filter((e) => PEN_RESULT.has(e.type)); for (const e of r.events) if (!PEN_RESULT.has(e.type)) evs.push(e); const cur = (s as any).late; (s as any).late = { at: now + penLagMs(), evs: [...(cur?.evs || []), ...late] }; } else for (const e of r.events) evs.push(e);
    const h = quiet ? null : holdFor(r.events as any, dt > 5);
    if (h) { const need = (h.ms / 1000) * rate; /* gerçek saniye: geçen duvar süresi duraklamadan düşülür (telafide de aynı) */ if (s.acc >= need) s.acc -= need; else { const left = (need - s.acc) / rate; s.acc = 0; s.holdUntil = now + left * 1000; s.holdKind = h.kind; if (h.kind === 'ht') { (s as any).htStart = now; (s as any).htTotal = h.ms; } break; } } }
  if (n) { DIAG.lastStepAt = now; deliver(s, evs, now); LIVE.speed = s.speed; persist(false, now); bump(); }
  if (s.engine.done) { flushLate(s, now, true); finalize(); }
}
/** Maç bildirimleri: gerçek motor olayları → MT kuyruğu (canlı maç ekranı kendi akışını gösterir; mod 'off'/'strip' ise yok). Maç motoru bildirimden bağımsız çalışır. */
let quiet = false;
function notifyBackground(s: Svc, evs: MatchEvent[]) {
  /* penaltı kararı bildirimine penaltıyı kullanacak oyuncu eklenir (sonuç olayı bekleyen listede) */
  const taker = (s as any).late?.evs?.find((x: MatchEvent) => PEN_RESULT.has(x.type))?.playerName as string | undefined;
  if (quiet) return;
  /* V4.3.151: canlı maç ekranında da aynı bildirimler (gol/VAR/ofsayt/kart…) gelir; ses canlı ekranda ayrıca çalındığı için MatchToast çift ses çıkarmaz */ const st = useStore.getState(); if (!st.save) return; const mode = ((st.save as G.Save).settings.matchNotif || 'compact') as MT.MNMode; if (mode === 'off' || mode === 'strip') return;
  const c: MT.Ctx = { mySide: s.side, home: s.cfg.home.short || s.cfg.home.name, away: s.cfg.away.short || s.cfg.away.name, tr: tr() };
  MT.ingest(evs.map((e) => ({ sub: e.type === 'sub' && e.playerId && e.otherId ? (() => { const r = SFd.reasonOf(e, s.events, e.side === s.side); return { side: e.side, outName: e.otherName || '', inName: e.playerName || '', outPid: e.otherId!, inPid: e.playerId!, reasonKey: r.key, injuryType: r.injuryType, subNo: Number((e.data as any)?.subNo) || undefined, max: Number((e.data as any)?.max) || undefined }; })() : undefined, key: `${s.id}:${e.tick}:${e.type}:${e.playerId || ''}:${e.otherId || ''}:${e.side}`, type: e.type, side: e.side, minute: e.minute, extra: e.extra, pid: e.playerId, playerName: e.playerName, otherName: e.type === 'goal' || e.type === 'penaltyScored' ? e.assistName : e.type === 'penaltyAwarded' ? taker : e.otherName, data: e.data as any, score: e.score as [number, number], until: e.type === 'halftime' && s.holdKind === 'ht' ? s.holdUntil : undefined })), c, mode);
}

/** Sonucu TEK kez uygular (fikstür 'played' ise bir daha asla). */
export function finalize() {
  const s = svc; if (!s || s.finished) return; s.finished = true; if (timer) { clearInterval(timer); timer = null; }
  const cur = useStore.getState().save as G.Save | null; if (s.own && cur && ownOf(cur) !== s.own) { LIVE.id = undefined; LIVE.engine = undefined; svc = null; wipePersist(); bump(); return; } /* kariyer değişti: sonuç başka kariyere/sezona yazılmaz */
  const res = s.engine.result(); s.result = res; { const isCup = !!cur && !!Cups.findFix(cur, s.fixtureId); const h = s.cfg.home.short || s.cfg.home.name, a = s.cfg.away.short || s.cfg.away.name; void import('./push').then((m) => m.relayEvent('matchResult', `m:${s.fixtureId}`, { kind: isCup ? (getLang() === 'en' ? 'Cup' : 'Kupa') : getLang() === 'en' ? 'League' : 'Lig', score: `${h} ${res.score[0]}–${res.score[1]} ${a}` })); } LIVE.id = undefined; LIVE.engine = undefined;
  if (!s.applied) { s.applied = true; useStore.getState().mutate((x: G.Save) => { const f = x.fixtures.find((q) => q.id === s.fixtureId); if (!f) { MD.markFinished(x, s.fixtureId); Cups.finishLive(x, s.fixtureId, res); return; } if (f.played) return; MD.markFinished(x, f.id); return G.finishMyMatch(x, f, res); }); }
  wipePersist(); // önce kayıt (mutate) yazıldı, sonra canlı kayıt silinir: arada çökme olursa kurtarma 'already_played' görüp tekrar uygulamaz
  bump();
}
export function setPaused(p: boolean) { if (svc && !svc.finished) { svc.paused = p; svc.lastWall = Date.now(); persist(true); bump(); } }
export function setPanel(open: boolean) { if (svc && !svc.finished) { svc.panelPause = open; svc.lastWall = Date.now(); bump(); } }
export function setSpeed(x: number) { if (svc) { svc.speed = x; LIVE.speed = x; persist(true); bump(); } }
/** Çıkış seçenekleri */
export const background = () => { if (svc && !svc.finished) { svc.speed = 1; LIVE.speed = 1; svc.paused = false; svc.panelPause = false; svc.lastWall = Date.now(); persist(true); bump(); } };
export function handoff() { const s = svc; if (!s || s.finished) return false; (s.engine.sides[s.side].setup as any).mode = 'auto'; s.handedOff = true; s.handoffAt = s.engine.tick; background(); return true; }
export function quick(now = Date.now()) { const s = svc; if (!s || s.finished) return null; s.engine.runToEnd(); s.lastWall = now; finalize(); return s.result!; }
/** Rapor açıldıktan sonra servis temizlenir (sonuç zaten uygulanmıştır). */
export function dismiss() { if (svc?.finished) { svc = null; bump(); } }
/** Test/oturum kapanışı: servisi sıfırla. */
export function reset() { if (timer) { clearInterval(timer); timer = null; } svc = null; LIVE.id = undefined; LIVE.engine = undefined; bump(); }

if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') advance(); else persist(true); }); window.addEventListener('pagehide', () => persist(true)); }
