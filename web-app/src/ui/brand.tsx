import React from 'react';
const hash = (x: string) => { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const PAL: [string, string][] = [['#2b7bff', '#9fd0ff'], ['#e63b3b', '#ffb199'], ['#12b886', '#a9f0d1'], ['#f08c00', '#ffe08a'], ['#7048e8', '#d0bfff'], ['#0ca5b0', '#99f0f5'], ['#d6336c', '#ffc2d9'], ['#495057', '#dee2e6']];
/** Tamamen kurgusal marka için, marka adından türetilen özgün vektör logo (gerçek marka logosu kullanılmaz). */
export function BrandLogo({ name, size = 44 }: { name: string; size?: number }) {
  const h = hash(name), [c1, c2] = PAL[h % PAL.length], shape = (h >> 3) % 4, ini = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase(), id = `bl${h}`;
  const body = shape === 0 ? <circle cx="32" cy="32" r="28" /> : shape === 1 ? <path d="M32 4 58 18v28L32 60 6 46V18Z" /> : shape === 2 ? <path d="M32 4 56 14v20c0 12-10 20-24 26C18 54 8 46 8 34V14Z" /> : <path d="M32 3 61 32 32 61 3 32Z" />;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label={name} style={{ flex: 'none' }}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c2} /><stop offset="1" stopColor={c1} /></linearGradient></defs>
      <g fill={`url(#${id})`} stroke="#0a1330" strokeWidth="2.5">{body}</g>
      <path d={['M14 44 50 20', 'M12 22h40', 'M18 48 32 14l14 34', 'M14 32h36'][(h >> 6) % 4]} stroke="#ffffff66" strokeWidth="3" fill="none" strokeLinecap="round" />
      <text x="32" y="39" textAnchor="middle" fontSize="20" fontWeight="900" fill="#0a1330" fontFamily="system-ui,sans-serif">{ini}</text>
    </svg>
  );
}
/** SkorX özgün logosu: metalik altın SKOR + elektrik mavisi X, futbol topu ve analiz grafiği, koyu lacivert zemin. */
export function SkorxLogo({ height = 44, compact = false }: { height?: number; compact?: boolean }) {
  const w = compact ? height : height * 4.1;
  return (
    <svg height={height} width={w} viewBox={compact ? '0 0 64 64' : '0 0 260 64'} role="img" aria-label="SkorX" style={{ flex: 'none' }}>
      <defs>
        <linearGradient id="skg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff6c2" /><stop offset=".5" stopColor="#f2c230" /><stop offset="1" stopColor="#9a6a00" /></linearGradient>
        <linearGradient id="skb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7fe8ff" /><stop offset="1" stopColor="#1d6bff" /></linearGradient>
        <linearGradient id="skbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#14307a" /><stop offset="1" stopColor="#060d24" /></linearGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="15" fill="url(#skbg)" stroke="#2f7bff" strokeWidth="2" />
      <circle cx="29" cy="30" r="15" fill="none" stroke="url(#skg)" strokeWidth="3" />
      <path d="m29 21.5 5.2 3.8-2 6.2h-6.4l-2-6.2 5.2-3.8Z" fill="url(#skg)" />
      <path d="M12 51l10-8 8 4 10-12 8 3" fill="none" stroke="url(#skb)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="48" cy="38" r="3" fill="#7fe8ff" />
      {!compact && <g fontFamily="system-ui,'Segoe UI',Roboto,sans-serif" fontWeight="900">
        <text x="76" y="46" fontSize="40" letterSpacing="1" fill="url(#skg)" stroke="#5a3d00" strokeWidth=".6">SKOR</text>
        <path d="M205 16h13l9 13 9-13h13L234 38l16 21h-14l-9-13-9 13h-13l16-21-15-22Z" fill="url(#skb)" stroke="#0a2a7a" strokeWidth="1" />
      </g>}
    </svg>
  );
}
