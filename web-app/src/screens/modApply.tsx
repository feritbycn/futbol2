// V4.3.21 — Ayarlar > Moderatör Başvurusu ekranı ve moderatör görev ekranı.
import React, { useEffect, useState } from 'react';
import { Select } from '../ui/Select';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { useStore } from '../game/store';
import { Page } from './main';
import { askConfirm } from '../ui/confirmBox';
import { L, STATE_COL, fd, Tick, MOD_LOGO, infoText } from '../ui/ModApplyUi';
function Duty() {
  const [d, setD] = useState<any>(null);
  useEffect(() => { void api<any>('GET', '/api/modapp/duty').then((r) => { if (r.ok) setD(r.data); }); }, []);
  if (!d) return null;
  return <div className="card mdd">
    <b className="gold">{L('Moderatör Görev Ekranı', 'Moderator duty')}</b>
    <div className="mdd-top"><div className="mdd-sc"><b>{d.score}</b><small>/100</small></div><div className="sm mut">{L('Bu haftaki tahmini performans puanın', 'Your estimated score this week')}{d.rewardOn ? <><br />{L('Tahmini ödül dilimi', 'Estimated tier')}: <b>{d.gold.toLocaleString('tr-TR')} {L('Altın', 'Gold')}</b></> : null}</div></div>
    {d.comps.map((c: any) => <div key={c.key} className="mdd-r"><span>{c.label}</span><span className="mdd-bar"><i style={{ width: `${Math.round((c.value / c.max) * 100)}%` }} /></span><b>{c.value}/{c.max}</b></div>)}
    <div className="mdd-g"><div><b>{d.metrics.activeDays}</b><small>{L('Aktif gün', 'Active days')}</small></div><div><b>{d.metrics.reviewed}</b><small>{L('İncelenen şikâyet', 'Reports reviewed')}</small></div><div><b>{d.metrics.successful}</b><small>{L('Başarılı destek', 'Successful')}</small></div><div><b>{d.metrics.mistakes}</b><small>{L('Hata', 'Mistakes')}</small></div></div>
    <p className="sm mut">{L('Ödül durumu: haftalık ödül hafta sonunda yönetim onayıyla verilir; onaylanınca bildirim gelir ve "Ödülü Al" ile alırsın. Ödül garanti değildir.', 'Weekly rewards are granted after management approval; you will be notified and can claim them. Rewards are not guaranteed.')}</p>
    <b className="sm">{L('Geçmiş ödüller', 'Past rewards')}</b>
    {d.past.length ? d.past.map((p: any) => <div key={p.wk} className="mdd-r"><span>{L('Hafta', 'Week')} {p.wk}</span><span className="sm mut">{p.score}/100</span><b>{p.gold > 0 ? `${p.gold.toLocaleString('tr-TR')} ${L('Altın', 'Gold')}` : L('Ödül yok', 'No reward')}</b></div>) : <p className="sm mut">{L('Henüz değerlendirilmiş hafta yok.', 'No evaluated week yet.')}</p>}
  </div>;
}

