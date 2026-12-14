// V4.0.2: Ana ekran widget'ı (Android). "Sonraki maç" verisi yerel kayıttan hesaplanır, yerel Capacitor eklentisi ile widget'a yazılır.
// Widget'a basınca futbolimp://match açılır → Maçlar sekmesi. Widget verisi herkese açık değildir (yalnız takım adları, saat); gizli veri yok.
import { useStore } from './store';
import * as G from './state';
export type WidgetData = { v: 1; has: boolean; home: string; away: string; mine: 'home' | 'away'; comp: string; round: number; kickoffMs: number; ready: boolean; club: string; c1: string; c2: string; lang: string };
export const WIDGET_URL = 'futbolimp://match';
const asHex = (c: any, d: string) => (typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : d);
/** Saf fonksiyon: kayıttan widget verisi. Maç yoksa (sezon bitti / takım yok) has=false. Kalan süre gerçek maç takvimiyle aynı kaynaktan (nextMatchEta). */
export function buildWidgetData(s: G.Save | null | undefined, now = Date.now()): WidgetData {
  const empty: WidgetData = { v: 1, has: false, home: '', away: '', mine: 'home', comp: '', round: 0, kickoffMs: 0, ready: false, club: '', c1: '#142640', c2: '#f0c75a', lang: s?.lang || 'tr' };
  try {
    if (!s || !(s as any).club || (s as any).pendingClub) return empty; const f = G.myFixture(s); if (!f || f.played) return empty;
    const e = G.nextMatchEta(s, now); if (!e) return empty; const me = G.clubDef(s, G.MY_ID), h = G.clubDef(s, f.home), a = G.clubDef(s, f.away); const cols = ((me as any).colors || []) as string[];
    return { v: 1, has: true, home: h.name, away: a.name, mine: f.home === G.MY_ID ? 'home' : 'away', comp: s.lang === 'en' ? 'League' : 'Lig', round: f.round, kickoffMs: e.realMs > 0 ? now + Math.round(e.realMs) : 0, ready: e.realMs <= 0, club: me.name, c1: asHex(cols[0], '#142640'), c2: asHex(cols[1], '#f0c75a'), lang: s.lang || 'tr' };
  } catch { return empty; }
}
let last = '', t: any = null;
async function push(d: WidgetData) {
  try { const { Capacitor, registerPlugin } = await import('@capacitor/core'); if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return; await registerPlugin<{ update(d: WidgetData): Promise<void> }>('NextMatchWidget').update(d); } catch { /* eklenti yok / web */ }
}
/** Kayıt değişince (en çok 5 sn'de bir, yalnız içerik değişirse; zaman damgası 20 sn'lik dilimlere yuvarlanır) widget'ı günceller. */
export function installWidgetSync() {
  const run = () => { const d = buildWidgetData(useStore.getState().save as G.Save | null); d.kickoffMs = d.kickoffMs ? Math.round(d.kickoffMs / 20_000) * 20_000 : 0; const j = JSON.stringify(d); if (j === last) return; last = j; void push(d); };
  const sched = () => { if (t) return; t = setTimeout(() => { t = null; run(); }, 5000); };
  const un = useStore.subscribe(sched); const vis = () => { if (document.hidden) { last = ''; run(); } }; document.addEventListener('visibilitychange', vis); run();
  return () => { un(); document.removeEventListener('visibilitychange', vis); if (t) clearTimeout(t); };
}
