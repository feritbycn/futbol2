// Aşama 88: Hata & Öneri merkezi. Mevcut destek altyapısının (/api/feedback) modern ekranı; ödül tutarları ve sınırlar sunucudan gelir.
import { useCv, cvDot, IdeasTab, VoteTab, HistTab } from '../ui/CommunityVote';
import { FxTag } from '../ui/FxName';
import { Select } from '../ui/Select';
import { BubbleBox, useBubble } from '../ui/ChatBubble';
import React, { useCallback, useEffect, useState } from 'react';
import { redact } from '@fi/shared';
import { getLang } from '../i18n';
import { api, getSess } from '../game/online';
import { APP_VERSION, PLATFORM } from '../game/version';
import { errorCode } from '../game/support';
import { useFb, pollFb, claimReward } from '../game/feedback';
import { BAL_ICON } from '../ui/balIcons';
import { Ic, showFx } from '../ui/FeedbackUi';
import { useStore } from '../game/store';
import { Page } from './main';
import { shrink } from './support';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const num = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
const EMBLEM = './assets/icons/feedback-emblem.webp';
const ST: Record<string, [string, string, string]> = { new: ['Bekliyor', 'Pending', '#9fb4d9'], triaged: ['İnceleniyor', 'Reviewing', '#60BFFF'], need_info: ['Ek bilgi bekleniyor', 'Info needed', '#FFB84D'], verified: ['Doğrulandı', 'Verified', '#5DDC92'], planned: ['Planlandı', 'Planned', '#C595FF'], dev: ['Geliştiriliyor', 'In development', '#C595FF'], resolved: ['Çözüldü', 'Resolved', '#5DDC92'], rejected: ['Reddedildi', 'Rejected', '#FF7272'], duplicate: ['Tekrarlanan bildirim', 'Duplicate', '#9fb4d9'] };
const SUB: Record<string, [string, string]> = { gameplay: ['Oynanış', 'Gameplay'], match: ['Maç', 'Match'], economy: ['Ekonomi', 'Economy'], ui: ['Arayüz', 'Interface'], account: ['Hesap', 'Account'], performance: ['Performans', 'Performance'], security: ['Güvenlik (özel inceleme)', 'Security (private review)'], social: ['Sosyal / Klan', 'Social / Clan'], other: ['Diğer', 'Other'] };
const SCREENS = ['Ana Sayfa', 'Takımım', 'Maçlar', 'Canlı maç', 'Transfer', 'Antrenman', 'Klan', 'Market', 'Sıralamalar', 'Arkadaşlarım', 'Ayarlar', 'Diğer'];
const KIND: Record<string, [string, string]> = { bug_small: ['Küçük hata', 'Minor bug'], bug_major: ['Önemli hata', 'Major bug'], bug_big: ['Büyük hata', 'Big bug'], bug_critical: ['Kritik hata', 'Critical bug'], idea: ['Yararlı öneri', 'Useful idea'], idea_major: ['Önemli öneri', 'Major idea'], idea_week: ['Haftanın önerisi', 'Idea of the week'] };
const FERR: Record<string, [string, string]> = { link_not_allowed: ['Bağlantı paylaşımı yasaktır. Video bağlantısı yalnızca “Kısa video bağlantısı” alanına eklenebilir.', 'Links are not allowed. Use the video link field only.'], invalid: ['Alanları kontrol et: başlık en az 3, açıklama en az 10 karakter olmalı', 'Check the fields: title min 3, description min 10 chars'], consent_required: ['Görsel için paylaşım onayı gerekli', 'Consent needed for the image'], shot_invalid: ['Görsel png/jpeg/webp olmalı', 'Image must be png/jpeg/webp'], shot_too_large: ['Görsel çok büyük', 'Image is too large'], rate_limited: ['Bugünkü başvuru sınırına ulaştın', 'Daily limit reached'], weekly_limit: ['Bu haftaki başvuru sınırına ulaştın', 'Weekly limit reached'], duplicate: ['Aynı başvuruyu az önce gönderdin', 'You just sent this'], disabled: ['Bu bölüm şu an kapalı', 'This section is closed'], offline: ['Sunucuya ulaşılamadı; bağlantını kontrol et', 'Server unreachable'], no_server: ['Sunucu adresi ayarlı değil', 'No server configured'], unauthorized: ['Oturum açılamadı; tekrar dene', 'Sign-in failed; retry'] };
const errTxt = (r: { status: number; data: any }) => { const c = r.data?.error || (r.status ? String(r.status) : 'ağ'); const m = FERR[c]; return m ? L(...m) : L(`Gönderilemedi (${c}). Tekrar deneyebilirsin.`, `Could not send (${c}). Try again.`); };
const box: React.CSSProperties = { width: '100%', padding: 10, borderRadius: 10, background: '#0a1633', color: '#fff', border: '1px solid #2a4a8a', fontSize: 14, boxSizing: 'border-box' };
const ago = (t: number) => new Date(t).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
async function session(): Promise<boolean> { if (getSess()) return true; try { return await (await import('../game/adminSync')).ensureAccount(); } catch { return false; } }

