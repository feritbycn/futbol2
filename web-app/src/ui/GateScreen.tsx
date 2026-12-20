// V4.3.160 — "Yakında / Bakımda / Pasif" ekranı (modern, geri sayımlı).
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { Page } from '../screens/main';
import { fmtCountdown, gateNow, refreshGates, type GateInfo } from '../game/screenGate';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const Soon = () => <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden><defs><linearGradient id="gs1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe08a" /><stop offset="1" stopColor="#d99a1c" /></linearGradient></defs><circle cx="32" cy="32" r="26" fill="none" stroke="url(#gs1)" strokeWidth="4" /><path d="M32 17v16l10 6" fill="none" stroke="url(#gs1)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Wrench = () => <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden><defs><linearGradient id="gs2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8fc2ff" /><stop offset="1" stopColor="#2d7cf0" /></linearGradient></defs><path d="M44 10a12 12 0 0 0-11 16L12 47a5 5 0 0 0 7 7l21-21a12 12 0 0 0 16-11l-8 8-7-2-2-7z" fill="url(#gs2)" /></svg>;
const Off = () => <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden><circle cx="32" cy="32" r="26" fill="none" stroke="#8b97b5" strokeWidth="4" /><path d="M18 46L46 18" stroke="#8b97b5" strokeWidth="4" strokeLinecap="round" /></svg>;

export function GateScreen({ screen, g, onBack }: { screen: string; g: GateInfo; onBack: () => void }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  const left = g.until ? g.until - gateNow() : 0;
  useEffect(() => { if (g.until && left <= 0) void refreshGates(true); }, [g.until, left <= 0]);
  const title = g.state === 'soon' ? L('Yakında', 'Coming soon') : g.state === 'maint' ? L('Bakımda', 'Under maintenance') : L('Şu an kapalı', 'Currently unavailable');
  const sub = g.state === 'soon' ? L('Bu bölüm çok yakında oyunda olacak.', 'This section is coming to the game soon.') : g.state === 'maint' ? L('Bu bölümü senin için daha iyi hâle getiriyoruz.', 'We are improving this section for you.') : L('Bu bölüm geçici olarak kullanıma kapalı.', 'This section is temporarily closed.');
  const cd = g.until && left > 0 ? fmtCountdown(left) : null;
  const when = g.until ? new Date(g.until).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  return <Page title={g.label || screen} back><div className={`gt-wrap ${g.state}`} role="status" aria-live="polite">
    <div className="gt-card"><div className="gt-ic">{g.state === 'soon' ? <Soon /> : g.state === 'maint' ? <Wrench /> : <Off />}</div>
      <h2 className="gt-h">{title}</h2><p className="gt-p">{g.note || sub}</p>
      {cd && <><div className="gt-cd" aria-label={L('Geri sayım', 'Countdown')}>{cd.d > 0 && <div><b>{cd.d}</b><small>{L('gün', 'days')}</small></div>}<div><b>{cd.h}</b><small>{L('saat', 'hours')}</small></div><div><b>{cd.m}</b><small>{L('dk', 'min')}</small></div><div><b>{cd.s}</b><small>{L('sn', 'sec')}</small></div></div>
        <p className="gt-w">{g.state === 'soon' ? L('Açılış', 'Opens') : L('Tahmini bitiş', 'Estimated end')}: {when}</p></>}
      <button className="btn full" style={{ minHeight: 46, marginTop: 10 }} onClick={onBack}>{L('Geri dön', 'Go back')}</button></div></div></Page>;
}
