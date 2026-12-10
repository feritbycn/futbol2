import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { needsRotate, isTouchPhone } from '../web-app/src/ui/orient';

describe('yatay ekran kabuğu', () => {
  it('telefon dikeydeyse dönüş ekranı; yatayda yok; masaüstü (fare) etkilenmez', () => {
    expect(needsRotate({ touch: true, w: 390, h: 844 })).toBe(true); expect(needsRotate({ touch: true, w: 844, h: 390 })).toBe(false);
    expect(needsRotate({ touch: false, w: 800, h: 1200 })).toBe(false); expect(needsRotate({ touch: false, w: 390, h: 844 })).toBe(false);
    expect(isTouchPhone({ touch: true, w: 1024, h: 1366 })).toBe(false); // büyük tablet dikeyde zorlanmaz
    expect(needsRotate({ touch: true, w: 360, h: 640 })).toBe(true); expect(needsRotate({ touch: true, w: 640, h: 360 })).toBe(false);
  });
  it('Android manifest yatay yönü kilitler (iki yön, dikeye dönmez) ve tek screenOrientation içerir', () => {
    const x = readFileSync('web-app/android/app/src/main/AndroidManifest.xml', 'utf8'); expect(x.match(/android:screenOrientation="sensorLandscape"/g)?.length).toBe(1); expect(x).not.toMatch(/fullUser|portrait/);
  });
  it('yatay navigasyon rayı ve kompakt üst bilgi yalnız dokunmatik yatay telefonda tanımlı', () => {
    const c = readFileSync('web-app/src/styles.css', 'utf8'); expect(c).toMatch(/orientation:landscape\) and \(max-height:620px\) and \(pointer:coarse\)\{\s*\n\s*\.app:has\(>\.nav\)\{display:grid/);
    expect(c).toMatch(/\.rotg\{position:fixed/);
  });
});
