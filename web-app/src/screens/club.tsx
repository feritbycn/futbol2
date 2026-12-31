import { useSubPage } from '../game/friendsLive';
import { adPaused } from '../game/adPause';
import * as FINR from '../game/finReport';
import { SeasonFinanceReport } from '../ui/SeasonFinanceReport';
import { ModAnnounce } from '../ui/ModApplyUi';
import * as V36 from '../game/v36';
import { askConfirm } from '../ui/confirmBox';
import { STAD_TIERS, prestigeTier, fanTitle, fanReport, newsCatOf, dateOf, matchDay } from '@fi/shared';
import { api } from '../game/online';
import React, { useMemo, useState } from 'react';
import {
  SAT_COLORS, SAT_ICONS, satLevel, fanGroups, activeFans, loyalFans, fansDelta30, repClass, CATS, catRef, curPrice, capacities, unlockedCats, stadiumCapacity, BIZ, bizOf, bizBuildCost, bizUnlocked, bizMatchDay, bizWeekly, BIZ_MAX,
  PRODUCTS, prodPrice, prodRef, prodUnitCost, prodAvailable, prodDemand, FAN_EVENTS, fanEventCost, SLOTS, sponsorEligible, newsUnread, markNewsRead, KIT_SLOTS, slotStatus, brandCat, sponsorPayment, stadiumRunCosts, maintCost, ledgerSum, roundSeries, INCOME_CATS, EXPENSE_CATS,
  soldTotal, combineRefPrice, recommendedPrices, seasonRounds, REP_CLASSES, REP_MIN, camiaTitle, clubCfg, crisisStage, CRISIS_STAGES, AD_KINDS, usableFrac, tierPriceMult,
} from '@fi/shared';
import { t, fmt, getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as C from '../game/club';
import { Bar, Icon, Tag, Modal, money, Jersey, asset, Emblem } from '../ui/common';
import { BrandLogo } from '../ui/brand';
import { Page } from './main';

const useSave = () => useStore((s) => s.save as G.Save);
const Kpi = ({ l, v, c }: { l: string; v: React.ReactNode; c?: 'up' | 'dn' }) => <div className={`kpi ${c || ''}`}><small>{l}</small><b>{v}</b></div>;
/** Tüm tutarlar Altın olarak gösterilir (değerler 1:1; eski kayıtlar silinmez). */
const sgn = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n)) + ' Altın';
const errMsg = (e?: string) => t(e || 'common.error');

/** Yeni turu hesaba katmak için ekran açılırken satışları güncel tut. */
function useEco() { const s = useSave(); C.ensureSales(s); return { s, e: C.ensureEco(s), lg: G.leagueOf(s.leagueId) }; }

