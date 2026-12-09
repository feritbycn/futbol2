import React, { useState } from 'react';
import { PRED_TYPES, PICKS, SKX_LEVELS, SKX_COSMETICS, accuracy, rankedByAccuracy } from '@fi/match-engine';
import { clubCfg } from '@fi/shared';
import { t } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as C from '../game/club';
import { Icon, Tag, Bar, Emblem, PlayerCard, Modal, UserName } from '../ui/common';
import { SkorxLogo } from '../ui/brand';
import { Page } from './main';

const TABS = ['home', 'bet', 'today', 'upcoming', 'live', 'leagues', 'mine', 'history', 'rank', 'stats', 'store', 'how'] as const;
type Tab = typeof TABS[number];
const pickLabel = (type: string, pick: string) => type === 'score' || type === 'scorer' || type === 'motm' ? pick : t(`pick.${type}.${pick}`);

function Form5({ f }: { f: string }) { return <span className="form5">{(f || '-----').padEnd(5, '-').split('').map((c, i) => <i key={i} className={c}>{c === '-' ? '' : c}</i>)}</span>; }

export function SkorX() {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const [tab, setTab] = useState<Tab>('home'); const [sel, setSel] = useState<C.SkxMatch | null>(null); const [gen, setGen] = useState<'all' | 'M' | 'F'>('all');
  const e = C.ensureEco(s), cfg = clubCfg().skorx, k = e.skx, lvl = (() => { const l = [...SKX_LEVELS].reverse().find(([m]) => k.tp >= m); return l ? l[1] : 'rookie'; })();
  const acc = accuracy(k.correct, k.settled), left = C.skxLeft(s);
  const matches = C.skxMatches(s).filter((m) => gen === 'all' || G.clubDef(s, m.home).gender === gen);
  const first = (m: C.SkxMatch) => m.round <= s.round;
  if (!cfg.enabled) return <Page title="SkorX" back><div className="card center">{t('skx.off')}</div></Page>;
  const list = tab === 'today' ? matches.filter((m) => m.round === s.round) : tab === 'upcoming' ? matches.filter((m) => m.round > s.round) : matches;
  const card = (m: C.SkxMatch) => { const hd = G.clubDef(s, m.home), ad = G.clubDef(s, m.away);
    return <div key={m.id} className="skx-mc" onClick={() => setSel(m)}>
      <div className="row2 sm mut"><span className="sp">{t(`league.${G.leagueOf(s.leagueId).id}`) !== `league.${G.leagueOf(s.leagueId).id}` ? '' : ''}{t('tix.week', { n: m.round })}</span><Tag>{t('skx.bot')}</Tag></div>
      <div className="row2" style={{ marginTop: 6 }}><div className="col sp" style={{ alignItems: 'center', gap: 2 }}><Emblem club={hd} size={38} /><b className="sm">{hd.short}</b><small className="mut">{t('skx.power')} {m.hp}</small><Form5 f={m.hForm} /></div><b className="gold">VS</b><div className="col sp" style={{ alignItems: 'center', gap: 2 }}><Emblem club={ad} size={38} /><b className="sm">{ad.short}</b><small className="mut">{t('skx.power')} {m.ap}</small><Form5 f={m.aForm} /></div></div>
      <div className="row2 sm" style={{ marginTop: 6, justifyContent: 'space-around' }}>{(['1', 'X', '2'] as const).map((pk) => <span key={pk} className="tag"><small className="mut">{pk}</small> <b className="gold">{C.betOdds(m.hp, m.ap)[pk].toFixed(2)}</b></span>)}</div>
      <div className="row2" style={{ marginTop: 8 }}><span className="sp sm mut">{t('skx.myPicks', { n: k.preds.filter((p) => p.match === m.id && p.status === 'pending').length })}</span><button className="btn sm">{t('skx.analysis')}</button></div></div>; };
  const statsBox = <div className="kgrid" style={{ marginBottom: 10 }}>
    <div className="kpi"><small>TP</small><b className="gold">{k.tp}</b></div><div className="kpi"><small>{t('skx.rights')}</small><b>{left}/{cfg.daily}</b></div><div className="kpi"><small>{t('skx.level')}</small><b>{t(`skx.lvl.${lvl}`)}</b></div>
    <div className="kpi"><small>{t('skx.weekTp')}</small><b>{k.weekTp}</b></div><div className="kpi"><small>{t('skx.accuracy')}</small><b>%{acc}</b></div><div className="kpi"><small>{t('skx.streak')}</small><b>{k.streak}</b></div></div>;
  const hist = k.preds.filter((p) => p.status !== 'pending');
  return (
    <Page title="SkorX" back>
      <div className="skx-hero"><div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}><SkorxLogo height={34} /><small className="mut">{t('skx.tagline')}</small></div></div>
      {statsBox}
      <div className="seg scroll" style={{ marginBottom: 8 }}>{TABS.map((x) => <button key={x} className={tab === x ? 'on' : ''} onClick={() => setTab(x)}>{t(`skx.tab.${x}`)}</button>)}</div>
      {['home', 'today', 'upcoming', 'live', 'bet', 'leagues'].includes(tab) && <div className="seg" style={{ marginBottom: 8 }}>{(['all', 'M', 'F'] as const).map((g) => <button key={g} className={gen === g ? 'on' : ''} onClick={() => setGen(g)}>{t(`skx.g.${g}`)}</button>)}</div>}
      {tab === 'home' && <><p className="sm mut">{t('skx.homeNote', { n: matches.length })}</p>{matches.slice(0, 3).map(card)}{matches.length === 0 && <div className="card center mut">{t('skx.noMatches')}</div>}</>}
      {(tab === 'today' || tab === 'upcoming' || tab === 'leagues') && <>{list.map(card)}{list.length === 0 && <div className="card center mut">{t('skx.noMatches')}</div>}</>}
      {tab === 'bet' && <Betting matches={matches} />}
      {tab === 'live' && <div className="card center mut">{t('skx.liveNote')}</div>}
      {tab === 'mine' && <>{k.preds.filter((p) => p.status === 'pending').map((p) => <div key={p.id} className="pst pending"><div className="sp"><b className="sm">{p.home} - {p.away}</b><div className="sm mut">{t(`ptype.${p.type}`)}: <b>{p.label}</b></div></div><Tag>{t('skx.pending')}</Tag></div>)}{!k.preds.some((p) => p.status === 'pending') && <div className="card center mut">{t('skx.noPending')}</div>}</>}
      {tab === 'history' && <>{hist.map((p) => <div key={p.id} className={`pst ${p.status}`}><div className="sp"><b className="sm">{p.home} - {p.away}</b><div className="sm mut">{t(`ptype.${p.type}`)}: <b>{p.label}</b>{p.actual ? ` · ${t('skx.actual')}: ${p.actual}` : ''}</div></div><Tag c={p.status === 'correct' ? 'g' : p.status === 'wrong' ? 'r' : undefined}>{p.status === 'correct' ? `+${p.tp} TP` : t(`skx.st.${p.status}`)}</Tag></div>)}{!hist.length && <div className="card center mut">{t('skx.noHistory')}</div>}</>}
      {tab === 'rank' && <div className="card"><h3>{t('skx.tab.rank')}</h3><div className="row sm plist"><span className="sp"><b><UserName name={s.username || t('profile.you')} crest={s.clanCrest} /></b></span><b className="gold">{k.seasonTp} TP</b></div><div className="sm mut">{t('skx.accuracy')}: %{acc} · {rankedByAccuracy(k.settled, cfg.minSettled) ? t('skx.ranked') : t('skx.needMore', { n: cfg.minSettled - k.settled })}</div><p className="sm mut" style={{ marginTop: 8 }}>{t('skx.rankNote')}</p></div>}
      {tab === 'stats' && <div className="card"><div className="kgrid"><div className="kpi"><small>{t('skx.settled')}</small><b>{k.settled}</b></div><div className="kpi"><small>{t('skx.correct')}</small><b>{k.correct}</b></div><div className="kpi"><small>{t('skx.best')}</small><b>{k.best}</b></div></div>
        {PRED_TYPES.map((ty) => { const a = k.preds.filter((p) => p.type === ty && (p.status === 'correct' || p.status === 'wrong')); const c = a.filter((p) => p.status === 'correct').length; return <div key={ty} style={{ marginTop: 6 }}><div className="row sm"><span>{t(`ptype.${ty}`)}</span><span className="sp" /><b>{c}/{a.length}</b></div><Bar v={a.length ? (c / a.length) * 100 : 0} kind="g" /></div>; })}</div>}
      {tab === 'store' && <>{SKX_COSMETICS.map((c) => { const own = k.owned.includes(c.id), eq = k.equipped[c.kind] === c.id; return <div key={c.id} className="biz"><div className="bi"><Icon name="medal" size={22} /></div><div className="sp"><b className="sm">{t(`skxc.${c.id}`)}</b><div className="sm mut">{c.cost} TP</div></div>
        {own ? <button className="btn sec sm" disabled={eq} onClick={() => mut((x: G.Save) => C.skxEquip(x, c.kind, c.id))}>{eq ? t('skx.equipped') : t('skx.equip')}</button> : <button className="btn sm" disabled={k.tp < c.cost} onClick={() => { const r = mut((x: G.Save) => C.skxBuy(x, c.id, c.cost)); notify(r.ok ? t('common.success') : t(r.err || 'common.error')); }}>{t('skx.buy')}</button>}</div>; })}<p className="sm mut">{t('skx.storeNote')}</p></>}
      {tab === 'how' && <div className="card">{['1', '2', '3', '4', '5', '6'].map((n) => <p key={n} className="sm"><Icon name="check" size={13} style={{ color: '#34d27a' }} /> {t(`skx.how.${n}`)}</p>)}</div>}
      {sel && <Analysis m={sel} onClose={() => setSel(null)} left={left} />}
    </Page>
  );
}

