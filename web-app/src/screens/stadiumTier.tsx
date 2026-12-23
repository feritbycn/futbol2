import { usePresent } from '../game/present';
import React, { useEffect, useState } from 'react';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as T from '../game/stadiumTiers';
import { asset, Bar } from '../ui/common';
import { getLang } from '../i18n';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const nf = (n: number) => Math.round(n).toLocaleString('tr-TR');

/** Seviye atlama kutlaması: 3–5 sn, atlanabilir, düşük grafikte sade. Yalnız arayüzdür; maç motorunu/otomatik sezonu durdurmaz. */
function Celebration({ pending, onClose }: { pending: NonNullable<T.Stt['pending']>; onClose: () => void }) {
  const s = useStore((x) => x.save)!; const low = s.settings.reduceMotion || s.settings.quality === 'low'; const [ph, setPh] = useState(0); const [shown, setShown] = useState(0);
  useEffect(() => { const ts = [setTimeout(() => setPh(1), low ? 300 : 900), setTimeout(() => setPh(2), low ? 700 : 1800), setTimeout(() => setPh(3), low ? 1000 : 2600)]; return () => ts.forEach(clearTimeout); }, [low]);
  useEffect(() => { if (ph < 3) return; const f = tierFeatsOf(pending.level); const iv = setInterval(() => setShown((n) => Math.min(f.length, n + 1)), low ? 150 : 450); return () => clearInterval(iv); }, [ph, low, pending.level]);
  const f = tierFeatsOf(pending.level);
  return <div className="stc-ov" role="dialog" aria-label={L('Yeni stadyum açıldı', 'New stadium opened')}>
    <div className="stc-box">
      <div className="stc-imgs"><img className={`stc-old${ph >= 1 ? ' out' : ''}`} src={asset(T.tierImg(pending.level - 1))} alt="" /><img className={`stc-new${ph >= 1 ? ' in' : ''}`} src={asset(T.tierImg(pending.level))} alt="" />{!low && ph >= 1 && <div className="stc-glow" />}</div>
      <div className="stc-side">
      <div className="stc-bar"><Bar v={ph === 0 ? 92 : 100} max={100} /></div>
      {ph >= 2 && <div className="stc-t">{L('YENİ STADYUM AÇILDI!', 'NEW STADIUM OPENED!')}</div>}
      {ph >= 2 && <div className="stc-s"><b>{L('Seviye', 'Level')} {pending.level} — {T.tierName(pending.level)}</b><br />{L('Kapasite', 'Capacity')}: {nf(pending.from)} → <b className="gold">{nf(pending.cap)}</b></div>}
      {ph >= 3 && <ul className="stc-f">{f.slice(0, shown).map((x) => <li key={x}>✓ {x}</li>)}</ul>}
      <div className="row2" style={{ gap: 8, marginTop: 10 }}><button className="btn" style={{ minHeight: 44, flex: 1 }} onClick={onClose}>{L('Stadyumumu İncele', 'View my stadium')}</button><button className="btn sec" style={{ minHeight: 44, flex: 1 }} onClick={onClose}>{ph < 3 ? L('Atla', 'Skip') : L('Devam Et', 'Continue')}</button></div>
      </div>
    </div></div>;
}
const tierFeatsOf = (lvl: number) => T.tierFeats(lvl);

