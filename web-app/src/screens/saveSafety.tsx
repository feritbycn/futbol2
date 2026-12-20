import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as SG from '../game/saveguard';
import * as CS from '../game/cloudsave';
import { Icon, Modal } from '../ui/common';
import { Page } from './main';
import { api, getSess, setSess, serverUrl, markSignedOut } from '../game/online';
import * as OA from '../game/oauthClient';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const fmt = (t: number) => new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { timeZone: 'Europe/Istanbul', hour12: false });
const errTxt = (e?: string | null) => ({ quota: L('Depolama dolu', 'Storage full'), no_storage: L('Depolama kullanılamıyor', 'Storage unavailable'), verify_failed: L('Yazılan kayıt doğrulanamadı', 'Written save failed verification'), main_corrupt_recovered: L('Ana kayıt bozuktu, yedekten kurtarıldı', 'Main save was corrupt, recovered from backup'), offline: L('Çevrimdışı / giriş yok', 'Offline / not signed in'), conflict: L('Çakışma', 'Conflict'), checksum: L('Sağlama toplamı uyuşmuyor', 'Checksum mismatch'), remote_corrupt: L('Bulut kaydı bozuk', 'Cloud save corrupt'), local_invalid: L('Yerel kayıt doğrulanamadı', 'Local save invalid') } as Record<string, string>)[e || ''] || e || '';

