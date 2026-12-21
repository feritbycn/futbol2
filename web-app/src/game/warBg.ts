// V4.3.172: Klan maçı (savaş eşleşmesi) canlı oynatıcı — SUNUCU SAATİNE bağlı, ekrandan bağımsız arka planda çalışır.
// Sonuç sunucuda belirlenir; burada aynı motor yalnız görüntü için, maçın başlangıç zamanından (m.at) geçen süreye göre ilerletilir.
// Böylece ekrandan çıkıp tekrar girince, listede ve üst çubukta HER YERDE aynı anki skor/dakika görünür; goller bildirim olarak gelir.
import { MatchEngine, type MatchConfig, type Frame, type MatchEvent } from '@fi/match-engine';
import { getLang } from '../i18n';
import { useStore } from './store';

export const WAR_LIVE_MS = 120_000; export const WAR_TICKS = 900; // clanWars.LIVE_MS ile aynı: maç 2 dk gerçek süre
export interface WarBgSide { short: string; name: string; crest?: any }
export interface WarBg { key: string; cfg: MatchConfig; side: 'home' | 'away'; title: string; at: number; skew: number; e: MatchEngine; prev: Frame; cur: Frame; evs: MatchEvent[]; ticks: number; done: boolean; readonly acc: number; home: WarBgSide; away: WarBgSide; notified: boolean }
let cur: WarBg | null = null; let timer: any = null; let ver = 0; const subs = new Set<() => void>();
const bump = () => { ver++; subs.forEach((f) => f()); };
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const version = () => ver;
/** Aktif (bitmemiş) klan maçı; üst çubuk yalnız bunu gösterir. */
export const getActive = (): WarBg | null => (cur && !cur.done ? cur : null);
/** Bitmiş olsa da son klan maçı (ekran açıkken sonuç görünsün). */
export const getAny = (): WarBg | null => cur;
const nowS = (b: WarBg) => Date.now() + b.skew;
export const targetTicks = (b: WarBg) => Math.max(0, Math.min(WAR_TICKS, ((nowS(b) - b.at) / WAR_LIVE_MS) * WAR_TICKS));
/** Çizim için tik içi kesir (0..1). */
export const fracOf = (b: WarBg) => (b.done ? 0 : targetTicks(b) - Math.floor(targetTicks(b)));
const tr = () => getLang() === 'tr';

function advance(b: WarBg, silent: boolean) {
  const want = Math.floor(targetTicks(b)); const out: MatchEvent[] = []; let g = 0;
  while (!b.e.done && b.ticks < want && g++ < 2000) { const st = b.e.step(); b.ticks++; b.prev = b.cur; b.cur = st.frame; for (const ev of st.events) out.push(ev); }
  if (out.length) b.evs = [...out.slice().reverse(), ...b.evs].slice(0, 300);
  if (!silent) for (const ev of out) if (ev.type === 'goal' || ev.type === 'penaltyScored') {
    const mine = ev.side === b.side; const sc = ev.score; const hs = b.home.short, as = b.away.short;
    useStore.getState().notify(tr() ? `⚽ Klan maçı ${mine ? 'GOL!' : 'rakip golü'} ${hs} ${sc[0]}–${sc[1]} ${as} (${ev.minute}')` : `⚽ Clan match ${mine ? 'GOAL!' : 'opponent goal'} ${hs} ${sc[0]}–${sc[1]} ${as} (${ev.minute}')`);
  }
  if (b.e.done || b.ticks >= WAR_TICKS) { if (!b.e.done) { let k = 0; while (!b.e.done && k++ < 400) { const st = b.e.step(); b.prev = b.cur; b.cur = st.frame; } } b.done = true; if (!silent && !b.notified) { b.notified = true; const sc = b.e.score as [number, number]; useStore.getState().notify(tr() ? `Klan maçı bitti: ${b.home.short} ${sc[0]}–${sc[1]} ${b.away.short}` : `Clan match over: ${b.home.short} ${sc[0]}–${sc[1]} ${b.away.short}`); } }
  bump();
}
export function startWarBg(p: { key: string; cfg: MatchConfig; side: 'home' | 'away'; title?: string; at?: number; skew?: number; tags?: [string, string]; crests?: [any, any] }): WarBg | null {
  if (cur && cur.key === p.key) return cur;
  try {
    const c: any = JSON.parse(JSON.stringify(p.cfg)); for (const k of ['home', 'away'] as const) { c[k].short ||= String(c[k].name || k).slice(0, 3).toUpperCase(); c[k].color ||= k === 'home' ? '#2b6cb0' : '#c53030'; }
    const homeShort = p.tags?.[0] ? String(p.tags[0]).toUpperCase() : c.home.short, awayShort = p.tags?.[1] ? String(p.tags[1]).toUpperCase() : c.away.short;
    c.home.short = homeShort; c.away.short = awayShort; /* V4.3.172: üst bar / istatistik kısaltması takım adının ilk 3 harfi değil KLAN ETİKETİ */
    const e = new MatchEngine(c); const f = e.frame(); const at = p.at && p.at > 0 ? p.at : Date.now() + (p.skew || 0);
    const b: WarBg = { key: p.key, cfg: c, side: p.side, title: p.title || (tr() ? 'Klan Savaşı' : 'Clan War'), at, skew: p.skew || 0, e, prev: f, cur: f, evs: [], ticks: 0, done: false, get acc() { return fracOf(this as WarBg); }, home: { short: homeShort, name: c.home.name, crest: p.crests?.[0] }, away: { short: awayShort, name: c.away.name, crest: p.crests?.[1] }, notified: false };
    cur = b; advance(b, true); /* açılışta yakalama sessiz */
    if (timer) clearInterval(timer);
    timer = setInterval(() => { const x = cur; if (!x || x.done) { clearInterval(timer); timer = null; return; } advance(x, false); }, 700);
    return b;
  } catch { return null; }
}
export const stopWarBg = () => { if (timer) clearInterval(timer); timer = null; cur = null; bump(); };
