/** Özgün VAR ikonu: dikdörtgen monitör, okunaklı "VAR", mavi/turkuaz neon, koyu lacivert zemin. Saf SVG; küçük boyutta okunur. */
export function VarIcon({ size = 22, glow = true, className = '' }: { size?: number; glow?: boolean; className?: string }) {
  return <svg className={`varic ${className}`} width={size * 1.45} height={size} viewBox="0 0 58 40" role="img" aria-label="VAR" style={glow ? { filter: 'drop-shadow(0 0 3px #29d3ff88)' } : undefined}>
    <defs><linearGradient id="vi-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3fe0ff" /><stop offset="1" stopColor="#2f7bff" /></linearGradient></defs>
    <rect x="2" y="2" width="54" height="30" rx="5" fill="#071634" stroke="url(#vi-g)" strokeWidth="2.4" />
    <rect x="6" y="6" width="46" height="22" rx="2.5" fill="none" stroke="#29d3ff" strokeOpacity=".35" strokeWidth="1" />
    <text x="29" y="24" textAnchor="middle" fontFamily="Inter,Manrope,Arial,sans-serif" fontWeight="900" fontSize="17" letterSpacing=".5" fill="url(#vi-g)">VAR</text>
    <path d="M20 37h18M29 32v5" stroke="url(#vi-g)" strokeWidth="2.4" strokeLinecap="round" />
  </svg>;
}
/** Neden ikonları (küçük, tek renk). */
export function VarReasonIcon({ k, size = 16 }: { k: 'offside' | 'foul' | 'hand' | 'penalty' | 'card' | 'id' | 'goal'; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (k) {
    case 'offside': return <svg {...p}><path d="M5 3v18" /><path d="M5 5h12l-3 4 3 4H5" /></svg>;
    case 'foul': return <svg {...p}><circle cx="8" cy="7" r="2.5" /><path d="M8 10v5l-3 5M8 15l4 5M14 6l6 4M20 6l-6 4" /></svg>;
    case 'hand': return <svg {...p}><path d="M8 13V6a1.5 1.5 0 013 0v5V4.5a1.5 1.5 0 013 0V11V6a1.5 1.5 0 013 0v8a6 6 0 01-6 6h-1a5 5 0 01-4-2l-3-4a1.5 1.5 0 012.3-1.9L8 14" /></svg>;
    case 'penalty': return <svg {...p}><rect x="3" y="5" width="18" height="14" rx="1" /><path d="M8 19v-5h8v5M12 11.5h.01" /></svg>;
    case 'card': return <svg {...p}><rect x="7" y="3" width="10" height="15" rx="2" fill="currentColor" fillOpacity=".25" /><path d="M5 21h14" /></svg>;
    case 'id': return <svg {...p}><circle cx="9" cy="9" r="3" /><path d="M3 20c0-3.5 3-6 6-6s6 2.5 6 6M17 8l4 0M17 12l4 0" /></svg>;
    default: return <svg {...p}><circle cx="12" cy="12" r="8" /><path d="M12 8l3 2-1 4h-4l-1-4z" /></svg>;
  }
}

import type { LiveState } from '../game/matchHold';
/** Üst canlı şerit durum ikonu: yeşil yayın (animasyonlu) / sarı duraklatma / mavi VAR / gri onay. Sabit 22×18 yuva: ikon değişince skor/saat kaymaz. Yazı yok. */
export function LiveIcon({ st, tr }: { st: LiveState; tr: boolean }) {
  const label = st === 'play' ? (tr ? 'Canlı yayın' : 'Live') : st === 'var' ? 'VAR' : st === 'done' ? (tr ? 'Maç bitti' : 'Full time') : (tr ? 'Maç duraklatıldı' : 'Match paused');
  return <span className={`hl-ic hl-ic-${st}`} role="img" aria-label={label} title={label}>
    {st === 'play' && <svg width="20" height="18" viewBox="0 0 20 18" className="hl-wave" fill="none" stroke="#35e07f" strokeWidth="1.7" strokeLinecap="round"><circle cx="10" cy="9" r="2.1" fill="#35e07f" stroke="none" /><path className="w1" d="M6.6 5.8a4.8 4.8 0 000 6.4M13.4 5.8a4.8 4.8 0 010 6.4" /><path className="w2" d="M4 3.6a8.4 8.4 0 000 10.8M16 3.6a8.4 8.4 0 010 10.8" /></svg>}
    {(st === 'pause' || st === 'ht') && <svg width="16" height="16" viewBox="0 0 16 16"><rect x="3.2" y="2.5" width="3.2" height="11" rx="1" fill="#ffd24a" /><rect x="9.6" y="2.5" width="3.2" height="11" rx="1" fill="#ffd24a" /></svg>}
    {st === 'var' && <VarIcon size={12} glow={false} />}
    {st === 'done' && <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="6.6" stroke="#9aa4b8" strokeWidth="1.5" /><path d="M5 8.3l2.2 2.2L11.2 6" stroke="#9aa4b8" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>}
  </span>;
}
