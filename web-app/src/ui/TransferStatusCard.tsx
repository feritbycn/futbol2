import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as TW from '../game/transferWindow';
import { dateShort } from '../game/calendar';
import { useServerWindows, serverNow } from '../game/transferStatus';
import { Icon } from './common';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const pad = (n: number) => String(n).padStart(2, '0');
export function fmtLeft(ms: number): string { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return d > 0 ? `${d}g ${pad(h)}sa` : h > 0 ? `${pad(h)}:${pad(m)}:${pad(x)}` : `${pad(m)}:${pad(x)}`; }
const dts = (t: number) => new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });
export const SCOPE_NOTE = { career: ['Kariyer takvimine bağlı', 'Tied to the career calendar'], online: ['Sunucu takvimi • Pzt 00:00 – Per 00:00', 'Server calendar • Mon–Wed'], clan: ['Sunucu takvimi • klan kasası ve yetkilerle', 'Server calendar • clan treasury & roles'] } as const;
/** Kompakt dönem durumu kartı (3 alan için ortak). Açık: yeşil/altın; kapalı: sade kilit/kırmızı; son gün: sıcak altın/turuncu (ince, sürekli yanıp sönmez). */
export function TransferStatusCard({ scope: _scope, compact: _compact }: { scope: 'career' | 'online' | 'clan'; compact?: boolean }) {
  return null; // V4.3.47: transfer dönemi kaldırıldı (Global Pazar 7/24); geri sayım/uyarı kartı yok
}
export function TransferStatusCardLegacy({ scope, compact }: { scope: 'career' | 'online' | 'clan'; compact?: boolean }) {
  const s = useStore((x) => x.save as G.Save | null); const sv = useServerWindows(); const [, tick] = useState(0);
  useEffect(() => { if (scope === 'career') return; const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, [scope]);
  const lang = getLang() === 'tr' ? 'tr' : 'en';
  let open = false, last = false, title = '', line = '', right = '', prog = 0, stale = false, sub = '';
  if (scope === 'career') {
    if (!s) return null; const st = TW.status(s); open = st.open; last = st.lastDay; prog = st.progress; title = st.kind === 'winter' ? L('Kış transfer dönemi', 'Winter window') : st.kind === 'summer' ? L('Yaz transfer dönemi', 'Summer window') : L('Transfer dönemi', 'Transfer window');
    const fmt = (d: number) => dateShort(s, d, lang);
    if (st.open) { line = L(`${fmt(st.from < 0 ? 0 : st.from)}${st.from < 0 ? '' : ''} – ${fmt(st.to)} (dahil)`, `${fmt(st.from < 0 ? 0 : st.from)} – ${fmt(st.to)} (incl.)`); right = st.lastDay ? L('SON GÜN', 'LAST DAY') : L(`${st.daysLeft} gün kaldı`, `${st.daysLeft} days left`); }
    else { line = st.nextOpenIn != null ? L(`Sonraki dönem: ${fmt(st.from)} • ${st.nextOpenIn} oyun günü sonra`, `Next: ${fmt(st.from)} • in ${st.nextOpenIn} game days`) : L('Sonraki dönem: yeni sezon yazı', 'Next: next season summer'); right = st.nextOpenIn != null ? L(`${st.nextOpenIn} oyun günü`, `${st.nextOpenIn} game days`) : '—'; }
    sub = L(...(SCOPE_NOTE.career as unknown as [string, string]));
  } else {
    const w = sv?.[scope]; if (!w) return <div className="tsc closed" role="status"><span className="tsc-ic"><Icon name="swap" size={16} /></span><div className="tsc-m"><b>{scope === 'clan' ? L('Klan transfer dönemi', 'Clan window') : L('Online transfer dönemi', 'Online window')}</b><small>{L('Sunucu durumu alınamadı. İşlem onaylanmaz.', 'Server status unavailable. Actions are not confirmed.')}</small></div></div>;
    const now = serverNow(); open = w.open && (w.closeAt === null || now < w.closeAt); stale = sv!.stale; title = scope === 'clan' ? L('Klan transfer dönemi', 'Clan window') : L('Online transfer dönemi', 'Online window');
    if (open && w.closeAt) { const left = w.closeAt - now; last = left <= 24 * 3600_000; prog = w.openAt ? Math.min(1, Math.max(0, (now - w.openAt) / (w.closeAt - w.openAt))) : 0; line = L(`Kapanış: ${dts(w.closeAt)}`, `Closes: ${dts(w.closeAt)}`); right = fmtLeft(left); }
    else { line = w.nextOpenAt ? L(`Sonraki açılış: ${dts(w.nextOpenAt)}`, `Opens: ${dts(w.nextOpenAt)}`) : L('Planlanmış dönem yok', 'No window planned'); right = w.nextOpenAt ? fmtLeft(w.nextOpenAt - now) : '—'; }
    sub = L(...(SCOPE_NOTE[scope] as unknown as [string, string]));
  }
  return <div className={`tsc ${open ? (last ? 'last' : 'open') : 'closed'}${compact ? ' cmp' : ''}`} role="status" aria-live="off">
    <span className="tsc-ic"><Icon name={open ? 'swap' : 'lock'} size={16} /></span>
    <div className="tsc-m"><b>{title} <em>{open ? L('AÇIK', 'OPEN') : L('KAPALI', 'CLOSED')}</em>{stale && <i className="tsc-st">{L('eski veri', 'stale')}</i>}</b><small>{line}</small>{!compact && <small className="tsc-sub">{sub}</small>}</div>
    <div className="tsc-r"><strong>{right}</strong></div>
    <span className="tsc-bar"><i style={{ width: `${Math.round(prog * 100)}%` }} /></span>
  </div>;
}
