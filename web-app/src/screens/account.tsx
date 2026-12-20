import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { useStore } from '../game/store';
import * as G from '../game/state';
import * as SG from '../game/saveguard';
import * as CS from '../game/cloudsave';
import * as O from '../game/oauthClient';
import { getSess } from '../game/online';
import { useAccountConnection, accountConnectionMessage } from '../game/accountConnection';
import { Page } from './main';
import { showResult } from '../game/resultMgr';
import { takePendingConflict } from '../game/accountFlow';
import { SignOutDialog } from '../ui/SignOutDialog';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const N = (n?: number) => (n === undefined || n === null ? '—' : Number(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB'));
const T = (t?: number) => (t ? new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB') : '—');
const PN: Record<O.Provider, string> = { google: 'Google', facebook: 'Facebook' };
const PI: Record<O.Provider, string> = { google: 'G', facebook: 'f' };

/** Karşılaştırma kartı: hangi hesapla devam edileceği bilinsin diye iki tarafın gerçek bilgileri yan yana. */
export function AccountCard({ title, sub, d }: { title: string; sub: string; d: { name: string; level?: number; money?: number; diamonds?: number; gold?: number; club?: string; clan?: string; backup?: number; seen?: number } }) {
  return <div className="card" style={{ flex: '1 1 150px', minWidth: 0 }}><div className="sm mut">{title}</div><b style={{ overflowWrap: 'anywhere' }}>{d.name}</b><div className="sm mut" style={{ marginBottom: 6 }}>{sub}</div>
    <div className="kv2" style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '3px 10px', fontSize: 13 }}>
      <span className="mut">{L('Seviye', 'Level')}</span><b>{N(d.level)}</b><span className="mut">Altın</span><b>{N(d.money)}</b><span className="mut">{L('Elmas', 'Diamonds')}</span><b>{N(d.diamonds)}</b>
      <span className="mut">{L('Takım', 'Team')}</span><b style={{ overflowWrap: 'anywhere' }}>{d.club || '—'}</b><span className="mut">{L('Klan', 'Clan')}</span><b style={{ overflowWrap: 'anywhere' }}>{d.clan || '—'}</b>
      <span className="mut">{L('Son yedek', 'Last backup')}</span><b>{T(d.backup)}</b><span className="mut">{L('Son giriş', 'Last seen')}</span><b>{T(d.seen)}</b></div></div>;
}

/** Hesabım: bağlı hesaplar (Google/Facebook), son yedek, hesap bağla / hesap değiştir. */
export function AccountScreen() {
  const s = useStore((x) => x.save as G.Save), setSave = useStore((x) => x.setSave), notify = useStore((x) => x.notify), root = useStore((x) => x.root);
  const [ids, setIds] = useState<Awaited<ReturnType<typeof O.identities>>>(null), [cloud, setCloud] = useState<CS.CloudMeta | null | 'offline'>('offline'), [wait, setWait] = useState<O.Provider | null>(null), [busy, setBusy] = useState(false);
  const [cmp, setCmp] = useState<{ provider: O.Provider; poll: string; other: O.Summary; mine: O.Summary } | null>(null); const cancel = useRef({ v: false }); const { sess, status, loading, prepare, refresh: retryConnection } = useAccountConnection(); const prov = status?.ok ? status : null;
  const refresh = async () => { const token = getSess()?.token; if (!token) { setIds(null); setCloud('offline'); return; } const [i, c] = await Promise.all([O.identities(), CS.cloudMeta()]); if (getSess()?.token === token) { setIds(i); setCloud(c); } };
  useEffect(() => { setIds(null); setCloud('offline'); void refresh(); }, [sess?.token]);
  useEffect(() => { const pc = takePendingConflict(); if (pc) setCmp(pc); }, []);
  const lm = SG.localMeta(); const has = (p: O.Provider) => ids?.identities.find((i) => i.provider === p);
  const backupNow = async () => { setBusy(true); const r = await CS.cloudPush(CS.knownRev(), false); setBusy(false); if (r.ok) notify(L('Buluta yedeklendi', 'Backed up')); else if (r.error === 'conflict') notify(L('Bulutta daha yeni/farklı kayıt var: Kayıt Güvenliği ekranından seç', 'Cloud differs: choose in Save Safety')); else notify(L('Yedeklenemedi', 'Backup failed')); void refresh(); };
  const connect = async (p: O.Provider) => {
    const ready = await prepare(p); if (!ready.ok) return;
    cancel.current = { v: false }; setWait(p); const r = await O.run(p, 'link', cancel.current); setWait(null);
    if (r.kind === 'cancelled') return; if (r.kind === 'error') return showResult({ tone: 'error', icon: 'info', title: L('Bağlantı kurulamadı', 'Could not link'), reason: { text: O.ERR_TR[r.error] || r.error } });
    if (r.kind === 'linked') { if (r.already) showResult({ tone: 'info', icon: 'info', title: L('Bu hesap zaten bağlı', 'Already linked'), action: L(`${PN[p]} hesabın zaten bağlı.`, 'Already linked.') }); else void O.successSpec(p, 'link').then(showResult); void CS.cloudPush(CS.knownRev(), false).then(refresh); return void refresh(); }
    if (r.kind === 'conflict') setCmp({ provider: p, poll: (r as any).poll, other: r.other, mine: r.mine });
  };
  const [outAsk, setOutAsk] = useState<O.Provider | null>(null);
  const keepDevice = async () => { if (!cmp) return; setBusy(true); const o = await O.resolve(cmp.poll, 'keep_device'); setBusy(false); if (o.kind !== 'linked') return notify(O.ERR_TR[(o as any).error] || L('İşlem başarısız', 'Failed')); setCmp(null); notify(L(`${PN[cmp.provider]} hesabı bu telefondaki ilerlemeye bağlandı`, 'Linked to this progress')); void CS.cloudPush(CS.knownRev(), false).then(refresh); };
  const keepServer = async () => { if (!cmp) return; setBusy(true); const o = await O.resolve(cmp.poll, 'keep_server'); if (o.kind !== 'login') { setBusy(false); return notify(O.ERR_TR[(o as any).error] || L('İşlem başarısız', 'Failed')); }
    const r = await O.switchAccount(o); setBusy(false); if (!r.ok) { setCmp(null); return notify(L('Hesap geçişi tamamlanmadı. Yeniden Google ile giriş yapabilirsin. Neden: ', 'Account switch failed. Sign in again. Reason: ') + (O.ERR_TR[r.err || ''] || r.err || '')); } setCmp(null); if (r.json) { setSave(JSON.parse(r.json)); notify(L(`${o.user.username} hesabına geçildi (önceki ilerleme yedeklendi)`, 'Switched account (previous progress backed up)')); root('home'); } };
  const mineD = { name: s.club?.name || '—', level: s.managerLevel, money: Math.trunc((s as any).money || 0), diamonds: Math.trunc((s as any).diamonds || 0), gold: Math.trunc((s as any).gold || 0), club: s.club?.name, clan: cmp?.mine.clan, backup: cloud && cloud !== 'offline' ? cloud.savedAt : cmp?.mine.lastBackup, seen: Date.now() };
  return <Page title={L('Hesabım', 'My account')} back>
    {!sess && <div className="card sm" role="status">{loading ? L('Çevrimiçi oturum hazırlanıyor…', 'Preparing online session…') : status && !status.ok ? accountConnectionMessage(status.error, getLang() === 'tr') : L('Yerel hesabın cihazında kayıtlı. Bağlanmak için Google ile oturum açabilirsin.', 'Your local account is saved on this device. Sign in with Google to connect.')}<button className="btn sec full" style={{ marginTop: 8 }} disabled={loading} onClick={() => void retryConnection(true)}>{L('Tekrar bağlan', 'Retry connection')}</button></div>}
    {<div className="card"><div className="row" style={{ gap: 8 }}><b>{s.club?.name || L('Hesap', 'Account')}</b><span className="sp" /><span className="chip">{(ids?.identities.length ?? 0) > 0 || (!s.guest && ids?.summary.guest === false) ? L('Kayıtlı', 'Registered') : L('Misafir', 'Guest')}</span></div>
      <div className="sm mut" style={{ marginTop: 4 }}>{L('Son bulut yedeği', 'Last cloud backup')}: <b>{cloud === 'offline' ? L('bağlantı bekleniyor', 'awaiting connection') : cloud ? T(cloud.savedAt) : L('henüz yok', 'none yet')}</b> · {L('Son yerel kayıt', 'Last local save')}: <b>{T(lm?.ts)}</b></div>
      <button className="btn sec full" style={{ marginTop: 8 }} disabled={!sess || busy || loading} onClick={backupNow}>{busy ? '…' : L('Şimdi buluta yedekle', 'Back up now')}</button></div>}
    {!cmp && <div className="card"><b>{L('Bağlı hesaplar', 'Linked accounts')}</b><div className="sm mut" style={{ margin: '4px 0 8px' }}>{L('Google veya Facebook ile bağlarsan telefon değiştirdiğinde ya da oyunu silip kurduğunda ilerlemen geri gelir.', 'Link an account to recover your progress on a new phone.')}</div>
      {(['google', 'facebook'] as O.Provider[]).map((p) => { const i = has(p); return <div key={p} className="row" style={{ gap: 8, padding: '6px 0', borderTop: '1px solid var(--line, #1b2a5a)' }}><b style={{ width: 22, textAlign: 'center' }}>{PI[p]}</b><div style={{ flex: 1, minWidth: 0 }}><div>{PN[p]}</div><div className="sm mut">{i ? `✓ ${L('bağlı', 'linked')}${i.email ? ' · ' + i.email : ''}` : prov?.[p] ? L('bağlı değil', 'not linked') : !prov ? L('bağlantı bekleniyor', 'awaiting connection') : L('şu an etkin değil', 'not enabled')}</div></div>
        {i && <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}><button className="btn sm" disabled={!!wait || busy} onClick={() => setOutAsk(p)}>{L('Çıkış Yap', 'Sign out')}</button></span>}
        {!i && (p === 'google' || prov?.[p]) && <button className="btn sm" disabled={!!wait || busy || loading} onClick={() => connect(p)}>{p === 'google' ? L('Google ile oturum aç', 'Sign in with Google') : L('Bağla / giriş yap', 'Link / sign in')}</button>}</div>; })}
      {loading && sess && <div className="sm mut" role="status">{L('Sunucu bağlantısı kontrol ediliyor…', 'Checking server connection…')}</div>}
      {!loading && sess && status && !status.ok && <div className="sm mut" role="status">{accountConnectionMessage(status.error, getLang() === 'tr')}</div>}
      {outAsk && <SignOutDialog provider={PN[outAsk]} onClose={() => setOutAsk(null)} onDone={() => { setOutAsk(null); notify(L('Çıkış yapıldı. Kulübün ve bağlantın korundu.', 'Signed out.')); root('auth'); }} />}
      {wait && <div className="card" role="status" style={{ marginTop: 8 }}><b>{PN[wait]}</b><div className="sm mut">{L('Tarayıcıda girişi tamamla; bitince buraya dön. Otomatik devam edilir.', 'Finish in the browser, then return here.')}</div><button className="btn sec sm" style={{ marginTop: 6 }} onClick={() => { cancel.current.v = true; }}>{L('Vazgeç', 'Cancel')}</button></div>}
      <div className="sm mut" style={{ marginTop: 8 }}>{L('Daha önce başka telefonda bağladığın bir hesapla giriş yaparsan iki hesabın bilgileri yan yana gösterilir; hangisiyle devam edeceğini sen seçersin.', 'If the account was linked before, both are shown side by side and you choose.')}</div></div>}
    {cmp && <div className="card" role="dialog" aria-label={L('Hangi hesapla devam?', 'Which account?')}><b>{L('Hangi hesapla devam etmek istiyorsun?', 'Which account do you want to continue with?')}</b>
      <div className="sm mut" style={{ margin: '4px 0 8px' }}>{L(`Bu ${PN[cmp.provider]} hesabı daha önce başka bir oyun hesabına bağlanmış. İki hesap aşağıda; hiçbiri silinmez.`, 'This account is already linked elsewhere. Nothing is deleted.')}</div>
      <div className="row" style={{ gap: 8, alignItems: 'stretch', flexWrap: 'wrap' }}><AccountCard title={L('📱 Bu telefondaki hesap', '📱 This phone')} sub={L('şu an oynadığın', 'currently playing')} d={mineD} />
        <AccountCard title={`${PI[cmp.provider]} ${PN[cmp.provider]} ${L('hesabındaki (sunucu)', 'account (server)')}`} sub={cmp.other.guest === false ? L('kayıtlı hesap', 'registered') : L('misafir hesap', 'guest')} d={{ name: cmp.other.username, level: cmp.other.level, money: cmp.other.money, diamonds: cmp.other.diamonds, gold: cmp.other.gold, club: cmp.other.club, clan: cmp.other.clan, backup: cmp.other.lastBackup, seen: cmp.other.lastSeen }} /></div>
      <button className="btn full" style={{ marginTop: 10 }} disabled={busy} onClick={keepDevice}>{L('📱 Bu telefondaki ilerlemeyle devam et', '📱 Keep this phone’s progress')}</button>
      <div className="sm mut" style={{ margin: '2px 0 8px' }}>{L(`${PN[cmp.provider]} bu telefondaki hesaba bağlanır; diğer hesapla bağı kopar (verisi silinmez).`, 'The login moves to this account; the other is detached, not deleted.')}</div>
      <button className="btn sec full" disabled={busy || !cmp.other.lastBackup} onClick={keepServer}>{L(`${PI[cmp.provider]} ${PN[cmp.provider]} hesabındaki ilerlemeyle devam et`, 'Switch to the linked account')}</button>
      <div className="sm mut" style={{ margin: '2px 0 0' }}>{cmp.other.lastBackup ? L('Telefondaki mevcut ilerleme önce mevcut hesabın bulutuna yedeklenir, sonra seçtiğin hesabın kaydı yüklenir.', 'Your current progress is backed up first.') : L('Bu hesapta bulut yedeği yok; geçiş yapılamaz.', 'That account has no cloud backup; cannot switch.')}</div>
      <button className="btn sec sm" style={{ marginTop: 8 }} disabled={busy} onClick={() => setCmp(null)}>{L('Vazgeç', 'Cancel')}</button></div>}
  </Page>;
}