export function ModApplyScreen() {
  const club = useStore((s) => s.save?.club); const [m, setM] = useState<any>(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [ok, setOk] = useState(''); const [rep, setRep] = useState('');
  const [f, setF] = useState({ daily: '2 saat', exp: '', why: '', handling: '', note: '', adult: false });
  const load = async () => { const r = await api<any>('GET', '/api/modapp/me'); if (r.ok) { setM(r.data); setErr(''); } else setErr(r.status === 401 || !getSess() ? L('Başvuru için çevrimiçi hesapla giriş yapmalısın.', 'Sign in with an online account to apply.') : L('Bilgiler alınamadı. Tekrar dene.', 'Could not load.')); };
  useEffect(() => { void load(); }, []);
  const ERR: Record<string, string> = { closed: 'Moderatör alımı şu an kapalı.', not_eligible: 'Başvuru koşullarını henüz sağlamıyorsun.', already_applied: 'Zaten aktif bir başvurun var.', already_staff: 'Zaten yönetim ekibindesin.', reapply_wait: 'Önceki başvurunun reddinden sonra yeniden başvurmak için beklemelisin.', adult_required: '18 yaş ve üzeri olduğunu onaylamalısın.', 'invalid:why': 'Neden moderatör olmak istediğini en az 20 karakterle anlat.', 'invalid:handling': 'İhlalleri nasıl ele alacağını en az 20 karakterle anlat.', 'invalid:note': 'Not çok uzun.', 'invalid:daily': 'Günlük aktif süreyi seç.' };
  const send = async () => { if (busy) return; setBusy(true); setErr(''); const r = await api<any>('POST', '/api/modapp/apply', f); setBusy(false); if (r.ok) { setOk(L('Başvurun alındı. Durumunu bu ekrandan takip edebilirsin.', 'Application received.')); void load(); } else setErr(ERR[r.data?.error] || L('Başvuru gönderilemedi.', 'Could not submit.')); };
  const cancel = async (id: string) => { if (!(await askConfirm(L('Başvurun iptal edilsin mi?', 'Cancel your application?')))) return; await api('POST', '/api/modapp/cancel', { id }); void load(); };
  const reply = async (id: string) => { if (rep.trim().length < 2) return; const r = await api<any>('POST', '/api/modapp/reply', { id, text: rep }); if (r.ok) { setRep(''); void load(); } else setErr(L('Yanıt gönderilemedi.', 'Could not send.')); };
  const checks: any[] = m?.checks || []; const allOk = checks.every((c) => c.ok); const cur = m?.current; const last = m?.last; const pub = m?.pub; const lvl = checks.find((c) => c.key === 'level')?.have, age = checks.find((c) => c.key === 'age')?.have;
  const noteMax = pub?.noteMax || 500; const canSend = !!pub?.open && allOk && !cur && !(m?.reapplyAt > Date.now()) && f.why.trim().length >= 20 && f.handling.trim().length >= 20 && (!pub?.req?.adult || f.adult);
  return <Page title={L('Moderatör Başvurusu', 'Moderator Application')} back>
    <div className="mda mda-big"><img className="mda-logo" src={MOD_LOGO} alt="" width={92} height={92} /><div className="mda-b"><b className="mda-t">{L('Moderatör Başvurusu', 'Moderator Application')}</b><p className="mda-p">{infoText(pub?.maxReward || 0)}</p>{pub?.maxReward > 0 && <p className="sm mut" style={{ margin: 0 }}>{L('Ödül garanti değildir; haftalık performansa ve yönetim onayına bağlıdır.', 'Rewards are performance-based and not guaranteed.')}</p>}</div></div>
    {err && <div className="card"><p className="sm" style={{ color: '#ff8b84', margin: 0 }}>{err}</p></div>}
    {ok && <div className="card"><p className="sm" style={{ color: '#4cc38a', margin: 0 }}>{ok}</p></div>}
    {!m && !err && <p className="mut">…</p>}
    {m?.isMod && <><div className="card"><p style={{ margin: 0 }}><b>{L('Moderatörsün.', 'You are a moderator.')}</b> {L('Yönetim ekibine hoş geldin; haftalık performansın aşağıda.', 'Welcome to the team.')}</p></div><Duty /></>}
    {m && !m.isMod && <>
      {!pub?.open && !cur && <div className="card"><p className="sm" style={{ margin: 0 }}>{L('Moderatör alımı şu an kapalı. Alım açıldığında Haberler bölümünde duyuru göreceksin.', 'Recruitment is closed right now.')}</p></div>}
      <div className="card"><b className="gold">{L('Başvuru koşulları', 'Requirements')}</b>{checks.map((c) => <div key={c.key} className="mda-ck"><Tick ok={c.ok} /><span style={{ flex: 1, minWidth: 0 }}>{c.label}<small className="mut" style={{ display: 'block' }}>{L('Gereken', 'Required')}: {c.need}</small></span><b className="sm" style={{ color: c.ok ? '#4cc38a' : '#e0584f' }}>{c.have}</b></div>)}
        {pub?.req?.adult && <div className="mda-ck"><Tick ok={f.adult} /><span style={{ flex: 1 }}>{L('18 yaş ve üzeri', '18 or older')}<small className="mut" style={{ display: 'block' }}>{L('Aşağıdaki formda onaylanır', 'Confirmed in the form below')}</small></span></div>}</div>
      {cur && <div className="card"><div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}><b>{L('Başvurum', 'My application')} #{cur.n}</b><span className="mda-badge" style={{ color: STATE_COL[cur.state], borderColor: STATE_COL[cur.state] }}>{cur.stateTr}</span></div>
        <p className="sm mut" style={{ margin: '4px 0' }}>{L('Gönderilme', 'Sent')}: {fd(cur.at)} • {L('Son güncelleme', 'Updated')}: {fd(cur.updatedAt)}</p>
        {(cur.info || []).map((x: any, i: number) => <div key={i} className="mda-q"><b className="sm">{L('Yönetimden', 'From staff')}:</b> {x.text}{x.reply && <div className="sm mut">{L('Yanıtın', 'Your reply')}: {x.reply}</div>}</div>)}
        {cur.state === 'info' && <div className="col" style={{ gap: 6 }}><textarea className="mda-in" rows={3} maxLength={600} value={rep} onChange={(e) => setRep(e.target.value)} placeholder={L('Yanıtını yaz', 'Write your reply')} /><button className="btn sm" style={{ minHeight: 42 }} disabled={rep.trim().length < 2} onClick={() => void reply(cur.id)}>{L('Yanıtı Gönder', 'Send reply')}</button></div>}
        <button className="btn sec sm" style={{ minHeight: 42, marginTop: 8 }} onClick={() => void cancel(cur.id)}>{L('Başvuruyu İptal Et', 'Cancel application')}</button></div>}
      {!cur && last && <div className="card"><div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}><b>{L('Son başvurum', 'Last application')} #{last.n}</b><span className="mda-badge" style={{ color: STATE_COL[last.state], borderColor: STATE_COL[last.state] }}>{last.stateTr}</span></div>{last.reason && <p className="sm" style={{ margin: '4px 0' }}>{L('Yönetim notu', 'Staff note')}: {last.reason}</p>}{m.reapplyAt > Date.now() && <p className="sm mut" style={{ margin: 0 }}>{L('Yeniden başvuru tarihi', 'You can reapply on')}: {fd(m.reapplyAt)}</p>}</div>}
      {pub?.open && !cur && <div className="card mda-form"><b className="gold">{L('Başvuru formu', 'Application form')}</b>
        <div className="mda-auto"><span><small>{L('Takım', 'Team')}</small><b>{club?.name || '—'}</b></span><span><small>{L('Menajer seviyesi', 'Manager level')}</small><b>{lvl || '—'}</b></span><span><small>{L('Hesap yaşı', 'Account age')}</small><b>{age || '—'}</b></span></div>
        <label className="mda-l">{L('Günlük aktif süre', 'Daily active time')}<Select className="mda-in" value={f.daily} onChange={(e) => setF({ ...f, daily: e.target.value })}>{['1 saat', '2 saat', '3 saat', '4 saat', '5+ saat'].map((x) => <option key={x}>{x}</option>)}</Select></label>
        <label className="mda-l">{L('Daha önce moderatörlük deneyimin var mı? (isteğe bağlı)', 'Previous moderator experience? (optional)')}<input className="mda-in" maxLength={400} value={f.exp} onChange={(e) => setF({ ...f, exp: e.target.value })} /></label>
        <label className="mda-l">{L('Neden moderatör olmak istiyorsun?', 'Why do you want to be a moderator?')}<textarea className="mda-in" rows={3} maxLength={700} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} /></label>
        <label className="mda-l">{L('İhlalleri nasıl ele alırsın?', 'How would you handle violations?')}<textarea className="mda-in" rows={3} maxLength={700} value={f.handling} onChange={(e) => setF({ ...f, handling: e.target.value })} /></label>
        <label className="mda-l">{L('Eklemek istediğin not (isteğe bağlı)', 'Additional note (optional)')}<textarea className="mda-in" rows={2} maxLength={noteMax} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /><small className="mut">{f.note.length}/{noteMax}</small></label>
        {pub?.req?.adult && <label className="mda-chk"><input type="checkbox" checked={f.adult} onChange={(e) => setF({ ...f, adult: e.target.checked })} /><span>{L('18 yaşından büyük olduğumu onaylıyorum.', 'I confirm I am 18 or older.')}</span></label>}
        <button className="btn" style={{ minHeight: 46 }} disabled={busy || !canSend} onClick={() => void send()}>{L('Başvuruyu Gönder', 'Submit application')}</button>
        {!allOk && <p className="sm mut" style={{ margin: 0 }}>{L('Başvuru için tüm koşulları sağlaman gerekiyor.', 'All requirements must be met.')}</p>}</div>}
    </>}
  </Page>;
}
