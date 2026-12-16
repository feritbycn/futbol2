// V4.3.15 (Aşama 25): klan değiştirme bekleme süresi. Süre SUNUCUDA hesaplanır; burada yalnız kalan süre gösterilir.
// Geri sayım cihaz saatine değil, tarayıcının monoton sayacına (performance.now) bağlıdır; cihaz saati değişse bile kalan süre kaymaz.
import { useEffect, useRef, useState } from 'react';
import { api } from './online';
export interface ClanCd { active: boolean; leftMs: number; enabled: boolean; minutes: number }
export const fmtCd = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); const m = Math.floor(s / 60), r = s % 60; return m > 0 ? `${m} dk ${String(r).padStart(2, '0')} sn` : `${r} sn`; };
export function useClanCd(): { active: boolean; left: number; text: string; reload: () => void } {
  const [d, setD] = useState<{ leftMs: number; t0: number } | null>(null), [, setT] = useState(0), [k, setK] = useState(0); const alive = useRef(true);
  useEffect(() => { alive.current = true; let off = false; void api<any>('GET', '/api/clan/cooldown').then((r) => { if (!off && r.ok) setD({ leftMs: r.data.active ? Number(r.data.leftMs) || 0 : 0, t0: performance.now() }); }); return () => { off = true; alive.current = false; }; }, [k]);
  const left = d ? Math.max(0, d.leftMs - (performance.now() - d.t0)) : 0;
  useEffect(() => { if (!d || left <= 0) return; const i = setInterval(() => { setT((x) => x + 1); if (d.leftMs - (performance.now() - d.t0) <= 0) { clearInterval(i); setK((x) => x + 1); } }, 1000); return () => clearInterval(i); }, [d]);
  return { active: left > 0, left, text: `Tekrar başvurabilirsin: ${fmtCd(left)}`, reload: () => setK((x) => x + 1) };
}
