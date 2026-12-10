import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const rd = (p: string) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
describe('5/5: yatay ekran kilidi ve düzen kuralları (statik)', () => {
  it('APK: manifest yatay (sensorLandscape) ve tek screenOrientation', () => {
    const m = rd('web-app/android/app/src/main/AndroidManifest.xml'); expect(m.match(/android:screenOrientation=/g)?.length).toBe(1); expect(m).toContain('sensorLandscape');
  });
  it('web: yatay kural yalnız dokunmatik telefonda (pointer:coarse); masaüstü dikey kalır', () => {
    const c = rd('web-app/src/styles.css'); expect(c).toMatch(/orientation:\s*landscape\)\s*and\s*\(max-height:\s*620px\)\s*and\s*\(pointer:\s*coarse\)/); expect(rd('web-app/src/ui/orient.ts')).toContain('isTouchPhone');
  });
  it('taşma koruması: taktik sütun düğmeleri sütuna sığar', () => {
    expect(rd('web-app/src/styles.css')).toMatch(/\.tcol \.btn[^{]*\{[^}]*max-width:100%/);
  });
  it('QA kancası kaynakta bırakılmamış', () => { expect(rd('web-app/src/main.tsx')).not.toContain('__qa = '); });
});
