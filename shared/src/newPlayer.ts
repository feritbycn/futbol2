import type { Player, AttrKey } from './types';
import { ALL_ATTRS } from './types';
import { computeOvr } from './ratings';
/** V4.0.7 Aşama 25: rakip kadrosunun TÜM özelliklerini d puan kaydırır (yalnız kurulum; maç motoru/skor değişmez). d>0 güçlendirir, d<0 zayıflatır. Girdiyi değiştirmez. */
export function shiftPlayers(players: Player[], d: number): Player[] {
  if (!d) return players; const r = Math.round(d * 100) / 100;
  return players.map((p) => { const attrs = { ...p.attrs } as Record<AttrKey, number>; for (const k of ALL_ATTRS) attrs[k] = Math.max(1, Math.min(99, attrs[k] + r)); return { ...p, attrs, ovr: computeOvr(attrs, p.position) }; });
}
export interface NpCfg {
  enabled: boolean; matches: number;
  /** i. korumalı maçta hedeflenen "kendi gücüm − rakip gücü" farkı (etkin güç puanı). Simülasyonla kalibre edilir; sonuç zarına doğrudan uygulanmaz. */
  gaps: number[];
  /** Raporlama/izleme için hedef galibiyet olasılığı (%). */
  targets: number[];
  /** Aşama 26: i. kariyer maçından önce bekleme (saniye), hesap başına bir kez; 11. maç ve sonrası normal süre. */
  delaysSec: number[];
  /** Aşama 26: ödül oranı % (galibiyet/beraberlik/mağlubiyet) — yalnız korumalı dönemde. */
  /** Ödül oranı yalnız true iken uygulanır (varsayılan kapalı: mevcut XP korunur). */
  rewardEnabled: boolean;
  rewardPct: { win: number; draw: number; loss: number };
  /** Aşama 26: art arda mağlubiyette erken destek (korumalı dönemde). */
  earlySupportLosses: number;
  /** Aşama 27: ilk N korumalı maçta zorunlu reklam yok (her zaman); ödüllü reklam isteğe bağlı. */
  noForcedAdsMatches: number;
  version: number; updatedAt?: number; by?: string;
}
export const NP_DEFAULTS: NpCfg = { enabled: true, rewardEnabled: false, matches: 10, gaps: [17, 14.5, 12.3, 11.2, 10, 8.8, 7, 6.3, 5.4, 5.4], targets: [90, 85, 80, 75, 70, 65, 60, 55, 50, 50], delaysSec: [0, 0, 60, 180, 300, 600, 600, 600, 600, 600], rewardPct: { win: 100, draw: 65, loss: 35 }, earlySupportLosses: 2, noForcedAdsMatches: 10, version: 1 };
/** Doğrulama: hatalar listesi (boş = geçerli). */
export function validateNp(c: Partial<NpCfg>): string[] {
  const e: string[] = []; const n = c.matches ?? NP_DEFAULTS.matches; if (!Number.isInteger(n) || n < 0 || n > 30) e.push('matches');
  const arr = (k: 'gaps' | 'targets' | 'delaysSec', lo: number, hi: number) => { const v = c[k]; if (v === undefined) return; if (!Array.isArray(v) || v.length !== n || v.some((x) => typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi)) e.push(k); };
  arr('gaps', -20, 40); arr('targets', 0, 100); arr('delaysSec', 0, 3600);
  if (c.rewardEnabled !== undefined && typeof c.rewardEnabled !== 'boolean') e.push('rewardEnabled'); const r = c.rewardPct; if (r !== undefined && (!r || ['win', 'draw', 'loss'].some((k) => typeof (r as any)[k] !== 'number' || (r as any)[k] < 0 || (r as any)[k] > 200) || r.loss > r.draw || r.draw > r.win)) e.push('rewardPct');
  if (c.earlySupportLosses !== undefined && (!Number.isInteger(c.earlySupportLosses) || c.earlySupportLosses < 1 || c.earlySupportLosses > 10)) e.push('earlySupportLosses');
  if (c.noForcedAdsMatches !== undefined && (!Number.isInteger(c.noForcedAdsMatches) || c.noForcedAdsMatches < 0 || c.noForcedAdsMatches > 50)) e.push('noForcedAdsMatches');
  if (c.enabled !== undefined && typeof c.enabled !== 'boolean') e.push('enabled'); return e;
}
