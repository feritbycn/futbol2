// V4.0.7 Aşama 25–27: yeni menajer koruması (ilk N uygun AI kariyer maçı). Maç motoru ve sonuç zarı DEĞİŞMEZ; yalnız rakip kadro kurulumu dengelenir.
import { NP_DEFAULTS, validateNp, type NpCfg } from '@fi/shared';
export const NPC: NpCfg = { ...NP_DEFAULTS, gaps: [...NP_DEFAULTS.gaps], targets: [...NP_DEFAULTS.targets], delaysSec: [...NP_DEFAULTS.delaysSec], rewardPct: { ...NP_DEFAULTS.rewardPct } };
/** Sunucudaki hesap sayacı (otoriter). null = bilinmiyor (çevrimdışı/misafir): yerel sayaç kullanılır. */
export const NPS: { done: number | null; loadedAt: number; exempt?: boolean } = { done: null, loadedAt: 0 };
export function applyNpCfg(o: any) { if (!o || typeof o !== 'object') return; const c = { ...NPC, ...o }; if (validateNp(c).length) return; Object.assign(NPC, c); }
export async function syncNp() { try { const { api, getSess } = await import('./online'); if (!getSess()) return; const r = await api('GET', '/api/np/state'); if (r.ok) { const d = r.data as any; if (d?.cfg) applyNpCfg(d.cfg); if (typeof d?.done === 'number') { NPS.done = d.done; NPS.loadedAt = Date.now(); } NPS.exempt = !!d?.exempt; } } catch { /* yerel */ } }
/** Korumada kaçıncı maçtayız (0 tabanlı)? Koruma kapalı/bitmişse null. Yerel sayaç yalnız çevrimdışı yedektir; sunucu değeri büyükse o geçerli (yeniden kariyer ile tekrar kullanılamaz). */
export function protIndex(s: { np?: { done: number }; testAccess?: unknown }, local = (s.np?.done ?? 0)): number | null {
  if (!NPC.enabled || NPS.exempt) return null; const done = Math.max(NPS.done ?? 0, local); return done < NPC.matches ? done : null;
}
export const npGap = (i: number) => NPC.gaps[Math.min(i, NPC.gaps.length - 1)] ?? 0;
/** Hedef farkı sağlamak için rakip kurulumuna uygulanacak kaydırma (iki geçişli, çünkü etkin güç doğrusal değildir). */
export function solveShift(oppPower: (shift: number) => number, myPower: number, gap: number): number {
  const goal = myPower - gap; let d = goal - oppPower(0); for (let k = 0; k < 3; k++) { const e = oppPower(d); if (Math.abs(e - goal) < 0.3) break; d += goal - e; } return Math.max(-25, Math.min(25, d));
}
/** Aşama 26: bir sonraki maçtan önceki bekleme (ms). Korumalı dönemde i. maç için ayarlı süre; sonrası verilen normal süre. */
export function waitFor(i: number | null, normalMs: number): number { return i == null ? normalMs : Math.max(0, Math.round((NPC.delaysSec[Math.min(i, NPC.delaysSec.length - 1)] ?? 0) * 1000)); }
/** Sunucuya tamamlanmış korumalı maçı bildirir (aynı maç tekrar sayılmaz). Başarısızlık maçı engellemez; sayaç sonraki eşitlemede sunucudan düzelir. */
export async function reportNp(matchId: string, idx: number) { try { const { api, getSess } = await import('./online'); if (!getSess()) return; const r = await api('POST', '/api/np/complete', { matchId, idx }); if (r.ok && typeof (r.data as any)?.done === 'number') NPS.done = (r.data as any).done; } catch { /* yerel sayaç yedektir */ } }