function Analysis({ m, onClose, left }: { m: C.SkxMatch; onClose: () => void; left: number }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const hd = G.clubDef(s, m.home), ad = G.clubDef(s, m.away), cfg = clubCfg().skorx; const [type, setType] = useState<string>('result'); const [team, setTeam] = useState<'home' | 'away'>('home'); const [sc, setSc] = useState('1-1'); const [bp, setBp] = useState<'1' | 'X' | '2' | ''>(''); const [stake, setStake] = useState(50);
  const k = C.ensureEco(s).skx, mine = k.preds.filter((p) => p.match === m.id && p.status === 'pending');
  const squad = (id: string) => G.botSquad(G.clubDef(s, id), s.season).slice(0, 18);
  const rows: [string, number, number][] = [[t('skx.power'), m.hp, m.ap]];
  const pick = (ty: string, v: string, label: string) => { const r = mut((x: G.Save) => C.skxPredict(x, m.id, ty, v, label)); notify(r.ok ? t('skx.saved') : t(r.err || 'common.error')); };
  const sq = squad(team === 'home' ? m.home : m.away);
  const types = PRED_TYPES.filter((x) => cfg.types[x]);
  return <Modal onClose={onClose}>
    <div className="row2" style={{ justifyContent: 'space-around' }}><div className="center"><Emblem club={hd} size={44} /><div className="sm">{hd.name}</div></div><b className="gold">VS</b><div className="center"><Emblem club={ad} size={44} /><div className="sm">{ad.name}</div></div></div>
    <div className="cmp">{rows.map(([l, a, b]) => <div key={l} className="row sm"><b>{a}</b><span className="sp center mut">{l}</span><b>{b}</b></div>)}<div className="row sm"><Form5 f={m.hForm} /><span className="sp center mut">{t('skx.form')}</span><Form5 f={m.aForm} /></div></div>
    <p className="sm mut">{t('skx.estSquad')}</p>
    <div className="seg scroll">{types.map((x) => <button key={x} className={type === x ? 'on' : ''} onClick={() => setType(x)}>{t(`ptype.${x}`)}</button>)}</div>
    <div className="sm mut" style={{ margin: '6px 0' }}>{t('skx.reward')}: +{cfg.points[type]} TP · {t('skx.rights')}: {left}</div>
    {PICKS[type] && <div className="grid3">{(PICKS[type] as string[]).map((v) => { const used = mine.some((p) => p.type === type); return <button key={v} className="pick" disabled={used || left <= 0} onClick={() => pick(type, v, pickLabel(type, v))}>{pickLabel(type, v)}{type === 'result' && <><br /><small className="gold">{C.betOdds(m.hp, m.ap)[v as '1' | 'X' | '2'].toFixed(2)}</small></>}</button>; })}</div>}
    {type === 'score' && <div className="row2"><span className="step"><button onClick={() => setSc(`${Math.max(0, +sc[0] - 1)}-${sc[2]}`)}>−</button><b>{sc[0]}</b><button onClick={() => setSc(`${Math.min(9, +sc[0] + 1)}-${sc[2]}`)}>+</button></span><b>-</b><span className="step"><button onClick={() => setSc(`${sc[0]}-${Math.max(0, +sc[2] - 1)}`)}>−</button><b>{sc[2]}</b><button onClick={() => setSc(`${sc[0]}-${Math.min(9, +sc[2] + 1)}`)}>+</button></span><span className="sp" /><button className="btn sm" disabled={mine.some((p) => p.type === 'score') || left <= 0} onClick={() => pick('score', sc, sc)}>{t('skx.predict')}</button></div>}
    {(type === 'scorer' || type === 'motm') && <><div className="seg"><button className={team === 'home' ? 'on' : ''} onClick={() => setTeam('home')}>{hd.short}</button><button className={team === 'away' ? 'on' : ''} onClick={() => setTeam('away')}>{ad.short}</button></div>
      <div className="grid3" style={{ marginTop: 6 }}>{sq.map((p) => <button key={p.id} className="pick" disabled={mine.some((x) => x.type === type) || left <= 0} onClick={() => pick(type, p.id, p.name)}><small>{p.position}</small><br />{p.name.split(' ').slice(-1)[0]}<br /><small className="mut">{p.ovr}</small></button>)}</div></>}
    <div className="card" style={{ marginTop: 10 }}><h3>{t('bet.slip')} · {t('bet.wallet')}: <span className="gold">{(k.wallet ?? C.BET.start).toLocaleString()} {t('bet.unit')}</span></h3>
      <div className="grid3">{(['1', 'X', '2'] as const).map((pk) => <button key={pk} className="pick" style={bp === pk ? { background: 'linear-gradient(180deg,#ffe27a,#d9a21a)', color: '#2a1a00' } : undefined} onClick={() => setBp(bp === pk ? '' : pk)}><small>{pk}</small><br />{C.betOdds(m.hp, m.ap)[pk].toFixed(2)}</button>)}</div>
      <div className="row2" style={{ margin: '8px 0' }}><span className="sp sm">{t('bet.stake')}</span><span className="step"><button onClick={() => setStake(Math.max(C.BET.min, stake - 10))}>−</button><b>{stake}</b><button onClick={() => setStake(Math.min(C.BET.maxStake, stake + 10))}>+</button></span></div>
      <div className="row sm plist"><span className="sp">{t('bet.potential')}</span><b style={{ color: 'var(--green)' }}>{bp ? Math.floor(stake * C.betOdds(m.hp, m.ap)[bp]).toLocaleString() : '-'}</b></div>
      <button className="btn full" disabled={!bp || stake > (k.wallet ?? C.BET.start)} onClick={() => { const r = mut((x: G.Save) => C.placeCoupon(x, [{ match: m.id, pick: bp as '1' | 'X' | '2' }], stake)); if (r.ok) { setBp(''); notify(t('bet.placed')); } else notify(t(r.err || 'common.error')); }}>{t('bet.create')}</button></div>
    {mine.length > 0 && <div style={{ marginTop: 8 }}>{mine.map((p) => <Tag key={p.id}>{t(`ptype.${p.type}`)}: {p.label}</Tag>)}</div>}
    <p className="sm mut">{t('skx.noMoney')}</p>
  </Modal>;
}

