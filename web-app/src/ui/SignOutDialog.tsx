// V4.3.141: Çıkış onay penceresi (referans tasarım: lacivert-altın, turuncu başlık, "Vazgeç" / "Çıkış Yap").
// Yalnız oturumu kapatır; yedek doğrulanmadan kapatmaz. Bağlantıyı kaldırma bu pencerenin işi DEĞİLDİR.
import React, { useRef, useState } from 'react';
import { signOutSafely, resolveSignOutConflict, SIGNOUT_ERR_TR } from '../game/accountOps';
import { useStore } from '../game/store';
import * as O from '../game/oauthClient';
import type * as CS from '../game/cloudsave';
import { AccountCompare } from './AccountCompare';
import { localData, cloudData, cmpErr } from '../game/accountCompareData';

const Ic = ({ d, size = 30 }: { d: React.ReactNode; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{d}</svg>;
const DOOR = <><path d="M14 4h-7a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 7 20h7" /><path d="M10 12h10m-3.5-3.5L20 12l-3.5 3.5" /></>;
const CLOUD = <><path d="M7 18a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 8.6 4.7 4.7 0 0 1 17.5 18H7Z" /><path d="m9.5 13.2 1.9 1.9 3.3-3.6" /></>;

export function SignOutDialog({ provider, onClose, onDone, variant }: { provider?: string; onClose: () => void; onDone: () => void; variant?: 'switch' }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''); const lock = useRef(false);
  const [cf, setCf] = useState<{ remote: CS.CloudMeta; cloud: O.Summary | null } | null>(null), [cfErr, setCfErr] = useState('');
  const go = async () => {
    if (lock.current) return; lock.current = true; setBusy(true); setErr('');
    const r = await signOutSafely(); setBusy(false); lock.current = false;
    if (r.ok) return onDone();
    if (r.reason === 'conflict' && r.remote) { const idn = await O.identities().catch(() => null); setCfErr(''); return setCf({ remote: r.remote, cloud: idn?.summary || null }); } // 409: sadece hata değil, iki kaydı karşılaştır
    setErr((SIGNOUT_ERR_TR[r.reason] || SIGNOUT_ERR_TR.failed) + (r.detail ? `  (${r.detail})` : ''));
  };
  const pick = async (choice: 'device' | 'cloud') => {
    if (lock.current || !cf) return; lock.current = true; setBusy(true); setCfErr('');
    try { const r = await resolveSignOutConflict(choice, cf.remote.rev); if (r.ok) { if (r.json) { try { useStore.getState().setSave(JSON.parse(r.json)); } catch { /* kayıt cihazda zaten yazıldı */ } } return onDone(); }
      setCfErr(cmpErr(r.reason === 'offline' ? 'offline' : r.reason, { ...SIGNOUT_ERR_TR, ...(choice === 'cloud' ? { failed: 'Bulut kaydı indirilemedi. Çıkış yapılmadı; kayıtların değişmedi.', unverified: 'Bulut kaydı doğrulanamadı. Çıkış yapılmadı; kayıtların değişmedi.' } : {}) }) + (r.detail ? `  (${r.detail})` : '')); }
    catch { setCfErr(cmpErr('offline', {})); } finally { setBusy(false); lock.current = false; }
  };
  if (cf) return <AccountCompare icon="sync" title="Kayıt çakışması" sub="Bu cihazdaki kayıt ve bulut kaydı farklı. Çıkıştan önce birini seç." busy={busy} error={cfErr} onCancel={onClose} footer="Seçilen kayıt doğrulandıktan sonra çıkış yapılır."
    left={{ head: 'Bu cihazdaki kayıt', atLabel: 'Son kayıt', data: localData(useStore.getState().save as any), cta: 'Bu cihazdaki kaydı koru', onPick: () => void pick('device') }}
    right={{ head: 'Bulut kaydı', atLabel: 'Son yedek', data: cloudData(cf.cloud, cf.remote.savedAt), cta: 'Bulut kaydını kullan', onPick: () => void pick('cloud') }} />;
  const who = provider ? `${provider} bağlantın korunacak. ` : '';
  return <div className="so-ov" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div className={`so-box${err ? ' bad' : ''}`} role="alertdialog" aria-modal="true" aria-labelledby="so-t" aria-describedby="so-d">
      <div className="so-hd"><span className="so-ic"><Ic d={DOOR} size={34} /></span><h3 id="so-t">{err ? (variant ? 'Hesap değiştirilemedi' : 'Çıkış yapılamadı') : variant ? 'Hesap değiştirilsin mi?' : 'Hesabından çıkış yapılsın mı?'}</h3>
        <button type="button" className="so-x" aria-label="Kapat" disabled={busy} onClick={onClose}><Ic d={<path d="M6 6l12 12M18 6 6 18" />} size={22} /></button></div>
      <p id="so-d" className="so-p">{err || (variant ? `${who}Önce ilerlemen yedeklenip doğrulanır, sonra oturum kapanır. Ardından başka bir hesapla giriş yapabilirsin; kulübün silinmez.` : `${who}Tekrar giriş yaptığında kaldığın yerden devam edebilirsin.`)}</p>
      {!err && <div className="so-st"><Ic d={CLOUD} size={30} /><i /><b>{busy ? 'İlerlemen yedekleniyor ve doğrulanıyor…' : 'Kulüp ilerlemen korunur.'}</b></div>}
      <div className="so-bt"><button type="button" className="so-no" disabled={busy} onClick={onClose}>{err ? 'Tamam' : 'Vazgeç'}</button>
        <button type="button" className="so-go" disabled={busy} onClick={() => void go()}>{busy ? 'Bekle…' : err ? 'Tekrar Dene' : 'Çıkış Yap'}</button></div>
    </div></div>;
}
