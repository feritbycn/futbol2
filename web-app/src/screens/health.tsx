import { adPaused, adLbl } from '../game/adPause';
import { AdPauseNote } from '../ui/AdPauseNote';
import * as IRT from '../game/injuryRt';
import { toastPush } from '../game/toastMgr';
import { medicalSpec } from '../game/toastSpecs';
import { showResult } from '../game/resultMgr';
import { failSpec, treatOk } from '../game/resultSpecs';
import React, { useEffect, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import { Icon, Modal, PlayerCard } from '../ui/common';
import { Page } from './main';
import { ProdIcon, useCfgSync, errTxt } from './discipline';
import { useConfirm } from './productPanel';
import { useAdWatch } from './adFlow';
import { dateStr } from '../game/calendar';
import * as IC from '../game/injuryCase';
import * as A from '../game/ads';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const INJ: Record<string, [string, string]> = { muscle: ['Kas sakatlığı', 'Muscle'], fatigue: ['Yorgunluk', 'Fatigue'], ankle: ['Ayak bileği', 'Ankle'], knee: ['Diz', 'Knee'], contact: ['Darbe', 'Contact'], long: ['Uzun süreli', 'Long-term'] };
const TREAT: S.ProductId[] = ['treatBasic', 'treatAdv', 'treatPro'];
const NAMES: Record<string, [string, string]> = { treatBasic: ['Temel Tedavi', 'Basic'], treatAdv: ['Gelişmiş Tedavi', 'Advanced'], treatPro: ['Profesyonel Sağlık', 'Pro'] };

export function HealthCenter() {
  useCfgSync(); const [cfm, ask] = useConfirm();
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [buy, setBuy] = useState(false);
  const cfg = D.cfgOf(s), d = D.disc(s), focus = useStore((x) => (x.params as any)?.pid as string | undefined), inj = s.players.filter((p) => p.injury).sort((a, b) => Number(b.id === focus) - Number(a.id === focus)); // detaydan/bildirimden gelinen futbolcu en üstte
  const [days, setDays] = useState<number[]>([]); useEffect(() => { void D.upcomingOfficialDays(s).then(setDays); }, [s.round, s.season, inj.map((p) => p.id + p.injury!.matchesLeft).join()]);
  const mine = s.fixtures.filter((f) => !f.played && f.round >= s.round && (f.home === G.MY_ID || f.away === G.MY_ID)).sort((a, b) => a.round - b.round);
  const used = D.catUse(s, 'health'), pct = cfg.reward.healthPct + D.staffHealth(s);
  const adw = useAdWatch(); const watch = (pid: string) => { const nm = s.players.find((q) => q.id === pid)?.name || ''; void adw({ cat: 'health', pid }, (r) => medicalSpec(nm, (r as any).info?.before, (r as any).info?.after, getLang() === 'tr')); };
  return (
    <Page title={L('Sağlık Merkezi', 'Health Center')} back>
      <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><b>{L('Sakat futbolcu', 'Injured')}: {inj.length}</b><span className="sm mut">{L('Tedavi reklamı', 'Treatment ads')} {used}/{cfg.limits.health}</span></div><AdPauseNote k="health" />
        <div className="sm mut">{L(`Reklam başına kalan sürenin yaklaşık %${pct}'i azalır (en az 1 maç). Doktor ${s.staff.doctor || 0}, fizyoterapist ${s.staff.physio || 0}. Reklamsız da iyileşirsin.`, `Each ad cuts about ${pct}% of the remaining time (min 1 match). Doctor ${s.staff.doctor || 0}, physio ${s.staff.physio || 0}. Ads are optional.`)}</div>
        <button className="btn sm sec" style={{ marginTop: 6 }} onClick={() => setBuy(true)}><Icon name="gem" size={14} /> {L('Tedavi paketleri', 'Treatment packs')}</button></div>
      {inj.length === 0 && <div className="card center"><p>{L('Sakat oyuncun yok.', 'No injured players.')}</p></div>}
      {inj.map((p) => <div key={p.id} className="card"><div className="row" style={{ gap: 8 }}><PlayerCard p={p} small width={58} hideStatus /><div className="sp"><b>{p.name}</b><div className="sm mut">{p.position} · OVR {p.ovr} · {L(...(INJ[p.injury!.type] || [p.injury!.type, p.injury!.type]))}</div><div className="sm">{L('Tür', 'Type')}: <b>{IRT.kindName(p, getLang() !== 'en') || L(...(INJ[p.injury!.type] || [p.injury!.type, p.injury!.type]))}</b>{p.injury!.minutes ? <> · {L('Şiddet', 'Severity')}: <b>{({ light: L('Hafif', 'Light'), medium: L('Orta', 'Medium'), serious: L('Ciddi', 'Serious'), veryserious: L('Çok ciddi', 'Very serious') })[IRT.sevOf(p.injury!.minutes)]}</b></> : null}</div><div className="sm">{L('Kalan iyileşme', 'Recovery left')}: <b><InjCount end={p.injury!.endAt} fallback={`${p.injury!.matchesLeft} ${L('maç', 'match')}`} /></b></div></div></div>
        <InjDetail p={p} />
        {!IRT.canTreat(p) && <div className="sm" style={{ marginTop: 8, color: '#ffd95e' }}>{IRT.noTreatMsg(getLang() === 'tr')}</div>}
        <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}><button className="btn sm" disabled={!IRT.canTreat(p) || adPaused('health') || used >= cfg.limits.health} onClick={() => watch(p.id)}><Icon name="ads" size={14} /> {adLbl('health', L('Reklamla tedavi', 'Treat with ad'), L('Ücretsiz tedavi', 'Free treatment'))}</button>
          {TREAT.filter((k) => (d.inv[k] || 0) > 0).map((k) => <button key={k} className="btn sm sec" disabled={!IRT.canTreat(p)} onClick={() => ask({ product: k, target: `${p.name} · ${p.injury!.matchesLeft} ${L('maç', 'match')}`, ok: () => { const ctx = { product: k, productName: L(...NAMES[k]), player: p.name, left: p.injury!.matchesLeft }; const r = mut((x: G.Save) => D.applyProduct(x, k, p.id)) as D.R; if (r.ok) showResult(treatOk(ctx, r.info.before, r.info.after)); else { const f = failSpec(r.err, ctx); if (f) showResult(f); else notify(errTxt(r.err)); } } })}>{L(...NAMES[k])} ×{d.inv[k]}</button>)}</div></div>)}
      {cfm}
      {buy && <Modal onClose={() => setBuy(false)}><h3 style={{ marginTop: 0 }}>{L('Tedavi paketleri', 'Treatment packs')}</h3>{TREAT.map((k) => <div key={k} className="plist"><ProdIcon id={k} /><div className="sp"><div className="bold">{L(...NAMES[k])}</div><div className="sm mut">{L('Envanterde', 'Owned')}: {d.inv[k] || 0}</div></div><button className="btn sm" disabled={s.diamonds < cfg.prices[k]} onClick={() => { void D.shopTx('buy', k, (tx) => mut((x: G.Save) => D.buyProduct(x, k, tx)) as D.R, D.cfgOf(s).prices[k]).then((r) => notify(r.ok ? L('Satın alındı', 'Purchased') : errTxt(r.err))); }}><Icon name="gem" size={14} /> {cfg.prices[k]}</button></div>)}</Modal>}
    </Page>
  );
}

