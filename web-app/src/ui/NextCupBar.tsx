import React from 'react';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Cal from '../game/calendar';
import { nextUserMatch, kindName, oppName, isDue } from '../game/fixtureHub';
import { getLang } from '../i18n';
import { Icon } from './common';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
/** V3/11: En yakın kullanıcı maçı kupa maçıysa gösterilir; lig maçı sırayı atlayamaz. Hedef: Kupalar. */
export function NextCupBar() {
  const s = useStore((x) => x.save as G.Save), go = useStore((x) => x.go); const nu = nextUserMatch(s);
  if (!nu || nu.comp !== 'cup' || G.seasonOver(s) && false) return null; const due = isDue(s, nu);
  return <div className="card" style={{ borderColor: 'var(--gold)' }} role="status"><div className="row"><Icon name="trophy" size={18} /><b className="sp">{kindName(nu.kind)} · {nu.stage}</b><span className="sm">{Cal.dateStr(s, nu.day, getLang() === 'tr' ? 'tr' : 'en')}</span></div>
    <div className="sm" style={{ margin: '4px 0 8px' }}>{nu.isHome ? s.club.short : oppName(s, nu)} – {nu.isHome ? oppName(s, nu) : s.club.short} · {due ? L('Kupa maçı günü geldi; lig maçından önce oynanır.', 'Cup match day; it is played before the league match.') : L('En yakın maç bu kupa maçı.', 'Your nearest match is this cup match.')}</div>
    <button className="btn full" onClick={() => due ? go('prematch', { fixtureId: nu.fixtureId }) : go('cups')}>{due ? L('Kupa maçına git', 'Go to cup match') : L('Kupaları aç', 'Open cups')} ›</button></div>;
}
export const nextIsCup = (s: G.Save) => nextUserMatch(s)?.comp === 'cup';
