export const STAGE_H = 420;
export const MAX_K = 1.6; // web sahne en çok 1.6x büyür
/** V4.3.208: sahne bu yüksekliği aşmaz. Sol menülü yatay düzen `max-height:620px` ile çalışır; yüksek pencerelerde (≥ ~992 px) sahne 620'yi geçince telefonun alt menülü dikey düzeni açılıyordu. */
export const STAGE_MAX_H = 610;
export function stageSize(iw: number, ih: number) {
  const H = Math.min(STAGE_MAX_H, Math.max(STAGE_H, Math.round(ih / MAX_K))); const W = Math.round(Math.min(1500, Math.max(640, (iw * H) / ih))); return { W, H, k: Math.min(iw / W, ih / H) };
}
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
  // Masaüstü web: sabit 420 px yükseklikli sahne büyük pencerelerde 2-3 kat büyütüyordu. Ölçek MAX_K'ya kadar tutulur ve fazla alan sahneye verilir; sahne STAGE_MAX_H'ye ulaşınca sol menü korunsun diye yalnız ölçek büyür.
  const fit = () => {
    const iw = window.innerWidth, ih = window.innerHeight;
    const { W, H, k } = stageSize(iw, ih);
    fr.style.width = W + 'px'; fr.style.height = H + 'px';
    fr.style.transform = `translate(${Math.round((iw - W * k) / 2)}px,${Math.round((ih - H * k) / 2)}px) scale(${k})`;
  };
  fit(); window.addEventListener('resize', fit);
  window.addEventListener('keydown', (e) => { if (e.key === 'F11') return; });
}
