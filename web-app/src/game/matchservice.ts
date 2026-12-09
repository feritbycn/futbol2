/** Merkezi canlı maç servisi: simülasyon tick'i EKRANDAN bağımsızdır. Live ekranı yalnız çizim/komut arayüzüdür; ekran kapansa da
 *  maç gerçek (duvar) saatine göre ilerler, sonuç tek kez uygulanır. Aynı anda tek maç. */
import { MatchEngine, MatchConfig, MatchEvent, MatchResult, Side, Frame } from '@fi/match-engine';
import { getLang } from '../i18n';
import { useStore } from './store';
import * as G from './state';
import { LIVE } from './live';

export const SPEED: Record<string, number> = { summary: 14, normal: 4, detailed: 2 }; // tick/sn → ~75 sn / 4 dk / 8 dk
export interface Svc {
  id: string; fixtureId: string; cfg: MatchConfig; engine: MatchEngine; side: Side; events: MatchEvent[]; speed: number; paused: boolean; panelPause: boolean; tps: number; acc: number; lastWall: number; startedAt: number;
  prev: Frame; cur: Frame; finished: boolean; applied: boolean; result?: MatchResult; handedOff: boolean; lastEventAt: number;
}
let svc: Svc | null = null; let timer: ReturnType<typeof setInterval> | null = null; let ver = 0;
const subs = new Set<() => void>(); const evSubs = new Set<(evs: MatchEvent[]) => void>();
export const get = () => svc; export const version = () => ver; export const isActive = () => !!svc && !svc.finished;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const onEvents = (f: (evs: MatchEvent[]) => void) => { evSubs.add(f); return () => { evSubs.delete(f); }; };
const bump = () => { ver++; subs.forEach((f) => f()); };
export const touch = () => bump();
const tr = () => getLang() === 'tr';
const NOTABLE = new Set(['goal', 'penaltyScored', 'red', 'secondYellow', 'injury', 'halftime', 'fulltime']);

function toastFor(s: Svc, e: MatchEvent): string | null {
  if (!NOTABLE.has(e.type)) return null; const h = s.cfg.home.short || s.cfg.home.name, a = s.cfg.away.short || s.cfg.away.name; const sc = `${h} ${e.score[0]}–${e.score[1]} ${a}`; const who = e.playerName || '';
  const m = `${e.minute}${e.extra ? '+' + e.extra : ''}'`;
  switch (e.type) {
    case 'goal': case 'penaltyScored': return `⚽ ${m} ${who} · ${sc}`;
    case 'red': return `🟥 ${m} ${who} · ${tr() ? 'kırmızı kart' : 'red card'}`;
    case 'secondYellow': return `🟥 ${m} ${who} · ${tr() ? 'ikinci sarı' : 'second yellow'}`;
    case 'injury': return `🩹 ${m} ${who} · ${tr() ? 'sakatlık' : 'injury'}`;
    case 'halftime': return `⏱ ${tr() ? 'İlk yarı bitti' : 'Half-time'} · ${sc}`;
    case 'fulltime': return `🏁 ${tr() ? 'Maç bitti' : 'Full-time'} · ${sc}`;
  }
  return null;
}

/** Maçı başlatır ya da (aynı maç) kaldığı yerden döndürür. Başka maç sürerken ikinci maç engellenir. */
export function start(fixtureId: string, now = Date.now()): { ok: boolean; error?: 'other_active' | 'no_fixture' | 'no_save' | 'played'; svc?: Svc } {
  const save = useStore.getState().save as G.Save | null; if (!save) return { ok: false, error: 'no_save' };
  if (svc && !svc.finished) return svc.fixtureId === fixtureId ? { ok: true, svc } : { ok: false, error: 'other_active' };
  const fx = save.fixtures.find((f) => f.id === fixtureId); if (!fx) return { ok: false, error: 'no_fixture' }; if (fx.played) return { ok: false, error: 'played' };
  const cfg = G.matchConfig(save, fx); const engine = new MatchEngine(cfg); const frame = engine.frame();
  svc = { id: fx.id, fixtureId: fx.id, cfg, engine, side: fx.home === G.MY_ID ? 'home' : 'away', events: [], speed: 1, paused: false, panelPause: false, tps: SPEED[save.watch] || 4, acc: 0, lastWall: now, startedAt: now, prev: frame, cur: frame, finished: false, applied: false, handedOff: false, lastEventAt: now };
  LIVE.id = fx.id; LIVE.engine = engine; LIVE.cfg = cfg; LIVE.events = svc.events; LIVE.speed = 1;
  if (save.watch === 'fast') { quick(now); return { ok: true, svc: svc! }; }
  if (typeof setInterval !== 'undefined' && !timer) timer = setInterval(() => advance(), 250);
  bump(); return { ok: true, svc };
}

