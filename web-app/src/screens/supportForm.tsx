import React, { useEffect, useState } from 'react';
import { Select } from '../ui/Select';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { collectDevice, composeBody, mailtoUrl, telegramUrl } from '../game/deviceInfo';
import { clearBan, getBan } from '../game/banState';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
interface Me { sid: string; username: string; id: number; banned: boolean; ban?: { reason?: string; until?: number | null; at?: number } | null; tickets: { id: string; at: number; cat: string; message: string; status: string; reply?: string; replyAt?: number }[] }
interface Info { email: string; telegram: string }
const ST: Record<string, [string, string]> = { open: ['İnceleniyor', 'Pending'], answered: ['Yanıtlandı', 'Answered'], closed: ['Kapandı', 'Closed'] };
const ERR: Record<string, [string, string]> = { message_too_short: ['Notun en az 5 karakter olmalı', 'Note must be at least 5 characters'], rate_limited: ['Bugün çok fazla talep gönderdin; yarın tekrar dene', 'Too many requests today'], appeal_open: ['Zaten açık bir itirazın var; yanıtı bekle', 'You already have an open appeal'], offline: ['Sunucuya ulaşılamadı', 'Server unreachable'], no_server: ['Sunucu ayarlı değil', 'No server configured'] };
export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* eski WebView */ }
  try { const a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; }
}
const untilTxt = (u?: number | null) => (u ? new Date(u).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB') : L('Süresiz', 'Permanent'));
function leftTxt(u?: number | null) { if (!u) return ''; const m = Math.max(0, Math.round((u - Date.now()) / 60000)); if (m <= 0) return L('süre doldu — kontrol et', 'expired — refresh'); const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d} ${L('gün', 'd')} ${h} ${L('sa', 'h')}` : h ? `${h} ${L('sa', 'h')} ${m % 60} ${L('dk', 'm')}` : `${m} ${L('dk', 'm')}`; }

/** Destek formu: yasaklı oyuncu (itiraz) ve normal oyuncu (hesap/ödeme/hata) için ortak. Uygulama içi + e-posta + Telegram; cihaz bilgisi otomatik eklenir. */
/** V4.0.6: vaka üzerinden itiraz. Yalnız ceza vakası olan yasaklarda görünür; sonucu kurucu verir. */
function BanAppeal() {
  const [c, setC] = useState<{ caseId: string; caseNo: string } | null>(null), [t, setT] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { void api('GET', '/api/cases/mine').then((r: any) => { const s = r.ok && r.data?.sanctions?.find((x: any) => x.type === 'ban'); if (s) setC(s); }); }, []);
  if (!c) return null;
  const send = async () => { setBusy(true); const r: any = await api('POST', `/api/cases/${c.caseId}/appeal`, { text: t }); setBusy(false); setMsg(r.ok ? L('İtirazın kurucuya iletildi.', 'Appeal sent.') : r.data?.error === 'already_appealed' ? L('Bu vaka için zaten itiraz ettin.', 'Already appealed.') : r.data?.error === 'text_required' ? L('En az 10 karakter yaz.', 'Write at least 10 characters.') : L('Gönderilemedi.', 'Could not send.')); };
  return <div style={{ marginTop: 10 }}><b className="sm">{L('Karara itiraz et', 'Appeal this decision')} ({c.caseNo})</b><textarea value={t} onChange={(e) => setT(e.target.value)} maxLength={1000} rows={3} style={{ width: '100%', marginTop: 6 }} aria-label="appeal" /><button className="sf-btn" disabled={busy} onClick={send}>{L('İtiraz gönder', 'Send appeal')}</button>{msg && <p className="sf-hint" role="status">{msg}</p>}</div>;
}
export function SupportForm({ banned }: { banned: boolean }) {
  const [me, setMe] = useState<Me | null>(null), [info, setInfo] = useState<Info>({ email: '', telegram: '' }), [note, setNote] = useState(''), [em, setEm] = useState(''), [tg, setTg] = useState(''), [prefer, setPrefer] = useState<'app' | 'email' | 'telegram'>('app'), [cat, setCat] = useState(banned ? 'ban_appeal' : 'account');
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null), [copied, setCopied] = useState('');
  const load = async () => { const r = await api<Me>('GET', '/api/support/me'); if (r.ok) setMe(r.data); else if (r.status === 403 && r.data && (r.data as any).error === 'banned') setMe(null); const i = await api<Info>('GET', '/api/support/info'); if (i.ok) setInfo(i.data); return r; };
  useEffect(() => { void load(); }, []);
  const sid = me?.sid || getBan().sid || '—'; const ban = me?.ban || (banned ? { reason: getBan().reason, until: getBan().until, at: getBan().at } : null);
  const body = () => composeBody(note, { sid, username: me?.username, id: me?.id, banReason: banned ? ban?.reason : undefined, banUntil: banned ? untilTxt(ban?.until) : undefined });
  const flash = (k: string) => { setCopied(k); setTimeout(() => setCopied(''), 1800); };
  const submit = async () => {
    setBusy(true); setMsg(null);
    const r = await api<any>('POST', '/api/support/ticket', { cat, message: note, contact: { email: em, telegram: tg, prefer }, device: collectDevice() }); setBusy(false);
    if (r.ok) { setMsg({ ok: true, t: L(`Talebin alındı (${r.data.id}). Yanıt bu ekranda ve seçtiğin iletişim kanalında görünür.`, `Request received (${r.data.id}).`) }); setNote(''); void load(); }
    else { const e = (r.data as any)?.error || 'offline'; setMsg({ ok: false, t: L(...(ERR[e] || ['Gönderilemedi', 'Could not send'])) }); }
  };
  const open = (u: string) => { try { window.open(u, '_blank'); } catch { location.href = u; } };
  return <div className="sf">
    <style>{SF_CSS}</style>
    {banned && <div className="sf-hero" role="alert"><div className="sf-ico" aria-hidden>🚫</div><h1>{L('Hesabın askıya alındı', 'Your account is suspended')}</h1>
      <p className="sf-sub">{L('Kuralların ihlali nedeniyle bu hesapla oyuna erişimin kapatıldı.', 'Access to the game was closed for rule violations.')}</p>
      <div className="sf-grid"><div className="sf-box"><span>{L('Sebep', 'Reason')}</span><b>{ban?.reason || L('Belirtilmedi', 'Not specified')}</b></div>
        <div className="sf-box"><span>{L('Süre', 'Duration')}</span><b>{ban?.until ? `${leftTxt(ban.until)}` : L('Süresiz', 'Permanent')}</b>{ban?.until ? <i>{untilTxt(ban.until)}</i> : null}</div>
        {(ban as any)?.caseNo && <div className="sf-box"><span>{L('Vaka no', 'Case no')}</span><b>{(ban as any).caseNo}</b>{ban?.at ? <i>{L('Başlangıç', 'Started')}: {new Date(ban.at).toLocaleString()}</i> : null}</div>}</div>
      <BanAppeal /></div>}
    <div className="sf-card"><span className="sf-lb">{L('Destek kimliğin', 'Your support ID')}</span>
      <div className="sf-id"><code>{sid}</code><button className="sf-btn sf-sec" onClick={async () => { if (await copyText(sid)) flash('sid'); }}>{copied === 'sid' ? '✓ ' + L('Kopyalandı', 'Copied') : '📋 ' + L('Kopyala', 'Copy')}</button></div>
      <p className="sf-hint">{L('Destekle yazışırken bu kimliği paylaş; hesabını bununla buluruz. Başkasına verme.', 'Quote this ID when contacting support.')}</p></div>
    <div className="sf-card"><span className="sf-lb">{banned ? L('Destek talebi / itiraz', 'Support request / appeal') : L('Destek talebi', 'Support request')}</span>
      {!banned && <Select className="sf-in" value={cat} onChange={(e) => setCat(e.target.value)} aria-label={L('Konu', 'Topic')}><option value="account">{L('Hesap sorunu', 'Account')}</option><option value="payment">{L('Ödeme / satın alma', 'Payment')}</option><option value="bug">{L('Hata bildir', 'Bug')}</option><option value="other">{L('Diğer', 'Other')}</option></Select>}
      <textarea className="sf-in" rows={5} maxLength={2000} placeholder={banned ? L('Notun: neden haksız olduğunu düşündüğünü yaz…', 'Your note…') : L('Sorununu anlat…', 'Describe your problem…')} value={note} onChange={(e) => setNote(e.target.value)} aria-label={L('Not', 'Note')} />
      <div className="sf-row" style={{ gridTemplateColumns: '1fr' }}><input className="sf-in" type="email" inputMode="email" placeholder={L('Geri dönüş e-postan (isteğe bağlı)', 'Reply email (optional)')} value={em} onChange={(e) => setEm(e.target.value)} /><input className="sf-in" placeholder={L('Telegram kullanıcı adın (isteğe bağlı)', 'Telegram username (optional)')} value={tg} onChange={(e) => setTg(e.target.value)} /></div>
      <div className="sf-seg" role="radiogroup" aria-label={L('Yanıt nereden gelsin?', 'Where should we reply?')}><span>{L('Yanıt nereden gelsin?', 'Reply via')}</span>{([['app', L('Uygulama içi', 'In-app')], ['email', 'E-posta'], ['telegram', 'Telegram']] as const).map(([k, l]) => <button key={k} role="radio" aria-checked={prefer === k} className={prefer === k ? 'on' : ''} onClick={() => setPrefer(k)}>{l}</button>)}</div>
      <p className="sf-hint">{L('Cihaz modeli, sistem sürümü, uygulama sürümü ve cihaz kimliği otomatik eklenir. Parola veya kişisel dosya gönderilmez.', 'Device model, OS, app version and device ID are attached automatically.')}</p>
      <button className="sf-btn sf-pri" disabled={busy || note.trim().length < 5} onClick={submit}>{busy ? '…' : '📨 ' + L('Uygulama içinden gönder', 'Send in app')}</button>
      <div className="sf-row">{info.email && <button className="sf-btn sf-sec" disabled={note.trim().length < 5} onClick={() => open(mailtoUrl(info.email, `${L('Destek', 'Support')} ${sid}`, body()))}>✉️ {L('E-posta ile gönder', 'Send by email')}</button>}
        {info.telegram && <button className="sf-btn sf-sec" disabled={note.trim().length < 5} onClick={() => open(telegramUrl(info.telegram, body()))}>✈️ {L('Telegram ile gönder', 'Send via Telegram')}</button>}
        <button className="sf-btn sf-sec" onClick={async () => { if (await copyText(body())) flash('all'); }}>{copied === 'all' ? '✓ ' + L('Kopyalandı', 'Copied') : '📄 ' + L('Bilgileri kopyala', 'Copy details')}</button></div>
      {msg && <div className={`sf-msg ${msg.ok ? 'ok' : 'bad'}`} role="status">{msg.t}</div>}</div>
    {!!me?.tickets.length && <div className="sf-card"><span className="sf-lb">{L('Taleplerim', 'My requests')}</span>{me.tickets.map((t) => <div key={t.id} className="sf-tk"><div className="sf-tkh"><b>{t.id}</b><span className={`sf-chip ${t.status}`}>{L(...(ST[t.status] || ['—', '—']))}</span></div><div className="sf-tkm">{t.message}</div>{t.reply && <div className="sf-rep"><b>{L('Yanıt', 'Reply')}:</b> {t.reply}</div>}</div>)}</div>}
    {banned && <button className="sf-btn sf-sec sf-wide" onClick={async () => { const r = await load(); if (r.ok && !(r.data as any).banned) { clearBan(); location.reload(); } else setMsg({ ok: false, t: L('Hesap hâlâ askıda.', 'Still suspended.') }); }}>🔄 {L('Durumu yenile', 'Refresh status')}</button>}
  </div>;
}
const SF_CSS = `.sf{max-width:560px;margin:0 auto;padding:18px 16px 40px;color:#eef2ff;display:grid;gap:14px}.sf *{box-sizing:border-box}
.sf-hero{text-align:center;padding:26px 16px 18px;border-radius:22px;background:radial-gradient(120% 90% at 50% 0,#5b1424 0,#2a0b18 55%,#150812);border:1px solid #7a2036;box-shadow:0 20px 60px #0008}
.sf-ico{width:78px;height:78px;margin:0 auto 10px;display:grid;place-items:center;font-size:38px;border-radius:50%;background:#ff5d6c22;border:2px solid #ff5d6c;box-shadow:0 0 40px #ff5d6c55}
.sf-hero h1{margin:6px 0 4px;font-size:22px}.sf-sub{margin:0 0 14px;color:#f3b9c1;font-size:14px}
.sf-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;text-align:start}.sf-box{background:#0006;border:1px solid #7a2036;border-radius:14px;padding:10px 12px}.sf-box span{display:block;font-size:11.5px;color:#f3b9c1}.sf-box b{display:block;font-size:15px;overflow-wrap:anywhere}.sf-box i{display:block;font-style:normal;font-size:11.5px;color:#f3b9c1;margin-top:2px}
.sf-card{background:linear-gradient(180deg,#0f1838,#0b1230);border:1px solid #24376f;border-radius:18px;padding:14px;display:grid;gap:10px;box-shadow:0 10px 30px #0005}.sf-lb{font-size:12.5px;color:#8fa1d1;font-weight:600;letter-spacing:.03em}
.sf-id{display:flex;gap:10px;align-items:center;justify-content:space-between;background:#060b1c;border:1px dashed #4f6bd6;border-radius:14px;padding:10px 12px}.sf-id code{font:700 20px/1.2 ui-monospace,Menlo,monospace;letter-spacing:.08em;color:#ffd777;overflow-wrap:anywhere}
.sf-hint{margin:0;font-size:12px;color:#8fa1d1}.sf-in{width:100%;background:#0a1331;border:1px solid #24376f;border-radius:12px;padding:10px 12px;min-height:44px;color:#eef2ff;font:inherit}.sf-in:focus{outline:0;border-color:#5b93ff;box-shadow:0 0 0 3px #5b93ff33}
.sf-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.sf-btn{border:0;border-radius:13px;padding:11px 14px;min-height:46px;font:700 14px/1.2 inherit;cursor:pointer;color:#fff}.sf-pri{background:linear-gradient(135deg,#5b93ff,#7c6bff)}.sf-sec{background:#131f45;border:1px solid #24376f}.sf-wide{width:100%}.sf-btn:disabled{opacity:.45;cursor:not-allowed}
.sf-seg{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.sf-seg span{font-size:12.5px;color:#8fa1d1;margin-inline-end:4px}.sf-seg button{border:1px solid #24376f;background:#0a1331;color:#8fa1d1;border-radius:99px;padding:6px 12px;font:600 13px/1 inherit;cursor:pointer}.sf-seg button.on{background:#5b93ff;color:#fff;border-color:#5b93ff}
.sf-msg{border-radius:12px;padding:10px 12px;font-size:13.5px}.sf-msg.ok{background:#2ecc7118;border:1px solid #2ecc71;color:#a8f0c6}.sf-msg.bad{background:#ff5d6c18;border:1px solid #ff5d6c;color:#ffc1c7}
.sf-tk{border-top:1px solid #1b2a5a;padding-top:8px}.sf-tkh{display:flex;justify-content:space-between;align-items:center}.sf-tkm{font-size:13px;color:#c9d4f5;margin-top:4px;overflow-wrap:anywhere}.sf-rep{margin-top:6px;background:#2ecc7112;border:1px solid #2ecc7155;border-radius:10px;padding:8px 10px;font-size:13px}
.sf-chip{font-size:11.5px;border:1px solid #24376f;border-radius:99px;padding:1px 10px}.sf-chip.answered{border-color:#2ecc71;color:#2ecc71}.sf-chip.open{border-color:#ffb020;color:#ffb020}`;
