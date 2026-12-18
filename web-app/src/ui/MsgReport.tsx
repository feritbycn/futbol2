// Aşama 89: mesaj üzerinden doğrudan raporlama. Mesaj metni SUNUCUDAN alınır (rapor anında veritabanından anlık görüntü); burada yalnızca değiştirilemeyen kanıt kutusunda gösterilir.
import React, { useRef, useState } from 'react';
import { Select } from './Select';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { useStore } from '../game/store';
import { Emblem } from './common';

const L = (a: string, b: string) => (getLang() === 'tr' ? a : b);
export const REPORT_CATS: [string, string, string][] = [['abuse', 'Küfür ve hakaret', 'Abuse and insults'], ['inappropriate', 'Argo ve uygunsuz ifadeler', 'Slang / inappropriate'], ['spam', 'Spam', 'Spam'], ['ads', 'Reklam ve izinsiz bağlantı paylaşımı', 'Ads / unauthorized links'], ['personal_info', 'Telefon numarası veya kişisel bilgi paylaşımı', 'Phone / personal info'], ['harass', 'Tehdit ve taciz', 'Threats / harassment'], ['fraud', 'Dolandırıcılık', 'Fraud'], ['impersonation', 'Yetkili taklidi', 'Staff impersonation'], ['other', 'Diğer', 'Other']];
const ERR: Record<string, [string, string]> = { duplicate: ['Bu mesajı zaten raporladın.', 'You already reported this message.'], rate_limited: ['Bugünkü şikâyet sınırına ulaştın.', 'Daily report limit reached.'], not_found: ['Mesaj artık bulunamadı.', 'Message no longer exists.'], not_reportable: ['Bu mesaj raporlanamaz.', 'This message cannot be reported.'], self: ['Kendi mesajını raporlayamazsın.', 'You cannot report your own message.'], forbidden: ['Bu mesaja erişimin yok.', 'No access to this message.'], text_required: ['Diğer için kısa bir açıklama yaz.', 'Add a short description.'], bad_category: ['Geçersiz kategori.', 'Invalid category.'] };
export interface RMsg { id: number; uid: number; name: string; body: string; ts: number; cr?: any }
const CH: Record<string, [string, string]> = { global: ['Global sohbet', 'Global chat'], clan: ['Klan sohbeti', 'Clan chat'], dm: ['Özel mesaj', 'Private message'] };
export function MsgReport({ channel, msg, other, onClose }: { channel: 'global' | 'clan' | 'dm'; msg: RMsg; other?: number; onClose: () => void }) {
  const [cat, setCat] = useState('abuse'), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [done, setDone] = useState(''); const rid = useRef(`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`); const go = useStore((x) => x.go);
  const send = async () => {
    if (busy) return; if (cat === 'other' && note.trim().length < 5) return setErr(L(...ERR.text_required)); setBusy(true); setErr('');
    try { const r = await api<any>('POST', '/api/chat/report', { channel, msgId: msg.id, ...(channel === 'dm' ? { other } : {}), category: cat, note: note.trim(), reqId: rid.current }); if (r.ok && r.data?.ticket) setDone(r.data.ticket); else { const c = r.data?.error; setErr(ERR[c] ? L(...ERR[c]) : L(`Gönderilemedi (${c || r.status || 'ağ'}). Tekrar deneyebilirsin; aynı istek çift kaydedilmez.`, `Could not send (${c || r.status}).`)); } } finally { setBusy(false); }
  };
  return <div className="modal" role="dialog" aria-modal="true" aria-label={L('Mesajı raporla', 'Report message')} onClick={() => !busy && onClose()} style={{ alignItems: 'center', justifyContent: 'center', padding: 12, zIndex: 130 }}>
    <div className="sheet mr-sheet" onClick={(e) => e.stopPropagation()}>
      {done ? <><h3>{L('Şikâyetin alındı', 'Report received')}</h3><p>{L('Şikâyet ID', 'Report ID')}: <b>{done}</b></p><p className="sm mut">{L('Mesajın orijinali sunucudan kaydedildi. Sonucu Şikâyetlerim ekranından takip edebilirsin.', 'The original message was saved server-side. Track the result in My reports.')}</p>
        <div className="row" style={{ gap: 8 }}><button className="btn sec" onClick={onClose}>{L('Kapat', 'Close')}</button><button className="btn" onClick={() => { onClose(); go('complaints'); }}>{L('Şikâyetlerim', 'My reports')}</button></div></>
      : <><h3>{L('Mesajı raporla', 'Report message')}</h3>
        <div className="mr-who">{msg.cr && <Emblem club={msg.cr} size={34} />}<div><b>{msg.name}</b><div className="sm mut">{L('Oyuncu ID', 'Player ID')}: {msg.uid} · {L(...CH[channel])}</div></div></div>
        <div className="mr-ev" aria-label={L('Kanıt', 'Evidence')}><small className="mut">{L('Kanıt (değiştirilemez)', 'Evidence (read-only)')} · {L('Mesaj ID', 'Message ID')}: {msg.id} · {new Date(msg.ts).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-GB')}</small><div className="mr-tx" onCopy={(e) => e.preventDefault()}>{msg.body}</div></div>
        <div className="sm mut">{L('Mesajın orijinali rapor anında sunucudan alınır; metni kopyalaman veya ekran görüntüsü eklemen gerekmez.', 'The original is taken from the server; no copy or screenshot needed.')}</div>
        <label className="fb-l">{L('Şikâyet kategorisi', 'Category')}<Select style={{ width: '100%', minHeight: 44, borderRadius: 10, background: '#0a1633', color: '#fff', border: '1px solid #2a4a8a', padding: '0 8px' }} value={cat} onChange={(e) => setCat(e.target.value)}>{REPORT_CATS.map(([k, tr, en]) => <option key={k} value={k}>{L(tr, en)}</option>)}</Select></label>
        <label className="fb-l">{L('Açıklama (isteğe bağlı)', 'Description (optional)')}<textarea rows={2} maxLength={300} style={{ width: '100%', minHeight: 60, borderRadius: 10, background: '#0a1633', color: '#fff', border: '1px solid #2a4a8a', padding: 8, boxSizing: 'border-box' }} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {err && <div className="sm" style={{ color: '#ff9b9b' }} role="alert">{err}</div>}
        <div className="row" style={{ gap: 8 }}><button className="btn sec" disabled={busy} onClick={onClose}>{L('Vazgeç', 'Cancel')}</button><button className="btn" disabled={busy} onClick={send}>{busy ? '…' : L('Raporu Gönder', 'Send report')}</button></div></>}
    </div></div>;
}
