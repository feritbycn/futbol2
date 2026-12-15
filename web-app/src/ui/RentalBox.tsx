import { useEffect, useState } from 'react';
import { useStore } from '../game/store';
import { getLang } from '../i18n';
import * as R from '../game/rental';
import { playAd } from '../game/ads';
import type { Save } from '../game/state';
/** Aşama 28: maç hazırlığında kompakt "Kiralık Oyuncu" alanı: 3 kart (3/2/1 maç), yerine geçecek ilk 11 oyuncusu seçilir. İlk kiralama ücretsiz; sonrası isteğe bağlı ödüllü reklam. */
const ERR: Record<string, [string, string]> = { already_active: ['Zaten aktif bir kiralama var.', 'A rental is already active.'], offer_expired: ['Teklifin süresi doldu; yenilendi.', 'Offer expired; refreshed.'], free_used: ['Ücretsiz kiralama kullanıldı.', 'Free rental already used.'], daily_limit: ['Bugünkü reklamlı kiralama hakkı bitti.', 'Daily ad rental limit reached.'], ad_not_verified: ['Reklam doğrulanamadı; kiralama başlamadı.', 'Ad not verified; rental not started.'], disabled: ['Kiralama şu an kapalı.', 'Rentals are off.'], not_in_xi: ['Oyuncu ilk 11\'de değil.', 'Player not in XI.'], unavailable: ['Oyuncu sakat/cezalı/antrenmanda.', 'Player unavailable.'], no_gain: ['Bu oyuncu için kazanç yok (tavan).', 'No gain for this player (cap).'], ads_unavailable: ['Reklam bu cihazda kullanılamıyor.', 'Ads unavailable here.'], guest_no_reward: ['Giriş yapmadan reklamlı kiralama yok.', 'Sign in for ad rentals.'], no_fill: ['Reklam gösterilemedi; hak düşmedi.', 'Ad not shown; nothing used.'], offline: ['Sunucuya ulaşılamadı.', 'Server unreachable.'] };
export function RentalBox({ fid }: { fid: string }) {
  const s = useStore((x) => x.save as Save), mutate = useStore((x) => x.mutate), notify = useStore((x) => x.notify); const tr = getLang() !== 'en'; const [, bump] = useState(0); const [sel, setSel] = useState<string>(''); const [busy, setBusy] = useState(false);
  useEffect(() => { void R.syncRental(useStore.getState().save as Save).then(() => bump((n) => n + 1)); }, [fid]);
  const L = (a: string, b: string) => (tr ? a : b); const er = (k?: string) => (ERR[k || ''] ? ERR[k || ''][tr ? 0 : 1] : L('İşlem yapılamadı.', 'Could not complete.'));
  const cur = R.rentalOf(s); const st = R.why(s); const xi = s.lineupIds.map((id) => s.players.find((p) => p.id === id)).filter(Boolean) as any[]; const pick = sel || xi.slice().sort((a, b) => a.ovr - b.ovr)[0]?.id || '';
  if (!R.RS.enabled) return null;
  const go = async (o: { id: string; matches: number; boost: number }, via: 'free' | 'ad') => {
    if (busy) return; const e0 = R.canRent(s, pick); if (e0) return notify(er(e0)); setBusy(true);
    try { if (via === 'ad') { const a = await playAd({ cat: 'rental', pid: o.id }); if (!a.ok) return notify(er(a.err)); }
      const { api } = await import('../game/online'); const r = await api('POST', '/api/rental/start', { offerId: o.id, via }); if (!r.ok) { notify(er((r.data as any)?.err || (r.data as any)?.error)); await R.syncRental(useStore.getState().save as Save); return bump((n) => n + 1); }
      const rec = (r.data as any).rental; const res = mutate((x: Save) => R.applyRental(x, rec, pick)) as { ok: boolean; err?: string }; if (!res?.ok) { await api('POST', '/api/rental/end', { id: rec.id }); notify(er(res?.err)); } else notify(L('Kiralık oyuncu ilk 11\'e eklendi.', 'Rental player added to your XI.'));
      await R.syncRental(useStore.getState().save as Save); bump((n) => n + 1); } finally { setBusy(false); }
  };
  return <div className="pm2-card" aria-label={L('Kiralık oyuncu', 'Rental player')}><b className="sm">🤝 {L('Kiralık Oyuncu', 'Rental player')}</b>
    {cur ? <div className="sm" style={{ marginTop: 6 }}>{L('Aktif', 'Active')}: <b>{cur.player.name}</b> · GEN {cur.player.ovr} (+{cur.boost}) · {L('kalan maç', 'matches left')}: <b>{cur.left}/{cur.matches}</b><div className="mut">{L('Yerine geçtiği', 'Replaces')}: {cur.origName}{st === 'orig_out' ? ` — ${L('ilk 11\'de değil, şu an devre dışı (maç düşmez)', 'not in XI: inactive, no match used')}` : ''}. {L('Satılamaz, takas edilemez, antrenman almaz; süre bitince eski oyuncun döner.', 'Cannot be sold, traded or trained; your original player returns when it ends.')}</div></div>
      : <>
        <div className="sm mut" style={{ margin: '4px 0' }}>{L('Yerine geçecek oyuncu:', 'Player to replace:')} <select value={pick} onChange={(e) => setSel(e.target.value)} aria-label={L('Yerine geçecek oyuncu', 'Player to replace')}>{xi.map((p) => <option key={p.id} value={p.id}>{p.position} · {p.name} ({p.ovr})</option>)}</select></div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(96px,1fr))', gap: 6 }}>{R.RS.offers.map((o, i) => { const free = R.RS.freeAvailable && i === 0 ? true : false; void free;
          return <div key={o.id} className="card sm" style={{ textAlign: 'center' }}><b>{o.matches} {L('maç', 'match(es)')}</b><div className="gold">+{o.boost} GEN</div>
            {R.RS.freeAvailable ? <button className="btn sm" disabled={busy} onClick={() => go(o, 'free')}>{L('Ücretsiz (ilk kez)', 'Free (first)')}</button> : <button className="btn sm sec" disabled={busy || R.RS.adLeft <= 0} title={R.RS.adLeft <= 0 ? L('Bugünkü hak bitti', 'Daily limit reached') : ''} onClick={() => go(o, 'ad')}>{R.RS.adLeft > 0 ? `🎬 ${L('Reklam izle', 'Watch ad')}` : L('Bugün bitti', 'Done today')}</button>}</div>; })}</div>
        <div className="sm mut" style={{ marginTop: 4 }}>{R.RS.freeAvailable ? L('İlk kiralama ücretsiz.', 'First rental is free.') : `${L('Bugün kalan reklamlı hak', 'Ad rentals left today')}: ${R.RS.adLeft}`} · {L('Yalnız yapay zekâ lig maçlarında; garanti yok.', 'AI league matches only; no guarantee.')}</div>
        {!R.RS.offers.length && <div className="sm mut">{L('Teklifler için giriş yapmış ve çevrimiçi olmalısın.', 'Sign in and go online to see offers.')}</div>}</>}
  </div>;
}
