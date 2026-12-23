import { useTurn } from '../game/present';
import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { useStore } from '../game/store';
import * as D from '../game/discipline';

/** V4.3.120 — "Hoş Geldin Menajer!": yeni hesabın ilk kulüp kurulumundan sonra sunucu, etkin her takviye çeşidinden 7 adedi TEK KEZ ekler.
 *  Sunucu uygunluğu ve tek seferliği belirler; bildirim yalnız ilk başarılı verilişte (granted:true) görünür. Hiçbir takviye otomatik kullanılmaz. */
export function StarterGift() {
  const L = (a: string, b: string) => (getLang() === 'en' ? b : a);
  const has = useStore((x) => !!x.save && !x.save.pendingClub); const go = useStore((x) => x.go); const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!has) return; const sess = getSess(); if (!sess) return; const key = `fi.starterGift.${(sess as any).id ?? 'u'}`; try { if (localStorage.getItem(key) === '1') return; } catch { /* */ }
    let live = true; void (async () => {
      const r = await api<any>('POST', '/api/shop/starter', {}); if (!live || !r.ok) return; // çevrimdışı/hata: sonraki açılışta yeniden denenir
      try { if (r.data?.eligible === false || r.data?.granted === false) localStorage.setItem(key, '1'); } catch { /* */ }
      if (r.data?.granted) { try { localStorage.setItem(key, '1'); } catch { /* */ } await D.syncInventory().catch(() => false); if (live) setOpen(true); }
    })(); return () => { live = false; };
  }, [has]);
  const live = useStore((x) => x.screen === 'live'); const turn = useTurn('starter', open && !live);
  if (!open || !turn) return null;
  return <div className="modal swl-wrap" role="dialog" aria-modal="true" aria-label={L('Hoş Geldin Menajer!', 'Welcome, Manager!')}><div className="swl sg-card">
    <div className="sg-ic" aria-hidden><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 10h16v10H4V10ZM3 7h18v3H3V7ZM12 7v13M12 7c-2.5 0-4-1-4-2.5S10.5 2 12 5c1.5-3 4-2.5 4-.5S14.5 7 12 7Z" /></svg></div>
    <h3>{L('Hoş Geldin Menajer!', 'Welcome, Manager!')}</h3>
    <p className="sm">{L('Başlangıç hediyesi olarak her takviye çeşidinden 7 adet hesabına eklendi.', 'As a starter gift, 7 of every boost type were added to your account.')}</p>
    <div className="row" style={{ gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
      <button className="btn" onClick={() => { setOpen(false); go('market', { tab: 'takviyeler' }); }}>{L('Takviyelerim', 'My boosts')}</button>
      <button className="btn sec" onClick={() => setOpen(false)}>{L('Devam Et', 'Continue')}</button></div>
  </div></div>;
}
