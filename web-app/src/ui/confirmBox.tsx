// Uygulama içi onay penceresi: tarayıcı/WebView confirm() ekranı dikey yönlendirmeye zorluyor ve temayı bozuyor; bunun yerine tema uyumlu modal.
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
type Req = { msg: string; res: (v: boolean) => void; ok?: string; no?: string };
let push: ((r: Req) => void) | null = null;
export function askConfirm(msg: string, labels?: { ok?: string; no?: string }): Promise<boolean> { return new Promise((res) => { if (push) push({ msg, res, ...labels }); else res(typeof window !== 'undefined' ? window.confirm(msg) : false); }); }
export function ConfirmHost() {
  const [q, setQ] = useState<Req[]>([]);
  useEffect(() => { push = (r) => setQ((x) => [...x, r]); return () => { push = null; }; }, []);
  const cur = q[0]; if (!cur) return null; const tr = getLang() === 'tr'; const done = (v: boolean) => { cur.res(v); setQ((x) => x.slice(1)); };
  return <div className="cl3-modal" role="alertdialog" aria-modal="true" aria-describedby="cfm-m" style={{ zIndex: 9999 }} onClick={() => done(false)}><div className="cl3-sheet cfm" onClick={(e) => e.stopPropagation()}>
    <div className="cfm-h"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2.9-1.2 1.8M12 16.6v.1" /></svg><b>{tr ? 'İşlemi onayla' : 'Please confirm'}</b></div>
    <p id="cfm-m">{cur.msg}</p><div className="cfm-f"><button className="btn sec" onClick={() => done(false)}>{cur.no || (tr ? 'İptal' : 'Cancel')}</button><button className="btn" autoFocus onClick={() => done(true)}>{cur.ok || (tr ? 'Tamam' : 'OK')}</button></div></div></div>;
}
