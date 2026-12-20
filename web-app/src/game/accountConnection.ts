/** V4.3.146: Ayarlar ve Hesabım aynı yeniden bağlanma akışını kullanır. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ensureAccountResult } from './adminSync';
import { getSess, useOnlineSession } from './online';
import { providerStatus, type Provider } from './oauthClient';

type Ready = { ok: true; google: boolean; facebook: boolean } | { ok: false; error: string };
export const accountConnectionMessage = (error: string, tr: boolean) => {
  const messages: Record<string, [string, string]> = {
    offline: ['Sunucuya ulaşılamadı. İnternet bağlantını kontrol edip tekrar dene. Yerel ilerlemen korunuyor.', 'Server unreachable. Check your connection and retry. Local progress is kept.'],
    timeout: ['Bağlantı zaman aşımına uğradı. Tekrar deneyebilirsin.', 'Connection timed out. Please retry.'],
    no_server: ['Sunucu adresi ayarlı değil. Ayarlar > Çevrimiçi bölümünü kontrol et.', 'Server address is not configured. Check the Online settings.'],
    rate_limit: ['Çok fazla bağlantı denemesi. Birkaç dakika sonra tekrar dene.', 'Too many attempts. Retry in a few minutes.'],
    guest_recovery: ['Mevcut hesap doğrulanamadı. Yeni bir hesap açılmadı; ilerlemen cihazında duruyor.', 'Existing account could not be verified. No new account was created; local progress is kept.'],
    auth_required: ['Mevcut oturum doğrulanamadı. Kayıtların korunuyor.', 'Existing session could not be verified. Your saves are kept.'],
    storage: ['Hesap bilgileri cihazda saklanamadı. Boş depolama alanını kontrol et.', 'Could not store account credentials. Check available storage.'],
    provider_disabled: ['Google girişi sunucuda şu an etkin değil.', 'Google sign-in is currently disabled on the server.'],
    banned: ['Bu hesabın çevrimiçi erişimi kısıtlanmış.', 'Online access to this account is restricted.'],
  };
  return (messages[error] || ['Bağlantı kurulamadı. Tekrar dene.', 'Could not connect. Please retry.'])[tr ? 0 : 1];
};

export function useAccountConnection() {
  const sess = useOnlineSession();
  const [status, setStatus] = useState<Ready | null>(null);
  const [loading, setLoading] = useState(false);
  const inflight = useRef<Promise<Ready> | null>(null);
  const alive = useRef(false);
  const refresh = useCallback((force = false): Promise<Ready> => {
    if (inflight.current) return inflight.current;
    if (alive.current) setLoading(true);
    const job = (async (): Promise<Ready> => {
      const a = getSess() ? { ok: true as const } : await ensureAccountResult(force);
      if (!a.ok) return a;
      return providerStatus();
    })().catch((): Ready => ({ ok: false, error: 'offline' }));
    inflight.current = job;
    void job.then((r) => { if (inflight.current === job) inflight.current = null; if (alive.current) { setStatus(r); setLoading(false); } });
    return job;
  }, []);
  useEffect(() => {
    alive.current = true; void refresh();
    const online = () => { void refresh(true); };
    window.addEventListener('online', online);
    return () => { alive.current = false; window.removeEventListener('online', online); };
  }, [refresh, sess?.token]);
  const prepare = async (p: Provider): Promise<Ready> => {
    const r = await refresh(true);
    if (r.ok && (!r[p] || !getSess())) {
      const bad: Ready = { ok: false, error: !getSess() ? 'auth_required' : 'provider_disabled' };
      if (alive.current) setStatus(bad); return bad;
    }
    return r;
  };
  return { sess, status, loading, refresh, prepare };
}
