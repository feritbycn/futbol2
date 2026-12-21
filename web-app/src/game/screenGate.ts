// V4.3.160 — Sekme durumları (yakında / bakımda / pasif). Durum sunucudan gelir; süre SUNUCU saatine göre işler (cihaz saati farkı düzeltilir).
// Sunucuya ulaşılamazsa son bilinen durum (önbellek) kullanılır; hiç veri yoksa ekranlar açık kalır (oyuncu kilitlenmez).
import { useEffect, useState } from 'react';
import { serverUrl } from './online';

export interface GateInfo { state: 'soon' | 'maint' | 'off'; label?: string; until?: number; note?: string }
interface Snap { gates: Record<string, GateInfo>; skew: number }
const LS = 'fi-screen-gates';
let snap: Snap = (() => { try { const j = JSON.parse(localStorage.getItem(LS) || 'null'); if (j && typeof j === 'object' && j.gates) return j as Snap; } catch { /* */ } return { gates: {}, skew: 0 }; })();
const subs = new Set<() => void>(); let last = 0, busy = false;
const emit = () => subs.forEach((f) => f());
export async function refreshGates(force = false): Promise<void> {
  if (busy || (!force && Date.now() - last < 20_000)) return; busy = true;
  try {
    const base = serverUrl(); if (!base) return;
    const c = new AbortController(); const to = setTimeout(() => c.abort(), 8000);
    const r = await fetch(`${base}/api/screen-gates`, { cache: 'no-store', signal: c.signal }).finally(() => clearTimeout(to)); if (!r.ok) return;
    const j = await r.json(); if (!j || typeof j !== 'object' || typeof j.now !== 'number') return;
    snap = { gates: j.gates && typeof j.gates === 'object' ? j.gates : {}, skew: j.now - Date.now() }; last = Date.now(); try { localStorage.setItem(LS, JSON.stringify(snap)); } catch { /* */ } emit();
  } catch { /* çevrimdışı: önbellek */ } finally { busy = false; }
}
/** Sunucu saatine göre şimdi. */
export const gateNow = () => Date.now() + snap.skew;
export function gateOf(screen: string): GateInfo | null { const g = snap.gates[screen]; if (!g || !['soon', 'maint', 'off'].includes(g.state)) return null; if (g.state !== 'off' && g.until && g.until <= gateNow()) return null; return g; }
/** Ekran kapalıysa bilgiyi döndürür; durum değişince/yoklamada yeniden çizilir. */
export function useGate(screen: string): GateInfo | null {
  const [, f] = useState(0);
  useEffect(() => { const fn = () => f((x) => x + 1); subs.add(fn); void refreshGates(); const t = setInterval(() => { void refreshGates(); }, 60_000); return () => { subs.delete(fn); clearInterval(t); }; }, [screen]);
  return gateOf(screen);
}
export const fmtCountdown = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60, p = (n: number) => String(n).padStart(2, '0'); return { d, h: p(h), m: p(m), s: p(x) }; };

/** V4.3.167: yönetici ekranı "Pasif" yaptıysa o ekrana giden düğme/menü satırı oyunda HİÇ görünmez (Yakında/Bakımda ise görünür, tıklayınca bilgi ekranı açılır). */
export const isOff = (screen: string): boolean => gateOf(screen)?.state === 'off';
/** Menüler durum değişince yeniden çizilsin. */
export function useGatesTick(): void { const [, f] = useState(0); useEffect(() => { const fn = () => f((x) => x + 1); subs.add(fn); void refreshGates(); return () => { subs.delete(fn); }; }, []); }