const StatusChip = ({ s }: { s: string }) => { const x = ST[s] || ST.new; return <span className="fb-chip" style={{ color: x[2], borderColor: `${x[2]}88` }}>{L(x[0], x[1])}</span>; };
const RewardChip = ({ r }: { r: any }) => { if (!r) return null; const gold = <><img src={BAL_ICON.gold} alt="" width={14} height={14} /> {num(r.gold)}{r.dia ? <> + <img src={BAL_ICON.diamond} alt="" width={14} height={14} /> {num(r.dia)}</> : null}</>; if (r.cancelled) return <span className="fb-chip fb-mut">{L('Yetkili tarafından iptal edildi', 'Cancelled by staff')}</span>; if (r.claimed) return <span className="fb-chip fb-gold">{L('Alındı', 'Claimed')} · {gold}</span>; return <span className="fb-chip fb-gold fb-ready">{L('Ödül hazır', 'Reward ready')} · {gold}</span>; };
const ClaimBtn = ({ r, id, onDone }: { r: any; id: string; onDone: () => void }) => {
  const [b, setB] = useState(false), [e, setE] = useState('');
  const go = async (ev: React.MouseEvent) => { if (b) return; setB(true); setE(''); const x = await claimReward(id); if (x.ok) { showFx({ gold: x.gold, dia: x.dia, title: x.title, cat: x.cat }, ev.currentTarget as HTMLElement); onDone(); } else { setE(x.error === 'already_claimed' ? L('Bu ödül zaten alınmış.', 'Already claimed.') : x.error === 'cancelled' ? L('Ödül iptal edilmiş.', 'Reward cancelled.') : L(`Ödül alınamadı (${x.error}). Tekrar dene.`, `Could not claim (${x.error}). Try again.`)); setB(false); } };
  return <><button className="btn fb-claim" disabled={b} onClick={go}>{b ? '…' : L('Ödülü Al', 'Claim reward')}</button>{e && <div className="sm" style={{ color: '#ff9b9b' }}>{e}</div>}</>;
};

