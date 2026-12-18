import React from 'react';
import { Icon } from './common';
import { asset } from './card';
const P: Record<string, string> = {
  gift: 'M20 12v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8M2 8h20v4H2zM12 8v13M12 8H8.5a2.5 2.5 0 1 1 0-5C11 3 12 8 12 8Zm0 0h3.5a2.5 2.5 0 1 0 0-5C13 3 12 8 12 8Z',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v5m0-8v.01',
};
const NATIVE: Record<string, string> = { megaphone: 'megaphone', trophy: 'trophy', wrench: 'wrench', star: 'star', ball: 'ball', bell: 'bell' };
/** Duyuru simgesi: özel görsel / moderatör kalkanı (sarı ünlem rozetiyle) / hazır simge. */
export function AnnIcon({ icon, image, size = 44 }: { icon: string; image?: string; size?: number }) {
  if (image) return <img className="ann-ic ann-img" src={image} alt="" width={size} height={size} />;
  if (icon === 'modshield') return <span className="ann-ic ann-mod" style={{ width: size, height: size }}><img src={asset('branding/mod-logo-512.png')} alt="" width={size} height={size} /><i className="ann-bang" aria-hidden="true">!</i></span>;
  return <span className="ann-ic ann-sym" style={{ width: size, height: size }} aria-hidden="true">{P[icon] ? <svg viewBox="0 0 24 24" width={size * 0.55} height={size * 0.55}><path d={P[icon]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg> : <Icon name={NATIVE[icon] || 'bell'} size={Math.round(size * 0.5)} />}</span>;
}
