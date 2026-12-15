// V4.0.2: Android ana ekran widget'ı (2x2 / 4x2 / 4x3). Native taraf YALNIZ okur: bu dosya yerel kayıttan (otoriter maç takvimi/MD/MS) snapshot üretir.
// Widget maç başlatmaz, takvimi ilerletmez, ödül/XP vermez. Gizli veri (token, e-posta, bakiye, cihaz kimliği) snapshot'a girmez.
import { emblemSvg, teamLogoPath } from '@fi/shared';
import { useStore } from './store';
import * as G from './state';
import * as MD from './matchday';
import * as V34 from './v34';
import * as TR from './train';
import * as Cal from './calendar';
import { nextMatchInfo } from './nextMatch';
export type WState = 'login' | 'none' | 'upcoming' | 'lineups' | 'ready' | 'live' | 'finished';
export type WidgetData = {
  v: 2; state: WState; owner: string; demo: boolean; fixtureId: string; home: string; away: string; hs: string; as: string; mine: 'home' | 'away'; comp: string; round: number; gameDate: string; venue: 'home' | 'away' | '';
  leftMs: number; snapAt: number; hGen: number; aGen: number; prep: string; fit: number; training: number; hScore: number; aScore: number; minute: number; ht: boolean; lang: string; hKey: string; aKey: string;
};
export const WIDGET_URL = 'futbolimp://match';
const hash = (x: string) => { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const blank = (lang = 'tr'): WidgetData => ({ v: 2, state: 'login', owner: '', demo: false, fixtureId: '', home: '', away: '', hs: '', as: '', mine: 'home', comp: '', round: 0, gameDate: '', venue: '', leftMs: 0, snapAt: 0, hGen: 0, aGen: 0, prep: '', fit: -1, training: 0, hScore: 0, aScore: 0, minute: 0, ht: false, lang, hKey: '', aKey: '' });
/** Saf fonksiyon: kayıttan snapshot. kickoff = oyunun tek otoriter kaynakları (MD.view.kickoffAt / nextMatchEta); yeni zamanlayıcı yok. */
export function buildWidgetData(s: G.Save | null | undefined, now = Date.now(), live?: { fixtureId: string; hScore: number; aScore: number; minute: number; ht: boolean } | null): WidgetData {
  const lang = s?.lang || 'tr'; const d = blank(lang);
  try {
    if (!s || !(s as any).club || (s as any).pendingClub) return d; d.state = 'none'; d.owner = hash(`${(s as any).username || ''}|${(s as any).club?.name || ''}|${(s as any).id || ''}`); d.demo = !!((s as any).demo || (s as any).guest && !(s as any).online);
    const me = G.clubDef(s, G.MY_ID); const xi = s.lineupIds.map((x) => s.players.find((p) => p.id === x)).filter(Boolean) as G.Save['players']; d.fit = xi.length ? Math.round(xi.reduce((a, p) => a + p.fitness, 0) / xi.length) : -1; d.training = TR.jobs(s).filter((j) => j.kind === 'train').length;
    const lf = G.myFixture(s); const nm0 = nextMatchInfo(s, now); const nm = nm0 && !(lf && lf.played && nm0.comp === 'league') ? nm0 : null; /* oynanan lig maçı sonucu, sıradaki maç belirene kadar 'finished' gösterilir */ const f = nm ? ({ id: nm.fixtureId, home: nm.home, away: nm.away, round: nm.round, played: false } as any) : lf; if (!f) return d; /* Aşama 60: lig + tüm kupalar — uygulamanın tek ortak sıradaki-maç kaynağı */ const h = G.clubDef(s, f.home), a = G.clubDef(s, f.away); const isHome = f.home === G.MY_ID;
    Object.assign(d, { fixtureId: f.id, home: h.name, away: a.name, hs: h.short || h.name.slice(0, 3).toUpperCase(), as: a.short || a.name.slice(0, 3).toUpperCase(), mine: isHome ? 'home' : 'away', venue: isHome ? 'home' : 'away', comp: nm ? (nm.comp === 'league' ? (lang === 'en' ? 'League' : 'Lig') : `${nm.compName} · ${nm.stage}`) : (lang === 'en' ? 'League' : 'Lig'), round: nm && nm.comp === 'cup' ? 0 : f.round, hKey: hash(`${h.id}|${h.colors?.join()}|${JSON.stringify(h.emblem)}|${h.logo || ''}`), aKey: hash(`${a.id}|${a.colors?.join()}|${JSON.stringify(a.emblem)}|${a.logo || ''}`) });
    const avg = xi.length ? Math.round((xi.reduce((q, p) => q + p.ovr, 0) / xi.length) * 10) / 10 : 0; d.hGen = isHome ? avg : (a as any).baseOvr || 0; d.aGen = isHome ? (a as any).baseOvr || 0 : avg;
    try { const md = Cal.calRead(s); const dayNo = nm ? nm.day : S_matchDay(f.round); d.gameDate = G_dateShort(s, dayNo, lang); void md; } catch { /* */ }
    try { const pl = V34.prepList(s, f.id, f as any); d.prep = `${pl.done}/${pl.applicable}`; } catch { /* */ }
    if (f.played) { d.state = 'finished'; d.hScore = f.hg ?? 0; d.aScore = f.ag ?? 0; return d; }
    if (live && live.fixtureId === f.id) { d.state = 'live'; d.hScore = live.hScore; d.aScore = live.aScore; d.minute = live.minute; d.ht = live.ht; d.snapAt = now; return d; }
    const view = MD.view(s, now); const e = G.nextMatchEta(s, now); d.snapAt = now;
    if (view.status === 'READY_WAITING_USER' || view.ready) { d.state = 'ready'; d.leftMs = 0; return d; }
    d.leftMs = view.kickoffAt ? Math.max(0, view.kickoffAt - now) : e && e.realMs > 0 ? Math.round(e.realMs) : 0; if (!d.leftMs && e && e.realMs <= 0) { d.state = 'ready'; return d; }
    d.state = view.locked ? 'lineups' : 'upcoming'; return d;
  } catch { return d; }
}
import * as S from '@fi/shared';
const S_matchDay = (r: number) => S.matchDay(r); const G_dateShort = (s: G.Save, day: number, lang: string) => Cal.dateShort(s, day, lang as any);
// ---- Arma bitmap'i (96 px PNG): mevcut oyun armasından (kayıtlı logo varsa onu, yoksa üretilen SVG arma) ----
const eCache = new Map<string, Promise<string>>();
async function emblemPng(club: { colors: [string, string]; emblem: { shape: number; icon: number; pattern: number }; logo?: string }, key: string): Promise<string> {
  if (eCache.has(key)) return eCache.get(key)!;
  const p = (async () => { try {
    const url = club.logo ? `./assets/${teamLogoPath(club.logo)}` : URL.createObjectURL(new Blob([emblemSvg({ ...club.emblem, c1: club.colors[0], c2: club.colors[1], size: 96 })], { type: 'image/svg+xml' }));
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d')!; const r = Math.min(96 / img.width, 96 / img.height); g.drawImage(img, (96 - img.width * r) / 2, (96 - img.height * r) / 2, img.width * r, img.height * r); return c.toDataURL('image/png').split(',')[1] || '';
  } catch { return ''; } })(); eCache.set(key, p); return p;
}
type Bridge = { update(d: any): Promise<void>; clear(): Promise<void>; pin(o: { kind: string }): Promise<{ ok: boolean; reason?: string }>; status(): Promise<{ supported: boolean; pinSupported: boolean; counts: Record<string, number>; updatedAt: number }> };
// Capacitor eklenti nesnesi bir Proxy: bir Promise'ten doğrudan döndürülürse .then çağrılır ve hata verir. Bu yüzden kutuya sarılır.
type Box = { p: Bridge };
let bridge: Box | null | undefined;
async function getBridge(): Promise<Box | null> { if (bridge !== undefined) return bridge; try { const { Capacitor, registerPlugin } = await import('@capacitor/core'); bridge = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android' ? { p: registerPlugin<Bridge>('NextMatchWidget') } : null; } catch { bridge = null; } return bridge; }
export const widgetSupported = async () => !!(await getBridge());
export const widgetStatus = async () => { const b = await getBridge(); try { return b ? await b.p.status() : null; } catch { return null; } };
export const widgetPin = async (kind: '2x2' | '4x2' | '4x3') => { const b = await getBridge(); if (!b) return { ok: false, reason: 'unsupported' }; try { return await b.p.pin({ kind }); } catch { return { ok: false, reason: 'error' }; } };
let last = '', t: any = null, lastOwner = '';
async function push() {
  const b = await getBridge(); if (!b) return; const st = useStore.getState(); const s = st.save as G.Save | null;
  let live: any = null; try { const MS = await import('./matchservice'); const sv = MS.get(); if (sv && !sv.finished) { const sc = MS.visibleScore(); live = { fixtureId: sv.fixtureId, hScore: sc[0], aScore: sc[1], minute: Math.floor((sv as any).engine?.minute || 0), ht: !!(sv as any).holdKind }; } } catch { /* */ }
  const d = buildWidgetData(s, Date.now(), live); const j = JSON.stringify({ ...d, snapAt: 0, leftMs: Math.round(d.leftMs / 15_000) }); if (j === last) return; last = j;
  if (lastOwner && d.owner !== lastOwner) { try { await b.p.clear(); } catch { /* */ } } lastOwner = d.owner;
  const out: any = { ...d }; if (s && d.state !== 'login' && d.fixtureId) { const nm = nextMatchInfo(s, Date.now()); const f = nm ? { home: nm.home, away: nm.away } : G.myFixture(s)!; const h = G.clubDef(s, f.home), a = G.clubDef(s, f.away); out.hPng = await emblemPng(h as any, d.hKey); out.aPng = await emblemPng(a as any, d.aKey); }
  try { await b.p.update(out); } catch { /* eklenti yok */ }
}
/** Kayıt değişince (≤5 sn'de bir, yalnız içerik değişirse), uygulama arka plana geçince ve çıkış/hesap değişiminde snapshot yazar. */
export function installWidgetSync() {
  const sched = () => { if (t) return; t = setTimeout(() => { t = null; void push(); }, 5000); };
  const un = useStore.subscribe(sched); const vis = () => { if (document.hidden) { last = ''; void push(); } }; document.addEventListener('visibilitychange', vis); void push();
  return () => { un(); document.removeEventListener('visibilitychange', vis); if (t) clearTimeout(t); };
}
