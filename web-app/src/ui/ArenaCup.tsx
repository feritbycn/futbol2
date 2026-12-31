// V4.3.261 — Online Arena kupaları (altın / gümüş / bronz) ve 7 günlük "Arena Şampiyonu" unvanı.
import React from 'react';
import { getLang } from '../i18n';
const C: Record<1 | 2 | 3, [string, string, string]> = { 1: ['#fff3b0', '#f4b400', '#9a5b00'], 2: ['#ffffff', '#b9c9de', '#5b6f8f'], 3: ['#ffd9b0', '#d9834a', '#7a3a14'] };
const N: Record<1 | 2 | 3, [string, string]> = { 1: ['Altın Arena kupası', 'Gold Arena trophy'], 2: ['Gümüş Arena kupası', 'Silver Arena trophy'], 3: ['Bronz Arena kupası', 'Bronze Arena trophy'] };
export function ArenaCup({ n, size = 22 }: { n: number; size?: number }) {
  if (n !== 1 && n !== 2 && n !== 3) return null; const [a, b, c] = C[n]; const id = `acup${n}`; const lb = N[n][getLang() === 'tr' ? 0 : 1];
  return <svg className={`acup c${n}`} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={lb}><title>{lb}</title><defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={a} /><stop offset=".5" stopColor={b} /><stop offset="1" stopColor={c} /></linearGradient></defs><path d="M17 12H7c0 13 5 19 14 20M47 12h10c0 13-5 19-14 20" fill="none" stroke={b} strokeWidth="4" strokeLinecap="round" /><path d="M16 7h32v18c0 11-6 18-16 18S16 36 16 25Z" fill={`url(#${id})`} stroke={c} strokeWidth="2" /><path d="M22 11v13c0 6 2 10 5 12" fill="none" stroke="#fff" strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" /><rect x="28" y="42" width="8" height="8" fill={c} /><rect x="19" y="50" width="26" height="8" rx="2.5" fill={`url(#${id})`} stroke={c} strokeWidth="1.5" /></svg>;
}
export const ChampTag = () => <em className="acup-t">{getLang() === 'tr' ? 'Arena Şampiyonu' : 'Arena Champion'}</em>;