function Form({ kind, cfg, onBack, onDone }: { kind: 'bug' | 'idea'; cfg: any; onBack: () => void; onDone: (id: string) => void }) {
  const bug = kind === 'bug'; const subs: string[] = (bug ? cfg?.bugSubs : cfg?.ideaSubs) || ['other'];
  const [sub, setSub] = useState(subs[0]), [title, setTitle] = useState(''), [text, setText] = useState(''), [screen, setScreen] = useState(SCREENS[0]), [steps, setSteps] = useState(''), [benefit, setBenefit] = useState(''), [video, setVideo] = useState(''), [shot, setShot] = useState<string | null>(null), [consent, setConsent] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ok = title.trim().length >= 3 && text.trim().length >= 10 && (!shot || consent) && !busy && (bug ? cfg?.bugOn !== false : cfg?.ideaOn !== false);
  const submit = async () => {
    setBusy(true); setErr('');
    try {
      if (!(await session())) { setErr(L('Sunucu oturumu açılamadı. İnternetini kontrol edip tekrar dene.', 'Could not open a server session.')); return; }
      const code = bug ? errorCode() : null; const body: any = { cat: bug ? 'bug' : 'feature', sub, title: redact(title.trim()), text: redact(text.trim()), ver: APP_VERSION, platform: PLATFORM(), ...(code ? { code } : {}) };
      if (bug) { body.screen = screen; if (steps.trim()) body.steps = redact(steps.trim()); if (video.trim()) body.video = video.trim(); } else if (benefit.trim()) body.benefit = redact(benefit.trim());
      if (shot) { body.shot = shot; body.consent = consent; }
      const r = await api<any>('POST', '/api/feedback', body); if (r.ok) { void pollFb(false); onDone(r.data.id); } else setErr(errTxt(r));
    } finally { setBusy(false); }
  };
  return <div className="fb-form">
    <button className="btn sec sm" onClick={onBack}>← {L('Geri', 'Back')}</button>
    <div className="fb-fh"><img src={EMBLEM} alt="" width={40} height={40} /><div><b>{bug ? L('Hata Bildir', 'Report a Bug') : L('Öneri Gönder', 'Send an Idea')}</b><div className="sm mut">{L('Sürüm ve zaman otomatik kaydedilir. Parola/jeton gibi bilgiler otomatik ayıklanır.', 'Version and time are recorded automatically. Secrets are removed automatically.')} · v{APP_VERSION}</div></div></div>
    {(bug ? cfg?.bugOn : cfg?.ideaOn) === false && <div className="card" style={{ borderColor: '#FF7272' }}>{L('Bu bölüm şu an kapalı.', 'This section is closed.')}</div>}
    <label className="fb-l">{bug ? L('Hata kategorisi', 'Bug category') : L('Öneri kategorisi', 'Idea category')}<Select className="inp" style={{ ...box, minHeight: 44 }} value={sub} onChange={(e) => setSub(e.target.value)}>{subs.map((k) => <option key={k} value={k}>{L(...(SUB[k] || [k, k]))}</option>)}</Select></label>
    {bug && sub === 'security' && <div className="sm" style={{ color: '#FFB84D' }}><Ic n="lock" size={14} /> {L('Güvenlik bildirimleri yalnızca yetkili ekip tarafından görülür; başkalarıyla paylaşma.', 'Security reports are seen only by authorized staff.')}</div>}
    <label className="fb-l">{bug ? L('Hata başlığı', 'Bug title') : L('Öneri başlığı', 'Idea title')}<input style={{ ...box, minHeight: 44 }} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={L('Kısaca anlat (en az 3 karakter)', 'Short summary (min 3 chars)')} /></label>
    <label className="fb-l">{L('Ayrıntılı açıklama', 'Detailed description')}<textarea rows={4} maxLength={1000} style={{ ...box, minHeight: 96, resize: 'vertical' }} value={text} onChange={(e) => setText(e.target.value)} placeholder={L('En az 10 karakter', 'Min 10 chars')} /><i className="sm mut">{text.length}/1000</i></label>
    {bug && <><label className="fb-l">{L('Hatanın meydana geldiği ekran', 'Screen where it happened')}<Select style={{ ...box, minHeight: 44 }} value={screen} onChange={(e) => setScreen(e.target.value)}>{SCREENS.map((x) => <option key={x}>{x}</option>)}</Select></label>
      <label className="fb-l">{L('Hatayı tekrar oluşturma adımları', 'Steps to reproduce')}<textarea rows={3} maxLength={600} style={{ ...box, minHeight: 72, resize: 'vertical' }} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={L('1. … 2. … 3. …', '1. … 2. … 3. …')} /></label></>}
    {!bug && <label className="fb-l">{L('Önerinin oyuna sağlayacağı fayda', 'Benefit to the game')}<textarea rows={3} maxLength={600} style={{ ...box, minHeight: 72, resize: 'vertical' }} value={benefit} onChange={(e) => setBenefit(e.target.value)} /></label>}
    <label className="fb-l">{bug ? L('Ekran görüntüsü (isteğe bağlı)', 'Screenshot (optional)') : L('Örnek görsel (isteğe bağlı)', 'Example image (optional)')}<span className="fb-file"><span className="fb-fbtn">{L('Dosya Seç', 'Choose file')}</span><span className="fb-fn">{shot ? L('Görsel seçildi', 'Image selected') : L('Dosya seçilmedi', 'No file chosen')}</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return setShot(null); try { setShot(await shrink(f)); } catch { setErr(L('Görsel okunamadı', 'Could not read image')); } }} /></span></label>
    {shot && <><img src={shot} alt="" style={{ maxWidth: '100%', maxHeight: 150, borderRadius: 8 }} /><label className="row sm" style={{ gap: 8, alignItems: 'flex-start' }}><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 22, height: 22, flex: '0 0 auto' }} /><span>{L('Görselin destek ekibiyle paylaşılmasına izin veriyorum (kişisel bilgi içermediğinden emin ol).', 'I allow sharing this image with support (no personal info).')}</span></label></>}
    {bug && <label className="fb-l">{L('Kısa video bağlantısı (isteğe bağlı, https)', 'Short video link (optional, https)')}<input style={{ ...box, minHeight: 44 }} inputMode="url" maxLength={200} value={video} onChange={(e) => setVideo(e.target.value)} placeholder="https://" /></label>}
    {err && <div className="card" role="alert" style={{ borderColor: '#FF7272', color: '#ffd0d0' }}>{err}</div>}
    <button className="btn full fb-send" disabled={!ok} onClick={submit}>{busy ? '…' : bug ? L('Hatayı Gönder', 'Send Bug') : L('Öneriyi Gönder', 'Send Idea')}</button>
    <div className="sm mut">{L('Hata bildirmek reklama veya satın almaya bağlı değildir. Her başvuru ödül kazanmaz; yalnızca gerçek, yararlı ve doğrulanmış katkılar ödüllendirilir.', 'Reporting is never tied to ads or purchases. Only real, useful, verified contributions are rewarded.')}</div>
  </div>;
}

