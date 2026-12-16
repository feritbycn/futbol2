// V4.3.13: lacivert-altın temaya uygun modern çizgi ikonlar (emoji yerine). currentColor kullanır.
import type { ReactNode } from 'react';
const P: Record<string, ReactNode> = {
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" /></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  users: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.5-3.6 3-5.5 6-5.5s5.5 1.9 6 5.5" /><path d="M16 5.2a3 3 0 0 1 0 5.6M18 14.8c2 .6 3.4 2.2 3.8 5.2" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16 9.5" /></>,
  shield: <><path d="M12 3 5 6v5.5c0 4.3 2.9 7.4 7 9.5 4.1-2.1 7-5.2 7-9.5V6l-7-3Z" /><path d="m9 12 2.2 2.2L15 10.5" /></>,
  hourglass: <><path d="M7 3h10M7 21h10M8 3c0 5 4 6 4 9s-4 4-4 9M16 3c0 5-4 6-4 9s4 4 4 9" /></>,
  scroll: <><path d="M8 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8" /><path d="M8 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2" /><path d="M10 9h7M10 13h7M10 17h4" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.4-4M4 4v4h4M4 13a8 8 0 0 0 14.4 4M20 20v-4h-4" /></>,
  trophy: <><path d="M8 4h8v5a4 4 0 0 1-8 0V4Z" /><path d="M8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M10 17h4" /></>,
  bolt: <><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z" /></>,
  userplus: <><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.5-3.6 3-5.5 6-5.5 1.6 0 3 .5 4 1.4M18 9v6M15 12h6" /></>,
  robot: <><rect x="5" y="8" width="14" height="11" rx="3" /><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5M3 13v2M21 13v2" /></>,
  teamshield: <><path d="M12 3 5 6v5.5c0 4.3 2.9 7.4 7 9.5 4.1-2.1 7-5.2 7-9.5V6l-7-3Z" /><path d="M12 8v6M9 11h6" /></>,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M12 7v10M9.5 9.5c0-1 1-1.7 2.5-1.7s2.5.7 2.5 1.7-1 1.5-2.5 1.8-2.5.8-2.5 1.8 1 1.7 2.5 1.7 2.5-.7 2.5-1.7" /></>,
};
export function GIcon({ n, size = 20, color }: { n: keyof typeof P | string; size?: number; color?: string }) {
  return <svg className="gic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || 'currentColor'} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n] || P.check}</svg>;
}
