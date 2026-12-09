import React, { useEffect, useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import { Icon, Modal, PlayerCard } from '../ui/common';
import { Page } from './main';
import { ProdIcon, useCfgSync } from './discipline';
import { useConfirm } from './productPanel';
import { dateStr } from '../game/calendar';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const INJ: Record<string, [string, string]> = { muscle: ['Kas sakatlığı', 'Muscle'], fatigue: ['Yorgunluk', 'Fatigue'], ankle: ['Ayak bileği', 'Ankle'], knee: ['Diz', 'Knee'], contact: ['Darbe', 'Contact'], long: ['Uzun süreli', 'Long-term'] };
const TREAT: S.ProductId[] = ['treatBasic', 'treatAdv', 'treatPro'];
const NAMES: Record<string, [string, string]> = { treatBasic: ['Temel Tedavi', 'Basic'], treatAdv: ['Gelişmiş Tedavi', 'Advanced'], treatPro: ['Profesyonel Sağlık', 'Pro'] };

export function HealthCenter() {
  useCfgSync(); const [cfm, ask] = useConfirm();
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [ad, setAd] = useState<number | null>(null); const [buy, setBuy] = useState(false);
  const cfg = D.cfgOf(s), d = D.disc(s), inj = s.players.filter((p) => p.injury); const [days, setDays] = useState<number[]>([]); useEffect(() => { void D.upcomingOfficialDays(s).then(setDays); }, [s.round, s.season, inj.map((p) => p.id + p.injury!.matchesLeft).join()]);
  const mine = s.fixtures.filter((f) => !f.played && f.round >= s.round && (f.home === G.MY_ID || f.away === G.MY_ID)).sort((a, b) => a.round - b.round);
  const used = D.catUse(s, 'health'), pct = cfg.reward.healthPct + D.staffHealth(s);
  const watch = async (pid: string) => { const sv = await D.serverAdStart({ cat: 'health', pid }); if (!sv.ok) return notify(String(sv.err)); let n = 5; setAd(n); const iv = setInterval(() => { n--; setAd(n); if (n <= 0) { clearInterval(iv); setAd(null); D.serverAdCommit(sv.nonce).then((cm) => { if (!cm.ok) return notify(String(cm.err)); const r = mut((x: G.Save) => D.rewardAd(x, 'health', pid)) as D.R; notify(r.ok ? `${r.info.before} → ${r.info.after}` : String(r.err)); }); } }, 1000); };
  return (
    <Page title={L('Sağlık Merkezi', 'Health Center')} back>
      <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><b>{L('Sakat futbolcu', 'Injured')}: {inj.length}</b><span className="sm mut">{L('Tedavi reklamı', 'Treatment ads')} {used}/{cfg.limits.health}</span></div>
        <div className="sm mut">{L(`Reklam başına kalan sürenin yaklaşık %${pct}'i azalır (en az 1 maç). Doktor ${s.staff.doctor || 0}, fizyoterapist ${s.staff.physio || 0}. Reklamsız da iyileşirsin.`, `Each ad cuts about ${pct}% of the remaining time (min 1 match). Doctor ${s.staff.doctor || 0}, physio ${s.staff.physio || 0}. Ads are optional.`)}</div>
        <button className="btn sm sec" style={{ marginTop: 6 }} onClick={() => setBuy(true)}><Icon name="gem" size={14} /> {L('Tedavi paketleri', 'Treatment packs')}</button></div>
      {inj.length === 0 && <div className="card center"><p>{L('Sakat oyuncun yok.', 'No injured players.')}</p></div>}
      {inj.map((p) => <div key={p.id} className="card"><div className="row" style={{ gap: 8 }}><PlayerCard p={p} small width={58} hideStatus /><div className="sp"><b>{p.name}</b><div className="sm mut">{p.position} · OVR {p.ovr} · {L(...(INJ[p.injury!.type] || [p.injury!.type, p.injury!.type]))}</div><div className="sm">{L('Kalan iyileşme', 'Recovery left')}: <b>{p.injury!.matchesLeft} {L('maç', 'match')}</b></div><div className="sm" style={{ color: 'var(--green)' }}>{L('Tahmini dönüş', 'Expected return')}: {(() => { const rd = D.returnDayFrom(days, p.injury!.matchesLeft); return rd === null ? L('Sezon sonrası', 'After season') : dateStr(s, rd, getLang() === 'tr' ? 'tr' : 'en'); })()}</div></div></div>
        <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}><button className="btn sm" disabled={used >= cfg.limits.health} onClick={() => watch(p.id)}><Icon name="ads" size={14} /> {L('Reklamla tedavi', 'Treat with ad')}</button>
          {TREAT.filter((k) => (d.inv[k] || 0) > 0).map((k) => <button key={k} className="btn sm sec" onClick={() => ask({ product: k, target: `${p.name} · ${p.injury!.matchesLeft} ${L('maç', 'match')}`, ok: () => { const r = mut((x: G.Save) => D.applyProduct(x, k, p.id)) as D.R; notify(r.ok ? `${r.info.before} → ${r.info.after}` : String(r.err)); } })}>{L(...NAMES[k])} ×{d.inv[k]}</button>)}</div></div>)}
      {cfm}
      {ad !== null && <Modal onClose={() => undefined}><h3 style={{ marginTop: 0 }}>{L('TEST reklamı', 'TEST ad')}</h3><div className="big center">{ad}</div></Modal>}
      {buy && <Modal onClose={() => setBuy(false)}><h3 style={{ marginTop: 0 }}>{L('Tedavi paketleri', 'Treatment packs')}</h3>{TREAT.map((k) => <div key={k} className="plist"><ProdIcon id={k} /><div className="sp"><div className="bold">{L(...NAMES[k])}</div><div className="sm mut">{L('Envanterde', 'Owned')}: {d.inv[k] || 0}</div></div><button className="btn sm" disabled={s.diamonds < cfg.prices[k]} onClick={() => { void D.shopTx('buy', k, (tx) => mut((x: G.Save) => D.buyProduct(x, k, tx)) as D.R, D.cfgOf(s).prices[k]).then((r) => notify(r.ok ? L('Satın alındı', 'Purchased') : String(r.err))); }}><Icon name="gem" size={14} /> {cfg.prices[k]}</button></div>)}</Modal>}
    </Page>
  );
}
