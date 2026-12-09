import React, { useMemo, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as Cal from '../game/calendar';
import { Icon } from '../ui/common';
import { Page } from './main';

const lang = (): Cal.Lang => (getLang() === 'tr' ? 'tr' : 'en');
const L = (tr: string, en: string) => (lang() === 'tr' ? tr : en);
const ICON: Record<Cal.EvKind, { i: string; c: string }> = { press: { i: 'press', c: '#f59e0b' }, match: { i: 'ball', c: '#22c55e' }, income: { i: 'coin', c: '#d4af37' }, job: { i: 'clock', c: '#60a5fa' }, contract: { i: 'profile', c: '#c084fc' }, window: { i: 'swap', c: '#38bdf8' }, suspension: { i: 'redcard', c: '#ef4444' }, rest: { i: 'heart', c: '#34d399' }, season: { i: 'trophy', c: '#fbbf24' } };
const WD = () => (lang() === 'tr' ? ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
const REASON = (r: Cal.StopReason) => ({ live_match: L('Canlı maç sürüyor: gün atlanamaz.', 'A live match is running: cannot skip days.'), match_due: L('Bugün maç günü: önce maçı oyna.', "It's match day: play the match first."), season_over: L('Sezon fikstürü bitti.', 'Season fixtures are finished.'), critical: L('Önce bekleyen kararı tamamla (takım kurulumu).', 'Finish the pending decision first (team setup).'), target_reached: L('Hedef güne ulaşıldı.', 'Target day reached.'), none: '' } as Record<string, string>)[r];

/** Kariyer Takvimi: kişisel kurgusal gün (gerçek saatten/günlük reklam-klan tarihinden bağımsız). */
export function CareerCalendar() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), go = useStore((x) => x.go), notify = useStore((x) => x.notify);
  const cal = Cal.calRead(s); const today = cal.day; const base = S.dateOf(s.season, today);
  const [sel, setSel] = useState<number>(today); const [view, setView] = useState<{ y: number; m: number }>({ y: base.getUTCFullYear(), m: base.getUTCMonth() }); const [target, setTarget] = useState('');
  const nameOf = (id: string) => G.clubDef(s, id).name;
  const rounds = Cal.roundsOf(s); const nm = Cal.nextMatch(s);
  const grid = useMemo(() => S.monthGrid(s.season, view.y, view.m), [s.season, view.y, view.m]);
  const evs = useMemo(() => { const map = new Map<number, Cal.CalEvent[]>(); for (const c of grid) if (c.day !== null && !map.has(c.day)) map.set(c.day, Cal.eventsOn(s, c.day, nameOf, lang())); return map; }, [s, grid]);
  const weekStart = today - (((base.getUTCDay() + 6) % 7)); const week = Array.from({ length: 7 }, (_, i) => weekStart + i);
  const run = (f: (x: G.Save) => Cal.AdvanceResult) => { const r = mut((x: G.Save) => f(x)) as Cal.AdvanceResult; if (!r) return; if (r.days > 0) { const nd = today + r.days; setSel(nd); const d = S.dateOf(s.season, nd); setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() }); } notify(r.ok ? (r.days === 1 ? L('1 gün ilerledi', 'Advanced 1 day') : L(`${r.days} gün ilerledi`, `Advanced ${r.days} days`)) + (REASON(r.reason) && r.reason !== 'target_reached' ? ` · ${REASON(r.reason)}` : '') : REASON(r.reason) || L('İlerlenemedi', 'Cannot advance')); };
  const goDate = () => { if (!target) return notify(L('Tarih seç', 'Pick a date')); const [y, m, d] = target.split('-').map(Number); const day = S.dayOf(s.season, y, m - 1, d); if (day <= today) return notify(L('Geçmişe gidilemez', 'Cannot go to the past')); const end = S.seasonEndDay(rounds); if (day > end) return notify(L('Sezon dışı tarih', 'Outside the season')); run((x) => Cal.goToDay(x, day)); };
  const cellDot = (day: number | null) => { const e = day === null ? [] : evs.get(day) || []; return e.slice(0, 3); };
  const month = new Date(Date.UTC(view.y, view.m, 1)).toLocaleDateString(lang() === 'tr' ? 'tr-TR' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const detail = Cal.eventsOn(s, sel, nameOf, lang());
  const minD = S.dateOf(s.season, today + 1).toISOString().slice(0, 10), maxD = S.dateOf(s.season, S.seasonEndDay(rounds)).toISOString().slice(0, 10);
  return (<Page title={L('Kariyer Takvimi', 'Career Calendar')} back>
    <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><div><b>{Cal.dateStr(s, today, lang())}</b><div className="sm mut">{L('Sezon', 'Season')} {s.season} · {L('gün', 'day')} {today} · {L('kurgusal kariyer tarihi', 'fictional career date')}</div></div>
      {nm && <div className="sm" style={{ textAlign: 'end' }}>{L('Sonraki maç', 'Next match')}<br /><b>{Cal.dateStr(s, S.matchDay(nm.round), lang())}</b></div>}</div>
      <div className="sm mut" style={{ marginTop: 4 }}>{L('Bu takvim yalnız kişisel kariyer içindir; resmi klan fikstürü ve günlük reklam/klan hakları gerçek saate bağlıdır ve değişmez.', 'This calendar is for the personal career only; official clan fixtures and daily ad/clan limits use real time and never change here.')}</div></div>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
      <button className="btn" style={{ minHeight: 44 }} onClick={() => run((x) => Cal.advanceDay(x))}><Icon name="chev" size={14} /> {L('Sonraki gün', 'Next day')}</button>
      <button className="btn sec" style={{ minHeight: 44 }} disabled={!nm} onClick={() => run((x) => Cal.goToNextMatch(x))}><Icon name="ball" size={14} /> {L('Sonraki maça git', 'Go to next match')}</button>
      {nm && S.matchDay(nm.round) <= today && <button className="btn" style={{ minHeight: 44, borderColor: '#22c55e' }} onClick={() => go('prematch')}>{L('Maçı oyna', 'Play match')}</button>}</div>
    <div className="card"><b>{L('Belirli tarihe git', 'Go to date')}</b><div className="row" style={{ gap: 6, marginTop: 6 }}><input type="date" className="input" min={minD} max={maxD} value={target} onChange={(e) => setTarget(e.target.value)} aria-label={L('Tarih', 'Date')} style={{ minHeight: 44, flex: 1 }} /><button className="btn sec" style={{ minHeight: 44 }} onClick={goDate}>{L('Git', 'Go')}</button></div>
      <div className="sm mut" style={{ marginTop: 4 }}>{L('Aradaki günler sırayla işlenir; maç günü veya kritik karar çıkınca durur.', 'Days in between are processed in order; stops at a match day or a critical decision.')}</div></div>
    <div className="card"><b>{L('Bu hafta', 'This week')}</b><div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, marginTop: 6 }}>{week.map((d, i) => { const e = Cal.eventsOn(s, d, nameOf, lang()); return (<button key={d} onClick={() => setSel(d)} aria-label={Cal.dateStr(s, d, lang())} style={{ minHeight: 44, borderRadius: 10, border: d === sel ? '2px solid #d4af37' : '1px solid #ffffff22', background: d === today ? '#1d4ed8' : '#0b1636', color: '#fff', font: 'inherit' }}><div className="sm mut">{WD()[i]}</div><b>{S.dateOf(s.season, d).getUTCDate()}</b><div style={{ display: 'flex', gap: 2, justifyContent: 'center', minHeight: 6 }}>{e.slice(0, 3).map((x, k) => <i key={k} style={{ width: 5, height: 5, borderRadius: 3, background: ICON[x.kind].c }} />)}</div></button>); })}</div></div>
    <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><button className="btn sm sec" style={{ minHeight: 44, minWidth: 44 }} aria-label={L('Önceki ay', 'Previous month')} onClick={() => setView((v) => (v.m === 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }))}>‹</button><b style={{ textTransform: 'capitalize' }}>{month}</b><button className="btn sm sec" style={{ minHeight: 44, minWidth: 44 }} aria-label={L('Sonraki ay', 'Next month')} onClick={() => setView((v) => (v.m === 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }))}>›</button></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 3, marginTop: 6 }}>{WD().map((w) => <div key={w} className="sm mut" style={{ textAlign: 'center' }}>{w}</div>)}
        {grid.map((c, i) => { const dots = cellDot(c.day); const out = c.day === null || c.day < 0; return (<button key={i} disabled={out} onClick={() => c.day !== null && setSel(c.day)} style={{ minHeight: 44, borderRadius: 8, border: c.day === sel ? '2px solid #d4af37' : '1px solid #ffffff14', background: c.day === today ? '#1d4ed8' : c.inMonth ? '#0b1636' : '#070d22', color: c.inMonth ? '#fff' : '#ffffff55', opacity: out ? 0.35 : 1, font: 'inherit' }}>{c.d}<div style={{ display: 'flex', gap: 2, justifyContent: 'center', minHeight: 6 }}>{dots.map((x, k) => <i key={k} style={{ width: 5, height: 5, borderRadius: 3, background: ICON[x.kind].c }} />)}</div></button>); })}</div></div>
    <div className="card"><b>{Cal.dateStr(s, sel, lang())}</b>{sel < 0 && <div className="sm mut">{L('Sezon öncesi', 'Pre-season')}</div>}
      {detail.length === 0 && <div className="sm mut" style={{ marginTop: 4 }}>{L('Bu gün için kayıtlı olay yok.', 'No recorded events for this day.')}</div>}
      {detail.map((e, i) => <div key={i} className="row" style={{ gap: 8, padding: '8px 0', borderTop: i ? '1px solid #ffffff14' : undefined, alignItems: 'center' }}><Icon name={ICON[e.kind].i} size={16} style={{ color: ICON[e.kind].c }} /><div className="sp"><b className="sm">{e.title}</b>{e.detail && <div className="sm mut">{e.detail}</div>}{e.source === 'rule' && <div className="sm mut" style={{ fontSize: 10 }}>{L('kural', 'rule')}</div>}</div>{e.go && <button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => go(e.go!)}>{L('Aç', 'Open')}</button>}</div>)}</div>
  </Page>);
}
