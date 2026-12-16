import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const KIND: Record<string, [string, string]> = { trophy: ['Kupa', 'Trophy'], star: ['Yıldız', 'Star'], badge: ['Rozet', 'Badge'], kit: ['Forma', 'Kit'], theme: ['Tema', 'Theme'] };
/** Ödül geçmişi (13/64): kişisel ödüller, klan kasası payları ve kalıcı koleksiyon (klan değişse de kalır). */
export function PrizeHistory() {
  const [d, setD] = useState<any>(null); const [st, setSt] = useState<'loading' | 'ok' | 'err' | 'offline'>('loading'); const fmt = (n: number) => n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB');
  useEffect(() => { (async () => { const { api, getSess } = await import('../game/online'); if (!getSess()) return setSt('offline'); const r = await api('GET', '/api/clan/prizes'); if (r.ok) { setD(r.data); setSt('ok'); } else setSt('err'); })(); }, []);
  return <Page title={L('Ödül Geçmişi', 'Prize History')} back>
    {st === 'loading' && <div className="card sm mut">{L('Yükleniyor…', 'Loading…')}</div>}{st === 'offline' && <div className="card sm">{L('Çevrimiçi hesapla giriş yap.', 'Sign in with an online account.')}</div>}{st === 'err' && <div className="card sm" style={{ color: 'var(--red)' }}>{L('Yüklenemedi', 'Could not load')}</div>}
    {d && <>
      <div className="card"><b>{L('Kişisel ödüllerim', 'My prizes')}</b>{d.mine.length === 0 && <div className="sm mut">{L('Henüz turnuva ödülü yok.', 'No tournament prizes yet.')}</div>}{d.mine.map((p: any) => <div key={p.tid} className="row" style={{ padding: '6px 0', borderTop: '1px solid #ffffff14' }}><div className="sp sm"><b>{p.name}</b> #{p.rank}<br /><span className="mut">{new Date(p.at).toLocaleDateString()}</span></div><div className="sm" style={{ textAlign: 'right' }}>+{fmt(p.amount)} Altın<br />+{p.diamonds} {L('elmas', 'diamonds')}</div></div>)}</div>
      <div className="card"><b>{L('Klan payları', 'Clan results')}</b>{d.clan.length === 0 && <div className="sm mut">{L('Klanın henüz ödül almadı.', 'Your clan has no prizes yet.')}</div>}{d.clan.map((p: any) => <div key={p.tid} className="sm" style={{ padding: '6px 0', borderTop: '1px solid #ffffff14' }}><b>{p.name}</b> #{p.rank}<br />{L('Üye payı', 'Member share')}: {fmt(p.memberShare)} Altın • {L('kişi başı', 'each')} {fmt(p.perPerson)} • {L('hak eden', 'eligible')} {p.paidMembers}<br />{L('Klan kasası', 'Clan treasury')}: {fmt(p.clanShare)} Altın{p.ineligible ? ` • ${L('hak kazanmayan', 'ineligible')} ${p.ineligible}` : ''}</div>)}</div>
      <div className="card"><b>{L('Koleksiyon (kalıcı)', 'Collection (permanent)')}</b><div className="sm mut">{L('Kupa, yıldız, rozet, forma ve tema klandan ayrılsan da kalır.', 'Trophies, stars, badges, kits and themes stay even if you leave the clan.')}</div><div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>{d.collection.map((c: any) => <span key={c.id} className="badge-demo">{L(...KIND[c.kind] as [string, string])} • {c.tournament} #{c.rank}</span>)}</div></div></>}
  </Page>;
}
