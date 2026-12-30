// V4.3.145: Ayarlar > Genel ve Görünüm üstündeki "Hesap ve Oturum" paneli (Ana Ekran Widget'ı kartının yerine).
// Misafir: Google ile oturum aç. Bağlı: kulüp, maskeli e-posta, "Hesap bağlı", doğrulanmış son bulut yedeği; Hesabımı Yönet / Hesap Değiştir.
// Oturum kapatma (Hesap Değiştir = doğrulanmış yedek + çıkış) ile bağlantı kaldırma ayrıdır; bağlantıyı kaldırma kullanıcıya sunulmaz.
import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as SG from '../game/saveguard';
import * as CS from '../game/cloudsave';
import * as O from '../game/oauthClient';
import { getSess } from '../game/online';
import { useAccountConnection, accountConnectionMessage } from '../game/accountConnection';
import { showResult } from '../game/resultMgr';
import { LoginConflict, type LoginCmp } from './accountConflict';
import { SignOutDialog } from '../ui/SignOutDialog';
import { OAuthWait } from '../ui/OAuthWait';
import { Emblem } from '../ui/common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const GLogo = () => <svg viewBox="0 0 48 48" width="26" height="26" aria-hidden><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" /><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>;
const UserIc = () => <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="8" r="4" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></svg>;
const Check = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>;
const fmt = (t: number) => { const d = new Date(t); const p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} • ${p(d.getHours())}:${p(d.getMinutes())}`; };

export function AccountPanel() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go), notify = useStore((x) => x.notify), root = useStore((x) => x.root);
  const [ids, setIds] = useState<Awaited<ReturnType<typeof O.identities>>>(null), [cloud, setCloud] = useState<CS.CloudMeta | null | 'offline'>('offline');
  const [wait, setWait] = useState(false), [sw, setSw] = useState(false), [cmp, setCmp] = useState<LoginCmp | null>(null); const cancel = useRef({ v: false }); const { sess, status, loading, prepare } = useAccountConnection();
  const load = async () => { const token = getSess()?.token; if (!token) { setIds(null); setCloud('offline'); return; } const [i, c] = await Promise.all([O.identities(), CS.cloudMeta()]); if (getSess()?.token === token) { setIds(i); setCloud(c); if (i && i.identities.length) void import('../game/accountFlow').then((m) => m.reconcileGuest()); } };
  useEffect(() => { setIds(null); setCloud('offline'); void load(); }, [sess?.token]);
  const link = ids?.identities.find((i) => i.provider === 'google') || ids?.identities[0];
  const connect = async () => {
    const ready = await prepare('google'); if (!ready.ok) return;
    cancel.current = { v: false }; setWait(true); const r = await O.run('google', 'link', cancel.current); setWait(false);
    if (r.kind === 'cancelled') return;
    if (r.kind === 'error') return showResult({ tone: 'error', icon: 'info', title: L('Bağlantı kurulamadı', 'Could not link'), reason: { text: O.ERR_TR[r.error] || r.error } });
    if (r.kind === 'linked') { if (r.already) showResult({ tone: 'info', icon: 'info', title: L('Bu hesap zaten bağlı', 'Already linked'), action: L('Google hesabın zaten bağlı.', 'Already linked.') }); else void import('../game/authToast').then((m) => m.announceAuth('google', 'link')); void CS.cloudPush(CS.knownRev(), false).then(load); return void load(); }
    if (r.kind === 'conflict') setCmp({ provider: 'google', poll: (r as any).poll, other: r.other, mine: r.mine });
  };
  const lm = SG.localMeta(); const synced = cloud && cloud !== 'offline' && lm && cloud.sum === lm.sum;
  return <div className="card acp" aria-label={L('Hesap ve Oturum', 'Account & session')}>
    {cmp && <LoginConflict cmp={cmp} onClose={() => { setCmp(null); void load(); }} />}
    {wait && <OAuthWait provider="google" onCancel={() => { cancel.current.v = true; }} />}
    <div className="acp-ic">{link ? <span className="acp-em"><Emblem club={s.club as any} size={72} /></span> : <span className="acp-u"><UserIc /></span>}</div>
    <div className="acp-sep" />
    <div className="acp-b">
      <h3 className="acp-t">{L('Hesap ve Oturum', 'Account & session')}</h3>
      {link ? <>
        <span className="acp-chip ok"><Check />{L('Hesap bağlı', 'Account linked')}</span>
        <div className="acp-name">{s.club?.name || '—'}</div>
        {link.email && <div className="acp-mail">{link.email}</div>}
        <div className="acp-bk">{cloud === 'offline' ? L('Son bulut yedeği: bağlantı yok', 'Last cloud backup: offline') : cloud ? <>{L('Son bulut yedeği', 'Last cloud backup')}: {fmt(cloud.savedAt)}{synced && <span className="acp-v"><Check />{L('doğrulandı', 'verified')}</span>}</> : L('Son bulut yedeği: henüz yok', 'Last cloud backup: none yet')}</div>
        <div className="acp-bt"><button type="button" className="acp-go" onClick={() => go('account')}>{L('Hesabımı Yönet', 'Manage account')}</button><button type="button" className="acp-no" onClick={() => setSw(true)}>{L('Hesap Değiştir', 'Switch account')}</button></div>
      </> : <>
        <span className="acp-chip">{L('Misafir hesap', 'Guest account')}</span>
        <div className="acp-sub">{L('İlerlemeni güvenceye al.', 'Secure your progress.')}</div>
        <button type="button" className="acp-g" disabled={loading || wait} onClick={() => void connect()}><GLogo /><span>{L('Google ile oturum aç', 'Sign in with Google')}</span></button>
        {loading ? <div className="acp-note" role="status">{L('Sunucu bağlantısı kuruluyor…', 'Connecting to the server…')}</div> : status && !status.ok ? <div className="acp-note" role="status">{accountConnectionMessage(status.error, getLang() === 'tr')}</div> : status?.ok && !status.google ? <div className="acp-note">{accountConnectionMessage('provider_disabled', getLang() === 'tr')}</div> : null}
      </>}
    </div>
    {sw && <SignOutDialog variant="switch" provider="Google" onClose={() => setSw(false)} onDone={() => { setSw(false); notify(L('Oturum kapatıldı. Kulübün ve bağlantın korundu; başka bir hesapla giriş yapabilirsin.', 'Signed out. Sign in with another account.')); root('auth'); }} />}
  </div>;
}
