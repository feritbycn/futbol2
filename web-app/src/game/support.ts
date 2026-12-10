// 62/64 İstemci: destek formu. Sunucuya yalnız kategori, ayıklanmış açıklama, sürüm, platform, hata kodu ve (onayla) ekran görüntüsü gider; kayıt dosyası/jeton/e-posta gitmez.
import { redact } from '@fi/shared';
import type { Save } from './state';
import { api } from './online';
import { APP_VERSION, PLATFORM } from './version';
import * as SG from './saveguard';

export type FCat = 'bug' | 'feature' | 'other';
export interface Form { cat: FCat; text: string; code?: string; shot?: string; consent?: boolean }
export const MAX_SHOT_DIM = 800;
/** Kayıt sistemi hatasından kod türet (kullanıcı kendi görmek zorunda kalmadan). */
export const errorCode = (): string | null => (SG.status.lastError ? 'E_SAVE_' + (SG.status.lastError.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 24) || 'UNKNOWN').toUpperCase() : null);
export function payload(f: Form) { const code = (f.code || errorCode() || '').trim(); return { cat: f.cat, text: redact(f.text.trim()), ver: APP_VERSION, platform: PLATFORM(), ...(code ? { code } : {}), ...(f.shot ? { shot: f.shot, consent: !!f.consent } : {}) }; }
export async function send(s: Save, f: Form): Promise<{ ok: boolean; err?: string; id?: string }> {
  if (f.shot && !f.consent) return { ok: false, err: 'consent_required' }; if (f.text.trim().length < 10) return { ok: false, err: 'invalid' };
  const r = await api<any>('POST', '/api/feedback', payload(f)); if (!r.ok) return { ok: false, err: r.data?.error || (r.status === 0 ? 'offline' : 'error') };
  const log = ((s as any).fbLog ||= [] as string[]); log.unshift(r.data.id); if (log.length > 50) log.length = 50; return { ok: true, id: r.data.id };
}
export const mine = () => api<any[]>('GET', '/api/feedback/mine');
export const remove = (id: string) => api('DELETE', `/api/feedback/${id}`);
