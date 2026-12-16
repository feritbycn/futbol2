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
  return <div className="cl3-modal" role="alertdialog" aria-modal="true" style={{ zIndex: 9999 }} onClick={() => done(false)}><div className="cl3-sheet" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}><p style={{ margin: '4px 0 12px', fontWeight: 600 }}>{cur.msg}</p><div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn sec" onClick={() => done(false)}>{cur.no || (tr ? 'İptal' : 'Cancel')}</button><button className="btn" autoFocus onClick={() => done(true)}>{cur.ok || (tr ? 'Tamam' : 'OK')}</button></div></div></div>;
}
