import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
describe('V4.3.110', () => {
  it('web-app içinde yerel <select> kalmadı (telefon karanlık modunda okunmaz)', () => {
    const bad = walk('web-app/src').filter((f) => f.endsWith('.tsx') && !f.endsWith('ui/Select.tsx')).filter((f) => /<select[\s>]/.test(readFileSync(f, 'utf8')));
    expect(bad).toEqual([]);
  });
  it('color-scheme meta + Android forceDark kapalı', () => {
    expect(readFileSync('web-app/index.html', 'utf8')).toContain('name="color-scheme"');
    expect(readFileSync('web-app/android/app/src/main/res/values/styles.xml', 'utf8')).toContain('forceDarkAllowed">false');
  });
  it('Hata & Öneri düğmesinde "!" ipucu ve açıklama penceresi var', () => {
    const c = readFileSync('web-app/src/ui/common.tsx', 'utf8');
    expect(c).toContain('fb-hint'); expect(c).toContain('fi.fbHint.'); expect(c).toContain('ödüllendirilir');
  });
});
