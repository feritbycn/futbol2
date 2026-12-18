// V4.3.21 — Ayarlar > Moderatör Başvurusu ekranı ve moderatör görev ekranı.
import React, { useEffect, useRef, useState } from 'react';
import { Select } from '../ui/Select';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { useStore } from '../game/store';
import { Page } from './main';
import { askConfirm } from '../ui/confirmBox';
import { Modal } from '../ui/common';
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

const ERRS: Record<string, string> = { closed: 'Moderatör alımları şu anda kapalı.', not_eligible: 'Başvuru koşullarını henüz sağlamıyorsun.', already_applied: 'Zaten aktif bir başvurun var.', already_staff: 'Zaten yönetim ekibindesin.', reapply_wait: 'Yeniden başvuru için bekleme süresi dolmadı.', adult_required: '18 yaş ve üzeri olduğunu onaylamalısın.', rules_required: 'Moderatörlük kurallarını kabul etmelisin.', 'invalid:why': 'Neden moderatör olmak istediğini yaz (en az 10 karakter).', 'invalid:daily': 'Günlük süreyi seç.', 'invalid:exp': 'Deneyim alanı en fazla 500 karakter olabilir.', 'invalid:note': 'Not en fazla 500 karakter olabilir.', not_found: 'Başvuru bulunamadı.', too_many: 'Çok fazla istek; biraz bekle.' };
const DAILY = ['30 dakika', '1 saat', '2 saat', '3 saat', '4 saat ve üzeri'];
const valOf = (c: any) => (c.key === 'level' ? `${c.cur}/${c.req}` : c.key === 'age' ? `${c.cur}/${c.req} gün` : c.key === 'active' ? `${c.cur}/${c.req} gün` : c.key === 'registered' ? (c.ok ? 'Kayıtlı' : c.have) : c.key === 'penalty' ? (c.ok ? 'Temiz' : c.have) : c.have);
const LABEL: Record<string, string> = { registered: 'Kayıtlı hesap', level: 'Menajer seviyesi', age: 'Hesap yaşı', active: 'Son 7 günde aktiflik', penalty: 'Ceza durumu' };

