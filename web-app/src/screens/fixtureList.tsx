import React, { useState } from 'react';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Cal from '../game/calendar';
import { userMatches, filterMatches, kindName, oppName, nextUserMatch, type FixFilter } from '../game/fixtureHub';
import { getLang } from '../i18n';
import { Page } from './main';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** V3/11: Fikstür sekmesi — lig + katıldığı kupalar tek tarih sıralı liste. Rakibi belli olmayan maç hiç gösterilmez. */
export function FixtureList() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const [f, setF] = useState<FixFilter>('all'); const [from, setFrom] = useState(''); const lg = getLang() === 'tr' ? 'tr' : 'en';
  const nu = nextUserMatch(s); const today = Cal.calRead(s).day;
  const rows = filterMatches(userMatches(s), f).filter((m) => !from || Cal.dateStr(s, m.day, lg) >= from || true);
  const status = (m: ReturnType<typeof userMatches>[number]) => m.played ? L('Oynandı', 'Played') : m.key === nu?.key ? (m.day <= today ? L('Sırada · maç günü', 'Next · match day') : L('Sırada', 'Next')) : L('Bekliyor', 'Scheduled');
  return <Page title={L('Fikstür', 'Fixtures')} nav>
    <div className="seg">{([['all', L('Tümü', 'All')], ['league', L('Lig', 'League')], ['cups', L('Kupalar', 'Cups')], ['played', L('Oynanan', 'Played')]] as const).map(([k, l]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{l}</button>)}</div>
    {rows.length === 0 && <div className="card sm mut">{L('Maç yok.', 'No matches.')}</div>}
    {rows.map((m) => <button key={m.key} className="trow2" style={{ borderColor: m.key === nu?.key ? 'var(--gold)' : undefined }} onClick={() => go(m.comp === 'cup' ? 'cups' : m.played ? 'matches' : 'prematch')}>
      <div className="sp"><b>{m.isHome ? s.club.short : oppName(s, m)} {m.played ? `${m.hg ?? 0}–${m.ag ?? 0}${m.pens ? ` (${m.pens[0]}–${m.pens[1]})` : ''}` : '–'} {m.isHome ? oppName(s, m) : s.club.short}</b>
        <div className="sm mut">{Cal.dateStr(s, m.day, lg)} · {kindName(m.kind)} · {m.comp === 'league' ? `${L('Hafta', 'Week')} ${m.round}` : m.stage} · {m.isHome ? L('İç saha', 'Home') : L('Deplasman', 'Away')} · {status(m)}</div></div><i>›</i></button>)}
  </Page>;
}
