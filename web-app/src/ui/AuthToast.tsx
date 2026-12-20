// V4.3.148: kompakt, premium giriş/bağlama başarı bildirimi. Düğme yok; 3 sn sonra animasyonla kapanır; dokunuşları engellemez.
import React, { useEffect, useState } from 'react';
import { useAuthToast, AUTH_TOAST_MS } from '../game/authToast';

export const GoogleLogo = ({ size = 26 }: { size?: number }) => <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" /><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>;
const FbLogo = () => <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden><circle cx="12" cy="12" r="12" fill="#1877F2" /><path fill="#fff" d="M13.4 19v-6.2h2.1l.4-2.6h-2.5V8.7c0-.8.3-1.3 1.4-1.3H16V5.1c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.4v1.8H8.4v2.6h2.2V19z" /></svg>;

export function AuthToastHost() {
  const t = useAuthToast((s) => s.t), hide = useAuthToast((s) => s.hide); const [leaving, setLeaving] = useState(false);
  useEffect(() => { if (!t) return; setLeaving(false); const a = setTimeout(() => setLeaving(true), AUTH_TOAST_MS - 350), b = setTimeout(hide, AUTH_TOAST_MS); return () => { clearTimeout(a); clearTimeout(b); }; }, [t?.id]);
  if (!t) return null;
  const pn = t.provider === 'google' ? 'Google' : 'Facebook';
  return <div className={`aut${leaving ? ' out' : ''}`} role="status" aria-live="polite" key={t.id}>
    <span className="aut-ok" aria-hidden><svg viewBox="0 0 32 32" width="30" height="30"><circle className="aut-c" cx="16" cy="16" r="13" /><path className="aut-p" d="m9.5 16.5 4.4 4.4 8.6-9.2" /></svg></span>
    <span className="aut-b"><b className="aut-t">{t.kind === 'login' ? 'Giriş başarılı' : `${pn} hesabın bağlandı`}</b>
      <span className="aut-r">{t.provider === 'google' ? <GoogleLogo size={16} /> : <FbLogo />}<span className="aut-m">{t.email || `${pn} hesabı`}</span></span></span>
    <span className="aut-chip">Bağlı</span><i className="aut-bar" style={{ animationDuration: `${AUTH_TOAST_MS}ms` }} />
  </div>;
}
