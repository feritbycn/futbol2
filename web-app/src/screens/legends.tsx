import { useSubPage } from '../game/friendsLive';
import React, { useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Lg from '../game/legends';
import { Icon } from '../ui/common';
import { asset } from '../ui/card';
import { Page } from './main';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const money = (n: number) => `${Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`;
const ERR: Record<Lg.PlanErr, [string, string]> = { not_legend: ['Yalnızca efsaneler için', 'Legends only'], not_retired: ['Oyuncu henüz emekli olmadı', 'The player has not retired yet'], already: ['Jübile zaten yapıldı', 'Testimonial already held'], pending: ['Planlı bir jübile var', 'A testimonial is already planned'], season_over: ['Sezon sonuna çok az gün kaldı', 'Too close to season end'] };
const Rec = ({ title, rows, unit, seasonCol }: { title: string; rows: Lg.RecRow[]; unit: string; seasonCol?: boolean }) => <div className="card"><b>{title}</b>{rows.length === 0 ? <div className="sm mut">{L('Kayıt yok.', 'No records.')}</div> : rows.map((r, i) => <div key={`${r.id}${r.season ?? ''}`} className="row sm" style={{ marginTop: 3 }}><span>{i + 1}. {r.name}{seasonCol && r.season != null ? ` (${L('Sezon', 'S')} ${r.season})` : ''}</span><span className="sp" /><b>{r.value} {unit}</b></div>)}</div>;

/** Şeref salonu: efsaneler, kulüp rekorları ve jübile. Unvan satın alınamaz; jübile resmi maç değildir. */
export function Legends() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), go = useStore((x) => x.go), notify = useStore((x) => x.notify); const [tab, setTab] = useState<'hall' | 'rec' | 'tri'>('hall'); useSubPage('legends', tab);
  const hall = Lg.hallOfFame(s), rec = Lg.records(s), st = Lg.lof(s); const est = Lg.estimate(s);
  const plan = (id: string) => { const r = Lg.canPlan(s, id); if (!r.ok) return notify(L(...ERR[r.err])); mut((x: G.Save) => Lg.plan(x, id)); notify(L('Jübile planlandı', 'Testimonial planned')); };
  return <Page title={L('Şeref Salonu', 'Hall of Fame')} back>
    <div className="seg">{([['hall', L('Efsaneler', 'Legends')], ['rec', L('Rekorlar', 'Records')], ['tri', L('Jübile', 'Testimonials')]] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
    {tab === 'hall' && <>
      <div className="card sm">{L(`Efsane olmak için kulüpte en az ${Lg.LEGEND.seasons} sezon ve sportif katkı gerekir (${Lg.LEGEND.apps} maç, ${Lg.LEGEND.goals} gol, ${Lg.LEGEND.assists} asist veya ${Lg.LEGEND.trophies} kupa + ${Lg.LEGEND.trophyApps} maç). Unvan satın alınamaz.`, `A legend needs at least ${Lg.LEGEND.seasons} seasons at the club plus a sporting contribution (${Lg.LEGEND.apps} apps, ${Lg.LEGEND.goals} goals, ${Lg.LEGEND.assists} assists, or ${Lg.LEGEND.trophies} trophies + ${Lg.LEGEND.trophyApps} apps). It cannot be bought.`)}</div>
      {hall.length === 0 && <div className="card"><b>{L('Henüz efsane yok', 'No legends yet')}</b><div className="sm">{L('Unvanlar sezon sonunda gerçek kariyer kayıtlarından verilir.', 'Titles are granted at season end from real career records.')}</div></div>}
      {hall.map((h) => <div key={h.id} className="card"><div className="row" style={{ gap: 10 }}>
        {h.portrait ? <img src={asset(`player-portraits/${h.portrait}.webp`)} alt="" width={56} height={70} style={{ borderRadius: 8, objectFit: 'cover' }} /> : <Icon name="team" size={32} />}
        <div className="sp"><b>{h.name}</b> <span className="chip">{L('Efsane', 'Legend')}</span> {h.retired && <span className="chip">{L('Emekli', 'Retired')}</span>}<div className="sm">{h.seasons} {L('sezon', 'seasons')} • {h.apps} {L('maç', 'apps')} • {h.goals} {L('gol', 'goals')} • {h.assists} {L('asist', 'assists')}</div><div className="sm mut">{h.trophies} {L('kupa', 'trophies')} • {h.awards} {L('ödül', 'awards')} • {L('ilan', 'named')}: {L('Sezon', 'S')} {h.since}</div></div></div>
        <div className="row" style={{ gap: 6, marginTop: 8 }}><button className="btn sec sm" onClick={() => go('careerHist', { pid: h.id })}>{L('Kariyer', 'Career')}</button>
          {h.tribute ? <span className="sm">{h.tribute.done ? L(`Jübile yapıldı (+${money(h.tribute.done.income)})`, `Testimonial held (+${money(h.tribute.done.income)})`) : L(`Jübile planlı: gün ${h.tribute.day}`, `Testimonial planned: day ${h.tribute.day}`)}</span> : h.retired && <button className="btn sm" onClick={() => plan(h.id)}>{L('Jübile planla', 'Plan testimonial')}</button>}</div></div>)}
    </>}
    {tab === 'rec' && <><div className="card sm">{L('Yalnızca kulüp adına kayıtlı gerçek maçlar sayılır; kayıt öncesi toplamlar (kulübü bilinmeyen) rekora dahil değildir.', 'Only real matches recorded for this club count; earlier totals with unknown club are excluded.')}</div>
      <Rec title={L('En çok maç', 'Most appearances')} rows={rec.apps} unit={L('maç', 'apps')} /><Rec title={L('En çok gol', 'Most goals')} rows={rec.goals} unit={L('gol', 'goals')} /><Rec title={L('En çok asist', 'Most assists')} rows={rec.assists} unit={L('asist', 'assists')} /><Rec title={L('En çok kupa', 'Most trophies')} rows={rec.trophies} unit={L('kupa', 'trophies')} />
      <Rec title={L('Sezon rekoru: gol', 'Season record: goals')} rows={rec.seasonGoals} unit={L('gol', 'goals')} seasonCol /><Rec title={L('Sezon rekoru: asist', 'Season record: assists')} rows={rec.seasonAssists} unit={L('asist', 'assists')} seasonCol /><Rec title={L('Sezon rekoru: maç', 'Season record: apps')} rows={rec.seasonApps} unit={L('maç', 'apps')} seasonCol /></>}
    {tab === 'tri' && <><div className="card sm">{L(`Jübile resmi maç sayılmaz: fikstür, puan tablosu, maç geçmişi ve istatistikler değişmez. Gelir sınırlıdır: son iç saha hasılatı ortalamasının %${Math.round(Lg.TESTIMONIAL_RATE * 100)}'i (şimdi ≈ ${money(est)}).`, `A testimonial is not an official match: fixtures, table, match history and statistics stay untouched. Income is capped at ${Math.round(Lg.TESTIMONIAL_RATE * 100)}% of the recent average home gate (now ≈ ${money(est)}).`)}</div>
      {st.tributes.length === 0 ? <div className="card sm">{L('Planlı veya yapılmış jübile yok. Emekli bir efsane için Efsaneler sekmesinden planlayın.', 'No testimonials yet. Plan one for a retired legend from the Legends tab.')}</div> : st.tributes.slice().reverse().map((t) => <div key={t.id} className="card row sm"><b>{t.name}</b><span className="sp" /><span>{t.done ? `${L('Sezon', 'S')} ${t.season} • +${money(t.done.income)}` : `${L('Planlı', 'Planned')} • ${L('gün', 'day')} ${t.day}`}</span></div>)}</>}
  </Page>;
}
