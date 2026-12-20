// V4.3.141: "Çıkış yap" (yalnız oyun oturumunu kapatır) ile "Bağlantıyı kaldır" (Google/Facebook bağını siler) AYRI işlemlerdir.
// Çıkış: önce bulut yedeği alınır ve sunucudan okunarak DOĞRULANIR; doğrulanamazsa oturum kapatılmaz. Kulüp, ilerleme ve Google bağlantısı korunur.
import * as SG from './saveguard';
import * as CS from './cloudsave';
import { getSess, setSess, markSignedOut } from './online';

export type SignOutResult = { ok: true } | { ok: false; reason: 'offline' | 'conflict' | 'local_invalid' | 'unverified' | 'failed' | 'busy' | 'too_large'; detail?: string };
export const SIGNOUT_ERR_TR: Record<string, string> = {
  offline: 'İnternet bağlantısı yok ya da sunucuya ulaşılamadı. Yedek alınamadığı için çıkış yapılmadı.',
  conflict: 'Bulutta bu cihazdan farklı, daha yeni bir kayıt var. Üzerine yazmamak için çıkış yapılmadı. Hesabım ekranından hangi kaydın korunacağını seçebilirsin.',
  local_invalid: 'Bu cihazdaki kayıt doğrulanamadı. Çıkış yapılmadı.',
  unverified: 'Yedek sunucuda doğrulanamadı. Çıkış yapılmadı; biraz sonra tekrar dene.',
  failed: 'Yedek alınamadı. Çıkış yapılmadı; biraz sonra tekrar dene.',
  too_large: 'Kayıt sunucuya gönderilemedi: boyut sunucu yükleme sınırını aşıyor. Çıkış yapılmadı. Sunucu yöneticisinin yükleme sınırını artırması gerekir.',
  busy: 'Başka bir hesap işlemi sürüyor. Biraz sonra tekrar dene.',
};
let running = false;
export async function signOutSafely(): Promise<SignOutResult> {
  if (running) return { ok: false, reason: 'busy' }; running = true;
  try {
    const sess = getSess(); if (!sess) return { ok: true };
    const lm = SG.localMeta(); if (!lm) return { ok: false, reason: 'local_invalid' };
    const r = await CS.cloudPush(CS.knownRev(), false);
    if (!r.ok) { const mb = r.size ? `${(r.size / 1048576).toFixed(2)} MB` : ''; const detail = `Hata kodu: ${r.status ?? '?'}${mb ? ` · kayıt boyutu: ${mb}` : ''}`; const big = r.status === 413 || r.error === 'too_large' || (r.status === 0 && (r.size || 0) > 700_000); return { ok: false, reason: big ? 'too_large' : r.error === 'offline' ? 'offline' : r.error === 'local_invalid' ? 'local_invalid' : r.remote || /conflict|stale|rev/i.test(r.error || '') ? 'conflict' : 'failed', detail }; }
    const m = await CS.cloudMeta(); if (m === 'offline' || !m || m.sum !== lm.sum) return { ok: false, reason: m === 'offline' ? 'offline' : 'unverified' };
    // Yedek doğrulandı: yerel kayıt cihazda kalır, ayrıca hesaba özel bir arşiv kopyası alınır (kulüp asla silinmez).
    try { const raw = SG.exportText(); if (raw && sess.id) localStorage.setItem(`fi-signout-archive:${sess.id}`, raw); } catch { /* kota dolu olabilir; bulut yedeği zaten doğrulandı */ }
    CS.lockSync(true); try { markSignedOut(); setSess(null); try { localStorage.removeItem('fi-cloud-rev'); } catch { /* */ } } finally { CS.lockSync(false); }
    return { ok: true };
  } finally { running = false; }
}
