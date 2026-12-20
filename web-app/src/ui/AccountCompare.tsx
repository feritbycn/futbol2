// V4.3.147: iki kaydı yan yana karşılaştıran ortak pencere (Google giriş çakışması + çıkışta 409 çakışması).
// Sol kart (mavi) = bu cihazdaki kayıt, sağ kart (altın) = bulut kaydı. Seçim yapılmadan hiçbir kayıt değişmez.
import React from 'react';
import { getLang } from '../i18n';
import { Emblem } from './common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export type CmpLook = { colors?: [string, string]; emblem?: { shape: number; icon: number; pattern: number }; logo?: string };
export type CmpData = { name: string; pending?: boolean; level?: number; money?: number; diamonds?: number; season?: number; clan?: string; at?: number; look?: CmpLook };
export type CmpSide = { head: string; atLabel: string; data: CmpData; cta: string; onPick: () => void };

const NUM = (n?: number) => (n === undefined || n === null || !Number.isFinite(n) ? '—' : Math.trunc(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB'));
/** Sezon numarası (1 = 2026/27) → "2026/27". */
export const seasonLabel = (n?: number) => { if (!n || !Number.isFinite(n) || n < 1) return '—'; const y = 2026 + Math.trunc(n) - 1; return `${y}/${String(y + 1).slice(2)}`; };
/** "Bugün 15:42" / "Dün 09:10" / "20.12.2026 15:42". */
export const whenLabel = (t?: number, now = Date.now()) => {
  if (!t) return '—'; const d = new Date(t), n = new Date(now), p = (x: number) => String(x).padStart(2, '0'), hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
  const day = (x: Date) => Math.floor(new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime() / 864e5), diff = day(n) - day(d);
  return diff === 0 ? `${L('Bugün', 'Today')} ${hm}` : diff === 1 ? `${L('Dün', 'Yesterday')} ${hm}` : `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${hm}`;
};

const Ic = ({ d, size = 18 }: { d: React.ReactNode; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const I = {
  cloud: <path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 8.6 4.7 4.7 0 0 1 17.5 18H7Z" />,
  sync: <><path d="M20 8a8 8 0 0 0-14.2-2.5M4 4v3.5h3.5" /><path d="M4 16a8 8 0 0 0 14.2 2.5M20 20v-3.5h-3.5" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2.4" /><path d="M11 18.5h2" /></>,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  star: <path d="m12 3.2 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.6l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8Z" />,
  coin: <><ellipse cx="12" cy="6.5" rx="6.5" ry="2.8" /><path d="M5.5 6.5v5c0 1.5 2.9 2.8 6.5 2.8s6.5-1.3 6.5-2.8v-5M5.5 11.5v5c0 1.5 2.9 2.8 6.5 2.8s6.5-1.3 6.5-2.8v-5" /></>,
  gem: <><path d="M6.5 4h11l3.5 5-9 11L3 9Z" /><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5" /></>,
  cal: <><rect x="3.5" y="5" width="17" height="15" rx="2.4" /><path d="M8 3v4M16 3v4M3.5 10h17" /></>,
  users: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 20c.4-3.4 2.8-5.2 6-5.2s5.6 1.8 6 5.2M16 5.6a3.2 3.2 0 0 1 0 5.8M18 14.8c1.9.6 3.1 2.2 3.4 4.7" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
};
const NEUTRAL: Required<Pick<CmpLook, 'colors' | 'emblem'>> = { colors: ['#1f3a93', '#ffd24a'], emblem: { shape: 0, icon: 0, pattern: 0 } };

function Card({ side, kind, busy }: { side: CmpSide; kind: 'dev' | 'cloud'; busy?: boolean }) {
  const d = side.data, lk = d.look || {}, club = { colors: lk.colors || NEUTRAL.colors, emblem: lk.emblem || NEUTRAL.emblem, logo: lk.logo };
  const row = (ic: React.ReactNode, k: string, v: React.ReactNode, cls?: string) => <li><span className="acc-k"><Ic d={ic} size={16} />{k}</span><b className={cls}>{v}</b></li>;
  return <section className={`acc-card acc-${kind}`} aria-label={side.head}>
    <header><Ic d={kind === 'dev' ? I.phone : I.cloud} size={20} /><span>{side.head}</span></header>
    <div className="acc-body"><div className="acc-em"><Emblem club={club} size={72} /></div><div className="acc-in">
      <div className="acc-nm">{d.name || '—'}</div>
      {d.pending && <div className="acc-pend">{L('Takım henüz kurulmadı', 'Team not created yet')}</div>}
      <ul>
        {row(I.star, L('Seviye', 'Level'), NUM(d.level))}{row(I.coin, 'Altın', NUM(d.money))}{row(I.gem, L('Elmas', 'Diamonds'), NUM(d.diamonds))}
        {row(I.cal, L('Sezon', 'Season'), seasonLabel(d.season))}{row(I.users, L('Klan', 'Clan'), d.clan || L('Klan yok', 'No clan'))}{row(I.clock, side.atLabel, whenLabel(d.at))}
      </ul></div></div>
    <button type="button" className={`acc-cta ${kind}`} onClick={side.onPick} disabled={!!busy}>{side.cta}</button>
  </section>;
}

export function AccountCompare({ title, sub, icon, left, right, footer, busy, error, onCancel, cancelLabel }: { title: string; sub: string; icon?: 'cloud' | 'sync'; left: CmpSide; right: CmpSide; footer: string; busy?: boolean; error?: string; onCancel: () => void; cancelLabel?: string }) {
  const pick = (s: CmpSide) => ({ ...s, onPick: () => { if (!busy) s.onPick(); } });
  return <div className="acc-ov" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
    <div className={`acc-box${busy ? ' busy' : ''}`} role="dialog" aria-modal="true" aria-labelledby="acc-t" aria-busy={!!busy}>
      <div className="acc-hd"><span className="acc-ic"><Ic d={icon === 'sync' ? I.sync : I.cloud} size={30} /></span><h3 id="acc-t">{title}</h3>
        <button type="button" className="acc-x" aria-label={L('Kapat', 'Close')} disabled={busy} onClick={onCancel}><Ic d={I.x} size={22} /></button></div>
      <p className="acc-sub">{sub}</p>
      {error && <div className="acc-err" role="alert">{error}</div>}
      <div className="acc-cards"><Card side={pick(left)} kind="dev" busy={busy} /><Card side={pick(right)} kind="cloud" busy={busy} /></div>
      <div className="acc-ft"><button type="button" className="acc-no" disabled={busy} onClick={onCancel}>{cancelLabel || L('Vazgeç', 'Cancel')}</button>
        <p>{busy ? L('İşlem sürüyor, lütfen bekle…', 'Working, please wait…') : footer}</p></div>
    </div></div>;
}
