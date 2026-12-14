// V4.0.3: online/klan transfer dönemi durumu (SUNUCU otoritesi). İstemci yalnız gösterir; işlem anında sunucu yeniden kontrol eder.
// Telefon saati karara girmez: geri sayım, sunucunun `now` değerine göre hesaplanan ofsetle yalnız GÖRSEL olarak akar.
// Saniyede API sorgusu yok: 60 sn önbellek + görünürlük dönüşünde ve sınır anında (açılış/kapanış) tek yenileme.
import { useEffect, useState } from 'react';
import type { WinStatus } from '@fi/shared';
import { api, getSess } from './online';

export interface ServerWin { online: WinStatus; clan: WinStatus; now: number; fetchedAt: number; offset: number; stale: boolean }
let cache: ServerWin | null = null; let inflight: Promise<void> | null = null; const subs = new Set<() => void>(); let timer: any = null;
const emit = () => subs.forEach((f) => f());
async function load(force = false): Promise<void> {
  if (!getSess()) return; if (!force && cache && Date.now() - cache.fetchedAt < 60_000 && !cache.stale) return; if (inflight) return inflight;
  inflight = (async () => { try { const r = await api('GET', '/api/transfer/status'); if (r.ok && (r.data as any)?.online) { const d = r.data as any; cache = { online: d.online, clan: d.clan, now: d.now, fetchedAt: Date.now(), offset: d.now - Date.now(), stale: false }; arm(); } else if (cache) cache.stale = true; } catch { if (cache) cache.stale = true; } inflight = null; emit(); })();
  return inflight;
}
/** Sunucu "şimdi"si (görsel geri sayım için). */
export const serverNow = () => Date.now() + (cache?.offset ?? 0);
function arm() { if (timer) clearTimeout(timer); if (!cache) return; const now = serverNow(); const b = [cache.online.closeAt, cache.online.nextOpenAt, cache.clan.closeAt, cache.clan.nextOpenAt].filter((x): x is number => typeof x === 'number' && x > now); if (!b.length) return; const wait = Math.min(Math.min(...b) - now + 1500, 2 ** 30); timer = setTimeout(() => { void load(true); }, Math.max(2000, wait)); }
/** Hook: sunucudan gelen dönem durumu. offline/hata → son bilinen veri `stale` etiketiyle; hiç veri yoksa null. */
export function useServerWindows(): ServerWin | null {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((x) => x + 1); subs.add(f); void load(); const vis = () => { if (document.visibilityState === 'visible') void load(true); }; document.addEventListener('visibilitychange', vis); const on = () => void load(true); window.addEventListener('online', on); return () => { subs.delete(f); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', on); }; }, []);
  return cache;
}
export const refreshServerWindows = () => load(true);
/** Sunucudan gelen dönem bilgisi olmadan önbellekten tek seferlik okuma (işlem butonları için). */
export const peekWindow = (scope: 'online' | 'clan'): WinStatus | null => cache?.[scope] ?? null;