// ------------------------------------------------------------------ Taraftarlar
export function SatGauge({ v, size = 96 }: { v: number; size?: number }) {
  const lv = satLevel(v), col = SAT_COLORS[lv], r = 40, circ = 2 * Math.PI * r;
  return (
    <div className="gc" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r={r} fill="none" stroke="#12285e" strokeWidth="10" /><circle cx="50" cy="50" r={r} fill="none" stroke={col} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(v / 100) * circ} ${circ}`} transform="rotate(-90 50 50)" style={{ filter: `drop-shadow(0 0 5px ${col})` }} /></svg>
      <div className="gv" style={{ color: col }}>{Math.round(v)}</div>
    </div>
  );
}
export function Crowd({ level }: { level: string }) {
  const hs = level === 'adore' ? [16, 26, 20, 28, 18, 24, 22] : level === 'happy' ? [14, 20, 17, 22, 15, 19, 18] : level === 'normal' ? [10, 14, 12, 15, 11, 13, 12] : level === 'unhappy' ? [8, 10, 9, 11, 8, 10, 9] : [6, 8, 7, 9, 6, 8, 7];
  return <div className={`crowd ${level}`} style={{ color: SAT_COLORS[level as keyof typeof SAT_COLORS] }}>{hs.map((h, i) => <i key={i} style={{ height: h }} />)}</div>;
}
const EV_TR: Record<string, string> = { win: 'Galibiyet', draw: 'Beraberlik', loss: 'Mağlubiyet', beatStrong: 'Güçlü rakibi yenme', loseToWeak: 'Zayıfa kaybetme', win5: '5 maçlık galibiyet serisi', loss5: '5 maçlık kayıp serisi', leagueCup: 'Lig şampiyonluğu', europe: 'Avrupa kupası', champions: 'Şampiyonlar kupası', world: 'Dünya kupası', promotion: 'Terfi', relegation: 'Küme düşme' };
/** 24/64 taraftar gelişimi: gerçek maç/sezon olay kayıtlarından grafik, kaynak dağılımı ve prestij. */
function FanGrowth({ e }: { e: any }) {
  const [tab, setTab] = useState<'match' | 'month' | 'season'>('match'); const log: { season: number; round: number; d: number; fans: number; ev: string[] }[] = e.fanLog || []; const pt = prestigeTier(e.rep);
  const series = (() => { if (tab === 'match') return log.slice(-16).map((x) => ({ k: `S${x.season} H${x.round}`, v: x.fans })); const grp = new Map<string, number>(); for (const x of log) { const k = tab === 'month' ? `S${x.season} A${Math.floor((x.round - 1) / 4) + 1}` : `Sezon ${x.season}`; grp.set(k, x.fans); } return [...grp.entries()].slice(-12).map(([k, v]) => ({ k, v })); })();
  const lo = Math.min(...series.map((x) => x.v), Infinity), hi = Math.max(...series.map((x) => x.v), -Infinity); const net = log.reduce((a, x) => a + x.d, 0), rep = fanReport(net);
  return <div className="card"><h3>Taraftar gelişimi</h3>
    <div className="sm row2"><span>Prestij</span><span className="sp" /><b>{Math.round(e.rep)} • {pt.name}</b></div>
    <div className="row2" style={{ gap: 6, margin: '6px 0' }}>{(['match', 'month', 'season'] as const).map((k) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} style={{ minHeight: 30, padding: '2px 10px', fontSize: 12 }} onClick={() => setTab(k)}>{k === 'match' ? 'Hafta (maç)' : k === 'month' ? 'Ay (4 hafta)' : 'Sezon'}</button>)}</div>
    {series.length < 2 ? <div className="sm mut">Grafik için en az iki gerçek maç/olay gerekir.</div> : <div className="fg-chart" role="img" aria-label="Taraftar grafiği"><div className="fg-y"><small>{Math.round(hi).toLocaleString('tr-TR')}</small><small>{Math.round(lo).toLocaleString('tr-TR')}</small></div><div className="fg-bars">{series.map((x) => <div key={x.k} title={`${x.k}: ${Math.round(x.v).toLocaleString('tr-TR')}`} style={{ flex: 1, minWidth: 4, height: `${hi === lo ? 50 : 8 + ((x.v - lo) / (hi - lo)) * 92}%`, background: 'var(--gold)', borderRadius: 2 }} />)}</div><div className="fg-x"><small>{series[0].k}</small><small>{series[series.length - 1].k}</small></div></div>}
    <div className="sm mut" style={{ marginTop: 6 }}>Toplam net: {net >= 0 ? '+' : ''}{net.toLocaleString('tr-TR')} • kaynak (rapor): sportif başarı {rep.sporting.toLocaleString('tr-TR')}, prestij {rep.prestige.toLocaleString('tr-TR')}, memnuniyet {rep.satisfaction.toLocaleString('tr-TR')}, bağlı {rep.affiliated.toLocaleString('tr-TR')}, stadyum {rep.stadium.toLocaleString('tr-TR')}, terfi {rep.promotion.toLocaleString('tr-TR')}</div>
    {log.slice(-6).reverse().map((x, i) => <div key={i} className="sm row2"><span>S{x.season} H{x.round} • {x.ev.map((v) => EV_TR[v] || v).join(' + ')}</span><span className="sp" /><b style={{ color: x.d >= 0 ? '#34d27a' : '#e5484d' }}>{x.d >= 0 ? '+' : ''}{x.d.toLocaleString('tr-TR')}</b></div>)}
    {log.length === 0 && <div className="sm mut">Henüz taraftar olayı yok; ilk maçtan sonra burada görünür.</div>}
    <p className="sm mut">Oyun zamanı haftalık ilerler (1 maç = 1 hafta); günlük seri yoktur, her nokta gerçek bir maç/sezon olayıdır.</p></div>;
}
export function Fans() {
  const { s, e, lg } = useEco(); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), celebrate = useStore((x) => x.celebrate), go = useStore((x) => x.go);
  const lv = satLevel(e.sat), groups = fanGroups(e, C.formIndex(s)), d30 = fansDelta30(e), tv = lg.tvIncome;
  const start = (id: string, ad: boolean) => { if (ad && !C.claimAd(s, 'eventHelp').ok) return notify(t('store.adLimit')); const r = mut((x: G.Save) => C.startFanEvent(x, id, ad)); notify(r.ok ? t('common.success') : errMsg(r.err)); };
  return (
    <Page title={t('fans.title')} back>
      <div className="fans-top full">
      <div className="card fans-title"><div className="row sm"><span>{t('v2.fanTitleLabel')}</span><span className="sp" /><b className="gold">{t(`v2.ft.${fanTitle(e.fans).id}`)}</b><small className="mut">&nbsp;· {Math.round(e.fans).toLocaleString('tr-TR')}</small></div></div>
      <div className="kgrid fans-kpi">
        <Kpi l={t('fans.power')} v={money(e.fans)} /><Kpi l={t('fans.active')} v={money(activeFans(e))} /><Kpi l={t('fans.loyal')} v={money(loyalFans(e))} />
        <Kpi l={t('fans.season')} v={money(e.combine.sold)} /><Kpi l={t('fans.intl')} v={money(e.intl)} /><Kpi l={t('fans.delta30')} v={sgn(d30)} c={d30 >= 0 ? 'up' : 'dn'} />
      </div>
      </div>
      <div className="card"><div className="gauge"><SatGauge v={e.sat} />
        <div className="sp"><div className="row2"><Icon name={SAT_ICONS[lv]} size={22} style={{ color: SAT_COLORS[lv] }} /><b style={{ color: SAT_COLORS[lv], fontSize: 17 }}>{t(`sat.${lv}`)}</b></div>
          <small className="mut">{t('fans.pulse')}</small><Crowd level={lv} /><div className="sm" style={{ marginTop: 4 }}><Tag c="y">{t(`camia.${camiaTitle(e.fans)}`)}</Tag></div></div></div>
        {e.sat < clubCfg().boycottBelow && <div className="warnbox" style={{ marginTop: 8 }}><Icon name="megaphone" size={14} /> {t('fans.boycott')}</div>}
        {e.sat < 40 && e.sat >= clubCfg().boycottBelow && <div className="warnbox" style={{ marginTop: 8 }}><Icon name="warn" size={14} /> {t('fans.upsetEffects')}</div>}</div>
      <FanGrowth e={e} />
      <div className="card"><h3>{t('fans.trust')}</h3>
        {([['coach', 'fans.coachTrust'], ['board', 'fans.boardTrust'], ['transfer', 'fans.transferSat'], ['ticket', 'fans.ticketSat'], ['service', 'fans.serviceSat'], ['loyalty', 'fans.loyalty']] as const).map(([k, l]) => <div key={k} style={{ marginBottom: 6 }}><div className="row sm"><span>{t(l)}</span><span className="sp" /><b>{Math.round(e.trust[k])}</b></div><Bar v={e.trust[k]} kind={e.trust[k] >= 60 ? 'g' : e.trust[k] >= 40 ? 'y' : 'r'} /></div>)}</div>
      <div className="card"><h3>{t('fans.groups')}</h3>{groups.map((g) => <div key={g.id} style={{ marginBottom: 8 }}><div className="row sm"><b>{t(`group.${g.id}`)}</b><span className="sp" /><span className="mut">{money(g.count)}</span><b style={{ marginInlineStart: 8, color: SAT_COLORS[satLevel(g.sat)] }}>{g.sat}</b></div><Bar v={g.sat} kind={g.sat >= 60 ? 'g' : g.sat >= 40 ? 'y' : 'r'} /><small className="mut">{t(`group.${g.id}.want`)}</small></div>)}</div>
      <div className="card"><h3>{t('fans.events')}</h3>
        {e.jobs.filter((j) => j.kind === 'event').map((j) => <div key={j.id} className="sm" style={{ marginBottom: 6 }}><Tag c="g">{t(`fev.${j.ref}`)} · {t('fans.eventLeft', { n: Math.max(1, j.doneRound - s.round) })}</Tag></div>)}
        {FAN_EVENTS.map((d) => { const cost = fanEventCost(d, tv), cd = Math.max(0, (e.events.cd[d.id] || 0) - s.round), lock = !!d.stage && s.stadiumStage < d.stage, busy = e.jobs.some((j) => j.kind === 'event');
          return <div key={d.id} className="biz" style={lock ? { opacity: 0.55 } : undefined}><div className="bi"><Icon name={d.icon} size={22} /></div>
            <div className="sp"><b className="sm">{t(`fev.${d.id}`)}</b><div className="sm mut">{t('fans.eventInfo', { cost: money(cost), sat: d.sat, n: d.rounds, cd: d.cd })}</div>{cd > 0 && <small style={{ color: '#f0b323' }}>{t('fans.cooldown', { n: cd })}</small>}</div>
            <div className="col" style={{ gap: 4 }}><button className="btn sm" disabled={lock || cd > 0 || busy || s.money < cost} onClick={() => start(d.id, false)}>{t('common.start')}</button>
              <button className="btn sec sm" disabled={lock || cd > 0 || busy || adPaused('club') || C.adRemain(s, 'eventHelp') <= 0} onClick={() => start(d.id, true)}><Icon name="ads" size={12} /> -30% ({C.adRemain(s, 'eventHelp')})</button></div></div>; })}
        <p className="sm mut">{t('fans.noInstant')}</p></div>
    </Page>
  );
}

// ------------------------------------------------------------------ Bilet yönetimi
const catName = (id: string) => t(`cat.${id}`);
export function TicketsPanel() {
  const { s, e, lg } = useEco(); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const homes = C.myHomeFixtures(s).sort((a, b) => a.round - b.round).slice(0, 4);
  const [sel, setSel] = useState(homes[0]?.id), f = homes.find((h) => h.id === sel) || homes[0];
  const [draft, setDraft] = useState<Record<string, number>>({});
  if (!f) return <div className="card center mut">{t('tix.noHome')}</div>;
  const opp = f.home === G.MY_ID ? f.away : f.home, od = G.clubDef(s, opp), rec = e.tickets[f.id], ctx = C.saleCtx(s, f), caps = capacities(s.stadiumStage, e.maint, ctx.combineSeats);
  const prices: Record<string, number> = {}; for (const c of unlockedCats(s.stadiumStage)) prices[c.id] = draft[c.id] ?? curPrice(e, c, lg.tier);
  const fc = C.ticketForecast(s, f, prices), fc0 = C.ticketForecast(s, f), rec$ = recommendedPrices(lg.tier, s.stadiumStage, e.sat);
  const closed = !!rec?.closed, imp = ctx.demand.importance, dirty = Object.keys(draft).length > 0;
  const total = Object.values(caps).reduce((a, b) => a + b, 0) + ctx.combineSeats, sold = (rec ? soldTotal(rec) : 0) + ctx.combineSeats;
  const apply = () => { mut((x: G.Save) => { for (const [k, v] of Object.entries(draft)) C.setTicketPrice(x, k as any, v); }); setDraft({}); notify(t('common.success')); };
  const step = (id: string, d: number) => { const c = CATS.find((x) => x.id === id)!, cur = prices[id], st = Math.max(1, Math.round(catRef(c, lg.tier) * 0.1)); setDraft({ ...draft, [id]: Math.max(1, cur + d * st) }); };
  return (
    <div>
      <div className="seg scroll" style={{ marginBottom: 8 }}>{homes.map((h) => { const o = G.clubDef(s, h.home === G.MY_ID ? h.away : h.home); return <button key={h.id} className={f.id === h.id ? 'on' : ''} onClick={() => { setSel(h.id); setDraft({}); }}>{t('tix.week', { n: h.round })} · {o.short}</button>; })}</div>
      <div className="card"><div className="row2"><b className="sp">{od.name}</b>{C.isDerby(s, opp) ? <Tag c="r">{t('tix.derby')}</Tag> : imp > 1 ? <Tag c="y">{t('tix.race')}</Tag> : <Tag>{t('tix.normal')}</Tag>}</div>
        <div className="sm mut">{t('tix.week', { n: f.round })} · {t('tix.in', { n: Math.max(0, f.round - s.round) })} · {t('tix.importance')} ×{imp.toFixed(2)}</div>
        <div className="kgrid" style={{ marginTop: 8 }}>
          <Kpi l={t('tix.capacity')} v={money(stadiumCapacity(s.stadiumStage))} /><Kpi l={t('tix.sold')} v={`${money(sold)}/${money(total)}`} /><Kpi l={t('tix.left')} v={money(Math.max(0, total - sold))} />
          <Kpi l={t('tix.combine')} v={money(ctx.combineSeats)} /><Kpi l={t('tix.forecastOcc')} v={`%${Math.round(fc.occ * 100)}`} /><Kpi l={t('fans.satisfaction')} v={Math.round(e.sat)} />
        </div>
        <div className="row2" style={{ marginTop: 8 }}><span className="sp sm mut">{t('tix.forecastRev')}</span><b className="gold">{money(fc.revenue)}</b>{dirty && <b className={fc.revenue >= fc0.revenue ? '' : ''} style={{ color: fc.revenue >= fc0.revenue ? 'var(--green)' : 'var(--red)' }}>({sgn(fc.revenue - fc0.revenue)})</b>}</div>
        {closed ? <p className="sm" style={{ color: '#f0b323' }}><Icon name="lock" size={12} /> {t('tix.closed')}</p> : <p className="sm mut">{t('tix.progress', { p: Math.round((rec?.progress || 0) * 100) })}</p>}
        {fc.occ < 0.5 && e.sat < 50 && <p className="sm" style={{ color: 'var(--red)' }}><Icon name="warn" size={12} /> {t('tix.lowOcc')}</p>}</div>
      <div className="card"><h3>{t('tix.cats')}</h3>
        <table className="tbl"><thead><tr><th>{t('tix.cat')}</th><th>{t('tix.price')}</th><th>{t('tix.sold')}</th><th>{t('tix.revenue')}</th></tr></thead><tbody>
          {unlockedCats(s.stadiumStage).map((c) => { const sd = rec?.sold[c.id] || 0, cap = caps[c.id] || 0;
            return <tr key={c.id}><td>{catName(c.id)}</td><td><span className="step"><button disabled={closed} onClick={() => step(c.id, -1)}>−</button><b>{prices[c.id]}</b><button disabled={closed} onClick={() => step(c.id, 1)}>+</button></span><div className="sm mut">{t('tix.rec')} {rec$[c.id]}</div></td><td>{money(sd)}/{money(cap)}</td><td>{money(sd * (rec?.prices[c.id] ?? prices[c.id]))}</td></tr>; })}
        </tbody></table>
        <div className="grid2" style={{ marginTop: 8 }}><button className="btn sec sm" disabled={closed} onClick={() => { mut((x: G.Save) => C.applyRecommended(x)); setDraft({}); }}><Icon name="wand" size={14} /> {t('tix.useRec')}</button><button className="btn sm" disabled={closed || !dirty} onClick={apply}>{t('common.apply')}</button></div>
        <p className="sm mut">{t('tix.priceNote')}</p></div>
      <CombineCard />
    </div>
  );
}
function CombineCard() {
  const { s, e, lg } = useEco(); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), c = e.combine;
  const ref = combineRefPrice(lg.tier), pf = C.combineForecast(s), lim = C.combineLimitOf(s);
  return (
    <div className="card"><h3>{t('tix.season')}</h3>
      <div className="kgrid"><Kpi l={t('tix.seasonSold')} v={c.startedAt && !c.booked ? `${money(c.sold)}/${money(c.target || 0)}` : money(c.sold)} /><Kpi l={t('tix.prevSold')} v={money(c.prevSold)} /><Kpi l={t('tix.forecastSale')} v={c.booked ? money(c.sold) : money(pf)} /></div>
      <div className="row2" style={{ marginTop: 8 }}><span className="sp sm">{t('tix.seasonPrice')} <span className="mut">({t('tix.rec')} {ref})</span></span><span className="step"><button disabled={c.booked} onClick={() => mut((x: G.Save) => C.setCombinePrice(x, c.price - Math.max(1, Math.round(ref * 0.1))))}>−</button><b>{c.price}</b><button disabled={c.booked} onClick={() => mut((x: G.Save) => C.setCombinePrice(x, c.price + Math.max(1, Math.round(ref * 0.1))))}>+</button></span></div>
      <div className="sm mut">{t('tix.seasonRev')}: {money(c.booked ? (e.ledger.find(x => x.season === s.season && x.cat === 'combine')?.amt ?? c.sold * c.price) : C.combineIncome(s, pf, c.price))} · {t('tix.seatLimit')}: {money(lim)}</div>
      <div className="grid2" style={{ marginTop: 8 }}>
        <button className="btn sm" disabled={c.booked || !!c.startedAt || s.round > 3} onClick={() => { const r = mut((x: G.Save) => C.sellCombine(x)); notify(r.ok ? t('tix.seasonDone', { n: r.sold || 0 }) : errMsg(r.err)); }}>{c.booked ? t('tix.sold') : c.startedAt ? t('tix.selling') : t('tix.startSale')}</button>
        <button className="btn sec sm" disabled={c.booked || c.renewalUsed} onClick={() => { const r = mut((x: G.Save) => C.renewalCampaign(x)); notify(r.ok ? t('common.success') : errMsg(r.err)); }}>{t('tix.renewal')}</button></div>
      <p className="sm mut">{t('tix.seasonNote')}</p></div>
  );
}

// ------------------------------------------------------------------ İşletmeler
export function BizPanel() {
  const { s, e, lg } = useEco(); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const run = stadiumRunCosts(e, s.stadiumStage, lg.tier, true), mc = maintCost(s.stadiumStage, lg.tier), att = s.lastAttendance || Math.round(stadiumCapacity(s.stadiumStage) * 0.5);
  const maintJob = e.jobs.find((j) => j.kind === 'maint');
  return (
    <div>
      <div className="card"><h3><Icon name="wrench" size={16} /> {t('biz.maint')}</h3>
        <div className="row sm"><span>{t('biz.maintLevel')}</span><span className="sp" /><b>{Math.round(e.maint)}%</b></div><Bar v={e.maint} kind={e.maint >= 60 ? 'g' : e.maint >= 40 ? 'y' : 'r'} />
        {e.maint < 60 && <p className="sm" style={{ color: '#f0b323' }}><Icon name="warn" size={12} /> {t('biz.maintWarn', { u: Math.round((1 - usableFrac(e.maint)) * 100) })}</p>}
        <div className="grid2" style={{ marginTop: 8 }}><button className="btn sm" disabled={!!maintJob || e.maint >= 97 || s.money < mc} onClick={() => { const r = mut((x: G.Save) => C.doMaintenance(x)); notify(r.ok ? t('common.success') : errMsg(r.err)); }}>{maintJob ? t('biz.inProgress', { n: Math.max(1, maintJob.doneRound - s.round) }) : `${t('biz.doMaint')} · ${money(mc)}`}</button>
          <button className="btn sec sm" disabled={adPaused('club') || C.adRemain(s, 'speedup') <= 0 || !e.jobs.some((j) => j.kind === 'build' || j.kind === 'maint')} onClick={() => { const r = mut((x: G.Save) => C.claimAd(x, 'speedup')); notify(r.ok ? t('common.success') : errMsg(r.err)); }}><Icon name="ads" size={12} /> {t('biz.speedAd')} ({C.adRemain(s, 'speedup')})</button></div></div>
      {BIZ.map((b) => { const lvl = e.biz[b.id] || 0, un = bizUnlocked(b, s.stadiumStage, s.managerLevel), cost = bizBuildCost(b, lvl, lg.tier), job = e.jobs.find((j) => j.kind === 'build' && j.ref === b.id);
        const res = b.weekly ? bizWeekly(e, b, { fans: e.fans, sat: e.sat, tier: lg.tier, rep: e.rep }) : bizMatchDay(e, b, { att, sat: e.sat, tier: lg.tier, fans: e.fans, vipSold: Math.round(att * 0.05), rep: e.rep });
        return <div key={b.id} className={`biz ${un ? '' : 'lock'}`}><div className="bi"><Icon name={b.icon} size={24} /></div>
          <div className="sp"><div className="row2"><b className="sm">{t(`biz.${b.id}`)}</b><span className="stars"><i className="on">{'★'.repeat(lvl)}</i><i>{'★'.repeat(BIZ_MAX - lvl)}</i></span></div>
            {un ? <div className="sm mut">{lvl ? t('biz.stats', { c: res.customers, g: money(res.gross), n: money(res.net) }) : t('biz.notBuilt')}</div> : <div className="sm" style={{ color: '#f0b323' }}><Icon name="lock" size={11} /> {t('biz.unlock', { stage: b.stage + 1, lvl: b.lvl })}</div>}
            {lvl > 0 && <small className="mut">{t('biz.costs', { s: money(res.staff), m: money(res.maint) })}</small>}</div>
          <button className="btn sm" disabled={!un || lvl >= BIZ_MAX || !!job || s.money < cost} onClick={() => { const r = mut((x: G.Save) => C.buildBiz(x, b.id)); notify(r.ok ? t('common.success') : errMsg(r.err)); }}>{job ? t('biz.inProgress', { n: Math.max(1, job.doneRound - s.round) }) : lvl >= BIZ_MAX ? 'MAX' : `${lvl ? t('biz.upgrade') : t('biz.build')} ${money(cost)}`}</button></div>; })}
      <div className="card"><h3>{t('biz.running')}</h3><p className="sm mut">{t('biz.runningNote')}</p>
        {run.parts.map(([id, v]) => <div key={id} className="row sm plist"><span className="sp">{t(`cost.${id}`)}</span><b style={{ color: 'var(--red)' }}>-{money(v)}</b></div>)}
        <div className="row sm plist"><b className="sp">{t('common.total')}</b><b style={{ color: 'var(--red)' }}>-{money(run.total)}</b></div></div>
    </div>
  );
}
export function StadiumBiz() { return <Page title={t('menu.bizs')} back><BizPanel /></Page>; }

// ------------------------------------------------------------------ Kulüp mağazası
export function ClubShop() {
  const { s, e, lg } = useEco(); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const star = C.hasStarPlayer(s);
  const set = (id: string, v: number) => mut((x: G.Save) => { const ee = C.ensureEco(x); (ee.shop.prices as any)[id] = Math.round(v * 100) / 100; });
  const order = (id: any, q: number) => { const r = mut((x: G.Save) => C.orderStock(x, id, q)); notify(r.ok ? t('shop.ordered') : errMsg(r.err)); };
  return (
    <Page title={t('menu.shop')} back>
      <div className="kgrid" style={{ marginBottom: 10 }}><Kpi l={t('shop.lastRev')} v={money(e.shop.lastRev)} /><Kpi l={t('shop.hype')} v={`×${e.shop.hype.toFixed(2)}`} c={e.shop.hype > 1.05 ? 'up' : undefined} /><Kpi l={t('shop.incoming')} v={e.shop.prod.reduce((a, p) => a + p.qty, 0)} /></div>
      {PRODUCTS.map((p) => { const ok = prodAvailable(p, { rep: e.rep, mgr: s.managerLevel, hasStar: star, champ: e.shop.champRounds }), price = prodPrice(e, p, lg.tier), ref = prodRef(p, lg.tier), dem = Math.floor(prodDemand(e, p, { sat: e.sat, tier: lg.tier, rep: e.rep })), cost = prodUnitCost(p), st = e.shop.stock[p.id] || 0;
        return <div key={p.id} className={`biz ${ok ? '' : 'lock'}`}><div className="bi"><Icon name={p.kit ? 'shirt' : p.id === 'scarf' ? 'scarf' : p.id === 'champ' ? 'trophy' : 'badge'} size={22} /></div>
          <div className="sp"><b className="sm">{t(`prod.${p.id}`)}</b>
            {ok ? <><div className="sm mut">{t('shop.stock')}: {st} · {t('shop.demand')}: ~{dem}/{t('shop.wk')} · {t('shop.unitCost')}: {cost}</div>
              <div className="row2" style={{ marginTop: 4 }}><span className="step"><button onClick={() => set(p.id, Math.max(ref * 0.3, price - ref * 0.1))}>−</button><b>{price}</b><button onClick={() => set(p.id, Math.min(ref * 3, price + ref * 0.1))}>+</button></span><small className="mut">{t('tix.rec')} {ref}</small></div></>
              : <div className="sm" style={{ color: '#f0b323' }}><Icon name="lock" size={11} /> {p.id === 'star' ? t('shop.needStar') : p.id === 'champ' ? t('shop.needTitle') : t('shop.locked', { rep: p.rep, lvl: p.mgr })}</div>}</div>
          {ok && <div className="col" style={{ gap: 4 }}><button className="btn sm" disabled={s.money < cost * 50} onClick={() => order(p.id, 50)}>+50</button><button className="btn sec sm" disabled={s.money < cost * 200} onClick={() => order(p.id, 200)}>+200</button></div>}</div>; })}
      <div className="grid2"><button className="btn sec" disabled={adPaused('club') || C.adRemain(s, 'kitSpeed') <= 0 || (!e.shop.prod.length)} onClick={() => { const r = mut((x: G.Save) => C.claimAd(x, 'kitSpeed')); notify(r.ok ? t('common.success') : errMsg(r.err)); }}><Icon name="ads" size={14} /> {t('shop.speedAd')} ({C.adRemain(s, 'kitSpeed')})</button>
        <button className="btn sec" disabled={adPaused('club') || C.adRemain(s, 'shopPromo') <= 0} onClick={() => { const r = mut((x: G.Save) => C.claimAd(x, 'shopPromo')); notify(r.ok ? t('common.success') : errMsg(r.err)); }}><Icon name="ads" size={14} /> {t('shop.promoAd')} ({C.adRemain(s, 'shopPromo')})</button></div>
      <p className="sm mut" style={{ marginTop: 8 }}>{t('shop.note')}</p>
    </Page>
  );
}

// ------------------------------------------------------------------ Sponsorluk
const condText = (c: { kind: string; target: number; bonus: number }) => t(`cond.${c.kind}`, { n: c.target });
const SLOT_POS: Record<string, { f: 'front' | 'back'; x: number; y: number }> = { main: { f: 'front', x: 50, y: 40 }, sleeve: { f: 'front', x: 88, y: 28 }, sleeveL: { f: 'front', x: 12, y: 28 }, back: { f: 'back', x: 50, y: 38 } };
const STAT_C: Record<string, string> = { empty: 'var(--mut)', offer: '#f0b323', active: '#3ecf6e', expiring: '#ff7a45' };
const STAT_T: Record<string, [string, string]> = { empty: ['Boş', 'Empty'], offer: ['Teklif var', 'Offer'], active: ['Aktif', 'Active'], expiring: ['Bitiş yaklaşıyor', 'Ending soon'] };
/** 35: forma ön/arka önizleme; imzalı sponsor logosu gerçek konumda, her slotun durumu görünür. */
function KitPreview() {
  const { s, e } = useEco(); const k = s.kits?.home || { c1: s.club.colors[0], c2: s.club.colors[1] || '#fff', pattern: 0 }; const tr = getLang() === 'tr';
  const act = (slot: string) => e.sponsors.active.find((a) => a.slot === slot && a.seasonsLeft > 0);
  const face = (f: 'front' | 'back') => <div style={{ position: 'relative', width: 140, height: 150 }}><Jersey c1={k.c1} c2={k.c2} pattern={k.pattern} size={140} num={f === 'back' ? 10 : undefined} />
    {Object.entries(SLOT_POS).filter(([, v]) => v.f === f).map(([slot, v]) => { const a = act(slot); return a ? <div key={slot} style={{ position: 'absolute', left: `${v.x}%`, top: `${v.y}%`, transform: 'translate(-50%,-50%)' }}><BrandLogo name={a.brand} size={slot === 'main' ? 34 : 20} /></div> : null; })}</div>;
  return <div className="card"><h3>{tr ? 'Forma önizleme' : 'Kit preview'}</h3><div className="row" style={{ justifyContent: 'center', gap: 12 }}>{face('front')}{face('back')}</div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>{KIT_SLOTS.map((sl) => { const st = slotStatus(e, sl), a = act(sl); return <span key={sl} className="sm" style={{ border: `1px solid ${STAT_C[st]}`, borderRadius: 8, padding: '2px 8px', color: STAT_C[st] }}>{t(`slot.${sl}`)}: {tr ? STAT_T[st][0] : STAT_T[st][1]}{a ? ` · ${a.brand} (${brandCat(a.brand)})` : ''}</span>; })}</div>
    <p className="sm mut">{tr ? 'Ödeme: her hafta, slot başına bağımsız. Aynı marka/kategori iki forma alanında olamaz. Kurgusal markalar; gerçek marka yok.' : 'Paid weekly per slot. Same brand/category cannot hold two kit areas. Fictional brands only.'}</p></div>;
}
export function Sponsors() {
  const { s, e, lg } = useEco(); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [open, setOpen] = useState<string | null>(null);
  const per = lg.teams * 2 - 2;
  const active = e.sponsors.active.filter((a) => a.seasonsLeft > 0);
  const total = active.reduce((a, x) => a + sponsorPayment(x), 0);
  return (
    <Page title={t('menu.sponsors')} back>
      <div className="kgrid g2" style={{ marginBottom: 10 }}><Kpi l={t('spons.perRound')} v={money(total)} /><Kpi l={t('spons.active')} v={active.length} /></div>
      <KitPreview />
      <div className="card"><h3>{t('spons.contracts')}</h3>{active.length === 0 && <p className="mut sm">-</p>}
        {active.map((a) => <div key={a.id} className="biz"><BrandLogo name={a.brand} /><div className="sp"><b className="sm">{a.brand}</b><div className="sm mut">{t(`slot.${a.slot}`)} · {money(sponsorPayment(a))}/{t('shop.wk')} · {t('spons.left', { n: a.seasonsLeft })}{a.seasonsLeft <= 1 ? ` · ${getLang() === 'tr' ? 'bitiş yaklaşıyor' : 'ending soon'}` : ''}</div>
          <button className="btn sec sm" onClick={async () => { if (await askConfirm(getLang() === 'tr' ? 'Erken fesih cezası ödenecek. Onaylıyor musun?' : 'An early-termination fee applies. Confirm?')) { const r = mut((x: G.Save) => C.terminateSponsor(x, a.id)); notify(r.ok ? `${getLang() === 'tr' ? 'Feshedildi' : 'Terminated'}: -${money(r.paid || 0)}` : errMsg(r.err)); } }}>{getLang() === 'tr' ? 'Erken fesih' : 'Terminate early'}</button>
          {a.conds.map((c, i) => <small key={i} className="mut" style={{ display: 'block' }}>• {condText(c)} (+{money(c.bonus)})</small>)}</div></div>)}
        <button className="btn sec sm full" disabled={adPaused('club') || C.adRemain(s, 'sponsorOffer') <= 0} onClick={() => { const r = mut((x: G.Save) => C.claimAd(x, 'sponsorOffer')); notify(r.ok ? t('spons.moreOffers') : errMsg(r.err)); }}><Icon name="ads" size={13} /> {t('spons.adOffers')} ({C.adRemain(s, 'sponsorOffer')})</button></div>
      {SLOTS.filter((sl) => s.stadiumStage >= sl.stage).map((sl) => { const taken = active.find((a) => a.slot === sl.id), offers = e.sponsors.offers[sl.id] || [];
        return <div className="card" key={sl.id}><h3>{t(`slot.${sl.id}`)} {taken && <Tag c="g">{taken.brand}</Tag>}</h3>
          {taken ? <p className="sm mut">{t('spons.slotTaken')}</p> : offers.length === 0 ? <p className="sm mut">{t('spons.noOffers')}</p> : offers.map((o) => { const ok = sponsorEligible(e, o);
            return <div key={o.id} className="biz" style={ok ? undefined : { opacity: 0.55 }}><BrandLogo name={o.brand} /><div className="sp"><b className="sm">{o.brand}</b><div className="sm mut">{money(o.pay)}/{t('shop.wk')} · {o.seasons} {t('player.seasons')} · {t('spons.total')} {money(o.pay * per * o.seasons)}</div></div>
              <button className="btn sm" onClick={() => setOpen(o.id)}>{t('common.detail')}</button></div>; })}</div>; })}
      {open && (() => { let o: any; for (const l of Object.values(e.sponsors.offers)) { const f = l.find((x) => x.id === open); if (f) o = f; } if (!o) return null; const ok = sponsorEligible(e, o);
        return <Modal onClose={() => setOpen(null)}><div className="row2" style={{ marginBottom: 8 }}><BrandLogo name={o.brand} size={56} /><div><b style={{ fontSize: 17 }}>{o.brand}</b><div className="sm mut">{t(`slot.${o.slot}`)}</div></div></div>
          <div className="grid2 sm"><div>{t('spons.perRound')}<br /><b className="gold">{money(o.pay)}</b></div><div>{t('spons.total')}<br /><b>{money(o.pay * per * o.seasons)}</b></div><div>{t('spons.length')}<br /><b>{o.seasons} {t('player.seasons')}</b></div><div>{t('spons.signBonus')}<br /><b>{money(o.signBonus)}</b></div><div>{t('spons.minRep')}<br /><b>{o.minRep} {e.rep >= o.minRep ? '✓' : ''}</b></div><div>{t('spons.minFans')}<br /><b>{money(o.minFans)} {e.fans >= o.minFans ? '✓' : ''}</b></div></div>
          <div className="card" style={{ marginTop: 8 }}><h3>{t('spons.conditions')}</h3>{o.conds.length === 0 ? <p className="sm mut">{t('spons.noConds')}</p> : o.conds.map((c: any, i: number) => <div key={i} className="sm">• {condText(c)} → <b className="gold">+{money(c.bonus)}</b></div>)}
            <p className="sm" style={{ color: '#f0b323' }}><Icon name="warn" size={12} /> {t('spons.penaltyInfo', { p: Math.round(o.penalty * 100) })}</p></div>
          <div className="grid2"><button className="btn sec" onClick={() => setOpen(null)}>{t('common.cancel')}</button><button className="btn green" disabled={!ok} onClick={() => { const r = mut((x: G.Save) => C.signSponsor(x, o.id)); setOpen(null); notify(r.ok ? t('spons.signed') : errMsg(r.err)); }}>{ok ? t('spons.sign') : t('spons.locked')}</button></div></Modal>; })()}
    </Page>
  );
}

// ------------------------------------------------------------------ Kulüp itibarı
export function Reputation() {
  const { e } = useEco(); const cls = repClass(e.rep);
  return (
    <Page title={t('menu.rep')} back>
      <div className="card center"><div className="repbadge"><svg viewBox="0 0 120 132"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff3a8" /><stop offset=".5" stopColor="#e8b923" /><stop offset="1" stopColor="#7a5400" /></linearGradient></defs>
        <path d="M60 4 112 22v44c0 30-22 52-52 62C30 118 8 96 8 66V22Z" fill="url(#rg)" /><path d="M60 14 102 28v38c0 24-18 43-42 52-24-9-42-28-42-52V28Z" fill="#0a1330" /></svg><b>{Math.round(e.rep)}</b></div>
        <h2 className="gold" style={{ margin: '6px 0 0' }}>{t(`v2.pt.${prestigeTier(e.rep).id}`)}</h2><div className="sm mut">{t('rep.scale')}</div></div>
      <div className="card"><h3>{t('rep.parts')}</h3>{Object.entries(e.repParts).map(([k, v]) => <div key={k} style={{ marginBottom: 6 }}><div className="row sm"><span>{t(`rep.p.${k}`)}</span><span className="sp" /><b>{Math.round(v)}</b></div><Bar v={v} kind={v >= 60 ? 'g' : v >= 35 ? 'y' : 'r'} /></div>)}</div>
      <div className="card"><h3>{t('rep.effects')}</h3>{['sponsor', 'fans', 'transfer', 'shop', 'intl'].map((k) => <div key={k} className="sm plist"><Icon name="check" size={13} style={{ color: '#34d27a' }} /> {t(`rep.e.${k}`)}</div>)}<p className="sm mut">{t('rep.noPower')}</p></div>
      <div className="card"><h3>{t('rep.classes')}</h3>{REP_CLASSES.map((c, i) => <div key={c} className="row sm plist" style={{ opacity: c === cls ? 1 : 0.55 }}><span className="sp">{t(`rep.${c}`)}</span><span className="mut">{REP_MIN[i]}+</span></div>)}</div>
    </Page>
  );
}

// ------------------------------------------------------------------ Haberler
export const newsText = (n: { key: string; p?: Record<string, string | number> }) => {
  const p = { ...(n.p || {}) } as Record<string, string | number>; if (p.tier) { const ti = STAD_TIERS[Number(p.tier) - 1]; p.name = ti ? (getLang() === 'tr' ? ti.tr : ti.en) : ''; p.react = getLang() === 'tr' ? ['Taraftarlar yeni stadyumu coşkuyla karşıladı.', 'Tribünlerde bayram havası var.', 'Taraftar grupları büyük memnuniyet bildirdi.'][Number(p.react) % 3] : ['Fans greeted the new stadium with joy.', 'A festive mood fills the stands.', 'Supporter groups reported great satisfaction.'][Number(p.react) % 3]; p.from = Number(p.from).toLocaleString('tr-TR'); p.to = Number(p.to).toLocaleString('tr-TR'); } if (p.biz) p.biz = t(`biz.${p.biz}`); if (p.ev) p.ev = t(`fev.${p.ev}`); return t(n.key, p);
};
export function NewsList({ limit }: { limit?: number }) {
  const { e } = useEco(); const items = e.news.slice(0, limit || 40);
  if (!items.length) return <><ModAnnounce /><div className="card center mut sm">{t('news.none')}</div></>;
  return <><ModAnnounce />{items.map((n) => <div key={n.id} className={`news ${n.tone}`}><div className="ni"><Icon name={n.icon} size={20} /></div><div className="sp"><div className="nt">{newsText(n)}</div>{(n as any).img && <div className="row" style={{ gap: 6, marginTop: 4 }}><Emblem club={useStore.getState().save!.club} size={26} /><small>{useStore.getState().save!.club.name}</small></div>}{(n as any).img && <img src={asset((n as any).img)} alt="" style={{ width: '100%', maxWidth: 260, borderRadius: 8, marginTop: 4, aspectRatio: 'auto' }} />}<small>{t('tix.week', { n: n.round })} · {t('stadium.season', { n: n.season })}</small></div></div>)}</>;
}
const NEWS_TABS = ['all', 'club', 'league', 'transfer', 'fans', 'cups', 'clan', 'world'] as const;
/** 30/64 haber merkezi: kategori sekmeleri, arama, tarih, ilgili ekrana bağlantı, klan haberleri/duyurular. Haberler salt gösterimdir (ikinci ekonomik etki yok). */
export function NewsCenter() {
  const { e } = useEco(); const go = useStore((x) => x.go); const notify = useStore((x) => x.notify); const [tab, setTab] = useState<(typeof NEWS_TABS)[number]>('all'); useSubPage('news', tab); const [q, setQ] = useState(''); const [clan, setClan] = useState<any[] | null>(null); const [ann, setAnn] = useState('');
  React.useEffect(() => { if (tab !== 'clan') return; let ok = true; api<any[]>('GET', '/api/clan/news').then((r) => ok && setClan(r.ok ? (r.data as any[]) : [])); return () => { ok = false; }; }, [tab]);
  const [pg, setPg] = useState(1); const mut = useStore((x) => x.mutate); const unread = newsUnread(e);
  const items = e.news.filter((n) => (tab === 'all' || newsCatOf(n) === tab) && (!q.trim() || newsText(n).toLowerCase().includes(q.trim().toLowerCase())));
  const when = (n: { season: number; round: number }) => dateOf(n.season, matchDay(n.round)).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const announce = async () => { const r = await api<any>('POST', '/api/clan/announce', { text: ann }); notify(r.ok ? t('common.success') : (r.data?.error === 'forbidden' ? 'Duyuru için yetkiniz yok' : r.data?.error === 'private_detail' ? 'Özel ayrıntı içeren duyuru yayımlanamaz' : t('common.error'))); if (r.ok) { setAnn(''); setClan(null); setTab('all'); setTimeout(() => setTab('clan'), 0); } };
  return <Page title={t('menu.news')} back>
    <input className="inp" style={{ minHeight: 44, width: '100%', margin: '4px 0' }} placeholder={t('news.search')} value={q} onChange={(ev) => setQ(ev.target.value)} aria-label={t('news.search')} />
    <div className="row2" style={{ flexWrap: 'wrap', gap: 6, margin: '6px 0' }}>{NEWS_TABS.map((k) => <button key={k} className={`btn sm ${tab === k ? '' : 'sec'}`} style={{ minHeight: 44 }} onClick={() => setTab(k)}>{t(`news.cat.${k}`)}</button>)}</div>
    {tab === 'clan' && <div className="card"><div className="row2"><input className="inp" style={{ minHeight: 44, flex: 1 }} maxLength={200} placeholder="Klan duyurusu (başkan/yardımcı)" value={ann} onChange={(ev) => setAnn(ev.target.value)} /><button className="btn sm" style={{ minHeight: 44, marginLeft: 6 }} disabled={!ann.trim()} onClick={announce}>Yayınla</button></div>
      {clan === null ? <p className="sm mut">…</p> : clan.length === 0 ? <p className="sm mut">{t('news.none')}</p> : clan.filter((x) => !q.trim() || `${t(`v2.news.${x.type}`)} ${x.data?.text || ''}`.toLowerCase().includes(q.trim().toLowerCase())).map((x) => <div key={x.id} className="news neu"><div className="ni"><Icon name="shield" size={20} /></div><div className="sp"><div className="nt">{x.type === 'announcement' ? `Duyuru: ${x.data?.text}` : t(`v2.news.${x.type}`)}</div><small>{new Date(x.ts).toLocaleString()}</small></div></div>)}</div>}
    <div className="row2" style={{ justifyContent: 'space-between', margin: '4px 0' }}><span className="sm mut">{getLang() === 'tr' ? `Okunmamış: ${unread}` : `Unread: ${unread}`}</span><button className="btn sm sec" disabled={!unread} onClick={() => mut((x: G.Save) => { markNewsRead(C.ensureEco(x)); })}>{getLang() === 'tr' ? 'Tümünü okundu işaretle' : 'Mark all read'}</button></div>
    {tab !== 'clan' && (items.length === 0 ? <div className="card center mut sm">{t('news.none')}</div> : items.slice(0, pg * 30).map((n) => <div key={n.id} className={`news ${n.tone}`} style={{ opacity: n.read ? 0.7 : 1, borderLeft: n.read ? undefined : '3px solid var(--gold)' }} onClick={() => { if (!n.read) mut((x: G.Save) => { markNewsRead(C.ensureEco(x), [n.id]); }); }}><div className="ni"><Icon name={n.icon} size={20} /></div><div className="sp"><div className="nt">{newsText(n)}</div><small>{when(n)} · {t(`news.cat.${newsCatOf(n)}`)}</small></div>{n.go && <button className="btn sm sec" style={{ minHeight: 44 }} onClick={() => go(n.go!)}>{t('news.open')}</button>}</div>))}
    {tab !== 'clan' && items.length > pg * 30 && <button className="btn sec full" onClick={() => setPg(pg + 1)}>{getLang() === 'tr' ? `Daha fazla (${items.length - pg * 30})` : `More (${items.length - pg * 30})`}</button>}
  </Page>;
}

// ------------------------------------------------------------------ Finans merkezi
export function FinanceCenter() {
  const { s, e, lg } = useEco(); const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify), go = useStore((x) => x.go);
  const [finRep, setFinRep] = React.useState<FINR.FinReport | null>(null); const R = s.round, last = Math.max(1, R - 1), wk = ledgerSum(e, (x) => x.season === s.season && x.round === last), mo = ledgerSum(e, (x) => x.season === s.season && x.round > last - 4 && x.round <= last), se = ledgerSum(e, (x) => x.season === s.season);
  const series = roundSeries(e, s.season, last, 10), mx = Math.max(1, ...series.flatMap((r) => [r.inc, r.exp]));
  const cs = C.crisisOf(s), run = stadiumRunCosts(e, s.stadiumStage, lg.tier, true).total;
  const wages = C.wageBill(s);
  const sums = (cats: readonly string[], sign: number) => cats.map((c) => [c, ledgerSum(e, (x) => x.season === s.season && x.cat === c && Math.sign(x.amt) === sign)] as const).map(([c, r]) => [c, sign > 0 ? r.inc : r.exp] as const).filter(([, v]) => v > 0);
  const inc = sums(INCOME_CATS, 1), exp = sums(EXPENSE_CATS, -1), incMax = Math.max(1, ...inc.map(([, v]) => v)), expMax = Math.max(1, ...exp.map(([, v]) => v));
  const upcoming = [[t('fin.up.stadium'), -run], [t('fin.up.staff'), -Object.values(s.staff).reduce((a, b) => a + b * 150, 0)], [t('fin.up.sponsor'), e.sponsors.active.reduce((a, x) => a + sponsorPayment(x), 0)], [t('fin.up.tv'), lg.tvIncome]] as [string, number][];
  const expected = (() => { const nh = C.nextHome(s); return nh ? C.ticketForecast(s, nh).revenue : 0; })();
  return (
    <Page title={t('menu.finance')} back>
      <div className="card center"><div className="sm mut">{t('finance.balance')}</div><div className="big gold">{money(s.money)} Altın</div></div>
      {(() => { const b = V36.summary(s); return <div className="card"><div className="row" style={{ gap: 8 }}><b className="sp"><Icon name="tv" size={15} /> {t('fin.bc.title')}</b><span className="sm mut">{b.deal.broadcaster} · {t('fin.bc.term')}: {b.deal.fromSeason}–{b.deal.toSeason}</span></div>
        <div className="kgrid" style={{ margin: '6px 0' }}><Kpi l={t('fin.bc.received')} v={money(b.received)} c="up" /><Kpi l={t('fin.bc.expected')} v={money(b.expected)} c="up" /><Kpi l={t('fin.bc.total')} v={money(b.total)} c="up" /></div>
        <div className="sm mut">{t('fin.bc.pool')}: {money(b.deal.poolPerSeason)} · {t('fin.bc.entry')}: {money(b.entry)} · {t('fin.bc.perf')}: {money(b.expectedPerf)}* · {t('fin.bc.pop')}: {money(b.expectedPop)}*</div>
        {b.history.length > 0 && <details><summary className="sm">{t('fin.bc.history')}</summary>{b.history.map((r, i) => <div key={i} className="sm row"><span className="sp">{r.season}/{r.round} · {r.note || ''}</span><b className="gold">{money(r.amt)}</b></div>)}</details>}
        <p className="sm mut" style={{ margin: '4px 0 0' }}>{t('fin.bc.note')}</p></div>; })()}
      {cs > 0 && <div className="warnbox"><b><Icon name="warn" size={14} /> {t(`crisis.${CRISIS_STAGES[cs]}`)}</b><p className="sm" style={{ margin: '4px 0' }}>{t('crisis.info')}</p>
        <div className="grid2"><button className="btn sec sm" onClick={() => { const on = mut((x: G.Save) => C.toggleAusterity(x)); notify(t(on ? 'crisis.austOn' : 'crisis.austOff')); }}>{t('crisis.austerity')}: {e.austerity ? 'ON' : 'OFF'}</button>
          <button className="btn sec sm" disabled={e.optimized > 0} onClick={() => { mut((x: G.Save) => C.optimizeStadium(x)); notify(t('common.success')); }}>{t('crisis.optimize')}</button>
          <button className="btn sec sm" onClick={() => go('tickets')}>{t('crisis.tickets')}</button><button className="btn sec sm" onClick={() => go('sponsors')}>{t('crisis.sponsors')}</button>
          <button className="btn sec sm" onClick={() => go('fans')}>{t('crisis.campaigns')}</button><button className="btn sec sm" onClick={() => go('transfer')}>{t('crisis.sell')}</button>
          <button className="btn sm" disabled={cs < 3 || e.bailoutSeason === s.season || !!e.debt} onClick={() => { const r = mut((x: G.Save) => C.bailout(x)); notify(r.ok ? t('crisis.bailed') : errMsg(r.err)); }}>{t('crisis.bailout')}</button></div>
        <p className="sm mut">{t('crisis.postpone')}</p></div>}
      <div className="kgrid" style={{ marginBottom: 10 }}><Kpi l={t('fin.dayIn')} v={money(wk.inc / 7)} c="up" /><Kpi l={t('fin.dayOut')} v={money(wk.exp / 7)} c="dn" /><Kpi l={t('fin.weekNet')} v={sgn(wk.net)} c={wk.net >= 0 ? 'up' : 'dn'} /><Kpi l={t('fin.monthNet')} v={sgn(mo.net)} c={mo.net >= 0 ? 'up' : 'dn'} /><Kpi l={t('fin.seasonNet')} v={sgn(se.net)} c={se.net >= 0 ? 'up' : 'dn'} /><Kpi l={t('fin.expected')} v={money(expected)} /></div>
      <div className="card"><h3>{t('fin.chart')}</h3><div className="chartbars">{series.map((r) => <div key={r.r}><i className="in" style={{ height: `${(r.inc / mx) * 46}%` }} /><i className="out" style={{ height: `${(r.exp / mx) * 46}%` }} /></div>)}</div><div className="row sm mut" style={{ marginTop: 4 }}><span className="sp">{series[0]?.r ?? ''}</span><span>{series[series.length - 1]?.r ?? ''}</span></div></div>
      <div className="card"><h3>{t('fin.income')}</h3>{inc.map(([c, v]) => <div key={c} style={{ marginBottom: 5 }}><div className="row sm"><span>{t(`ledger.${c}`)}</span><span className="sp" /><b style={{ color: 'var(--green)' }}>+{money(v)}</b></div><Bar v={v} max={incMax} kind="g" /></div>)}</div>
      <div className="card"><h3>{t('fin.expense')}</h3>{exp.map(([c, v]) => <div key={c} style={{ marginBottom: 5 }}><div className="row sm"><span>{t(`ledger.${c}`)}</span><span className="sp" /><b style={{ color: 'var(--red)' }}>-{money(v)}</b></div><Bar v={v} max={expMax} kind="r" /></div>)}</div>
      {(() => { const su = FINR.sustainability(s), up = FINR.upcomingRenewals(s), tr = getLang() === 'tr'; return <div className="card"><h3>{tr ? 'Sözleşme Bütçesi' : 'Contract Budget'}</h3>
        <div className="row sm plist"><span className="sp">{tr ? 'Yaklaşan yenilemeler (ödenmemiş tahmin)' : 'Upcoming renewals (unpaid estimate)'}</span><b>{up.n} {tr ? 'oyuncu' : 'players'} · ~{money(up.total)} Altın</b></div>
        <div className="row sm plist"><span className="sp">{tr ? 'Yinelenen yıllık kadro sözleşme maliyeti' : 'Recurring yearly squad contract cost'}</span><b>~{money(su.annual)} Altın</b></div>
        {su.income > 0 && <div className="row sm plist"><span className="sp">{su.basis === 'last' ? (tr ? 'Geçen sezon geliri' : 'Last season income') : (tr ? 'Bu sezon şimdiye kadar gelir' : 'Income so far')}</span><b style={{ color: 'var(--green)' }}>{money(su.income)} Altın</b></div>}
        {su.warn && <div className="warnbox" style={{ marginTop: 6 }}><b><Icon name="warn" size={14} /> {tr ? `Kadro sözleşme maliyetin gelirinin %${Math.round(su.ratio * 100)}'ine ulaşıyor.` : `Squad contract cost is ${Math.round(su.ratio * 100)}% of income.`}</b><p className="sm" style={{ margin: '4px 0 0' }}>{tr ? 'Stadyum/sponsor gelirini geliştir ya da kadroyu gözden geçir. Bu yalnızca bir uyarıdır; hiçbir kesinti yapılmaz.' : 'Grow stadium/sponsor income or review the squad. Warning only; nothing is deducted.'}</p></div>}</div>; })()}
      <div className="card"><h3>{t('fin.upcoming')}</h3>{upcoming.map(([k, v]) => <div key={k} className="row sm plist"><span className="sp">{k}</span><b style={{ color: v >= 0 ? 'var(--green)' : 'var(--red)' }}>{sgn(v)}</b></div>)}{e.debt && <div className="row sm plist"><span className="sp">{t('fin.up.debt')}</span><b style={{ color: 'var(--red)' }}>-{money(Math.min(e.debt.per, e.debt.left))}</b></div>}</div>
      {(() => { const hist = FINR.reports(s); return hist.length > 0 && <div className="card"><h3>{getLang() === 'tr' ? 'Sezon Raporları' : 'Season Reports'}</h3>{[...hist].reverse().map((r) => <button key={r.season} type="button" className="row sm plist" style={{ width: '100%', background: 'none', border: 0, color: 'inherit', textAlign: 'left', minHeight: 40 }} onClick={() => setFinRep(r)}><span className="sp">{r.season}. {getLang() === 'tr' ? 'sezon' : 'season'} · {r.rank}. {getLang() === 'tr' ? 'sıra' : 'place'}</span><b style={{ color: r.net >= 0 ? 'var(--green)' : 'var(--red)' }}>{sgn(r.net)}</b></button>)}</div>; })()}
      {finRep && <SeasonFinanceReport rep={finRep} save={s} readOnly onClose={() => setFinRep(null)} />}
      <div className="card"><h3>{t('fin.history')}</h3>{[...e.ledger].reverse().slice(0, 40).map((x) => <div key={x.id} className="row sm plist"><span className="sp">{t(`ledger.${x.cat}`)} <small className="mut">· {t('tix.week', { n: x.round })}</small></span><b style={{ color: x.amt >= 0 ? 'var(--green)' : 'var(--red)' }}>{sgn(x.amt)}</b></div>)}</div>
      <p className="sm mut">{t('finance.safeguard')}</p>
    </Page>
  );
}
export function TicketsScreen() { return <Page title={t('menu.tickets')} back><TicketsPanel /></Page>; }
