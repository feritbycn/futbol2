import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../web-app/src/styles.css', import.meta.url), 'utf8');
describe('V4.3.30 Takımım yatay üç sütun düzeni', () => {
  it('yatay ekranda 22/58/20 üç sütun; tek sütuna düşüren kural yok', () => {
    expect(css).toContain('grid-template-columns:minmax(0,22fr) minmax(0,58fr) minmax(0,20fr)');
    expect(css).not.toMatch(/\.content>\.team3\{grid-template-columns:minmax\(0,1fr\)/); expect(css).not.toContain('.tc-lbtn'); expect(css).not.toMatch(/\.tc-l\{display:none\}/);
  });
  it('dar yatayda (≤720) yalnız sağ yönetim paneli açılır panel; sol bölüm ve saha görünür', () => { expect(css).toMatch(/max-width:720px\) and \(max-height:620px\)\{\s*\.content>\.team3\{grid-template-columns:minmax\(0,32fr\) minmax\(0,68fr\)/); expect(css).toContain('.tc-r.o-mgr{display:none'); });
});
