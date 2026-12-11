import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('5/20: Android tam ekran yapılandırması (statik; gerçek cihaz testi ayrı)', () => {
  it('tema: lacivert pencere/çubuklar, tam ekran, çentik shortEdges; açılış teması da aynı', () => {
    const st = rd('web-app/android/app/src/main/res/values/styles.xml'); expect(st).toContain('gameNavy'); expect(st).toContain('windowLayoutInDisplayCutoutMode'); expect((st.match(/windowFullscreen/g) || []).length).toBeGreaterThanOrEqual(2); expect(rd('web-app/android/app/src/main/res/values/colors.xml')).toContain('#081326');
  });
  it('MainActivity: edge-to-edge + immersive sticky; resume/focus ile yeniden uygulanır', () => {
    const j = rd('web-app/android/app/src/main/java/com/futbolimparatorlugu/app/MainActivity.java'); expect(j).toContain('setDecorFitsSystemWindows(w, false)'); expect(j).toContain('BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE'); expect(j).toContain('onResume'); expect(j).toContain('onWindowFocusChanged'); expect(j).toContain('setBackgroundColor');
  });
  it('Capacitor: koyu lacivert arka plan, splash CENTER_CROP (esneme yok) ve tam ekran', () => { const c = JSON.parse(rd('web-app/capacitor.config.json')); expect(c.backgroundColor).toBe('#081326'); expect(c.plugins.SplashScreen).toMatchObject({ androidScaleType: 'CENTER_CROP', splashFullScreen: true, splashImmersive: true, backgroundColor: '#081326' }); });
  it('manifest: yatay iki yön (sensorLandscape)', () => { expect(rd('web-app/android/app/src/main/AndroidManifest.xml')).toContain('sensorLandscape'); });
});
describe('6/20: web tam ekran / viewport (statik)', () => {
  it('koyu lacivert zemin, 100dvh, safe-area, yatay splash', () => {
    const c = rd('web-app/src/styles.css'); expect(c).toContain('--navy:#081326'); expect(c).toContain('100dvh'); expect(c).toMatch(/safe-area-inset-left/); expect(c).toContain('var(--spl)');
    expect(rd('web-app/index.html')).toContain('viewport-fit=cover'); expect(rd('web-app/src/screens/onboarding.tsx')).toContain('splash-land.webp');
  });
  it('Android splash artık varsayılan beyaz yer tutucu değil (boyut sınırı)', async () => { const fs = await import('node:fs'); const sz = fs.statSync(new URL('../web-app/android/app/src/main/res/drawable-land-xxhdpi/splash.png', import.meta.url)).size; expect(sz).toBeGreaterThan(100_000); });
  it('yeniden boyutlandırma maç/otomatik zamanlayıcıyı tetiklemez (resize dinleyicisi yalnız yerleşim)', () => { const m = rd('web-app/src/game/matchservice.ts'); expect(m).not.toMatch(/addEventListener\('resize'/); });
});
