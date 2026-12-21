import * as V34 from '../game/v34';
import { FxName } from '../ui/FxName';
import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as O from '../game/oppAnalysis';
import { api } from '../game/online';
import { Icon } from '../ui/common';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const TXT = (i: O.Insight) => L(i.tr, i.en);
const MENT: Record<string, [string, string]> = { defensive: ['savunmacı', 'defensive'], balanced: ['dengeli', 'balanced'], attacking: ['hücumcu', 'attacking'] };
const PRESS: Record<string, [string, string]> = { low: ['düşük pres', 'low press'], normal: ['normal pres', 'normal press'], high: ['yüksek pres', 'high press'] };
const Tag = ({ r }: { r: string }) => <span className={`fxtag ${r === 'W' ? 'gold' : r === 'D' ? 'silver' : 'bronze'}`} style={{ marginInlineEnd: 4 }}>{r}</span>;
const Empty = ({ why }: { why: string }) => <div className="card"><b>{L('Yeterli veri yok', 'Not enough data')}</b><div className="sm">{why}</div></div>;
function AdviceCard({ a, onApply, applied }: { a: O.Advice; onApply: () => void; applied: boolean }) {
  return <div className="card"><b>{L('Asistan önerisi', 'Assistant advice')}</b><div className="sm">{a.formation ? `${a.formation} • ` : ''}{L(...MENT[a.mentality])} • {L(...PRESS[a.press])}</div>
    <ul className="sm" style={{ margin: '6px 0', paddingInlineStart: 18 }}>{a.reasons.map((r) => <li key={r.key}>{TXT(r)}</li>)}</ul>
    <div className="sm mut">{L('Kural bazlı bir öneridir; geçmiş verilere dayanır, sonucu garanti etmez.', 'Rule-based advice from past data; it does not guarantee a result.')}</div>
    <button className="btn full" style={{ marginTop: 8 }} disabled={applied} onClick={onApply}><Icon name="tactics" size={16} /> {applied ? L('Taktik hazırlandı', 'Tactics prepared') : L('Taktik hazırla', 'Prepare tactics')}</button></div>;
}
const List = ({ title, items, empty }: { title: string; items: O.Insight[]; empty: string }) => <div className="card"><b>{title}</b>{items.length ? items.map((i) => <div key={i.key} className="sm" style={{ marginTop: 4 }}>• {TXT(i)}</div>) : <div className="sm mut">{empty}</div>}</div>;

