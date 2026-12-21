import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const r = (p: string) => readFileSync('web-app/android/' + p, 'utf8');
describe('V4.3.125 Aşama 11: Android SDK 36 yapılandırması (YAPILANDIRMA denetimi — gerçek derleme CI’da doğrulanır)', () => {
  it('compileSdk/targetSdk 36; minSdk 24 (Play otomatik koruma gereği); AGP ve Gradle sürümleri uyumlu', () => {
    const v = r('variables.gradle'); expect(v).toMatch(/compileSdkVersion = 36/); expect(v).toMatch(/targetSdkVersion = 36/); expect(v).toMatch(/minSdkVersion = 24/);
    const agp = /gradle:(\d+)\.(\d+)\.(\d+)/.exec(r('build.gradle'))!; expect(Number(agp[1]) * 100 + Number(agp[2])).toBeGreaterThanOrEqual(809);
    const g = /gradle-(\d+)\.(\d+)(?:\.(\d+))?-/.exec(r('gradle/wrapper/gradle-wrapper.properties'))!; expect(Number(g[1]) * 100 + Number(g[2])).toBeGreaterThanOrEqual(811); // AGP 8.9+/8.10 → Gradle ≥ 8.11.1
    expect(r('gradle.properties')).toContain('suppressUnsupportedCompileSdk=36');
  });
  it('paket kimliği, sürüm kodu mekanizması ve imza ayarları DEĞİŞMEDİ (imzalama CI gizli anahtarlarıyla)', () => {
    const a = r('app/build.gradle'); expect(a).toContain('applicationId "com.futbolimparatorlugu.app"'); expect(a).toContain("project.hasProperty('versionCode')"); expect(a).not.toMatch(/storePassword\s*['"][^'"]{3,}/);
    expect(readFileSync('.github/workflows/android.yml', 'utf8')).toContain('-Pandroid.injected.signing.store.file');
  });
  it('uygulama zaten kenardan kenara + immersive: hedef SDK 35+ zorunlu edge-to-edge davranışı değişmez; ekranı kilitleyen yönlendirme notu', () => {
    const m = r('app/src/main/java/com/futbolimparatorlugu/app/MainActivity.java'); expect(m).toContain('setDecorFitsSystemWindows(w, false)'); expect(m).toContain('hide(WindowInsetsCompat.Type.systemBars())');
  });
  it('16 KB sayfa boyutu: uygulama kendi yerel (.so) kütüphanesi taşımaz', () => { const { execSync } = require('node:child_process'); const so = execSync("find web-app/android -name '*.so' -not -path '*/build/*' | head", { encoding: 'utf8' }).trim(); expect(so).toBe(''); });
});
