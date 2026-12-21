import { jumpToMatch } from './matchTimeCard';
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
const ICON: Record<Cal.EvKind, { i: string; c: string }> = { press: { i: 'press', c: '#f59e0b' }, match: { i: 'ball', c: '#22c55e' }, income: { i: 'coin', c: '#d4af37' }, job: { i: 'clock', c: '#60a5fa' }, contract: { i: 'profile', c: '#c084fc' }, window: { i: 'swap', c: '#38bdf8' }, suspension: { i: 'redcard', c: '#ef4444' }, rest: { i: 'heart', c: '#34d399' }, season: { i: 'trophy', c: '#fbbf24' }, injury: { i: 'heart', c: '#fb7185' }, loan: { i: 'swap', c: '#2dd4bf' }, sponsor: { i: 'coin', c: '#f97316' } };
const KIND_LB = (): [Cal.EvKind, string][] => [['match', L('Maç', 'Match')], ['job', L('Antrenman / iş', 'Training / jobs')], ['window', L('Transfer dönemi', 'Transfer window')], ['contract', L('Sözleşme', 'Contract')], ['loan', L('Kiralık dönüşü', 'Loan return')], ['injury', L('Sakatlık dönüşü', 'Injury recovery')], ['sponsor', L('Sponsorluk bitişi', 'Sponsor end')], ['suspension', L('Ceza', 'Suspension')], ['income', L('Gelir', 'Income')], ['press', L('Basın sözü', 'Press')], ['season', L('Sezon', 'Season')]];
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
  const _unusedGoDate = () => { if (!target) return notify(L('Tarih seç', 'Pick a date')); const [y, m, d] = target.split('-').map(Number); const day = S.dayOf(s.season, y, m - 1, d); if (day <= today) return notify(L('Geçmişe gidilemez', 'Cannot go to the past')); const end = S.seasonEndDay(rounds); if (day > end) return notify(L('Sezon dışı tarih', 'Outside the season')); run((x) => Cal.goToDay(x, day)); };
  const cellDot = (day: number | null) => { const e = day === null ? [] : evs.get(day) || []; return e.slice(0, 3); };
  const month = new Date(Date.UTC(view.y, view.m, 1)).toLocaleDateString(lang() === 'tr' ? 'tr-TR' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const detail = Cal.eventsOn(s, sel, nameOf, lang());
  const minD = S.dateOf(s.season, today + 1).toISOString().slice(0, 10), maxD = S.dateOf(s.season, S.seasonEndDay(rounds)).toISOString().slice(0, 10);
  const upcoming = useMemo(() => { const out: Cal.CalEvent[] = []; const end = Math.min(S.seasonEndDay(rounds), today + 60); for (let d = today; d <= end && out.length < 8; d++) for (const e of Cal.eventsOn(s, d, nameOf, lang())) if (e.kind !== 'rest' && e.kind !== 'income' && (d > today || !e.played) && out.length < 8) out.push(e); return out; }, [s, today, rounds]);
  const dayLb = (d: number) => Cal.dateStr(s, d, lang());
  return (<Page title={L('Kariyer Takvimi', 'Career Calendar')} back>
    <div className="cc-grid">
      <div className="cc-left">
        <div className="cc-card cc-head"><div><small>{L('Kariyer tarihi', 'Career date')}</small><b className="cc-date">{dayLb(today)}</b><small>{L('Sezon', 'Season')} {s.season} · {L('gün', 'day')} {today}</small></div>
          {nm && <div style={{ textAlign: 'end' }}><small>{L('Sonraki maç', 'Next match')}</small><b className="cc-date">{dayLb(S.matchDay(nm.round))}</b></div>}</div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button className="btn sec cc-btn" disabled={!nm} onClick={async () => { const r = await jumpToMatch(); notify(r.ok ? L('Maç gününe gelindi.', 'Match day reached.') : r.err === 'no_jumps_left' ? L('Bugünkü ücretsiz haklar bitti.', 'No free jumps left today.') : L('Atlanamadı; hak harcanmadı.', 'Could not jump; nothing spent.')); }}><Icon name="ball" size={14} /> {L('Maç Tarihine Git (günlük hak)', 'Go to Match Date (daily jumps)')}</button>
          {nm && S.matchDay(nm.round) <= today && <button className="btn cc-btn" onClick={() => go('prematch')}>{L('Maçı oyna', 'Play match')}</button>}</div>
        <div className="cc-card"><b className="cc-t">{dayLb(sel)}</b>{sel < 0 && <small> · {L('Sezon öncesi', 'Pre-season')}</small>}
          {detail.length === 0 && <div className="sm mut" style={{ marginTop: 4 }}>{L('Bu gün için kayıtlı olay yok.', 'No recorded events for this day.')}</div>}
          {detail.map((e, i) => <div key={i} className="cc-ev"><span className="cc-ic" style={{ color: ICON[e.kind].c, borderColor: ICON[e.kind].c }}><Icon name={ICON[e.kind].i} size={14} /></span><div className="sp"><b>{e.title}</b>{e.detail && <small>{e.detail}</small>}</div>{e.go && <button className="btn sm sec" onClick={() => go(e.go!)}>{L('Aç', 'Open')}</button>}</div>)}</div>
      </div>
      <div className="cc-right">
        <div className="cc-card">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><button className="btn sm sec cc-nav" aria-label={L('Önceki ay', 'Previous month')} onClick={() => setView((v) => (v.m === 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }))}>‹</button><b style={{ textTransform: 'capitalize' }}>{month}</b><button className="btn sm sec cc-nav" aria-label={L('Sonraki ay', 'Next month')} onClick={() => setView((v) => (v.m === 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }))}>›</button></div>
          <div className="cc-cal">{WD().map((w) => <small key={w} className="cc-wd">{w}</small>)}
            {grid.map((c, i) => { const dots = cellDot(c.day); const out = c.day === null || c.day < 0; return <button key={i} disabled={out} onClick={() => c.day !== null && setSel(c.day)} className={`cc-cell${c.day === sel ? ' sel' : ''}${c.day === today ? ' today' : ''}${c.inMonth ? '' : ' off'}`} aria-label={c.day !== null ? dayLb(c.day) : undefined}>{c.d}<span className="cc-dots">{dots.map((x, k) => <i key={k} style={{ background: ICON[x.kind].c }} />)}</span></button>; })}</div>
          <div className="cc-leg">{KIND_LB().map(([k, lb]) => <span key={k}><i style={{ background: ICON[k].c }} />{lb}</span>)}</div></div>
      </div>
      <div className="cc-left">
        <div className="cc-card"><b className="cc-t">{L('Yaklaşan etkinlikler', 'Upcoming events')}</b>{upcoming.length === 0 && <div className="sm mut">{L('Yaklaşan etkinlik yok.', 'Nothing upcoming.')}</div>}
          {upcoming.map((e, i) => <button key={i} type="button" className="cc-ev cc-up" onClick={() => { setSel(e.day); const d = S.dateOf(s.season, e.day); setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() }); }}><span className="cc-ic" style={{ color: ICON[e.kind].c, borderColor: ICON[e.kind].c }}><Icon name={ICON[e.kind].i} size={14} /></span><div className="sp"><b>{e.title}</b><small>{dayLb(e.day)}</small></div></button>)}</div>
        <p className="cc-note">{L('Bu takvim yalnız kişisel kariyer içindir; resmi klan fikstürü, haftalık sıralama ve günlük reklam/klan hakları gerçek saate bağlıdır ve burada değişmez.', 'This calendar is for the personal career only; clan fixtures, weekly ranking and daily ad/clan limits use real time and never change here.')}</p>
      </div>
    </div>
  </Page>);
}
