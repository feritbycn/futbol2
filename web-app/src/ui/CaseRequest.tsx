// V4.0.6 — Ceza talebi formu. Kanıt (sohbet mesajı) sunucuda gerçek kayıtla doğrulanır; talep yalnız "Onay bekliyor" vakası açar, ceza uygulamaz.
import { useEffect, useState } from 'react';
import { Select } from './Select';
import { getLang } from '../i18n';
import { api } from '../game/online';
import { Modal } from './common';
import { useStaff, refreshMe } from '../game/staffRoles';
import { raise } from '../game/alerts';

export const CAT_TR: Record<string, string> = { abuse: 'Küfür/hakaret', spam: 'Spam', threat: 'Tehdit', harassment: 'Taciz', hate: 'Nefret söylemi', cheat: 'Hile şüphesi', fraud: 'Dolandırıcılık', impersonation: 'Yetkili taklidi', other: 'Diğer' };
const DUR: [number, string, string][] = [[60, '1 saat', '1 hour'], [360, '6 saat', '6 hours'], [720, '12 saat', '12 hours'], [1440, '1 gün', '1 day'], [4320, '3 gün', '3 days'], [10080, '7 gün', '7 days'], [21600, '15 gün', '15 days'], [43200, '30 gün', '30 days']];
export const canRequest = (perms: string[] | undefined) => !!perms?.some((p) => p.startsWith('penalty.') && p.endsWith('.request'));
export function CaseRequest({ target, name, mid, onClose }: { target: number; name: string; mid?: string; onClose: () => void }) {
  const tr = getLang() === 'tr'; const me = useStaff((s) => s.me); useEffect(() => { if (!me) void refreshMe(); }, [me]);
  const perms = me?.perms || []; const types = (['warn', 'mute', 'ban'] as const).filter((t) => perms.includes(`penalty.${t}.request`)); const [type, setType] = useState<'warn' | 'mute' | 'ban'>(types[0] || 'warn'); const [cat, setCat] = useState('abuse'); const [desc, setDesc] = useState(''); const [min, setMin] = useState(1440); const [custom, setCustom] = useState(''); const [perm, setPerm] = useState(false);
  const [opId] = useState(() => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('');
  const E: Record<string, [string, string]> = { description_required: ['Ayrıntılı açıklama en az 10 karakter olmalı.', 'Description needs 10+ characters.'], evidence_required: ['Kanıt zorunlu: bir sohbet mesajı seç.', 'Evidence is required.'], evidence_not_found: ['Kanıt kaydı bulunamadı.', 'Evidence not found.'], evidence_target_mismatch: ['Seçilen mesaj bu oyuncuya ait değil.', 'Message belongs to another player.'], forbidden: ['Bu işlem için yetkin yok.', 'Not allowed.'], self: ['Kendin için talep açamazsın.', 'Cannot target yourself.'], target_founder: ['Kurucu hedef alınamaz.', 'Cannot target the founder.'], invalid_sanction: ['Süre geçersiz.', 'Invalid duration.'] };
  const go = async () => { const minutes = type === 'warn' ? null : type === 'ban' && perm ? null : custom ? Number(custom) * 60 : min; setBusy(true); const r: any = await api('POST', '/api/cases/open', { target, category: cat, description: desc, req: { type, minutes }, evidence: mid ? [{ kind: 'chat', ref: mid }] : [], opId }); setBusy(false);
    if (r.ok) { raise({ key: `case:${opId}`, sev: 'info', cat: 'general', title: tr ? 'Talep kurucuya iletildi' : 'Request sent', msg: tr ? `${r.data.no} numaralı talep onay bekliyor. Ceza kurucu kararına kadar uygulanmaz.` : `${r.data.no} is pending founder approval.` }); onClose(); } else setMsg((E[r.data?.error] || [`Hata: ${r.data?.error || r.status}`, `Error: ${r.data?.error || r.status}`])[tr ? 0 : 1]); };
  return <Modal onClose={onClose}><h3 style={{ marginTop: 0 }}>{tr ? 'Ceza talebi' : 'Penalty request'} — {name}</h3>
    {!types.length ? <p className="sm mut">{tr ? 'Ceza talebi açma yetkin yok.' : 'You cannot open penalty requests.'}</p> : <>
      <div className="seg">{types.map((t) => <button key={t} className={type === t ? 'on' : ''} onClick={() => setType(t)}>{t === 'warn' ? (tr ? 'Uyarı' : 'Warn') : t === 'mute' ? (tr ? 'Sohbet susturma' : 'Mute') : (tr ? 'Oyun yasağı' : 'Game ban')}</button>)}</div>
      <label className="sm">{tr ? 'İhlal kategorisi' : 'Category'}</label><Select value={cat} onChange={(e) => setCat(e.target.value)} style={{ width: '100%', minHeight: 40 }}>{Object.entries(CAT_TR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
      {type !== 'warn' && <><label className="sm">{tr ? 'Süre' : 'Duration'}</label><div className="seg" style={{ flexWrap: 'wrap' }}>{DUR.map(([m, a, b]) => <button key={m} className={!perm && !custom && min === m ? 'on' : ''} onClick={() => { setMin(m); setCustom(''); setPerm(false); }}>{tr ? a : b}</button>)}{type === 'ban' && <button className={perm ? 'on' : ''} onClick={() => setPerm(true)} title={tr ? 'Yüksek riskli: yalnız kurucu kararıyla' : 'High risk'}>{tr ? 'Kalıcı ⚠' : 'Permanent ⚠'}</button>}</div>
        <input type="number" min={1} max={8760} value={custom} onChange={(e) => { setCustom(e.target.value); setPerm(false); }} placeholder={tr ? 'Özel süre (saat)' : 'Custom (hours)'} style={{ minHeight: 40, width: '100%', marginTop: 6 }} /></>}
      <label className="sm">{tr ? 'Ayrıntılı gerekçe (zorunlu)' : 'Reason (required)'}</label><textarea value={desc} onChange={(e) => setDesc(e.target.value)} rows={3} maxLength={1500} style={{ width: '100%' }} />
      <div className="sm mut">{mid ? (tr ? '✔ Kanıt: seçilen sohbet mesajı (sunucu kaydıyla doğrulanır)' : '✔ Evidence: selected chat message') : (tr ? '⚠ Kanıt için bir sohbet mesajı seçmelisin (mesajdan aç).' : '⚠ Pick a chat message as evidence.')}</div>
      <p className="sm mut" style={{ margin: '4px 0' }}>{tr ? 'Bu form yalnız Onay Bekliyor kaydı oluşturur; hesap kurucu onayına kadar etkilenmez.' : 'This only creates a pending record.'}</p>
      {msg && <p className="sm" style={{ color: 'var(--red)' }}>{msg}</p>}
      <div className="row" style={{ gap: 8, marginTop: 8 }}><button className="btn sec sp" onClick={onClose}>{tr ? 'Vazgeç' : 'Cancel'}</button><button className="btn sp" disabled={busy || !mid} onClick={go}>{busy ? '…' : (tr ? 'Talebi gönder' : 'Send request')}</button></div></>}</Modal>;
}