function Detail({ id, onBack }: { id: string; onBack: () => void }) {
  const myClan = useStore((x) => x.save?.clan) as any;
  const [d, setD] = useState<any>(null), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const load = useCallback(async () => { const r = await api<any>('GET', `/api/feedback/item/${id}`); if (r.ok) { setD(r.data); if (r.data.unread) { const rd = await api<any>('POST', `/api/feedback/item/${id}/read`); if (rd.ok && typeof rd.data?.unread === 'number') useFb.setState({ unread: rd.data.unread }); void pollFb(false, true); } } }, [id]);
  useEffect(() => { void load(); }, [load]);
  const send = async () => { setBusy(true); setErr(''); const r = await api<any>('POST', `/api/feedback/item/${id}/msg`, { text: msg }); setBusy(false); if (r.ok) { setMsg(''); void load(); } else setErr(r.data?.error === 'msg_limit' ? L('Bugünkü mesaj sınırına ulaştın', 'Daily message limit') : errTxt(r)); };
  if (!d) return <div className="card muted">…</div>;
  return <div className="fb-form">
    <button className="btn sec sm" onClick={onBack}>← {L('Geri', 'Back')}</button>
    <div className="card"><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><b className="sp">{d.title || (d.cat === 'bug' ? L('Hata bildirimi', 'Bug report') : L('Öneri', 'Idea'))}</b><StatusChip s={d.status} /></div>
      <div className="sm mut" style={{ marginTop: 4 }}>{L('Başvuru ID', 'Report ID')}: <code>{d.sid}</code> · {ago(d.createdAt)} · v{d.ver}{d.sub ? ` · ${L(...(SUB[d.sub] || [d.sub, d.sub]))}` : ''}</div>
      <div style={{ marginTop: 8 }}><RewardChip r={d.reward} />{d.reward?.pending && <div style={{ marginTop: 8 }}><ClaimBtn r={d.reward} id={d.id} onDone={() => void load()} /></div>}{d.rewardReason && <div className="sm mut" style={{ marginTop: 4 }}>{L('Ödül gerekçesi', 'Reward reason')}: {d.rewardReason}</div>}</div>
      <p style={{ whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>{d.text}</p>
      {d.screen && <div className="sm mut">{L('Ekran', 'Screen')}: {d.screen}</div>}{d.steps && <div className="sm" style={{ whiteSpace: 'pre-wrap' }}><b>{L('Adımlar', 'Steps')}:</b> {d.steps}</div>}{d.benefit && <div className="sm" style={{ whiteSpace: 'pre-wrap' }}><b>{L('Fayda', 'Benefit')}:</b> {d.benefit}</div>}</div>
    <div className="card"><b>{L('Durum geçmişi', 'Status history')}</b><div className="fb-tl">{d.hist.map((h: any, i: number) => <div key={i}><i style={{ background: (ST[h.status] || ST.new)[2] }} /><span>{L(...(ST[h.status] || ST.new).slice(0, 2) as [string, string])}</span><small className="mut">{ago(h.at)}</small></div>)}</div></div>
    <div className="card"><b>{L('Mesajlar', 'Messages')}</b>
      {d.msgs.length === 0 && <div className="sm mut" style={{ marginTop: 4 }}>{L('Henüz mesaj yok. Destek ekibi ek bilgi isterse burada görürsün.', 'No messages yet.')}</div>}
      <div className="fb-msgs">{d.msgs.map((m: any, i: number) => <FbMsg key={i} m={m} clanId={Number(myClan?.id) || null}><small className="mut">{m.from === 'staff' ? L('Destek ekibi', 'Support') : <>{myClan?.tag && <><FxTag id={Number(myClan.id) || null} tag={myClan.tag} /> </>}{L('Sen', 'You')}</>} · {ago(m.at)}</small><div>{m.text}</div></FbMsg>)}</div>
      {d.locked ? <div className="sm fb-lockn">{L('Bu başvuru kilitlendi ve kapatıldı. Yeni mesaj gönderilemez; eski yazışmalar okunabilir.', 'This report is locked and closed.')}</div> : <><textarea rows={2} maxLength={500} style={{ ...box, minHeight: 60, marginTop: 8, resize: 'vertical' }} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={L('Cevap yaz veya ek bilgi ver…', 'Write a reply…')} />
      {err && <div className="sm" style={{ color: '#ff9b9b', marginTop: 4 }}>{err}</div>}
      <button className="btn full" style={{ marginTop: 6 }} disabled={busy || msg.trim().length < 2} onClick={send}>{busy ? '…' : L('Mesaj Gönder', 'Send message')}</button></>}</div>
  </div>;
}

export function FeedbackScreen({ initialTab }: { initialTab?: 'bug' | 'ideas' | 'vote' | 'hist' } = {}) {
  const [topSel, setTop] = useState<'bug' | 'ideas' | 'vote' | 'hist'>(initialTab || ((useStore.getState().params as any)?.tab as any) || 'bug'); const cvd = useCv();
  /* V4.3.204: aktif oylama yoksa oylama sekmesi gösterilmez; özellik kapalıysa geçmiş de gizlenir */
  const voteOn = !!(cvd?.enabled && cvd.active), histOn = !!cvd?.enabled; const top = cvd && ((topSel === 'vote' && !voteOn) || (topSel === 'hist' && !histOn)) ? (histOn ? 'hist' : 'bug') : topSel;
  const cfg = useFb((x) => x.cfg);
  const [view, setView] = useState<'home' | 'bug' | 'idea' | 'detail'>('home'), [tab, setTab] = useState<'apps' | 'rewards' | 'rules'>('apps'), [openId, setOpenId] = useState(''), [apps, setApps] = useState<any[] | null>(null), [sum, setSum] = useState<any>(null), [rw, setRw] = useState<any>(null), [done, setDone] = useState(''), [offline, setOffline] = useState(false);
  const load = useCallback(async () => { if (!(await session())) { setOffline(true); setApps([]); return; } setOffline(false); await pollFb(true); const [a, s, r] = await Promise.all([api<any[]>('GET', '/api/feedback/mine'), api<any>('GET', '/api/feedback/summary'), api<any>('GET', '/api/feedback/rewards')]); setApps(a.ok ? a.data : []); if (s.ok) setSum(s.data); if (r.ok) setRw(r.data); }, []);
  useEffect(() => { void load(); }, [load]);
  const fbParams = (useStore((x) => x.params) || {}) as { open?: string }; useEffect(() => { if (fbParams.open && /^FB[0-9A-Za-z]+$/.test(fbParams.open)) { setOpenId(fbParams.open); setView('detail'); } }, [fbParams.open]); // bildirimden doğrudan başvuruya
  const caps = cfg?.caps;
  const home = <>
    <div className="fb-hero2"><img className="fb-hero-img" src="./assets/icons/feedback-emblem.webp" alt="" width={64} height={64} /><div><h2>{L('Oyunu geliştir, ödülleri kap!', 'Improve the game, win rewards!')}</h2><p>{L('Doğrulanan hatalar ve değerli öneriler altın kazandırabilir.', 'Verified bugs and valuable ideas can earn gold.')}</p></div></div>
    <div className="fb-stats2"><div><Ic n="coins" /><span><b>{num(sum?.gold || 0)}</b><small>{L('Kazanılan altın', 'Gold earned')}</small></span></div><div><Ic n="trophy" /><span><b>{sum?.rewarded || 0}</b><small>{L('Ödüllendirilen katkı', 'Rewarded')}</small></span></div><div className={sum?.unread ? 'hot' : ''}><Ic n="msg" /><span><b>{sum?.unread || 0}</b><small>{L('Okunmamış cevap', 'Unread replies')}</small></span></div></div>
    <div className="fb-cards2">
      <div className="fb-card2"><div className="fb-ci bug"><Ic n="bug" size={30} /></div><div className="fb-ct"><b>{L('Hata Bildir', 'Report a Bug')}</b>{caps && <span className="fb-cap">{L(`${num(caps.bug)} altına kadar`, `Up to ${num(caps.bug)} gold`)}</span>}</div><button className="btn" disabled={cfg?.bugOn === false} onClick={() => setView('bug')}>{cfg?.bugOn === false ? L('Kapalı', 'Closed') : L('Hata Gönder', 'Send Bug')}</button></div>
      <div className="fb-card2"><div className="fb-ci idea"><Ic n="idea" size={30} /></div><div className="fb-ct"><b>{L('Öneri Gönder', 'Send an Idea')}</b>{caps && <span className="fb-cap">{L(`${num(caps.idea)} altına kadar`, `Up to ${num(caps.idea)} gold`)}</span>}</div><button className="btn" disabled={cfg?.ideaOn === false} onClick={() => setView('idea')}>{cfg?.ideaOn === false ? L('Kapalı', 'Closed') : L('Öneri Gönder', 'Send Idea')}</button></div>
    </div>
    <div className="seg">{([['apps', L('Başvurularım', 'My reports')], ['rewards', L('Ödül Geçmişim', 'My rewards')], ['rules', L('Ödül Kuralları', 'Reward rules')]] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}{k === 'rewards' && sum?.unclaimed ? ` (${sum.unclaimed})` : ''}</button>)}</div>
    {tab === 'apps' && <>{apps === null && <div className="card muted">…</div>}{offline && <div className="card sm" style={{ borderColor: '#FFB84D' }}>{L('Sunucuya bağlanılamadı; başvurularını göremiyoruz. Bağlantını kontrol edip ekrana tekrar gir.', 'Could not reach the server.')}</div>}
      {apps && !offline && apps.length === 0 && <div className="card muted sm">{L('Henüz başvurun yok. İlk hatayı veya önerini gönder!', 'No reports yet.')}</div>}
      {apps?.map((i) => <button key={i.id} className="fb-row2" onClick={() => { setOpenId(i.id); setView('detail'); }}><span className="fb-ri"><Ic n={i.cat === 'bug' ? 'bug' : 'idea'} size={22} /></span><span className="fb-rm"><b>{i.title || (i.cat === 'bug' ? L('Hata bildirimi', 'Bug report') : L('Öneri', 'Idea'))}{i.unread && <i className="fb-dot" aria-label="new" />}</b><small>{i.cat === 'bug' ? L('Hata', 'Bug') : L('Öneri', 'Idea')} · {i.sid} · {ago(i.createdAt)}{i.locked ? ` · ${L('Kapalı', 'Closed')}` : ''}</small></span><span className="fb-rc"><StatusChip s={i.status} /><RewardChip r={i.reward} /></span><Ic n="chev" size={18} /></button>)}</>}
    {tab === 'rewards' && <>{(!rw || rw.all.length === 0) && <div className="card muted sm">{L('Henüz ödül kazanmadın. Doğrulanan katkıların burada listelenir.', 'No rewards yet.')}</div>}
      {rw?.all.map((x: any) => <div key={x.id} className="card"><div className="row" style={{ gap: 6 }}><b className="sp">{x.title}</b><span className="fb-chip fb-gold"><img src={BAL_ICON.gold} alt="" width={14} height={14} /> {num(x.gold)}{x.dia ? <> + <img src={BAL_ICON.diamond} alt="" width={14} height={14} /> {num(x.dia)}</> : null}</span></div><div className="sm mut">{x.sid} · {L(...(KIND[x.kind] || [x.kind, x.kind]))} · {ago(x.at)} · {x.cancelled ? L('Yetkili tarafından iptal edildi', 'Cancelled by staff') : x.claimed ? L('Alındı', 'Claimed') : L('Alınmayı bekliyor', 'Waiting to be claimed')}</div>{x.reason && <div className="sm">{L('Gerekçe', 'Reason')}: {x.reason}</div>}{x.state === 'granted' && <div style={{ marginTop: 6 }}><ClaimBtn r={x} id={x.id} onDone={() => void load()} /></div>}</div>)}</>}
    {tab === 'rules' && <div className="card fb-rules"><b>{L('Ödül kuralları', 'Reward rules')}</b>
      <ul><li>{L('Her hata veya öneri otomatik ödül kazanmaz. Başvuru gerçek, yararlı, doğrulanmış ve daha önce ödüllendirilmemiş olmalıdır.', 'Not every report is rewarded; it must be real, useful, verified and not rewarded before.')}</li>
        <li>{L('Aynı hata için tekrar ödül verilmez; kopyalanmış öneriler ve sahte bildirimler ödüllendirilmez.', 'No duplicate rewards; copied ideas and fake reports are not rewarded.')}</li>
        <li>{L(`Günlük en fazla ${cfg?.dailyLimit ?? 5}, haftalık en fazla ${cfg?.weeklyLimit ?? 20} başvuru gönderebilirsin.`, `Up to ${cfg?.dailyLimit ?? 5} reports per day and ${cfg?.weeklyLimit ?? 20} per week.`)}</li>
        <li>{L('Ödüller yalnızca Altın ve Elmas olarak, yetkili onayıyla ve güvenli sunucu işlemiyle hesabına eklenir.', 'Rewards are Gold and Diamonds, credited securely after staff approval.')}</li>
        <li>{L('Güvenlik açıkları yalnızca yetkili ekip tarafından incelenir; herkese açık paylaşma.', 'Security issues are reviewed privately.')}</li>
        <li>{L('Hata bildirmek reklam izlemeye veya satın almaya bağlı değildir. Ekonomiyi istismar etmek için hata oluşturmak ödül kazandırmaz.', 'Reporting is never tied to ads or purchases; exploiting bugs earns nothing.')}</li></ul>
      {caps && <><b>{L('Güncel ödül tutarları', 'Current amounts')}</b><div className="fb-amts">{Object.entries(caps.amounts).map(([k, v]) => <div key={k}><span>{L(...(KIND[k] || [k, k]))}</span><b><img src={BAL_ICON.gold} alt="" width={14} height={14} /> {num(v as number)}</b></div>)}</div></>}</div>}
  </>;
  const topTabs = <div className="seg cv-tabs" role="tablist">{([['bug', L('Hata Bildir', 'Report Bug')], ['ideas', L('Öneriler', 'Ideas')], ['vote', L('Topluluk Oylaması', 'Community Vote')], ['hist', L('Geçmiş Oylamalar', 'Past Votes')]] as const).filter(([k]) => (k === 'vote' ? voteOn : k === 'hist' ? histOn : true)).map(([k, l]) => <button key={k} role="tab" aria-selected={top === k} className={top === k ? 'on' : ''} onClick={() => setTop(k)}>{l}{k === 'vote' && cvDot(cvd) && <i className="cv-dot" aria-label={L('Oy kullanmadın', 'Not voted')} />}</button>)}</div>;
  if (top !== 'bug') return <Page title={L('Hata ve Öneriler', 'Bugs & Ideas')} back>{topTabs}{top === 'ideas' && <IdeasTab />}{top === 'vote' && <VoteTab />}{top === 'hist' && <HistTab />}</Page>;
  return <Page title={L('Hata ve Öneriler', 'Bugs & Ideas')} back>
    {view === 'home' && topTabs}
    {view === 'home' && home}
    {(view === 'bug' || view === 'idea') && (done ? <div className="fb-ok"><div className="fb-ico" aria-hidden><Ic n="check" size={40} /></div><h3>{L('Teşekkürler!', 'Thank you!')}</h3><p>{L('Başvurun alındı. Durumunu ve cevapları buradan takip edebilirsin.', 'Received. Track it here.')}</p><div className="card"><div className="sm mut">{view === 'bug' ? L('Hata kayıt ID', 'Bug ID') : L('Öneri ID', 'Idea ID')}</div><code style={{ fontSize: 16 }}>{done}</code></div><button className="btn full" onClick={() => { setDone(''); setView('home'); setTab('apps'); void load(); }}>{L('Başvurularıma Git', 'My reports')}</button></div>
      : <Form kind={view} cfg={cfg} onBack={() => setView('home')} onDone={(id) => setDone(id)} />)}
    {view === 'detail' && <Detail id={openId} onBack={() => { setView('home'); void load(); }} />}
  </Page>;
}

/** Hata & Öneri mesajı: sohbet balonuyla aynı çift ışık tasarımı (destek yanıtları DESTEK renginde). */
function FbMsg({ m, clanId, children }: { m: any; clanId: number | null; children: React.ReactNode }) {
  const mine = m.from !== 'staff'; const b = useBubble(mine ? getSess()?.id : undefined, mine ? clanId : null, null);
  const cls = mine ? b.cls : 'fxb staff support';
  return <BubbleBox cls={cls} base={`fb-m ${m.from} ch-bd`}>{children}</BubbleBox>;
}
