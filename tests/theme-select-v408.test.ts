import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
describe('Aşama 46: koyu temada seçim yazı renkleri', () => {
  it('açılır liste seçenekleri açık yazı + koyu zemin; seçili altın; pasif soluk', () => {
    const c = readFileSync(new URL('../web-app/src/styles.css', import.meta.url), 'utf8'); expect(c).toMatch(/select option[^}]*background:#101D34;color:#F1F5FF/); expect(c).toMatch(/option:checked\{[^}]*#EAC34E/); expect(c).toContain('#6E809B'); expect(c).toContain('.tc-sel option');
  });
});