export function TierPanel() {
  const s = useStore((x) => x.save)!; const mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify);
  const v = T.tierView(s); const pending = (s as any).stt?.pending as T.Stt['pending'];
  const [busy, setBusy] = useState(false);
  const up = () => { if (busy) return; setBusy(true); const req = T.newReq(); const r = mut((x: G.Save) => T.upgradeTier(x, req)) as T.UpRes | undefined; setTimeout(() => setBusy(false), 250);
    if (!r) return; if (!r.ok) { notify(r.err === 'no_gold' ? L('Yeterli elmas yok.', 'Not enough diamonds.') : r.err === 'max' ? L('Stadyum azami kapasitede.', 'Stadium at max capacity.') : L('İşlem başarısız.', 'Failed.')); return; } if (!r.levelUp) notify(`+${nf(r.gain)} ${L('kapasite', 'capacity')}`); };
  const close = () => mut((x: G.Save) => { T.takePending(x); });
  const nextImg = v.nextLevel ? T.tierImg(v.nextLevel) : null;
  return <>
    {pending && <Celebration pending={pending} onClose={close} />}
    <div className="card stt-card">
      <img src={asset(v.img)} className="stt-img" alt={v.name} />
      <div className="row" style={{ marginTop: 8 }}><b>{v.name}</b><span className="sp" /><span className="tag">{L('Seviye', 'Level')} {v.level}/6</span></div>
      <div className="grid2 sm" style={{ margin: '8px 0' }}>
        <div>{L('Kapasite', 'Capacity')}<br /><b className="gold">{nf(v.cap)}</b></div><div>{L('Toplam geliştirme', 'Total upgrades')}<br /><b>{nf(v.total)}</b></div>
        <div>{L('Modernlik', 'Modernity')}<br /><b>{v.modern}</b></div><div>{L('Taraftar memnuniyeti', 'Fan satisfaction')}<br /><b>%{v.sat}</b></div>
        <div>{L('Doluluk', 'Occupancy')}<br /><b>%{v.occ}</b></div><div>{L('Taraftar', 'Fans')}<br /><b>{nf(v.fans)}</b></div>
      </div>
      {!v.post ? <><div className="sm">{L('Geliştirme', 'Upgrade')} {v.step}/{v.need} — {L('İlerleme', 'Progress')} %{v.pct}</div><Bar v={v.pct} max={100} /></> : <div className="sm">{L('Azami seviye: geliştirmeler sürüyor', 'Max level: upgrades continue')} · {L('Toplam', 'Total')} {nf(v.total)}</div>}
      <p className="sm mut" style={{ margin: '6px 0' }}>{L('Sonraki geliştirme', 'Next upgrade')}: +{nf(v.nextGain)} {L('kapasite', 'capacity')} · {L('memnuniyet', 'satisfaction')} +{v.satNext} · <b>{v.cost} {L('Elmas', 'Diamonds')}</b> ({L('Bakiye', 'Balance')}: {nf(v.gold)})</p>
      <button className="btn full" style={{ minHeight: 48 }} disabled={busy || v.maxed || !v.canBuy} onClick={up}>{v.maxed ? L('AZAMİ KAPASİTE', 'MAX CAPACITY') : v.canBuy ? `${L('STADYUMU GELİŞTİR', 'UPGRADE STADIUM')} · ${v.cost} ${L('Elmas', 'Diamonds')}` : `${L('Elmas yetersiz', 'Not enough diamonds')} (${v.cost})`}</button>
    </div>
    {nextImg && v.nextLevel && <div className="card stt-next">
      <div className="stt-lockwrap"><img src={asset(nextImg)} className="stt-img stt-dim" alt="" /><span className="stt-lock" aria-hidden="true">🔒</span></div>
      <div className="row" style={{ marginTop: 8 }}><b>{L('Sonraki Stadyum', 'Next Stadium')}: {T.tierName(v.nextLevel)}</b></div>
      <p className="sm" style={{ margin: '4px 0' }}>{L('Hedef kapasite', 'Target capacity')}: <b className="gold">{nf(v.nextCapTarget || 0)}</b> · {L('Kalan geliştirme', 'Upgrades left')}: {v.remainUpgrades} · %{v.pct}</p>
      <p className="sm mut" style={{ margin: '2px 0' }}>{L('Tahmini kalan elmas', 'Estimated diamonds left')}: ~{nf(v.remainGold)}</p>
      <ul className="stc-f sm">{v.nextFeats.map((x) => <li key={x}>• {x}</li>)}</ul>
    </div>}
  </>;
}

/** Başka ekranda iken kompakt bildirim: küçük görsel + metin; dokununca stadyum ekranı (tam kutlama orada). Canlı maçta gösterilmez. */
export function TierBanner() {
  const s = useStore((x) => x.save); const screen = useStore((x) => x.screen); const go = useStore((x) => x.go);
  const p = (s as any)?.stt?.pending as T.Stt['pending']; const busy = usePresent((x) => !!x.cur); if (!p || busy || screen === 'stadium' || screen === 'live') return null;
  return <button className="stt-banner" onClick={() => go('stadium')}><img src={asset(T.tierImg(p.level))} alt="" /><span><b>{L('Yeni stadyum açıldı!', 'New stadium opened!')}</b><br /><small>{T.tierName(p.level)} · {nf(p.cap)}</small></span></button>;
}
