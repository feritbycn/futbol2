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
