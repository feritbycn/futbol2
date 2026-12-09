import React from 'react';
import type { ProductId } from '@fi/shared';

// Özgün ürün illüstrasyonları (SVG): koyu lacivert/siyah zemin, metalik altın çerçeve, ışıltı. Hiçbir harici görsel kullanılmaz.
const GOLD = ['#fff1b8', '#f5c542', '#a8761a'], SILVER = ['#ffffff', '#cbd5e1', '#64748b'];
const hrs = (id: string) => (id.startsWith('speed') ? id.replace('speed', '') : '');
export function ProductArt({ id, size = 56 }: { id: ProductId; size?: number }) {
  const k = `pa-${id}`; const silver = id === 'redReduce'; const metal = silver ? SILVER : GOLD;
  const accent = id.startsWith('yellow') ? '#facc15' : id === 'redReduce' ? '#ef4444' : id.startsWith('treat') ? '#22c55e' : id.startsWith('energy') ? '#38bdf8' : id.startsWith('morale') ? '#f59e0b' : id.startsWith('speed') ? '#fbbf24' : id === 'trainFocus' ? '#f97316' : id === 'scoutPack' ? '#a78bfa' : id === 'defenseFile' ? '#818cf8' : '#10b981';
  const tier = id.endsWith('Basic') || id === 'energySmall' || id === 'moraleIndiv' ? 1 : id.endsWith('Adv') || id === 'energyMid' || id === 'moraleTeam' ? 2 : id.endsWith('Pro') || id === 'energyTeam' || id === 'moraleMeeting' ? 3 : 1;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={id} style={{ flex: 'none', filter: `drop-shadow(0 2px 6px ${accent}55)` }}>
      <defs>
        <linearGradient id={`${k}-m`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={metal[0]} /><stop offset=".45" stopColor={metal[1]} /><stop offset="1" stopColor={metal[2]} /></linearGradient>
        <linearGradient id={`${k}-bg`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b2b63" /><stop offset=".6" stopColor="#0a1233" /><stop offset="1" stopColor="#03060f" /></linearGradient>
        <radialGradient id={`${k}-g`} cx=".5" cy=".35" r=".6"><stop offset="0" stopColor={accent} stopOpacity=".55" /><stop offset="1" stopColor={accent} stopOpacity="0" /></radialGradient>
        <linearGradient id={`${k}-a`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset="1" stopColor={accent} /></linearGradient>
      </defs>
      <path d="M32 3 55 11v18c0 15-10 26-23 32C19 55 9 44 9 29V11z" fill={`url(#${k}-m)`} />
      <path d="M32 7 51 13.500v15C51 41 43 51 32 56 21 51 13 41 13 28.500v-15z" fill={`url(#${k}-bg)`} />
      <path d="M32 7 51 13.500v15C51 41 43 51 32 56 21 51 13 41 13 28.500v-15z" fill={`url(#${k}-g)`} />
      <path d="M17 14.500 32 9l15 5.500" stroke="#ffffff55" strokeWidth="1" fill="none" />
      {(id === 'yellowPardon' || id === 'redReduce') && <g transform="rotate(-10 32 30)"><rect x="24" y="18" width="16" height="22" rx="2.500" fill={`url(#${k}-a)`} stroke={metal[1]} strokeWidth="1" />{id === 'redReduce' && <path d="M27 29h10" stroke="#fff" strokeWidth="2.500" strokeLinecap="round" />}{id === 'yellowPardon' && <path d="M28 29l3 3 5-6" stroke="#7a5a00" strokeWidth="2.200" fill="none" strokeLinecap="round" strokeLinejoin="round" />}</g>}
      {id === 'defenseFile' && <g><path d="M32 17v22M23 21h18" stroke={metal[1]} strokeWidth="2" strokeLinecap="round" /><path d="M23 21l-5 9a5 3 0 0 0 10 0zM41 21l-5 9a5 3 0 0 0 10 0z" fill="none" stroke={`url(#${k}-a)`} strokeWidth="1.800" strokeLinejoin="round" /><rect x="26" y="38" width="12" height="8" rx="1.500" fill={`url(#${k}-a)`} /></g>}
      {id === 'disciplinePack' && <g><rect x="17" y="24" width="30" height="17" rx="5" fill="#0b1535" stroke={`url(#${k}-m)`} strokeWidth="2" /><path d="M25 24v-3a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" fill="none" stroke={metal[1]} strokeWidth="2" /><rect x="29" y="29" width="6" height="7" rx="1" fill="#facc15" /><rect x="35" y="29" width="5" height="7" rx="1" fill="#ef4444" /></g>}
      {id.startsWith('treat') && <g><rect x="17" y="23" width="30" height="20" rx="5" fill="#0b1535" stroke={`url(#${k}-m)`} strokeWidth="2" /><path d="M25 23v-3a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" fill="none" stroke={metal[1]} strokeWidth="2" /><path d="M32 27v12M26 33h12" stroke={`url(#${k}-a)`} strokeWidth="3.500" strokeLinecap="round" />{Array.from({ length: tier }).map((_, i) => <circle key={i} cx={27 + i * 5} cy={46} r="1.500" fill={metal[1]} />)}</g>}
      {id.startsWith('energy') && <g>{(id === 'energyTeam' ? [-9, 0, 9] : [0]).map((dx, i) => <g key={i} transform={`translate(${dx} 0)`}><rect x="27" y="16" width="10" height="4" rx="1.500" fill={metal[1]} /><path d="M27.500 20h9l1 4v15a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4V24z" fill="#0b1535" stroke={`url(#${k}-a)`} strokeWidth="1.600" /><path d="M33 25l-3 7h3l-1 7 5-9h-3.200z" fill={`url(#${k}-a)`} /></g>)}</g>}
      {id.startsWith('morale') && <g><path d="M32 15l4.200 9 9.800 1-7.400 6.600 2.200 9.600L32 36l-8.800 5.200 2.200-9.600L18 25l9.800-1z" fill={`url(#${k}-a)`} stroke={metal[1]} strokeWidth="1" />{id === 'moraleMeeting' && <path d="M20 46h24" stroke={metal[1]} strokeWidth="2.500" strokeLinecap="round" />}{id === 'moraleTeam' && <g fill={metal[1]}><circle cx="19" cy="40" r="2" /><circle cx="45" cy="40" r="2" /></g>}</g>}
      {id === 'trainFocus' && <g fill="none" stroke={`url(#${k}-a)`} strokeWidth="3" strokeLinecap="round"><path d="M20 33h24M23 26v14M41 26v14M18 29v8M46 29v8" /></g>}
      {id === 'scoutPack' && <g><circle cx="25" cy="34" r="7" fill="#0b1535" stroke={`url(#${k}-m)`} strokeWidth="2.200" /><circle cx="39" cy="34" r="7" fill="#0b1535" stroke={`url(#${k}-m)`} strokeWidth="2.200" /><path d="M30 31h4M25 27v-6h-3M39 27v-6h3" stroke={metal[1]} strokeWidth="2.200" fill="none" /><rect x="26" y="42" width="12" height="6" rx="1.500" fill={`url(#${k}-a)`} /></g>}
      {id.startsWith('speed') && <g><circle cx="32" cy="33" r="14" fill="#0b1535" stroke={`url(#${k}-m)`} strokeWidth="3" /><rect x="29" y="14" width="6" height="4" rx="1" fill={metal[1]} /><path d="M32 33V24M32 33l6 3" stroke={`url(#${k}-a)`} strokeWidth="2.500" strokeLinecap="round" /><text x="32" y="47" textAnchor="middle" fontSize="8" fontWeight="800" fill={metal[0]}>{hrs(id)}h</text></g>}
    </svg>
  );
}
