// V4.3.168: haftalık sıralama "Puanlar hesaplanıyor..." görseli. Kullanıcının şeffaf PNG'leri public/assets/siralama/hesap-klan.png ve hesap-bireysel.png yolundan okunur
// (orijinal oran/şeffaflık korunur). Dosya yoksa orijinal çizim yedeği gösterilir. Süre/geri sayım ASLA gösterilmez.
import React, { useState } from 'react';
import { getLang } from '../i18n';

const FILE = { clan: './assets/siralama/hesap-klan.png', user: './assets/siralama/hesap-bireysel.png' } as const;
function ClanFallback() { return <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden><path d="M60 8 100 22v34c0 28-18 46-40 56C38 102 20 84 20 56V22z" fill="#10224a" stroke="#e0b64e" strokeWidth="4" /><path d="M36 40 84 88M84 40 36 88" stroke="#f0d27a" strokeWidth="7" strokeLinecap="round" /><path d="M34 84l16-14 12 8 22-26" fill="none" stroke="#7ee0a0" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>; }
function UserFallback() { return <svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden><path d="M38 14h44v26c0 14-10 24-22 24S38 54 38 40z" fill="#e0b64e" stroke="#f6e3a1" strokeWidth="3" /><path d="M38 20H22c0 16 6 26 18 28M82 20h16c0 16-6 26-18 28" fill="none" stroke="#e0b64e" strokeWidth="4" /><rect x="52" y="64" width="16" height="16" fill="#c9a24a" /><rect x="40" y="80" width="40" height="10" rx="3" fill="#e0b64e" /><circle cx="30" cy="104" r="8" fill="#cd8b4a" /><circle cx="60" cy="104" r="8" fill="#cfd6e4" /><circle cx="90" cy="104" r="8" fill="#f6c647" /></svg>; }

export function CalcPanel({ scope }: { scope: 'clan' | 'user' }) {
  const [miss, setMiss] = useState(false); const tr = getLang() === 'tr';
  return <div className="calc-wrap" role="status" aria-live="polite"><div className="calc-logo">{miss ? (scope === 'clan' ? <ClanFallback /> : <UserFallback />) : <img src={FILE[scope]} alt="" onError={() => setMiss(true)} draggable={false} />}</div>
    <b className="calc-tx">{tr ? 'Puanlar hesaplanıyor' : 'Calculating points'}<span className="calc-dots"><i>.</i><i>.</i><i>.</i></span></b></div>;
}