/** Kayıt Güvenliği: otomatik kayıt durumu, dönen yerel yedekler, bulut kaydı ve iki cihaz çakışması seçimi, dışa/içe aktarma. */
export function SaveCenter() {
  const s = useStore((x) => x.save as G.Save), setSave = useStore((x) => x.setSave), notify = useStore((x) => x.notify);
  const [st, setSt] = useState(SG.status), [cloud, setCloud] = useState<CS.CloudMeta | null | 'offline' | undefined>(undefined), [conf, setConf] = useState<{ kind: string; remote?: CS.CloudMeta } | null>(null), [busy, setBusy] = useState(false), [imp, setImp] = useState(''), [showImp, setShowImp] = useState(false);
  useEffect(() => { SG.init(); setSt({ ...SG.status }); const off = SG.onStatus((x) => setSt(x)); void refresh(); return () => { off(); }; }, []);
  const refresh = async () => { const m = await CS.cloudMeta(); setCloud(m); const c = await CS.checkConflict(); setConf(c.kind === 'diverged' || c.kind === 'remote_newer' ? c : null); };
  const reload = (json: string) => { const sv = JSON.parse(json) as G.Save; setSave(sv); };
  const retry = () => { const r = G.persist(s, true); notify(r.ok ? L('Kayıt yazıldı', 'Saved') : errTxt(r.error)); setSt({ ...SG.status }); };
  const exportIt = () => { const txt = SG.exportText() || JSON.stringify(s); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = `futbol-imparatorlugu-kayit-${Date.now()}.json`; a.click(); };
  const restore = (slot: number) => { const j = SG.restoreBackup(slot); if (j) { reload(j); notify(L('Yedek geri yüklendi', 'Backup restored')); } else notify(L('Yedek geçersiz', 'Invalid backup')); };
  const push = async (force: boolean) => { setBusy(true); const r = await CS.cloudPush(CS.knownRev(), force); setBusy(false); if (r.ok) { notify(L('Buluta yazıldı', 'Saved to cloud')); void refresh(); } else if (r.error === 'conflict') setConf({ kind: 'diverged', remote: r.remote }); else notify(errTxt(r.error)); };
  const pull = async () => { setBusy(true); const r = await CS.cloudPull(); setBusy(false); if (r.ok && r.json) { reload(r.json); notify(L('Bulut kaydı yüklendi (yerel kayıt yedeklendi)', 'Cloud save loaded (local backed up)')); setConf(null); void refresh(); } else notify(errTxt(r.error)); };
  const doImport = () => { const r = SG.importText(imp.trim()); if (!r.ok || !r.json) return notify(L('Dosya geçersiz', 'Invalid file')); SG.write(JSON.stringify(JSON.parse(SG.exportText() ? (JSON.parse(SG.exportText()!).data) : '{}')), { force: true }); const w = SG.write(r.json, { force: true }); if (!w.ok) return notify(errTxt(w.error)); reload(r.json); setShowImp(false); notify(L('İçe aktarıldı (önceki kayıt yedeklendi)', 'Imported (previous save backed up)')); };
  const card = { marginBottom: 8 } as const;
  return (<Page title={L('Kayıt Güvenliği', 'Save Safety')}>
    <div className="card" style={card}><div className="row" style={{ justifyContent: 'space-between' }}><b>{L('Otomatik kayıt', 'Auto-save')}</b><span className={st.ok ? 'pos' : 'neg'}>{st.ok ? L('Aktif', 'Active') : L('Uyarı', 'Warning')}</span></div>
      <div className="sm mut">{L('Her değişiklikte yazılır; her yazım doğrulanır, 5 dakikada bir ve her tur ilerlemesinde yedek döner.', 'Written on every change and verified; backups rotate every 5 minutes and on every round.')}</div>
      <div className="sm" style={{ marginTop: 4 }}>{L('Son başarılı kayıt', 'Last good save')}: {st.lastOkAt ? fmt(st.lastOkAt) : '-'} · rev {st.rev}</div>
      {!st.ok && <div className="sm neg" style={{ marginTop: 4 }}>{L('Kayıt hatası', 'Save error')}: {errTxt(st.lastError)} ({st.failures}) <button className="btn sm" onClick={retry}>{L('Yeniden dene', 'Retry')}</button> <button className="btn sm sec" onClick={exportIt}>{L('Dışa aktar', 'Export')}</button></div>}
      {st.ok && st.lastError && <div className="sm" style={{ marginTop: 4, color: '#fbbf24' }}>{errTxt(st.lastError)}</div>}</div>
    <div className="card" style={card}><b>{L('Yerel yedek', 'Local backups')} · {st.backups.length}/{SG.BACKUPS}</b>
      {st.backups.length === 0 && <div className="sm mut">{L('Henüz yedek yok; ilk yedek bir sonraki yazımda oluşur.', 'No backup yet; first one appears on the next write.')}</div>}
      {st.backups.map((b) => <div key={b.slot} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}><span className="sm">{fmt(b.ts)} · rev {b.rev}</span><button className="btn sm sec" onClick={() => restore(b.slot)}>{L('Geri yükle', 'Restore')}</button></div>)}
      <div className="row" style={{ gap: 6, marginTop: 6 }}><button className="btn sm" onClick={exportIt}><Icon name="chev" size={14} /> {L('Dışa aktar', 'Export')}</button><button className="btn sm sec" onClick={() => setShowImp(true)}>{L('İçe aktar', 'Import')}</button></div></div>
    <div className="card" style={card}><b>{L('Bulut kayıt', 'Cloud save')}</b>
      {cloud === undefined && <div className="sm mut">{L('Yükleniyor…', 'Loading…')}</div>}
      {cloud === 'offline' && <div className="sm mut">{L('Bulut kaydı için çevrimiçi hesapla giriş gerekir.', 'Sign in with an online account for cloud save.')}</div>}
      {cloud === null && <div className="sm mut">{L('Bulutta henüz kayıt yok.', 'No cloud save yet.')}</div>}
      {cloud && cloud !== 'offline' && <div className="sm">{L('Sunucu sürümü', 'Server version')} {cloud.rev} · {fmt(cloud.savedAt)} · {(cloud.size / 1024).toFixed(0)} KB</div>}
      {cloud !== 'offline' && cloud !== undefined && <div className="row" style={{ gap: 6, marginTop: 6 }}><button className="btn sm" disabled={busy} onClick={() => push(false)}>{L('Buluta yaz', 'Save to cloud')}</button>{cloud && <button className="btn sm sec" disabled={busy} onClick={pull}>{L('Buluttan yükle', 'Load from cloud')}</button>}</div>}
      <div className="sm mut" style={{ marginTop: 4 }}>{L('Bulut ve yerel yedek yalnız kişisel serbest kariyerdir; resmi klan/sıralama verisinin kanıtı değildir.', 'Cloud and local backups are for the personal career only; they are not proof for official clan/ranking data.')}</div></div>
    {conf && <Modal onClose={() => setConf(null)}><b>{L('İki cihaz çakışması', 'Two-device conflict')}</b><div className="sm" style={{ margin: '6px 0' }}>{L('Bulutta bu cihazdan farklı bir kayıt var. Hangisini tutmak istiyorsun? Diğeri yedeklenir, silinmez.', 'The cloud holds a different save than this device. Which to keep? The other is backed up, not deleted.')}</div>
      {conf.remote && <div className="sm mut">{L('Bulut', 'Cloud')}: rev {conf.remote.rev} · {fmt(conf.remote.savedAt)} | {L('Bu cihaz', 'This device')}: rev {st.rev} · {st.lastOkAt ? fmt(st.lastOkAt) : '-'}</div>}
      <div className="row" style={{ gap: 6, marginTop: 8 }}><button className="btn" disabled={busy} onClick={pull}>{L('Bulutu al', 'Use cloud')}</button><button className="btn sec" disabled={busy} onClick={() => push(true)}>{L('Bu cihazı tut', 'Keep this device')}</button></div></Modal>}
    <LegalLinks />
    <AccountActions />
    {showImp && <Modal onClose={() => setShowImp(false)}><b>{L('Kaydı içe aktar', 'Import save')}</b><textarea className="input" style={{ width: '100%', minHeight: 120 }} value={imp} onChange={(e) => setImp(e.target.value)} placeholder={L('Dışa aktarılan JSON metnini yapıştır', 'Paste exported JSON')} /><button className="btn" style={{ marginTop: 6 }} onClick={doImport}>{L('İçe aktar', 'Import')}</button></Modal>}
  </Page>);
}

