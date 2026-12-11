import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
const R = 'web-app/android/app/src/main/res';
describe('V3.1/17 yatay açılış görseli', () => {
  it('web ve native yatay splash varlıkları 2.4:1 yeni görselle değişti; kaynakta kullanılıyor', () => {
    for (const p of [`${R}/drawable-land-xxhdpi/splash.png`, `${R}/drawable-land-mdpi/splash.png`, 'web-app/public/assets/branding/splash-land.webp']) expect(existsSync(p)).toBe(true);
    const src = readFileSync('web-app/src/screens/onboarding.tsx', 'utf8'); expect(src).toContain('branding/splash-land.webp'); expect(src).toContain('runSplashSteps'); expect(src).not.toContain('setInterval'); // sahte sayaç yok
    const css = readFileSync('web-app/src/styles.css', 'utf8'); expect(css).toContain('.splash{background:#050b1c var(--spl) center/cover no-repeat}');
  });
  it('yükleme adımları gerçek: başarı sayar, kritik görsel hata verirse ok=false', async () => {
    const { runSplashSteps } = await import('../web-app/src/screens/onboarding');
    class Img { onload: any; onerror: any; set src(u: string) { setTimeout(() => (u.includes('bad') ? this.onerror?.() : this.onload?.()), 1); } } (globalThis as any).Image = Img;
    const steps: [string, boolean][] = []; const ok = await runSplashSteps((id, o) => steps.push([id, o]), { splash: 'a.webp', logo: 'b.webp', stadium: 'c.webp' }); expect(ok.ok).toBe(true); expect(steps.length).toBe(4);
    const bad = await runSplashSteps(() => undefined, { splash: 'bad.webp', logo: 'b.webp', stadium: 'bad2' }); expect(bad.ok).toBe(false); expect(bad.failed).toEqual(['splash']); // stadyum kritik değil
  });
});
describe('V3.1/18 launcher ikonu', () => {
  it('adaptive arka plan artık beyaz değil (beyaz kenar kök nedeni), opak lacivert; monochrome katmanı var', () => {
    expect(readFileSync(`${R}/values/ic_launcher_background.xml`, 'utf8')).toContain('#06152A'); expect(readFileSync(`${R}/values/ic_launcher_background.xml`, 'utf8')).not.toMatch(/#FFFFFF/i);
    for (const n of ['ic_launcher', 'ic_launcher_round']) { const x = readFileSync(`${R}/mipmap-anydpi-v26/${n}.xml`, 'utf8'); expect(x).toContain('monochrome'); expect(x).toContain('ic_launcher_foreground'); }
    for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) expect(existsSync(`${R}/mipmap-${d}/ic_launcher_monochrome.png`)).toBe(true);
  });
  it('foreground gerçekten alfa içerir ve güvenli merkez alanında (≥%66 içinde ≈%62) kalır', () => {
    const py = `from PIL import Image;import numpy as np;a=np.asarray(Image.open('${R}/mipmap-xxxhdpi/ic_launcher_foreground.png'));al=a[...,3];ys,xs=np.where(al>8);print(al.min(),al.max(),xs.min()/432,xs.max()/432,ys.min()/432,ys.max()/432,((al>8)&(al<250)).sum())`;
    const [mn, mx, x0, x1, y0, y1, soft] = execSync(`python3 -c "${py}"`).toString().trim().split(' ').map(Number); expect(mn).toBe(0); expect(mx).toBe(255); expect(x0).toBeGreaterThan(0.17); expect(x1).toBeLessThan(0.83); expect(y0).toBeGreaterThan(0.17); expect(y1).toBeLessThan(0.83); expect(soft).toBeGreaterThan(100); // yumuşak (antialias) kenar
  });
});