function Betting({ matches }: { matches: C.SkxMatch[] }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const [slip, setSlip] = useState<{ match: string; pick: '1' | 'X' | '2' }[]>([]); const [stake, setStake] = useState(50);
  const k = C.ensureEco(s).skx, bal = k.wallet ?? C.BET.start;
  const odds = (id: string, pk: '1' | 'X' | '2') => { const m = matches.find((x) => x.id === id)!; return C.betOdds(m.hp, m.ap)[pk]; };
  const total = Math.round(slip.reduce((a, l) => a * odds(l.match, l.pick), 1) * 100) / 100;
  const toggle = (id: string, pk: '1' | 'X' | '2') => setSlip((sl) => { const ex = sl.find((l) => l.match === id); const rest = sl.filter((l) => l.match !== id); if (ex && ex.pick === pk) return rest; return rest.length >= C.BET.maxLegs ? sl : [...rest, { match: id, pick: pk }]; });
  const place = () => { const r = mut((x: G.Save) => C.placeCoupon(x, slip, stake)); if (r.ok) { setSlip([]); notify(t('bet.placed')); } else notify(t(r.err || 'common.error')); };
  const cps = k.coupons || [];
  return <>
    <div className="card"><div className="row2"><Icon name="coin" size={18} /><b className="sp">{t('bet.wallet')}</b><b className="gold">{bal.toLocaleString()} {t('bet.unit')}</b></div><small className="mut">{t('bet.walletNote')}</small></div>
    {matches.map((m) => { const o = C.betOdds(m.hp, m.ap), cur = slip.find((l) => l.match === m.id); return <div key={m.id} className="skx-mc"><div className="row2 sm"><b className="sp">{m.hn} - {m.an}</b><small className="mut">{t('tix.week', { n: m.round })}</small></div>
      <div className="grid3" style={{ marginTop: 6 }}>{(['1', 'X', '2'] as const).map((pk) => <button key={pk} className="pick" style={cur?.pick === pk ? { background: 'linear-gradient(180deg,#ffe27a,#d9a21a)', color: '#2a1a00' } : undefined} onClick={() => toggle(m.id, pk)}><small>{pk}</small><br />{o[pk].toFixed(2)}</button>)}</div></div>; })}
    {matches.length === 0 && <div className="card center mut">{t('skx.noMatches')}</div>}
    {slip.length > 0 && <div className="card"><h3>{t('bet.slip')} ({slip.length})</h3>
      {slip.map((l) => { const m = matches.find((x) => x.id === l.match)!; return <div key={l.match} className="row sm plist"><span className="sp">{m.hn} - {m.an} <b>({l.pick})</b></span><b>{odds(l.match, l.pick).toFixed(2)}</b></div>; })}
      <div className="row sm plist"><span className="sp">{t('bet.totalOdds')}</span><b className="gold">{total.toFixed(2)}</b></div>
      <div className="row2" style={{ margin: '8px 0' }}><span className="sp sm">{t('bet.stake')}</span><span className="step"><button onClick={() => setStake(Math.max(C.BET.min, stake - 10))}>−</button><b>{stake}</b><button onClick={() => setStake(Math.min(C.BET.maxStake, stake + 10))}>+</button></span></div>
      <div className="row sm plist"><span className="sp">{t('bet.potential')}</span><b style={{ color: 'var(--green)' }}>{Math.floor(stake * total).toLocaleString()}</b></div>
      <div className="grid2"><button className="btn sec" onClick={() => setSlip([])}>{t('bet.clear')}</button><button className="btn" disabled={stake > bal} onClick={place}>{t('bet.place')}</button></div></div>}
    <div className="card"><h3>{t('bet.mine')}</h3>{cps.length === 0 && <p className="sm mut">-</p>}
      {cps.slice(0, 20).map((c) => { const st = c.status, odd = C.couponOdds(c); return <div key={c.id} className={`cpn ${st}`}>
        <div className="cpn-h"><div><small>{t('bet.stake')}</small><b>{c.stake}</b></div><div><small>{t('bet.totalOdds')}</small><b className="gold">{odd.toFixed(2)}</b></div><div><small>{st === 'won' ? t('bet.won') : t('bet.potential')}</small><b style={{ color: st === 'lost' ? 'var(--red)' : 'var(--green)' }}>{st === 'lost' ? 0 : st === 'won' ? c.payout : Math.floor(c.stake * odd)}</b></div>
          <span className={`cpn-s ${st}`}>{st === 'won' ? t('bet.stWon') : st === 'lost' ? t('skx.st.wrong') : st === 'void' ? t('skx.st.void') : t('skx.pending')}</span></div>
        {c.legs.map((l) => <div key={l.match} className="cpn-l"><span className={`cpn-i ${l.status}`}>{l.status === 'won' ? '✓' : l.status === 'lost' ? '✗' : l.status === 'void' ? '–' : '•'}</span><span className="cpn-t">{l.home} - {l.away}</span><span className="cpn-p">{l.pick}</span><b className="cpn-o">{l.odds.toFixed(2)}</b></div>)}
        <div className="cpn-f">{new Date(c.at).toLocaleDateString()} · #{c.id}</div></div>; })}</div>
    <p className="sm mut">{t('bet.note')}</p>
  </>;
}