/** 24: sakatlık dosyası + yoğun tedavi planı (iki doğrulanmış sağlık reklamı). */
function InjDetail({ p }: { p: G.Save['players'][number] }) {
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const c = IC.caseOf(s, p); const [busy, setBusy] = useState(false); if (!c) return null; const cfg = D.cfgOf(s); const lang = getLang() === 'tr' ? 'tr' : 'en';
  const hist = D.disc(s).hist.filter((h: any) => h.pid === p.id).slice(0, 5); const after = IC.planAfter(c.left, c.type);
  const plan = async () => { if (IC.planAfter(c.left, c.type) >= c.left) { notify(errTxt('min_reached')); return; } setBusy(true); try { for (let i = 0; i < 2; i++) { const r = await A.playAd({ cat: 'health', pid: p.id }); if (!r.ok) { toastPush({ cat: 'warning', title: L('REKLAM TAMAMLANMADI', 'AD NOT COMPLETED'), msg: L('Plan uygulanmadı, hak harcanmadı.', 'Plan not applied, nothing spent.'), key: 'ad:plan' }); return; } } const r = mut((x: G.Save) => IC.intensivePlan(x, p.id, { day: (y) => D.rollDay(y), limitHealth: D.cfgOf(x).limits.health, limitTotal: D.cfgOf(x).totalAdsPerDay })) as any; if (r.ok) showResult(treatOk({ player: p.name, productName: L('Yoğun Tedavi Planı', 'Intensive plan') }, r.before, r.after, L('2 reklam hakkı kullanıldı.', '2 ad views used.'))); else { const f = failSpec(r.err, { player: p.name, left: c.left }); if (f) showResult(f); else notify(errTxt(r.err)); } } finally { setBusy(false); } };
  return <div className="sm" style={{ marginTop: 6, borderTop: '1px solid var(--line,#333)', paddingTop: 6 }}>
    <div>{L('Ağırlık', 'Severity')}: <b>{{ light: L('Hafif', 'Light'), medium: L('Orta', 'Medium'), serious: L('Ağır', 'Serious') }[c.severity]}</b> • {L('Normal iyileşme', 'Normal recovery')}: {c.normalLeft} {L('maç', 'match')} (~{IC.daysFor(c.normalLeft)} {L('gün', 'days')}) • {L('Güncel', 'Current')}: <b>{c.left} {L('maç', 'match')}</b> (~{IC.daysFor(c.left)} {L('gün', 'days')})</div>
    <div>{L('Başlangıç', 'Started')}: {L('Sezon', 'Season')} {c.startSeason}, {L('hafta', 'week')} {c.startRound} • {L('Minimum güvenli oyun', 'Min safe play')}: {c.minSafe} {L('maç', 'match')} • {L('Sağlık ekibi etkisi', 'Medical staff')}: %{D.staffHealth(s)}</div>
    <div>{L('Kaçıracağı maçlar', 'Matches missed')}: {c.missed.length ? c.missed.map((m) => `${L('Hafta', 'Wk')} ${m.round}`).join(', ') : '—'} • {L('Dönüş', 'Return')}: {c.returnRound ? `${L('Hafta', 'Wk')} ${c.returnRound} (${dateStr(s, c.returnDay!, lang)})` : L('sezon sonrası', 'after season')}</div>
    <div>{L('Erken dönüşte nüks riski', 'Relapse risk if back early')}: %{c.relapse} <span className="mut">({L('tahmindir, garanti değil', 'estimate, no guarantee')})</span></div>
    {hist.length > 0 && <div className="mut">{L('Disiplin geçmişi', 'Discipline history')}: {hist.map((h: any) => h.msg || ({ ended: L('Ceza bitti', 'Ban ended'), yellowAcc: L('Sarı kart birikimi', 'Yellow accumulation'), secondYellow: L('İkinci sarı', 'Second yellow'), redNormal: L('Kırmızı kart', 'Red card'), redSevere: L('Ağır kırmızı', 'Severe red') } as Record<string, string>)[h.ty] || h.ty).join(' • ')}</div>}
    {c.planEligible && <div style={{ marginTop: 6 }}><button className="btn sm" style={{ minHeight: 44 }} disabled={adPaused('health') || busy || D.todayUse(s) && (D.catUse(s, 'health') + 2 > cfg.limits.health)} onClick={plan}>{adLbl('health', L('Yoğun tedavi planı (2 reklam)', 'Intensive plan (2 ads)'), L('Yoğun tedavi planı (2 hak)', 'Intensive plan (2 uses)'))}: {c.left} → {after} {L('maç', 'match')}</button><div className="mut">{L('Üst üste birikmez; vaka başına bir kez. Ağır sakatlıkta uygulanmaz. Hesap fikstüre göre, garanti değil.', 'Does not stack; once per case. Not for serious injuries. Calculated from fixtures; not guaranteed.')}</div></div>}
    {c.planned && <div className="mut">{L('Yoğun tedavi planı uygulandı.', 'Intensive plan applied.')}</div>}
  </div>;
}

function InjCount({ end, fallback }: { end?: number; fallback: string }) { const [n, setN] = React.useState(Date.now()); React.useEffect(() => { const id = setInterval(() => setN(Date.now()), 1000); return () => clearInterval(id); }, []); return <>{end ? IRT.fmtLeft(end - n) : fallback}</>; }
