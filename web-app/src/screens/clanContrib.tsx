// 39/64 klan üye katkıları: SPORTİF katkı tablosu (galibiyet/gol/asist/savunma/turnuva) ve DESTEK tablosu (bağış/görev/faaliyet) AYRI; haftanın yıldızı, unvan/rozet geçmişi, kişisel reklam gizliliği.
import { useSubPage } from '../game/friendsLive';
import React, { useCallback, useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { useStore } from '../game/store';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (n: number) => n.toLocaleString('tr-TR');
const TITLE: Record<string, [string, string]> = { hero: ['Kahraman', 'Hero'], striker: ['Golcü', 'Striker'], playmaker: ['Oyun kurucu', 'Playmaker'], wall: ['Duvar', 'Wall'], star: ['Haftanın yıldızı', 'Star of the week'] };
const tt = (k?: string | null) => (k && TITLE[k] ? TITLE[k][getLang() === 'tr' ? 0 : 1] : '');
export function ClanContribScreen() {
  const notify = useStore((x) => x.notify); const [per, setPer] = useState<'wk' | 'mo' | 'all'>('wk'); const [tab, setTab] = useState<'sport' | 'support' | 'awards'>('sport'); useSubPage('clanContrib', tab); const [d, setD] = useState<any>(null); const [err, setErr] = useState(''); const [aw, setAw] = useState<any[]>([]);
  const load = useCallback(async () => { const r = await api('GET', `/api/clan/contrib?period=${per}`); if (r.ok) { setD(r.data); setErr(''); } else setErr((r.data as any)?.error === 'no_clan' ? L('Klan üyeliği gerekli', 'Clan membership required') : L('Çevrimiçi hesap gerekli', 'Online account required')); }, [per]);
  useEffect(() => { load(); }, [load]); useEffect(() => { if (tab === 'awards') api('GET', '/api/clan/contrib/awards').then((r) => r.ok && setAw((r.data as any).awards)); }, [tab]);
  if (err) return <Page title={L('Katkı sıralaması', 'Contribution ranking')} back><div className="card center mut">{err}</div></Page>;
  return <Page title={L('Katkı sıralaması', 'Contribution ranking')} back>
    <div className="seg" style={{ marginBottom: 8 }}>{([['wk', L('Haftalık', 'Weekly')], ['mo', L('Aylık', 'Monthly')], ['all', L('Tümü', 'All')]] as const).map(([k, l]) => <button key={k} className={per === k ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => setPer(k)}>{l}</button>)}</div>
    <div className="seg" style={{ marginBottom: 8 }}>{([['sport', L('Katkı tablosu', 'Sport')], ['support', L('Destek tablosu', 'Support')], ['awards', L('Rozetler', 'Awards')]] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} style={{ minHeight: 44 }} onClick={() => setTab(k)}>{l}</button>)}</div>
    {d?.star && tab !== 'awards' && <div className="card sm"><b>{L('Haftanın yıldızı', 'Star of the week')}</b> • {d.star.name}<br /><span className="mut">{L('Gerçek maç istatistiği', 'Real match stats')} • {d.star.rating}</span></div>}
    {tab === 'sport' && <>{d?.sport.map((r: any) => <div key={r.userId} className="card row2 sm" style={r.userId === d.me.userId ? { borderLeft: '4px solid #fbbf24' } : undefined}><b style={{ width: 26 }}>{r.rank}</b><span style={{ flex: 1 }}><b>{r.name}</b>{r.title && <span className="gold"> • {tt(r.title)}</span>}<br /><span className="mut">{r.win} {L('galibiyet', 'wins')} • {r.goal} {L('gol', 'goals')} • {r.assist} {L('asist', 'ast')} • {r.defense} {L('savunma', 'def')} • {r.tour} {L('turnuva', 'tour')}{r.ads != null ? ` • ${r.ads} ${L('reklam', 'ads')}` : ''}</span></span><b className="gold">{r.pts} {L('puan', 'pts')}</b></div>)}
      <div className="card sm mut">{L(`Puan: galibiyet ${d?.formula.win}, gol ${d?.formula.goal}, asist ${d?.formula.assist}, savunma ${d?.formula.defense}, turnuva maçı ${d?.formula.tour}. Bağış, para ve reklam sportif puanı belirlemez.`, `Points: win ${d?.formula.win}, goal ${d?.formula.goal}, assist ${d?.formula.assist}, defense ${d?.formula.defense}, tournament match ${d?.formula.tour}. Donations, money and ads never affect sporting points.`)}</div></>}
    {tab === 'support' && <>{d?.support.map((r: any) => <div key={r.userId} className="card row2 sm"><b style={{ width: 26 }}>{r.rank}</b><span style={{ flex: 1 }}><b>{r.name}</b><br /><span className="mut">{L('Bağış', 'Donations')} {r.n} ({fmt(r.amount)}) • {L('giriş', 'check-in')} {r.checkin} • {L('antrenman', 'practice')} {r.practice}</span></span><b className="gold">{r.pts} {L('puan', 'pts')}</b></div>)}<div className="card sm mut">{L('Destek tablosu sportif sıralamadan ayrıdır.', 'The support table is separate from the sporting ranking.')}</div></>}
    {tab === 'awards' && <>{aw.length === 0 && <div className="card sm mut">{L('Henüz rozet yok.', 'No awards yet.')}</div>}{aw.map((a, i) => <div key={i} className="card sm"><b className="gold">{tt(a.kind)}</b> • {a.period}</div>)}
      {d && <button className="btn sec full" style={{ minHeight: 44 }} onClick={async () => { const r = await api('POST', '/api/clan/contrib/privacy', { shareAds: !d.me.shareAds }); if (r.ok) { notify(L('Kaydedildi', 'Saved')); load(); } }}>{d.me.shareAds ? L('Reklam sayımı herkese açık — gizle', 'Ad count is public — hide') : L('Reklam sayımı özel — paylaş', 'Ad count is private — share')}</button>}</>}
  </Page>;
}
