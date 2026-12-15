import React from 'react';
import * as S from '@fi/shared';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Cups from '../game/cups';
import * as Cal from '../game/calendar';
import { getLang } from '../i18n';
import * as P from '../game/prizes';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export const COMPS: S.CupKind[] = ['national', 'champions', 'europe', 'continents', 'world'];
const RULE: Record<S.CupKind, [string, string]> = {
  national: ['Her sezon kendi liginin takımlarıyla oynanır.', 'Played each season with your league clubs.'],
  champions: ['Lig sonunda üst sıralarda bitirerek hak kazanılır.', 'Earned by finishing near the top of the league.'],
  europe: ['Lig sonunda Şampiyonlar Arenası bölgesinin hemen altında bitirerek hak kazanılır.', 'Earned by finishing just below the Champions zone.'],
  continents: ['Lig sonunda Avrupa Elit bölgesinin altında bitirerek hak kazanılır.', 'Earned by finishing just below the Europe zone.'],
  world: ['Şampiyonlar Arenası\'nı kazanan kulüp hak kazanır.', 'Earned by winning the Champions Arena.'],
};
/** Organizasyon seçici + kupa içeriği: grup tabloları (lig tablosundan AYRI), eleme turnuva ağacı (puan tablosu değil), katılım yoksa hak şartı + gerçek arşiv. */
export function CompPicker({ comp, setComp }: { comp: 'league' | S.CupKind; setComp: (c: 'league' | S.CupKind) => void }) {
  const s = useStore((x) => x.save as G.Save); const have = new Set(Cups.cupsOf(s).eds.map((e) => e.cup));
  return <div className="sectabs" role="tablist" aria-label={L('Organizasyon', 'Competition')}>{(['league', ...COMPS] as const).map((c) => <button key={c} role="tab" aria-selected={comp === c} className={`chip${comp === c ? ' on' : ''}`} style={have.has(c as any) || c === 'league' ? undefined : { opacity: 0.7 }} onClick={() => setComp(c)}>{c === 'league' ? L('Lig', 'League') : Cups.CUP_NAME_TR[c]}</button>)}</div>;
}
const PrizeBox = ({ kind }: { kind: S.CupKind }) => { const s = useStore((x) => x.save as G.Save); const f = (n: number) => `${n.toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')} Altın`; return <div className="card sm"><b>{L('Ödül tablosu (sanal $)', 'Prize table (virtual $)')}</b><div>1. {f(P.placementAmount(s, kind, 1))} · 2. {f(P.placementAmount(s, kind, 2))} · 3. {f(P.placementAmount(s, kind, 3))}</div><div className="mut">{L('Ödül yalnız kesinleşince hesaba yazılır; her başarı bir kez ödenir.', 'Paid once, only when earned.')}</div></div>; };
export function CupStandings({ kind }: { kind: S.CupKind }) {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const cs = Cups.cupsOf(s); const eds = cs.eds.filter((e) => e.cup === kind); const arch = cs.archive.filter((a) => a.cup === kind);
  const ed = eds[0]; const nm = (id: string) => G.clubDef(s, id).name; const lg = getLang() === 'tr' ? 'tr' : 'en';
  const rights = cs.rights.filter((r) => r.cup === kind);
  if (!ed) return <><PrizeBox kind={kind} /><div className="card"><b>{Cups.CUP_NAME_TR[kind]}</b><p className="sm">{L('Bu sezon katılımın yok.', 'You are not taking part this season.')}</p><p className="sm mut">{L('Hak kazanma şartı:', 'How to qualify:')} {RULE[kind][lg === 'tr' ? 0 : 1]}</p>
    {rights.length > 0 && <p className="sm">{L(`Gelecek sezon hakkın var (Sezon ${rights[0].season}).`, `You have a right for season ${rights[0].season}.`)}</p>}
    {arch.length ? <div>{[...arch].reverse().map((a) => <div key={a.id} className="sm">{L('Sezon', 'Season')} {a.season}: {a.place}{a.opp ? ` · ${nm(a.opp)} ${a.score || ''}` : ''}</div>)}</div> : <p className="sm mut">{L('Arşivde bu organizasyondan kayıt yok.', 'No archive records for this competition.')}</p>}</div></>;
  const rows = ed.groups.length ? Cups.groupRows(ed) : []; const myG = ed.groups.findIndex((g) => g.includes(G.MY_ID));
  const ko = ed.fixtures.filter((f) => !f.stage.startsWith('G')); const stages = [...new Set(ko.map((f) => f.stage))];
  const team = (id: string) => <button className="linkbtn" onClick={() => go('oppAnalysis', { opp: id })} style={{ background: 'none', border: 0, color: 'inherit', padding: 0, font: 'inherit', textAlign: 'start' }}>{nm(id)}{id === G.MY_ID ? ' ★' : ''}</button>;
  const next = Cups.myNext(ed);
  return <div>
    <PrizeBox kind={kind} />
    <div className="card"><b>{Cups.CUP_NAME_TR[kind]} · {L('Sezon', 'Season')} {ed.season}</b>{ed.done && <div className="sm gold">{L('Şampiyon', 'Champion')}: {nm(ed.champion!)}</div>}
      {next && <div className="sm mut">{L('Sıradaki rakip', 'Next opponent')}: {team(next.home === G.MY_ID ? next.away : next.home)} · {Cal.dateStr(s, next.day, lg)} · {S.stageLabelTr[next.stage] || next.stage}</div>}
      <div className="sm mut">{S.KNOCKOUT_RULES}</div></div>
    {rows.map((t, gi) => <div key={gi} className="card" style={gi === myG ? { borderColor: 'var(--gold)' } : undefined}><b>{L('Grup', 'Group')} {String.fromCharCode(65 + gi)}</b>
      <table className="lt"><thead><tr><th>#</th><th style={{ textAlign: 'start' }}>{L('Takım', 'Team')}</th><th>O</th><th>G</th><th>B</th><th>M</th><th>AG</th><th>YG</th><th>AV</th><th>P</th></tr></thead>
        <tbody>{t.map((r, i) => <tr key={r.id} className={`${r.id === G.MY_ID ? 'me' : ''} ${i < 2 ? 'up' : 'dn'}`}><td>{i + 1}</td><td className="l">{team(r.id)}</td><td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{r.gf}</td><td>{r.ga}</td><td>{r.gf - r.ga}</td><td><b>{r.pts}</b></td></tr>)}</tbody></table>
      <p className="sm mut">{L('İlk 2 takım eleme turuna geçer. Bu tablo yalnız bu kupaya aittir; lig puanını etkilemez.', 'Top 2 advance. This table belongs to this cup only.')}</p></div>)}
    {stages.length > 0 && <div className="card"><b>{L('Turnuva ağacı', 'Bracket')}</b>{stages.map((st) => <div key={st} style={{ margin: '8px 0' }}><div className="sm gold">{S.stageLabelTr[st] || st}</div>
      {ko.filter((f) => f.stage === st).map((f) => <div key={f.id} className="row sm" style={{ gap: 6, padding: '2px 0' }}><span className="sp" style={{ textAlign: 'end' }}>{team(f.home)}</span><b>{f.played ? `${f.hg}–${f.ag}${f.pens ? ` (${f.pens[0]}–${f.pens[1]} pen)` : ''}` : 'vs'}</b><span className="sp">{team(f.away)}</span></div>)}</div>)}</div>}
    {!ed.groups.length && !stages.length && <div className="card sm mut">{L('Kura henüz çekilmedi.', 'Draw not made yet.')}</div>}
    {arch.length > 0 && <div className="card"><b>{L('Sezon arşivi', 'Season archive')}</b>{[...arch].reverse().map((a) => <div key={a.id} className="sm">{L('Sezon', 'Season')} {a.season}: {a.place}{a.opp ? ` · ${nm(a.opp)} ${a.score || ''}` : ''}</div>)}</div>}
  </div>;
}
