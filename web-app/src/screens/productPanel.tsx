import React, { useState } from 'react';
import * as S from '@fi/shared';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import { Icon, Modal } from '../ui/common';
import { L, PROD, GROUPS, ids, errTxt, useCfgSync } from './discipline';
import { ProductArt } from '../ui/productArt';

/** Mağaza ürün listesi ve envanter. cat verilirse yalnız o kategori. Fiyat/etki sunucu/yönetim ayarından (DiscCfg) gelir. */
export function ProductPanel({ mode, cat, only }: { mode: 'store' | 'inv'; cat?: S.ProdCat; only?: S.ProductId[] }) {
  useCfgSync();
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [pick, setPick] = useState<S.ProductId | null>(null);
  const cfg = D.cfgOf(s), d = D.disc(s); const groups = GROUPS.filter(([c]) => (!cat || c === cat) && (!only || ids(c).some((k) => only.includes(k))));
  const run = (f: (x: G.Save) => D.R, ok?: (r: D.R) => string) => { const r = mut((x: G.Save) => f(x)) as D.R; notify(r.ok ? (ok ? ok(r) : 'OK') : errTxt(r.err)); };
  const eff = (k: S.ProductId) => ({ health: `-${cfg.effects[k]} ${L('maç', 'match')}`, energy: `+${cfg.effects[k]} ${L('kondisyon', 'fitness')}`, morale: `+${cfg.effects[k]} ${L('moral', 'morale')} (≤${cfg.moraleProdCap})`, speed: `-${cfg.effects[k]} ${L('saat', 'h')}`, discipline: '' } as any)[S.DISC_PRODUCTS[k].cat];
  return (
    <div>{groups.map(([c, tr, en]) => <div key={c} className="card"><b>{L(tr, en)}</b>
      {ids(c).filter((k) => (!only || only.includes(k)) && (mode === 'inv' || cfg.enabled[k])).map((k) => <div key={k} className="plist" style={{ alignItems: 'center' }}><ProductArt id={k} size={56} /><div className="sp"><div className="bold">{L(PROD[k].tr, PROD[k].en)}</div><div className="sm mut">{L(PROD[k].dtr, PROD[k].den)}</div>
        <div className="sm"><span style={{ color: 'var(--gold)' }}>{eff(k)}</span>{eff(k) ? ' · ' : ''}{L('Adet', 'Owned')}: <b>{d.inv[k] || 0}</b></div></div>
        {mode === 'store' ? <button className="btn sm" disabled={s.diamonds < cfg.prices[k]} onClick={() => run((x) => D.buyProduct(x, k), () => L('Satın alındı', 'Purchased'))}><Icon name="gem" size={14} /> {cfg.prices[k]}</button>
          : <>{k === 'disciplinePack' && (d.inv[k] || 0) > 0 && <button className="btn sm" onClick={() => run((x) => D.openPack(x), () => L('Paket açıldı: 3 Sarı Af + 1 Kırmızı İndirim', 'Pack opened'))}>{L('Aç', 'Open')}</button>}
            {c !== 'discipline' && c !== 'speed' && (d.inv[k] || 0) > 0 && (S.DISC_PRODUCTS[k].target === 'team' ? <button className="btn sm" onClick={() => run((x) => D.applyProduct(x, k), (r) => `${r.info.n} ${L('oyuncu', 'players')}`)}>{L('Kullan', 'Use')}</button> : <button className="btn sm" onClick={() => setPick(k)}>{L('Kullan', 'Use')}</button>)}
            {(c === 'discipline' && k !== 'disciplinePack' && (d.inv[k] || 0) > 0) && <span className="sm mut">{L('Disiplin Merkezi', 'Discipline Center')}</span>}{c === 'speed' && (d.inv[k] || 0) > 0 && <span className="sm mut">{L('Süreçler', 'Processes')}</span>}</>}</div>)}</div>)}
    {mode === 'inv' && <p className="sm mut">{L('Ürünler hesaba bağlıdır; devredilemez, paraya çevrilemez. Uygulamayı kapatsan da kaybolmaz.', 'Items are bound to your account; not transferable or sellable; kept across restarts.')}</p>}
    {pick && <Modal onClose={() => setPick(null)}><h3 style={{ marginTop: 0 }}>{L(PROD[pick].tr, PROD[pick].en)}</h3><p className="sm mut">{L('Oyuncu seç:', 'Choose a player:')}</p>{(S.DISC_PRODUCTS[pick].cat === 'health' ? s.players.filter((p) => p.injury) : s.players.slice().sort((a, b) => (S.DISC_PRODUCTS[pick].cat === 'energy' ? a.fitness - b.fitness : a.morale - b.morale)).slice(0, 12)).map((p) => <button key={p.id} className="trow2" onClick={() => { const k = pick; setPick(null); run((x) => D.applyProduct(x, k, p.id), (r) => `${r.info.before} → ${r.info.after}`); }}><div className="sp"><b>{p.name}</b><div className="sm mut">{p.position} · {S.DISC_PRODUCTS[pick].cat === 'health' ? `${p.injury?.matchesLeft} ${L('maç', 'match')}` : S.DISC_PRODUCTS[pick].cat === 'energy' ? `${L('Kondisyon', 'Fitness')} ${Math.round(p.fitness)}` : `${L('Moral', 'Morale')} ${Math.round(p.morale)}`}</div></div><i>›</i></button>)}</Modal>}</div>
  );
}