function LegalLinks() {
  const base = serverUrl(); const go = (p: string) => OA.openExternal(`${base}${p}`);
  return (<div className="card"><b>{L('Yasal', 'Legal')}</b>
    <button className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} disabled={!base} onClick={() => go('/gizlilik')}>{L('Gizlilik Politikası', 'Privacy Policy')}</button>
    <button className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} disabled={!base} onClick={() => go('/kosullar')}>{L('Kullanım Koşulları ve Topluluk Kuralları', 'Terms and Community Rules')}</button>
    <button className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} disabled={!base} onClick={() => go('/hesap-sil')}>{L('Hesap Silme Sayfası (web)', 'Account Deletion Page (web)')}</button></div>);
}
function AccountActions() {
  const notify = useStore((x) => x.notify), root = useStore((x) => x.root); const [pw, setPw] = useState(''), [conf, setConf] = useState(''), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [prov, setProv] = useState<{ google: boolean; facebook: boolean }>({ google: false, facebook: false }), [idents, setIdents] = useState<string[]>([]), [reauth, setReauth] = useState(false);
  const sess = getSess(); useEffect(() => { if (!open || !sess) return; void OA.providers().then(setProv); void OA.identities().then((r) => setIdents((r?.identities || []).map((i) => i.provider))); }, [open]);
  if (!sess) return null;
  const outAll = async () => { setBusy(true); const r = await api('POST', '/api/logout-all'); setBusy(false); if (r.ok) { markSignedOut(); setSess(null); notify(L('Tüm cihazlardaki oturumlar kapatıldı', 'Signed out on all devices')); root('auth'); } else notify(L('İşlem başarısız', 'Failed')); };
  const okConf = ['SİL', 'SIL', 'DELETE'].includes(conf.trim().toUpperCase());
  const finish = (r: { ok: boolean; data?: any }) => { setBusy(false); if (r.ok) { markSignedOut(); setSess(null); setOpen(false); notify(L('Çevrimiçi hesabın ve verilerin silindi; yerel kayıt cihazında duruyor', 'Online account and data deleted; local save stays on this device')); } else notify(r.data?.error === 'bad_credentials' ? L('Şifre yanlış', 'Wrong password') : r.data?.error === 'reauth_required' ? L('Önce Google/Facebook doğrulaması yap', 'Verify with Google/Facebook first') : L('Silinemedi', 'Could not delete')); };
  const del = async () => { setBusy(true); finish(await api('DELETE', '/api/account', { password: pw, confirm: conf })); };
  const viaProvider = async (p: 'google' | 'facebook') => { setBusy(true); const r = await OA.run(p, 'reauth', { v: false }); if (r.kind !== 'reauth') { setBusy(false); notify(L('Doğrulama tamamlanmadı', 'Verification not completed')); return; } setReauth(true); finish(await api('DELETE', '/api/account', { reauth: true, confirm: conf })); };
  const social = (['google', 'facebook'] as const).filter((p) => idents.includes(p) && prov[p]);
  return (<div className="card"><b>{L('Çevrimiçi hesap', 'Online account')}</b>
    <button className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} disabled={busy} onClick={outAll}>{L('Tüm cihazlardan çıkış', 'Sign out everywhere')}</button>
    <button className="btn sec full" style={{ marginTop: 6, minHeight: 44, color: 'var(--red)' }} onClick={() => setOpen(true)}>{L('Hesabı sil', 'Delete account')}</button>
    {open && <Modal onClose={() => setOpen(false)}><b>{L('Hesabı kalıcı sil', 'Delete account permanently')}</b><p className="sm mut">{L('Sunucudaki hesap, bulut kaydı ve yedekler, klan üyeliği, arkadaşlar ve pazar ilanların silinir. Klan lideriysen liderlik en yüksek rütbeli üyeye devredilir. Mali/güvenlik kayıtları kişisel ad olmadan anonim saklanır. Bu cihazdaki yerel kayıt silinmez. Geri alınamaz.', 'Server account, cloud saves and backups, clan membership, friends and market listings are deleted. Clan leadership passes to the highest-ranked member. Financial/security records are kept anonymously. The local save stays. This cannot be undone.')}</p>
      <input value={conf} onChange={(e) => setConf(e.target.value)} placeholder={L('Onay için SİL yazın', 'Type DELETE to confirm')} />
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={L('Şifre (Google/Facebook hesabıysan boş bırak)', 'Password (leave empty for Google/Facebook)')} style={{ marginTop: 6 }} />
      {social.map((p) => <button key={p} className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} disabled={busy || !okConf || reauth} onClick={() => viaProvider(p)}>{L(p === 'google' ? 'Google ile doğrula ve sil' : 'Facebook ile doğrula ve sil', p === 'google' ? 'Verify with Google and delete' : 'Verify with Facebook and delete')}</button>)}
      <div className="row" style={{ gap: 6, marginTop: 8 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={() => setOpen(false)}>{L('Vazgeç', 'Cancel')}</button><button className="btn" style={{ minHeight: 44 }} disabled={busy || pw.length < 1 || !okConf} onClick={del}>{L('Sil', 'Delete')}</button></div></Modal>}</div>);
}
