import { adPaused, adPauseText } from '../game/adPause';
import { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as AP from '../game/adpack';
import { adMode } from '../game/ads';
import { getSess } from '../game/online';
import { Modal } from './common';

const hm = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** Pazar > Paketler üstündeki "Ücretsiz Futbolcu Paketi" kartı. Reklam isteğe bağlı ve kullanıcı tarafından açıkça başlatılır; zorla reklam yok. */
export function AdPackCard() {
  const L = (a: string, b: string) => (getLang() === 'en' ? b : a); const mut = useStore((x) => x.mutate); const go = useStore((x) => x.go); const gender = useStore((x) => (x.save?.club?.gender as 'M' | 'F') || 'M');
  const [st, setSt] = useState<AP.AdState | null | undefined>(undefined); const [ask, setAsk] = useState(false); const [busy, setBusy] = useState<string | null>(null); const [msg, setMsg] = useState(''); const [reward, setReward] = useState<string | null>(null); // V4.3.161: ödül hazır → "Aç" ekranı (açmadan kapanmaz)
  const load = async () => { const s = await AP.adPackState(); setSt(s); if (s?.grants?.length) { const ids = await AP.applyGrants(mut, s.grants); if (ids.length) { setMsg(''); setReward(ids[0]); setSt(await AP.adPackState()); } } };
  useEffect(() => { void load(); }, []); // eslint-disable-line
  // Doğrulama bekleyen ödül varsa (SSV gecikmesi) 4 sn'de bir sunucuya sorulur; hazır olunca ödül ekranı kendiliğinden açılır.
  useEffect(() => { if (!st || st.pending <= 0 || reward) return; const t = setInterval(() => { void load(); }, 4000); return () => clearInterval(t); }, [st?.pending, reward]); // eslint-disable-line
  const online = !!getSess(); const mode = adMode(); const lo = st ? Math.min(...st.odds.map((o) => parseInt(o.label))) : 50; const hi = st ? Math.max(...st.odds.map((o) => parseInt(o.label.split('–').pop() || '70'))) : 70;
  const why = !online ? L('Bu paket için çevrimiçi hesap gerekir.', 'An online account is required.') : st === undefined ? L('Yükleniyor…', 'Loading…') : st === null ? L('Şu an ulaşılamıyor.', 'Temporarily unavailable.') : adPaused() ? adPauseText(getLang() !== 'en') : !st.enabled ? L('Bu paket şu an kapalı.', 'This pack is currently off.') : st.left <= 0 && st.pending === 0 ? L(`Bugünkü paket hakkın doldu. Yenilenme: ${hm(st.resetAt)}`, `Today's packs are used up. Resets at ${hm(st.resetAt)}`) : mode === 'off' ? L('Reklam şu an kullanılamıyor.', 'Ads are currently unavailable.') : '';
  const go1 = async () => { setAsk(false); setMsg(''); const r = await AP.watch(mut, gender, setBusy); setBusy(null);
    if (r.ok) { setReward(r.packId); return; }
    setMsg(({ guest: L('Bu paket için çevrimiçi hesap gerekir.', 'Online account required.'), ads_unavailable: L('Reklam şu an kullanılamıyor.', 'Ads unavailable.'), limit: L('Bugünkü paket hakkın doldu.', 'Daily limit reached.'), disabled: L('Bu paket şu an kapalı.', 'Pack is off.'), no_fill: L('Reklam tamamlanmadı; hakkın harcanmadı.', 'Ad not completed; your pack right is intact.'), verification_pending: L('Doğrulama bekleniyor; ödül hesabına kalıcı olarak ayrıldı, birazdan paketlerinde görünür.', 'Verification pending; your reward is reserved and will appear soon.'), offline: L('Bağlantı yok.', 'Offline.'), failed: L('İşlem tamamlanamadı.', 'Could not complete.') } as any)[r.err]); void load(); };
  return <>
    {reward && <Modal onClose={() => undefined}><div className="adp-mod adp-rw" role="alertdialog" aria-label={L('Ödülün hazır', 'Your reward is ready')}><img className="adp-rwimg" src="./assets/packs/adfree.webp" alt="" width={72} height={96} /><div className="adp-rwt"><div className="adp-rwh"><svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1fa35a" /><path d="M7 12.5l3.2 3.2L17 8.8" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg><h3>{L('Ödülün Hazır!', 'Your Reward Is Ready!')}</h3></div><b className="adp-rwn">{L('Ücretsiz Futbolcu Paketi', 'Free Player Pack')}</b><div className="sm adp-rwc">{`${lo}–${hi} GEN • 1 ${L('futbolcu', 'player')}`}</div><div className="sm mut">{L('Paket envanterine eklendi.', 'Pack added to your inventory.')}</div><button className="btn full adp-rwb" onClick={() => { const id = reward; setReward(null); go('packs', { open: id }); }}>{L('Paketi Aç', 'Open Pack')}</button></div></div></Modal>}
    <div className="card adp-card"><img className="adp-img" src="./assets/packs/adfree.webp" alt={L('Ücretsiz Futbolcu Paketi', 'Free Player Pack')} width={60} height={80} />
      <div className="adp-t"><b>{L('Ücretsiz Futbolcu Paketi', 'Free Player Pack')}</b><div className="sm mut">{`${lo}–${hi} GEN • 1 ${L('futbolcu', 'player')}`}</div><div className="sm gold">{st ? `${L('Kalan hak', 'Remaining')}: ${st.left}/${st.daily}` : '—'}</div>{(why || msg) && <div className="sm adp-why">{msg || why}</div>}</div>
      <button className="btn adp-btn" disabled={!!why || !!busy} onClick={() => setAsk(true)}>{busy === 'verify' ? L('Doğrulanıyor…', 'Verifying…') : busy ? L('Reklam…', 'Ad…') : L('Reklam İzle ve Aç', 'Watch Ad & Open')}</button></div>
    {ask && st && <Modal onClose={() => setAsk(false)}><div className="adp-mod"><h3 style={{ marginTop: 0 }}>{L('Ücretsiz Futbolcu Paketi', 'Free Player Pack')}</h3>
      <p className="sm">{L('Reklamı isteğe bağlı olarak izlersin. Reklam başarıyla tamamlanıp sunucuda doğrulanırsa 1 adet rastgele futbolcu kazanırsın. Reklamı kapatırsan ya da tamamlanmazsa hakkın harcanmaz.', 'Watching is optional. If the ad completes and is verified you get 1 random player. Closing it early costs nothing.')}</p>
      <div className="adp-odds">{st.odds.map((o) => <div key={o.label} className="row"><span className="sp">{o.label} GEN</span><b>%{o.pct}</b></div>)}</div>
      <p className="sm mut">{L('Yüzdeler bant olasılığıdır; bant içinde GEN eşit dağılımla seçilir. Oranlar harcamana ya da geçmişine bağlı değildir.', 'Percentages are band probabilities; GEN inside a band is uniform. Odds never depend on spending or history.')}</p>
      <p className="sm gold">{L('Bu kartlar hesaba bağlıdır: kendi kadronda kullanılır; pazarda satılamaz, açık artırmaya konamaz, hediye edilemez ve devredilemez. İstemezsen serbest bırakabilirsin (karşılığında ödül verilmez).', 'These cards are account-bound: usable in your own squad only; they cannot be sold, auctioned, gifted or transferred. You may release one (no reward).')}</p>
      <div className="row" style={{ gap: 8 }}><button className="btn sec sp" onClick={() => setAsk(false)}>{L('Vazgeç', 'Cancel')}</button><button className="btn sp" onClick={() => void go1()}>{L('Reklam İzle ve Aç', 'Watch Ad & Open')}</button></div></div></Modal>}
  </>;
}
