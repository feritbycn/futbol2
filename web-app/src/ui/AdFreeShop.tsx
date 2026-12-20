// V4.3.154 — Market > Reklam Kaldırma. Üç tek seferlik paket (abonelik/otomatik yenileme YOK); fiyatlar YALNIZ Google Play'den gelir.
// Yalnız ZORUNLU geçiş reklamı kalkar; ödüllü reklamlar ve ödülleri aynen sürer. Hak sunucuda hesaba bağlıdır.
import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import { getSess } from '../game/online';
import * as PB from '../game/playBilling';
import { askConfirm } from './confirmBox';
import { loadCfg, type PubCfg, type AdxEnt } from '../game/adInter';
import { buyAdFree, restoreAdFree, myEnt, fmtLeft, ADFREE_PRODUCTS, type AdFreeErr } from '../game/adFreeClient';
import emblem from './mkimg/reklamsiz.webp';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const NAME: Record<string, [string, string]> = { adfree_30d: ['30 Günlük', '30 Days'], adfree_90d: ['90 Günlük', '90 Days'], adfree_permanent: ['Kalıcı', 'Permanent'] };
const DUR: Record<string, [string, string]> = { adfree_30d: ['30 gün', '30 days'], adfree_90d: ['90 gün', '90 days'], adfree_permanent: ['Süresiz', 'Lifetime'] };
const KEEP: [string, string][] = [['Reklamla futbolcu kazanma', 'Ad-reward players'], ['Reklamla futbolcu paketi açma', 'Ad-reward player packs'], ['Reklamla altın kazanma', 'Ad-reward Altın'], ['Reklamla elmas kazanma', 'Ad-reward Diamonds'], ['Reklamla futbolcu kiralama', 'Ad-reward player rental'], ['Reklamla sakatlık tedavisi', 'Ad-reward injury treatment'], ['Reklamla ceza azaltma', 'Ad-reward suspension cut'], ['Reklamla antrenman hızlandırma', 'Ad-reward training speed-up'], ['Reklamla gözlemci süresi azaltma', 'Ad-reward scout time cut'], ['Reklamla maç bekleme süresini azaltma', 'Ad-reward match wait cut']];
const ERR: Record<AdFreeErr, [string, string]> = {
  unavailable: ['Google Play Faturalandırma şu an hazır değil.', 'Google Play Billing is not ready.'], cancelled: ['Satın alma iptal edildi.', 'Purchase cancelled.'], pending: ['Ödeme beklemede; onaylanınca hakkın tanımlanacak.', 'Payment pending; your benefit will be applied once confirmed.'],
  offline: ['Bağlantı yok. Ödeme alındıysa bağlanınca "Satın alımları geri yükle"ye bas.', 'Offline. If you were charged, tap "Restore purchases" when online.'], login: ['Satın almak için önce hesabına giriş yap / Google hesabını bağla.', 'Sign in / link your Google account first.'],
  already_permanent: ['Kalıcı reklam kaldırma zaten aktif.', 'Permanent ad removal is already active.'], not_for_sale: ['Bu paket şu an satışta değil.', 'This pack is not on sale right now.'],
  retry: ['Doğrulama tamamlanamadı. Birazdan "Satın alımları geri yükle"ye bas; ücret tekrar alınmaz.', 'Verification not completed. Tap "Restore purchases" shortly; you will not be charged again.'], failed: ['Satın alma tamamlanamadı.', 'Purchase could not be completed.'],
};
const Tick = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="11" fill="#1f9d57" /><path d="M7 12.5l3.2 3.2L17 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Cross = () => <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="11" fill="#d93025" /><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>;
const fmtDate = (t: number) => new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function AdFreeShop() {
  const notify = useStore((x) => x.notify); const [pr, setPr] = useState<Record<string, PB.PlayPrice> | null>(null); const [cfg, setCfg] = useState<PubCfg | null>(null);
  const [ent, setEnt] = useState<{ e: AdxEnt; at: number; srv: number } | null>(null); const [busy, setBusy] = useState<string | null>(null); const [, tick] = useState(0);
  const refresh = async () => { const m = await myEnt(); if (m) setEnt({ e: m.ent, at: Date.now(), srv: m.serverNow }); };
  useEffect(() => { let live = true; void PB.prices(ADFREE_PRODUCTS.map((p) => p.sku)).then((r) => { if (live) setPr(r); }); void loadCfg().then((c) => { if (live) setCfg(c); }); void refresh(); const t = setInterval(() => tick((n) => n + 1), 30_000); return () => { live = false; clearInterval(t); }; }, []);
  const can = !!pr && PB.available(); const perm = !!ent?.e.permanent;
  // Kalan süre, sunucudan alınan değere göre; telefon saati değil, geçen süre (monoton fark) eklenir.
  const left = ent && !perm && ent.e.until > 0 ? Math.max(0, ent.e.until - (ent.srv + (Date.now() - ent.at))) : 0; const active = perm || left > 0;
  const done = (r: any) => { if (r.ok) { setEnt({ e: r.ent, at: Date.now(), srv: r.serverNow }); notify(L('Reklam kaldırma hesabına tanımlandı', 'Ad removal added to your account')); } else notify(L(ERR[r.err as AdFreeErr][0], ERR[r.err as AdFreeErr][1])); };
  const buy = async (sku: string) => {
    if (busy) return; if (cfg && cfg.sale[sku] === false) return notify(L(ERR.not_for_sale[0], ERR.not_for_sale[1])); if (!getSess()) return notify(L(ERR.login[0], ERR.login[1]));
    const q = pr?.[sku]; const ok = await askConfirm(L(`${NAME[sku][0]} Reklam Kaldırma paketi ${q ? q.text : ''} karşılığında satın alınsın mı?\n\nTek seferlik ödemedir, otomatik yenilenmez. Zorunlu geçiş reklamları kaldırılır; isteğe bağlı ödüllü reklamlar ve kazançları devam eder.${sku === 'adfree_permanent' ? '' : '\nAktif bir paketin varsa yeni süre mevcut bitiş tarihine eklenir.'}`, `Buy the ${NAME[sku][1]} Ad Removal pack ${q ? 'for ' + q.text : ''}?\n\nOne-time payment, no auto-renewal. Forced interstitial ads are removed; optional rewarded ads and their rewards continue.`), { ok: L('Satın Al', 'Buy'), no: L('Vazgeç', 'Cancel') });
    if (!ok) return; setBusy(sku); const r = await buyAdFree(sku); setBusy(null); done(r);
  };
  const restore = async () => { if (busy) return; setBusy('restore'); const r = await restoreAdFree(); setBusy(null); if (r.ok) { done(r); } else notify(L(ERR[r.err][0], ERR[r.err][1])); };
  return <div className="af-wrap">
    <div className="af-main">
      <div className="card sm mut dm-note">{can ? L('Fiyatlar Google Play tarafından yerel para biriminde gösterilir. Paketler tek seferliktir; abonelik yoktur.', 'Prices are shown by Google Play in your local currency. One-time packs; no subscription.') : L('Google Play Faturalandırma şu an hazır değil; hazır olana kadar satın alma kapalıdır.', 'Google Play Billing is not ready; purchases are disabled until it is.')}</div>
      {active && <div className="af-status" role="status"><Tick /><div><b>{perm ? L('Kalıcı olarak aktif', 'Active permanently') : L(`Reklam kaldırma aktif · kalan ${fmtLeft(left)}`, `Ad removal active · ${fmtLeft(left)} left`)}</b>{!perm && ent && <small>{L('Bitiş', 'Ends')}: {fmtDate(ent.e.until)}</small>}</div></div>}
      <div className="af-grid">{ADFREE_PRODUCTS.map((p) => { const q = pr?.[p.sku]; const hot = p.sku === 'adfree_90d'; const closed = cfg ? cfg.sale[p.sku] === false : false; const blocked = perm; return <div key={p.sku} className={`af-card${hot ? ' hot' : ''}`}>
        {hot && <i className="af-badge">{L('En Popüler', 'Most Popular')}</i>}
        <img className="af-ic" src={emblem} alt="" /><b className="af-t">{L(NAME[p.sku][0], NAME[p.sku][1])}</b><div className="af-d">{L(DUR[p.sku][0], DUR[p.sku][1])}</div>
        <div className="af-p">{q ? q.text : '—'}</div>
        <button className="btn sm af-buy" disabled={!can || !!busy || closed || blocked} onClick={() => void buy(p.sku)}>{busy === p.sku ? '…' : blocked ? L('Kalıcı aktif', 'Permanent active') : closed ? L('Satışta değil', 'Not on sale') : L('Satın Al', 'Buy')}</button></div>; })}</div>
      <div className="af-foot"><button className="btn sec sm" disabled={!!busy || !PB.available()} onClick={() => void restore()}>{busy === 'restore' ? '…' : L('Satın alımları geri yükle', 'Restore purchases')}</button>
        <small className="mut">{L('Hak hesabına bağlıdır; uygulamayı silsen veya başka cihazdan girsen de korunur.', 'Linked to your account; kept after reinstall or on another device.')}</small></div>
    </div>
    <div className="af-side card"><h4>{L('Satın alma sonrası', 'After purchase')}</h4>
      <div className="af-row off"><Cross /><span>{L('Zorunlu geçiş reklamları', 'Forced interstitial ads')}</span><em>{L('Kaldırılır', 'Removed')}</em></div>
      <div className="af-sep">{L('Aktif kalanlar', 'Still active')}</div>
      {KEEP.map(([a, b]) => <div key={a} className="af-row"><Tick /><span>{L(a, b)}</span></div>)}
      <p className="af-note">{L('Zorunlu geçiş reklamları kaldırılır. İsteğe bağlı ödüllü reklamlar ve reklam karşılığında kazanılan avantajlar devam eder.', 'Forced interstitial ads are removed. Optional rewarded ads and the benefits earned from them continue.')}</p></div>
  </div>;
}
