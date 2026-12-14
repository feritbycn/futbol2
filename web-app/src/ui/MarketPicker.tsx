import React from 'react';
import { useStore } from '../game/store';
import { getLang } from '../i18n';
import { asset, Icon } from './common';
import { api, getSess } from '../game/online';
const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
export type OnlineState = 'checking' | 'online' | 'offline' | 'guest' | 'closed';
/** Online Pazar'ın GERÇEK durumu: oturum yoksa 'guest'; internet/sunucu yoksa 'offline'; pazar yönetimce kapalıysa 'closed'; aksi halde 'online'. Sahte durum yok. */
export async function checkOnline(): Promise<OnlineState> {
  if (!getSess()) return 'guest';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  try { const r = await api('GET', '/api/gm/browse?sort=new'); if (!r.ok) return 'offline'; return (r.data as any)?.enabled === false ? 'closed' : 'online'; } catch { return 'offline'; }
}
/** Transfer Pazarı seçim penceresi: Online Pazar (gmarket) ya da Kariyer Pazarı (transfer). Seçim yalnız yönlendirir; transfer yapmaz, para düşmez, maçı durdurmaz. */
export function MarketPicker() {
  const open = useStore((s) => s.marketOpen), close = useStore((s) => s.closeMarket), go = useStore((s) => s.go), notify = useStore((s) => s.notify);
  const [st, setSt] = React.useState<OnlineState>('checking'); const [shown, setShown] = React.useState(false);
  const box = React.useRef<HTMLDivElement>(null); const back = React.useRef<HTMLElement | null>(null);
  React.useEffect(() => {
    if (!open) return; back.current = (document.activeElement as HTMLElement) || null; setSt('checking'); let live = true;
    void checkOnline().then((x) => { if (live) setSt(x); });
    const raf = requestAnimationFrame(() => { setShown(true); box.current?.focus(); });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    return () => { live = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', key); setShown(false); const b = back.current; setTimeout(() => b?.focus?.(), 0); };
  }, [open]);
  if (!open) return null;
  const enter = (which: 'online' | 'career') => {
    if (which === 'career') { close(); go('transfer'); return; }
    if (st === 'guest') { close(); go('online'); return; }
    if (st === 'offline') { setSt('checking'); void checkOnline().then(setSt); notify(L('Bağlantı yok. Kariyer Pazarı çevrimdışı çalışır.', 'No connection. The Career Market works offline.')); return; }
    close(); go('gmarket');
  };
  const chip = st === 'online' ? { c: 'on', t: L('Çevrimiçi', 'Online') } : st === 'checking' ? { c: 'chk', t: L('Kontrol ediliyor…', 'Checking…') } : st === 'guest' ? { c: 'off', t: L('Giriş gerekli', 'Sign-in needed') } : st === 'closed' ? { c: 'off', t: L('Yönetimce kapalı', 'Closed by admin') } : { c: 'off', t: L('Bağlantı yok', 'No connection') };
  const onlineBtn = st === 'guest' ? L('Giriş yap', 'Sign in') : st === 'offline' ? L('Tekrar dene', 'Retry') : L('Pazara Gir', 'Enter market');
  return <div className={`mkp-bg${shown ? ' in' : ''}`} onClick={close}>
    <div className="mkp" ref={box} role="dialog" aria-modal="true" aria-labelledby="mkp-t" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
      <button className="mkp-x" onClick={close} aria-label={L('Kapat', 'Close')}><Icon name="close" size={16} /></button>
      <div className="mkp-head"><span className="mkp-ic"><Icon name="swap" size={26} /></span><h2 id="mkp-t">{L('Transfer Pazarı', 'Transfer Market')}</h2><p>{L('Hangi pazara gitmek istiyorsun?', 'Which market do you want to enter?')}</p></div>
      <div className="mkp-grid">
        <div className="mkp-card blue" role="button" tabIndex={0} onClick={() => enter('online')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter('online'); } }} aria-label={L('Online Pazar', 'Online Market')}>
          <div className="mkp-img" style={{ backgroundImage: `url(${asset('market/online_pazar.webp')})` }}><span className={`mkp-chip ${chip.c}`}><i />{chip.t}</span></div>
          <div className="mkp-body"><b><Icon name="swap" size={16} /> {L('Online Pazar', 'Online Market')}</b><small>{L('Gerçek menajerlerle transfer yap', 'Trade with real managers')}</small><small className="mkp-cal">{L('Sunucu takvimi • Pzt–Çar açık', 'Server calendar • Mon–Wed')}</small>
            <button className="mkp-go" onClick={(e) => { e.stopPropagation(); enter('online'); }}>{onlineBtn} ›</button></div>
        </div>
        <div className="mkp-card gold" role="button" tabIndex={0} onClick={() => enter('career')} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter('career'); } }} aria-label={L('Kariyer Pazarı', 'Career Market')}>
          <div className="mkp-img" style={{ backgroundImage: `url(${asset('market/kariyer_pazari.webp')})` }}><span className="mkp-chip solo"><Icon name="profile" size={12} />{L('Tek oyunculu', 'Single player')}</span></div>
          <div className="mkp-body"><b><Icon name="building" size={16} /> {L('Kariyer Pazarı', 'Career Market')}</b><small>{L('Yapay zekâ kulüplerinden futbolcu al', 'Buy players from AI clubs')}</small><small className="mkp-cal">{L('Kariyer takvimine bağlı', 'Tied to the career calendar')}</small>
            <button className="mkp-go" onClick={(e) => { e.stopPropagation(); enter('career'); }}>{L('Pazara Gir', 'Enter market')} ›</button></div>
        </div>
      </div>
    </div>
  </div>;
}
