// 28/64 takım kupaları ekranı: kura (animasyonlu), grup tabloları (renkli katılım bölgeleri), fikstür, gerçek maç oynatma, kupa kaydı.
import React, { useEffect, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import { CupHistory } from '../ui/CupTable';
import { TrophyImg } from '../ui/TrophyImg';
import { Icon } from '../ui/common';
import * as G from '../game/state';
import { nextUserMatch } from '../game/fixtureHub';
import * as Cups from '../game/cups';
import { calRead, dateStr } from '../game/calendar';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export function CupsScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go); const cs = Cups.cupsOf(s); const [sel, setSel] = useState(cs.eds[0]?.id || ''); const [reveal, setReveal] = useState(0);
  const ed = cs.eds.find((e) => e.id === sel) || cs.eds[0]; const nm = (id: string) => G.clubDef(s, id).name; const day = calRead(s).day;
  useEffect(() => { setReveal(0); if (!ed?.groups.length) return; const t = setInterval(() => setReveal((r) => (r >= ed.groups.length ? r : r + 1)), 260); return () => clearInterval(t); }, [ed?.id]);
  const hist = <div className="card span2"><h3>{L('Kupa geçmişi', 'Cup history')}</h3><CupHistory /></div>;
  if (!ed) return <Page title={L('Kupalar', 'Cups')} back><div className="card sm mut span2">{L('Bu sezon kupa yok.', 'No cups this season.')}</div>{hist}</Page>;
  const next = Cups.myNext(ed); const stageName = (st: string) => (st.startsWith('G') ? L(`Grup ${st.slice(1)}. maç`, `Group matchday ${st.slice(1)}`) : S.stageLabelTr[st] || st);
  const nu = nextUserMatch(s); const play = () => { if (!next) return; if (nu?.fixtureId !== next.id) return notify(L('Önce sıradaki maçı (daha yakın tarihli) oynamalısın.', 'Play the earlier match first.')); go('prematch', { fixtureId: next.id }); };
  const mine = ed.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID); const rows = Cups.groupRows(ed); const myG = ed.groups.findIndex((g) => g.includes(G.MY_ID));
  return <Page title={L('Kupalar', 'Cups')} back>
    <div className="fbar"><div className="seg scroll">{cs.eds.map((e) => <button key={e.id} className={e.id === ed.id ? 'on' : ''} onClick={() => setSel(e.id)}>{Cups.CUP_NAME_TR[e.cup]}</button>)}</div></div>
    <div className="card cp-i"><div className="cup-h"><TrophyImg kind={ed.cup} size={56} fx={false} dim={ed.done && ed.champion !== G.MY_ID} /><span><b>{Cups.CUP_NAME_TR[ed.cup]}</b><small>{L('Sezon', 'Season')} {ed.season}</small></span></div>
      {ed.done ? <div className="sm">{L('Şampiyon', 'Champion')}: <b className="gold">{nm(ed.champion!)}</b></div> : next ? <div className="cp-n"><small>{L('Sıradaki maç', 'Next match')} · {stageName(next.stage)} · {dateStr(s, next.day)}</small><b>{nm(next.home)} – {nm(next.away)}</b></div> : <div className="sm mut">{L('Elendiniz / bay turu: kalan maçlar tohumlu simülasyonla oynanır.', 'Eliminated or on a bye: remaining matches are simulated.')}</div>}
      {next && <button className="btn full" style={{ marginTop: 8 }} disabled={next.day > day} onClick={play}><Icon name={next.day > day ? 'clock' : 'ball'} size={16} /> {next.day > day ? L(`Kupa günü: ${dateStr(s, next.day)}`, `Cup day: ${dateStr(s, next.day)}`) : L('Kupa maçını oyna', 'Play cup match')}</button>}
      <div className="sm mut" style={{ marginTop: 6 }}>{S.KNOCKOUT_RULES}</div></div>
    <div className="card"><h3>{L('Fikstür', 'Fixtures')}</h3>{mine.length === 0 ? <div className="sm mut">{L('Bu aşamada maçınız yok.', 'No matches for you at this stage.')}</div> : <div className="cp-f">{mine.map((f) => <div key={f.id} className="cp-r"><small>{stageName(f.stage)} · {dateStr(s, f.day)}{f.auto ? ` · ${L('otomatik', 'auto')}` : ''}</small><span><b className={f.home === G.MY_ID ? 'gold' : ''}>{nm(f.home)}</b><i>{f.played ? `${f.hg}–${f.ag}${f.pens ? ` (${f.pens[0]}–${f.pens[1]} pen)` : ''}` : '–'}</i><b className={f.away === G.MY_ID ? 'gold' : ''}>{nm(f.away)}</b></span></div>)}</div>}</div>
    {ed.groups.length > 0 && <div className="card span2"><b>{L('Kura ve gruplar', 'Draw and groups')}</b><div className="cp-g">{rows.map((t, gi) => gi < reveal && <div key={gi} style={{ margin: '8px 0', opacity: 1, transition: 'opacity .25s', border: gi === myG ? '1px solid var(--accent, #3b82f6)' : undefined, borderRadius: 8, padding: 4 }}><div className="sm" style={{ fontWeight: 600 }}>{L('Grup', 'Group')} {String.fromCharCode(65 + gi)}</div>
      {t.map((r, i) => <div key={r.id} className="row2 sm" style={{ background: i < 2 ? 'rgba(34,197,94,.14)' : 'rgba(239,68,68,.12)', padding: '3px 6px', borderRadius: 6, margin: '2px 0' }}><span>{i + 1}. {nm(r.id)}{r.id === G.MY_ID ? ' ★' : ''}</span><span className="sp" /><span>{r.p} {L('maç', 'P')} • {r.pts} {L('puan', 'pts')} • {r.gf - r.ga >= 0 ? '+' : ''}{r.gf - r.ga} • {i < 2 ? L('Üst tur', 'Through') : ed.fixtures.every((f) => f.stage.startsWith('G') ? f.played || !t.some((x) => x.id === f.home) : true) ? L('Elendi', 'Out') : L('Elenme bölgesi', 'Relegation zone')}</span></div>)}</div>)}</div></div>}
    {hist}
  </Page>;
}
