// 28/64 takım kupaları ekranı: kura (animasyonlu), grup tabloları (renkli katılım bölgeleri), fikstür, gerçek maç oynatma, kupa kaydı.
import React, { useEffect, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { Page } from './main';
import * as G from '../game/state';
import { nextUserMatch } from '../game/fixtureHub';
import * as Cups from '../game/cups';
import { calRead, dateStr } from '../game/calendar';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const PLACE_TR: Record<string, string> = { champion: 'Şampiyon', final: 'Finalist', semi: 'Yarı final', quarter: 'Çeyrek final', knockout: 'Eleme turu', group: 'Grup aşaması' };
export function CupsScreen() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const cs = Cups.cupsOf(s); const [sel, setSel] = useState(cs.eds[0]?.id || ''); const [reveal, setReveal] = useState(0);
  const ed = cs.eds.find((e) => e.id === sel) || cs.eds[0]; const nm = (id: string) => G.clubDef(s, id).name; const day = calRead(s).day;
  useEffect(() => { setReveal(0); if (!ed?.groups.length) return; const t = setInterval(() => setReveal((r) => (r >= ed.groups.length ? r : r + 1)), 260); return () => clearInterval(t); }, [ed?.id]);
  if (!ed) return <Page title={L('Kupalar', 'Cups')} back><div className="card sm mut">{L('Bu sezon kupa yok.', 'No cups this season.')}</div></Page>;
  const next = Cups.myNext(ed); const stageName = (st: string) => (st.startsWith('G') ? L(`Grup ${st.slice(1)}. maç`, `Group matchday ${st.slice(1)}`) : S.stageLabelTr[st] || st);
  const go = useStore((x) => x.go); const nu = nextUserMatch(s); const play = () => { if (!next) return; if (nu?.fixtureId !== next.id) return notify(L('Önce sıradaki maçı (daha yakın tarihli) oynamalısın.', 'Play the earlier match first.')); go('prematch', { fixtureId: next.id }); };
  const rows = Cups.groupRows(ed); const myG = ed.groups.findIndex((g) => g.includes(G.MY_ID));
  return <Page title={L('Kupalar', 'Cups')} back>
    <div className="row2" style={{ flexWrap: 'wrap', gap: 6, margin: '6px 0' }}>{cs.eds.map((e) => <button key={e.id} className={`btn sm ${e.id === ed.id ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setSel(e.id)}>{Cups.CUP_NAME_TR[e.cup]}</button>)}</div>
    <div className="card"><b>{Cups.CUP_NAME_TR[ed.cup]} • {L('Sezon', 'Season')} {ed.season}</b><div className="sm mut">{ed.done ? `${L('Bitti', 'Finished')}: ${nm(ed.champion!)}` : next ? `${L('Sıradaki', 'Next')}: ${stageName(next.stage)} • ${dateStr(s, next.day)} • ${nm(next.home)} – ${nm(next.away)}` : L('Elendiniz / bay turu: kalan maçlar tohumlu simülasyonla oynanır.', 'Eliminated or on a bye: remaining matches are simulated.')}</div>
      {next && <button className="btn full" style={{ minHeight: 44, marginTop: 6 }} disabled={next.day > day} onClick={play}>{next.day > day ? L(`Kupa günü: ${dateStr(s, next.day)}`, `Cup day: ${dateStr(s, next.day)}`) : L('Kupa maçını oyna', 'Play cup match')}</button>}
      <div className="sm mut" style={{ marginTop: 6 }}>{S.KNOCKOUT_RULES}</div></div>
    {ed.groups.length > 0 && <div className="card"><b>{L('Kura ve gruplar', 'Draw and groups')}</b>{rows.map((t, gi) => gi < reveal && <div key={gi} style={{ margin: '8px 0', opacity: 1, transition: 'opacity .25s', border: gi === myG ? '1px solid var(--accent, #3b82f6)' : undefined, borderRadius: 8, padding: 4 }}><div className="sm" style={{ fontWeight: 600 }}>{L('Grup', 'Group')} {String.fromCharCode(65 + gi)}</div>
      {t.map((r, i) => <div key={r.id} className="row2 sm" style={{ background: i < 2 ? 'rgba(34,197,94,.14)' : 'rgba(239,68,68,.12)', padding: '3px 6px', borderRadius: 6, margin: '2px 0' }}><span>{i + 1}. {nm(r.id)}{r.id === G.MY_ID ? ' ★' : ''}</span><span className="sp" /><span>{r.p} {L('maç', 'P')} • {r.pts} {L('puan', 'pts')} • {r.gf - r.ga >= 0 ? '+' : ''}{r.gf - r.ga} • {i < 2 ? L('Üst tur', 'Through') : ed.fixtures.every((f) => f.stage.startsWith('G') ? f.played || !t.some((x) => x.id === f.home) : true) ? L('Elendi', 'Out') : L('Elenme bölgesi', 'Relegation zone')}</span></div>)}</div>)}</div>}
    <div className="card"><b>{L('Fikstür', 'Fixtures')}</b>{ed.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID).map((f) => <div key={f.id} className="row2 sm" style={{ margin: '3px 0' }}><span>{stageName(f.stage)} • {dateStr(s, f.day)}</span><span className="sp" /><span>{nm(f.home)} {f.played ? `${f.hg}–${f.ag}${f.pens ? ` (${f.pens[0]}–${f.pens[1]} pen)` : ''}` : '–'} {nm(f.away)}{f.auto ? ` • ${L('otomatik', 'auto')}` : ''}</span></div>)}
      {ed.fixtures.filter((f) => f.home === G.MY_ID || f.away === G.MY_ID).length === 0 && <div className="sm mut">{L('Bu aşamada maçınız yok.', 'No matches for you at this stage.')}</div>}</div>
    <div className="card"><b>{L('Kupa kaydı', 'Cup record')}</b>{cs.archive.length === 0 ? <div className="sm mut">{L('Henüz tamamlanan kupa yok.', 'No finished cups yet.')}</div> : [...cs.archive].reverse().map((a) => <div key={a.id} className="sm" style={{ margin: '3px 0' }}>{Cups.CUP_NAME_TR[a.cup]} • {L('Sezon', 'Season')} {a.season} • {PLACE_TR[a.place]}{a.opp ? ` • ${L('final/son maç', 'last match')} ${G.clubDef(s, a.opp).name} ${a.score || ''}` : ''}</div>)}</div>
  </Page>;
}
