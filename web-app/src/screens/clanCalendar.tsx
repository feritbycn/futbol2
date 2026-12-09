import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Icon } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const TZ = 'Europe/Istanbul';
interface Ev { id: string; kind: string; ts: number; title: { key: string; args?: Record<string, any> }; ref?: string; live?: boolean; status?: string; deeplink?: string }
const text = (e: Ev) => { const a = e.title.args || {}; switch (e.title.key) {
  case 'war': return L(`${a.size}v${a.size} klan karşılaşması • ${a.opp}`, `${a.size}v${a.size} clan match • ${a.opp}`);
  case 'war_lock': return L(`Kadro kilidi • ${a.opp}`, `Roster lock • ${a.opp}`);
  case 'tour_open': return L(`${a.name}: kayıtlar açılır`, `${a.name}: registration opens`);
  case 'tour_close': return L(`${a.name}: kayıtlar kapanır`, `${a.name}: registration closes`);
  case 'tour_draw': return L(`${a.name}: kura çekimi`, `${a.name}: draw`);
  case 'tour_round': return L(`${a.name}: ${a.round}`, `${a.name}: ${a.round}`);
  case 'task_reset': return L('Görev yenileme', 'Task reset');
  case 'week_close': return L('Haftalık lig/sıralama kapanışı', 'Weekly league/ranking close'); default: return e.title.key; } };
const ICON: Record<string, string> = { war: 'shield', war_lock: 'lock', tour_open: 'trophy', tour_close: 'trophy', tour_draw: 'trophy', tour_round: 'ball', task_reset: 'clock', week_close: 'table' };
const fmtDay = (ts: number) => new Intl.DateTimeFormat(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(ts);
const fmtTime = (ts: number) => new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(ts);
const dayKey = (ts: number) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(ts);

/** Klan Takvimi: sunucu kayıtları (UTC) Europe/Istanbul'da gösterilir; telefon saati/kariyer tarihi kullanılmaz. */
export function ClanCalendar() {
  const go = useStore((s) => s.go); const [days, setDays] = useState(14); const [st, setSt] = useState<{ s: 'loading' | 'ok' | 'err' | 'noclan' | 'offline'; ev?: Ev[]; now?: number }>({ s: 'loading' });
  const load = async () => { setSt({ s: 'loading' }); const { api, getSess } = await import('../game/online'); if (!getSess()) return setSt({ s: 'offline' }); const from = new Date(Date.now() - 6 * 3600_000).toISOString(), to = new Date(Date.now() + days * 86_400_000).toISOString(); const r = await api('GET', `/api/clan/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`); if (r.ok) setSt({ s: 'ok', ev: r.data.events, now: r.data.now }); else setSt({ s: r.status === 404 ? 'noclan' : 'err' }); };
  useEffect(() => { void load(); }, [days]);
  const groups = new Map<string, Ev[]>(); for (const e of st.ev || []) { const k = dayKey(e.ts); (groups.get(k) || groups.set(k, []).get(k)!).push(e); }
  return (<Page title={L('Klan Takvimi', 'Clan Calendar')} back>
    <div className="card"><b>{L('Resmi klan zamanları', 'Official clan times')}</b><div className="sm mut">{L('Saat dilimi: Europe/Istanbul (TSİ, UTC+3). Zamanlar sunucu kayıtlarından gelir; telefon saatini veya kariyer tarihini değiştirmek bunları etkilemez.', 'Time zone: Europe/Istanbul (UTC+3). Times come from server records; changing the phone clock or career date does not affect them.')}</div>
      <div className="seg" style={{ marginTop: 6 }}>{[7, 14, 31].map((d) => <button key={d} className={days === d ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => setDays(d)}>{d} {L('gün', 'days')}</button>)}</div></div>
    {st.s === 'loading' && <div className="card sm mut">{L('Yükleniyor…', 'Loading…')}</div>}
    {st.s === 'offline' && <div className="card"><b>{L('Çevrimiçi giriş gerekli', 'Online sign-in required')}</b><div className="sm mut">{L('Klan takvimi için çevrimiçi hesapla giriş yap.', 'Sign in with an online account to see the clan calendar.')}</div></div>}
    {st.s === 'noclan' && <div className="card"><b>{L('Klanın yok', 'No clan')}</b><div className="sm mut">{L('Bir klana katılınca resmi takvim burada görünür.', 'The official calendar appears once you join a clan.')}</div><button className="btn full" style={{ marginTop: 6, minHeight: 44 }} onClick={() => go('clan')}>{L('Klanlara git', 'Go to clans')}</button></div>}
    {st.s === 'err' && <div className="card" style={{ borderColor: 'var(--red)' }}><b>{L('Takvim yüklenemedi', 'Could not load calendar')}</b><button className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} onClick={load}>{L('Yeniden dene', 'Retry')}</button></div>}
    {st.s === 'ok' && groups.size === 0 && <div className="card sm mut">{L('Bu aralıkta planlı klan olayı yok.', 'No scheduled clan events in this range.')}</div>}
    {[...groups.entries()].map(([k, list]) => <div className="card" key={k}><b style={{ textTransform: 'capitalize' }}>{fmtDay(list[0].ts)}</b>
      {list.map((e) => <div key={e.id} className="row" style={{ gap: 8, padding: '8px 0', borderTop: '1px solid #ffffff14', alignItems: 'center' }}><Icon name={ICON[e.kind] || 'clock'} size={16} /><span className="sm" style={{ minWidth: 70 }}><b>{fmtTime(e.ts)}</b> <span className="mut">TSİ</span></span><div className="sp sm">{text(e)}{e.live && <span style={{ color: '#ef4444', fontWeight: 700, marginInlineStart: 6 }}>{L('CANLI', 'LIVE')}</span>}</div>{e.deeplink && <button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => go('clan')}>{L('İncele', 'View')}</button>}</div>)}</div>)}
  </Page>);
}
