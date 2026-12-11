export const STAGE_H = 420;
export function needStage(): boolean {
  try {
    if (window.self !== window.top) return false;
    if ((window as any).Capacitor?.isNativePlatform?.()) return false;
    if (/[?&]nostage=1/.test(location.search)) return false;
    return !matchMedia('(pointer:coarse)').matches;
  } catch { return false; }
}
export function mountStage() {
  const root = document.getElementById('root') as HTMLElement; root.innerHTML = '';
  document.documentElement.style.cssText = 'height:100%;background:#081326;overflow:hidden'; document.body.style.cssText = 'margin:0;height:100%;background:#081326;overflow:hidden';
  const fr = document.createElement('iframe');
  const u = new URL(location.href); u.searchParams.set('nostage', '1');
  fr.src = u.toString(); fr.allow = 'fullscreen; autoplay'; fr.title = 'Futbol İmparatorluğu';
  fr.style.cssText = 'position:fixed;left:0;top:0;border:0;background:#081326;transform-origin:0 0';
  root.appendChild(fr);
  const fit = () => {
    const iw = window.innerWidth, ih = window.innerHeight;
    const W = Math.round(Math.min(1100, Math.max(640, iw * STAGE_H / ih))); const k = Math.min(iw / W, ih / STAGE_H);
    fr.style.width = W + 'px'; fr.style.height = STAGE_H + 'px';
    fr.style.transform = `translate(${Math.round((iw - W * k) / 2)}px,${Math.round((ih - STAGE_H * k) / 2)}px) scale(${k})`;
  };
  fit(); window.addEventListener('resize', fit);
  window.addEventListener('keydown', (e) => { if (e.key === 'F11') return; });
}
