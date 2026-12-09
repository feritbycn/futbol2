import React, { useEffect, useState } from 'react';
import * as S from '@fi/shared';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as D from '../game/discipline';
import { Icon, Modal } from '../ui/common';
import { L, PROD, GROUPS, ids, errTxt, useCfgSync } from './discipline';
import { ProductArt } from '../ui/productArt';
import * as C from '../game/club';
import { t } from '../i18n';

/** Ürün kullanımı onayı: ürün, hedef ve etki gösterilir; Onayla'ya basılmadan envanterden düşmez. */
export function useConfirm(): [React.ReactNode, (o: { product: S.ProductId; target?: string; detail?: string; ok: () => void }) => void] {
  const [c, setC] = useState<{ product: S.ProductId; target?: string; detail?: string; ok: () => void } | null>(null);
  const node = c ? <Modal onClose={() => setC(null)}><h3 style={{ marginTop: 0 }}>{L(PROD[c.product].tr, PROD[c.product].en)}</h3>{c.target && <p className="sm"><b>{c.target}</b></p>}<p className="sm">{L(PROD[c.product].dtr, PROD[c.product].den)}</p>{c.detail && <p className="sm" style={{ color: 'var(--gold)' }}>{c.detail}</p>}<p className="sm">{L('Bu ürünü kullanmak istediğine emin misin?', 'Are you sure you want to use this item?')}</p><div className="row" style={{ gap: 8 }}><button className="btn sec" onClick={() => setC(null)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" onClick={() => { const f = c.ok; setC(null); f(); }}>{L('Onayla ve Kullan', 'Confirm & Use')}</button></div></Modal> : null;
  return [node, setC];
}
/** Mağaza ürün listesi ve envanter. cat verilirse yalnız o kategori. Fiyat/etki sunucu/yönetim ayarından (DiscCfg) gelir. */
export function ProductPanel({ mode, cat, only }: { mode: 'store' | 'inv'; cat?: S.ProdCat; only?: S.ProductId[] }) {
  useCfgSync(); useEffect(() => { if (mode === 'inv') void D.syncInventory().catch(() => false); }, [mode]); const [cfm, ask] = useConfirm();
  const s = useStore((x) => x.save as G.Save), mut = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const [pick, setPick] = useState<S.ProductId | null>(null);
  const cfg = D.cfgOf(s), d = D.disc(s); const groups = GROUPS.filter(([c]) => (!cat || c === cat) && (!only || ids(c).some((k) => only.includes(k))));
  const [busy, setBusy] = useState(false); // çift tıklama: işlem bitmeden ikinci istek gönderilmez (ayrıca her işlem benzersiz tx ID taşır)
  const run = (f: (x: G.Save, tx: string) => D.R, ok?: (r: D.R) => string, kind: 'buy' | 'use' | 'pack' = 'use', product: S.ProductId = 'yellowPardon') => { if (busy) return; setBusy(true); void D.shopTx(kind, product, (tx) => mut((x: G.Save) => f(x, tx)) as D.R, kind === 'buy' ? cfg.prices[product] : undefined).then((r) => { notify(r.ok ? (ok ? ok(r) : 'OK') : errTxt(r.err)); }).finally(() => setBusy(false)); };
  const eff = (k: S.ProductId) => ({ health: `-${cfg.effects[k]} ${L('maç', 'match')}`, energy: `+${cfg.effects[k]} ${L('kondisyon', 'fitness')}`, morale: `+${cfg.effects[k]} ${L('moral', 'morale')} (≤${cfg.moraleProdCap})`, speed: `-${cfg.effects[k]} ${L('saat', 'h')}`, discipline: '', training: `+${cfg.effects[k]}%`, scout: `+${cfg.effects[k]} ${L('rapor', 'report')}` } as any)[S.DISC_PRODUCTS[k].cat];
  return (
    <div>{groups.map(([c, tr, en]) => <div key={c} className="card"><b>{L(tr, en)}</b>
      {ids(c).filter((k) => (!only || only.includes(k)) && (mode === 'inv' || cfg.enabled[k])).map((k) => <div key={k} className="plist" style={{ alignItems: 'center' }}><ProductArt id={k} size={56} /><div className="sp"><div className="bold">{L(PROD[k].tr, PROD[k].en)}</div><div className="sm mut">{L(PROD[k].dtr, PROD[k].den)}</div>
        <div className="sm"><span style={{ color: 'var(--gold)' }}>{eff(k)}</span>{eff(k) ? ' · ' : ''}{L('Adet', 'Owned')}: <b>{d.inv[k] || 0}</b></div></div>
        {mode === 'store' ? <button className="btn sm" disabled={s.diamonds < cfg.prices[k]} onClick={() => run((x, tx) => D.buyProduct(x, k, tx), () => L('Satın alındı', 'Purchased'), 'buy', k)}><Icon name="gem" size={14} /> {cfg.prices[k]}</button>
          : <>{k === 'disciplinePack' && (d.inv[k] || 0) > 0 && <button className="btn sm" onClick={() => run((x, tx) => D.openPack(x, tx), () => L('Paket açıldı: 3 Sarı Af + 1 Kırmızı İndirim', 'Pack opened'), 'pack', k)}>{L('Aç', 'Open')}</button>}
            {c !== 'discipline' && c !== 'speed' && c !== 'training' && c !== 'scout' && (d.inv[k] || 0) > 0 && (S.DISC_PRODUCTS[k].target === 'team' ? <button className="btn sm" onClick={() => ask({ product: k, target: L('Uygun kadrodaki tüm oyuncular', 'All eligible players'), ok: () => run((x, tx) => D.applyProduct(x, k, undefined, tx), (r) => `${r.info.n} ${L('oyuncu', 'players')}`, 'use', k) })}>{L('Kullan', 'Use')}</button> : <button className="btn sm" onClick={() => setPick(k)}>{L('Kullan', 'Use')}</button>)}
            {(c === 'discipline' && k !== 'disciplinePack' && (d.inv[k] || 0) > 0) && <span className="sm mut">{L('Disiplin Merkezi', 'Discipline Center')}</span>}{(c === 'speed' || c === 'training' || c === 'scout') && (d.inv[k] || 0) > 0 && <span className="sm mut">{L('Süreçler', 'Processes')}</span>}</>}</div>)}</div>)}
    {mode === 'inv' && !cat && !only && (() => { const own: string[] = ((C.ensureEco(s) as any).skx?.owned || []) as string[]; return <div className="card"><b>{L('Kozmetik ürünler', 'Cosmetics')}</b>{own.length === 0 ? <div className="sm mut">{L('Henüz yok. SkorX mağazasından alabilirsin.', 'None yet. Get them in the SkorX store.')}</div> : own.map((id) => <div key={id} className="sm">{t(`skx.cos.${id}`) !== `skx.cos.${id}` ? t(`skx.cos.${id}`) : id}</div>)}<div className="sm mut">{L('Kozmetikler her iki modda geçerlidir, sportif avantaj vermez.', 'Cosmetics work in both modes and give no sporting advantage.')}</div></div>; })()}
    {mode === 'inv' && !cat && !only && <InvHistory />}
    {mode === 'inv' && <p className="sm mut">{L('Ürünler hesaba bağlıdır; devredilemez, paraya çevrilemez. Uygulamayı kapatsan da kaybolmaz.', 'Items are bound to your account; not transferable or sellable; kept across restarts.')}</p>}
    {cfm}
    {pick && <Modal onClose={() => setPick(null)}><h3 style={{ marginTop: 0 }}>{L(PROD[pick].tr, PROD[pick].en)}</h3><p className="sm mut">{L('Oyuncu seç:', 'Choose a player:')}</p>{(S.DISC_PRODUCTS[pick].cat === 'health' ? s.players.filter((p) => p.injury) : s.players.slice().sort((a, b) => (S.DISC_PRODUCTS[pick].cat === 'energy' ? a.fitness - b.fitness : a.morale - b.morale)).slice(0, 12)).map((p) => <button key={p.id} className="trow2" onClick={() => { const k = pick; setPick(null); ask({ product: k, target: p.name, ok: () => run((x, tx) => D.applyProduct(x, k, p.id, tx), (r) => `${r.info.before} → ${r.info.after}`, 'use', k) }); }}><div className="sp"><b>{p.name}</b><div className="sm mut">{p.position} · {S.DISC_PRODUCTS[pick].cat === 'health' ? `${p.injury?.matchesLeft} ${L('maç', 'match')}` : S.DISC_PRODUCTS[pick].cat === 'energy' ? `${L('Kondisyon', 'Fitness')} ${Math.round(p.fitness)}` : `${L('Moral', 'Morale')} ${Math.round(p.morale)}`}</div></div><i>›</i></button>)}</Modal>}</div>
  );
}

/** İşlem geçmişi: sunucu kalıcı kaydı sayfa sayfa (80 kayıt sınırı yok); işlem no, tarih, ürün, hedef, önce→sonra. Çevrimdışıysa yerel son kayıtlar. */
export function InvHistory() {
  const [items, setItems] = useState<any[]>([]); const [next, setNext] = useState<number | null>(null); const [total, setTotal] = useState(0); const [local, setLocal] = useState(false); const [busy, setBusy] = useState(false);
  const load = (before?: number) => { setBusy(true); void D.loadHistory(before).then((r) => { setItems((x) => (before ? [...x, ...r.items] : r.items)); setNext(r.next); setTotal(r.total); setLocal(r.local); }).finally(() => setBusy(false)); };
  useEffect(() => { load(); }, []);
  const ty = (x: string) => ({ buy: L('Satın alma', 'Purchase'), use: L('Kullanım', 'Use'), pack: L('Paket açma', 'Pack'), cancel: L('İptal/iade', 'Cancelled'), migrate: L('Devir', 'Migrated'), offline: L('Çevrimdışı alım', 'Offline buy') } as any)[x] || x;
  return <div className="card"><b>{L('İşlem geçmişi', 'History')}</b> <span className="sm mut">({total}){local ? ` · ${L('yerel', 'local')}` : ''}</span>
    {items.length === 0 && !busy && <p className="sm mut">{L('Kayıt yok.', 'No records.')}</p>}
    {items.map((h) => <div key={h.n} className="sm" style={{ padding: '4px 0', borderBottom: '1px solid #ffffff14' }}><b>#{h.n}</b> · {new Date(h.t).toLocaleString()} · {ty(h.ty)} · {PROD[h.product as S.ProductId] ? L(PROD[h.product as S.ProductId].tr, PROD[h.product as S.ProductId].en) : h.product}{h.target ? ` · ${h.target}` : ''}{h.before !== undefined && h.after !== undefined ? ` (${h.before}→${h.after})` : ''}{h.price ? ` · ${h.price} ${L('elmas', 'gems')}` : ''} · <span className="mut">{h.verified ? L('sunucu doğrulamalı', 'verified') : L('doğrulanmamış', 'unverified')}</span></div>)}
    {next && <button className="btn sm" disabled={busy} onClick={() => load(next)}>{L('Daha fazla', 'Load more')}</button>}</div>;
}