/** Maç öncesi rakip analizi (takım: gerçek lig sonuçları + kamuya açık diziliş/güç; klan: gerçek savaş kayıtları). Gizli rakip taktiği gösterilmez. */
export function OppAnalysis() {
  const s = useStore((x) => x.save as G.Save), params = (useStore((x) => x.params) || {}) as { opp?: string; war?: string; mine?: number }, mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  useEffect(() => { const f = (params as any).fid || G.myFixture(s)?.id; if (f && !params.war) mut((x: G.Save) => { V34.markOppSeen(x, f); }); }, []); // V3.4: inceleme ekranı gerçekten açıldı
  const [applied, setApplied] = useState(false); const [clan, setClan] = useState<any>(null); const [err, setErr] = useState('');
  useEffect(() => { if (!params.war) return; void api<any>('GET', `/api/war/${params.war}/analysis`).then((r) => { if (r.ok) setClan(r.data); else setErr(String(r.data?.error || 'error')); }); }, [params.war]);
  const apply = (a: O.Advice) => { mut((x: G.Save) => O.applyAdvice(x, a)); setApplied(true); notify(L('Taktik hazırlandı', 'Tactics prepared')); };
  if (params.war) {
    if (err) return <Page title={L('Rakip Analizi', 'Opponent Analysis')} back><Empty why={err} /></Page>; if (!clan) return <Page title={L('Rakip Analizi', 'Opponent Analysis')} back><div className="card sm">…</div></Page>;
    const r = O.analyzeClan({ form: clan.form, winRate: clan.winRate, avgStrength: clan.avgStrength, attack: clan.attack, defense: clan.defense }, params.mine ?? null);
    return <Page title={`${L('Rakip Klan', 'Opponent Clan')}: ${clan.clan.name}`} back>
      <div className="card"><div style={{ marginBottom: 6 }}><FxName kind="clan" id={clan.clan.id > 0 ? clan.clan.id : null}><b>{clan.clan.name}</b></FxName></div><b>{L('Son savaşlar', 'Recent wars')}</b><div style={{ marginTop: 6 }}>{clan.form.length ? clan.form.map((f: string, i: number) => <Tag key={i} r={f} />) : <span className="sm mut">{L('Kayıt yok', 'No record')}</span>}</div><div className="sm">{L('Galibiyet oranı', 'Win rate')}: %{clan.winRate} • {L('Ort. oyuncu gücü', 'Avg player strength')}: {clan.avgStrength}</div></div>
      {r.empty ? <Empty why={L(`Öneri için en az ${O.MIN_MATCHES} savaş kaydı gerekir; şimdilik ${clan.form.length}.`, `Advice needs at least ${O.MIN_MATCHES} war records; there are ${clan.form.length}.`)} /> : <>
        <List title={L('Güçlü yönler', 'Strengths')} items={r.strengths} empty={L('Belirgin güçlü yön yok.', 'No clear strengths.')} /><List title={L('Zayıf yönler', 'Weaknesses')} items={r.weaknesses} empty={L('Belirgin zayıf yön yok.', 'No clear weaknesses.')} />
        {r.advice && <AdviceCard a={r.advice} applied={applied} onApply={() => apply(r.advice!)} />}</>}
    </Page>;
  }
  const f = G.myFixture(s); const oppId = params.opp || (f ? (f.home === G.MY_ID ? f.away : f.home) : ''); if (!oppId) return <Page title={L('Rakip Analizi', 'Opponent Analysis')} back><Empty why={L('Sıradaki rakip yok.', 'No upcoming opponent.')} /></Page>;
  const a = O.analyze(s, oppId); const nm = (id: string) => G.clubDef(s, id)?.name ?? id;
  return <Page title={`${L('Rakip', 'Opponent')}: ${a.oppName}`} back>
    <div className="card"><b>{L(`Son ${a.results.length} gerçek maç`, `Last ${a.results.length} real matches`)}</b>
      {a.results.length === 0 ? <div className="sm mut" style={{ marginTop: 4 }}>{L('Bu sezon henüz oynanmış maçı yok.', 'No matches played yet this season.')}</div> : <>
        <div style={{ marginTop: 6 }}>{a.results.slice(0, 5).map((r) => <Tag key={r.round} r={r.r} />)}</div>
        {a.results.map((r) => <div key={r.round} className="row sm" style={{ marginTop: 3 }}><span>{L('Hafta', 'Wk')} {r.round} • {r.home ? L('İç saha', 'Home') : L('Deplasman', 'Away')} • {nm(r.vs)}</span><span className="sp" /><b>{r.gf}–{r.ga}</b></div>)}</>}
      {a.facts && <div className="sm" style={{ marginTop: 6 }}>{L('Maç başına gol', 'Goals per match')}: {a.facts.gfpm} • {L('yenen', 'conceded')}: {a.facts.gapm} • {L('puan', 'points')}: {Math.round(a.facts.ppm * 100) / 100}</div>}</div>
    {a.empty ? <Empty why={a.reason === 'noMatches' ? L('Rakibin oynanmış maçı yok; gerçek veri oluşana kadar öneri üretilmez.', 'The opponent has no played matches; no advice until real data exists.') : L(`Öneri için en az ${O.MIN_MATCHES} oynanmış maç gerekir; şimdilik ${a.results.length}.`, `Advice needs at least ${O.MIN_MATCHES} played matches; there are ${a.results.length}.`)} /> : <>
      <div className="card"><b>{L('Kamuya açık diziliş ve güç', 'Public formation and strength')}</b><div className="sm">{L('Bu sezon kullandığı diziliş', 'Formation used this season')}: <b>{a.formation}</b></div>
        {a.power && <table style={{ width: '100%', fontSize: 13, marginTop: 6 }}><thead><tr><th style={{ textAlign: 'start' }} /><th>{L('Rakip', 'Opp')}</th><th>{L('Biz', 'Us')}</th></tr></thead><tbody>{(['attack', 'midfield', 'defense', 'keeper'] as const).map((k) => <tr key={k}><td>{L({ attack: 'Hücum', midfield: 'Orta saha', defense: 'Savunma', keeper: 'Kaleci' }[k], { attack: 'Attack', midfield: 'Midfield', defense: 'Defence', keeper: 'Keeper' }[k])}</td><td align="center">{a.power!.opp[k]}</td><td align="center">{a.power!.mine[k]}</td></tr>)}</tbody></table>}
        <div className="sm mut" style={{ marginTop: 4 }}>{L('Rakibin taktik ayarları gizlidir ve burada gösterilmez.', 'The opponent’s tactical settings are hidden and not shown here.')}</div></div>
      <List title={L('Güçlü yönler', 'Strengths')} items={a.strengths} empty={L('Belirgin güçlü yön yok.', 'No clear strengths.')} /><List title={L('Zayıf yönler', 'Weaknesses')} items={a.weaknesses} empty={L('Belirgin zayıf yön yok.', 'No clear weaknesses.')} />
      <div className="card"><b>{L('Bizimle geçmiş maçlar', 'Past meetings with us')}</b>{a.h2h ? <div className="sm">{L(`${a.h2h.n} maç`, `${a.h2h.n} matches`)}: {L('şut', 'shots')} {a.h2h.shotsFor} – {a.h2h.shotsAgainst} • {L('isabetli', 'on target')} {a.h2h.onTargetFor} – {a.h2h.onTargetAgainst} • {L('topla oynama', 'possession')} %{a.h2h.poss} • {L('korner', 'corners')} {a.h2h.corners[0]} – {a.h2h.corners[1]}</div> : <div className="sm mut">{L('Daha önce karşılaşmadık: şut/pas verisi yok.', 'No earlier meeting: no shot/pass data.')}</div>}</div>
      {a.advice && <AdviceCard a={a.advice} applied={applied} onApply={() => apply(a.advice!)} />}</>}
  </Page>;
}
