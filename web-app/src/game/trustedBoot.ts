/** main.tsx'in İLK import'u: başka hiçbir modül çalışmadan Date.now sunucu saatine bağlanır. */
import { installTrustedClock } from './trustedTime';
const base = (): string => {
  try { const s = JSON.parse(localStorage.getItem('fi.online.session') || 'null') as { url?: string } | null; if (s?.url) return s.url; } catch { /* */ }
  return String((import.meta as any).env?.VITE_SERVER_URL || '').replace(/\/$/, '');
};
installTrustedClock(base);
