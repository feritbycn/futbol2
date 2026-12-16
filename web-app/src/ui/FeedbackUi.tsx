// Aşama 88: ödül bildirimi (altın ikonu + küçük kutlama animasyonu). Tutar sunucudan gelen ödül kaydındandır; burada yalnız gösterilir.
import React from 'react';
import { getLang } from '../i18n';
import { useFb, closePopup } from '../game/feedback';
import { BAL_ICON } from './balIcons';
import { useStore } from '../game/store';

const L = (tr: string, en: string) => (getLang() === 'tr' ? tr : en);
const num = (n: number) => Math.round(n).toLocaleString(getLang() === 'tr' ? 'tr-TR' : 'en-US');
export function RewardPopup() {
  const p = useFb((x) => x.popup); if (!p) return null;
  const what = p.cat === 'bug' ? L('Bildirdiğin hata doğrulandı.', 'The bug you reported was verified.') : L('Önerin değerlendirildi.', 'Your idea was reviewed.');
  return <div className="modal fbr-wrap" role="dialog" aria-modal="true" onClick={closePopup}><div className="fbr" onClick={(e) => e.stopPropagation()}>
    <div className="fbr-spark" aria-hidden>{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ ['--a' as any]: `${i * 25.7}deg`, animationDelay: `${(i % 5) * 0.08}s` }} />)}</div>
    <img className="fbr-coin" src={BAL_ICON.gold} alt="" width={84} height={84} />
    <h3>{L('Tebrikler!', 'Congratulations!')}</h3>
    <p>{what} {L('Oyunun gelişmesine sağladığın katkı için', 'For your contribution to the game you earned')} <b>{num(p.gold)} {L('altın', 'gold')}</b>{p.dia > 0 && <> {L('ve', 'and')} <b>{num(p.dia)} {L('elmas', 'diamonds')}</b></>} {L('kazandın.', '!')}</p>
    <button className="btn full" onClick={closePopup}>{L('Harika!', 'Great!')}</button></div></div>;
}

/* Aşama 90: tutarlı çizgi ikon seti (emoji yok). */
const P: Record<string, string> = {
  bug: 'M9 7a3 3 0 0 1 6 0v1H9V7ZM7 8h10v6a5 5 0 0 1-10 0V8ZM12 8v11M3 12h4M17 12h4M4 7l3 2M20 7l-3 2M4 19l3-2M20 19l-3-2',
  idea: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5v1a3 3 0 0 0 3 3M16 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M10 17h4',
  coins: 'M4 8c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 8v4c0 1.7 3.6 3 8 3s8-1.3 8-3V8M4 12v4c0 1.7 3.6 3 8 3s8-1.3 8-3v-4',
  msg: 'M4 5h16v11H9l-5 4V5ZM9 10h.01M12 10h.01M15 10h.01',
  chev: 'M9 6l6 6-6 6',
  gift: 'M4 10h16v10H4V10ZM3 7h18v3H3V7ZM12 7v13M12 7c-2.5 0-4-1-4-2.5S10.5 2 12 5c1.5-3 4-2.5 4-.5S14.5 7 12 7Z',
  lock: 'M6 11h12v9H6v-9ZM8 11V8a4 4 0 0 1 8 0v3',
  archive: 'M4 4h16v4H4V4ZM5 8v12h14V8M10 12h4',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 8.500 4 8l-1 3 2 1v2l-2 1 1 3 2-.5L7.500 19l-.5 2 3 1 1-2h2l1 2 3-1-.5-2L18 16.500l2 .5 1-3-2-1v-1Z',
  filter: 'M4 5h16l-6 7v6l-4 2v-8L4 5Z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM21 21l-5-5',
  check: 'M5 12l5 5 9-10',
  x: 'M6 6l12 12M18 6L6 18',
  doc: 'M7 3h7l5 5v13H7V3ZM14 3v5h5M10 13h6M10 17h6',
  users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20c0-3 2.5-5 6-5s6 2 6 5M16 11a3 3 0 1 0-1-5.800M17 15c2.500.3 4 2 4 5',
  shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6l8-3Z',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8v4l3 2',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  menu: 'M4 6h16M4 12h16M4 18h16',
  back: 'M15 6l-6 6 6 6',
};
export function Ic({ n, size = 22 }: { n: string; size?: number }) { return <svg className="fb-ic" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={P[n] || P.doc} /></svg>; }

/** Aşama 90: efektli ödül alma. Başarılı SUNUCU işleminden sonra çağrılır: parlama, parçacıklar, büyük tutar, bakiyeye uçuş, bakiye vurgusu (≈2 sn).
 *  Düşük performans / azaltılmış harekette yalnız kısa sade bildirim. Bakiye zaten kalıcı olarak eklenmiştir; animasyon yalnız görseldir. */
export function showFx(p: { gold: number; dia: number; title: string; cat: string }, from?: HTMLElement | null) {
  if (typeof document === 'undefined') return; const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; const low = typeof navigator !== 'undefined' && ((navigator as any).deviceMemory || 4) <= 2;
  const kind: 'gold' | 'gem' = p.gold > 0 ? 'gold' : 'gem'; const tgt = document.querySelector<HTMLElement>(`.hdr-bal .cap.${kind}`); const root = document.createElement('div'); root.className = 'fbx'; root.setAttribute('role', 'status');
  const amt = `+${num(p.gold > 0 ? p.gold : p.dia)} ${p.gold > 0 ? L('altın', 'gold') : L('elmas', 'diamonds')}`;
  root.innerHTML = `<div class="fbx-box"><div class="fbx-glow"></div><img src="${p.gold > 0 ? BAL_ICON.gold : BAL_ICON.diamond}" width="72" height="72" alt=""/><div class="fbx-amt">${amt}</div><div class="fbx-t">${L('Tebrikler! Ödülün hesabına eklendi.', 'Congratulations! Reward added.')}</div></div>`;
  document.body.appendChild(root); const done = () => { root.remove(); tgt?.classList.remove('fbx-pulse'); };
  if (reduce || low) { setTimeout(done, 1800); return; }
  const box = root.querySelector('.fbx-box') as HTMLElement; const r0 = (from || box).getBoundingClientRect(); const cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2; const tr = tgt?.getBoundingClientRect(); const tx = tr ? tr.left + tr.width / 2 : window.innerWidth - 60, ty = tr ? tr.top + tr.height / 2 : 30;
  for (let i = 0; i < 12; i++) { const c = document.createElement('img'); c.src = p.gold > 0 ? BAL_ICON.gold : BAL_ICON.diamond; c.className = 'fbx-coin'; c.width = 22; c.height = 22; const a = (i / 12) * Math.PI * 2; c.style.cssText = `left:${cx}px;top:${cy}px;--dx:${Math.cos(a) * 60}px;--dy:${Math.sin(a) * 60}px;--tx:${tx - cx}px;--ty:${ty - cy}px;animation-delay:${i * 40}ms`; root.appendChild(c); }
  setTimeout(() => tgt?.classList.add('fbx-pulse'), 1100); setTimeout(done, 2300);
}
