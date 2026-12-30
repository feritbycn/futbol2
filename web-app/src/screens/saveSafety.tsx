import React, { useEffect, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as SG from '../game/saveguard';
import * as CS from '../game/cloudsave';
import { Modal } from '../ui/common';
import { askConfirm } from '../ui/confirmBox';
import { Page } from './main';
import { api, getSess, setSess, serverUrl, markSignedOut } from '../game/online';
import * as OA from '../game/oauthClient';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const errTxt = (e?: string | null) => ({ quota: L('Depolama dolu', 'Storage full'), no_storage: L('Depolama kullanılamıyor', 'Storage unavailable'), verify_failed: L('Yazılan kayıt doğrulanamadı', 'Written save failed verification'), main_corrupt_recovered: L('Ana kayıt bozuktu, yedekten kurtarıldı', 'Main save was corrupt, recovered from backup'), offline: L('Çevrimdışı / giriş yok', 'Offline / not signed in'), conflict: L('Çakışma', 'Conflict'), checksum: L('Sağlama toplamı uyuşmuyor', 'Checksum mismatch'), remote_corrupt: L('Bulut kaydı bozuk', 'Cloud save corrupt'), local_invalid: L('Yerel kayıt doğrulanamadı', 'Local save invalid') } as Record<string, string>)[e || ''] || e || '';

const fmt = (t: number) => new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { timeZone: 'Europe/Istanbul', hour12: false });
const when = (t: number) => new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const IC: Record<string, React.ReactNode> = {
  save: <><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 3v4h-4M12 8v4.5l3 1.8" /></>, cloud: <path d="M7 18.5a4.2 4.2 0 0 1-.5-8.4A5.8 5.8 0 0 1 17.6 9a4.8 4.8 0 0 1-.4 9.5H7Z" />, disk: <><ellipse cx="12" cy="6" rx="7.5" ry="2.8" /><path d="M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8" /></>,
  shield: <><path d="M12 3 5 5.8v5.4c0 4.5 2.9 8 7 9.8 4.1-1.8 7-5.3 7-9.8V5.8L12 3Z" /><path d="m9 12 2.1 2.1L15 10.2" /></>, doc: <><path d="M7 3h7l4 4v14H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /><path d="M14 3v4h4M9.5 12h5M9.5 16h5" /></>, out: <><path d="M14 4H7a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 7 20h7" /><path d="M10 12h10m-3.5-3.5L20 12l-3.5 3.5" /></>, trash: <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5" />, web: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.6 2.5 3.6 5.3 3.6 8.5s-1 6-3.6 8.5c-2.6-2.5-3.6-5.3-3.6-8.5s1-6 3.6-8.5Z" /></>,
};
const Ic = ({ n, size = 18 }: { n: string; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{IC[n]}</svg>;
const Head = ({ n, title, sub, children }: { n: string; title: string; sub?: React.ReactNode; children?: React.ReactNode }) => <div className="sg-h"><span className="sg-ic"><Ic n={n} /></span><div><h3>{title}</h3>{sub && <p>{sub}</p>}</div>{children}</div>;
const Row = ({ n, text, onClick, disabled, red }: { n: string; text: string; onClick: () => void; disabled?: boolean; red?: boolean }) => <button type="button" className={`sg-row${red ? ' red' : ''}`} disabled={disabled} onClick={onClick}><Ic n={n} /><span>{text}</span><i aria-hidden>›</i></button>;

/** Kayıt Güvenliği: solda otomatik kayıt, bulut kaydı ve dönen yerel yedekler; sağda hesap güvenliği ve yasal bilgiler. V4.3.251: kullanıcıya açık dosyadan kayıt alma/verme yoktur. */
export function SaveCenter() {
  const s = useStore((x) => x.save as G.Save), setSave = useStore((x) => x.setSave), notify = useStore((x) => x.notify);
  const [st, setSt] = useState(SG.status), [cloud, setCloud] = useState<CS.CloudMeta | null | 'offline' | undefined>(undefined), [conf, setConf] = useState<{ kind: string; remote?: CS.CloudMeta } | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { SG.init(); setSt({ ...SG.status }); const off = SG.onStatus((x) => setSt(x)); void refresh(); return () => { off(); }; }, []);
  const refresh = async () => { const m = await CS.cloudMeta(); setCloud(m); const c = await CS.checkConflict(); setConf(c.kind === 'diverged' || c.kind === 'remote_newer' ? c : null); };
  const reload = (json: string) => { const sv = JSON.parse(json) as G.Save; setSave(sv); };
  const retry = () => { const r = G.persist(s, true); notify(r.ok ? L('Kayıt yazıldı', 'Saved') : errTxt(r.error)); setSt({ ...SG.status }); };
  /* Onay beklerken yedekler dönebilir: yuva numarası değil, seçilen yedeğin kendisi (sürüm + zaman) geri yüklenir. */
  const restore = async (b: { ts: number; rev: number }) => {
    if (!(await askConfirm(L(`${fmt(b.ts)} tarihli yedek geri yüklensin mi? Şu anki kaydın yerine bu yedek açılır; klan, sıralama ve sunucudaki verilerin değişmez.`, `Restore the backup from ${fmt(b.ts)}? It replaces your current save; clan, ranking and server data do not change.`), { ok: L('Geri Yükle', 'Restore') }))) return;
    const now = SG.status.backups.find((x) => x.ts === b.ts && x.rev === b.rev); const j = now ? SG.restoreBackup(now.slot) : null; if (j) { reload(j); notify(L('Yedek geri yüklendi', 'Backup restored')); } else notify(L('Bu yedek artık kullanılamıyor; listeden başka bir yedek seç', 'This backup is no longer available; pick another'));
  };
  const push = async (force: boolean) => { setBusy(true); const r = await CS.cloudPush(CS.knownRev(), force); setBusy(false); if (r.ok) { setConf(null); notify(L('Buluta kaydedildi', 'Saved to cloud')); void refresh(); } else if (r.error === 'conflict') setConf({ kind: 'diverged', remote: r.remote }); else notify(errTxt(r.error)); };
  const pull = async () => { setBusy(true); const r = await CS.cloudPull(); setBusy(false); if (r.ok && r.json) { reload(r.json); notify(L('Bulut kaydı yüklendi (yerel kayıt yedeklendi)', 'Cloud save loaded (local backed up)')); setConf(null); void refresh(); } else notify(errTxt(r.error)); };
  const askPull = async () => { if (cloud && cloud !== 'offline' && (await askConfirm(L(`${when(cloud.savedAt)} tarihli bulut kaydı yüklensin mi? Bu cihazdaki kaydın yerine açılır; şu anki kaydın yerel yedeğe alınır.`, `Load the cloud save from ${when(cloud.savedAt)}? It replaces the save on this device; the current one is backed up locally.`), { ok: L('Buluttan Yükle', 'Load') }))) await pull(); };
  return (<Page title={L('Kayıt Güvenliği', 'Save Safety')} back><div className="sg span2">
    <div className="sg-col">
      <section className="sg-c"><Head n="save" title={L('Otomatik Kayıt', 'Auto-save')} sub={<>{L('Son başarılı kayıt', 'Last good save')}: <b>{st.lastOkAt ? when(st.lastOkAt) : '-'}</b></>}><span className={`sg-bd${st.ok ? '' : ' bad'}`}>{st.ok ? L('Aktif', 'Active') : L('Uyarı', 'Warning')}</span></Head>
        {!st.ok && <div className="sg-er"><span>{L('Kayıt hatası', 'Save error')}: {errTxt(st.lastError)}</span><button type="button" className="sg-b" onClick={retry}>{L('Yeniden dene', 'Retry')}</button></div>}
        {st.ok && st.lastError && <p className="sg-wn">{errTxt(st.lastError)}</p>}</section>
      <section className="sg-c"><Head n="cloud" title={L('Bulut Kaydı', 'Cloud Save')} sub={cloud === undefined ? L('Yükleniyor…', 'Loading…') : cloud === 'offline' ? L('Bulut kaydı için çevrimiçi hesapla giriş gerekir.', 'Sign in with an online account for cloud save.') : cloud === null ? L('Bulutta henüz kayıt yok.', 'No cloud save yet.') : <>{L('Son kayıt', 'Last save')}: <b>{when(cloud.savedAt)}</b></>} />
        {cloud !== 'offline' && cloud !== undefined && <div className="sg-bt"><button type="button" className="sg-b gold" disabled={busy} onClick={() => void push(false)}>{L('Buluta Kaydet', 'Save to Cloud')}</button><button type="button" className="sg-b" disabled={busy || !cloud} onClick={() => void askPull()}>{L('Buluttan Yükle', 'Load from Cloud')}</button></div>}</section>
      <section className="sg-c"><Head n="disk" title={L('Yerel Yedekler', 'Local Backups')}><span className="sg-ct">{st.backups.length}/{SG.BACKUPS}</span></Head>
        {st.backups.length === 0 && <p>{L('Henüz yedek yok; ilk yedek bir sonraki kayıtta oluşur.', 'No backup yet; the first one appears on the next save.')}</p>}
        {st.backups.map((b) => <div key={b.slot} className="sg-bk"><span>{fmt(b.ts)}</span><button type="button" className="sg-b" aria-label={`${fmt(b.ts)} · ${L('Geri Yükle', 'Restore')}`} onClick={() => void restore(b)}>{L('Geri Yükle', 'Restore')}</button></div>)}</section>
    </div>
    <div className="sg-col"><AccountActions /><LegalLinks />
      <p className="sg-nt">{L('Yedekler yalnız kişisel kariyerini kapsar; resmi klan, sıralama ve sunucu ekonomisi etkilenmez.', 'Backups cover only your personal career; official clan, ranking and server economy are not affected.')}</p></div>
    {conf && <Modal onClose={() => setConf(null)}><b>{L('İki cihaz çakışması', 'Two-device conflict')}</b><div className="sm" style={{ margin: '6px 0' }}>{L('Bulutta bu cihazdan farklı bir kayıt var. Hangisini tutmak istiyorsun? Diğeri yedeklenir, silinmez.', 'The cloud holds a different save than this device. Which to keep? The other is backed up, not deleted.')}</div>
      {conf.remote && <div className="sm mut">{L('Bulut', 'Cloud')}: {when(conf.remote.savedAt)} | {L('Bu cihaz', 'This device')}: {st.lastOkAt ? when(st.lastOkAt) : '-'}</div>}
      <div className="row" style={{ gap: 6, marginTop: 8 }}><button className="btn" disabled={busy} onClick={pull}>{L('Bulutu al', 'Use cloud')}</button><button className="btn sec" disabled={busy} onClick={() => push(true)}>{L('Bu cihazı tut', 'Keep this device')}</button></div></Modal>}
  </div></Page>);
}

function LegalLinks() {
  const base = serverUrl(); const go = (p: string) => OA.openExternal(`${base}${p}`);
  return (<section className="sg-c"><Head n="doc" title={L('Yasal Bilgiler', 'Legal')} />
    <Row n="shield" text={L('Gizlilik Politikası', 'Privacy Policy')} disabled={!base} onClick={() => go('/gizlilik')} />
    <Row n="doc" text={L('Kullanım Koşulları ve Topluluk Kuralları', 'Terms and Community Rules')} disabled={!base} onClick={() => go('/kosullar')} />
    <Row n="web" text={L('Hesap Silme Sayfası (Web)', 'Account Deletion Page (Web)')} disabled={!base} onClick={() => go('/hesap-sil')} /></section>);
}
function AccountActions() {
  const notify = useStore((x) => x.notify), root = useStore((x) => x.root); const [pw, setPw] = useState(''), [conf, setConf] = useState(''), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [prov, setProv] = useState<{ google: boolean; facebook: boolean }>({ google: false, facebook: false }), [idents, setIdents] = useState<string[]>([]), [reauth, setReauth] = useState(false);
  const sess = getSess(); useEffect(() => { if (!open || !sess) return; void OA.providers().then(setProv); void OA.identities().then((r) => setIdents((r?.identities || []).map((i) => i.provider))); }, [open]);
  if (!sess) return null;
  const outAll = async () => { if (!(await askConfirm(L('Tüm cihazlardaki oturumların kapatılsın mı? Bu telefon dahil her cihazda yeniden giriş yapman gerekir. Kulübün silinmez.', 'Sign out on all devices? You will need to sign in again everywhere, including here. Your club is not deleted.'), { ok: L('Çıkış Yap', 'Sign out') }))) return; setBusy(true); const r = await api('POST', '/api/logout-all'); setBusy(false); if (r.ok) { markSignedOut(); setSess(null); notify(L('Tüm cihazlardaki oturumlar kapatıldı', 'Signed out on all devices')); root('auth'); } else notify(L('İşlem başarısız', 'Failed')); };
  const okConf = ['SİL', 'SIL', 'DELETE'].includes(conf.trim().toUpperCase());
  const finish = (r: { ok: boolean; data?: any }) => { setBusy(false); if (r.ok) { markSignedOut(); setSess(null); setOpen(false); notify(L('Çevrimiçi hesabın ve verilerin silindi; yerel kayıt cihazında duruyor', 'Online account and data deleted; local save stays on this device')); } else notify(r.data?.error === 'bad_credentials' ? L('Şifre yanlış', 'Wrong password') : r.data?.error === 'reauth_required' ? L('Önce Google/Facebook doğrulaması yap', 'Verify with Google/Facebook first') : L('Silinemedi', 'Could not delete')); };
  const del = async () => { setBusy(true); finish(await api('DELETE', '/api/account', { password: pw, confirm: conf })); };
  const viaProvider = async (p: 'google' | 'facebook') => { setBusy(true); const r = await OA.run(p, 'reauth', { v: false }); if (r.kind !== 'reauth') { setBusy(false); notify(L('Doğrulama tamamlanmadı', 'Verification not completed')); return; } setReauth(true); finish(await api('DELETE', '/api/account', { reauth: true, confirm: conf })); };
  const social = (['google', 'facebook'] as const).filter((p) => idents.includes(p) && prov[p]);
  return (<section className="sg-c"><Head n="shield" title={L('Hesap Güvenliği', 'Account Security')} />
    <Row n="out" text={L('Tüm Cihazlardan Çıkış', 'Sign Out Everywhere')} disabled={busy} onClick={() => void outAll()} />
    <Row n="trash" red text={L('Hesabı Sil', 'Delete Account')} onClick={() => setOpen(true)} />
    {open && <Modal onClose={() => setOpen(false)}><b>{L('Hesabı kalıcı sil', 'Delete account permanently')}</b><p className="sm mut">{L('Sunucudaki hesap, bulut kaydı ve yedekler, klan üyeliği, arkadaşlar ve pazar ilanların silinir. Klan lideriysen liderlik en yüksek rütbeli üyeye devredilir. Mali/güvenlik kayıtları kişisel ad olmadan anonim saklanır. Bu cihazdaki yerel kayıt silinmez. Geri alınamaz.', 'Server account, cloud saves and backups, clan membership, friends and market listings are deleted. Clan leadership passes to the highest-ranked member. Financial/security records are kept anonymously. The local save stays. This cannot be undone.')}</p>
      <input value={conf} onChange={(e) => setConf(e.target.value)} placeholder={L('Onay için SİL yazın', 'Type DELETE to confirm')} />
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder={L('Şifre (Google/Facebook hesabıysan boş bırak)', 'Password (leave empty for Google/Facebook)')} style={{ marginTop: 6 }} />
      {social.map((p) => <button key={p} className="btn sec full" style={{ marginTop: 6, minHeight: 44 }} disabled={busy || !okConf || reauth} onClick={() => viaProvider(p)}>{L(p === 'google' ? 'Google ile doğrula ve sil' : 'Facebook ile doğrula ve sil', p === 'google' ? 'Verify with Google and delete' : 'Verify with Facebook and delete')}</button>)}
      <div className="row" style={{ gap: 6, marginTop: 8 }}><button className="btn sec" style={{ minHeight: 44 }} onClick={() => setOpen(false)}>{L('Vazgeç', 'Cancel')}</button><button className="btn danger" style={{ minHeight: 44 }} disabled={busy || pw.length < 1 || !okConf} onClick={del}>{L('Sil', 'Delete')}</button></div></Modal>}</section>);
}
