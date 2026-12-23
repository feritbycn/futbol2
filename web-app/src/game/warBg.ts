// V4.3.172: Klan maçı (savaş eşleşmesi) canlı oynatıcı — SUNUCU SAATİNE bağlı, ekrandan bağımsız arka planda çalışır.
// Sonuç sunucuda belirlenir; burada aynı motor yalnız görüntü için, maçın başlangıç zamanından (m.at) geçen süreye göre ilerletilir.
// Böylece ekrandan çıkıp tekrar girince, listede ve üst çubukta HER YERDE aynı anki skor/dakika görünür; goller bildirim olarak gelir.
import { MatchEngine, type MatchConfig, type Frame, type MatchEvent } from '@fi/match-engine';
import { getLang } from '../i18n';
import { useStore } from './store';
import * as MT from './matchToasts';
import { RemoteMatch, type NetRef } from './warNet';

export const WAR_LIVE_MS = 120_000; export const WAR_TICKS = 900; // clanWars.LIVE_MS ile aynı: maç 2 dk gerçek süre
export interface WarBgSide { short: string; name: string; crest?: any }
export interface WarBg { key: string; cfg: MatchConfig; side: 'home' | 'away'; title: string; at: number; skew: number; e: MatchEngine; /** V4.3.206: sunucuda canlı süren maç (varsa `e` onun görünümüdür) */ net?: RemoteMatch; tags?: [string, string]; prev: Frame; cur: Frame; evs: MatchEvent[]; ticks: number; done: boolean; readonly acc: number; home: WarBgSide; away: WarBgSide; notified: boolean }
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

/** V4.3.180: klan maçı olayları normal lig maçlarındaki üst-orta bildirim sistemiyle (MatchToast) gösterilir; ortada "Tamam" isteyen pencere yoktur. */
function clanToast(b: WarBg, evs: MatchEvent[]) {
  if (!evs.length) return; const st = useStore.getState(); const mode = ((st.save as any)?.settings?.matchNotif || 'compact') as MT.MNMode; if (mode === 'off' || mode === 'strip') return;
  const c: MT.Ctx = { mySide: b.side, home: b.home.short, away: b.away.short, tr: tr(), clan: true };
  MT.ingest(evs.slice().sort((x, y) => x.tick - y.tick).map((e) => ({ key: `war:${b.key}:${e.tick}:${e.type}:${e.playerId || ''}:${e.side}`, type: e.type, side: e.side, minute: e.minute, extra: e.extra, pid: undefined, playerName: e.playerName, otherName: e.type === 'goal' || e.type === 'penaltyScored' ? e.assistName : e.otherName, data: e.data as any, score: e.score as [number, number], until: e.type === 'halftime' && b.net?.hold?.kind === 'half' ? b.net.hold.until - b.net.skew : undefined })), c, mode);
}
function advance(b: WarBg, silent: boolean) {
  const want = Math.floor(targetTicks(b)); const out: MatchEvent[] = []; let g = 0;
  while (!b.e.done && b.ticks < want && g++ < 2000) { const st = b.e.step(); b.ticks++; b.prev = b.cur; b.cur = st.frame; for (const ev of st.events) out.push(ev); }
  if (out.length) b.evs = [...out.slice().reverse(), ...b.evs].slice(0, 300);
  if (!silent) clanToast(b, out);
  if (b.e.done || b.ticks >= WAR_TICKS) { if (!b.e.done) { let k = 0; const rest: MatchEvent[] = []; while (!b.e.done && k++ < 400) { const st = b.e.step(); b.prev = b.cur; b.cur = st.frame; for (const ev of st.events) rest.push(ev); } if (!silent) clanToast(b, rest); } b.done = true; b.notified = true; /* V4.3.184: 'Tamam' açılır penceresi kaldırıldı; maç sonu bildirimi üstten kayan kart (fulltime) ile gelir */ }
  bump();
}
export function startWarBg(p: { key: string; cfg: MatchConfig; side: 'home' | 'away'; title?: string; at?: number; skew?: number; tags?: [string, string]; crests?: [any, any] }): WarBg | null {
  if (cur && cur.key === p.key && !cur.net) return cur; cur?.net?.stop();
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
/** Sunucuda canlı süren klan maçını izlemeye başlar (aynı maç ikinci kez açılmaz). */
export function startWarNet(p: { ref: NetRef; key: string; side: 'home' | 'away'; title?: string; tags?: [string, string]; crests?: [any, any] }): WarBg {
  if (cur && cur.key === p.key && cur.net) { if (p.crests?.[0]) { cur.home.crest = p.crests[0]; cur.away.crest = p.crests[1]; } return cur; } cur?.net?.stop(); if (timer) clearInterval(timer);
  let b: WarBg; const net: RemoteMatch = new RemoteMatch(p.ref, (evs) => clanToast(b, evs), bump); const team = (k: 0 | 1) => ({ name: p.tags?.[k] || '', short: String(p.tags?.[k] || (k ? 'DEP' : 'EV')).toUpperCase(), color: k ? '#c53030' : '#2b6cb0', lineup: [], bench: [] });
  b = { key: p.key, cfg: { id: p.key, seed: 0, home: team(0), away: team(1) } as any, side: p.side, title: p.title || (tr() ? 'Klan Savaşı' : 'Clan War'), at: 0, skew: 0, e: net as any, net, tags: p.tags, get prev() { return net.prev; }, set prev(_v) { /* sunucu kareleri */ }, get cur() { return net.cur; }, set cur(_v) { /* */ }, get evs() { return net.evs; }, set evs(_v) { /* */ }, ticks: 0, get done() { return net.done; }, set done(_v) { /* */ }, get acc() { return Math.min(1, net.acc); }, home: { short: team(0).short, name: '', crest: p.crests?.[0] }, away: { short: team(1).short, name: '', crest: p.crests?.[1] }, notified: false } as WarBg;
  cur = b; net.start(); timer = setInterval(() => { const x = cur; if (!x?.net || x.net.done) { clearInterval(timer); timer = null; bump(); return; } if (x.net.info && !x.home.name) { x.home.name = x.net.info.home.name; x.away.name = x.net.info.away.name; (x.cfg.home as any).name = x.home.name; (x.cfg.away as any).name = x.away.name; } x.net.pump(); if (x.net.min > 45) MT.endHalftime(); bump(); }, 250);
  bump(); return b;
}
/** Ekranı açmak için gereken parametreler (üst çubuk ve bildirim dokunuşu ortak). */
export const openParams = (b: WarBg) => ({ cfg: b.cfg, side: b.side, title: b.title, key: b.key, at: b.at, skew: b.skew, tags: [b.home.short, b.away.short] as [string, string], crests: [b.home.crest, b.away.crest] as [any, any], ...(b.net ? { net: b.net.ref } : {}) });
export const stopWarBg = () => { cur?.net?.stop(); if (timer) clearInterval(timer); timer = null; cur = null; bump(); };
