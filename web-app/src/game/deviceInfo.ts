import { APP_VERSION, PLATFORM } from './version';
import { deviceId } from './adminSync';

/** Destek talebine otomatik eklenen cihaz bilgisi. Parola, jeton, konum veya kişisel dosya İÇERMEZ. */
export function collectDevice(): Record<string, string | number | boolean> {
  const o: Record<string, string | number | boolean> = {};
  try { const raw = (globalThis as any).FIGuard?.info?.(); if (raw) { const j = JSON.parse(raw); for (const k of ['model', 'manufacturer', 'brand', 'device', 'os', 'sdk', 'pkg', 'build']) if (j[k] !== undefined) o[k] = j[k]; } } catch { /* */ }
  try { o.appVersion = APP_VERSION; o.platform = PLATFORM(); } catch { /* */ }
  try { o.deviceId = deviceId(); } catch { /* */ }
  try { const n = navigator as any; o.lang = n.language || ''; o.ua = String(n.userAgent || '').slice(0, 150); o.online = !!n.onLine; const c = n.connection; if (c?.effectiveType) o.net = c.effectiveType; } catch { /* */ }
  try { o.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { /* */ }
  try { o.screen = `${screen.width}x${screen.height}@${window.devicePixelRatio || 1}`; } catch { /* */ }
  try { o.time = new Date().toISOString(); } catch { /* */ }
  return o;
}
const L: Record<string, string> = { model: 'Model', manufacturer: 'Üretici', brand: 'Marka', os: 'Sistem', sdk: 'SDK', build: 'Uygulama (yapı)', appVersion: 'Uygulama sürümü', platform: 'Platform', deviceId: 'Cihaz kimliği', lang: 'Dil', tz: 'Saat dilimi', screen: 'Ekran', net: 'Ağ', time: 'Zaman' };
/** E-posta/Telegram gövdesi: oyuncunun notu + otomatik bilgi bloğu. */
export function composeBody(note: string, info: { sid: string; username?: string; id?: number; banReason?: string; banUntil?: string }): string {
  const d = collectDevice(); const lines = [note.trim(), '', '— Otomatik bilgiler (silmeyin) —', `Destek kimliği: ${info.sid}`, ...(info.username ? [`Kullanıcı: ${info.username}${info.id ? ' (#' + info.id + ')' : ''}`] : []), ...(info.banReason ? [`Yasak sebebi: ${info.banReason}`, `Yasak süresi: ${info.banUntil || 'kalıcı'}`] : [])];
  for (const k of Object.keys(L)) if (d[k] !== undefined && d[k] !== '') lines.push(`${L[k]}: ${d[k]}`); return lines.join('\n');
}
export const mailtoUrl = (to: string, subject: string, body: string) => `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
export const telegramUrl = (handle: string, text: string) => `https://t.me/${handle.replace(/^@/, '')}?text=${encodeURIComponent(text.slice(0, 3500))}`;
