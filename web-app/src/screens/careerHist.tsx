import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as K from '../game/careerHist';
import { Icon } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const num = (n: number | null | undefined) => (n == null ? L('bilinmiyor', 'unknown') : Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB'));
const money = (n: number) => (n > 0 ? `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın` : L('Bedelsiz', 'Free'));
const CUP: Record<string, [string, string]> = { league: ['Lig şampiyonluğu', 'League title'], national: ['Ulusal Kupa', 'National Cup'], champions: ['Şampiyonlar Arenası', 'Champions Arena'], europe: ['Avrupa Elit', 'Europe Elite'], continents: ['Kıtalar Kupası', 'Continents Cup'], world: ['Dünya Kupası', 'World Cup'], boot: ['Altın Ayakkabı', 'Golden Boot'], glove: ['Altın Eldiven', 'Golden Glove'], player: ['Yılın Futbolcusu', 'Player of the Year'], young: ['Yılın Genç Yeteneği', 'Young Talent of the Year'] };
const KIND: Record<string, [string, string]> = { buy: ['Satın alma', 'Purchase'], sell: ['Satış', 'Sale'], free: ['Serbest', 'Free signing'], swap: ['Takas', 'Swap'], bot: ['Transfer', 'Transfer'], loan: ['Kiralık', 'Loan'], release: ['Sözleşme bitti', 'Contract ended'] };
const Tot = ({ t, label }: { t: K.Tot; label: string }) => <div className="card"><b>{label}</b><div className="grid3 sm center" style={{ marginTop: 6 }}>
  <span>{L('Maç', 'Apps')}<br /><b>{t.apps}</b></span><span>{L('İlk 11', 'Starts')}<br /><b>{t.starts}</b></span><span>{L('Dakika', 'Minutes')}<br /><b>{num(t.minutes)}</b></span>
  <span>{L('Gol', 'Goals')}<br /><b>{t.goals}</b></span><span>{L('Asist', 'Assists')}<br /><b>{t.assists}</b></span><span>{L('Kart', 'Cards')}<br /><b>🟨{t.yellow} 🟥{t.red}</b></span></div></div>;

/** Oyuncu kariyer geçmişi: sezon/kulüp/maç/dakika/gol/asist/kart (lig ve kupa ayrı), transferler, başarılar, sakatlıklar, emeklilik. Veri yoksa "bilinmiyor". */
export function CareerHist() {
  const s = useStore((x) => x.save as G.Save), params = useStore((x) => x.params) as { pid?: string } | undefined; const list = K.roster(s); const [pid, setPid] = useState<string | null>(params?.pid ?? null);
  const cur = pid ? list.find((x) => x.id === pid) : null;
  if (!pid || !cur) return <Page title={L('Futbolcu Kariyeri', 'Player Careers')} back>
    <div className="card sm">{L('Bir oyuncu seçin. Ayrılan oyuncuların geçmişi de burada kalır; kimlikleri değişmez.', 'Pick a player. Former players keep their history here under the same ID.')}</div>
    {list.map((p) => <button key={p.id} className="card row" style={{ gap: 8, width: '100%', textAlign: 'start' }} onClick={() => setPid(p.id)}><Icon name="team" size={18} /><b>{p.name}</b><span className="sm">{p.pos}</span><span className="sp" /><span className="sm">{p.apps} {L('maç', 'apps')}</span>{!p.active && <span className="chip">{L('ayrıldı', 'left')}</span>}</button>)}
  </Page>;
  const c = K.careerOf(s, pid), tot = K.totals(s, pid), ss = K.seasons(s, pid), tr = K.transfers(s, pid), ho = K.honours(s, pid); const live = s.players.find((x) => x.id === pid);
  const maxG = Math.max(1, ...ss.map((x) => x.all.goals + x.all.assists));
  return <Page title={cur.name} back>
    <button className="btn sec sm" onClick={() => setPid(null)}>← {L('Oyuncu listesi', 'Player list')}</button>
    {c?.end && !live && <div className="card sm">{c.end.kind === 'retired' ? L(`Emekli oldu (sezon ${c.end.season}, ${c.end.age} yaşında).`, `Retired (season ${c.end.season}, age ${c.end.age}).`) : L(`Sözleşmesi bitti, kulüpten ayrıldı (sezon ${c.end.season}).`, `Contract ended, left the club (season ${c.end.season}).`)}</div>}
    <Tot t={tot.all} label={L('Toplam kariyer', 'Career total')} />
    {tot.prior.apps > 0 && <div className="card sm">{L(`Bu özellikten önceki ${tot.prior.apps} maçlık istatistik tek satırda taşındı; sezon, kulüp ve dakika bilgisi bilinmiyor.`, `${tot.prior.apps} earlier appearances are carried as one line; season, club and minutes are unknown.`)}</div>}
    <div className="grid2"><Tot t={tot.league} label={L('Lig', 'League')} /><Tot t={tot.cup} label={L('Kupalar', 'Cups')} /></div>
    <div className="card"><b>{L('Sezon sezon', 'Season by season')}</b>
      {ss.length === 0 ? <div className="sm">{L('Kayıt yok (bilinmiyor).', 'No records (unknown).')}</div> : <table style={{ width: '100%', fontSize: 13, marginTop: 6 }}><thead><tr><th style={{ textAlign: 'start' }}>{L('Sezon', 'Season')}</th><th style={{ textAlign: 'start' }}>{L('Kulüp', 'Club')}</th><th>{L('Maç', 'Apps')}</th><th>{L('Dk', 'Min')}</th><th>{L('Gol', 'G')}</th><th>{L('As', 'A')}</th><th>{L('Lig/Kupa', 'Lg/Cup')}</th></tr></thead><tbody>
        {ss.map((x, i) => <tr key={i}><td>{x.season ?? L('Önceki', 'Earlier')}</td><td>{x.clubName ?? L('bilinmiyor', 'unknown')}</td><td align="center">{x.all.apps}</td><td align="center">{x.season == null ? '—' : num(x.all.minutes)}</td><td align="center">{x.all.goals}</td><td align="center">{x.all.assists}</td><td align="center">{x.season == null ? '—' : `${x.league.apps}/${x.cup.apps}`}</td></tr>)}</tbody></table>}
      {ss.filter((x) => x.season != null).length > 0 && <svg viewBox={`0 0 ${Math.max(120, ss.length * 44)} 70`} width="100%" height="70" role="img" aria-label={L('Sezon başına gol+asist grafiği', 'Goals+assists per season chart')} style={{ marginTop: 8 }}>
        {ss.map((x, i) => { const h = ((x.all.goals + x.all.assists) / maxG) * 48; return <g key={i}><rect x={i * 44 + 8} y={56 - h} width={28} height={h} rx={3} fill="#2563eb" /><text x={i * 44 + 22} y={67} fontSize={9} textAnchor="middle" fill="#9fb3d9">{x.season ?? '·'}</text></g>; })}</svg>}
    </div>
    <div className="card"><b>{L('Transfer geçmişi', 'Transfer history')}</b>
      {tr.length === 0 ? <div className="sm">{L('Kayıtlı transfer yok (önceki kulüpler bilinmiyor).', 'No recorded transfers (earlier clubs unknown).')}</div> : tr.map((x, i) => <div key={i} className="row sm" style={{ gap: 8, marginTop: 4 }}><span>{L('Sezon', 'S')} {x.season}</span><span>{x.from} → {x.to}</span><span className="sp" /><span>{L(...(KIND[x.kind] || KIND.bot))} • {money(x.fee)}</span></div>)}</div>
    <div className="card"><b>{L('Başarılar', 'Honours')}</b>{ho.length === 0 ? <div className="sm">{L('Henüz yok.', 'None yet.')}</div> : ho.map((h, i) => <div key={i} className="row sm" style={{ gap: 8, marginTop: 4 }}><Icon name="trophy" size={16} /><span>{L(...(CUP[h.cup] || CUP.national))}</span><span className="sp" /><span>{L('Sezon', 'Season')} {h.season}</span></div>)}</div>
    <div className="card"><b>{L('Sakatlıklar', 'Injuries')}</b>{!c || c.injuries.length === 0 ? <div className="sm">{L('Kayıtlı sakatlık yok.', 'No recorded injuries.')}</div> : c.injuries.slice().reverse().map((x, i) => <div key={i} className="row sm" style={{ marginTop: 4 }}><span>{L('Sezon', 'Season')} {x.season} • {L('Tur', 'Rd')} {x.round}</span><span className="sp" /><span>{x.type} • {x.matches} {L('maç', 'matches')}</span></div>)}</div>
  </Page>;
}
