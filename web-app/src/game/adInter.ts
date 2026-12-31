// V4.3.154 — Zorunlu GEÇİŞ reklamı. Yalnız maç sonucu (Report) ekranından çıkarken, tamamlanan her N. maçta (varsayılan 7), seviye ≥ başlangıç (varsayılan 6).
// Ödüllü reklam sistemi (ads.ts) DEĞİŞMEZ. Reklam, sonuç ekranındayken ÖNCEDEN yüklenir; çıkışta hazırsa gösterilir, hazır değilse ATLANIR (ilerleme asla beklemez/engellenmez).
// Reklam kaldırma hakkı SUNUCUDAN doğrulanır (telefon saatine güvenilmez); doğrulanamazsa reklam gösterilmez. Sunucuya ulaşılamazsa/yüklenemezse oyun aynen devam eder.
import { useStore } from './store';
import { api, getSess } from './online';
import { nativePlugin, isTest, initAds } from './ads';
import { adPaused } from './adPause';
import { readCfg, writeCfg, writeEnt, adxDue, type AdxCfg } from './adxCount';

const TEST_INTER = 'ca-app-pub-3940256099942544/1033173712'; // Google resmi test geçiş birimi
export interface AdxEnt { active: boolean; permanent: boolean; until: number; remainingMs: number }
export interface PubCfg extends AdxCfg { sale: Record<string, boolean>; billing: boolean; serverNow: number; skus: { sku: string; days: number; permanent: boolean }[] }
let ready = false, loading = false;
/** Sunucudan ayar (3 sn zaman aşımı). Ağ yoksa null → reklam gösterilmez. */
export async function loadCfg(): Promise<PubCfg | null> {
  try { const r = await api<PubCfg>('GET', '/api/adfree/cfg', undefined, undefined, { timeoutMs: 3000 }); if (!r.ok || !r.data) return null; const d = r.data; writeCfg({ enabled: d.enabled !== false, startLevel: d.startLevel, every: d.every, unitId: String(d.unitId || '') }); return d; } catch { return null; }
}
/** Hesabın reklam kaldırma hakkı (sunucu saati). Misafir/oturumsuz: hak yok. Ulaşılamazsa null. */
export async function loadEnt(): Promise<AdxEnt | null> {
  if (!getSess()) return { active: false, permanent: false, until: 0, remainingMs: 0 };
  try { const r = await api<any>('GET', '/api/adfree/me', undefined, undefined, { timeoutMs: 3000 }); if (!r.ok || !r.data?.ent) return null; const e = r.data.ent as AdxEnt; writeEnt({ perm: !!e.permanent, until: Number(e.until) || 0, off: Number(r.data.serverNow) - Date.now() }); return e; } catch { return null; }
}
const save = () => useStore.getState().save as any;
const resetN = () => { try { useStore.getState().mutate((x: any) => { x.adx = { n: 0, free: x.adx?.free }; }); } catch { /* */ } };
export const unitFor = (c: AdxCfg): string => (isTest() ? TEST_INTER : String(((import.meta as any).env?.VITE_ADMOB_INTERSTITIAL_UNIT) || '') || c.unitId);
/** Sonuç ekranına girilince: sıra geldiyse reklamı arka planda yükle. Hiçbir adım ilerlemeyi bekletmez. */
export async function preload(): Promise<boolean> {
  if (ready || loading) return ready; const s = save(); if (!s || adPaused('inter') || s.screen === 'live' || (s.screen as string) === 'arenaMatch' || !adxDue(s)) return false; loading = true;
  try {
    const cfg = await loadCfg(); if (!cfg || !cfg.enabled || (s.managerLevel || 1) < cfg.startLevel) return false;
    const p = nativePlugin(); const unit = unitFor(cfg); if (!p || !unit) return false;
    const e = await loadEnt(); if (!e) return false; if (e.active) { resetN(); return false; } // reklam kaldırma aktif: gösterme, sayaç sıfır
    await initAds(p); await p.prepareInterstitial({ adId: unit, isTesting: isTest() }); ready = true; return true;
  } catch { return false; } finally { loading = false; }
}
/** Sonuç ekranından çıkışta: hazırsa göster (sayaç sıfırlanır); değilse hiçbir şey yapma (sayaç korunur, sonraki maçta yeniden denenir). */
export async function showIfReady(): Promise<boolean> {
  if (!ready || adPaused('inter')) return false; ready = false; const p = nativePlugin(); if (!p) return false;
  try { await p.showInterstitial(); resetN(); return true; } catch { return false; } // gösterim hatası ilerlemeyi etkilemez
}
let started = false;
export function startInterstitial() {
  if (started) return; started = true;
  useStore.subscribe((st: any, prev: any) => { if (st.screen === prev.screen) return; if (st.screen === 'report') void preload(); else if (prev.screen === 'report') void showIfReady(); });
}
export const __reset = () => { ready = false; loading = false; started = false; };
