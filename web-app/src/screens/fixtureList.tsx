import React, { useState } from 'react';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Cal from '../game/calendar';
import { userMatches, filterMatches, kindName, oppName, nextUserMatch, type FixFilter } from '../game/fixtureHub';
import { getLang } from '../i18n';
import { Page } from './main';
import * as S from '@fi/shared';
import { Emblem } from '../ui/common';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** V3/11: Fikstür sekmesi — lig + katıldığı kupalar tek tarih sıralı liste. Rakibi belli olmayan maç hiç gösterilmez. */
export function FixtureList() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const [f, setF] = useState<FixFilter>('all'); const [from, setFrom] = useState(''); const lg = getLang() === 'tr' ? 'tr' : 'en';
  const nu = nextUserMatch(s); const today = Cal.calRead(s).day;
  const rows = filterMatches(userMatches(s), f).filter((m) => !from || Cal.dateStr(s, m.day, lg) >= from || true);
  const status = (m: ReturnType<typeof userMatches>[number]) => m.played ? L('Oynandı', 'Played') : m.key === nu?.key ? (m.day <= today ? L('Sırada · maç günü', 'Next · match day') : L('Sırada', 'Next')) : L('Bekliyor', 'Scheduled');
  const open = (m: ReturnType<typeof userMatches>[number]) => { if (m.comp === 'cup') return go('cups'); if (!m.played) return go('prematch'); const i = s.history.findIndex((h) => h.round === m.round && h.opp === m.opp && h.home === m.isHome); return i >= 0 ? go('matchsummary', { i }) : go('matches'); };
  return <Page title={L('Fikstür', 'Fixtures')} nav>
    <div className="fbar"><div className="seg">{([['all', L('Tümü', 'All')], ['league', L('Lig', 'League')], ['cups', L('Kupalar', 'Cups')], ['played', L('Oynanan', 'Played')]] as const).map(([k, l]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}</button>)}</div><span className="sm mut">{rows.length} {L('maç', 'matches')}</span></div>
    {rows.length === 0 && <div className="card sm mut">{L('Maç yok.', 'No matches.')}</div>}
    <div className="fxli">{rows.map((m) => { const opp = G.clubDef(s, m.opp), H = m.isHome ? s.club : opp, A = m.isHome ? opp : s.club; const mg = m.isHome ? m.hg ?? 0 : m.ag ?? 0, og = m.isHome ? m.ag ?? 0 : m.hg ?? 0; const pw = m.pens ? (m.isHome ? m.pens[0] - m.pens[1] : m.pens[1] - m.pens[0]) : 0; const r = !m.played ? '' : mg > og || (mg === og && pw > 0) ? 'W' : mg === og && !pw ? 'D' : 'L';
      return <button key={m.key} className={`fxr${m.key === nu?.key ? ' next' : ''}${r ? ` r${r}` : ''}`} onClick={() => open(m)}>
        <span className="fxr-t"><span className="fxr-h"><b className={m.isHome ? 'me' : ''}>{m.isHome ? s.club.short : oppName(s, m)}</b><Emblem club={H as any} size={20} /></span>
          <span className="fxr-s">{m.played ? <>{m.hg ?? 0}–{m.ag ?? 0}{m.pens && <small>({m.pens[0]}–{m.pens[1]})</small>}</> : '–'}</span>
          <span className="fxr-a"><Emblem club={A as any} size={20} /><b className={m.isHome ? '' : 'me'}>{m.isHome ? oppName(s, m) : s.club.short}</b></span></span>
        <span className="fxr-m"><i className={`fxk ${m.comp}`}>{kindName(m.kind)}</i><span>{Cal.dateStr(s, m.day, lg)}</span><span>{m.comp === 'league' ? `${L('Hafta', 'Week')} ${m.round}` : S.stageLabelTr[m.stage] || m.stage}</span><span>{status(m)}</span></span></button>; })}</div>
  </Page>;
}
