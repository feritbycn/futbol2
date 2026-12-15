import React, { useEffect, useRef, useState } from 'react';
import { getLang } from '../i18n';
import { checkClubName, type CnRes } from '../game/profileFees';
const L = (a: string, b: string) => (getLang() === 'tr' ? a : b);
const REASON: Record<string, [string, string]> = { length: ['Takım adı 3-24 karakter olmalı.', 'Name must be 3-24 characters.'], chars: ["Yalnız harf, rakam, boşluk . ' - kullanılabilir.", "Letters, digits, space . ' - only."], invisible: ['Görünmez karakter kullanılamaz.', 'Invisible characters are not allowed.'], impersonation: ['Yetkili adı taklidine izin verilmez.', 'Staff impersonation is not allowed.'], banned_word: ['Uygunsuz ifade içeriyor.', 'Contains inappropriate words.'] };
/** Yazdıkça (≈400 ms) sunucudan müsaitlik kontrolü. `onState` ile üst bileşene durum bildirilir; `skip` mevcut adı kontrol dışı bırakır. */
export function useClubNameCheck(name: string, skip?: string): { res: CnRes; checking: boolean; ok: boolean } {
  const [res, setRes] = useState<CnRes>({ state: 'idle' }); const [checking, setChecking] = useState(false); const seq = useRef(0);
  useEffect(() => {
    const v = name.normalize('NFKC').trim().replace(/\s+/g, ' '); const my = ++seq.current;
    if (!v || (skip !== undefined && v === skip)) { setRes({ state: 'idle' }); setChecking(false); return; }
    setChecking(true); const t = setTimeout(async () => { const r = await checkClubName(v); if (my !== seq.current) return; /* eski yanıt yeniyi ezmesin */ setRes(r); setChecking(false); }, 400);
    return () => clearTimeout(t);
  }, [name, skip]);
  return { res, checking, ok: !checking && (res.state === 'ok' || res.state === 'idle') };
}
export function ClubNameStatus({ res, checking, onPick }: { res: CnRes; checking: boolean; onPick?: (n: string) => void }) {
  if (checking) return <div className="sm mut" role="status">⏳ {L('Kontrol ediliyor...', 'Checking...')}</div>;
  if (res.state === 'ok') return <div className="sm" role="status" style={{ color: '#4cc38a' }}>✔ {L('Takım adı kullanıma uygun.', 'Team name is available.')}</div>;
  if (res.state === 'invalid') return <div className="sm" role="status" style={{ color: '#ff8b84' }}>✖ {L('Takım adı geçersiz.', 'Invalid team name.')} {L(...(REASON[res.reason] || ['', '']))}</div>;
  if (res.state === 'offline') return <div className="sm" role="status" style={{ color: '#f59e0b' }}>⚠ {L('Bağlantı hatası, tekrar dene.', 'Connection error, try again.')}</div>;
  if (res.state === 'taken') return <div role="status"><div className="sm" style={{ color: '#ff8b84' }}>✖ {L('Bu takım adı kullanılıyor.', 'This team name is taken.')}</div>{res.suggestions.length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}><small className="mut">{L('Öneriler:', 'Suggestions:')}</small>{res.suggestions.map((x) => <button key={x} type="button" className="btn sm sec" onClick={() => onPick?.(x)}>{x}</button>)}</div>}</div>;
  return null;
}
