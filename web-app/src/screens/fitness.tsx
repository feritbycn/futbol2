import { adPaused, adLbl } from '../game/adPause';
import { AdPauseNote } from '../ui/AdPauseNote';
import React, { useState } from 'react';
import * as S from '@fi/shared';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import { showResult } from '../game/resultMgr';
import { productApplied, meterOk } from '../game/resultSpecs';
import * as Lk from '../game/locker';
import { Icon, Modal, PlayerCard } from '../ui/common';
import { Page } from './main';
import { PROD, ProdIcon, useCfgSync, errTxt } from './discipline';
import { useAdWatch } from './adFlow';
import { useConfirm } from './productPanel';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const EN: S.ProductId[] = ['energySmall', 'energyMid', 'energyTeam'], MO: S.ProductId[] = ['moraleIndiv', 'moraleTeam', 'moraleMeeting'];
const REASON: Record<string, [string, string]> = { wage: ['Maaş memnuniyetsiz', 'Unhappy with wage'], bench: ['Süre alamıyor', 'No playing time'], play: ['Az süre', 'Little playing time'], morale: ['Moral düşük', 'Low morale'], ok: ['Sorun yok', 'No issue'] };
/** Kondisyon ve Motivasyon: reklam (+10 kondisyon 3/gün, +5 moral 2/gün, oyuncu başına 1), enerji/motivasyon ürünleri. Tavan ve temel sorun kuralları game/discipline.ts'tedir. */
export function FitnessCenter() {
  useCfgSync(); const [cfm, ask] = useConfirm();
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [pick, setPick] = useState<string | null>(null); const [shop, setShop] = useState<'energy' | 'morale' | null>(null); 
  const cfg = D.cfgOf(s), d = D.disc(s);
  const p = pick ? s.players.find((x) => x.id === pick) : null; const list = s.players.slice().sort((a, b) => a.fitness - b.fitness);
  const adw = useAdWatch(); const watch = (cat: 'fitness' | 'morale', pid: string) => void adw({ cat, pid }, (r) => { const sp = meterOk({ player: s.players.find((x) => x.id === pid)?.name, productName: L('Reklam ödülü', 'Ad reward') }, cat, r.info.before, r.info.after); return { ...sp, spent: { text: L('1 reklam hakkı kullanıldı.', '1 ad view used.'), tone: 'info' as const } }; });
  const use = (k: S.ProductId, pid?: string) => {
    const pl = pid ? s.players.find((x) => x.id === pid) : undefined; const val = cfg.effects[k], cat = S.DISC_PRODUCTS[k].cat;
    const prev = pl ? (cat === 'energy' ? `${Math.round(pl.fitness)} → ${Math.min(100, Math.round(pl.fitness) + val)}` : `${Math.round(pl.morale)} → ${Math.max(Math.round(pl.morale), Math.min(D.moraleLimit(s, pl), Math.round(pl.morale) + val))}`) : L('Uygun kadrodaki oyuncular', 'Eligible squad');
    ask({ product: k, target: pl?.name, detail: prev, ok: () => { void D.shopTx('use', k, (tx) => mut((x: G.Save) => D.applyProduct(x, k, pid, tx)) as D.R).then((r) => { const sp = productApplied(k, L(PROD[k].tr, PROD[k].en), pl, r); if (sp) showResult(sp); else notify(r.ok ? (pid ? `${r.info.before} → ${r.info.after}` : `${r.info.n} ${L('oyuncu', 'players')}`) : errTxt(r.err)); }); } });
  };
  const buy = (k: S.ProductId) => void D.shopTx('buy', k, (tx) => mut((x: G.Save) => D.buyProduct(x, k, tx)) as D.R, D.cfgOf(s).prices[k]).then((r) => notify(r.ok ? L('Satın alındı', 'Purchased') : errTxt(r.err)));
  return (
    <Page title={L('Kondisyon ve Motivasyon', 'Fitness & Motivation')} back>
      <div className="card"><AdPauseNote k="fitness" /><div className="row" style={{ justifyContent: 'space-between' }}><b>{L('Enerji reklamı', 'Energy ad')}</b><span className="sm mut">+{cfg.reward.fitness} {L('puan', 'pts')} · {D.catUse(s, 'fitness')}/{cfg.limits.fitness}</span></div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 6 }}><b>{L('Moral reklamı', 'Morale ad')}</b><span className="sm mut">+{cfg.reward.morale} {L('puan', 'pts')} · {D.catUse(s, 'morale')}/{cfg.limits.morale}</span></div>
        <div className="sm mut" style={{ marginTop: 6 }}>{L(`Oyuncu başına günde 1; toplam ${cfg.totalAdsPerDay} reklam ortak. Kondisyon 100'ü geçmez, moral ürünle/reklamla en fazla ${cfg.moraleProdCap}. Maaş, süre veya söz sorunu olan oyuncuda en fazla ${Lk.CORE_MORALE_CAP}. Maç sırasında kullanılamaz.`, `One per player per day; ${cfg.totalAdsPerDay} ads shared. Fitness never exceeds 100; morale caps at ${cfg.moraleProdCap} (${Lk.CORE_MORALE_CAP} with a wage/playing-time/promise issue). Not during a match.`)}</div></div>
      <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><b>{L('Enerji ürünleri', 'Energy items')}</b><button className="btn sm sec" onClick={() => setShop('energy')}><Icon name="gem" size={14} /> {EN.map((k) => cfg.prices[k]).join(' / ')}</button></div>
        <div className="sm mut">{EN.map((k) => `${L(PROD[k].tr, PROD[k].en)} ×${d.inv[k] || 0}`).join(' · ')}</div>
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}><b>{L('Motivasyon ürünleri', 'Motivation items')}</b><button className="btn sm sec" onClick={() => setShop('morale')}><Icon name="gem" size={14} /> {MO.map((k) => cfg.prices[k]).join(' / ')}</button></div>
        <div className="sm mut">{MO.map((k) => `${L(PROD[k].tr, PROD[k].en)} ×${d.inv[k] || 0}`).join(' · ')}</div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>{[...EN, ...MO].filter((k) => S.DISC_PRODUCTS[k].target === 'team' && (d.inv[k] || 0) > 0).map((k) => <button key={k} className="btn sm" onClick={() => use(k)}>{L(PROD[k].tr, PROD[k].en)} ×{d.inv[k]}</button>)}</div></div>
      <div className="card"><b>{L('Futbolcu seç', 'Choose a player')}</b>{list.map((x) => { const r = Lk.reasonOf(s, x); return <button key={x.id} className="trow2" onClick={() => setPick(x.id)}><PlayerCard p={x} small width={44} hideStatus /><div className="sp"><b>{x.name}</b><div className="sm mut">{x.position} · {L('Kondisyon', 'Fitness')} {Math.round(x.fitness)} · {L('Moral', 'Morale')} {Math.round(x.morale)}</div>{r !== 'ok' && <div className="sm" style={{ color: 'var(--gold)' }}>{L(...REASON[r])}</div>}</div></button>; })}</div>
      {p && <Modal onClose={() => setPick(null)}><h3 style={{ marginTop: 0 }}>{p.name}</h3><div className="sm">{L('Kondisyon', 'Fitness')}: <b>{Math.round(p.fitness)}</b> · {L('Moral', 'Morale')}: <b>{Math.round(p.morale)}</b> · {L(...REASON[Lk.reasonOf(s, p)])}</div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 10 }}><button className="btn sm" disabled={adPaused('fitness') || p.fitness >= 100} onClick={() => { setPick(null); void watch('fitness', p.id); }}><Icon name="ads" size={14} /> {adLbl('fitness', L('Enerji reklamı', 'Energy ad'), L('Ücretsiz enerji', 'Free energy'))}</button><button className="btn sm" disabled={adPaused('morale') || p.morale >= cfg.moraleProdCap} onClick={() => { setPick(null); void watch('morale', p.id); }}><Icon name="ads" size={14} /> {adLbl('morale', L('Moral reklamı', 'Morale ad'), L('Ücretsiz moral', 'Free morale'))}</button></div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>{[...EN, ...MO].filter((k) => S.DISC_PRODUCTS[k].target === 'player' && (d.inv[k] || 0) > 0).map((k) => <button key={k} className="btn sm sec" onClick={() => { setPick(null); use(k, p.id); }}>{L(PROD[k].tr, PROD[k].en)} ×{d.inv[k]}</button>)}</div></Modal>}
      {shop && <Modal onClose={() => setShop(null)}><h3 style={{ marginTop: 0 }}>{shop === 'energy' ? L('Enerji ürünleri', 'Energy items') : L('Motivasyon ürünleri', 'Motivation items')}</h3>{(shop === 'energy' ? EN : MO).map((k) => <div key={k} className="plist"><ProdIcon id={k} /><div className="sp"><div className="bold">{L(PROD[k].tr, PROD[k].en)}</div><div className="sm mut">{L(PROD[k].dtr, PROD[k].den)} · {L('Envanterde', 'Owned')}: {d.inv[k] || 0}</div></div><button className="btn sm" disabled={s.diamonds < cfg.prices[k]} onClick={() => buy(k)}><Icon name="gem" size={14} /> {cfg.prices[k]}</button></div>)}</Modal>}
      {cfm}
    </Page>
  );
}
