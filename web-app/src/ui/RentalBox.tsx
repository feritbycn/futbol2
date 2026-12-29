import { adPaused, adLbl, adFree, useAdModes } from '../game/adPause';
import { AdPauseNote } from './AdPauseNote';
import { useEffect, useState } from 'react';
import { useStore } from '../game/store';
import { getLang } from '../i18n';
import * as R from '../game/rental';
import { rentNow } from '../game/rentFlow';
import type { Save } from '../game/state';
import { Modal } from './common';
import { PlayerCard, CardBack } from './card';
import { FlipBox } from './FlipBox';
import { askConfirm } from './confirmBox';
/** Aşama 28: maç hazırlığında kompakt "Kiralık Oyuncu" alanı: 3 kart (3/2/1 maç), yerine geçecek ilk 11 oyuncusu seçilir. İlk kiralama ücretsiz; sonrası isteğe bağlı ödüllü reklam. */
export const ERR: Record<string, [string, string]> = { already_active: ['Zaten aktif bir kiralama var.', 'A rental is already active.'], offer_expired: ['Teklifin süresi doldu; yenilendi.', 'Offer expired; refreshed.'], free_used: ['Ücretsiz kiralama kullanıldı.', 'Free rental already used.'], daily_limit: ['Bugünkü reklamlı kiralama hakkı bitti.', 'Daily ad rental limit reached.'], ad_not_verified: ['Reklam doğrulanamadı; kiralama başlamadı.', 'Ad not verified; rental not started.'], disabled: ['Kiralama şu an kapalı.', 'Rentals are off.'], not_in_xi: ['Oyuncu ilk 11\'de değil.', 'Player not in XI.'], unavailable: ['Oyuncu sakat/cezalı/antrenmanda.', 'Player unavailable.'], no_gain: ['Bu oyuncu için kazanç yok (tavan).', 'No gain for this player (cap).'], ads_unavailable: ['Reklam bu cihazda kullanılamıyor.', 'Ads unavailable here.'], guest_no_reward: ['Giriş yapmadan reklamlı kiralama yok.', 'Sign in for ad rentals.'], no_fill: ['Reklam gösterilemedi; hak düşmedi.', 'Ad not shown; nothing used.'], verification_pending: ['Reklam henüz doğrulanmadı. Biraz sonra tekrar dokun; yeniden reklam izlemen gerekmez.', 'Ad not verified yet. Tap again shortly; no second ad needed.'], total_limit: ['Bugünkü reklam hakkın doldu.', 'Daily ad limit reached.'], category_limit: ['Bugünkü reklamlı kiralama hakkı bitti.', 'Daily ad rental limit reached.'], ads_disabled: ['Reklamlar şu an kapalı.', 'Ads are off right now.'], offline: ['Sunucuya ulaşılamadı.', 'Server unreachable.'] };
export function RentalBox({ fid }: { fid: string }) {
  const s = useStore((x) => x.save as Save), mutate = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const tr = getLang() !== 'en'; const [, bump] = useState(0); const [open, setOpen] = useState(false); const [det, setDet] = useState(false);
  useEffect(() => { void R.syncRental(useStore.getState().save as Save).then(() => bump((n) => n + 1)); }, [fid]);
  const L = (a: string, b: string) => (tr ? a : b); useAdModes();
  if (!R.RS.enabled) return null; const cur = R.rentalOf(s); const st = R.why(s); const free = R.RS.freeAvailable;
  const rights = free ? L('İlk kiralama ücretsiz', 'First rental free') : `${adLbl('rental', L('Bugün kalan reklamlı hak', 'Ad rentals left today'), L('Bugün kalan ücretsiz hak', 'Free rentals left today'))}: ${R.RS.adLeft}`;
  return <div className="pm2-card rb-box" aria-label={L('Kiralık Futbolcu', 'Rental player')}>
    <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><div className="sp" style={{ minWidth: 0 }}><b className="sm">🤝 {L('Kiralık Futbolcu', 'Rental player')}</b>
      <div className="sm mut" style={{ overflowWrap: 'anywhere' }}>{cur ? `${L('Aktif kiralama', 'Active rental')} · ${cur.left}/${cur.matches} ${L('maç', 'matches')}` : L('Takımını geçici olarak güçlendir.', 'Temporarily strengthen your team.')}</div>
      {!cur && <div className="sm" style={{ color: free ? '#46d17a' : '#EAC34E', fontWeight: 700 }}>{free ? L('İlk kiralaman ücretsiz!', 'Your first rental is free!') : adLbl('rental', L('Reklam izle, takımına geçici destek sağla.', 'Watch an ad for a temporary boost.'), L('Günlük ücretsiz hakkınla geçici destek sağla.', 'Use a free daily right for a temporary boost.'))}</div>}
      {!cur && <div className="sm mut">{rights}</div>}{!cur && !free && <AdPauseNote k="rental" />}</div>
      {!cur && <button className="btn sm" style={{ minHeight: 44, flexShrink: 0 }} disabled={!R.RS.offers.length || (!free && (adPaused('rental') || R.RS.adLeft <= 0))} title={!R.RS.offers.length ? L('Teklifler için giriş yapmış ve çevrimiçi olmalısın.', 'Sign in and go online.') : ''} onClick={() => setOpen(true)}>{L('Futbolcu Seç', 'Choose player')}</button>}</div>
    {cur && <button className="rb-act" onClick={() => setDet(true)} aria-label={L('Kiralık futbolcu detayı', 'Rental details')}><img src={`./assets/player-portraits/${cur.player.portrait}.webp`} alt="" width={40} height={40} onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} /><span><b>{cur.player.name}</b><small>{cur.player.position} · GEN {Math.round(cur.player.ovr)} · {L('kalan', 'left')} {cur.left}/{cur.matches}</small></span><em>{L('KİRALIK', 'RENTAL')}</em></button>}
    {cur && st === 'orig_out' && <div className="sm mut">{L(`${cur.origName} ilk 11'de değil; kiralama beklemede (maç düşmez).`, `${cur.origName} is not in the XI; rental inactive (no match used).`)}</div>}
    {open && !cur && <RentalPicker onClose={() => { setOpen(false); bump((n) => n + 1); }} notify={notify} mutate={mutate} />}
    {det && cur && <Modal onClose={() => setDet(false)}><FlipBox front={<PlayerCard p={cur.player} variant="large" />} back={<CardBack p={cur.player} />} /><p className="sm mut" style={{ textAlign: 'center' }}>{L('Kiralık: satılamaz, takas edilemez, antrenman almaz.', 'Rental: cannot be sold, traded or trained.')}</p><button className="btn full" style={{ minHeight: 44 }} onClick={() => setDet(false)}>{L('Tamam', 'OK')}</button></Modal>}
  </div>;
}
function RentalPicker({ onClose, notify, mutate }: { onClose: () => void; notify: (m: string) => void; mutate: (f: (x: Save) => any) => any }) {
  const s = useStore((x) => x.save as Save); const tr = getLang() !== 'en'; const L = (a: string, b: string) => (tr ? a : b); const er = (k?: string) => (ERR[k || ''] ? ERR[k || ''][tr ? 0 : 1] : L('İşlem yapılamadı.', 'Could not complete.'));
  const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as any[]; const sug = R.suggestSlot(s); const [slot, setSlot] = useState(sug); const [pickId, setPickId] = useState(''); const [busy, setBusy] = useState(false); const [flip, setFlip] = useState<any>(null);
  const orig = xi.find((p) => p.id === slot); const cands = R.candidates(s, slot); const sel = cands.find((c) => c.offer.id === pickId) || null; const free = R.RS.freeAvailable;
  useEffect(() => { setPickId(''); }, [slot]);
  const rent = async () => {
    if (!sel || !orig || busy) return; const e0 = R.canRent(s, slot); if (e0) return notify(er(e0));
    if (!(await askConfirm(L(`${sel.gen} GEN gücündeki ${sel.player.name}, ${orig.name} oyuncusunun yerine ${sel.matches} maç boyunca kullanılacaktır.`, `${sel.player.name} (${sel.gen} GEN) will replace ${orig.name} for ${sel.matches} match(es).`)))) return;
    setBusy(true); try { const r = await rentNow(sel, slot, () => useStore.getState().save as Save, mutate); if (!r.ok) return notify(er(r.err)); notify(L(`${sel.player.name} ilk 11'e eklendi.`, `${sel.player.name} added to your XI.`)); onClose(); } finally { setBusy(false); }
  };
  return <Modal onClose={onClose}><div className="rb-pick" style={{ color: '#F1F5FF' }}>
    <b style={{ fontSize: 17 }}>{L('Kiralık Futbolcu Seç', 'Choose a rental player')}</b>
    <div className="sm mut">{L('Mevki', 'Position')}{sug === slot ? ` · ${L('önerilen', 'suggested')}` : ''}</div>
    <div className="rb-pos">{xi.map((p) => <button key={p.id} className={p.id === slot ? 'on' : ''} onClick={() => setSlot(p.id)}>{p.id === sug && '★ '}{p.position} <b>{Math.round(p.ovr)}</b><small>{String(p.name).split(' ').slice(-1)[0]}</small></button>)}</div>
    {!cands.length ? <p className="sm" style={{ color: '#EAC34E' }}>{L('Bu mevki için uygun kiralık futbolcu bulunamadı.', 'No suitable rental player for this position.')}</p>
      : <div className="rb-cards">{cands.map((c) => <button key={c.offer.id} className={`rb-c${pickId === c.offer.id ? ' on' : ''}`} onClick={() => setPickId(c.offer.id)} aria-pressed={pickId === c.offer.id}><PlayerCard p={c.player} variant="mini" width={118} /><b className="gold">{c.gen} GEN</b><small>{c.matches} {L('maç', 'match(es)')}</small>{pickId === c.offer.id && <i className="rb-ck">✓</i>}</button>)}</div>}
    {sel && orig && <div className="sm rb-sum"><div>{L('Mevcut', 'Current')}: <b>{orig.name}</b> · {Math.round(orig.ovr)} GEN</div><div>{L('Kiralık', 'Rental')}: <b>{sel.player.name}</b> · {sel.gen} GEN</div><div>{L('Süre', 'Duration')}: <b>{sel.matches} {L('maç', 'match(es)')}</b> · {rights2(free, R.RS.adLeft, tr)}</div><button className="btn sec sm" onClick={() => setFlip(sel.player)}>{L('Kartı incele', 'Inspect card')}</button></div>}
    <div className="row" style={{ gap: 8, position: 'sticky', bottom: 0, paddingTop: 6 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={onClose}>{L('Vazgeç', 'Cancel')}</button>
      <button className="btn" style={{ minHeight: 44, flex: 1 }} disabled={!sel || busy || (!free && (adPaused('rental') || R.RS.adLeft <= 0))} onClick={() => void rent()}>{busy ? '…' : free || adFree('rental') ? L('ÜCRETSİZ KİRALA', 'RENT FREE') : sel ? `${L('REKLAM İZLE VE KİRALA', 'WATCH AD & RENT')} — ${sel.matches} ${L('Maç', 'match')}` : L('REKLAM İZLE VE KİRALA', 'WATCH AD & RENT')}</button></div>
    {flip && <Modal onClose={() => setFlip(null)}><FlipBox front={<PlayerCard p={flip} variant="large" />} back={<CardBack p={flip} />} /><button className="btn full" style={{ minHeight: 44 }} onClick={() => setFlip(null)}>{L('Tamam', 'OK')}</button></Modal>}
  </div></Modal>;
}
const rights2 = (free: boolean, adLeft: number, tr: boolean) => (free ? (tr ? 'İlk kiralama ücretsiz' : 'First rental free') : `${adFree('rental') ? (tr ? 'Kalan ücretsiz hak' : 'Free rentals left') : tr ? 'Kalan reklamlı hak' : 'Ad rentals left'}: ${adLeft}`);
