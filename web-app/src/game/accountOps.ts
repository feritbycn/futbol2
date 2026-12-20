// V4.3.141: "Çıkış yap" (yalnız oyun oturumunu kapatır) ile "Bağlantıyı kaldır" (Google/Facebook bağını siler) AYRI işlemlerdir.
// Çıkış: önce bulut yedeği alınır ve sunucudan okunarak DOĞRULANIR; doğrulanamazsa oturum kapatılmaz. Kulüp, ilerleme ve Google bağlantısı korunur.
import * as SG from './saveguard';
import * as CS from './cloudsave';
import { getSess, setSess, markSignedOut } from './online';

export type SignOutResult = { ok: true } | { ok: false; reason: 'offline' | 'conflict' | 'local_invalid' | 'unverified' | 'failed' | 'busy' | 'too_large'; detail?: string; remote?: CS.CloudMeta };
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
    if (!r.ok) { const mb = r.size ? `${(r.size / 1048576).toFixed(2)} MB` : ''; const detail = `Hata kodu: ${r.status ?? '?'}${mb ? ` · kayıt boyutu: ${mb}` : ''}`; const big = r.status === 413 || r.error === 'too_large' || (r.status === 0 && (r.size || 0) > 700_000); return { ok: false, reason: big ? 'too_large' : r.error === 'offline' ? 'offline' : r.error === 'local_invalid' ? 'local_invalid' : r.remote || /conflict|stale|rev/i.test(r.error || '') ? 'conflict' : 'failed', detail, remote: r.remote }; }
    const m = await CS.cloudMeta(); if (m === 'offline' || !m || m.sum !== lm.sum) return { ok: false, reason: m === 'offline' ? 'offline' : 'unverified' };
    finishSignOut(sess);
    return { ok: true };
  } finally { running = false; }
}

/** Doğrulanmış kayıttan sonra oturumu kapatır: yerel kayıt cihazda kalır, hesaba özel arşiv kopyası alınır (kulüp asla silinmez). */
function finishSignOut(sess: NonNullable<ReturnType<typeof getSess>>) {
  try { const raw = SG.exportText(); if (raw && sess.id) localStorage.setItem(`fi-signout-archive:${sess.id}`, raw); } catch { /* kota dolu olabilir; kayıt zaten doğrulandı */ }
  CS.lockSync(true); try { markSignedOut(); setSess(null); try { localStorage.removeItem('fi-cloud-rev'); } catch { /* */ } } finally { CS.lockSync(false); }
}
/** V4.3.147: çıkış sırasında yerel ve bulut kaydı farklıysa (409) kullanıcı seçer. Seçilen kayıt doğrulanmadan oturum kapatılmaz.
 *  'device': yerel kayıt buluta (kullanıcı onayıyla) yazılır, sunucudan okunarak doğrulanır. 'cloud': yerel kayıt önce arşivlenir, bulut kaydı indirilip doğrulanır. */
export async function resolveSignOutConflict(choice: 'device' | 'cloud', remoteRev: number): Promise<SignOutResult & { json?: string }> {
  if (running) return { ok: false, reason: 'busy' }; running = true;
  try {
    const sess = getSess(); if (!sess) return { ok: true };
    const lm = SG.localMeta(); if (!lm) return { ok: false, reason: 'local_invalid' };
    if (choice === 'device') {
      const r = await CS.cloudPush(remoteRev, true);
      if (!r.ok) return { ok: false, reason: r.error === 'offline' || r.status === 0 ? 'offline' : r.status === 413 ? 'too_large' : 'failed', detail: `Hata kodu: ${r.status ?? '?'}` };
      const m = await CS.cloudMeta(); if (m === 'offline' || !m || m.sum !== lm.sum) return { ok: false, reason: m === 'offline' ? 'offline' : 'unverified' };
      finishSignOut(sess); return { ok: true };
    }
    // Bulut kaydını kullan: yerel kopya önce arşivlenir (silinmez), sonra bulut kaydı doğrulanarak yüklenir.
    try { const raw = SG.exportText(); if (raw) localStorage.setItem(`fi-conflict-local:${sess.id}`, raw); } catch { /* kota; cloudPull ayrıca dönen yedeğe alır */ }
    const p = await CS.cloudPull();
    if (!p.ok || !p.json) return { ok: false, reason: p.error === 'offline' ? 'offline' : p.error === 'remote_corrupt' ? 'unverified' : 'failed', detail: p.error ? `Hata: ${p.error}` : undefined };
    const after = SG.localMeta(); if (!after) return { ok: false, reason: 'local_invalid' };
    finishSignOut(sess); return { ok: true, json: p.json };
  } finally { running = false; }
}