export function ModApplyScreen() {
  const save = useStore((s) => s.save as any); const [m, setM] = useState<any>(null); const [err, setErr] = useState('');
  const load = async (sync = false) => {
    if (sync && save && getSess()) await api('POST', '/api/me/level', { level: save.managerLevel, xp: save.xp ?? 0 }); // sunucu doğrulamalı seviye güncel olsun
    const r = await api<any>('GET', '/api/modapp/me'); if (r.ok) { setM(r.data); setErr(''); } else setErr(r.status === 401 || !getSess() ? L('Başvuru için çevrimiçi hesapla giriş yapmalısın.', 'Sign in with an online account to apply.') : L('Başvuru bilgisi alınamadı.', 'Could not load.'));
  };
  useEffect(() => { void load(true); const i = setInterval(() => { if (!document.hidden) void load(false); }, 30_000); const v = () => { if (!document.hidden) void load(false); }; document.addEventListener('visibilitychange', v); return () => { clearInterval(i); document.removeEventListener('visibilitychange', v); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Page title={L('Moderatör Başvurusu', 'Moderator Application')} back><ModApplyView m={m} err={err} load={load} /></Page>;
}
/** Sayfa gövdesi (saf görünüm; veri üst bileşenden gelir). */
export function ModApplyView({ m, err: err0, load }: { m: any; err: string; load: (sync?: boolean) => Promise<void> }) {
  const save = useStore((s) => s.save as any); const club = save?.club; const [err1, setErr] = useState(''); const err = err1 || err0; const [busy, setBusy] = useState(false); const [rep, setRep] = useState(''); const [rulesOpen, setRulesOpen] = useState(false);
  const [f, setF] = useState({ daily: '2 saat', exp: '', why: '', note: '', adult: false, rules: false }); const sub = useRef(false);
  const checks: any[] = m?.checks || []; const done = checks.filter((c) => c.ok).length; const left = checks.length - done; const pub = m?.pub; const cur = m?.current; const last = m?.last; const open = !!pub?.open; const eligible = !!m?.eligible; const acct = m?.acct || {};
  const noteMax = Math.min(500, pub?.noteMax || 500); const canSend = open && eligible && !cur && !(m?.reapplyAt > Date.now()) && f.why.trim().length >= 10 && f.adult && f.rules;
  const send = async () => { if (busy || sub.current || !canSend) return; sub.current = true; setBusy(true); setErr(''); const r = await api<any>('POST', '/api/modapp/apply', f); setBusy(false); sub.current = false; if (r.ok) { setF({ ...f, exp: '', why: '', note: '' }); void load(false); } else setErr(ERRS[r.data?.error] || L('Başvuru gönderilemedi.', 'Could not submit.')); };
  const cancel = async (id: string) => { if (!(await askConfirm(L('Başvurunu geri çekmek istiyor musun?', 'Withdraw your application?')))) return; await api('POST', '/api/modapp/cancel', { id }); void load(false); };
  const reply = async (id: string) => { if (rep.trim().length < 2) return; const r = await api<any>('POST', '/api/modapp/reply', { id, text: rep }); if (r.ok) { setRep(''); void load(false); } else setErr(L('Yanıt gönderilemedi.', 'Could not send.')); };
  const StatusCard = ({ a, active }: { a: any; active: boolean }) => <div className="mp-card mp-st"><div className="mp-sth"><b>{L('Başvurum', 'My application')} #{a.n}</b><span className="mda-badge" style={{ color: STATE_COL[a.state] }}>{a.stateTr}</span></div>
    <p className="sm mut" style={{ margin: '4px 0' }}>{L('Gönderilme', 'Submitted')}: {fd(a.at)}{a.updatedAt !== a.at ? <> · {L('Son güncelleme', 'Updated')}: {fd(a.updatedAt)}</> : null}</p>
    {a.state === 'rejected' && a.reason && <div className="mda-q"><b className="sm">{L('Ret gerekçesi', 'Reason')}:</b> {a.reason}</div>}
    {(a.info || []).map((x: any, i: number) => <div key={i} className="mda-q"><b className="sm">{L('Yönetimden', 'From staff')}:</b> {x.text}{x.reply && <div className="sm mut">{L('Yanıtın', 'Your reply')}: {x.reply}</div>}</div>)}
    {active && a.state === 'info' && <div className="col" style={{ gap: 6 }}><textarea className="mda-in" rows={2} maxLength={600} value={rep} onChange={(e) => setRep(e.target.value)} placeholder={L('Yanıtını yaz', 'Write your reply')} /><button className="btn sm" onClick={() => void reply(a.id)}>{L('Yanıtı Gönder', 'Send reply')}</button></div>}
    {active && <button className="btn sec sm" style={{ minHeight: 40, marginTop: 8 }} onClick={() => void cancel(a.id)}>{L('Başvuruyu Geri Çek', 'Withdraw')}</button>}</div>;
  const reward = pub?.maxReward > 0 ? `${L('Haftalık', 'Up to')} ${Number(pub.maxReward).toLocaleString('tr-TR')} ${L('Altına kadar', 'Gold weekly')}` : '';
  return (
    <div className="mp-wrap span2">
      <div className="mp-hero"><img className="mp-logo" src={MOD_LOGO} alt="" width={48} height={48} />
        <div className="mp-ht"><b>{L('Moderatör Ekibimize Katıl', 'Join our moderator team')}</b><span>{L('Oyun topluluğumuza katkı sağla, performansına göre ödül kazan.', 'Support our community and earn rewards for your performance.')}</span>
          <span className="mp-rw">{reward && <em>{reward}</em>}<small>{L('Ödül, performansa ve yönetim onayına bağlıdır.', 'Rewards depend on performance and management approval.')}</small></span></div>
        {m && !m.isMod && <span className={`mp-pill ${open ? 'on' : 'off'}`}><i />{open ? L('Alım Açık', 'Open') : L('Alım Kapalı', 'Closed')}</span>}</div>
      {err && <div className="mp-card"><p className="sm" style={{ color: '#ff8b84', margin: 0 }}>{err}</p></div>}
      {!m && !err && <p className="mut">…</p>}
      {m?.isMod && <><div className="mp-card"><p style={{ margin: 0 }}><b>{L('Moderatörsün.', 'You are a moderator.')}</b> {L('Yönetim ekibine hoş geldin; haftalık performansın aşağıda.', 'Welcome to the team.')}</p></div><Duty /></>}
      {m && !m.isMod && <div className="mp-grid">
        <div className="mp-card mp-req"><div className="mp-rh"><b>{L('Başvuru Koşulları', 'Requirements')}</b><span aria-label={`${done}/${checks.length} ${L('koşul tamamlandı', 'met')}`}>{done}/{checks.length}</span></div>
          <div className="mp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={checks.length} aria-valuenow={done}><i style={{ width: `${checks.length ? Math.round((done / checks.length) * 100) : 0}%` }} /></div>
          {checks.map((c) => <div key={c.key} className="mp-row"><Tick ok={c.ok} /><span className="mp-rl">{LABEL[c.key] || c.label}</span><b className={c.ok ? 'ok' : 'no'}>{valOf(c)}</b></div>)}
          {(() => { const lv = checks.find((c) => c.key === 'level'); return lv && save && Number(save.managerLevel) !== Number(lv.cur) ? <p className="sm mut mp-lvn">{L(`Başvuruda sunucu doğrulamalı seviyen (${lv.cur}) kullanılır; üst çubuktaki seviye cihazındaki kayıttır (${save.managerLevel}). Senkron günlük sınırla yapılır.`, 'The server-verified level is used.')}</p> : null; })()}
        </div>
        <div className="mp-side">
          {cur ? <StatusCard a={cur} active /> : <>
            {!open && <div className="mp-card mp-lock"><svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg><b>{L('Moderatör alımları şu anda kapalı.', 'Recruitment is closed.')}</b><span className="sm mut">{L('Alım açıldığında duyuru göreceksin.', 'You will see an announcement when it opens.')}</span></div>}
            {open && !eligible && <div className="mp-card mp-lock"><svg width="30" height="30" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg><b>{L('Henüz başvuruya uygun değilsin.', 'You are not eligible yet.')}</b><span className="sm mut">{L(`Kalan ${left} koşulu tamamladığında başvuru formun açılacak.`, `Complete the remaining ${left} requirements to unlock the form.`)}</span><button className="btn sm" disabled>{L('Başvuruyu Gönder', 'Submit')}</button></div>}
            {open && eligible && m?.reapplyAt > Date.now() && <div className="mp-card mp-lock"><b>{L('Yeniden başvuru için beklemelisin.', 'Please wait before reapplying.')}</b><span className="sm mut">{fd(m.reapplyAt)}</span></div>}
            {open && eligible && !(m?.reapplyAt > Date.now()) && <div className="mp-card mp-form"><div className="mp-fh"><b>{L('Başvuru formu', 'Application form')}</b><span className="mp-ok">{L('Başvuruya Uygun', 'Eligible')}</span></div>
              <div className="mp-fb" onFocus={(e) => { const t = e.target as HTMLElement; if (/^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName)) setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250); }}>
                <div className="mp-auto"><span><small>{L('Kulüp', 'Club')}</small><b>{club?.name || acct.team || '—'}</b></span><span><small>{L('Menajer seviyesi', 'Level')}</small><b>{acct.level ?? '—'}</b></span><span><small>{L('Hesap yaşı', 'Account age')}</small><b>{acct.ageDays ?? '—'} {L('gün', 'd')}</b></span></div>
                <label className="mda-l">{L('Günlük ayırabileceğin süre', 'Daily time')}<Select className="mda-in" value={f.daily} onChange={(e) => setF({ ...f, daily: e.target.value })}>{DAILY.map((x) => <option key={x} value={x}>{x}</option>)}</Select></label>
                <label className="mda-l">{L('Moderatörlük deneyimin (isteğe bağlı)', 'Experience (optional)')}<textarea className="mda-in" rows={2} maxLength={500} value={f.exp} onChange={(e) => setF({ ...f, exp: e.target.value })} /><small className="mut">{f.exp.length}/500</small></label>
                <label className="mda-l">{L('Neden moderatör olmak istiyorsun?', 'Why do you want to be a moderator?')} *<textarea className="mda-in" rows={3} maxLength={1000} value={f.why} onChange={(e) => setF({ ...f, why: e.target.value })} /><small className="mut">{f.why.length}/1000</small></label>
                <label className="mda-l">{L('Eklemek istediğin not (isteğe bağlı)', 'Note (optional)')}<textarea className="mda-in" rows={2} maxLength={noteMax} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /><small className="mut">{f.note.length}/{noteMax}</small></label>
                <label className="mda-chk"><input type="checkbox" checked={f.adult} onChange={(e) => setF({ ...f, adult: e.target.checked })} /><span>{L('18 yaş ve üzerindeyim.', 'I am 18 or older.')}</span></label>
                <label className="mda-chk"><input type="checkbox" checked={f.rules} onChange={(e) => setF({ ...f, rules: e.target.checked })} /><span>{L('Moderatörlük kurallarını okudum ve kabul ediyorum.', 'I have read and accept the moderator rules.')} <button type="button" className="mp-link" onClick={(e) => { e.preventDefault(); setRulesOpen(true); }}>{L('Kuralları oku', 'Read rules')}</button></span></label>
              </div>
              <div className="mp-ff"><button className="mp-send" disabled={busy || !canSend} onClick={() => void send()}>{L('Başvuruyu Gönder', 'Submit application')}</button></div></div>}
            {last && !cur && <StatusCard a={last} active={false} />}
          </>}
        </div>
      </div>}
      {rulesOpen && <Modal onClose={() => setRulesOpen(false)}><h3 className="gold" style={{ marginTop: 0 }}>{L('Moderatörlük kuralları', 'Moderator rules')}</h3><ol className="mp-rules">{(pub?.rules || []).map((x: string, i: number) => <li key={i}>{x}</li>)}</ol><button className="btn full" onClick={() => setRulesOpen(false)}>{L('Tamam', 'OK')}</button></Modal>}
    </div>
  );
}