/** Duvar saatine göre ilerlet. Ekran açık olmasa da timer çağırır; tarayıcı kısıtlamasından dönüşte (visibilitychange) çağrılır. */
export function advance(now = Date.now()) {
  const s = svc; if (!s || s.finished) return; const dt = Math.max(0, (now - s.lastWall) / 1000); s.lastWall = now;
  if (s.paused || s.panelPause) return;
  s.acc += Math.min(dt, 3600) * s.tps * s.speed; let n = 0; const evs: MatchEvent[] = [];
  while (s.acc >= 1 && !s.engine.done && n < 4000) { s.acc -= 1; const r = s.engine.step(); s.prev = s.cur; s.cur = r.frame; for (const e of r.events) evs.push(e); n++; }
  if (n) {
    if (evs.length) { s.events = [...evs.slice().reverse(), ...s.events].slice(0, 300); LIVE.events = s.events; s.lastEventAt = now; evSubs.forEach((f) => f(evs)); notifyBackground(s, evs); }
    LIVE.speed = s.speed; bump();
  }
  if (s.engine.done) finalize();
}
function notifyBackground(s: Svc, evs: MatchEvent[]) { const st = useStore.getState(); if (st.screen === 'live') return; for (const e of evs) { const m = toastFor(s, e); if (m) st.notify(m); } }

/** Sonucu TEK kez uygular (fikstür 'played' ise bir daha asla). */
export function finalize() {
  const s = svc; if (!s || s.finished) return; s.finished = true; if (timer) { clearInterval(timer); timer = null; }
  const res = s.engine.result(); s.result = res; LIVE.id = undefined; LIVE.engine = undefined;
  if (!s.applied) { s.applied = true; useStore.getState().mutate((x: G.Save) => { const f = x.fixtures.find((q) => q.id === s.fixtureId); if (!f || f.played) return; return G.finishMyMatch(x, f, res); }); }
  bump();
}
export function setPaused(p: boolean) { if (svc && !svc.finished) { svc.paused = p; svc.lastWall = Date.now(); bump(); } }
export function setPanel(open: boolean) { if (svc && !svc.finished) { svc.panelPause = open; svc.lastWall = Date.now(); bump(); } }
export function setSpeed(x: number) { if (svc) { svc.speed = x; LIVE.speed = x; bump(); } }
/** Çıkış seçenekleri */
export const background = () => { if (svc && !svc.finished) { svc.paused = false; svc.panelPause = false; svc.lastWall = Date.now(); bump(); } };
export function handoff() { const s = svc; if (!s || s.finished) return false; (s.engine.sides[s.side].setup as any).mode = 'auto'; s.handedOff = true; background(); return true; }
export function quick(now = Date.now()) { const s = svc; if (!s || s.finished) return null; s.engine.runToEnd(); s.lastWall = now; finalize(); return s.result!; }
/** Rapor açıldıktan sonra servis temizlenir (sonuç zaten uygulanmıştır). */
export function dismiss() { if (svc?.finished) { svc = null; bump(); } }
/** Test/oturum kapanışı: servisi sıfırla. */
export function reset() { if (timer) { clearInterval(timer); timer = null; } svc = null; LIVE.id = undefined; LIVE.engine = undefined; bump(); }

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') advance(); });
